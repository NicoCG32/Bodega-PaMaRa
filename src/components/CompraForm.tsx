import { etiquetaEnvase, opcionesEnvase, porFragancia } from "@/lib/envases";
import { useRef, useState } from "react";
import { actions, clp, hoy, useStore } from "@/lib/store";
import { capturarVersiones } from "@/lib/cloudSync";
import { campoRegistro, intentar } from "@/lib/registro-ui";
import type { Compra } from "@/lib/registro";

export function CompraForm({ compra, onListo }: { compra?: Compra; onListo: () => void }) {
  const { productos: inventario, costos = [] } = useStore();
  const productos = [...porFragancia(inventario).values()].flatMap(opcionesEnvase);
  const [lineas, setLineas] = useState(
    () =>
      compra?.lineas.map((l) => ({
        ...l,
        cantidad: String(l.cantidad),
        costo: String(l.costo),
      })) ?? [{ codigo: "", nombre: "", cantidad: "1", costo: "" }],
  );
  const [fecha, setFecha] = useState(compra?.fecha ?? hoy());
  const [proveedor, setProveedor] = useState(compra?.proveedor ?? "");
  const [nota, setNota] = useState(compra?.nota ?? "");
  const [sumarStock, setSumarStock] = useState(compra?.sumarStock ?? true);
  const [referenciaCostos, setReferenciaCostos] = useState(compra?.referenciaCostos ?? true);
  const [motivo, setMotivo] = useState("");
  const [versiones] = useState(() => (compra ? capturarVersiones(`compra:${compra.id}`) : {}));
  const guardando = useRef(false);
  const total = lineas.reduce((n, l) => n + Number(l.cantidad) * Number(l.costo), 0);
  function cambiar(i: number, campo: "codigo" | "cantidad" | "costo", valor: string) {
    setLineas((ls) =>
      ls.map((l, n) => {
        if (n !== i) return l;
        const p = campo === "codigo" ? productos.find((p) => p.codigo === valor) : undefined;
        return {
          ...l,
          [campo]: valor,
          ...(p
            ? {
                nombre: p.inspiracion || p.nombre || p.codigo,
                costo: String(costos.find((c) => c.codigo === valor)?.unitario ?? ""),
              }
            : {}),
        };
      }),
    );
  }
  return (
    <form
      className="space-y-4 rounded-2xl border border-border bg-card p-5"
      aria-label={compra ? "Corregir compra" : "Registrar compra"}
      onSubmit={(e) => {
        e.preventDefault();
        if (guardando.current) return;
        guardando.current = true;
        const ok = intentar(() => {
          const ls = lineas.map((l) => ({
            ...l,
            cantidad: Number(l.cantidad),
            costo: Number(l.costo),
          }));
          if (compra)
            actions.ejecutar(
              {
                tipo: "corregirCompra",
                compraId: compra.id,
                lineas: ls,
                fecha,
                proveedor,
                nota,
                motivo,
              },
              versiones,
            );
          else
            actions.ejecutar({
              tipo: "compra",
              lineas: ls,
              fecha,
              proveedor,
              nota,
              sumarStock,
              referenciaCostos,
            });
        }, "Compra guardada en este teléfono.");
        if (ok) onListo();
        else guardando.current = false;
      }}
    >
      <h2 className="text-2xl font-semibold">{compra ? "Corregir compra" : "Registrar compra"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Fecha de compra
          <input
            type="date"
            required
            max={hoy()}
            className={campoRegistro}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </label>
        <label>
          Proveedor (opcional)
          <input
            maxLength={160}
            className={campoRegistro}
            value={proveedor}
            onChange={(e) => setProveedor(e.target.value)}
          />
        </label>
      </div>
      {lineas.map((l, i) => (
        <fieldset key={i} className="rounded-xl border border-border p-3">
          <legend>Producto {i + 1}</legend>
          <label>
            Producto
            <select
              required
              aria-label={`Producto de compra ${i + 1}`}
              className={campoRegistro}
              value={l.codigo}
              onChange={(e) => cambiar(i, "codigo", e.target.value)}
            >
              <option value="">Selecciona un producto</option>
              {!productos.some((p) => p.codigo === l.codigo) && l.codigo && (
                <option value={l.codigo}>
                  {etiquetaEnvase(l.codigo)} · {l.nombre}
                </option>
              )}
              {productos.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {etiquetaEnvase(p.codigo)} · {p.inspiracion || p.nombre}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Unidades
              <input
                required
                type="number"
                min={1}
                max={10000}
                step={1}
                aria-label={`Unidades de compra ${i + 1}`}
                className={campoRegistro}
                value={l.cantidad}
                onChange={(e) => cambiar(i, "cantidad", e.target.value)}
              />
            </label>
            <label>
              Costo por unidad
              <input
                required
                type="number"
                min={0}
                max={1_000_000_000}
                step={1}
                aria-label={`Costo de compra ${i + 1}`}
                className={campoRegistro}
                value={l.costo}
                onChange={(e) => cambiar(i, "costo", e.target.value)}
              />
            </label>
          </div>
          {lineas.length > 1 && (
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => setLineas((ls) => ls.filter((_, n) => n !== i))}
            >
              Quitar producto {i + 1}
            </button>
          )}
        </fieldset>
      ))}
      {lineas.length < 30 && (
        <button
          type="button"
          className="min-h-11 underline"
          onClick={() =>
            setLineas((ls) => [...ls, { codigo: "", nombre: "", cantidad: "1", costo: "" }])
          }
        >
          Agregar otro producto
        </button>
      )}
      <p className="text-2xl font-bold">Total {clp(Number.isFinite(total) ? total : 0)}</p>
      <label className="block">
        Nota (opcional)
        <input
          maxLength={500}
          className={campoRegistro}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
      </label>
      {!compra ? (
        <>
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              checked={sumarStock}
              onChange={(e) => setSumarStock(e.target.checked)}
            />
            Sumar estas unidades al stock
          </label>
          <p className="text-sm text-muted-foreground">
            Desmárcalo si esa llegada ya está anotada en Bodega.
          </p>
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              checked={referenciaCostos}
              onChange={(e) => setReferenciaCostos(e.target.checked)}
            />
            Usar estos costos como referencia para próximas ventas
          </label>
        </>
      ) : (
        <label className="block">
          Motivo de la corrección
          <input
            required
            minLength={3}
            maxLength={500}
            className={campoRegistro}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </label>
      )}
      <p className="text-sm text-muted-foreground">
        El importe registra la compra de mercadería. Los costos de ventas anteriores se conservan.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="min-h-12 rounded-xl bg-secondary px-4" onClick={onListo}>
          Cancelar
        </button>
        <button className="min-h-12 rounded-xl bg-primary px-4 text-primary-foreground">
          {compra ? "Guardar corrección" : "Guardar compra"}
        </button>
      </div>
    </form>
  );
}
