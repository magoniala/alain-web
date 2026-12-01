"use client";

import { useCallback, useEffect, useState } from "react";
import { PropuestaCard, type Propuesta } from "../charlas/Aprendizajes";
import type { PanelAprendizajeMagia } from "@/lib/crm-aprendizaje";

// Aprendizajes del carril MAGIA (misma UX que charlas/Aprendizajes.tsx).
// 1. Propuestas de regla que salen de tus correcciones: editar, aprobar, descartar.
// 2. Reglas vigentes: lo que lee la IA de magia antes de escribir.
// 3. Por tipo de mensaje, racha de envíos sin corrección.
// Vías F1 (1-12-2026): las reglas van en comunes + una lista por vía, cada propuesta
// lleva su vía (se puede cambiar antes de aprobar) y las rachas se ven por vía; las
// agencias son el público «agencia» de Empresas.

type PropuestaMagia = Propuesta & { via?: string | null; regla_origen?: number | null };
type Datos = Omit<PanelAprendizajeMagia, "propuestas"> & { propuestas: PropuestaMagia[] };
type Stat = Datos["stats"][number];

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const ETIQUETA: Record<string, string> = {
  reactivacion: "Reactivación", recordatorio_1: "Recordatorio 1", recordatorio_2: "Recordatorio 2", recuperacion: "Recuperación", check_in: "Check-in", primer_contacto: "Primer contacto", propuesta: "Propuesta", seguimiento: "Seguimiento", cierre: "Cierre suave",
  agencia_1a: "Primer mail · 1A (formato)", agencia_1b: "Primer mail · 1B (a quién escribir)",
};
function nombreTipo(clave: string) {
  const t = clave.replace(/^(charlas|fiestas|empresas|entrenatzaile|software) · /, "").replace(/^agencia · /, "");
  if (t.startsWith("respuesta:")) return `Respuesta · ${t.slice(10).replace(/_/g, " ")}`;
  return ETIQUETA[t] ?? t.replace(/_/g, " ");
}
const fechaHora = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function resumenPasada(p: Datos["ultima_pasada"]) {
  if (!p?.fecha) return { texto: "todavía no se ha hecho ninguna", error: false };
  const cuando = fechaHora(p.fecha);
  if (p.error) return { texto: `${cuando} · falló: ${p.error}`, error: true };
  if (p.saltado) return { texto: `${cuando} · no propuso nada (${p.saltado})`, error: false };
  return { texto: `${cuando} · ${p.correcciones} correcciones leídas → ${p.propuestas} propuestas`, error: false };
}

