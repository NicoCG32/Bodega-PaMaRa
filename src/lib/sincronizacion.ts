import {
  aplicarCambios,
  aplicarComando,
  comandoSchema,
  operacionSchema,
  type Comando,
  type Operacion,
  type Registro,
} from "./registro";
import type { ResultadoRegistro } from "./registro-db.server";

export type Pendiente = {
  operacion: Operacion;
  orden: number;
  estado: "pendiente" | "conflicto" | "descartado";
  problema?: string;
  conflictos?: { clave: string; esperada: number; actual: number }[];
};
export type EstadoSync = {
  estado: "cargando" | "sincronizado" | "pendiente" | "conflicto" | "error";
  pendientes: number;
  ultimo: string | null;
  mensaje: string;
  cola: Pendiente[];
  disponible?: boolean;
  gestionDisponible?: boolean;
  cajaDisponible?: boolean;
};
export type Transporte = {
  leer: () => Promise<{ registros: Registro[]; fecha: string; gestion?: number }>;
  guardar: (op: Operacion) => Promise<ResultadoRegistro>;
};
type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
const combinar = (base: Registro[], nuevos: Registro[]) => {
  const mapa = new Map(base.map((r) => [r.clave, r]));
  nuevos.forEach((r) => {
    if ((mapa.get(r.clave)?.revision ?? 0) <= r.revision) mapa.set(r.clave, r);
  });
  return [...mapa.values()];
};

