// Servidor de las clases de magia online en grupo para niños (Navidad 2026):
// inscripciones, cobro con Stripe Checkout (la misma pasarela que la masterclass),
// confirmación desde el webhook, plazas y devoluciones.
//
// Reglas y precio en lib/clases-magia-reglas.ts. Textos en lib/clases-magia-textos.ts.
// Tablas en sql/clases_magia.sql. Al confirmarse el pago manda UN correo de
// confirmación a quien paga (lib/clases-magia-correo.ts); nada más sale solo.
//
// SERVIDOR. No importar desde un componente de cliente.

import type Stripe from "stripe";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getStripe } from "@/lib/stripe";
import {
  PLAZAS_MAX,
  PLAZAS_MIN,
  PRECIO,
  CLAVE_GRUPO_CONFIRMADO,
  CORREO_CONFIRMACION,
  RECIBO_DE_STRIPE,
  cabe,
  desglose,
  estadoVenta,
  normalizarEmail,
  plazasOcupadas,
  quedaPorDevolver,
  vigente,
  type EstadoInscripcion,
  type EstadoVenta,
  type Idioma,
  type InscripcionRegla,
} from "@/lib/clases-magia-reglas";
import { infoPrevia, nombreLinea } from "@/lib/clases-magia-textos";
import { enviarCorreoConfirmacion } from "@/lib/clases-magia-correo";

let cliente: SupabaseClient | null = null;
export function db() {
  if (!cliente) cliente = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!);
  return cliente;
}

export interface Inscripcion extends InscripcionRegla {
  email: string;
  nombre_adulto: string | null;
  idioma: Idioma;
  nombre_nino: string;
  idioma_nino: "euskera" | "castellano";
  es_regalo: boolean;
  mensaje_regalo: string | null;
  email_familia: string | null;
  consentimiento_grabacion_en: string | null;
  correo_enviado_en: string | null;
  correo_error: string | null;
  precio_base_cent: number;
  iva_pct: number;
  iva_incluido: boolean;
  stripe_session_id: string | null;
  stripe_payment_intent: string | null;
  pagado_en: string | null;
  aviso: string | null;
}

const CAMPOS =
  "id, email, nombre_adulto, idioma, nombre_nino, idioma_nino, es_regalo, mensaje_regalo, email_familia, consentimiento_grabacion_en, correo_enviado_en, correo_error, importe_cent, precio_base_cent, iva_pct, iva_incluido, estado, devuelto_cent, prueba, stripe_session_id, stripe_payment_intent, pagado_en, aviso, created_at";

