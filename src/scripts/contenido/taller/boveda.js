/* LA BÓVEDA DE PALABRAS: cada palabra del libro se define UNA vez. No se guarda aparte: se lee de las notas `definicion` que
   ya estan en los capitulos (nodos/notas.js), y el Taller las mantiene iguales. Asi la copia, la restauracion, el guardado y el
   PDF siguen como siempre: cada enlace del PDF lleva su nota entera.

   - claveDe(t): como se reconoce una palabra: sin acentos ni puntos (hebreo), sin mayusculas, ς = σ, sin lo invisible y sin
     los signos de alrededor. «Ahavá», «ahava» y «AHAVA,» son la misma; «gracia» y «gracias» NO (nunca se juntan formas).
   - definicionesDe(doc): las notas de definicion de un capitulo, cada una con su tramo (un trozo en negrita no la parte).
   - entradasDe(docs): la Bóveda: por palabra, la PRIMERA definicion del libro (la misma regla que el lector), cuantas veces
     esta y si hay mas de una version. Una nota «Solo aquí» (attrs.s) no entra: aqui la palabra significa otra cosa.
   - sincronizar(tr, claves, datos): pone la misma definicion en todas las notas de esas palabras (cada una con sus letras).
   - libresDe(doc, claves): donde aparece la palabra SIN marcar (palabra entera; ni en titulos, ni dentro de otra nota o
     enlace). Solo se recomienda: nada se marca sin que el autor lo diga.
   Puro: trabaja con el documento del editor (ProseMirror), sin pagina. */

const INVISIBLES = /[­​-‍⁠﻿]/g;
const MARCAS = /\p{M}/gu;
const PALABRA = /[\p{L}\p{N}]+/gu;
const LETRA = /[\p{L}\p{N}]/u;
/* Donde no se busca una palabra libre: titulos, el indice y los bloques que no son texto del capitulo */
export const SIN_BUSCAR = new Set(['heading', 'indice', 'pasaje', 'paginaLibre']);
/* Las marcas que ya ocupan un trozo: ahi no cabe otra nota */
const OCUPADO = new Set(['definicion', 'citaBiblica', 'link']);
export const CLAVE_MAX = 80;

/* Una letra (o un trozo) como se compara */
const plano = (s) => String(s ?? '').normalize('NFD').replace(MARCAS, '').replace(INVISIBLES, '').toLowerCase().replace(/ς/g, 'σ');

/* Sin los signos de alrededor, de una sola pasada por cada lado (nada que se demore con un texto raro) */
function recortarBordes(s) {
  const l = Array.from(s);
  let a = 0, b = l.length;
  while (a < b && !LETRA.test(l[a])) a++;
  while (b > a && !LETRA.test(l[b - 1])) b--;
  return l.slice(a, b).join('');
}
export function claveDe(t) {
  /* Una palabra de la Bóveda es corta: se mira solo el principio (la ventana ya la limita a 80) */
  return recortarBordes(plano(String(t ?? '').slice(0, CLAVE_MAX * 4)).replace(/\s+/g, ' ')).slice(0, CLAVE_MAX);
}
/* Un texto largo (la definicion) como se busca en la Bóveda: igual que una palabra, pero entero */
export const textoBuscable = (s) => plano(s).replace(/\s+/g, ' ');

const objeto = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const PARTES = ['a', 'y', 'ti', 'f', 'u'];
/* Lo que dice una definicion (sin sus letras): dos notas con la misma firma dicen lo mismo */
export function firmaDe(a) {
  const o = objeto(a), r = o.r && typeof o.r === 'object' ? PARTES.map((k) => o.r[k] || '') : null;
  return JSON.stringify([o.t || '', o.d || '', r, o.rf || '']);
}

/* Las notas de definicion de un documento, en orden: { desde, hasta, attrs } (texto) o { area: true, attrs } (una nota sobre
   una pagina de PDF o de diseño: esas se cuentan, pero no se cambian desde aqui) */
