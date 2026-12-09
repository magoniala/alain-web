import { NextResponse, after } from "next/server";
import { supabaseCharlas } from "@/lib/charlas";
import { leerBuzon as leerBuzonOrig, reponerEnviados as reponerEnviadosOrig } from "@/lib/charlas-correo";
import { procesarPendientes as procesarPendientesOrig } from "@/lib/charlas-proceso";
import { tareasPorFecha as tareasPorFechaOrig, mail1Automatico as mail1AutomaticoOrig, localizarCorreosCharlas as localizarCorreosCharlasOrig } from "@/lib/charlas-motor";
import { rastrearContactos as rastrearContactosOrig } from "@/lib/charlas-rastreo";
import { tareasPorFechaMagia as tareasPorFechaMagiaOrig, procesarPendientesMagia as procesarPendientesMagiaOrig } from "@/lib/crm-motor";
import { notificarTareasNuevas as notificarTareasNuevasOrig, notificarTareasMagia as notificarTareasMagiaOrig, notificarTareasLeads as notificarTareasLeadsOrig } from "@/lib/charlas-push";
import { tareasPorFechaLeads as tareasPorFechaLeadsOrig, procesarPendientesLeads as procesarPendientesLeadsOrig, mejorarBorradoresLeads as mejorarBorradoresLeadsOrig } from "@/lib/leads-motor";
import { enviarAvisosPendientes as enviarAvisosPendientesOrig, alertasParaAlain as alertasParaAlainOrig } from "@/lib/ent-avisos";
import { proponerPendientes as proponerPendientesOrig } from "@/lib/ent-ia";
import { notificarReservasHojaRuta as notificarReservasHojaRutaOrig } from "@/lib/hoja-ruta-bandeja";
import { aprender as aprenderOrig, tocaAprender as tocaAprenderOrig } from "@/lib/charlas-aprendizaje";
import { aprenderMagia as aprenderMagiaOrig, tocaAprenderMagia as tocaAprenderMagiaOrig } from "@/lib/crm-aprendizaje";
import { indexarHistorico as indexarHistoricoOrig, leerBuzonesExtra as leerBuzonesExtraOrig } from "@/lib/correo-general";
import { procesarCorreo as procesarCorreoOrig } from "@/lib/correo-panel";
import { notificarPendientesCorreo as notificarPendientesCorreoOrig } from "@/lib/correo-acciones";
import { tomarCierre, soltarCierre } from "@/lib/cron-cierre";
import { mail1Ayuntamientos as mail1AyuntamientosOrig } from "@/lib/ayuntamientos";
import { investigarAyuntamientos as investigarAyuntamientosOrig } from "@/lib/ayto-investigar";
import { autoenviarAyuntamientos as autoenviarAyuntamientosOrig } from "@/lib/ayto-autoenvio";
import { autoenviarCharlas as autoenviarCharlasOrig, autoenviarMagia as autoenviarMagiaOrig, autoenviarLeads as autoenviarLeadsOrig } from "@/lib/autoenvio";
import { avisosEventos as avisosEventosOrig } from "@/lib/eventos";
import { cronPreventa as cronPreventaOrig } from "@/lib/preventa";


// Cronómetro por paso (3-12-2026): cada paso escribe en el log cuánto ha tardado nada más acabar,
// así, si la función muere por el límite de 60 s, en los Runtime Logs de Vercel se ve el culpable.
function cronometrar<A extends unknown[], R>(nombre: string, f: (...a: A) => R) {
  return async (...a: A): Promise<Awaited<R>> => {
    const t0 = Date.now();
    try {
      return await f(...a);
    } finally {
      const ms = Date.now() - t0;
      if (ms >= 100) console.log(`[charlas-cron] paso ${nombre} ${ms}ms`);
    }
  };
}

