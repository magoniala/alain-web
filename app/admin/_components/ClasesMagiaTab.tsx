"use client";

// Pestaña «Clases de magia» (4-12-2026): inscripciones de las clases online en
// grupo para niños. n de 4 (mínimo para que haya clase) y plazas n de 8, quién
// es quién (niño, regalo y mensaje, familia), devoluciones por Stripe o
// marcadas a mano si no se llega a 4, y ajustes (correos de prueba y PDFs del
// regalo). Lógica: lib/clases-magia.ts · reglas y precio: lib/clases-magia-reglas.ts
// · API: app/api/admin/clases-magia. No envía ningún correo.

import { useCallback, useEffect, useState } from "react";
import { confirmar } from "./confirmar";

const pw = () => sessionStorage.getItem("admin_pw") || "";

interface Inscripcion {
  id: string;
  email: string;
  nombre_adulto: string | null;
  idioma: string;
  nombre_nino: string;
  idioma_nino: string;
  es_regalo: boolean;
  mensaje_regalo: string | null;
  email_familia: string | null;
  correo_enviado_en: string | null;
  correo_error: string | null;
  importe_cent: number;
  estado: string;
  devuelto_cent: number;
  prueba: boolean;
  pagado_en: string | null;
  aviso: string | null;
}
interface Datos {
  estado: string;
  grupoConfirmadoEn: string | null;
  cuenta: { pagadas: number; min: number; max: number; llega: boolean; libres: number };
  oferta: {
    precio: { totalCent: number; baseCent: number; ivaCent: number; ivaPct: number; ivaIncluido: boolean };
    aprobada: boolean;
    abren: string;
    cierran: string | null;
    fasePreventaCierra: string;
    recuento: string;
    sesiones: string[];
    hora: string;
  };
  inscripciones: Inscripcion[];
  intentos: number;
  pendientesMinimo: { id: string; nombre_nino: string; email: string; importe: number }[];
  devoluciones: { id: string; inscripcion_id: string; importe_cent: number; motivo: string; nota: string | null; stripe_refund_id: string | null; created_at: string }[];
  config: Record<string, string>;
}

const eur = (c: number) => (c % 100 === 0 ? `${c / 100} €` : `${(c / 100).toFixed(2).replace(".", ",")} €`);
const fecha = (s: string | null) =>
  s ? new Date(s).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
const ESTADO: Record<string, string> = {
  antes: "Aún no ha abierto (abre el sáb 12-dic)",
  pendiente_aprobar: "Pasada la fecha de apertura, pero VENTA_APROBADA = false: nadie puede pagar todavía",
  abierta: "Abierta",
  en_recuento: "Preventa terminada: sin grupo confirmado, nadie puede pagar hasta que pulses «Confirmar grupo»",
  completa: "Completa (8 plazas)",
  cerrada: "Cerrada",
};
const MOTIVO: Record<string, string> = { minimo_no: "no llegó a 4", desistimiento: "desistimiento", manual: "manual" };

