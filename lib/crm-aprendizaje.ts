// Aprendizaje semanal del carril MAGIA del CRM.
//
// Mismo mecanismo que lib/charlas-aprendizaje.ts, del que reutiliza las piezas
// (momento semanal, lectura del JSON de la IA, numeración de reglas, rachas):
//
// 1. Cada domingo (config magia_aprendizaje_dia / _hora) se leen las
//    correcciones de la semana en crm_correcciones: lo que Alain cambió en un
//    borrador antes de enviarlo (con su motivo), las opciones B elegidas y los
//    descartes con motivo.
// 2. La IA propone como mucho 5 reglas cortas y concretas, con evidencia y n.
//    Ve las vigentes, las pendientes y las descartadas, para no repetirlas.
// 3. Nada entra en crm_conocimiento 'reglas_aprendidas' (lo que lee
//    lib/crm-ia.ts) hasta que Alain la aprueba desde el panel.
//
// Además, por tipo de mensaje, la racha de envíos sin corrección: el dato
// para decidir cuándo un tipo es fiable (nivel A).
//
// Vías F1 (1-12-2026): las rachas van por (vía, tipo) —«fiestas · reactivacion»,
// «empresas · agencia · recordatorio_1»— y las reglas en tres niveles: comunes
// ('reglas_aprendidas'), de la vía ('reglas_aprendidas@<via>') y del público (por
// `tipos`). Las agencias son el público «agencia» de la vía Empresas y conservan
// su racha (mismas tarjetas, misma clave con la vía delante). Las tarjetas viejas
// sin vía siguen con la clave de antes hasta el relleno (lib/crm-vias, claveRacha).

import { supabaseCharlas } from "./charlas";
import { llamarClaude } from "./charlas-ia";
import { tocaSemanal, leerPropuestas, añadirReglaNumerada, calcularRachas, SOLO_JSON, type EstadisticaTipo } from "./charlas-aprendizaje";
import { claveRacha, claveReglasVia, esVia, NOMBRE_VIA, VIAS, CLAVE_REGLAS, type Via } from "./crm-vias";

const CARRIL = "magia";
const CFG = {
  ultima: "magia_aprendizaje_ultima",
  dia: "magia_aprendizaje_dia",
  hora: "magia_aprendizaje_hora",
  resultado: "magia_aprendizaje_resultado", // qué salió de la última pasada (lo enseña el panel)
};
const TIPOS_AGENCIA = ["agencia_1a", "agencia_1b", "recordatorio_1", "check_in", "propuesta"];
const CABECERA_REGLAS = "Reglas que Alain ha fijado revisando la bandeja. Tienen prioridad sobre los guiones cuando chocan.\n";

const ahora = () => new Date().toISOString();
const guardarConfig = (clave: string, valor: unknown) => supabaseCharlas().from("charlas_config").upsert({ clave, valor, actualizado_en: ahora() });

// ── Rachas por tipo ────────────────────────────────────────────────────────

export interface EstadisticaTipoMagia extends EstadisticaTipo {
  segmento: "agencia" | "general";
  /** Vía de la clave; null = tarjetas anteriores al relleno de vías. */
  via: Via | null;
}

const esAgencia = (clave: string) => /(^|· )agencia/.test(clave);
const viaDeClave = (clave: string): Via | null => {
  const v = clave.split(" · ")[0];
  return esVia(v) ? v : null;
};

/** Una relación embebida de PostgREST puede llegar como objeto o como lista de uno. */
const uno = <T>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

type FichaRacha = { segmento: string | null; via?: string | null; publico?: string | null };
/** Clave de racha de una tarjeta de magia (la misma en Aprendizajes y en el autoenvío). */
export function claveTareaMagia(t: { tipo: string; via?: string | null; contexto?: unknown; ficha?: FichaRacha | FichaRacha[] | null }): string {
  const f = uno(t.ficha);
  const publico = f?.publico ?? (f?.segmento === "agencia" ? "agencia" : null);
  return claveRacha(t.tipo, t.via ?? f?.via ?? null, publico, (t.contexto as { clasificacion?: string } | null)?.clasificacion);
}

