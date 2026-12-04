// Correo de confirmación de las clases de magia (SERVIDOR). Sale una vez, al
// confirmarse el pago en el webhook, y se puede reenviar desde el panel.
// Va a quien paga (no a la familia del niño si es un regalo: así no se estropea
// la sorpresa). Lleva el resumen, los PDF del regalo (si hay) y lo que toca ahora.
//
// El euskera es de Álex y está SIN REPASAR por Alain.

import { sendEmail } from "@/lib/email-ses";
import { FECHAS_TEXTO, precioVisible } from "@/lib/clases-magia-textos";
import { PLAZAS_MIN, PRECIO, desglose, euros } from "@/lib/clases-magia-reglas";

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

export function construirCorreo(d: DatosCorreo, cfg: Record<string, string>): { asunto: string; html: string } {
  const eu = d.idioma === "eu";
  const nombre = esc(d.nombre_adulto?.split(" ")[0] ?? "");
  const nino = esc(d.nombre_nino);
  const fechas = FECHAS_TEXTO[d.idioma].larga.map((f) => `<li>${esc(f)} · 18:00</li>`).join("");
  const total = euros(d.importe_cent || desglose(PRECIO).totalCent);
  const tarjeta = urlOk(cfg.pdf_tarjeta_url);
  const carta = urlOk(cfg.pdf_carta_url);
  const p = (x: string) => `<p>${x}</p>`;

  let regalo = "";
  if (d.es_regalo) {
    const pdfs = [tarjeta && enlace(tarjeta, eu ? "Opari-txartela (PDF)" : "Tarjeta regalo (PDF)"), carta && enlace(carta, eu ? "Magia-gutuna (PDF)" : "Carta mágica (PDF)")].filter(Boolean);
    regalo += eu
      ? p("<strong>Zure oparia.</strong> Inprimatu hauek, Olentzeroren edo Errege Magoen egunean haurrak eskuan izan dezan:")
      : p("<strong>Tu regalo.</strong> Imprime esto para que lo tenga en la mano el día de Papá Noel o de los Reyes:");
    regalo += pdfs.length ? `<ul>${pdfs.map((x) => `<li>${x}</li>`).join("")}</ul>` : p(eu ? "(PDFak laster bidaliko dizkizut.)" : "(Te mando los PDF en cuanto estén.)");
    if (d.mensaje_regalo) regalo += p(eu ? `Zure mezua ${nino}rentzat: «${esc(d.mensaje_regalo)}»` : `Tu mensaje para ${nino}: «${esc(d.mensaje_regalo)}»`);
    regalo += d.email_familia
      ? p(eu ? `Familiari (${esc(d.email_familia)}) ez diet idatziko urtarrilera arte, sorpresa ez apurtzeko.` : `A la familia (${esc(d.email_familia)}) no les escribo hasta enero, para no estropear la sorpresa.`)
      : p(eu ? "Familiaren posta elektronikoa behar dut klaseen esteka bidaltzeko: bidali iezadazu contacto@alainzulaika.com helbidera urtarrilaren 8a baino lehen." : "Necesito el correo de la familia para mandarles el enlace de las clases: escríbemelo a contacto@alainzulaika.com antes del 8 de enero.");
  }

  const html = eu
    ? [
        p(`Kaixo${nombre ? " " + nombre : ""}!`),
        p(`${nino}ren plaza hartuta dago taldeko magia-eskoletan. Ordainketa jaso da: ${total} (BEZ barne).`),
        p(`<strong>Lau klase online zuzenean</strong>, 45 minutu ingurukoak, 18:00etan:</p><ul>${fechas}</ul><p>`),
        regalo,
        p("<strong>Zer behar da:</strong> karta-baraja bat eta goma batzuk. Ez dago beste ezer prestatzeko."),
        p("<strong>Konektatzeko esteka:</strong> lehen klasea baino lehen bidaliko dizut (urtarrilaren 13a baino lehen)."),
        p(`<strong>Taldea:</strong> urtarrilaren 8an zenbatuko dut zenbat gareneko; ${PLAZAS_MIN} baino gutxiago bagara, dirua osorik itzuliko dizut.`),
        p("<strong>Grabazioa:</strong> klaseak grabatu egiten dira eta magia-tailerrak plataformara igotzen dira, taldeko ikasleentzat bakarrik. Ez dira beste inon argitaratzen edo saltzen, adingabeak estali gabe."),
        p("<strong>Atzera egitea:</strong> 14 egun natural dituzu, arrazoirik eman gabe. Idatzi contacto@alainzulaika.com helbidera."),
        p("Alain"),
      ].join("")
    : [
        p(`Hola${nombre ? " " + nombre : ""}!`),
        p(`La plaza de ${nino} en las clases de magia en grupo está reservada. He recibido el pago: ${total} (IVA incluido).`),
        p(`<strong>Cuatro clases online en directo</strong>, de unos 45 minutos, a las 18:00:</p><ul>${fechas}</ul><p>`),
        regalo,
        p("<strong>Qué hace falta:</strong> una baraja de cartas y unas gomas elásticas. Nada más que preparar."),
        p("<strong>El enlace para conectarse:</strong> te lo mando antes de la primera clase (antes del miércoles 13 de enero)."),
        p(`<strong>El grupo:</strong> el 8 de enero cuento cuántos somos; si no llegamos a ${PLAZAS_MIN}, te devuelvo todo el dinero.`),
        p("<strong>La grabación:</strong> las clases se graban y se suben a la plataforma magia-tailerrak, solo para los alumnos del grupo. No se publican ni se venden en ningún otro sitio sin tapar antes a los menores."),
        p("<strong>Desistimiento:</strong> tienes 14 días naturales desde la compra, sin dar motivo. Escríbeme a contacto@alainzulaika.com."),
        p("Alain"),
      ].join("");

  const asunto = eu ? `${d.nombre_nino}ren plaza magia-eskoletan: laburpena` : `La plaza de ${d.nombre_nino} en las clases de magia: resumen`;
  return { asunto, html: html.replace(/<p><\/p>/g, "") };
}

/** Envía el correo. Lanza si Mailjet lo rechaza (quien llama lo apunta, nunca rompe el webhook). */
export async function enviarCorreoConfirmacion(d: DatosCorreo, cfg: Record<string, string>) {
  const { asunto, html } = construirCorreo(d, cfg);
  await sendEmail(d.nombre_adulto ? `${d.nombre_adulto.replace(/[<>"]/g, "")} <${d.email}>` : d.email, asunto, html);
}

export { precioVisible };
