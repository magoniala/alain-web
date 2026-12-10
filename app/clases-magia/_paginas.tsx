// Páginas de las clases de magia online en grupo para niños (castellano y euskera).
// Las rutas son finas: app/clases-magia/** (euskera, raíz) y app/es/clases-magia/**
// (castellano) solo llaman a esto. Mismo patrón que la masterclass de Entrenatzaile.
//
// Estado de la venta (antes de abrir / abierta / completa…) lo calcula el servidor
// con lib/clases-magia-reglas.ts. Con ?vista=abierta se ve el formulario antes de
// tiempo (para revisarla); solo pueden pagar los correos de prueba del panel.
//
// Diseño (10-dic-2026): portada con regalo + datos en tarjetas, vídeo y foto opcionales
// (MEDIA en _contenido.ts), beneficios en tarjetas, historia con la cita, pasos,
// quién, preguntas frecuentes desplegables y botón repetido al final.

import Link from "next/link";
import { CONTENIDO, MEDIA } from "./_contenido";
import CompraForm from "./CompraForm";
import { inscripcion, leerConfig, situacionPublica } from "@/lib/clases-magia";
import { CLAVE_GRUPO_CONFIRMADO, PLAZAS_MAX, vigente, type Idioma } from "@/lib/clases-magia-reglas";
import { BOTON_PAGO, FECHAS_TEXTO, infoPrevia, precioVisible } from "@/lib/clases-magia-textos";

export const dynamic = "force-dynamic";

const K = { bg: "#0B0B0C", fg: "#F2F2F0", cyan: "#2ED3E6", tenue: "rgba(242,242,240,0.68)", muy: "rgba(242,242,240,0.4)", borde: "rgba(242,242,240,0.14)", caja: "rgba(242,242,240,0.04)", banda: "#121214" };

const ruta = (l: Idioma, sub = "") => `${l === "es" ? "/es" : ""}/clases-magia${sub}`;

function Marco({ idioma, sub, children }: { idioma: Idioma; sub: string; children: React.ReactNode }) {
  const otra = (l: Idioma) => ruta(l, sub && l !== idioma ? (l === "eu" ? "/eskerrak" : "/gracias") : sub);
  const b = (activo: boolean): React.CSSProperties => ({
    background: activo ? K.fg : "transparent", color: activo ? K.bg : K.tenue, borderRadius: 999, padding: "0.3rem 0.65rem",
    fontSize: "0.75rem", fontWeight: 600, letterSpacing: "0.04em", textDecoration: "none",
  });
  return (
    <div style={{ background: K.bg, color: K.fg, minHeight: "100vh" }} lang={idioma}>
      <header style={{ padding: "1.5rem 1.25rem", maxWidth: 800, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "0.95rem" }}>
          <span aria-hidden style={{ marginRight: 8, color: K.cyan }}>♠</span>
          <strong style={{ fontWeight: 600 }}>Niala</strong>
          <span style={{ color: K.muy }}> · {CONTENIDO[idioma].marcaSub}</span>
        </span>
        <div style={{ display: "inline-flex", border: `1px solid ${K.borde}`, borderRadius: 999, padding: 2 }}>
          <Link href={otra("eu")} style={b(idioma === "eu")}>EU</Link>
          <Link href={otra("es")} style={b(idioma === "es")}>ES</Link>
        </div>
      </header>
      <main>{children}</main>
      <footer style={{ textAlign: "center", padding: "2rem 1.25rem", borderTop: "1px solid rgba(242,242,240,0.06)", fontSize: "0.8rem", color: K.muy }}>
        © 2026 Alain Zulaika · Niala · contacto@alainzulaika.com ·{" "}
        <Link href="/privacidad" style={{ color: K.muy }}>{CONTENIDO[idioma].form.privacidad}</Link>
      </footer>
    </div>
  );
}

const ancho: React.CSSProperties = { maxWidth: 800, margin: "0 auto", padding: "0 1.25rem" };
const h2: React.CSSProperties = { fontSize: "clamp(1.5rem,3.4vw,2rem)", fontWeight: 500, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: "1.4rem" };
const p: React.CSSProperties = { fontSize: "1.05rem", lineHeight: 1.75, color: K.tenue, marginBottom: "0.9rem" };
const seccion: React.CSSProperties = { padding: "3.2rem 0" };
const tarjeta: React.CSSProperties = { border: `1px solid ${K.borde}`, background: K.caja, borderRadius: 16, padding: "1.25rem 1.2rem" };
const boton: React.CSSProperties = { display: "inline-block", background: K.cyan, color: K.bg, borderRadius: 999, padding: "1rem 2rem", fontWeight: 600, fontSize: "1.05rem", textDecoration: "none" };

function FotoGrande({ alt }: { alt: string }) {
  if (!MEDIA.fotoGrande) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={MEDIA.fotoGrande} alt={alt} width={1200} height={1500} loading="lazy" style={{ width: "100%", maxWidth: 300, height: "auto", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 16, border: `1px solid ${K.borde}`, flexShrink: 0 }} />;
}

