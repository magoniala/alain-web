import type { Metadata } from "next";
import { Landing } from "./_paginas";

type Busqueda = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata: Metadata = {
  title: "Taldeko magia-eskolak online haurrentzat — Alain Zulaika",
  description: "Lau klase zuzenean magia arte gisa estimatzen ikasteko. 8 urtetik aurrera, gehienez 8 haur talde bakoitzeko.",
};

export default async function Page({ searchParams }: { searchParams: Busqueda }) {
  const v = (await searchParams).vista;
  return <Landing idioma="eu" vista={Array.isArray(v) ? v[0] : v} />;
}
