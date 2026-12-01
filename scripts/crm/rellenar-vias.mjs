#!/usr/bin/env node
// Relleno de vía, público y condición en crm_fichas (Vías F1, 1-12-2026).
//
//   node scripts/crm/rellenar-vias.mjs --simular [--hoy AAAA-MM-DD]
//       Lee las fichas del vault (Prospectos/ y Vías/Entrenatzaile/Leads/, que son
//       el espejo de Supabase), las clasifica y escribe la lista para validar en
//       «COMERCIAL/AAAA-MM-DD Clasificación de Prospectos por vía.md».
//       No toca Supabase.
//
//   node scripts/crm/rellenar-vias.mjs --aplicar [--comprobar] [--lista <ruta>]
//       Lee esa nota YA VALIDADA (frontmatter `validada: true`, lo pone Alain) y
//       escribe en Supabase via/publico/condicion (y tirada de los leads) solo
//       donde cambia. Idempotente: una segunda pasada no cambia nada. Al final
//       pone la vía a las tarjetas y correcciones viejas (rpc crm_vias_derivadas).
//       --comprobar = dice qué cambiaría, sin escribir.
//
// La clasificación es la de lib/crm-vias.ts más los casos repasados a mano en
// AJUSTES (abajo), cada uno con su motivo. Las correcciones de Alain se hacen en
// la nota, no aquí: la nota manda.

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFicha, PERFILES } from "./prospectos-lib.mjs";
import { viaPropuesta, publicoDe, condicionCalculada, esVia, esCondicion, NOMBRE_VIA, VIAS } from "../../lib/crm-vias.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Casos repasados a mano al leer Registro y ultimo_evento (1-12-2026). `duda` = sube arriba de la lista.
export const AJUSTES = {
  "Eguzkilore": { via: "empresas", publico: "hosteleria", motivo: "bar con show mensual (tipo_entidad dice asociación)", duda: "La ficha dice asociación, pero es el bar Eguzkilore: lo pongo en Empresas · hostelería. ¿Vale?" },
  "Mendebaldea BHI + Etorkizun Alea GE": { via: "fiestas", publico: "colegio", motivo: "lo que repite es el show de Navidad; las charlas van en su ficha de charlas", duda: "El diseño ponía Mendebaldea → Charlas, pero lo que se repite cada año en esta ficha es el show de Navidad, y las charlas ya tienen su ficha en charlas_centros («Mendebaldea BHI (referencia charlas)»). Propongo Fiestas · colegio. ¿Fiestas o Charlas?" },
  "Integra Cooperativa": { via: "empresas", publico: "empresa", motivo: "celebración de empresa con magia + charla (dic 2022)" },
  "Amaia Marcos (50 cumpleaños)": { via: "fiestas", publico: "particular", condicion: "antiguo", motivo: "el Registro dice que contrató dos veces", duda: "Segmento «recuperar», pero el Registro dice que contrató dos veces (50 cumpleaños y la fiesta de su grupo). La pongo como antigua. ¿Correcto?" },
  "Createch Medical": { condicion: "no_contactar", motivo: "decisión: no se contacta, por motivo personal", duda: "Ya está en 8 Perdido con «no se contacta, por motivo personal». La pongo en no_contactar para que ninguna vía ni el buscador vuelvan a escribirle. ¿Vale, o la dejo en recuperar?" },
  "Cofisape": { via: "fiestas", publico: "asociacion", motivo: "duplicada de Ermuako Jai Batzordea (factura Cofisape)", duda: "Ficha duplicada de [[Ermuako Jai Batzordea]] y está en 0 Por contactar: el motor la puede sacar. No cambio estados: ¿la pasas tú a 8 Perdido (o la borramos) en el panel?" },
  "Fundación Escuelas Ventades (magia)": { via: "fiestas", publico: "colegio", condicion: "nuevo", motivo: "pidió información del espectáculo para la fiesta del centro (jun 2027)" },
  "Manolo (Eguzkilore)": { via: "fiestas", publico: "particular", condicion: "nuevo", motivo: "cumpleaños de su hija; vino a un show, no le recomendó nadie" },
  "Bar de la pareja de Iván (vía IKEA)": { via: "empresas", publico: "hosteleria", condicion: "referido", motivo: "bar; lo recomienda Iván de [[IKEA Barakaldo]]" },
  "Somos Experiences - EDT Eventos": { via: "empresas", publico: "agencia", motivo: "agencia que contrató (BIELE 2023)", duda: "Agencia de eventos que ya te contrató: Empresas · agencia · antiguo (como dice el diseño). Ojo: con público agencia el motor le aplica el flujo de agencias (check-in cada 6 meses), no la reactivación por temporada. ¿Vale?" },
  "Gobierno Vasco – Dir. Aprendizaje e Innovación (Educación)": { via: "empresas", publico: "institucion", motivo: "presentador-mago en la entrega de premios de Bachillerato" },
  "Debegesa": { via: "empresas", publico: "institucion", motivo: "MC y magia en la premiación STEAM Erronka (agencia pública comarcal)" },
  "Mondragon Goi Eskola Politeknikoa (Lego League)": { via: "empresas", publico: "organizador", motivo: "acto de la First Lego League (competición)", duda: "Mondragon Unibertsitatea (Lego League): lo pongo en Empresas · organizador (es un acto/competición, no una fiesta escolar). ¿O Fiestas · colegio?" },
  "Laboral Kutxa": { via: "empresas", publico: "empresa", motivo: "empresa que financia un show para ASPACE", duda: "Laboral Kutxa pagó un show para ASPACE (lo organiza ASPACE): Empresas · empresa. ¿O mejor una ficha de ASPACE en Fiestas · asociación?" },
  "IKEA Barakaldo": { via: "empresas", publico: "empresa", motivo: "shows en tienda (sep y dic 2023, Halloween 2022)", duda: "IKEA: shows familiares en la tienda. Lo pongo en Empresas · empresa (quien compra es una empresa). ¿Vale?" },
  "CAF Signalling": { via: "empresas", publico: "empresa", motivo: "show de Navidad para la plantilla y sus familias" },
  "Aquarium Donostia": { via: "fiestas", publico: "empresa", motivo: "propuesta de show familiar (jun 2023)" },
  "Kultur Kabia – Izarra Centre": { via: "fiestas", publico: "empresa", motivo: "talleres para su programación cultural" },
  "Debalai Elkartea": { via: "empresas", publico: "asociacion", motivo: "Bezeroen eguna (día del cliente de los comercios): show infantil + cóctel", duda: "Debalai es una asociación de comercios y el evento es su día del cliente: Empresas (promoción comercial) y no Fiestas. ¿Vale?" },
  "AIZU Elgoibarko Ostalaritza Elkartea": { via: "empresas", publico: "hosteleria", motivo: "magia ibiltaria por los bares de la asociación de hostelería", duda: "AIZU (hosteleros de Elgoibar), magia itinerante por los bares en noviembre: Empresas · hostelería. ¿O Fiestas · asociación?" },
  "Gaztetandik KE (Errezil)": { via: "fiestas", publico: "asociacion", motivo: "poteo y cócteles en las fiestas de Errezil" },
  "Etxebarria (cóctel)": { via: "empresas", publico: "particular", motivo: "cóctel 13 feb 2026 (sin tipo de entidad)", duda: "«Etxebarria (cóctel)» no tiene tipo de entidad ni datos: ¿empresa, particular o ayuntamiento (Etxebarriko Udala)?" },
  "Mallabiko jaiak": { via: "fiestas", publico: "asociacion", motivo: "Magia Zaparrada en las fiestas de Mallabia (25 oct 2026)" },
  "Erreka-Ortu EDT": { via: "fiestas", publico: "asociacion", motivo: "show oct 2025" },
  "La Gran Gala (Telmo Peñil)": { via: "fiestas", publico: "organizador", motivo: "productor de La Gran Gala (2025 y 2026)" },
  "Makina Erreminta Museoa": { via: "fiestas", publico: "institucion", motivo: "show en el museo (dic 2024)" },
  "Sanagustin Kulturgunea": { via: "fiestas", publico: "institucion", motivo: "gala oct 2023 (centro cultural)" },
  "Social Antzokia": { via: "fiestas", publico: "institucion", motivo: "show dic 2023 (teatro de Basauri)" },
  "Zaraitzuko Batzorde Nagusia": { via: "fiestas", publico: "ayuntamiento", motivo: "magia ibiltaria (junta del valle de Salazar)" },
  "Durangaldea (Iurreta)": { via: "fiestas", publico: "asociacion", motivo: "propuesta de gertuko magia (jun 2022)" },
  "Zehar Heziketa eta Programak": { via: "fiestas", publico: "organizador", motivo: "talleres + show de fin de año para la ludoteka" },
  "Topagunea - Taupa Mugimendua": { via: "fiestas", publico: "asociacion", motivo: "más de 20 bolos en su programa (EUSFERA)" },
  "Dramagia - Magionetas SC": { via: "fiestas", publico: "organizador", motivo: "organizan el encuentro de magia de Bilbao y galas" },
  "Elgoibarko Udala – Sustapen Ekonomikoa": { via: "fiestas", publico: "ayuntamiento", motivo: "STEM Emakumeak feb 2025", duda: "Elgoibar, Promoción Económica (STEM Emakumeak, feb 2025): ¿acto institucional (Empresas · institución) o actividad cultural (Fiestas · ayuntamiento)? Lo dejo en Fiestas." },
  "Café Irun (Korsa Gestión SL)": { via: "empresas", publico: "hosteleria", motivo: "evento de fin de año (dic 2025)" },
};

