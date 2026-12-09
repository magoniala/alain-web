import { NextResponse, after } from "next/server";
import { supabaseCharlas } from "@/lib/charlas";
import { leerBuzonesExtra } from "@/lib/correo-general";
import { procesarCorreo, contarPendientesCorreo, type ResumenPasada } from "@/lib/correo-panel";
import { tomarCierre, soltarCierre } from "@/lib/cron-cierre";

// Cron propio del correo (9-dic-2026). Lee los otros buzones (newsletter@, entrenatzaile@, niala.es) y clasifica el correo
// pendiente del panel. Antes iba dentro de /api/charlas/cron, 1 de cada 3 pasadas y con 8 s de tope, y las respuestas de los
// centros se quedaban horas «sin clasificar». Aquí tiene sus propios 60 s de función.
//
// Lo llama Vercel cron cada 30 min (vercel.json; manda solo Authorization: Bearer <CRON_SECRET>). También se puede lanzar
// a mano con la contraseña del panel (x-admin-password); desde ahí se espera el resultado.
//
// Nunca envía nada. Lo que no quepa en esta pasada (lo más nuevo) se recoge en la siguiente: se empieza por lo más antiguo.
// Presupuesto: lectura hasta el segundo 15; lotes de clasificación hasta el 45; el resto, para el mantenimiento final.

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const CLAVE_CIERRE = "cron_cierre_correo";
const LECTURA_MS = 12000;
const LIMITE_LOTES_MS = 45000;
const LOTE_MS = 14000;
const MIN_LOTE_MS = 6000;
const MAX_LOTES = 6;

function desdeCron(req: Request) {
  const auth = req.headers.get("authorization");
  return !!process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`;
}
function desdePanel(req: Request) {
  return req.headers.get("x-admin-password") === process.env.ADMIN_PASSWORD;
}

async function pasada() {
  const inicio = Date.now();
  const sb = supabaseCharlas();
  const { data: activo } = await sb.from("charlas_config").select("valor").eq("clave", "lector_activo").maybeSingle();
  if (activo && activo.valor === false) return { ok: true, pausado: true };

  // 1) Leer los otros buzones (por cursor: lo que no quepa lo recoge la pasada siguiente).
  const t0 = Date.now();
  const lectura = await leerBuzonesExtra({ presupuestoMs: LECTURA_MS }).catch((e) => ({ error: (e as Error).message }));
  console.log(`[correo-cron] lectura ${Date.now() - t0}ms`);

  // 2) Clasificar por lotes, lo más antiguo primero. `omitir` hace que cada lote avance sobre filas nuevas.
  const omitir = new Set<string>();
  const lotes: ResumenPasada[] = [];
  let errorLote: string | null = null;
  for (let n = 1; n <= MAX_LOTES; n++) {
    const restante = LIMITE_LOTES_MS - (Date.now() - inicio);
    if (restante < MIN_LOTE_MS) break;
    const antes = omitir.size;
    const t1 = Date.now();
    const r = await procesarCorreo({ presupuestoMs: Math.min(LOTE_MS, restante), masAntiguoPrimero: true, omitirIds: omitir, sinMantenimiento: true }).catch((e) => ({ error: (e as Error).message }) as Partial<ResumenPasada>);
    if (!r) break; // SQL sin ejecutar
    if (r.error) errorLote = r.error;
    console.log(`[correo-cron] lote ${n} ${Date.now() - t1}ms ${JSON.stringify({ procesadas: r.procesadas ?? 0, con_texto: r.con_texto ?? 0, con_ia: r.con_ia ?? 0, nuevos_ids: omitir.size - antes })}`);
    lotes.push(r as ResumenPasada);
    if (r.error || omitir.size === antes) break; // sin filas nuevas o sin avance (p. ej. tope de IA del día): hasta la siguiente pasada
  }

  // 3) Mantenimiento (retención y cierre por Enviados) una vez por pasada, si queda margen.
  let mantenimiento: ResumenPasada | null = null;
  const margen = 54000 - (Date.now() - inicio);
  if (margen >= 8000) {
    const t2 = Date.now();
    mantenimiento = await procesarCorreo({ presupuestoMs: Math.min(9000, margen), masAntiguoPrimero: true, omitirIds: omitir }).catch((e) => ({ procesadas: 0, con_texto: 0, con_ia: 0, cerradas_por_enviados: 0, purgadas: 0, error: (e as Error).message }));
    console.log(`[correo-cron] mantenimiento ${Date.now() - t2}ms`);
  }

  const pendientes = await contarPendientesCorreo().catch(() => null);
  const procesadas = lotes.reduce((s, l) => s + (l.procesadas ?? 0), 0);
  const ms = Date.now() - inicio;
  console.log(`[correo-cron] fin ${ms}ms ${JSON.stringify({ lotes: lotes.length, procesadas, pendientes_sin_clasificar: pendientes, error: errorLote ?? undefined })}`);
  return { ok: !errorLote, lectura, lotes, mantenimiento, procesadas, pendientes_sin_clasificar: pendientes, ms };
}

async function ejecutar(req: Request) {
  const cierre = await tomarCierre(100, CLAVE_CIERRE);
  if (!cierre) {
    console.log("[correo-cron] otra pasada del correo está trabajando; esta se salta");
    return { ok: true, ocupado: true };
  }
  try {
    return await pasada();
  } finally {
    await soltarCierre(cierre, CLAVE_CIERRE).catch(() => null);
  }
}

// Desde el cron se responde al momento y se sigue en segundo plano (after), con el límite de 60 s de la función,
// igual que /api/charlas/cron. Desde el panel se espera el resultado.
async function entrada(req: Request) {
  if (desdePanel(req)) return NextResponse.json(await ejecutar(req));
  if (!desdeCron(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  after(async () => {
    try {
      await ejecutar(req);
    } catch (e) {
      console.error("[correo-cron] error", (e as Error).message);
    }
  });
  return NextResponse.json({ ok: true, en_segundo_plano: true });
}

export const GET = entrada;
export const POST = entrada;
