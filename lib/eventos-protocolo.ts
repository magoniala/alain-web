// Reglas del protocolo de eventos de magia (00 Protocolo de eventos del vault),
// escritas como datos. Aprobadas por Alain el 23-11-2026.
//
// Cada paso tiene fecha ideal y fecha límite. Ningún paso bloquea a otro: cada
// uno sale por su fecha. Los mensajes al cliente van a la Bandeja de Magia; lo
// interno (guion, material, ensayo, maleta…) va a la nota diaria y, si llega
// el límite sin marcar, avisa al móvil.
//
// Cambiar una fecha = cambiar este fichero. El cron recalcula los pasos
// pendientes de todos los eventos futuros en cada pasada.
//
// La correspondencia paso ↔ campo del frontmatter del vault (CLAVE_VAULT) está
// duplicada en scripts/crm/espejo-eventos.mjs: si se cambia aquí, cambiarla allí.

export type ClavePaso =
  | "mensaje_1"
  | "cartel"
  | "pago_80"
  | "guion"
  | "material"
  | "compartido"
  | "mensaje_7dias"
  | "ensayo"
  | "mensaje_vispera"
  | "maleta"
  | "post";

export type EstadoPaso = "pendiente" | "hecho" | "no_aplica";

export interface EventoBase {
  id: string;
  nombre: string;
  fecha_evento: string;
  estado_evento: string;
  tipo: "show" | "recurrente";
  fecha_cierre: string | null;
  frontmatter: Record<string, unknown>;
}

export interface PasoCalculado {
  clave: ClavePaso;
  tipo: "mensaje" | "interno";
  titulo: string;
  fecha_ideal: string;
  fecha_limite: string;
}

/** Campo del frontmatter del vault que refleja cada paso. */
export const CLAVE_VAULT: Record<ClavePaso, string> = {
  mensaje_1: "rider_enviado",
  cartel: "cartel_enviado",
  pago_80: "pago_resto",
  mensaje_7dias: "mensaje_7dias",
  mensaje_vispera: "mensaje_vispera",
  guion: "prep_guion",
  material: "prep_material",
  compartido: "prep_compartido",
  ensayo: "prep_ensayo",
  maleta: "prep_maleta",
  post: "prep_post",
};

export const ORDEN: ClavePaso[] = ["mensaje_1", "cartel", "pago_80", "guion", "material", "compartido", "mensaje_7dias", "ensayo", "mensaje_vispera", "maleta", "post"];

const DIA = 86400000;
export const sumar = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * DIA).toISOString().slice(0, 10);
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DIA);
const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);
export const hoyMadrid = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
export const horaMadrid = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(new Date()));

export const cancelado = (estado: string | null | undefined) => /cancel|anul|aplaz|suspend/i.test(estado ?? "");
/** Sesiones recurrentes (« · Sesión NN», como Eguzkilore): solo guion y maleta (decisión de Alain, 23-11-2026). */
export const esRecurrente = (nombre: string) => /·\s*Sesi[oó]n/i.test(nombre);

/** Formato del evento para componer los mensajes: un solo sitio, o varios locales / itinerante (4-12-2026). */
export type Formato = "sitio" | "itinerante";
/** Manda el campo `formato` del evento (lo pone el panel al editar); si está vacío, se deduce del nombre, el show y el lugar. */
export function formatoDe(ev: { nombre: string; frontmatter?: Record<string, unknown> | null }): Formato {
  const f = String(ev.frontmatter?.formato ?? "").trim().toLowerCase();
  if (/itiner|varios|locales/.test(f)) return "itinerante";
  if (/sitio|fijo|uno/.test(f)) return "sitio";
  const t = `${ev.nombre} ${ev.frontmatter?.show_base ?? ""} ${ev.frontmatter?.lugar ?? ""}`;
  return /itinerant|ibiltari|\bbares\b|\blocales\b|tabernak|kalejira|de bar en bar|ruta de/i.test(t) ? "itinerante" : "sitio";
}

/** Idioma de los mensajes: manda el del evento (`idioma`, se elige en el panel); si no, el de la ficha; si tampoco, euskera. */
export const idiomaMensajes = (fmIdioma: unknown, fichaIdioma: string | null | undefined): "es" | "eu" => {
  const e = String(fmIdioma ?? "").trim().toLowerCase();
  if (e === "es" || e === "eu") return e;
  return fichaIdioma === "es" ? "es" : "eu";
};
const conReserva = (viaPago: unknown) => /reserva/i.test(String(viaPago ?? "")) && !/sin reserva/i.test(String(viaPago ?? ""));

