import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { registrosConfirmados, useSincronizacion } from "@/lib/cloudSync";
import { descripcionRegistro, campoRegistro } from "@/lib/registro-ui";
import { VersionesRegistro } from "@/components/VersionesRegistro";
import { VentaForm } from "@/components/VentaForm";
import { useStore } from "@/lib/store";
import type { Venta } from "@/lib/registro";

export const Route = createFileRoute("/bodega/historial")({
  head: () => ({ meta: [{ title: "Historial y versiones · PaMaRa AyN" }] }),
  component: Historial,
});
function Historial() {
  useSincronizacion();
  const s = useStore();
  const [tipo, setTipo] = useState("venta");
  const [buscar, setBuscar] = useState("");
  const [limite, setLimite] = useState(30);
  const [venta, setVenta] = useState<Venta | null>(null);
  const registros = registrosConfirmados()
    .filter(
      (r) =>
        r.clave.startsWith(tipo + ":") &&
        descripcionRegistro(r.clave, r.datos).toLowerCase().includes(buscar.toLowerCase()),
    )
    .sort((a, b) => {
      const da = a.datos as Record<string, string>;
      const db = b.datos as Record<string, string>;
      return (db["fecha"] ?? db["creada"] ?? "").localeCompare(da["fecha"] ?? da["creada"] ?? "");
    });
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">Historial y versiones</h1>
      <p>
        Movimientos confirmados en la nube. Las correcciones conservan los registros originales.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Ver
          <select
            className={campoRegistro}
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);
              setLimite(30);
            }}
          >
            {[
              ["venta", "Ventas"],
              ["compra", "Compras de mercadería"],
              ["caja", "Entradas y salidas de caja"],
              ["costo", "Costos de referencia"],
              ["movimiento", "Entradas y salidas de existencias"],
              ["deuda", "Cuentas y abonos"],
              ["producto", "Productos, incluidos los retirados"],
              ["precios", "Precios de la tienda"],
              ["encargo", "Encargos, incluidos los anulados"],
              ["cliente", "Clientes"],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Buscar
          <input
            className={campoRegistro}
            value={buscar}
            onChange={(e) => {
              setBuscar(e.target.value);
              setLimite(30);
            }}
            placeholder="Cliente, producto o movimiento"
          />
        </label>
      </div>
      {venta && <VentaForm venta={venta} onListo={() => setVenta(null)} />}
      {!registros.length && (
        <p className="rounded-2xl bg-card p-5">No hay registros que coincidan.</p>
      )}
      {registros.slice(0, limite).map((r) => (
        <article key={r.clave} className="space-y-2 rounded-2xl bg-card p-4 shadow-soft">
          <p className="font-semibold">
            {descripcionRegistro(r.clave, r.datos)}
            {r.eliminado ? " · retirado" : ""}
          </p>
          {tipo === "venta" && !(r.datos as Venta).anulada && (
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() =>
                setVenta(s.ventas?.find((v) => v.id === (r.datos as Venta).id) ?? null)
              }
            >
              Corregir esta venta
            </button>
          )}
          <VersionesRegistro clave={r.clave} />
        </article>
      ))}
      {registros.length > limite && (
        <button
          type="button"
          className="min-h-12 rounded-xl bg-secondary px-4"
          onClick={() => setLimite((n) => n + 30)}
        >
          Ver más registros
        </button>
      )}
    </div>
  );
}
