// Vías, públicos y condiciones del CRM (F1, 1-12-2026).
//
// Diseño: vault, «2026-11-23 Diseño — Vías del CRM y buscador de negocios»
// (§1.2-§1.4). Una ficha de crm_fichas es UNA conversación de venta y vive en
// UNA vía; la misma entidad puede tener una ficha en cada vía, enlazadas.
//
//   via        qué se le vende (charlas, fiestas, empresas, entrenatzaile, software)
//   publico    a quién, dentro de la vía (agencia, ayuntamiento, colegio…): decide el protocolo
//   condicion  su historia contigo (nuevo, antiguo, recuperar, referido, no_contactar)
//
// Módulo puro, sin imports: lo usan el motor (lib/crm-motor.ts), las rachas
// (lib/crm-aprendizaje.ts, lib/autoenvio.ts), el relleno
// (scripts/crm/rellenar-vias.mjs) y las pruebas (scripts/crm/test-vias.mts).

export const VIAS = ["charlas", "fiestas", "empresas", "entrenatzaile", "software"] as const;
export type Via = (typeof VIAS)[number];

export const CONDICIONES = ["nuevo", "antiguo", "recuperar", "referido", "no_contactar"] as const;
export type Condicion = (typeof CONDICIONES)[number];

export const PUBLICOS = ["agencia", "intermediario", "empresa", "organizador", "hosteleria", "institucion", "ayuntamiento", "asociacion", "colegio", "particular", "lead"] as const;

export const NOMBRE_VIA: Record<Via, string> = {
  charlas: "Charlas",
  fiestas: "Fiestas y cultura",
  empresas: "Empresas e instituciones",
  entrenatzaile: "Entrenatzaile",
  software: "Software para negocios",
};

/** Públicos con protocolo propio en el motor. El resto sigue el flujo general de su condición. */
export const PUBLICOS_CON_PROTOCOLO = new Set(["agencia", "intermediario", "lead"]);

export const esVia = (v: unknown): v is Via => typeof v === "string" && (VIAS as readonly string[]).includes(v);
export const esCondicion = (v: unknown): v is Condicion => typeof v === "string" && (CONDICIONES as readonly string[]).includes(v);

export interface FichaVias {
  nombre?: string | null;
  carril?: string | null;
  segmento?: string | null;
  tipo_entidad?: string | null;
  estado?: string | null;
  origen?: string | null;
  ultimo_evento?: string | null;
  fecha_ultimo_evento?: string | null;
  via?: string | null;
  publico?: string | null;
  condicion?: string | null;
}

