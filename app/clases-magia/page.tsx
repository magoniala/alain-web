import type { Metadata } from "next";
import { Landing } from "./_paginas";

type Busqueda = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata: Metadata = {
  title: "Oparitu magia Gabon hauetan · Magia-eskolak online — Niala · Alain Zulaika",
  description: "Lau magia-klase zuzenean, talde txikian eta etxetik. 8 urtetik aurrera, gehienez 8 talde bakoitzeko.",
};

export default async function Page({ searchParams }: { searchParams: Busqueda }) {
  const v = (await searchParams).vista;
  return <Landing idioma="eu" vista={Array.isArray(v) ? v[0] : v} />;
}
