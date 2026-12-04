// Páginas de las clases de magia online en grupo para niños (castellano y euskera).
// Las rutas son finas: app/clases-magia/** (euskera, raíz) y app/es/clases-magia/**
// (castellano) solo llaman a esto. Mismo patrón que la masterclass de Entrenatzaile.
//
// Estado de la venta (antes de abrir / abierta / completa…) lo calcula el servidor
// con lib/clases-magia-reglas.ts. Con ?vista=abierta se ve el formulario antes de
// tiempo (para revisarla); solo pueden pagar los correos de prueba del panel.

import Link from "next/link";
import { CONTENIDO } from "./_contenido";
import CompraForm from "./CompraForm";
import { inscripcion, leerConfig, situacionPublica } from "@/lib/clases-magia";
import { CLAVE_GRUPO_CONFIRMADO, PLAZAS_MAX, vigente, type Idioma } from "@/lib/clases-magia-reglas";
import { BOTON_PAGO, FECHAS_TEXTO, infoPrevia, precioVisible } from "@/lib/clases-magia-textos";

export const dynamic = "force-dynamic";

const K = { bg: "#0B0B0C", fg: "#F2F2F0", cyan: "#2ED3E6", tenue: "rgba(242,242,240,0.65)", muy: "rgba(242,242,240,0.4)", borde: "rgba(242,242,240,0.14)", caja: "rgba(242,242,240,0.035)" };

const ruta = (l: Idioma, sub = "") => `${l === "es" ? "/es" : ""}/clases-magia${sub}`;

function Marco({ idioma, sub, children }: { idioma: Idioma; sub: string; children: React.ReactNode }) {
  const otra = (l: Idioma) => ruta(l, sub && l !== idioma ? (l === "eu" ? "/eskerrak" : "/gracias") : sub);
  const b = (activo: boolean): React.CSSProperties => ({
    background: activo ? K.fg : "transparent", color: activo ? K.bg : K.tenue, borderRadius: 999, padding: "0.3rem 0.65rem",
    fontSize: "0.75rem", fontWeight: 600, letterSpacing: "0.04em", textDecoration: "none",
  });
  return (
    <div style={{ background: K.bg, color: K.fg, minHeight: "100vh" }} lang={idioma}>
      <header style={{ padding: "1.5rem 1.25rem", maxWidth: 720, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontWeight: 500, fontSize: "0.95rem" }}>
          <span aria-hidden style={{ marginRight: 8, color: K.cyan }}>♠</span>
          {idioma === "es" ? "Mago Niala" : "Niala magoa"}
        </span>
        <div style={{ display: "inline-flex", border: `1px solid ${K.borde}`, borderRadius: 999, padding: 2 }}>
          <Link href={otra("eu")} style={b(idioma === "eu")}>EU</Link>
          <Link href={otra("es")} style={b(idioma === "es")}>ES</Link>
        </div>
      </header>
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "0 1.25rem 4rem" }}>{children}</main>
      <footer style={{ textAlign: "center", padding: "2rem 1.25rem", borderTop: "1px solid rgba(242,242,240,0.06)", fontSize: "0.8rem", color: K.muy }}>
        © 2026 Alain Zulaika · contacto@alainzulaika.com ·{" "}
        <Link href="/privacidad" style={{ color: K.muy }}>{CONTENIDO[idioma].form.privacidad}</Link>
      </footer>
    </div>
  );
}

const h2: React.CSSProperties = { fontSize: "clamp(1.35rem,3vw,1.75rem)", fontWeight: 500, letterSpacing: "-0.02em", marginBottom: "0.9rem" };
const p: React.CSSProperties = { fontSize: "1.05rem", lineHeight: 1.75, color: K.tenue, marginBottom: "0.9rem" };
const seccion: React.CSSProperties = { marginBottom: "2.6rem" };

