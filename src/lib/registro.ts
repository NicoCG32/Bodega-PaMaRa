import { codigoPerfume, etiquetaEnvase, fragancia } from "./envases";
import { z } from "zod";
import { PERFUMES } from "./perfumes";
import type { State, Producto, Deuda, Encargo, Precios } from "./store";

export type Cliente = { id: string; nombre: string; telefono?: string | undefined };
export type MedioPago = "efectivo" | "transferencia" | "sin_indicar";
export type MovimientoCaja = {
  id: string;
  sentido: "entrada" | "salida";
  categoria:
    "aporte" | "otro_ingreso" | "proveedores" | "envases" | "despacho" | "otros_gastos" | "retiro";
  medio: "efectivo" | "transferencia";
  monto: number;
  fecha: string;
  concepto: string;
  registrada: string;
  anulado?: boolean;
};
export type LineaVenta = {
  codigo: string;
  nombre: string;
  cantidad: number;
  precio: number;
  costo?: number | null | undefined;
};
export type CostoProducto = { codigo: string; unitario: number; fecha: string; compraId?: string };
export type LineaCompra = { codigo: string; nombre: string; cantidad: number; costo: number };
export type Compra = {
  id: string;
  lineas: LineaCompra[];
  total: number;
  fecha: string;
  registrada: string;
  proveedor: string;
  nota: string;
  sumarStock: boolean;
  referenciaCostos: boolean;
  anulada?: boolean;
};
export type Venta = {
  id: string;
  clienteId: string;
  cliente: string;
  lineas: LineaVenta[];
  total: number;
  deudaId: string;
  creada: string;
  anulada?: boolean;
  encargoId?: string;
};
export type MovimientoStock = {
  id: string;
  codigo: string;
  delta: number;
  antes: number;
  despues: number;
  motivo: string;
  fecha: string;
  ventaId?: string;
};
export type Registro = { clave: string; revision: number; datos: unknown; eliminado: boolean };
export type VersionRegistro = Registro & {
  autor?: string | null | undefined;
  fecha: string;
  actor: string | null;
  motivo: string;
  operacion: string;
};
export type Cambio = Registro & { anterior: number };
export type Operacion = {
  id: string;
  fecha: string;
  comando: Comando;
  versiones: Record<string, number>;
};

const nombre = z.string().trim().min(1).max(160);
const id = z.string().min(1).max(180);
const dinero = z.number().int().min(0).max(1_000_000_000);
const motivo = z.string().trim().min(3, "Escribe el motivo de la corrección.").max(500);
const codigo = z
  .string()
  .min(1)
  .max(80)
  .transform((c) => codigoPerfume(c) ?? c);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const medioPago = z.enum(["efectivo", "transferencia", "sin_indicar"]);
const datosCaja = z.object({
  sentido: z.enum(["entrada", "salida"]),
  categoria: z.enum([
    "aporte",
    "otro_ingreso",
    "proveedores",
    "envases",
    "despacho",
    "otros_gastos",
    "retiro",
  ]),
  medio: z.enum(["efectivo", "transferencia"]),
  monto: dinero.refine((n) => n > 0, "El importe debe ser mayor que cero."),
  fecha,
  concepto: z.string().trim().min(3).max(200),
});
const cliente = z.object({ id, nombre, telefono: z.string().max(40).optional() });
const linea = z.object({
  codigo,
  nombre: z.string().max(200),
  cantidad: z.number().int().min(1).max(10000),
  precio: dinero,
  costo: dinero.nullable().optional(),
});
const lineas = z
  .array(linea)
  .min(1)
  .max(30)
  .refine(
    (xs) => new Set(xs.map((x) => x.codigo)).size === xs.length,
    "Agrupa las unidades del mismo producto.",
  );
const cuota = z.object({ id, monto: dinero.refine((n) => n > 0), fecha, pagada: z.boolean() });
const porEnvase = dinero.positive().optional();
const preciosSchema = z.object({
  ml20: porEnvase,
  ml50: porEnvase,
  ml100: porEnvase,
  base: dinero,
  recargoEncargo: dinero,
  descuentoRemate: dinero,
});
const lineasCompra = z
  .array(
    z.object({
      codigo,
      nombre: z.string().max(200),
      cantidad: z.number().int().min(1).max(10000),
      costo: dinero,
    }),
  )
  .min(1)
  .max(30)
  .refine(
    (xs) => new Set(xs.map((x) => x.codigo)).size === xs.length,
    "Agrupa las unidades del mismo producto.",
  );
