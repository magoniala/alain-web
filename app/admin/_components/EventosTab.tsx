"use client";

// Pestaña «Eventos» (23-11-2026): los eventos de magia con la checklist del
// protocolo. Los mensajes salen solos como tarjeta en la Bandeja de Magia en su
// fecha ideal; lo interno va a la nota diaria. Aquí se ve todo de un vistazo,
// se marca lo hecho o lo que no aplica y se crean los eventos nuevos.
// Desde el 4-12-2026, cada evento se puede editar entero (ficha del CRM incluida) y borrar.
// Lógica: lib/eventos.ts · reglas: lib/eventos-protocolo.ts.

import { useCallback, useEffect, useState } from "react";

const pw = () => sessionStorage.getItem("admin_pw") || "";

interface Paso {
  id: string;
  clave: string;
  tipo: "mensaje" | "interno";
  titulo: string;
  fecha_ideal: string;
  fecha_limite: string;
  estado: "pendiente" | "hecho" | "no_aplica";
  hecho_en: string | null;
  hecho_por: string | null;
  tarea_id: string | null;
  tarea_estado: string | null;
  aplazado_hasta: string | null;
  nota: string | null;
}
interface Evento {
  id: string;
  nombre: string;
  fecha_evento: string;
  estado_evento: string;
  tipo: string;
  cliente_ficha: string | null;
  frontmatter: Record<string, unknown>;
  ficha: { id: string; nombre: string; responsable: string | null; idioma: string | null } | null;
  espejado_en: string | null;
  pasos: Paso[];
}
interface Postventa {
  clave: string;
  nombre: string;
  fecha_evento: string;
  d1_tarea: string | null;
  d1_omitido: string | null;
  d30_tarea: string | null;
  d30_omitido: string | null;
}
interface Datos {
  hoy: string;
  eventos: Evento[];
  postventa: Postventa[];
  ganados_sin_evento: { id: string; nombre: string }[];
  ganados: Ganado[];
}
interface Ganado {
  id: string;
  nombre: string;
  responsable: string | null;
  con_evento: boolean;
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const corta = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso.slice(0, 10) + "T12:00:00Z");
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()}-${MESES[d.getUTCMonth()]}`;
};
const dias = (de: string, a: string) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(de + "T12:00:00Z")) / 86400000);
const nombreCorto = (n: string) => n.replace(/^\d{4}-\d{2}-\d{2}\s+/, "");
const txt = (v: unknown) => (v === null || v === undefined || v === false ? "" : String(v));
const esSesion = (n: string) => /·\s*Sesi[oó]n/i.test(n);
const tituloDe = (n: string) => /\s—\s(.+)$/.exec(n)?.[1]?.trim() ?? "";
const contactoDe = (g: { nombre: string; responsable: string | null }) => `${g.nombre}${g.responsable ? ` (${g.responsable})` : ""}`;

async function api(body?: Record<string, unknown>) {
  const res = await fetch("/api/admin/eventos", {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-admin-password": pw() },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error ?? `Error ${res.status}`);
  return d;
}

function colorPaso(p: Paso, hoy: string): [string, string] {
  if (p.estado === "hecho") return ["bg-emerald-500", `Hecho${p.hecho_en ? ` el ${corta(p.hecho_en)}` : ""}${p.hecho_por ? ` (${p.hecho_por})` : ""}`];
  if (p.estado === "no_aplica") return ["bg-gray-300", "No aplica"];
  if (hoy > p.fecha_limite) return ["bg-[#DC2626]", "Pasado el límite"];
  if (hoy === p.fecha_limite) return ["bg-[#DC2626]", "Hoy es el límite"];
  if (hoy >= p.fecha_ideal) return ["bg-[#E8A33D]", "Toca ya"];
  return ["bg-gray-200", "Por venir"];
}

export default function EventosTab() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [err, setErr] = useState("");
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState<null | { fichaId: string }>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setErr("");
    try {
      setDatos(await api());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    const url = new URL(window.location.href);
    const crear = url.searchParams.get("crear");
    if (crear !== null) {
      setForm({ fichaId: crear });
      // Que no se vuelva a abrir el formulario al cambiar de pestaña y volver.
      url.searchParams.delete("crear");
      window.history.replaceState(null, "", url.toString());
    }
  }, [cargar]);

  const hoy = datos?.hoy ?? new Date().toISOString().slice(0, 10);
  const proximos = (datos?.eventos ?? []).filter((e) => e.fecha_evento >= hoy);
  const pasados = (datos?.eventos ?? []).filter((e) => e.fecha_evento < hoy).reverse();
  // Un evento pasado con post-evento abierto sale siempre; el resto, solo los últimos 60 días y plegados.
  const sinCerrar = pasados.filter((e) => faltaPost(e).length > 0);
  const cerrados = pasados.filter((e) => !faltaPost(e).length && dias(e.fecha_evento, hoy) <= 60);
  const vencidos = proximos.flatMap((e) => e.pasos.filter((p) => p.estado === "pendiente" && hoy >= p.fecha_limite)).length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="max-w-[640px] text-[0.85rem] text-gray-500">Los pasos del protocolo salen solos: los mensajes, como tarjeta en la Bandeja de Magia en su fecha ideal; la preparación, en la nota diaria. El día límite llega un aviso al móvil.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={cargar} className="px-3 py-2 text-[0.85rem] text-gray-700 ring-1 ring-gray-300">{cargando ? "Cargando…" : "Actualizar"}</button>
          <button onClick={() => setForm({ fichaId: "" })} className="bg-[#0F2240] px-4 py-2 text-[0.85rem] font-medium text-white">+ Crear evento</button>
        </div>
      </header>
      {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-[0.85rem] text-red-800">{err}</p>}

      {!!datos?.ganados_sin_evento.length && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-[0.85rem] font-medium text-amber-900">Clientes ganados sin evento creado</p>
          <p className="text-[0.8rem] text-amber-800">Sin evento no sale ningún aviso del protocolo.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {datos.ganados_sin_evento.map((f) => (
              <button key={f.id} onClick={() => setForm({ fichaId: f.id })} className="rounded-full bg-white px-3 py-1 text-[0.8rem] text-amber-900 ring-1 ring-amber-300">📅 {f.nombre} → Crear evento</button>
            ))}
          </div>
        </div>
      )}

      {form && datos && <FormEvento fichaInicial={form.fichaId} ganados={datos.ganados ?? []} onCerrar={() => setForm(null)} onCreado={() => { setForm(null); cargar(); }} />}

      {vencidos > 0 && <p className="rounded-xl bg-red-50 px-3 py-2 text-[0.85rem] text-red-800">⚠ {vencidos} {vencidos === 1 ? "paso con el límite hoy o pasado" : "pasos con el límite hoy o pasado"}.</p>}

      <section className="space-y-3">
        <h2 className="text-[0.8rem] font-semibold uppercase tracking-wide text-gray-500">Próximos · {proximos.length}</h2>
        {!cargando && !proximos.length && <p className="text-[0.85rem] text-gray-500">No hay eventos próximos. Los del vault entran solos con la pasada horaria del espejo.</p>}
        {proximos.map((e) => (
          <TarjetaEvento key={e.id} e={e} hoy={hoy} ganados={datos?.ganados ?? []} onCambio={cargar} />
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-[0.8rem] font-semibold uppercase tracking-wide text-gray-500">Después del evento (últimos 60 días)</h2>
        <p className="text-[0.8rem] text-gray-500">El día siguiente: /quetal + factura. A los 30 días: plantear repetir. Salen solos en la Bandeja de Magia (protocolo post-evento).</p>
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {(datos?.postventa ?? []).map((p) => (
            <div key={p.clave} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2 text-[0.85rem] last:border-0">
              <span className="font-medium">{p.nombre} <span className="font-normal text-gray-500">· {corta(p.fecha_evento)}</span></span>
              <span className="text-[0.78rem] text-gray-600">
                D+1: {p.d1_tarea ? "✓ tarjeta creada" : p.d1_omitido ? `— ${p.d1_omitido}` : "pendiente"} · D+30: {p.d30_tarea ? "✓ tarjeta creada" : p.d30_omitido ? `— ${p.d30_omitido}` : p.clave.startsWith("serie:") ? "no toca (sesiones recurrentes)" : dias(hoy, p.fecha_evento) + 30 > 0 ? `el ${corta(new Date(Date.parse(p.fecha_evento + "T12:00:00Z") + 30 * 86400000).toISOString())}` : "pendiente"}
              </span>
            </div>
          ))}
          {!datos?.postventa.length && <p className="px-4 py-3 text-[0.85rem] text-gray-500">Nada en los últimos 60 días.</p>}
        </div>
      </section>

      {!!sinCerrar.length && (
        <section className="space-y-3">
          <h2 className="text-[0.8rem] font-semibold uppercase tracking-wide text-amber-700">Post-evento sin cerrar · {sinCerrar.length}</h2>
          <p className="text-[0.8rem] text-gray-500">Eventos ya pasados a los que les falta el testimonio, la reseña de Google o el cobro. Se quedan aquí hasta que lo marques.</p>
          {sinCerrar.map((e) => (
            <PostEvento key={e.id} e={e} hoy={hoy} onCambio={cargar} destacado />
          ))}
        </section>
      )}

      {!!cerrados.length && (
        <section>
          <details className="text-[0.82rem] text-gray-600">
            <summary className="cursor-pointer">Eventos pasados cerrados ({cerrados.length})</summary>
            <div className="mt-2 space-y-2">
              {cerrados.map((e) => (
                <PostEvento key={e.id} e={e} hoy={hoy} onCambio={cargar} />
              ))}
            </div>
          </details>
        </section>
      )}
    </div>
  );
}

const siNo = (v: unknown) => v === true || /^(true|s[ií]|1)$/i.test(String(v ?? "").trim());
const CAMPOS_SI_NO: [string, string][] = [["testimonio_pedido", "Testimonio pedido"], ["testimonio_recibido", "Testimonio recibido"], ["resena_google", "Reseña de Google"]];
/** Qué le falta por cerrar a un evento pasado (14-12-2026). Sin cancelados ni sesiones recurrentes. */
function faltaPost(e: Evento): string[] {
  if (/cancel|anul|aplaz|suspend/i.test(e.estado_evento ?? "") || e.tipo === "recurrente" || esSesion(e.nombre)) return [];
  const fm = e.frontmatter ?? {};
  const f = CAMPOS_SI_NO.filter(([k]) => !siNo(fm[k])).map(([, t]) => t);
  if (!txt(fm.fecha_cobro).trim()) f.push("Cobro");
  return f;
}

/** Evento pasado: pasos previos en solo lectura y los de después del evento, editables. */
function PostEvento({ e, hoy, onCambio, destacado = false }: { e: Evento; hoy: string; onCambio: () => void; destacado?: boolean }) {
  const [ocupado, setOcupado] = useState("");
  const [err, setErr] = useState("");
  const fm = e.frontmatter ?? {};
  const falta = faltaPost(e);

  async function poner(campo: string, valor: boolean | string) {
    setOcupado(campo);
    setErr("");
    try {
      await api({ accion: "post", id: e.id, campo, valor });
      onCambio();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setOcupado("");
    }
  }

  return (
    <div className={`rounded-2xl border p-4 text-[0.85rem] ${destacado ? "border-amber-300 bg-amber-50" : "border-gray-200 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{nombreCorto(e.nombre)} <span className="font-normal text-gray-500">· {corta(e.fecha_evento)} · {e.estado_evento}</span></p>
        <BorrarEvento e={e} hoy={hoy} onHecho={onCambio} pequeno />
      </div>
      {!!falta.length && (
        <p className="mt-1 flex flex-wrap gap-1.5 text-[0.75rem]">
          {falta.map((f) => <span key={f} className="rounded-full bg-amber-200 px-2 py-0.5 font-medium text-amber-900">Falta: {f}</span>)}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {CAMPOS_SI_NO.map(([k, t]) => {
          const hecho = siNo(fm[k]);
          return (
            <button key={k} disabled={!!ocupado} onClick={() => poner(k, !hecho)} aria-pressed={hecho} className={`px-3 py-1 text-[0.8rem] disabled:opacity-40 ${hecho ? "bg-emerald-600 text-white" : "text-gray-700 ring-1 ring-gray-300"}`}>
              {ocupado === k ? "…" : `${hecho ? "✓" : "○"} ${t}`}
            </button>
          );
        })}
        <label className="flex items-center gap-1.5 text-[0.8rem] text-gray-700">
          Cobro
          <input type="date" value={txt(fm.fecha_cobro).slice(0, 10)} disabled={!!ocupado} onChange={(ev) => poner("fecha_cobro", ev.target.value)} className="rounded border border-gray-300 px-2 py-0.5 disabled:opacity-40" />
        </label>
        {!!txt(fm.fecha_cobro).trim() && <button disabled={!!ocupado} onClick={() => poner("fecha_cobro", "")} className="px-2 py-1 text-[0.78rem] text-gray-500 ring-1 ring-gray-200 disabled:opacity-40">Quitar cobro</button>}
      </div>
      {!!e.pasos.length && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[0.75rem] text-gray-500">
          {e.pasos.map((p) => {
            const [color, etiqueta] = colorPaso(p, hoy);
            return <span key={p.id} title={etiqueta} className="inline-flex items-center gap-1"><span className={`inline-block h-2 w-2 rounded-full ${color}`} />{p.titulo.replace(/^Mensaje \d · /, "")}</span>;
          })}
        </p>
      )}
      {err && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-red-800">{err}</p>}
    </div>
  );
}


function TarjetaEvento({ e, hoy, ganados, onCambio }: { e: Evento; hoy: string; ganados: Ganado[]; onCambio: () => void }) {
  const [ocupado, setOcupado] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [editar, setEditar] = useState(false);
  const fm = e.frontmatter ?? {};
  const n = dias(hoy, e.fecha_evento);

  async function hacer(clave: string, body: Record<string, unknown>) {
    setOcupado(clave);
    setErr("");
    try {
      await api(body);
      onCambio();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setOcupado("");
    }
  }

  const pagos = [txt(fm.via_pago), fm.importe_total ? `${fm.importe_total} €` : "", fm.factura_emitida ? `factura ${txt(fm.factura_emitida)}` : "", fm.fecha_cobro ? `cobrado ${txt(fm.fecha_cobro)}` : ""].filter(Boolean).join(" · ");
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[1rem] font-semibold">{nombreCorto(e.nombre)}</h3>
          <p className="text-[0.82rem] text-gray-600">
            {corta(e.fecha_evento)} · {n === 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`}
            {[txt(fm.hora), txt(fm.lugar), txt(fm.show_base)].filter(Boolean).map((x) => ` · ${x}`).join("")}
          </p>
          {pagos && <p className="text-[0.78rem] text-gray-500">{pagos}</p>}
          {!e.ficha && <p className="mt-1 text-[0.78rem] text-[#DC2626]">Sin ficha en el CRM ({e.cliente_ficha ?? "—"}): los mensajes no pueden salir como tarjeta. Pulsa «Editar» y elige la ficha.</p>}
          {!e.espejado_en && <p className="mt-1 text-[0.78rem] text-gray-500">La nota del vault se crea en la próxima pasada horaria del espejo.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[0.75rem]">
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{e.estado_evento}</span>
          {e.tipo === "recurrente" && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800">Sesión recurrente</span>}
          <button onClick={() => { setEditar(!editar); setOk(""); }} className="text-gray-700 underline">{editar ? "Cerrar edición" : "Editar"}</button>
          <BorrarEvento e={e} hoy={hoy} onHecho={onCambio} />
        </div>
      </header>
      {ok && <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-[0.82rem] text-emerald-900">{ok}</p>}
      {editar && (
        <EditarEvento
          e={e}
          ganados={ganados}
          onGuardado={(msg) => {
            setEditar(false);
            setOk(msg);
            onCambio();
          }}
        />
      )}
      <ul className="mt-3 divide-y divide-gray-100">
        {e.pasos.map((p) => {
          const [color, etiqueta] = colorPaso(p, hoy);
          const enBandeja = p.estado === "pendiente" && (p.tarea_estado === "revisar" || p.tarea_estado === "error");
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="flex min-w-0 items-start gap-2">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${color}`} title={etiqueta} />
                <div className="min-w-0">
                  <p className={`text-[0.88rem] ${p.estado === "no_aplica" ? "text-gray-400 line-through" : ""}`}>{p.titulo}</p>
                  <p className="text-[0.75rem] text-gray-500">
                    {p.tipo === "mensaje" ? "📱 Bandeja" : "📝 Nota diaria"} · ideal {corta(p.fecha_ideal)} · límite {corta(p.fecha_limite)} · {etiqueta}
                    {enBandeja && " · tarjeta en la Bandeja de Magia"}
                    {p.aplazado_hasta && p.estado === "pendiente" ? ` · aplazado al ${corta(p.aplazado_hasta)}` : ""}
                    {p.nota ? ` · ${p.nota}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex gap-1.5 text-[0.78rem]">
                {p.estado === "pendiente" ? (
                  <>
                    {enBandeja && <a href="/admin?tab=Prospectos%20magia" className="px-2.5 py-1 text-[#0F2240] ring-1 ring-[#0F2240]/40">Ir a la Bandeja</a>}
                    <button disabled={!!ocupado} onClick={() => hacer(p.id, { accion: "paso", id: p.id, estado: "hecho" })} className="bg-[#1a1a1a] px-2.5 py-1 text-white disabled:opacity-40">{ocupado === p.id ? "…" : "Hecho"}</button>
                    <button disabled={!!ocupado} onClick={() => hacer(p.id, { accion: "paso", id: p.id, estado: "no_aplica" })} className="px-2.5 py-1 text-gray-600 ring-1 ring-gray-300 disabled:opacity-40">No aplica</button>
                  </>
                ) : (
                  <button disabled={!!ocupado} onClick={() => hacer(p.id, { accion: "paso", id: p.id, estado: "pendiente" })} className="px-2.5 py-1 text-gray-500 ring-1 ring-gray-200 disabled:opacity-40">Deshacer</button>
                )}
              </div>
            </li>
          );
        })}
        {!e.pasos.length && <li className="py-2 text-[0.85rem] text-gray-500">Los pasos se crean en la próxima pasada del cron (cada 10 minutos).</li>}
      </ul>
      {err && <p className="mt-2 text-[0.82rem] text-[#DC2626]">{err}</p>}
    </article>
  );
}

function EditarEvento({ e, ganados, onGuardado }: { e: Evento; ganados: Ganado[]; onGuardado: (msg: string) => void }) {
  const fm = e.frontmatter ?? {};
  const pCartel = e.pasos.find((p) => p.clave === "cartel");
  const [fichaId, setFichaId] = useState(e.ficha?.id ?? "");
  const [d, setD] = useState({
    fecha_evento: e.fecha_evento,
    estado_evento: e.estado_evento,
    titulo: tituloDe(e.nombre),
    cliente: txt(fm.cliente),
    hora: txt(fm.hora),
    lugar: txt(fm.lugar),
    show_base: txt(fm.show_base),
    via_pago: txt(fm.via_pago),
    importe_total: txt(fm.importe_total),
    importe_neto: txt(fm.importe_neto),
    formato: ["sitio", "itinerante"].includes(txt(fm.formato)) ? txt(fm.formato) : "",
    idioma: ["es", "eu"].includes(txt(fm.idioma)) ? txt(fm.idioma) : "",
  });
  const [cartel, setCartel] = useState(pCartel ? pCartel.estado !== "no_aplica" : txt(fm.cartel_enviado) !== "-");
  const [recurrente, setRecurrente] = useState(e.tipo === "recurrente" || esSesion(e.nombre));
  const [rehacer, setRehacer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [err, setErr] = useState("");
  const campo = (k: keyof typeof d) => (x: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setD({ ...d, [k]: x.target.value });
  const opciones = [...ganados];
  if (e.ficha && !opciones.some((g) => g.id === e.ficha!.id)) opciones.unshift({ id: e.ficha.id, nombre: e.ficha.nombre, responsable: e.ficha.responsable, con_evento: true });
  const estados = ["confirmado", "cancelado", "aplazado", "realizado"];
  const abiertas = e.pasos.filter((p) => p.estado === "pendiente" && (p.tarea_estado === "revisar" || p.tarea_estado === "error")).length;

  function elegirFicha(id: string) {
    setFichaId(id);
    const nueva = opciones.find((g) => g.id === id);
    const vieja = opciones.find((g) => g.id === fichaId);
    // El contacto se rehace si estaba vacío o era el de la ficha anterior.
    if (nueva && (!d.cliente.trim() || (vieja && d.cliente.startsWith(vieja.nombre)) || d.cliente.startsWith(e.cliente_ficha ?? "\u0000"))) setD({ ...d, cliente: contactoDe(nueva) });
  }

  async function guardar() {
    setOcupado(true);
    setErr("");
    try {
      const r = await api({ accion: "editar", id: e.id, ficha_id: fichaId || null, ...d, cartel, recurrente, rehacer_tarjetas: rehacer });
      const t = (r.tarjetas ?? []) as string[];
      onGuardado(`Guardado${r.nombre && r.nombre !== e.nombre ? ` (nota renombrada a «${nombreCorto(r.nombre)}»)` : ""}. ${t.length ? `Tarjetas nuevas en la Bandeja de Magia: ${t.join(" · ")}.` : "No toca ninguna tarjeta nueva hoy."}`);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const input = "mt-0.5 block w-full border border-gray-300 px-2 py-1.5 text-[0.88rem]";
  return (
    <div className="mt-3 rounded-xl bg-gray-50 p-4 text-[0.8rem] text-gray-600">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          Ficha del CRM (clientes en 7 Ganado)
          <select value={fichaId} onChange={(x) => elegirFicha(x.target.value)} className={input}>
            <option value="">— Sin ficha (los mensajes no salen como tarjeta) —</option>
            {opciones.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
                {g.id !== e.ficha?.id && g.con_evento ? " · ya tiene otro evento" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>Fecha<input type="date" value={d.fecha_evento} onChange={campo("fecha_evento")} className={input} /></label>
        <label>
          Estado
          <select value={d.estado_evento} onChange={campo("estado_evento")} className={input}>
            {(estados.includes(d.estado_evento) ? estados : [d.estado_evento, ...estados]).map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label>Hora<input value={d.hora} onChange={campo("hora")} placeholder="13:00-14:00" className={input} /></label>
        <label>Lugar<input value={d.lugar} onChange={campo("lugar")} className={input} /></label>
        <label>Show<input value={d.show_base} onChange={campo("show_base")} className={input} /></label>
        <label>Título (nombre de la nota)<input value={d.titulo} onChange={campo("titulo")} disabled={recurrente} placeholder={recurrente ? "Las sesiones recurrentes van con « · Sesión»" : "Magia de Navidad"} className={`${input} disabled:bg-gray-100`} /></label>
        <label>Contacto (como sale en «cliente»)<input value={d.cliente} onChange={campo("cliente")} className={input} /></label>
        <label>Cómo se cobra<input value={d.via_pago} onChange={campo("via_pago")} className={input} /></label>
        <label>Total con IVA (€)<input value={d.importe_total} onChange={campo("importe_total")} className={input} /></label>
        <label>A transferir (€)<input value={d.importe_neto} onChange={campo("importe_neto")} className={input} /></label>
        <label>
          Formato (para los mensajes 1 y 4)
          <select value={d.formato} onChange={campo("formato")} className={input}>
            <option value="">Automático (según el show y el lugar)</option>
            <option value="sitio">Un solo sitio</option>
            <option value="itinerante">Varios locales / itinerante</option>
          </select>
        </label>
        <label>
          Idioma de los mensajes
          <select value={d.idioma} onChange={campo("idioma")} className={input}>
            <option value="">El de la ficha{e.ficha ? ` (${e.ficha.idioma === "es" ? "castellano" : e.ficha.idioma === "eu" ? "euskera" : "sin idioma: euskera"})` : ""}</option>
            <option value="es">Castellano</option>
            <option value="eu">Euskera</option>
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={cartel} onChange={(x) => setCartel(x.target.checked)} /> Lleva cartel y texto promocional</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={recurrente} onChange={(x) => setRecurrente(x.target.checked)} /> Sesión recurrente (solo guion y maleta)</label>
        {abiertas > 0 && (
          <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={rehacer} onChange={(x) => setRehacer(x.target.checked)} /> Rehacer las {abiertas} tarjetas abiertas en la Bandeja con estos datos (si no, se quedan como están)</label>
        )}
      </div>
      <p className="mt-2 text-gray-500">Al guardar se recalculan los pasos no hechos y, si tiene ficha, salen ya las tarjetas de mensaje que tocan. Cambiar «recurrente», el título o la ficha cambia el nombre de la nota: el espejo la renombra en la próxima pasada.</p>
      {err && <p className="mt-2 text-[0.82rem] text-[#DC2626]">{err}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={guardar} disabled={ocupado || !d.fecha_evento} className="bg-[#1a1a1a] px-4 py-2 text-[0.85rem] font-medium text-white disabled:opacity-40">{ocupado ? "Guardando…" : "Guardar cambios"}</button>
      </div>
    </div>
  );
}

function BorrarEvento({ e, hoy, onHecho, pequeno = false }: { e: Evento; hoy: string; onHecho: () => void; pequeno?: boolean }) {
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [err, setErr] = useState("");
  async function borrar() {
    setOcupado(true);
    setErr("");
    try {
      await api({ accion: "borrar", id: e.id });
      setConfirmar(false);
      onHecho();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  if (!confirmar) return <button onClick={() => setConfirmar(true)} className={`text-[#DC2626] underline ${pequeno ? "text-[0.75rem]" : ""}`}>Borrar</button>;
  const abiertas = e.pasos.filter((p) => p.estado === "pendiente" && p.tarea_id).length;
  return (
    <span className="mt-1 block basis-full rounded-xl bg-red-50 p-3 text-[0.8rem] text-red-900">
      ¿Borrar «{nombreCorto(e.nombre)}»? Se borran el evento, sus {e.pasos.length} pasos{abiertas ? ` y ${abiertas === 1 ? "su tarjeta abierta" : `sus ${abiertas} tarjetas abiertas`} en la Bandeja` : ""}; lo ya enviado se queda. Su nota del vault pasa a «04 - ARCHIVO/📅 Eventos borrados» en la próxima pasada del espejo.{e.fecha_evento < hoy ? " Ya pasó: si aún no le ha tocado el post-evento (D+1 o D+30), ya no saldrá." : ""} No se puede deshacer.
      <span className="mt-2 flex gap-2">
        <button onClick={borrar} disabled={ocupado} className="bg-[#DC2626] px-3 py-1 text-white disabled:opacity-40">{ocupado ? "Borrando…" : "Sí, borrar"}</button>
        <button onClick={() => setConfirmar(false)} disabled={ocupado} className="px-3 py-1 text-gray-700 ring-1 ring-gray-300">No</button>
      </span>
      {err && <span className="mt-1 block text-[#DC2626]">{err}</span>}
    </span>
  );
}

function FormEvento({ fichaInicial, ganados, onCerrar, onCreado }: { fichaInicial: string; ganados: Ganado[]; onCerrar: () => void; onCreado: () => void }) {
  const [fichaId, setFichaId] = useState(fichaInicial);
  const [otro, setOtro] = useState("");
  // _t: campos que Alain ha escrito a mano; la IA del «Rellenar con el Registro» no los pisa (4-12-2026).
  const [d, setD] = useState({ fecha_evento: "", hora: "", lugar: "", show_base: "", titulo: "", via_pago: "", importe_total: "", importe_neto: "", cliente: "", _t: [] as string[] });
  const [cartelEst, setCartelEst] = useState({ valor: true, tocado: false });
  const cartel = cartelEst.valor;
  const [recurrente, setRecurrente] = useState(false);
  const [ocupado, setOcupado] = useState("");
  const [err, setErr] = useState("");
  const [aviso, setAviso] = useState("");
  const campo = (k: Exclude<keyof typeof d, "_t">) => (x: React.ChangeEvent<HTMLInputElement>) => {
    const valor = x.target.value;
    setD((v) => ({ ...v, [k]: valor, _t: v._t.includes(k) ? v._t : [...v._t, k] }));
  };

  const sugerir = useCallback(async (id: string) => {
    if (!id) return;
    setOcupado("sugerir");
    setErr("");
    try {
      const r = await api({ accion: "sugerir", ficha_id: id });
      const s = r.datos as Record<string, unknown>;
      setD((v) => {
        const n = { ...v };
        for (const k of ["fecha_evento", "hora", "lugar", "show_base", "titulo", "via_pago", "importe_total", "importe_neto"] as const) if (!v._t.includes(k) && txt(s[k])) n[k] = txt(s[k]);
        return n;
      });
      if (s.cartel === false) setCartelEst((c) => (c.tocado ? c : { ...c, valor: false }));
      // «Sesión recurrente» no la rellena nunca la IA: era la causa de que Lekim saliera como sesión (4-12-2026).
      setAviso("Rellenado con el Registro de la ficha: revísalo antes de guardar.");
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setOcupado("");
    }
  }, []);

  useEffect(() => {
    if (fichaInicial) sugerir(fichaInicial);
  }, [fichaInicial, sugerir]);

  async function guardar() {
    setOcupado("crear");
    setErr("");
    try {
      const { _t, ...datos } = d;
      void _t;
      await api({ accion: "crear", ficha_id: fichaId || null, cliente_ficha: fichaId ? undefined : otro, ...datos, cartel, recurrente });
      onCreado();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setOcupado("");
    }
  }

  const input = "mt-0.5 block w-full border border-gray-300 px-2 py-1.5 text-[0.88rem]";
  return (
    <div className="rounded-2xl border-2 border-[#0F2240]/30 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[1rem] font-semibold">Crear evento</h3>
        <button onClick={onCerrar} className="text-[0.85rem] text-gray-500">Cerrar</button>
      </div>
      <p className="text-[0.8rem] text-gray-500">Crea el evento, su checklist del protocolo y su nota en `📅 EVENTOS` (la escribe el espejo en la próxima pasada).</p>
      <div className="mt-3 grid gap-3 text-[0.8rem] text-gray-600 sm:grid-cols-2">
        <label className="sm:col-span-2">
          Cliente (ficha del CRM en 7 Ganado)
          <div className="mt-0.5 flex flex-wrap gap-2">
            <select value={fichaId} onChange={(x) => setFichaId(x.target.value)} className="border border-gray-300 px-2 py-1.5 text-[0.88rem]">
              <option value="">— Otra / sin ficha —</option>
              {fichaInicial && !ganados.some((g) => g.id === fichaInicial) && <option value={fichaInicial}>(ficha elegida)</option>}
              {ganados.map((g) => <option key={g.id} value={g.id}>{g.nombre}{g.con_evento ? " · ya tiene evento" : ""}</option>)}
            </select>
            {!fichaId && <input value={otro} onChange={(x) => setOtro(x.target.value)} placeholder="Nombre exacto de la ficha" className="flex-1 border border-gray-300 px-2 py-1.5 text-[0.88rem]" />}
            {fichaId && <button onClick={() => sugerir(fichaId)} disabled={!!ocupado} className="px-3 py-1.5 text-[0.82rem] text-[#0F2240] ring-1 ring-[#0F2240]/40 disabled:opacity-40">{ocupado === "sugerir" ? "Leyendo el Registro…" : "✨ Rellenar con el Registro"}</button>}
          </div>
        </label>
        <label>Fecha<input type="date" value={d.fecha_evento} onChange={campo("fecha_evento")} className={input} /></label>
        <label>Hora<input value={d.hora} onChange={campo("hora")} placeholder="13:00-14:00" className={input} /></label>
        <label>Lugar<input value={d.lugar} onChange={campo("lugar")} className={input} /></label>
        <label>Show<input value={d.show_base} onChange={campo("show_base")} placeholder="Magia Zaparrada" className={input} /></label>
        <label>Título corto (para el nombre de la nota)<input value={d.titulo} onChange={campo("titulo")} placeholder="Magia de Navidad" className={input} /></label>
        <label>Contacto (como sale en «cliente»)<input value={d.cliente} onChange={campo("cliente")} placeholder="CAF Signalling (Leire)" className={input} /></label>
        <label className="sm:col-span-2">Cómo se cobra<input value={d.via_pago} onChange={campo("via_pago")} placeholder="reserva 20 % + 80 % a 20 días · o · contrato, a 60 días desde la factura" className={input} /></label>
        <label>Total con IVA (€)<input value={d.importe_total} onChange={campo("importe_total")} className={input} /></label>
        <label>A transferir (€)<input value={d.importe_neto} onChange={campo("importe_neto")} className={input} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={cartel} onChange={(x) => setCartelEst({ valor: x.target.checked, tocado: true })} /> Lleva cartel y texto promocional</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={recurrente} onChange={(x) => setRecurrente(x.target.checked)} /> Sesión recurrente (solo guion y maleta)</label>
      </div>
      {recurrente && <p className="mt-2 text-[0.8rem] text-sky-800">Marcado como sesión recurrente: la nota se llamará «… · Sesión» y solo tendrá guion y maleta (sin Mensaje 1, cartel, 7 días ni víspera).</p>}
      {aviso && <p className="mt-2 text-[0.8rem] text-amber-800">{aviso}</p>}
      {err && <p className="mt-2 text-[0.82rem] text-[#DC2626]">{err}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={guardar} disabled={!!ocupado || !d.fecha_evento || (!fichaId && !otro.trim())} className="bg-[#1a1a1a] px-4 py-2 text-[0.85rem] font-medium text-white disabled:opacity-40">{ocupado === "crear" ? "Creando…" : "Crear evento y su checklist"}</button>
      </div>
    </div>
  );
}
