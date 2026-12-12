import { createFileRoute } from "@tanstack/react-router";
import { CajaNegocio } from "@/components/CajaNegocio";
export const Route = createFileRoute("/bodega/caja")({
  head: () => ({ meta: [{ title: "Caja del negocio · PaMaRa AyN" }] }),
  component: CajaNegocio,
});
