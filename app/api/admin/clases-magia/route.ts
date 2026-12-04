import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/admin-auth";
import {
  CLAVES_CONFIG,
  ahora,
  confirmarGrupo,
  db,
  devolver,
  enviarConfirmacion,
  guardarConfig,
  leerConfig,
  pendientesPorMinimo,
  todasLasInscripciones,
  type MotivoDevolucion,
} from "@/lib/clases-magia";
import {
  CLAVE_GRUPO_CONFIRMADO,
  FASE_PREVENTA_CIERRA,
  HORA_SESION,
  RECUENTO_MINIMO,
  PLAZAS_MAX,
  PLAZAS_MIN,
  PRECIO,
  SESIONES,
  VENTAS_ABREN,
  VENTAS_CIERRAN,
  VENTA_APROBADA,
  cuenta,
  desglose,
  estadoVenta,
} from "@/lib/clases-magia-reglas";

// Panel → Clases de magia: inscripciones, n de 4 y plazas n de 8, devoluciones
// (por Stripe o marcadas a mano) y ajustes (correos de prueba y PDFs del regalo).
// Solo envían correos «reenviar_correo» y «confirmar_grupo» (confirmación a quien pagó), y solo si los pulsas tú.

const MOTIVOS: MotivoDevolucion[] = ["minimo_no", "desistimiento", "manual"];

export async function GET(req: Request) {
  if (!requireAdminAuth(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const [todas, cfg, devs] = await Promise.all([
      todasLasInscripciones(),
      leerConfig(),
      db().from("clases_magia_devoluciones").select("*").order("created_at", { ascending: false }),
    ]);
    const t = ahora();
    return NextResponse.json({
      estado: estadoVenta(t, todas, { confirmado: !!cfg[CLAVE_GRUPO_CONFIRMADO] }),
      grupoConfirmadoEn: cfg[CLAVE_GRUPO_CONFIRMADO] ?? null,
      cuenta: cuenta(todas, t),
      oferta: {
        precio: desglose(PRECIO),
        precioConfig: PRECIO,
        aprobada: VENTA_APROBADA,
        abren: VENTAS_ABREN,
        cierran: VENTAS_CIERRAN,
        fasePreventaCierra: FASE_PREVENTA_CIERRA,
        recuento: RECUENTO_MINIMO,
        sesiones: SESIONES,
        hora: HORA_SESION,
        min: PLAZAS_MIN,
        max: PLAZAS_MAX,
      },
      inscripciones: todas.filter((c) => c.estado !== "pendiente" && c.estado !== "expirado"),
      intentos: todas.filter((c) => c.estado === "pendiente" || c.estado === "expirado").length,
      pendientesMinimo: pendientesPorMinimo(todas).map((p) => ({ id: p.inscripcion.id, nombre_nino: p.inscripcion.nombre_nino, email: p.inscripcion.email, importe: p.importe })),
      devoluciones: devs.data ?? [],
      config: Object.fromEntries(CLAVES_CONFIG.map((k) => [k, cfg[k] ?? ""])),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!requireAdminAuth(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  try {
    switch (b.accion) {
      case "devolver": {
        const motivo = MOTIVOS.includes(b.motivo) ? (b.motivo as MotivoDevolucion) : "manual";
        const r = await devolver(String(b.inscripcion_id), Number(b.importe_cent), motivo, b.nota ?? null, b.solo_marcar === true);
        return NextResponse.json({ ok: true, ...r });
      }
      case "devolver_minimo": {
        // No se llegó a 4: se devuelve todo a todas las familias (cada una, un reembolso de Stripe).
        const hechas: string[] = [];
        const errores: string[] = [];
        for (const p of pendientesPorMinimo(await todasLasInscripciones())) {
          try {
            await devolver(p.inscripcion.id, p.importe, "minimo_no", "no se llegó al mínimo de 4", b.solo_marcar === true);
            hechas.push(`${p.inscripcion.email} · ${p.inscripcion.nombre_nino}`);
          } catch (e) {
            errores.push(`${p.inscripcion.email}: ${(e as Error).message}`);
          }
        }
        return NextResponse.json({ ok: true, hechas, errores });
      }
      case "confirmar_grupo": {
        // Hay 4 o más pagadas: se guarda la confirmación y se manda a cada familia el correo con los PDF.
        const r = await confirmarGrupo();
        return NextResponse.json({ ok: true, ...r });
      }
      case "reenviar_correo": {
        const todas = await todasLasInscripciones();
        const c = todas.find((x) => x.id === String(b.inscripcion_id));
        if (!c || (c.estado !== "pagado" && c.estado !== "devuelto_parcial")) throw new Error("Solo se reenvía a inscripciones pagadas.");
        const r = await enviarConfirmacion(c);
        if (!r.ok) throw new Error(`No se ha podido enviar: ${r.error}`);
        return NextResponse.json({ ok: true });
      }
      case "config": {
        if (!(CLAVES_CONFIG as readonly string[]).includes(b.clave)) throw new Error("Ajuste desconocido.");
        await guardarConfig(b.clave, typeof b.valor === "string" ? b.valor.trim() : null);
        return NextResponse.json({ ok: true });
      }
      default:
        throw new Error("Acción desconocida.");
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