function Foto({ alt, tam }: { alt: string; tam: number }) {
  if (!MEDIA.foto) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={MEDIA.foto} alt={alt} width={tam} height={tam} style={{ width: tam, height: tam, borderRadius: "50%", objectFit: "cover", border: `2px solid ${K.cyan}`, flexShrink: 0 }} />;
}

export async function Landing({ idioma, vista }: { idioma: Idioma; vista?: string }) {
  const c = CONTENIDO[idioma];
  const preview = vista === "abierta";
  const { estado, libres } = await situacionPublica(preview);
  const cfg = (await leerConfig().catch(() => ({}))) as Record<string, string>;
  const confirmado = !!cfg[CLAVE_GRUPO_CONFIRMADO];
  const abierta = estado === "abierta";
  const fechas = FECHAS_TEXTO[idioma].larga;
  const pasos = confirmado ? c.pasos.itemsConfirmado : c.pasos.items;
  const textoEstado = c.estado[estado as keyof typeof c.estado];

  const Llamada = ({ centrado = false }: { centrado?: boolean }) =>
    abierta ? (
      <div style={{ textAlign: centrado ? "center" : "left" }}>
        <p style={{ fontSize: "2rem", fontWeight: 600, margin: 0 }}>
          {precioVisible()}
          <span style={{ fontSize: "0.95rem", color: K.tenue, fontWeight: 400 }}> {c.porPlaza}</span>
        </p>
        {libres <= PLAZAS_MAX && <p style={{ color: K.cyan, fontSize: "0.98rem", margin: "0.3rem 0 0" }}>{c.quedan(libres)}</p>}
        <a href="#inscripcion" style={{ ...boton, marginTop: "1rem" }}>{c.cta}</a>
        <p style={{ ...p, fontSize: "0.9rem", marginTop: "0.9rem", marginBottom: 0 }}>{confirmado ? c.notaConfirmado : c.notaPreventa}</p>
      </div>
    ) : (
      <p style={{ ...p, color: K.fg, textAlign: centrado ? "center" : "left", marginBottom: 0 }}>{textoEstado}</p>
    );

  return (
    <Marco idioma={idioma} sub="">
      {/* Portada */}
      <section style={{ ...ancho, padding: "1.5rem 1.25rem 3rem" }}>
        <p style={{ display: "inline-block", fontSize: "0.85rem", color: K.cyan, border: `1px solid ${K.cyan}`, borderRadius: 999, padding: "0.3rem 0.8rem", marginBottom: "1.2rem" }}>{c.etiqueta}</p>
        <h1 style={{ fontSize: "clamp(2.4rem,8vw,4rem)", fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1.02, marginBottom: "1.2rem" }}>{c.h1}</h1>
        <p style={{ ...p, fontSize: "1.2rem", color: K.fg, maxWidth: 620 }}>{c.entradilla}</p>
        <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "1.2rem 0 1.8rem" }}>
          <Foto alt={c.fotoAlt} tam={52} />
          <p style={{ ...p, margin: 0, fontSize: "0.98rem" }}>{c.firma}</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10, marginBottom: "2rem" }}>
          {c.datos.map((x) => (
            <div key={x.t} style={{ ...tarjeta, padding: "0.95rem 1rem" }}>
              <p style={{ margin: 0, fontWeight: 600, fontSize: "1rem" }}>{x.t}</p>
              <p style={{ margin: "0.2rem 0 0", color: K.tenue, fontSize: "0.9rem", lineHeight: 1.4 }}>{x.d}</p>
            </div>
          ))}
        </div>
        <Llamada />
      </section>

      {/* Vídeo vertical (Short), solo si hay */}
      {MEDIA.videoYoutube && (
        <section style={{ ...ancho, paddingBottom: "2rem", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <div style={{ position: "relative", width: "100%", maxWidth: 320, paddingTop: "177.78%", borderRadius: 16, overflow: "hidden", border: `1px solid ${K.borde}` }}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${MEDIA.videoYoutube}?rel=0&modestbranding=1&playsinline=1`}
              title={c.videoPie}
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
            />
          </div>
          <p style={{ ...p, fontSize: "0.9rem", marginTop: "0.7rem", maxWidth: 420 }}>{c.videoPie}</p>
        </section>
      )}

      {/* Qué se lleva */}
      <section style={{ ...ancho, ...seccion }}>
        <h2 style={h2}>{c.lleva.titulo}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>
          {c.lleva.items.map((x) => (
            <div key={x.titulo} style={tarjeta}>
              <p style={{ margin: 0, color: K.cyan, fontSize: "2.4rem", fontWeight: 600, lineHeight: 1 }}>{x.num}</p>
              <p style={{ margin: "0.5rem 0 0.5rem", fontWeight: 600, fontSize: "1.1rem" }}>{x.titulo}</p>
              <p style={{ ...p, fontSize: "0.98rem", lineHeight: 1.6, margin: 0 }}>{x.texto}</p>
            </div>
          ))}
        </div>
        <p style={{ ...p, fontSize: "0.95rem", marginTop: "1.2rem" }}>{c.lleva.nota}</p>
      </section>

      {/* Historia y cita */}
      <section style={{ background: K.banda, borderTop: `1px solid ${K.borde}`, borderBottom: `1px solid ${K.borde}` }}>
        <div style={{ ...ancho, ...seccion, maxWidth: 680 }}>
          <h2 style={h2}>{c.historia.titulo}</h2>
          {c.historia.parrafos.map((x, i) => (
            <p key={x} style={{ ...p, color: i === c.historia.parrafos.length - 1 ? K.fg : K.tenue, fontSize: "1.1rem" }}>{x}</p>
          ))}
          <blockquote style={{ margin: "2.2rem 0 0", padding: "0.2rem 0 0.2rem 1.2rem", borderLeft: `3px solid ${K.cyan}` }}>
            <p style={{ margin: 0, fontSize: "1.4rem", fontWeight: 500, lineHeight: 1.3, color: K.fg }}>{c.cita.texto}</p>
            {c.cita.traduccion && <p style={{ ...p, margin: "0.3rem 0 0", fontSize: "0.95rem" }}>{c.cita.traduccion}</p>}
            <p style={{ ...p, margin: "0.9rem 0 0", fontSize: "1rem" }}>{c.cita.contexto}</p>
          </blockquote>
        </div>
      </section>

      {/* Cómo funciona */}
      <section style={{ ...ancho, ...seccion }}>
        <h2 style={h2}>{c.pasos.titulo}</h2>
        <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {pasos.map((x, i) => (
            <li key={x.titulo} style={{ display: "flex", gap: 16, marginBottom: "1.4rem" }}>
              <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: "50%", border: `1px solid ${K.cyan}`, color: K.cyan, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600 }}>{i + 1}</span>
              <div>
                <p style={{ margin: "0.3rem 0 0.3rem", fontWeight: 600, fontSize: "1.1rem" }}>{x.titulo}</p>
                <p style={{ ...p, margin: 0 }}>{x.texto}</p>
              </div>
            </li>
          ))}
        </ol>
        <p style={{ ...p, marginTop: "1rem", color: K.fg }}>{c.pasos.fechas}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {fechas.map((f) => (
            <span key={f} style={{ border: `1px solid ${K.borde}`, borderRadius: 999, padding: "0.45rem 0.9rem", fontSize: "0.95rem" }}>{f}</span>
          ))}
        </div>
      </section>

      {/* Quién */}
      <section style={{ ...ancho, ...seccion, paddingTop: 0 }}>
        <h2 style={h2}>{c.quien.titulo}</h2>
        <div style={{ display: "flex", gap: 20, alignItems: "flex-start", flexWrap: "wrap" }}>
          <FotoGrande alt={c.fotoAlt} />
          <div style={{ flex: "1 1 320px" }}>
            {c.quien.parrafos.map((x) => <p key={x} style={p}>{x}</p>)}
          </div>
        </div>
      </section>

      {/* Preguntas frecuentes */}
      <section style={{ ...ancho, ...seccion, paddingTop: 0 }}>
        <h2 style={h2}>{c.faq.titulo}</h2>
        {c.faq.items.map((x) => (
          <details key={x.p} style={{ borderTop: `1px solid ${K.borde}`, padding: "1rem 0" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.05rem" }}>{x.p}</summary>
            <div style={{ marginTop: "0.8rem" }}>
              {x.r.map((y) => <p key={y} style={p}>{y}</p>)}
            </div>
          </details>
        ))}
        <div style={{ borderTop: `1px solid ${K.borde}` }} />
      </section>

      {/* Cierre */}
      <section style={{ ...ancho, paddingBottom: "3rem", textAlign: "center" }}>
        <h2 style={{ ...h2, marginBottom: "0.5rem" }}>{c.cierre.titulo}</h2>
        <p style={{ ...p, marginBottom: "1.4rem" }}>{c.cierre.texto}</p>
        <Llamada centrado />
      </section>

      {/* Inscripción */}
      <section id="inscripcion" style={{ ...ancho, paddingBottom: "4rem" }}>
        <div style={{ ...tarjeta, padding: "1.6rem 1.25rem" }}>
          <h2 style={h2}>{c.form.titulo}</h2>
          {abierta || preview ? (
            <CompraForm idioma={idioma} info={infoPrevia(idioma)} boton={BOTON_PAGO[idioma]} />
          ) : (
            <p style={{ ...p, color: K.fg, marginBottom: 0 }}>{textoEstado}</p>
          )}
        </div>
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
      <section style={{ ...ancho, padding: "2rem 1.25rem" }}>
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