/** La hora de la venta. En local y en preview se puede simular con CLASES_MAGIA_AHORA=2026-12-12T10:00:00+01:00. */
export function ahora(): Date {
  const sim = process.env.CLASES_MAGIA_AHORA;
  if (sim && process.env.VERCEL_ENV !== "production") {
    const d = new Date(sim);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

// ---------------------------------------------------------------------------
// Ajustes (panel)
// ---------------------------------------------------------------------------

export const CLAVES_CONFIG = ["correos_prueba", "pdf_tarjeta_url", "pdf_carta_url"] as const;

export async function leerConfig(): Promise<Record<string, string>> {
  const { data } = await db().from("clases_magia_config").select("clave, valor");
  const r: Record<string, string> = {};
  for (const f of data ?? []) if (f.valor != null) r[f.clave] = f.valor;
  return r;
}

export async function guardarConfig(clave: string, valor: string | null) {
  const { error } = await db().from("clases_magia_config").upsert({ clave, valor, updated_at: new Date().toISOString() }, { onConflict: "clave" });
  if (error) throw new Error(error.message);
}

function esCorreoDePrueba(cfg: Record<string, string>, email: string | null): boolean {
  if (!email) return false;
  const e = normalizarEmail(email);
  return (cfg.correos_prueba ?? "")
    .split(/[,\s;]+/)
    .map((x) => normalizarEmail(x))
    .filter(Boolean)
    .includes(e);
}

// ---------------------------------------------------------------------------
// Lecturas
// ---------------------------------------------------------------------------

export async function todasLasInscripciones(): Promise<Inscripcion[]> {
  const { data, error } = await db().from("clases_magia_inscripciones").select(CAMPOS).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Inscripcion[];
}

export async function inscripcion(id: string): Promise<Inscripcion | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db().from("clases_magia_inscripciones").select(CAMPOS).eq("id", id).maybeSingle();
  return (data as Inscripcion | null) ?? null;
}

/**
 * Lo que necesita la página pública: estado de la venta y plazas libres.
 * Si las tablas aún no existen (SQL sin ejecutar), devuelve estado "antes" sin romper la página.
 */
export async function situacionPublica(prueba = false): Promise<{ estado: EstadoVenta; libres: number }> {
  try {
    const [todas, cfg] = await Promise.all([todasLasInscripciones(), leerConfig()]);
    const t = ahora();
    return { estado: estadoVenta(t, todas, { prueba, confirmado: !!cfg[CLAVE_GRUPO_CONFIRMADO] }), libres: Math.max(0, PLAZAS_MAX - plazasOcupadas(todas, t)) };
  } catch (e) {
    console.error("clases magia: no se pueden leer las inscripciones (¿sql/clases_magia.sql sin ejecutar?):", (e as Error).message);
    return { estado: "antes", libres: PLAZAS_MAX };
  }
}

// ---------------------------------------------------------------------------
// Inscribirse y pagar
// ---------------------------------------------------------------------------

export interface DatosInscripcion {
  email: string;
  nombreAdulto: string | null;
  nombreNino: string;
  idiomaNino: "euskera" | "castellano";
  esRegalo: boolean;
  mensajeRegalo: string | null;
  emailFamilia: string | null;
  idioma: Idioma;
  retorno: { base: string };
}

export type ResultadoCheckout = { url: string } | { error: "no_abierta" | "pendiente_aprobar" | "en_recuento" | "completa" | "cerrada" | "interno" | "stripe" };

export async function crearCheckout(a: DatosInscripcion): Promise<ResultadoCheckout> {
  const cfg = await leerConfig();
  const prueba = esCorreoDePrueba(cfg, a.email);
  const t = ahora();
  const previas = await todasLasInscripciones();
  const estado = estadoVenta(t, previas, { prueba, confirmado: !!cfg[CLAVE_GRUPO_CONFIRMADO] });
  if (estado !== "abierta") return { error: estado === "antes" ? "no_abierta" : estado };

  const d = desglose(PRECIO);
  const lineas = infoPrevia(a.idioma);
  const { data: fila, error } = await db()
    .from("clases_magia_inscripciones")
    .insert({
      email: a.email,
      nombre_adulto: a.nombreAdulto,
      idioma: a.idioma,
      nombre_nino: a.nombreNino,
      idioma_nino: a.idiomaNino,
      es_regalo: a.esRegalo,
      mensaje_regalo: a.esRegalo ? a.mensajeRegalo : null,
      email_familia: a.esRegalo ? a.emailFamilia : null,
      consentimiento_grabacion_en: new Date().toISOString(),
      importe_cent: d.totalCent,
      precio_base_cent: PRECIO.baseCent,
      iva_pct: PRECIO.iva,
      iva_incluido: PRECIO.ivaIncluido,
      prueba,
      info_previa: lineas.join("\n"),
    })
    .select("id, created_at")
    .single();
  if (error || !fila) {
    console.error("clases magia: no se ha podido guardar la inscripción:", error?.message);
    return { error: "interno" };
  }

  // La última plaza: dos familias a la vez. Se mira DESPUÉS de insertar y entra
  // quien llegó antes (created_at, luego id); la otra se queda sin plaza.
  if (!prueba) {
    const ahoraTodas = await todasLasInscripciones();
    if (!cabe(fila.id, ahoraTodas, t, PLAZAS_MAX)) {
      await db().from("clases_magia_inscripciones").update({ estado: "expirado" }).eq("id", fila.id);
      return { error: "completa" };
    }
  }

  const pagina = a.idioma === "eu" ? "/clases-magia" : "/es/clases-magia";
  try {
    const sesion = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: d.totalCent,
            product_data: { name: nombreLinea(a.idioma), description: `${a.nombreNino} · ${a.idioma === "eu" ? "BEZ barne" : "IVA incluido"}` },
          },
        },
      ],
      customer_email: a.email,
      metadata: { tipo: "clases_magia", inscripcion_id: fila.id, idioma: a.idioma },
      payment_intent_data: {
        // Sin receipt_email no sale el justificante de Stripe (ningún correo automático).
        ...(RECIBO_DE_STRIPE ? { receipt_email: a.email } : {}),
        description: nombreLinea(a.idioma),
        metadata: { tipo: "clases_magia", inscripcion_id: fila.id },
      },
      // 35 minutos: el mínimo de Stripe es 30. Coincide con RETENCION_MIN (40) de las reglas.
      expires_at: Math.floor(Date.now() / 1000) + 35 * 60,
      success_url: `${a.retorno.base}${pagina}/${a.idioma === "eu" ? "eskerrak" : "gracias"}?r=${fila.id}`,
      cancel_url: `${a.retorno.base}${pagina}`,
      locale: "es",
      custom_text: { submit: { message: lineas.slice(0, 3).join(" ") } },
      // La cuenta de Stripe es la de Entrenatzaile (naranja, su logo). Aquí se sobrescribe solo
      // para esta sesión: la compra de las clases es de Niala, con su negro y su cian.
      branding_settings: {
        display_name: "Niala · Alain Zulaika",
        background_color: "#0B0B0C",
        button_color: "#2ED3E6",
        border_style: "rounded",
        font_family: "lora",
        icon: { type: "url", url: `${a.retorno.base}/clases-magia/alain-avatar.jpg` },
      },
    });
    await db().from("clases_magia_inscripciones").update({ stripe_session_id: sesion.id }).eq("id", fila.id);
    if (!sesion.url) return { error: "interno" };
    return { url: sesion.url };
  } catch (err) {
    console.error("clases magia: error creando la sesión de Stripe:", err);
    await db().from("clases_magia_inscripciones").update({ estado: "expirado" }).eq("id", fila.id);
    return { error: "stripe" };
  }
}

