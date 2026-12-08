import type { Metadata } from "next";

// noindex: a esta página se llega por el QR de la tarjeta, no por Google.
export const metadata: Metadata = {
  title: { absolute: "Un juego para sorprender en casa — Alain Zulaika" },
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
