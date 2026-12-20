import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Sincronizador } from "@/lib/sincronizacion";
import { estadoDesdeRegistros, type Registro } from "@/lib/registro";
import { saldo } from "@/lib/store";

const conexion = vi.hoisted(() => ({ db: undefined as PGlite | undefined }));
type Respuesta = { data: Record<string, unknown>[]; error: null };
class Consulta implements PromiseLike<Respuesta> {
  private columnas = "*";
  private filtros: [string, unknown, string][] = [];
  private orden: string[] = [];
  private maximo = 100;
  constructor(private tabla: string) {}
  select(columnas: string) {
    this.columnas = columnas;
    return this;
  }
  eq(k: string, v: unknown) {
    this.filtros.push([k, v, "="]);
    return this;
  }
  lt(k: string, v: unknown) {
    this.filtros.push([k, v, "<"]);
    return this;
  }
  order(k: string, o: { ascending?: boolean }) {
    this.orden.push(k + (o.ascending === false ? " desc" : " asc"));
    return this;
  }
  limit(n: number) {
    this.maximo = n;
    return this;
  }
  async ejecutar(): Promise<Respuesta> {
    const where = this.filtros.map(([k, _v, op], i) => `${k} ${op} $${i + 1}`).join(" and ");
    const sql = `select ${this.columnas} from public.${this.tabla}${where ? ` where ${where}` : ""}${this.orden.length ? ` order by ${this.orden.join(", ")}` : ""} limit ${this.maximo}`;
    return {
      data: (
        await conexion.db!.query<Record<string, unknown>>(
          sql,
          this.filtros.map(([, v]) => v),
        )
      ).rows,
      error: null,
    };
  }
  async maybeSingle() {
    const r = await this.ejecutar();
    return { data: r.data[0] ?? null, error: null };
  }
  then<T1 = Respuesta, T2 = never>(
    ok?: ((r: Respuesta) => T1 | PromiseLike<T1>) | null,
    error?: ((e: unknown) => T2 | PromiseLike<T2>) | null,
  ) {
    return this.ejecutar().then(ok, error);
  }
}
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (tabla: string) => new Consulta(tabla),
    rpc: async (nombre: string, args: Record<string, unknown>) => {
      const firmas: Record<string, string[]> = {
        pamara_preparar_registro: [],
        pamara_leer_registros: ["_usuario"],
        pamara_resultado_operacion: ["_usuario", "_solicitud"],
        pamara_guardar_operacion: ["_usuario", "_solicitud", "_cambios", "_motivo", "_autor"],
      };
      const keys = firmas[nombre];
      if (!keys) throw new Error("RPC no esperado en la prueba");
      try {
        const valores = keys.map((k) =>
          k === "_solicitud" || k === "_cambios" ? JSON.stringify(args[k]) : (args[k] ?? null),
        );
        const rows = (
          await conexion.db!.query<{ resultado: unknown }>(
            `select public.${nombre}(${keys.map((_, i) => `$${i + 1}`).join(",")}) resultado`,
            valores,
          )
        ).rows;
        return { data: rows[0]!.resultado, error: null };
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
      }
    },
  },
}));
import { guardarOperacion, leerRegistros, leerVersiones } from "@/lib/registro-db.server";
const usuario = "20000000-0000-0000-0000-000000000001";
const otra = "20000000-0000-0000-0000-000000000002";
const fecha = "2026-12-03T15:00:00.000Z";
let ventaId: string;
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
function dispositivo() {
  let vista: Registro[] = [];
  const motor = new Sincronizador(
    usuario,
    almacen(),
    {
      leer: async () => ({ registros: await leerRegistros(usuario), fecha }),
      guardar: (op) => guardarOperacion(usuario, op, "duena@example.test"),
    },
    (r) => {
      vista = r;
    },
    () => fecha,
  );
  return { motor, estado: () => estadoDesdeRegistros(vista) };
}
beforeAll(async () => {
  conexion.db = new PGlite();
  await conexion.db
    .exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin'); CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
    INSERT INTO public.user_roles VALUES ('${usuario}','admin'),('${otra}','admin');
    CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE public.productos(codigo text PRIMARY KEY,data jsonb,en_boutique boolean DEFAULT true,updated_at timestamptz DEFAULT now());
    CREATE TABLE public.ajustes_tienda(id integer PRIMARY KEY,precios jsonb,updated_at timestamptz DEFAULT now());
    CREATE TABLE public.backups(user_id uuid PRIMARY KEY,data jsonb,updated_at timestamptz DEFAULT now());
    INSERT INTO public.productos(codigo,data) VALUES ('H-01','{"codigo":"H-01","nombre":"Perfume","stock":5}');`);
  await conexion.db.exec(
    await readFile(resolve("drizzle/migrations/0009_registro_versionado.sql"), "utf8"),
  );
  await conexion.db.exec(
    await readFile(resolve("drizzle/migrations/0011_compras_y_costos.sql"), "utf8"),
  );
}, 30000);
afterAll(async () => conexion.db?.close());
describe.sequential("Pantalla lógica → servicio real → transacción PostgreSQL → estado", () => {
  it("guarda compras y costos en la cuenta, con una sola confirmación al reintentar", async () => {
    const d = dispositivo();
    await d.motor.sincronizar();
    const id = d.motor.registrar({
      tipo: "compra",
      lineas: [{ codigo: "M-01", nombre: "Perfume nuevo", cantidad: 3, costo: 5000 }],
      fecha: "2026-12-03",
      proveedor: "Proveedor",
      nota: "",
      sumarStock: true,
      referenciaCostos: true,
    });
    const op = d.motor.cola()[0]!.operacion;
    await d.motor.sincronizar();
    expect(d.motor.cola()).toHaveLength(0);
    expect(d.estado().compras![0]?.total).toBe(15000);
    expect(d.estado().costos![0]?.unitario).toBe(5000);
    await guardarOperacion(usuario, op);
    expect(
      estadoDesdeRegistros(await leerRegistros(usuario)).productos.find((p) => p.codigo === "M-01")
        ?.stock,
    ).toBe(3);
    expect(
      (await leerRegistros(otra)).some(
        (r) => r.clave === `compra:${id}` || r.clave === "costo:M-01",
      ),
    ).toBe(false);
    expect(await leerVersiones(usuario, `compra:${id}`)).toHaveLength(1);
    const publico = await conexion.db!.query<{ data: Record<string, unknown> }>(
      "select data from public.productos where codigo='M-01'",
    );
    expect(publico.rows[0]!.data).not.toHaveProperty("costo");
  });
  it("registra la venta completa y devuelve sus efectos al dispositivo", async () => {
    const d = dispositivo();
    await d.motor.sincronizar();
    ventaId = d.motor.registrar({
      tipo: "venta",
      cliente: { id: "cliente-ana", nombre: "Ana" },
      lineas: [{ codigo: "H-01", nombre: "Perfume", cantidad: 2, precio: 17000 }],
      abonoInicial: 5000,
      cuotas: [],
    });
    await d.motor.sincronizar();
    expect(d.motor.cola()).toHaveLength(0);
    expect(d.estado().productos[0]!.stock).toBe(3);
    expect(saldo(d.estado().deudas[0]!)).toBe(29000);
    const producto = await conexion.db!.query<{ stock: number }>(
      "select (data->>'stock')::int stock from public.productos where codigo='H-01'",
    );
    expect(producto.rows[0]!.stock).toBe(3);
    const versiones = await leerVersiones(usuario, `deuda:${ventaId}`);
    expect(versiones[0]!.autor).toBe("duena@example.test");
    expect((await leerRegistros(otra)).some((r) => r.clave === `deuda:${ventaId}`)).toBe(false);
  });
  it("un reintento tras perder la respuesta usa el resultado ya confirmado", async () => {
    let perder = true;
    const motor = new Sincronizador(
      usuario,
      almacen(),
      {
        leer: async () => ({ registros: await leerRegistros(usuario), fecha }),
        guardar: async (op) => {
          const r = await guardarOperacion(usuario, op);
          if (perder) {
            perder = false;
            throw new Error("Respuesta perdida");
          }
          return r;
        },
      },
      () => {},
      () => fecha,
    );
    await motor.sincronizar();
    const id = motor.registrar({
      tipo: "stock",
      codigo: "H-01",
      delta: 1,
      motivo: "Llegada de una unidad",
    });
    await motor.sincronizar();
    expect(motor.cola()).toHaveLength(1);
    await motor.sincronizar();
    expect(motor.cola()).toHaveLength(0);
    expect(estadoDesdeRegistros(await leerRegistros(usuario)).productos[0]!.stock).toBe(4);
    expect(
      (await conexion.db!.query("select * from public.bodega_operaciones where id=$1", [id])).rows,
    ).toHaveLength(1);
  });
  it("dos abonos simultáneos se revisan y ambos quedan sin sobrescribirse", async () => {
    const uno = dispositivo(),
      dos = dispositivo();
    await uno.motor.sincronizar();
    await dos.motor.sincronizar();
    uno.motor.registrar({ tipo: "abono", deudaId: ventaId, monto: 1000 });
    dos.motor.registrar({ tipo: "abono", deudaId: ventaId, monto: 2000 });
    await uno.motor.sincronizar();
    await dos.motor.sincronizar();
    expect(dos.motor.cola()[0]!.estado).toBe("conflicto");
    await dos.motor.revisar(dos.motor.cola()[0]!.operacion.id, "reintentar");
    expect(saldo(dos.estado().deudas[0]!)).toBe(26000);
    expect(dos.estado().deudas[0]!.abonos).toHaveLength(3);
    expect(await leerVersiones(usuario, `deuda:${ventaId}`)).toHaveLength(3);
  });
  it("F25 descuenta solo el envase vendido en bodega y vitrina, incluso al reintentar", async () => {
    const d = dispositivo();
    await d.motor.sincronizar();
    d.motor.registrar({ tipo: "stock", codigo: "M-25", delta: 2, motivo: "Ingreso inicial" });
    d.motor.registrar({ tipo: "stock", codigo: "F-25 50 ml", delta: 4, motivo: "Ingreso inicial" });
    await d.motor.sincronizar();
    const id = d.motor.registrar({
      tipo: "venta",
      cliente: { id: "mostrador:prueba", nombre: "Venta de mostrador" },
      lineas: [{ codigo: "F25", nombre: "Burberry Her", cantidad: 1, precio: 17000 }],
      abonoInicial: 17000,
      cuotas: [],
    });
    const op = d.motor.cola()[0]!.operacion;
    await d.motor.sincronizar();
    expect(d.motor.cola()).toHaveLength(0);
    await guardarOperacion(usuario, op);
    const s = estadoDesdeRegistros(await leerRegistros(usuario));
    expect(s.productos.find((p) => p.codigo === "M-25")?.stock).toBe(1);
    expect(s.productos.find((p) => p.codigo === "M-25-50ML")?.stock).toBe(4);
    expect(s.movimientos?.filter((m) => m.ventaId === id)).toHaveLength(1);
    expect(s.clientes?.some((c) => c.id === "mostrador:prueba")).toBe(false);
    expect(saldo(s.deudas.find((d) => d.ventaId === id)!)).toBe(0);
    const result = await conexion.db!.query(
      "select codigo, (data->>'stock')::int stock from public.productos where codigo like 'M-25%' order by codigo",
    );
    expect(result.rows).toEqual([
      { codigo: "M-25", stock: 1 },
      { codigo: "M-25-50ML", stock: 4 },
    ]);
  });
});
