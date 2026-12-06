import { describe, expect, it } from "vitest";
import { csvGestion, diaGestion, periodoGestion, resumenGestion } from "@/lib/gestion";
import type { State } from "@/lib/store";

function estado(): State {
  return {
    actualizado: "",
    productos: [],
    encargos: [],
    telefonos: {},
    ventas: [
      {
        id: "vieja",
        deudaId: "vieja",
        clienteId: "a",
        cliente: "Ana",
        creada: "2026-11-29T15:00:00Z",
        total: 10000,
        lineas: [
          { codigo: "H-01", nombre: "Nombre original", cantidad: 1, precio: 10000, costo: 6000 },
        ],
      },
      {
        id: "nueva",
        deudaId: "nueva",
        clienteId: "b",
        cliente: "Ana",
        creada: "2026-12-03T15:00:00Z",
        total: 20000,
        lineas: [
          { codigo: "H-01", nombre: "Nombre original", cantidad: 2, precio: 10000, costo: 6000 },
        ],
      },
      {
        id: "sin-costo",
        deudaId: "sin-costo",
        clienteId: "c",
        cliente: "Carmen",
        creada: "2026-12-05T15:00:00Z",
        total: 8000,
        lineas: [{ codigo: "M-01", nombre: "Otro", cantidad: 1, precio: 8000 }],
      },
      {
        id: "anulada",
        deudaId: "anulada",
        clienteId: "a",
        cliente: "Ana",
        creada: "2026-12-05T15:00:00Z",
        total: 8000,
        lineas: [{ codigo: "M-01", nombre: "Otro", cantidad: 1, precio: 8000, costo: 0 }],
        anulada: true,
      },
    ],
    deudas: [
      {
        id: "vieja",
        ventaId: "vieja",
        cliente: "Ana",
        codigo: "H-01",
        total: 10000,
        creada: "2026-11-29",
        cuotas: [],
        abonos: [
          { monto: 4000, fecha: "2026-11-30" },
          { monto: 2000, fecha: "2026-12-02" },
          { monto: 4000, fecha: "2027-01-10" },
        ],
      },
      {
        id: "nueva",
        ventaId: "nueva",
        cliente: "Ana",
        codigo: "H-01",
        total: 20000,
        creada: "2026-12-03",
        cuotas: [],
        abonos: [
          { monto: 5000, fecha: "2026-12-03", inicial: true },
          { monto: 2000, fecha: "2026-12-04", anulado: true, id: "original" },
          {
            monto: 1000,
            fecha: "2026-12-04",
            corrigeA: "original",
            registrado: "2027-01-02T00:00:00Z",
          },
          { monto: 4000, fecha: "2027-01-10" },
        ],
      },
      {
        id: "sin-costo",
        ventaId: "sin-costo",
        cliente: "Carmen",
        codigo: "M-01",
        total: 8000,
        creada: "2026-12-05",
        cuotas: [],
        abonos: [],
      },
      {
        id: "anterior",
        cliente: "Cliente anterior",
        codigo: "H-02",
        total: 5000,
        creada: "2026-11-01",
        cuotas: [],
        abonos: [{ monto: 1000, fecha: "2026-12-06" }],
      },
      {
        id: "anulada",
        cliente: "Anulada",
        codigo: "H-02",
        total: 5000,
        creada: "2026-12-01",
        cuotas: [],
        abonos: [],
        anulada: true,
      },
    ],
    compras: [
      {
        id: "c1",
        fecha: "2026-12-01",
        registrada: "2026-12-06T15:00:00Z",
        proveedor: "Proveedor",
        nota: "",
        total: 18000,
        lineas: [{ codigo: "H-01", nombre: "Original", cantidad: 3, costo: 6000 }],
        sumarStock: true,
        referenciaCostos: true,
      },
    ],
  };
}
const periodo = { desde: "2026-12-01", hasta: "2026-12-31" };
describe("Información de gestión por período", () => {
  it("separa ventas, cobros de cualquier período y saldo histórico sin usar pagos futuros", () => {
    const r = resumenGestion(estado(), periodo);
    expect(r).toMatchObject({
      vendido: 28000,
      recibido: 9000,
      pendiente: 30000,
      pendientePeriodo: 22000,
      unidades: 3,
      comprado: 18000,
      cuentasAnteriores: 1,
    });
    expect(r.ventas).toHaveLength(2);
    expect(r.cobros).toHaveLength(4);
  });
  it("usa los precios y costos de la venta, incluye cero conocido y no inventa costos ausentes", () => {
    const s = estado();
    s.productos = [{ codigo: "H-01", nombre: "Precio actual distinto", stock: 30, precio: 90000 }];
    s.costos = [{ codigo: "H-01", unitario: 50000, fecha: "2026-12-06T15:00:00Z" }];
    const r = resumenGestion(s, periodo);
    expect(r).toMatchObject({
      ventasConCosto: 20000,
      costo: 12000,
      margen: 8000,
      unidadesSinCosto: 1,
    });
    s.ventas![2]!.lineas[0]!.costo = 0;
    expect(resumenGestion(s, periodo)).toMatchObject({
      ventasConCosto: 28000,
      costo: 12000,
      margen: 16000,
      unidadesSinCosto: 0,
    });
  });
  it("conserva los límites de Chile y valida meses, días y el orden del período", () => {
    expect(diaGestion("2026-12-01T02:30:00Z")).toBe("2026-11-30");
    expect(diaGestion("2026-12-01T03:01:00Z")).toBe("2026-12-01");
    expect(diaGestion("2026-02-31")).toBeNull();
    expect(diaGestion("2026-02-31T12:00:00Z")).toBeNull();
    expect(diaGestion("2028-02-29")).toBe("2028-02-29");
    expect(periodoGestion("semana", "2026-12-06")).toEqual({
      desde: "2026-11-30",
      hasta: "2026-12-06",
    });
    expect(periodoGestion("anterior", "2027-01-03")).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-31",
    });
    expect(() => resumenGestion(estado(), { desde: "2026-12-02", hasta: "2026-12-01" })).toThrow();
  });
  it("no cuenta compras anuladas y avisa de pagos sin fecha fiable", () => {
    const s = estado();
    s.compras![0]!.anulada = true;
    s.deudas[0]!.abonos.push({ monto: 100, fecha: "sin fecha" });
    expect(resumenGestion(s, periodo)).toMatchObject({
      comprado: 0,
      pagosSinFecha: 1,
      recibido: 9000,
    });
  });
  it("exporta detalles trazables con importes numéricos y neutraliza fórmulas de texto", () => {
    const s = estado();
    s.ventas![1]!.cliente = '=HIPERVINCULO("externo")';
    const csv = csvGestion(resumenGestion(s, periodo), true);
    expect(csv).toContain('"Provisional"');
    expect(csv).toContain('"\'=HIPERVINCULO(""externo"")"');
    expect(csv).toContain('"Ventas registradas";28000');
    expect(csv).toContain('"Desconocido"');
    expect(csv).toContain('"Costo unitario CLP"');
  });
});
