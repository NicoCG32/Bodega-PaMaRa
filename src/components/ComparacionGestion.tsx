import { clp } from "@/lib/store";
import type { ResumenGestion } from "@/lib/gestion";
import "@/gestion-diaria.css";
export function ComparacionGestion({
  actual: r,
  anterior: a,
}: {
  actual: ResumenGestion;
  anterior: ResumenGestion;
}) {
  return (
    <section className="gestion-panel" aria-label="Comparación con el período anterior">
      <h2 className="text-xl font-semibold">Frente al período anterior</h2>
      <p className="mb-4 mt-2 text-sm text-muted-foreground">
        {a.periodo.desde.split("-").reverse().join("-")} al{" "}
        {a.periodo.hasta.split("-").reverse().join("-")} · La misma cantidad de días, inmediatamente
        antes.
      </p>
      <div className="diaria-comparaciones">
        {(
          [
            ["Ventas", r.vendido, a.vendido, true],
            ["Dinero recibido", r.recibido, a.recibido, true],
            ["Unidades vendidas", r.unidades, a.unidades, false],
            ["Compras", r.comprado, a.comprado, true],
          ] as const
        ).map(([label, valor, previo, dinero]) => {
          const diferencia = valor - previo;
          return (
            <div key={label}>
              <p className="font-semibold">{label}</p>
              <strong>
                {diferencia > 0 ? "+" : diferencia < 0 ? "−" : ""}
                {dinero ? clp(Math.abs(diferencia)) : Math.abs(diferencia).toLocaleString("es-CL")}
              </strong>
              <p>
                {previo > 0
                  ? `${diferencia > 0 ? "+" : ""}${((100 * diferencia) / previo).toLocaleString("es-CL", { maximumFractionDigits: 1 })} %`
                  : "Sin base para calcular porcentaje"}
              </p>
              <p className="mt-2 text-muted-foreground">
                Anterior: {dinero ? clp(previo) : previo.toLocaleString("es-CL")}
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        La comparación usa los registros existentes. Un período sin registros no confirma que no
        haya habido actividad.
      </p>
    </section>
  );
}