export async function estadisticasMagia(): Promise<EstadisticaTipoMagia[]> {
  const { data, error } = await supabaseCharlas()
    .from("crm_tareas")
    .select("tipo, via, contexto, editado, resuelto_en, ficha:crm_fichas(segmento, via, publico)")
    .eq("carril", CARRIL)
    .eq("estado", "enviada")
    .order("resuelto_en", { ascending: false })
    .limit(2000);
  if (error) throw new Error(`Rachas: ${error.message}`);

  const stats = calcularRachas(data ?? [], (t) => claveTareaMagia(t as never));
  // El bloque de agencias se enseña completo aunque aún no tenga envíos (con la vía delante si ya hay vías).
  const conVias = stats.some((x) => viaDeClave(x.tipo));
  for (const tipo of TIPOS_AGENCIA) {
    const k = claveRacha(tipo, conVias ? "empresas" : null, "agencia");
    if (!stats.some((x) => x.tipo === k)) stats.push({ tipo: k, enviados: 0, editados: 0, racha_sin_editar: 0, ultimo_envio: null });
  }
  // Agencias en el orden de su flujo (1A → 1B → recordatorio → check-in → propuesta, luego respuestas).
  const orden = (k: string) => {
    const i = TIPOS_AGENCIA.findIndex((t) => claveRacha(t, viaDeClave(k), "agencia") === k);
    return i < 0 ? TIPOS_AGENCIA.length : i;
  };
  return stats
    .map((x): EstadisticaTipoMagia => ({ ...x, segmento: esAgencia(x.tipo) ? "agencia" : "general", via: viaDeClave(x.tipo) }))
    .sort((a, b) => (a.segmento === "agencia" && b.segmento === "agencia" ? orden(a.tipo) - orden(b.tipo) : 0));
}

// ── Pasada de aprendizaje ──────────────────────────────────────────────────

export interface ResultadoAprendizaje {
  fecha?: string;
  dias?: number;
  correcciones: number;
  propuestas: number;
  saltado?: string;
  error?: string;
}

interface Correccion {
  tipo_mensaje: string;
  idioma: string | null;
  borrador: string;
  final: string;
  motivo: string | null;
  creado_en: string;
  via: string | null;
  tarea: { canal: string | null; ficha: { segmento: string | null; via?: string | null } | { segmento: string | null; via?: string | null }[] | null } | null;
}

const INSTRUCCIONES = `Eres el analista que mantiene las reglas de redacción del asistente comercial de Alain Zulaika, ilusionista (shows y magia de cerca para ayuntamientos, empresas, asociaciones, hostelería, particulares y agencias de eventos). Los mensajes salen por correo o por WhatsApp, en castellano o euskera.

Te paso las correcciones que Alain ha hecho a los borradores del sistema: el borrador, el texto final que envió y su motivo (si lo escribió). Algunas son descartes ("DESCARTADO: …", final vacío) o elecciones de la alternativa B ("ELIGIÓ LA ALTERNATIVA …"). Cada una lleva tipo de mensaje, canal, idioma, segmento y VÍA de la ficha.

Las reglas van en tres niveles: comunes (cómo escribe Alain: valen para todas las vías), de una vía (qué se vende en ella: fiestas = shows y magia para ayuntamientos, asociaciones, colegios y particulares; empresas = empresas, agencias, hostelería e instituciones; charlas = charlas en centros) y de un público (se acota con "tipos"). En cada propuesta pon "via": null si es común, o la vía si solo vale para ella.

Tu trabajo: sacar REGLAS nuevas, concretas y cortas, que eviten que el sistema vuelva a cometer lo mismo.
- Una regla solo si el patrón se repite (2+ correcciones) o si el motivo de Alain lo dice de forma general ("siempre", "nunca", "en todos los…").
- Cada regla: una o dos frases imperativas que digan en qué caso aplica. Ejemplo: "En recordatorio_1 por WhatsApp, no repetir lo ya dicho: una frase de recuerdo y la misma pregunta fácil."
- Si solo vale para un canal (WhatsApp o correo), dilo en la regla.
- Agencias (marcadas [agencia]): si la regla solo aplica a agencias, empieza con "Con agencias:". agencia_1a, agencia_1b y el recordatorio_1 de agencias salen de un texto fijo del guion: si Alain lo cambia, la regla dice qué cambiar y en "evidencia" añade "actualizar el guion".
- Nada de cambios puntuales sin patrón (un nombre, una fecha, un precio concreto).
- No propongas bajar precios ni dar cifras que no estén en la ficha.
- No repitas reglas vigentes ni pendientes, y no vuelvas a proponer las descartadas, ni con otras palabras.
- Máximo 5. Si nada merece regla, lista vacía.

Devuelve SOLO JSON: {"propuestas":[{"regla":"…","tipos":["recordatorio_1"],"via":null,"evidencia":"2 correcciones del 3 y 5-11: quitó …","n":2}]}${SOLO_JSON}`;