const minus = (s: string | null | undefined) => (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// ── Vía ────────────────────────────────────────────────────────────────────

// Lo contratado o propuesto (ultimo_evento), por formato. Reglas del encargo F1:
// fiestas de pueblo y barrio, Magia Zaparrada, itinerante, galas municipales,
// talleres, fiestas escolares, cumpleaños y jubilaciones → fiestas; premios y
// actos institucionales, celebraciones y cenas de empresa, cóctel, hostelería,
// ferias → empresas; charla → charlas.
const RE_CHARLAS = /\bcharla|berriketald/;
const RE_EMPRESAS = /premi|presentador|\bmc\b|entrega de|celebracion de empresa|cena|coctel|cocktail|feria|stand|congreso|mesa a mesa|por mesas|micromagia|aniversario|fin de ano|bezeroen/;
const RE_FIESTAS = /fiesta|festa|\bjai|zaparrada|ibiltaria|itinerante|\bgala|taller|tailer|cumplea|jubilaci|comunion|familiar|umeen|haur|gaztelekua|jaialdi|udaberri|eguna|topaketa|poteo|show/;

/** Público por el tipo de entidad (y el segmento para agencias e intermediarios). */
export function publicoDe(f: FichaVias): { publico: string | null; motivo: string } {
  if (f.carril === "entrenatzaile") return { publico: "lead", motivo: "lead de Entrenatzaile" };
  const seg = minus(f.segmento);
  if (seg === "agencia") return { publico: "agencia", motivo: "agencia de eventos" };
  if (seg === "intermediario") return { publico: "intermediario", motivo: "intermediario" };
  const t = minus(f.tipo_entidad).trim();
  const mapa: Record<string, string> = {
    ayuntamiento: "ayuntamiento",
    asociacion: "asociacion",
    "centro educativo": "colegio",
    particular: "particular",
    hosteleria: "hosteleria",
    empresa: "empresa",
  };
  if (mapa[t]) return { publico: mapa[t], motivo: `tipo_entidad ${f.tipo_entidad}` };
  const n = minus(f.nombre);
  if (/udala|ayuntamiento|batzorde nagusia|mankomun|liburutegi/.test(n)) return { publico: "ayuntamiento", motivo: "por el nombre (entidad municipal)" };
  if (/gobierno|jaurlaritza|diputaci|museo|kulturgune|antzoki|fundaci/.test(n)) return { publico: "institucion", motivo: "por el nombre (institución)" };
  return { publico: null, motivo: `tipo_entidad «${f.tipo_entidad ?? ""}» sin público claro` };
}

/**
 * Vía según lo que se le contrató o propuso. `duda` explica por qué la regla no
 * es concluyente (formato y tipo de entidad apuntan a vías distintas, o nada).
 */
export function viaPropuesta(f: FichaVias): { via: Via; motivo: string; duda?: string } {
  if (f.carril === "entrenatzaile") return { via: "entrenatzaile", motivo: "lead de Entrenatzaile" };
  const seg = minus(f.segmento);
  if (seg === "agencia") return { via: "empresas", motivo: "agencia → Empresas" };
  if (seg === "intermediario") return { via: "empresas", motivo: "intermediario → Empresas" };
  // Primero sin lo que va entre paréntesis (suelen ser precios: «150€ + cena»); si así no sale nada, con todo.
  const sinLinks = (f.ultimo_evento ?? "").replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, "$1");
  const evCorto = minus(sinLinks.replace(/\(.*?\)/g, " "));
  const evTodo = minus(sinLinks);
  const ev = RE_CHARLAS.test(evCorto) || RE_EMPRESAS.test(evCorto) || RE_FIESTAS.test(evCorto) ? evCorto : evTodo;
  const tipo = minus(f.tipo_entidad).trim();
  const charlas = RE_CHARLAS.test(ev);
  const emp = RE_EMPRESAS.test(ev);
  const fie = RE_FIESTAS.test(ev);
  // Por tipo de entidad, cuando el formato no decide.
  const porTipo: Via | null = ["empresa", "hosteleria"].includes(tipo) ? "empresas" : ["ayuntamiento", "asociacion", "centro educativo", "particular"].includes(tipo) ? "fiestas" : null;
  const corto = sinLinks.replace(/\s*\(.*?\)/g, "").slice(0, 60);
  if (charlas && !emp && !fie) return { via: "charlas", motivo: `contrató charla («${corto}»)` };
  if (charlas) return { via: emp ? "empresas" : "fiestas", motivo: `«${corto}»`, duda: "mezcla charla y otro formato" };
  if (emp && !fie) {
    if (porTipo === "fiestas" && tipo !== "particular") return { via: "fiestas", motivo: `«${corto}» en ${f.tipo_entidad}`, duda: `formato de Empresas (${corto}) en una entidad de ${f.tipo_entidad}: ¿fiestas o empresas?` };
    return { via: "empresas", motivo: `formato de empresa («${corto}»)` };
  }
  if (fie && !emp) {
    if (porTipo === "empresas") return { via: "fiestas", motivo: `«${corto}» para ${f.tipo_entidad}`, duda: `formato de Fiestas (${corto}) para una ${f.tipo_entidad}: ¿fiestas o empresas?` };
    return { via: "fiestas", motivo: `formato de fiestas («${corto}»)` };
  }
  if (emp && fie) return { via: porTipo ?? "fiestas", motivo: `«${corto}» (${f.tipo_entidad ?? "sin tipo"})`, duda: "el formato tiene de fiestas y de empresas" };
  if (porTipo) return { via: porTipo, motivo: `por tipo de entidad (${f.tipo_entidad})${corto ? `; «${corto}»` : ""}` };
  return { via: "fiestas", motivo: corto ? `«${corto}»` : "sin datos de formato", duda: "sin formato ni tipo de entidad que decida" };
}

