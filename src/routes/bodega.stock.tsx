import {
  codigoPerfume,
  etiquetaCodigo,
  etiquetaEnvase,
  fragancia,
  opcionesEnvase,
  porFragancia,
  volumen,
} from "@/lib/envases";
import { createFileRoute, Link } from "@tanstack/react-router";
import "@/collage.css";
import { useEffect, useState } from "react";
import { Camera, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { subirFoto, verFoto } from "@/lib/fotos";
import { BodegaCapture } from "@/components/BodegaCapture";
import { VentaForm } from "@/components/VentaForm";
import { VersionesRegistro } from "@/components/VersionesRegistro";
import { capturarVersiones } from "@/lib/cloudSync";
import { intentar } from "@/lib/registro-ui";
import { CrearTrend, PanelAnuncio, PublicarStock } from "@/components/Promocion";
import { anuncioIndividual } from "@/lib/anuncios";
import {
  actions,
  clp,
  diasQuieto,
  esOtro,
  normCodigo,
  precioVenta,
  reposicion,
  uid,
  useStore,
  type Producto,
} from "@/lib/store";

function Reposicion() {
  const { productos, encargos } = useStore();
  const lista = reposicion(productos, encargos);
  if (lista.length === 0) return null;
  return (
    <div className="rounded-3xl border-2 border-destructive bg-card p-4 shadow-soft">
      <p className="text-lg font-extrabold">⚠️ Por reponer</p>
      <ul className="mt-2 space-y-2">
        {lista.map(({ p, pedidos, rapido }) => (
          <li key={p.codigo} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-bold">
              {titulo(p)} <span className="font-normal text-muted-foreground">{detalle(p)}</span>
            </span>
            <span className="shrink-0 rounded-full bg-secondary px-3 py-0.5 text-sm font-bold">
              {pedidos > 0
                ? `${pedidos} encargo${pedidos > 1 ? "s" : ""}`
                : rapido
                  ? "Se vende rápido"
                  : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const Route = createFileRoute("/bodega/stock")({
  head: () => ({
    meta: [
      { title: "Bodega y Catálogo · PaMaRa AyN" },
      {
        name: "description",
        content: "Lo que hay en la repisa para entregar hoy y lo que se puede encargar.",
      },
      { property: "og:title", content: "Bodega y Catálogo · PaMaRa AyN" },
      { property: "og:description", content: "Perfumes, ropa y cosmética: en bodega o a encargo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Catalogo,
});

const filtros = [
  { k: "", label: "Todos" },
  { k: "H", label: "Hombre" },
  { k: "M", label: "Mujer" },
  { k: "T", label: "Juvenil" },
];

const ordenar = (a: Producto, b: Producto) =>
  a.codigo.localeCompare(b.codigo, "es", { numeric: true }) || a.nombre.localeCompare(b.nombre);
const titulo = (p: Producto) => (esOtro(p) ? p.nombre || "Sin nombre" : etiquetaEnvase(p.codigo));
const detalle = (p: Producto) =>
  esOtro(p)
    ? p.categoria || ""
    : [p.inspiracion, p.version].filter(Boolean).join(" · ") || p.nombre;

type Seccion = "repisas" | "entrada" | "promo";
const SECCIONES: { id: Seccion; label: string }[] = [
  { id: "repisas", label: "📦 Repisas" },
  { id: "entrada", label: "🎙️ Anotar llegada" },
  { id: "promo", label: "📣 Promoción" },
];

function Catalogo() {
  const { productos } = useStore();
  const [seccion, setSeccion] = useState<Seccion>("repisas");
  const [vista, setVista] = useState<"casa" | "acabo">("casa");
  const [tipo, setTipo] = useState<"perfume" | "otro">("perfume");
  const [f, setF] = useState("");
  const [buscar, setBuscar] = useState("");
  const [nuevo, setNuevo] = useState(false);

  const q = buscar.trim().toLowerCase();
  const grupos = [...porFragancia(productos).values()];
  const disponible = (grupo: Producto[]) => grupo.some((p) => p.stock > 0);
  const lista = grupos
    .filter((grupo) => {
      const p = grupo[0]!;
      if (
        (tipo === "otro") !== esOtro(p) ||
        (tipo === "perfume" && f && !p.codigo.startsWith(f + "-"))
      )
        return false;
      if (!q) return disponible(grupo) === (vista === "casa");
      return (
        fragancia(p.codigo) === fragancia(normCodigo(buscar)) ||
        grupo.some((x) =>
          [etiquetaEnvase(x.codigo), x.codigo, x.nombre, x.inspiracion].some((s) =>
            s?.toLowerCase().includes(q),
          ),
        )
      );
    })
    .sort((a, b) => ordenar(a[0]!, b[0]!));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 rounded-3xl bg-secondary p-1.5">
        {SECCIONES.map((x) => (
          <button
            key={x.id}
            onClick={() => setSeccion(x.id)}
            className={`min-h-14 rounded-2xl px-1 text-base font-bold leading-tight ${seccion === x.id ? "bg-primary text-primary-foreground shadow-soft" : ""}`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {seccion === "entrada" && (
        <>
          <p className="text-center text-lg text-muted-foreground">
            Dicta los códigos o saca una foto de lo que llegó.
          </p>
          <BodegaCapture />
        </>
      )}

      {seccion === "promo" && (
        <>
          <Link to="/bodega/promociones" className="collage-entry">
            <span>
              <strong>Crear un collage</strong>
              <small>Prepara una publicación cuadrada y un estado vertical con tus perfumes.</small>
            </span>
            <Plus aria-hidden="true" />
          </Link>
          <PublicarStock />
          <CrearTrend />
          <button
            onClick={() => {
              const disp = productos.filter((p) => p.stock > 0 && !esOtro(p)).sort(ordenar);
              if (disp.length === 0) return alert("No hay perfumes en bodega para enviar.");
              const lineas = disp
                .map((p) => `• ${etiquetaEnvase(p.codigo)}${detalle(p) ? ` ${detalle(p)}` : ""}`)
                .join("\n");
              const msg = `¡Hola! 🌸 Te saluda PaMaRa AyN. Tengo disponibles para entrega inmediata:\n${lineas}\n\n¿Te interesa alguno? 💛`;
              window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
            }}
            className="h-16 w-full rounded-2xl bg-success text-lg font-bold text-success-foreground"
          >
            📲 Enviar disponibles por WhatsApp
          </button>
        </>
      )}

      {seccion === "repisas" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["casa", "🏠 Tengo en la casa", grupos.filter(disponible).length],
                ["acabo", "📋 Se me acabó", grupos.filter((g) => !disponible(g)).length],
              ] as const
            ).map(([k, label, n]) => (
              <button
                key={k}
                onClick={() => setVista(k)}
                aria-pressed={vista === k}
                className={`min-h-20 rounded-3xl px-2 text-lg font-extrabold leading-tight shadow-soft ${vista === k ? "bg-primary text-primary-foreground" : "bg-card"}`}
              >
                {label}
                <span className="block text-base font-bold opacity-80">{n}</span>
              </button>
            ))}
          </div>
          <Reposicion />
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="🔎 Buscar F25, H-17, Sauvage…"
            className="h-14 w-full rounded-2xl border-2 border-input bg-background px-4 text-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            {(["perfume", "otro"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTipo(t)}
                className={`min-h-14 rounded-2xl border-2 font-bold ${tipo === t ? "border-primary bg-card text-primary" : "border-transparent bg-secondary"}`}
              >
                {t === "perfume" ? "🌸 Perfumes" : "🧴 Ropa y Cosmética"}
              </button>
            ))}
          </div>
          {tipo === "perfume" && (
            <div className="flex gap-2 overflow-x-auto">
              {filtros.map((x) => (
                <button
                  key={x.k}
                  onClick={() => setF(x.k)}
                  className={`min-h-12 rounded-full px-5 font-bold ${f === x.k ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
                >
                  {x.label}
                </button>
              ))}
            </div>
          )}

          {nuevo ? (
            <Editor tipo={tipo} onClose={() => setNuevo(false)} />
          ) : (
            <button
              onClick={() => setNuevo(true)}
              className="h-14 w-full rounded-2xl border-2 border-dashed border-primary text-lg font-bold text-primary"
            >
              + Agregar {tipo === "perfume" ? "perfume" : "ropa o cosmética"}
            </button>
          )}

          {lista.length === 0 && (
            <p className="py-6 text-center text-lg text-muted-foreground">
              {buscar.trim()
                ? "No encontré nada con ese nombre."
                : vista === "casa"
                  ? "No tienes nada aquí en la casa."
                  : "¡No se te ha acabado nada!"}
            </p>
          )}
          <ul className="space-y-3">
            {lista.map((grupo) => (
              <Tarjeta key={fragancia(grupo[0]!.codigo)} grupo={grupo} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function Tarjeta({ grupo }: { grupo: Producto[] }) {
  const opciones = opcionesEnvase(grupo);
  const [seleccion, setSeleccion] = useState(
    () => grupo.find((x) => x.stock > 0)?.codigo ?? grupo[0]!.codigo,
  );
  const p = opciones.find((x) => x.codigo === seleccion) ?? grupo[0]!;
  const corregir = esOtro(p) && p.stock > 0 ? codigoPerfume(p.nombre) : undefined;
  function quitar() {
    if (
      p.stock < 1 ||
      !window.confirm(`¿Quitar 1 de ${titulo(p)}? Quedarán ${p.stock - 1} en bodega.`)
    )
      return;
    intentar(
      () => actions.ajustarStock(p.codigo, -1, "Corrección de conteo"),
      "Se quitó una unidad de bodega.",
    );
  }
  const { precios } = useStore();
  const [abierta, setAbierta] = useState(false);
  const [editar, setEditar] = useState(false);
  const [anuncio, setAnuncio] = useState(false);
  const [venta, setVenta] = useState(false);
  const dias = diasQuieto(p);
  const v = precioVenta(p, precios);
  const remate = v.estado === "remate";
  if (venta)
    return (
      <li>
        <VentaForm productoInicial={p.codigo} onListo={() => setVenta(false)} />
      </li>
    );
  if (editar)
    return (
      <li>
        <Editor tipo={esOtro(p) ? "otro" : "perfume"} p={p} onClose={() => setEditar(false)} />
      </li>
    );
  return (
    <li className={`rounded-3xl bg-card p-4 shadow-soft ${remate ? "ring-2 ring-accent" : ""}`}>
      <button onClick={() => setAbierta(!abierta)} className="w-full text-left">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-3xl font-extrabold">
            {esOtro(p) ? titulo(p) : etiquetaCodigo(fragancia(p.codigo))}
          </p>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${remate ? "bg-accent text-accent-foreground" : p.stock > 0 ? "bg-success text-success-foreground" : "bg-secondary text-muted-foreground"}`}
          >
            {remate ? "🔥 Rematar" : p.stock > 0 ? "En la casa" : "Para encargar"}
          </span>
        </div>
        {detalle(p) && <p className="truncate text-lg text-muted-foreground">{detalle(p)}</p>}
        <p className="mt-1 text-2xl font-extrabold text-primary">{clp(v.precio)}</p>
      </button>
      {opciones.length > 1 && (
        <div className="mt-3 flex gap-1.5" role="group" aria-label="Tamaño del perfume">
          {opciones.map((op) => (
            <button
              key={op.codigo}
              aria-pressed={p.codigo === op.codigo}
              onClick={() => {
                setSeleccion(op.codigo);
                setAnuncio(false);
              }}
              className="min-h-14 flex-1 rounded-xl bg-secondary font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {volumen(op.codigo)} ml
              <small className="block font-normal">
                {op.stock ? op.stock + " en casa" : "A pedido"}
              </small>
            </button>
          ))}
        </div>
      )}
      {corregir && (
        <button
          className="mt-3 min-h-12 w-full rounded-2xl bg-secondary p-2 font-bold"
          onClick={() => {
            if (
              window.confirm(
                `¿Pasar las ${p.stock} unidades de “${p.nombre}” a ${etiquetaEnvase(corregir)}? Se quitarán de ropa y cosmética.`,
              )
            )
              intentar(
                () =>
                  actions.ejecutar({
                    tipo: "asignarEnvase",
                    origen: p.codigo,
                    destino: corregir,
                    cantidad: p.stock,
                  }),
                "Unidades trasladadas a perfumes.",
              );
          }}
        >
          Pasar a perfumes · {etiquetaEnvase(corregir)}
        </button>
      )}
      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={quitar}
          disabled={p.stock <= 0}
          aria-label={"Quitar una unidad de " + titulo(p)}
          className="flex h-16 w-20 shrink-0 items-center justify-center rounded-2xl bg-secondary disabled:opacity-40"
        >
          <Minus className="size-8" />
        </button>
        <div className="flex-1 text-center">
          <p className="text-3xl font-extrabold leading-none">{p.stock > 0 ? p.stock : 0}</p>
          <p className="text-base font-bold text-muted-foreground">
            {p.stock === 1 ? "te queda" : p.stock > 0 ? "te quedan" : "se acabó"}
          </p>
        </div>
        <button
          onClick={() =>
            intentar(() => actions.ajustarStock(p.codigo, 1), "Llegada guardada en este teléfono.")
          }
          disabled={!!corregir}
          aria-label="Llegó uno (sumar uno)"
          className="flex h-16 w-20 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground disabled:opacity-40"
        >
          <Plus className="size-8" />
        </button>
      </div>
      {p.stock > 0 && !corregir && (
        <button
          className="mt-3 min-h-12 w-full rounded-2xl bg-success font-bold text-success-foreground"
          onClick={() => setVenta(true)}
        >
          Registrar venta{volumen(p.codigo) ? " · " + volumen(p.codigo) + " ml" : ""}
        </button>
      )}
      <button
        onClick={() => setAbierta(!abierta)}
        className="mt-2 min-h-11 w-full rounded-2xl text-base font-bold text-muted-foreground"
      >
        {abierta ? "▲ Cerrar" : "▼ Más opciones (precio, anuncio)"}
      </button>
      {abierta && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {p.stock > 0 && (
            <p
              className={`rounded-2xl px-3 py-2 font-bold ${remate ? "bg-accent text-accent-foreground" : "bg-secondary"}`}
            >
              {remate
                ? `${dias} días sin venderse: se ofrece en liquidación`
                : `${dias === 0 ? "Llegó hoy" : `${dias} días en repisa`}`}
            </p>
          )}
          <p className="text-muted-foreground">
            {p.precio ? "Precio propio" : esOtro(p) ? "Precio general" : "Precio por tamaño"}:{" "}
            {clp(v.base)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setEditar(true)}
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-secondary font-bold"
            >
              <Pencil className="size-5" /> Editar / precio
            </button>
            <button
              onClick={() =>
                intentar(() => actions.upsertProducto({ ...p, enBoutique: p.enBoutique === false }))
              }
              aria-pressed={p.enBoutique !== false}
              className={`min-h-14 rounded-2xl font-bold ${p.enBoutique !== false ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}
            >
              {p.enBoutique !== false ? "👁 Se ve en tienda" : "🔒 Oculto"}
            </button>
          </div>
          {p.stock > 0 && !anuncio && (
            <button
              onClick={() => setAnuncio(true)}
              className="min-h-14 w-full rounded-2xl bg-accent font-bold text-accent-foreground"
            >
              📣 Crear anuncio de Facebook
            </button>
          )}
          {anuncio && (
            <PanelAnuncio texto={anuncioIndividual(p, precios)} onClose={() => setAnuncio(false)} />
          )}
          <VersionesRegistro clave={`producto:${p.codigo}`} />
        </div>
      )}
    </li>
  );
}

function Editor({
  tipo,
  p,
  onClose,
}: {
  tipo: "perfume" | "otro";
  p?: Producto;
  onClose: () => void;
}) {
  const { productos } = useStore();
  const [codigo, setCodigo] = useState(
    p && !esOtro(p) ? etiquetaCodigo(fragancia(p.codigo)) + " " + volumen(p.codigo) + " ml" : "",
  );
  const [nombre, setNombre] = useState(p?.nombre ?? "");
  const [inspiracion, setInspiracion] = useState(p?.inspiracion ?? "");
  const [version, setVersion] = useState(p?.version ?? "");
  const [categoria, setCategoria] = useState(p?.categoria ?? "");
  const [precio, setPrecio] = useState(p?.precio ? String(p.precio) : "");
  const [stock, setStock] = useState(p ? String(p.stock) : "0");
  const [foto, setFoto] = useState(p?.foto);
  const [descripcion, setDescripcion] = useState(p?.descripcion ?? "");
  const [notas, setNotas] = useState(p?.notas ?? "");
  const [vista, setVista] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [versiones] = useState(() => capturarVersiones(`producto:${p?.codigo ?? ""}`));
  const cambioStock = p && Number(stock) !== p.stock;
  useEffect(() => {
    if (foto && !vista) void verFoto(foto).then(setVista);
  }, [foto, vista]);
  async function elegirFoto(f?: File) {
    if (!f) return;
    setSubiendo(true);
    try {
      setVista(URL.createObjectURL(f));
      setFoto(await subirFoto(f, p?.codigo ?? "nuevo"));
    } catch {
      setVista(null);
      alert("No se pudo subir la foto. Revisa la conexión e inténtalo otra vez.");
    } finally {
      setSubiendo(false);
    }
  }
  const fotoCampo = (
    <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border-2 border-dashed border-primary/40 bg-secondary text-center">
      {vista ? (
        <img src={vista} alt="Foto del producto" className="max-h-64 w-full object-cover" />
      ) : (
        <>
          <Camera className="size-10 text-primary" />
          <span className="text-lg font-bold">Sacar o elegir foto</span>
        </>
      )}
      {subiendo && (
        <span className="pb-2 text-sm font-bold text-muted-foreground">Subiendo foto…</span>
      )}
      {vista && !subiendo && (
        <span className="pb-2 text-sm font-bold text-primary">Toca para cambiar la foto</span>
      )}
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void elegirFoto(e.target.files?.[0])}
      />
    </label>
  );
  const campo = "h-12 w-full rounded-2xl border-2 border-input bg-background px-4 text-lg";

  function guardar() {
    if (!stock.trim()) return alert("Escribe las unidades que hay en bodega.");
    const st = Number(stock);
    const pr = precio.trim() ? Number(precio) : undefined;
    let key = p?.codigo ?? "";
    if (subiendo) return alert("Espera un momento, la foto se está subiendo.");
    if (tipo === "perfume") {
      const c = normCodigo(codigo);
      if (!codigoPerfume(c))
        return alert(
          "Escribe un código como F-25, H-05 o T-03 y, si corresponde, su tamaño en ml.",
        );
      if (p && c !== p.codigo)
        return alert(
          "El código identifica su historial. Crea otro producto para usar un código diferente.",
        );
      key = c;
    } else {
      if (!nombre.trim()) return alert("Escribe el nombre del producto.");
      if (!p && codigoPerfume(nombre))
        return alert("Es un código de perfume. Búscalo en Perfumes para ajustar sus unidades.");
      if (!key) key = "O-" + uid();
    }
    const hoyStr = new Date().toISOString().slice(0, 10);
    if (!p && productos.some((x) => x.codigo === key))
      return alert("Este producto ya existe. Abre su ficha y elige Editar.");
    if (cambioStock && !window.confirm(`¿Cambiar ${titulo(p)} de ${p.stock} a ${st} unidades?`))
      return;
    const ok = intentar(
      () =>
        actions.upsertProducto(
          {
            codigo: key,
            tipo,
            nombre: nombre.trim(),
            inspiracion: inspiracion.trim() || undefined,
            version: version.trim() || undefined,
            categoria: categoria.trim() || undefined,
            precio: pr,
            foto,
            descripcion: descripcion.trim() || undefined,
            notas: tipo === "perfume" ? notas.trim() || undefined : undefined,
            stock: st,
            fechaIngreso:
              st > 0 ? (p?.stock ? (p.fechaIngreso ?? hoyStr) : hoyStr) : p?.fechaIngreso,
            ultimaVenta: p?.ultimaVenta,
            enBoutique: p?.enBoutique,
          },
          p ? versiones : undefined,
          cambioStock ? "Corrección de conteo" : undefined,
        ),
      "Producto guardado en este teléfono.",
    );
    if (ok) onClose();
  }

  return (
    <div className="space-y-3 rounded-3xl bg-card p-4 shadow-soft">
      <p className="text-xl font-bold">
        {p ? "Editar" : "Nuevo"} {tipo === "perfume" ? "perfume" : "producto"}
      </p>
      {tipo === "perfume" ? (
        <>
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Código, ej. F25 50 ml"
            className={campo}
            autoFocus
          />
          <input
            value={inspiracion}
            onChange={(e) => setInspiracion(e.target.value)}
            placeholder="¿A quién imita? ej: Cristiano Ronaldo"
            className={campo}
          />
          <input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="Versión, ej: GOAT"
            className={campo}
          />
          {fotoCampo}
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Notas (opcional), ej: cítricos, lavanda, madera"
            rows={2}
            className={campo + " h-auto py-3"}
          />
        </>
      ) : (
        <>
          {fotoCampo}
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre, ej: Aceite de argán"
            className={campo}
            autoFocus
          />
          <input
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            placeholder="Tipo, ej: Cabello, Ropa, Crema"
            className={campo}
          />
        </>
      )}
      <textarea
        value={descripcion}
        onChange={(e) => setDescripcion(e.target.value)}
        placeholder="Descripción (opcional): cómo es, para qué ocasión…"
        rows={3}
        className={campo + " h-auto py-3"}
      />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm font-bold text-muted-foreground">
          Precio propio (opcional)
          <input
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
            inputMode="numeric"
            placeholder="$"
            className={campo}
          />
        </label>
        <label className="text-sm font-bold text-muted-foreground">
          En bodega
          <input
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            inputMode="numeric"
            className={campo}
          />
        </label>
      </div>
      <div className="flex gap-2">
        {p && (
          <button
            onClick={() => {
              const motivo = window.confirm(
                "¿Retirar " + titulo(p) + " del catálogo? Se conservará su historial.",
              )
                ? "Retiro de catálogo"
                : null;
              if (
                motivo !== null &&
                intentar(
                  () => actions.borrarProducto(p.codigo, motivo),
                  "Producto retirado con historial.",
                )
              )
                onClose();
            }}
            aria-label="Borrar"
            className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-destructive"
          >
            <Trash2 />
          </button>
        )}
        <button
          onClick={onClose}
          className="h-14 flex-1 rounded-2xl bg-secondary text-lg font-bold"
        >
          Cancelar
        </button>
        <button
          onClick={guardar}
          className="h-14 flex-1 rounded-2xl bg-primary text-lg font-bold text-primary-foreground"
        >
          Guardar
        </button>
      </div>
    </div>
  );
}
