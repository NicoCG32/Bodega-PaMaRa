import type { Producto } from "./store";

export const ENVASES = [20, 50, 100] as const;
export type Envase = (typeof ENVASES)[number];

// Las transcripciones a veces traen el número en palabras, incluso en el campo de nombre.
const numeros = new Map<string, number>();
const unidades = [
  "CERO",
  "UNO",
  "DOS",
  "TRES",
  "CUATRO",
  "CINCO",
  "SEIS",
  "SIETE",
  "OCHO",
  "NUEVE",
];
[
  ...unidades,
  "DIEZ",
  "ONCE",
  "DOCE",
  "TRECE",
  "CATORCE",
  "QUINCE",
  "DIECISEIS",
  "DIECISIETE",
  "DIECIOCHO",
  "DIECINUEVE",
  "VEINTE",
].forEach((n, i) => numeros.set(n, i));
for (const [i, unidad] of unidades.entries()) {
  if (i) numeros.set("VEINTI" + unidad, 20 + i);
  ["TREINTA", "CUARENTA", "CINCUENTA", "SESENTA"].forEach((d, n) =>
    numeros.set(i ? d + " Y " + unidad : d, 30 + 10 * n + i),
  );
}

function numeroDictado(texto: string) {
  if (!/^(?:EFE|EME|F|M)\s/.test(texto)) return texto;
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(
      /^(EFE|EME|F|M)\s+(?:GUION\s+)?([A-Z]+(?: Y [A-Z]+)?)(?=\s|$)/,
      (original, letra: string, palabra: string) =>
        numeros.has(palabra) ? letra + " " + numeros.get(palabra) : original,
    );
}

// M sigue siendo la clave persistida para no separar las ventas y versiones anteriores.
export function codigoPerfume(texto: string): string | undefined {
  const m = numeroDictado(
    texto
      .trim()
      .toUpperCase()
      .replace(/^PERFUME\s+/, ""),
  )
    .replace(/^EFE(?=[\s\d-])/, "F")
    .replace(/^EME(?=[\s\d-])/, "M")
    .replace(/[–—−]/g, "-")
    .match(
      /^([HMTFJ])\s*(?:-|GUI[ÓO]N)?\s*(\d{1,3})(?:(?:\s+|\s*-\s*)(?:DE\s+)?(20|50|100)\s*(?:ML|MILILITROS?))?$/,
    );
  if (!m) return;
  const letra = m[1] === "F" ? "M" : m[1] === "J" ? "T" : m[1];
  const base = letra + "-" + String(Number(m[2])).padStart(2, "0");
  return m[3] ? conEnvase(base, Number(m[3]) as Envase) : base;
}

function envaseOriginal(base: string): Envase {
  return base === "M-61" ? 20 : 100;
}

export function normCodigo(c: string) {
  return c.startsWith("O-") ? c : (codigoPerfume(c) ?? c.toUpperCase().trim());
}

export function fragancia(codigo: string) {
  return codigoPerfume(codigo)?.replace(/-(20|50|100)ML$/, "") ?? codigo;
}

export function volumen(codigo: string) {
  const c = codigoPerfume(codigo);
  if (!c) return;
  return ENVASES.find((x) => c.endsWith("-" + x + "ML")) ?? envaseOriginal(c);
}

export function conEnvase(codigo: string, ml: Envase): string {
  const base = codigo.replace(/-(20|50|100)ML$/, "");
  return ml === envaseOriginal(base) ? base : base + "-" + ml + "ML";
}

export function etiquetaEnvase(codigo: string) {
  const ml = volumen(codigo);
  return ml ? etiquetaCodigo(fragancia(codigo)) + " · " + ml + " ml" : codigo;
}

export function etiquetaCodigo(codigo: string) {
  return codigo.replace(/\bM-(?=\d)/g, "F-").replace(/-(20|50|100)ML\b/g, " $1 ml");
}

export function porFragancia<T extends { codigo: string }>(items: T[]) {
  const grupos = new Map<string, T[]>();
  for (const p of items) {
    const base = fragancia(p.codigo);
    if (!grupos.has(base)) grupos.set(base, []);
    grupos.get(base)!.push(p);
  }
  return grupos;
}

// Un envase sin registro se ofrece con cero unidades. Nunca copia el saldo ni el precio de otro.
export function opcionesEnvase(grupo: Producto[]): Producto[] {
  if (!grupo.length) return [];
  const primero = grupo[0]!;
  if (!codigoPerfume(primero.codigo) || primero.tipo === "otro") return grupo;
  const base = grupo.find((p) => fragancia(p.codigo) === p.codigo);
  const modelo = base ?? primero;
  const opciones = ENVASES.map(
    (ml) =>
      grupo.find((p) => volumen(p.codigo) === ml) ?? {
        codigo: conEnvase(modelo.codigo, ml),
        stock: 0,
        tipo: "perfume" as const,
        nombre: modelo.nombre,
        inspiracion: modelo.inspiracion,
        version: modelo.version,
        notas: modelo.notas,
        descripcion: modelo.descripcion,
        foto: modelo.foto,
        enBoutique: modelo.enBoutique,
      },
  );
  return opciones;
}
