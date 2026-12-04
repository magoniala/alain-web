// Reglas y CONFIGURACIÓN de las clases de magia online en grupo para niños
// (oferta de Navidad 2026, clases en enero-febrero 2027).
//
// Sin dependencias a propósito: lo importan la página, el API, el webhook, el
// panel y las pruebas (scripts/clases-magia/test-reglas.mts).
//
// ============================================================================
//  EL ÚNICO SITIO PARA CAMBIAR EL PRECIO Y EL IVA: el objeto PRECIO de abajo.
// ============================================================================
//   Decidido (Alain, 4-dic): el precio se vende a particulares, así que se
//   publica SIEMPRE con el IVA incluido: 40 € en total por niño por las 4 sesiones.
//     · 40 € con el IVA dentro  →  { baseCent: 4000, iva: 21, ivaIncluido: true }   = 40 €  (hoy)
//     · 40 € + 10 % de IVA      →  { baseCent: 4000, iva: 10, ivaIncluido: false }  = 44 €
//   Con ivaIncluido: true el precio no cambia pase lo que pase con el IVA: `iva`
//   solo sirve para desglosar cuánto de esos 40 € es IVA (se guarda en cada
//   compra). Si la gestoría (Eneritz) dice que es otro tipo, se cambia `iva` y
//   las compras nuevas ya salen con el desglose bueno; las hechas guardan el suyo.
//   Todo lo que enseña la web, lo que cobra Stripe y lo que apunta el panel sale
//   de aquí.
//
//   VENTA_APROBADA: seguro para cerrar la venta de golpe si hiciera falta (false =
//   solo pagan los correos de prueba del panel). La fecha en que abre la venta es
//   VENTAS_ABREN.

export type Idioma = "es" | "eu";

export interface PrecioConfig {
  baseCent: number; // los "40 €" de la decisión
  iva: number; // 10 o 21 (tipo por confirmar con la gestoría)
  ivaIncluido: boolean; // false: 40 € + IVA · true: 40 € con el IVA dentro
}

export const PRECIO: PrecioConfig = { baseCent: 4000, iva: 21, ivaIncluido: true };

export const VENTA_APROBADA = true;

/** Los textos de lo que se vende: ver lib/clases-magia-textos.ts. Aquí, los números. */
export const PLAZAS_MAX = 8; // máximo de niños por grupo
export const PLAZAS_MIN = 4; // mínimo para que haya clase; si no se llega, se devuelve todo

/**
 * CÓMO FUNCIONA LA VENTA (decidido por Alain el 4-dic, para que nadie reciba un regalo que luego se cancele):
 *  1. PREVENTA: del sáb 12-dic (00:00) al dom 20-dic (23:59). Se paga y se reserva plaza, pero NO se
 *     entrega ningún PDF de regalo. Las compras de prueba de Alain se saltan esto.
 *  2. RECUENTO: el lun 21-dic. Si hay 4 o más pagadas, Alain pulsa «Confirmar grupo» en el panel (se puede
 *     hacer antes si ya se llegó a 4): ese botón manda los PDF a todos los regalos y guarda
 *     `grupo_confirmado_en` en los ajustes. Si no se llega, se devuelve todo (botón «Devolver todo») y no hay clases.
 *  3. Con el grupo confirmado la venta sigue abierta hasta el lun 4-ene (23:59), o hasta que se llenen las 8
 *     plazas, y los nuevos compradores reciben los PDF al pagar (ya no hay riesgo de cancelar).
 *  Sin grupo confirmado, pasado el dom 20-dic la venta se queda en «en_recuento» y nadie puede pagar.
 */
export const VENTAS_ABREN = new Date("2026-12-12T00:00:00+01:00");
export const FASE_PREVENTA_CIERRA = new Date("2026-12-20T23:59:59+01:00");
export const VENTAS_CIERRAN: Date | null = new Date("2027-01-04T23:59:59+01:00");

/** Día en que se cuenta si hay 4 inscritos (lun 21-dic-2026). Si no los hay, se devuelve todo. */
export const RECUENTO_MINIMO = "2026-12-21";

/** Clave (en clases_magia_config) que guarda cuándo se confirmó el grupo. */
export const CLAVE_GRUPO_CONFIRMADO = "grupo_confirmado_en";

/** ¿Se manda un correo de confirmación propio al pagar (resumen, fechas y PDFs del regalo)? */
export const CORREO_CONFIRMACION = true;

/** Miércoles 18:00 (Madrid), ~45 min. Primera clase: 13-ene-2027. */
export const SESIONES = ["2027-01-13", "2027-01-20", "2027-01-27", "2027-02-03"] as const;
export const HORA_SESION = "18:00";

/** Una plaza en un pago empezado se guarda este rato (la sesión de Stripe caduca a los 35 min). */
export const RETENCION_MIN = 40;

/** ¿Stripe manda su justificante de pago por correo? false = no sale ningún correo automático. */
export const RECIBO_DE_STRIPE = false;

// ---------------------------------------------------------------------------
// Precio
// ---------------------------------------------------------------------------

export interface Desglose {
  totalCent: number; // lo que ve y paga la familia (IVA incluido)
  baseCent: number; // sin IVA
  ivaCent: number;
  ivaPct: number;
  ivaIncluido: boolean; // true: el precio de referencia ya llevaba el IVA
}

