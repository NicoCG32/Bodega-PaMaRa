import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PanelGestion } from "@/components/PanelGestion";
import { cobroDeVentas, evolucionGestion, rankingProductos } from "@/lib/panel-gestion";
import { resumenGestion } from "@/lib/gestion";
import type { State } from "@/lib/store";
function estado(): State {
  return {
    productos: [],
    encargos: [],
    telefonos: {},
    actualizado: "",
    ventas: [
      {
        id: "v1",
        deudaId: "d1",
        clienteId: "ana",
        cliente: "Ana",
        creada: "2026-12-03T15:00:00Z",
        total: 10000,
        lineas: [{ codigo: "H-01", nombre: "Perfume A", cantidad: 5, precio: 2000, costo: 1200 }],
      },
      {
        id: "v2",
        deudaId: "d2",
        clienteId: "bea",
        cliente: "Beatriz",
        creada: "2026-12-04T15:00:00Z",
        total: 15000,
        lineas: [{ codigo: "M-01", nombre: "Perfume B", cantidad: 1, precio: 15000 }],
      },
    ],
    deudas: [
      {
        id: "d1",
        ventaId: "v1",
        cliente: "Ana",
        codigo: "H-01",
        total: 10000,
        creada: "2026-12-03",
        cuotas: [],
        abonos: [
          { monto: 5000, fecha: "2026-12-03" },
          { monto: 2000, fecha: "2026-12-04", anulado: true },
          { monto: 1000, fecha: "2026-12-04" },
          { monto: 4000, fecha: "2027-01-01" },
        ],
      },
      {
        id: "d2",
        ventaId: "v2",
        cliente: "Beatriz",
        codigo: "M-01",
        total: 15000,
        creada: "2026-12-04",
        cuotas: [],
        abonos: [],
      },
      {
        id: "antigua",
        cliente: "Cuenta anterior",
        codigo: "H-02",
        total: 20000,
        creada: "2026-11-01",
        cuotas: [],
        abonos: [{ monto: 20000, fecha: "2026-12-02" }],
      },
    ],
  };
}
const periodo = { desde: "2026-12-01", hasta: "2026-12-06" };
afterEach(cleanup);
describe("Datos del panel visual", () => {
  it("conserva los totales de ventas y cobros y coloca cada importe en su fecha", () => {
    const r = resumenGestion(estado(), periodo),
      p = evolucionGestion(r);
    expect(p.reduce((n, x) => n + x.ventas, 0)).toBe(r.vendido);
    expect(p.reduce((n, x) => n + x.cobros, 0)).toBe(r.recibido);
    expect(p.find((x) => x.desde === "2026-12-02")).toMatchObject({ ventas: 0, cobros: 20000 });
    expect(p.find((x) => x.desde === "2026-12-03")).toMatchObject({ ventas: 10000, cobros: 5000 });
  });
  it("acota a 24 tramos los períodos largos sin crear un punto por cada día", () => {
    const r = resumenGestion(estado(), { desde: "1900-01-01", hasta: "2026-12-06" });
    const p = evolucionGestion(r);
    expect(p.length).toBeLessThanOrEqual(24);
    expect(p[0]?.desde).toBe("1900-01-01");
    expect(p.at(-1)?.hasta).toBe("2026-12-06");
    expect(p.reduce((n, x) => n + x.ventas, 0)).toBe(25000);
    expect(p.reduce((n, x) => n + x.cobros, 0)).toBe(26000);
  });
  it("distingue el cobro de estas ventas de pagos de cuentas anteriores y posteriores", () => {
    const s = estado(),
      r = resumenGestion(s, periodo);
    expect(r.recibido).toBe(26000);
    expect(cobroDeVentas(s, r)).toEqual({
      cobrado: 6000,
      pendiente: 19000,
      sinCuenta: 0,
      total: 25000,
    });
    s.deudas = s.deudas.filter((d) => d.id !== "d1");
    expect(cobroDeVentas(s, r)).toEqual({
      cobrado: 0,
      pendiente: 15000,
      sinCuenta: 10000,
      total: 25000,
    });
  });
  it("ordena por unidades o importe sin modificar el resumen original", () => {
    const r = resumenGestion(estado(), periodo),
      orden = r.productos.map((p) => p.codigo);
    expect(rankingProductos(r, "unidades")[0]?.codigo).toBe("H-01");
    expect(rankingProductos(r, "importe")[0]?.codigo).toBe("M-01");
    expect(r.productos.map((p) => p.codigo)).toEqual(orden);
  });
});
describe("Panel visual interactivo", () => {
  it("permite explorar fechas y cambiar las series y el orden de los productos", () => {
    const s = estado(),
      r = resumenGestion(s, periodo);
    render(<PanelGestion estado={s} resumen={r} />);
    const rango = screen.getByRole("slider", { name: "Explorar fechas" });
    fireEvent.change(rango, { target: { value: "2" } });
    expect(rango).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("ventas $10.000, recibido $5.000"),
    );
    const tendencia = within(screen.getByRole("region", { name: "Ventas y dinero recibido" }));
    fireEvent.click(tendencia.getByRole("button", { name: "Ventas" }));
    expect(tendencia.getByRole("button", { name: "Ventas" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    fireEvent.click(tendencia.getByRole("button", { name: "Dinero recibido" }));
    expect(tendencia.getByRole("button", { name: "Dinero recibido" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Por importe" }));
    const lista = within(
      screen.getByRole("region", { name: "Tus productos más vendidos" }),
    ).getAllByRole("listitem");
    expect(lista[0]).toHaveTextContent("F-01 · 100 ml");
    expect(screen.getByRole("progressbar", { name: "Cobertura de costos" })).toHaveAttribute(
      "aria-valuenow",
      "5",
    );
  });
  it("muestra datos vacíos y un solo día sin porcentajes inválidos ni fechas inventadas", () => {
    const s = estado(),
      r = resumenGestion(s, { desde: "2026-12-03", hasta: "2026-12-03" });
    const { unmount } = render(<PanelGestion estado={s} resumen={r} />);
    expect(screen.getByRole("slider", { name: "Explorar fechas" })).toBeDisabled();
    unmount();
    render(
      <PanelGestion
        estado={s}
        resumen={resumenGestion(s, { desde: "2026-10-01", hasta: "2026-10-01" })}
      />,
    );
    expect(screen.getByText(/No hay ventas ni cobros/)).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  });
  it("presenta un margen negativo como pérdida y mantiene visible la cobertura incompleta", () => {
    const s = estado();
    s.ventas![0]!.lineas[0]!.costo = 3000;
    render(<PanelGestion estado={s} resumen={resumenGestion(s, periodo)} />);
    expect(screen.getByText("Pérdida estimada")).toBeInTheDocument();
    expect(screen.getByText(/1 unidad queda fuera del margen/)).toBeInTheDocument();
  });
});
