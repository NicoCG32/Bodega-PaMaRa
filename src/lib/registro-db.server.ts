import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  ambitoRegistro,
  aplicarComando,
  tituloComando,
  type Registro,
  type Operacion,
  type VersionRegistro,
} from "./registro";

type Tabla<R> = { Row: R; Insert: Partial<R>; Update: Partial<R>; Relationships: [] };
type Row = Registro & { ambito: string; updated_at: string };
type VersionRow = VersionRegistro & { ambito: string };
type DB = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: Database["public"]["Tables"] & {
      bodega_registros: Tabla<Row>;
      bodega_versiones: Tabla<VersionRow>;
      bodega_respaldos_anteriores: Tabla<{ usuario: string; datos: Json; fecha: string }>;
    };
    Functions: Database["public"]["Functions"] & {
      pamara_preparar_registro: { Args: Record<string, never>; Returns: undefined };
      pamara_leer_registros: { Args: { _usuario: string }; Returns: Json };
      pamara_resultado_operacion: { Args: { _usuario: string; _solicitud: Json }; Returns: Json };
      pamara_guardar_operacion: {
        Args: {
          _usuario: string;
          _solicitud: Json;
          _cambios: Json;
          _motivo: string;
          _autor?: string;
        };
        Returns: Json;
      };
    };
  };
};
const db = supabaseAdmin as unknown as SupabaseClient<DB>;
const json = (v: unknown): Json => JSON.parse(JSON.stringify(v)) as Json;
export type ResultadoRegistro =
  | { ok: true; registros: Registro[]; fecha: string }
  | {
      ok: false;
      conflictos: { clave: string; esperada: number; actual: number }[];
      mensaje?: string;
    };
let preparado: Promise<void> | undefined;
async function preparar() {
  preparado ??= (async () => {
    const { error } = await db.rpc("pamara_preparar_registro", {});
    if (error)
      throw new Error(
        "No se pudo preparar la sincronización. Conserva los datos del teléfono y vuelve a intentar.",
      );
  })().catch((e) => {
    preparado = undefined;
    throw e;
  });
  return preparado;
}
export async function leerRegistros(usuario: string): Promise<Registro[]> {
  await preparar();
  const { data, error } = await db.rpc("pamara_leer_registros", { _usuario: usuario });
  if (error || !Array.isArray(data))
    throw new Error("No se pudo leer la cuenta. Los cambios de este teléfono siguen guardados.");
  return data as unknown as Registro[];
}
export async function respaldoAnterior(usuario: string) {
  const { data, error } = await db
    .from("bodega_respaldos_anteriores")
    .select("datos,fecha")
    .eq("usuario", usuario)
    .maybeSingle();
  if (error) throw new Error("No se pudo consultar el respaldo anterior.");
  return data;
}
export async function guardarOperacion(
  usuario: string,
  op: Operacion,
  autor?: string,
): Promise<ResultadoRegistro> {
  await preparar();
  const solicitud = json(op);
  const { data: previa, error: errorPrevia } = await db.rpc("pamara_resultado_operacion", {
    _usuario: usuario,
    _solicitud: solicitud,
  });
  if (errorPrevia) {
    if (/identificador de operación reutilizado/i.test(errorPrevia.message))
      return {
        ok: false,
        conflictos: [],
        mensaje:
          "Este identificador ya fue usado con otros datos. Revisa el historial y descarta este intento antes de crear otro.",
      };
    throw new Error("No se pudo comprobar la operación. Reintenta con el mismo registro.");
  }
  if (previa) return previa as unknown as ResultadoRegistro;
  const registros = await leerRegistros(usuario);
  const porClave = new Map(registros.map((r) => [r.clave, r]));
  const conflictos = Object.entries(op.versiones).flatMap(([clave, esperada]) => {
    const actual = porClave.get(clave)?.revision ?? 0;
    return actual === esperada ? [] : [{ clave, esperada, actual }];
  });
  if (conflictos.length) return { ok: false, conflictos };
  let comando = op.comando;
  if (comando.tipo === "restaurar") {
    const { data, error } = await db
      .from("bodega_versiones")
      .select("datos")
      .eq("ambito", ambitoRegistro(comando.clave, usuario))
      .eq("clave", comando.clave)
      .eq("revision", comando.revision)
      .maybeSingle();
    if (error || !data) throw new Error("No se encontró esa versión de tu cuenta.");
    comando = { ...comando, datos: data.datos };
  }
  let cambios;
  try {
    cambios = aplicarComando(registros, comando, op);
  } catch (e) {
    return {
      ok: false,
      conflictos: [],
      mensaje: e instanceof Error ? e.message : "Revisa los datos de la operación.",
    };
  }
  for (const c of cambios) {
    if (op.versiones[c.clave] !== c.anterior)
      conflictos.push({ clave: c.clave, esperada: op.versiones[c.clave] ?? 0, actual: c.anterior });
  }
  if (conflictos.length) return { ok: false, conflictos };
  const motivo =
    comando.tipo === "restaurar"
      ? `Recuperar versión ${comando.revision}`
      : "motivo" in comando && comando.motivo
        ? comando.motivo
        : tituloComando(comando);
  const { data, error } = await db.rpc("pamara_guardar_operacion", {
    _usuario: usuario,
    _solicitud: solicitud,
    _cambios: json(cambios),
    _motivo: motivo,
    ...(autor ? { _autor: autor } : {}),
  });
  if (error || !data)
    throw new Error(
      "No se pudo confirmar el guardado. La operación se conserva para reintentar sin duplicarla.",
    );
  return data as unknown as ResultadoRegistro;
}
export async function leerVersiones(
  usuario: string,
  clave: string,
  antes?: number,
): Promise<VersionRegistro[]> {
  await preparar();
  let query = db
    .from("bodega_versiones")
    .select("clave, revision, datos, eliminado, fecha, actor, autor, motivo, operacion")
    .eq("ambito", ambitoRegistro(clave, usuario))
    .eq("clave", clave)
    .order("revision", { ascending: false })
    .limit(30);
  if (antes) query = query.lt("revision", antes);
  const { data, error } = await query;
  if (error) throw new Error("No se pudieron consultar las versiones.");
  return data;
}