// ── Condición (§1.4: se calcula, no se marca a mano) ───────────────────────

const NO_SE_HIZO = /no se hizo|sin confirmar|ninguno|nunca|no cerr|no se cerr|no respond|presupuesto enviado/;

/** ¿Hay un evento hecho? (fecha pasada y el texto no dice que no se hiciera) */
export function eventoHecho(f: FichaVias, hoy: string): boolean {
  const fecha = (f.fecha_ultimo_evento ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoy) return false;
  if (minus(f.segmento) === "recuperar") return false; // ultimo_evento describe la propuesta, no un evento
  return !NO_SE_HIZO.test(minus(f.ultimo_evento));
}

/** Condición calculada desde los datos de la ficha (sin mirar la guardada). */
export function condicionCalculada(f: FichaVias, hoy: string): { condicion: Condicion; motivo: string } {
  if (f.carril === "entrenatzaile") {
    return /^7/.test(f.estado ?? "") ? { condicion: "antiguo", motivo: "cliente de Entrenatzaile" } : { condicion: "nuevo", motivo: "lead sin compra" };
  }
  const seg = minus(f.segmento);
  if (eventoHecho(f, hoy)) return { condicion: "antiguo", motivo: `evento hecho (${(f.fecha_ultimo_evento ?? "").slice(0, 7)})` };
  if (seg === "antiguo" && /^7/.test(f.estado ?? "")) return { condicion: "antiguo", motivo: "7 Ganado" };
  if (seg === "recuperar") return { condicion: "recuperar", motivo: "propuesta que no se cerró" };
  if (seg === "referido" || /^referid|recomendaci.n de|referido por/.test(minus(f.origen))) return { condicion: "referido", motivo: `origen: ${f.origen ?? "referido"}` };
  return { condicion: "nuevo", motivo: "sin eventos ni propuestas previas" };
}

/**
 * Condición con la que trabaja el motor: la guardada, salvo que los datos digan
 * que ya hay un evento hecho (p. ej. post-evento.mjs pasa la ficha a segmento
 * antiguo con fecha_ultimo_evento). «no_contactar» manda siempre.
 */
export function condicionEfectiva(f: FichaVias, hoy: string): Condicion {
  if (f.condicion === "no_contactar") return "no_contactar";
  const calc = condicionCalculada(f, hoy).condicion;
  if (calc === "antiguo" && minus(f.segmento) === "antiguo") return "antiguo";
  if (esCondicion(f.condicion)) return f.condicion;
  return calc;
}

export function viaEfectiva(f: FichaVias): Via {
  return esVia(f.via) ? f.via : viaPropuesta(f).via;
}

export function publicoEfectivo(f: FichaVias): string | null {
  return f.publico || publicoDe(f).publico;
}

// ── Rachas y reglas por vía ────────────────────────────────────────────────

/**
 * Clave de racha: «vía · tipo». Las agencias llevan su tipo propio
 * («agencia · recordatorio_1»): su texto es fijo y no es el de los antiguos,
 * así que su racha no se mezcla con la del resto de Empresas y se conserva la
 * que tenían. Sin vía (tarjetas viejas antes del relleno) la clave es la de
 * siempre, para que nada cambie hasta rellenar.
 */
export function claveRacha(tipo: string, via: string | null | undefined, publico: string | null | undefined, clasificacion?: string | null): string {
  const base = tipo === "respuesta" ? `respuesta:${clasificacion ?? "otro"}` : tipo;
  const conPublico = tipo.startsWith("agencia_") ? base : publico === "agencia" ? `agencia · ${base}` : base;
  return via ? `${via} · ${conPublico}` : conPublico;
}

