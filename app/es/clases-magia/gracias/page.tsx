import type { Metadata } from "next";
import { Gracias } from "../../../clases-magia/_paginas";

type Busqueda = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata: Metadata = { title: "Alain Zulaika", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Busqueda }) {
  const r = (await searchParams).r;
  return <Gracias idioma="es" r={Array.isArray(r) ? r[0] : r} />;
}
