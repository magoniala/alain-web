// Textos de las clases de magia que dependen de números (precio, plazas, fechas):
// los usa la página, el API (lo que se enseña antes de pagar queda guardado
// literal en la inscripción) y el nombre de la línea de Stripe.
//
// El euskera es de Álex y está SIN REPASAR por Alain.

import { PLAZAS_MAX, PLAZAS_MIN, desglose, euros, type Idioma, type PrecioConfig, PRECIO } from "@/lib/clases-magia-reglas";

/** El día del recuento (ver RECUENTO_MINIMO en las reglas), escrito a mano. */
export const RECUENTO_TEXTO = { es: "lunes 21 de diciembre", eu: "abenduaren 21ean, astelehenean" } as const;

export const NOMBRE_OFERTA: Record<Idioma, string> = {
  es: "Clases de magia online en grupo para niños y niñas",
  eu: "Taldeko magia-eskolak online, haurrentzat",
};

export const BOTON_PAGO: Record<Idioma, string> = {
  es: "Pedido con obligación de pago",
  eu: "Ordaintzeko betebeharra duen eskaera",
};

/** Las cuatro fechas, escritas a mano para no depender del Intl del servidor. */
export const FECHAS_TEXTO: Record<Idioma, { corta: string; larga: string[] }> = {
  es: {
    corta: "13, 20 y 27 de enero y 3 de febrero de 2027",
    larga: ["Miércoles 13 de enero", "Miércoles 20 de enero", "Miércoles 27 de enero", "Miércoles 3 de febrero"],
  },
  eu: {
    corta: "2027ko urtarrilaren 13an, 20an eta 27an eta otsailaren 3an",
    larga: ["Asteazkena, urtarrilaren 13a", "Asteazkena, urtarrilaren 20a", "Asteazkena, urtarrilaren 27a", "Asteazkena, otsailaren 3a"],
  },
};

/** "44 €" / "48,40 €" / "40 €": lo que ve la familia. */
export function precioVisible(p: PrecioConfig = PRECIO): string {
  return euros(desglose(p).totalCent);
}

/** La línea de precio con su desglose, para antes de pagar. */
export function lineaPrecio(l: Idioma, p: PrecioConfig = PRECIO): string {
  const d = desglose(p);
  if (d.ivaIncluido) {
    return l === "es"
      ? `Precio final: ${euros(d.totalCent)} por niño o niña, IVA incluido.`
      : `Azken prezioa: ${euros(d.totalCent)} haur bakoitzeko, BEZ barne.`;
  }
  return l === "es"
    ? `Precio final: ${euros(d.totalCent)} por niño o niña, IVA incluido (${euros(d.baseCent)} + ${euros(d.ivaCent)} de IVA al ${d.ivaPct} %).`
    : `Azken prezioa: ${euros(d.totalCent)} haur bakoitzeko, BEZ barne (${euros(d.baseCent)} + ${euros(d.ivaCent)} BEZ, % ${d.ivaPct}).`;
}

/** Lo que se enseña antes de pagar y se guarda literal en la inscripción. */
export function infoPrevia(l: Idioma, p: PrecioConfig = PRECIO): string[] {
  const f = FECHAS_TEXTO[l].corta;
  if (l === "eu") {
    return [
      lineaPrecio("eu", p),
      `Lau klase online zuzenean, 45 minutu ingurukoak, asteazkenetan 18:00etan: ${f}.`,
      `Taldeak ${PLAZAS_MIN}tik ${PLAZAS_MAX} haurrera arte. Aurre-salmenta da: ${RECUENTO_TEXTO.eu}n taldea berretsiko da. ${PLAZAS_MIN}ra iristen ez bada, dirua osorik itzultzen da eta ez dago klaserik. Opari-txartela eta gutuna egun horretan bidaliko dira.`,
      "Klaseak grabatu egiten dira eta ikasleentzako plataforma pribatu batera igotzen dira, taldeko ikasleentzat bakarrik. Ez dira beste inon argitaratzen edo saltzen, adingabeak estali gabe.",
      "Gutxieneko adina: 8 urte.",
      "Atzera egiteko eskubidea: 14 egun natural erosketa egunetik, arrazoirik eman gabe (contacto@alainzulaika.com).",
    ];
  }
  return [
    lineaPrecio("es", p),
    `Cuatro clases online en directo, de unos 45 minutos, los miércoles a las 18:00: ${f}.`,
    `Grupo de ${PLAZAS_MIN} a ${PLAZAS_MAX} alumnos. Es una preventa: el ${RECUENTO_TEXTO.es} se confirma el grupo. Si no se llega a ${PLAZAS_MIN}, se devuelve todo el dinero y no hay clases. La tarjeta y la carta del regalo se mandan ese día.`,
    "Las clases se graban y se suben a una plataforma privada, solo para los alumnos del grupo. No se publican ni se venden en ningún otro sitio sin tapar antes a los menores.",
    "Edad mínima: 8 años.",
    "Derecho de desistimiento: 14 días naturales desde la compra, sin dar motivo (contacto@alainzulaika.com).",
  ];
}

export function nombreLinea(l: Idioma): string {
  return l === "eu" ? "Magia-eskolak online taldean · 4 saio" : "Clases de magia online en grupo · 4 sesiones";
}
