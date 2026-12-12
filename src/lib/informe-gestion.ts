import { clp } from "./store";
import type { ResumenGestion } from "./gestion";
import type { resumenCaja } from "./gestion-diaria";
export function informeGestion(
  r: ResumenGestion,
  caja: ReturnType<typeof resumenCaja>,
  provisional: boolean,
) {
  const indicadores = [
    ["Ventas registradas", clp(r.vendido)],
    ["Dinero recibido", clp(r.recibido)],
    ["Saldo por cobrar al cierre", clp(r.pendiente)],
    ["Compras de mercadería", clp(r.comprado)],
    ["Entradas de dinero", clp(caja.entradas)],
    ["Salidas de dinero", clp(caja.salidas)],
    ["Movimiento neto", clp(caja.neto)],
    [
      "Margen estimado con costo conocido",
      r.unidades > r.unidadesSinCosto ? clp(r.margen) : "Sin costos conocidos",
    ],
  ];
  const cobertura = `Unidades con costo registrado: ${r.unidades - r.unidadesSinCosto} de ${r.unidades}.`;
  const notas = [
    "Los cobros pueden corresponder a ventas anteriores. El saldo considera pagos hasta el cierre.",
    "Las compras registradas y los pagos a proveedores se registran por separado.",
    "El margen excluye costos desconocidos; otros gastos e impuestos no están descontados.",
    "El movimiento neto son entradas menos salidas del período; no incluye un saldo inicial.",
    ...(caja.sinMedio.length
      ? [`${caja.sinMedio.length} cobros tienen el medio sin indicar.`]
      : []),
  ];
  const texto = [
    "PaMaRa AyN · Resumen del negocio",
    `${r.periodo.desde} al ${r.periodo.hasta}`,
    provisional
      ? "PROVISIONAL · Hay cambios sin confirmar con la nube."
      : "Registros confirmados con la nube.",
    "",
    ...indicadores.map(([k, v]) => `${k}: ${v}`),
    `${r.ventas.length} ventas · ${r.unidades} unidades`,
    cobertura,
    "",
    "Productos vendidos",
    ...r.productos
      .slice(0, 5)
      .map((p) => `${p.codigo} · ${p.nombre}: ${p.unidades} unidades · ${clp(p.importe)}`),
    "",
    ...notas,
  ].join("\n");
  return { indicadores, cobertura, notas, texto, periodo: r.periodo, provisional };
}
const escapar = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
export function htmlInformeGestion(r: ReturnType<typeof informeGestion>) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Resumen del negocio · PaMaRa AyN</title><style>@page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:14px/1.6 system-ui,sans-serif;color:#352c30;max-width:800px;margin:35px auto;padding:20px}header{border-bottom:2px solid #7a1f2e;padding-bottom:16px;margin-bottom:22px}h1{font-family:Georgia,serif;font-size:36px;margin:0;color:#642835}h2{font-size:19px;margin:0}p{margin:7px 0}.periodo{color:#706366}.cifras{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:20px 0}.cifras>div{background:#f6f0e9;border:1px solid #e5ddd4;border-radius:12px;padding:14px;break-inside:avoid}dt{font-size:12px}dd{margin:5px 0 0;font-size:24px;font-weight:700}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}.aviso{padding:12px;border:1px solid #c49a50;background:#fff7df}.notas{font-size:12px;color:#706366;border-top:1px solid #ddd;padding-top:15px}@media print{body{margin:0;padding:0}.cifras>div{print-color-adjust:exact}}</style></head><body><header><h1>PaMaRa AyN</h1><h2>Resumen del negocio</h2><p class="periodo">${escapar(r.periodo.desde)} al ${escapar(r.periodo.hasta)}</p></header>${r.provisional ? '<p class="aviso">PROVISIONAL · Hay cambios sin confirmar con la nube.</p>' : "<p>Registros confirmados con la nube.</p>"}<dl class="cifras">${r.indicadores.map(([k, v]) => `<div><dt>${escapar(k!)}</dt><dd>${escapar(v!)}</dd></div>`).join("")}</dl><p>${escapar(r.cobertura)}</p><pre>${escapar(r.texto.split("Productos vendidos\n")[1]?.split("\n\n")[0] ?? "")}</pre><div class="notas">${r.notas.map((n) => `<p>${escapar(n)}</p>`).join("")}</div></body></html>`;
}
