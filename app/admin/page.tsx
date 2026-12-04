"use client";

import { useState, useEffect } from "react";
import NewsletterTab from "./_components/NewsletterTab";
import NurtureTab from "./_components/NurtureTab";
import ArroganteTab from "./_components/ArroganteTab";
import EstadisticasGuiasTab from "./_components/EstadisticasGuiasTab";
import EmbudoEspaldaTab from "./_components/EmbudoEspaldaTab";
import MagicTab from "./_components/MagicTab";
import HojaDeRutaTab from "./_components/HojaDeRutaTab";
import AcompanamientoTab from "./_components/AcompanamientoTab";
import ValoracionTab from "./_components/ValoracionTab";
import ParqTab from "./_components/ParqTab";
import QuetalTab from "./_components/QuetalTab";
import CharlasTab from "./_components/CharlasTab";
import MagiaTab from "./_components/MagiaTab";
import LeadsTab from "./_components/LeadsTab";
import EntrenatzaileTab from "./_components/EntrenatzaileTab";
import MirariakTab from "./_components/MirariakTab";
import OpinionFamiliasTab from "./_components/OpinionFamiliasTab";
import ArretaTab from "./_components/ArretaTab";
import CorreoTab from "./_components/CorreoTab";
import PorRevisarTab from "./_components/correo/PorRevisarTab";
import TestimoniosCorreoTab from "./_components/correo/TestimoniosCorreoTab";
import MagiaTailerrakTab from "./_components/MagiaTailerrakTab";
import EventosTab from "./_components/EventosTab";
import PreventaTab from "./_components/PreventaTab";
import ClasesMagiaTab from "./_components/ClasesMagiaTab";

const TABS = ["Charlas", "Prospectos magia", "Eventos", "Leads Entrenatzaile", "Entrenatzaile", "Valoración", "PAR-Q+", "Newsletter", "Nurture", "Hoja de Ruta", "Preventa", "Acompañamiento", "Arrogante", "Estadísticas guías", "Embudo espalda", "Magic", "Opiniones eventos", "Opiniones familias", "Mirariak 2026", "Arreta", "Bandeja general", "Por revisar", "Testimonios", "Magia-tailerrak", "Clases de magia"] as const;
type Tab = (typeof TABS)[number];

// El menú lateral, agrupado por para qué se usa cada pestaña.
const GRUPOS: { titulo: string; tabs: Tab[] }[] = [
  { titulo: "Comercial", tabs: ["Charlas", "Prospectos magia", "Leads Entrenatzaile"] },
  { titulo: "Eventos", tabs: ["Eventos"] },
  { titulo: "Clientes", tabs: ["Entrenatzaile", "Valoración", "PAR-Q+", "Acompañamiento", "Hoja de Ruta", "Preventa"] },
  { titulo: "Correo", tabs: ["Por revisar", "Bandeja general", "Newsletter", "Nurture"] },
  { titulo: "Métricas", tabs: ["Estadísticas guías", "Embudo espalda"] },
  { titulo: "Magia", tabs: ["Mirariak 2026", "Magia-tailerrak", "Clases de magia", "Magic"] },
  // Lo que dicen de mí: alumnos de las charlas (Arreta), quienes contratan magia
  // (Opiniones eventos, /quetal) y las familias que vinieron (Opiniones familias).
  { titulo: "Testimonios", tabs: ["Testimonios", "Arreta", "Opiniones eventos", "Opiniones familias"] },
  { titulo: "Otros", tabs: ["Arrogante"] },
];

