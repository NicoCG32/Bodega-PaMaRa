import { etiquetaEnvase } from "@/lib/envases";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CompraForm } from "@/components/CompraForm";
import { CostosPanel } from "@/components/CostosPanel";
import { VersionesRegistro } from "@/components/VersionesRegistro";
import { actions, clp, useStore } from "@/lib/store";
import { capturarVersiones, useSincronizacion } from "@/lib/cloudSync";
import { campoRegistro, intentar } from "@/lib/registro-ui";
import type { Compra } from "@/lib/registro";

export const Route = createFileRoute("/bodega/compras")({
  head: () => ({ meta: [{ title: "Compras y costos · PaMaRa AyN" }] }),
  component: Compras,
});
function Compras() {
  const { gestionDisponible } = useSincronizacion();
  if (!gestionDisponible)
    return (
      <p role="status">
        Estamos preparando compras y costos para esta cuenta. Ventas y cobros siguen disponibles.
      </p>
    );
  return <ComprasDisponibles />;
}
function ComprasDisponibles() {
  const { compras = [] } = useStore();
  const [formulario, setFormulario] = useState<Compra | "nueva" | null>(null);
  const [verAnuladas, setVerAnuladas] = useState(false);
  const [limite, setLimite] = useState(20);
  const lista = compras
    .filter((c) => verAnuladas || !c.anulada)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.registrada.localeCompare(a.registrada));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Compras y costos</h1>
        <Link to="/bodega/resumen" className="min-h-11 underline">
          Ver resumen del negocio
        </Link>
      </div>
      <p>
        Registra la mercadería comprada y su costo. Puedes sumar existencias o indicar que la
        llegada ya estaba anotada.
      </p>
      {formulario ? (
        <CompraForm
          key={formulario === "nueva" ? "nueva" : formulario.id}
          {...(formulario !== "nueva" ? { compra: formulario } : {})}
          onListo={() => setFormulario(null)}
        />
      ) : (
        <button
          type="button"
          className="min-h-12 rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
          onClick={() => setFormulario("nueva")}
        >
          Registrar compra
        </button>
      )}
      <CostosPanel />
      <section className="space-y-3" aria-label="Compras registradas">
        <h2 className="text-xl font-semibold">Compras registradas</h2>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={verAnuladas}
            onChange={(e) => setVerAnuladas(e.target.checked)}
          />
          Incluir compras anuladas
        </label>
        {!lista.length && (
          <p className="rounded-2xl bg-card p-5">Aún no hay compras que mostrar.</p>
        )}
        {lista.slice(0, limite).map((c) => (
          <article key={c.id} className="space-y-3 rounded-2xl bg-card p-4 shadow-soft">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {c.fecha} · {c.proveedor || "Sin proveedor"}
                {c.anulada ? " · Anulada" : ""}
              </strong>
              <span className="font-bold">{clp(c.total)}</span>
            </div>
            <ul>
              {c.lineas.map((l) => (
                <li key={l.codigo}>
                  {l.cantidad} × {etiquetaEnvase(l.codigo)} · {l.nombre} · {clp(l.costo)} por unidad
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              {c.anulada
                ? c.sumarStock
                  ? "Entrada de existencias revertida al anular."
                  : "Compra anulada sin cambios en existencias."
                : c.sumarStock
                  ? "Existencias incorporadas con la compra."
                  : "Compra registrada sin volver a sumar existencias."}
              {c.nota ? ` ${c.nota}` : ""}
            </p>
            {!c.anulada && (
              <>
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => setFormulario(c)}
                >
                  Corregir compra
                </button>
                <AnularCompra key={c.id} compra={c} />
              </>
            )}
            <VersionesRegistro clave={`compra:${c.id}`} />
          </article>
        ))}
        {lista.length > limite && (
          <button
            type="button"
            className="min-h-12 underline"
            onClick={() => setLimite((n) => n + 20)}
          >
            Ver más compras
          </button>
        )}
      </section>
    </div>
  );
}
function AnularCompra({ compra }: { compra: Compra }) {
  const [abierto, setAbierto] = useState(false),
    [motivo, setMotivo] = useState("");
  const [versiones, setVersiones] = useState<Record<string, number>>({});
  return abierto ? (
    <form
      className="space-y-3 rounded-xl bg-secondary p-3"
      aria-label="Anular compra"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          intentar(
            () =>
              actions.ejecutar({ tipo: "anularCompra", compraId: compra.id, motivo }, versiones),
            "Anulación guardada en este teléfono.",
          )
        )
          setAbierto(false);
      }}
    >
      <p>
        {compra.sumarStock
          ? "Se retirarán las unidades de esta compra. Si ya se vendieron y no quedan suficientes, la anulación se rechazará."
          : "Se anulará el importe registrado; las existencias no cambiarán."}{" "}
        Las ventas anteriores conservan su costo. Si esta compra fija una referencia de costo, habrá
        que registrar otra para próximas ventas.
      </p>
      <label>
        Motivo de la anulación
        <input
          required
          minLength={3}
          maxLength={500}
          className={campoRegistro}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
        />
      </label>
      <div className="flex gap-3">
        <button type="button" className="min-h-11 underline" onClick={() => setAbierto(false)}>
          Cancelar anulación
        </button>
        <button className="min-h-11 rounded-xl bg-primary px-3 text-primary-foreground">
          Confirmar anulación
        </button>
      </div>
    </form>
  ) : (
    <button
      type="button"
      className="ml-4 min-h-11 underline"
      onClick={() => {
        setVersiones(capturarVersiones(`compra:${compra.id}`));
        setAbierto(true);
      }}
    >
      Anular compra
    </button>
  );
}
