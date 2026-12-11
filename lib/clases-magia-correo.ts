// Correo de las clases de magia (SERVIDOR). Sale al confirmarse el pago en el webhook, y se puede
// reenviar desde el panel. Va a quien paga (no a la familia del niño si es un regalo: así no se
// estropea la sorpresa).
//
// Dos versiones según si el grupo ya está confirmado (clases_magia_config.grupo_confirmado_en):
//   · SIN confirmar (preventa): «plaza reservada», sin PDF, con el día en que se decide si hay grupo.
//   · CON el grupo confirmado: resumen completo, con los PDF del regalo (tarjeta y carta).
// Así nadie recibe nunca un regalo de unas clases que luego se cancelan.
//
// El euskera es de Álex y está SIN REPASAR por Alain.

import { sendEmail } from "@/lib/email-ses";
import { FECHAS_TEXTO, RECUENTO_TEXTO } from "@/lib/clases-magia-textos";
import { CLAVE_GRUPO_CONFIRMADO, PLAZAS_MIN, PRECIO, desglose, euros } from "@/lib/clases-magia-reglas";

export interface DatosCorreo {
  email: string;
  nombre_adulto: string | null;
  idioma: "es" | "eu";
  nombre_nino: string;
  es_regalo: boolean;
  mensaje_regalo: string | null;
  email_familia: string | null;
  importe_cent: number;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const enlace = (url: string, txt: string) => `<a href="${esc(url)}">${esc(txt)}</a>`;
const urlOk = (u?: string | null) => (u && /^https:\/\//.test(u.trim()) ? u.trim() : null);
const p = (x: string) => `<p>${x}</p>`;

export function construirCorreo(d: DatosCorreo, cfg: Record<string, string>): { asunto: string; html: string } {
  const eu = d.idioma === "eu";
  const confirmado = !!cfg[CLAVE_GRUPO_CONFIRMADO];
  const nombre = esc(d.nombre_adulto?.split(" ")[0] ?? "");
  const nino = esc(d.nombre_nino);
  const fechas = FECHAS_TEXTO[d.idioma].larga.map((f) => `<li>${esc(f)} · 18:00</li>`).join("");
  const total = euros(d.importe_cent || desglose(PRECIO).totalCent);
  const tarjeta = urlOk(cfg.pdf_tarjeta_url);
  const carta = urlOk(cfg.pdf_carta_url);
  const dia = RECUENTO_TEXTO[d.idioma];

  // --- Regalo -------------------------------------------------------------
  let regalo = "";
  if (d.es_regalo) {
    if (confirmado) {
      const pdfs = [tarjeta && enlace(tarjeta, eu ? "Opari-txartela (PDF)" : "Tarjeta regalo (PDF)"), carta && enlace(carta, eu ? "Magia-gutuna (PDF)" : "Carta mágica (PDF)")].filter(Boolean);
      regalo += eu
        ? p("<strong>Zure oparia.</strong> Inprimatu hauek, Olentzeroren edo Errege Magoen egunean haurrak eskuan izan dezan:")
        : p("<strong>Tu regalo.</strong> Imprime esto para que lo tenga en la mano el día de Papá Noel o de los Reyes:");
      regalo += pdfs.length ? `<ul>${pdfs.map((x) => `<li>${x}</li>`).join("")}</ul>` : p(eu ? "(PDFak laster bidaliko dizkizut.)" : "(Te mando los PDF en cuanto estén.)");
    } else {
      regalo += eu
        ? p(`<strong>Zure oparia.</strong> Taldea berretsi bezain laster (${dia}), opari-txartela eta magia-gutuna (PDF) bidaliko dizkizut, inprimatzeko. Ordura arte ez duzu ezer inprimatu behar: horrela ez duzu inoiz egingo ez den ezer oparituko.`)
        : p(`<strong>Tu regalo.</strong> En cuanto se confirme el grupo (el ${dia}) te mando la tarjeta regalo y la carta mágica (PDF) para imprimir. Hasta entonces no tienes nada que imprimir: así nunca regalas algo que luego no se haga.`);
    }
    if (d.mensaje_regalo) regalo += p(eu ? `Zure mezua ${nino}rentzat: «${esc(d.mensaje_regalo)}»` : `Tu mensaje para ${nino}: «${esc(d.mensaje_regalo)}»`);
    regalo += d.email_familia
      ? p(eu ? `${nino}ri (${esc(d.email_familia)}) ez diot idatziko urtarrilera arte, sorpresa ez apurtzeko.` : `A ${nino} (${esc(d.email_familia)}) no le escribo hasta enero, para no estropear la sorpresa.`)
      : p(eu ? "Esteka zuri bidaliko dizut, urtarrilean, klaseak hasi baino lehen." : "El enlace de las clases te lo mando a ti, en enero, antes de que empiecen.");
  }

  // --- El grupo -----------------------------------------------------------
  const grupoEs = confirmado
    ? p("<strong>El grupo:</strong> ¡confirmado! Las clases se hacen.")
    : p(`<strong>El grupo:</strong> es una preventa y el ${dia} te escribo para decirte si se hace. Para que haya clase hace falta que seamos ${PLAZAS_MIN}; si no llegamos, te devuelvo todo el dinero y no hay clases.`);
  const grupoEu = confirmado
    ? p("<strong>Taldea:</strong> berretsita! Klaseak egingo dira.")
    : p(`<strong>Taldea:</strong> aurre-salmenta da eta ${dia} idatziko dizut egingo den esateko. Klasea izateko ${PLAZAS_MIN} behar dira; iristen ez bagara, dirua osorik itzuliko dizut eta ez da klaserik izango.`);

  const html = eu
    ? [
        p(`Kaixo${nombre ? " " + nombre : ""}!`),
        p(confirmado ? `${nino}ren plaza berretsita dago taldeko magia-eskoletan. Ordainketa jaso da: ${total} (BEZ barne).` : `${nino}ren plaza gordeta dago taldeko magia-eskoletan. Ordainketa jaso da: ${total} (BEZ barne).`),
        p(`<strong>Lau klase online zuzenean</strong>, 45 minutu ingurukoak, 18:00etan:</p><ul>${fechas}</ul><p>`),
        grupoEu,
        regalo,
        p("<strong>Zer behar da:</strong> karta-baraja bat eta etxean egon ohi diren gauza sinpleak. Hasi aurretik zerrenda bidaliko dizut."),
        p("<strong>Konektatzeko esteka:</strong> lehen klasea baino lehen bidaliko dizut (urtarrilaren 13a baino lehen)."),
        p("<strong>Grabazioa:</strong> klaseak grabatu egiten dira eta magia-tailerrak plataformara igotzen dira, taldeko ikasleentzat bakarrik. Ez dira beste inon argitaratzen edo saltzen, adingabeak estali gabe."),
        p("<strong>Atzera egitea:</strong> 14 egun natural dituzu, arrazoirik eman gabe. Idatzi contacto@alainzulaika.com helbidera."),
        p("Alain"),
      ].join("")
    : [
        p(`Hola${nombre ? " " + nombre : ""}!`),
        p(confirmado ? `La plaza de ${nino} en las clases de magia en grupo está confirmada. He recibido el pago: ${total} (IVA incluido).` : `La plaza de ${nino} en las clases de magia en grupo está reservada. He recibido el pago: ${total} (IVA incluido).`),
        p(`<strong>Cuatro clases online en directo</strong>, de unos 45 minutos, a las 18:00:</p><ul>${fechas}</ul><p>`),
        grupoEs,
        regalo,
        p("<strong>Qué hace falta:</strong> una baraja de cartas y cosas sencillas que suele haber en casa. Antes de empezar te mando la lista."),
        p("<strong>El enlace para conectarse:</strong> te lo mando antes de la primera clase (antes del miércoles 13 de enero)."),
        p("<strong>La grabación:</strong> las clases se graban y se suben a la plataforma magia-tailerrak, solo para los alumnos del grupo. No se publican ni se venden en ningún otro sitio sin tapar antes a los menores."),
        p("<strong>Desistimiento:</strong> tienes 14 días naturales desde la compra, sin dar motivo. Escríbeme a contacto@alainzulaika.com."),
        p("Alain"),
      ].join("");

  const asunto = eu
    ? confirmado ? `${d.nombre_nino}ren plaza magia-eskoletan: taldea berretsita` : `${d.nombre_nino}ren plaza magia-eskoletan: gordeta`
    : confirmado ? `¡Hay grupo! La plaza de ${d.nombre_nino} en las clases de magia` : `Plaza reservada: ${d.nombre_nino} en las clases de magia`;
  return { asunto, html: html.replace(/<p><\/p>/g, "") };
}

/** Envía el correo. Lanza si Mailjet lo rechaza (quien llama lo apunta, nunca rompe el webhook). */
export async function enviarCorreoConfirmacion(d: DatosCorreo, cfg: Record<string, string>) {
  const { asunto, html } = construirCorreo(d, cfg);
  await sendEmail(d.nombre_adulto ? `${d.nombre_adulto.replace(/[<>"]/g, "")} <${d.email}>` : d.email, asunto, html);
}
