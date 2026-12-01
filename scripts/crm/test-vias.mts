// Pruebas de las Vías F1 del CRM (1-12-2026). npm test
//   · lib/crm-vias.ts: vía, público, condición, rachas, reglas por vía, anti-doble contacto.
//   · lib/crm-motor.ts (decidirMagia): las fichas que no son antiguos ya no reciben «Reactivación»,
//     «no contactar» no crea nada, ficha nueva de Empresas · organizador → primer mail C y «Check-in».
//   · Escenario con Supabase SIMULADO (servidor PostgREST mínimo en memoria) y una COPIA del vault
//     (si el vault está a mano; si no, con fichas de ejemplo): relleno idempotente, espejo en los dos
//     sentidos y segunda pasada idéntica, alta de una ficha nueva con vía.
// Nunca toca el Supabase real ni el vault real ni el estado del espejo (ESPEJO_ESTADO_DIR temporal).
import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtempSync, cpSync, existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import "./test-cargador.mjs";
import {
  viaPropuesta, publicoDe, condicionCalculada, condicionEfectiva, claveRacha, claveRachaAntigua, esDeOtraVia, claveReglasVia,
  choqueDobleContacto, dominioEntidad, laborablesDesde,
} from "../../lib/crm-vias.ts";

const HOY = "2026-12-01";
process.env.ESPEJO_ESTADO_DIR = mkdtempSync(join(tmpdir(), "espejo-estado-"));

// ── lib/crm-vias ─────────────────────────────────────────────────────────

test("vía y público por lo contratado (reglas del encargo F1)", () => {
  assert.equal(viaPropuesta({ segmento: "agencia" }).via, "empresas");
  assert.equal(viaPropuesta({ segmento: "intermediario" }).via, "empresas");
  assert.equal(viaPropuesta({ carril: "entrenatzaile" }).via, "entrenatzaile");
  assert.equal(viaPropuesta({ segmento: "antiguo", tipo_entidad: "ayuntamiento", ultimo_evento: "Magia Zaparrada may 2026" }).via, "fiestas");
  assert.equal(viaPropuesta({ segmento: "antiguo", tipo_entidad: "empresa", ultimo_evento: "celebración de empresa dic 2022" }).via, "empresas");
  assert.equal(viaPropuesta({ segmento: "antiguo", tipo_entidad: "hostelería", ultimo_evento: "mesa a mesa ago 2021" }).via, "empresas");
  assert.equal(viaPropuesta({ segmento: "antiguo", tipo_entidad: "centro educativo", ultimo_evento: "charla de atención" }).via, "charlas");
  // «cena» dentro del precio no cuenta como formato de empresa.
  const sl = viaPropuesta({ segmento: "antiguo", tipo_entidad: "asociación", ultimo_evento: "show ago 2023 (150€ + cena)" });
  assert.equal(sl.via, "fiestas");
  assert.equal(sl.duda, undefined);
  // Formato de fiestas para una empresa: duda.
  assert.ok(viaPropuesta({ segmento: "antiguo", tipo_entidad: "empresa", ultimo_evento: "Magia Zaparrada feb 2026" }).duda);
  assert.equal(publicoDe({ tipo_entidad: "centro educativo" }).publico, "colegio");
  assert.equal(publicoDe({ tipo_entidad: "otro", nombre: "Zaraitzuko Udala" }).publico, "ayuntamiento");
});

test("condición calculada (§1.4) y efectiva", () => {
  assert.equal(condicionCalculada({ segmento: "antiguo", fecha_ultimo_evento: "2025-05-01", ultimo_evento: "show" }, HOY).condicion, "antiguo");
  assert.equal(condicionCalculada({ segmento: "recuperar", fecha_ultimo_evento: "2023-02-01", ultimo_evento: "magia familiar (485€)" }, HOY).condicion, "recuperar");
  assert.equal(condicionCalculada({ segmento: "referido", origen: "referido por Iván (IKEA Barakaldo)" }, HOY).condicion, "referido");
  assert.equal(condicionCalculada({ segmento: "nuevo", fecha_ultimo_evento: "2027-06-09" }, HOY).condicion, "nuevo"); // evento futuro: aún no es antiguo
  assert.equal(condicionCalculada({ segmento: "charlas" }, HOY).condicion, "nuevo");
  assert.equal(condicionCalculada({ carril: "entrenatzaile", estado: "7 Cliente" }, HOY).condicion, "antiguo");
  // no_contactar manda siempre; post-evento (segmento antiguo + fecha pasada) sube un nuevo a antiguo.
  assert.equal(condicionEfectiva({ condicion: "no_contactar", segmento: "antiguo", fecha_ultimo_evento: "2025-01-01" }, HOY), "no_contactar");
  assert.equal(condicionEfectiva({ condicion: "nuevo", segmento: "antiguo", fecha_ultimo_evento: "2026-11-21", ultimo_evento: "taller" }, HOY), "antiguo");
  assert.equal(condicionEfectiva({ condicion: "referido", segmento: "referido" }, HOY), "referido");
});

