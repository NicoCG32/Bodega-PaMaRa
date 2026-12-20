import {
  codigoPerfume,
  etiquetaEnvase,
  normCodigo,
  opcionesEnvase,
  porFragancia,
  volumen,
  fragancia,
} from "@/lib/envases";
import { useRef, useState } from "react";
import {
  actions,
  clp,
  hoy,
  precioVenta,
  uid,
  useStore,
  type Cuota,
  type Encargo,
} from "@/lib/store";
import type { Venta, MedioPago } from "@/lib/registro";
import { MedioPagoCampo } from "./MedioPagoCampo";
import { intentar, campoRegistro } from "@/lib/registro-ui";
import { capturarVersiones, useSincronizacion } from "@/lib/cloudSync";

export type BorradorVenta = {
  cliente?: string | undefined;
  codigo?: string | undefined;
  cantidad?: number | undefined;
  total?: number | undefined;
  abono?: number | undefined;
  cuotas?: Cuota[] | undefined;
  pagada?: boolean | undefined;
};
const boton = "min-h-12 rounded-xl bg-secondary px-4 py-2 font-semibold";
export function VentaForm({
  onListo,
  productoInicial,
  encargo,
  borrador,
  venta,
}: {
  onListo: () => void;
  productoInicial?: string;
  encargo?: Encargo;
  borrador?: BorradorVenta;
  venta?: Venta;
}) {
  const { productos: inventario, precios, clientes = [], deudas, costos = [] } = useStore();
  const { gestionDisponible, cajaDisponible } = useSincronizacion();
  const [medio, setMedio] = useState<MedioPago>("sin_indicar");
  const inicial = normCodigo(productoInicial ?? borrador?.codigo ?? encargo?.codigo ?? "");
  const grupos = porFragancia(inventario);
  const productos = [...grupos.values()]
    .flatMap(opcionesEnvase)
    .filter((p) => !p.codigo.startsWith("O-") || !codigoPerfume(p.nombre));
  const inicialProducto = productos.find((p) => p.codigo === inicial);
  const nombreInicial = borrador?.cliente ?? encargo?.cliente ?? "";
  const coincidencias = clientes.filter(
    (c) => c.nombre.toLowerCase() === nombreInicial.toLowerCase(),
  );
  const [clienteId, setClienteId] = useState(
    venta?.clienteId ?? (coincidencias.length === 1 ? coincidencias[0]!.id : ""),
  );
  const [nuevoId] = useState(uid);
  const [nombre, setNombre] = useState(nombreInicial);
  const [telefono, setTelefono] = useState("");
  const [lineas, setLineas] = useState(
    () =>
      venta?.lineas.map((l) => ({
        codigo: l.codigo,
        cantidad: String(l.cantidad),
        precio: String(l.precio),
        costo: l.costo === null || l.costo === undefined ? "" : String(l.costo),
      })) ?? [
        {
          codigo: inicial,
          costo: String(costos.find((c) => c.codigo === inicial)?.unitario ?? ""),
          cantidad: String(borrador?.cantidad ?? 1),
          precio: String(
            borrador?.total
              ? borrador.total / (borrador.cantidad ?? 1)
              : (encargo?.precio ??
                  (inicialProducto ? precioVenta(inicialProducto, precios).precio : 0)),
          ),
        },
      ],
  );
  const [modo, setModo] = useState<"contado" | "fiado">(
    borrador && !borrador.pagada ? "fiado" : "contado",
  );
  const [abono, setAbono] = useState(String(borrador?.abono ?? 0));
  const [cuotas, setCuotas] = useState(() =>
    (venta
      ? (deudas.find((d) => d.id === venta.deudaId)?.cuotas ?? [])
      : (borrador?.cuotas ?? [])
    ).map((c) => ({ ...c, monto: String(c.monto) })),
  );
  const [motivo, setMotivo] = useState("");
  const [versiones] = useState(() =>
    venta ? capturarVersiones(`venta:${venta.id}`, `deuda:${venta.deudaId}`) : {},
  );
  const [guardado, setGuardado] = useState(false);
  const ocupado = useRef(false);
  const total = lineas.reduce((n, l) => n + Number(l.cantidad) * Number(l.precio), 0);
  function prevision(codigo: string, cantidad: number) {
    const stock = productos.find((p) => p.codigo === codigo)?.stock ?? 0;
    if (cantidad > stock)
      return "Faltan unidades en bodega. Revisa el tamaño o registra la llegada.";
    return "Bodega después de vender · " + (stock - cantidad) + " de " + stock;
  }
  function cambiar(i: number, key: "codigo" | "cantidad" | "precio" | "costo", value: string) {
    setLineas((ls) =>
      ls.map((l, n) => {
        if (n !== i) return l;
        const p = key === "codigo" ? productos.find((p) => p.codigo === value) : undefined;
        return {
          ...l,
          [key]: value,
          ...(p
            ? {
                precio: String(precioVenta(p, precios).precio),
                costo: String(costos.find((c) => c.codigo === p.codigo)?.unitario ?? ""),
              }
            : {}),
        };
      }),
    );
  }
  return (
    <form
      className="space-y-4 rounded-3xl border border-border bg-card p-5"
      aria-label={venta ? "Corregir venta" : "Registrar venta"}
      onSubmit={(e) => {
        e.preventDefault();
        if (ocupado.current) return;
        ocupado.current = true;
        const ok = intentar(
          () => {
            const ls = lineas.map((l) => ({
              codigo: l.codigo,
              nombre:
                venta?.lineas.find((anterior) => anterior.codigo === l.codigo)?.nombre ??
                (productos.find((p) => p.codigo === l.codigo)?.inspiracion ||
                  productos.find((p) => p.codigo === l.codigo)?.nombre ||
                  l.codigo),
              cantidad: Number(l.cantidad),
              precio: Number(l.precio),
              ...(gestionDisponible
                ? { costo: l.costo.trim() === "" ? null : Number(l.costo) }
                : {}),
            }));
            const plan = cuotas.map((c) => ({ ...c, monto: Number(c.monto), pagada: false }));
            if (venta)
              actions.ejecutar(
                { tipo: "corregirVenta", ventaId: venta.id, lineas: ls, cuotas: plan, motivo },
                versiones,
              );
            else {
              if (!clienteId && !nombre.trim() && (modo === "fiado" || telefono.trim()))
                throw new Error("Escribe el nombre de la persona.");
              const cli =
                clientes.find((c) => c.id === clienteId) ??
                (!nombre.trim()
                  ? { id: "mostrador:" + nuevoId, nombre: "Venta de mostrador" }
                  : {
                      id: nuevoId,
                      nombre: nombre.trim(),
                      telefono: telefono.trim() || undefined,
                    });
              actions.registrarVenta({
                cliente: cli,
                lineas: ls,
                abonoInicial: modo === "contado" ? total : Number(abono),
                ...(cajaDisponible ? { medio } : {}),
                cuotas: modo === "fiado" ? plan : [],
                ...(encargo ? { encargoId: encargo.id } : {}),
              });
            }
          },
          venta ? "Corrección guardada en este teléfono." : "Venta guardada en este teléfono.",
        );
        if (ok) {
          setGuardado(true);
          onListo();
        } else ocupado.current = false;
      }}
    >
      <h3 className="text-2xl font-semibold">{venta ? "Corregir venta" : "Registrar venta"}</h3>
      {!venta && (
        <details open={modo === "fiado" || !!nombreInicial} className="space-y-3">
          <summary className="cursor-pointer py-2 font-semibold">
            {modo === "fiado" ? "Cliente para el cobro" : "Datos del cliente (opcional)"}
          </summary>
          <label className="block font-semibold">
            Cliente
            <select
              className={campoRegistro}
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
            >
              <option value="">Nuevo cliente</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {c.telefono ? ` · ${c.telefono}` : ` · ${c.id.slice(-5)}`}
                </option>
              ))}
            </select>
          </label>
          {!clienteId && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="font-semibold">
                Nombre
                <input
                  required={modo === "fiado"}
                  maxLength={160}
                  className={campoRegistro}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                />
              </label>
              <label className="font-semibold">
                WhatsApp (opcional)
                <input
                  type="tel"
                  maxLength={40}
                  className={campoRegistro}
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                />
              </label>
            </div>
          )}
        </details>
      )}
      {venta && (
        <p>
          {venta.cliente} · cuenta {venta.id.slice(-6)}
        </p>
      )}
      <div className="space-y-3">
        {lineas.map((l, i) => (
          <fieldset key={i} className="min-w-0 rounded-2xl bg-secondary/50 p-3">
            <legend className="px-1 font-semibold">Producto {i + 1}</legend>
            <label className="block min-w-0">
              Perfume o producto
              <select
                required
                aria-label={`Producto ${i + 1}`}
                className={campoRegistro}
                value={l.codigo}
                onChange={(e) => cambiar(i, "codigo", e.target.value)}
              >
                <option value="">Selecciona un producto</option>
                {productos
                  .filter((p) => p.stock > 0 || p.codigo === l.codigo)
                  .sort((a, b) =>
                    etiquetaEnvase(a.codigo).localeCompare(etiquetaEnvase(b.codigo), "es", {
                      numeric: true,
                    }),
                  )
                  .map((p) => (
                    <option key={p.codigo} value={p.codigo}>
                      {p.codigo.startsWith("O-") ? "" : etiquetaEnvase(p.codigo) + " · "}
                      {p.inspiracion || p.nombre} · {p.stock} disponibles
                    </option>
                  ))}
              </select>
            </label>
            {volumen(l.codigo) && (
              <div className="mt-2 flex gap-1">
                {productos
                  .filter((p) => fragancia(p.codigo) === fragancia(l.codigo))
                  .map((p) => (
                    <button
                      key={p.codigo}
                      type="button"
                      disabled={
                        !p.stock &&
                        p.codigo !== l.codigo &&
                        !venta?.lineas.some((x) => x.codigo === p.codigo)
                      }
                      aria-pressed={l.codigo === p.codigo}
                      onClick={() => {
                        if (p.codigo !== l.codigo) cambiar(i, "codigo", p.codigo);
                      }}
                      className="min-h-12 flex-1 rounded-xl bg-card text-sm font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-50"
                    >
                      {volumen(p.codigo)} ml{" "}
                      <small className="block font-normal">{p.stock} en bodega</small>
                    </button>
                  ))}
              </div>
            )}
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label>
                Unidades
                <input
                  required
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  aria-label={`Unidades ${i + 1}`}
                  className={campoRegistro}
                  value={l.cantidad}
                  onChange={(e) => cambiar(i, "cantidad", e.target.value)}
                />
              </label>
              <label>
                Precio por unidad
                <input
                  required
                  type="number"
                  min={0}
                  step={1}
                  aria-label={`Precio por unidad ${i + 1}`}
                  className={campoRegistro}
                  value={l.precio}
                  onChange={(e) => cambiar(i, "precio", e.target.value)}
                />
              </label>
            </div>
            {!venta && l.codigo && (
              <p className="mt-2 text-sm font-medium" aria-live="polite">
                {prevision(l.codigo, Number(l.cantidad))}
              </p>
            )}
            {gestionDisponible && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer py-2">Costo de compra (opcional)</summary>
                <label className="mt-3 block text-sm">
                  Costo por unidad (opcional)
                  <input
                    type="number"
                    min={0}
                    step={1}
                    aria-label={`Costo por unidad ${i + 1}`}
                    className={campoRegistro}
                    value={l.costo}
                    onChange={(e) => cambiar(i, "costo", e.target.value)}
                    placeholder="Desconocido"
                  />
                </label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Revisa el costo de estas unidades. Se conservará con la venta; vacío significa
                  desconocido.
                </p>
              </details>
            )}
            {lineas.length > 1 && (
              <button
                type="button"
                className="mt-2 min-h-11 underline"
                onClick={() => setLineas((ls) => ls.filter((_, n) => n !== i))}
              >
                Quitar este producto
              </button>
            )}
          </fieldset>
        ))}
        {lineas.length < 30 && (
          <button
            type="button"
            className={boton}
            onClick={() =>
              setLineas((ls) => [...ls, { codigo: "", cantidad: "1", precio: "0", costo: "" }])
            }
          >
            Agregar otro producto
          </button>
        )}
      </div>
      <p className="text-2xl font-bold">Total {clp(Number.isFinite(total) ? total : 0)}</p>
      {!venta && (
        <>
          <label className="block font-semibold">
            Pago
            <select
              className={campoRegistro}
              value={modo}
              onChange={(e) => setModo(e.target.value as "contado" | "fiado")}
            >
              <option value="contado">Pagó todo</option>
              <option value="fiado">Queda fiado / abona una parte</option>
            </select>
          </label>
          {modo === "fiado" && (
            <label className="block font-semibold">
              Pagó ahora
              <input
                className={campoRegistro}
                required
                type="number"
                min={0}
                max={total}
                step={1}
                value={abono}
                onChange={(e) => setAbono(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {!venta && cajaDisponible && (modo === "contado" || Number(abono) > 0) && (
        <MedioPagoCampo value={medio} onChange={setMedio} />
      )}
      {(venta || modo === "fiado") && (
        <fieldset className="space-y-3">
          <legend className="font-semibold">Compromisos de pago (opcional)</legend>
          {cuotas.map((c, i) => (
            <div key={c.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <label>
                Fecha
                <input
                  className={campoRegistro}
                  type="date"
                  required
                  value={c.fecha}
                  onChange={(e) =>
                    setCuotas((cs) =>
                      cs.map((x, n) => (n === i ? { ...x, fecha: e.target.value } : x)),
                    )
                  }
                />
              </label>
              <label>
                Importe
                <input
                  className={campoRegistro}
                  type="number"
                  required
                  min={1}
                  step={1}
                  value={c.monto}
                  onChange={(e) =>
                    setCuotas((cs) =>
                      cs.map((x, n) => (n === i ? { ...x, monto: e.target.value } : x)),
                    )
                  }
                />
              </label>
              <button
                type="button"
                className="self-end min-h-12 px-2"
                aria-label={`Quitar cuota ${i + 1}`}
                onClick={() => setCuotas((cs) => cs.filter((_, n) => n !== i))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className={boton}
            onClick={() =>
              setCuotas((cs) => [...cs, { id: uid(), fecha: hoy(), monto: "", pagada: false }])
            }
          >
            Agregar fecha de pago
          </button>
        </fieldset>
      )}
      {venta && (
        <label className="block font-semibold">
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
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={boton} onClick={onListo}>
          Cancelar
        </button>
        <button
          disabled={guardado}
          className="min-h-14 rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-50"
        >
          {venta ? "Guardar corrección" : "Guardar venta"}
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        El saldo y las existencias se actualizan juntos. Si aparece un conflicto, revisa el aviso
        antes de continuar.
      </p>
    </form>
  );
}
