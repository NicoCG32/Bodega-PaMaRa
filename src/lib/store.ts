import { normCodigo, volumen, porFragancia, opcionesEnvase } from "./envases";
export { normCodigo } from "./envases";
import { useSyncExternalStore } from "react";
import { PERFUMES } from "./perfumes";
import type {
  Cliente,
  Venta,
  MovimientoStock,
  Comando,
  Compra,
  CostoProducto,
  MovimientoCaja,
  MedioPago,
} from "./registro";

export type Cuota = { id: string; monto: number; fecha: string; pagada: boolean; abonado?: number };
export type Deuda = {
  id: string;
  cliente: string;
  codigo: string;
  total: number;
  abonos: {
    id?: string;
    monto: number;
    fecha: string;
    registrado?: string;
    anulado?: boolean;
    corrigeA?: string;
    motivo?: string;
    inicial?: boolean;
    medio?: MedioPago;
  }[];
  clienteId?: string;
  ventaId?: string;
  anulada?: boolean;
  cuotas: Cuota[];
  creada: string;
};
export type Encargo = {
  id: string;
  cliente: string;
  codigo: string;
  nota: string;
  entregado: boolean;
  /** Ya llegó a la casa y espera ser entregado. */
  llego?: boolean;
  creada: string;
  /** Precio acordado (dictado o calculado). */
  precio?: number | undefined;
  anulado?: boolean;
  ventaId?: string;
};
export type Producto = {
  /** Unique key: H-NN/M-NN/T-NN for perfumes, O-xxxx for other products. */
  codigo: string;
  nombre: string;
  stock: number;
  tipo?: "perfume" | "otro" | undefined;
  inspiracion?: string | undefined;
  version?: string | undefined;
  categoria?: string | undefined;
  precio?: number | undefined;
  /** Ruta de la foto en la nube (ropa/cosmética). */
  foto?: string | undefined;
  /** Texto libre para la ficha pública. */
  descripcion?: string | undefined;
  /** Notas olfativas (perfumes). */
  notas?: string | undefined;
  fechaIngreso?: string | undefined;
  ultimaVenta?: string | undefined;
  /** Shown in the future public Boutique. Default true. */
  enBoutique?: boolean | undefined;
};

export const esOtro = (p: Producto) => p.tipo === "otro" || p.codigo.startsWith("O-");
/** Days since the product last moved (last sale or arrival to stock). */
export function diasQuieto(p: Producto) {
  const ref =
    p.ultimaVenta && p.fechaIngreso
      ? p.ultimaVenta > p.fechaIngreso
        ? p.ultimaVenta
        : p.fechaIngreso
      : p.ultimaVenta || p.fechaIngreso;
  return ref ? -diasHasta(ref) : 0;
}
export const DIAS_REMATE = 30;
/** An out-of-stock product sold within this many days counts as "se vende rápido". */
export const DIAS_DEMANDA = 30;

export const enRemate = (p: Producto) => p.stock > 0 && diasQuieto(p) >= DIAS_REMATE;

export function resumenBodega(productos: Producto[]) {
  const enStock = productos.filter((p) => p.stock > 0);
  return {
    unidades: enStock.reduce((a, p) => a + p.stock, 0),
    valor: enStock.reduce((a, p) => a + p.stock * (p.precio ?? 0), 0),
    sinPrecio: enStock.filter((p) => !p.precio).length,
    remate: enStock.filter(enRemate).length,
  };
}

/** Out-of-stock products with pending orders or a recent sale. */
export function reposicion(productos: Producto[], encargos: Encargo[]) {
  return [...porFragancia(productos).values()]
    .flatMap(opcionesEnvase)
    .filter((p) => p.stock === 0)
    .map((p) => {
      const pedidos = encargos.filter(
        (e) => !e.entregado && normCodigo(e.codigo) === p.codigo,
      ).length;
      const vendidoHace = p.ultimaVenta ? -diasHasta(p.ultimaVenta) : Infinity;
      return { p, pedidos, rapido: vendidoHace <= DIAS_DEMANDA };
    })
    .filter((x) => x.pedidos > 0 || x.rapido)
    .sort((a, b) => b.pedidos - a.pedidos);
}

