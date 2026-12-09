"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// Página del QR de la tarjeta de magia para adultos. Una sola URL (/tarjeta,
// sin versión /es: proxy.ts la deja pasar) con selector ES/EU dentro, como
// /quetal. Idioma: ?l=eu para euskera; sin nada, castellano.
type Idioma = "es" | "eu";

const T = {
  es: {
    titulo: "Un juego para sorprender a quien quieras",
    sub: "Se aprende en un vídeo de menos de 3 minutos. Deja tu correo y aparece aquí mismo. Gratis.",
    correo: "Tu correo electrónico",
    baimena: "Soy una persona adulta y acepto recibir el boletín de Alain. Puedo darme de baja cuando quiera.",
    privacidad: "Privacidad",
    boton: "Quiero el juego",
    enviando: "Enviando...",
    emailMal: "Escribe un correo válido.",
    casilla: "Marca la casilla para continuar.",
    fallo: "Algo ha ido mal. Prueba otra vez.",
    hecho: "Aquí lo tienes.",
    hechoSin: "Listo, ya estás apuntado.",
    ver: "Ver el juego",
    opTitulo: "¿Me has visto hacer magia en directo?",
    opTexto: "Cuéntame qué tal. Así otras personas sabrán cómo trabajo.",
    opBoton: "Dejar mi opinión",
    evento: "¿Tienes un evento?",
    escribeme: "Escríbeme",
    asunto: "Tengo un evento",
  },
  eu: {
    titulo: "Edozein harritzeko jolas bat",
    sub: "3 minutu baino gutxiagoko bideo batean ikasten da. Utzi zure posta eta hemen bertan agertuko da. Doan.",
    correo: "Zure posta elektronikoa",
    baimena: "Heldua naiz eta onartzen dut Alainen buletina jasotzea. Nahi dudanean utz diezaioket jasotzeari.",
    privacidad: "Pribatutasuna",
    boton: "Jolasa nahi dut",
    enviando: "Bidaltzen...",
    emailMal: "Sartu posta elektroniko baliodun bat.",
    casilla: "Markatu laukia jarraitzeko.",
    fallo: "Zerbait gaizki joan da. Saiatu berriro.",
    hecho: "Hemen duzu.",
    hechoSin: "Prest, apuntatuta zaude.",
    ver: "Ikusi jolasa",
    opTitulo: "Zuzenean ikusi nauzu magia egiten?",
    opTexto: "Kontatu zer iruditu zaizun. Besteek ere jakin dezaten nola lan egiten dudan.",
    opBoton: "Utzi nire iritzia",
    evento: "Ekitaldiren bat duzu?",
    escribeme: "Idatzi iezadazu",
    asunto: "Ekitaldi bat dut",
  },
} as const;

const CYAN = "#2ED3E6";

