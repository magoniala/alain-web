"use client";

import { useCallback, useEffect, useState } from "react";
import VistaCorreo from "../VistaCorreo";
import EditorCrm, { cambiosDeForm, formCrmInicial, type FormCrm } from "../EditorCrm";
import UltimosMensajes, { type Ultimos } from "../UltimosMensajes";
import AplazarTarea from "../AplazarTarea";
import { ESTADOS } from "@/lib/charlas";
import CajaFaltanDatos, { type FaltaDato } from "../CajaFaltanDatos";
import UltimosCambios, { type Reciente } from "../UltimosCambios";
import PreguntaEnLinea from "../PreguntaEnLinea";
import { confirmar } from "../confirmar";
import GuionLlamada from "./GuionLlamada";
import PruebaEnvio from "./PruebaEnvio";
import { guionPara, guionParaTarjetaLlamada, TITULOS_GUION, type ClaveGuion, type Guion } from "@/lib/charlas-guiones";

// Bandeja de charlas · fase 1.
//
// Cada tarjeta es un correo que ha llegado de un centro, con el borrador de
// respuesta que propone el sistema y los cambios que hará en el CRM al
// enviarlo. Alain lo lee, lo corrige si hace falta (y dice por qué, para que
// el sistema aprenda) y lo envía. Nada sale sin pulsar "Enviar".
//
// Modo prueba: mientras esté activo, "Enviar" manda el correo a Alain y no
// toca el CRM. La tarea sigue en la bandeja para enviarla de verdad después.

interface Tarea {
  id: string;
  tipo: string;
  nivel: "B" | "C";
  estado: string;
  idioma: "es" | "eu";
  borrador_asunto: string | null;
  borrador_texto: string | null;
  adjuntar_dossier: boolean;
  destinatario: string | null;
  nota_para_alain: string | null;
  urgencia?: 1 | 2 | 3;
  urgencia_motivo?: string | null;
  cambios_crm: Record<string, unknown>;
  contexto: {
    programada?: boolean;
    clasificacion?: string;
    confianza?: number;
    resumen?: string;
    etiqueta_principal?: string | null;
    alternativa?: { etiqueta: string; asunto: string; cuerpo: string; adjuntar_dossier: boolean } | null;
    faltan_datos?: FaltaDato[];
    /** Sin correo pero con móvil: el mensaje va por WhatsApp (lib/charlas-motor). */
    whatsapp?: { telefono: string; nombre: string | null; texto: string } | null;
  };
  creado_en: string;
  centro: {
    id: string; nombre: string; estado: string; tipo?: string | null; responsable: string | null; responsable_cargo?: string | null; responsable_email?: string | null;
    proxima_accion?: string | null; fecha_proxima_accion?: string | null; euskera: string | null; localidad: string | null; territorio: string | null;
    telefono?: string | null; intentos_llamada?: number | null; fecha_ultimo_contacto?: string | null;
  } | null;
  entrante: { id: string; de: string | null; asunto: string | null; fecha: string | null; texto: string | null } | null;
  ultimos?: Ultimos;
  /** Pista del ayuntamiento para los centros: en un centro, la de su municipio; en un ayuntamiento, la suya. */
  pista_ayto?: { ayuntamiento: string; texto: string } | null;
}

interface Huerfano {
  id: string;
  de: string | null;
  asunto: string | null;
  fecha: string | null;
  texto: string | null;
  rescatado?: boolean;
  candidatos?: { centro_id: string; nombre: string; motivo: string }[];
}

interface Datos {
  tareas: Tarea[];
  huerfanos: Huerfano[];
  errores: { id: string; de?: string | null; asunto: string | null; fecha?: string | null; error: string | null }[];
  config: { modo_prueba?: boolean; lector_activo?: boolean; modelo?: string };
  coste: { hoy_usd: number; ult_30_dias_usd: number; llamadas_30_dias: number };
  ultima_lectura: string | null;
  error_tareas: string | null;
  recientes?: Reciente[];
}

const ETIQUETA: Record<string, string> = {
  localizar_correo: "Localizar el correo del centro",
  calendario_abierto: "Calendario abierto",
  calendario_cerrado: "Calendario cerrado",
  pide_info: "Pide información",
  da_mes: "Da mes para escribir",
  pregunta_precio: "Pregunta precio",
  lo_decide_otro: "Lo decide otra persona",
  reenviado_a: "Reenviado a otra persona",
  pide_contacto_ayuntamiento: "Vía ayuntamiento",
  interesado_fechas: "🔥 Quiere hablar de fechas",
  no_interesa: "No le interesa",
  acuse_automatico: "Acuse automático",
  fuera_de_oficina: "Fuera de oficina",
  otro: "Otro",
  recordatorio_1: "Recordatorio 1",
  recordatorio_2: "Recordatorio 2 (último)",
  aparcar: "Aparcar",
  dossier: "Enviar dossier",
  seguimiento_dossier: "Seguimiento del dossier",
  mail_cierre: "Mail de cierre",
  mail_b: "Mail al buzón del centro",
  mail_1: "Mail 1 (primer contacto)",
  mail_1_ayuntamiento: "🏛️ Mail 1 al ayuntamiento",
  reactivacion: "Reactivación",
  seguimiento_conversacion: "Seguimiento de conversación",
  llamada_alain: "📞 Llamada",
  revisar_bloqueo: "Revisar bloqueo",
  revisar_correo: "✉️ Correo suyo sin respuesta",
  // Vía ayuntamientos (lib/ayto-flujo.ts)
  ayto_mail_1_concejal: "🏛️ Mail 1 a Educación del ayuntamiento",
  ayto_mail_1_buzon: "🏛️ Mail 1 al buzón del ayuntamiento",
  ayto_recordatorio: "🏛️ Recordatorio al ayuntamiento",
  ayto_seguimiento_info: "🏛️ Seguimiento de la información",
  ayto_cierre: "🏛️ Cierre (con otros formatos)",
  ayto_reactivacion: "🏛️ Reactivación del ayuntamiento",
  ayto_lo_llevamos: "🏛️ Lo llevan ellos",
  ayto_calendario_abierto: "🏛️ Calendario abierto",
  ayto_subvenciona_centros: "🏛️ Subvencionan a los centros",
  ayto_no_es_nuestro: "🏛️ No son ellos (otra persona)",
  ayto_no_interesa: "🏛️ No: puerta a otros formatos",
  ayto_otros_formatos: "🔥 Ayuntamiento: interés en un show",
};

const URGENCIA = {
  3: { etiqueta: "Ahora", borde: "border-l-[#DC2626]", chip: "bg-red-100 text-red-800", punto: "bg-[#DC2626]" },
  2: { etiqueta: "Hoy", borde: "border-l-[#E8A33D]", chip: "bg-amber-100 text-amber-900", punto: "bg-[#E8A33D]" },
  1: { etiqueta: "Cuando puedas", borde: "border-l-emerald-500", chip: "bg-emerald-50 text-emerald-800", punto: "bg-emerald-500" },
} as const;
const urg = (t: Tarea) => URGENCIA[(t.urgencia ?? 1) as 1 | 2 | 3];