/** Montos fijos en pesos que la dueña ajusta en Ajustes. */
export type Precios = {
  ml20?: number | undefined;
  ml50?: number | undefined;
  ml100?: number | undefined;
  base: number;
  recargoEncargo: number;
  descuentoRemate: number;
};
export const PRECIOS_ENVASE = { ml20: 7000, ml50: 12000, ml100: 17000 };
export const PRECIOS_INICIALES: Precios = {
  ...PRECIOS_ENVASE,
  base: 15000,
  recargoEncargo: 2000,
  descuentoRemate: 3000,
};

export type EstadoVenta = "stock" | "remate" | "encargo";
/** Precio para la clienta: precio propio del producto (o el general) ± monto fijo según estado. */
export function precioVenta(p: Producto, cfg: Precios = PRECIOS_INICIALES) {
  const ml = volumen(p.codigo);
  const base = p.precio || (ml ? (cfg[`ml${ml}`] ?? PRECIOS_ENVASE[`ml${ml}`]) : cfg.base);
  const estado: EstadoVenta = p.stock <= 0 ? "encargo" : enRemate(p) ? "remate" : "stock";
  const precio =
    estado === "encargo"
      ? base + cfg.recargoEncargo
      : estado === "remate"
        ? Math.max(0, base - cfg.descuentoRemate)
        : base;
  return { estado, precio, base };
}

export type State = {
  caja?: MovimientoCaja[];
  compras?: Compra[];
  costos?: CostoProducto[];
  clientes?: Cliente[];
  ventas?: Venta[];
  movimientos?: MovimientoStock[];
  productosEliminados?: string[];
  precios?: Precios;
  deudas: Deuda[];
  encargos: Encargo[];
  productos: Producto[];
  telefonos: Record<string, string>;
  actualizado: string;
};

/** Adds every official fragrance (stock 0) and fills missing names; never changes stock or user edits. */
export function conCatalogo(productos: Producto[], eliminados: string[] = []): Producto[] {
  const porCodigo = new Map(productos.map((p) => [p.codigo, p]));
  const out = productos.map((p) => {
    const ref = PERFUMES.find(([c]) => c === p.codigo);
    return ref && !p.inspiracion && !p.nombre
      ? { ...p, inspiracion: ref[1], nombre: `${ref[1]} · ${ref[2]}` }
      : p;
  });
  for (const [codigo, frag, marca] of PERFUMES)
    if (!porCodigo.has(codigo) && !eliminados.includes(codigo))
      out.push({
        codigo,
        nombre: `${frag} · ${marca}`,
        inspiracion: frag,
        stock: 0,
        tipo: "perfume",
      });
  return out;
}

const empty: State = { deudas: [], encargos: [], productos: [], telefonos: {}, actualizado: "" };
let state: State = empty;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    // The previous key stays untouched until its owner reviews the import.
    // Account caches and pending operations are persisted by the sync engine.
    state = { ...state, productos: conCatalogo(state.productos, state.productosEliminados) };
  } catch {
    /* ignore */
  }
}

/** Current state (for cloud backup). */
export function getState(): State {
  load();
  return state;
}

/** Listen to any change (for cloud backup). */
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Replace the whole state (cloud restore) and persist it locally. */
export function restoreState(s: Partial<State>) {
  load();
  state = { ...empty, ...s };
  state = { ...state, productos: conCatalogo(state.productos, state.productosEliminados) };
  listeners.forEach((l) => l());
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => {
      load();
      return state;
    },
    () => empty,
  );
}

export const uid = () => crypto.randomUUID();
export const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
export const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

export function saldo(d: Deuda) {
  return d.anulada
    ? 0
    : Math.max(0, d.total - d.abonos.filter((b) => !b.anulado).reduce((a, b) => a + b.monto, 0));
}

/** Next unpaid installment, or null. */
export function proximaCuota(d: Deuda): Cuota | null {
  return (
    [...d.cuotas]
      .filter((c) => !c.pagada)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((c) => ({ ...c, monto: c.monto - (c.abonado ?? 0) }))[0] ?? null
  );
}

