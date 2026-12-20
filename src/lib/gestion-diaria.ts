import { normCodigo, opcionesEnvase, porFragancia } from "./envases";
import type { State } from "./store";
import { diaGestion, validarPeriodo, type PeriodoGestion } from "./gestion";
import type { MedioPago } from "./registro";

export const MEDIOS: Record<MedioPago, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  sin_indicar: "Medio sin indicar",
};
export const CATEGORIAS_CAJA = {
  aporte: "Aporte al negocio",
  otro_ingreso: "Otro ingreso",
  proveedores: "Pago a proveedor",
  envases: "Envases y materiales",
  despacho: "Despacho",
  otros_gastos: "Otro gasto",
  retiro: "Retiro de dinero",
} as const;
export function periodoAnterior(p: PeriodoGestion): PeriodoGestion {
  validarPeriodo(p);
  const inicio = Date.parse(p.desde + "T12:00:00Z"),
    fin = Date.parse(p.hasta + "T12:00:00Z");
  const fecha = (n: number) => new Date(n).toISOString().slice(0, 10);
  return { desde: fecha(inicio - (fin - inicio + 86_400_000)), hasta: fecha(inicio - 86_400_000) };
}
export function costoConocido(n: number | null | undefined) {
  return n != null && Number.isSafeInteger(n) && n >= 0;
}
export function ventasSinCosto(s: State) {
  return (s.ventas ?? [])
    .filter((v) => !v.anulada && v.lineas.some((l) => !costoConocido(l.costo)))
    .sort((a, b) => b.creada.localeCompare(a.creada));
}
export function pendientesHoy(s: State, fecha: string) {
  const cuentas = s.deudas
    .filter((d) => !d.anulada && (diaGestion(d.creada) ?? "9999") <= fecha)
    .map((d) => {
      const pagado = d.abonos
        .filter((a) => !a.anulado && (diaGestion(a.fecha) ?? "9999") <= fecha)
        .reduce((n, a) => n + a.monto, 0);
      const saldo = Math.max(0, d.total - pagado);
      let restante = d.abonos
        .filter((a) => !a.anulado && !a.inicial && (diaGestion(a.fecha) ?? "9999") <= fecha)
        .reduce((n, a) => n + a.monto, 0);
      const cuotas = [...d.cuotas]
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((c) => {
          const abonado = Math.min(restante, c.monto);
          restante -= abonado;
          return { ...c, pendiente: c.monto - abonado };
        });
      const vencido = Math.min(
        saldo,
        cuotas
          .filter((c) => c.pendiente > 0 && c.fecha <= fecha)
          .reduce((n, c) => n + c.pendiente, 0),
      );
      return { deuda: d, saldo, vencido, fecha: cuotas.find((c) => c.pendiente > 0)?.fecha };
    })
    .filter((d) => d.saldo > 0);
  const encargos = s.encargos.filter((e) => !e.anulado && !e.entregado);
  const demanda = new Map<string, number>();
  encargos.forEach((e) =>
    demanda.set(normCodigo(e.codigo), (demanda.get(normCodigo(e.codigo)) ?? 0) + 1),
  );
  const reponer = [...porFragancia(s.productos).values()]
    .flatMap(opcionesEnvase)
    .filter(
      (p) =>
        p.stock === 0 &&
        ((demanda.get(p.codigo) ?? 0) > 0 ||
          (p.ultimaVenta &&
            p.ultimaVenta <= fecha &&
            Date.parse(fecha) - Date.parse(p.ultimaVenta) <= 30 * 86_400_000)),
    )
    .sort((a, b) => (demanda.get(b.codigo) ?? 0) - (demanda.get(a.codigo) ?? 0));
  return {
    cobros: cuentas
      .filter((d) => d.vencido > 0)
      .sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "")),
    sinFecha: cuentas.filter((d) => !d.fecha),
    entregas: encargos.filter((e) => e.llego),
    porLlegar: encargos.filter((e) => !e.llego),
    reponer,
    costos: ventasSinCosto(s),
  };
}
export type FilaCaja = {
  id: string;
  fecha: string;
  sentido: "entrada" | "salida";
  medio: MedioPago;
  monto: number;
  concepto: string;
  categoria: string;
  deudaId?: string;
  abonoId?: string;
  movimientoId?: string;
};
export function resumenCaja(s: State, p: PeriodoGestion) {
  validarPeriodo(p);
  const filas: FilaCaja[] = [];
  let sinFecha = 0;
  const incluida = (f: string) => {
    const d = diaGestion(f);
    return d !== null && d >= p.desde && d <= p.hasta;
  };
  for (const d of s.deudas) {
    if (d.anulada) continue;
    d.abonos.forEach((a, i) => {
      if (a.anulado || a.monto <= 0) return;
      if (!diaGestion(a.fecha)) {
        sinFecha++;
        return;
      }
      if (!incluida(a.fecha)) return;
      const abonoId = a.id ?? `${d.id}:abono:${i}`;
      filas.push({
        id: `cobro:${d.id}:${abonoId}`,
        deudaId: d.id,
        abonoId,
        fecha: diaGestion(a.fecha)!,
        sentido: "entrada",
        medio: a.medio === "efectivo" || a.medio === "transferencia" ? a.medio : "sin_indicar",
        monto: a.monto,
        concepto: `Cobro · ${d.cliente}`,
        categoria: "Cobro de cliente",
      });
    });
  }
  for (const m of s.caja ?? [])
    if (!m.anulado) {
      if (!diaGestion(m.fecha)) {
        sinFecha++;
        continue;
      }
      if (incluida(m.fecha))
        filas.push({
          ...m,
          id: `caja:${m.id}`,
          movimientoId: m.id,
          categoria: CATEGORIAS_CAJA[m.categoria],
        });
    }
  filas.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  const sumar = (xs: FilaCaja[], sentido: "entrada" | "salida") =>
    xs.filter((x) => x.sentido === sentido).reduce((n, x) => n + x.monto, 0);
  const porMedio = (Object.keys(MEDIOS) as MedioPago[]).map((medio) => {
    const xs = filas.filter((x) => x.medio === medio);
    const entradas = sumar(xs, "entrada"),
      salidas = sumar(xs, "salida");
    return { medio, entradas, salidas, neto: entradas - salidas };
  });
  const entradas = sumar(filas, "entrada"),
    salidas = sumar(filas, "salida");
  return {
    filas,
    porMedio,
    entradas,
    salidas,
    neto: entradas - salidas,
    sinFecha,
    sinMedio: filas.filter((f) => f.medio === "sin_indicar"),
  };
}
