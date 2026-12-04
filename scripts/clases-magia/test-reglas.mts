// Pruebas de lib/clases-magia-reglas.ts (clases de magia online en grupo). npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  PLAZAS_MAX,
  PRECIO,
  VENTAS_ABREN,
  VENTAS_CIERRAN,
  cabe,
  cuenta,
  desglose,
  estadoVenta,
  euros,
  pagadas,
  plazasOcupadas,
  type InscripcionRegla,
} from "../../lib/clases-magia-reglas.ts";

const AHORA = new Date("2026-12-14T12:00:00+01:00");
let n = 0;
const ins = (extra: Partial<InscripcionRegla> = {}): InscripcionRegla => {
  n += 1;
  return {
    id: `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`,
    estado: "pagado",
    importe_cent: 4400,
    devuelto_cent: 0,
    prueba: false,
    created_at: new Date(AHORA.getTime() - (1000 - n) * 60_000).toISOString(),
    ...extra,
  };
};

test("precio: 40 € + 10 % de IVA = 44 € (lo decidido, tipo por confirmar)", () => {
  const d = desglose({ baseCent: 4000, iva: 10, ivaIncluido: false });
  assert.deepEqual([d.totalCent, d.baseCent, d.ivaCent], [4400, 4000, 400]);
  assert.equal(euros(d.totalCent), "44 €");
});

test("precio: con el IVA al 21 % sale 48,40 €", () => {
  const d = desglose({ baseCent: 4000, iva: 21, ivaIncluido: false });
  assert.equal(d.totalCent, 4840);
  assert.equal(euros(d.totalCent), "48,40 €");
});

test("precio: 40 € con IVA dentro se cobra 40 € y se desglosa el IVA", () => {
  const d = desglose({ baseCent: 4000, iva: 10, ivaIncluido: true });
  assert.equal(d.totalCent, 4000);
  assert.equal(d.baseCent + d.ivaCent, 4000);
  assert.equal(d.ivaCent, 364);
});

test("plazas: 8 ocupadas = completa; un pago empezado hace 10 min guarda plaza, uno de hace 2 h no", () => {
  const ocho = Array.from({ length: 7 }, () => ins());
  assert.equal(estadoVenta(AHORA, ocho, { aprobada: true }), "abierta");
  const conReserva = [...ocho, ins({ estado: "pendiente", created_at: new Date(AHORA.getTime() - 10 * 60_000).toISOString() })];
  assert.equal(plazasOcupadas(conReserva, AHORA), 8);
  assert.equal(estadoVenta(AHORA, conReserva, { aprobada: true }), "completa");
  const caducada = [...ocho, ins({ estado: "pendiente", created_at: new Date(AHORA.getTime() - 120 * 60_000).toISOString() })];
  assert.equal(plazasOcupadas(caducada, AHORA), 7);
  assert.equal(estadoVenta(AHORA, caducada, { aprobada: true }), "abierta");
});

test("la última plaza: entra quien llegó antes; el segundo no cabe", () => {
  const siete = Array.from({ length: 7 }, () => ins());
  const a = ins({ estado: "pendiente", created_at: new Date(AHORA.getTime() - 5000).toISOString() });
  const b = ins({ estado: "pendiente", created_at: new Date(AHORA.getTime() - 1000).toISOString() });
  const todas = [...siete, a, b];
  assert.equal(cabe(a.id, todas, AHORA), true);
  assert.equal(cabe(b.id, todas, AHORA), false);
});

test("las compras de prueba ni ocupan plaza ni cuentan para el mínimo; las devueltas enteras tampoco", () => {
  const todas = [ins(), ins(), ins({ prueba: true }), ins({ estado: "devuelto", devuelto_cent: 4400 })];
  assert.equal(pagadas(todas), 2);
  assert.equal(plazasOcupadas(todas, AHORA), 2);
});

test("mínimo: con 3 no llega, con 4 sí; quedan libres 8 − ocupadas", () => {
  const tres = [ins(), ins(), ins()];
  assert.equal(cuenta(tres, AHORA).llega, false);
  const cuatro = [...tres, ins()];
  const c = cuenta(cuatro, AHORA);
  assert.equal(c.llega, true);
  assert.equal(c.libres, PLAZAS_MAX - 4);
});

test("estado de la venta: antes del sáb 12-dic no abre; sin aprobar no se puede pagar; el correo de prueba sí", () => {
  const antes = new Date(VENTAS_ABREN.getTime() - 60_000);
  assert.equal(estadoVenta(antes, [], { aprobada: true }), "antes");
  assert.equal(estadoVenta(AHORA, [], { aprobada: false }), "pendiente_aprobar");
  assert.equal(estadoVenta(AHORA, [], { aprobada: true }), "abierta");
  assert.equal(estadoVenta(antes, [], { aprobada: false, prueba: true }), "abierta");
  assert.equal(estadoVenta(AHORA, [], { aprobada: true, cierran: new Date("2026-12-13T00:00:00+01:00") }), "cerrada");
});

test("precio vigente: 40 € con el IVA dentro (decidido el 4-dic: se vende a particulares)", () => {
  assert.equal(PRECIO.ivaIncluido, true);
  assert.equal(desglose(PRECIO).totalCent, 4000);
});

test("la venta cierra el 4-ene a las 23:59, pero las pruebas de Alain siguen pudiendo comprar", () => {
  assert.ok(VENTAS_CIERRAN);
  const justoAntes = new Date("2027-01-04T23:00:00+01:00");
  const despues = new Date("2027-01-05T00:30:00+01:00");
  assert.equal(estadoVenta(justoAntes, [], { confirmado: true }), "abierta");
  assert.equal(estadoVenta(despues, [], { confirmado: true }), "cerrada");
});

test("preventa: pasado el 20-dic sin grupo confirmado nadie puede pagar; con grupo confirmado, sí", () => {
  const preventa = new Date("2026-12-18T12:00:00+01:00");
  const recuento = new Date("2026-12-21T10:00:00+01:00");
  assert.equal(estadoVenta(preventa, [], {}), "abierta");
  assert.equal(estadoVenta(recuento, [], {}), "en_recuento");
  assert.equal(estadoVenta(recuento, [], { confirmado: true }), "abierta");
  // las pruebas de Alain siguen pudiendo comprar
  assert.equal(estadoVenta(recuento, [], { prueba: true }), "abierta");
});
