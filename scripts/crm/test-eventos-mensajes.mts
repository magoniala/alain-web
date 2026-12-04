// Pruebas de lib/eventos-protocolo.ts: mensajes 1 y 4 por bloques según el formato del evento,
// idioma de los mensajes y tipo (show / recurrente). 4-12-2026. npm test
import test from "node:test";
import assert from "node:assert/strict";
import { borradorPaso, euros, formatoDe, idiomaMensajes, pasosDelEvento, type EventoBase } from "../../lib/eventos-protocolo.ts";

const lekim: EventoBase = {
  id: "lekim",
  nombre: "2026-12-18 Lekim Animaciones — Magia itinerante por bares",
  fecha_evento: "2026-12-18",
  estado_evento: "confirmado",
  tipo: "show",
  fecha_cierre: "2026-12-04",
  frontmatter: {
    show_base: "Magia de cerca itinerante: vie 18 (3 h, 9 bares) y sáb 19 (1 h, 4 bares)",
    lugar: "Bares (por confirmar con Javi)",
    via_pago: "pago tras el evento · factura el sáb 19 o dom 20-dic · IVA 21 % · IRPF 15 %",
    importe_total: 1191.85,
    importe_neto: 1044.1,
    cartel_enviado: "-",
  },
};
const salon: EventoBase = {
  ...lekim,
  id: "gv",
  nombre: "2026-12-17 Gobierno Vasco — Premios extraordinarios de Bachillerato",
  fecha_evento: "2026-12-17",
  frontmatter: { show_base: "Magia de salón", lugar: "Vitoria-Gasteiz", hora: "11:00-12:00", via_pago: "contrato, a 60 días desde la factura", importe_total: 900, importe_neto: 900 },
};

test("formato: itinerante por el texto, un solo sitio por defecto, y manda el campo formato", () => {
  assert.equal(formatoDe(lekim), "itinerante");
  assert.equal(formatoDe(salon), "sitio");
  assert.equal(formatoDe({ ...salon, frontmatter: { ...salon.frontmatter, formato: "itinerante" } }), "itinerante");
  assert.equal(formatoDe({ ...lekim, frontmatter: { ...lekim.frontmatter, formato: "sitio" } }), "sitio");
});

test("Mensaje 1 itinerante: todo numerado de seguido, locales, pago con importes y sin cartel si no aplica", () => {
  const b = borradorPaso("mensaje_1", lekim, "Javi", "2026-12-05")!;
  const t = b.texto;
  assert.match(t, /^Perfecto, Javi\./);
  assert.match(t, /\n1\. Razón social \(nombre fiscal\), NIF, dirección fiscal y el correo/);
  for (const [n, txt] of [
    [2, "La lista de locales en el orden en que voy"],
    [3, "Si cada local sabe ya que voy"],
    [4, "punto de encuentro"],
    [5, "aparcar y dónde dejo la bolsa"],
    [6, "persona de contacto durante el evento, con su móvil"],
    [7, "solo o con más magos"],
    [8, "ruido, espacio, mesas"],
  ] as const)
    assert.ok(new RegExp(`\\n${n}\\. [^\\n]*${txt.replace(/[()]/g, "\\$&")}`).test(t), `falta el punto ${n}: ${txt}`);
  assert.match(t, /\n9\. [^\n]*1\.191,85 € con IVA[^\n]*1\.044,10 € a transferir/);
  assert.doesNotMatch(t, /IVA 21 %|IRPF 15 %/, "los trozos de IVA e IRPF de «cómo se cobra» sobran");
  assert.doesNotMatch(t, /cartel/i);
  assert.match(t, /te escribo la semana del evento/i);
  assert.doesNotMatch(t, /\[sitio\]|\[hora\]/, "en un itinerante la hora y el sitio salen de la lista de locales");
  assert.match(b.nota, /varios locales/);
});

test("Mensaje 1 de un solo sitio: bloque base y cartel cuando lo lleva", () => {
  const t = borradorPaso("mensaje_1", salon, "Aitor", "2026-12-05")!.texto;
  assert.match(t, /a las 11:00 en Vitoria-Gasteiz/);
  assert.match(t, /\n2\. Lo que necesito del sitio/);
  assert.match(t, /\n3\. [^\n]*contrato, a 60 días desde la factura\. Son 900,00 € con IVA\./);
  assert.match(t, /\n4\. El cartel y el texto para difundir van incluidos/);
  assert.doesNotMatch(t, /locales/);
});

test("Mensaje 4: logística según el formato y datos de facturación si faltan", () => {
  const it = borradorPaso("mensaje_7dias", lekim, "Javi", "2026-12-11")!.texto;
  assert.match(it, /\n1\. Si la lista de locales y horarios sigue igual/);
  assert.match(it, /\n8\. Si todavía no me los has pasado: razón social/);
  assert.match(it, /punto de encuentro/);
  const sitio = borradorPaso("mensaje_7dias", salon, "Aitor", "2026-12-10")!.texto;
  assert.match(sitio, /\n1\. La ubicación exacta/);
  assert.match(sitio, /\n3\. Si todavía no me los has pasado/);
  assert.match(sitio, /a las 9:00, para montar/);
});

test("euros e idioma de los mensajes", () => {
  assert.equal(euros(1191.85), "1.191,85 €");
  assert.equal(euros("935.75"), "935,75 €");
  assert.equal(euros(""), null);
  assert.equal(idiomaMensajes("es", null), "es");
  assert.equal(idiomaMensajes("", "es"), "es");
  assert.equal(idiomaMensajes(undefined, null), "eu");
  assert.equal(idiomaMensajes("eu", "es"), "eu");
});

test("un show no sale como recurrente y una sesión solo lleva guion y maleta", () => {
  const show = pasosDelEvento(lekim, [], "2026-12-04").map((p) => p.clave);
  assert.ok(show.includes("mensaje_1") && show.includes("mensaje_7dias"));
  const sesion = pasosDelEvento({ ...lekim, nombre: "2026-12-18 Lekim Animaciones · Sesión" }, [], "2026-12-04").map((p) => p.clave);
  assert.deepEqual(sesion, ["guion", "maleta"]);
});
