import type { SupabaseClient } from "@supabase/supabase-js";
import { contextoConDeshacer, tareaPrevia, type Carril } from "./bandeja-deshacer";

// «No quiere más mensajes» (Vías F1, 1-12-2026; diseño §1.4).
//
// Una persona o entidad que pide que no se le escriba no recibe nada de NINGUNA
// vía. El botón está en las tarjetas de Magia, Leads y Charlas, y hace lo mismo
// en las tres:
//   1. Marca la ficha:
//      · crm_fichas (magia y leads): condicion = no_contactar y sin próxima acción.
//      · charlas_centros (sin cambiar su esquema): 8 Perdido + bloqueado_por
//        «No contactar…». Ninguna cola de charlas ni de ayuntamientos coge un 8
//        ni una ficha bloqueada, así que basta con lo que ya existe.
//   2. Cierra TODAS sus tarjetas abiertas; cada cierre sale en «Últimos cambios»
//      con «Deshacer» (la tarjeta pulsada lleva la foto de la ficha: deshacerla
//      devuelve también la condición o el estado).
//   3. Apunta una línea en el Registro.
//   4. Lo mismo en las fichas enlazadas de la otra familia de tablas
//      (crm_fichas.ficha_charlas ⇄ charlas_centros.ficha_cliente) y en las fichas
//      de crm_fichas con el mismo email.
// El motor (lib/crm-motor.ts, lib/leads-motor.ts) no crea tareas para una ficha
// no_contactar. Si la persona vuelve a escribir, su correo sí sale en la bandeja.

export const BLOQUEO_NO_CONTACTAR = "No contactar: pidió no recibir más mensajes";
const hoy = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
const ABIERTAS = ["revisar", "pendiente", "aprobada", "error"];

const T = {
  crm: { tareas: "crm_tareas", fichas: "crm_fichas", fk: "ficha_id", interacciones: "crm_interacciones", inter_fk: "ficha_id" },
  charlas: { tareas: "charlas_tareas", fichas: "charlas_centros", fk: "centro_id", interacciones: "charlas_interacciones", inter_fk: "centro_id" },
} as const;