function describir(c: Correccion, i: number): string {
  const ficha = uno(c.tarea?.ficha);
  const agencia = ficha?.segmento === "agencia" || c.tipo_mensaje.startsWith("agencia_");
  const via = c.via ?? ficha?.via ?? null;
  const cab = [c.creado_en.slice(0, 10), `tipo ${c.tipo_mensaje}`, `canal ${c.tarea?.canal ?? "?"}`, c.idioma ?? "", `segmento ${ficha?.segmento ?? "?"}${agencia ? " [agencia]" : ""}`, `vía ${via ?? "sin vía"}`].filter(Boolean).join(" · ");
  return `### ${i + 1} · ${cab}\nMOTIVO: ${c.motivo ?? "(sin motivo)"}\n--- borrador ---\n${(c.borrador ?? "").slice(0, 1500)}\n--- final ---\n${(c.final ?? "").slice(0, 1500)}`;
}

async function pasada(dias: number, forzar: boolean): Promise<ResultadoAprendizaje> {
  const sb = supabaseCharlas();
  const { data, error } = await sb
    .from("crm_correcciones")
    .select("tipo_mensaje, idioma, borrador, final, motivo, creado_en, via, tarea:crm_tareas(canal, ficha:crm_fichas(segmento, via))")
    .eq("carril", CARRIL)
    .gte("creado_en", new Date(Date.now() - dias * 86400000).toISOString())
    .order("creado_en");
  if (error) throw new Error(error.message);
  const correcciones = (data ?? []) as unknown as Correccion[];

  if (!correcciones.length) return { correcciones: 0, propuestas: 0, saltado: `no hay correcciones en los últimos ${dias} días` };
  // Magia mueve poco volumen: basta una corrección con motivo (puede ser general) o dos sin él.
  if (!forzar && correcciones.length < 2 && !correcciones[0].motivo) return { correcciones: 1, propuestas: 0, saltado: "una sola corrección y sin motivo" };

  const [vigentes, pendientes, descartadas] = await Promise.all([
    sb.from("crm_conocimiento").select("clave, texto").eq("carril", CARRIL).like("clave", `${CLAVE_REGLAS}%`),
    sb.from("crm_reglas_propuestas").select("regla").eq("carril", CARRIL).eq("estado", "pendiente"),
    sb.from("crm_reglas_propuestas").select("regla").eq("carril", CARRIL).eq("estado", "descartada").gte("resuelto_en", new Date(Date.now() - 120 * 86400000).toISOString()),
  ]);
  const lista = (r: { data: { regla: string }[] | null }) => (r.data ?? []).map((p) => `- ${p.regla}`).join("\n") || "(ninguna)";

  const usuario = [
    `<reglas_vigentes>\n${(vigentes.data ?? []).map((k) => `## ${k.clave === CLAVE_REGLAS ? "Comunes" : `Vía ${k.clave.split("@")[1]}`}\n${k.texto}`).join("\n\n") || "(ninguna)"}\n</reglas_vigentes>`,
    `<propuestas_pendientes>\n${lista(pendientes)}\n</propuestas_pendientes>`,
    `<propuestas_descartadas_por_alain>\n${lista(descartadas)}\n</propuestas_descartadas_por_alain>`,
    `<correcciones>\n${correcciones.map(describir).join("\n\n")}\n</correcciones>`,
  ].join("\n\n");

  const texto = await llamarClaude({ system: [{ type: "text", text: INSTRUCCIONES }], usuario, proposito: "magia_aprender", maxTokens: 6000 });
  const { propuestas: nuevas, nota } = leerPropuestas(texto);
  if (nuevas.length) {
    const { error: e } = await sb
      .from("crm_reglas_propuestas")
      .insert(nuevas.map((p) => ({ carril: CARRIL, regla: p.regla.trim(), tipos: p.tipos ?? [], via: ((v) => (esVia(v) ? v : null))((p as unknown as { via?: unknown }).via), evidencia: p.evidencia ?? null, n_correcciones: p.n ?? 0 })));
    if (e) throw new Error(e.message);
  }
  return { correcciones: correcciones.length, propuestas: nuevas.length, ...(nota ? { saltado: nota } : {}) };
}

