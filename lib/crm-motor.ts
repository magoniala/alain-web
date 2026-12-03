// Motor del carril de MAGIA: lo que toca por fecha en el CRM de prospectos
// (Guía comercial + flujos de Antiguos, Recuperar e Intermediarios escritos
// como reglas), más el tratamiento de los correos que llegan de esas fichas.
//
// Fase 6a: todas las tareas quedan en 'revisar'. WhatsApp no se envía desde
// el servidor: la tarjeta lleva un enlace wa.me con el texto preparado y Alain
// lo manda desde su móvil con un toque; al pulsar "Enviado" se aplican los
// cambios en la ficha. El correo sí sale por SMTP, como en charlas.
//
// Resumen de reglas:
//   antiguo   0/9 → reactivación (A WhatsApp · B mail · C particular pide recomendación) → 3, R1 a +4 laborables
//             3 + "Recordatorio 1" → R1 → "Recordatorio 2" a +7 · 3 + "Recordatorio 2" → R2 (último) → 9, 2 meses antes de su temporada
//             particular (variante C) → 9 Aparcado directo, no se persigue
//   recuperar 9 → mensaje de recuperación → 3, recordatorio único a +5 laborables → 9 a +12 meses (dos intentos en años distintos → 8 Perdido)
//   intermediario 9 → check-in → 9 a +6 meses
//   agencia   0 → mail 1-B (pide a quién escribir; sin responsable) o 1-A (pregunta por el formato; con responsable), texto fijo → 3, recordatorio único a +4 laborables
//             3 → recordatorio único (texto fijo) → 9, check-in a +6 meses · nunca se llama hasta tener contacto con nombre (regla de Alain, 5-11-2026)
//   4 Ha respondido → propuesta (Alain, con borrador) · 5/6 → seguimiento de propuesta (+3 laborables) / cierre suave · "Esperar…" → aviso
//   5 con validez (Protocolo — Seguimiento de presupuestos, 24-11-2026; lib/presupuesto-validez):
//             "Aviso: mañana vence…" → MSG 06 fijo → "Pedir el no…" el día de la validez → MSG 07 fijo
//             → "Sin respuesta: aparcar o liberar fecha" el laborable siguiente → decide Alain (MSG 01 o 9 Aparcado)
//             Si lo último es un correo suyo, sale «Correo suyo sin respuesta» en su lugar: la secuencia se para.
//   7 Ganado con fecha → recordatorio para Alain (cobro, confirmación, post-evento)
//
// Vías F1 (1-12-2026; lib/crm-vias.ts): el motor decide por vía + público + condición, no por `segmento`.
//   · público agencia / intermediario → su protocolo (arriba), en la vía Empresas.
//   · condición recuperar → flujo de recuperar.
//   · condición antiguo → reactivación y recordatorios de «Antiguos» (lo único que habla de «lo que hicisteis»).
//     Si la ficha no tiene ningún evento suyo (el cliente lo es por otra vía: un cliente de show al que se le
//     ofrece otra cosa), es «público nuevo para él» → primer mail de nivel C, como un nuevo.
//   · nuevo, referido o cualquier ficha sin protocolo propio → primer mail de nivel C (el referido cita quién
//     lo recomienda), UN recordatorio genérico (Mensajes comunes · Seguimiento corto) y se aparca en 9 con
//     «Check-in» a +6 meses. Nunca «Reactivación» (antes se colaban los textos de antiguos: el fallo del 23-11).
//   · condición no_contactar → nada, nunca.
//   · anti-doble contacto: una entidad (mismo dominio de email o fichas enlazadas) no recibe dos primeros mails
//     de vías distintas en menos de 10 días laborables; el segundo se aplaza y queda apuntado en el Registro.

import { tarjetaYaCreada } from "@/lib/cron-cierre";
import { supabaseCharlas } from "./charlas";
import { procesarMagiaConIA, type ResultadoMagia } from "./crm-ia";
import { cerrarTareasObsoletasMagia } from "./crm-tareas-obsoletas";
import { laborableSiguiente, leerPaso, mensajeValidez, nombreSaludo, PASO_FIN, textoPasoPedirNo } from "./presupuesto-validez";
import { choqueDobleContacto, condicionEfectiva, dominioEntidad, publicoEfectivo, TIPOS_PRIMER_MAIL, TIPOS_PRIMER_MAIL_CHARLAS, viaEfectiva, NOMBRE_VIA, type Condicion, type PrimerMail } from "./crm-vias";

export const ESTADOS_MAGIA = [
  "0 Por contactar",
  "1 Intentando",
  "2 Contacto conseguido",
  "3 Primer mensaje enviado",
  "4 Ha respondido",
  "5 Propuesta enviada",
  "6 En conversación",
  "7 Ganado",
  "8 Perdido",
  "9 Aparcado",
] as const;

export function faseMagia(estado: string | null | undefined): number {
  const m = /^(\d+)/.exec(estado ?? "");
  return m ? Number(m[1]) : -1;
}

const hoy = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
const sumar = (iso: string, dias: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const laborables = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  let k = n;
  while (k > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) k--;
  }
  return d.toISOString().slice(0, 10);
};
const sumarMeses = (iso: string, meses: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + meses);
  return d.toISOString().slice(0, 10);
};

/** Dos meses antes de la temporada del cliente (mes_temporada o el mes del último evento), nunca antes de 60 días. */
export function antesDeTemporada(f: Ficha): string {
  const h = hoy();
  const mes = f.mes_temporada ?? (f.fecha_ultimo_evento ? Number(f.fecha_ultimo_evento.slice(5, 7)) : null);
  if (!mes) return sumar(h, 182);
  const m = ((mes - 3 + 12) % 12) + 1;
  let y = Number(h.slice(0, 4));
  let fecha = `${y}-${String(m).padStart(2, "0")}-01`;
  while (fecha <= sumar(h, 60)) {
    y++;
    fecha = `${y}-${String(m).padStart(2, "0")}-01`;
  }
  return fecha;
}

export interface Ficha {
  id: string;
  nombre: string;
  segmento: string | null;
  tipo_entidad: string | null;
  estado: string;
  canal: string | null;
  idioma: string | null;
  email: string | null;
  telefono: string | null;
  responsable: string | null;
  responsable_email: string | null;
  responsable_tel: string | null;
  ultimo_evento: string | null;
  fecha_ultimo_evento: string | null;
  mes_temporada: number | null;
  proxima_accion: string | null;
  fecha_proxima_accion: string | null;
  bloqueado_por: string | null;
  nivel_autonomia: "A" | "B" | "C";
  localidad?: string | null;
  origen?: string | null;
  ficha_charlas?: string | null;
  // Vías F1 (pueden venir vacías antes del relleno: se calculan con lib/crm-vias).
  via?: string | null;
  publico?: string | null;
  condicion?: string | null;
}

/** Antiguo cliente que no tiene ningún evento en ESTA ficha: se le ofrece algo nuevo para él. */
export function publicoNuevoParaEl(f: Ficha, condicion: Condicion): boolean {
  return condicion === "antiguo" && !f.ultimo_evento && !f.fecha_ultimo_evento && (f.segmento ?? "").toLowerCase() !== "antiguo";
}

