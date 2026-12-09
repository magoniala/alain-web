// Pruebas de lib/tarjeta.ts (alta de la tarjeta de magia para adultos). npm test
import test from "node:test";
import assert from "node:assert/strict";
import { ORIGEN_TARJETA, TEXTOS_ERROR, emailLimpio, gestionarAlta, idiomaDe } from "../../lib/tarjeta.ts";

type Llamada = { origen: string; email: string; idioma: string };
const falsa = (resultado: { error?: string } | Error = {}) => {
  const llamadas: Llamada[] = [];
  return {
    llamadas,
    alta: async (i: Llamada) => {
      llamadas.push(i);
      if (resultado instanceof Error) throw resultado;
      return resultado;
    },
  };
};
const REGALO = { es: "https://youtu.be/ejemplo-es", eu: "https://youtu.be/ejemplo-eu" };
const SIN_REGALO = { es: "", eu: "" };

test("alta correcta: llama a altaEmbudo con el origen tarjeta-adultos y devuelve el regalo", async () => {
  const f = falsa();
  const r = await gestionarAlta({ email: "  Ana@Correo.com ", baimena: true, idioma: "eu" }, { alta: f.alta, regalo: REGALO });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, regalo: REGALO.eu });
  assert.deepEqual(f.llamadas, [{ origen: ORIGEN_TARJETA, email: "ana@correo.com", idioma: "eu" }]);
  assert.equal(ORIGEN_TARJETA, "tarjeta-adultos");
});

test("el idioma solo puede ser es o eu; cualquier otra cosa es castellano", async () => {
  assert.equal(idiomaDe("eu"), "eu");
  for (const raro of ["es", "EU", "fr", "", null, undefined, 3, {}]) assert.equal(idiomaDe(raro), "es");
  const f = falsa();
  await gestionarAlta({ email: "a@b.co", baimena: true, idioma: "klingon" }, { alta: f.alta, regalo: SIN_REGALO });
  assert.equal(f.llamadas[0].idioma, "es");
});

test("email inválido, ausente o de más de 200 caracteres: 400 y no se da de alta", async () => {
  const largo = "a".repeat(196) + "@b.co";
  for (const email of ["", "sin-arroba", "a@b", "a b@c.de", undefined, null, 42, largo]) {
    const f = falsa();
    const r = await gestionarAlta({ email, baimena: true }, { alta: f.alta, regalo: REGALO });
    assert.equal(r.status, 400, String(email));
    assert.deepEqual(r.body, { error: TEXTOS_ERROR.es.email });
    assert.equal(f.llamadas.length, 0);
  }
  assert.equal(emailLimpio("a".repeat(195) + "@b.co"), "a".repeat(195) + "@b.co");
});

test("sin la casilla marcada (o con algo que no sea true): 400 y no se da de alta", async () => {
  for (const baimena of [false, undefined, "true", 1, null]) {
    const f = falsa();
    const r = await gestionarAlta({ email: "a@b.co", baimena, idioma: "eu" }, { alta: f.alta, regalo: REGALO });
    assert.equal(r.status, 400);
    assert.deepEqual(r.body, { error: TEXTOS_ERROR.eu.casilla });
    assert.equal(f.llamadas.length, 0);
  }
});

test("cuerpo que no es un objeto: 400 y no se da de alta", async () => {
  for (const cuerpo of [null, undefined, "texto", 7, []]) {
    const f = falsa();
    const r = await gestionarAlta(cuerpo, { alta: f.alta, regalo: REGALO });
    assert.equal(r.status, 400);
    assert.equal(f.llamadas.length, 0);
  }
});

test("si el alta falla (error devuelto o excepción): 500 y el regalo no sale", async () => {
  for (const resultado of [{ error: "boom" }, new Error("caído")]) {
    const f = falsa(resultado);
    const r = await gestionarAlta({ email: "a@b.co", baimena: true }, { alta: f.alta, regalo: REGALO });
    assert.equal(r.status, 500);
    assert.deepEqual(r.body, { error: TEXTOS_ERROR.es.fallo });
    assert.ok(!JSON.stringify(r.body).includes("youtu.be"));
  }
});

test("sin regalo configurado el alta sale igual y regalo es null", async () => {
  const f = falsa();
  const r = await gestionarAlta({ email: "a@b.co", baimena: true }, { alta: f.alta, regalo: SIN_REGALO });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, regalo: null });
});

test("las respuestas de error nunca llevan el enlace del regalo", async () => {
  const f = falsa();
  const r = await gestionarAlta({ email: "mal", baimena: true }, { alta: f.alta, regalo: REGALO });
  assert.ok(!JSON.stringify(r.body).includes("youtu.be"));
});

test("cada idioma recibe su vídeo (es por defecto, eu solo si lo pide)", async () => {
  for (const [idioma, esperado] of [["eu", REGALO.eu], ["es", REGALO.es], [undefined, REGALO.es]] as const) {
    const f = falsa();
    const r = await gestionarAlta({ email: "a@b.co", baimena: true, idioma }, { alta: f.alta, regalo: REGALO });
    assert.deepEqual(r.body, { ok: true, regalo: esperado });
  }
});