/**
 * Lee las correcciones de los últimos `dias` y crea propuestas de regla.
 * Deja el resultado (o el error) en config para que el panel lo enseñe.
 */
export async function aprenderMagia(opciones: { dias?: number; forzar?: boolean } = {}): Promise<ResultadoAprendizaje> {
  const dias = opciones.dias ?? 7;
  // Se marca antes de llamar a la IA: aunque falle, la pasada semanal no se repite en cada tick del cron.
  await guardarConfig(CFG.ultima, ahora());
  const r: ResultadoAprendizaje = await pasada(dias, !!opciones.forzar).catch((e) => ({ correcciones: 0, propuestas: 0, error: (e as Error).message }));
  await guardarConfig(CFG.resultado, { ...r, fecha: ahora(), dias });
  if (r.error) throw new Error(r.error);
  return r;
}

export const tocaAprenderMagia = () => tocaSemanal(CFG);

// ── Aprobar, descartar, editar ─────────────────────────────────────────────

const tituloReglas = (via: string | null) => (via ? `Reglas aprendidas de la vía ${NOMBRE_VIA[via as Via] ?? via} (magia)` : "Reglas aprendidas de las correcciones de Alain (magia)");

async function leerReglas(via: string | null): Promise<string | null> {
  const { data } = await supabaseCharlas().from("crm_conocimiento").select("texto").eq("carril", CARRIL).eq("clave", claveReglasVia(via)).maybeSingle();
  return (data?.texto as string | undefined) ?? null;
}

async function guardarReglas(texto: string, via: string | null = null) {
  const { error } = await supabaseCharlas()
    .from("crm_conocimiento")
    .upsert({ carril: CARRIL, clave: claveReglasVia(via), titulo: tituloReglas(via), tipo: "reglas", orden: 5, texto, activo: true, actualizado_en: ahora() }, { onConflict: "carril,clave" });
  if (error) throw new Error(error.message);
}

/** Reglas numeradas de un texto de reglas_aprendidas: número → texto de la regla (sin el número). */
export function reglasNumeradas(texto: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const bloque of texto.split(/\n(?=\d+\.\s)/)) {
    const m = /^(\d+)\.\s([\s\S]*)$/.exec(bloque.trim());
    if (m) out.set(Number(m[1]), m[2].trim());
  }
  return out;
}

/** Deja la regla N del texto común como «movida a la vía X» (la numeración no se toca). */
export function marcarMovida(texto: string, n: number, via: string, fecha: string): string {
  return texto
    .split(/\n(?=\d+\.\s)/)
    .map((b) => (new RegExp(`^\\s*${n}\\.\\s`).test(b) ? `${b.match(/^\s*/)?.[0] ?? ""}${n}. (movida a la vía ${via} el ${fecha})${b.match(/\s*$/)?.[0] ?? ""}` : b))
    .join("\n");
}

/**
 * Aprueba una propuesta (con el texto y la vía que Alain haya dejado): entra
 * numerada y fechada en las reglas comunes o en las de su vía. Si es del reparto
 * (regla_origen), además la regla común N queda marcada como movida.
 */