/** Cómo se aparca: el antiguo vuelve antes de su temporada (reactivación); el resto, check-in a +6 meses. */
function aparcado(f: Ficha, condicion: Condicion, h: string): Record<string, unknown> {
  return condicion === "antiguo" && !publicoNuevoParaEl(f, condicion)
    ? { estado: "9 Aparcado", proxima_accion: "Reactivación", fecha_proxima_accion: antesDeTemporada(f) }
    : { estado: "9 Aparcado", proxima_accion: "Check-in", fecha_proxima_accion: sumarMeses(h, 6) };
}

export type Canal = "mail" | "whatsapp" | "llamada" | "ninguno";

export function telefonoWa(t: string | null | undefined): string | null {
  const d = (t ?? "").split(/[\/;,]/)[0].replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 9) return `34${d}`;
  if (d.startsWith("0034")) return d.slice(2);
  return d;
}

/** Canal por el que se escribe a esta ficha, y a quién. */
export function canalDe(f: Ficha): { canal: Canal; destinatario: string | null } {
  const mail = (f.responsable_email ?? f.email ?? "").split(/[\/;,\s]+/).find((e) => e.includes("@")) ?? null;
  const tel = telefonoWa(f.responsable_tel ?? f.telefono);
  const pref = (f.canal ?? "").toLowerCase();
  if (/whats/.test(pref) && tel) return { canal: "whatsapp", destinatario: tel };
  if (/mail/.test(pref) && mail) return { canal: "mail", destinatario: mail };
  if (mail) return { canal: "mail", destinatario: mail };
  if (tel) return { canal: "whatsapp", destinatario: tel };
  return { canal: "llamada", destinatario: null };
}

interface Decision {
  tipo: string;
  nivel: "A" | "B" | "C";
  conMensaje: boolean;
  instrucciones: string;
  cambios: Record<string, unknown>;
  nota?: string;
  /** Texto fijo (sin IA): se usa tal cual cuando el canal es correo. */
  borrador?: { asunto: string | null; cuerpo: string };
  /** El texto fijo vale también para WhatsApp (mensajes comunes MSG 06/07), no solo para correo. */
  fijoEnWhatsapp?: boolean;
}


// ── Agencias de eventos (guion: vault, Vías/Agencias/Guion — primer mail a agencias) ──
const FIRMA_AGENCIA = "Alain Zulaika · Niala\n688 821 488 · contacto@alainzulaika.com · alainzulaika.com";
const PRESENTACION_AGENCIA = "Soy Alain Zulaika, mago profesional de Elgoibar (Niala). Llevo 12 años actuando, con más de 200 eventos en empresas, ferias, congresos y celebraciones familiares.";

/** Primer nombre de "Nombre Apellido (cargo…)"; null si no hay responsable. */
function primerNombre(r: string | null | undefined): string | null {
  const n = (r ?? "").replace(/\(.*?\)/g, "").trim().split(/\s+/)[0];
  return n ? n : null;
}

function mailAgencia1B(): { asunto: string; cuerpo: string } {
  return {
    asunto: "¿A quién puedo escribir para proveedores de espectáculos?",
    cuerpo: `Hola:\n\n${PRESENTACION_AGENCIA}\n\nMe gustaría trabajar con agencias como proveedor. ¿Podríais decirme con quién de vuestro equipo me conviene hablar para proveedores de espectáculos o animación?\n\nCon un nombre o un email me vale. Gracias,\n\n${FIRMA_AGENCIA}`,
  };
}
function mailAgencia1A(nombre: string): { asunto: string; cuerpo: string } {
  return {
    asunto: "Una pregunta rápida sobre espectáculos para vuestros eventos",
    cuerpo: `Hola ${nombre}:\n\n${PRESENTACION_AGENCIA}\n\nMe gustaría trabajar con agencias como proveedor y prefiero acertar con lo que os hace falta antes que mandaros un catálogo.\n\nUna pregunta: cuando un cliente os pide magia o un espectáculo, ¿qué formato os cuesta más encontrar bien resuelto? (cóctel itinerante, presentador, show de sobremesa, algo para público familiar…)\n\nCon una línea me vale. Gracias,\n\n${FIRMA_AGENCIA}`,
  };
}
// Dentro de un hilo abierto: sin saludo ni firma (regla aprendida 1).
const RECORDATORIO_AGENCIA_1B = "Escribo de nuevo por si mi mensaje se quedó entre los demás: ¿me podéis decir con quién de vuestro equipo hablar para proveedores de espectáculos? Con un nombre me vale.";
const RECORDATORIO_AGENCIA_1A = "Te escribo de nuevo por si se te pasó: ¿qué formato de espectáculo os cuesta más encontrar bien resuelto? Con una línea me vale.";

/**
 * Agencia sin email (solo formulario web o teléfono): el texto del guion que toca
 * según la fase y lo que se apunta en la ficha cuando Alain lo manda a mano.
 * En un formulario no hay hilo, así que el recordatorio lleva saludo y firma.
 */