const leerBuzon = cronometrar("leerBuzon", leerBuzonOrig);
const reponerEnviados = cronometrar("reponerEnviados", reponerEnviadosOrig);
const procesarPendientes = cronometrar("procesarPendientes", procesarPendientesOrig);
const tareasPorFecha = cronometrar("tareasPorFecha", tareasPorFechaOrig);
const mail1Automatico = cronometrar("mail1Automatico", mail1AutomaticoOrig);
const localizarCorreosCharlas = cronometrar("localizarCorreosCharlas", localizarCorreosCharlasOrig);
const rastrearContactos = cronometrar("rastrearContactos", rastrearContactosOrig);
const tareasPorFechaMagia = cronometrar("tareasPorFechaMagia", tareasPorFechaMagiaOrig);
const procesarPendientesMagia = cronometrar("procesarPendientesMagia", procesarPendientesMagiaOrig);
const notificarTareasNuevas = cronometrar("notificarTareasNuevas", notificarTareasNuevasOrig);
const notificarTareasMagia = cronometrar("notificarTareasMagia", notificarTareasMagiaOrig);
const notificarTareasLeads = cronometrar("notificarTareasLeads", notificarTareasLeadsOrig);
const tareasPorFechaLeads = cronometrar("tareasPorFechaLeads", tareasPorFechaLeadsOrig);
const procesarPendientesLeads = cronometrar("procesarPendientesLeads", procesarPendientesLeadsOrig);
const mejorarBorradoresLeads = cronometrar("mejorarBorradoresLeads", mejorarBorradoresLeadsOrig);
const enviarAvisosPendientes = cronometrar("enviarAvisosPendientes", enviarAvisosPendientesOrig);
const alertasParaAlain = cronometrar("alertasParaAlain", alertasParaAlainOrig);
const proponerPendientes = cronometrar("proponerPendientes", proponerPendientesOrig);
const notificarReservasHojaRuta = cronometrar("notificarReservasHojaRuta", notificarReservasHojaRutaOrig);
const aprender = cronometrar("aprender", aprenderOrig);
const tocaAprender = cronometrar("tocaAprender", tocaAprenderOrig);
const aprenderMagia = cronometrar("aprenderMagia", aprenderMagiaOrig);
const tocaAprenderMagia = cronometrar("tocaAprenderMagia", tocaAprenderMagiaOrig);
const indexarHistorico = cronometrar("indexarHistorico", indexarHistoricoOrig);
const leerBuzonesExtra = cronometrar("leerBuzonesExtra", leerBuzonesExtraOrig);
const procesarCorreo = cronometrar("procesarCorreo", procesarCorreoOrig);
const notificarPendientesCorreo = cronometrar("notificarPendientesCorreo", notificarPendientesCorreoOrig);
const mail1Ayuntamientos = cronometrar("mail1Ayuntamientos", mail1AyuntamientosOrig);
const investigarAyuntamientos = cronometrar("investigarAyuntamientos", investigarAyuntamientosOrig);
const autoenviarAyuntamientos = cronometrar("autoenviarAyuntamientos", autoenviarAyuntamientosOrig);
const autoenviarCharlas = cronometrar("autoenviarCharlas", autoenviarCharlasOrig);
const autoenviarMagia = cronometrar("autoenviarMagia", autoenviarMagiaOrig);
const autoenviarLeads = cronometrar("autoenviarLeads", autoenviarLeadsOrig);
const avisosEventos = cronometrar("avisosEventos", avisosEventosOrig);
const cronPreventa = cronometrar("cronPreventa", cronPreventaOrig);

