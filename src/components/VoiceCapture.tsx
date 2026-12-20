import {
  etiquetaEnvase,
  opcionesEnvase,
  porFragancia,
  codigoPerfume,
  volumen,
  conEnvase,
  ENVASES,
} from "@/lib/envases";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Square, Loader2, Keyboard, Check, X } from "lucide-react";
import { toast } from "sonner";
import { avisarMotor } from "@/lib/motor";
import { escucharNativo, transcribirConRespaldo, type Transcripciones } from "@/lib/vozNativa";
import { transcribir, interpretar, type Interpretacion } from "@/lib/ai.functions";
import { VentaForm } from "./VentaForm";
import { intentar } from "@/lib/registro-ui";
import {
  actions,
  clp,
  fechaBonita,
  hoy,
  normCodigo,
  uid,
  useStore,
  saldo,
  precioVenta,
} from "@/lib/store";

const tipoLabel: Record<Interpretacion["tipo"], string> = {
  venta: "Venta pagada",
  fiado: "Venta fiada",
  abono: "Pago recibido",
  encargo: "Nuevo encargo",
  stock: "Movimiento de stock",
  otro: "Nota",
};

export function VoiceCapture() {
  const tx = useServerFn(transcribir);
  const ai = useServerFn(interpretar);
  const { deudas, productos, precios, clientes = [] } = useStore();
  const nombreActual = (d: (typeof deudas)[number]) =>
    clientes.find((c) => c.id === d.clienteId)?.nombre ?? d.cliente;
  const cuentasPara = (nombre: string) =>
    deudas.filter((d) => nombreActual(d).toLowerCase() === nombre.toLowerCase() && saldo(d) > 0);
  const [estado, setEstado] = useState<"idle" | "grabando" | "pensando">("idle");
  const [texto, setTexto] = useState("");
  const [escribir, setEscribir] = useState(false);
  const [res, setRes] = useState<Interpretacion | null>(null);
  const [cuentaId, setCuentaId] = useState("");
  const [fuentes, setFuentes] = useState<Transcripciones | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const guardando = useRef(false);

  async function procesar(t: string, versiones?: Transcripciones) {
    setEstado("pensando");
    try {
      setTexto(t);
      const r = await ai({ data: { texto: t, hoy: hoy(), ...versiones } });
      avisarMotor(r.motor);
      setRes(r);
      guardando.current = false;
      setCuentaId("");
      setTexto(r.texto_validado);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEstado("idle");
    }
  }

  async function empezar() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const nativo = escucharNativo();
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const respaldo = nativo.parar();
        const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
        setEstado("pensando");
        try {
          const buf = new Uint8Array(await blob.arrayBuffer());
          let bin = "";
          for (let i = 0; i < buf.length; i += 0x8000)
            bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          const t = await transcribirConRespaldo(
            () => tx({ data: { audio: btoa(bin), mime: blob.type } }),
            () => respaldo,
          );
          if (!t.texto)
            throw new Error("No te escuché bien. Intenta de nuevo, más cerca del teléfono.");
          setFuentes(t);
          setEscribir(true);
          await procesar(t.texto, t);
        } catch (e) {
          toast.error((e as Error).message);
          setEstado("idle");
        }
      };
      mr.start();
      rec.current = mr;
      setEstado("grabando");
    } catch {
      toast.error("Necesito permiso para usar el micrófono.");
    }
  }

  function guardar() {
    if (!res || guardando.current) return;
    const cliente = res.cliente?.trim() || "Sin nombre";
    const codigo = res.codigo ? normCodigo(res.codigo) : "";
    if (res.tipo === "venta" || res.tipo === "fiado") return;
    guardando.current = true;
    const ok = intentar(() => {
      if (res.tipo === "abono") {
        const candidatas = cuentasPara(cliente);
        const elegida = cuentaId || (candidatas.length === 1 ? candidatas[0]!.id : "");
        const d = candidatas.find((x) => x.id === elegida);
        if (!d) {
          throw new Error(`Selecciona la cuenta de ${cliente} que recibió este abono.`);
        }
        actions.abonar(d.id, res.total ?? 0);
      } else if (res.tipo === "encargo") {
        const prod = [...porFragancia(productos).values()]
          .flatMap(opcionesEnvase)
          .find((x) => x.codigo === codigo);
        actions.addEncargo({
          cliente,
          codigo,
          nota: res.nota ?? "",
          precio:
            res.total ||
            (prod ? precioVenta({ ...prod, stock: 0 }, precios).precio : precios?.base),
        });
      } else if (res.tipo === "stock" && codigo) {
        actions.ajustarStock(codigo, res.cantidad ?? 1);
      } else {
        throw new Error("No hay un movimiento para guardar. Corrige lo que escuché.");
      }
    }, "Movimiento guardado en este teléfono.");
    if (!ok) {
      guardando.current = false;
      return;
    }
    setRes(null);
    setTexto("");
    setFuentes(null);
  }

  return (
    <section className="space-y-5">
      {!res && (
        <div className="flex flex-col items-center gap-4 rounded-3xl bg-card p-6 text-center shadow-soft">
          <h2 className="text-2xl font-semibold">¿Qué pasó hoy?</h2>
          <p className="text-muted-foreground">
            Toca el botón y cuéntame, como si me mandaras un audio.
          </p>
          <button
            onClick={estado === "grabando" ? () => rec.current?.stop() : empezar}
            disabled={estado === "pensando"}
            aria-label={estado === "grabando" ? "Terminar de grabar" : "Empezar a grabar"}
            className={`flex size-40 items-center justify-center rounded-full text-primary-foreground shadow-soft transition active:scale-95 ${
              estado === "grabando" ? "animate-pulse bg-destructive" : "bg-hero"
            }`}
          >
            {estado === "pensando" ? (
              <Loader2 className="size-16 animate-spin" />
            ) : estado === "grabando" ? (
              <Square className="size-14" fill="currentColor" />
            ) : (
              <Mic className="size-20" />
            )}
          </button>
          <p className="text-lg font-bold">
            {estado === "grabando"
              ? "Te escucho… toca para terminar"
              : estado === "pensando"
                ? "Entendiendo…"
                : "Toca para hablar"}
          </p>
          <p className="text-sm italic text-muted-foreground">
            Ej: “Le fié a Carmen el H-05 en 18 mil, me paga 9 mil el viernes y el resto a fin de
            mes”
          </p>
          <button
            onClick={() => setEscribir((v) => !v)}
            className="flex items-center gap-2 font-bold text-primary underline"
          >
            <Keyboard className="size-5" /> Prefiero escribir
          </button>
          {escribir && (
            <form
              className="w-full space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (texto.trim()) void procesar(texto.trim(), fuentes ?? undefined);
              }}
            >
              <textarea
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setFuentes(null);
                }}
                rows={3}
                placeholder="Escribe aquí lo que pasó…"
                className="w-full rounded-2xl border-2 border-input bg-background p-4 text-lg"
              />
              <button
                disabled={estado === "pensando"}
                className="h-14 w-full rounded-2xl bg-primary text-lg font-bold text-primary-foreground"
              >
                Listo
              </button>
            </form>
          )}
        </div>
      )}

      {res && (
        <div className="space-y-4 rounded-3xl border-2 border-accent bg-card p-5 shadow-soft">
          <p className="text-base font-bold uppercase tracking-wide text-primary">
            {tipoLabel[res.tipo]}
          </p>
          <p className="text-3xl font-bold leading-tight">{frase(res)}</p>
          <p className="text-sm text-muted-foreground">Escuché: “{texto}”</p>
          <dl className="grid grid-cols-2 gap-3 text-base">
            {res.cliente && <Dato k="Clienta/e" v={res.cliente} />}
            {res.codigo && <Dato k="Código" v={etiquetaEnvase(normCodigo(res.codigo))} />}
            {res.total != null && (
              <Dato k={res.tipo === "abono" ? "Pagó" : "Total"} v={clp(res.total)} />
            )}
            {res.tipo === "fiado" && <Dato k="Pagó ahora" v={clp(res.abono_inicial ?? 0)} />}
            {res.cantidad != null && <Dato k="Cantidad" v={String(res.cantidad)} />}
          </dl>
          {(res.tipo === "stock" || res.tipo === "encargo") &&
            res.codigo &&
            codigoPerfume(res.codigo) && (
              <div className="flex gap-2">
                {ENVASES.map((ml) => (
                  <button
                    key={ml}
                    aria-pressed={volumen(res.codigo!) === ml}
                    onClick={() =>
                      setRes({ ...res, codigo: conEnvase(normCodigo(res.codigo!), ml) })
                    }
                    className="min-h-11 flex-1 rounded-xl bg-secondary font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    {ml} ml
                  </button>
                ))}
              </div>
            )}
          {res.cuotas.length > 0 && (
            <ul className="space-y-2">
              {res.cuotas.map((c, i) => (
                <li
                  key={i}
                  className="flex justify-between rounded-xl bg-secondary px-4 py-3 font-bold"
                >
                  <span className="capitalize">{fechaBonita(c.fecha)}</span>
                  <span>{clp(c.monto)}</span>
                </li>
              ))}
            </ul>
          )}
          {res.tipo === "venta" || res.tipo === "fiado" ? (
            <VentaForm
              borrador={{
                cliente: res.cliente ?? "",
                codigo: res.codigo ? normCodigo(res.codigo) : "",
                cantidad: res.cantidad ?? 1,
                total: res.total ?? undefined,
                abono: res.abono_inicial ?? 0,
                pagada: res.tipo === "venta",
                cuotas: res.cuotas.map((c) => ({ ...c, id: uid(), pagada: false })),
              }}
              onListo={() => setRes(null)}
            />
          ) : (
            <>
              {res.tipo === "abono" && (
                <label className="block font-semibold">
                  Cuenta a abonar
                  <select
                    className="mt-1 min-h-14 w-full rounded-xl border bg-background px-3"
                    value={
                      cuentaId ||
                      (cuentasPara(res.cliente ?? "").length === 1
                        ? cuentasPara(res.cliente ?? "")[0]!.id
                        : "")
                    }
                    onChange={(e) => setCuentaId(e.target.value)}
                  >
                    <option value="">Selecciona la cuenta</option>
                    {cuentasPara(res.cliente ?? "").map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.codigo} · {d.creada} · saldo {clp(saldo(d))} · {d.id.slice(-6)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="grid gap-3">
                <button
                  onClick={guardar}
                  className="flex h-20 items-center justify-center gap-2 rounded-2xl bg-success text-2xl font-bold text-success-foreground"
                >
                  <Check className="size-7" /> Sí, guardar
                </button>
                <button
                  onClick={() => setRes(null)}
                  className="flex h-16 items-center justify-center gap-2 rounded-2xl border-2 border-border text-lg font-bold"
                >
                  <X /> Corregir
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function frase(r: Interpretacion) {
  const quien = r.cliente?.trim() || "Alguien";
  const cod = r.codigo ? etiquetaEnvase(normCodigo(r.codigo)) : "";
  const monto = r.total != null ? clp(r.total) : "";
  switch (r.tipo) {
    case "venta":
      return `${quien} compró ${cod || "un producto"}${monto ? ` por ${monto}` : ""} y pagó todo`;
    case "abono":
      return `${quien} te abonó ${monto || "dinero"}`;
    case "fiado":
      return `${quien} llevó ${cod || "un producto"} fiado${monto ? ` en ${monto}` : ""}`;
    case "encargo":
      return `${quien} te encargó ${cod || "un producto"}${monto ? ` en ${monto}` : ""}`;
    case "stock": {
      const n = r.cantidad ?? 1;
      return n < 0
        ? `Retiraste ${-n} ${-n === 1 ? "unidad" : "unidades"} de ${cod}`
        : `Llegaron ${n} ${n === 1 ? "unidad" : "unidades"} de ${cod}`;
    }
    default:
      return r.resumen;
  }
}

function Dato({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-muted p-3">
      <dt className="text-sm text-muted-foreground">{k}</dt>
      <dd className="text-lg font-bold">{v}</dd>
    </div>
  );
}
