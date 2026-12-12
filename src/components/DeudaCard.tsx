import { useRef, useState } from "react";
import {
  actions,
  clp,
  diasHasta,
  fechaBonita,
  proximaCuota,
  saldo,
  useStore,
  whatsappLink,
  type Deuda,
} from "@/lib/store";
import { intentar, campoRegistro } from "@/lib/registro-ui";
import { VentaForm } from "./VentaForm";
import { MedioPagoCampo } from "./MedioPagoCampo";
import type { MedioPago } from "@/lib/registro";
import { MEDIOS } from "@/lib/gestion-diaria";
import { VersionesRegistro } from "./VersionesRegistro";
import { ResumenCuenta } from "./ResumenCuenta";
import { cuentaCliente, clientesConCuenta } from "@/lib/resumenCuenta";
import { capturarVersiones, useSincronizacion } from "@/lib/cloudSync";

export function cuandoTexto(fecha: string) {
  const d = diasHasta(fecha);
  if (d < 0)
    return {
      txt: `Atrasado ${-d} día${d === -1 ? "" : "s"}`,
      cls: "bg-destructive text-destructive-foreground",
    };
  if (!d) return { txt: "¡Hoy!", cls: "bg-accent text-accent-foreground" };
  return {
    txt: d === 1 ? "Mañana" : `En ${d} días`,
    cls: "bg-secondary text-secondary-foreground",
  };
}
export function DeudaCard({ d }: { d: Deuda }) {
  const s = useStore();
  const cliente = clientesConCuenta(s).find((c) => c.id === cuentaCliente(d));
  const tel = cliente?.telefono ?? "";
  const [numero, setNumero] = useState(tel);
  const [nombreCliente, setNombreCliente] = useState(cliente?.nombre ?? d.cliente);
  const [versionCliente, setVersionCliente] = useState(() =>
    capturarVersiones(
      d.clienteId ? `cliente:${d.clienteId}` : `telefono:${d.cliente.toLowerCase()}`,
    ),
  );
  const pagando = useRef(false);
  const corrigiendo = useRef(false);
  const [versionCorreccion, setVersionCorreccion] = useState<Record<string, number>>({});
  const [abono, setAbono] = useState("");
  const [medio, setMedio] = useState<MedioPago>("sin_indicar");
  const [medioCorreccion, setMedioCorreccion] = useState<MedioPago>("sin_indicar");
  const { cajaDisponible } = useSincronizacion();
  const [pagar, setPagar] = useState(false);
  const [detalle, setDetalle] = useState(false);
  const [editarVenta, setEditarVenta] = useState(false);
  const [corregir, setCorregir] = useState<string | null>(null);
  const [monto, setMonto] = useState("");
  const [motivo, setMotivo] = useState("");
  const restante = saldo(d);
  const proxima = proximaCuota(d);
  const cuando = proxima ? cuandoTexto(proxima.fecha) : null;
  const venta = s.ventas?.find((v) => v.id === d.ventaId);
  return (
    <article
      id={`cuenta-${d.id}`}
      className="scroll-mt-6 space-y-3 rounded-3xl bg-card p-5 shadow-soft"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-2xl font-semibold">{cliente?.nombre ?? d.cliente}</h3>
          <p className="text-sm text-muted-foreground">
            Cuenta {d.id.slice(-6)} · {d.creada}
          </p>
          <p>
            {d.codigo || "Compra anterior"} · total {clp(d.total)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm">{d.anulada ? "Anulada" : restante ? "Debe" : "Pagado"}</p>
          <strong className="text-2xl text-primary">{clp(restante)}</strong>
        </div>
      </div>
      {proxima && restante > 0 && cuando && (
        <p className="rounded-xl bg-secondary p-3">
          {fechaBonita(proxima.fecha)} · <b>{clp(Math.min(proxima.monto, restante))}</b> ·{" "}
          {cuando.txt}
        </p>
      )}
      {!d.anulada && restante > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            className="min-h-14 rounded-xl bg-primary px-4 font-bold text-primary-foreground"
            onClick={() => {
              pagando.current = false;
              setPagar((v) => !v);
            }}
          >
            Me pagó
          </button>
          <a
            className="flex min-h-14 items-center justify-center rounded-xl bg-whatsapp px-4 font-bold text-success-foreground"
            href={whatsappLink(
              tel,
              cliente?.nombre ?? d.cliente,
              proxima ? Math.min(proxima.monto, restante) : restante,
              proxima?.fecha,
            )}
            target="_blank"
            rel="noreferrer"
          >
            Recordar pago por WhatsApp
          </a>
        </div>
      )}
      {pagar && (
        <form
          className="space-y-2 rounded-xl bg-secondary/50 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (pagando.current) return;
            pagando.current = true;
            if (
              intentar(
                () => actions.abonar(d.id, Number(abono), cajaDisponible ? medio : undefined),
                "Abono guardado en este teléfono.",
              )
            ) {
              setPagar(false);
              setAbono("");
            } else pagando.current = false;
          }}
        >
          <label className="block font-semibold">
            Importe del abono
            <input
              className={campoRegistro}
              type="number"
              min={1}
              max={restante}
              step={1}
              required
              value={abono}
              onChange={(e) => setAbono(e.target.value)}
            />
          </label>
          {cajaDisponible && <MedioPagoCampo value={medio} onChange={setMedio} />}
          <button className="min-h-12 rounded-xl bg-primary px-4 text-primary-foreground">
            Guardar abono
          </button>
        </form>
      )}
      <button type="button" className="min-h-11 underline" onClick={() => setDetalle((v) => !v)}>
        {detalle ? "Ocultar movimientos" : "Ver movimientos y corregir"}
      </button>
      {detalle && (
        <div className="space-y-3 rounded-2xl border border-border p-3">
          <h4 className="font-bold">Pagos de esta cuenta</h4>
          {!d.abonos.length && <p>No hay pagos registrados.</p>}
          {d.abonos.map((a, i) => (
            <div key={a.id ?? i} className="rounded-xl bg-secondary/50 p-3">
              <p className={a.anulado ? "text-muted-foreground line-through" : "font-semibold"}>
                {a.fecha} · {clp(a.monto)}
                {a.inicial ? " · pago inicial" : ""}
                {` · ${MEDIOS[a.medio ?? "sin_indicar"]}`}
              </p>
              {a.anulado ? (
                <p className="text-sm">Anulado: {a.motivo || "Corrección registrada"}</p>
              ) : (
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => {
                    setCorregir(a.id ?? `${d.id}:abono:${i}`);
                    corrigiendo.current = false;
                    setVersionCorreccion(capturarVersiones(`deuda:${d.id}`));
                    setMonto(String(a.monto));
                    setMedioCorreccion(a.medio ?? "sin_indicar");
                    setMotivo("");
                  }}
                >
                  Corregir este abono
                </button>
              )}
            </div>
          ))}
          {corregir && (
            <form
              className="space-y-3 rounded-xl bg-secondary p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (corrigiendo.current) return;
                corrigiendo.current = true;
                if (
                  intentar(
                    () =>
                      corregir === "cuenta"
                        ? actions.ejecutar(
                            {
                              tipo: "corregirCuenta",
                              deudaId: d.id,
                              total: Number(monto),
                              motivo,
                            },
                            versionCorreccion,
                          )
                        : actions.ejecutar(
                            {
                              tipo: "corregirAbono",
                              deudaId: d.id,
                              abonoId: corregir,
                              monto: Number(monto),
                              ...(cajaDisponible ? { medio: medioCorreccion } : {}),
                              motivo,
                            },
                            versionCorreccion,
                          ),
                    "Corrección guardada con historial.",
                  )
                )
                  setCorregir(null);
                else corrigiendo.current = false;
              }}
            >
              <label className="block font-semibold">
                {corregir === "cuenta"
                  ? "Total correcto de la cuenta"
                  : "Importe correcto (0 para anular el abono)"}
                <input
                  className={campoRegistro}
                  type="number"
                  required
                  min={0}
                  step={1}
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                />
              </label>
              {corregir !== "cuenta" && cajaDisponible && (
                <MedioPagoCampo value={medioCorreccion} onChange={setMedioCorreccion} />
              )}
              <label className="block font-semibold">
                Motivo
                <textarea
                  className={campoRegistro}
                  required
                  minLength={3}
                  maxLength={500}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  className="min-h-12 px-3 underline"
                  onClick={() => setCorregir(null)}
                >
                  Cancelar
                </button>
                <button className="min-h-12 rounded-xl bg-primary px-4 text-primary-foreground">
                  Guardar corrección
                </button>
              </div>
            </form>
          )}
          {!d.anulada && (
            <button
              type="button"
              className="block min-h-11 underline"
              onClick={() => {
                if (venta) setEditarVenta((v) => !v);
                else {
                  setCorregir("cuenta");
                  corrigiendo.current = false;
                  setVersionCorreccion(capturarVersiones(`deuda:${d.id}`));
                  setMonto(String(d.total));
                  setMotivo("");
                }
              }}
            >
              {venta
                ? "Corregir productos, importes o cuotas"
                : "Corregir el total de la cuenta anterior"}
            </button>
          )}
          {editarVenta && venta && (
            <VentaForm venta={venta} onListo={() => setEditarVenta(false)} />
          )}
          <VersionesRegistro
            clave={d.ventaId ? `venta:${d.ventaId}` : `deuda:${d.id}`}
            titulo={d.ventaId ? "Historial de la venta" : "Historial de la cuenta"}
          />
          {d.ventaId && (
            <VersionesRegistro clave={`deuda:${d.id}`} titulo="Historial de abonos y saldo" />
          )}
          {d.clienteId && (
            <label className="block font-semibold">
              Nombre actual del cliente
              <input
                className={campoRegistro}
                value={nombreCliente}
                onChange={(e) => setNombreCliente(e.target.value)}
                maxLength={160}
              />
            </label>
          )}
          <label className="block font-semibold">
            WhatsApp de este cliente
            <input
              className={campoRegistro}
              type="tel"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => {
              const ok = intentar(() => {
                const c = s.clientes?.find((c) => c.id === d.clienteId);
                if (c)
                  actions.ejecutar(
                    { tipo: "cliente", cliente: { ...c, nombre: nombreCliente, telefono: numero } },
                    versionCliente,
                  );
                else actions.setTelefono(d.cliente, numero, versionCliente);
              }, "Datos del cliente guardados.");
              if (ok)
                setVersionCliente(
                  capturarVersiones(
                    d.clienteId ? `cliente:${d.clienteId}` : `telefono:${d.cliente.toLowerCase()}`,
                  ),
                );
            }}
          >
            Guardar datos del cliente
          </button>
          {!d.anulada && (
            <button
              type="button"
              className="block min-h-11 text-destructive underline"
              onClick={() => {
                const razon = prompt(
                  "Motivo de la anulación. Una venta devuelve sus unidades al inventario; primero deben revertirse los abonos recibidos.",
                );
                if (razon !== null)
                  intentar(
                    () => actions.borrarDeuda(d.id, razon),
                    "Anulación guardada con historial.",
                  );
              }}
            >
              Anular {venta ? "venta y devolver existencias" : "cuenta"}
            </button>
          )}
        </div>
      )}
      <ResumenCuenta clienteInicial={cuentaCliente(d)} />
    </article>
  );
}
