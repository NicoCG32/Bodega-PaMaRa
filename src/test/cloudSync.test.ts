import { afterEach, describe, expect, it, vi } from "vitest";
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
import { getState } from "@/lib/store";
import { initCloudSync } from "@/lib/cloudSync";
afterEach(() => {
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
    initCloudSync();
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
});