test("rachas por vía: las agencias conservan su racha y lo viejo sin vía no cambia", () => {
  assert.equal(claveRacha("agencia_1a", null, "agencia"), "agencia_1a");
  assert.equal(claveRacha("recordatorio_1", null, "agencia"), "agencia · recordatorio_1");
  assert.equal(claveRacha("agencia_1a", "empresas", "agencia"), "empresas · agencia_1a");
  assert.equal(claveRacha("recordatorio_1", "empresas", "agencia"), "empresas · agencia · recordatorio_1");
  assert.equal(claveRacha("reactivacion", "fiestas", "ayuntamiento"), "fiestas · reactivacion");
  assert.equal(claveRacha("respuesta", "empresas", "empresa", "interesado"), "empresas · respuesta:interesado");
  assert.equal(claveRachaAntigua("empresas · agencia · recordatorio_1"), "agencia · recordatorio_1");
});

test("reglas por vía: comunes + las de su vía", () => {
  assert.equal(claveReglasVia(null), "reglas_aprendidas");
  assert.equal(claveReglasVia("fiestas"), "reglas_aprendidas@fiestas");
  assert.equal(esDeOtraVia("reglas_aprendidas", "fiestas"), false);
  assert.equal(esDeOtraVia("reglas_aprendidas@fiestas", "fiestas"), false);
  assert.equal(esDeOtraVia("reglas_aprendidas@empresas", "fiestas"), true);
  assert.equal(esDeOtraVia("guia_comercial", "empresas"), false);
});

test("anti-doble contacto: 10 laborables entre primeros mails de vías distintas", () => {
  assert.equal(dominioEntidad("ana@gmail.com"), null);
  assert.equal(dominioEntidad("kultura@deba.eus"), "deba.eus");
  assert.equal(laborablesDesde("2026-11-27", 10), "2026-12-11"); // viernes + 10 laborables
  const recientes = [{ via: "charlas", fecha: "2026-11-27", nombre: "Debako Udala", dominios: ["deba.eus"], enlaces: ["Debako Udala"] }];
  const c = choqueDobleContacto({ nombre: "Debako Udala (magia)", email: "kultura@deba.eus" }, "fiestas", recientes, HOY);
  assert.ok(c);
  assert.equal(c.libre, "2026-12-11");
  assert.equal(choqueDobleContacto({ nombre: "X", email: "kultura@deba.eus" }, "charlas", recientes, HOY), null); // misma vía
  assert.equal(choqueDobleContacto({ nombre: "X", email: "x@gmail.com" }, "fiestas", [{ ...recientes[0], dominios: ["gmail.com"] }], HOY), null);
  assert.ok(choqueDobleContacto({ nombre: "Kirikiño Ikastola (magia)", ficha_charlas: "[[Kirikiño Ikastola]]" }, "fiestas", [{ via: "charlas", fecha: HOY, nombre: "Kirikiño Ikastola", dominios: [], enlaces: ["Kirikiño Ikastola"] }], HOY));
  assert.equal(choqueDobleContacto({ nombre: "X", email: "kultura@deba.eus" }, "fiestas", recientes, "2026-12-11"), null); // ya pasaron
});

// ── lib/crm-motor (decidirMagia) ────────────────────────────────────────

