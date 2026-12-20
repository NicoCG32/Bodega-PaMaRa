import { describe, expect, it } from "vitest";
import { descripcionRegistro } from "@/lib/registro-ui";
import {
  aplicarCambios,
  aplicarComando,
  estadoDesdeRegistros,
  type Registro,
  type Comando,
} from "@/lib/registro";

const fecha = "2026-12-06T15:00:00Z";
const inicial: Registro[] = [
  {
    clave: "producto:H-01",
    revision: 1,
    eliminado: false,
    datos: { codigo: "H-01", nombre: "Perfume", stock: 5 },
  },
];
const compra: Extract<Comando, { tipo: "compra" }> = {
  tipo: "compra",
  fecha: "2026-12-06",
  proveedor: "Proveedor",
  nota: "",
  sumarStock: true,
  referenciaCostos: true,
  lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 3, costo: 4000 }],
};
const aplicar = (rs: Registro[], c: Comando, id = "compra-1") =>
  aplicarCambios(rs, aplicarComando(rs, c, { id, fecha }));
describe("Compras y costos con historial", () => {
  it("recupera una compra anulada y su referencia retirada sin duplicar unidades", () => {
    let r = aplicar(inicial, compra);
    const original = estadoDesdeRegistros(r).compras![0]!;
    r = aplicar(
      r,
      { tipo: "anularCompra", compraId: original.id, motivo: "Anulación comprobada" },
      "anulacion",
    );
    r = aplicar(
      r,
      { tipo: "restaurar", clave: `compra:${original.id}`, revision: 1, datos: original },
      "recuperacion",
    );
    const s = estadoDesdeRegistros(r);
    expect(s.productos[0]?.stock).toBe(8);
    expect(s.costos![0]).toMatchObject({ unitario: 4000, compraId: original.id });
    expect(s.compras![0]?.anulada).toBe(false);
  });
  it("vincula compra, entrada de stock y referencia sin exponer costos en el producto público", () => {
    const s = estadoDesdeRegistros(aplicar(inicial, compra));
    expect(s.productos[0]).toMatchObject({ stock: 8 });
    expect(s.productos[0]).not.toHaveProperty("costo");
    expect(s.compras![0]).toMatchObject({ total: 12000, sumarStock: true, lineas: compra.lineas });
    expect(descripcionRegistro("compra:compra-1", s.compras![0])).toContain(
      "3 × H-01 · 100 ml a $4.000",
    );
    expect(s.costos![0]).toMatchObject({ codigo: "H-01", unitario: 4000, compraId: "compra-1" });
  });
  it("registra una compra ya ingresada sin volver a sumar existencias", () => {
    expect(
      estadoDesdeRegistros(aplicar(inicial, { ...compra, sumarStock: false })).productos[0]?.stock,
    ).toBe(5);
  });
  it("las compras y referencias posteriores no recalculan costos ni precios de ventas anteriores", () => {
    let r = aplicar(inicial, compra);
    r = aplicar(
      r,
      {
        tipo: "venta",
        cliente: { id: "ana", nombre: "Ana" },
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 2, precio: 10000, costo: 4000 }],
        abonoInicial: 0,
        cuotas: [],
      },
      "venta-1",
    );
    r = aplicar(r, { ...compra, lineas: [{ ...compra.lineas[0]!, costo: 7000 }] }, "compra-2");
    r = aplicar(
      r,
      {
        tipo: "corregirVenta",
        ventaId: "venta-1",
        motivo: "Corregir cantidad",
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 9000 }],
      },
      "correccion",
    );
    const s = estadoDesdeRegistros(r);
    expect(s.ventas![0]!.lineas[0]).toMatchObject({ cantidad: 1, precio: 9000, costo: 4000 });
    expect(descripcionRegistro("venta:venta-1", s.ventas![0])).toContain("costo $4.000");
    expect(s.costos![0]?.unitario).toBe(7000);
  });
  it("corregir y recuperar una venta conserva el costo de la versión elegida", () => {
    let r = aplicar(
      inicial,
      {
        tipo: "venta",
        cliente: { id: "ana", nombre: "Ana" },
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 10000, costo: 4000 }],
        abonoInicial: 0,
        cuotas: [],
      },
      "venta-1",
    );
    const original = estadoDesdeRegistros(r).ventas![0]!;
    r = aplicar(
      r,
      {
        tipo: "corregirVenta",
        ventaId: "venta-1",
        motivo: "Costo correcto",
        lineas: [{ ...original.lineas[0]!, costo: 5000 }],
      },
      "correccion",
    );
    r = aplicar(
      r,
      { tipo: "restaurar", clave: "venta:venta-1", revision: 1, datos: original },
      "restauracion",
    );
    expect(estadoDesdeRegistros(r).ventas![0]!.lineas[0]!.costo).toBe(4000);
  });
  it("corrige cantidades por diferencia y retira la referencia al anular, conservando la compra", () => {
    let r = aplicar(inicial, compra);
    r = aplicar(
      r,
      {
        tipo: "corregirCompra",
        compraId: "compra-1",
        lineas: [{ ...compra.lineas[0]!, cantidad: 2, costo: 5000 }],
        fecha: compra.fecha,
        proveedor: compra.proveedor,
        nota: "",
        motivo: "Cantidad y costo correctos",
      },
      "correccion",
    );
    expect(estadoDesdeRegistros(r).productos[0]?.stock).toBe(7);
    expect(estadoDesdeRegistros(r).costos![0]?.unitario).toBe(5000);
    r = aplicar(
      r,
      { tipo: "anularCompra", compraId: "compra-1", motivo: "Compra duplicada" },
      "anulacion",
    );
    const s = estadoDesdeRegistros(r);
    expect(s.productos[0]?.stock).toBe(5);
    expect(s.costos).toHaveLength(0);
    expect(s.compras![0]).toMatchObject({ anulada: true, total: 10000 });
  });
  it("no sobrescribe una referencia posterior al corregir o anular una compra anterior", () => {
    let r = aplicar(inicial, compra);
    r = aplicar(
      r,
      { tipo: "costo", costo: { codigo: "H-01", unitario: 9000 }, motivo: "Costo del nuevo lote" },
      "manual",
    );
    r = aplicar(
      r,
      { tipo: "anularCompra", compraId: "compra-1", motivo: "Compra duplicada" },
      "anulacion",
    );
    expect(estadoDesdeRegistros(r).costos![0]?.unitario).toBe(9000);
  });
  it("rechaza una anulación que dejaría stock negativo, fechas imposibles y productos repetidos", () => {
    let r = aplicar(inicial, compra);
    r = aplicar(
      r,
      { tipo: "stock", codigo: "H-01", delta: -7, motivo: "Salida comprobada" },
      "salida",
    );
    expect(() =>
      aplicar(r, { tipo: "anularCompra", compraId: "compra-1", motivo: "Compra duplicada" }),
    ).toThrow("existencias suficientes");
    expect(() => aplicar(inicial, { ...compra, fecha: "2026-02-31" })).toThrow("fecha");
    expect(() => aplicar(inicial, { ...compra, fecha: "2027-01-01" })).toThrow("futura");
    expect(() =>
      aplicar(inicial, { ...compra, lineas: [...compra.lineas, ...compra.lineas] }),
    ).toThrow("Agrupa");
  });
});
