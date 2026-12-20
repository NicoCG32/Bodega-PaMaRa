import { useEffect, useState } from "react";
import { toast } from "sonner";
import { actions, clp, PRECIOS_INICIALES, useStore, type Precios } from "@/lib/store";
import { capturarVersiones } from "@/lib/cloudSync";
import { intentar } from "@/lib/registro-ui";
import { VersionesRegistro } from "./VersionesRegistro";

const CAMPOS: { k: keyof Precios; label: string; ayuda: string }[] = [
  { k: "ml20", label: "Perfumes · 20 ml", ayuda: "" },
  { k: "ml50", label: "Perfumes · 50 ml", ayuda: "" },
  { k: "ml100", label: "Perfumes · 100 ml", ayuda: "" },
  { k: "base", label: "Precio general", ayuda: "Ropa y cosmética sin precio propio" },
  {
    k: "recargoEncargo",
    label: "Recargo por encargo (+)",
    ayuda: "Se suma cuando no hay en repisa",
  },
  {
    k: "descuentoRemate",
    label: "Descuento de liquidación (−)",
    ayuda: "Se resta tras 30 días sin venderse",
  },
];

export function PreciosCard() {
  const { precios } = useStore();
  const actual = precios ?? PRECIOS_INICIALES;
  const [versiones, setVersiones] = useState(() => capturarVersiones("precios:tienda"));
  const [v, setV] = useState(() =>
    Object.fromEntries(CAMPOS.map((c) => [c.k, String(actual[c.k] ?? PRECIOS_INICIALES[c.k])])),
  );
  const [editado, setEditado] = useState(false);
  useEffect(() => {
    if (editado) return;
    setV(
      Object.fromEntries(CAMPOS.map((c) => [c.k, String(actual[c.k] ?? PRECIOS_INICIALES[c.k])])),
    );
    setVersiones(capturarVersiones("precios:tienda"));
  }, [actual, editado]);
  const num = (k: keyof Precios) => Number(v[k] ?? "");
  const base = num("base");
  return (
    <div className="space-y-3 rounded-3xl bg-card p-5 shadow-soft">
      <p className="text-xl font-bold">💲 Precios de la tienda</p>
      {CAMPOS.map((c) => (
        <label key={c.k} className="block">
          <span className="font-bold">{c.label}</span>
          <span className="block text-sm text-muted-foreground">{c.ayuda}</span>
          <input
            inputMode="numeric"
            value={v[c.k]}
            onChange={(e) => {
              setV({ ...v, [c.k]: e.target.value });
              setEditado(true);
            }}
            className="mt-1 h-14 w-full rounded-2xl border-2 border-input bg-background px-4 text-xl font-bold"
          />
        </label>
      ))}
      <p className="text-sm">
        Ejemplo con el precio general. Los recargos y descuentos también se aplican a cada envase.
      </p>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-secondary p-2">
          <p className="text-sm">🔥 Liquidación</p>
          <p className="font-bold">{clp(Math.max(0, base - num("descuentoRemate")))}</p>
        </div>
        <div className="rounded-2xl bg-secondary p-2">
          <p className="text-sm">📦 En repisa</p>
          <p className="font-bold">{clp(base)}</p>
        </div>
        <div className="rounded-2xl bg-secondary p-2">
          <p className="text-sm">✨ Encargo</p>
          <p className="font-bold">{clp(base + num("recargoEncargo"))}</p>
        </div>
      </div>
      <button
        onClick={() => {
          const ok = intentar(
            () =>
              actions.setPrecios(
                {
                  ml20: num("ml20"),
                  ml50: num("ml50"),
                  ml100: num("ml100"),
                  base,
                  recargoEncargo: num("recargoEncargo"),
                  descuentoRemate: num("descuentoRemate"),
                },
                versiones,
              ),
            "Precios guardados en este teléfono.",
          );
          if (ok) {
            setVersiones(capturarVersiones("precios:tienda"));
            setEditado(false);
          }
        }}
        className="h-14 w-full rounded-2xl bg-primary text-lg font-bold text-primary-foreground"
      >
        Guardar precios
      </button>
      <VersionesRegistro clave="precios:tienda" />
    </div>
  );
}