export async function aprobarPropuestaMagia(id: string, textoFinal?: string, viaFinal?: string | null): Promise<void> {
  const sb = supabaseCharlas();
  const { data: p } = await sb.from("crm_reglas_propuestas").select("*").eq("id", id).eq("carril", CARRIL).single();
  if (!p) throw new Error("Propuesta no encontrada.");
  if (p.estado !== "pendiente") throw new Error(`La propuesta ya está ${p.estado}.`);
  const regla = (textoFinal ?? p.regla).trim();
  if (!regla) throw new Error("Regla vacía.");
  const via = viaFinal === undefined ? (p.via ?? null) : esVia(viaFinal) ? viaFinal : null;
  const origen = typeof p.regla_origen === "number" ? p.regla_origen : null;
  if (origen && !via) {
    // Reparto validado como «común»: la regla se queda donde estaba.
    await sb.from("crm_reglas_propuestas").update({ estado: "aprobada", via: null, texto_final: regla, resuelto_en: ahora() }).eq("id", id);
    return;
  }
  const actual = (await leerReglas(via)) ?? CABECERA_REGLAS;
  await guardarReglas(añadirReglaNumerada(actual, regla, p.tipos), via);
  if (origen && via) {
    const comun = await leerReglas(null);
    const fecha = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date()).split("-").reverse().join("-");
    if (comun) await guardarReglas(marcarMovida(comun, origen, via, fecha), null);
  }
  await sb.from("crm_reglas_propuestas").update({ estado: "aprobada", via, texto_final: regla, resuelto_en: ahora() }).eq("id", id);
  if (!origen) await sb.from("crm_correcciones").update({ aplicada_en: ahora() }).eq("carril", CARRIL).is("aplicada_en", null).lte("creado_en", p.creado_en);
}

/** Descarta: la IA la verá como descartada 120 días y no la volverá a proponer. */
export async function descartarPropuestaMagia(id: string): Promise<void> {
  await supabaseCharlas().from("crm_reglas_propuestas").update({ estado: "descartada", resuelto_en: ahora() }).eq("id", id).eq("carril", CARRIL).eq("estado", "pendiente");
}

/** Edición a mano del texto completo de las reglas comunes o de una vía. */
export async function guardarReglasMagia(texto: string, via: string | null = null): Promise<void> {
  if (!texto.trim()) throw new Error("Texto vacío.");
  await guardarReglas(texto.trim(), esVia(via) ? via : null);
}

/**
 * Vía que propone Claude para una regla común (reparto de F1). null = se queda común.
 * Común = cómo escribe Alain (formato, comillas, una petición, nada inventado).
 */
export function viaSugerida(regla: string): Via | null {
  const r = regla.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/con agencias|agencia/.test(r)) return "empresas";
  if (/empresa|coctel|cena|hosteler|restaurante|bar\b|premio|presentador|feria|instituci/.test(r)) return "empresas";
  if (/ayuntamiento|udal|fiestas|jai|asociaci|colegio|ikastola|ampa|famil|cumplea|particular|zaparrada|taller/.test(r)) return "fiestas";
  return null;
}

/**
 * Reparto de las reglas comunes actuales (Vías F1): una propuesta por cada regla
 * que parece de una vía, con regla_origen = su número. Alain la valida en
 * Aprendizajes (puede cambiar la vía o dejarla común). No toca las reglas hasta
 * que se aprueba. No repite reglas que ya tengan propuesta de reparto.
 */