// Iconos de trazo, 20×20. Uno por pestaña para reconocerlas de un vistazo
// también con el menú plegado.
const ICONO: Record<Tab, React.ReactNode> = {
  Charlas: <path d="M4 5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-6l-3 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm3 3h6M7 11h4" />,
  "Prospectos magia": <path d="M4 16l6-11 6 11H4Zm6-7v4m-7 3h14M8 3l2 2 2-2" />,
  // Calendario con una marca: los eventos y su checklist.
  Eventos: <path d="M4 5h12v12H4zM4 8h12M7 3v3m6-3v3m-6 7 2 2 4-4" />,
  Entrenatzaile: <path d="M3 10h2m10 0h2M5 7v6m10-6v6M7 8v4m6-4v4M7 10h6" />,
  "Leads Entrenatzaile": <path d="M8 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 8c0-3 2-5 5-5 1.5 0 2.8.5 3.7 1.4M14 11v6m-3-3h6" />,
  Valoración: <path d="M6 3h8l3 3v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 7h6m-6 3h6m-6-6h3" />,
  "PAR-Q+": <path d="M10 17s-6-3.5-6-8a3.5 3.5 0 0 1 6-2.4A3.5 3.5 0 0 1 16 9c0 4.5-6 8-6 8Zm-3-7h2l1-2 1.5 4 1-2H15" />,
  Newsletter: <path d="M3 5h14v10H3zM3 5l7 6 7-6" />,
  Nurture: <path d="M10 17c-4-2-6-5-6-8a6 6 0 0 1 6-6 6 6 0 0 1 6 6c0 3-2 6-6 8Zm0-11v7m-3-4 3 3 3-3" />,
  // Etiqueta de precio: la preventa de las masterclasses.
  Preventa: <path d="M3 10V4h6l8 8-6 6-8-8Zm4-3h.01" />,
  "Hoja de Ruta": <path d="M4 4l4-1 4 2 4-1v13l-4 1-4-2-4 1zM8 3v13m4-11v13" />,
  Acompañamiento: <path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6 0a3 3 0 1 0 0-6M2 17c0-3 2-5 5-5s5 2 5 5m1-5c3 0 5 2 5 5" />,
  Arrogante: <path d="M10 3l2 4.5 5 .5-3.8 3.3 1.1 4.9L10 13.8 5.7 16.2l1.1-4.9L3 8l5-.5z" />,
  "Estadísticas guías": <path d="M4 16V9m4 7V5m4 11v-5m4 5V7" />,
  "Embudo espalda": <path d="M3 4h14l-5 6v5l-4 2v-7z" />,
  Magic: <path d="M4 16 14 6m-1-3 1 2 2 1-2 1-1 2-1-2-2-1 2-1zM15 11l.6 1.4L17 13l-1.4.6L15 15l-.6-1.4L13 13l1.4-.6z" />,
  // Libro abierto: los librillos de los talleres.
  "Magia-tailerrak": <path d="M10 5.5C8.5 4.3 6.3 4 3 4v11c3.3 0 5.5.3 7 1.5m0-11c1.5-1.2 3.7-1.5 7-1.5v11c-3.3 0-5.5.3-7 1.5m0-11v11" />,
  // Birrete de clase con una estrella: las clases de magia online para niños.
  "Clases de magia": <path d="M2 8l8-4 8 4-8 4-8-4Zm4 2.5V14c0 1 2 2 4 2s4-1 4-2v-3.5M18 8v5" />,
  "Mirariak 2026": <path d="M10 3a7 7 0 1 0 7 7h-7V3Zm2 0v5h5a7 7 0 0 0-5-5Z" />,
  Arreta: <path d="M4 4h12v12H4zM7 8h6M7 11h6M7 14h3" />,
  "Bandeja general": <path d="M3 11l2.5-6h9L17 11v5H3zm0 0h4l1 2h4l1-2h4" />,
  // Sobre con una marca: lo que llega al correo y pide acción.
  "Por revisar": <path d="M3 5h14v10H3zM3 5l7 6 7-6m-3 8 1.5 1.5L17 12" />,
  // Bocadillo con comillas: los testimonios que llegan por correo.
  Testimonios: <path d="M4 4h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm3 3.5v3m4-3v3" />,
  "Opiniones eventos": <path d="M4 4h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm6 2.5.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L7.1 8.6l2-.3z" />,
  // Bocadillo con una cara: lo que cuentan las familias.
  "Opiniones familias": <path d="M4 4h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm4 3.5v.5m4-.5v.5M7.5 10.5c.7.8 1.5 1.2 2.5 1.2s1.8-.4 2.5-1.2" />,
};