const { decidirMagia } = await import("../../lib/crm-motor.ts");
const base = {
  id: "x", nombre: "Prueba", segmento: null, tipo_entidad: null, estado: "0 Por contactar", canal: "Mail", idioma: "es", email: "info@prueba-eventos.com", telefono: null,
  responsable: null, responsable_email: null, responsable_tel: null, ultimo_evento: null, fecha_ultimo_evento: null, mes_temporada: null,
  proxima_accion: null, fecha_proxima_accion: HOY, bloqueado_por: null, nivel_autonomia: "B" as const,
};
const sinReactivacion = (d: { tipo: string; cambios: Record<string, unknown>; instrucciones: string } | null) => {
  assert.ok(d);
  assert.notEqual(d.tipo, "reactivacion");
  assert.notEqual(d.cambios.proxima_accion, "Reactivación");
  assert.ok(!/Antiguos/.test(d.instrucciones), d.instrucciones);
};

test("las 3 fichas raras (referido, nuevo y «(magia)») ya no reciben «Reactivación»", () => {
  // Con los datos de hoy en el vault, antes y después del relleno (con y sin via/condicion guardadas).
  const ventades = { ...base, nombre: "Fundación Escuelas Ventades (magia)", segmento: "charlas", tipo_entidad: "centro educativo", estado: "9 Aparcado", ficha_charlas: "[[Fundación Escuelas Ventades]]" };
  const bar = { ...base, nombre: "Bar de la pareja de Iván (vía IKEA)", segmento: "referido", tipo_entidad: "hostelería", estado: "9 Aparcado", origen: "referido por Iván (IKEA Barakaldo)" };
  const manolo = { ...base, nombre: "Manolo (Eguzkilore)", segmento: "nuevo", tipo_entidad: "particular", estado: "3 Primer mensaje enviado", canal: "WhatsApp", telefono: "600000000", proxima_accion: "Recordatorio 1 (4 días laborables)" };
  for (const f of [ventades, bar, manolo]) {
    for (const ficha of [f, { ...f, via: "fiestas", condicion: f.segmento === "referido" ? "referido" : "nuevo" }]) {
      const d = decidirMagia(ficha);
      sinReactivacion(d);
      assert.equal(d!.nivel, "C");
    }
  }
  const dv = decidirMagia(ventades)!;
  assert.equal(dv.tipo, "check_in");
  assert.equal(dv.cambios.proxima_accion, "Check-in");
  const dm = decidirMagia(manolo)!;
  assert.equal(dm.tipo, "recordatorio_generico");
  assert.deepEqual([dm.cambios.estado, dm.cambios.proxima_accion], ["9 Aparcado", "Check-in"]);
  const db = decidirMagia({ ...bar, estado: "0 Por contactar" })!;
  assert.equal(db.tipo, "primer_contacto");
  assert.match(db.instrucciones, /quién le ha recomendado/);
});

test("«no contactar» no crea tareas", () => {
  for (const estado of ["0 Por contactar", "3 Primer mensaje enviado", "9 Aparcado", "5 Propuesta enviada"]) {
    assert.equal(decidirMagia({ ...base, estado, condicion: "no_contactar", segmento: "antiguo", fecha_ultimo_evento: "2025-01-01", ultimo_evento: "show" }), null);
  }
});

test("ficha nueva Empresas · organizador: primer mail de nivel C y, sin respuesta, «Check-in»", () => {
  const f = { ...base, nombre: "Organizador de premios (prueba)", tipo_entidad: "empresa", via: "empresas", publico: "organizador" };
  const d1 = decidirMagia(f)!;
  assert.equal(d1.tipo, "primer_contacto");
  assert.equal(d1.nivel, "C");
  assert.equal(d1.cambios.estado, "3 Primer mensaje enviado");
  const d2 = decidirMagia({ ...f, ...d1.cambios })!;
  assert.equal(d2.tipo, "recordatorio_generico");
  assert.deepEqual([d2.cambios.estado, d2.cambios.proxima_accion], ["9 Aparcado", "Check-in"]);
  const d3 = decidirMagia({ ...f, estado: "9 Aparcado", proxima_accion: "Check-in" })!;
  sinReactivacion(d3);
  assert.equal(d3.tipo, "check_in");
});

