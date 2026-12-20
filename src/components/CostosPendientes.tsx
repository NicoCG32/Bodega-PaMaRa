import { etiquetaEnvase } from "@/lib/envases";
import { useState } from "react";
import { clp, useStore } from "@/lib/store";
import { costoConocido, ventasSinCosto } from "@/lib/gestion-diaria";
import { useSincronizacion } from "@/lib/cloudSync";
import type { Venta } from "@/lib/registro";
import { VentaForm } from "./VentaForm";
import "@/gestion-diaria.css";
export function CostosPendientes({ ventas }: { ventas?: Venta[] }) {
  const s = useStore(),
    sync = useSincronizacion();
  const [abierto, setAbierto] = useState(false),
    [limite, setLimite] = useState(5),
    [elegida, setElegida] = useState<Venta | null>(null);
  const lista = ventasSinCosto(ventas ? { ...s, ventas } : s);
  return (
    <section className="diaria-costos" aria-label="Completar costos de ventas">
      <button
        className="flex w-full items-center justify-between gap-3 text-left font-semibold"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
      >
        <span>Completar costos de ventas ({lista.length})</span>
        <span aria-hidden="true">{abierto ? "−" : "+"}</span>
      </button>
      {abierto && (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-muted-foreground">
            Revisa el costo de las unidades vendidas. Guardarlo mediante una corrección conserva el
            historial y actualiza la estimación del margen.
          </p>
          {elegida && (
            <VentaForm key={elegida.id} venta={elegida} onListo={() => setElegida(null)} />
          )}
          {!lista.length ? (
            <p>No hay ventas con costos pendientes en esta vista.</p>
          ) : (
            <ul>
              {lista.slice(0, limite).map((v) => (
                <li key={v.id}>
                  <div>
                    <p className="font-semibold">
                      {v.cliente} · {clp(v.total)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {v.creada.slice(0, 10)} ·{" "}
                      {v.lineas
                        .filter((l) => !costoConocido(l.costo))
                        .map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)}`)
                        .join(", ")}
                    </p>
                  </div>
                  <button
                    className="rounded-xl bg-secondary px-4 py-2 font-semibold disabled:opacity-50"
                    disabled={!sync.gestionDisponible || sync.estado === "conflicto"}
                    onClick={() => setElegida(v)}
                  >
                    Completar costo
                  </button>
                </li>
              ))}
            </ul>
          )}
          {lista.length > limite && (
            <button className="px-3 underline" onClick={() => setLimite((n) => n + 10)}>
              Ver más ventas
            </button>
          )}
        </div>
      )}
    </section>
  );
}
