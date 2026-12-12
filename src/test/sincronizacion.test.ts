import { describe, expect, it, vi } from "vitest";
import { Sincronizador, type Transporte, type EstadoSync } from "@/lib/sincronizacion";
import {
  aplicarCambios,
  aplicarComando,
  estadoDesdeRegistros,
  type Registro,
  type Operacion,
} from "@/lib/registro";
const fecha = "2026-12-03T12:00:00.000Z";
function almacen() {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (n: number) => [...m.keys()][n] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      m.set(k, v);
    },
    removeItem: (k: string) => {
      m.delete(k);
    },
  };
}
function servidor() {
  let registros: Registro[] = [
    {
      clave: "producto:H-01",
      revision: 1,
      datos: { codigo: "H-01", nombre: "Perfume", stock: 5 },
      eliminado: false,
    },
  ];
  const confirmadas = new Map<string, { ok: true; registros: Registro[]; fecha: string }>();
  let red = true;
  let perderRespuesta = false;
  const t: Transporte = {
    leer: async () => {
      if (!red) throw new Error("Sin conexión");
      return { registros: structuredClone(registros), fecha };
    },
    guardar: async (op: Operacion) => {
      if (!red) throw new Error("Sin conexión");
      if (confirmadas.has(op.id)) return confirmadas.get(op.id)!;
      const conflictos = Object.entries(op.versiones).flatMap(([clave, esperada]) => {
        const actual = registros.find((r) => r.clave === clave)?.revision ?? 0;
        return actual !== esperada ? [{ clave, esperada, actual }] : [];
      });
      if (conflictos.length) return { ok: false, conflictos };
      const cambios = aplicarComando(registros, op.comando, op);
      registros = aplicarCambios(registros, cambios);
      const r = { ok: true as const, registros: cambios, fecha };
      confirmadas.set(op.id, r);
      if (perderRespuesta) {
        perderRespuesta = false;
        throw new Error("Conexión cortada después de guardar");
      }
      return r;
    },
  };
  return {
    t,
    red: (v: boolean) => {
      red = v;
    },
    perder: () => {
      perderRespuesta = true;
    },
    registros: () => registros,
    confirmadas,
  };
}
describe("Cola durable y conflictos entre dispositivos", () => {
  it("conserva la capacidad de caja en caché e impide enviarla a un backend anterior", async () => {
    const srv = servidor(),
      local = almacen(),
      estados: EstadoSync[] = [];
    const motor = new Sincronizador("ana", local, srv.t, (_r, s) => estados.push(s));
    await motor.sincronizar();
    const gasto = {
      tipo: "caja" as const,
      sentido: "salida" as const,
      categoria: "envases" as const,
      medio: "efectivo" as const,
      monto: 1000,
      fecha: "2026-12-01",
      concepto: "Envases nuevos",
    };
    expect(() => motor.registrar(gasto)).toThrow("actualizar el registro de caja");
    const leerAnterior = srv.t.leer;
    srv.t.leer = async () => ({ ...(await leerAnterior()), gestion: 2 });
    await motor.sincronizar();
    expect(estados.at(-1)?.cajaDisponible).toBe(true);
    const abiertos: EstadoSync[] = [];
    new Sincronizador("ana", local, srv.t, (_r, s) => abiertos.push(s));
    expect(abiertos.at(-1)?.cajaDisponible).toBe(true);
    srv.t.leer = leerAnterior;
    await motor.sincronizar();
    expect(estados.at(-1)?.cajaDisponible).toBe(false);
  });
  it("confirma y conserva la capacidad de gestión, y detecta un backend anterior", async () => {
    const srv = servidor(),
      local = almacen(),
      estados: EstadoSync[] = [];
    const leerAnterior = srv.t.leer;
    srv.t.leer = async () => ({ ...(await leerAnterior()), gestion: 1 });
    const motor = new Sincronizador("ana", local, srv.t, (_r, s) => estados.push(s));
    await motor.sincronizar();
    expect(estados.at(-1)?.gestionDisponible).toBe(true);
    const abierto: EstadoSync[] = [];
    new Sincronizador("ana", local, srv.t, (_r, s) => abierto.push(s));
    expect(abierto.at(-1)?.gestionDisponible).toBe(true);
    srv.t.leer = leerAnterior;
    await motor.sincronizar();
    expect(estados.at(-1)?.gestionDisponible).toBe(false);
  });
  it("no reescribe ni reemplaza la caché cuando solo cambia la hora de consulta", async () => {
    const srv = servidor();
    const local = almacen();
    const escribir = vi.spyOn(local, "setItem");
    const notificar = vi.fn();
    const motor = new Sincronizador("ana", local, srv.t, notificar);
    await motor.sincronizar();
    const anterior = motor.confirmados();
    escribir.mockClear();
    srv.t.leer = async () => ({ registros: structuredClone(anterior), fecha: "2026-12-05" });
    await motor.sincronizar();
    expect(motor.confirmados()).toBe(anterior);
    expect(escribir).not.toHaveBeenCalled();
    expect(notificar.mock.lastCall?.[1].ultimo).toBe("2026-12-05");
    srv.t.leer = async () => ({
      registros: [{ ...anterior[0]!, datos: { codigo: "H-01", stock: 7 } }],
      fecha,
    });
    await motor.sincronizar();
    expect(motor.confirmados()[0]?.datos).toEqual({ codigo: "H-01", stock: 7 });
    expect(escribir).toHaveBeenCalledTimes(1);
  });
  it("recupera pendientes de una copia y no reaplica uno ya confirmado", async () => {
    const srv = servidor();
    const origen = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      () => {},
      () => fecha,
    );
    await origen.sincronizar();
    origen.registrar({ tipo: "stock", codigo: "H-01", delta: 2, motivo: "Llegada pendiente" });
    const copia = origen.cola();
    let vista: Registro[] = [];
    const nuevo = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      (r) => {
        vista = r;
      },
      () => fecha,
    );
    await nuevo.sincronizar();
    expect(nuevo.importarPendientes(copia)).toBe(1);
    await nuevo.sincronizar();
    expect(estadoDesdeRegistros(vista).productos[0]!.stock).toBe(7);
    nuevo.importarPendientes(copia);
    expect(estadoDesdeRegistros(vista).productos[0]!.stock).toBe(7);
    await nuevo.sincronizar();
    expect(srv.confirmadas.size).toBe(1);
  });
  it("no sustituye un intento local por una copia con el mismo ID y otros datos", async () => {
    const srv = servidor();
    const motor = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      () => {},
      () => fecha,
    );
    await motor.sincronizar();
    motor.registrar({ tipo: "stock", codigo: "H-01", delta: 2, motivo: "Llegada" });
    const copia = structuredClone(motor.cola());
    copia[0]!.operacion.comando = { tipo: "stock", codigo: "H-01", delta: 3, motivo: "Cambiado" };
    expect(() => motor.importarPendientes(copia)).toThrow("identificador ya usado");
    expect(motor.cola()[0]!.operacion.comando).toMatchObject({ delta: 2 });
  });
  it("conserva operaciones sin conexión y tras cerrar/reabrir", async () => {
    const a = almacen(),
      srv = servidor();
    const uno = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    await uno.sincronizar();
    srv.red(false);
    uno.registrar({ tipo: "stock", codigo: "H-01", delta: 2, motivo: "Llegada nueva" });
    await uno.sincronizar();
    uno.detener();
    expect(uno.cola()).toHaveLength(1);
    const dos = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    srv.red(true);
    await dos.sincronizar();
    expect(dos.cola()).toHaveLength(0);
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(7);
  });
  it("un corte después del commit no duplica stock al reintentar", async () => {
    const srv = servidor(),
      a = almacen();
    const motor = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    await motor.sincronizar();
    motor.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Llegó uno" });
    srv.perder();
    await motor.sincronizar();
    expect(motor.cola()).toHaveLength(1);
    await motor.sincronizar();
    expect(motor.cola()).toHaveLength(0);
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(6);
    expect(srv.confirmadas.size).toBe(1);
  });
  it("dos teléfonos no sobrescriben el mismo producto y conservan el intento", async () => {
    const srv = servidor();
    let estado: EstadoSync | undefined;
    const uno = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      () => {},
      () => fecha,
    );
    const dos = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      (_r, s) => {
        estado = s;
      },
      () => fecha,
    );
    await uno.sincronizar();
    await dos.sincronizar();
    uno.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Ingreso teléfono uno" });
    dos.registrar({ tipo: "stock", codigo: "H-01", delta: 2, motivo: "Ingreso teléfono dos" });
    await uno.sincronizar();
    await dos.sincronizar();
    expect(estado!.estado).toBe("conflicto");
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(6);
    await dos.revisar(dos.cola()[0]!.operacion.id, "reintentar");
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(8);
  });
  it("detecta un formulario abierto antes de una actualización remota", async () => {
    const srv = servidor();
    const motor = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      () => {},
      () => fecha,
    );
    await motor.sincronizar();
    const revision = motor.revisionActual("producto:H-01");
    const otro = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      () => {},
      () => fecha,
    );
    await otro.sincronizar();
    otro.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Llegada remota" });
    await otro.sincronizar();
    await motor.sincronizar();
    motor.registrar(
      {
        tipo: "producto",
        producto: { codigo: "H-01", nombre: "Formulario antiguo", stock: 5 },
        motivo: "Corrección de inventario",
      },
      { "producto:H-01": revision },
    );
    await motor.sincronizar();
    expect(motor.cola()[0]!.estado).toBe("conflicto");
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(6);
  });
  it("dos pestañas conservan ambas operaciones en el mismo almacenamiento", async () => {
    const a = almacen(),
      srv = servidor();
    const uno = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    await uno.sincronizar();
    const dos = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    uno.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Llegada uno" });
    dos.registrar({ tipo: "stock", codigo: "H-01", delta: 2, motivo: "Llegada dos" });
    expect(uno.cola()).toHaveLength(2);
    await dos.sincronizar();
    expect(uno.cola()).toHaveLength(0);
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(8);
  });
  it("descartar conserva el intento y no modifica la nube", async () => {
    const srv = servidor(),
      a = almacen();
    const uno = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    const dos = new Sincronizador(
      "ana",
      almacen(),
      srv.t,
      () => {},
      () => fecha,
    );
    await uno.sincronizar();
    await dos.sincronizar();
    uno.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Uno" });
    dos.registrar({ tipo: "stock", codigo: "H-01", delta: 2, motivo: "Dos" });
    await dos.sincronizar();
    await uno.sincronizar();
    await uno.revisar(uno.cola()[0]!.operacion.id, "descartar");
    expect(uno.cola()[0]!.estado).toBe("descartado");
    expect(estadoDesdeRegistros(srv.registros()).productos[0]!.stock).toBe(7);
  });
  it("separa las colas por cuenta y no confirma si falla el guardado local", async () => {
    const a = almacen(),
      srv = servidor();
    const uno = new Sincronizador(
      "ana",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    await uno.sincronizar();
    uno.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Uno" });
    const otro = new Sincronizador(
      "beatriz",
      a,
      srv.t,
      () => {},
      () => fecha,
    );
    expect(otro.cola()).toHaveLength(0);
    a.setItem = () => {
      throw new Error("Espacio agotado");
    };
    expect(() =>
      uno.registrar({ tipo: "stock", codigo: "H-01", delta: 1, motivo: "Otro" }),
    ).toThrow("Espacio agotado");
    expect(uno.cola()).toHaveLength(1);
  });
});
