import { etiquetaEnvase } from "@/lib/envases";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChartNoAxesCombined, CircleDollarSign, Package, Wallet } from "lucide-react";
import { PanelGestion } from "./PanelGestion";
import { ComparacionGestion } from "./ComparacionGestion";
import { CostosPendientes } from "./CostosPendientes";
import { CompartirGestion } from "./CompartirGestion";
import { periodoAnterior, resumenCaja } from "@/lib/gestion-diaria";
import "@/gestion.css";
import { clp, hoy, useStore } from "@/lib/store";
import { useSincronizacion } from "@/lib/cloudSync";
import {
  csvGestion,
  diaGestion,
  periodoGestion,
  resumenGestion,
  type ResumenGestion,
} from "@/lib/gestion";
import { campoRegistro, descargarTexto } from "@/lib/registro-ui";

const boton =
  "min-h-11 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground";
export function ResumenNegocio() {
  const s = useStore(),
    sync = useSincronizacion();
  const [periodo, setPeriodo] = useState(() => periodoGestion("mes", hoy()));
  const [atajo, setAtajo] = useState("mes");
  const [mostrarFechas, setMostrarFechas] = useState(false);
  const [mostrarRegistros, setMostrarRegistros] = useState(false);
  const [mostrarCompartir, setMostrarCompartir] = useState(false);
  const [limite, setLimite] = useState(10);
  const [detalle, setDetalle] = useState<"ventas" | "cobros" | "saldos" | "compras">("ventas");
  const [filas, setFilas] = useState(20);
  const r = useMemo(() => {
    try {
      if (periodo.hasta > hoy()) return null;
      return resumenGestion(s, periodo);
    } catch {
      return null;
    }
  }, [s, periodo]);
  const provisional = sync.estado !== "sincronizado" || sync.pendientes > 0;
  const anterior = useMemo(() => {
    try {
      return r ? resumenGestion(s, periodoAnterior(r.periodo)) : null;
    } catch {
      return null;
    }
  }, [s, r]);
  const caja = useMemo(() => (r ? resumenCaja(s, r.periodo) : null), [s, r]);
  const conflicto = sync.estado === "conflicto";
  const requiereRevision = !!r && (r.pagosSinFecha > 0 || r.cuentasPorRevisar > 0);
  return (
    <div className="gestion-resumen space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Tu negocio en cifras</p>
          <h1 className="text-3xl font-semibold">Resumen del negocio</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/bodega/caja" className={boton}>
            Caja
          </Link>
          <Link to="/bodega/compras" className={boton}>
            Compras y costos
          </Link>
        </div>
      </div>
      <p className="text-muted-foreground">
        Mira cuánto vendiste, cuánto recibiste y qué queda por cobrar. Los importes se calculan con
        los registros vigentes de tu cuenta.
      </p>
      <section
        className="space-y-3 rounded-2xl border border-border bg-card p-4"
        aria-label="Período del resumen"
      >
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["hoy", "Hoy"],
              ["semana", "Esta semana"],
              ["mes", "Este mes"],
              ["anterior", "Mes anterior"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              className={boton}
              aria-pressed={atajo === v}
              onClick={() => {
                setPeriodo(periodoGestion(v, hoy()));
                setAtajo(v);
                setFilas(20);
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            {periodo.desde.split("-").reverse().join("-")} al{" "}
            {periodo.hasta.split("-").reverse().join("-")}
          </span>
          <button
            type="button"
            className="min-h-11 underline"
            aria-expanded={mostrarFechas}
            onClick={() => setMostrarFechas((v) => !v)}
          >
            {mostrarFechas ? "Ocultar fechas" : "Elegir fechas"}
          </button>
        </div>
        {mostrarFechas && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["desde", "Desde"],
                ["hasta", "Hasta"],
              ] as const
            ).map(([campo, label]) => (
              <label key={campo}>
                {label}
                <input
                  type="date"
                  required
                  max={hoy()}
                  className={campoRegistro}
                  value={periodo[campo]}
                  onChange={(e) => {
                    setPeriodo((p) => ({ ...p, [campo]: e.target.value }));
                    setAtajo("personalizado");
                    setFilas(20);
                  }}
                />
              </label>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Ambas fechas incluidas · días de Chile.</p>
      </section>
      {!r ? (
        <p role="alert">
          {periodo.hasta > hoy()
            ? "El período no puede terminar después de hoy."
            : "Elige fechas válidas; el inicio debe ser anterior o igual al término."}
        </p>
      ) : (
        <>
          {provisional && (
            <p
              role={conflicto ? "alert" : "status"}
              className="rounded-xl border border-border bg-secondary p-3 text-sm"
            >
              {conflicto
                ? "Hay cambios por revisar. Resuelve el conflicto antes de descargar este resumen."
                : "Resumen provisional: hay cambios locales o aún no se ha comprobado la nube."}
            </p>
          )}
          <div className="gestion-cifras">
            <Cifra
              titulo="Ventas registradas"
              valor={clp(r.vendido)}
              detalle={`${r.ventas.length} ${r.ventas.length === 1 ? "venta" : "ventas"} · ${r.unidades} ${r.unidades === 1 ? "unidad" : "unidades"} en el período`}
            />
            <Cifra
              titulo="Dinero recibido"
              valor={clp(r.recibido)}
              detalle="Pagos recibidos en estas fechas, incluidas ventas anteriores."
            />
            <Cifra
              titulo="Saldo por cobrar al cierre"
              valor={clp(r.pendiente)}
              detalle={`De ventas del período: ${clp(r.pendientePeriodo)}. Incluye cuentas anteriores.`}
            />
            <Cifra
              titulo="Compras registradas"
              valor={clp(r.comprado)}
              detalle={`${r.compras.length} ${r.compras.length === 1 ? "compra" : "compras"} de mercadería en el período.`}
            />
          </div>
          <PanelGestion resumen={r} estado={s} />
          {anterior && <ComparacionGestion actual={r} anterior={anterior} />}
          <CostosPendientes ventas={r.ventas} />
          {(r.cuentasAnteriores > 0 || r.pagosSinFecha > 0 || r.cuentasPorRevisar > 0) && (
            <div className="rounded-xl bg-secondary p-3 text-sm">
              {r.cuentasAnteriores > 0 && (
                <p>
                  {r.cuentasAnteriores === 1
                    ? "Una cuenta anterior sin venta vinculada participa en cobros"
                    : `${r.cuentasAnteriores} cuentas anteriores sin venta vinculada participan en cobros`}{" "}
                  y saldo. Sus ventas y unidades no están desglosadas.
                </p>
              )}
              {r.pagosSinFecha > 0 && (
                <p role="alert">
                  Hay {r.pagosSinFecha} pagos sin fecha válida. Revisa esas cuentas antes de usar
                  sus totales; esos pagos no se incluyen.
                </p>
              )}
              {r.cuentasPorRevisar > 0 && (
                <p role="alert">
                  Hay {r.cuentasPorRevisar} cuentas con fechas o importes por revisar. Revisa el
                  historial antes de descargar el resumen.
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            className="gestion-abrir-detalle"
            aria-expanded={mostrarCompartir}
            onClick={() => {
              if (!mostrarCompartir) {
                setPeriodo(periodoGestion("semana", hoy()));
                setAtajo("semana");
                setFilas(20);
              }
              setMostrarCompartir((v) => !v);
            }}
          >
            {mostrarCompartir ? "Ocultar resumen para compartir" : "Preparar resumen semanal"}
            <span aria-hidden="true">{mostrarCompartir ? "−" : "+"}</span>
          </button>
          {mostrarCompartir && caja && (
            <CompartirGestion
              resumen={r}
              caja={caja}
              provisional={provisional}
              bloqueado={
                conflicto || sync.estado === "cargando" || requiereRevision || caja.sinFecha > 0
              }
            />
          )}
          <button
            type="button"
            className="gestion-abrir-detalle"
            aria-expanded={mostrarRegistros}
            onClick={() => setMostrarRegistros((v) => !v)}
          >
            {mostrarRegistros ? "Ocultar registros" : "Ver registros y descargar CSV"}
            <span aria-hidden="true">{mostrarRegistros ? "−" : "+"}</span>
          </button>
          {mostrarRegistros && (
            <div className="gestion-desglose">
              <section className="space-y-3" aria-labelledby="vendidos-resumen">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="vendidos-resumen" className="text-xl font-semibold">
                    Productos vendidos
                  </h2>
                  <span className="text-sm text-muted-foreground">Ordenados por unidades</span>
                </div>
                {!r.productos.length ? (
                  <p className="rounded-2xl bg-card p-5">
                    No hay ventas registradas en este período.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-border bg-card">
                    <table className="w-full min-w-[34rem] text-left text-sm">
                      <caption className="sr-only">
                        Productos vendidos con sus precios y costos históricos
                      </caption>
                      <thead className="bg-secondary">
                        <tr>
                          {["Producto", "Unidades", "Vendido", "Margen estimado"].map((t) => (
                            <th key={t} scope="col" className="p-3">
                              {t}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {r.productos.slice(0, limite).map((p) => (
                          <tr key={p.codigo} className="border-t border-border">
                            <th scope="row" className="p-3 font-normal">
                              <strong>{etiquetaEnvase(p.codigo)}</strong>
                              <div>{p.nombre}</div>
                              <div aria-hidden="true" className="mt-2 h-1 rounded bg-secondary">
                                <div
                                  className="h-1 rounded bg-primary"
                                  style={{
                                    width: `${(100 * p.unidades) / r.productos[0]!.unidades}%`,
                                  }}
                                />
                              </div>
                            </th>
                            <td className="p-3">{p.unidades}</td>
                            <td className="p-3">{clp(p.importe)}</td>
                            <td className="p-3">
                              {p.unidades === p.unidadesSinCosto
                                ? "Sin costo"
                                : clp(p.baseConCosto - p.costo)}
                              {p.unidadesSinCosto > 0 && (
                                <div className="text-xs text-muted-foreground">
                                  {p.unidadesSinCosto} sin costo
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {r.productos.length > limite && (
                  <button type="button" className={boton} onClick={() => setLimite((n) => n + 20)}>
                    Ver más productos
                  </button>
                )}
              </section>
              <section className="space-y-3" aria-labelledby="detalle-resumen">
                <h2 id="detalle-resumen" className="text-xl font-semibold">
                  Revisar los registros
                </h2>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["ventas", "Ventas"],
                      ["cobros", "Cobros recibidos"],
                      ["saldos", "Pendiente al cierre"],
                      ["compras", "Compras"],
                    ] as const
                  ).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      className={boton}
                      aria-pressed={detalle === v}
                      onClick={() => {
                        setDetalle(v);
                        setFilas(20);
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <Detalle r={r} tipo={detalle} limite={filas} />
                <button
                  type="button"
                  className={boton}
                  hidden={
                    (detalle === "ventas"
                      ? r.ventas
                      : detalle === "cobros"
                        ? r.cobros
                        : detalle === "saldos"
                          ? r.pendientes
                          : r.compras
                    ).length <= filas
                  }
                  onClick={() => setFilas((n) => n + 20)}
                >
                  Ver más registros
                </button>
              </section>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
                  disabled={conflicto || requiereRevision}
                  onClick={() =>
                    descargarTexto(
                      `pamara-resumen-${periodo.desde}-${periodo.hasta}.csv`,
                      csvGestion(r, provisional),
                      "text/csv;charset=utf-8",
                    )
                  }
                >
                  Descargar resumen CSV
                </button>
                <Link to="/bodega/historial" className={boton}>
                  Historial y correcciones
                </Link>
              </div>
              <p className="text-xs text-muted-foreground">
                Una venta cuenta por su fecha; un cobro, por la fecha del pago. El saldo se calcula
                descontando pagos hasta el cierre elegido. Las correcciones y anulaciones pueden
                actualizar los resultados de períodos anteriores. Los importes de compras no indican
                si se pagó al proveedor.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function Cifra({
  titulo,
  valor,
  detalle,
}: {
  titulo: string;
  valor: string;
  detalle?: string | undefined;
}) {
  return (
    <article
      className={`gestion-cifra ${titulo === "Ventas registradas" ? "gestion-cifra-principal" : ""}`}
    >
      <div>
        <h3>{titulo}</h3>
        <span aria-hidden="true">
          {titulo === "Ventas registradas" ? (
            <ChartNoAxesCombined />
          ) : titulo === "Dinero recibido" ? (
            <CircleDollarSign />
          ) : titulo === "Compras registradas" ? (
            <Package />
          ) : (
            <Wallet />
          )}
        </span>
      </div>
      <p className="gestion-cifra-valor">{valor}</p>
      {detalle && <p className="gestion-cifra-nota">{detalle}</p>}
    </article>
  );
}
function Detalle({
  r,
  tipo,
  limite,
}: {
  r: ResumenGestion;
  tipo: "ventas" | "cobros" | "saldos" | "compras";
  limite: number;
}) {
  const lista =
    tipo === "ventas"
      ? r.ventas.slice(0, limite).map((v) => ({
          id: v.id,
          titulo: `${diaGestion(v.creada)} · ${v.cliente}`,
          texto: v.lineas.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)}`).join(", "),
          importe: v.total,
        }))
      : tipo === "cobros"
        ? r.cobros.slice(0, limite).map((a) => ({
            id: a.id,
            titulo: `${a.fecha} · ${a.cliente}`,
            texto: `Cuenta ${a.cuentaId.slice(-6)}`,
            importe: a.monto,
          }))
        : tipo === "saldos"
          ? r.pendientes.slice(0, limite).map((d) => ({
              id: d.id,
              titulo: d.cliente,
              texto: `Cuenta ${d.id.slice(-6)} · ${d.fecha}`,
              importe: d.saldo,
            }))
          : r.compras.slice(0, limite).map((c) => ({
              id: c.id,
              titulo: `${c.fecha} · ${c.proveedor || "Sin proveedor"}`,
              texto: c.lineas.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)}`).join(", "),
              importe: c.total,
            }));
  return lista.length ? (
    <ul className="divide-y divide-border rounded-2xl bg-card px-4">
      {lista.slice(0, limite).map((x) => (
        <li key={x.id} className="flex flex-wrap justify-between gap-2 py-3">
          <div>
            <p className="font-semibold">{x.titulo}</p>
            <p className="text-sm text-muted-foreground">{x.texto}</p>
            <p className="text-xs text-muted-foreground">Registro {x.id.slice(-6)}</p>
          </div>
          <strong>{clp(x.importe)}</strong>
        </li>
      ))}
    </ul>
  ) : (
    <p className="rounded-2xl bg-card p-4">No hay registros de este tipo en el período.</p>
  );
}