function Icono({ tab }: { tab: Tab }) {
  return (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {ICONO[tab]}
    </svg>
  );
}

function saludo() {
  const h = new Date().getHours();
  return h < 6 ? "Buenas noches" : h < 13 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches";
}

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [auth, setAuth] = useState(false);
  const [authError, setAuthError] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [tab, setTab] = useState<Tab>("Newsletter");
  const [plegado, setPlegado] = useState(false);
  const [menuMovil, setMenuMovil] = useState(false);

  useEffect(() => {
    // La app instalada en el móvil abre una sesión nueva cada vez: la
    // contraseña se guarda también en localStorage y se repone aquí. Las
    // pestañas siguen leyendo sessionStorage como siempre.
    try {
      if (!sessionStorage.getItem("admin_pw") && localStorage.getItem("admin_pw")) {
        sessionStorage.setItem("admin_pw", localStorage.getItem("admin_pw")!);
        sessionStorage.setItem("admin_auth", "1");
      }
    } catch {}
    setAuth(sessionStorage.getItem("admin_auth") === "1");
    setCheckingSession(false);
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && (TABS as readonly string[]).includes(t)) setTab(t as Tab);
    try {
      setPlegado(localStorage.getItem("admin_menu_plegado") === "1");
    } catch {}
  }, []);

  // Hoja de navegación del móvil: Esc la cierra y el fondo no se desplaza.
  useEffect(() => {
    if (!menuMovil) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuMovil(false);
    window.addEventListener("keydown", onKey);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previo;
    };
  }, [menuMovil]);

  // La pestaña va en la URL: recargar deja donde estabas.
  function elegir(t: Tab) {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    if (t !== "Valoración") url.searchParams.delete("valoracion");
    window.history.replaceState(null, "", url);
  }

  function plegar() {
    setPlegado(!plegado);
    try {
      localStorage.setItem("admin_menu_plegado", plegado ? "0" : "1");
    } catch {}
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setChecking(true);
    setAuthError("");
    const res = await fetch("/api/admin/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      sessionStorage.setItem("admin_auth", "1");
      sessionStorage.setItem("admin_pw", password);
      try {
        localStorage.setItem("admin_pw", password);
      } catch {}
      setAuth(true);
    } else {
      setAuthError("Contraseña incorrecta.");
    }
    setChecking(false);
  }

  function logout() {
    sessionStorage.removeItem("admin_auth");
    sessionStorage.removeItem("admin_pw");
    try {
      localStorage.removeItem("admin_pw");
    } catch {}
    setAuth(false);
  }

  if (checkingSession) return null;

  if (!auth) {
    return (
      <main className="admin flex min-h-screen items-center justify-center px-5">
        <div className="admin-fade w-full max-w-[380px] rounded-3xl border border-gray-200 bg-white p-9 shadow-[0_20px_60px_-20px_rgba(60,40,20,0.25)]">
          <div className="mb-7 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0F2240] text-[0.95rem] font-semibold text-white">AZ</span>
            <div>
              <p className="text-[1.05rem] font-semibold leading-tight">Panel</p>
              <p className="text-[0.82rem] text-gray-500">Alain Zulaika · Entrenatzaile</p>
            </div>
          </div>
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-gray-300 px-4 py-3 text-[0.95rem] outline-none"
              autoFocus
              name="password"
              autoComplete="current-password"
              aria-label="Contraseña"
              aria-invalid={!!authError}
            />
            {authError && (
              <p role="alert" className="text-sm text-[#DC2626]">
                {authError} Revisa mayúsculas y vuelve a intentarlo.
              </p>
            )}
            <button
              type="submit"
              disabled={checking || !password}
              className="w-full bg-[#1a1a1a] py-3 text-[0.95rem] font-medium text-white disabled:opacity-40"
            >
              {checking ? "Entrando…" : "Entrar"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const ancho = tab === "Valoración" || tab === "PAR-Q+" || tab === "Opiniones eventos" || tab === "Opiniones familias" || tab === "Charlas" || tab === "Mirariak 2026" || tab === "Arreta" || tab === "Bandeja general" || tab === "Por revisar" || tab === "Testimonios" ? "max-w-[1320px]" : "max-w-[1040px]";

  return (
    <main className="admin min-h-screen">
      {/* Móvil: barra arriba con desplegable */}
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-gray-200 bg-[#f6f2ec]/92 px-3 py-2.5 backdrop-blur lg:hidden">
        <button
          onClick={() => setMenuMovil(true)}
          aria-haspopup="dialog"
          aria-expanded={menuMovil}
          className="flex min-w-0 flex-1 items-center gap-3 border border-gray-200 bg-white px-3 py-2 text-left"
        >
          <span className="text-[#C47800]">
            <Icono tab={tab} />
          </span>
          <span className="min-w-0 flex-1 truncate text-[0.95rem] font-medium text-gray-900">{tab}</span>
          <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 8l5 5 5-5" />
          </svg>
        </button>
        <button onClick={logout} className="px-3 text-[0.85rem] text-gray-500">
          Salir
        </button>
      </header>

      {menuMovil && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true" aria-label="Elegir sección">
          <button aria-label="Cerrar menú" onClick={() => setMenuMovil(false)} className="absolute inset-0 h-full w-full bg-[#0F2240]/45" />
          <div className="admin-sheet absolute inset-x-0 bottom-0 max-h-[86vh] overflow-y-auto rounded-t-3xl bg-[#fbf9f5] px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300" />
            {GRUPOS.map((g) => (
              <div key={g.titulo} className="mb-4">
                <p className="mb-1.5 px-1 text-[0.85rem] font-semibold text-gray-500">{g.titulo}</p>
                <div className="grid grid-cols-2 gap-2">
                  {g.tabs.map((t) => {
                    const activa = tab === t;
                    return (
                      <button
                        key={t}
                        onClick={() => {
                          elegir(t);
                          setMenuMovil(false);
                          window.scrollTo({ top: 0 });
                        }}
                        aria-current={activa ? "page" : undefined}
                        className={`flex items-center gap-2.5 border px-3 py-3 text-left text-[0.92rem] ${
                          activa ? "border-[#0F2240] bg-white font-medium text-[#0F2240]" : "border-gray-200 bg-white/60 text-gray-700"
                        }`}
                      >
                        <span className={activa ? "text-[#C47800]" : "text-gray-400"}>
                          <Icono tab={t} />
                        </span>
                        <span className="min-w-0 leading-tight">{t}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex">
        {/* Escritorio: menú lateral */}
        <aside
          className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-gray-200 bg-[#fbf9f5] transition-[width] duration-200 lg:flex ${
            plegado ? "w-[68px]" : "w-[236px]"
          }`}
        >
          <div className={`flex items-center gap-3 px-4 pb-4 pt-5 ${plegado ? "justify-center px-0" : ""}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F2240] text-[0.8rem] font-semibold text-white">AZ</span>
            {!plegado && (
              <div className="min-w-0">
                <p className="text-[0.95rem] font-semibold leading-tight">Panel</p>
                <p className="truncate text-[0.75rem] text-gray-500">Entrenatzaile</p>
              </div>
            )}
          </div>

          <nav className="flex-1 overflow-y-auto px-3 pb-4">
            {GRUPOS.map((g) => (
              <div key={g.titulo} className="mt-4 first:mt-1">
                {!plegado && <p className="mb-1 px-2.5 text-[0.78rem] font-semibold text-gray-500">{g.titulo}</p>}
                {plegado && <div className="mx-auto mb-2 h-px w-6 bg-gray-200" />}
                {g.tabs.map((t) => {
                  const activa = tab === t;
                  return (
                    <button
                      key={t}
                      onClick={() => elegir(t)}
                      title={plegado ? t : undefined}
                      aria-current={activa ? "page" : undefined}
                      className={`relative mb-0.5 flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-[0.9rem] ${
                        plegado ? "justify-center" : ""
                      } ${
                        activa
                          ? "bg-white font-medium text-[#0F2240] shadow-[0_1px_3px_rgba(60,40,20,0.08)] ring-1 ring-gray-200 before:absolute before:bottom-2 before:left-0 before:top-2 before:w-[3px] before:rounded-full before:bg-[#C47800]"
                          : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                      }`}
                    >
                      <span className={activa ? "text-[#C47800]" : "text-gray-400"}>
                        <Icono tab={t} />
                      </span>
                      {!plegado && t}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className={`flex items-center gap-1 border-t border-gray-200 p-3 ${plegado ? "flex-col" : ""}`}>
            <button
              onClick={plegar}
              title={plegado ? "Desplegar menú" : "Plegar menú"}
              className="flex h-9 w-9 items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            >
              <svg viewBox="0 0 20 20" className={`h-4 w-4 transition-transform ${plegado ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5l-5 5 5 5" />
              </svg>
            </button>
            <button
              onClick={logout}
              title="Salir"
              className={`flex h-9 items-center gap-2 px-2.5 text-[0.85rem] text-gray-500 hover:bg-gray-100 hover:text-gray-800 ${plegado ? "w-9 justify-center px-0" : "ml-auto"}`}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3m5-3 3-3-3-3m3 3H8" />
              </svg>
              {!plegado && "Salir"}
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className={`${ancho} mx-auto px-4 pb-16 pt-4 md:px-8 md:pt-9`}>
            <div className="mb-5 md:mb-7">
              <p className="hidden text-[0.85rem] text-gray-500 md:block">
                {saludo()}, Alain ·{" "}
                {new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <h1 className="mt-0.5 text-[1.75rem] font-semibold tracking-[-0.02em] text-gray-900 max-lg:sr-only">{tab}</h1>
            </div>

            <div key={tab} className="admin-fade">
              {tab === "Charlas" && <CharlasTab />}
              {tab === "Prospectos magia" && <MagiaTab />}
              {tab === "Eventos" && <EventosTab />}
              {tab === "Leads Entrenatzaile" && <LeadsTab />}
              {tab === "Entrenatzaile" && <EntrenatzaileTab />}
              {tab === "Valoración" && <ValoracionTab />}
              {tab === "PAR-Q+" && <ParqTab />}
              {tab === "Newsletter" && <NewsletterTab />}
              {tab === "Nurture" && <NurtureTab />}
              {tab === "Hoja de Ruta" && <HojaDeRutaTab />}
              {tab === "Preventa" && <PreventaTab />}
              {tab === "Clases de magia" && <ClasesMagiaTab />}
              {tab === "Acompañamiento" && <AcompanamientoTab />}
              {tab === "Arrogante" && <ArroganteTab />}
              {tab === "Estadísticas guías" && <EstadisticasGuiasTab />}
              {tab === "Embudo espalda" && <EmbudoEspaldaTab />}
              {tab === "Magic" && <MagicTab />}
              {tab === "Opiniones eventos" && <QuetalTab />}
              {tab === "Opiniones familias" && <OpinionFamiliasTab />}
              {tab === "Mirariak 2026" && <MirariakTab />}
              {tab === "Arreta" && <ArretaTab />}
              {tab === "Bandeja general" && <CorreoTab />}
              {tab === "Por revisar" && <PorRevisarTab />}
              {tab === "Testimonios" && <TestimoniosCorreoTab />}
              {tab === "Magia-tailerrak" && <MagiaTailerrakTab />}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
