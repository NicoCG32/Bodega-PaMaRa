import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CajaNegocio } from "@/components/CajaNegocio";
import { CostosPendientes } from "@/components/CostosPendientes";
import { CompartirGestion } from "@/components/CompartirGestion";
import {
  aplicarCambios,
  aplicarComando,
  estadoDesdeRegistros,
  type Comando,
  type Registro,
} from "@/lib/registro";
import { conectarRegistro, getState, restoreState } from "@/lib/store";
import { resumenGestion } from "@/lib/gestion";
import { resumenCaja } from "@/lib/gestion-diaria";
const mocks = vi.hoisted(() => ({
  caja: true,
  estado: "sincronizado",
  error: vi.fn(),
  comandos: vi.fn(),
  imprimir: vi.fn(),
  escribir: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, hash }: { children: ReactNode; to: string; hash?: string }) => (
    <a href={to + (hash ? `#${hash}` : "")}>{children}</a>
  ),
}));
vi.mock("@/components/VersionesRegistro", () => ({ VersionesRegistro: () => null }));
vi.mock("@/lib/cloudSync", () => ({
  capturarVersiones: (...claves: string[]) => Object.fromEntries(claves.map((k) => [k, 1])),
  useSincronizacion: () => ({
    estado: mocks.estado,
    pendientes: 0,
    gestionDisponible: true,
    cajaDisponible: mocks.caja,
  }),
}));
let registros: Registro[], n: number;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.caja = true;
  mocks.estado = "sincronizado";
  n = 0;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-12T15:00:00Z"));
  registros = [
    {
      clave: "producto:H-01",
      revision: 1,
      eliminado: false,
      datos: { codigo: "H-01", nombre: "Perfume", stock: 5, precio: 10000 },
    },
  ];
  restoreState(estadoDesdeRegistros(registros));
  conectarRegistro((c: Comando, v) => {
    mocks.comandos(c, v);
    const id = `op-${++n}`;
    registros = aplicarCambios(
      registros,
      aplicarComando(registros, c, { id, fecha: "2026-12-12T15:00:00Z" }),
    );
    restoreState(estadoDesdeRegistros(registros));
    return id;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const vender = () => {
  registros = aplicarCambios(
    registros,
    aplicarComando(
      registros,
      {
        tipo: "venta",
        cliente: { id: "ana", nombre: "Ana" },
        lineas: [{ codigo: "H-01", nombre: "Nombre histórico", cantidad: 1, precio: 10000 }],
        abonoInicial: 5000,
        cuotas: [],
      },
      { id: "v1", fecha: "2026-12-12T15:00:00Z" },
    ),
  );
  restoreState(estadoDesdeRegistros(registros));
};
describe("Controles de gestión diaria", () => {
  it("registra una salida y exige motivo para anular con la revisión del formulario", () => {
    render(<CajaNegocio />);
    fireEvent.click(screen.getByRole("button", { name: "Registrar entrada o salida" }));
    fireEvent.change(screen.getByLabelText("Importe"), { target: { value: "2500" } });
    fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: "Pago a proveedor" } });
    fireEvent.submit(screen.getByRole("form", { name: "Registrar movimiento de caja" }));
    expect(mocks.comandos).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "caja", monto: 2500, sentido: "salida" }),
      {},
    );
    expect(getState().caja).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Corregir movimiento" }));
    expect(screen.getByRole("button", { name: "Anular con este motivo" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Motivo de la corrección"), {
      target: { value: "Registro duplicado" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Anular con este motivo" }));
    expect(getState().caja?.[0]?.anulado).toBe(true);
    expect(mocks.comandos).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: "anularCaja", motivo: "Registro duplicado" }),
      { "caja:op-1": 1 },
    );
  });
  it("clasifica un cobro sin reenviar ni modificar su importe", () => {
    vender();
    render(<CajaNegocio />);
    fireEvent.click(screen.getByRole("button", { name: "Clasificar medio" }));
    fireEvent.change(screen.getByLabelText("Medio del pago"), {
      target: { value: "transferencia" },
    });
    fireEvent.change(screen.getByLabelText("Motivo"), {
      target: { value: "Comprobante revisado" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Clasificar cobro" }));
    expect(mocks.comandos).toHaveBeenLastCalledWith(
      {
        tipo: "clasificarCobro",
        deudaId: "v1",
        abonoId: "v1:inicial",
        medio: "transferencia",
        motivo: "Comprobante revisado",
      },
      { "deuda:v1": 1 },
    );
    expect(getState().deudas[0]?.abonos).toHaveLength(1);
    expect(getState().deudas[0]?.abonos[0]?.monto).toBe(5000);
  });
  it("deshabilita caja con backend anterior y rechaza fechas invertidas", () => {
    mocks.caja = false;
    render(<CajaNegocio />);
    expect(screen.getByRole("button", { name: "Registrar entrada o salida" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-12" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Elige fechas válidas");
  });
  it("completa costos mediante una corrección sin cambiar precio ni cantidades", () => {
    vender();
    render(<CostosPendientes />);
    fireEvent.click(screen.getByRole("button", { name: "Completar costos de ventas (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Completar costo" }));
    fireEvent.change(screen.getByLabelText("Costo por unidad 1"), { target: { value: "4000" } });
    fireEvent.change(screen.getByLabelText("Motivo de la corrección"), {
      target: { value: "Costo del lote confirmado" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Corregir venta" }));
    expect(getState().ventas?.[0]?.lineas[0]).toMatchObject({
      nombre: "Nombre histórico",
      cantidad: 1,
      precio: 10000,
      costo: 4000,
    });
    expect(getState().productos.find((p) => p.codigo === "H-01")?.stock).toBe(4);
    expect(mocks.comandos).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: "corregirVenta", ventaId: "v1" }),
      { "venta:v1": 1, "deuda:v1": 1 },
    );
  });
  it("prepara un documento imprimible y bloquea su salida durante conflictos", () => {
    vender();
    const s = getState(),
      p = { desde: "2026-12-01", hasta: "2026-12-12" },
      r = resumenGestion(s, p),
      c = resumenCaja(s, p);
    vi.spyOn(window, "open").mockReturnValue({
      opener: window,
      document: { open: vi.fn(), write: mocks.escribir, close: vi.fn() },
      focus: vi.fn(),
      print: mocks.imprimir,
    } as unknown as Window);
    const { rerender } = render(
      <CompartirGestion resumen={r} caja={c} provisional={false} bloqueado={false} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Imprimir o guardar PDF" }));
    expect(mocks.imprimir).toHaveBeenCalledOnce();
    expect(mocks.escribir).toHaveBeenCalledWith(expect.stringContaining("Resumen del negocio"));
    rerender(<CompartirGestion resumen={r} caja={c} provisional={true} bloqueado={true} />);
    expect(screen.getByRole("button", { name: "Imprimir o guardar PDF" })).toBeDisabled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