const costoSchema = z.object({ codigo, unitario: dinero });
const producto = z.object({
  codigo,
  nombre: z.string().max(200),
  stock: z.number().int().min(0).max(1_000_000),
  tipo: z.enum(["perfume", "otro"]).optional(),
  inspiracion: z.string().max(200).optional(),
  version: z.string().max(200).optional(),
  categoria: z.string().max(100).optional(),
  precio: dinero.optional(),
  foto: z.string().max(1000).optional(),
  descripcion: z.string().max(5000).optional(),
  notas: z.string().max(5000).optional(),
  fechaIngreso: z.string().optional(),
  ultimaVenta: z.string().optional(),
  enBoutique: z.boolean().optional(),
});
const encargo = z.object({
  id,
  cliente: nombre,
  codigo: z
    .string()
    .max(80)
    .transform((c) => codigoPerfume(c) ?? c),
  nota: z.string().max(2000),
  entregado: z.boolean(),
  llego: z.boolean().optional(),
  creada: fecha,
  precio: dinero.optional(),
  anulado: z.boolean().optional(),
  ventaId: id.optional(),
});
export const comandoSchema = z.discriminatedUnion("tipo", [
  datosCaja.extend({ tipo: z.literal("caja") }),
  datosCaja.extend({ tipo: z.literal("corregirCaja"), movimientoId: id, motivo }),
  z.object({ tipo: z.literal("anularCaja"), movimientoId: id, motivo }),
  z.object({
    tipo: z.literal("clasificarCobro"),
    deudaId: id,
    abonoId: id,
    medio: medioPago,
    motivo,
  }),
  z.object({
    tipo: z.literal("compra"),
    lineas: lineasCompra,
    fecha,
    proveedor: z.string().trim().max(160),
    nota: z.string().trim().max(500),
    sumarStock: z.boolean(),
    referenciaCostos: z.boolean(),
  }),
  z.object({
    tipo: z.literal("corregirCompra"),
    compraId: id,
    lineas: lineasCompra,
    fecha,
    proveedor: z.string().trim().max(160),
    nota: z.string().trim().max(500),
    motivo,
  }),
  z.object({ tipo: z.literal("anularCompra"), compraId: id, motivo }),
  z.object({ tipo: z.literal("costo"), costo: costoSchema, motivo }),
  z.object({
    tipo: z.literal("venta"),
    cliente,
    lineas,
    abonoInicial: dinero,
    medio: medioPago.optional(),
    cuotas: z.array(cuota).max(100),
    encargoId: id.optional(),
  }),
  z.object({
    tipo: z.literal("abono"),
    deudaId: id,
    monto: dinero.refine((n) => n > 0, "El abono debe ser mayor que cero."),
    fecha: fecha.optional(),
    medio: medioPago.optional(),
  }),
  z.object({
    tipo: z.literal("corregirAbono"),
    deudaId: id,
    abonoId: id,
    monto: dinero,
    medio: medioPago.optional(),
    motivo,
  }),
  z.object({
    tipo: z.literal("corregirVenta"),
    ventaId: id,
    lineas,
    cuotas: z.array(cuota).max(100).optional(),
    motivo,
  }),
  z.object({ tipo: z.literal("corregirCuenta"), deudaId: id, total: dinero, motivo }),
  z.object({
    tipo: z.literal("ingreso"),
    productos: z
      .array(z.object({ producto, cantidad: z.number().int().positive().max(10000) }))
      .min(1)
      .max(100),
  }),
  z.object({ tipo: z.literal("anularVenta"), ventaId: id, motivo }),
  z.object({ tipo: z.literal("anularDeuda"), deudaId: id, motivo }),
  z.object({ tipo: z.literal("cliente"), cliente }),
  z.object({
    tipo: z.literal("stock"),
    codigo,
    delta: z
      .number()
      .int()
      .min(-1_000_000)
      .max(1_000_000)
      .refine((n) => n !== 0),
    motivo,
  }),
  z.object({
    tipo: z.literal("asignarEnvase"),
    origen: codigo,
    destino: codigo,
    cantidad: z.number().int().positive().max(1_000_000),
  }),
  z.object({ tipo: z.literal("producto"), producto, motivo: motivo.optional() }),
  z.object({ tipo: z.literal("borrarProducto"), codigo, motivo }),
  z.object({ tipo: z.literal("precios"), precios: preciosSchema }),
  z.object({ tipo: z.literal("encargo"), encargo }),
  z.object({ tipo: z.literal("borrarEncargo"), encargoId: id, motivo }),
  z.object({ tipo: z.literal("telefono"), cliente: nombre, telefono: z.string().max(40) }),
  z.object({
    tipo: z.literal("importar"),
    registros: z
      .array(z.object({ clave: z.string().max(240), datos: z.unknown() }))
      .min(1)
      .max(200),
  }),
  z.object({
    tipo: z.literal("restaurar"),
    clave: z.string().max(240),
    revision: z.number().int().positive(),
    datos: z.unknown(),
  }),
]);
export type Comando = z.infer<typeof comandoSchema>;
export const operacionSchema = z.object({
  id: z.string().uuid(),
  fecha: z.string().datetime(),
  comando: comandoSchema,
  versiones: z.record(z.number().int().nonnegative()).refine((v) => Object.keys(v).length <= 250),
});

