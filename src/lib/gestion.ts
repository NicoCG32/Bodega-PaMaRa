import type { State } from "./store";

const zona = "America/Santiago";
const formatoDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: zona,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function diaGestion(fecha: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    const d = new Date(fecha + "T12:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === fecha ? fecha : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(fecha) || !diaGestion(fecha.slice(0, 10))) return null;
  const d = new Date(fecha);
  if (!fecha || !Number.isFinite(d.getTime())) return null;
  return formatoDia.format(d);
}
export type PeriodoGestion = { desde: string; hasta: string };
export function periodoGestion(
  tipo: "hoy" | "semana" | "mes" | "anterior",
  hoy: string,
): PeriodoGestion {
  const dia = new Date(hoy + "T12:00:00Z");
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (tipo === "semana") dia.setUTCDate(dia.getUTCDate() - ((dia.getUTCDay() + 6) % 7));
  if (tipo === "mes" || tipo === "anterior") dia.setUTCDate(1);
  if (tipo === "anterior") {
    const hasta = new Date(dia);
    hasta.setUTCDate(0);
    dia.setUTCMonth(dia.getUTCMonth() - 1);
    return { desde: iso(dia), hasta: iso(hasta) };
  }
  return { desde: iso(dia), hasta: hoy };
}
export function validarPeriodo(p: PeriodoGestion) {
  if (!diaGestion(p.desde) || !diaGestion(p.hasta) || p.desde > p.hasta)
    throw new Error("Elige fechas válidas; el inicio debe ser anterior o igual al término.");
}
export function resumenGestion(s: State, periodo: PeriodoGestion) {
  validarPeriodo(periodo);
  const enPeriodo = (f: string) => {
    const d = diaGestion(f);
    return d !== null && d >= periodo.desde && d <= periodo.hasta;
  };
  const ventas = (s.ventas ?? [])
    .filter((v) => !v.anulada && enPeriodo(v.creada))
    .sort((a, b) => b.creada.localeCompare(a.creada));
  const compras = (s.compras ?? [])
    .filter((c) => !c.anulada && enPeriodo(c.fecha))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ids = new Set(ventas.map((v) => v.id));
  const cobros: {
    id: string;
    cuentaId: string;
    ventaId?: string;
    cliente: string;
    fecha: string;
    monto: number;
  }[] = [];
  const pendientes: {
    id: string;
    ventaId?: string;
    cliente: string;
    fecha: string;
    saldo: number;
  }[] = [];
  let cuentasAnteriores = 0,
    pagosSinFecha = 0,
    cuentasPorRevisar = 0;
  for (const d of s.deudas) {
    if (d.anulada) {
      if (d.abonos.some((a) => !a.anulado && a.monto > 0)) cuentasPorRevisar++;
      continue;
    }
    const creada = diaGestion(d.creada);
    if (!d.ventaId && creada && creada <= periodo.hasta) cuentasAnteriores++;
    let abonado = 0;
    for (const [i, a] of d.abonos.entries()) {
      if (a.anulado) continue;
      const fecha = diaGestion(a.fecha);
      if (!fecha) {
        pagosSinFecha++;
        continue;
      }
      if (fecha <= periodo.hasta) abonado += a.monto;
      if (enPeriodo(fecha))
        cobros.push({
          id: a.id ?? `${d.id}:${i}`,
          cuentaId: d.id,
          ...(d.ventaId ? { ventaId: d.ventaId } : {}),
          cliente: d.cliente,
          fecha,
          monto: a.monto,
        });
    }
    const saldo = Math.max(0, d.total - abonado);
    if (!creada || abonado > d.total) cuentasPorRevisar++;
    if (creada && creada <= periodo.hasta && saldo > 0)
      pendientes.push({
        id: d.id,
        ...(d.ventaId ? { ventaId: d.ventaId } : {}),
        cliente: d.cliente,
        fecha: creada,
        saldo,
      });
  }
  const agrupados = new Map<
    string,
    {
      codigo: string;
      nombre: string;
      unidades: number;
      importe: number;
      baseConCosto: number;
      costo: number;
      unidadesSinCosto: number;
    }
  >();
  for (const v of ventas)
    for (const l of v.lineas) {
      const p = agrupados.get(l.codigo) ?? {
        codigo: l.codigo,
        nombre: l.nombre,
        unidades: 0,
        importe: 0,
        baseConCosto: 0,
        costo: 0,
        unidadesSinCosto: 0,
      };
      p.unidades += l.cantidad;
      p.importe += l.cantidad * l.precio;
      if (
        l.costo !== null &&
        l.costo !== undefined &&
        Number.isSafeInteger(l.costo) &&
        l.costo >= 0
      ) {
        p.baseConCosto += l.cantidad * l.precio;
        p.costo += l.cantidad * l.costo;
      } else p.unidadesSinCosto += l.cantidad;
      agrupados.set(l.codigo, p);
    }
  const productos = [...agrupados.values()].sort(
    (a, b) => b.unidades - a.unidades || b.importe - a.importe || a.codigo.localeCompare(b.codigo),
  );
  const suma = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
  const ventasConCosto = suma(productos, (p) => p.baseConCosto);
  const costo = suma(productos, (p) => p.costo);
  return {
    periodo,
    ventas,
    compras,
    cobros: cobros.sort((a, b) => b.fecha.localeCompare(a.fecha)),
    pendientes: pendientes.sort((a, b) => b.saldo - a.saldo),
    productos,
    vendido: suma(ventas, (v) => v.total),
    recibido: suma(cobros, (a) => a.monto),
    comprado: suma(compras, (c) => c.total),
    pendiente: suma(pendientes, (d) => d.saldo),
    pendientePeriodo: suma(
      pendientes.filter((d) => !!d.ventaId && ids.has(d.ventaId)),
      (d) => d.saldo,
    ),
    unidades: suma(productos, (p) => p.unidades),
    unidadesSinCosto: suma(productos, (p) => p.unidadesSinCosto),
    ventasConCosto,
    costo,
    margen: ventasConCosto - costo,
    cuentasAnteriores,
    pagosSinFecha,
    cuentasPorRevisar,
  };
}
export type ResumenGestion = ReturnType<typeof resumenGestion>;
function celdaCsv(valor: string | number) {
  if (typeof valor === "number") return String(valor);
  const segura = /^(\s*[=+@-]|[\t\r\n])/.test(valor) ? "'" + valor : valor;
  return '"' + segura.replaceAll('"', '""') + '"';
}
export function csvGestion(r: ResumenGestion, provisional: boolean) {
  const filas: (string | number)[][] = [
    [
      "PaMaRa AyN",
      "Resumen de gestión",
      provisional ? "Provisional" : "Confirmado",
      r.periodo.desde,
      r.periodo.hasta,
    ],
    ["Indicador", "Importe CLP"],
    ["Ventas registradas", r.vendido],
    ["Dinero recibido", r.recibido],
    ["Saldo al cierre", r.pendiente],
    ["Saldo de ventas del período", r.pendientePeriodo],
    ["Compras registradas", r.comprado],
    ["Ventas con costo conocido", r.ventasConCosto],
    ["Costo de esas ventas", r.costo],
    ["Margen estimado con costo conocido", r.margen],
    [],
    [
      "Producto",
      "Nombre guardado",
      "Unidades",
      "Vendido CLP",
      "Ventas con costo CLP",
      "Costo CLP",
      "Unidades sin costo",
    ],
    ...r.productos.map((p) => [
      p.codigo,
      p.nombre,
      p.unidades,
      p.importe,
      p.baseConCosto,
      p.costo,
      p.unidadesSinCosto,
    ]),
    [],
    [
      "Venta",
      "Fecha",
      "Cliente",
      "Producto",
      "Nombre",
      "Unidades",
      "Precio unitario CLP",
      "Costo unitario CLP",
    ],
    ...r.ventas.flatMap((v) =>
      v.lineas.map((l) => [
        v.id,
        diaGestion(v.creada)!,
        v.cliente,
        l.codigo,
        l.nombre,
        l.cantidad,
        l.precio,
        l.costo ?? "Desconocido",
      ]),
    ),
    [],
    ["Cobro", "Fecha", "Cliente", "Cuenta", "Importe CLP"],
    ...r.cobros.map((a) => [a.id, a.fecha, a.cliente, a.cuentaId, a.monto]),
    [],
    ["Cuenta pendiente al cierre", "Cliente", "Fecha", "Saldo CLP"],
    ...r.pendientes.map((d) => [d.id, d.cliente, d.fecha, d.saldo]),
    [],
    [
      "Compra",
      "Fecha",
      "Proveedor",
      "Producto",
      "Nombre",
      "Unidades",
      "Costo unitario CLP",
      "Incorporada al stock",
    ],
    ...r.compras.flatMap((c) =>
      c.lineas.map((l) => [
        c.id,
        c.fecha,
        c.proveedor,
        l.codigo,
        l.nombre,
        l.cantidad,
        l.costo,
        c.sumarStock ? "Sí" : "No",
      ]),
    ),
    [],
    [
      "Los totales usan registros vigentes y fechas de Chile. Las correcciones pueden actualizar informes de períodos anteriores.",
    ],
    [
      "El margen estimado solo incluye líneas con costo registrado y no descuenta otros gastos ni impuestos.",
    ],
  ];
  return "\uFEFF" + filas.map((f) => f.map(celdaCsv).join(";")).join("\r\n");
}
