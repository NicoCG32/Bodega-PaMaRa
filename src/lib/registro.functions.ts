import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "./admin-middleware";
import { operacionSchema } from "./registro";
import { setResponseHeader } from "@tanstack/react-start/server";

export const leerBodega = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { leerRegistros } = await import("./registro-db.server");
    return JSON.stringify({
      registros: await leerRegistros(context.userId),
      fecha: new Date().toISOString(),
      gestion: 2,
    });
  });
export const respaldoAnteriorBodega = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { respaldoAnterior } = await import("./registro-db.server");
    return JSON.stringify(await respaldoAnterior(context.userId));
  });
export const guardarBodega = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator(operacionSchema)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { guardarOperacion } = await import("./registro-db.server");
    return JSON.stringify(
      await guardarOperacion(
        context.userId,
        data,
        typeof context.claims.email === "string" ? context.claims.email : undefined,
      ),
    );
  });
export const versionesBodega = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .inputValidator(
    z.object({
      clave: z
        .string()
        .regex(
          /^(producto|precios|cliente|venta|deuda|encargo|telefono|movimiento|compra|costo|caja):.+/,
        )
        .max(240),
      antes: z.number().int().positive().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { leerVersiones } = await import("./registro-db.server");
    return JSON.stringify(await leerVersiones(context.userId, data.clave, data.antes));
  });
