import { useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { conectarRegistro, getState, restoreState, type State } from "./store";
import { estadoDesdeRegistros, type Comando } from "./registro";
import { Sincronizador, type EstadoSync, type Pendiente } from "./sincronizacion";
import { guardarBodega, leerBodega } from "./registro.functions";
import type { Registro } from "./registro";

let started = false;
let usuario: string | null = null;
let motor: Sincronizador | undefined;
let anteriorCargado: State | null = null;
let estado: EstadoSync = { estado: "cargando", pendientes: 0, ultimo: null, mensaje: "", cola: [] };
const oyentes = new Set<() => void>();
let ultimaConsulta = 0;
let siguienteConsulta = 0;
let fallos = 0;
let reprogramar: (() => void) | undefined;
function publicar(s: EstadoSync) {
  estado = s;
  oyentes.forEach((l) => l());
}
export function useSincronizacion() {
  return useSyncExternalStore(
    (l) => {
      oyentes.add(l);
      return () => {
        oyentes.delete(l);
      };
    },
    () => estado,
    () => estado,
  );
}
export function useUltimoRespaldo() {
  return useSincronizacion().ultimo;
}
export function useSession() {
  const [email, setEmail] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    let vivo = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (vivo) {
        setEmail(data.session?.user.email ?? null);
        setListo(true);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setEmail(s?.user.email ?? null);
      setListo(true);
    });
    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return { email, listo };
}
export async function sincronizarAhora() {
  const actual = motor;
  if (!actual || !navigator.onLine) return;
  async function ejecutar() {
    if (motor !== actual) return;
    await actual!.sincronizar();
    if (motor !== actual) return;
    ultimaConsulta = Date.now();
    fallos = estado.estado === "error" ? fallos + 1 : 0;
    siguienteConsulta = ultimaConsulta + Math.min(300_000, 60_000 * 2 ** Math.min(fallos, 3));
    reprogramar?.();
  }
  if (navigator.locks) {
    await navigator.locks.request(
      `pamara-sync:${actual.usuario}`,
      { ifAvailable: true },
      async (lock) => {
        if (lock) await ejecutar();
      },
    );
  } else await ejecutar();
}
function abrirCuenta(id: string | null) {
  if (usuario === id && motor) {
    void sincronizarAhora();
    return;
  }
  motor?.detener();
  motor = undefined;
  usuario = id;
  anteriorCargado = null;
  ultimaConsulta = 0;
  siguienteConsulta = 0;
  fallos = 0;
  restoreState({});
  publicar({ estado: "cargando", pendientes: 0, ultimo: null, mensaje: "", cola: [] });
  conectarRegistro(() => {
    throw new Error("Espera a que se abra tu cuenta.");
  });
  if (!id) return;
  try {
    const cuenta = id;
    let anteriores: Registro[] | undefined;
    motor = new Sincronizador(
      id,
      localStorage,
      {
        leer: async () => JSON.parse(await leerBodega()),
        guardar: async (op) => JSON.parse(await guardarBodega({ data: op })),
      },
      (registros, s) => {
        if (usuario !== cuenta) return;
        if (registros !== anteriores) {
          anteriores = registros;
          restoreState({ ...estadoDesdeRegistros(registros), actualizado: s.ultimo ?? "" });
        }
        publicar(s);
      },
    );
    conectarRegistro((c: Comando, versiones?: Record<string, number>) => {
      if (!motor || usuario !== cuenta) throw new Error("Vuelve a abrir tu cuenta para registrar.");
      const op = motor.registrar(c, versiones);
      void sincronizarAhora();
      return op;
    });
    void sincronizarAhora();
  } catch (e) {
    publicar({
      estado: "error",
      pendientes: 0,
      ultimo: null,
      mensaje: e instanceof Error ? e.message : "La copia local necesita revisión.",
      cola: [],
    });
  }
}
export function initCloudSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  let vivo = true;
  let eventos = 0;
  void supabase.auth.getSession().then(({ data }) => {
    if (vivo && !eventos) abrirCuenta(data.session?.user.id ?? null);
  });
  const { data: auth } = supabase.auth.onAuthStateChange((_evento, s) => {
    if (!vivo) return;
    eventos++;
    const siguiente = s?.user.id ?? null;
    if (siguiente !== usuario) abrirCuenta(siguiente);
    else queueMicrotask(comprobar);
  });
  const alConectar = () => {
    if (vivo) void sincronizarAhora();
  };
  function comprobar() {
    if (vivo && document.visibilityState === "visible" && Date.now() - ultimaConsulta >= 15_000)
      void sincronizarAhora();
  }
  const alCambiarAlmacen = (event: StorageEvent) => {
    if (motor && event.key?.startsWith(motor.prefijo)) {
      try {
        motor.actualizarPestana();
      } catch (e) {
        publicar({ ...estado, estado: "error", mensaje: String(e) });
      }
      if (event.key.startsWith(motor.prefijo + "op:") && event.newValue !== null)
        void sincronizarAhora();
    }
  };
  window.addEventListener("online", alConectar);
  window.addEventListener("focus", comprobar);
  window.addEventListener("storage", alCambiarAlmacen);
  document.addEventListener("visibilitychange", comprobar);
  let timer: number;
  reprogramar = function programar() {
    window.clearTimeout(timer);
    timer = window.setTimeout(
      () => {
        comprobar();
        programar();
      },
      Math.max(60_000, siguienteConsulta - Date.now()),
    );
  };
  reprogramar();
  return () => {
    vivo = false;
    started = false;
    auth.subscription.unsubscribe();
    window.clearTimeout(timer);
    reprogramar = undefined;
    window.removeEventListener("online", alConectar);
    window.removeEventListener("focus", comprobar);
    window.removeEventListener("storage", alCambiarAlmacen);
    document.removeEventListener("visibilitychange", comprobar);
    motor?.detener();
    motor = undefined;
    usuario = null;
  };
}
export async function revisarCambio(id: string, decision: "reintentar" | "descartar") {
  if (!motor) throw new Error("Primero abre tu cuenta.");
  await motor.revisar(id, decision);
}
export function registrosConfirmados() {
  return motor?.confirmados() ?? [];
}
export function capturarVersiones(...claves: string[]): Record<string, number> {
  return Object.fromEntries(claves.map((clave) => [clave, motor?.revisionActual(clave) ?? 0]));
}
export function datosAnteriores(): {
  raw: string;
  registros: { clave: string; datos: unknown }[];
} | null {
  const raw = anteriorCargado
    ? JSON.stringify(anteriorCargado)
    : localStorage.getItem("pamara-ayn-v1");
  if (!raw) return null;
  const s = JSON.parse(raw) as State;
  const actual = getState();
  const registros: { clave: string; datos: unknown }[] = [];
  for (const d of s.deudas ?? [])
    if (!actual.deudas.some((x) => x.id === d.id))
      registros.push({ clave: `deuda:${d.id}`, datos: d });
  for (const e of s.encargos ?? [])
    if (!actual.encargos.some((x) => x.id === e.id))
      registros.push({ clave: `encargo:${e.id}`, datos: e });
  for (const [nombre, tel] of Object.entries(s.telefonos ?? {}))
    if (!(nombre in actual.telefonos)) registros.push({ clave: `telefono:${nombre}`, datos: tel });
  return { raw, registros };
}
export function diferenciasAnteriores() {
  const fuente = datosAnteriores();
  if (!fuente) return [];
  const anterior = JSON.parse(fuente.raw) as State;
  const actual = getState();
  return (anterior.deudas ?? []).flatMap((d) => {
    const enNube = actual.deudas.find((x) => x.id === d.id);
    if (!enNube) return [];
    const usados = new Set<number>();
    const faltan = (d.abonos ?? [])
      .filter((a) => !a.anulado)
      .filter((a) => {
        const i = enNube.abonos.findIndex(
          (b, i) => !usados.has(i) && b.monto === a.monto && b.fecha === a.fecha,
        );
        if (i >= 0) {
          usados.add(i);
          return false;
        }
        return true;
      });
    return faltan.length || d.total !== enNube.total
      ? [{ anterior: d, actual: enNube, faltan }]
      : [];
  });
}
export async function cargarCopiaRecuperacion(archivo: File) {
  const actual = motor;
  if (!actual) throw new Error("Abre tu cuenta antes de cargar una copia.");
  if (archivo.size > 10_000_000)
    throw new Error(
      "La copia es demasiado grande. Conserva el archivo para una recuperación asistida.",
    );
  const texto = await archivo.text();
  if (motor !== actual) throw new Error("La cuenta cambió. Vuelve a seleccionar el archivo.");
  const copia = JSON.parse(texto) as Record<string, unknown>;
  if (copia["formato"] === "pamara-recuperacion-v2") {
    const datos = copia["datos"] as Record<string, string>;
    if (!datos || typeof datos !== "object") throw new Error("Copia de recuperación inválida.");
    const pendientes: Pendiente[] = [];
    let anterior: State | null = null;
    for (const [k, raw] of Object.entries(datos)) {
      if (typeof raw !== "string") throw new Error("Copia de recuperación inválida.");
      if (k === "pamara-ayn-v1") {
        anterior = JSON.parse(raw) as State;
        continue;
      }
      if (!k.startsWith(actual.prefijo))
        throw new Error("Esta copia pertenece a otra cuenta. Abre su cuenta antes de recuperarla.");
      if (k.startsWith(actual.prefijo + "op:")) {
        const p = JSON.parse(raw) as Pendiente;
        if (k !== actual.prefijo + "op:" + p.operacion?.id)
          throw new Error("Identificador de recuperación inválido.");
        pendientes.push(p);
      } else if (k !== actual.prefijo + "base")
        throw new Error("La copia contiene un tipo de dato no reconocido.");
    }
    const n = actual.importarPendientes(pendientes);
    anteriorCargado = anterior;
    publicar({ ...estado });
    void sincronizarAhora();
    return n;
  }
  const anterior = (copia["datos"] ?? copia) as State;
  if (!Array.isArray(anterior.deudas) || !Array.isArray(anterior.encargos))
    throw new Error("El archivo no es una copia reconocida de PaMaRa.");
  anteriorCargado = anterior;
  publicar({ ...estado });
  return 0;
}
export function copiaLocal() {
  const copia: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k === "pamara-ayn-v1" || (usuario && k.startsWith(`pamara:cuenta:${usuario}:`))))
      copia[k] = localStorage.getItem(k)!;
  }
  return JSON.stringify(
    { formato: "pamara-recuperacion-v2", fecha: new Date().toISOString(), datos: copia },
    null,
    2,
  );
}