export const ambitoRegistro = (clave: string, usuario: string) =>
  /^(producto:|precios:)/.test(clave) ? "tienda" : usuario;
export const claveDeuda = (id: string) => `deuda:${id}`;
export function abonosVigentes(d: Deuda) {
  return d.abonos.filter((a) => !a.anulado);
}
export function pagado(d: Deuda) {
  return abonosVigentes(d).reduce((n, a) => n + a.monto, 0);
}
export function recalcularCuotas(d: Deuda): Deuda {
  let restante = abonosVigentes(d)
    .filter((a) => !a.inicial)
    .reduce((n, a) => n + a.monto, 0);
  return {
    ...d,
    cuotas: [...d.cuotas]
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((c) => {
        const abonado = Math.min(restante, c.monto);
        const pagada = abonado >= c.monto;
        restante = Math.max(0, restante - c.monto);
        return { ...c, pagada, abonado };
      }),
  };
}
export function normalizarDeuda(d: Deuda): Deuda {
  return recalcularCuotas({
    ...d,
    abonos: d.abonos.map((a, i) => ({ ...a, id: a.id ?? `${d.id}:abono:${i}` })),
  });
}
export function estadoDesdeRegistros(registros: Registro[]): State {
  const s: State = {
    productos: [],
    deudas: [],
    encargos: [],
    telefonos: {},
    actualizado: "",
    clientes: [],
    ventas: [],
    movimientos: [],
    compras: [],
    costos: [],
    caja: [],
    productosEliminados: [],
  };
  for (const r of registros) {
    const tipo = r.clave.split(":")[0];
    if (r.eliminado) {
      if (tipo === "producto") s.productosEliminados!.push(r.clave.slice(9));
      continue;
    }
    if (tipo === "producto") s.productos.push(r.datos as Producto);
    if (tipo === "deuda") s.deudas.push(normalizarDeuda(r.datos as Deuda));
    if (tipo === "encargo") s.encargos.push(r.datos as Encargo);
    if (tipo === "precios") s.precios = r.datos as Precios;
    if (tipo === "cliente") s.clientes!.push(r.datos as Cliente);
    if (tipo === "venta") s.ventas!.push(r.datos as Venta);
    if (tipo === "movimiento") s.movimientos!.push(r.datos as MovimientoStock);
    if (tipo === "compra") s.compras!.push(r.datos as Compra);
    if (tipo === "costo") s.costos!.push(r.datos as CostoProducto);
    if (tipo === "caja") s.caja!.push(r.datos as MovimientoCaja);
    if (tipo === "telefono") s.telefonos[r.clave.slice(9)] = String(r.datos);
  }
  return s;
}

