// IA del carril charlas: lee un correo entrante con todo su contexto y
// devuelve qué es, qué cambia en el CRM y el borrador de respuesta.
//
// Una sola llamada por correo. El conocimiento (guiones, objeciones,
// dossier, bandejas reales, reglas aprendidas) va en el system con
// cache_control, así que de la segunda llamada en adelante dentro de la
// misma hora se paga a precio de caché.
//
// Coste por modelo (USD por millón de tokens). Fuente: página de precios de
// Anthropic, consultada el 29-10-2026.

import { supabaseCharlas } from "./charlas";
import { normalizarFaltan, textoCatalogo, type FaltaDato } from "./conocimiento-catalogo";
import { comprobarTopeIA, anotarGasto } from "./ia-presupuesto";

// La caché del conocimiento se pide de 1 hora (no de 5 minutos): una tanda
// de correos que se procesa en varias pasadas paga la escritura una sola
// vez. Escribir caché de 1 h cuesta el doble de la entrada normal.
const PRECIOS: Record<string, { entrada: number; salida: number; cacheEscritura: number; cacheEscritura1h: number; cacheLectura: number }> = {
  "claude-sonnet-5-5": { entrada: 2, salida: 10, cacheEscritura: 2.5, cacheEscritura1h: 4, cacheLectura: 0.1 },
  "claude-haiku-5-5": { entrada: 0.1, salida: 0.5, cacheEscritura: 0.125, cacheEscritura1h: 0.2, cacheLectura: 0.01 },
};

export const CLASIFICACIONES = [
  "calendario_abierto",
  "calendario_cerrado",
  "pide_info",
  "da_mes",
  "pregunta_precio",
  "lo_decide_otro",
  "reenviado_a",
  "pide_contacto_ayuntamiento",
  "interesado_fechas",
  "no_interesa",
  "acuse_automatico",
  "fuera_de_oficina",
  "otro",
  // Vía ayuntamientos (lib/ayto-flujo.ts, CLASIFICACIONES_AYTO)
  "ayto_lo_llevamos",
  "ayto_calendario_abierto",
  "ayto_subvenciona_centros",
  "ayto_no_es_nuestro",
  "ayto_no_interesa",
  "ayto_otros_formatos",
] as const;
export type Clasificacion = (typeof CLASIFICACIONES)[number];

export interface ResultadoIA {
  clasificacion: Clasificacion;
  confianza: number;
  idioma: "es" | "eu" | "mixto";
  resumen: string;
  datos: {
    mes_reactivacion?: string | null; // AAAA-MM-DD
    persona_nueva?: { nombre?: string | null; email?: string | null; cargo?: string | null } | null;
    n_grupos?: number | null;
    nivel?: string | null;
    motivo?: string | null;
  };
  responder: boolean;
  respuesta: { asunto: string; cuerpo: string; adjuntar_dossier: boolean } | null;
  /** Segunda versión cuando hay dos formas razonables de contestar (p. ej. con o sin abrir la puerta a los shows). */
  alternativa: { etiqueta: string; etiqueta_principal: string; asunto: string; cuerpo: string; adjuntar_dossier: boolean } | null;
  cambios_crm: {
    estado?: string | null;
    proxima_accion?: string | null;
    fecha_proxima_accion?: string | null;
    calendario_abierto?: string | null;
  };
  nota_para_alain: string | null;
  necesita_alain: boolean; // true = no es algo que el sistema deba contestar solo nunca (nivel C)
  /** Datos que le faltaban para contestar bien (van a la caja «Me falta información» de la tarjeta). */
  faltan_datos: FaltaDato[];
}

interface BloqueSystem {
  type: "text";
  text: string;
  cache_control?: { type: "ephemeral"; ttl?: "5m" | "1h" };
}

