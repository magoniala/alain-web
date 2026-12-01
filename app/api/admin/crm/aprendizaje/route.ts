import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/admin-auth";
import { aprenderMagia, aprobarPropuestaMagia, descartarPropuestaMagia, guardarReglasMagia, panelAprendizajeMagia, proponerRepartoMagia } from "@/lib/crm-aprendizaje";

// Aprendizaje del carril MAGIA (la lógica está en lib/crm-aprendizaje.ts).
//
// GET  → propuestas, reglas vigentes, rachas por tipo, resultado de la última pasada
// POST { accion }
//   aprobar { id, texto?, via? } · descartar { id } · aprender { dias? } · guardar_reglas { texto, via? }
//   reparto → propone a qué vía va cada regla común actual (Vías F1); Alain las valida una a una

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!requireAdminAuth(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  return NextResponse.json(await panelAprendizajeMagia());
}

export async function POST(req: Request) {
  if (!requireAdminAuth(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    switch (body.accion) {
      case "aprobar":
        await aprobarPropuestaMagia(String(body.id), typeof body.texto === "string" ? body.texto : undefined, body.via === undefined ? undefined : typeof body.via === "string" && body.via ? body.via : null);
        return NextResponse.json({ ok: true });
      case "descartar":
        await descartarPropuestaMagia(String(body.id));
        return NextResponse.json({ ok: true });
      case "aprender":
        return NextResponse.json(await aprenderMagia({ dias: Number(body.dias ?? 14), forzar: true }));
      case "reparto":
        return NextResponse.json(await proponerRepartoMagia());
      case "guardar_reglas":
        await guardarReglasMagia(String(body.texto ?? ""), typeof body.via === "string" && body.via ? body.via : null);
        return NextResponse.json({ ok: true });
      default:
        return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
