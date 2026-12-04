import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { versionesBodega } from "@/lib/registro.functions";
import type { VersionRegistro } from "@/lib/registro";
import { actions } from "@/lib/store";
import { intentar, mensajeError, descripcionRegistro } from "@/lib/registro-ui";
import { capturarVersiones, registrosConfirmados, useSincronizacion } from "@/lib/cloudSync";
import { toast } from "sonner";

export function VersionesRegistro({
  clave,
  titulo = "Ver historial y versiones",
}: {
  clave: string;
  titulo?: string;
}) {
  useSincronizacion();
  const leer = useServerFn(versionesBodega);
  const [versiones, setVersiones] = useState<VersionRegistro[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [elegida, setElegida] = useState<VersionRegistro | null>(null);
  const [esperadas, setEsperadas] = useState<Record<string, number>>({});
  const actual = registrosConfirmados().find((r) => r.clave === clave);
  async function cargar(antes?: number) {
    setCargando(true);
    try {
      const nuevas = JSON.parse(
        await leer({ data: { clave, ...(antes ? { antes } : {}) } }),
      ) as VersionRegistro[];
      setVersiones((v) => (antes ? [...v, ...nuevas] : nuevas));
      setAbierto(true);
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }
  return (
    <section className="space-y-2">
      <button
        type="button"
        className="min-h-11 underline"
        disabled={cargando}
        onClick={() => (abierto ? setAbierto(false) : void cargar())}
      >
        {cargando ? "Consultando versiones…" : abierto ? "Ocultar historial" : titulo}
      </button>
      {abierto && (
        <div className="space-y-3 rounded-2xl bg-secondary/50 p-3">
          <p className="text-sm">
            Recuperar crea una nueva versión. Los pagos posteriores se conservan; una venta se
            recupera junto con su cuenta y sus existencias.
          </p>
          {!versiones.length && <p>Aún no hay versiones confirmadas en la nube.</p>}
          {versiones.map((v, i) => (
            <article key={v.revision} className="rounded-xl bg-card p-3">
              <p className="font-semibold">
                {new Date(v.fecha).toLocaleString("es-CL")} · {v.motivo}
              </p>
              <p>
                {descripcionRegistro(clave, v.datos)}
                {v.eliminado ? " · retirado" : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {v.autor || (v.actor ? `Cuenta ${v.actor.slice(-6)}` : "Respaldo anterior")} ·
                versión {v.revision}
              </p>
              {i > 0 && !v.eliminado && (
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => {
                    setElegida(v);
                    setEsperadas(capturarVersiones(clave));
                  }}
                >
                  Revisar esta versión
                </button>
              )}
            </article>
          ))}
          {versiones.length > 0 && versiones.length % 30 === 0 && (
            <button
              type="button"
              disabled={cargando}
              className="min-h-11 underline"
              onClick={() => void cargar(versiones.at(-1)!.revision)}
            >
              Cargar versiones anteriores
            </button>
          )}
          {elegida && (
            <div
              role="group"
              aria-label="Confirmar recuperación"
              className="space-y-3 rounded-xl border-2 border-primary bg-card p-4"
            >
              {actual && <p>Actual: {descripcionRegistro(clave, actual.datos)}</p>}
              <p className="font-bold">Recuperar {descripcionRegistro(clave, elegida.datos)}</p>
              <p>
                Se revisarán los datos actuales antes de guardar. Esta recuperación quedará en el
                historial.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="min-h-12 rounded-xl bg-secondary px-4"
                  onClick={() => setElegida(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="min-h-12 rounded-xl bg-primary px-4 text-primary-foreground"
                  onClick={() => {
                    if (
                      intentar(
                        () =>
                          actions.ejecutar(
                            {
                              tipo: "restaurar",
                              clave,
                              revision: elegida.revision,
                              datos: elegida.datos,
                            },
                            esperadas,
                          ),
                        "Recuperación guardada en este teléfono.",
                      )
                    ) {
                      setElegida(null);
                      setAbierto(false);
                    }
                  }}
                >
                  Recuperar esta versión
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