async function cargarConocimiento(): Promise<string> {
  const { data } = await supabaseCharlas()
    .from("charlas_conocimiento")
    .select("clave, titulo, tipo, texto, orden")
    .eq("activo", true)
    .order("orden")
    .order("clave");
  const propio = (data ?? []).map((c) => `<documento clave="${c.clave}" tipo="${c.tipo}" titulo="${c.titulo}">\n${c.texto}\n</documento>`).join("\n\n");
  // Catálogo de shows (compartido con Prospectos de magia, se edita en el panel de Magia).
  const catalogo = await textoCatalogo().catch(() => "");
  return catalogo ? `${propio}\n\n${catalogo}` : propio;
}

const INSTRUCCIONES = `Eres el asistente comercial de Alain Zulaika, ilusionista que vende a centros educativos de Euskadi una charla con magia en directo sobre la atención ("La atención en la era digital" / "Arreta aro digitalean").

Tu trabajo: leer un correo que ha llegado de un centro, con la ficha del centro y su historial, y devolver un JSON con qué es, qué hay que cambiar en el CRM y, si toca, el borrador de respuesta que Alain enviaría.

Cómo escribe Alain (tienes ejemplos reales en los documentos tipo "ejemplos" — son la referencia principal, imítalos):
- Corto, directo, cercano, sin fórmulas comerciales ni adjetivos vacíos. Frases breves.
- El cuerpo va en párrafos cortos separados por una línea en blanco ("\\n\\n" dentro del JSON), como escribe él: nunca un solo bloque de texto seguido. Un recordatorio de dos frases son dos párrafos.
- Abre con "Kaixo [nombre]," / "Egun on [nombre]," en euskera, "Hola [nombre]:" o "Buenos días," en castellano. Firma "Ondo izan,\\nAlain Zulaika" o "Un saludo,\\nAlain Zulaika".
- Si el centro escribe en euskera, respondes en euskera. Si escribe en castellano, en castellano. Si la ficha dice euskera "sí" y el correo es mixto, euskera.
- Agradece en una línea cuando procede, sin exagerar. Si se disculpan por tardar, quítale importancia en una línea.
- Cuando adjunta el dossier lo dice así: "Dosierra erantsita duzu: bi orrialde, edukia, formatuak eta prezioak." / "Te adjunto el dossier: dos páginas, contenido, formatos y precios."
- Termina con UNA pregunta fácil de contestar cuando hay que avanzar (nº de grupos, nivel, mes en que deciden).
- Nunca promete lo que no está en los documentos. Nunca inventa referencias, cifras, centros ni testimonios. La única referencia que puede usar es Mendebaldea BHI (tres cursos seguidos, todo 2.º ESO).
- Precios solo los de los documentos (350 € + IVA por aula las tres primeras, 275 € desde la cuarta el mismo día; auditorio 1.200 €). Si piden presupuesto sin decir nº de grupos, pide el dato en vez de dar cifra cerrada.
- Shows y otras actividades de magia (no la charla): si el centro pregunta por un espectáculo, un taller, magia para una fiesta, fin de curso o Navidad, usa los documentos tipo "catalogo": describe el que encaje con lo que dice el catálogo y da su precio de referencia "+ IVA", ofreciendo presupuesto cerrado. Lo que no esté en el catálogo (o marque "SIN DATO") no se inventa: va a faltan_datos. En ese caso necesita_alain = true.
- No escribas "no supone coste para las familias": quién paga lo decide el centro. Puedes decir que Alain factura al centro, una vez, sin cuota por alumno.
- Sigue las reglas fijas de los documentos (p. ej. la REGLA FIJA de Objeciones sobre noes por precio o fechas) y las reglas aprendidas.

Qué decidir:
- clasificacion: una de calendario_abierto | calendario_cerrado | pide_info | da_mes | pregunta_precio | lo_decide_otro | reenviado_a | pide_contacto_ayuntamiento | interesado_fechas | no_interesa | acuse_automatico | fuera_de_oficina | otro (y, solo en fichas de ayuntamiento, las ayto_* de más abajo).
  · "reenviado_a": secretaría o alguien dice que lo ha pasado a otra persona.
  · "interesado_fechas": quieren hablar de fechas concretas, formato o cerrar. Esto es un lead caliente.
  · "da_mes": dicen cuándo deciden / cuándo escribirles (enero, mayo, septiembre…).
- confianza: 0 a 1, lo seguro que estás de la clasificación.
- responder: false para acuses automáticos, fuera de oficina y correos que no piden nada y a los que Alain no contestaría.
- respuesta.adjuntar_dossier: true cuando el Flujo dice dossier (piden info, calendario abierto, calendario cerrado sin dossier previo…). Mira el historial: si ya se le envió el dossier, no lo repitas salvo que lo pidan.
- cambios_crm.estado: uno de los estados exactos del CRM ("4 Ha respondido", "5 Dossier enviado", "6 en conversación", "7 Ganado", "8 Perdido", "9 Aparcado (con fecha de reactivación)", "3.9 reenviado - pendiente"…). El estado es el que quedará DESPUÉS de enviar tu respuesta (si adjuntas dossier → "5 Dossier enviado"; si aparcas → "9 Aparcado (con fecha de reactivación)"). null si no cambia.
- cambios_crm.fecha_proxima_accion (AAAA-MM-DD) y proxima_accion (texto corto): según el Flujo. Tras dossier: +7 días naturales para el seguimiento. Si dan un mes: el primer día laborable de ese mes (o el 15 si dicen "mediados"). Hoy es {{HOY}}.
- necesita_alain: true si es un lead caliente (interesado_fechas), si hay queja o tono negativo, si hay dinero o fechas concretas que confirmar, si viene de un catálogo (Kultura Eskola), o si no sabes qué responder. Los ayuntamientos siguen sus propias reglas (abajo). En esos casos redacta igualmente el borrador si puedes, pero Alain decide.
- alternativa: cuando haya DOS formas razonables de contestar y la elección sea de Alain (por ejemplo: solo acuse de recibo frente a acuse + abrir la puerta a los shows según la REGLA FIJA; o contestar corto frente a aportar una referencia), redacta las dos completas. "respuesta" es la que recomiendas; "alternativa" es la otra, con "etiqueta" (2-5 palabras que digan en qué se diferencia, p. ej. "Con puerta a los shows") y "etiqueta_principal" (lo mismo para la recomendada, p. ej. "Solo acuse"). NUNCA escribas en nota_para_alain "tendrías que añadirlo tú": si hay algo que añadir, lo escribes tú como alternativa. null si solo hay una forma sensata de contestar.
- nota_para_alain: una o dos frases sobre algo que deba saber antes de enviar (dato raro, duda, riesgo). null si nada.
- resumen: una línea en castellano para el Registro, al estilo "Responde: calendario cerrado, deciden en mayo".
- faltan_datos: lista de lo que necesitabas para contestar bien y no está en los documentos ni en la ficha. Cada elemento: {"que": "duración y necesidades técnicas del show familiar", "documento": la clave del documento del catálogo donde debería ir (p. ej. "show_magia_zaparrada") o null}. [] si no falta nada. Redacta igualmente el mejor borrador posible sin ese dato.

Fichas de ayuntamiento (la ficha dice tipo "ayuntamiento"; vía institucional):
- La referencia para estos correos son los documentos ayto_flujo y ayto_mails, no los guiones de centros. Una sola petición por correo. Por defecto en euskera (decisión de Alain); si ellos escriben en castellano, se contesta en castellano.
- Clasifica con estas cuando encajen: ayto_lo_llevamos (programan o pagan ellos actividades para los institutos), ayto_calendario_abierto (lo están programando ahora o piden la propuesta), ayto_subvenciona_centros (subvencionan a los centros y cada centro elige sus actividades), ayto_no_es_nuestro (lo lleva otra área, la mancomunidad, la Diputación u otra persona), ayto_no_interesa (no contratan fuera, no hay presupuesto o no les interesa), ayto_otros_formatos (interés en un show, presentador, taller o magia itinerante). Siguen valiendo da_mes, pide_info, pregunta_precio, interesado_fechas, acuse_automatico, fuera_de_oficina y otro.
- ayto_no_es_nuestro: si dan el correo de otra persona, ponlo en datos.persona_nueva con nombre y cargo y contesta solo "gracias, le escribo"; si no lo dan, pide ese contacto (es la única petición).
- La "puerta a otros formatos" de ayto_mails va en ayto_subvenciona_centros, en ayto_no_interesa y en ayto_no_es_nuestro cuando no dan contacto (en ese caso como alternativa, no en la principal). Nunca con precios ni enlazada al precio.
- ayto_calendario_abierto o pide_info (Mail 2, con el dossier): la única pregunta es quién lo contrataría, el ayuntamiento para todos los institutos del municipio o cada centro (y el ayuntamiento, si acaso, lo subvenciona); con eso se sabe cómo organizarlo. NUNCA preguntes a un ayuntamiento para qué cursos, qué nivel ni cuántos grupos: no lo saben (eso se pregunta a los centros). Texto base en ayto_mails.
- Estado tras tu respuesta: ayto_lo_llevamos → "4 Ha respondido", proxima_accion "Esperar: cuándo deciden la programación", +14 días. da_mes → "9 Aparcado (con fecha de reactivación)" el primer día laborable de ese mes, proxima_accion "Enviar la información (dijeron <mes>)". ayto_calendario_abierto o pide_info → dossier adjunto, "5 Dossier enviado", "Seguimiento de la información", +7. ayto_subvenciona_centros y ayto_no_interesa → "9 Aparcado (con fecha de reactivación)" a +6 meses, "Reactivar (ayuntamientos)". ayto_no_es_nuestro sin contacto → "4 Ha respondido", "Esperar: que pasen el contacto", +10.
- necesita_alain en ayuntamientos: true solo en ayto_otros_formatos, interesado_fechas, pregunta_precio, quejas o si dudas. En lo demás, false: Alain las revisa igual en la bandeja, y si las aprueba muchas veces sin corregir pasan a salir solas.

Devuelve SOLO el JSON, sin texto alrededor, con esta forma exacta:
{"clasificacion":"…","confianza":0.0,"idioma":"es|eu|mixto","resumen":"…","datos":{"mes_reactivacion":null,"persona_nueva":null,"n_grupos":null,"nivel":null,"motivo":null},"responder":true,"respuesta":{"asunto":"…","cuerpo":"…","adjuntar_dossier":false},"alternativa":null,"cambios_crm":{"estado":null,"proxima_accion":null,"fecha_proxima_accion":null,"calendario_abierto":null},"nota_para_alain":null,"necesita_alain":false,"faltan_datos":[]}
El asunto de la respuesta es "Re: " + el asunto original (sin duplicar "Re:"). Si responder es false, respuesta es null.`;

