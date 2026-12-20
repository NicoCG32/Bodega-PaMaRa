import { etiquetaEnvase } from "@/lib/envases";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { ResumenGestion } from "@/lib/gestion";
import type { resumenCaja } from "@/lib/gestion-diaria";
import { htmlInformeGestion, informeGestion } from "@/lib/informe-gestion";
import { descargarTexto } from "@/lib/registro-ui";
import "@/gestion-diaria.css";
const boton =
  "min-h-12 rounded-xl border border-border bg-card px-4 py-2 font-semibold disabled:opacity-50";
export function CompartirGestion({
  resumen: r,
  caja,
  provisional,
  bloqueado,
}: {
  resumen: ResumenGestion;
  caja: ReturnType<typeof resumenCaja>;
  provisional: boolean;
  bloqueado: boolean;
}) {
  const informe = useMemo(() => informeGestion(r, caja, provisional), [r, caja, provisional]);
  const [ocupado, setOcupado] = useState(false);
  function imprimir() {
    const ventana = window.open("", "_blank");
    if (!ventana) {
      toast.error("Permite abrir una ventana para imprimir o guardar el PDF.");
      return;
    }
    ventana.opener = null;
    ventana.document.open();
    ventana.document.write(htmlInformeGestion(informe));
    ventana.document.close();
    ventana.focus();
    ventana.print();
  }
  return (
    <section aria-label="Resumen para compartir" className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Revisa la vista previa. Contiene cifras privadas del negocio; tú eliges con quién
        compartirlas.
      </p>
      <div className="diaria-documento">
        <p className="eyebrow">PaMaRa AyN</p>
        <h2 className="text-2xl font-semibold">Resumen del negocio</h2>
        <p className="mb-4 text-sm">
          {r.periodo.desde} al {r.periodo.hasta}
        </p>
        {provisional && <p className="mb-3 font-bold">PROVISIONAL · Hay cambios sin confirmar.</p>}
        <dl>
          {informe.indicadores.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm">{informe.cobertura}</p>
        <h3 className="mt-4 font-semibold">Productos vendidos</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {r.productos.slice(0, 5).map((p) => (
            <li key={p.codigo}>
              {etiquetaEnvase(p.codigo)} · {p.nombre} · {p.unidades}{" "}
              {p.unidades === 1 ? "unidad" : "unidades"}
            </li>
          ))}
        </ul>
        <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
          {informe.notas.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
      {bloqueado && (
        <p role="alert">
          Resuelve los conflictos y los registros por revisar antes de compartir este resumen.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button className={boton} disabled={bloqueado} onClick={imprimir}>
          Imprimir o guardar PDF
        </button>
        <button
          className={boton}
          disabled={bloqueado}
          onClick={() =>
            descargarTexto(
              `pamara-resumen-${r.periodo.desde}-${r.periodo.hasta}.txt`,
              informe.texto,
              "text/plain;charset=utf-8",
            )
          }
        >
          Guardar texto
        </button>
        <button
          className={boton}
          disabled={bloqueado || ocupado}
          onClick={() => {
            if (!navigator.clipboard) {
              toast.error("Puedes guardar el texto para copiarlo en este dispositivo.");
              return;
            }
            setOcupado(true);
            void navigator.clipboard
              .writeText(informe.texto)
              .then(() => toast.success("Resumen copiado."))
              .catch(() => toast.error("No se pudo copiar. Puedes guardar el texto."))
              .finally(() => setOcupado(false));
          }}
        >
          Copiar resumen
        </button>
        {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
          <button
            className={boton}
            disabled={bloqueado || ocupado}
            onClick={() => {
              setOcupado(true);
              void navigator
                .share({ title: "Resumen del negocio · PaMaRa AyN", text: informe.texto })
                .catch((e) => {
                  if (!(e instanceof Error && e.name === "AbortError"))
                    toast.error("No se pudo compartir. Puedes guardar el texto o el PDF.");
                })
                .finally(() => setOcupado(false));
            }}
          >
            Compartir…
          </button>
        )}
      </div>
    </section>
  );
}