function useMovil() {
  const [movil, setMovil] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const f = () => setMovil(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return movil;
}

function fechaHora(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

type GuionesProps = { guiones: Partial<Record<ClaveGuion, Guion>>; avisoGuiones: string };

export default function Bandeja({ centros, onCambio, guiones, avisoGuiones }: { centros: { id: string; nombre: string }[]; onCambio: () => void } & GuionesProps) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [leyendo, setLeyendo] = useState(false);
  const [progreso, setProgreso] = useState({ pasada: 0, segundos: 0, fase: "" });
  const [abierta, setAbierta] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get("tarea");
    } catch {
      return null;
    }
  });
  const movil = useMovil();
  const [aviso, setAviso] = useState("");

  const headers = useCallback(() => ({ "Content-Type": "application/json", "x-admin-password": sessionStorage.getItem("admin_pw") || "" }), []);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const r = await fetch("/api/admin/charlas/bandeja", { headers: headers() });
      setDatos(await r.json());
    } finally {
      setCargando(false);
    }
  }, [headers]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function accion(body: Record<string, unknown>) {
    const r = await fetch("/api/admin/charlas/bandeja", { method: "POST", headers: headers(), body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || "Error"), { duplicado: !!d.duplicado });
    return d;
  }

  // "Leer buzón ahora" hace las pasadas que haga falta seguidas (cada una
  // es una llamada al cron de como mucho 60 s) hasta que el buzón está al
  // día y no queda nada pendiente para la IA. Al acabar suena un aviso y,
  // si el navegador lo permite, sale una notificación: así se puede cambiar
  // de pestaña mientras trabaja.
  async function leerAhora() {
    setLeyendo(true);
    setAviso("");
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
    } catch {}

    const total = { leidos: 0, procesados: 0, tareas: 0, ya: 0, huerfanos: 0, errores: [] as string[] };
    const inicio = Date.now();
    const reloj = setInterval(() => setProgreso((p) => ({ ...p, segundos: Math.round((Date.now() - inicio) / 1000) })), 1000);
    let fallo: string | null = null;

    try {
      for (let pasada = 1; pasada <= 12; pasada++) {
        setProgreso((p) => ({ ...p, pasada, fase: pasada === 1 ? "Leyendo el buzón…" : p.fase }));
        const r = await fetch("/api/charlas/cron", { method: "POST", headers: headers() });
        const crudo = await r.text();
        let d;
        try {
          d = JSON.parse(crudo);
        } catch {
          // Vercel corta la función si pasa de su tiempo y responde con texto.
          // Lo leído ya está guardado: se sigue con otra pasada.
          setProgreso((p) => ({ ...p, fase: "Una pasada se ha alargado; sigo donde se quedó…" }));
          continue;
        }
        if (!r.ok) throw new Error(d.error || "Error");
        if (d.error_lectura) throw new Error(`lectura del buzón: ${d.error_lectura}`);

        const c = d.lectura?.carpetas ?? {};
        total.leidos += Object.values(c).reduce((s: number, x) => s + ((x as { asociados: number }).asociados ?? 0), 0);
        total.procesados += d.proceso?.procesados ?? 0;
        total.tareas += d.proceso?.tareas ?? 0;
        total.ya += d.proceso?.ya_respondidos ?? 0;
        total.huerfanos += d.lectura?.huerfanos_asociados ?? 0;
        total.errores.push(...(d.proceso?.errores ?? []), ...(d.motor?.errores ?? []));
        total.tareas += d.motor?.creadas ?? 0;

        const leyendoHistorico = !d.lectura?.al_dia;
        const quedan = (d.proceso?.pendientes_restantes ?? 0) + (d.motor?.pendientes_restantes ?? 0);
        setProgreso((p) => ({
          ...p,
          fase: leyendoHistorico
            ? `Leyendo el histórico del buzón… (${total.leidos} correos de centros hasta ahora)`
            : quedan > 0
              ? `Redactando respuestas con IA… (${total.procesados} hechas, quedan ${quedan})`
              : "Terminando…",
        }));
        await cargar();
        if (!leyendoHistorico && quedan === 0) break;
      }
    } catch (e) {
      const m = (e as Error).message;
      // "Load failed" (Safari/iPhone) o "Failed to fetch": el móvil ha cortado
      // la conexión (pantalla bloqueada, cambio de app o de red). El servidor
      // termina su pasada igualmente; se recarga la bandeja en unos segundos.
      if (/load failed|failed to fetch|network/i.test(m)) {
        fallo = null;
        setTimeout(() => cargar(), 15000);
        setTimeout(() => cargar(), 45000);
        total.errores.push("La conexión del móvil se cortó a mitad; el servidor ha seguido trabajando y la bandeja se recarga sola.");
      } else fallo = m;
    } finally {
      clearInterval(reloj);
      setLeyendo(false);
    }

    const resumen = fallo
      ? `Error: ${fallo}`
      : `${total.leidos} correos de centros leídos · ${total.procesados} procesados con IA · ${total.tareas} tareas nuevas` +
        (total.ya ? ` · ${total.ya} ya respondidos desde Mail` : "") +
        (total.huerfanos ? ` · ${total.huerfanos} correos sin centro asociados solos` : "") +
        (total.errores.length ? ` · ⚠️ ${total.errores.join(" | ")}` : "");
    setAviso(resumen);
    await cargar();
    onCambio();
    avisarFin(fallo ? "Bandeja de charlas: ha habido un error" : `Bandeja de charlas lista · ${total.tareas} por revisar`, resumen);
  }

  async function cambiarConfig(clave: "modo_prueba" | "lector_activo", valor: boolean) {
    if (clave === "modo_prueba" && !valor && !(await confirmar("A partir de ahora «Enviar» manda el correo al centro de verdad y actualiza el CRM. ¿Seguro?", { aceptar: "Sí, enviar de verdad" }))) return;
    await accion({ accion: "config", [clave]: valor });
    await cargar();
  }

  if (cargando && !datos) return <p className="text-gray-500">Cargando bandeja…</p>;
  if (!datos) return null;

  const prueba = datos.config.modo_prueba !== false;
  const ordenadas = [...datos.tareas].sort((a, b) => (b.urgencia ?? 1) - (a.urgencia ?? 1) || a.creado_en.localeCompare(b.creado_en));
  const calientes = ordenadas.filter((t) => t.nivel === "C" || (t.urgencia ?? 1) === 3);
  const resto = ordenadas.filter((t) => !calientes.includes(t));
  const tareaAbierta = abierta ? datos.tareas.find((t) => t.id === abierta) ?? null : null;
  const cerrar = () => {
    setAbierta(null);
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("tarea");
      window.history.replaceState(null, "", u);
    } catch {}
  };
  const alTerminar = () => {
    cerrar();
    cargar();
    onCambio();
  };

  return (
    <div className="space-y-5">
      {/* Barra de estado */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-[0.85rem]">
        <button onClick={leerAhora} disabled={leyendo} className="flex items-center gap-2 bg-[#0F2240] px-4 py-2 font-medium text-white disabled:opacity-70">
          {leyendo && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
          {leyendo ? "Trabajando…" : "Leer buzón ahora"}
        </button>
        <span className="text-gray-500">Última lectura: {fechaHora(datos.ultima_lectura) || "nunca"}</span>
        {datos.huerfanos.length > 0 && (
          <a href="#sin-emparejar" className="rounded-full bg-amber-500 px-3 py-1 font-semibold text-white">
            ⚠️ {datos.huerfanos.length} sin emparejar
          </a>
        )}
        <span className="text-gray-500">IA: {datos.coste.hoy_usd.toFixed(2)} $ hoy · {datos.coste.ult_30_dias_usd.toFixed(2)} $ en 30 días</span>
        <label className={`ml-auto flex items-center gap-2 px-3 py-1.5 ${prueba ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>
          <input type="checkbox" checked={prueba} onChange={(e) => cambiarConfig("modo_prueba", e.target.checked)} />
          {prueba ? "Modo prueba: los envíos te llegan a ti" : "Envío real a los centros"}
        </label>
        <PruebaEnvio headers={headers} />
      </div>
      {leyendo && (
        <div className="overflow-hidden rounded-2xl border border-[#0F2240]/15 bg-white">
          <div className="h-1 w-full overflow-hidden bg-gray-100">
            <div className="charlas-barra h-full w-1/3 bg-[#0F2240]" />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[0.85rem]">
            <span className="font-medium text-gray-900">{progreso.fase || "Empezando…"}</span>
            <span className="text-gray-500">Pasada {progreso.pasada} · {progreso.segundos} s</span>
            <span className="ml-auto text-[0.78rem] text-gray-400">Puedes cambiar de pestaña: te aviso con un sonido al terminar.</span>
          </div>
          <style>{`@keyframes charlas-barra{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}.charlas-barra{animation:charlas-barra 1.4s ease-in-out infinite}`}</style>
        </div>
      )}
      {aviso && <p className="text-[0.85rem] text-gray-800">{aviso}</p>}

      {/* «Sin emparejar», arriba (30-11-2026): respuestas que no entran solas en ninguna ficha (p. ej. sin firma ni centro).
          Antes iban al final y Alain no las veía; si no se asocian aquí, se quedan sin contestar. */}
      {datos.huerfanos.length > 0 && (
        <section id="sin-emparejar" className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
          <h2 className="mb-1 flex items-center gap-2 text-[0.95rem] font-semibold text-amber-900">
            ⚠️ Sin emparejar
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[0.75rem] font-semibold text-white">{datos.huerfanos.length}</span>
          </h2>
          <p className="mb-3 text-[0.8rem] text-amber-900/80">
            {datos.huerfanos.length === 1 ? "Hay una respuesta que no ha entrado sola" : `Hay ${datos.huerfanos.length} respuestas que no han entrado solas`} en ninguna ficha (dominio compartido, correo nuevo sin hilo, sin firma…). Si no se asocian aquí, se quedan sin contestar; no hace falta ir al correo. Asocia cada una a su ficha (centro o ayuntamiento) y la dirección queda aprendida; si no es de charlas, «No es de charlas».
          </p>
          <div className="space-y-3">
            {datos.huerfanos.map((h) => (
              <Huerfano key={h.id} h={h} centros={centros} accion={accion} alTerminar={() => { cargar(); onCambio(); }} />
            ))}
          </div>
        </section>
      )}
      <UltimosCambios key={datos.recientes?.[0]?.id ?? "vacio"} recientes={datos.recientes ?? []} accion={accion} alTerminar={() => { cargar(); onCambio(); }} />
      {datos.error_tareas && <p className="text-[0.85rem] text-[#DC2626]">Error cargando tareas: {datos.error_tareas}</p>}

      {datos.tareas.length === 0 && datos.huerfanos.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-[0.9rem] text-gray-500">Bandeja vacía. Nada que revisar.</div>
      )}

      {/* Pantalla completa de una tarea (móvil siempre; escritorio al llegar por notificación) */}
      {tareaAbierta && (movil || abierta) && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f6f2ec] lg:bg-black/40 lg:p-6">
          <div className="min-h-full lg:mx-auto lg:max-w-[1100px]">
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-gray-200 bg-[#f6f2ec]/95 px-4 py-3 backdrop-blur lg:rounded-t-2xl">
              <button onClick={cerrar} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-gray-700 ring-1 ring-gray-200">
                ←
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.95rem] font-semibold">{tareaAbierta.centro?.nombre}</p>
                <p className="truncate text-[0.75rem] text-gray-500">{urg(tareaAbierta).etiqueta} · {tareaAbierta.urgencia_motivo ?? ""}</p>
              </div>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${urg(tareaAbierta).punto}`} />
            </div>
            <div className="p-3 lg:p-0">
              <TarjetaTarea key={`${tareaAbierta.id}:${tareaAbierta.borrador_texto ?? ""}`} t={tareaAbierta} prueba={prueba} accion={accion} alTerminar={alTerminar} guiones={guiones} avisoGuiones={avisoGuiones} movil />
            </div>
          </div>
        </div>
      )}

      {movil ? (
        <ListaMovil calientes={calientes} resto={resto} abrir={(id) => setAbierta(id)} />
      ) : (
        <>
          {calientes.length > 0 && (
            <section>
              <h2 className="mb-2 text-[0.95rem] font-semibold">Te toca a ti · {calientes.length}</h2>
              <p className="mb-3 text-[0.8rem] text-gray-500">Lo que el sistema nunca hará solo: leads calientes, llamadas, conversaciones abiertas y casos delicados. El borrador es solo una propuesta.</p>
              <div className="space-y-4">
                {calientes.map((t) => (
                  <TarjetaTarea key={`${t.id}:${t.borrador_texto ?? ""}`} t={t} prueba={prueba} accion={accion} alTerminar={alTerminar} guiones={guiones} avisoGuiones={avisoGuiones} />
                ))}
              </div>
            </section>
          )}

          {resto.length > 0 && (
            <section>
              <h2 className="mb-3 text-[0.95rem] font-semibold">Respuestas por revisar · {resto.length}</h2>
              <div className="space-y-4">
                {resto.map((t) => (
                  <TarjetaTarea key={`${t.id}:${t.borrador_texto ?? ""}`} t={t} prueba={prueba} accion={accion} alTerminar={alTerminar} guiones={guiones} avisoGuiones={avisoGuiones} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <Notificaciones headers={headers} />

      {datos.errores.length > 0 && (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-[0.82rem] text-red-900">
          <p className="font-medium">Correos que la IA no ha podido procesar (3 intentos)</p>
          <p className="mb-2 text-red-800/80">Suele ser una respuesta mal formada de la IA. Desde el 2-11 se corrige sola; si alguno sigue aquí, dale a Reintentar.</p>
          {datos.errores.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-red-200 py-1.5">
              <span className="min-w-0">
                <b>{e.asunto}</b>{e.de ? ` · ${e.de}` : ""}
                <span className="block truncate text-[0.75rem] text-red-800/70">{e.error}</span>
              </span>
              <button
                onClick={async () => { await accion({ accion: "reintentar_mensaje", mensaje_id: e.id }).catch(() => null); await cargar(); }}
                className="shrink-0 rounded-full border border-red-300 bg-white px-3 py-1 text-[0.78rem]"
              >
                Reintentar
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function TarjetaTarea({ t, prueba, accion, alTerminar, guiones, avisoGuiones, movil = false }: { t: Tarea; prueba: boolean; accion: (b: Record<string, unknown>) => Promise<unknown>; alTerminar: () => void; movil?: boolean } & GuionesProps) {
  const [asunto, setAsunto] = useState(t.borrador_asunto ?? "");
  const [texto, setTexto] = useState(t.borrador_texto ?? "");
  const [para, setPara] = useState(t.destinatario ?? "");
  const [dossier, setDossier] = useState(t.adjuntar_dossier);
  const [idiomaDossier, setIdiomaDossier] = useState<"es" | "eu">(t.idioma);
  const [motivo, setMotivo] = useState("");
  const [instruccion, setInstruccion] = useState("");
  const [verOriginal, setVerOriginal] = useState(!movil);
  const [opcion, setOpcion] = useState<"a" | "b">("a");
  const [crm, setCrm] = useState<FormCrm>(() => formCrmInicial(t.cambios_crm, t.tipo === "localizar_correo" ? t.tipo : undefined));
  const alt = t.contexto?.alternativa ?? null;
  const wa = t.contexto?.whatsapp ?? null;
  const [textoWa, setTextoWa] = useState(wa?.texto ?? "");

  // Guion de llamada dentro de la tarjeta (el mismo componente y los mismos textos que CRM › Llamadas).
  // Solo en tarjetas cuya acción es llamar: la de llamada y los seguimientos cuya ficha pide llamada.
  // «Al colgar» NO guarda en la ficha: rellena «Qué se apunta en el CRM» y Alain pulsa Aplicar.
  const [guionVisible, setGuionVisible] = useState(false);
  const [extras, setExtras] = useState<Record<string, unknown>>({});
  const [rellenado, setRellenado] = useState(false);
  const [avisoRelleno, setAvisoRelleno] = useState("");
  const c0 = t.centro;
  // Tarjeta de llamada: el guion lo marca el estado de la ficha. Seguimientos por correo: solo si la ficha pide llamar.
  const estadoProxima = c0 ? { estado: c0.estado, proxima_accion: c0.proxima_accion ?? null } : null;
  const claveGuion =
    c0 && estadoProxima && c0.tipo !== "ayuntamiento"
      ? t.tipo === "llamada_alain"
        ? guionParaTarjetaLlamada(estadoProxima)
        : ["seguimiento_dossier", "seguimiento_conversacion"].includes(t.tipo)
          ? guionPara(estadoProxima)
          : null
      : null;
  const guion = claveGuion?.destacado ? claveGuion : null;

  function rellenarDesdeGuion(cambiosLlamada: Record<string, unknown>, registro: string) {
    const txt = (v: unknown) => (typeof v === "string" ? v : "");
    setCrm((f) => ({
      ...f,
      estado: txt(cambiosLlamada.estado),
      proxima_accion: txt(cambiosLlamada.proxima_accion),
      fecha_proxima_accion: txt(cambiosLlamada.fecha_proxima_accion),
      nota: registro,
      nombre: txt(cambiosLlamada.responsable),
      cargo: txt(cambiosLlamada.responsable_cargo),
      email: txt(cambiosLlamada.responsable_email),
      telefono: "",
      responsable: true,
    }));
    // Lo que el CRM también escribe y «Qué se apunta» no tiene como campo: viaja aparte y se enseña debajo.
    setExtras(Object.fromEntries((["intentos_llamada", "calendario_abierto", "via", "ampa_email"] as const).filter((k) => cambiosLlamada[k] !== undefined && cambiosLlamada[k] !== null).map((k) => [k, cambiosLlamada[k]])));
    setRellenado(true);
    // En «Qué se apunta» un campo vacío significa «no tocar»: no se puede borrar la próxima acción desde aquí.
    setAvisoRelleno(
      cambiosLlamada.proxima_accion === null && c0?.proxima_accion
        ? `Este resultado en el CRM quita la próxima acción; desde la tarjeta no se puede: la ficha conservará «${c0.proxima_accion}». Quítala en la ficha si hace falta.`
        : ""
    );
  }
  // Lo que se manda al servidor: el formulario + los extras de la llamada.
  const cambiosEnvio = () => ({ ...cambiosDeForm(crm), ...extras });
  const textoExtras = [
    extras.intentos_llamada ? `intentos de llamada → ${extras.intentos_llamada}` : "",
    extras.calendario_abierto ? `calendario abierto → ${extras.calendario_abierto}` : "",
    extras.via ? `vía → ${extras.via}` : "",
    extras.ampa_email ? `correo del AMPA → ${extras.ampa_email}` : "",
  ].filter(Boolean).join(" · ");

  function elegir(o: "a" | "b") {
    setOpcion(o);
    if (o === "a") {
      setAsunto(t.borrador_asunto ?? "");
      setTexto(t.borrador_texto ?? "");
      setDossier(t.adjuntar_dossier);
    } else if (alt) {
      setAsunto(alt.asunto || t.borrador_asunto || "");
      setTexto(alt.cuerpo);
      setDossier(alt.adjuntar_dossier);
    }
  }
  const [ocupado, setOcupado] = useState("");
  const [mensaje, setMensaje] = useState("");
  // Motivo de «Descartar» en la propia tarjeta (prompt() no funciona en el panel de la app de escritorio).
  const [pidiendoMotivo, setPidiendoMotivo] = useState(false);
  const [pidiendoNoContactar, setPidiendoNoContactar] = useState(false);

  const base = opcion === "b" && alt ? { asunto: alt.asunto || t.borrador_asunto || "", texto: alt.cuerpo } : { asunto: t.borrador_asunto ?? "", texto: t.borrador_texto ?? "" };
  const editado = texto.trim() !== base.texto.trim() || asunto.trim() !== base.asunto.trim();
  const conRespuesta = !!t.borrador_texto;
  const programada = !!t.contexto?.programada;
  const cambios = Object.entries(t.cambios_crm ?? {}).filter(([k]) => k !== "contacto_nuevo");
  const persona = t.cambios_crm?.contacto_nuevo as { nombre?: string; email?: string } | undefined;

  async function hacer(nombre: string, body: Record<string, unknown>) {
    setOcupado(nombre);
    setMensaje("");
    try {
      const r = (await accion(body)) as { prueba?: boolean; enviado_a?: string; smtp?: string; aviso?: string };
      if (r?.prueba) setMensaje(`Prueba enviada a ${r.enviado_a}. Revisa tu correo (también Spam); la tarea sigue aquí. Servidor: ${r.smtp || "sin respuesta"}`);
      else if (r?.aviso) setMensaje(r.aviso);
      else alTerminar();
    } catch (e) {
      const err = e as Error & { duplicado?: boolean };
      // Ya salió un correo a este centro hace poco: solo se manda otro si Alain lo confirma.
      if (err.duplicado && body.accion === "enviar" && (await confirmar(`${err.message}\n\n¿Quieres enviar este otro igualmente?`, { aceptar: "Enviar otro", peligro: false }))) {
        await hacer(nombre, { ...body, confirmar_duplicado: true });
        return;
      }
      setMensaje(`Error: ${err.message}`);
    } finally {
      setOcupado("");
    }
  }

  return (
    <article className={`rounded-2xl border border-l-4 bg-white ${urg(t).borde} ${t.nivel === "C" ? "border-[#E8A33D]" : "border-gray-200"} ${urg(t).borde}`}>
      <header className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-5 py-3">
        <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-medium ${urg(t).chip}`} title={t.urgencia_motivo ?? ""}>{urg(t).etiqueta}</span>
        <span className="text-[0.95rem] font-semibold">{t.centro?.nombre ?? "¿Centro?"}</span>
        <span className="text-[0.78rem] text-gray-500">{t.centro?.localidad} · {t.centro?.estado}</span>
        <span className="ml-auto rounded-full bg-gray-100 px-2.5 py-0.5 text-[0.75rem]">
          {ETIQUETA[t.contexto?.clasificacion ?? ""] ?? t.contexto?.clasificacion}
          {typeof t.contexto?.confianza === "number" && t.contexto.confianza < 0.8 ? ` · dudoso (${Math.round(t.contexto.confianza * 100)}%)` : ""}
        </span>
      </header>

      <div className={`grid gap-0 ${movil ? "" : "lg:grid-cols-2"}`}>
        {/* Lo que ha llegado */}
        <div className="border-b border-gray-100 p-5 lg:border-b-0 lg:border-r">
          {programada ? (
            <>
              <p className="mb-2 text-[0.78rem] font-medium uppercase text-gray-400">Toca por fecha</p>
              <p className="text-[0.95rem] font-medium">{wa ? "💬 WhatsApp" : ETIQUETA[t.tipo] ?? t.tipo}</p>
              <p className="mt-1 text-[0.82rem] text-gray-600">No ha llegado ningún correo: lo marca el Flujo según el estado de la ficha y su fecha de próxima acción.</p>
            </>
          ) : (
            <>
              <button onClick={() => setVerOriginal(!verOriginal)} className="mb-2 text-[0.78rem] font-medium uppercase text-gray-400">
                Ha llegado {verOriginal ? "▾" : "▸"}
              </button>
              <p className="text-[0.82rem] text-gray-600">
                {t.entrante?.de} · {fechaHora(t.entrante?.fecha ?? null)}
              </p>
              <p className="mb-2 text-[0.85rem] font-medium">{t.entrante?.asunto}</p>
              {verOriginal && <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap font-sans text-[0.85rem] text-gray-800">{(t.entrante?.texto ?? "").trim()}</pre>}
            </>
          )}
          {t.contexto?.resumen && <p className="mt-3 text-[0.8rem] text-gray-500">Resumen: {t.contexto.resumen}</p>}
          <UltimosMensajes ultimos={t.ultimos} omitirEntrante={!programada && !!t.entrante?.texto} />
        </div>

        {/* Lo que se propone */}
        <div className="p-5">
          {t.nota_para_alain && <p className="mb-3 bg-amber-50 px-3 py-2 text-[0.82rem] text-amber-900">⚑ {t.nota_para_alain}</p>}
          {t.pista_ayto && t.centro?.tipo !== "ayuntamiento" && (
            <p className="mb-3 bg-sky-50 px-3 py-2 text-[0.82rem] text-sky-900">🏛️ Recado de {t.pista_ayto.ayuntamiento}: {t.pista_ayto.texto}</p>
          )}
          {t.centro?.tipo === "ayuntamiento" && (
            <PistaParaCentros
              actual={t.pista_ayto?.texto ?? null}
              sugerida={t.contexto?.resumen ?? ""}
              ocupado={ocupado === "pista"}
              deshabilitado={prueba}
              onGuardar={(txt) => hacer("pista", { accion: "pista_centros", centro_id: t.centro?.id, texto: txt })}
            />
          )}
          {(t.contexto?.faltan_datos?.length ?? 0) > 0 && (
            <div className="mb-3">
              <CajaFaltanDatos faltan={t.contexto?.faltan_datos} ocupado={ocupado === "completar"} onGuardar={(clave, txt) => hacer("completar", { accion: "completar", id: t.id, clave, texto: txt })} />
            </div>
          )}

          {conRespuesta && alt && (
            <div className="mb-3 flex gap-1 rounded-lg bg-gray-100 p-1 text-[0.8rem]">
              {(["a", "b"] as const).map((o) => (
                <button
                  key={o}
                  onClick={() => elegir(o)}
                  className={`flex-1 rounded-md px-3 py-1.5 ${opcion === o ? "bg-white font-medium text-gray-900 shadow-sm" : "text-gray-600"}`}
                >
                  {o === "a" ? `A · ${t.contexto?.etiqueta_principal ?? "Propuesta"}` : `B · ${alt.etiqueta}`}
                </button>
              ))}
            </div>
          )}
          {conRespuesta ? (
            <>
              <label className="block text-[0.75rem] text-gray-500">
                Para
                <input value={para} onChange={(e) => setPara(e.target.value)} className="mt-0.5 w-full border border-gray-300 px-2 py-1 text-[0.85rem] text-gray-900" />
              </label>
              <label className="mt-2 block text-[0.75rem] text-gray-500">
                Asunto
                <input value={asunto} onChange={(e) => setAsunto(e.target.value)} className="mt-0.5 w-full border border-gray-300 px-2 py-1 text-[0.85rem] text-gray-900" />
              </label>
              <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={Math.min(18, Math.max(8, texto.split("\n").length + 2))} className={`mt-2 w-full border border-gray-300 px-3 py-2 font-sans leading-relaxed text-gray-900 ${movil ? "text-[1rem]" : "text-[0.88rem]"}`} />
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[0.82rem]">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={dossier} onChange={(e) => setDossier(e.target.checked)} /> Adjuntar dossier
                </label>
                {dossier && (
                  <select value={idiomaDossier} onChange={(e) => setIdiomaDossier(e.target.value as "es" | "eu")} className="border border-gray-300 px-1.5 py-0.5">
                    <option value="eu">euskera</option>
                    <option value="es">castellano</option>
                  </select>
                )}
              </div>
              <VistaCorreo texto={texto} adjunto={dossier ? (idiomaDossier === "eu" ? "Dossierra - Arreta aro digitalean.pdf" : "Dossier - La atencion en la era digital.pdf") : null} />
              {editado && (
                <label className="mt-3 block text-[0.75rem] text-gray-500">
                  ¿Por qué lo cambias? (una frase; así aprende)
                  <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="p. ej. demasiado largo; no pidas el nº de grupos si ya lo han dicho" className="mt-0.5 w-full border border-gray-300 px-2 py-1 text-[0.85rem] text-gray-900" />
                </label>
              )}
            </>
          ) : wa ? (
            <div>
              <p className="text-[0.85rem] text-gray-700">1. Repasa el mensaje y ábrelo en WhatsApp. 2. Cuando lo hayas enviado, pulsa «Ya lo he enviado».</p>
              <textarea value={textoWa} onChange={(e) => setTextoWa(e.target.value)} rows={6} className={`mt-2 w-full border border-gray-300 px-3 py-2 font-sans leading-relaxed text-gray-900 ${movil ? "text-[1rem]" : "text-[0.88rem]"}`} />
              <a href={`https://wa.me/${wa.telefono}?text=${encodeURIComponent(textoWa)}`} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-full bg-[#0F2240] px-4 py-2 text-[0.85rem] font-medium text-white">
                Abrir WhatsApp{wa.nombre ? ` con ${wa.nombre}` : ""}
              </a>
            </div>
          ) : (
            <p className="text-[0.85rem] text-gray-700">
              {t.tipo === "llamada_alain" ? "Esto es una llamada tuya. Cuando la hagas, apunta el resultado abajo y pulsa Aplicar." : "No hace falta responder. Solo se propone actualizar la ficha."}
            </p>
          )}

          {guion && c0 && (
            <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                <button
                  onClick={() => setGuionVisible(!guionVisible)}
                  className={`rounded-full px-3 py-1 text-[0.8rem] ring-1 ${guionVisible ? "bg-white text-gray-700 ring-gray-300" : "bg-[#0F2240] text-white ring-[#0F2240]"}`}
                >
                  📞 {guionVisible ? "Cerrar guion" : "Ver guion"}
                </button>
                <span className="text-[0.78rem] text-gray-500">{TITULOS_GUION[guion.clave]}</span>
                {c0.telefono ? (
                  <a href={`tel:${c0.telefono.replace(/[^\d+]/g, "")}`} className="ml-auto rounded-full bg-[#0F2240] px-3 py-1 text-[0.85rem] font-medium text-white">
                    {c0.telefono}
                  </a>
                ) : (
                  <span className="ml-auto text-[0.78rem] text-amber-700">Sin teléfono en la ficha</span>
                )}
              </div>
              {guionVisible && (
                <GuionLlamada
                  centro={{ id: c0.id, nombre: c0.nombre, estado: c0.estado, euskera: c0.euskera, telefono: c0.telefono ?? null, responsable: c0.responsable, responsable_cargo: c0.responsable_cargo ?? null, intentos_llamada: c0.intentos_llamada ?? null, fecha_ultimo_contacto: c0.fecha_ultimo_contacto ?? null }}
                  clave={guion.clave}
                  guiones={guiones}
                  avisoGuiones={avisoGuiones}
                  registro={null}
                  onRellenar={rellenarDesdeGuion}
                />
              )}
            </div>
          )}

          <EditorCrm f={crm} setF={setCrm} estados={ESTADOS} estadoActual={t.centro?.estado} responsableActual={t.centro?.responsable} abierto={cambios.length > 0 || !!persona?.email || rellenado || t.tipo === "localizar_correo"} />
          {textoExtras && <p className="mt-1 text-[0.75rem] text-gray-600">También se apuntará: {textoExtras}</p>}
          {avisoRelleno && <p className="mt-1 text-[0.75rem] text-amber-800">{avisoRelleno}</p>}
          {prueba && <p className="mt-1 text-[0.75rem] text-amber-800">Modo prueba: los cambios de CRM no se aplican.</p>}

          <div className={`mt-4 flex flex-wrap gap-2 ${movil ? "sticky bottom-0 -mx-5 -mb-5 border-t border-gray-100 bg-white px-5 py-3 [&>button]:min-h-[44px] [&>button]:flex-1" : ""}`}>
            {conRespuesta ? (
              <button
                onClick={() => hacer("enviar", { accion: "enviar", id: t.id, asunto, texto, destinatario: para, adjuntar_dossier: dossier, dossier_idioma: idiomaDossier, motivo, opcion: alt ? opcion : null, cambios: cambiosEnvio() })}
                disabled={!!ocupado || (editado && !motivo.trim())}
                title={editado && !motivo.trim() ? "Escribe por qué lo cambias" : ""}
                className="bg-[#1a1a1a] px-4 py-2 text-[0.85rem] font-medium text-white disabled:opacity-40"
              >
                {ocupado === "enviar" ? "Enviando…" : prueba ? "Enviar (prueba, a ti)" : "Enviar"}
              </button>
            ) : (
              <button onClick={() => hacer("aplicar", { accion: "aplicar", id: t.id, cambios: cambiosEnvio() })} disabled={!!ocupado || prueba} className="bg-[#1a1a1a] px-4 py-2 text-[0.85rem] font-medium text-white disabled:opacity-40">
                {prueba ? "Aplicar (desactiva el modo prueba)" : wa ? "Ya lo he enviado" : "Aplicar cambios"}
              </button>
            )}
            {conRespuesta && (
              <button
                onClick={() => hacer("aplicar", { accion: "aplicar", id: t.id, cambios: cambiosEnvio() })}
                disabled={!!ocupado || prueba}
                title={prueba ? "Desactiva el modo prueba para tocar el CRM" : "Apunta lo de «Qué se apunta en el CRM» y cierra la tarjeta sin enviar ningún correo"}
                className="px-4 py-2 text-[0.85rem] font-medium text-[#0F2240] ring-1 ring-[#0F2240]/40 disabled:opacity-40"
              >
                {ocupado === "aplicar" ? "Actualizando…" : "Solo actualizar la ficha (no envía)"}
              </button>
            )}
            <button
              onClick={() => setPidiendoMotivo(!pidiendoMotivo)}
              disabled={!!ocupado}
              className="px-4 py-2 text-[0.85rem] text-gray-600 ring-1 ring-gray-300 disabled:opacity-40"
            >
              Descartar
            </button>
            <button
              onClick={() => setPidiendoNoContactar(!pidiendoNoContactar)}
              disabled={!!ocupado}
              className="px-4 py-2 text-[0.85rem] text-gray-500 ring-1 ring-gray-200 disabled:opacity-40"
            >
              No quiere más mensajes
            </button>
          </div>
          {pidiendoNoContactar && (
            <PreguntaEnLinea
              pregunta="Pasa a 8 Perdido con «No contactar», se cierran sus tarjetas y ninguna vía le vuelve a escribir (se puede deshacer en «Últimos cambios»). ¿Qué dijo? (opcional)"
              boton="No contactar"
              ocupado={!!ocupado}
              onCancelar={() => setPidiendoNoContactar(false)}
              onAceptar={(m) => { setPidiendoNoContactar(false); hacer("no_contactar", { accion: "no_contactar", id: t.id, motivo: m }); }}
            />
          )}
          {pidiendoMotivo && (
            <PreguntaEnLinea
              pregunta="¿Por qué lo descartas? (opcional; ayuda a que aprenda)"
              boton="Descartar la tarjeta"
              ocupado={!!ocupado}
              onCancelar={() => setPidiendoMotivo(false)}
              onAceptar={(m) => { setPidiendoMotivo(false); hacer("descartar", { accion: "descartar", id: t.id, motivo: m }); }}
            />
          )}

          {!conRespuesta && (t.tipo === "revisar_correo" || t.tipo === "actualizar_crm") && (
            <div className="mt-3 flex gap-2">
              <input value={instruccion} onChange={(e) => setInstruccion(e.target.value)} placeholder="Qué decirle (opcional): …" className="min-w-0 flex-1 border border-gray-300 px-2 py-1 text-[0.82rem]" />
              <button onClick={() => hacer("regenerar", { accion: "redactar", id: t.id, instruccion })} disabled={!!ocupado} className="whitespace-nowrap px-3 py-1 text-[0.82rem] font-medium text-[#0F2240] ring-1 ring-[#0F2240]/40 disabled:opacity-40">
                {ocupado === "regenerar" ? "Redactando…" : "✍️ Redactar respuesta"}
              </button>
            </div>
          )}
          {conRespuesta && !programada && (
            <div className="mt-3 flex gap-2">
              <input value={instruccion} onChange={(e) => setInstruccion(e.target.value)} placeholder="Rehazlo así: …" className="min-w-0 flex-1 border border-gray-300 px-2 py-1 text-[0.82rem]" />
              <button onClick={() => hacer("regenerar", { accion: "regenerar", id: t.id, instruccion })} disabled={!!ocupado || !instruccion.trim()} className="px-3 py-1 text-[0.82rem] ring-1 ring-gray-300 disabled:opacity-40">
                {ocupado === "regenerar" ? "Rehaciendo…" : "Rehacer"}
              </button>
            </div>
          )}
          <AplazarTarea ocupado={!!ocupado} deshabilitado={prueba} titulo={prueba ? "Desactiva el modo prueba para tocar el CRM" : undefined} onAplazar={(fecha, motivo) => hacer("aplazar", { accion: "aplazar", id: t.id, fecha, motivo })} />
          {mensaje && <p className="mt-3 text-[0.82rem] text-gray-800">{mensaje}</p>}
        </div>
      </div>
    </article>
  );
}

/**
 * Tarjeta de ayuntamiento: «Guardar para los centros». Lo que dice el ayuntamiento y sirve para sus
 * centros (p. ej. "la ayuda la piden los centros") queda en su ficha y en el Registro de cada centro
 * del municipio, y sale en sus tarjetas (lib/ayto-municipio.ts). No cierra la tarjeta.
 */
function PistaParaCentros({ actual, sugerida, ocupado, deshabilitado, onGuardar }: { actual: string | null; sugerida: string; ocupado: boolean; deshabilitado: boolean; onGuardar: (texto: string) => void }) {
  const [abierta, setAbierta] = useState(false);
  const [texto, setTexto] = useState(actual ?? sugerida);
  return (
    <div className="mb-3 text-[0.82rem]">
      {actual && <p className="mb-1 bg-sky-50 px-3 py-2 text-sky-900">🏛️ Pista para los centros: {actual}</p>}
      {!abierta ? (
        <button onClick={() => setAbierta(true)} disabled={deshabilitado} title={deshabilitado ? "Desactiva el modo prueba para tocar el CRM" : "Lo que dice el ayuntamiento y sirve para escribir a sus centros"} className="px-3 py-1 text-[#0F2240] ring-1 ring-[#0F2240]/40 disabled:opacity-40">
          {actual ? "Cambiar la pista para los centros" : "Guardar para los centros"}
        </button>
      ) : (
        <div className="space-y-2 rounded-lg bg-sky-50/60 p-3">
          <p className="text-gray-600">Qué tienen que saber sus centros (se copia en el Registro de cada centro del municipio y sale en sus tarjetas):</p>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} className="w-full rounded border border-gray-300 p-2" />
          <div className="flex gap-2">
            <button onClick={() => onGuardar(texto)} disabled={ocupado || texto.trim().length < 5} className="bg-[#1a1a1a] px-3 py-1 text-white disabled:opacity-40">
              {ocupado ? "Guardando…" : "Guardar para los centros"}
            </button>
            <button onClick={() => setAbierta(false)} className="px-3 py-1 text-gray-600 ring-1 ring-gray-300">Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Huerfano({ h, centros, accion, alTerminar }: { h: Huerfano; centros: { id: string; nombre: string }[]; accion: (b: Record<string, unknown>) => Promise<unknown>; alTerminar: () => void }) {
  const [filtro, setFiltro] = useState("");
  const [centro, setCentro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const opciones = filtro.trim() ? centros.filter((c) => c.nombre.toLowerCase().includes(filtro.trim().toLowerCase())).slice(0, 30) : [];

  async function hacer(body: Record<string, unknown>) {
    setOcupado(true);
    try {
      await accion(body);
      alTerminar();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 text-[0.85rem]">
      <p className="text-gray-600">{h.de} · {fechaHora(h.fecha)}</p>
      <p className="font-medium">{h.asunto}</p>
      <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-gray-700">{h.texto ? h.texto.slice(0, 400) : <span className="text-gray-400">(el texto llega en la próxima lectura del buzón)</span>}</p>
      {h.rescatado && <p className="mt-1 text-[0.78rem] text-amber-700">Rescatado de días atrás: puede que ya lo atendieras. «Solo asociar» lo cuelga de la ficha sin crear tarjeta.</p>}
      {(h.candidatos ?? []).length > 0 && (
        <div className="mt-3 space-y-1.5">
          {(h.candidatos ?? []).map((c) => (
            <div key={c.centro_id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1"><span className="font-medium">{c.nombre}</span> <span className="text-[0.78rem] text-gray-500">· {c.motivo}</span></span>
              <button onClick={() => hacer({ accion: "asignar", mensaje_id: h.id, centro_id: c.centro_id })} disabled={ocupado} className="bg-[#1a1a1a] px-2.5 py-1 text-[0.8rem] text-white disabled:opacity-40">
                Asociar y procesar
              </button>
              <button onClick={() => hacer({ accion: "asignar", mensaje_id: h.id, centro_id: c.centro_id, procesar: false })} disabled={ocupado} className="px-2.5 py-1 text-[0.8rem] text-gray-700 ring-1 ring-gray-300 disabled:opacity-40">
                Solo asociar
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar centro…" className="border border-gray-300 px-2 py-1" />
        <select value={centro} onChange={(e) => setCentro(e.target.value)} className="max-w-[260px] border border-gray-300 px-2 py-1">
          <option value="">{opciones.length ? "Elige…" : "Escribe para buscar"}</option>
          {opciones.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
        <button onClick={() => hacer({ accion: "asignar", mensaje_id: h.id, centro_id: centro })} disabled={!centro || ocupado} className="bg-[#1a1a1a] px-3 py-1 text-white disabled:opacity-40">
          {ocupado ? "Procesando…" : "Asignar y procesar"}
        </button>
        <button onClick={() => hacer({ accion: "asignar", mensaje_id: h.id, centro_id: centro, procesar: false })} disabled={!centro || ocupado} className="px-3 py-1 text-gray-700 ring-1 ring-gray-300 disabled:opacity-40">
          Solo asociar
        </button>
        <button onClick={() => hacer({ accion: "ignorar", mensaje_id: h.id })} disabled={ocupado} className="px-3 py-1 text-gray-600 ring-1 ring-gray-300">
          No es de charlas
        </button>
      </div>
    </div>
  );
}

// Sonido corto (dos notas) y notificación del sistema al terminar. Sin
// archivos de audio: se genera con Web Audio. Si el navegador no deja,
// no pasa nada.
function avisarFin(titulo: string, cuerpo: string) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {}
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
      new Notification(titulo, { body: cuerpo.slice(0, 180) });
    }
  } catch {}
  try {
    const original = document.title;
    if (document.visibilityState !== "visible") {
      document.title = `✓ ${titulo}`;
      const volver = () => {
        document.title = original;
        document.removeEventListener("visibilitychange", volver);
      };
      document.addEventListener("visibilitychange", volver);
    }
  } catch {}
}

function ListaMovil({ calientes, resto, abrir }: { calientes: Tarea[]; resto: Tarea[]; abrir: (id: string) => void }) {
  const Fila = ({ t }: { t: Tarea }) => (
    <button onClick={() => abrir(t.id)} className={`flex w-full items-start gap-3 border-l-4 bg-white px-4 py-3 text-left ${urg(t).borde}`}>
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${urg(t).punto}`} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[0.95rem] font-semibold">{t.centro?.nombre ?? "¿Centro?"}</span>
          <span className="shrink-0 text-[0.72rem] text-gray-500">{urg(t).etiqueta}</span>
        </span>
        <span className="block truncate text-[0.8rem] text-gray-600">{ETIQUETA[t.contexto?.clasificacion ?? t.tipo] ?? t.tipo}{t.urgencia_motivo ? ` · ${t.urgencia_motivo}` : ""}</span>
        {t.contexto?.resumen && <span className="mt-0.5 line-clamp-2 block text-[0.8rem] text-gray-500">{t.contexto.resumen}</span>}
      </span>
      <span className="mt-1 text-gray-400">›</span>
    </button>
  );
  return (
    <div className="space-y-4">
      {calientes.length > 0 && (
        <section>
          <h2 className="mb-2 text-[0.85rem] font-semibold uppercase tracking-wide text-gray-500">Te toca a ti · {calientes.length}</h2>
          <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200">
            {calientes.map((t) => <Fila key={t.id} t={t} />)}
          </div>
        </section>
      )}
      {resto.length > 0 && (
        <section>
          <h2 className="mb-2 text-[0.85rem] font-semibold uppercase tracking-wide text-gray-500">Borradores para enviar · {resto.length}</h2>
          <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200">
            {resto.map((t) => <Fila key={t.id} t={t} />)}
          </div>
        </section>
      )}
    </div>
  );
}

// Notificaciones push en este dispositivo (la app instalada en el móvil, o el
// navegador del Mac). En iPhone solo funcionan desde la app añadida a la
// pantalla de inicio; desde Safari a secas no aparece el botón.
function Notificaciones({ headers }: { headers: () => Record<string, string> }) {
  const [estado, setEstado] = useState<"cargando" | "no_soportado" | "sin_claves" | "activas" | "inactivas" | "denegadas">("cargando");
  const [dispositivos, setDispositivos] = useState(0);
  const [clave, setClave] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");
  const esIphone = typeof navigator !== "undefined" && /iPhone|iPad/.test(navigator.userAgent);
  const instalada = typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/admin/charlas/push", { headers: headers() });
        const d = await r.json();
        setDispositivos(d.dispositivos ?? 0);
        setClave(d.clave_publica);
        if (!d.clave_publica) return setEstado("sin_claves");
        if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setEstado("no_soportado");
        if (Notification.permission === "denied") return setEstado("denegadas");
        const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" });
        const sub = await reg.pushManager.getSubscription();
        setEstado(sub ? "activas" : "inactivas");
      } catch {
        setEstado("no_soportado");
      }
    })();
  }, [headers]);

  async function activar() {
    if (!clave) return;
    setOcupado(true);
    setMsg("");
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado("denegadas");
        return;
      }
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
      const r = await fetch("/api/admin/charlas/push", { method: "POST", headers: headers(), body: JSON.stringify({ suscripcion: sub.toJSON(), dispositivo: navigator.userAgent.slice(0, 120) }) });
      if (!r.ok) throw new Error((await r.json()).error || "Error");
      setEstado("activas");
      setDispositivos((n) => n + 1);
      setMsg("Activadas en este dispositivo.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/admin");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/admin/charlas/push", { method: "DELETE", headers: headers(), body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setEstado("inactivas");
      setDispositivos((n) => Math.max(0, n - 1));
    } finally {
      setOcupado(false);
    }
  }

  async function probar() {
    setOcupado(true);
    setMsg("");
    try {
      const r = await fetch("/api/admin/charlas/push", { method: "PUT", headers: headers() });
      const d = await r.json();
      setMsg(d.error ? `Error: ${d.error}` : `Prueba enviada a ${d.enviados} dispositivo(s).`);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 text-[0.85rem]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-medium">Notificaciones al móvil</span>
        <span className="text-gray-500">{dispositivos} dispositivo{dispositivos === 1 ? "" : "s"} suscrito{dispositivos === 1 ? "" : "s"}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          {estado === "inactivas" && (
            <button onClick={activar} disabled={ocupado} className="bg-[#0F2240] px-3 py-1.5 font-medium text-white disabled:opacity-50">
              Activar en este dispositivo
            </button>
          )}
          {estado === "activas" && (
            <>
              <button onClick={probar} disabled={ocupado} className="px-3 py-1.5 ring-1 ring-gray-300 disabled:opacity-50">Enviar prueba</button>
              <button onClick={desactivar} disabled={ocupado} className="px-3 py-1.5 text-gray-600 ring-1 ring-gray-300 disabled:opacity-50">Desactivar aquí</button>
            </>
          )}
        </span>
      </div>
      {estado === "sin_claves" && <p className="mt-2 text-amber-800">Faltan las claves VAPID en Vercel (VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY).</p>}
      {estado === "denegadas" && <p className="mt-2 text-amber-800">Este navegador tiene las notificaciones bloqueadas para el panel. Se cambia en los ajustes del navegador o del sistema.</p>}
      {estado === "no_soportado" && esIphone && !instalada && (
        <p className="mt-2 text-gray-600">
          En iPhone las notificaciones solo funcionan con el panel instalado como app: en Safari, botón <strong>Compartir</strong> → <strong>Añadir a pantalla de inicio</strong>. Luego ábrelo desde ese icono y vuelve aquí.
        </p>
      )}
      {estado === "no_soportado" && !esIphone && <p className="mt-2 text-gray-600">Este navegador no admite notificaciones push.</p>}
      {msg && <p className="mt-2 text-gray-800">{msg}</p>}
    </section>
  );
}
