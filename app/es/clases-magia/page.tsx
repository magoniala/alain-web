import type { Metadata } from "next";
import { Landing } from "../../clases-magia/_paginas";

type Busqueda = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata: Metadata = {
  title: "Clases de magia online en grupo para niños — Alain Zulaika",
  description: "Cuatro clases en directo para aprender a apreciar la magia como arte. Desde 8 años, máximo 8 niños por grupo.",
};

export default async function Page({ searchParams }: { searchParams: Busqueda }) {
  const v = (await searchParams).vista;
  return <Landing idioma="es" vista={Array.isArray(v) ? v[0] : v} />;
}