export default function TarjetaPage() {
  const [idioma, setIdioma] = useState<Idioma>("es");
  const [email, setEmail] = useState("");
  const [baimena, setBaimena] = useState(false);
  const [estado, setEstado] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  // El enlace del regalo solo existe aquí tras el alta: la respuesta de la API.
  const [regalo, setRegalo] = useState<string | null>(null);
  const t = T[idioma];

  // El idioma de la URL se lee tras montar (no en el render) para no romper la hidratación.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("l") === "eu") setIdioma("eu");
  }, []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t.emailMal);
    if (!baimena) return setError(t.casilla);
    setError("");
    setEstado("sending");
    try {
      const res = await fetch("/api/tarjeta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), baimena, idioma }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.ok) {
        setRegalo(typeof d.regalo === "string" && d.regalo ? d.regalo : null);
        setEstado("done");
        return;
      }
      setError(d.error || t.fallo);
    } catch {
      setError(t.fallo);
    }
    setEstado("idle");
  }

  // El vídeo se ve aquí mismo (no se saca a nadie de la web): sacamos el id de la URL de YouTube.
  const idVideo = (u: string) => {
    try { return new URL(u).searchParams.get("v") || ""; } catch { return ""; }
  };

  // Visible siempre (antes y después del alta) pero discreta: no compite con el formulario.
  const linea = (
    <p style={{ fontSize: "0.9rem", color: "rgba(242,242,240,0.55)", marginTop: "2rem" }}>
      {t.evento}{" "}
      <a href={`mailto:info@alainzulaika.com?subject=${encodeURIComponent(t.asunto)}`} style={{ color: CYAN, textDecoration: "none" }}>
        {t.escribeme}
      </a>
      {" · "}info@alainzulaika.com
    </p>
  );

  const cabecera = (
    <header style={{ padding: "1.75rem 2rem", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <p style={{ fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.35em", color: CYAN }}>Alain Zulaika</p>
      <div style={{ display: "flex", alignItems: "center", border: "1px solid rgba(242,242,240,0.16)", fontSize: "0.75rem", letterSpacing: "0.1em" }}>
        {(["eu", "es"] as const).map((l, i) => (
          <span key={l} style={{ display: "flex", alignItems: "stretch" }}>
            {i > 0 && <span style={{ width: "1px", background: "rgba(242,242,240,0.12)" }} />}
            <button
              type="button"
              onClick={() => setIdioma(l)}
              aria-pressed={idioma === l}
              style={{ padding: "0.3rem 0.65rem", background: idioma === l ? "rgba(46,211,230,0.06)" : "transparent", color: idioma === l ? CYAN : "rgba(242,242,240,0.55)", border: "none", cursor: "pointer", font: "inherit", letterSpacing: "inherit" }}
            >
              {l.toUpperCase()}
            </button>
          </span>
        ))}
      </div>
    </header>
  );

  return (
    <main style={{ minHeight: "100vh", background: "#0B0B0C", color: "#F2F2F0" }}>
      {cabecera}
      <section style={{ maxWidth: "540px", margin: "0 auto", padding: "3rem 1.5rem 6rem", textAlign: "center" }}>
        {estado === "done" ? (
          <>
            <h1 style={{ fontSize: "clamp(2rem, 4.5vw, 3rem)", fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.1, marginBottom: "2rem" }}>
              {regalo ? t.hecho : t.hechoSin}
            </h1>
            {regalo && idVideo(regalo) && (
              <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", background: "#000" }}>
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${idVideo(regalo)}?rel=0&modestbranding=1&playsinline=1`}
                  title={t.ver}
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
                />
              </div>
            )}
            {regalo && (
              <div style={{ marginTop: "2.5rem", border: "1px solid rgba(242,242,240,0.16)", background: "rgba(242,242,240,0.025)", padding: "1.75rem", textAlign: "left" }}>
                <p style={{ fontSize: "1.1rem", fontWeight: 500, marginBottom: "0.5rem" }}>{t.opTitulo}</p>
                <p style={{ fontSize: "0.95rem", lineHeight: 1.7, color: "rgba(242,242,240,0.65)", marginBottom: "1.25rem" }}>{t.opTexto}</p>
                <a
                  href={`/opinion/tarjeta?e=gracias&l=${idioma}`}
                  style={{ display: "block", textAlign: "center", border: "1px solid rgba(242,242,240,0.3)", padding: "0.9rem", color: "#F2F2F0", textDecoration: "none", fontSize: "0.95rem", letterSpacing: "0.06em" }}
                >
                  {t.opBoton}
                </a>
              </div>
            )}
            {linea}
          </>
        ) : (
          <>
            <h1 style={{ fontSize: "clamp(2.2rem, 5vw, 3.4rem)", fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.08, marginBottom: "1.25rem" }}>{t.titulo}</h1>
            <p style={{ fontSize: "1.05rem", lineHeight: 1.75, color: "rgba(242,242,240,0.65)", marginBottom: "2.5rem" }}>{t.sub}</p>
            <form onSubmit={enviar} style={{ border: "1px solid rgba(242,242,240,0.16)", background: "rgba(242,242,240,0.025)", padding: "2rem", textAlign: "left" }}>
              <input
                type="email"
                value={email}
                autoComplete="email"
                onChange={(e) => { setEmail(e.target.value); setError(""); }}
                placeholder={t.correo}
                className="placeholder:text-[#F2F2F0]/30"
                style={{ width: "100%", background: "transparent", border: "none", borderBottom: "1px solid rgba(242,242,240,0.22)", padding: "0.75rem 0", fontSize: "1rem", color: "#F2F2F0", outline: "none", marginBottom: "1.5rem", boxSizing: "border-box" }}
              />
              <label style={{ display: "flex", gap: "0.7rem", alignItems: "flex-start", fontSize: "0.85rem", color: "rgba(242,242,240,0.55)", lineHeight: 1.6, marginBottom: "1.5rem", cursor: "pointer" }}>
                <input type="checkbox" checked={baimena} onChange={(e) => { setBaimena(e.target.checked); setError(""); }} style={{ marginTop: "0.3rem", accentColor: CYAN }} />
                <span>
                  {t.baimena}{" "}
                  <Link href="/privacidad" style={{ color: "rgba(242,242,240,0.55)" }}>{t.privacidad}</Link>
                </span>
              </label>
              {error && <p style={{ fontSize: "0.85rem", color: "#ff6b6b", marginBottom: "1rem" }}>{error}</p>}
              <button
                type="submit"
                disabled={estado === "sending"}
                className="w-full border border-white/20 py-4 text-[0.95rem] tracking-[0.06em] text-[#F2F2F0] transition-all duration-300 hover:border-[#2ED3E6]/60 hover:text-[#2ED3E6] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: "transparent", cursor: "pointer" }}
              >
                {estado === "sending" ? t.enviando : t.boton}
              </button>
            </form>
            {linea}
          </>
        )}
      </section>
    </main>
  );
}
