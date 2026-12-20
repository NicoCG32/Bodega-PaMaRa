import { etiquetaEnvase } from "@/lib/envases";
import { useId, useMemo, useState } from "react";
import { ArrowUpRight, ChartNoAxesCombined, Package, Wallet } from "lucide-react";
import type { State } from "@/lib/store";
import { clp } from "@/lib/store";
import type { ResumenGestion } from "@/lib/gestion";
import {
  cobroDeVentas,
  evolucionGestion,
  etiquetaPeriodo,
  rankingProductos,
} from "@/lib/panel-gestion";

export function PanelGestion({ resumen: r, estado }: { resumen: ResumenGestion; estado: State }) {
  const puntos = useMemo(() => evolucionGestion(r), [r]);
  const cobro = useMemo(() => cobroDeVentas(estado, r), [estado, r]);
  return (
    <div className="gestion-graficos">
      <Evolucion key={`${r.periodo.desde}:${r.periodo.hasta}`} puntos={puntos} />
      <Ranking resumen={r} />
      <section className="gestion-panel" aria-labelledby="cobro-ventas-titulo">
        <header className="gestion-panel-cabecera">
          <span className="gestion-icono">
            <Wallet size={19} />
          </span>
          <div>
            <h2 id="cobro-ventas-titulo">Cobro de estas ventas</h2>
            <p>Ventas del período, con pagos hasta el cierre.</p>
          </div>
        </header>
        {cobro.total > 0 ? (
          <>
            <div className="gestion-cobro">
              <div
                className="gestion-anillo"
                aria-hidden="true"
                style={{
                  background: `conic-gradient(var(--gestion-cobros) 0 ${(100 * cobro.cobrado) / cobro.total}%, var(--gestion-pendiente) ${(100 * cobro.cobrado) / cobro.total}% ${(100 * (cobro.cobrado + cobro.pendiente)) / cobro.total}%, var(--gestion-sin-datos) 0)`,
                }}
              >
                <span>
                  <strong>{Math.round((100 * cobro.cobrado) / cobro.total)} %</strong>
                  <small>cobrado</small>
                </span>
              </div>
              <dl className="gestion-leyenda-valores">
                <div>
                  <dt>
                    <i className="gestion-color-cobros" />
                    Cobrado
                  </dt>
                  <dd>{clp(cobro.cobrado)}</dd>
                </div>
                <div>
                  <dt>
                    <i className="gestion-color-pendiente" />
                    Por cobrar
                  </dt>
                  <dd>{clp(cobro.pendiente)}</dd>
                </div>
                {cobro.sinCuenta > 0 && (
                  <div>
                    <dt>
                      <i className="gestion-color-sin-datos" />
                      Sin cuenta vinculada
                    </dt>
                    <dd>{clp(cobro.sinCuenta)}</dd>
                  </div>
                )}
              </dl>
            </div>
            <p className="gestion-nota">
              Los cobros de ventas anteriores se incluyen en «Dinero recibido», fuera de este
              gráfico.
            </p>
          </>
        ) : (
          <Vacio
            icono="cuenta"
            texto="Aún no hay ventas en este período para mostrar su estado de cobro."
          />
        )}
      </section>
      <section className="gestion-panel" aria-labelledby="lectura-margen-titulo">
        <header className="gestion-panel-cabecera">
          <span className="gestion-icono">
            <ArrowUpRight size={19} />
          </span>
          <div>
            <h2 id="lectura-margen-titulo">Lo que dejan tus ventas</h2>
            <p>Estimación sobre unidades con costo conocido.</p>
          </div>
        </header>
        {r.unidades > r.unidadesSinCosto ? (
          <>
            <div className="gestion-margen-total">
              <span>{r.margen < 0 ? "Pérdida estimada" : "Margen estimado"}</span>
              <strong className={r.margen < 0 ? "gestion-negativo" : ""}>{clp(r.margen)}</strong>
            </div>
            <div className="gestion-comparacion">
              <Barra
                etiqueta="Vendido con costo conocido"
                valor={r.ventasConCosto}
                max={Math.max(r.ventasConCosto, r.costo)}
                tono="ventas"
              />
              <Barra
                etiqueta="Costo de esas unidades"
                valor={r.costo}
                max={Math.max(r.ventasConCosto, r.costo)}
                tono="costo"
              />
            </div>
            <div className="gestion-cobertura">
              <span>
                Unidades con costo: {r.unidades - r.unidadesSinCosto} de {r.unidades}.
              </span>
              <div
                role="progressbar"
                aria-label="Cobertura de costos"
                aria-valuemin={0}
                aria-valuemax={r.unidades}
                aria-valuenow={r.unidades - r.unidadesSinCosto}
              >
                <span
                  style={{ width: `${(100 * (r.unidades - r.unidadesSinCosto)) / r.unidades}%` }}
                />
              </div>
            </div>
            <p className="gestion-nota">
              {r.unidadesSinCosto > 0
                ? `${r.unidadesSinCosto} ${r.unidadesSinCosto === 1 ? "unidad queda" : "unidades quedan"} fuera del margen. `
                : ""}
              Otros gastos e impuestos no están descontados.
            </p>
          </>
        ) : (
          <Vacio
            icono="costo"
            texto="Al guardar el costo de tus ventas podrás ver cuánto dejan. Los costos desconocidos quedan fuera de la estimación."
          />
        )}
      </section>
    </div>
  );
}
function Barra({
  etiqueta,
  valor,
  max,
  tono,
}: {
  etiqueta: string;
  valor: number;
  max: number;
  tono: "ventas" | "costo";
}) {
  return (
    <div className="gestion-barra">
      <div>
        <span>{etiqueta}</span>
        <strong>{clp(valor)}</strong>
      </div>
      <div className="gestion-pista" aria-hidden="true">
        <span
          className={`gestion-color-${tono}`}
          style={{ width: `${max > 0 ? (100 * valor) / max : 0}%` }}
        />
      </div>
    </div>
  );
}
function Vacio({
  texto,
  icono,
}: {
  texto: string;
  icono: "cuenta" | "costo" | "evolucion" | "productos";
}) {
  return (
    <div className="gestion-vacio">
      {icono === "productos" ? (
        <Package />
      ) : icono === "cuenta" ? (
        <Wallet />
      ) : (
        <ChartNoAxesCombined />
      )}
      <p>{texto}</p>
    </div>
  );
}
function Ranking({ resumen: r }: { resumen: ResumenGestion }) {
  const [por, setPor] = useState<"unidades" | "importe">("unidades");
  const lista = useMemo(() => rankingProductos(r, por), [r, por]);
  const max = lista[0]?.[por] ?? 0;
  return (
    <section className="gestion-panel" aria-labelledby="ranking-productos-titulo">
      <header className="gestion-panel-cabecera">
        <span className="gestion-icono">
          <Package size={19} />
        </span>
        <div>
          <h2 id="ranking-productos-titulo">Tus productos más vendidos</h2>
          <p>Los cinco que destacan en este período.</p>
        </div>
      </header>
      <div className="gestion-selector" aria-label="Orden de productos">
        <button type="button" aria-pressed={por === "unidades"} onClick={() => setPor("unidades")}>
          Por unidades
        </button>
        <button type="button" aria-pressed={por === "importe"} onClick={() => setPor("importe")}>
          Por importe
        </button>
      </div>
      {lista.length ? (
        <ol className="gestion-ranking">
          {lista.map((p, i) => (
            <li key={p.codigo}>
              <span className="gestion-posicion">{i + 1}</span>
              <div>
                <div className="gestion-producto-titulo">
                  <span>
                    <strong>{etiquetaEnvase(p.codigo)}</strong>
                    <span>{p.nombre}</span>
                  </span>
                  <b>
                    {por === "unidades"
                      ? `${p.unidades} ${p.unidades === 1 ? "unidad" : "unidades"}`
                      : clp(p.importe)}
                  </b>
                </div>
                <div className="gestion-pista" aria-hidden="true">
                  <span
                    className="gestion-color-ventas"
                    style={{ width: `${max > 0 ? (100 * p[por]) / max : 0}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Vacio
          icono="productos"
          texto="Los productos más vendidos aparecerán aquí cuando registres ventas en estas fechas."
        />
      )}
    </section>
  );
}
type Puntos = ReturnType<typeof evolucionGestion>;
function Evolucion({ puntos }: { puntos: Puntos }) {
  const id = "evolucion-" + useId().replace(/:/g, "");
  const [seleccion, setSeleccion] = useState(puntos.length - 1);
  const [verVentas, setVerVentas] = useState(true),
    [verCobros, setVerCobros] = useState(true);
  const elegido = puntos[Math.min(seleccion, puntos.length - 1)]!;
  const max = Math.max(
    1,
    ...puntos.flatMap((p) => [verVentas ? p.ventas : 0, verCobros ? p.cobros : 0]),
  );
  const x = (i: number) => (puntos.length === 1 ? 500 : 12 + (i * 976) / (puntos.length - 1));
  const y = (valor: number) => 200 - (valor / max) * 180;
  const trazo = (campo: "ventas" | "cobros") =>
    puntos.map((p, i) => `${x(i)},${y(p[campo])}`).join(" ");
  const hayDatos = puntos.some((p) => p.ventas > 0 || p.cobros > 0);
  const abreviar = (valor: number) =>
    valor >= 1_000_000
      ? `${(valor / 1_000_000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} M`
      : valor >= 1000
        ? `${(valor / 1000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} mil`
        : valor.toLocaleString("es-CL", { maximumFractionDigits: 1 });
  const etiquetaEje = (dia: string) =>
    etiquetaPeriodo(
      dia,
      dia,
      puntos[0]?.desde.slice(0, 4) !== puntos[puntos.length - 1]?.hasta.slice(0, 4),
    );
  return (
    <section className="gestion-panel gestion-evolucion" aria-labelledby="evolucion-negocio-titulo">
      <header className="gestion-panel-cabecera">
        <span className="gestion-icono">
          <ChartNoAxesCombined size={19} />
        </span>
        <div>
          <h2 id="evolucion-negocio-titulo">Ventas y dinero recibido</h2>
          <p>Cómo se mueve tu negocio en estas fechas.</p>
        </div>
      </header>
      {hayDatos ? (
        <>
          <div className="gestion-series" aria-label="Series del gráfico">
            <button
              type="button"
              aria-pressed={verVentas}
              onClick={() => setVerVentas((v) => (verCobros ? !v : true))}
            >
              <i className="gestion-color-ventas" />
              Ventas
            </button>
            <button
              type="button"
              aria-pressed={verCobros}
              onClick={() => setVerCobros((v) => (verVentas ? !v : true))}
            >
              <i className="gestion-color-cobros" />
              Dinero recibido
            </button>
            <span>Importes en CLP</span>
          </div>
          <div className="gestion-fecha-activa" aria-live="polite">
            <strong>{elegido.etiqueta}</strong>
            <span>
              <i className="gestion-color-ventas" />
              Ventas <b>{clp(elegido.ventas)}</b>
            </span>
            <span>
              <i className="gestion-color-cobros" />
              Recibido <b>{clp(elegido.cobros)}</b>
            </span>
          </div>
          <div className="gestion-lienzo">
            <div className="gestion-eje-y" aria-hidden="true">
              {[max, max / 2, 0].map((n, i) => (
                <span key={i}>{abreviar(n)}</span>
              ))}
            </div>
            <div className="gestion-trazo">
              <svg viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7a1f2e" stopOpacity=".18" />
                    <stop offset="100%" stopColor="#7a1f2e" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                {[20, 110, 200].map((n) => (
                  <line
                    key={n}
                    x1="0"
                    x2="1000"
                    y1={n}
                    y2={n}
                    stroke="#e9e1dc"
                    strokeDasharray="4 5"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                {puntos.length === 1 ? (
                  <>
                    {verVentas && (
                      <rect
                        x="240"
                        y={y(elegido.ventas)}
                        width="180"
                        height={200 - y(elegido.ventas)}
                        fill="#7a1f2e"
                        rx="5"
                      />
                    )}
                    {verCobros && (
                      <rect
                        x="580"
                        y={y(elegido.cobros)}
                        width="180"
                        height={200 - y(elegido.cobros)}
                        fill="#237a67"
                        rx="5"
                      />
                    )}
                  </>
                ) : (
                  <>
                    {verVentas && (
                      <>
                        <polygon
                          points={`12,200 ${trazo("ventas")} 988,200`}
                          fill={`url(#${id})`}
                        />
                        <polyline
                          points={trazo("ventas")}
                          fill="none"
                          stroke="#7a1f2e"
                          strokeWidth="2.5"
                          vectorEffect="non-scaling-stroke"
                        />
                      </>
                    )}
                    {verCobros && (
                      <polyline
                        points={trazo("cobros")}
                        fill="none"
                        stroke="#237a67"
                        strokeWidth="2.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    <line
                      x1={x(seleccion)}
                      x2={x(seleccion)}
                      y1="10"
                      y2="205"
                      stroke="#b9a59a"
                      strokeDasharray="3 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
                {puntos.map((p, i) => (
                  <rect
                    key={p.desde}
                    x={puntos.length === 1 ? 0 : Math.max(0, x(i) - 488 / (puntos.length - 1))}
                    y="0"
                    width={puntos.length === 1 ? 1000 : 976 / (puntos.length - 1)}
                    height="220"
                    fill="transparent"
                    onPointerEnter={() => setSeleccion(i)}
                    onPointerDown={() => setSeleccion(i)}
                  />
                ))}
              </svg>
              <div className="gestion-eje-x" aria-hidden="true">
                <span>{etiquetaEje(puntos[0]!.desde)}</span>
                {puntos.length > 2 && (
                  <span>{etiquetaEje(puntos[Math.floor(puntos.length / 2)]!.desde)}</span>
                )}
                <span>
                  {puntos.length > 1 ? etiquetaEje(puntos[puntos.length - 1]!.hasta) : ""}
                </span>
              </div>
            </div>
          </div>
          <label className="gestion-explorar" htmlFor={`${id}-fecha`}>
            Explorar fechas
            <input
              id={`${id}-fecha`}
              type="range"
              min={0}
              max={puntos.length - 1}
              step={1}
              value={seleccion}
              disabled={puntos.length === 1}
              aria-valuetext={`${elegido.etiqueta}: ventas ${clp(elegido.ventas)}, recibido ${clp(elegido.cobros)}`}
              onChange={(e) => setSeleccion(Number(e.target.value))}
            />
          </label>
          <p className="gestion-nota">
            Una venta cuenta por su fecha; un cobro, por la fecha del pago.
            {puntos[0]?.desde !== puntos[0]?.hasta
              ? " El gráfico agrupa días; al explorar verás las fechas de cada tramo."
              : ""}
          </p>
        </>
      ) : (
        <Vacio
          icono="evolucion"
          texto="No hay ventas ni cobros en este período. Prueba con otras fechas para ver su evolución."
        />
      )}
    </section>
  );
}