/** Pure business rules, shared by the offline preview and the authenticated server. */
export function aplicarComando(
  registros: Registro[],
  raw: Comando,
  operacion: { id: string; fecha: string },
): Cambio[] {
  const c = comandoSchema.parse(raw);
  const mapa = new Map(registros.map((r) => [r.clave, r]));
  const cambios = new Map<string, Cambio>();
  const dia = new Date(operacion.fecha).toLocaleDateString("en-CA", {
    timeZone: "America/Santiago",
  });
  const leer = <T>(clave: string): T | undefined => {
    const r = cambios.get(clave) ?? mapa.get(clave);
    return r && !r.eliminado ? (structuredClone(r.datos) as T) : undefined;
  };
  const poner = (clave: string, datos: unknown, eliminado = false) => {
    const anterior = mapa.get(clave)?.revision ?? 0;
    cambios.set(clave, {
      clave,
      datos: JSON.parse(JSON.stringify(datos)),
      eliminado,
      revision: anterior + 1,
      anterior,
    });
  };
  const deuda = (id: string) => {
    const d = leer<Deuda>(claveDeuda(id));
    if (!d) throw new Error("No se encontró esa cuenta.");
    return normalizarDeuda(d);
  };
  let movimiento = 0;
  const mover = (cod: string, delta: number, razon: string, ventaId?: string) => {
    if (!delta) return;
    const claveBase = fragancia(cod);
    const referencia = PERFUMES.find(([codigo]) => codigo === claveBase);
    const base = claveBase !== cod ? leer<Producto>("producto:" + claveBase) : undefined;
    const p = leer<Producto>(`producto:${cod}`) ?? {
      codigo: cod,
      nombre:
        base?.nombre || (referencia ? `${referencia[1]} · ${referencia[2]}` : etiquetaEnvase(cod)),
      ...(base
        ? {
            enBoutique: base.enBoutique,
            foto: base.foto,
            descripcion: base.descripcion,
            notas: base.notas,
            version: base.version,
          }
        : {}),
      ...(referencia || base
        ? { inspiracion: base?.inspiracion ?? referencia?.[1], tipo: "perfume" }
        : {}),
      stock: 0,
    };
    const despues = p.stock + delta;
    if (!Number.isSafeInteger(despues) || despues < 0 || despues > 1_000_000)
      throw new Error(
        `No hay existencias suficientes de ${etiquetaEnvase(cod)}. Registra su llegada o crea un encargo.`,
      );
    const m: MovimientoStock = {
      id: `${operacion.id}:${movimiento++}`,
      codigo: cod,
      delta,
      antes: p.stock,
      despues,
      motivo: razon,
      fecha: operacion.fecha,
      ...(ventaId ? { ventaId } : {}),
    };
    poner(`producto:${cod}`, {
      ...p,
      stock: despues,
      ...(delta > 0 ? { fechaIngreso: dia } : ventaId ? { ultimaVenta: dia } : {}),
    });
    poner(`movimiento:${m.id}`, m);
  };
  const totalLineas = (ls: LineaVenta[]) => {
    const n = ls.reduce((a, x) => a + x.cantidad * x.precio, 0);
    if (!Number.isSafeInteger(n) || n <= 0 || n > 1_000_000_000)
      throw new Error("Revisa el total de la venta.");
    return n;
  };
  const cambiarVenta = (
    v: Venta,
    nuevas: LineaVenta[],
    anulada: boolean,
    razon: string,
    conservarCostos = true,
  ) => {
    const ls = nuevas.map((l) => {
      const anterior = v.lineas.find((a) => a.codigo === l.codigo);
      return conservarCostos && l.costo === undefined && anterior?.costo !== undefined
        ? { ...l, costo: anterior.costo }
        : l;
    });
    const d = deuda(v.deudaId);
    const total = totalLineas(ls);
    if (anulada && pagado(d) > 0)
      throw new Error("Primero revierte los abonos recibidos y registra su motivo.");
    if (!anulada && total < pagado(d))
      throw new Error(
        "El nuevo total no puede ser menor que los pagos vigentes. Corrige primero los abonos.",
      );
    const codigos = new Set([...v.lineas, ...ls].map((x) => x.codigo));
    for (const cod of codigos) {
      const antes = v.anulada ? 0 : (v.lineas.find((x) => x.codigo === cod)?.cantidad ?? 0);
      const ahora = anulada ? 0 : (ls.find((x) => x.codigo === cod)?.cantidad ?? 0);
      mover(cod, antes - ahora, razon, v.id);
    }
    poner(`venta:${v.id}`, { ...v, lineas: ls, total, anulada });
    poner(
      claveDeuda(d.id),
      recalcularCuotas({
        ...d,
        codigo: ls.map((x) => `${etiquetaEnvase(x.codigo)} ×${x.cantidad}`).join(", "),
        total,
        anulada,
      }),
    );
    if (v.encargoId) {
      const e = leer<Encargo>(`encargo:${v.encargoId}`);
      if (!e || (e.ventaId && e.ventaId !== v.id))
        throw new Error("El encargo está vinculado a otra venta.");
      const { ventaId: _anterior, ...resto } = e;
      poner(`encargo:${e.id}`, {
        ...resto,
        entregado: !anulada,
        llego: true,
        ...(!anulada ? { ventaId: v.id } : {}),
      });
    }
  };

  const totalCompra = (ls: LineaCompra[]) => {
    const total = ls.reduce((n, l) => n + l.cantidad * l.costo, 0);
    if (!Number.isSafeInteger(total) || total > 1_000_000_000)
      throw new Error("Revisa el total de la compra.");
    return total;
  };
  const validarFechaCompra = (f: string) => {
    if (
      f > dia ||
      !Number.isFinite(Date.parse(f + "T12:00:00Z")) ||
      new Date(f + "T12:00:00Z").toISOString().slice(0, 10) !== f
    )
      throw new Error("Revisa la fecha de la compra; no puede ser futura.");
  };
  const actualizarReferencia = (compra: Compra, l: LineaCompra, inicial = false) => {
    const registro = cambios.get(`costo:${l.codigo}`) ?? mapa.get(`costo:${l.codigo}`);
    const referencia = registro?.datos as CostoProducto | undefined;
    if (compra.referenciaCostos && (inicial || !registro || referencia?.compraId === compra.id))
      poner(`costo:${l.codigo}`, {
        codigo: l.codigo,
        unitario: l.costo,
        fecha: operacion.fecha,
        compraId: compra.id,
      } satisfies CostoProducto);
  };
  const validarCaja = (raw: unknown) => {
    const datos = datosCaja.parse(raw);
    validarFechaCompra(datos.fecha);
    const entrada = datos.categoria === "aporte" || datos.categoria === "otro_ingreso";
    if (entrada !== (datos.sentido === "entrada"))
      throw new Error("La categoría no corresponde a la entrada o salida.");
    return datos;
  };
  const cambiarCompra = (
    anterior: Compra,
    ls: LineaCompra[],
    f: string,
    proveedor: string,
    nota: string,
    anulada: boolean,
    razon: string,
  ) => {
    validarFechaCompra(f);
    const total = totalCompra(ls);
    const siguiente = { ...anterior, lineas: ls, total, fecha: f, proveedor, nota, anulada };
    for (const cod of new Set([...anterior.lineas, ...ls].map((l) => l.codigo))) {
      const antes = anterior.anulada
        ? 0
        : (anterior.lineas.find((l) => l.codigo === cod)?.cantidad ?? 0);
      const actual = anulada ? undefined : ls.find((l) => l.codigo === cod);
      if (anterior.sumarStock) mover(cod, (actual?.cantidad ?? 0) - antes, razon);
      const referencia = leer<CostoProducto>(`costo:${cod}`);
      if (!actual && referencia?.compraId === anterior.id) poner(`costo:${cod}`, referencia, true);
      if (actual) actualizarReferencia(siguiente, actual);
    }
    poner(`compra:${anterior.id}`, siguiente);
  };
  switch (c.tipo) {
    case "caja": {
      const datos = validarCaja(c);
      poner(`caja:${operacion.id}`, {
        ...datos,
        id: operacion.id,
        registrada: operacion.fecha,
      } satisfies MovimientoCaja);
      break;
    }
    case "corregirCaja":
    case "anularCaja": {
      const actual = leer<MovimientoCaja>(`caja:${c.movimientoId}`);
      if (!actual || actual.anulado) throw new Error("El movimiento ya no está activo.");
      poner(
        `caja:${actual.id}`,
        c.tipo === "anularCaja" ? { ...actual, anulado: true } : { ...actual, ...validarCaja(c) },
      );
      break;
    }
    case "clasificarCobro": {
      const d = deuda(c.deudaId);
      const a = d.abonos.find((a) => a.id === c.abonoId && !a.anulado);
      if (!a || d.anulada) throw new Error("El cobro ya no está activo.");
      poner(claveDeuda(d.id), {
        ...d,
        abonos: d.abonos.map((a) => (a.id === c.abonoId ? { ...a, medio: c.medio } : a)),
      });
      break;
    }
    case "compra": {
      validarFechaCompra(c.fecha);
      const compra: Compra = {
        id: operacion.id,
        lineas: c.lineas,
        total: totalCompra(c.lineas),
        registrada: operacion.fecha,
        fecha: c.fecha,
        proveedor: c.proveedor,
        nota: c.nota,
        sumarStock: c.sumarStock,
        referenciaCostos: c.referenciaCostos,
      };
      for (const l of c.lineas) {
        if (c.sumarStock) mover(l.codigo, l.cantidad, "Compra de mercadería");
        actualizarReferencia(compra, l, true);
      }
      poner(`compra:${compra.id}`, compra);
      break;
    }
    case "corregirCompra": {
      const actual = leer<Compra>(`compra:${c.compraId}`);
      if (!actual || actual.anulada) throw new Error("La compra no está activa.");
      cambiarCompra(actual, c.lineas, c.fecha, c.proveedor, c.nota, false, c.motivo);
      break;
    }
    case "anularCompra": {
      const actual = leer<Compra>(`compra:${c.compraId}`);
      if (!actual || actual.anulada) throw new Error("La compra ya está anulada.");
      cambiarCompra(
        actual,
        actual.lineas,
        actual.fecha,
        actual.proveedor,
        actual.nota,
        true,
        c.motivo,
      );
      break;
    }
    case "costo":
      poner(`costo:${c.costo.codigo}`, {
        ...c.costo,
        fecha: operacion.fecha,
      } satisfies CostoProducto);
      break;
    case "venta": {
      const total = totalLineas(c.lineas);
      if (c.abonoInicial > total) throw new Error("El pago no puede superar el total.");
      if (c.cuotas.reduce((n, x) => n + x.monto, 0) > total - c.abonoInicial)
        throw new Error("Las cuotas superan el saldo pendiente.");
      const id = operacion.id;
      const cli = leer<Cliente>(`cliente:${c.cliente.id}`) ?? c.cliente;
      const d: Deuda = {
        id,
        clienteId: cli.id,
        ventaId: id,
        cliente: cli.nombre,
        codigo: c.lineas.map((x) => `${etiquetaEnvase(x.codigo)} ×${x.cantidad}`).join(", "),
        total,
        abonos: c.abonoInicial
          ? [
              {
                id: `${id}:inicial`,
                monto: c.abonoInicial,
                fecha: dia,
                registrado: operacion.fecha,
                inicial: true,
                ...(c.medio ? { medio: c.medio } : {}),
              },
            ]
          : [],
        cuotas: c.cuotas,
        creada: dia,
      };
      for (const l of c.lineas) {
        if (
          l.codigo.startsWith("O-") &&
          codigoPerfume(leer<Producto>("producto:" + l.codigo)?.nombre ?? "")
        )
          throw new Error("Pasa este producto de ropa a perfumes antes de venderlo.");
        mover(l.codigo, -l.cantidad, "Venta", id);
      }
      const mostrador = cli.id.startsWith("mostrador:");
      if (
        mostrador &&
        (c.abonoInicial !== total || cli.nombre !== "Venta de mostrador" || cli.telefono)
      )
        throw new Error("Para dejar saldo pendiente, indica el cliente.");
      if (!mostrador && !leer(`cliente:${cli.id}`)) poner(`cliente:${cli.id}`, cli);
      poner(`venta:${id}`, {
        id,
        clienteId: cli.id,
        cliente: cli.nombre,
        lineas: c.lineas,
        total,
        deudaId: id,
        creada: operacion.fecha,
        ...(c.encargoId ? { encargoId: c.encargoId } : {}),
      } satisfies Venta);
      poner(claveDeuda(id), recalcularCuotas(d));
      if (c.encargoId) {
        const e = leer<Encargo>(`encargo:${c.encargoId}`);
        if (!e || e.entregado || e.anulado) throw new Error("Este encargo ya no está pendiente.");
        poner(`encargo:${e.id}`, { ...e, entregado: true, llego: true, ventaId: id });
      }
      break;
    }
    case "abono": {
      const d = deuda(c.deudaId);
      if (d.anulada || c.monto > d.total - pagado(d))
        throw new Error("El abono supera el saldo pendiente o la cuenta está anulada.");
      poner(
        claveDeuda(d.id),
        recalcularCuotas({
          ...d,
          abonos: [
            ...d.abonos,
            {
              id: operacion.id,
              monto: c.monto,
              fecha: c.fecha ?? dia,
              registrado: operacion.fecha,
              ...(c.medio ? { medio: c.medio } : {}),
            },
          ],
        }),
      );
      break;
    }
    case "corregirAbono": {
      const d = deuda(c.deudaId);
      const a = d.abonos.find((x) => x.id === c.abonoId && !x.anulado);
      if (!a || d.anulada) throw new Error("Este abono ya fue corregido o la cuenta está anulada.");
      if (pagado(d) - a.monto + c.monto > d.total)
        throw new Error("La corrección supera el total de la cuenta.");
      const abonos = d.abonos.map((x) =>
        x.id === a.id ? { ...x, anulado: true, motivo: c.motivo } : x,
      );
      if (c.monto)
        abonos.push({
          id: operacion.id,
          monto: c.monto,
          fecha: a.fecha,
          registrado: operacion.fecha,
          corrigeA: a.id!,
          motivo: c.motivo,
          medio: c.medio ?? a.medio ?? "sin_indicar",
          ...(a.inicial ? { inicial: true } : {}),
        });
      poner(claveDeuda(d.id), recalcularCuotas({ ...d, abonos }));
      break;
    }
    case "corregirVenta": {
      const v = leer<Venta>(`venta:${c.ventaId}`);
      if (!v || v.anulada) throw new Error("La venta no está activa.");
      cambiarVenta(v, c.lineas, false, c.motivo);
      if (c.cuotas) {
        const d = leer<Deuda>(claveDeuda(v.deudaId))!;
        const inicial = abonosVigentes(d)
          .filter((a) => a.inicial)
          .reduce((n, a) => n + a.monto, 0);
        if (c.cuotas.reduce((n, x) => n + x.monto, 0) > d.total - inicial)
          throw new Error("Las cuotas superan el importe de la cuenta después del pago inicial.");
        poner(claveDeuda(d.id), recalcularCuotas({ ...d, cuotas: c.cuotas }));
      }
      break;
    }
    case "corregirCuenta": {
      const d = deuda(c.deudaId);
      if (d.ventaId)
        throw new Error("Corrige la venta vinculada para mantener sus datos relacionados.");
      if (c.total < pagado(d))
        throw new Error("El total no puede ser menor que los abonos vigentes.");
      poner(claveDeuda(d.id), recalcularCuotas({ ...d, total: c.total }));
      break;
    }
    case "ingreso": {
      for (const { producto: p, cantidad } of c.productos) {
        if (
          (p.tipo === "otro" || p.codigo.startsWith("O-")) &&
          (codigoPerfume(p.codigo) || codigoPerfume(p.nombre))
        )
          throw new Error("Este código corresponde a un perfume. Revisa la llegada.");
        if (!leer<Producto>(`producto:${p.codigo}`))
          poner(`producto:${p.codigo}`, { ...p, stock: 0 });
        mover(p.codigo, cantidad, "Llegada de mercadería");
      }
      break;
    }
    case "anularVenta": {
      const v = leer<Venta>(`venta:${c.ventaId}`);
      if (!v || v.anulada) throw new Error("La venta ya está anulada.");
      cambiarVenta(v, v.lineas, true, c.motivo);
      break;
    }
    case "anularDeuda": {
      const d = deuda(c.deudaId);
      if (d.ventaId) {
        const v = leer<Venta>(`venta:${d.ventaId}`);
        if (!v) throw new Error("No se encontró la venta vinculada.");
        cambiarVenta(v, v.lineas, true, c.motivo);
      } else {
        if (pagado(d)) throw new Error("Primero revierte los abonos recibidos.");
        poner(claveDeuda(d.id), { ...d, anulada: true });
      }
      break;
    }
    case "cliente":
      poner(`cliente:${c.cliente.id}`, c.cliente);
      break;
    case "asignarEnvase": {
      const origen = leer<Producto>("producto:" + c.origen);
      const perfume = origen && codigoPerfume(origen.nombre);
      if (!perfume || !c.origen.startsWith("O-") || perfume !== c.destino)
        throw new Error("Revisa el código y el tamaño del perfume.");
      mover(c.origen, -c.cantidad, "Clasificación de envase");
      mover(c.destino, c.cantidad, "Clasificación de envase");
      break;
    }
    case "stock":
      mover(c.codigo, c.delta, c.motivo);
      break;
    case "producto": {
      const anterior = leer<Producto>(`producto:${c.producto.codigo}`);
      const delta = c.producto.stock - (anterior?.stock ?? 0);
      if (anterior && delta && !c.motivo)
        throw new Error("Escribe el motivo del ajuste de existencias.");
      mover(c.producto.codigo, delta, c.motivo ?? "Inventario inicial de producto");
      poner(`producto:${c.producto.codigo}`, { ...anterior, ...c.producto });
      break;
    }
    case "borrarProducto": {
      const p = leer<Producto>(`producto:${c.codigo}`);
      if (!p) throw new Error("El producto ya no existe.");
      if (p.stock) throw new Error("Ajusta las existencias a cero antes de retirar el producto.");
      poner(`producto:${c.codigo}`, p, true);
      break;
    }
    case "precios":
      poner("precios:tienda", c.precios);
      break;
    case "encargo": {
      const anterior = leer<Encargo>(`encargo:${c.encargo.id}`);
      if (
        anterior?.ventaId &&
        (anterior.entregado !== c.encargo.entregado || anterior.llego !== c.encargo.llego)
      )
        throw new Error("Corrige la venta vinculada para cambiar esta entrega.");
      poner(`encargo:${c.encargo.id}`, { ...anterior, ...c.encargo });
      break;
    }
    case "borrarEncargo": {
      const e = leer<Encargo>(`encargo:${c.encargoId}`);
      if (!e) throw new Error("El encargo ya no existe.");
      if (e.ventaId) throw new Error("Anula primero la venta vinculada.");
      poner(`encargo:${e.id}`, { ...e, anulado: true });
      break;
    }
    case "telefono":
      poner(`telefono:${c.cliente.toLowerCase()}`, c.telefono);
      break;
    case "importar": {
      for (const r of c.registros) {
        if (mapa.has(r.clave))
          throw new Error("El registro ya existe. Revisa sus versiones antes de sustituirlo.");
        if (r.clave.startsWith("deuda:")) {
          const d = r.datos as Deuda;
          if (
            !d ||
            r.clave !== claveDeuda(d.id) ||
            !d.cliente ||
            !Array.isArray(d.abonos) ||
            !Array.isArray(d.cuotas) ||
            !Number.isFinite(d.total) ||
            d.total < 0 ||
            d.abonos.some((a) => !Number.isFinite(a.monto) || a.monto < 0)
          )
            throw new Error("Cuenta anterior inválida.");
          poner(r.clave, normalizarDeuda(d));
        } else if (r.clave.startsWith("encargo:")) poner(r.clave, encargo.parse(r.datos));
        else if (r.clave.startsWith("telefono:") && typeof r.datos === "string")
          poner(r.clave, r.datos.slice(0, 40));
        else throw new Error("Solo se importan cuentas, encargos y teléfonos ausentes.");
      }
      break;
    }
    case "restaurar": {
      if (c.clave.startsWith("caja:")) {
        const anterior = c.datos as MovimientoCaja;
        const actual = leer<MovimientoCaja>(c.clave);
        if (!actual || c.clave !== `caja:${anterior.id}`)
          throw new Error("La versión no corresponde al movimiento.");
        poner(c.clave, { ...actual, ...validarCaja(anterior), anulado: !!anterior.anulado });
      } else if (c.clave.startsWith("compra:")) {
        const anterior = c.datos as Compra;
        const actual = leer<Compra>(c.clave);
        if (
          !actual ||
          c.clave !== `compra:${anterior.id}` ||
          actual.sumarStock !== anterior.sumarStock
        )
          throw new Error("La versión no corresponde a la compra.");
        cambiarCompra(
          actual,
          lineasCompra.parse(anterior.lineas),
          anterior.fecha,
          anterior.proveedor,
          anterior.nota,
          !!anterior.anulada,
          "Recuperación de versión de compra",
        );
      } else if (c.clave.startsWith("costo:")) {
        const anterior = costoSchema.parse(c.datos);
        if (c.clave !== `costo:${anterior.codigo}`)
          throw new Error("La versión no corresponde al costo.");
        poner(c.clave, { ...anterior, fecha: operacion.fecha });
      } else if (c.clave.startsWith("producto:")) {
        const p = producto.parse(c.datos);
        if (c.clave !== `producto:${p.codigo}`)
          throw new Error("La versión no corresponde al producto.");
        const actual = leer<Producto>(c.clave);
        mover(p.codigo, p.stock - (actual?.stock ?? 0), "Recuperación de versión");
        poner(c.clave, p);
      } else if (c.clave.startsWith("venta:")) {
        const anterior = c.datos as Venta;
        const v = leer<Venta>(c.clave);
        if (!v || v.id !== anterior.id) throw new Error("No se encontró la venta actual.");
        cambiarVenta(
          v,
          lineas.parse(anterior.lineas),
          !!anterior.anulada,
          "Recuperación de versión de venta",
          false,
        );
      } else if (c.clave.startsWith("deuda:")) {
        const anterior = c.datos as Deuda;
        const actual = deuda(c.clave.slice(6));
        if (actual.ventaId)
          throw new Error(
            "Recupera la venta vinculada para mantener sus existencias y su cuenta juntas.",
          );
        if (anterior.total < pagado(actual) || (anterior.anulada && pagado(actual)))
          throw new Error(
            "La versión es anterior a pagos que deben conservarse. Corrige el total o los abonos por separado.",
          );
        poner(
          c.clave,
          recalcularCuotas({
            ...actual,
            cliente: anterior.cliente,
            codigo: anterior.codigo,
            total: anterior.total,
            cuotas: anterior.cuotas,
            anulada: !!anterior.anulada,
          }),
        );
      } else if (c.clave.startsWith("encargo:")) {
        const anterior = encargo.parse(c.datos);
        const actual = leer<Encargo>(c.clave);
        if (actual?.ventaId || anterior.ventaId)
          throw new Error("Recupera la venta vinculada para mantener esta entrega relacionada.");
        poner(c.clave, anterior);
      } else if (c.clave.startsWith("cliente:")) poner(c.clave, cliente.parse(c.datos));
      else if (c.clave === "precios:tienda") poner(c.clave, preciosSchema.parse(c.datos));
      else if (c.clave.startsWith("telefono:") && typeof c.datos === "string")
        poner(c.clave, c.datos);
      else throw new Error("Este registro se corrige mediante un nuevo movimiento.");
      break;
    }
  }
  return [...cambios.values()];
}