/** Valor del frontmatter → estado del paso. Vacío = pendiente; "-" = no aplica; cualquier otra cosa (sí, true, fecha) = hecho. */
export function estadoDeValor(v: unknown): { estado: EstadoPaso; fecha: string | null } {
  const s = String(v ?? "").trim().replace(/^["']|["']$/g, "");
  if (!s || /^(false|null|~)$/i.test(s)) return { estado: "pendiente", fecha: null };
  if (/^(-|—|n\/a|no aplica)$/i.test(s)) return { estado: "no_aplica", fecha: null };
  return { estado: "hecho", fecha: /^\d{4}-\d{2}-\d{2}/.exec(s)?.[0] ?? null };
}

/**
 * Los pasos que le tocan a un evento, con sus fechas.
 * `otros`: el resto de eventos (para «material compartido»). `hoy`: fecha de referencia
 * para los eventos que se cerraron sin fecha de cierre (importados del vault).
 */
export function pasosDelEvento(ev: EventoBase, otros: { id: string; nombre: string; fecha_evento: string; estado_evento: string }[], hoy: string): PasoCalculado[] {
  const f = ev.fecha_evento;
  const cierre = ev.fecha_cierre ?? hoy;
  const d = (n: number) => sumar(f, n);
  const lista: PasoCalculado[] = [];
  const poner = (clave: ClavePaso, tipo: "mensaje" | "interno", titulo: string, ideal: string, limite: string) => {
    // Un evento cerrado con poco margen: el paso sale el día del cierre, nunca se pierde.
    const i = max(ideal, min(cierre, f));
    lista.push({ clave, tipo, titulo, fecha_ideal: i, fecha_limite: max(limite, i) });
  };

  if (ev.tipo === "recurrente" || esRecurrente(ev.nombre)) {
    poner("guion", "interno", "Revisar guion y decidir adaptaciones", d(-14), d(-10));
    poner("maleta", "interno", "Maleta hecha y en el coche", d(-1), d(-1));
    return lista;
  }

  poner("mensaje_1", "mensaje", "Mensaje 1 · datos de facturación y lo que necesito del sitio", cierre, sumar(cierre, 1));
  poner("cartel", "mensaje", "Mensaje 2 · cartel y texto promocional", sumar(cierre, 1), max(sumar(cierre, 1), min(sumar(cierre, 7), d(-10))));
  if (conReserva(ev.frontmatter?.via_pago)) poner("pago_80", "mensaje", "Mensaje 3 · resto del pago (80 %)", d(-25), d(-20));
  poner("guion", "interno", "Revisar guion y decidir adaptaciones", d(-14), d(-10));
  poner("material", "interno", "Revisar material contra el guion y comprar lo que falte", d(-12), d(-10));
  const cerca = otros.filter((o) => o.id !== ev.id && !cancelado(o.estado_evento) && Math.abs(diasEntre(f, o.fecha_evento)) <= 7);
  if (cerca.length) {
    const quien = cerca.map((o) => `${o.nombre.replace(/^\d{4}-\d{2}-\d{2}\s+/, "").split(/\s+[—·-]\s+/)[0]} (${o.fecha_evento.slice(8, 10)}-${o.fecha_evento.slice(5, 7)})`).join(", ");
    poner("compartido", "interno", `Comprobar que no comparte material con ${quien}`, d(-7), d(-5));
  }
  poner("mensaje_7dias", "mensaje", "Mensaje 4 · ubicación exacta y contacto del responsable (7 días)", d(-10), d(-7));
  poner("ensayo", "interno", "Ensayar el show entero, con orden y transiciones", d(-3), d(-2));
  poner("mensaje_vispera", "mensaje", "Mensaje 5 · víspera", d(-1), d(-1));
  poner("maleta", "interno", "Maleta hecha y en el coche · ropa · tarjetas de testimonio · ruta y hora de salida", d(-1), d(-1));
  poner("post", "interno", "Rellenar el post-evento de la ficha en caliente", f, d(1));
  return lista;
}

// --- mensajes ----------------------------------------------------------------------

const DIAS_ES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const fechaLarga = (iso: string) => {
  const d = new Date(iso + "T12:00:00Z");
  return `${DIAS_ES[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES_ES[d.getUTCMonth()]}`;
};
export const fechaCorta = (iso: string) => {
  const d = new Date(iso + "T12:00:00Z");
  return `${DIAS_ES[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()}-${MESES_ES[d.getUTCMonth()].slice(0, 3)}`;
};

/** Hora de inicio ("13:00-14:00" → "13:00") y la de llegada, dos horas antes. */
function horas(hora: unknown): { inicio: string | null; llegada: string | null } {
  const m = /(\d{1,2})[:.h](\d{2})?/.exec(String(hora ?? ""));
  if (!m) return { inicio: null, llegada: null };
  const h = Number(m[1]);
  const mi = m[2] ?? "00";
  return { inicio: `${h}:${mi}`, llegada: `${(h + 22) % 24}:${mi}` };
}

/** 1191.85 → "1.191,85 €". Vacío o no numérico → null. */
export function euros(v: unknown): string | null {
  const s = String(v ?? "").trim().replace(",", ".");
  const n = Number(s);
  if (!s || !Number.isFinite(n)) return null;
  const [ent, dec] = n.toFixed(2).split(".");
  return `${ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${dec} €`;
}

/** Línea de factura y pago del Mensaje 1, con lo que diga el evento («cómo se cobra» e importes). */
export function lineaPago(fm: Record<string, unknown>): string {
  // Los trozos «IVA 21 %» o «IRPF 15 %» sobran: los importes ya lo dicen.
  const via = String(fm.via_pago ?? "")
    .split(/\s+·\s+/)
    .map((x) => x.trim())
    .filter((x) => x && !/^(IVA|IRPF)\b/i.test(x))
    .join(", ")
    .replace(/[.\s]+$/, "");
  const tot = euros(fm.importe_total);
  const neto = euros(fm.importe_neto);
  const importes = tot && neto && tot !== neto ? `Son ${tot} con IVA; con la retención del IRPF, ${neto} a transferir.` : tot ? `Son ${tot} con IVA.` : "";
  return [via ? `Para que lo tengas, la factura y el pago: ${via}.` : "Para que lo tengas, la factura y el pago: [cuándo te mando la factura, cómo se paga y hasta cuándo].", importes].filter(Boolean).join(" ");
}

/** Lista numerada por bloques (el número sigue de un bloque a otro), para que el cliente conteste todo de una vez. */
function numerar(bloques: [string, string[]][]): string[] {
  let n = 0;
  const out: string[] = [];
  for (const [titulo, lineas] of bloques) {
    if (!lineas.length) continue;
    out.push("", titulo);
    for (const l of lineas) out.push(`${++n}. ${l}`);
  }
  return out;
}

const FACTURACION = "Razón social (nombre fiscal), NIF, dirección fiscal y el correo al que te mando la factura. Si factura un ayuntamiento, dime también si hace falta número de expediente o algún portal concreto.";

/** Mensaje 1 (al cerrar): bloque base + bloque del formato. Decisión de Alain, 4-12-2026: los mínimos idas y vueltas. */
function mensaje1(ev: EventoBase, nombre: string, show: string, inicio: string | null, sitio: string, formato: Formato): string {
  const fm = ev.frontmatter ?? {};
  const it = formato === "itinerante";
  const cartel = estadoDeValor(fm.cartel_enviado).estado !== "no_aplica";
  const cuando = `${fechaLarga(ev.fecha_evento)}${inicio ? ` a las ${inicio}` : it ? "" : " a las [hora]"}${it ? "" : sitio ? ` en ${sitio}` : " en [sitio]"}`;
  const bloques: [string, string[]][] = [["Facturación", [FACTURACION]]];
  if (it)
    bloques.push([
      "Los locales",
      [
        "La lista de locales en el orden en que voy: nombre y dirección de cada uno, hora de inicio y de fin, y cuánto tiempo estoy en cada uno.",
        "Si cada local sabe ya que voy.",
        "Dónde quedamos el primer día y a qué hora (punto de encuentro).",
        "Dónde puedo aparcar y dónde dejo la bolsa mientras voy de un local a otro.",
        "Quién es la persona de contacto durante el evento, con su móvil.",
        "Si voy yo solo o con más magos.",
        "Qué puedo y qué no puedo hacer en cada local: ruido, espacio, mesas.",
      ],
    ]);
  else bloques.push(["Del sitio", ["Lo que necesito del sitio, que ya iba en el presupuesto: [mesa / toma de corriente / sonido / iluminación / sitio para dejar las cosas]. Te lo repito para que no se nos pase a ninguno de los dos; si algo no puede ser, dímelo y lo adapto."]]);
  bloques.push(["Factura y pago", [lineaPago(fm)]]);
  if (cartel) bloques.push(["Difusión", ["El cartel y el texto para difundir van incluidos. Te los mando [hoy / mañana]."]]);
  return [
    `Perfecto${nombre ? `, ${nombre}` : ""}. Queda cerrado: ${show}, el ${cuando}.`,
    "",
    "Para dejarlo todo organizado de una vez, te paso lo que necesito. Contéstame a todo junto cuando puedas, con el número delante:",
    ...numerar(bloques),
    ...(cartel ? [] : ["", "Con esto ya lo tenemos todo. Te escribo la semana del evento para cerrar los últimos detalles."]),
  ].join("\n");
}

/** Mensaje 4 (7 días): cerrar la logística de una vez, con el bloque del formato. */
function mensaje7dias(nombre: string, llegada: string | null, formato: Formato): string {
  const it = formato === "itinerante";
  const facturacion = `Si todavía no me los has pasado: ${FACTURACION.charAt(0).toLowerCase()}${FACTURACION.slice(1)}`;
  const lineas = it
    ? [
        "Si la lista de locales y horarios sigue igual. Si ha cambiado algo, pásamela otra vez con el orden, las direcciones y las horas de cada uno.",
        "Que cada local sabe que voy.",
        "Dónde quedamos el primer día y a qué hora.",
        "Dónde aparco y dónde dejo la bolsa.",
        "La persona de contacto durante el evento y su móvil.",
        "Si voy yo solo o con más magos.",
        "Si hay algo que no pueda hacer en algún local (ruido, espacio, mesas).",
        facturacion,
      ]
    : [
        "La ubicación exacta de dónde se hace.",
        "El teléfono de quien vaya a estar allí como responsable, para poder contactar por cualquier cosa: dónde aparcar, por dónde entrar el material o ver la sala.",
        facturacion,
      ];
  return [
    `Hola${nombre ? ` ${nombre}` : ""}, ya tenemos el show a la vuelta de la esquina.`,
    "",
    "Para cerrarlo, contéstame a todo junto con el número delante:",
    "",
    ...lineas.map((l, i) => `${i + 1}. ${l}`),
    "",
    it ? "Yo estaré en el punto de encuentro con margen, a la hora que me digas." : `Yo llego dos horas antes, a las ${llegada ?? "[hora]"}, para montar y probarlo todo con calma.`,
  ].join("\n");
}

/**
 * Borrador del mensaje de un paso, en castellano, con las plantillas del protocolo.
 * Devuelve también lo que hay que avisar a Alain (adjuntos, datos que faltan).
 */
export function borradorPaso(clave: ClavePaso, ev: EventoBase, contacto: string, limite: string): { texto: string; nota: string } | null {
  const fm = ev.frontmatter ?? {};
  const nombre = contacto || "";
  const show = String(fm.show_base ?? "").trim() || "el show";
  const sitio = String(fm.lugar ?? "").trim();
  const { inicio, llegada } = horas(fm.hora);
  const formato = formatoDe(ev);
  const faltan: string[] = [];
  if (!inicio && formato === "sitio") faltan.push("la hora");
  if (!sitio && clave === "mensaje_1" && formato === "sitio") faltan.push("el lugar");
  const aviso = faltan.length ? ` Falta ${faltan.join(" y ")} en el evento: complétalo en el texto.` : "";
  switch (clave) {
    case "mensaje_1":
      return {
        texto: mensaje1(ev, nombre, show, inicio, sitio, formato),
        nota: `Formato: ${formato === "itinerante" ? "varios locales / itinerante" : "un solo sitio"} (se cambia en Eventos → Editar). Revisa la primera línea (show, fecha, sitio) y quita lo que ya tengas o no aplique: mira antes la ficha. «Factura y pago» sale de «Cómo se cobra» y los importes del evento.${aviso}`,
      };
    case "cartel":
      return {
        texto: `Aquí tienes el cartel y el texto para difundir. Úsalos como quieras, y si necesitas otro tamaño o algún cambio, me dices.\n\nCon esto ya tenemos todo. Te escribo la semana del evento para cerrar los últimos detalles, así que hasta entonces no tienes que hacer nada.`,
        nota: "Adjunta el cartel y el texto promocional al mandarlo. Si este evento no lleva cartel, márcalo como «No aplica» en Eventos.",
      };
    case "pago_80":
      return {
        texto: `Te paso ya la factura, así podéis hacer el resto del pago cuando os venga bien.\n\nLa fecha límite para completarlo y dejar el evento confirmado es el ${fechaLarga(limite)}.`,
        nota: "Adjunta la factura (o la proforma) del 80 %.",
      };
    case "mensaje_7dias":
      return {
        texto: mensaje7dias(nombre, llegada, formato),
        nota: `Formato: ${formato === "itinerante" ? "varios locales / itinerante" : "un solo sitio"}. Quita lo que ya tengas (ubicación, contacto, datos de facturación): mira antes la ficha.${aviso}`,
      };
    case "mensaje_vispera":
      return {
        texto: `${nombre || "Hola"}, mañana a las ${inicio ?? "[hora]"}. Yo llego a las ${llegada ?? "[hora]"} para montar.\n\n¿Todo sigue igual por vuestra parte?`,
        nota: aviso.trim(),
      };
    default:
      return null;
  }
}