/** Nombre dentro de un enlace «[[Nombre]]» (o el texto tal cual). */
export const nombreEnlace = (s: string | null | undefined) => (/\[\[([^\]|]+)/.exec(s ?? "")?.[1] ?? s ?? "").trim() || null;

interface Resultado {
  carril: Carril;
  ficha_id: string;
  nombre: string;
  ya_estaba: boolean;
  cerradas: number;
}

async function marcarUna(sb: SupabaseClient, carril: Carril, fichaId: string, opciones: { tareaPulsada?: string | null; motivo: string; origen: string }): Promise<Resultado | null> {
  const t = T[carril];
  const campos = carril === "crm" ? "id, nombre, condicion, proxima_accion, fecha_proxima_accion" : "id, nombre, estado, bloqueado_por, proxima_accion, fecha_proxima_accion";
  const { data: ficha } = await sb.from(t.fichas).select(campos).eq("id", fichaId).maybeSingle();
  if (!ficha) return null;
  const f = ficha as unknown as Record<string, unknown>;
  const despues: Record<string, unknown> =
    carril === "crm"
      ? { condicion: "no_contactar", proxima_accion: "No contactar (pidió no recibir más mensajes)", fecha_proxima_accion: null }
      : { estado: "8 Perdido", bloqueado_por: BLOQUEO_NO_CONTACTAR, proxima_accion: "No contactar (pidió no recibir más mensajes)", fecha_proxima_accion: null };
  const antes = Object.fromEntries(Object.keys(despues).map((k) => [k, f[k] ?? null]));
  const ya = carril === "crm" ? f.condicion === "no_contactar" : f.bloqueado_por === BLOQUEO_NO_CONTACTAR;
  const res: Resultado = { carril, ficha_id: fichaId, nombre: String(f.nombre), ya_estaba: ya, cerradas: 0 };

  let lineaId: string | null = null;
  if (!ya) {
    const { error } = await sb.from(t.fichas).update({ ...despues, actualizado_por: "panel" }).eq("id", fichaId);
    if (error) throw new Error(`${f.nombre}: ${error.message}`);
    const { data: li } = await sb
      .from(t.interacciones)
      .insert({ [t.inter_fk]: fichaId, fecha: hoy(), canal: "Sistema", texto: `No contactar: ${opciones.motivo} (${opciones.origen}). Ninguna vía le vuelve a escribir.`, orden: 600, origen: "sistema" })
      .select("id")
      .single();
    lineaId = (li?.id as string | undefined) ?? null;
  }

  const { data: abiertas } = await sb.from(t.tareas).select("*").eq(t.fk, fichaId).in("estado", ABIERTAS);
  const lista = (abiertas ?? []) as Record<string, unknown>[];
  // La pulsada primero: lleva la foto de la ficha (deshacerla devuelve la condición).
  lista.sort((a, b) => (a.id === opciones.tareaPulsada ? -1 : b.id === opciones.tareaPulsada ? 1 : 0));
  let conFoto = !ya;
  for (const x of lista) {
    const resumen = `Cerrada: no quiere más mensajes (${String(x.tipo).replace(/_/g, " ")})`;
    const huella = conFoto ? { antes, despues, interacciones: lineaId ? [lineaId] : [] } : { antes: {}, despues: {}, interacciones: [] };
    conFoto = false;
    await sb
      .from(t.tareas)
      .update({
        estado: "descartada",
        motivo: "No contactar: pidió no recibir más mensajes",
        resuelto_en: new Date().toISOString(),
        resuelto_por: x.id === opciones.tareaPulsada ? "alain" : "sistema",
        contexto: contextoConDeshacer(x.contexto, { accion: x.id === opciones.tareaPulsada ? "descartar" : "cerrar", resumen, tarea_previa: tareaPrevia(x), ...huella }),
      })
      .eq("id", x.id as string);
    res.cerradas++;
  }
  return res;
}

/**
 * Marca «no contactar» la ficha de una tarjeta (o una ficha suelta) y sus
 * enlazadas. Devuelve lo que ha tocado, para enseñarlo en el panel.
 */
export async function marcarNoContactar(sb: SupabaseClient, carril: Carril, fichaId: string, opciones: { tareaPulsada?: string | null; motivo?: string } = {}): Promise<Resultado[]> {
  const motivo = opciones.motivo?.trim() || "pidió no recibir más mensajes";
  const hechas: Resultado[] = [];
  const principal = await marcarUna(sb, carril, fichaId, { tareaPulsada: opciones.tareaPulsada, motivo, origen: "botón «No quiere más mensajes»" });
  if (!principal) throw new Error("No encuentro la ficha.");
  hechas.push(principal);
  const origen = `marcado desde la ficha «${principal.nombre}»`;

  // Enlazadas: la otra familia de tablas y las fichas del CRM con el mismo email.
  const otrasCrm = new Set<string>();
  const otrosCentros = new Set<string>();
  if (carril === "crm") {
    const { data: f } = await sb.from("crm_fichas").select("ficha_charlas, email, responsable_email").eq("id", fichaId).maybeSingle();
    const enlace = nombreEnlace(f?.ficha_charlas as string | null);
    if (enlace) {
      const { data: c } = await sb.from("charlas_centros").select("id").eq("nombre", enlace).maybeSingle();
      if (c?.id) otrosCentros.add(c.id as string);
    }
    for (const e of [f?.email, f?.responsable_email].filter((x): x is string => typeof x === "string" && x.includes("@"))) {
      const { data: m } = await sb.from("crm_fichas").select("id").or(`email.ilike.${e},responsable_email.ilike.${e}`).neq("id", fichaId);
      for (const x of m ?? []) otrasCrm.add(x.id as string);
    }
  } else {
    const { data: c } = await sb.from("charlas_centros").select("nombre, ficha_cliente").eq("id", fichaId).maybeSingle();
    const enlace = nombreEnlace(c?.ficha_cliente as string | null);
    if (enlace) {
      const { data: m } = await sb.from("crm_fichas").select("id").eq("nombre", enlace);
      for (const x of m ?? []) otrasCrm.add(x.id as string);
    }
    if (c?.nombre) {
      const { data: m } = await sb.from("crm_fichas").select("id").ilike("ficha_charlas", `%[[${c.nombre}]]%`);
      for (const x of m ?? []) otrasCrm.add(x.id as string);
    }
  }
  for (const id of otrosCentros) {
    const r = await marcarUna(sb, "charlas", id, { motivo, origen });
    if (r) hechas.push(r);
  }
  for (const id of otrasCrm) {
    const r = await marcarUna(sb, "crm", id, { motivo, origen });
    if (r) hechas.push(r);
  }
  return hechas;
}

/** Texto corto para el panel. */
export function resumenNoContactar(r: Resultado[]): string {
  const [p, ...resto] = r;
  const cerradas = r.reduce((s, x) => s + x.cerradas, 0);
  return `${p.nombre}: no contactar${p.ya_estaba ? " (ya lo estaba)" : ""}. ${cerradas} tarjeta${cerradas === 1 ? "" : "s"} cerrada${cerradas === 1 ? "" : "s"}${resto.length ? ` · también: ${resto.map((x) => x.nombre).join(", ")}` : ""}.`;
}