export function envioManualAgencia(f: { responsable: string | null; estado: string | null }): { etiqueta: string; texto: string; cambios: Record<string, unknown> } {
  const nombre = primerNombre(f.responsable);
  const h = hoy();
  if (faseMagia(f.estado) === 3) {
    const r = nombre ? RECORDATORIO_AGENCIA_1A : RECORDATORIO_AGENCIA_1B;
    return {
      etiqueta: "Recordatorio único (a mano)",
      texto: `${nombre ? `Hola ${nombre}:` : "Hola:"}\n\nOs escribí hace unos días. ${r}\n\nGracias,\n\n${FIRMA_AGENCIA}`,
      cambios: { estado: "9 Aparcado", proxima_accion: "Check-in (agencia)", fecha_proxima_accion: sumarMeses(h, 6) },
    };
  }
  const m = nombre ? mailAgencia1A(nombre) : mailAgencia1B();
  return {
    etiqueta: nombre ? "Agencia · primer mensaje a mano (formato)" : "Agencia · primer mensaje a mano (a quién escribir)",
    texto: m.cuerpo,
    cambios: { estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio único por su formulario web o teléfono (4 días laborables)", fecha_proxima_accion: laborables(h, 4) },
  };
}

export function decidirMagia(f: Ficha): Decision | null {
  const fase = faseMagia(f.estado);
  const pa = (f.proxima_accion ?? "").toLowerCase();
  const h = hoy();
  const seg = (f.segmento ?? "").toLowerCase();
  const particular = (f.tipo_entidad ?? "").toLowerCase() === "particular";
  const { canal } = canalDe(f);
  const condicion = condicionEfectiva(f, h);
  const publico = publicoEfectivo(f);
  const via = viaEfectiva(f);
  const esAgencia = publico === "agencia" || seg === "agencia";
  const esIntermediario = publico === "intermediario" || seg === "intermediario";
  const nuevoParaEl = publicoNuevoParaEl(f, condicion);
  // Sin protocolo propio: ni agencia, ni intermediario, ni recuperar, ni un antiguo de esta misma vía.
  const generico = !esAgencia && !esIntermediario && condicion !== "recuperar" && (condicion !== "antiguo" || nuevoParaEl);

  if (condicion === "no_contactar") return null;
  if (fase === 8) return null;
  if (f.bloqueado_por) {
    return { tipo: "revisar_bloqueo", nivel: "C", conMensaje: false, instrucciones: "", cambios: { fecha_proxima_accion: sumar(h, 30) }, nota: `Bloqueado por "${f.bloqueado_por}". Si sigue igual, +30 días; si el bloqueo se ha resuelto, escribe tú.` };
  }
  if (pa.startsWith("esperar") || pa.startsWith("espera ")) {
    return { tipo: "seguimiento", nivel: "C", conMensaje: true, instrucciones: `La ficha dice: "${f.proxima_accion}". Ha llegado la fecha. Si procede un toque suave (Mensajes comunes · Seguimiento corto), redáctalo en dos frases por el canal de la ficha; si no procede, responder = false y propón mover la fecha.`, cambios: { fecha_proxima_accion: laborables(h, 3) }, nota: `Estabas esperando: ${f.proxima_accion}` };
  }
  if (esAgencia && canal === "llamada" && fase !== 7) {
    return { tipo: "localizar_contacto", nivel: "C", conMensaje: false, instrucciones: "", cambios: { fecha_proxima_accion: sumar(h, 3) }, nota: fase === 3 ? "Agencia sin email a la que ya escribiste a mano: toca el recordatorio único por su formulario web (texto abajo) o, si ya tienes email, ponlo en la ficha." : "Agencia sin email: localiza el email general en su web, Google Maps o Instagram y ponlo en la ficha. Si solo tiene formulario web o teléfono, manda el texto de abajo por ahí y marca «Enviado por formulario web». No se llama hasta tener contacto con nombre. Al aplicar, la fecha pasa a +3 días." };
  }
  if (canal === "llamada" && fase !== 7) {
    return { tipo: "llamada_alain", nivel: "C", conMensaje: false, instrucciones: "", cambios: { fecha_proxima_accion: sumar(h, 7) }, nota: "La ficha no tiene correo ni teléfono con el que escribir: toca llamar o conseguir el contacto. Al aplicar, la fecha pasa a +7." };
  }

  // 7 Ganado: lo que haya programado es de Alain (cobro, confirmación, post-evento).
  if (fase === 7) {
    return { tipo: "revisar_ganado", nivel: "C", conMensaje: false, instrucciones: "", cambios: {}, nota: `Cliente ganado con acción programada: "${f.proxima_accion ?? "sin texto"}". Si el evento ya se hizo, aplica la regla post-evento (segmento antiguo, 9 Aparcado, 2 meses antes del aniversario) desde la ficha.` };
  }

  // Agencia que ya es cliente (Somos Experiences, Alara Bik): nada de textos en frío («¿con quién hablo?»).
  // Aparcada o sin empezar → check-in de agencias cada 6 meses (decisión de Alain, 1-12-2026); si la
  // conversación sigue (3 en adelante), el flujo de antiguos de más abajo (recordatorios, propuesta).
  if (esAgencia && condicion === "antiguo" && (fase === 0 || fase === 1 || fase === 2 || fase === 9)) {
    return {
      tipo: "check_in",
      nivel: "B",
      conMensaje: true,
      instrucciones: `Check-in semestral a una agencia de eventos que YA ha trabajado contigo (ultimo_evento: "${f.ultimo_evento ?? ""}"): mensaje corto y cercano por el canal indicado, que recuerde en una frase lo que hicisteis juntos y pregunte si tienen algo a la vista donde encaje magia. Sin presentarte como si no te conocieran, sin catálogo ni precios.`,
      cambios: { estado: "9 Aparcado", proxima_accion: "Check-in (agencia)", fecha_proxima_accion: sumarMeses(h, 6) },
    };
  }

  if (esAgencia && condicion !== "antiguo") {
    const nombre = primerNombre(f.responsable);
    if (fase === 0 || fase === 1 || fase === 2) {
      const m = nombre ? mailAgencia1A(nombre) : mailAgencia1B();
      return {
        tipo: nombre ? "agencia_1a" : "agencia_1b",
        nivel: "B",
        conMensaje: true,
        instrucciones: `Primer mail a una agencia de eventos (${nombre ? "con persona de contacto: pregunta por el formato" : "a un email general: pide a quién escribir"}). Texto fijo del guion, sin cambiar nada salvo que Alain indique otra cosa:\nAsunto: ${m.asunto}\n\n${m.cuerpo}`,
        cambios: { estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio único (4 días laborables). Sin llamar hasta tener contacto con nombre", fecha_proxima_accion: laborables(h, 4) },
        borrador: m,
        nota: nombre ? undefined : "Solo hay email general: este mail pide a quién escribir. No llamar.",
      };
    }
    if (fase === 3) {
      const texto = nombre ? RECORDATORIO_AGENCIA_1A : RECORDATORIO_AGENCIA_1B;
      return {
        tipo: "recordatorio_1",
        nivel: "A",
        conMensaje: true,
        instrucciones: `Recordatorio único a una agencia, dentro del mismo hilo, sin saludo ni firma. Texto fijo: ${texto}`,
        cambios: { estado: "9 Aparcado", proxima_accion: "Check-in (agencia)", fecha_proxima_accion: sumarMeses(h, 6) },
        borrador: { asunto: null, cuerpo: texto },
        nota: "Último toque: si no contesta, la ficha queda aparcada y vuelve a +6 meses.",
      };
    }
    if (fase === 9) {
      return {
        tipo: "check_in",
        nivel: "B",
        conMensaje: true,
        instrucciones: "Check-in semestral a una agencia de eventos: mensaje corto y cercano. Recuerda que sigues disponible y haz UNA pregunta fácil (qué formato les ha costado encontrar este año). Sin catálogo ni precios. Por el canal indicado.",
        cambios: { estado: "9 Aparcado", proxima_accion: "Check-in (agencia)", fecha_proxima_accion: sumarMeses(h, 6) },
      };
    }
    if (fase === 4) {
      return {
        tipo: "propuesta",
        nivel: "C",
        conMensaje: true,
        instrucciones: "Una agencia de eventos ha respondido. Mira en el Registro y en su respuesta QUÉ FORMATO dicen que les cuesta encontrar y propón solo ese formato (no un catálogo): una frase de qué incluye, que puedes mandar vídeo y condiciones, y que tienes seguro de responsabilidad civil. Sin precio si la ficha no lo trae; en ese caso pregunta fecha y tipo de evento. En nota_para_alain deja el formato que han dicho.",
        cambios: { estado: "5 Propuesta enviada", proxima_accion: "Seguimiento de la propuesta (3 días laborables)", fecha_proxima_accion: laborables(h, 3) },
      };
    }
  }

  // Check-in semestral solo para el intermediario aparcado o sin empezar. Con una propuesta enviada (5) o una conversación (6)
  // manda el flujo de abajo (aviso de validez MSG 06 / pedir el no MSG 07 / seguimiento): el 3-12-2026 Lekim Animaciones,
  // con su presupuesto a punto de vencer, recibía un check-in en vez del aviso y no salía la tarjeta del MSG 06.
  if (esIntermediario && fase !== 5 && fase !== 6) {
    return {
      tipo: "check_in",
      nivel: "B",
      conMensaje: true,
      instrucciones: "Toca el check-in semestral a un intermediario (Intermediarios · Check-in): mensaje corto, cercano, sin pedir nada concreto más que saber cómo va y recordar que sigues disponible para lo que le llegue. Por el canal indicado.",
      cambios: { estado: "9 Aparcado", proxima_accion: "Check-in", fecha_proxima_accion: sumarMeses(h, 6) },
    };
  }

  if (condicion === "recuperar") {
    if (fase === 9 || fase === 0 || fase === 1 || fase === 2) {
      return {
        tipo: "recuperacion",
        nivel: "B",
        conMensaje: true,
        instrucciones: "Propuesta antigua que no se cerró: redacta el mensaje de recuperación (Recuperar · Mensaje) por el canal indicado, aludiendo a lo que se habló entonces (ultimo_evento y Registro) sin reprochar nada, y con una pregunta fácil para ver si ahora encaja.",
        cambios: { estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio único si no contesta", fecha_proxima_accion: laborables(h, 5) },
      };
    }
    if (fase === 3) {
      return {
        tipo: "recordatorio_1",
        nivel: "A",
        conMensaje: true,
        instrucciones: "Recordatorio único del mensaje de recuperación, dentro del mismo hilo (o como segundo WhatsApp): dos frases, con salida fácil. Sin saludo ni firma.",
        cambios: { estado: "9 Aparcado", proxima_accion: "Recuperación (2.º intento; si ya hubo dos en años distintos → 8 Perdido)", fecha_proxima_accion: sumarMeses(h, 12) },
        nota: "Si el Registro ya muestra dos intentos de recuperación en años distintos, el flujo dice 8 Perdido en vez de aparcar.",
      };
    }
  }

  // Antiguos de esta vía: flujo de «Antiguos» (reactivación por temporada y dos recordatorios).
  if (condicion === "antiguo" && !nuevoParaEl) {
    if (fase === 0 || fase === 1 || fase === 2 || fase === 9) {
      const variante = particular ? "C (particular: se pide recomendación, no repetir)" : canal === "whatsapp" ? "A (WhatsApp, trato cercano)" : "B (mail a empresa o institución)";
      return {
        tipo: "reactivacion",
        nivel: "B",
        conMensaje: true,
        instrucciones: `Toca la reactivación de un antiguo cliente (Antiguos · Reactivación, variante ${variante}) por el canal indicado, en el idioma de la ficha. Menciona lo que hicisteis (ultimo_evento) con naturalidad. Si estamos en octubre-noviembre y es empresa o ayuntamiento, gancho de Navidad / fin de año.${f.proxima_accion && !/^reactivaci/i.test(f.proxima_accion) ? ` La ficha indica además: "${f.proxima_accion}".` : ""}`,
        cambios: particular
          ? { estado: "9 Aparcado", proxima_accion: "Reactivación", fecha_proxima_accion: antesDeTemporada(f) }
          : { estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio 1 (4 días laborables)", fecha_proxima_accion: laborables(h, 4) },
        nota: particular ? "Particular: se le pide una recomendación y no se persigue. Al enviar, la ficha queda aparcada hasta antes de su temporada." : undefined,
      };
    }
    if (fase === 3) {
      if (/recordatorio 2|último|ultimo/.test(pa)) {
        return {
          tipo: "recordatorio_2",
          nivel: "A",
          conMensaje: true,
          instrucciones: "Recordatorio 2, el último (Antiguos · Recordatorios / textos de las tandas), dentro del hilo: cierre amable con salida fácil, dos o tres frases, sin saludo ni firma.",
          cambios: { estado: "9 Aparcado", proxima_accion: "Reactivación", fecha_proxima_accion: antesDeTemporada(f) },
        };
      }
      return {
        tipo: "recordatorio_1",
        nivel: "A",
        conMensaje: true,
        instrucciones: "Recordatorio 1 (Antiguos · Recordatorios / textos de las tandas), dentro del hilo: una o dos frases para ir cerrando el calendario, con salida fácil. Sin saludo ni firma.",
        cambios: { proxima_accion: "Recordatorio 2 (último), a los 7 días", fecha_proxima_accion: sumar(h, 7) },
      };
    }
  }

  // Sin protocolo propio (nuevo, referido, antiguo con algo nuevo para él…): primer mail de nivel C,
  // un recordatorio genérico y aparcar con «Check-in». Nunca textos ni pasos de antiguos.
  if (generico) {
    const quien = `vía ${NOMBRE_VIA[via]}${publico ? ` · público ${publico}` : ""} · condición ${condicion}`;
    if (fase === 0 || fase === 1 || fase === 2) {
      const extra =
        condicion === "referido"
          ? ` Es un referido (origen: "${f.origen ?? ""}"): el primer mensaje dice en una frase quién le ha recomendado contactar.`
          : nuevoParaEl
            ? ` Ya es cliente tuyo por otra vía (${f.ficha_charlas ? `ficha enlazada ${f.ficha_charlas}` : "ver Registro"}), pero esto es nuevo para él: preséntalo como algo distinto a lo que ya conoce, sin dar por hecho que lo ha contratado.`
            : " No es antiguo cliente: no hables de lo que hicisteis ni de repetir.";
      return {
        tipo: nuevoParaEl ? "primer_mail_publico_nuevo" : "primer_contacto",
        nivel: "C",
        conMensaje: true,
        instrucciones: `Primer contacto con este prospecto (${quien}; origen: ${f.origen ?? ""}). Redacta el primer mensaje por el canal indicado según la Guía comercial y el contexto de la ficha (si hay un bloque "mensaje-listo" en el cuerpo, úsalo como base).${extra} Alain decide.`,
        cambios: { estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio genérico (4 días laborables)", fecha_proxima_accion: laborables(h, 4) },
      };
    }
    if (fase === 9) {
      return {
        tipo: "check_in",
        nivel: "C",
        conMensaje: true,
        instrucciones: `Check-in a un prospecto aparcado que NO es antiguo cliente (${quien}): mensaje corto y cercano por el canal indicado, que recuerde en una frase lo último que se habló (Registro) y haga UNA pregunta fácil. No hables de "lo que hicisteis" ni de repetir: no ha habido evento. Sin catálogo ni precios.`,
        cambios: { estado: "9 Aparcado", proxima_accion: "Check-in", fecha_proxima_accion: sumarMeses(h, 6) },
      };
    }
    if (fase === 3) {
      return {
        tipo: "recordatorio_generico",
        nivel: "C",
        conMensaje: true,
        instrucciones: "Recordatorio único (Mensajes comunes · Seguimiento corto) dentro del hilo: una o dos frases, con salida fácil y la misma pregunta del primer mensaje. Sin saludo ni firma. No es antiguo cliente: nada de \"lo que hicisteis\" ni de cerrar el calendario de este año.",
        cambios: { estado: "9 Aparcado", proxima_accion: "Check-in", fecha_proxima_accion: sumarMeses(h, 6) },
        nota: "Último toque: si no contesta, la ficha queda aparcada con «Check-in» a +6 meses.",
      };
    }
  }
  if (fase === 4) {
    return {
      tipo: "propuesta",
      nivel: "C",
      conMensaje: true,
      instrucciones: "Han respondido y falta la propuesta (Antiguos · Propuesta y cierre). Redacta la propuesta por escrito solo si los datos están en la ficha o el Registro (formato, fecha, importe del último evento); si falta algo, redacta en su lugar el mensaje que lo pida (una sola pregunta) o propón una llamada. Recuerda en nota_para_alain el nivel de cobro que aplica según la Guía.",
      cambios: { estado: "5 Propuesta enviada", proxima_accion: "Seguimiento de la propuesta (3 días laborables)", fecha_proxima_accion: laborables(h, 3) },
    };
  }
  if (fase === 5) {
    // Presupuesto con validez: aviso → pedir el no → aparcar o liberar (texto fijo, sin IA).
    const p = leerPaso(f.proxima_accion);
    const eu = (f.idioma ?? "").toLowerCase() === "eu";
    const nombre = nombreSaludo(f.responsable, eu);
    if (p.paso === "aviso") {
      const validez = p.validez ?? laborableSiguiente(f.fecha_proxima_accion ?? h);
      return {
        tipo: "aviso_validez",
        nivel: "B",
        conMensaje: true,
        instrucciones: "Aviso de fin de validez del presupuesto (Mensajes comunes · MSG 06), dentro del mismo hilo. Texto fijo.",
        cambios: { proxima_accion: textoPasoPedirNo(p.numero), fecha_proxima_accion: validez },
        borrador: { asunto: null, cuerpo: mensajeValidez("aviso", { eu, nombre, validez, hoy: h }) },
        fijoEnWhatsapp: true,
        nota: `${p.numero ?? "El presupuesto"} vale hasta el ${validez}. Si no contesta, ese día toca pedir el no (MSG 07).`,
      };
    }
    if (p.paso === "pedir_no") {
      const validez = f.fecha_proxima_accion ?? h;
      return {
        tipo: "pedir_no",
        nivel: "B",
        conMensaje: true,
        instrucciones: "Último día de validez del presupuesto: pedir el no (Mensajes comunes · MSG 07), dentro del mismo hilo. Texto fijo.",
        cambios: { proxima_accion: PASO_FIN, fecha_proxima_accion: laborableSiguiente(validez) },
        borrador: { asunto: null, cuerpo: mensajeValidez("pedir_no", { eu, nombre, validez, hoy: h }) },
        fijoEnWhatsapp: true,
        nota: "Si no contesta, el siguiente día laborable se decide: liberar la fecha o aparcar. No hay más mensajes de seguimiento.",
      };
    }
    if (p.paso === "fin") {
      return {
        tipo: "fin_validez",
        nivel: "C",
        conMensaje: false,
        instrucciones: "",
        cambios: aparcado(f, condicion, h),
        nota: "Venció el presupuesto sin respuesta y no se manda nada más. Si tenías la fecha bloqueada, manda tú MSG 01 (liberación de fecha) por el mismo hilo; si no, aplica: queda en 9 Aparcado hasta antes de su temporada (cambia la fecha aquí si prefieres otra).",
      };
    }
  }
  if (fase === 5 || fase === 6) {
    if (/cierre/.test(pa)) {
      return { tipo: "cierre", nivel: "B", conMensaje: true, instrucciones: "Cierre suave (Mensajes comunes · Cierre suave) dentro del hilo: dos frases, sin presión, con salida fácil. Sin saludo ni firma.", cambios: { proxima_accion: "Aparcar si no contesta", fecha_proxima_accion: laborables(h, 5) } };
    }
    if (/aparcar/.test(pa)) {
      return { tipo: "aparcar", nivel: "A", conMensaje: false, instrucciones: "", cambios: aparcado(f, condicion, h), nota: condicion === "antiguo" ? "Sin respuesta tras el cierre: se aparca hasta antes de su temporada." : "Sin respuesta tras el cierre: se aparca con «Check-in» a +6 meses." };
    }
    return {
      tipo: "seguimiento",
      nivel: "B",
      conMensaje: true,
      instrucciones: fase === 5 ? "Seguimiento de la propuesta (Mensajes comunes · Seguimiento propuesta) dentro del hilo: una pregunta fácil (¿lo habéis podido ver / comentar?). Sin saludo ni firma." : "Conversación que se ha enfriado: seguimiento corto dentro del hilo con la única pregunta que desbloquea (fecha, formato o a quién va la propuesta). Sin saludo ni firma.",
      cambios: { proxima_accion: "Cierre suave si no contesta", fecha_proxima_accion: laborables(h, 5) },
    };
  }
  return null;
}

export interface ResumenMotorMagia {
  activo: boolean;
  revisados: number;
  creadas: number;
  ya_abiertas: number;
  /** Primeros mails aplazados por el anti-doble contacto (otra vía escribió a la misma entidad hace poco). */
  aplazadas: string[];
  errores: string[];
  pendientes_restantes: number;
}

export async function tareasPorFechaMagia(opciones: { presupuestoMs: number }): Promise<ResumenMotorMagia> {
  const inicio = Date.now();
  const sb = supabaseCharlas();
  const res: ResumenMotorMagia = { activo: true, revisados: 0, creadas: 0, ya_abiertas: 0, aplazadas: [], errores: [], pendientes_restantes: 0 };
  const { data: cfgs } = await sb.from("charlas_config").select("clave, valor").in("clave", ["magia_activo", "magia_por_dia"]);
  const cfg = Object.fromEntries((cfgs ?? []).map((c) => [c.clave, c.valor]));
  if (cfg.magia_activo === false) return { ...res, activo: false };
  const tope = Number(cfg.magia_por_dia ?? 10);

  // El tope cuenta solo las tarjetas que crea este motor (contexto.programada) y que siguen vivas:
  // las de respuesta/actualización de correo entrante y las descartadas no deben comerse el cupo
  // (19-nov: Evenire se quedó sin tarjeta dos días porque el cupo de 10 se agotó con ellas).
  const { count: hoyYa } = await sb.from("crm_tareas").select("id", { count: "exact", head: true }).eq("carril", "magia").eq("contexto->>programada", "true").neq("estado", "descartada").gte("creado_en", `${hoy()}T00:00:00+01:00`);
  const cupo = Math.max(0, tope - (hoyYa ?? 0));
  if (!cupo) return res;

  const { data: fichas } = await sb
    .from("crm_fichas")
    .select("*")
    .eq("carril", "magia")
    .lte("fecha_proxima_accion", hoy())
    .not("estado", "like", "8%")
    .or("condicion.is.null,condicion.neq.no_contactar")
    .order("prioridad", { ascending: true, nullsFirst: false })
    .order("fecha_proxima_accion");
  const primeros = await primerosMailsRecientes().catch(() => [] as PrimerMail[]);
  // Primero se cierran las tarjetas que ya no tocan (la ficha cambió de fase): si no, bloquean la que sí toca.
  await cerrarTareasObsoletasMagia(sb).catch(() => null);
  const { data: abiertas } = await sb.from("crm_tareas").select("ficha_id").eq("carril", "magia").in("estado", ["revisar", "pendiente", "aprobada"]);
  const conTarea = new Set((abiertas ?? []).map((t) => t.ficha_id as string));
  const { data: recientes } = await sb.from("crm_mensajes").select("ficha_id, direccion, fecha").gte("fecha", new Date(Date.now() - 21 * 86400000).toISOString()).not("ficha_id", "is", null).order("fecha");
  const ultimo = new Map<string, string>();
  for (const m of recientes ?? []) ultimo.set(m.ficha_id as string, m.direccion as string);

  const cola = ((fichas ?? []) as Ficha[]).filter((f) => {
    if (conTarea.has(f.id)) {
      res.ya_abiertas++;
      return false;
    }
    return true;
  });
  let i = 0;
  for (; i < cola.length && res.creadas + res.errores.length < cupo; i++) {
    if (Date.now() - inicio > opciones.presupuestoMs) break;
    const f = cola[i];
    res.revisados++;
    await guardarViaCalculada(f).catch(() => null);
    let d = decidirMagia(f);
    if (!d) continue;
    if (TIPOS_PRIMER_MAIL.has(d.tipo)) {
      const via = viaEfectiva(f);
      const choque = choqueDobleContacto(f, via, primeros, hoy());
      if (choque) {
        await aplazarPorDobleContacto(f, choque).catch((e) => res.errores.push(`${f.nombre}: ${(e as Error).message}`));
        res.aplazadas.push(`${f.nombre} → ${choque.libre} (ya se escribió a «${choque.con.nombre}», vía ${choque.con.via}, el ${choque.con.fecha})`);
        continue;
      }
      // Lo que se cree en esta pasada también cuenta para las siguientes fichas.
      primeros.push({ via, fecha: hoy(), nombre: f.nombre, dominios: [f.email, f.responsable_email].map(dominioEntidad).filter((x): x is string => !!x), enlaces: [f.nombre] });
    }
    if (ultimo.get(f.id) === "entrante") {
      d = { tipo: "revisar_correo", nivel: "C", conMensaje: false, instrucciones: "", cambios: { fecha_proxima_accion: sumar(hoy(), 7) }, nota: `Tocaba "${etiquetaMagia(d.tipo).toLowerCase()}", pero lo último es un correo suyo sin respuesta tuya. Decide desde la ficha.` };
    }
    try {
      await crearTareaMagia(f, d);
      res.creadas++;
    } catch (e) {
      res.errores.push(`${f.nombre}: ${(e as Error).message}`);
    }
  }
  res.pendientes_restantes = cola.length - i;
  return res;
}

/**
 * Vía y condición calculadas, guardadas en la ficha cuando faltan (fichas nuevas del
 * vault o del buscador) o cuando la condición ha cambiado por un evento hecho
 * (post-evento.mjs pasa la ficha a segmento antiguo). Nunca pisa «no_contactar»
 * ni una vía o un público puestos a mano.
 */
async function guardarViaCalculada(f: Ficha) {
  const cambios: Record<string, unknown> = {};
  if (!f.via) cambios.via = viaEfectiva(f);
  if (!f.publico) {
    const p = publicoEfectivo(f);
    if (p) cambios.publico = p;
  }
  const c = condicionEfectiva(f, hoy());
  if (f.condicion !== "no_contactar" && c !== f.condicion) cambios.condicion = c;
  if (!Object.keys(cambios).length) return;
  await supabaseCharlas().from("crm_fichas").update({ ...cambios, actualizado_por: "sistema" }).eq("id", f.id);
  Object.assign(f, cambios);
}

/** Primeros mails de los últimos 21 días en todas las vías (crm_tareas y charlas_tareas). Solo lectura. */
async function primerosMailsRecientes(): Promise<PrimerMail[]> {
  const sb = supabaseCharlas();
  const desde = new Date(Date.now() - 21 * 86400000).toISOString();
  const vivas = ["enviada", "revisar", "pendiente", "aprobada"];
  const [crm, charlas] = await Promise.all([
    sb.from("crm_tareas").select("via, estado, destinatario, creado_en, resuelto_en, ficha:crm_fichas(nombre, via, segmento, tipo_entidad, ultimo_evento, carril, email, responsable_email, ficha_charlas)").in("tipo", [...TIPOS_PRIMER_MAIL]).in("estado", vivas).gte("creado_en", desde),
    sb.from("charlas_tareas").select("estado, destinatario, creado_en, resuelto_en, centro:charlas_centros(nombre, ficha_cliente, email_centro, responsable_email)").in("tipo", TIPOS_PRIMER_MAIL_CHARLAS).in("estado", vivas).gte("creado_en", desde),
  ]);
  const uno = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);
  const dia = (t: { estado: string; creado_en: string; resuelto_en: string | null }) => (t.estado === "enviada" && t.resuelto_en ? t.resuelto_en : t.creado_en).slice(0, 10);
  const enlace = (s: unknown) => (/\[\[([^\]|]+)/.exec(String(s ?? ""))?.[1] ?? "").trim();
  const out: PrimerMail[] = [];
  for (const t of (crm.data ?? []) as unknown as { via: string | null; estado: string; destinatario: string | null; creado_en: string; resuelto_en: string | null; ficha: Record<string, string | null> | Record<string, string | null>[] | null }[]) {
    const fi = uno(t.ficha);
    if (!fi) continue;
    out.push({ via: t.via ?? fi.via ?? viaEfectiva(fi), fecha: dia(t), nombre: String(fi.nombre), dominios: [t.destinatario, fi.email, fi.responsable_email].map(dominioEntidad).filter((x): x is string => !!x), enlaces: [String(fi.nombre), enlace(fi.ficha_charlas)].filter(Boolean) });
  }
  for (const t of (charlas.data ?? []) as unknown as { estado: string; destinatario: string | null; creado_en: string; resuelto_en: string | null; centro: Record<string, string | null> | Record<string, string | null>[] | null }[]) {
    const c = uno(t.centro);
    if (!c) continue;
    out.push({ via: "charlas", fecha: dia(t), nombre: String(c.nombre), dominios: [t.destinatario, c.email_centro, c.responsable_email].map(dominioEntidad).filter((x): x is string => !!x), enlaces: [String(c.nombre), enlace(c.ficha_cliente)].filter(Boolean) });
  }
  return out;
}

/** Anti-doble contacto: la ficha espera al primer día libre y el motivo queda en su Registro. */
async function aplazarPorDobleContacto(f: Ficha, choque: { con: PrimerMail; libre: string }) {
  const sb = supabaseCharlas();
  const texto = `Primer mail aplazado al ${choque.libre.split("-").reverse().join("-")}: a esta entidad ya se le escribió por la vía ${NOMBRE_VIA[choque.con.via as keyof typeof NOMBRE_VIA] ?? choque.con.via} («${choque.con.nombre}», ${choque.con.fecha.split("-").reverse().join("-")}). Regla: dos vías no escriben a la misma entidad en menos de 10 días laborables.`;
  await sb.from("crm_fichas").update({ fecha_proxima_accion: choque.libre, actualizado_por: "sistema" }).eq("id", f.id);
  await sb.from("crm_interacciones").insert({ ficha_id: f.id, fecha: hoy(), canal: "Sistema", texto, orden: 600, origen: "sistema" });
}

function urgenciaMagia(tipo: string, clasificacion?: string | null): { urgencia: 1 | 2 | 3; motivo: string } {
  if (clasificacion === "interesado" || clasificacion === "da_fecha") return { urgencia: 3, motivo: "Quiere repetir o da fecha: cerrar" };
  if (clasificacion === "pide_propuesta" || tipo === "propuesta") return { urgencia: 2, motivo: "Hay que mandar la propuesta" };
  if (clasificacion === "recomienda") return { urgencia: 2, motivo: "Te pasan un contacto" };
  if (tipo === "aviso_validez" || tipo === "pedir_no") return { urgencia: 2, motivo: "El presupuesto está a punto de vencer: hoy toca este mensaje" };
  if (tipo === "respuesta" || tipo === "revisar_correo" || tipo === "llamada_alain" || tipo === "fin_validez") return { urgencia: 2, motivo: "Hay algo que decidir" };
  return { urgencia: 1, motivo: "Paso programado del flujo" };
}

async function crearTareaMagia(f: Ficha, d: Decision) {
  const sb = supabaseCharlas();
  const { canal, destinatario } = canalDe(f);
  const nivel: "A" | "B" | "C" = f.nivel_autonomia === "C" ? "C" : d.nivel;
  const idioma: "es" | "eu" = (f.idioma ?? "").toLowerCase() === "eu" ? "eu" : "es";
  if (await tarjetaYaCreada("crm_tareas", "ficha_id", f.id, [d.tipo], d.conMensaje && canal === "mail" ? destinatario : null)) return; // ya creada (pasada paralela; con email corregido sí sale)
  const { urgencia, motivo } = urgenciaMagia(d.tipo);
  const base = {
    ficha_id: f.id,
    carril: "magia",
    tipo: d.tipo,
    canal: d.conMensaje ? (canal === "llamada" ? "ninguno" : canal) : "ninguno",
    nivel,
    urgencia,
    urgencia_motivo: motivo,
    estado: "revisar",
    idioma,
    cambios_crm: d.cambios,
    destinatario: d.conMensaje ? destinatario : null,
    nota_para_alain: d.nota ?? null,
    editado: false,
  };
  if (!d.conMensaje || canal === "llamada") {
    await sb.from("crm_tareas").insert({ ...base, contexto: { programada: true, estado_ficha: f.estado, resumen: etiquetaMagia(d.tipo), clasificacion: d.tipo } });
    return;
  }
  if (d.borrador && (canal === "mail" || (canal === "whatsapp" && d.fijoEnWhatsapp))) {
    // Texto fijo del guion: sin llamada a la IA, el borrador sale exacto.
    await sb.from("crm_tareas").insert({
      ...base,
      contexto: { programada: true, estado_ficha: f.estado, clasificacion: d.tipo, instrucciones: d.instrucciones, canal_ia: canal, resumen: etiquetaMagia(d.tipo), confianza: 1, etiqueta_principal: null, alternativa: null, redaccion: "texto_fijo" },
      borrador_asunto: canal === "mail" ? d.borrador.asunto : null,
      borrador_texto: d.borrador.cuerpo,
    });
    return;
  }
  const [{ data: ficha }, { data: registro }, { data: hilo }] = await Promise.all([
    sb.from("crm_fichas").select("*").eq("id", f.id).single(),
    sb.from("crm_interacciones").select("fecha, canal, texto").eq("ficha_id", f.id).order("fecha", { ascending: true, nullsFirst: true }).order("orden"),
    sb.from("crm_mensajes").select("direccion, fecha, de, asunto, texto").eq("ficha_id", f.id).order("fecha", { ascending: false }).limit(6),
  ]);
  const { frontmatter_raw, cuerpo_despues, creado_en, actualizado_en, actualizado_por, id, ...limpia } = ficha ?? {};
  void frontmatter_raw; void cuerpo_despues; void creado_en; void actualizado_en; void actualizado_por; void id;
  const r = await procesarMagiaConIA({
    ficha: limpia,
    registro: (registro ?? []).slice(-40),
    hilo: (hilo ?? []).reverse(),
    programada: { tipo: d.tipo, canal: canal === "whatsapp" ? "whatsapp" : "mail", instrucciones: d.instrucciones, destinatario },
  });
  if (await tarjetaYaCreada("crm_tareas", "ficha_id", f.id, [d.tipo], d.conMensaje && canal === "mail" ? destinatario : null)) return; // la IA tarda: otra pasada pudo crearla mientras tanto
  await sb.from("crm_tareas").insert({
    ...base,
    contexto: {
      programada: true,
      // Fase de la ficha al crear la tarjeta: si cambia, la tarjeta se cierra sola (lib/crm-tareas-obsoletas).
      estado_ficha: f.estado,
      clasificacion: d.tipo,
      instrucciones: d.instrucciones,
      canal_ia: canal === "whatsapp" ? "whatsapp" : "mail",
      resumen: r.resumen || etiquetaMagia(d.tipo),
      confianza: r.confianza,
      faltan_datos: r.faltan_datos,
      etiqueta_principal: r.alternativa?.etiqueta_principal ?? null,
      alternativa: r.alternativa ? { etiqueta: r.alternativa.etiqueta, asunto: r.alternativa.asunto, cuerpo: r.alternativa.cuerpo } : null,
    },
    borrador_asunto: canal === "mail" ? r.respuesta?.asunto ?? null : null,
    borrador_texto: r.respuesta?.cuerpo ?? null,
    cambios_crm: d.cambios,
    nota_para_alain: [d.nota, r.nota_para_alain].filter(Boolean).join(" · ") || null,
  });
}

/** Vuelve a redactar una tarea programada con una indicación de Alain. */
export async function regenerarTareaMagia(tareaId: string, instruccion: string) {
  const sb = supabaseCharlas();
  const { data: t } = await sb.from("crm_tareas").select("*").eq("id", tareaId).single();
  if (!t) throw new Error("Tarea no encontrada.");
  const [{ data: ficha }, { data: registro }, { data: hilo }] = await Promise.all([
    sb.from("crm_fichas").select("*").eq("id", t.ficha_id).single(),
    sb.from("crm_interacciones").select("fecha, canal, texto").eq("ficha_id", t.ficha_id).order("fecha", { ascending: true, nullsFirst: true }).order("orden"),
    sb.from("crm_mensajes").select("direccion, fecha, de, asunto, texto").eq("ficha_id", t.ficha_id).order("fecha", { ascending: false }).limit(6),
  ]);
  if (!ficha) throw new Error("Ficha no encontrada.");
  const { frontmatter_raw, cuerpo_despues, creado_en, actualizado_en, actualizado_por, id, ...limpia } = ficha;
  void frontmatter_raw; void cuerpo_despues; void creado_en; void actualizado_en; void actualizado_por; void id;
  const ctx = (t.contexto ?? {}) as { instrucciones?: string; canal_ia?: "mail" | "whatsapp" };
  const r = await procesarMagiaConIA({
    ficha: limpia,
    registro: (registro ?? []).slice(-40),
    hilo: (hilo ?? []).reverse(),
    programada: { tipo: t.tipo, canal: ctx.canal_ia ?? (t.canal === "whatsapp" ? "whatsapp" : "mail"), instrucciones: ctx.instrucciones ?? `Vuelve a redactar: ${etiquetaMagia(t.tipo)}.`, destinatario: t.destinatario },
    instruccion_extra: instruccion,
  });
  await sb
    .from("crm_tareas")
    .update({
      borrador_asunto: t.canal === "mail" ? r.respuesta?.asunto ?? t.borrador_asunto : null,
      borrador_texto: r.respuesta?.cuerpo ?? t.borrador_texto,
      contexto: { ...ctx, resumen: r.resumen, instruccion: instruccion, faltan_datos: r.faltan_datos, etiqueta_principal: r.alternativa?.etiqueta_principal ?? null, alternativa: r.alternativa ? { etiqueta: r.alternativa.etiqueta, asunto: r.alternativa.asunto, cuerpo: r.alternativa.cuerpo } : null },
      nota_para_alain: r.nota_para_alain ?? t.nota_para_alain,
    })
    .eq("id", t.id);
}

/** Correo entrante asociado a una ficha de magia: lo lee la IA y crea la tarjeta. */
export async function procesarEntranteMagia(mensajeId: string, instruccion?: string): Promise<{ resultado: ResultadoMagia; tarea: string | null }> {
  const sb = supabaseCharlas();
  const { data: m } = await sb.from("crm_mensajes").select("*").eq("id", mensajeId).single();
  if (!m?.ficha_id) throw new Error("Mensaje sin ficha.");
  const [{ data: ficha }, { data: registro }, { data: hilo }] = await Promise.all([
    sb.from("crm_fichas").select("*").eq("id", m.ficha_id).single(),
    sb.from("crm_interacciones").select("fecha, canal, texto").eq("ficha_id", m.ficha_id).order("fecha", { ascending: true, nullsFirst: true }).order("orden"),
    sb.from("crm_mensajes").select("direccion, fecha, de, asunto, texto").eq("ficha_id", m.ficha_id).neq("id", m.id).lt("fecha", m.fecha ?? new Date().toISOString()).order("fecha", { ascending: false }).limit(6),
  ]);
  if (!ficha) throw new Error("Ficha no encontrada.");
  const { frontmatter_raw, cuerpo_despues, creado_en, actualizado_en, actualizado_por, id, ...limpia } = ficha;
  void frontmatter_raw; void cuerpo_despues; void creado_en; void actualizado_en; void actualizado_por; void id;
  const r = await procesarMagiaConIA({ ficha: limpia, registro: (registro ?? []).slice(-40), hilo: (hilo ?? []).reverse(), correo: { de: m.de, asunto: m.asunto, fecha: m.fecha, texto: m.texto ?? "" }, instruccion_extra: instruccion }, m.id);

  if (!instruccion) {
    await sb.from("crm_interacciones").insert({ ficha_id: m.ficha_id, fecha: (m.fecha ?? new Date().toISOString()).slice(0, 10), canal: "Recibido", texto: r.resumen, orden: 500, origen: "sistema", mensaje_id: m.id });
  }
  await sb.from("crm_mensajes").update({ estado: "procesado", clasificacion: r.clasificacion, clasificacion_confianza: r.confianza, datos_extraidos: r.datos ?? {}, idioma: r.idioma, resumen: r.resumen, error: null }).eq("id", m.id);

  const cambios: Record<string, unknown> = { ...r.cambios_crm };
  for (const k of Object.keys(cambios)) if (cambios[k] === null || cambios[k] === undefined) delete cambios[k];
  const importante = ["interesado", "pide_propuesta", "da_fecha", "no_interesa", "recomienda", "pregunta"].includes(r.clasificacion) || r.necesita_alain || faseMagia(ficha.estado) >= 4;
  if (!r.responder && Object.keys(cambios).length === 0 && !importante) return { resultado: r, tarea: null };

  await sb.from("crm_tareas").update({ estado: "descartada", motivo: "Sustituida por una respuesta más reciente", resuelto_en: new Date().toISOString(), resuelto_por: "sistema" }).eq("ficha_id", m.ficha_id).in("estado", ["revisar", "pendiente"]).neq("mensaje_entrante_id", m.id);

  const nivel: "A" | "B" | "C" = r.necesita_alain || ficha.nivel_autonomia === "C" || faseMagia(ficha.estado) === 6 || r.confianza < 0.8 ? "C" : "B";
  const { urgencia, motivo } = urgenciaMagia("respuesta", r.clasificacion);
  const fila = {
    ficha_id: m.ficha_id,
    carril: "magia",
    tipo: r.responder ? "respuesta" : "actualizar_crm",
    canal: r.responder ? "mail" : "ninguno",
    nivel,
    urgencia,
    urgencia_motivo: motivo,
    estado: "revisar",
    idioma: r.idioma === "eu" ? "eu" : "es",
    mensaje_entrante_id: m.id,
    contexto: { clasificacion: r.clasificacion, confianza: r.confianza, resumen: r.resumen, datos: r.datos, faltan_datos: r.faltan_datos, etiqueta_principal: r.alternativa?.etiqueta_principal ?? null, alternativa: r.alternativa ? { etiqueta: r.alternativa.etiqueta, asunto: r.alternativa.asunto, cuerpo: r.alternativa.cuerpo } : null },
    borrador_asunto: r.respuesta?.asunto ?? null,
    borrador_texto: r.respuesta?.cuerpo ?? null,
    destinatario: m.de,
    cambios_crm: cambios,
    nota_para_alain: r.nota_para_alain ?? (!r.responder && importante ? "La IA no ve necesario contestar. Revísalo y cierra o mueve la fecha desde la ficha." : null),
    editado: false,
  };
  const { data: existente } = await sb.from("crm_tareas").select("id").eq("mensaje_entrante_id", m.id).in("estado", ["revisar", "pendiente"]).maybeSingle();
  if (existente) {
    await sb.from("crm_tareas").update(fila).eq("id", existente.id);
    return { resultado: r, tarea: existente.id };
  }
  const { data: nueva, error } = await sb.from("crm_tareas").insert(fila).select("id").single();
  if (error) throw new Error(error.message);
  return { resultado: r, tarea: nueva.id };
}

/** Procesa los correos entrantes de magia pendientes (los deja el lector en crm_mensajes). */
export async function procesarPendientesMagia(opciones: { presupuestoMs: number; limite?: number }) {
  const inicio = Date.now();
  const sb = supabaseCharlas();
  const res = { procesados: 0, tareas: 0, errores: [] as string[] };
  // Solo los de fichas de magia: los de leads de Entrenatzaile los procesa lib/leads-motor.ts.
  const { data: pendientes } = await sb.from("crm_mensajes").select("id, asunto, intentos, ficha:crm_fichas!inner(carril)").eq("direccion", "entrante").eq("estado", "nuevo").eq("ficha.carril", "magia").lt("intentos", 3).order("fecha").limit(opciones.limite ?? 5);
  for (const m of pendientes ?? []) {
    if (Date.now() - inicio > opciones.presupuestoMs) break;
    try {
      const r = await procesarEntranteMagia(m.id);
      res.procesados++;
      if (r.tarea) res.tareas++;
    } catch (e) {
      const intentos = (m.intentos ?? 0) + 1;
      await sb.from("crm_mensajes").update({ intentos, estado: intentos >= 3 ? "error" : "nuevo", error: (e as Error).message.slice(0, 500) }).eq("id", m.id);
      res.errores.push(`${m.asunto ?? m.id}: ${(e as Error).message}`);
    }
  }
  return res;
}

export function etiquetaMagia(tipo: string): string {
  return (
    {
      reactivacion: "Reactivación",
      recordatorio_1: "Recordatorio 1",
      recordatorio_2: "Recordatorio 2 (último)",
      recordatorio_generico: "Recordatorio único (seguimiento corto)",
      primer_mail_publico_nuevo: "Primer mail (cliente de otra vía, algo nuevo para él)",
      recuperacion: "Mensaje de recuperación",
      check_in: "Check-in",
      primer_contacto: "Primer contacto",
      agencia_1a: "Agencia · primer mail (pregunta por el formato)",
      agencia_1b: "Agencia · primer mail (pide a quién escribir)",
      localizar_contacto: "Localizar el email de la agencia",
      propuesta: "Propuesta",
      seguimiento: "Seguimiento",
      cierre: "Cierre suave",
      aviso_validez: "Aviso: el presupuesto vence (MSG 06)",
      pedir_no: "Pedir el no: el presupuesto vence hoy (MSG 07)",
      fin_validez: "Presupuesto vencido sin respuesta: liberar fecha o aparcar",
      aparcar: "Aparcar",
      revisar_bloqueo: "Revisar bloqueo",
      revisar_ganado: "Cliente ganado: acción programada",
      revisar_correo: "Correo suyo sin respuesta",
      llamada_alain: "Llamada / conseguir contacto",
      respuesta: "Respuesta",
      actualizar_crm: "Actualizar ficha",
    } as Record<string, string>
  )[tipo] ?? tipo;
}