function argumento(nombre) {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function cargarEnv() {
  const envPath = join(RAIZ, ".env.local");
  if (!existsSync(envPath)) return;
  for (const l of readFileSync(envPath, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

/** Carpeta COMERCIAL del vault (VAULT_CHARLAS_DIR apunta a COMERCIAL/Vías/Charlas). */
export function dirComercial(vaultCharlas = process.env.VAULT_CHARLAS_DIR) {
  if (!vaultCharlas) throw new Error("Falta VAULT_CHARLAS_DIR (o --comercial <ruta>)");
  return join(vaultCharlas, "..", "..");
}

/** Clasifica una ficha (frontmatter + Registro) → { via, publico, condicion, motivo, duda }. */
export function clasificar(nombre, fm, registro, carril, hoy) {
  const f = { nombre, carril, ...fm };
  const a = AJUSTES[nombre] ?? {};
  const v = viaPropuesta(f);
  const p = publicoDe(f);
  const c = condicionCalculada(f, hoy);
  const via = a.via ?? v.via;
  const publico = a.publico ?? p.publico;
  let condicion = a.condicion ?? c.condicion;
  // El Registro manda sobre la condición calculada cuando dice que no se le escriba.
  const reg = (registro ?? []).map((r) => r.texto).join(" ").toLowerCase();
  let duda = a.duda ?? null;
  if (!a.condicion && /no se contacta|no quiere (que le escrib|más mensajes|mas mensajes)|no contactar|no le escrib/.test(reg)) {
    condicion = "no_contactar";
    duda = duda ?? "El Registro dice que no se le escriba: la pongo en no_contactar. ¿Vale?";
  }
  if (!a.via && v.duda) duda = duda ?? `Vía: ${v.duda}`;
  if (!publico) duda = duda ?? `Público: ${p.motivo}. ¿Cuál?`;
  const motivo = a.motivo ?? [v.motivo, c.motivo].filter(Boolean).join(" · ");
  return { nombre, carril, via, publico: publico ?? "?", condicion, motivo, duda, tirada: carril === "entrenatzaile" ? fm.tirada ?? null : null };
}

function leerCarpeta(dir, carril, hoy) {
  const perfil = PERFILES[carril];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort((a, b) => a.localeCompare(b, "es"))
    .map((f) => {
      const p = parseFicha(readFileSync(join(dir, f), "utf8"), perfil);
      return clasificar(f.slice(0, -3), p.frontmatter, p.registro, carril, hoy);
    });
}

const linea = (x) => `- [[${x.nombre}]] · ${x.via} · ${x.publico} · ${x.condicion} · ${x.motivo}`;

export function notaClasificacion(prospectos, leads, hoy) {
  const todas = [...prospectos, ...leads];
  const cuenta = (lista, k) => lista.reduce((m, x) => ((m[x[k]] = (m[x[k]] ?? 0) + 1), m), {});
  const porVia = cuenta(todas, "via");
  const porCond = cuenta(prospectos, "condicion");
  const dudas = prospectos.filter((x) => x.duda);
  const out = [];
  out.push("---", "tags: [comercial, vias]", "validada: false", `fecha: ${hoy}`, "---", "");
  out.push(`# Clasificación de Prospectos por vía (${hoy.split("-").reverse().join("-")})`, "");
  out.push("**Simulación de las Vías F1: no hay nada aplicado en Supabase.** Una línea por ficha: `vía · público · condición · motivo`.");
  out.push("Corrige aquí lo que no te cuadre (solo la vía, el público o la condición; el motivo da igual) y, cuando esté bien, cambia arriba `validada: false` por `validada: true`. El relleno real (`node scripts/crm/rellenar-vias.mjs --aplicar`) lee esta nota tal cual y se niega a aplicar si no está validada.", "");
  out.push(`Vías: ${VIAS.map((v) => `\`${v}\``).join(" · ")} · Condiciones: \`nuevo\` · \`antiguo\` · \`recuperar\` · \`referido\` · \`no_contactar\``, "");
  out.push(`## Dudas (${dudas.length})`, "");
  out.push("Lo que la regla no resuelve sola. Debajo de cada duda, la línea que propongo (es la que vale: corrígela ahí mismo).", "");
  for (const x of dudas) out.push(`- **${x.nombre}**: ${x.duda}`, `  ${linea(x)}`);
  out.push("", "## Recuento", "");
  for (const v of VIAS) out.push(`- ${NOMBRE_VIA[v]} (\`${v}\`): ${porVia[v] ?? 0}`);
  out.push(`- Total: ${todas.length} (${prospectos.length} de Prospectos/ y ${leads.length} de Leads/)`);
  out.push(`- Condición en Prospectos/: ${Object.entries(porCond).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ")}`, "");
  for (const v of VIAS) {
    const lista = prospectos.filter((x) => x.via === v && !x.duda);
    if (!lista.length) continue;
    out.push(`## ${NOMBRE_VIA[v]} (${lista.length}${dudas.some((d) => d.via === v) ? ` + ${dudas.filter((d) => d.via === v).length} en dudas` : ""})`, "");
    for (const x of lista) out.push(linea(x));
    out.push("");
  }
  out.push(`## Leads de Entrenatzaile (${leads.length})`, "");
  out.push("Todos `entrenatzaile · lead`; `antiguo` solo si ya es cliente. La tirada (`t03`, orgánico…) pasa del frontmatter a su columna.", "");
  out.push(`> [!note]- Ver los ${leads.length} leads`);
  for (const x of leads) out.push(`> ${linea(x)}`);
  out.push("");
  return out.join("\n");
}

/** Lee las líneas `- [[Nombre]] · via · publico · condicion · motivo` de la nota (también dentro de callouts y dudas). */
export function leerLista(texto) {
  const fm = /^---\n([\s\S]*?)\n---/.exec(texto)?.[1] ?? "";
  const validada = /^validada:\s*true\s*$/m.test(fm);
  const filas = new Map();
  const errores = [];
  for (const l of texto.split("\n")) {
    const m = /^\s*(?:>\s*)?- \[\[([^\]|]+)(?:\|[^\]]*)?\]\] · ([^·]+?) · ([^·]+?) · ([^·]+?)(?: · .*)?$/.exec(l);
    if (!m) continue;
    const [, nombre, via, publico, condicion] = m.map((s) => (s ?? "").trim());
    if (!esVia(via)) errores.push(`${nombre}: vía «${via}» no válida`);
    else if (!esCondicion(condicion)) errores.push(`${nombre}: condición «${condicion}» no válida`);
    else if (!publico || publico === "?") errores.push(`${nombre}: falta el público`);
    else filas.set(nombre, { via, publico, condicion });
  }
  return { validada, filas, errores };
}