export function definicionesDe(doc) {
  const lista = [];
  if (!doc || typeof doc.descendants !== 'function') return lista;
  let ultima = null;
  doc.descendants((n, pos) => {
    if (n.type.name === 'paginaLibre') {
      const objetos = objeto(n.attrs).objetos;
      for (const o of Array.isArray(objetos) ? objetos : []) {
        const m = objeto(objeto(o).marca);
        if (objeto(o).tipo === 'nota' && m.type === 'definicion') lista.push({ area: true, attrs: objeto(m.attrs) });
      }
      return false;
    }
    if (!n.isText) return true;
    const m = n.marks.find((x) => x.type.name === 'definicion');
    if (!m) return false;
    if (ultima && ultima.hasta === pos && ultima.marca.eq(m)) ultima.hasta = pos + n.nodeSize;
    else { ultima = { desde: pos, hasta: pos + n.nodeSize, marca: m, attrs: m.attrs }; lista.push(ultima); }
    return false;
  });
  return lista.map(({ marca, ...x }) => x);
}

/* La Bóveda de unos capitulos (sus documentos, en el orden del libro): Map clave → entrada
     { clave, base: { t, d, r, rf, ft, fd }, veces, lugares: [{ cap, desde, hasta }], areas, soloAqui, versiones }
   `veces`: las notas de la palabra (texto y areas, sin las «Solo aquí»); `versiones`: cuantas definiciones distintas tiene. */
export function entradasDe(docs) {
  const mapa = new Map();
  (Array.isArray(docs) ? docs : []).forEach((doc, cap) => {
    for (const x of definicionesDe(doc)) {
      const a = x.attrs, clave = claveDe(a.t);
      if (!clave) continue;
      let e = mapa.get(clave);
      if (!e) { e = { clave, base: null, veces: 0, lugares: [], areas: 0, soloAqui: 0, firmas: new Set() }; mapa.set(clave, e); }
      if (a.s) { e.soloAqui++; continue; }
      if (!e.base) e.base = { t: a.t, d: a.d || '', r: a.r && typeof a.r === 'object' ? { ...a.r } : null, rf: a.rf || '', ft: a.ft || '', fd: a.fd || '' };
      e.veces++;
      e.firmas.add(firmaDe(a));
      if (x.area) e.areas++; else e.lugares.push({ cap, desde: x.desde, hasta: x.hasta });
    }
  });
  for (const [k, e] of mapa) {
    if (!e.base) { mapa.delete(k); continue; }
    e.versiones = e.firmas.size;
    delete e.firmas;
  }
  return mapa;
}

/* Lo que una nota toma de la Bóveda: la palabra, lo que significa y de donde viene. Las letras (ft, fd) son de cada nota. */
export function datosDe(base) {
  const b = objeto(base), d = { t: b.t || '' };
  if (b.d) d.d = b.d;
  if (b.r && typeof b.r === 'object') d.r = { ...b.r };
  if (b.rf) d.rf = b.rf;
  return d;
}

/* Pone `datos` (la palabra y su definicion) en todas las notas de esas `claves` del documento de `tr`, menos las «Solo aquí» y
   la del tramo `excepto` ({ desde, hasta }: la que se esta guardando). Cada nota conserva sus letras. Devuelve cuantas cambio.
   Una marca puesta o quitada no mueve el texto: los tramos leidos al principio siguen valiendo. */
export function sincronizar(tr, claves, datos, { excepto = null } = {}) {
  const tipo = tr.doc.type.schema.marks.definicion;
  if (!tipo) return 0;
  const buscar = new Set([].concat(claves).filter(Boolean));
  const firma = firmaDe(datos);
  let n = 0;
  for (const x of definicionesDe(tr.doc)) {
    if (x.area || x.attrs.s || !buscar.has(claveDe(x.attrs.t))) continue;
    if (excepto && x.desde < excepto.hasta && x.hasta > excepto.desde) continue;
    if (firmaDe(x.attrs) === firma) continue;
    const attrs = { ...datosDe(datos), ...(x.attrs.ft ? { ft: x.attrs.ft } : {}), ...(x.attrs.fd ? { fd: x.attrs.fd } : {}) };
    tr.removeMark(x.desde, x.hasta, tipo);
    tr.addMark(x.desde, x.hasta, tipo.create(attrs));
    n++;
  }
  return n;
}

/* El texto de un bloque, letra comparable por letra, con de donde sale cada una:
     letras[i] = { c, desde, hasta, libre }   (hasta incluye los acentos o puntos que se quitaron despues de ella)
   Lo que no es texto (una formula, un salto) es un corte '\0' que ninguna palabra cruza. */