/** La clave de antes de las vías (para «tipos en manual» guardados en config). */
export function claveRachaAntigua(clave: string): string {
  return clave.replace(new RegExp(`^(${VIAS.join("|")}) · `), "");
}

export const CLAVE_REGLAS = "reglas_aprendidas";
export const claveReglasVia = (via: string | null | undefined) => (via ? `${CLAVE_REGLAS}@${via}` : CLAVE_REGLAS);

/** ¿Este documento de conocimiento es de OTRA vía? (la IA de una vía no lo carga) */
export function esDeOtraVia(clave: string, via: string | null | undefined): boolean {
  const m = /@([a-z]+)$/.exec(clave);
  if (!m) return false;
  return m[1] !== via;
}

// ── Anti-doble contacto (§1.3) ─────────────────────────────────────────────

/** Dominio de un email, salvo los genéricos (gmail, hotmail…), que no identifican a nadie. */
export function dominioEntidad(email: string | null | undefined): string | null {
  const m = /@([a-z0-9.-]+\.[a-z]{2,})/i.exec(email ?? "");
  if (!m) return null;
  const d = m[1].toLowerCase();
  if (/^(gmail|googlemail|hotmail|outlook|live|yahoo|icloud|me|msn|telefonica|euskaltel|protonmail|gmx)\./.test(d)) return null;
  return d;
}

/** Suma n días laborables (lunes a viernes). */
export function laborablesDesde(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  let k = n;
  while (k > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) k--;
  }
  return d.toISOString().slice(0, 10);
}

/** Tipos que son «primer mail» de una vía (los que no pueden coincidir en 10 laborables). */
export const TIPOS_PRIMER_MAIL = new Set(["primer_contacto", "agencia_1a", "agencia_1b", "reactivacion", "recuperacion", "primer_mail_publico_nuevo"]);

/** Tipos de charlas_tareas que son un primer mail (centros y ayuntamientos). */
export const TIPOS_PRIMER_MAIL_CHARLAS = ["mail_1", "ayto_mail_1_concejal", "ayto_mail_1_buzon"];

/** Un primer mail ya enviado (o preparado) a una entidad, en cualquier vía. */
export interface PrimerMail {
  via: string;
  fecha: string; // AAAA-MM-DD en que salió (o se preparó, si aún no ha salido)
  nombre: string; // ficha a la que se escribió
  dominios: string[];
  enlaces: string[]; // nombres de la ficha y de sus enlazadas (ficha_charlas / ficha_cliente)
}

const nombreDeEnlace = (s: string | null | undefined) => (/\[\[([^\]|]+)/.exec(s ?? "")?.[1] ?? "").trim();

/**
 * ¿Choca un primer mail de esta ficha con otro de OTRA vía a la misma entidad en
 * menos de 10 días laborables? Misma entidad = mismo dominio de email (no
 * genérico) o fichas enlazadas. Devuelve el choque y el primer día libre.
 */
export function choqueDobleContacto(
  f: { nombre: string; email?: string | null; responsable_email?: string | null; ficha_charlas?: string | null },
  via: string,
  recientes: PrimerMail[],
  hoy: string,
): { con: PrimerMail; libre: string } | null {
  const dominios = new Set([f.email, f.responsable_email].flatMap((e) => (e ?? "").split(/[\s,;/]+/)).map(dominioEntidad).filter((d): d is string => !!d));
  const enlaces = new Set([f.nombre, nombreDeEnlace(f.ficha_charlas)].filter(Boolean));
  let peor: { con: PrimerMail; libre: string } | null = null;
  for (const r of recientes) {
    if (r.via === via || r.nombre === f.nombre) continue;
    const misma = r.dominios.some((d) => dominios.has(d)) || r.enlaces.some((e) => enlaces.has(e));
    if (!misma) continue;
    const libre = laborablesDesde(r.fecha, 10);
    if (libre > hoy && (!peor || libre > peor.libre)) peor = { con: r, libre };
  }
  return peor;
}