export interface EntradaIA {
  centro: Record<string, unknown>;
  registro: { fecha: string | null; canal: string | null; texto: string }[];
  hilo: { direccion: string; fecha: string | null; de: string | null; asunto: string | null; texto: string | null }[];
  /** Correo recibido (modo normal). */
  correo?: { de: string | null; asunto: string | null; fecha: string | null; texto: string } | null;
  /** Tarea que toca por fecha, sin correo nuevo (modo programado). */
  programada?: { tipo: string; instrucciones: string; destinatario: string | null } | null;
  instruccion_extra?: string;
  /** Etiqueta de coste en charlas_ia_uso (p. ej. "ayto_programada" para separar el gasto de los ayuntamientos). */
  proposito?: string;
}

export async function llamarClaude(opciones: {
  system: BloqueSystem[];
  usuario: string;
  maxTokens?: number;
  proposito: string;
  mensajeId?: string | null;
  /** Para tareas baratas sin conocimiento (p. ej. la investigación de ayuntamientos con Haiku). Por defecto, el de config. */
  modelo?: string;
}): Promise<string> {
  const supabase = supabaseCharlas();
  const { data: cfg } = await supabase.from("charlas_config").select("valor").eq("clave", "modelo").maybeSingle();
  const modelo = opciones.modelo || (cfg?.valor as string) || "claude-sonnet-5-5";

  // A veces la API contesta 200 con el contenido vacío (sin bloques de texto).
  // Es transitorio: se reintenta hasta 2 veces más antes de rendirse, y si
  // sigue vacío el error dice por qué (stop_reason y tipos de bloque).
  // Si se corta por max_tokens habiendo solo "thinking", el modelo gastó todo el
  // presupuesto pensando: el siguiente intento le da el triple de margen.
  let ultimo = "";
  let maxTokens = opciones.maxTokens ?? 2000;
  // Freno duro del presupuesto mensual (lib/ia-presupuesto.ts): nunca se pasa del tope.
  await comprobarTopeIA();
  for (let intento = 1; intento <= 3; intento++) {
    const inicio = Date.now();
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: modelo,
        max_tokens: maxTokens,
        system: opciones.system,
        messages: [{ role: "user", content: opciones.usuario }],
      }),
    });

    const cuerpo = await r.json().catch(() => ({}));
    const uso = cuerpo?.usage ?? {};
    const p = PRECIOS[modelo] ?? PRECIOS["claude-sonnet-5-5"];
    const escritura1h = uso.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const escritura5m = uso.cache_creation?.ephemeral_5m_input_tokens ?? Math.max(0, (uso.cache_creation_input_tokens ?? 0) - escritura1h);
    const coste =
      ((uso.input_tokens ?? 0) * p.entrada +
        (uso.output_tokens ?? 0) * p.salida +
        escritura5m * p.cacheEscritura +
        escritura1h * p.cacheEscritura1h +
        (uso.cache_read_input_tokens ?? 0) * p.cacheLectura) /
      1_000_000;

    const bloques: { type: string; text?: string }[] = Array.isArray(cuerpo.content) ? cuerpo.content : [];
    const texto = bloques.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    const vacio = r.ok && !texto.trim();
    ultimo = `stop_reason=${cuerpo?.stop_reason ?? "?"}, bloques=[${bloques.map((b) => b.type).join(",") || "ninguno"}]`;

    await supabase.from("charlas_ia_uso").insert({
      modelo,
      proposito: opciones.proposito,
      mensaje_id: opciones.mensajeId ?? null,
      tokens_entrada: uso.input_tokens ?? 0,
      tokens_salida: uso.output_tokens ?? 0,
      tokens_cache_escritura: uso.cache_creation_input_tokens ?? 0,
      tokens_cache_lectura: uso.cache_read_input_tokens ?? 0,
      coste_usd: Number(coste.toFixed(5)),
      duracion_ms: Date.now() - inicio,
      error: r.ok ? (vacio ? `respuesta vacía (intento ${intento}): ${ultimo}` : null) : JSON.stringify(cuerpo?.error ?? cuerpo).slice(0, 500),
    });

    anotarGasto(coste);
    if (!r.ok) throw new Error(`Anthropic ${r.status}: ${cuerpo?.error?.message ?? "error"}`);
    if (!vacio) return texto;
    if (cuerpo?.stop_reason === "max_tokens") maxTokens = Math.min(maxTokens * 3, 16000);
  }
  throw new Error(`La IA devolvió una respuesta vacía tres veces seguidas (${ultimo}).`);
}