let enviar: (comando: Comando, versiones?: Record<string, number>) => string = () => {
  throw new Error("Espera a que termine de abrir tu cuenta.");
};
export function conectarRegistro(fn: typeof enviar) {
  enviar = fn;
}
const encargoActual = (id: string) => {
  const e = getState().encargos.find((x) => x.id === id);
  if (!e) throw new Error("No se encontró el encargo.");
  return e;
};
export const actions = {
  ejecutar: (comando: Comando, versiones?: Record<string, number>) => enviar(comando, versiones),
  registrarVenta: (datos: Omit<Extract<Comando, { tipo: "venta" }>, "tipo">) =>
    enviar({ tipo: "venta", ...datos }),
  abonar: (id: string, monto: number, medio?: MedioPago) =>
    enviar({ tipo: "abono", deudaId: id, monto, ...(medio ? { medio } : {}) }),
  setPrecios: (precios: Precios, versiones?: Record<string, number>) =>
    enviar({ tipo: "precios", precios }, versiones),
  borrarDeuda: (id: string, motivo: string) => enviar({ tipo: "anularDeuda", deudaId: id, motivo }),
  addEncargo: (e: Omit<Encargo, "id" | "creada" | "entregado">) =>
    enviar({ tipo: "encargo", encargo: { ...e, id: uid(), creada: hoy(), entregado: false } }),
  toggleEncargo: (id: string) => {
    const e = encargoActual(id);
    if (e.ventaId) throw new Error("Corrige la venta vinculada para cambiar esta entrega.");
    return enviar({ tipo: "encargo", encargo: { ...e, entregado: !e.entregado } });
  },
  marcarLlego: (id: string, llego = true) =>
    enviar({ tipo: "encargo", encargo: { ...encargoActual(id), llego } }),
  borrarEncargo: (id: string, motivo: string) =>
    enviar({ tipo: "borrarEncargo", encargoId: id, motivo }),
  upsertProducto: (p: Producto, versiones?: Record<string, number>, motivo?: string) =>
    enviar({ tipo: "producto", producto: p, motivo }, versiones),
  ajustarStock: (
    codigo: string,
    delta: number,
    motivo = delta > 0 ? "Llegada de mercadería" : "Ajuste de existencias",
  ) => enviar({ tipo: "stock", codigo, delta, motivo }),
  borrarProducto: (codigo: string, motivo: string) =>
    enviar({ tipo: "borrarProducto", codigo, motivo }),
  toggleBoutique: (codigo: string) => {
    const p = getState().productos.find((x) => x.codigo === codigo);
    if (!p) throw new Error("No se encontró el producto.");
    return enviar({ tipo: "producto", producto: { ...p, enBoutique: p.enBoutique === false } });
  },
  setTelefono: (cliente: string, telefono: string, versiones?: Record<string, number>) =>
    enviar({ tipo: "telefono", cliente, telefono }, versiones),
};

export function whatsappLink(
  tel: string | undefined,
  cliente: string,
  monto: number,
  fecha?: string,
) {
  const msg = `Hola ${cliente} 🌸, te saluda PaMaRa AyN. Te recuerdo con cariño tu pago de ${clp(monto)}${
    fecha ? ` comprometido para el ${fechaBonita(fecha)}` : ""
  }. ¡Muchas gracias por tu confianza! 💛`;
  const num = (tel ?? "").replace(/\D/g, "");
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

export function avisoEncargoLink(tel: string | undefined, cliente: string, producto: string) {
  const msg = `¡Hola ${cliente}! 🌸 Te aviso que ya me llegó tu encargo${producto ? ` del ${producto}` : ""} en PaMaRa AyN ✨ ¿Cuándo te lo entrego?`;
  const num = (tel ?? "").replace(/\D/g, "");
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

export function fechaBonita(f: string) {
  const d = new Date(f + "T12:00:00");
  return d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
}

export function diasHasta(f: string) {
  const a = new Date(hoy() + "T12:00:00").getTime();
  const b = new Date(f + "T12:00:00").getTime();
  return Math.round((b - a) / 86400000);
}
