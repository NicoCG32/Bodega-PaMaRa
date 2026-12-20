import { etiquetaEnvase } from "./envases";
import { ZodError } from "zod";
import { toast } from "sonner";
import { clp, PRECIOS_ENVASE } from "./store";
import { tituloComando, type Comando, type LineaCompra, type LineaVenta } from "./registro";

export function descripcionComando(c: Comando) {
  if (c.tipo === "compra" || c.tipo === "corregirCompra")
    return `${c.proveedor || "Sin proveedor"} · ${c.lineas.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)} a ${clp(l.costo)}`).join(", ")} · ${clp(c.lineas.reduce((n, l) => n + l.cantidad * l.costo, 0))}`;
  if (c.tipo === "costo")
    return `${etiquetaEnvase(c.costo.codigo)} · costo por unidad ${clp(c.costo.unitario)} · ${c.motivo}`;
  if (c.tipo === "venta")
    return `${c.cliente.nombre} · ${c.lineas.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)}`).join(", ")} · total ${clp(c.lineas.reduce((n, l) => n + l.cantidad * l.precio, 0))} · pagó ${clp(c.abonoInicial)}`;
  if (c.tipo === "abono") return `Abono de ${clp(c.monto)} · cuenta ${c.deudaId.slice(-6)}`;
  if (c.tipo === "precios") return descripcionRegistro("precios:tienda", c.precios);
  if (c.tipo === "asignarEnvase") return `${c.cantidad} unidades a ${etiquetaEnvase(c.destino)}`;
  if (c.tipo === "stock")
    return `${etiquetaEnvase(c.codigo)} · ${c.delta > 0 ? "+" : ""}${c.delta} unidades · ${c.motivo}`;
  if (c.tipo === "producto")
    return descripcionRegistro(`producto:${c.producto.codigo}`, c.producto);
  if (c.tipo === "corregirAbono") return `Importe correcto ${clp(c.monto)} · ${c.motivo}`;
  if (c.tipo === "corregirCuenta") return `Total correcto ${clp(c.total)} · ${c.motivo}`;
  if (c.tipo === "corregirVenta")
    return `${c.lineas.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)} a ${clp(l.precio)}`).join(", ")} · ${c.motivo}`;
  if (c.tipo === "restaurar")
    return `Versión ${c.revision}: ${descripcionRegistro(c.clave, c.datos)}`;
  if (c.tipo === "cliente") return `${c.cliente.nombre} · ${c.cliente.telefono ?? "sin teléfono"}`;
  return tituloComando(c);
}

export const campoRegistro =
  "mt-1 min-h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-base";
export function descripcionRegistro(clave: string, datos: unknown): string {
  const d = datos as Record<string, unknown>;
  if (!d || typeof d !== "object") return String(datos ?? "Sin datos");
  const tipo = clave.split(":")[0];
  if (tipo === "compra") {
    const ls = (Array.isArray(d["lineas"]) ? d["lineas"] : []) as LineaCompra[];
    return `${d["proveedor"] || "Sin proveedor"} · ${String(d["fecha"])} · ${ls.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)} a ${clp(l.costo)}`).join(", ")} · ${clp(Number(d["total"]))}${d["anulada"] ? " · anulada" : ""}`;
  }
  if (tipo === "caja")
    return `${d["fecha"]} · ${d["sentido"]} · ${d["concepto"]} · ${clp(Number(d["monto"]))} · ${d["medio"]}${d["anulado"] ? " · anulado" : ""}`;
  if (tipo === "costo")
    return `${etiquetaEnvase(String(d["codigo"] ?? ""))} · costo por unidad ${clp(Number(d["unitario"]))}`;
  if (tipo === "producto")
    return `${d["nombre"] || d["codigo"]} · ${d["stock"]} unidades${d["precio"] ? ` · precio ${clp(Number(d["precio"]))}` : ""}`;
  if (tipo === "venta") {
    const ls = (Array.isArray(d["lineas"]) ? d["lineas"] : []) as LineaVenta[];
    return `${d["cliente"]} · ${ls.map((l) => `${l.cantidad} × ${etiquetaEnvase(l.codigo)} a ${clp(l.precio)} · ${l.costo === null || l.costo === undefined ? "sin costo registrado" : `costo ${clp(l.costo)}`}`).join(", ")} · ${clp(Number(d["total"]))}${d["anulada"] ? " · anulada" : ""}`;
  }
  if (tipo === "deuda") {
    const pagos = (Array.isArray(d["abonos"]) ? d["abonos"] : []) as {
      monto: number;
      anulado?: boolean;
    }[];
    const pagado = pagos.filter((p) => !p.anulado).reduce((n, p) => n + p.monto, 0);
    return `${d["cliente"]} · total ${clp(Number(d["total"]))} · abonos ${clp(pagado)}${d["anulada"] ? " · anulada" : ""}`;
  }
  if (tipo === "cliente") return `${d["nombre"]}${d["telefono"] ? ` · ${d["telefono"]}` : ""}`;
  if (tipo === "encargo")
    return `${d["cliente"]} · ${etiquetaEnvase(String(d["codigo"] ?? ""))} · ${d["anulado"] ? "anulado" : d["entregado"] ? "entregado" : d["llego"] ? "listo para entregar" : "por llegar"}`;
  if (tipo === "precios")
    return `20 ml ${clp(Number(d["ml20"] ?? PRECIOS_ENVASE.ml20))} · 50 ml ${clp(Number(d["ml50"] ?? PRECIOS_ENVASE.ml50))} · 100 ml ${clp(Number(d["ml100"] ?? PRECIOS_ENVASE.ml100))} · Base ${clp(Number(d["base"]))} · encargo +${clp(Number(d["recargoEncargo"]))} · remate −${clp(Number(d["descuentoRemate"]))}`;
  if (tipo === "movimiento")
    return `${etiquetaEnvase(String(d["codigo"] ?? ""))} · ${Number(d["delta"]) > 0 ? "+" : ""}${d["delta"]} unidades · ${d["antes"]} → ${d["despues"]} · ${d["motivo"]}`;
  return "Registro";
}

export function mensajeError(e: unknown) {
  return e instanceof ZodError
    ? (e.issues[0]?.message ?? "Revisa los datos.")
    : e instanceof Error
      ? e.message
      : "No se pudo guardar. Revisa los datos.";
}
export function intentar(fn: () => unknown, mensaje?: string): boolean {
  try {
    fn();
    if (mensaje) toast.success(mensaje);
    return true;
  } catch (e) {
    toast.error(mensajeError(e));
    return false;
  }
}
export function descargarTexto(nombre: string, texto: string, tipo = "application/json") {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