export async function Landing({ idioma, vista }: { idioma: Idioma; vista?: string }) {
  const c = CONTENIDO[idioma];
  const preview = vista === "abierta";
  const { estado, libres } = await situacionPublica(preview);
  const abierta = estado === "abierta";
  const fechas = FECHAS_TEXTO[idioma].larga;

  return (
    <Marco idioma={idioma} sub="">
      <section style={{ padding: "1.5rem 0 2.6rem" }}>
        <p style={{ fontSize: "0.9rem", color: K.cyan, marginBottom: "0.7rem" }}>{c.etiqueta}</p>
        <h1 style={{ fontSize: "clamp(2rem,6vw,3rem)", fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.08, marginBottom: "1.1rem" }}>{c.h1}</h1>
        <p style={{ ...p, fontSize: "1.15rem" }}>{c.entradilla}</p>
        <ul style={{ listStyle: "none", padding: 0, margin: "1.4rem 0" }}>
          {c.puntosClave.map((x) => (
            <li key={x} style={{ padding: "0.45rem 0", borderBottom: `1px solid ${K.borde}`, fontSize: "1.02rem" }}>
              <span style={{ color: K.cyan, marginRight: 10 }}>♦</span>
              {x}
            </li>
          ))}
        </ul>
        <p style={{ fontSize: "1.6rem", fontWeight: 500 }}>
          {abierta ? precioVisible() : null}
          {abierta && <span style={{ fontSize: "0.95rem", color: K.tenue, fontWeight: 400 }}> {idioma === "es" ? "por niño o niña · IVA incluido" : "haur bakoitzeko · BEZ barne"}</span>}
        </p>
        {abierta && libres <= PLAZAS_MAX && <p style={{ color: K.cyan, fontSize: "0.98rem" }}>{c.quedan(libres)}</p>}
        {!abierta && <p style={{ ...p, color: K.fg }}>{c.estado[estado as keyof typeof c.estado]}</p>}
        {abierta && (
          <a href="#inscripcion" style={{ display: "inline-block", marginTop: "0.8rem", background: K.cyan, color: K.bg, borderRadius: 999, padding: "0.95rem 1.8rem", fontWeight: 600, textDecoration: "none" }}>
            {idioma === "es" ? "Apuntar a mi hijo o hija" : "Nire seme-alaba apuntatu"}
          </a>
        )}
      </section>

      <section style={seccion}>
        <h2 style={h2}>{c.enfoque.titulo}</h2>
        {c.enfoque.parrafos.map((x) => <p key={x} style={p}>{x}</p>)}
      </section>

      <section style={seccion}>
        <h2 style={h2}>{c.lleva.titulo}</h2>
        <ul style={{ margin: "0 0 0.9rem 1.1rem", padding: 0 }}>
          {c.lleva.items.map((x) => <li key={x} style={{ ...p, marginBottom: "0.6rem" }}>{x}</li>)}
        </ul>
        <p style={{ ...p, fontSize: "0.95rem" }}>{c.lleva.nota}</p>
      </section>

      <section style={seccion}>
        <h2 style={h2}>{c.cuando.titulo}</h2>
        <p style={p}>{c.cuando.intro}</p>
        <ul style={{ margin: "0 0 0.9rem 1.1rem", padding: 0 }}>
          {fechas.map((f) => <li key={f} style={{ ...p, marginBottom: "0.3rem", color: K.fg }}>{f} · 18:00</li>)}
        </ul>
        <p style={p}>{c.cuando.nota}</p>
      </section>

      {[c.material, c.idioma, c.regalo, c.quien, c.minimo, c.desistimiento].map((s) => (
        <section key={s.titulo} style={seccion}>
          <h2 style={h2}>{s.titulo}</h2>
          {s.parrafos.map((x) => <p key={x} style={p}>{x}</p>)}
        </section>
      ))}

      <section id="inscripcion" style={{ ...seccion, border: `1px solid ${K.borde}`, background: K.caja, padding: "1.6rem 1.25rem", borderRadius: 14 }}>
        <h2 style={h2}>{c.form.titulo}</h2>
        {abierta || preview ? (
          <CompraForm idioma={idioma} info={infoPrevia(idioma)} boton={BOTON_PAGO[idioma]} />
        ) : (
          <p style={{ ...p, color: K.fg, marginBottom: 0 }}>{c.estado[estado as keyof typeof c.estado]}</p>
        )}
      </section>
    </Marco>
  );
}

export async function Gracias({ idioma, r }: { idioma: Idioma; r?: string }) {
  const c = CONTENIDO[idioma];
  const sub = idioma === "eu" ? "/eskerrak" : "/gracias";
  const ins = r ? await inscripcion(r).catch(() => null) : null;
  const pagada = !!ins && vigente(ins);
  const cfg = pagada ? await leerConfig().catch(() => ({}) as Record<string, string>) : {};
  const confirmado = !!(cfg as Record<string, string>)[CLAVE_GRUPO_CONFIRMADO];
  const pdfs = !confirmado ? [] : [
    [c.gracias.tarjeta, (cfg as Record<string, string>).pdf_tarjeta_url],
    [c.gracias.carta, (cfg as Record<string, string>).pdf_carta_url],
  ].filter((x): x is [string, string] => !!x[1]);

  return (
    <Marco idioma={idioma} sub={sub}>
      <section style={{ padding: "2rem 0" }}>
        {pagada ? (
          <>
            <h1 style={{ fontSize: "clamp(2rem,5vw,2.6rem)", fontWeight: 500, letterSpacing: "-0.02em", marginBottom: "1rem" }}>{c.gracias.titulo}</h1>
            <p style={p}>{confirmado ? c.gracias.texto : c.gracias.textoReserva}</p>
            {ins?.es_regalo && pdfs.length > 0 && (
              <div style={{ marginTop: "1.8rem" }}>
                <h2 style={h2}>{c.gracias.regaloTitulo}</h2>
                <p style={p}>{c.gracias.regaloTexto}</p>
                {pdfs.map(([txt, url]) => (
                  <p key={url} style={{ marginBottom: "0.6rem" }}>
                    <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: K.cyan }}>{txt}</a>
                  </p>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <p style={p}>{c.gracias.confirmando}</p>
            <p><a href={`${ruta(idioma, sub)}${r ? `?r=${encodeURIComponent(r)}` : ""}`} style={{ color: K.cyan }}>{c.gracias.recargar}</a></p>
          </>
        )}
        <p style={{ marginTop: "2rem" }}>
          <Link href={ruta(idioma)} style={{ color: K.tenue }}>{c.gracias.volver}</Link>
        </p>
      </section>
    </Marco>
  );
}
