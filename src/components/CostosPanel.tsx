import { etiquetaEnvase, opcionesEnvase, porFragancia } from "@/lib/envases";
import { useRef, useState } from "react";
import { actions, clp, useStore } from "@/lib/store";
import { capturarVersiones } from "@/lib/cloudSync";
import { campoRegistro, intentar } from "@/lib/registro-ui";
import { VersionesRegistro } from "./VersionesRegistro";

export function CostosPanel() {
  const { productos, costos = [] } = useStore();
  const [codigo, setCodigo] = useState("");
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold">Costos de referencia</h2>
      <p className="text-sm text-muted-foreground">
        Puedes registrar el costo de mercadería que ya tienes. Se propone al anotar ventas nuevas;
        cada venta conserva el costo que confirmaste.
      </p>
      <label className="block">
        Producto
        <select
          className={campoRegistro}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        >
          <option value="">Elige un producto</option>
          {[...porFragancia(productos).values()].flatMap(opcionesEnvase).map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {etiquetaEnvase(p.codigo)} · {p.inspiracion || p.nombre}
            </option>
          ))}
        </select>
      </label>
      {codigo && (
        <EditarCosto
          key={codigo}
          codigo={codigo}
          unitario={costos.find((c) => c.codigo === codigo)?.unitario}
        />
      )}
    </section>
  );
}
function EditarCosto({ codigo, unitario }: { codigo: string; unitario: number | undefined }) {
  const [valor, setValor] = useState(String(unitario ?? ""));
  const [motivo, setMotivo] = useState("");
  const [versiones, setVersiones] = useState(() => capturarVersiones(`costo:${codigo}`));
  const guardando = useRef(false);
  return (
    <form
      className="space-y-3"
      aria-label="Actualizar costo"
      onSubmit={(e) => {
        e.preventDefault();
        if (guardando.current) return;
        guardando.current = true;
        if (
          intentar(
            () =>
              actions.ejecutar(
                { tipo: "costo", costo: { codigo, unitario: Number(valor) }, motivo },
                versiones,
              ),
            "Costo guardado para próximas ventas.",
          )
        ) {
          setVersiones(capturarVersiones(`costo:${codigo}`));
          setMotivo("");
        }
        guardando.current = false;
      }}
    >
      <p className="text-sm">
        Referencia actual: {unitario === undefined ? "Desconocida" : clp(unitario)}
      </p>
      <label className="block">
        Costo por unidad
        <input
          required
          type="number"
          min={0}
          max={1_000_000_000}
          step={1}
          className={campoRegistro}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
      </label>
      <label className="block">
        Motivo
        <input
          required
          minLength={3}
          maxLength={500}
          className={campoRegistro}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Por ejemplo: costo de la mercadería inicial"
        />
      </label>
      <button className="min-h-12 rounded-xl bg-primary px-4 text-primary-foreground">
        Guardar costo
      </button>
      <VersionesRegistro clave={`costo:${codigo}`} />
    </form>
  );
}