export async function aplicar({ lista, comprobar }) {
  cargarEnv();
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("Faltan SUPABASE_URL / SUPABASE_SERVICE_KEY");
  const { validada, filas, errores } = leerLista(readFileSync(lista, "utf8"));
  if (errores.length) throw new Error(`La lista tiene líneas mal escritas:\n  ${errores.join("\n  ")}`);
  if (!validada && !comprobar) throw new Error("La nota no está validada (frontmatter `validada: true`). No se aplica nada.");
  const rest = async (ruta, opciones = {}) => {
    const r = await fetch(`${url}/rest/v1/${ruta}`, { ...opciones, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: opciones.prefer ?? "return=minimal" } });
    const t = await r.text();
    if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
    return t.trim() ? JSON.parse(t) : null;
  };
  const fichas = [];
  for (let desde = 0; ; desde += 1000) {
    const lote = await rest(`crm_fichas?select=id,carril,nombre,via,publico,condicion,tirada,datos&order=nombre&offset=${desde}&limit=1000`, { prefer: "return=representation" });
    fichas.push(...(lote ?? []));
    if (!lote || lote.length < 1000) break;
  }
  const res = { cambiadas: 0, iguales: 0, sin_lista: [], no_en_supabase: [], por_via: {} };
  const vistas = new Set();
  for (const f of fichas) {
    const x = filas.get(f.nombre);
    if (!x) {
      res.sin_lista.push(`${f.nombre} (${f.carril})`);
      continue;
    }
    vistas.add(f.nombre);
    res.por_via[x.via] = (res.por_via[x.via] ?? 0) + 1;
    const cambios = {};
    for (const k of ["via", "publico", "condicion"]) if (f[k] !== x[k]) cambios[k] = x[k];
    // Leads: la tirada pasa de datos.tirada a su columna (y sale de datos).
    if (f.carril === "entrenatzaile" && f.datos?.tirada != null && !f.tirada) {
      cambios.tirada = String(f.datos.tirada);
      const { tirada, ...resto } = f.datos;
      void tirada;
      cambios.datos = resto;
    }
    if (!Object.keys(cambios).length) {
      res.iguales++;
      continue;
    }
    res.cambiadas++;
    if (!comprobar) await rest(`crm_fichas?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ ...cambios, actualizado_por: "panel" }) });
  }
  for (const n of filas.keys()) if (!vistas.has(n)) res.no_en_supabase.push(n);
  if (!comprobar) res.derivadas = await rest("rpc/crm_vias_derivadas", { method: "POST", body: "{}", prefer: "return=representation" });
  return res;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const hoy = argumento("--hoy") ?? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
  cargarEnv();
  const comercial = argumento("--comercial") ?? dirComercial();
  const lista = argumento("--lista") ?? join(comercial, `${hoy} Clasificación de Prospectos por vía.md`);
  if (process.argv.includes("--simular")) {
    const prospectos = leerCarpeta(join(comercial, "Prospectos"), "magia", hoy);
    const leads = leerCarpeta(join(comercial, "Vías", "Entrenatzaile", "Leads"), "entrenatzaile", hoy);
    const salida = argumento("--salida") ?? lista;
    if (existsSync(salida) && !process.argv.includes("--forzar")) {
      console.error(`Ya existe ${salida}: no la piso (puede tener correcciones de Alain). Usa --forzar o --salida.`);
      process.exit(1);
    }
    writeFileSync(salida, notaClasificacion(prospectos, leads, hoy), "utf8");
    const porVia = [...prospectos, ...leads].reduce((m, x) => ((m[x.via] = (m[x.via] ?? 0) + 1), m), {});
    console.log(`Simulación: ${prospectos.length} prospectos + ${leads.length} leads · ${Object.entries(porVia).map(([k, n]) => `${k} ${n}`).join(" · ")} · ${prospectos.filter((x) => x.duda).length} dudas\n→ ${salida}`);
  } else if (process.argv.includes("--aplicar")) {
    aplicar({ lista, comprobar: process.argv.includes("--comprobar") })
      .then((r) => {
        console.log(`${process.argv.includes("--comprobar") ? "(comprobar) cambiarían" : "Cambiadas"}: ${r.cambiadas} · ya estaban: ${r.iguales} · por vía: ${Object.entries(r.por_via).map(([k, n]) => `${k} ${n}`).join(" · ")}`);
        if (r.derivadas) console.log(`Tarjetas y correcciones con vía: ${JSON.stringify(r.derivadas)}`);
        if (r.sin_lista.length) console.log(`En Supabase sin línea en la lista (no se tocan): ${r.sin_lista.join(", ")}`);
        if (r.no_en_supabase.length) console.log(`En la lista sin ficha en Supabase: ${r.no_en_supabase.join(", ")}`);
      })
      .catch((e) => {
        console.error(e.message);
        process.exit(1);
      });
  } else {
    console.log("Uso: --simular | --aplicar [--comprobar]");
  }
}
