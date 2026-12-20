import { etiquetaEnvase } from "./envases";
import type { State, Deuda } from "./store";
import { clp, saldo, proximaCuota } from "./store";
import { abonosVigentes } from "./registro";

export const cuentaCliente = (d: Deuda) => d.clienteId ?? `cuenta:${d.id}`;
export function clientesConCuenta(s: State) {
  const clientes = new Map<string, { id: string; nombre: string; telefono: string }>();
  for (const d of s.deudas) {
    if (d.clienteId?.startsWith("mostrador:") && !saldo(d)) continue;
    const id = cuentaCliente(d);
    const c = s.clientes?.find((c) => c.id === id);
    clientes.set(id, {
      id,
      nombre: c?.nombre ?? d.cliente,
      telefono:
        c?.telefono ??
        (d.clienteId?.startsWith("anterior-") || !d.clienteId
          ? (s.telefonos[d.cliente.toLowerCase()] ?? "")
          : ""),
    });
  }
  return [...clientes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
export function resumenCuenta(
  s: State,
  id: string,
  fecha: string,
  provisional = false,
  ultimaSync?: string | null,
) {
  const cliente = clientesConCuenta(s).find((c) => c.id === id);
  if (!cliente) throw new Error("Selecciona un cliente con movimientos.");
  const deudas = s.deudas.filter((d) => cuentaCliente(d) === id);
  const activas = deudas.filter((d) => !d.anulada);
  const compras = activas.reduce((n, d) => n + d.total, 0);
  const abonos = activas.reduce(
    (n, d) => n + abonosVigentes(d).reduce((a, b) => a + b.monto, 0),
    0,
  );
  const pendiente = activas.reduce((n, d) => n + saldo(d), 0);
  const requiereRevision = deudas.some((d) => {
    const pagado = abonosVigentes(d).reduce((n, a) => n + a.monto, 0);
    return pagado > d.total || (!!d.anulada && pagado > 0);
  });
  const fechita = (v: string) =>
    new Date(v).toLocaleString("es-CL", {
      timeZone: "America/Santiago",
      dateStyle: "medium",
      timeStyle: "short",
    });
  const bloques = deudas.map((d) => {
    const v = s.ventas?.find((v) => v.id === d.ventaId);
    const items =
      v?.lineas
        .map(
          (l) =>
            `  ${l.cantidad} × ${etiquetaEnvase(l.codigo)} ${l.nombre}: ${clp(l.cantidad * l.precio)}`,
        )
        .join("\n") ?? `  ${d.codigo || "Compra anterior"}`;
    const pagos = abonosVigentes(d)
      .map((a) => `  Abono ${a.fecha}: ${clp(a.monto)}`)
      .join("\n");
    const proxima = proximaCuota(d);
    return [
      `Cuenta ${d.id.slice(-6)} · ${d.creada.slice(0, 10)}${d.anulada ? " · ANULADA" : ""}`,
      items,
      `  Total acordado: ${clp(d.total)}`,
      pagos,
      d.anulada
        ? "  Esta cuenta no se incluye en el saldo."
        : `  Saldo de esta compra: ${clp(saldo(d))}`,
      !d.anulada && proxima && saldo(d) > 0
        ? `  Próximo compromiso: ${proxima.fecha} · ${clp(Math.min(proxima.monto, saldo(d)))}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  const texto = [
    "PaMaRa AyN · Resumen de cuenta",
    cliente.nombre,
    `Generado: ${fechita(fecha)}`,
    provisional ? "PROVISIONAL · Hay cambios pendientes de sincronizar." : "",
    requiereRevision ? "POR REVISAR · Hay importes anteriores que no coinciden con los pagos." : "",
    ultimaSync ? `Última sincronización: ${fechita(ultimaSync)}` : "",
    "",
    ...bloques.flatMap((b) => [b, ""]),
    `Compras vigentes: ${clp(compras)}`,
    `Abonos vigentes: ${clp(abonos)}`,
    `Saldo pendiente: ${clp(pendiente)}`,
    "",
    "Gracias por tu confianza. Si algo no coincide, conversemos para revisarlo.",
  ]
    .filter((v) => v !== null)
    .join("\n");
  return { cliente, compras, abonos, pendiente, texto, requiereRevision };
}
export function htmlResumen(texto: string) {
  const seguro = texto.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Resumen de cuenta · PaMaRa</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.7 system-ui,sans-serif;color:#2d2429;max-width:720px;margin:40px auto;padding:20px}h1{font:36px Georgia,serif;color:#6b3f53}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;border-top:2px solid #8a6678;padding-top:20px}@page{size:A4;margin:18mm}@media print{body{margin:0;padding:0;font-size:11pt}}</style></head><body><h1>PaMaRa AyN</h1><pre>${seguro}</pre></body></html>`;
}
