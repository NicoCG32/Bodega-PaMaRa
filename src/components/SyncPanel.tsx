import { useState } from "react";
import { toast } from "sonner";
import {
  copiaLocal,
  cargarCopiaRecuperacion,
  diferenciasAnteriores,
  datosAnteriores,
  registrosConfirmados,
  revisarCambio,
  sincronizarAhora,
  useSincronizacion,
} from "@/lib/cloudSync";
import { actions } from "@/lib/store";
import { tituloComando } from "@/lib/registro";
import {
  descargarTexto,
  intentar,
  mensajeError,
  descripcionRegistro,
  descripcionComando,
} from "@/lib/registro-ui";
import type { ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { respaldoAnteriorBodega } from "@/lib/registro.functions";
import { clp } from "@/lib/store";

export function CuentaLista({ children }: { children: ReactNode }) {
  const s = useSincronizacion();
  return (
    <>
      <SyncPanel />
      {s.disponible ? (
        children
      ) : (
        <>
          <p className="py-5">
            {s.estado === "error"
              ? "Conecta para abrir esta cuenta por primera vez. Puedes guardar una copia de los datos de este teléfono."
              : "Abriendo tus registros…"}
          </p>
          {s.estado === "error" && <RecuperacionPanel />}
        </>
      )}
    </>
  );
}

export function SyncPanel() {
  const s = useSincronizacion();
  const [ocupado, setOcupado] = useState(false);
  const [comprobando, setComprobando] = useState(false);
  const textos = {
    cargando: "Comprobando tu cuenta…",
    sincronizado: "Sincronizado con la nube",
    pendiente: `Guardado en este teléfono · ${s.pendientes} por sincronizar`,
    conflicto: "Hay un cambio que necesita revisión",
    error: s.pendientes
      ? `Guardado en este teléfono · ${s.pendientes} por sincronizar`
      : "No se pudo comprobar la nube",
  };
  const primero = s.cola.find((p) => p.estado === "conflicto");
  return (
    <section
      className="mb-5 space-y-3 rounded-2xl border border-border bg-card p-3"
      aria-label="Estado de sincronización"
    >
      <p role="status" className="text-sm font-semibold">
        {textos[s.estado]}
      </p>
      {s.mensaje && <p className="text-sm text-muted-foreground">{s.mensaje}</p>}
      {s.ultimo && (
        <p className="text-xs text-muted-foreground">
          Última comprobación: {new Date(s.ultimo).toLocaleString("es-CL")}
        </p>
      )}
      {(s.estado === "error" || s.estado === "pendiente") && (
        <button
          type="button"
          className="min-h-11 underline"
          disabled={comprobando}
          onClick={async () => {
            setComprobando(true);
            try {
              await sincronizarAhora();
            } finally {
              setComprobando(false);
            }
          }}
        >
          {comprobando ? "Comprobando cambios…" : "Volver a sincronizar"}
        </button>
      )}
      {primero && (
        <div className="space-y-3 rounded-xl bg-secondary p-3">
          <h3 className="font-bold">{tituloComando(primero.operacion.comando)}</h3>
          <p>
            <b>Tu cambio:</b> {descripcionComando(primero.operacion.comando)}
          </p>
          <p>{primero.problema}</p>
          {primero.conflictos?.map((c) => {
            const actual = registrosConfirmados().find((r) => r.clave === c.clave);
            return (
              <p key={c.clave} className="text-sm">
                <b>Ahora en la nube:</b>{" "}
                {actual
                  ? descripcionRegistro(c.clave, actual.datos)
                  : "Registro nuevo o no encontrado"}
              </p>
            );
          })}
          <p className="text-sm">
            Tu cambio se conserva. Reintentar lo recalcula usando los datos actuales; descartar
            conserva la copia local del intento.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["reintentar", "descartar"] as const).map((decision) => (
              <button
                key={decision}
                disabled={ocupado}
                type="button"
                className="min-h-12 rounded-xl border border-border bg-card px-3 disabled:opacity-50"
                onClick={async () => {
                  setOcupado(true);
                  try {
                    await revisarCambio(primero.operacion.id, decision);
                  } catch (e) {
                    toast.error(mensajeError(e));
                  } finally {
                    setOcupado(false);
                  }
                }}
              >
                {decision === "reintentar"
                  ? "Usar datos actuales y reintentar"
                  : "Descartar este cambio"}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
export function RecuperacionPanel() {
  const leerAnterior = useServerFn(respaldoAnteriorBodega);
  const s = useSincronizacion();
  const [revisar, setRevisar] = useState(false);
  const [propios, setPropios] = useState(false);
  let anterior: ReturnType<typeof datosAnteriores> = null;
  let diferencias: ReturnType<typeof diferenciasAnteriores> = [];
  try {
    anterior = datosAnteriores();
    diferencias = diferenciasAnteriores();
  } catch {
    /* Export preserves an unreadable original too. */
  }
  const descartados = s.cola.filter((p) => p.estado === "descartado");
  return (
    <section className="space-y-3 rounded-3xl bg-card p-5 shadow-soft">
      <h3 className="text-xl font-semibold">Recuperación de datos</h3>
      <p>
        Guarda una copia de los registros de esta cuenta y sus cambios pendientes. Los originales
        anteriores a la actualización siguen en este teléfono.
      </p>
      <button
        type="button"
        className="min-h-12 rounded-xl bg-secondary px-4 font-semibold"
        onClick={() => descargarTexto("pamara-recuperacion.json", copiaLocal())}
      >
        Guardar copia de recuperación
      </button>
      <label className="block font-semibold">
        Cargar una copia para recuperar pendientes o revisar registros
        <input
          className="mt-2 block min-h-12 w-full max-w-full text-sm"
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const n = await cargarCopiaRecuperacion(file);
              setRevisar(true);
              setPropios(false);
              toast.success(
                n
                  ? `${n} intentos recuperados. Se comprobarán antes de sincronizar.`
                  : "Copia cargada para revisar; no se sustituyeron registros.",
              );
            } catch (err) {
              toast.error(mensajeError(err));
            }
            e.target.value = "";
          }}
        />
      </label>
      <button
        type="button"
        className="block min-h-11 underline"
        onClick={async () => {
          try {
            const raw = await leerAnterior();
            if (raw === "null") {
              toast.info("Esta cuenta no tiene un respaldo anterior a la actualización.");
              return;
            }
            descargarTexto("pamara-respaldo-anterior.json", raw);
          } catch (e) {
            toast.error(mensajeError(e));
          }
        }}
      >
        Guardar el respaldo anterior de la nube
      </button>
      {anterior && (
        <>
          <button
            type="button"
            className="block min-h-11 underline"
            onClick={() => setRevisar((v) => !v)}
          >
            Revisar registros anteriores ({anterior.registros.length} ausentes, {diferencias.length}{" "}
            con diferencias)
          </button>
          {revisar && (
            <div className="space-y-3 rounded-xl bg-secondary p-3">
              <p>
                Solo se añadirán cuentas, encargos y teléfonos que no existen en tu cuenta actual.
                Los registros con el mismo identificador y las existencias necesitan revisión
                individual; no se sustituyen automáticamente.
              </p>
              <ul className="max-h-64 overflow-auto">
                {anterior.registros.slice(0, 200).map((r) => (
                  <li key={r.clave} className="py-1">
                    {descripcionRegistro(r.clave, r.datos)}
                  </li>
                ))}
              </ul>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={propios}
                  onChange={(e) => setPropios(e.target.checked)}
                  className="mt-1 size-5"
                />
                Estos registros pertenecen a la cuenta que tengo abierta.
              </label>
              <button
                type="button"
                disabled={!propios || !anterior.registros.length}
                className="min-h-12 rounded-xl bg-primary px-4 text-primary-foreground disabled:opacity-50"
                onClick={() =>
                  intentar(
                    () =>
                      actions.ejecutar({
                        tipo: "importar",
                        registros: anterior!.registros.slice(0, 200),
                      }),
                    "Registros añadidos a los cambios pendientes.",
                  )
                }
              >
                Añadir registros revisados (hasta 200)
              </button>
              {diferencias.map((d) => (
                <article key={d.actual.id} className="space-y-2 rounded-xl bg-card p-3">
                  <h4 className="font-semibold">
                    {d.anterior.cliente} · cuenta {d.actual.id.slice(-6)}
                  </h4>
                  <p>
                    En tu cuenta: total {clp(d.actual.total)} · pagos vigentes{" "}
                    {clp(
                      d.actual.abonos.filter((a) => !a.anulado).reduce((n, a) => n + a.monto, 0),
                    )}
                    .
                  </p>
                  <p>
                    En la copia: total {clp(d.anterior.total)} · pagos{" "}
                    {clp(
                      d.anterior.abonos.filter((a) => !a.anulado).reduce((n, a) => n + a.monto, 0),
                    )}
                    .
                  </p>
                  {d.anterior.total !== d.actual.total && (
                    <button
                      type="button"
                      disabled={!propios}
                      className="min-h-11 underline disabled:opacity-50"
                      onClick={() =>
                        intentar(
                          () =>
                            actions.ejecutar({
                              tipo: "corregirCuenta",
                              deudaId: d.actual.id,
                              total: d.anterior.total,
                              motivo: "Recuperación del total de una cuenta anterior",
                            }),
                          "Corrección del total guardada con historial.",
                        )
                      }
                    >
                      Usar el total de la copia, conservando los pagos actuales
                    </button>
                  )}
                  {d.faltan.length > 0 && (
                    <p className="text-sm">
                      Estos pagos no coinciden. Si uno corrige un pago existente, usa «Corregir
                      abono» en Cobros; añadirlo lo registrará como un pago adicional.
                    </p>
                  )}
                  {d.faltan.map((a, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={!propios}
                      className="block min-h-11 underline disabled:opacity-50"
                      onClick={() =>
                        intentar(
                          () =>
                            actions.ejecutar({
                              tipo: "abono",
                              deudaId: d.actual.id,
                              monto: a.monto,
                              fecha: a.fecha,
                            }),
                          "Abono adicional guardado en este teléfono.",
                        )
                      }
                    >
                      Añadir como abono adicional: {clp(a.monto)} · {a.fecha}
                    </button>
                  ))}
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {descartados.length > 0 && (
        <details>
          <summary className="min-h-11 font-semibold">
            Intentos descartados en este teléfono ({descartados.length})
          </summary>
          {descartados.map((p) => (
            <div key={p.operacion.id} className="mt-2 rounded-xl bg-secondary p-3">
              <p>
                {tituloComando(p.operacion.comando)} ·{" "}
                {new Date(p.operacion.fecha).toLocaleString("es-CL")}
              </p>
              <button
                type="button"
                className="min-h-11 underline"
                onClick={() =>
                  intentar(
                    () => actions.ejecutar(p.operacion.comando),
                    "Se creó un nuevo intento con los datos actuales.",
                  )
                }
              >
                Crear un nuevo intento
              </button>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
