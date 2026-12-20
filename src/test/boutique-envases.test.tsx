import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { aPublico, catalogoConEnvases } from "@/lib/boutique";
import { Route } from "@/routes/index";

const navegar = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useSearch: () => ({}),
    useNavigate: () => navegar,
  }),
  Link: () => null,
}));
vi.mock("@/lib/boutique.functions", () => ({ catalogoPublico: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  useSuspenseQuery: () => ({
    data: aPublico(
      catalogoConEnvases(
        [
          { codigo: "M-25", nombre: "Burberry Her", stock: 3 },
          { codigo: "H-25", nombre: "212 VIP Men", stock: 1 },
        ],
        new Set(),
      ),
    ),
  }),
}));

afterEach(cleanup);
it("busca F25, alterna volumen, conserva la lista y abre el enlace de ese tamaño", () => {
  const Tienda = Route.options.component!;
  render(<Tienda />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "F25" } });
  expect(screen.getAllByRole("group", { name: /Tamaño de/ })).toHaveLength(1);
  expect(screen.getByText("$17.000")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Agregar Burberry Her a mi lista" }));
  fireEvent.click(screen.getByRole("button", { name: "50 ml" }));
  expect(screen.getByText("$14.000")).toBeVisible();
  expect(screen.getByText("A pedido", { selector: "span" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Agregar Burberry Her a mi lista" }));
  expect(screen.getByText(/2 productos · \$31.000/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Ver Burberry Her" }));
  expect(navegar).toHaveBeenCalledWith(expect.objectContaining({ search: { p: "F-25 50 ml" } }));
});
