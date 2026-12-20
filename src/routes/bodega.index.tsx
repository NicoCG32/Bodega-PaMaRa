import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  HandCoins,
  ImagePlus,
  PackagePlus,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import "@/collage.css";
import { VoiceCapture } from "@/components/VoiceCapture";
import { BodegaCapture } from "@/components/BodegaCapture";
import { VentaForm } from "@/components/VentaForm";
import { HoyPanel } from "@/components/HoyPanel";

export const Route = createFileRoute("/bodega/")({
  head: () => ({
    meta: [
      { title: "PaMaRa Vault · ¿Qué pasó recién?" },
      {
        name: "description",
        content: "Anota ventas, fiados y mercadería de PaMaRa AyN en un toque.",
      },
      { property: "og:title", content: "PaMaRa Vault · ¿Qué pasó recién?" },
      { property: "og:description", content: "Anota ventas, fiados y mercadería en un toque." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Paso = null | "venta" | "fiado" | "mercaderia";

const ACCIONES = [
  {
    id: "venta",
    icon: ShoppingBag,
    titulo: "Hice una venta",
    ayuda: "Ej: “Vendí un F25 de 100 ml”",
  },
  {
    id: "fiado",
    icon: HandCoins,
    titulo: "Fiado o abono",
    ayuda: "Ej: “Ana llevó F-02, abonó 5 mil”",
  },
  {
    id: "mercaderia",
    icon: PackagePlus,
    titulo: "Llegó mercadería",
    ayuda: "Ej: “H-15, F-25, F-61 de 20 ml”",
  },
] as const;

function Index() {
  const [paso, setPaso] = useState<Paso>(null);

  if (paso) {
    const a = ACCIONES.find((x) => x.id === paso)!;
    return (
      <div className="space-y-5">
        <button
          onClick={() => setPaso(null)}
          className="flex h-14 items-center gap-2 rounded-2xl bg-secondary px-5 text-lg font-bold"
        >
          <ArrowLeft className="size-6" /> Volver
        </button>
        <div>
          <h2 className="text-3xl font-semibold">{a.titulo}</h2>
          <p className="mt-1 text-lg text-muted-foreground">Toca el micrófono y dilo. {a.ayuda}</p>
        </div>
        {paso === "mercaderia" ? (
          <BodegaCapture />
        ) : paso === "venta" ? (
          <>
            <VentaForm onListo={() => setPaso(null)} />
            <details className="rounded-2xl bg-card p-4">
              <summary className="min-h-11 font-semibold">Prefiero dictar la venta</summary>
              <VoiceCapture />
            </details>
          </>
        ) : (
          <>
            <VentaForm onListo={() => setPaso(null)} borrador={{ abono: 0 }} />
            <details className="rounded-2xl bg-card p-4">
              <summary className="min-h-11 font-semibold">Dictar fiado o abono</summary>
              <VoiceCapture />
            </details>
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="bodega-intro">
        <p className="eyebrow">El día a día de tu negocio</p>
        <h1>Hola, ¿qué pasó hoy?</h1>
        <p>Tu negocio en orden, un movimiento a la vez.</p>
      </div>
      <h2 className="mb-4 text-2xl font-semibold">Anotar un movimiento</h2>
      <div className="bodega-actions">
        {ACCIONES.map(({ id, icon: Icon, titulo, ayuda }) => (
          <button key={id} onClick={() => setPaso(id)} className="bodega-action">
            <span className="bodega-action-icon">
              <Icon />
            </span>
            <span>
              <strong>{titulo}</strong>
              <small>{ayuda}</small>
            </span>
            <ArrowUpRight className="action-arrow" aria-hidden="true" />
          </button>
        ))}
      </div>
      <HoyPanel />
      <Link to="/bodega/promociones" className="collage-entry">
        <ImagePlus size={30} aria-hidden="true" />
        <span>
          <strong>Crear un collage</strong>
          <small>Elige perfumes y prepara imágenes para tus redes.</small>
        </span>
        <ArrowUpRight size={22} aria-hidden="true" />
      </Link>
      <Link to="/bodega/resumen" className="collage-entry">
        <Wallet size={30} aria-hidden="true" />
        <span>
          <strong>Resumen del negocio</strong>
          <small>Ventas, cobros, saldo y margen estimado por período.</small>
        </span>
        <ArrowUpRight size={22} aria-hidden="true" />
      </Link>
      <Link to="/bodega/compras" className="collage-entry">
        <PackagePlus size={30} aria-hidden="true" />
        <span>
          <strong>Compras y costos</strong>
          <small>Registra la mercadería y el costo para próximas ventas.</small>
        </span>
        <ArrowUpRight size={22} aria-hidden="true" />
      </Link>
      <Link to="/bodega/historial" className="collage-entry">
        <Wallet size={30} aria-hidden="true" />
        <span>
          <strong>Historial y versiones</strong>
          <small>Revisa ventas, pagos y movimientos; recupera versiones anteriores.</small>
        </span>
        <ArrowUpRight size={22} aria-hidden="true" />
      </Link>
    </div>
  );
}