// ---------------------------------------------------------------------------
// Webhook (un correo de confirmación)
// ---------------------------------------------------------------------------

export const esDeClasesMagia = (s: Stripe.Checkout.Session) => s.metadata?.tipo === "clases_magia";

/** checkout.session.completed de una inscripción. Guarda el pago y manda el correo de confirmación a quien paga. */
export async function confirmarInscripcion(sesion: Stripe.Checkout.Session) {
  const id = sesion.metadata?.inscripcion_id;
  if (!id) {
    console.error("clases magia webhook: sesión sin inscripcion_id:", sesion.id);
    return;
  }
  if (sesion.payment_status !== "paid") {
    console.error("clases magia webhook: sesión completada sin pago:", sesion.id, sesion.payment_status);
    return;
  }
  const paymentIntent = typeof sesion.payment_intent === "string" ? sesion.payment_intent : (sesion.payment_intent?.id ?? null);

  // Segundo candado (el primero es stripe_eventos): solo pasa a pagado una vez.
  const { data: c } = await db()
    .from("clases_magia_inscripciones")
    .update({ estado: "pagado", stripe_payment_intent: paymentIntent, pagado_en: new Date().toISOString() })
    .eq("id", id)
    .in("estado", ["pendiente", "expirado"])
    .select(CAMPOS)
    .maybeSingle();
  if (!c) return;
  const ins = c as Inscripcion;

  // Si por lo que sea hay ya más de 8 pagadas (pago tardío tras una plaza liberada),
  // se deja un aviso en la fila para que Alain decida: devolver o abrir un 2.º grupo.
  if (!ins.prueba) {
    const todas = await todasLasInscripciones();
    const pagadas = todas.filter((x) => !x.prueba && vigente(x));
    if (pagadas.length > PLAZAS_MAX) {
      await db()
        .from("clases_magia_inscripciones")
        .update({ aviso: `Hay ${pagadas.length} pagadas y el máximo es ${PLAZAS_MAX}: devolver a esta familia o abrir un segundo grupo.` })
        .eq("id", ins.id);
    }
  }

  if (CORREO_CONFIRMACION) await enviarConfirmacion(ins);
}

/**
 * Confirma el grupo (hay 4 o más pagadas): guarda la fecha y manda a todas las familias el correo
 * ya con los PDF del regalo. Lo pulsa Alain desde el panel; no se ejecuta solo.
 */
