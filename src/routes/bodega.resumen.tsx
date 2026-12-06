import { createFileRoute } from "@tanstack/react-router";
import { ResumenNegocio } from "@/components/ResumenNegocio";

export const Route = createFileRoute("/bodega/resumen")({
  head: () => ({ meta: [{ title: "Resumen del negocio · PaMaRa AyN" }] }),
  component: ResumenNegocio,
});
