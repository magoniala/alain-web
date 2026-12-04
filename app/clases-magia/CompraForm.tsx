"use client";

import { useState } from "react";
import { CONTENIDO } from "./_contenido";
import type { Idioma } from "@/lib/clases-magia-reglas";

// Formulario de inscripción en dos pasos (como el de la masterclass):
//   1) datos del niño o la niña, ¿para regalar? (quien regala y mensaje), adulto y correo
//   2) lo que hay que saber ANTES de pagar (precio final con IVA, fechas, mínimo de 4,
//      grabación) y el botón «Pedido con obligación de pago» → Stripe.
// Qué se cobra y si quedan plazas lo decide el servidor (API /api/clases-magia).

const K = { bg: "#0B0B0C", fg: "#F2F2F0", cyan: "#2ED3E6", tenue: "rgba(242,242,240,0.62)", borde: "rgba(242,242,240,0.16)", caja: "rgba(242,242,240,0.04)" };
const campo: React.CSSProperties = { marginBottom: "1.2rem" };
const etiqueta: React.CSSProperties = { display: "block", fontSize: "1rem", fontWeight: 600, marginBottom: "0.4rem", color: K.fg };
const input: React.CSSProperties = {
  width: "100%", background: K.caja, border: `1px solid ${K.borde}`, borderRadius: 10, padding: "0.85rem 1rem",
  fontSize: "1rem", color: K.fg, boxSizing: "border-box", fontFamily: "inherit",
};
const boton: React.CSSProperties = {
  width: "100%", background: K.cyan, color: K.bg, border: "none", borderRadius: 999, padding: "1rem 1.25rem",
  fontSize: "1.02rem", fontWeight: 600, cursor: "pointer",
};

