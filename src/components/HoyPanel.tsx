import { etiquetaEnvase } from "@/lib/envases";
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { clp, hoy, useStore } from "@/lib/store";
import { pendientesHoy } from "@/lib/gestion-diaria";
import { CostosPendientes } from "./CostosPendientes";
import { useSincronizacion } from "@/lib/cloudSync";
import "@/gestion-diaria.css";
export function HoyPanel() {
  useSincronizacion();
  const s = useStore(),
    fecha = hoy();
  const p = useMemo(() => pendientesHoy(s, fecha), [s, fecha]);
  return (
    <section aria-label="Pendientes de hoy" className="mb-7 mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Qué necesita tu atención</p>
          <h2 className="text-2xl font-semibold">Hoy, a mano</h2>
        </div>
        <Link
          to="/bodega/caja"
          className="min-h-12 rounded-xl border border-border bg-card px-4 py-3 font-semibold"
        >
          Abrir caja
        </Link>
      </div>
      <div className="diaria-pendientes">
        <article className="diaria-pendiente">
          <h2>Cobros comprometidos ({p.cobros.length})</h2>
          <p>
            {p.cobros.length
              ? `${clp(p.cobros.reduce((n, c) => n + c.vencido, 0))} vencen hoy o están atrasados.`
              : "No hay compromisos de pago vencidos."}
          </p>
          <ul>
            {p.cobros.slice(0, 5).map((c) => (
              <li key={c.deuda.id}>
                <span>
                  {c.deuda.cliente} · {clp(c.vencido)}
                </span>
                <Link to="/bodega/cobros" hash={`cuenta-${c.deuda.id}`}>
                  Ver cuenta y registrar pago
                </Link>
              </li>
            ))}
          </ul>
          {p.sinFecha.length > 0 && (
            <p>{p.sinFecha.length} cuentas pendientes no tienen fecha comprometida.</p>
          )}
          <Link to="/bodega/cobros">Ver todos los cobros</Link>
        </article>
        <article className="diaria-pendiente">
          <h2>Listos para entregar ({p.entregas.length})</h2>
          <p>
            {p.entregas.length
              ? "Estos encargos ya llegaron y esperan su entrega."
              : "No hay encargos llegados por entregar."}
          </p>
          <ul>
            {p.entregas.slice(0, 5).map((e) => (
              <li key={e.id}>
                {e.cliente} · {etiquetaEnvase(e.codigo)}
              </li>
            ))}
          </ul>
          <p>{p.porLlegar.length} encargos por llegar.</p>
          <Link to="/bodega/encargos">Revisar entregas y encargos</Link>
        </article>
        <article className="diaria-pendiente">
          <h2>Por reponer ({p.reponer.length})</h2>
          <p>Sin existencias, con encargos pendientes o ventas en los últimos 30 días.</p>
          {p.reponer.length ? (
            <ul>
              {p.reponer.slice(0, 5).map((r) => (
                <li key={r.codigo}>
                  <strong>{etiquetaEnvase(r.codigo)}</strong> · {r.nombre}
                </li>
              ))}
            </ul>
          ) : (
            <p>No hay reposiciones sugeridas.</p>
          )}
          <Link to="/bodega/stock">Revisar existencias</Link>
        </article>
        <article className="diaria-pendiente">
          <h2>Tu semana</h2>
          <p>
            Revisa ventas, dinero recibido, saldo pendiente y margen. Puedes preparar un resumen
            para guardar o compartir.
          </p>
          <Link to="/bodega/resumen">Abrir resumen del negocio</Link>
          <Link to="/bodega/compras">Registrar compras y costos</Link>
        </article>
      </div>
      <CostosPendientes />
    </section>
  );
}