function letrasDe(bloque, inicio) {
  const letras = [];
  bloque.forEach((hijo, off) => {
    const pos = inicio + off;
    if (!hijo.isText) { letras.push({ c: '\0', desde: pos, hasta: pos, libre: false }); return; }
    const libre = !hijo.marks.some((m) => OCUPADO.has(m.type.name));
    let i = 0;
    for (const ch of hijo.text) {
      const p = plano(ch), desde = pos + i;
      i += ch.length;
      if (!p) { const u = letras[letras.length - 1]; if (u && u.hasta === desde) u.hasta = pos + i; continue; }
      /* Una entrada por unidad de texto (no por letra): asi el lugar de cada una en `texto` es el mismo que en `letras` */
      for (let k = 0; k < p.length; k++) letras.push({ c: /\s/.test(p[k]) ? ' ' : p[k], desde, hasta: pos + i, libre });
    }
  });
  return letras;
}

/* Donde aparecen SIN marcar las palabras de `claves` (un Set, o un Map de la Bóveda) en un documento: [{ clave, desde, hasta }],
   en orden. Palabra entera: «gracia» no se halla dentro de «gracias». Una de varias palabras se halla con cualquier espacio. */
export function libresDe(doc, claves) {
  const salida = [];
  if (!doc || typeof doc.descendants !== 'function') return salida;
  const porPrimera = new Map();
  for (const clave of claves instanceof Map ? claves.keys() : claves) {
    const partes = String(clave).match(PALABRA);
    if (!partes) continue;
    const lista = porPrimera.get(partes[0]) || [];
    lista.push({ clave, cuantas: partes.length });
    porPrimera.set(partes[0], lista);
  }
  if (!porPrimera.size) return salida;
  /* La mas larga primero: «Espíritu Santo» gana a «Espíritu» */
  for (const lista of porPrimera.values()) lista.sort((a, b) => b.cuantas - a.cuantas);
  /* Con pocas palabras (la ventana de una nota busca una), un bloque que no las trae ni se desarma letra por letra */
  const primeras = porPrimera.size <= 8 ? [...porPrimera.keys()] : null;
  doc.descendants((n, pos) => {
    if (SIN_BUSCAR.has(n.type.name)) return false;
    if (!n.isTextblock) return true;
    if (primeras) { const t = plano(n.textContent); if (!primeras.some((p) => t.includes(p))) return false; }
    const letras = letrasDe(n, pos + 1);
    const texto = letras.map((l) => l.c).join('');
    const palabras = [...texto.matchAll(PALABRA)].map((m) => ({ p: m[0], a: m.index, b: m.index + m[0].length }));
    for (let i = 0; i < palabras.length; i++) {
      const candidatas = porPrimera.get(palabras[i].p);
      if (!candidatas) continue;
      for (const { clave, cuantas } of candidatas) {
        const ultima = palabras[i + cuantas - 1];
        if (!ultima) continue;
        const a = palabras[i].a, b = ultima.b;
        if (texto.slice(a, b).replace(/ +/g, ' ') !== clave) continue;
        if (letras.slice(a, b).some((l) => !l.libre)) continue;
        salida.push({ clave, desde: letras[a].desde, hasta: letras[b - 1].hasta });
        i += cuantas - 1;
        break;
      }
    }
    return false;
  });
  return salida;
}

/* Marca esos tramos con la definicion `attrs` (un solo paso). Devuelve cuantos marco. Cada nota lleva su definicion entera:
   no mas de MARCAR_MAX de una vez por capitulo, para que el capitulo siga cabiendo al guardarse (TextoLibro.TOPE_BYTES). */
export const MARCAR_MAX = 300;
export function marcarLibres(tr, tramos, attrs) {
  const tipo = tr.doc.type.schema.marks.definicion;
  if (!tipo) return 0;
  let n = 0;
  for (const t of tramos) {
    if (n >= MARCAR_MAX) break;
    if (!(t.hasta > t.desde) || t.hasta > tr.doc.content.size) continue;
    tr.addMark(t.desde, t.hasta, tipo.create(attrs));
    n++;
  }
  return n;
}