test("los antiguos siguen igual; antiguo con algo nuevo para él → primer mail C", () => {
  const ant = { ...base, nombre: "Kultur Elkartea Deba", segmento: "antiguo", tipo_entidad: "asociación", estado: "9 Aparcado", ultimo_evento: "Magia Zaparrada abr 2026", fecha_ultimo_evento: "2026-04-01", via: "fiestas", condicion: "antiguo" };
  assert.equal(decidirMagia(ant)!.tipo, "reactivacion");
  assert.equal(decidirMagia({ ...ant, estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio 1 (4 días laborables)" })!.tipo, "recordatorio_1");
  const nuevoParaEl = { ...base, nombre: "Kirikiño Ikastola (charla)", tipo_entidad: "centro educativo", via: "charlas", condicion: "antiguo", ficha_charlas: "[[Kirikiño Ikastola]]" };
  const d = decidirMagia(nuevoParaEl)!;
  assert.equal(d.tipo, "primer_mail_publico_nuevo");
  assert.equal(d.nivel, "C");
  assert.equal(decidirMagia({ ...nuevoParaEl, ...d.cambios })!.tipo, "recordatorio_generico");
  // Agencia que ya es cliente: check-in con lo que hicisteis, nunca los textos en frío de agencias.
  const agCliente = { ...base, nombre: "Alara Bik SL", tipo_entidad: "empresa", via: "fiestas", publico: "agencia", condicion: "antiguo", responsable: "Maite", ultimo_evento: "Magia Zaparrada feb 2026", fecha_ultimo_evento: "2026-02-01" };
  for (const estado of ["0 Por contactar", "9 Aparcado"]) {
    const d = decidirMagia({ ...agCliente, estado })!;
    assert.equal(d.tipo, "check_in");
    assert.match(d.instrucciones, /YA ha trabajado contigo/);
  }
  assert.equal(decidirMagia({ ...agCliente, estado: "4 Ha respondido" })!.tipo, "propuesta");
  assert.doesNotMatch(decidirMagia({ ...agCliente, estado: "4 Ha respondido" })!.instrucciones, /QUÉ FORMATO/);
  assert.equal(decidirMagia({ ...agCliente, estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio 1" })!.tipo, "recordatorio_1");
  assert.ok(!decidirMagia({ ...agCliente, estado: "3 Primer mensaje enviado", proxima_accion: "Recordatorio 1" })!.borrador, "sin texto fijo de agencias");
  // Agencias y recuperar, como siempre.
  assert.equal(decidirMagia({ ...base, segmento: "agencia", tipo_entidad: "empresa" })!.tipo, "agencia_1b");
  assert.equal(decidirMagia({ ...base, segmento: "recuperar", estado: "9 Aparcado", ultimo_evento: "propuesta 2023" })!.tipo, "recuperacion");
  // Aparcar tras el cierre: antiguo → Reactivación; nuevo → Check-in.
  assert.equal(decidirMagia({ ...ant, estado: "6 En conversación", proxima_accion: "Aparcar si no contesta" })!.cambios.proxima_accion, "Reactivación");
  assert.equal(decidirMagia({ ...base, via: "empresas", condicion: "nuevo", estado: "6 En conversación", proxima_accion: "Aparcar si no contesta" })!.cambios.proxima_accion, "Check-in");
});

// ── Reparto de reglas ───────────────────────────────────────────────────

test("reparto de reglas comunes: numeración estable y vía sugerida", async () => {
  const { reglasNumeradas, marcarMovida, viaSugerida } = await import("../../lib/crm-aprendizaje.ts");
  const texto = "Reglas que Alain ha fijado.\n\n1. (05-11-2026) Dentro de un hilo, sin saludo ni firma.\n\n2. (06-11-2026) Con agencias: nunca precios en el primer mail. [tipos: agencia_1a]\n\n3. (07-11-2026) Con ayuntamientos, en euskera.";
  const r = reglasNumeradas(texto);
  assert.equal(r.size, 3);
  assert.equal(viaSugerida(r.get(1)!), null);
  assert.equal(viaSugerida(r.get(2)!), "empresas");
  assert.equal(viaSugerida(r.get(3)!), "fiestas");
  const movida = marcarMovida(texto, 2, "empresas", "01-12-2026");
  assert.match(movida, /\n\n2\. \(movida a la vía empresas el 01-12-2026\)\n\n3\. /);
  assert.equal(reglasNumeradas(movida).size, 3);
});

// ── Escenario: Supabase simulado + copia del vault ─────────────────────

type Fila = Record<string, unknown>;
function servidorFalso(tablas: Record<string, Fila[]>) {
  const valor = (v: string) => (v === "null" ? null : v);
  const filtrar = (filas: Fila[], q: URLSearchParams) =>
    filas.filter((f) => {
      for (const [k, v] of q) {
        if (["select", "order", "offset", "limit"].includes(k)) continue;
        const m = /^(eq|neq|is)\.(.*)$/.exec(v);
        if (!m) continue;
        const x = f[k] ?? null;
        if (m[1] === "eq" && String(x) !== m[2]) return false;
        if (m[1] === "neq" && String(x) === m[2]) return false;
        if (m[1] === "is" && x !== valor(m[2])) return false;
      }
      return true;
    });
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const u = new URL(req.url ?? "/", "http://x");
    const tabla = u.pathname.replace(/^\/rest\/v1\//, "");
    let cuerpo = "";
    for await (const c of req) cuerpo += c;
    const json = (s: number, d: unknown) => {
      res.writeHead(s, { "Content-Type": "application/json" });
      res.end(d === null ? "" : JSON.stringify(d));
    };
    if (tabla === "rpc/crm_vias_derivadas") return json(200, { tareas: 0, correcciones: 0 });
    const filas = (tablas[tabla] ??= []);
    if (req.method === "GET") {
      let out = filtrar(filas, u.searchParams);
      const sel = u.searchParams.get("select");
      if (sel && sel !== "*") {
        const cols = sel.split(",");
        // Como Supabase sin sql/crm-vias.sql: pedir una columna de vías que no existe da 400.
        const falta = tabla === "crm_fichas" && out.length ? cols.find((c) => ["via", "publico", "condicion", "tirada"].includes(c) && !(c in out[0])) : undefined;
        if (falta) return json(400, { message: `column ${falta} does not exist` });
        out = out.map((f) => Object.fromEntries(cols.map((c) => [c, f[c] ?? null])));
      }
      const off = Number(u.searchParams.get("offset") ?? 0);
      const lim = Number(u.searchParams.get("limit") ?? 100000);
      const rango = /^(\d+)-(\d+)$/.exec(String(req.headers.range ?? ""));
      out = rango ? out.slice(Number(rango[1]), Number(rango[2]) + 1) : out.slice(off, off + lim);
      return json(200, out);
    }
    if (req.method === "PATCH") {
      const cambios = JSON.parse(cuerpo);
      for (const f of filtrar(filas, u.searchParams)) Object.assign(f, cambios, { actualizado_en: new Date().toISOString() });
      return json(204, null);
    }
    if (req.method === "POST") {
      const nuevas = ([] as Fila[]).concat(JSON.parse(cuerpo)).map((f) => ({ id: randomUUID(), creado_en: new Date().toISOString(), actualizado_en: new Date().toISOString(), ...f }));
      filas.push(...nuevas);
      return json(201, nuevas);
    }
    json(405, { message: "no" });
  });
}

const VAULT = process.env.VAULT_COMERCIAL ?? join(process.env.HOME ?? "", "mnt", "Alain Zulaika 2026", "02 - AREAS", "💼 EMPRESA", "🗂️ COMERCIAL");

test("escenario simulado: relleno idempotente, espejo en los dos sentidos y alta con vía", async (t) => {
  const { filaDesdeFicha } = await import("./prospectos-lib.mjs");
  const { espejoProspectos } = await import("./espejo-prospectos.mjs");
  const { notaClasificacion, clasificar, aplicar } = await import("./rellenar-vias.mjs");
  const { altasVault } = await import("./altas-vault.mjs");
  const parseFicha = (await import("./prospectos-lib.mjs")).parseFicha;

  // Copia del vault (o fichas de ejemplo si no está a mano).
  const raiz = mkdtempSync(join(tmpdir(), "vias-vault-"));
  const com = join(raiz, "COMERCIAL");
  const dP = join(com, "Prospectos");
  const dL = join(com, "Vías", "Entrenatzaile", "Leads");
  mkdirSync(join(com, "Vías", "Charlas", "Centros"), { recursive: true });
  mkdirSync(dL, { recursive: true });
  const conVault = existsSync(join(VAULT, "Prospectos"));
  if (conVault) {
    cpSync(join(VAULT, "Prospectos"), dP, { recursive: true });
    cpSync(join(VAULT, "Vías", "Entrenatzaile", "Leads"), dL, { recursive: true });
  } else {
    mkdirSync(dP, { recursive: true });
    writeFileSync(join(dP, "Ejemplo Udala.md"), "---\ntags: [prospecto]\nnegocio: magia\nsegmento: antiguo\ntipo_entidad: ayuntamiento\nestado: 9 Aparcado\nultimo_evento: Magia Zaparrada may 2026\nfecha_ultimo_evento: 2026-05-13\n---\n\n# Ejemplo Udala\n\n## Registro\n\n- 2026-05-13 · Sistema · Show hecho\n\n## Notas\n");
    writeFileSync(join(dL, "Ana Ejemplo.md"), "---\ntags:\n  - lead\nnegocio: entrenatzaile\ntirada: t03\nestado: 9 Aparcado\nemail: ana@example.com\n---\n\n# Ana Ejemplo\n\n## Registro\n\n- 2026-11-20 · Mail · Hola\n");
  }
  t.diagnostic(conVault ? `copia del vault: ${readdirSync(dP).length} prospectos y ${readdirSync(dL).length} leads` : "sin vault a mano: fichas de ejemplo");

  // Supabase simulado con las fichas tal cual (como las dejó el importador) y el SQL de vías ya aplicado.
  const fichas: Fila[] = [];
  const inter: Fila[] = [];
  const viejo = "2026-11-01T00:00:00.000Z";
  for (const [dir, carril] of [[dP, "magia"], [dL, "entrenatzaile"]] as const) {
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".md"))) {
      const { fila, registro } = filaDesdeFicha(f.slice(0, -3), readFileSync(join(dir, f), "utf8"), carril);
      const id = randomUUID();
      fichas.push({ id, via: null, publico: null, condicion: null, tirada: null, ...fila, actualizado_en: viejo });
      registro.forEach((r: Fila, i: number) => inter.push({ id: randomUUID(), ficha_id: id, fecha: r.fecha, canal: r.canal, texto: r.texto, raw: r.raw, orden: i, origen: "vault", creado_en: viejo }));
    }
  }
  const srv = servidorFalso({ crm_fichas: fichas, crm_interacciones: inter, charlas_config: [], crm_tareas: [], charlas_centros: [] });
  await new Promise<void>((ok) => srv.listen(0, ok));
  const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  const key = "falsa";
  process.env.SUPABASE_URL = url;
  process.env.SUPABASE_SERVICE_KEY = key;
  try {
    // 0. Espejo antes del relleno: nada que cambiar.
    const e0 = await espejoProspectos({ dir: dP, url, key });
    t.diagnostic(`espejo antes del relleno: ${e0.iguales} iguales, ${e0.distintas} distintas${e0.distintas ? ` (${e0.diferencias.map((x: Fila) => `${x.nombre}: ${(x.difs as string[]).join("; ")}`).join(" | ") || "solo el cuerpo"})` : ""}`);
    // 1. Simulación → nota → validada → aplicar (y segunda vez: nada).
    const { PERFILES } = await import("./prospectos-lib.mjs");
    const leer = (dir: string, carril: "magia" | "entrenatzaile") =>
      readdirSync(dir)
        .filter((x) => x.endsWith(".md"))
        .map((f) => {
          const p = parseFicha(readFileSync(join(dir, f), "utf8"), PERFILES[carril]);
          return clasificar(f.slice(0, -3), p.frontmatter, p.registro, carril, HOY);
        });
    const pros = leer(dP, "magia");
    const leads = leer(dL, "entrenatzaile");
    const lista = join(com, `${HOY} Clasificación de Prospectos por vía.md`);
    writeFileSync(lista, notaClasificacion(pros, leads, HOY).replace("validada: false", "validada: true"));
    const r1 = await aplicar({ lista, comprobar: false });
    assert.equal(r1.cambiadas, fichas.length);
    assert.equal(r1.sin_lista.length, 0);
    t.diagnostic(`relleno: ${r1.cambiadas} fichas · ${JSON.stringify(r1.por_via)}`);
    const r2 = await aplicar({ lista, comprobar: false });
    assert.equal(r2.cambiadas, 0, "segunda pasada del relleno: nada que cambiar");
    assert.ok(fichas.every((f) => f.via && f.condicion), "todas con vía y condición");
    // La tirada de los leads pasa a su columna.
    for (const f of fichas.filter((x) => x.carril === "entrenatzaile")) assert.ok(!(f.datos as Fila)?.tirada || f.tirada);

    // 2. Espejo: baja via/publico/condicion al frontmatter; la segunda pasada deja las notas idénticas.
    for (const [dir, carril] of [[dP, "magia"], [dL, "entrenatzaile"]] as const) {
      const a = await espejoProspectos({ dir, url, key, carril });
      const foto = Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
      const b = await espejoProspectos({ dir, url, key, carril });
      assert.equal(b.distintas, 0, `${carril}: segunda pasada sin cambios`);
      for (const f of readdirSync(dir)) assert.equal(readFileSync(join(dir, f), "utf8"), foto[f], `${carril}: ${f} idéntica`);
      t.diagnostic(`espejo ${carril}: 1.ª pasada ${a.distintas} reescritas · 2.ª pasada ${b.iguales} iguales`);
    }
    const unaNota = readFileSync(join(dP, readdirSync(dP).find((f) => f.endsWith(".md"))!), "utf8");
    assert.match(unaNota, /^via: (fiestas|empresas|charlas)$/m);
    assert.match(unaNota, /^condicion: [a-z_]+$/m);

    // 3. Cambio en Obsidian: la condición sube a Supabase.
    const nombre = String(fichas.find((f) => f.carril === "magia")!.nombre);
    const ruta = join(dP, `${nombre.replace(/[\/\\:*?"<>|]/g, "-")}.md`);
    await new Promise((ok) => setTimeout(ok, 30));
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace(/^condicion: .*$/m, "condicion: no_contactar"));
    const { utimesSync } = await import("node:fs");
    utimesSync(ruta, new Date(), new Date(Date.now() + 60000));
    const c = await espejoProspectos({ dir: dP, url, key });
    assert.equal(c.subidas, 1);
    assert.equal(fichas.find((f) => f.nombre === nombre)!.condicion, "no_contactar");

    // 4. Alta: ficha nueva en Prospectos/ con vía empresas y público organizador.
    const tpl = join(VAULT, "..", "..", "..", "03 - RECURSOS", "_ TEMPLATES", "TPL - Prospecto.md");
    const plantilla = existsSync(tpl) ? readFileSync(tpl, "utf8") : "---\ntags: [prospecto]\nnegocio: magia\ntipo_entidad: \nemail: \nestado: 0 Por contactar\nfecha_proxima_accion: \nvia: \npublico: \ncondicion: \n---\n\n## Registro\n\n- 2026-12-01 · Ficha creada\n";
    writeFileSync(join(dP, "Organizador de premios (prueba).md"), plantilla.replace(/^tipo_entidad: *$/m, "tipo_entidad: empresa").replace(/^via: *$/m, "via: empresas").replace(/^publico: *$/m, "publico: organizador").replace(/^email: *$/m, "email: info@premios-prueba.es").replace(/^fecha_proxima_accion: *$/m, `fecha_proxima_accion: ${HOY}`));
    const alta = await altasVault({ url, key, vaultCharlas: join(com, "Vías", "Charlas") });
    assert.equal(alta.altas.filter((a: Fila) => a.carpeta === "Prospectos").length, 1, JSON.stringify(alta.errores));
    const nueva = fichas.find((f) => f.nombre === "Organizador de premios (prueba)")!;
    assert.deepEqual([nueva.via, nueva.publico], ["empresas", "organizador"]);
    const d = decidirMagia({ ...base, ...nueva } as never)!;
    assert.deepEqual([d.tipo, d.nivel], ["primer_contacto", "C"]);
    const d2 = decidirMagia({ ...base, ...nueva, ...d.cambios } as never)!;
    assert.deepEqual([d2.tipo, d2.cambios.proxima_accion], ["recordatorio_generico", "Check-in"]);
  } finally {
    srv.close();
  }
});
