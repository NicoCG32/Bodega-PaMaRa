import { Tarjeta } from "@/routes/bodega.stock";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VentaForm } from "@/components/VentaForm";
import { VoiceCapture } from "@/components/VoiceCapture";
import { ResumenCuenta } from "@/components/ResumenCuenta";
import { DeudaCard } from "@/components/DeudaCard";
import { VersionesRegistro } from "@/components/VersionesRegistro";
import { PreciosCard } from "@/components/PreciosCard";
import { CompraForm } from "@/components/CompraForm";
import { CostosPanel } from "@/components/CostosPanel";
import { conectarRegistro, restoreState, useStore, type State } from "@/lib/store";
import {
  aplicarCambios,
  aplicarComando,
  estadoDesdeRegistros,
  type Comando,
  type Registro,
} from "@/lib/registro";

const mocks = vi.hoisted(() => ({
  estado: "sincronizado",
  error: vi.fn(),
  abrir: vi.fn(),
  versiones: vi.fn(),
  interpretar: vi.fn(),
  confirmados: [] as Registro[],
  revision: 1,
  gestionDisponible: true,
}));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-start", async (importar) => ({
  ...(await importar<typeof import("@tanstack/react-start")>()),
  useServerFn: (f: unknown) => f,
}));
vi.mock("@/lib/registro.functions", () => ({ versionesBodega: mocks.versiones }));
vi.mock("@/lib/ai.functions", () => ({ interpretar: mocks.interpretar, transcribir: vi.fn() }));
vi.mock("@/lib/cloudSync", () => ({
  capturarVersiones: (...claves: string[]) =>
    Object.fromEntries(claves.map((c) => [c, mocks.revision])),
  registrosConfirmados: () => mocks.confirmados,
  useSincronizacion: () => ({
    estado: mocks.estado,
    pendientes: 0,
    ultimo: "2026-12-03T15:00:00Z",
    cola: [],
    disponible: true,
    gestionDisponible: mocks.gestionDisponible,
  }),
}));
let registros: Registro[];
let contador: number;
const despachar = vi.fn();
function fijar(s: Partial<State>) {
  restoreState(s);
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.estado = "sincronizado";
  mocks.revision = 1;
  mocks.gestionDisponible = true;
  contador = 0;
  registros = [
    {
      clave: "producto:H-01",
      revision: 1,
      eliminado: false,
      datos: { codigo: "H-01", nombre: "Perfume", stock: 3, precio: 17000 },
    },
  ];
  mocks.confirmados = registros;
  fijar(estadoDesdeRegistros(registros));
  conectarRegistro((c: Comando, versiones) => {
    despachar(c, versiones);
    const op = { id: `operacion-${++contador}`, fecha: "2026-12-03T15:00:00Z" };
    registros = aplicarCambios(registros, aplicarComando(registros, c, op));
    fijar(estadoDesdeRegistros(registros));
    return op.id;
  });
  vi.spyOn(window, "open").mockImplementation(mocks.abrir);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("Registro y resumen desde sus controles", () => {
  it("registra una compra sin duplicar una llegada existente y propone el costo en una venta nueva", () => {
    const { unmount } = render(<CompraForm onListo={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Fecha de compra"), { target: { value: "2026-12-03" } });
    fireEvent.change(screen.getByLabelText("Producto de compra 1"), { target: { value: "H-01" } });
    fireEvent.change(screen.getByLabelText("Unidades de compra 1"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Costo de compra 1"), { target: { value: "7000" } });
    fireEvent.click(screen.getByLabelText("Sumar estas unidades al stock"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar compra" }));
    expect(despachar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "compra",
        sumarStock: false,
        lineas: [expect.objectContaining({ cantidad: 2, costo: 7000 })],
      }),
      undefined,
    );
    unmount();
    render(<VentaForm productoInicial="H-01" onListo={vi.fn()} />);
    expect(screen.getByLabelText("Costo por unidad 1")).toHaveValue(7000);
  });
  it("conserva el costo de una venta al corregirla aunque cambie la referencia", () => {
    const venta = {
      id: "v1",
      clienteId: "ana",
      cliente: "Ana",
      deudaId: "v1",
      creada: "2026-12-03T15:00:00Z",
      total: 17000,
      lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 1, precio: 17000, costo: 5000 }],
    };
    fijar({
      productos: [{ codigo: "H-01", nombre: "Perfume", stock: 3 }],
      ventas: [venta],
      costos: [{ codigo: "H-01", unitario: 9000, fecha: "2026-12-03T16:00:00Z" }],
    });
    render(<VentaForm venta={venta} onListo={vi.fn()} />);
    expect(screen.getByLabelText("Costo por unidad 1")).toHaveValue(5000);
  });
  it("un servidor anterior no muestra costos que no podría guardar", () => {
    mocks.gestionDisponible = false;
    render(<VentaForm productoInicial="H-01" onListo={vi.fn()} />);
    expect(screen.queryByLabelText("Costo por unidad 1")).not.toBeInTheDocument();
  });
  it("un costo en edición conserva el importe y la revisión aunque llegue otra referencia", () => {
    fijar({
      productos: [{ codigo: "H-01", nombre: "Perfume", stock: 3 }],
      costos: [{ codigo: "H-01", unitario: 6000, fecha: "2026-12-03T15:00:00Z" }],
    });
    render(<CostosPanel />);
    fireEvent.change(screen.getByRole("combobox", { name: "Producto" }), {
      target: { value: "H-01" },
    });
    fireEvent.change(screen.getByLabelText("Costo por unidad", { exact: true }), {
      target: { value: "6500" },
    });
    fireEvent.change(screen.getByLabelText("Motivo", { exact: true }), {
      target: { value: "Costo del lote inicial" },
    });
    mocks.revision = 2;
    act(() =>
      fijar({
        productos: [{ codigo: "H-01", nombre: "Perfume", stock: 3 }],
        costos: [{ codigo: "H-01", unitario: 9000, fecha: "2026-12-03T16:00:00Z" }],
      }),
    );
    expect(screen.getByLabelText("Costo por unidad", { exact: true })).toHaveValue(6500);
    fireEvent.click(screen.getByRole("button", { name: "Guardar costo" }));
    expect(despachar).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: "costo", costo: { codigo: "H-01", unitario: 6500 } }),
      { "costo:H-01": 1 },
    );
  });
  it("actualiza los precios sin editar cuando llega una revisión más reciente", () => {
    fijar({ precios: { base: 8000, recargoEncargo: 2000, descuentoRemate: 3000 } });
    render(<PreciosCard />);
    mocks.revision = 2;
    act(() => fijar({ precios: { base: 9000, recargoEncargo: 2500, descuentoRemate: 1000 } }));
    expect(screen.getByRole("textbox", { name: /Precio general/ })).toHaveValue("9000");
    expect(screen.getByRole("textbox", { name: /Recargo por encargo/ })).toHaveValue("2500");
    fireEvent.click(screen.getByRole("button", { name: "Guardar precios" }));
    expect(despachar).toHaveBeenLastCalledWith(
      {
        tipo: "precios",
        precios: {
          ml20: 7000,
          ml50: 12000,
          ml100: 17000,
          base: 9000,
          recargoEncargo: 2500,
          descuentoRemate: 1000,
        },
      },
      { "precios:tienda": 2 },
    );
  });

  it("conserva el borrador y su revisión al editar mientras otro dispositivo cambia precios", () => {
    fijar({ precios: { base: 8000, recargoEncargo: 2000, descuentoRemate: 3000 } });
    render(<PreciosCard />);
    fireEvent.change(screen.getByRole("textbox", { name: /Precio general/ }), {
      target: { value: "9500" },
    });
    mocks.revision = 2;
    act(() => fijar({ precios: { base: 9000, recargoEncargo: 2000, descuentoRemate: 3000 } }));
    expect(screen.getByRole("textbox", { name: /Precio general/ })).toHaveValue("9500");
    fireEvent.click(screen.getByRole("button", { name: "Guardar precios" }));
    expect(despachar).toHaveBeenLastCalledWith(
      {
        tipo: "precios",
        precios: {
          ml20: 7000,
          ml50: 12000,
          ml100: 17000,
          base: 9500,
          recargoEncargo: 2000,
          descuentoRemate: 3000,
        },
      },
      { "precios:tienda": 1 },
    );
  });

  it("vuelve a recibir precios de la nube después de guardar su propio cambio", () => {
    fijar({ precios: { base: 8000, recargoEncargo: 2000, descuentoRemate: 3000 } });
    render(<PreciosCard />);
    fireEvent.change(screen.getByRole("textbox", { name: /Precio general/ }), {
      target: { value: "8500" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar precios" }));
    mocks.revision = 3;
    act(() => fijar({ precios: { base: 9000, recargoEncargo: 2000, descuentoRemate: 3000 } }));
    expect(screen.getByRole("textbox", { name: /Precio general/ })).toHaveValue("9000");
  });

  it("un abono dictado con varias cuentas exige elegir cuál recibió el pago", async () => {
    fijar({
      clientes: [{ id: "ana", nombre: "Ana María" }],
      deudas: [
        {
          id: "cuenta-A",
          clienteId: "ana",
          cliente: "Ana",
          codigo: "H-01",
          total: 17000,
          abonos: [],
          cuotas: [],
          creada: "2026-12-01",
        },
        {
          id: "cuenta-B",
          clienteId: "ana",
          cliente: "Ana",
          codigo: "M-01",
          total: 19000,
          abonos: [],
          cuotas: [],
          creada: "2026-12-02",
        },
      ],
    });
    mocks.interpretar.mockResolvedValue({
      tipo: "abono",
      cliente: "Ana María",
      codigo: null,
      total: 1000,
      cuotas: [],
      cantidad: null,
      nota: null,
      resumen: "Recibió mil",
      texto_validado: "Ana María pagó mil",
      motor: "groq",
    });
    conectarRegistro((c) => {
      despachar(c);
      return "pago";
    });
    render(<VoiceCapture />);
    fireEvent.click(screen.getByRole("button", { name: "Prefiero escribir" }));
    fireEvent.change(screen.getByPlaceholderText("Escribe aquí lo que pasó…"), {
      target: { value: "Ana María pagó mil" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(screen.getByLabelText("Cuenta a abonar")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Sí, guardar" }));
    expect(despachar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Cuenta a abonar"), { target: { value: "cuenta-B" } });
    fireEvent.click(screen.getByRole("button", { name: "Sí, guardar" }));
    expect(despachar).toHaveBeenCalledWith({ tipo: "abono", deudaId: "cuenta-B", monto: 1000 });
  });
  it("el menos solo ajusta tras confirmar, sin venta, cliente ni fecha de venta", () => {
    const confirmar = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    render(<Tarjeta grupo={[{ codigo: "H-01", stock: 3, nombre: "Perfume" }]} />);
    const quitar = screen.getByRole("button", { name: /Quitar una unidad/ });
    fireEvent.click(quitar);
    expect(despachar).not.toHaveBeenCalled();
    fireEvent.click(quitar);
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining("Quedarán 2"));
    expect(despachar).toHaveBeenCalledTimes(1);
    const s = estadoDesdeRegistros(registros);
    expect(s.productos[0]?.stock).toBe(2);
    expect(s.productos[0]?.ultimaVenta).toBeUndefined();
    expect(s.ventas).toHaveLength(0);
    expect(s.movimientos?.[0]).toMatchObject({ antes: 3, despues: 2, delta: -1 });
  });
  it("vende F25 de 50 ml sin datos personales y actualiza solo ese envase", () => {
    registros = ["M-25", "M-25-50ML"].map((codigo) => ({
      clave: "producto:" + codigo,
      revision: 1,
      eliminado: false,
      datos: { codigo, nombre: "Burberry Her", stock: 3 },
    }));
    fijar(estadoDesdeRegistros(registros));
    render(<VentaForm productoInicial="F25" onListo={vi.fn()} />);
    expect(screen.getByText("Total $17.000")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /50 ml/ }));
    expect(screen.getByText("Total $12.000")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guardar venta" }));
    const s = estadoDesdeRegistros(registros);
    expect(s.clientes).toHaveLength(0);
    expect(s.ventas?.[0]?.total).toBe(12000);
    expect(s.productos.map((x) => x.stock)).toEqual([3, 2]);
  });
  it("guarda una venta completa una sola vez ante doble envío", () => {
    render(<VentaForm productoInicial="H-01" onListo={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
    act(() => {
      fireEvent.submit(screen.getByRole("form", { name: "Registrar venta" }));
      fireEvent.submit(screen.getByRole("form", { name: "Registrar venta" }));
    });
    expect(despachar).toHaveBeenCalledTimes(1);
    expect(despachar.mock.calls[0]![0]).toMatchObject({
      tipo: "venta",
      abonoInicial: 17000,
      lineas: [{ cantidad: 1, precio: 17000 }],
    });
    expect(screen.getByRole("button", { name: "Guardar venta" })).toBeDisabled();
  });
  it("permite varias unidades, un abono y saldo fiado", () => {
    render(
      <VentaForm
        productoInicial="H-01"
        borrador={{ cliente: "Ana", abono: 5000 }}
        onListo={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Unidades 1"), { target: { value: "2" } });
    expect(screen.getByText("Total $34.000")).toBeInTheDocument();
    fireEvent.submit(screen.getByRole("form", { name: "Registrar venta" }));
    expect(despachar.mock.calls[0]![0]).toMatchObject({
      tipo: "venta",
      abonoInicial: 5000,
      lineas: [{ cantidad: 2 }],
    });
  });
  it("conserva el formulario si faltan existencias", () => {
    fijar({ productos: [{ codigo: "H-01", nombre: "Perfume", stock: 0, precio: 17000 }] });
    registros[0] = { ...registros[0]!, datos: { codigo: "H-01", nombre: "Perfume", stock: 0 } };
    render(<VentaForm productoInicial="H-01" onListo={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
    fireEvent.submit(screen.getByRole("form", { name: "Registrar venta" }));
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("existencias suficientes"));
    expect(screen.getByRole("button", { name: "Guardar venta" })).not.toBeDisabled();
  });
  it("un abono no se duplica al enviar dos veces el formulario", () => {
    const d = {
      id: "cuenta1",
      cliente: "Ana",
      clienteId: "ana",
      codigo: "H-01",
      total: 17000,
      creada: "2026-12-03",
      cuotas: [],
      abonos: [],
    };
    registros.push({ clave: "deuda:cuenta1", revision: 1, eliminado: false, datos: d });
    fijar(estadoDesdeRegistros(registros));
    function Cuenta() {
      const s = useStore();
      return <DeudaCard d={s.deudas[0]!} />;
    }
    render(<Cuenta />);
    fireEvent.click(screen.getByRole("button", { name: "Me pagó" }));
    fireEvent.change(screen.getByLabelText("Importe del abono"), { target: { value: "5000" } });
    const form = screen.getByRole("button", { name: "Guardar abono" }).closest("form")!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(despachar).toHaveBeenCalledTimes(1);
    expect(screen.getByText("$12.000")).toBeInTheDocument();
  });
  it("la vista previa separa clientes homónimos y abre solo el texto revisado", () => {
    fijar({
      clientes: [
        { id: "ana-1", nombre: "Ana", telefono: "+56912345678" },
        { id: "ana-2", nombre: "Ana", telefono: "+56999999999" },
      ],
      deudas: [
        {
          id: "c1",
          clienteId: "ana-1",
          cliente: "Ana",
          codigo: "H-01",
          total: 17000,
          abonos: [{ monto: 5000, fecha: "2026-12-03" }],
          cuotas: [],
          creada: "2026-12-02",
        },
        {
          id: "c2",
          clienteId: "ana-2",
          cliente: "Ana",
          codigo: "M-01",
          total: 99000,
          abonos: [],
          cuotas: [],
          creada: "2026-12-02",
        },
      ],
    });
    render(<ResumenCuenta clienteInicial="ana-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Compartir resumen/ }));
    const vista = screen.getByLabelText("Vista previa del resumen") as HTMLTextAreaElement;
    expect(vista.value).toContain("Saldo pendiente: $12.000");
    expect(vista.value).not.toContain("99.000");
    fireEvent.click(screen.getByRole("button", { name: "Abrir en WhatsApp" }));
    expect(mocks.abrir).toHaveBeenCalledWith(
      `https://wa.me/56912345678?text=${encodeURIComponent(vista.value)}`,
      "_blank",
      "noopener,noreferrer",
    );
  });
  it("no permite compartir un saldo con conflictos sin resolver", () => {
    mocks.estado = "conflicto";
    fijar({
      deudas: [
        {
          id: "c1",
          cliente: "Ana",
          codigo: "H-01",
          total: 17000,
          abonos: [],
          cuotas: [],
          creada: "2026-12-02",
        },
      ],
    });
    render(<ResumenCuenta />);
    fireEvent.click(screen.getByRole("button", { name: /Compartir resumen/ }));
    expect(screen.getByRole("button", { name: "Abrir en WhatsApp" })).toBeDisabled();
    expect(mocks.abrir).not.toHaveBeenCalled();
  });
  it("recuperar una versión requiere revisar y confirmar el registro concreto", async () => {
    mocks.versiones.mockResolvedValue(
      JSON.stringify([
        {
          clave: "producto:H-01",
          revision: 2,
          datos: { codigo: "H-01", stock: 3 },
          fecha: "2026-12-03T15:00:00Z",
          actor: "dueña",
          motivo: "Corrección",
          eliminado: false,
        },
        {
          clave: "producto:H-01",
          revision: 1,
          datos: { codigo: "H-01", nombre: "Perfume", stock: 2 },
          fecha: "2026-12-02T15:00:00Z",
          actor: null,
          motivo: "Respaldo",
          eliminado: false,
        },
      ]),
    );
    render(<VersionesRegistro clave="producto:H-01" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver historial y versiones" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Revisar esta versión" })).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Revisar esta versión" }));
    expect(despachar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Recuperar esta versión" }));
    expect(despachar.mock.calls[0]![0]).toMatchObject({
      tipo: "restaurar",
      clave: "producto:H-01",
      revision: 1,
    });
    expect(despachar.mock.calls[0]![1]).toEqual({ "producto:H-01": 1 });
  });
});
