// Alta desde la tarjeta de magia para adultos (QR → /tarjeta).
//
// La lógica vive aquí, sin Next ni Supabase, para poder probarla con
// `npm test` (scripts/tarjeta/test-reglas.mts). La ruta
// app/api/tarjeta/route.ts solo le pasa el cuerpo, `altaEmbudo` y el regalo.
//
// Origen fijo «tarjeta-adultos»: si no está en la tabla embudo_origenes, el
// alta va SOLO a la newsletter diaria (ver lib/embudos.ts), que es lo que se
// quiere. Misma validación que /api/magia-tailerrak/alta: email normalizado
// y de 200 caracteres como mucho, y casilla de consentimiento obligatoria.

export const ORIGEN_TARJETA = "tarjeta-adultos";

export type IdiomaTarjeta = "es" | "eu";

export const TEXTOS_ERROR: Record<IdiomaTarjeta, { email: string; casilla: string; fallo: string }> = {
  es: {
    email: "Escribe un correo válido.",
    casilla: "Marca la casilla para continuar.",
    fallo: "Algo ha ido mal. Prueba otra vez.",
  },
  eu: {
    email: "Sartu posta elektroniko baliodun bat.",
    casilla: "Markatu laukia jarraitzeko.",
    fallo: "Zerbait gaizki joan da. Saiatu berriro.",
  },
};

export function idiomaDe(v: unknown): IdiomaTarjeta {
  return v === "eu" ? "eu" : "es";
}

export function emailLimpio(e: unknown): string | null {
  if (typeof e !== "string") return null;
  const v = e.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200 ? v : null;
}

export interface AltaTarjetaDeps {
  alta: (input: { origen: string; email: string; idioma: IdiomaTarjeta }) => Promise<{ error?: string }>;
  // URL del regalo por idioma; "" si aún no hay.
  regalo: Record<IdiomaTarjeta, string>;
}

export interface RespuestaTarjeta {
  status: number;
  body: { ok: true; regalo: string | null } | { error: string };
}

/** Valida el cuerpo, da el alta y devuelve el regalo. Quien ya estaba apuntado también lo ve. */
export async function gestionarAlta(body: unknown, deps: AltaTarjetaDeps): Promise<RespuestaTarjeta> {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const idioma = idiomaDe(b.idioma);
  const t = TEXTOS_ERROR[idioma];

  const email = emailLimpio(b.email);
  if (!email) return { status: 400, body: { error: t.email } };
  if (b.baimena !== true) return { status: 400, body: { error: t.casilla } };

  let r: { error?: string };
  try {
    r = await deps.alta({ origen: ORIGEN_TARJETA, email, idioma });
  } catch (err) {
    console.error("tarjeta: error en el alta:", err);
    return { status: 500, body: { error: t.fallo } };
  }
  if (r.error) return { status: 500, body: { error: t.fallo } };

  return { status: 200, body: { ok: true, regalo: deps.regalo[idioma] || null } };
}