export default function CompraForm({ idioma, info, boton: textoBoton }: { idioma: Idioma; info: string[]; boton: string }) {
  const t = CONTENIDO[idioma].form;
  const [nombreNino, setNombreNino] = useState("");
  const [mayor8, setMayor8] = useState(false);
  const [idiomaNino, setIdiomaNino] = useState<"" | "euskera" | "castellano">("");
  const [esRegalo, setEsRegalo] = useState(false);
  const [nombreAdulto, setNombreAdulto] = useState("");
  const [email, setEmail] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [emailFamilia, setEmailFamilia] = useState("");
  const [consentimiento, setConsentimiento] = useState(false);
  const [paso, setPaso] = useState<"datos" | "resumen">("datos");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  function validar(): string {
    if (!nombreNino.trim()) return t.errores.nombre_nino;
    if (!mayor8) return t.errores.edad;
    if (!idiomaNino) return t.errores.idioma_nino;
    if (!nombreAdulto.trim()) return t.errores.nombre_adulto;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return t.errorEmail;
    if (esRegalo && emailFamilia.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailFamilia.trim())) return t.errores.email_familia;
    if (!consentimiento) return t.errores.consentimiento;
    return "";
  }

  async function pagar() {
    setCargando(true);
    setError("");
    try {
      const r = await fetch("/api/clases-magia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "pagar", idioma, email, nombreAdulto, nombreNino, mayor8, idiomaNino, esRegalo, mensajeRegalo: mensaje, emailFamilia, consentGrabacion: consentimiento }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.url) {
        window.location.href = d.url;
        return;
      }
      setError(t.errores[d.error as string] ?? (d.error === "email" ? t.errorEmail : t.errorGeneral));
      if (d.error && d.error !== "interno" && d.error !== "stripe") setPaso("datos");
    } catch {
      setError(t.errorGeneral);
    } finally {
      setCargando(false);
    }
  }

  if (paso === "resumen") {
    return (
      <div>
        <p style={{ ...etiqueta, color: K.cyan }}>{t.antesDePagar}</p>
        <ul style={{ margin: "0 0 1.4rem 0", padding: 0, listStyle: "none" }}>
          {info.map((l, i) => (
            <li key={i} style={{ lineHeight: 1.65, marginBottom: "0.55rem", fontSize: "1.02rem" }}>
              {l}
            </li>
          ))}
        </ul>
        <button type="button" style={{ ...boton, opacity: cargando ? 0.6 : 1 }} disabled={cargando} onClick={pagar}>
          {cargando ? t.cargando : textoBoton}
        </button>
        {error && <p style={{ color: "#FF8A80", marginTop: "1rem" }}>{error}</p>}
        <p style={{ marginTop: "1.2rem" }}>
          <button type="button" onClick={() => setPaso("datos")} style={{ background: "none", border: "none", color: K.tenue, textDecoration: "underline", cursor: "pointer", fontSize: "0.95rem" }}>
            {t.cambiar}
          </button>
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const e1 = validar();
        if (e1) return setError(e1);
        setError("");
        setPaso("resumen");
      }}
    >
      <div style={campo}>
        <label style={etiqueta} htmlFor="cm-nino">{t.nino}</label>
        <input id="cm-nino" style={input} value={nombreNino} onChange={(e) => setNombreNino(e.target.value)} maxLength={80} />
      </div>
      <label style={{ display: "flex", gap: "0.7rem", alignItems: "center", marginBottom: "1.2rem", cursor: "pointer" }}>
        <input type="checkbox" checked={mayor8} onChange={(e) => setMayor8(e.target.checked)} />
        <span>{t.mayor8}</span>
      </label>
      <fieldset style={{ ...campo, border: "none", padding: 0 }}>
        <legend style={etiqueta}>{t.idiomaNino}</legend>
        {(
          [
            ["euskera", t.idiomaEu],
            ["castellano", t.idiomaEs],
          ] as const
        ).map(([v, txt]) => (
          <label key={v} style={{ display: "flex", gap: "0.6rem", alignItems: "center", marginBottom: "0.4rem", cursor: "pointer" }}>
            <input type="radio" name="cm-idioma" checked={idiomaNino === v} onChange={() => setIdiomaNino(v)} />
            <span>{txt}</span>
          </label>
        ))}
      </fieldset>
      <fieldset style={{ ...campo, border: "none", padding: 0 }}>
        <legend style={etiqueta}>{t.regalo}</legend>
        {(
          [
            [false, t.regaloNo],
            [true, t.regaloSi],
          ] as const
        ).map(([v, txt]) => (
          <label key={String(v)} style={{ display: "flex", gap: "0.6rem", alignItems: "center", marginBottom: "0.4rem", cursor: "pointer" }}>
            <input type="radio" name="cm-regalo" checked={esRegalo === v} onChange={() => setEsRegalo(v)} />
            <span>{txt}</span>
          </label>
        ))}
      </fieldset>
      <div style={campo}>
        <label style={etiqueta} htmlFor="cm-adulto">{esRegalo ? t.adultoRegalo : t.adulto}</label>
        <input id="cm-adulto" style={input} value={nombreAdulto} onChange={(e) => setNombreAdulto(e.target.value)} autoComplete="name" maxLength={120} />
      </div>
      <div style={campo}>
        <label style={etiqueta} htmlFor="cm-email">{t.email}</label>
        <input id="cm-email" type="email" style={input} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={200} />
      </div>
      {esRegalo && (
        <div style={campo}>
          <label style={etiqueta} htmlFor="cm-mensaje">{t.mensaje}</label>
          <textarea id="cm-mensaje" style={{ ...input, minHeight: "6rem", resize: "vertical" }} value={mensaje} onChange={(e) => setMensaje(e.target.value)} maxLength={400} />
          <p style={{ fontSize: "0.85rem", color: K.tenue, marginTop: "0.3rem" }}>{t.mensajeAyuda}</p>
        </div>
      )}
      {esRegalo && (
        <div style={campo}>
          <label style={etiqueta} htmlFor="cm-email-familia">{t.emailFamilia}</label>
          <input id="cm-email-familia" type="email" style={input} value={emailFamilia} onChange={(e) => setEmailFamilia(e.target.value)} maxLength={200} />
          <p style={{ fontSize: "0.85rem", color: K.tenue, marginTop: "0.3rem" }}>{t.emailFamiliaAyuda}</p>
        </div>
      )}
      <label style={{ display: "flex", gap: "0.7rem", alignItems: "flex-start", marginBottom: "1.2rem", cursor: "pointer", fontSize: "0.95rem", lineHeight: 1.55 }}>
        <input type="checkbox" checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} style={{ marginTop: "0.3rem" }} />
        <span>{t.consentimiento}</span>
      </label>
      <button type="submit" style={boton}>{t.continuar}</button>
      {error && <p style={{ color: "#FF8A80", marginTop: "1rem" }}>{error}</p>}
    </form>
  );
}
