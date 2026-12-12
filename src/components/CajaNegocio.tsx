import { useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { actions, clp, hoy, useStore } from "@/lib/store";
import { capturarVersiones, useSincronizacion } from "@/lib/cloudSync";
import { periodoGestion, type PeriodoGestion } from "@/lib/gestion";
import { CATEGORIAS_CAJA, MEDIOS, resumenCaja, type FilaCaja } from "@/lib/gestion-diaria";
import type { MedioPago, MovimientoCaja } from "@/lib/registro";
import { campoRegistro, intentar } from "@/lib/registro-ui";
import { MedioPagoCampo } from "./MedioPagoCampo";
import { VersionesRegistro } from "./VersionesRegistro";
import "@/gestion.css";
import "@/gestion-diaria.css";

const boton =
  "min-h-12 rounded-xl border border-border bg-card px-4 py-2 font-semibold disabled:opacity-50";
export function CajaNegocio() {
  const s = useStore(),
    sync = useSincronizacion();
  const [periodo, setPeriodo] = useState<PeriodoGestion>(() => periodoGestion("mes", hoy()));
  const [limite, setLimite] = useState(20);
  const [editar, setEditar] = useState<MovimientoCaja | "nuevo" | null>(null);
  const [clasificar, setClasificar] = useState<FilaCaja | null>(null);
  const [verAnulados, setVerAnulados] = useState(false);
  const r = useMemo(() => {
    try {
      if (periodo.hasta > hoy()) return null;
      return resumenCaja(s, periodo);
    } catch {
      return null;
    }
  }, [s, periodo]);
  const anulados = (s.caja ?? []).filter((m) => m.anulado);
  return (
    <div className="gestion-resumen space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Entradas y salidas</p>
          <h1 className="text-3xl font-semibold">Caja del negocio</h1>
        </div>
        <Link to="/bodega" className={boton}>
          Volver a Hoy
        </Link>
      </header>
      <p className="text-muted-foreground">
        Los cobros de clientes se incorporan automáticamente. Registra aquí pagos a proveedores,
        gastos, aportes y retiros. Comprar mercadería no registra un pago por sí solo.
      </p>
      <section
        className="space-y-3 rounded-2xl border border-border bg-card p-4"
        aria-label="Período de caja"
      >
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["hoy", "Hoy"],
              ["semana", "Esta semana"],
              ["mes", "Este mes"],
            ] as const
          ).map(([tipo, label]) => (
            <button
              key={tipo}
              className={boton}
              onClick={() => {
                setPeriodo(periodoGestion(tipo, hoy()));
                setLimite(20);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["desde", "Desde"],
              ["hasta", "Hasta"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                className={campoRegistro}
                type="date"
                required
                max={hoy()}
                value={periodo[key]}
                onChange={(e) => {
                  setPeriodo((p) => ({ ...p, [key]: e.target.value }));
                  setLimite(20);
                }}
              />
            </label>
          ))}
        </div>
      </section>
      {sync.estado !== "sincronizado" && (
        <p role="status" className="rounded-xl bg-secondary p-3">
          Movimiento provisional: comprueba la sincronización antes de usar estos importes.
        </p>
      )}
      {!sync.cajaDisponible && (
        <p role="status">
          Conéctate para actualizar el registro de caja y habilitar sus movimientos.
        </p>
      )}
      <button
        className="min-h-14 rounded-xl bg-primary px-5 font-bold text-primary-foreground disabled:opacity-50"
        disabled={!sync.cajaDisponible || sync.estado === "conflicto"}
        onClick={() => {
          setEditar("nuevo");
          setClasificar(null);
        }}
      >
        Registrar entrada o salida
      </button>
      {editar && (
        <CajaForm
          key={editar === "nuevo" ? "nuevo" : editar.id}
          movimiento={editar === "nuevo" ? undefined : editar}
          onListo={() => setEditar(null)}
        />
      )}
      {clasificar && (
        <ClasificarCobro
          key={clasificar.id}
          fila={clasificar}
          onListo={() => setClasificar(null)}
        />
      )}
      {!r ? (
        <p role="alert">
          Elige fechas válidas, hasta hoy, con el inicio anterior o igual al término.
        </p>
      ) : (
        <>
          <div className="diaria-cifras">
            {[
              ["Entradas registradas", r.entradas],
              ["Salidas registradas", r.salidas],
              ["Movimiento neto", r.neto],
            ].map(([titulo, valor]) => (
              <article key={titulo} className="gestion-cifra">
                <h2 className="text-sm text-muted-foreground">{titulo}</h2>
                <p className="gestion-cifra-valor">{clp(Number(valor))}</p>
              </article>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Entradas menos salidas en estas fechas. Para conocer el dinero disponible también
            necesitas el saldo con el que comenzó el período.
          </p>
          <section className="gestion-panel" aria-label="Movimiento por medio">
            <h2 className="mb-4 text-xl font-semibold">Por dónde se movió el dinero</h2>
            <div className="diaria-medios">
              {r.porMedio.map((m) => (
                <article key={m.medio}>
                  <h3 className="font-semibold">{MEDIOS[m.medio]}</h3>
                  <dl className="diaria-importes">
                    <div>
                      <dt>Entró</dt>
                      <dd>{clp(m.entradas)}</dd>
                    </div>
                    <div>
                      <dt>Salió</dt>
                      <dd>{clp(m.salidas)}</dd>
                    </div>
                    <div>
                      <dt>Neto</dt>
                      <dd>{clp(m.neto)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </section>
          {r.sinFecha > 0 && (
            <p role="alert">
              Hay {r.sinFecha} movimientos sin fecha válida que requieren revisión y no se incluyen.
            </p>
          )}
          {r.sinMedio.length > 0 && (
            <p className="rounded-xl bg-secondary p-3">
              {r.sinMedio.length} cobros tienen el medio sin indicar. Puedes clasificarlos abajo;
              sus importes ya están incluidos una sola vez.
            </p>
          )}
          <section aria-label="Movimientos de caja" className="space-y-3">
            <h2 className="text-xl font-semibold">Movimientos del período</h2>
            {!r.filas.length && (
              <p className="gestion-panel">No hay movimientos en estas fechas.</p>
            )}
            {r.filas.slice(0, limite).map((f) => (
              <article key={f.id} className="diaria-fila">
                <div>
                  <p className="font-semibold">{f.concepto}</p>
                  <p className="text-sm text-muted-foreground">
                    {f.fecha} · {f.categoria} · {MEDIOS[f.medio]}
                  </p>
                  <p className="mt-2 font-bold">
                    {f.sentido === "entrada" ? "+" : "−"}
                    {clp(f.monto)}
                  </p>
                </div>
                <button
                  className={boton}
                  disabled={!sync.cajaDisponible || sync.estado === "conflicto"}
                  onClick={() => {
                    setEditar(
                      f.movimientoId
                        ? (s.caja?.find((m) => m.id === f.movimientoId) ?? null)
                        : null,
                    );
                    setClasificar(f.deudaId ? f : null);
                  }}
                >
                  {f.deudaId ? "Clasificar medio" : "Corregir movimiento"}
                </button>
              </article>
            ))}
            {r.filas.length > limite && (
              <button className={boton} onClick={() => setLimite((n) => n + 20)}>
                Ver más movimientos
              </button>
            )}
          </section>
        </>
      )}
      {anulados.length > 0 && (
        <section>
          <button
            className={boton}
            aria-expanded={verAnulados}
            onClick={() => setVerAnulados((v) => !v)}
          >
            {verAnulados ? "Ocultar" : "Ver"} movimientos anulados ({anulados.length})
          </button>
          {verAnulados &&
            anulados.slice(0, 20).map((m) => (
              <article key={m.id} className="gestion-panel mt-3">
                <p>
                  {m.fecha} · {m.concepto} · {clp(m.monto)} · Anulado
                </p>
                <VersionesRegistro clave={`caja:${m.id}`} />
              </article>
            ))}
          {verAnulados && anulados.length > 20 && (
            <Link to="/bodega/historial" className="block py-3 underline">
              Ver todos en el historial
            </Link>
          )}
        </section>
      )}
      <Link to="/bodega/resumen" className="inline-block min-h-11 underline">
        Ver resumen del negocio
      </Link>
    </div>
  );
}
function CajaForm({
  movimiento: m,
  onListo,
}: {
  movimiento?: MovimientoCaja | undefined;
  onListo: () => void;
}) {
  const [sentido, setSentido] = useState(m?.sentido ?? "salida"),
    [categoria, setCategoria] = useState<MovimientoCaja["categoria"]>(
      m?.categoria ?? "proveedores",
    );
  const [medio, setMedio] = useState<"efectivo" | "transferencia">(m?.medio ?? "efectivo"),
    [monto, setMonto] = useState(m ? String(m.monto) : ""),
    [fecha, setFecha] = useState(m?.fecha ?? hoy()),
    [concepto, setConcepto] = useState(m?.concepto ?? ""),
    [motivo, setMotivo] = useState("");
  const [versiones] = useState(() => (m ? capturarVersiones(`caja:${m.id}`) : {}));
  const ocupado = useRef(false);
  const guardar = (anular = false) => {
    if (ocupado.current) return;
    ocupado.current = true;
    const datos = { sentido, categoria, medio, monto: Number(monto), fecha, concepto };
    if (
      intentar(
        () =>
          actions.ejecutar(
            anular && m
              ? { tipo: "anularCaja", movimientoId: m.id, motivo }
              : m
                ? { tipo: "corregirCaja", movimientoId: m.id, ...datos, motivo }
                : { tipo: "caja", ...datos },
            versiones,
          ),
        "Movimiento guardado con historial.",
      )
    )
      onListo();
    else ocupado.current = false;
  };
  return (
    <form
      aria-label={m ? "Corregir movimiento de caja" : "Registrar movimiento de caja"}
      className="gestion-panel space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      <h2 className="text-xl font-semibold">
        {m ? "Corregir movimiento" : "Nueva entrada o salida"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          Movimiento
          <select
            className={campoRegistro}
            value={sentido}
            onChange={(e) => {
              const v = e.target.value as "entrada" | "salida";
              setSentido(v);
              setCategoria(v === "entrada" ? "aporte" : "proveedores");
            }}
          >
            <option value="salida">Salió dinero</option>
            <option value="entrada">Entró dinero</option>
          </select>
        </label>
        <label>
          Categoría
          <select
            className={campoRegistro}
            value={categoria}
            onChange={(e) => setCategoria(e.target.value as MovimientoCaja["categoria"])}
          >
            {Object.entries(CATEGORIAS_CAJA)
              .filter(
                ([key]) => (key === "aporte" || key === "otro_ingreso") === (sentido === "entrada"),
              )
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
        <label>
          Medio
          <select
            className={campoRegistro}
            value={medio}
            onChange={(e) => setMedio(e.target.value as typeof medio)}
          >
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
          </select>
        </label>
        <label>
          Importe
          <input
            className={campoRegistro}
            type="number"
            required
            min={1}
            max={1_000_000_000}
            step={1}
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
        </label>
        <label>
          Fecha
          <input
            className={campoRegistro}
            type="date"
            required
            max={hoy()}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </label>
      </div>
      <label className="block">
        Concepto
        <input
          className={campoRegistro}
          required
          minLength={3}
          maxLength={200}
          value={concepto}
          onChange={(e) => setConcepto(e.target.value)}
          placeholder="Ej.: pago de mercadería a proveedor"
        />
      </label>
      {m && (
        <label className="block">
          Motivo de la corrección
          <textarea
            className={campoRegistro}
            required
            minLength={3}
            maxLength={500}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={boton}>
          Guardar {m ? "corrección" : "movimiento"}
        </button>
        <button type="button" className={boton} onClick={onListo}>
          Cancelar
        </button>
        {m && (
          <button
            type="button"
            className={boton + " text-destructive"}
            disabled={motivo.trim().length < 3}
            onClick={() => guardar(true)}
          >
            Anular con este motivo
          </button>
        )}
      </div>
      {m && <VersionesRegistro clave={`caja:${m.id}`} />}
    </form>
  );
}
function ClasificarCobro({ fila: f, onListo }: { fila: FilaCaja; onListo: () => void }) {
  const [medio, setMedio] = useState<MedioPago>(f.medio),
    [motivo, setMotivo] = useState("");
  const [versiones] = useState(() => capturarVersiones(`deuda:${f.deudaId}`));
  const ocupado = useRef(false);
  return (
    <form
      aria-label="Clasificar cobro"
      className="gestion-panel space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ocupado.current) return;
        ocupado.current = true;
        if (
          intentar(
            () =>
              actions.ejecutar(
                {
                  tipo: "clasificarCobro",
                  deudaId: f.deudaId!,
                  abonoId: f.abonoId!,
                  medio,
                  motivo,
                },
                versiones,
              ),
            "Medio guardado con historial.",
          )
        )
          onListo();
        else ocupado.current = false;
      }}
    >
      <h2 className="text-xl font-semibold">Clasificar el cobro</h2>
      <p>
        {f.fecha} · {f.concepto} · {clp(f.monto)}
      </p>
      <MedioPagoCampo value={medio} onChange={setMedio} />
      <label className="block">
        Motivo
        <textarea
          className={campoRegistro}
          required
          minLength={3}
          maxLength={500}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej.: confirmé el comprobante de transferencia"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <button className={boton}>Guardar medio</button>
        <button type="button" className={boton} onClick={onListo}>
          Cancelar
        </button>
        <Link to="/bodega/cobros" hash={`cuenta-${f.deudaId}`} className={boton}>
          Ver la cuenta
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        Esta clasificación conserva la fecha y el importe del pago.
      </p>
    </form>
  );
}
