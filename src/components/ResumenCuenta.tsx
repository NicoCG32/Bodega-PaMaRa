import { useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { clientesConCuenta, htmlResumen, resumenCuenta } from "@/lib/resumenCuenta";
import { useSincronizacion } from "@/lib/cloudSync";
import { descargarTexto, campoRegistro } from "@/lib/registro-ui";

export function ResumenCuenta({ clienteInicial }: { clienteInicial?: string }) {
  const s = useStore();
  const sync = useSincronizacion();
  const clientes = clientesConCuenta(s);
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState(clienteInicial ?? "");
  const id = elegido || clientes[0]?.id || "";
  const [numero, setNumero] = useState<string | null>(null);
  if (!clientes.length) return null;
  const resumen =
    abierto && clientes.some((c) => c.id === id)
      ? resumenCuenta(s, id, new Date().toISOString(), sync.pendientes > 0, sync.ultimo)
      : null;
  const bloqueado =
    sync.estado === "conflicto" || sync.estado === "cargando" || !!resumen?.requiereRevision;
  function imprimir() {
    if (!resumen) return;
    const ventana = window.open("", "_blank");
    if (!ventana) {
      toast.error("Permite abrir una ventana para imprimir el resumen.");
      return;
    }
    ventana.opener = null;
    ventana.document.open();
    ventana.document.write(htmlResumen(resumen.texto));
    ventana.document.close();
    ventana.focus();
    ventana.print();
  }
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <button
        type="button"
        className="min-h-12 w-full text-left text-lg font-semibold"
        onClick={() => {
          setAbierto((v) => !v);
        }}
      >
        Compartir resumen de cuenta {abierto ? "−" : "+"}
      </button>
      {abierto && (
        <>
          <label className="block font-semibold">
            Cliente
            <select
              className={campoRegistro}
              value={id}
              onChange={(e) => {
                setElegido(e.target.value);
                setNumero(null);
              }}
            >
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {c.telefono ? ` · ${c.telefono}` : ` · ${c.id.slice(-5)}`}
                </option>
              ))}
            </select>
          </label>
          {resumen && (
            <>
              <p className="text-sm text-muted-foreground">
                Revisa el resumen y el destinatario antes de compartir.
              </p>
              <textarea
                aria-label="Vista previa del resumen"
                className={campoRegistro + " min-h-72"}
                readOnly
                value={resumen.texto}
              />
              {bloqueado && (
                <p role="alert">
                  Revisa los importes y termina de resolver los conflictos antes de compartir este
                  saldo.
                </p>
              )}
              <label className="block font-semibold">
                WhatsApp del destinatario (opcional)
                <input
                  type="tel"
                  className={campoRegistro}
                  value={numero ?? resumen.cliente.telefono}
                  onChange={(e) => setNumero(e.target.value)}
                  placeholder="+56 9…"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={bloqueado}
                  className="min-h-12 rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-50"
                  onClick={() => {
                    const tel = (numero ?? resumen.cliente.telefono).replace(/\D/g, "");
                    if (tel && (tel.length < 8 || tel.length > 15)) {
                      toast.error("Revisa el número completo del destinatario.");
                      return;
                    }
                    window.open(
                      `https://wa.me/${tel}?text=${encodeURIComponent(resumen.texto)}`,
                      "_blank",
                      "noopener,noreferrer",
                    );
                  }}
                >
                  Abrir en WhatsApp
                </button>
                <button
                  type="button"
                  disabled={bloqueado}
                  className="min-h-12 rounded-xl bg-secondary px-4 disabled:opacity-50"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(resumen.texto)
                      .then(() => toast.success("Resumen copiado."))
                      .catch(() =>
                        toast.error("No se pudo copiar. Puedes guardar el archivo de texto."),
                      )
                  }
                >
                  Copiar resumen
                </button>
                <button
                  type="button"
                  disabled={bloqueado}
                  className="min-h-12 rounded-xl bg-secondary px-4 disabled:opacity-50"
                  onClick={imprimir}
                >
                  Imprimir / Guardar PDF
                </button>
                <button
                  type="button"
                  disabled={bloqueado}
                  className="min-h-12 rounded-xl bg-secondary px-4 disabled:opacity-50"
                  onClick={() =>
                    descargarTexto("resumen-pamara.txt", resumen.texto, "text/plain;charset=utf-8")
                  }
                >
                  Guardar texto
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
