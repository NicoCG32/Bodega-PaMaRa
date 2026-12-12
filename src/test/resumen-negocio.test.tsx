import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restoreState } from "@/lib/store";
import { ResumenNegocio } from "@/components/ResumenNegocio";

const mocks = vi.hoisted(() => ({ estado: "sincronizado", descargar: vi.fn() }));
vi.mock("@/lib/cloudSync", () => ({
  useSincronizacion: () => ({
    estado: mocks.estado,
    pendientes: mocks.estado === "pendiente" ? 1 : 0,
  }),
}));
vi.mock("@/lib/registro-ui", async (original) => ({
  ...(await original<typeof import("@/lib/registro-ui")>()),
  descargarTexto: mocks.descargar,
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-06T15:00:00Z"));
  mocks.estado = "sincronizado";
  mocks.descargar.mockClear();
  restoreState({
    ventas: [
      {
        id: "v1",
        deudaId: "v1",
        clienteId: "ana",
        cliente: "Ana",
        creada: "2026-12-03T15:00:00Z",
        total: 10000,
        lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 10000, costo: 6000 }],
      },
    ],
    deudas: [
      {
        id: "v1",
        ventaId: "v1",
        cliente: "Ana",
        codigo: "H-01",
        total: 10000,
        creada: "2026-12-03",
        cuotas: [],
        abonos: [{ monto: 5000, fecha: "2026-12-03" }],
      },
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const tarjeta = (nombre: string) =>
  within(screen.getByRole("heading", { name: nombre }).closest("article")!);
describe("Resumen del negocio desde sus controles", () => {
  it("muestra las cifras, cambia período y permite descargar el detalle con costos", () => {
    render(<ResumenNegocio />);
    expect(tarjeta("Ventas registradas").getByText("$10.000")).toBeInTheDocument();
    expect(tarjeta("Dinero recibido").getByText("$5.000")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Lo que dejan tus ventas" })).getByText("$4.000"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver registros y descargar CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Descargar resumen CSV" }));
    expect(mocks.descargar).toHaveBeenCalledWith(
      "pamara-resumen-2026-12-01-2026-12-06.csv",
      expect.stringContaining('"Costo unitario CLP"'),
      "text/csv;charset=utf-8",
    );
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect(tarjeta("Ventas registradas").getByText("$0")).toBeInTheDocument();
    expect(screen.getByText("No hay ventas registradas en este período.")).toBeInTheDocument();
  });
  it("señala resultados provisionales y bloquea la descarga mientras hay conflicto", () => {
    mocks.estado = "pendiente";
    const { unmount } = render(<ResumenNegocio />);
    expect(screen.getByRole("status")).toHaveTextContent("Resumen provisional");
    fireEvent.click(screen.getByRole("button", { name: "Ver registros y descargar CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Descargar resumen CSV" }));
    expect(mocks.descargar.mock.lastCall?.[1]).toContain('"Provisional"');
    unmount();
    mocks.estado = "conflicto";
    render(<ResumenNegocio />);
    fireEvent.click(screen.getByRole("button", { name: "Ver registros y descargar CSV" }));
    expect(screen.getByRole("button", { name: "Descargar resumen CSV" })).toBeDisabled();
  });
  it("no muestra cifras ni exporta cuando el período está invertido", () => {
    render(<ResumenNegocio />);
    fireEvent.click(screen.getByRole("button", { name: "Ver registros y descargar CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir fechas" }));
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-31" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Elige fechas válidas");
    expect(screen.queryByRole("button", { name: "Descargar resumen CSV" })).not.toBeInTheDocument();
  });
  it("no presenta cobros futuros como dinero ya recibido", () => {
    render(<ResumenNegocio />);
    fireEvent.click(screen.getByRole("button", { name: "Ver registros y descargar CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir fechas" }));
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2027-01-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "El período no puede terminar después de hoy",
    );
    expect(screen.queryByRole("button", { name: "Descargar resumen CSV" })).not.toBeInTheDocument();
  });
});