export function aplicarCambios(registros: Registro[], cambios: Registro[]): Registro[] {
  const mapa = new Map(registros.map((r) => [r.clave, r]));
  cambios.forEach((r) => mapa.set(r.clave, r));
  return [...mapa.values()];
}
export function tituloComando(c: Comando): string {
  const nombres: Record<Comando["tipo"], string> = {
    caja: "Registrar movimiento de caja",
    corregirCaja: "Corregir movimiento de caja",
    anularCaja: "Anular movimiento de caja",
    clasificarCobro: "Clasificar medio de cobro",
    compra: "Registrar compra",
    corregirCompra: "Corregir compra",
    anularCompra: "Anular compra",
    costo: "Actualizar costo de referencia",
    venta: "Registrar venta",
    abono: "Registrar abono",
    corregirAbono: "Corregir abono",
    corregirVenta: "Corregir venta",
    corregirCuenta: "Corregir cuenta anterior",
    ingreso: "Registrar llegada de mercadería",
    anularVenta: "Anular venta",
    anularDeuda: "Anular cuenta",
    cliente: "Guardar cliente",
    asignarEnvase: "Asignar tamaño de perfume",
    stock: "Ajustar existencias",
    producto: "Guardar producto",
    borrarProducto: "Retirar producto",
    precios: "Cambiar precios",
    encargo: "Guardar encargo",
    borrarEncargo: "Anular encargo",
    telefono: "Guardar teléfono",
    importar: "Recuperar registros de este teléfono",
    restaurar: "Recuperar versión",
  };
  return nombres[c.tipo];
}
