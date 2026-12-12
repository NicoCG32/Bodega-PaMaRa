import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const usuario = "00000000-0000-0000-0000-000000000011";
const otra = "00000000-0000-0000-0000-000000000012";
let db: PGlite;
const operacion = (id: string) => ({
  id,
  comando: { tipo: "stock" },
  fecha: "2026-12-03T12:00:00Z",
  versiones: {},
});
const cambio = (clave: string, anterior: number, datos: unknown) => ({
  clave,
  anterior,
  revision: anterior + 1,
  datos,
  eliminado: false,
});
async function guardar(id: string, cambios: unknown[]) {
  return (
    await db.query<{ resultado: { ok: boolean; registros?: unknown[] } }>(
      "select public.pamara_guardar_operacion($1, $2, $3, 'Prueba de operación') resultado",
      [usuario, JSON.stringify(operacion(id)), JSON.stringify(cambios)],
    )
  ).rows[0]!.resultado;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES ('${usuario}','admin'), ('${otra}','admin');
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT _user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
    CREATE TABLE public.productos(codigo text PRIMARY KEY, data jsonb, en_boutique boolean DEFAULT true, updated_at timestamptz DEFAULT now());
    CREATE TABLE public.ajustes_tienda(id integer PRIMARY KEY, precios jsonb, updated_at timestamptz DEFAULT now());
    CREATE TABLE public.backups(user_id uuid PRIMARY KEY, data jsonb, updated_at timestamptz DEFAULT now());
    INSERT INTO public.productos(codigo,data) VALUES ('H-01','{"codigo":"H-01","stock":5,"nombre":"Perfume"}');
    INSERT INTO public.backups(user_id,data) VALUES ('${usuario}','{"deudas":[{"id":"anterior","cliente":"Ana","total":17000,"abonos":[],"cuotas":[],"creada":"2026-12-01","codigo":"H-01"}],"encargos":[],"telefonos":{"ana":"123"}}');
    GRANT SELECT ON public.user_roles TO service_role;
    GRANT ALL ON public.productos,public.ajustes_tienda,public.backups TO service_role;
    GRANT SELECT,INSERT,UPDATE,DELETE ON public.productos,public.backups TO authenticated;
    GRANT USAGE ON SCHEMA auth TO authenticated;
  `);
  await db.exec(await readFile(resolve("drizzle/migrations/0009_registro_versionado.sql"), "utf8"));
  await db.exec(await readFile(resolve("drizzle/migrations/0011_compras_y_costos.sql"), "utf8"));
  await db.exec(await readFile(resolve("drizzle/migrations/0013_caja_versionada.sql"), "utf8"));
}, 30000);
afterAll(async () => db?.close());
describe.sequential("Registro transaccional SQL", () => {
  it("instala sin impedir escrituras de la aplicación anterior", async () => {
    await db.exec(
      "SET ROLE authenticated; UPDATE public.productos SET data = data WHERE codigo='H-01'; RESET ROLE;",
    );
  });
  it("conserva el respaldo y crea versiones al activar", async () => {
    await db.exec("SET ROLE service_role; SELECT public.pamara_preparar_registro(); RESET ROLE;");
    expect((await db.query("select * from public.backups")).rows).toHaveLength(1);
    expect(
      (await db.query("select * from public.bodega_versiones where clave='deuda:anterior'")).rows,
    ).toHaveLength(1);
    await db.exec("SELECT public.pamara_preparar_registro();");
    expect(
      (await db.query("select * from public.bodega_versiones where clave='deuda:anterior'")).rows,
    ).toHaveLength(1);
  });
  it("guarda inventario, cuenta y versiones en una sola operación", async () => {
    const r = await guardar("10000000-0000-0000-0000-000000000001", [
      cambio("producto:H-01", 1, { codigo: "H-01", stock: 4 }),
      cambio("deuda:nueva", 0, { id: "nueva", total: 17000, abonos: [], cuotas: [] }),
    ]);
    expect(r.ok).toBe(true);
    expect(
      (
        await db.query<{ n: number }>(
          "select (data->>'stock')::int n from public.productos where codigo='H-01'",
        )
      ).rows[0]!.n,
    ).toBe(4);
    expect(
      (await db.query("select * from public.bodega_registros where clave='deuda:nueva'")).rows,
    ).toHaveLength(1);
  });
  it("un reintento no repite efectos ni versiones", async () => {
    const r = await guardar("10000000-0000-0000-0000-000000000001", [
      cambio("producto:H-01", 1, { codigo: "H-01", stock: 4 }),
      cambio("deuda:nueva", 0, { id: "nueva", total: 17000, abonos: [], cuotas: [] }),
    ]);
    expect(r.ok).toBe(true);
    expect(
      (await db.query("select * from public.bodega_versiones where clave='producto:H-01'")).rows,
    ).toHaveLength(2);
  });
  it("detecta revisión antigua sin guardar ninguno de los efectos", async () => {
    const r = await guardar("10000000-0000-0000-0000-000000000002", [
      cambio("producto:H-01", 1, { codigo: "H-01", stock: 3 }),
      cambio("deuda:no-crear", 0, { total: 17000 }),
    ]);
    expect(r.ok).toBe(false);
    expect(
      (await db.query("select * from public.bodega_registros where clave='deuda:no-crear'")).rows,
    ).toHaveLength(0);
  });
  it("un error de una proyección revierte todo el movimiento", async () => {
    await db.exec(
      "CREATE FUNCTION public.fallo_prueba() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fallo de prueba'; END $$; CREATE TRIGGER fallo BEFORE INSERT OR UPDATE ON public.ajustes_tienda FOR EACH ROW EXECUTE FUNCTION public.fallo_prueba();",
    );
    await expect(
      guardar("10000000-0000-0000-0000-000000000003", [
        cambio("producto:H-01", 2, { codigo: "H-01", stock: 1 }),
        cambio("precios:tienda", 0, { base: 1000 }),
      ]),
    ).rejects.toThrow("fallo de prueba");
    expect(
      (
        await db.query<{ revision: number }>(
          "select revision from public.bodega_registros where clave='producto:H-01'",
        )
      ).rows[0]!.revision,
    ).toBe(2);
    await db.exec(
      "DROP TRIGGER fallo ON public.ajustes_tienda; DROP FUNCTION public.fallo_prueba();",
    );
  });
  it("impide sobrescrituras desde aplicaciones anteriores", async () => {
    await expect(
      db.exec("SET ROLE authenticated; UPDATE public.productos SET data='{}';"),
    ).rejects.toThrow();
    await db.exec("RESET ROLE;");
  });
  it("guarda compras y costos fuera de las proyecciones públicas", async () => {
    const r = await guardar("10000000-0000-0000-0000-000000000004", [
      cambio("compra:nueva", 0, {
        id: "nueva",
        total: 6000,
        fecha: "2026-12-03",
        lineas: [{ codigo: "H-01", cantidad: 1, costo: 6000 }],
      }),
      cambio("costo:H-01", 0, { codigo: "H-01", unitario: 6000, fecha: "2026-12-03T15:00:00Z" }),
    ]);
    expect(r.ok).toBe(true);
    expect(
      (
        await db.query(
          "select * from public.bodega_registros where clave like 'costo:%' or clave like 'compra:%' or clave like 'caja:%'",
        )
      ).rows,
    ).toHaveLength(2);
    expect(
      (
        await db.query<{ data: Record<string, unknown> }>(
          "select data from public.productos where codigo='H-01'",
        )
      ).rows[0]!.data,
    ).not.toHaveProperty("costo");
  });
  it("registra caja privada con idempotencia y rechaza una revisión antigua", async () => {
    const id = "10000000-0000-0000-0000-000000000091";
    const c = cambio("caja:salida", 0, {
      id: "salida",
      monto: 2000,
      sentido: "salida",
      medio: "efectivo",
    });
    expect((await guardar(id, [c])).ok).toBe(true);
    expect((await guardar(id, [c])).ok).toBe(true);
    expect(
      (await db.query("select * from public.bodega_versiones where clave='caja:salida'")).rows,
    ).toHaveLength(1);
    expect((await guardar("10000000-0000-0000-0000-000000000092", [c])).ok).toBe(false);
    expect(
      (
        await db.query<{ ambito: string }>(
          "select ambito from public.bodega_registros where clave='caja:salida'",
        )
      ).rows[0]?.ambito,
    ).toBe(usuario);
  });
  it("protege registros privados, historial y RPC privilegiado", async () => {
    await db.exec(`SET request.jwt.claim.sub='${otra}'; SET ROLE authenticated;`);
    expect(
      (await db.query("select * from public.bodega_registros where clave like 'deuda:%'")).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query(
          "select * from public.bodega_registros where clave like 'costo:%' or clave like 'compra:%'",
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (await db.query("select * from public.bodega_registros where ambito='tienda'")).rows.length,
    ).toBeGreaterThan(0);
    await expect(db.exec("delete from public.bodega_versiones")).rejects.toThrow();
    await expect(db.exec("select public.pamara_preparar_registro()")).rejects.toThrow();
    expect(
      (
        await db.query<{ permitido: boolean }>(
          "select has_function_privilege('authenticated','public.pamara_guardar_operacion(uuid,jsonb,jsonb,text,text)','EXECUTE') permitido",
        )
      ).rows[0]!.permitido,
    ).toBe(false);
    await db.exec("RESET ROLE; SET ROLE anon;");
    await expect(db.exec("select * from public.bodega_registros")).rejects.toThrow();
    await db.exec("RESET ROLE;");
  });
});
