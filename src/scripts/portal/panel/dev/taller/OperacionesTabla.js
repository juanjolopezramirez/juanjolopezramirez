/* LO QUE SE LE HACE A UNA TABLA, sin pantalla: funciones sobre el estado del editor que devuelven una transaccion (o null). Un cambio es UNA
   transaccion: un solo Ctrl+Z. Las usan el panel de la derecha, el arrastre de los bordes y las pruebas (tools/test-tablas.mjs).

   Geometria: una celda es { left, top, right, bottom } en columnas y filas (right y bottom no entran), como el `TableMap` de
   prosemirror-tables. «Rect» es lo elegido: la celda del cursor o las celdas elegidas. */
import { CellSelection, TableMap } from '@tiptap/pm/tables';
import { LIMITES, LINEA_DEFECTO, anchoColValido, anchosDeNodo, anchosQueCaben, escalarAnchos, escribirLado, ladoLimpio, ponerAnchos } from '../../../../contenido/taller/tipos/tabla.js';

const ES_CELDA = (n) => n.type.name === 'tableCell' || n.type.name === 'tableHeader';

/* La tabla donde esta la seleccion: { pos (antes de ella), nodo, inicio (donde empieza su contenido), mapa } */
export function tablaEn(estado) {
  const sel = estado.selection;
  const $p = sel instanceof CellSelection ? sel.$anchorCell : sel.$from;
  for (let d = $p.depth; d > 0; d--) {
    const nodo = $p.node(d);
    if (nodo.type.name === 'table') return { pos: $p.before(d), nodo, inicio: $p.start(d), mapa: TableMap.get(nodo) };
  }
  return null;
}

/* Donde se pone lo que se inserta dentro de la celda donde esta el cursor: justo despues del bloque de la celda donde esta (o despues de la
   imagen o el boton elegidos). null si el cursor no esta en una celda, o hay varias celdas elegidas. */
export function posEnCelda(estado) {
  const sel = estado.selection;
  if (sel instanceof CellSelection) return null;
  const $p = sel.$from;
  for (let d = $p.depth; d > 0; d--) if (ES_CELDA($p.node(d))) return $p.depth === d ? sel.to : $p.after(d + 1);
  return null;
}
/* ¿El cursor esta en una celda? */
export const enTabla = (estado) => { const t = tablaEn(estado); return !!t && !!rectElegido(estado, t); };

/* Lo elegido como rect de la tabla: las celdas elegidas, o la celda del cursor (null si el cursor no esta en una celda) */
export function rectElegido(estado, t) {
  const sel = estado.selection;
  if (sel instanceof CellSelection) return t.mapa.rectBetween(sel.$anchorCell.pos - t.inicio, sel.$headCell.pos - t.inicio);
  const $p = sel.$from;
  for (let d = $p.depth; d > 0; d--) {
    if (ES_CELDA($p.node(d))) return t.mapa.findCell($p.before(d) - t.inicio);
  }
  return null;
}
export const rectDeTabla = (t) => ({ left: 0, top: 0, right: t.mapa.width, bottom: t.mapa.height });

/* Las celdas de la tabla, una vez cada una: { rel (donde empieza, desde el inicio de la tabla), nodo, left, top, right, bottom } */
const DE_CELDAS = new WeakMap();
export function celdasDe(t) {
  /* Una tabla (su nodo) no cambia nunca: se cuenta una vez. Una de 40 × 40 se mira varias veces con cada tecla que se escribe en una celda. */
  const guardada = DE_CELDAS.get(t.nodo);
  if (guardada) return guardada;
  const w = t.mapa.width, por = new Map(), nodos = new Map();
  /* Donde empieza cada celda (desde el inicio de la tabla: la fila abre con 1) sin buscarla una por una */
  t.nodo.forEach((fila, desdeFila) => fila.forEach((celda, desdeCelda) => nodos.set(desdeFila + 1 + desdeCelda, celda)));
  t.mapa.map.forEach((rel, i) => {
    const r = Math.floor(i / w), c = i % w, x = por.get(rel);
    if (!x) por.set(rel, { rel, nodo: nodos.get(rel), left: c, top: r, right: c + 1, bottom: r + 1 });
    else { x.right = Math.max(x.right, c + 1); x.bottom = Math.max(x.bottom, r + 1); }
  });
  const lista = [...por.values()];
  DE_CELDAS.set(t.nodo, lista);
  return lista;
}
const dentro = (c, r) => c.left >= r.left && c.right <= r.right && c.top >= r.top && c.bottom <= r.bottom;
export const celdasEnRect = (t, rect) => celdasDe(t).filter((c) => dentro(c, rect));

const poner = (tr, t, rel, attrs) => tr.setNodeMarkup(t.inicio + rel, null, { ...t.nodo.nodeAt(rel).attrs, ...attrs });