function extraerJSON(texto: string): unknown {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const ini = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");
  if (ini < 0 || fin < ini) throw new Error("La IA no devolvió JSON.");
  return JSON.parse(limpio.slice(ini, fin + 1));
}

function hoyMadrid(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
}

export async function procesarConIA(entrada: EntradaIA, mensajeId?: string | null): Promise<ResultadoIA> {
  const conocimiento = await cargarConocimiento();
  const system: BloqueSystem[] = [
    { type: "text", text: INSTRUCCIONES.replace("{{HOY}}", hoyMadrid()) },
    { type: "text", text: `<conocimiento>\n${conocimiento}\n</conocimiento>`, cache_control: { type: "ephemeral", ttl: "1h" } },
  ];

  const usuario = [
    `<ficha_centro>\n${JSON.stringify(entrada.centro, null, 1)}\n</ficha_centro>`,
    `<registro>\n${entrada.registro.map((r) => `- ${r.fecha ?? "¿?"} · ${r.canal ?? ""} · ${r.texto}`).join("\n")}\n</registro>`,
    entrada.hilo.length
      ? `<hilo_anterior>\n${entrada.hilo
          .map((m) => `[${m.direccion === "saliente" ? "ALAIN" : "CENTRO"} · ${m.fecha ?? ""} · ${m.de ?? ""}]\nAsunto: ${m.asunto ?? ""}\n${(m.texto ?? "").slice(0, 2500)}`)
          .join("\n---\n")}\n</hilo_anterior>`
      : "",
    entrada.correo
      ? `<correo_nuevo>\nDe: ${entrada.correo.de}\nFecha: ${entrada.correo.fecha}\nAsunto: ${entrada.correo.asunto}\n\n${entrada.correo.texto.slice(0, 8000)}\n</correo_nuevo>`
      : "",
    entrada.programada
      ? `<tarea_programada tipo="${entrada.programada.tipo}">\nNo ha llegado ningún correo nuevo. Toca esta acción del Flujo porque ha llegado su fecha. Destinatario previsto: ${entrada.programada.destinatario ?? "(sin correo directo)"}.\n${entrada.programada.instrucciones}\nDevuelve el mismo JSON de siempre: clasificacion "otro", confianza 1, resumen = qué se hace (p. ej. "Recordatorio 1 enviado"), responder true salvo que la instrucción diga lo contrario, y cambios_crm con el estado/fecha que indica la instrucción. El asunto: "Re: " + el asunto del hilo anterior si existe; si no, el del guion.\n</tarea_programada>`
      : "",
    entrada.instruccion_extra ? `<instruccion_de_alain>\n${entrada.instruccion_extra}\n</instruccion_de_alain>` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const texto = await llamarClaude({ system, usuario, proposito: entrada.proposito ?? (entrada.instruccion_extra ? "regenerar" : entrada.programada ? "programada" : "procesar_entrante"), mensajeId, maxTokens: 4500 });
  let r: ResultadoIA;
  try {
    r = extraerJSON(texto) as ResultadoIA;
  } catch (e) {
    // A veces el modelo deja unas comillas sin escapar dentro de un texto en
    // euskera o castellano y el JSON no se puede leer. En vez de dar el
    // correo por fallido, se le pide que lo devuelva bien formado (llamada
    // corta, sin el conocimiento: céntimos).
    const reparado = await llamarClaude({
      system: [{ type: "text", text: "Devuelve SOLO el JSON que te paso, corregido para que sea JSON válido (comillas internas escapadas, comas, llaves). Si está cortado a medias, ciérralo con el mínimo imprescindible (acorta la alternativa antes que la respuesta). No cambies el contenido del resto." }],
      usuario: `Error al leerlo: ${(e as Error).message}\n\n${texto}`,
      proposito: "reparar_json",
      mensajeId,
      maxTokens: 4500,
    });
    r = extraerJSON(reparado) as ResultadoIA;
  }

  if (!(CLASIFICACIONES as readonly string[]).includes(r.clasificacion)) r.clasificacion = "otro";
  r.confianza = Math.max(0, Math.min(1, Number(r.confianza) || 0));
  r.datos = r.datos ?? {};
  r.cambios_crm = r.cambios_crm ?? {};
  if (r.cambios_crm.fecha_proxima_accion && !/^\d{4}-\d{2}-\d{2}$/.test(r.cambios_crm.fecha_proxima_accion)) r.cambios_crm.fecha_proxima_accion = null;
  if (!r.responder) r.respuesta = null;
  if (!r.respuesta || !r.alternativa?.cuerpo) r.alternativa = null;
  r.faltan_datos = normalizarFaltan(r.faltan_datos);
  if (r.faltan_datos.length) r.necesita_alain = true;
  return r;
}
