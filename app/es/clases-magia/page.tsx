import type { Metadata } from "next";
import { Landing } from "../../clases-magia/_paginas";

type Busqueda = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata: Metadata = {
  title: "Regala magia estas Navidades · Clases de magia online — Niala · Alain Zulaika",
  description: "Cuatro clases de magia en directo, en grupo pequeño y desde casa. A partir de 8 años, máximo 8 por grupo.",
};

export default async function Page({ searchParams }: { searchParams: Busqueda }) {
  const v = (await searchParams).vista;
  return <Landing idioma="es" vista={Array.isArray(v) ? v[0] : v} />;
}