/* ---- Medidas ------------------------------------------------------------------------------------------------------------- */
/* TODAS las medidas de las columnas (mm) en UNA transaccion: cada celda dice las de las columnas que abarca. Acota cada una (4 a 400 mm).
   null si no son tantas como columnas, si alguna no es un numero o si nada cambia. */
export function fijarAnchos(estado, t, anchos) {
  if (!Array.isArray(anchos) || anchos.length !== t.mapa.width) return null;
  const w = anchos.map(anchoColValido);
  if (w.some((x) => x === null)) return null;
  const tr = estado.tr;
  for (const c of celdasDe(t)) {
    const quiero = w.slice(c.left, c.right), tiene = c.nodo.attrs.colwidth;
    if (!Array.isArray(tiene) || tiene.length !== quiero.length || tiene.some((x, k) => x !== quiero[k])) poner(tr, t, c.rel, { colwidth: quiero });
  }
  return tr.docChanged ? tr : null;
}
/* Lo que la tabla mide ahora, ya acotado a la caja del texto (`cajaMm`): una tabla vieja mas ancha que la caja se dibujaba achicada sin decirlo;
   la primera orden de anchos la deja guardada como se ve. */
export const anchosDibujados = (t, cajaMm) => anchosQueCaben(anchosDeNodo(t.nodo), cajaMm);
/* El ancho (mm) de las columnas `cols`: cada celda que las abarca dice el suyo. Un ancho fuera de rango se acota. Con `cajaMm` (la caja del
   texto), lo escrito se queda tal cual y las demas columnas ceden para que la tabla quepa. */
export function fijarAnchoColumnas(estado, t, cols, mm, cajaMm) {
  const w = anchoColValido(mm);
  if (w === null || !cols.length) return null;
  return fijarAnchos(estado, t, ponerAnchos(anchosDibujados(t, cajaMm), cols, w, cajaMm));
}
/* Todas las columnas con el mismo ancho, repartiendo `totalMm` */
export function repartirColumnas(estado, t, totalMm, cajaMm) {
  const n = t.mapa.width;
  return fijarAnchoColumnas(estado, t, Array.from({ length: n }, (_, i) => i), Math.floor((totalMm / n) * 10) / 10, cajaMm);
}
/* Toda la tabla: mide `mm` de ancho, con todas las columnas en proporcion (hasta la caja del texto). El campo «Ancho de la tabla» y la esquina. */
export function anchoDeTabla(estado, t, mm, cajaMm) {
  if (typeof mm !== 'number' || !Number.isFinite(mm) || mm <= 0) return null;
  return fijarAnchos(estado, t, escalarAnchos(anchosDibujados(t, cajaMm), mm, cajaMm));
}
/* «Al ancho de la hoja»: la tabla llena la caja del texto, con la proporcion de sus columnas */
export const alAnchoDeLaHoja = (estado, t, cajaMm) => (cajaMm > 0 ? anchoDeTabla(estado, t, cajaMm, cajaMm) : null);
/* «Columnas iguales»: todas del mismo ancho, con el mismo total de la tabla */
export function columnasIguales(estado, t, cajaMm) {
  const total = anchosDibujados(t, cajaMm).reduce((s, x) => s + x, 0), n = t.mapa.width;
  return fijarAnchos(estado, t, new Array(n).fill(Math.floor((total / n) * 10 + 1e-6) / 10));
}
/* El alto minimo (mm) de una fila; 0 la deja del alto de su texto */
export function fijarAltoFila(estado, t, fila, mm) {
  if (!(fila >= 0 && fila < t.mapa.height) || typeof mm !== 'number' || !Number.isFinite(mm)) return null;
  let rel = 0;
  for (let i = 0; i < fila; i++) rel += t.nodo.child(i).nodeSize;
  const alto = mm > 0 ? Math.min(LIMITES.altoMaxMm, Math.round(mm * 10) / 10) : null;
  return estado.tr.setNodeMarkup(t.inicio + rel, null, { ...t.nodo.child(fila).attrs, alto });
}
/* Lo propio de la tabla (relleno, linea de siempre, descripcion) */
export const ponerEnTabla = (estado, t, attrs) => estado.tr.setNodeMarkup(t.pos, null, { ...t.nodo.attrs, ...attrs });
/* Lo propio de cada celda elegida (alineacion, fondo, relleno…) */
export function ponerEnCeldas(estado, t, rect, attrs) {
  const tr = estado.tr;
  for (const c of celdasEnRect(t, rect)) poner(tr, t, c.rel, attrs);
  return tr.docChanged ? tr : null;
}

/* Las celdas de una fila o columna NUEVA (en `nuevo`) toman la linea que comparten con la de al lado (`ref`): la de abajo de la de arriba, etc.
   Una celda que ya existia y solo se estiro sobre la fila nueva (una union) no se toca. Va en la misma transaccion de quien agrego la fila. */
