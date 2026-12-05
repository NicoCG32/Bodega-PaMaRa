import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  resolver: undefined as undefined | ((r: { data: { session: { user: { id: string } } } }) => void),
  evento: undefined as undefined | ((e: string, s: { user: { id: string } } | null) => void),
  leer: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: () =>
        new Promise((resolve) => {
          mocks.resolver = resolve;
        }),
      onAuthStateChange: (fn: typeof mocks.evento) => {
        mocks.evento = fn;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  },
}));
vi.mock("@/lib/registro.functions", () => ({ leerBodega: mocks.leer, guardarBodega: vi.fn() }));
import { getState, subscribe } from "@/lib/store";
import { initCloudSync, sincronizarAhora } from "@/lib/cloudSync";
let detener: ReturnType<typeof initCloudSync>;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  mocks.leer.mockReset().mockResolvedValue(JSON.stringify({ registros: [], fecha: "2026-12-05" }));
});
afterEach(() => {
  detener?.();
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
});
describe("Cambio de cuenta y coordinación de pestañas", () => {
  it("una sesión antigua tardía no sustituye la nueva y las actualizaciones de caché no crean un bucle de red", async () => {
    vi.useFakeTimers();
    localStorage.clear();
    localStorage.setItem("pamara-ayn-v1", "original intacto");
    mocks.leer.mockResolvedValue(
      JSON.stringify({
        registros: [
          {
            clave: "deuda:nueva",
            revision: 1,
            eliminado: false,
            datos: {
              id: "nueva",
              cliente: "Cuenta nueva",
              codigo: "H-01",
              total: 1000,
              abonos: [],
              cuotas: [],
              creada: "2026-12-03",
            },
          },
        ],
        fecha: "2026-12-03T15:00:00Z",
      }),
    );
    detener = initCloudSync();
    mocks.evento!("SIGNED_IN", { user: { id: "cuenta-nueva" } });
    await vi.waitFor(() => expect(getState().deudas[0]?.cliente).toBe("Cuenta nueva"));
    mocks.resolver!({ data: { session: { user: { id: "cuenta-antigua" } } } });
    await Promise.resolve();
    expect(localStorage.getItem("pamara:cuenta:cuenta-antigua:base")).toBeNull();
    const llamadas = mocks.leer.mock.calls.length;
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "pamara:cuenta:cuenta-nueva:base",
        newValue: localStorage.getItem("pamara:cuenta:cuenta-nueva:base"),
      }),
    );
    await Promise.resolve();
    expect(mocks.leer).toHaveBeenCalledTimes(llamadas);
    mocks.evento!("SIGNED_OUT", null);
    expect(getState().deudas).toHaveLength(0);
    expect(localStorage.getItem("pamara-ayn-v1")).toBe("original intacto");
  });
  it("consulta una vez por minuto, no reconstruye datos sin cambios y se pausa en segundo plano", async () => {
    detener = initCloudSync();
    mocks.evento!("SIGNED_IN", { user: { id: "ana" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.leer).toHaveBeenCalledTimes(1);
    const cambio = vi.fn();
    const dejarDeEscuchar = subscribe(cambio);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.leer).toHaveBeenCalledTimes(2);
    expect(cambio).not.toHaveBeenCalled();
    dejarDeEscuchar();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await vi.advanceTimersByTimeAsync(180_000);
    expect(mocks.leer).toHaveBeenCalledTimes(2);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.leer).toHaveBeenCalledTimes(3);
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.leer).toHaveBeenCalledTimes(3);
  });
  it("respeta la desconexión y permite comprobar manualmente sin esperar al siguiente ciclo", async () => {
    detener = initCloudSync();
    mocks.evento!("SIGNED_IN", { user: { id: "ana" } });
    await vi.advanceTimersByTimeAsync(0);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(mocks.leer).toHaveBeenCalledTimes(1);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    await sincronizarAhora();
    expect(mocks.leer).toHaveBeenCalledTimes(3);
  });
  it("espacia los reintentos fallidos y la salida del área privada elimina listeners y temporizadores", async () => {
    mocks.leer.mockRejectedValue(new Error("Conexión interrumpida"));
    detener = initCloudSync();
    mocks.evento!("SIGNED_IN", { user: { id: "ana" } });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.leer).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.leer).toHaveBeenCalledTimes(2);
    detener?.();
    mocks.resolver!({ data: { session: { user: { id: "tardia" } } } });
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(mocks.leer).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    expect(localStorage.getItem("pamara:cuenta:tardia:base")).toBeNull();
    detener = undefined;
  });
});