// Ciclo de la bandeja de charlas: lee el buzón y procesa lo nuevo.
//
// Lo llama cron-job.org cada 10 minutos con Authorization: Bearer <CRON_SECRET>,
// igual que el cron de la newsletter. También se puede lanzar desde el panel
// ("Leer buzón ahora"), que entra con la contraseña de admin.
//
// Nunca envía nada: solo crea tareas en estado 'revisar'.
//
// Leer el buzón no cuesta nada y se hace siempre. La IA cuesta, sobre todo
// la primera llamada de cada tanda (carga ~56k tokens de conocimiento en
// caché durante una hora). Por eso, desde el cron, la IA solo trabaja en
// las ventanas de `ventanas_ia` (hora de Madrid, cada una dura
// `ventana_minutos`, 20 por defecto). Van por parejas dentro de la misma
// hora (8:00 y 8:30, 10:00 y 10:30…) porque la caché del conocimiento dura
// una hora: la segunda ventana de cada pareja sale casi gratis y permite
// contestar en media hora a quien responde a una respuesta de la primera.
// Desde el panel, siempre.
//
// Presupuesto de tiempo: 60 s de función. La lectura se corta a los 20 s y
// el proceso no empieza una tanda de IA nueva pasados 30 s; lo que quede,
// lo recoge la siguiente ejecución.

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function desdeCron(req: Request) {
  const auth = req.headers.get("authorization");
  return !!process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`;
}
function desdePanel(req: Request) {
  return req.headers.get("x-admin-password") === process.env.ADMIN_PASSWORD;
}

function minutosMadrid(): number {
  const [h, m] = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date())
    .split(":")
    .map(Number);
  return h * 60 + m;
}

const VENTANAS_DEFECTO = ["08:00", "08:30", "10:00", "10:30", "12:00", "12:30", "14:00", "14:30", "16:00", "16:30", "18:00", "18:30"];

async function enVentanaIA(): Promise<boolean> {
  const { data } = await supabaseCharlas().from("charlas_config").select("clave, valor").in("clave", ["ventanas_ia", "ventana_minutos"]);
  const cfg = Object.fromEntries((data ?? []).map((c) => [c.clave, c.valor]));
  const ventanas = (cfg.ventanas_ia as string[] | undefined) ?? VENTANAS_DEFECTO;
  const duracion = Number(cfg.ventana_minutos ?? 20);
  const ahora = minutosMadrid();
  return ventanas.some((v) => {
    const [h, m] = v.split(":").map(Number);
    const ini = h * 60 + m;
    return ahora >= ini && ahora < ini + duracion;
  });
}

async function ejecutarSinCierre(req: Request) {
  const panel = desdePanel(req);
  if (!panel && !desdeCron(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const inicio = Date.now();
  const supabase = supabaseCharlas();
  const { data: activo } = await supabase.from("charlas_config").select("valor").eq("clave", "lector_activo").maybeSingle();
  if (activo && activo.valor === false) return NextResponse.json({ ok: true, pausado: true });

  let lectura = null;
  let errorLectura: string | null = null;
  try {
    lectura = await leerBuzon({ presupuestoMs: 20000 });
  } catch (e) {
    errorLectura = (e as Error).message;
  }

  // Solo se procesa con la lectura al día: si "Enviados" no está leído del
  // todo, el sistema no puede saber qué correos ya contestó Alain desde Mail.
  const toca = panel || (await enVentanaIA());
  const proceso =
    lectura?.al_dia && !errorLectura && toca
      ? await procesarPendientes({ presupuestoMs: Math.max(0, 30000 - (Date.now() - inicio)) })
      : {
          procesados: 0,
          ya_respondidos: 0,
          tareas: 0,
          errores: [] as string[],
          pendientes_restantes: null,
          esperando_lectura: !lectura?.al_dia,
          fuera_de_ventana: !toca,
        };

  // Lo que toca por fecha (recordatorios, cierres, reactivaciones…): mismas
  // condiciones que la IA de entrantes, y después de ella.
  const motor =
    lectura?.al_dia && !errorLectura && toca
      ? await tareasPorFecha({ presupuestoMs: Math.max(0, 45000 - (Date.now() - inicio)) })
      : null;

  // Avisos al móvil (3-12-2026): sin IA y baratos. Van aquí, antes de los pasos que agotan el margen de
  // 60 s, porque detrás nunca llegaban a correr. Lo creado por los pasos de después se avisa en la pasada siguiente.
  const pendientesCorreo = await notificarPendientesCorreo().catch(() => ({ avisos: 0 }));
  const push = await notificarTareasNuevas().catch((e) => ({ avisos: 0, tareas: 0, error: (e as Error).message }));
  const pushMagia = await notificarTareasMagia().catch(() => ({ avisos: 0, tareas: 0 }));
  const pushLeads = await notificarTareasLeads().catch(() => ({ avisos: 0, tareas: 0 }));

  // Bandeja general (otros buzones: newsletter@, entrenatzaile@, niala.es) y correo en el panel: desde el 9-12-2026 los
  // lee y clasifica su propio cron (/api/charlas/correo-cron, cada 30 min, 60 s de función propios). Aquí ya no corren
  // en las pasadas del cron. Solo se mantienen para el botón «Leer buzón ahora» del panel, igual que antes (8 s cada
  // paso), y con el cierre del cron del correo para no coincidir con él.
  let correoOtros = null;
  let correoPanel = null;
  if (panel) {
    const cierreCorreo = await tomarCierre(60, "cron_cierre_correo");
    if (cierreCorreo) {
      try {
        correoOtros = await leerBuzonesExtra({ presupuestoMs: Math.min(8000, 38000 - (Date.now() - inicio)) }).catch(() => null);
        correoPanel = await procesarCorreo({ presupuestoMs: Math.max(0, Math.min(8000, 40000 - (Date.now() - inicio))) }).catch((e) => ({ error: (e as Error).message }));
      } finally {
        await soltarCierre(cierreCorreo, "cron_cierre_correo").catch(() => null);
      }
    } else {
      console.log("[charlas-cron] correo del botón saltado: el cron del correo está trabajando");
    }
  }

  // Fase 3 (Mail 1 automático) y carril de magia comparten lo que queda de
  // ventana. Para que ninguno se quede siempre sin tiempo, van alternando el
  // orden en cada pasada (los minutos pares, magia primero).
  // Protocolo de eventos de magia (lib/eventos.ts): pasos, tarjetas de los mensajes y avisos del día límite.
  // Va pronto a propósito: es rápido (pocas consultas, IA solo para traducir al euskera) y lo de después
  // (rastreo, avisos de la app) agota el margen de los 60 s, así que al final casi nunca llegaba a correr.
  const eventos = await avisosEventos().catch((e) => ({ error: (e as Error).message }));
  // Preventa de las masterclasses (lib/preventa.ts): recuento del 10-dic y entregas del 28-dic y 10-ene.
  // Antes del 10-dic no hace nada (una comparación de fechas). Sin IA, rápido.
  const preventa = await cronPreventa().catch((e) => ({ error: (e as Error).message }));
  const magiaPrimero = Math.floor(Date.now() / 600000) % 2 === 0;
  const correrMail1 = async () =>
    lectura?.al_dia && !errorLectura && toca && Date.now() - inicio < 40000
      ? await mail1Automatico({ presupuestoMs: Math.max(0, 50000 - (Date.now() - inicio)) }).catch((e) => ({ activo: true, territorios: [], cupo_dia: 0, hoy_ya: 0, creadas: 0, candidatos: 0, errores: [(e as Error).message] }))
      : null;
  const correrMagia = async () =>
    lectura?.al_dia && !errorLectura && toca && Date.now() - inicio < 42000
      ? await (async () => {
          const entrantes = await procesarPendientesMagia({ presupuestoMs: Math.max(0, 48000 - (Date.now() - inicio)), limite: 3 }).catch((e) => ({ procesados: 0, tareas: 0, errores: [(e as Error).message] }));
          const motor = Date.now() - inicio < 46000 ? await tareasPorFechaMagia({ presupuestoMs: Math.max(0, 52000 - (Date.now() - inicio)) }).catch((e) => ({ activo: true, revisados: 0, creadas: 0, ya_abiertas: 0, errores: [(e as Error).message], pendientes_restantes: 0 })) : null;
          return { entrantes, motor };
        })()
      : null;
  let mail1: Awaited<ReturnType<typeof correrMail1>> = null;
  let magia: Awaited<ReturnType<typeof correrMagia>> = null;
  if (magiaPrimero) {
    magia = await correrMagia();
    mail1 = await correrMail1();
  } else {
    mail1 = await correrMail1();
    magia = await correrMagia();
  }

  // Vía ayuntamientos: cola diaria del Mail 1 (usa la IA para redactar: solo en ventana) y,
  // en cualquier pasada con la lectura al día, el envío automático de los tipos que ya
  // llevan la racha (lib/ayto-autoenvio.ts; nunca en modo prueba ni fuera de horario).
  const ayto =
    lectura?.al_dia && !errorLectura && toca && Date.now() - inicio < 44000
      ? await mail1Ayuntamientos({ presupuestoMs: Math.max(0, 50000 - (Date.now() - inicio)) }).catch((e) => ({ activo: true, hoy_ya: 0, creadas: 0, candidatos: 0, localizar: 0, errores: [(e as Error).message] }))
      : null;
  const aytoAuto =
    lectura?.al_dia && !errorLectura && Date.now() - inicio < 46000
      ? await autoenviarAyuntamientos({ presupuestoMs: Math.max(0, 52000 - (Date.now() - inicio)) }).catch((e) => ({ activo: true, enviados: 0, errores: [(e as Error).message] }))
      : null;

  // Envío automático por racha en centros y en magia (lib/autoenvio.ts): mismas guardas que ayuntamientos.
  const autoCharlas =
    lectura?.al_dia && !errorLectura && Date.now() - inicio < 47000
      ? await autoenviarCharlas({ presupuestoMs: Math.max(0, 52000 - (Date.now() - inicio)) }).catch((e) => ({ enviados: 0, errores: [(e as Error).message] }))
      : null;
  const autoMagia =
    lectura?.al_dia && !errorLectura && Date.now() - inicio < 48000
      ? await autoenviarMagia({ presupuestoMs: Math.max(0, 53000 - (Date.now() - inicio)) }).catch((e) => ({ enviados: 0, errores: [(e as Error).message] }))
      : null;

  // Leads de Entrenatzaile (23-11-2026): tarjetas por fecha, sin IA (plantillas del guion).
  // Interruptor charlas_config.leads_modo (apagado | prueba | activo); no depende de la ventana de IA.
  // Primero los correos suyos que ha dejado el lector (→ 3 En conversación y tarjeta «Te ha escrito»),
  // luego lo que toca por fecha y, si queda margen, la IA reescribe los borradores de plantilla.
  const leadsEntrantes = lectura?.al_dia && !errorLectura && Date.now() - inicio < 50000 ? await procesarPendientesLeads({ presupuestoMs: 3000 }).catch((e) => ({ procesados: 0, errores: [(e as Error).message] })) : null;
  const leads = Date.now() - inicio < 50000 ? await tareasPorFechaLeads({ presupuestoMs: Math.max(0, 54000 - (Date.now() - inicio)) }).catch((e) => ({ modo: "?", revisados: 0, creadas: 0, solos: 0, ya_abiertas: 0, errores: [(e as Error).message] })) : null;

  // Leads: envío automático por racha (lib/autoenvio.ts; solo con leads_modo = activo).
  const autoLeads =
    lectura?.al_dia && !errorLectura && Date.now() - inicio < 49000
      ? await autoenviarLeads({ presupuestoMs: Math.max(0, 53000 - (Date.now() - inicio)) }).catch((e) => ({ enviados: 0, errores: [(e as Error).message] }))
      : null;

  // Tarjetas diarias para que Alain localice a mano el correo de unos pocos centros (sin IA).
  if (lectura?.al_dia && !errorLectura && toca && Date.now() - inicio < 47000) await localizarCorreosCharlas().catch(() => null);

  // Rastreo web de correos de contacto (sin IA, solo red): se hace en las
  // ejecuciones fuera de ventana, que si no estarían ociosas. Unos pocos
  // centros por pasada; en un par de días recorre todos los que no tienen
  // correo directo.
  // Bandeja general (F0): una sola vez, las cabeceras de los últimos 30 días
  // de INBOX (sin cuerpo, sin IA), por tandas y fuera de ventana. Va antes
  // del rastreo para no quedarse siempre sin margen; se apaga sola al acabar.
  const correoHistorico =
    !panel && !toca && lectura?.al_dia && !errorLectura && Date.now() - inicio < 25000
      ? await indexarHistorico({ presupuestoMs: Math.max(0, 30000 - (Date.now() - inicio)) }).catch((e) => ({ hecho: false, guardadas: 0, error: (e as Error).message }))
      : null;

  // Investigación web de los ayuntamientos (red + una llamada corta a Haiku, sin el
  // conocimiento): fuera de ventana, como el rastreo, uno o dos por pasada.
  const aytoInvestigacion =
    !panel && lectura?.al_dia && !errorLectura && !toca && Date.now() - inicio < 25000
      ? await investigarAyuntamientos({ presupuestoMs: Math.min(25000, Math.max(0, 47000 - (Date.now() - inicio))) }).catch((e) => ({ activo: true, revisados: 0, con_educacion: 0, con_buzon: 0, sin_web: 0, errores: [(e as Error).message] }))
      : null;

  const rastreo =
    !panel && lectura?.al_dia && !errorLectura && !toca
      ? await rastrearContactos({ presupuestoMs: Math.max(0, 48000 - (Date.now() - inicio)) }).catch((e) => ({ revisados: 0, con_emails: 0, propuestos: 0, errores: [(e as Error).message] }))
      : null;

  // Aprendizaje semanal (domingo 20:00 por defecto): propone reglas a partir
  // de las correcciones de la semana. Barato: una llamada sin conocimiento.
  const aprendizaje = !panel && (await tocaAprender()) ? await aprender().catch((e) => ({ correcciones: 0, propuestas: 0, saltado: (e as Error).message })) : null;
  // Lo mismo para el carril de magia (lib/crm-aprendizaje.ts, config
  // magia_aprendizaje_*). Solo si queda margen: si no, sigue tocando y lo
  // recoge la pasada siguiente (las de fuera de ventana son rápidas).
  const aprendizajeMagia =
    !panel && Date.now() - inicio < 35000 && (await tocaAprenderMagia())
      ? await aprenderMagia().catch((e) => ({ correcciones: 0, propuestas: 0, saltado: (e as Error).message }))
      : null;

  // Reposición única de las copias en Enviados (se apaga sola al terminar).
  const repuestos = Date.now() - inicio < 45000 ? await reponerEnviados({ presupuestoMs: Math.max(0, 52000 - (Date.now() - inicio)) }).catch((e) => ({ error: (e as Error).message })) : null;

  // App de Entrenatzaile (fase 7b): avisos a clientes que toquen ahora y alertas a Alain. Sin IA, en cada pasada.
  const ent = Date.now() - inicio < 50000 ? await enviarAvisosPendientes({ presupuestoMs: Math.max(0, 55000 - (Date.now() - inicio)) }).catch((e) => ({ activo: true, enviados: 0, omitidos: 0, errores: [(e as Error).message] })) : null;
  const entAlertas = await alertasParaAlain().catch(() => ({ avisos: 0 }));
  // Fase 7c: propuesta de la siguiente sesión para lo que el cliente cerró (usa IA: solo en ventana).
  const entPropuestas = toca && Date.now() - inicio < 45000 ? await proponerPendientes({ presupuestoMs: Math.max(0, 55000 - (Date.now() - inicio)) }).catch((e) => ({ creadas: 0, errores: [(e as Error).message] })) : null;

  // Reservas de la Hoja de Ruta confirmadas sin WhatsApp aún: aviso al móvil (sin IA, en cada pasada).
  const hojaRuta = await notificarReservasHojaRuta().catch(() => ({ avisos: 0 }));

  // Al final, con lo que sobre: la IA reescribe los borradores de plantilla de leads (unos segundos cada uno).
  const leadsIA = leads && leads.modo !== "apagado" && leads.modo !== "?" ? await mejorarBorradoresLeads({ presupuestoMs: Math.max(0, 56000 - (Date.now() - inicio)), limite: 2 }).catch((e) => ({ redactadas: 0, errores: [(e as Error).message] })) : null;
  return NextResponse.json({ ok: !errorLectura && proceso.errores.length === 0 && !(motor?.errores.length), lectura, error_lectura: errorLectura, proceso, motor, mail1, magia, leads, leads_entrantes: leadsEntrantes, leads_ia: leadsIA, auto_leads: autoLeads, push_leads: pushLeads, ayto, ayto_auto: aytoAuto, auto_charlas: autoCharlas, auto_magia: autoMagia, ayto_investigacion: aytoInvestigacion, rastreo, repuestos, push, push_magia: pushMagia, ent, ent_alertas: entAlertas, ent_propuestas: entPropuestas, hoja_ruta: hojaRuta, eventos, preventa, correo_historico: correoHistorico, correo_otros: correoOtros, correo_panel: correoPanel, pendientes_correo: pendientesCorreo, aprendizaje, aprendizaje_magia: aprendizajeMagia, ms: Date.now() - inicio });
}

// Solo una pasada a la vez: si otra está trabajando (cron solapado, o "Leer buzón ahora" mientras
// corre el cron), esta se salta. Ver lib/cron-cierre.ts.
async function ejecutar(req: Request) {
  if (!desdePanel(req) && !desdeCron(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const cierre = await tomarCierre(100);
  if (!cierre) return NextResponse.json({ ok: true, ocupado: true, aviso: "Otra pasada está trabajando; esta se salta." });
  try {
    return await ejecutarSinCierre(req);
  } finally {
    await soltarCierre(cierre).catch(() => null);
  }
}

// cron-job.org espera la respuesta como mucho 30 s y, si falla muchas veces
// seguidas, desactiva el trabajo. Una pasada con IA puede tardar 40-60 s, así
// que cuando llama el cron se responde al momento y el trabajo sigue en
// segundo plano (after), con el mismo límite de 60 s de la función. Desde el
// panel se sigue esperando el resultado, porque enseña el progreso.
async function entrada(req: Request) {
  if (desdePanel(req)) return ejecutar(req);
  if (!desdeCron(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  after(async () => {
    try {
      const r = await ejecutar(req);
      const d = await r.json().catch(() => null);
      console.log("[charlas-cron]", JSON.stringify({ ok: d?.ok, leidos: d?.lectura?.carpetas, proceso: d?.proceso, motor: d?.motor?.creadas, aprendizaje: d?.aprendizaje ?? undefined, aprendizaje_magia: d?.aprendizaje_magia ?? undefined, ms: d?.ms }).slice(0, 800));
    } catch (e) {
      console.error("[charlas-cron] error", (e as Error).message);
    }
  });
  return NextResponse.json({ ok: true, en_segundo_plano: true });
}

export const GET = entrada;
export const POST = entrada;