export function heredarLineas(tr, pos, eje, nuevo, ref) {
  const nodo = tr.doc.nodeAt(pos);
  if (!nodo || nodo.type.name !== 'table') return;
  const mapa = TableMap.get(nodo), w = mapa.width, h = mapa.height, inicio = pos + 1, vistas = new Set();
  if (nuevo < 0 || ref < 0 || nuevo >= (eje === 'fila' ? h : w) || ref >= (eje === 'fila' ? h : w)) return;
  for (let k = 0; k < (eje === 'fila' ? w : h); k++) {
    const relN = mapa.map[eje === 'fila' ? nuevo * w + k : k * w + nuevo], relR = mapa.map[eje === 'fila' ? ref * w + k : k * w + ref];
    if (relN === relR || vistas.has(relN)) continue;
    vistas.add(relN);
    const cn = nodo.nodeAt(relN), cr = nodo.nodeAt(relR), despues = ref < nuevo, a = cr.attrs, lados = {};
    if (eje === 'fila') { const c = despues ? a.bb : a.bt; Object.assign(lados, { bt: c, bb: c, bl: a.bl, br: a.br }); } else { const c = despues ? a.br : a.bl; Object.assign(lados, { bl: c, br: c, bt: a.bt, bb: a.bb }); }
    tr.setNodeMarkup(inicio + relN, null, { ...cn.attrs, ...lados });
  }
}

/* ---- Las lineas ---------------------------------------------------------------------------------------------------------- */
export const TIPOS_DE_LINEA = ['contorno', 'h', 'v', 'todas', 't', 'b', 'l', 'r'];
/* Los bordes de un tipo de linea dentro de `r`: { h: [{ y, x0, x1 }], v: [{ x, y0, y1 }] } */
export function bordesDe(r, tipo) {
  const H = [], V = [];
  const arriba = () => H.push({ y: r.top, x0: r.left, x1: r.right }), abajo = () => H.push({ y: r.bottom, x0: r.left, x1: r.right });
  const izq = () => V.push({ x: r.left, y0: r.top, y1: r.bottom }), der = () => V.push({ x: r.right, y0: r.top, y1: r.bottom });
  const entre = () => { for (let y = r.top + 1; y < r.bottom; y++) H.push({ y, x0: r.left, x1: r.right }); };
  const entreV = () => { for (let x = r.left + 1; x < r.right; x++) V.push({ x, y0: r.top, y1: r.bottom }); };
  if (tipo === 'contorno' || tipo === 'todas') { arriba(); abajo(); izq(); der(); }
  if (tipo === 'h' || tipo === 'todas') entre();
  if (tipo === 'v' || tipo === 'todas') entreV();
  if (tipo === 't') arriba();
  if (tipo === 'b') abajo();
  if (tipo === 'l') izq();
  if (tipo === 'r') der();
  return { h: H, v: V };
}

/* Los cambios de lados por celda: Map(rel → { bt, br, bb, bl }). Una linea es de las dos celdas que la comparten: se escribe en las dos. */
export function ladosParaLinea(t, rect, tipo, valor) {
  const { h, v } = bordesDe(rect, tipo), cambios = new Map();
  const toca = (c, k) => { if (!cambios.has(c.rel)) cambios.set(c.rel, {}); cambios.get(c.rel)[k] = valor; };
  for (const c of celdasDe(t)) {
    for (const e of h) if (c.left < e.x1 && c.right > e.x0) { if (c.bottom === e.y) toca(c, 'bb'); if (c.top === e.y) toca(c, 'bt'); }
    for (const e of v) if (c.top < e.y1 && c.bottom > e.y0) { if (c.right === e.x) toca(c, 'br'); if (c.left === e.x) toca(c, 'bl'); }
  }
  return cambios;
}
export function aplicarLinea(estado, t, rect, tipo, linea) {
  const valor = typeof linea === 'string' ? ladoLimpio(linea) : escribirLado(linea);
  if (valor === '' && linea !== '') return null;
  const tr = estado.tr;
  for (const [rel, lados] of ladosParaLinea(t, rect, tipo, valor)) poner(tr, t, rel, lados);
  return tr.docChanged ? tr : null;
}
/* Lo que dice la primera linea de ese tipo: la de la celda o, si no dice nada, la de siempre de la tabla ('' si no hay ninguna) */
export function leerLinea(t, rect, tipo) {
  const { h, v } = bordesDe(rect, tipo);
  const valor = (c, k) => ladoLimpio(c.nodo.attrs[k]) || ladoLimpio(t.nodo.attrs.borde) || LINEA_DEFECTO;
  /* La primera celda que toca algun borde de ese tipo (el mismo orden de ladosParaLinea), sin recorrerlas todas */
  for (const c of celdasDe(t)) {
    for (const e of h) if (c.left < e.x1 && c.right > e.x0) { if (c.bottom === e.y) return valor(c, 'bb'); if (c.top === e.y) return valor(c, 'bt'); }
    for (const e of v) if (c.top < e.y1 && c.bottom > e.y0) { if (c.right === e.x) return valor(c, 'br'); if (c.left === e.x) return valor(c, 'bl'); }
  }
  return '';
}
