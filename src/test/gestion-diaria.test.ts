import { describe, expect, it } from "vitest";
import {
  aplicarCambios,
  aplicarComando,
  estadoDesdeRegistros,
  ambitoRegistro,
  type Comando,
  type Registro,
} from "@/lib/registro";
import { pendientesHoy, periodoAnterior, resumenCaja, ventasSinCosto } from "@/lib/gestion-diaria";
import { resumenGestion } from "@/lib/gestion";
import { htmlInformeGestion, informeGestion } from "@/lib/informe-gestion";
const fecha = "2026-12-12T15:00:00Z",
  periodo = { desde: "2026-12-01", hasta: "2026-12-12" };
const inicial: Registro[] = [
  {
    clave: "producto:H-01",
    revision: 1,
    eliminado: false,
    datos: { codigo: "H-01", nombre: "Perfume", stock: 8 },
  },
];
const ejecutar = (r: Registro[], c: Comando, id = "op-1") =>
  aplicarCambios(r, aplicarComando(r, c, { id, fecha }));
const gasto: Extract<Comando, { tipo: "caja" }> = {
  tipo: "caja",
  sentido: "salida",
  categoria: "envases",
  medio: "efectivo",
  monto: 2000,
  fecha: "2026-12-12",
  concepto: "Envases para venta",
};
function venta() {
  return ejecutar(
    inicial,
    {
      tipo: "venta",
      cliente: { id: "ana", nombre: "Ana privada" },
      lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 10000, costo: 4000 }],
      abonoInicial: 5000,
      medio: "transferencia",
      cuotas: [{ id: "c1", monto: 5000, fecha: "2026-12-12", pagada: false }],
    },
    "venta-1",
  );
}
describe("Caja vinculada al registro versionado", () => {
  it("cuenta los cobros una sola vez y no asume que las compras están pagadas", () => {
    let r = venta();
    r = ejecutar(
      r,
      { tipo: "abono", deudaId: "venta-1", monto: 3000, medio: "efectivo" },
      "abono-1",
    );
    r = ejecutar(r, gasto, "gasto-1");
    r = ejecutar(
      r,
      {
        tipo: "compra",
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 2, costo: 4000 }],
        fecha: "2026-12-12",
        proveedor: "Proveedor",
        nota: "",
        sumarStock: false,
        referenciaCostos: false,
      },
      "compra-1",
    );
    const s = estadoDesdeRegistros(r),
      c = resumenCaja(s, periodo);
    expect(c).toMatchObject({ entradas: 8000, salidas: 2000, neto: 6000 });
    expect(c.porMedio).toContainEqual({
      medio: "efectivo",
      entradas: 3000,
      salidas: 2000,
      neto: 1000,
    });
    expect(resumenGestion(s, periodo)).toMatchObject({ comprado: 8000, recibido: 8000 });
    expect(s.productos[0]?.stock).toBe(7);
    expect(ambitoRegistro("caja:gasto-1", "ana")).toBe("ana");
  });
  it("clasifica un cobro anterior conservando identidad, fecha, importe y total recibido", () => {
    const r = ejecutar(venta(), { tipo: "abono", deudaId: "venta-1", monto: 2000 }, "antiguo");
    const s = estadoDesdeRegistros(r);
    expect(resumenCaja(s, periodo).sinMedio).toHaveLength(1);
    const cambios = aplicarComando(
      r,
      {
        tipo: "clasificarCobro",
        deudaId: "venta-1",
        abonoId: "antiguo",
        medio: "transferencia",
        motivo: "Comprobante revisado",
      },
      { id: "clasificar", fecha },
    );
    expect(cambios).toHaveLength(1);
    expect(cambios[0]).toMatchObject({ clave: "deuda:venta-1", anterior: 2, revision: 3 });
    const despues = estadoDesdeRegistros(aplicarCambios(r, cambios));
    expect(despues.deudas[0]?.abonos[1]).toMatchObject({
      id: "antiguo",
      monto: 2000,
      fecha: "2026-12-12",
      medio: "transferencia",
    });
    expect(resumenCaja(despues, periodo)).toMatchObject({ entradas: 7000, sinMedio: [] });
    expect(resumenCaja(s, periodo).sinMedio).toHaveLength(1);
  });
  it("una corrección de abono sustituye su importe en caja y conserva el medio anterior", () => {
    let r = venta();
    r = ejecutar(
      r,
      {
        tipo: "corregirAbono",
        deudaId: "venta-1",
        abonoId: "venta-1:inicial",
        monto: 4000,
        motivo: "Importe equivocado",
      },
      "correccion",
    );
    const s = estadoDesdeRegistros(r);
    expect(s.deudas[0]?.abonos[0]?.anulado).toBe(true);
    expect(s.deudas[0]?.abonos[1]?.medio).toBe("transferencia");
    expect(resumenCaja(s, periodo).entradas).toBe(4000);
  });
  it("corrige, anula y recupera un movimiento sin alterar existencias", () => {
    let r = ejecutar(inicial, gasto, "gasto-1");
    const original = estadoDesdeRegistros(r).caja![0]!;
    r = ejecutar(
      r,
      {
        ...gasto,
        tipo: "corregirCaja",
        movimientoId: "gasto-1",
        monto: 2500,
        motivo: "Precio confirmado",
      },
      "correccion",
    );
    expect(resumenCaja(estadoDesdeRegistros(r), periodo).salidas).toBe(2500);
    r = ejecutar(
      r,
      { tipo: "anularCaja", movimientoId: "gasto-1", motivo: "Registro duplicado" },
      "anulacion",
    );
    expect(resumenCaja(estadoDesdeRegistros(r), periodo).salidas).toBe(0);
    r = ejecutar(
      r,
      { tipo: "restaurar", clave: "caja:gasto-1", revision: 1, datos: original },
      "recuperar",
    );
    expect(resumenCaja(estadoDesdeRegistros(r), periodo).salidas).toBe(2000);
    expect(estadoDesdeRegistros(r).productos[0]?.stock).toBe(8);
    expect(r.find((x) => x.clave === "caja:gasto-1")?.revision).toBe(4);
  });
  it("rechaza fechas inexistentes, futuras, importe cero y categorías incompatibles", () => {
    for (const cambios of [
      { fecha: "2026-02-30" },
      { fecha: "2027-01-01" },
      { monto: 0 },
      { sentido: "entrada" as const },
    ])
      expect(() => ejecutar(inicial, { ...gasto, ...cambios })).toThrow();
  });
  it("excluye cobros posteriores y anulados del período elegido", () => {
    const s = estadoDesdeRegistros(venta());
    s.deudas[0]!.abonos.push(
      { id: "futuro", fecha: "2027-01-01", monto: 1000, medio: "efectivo" },
      { id: "anulado", fecha: "2026-12-12", monto: 1000, anulado: true },
    );
    expect(resumenCaja(s, periodo)).toMatchObject({ entradas: 5000, salidas: 0 });
  });
});
describe("Información diaria y compartible", () => {
  it("compara la misma cantidad de días incluso en años bisiestos y cambios de mes", () => {
    expect(periodoAnterior({ desde: "2024-03-01", hasta: "2024-03-31" })).toEqual({
      desde: "2024-01-30",
      hasta: "2024-02-29",
    });
    expect(periodoAnterior(periodo)).toEqual({ desde: "2026-11-19", hasta: "2026-11-30" });
    expect(() => periodoAnterior({ desde: "2026-12-12", hasta: "2026-12-01" })).toThrow();
  });
  it("separa cuentas sin compromiso de los vencimientos y descarta encargos anulados", () => {
    const s = estadoDesdeRegistros(venta());
    s.deudas.push({
      id: "sin-fecha",
      cliente: "Bea",
      codigo: "H-01",
      total: 1000,
      creada: "2026-12-01",
      abonos: [],
      cuotas: [],
    });
    s.encargos = [
      {
        id: "e1",
        cliente: "Ana",
        codigo: "H-01",
        creada: "2026-12-01",
        nota: "",
        entregado: false,
        llego: true,
      },
      {
        id: "e2",
        cliente: "Bea",
        codigo: "H-02",
        creada: "2026-12-01",
        nota: "",
        entregado: false,
        anulado: true,
      },
    ];
    s.productos.push({ codigo: "H-02", nombre: "Otro", stock: 0 });
    const p = pendientesHoy(s, "2026-12-12");
    expect(p.cobros).toHaveLength(1);
    expect(p.cobros[0]?.vencido).toBe(5000);
    expect(p.sinFecha).toHaveLength(1);
    expect(p.entregas).toHaveLength(1);
    expect(p.reponer).toHaveLength(0);
  });
  it("trata costo cero como conocido y excluye ventas anuladas de los pendientes", () => {
    const s = estadoDesdeRegistros(venta());
    s.ventas![0]!.lineas[0]!.costo = 0;
    expect(ventasSinCosto(s)).toHaveLength(0);
    s.ventas![0]!.lineas[0]!.costo = null;
    expect(ventasSinCosto(s)).toHaveLength(1);
    s.ventas![0]!.anulada = true;
    expect(ventasSinCosto(s)).toHaveLength(0);
  });
  it("el resumen conserva advertencias y escapa nombres de producto sin incluir contactos", () => {
    const s = estadoDesdeRegistros(venta());
    s.ventas![0]!.lineas[0]!.nombre = '<img src=x onerror="alert(1)">';
    const r = resumenGestion(s, periodo),
      c = resumenCaja(s, periodo),
      informe = informeGestion(r, c, true),
      html = htmlInformeGestion(informe);
    expect(html).toContain("PROVISIONAL");
    expect(html).toContain("&lt;img");
    expect(html).not.toContain("<img src=x");
    expect(informe.texto).not.toContain("Ana privada");
    expect(informe.texto).toContain("$5.000");
    expect(informe.texto).toContain("otros gastos e impuestos no están descontados");
  });
});
