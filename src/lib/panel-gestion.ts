import type { State } from "./store";
import { diaGestion, type ResumenGestion } from "./gestion";

const DIA = 86_400_000;
const instante = (dia: string) => Date.parse(dia + "T12:00:00Z");
const fecha = (valor: number) => new Date(valor).toISOString().slice(0, 10);
const formato = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export function etiquetaPeriodo(desde: string, hasta = desde, incluirAnio = false) {
  const texto = (dia: string) =>
    formato.format(new Date(instante(dia))) + (incluirAnio ? ` ${dia.slice(0, 4)}` : "");
  return desde === hasta ? texto(desde) : `${texto(desde)} – ${texto(hasta)}`;
}

/** At most 24 buckets, even for ranges spanning many years. */
export function evolucionGestion(r: ResumenGestion) {
  const inicio = instante(r.periodo.desde),
    final = instante(r.periodo.hasta);
  const dias = Math.round((final - inicio) / DIA) + 1;
  const paso = Math.ceil(dias / 24);
  const puntos = Array.from({ length: Math.ceil(dias / paso) }, (_, i) => {
    const desde = fecha(inicio + i * paso * DIA);
    const hasta = fecha(Math.min(final, inicio + ((i + 1) * paso - 1) * DIA));
    return {
      desde,
      hasta,
      etiqueta: etiquetaPeriodo(
        desde,
        hasta,
        r.periodo.desde.slice(0, 4) !== r.periodo.hasta.slice(0, 4),
      ),
      ventas: 0,
      cobros: 0,
    };
  });
  const sumar = (valor: string, campo: "ventas" | "cobros", importe: number) => {
    const dia = diaGestion(valor);
    if (!dia) return;
    const indice = Math.floor((instante(dia) - inicio) / DIA / paso);
    if (indice >= 0 && indice < puntos.length) puntos[indice]![campo] += importe;
  };
  r.ventas.forEach((v) => sumar(v.creada, "ventas", v.total));
  r.cobros.forEach((a) => sumar(a.fecha, "cobros", a.monto));
  return puntos;
}

/** The cohort differs from collections received during the selected period. */
export function cobroDeVentas(s: State, r: ResumenGestion) {
  const cuentas = new Map(s.deudas.map((d) => [d.id, d]));
  let cobrado = 0,
    pendiente = 0,
    sinCuenta = 0;
  for (const v of r.ventas) {
    const d = cuentas.get(v.deudaId);
    if (!d || d.anulada || d.ventaId !== v.id || d.total !== v.total) {
      sinCuenta += v.total;
      continue;
    }
    const recibido = d.abonos.reduce((n, a) => {
      const dia = diaGestion(a.fecha);
      return !a.anulado && dia !== null && dia <= r.periodo.hasta ? n + a.monto : n;
    }, 0);
    const pago = Math.min(v.total, Math.max(0, recibido));
    cobrado += pago;
    pendiente += v.total - pago;
  }
  return { cobrado, pendiente, sinCuenta, total: r.vendido };
}
export function rankingProductos(r: ResumenGestion, por: "unidades" | "importe") {
  return [...r.productos]
    .sort((a, b) => b[por] - a[por] || a.codigo.localeCompare(b.codigo))
    .slice(0, 5);
}