export async function proponerRepartoMagia(): Promise<{ propuestas: number; comunes: number }> {
  const sb = supabaseCharlas();
  const comun = await leerReglas(null);
  if (!comun) return { propuestas: 0, comunes: 0 };
  const { data: ya } = await sb.from("crm_reglas_propuestas").select("regla_origen").eq("carril", CARRIL).not("regla_origen", "is", null);
  const hechas = new Set((ya ?? []).map((x) => x.regla_origen as number));
  const filas: Record<string, unknown>[] = [];
  let comunes = 0;
  for (const [n, texto] of reglasNumeradas(comun)) {
    if (/^\(movida a la v[ií]a/.test(texto) || hechas.has(n)) continue;
    const via = viaSugerida(texto);
    if (!via) {
      comunes++;
      continue;
    }
    const limpia = texto.replace(/^\(\d{2}-\d{2}-\d{4}\)\s*/, "").replace(/\s*\[tipos: ([^\]]*)\]\s*$/, "");
    const tipos = /\[tipos: ([^\]]*)\]/.exec(texto)?.[1].split(/,\s*/) ?? [];
    filas.push({ carril: CARRIL, regla: limpia, tipos, via, regla_origen: n, evidencia: `Reparto de F1: regla común n.º ${n}. Propongo moverla a ${NOMBRE_VIA[via]}. Si vale para todas las vías, cambia la vía a «común».`, n_correcciones: 0 });
  }
  if (filas.length) {
    const { error } = await sb.from("crm_reglas_propuestas").insert(filas);
    if (error) throw new Error(error.message);
  }
  return { propuestas: filas.length, comunes };
}

// ── Lo que lee el panel ────────────────────────────────────────────────────

export async function panelAprendizajeMagia() {
  const sb = supabaseCharlas();
  const [propuestas, reglas, stats, config, correcciones] = await Promise.all([
    sb.from("crm_reglas_propuestas").select("*").eq("carril", CARRIL).order("creado_en", { ascending: false }).limit(80),
    sb.from("crm_conocimiento").select("clave, texto, actualizado_en").eq("carril", CARRIL).like("clave", `${CLAVE_REGLAS}%`),
    estadisticasMagia().catch((e) => e as Error),
    sb.from("charlas_config").select("clave, valor").or(`clave.in.(${[CFG.resultado, CFG.dia, CFG.hora].join(",")}),clave.like.magia_racha_para_automatico*`),
    sb.from("crm_correcciones").select("motivo").eq("carril", CARRIL).gte("creado_en", new Date(Date.now() - 7 * 86400000).toISOString()),
  ]);
  const cfg = Object.fromEntries((config.data ?? []).map((c) => [c.clave, c.valor]));
  const c7 = correcciones.data ?? [];
  const avisos = [propuestas.error?.message, stats instanceof Error ? stats.message : null, correcciones.error?.message].filter(Boolean) as string[];
  const filasReglas = (reglas.data ?? []) as { clave: string; texto: string; actualizado_en: string }[];
  const comun = filasReglas.find((r) => r.clave === CLAVE_REGLAS);
  const general = Number(cfg.magia_racha_para_automatico ?? 15);
  return {
    propuestas: propuestas.data ?? [],
    reglas: comun?.texto ?? "",
    reglas_actualizadas: comun?.actualizado_en ?? null,
    /** Reglas de cada vía (clave reglas_aprendidas@<via>). */
    reglas_por_via: Object.fromEntries(filasReglas.filter((r) => r.clave !== CLAVE_REGLAS).map((r) => [r.clave.split("@")[1], { texto: r.texto, actualizado_en: r.actualizado_en }])) as Record<string, { texto: string; actualizado_en: string }>,
    vias: VIAS.filter((v) => v !== "entrenatzaile").map((v) => ({ via: v, nombre: NOMBRE_VIA[v] })),
    stats: stats instanceof Error ? [] : stats,
    racha_para_automatico: general,
    /** Meta de racha por vía (magia_racha_para_automatico@<via>; si no está, la general). */
    racha_por_via: Object.fromEntries(VIAS.map((v) => [v, Number(cfg[`magia_racha_para_automatico@${v}`] ?? general)])) as Record<string, number>,
    ultima_pasada: (cfg[CFG.resultado] as ResultadoAprendizaje | undefined) ?? null,
    programada: { dia: Number(cfg[CFG.dia] ?? 0), hora: String(cfg[CFG.hora] ?? "20:00") },
    correcciones_7d: { total: c7.length, sin_motivo: c7.filter((c) => !c.motivo).length },
    avisos,
  };
}
export type PanelAprendizajeMagia = Awaited<ReturnType<typeof panelAprendizajeMagia>>;
