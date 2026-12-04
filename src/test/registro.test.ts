import { describe, expect, it } from "vitest";
import {
  aplicarCambios,
  aplicarComando,
  estadoDesdeRegistros,
  type Registro,
  type Comando,
} from "@/lib/registro";
import { proximaCuota, saldo } from "@/lib/store";
import { htmlResumen, resumenCuenta } from "@/lib/resumenCuenta";
const fecha = "2026-12-03T12:00:00.000Z";
const initial: Registro[] = [
  {
    clave: "producto:H-01",
    revision: 1,
    eliminado: false,
    datos: { codigo: "H-01", nombre: "Perfume", stock: 5, precio: 17000 },
  },
];
const venta: Comando = {
  tipo: "venta",
  cliente: { id: "ana", nombre: "Ana" },
  lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 2, precio: 17000 }],
  abonoInicial: 5000,
  cuotas: [
    { id: "c1", monto: 10000, fecha: "2026-12-10", pagada: false },
    { id: "c2", monto: 19000, fecha: "2026-12-20", pagada: false },
  ],
};
function aplicar(registros: Registro[], comando: Comando, id = "venta-1") {
  return aplicarCambios(registros, aplicarComando(registros, comando, { id, fecha }));
}
describe("Ventas, pagos e historial de negocio", () => {
  it("conserva la referencia del catálogo al registrar por primera vez un perfume", () => {
    const s = estadoDesdeRegistros(
      aplicar([], { tipo: "stock", codigo: "H-01", delta: 1, motivo: "Primera llegada" }),
    );
    expect(s.productos[0]!.stock).toBe(1);
    expect(s.productos[0]!.inspiracion).toBeTruthy();
    expect(s.productos[0]!.nombre).not.toBe("H-01");
  });
  it("vincula la venta, sus unidades, la cuenta y el pago inicial", () => {
    const s = estadoDesdeRegistros(aplicar(initial, venta));
    expect(s.productos[0]!.stock).toBe(3);
    expect(s.ventas![0]!.deudaId).toBe(s.deudas[0]!.id);
    expect(s.deudas[0]!.clienteId).toBe("ana");
    expect(saldo(s.deudas[0]!)).toBe(29000);
    expect(proximaCuota(s.deudas[0]!)?.monto).toBe(10000);
    expect(s.movimientos![0]).toMatchObject({
      delta: -2,
      antes: 5,
      despues: 3,
      ventaId: "venta-1",
    });
  });
  it("no cambia nada cuando falta stock en una de varias líneas", () => {
    const c = structuredClone(venta) as Extract<Comando, { tipo: "venta" }>;
    c.lineas.push({ codigo: "M-01", nombre: "Otro", cantidad: 1, precio: 1000 });
    expect(() => aplicar(initial, c)).toThrow("existencias suficientes");
    expect(initial[0]!.revision).toBe(1);
    expect((initial[0]!.datos as { stock: number }).stock).toBe(5);
  });
  it("aplica pagos parciales a cuotas sin volver a contar el pago inicial", () => {
    const s = estadoDesdeRegistros(
      aplicar(
        aplicar(initial, venta),
        { tipo: "abono", deudaId: "venta-1", monto: 3000 },
        "abono-1",
      ),
    );
    expect(saldo(s.deudas[0]!)).toBe(26000);
    expect(proximaCuota(s.deudas[0]!)?.monto).toBe(7000);
  });
  it("corrige abonos conservando el original y su fecha", () => {
    let r = aplicar(initial, venta);
    r = aplicar(r, { tipo: "abono", deudaId: "venta-1", monto: 3000 }, "abono-1");
    r = aplicar(
      r,
      {
        tipo: "corregirAbono",
        deudaId: "venta-1",
        abonoId: "abono-1",
        monto: 4000,
        motivo: "Se anotó un importe menor",
      },
      "correccion-1",
    );
    const d = estadoDesdeRegistros(r).deudas[0]!;
    expect(d.abonos.find((a) => a.id === "abono-1")).toMatchObject({ monto: 3000, anulado: true });
    expect(d.abonos.find((a) => a.id === "correccion-1")).toMatchObject({
      monto: 4000,
      corrigeA: "abono-1",
      fecha: "2026-12-03",
    });
    expect(saldo(d)).toBe(25000);
  });
  it("rechaza sobrepagos, pagos negativos y correcciones repetidas", () => {
    const r = aplicar(initial, venta);
    expect(() => aplicar(r, { tipo: "abono", deudaId: "venta-1", monto: 40000 })).toThrow();
    expect(() => aplicar(r, { tipo: "abono", deudaId: "venta-1", monto: -1 })).toThrow();
    const corregida = aplicar(
      r,
      {
        tipo: "corregirAbono",
        deudaId: "venta-1",
        abonoId: "venta-1:inicial",
        monto: 0,
        motivo: "Se devolvió el pago",
      },
      "reverso",
    );
    expect(() =>
      aplicar(corregida, {
        tipo: "corregirAbono",
        deudaId: "venta-1",
        abonoId: "venta-1:inicial",
        monto: 1000,
        motivo: "Segundo intento",
      }),
    ).toThrow("ya fue corregido");
  });
  it("corrige cantidades y total junto con la salida real de existencias", () => {
    const r = aplicar(
      aplicar(initial, venta),
      {
        tipo: "corregirVenta",
        ventaId: "venta-1",
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 17000 }],
        motivo: "Llevó una sola unidad",
      },
      "corregir-venta",
    );
    const s = estadoDesdeRegistros(r);
    expect(s.productos[0]!.stock).toBe(4);
    expect(s.deudas[0]!.total).toBe(17000);
    expect(saldo(s.deudas[0]!)).toBe(12000);
  });
  it("anula una venta solo tras revertir sus pagos, y devuelve el inventario", () => {
    let r = aplicar(initial, venta);
    expect(() =>
      aplicar(r, { tipo: "anularVenta", ventaId: "venta-1", motivo: "Compra cancelada" }),
    ).toThrow("revierte los abonos");
    r = aplicar(
      r,
      {
        tipo: "corregirAbono",
        deudaId: "venta-1",
        abonoId: "venta-1:inicial",
        monto: 0,
        motivo: "Pago devuelto",
      },
      "reverso",
    );
    const s = estadoDesdeRegistros(
      aplicar(
        r,
        { tipo: "anularVenta", ventaId: "venta-1", motivo: "Compra cancelada" },
        "cancelar",
      ),
    );
    expect(s.productos[0]!.stock).toBe(5);
    expect(s.deudas[0]!.anulada).toBe(true);
    expect(s.ventas![0]!.anulada).toBe(true);
  });
  it("recupera una venta mediante ajustes sin eliminar pagos posteriores", () => {
    const original = aplicar(initial, venta);
    const v = estadoDesdeRegistros(original).ventas![0]!;
    let r = aplicar(
      original,
      {
        tipo: "corregirVenta",
        ventaId: "venta-1",
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 3, precio: 17000 }],
        motivo: "Se agregaron unidades",
      },
      "corregir",
    );
    r = aplicar(r, { tipo: "abono", deudaId: "venta-1", monto: 1000 }, "pago-despues");
    const s = estadoDesdeRegistros(
      aplicar(r, { tipo: "restaurar", clave: "venta:venta-1", revision: 1, datos: v }, "recuperar"),
    );
    expect(s.productos[0]!.stock).toBe(3);
    expect(s.deudas[0]!.abonos.some((a) => a.id === "pago-despues")).toBe(true);
    expect(saldo(s.deudas[0]!)).toBe(28000);
  });
  it("entrega un encargo con venta vinculada y lo reabre si se anula", () => {
    let r = aplicar(
      initial,
      {
        tipo: "encargo",
        encargo: {
          id: "pedido",
          cliente: "Ana",
          codigo: "H-01",
          entregado: false,
          llego: true,
          nota: "",
          creada: "2026-12-02",
        },
      },
      "encargo",
    );
    r = aplicar(r, { ...venta, abonoInicial: 0, encargoId: "pedido" } as Comando);
    expect(estadoDesdeRegistros(r).encargos[0]).toMatchObject({
      entregado: true,
      ventaId: "venta-1",
    });
    r = aplicar(
      r,
      { tipo: "anularVenta", ventaId: "venta-1", motivo: "Entrega cancelada" },
      "cancelacion",
    );
    expect(estadoDesdeRegistros(r).encargos[0]).toMatchObject({ entregado: false, llego: true });
    expect(estadoDesdeRegistros(r).encargos[0]!.ventaId).toBeUndefined();
  });
  it("recupera cuentas antiguas conservando los pagos actuales", () => {
    const antiguo = {
      id: "vieja",
      cliente: "Ana",
      codigo: "M-01",
      creada: "2026-12-01",
      total: 17000,
      abonos: [],
      cuotas: [],
    };
    let r = aplicar(initial, {
      tipo: "importar",
      registros: [{ clave: "deuda:vieja", datos: antiguo }],
    });
    r = aplicar(r, { tipo: "abono", deudaId: "vieja", monto: 5000 }, "pago-nuevo");
    const s = estadoDesdeRegistros(
      aplicar(
        r,
        { tipo: "restaurar", clave: "deuda:vieja", revision: 1, datos: antiguo },
        "recuperacion",
      ),
    );
    expect(saldo(s.deudas[0]!)).toBe(12000);
    expect(s.deudas[0]!.abonos[0]!.id).toBe("pago-nuevo");
  });
  it("mantiene separados clientes homónimos y usa el precio acordado", () => {
    let r = aplicar(initial, venta);
    r = aplicar(
      r,
      {
        ...venta,
        cliente: { id: "otra-ana", nombre: "Ana" },
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 19000 }],
        abonoInicial: 0,
        cuotas: [],
      } as Comando,
      "otra-venta",
    );
    const s = estadoDesdeRegistros(r);
    const resumen = resumenCuenta(s, "ana", fecha);
    expect(resumen.compras).toBe(34000);
    expect(resumen.abonos).toBe(5000);
    expect(resumen.pendiente).toBe(29000);
    expect(resumen.texto).not.toContain("19.000");
  });
  it("escapa contenido de clientes en el documento imprimible", () => {
    const html = htmlResumen('Ana <script>alert("x")</script> & familia');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert");
  });
});