export default function ClasesMagiaTab() {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [cfg, setCfg] = useState<Record<string, string>>({});

  const cargar = useCallback(async () => {
    const r = await fetch("/api/admin/clases-magia", { headers: { "x-admin-password": pw() } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setError(j.error ?? "Error al cargar. ¿Está aplicada sql/clases_magia.sql?");
    setError("");
    setD(j);
    setCfg(j.config ?? {});
  }, []);

  useEffect(() => {
    const t = setTimeout(cargar, 0);
    return () => clearTimeout(t);
  }, [cargar]);

  async function accion(cuerpo: Record<string, unknown>) {
    setOcupado(true);
    const r = await fetch("/api/admin/clases-magia", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-password": pw() },
      body: JSON.stringify(cuerpo),
    });
    const j = await r.json().catch(() => ({}));
    setOcupado(false);
    if (!r.ok) {
      setError(j.error ?? "Error.");
      return null;
    }
    await cargar();
    return j;
  }

  async function confirmarElGrupo() {
    if (!(await confirmar(`Se confirma el grupo y se manda a ${d?.cuenta.pagadas ?? 0} familias el correo con los PDF del regalo. Después la venta sigue abierta hasta el 4 de enero. ¿Seguro?`))) return;
    const j = await accion({ accion: "confirmar_grupo" });
    if (j?.errores?.length) setError(`Grupo confirmado, pero fallaron ${j.errores.length} correos: ${j.errores.join(" | ")}`);
  }

  async function reenviar(c: Inscripcion) {
    if (!(await confirmar(`Se manda el correo de confirmación a ${c.email}. ¿Seguro?`))) return;
    await accion({ accion: "reenviar_correo", inscripcion_id: c.id });
  }

  async function devolverUna(c: Inscripcion, soloMarcar: boolean) {
    const queda = c.importe_cent - c.devuelto_cent;
    const txt = window.prompt(`¿Cuánto devuelves por ${c.nombre_nino} (${c.email})? Queda ${eur(queda)}. Importe en euros:`, String(queda / 100));
    if (!txt) return;
    const importe = Math.round(parseFloat(txt.replace(",", ".")) * 100);
    if (!(importe > 0)) return;
    const motivo = window.prompt("Motivo: minimo_no · desistimiento · manual", "manual") ?? "manual";
    const aviso = soloMarcar
      ? `Marcar ${eur(importe)} como devuelto a ${c.email} (${motivo}). No mueve dinero: solo apunta que ya lo devolviste desde Stripe.`
      : `Devolver ${eur(importe)} a ${c.email} (${motivo}). Sale de Stripe al momento y no se puede deshacer.`;
    if (!(await confirmar(aviso))) return;
    await accion({ accion: "devolver", inscripcion_id: c.id, importe_cent: importe, motivo, solo_marcar: soloMarcar });
  }

  if (error && !d) return <p className="text-red-600">{error}</p>;
  if (!d) return <p>Cargando…</p>;
  const n = d.cuenta;
  const o = d.oferta;
  const dia = (s: string) => new Date(`${s}T12:00:00+01:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Madrid" });

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold">Clases de magia online en grupo</h2>
        <p className="text-sm opacity-75">{ESTADO[d.estado] ?? d.estado} · página: alainzulaika.com/es/clases-magia y /clases-magia</p>
        {error && <p className="mt-2 text-red-600">{error}</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border p-5">
          <p className="text-sm opacity-70">Mínimo para que haya clase</p>
          <p className="text-4xl font-semibold">
            {n.pagadas} <span className="text-lg font-normal opacity-60">de {n.min}</span>
          </p>
          <p className="text-sm">{n.llega ? "✅ Llega: hay clase" : `Faltan ${n.min - n.pagadas} para que haya clase`}</p>
        </div>
        <div className="rounded-xl border p-5">
          <p className="text-sm opacity-70">Plazas</p>
          <p className="text-4xl font-semibold">
            {n.max - n.libres} <span className="text-lg font-normal opacity-60">de {n.max}</span>
          </p>
          <p className="text-sm">Libres ahora: {n.libres} (un pago empezado guarda su plaza 40 min)</p>
        </div>
      </div>
      <section className="rounded-xl border p-5 text-sm">
        <h3 className="mb-2 font-semibold">Confirmar el grupo (decisión del lunes 21 de diciembre)</h3>
        {d.grupoConfirmadoEn ? (
          <p>✅ Grupo confirmado el {fecha(d.grupoConfirmadoEn)}. La venta sigue abierta hasta el 4 de enero y los nuevos pagos reciben los PDF al pagar.</p>
        ) : (
          <>
            <p className="mb-2">
              Preventa: los PDF de regalo no se entregan hasta confirmar. {n.llega ? `Hay ${n.pagadas} pagadas: puedes confirmar.` : `Hay ${n.pagadas} de ${n.min}: aún no se puede confirmar.`} Si el lunes 21 no se llega a {n.min}, usa «Devolver todo» más abajo.
            </p>
            <button className="rounded border px-3 py-2 disabled:opacity-50" disabled={ocupado || !n.llega} onClick={confirmarElGrupo}>
              Confirmar grupo y mandar los PDF
            </button>
          </>
        )}
      </section>
      <p className="text-xs opacity-70">
        Cuenta niños con pago confirmado. No cuentan: compras de prueba y devueltas enteras.{d.intentos ? ` Intentos sin pagar: ${d.intentos}.` : ""}
      </p>

      <section className="rounded-xl border p-5 text-sm">
        <h3 className="mb-2 font-semibold">Lo que está configurado (se cambia en lib/clases-magia-reglas.ts)</h3>
        <p>
          Precio publicado: <strong>{eur(o.precio.totalCent)}</strong> IVA incluido ·{" "}
          {o.precio.ivaIncluido ? `el precio de referencia ya lleva el IVA (${eur(o.precio.ivaCent)} de IVA al ${o.precio.ivaPct} %)` : `${eur(o.precio.baseCent)} + ${eur(o.precio.ivaCent)} de IVA al ${o.precio.ivaPct} %`}
        </p>
        <p>Venta aprobada: {o.aprobada ? "sí" : "NO (hasta que lo apruebes en el fichero, solo pagan los correos de prueba)"}</p>
        <p>
          Abre: {fecha(o.abren)} · Cierra: {o.cierran ? fecha(o.cierran) : "sin fecha (cierra al llenarse)"}
        </p>
        <p>
          Sesiones ({o.hora}): {o.sesiones.map(dia).join(" · ")}
        </p>
      </section>

      <section className="rounded-xl border p-5">
        <h3 className="mb-2 font-semibold">Si no se llega a {n.min}</h3>
        {d.pendientesMinimo.length === 0 ? (
          <p className="text-sm">No hay nada cobrado pendiente de devolver.</p>
        ) : (
          <>
            <p className="text-sm">
              Cobrado y sin devolver: {d.pendientesMinimo.length} familias · {eur(d.pendientesMinimo.reduce((s, p) => s + p.importe, 0))}. Estos botones SOLO los pulsas tú; no se envía ningún aviso a las familias (se lo dices tú).
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                className="rounded-lg bg-black px-4 py-2 text-white disabled:opacity-50"
                disabled={ocupado}
                onClick={async () => {
                  if (!(await confirmar(`Devolver por Stripe ${d.pendientesMinimo.length} pagos (todo lo cobrado). Sale ahora y no se puede deshacer.`))) return;
                  const r = await accion({ accion: "devolver_minimo" });
                  if (r?.errores?.length) setError(r.errores.join(" · "));
                }}
              >
                Devolver todo (no llegó a {n.min})
              </button>
              <button
                className="rounded-lg border px-4 py-2 disabled:opacity-50"
                disabled={ocupado}
                onClick={async () => {
                  if (!(await confirmar(`Marcar como «devuelto» ${d.pendientesMinimo.length} inscripciones. No mueve dinero: úsalo solo si ya devolviste desde Stripe.`))) return;
                  const r = await accion({ accion: "devolver_minimo", solo_marcar: true });
                  if (r?.errores?.length) setError(r.errores.join(" · "));
                }}
              >
                Marcar todo como devuelto (ya lo devolví en Stripe)
              </button>
            </div>
          </>
        )}
      </section>

      <section>
        <h3 className="mb-2 font-semibold">Inscripciones ({d.inscripciones.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left opacity-70">
                <th className="p-2">Pagado</th>
                <th className="p-2">Niño o niña</th>
                <th className="p-2">Quién paga</th>
                <th className="p-2">Regalo</th>
                <th className="p-2">Importe</th>
                <th className="p-2">Estado</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {d.inscripciones.map((c) => (
                <tr key={c.id} className="border-t align-top">
                  <td className="p-2 whitespace-nowrap">{fecha(c.pagado_en)}</td>
                  <td className="p-2">
                    <strong>{c.nombre_nino}</strong>
                    <br />
                    <span className="opacity-70">{c.idioma_nino}</span>
                  </td>
                  <td className="p-2">
                    {c.nombre_adulto ?? "—"}
                    <br />
                    <span className="opacity-70">{c.email}</span> · {c.idioma}
                    {c.aviso && <span className="block text-red-600">{c.aviso}</span>}
                    <span className={`block ${c.correo_enviado_en ? "opacity-60" : "text-red-600"}`}>
                      {c.correo_enviado_en ? `Correo enviado ${fecha(c.correo_enviado_en)}` : `Correo sin enviar${c.correo_error ? `: ${c.correo_error}` : ""}`}
                    </span>
                  </td>
                  <td className="p-2">
                    {c.es_regalo ? (
                      <>
                        Regalo de {c.nombre_adulto ?? "—"}
                        {c.mensaje_regalo && <span className="block opacity-80">«{c.mensaje_regalo}»</span>}
                        <span className="block opacity-80">Correo del niño: {c.email_familia ?? "no tiene (el enlace va a quien regala)"}</span>
                      </>
                    ) : (
                      <span className="opacity-50">no</span>
                    )}
                  </td>
                  <td className="p-2">
                    {eur(c.importe_cent)}
                    {c.devuelto_cent > 0 && <span className="block opacity-70">devuelto {eur(c.devuelto_cent)}</span>}
                  </td>
                  <td className="p-2">{c.prueba ? "PRUEBA" : c.estado}</td>
                  <td className="p-2 whitespace-nowrap">
                    <button className="mr-2 underline disabled:opacity-50" disabled={ocupado} onClick={() => reenviar(c)}>
                      {c.correo_enviado_en ? "Reenviar correo" : "Enviar correo"}
                    </button>
                    {c.devuelto_cent < c.importe_cent && (
                      <>
                        <button className="mr-2 rounded border px-2 py-1 disabled:opacity-50" disabled={ocupado} onClick={() => devolverUna(c, false)}>
                          Devolver
                        </button>
                        <button className="underline disabled:opacity-50" disabled={ocupado} onClick={() => devolverUna(c, true)}>
                          Marcar devuelto
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {d.devoluciones.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold">Devoluciones hechas</h3>
          <ul className="text-sm">
            {d.devoluciones.map((x) => {
              const c = d.inscripciones.find((y) => y.id === x.inscripcion_id);
              return (
                <li key={x.id}>
                  {fecha(x.created_at)} · {c ? `${c.nombre_nino} (${c.email})` : x.inscripcion_id} · {eur(x.importe_cent)} · {MOTIVO[x.motivo] ?? x.motivo}
                  {x.stripe_refund_id ? "" : " · marcada a mano"}
                  {x.nota ? ` · ${x.nota}` : ""}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-xl border p-5">
        <h3 className="mb-3 font-semibold">Ajustes</h3>
        {(
          [
            ["correos_prueba", "Correos de prueba (pueden comprar antes de abrir y sin venta aprobada; sus compras no ocupan plaza ni cuentan)"],
            ["pdf_tarjeta_url", "Enlace al PDF de la tarjeta regalo (sale en la página de gracias de quien regala)"],
            ["pdf_carta_url", "Enlace al PDF de la carta mágica (sale en la página de gracias de quien regala)"],
          ] as const
        ).map(([k, etiqueta]) => (
          <label key={k} className="mb-3 block text-sm">
            <span className="opacity-75">{etiqueta}</span>
            <div className="mt-1 flex gap-2">
              <input className="w-full rounded border px-2 py-1" value={cfg[k] ?? ""} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} />
              <button className="rounded border px-3 disabled:opacity-50" disabled={ocupado || (cfg[k] ?? "") === (d.config[k] ?? "")} onClick={() => accion({ accion: "config", clave: k, valor: cfg[k] ?? "" })}>
                Guardar
              </button>
            </div>
          </label>
        ))}
        <p className="text-xs opacity-70">Los PDFs los haces en Canva el jue 10. Súbelos donde quieras (p. ej. a public/clases-magia/ del repo y pon /clases-magia/tarjeta.pdf) y pega aquí el enlace.</p>
      </section>
    </div>
  );
}