export async function confirmarGrupo(): Promise<{ enviados: number; errores: string[] }> {
  const cfg = await leerConfig();
  if (cfg[CLAVE_GRUPO_CONFIRMADO]) throw new Error("El grupo ya estaba confirmado.");
  const todas = await todasLasInscripciones();
  const reales = todas.filter((c) => !c.prueba && vigente(c));
  if (reales.length < PLAZAS_MIN) throw new Error(`Solo hay ${reales.length} pagadas: hacen falta ${PLAZAS_MIN}.`);
  await guardarConfig(CLAVE_GRUPO_CONFIRMADO, new Date().toISOString());
  let enviados = 0;
  const errores: string[] = [];
  for (const c of reales) {
    const r = await enviarConfirmacion(c);
    if (r.ok) enviados += 1;
    else errores.push(`${c.nombre_nino} (${c.email}): ${r.error}`);
  }
  return { enviados, errores };
}

/** Manda (o reenvía) el correo de confirmación y deja apuntado si salió. No lanza nunca. */
export async function enviarConfirmacion(ins: Inscripcion): Promise<{ ok: boolean; error?: string }> {
  try {
    await enviarCorreoConfirmacion(ins, await leerConfig());
    await db().from("clases_magia_inscripciones").update({ correo_enviado_en: new Date().toISOString(), correo_error: null }).eq("id", ins.id);
    return { ok: true };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    console.error("clases magia: no se ha podido mandar el correo de confirmación:", msg);
    await db().from("clases_magia_inscripciones").update({ correo_error: msg }).eq("id", ins.id);
    return { ok: false, error: msg };
  }
}

export async function marcarExpirada(sesion: Stripe.Checkout.Session) {
  const id = sesion.metadata?.inscripcion_id;
  if (!id) return;
  await db().from("clases_magia_inscripciones").update({ estado: "expirado" }).eq("id", id).eq("estado", "pendiente");
}

// ---------------------------------------------------------------------------
// Devoluciones (desde el panel)
// ---------------------------------------------------------------------------

export type MotivoDevolucion = "minimo_no" | "desistimiento" | "manual";

/**
 * Devuelve (por Stripe) o, con `soloMarcar`, apunta como devuelto lo que ya se
 * devolvió a mano desde el panel de Stripe. Queda registrado con fecha y motivo.
 */
export async function devolver(id: string, importeCent: number, motivo: MotivoDevolucion, nota: string | null, soloMarcar: boolean) {
  const c = await inscripcion(id);
  if (!c) throw new Error("No existe esa inscripción.");
  const queda = quedaPorDevolver(c);
  const importe = Math.min(Math.round(importeCent), queda);
  if (importe <= 0) throw new Error("No queda nada por devolver en esa inscripción.");

  let refundId: string | null = null;
  if (!soloMarcar) {
    if (!c.stripe_payment_intent) throw new Error("Esa inscripción no tiene pago en Stripe.");
    const refund = await getStripe().refunds.create(
      { payment_intent: c.stripe_payment_intent, amount: importe, metadata: { tipo: "clases_magia", inscripcion_id: c.id, motivo } },
      // Un doble clic no devuelve dos veces.
      { idempotencyKey: `clases-magia-${c.id}-${c.devuelto_cent}-${importe}` }
    );
    refundId = refund.id;
  }
  const nuevo = c.devuelto_cent + importe;
  const estado: EstadoInscripcion = nuevo >= c.importe_cent ? "devuelto" : "devuelto_parcial";
  await db().from("clases_magia_inscripciones").update({ devuelto_cent: nuevo, estado }).eq("id", c.id).eq("devuelto_cent", c.devuelto_cent);
  await db().from("clases_magia_devoluciones").insert({ inscripcion_id: c.id, importe_cent: importe, motivo, nota, stripe_refund_id: refundId });
  return { devuelto_cent: importe, refund: refundId };
}

/** Lo que falta por devolver si no se llega al mínimo: todas las cobradas y no devueltas (sin pruebas). */
export function pendientesPorMinimo(todas: Inscripcion[]): { inscripcion: Inscripcion; importe: number }[] {
  return todas.filter((c) => !c.prueba && vigente(c)).map((c) => ({ inscripcion: c, importe: quedaPorDevolver(c) }));
}
