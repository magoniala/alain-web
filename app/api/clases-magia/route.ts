import { NextResponse } from "next/server";
import { crearCheckout } from "@/lib/clases-magia";
import { normalizarEmail, type Idioma } from "@/lib/clases-magia-reglas";

// API pública de las clases de magia online en grupo (páginas /clases-magia y /es/clases-magia).
//
//   pagar → valida los datos, guarda la inscripción, comprueba plaza y crea la
//           sesión de Stripe Checkout (devuelve su URL)
//
// Qué se vende, a qué precio y si quedan plazas lo decide SIEMPRE el servidor
// (lib/clases-magia-reglas.ts): el navegador solo manda los datos de la familia.

const BASES_PERMITIDAS = /^https:\/\/(www\.)?alainzulaika\.com$/;
const BASE_POR_DEFECTO = "https://www.alainzulaika.com";

function baseDeRetorno(req: Request): string {
  const origen = req.headers.get("origin") ?? "";
  if (/^http:\/\/localhost:\d+$/.test(origen) || BASES_PERMITIDAS.test(origen)) return origen;
  return BASE_POR_DEFECTO;
}

function emailValido(e: unknown): string | null {
  if (typeof e !== "string") return null;
  const v = normalizarEmail(e);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200 ? v : null;
}

const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "peticion" }, { status: 400 });
  }
  if (b.accion !== "pagar") return NextResponse.json({ error: "accion" }, { status: 400 });

  const idioma: Idioma = b.idioma === "eu" ? "eu" : "es";
  const email = emailValido(b.email);
  if (!email) return NextResponse.json({ error: "email" }, { status: 400 });
  const nombreNino = texto(b.nombreNino, 80);
  if (!nombreNino) return NextResponse.json({ error: "nombre_nino" }, { status: 400 });
  const nombreAdulto = texto(b.nombreAdulto, 120);
  if (!nombreAdulto) return NextResponse.json({ error: "nombre_adulto" }, { status: 400 });
  if (b.mayor8 !== true) return NextResponse.json({ error: "edad" }, { status: 400 });
  if (b.idiomaNino !== "euskera" && b.idiomaNino !== "castellano") return NextResponse.json({ error: "idioma_nino" }, { status: 400 });
  if (b.consentGrabacion !== true) return NextResponse.json({ error: "consentimiento" }, { status: 400 });
  const esRegalo = b.esRegalo === true;
  const emailFamiliaTxt = esRegalo ? texto(b.emailFamilia, 200) : null;
  const emailFamilia = emailFamiliaTxt ? emailValido(emailFamiliaTxt) : null;
  if (emailFamiliaTxt && !emailFamilia) return NextResponse.json({ error: "email_familia" }, { status: 400 });

  try {
    const r = await crearCheckout({
      email,
      nombreAdulto,
      nombreNino,
      idiomaNino: b.idiomaNino,
      esRegalo,
      mensajeRegalo: esRegalo ? texto(b.mensajeRegalo, 400) : null,
      emailFamilia,
      idioma,
      retorno: { base: baseDeRetorno(req) },
    });
    if ("url" in r) return NextResponse.json({ url: r.url });
    return NextResponse.json(r, { status: r.error === "interno" || r.error === "stripe" ? 500 : 409 });
  } catch (err) {
    console.error("clases magia API:", err);
    return NextResponse.json({ error: "interno" }, { status: 500 });
  }
}