export function desglose(p: PrecioConfig = PRECIO): Desglose {
  if (p.ivaIncluido) {
    const base = Math.round(p.baseCent / (1 + p.iva / 100));
    return { totalCent: p.baseCent, baseCent: base, ivaCent: p.baseCent - base, ivaPct: p.iva, ivaIncluido: true };
  }
  const iva = Math.round((p.baseCent * p.iva) / 100);
  return { totalCent: p.baseCent + iva, baseCent: p.baseCent, ivaCent: iva, ivaPct: p.iva, ivaIncluido: false };
}

/** "44 €", "48,40 €", "40 €". */
export function euros(cent: number): string {
  const e = cent / 100;
  return Number.isInteger(e) ? `${e} €` : `${e.toFixed(2).replace(".", ",")} €`;
}

// ---------------------------------------------------------------------------
// Inscripciones, plazas y estado de la venta
// ---------------------------------------------------------------------------

export type EstadoInscripcion = "pendiente" | "pagado" | "devuelto" | "devuelto_parcial" | "expirado";

export interface InscripcionRegla {
  id: string;
  estado: EstadoInscripcion;
  importe_cent: number;
  devuelto_cent: number;
  prueba?: boolean | null;
  created_at: string;
}

/** Cobrada y no devuelta del todo. */
export function vigente(c: Pick<InscripcionRegla, "estado" | "importe_cent" | "devuelto_cent">): boolean {
  return (c.estado === "pagado" || c.estado === "devuelto_parcial") && c.devuelto_cent < c.importe_cent;
}

/** Un pago empezado hace menos de RETENCION_MIN minutos guarda su plaza. */
export function reservaViva(c: Pick<InscripcionRegla, "estado" | "created_at">, ahora: Date): boolean {
  return c.estado === "pendiente" && ahora.getTime() - new Date(c.created_at).getTime() < RETENCION_MIN * 60_000;
}

/** Las que ocupan plaza, en el orden en que entraron. Las compras de prueba no ocupan. */
export function queOcupan(todas: InscripcionRegla[], ahora: Date): InscripcionRegla[] {
  return todas
    .filter((c) => !c.prueba && (vigente(c) || reservaViva(c, ahora)))
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1));
}

export function plazasOcupadas(todas: InscripcionRegla[], ahora: Date): number {
  return queOcupan(todas, ahora).length;
}

/** ¿Esta inscripción cabe? Se mira DESPUÉS de insertarla: entra quien llegó antes. */
export function cabe(id: string, todas: InscripcionRegla[], ahora: Date, max = PLAZAS_MAX): boolean {
  const i = queOcupan(todas, ahora).findIndex((c) => c.id === id);
  return i >= 0 && i < max;
}

/** Niños con pago confirmado (cuentan para el mínimo de 4). Sin pruebas ni devueltas. */
export function pagadas(todas: InscripcionRegla[]): number {
  return todas.filter((c) => !c.prueba && vigente(c)).length;
}

export interface Cuenta {
  pagadas: number;
  min: number;
  max: number;
  llega: boolean; // hay 4 o más: hay clase
  libres: number; // plazas libres contando los pagos empezados
}

export function cuenta(todas: InscripcionRegla[], ahora: Date): Cuenta {
  const p = pagadas(todas);
  return { pagadas: p, min: PLAZAS_MIN, max: PLAZAS_MAX, llega: p >= PLAZAS_MIN, libres: Math.max(0, PLAZAS_MAX - plazasOcupadas(todas, ahora)) };
}

export type EstadoVenta = "antes" | "pendiente_aprobar" | "abierta" | "en_recuento" | "completa" | "cerrada";

/**
 * Qué se puede hacer hoy. `prueba` = correo de prueba de Alain: salta "antes" y
 * "pendiente_aprobar" (puede pagar de verdad para probar), pero nunca "completa".
 */
export function estadoVenta(
  ahora: Date,
  todas: InscripcionRegla[],
  opts: { prueba?: boolean; aprobada?: boolean; confirmado?: boolean; abren?: Date; cierran?: Date | null; max?: number } = {}
): EstadoVenta {
  const { prueba = false, aprobada = VENTA_APROBADA, confirmado = false, abren = VENTAS_ABREN, cierran = VENTAS_CIERRAN, max = PLAZAS_MAX } = opts;
  if (cierran && ahora.getTime() >= cierran.getTime()) return "cerrada";
  if (!prueba && plazasOcupadas(todas, ahora) >= max) return "completa";
  if (prueba) return "abierta";
  if (ahora.getTime() < abren.getTime()) return "antes";
  if (!aprobada) return "pendiente_aprobar";
  // Pasada la preventa, solo se sigue vendiendo si el grupo ya está confirmado.
  if (!confirmado && ahora.getTime() > FASE_PREVENTA_CIERRA.getTime()) return "en_recuento";
  return "abierta";
}

/** Fecha de una sesión (yyyy-mm-dd) como Date a la hora de la clase en Madrid (enero-febrero = UTC+1). */
export function inicioSesion(dia: string): Date {
  return new Date(`${dia}T${HORA_SESION}:00+01:00`);
}

export function normalizarEmail(e: string): string {
  return e.trim().toLowerCase();
}

/** Lo que vale cada importe devuelto: lo que queda por devolver de una inscripción. */
export function quedaPorDevolver(c: Pick<InscripcionRegla, "importe_cent" | "devuelto_cent">): number {
  return Math.max(0, c.importe_cent - c.devuelto_cent);
}