/** Per-operation persistence avoids replacing another tab's pending queue. */
export class Sincronizador {
  readonly prefijo: string;
  private base: Registro[] = [];
  private baseSerializada = "[]";
  private gestion = 0;
  private cacheLeida: string | null = null;
  private ultimo: string | null = null;
  private listo = false;
  private trabajo: Promise<void> | undefined;
  private activo = true;
  private error = "";
  constructor(
    readonly usuario: string,
    private almacen: Almacen,
    private transporte: Transporte,
    private notificar: (registros: Registro[], estado: EstadoSync) => void,
    private reloj = () => new Date().toISOString(),
    private identificador = () => crypto.randomUUID(),
  ) {
    this.prefijo = `pamara:cuenta:${usuario}:`;
    this.recargarBase();
    this.emitir();
  }
  private recargarBase() {
    const raw = this.almacen.getItem(this.prefijo + "base");
    if (!raw) {
      this.cacheLeida = null;
      return;
    }
    if (raw === this.cacheLeida) return;
    const cache = JSON.parse(raw) as { registros: Registro[]; fecha: string; gestion?: number };
    if (
      !Array.isArray(cache.registros) ||
      cache.registros.some((r) => !r.clave || !Number.isSafeInteger(r.revision))
    )
      throw new Error("La copia local necesita revisión. No se ha sustituido ni eliminado.");
    const registros = combinar(this.base, cache.registros);
    const serializada = JSON.stringify(registros);
    if (serializada !== this.baseSerializada) this.base = registros;
    this.baseSerializada = serializada;
    this.cacheLeida = raw;
    this.gestion = cache.gestion ?? 0;
    this.ultimo = cache.fecha;
    this.listo = true;
  }
  cola(): Pendiente[] {
    const out: Pendiente[] = [];
    for (let i = 0; i < this.almacen.length; i++) {
      const key = this.almacen.key(i);
      if (!key?.startsWith(this.prefijo + "op:")) continue;
      const raw = this.almacen.getItem(key);
      if (!raw) continue;
      const p = JSON.parse(raw) as Pendiente;
      operacionSchema.parse(p.operacion);
      if (!["pendiente", "conflicto", "descartado"].includes(p.estado) || !Number.isFinite(p.orden))
        throw new Error(
          "Hay una operación local que necesita revisión. Conserva una copia antes de continuar.",
        );
      out.push(p);
    }
    return out.sort((a, b) => a.orden - b.orden || a.operacion.id.localeCompare(b.operacion.id));
  }
  private proyectar(cola = this.cola()): Registro[] {
    let registros = this.base;
    for (const p of cola) {
      if (p.estado === "descartado") continue;
      // Do not apply a stale draft again to a newer cache while awaiting review.
      if (
        Object.entries(p.operacion.versiones).some(
          ([clave, revision]) =>
            (registros.find((r) => r.clave === clave)?.revision ?? 0) !== revision,
        )
      )
        continue;
      try {
        registros = aplicarCambios(
          registros,
          aplicarComando(registros, p.operacion.comando, p.operacion),
        );
      } catch {
        /* Show the confirmed data; the operation stays in the review queue. */
      }
    }
    return registros;
  }
  private guardarPendiente(p: Pendiente) {
    this.almacen.setItem(this.prefijo + "op:" + p.operacion.id, JSON.stringify(p));
  }
  private guardarBase(nuevos: Registro[], fecha: string, gestion = this.gestion) {
    this.recargarBase();
    const registros = combinar(this.base, nuevos);
    const serializada = JSON.stringify(registros);
    if (!this.cacheLeida || serializada !== this.baseSerializada || gestion !== this.gestion) {
      const raw = JSON.stringify({ registros, fecha, gestion });
      // Persist before publishing: quota failures must retain the pending operation.
      this.almacen.setItem(this.prefijo + "base", raw);
      this.cacheLeida = raw;
      this.baseSerializada = serializada;
      this.gestion = gestion;
      this.base = registros;
    }
    this.ultimo = fecha;
    this.listo = true;
  }
  private emitir() {
    if (!this.activo) return;
    try {
      const cola = this.cola();
      const pendientes = cola.filter((p) => p.estado !== "descartado").length;
      const conflicto = cola.some((p) => p.estado === "conflicto");
      this.notificar(this.proyectar(cola), {
        estado: conflicto
          ? "conflicto"
          : this.error
            ? "error"
            : pendientes
              ? "pendiente"
              : this.listo
                ? "sincronizado"
                : "cargando",
        pendientes,
        ultimo: this.ultimo,
        mensaje: this.error,
        cola,
        disponible: this.listo,
        gestionDisponible: this.gestion >= 1,
        cajaDisponible: this.gestion >= 2,
      });
    } catch {
      this.notificar(this.base, {
        estado: "error",
        pendientes: 0,
        ultimo: this.ultimo,
        mensaje:
          "Hay datos locales que necesitan revisión. Guarda una copia de recuperación antes de continuar.",
        cola: [],
        disponible: this.listo,
      });
    }
  }
  registrar(raw: Comando, esperadas?: Record<string, number>): string {
    if (!this.activo || !this.listo)
      throw new Error("Conéctate una vez para abrir los registros de esta cuenta.");
    this.recargarBase();
    const comando = comandoSchema.parse(raw);
    if (
      this.gestion < 2 &&
      (["caja", "corregirCaja", "anularCaja", "clasificarCobro"].includes(comando.tipo) ||
        ("medio" in comando && comando.medio !== undefined))
    )
      throw new Error("Conéctate para actualizar el registro de caja antes de continuar.");
    const cola = this.cola();
    if (cola.some((p) => p.estado === "conflicto"))
      throw new Error("Revisa primero el cambio en conflicto para seguir registrando.");
    const registros = this.proyectar(cola);
    const op: Operacion = { id: this.identificador(), fecha: this.reloj(), comando, versiones: {} };
    const cambios = aplicarComando(registros, comando, op);
    cambios.forEach((c) => {
      op.versiones[c.clave] = c.anterior;
    });
    if (esperadas) Object.assign(op.versiones, esperadas);
    this.guardarPendiente({
      operacion: op,
      orden: Math.max(Date.now(), ...cola.map((p) => p.orden + 1)),
      estado: "pendiente",
    });
    this.error = "";
    this.emitir();
    return op.id;
  }
  sincronizar(): Promise<void> {
    if (this.trabajo) return this.trabajo;
    this.trabajo = this.procesar().finally(() => {
      this.trabajo = undefined;
    });
    return this.trabajo;
  }
  private async procesar() {
    if (!this.activo) return;
    try {
      this.recargarBase();
      // Flush first: a lost acknowledgement may already be committed remotely.
      if (!this.listo || !this.cola().some((p) => p.estado !== "descartado")) {
        const remota = await this.transporte.leer();
        if (!this.activo) return;
        this.guardarBase(remota.registros, remota.fecha, remota.gestion ?? 0);
      }
      this.error = "";
      let huboIntentos = false;
      for (;;) {
        const p = this.cola().find((x) => x.estado !== "descartado");
        if (!p || p.estado === "conflicto" || !this.activo) break;
        huboIntentos = true;
        const resultado = await this.transporte.guardar(p.operacion);
        if (!this.activo) return;
        if (!resultado.ok) {
          this.guardarPendiente({
            ...p,
            estado: "conflicto",
            conflictos: resultado.conflictos,
            problema:
              "mensaje" in resultado
                ? String(resultado.mensaje)
                : "Estos datos cambiaron en otro dispositivo. Revisa ambas versiones.",
          });
          break;
        }
        this.guardarBase(resultado.registros, resultado.fecha);
        this.almacen.removeItem(this.prefijo + "op:" + p.operacion.id);
      }
      if (huboIntentos) {
        const final = await this.transporte.leer();
        if (this.activo) this.guardarBase(final.registros, final.fecha, final.gestion ?? 0);
      }
    } catch (e) {
      this.error =
        e instanceof Error
          ? e.message
          : "No se pudo conectar. Los cambios guardados en este teléfono se conservan.";
    }
    this.emitir();
  }
  async revisar(id: string, decision: "reintentar" | "descartar") {
    const remota = await this.transporte.leer();
    if (!this.activo) return;
    this.guardarBase(remota.registros, remota.fecha, remota.gestion ?? 0);
    const p = this.cola().find((x) => x.operacion.id === id);
    if (!p) return;
    if (decision === "descartar")
      this.guardarPendiente({
        ...p,
        estado: "descartado",
        problema: "Descartado tras revisión; se conserva en este teléfono.",
      });
    else {
      const anteriores = this.cola().filter((x) => x.orden < p.orden);
      const registros = this.proyectar(anteriores);
      const cambios = aplicarComando(registros, p.operacion.comando, p.operacion);
      const versiones = Object.fromEntries(cambios.map((c) => [c.clave, c.anterior]));
      this.guardarPendiente({
        operacion: { ...p.operacion, versiones },
        orden: p.orden,
        estado: "pendiente",
      });
    }
    this.error = "";
    this.emitir();
    await this.sincronizar();
  }
  actualizarPestana() {
    this.recargarBase();
    this.emitir();
  }
  importarPendientes(pendientes: Pendiente[]) {
    const nuevas = pendientes.map((p) => ({ ...p, operacion: operacionSchema.parse(p.operacion) }));
    const actuales = new Map(this.cola().map((p) => [p.operacion.id, p]));
    for (const p of nuevas) {
      if (!["pendiente", "conflicto", "descartado"].includes(p.estado) || !Number.isFinite(p.orden))
        throw new Error("La copia contiene un intento inválido.");
      const actual = actuales.get(p.operacion.id);
      if (actual && JSON.stringify(actual.operacion) !== JSON.stringify(p.operacion))
        throw new Error(
          "La copia tiene un identificador ya usado con otros datos. No se ha sustituido el intento original.",
        );
    }
    const escritas: string[] = [];
    try {
      for (const p of nuevas)
        if (!actuales.has(p.operacion.id)) {
          this.guardarPendiente({
            ...p,
            estado: p.estado === "descartado" ? "descartado" : "pendiente",
          });
          escritas.push(this.prefijo + "op:" + p.operacion.id);
        }
    } catch (e) {
      escritas.forEach((k) => this.almacen.removeItem(k));
      throw e;
    }
    this.emitir();
    return escritas.length;
  }
  confirmados() {
    return this.base;
  }
  revisionActual(clave: string) {
    this.recargarBase();
    return this.proyectar().find((r) => r.clave === clave)?.revision ?? 0;
  }
  detener() {
    this.activo = false;
  }
}
