"use client";

import { useEffect, useRef, useState } from "react";

// Aparece al entrar en pantalla (fundido + subida suave) con una línea cian que se dibuja.
// Sin JavaScript o con «reducir movimiento» el contenido se ve de golpe (la página lleva un
// <noscript> que anula el estado oculto).
export default function Revelar({ children, retraso = 0, linea = true }: { children: React.ReactNode; retraso?: number; linea?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sinMovimiento = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setVisto(true)); // navegador sin observer: se ve de golpe
      return;
    }
    const obs = new IntersectionObserver(
      ([e]) => {
        if (sinMovimiento || e.isIntersecting) {
          setVisto(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="cm-rev"
      style={{
        opacity: visto ? 1 : 0,
        transform: visto ? "none" : "translateY(18px)",
        transition: `opacity 0.7s ease ${retraso}ms, transform 0.7s ease ${retraso}ms`,
      }}
    >
      {linea && <span
        aria-hidden
        style={{ display: "block", height: 2, background: "#2ED3E6", marginBottom: "1rem", width: visto ? 44 : 0, transition: `width 0.8s ease ${retraso + 250}ms` }}
      />}
      {children}
    </div>
  );
}
