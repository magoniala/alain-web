// Alta de la tarjeta de magia para adultos (QR → /tarjeta). Pública.
// Lógica y validación en lib/tarjeta.ts; el regalo en lib/tarjeta-regalo.ts
// (solo servidor: el enlace llega a la página únicamente en esta respuesta).
import { NextResponse } from "next/server";
import { altaEmbudo } from "@/lib/embudos";
import { gestionarAlta } from "@/lib/tarjeta";
import { REGALO_URL } from "@/lib/tarjeta-regalo";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const r = await gestionarAlta(body, { alta: altaEmbudo, regalo: REGALO_URL });
  return NextResponse.json(r.body, { status: r.status });
}
