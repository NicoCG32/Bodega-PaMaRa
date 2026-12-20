import { describe, expect, it } from "vitest";
import {
  codigoPerfume,
  etiquetaEnvase,
  opcionesEnvase,
  volumen,
  porFragancia,
} from "@/lib/envases";
import { precioVenta, PRECIOS_INICIALES } from "@/lib/store";
import { aplicarComando, estadoDesdeRegistros } from "@/lib/registro";
import { aPublico, catalogoConEnvases, mensajePedido, totalBolsa } from "@/lib/boutique";

describe("Envases por fragancia", () => {
  const original = { codigo: "M-25", nombre: "Burberry Her", stock: 3 };
  it("respeta las claves y el stock anteriores incluso para F61", () => {
    for (const codigo of [
      "F25",
      "F-25",
      "efe guion 25",
      "efe veinticinco",
      "M-25",
      "F 25 de 100 ml",
    ])
      expect(codigoPerfume(codigo)).toBe("M-25");
    expect(codigoPerfume("efe sesenta y uno")).toBe("M-61");
    expect(codigoPerfume("F61 20ml")).toBe("M-61");
    expect(codigoPerfume("F61 100 ml")).toBe("M-61-100ML");
    expect(volumen("M-61")).toBe(20);
    expect(etiquetaEnvase("M-61-100ML")).toBe("F-61 · 100 ml");
    expect(opcionesEnvase([original]).map((p) => p.stock)).toEqual([0, 0, 3]);
    expect(opcionesEnvase([{ ...original, codigo: "M-61" }]).map((p) => p.stock)).toEqual([
      3, 0, 0,
    ]);
    expect(opcionesEnvase([original]).map((p) => precioVenta({ ...p, stock: 1 }).precio)).toEqual([
      7000, 12000, 17000,
    ]);
    expect(
      precioVenta({ ...original, codigo: "M-61" }, { ...PRECIOS_INICIALES, ml20: 8100 }).precio,
    ).toBe(8100);
  });
  it("mantiene una ficha, disponibilidad por tamaño y líneas de pedido distintas", () => {
    const items = aPublico(catalogoConEnvases([original], new Set()));
    expect(porFragancia(items).size).toBe(1);
    expect(items).toHaveLength(3);
    const bolsa = items.map((item) => ({ item, cantidad: 1 }));
    expect(totalBolsa(bolsa)).toBe(17000 + 14000 + 9000);
    const mensaje = mensajePedido(bolsa, "Calama");
    for (const ml of [20, 50, 100]) expect(mensaje).toContain("F-25 · " + ml + " ml");
    expect(mensaje).not.toContain("M-25");
    expect(catalogoConEnvases([original], new Set(["M-25"]))).toHaveLength(0);
    expect(catalogoConEnvases([original], new Set(["M-25-50ML"]))).toHaveLength(2);
  });
  it("reclasifica una entrada errónea de ropa sin duplicar ni vender", () => {
    const registros = [
      {
        clave: "producto:O-error",
        revision: 1,
        eliminado: false,
        datos: { codigo: "O-error", nombre: "F25", tipo: "otro", stock: 2 },
      },
      { clave: "producto:M-25", revision: 1, eliminado: false, datos: original },
    ];
    const op = { id: "traslado", fecha: "2026-12-03T15:00:00Z" };
    const comando = {
      tipo: "asignarEnvase" as const,
      origen: "O-error",
      destino: "M-25",
      cantidad: 2,
    };
    const s = estadoDesdeRegistros(aplicarComando(registros, comando, op));
    expect(s.productos.map((x) => x.stock)).toEqual([0, 5]);
    expect(s.ventas).toHaveLength(0);
    expect(s.movimientos?.map((m) => m.delta)).toEqual([-2, 2]);
    expect(() => aplicarComando(registros, { ...comando, cantidad: 3 }, op)).toThrow();
    expect(() => aplicarComando(registros, { ...comando, destino: "M-26" }, op)).toThrow();
  });
});
