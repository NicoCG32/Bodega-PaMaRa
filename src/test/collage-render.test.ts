import { afterEach, describe, expect, it, vi } from "vitest";
import { crearCollages } from "@/lib/collage-render";
import { MENSAJE_COLLAGE, perfumesParaCollage } from "@/lib/collage";
import { conCatalogo } from "@/lib/store";

afterEach(() => vi.unstubAllGlobals());

describe("Recursos de las imágenes para promociones", () => {
  it("limita a tres cargas simultáneas y cancela las pendientes sin crear archivos", async () => {
    const imagenes: Imagen[] = [];
    class Imagen {
      src = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        imagenes.push(this);
      }
    }
    vi.stubGlobal("Image", Imagen);
    const informar = vi.fn();
    const tarea = new AbortController();
    const resultado = crearCollages(
      perfumesParaCollage(conCatalogo([])).slice(0, 6),
      {
        titulo: "Selección",
        mensaje: MENSAJE_COLLAGE,
        mostrarPrecios: false,
        mostrarPresentaciones: true,
      },
      { signal: tarea.signal, informar },
    );
    const cancelada = expect(resultado).rejects.toMatchObject({ name: "AbortError" });
    expect(imagenes).toHaveLength(3);
    imagenes[0]!.onload!();
    await Promise.resolve();
    expect(imagenes).toHaveLength(4);
    expect(informar.mock.calls.at(-1)?.[0]).toMatch(/Cargando imágenes: 1 de/);
    tarea.abort();
    await cancelada;
    expect(imagenes.every((img) => img.src === "" && !img.onload && !img.onerror)).toBe(true);
  });
  it("rechaza un trabajo cancelado antes de iniciar cualquier descarga", async () => {
    const Imagen = vi.fn();
    vi.stubGlobal("Image", Imagen);
    const tarea = new AbortController();
    tarea.abort();
    await expect(
      crearCollages(
        perfumesParaCollage(conCatalogo([])).slice(0, 1),
        {
          titulo: "Selección",
          mensaje: MENSAJE_COLLAGE,
          mostrarPrecios: false,
          mostrarPresentaciones: false,
        },
        { signal: tarea.signal },
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(Imagen).not.toHaveBeenCalled();
  });
});