export default function AprendizajesMagia() {
  const [d, setD] = useState<Datos | null>(null);
  const [reglas, setReglas] = useState("");
  const [editandoReglas, setEditandoReglas] = useState(false);
  const [ocupado, setOcupado] = useState("");
  const [msg, setMsg] = useState<{ texto: string; error?: boolean } | null>(null);
  const headers = useCallback(() => ({ "Content-Type": "application/json", "x-admin-password": sessionStorage.getItem("admin_pw") || "" }), []);
  const [manuales, setManuales] = useState<string[]>([]);
  const cargarManuales = useCallback(async () => {
    const a = await fetch("/api/admin/charlas/autoenvio", { headers: headers() });
    if (a.ok) setManuales(((await a.json()) as { manuales: string[] }).manuales ?? []);
  }, [headers]);
  useEffect(() => {
    cargarManuales();
  }, [cargarManuales]);
  async function alternarManual(tipo: string, manual: boolean) {
    await fetch("/api/admin/charlas/autoenvio", { method: "POST", headers: headers(), body: JSON.stringify({ carril: "magia", tipo, manual }) });
    // Un «manual» guardado antes de las vías (sin vía delante) vale para todas: al permitir el automático se quita también.
    const antigua = tipo.replace(/^(charlas|fiestas|empresas|entrenatzaile|software) · /, "");
    if (!manual && antigua !== tipo) await fetch("/api/admin/charlas/autoenvio", { method: "POST", headers: headers(), body: JSON.stringify({ carril: "magia", tipo: antigua, manual: false }) });
    await cargarManuales();
  }
  const [editandoVia, setEditandoVia] = useState<string>("");

  const cargar = useCallback(async () => {
    const r = await fetch("/api/admin/crm/aprendizaje", { headers: headers() });
    const j = await r.json();
    if (!r.ok) {
      setMsg({ texto: `Error al cargar: ${j.error ?? r.status}`, error: true });
      return;
    }
    setD(j as Datos);
    setReglas((j as Datos).reglas ?? "");
  }, [headers]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function accion(nombre: string, body: Record<string, unknown>) {
    setOcupado(nombre);
    setMsg(null);
    try {
      const r = await fetch("/api/admin/crm/aprendizaje", { method: "POST", headers: headers(), body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Error");
      if (nombre === "guardar") setEditandoReglas(false);
      if (nombre === "reparto") setMsg({ texto: j.propuestas ? `${j.propuestas} reglas comunes que parecen de una vía: revísalas abajo (puedes cambiar la vía o dejarlas comunes). ${j.comunes} se quedan comunes.` : `Nada que repartir: las ${j.comunes} reglas comunes valen para todas las vías (o ya tienen propuesta).` });
      if (nombre === "aprender")
        setMsg({ texto: j.propuestas ? `${j.correcciones} correcciones leídas → ${j.propuestas} propuestas nuevas, abajo.` : `Ninguna propuesta nueva: ${j.saltado ?? `${j.correcciones} correcciones leídas y ningún patrón que merezca regla`}.` });
      await cargar();
    } catch (e) {
      setMsg({ texto: `Error: ${(e as Error).message}`, error: true });
    } finally {
      setOcupado("");
    }
  }

  if (!d) return <p className="text-gray-500">{msg?.texto ?? "Cargando…"}</p>;

  const pendientes = d.propuestas.filter((p) => p.estado === "pendiente");
  const resueltas = d.propuestas.filter((p) => p.estado !== "pendiente").slice(0, 10);
  const pasada = resumenPasada(d.ultima_pasada);

  return (
    <div className="space-y-6">
      {d.avisos.length > 0 && <p className="rounded-xl bg-amber-50 px-4 py-2 text-[0.85rem] text-amber-900">{d.avisos.join(" · ")}</p>}

      {/* 1. Propuestas */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="mb-1 flex flex-wrap items-center gap-3">
          <h2 className="text-[1rem] font-semibold">Propuestas de regla · {pendientes.length}</h2>
          <button onClick={() => accion("reparto", { accion: "reparto" })} disabled={!!ocupado} title="Propone a qué vía va cada regla común actual; las validas una a una aquí abajo" className="ml-auto px-3 py-1.5 text-[0.85rem] ring-1 ring-gray-300 disabled:opacity-50">
            {ocupado === "reparto" ? "Repartiendo…" : "Proponer reparto por vía"}
          </button>
          <button onClick={() => accion("aprender", { accion: "aprender", dias: 14 })} disabled={!!ocupado} className="px-3 py-1.5 text-[0.85rem] ring-1 ring-gray-300 disabled:opacity-50">
            {ocupado === "aprender" ? "Analizando…" : "Analizar ahora (últimos 14 días)"}
          </button>
        </div>
        <p className="mb-3 text-[0.8rem] text-gray-500">
          Se analiza solo cada {DIAS[d.programada.dia] ?? "domingo"} a las {d.programada.hora}. Última pasada: <span className={pasada.error ? "text-red-700" : ""}>{pasada.texto}</span>.
          <br />
          Esta semana: {d.correcciones_7d.total} correcciones{d.correcciones_7d.sin_motivo ? `, ${d.correcciones_7d.sin_motivo} sin motivo (con motivo aprende más y antes)` : ""}.
        </p>
        {msg && <p className={`mb-3 rounded-lg px-3 py-2 text-[0.85rem] ${msg.error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>{msg.texto}</p>}
        {pendientes.length === 0 && <p className="text-[0.88rem] text-gray-500">Nada pendiente. Las propuestas salen de lo que corriges, eliges como opción B o descartas en la bandeja de magia.</p>}
        <div className="space-y-3">
          {pendientes.map((p) => (
            <PropuestaVia key={p.id} p={p} vias={d.vias} ocupado={!!ocupado} onAprobar={(texto, via) => accion("aprobar", { accion: "aprobar", id: p.id, texto, via })} onDescartar={() => accion("descartar", { accion: "descartar", id: p.id })} />
          ))}
        </div>
        {pendientes.length > 0 && <p className="mt-2 text-[0.78rem] text-gray-500">Puedes retocar el texto antes de aprobar. Lo que descartes no se vuelve a proponer.</p>}
        {resueltas.length > 0 && (
          <details className="mt-4 text-[0.82rem] text-gray-600">
            <summary className="cursor-pointer">Últimas resueltas ({resueltas.length})</summary>
            <ul className="mt-2 space-y-1">
              {resueltas.map((p) => (
                <li key={p.id}>
                  <span className={p.estado === "aprobada" ? "text-emerald-700" : "text-gray-400"}>{p.estado === "aprobada" ? "✓" : "✗"}</span> {p.regla}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* 2. Reglas vigentes */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="mb-2 flex items-center gap-3">
          <h2 className="text-[1rem] font-semibold">Reglas vigentes</h2>
          <span className="text-[0.8rem] text-gray-500">{d.reglas_actualizadas ? `actualizadas ${fechaHora(d.reglas_actualizadas)}` : ""}</span>
          <select value={editandoVia} onChange={(e) => { setEditandoVia(e.target.value); setEditandoReglas(false); }} className="ml-auto border border-gray-300 px-2 py-1 text-[0.82rem]">
            <option value="">Comunes (todas las vías)</option>
            {d.vias.map((v) => <option key={v.via} value={v.via}>{v.nombre}</option>)}
          </select>
          <button onClick={() => { setReglas(editandoVia ? d.reglas_por_via[editandoVia]?.texto ?? "" : d.reglas); setEditandoReglas(!editandoReglas); }} className="text-[0.82rem] text-[#0F2240] underline">
            {editandoReglas ? "Cancelar" : "Editar a mano"}
          </button>
        </div>
        <p className="mb-3 text-[0.8rem] text-gray-500">Lo que lee la IA de magia antes de escribir, con prioridad sobre los guiones: las comunes siempre y, además, las de la vía de la ficha. Lo que apruebas arriba se añade a la lista de su vía, numerado y fechado.</p>
        {editandoReglas ? (
          <>
            <textarea value={reglas} onChange={(e) => setReglas(e.target.value)} rows={14} className="w-full border border-gray-300 px-3 py-2 font-mono text-[0.82rem]" />
            <button onClick={() => accion("guardar", { accion: "guardar_reglas", texto: reglas, via: editandoVia || null })} disabled={!!ocupado || !reglas.trim()} className="mt-2 bg-[#1a1a1a] px-4 py-2 text-[0.85rem] text-white disabled:opacity-50">
              Guardar reglas {editandoVia ? `de ${d.vias.find((v) => v.via === editandoVia)?.nombre}` : "comunes"}
            </button>
          </>
        ) : editandoVia ? (
          <pre className="whitespace-pre-wrap font-sans text-[0.85rem] leading-relaxed text-gray-800">{d.reglas_por_via[editandoVia]?.texto || "(ninguna todavía en esta vía)"}</pre>
        ) : (
          <pre className="whitespace-pre-wrap font-sans text-[0.85rem] leading-relaxed text-gray-800">{d.reglas || "(ninguna todavía)"}</pre>
        )}
      </section>

      {/* 3. Rachas */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <h2 className="mb-1 text-[1rem] font-semibold">¿En qué tipos ya acierta?</h2>
        <p className="mb-3 text-[0.8rem] text-gray-500">
          Cuando un tipo lleva {d.racha_para_automatico} envíos seguidos sin corrección (editar o elegir la opción B rompe la racha; descartar no cuenta como envío), <strong>sale solo</strong> si es por correo (WhatsApp y llamadas siguen siendo tuyos). Nunca en modo prueba ni fuera de L-V de 9 a 18, ni lo que la IA marca para ti, ni tarjetas con dos versiones, ni conversaciones abiertas, ni si te han escrito después de preparar la tarjeta.
        </p>
        {d.vias
          .filter((v) => d.stats.some((s) => s.via === v.via))
          .map((v) => (
            <div key={v.via}>
              <Rachas titulo={v.nombre} filas={d.stats.filter((s) => s.via === v.via && s.segmento === "general")} meta={d.racha_por_via[v.via] ?? d.racha_para_automatico} manuales={manuales} onManual={alternarManual} />
              {d.stats.some((s) => s.via === v.via && s.segmento === "agencia") && (
                <Rachas titulo={`${v.nombre} · agencias de eventos`} nota="1A, 1B y el recordatorio son texto fijo del guion: si los corriges, lo que toca es cambiar el guion." filas={d.stats.filter((s) => s.via === v.via && s.segmento === "agencia")} meta={d.racha_por_via[v.via] ?? d.racha_para_automatico} manuales={manuales} onManual={alternarManual} />
              )}
            </div>
          ))}
        {d.stats.some((s) => !s.via) && (
          <>
            <Rachas titulo="Sin vía todavía (envíos de antes del relleno de vías)" filas={d.stats.filter((s) => !s.via && s.segmento === "general")} meta={d.racha_para_automatico} vacio="Todavía no hay envíos." manuales={manuales} onManual={alternarManual} />
            <Rachas titulo="Agencias de eventos (sin vía todavía)" nota="1A, 1B y el recordatorio son texto fijo del guion: si los corriges, lo que toca es cambiar el guion." filas={d.stats.filter((s) => !s.via && s.segmento === "agencia")} meta={d.racha_para_automatico} manuales={manuales} onManual={alternarManual} />
          </>
        )}
      </section>
    </div>
  );
}

function Rachas({ titulo, nota, filas, meta, vacio, manuales: lista, onManual }: { titulo: string; nota?: string; filas: Stat[]; meta: number; vacio?: string; manuales: string[]; onManual: (tipo: string, manual: boolean) => void }) {
  // Un tipo puesto en manual antes de las vías (sin vía delante) sigue en manual en todas.
  const manuales = { includes: (k: string) => lista.includes(k) || lista.includes(k.replace(/^magia:(charlas|fiestas|empresas|entrenatzaile|software) · /, "magia:")) };
  return (
    <div className="mt-4 first:mt-0">
      <h3 className="text-[0.8rem] font-medium uppercase tracking-wide text-gray-500">{titulo}</h3>
      {nota && <p className="text-[0.78rem] text-gray-500">{nota}</p>}
      {filas.length === 0 && vacio && <p className="mt-1 text-[0.88rem] text-gray-500">{vacio}</p>}
      <div className="divide-y divide-gray-100">
        {filas.map((s) => {
          const listo = s.racha_sin_editar >= meta;
          return (
            <div key={s.tipo} className="flex flex-wrap items-center gap-3 py-2 text-[0.85rem]">
              <span className="w-[240px] truncate font-medium">{nombreTipo(s.tipo)}</span>
              <span className="text-gray-500">{s.enviados ? `${s.enviados} enviados · ${Math.round((s.editados / s.enviados) * 100)} % corregidos` : "sin envíos"}</span>
              <span className="ml-auto flex items-center gap-2">
                <span className="h-2 w-[120px] overflow-hidden rounded bg-gray-100">
                  <span className={`block h-full ${listo ? "bg-emerald-500" : "bg-[#0F2240]"}`} style={{ width: `${Math.min(100, Math.round((s.racha_sin_editar / meta) * 100))}%` }} />
                </span>
                <span className={`w-[90px] text-right ${listo && !manuales.includes(`magia:${s.tipo}`) ? "font-medium text-emerald-700" : "text-gray-600"}`}>
                  {manuales.includes(`magia:${s.tipo}`) ? "Manual" : listo ? "Automático" : `${s.racha_sin_editar}/${meta}`}
                </span>
                <button onClick={() => onManual(s.tipo, !manuales.includes(`magia:${s.tipo}`))} className="w-[130px] text-right text-[0.78rem] text-[#C47800]">
                  {manuales.includes(`magia:${s.tipo}`) ? "Permitir automático" : "Dejar en manual"}
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PropuestaVia({ p, vias, ocupado, onAprobar, onDescartar }: { p: PropuestaMagia; vias: { via: string; nombre: string }[]; ocupado: boolean; onAprobar: (texto: string, via: string | null) => void; onDescartar: () => void }) {
  const [via, setVia] = useState<string>(p.via ?? "");
  return (
    <PropuestaCard
      p={p}
      ocupado={ocupado}
      onAprobar={(texto) => onAprobar(texto, via || null)}
      onDescartar={onDescartar}
      extra={
        <label className="mt-2 flex items-center gap-2 text-[0.8rem] text-gray-600">
          {p.regla_origen ? `Reparto · regla común n.º ${p.regla_origen} →` : "Vale para"}
          <select value={via} onChange={(e) => setVia(e.target.value)} className="border border-gray-300 bg-white px-2 py-1 text-[0.8rem]">
            <option value="">común (todas las vías)</option>
            {vias.map((v) => <option key={v.via} value={v.via}>{v.nombre}</option>)}
          </select>
        </label>
      }
    />
  );
}
