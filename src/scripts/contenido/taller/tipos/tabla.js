/* LAS TABLAS DEL LIBRO (etapas 8 y 9 del plan del Taller de 2026-12-05).

   Un bloque de texto corrido que cruza paginas: las filas nunca se parten, la fila de encabezado se repite arriba de cada hoja y la
   mesa y el PDF las ponen en la misma hoja (el mismo CSS, el mismo motor: tools/mesa-tablas.mjs lo comprueba hoja por hoja).

   LO QUE SE GUARDA (solo lo pedido: una tabla sin nada especial no lleva ni una clave de mas)
     tabla (table)       pad (mm, relleno de las celdas), borde (la linea de siempre), alinear («centro»: una tabla mas angosta que la hoja va al
                         centro; sin nada, a la izquierda), descripcion (para el lector de pantalla)
     fila (tableRow)     alto (mm, minimo)
     celda (tableCell / tableHeader)
                         colspan, rowspan (1 a 10), colwidth (mm, uno por columna que abarca), alinear, valign, fondo, pad (mm),
                         bt / br / bb / bl: una linea por lado, como «1.5s#112233» (grosor en pt, estilo, color) o «n» (ninguna)
   Una celda lleva parrafos, listas, imagenes (png, jpg, webp: un SVG se vuelve PNG al subirlo) y botones en su linea.

   LAS LINEAS NO SON `border`. Un borde de CSS cambia la medida de la celda segun la pantalla (se redondea a pixeles del aparato) y
   la mesa y el PDF dejarian de cortar en la misma fila. Cada celda dibuja las suyas en una capa encima (`::after`) que no ocupa
   sitio: el alto de una fila es solo su contenido y su relleno. Como el navegador redondea el grosor a pixeles de 0,75 pt, el
   grosor se guarda ya en multiplos de 0,75 pt (de 0,75 a 12): lo que se pide es lo que se ve. Una linea compartida es de UNA celda:
   la de arriba o la de la izquierda del lado de adentro (derecha y abajo de cada celda); arriba y a la izquierda solo las dibujan
   las celdas de la primera fila y de la primera columna. Asi nunca se suman dos lineas en el mismo borde. */
import { objeto, texto } from '../../comun.js';
import { colorValido } from '../marcas.js';
import { alineacion, el, txt } from './ayuda.js';

export const tipo = 'tabla';
export const nodos = ['table', 'tableRow', 'tableCell', 'tableHeader'];
export const contextos = ['texto'];
export const contiene = 'bloques';
export const editor = 'tabla';
/* Una celda vacia lleva un parrafo; una fila o una tabla sin nada las arregla `arreglar` */
export const minimo = (nombre) => nombre === 'tableCell' || nombre === 'tableHeader';

export const LIMITES = Object.freeze({
  filas: 40, columnas: 40, span: 10,
  anchoMinMm: 4, anchoMaxMm: 400, anchoDefectoMm: 30, anchoVacioMm: 10,
  altoMaxMm: 400, padMaxMm: 10, padDefectoMm: 1.5,
  lineaMinPt: 0.75, lineaMaxPt: 12, lineaPasoPt: 0.75,
  descripcionMax: 200
});

/* Lo que puede vivir dentro de una celda y de lo que la rodea. Lo demas queda como texto (limpiarNodo lo vuelve parrafo). */
export const DENTRO_DE_TABLA = new Set(['paragraph', 'bulletList', 'orderedList', 'listItem', 'imagen', 'boton', 'table', 'tableRow', 'tableCell', 'tableHeader']);
/* … y las que no se anidan: una tabla dentro de una celda se vuelve texto */
export const CELDAS = new Set(['tableCell', 'tableHeader']);

const finito = (v) => typeof v === 'number' && Number.isFinite(v);
const redondo = (v, pasos) => Math.round(v * pasos) / pasos;
const acotar = (v, min, max) => Math.min(max, Math.max(min, v));
export const spanValido = (v) => (Number.isInteger(v) ? acotar(v, 1, LIMITES.span) : 1);
const mmValido = (v, min, max) => (finito(v) ? redondo(acotar(v, min, max), 10) : null);
export const anchoColValido = (v) => mmValido(v, LIMITES.anchoMinMm, LIMITES.anchoMaxMm);

/* ---- Las lineas ----------------------------------------------------------------------------------------------------------- */
const ESTILOS = { s: 'solid', d: 'dashed', p: 'dotted' };
const RE_LADO = /^(\d{1,2}(?:\.\d{1,2})?)([sdp])(#[0-9a-f]{6})?$/;
/* Una linea de la forma «1.5s#112233»: lo que no es una linea es '' (la de siempre); «n» es «sin linea» */
export const LINEA_DEFECTO = '0.75s';
export function ladoLimpio(v) {
  if (v === 'n') return 'n';
  const m = typeof v === 'string' ? RE_LADO.exec(v) : null;
  if (!m) return '';
  const g = Number(m[1]);
  if (!(g > 0)) return 'n';
  const pasos = acotar(Math.round(g / LIMITES.lineaPasoPt), 1, LIMITES.lineaMaxPt / LIMITES.lineaPasoPt);
  return `${+(pasos * LIMITES.lineaPasoPt).toFixed(2)}${m[2]}${m[3] || ''}`;
}
/* → { g (pt), e ('solid' | 'dashed' | 'dotted' | 'none'), c ('' o #rrggbb) } */
export function leerLado(v) {
  const t = ladoLimpio(v) || LINEA_DEFECTO;
  if (t === 'n') return { g: 0, e: 'none', c: '' };
  const m = RE_LADO.exec(t);
  return { g: Number(m[1]), e: ESTILOS[m[2]], c: m[3] || '' };
}
const LETRA_DE = { solid: 's', dashed: 'd', dotted: 'p' };
export function escribirLado({ g, e, c }) {
  if (e === 'none' || !(g > 0)) return 'n';
  return ladoLimpio(`${g}${LETRA_DE[e] || 's'}${colorValido(c)}`);
}
/* El valor de `border-*` de la capa de lineas */
export function cssLado(v) {
  const l = leerLado(v);
  return l.e === 'none' ? 'none' : `${l.g}pt ${l.e} ${l.c || 'currentcolor'}`;
}

/* ---- Los datos de cada nodo ----------------------------------------------------------------------------------------------- */
const VALIGN = ['arriba', 'centro', 'abajo'];
export function datos(nombre, a) {
  const o = objeto(a), s = {};
  if (nombre === 'table') {
    const pad = mmValido(o.pad, 0, LIMITES.padMaxMm), borde = ladoLimpio(o.borde), d = texto(o.descripcion, LIMITES.descripcionMax);
    if (pad !== null && pad !== LIMITES.padDefectoMm) s.pad = pad;
    if (borde && borde !== LINEA_DEFECTO) s.borde = borde;
    if (o.alinear === 'centro') s.alinear = 'centro';
    if (d) s.descripcion = d;
    return s;
  }
  if (nombre === 'tableRow') {
    const alto = mmValido(o.alto, 0, LIMITES.altoMaxMm);
    if (alto) s.alto = alto;
    return s;
  }
  const cs = spanValido(o.colspan), rs = spanValido(o.rowspan);
  if (cs > 1) s.colspan = cs;
  if (rs > 1) s.rowspan = rs;
  if (Array.isArray(o.colwidth)) {
    /* Un cero es «esta columna no tiene medida» (una columna nueva dentro de una union la trae asi): vale el ancho de siempre, no el minimo */
    const w = o.colwidth.slice(0, cs).map((x) => (finito(x) && x <= 0 ? 0 : anchoColValido(x)));
    if (w.length === cs && w.every((x) => x !== null) && w.some((x) => x > 0)) s.colwidth = w;
  }
  const al = alineacion(o.alinear);
  if (al) s.alinear = al;
  if (VALIGN.includes(o.valign) && o.valign !== 'arriba') s.valign = o.valign;
  const fondo = colorValido(o.fondo);
  if (fondo) s.fondo = fondo;
  const pad = mmValido(o.pad, 0, LIMITES.padMaxMm);
  if (pad !== null) s.pad = pad;
  for (const k of ['bt', 'br', 'bb', 'bl']) { const l = ladoLimpio(o[k]); if (l) s[k] = l; }
  return s;
}

/* ---- La rejilla ------------------------------------------------------------------------------------------------------------ */
/* `filas`: una lista de filas, y cada fila una lista de los atributos de sus celdas ({ colspan, rowspan, colwidth, … }).
   → { ancho (columnas), alto (filas), celdas: [{ fila, indice (en su fila), col, cols, filas }] } donde cada una dice donde empieza y
   cuanto abarca. Una celda que se sale se acota; un hueco no se llena (eso lo hace `arreglar`). */
export function rejilla(filas) {
  const ocupado = [], celdas = [];
  let ancho = 0;
  (Array.isArray(filas) ? filas : []).forEach((fila, r) => {
    if (!ocupado[r]) ocupado[r] = new Set();
    let c = 0;
    (Array.isArray(fila) ? fila : []).forEach((celda, i) => {
      while (ocupado[r].has(c)) c++;
      const a = objeto(celda), cols = spanValido(a.colspan), n = spanValido(a.rowspan);
      celdas.push({ fila: r, indice: i, col: c, cols, filas: n });
      for (let dr = 0; dr < n; dr++) {
        if (!ocupado[r + dr]) ocupado[r + dr] = new Set();
        for (let dc = 0; dc < cols; dc++) ocupado[r + dr].add(c + dc);
      }
      c += cols;
    });
  });
  for (const f of ocupado) if (f && f.size) ancho = Math.max(ancho, Math.max(...f) + 1);
  return { ancho, alto: Array.isArray(filas) ? filas.length : 0, celdas };
}

/* El ancho de cada columna en mm. Cada celda dice el de las que abarca (`colwidth`); el primero que se encuentra manda, lo que nadie dice
   es el de siempre, y todo queda entre el minimo y el maximo. */
export function anchosDeColumnas(filas, rej = rejilla(filas)) {
  const w = new Array(rej.ancho).fill(null);
  for (const c of rej.celdas) {
    const cw = objeto(filas[c.fila][c.indice]).colwidth;
    if (!Array.isArray(cw)) continue;
    for (let j = 0; j < c.cols; j++) if (w[c.col + j] === null && finito(cw[j]) && cw[j] > 0) w[c.col + j] = cw[j];
  }
  return w.map((x) => (x === null ? LIMITES.anchoDefectoMm : acotar(x, LIMITES.anchoMinMm, LIMITES.anchoMaxMm)));
}

/* Lo mismo de un nodo vivo del editor (una tabla de ProseMirror): sus filas y las celdas de cada una */
export const atributosDeFilas = (tabla) => {
  const filas = [];
  tabla.forEach((fila) => { const c = []; fila.forEach((celda) => c.push(celda.attrs)); filas.push(c); });
  return filas;
};
/* Se cuenta una vez por nodo (un nodo no cambia): quien lo pide recibe su propia copia */
const ANCHOS = new WeakMap();
export const anchosDeNodo = (tabla) => {
  let a = ANCHOS.get(tabla);
  if (!a) { a = anchosDeColumnas(atributosDeFilas(tabla)); ANCHOS.set(tabla, a); }
  return a.slice();
};

/* ---- Las medidas que caben ------------------------------------------------------------------------------------------------ */
/* Todo en mm, con un decimal (la rejilla de las medidas guardadas). `cajaMm` es lo que mide la caja del texto; 0 o nada es «sin caja» (no se toca).
   LO GUARDADO ES LO DIBUJADO: la tabla se dibuja con `min(suma, 100%)`; si la suma pasara de la caja el navegador la achicaria sin decirlo, y el
   panel y el arrastre hablarian de milimetros que no se ven. Por eso toda orden que escribe anchos los deja ya sumando lo que cabe. */
const abajo = (v) => Math.floor(v * 10 + 1e-6) / 10;
const sumaMm = (a) => a.reduce((s, x) => s + x, 0);
/* La caja del texto, en px de la pantalla (enteros), a mm hacia abajo: nunca mas de lo que cabe */
export const cajaEnMm = (px) => (finito(px) && px > 0 ? abajo((px * 25.4) / 96) : 0);
const ESPACIO = 0.05;
/* Quita mm a las columnas de `w` que estan sobre su piso (`pisos`: un numero, o uno por columna), en proporcion a lo que les sobra, hasta que la
   suma quepa en `cajaMm`. Cambia `w`. */
function recortar(w, cajaMm, pisos = LIMITES.anchoMinMm) {
  const piso = (i) => (Array.isArray(pisos) ? pisos[i] : pisos);
  for (let vuelta = 0; vuelta < w.length + 2; vuelta++) {
    const sobra = sumaMm(w) - cajaMm;
    if (sobra <= ESPACIO) break;
    const libres = w.map((x, i) => (x > piso(i) + 1e-9 ? i : -1)).filter((i) => i >= 0), holgura = libres.reduce((s, i) => s + (w[i] - piso(i)), 0);
    if (!libres.length) break;
    for (const i of libres) w[i] = Math.max(piso(i), abajo(w[i] - (sobra * (w[i] - piso(i))) / holgura));
  }
  return w;
}
/* Si la suma pasa de la caja, TODAS las columnas se escalan (con su proporcion) hasta que quepan, sin bajar de 4 mm. */
export function anchosQueCaben(anchos, cajaMm) {
  const w = (Array.isArray(anchos) ? anchos : []).slice();
  if (!(cajaMm > 0) || sumaMm(w) <= cajaMm + ESPACIO) return w;
  const k = cajaMm / sumaMm(w);
  return recortar(w.map((x) => Math.max(LIMITES.anchoMinMm, abajo(x * k))), cajaMm);
}
/* Mover el borde DERECHO de la columna `i` (el que arrastra el mouse) por `deltaMm`:
     · borde de adentro: lo que gana la columna lo pierde la de al lado y la suma no cambia (ninguna baja de 4 ni pasa de 400);
     · el borde de afuera (la ultima columna): cambia solo la ultima y la tabla crece o se achica, hasta la caja del texto. */
export function moverBorde(anchos, i, deltaMm, cajaMm) {
  const w = (Array.isArray(anchos) ? anchos : []).slice();
  if (!Number.isInteger(i) || i < 0 || i >= w.length || !finito(deltaMm)) return w;
  const { anchoMinMm: min, anchoMaxMm: max } = LIMITES;
  if (i < w.length - 1) {
    const s = w[i] + w[i + 1], quiero = Math.round((w[i] + deltaMm) * 10) / 10;
    const nuevo = Math.min(Math.min(max, s - min), Math.max(Math.max(min, s - max), quiero));
    w[i] = Math.round(nuevo * 10) / 10;
    w[i + 1] = Math.round((s - w[i]) * 10) / 10;
    return w;
  }
  const otras = sumaMm(w) - w[i], tope = cajaMm > 0 ? Math.min(max, abajo(cajaMm - otras)) : max;
  w[i] = Math.round(Math.max(min, Math.min(tope, w[i] + deltaMm)) * 10) / 10;
  return w;
}
/* Una medida escrita en las columnas `cols`: se queda tal cual, y las demas ceden para que todo quepa (si ni asi cabe, la escrita se acota). */
export function ponerAnchos(anchos, cols, mm, cajaMm) {
  const w = (Array.isArray(anchos) ? anchos : []).slice(), v = anchoColValido(mm);
  if (v === null) return w;
  for (const c of cols) if (c >= 0 && c < w.length) w[c] = v;
  if (!(cajaMm > 0) || sumaMm(w) <= cajaMm + ESPACIO) return w;
  const propias = new Set(cols.filter((c) => c >= 0 && c < w.length)), ajenas = w.map((x, i) => (propias.has(i) ? -1 : i)).filter((i) => i >= 0);
  const fijas = sumaMm(w) - ajenas.reduce((s, i) => s + w[i], 0), sitio = cajaMm - fijas;
  if (ajenas.length && sitio >= ajenas.length * LIMITES.anchoMinMm) {
    const e = recortar(ajenas.map((i) => w[i]), sitio);
    ajenas.forEach((i, k) => { w[i] = e[k]; });
    return w;
  }
  /* Ni las demas en 4 mm hacen sitio: se acota lo escrito a lo que queda (las demas, en el minimo) */
  ajenas.forEach((i) => { w[i] = LIMITES.anchoMinMm; });
  const cada = Math.max(LIMITES.anchoMinMm, abajo((cajaMm - ajenas.length * LIMITES.anchoMinMm) / Math.max(1, propias.size)));
  for (const c of propias) w[c] = Math.min(v, cada);
  return w;
}

/* TODA la tabla: todas las columnas en proporcion hasta que la tabla mida `totalMm` (con tope en la caja y en 4 a 400 mm por columna).
   Lo que no es un numero positivo no cambia nada. */
export function escalarAnchos(anchos, totalMm, cajaMm) {
  const w = (Array.isArray(anchos) ? anchos : []).slice(), { anchoMinMm: min, anchoMaxMm: max } = LIMITES;
  if (!w.length || !finito(totalMm) || totalMm <= 0 || !(sumaMm(w) > 0)) return w;
  const meta = Math.max(min * w.length, Math.min(max * w.length, cajaMm > 0 ? Math.min(totalMm, abajo(cajaMm)) : totalMm)), k = meta / sumaMm(w);
  const e = w.map((x) => Math.min(max, Math.max(min, abajo(x * k))));
  if (sumaMm(e) > meta + ESPACIO) recortar(e, meta);
  /* Lo que el redondeo dejo sin repartir (menos de 0,1 mm por columna) va a las mas anchas, de 0,1 en 0,1 */
  const orden = e.map((_, i) => i).sort((i, j) => e[j] - e[i]);
  for (let vuelta = 0; vuelta < 4 && meta - sumaMm(e) >= 0.1 - 1e-9; vuelta++) {
    for (const i of orden) if (meta - sumaMm(e) >= 0.1 - 1e-9 && e[i] + 0.1 <= max + 1e-9) e[i] = Math.round((e[i] + 0.1) * 10) / 10;
  }
  return e;
}

/* ---- Ajustar al contenido ----------------------------------------------------------------------------------------------------- */
const arribaDec = (v) => Math.ceil(v * 10 - 1e-6) / 10;
/* Lo que pide lo escrito de cada columna, acotado: { mn, mx } (mm). Una columna sin nada escrito mide 10 mm: asi se puede agarrar. */
function pedidos(min, max, vacias) {
  if (!Array.isArray(min) || !Array.isArray(max) || !min.length || min.length !== max.length || ![...min, ...max].every(finito)) return null;
  const mn = min.map((x, i) => (vacias && vacias[i] ? LIMITES.anchoVacioMm : acotar(arribaDec(x), LIMITES.anchoMinMm, LIMITES.anchoMaxMm)));
  const mx = max.map((x, i) => (vacias && vacias[i] ? LIMITES.anchoVacioMm : Math.max(mn[i], acotar(arribaDec(x), LIMITES.anchoMinMm, LIMITES.anchoMaxMm))));
  return { mn, mx };
}
/* TODA la tabla: lo que pide cada columna escrita (`min`: su palabra mas larga; `max`: todo en una linea), repartido con la regla de las tablas de
   HTML y de Word: si todo cabe en una linea, cada una mide lo suyo; si no, cada una recibe su minimo y lo que sobra de la hoja se reparte en
   proporcion a lo que le falta para su maximo; si ni los minimos caben, se achican todas (una palabra larga se parte, no se sale de la hoja). */
export function repartoAuto(min, max, cajaMm, vacias = []) {
  const p = pedidos(min, max, vacias);
  if (!p) return [];
  const { mn, mx } = p, sMax = sumaMm(mx), sMin = sumaMm(mn);
  let w;
  if (!(cajaMm > 0) || sMax <= cajaMm + ESPACIO) w = mx.slice();
  else if (sMin >= cajaMm) w = mn.slice();
  else {
    const extra = cajaMm - sMin, falta = sumaMm(mx) - sMin;
    w = mn.map((x, i) => abajo(x + (falta > 0 ? (extra * (mx[i] - mn[i])) / falta : 0)));
  }
  return anchosQueCaben(w.map((x) => Math.round(x * 10) / 10), cajaMm);
}
/* UNA columna (el doble clic en su borde): toma lo que pide lo escrito en una linea. Si la tabla ya no cabe en la hoja, las demas ceden hasta su
   minimo (su palabra mas larga); si ni asi cabe, la propia se queda con lo que queda; y si ni los minimos de todas caben, se achica la tabla. */
export function ajustarUna(anchos, min, max, i, cajaMm, vacias = []) {
  const w = (Array.isArray(anchos) ? anchos : []).slice(), p = pedidos(min, max, vacias);
  if (!p || p.mn.length !== w.length || !Number.isInteger(i) || i < 0 || i >= w.length) return w;
  w[i] = p.mx[i];
  if (!(cajaMm > 0) || sumaMm(w) <= cajaMm + ESPACIO) return w;
  const pisos = p.mn.map((x, j) => (j === i ? w[i] : Math.min(x, w[j])));
  recortar(w, cajaMm, pisos);
  if (sumaMm(w) <= cajaMm + ESPACIO) return w;
  const otras = sumaMm(w) - w[i];
  if (otras + LIMITES.anchoMinMm <= cajaMm) { w[i] = Math.max(LIMITES.anchoMinMm, abajo(cajaMm - otras)); return w; }
  return anchosQueCaben(w, cajaMm);
}

/* ¿La primera fila es de encabezado? Todas sus celdas son de encabezado y ninguna baja a la fila de abajo (el encabezado se repite sola) */
export function hayEncabezado(filas) {
  const f = Array.isArray(filas) ? filas[0] : null;
  return !!f && Array.isArray(f.content) && f.content.length > 0 && f.content.every((c) => objeto(c).type === 'tableHeader' && spanValido(objeto(objeto(c).attrs).rowspan) === 1);
}

/* ---- Ordenar lo que llega --------------------------------------------------------------------------------------------------- */
const celdaVacia = (tipoDeCelda = 'tableCell') => ({ type: tipoDeCelda, attrs: {}, content: [{ type: 'paragraph', attrs: { capital: false, alinear: '' } }] });
const envolver = (n, tipoDeCelda = 'tableCell') => ({ type: tipoDeCelda, attrs: {}, content: [n] });

/* Un nodo ya limpio (limpiarNodo) por sus hijos: la fila que no es fila, la celda que no es celda, el hueco, el span que se sale. Nada de
   texto se pierde: lo que no es de la forma se envuelve. */
export function arreglar(nombre, attrs, hijos, cuenta) {
  const sube = (n) => { if (cuenta) cuenta.descartados++; return n; };
  if (nombre === 'tableCell' || nombre === 'tableHeader') return hijos;
  if (nombre === 'tableRow') {
    return hijos.map((h) => (CELDAS.has(h.type) ? h : envolver(sube(h))));
  }
  /* la tabla */
  let filas = hijos.map((h) => (h.type === 'tableRow' ? h : { type: 'tableRow', attrs: {}, content: [envolver(sube(h))] }));
  if (filas.length > LIMITES.filas) { if (cuenta) { cuenta.descartados += filas.length - LIMITES.filas; cuenta.recortes = (cuenta.recortes || 0) + filas.length - LIMITES.filas; } filas = filas.slice(0, LIMITES.filas); }
  if (!filas.length) return [{ type: 'tableRow', attrs: {}, content: [celdaVacia()] }];
  /* Una celda de encabezado no se une hacia abajo (el encabezado se repite sola arriba de cada hoja): si llega asi, esa celda pasa a ser una
     celda normal y nada se corre ni se pierde. El editor no deja crearla (nodos/tabla.js). */
  if (filas[0] && (filas[0].content || []).length && filas[0].content.every((c) => c.type === 'tableHeader')) {
    filas[0] = { ...filas[0], content: filas[0].content.map((c) => (spanValido(objeto(c.attrs).rowspan) > 1 ? { ...c, type: 'tableCell' } : c)) };
  }
  const encabezado = hayEncabezado(filas);
  const ocupado = filas.map(() => new Set());
  const nuevas = filas.map((f, r) => {
    const salida = [];
    let c = 0;
    for (const x of f.content || []) {
      while (ocupado[r].has(c)) c++;
      if (c >= LIMITES.columnas) { sube(x); if (cuenta) cuenta.recortes = (cuenta.recortes || 0) + 1; continue; }
      const a = { ...objeto(x.attrs) };
      let libres = 0;
      const pide = Math.min(spanValido(a.colspan), LIMITES.columnas - c);
      while (libres < pide && !ocupado[r].has(c + libres)) libres++;
      const cols = Math.max(1, libres);
      const n = encabezado && r === 0 ? 1 : Math.min(spanValido(a.rowspan), filas.length - r);
      if (cols > 1) a.colspan = cols; else delete a.colspan;
      if (n > 1) a.rowspan = n; else delete a.rowspan;
      if (Array.isArray(a.colwidth)) { a.colwidth = a.colwidth.slice(0, cols); if (a.colwidth.length !== cols) delete a.colwidth; }
      for (let dr = 0; dr < n; dr++) for (let dc = 0; dc < cols; dc++) ocupado[r + dr].add(c + dc);
      salida.push({ ...x, attrs: a });
      c += cols;
    }
    return { ...f, content: salida };
  });
  const ancho = Math.max(1, ...ocupado.map((s) => (s.size ? Math.max(...s) + 1 : 0)));
  return nuevas.map((f, r) => {
    const falta = [];
    for (let c = 0; c < ancho; c++) if (!ocupado[r].has(c)) falta.push(c);
    /* un hueco siempre queda al final de la fila: las celdas se pusieron de izquierda a derecha en el primer lugar libre */
    return falta.length ? { ...f, content: [...f.content, ...falta.map(() => celdaVacia(encabezado && r === 0 ? 'tableHeader' : 'tableCell'))] } : f;
  });
}

/* ---- La salida (PDF y libro web) ------------------------------------------------------------------------------------------- */
const ALINEA_CSS = { izquierda: 'left', centro: 'center', derecha: 'right', justificado: 'justify' };
const VALIGN_CSS = { arriba: 'top', centro: 'middle', abajo: 'bottom' };

/* El estilo de UNA celda: solo lo que ella pidio; lo de siempre lo pone el CSS del libro (cssTabla) */
/* La alineacion de una celda que mueve a sus botones: una clase, porque un css no puede leer el `text-align` de su celda. Solo centro y derecha: izquierda,
   justificado y sin alinear dejan a los botones donde siempre (CSS_TABLA, al final). La mesa (nodos/tabla.js) pone la misma clase. */
export function claseDeCelda(a) {
  const al = datos('tableCell', a).alinear;
  return al === 'centro' || al === 'derecha' ? `tb-al-${al}` : '';
}
export function estiloDeCelda(a) {
  const o = datos('tableCell', a), e = {};
  if (o.alinear) e['text-align'] = ALINEA_CSS[o.alinear];
  if (o.valign) e['vertical-align'] = VALIGN_CSS[o.valign];
  if (o.fondo) e['background-color'] = o.fondo;
  /* El relleno propio de la celda es la misma variable de la tabla, puesta en la celda: `padding` no es de lo permitido en una hoja */
  if (o.pad !== undefined) e['--tb-p'] = `${o.pad}mm`;
  for (const [k, v] of [['bt', '--tb-t'], ['br', '--tb-r'], ['bb', '--tb-b'], ['bl', '--tb-l']]) if (o[k]) e[v] = cssLado(o[k]);
  return e;
}
/* El de la tabla: su ancho (lo que suman las columnas, sin pasar de la caja del texto), el relleno y la linea de siempre */
export function estiloDeTabla(a, anchos) {
  /* Mas de 999 mm no cabe en ninguna hoja: la caja del texto manda (min con 100 %), y el numero cabe en la regla de armar.js */
  const o = datos('table', a), total = Math.min(999, redondo(anchos.reduce((s, x) => s + x, 0), 10)), e = { width: `min(${total}mm, 100%)` };
  if (o.pad !== undefined) e['--tb-p'] = `${o.pad}mm`;
  if (o.borde) e['--tb-d'] = cssLado(o.borde);
  return e;
}

const filasWeb = (n) => (Array.isArray(n.content) ? n.content : []);
/* La tabla de verdad. Las filas y las celdas ya vienen como arbol (`hijos`), una por una; aqui se arma lo que depende del lugar de cada una:
   las columnas, el encabezado repetido (thead), a que cruces llega cada linea de afuera, y su `scope` para el lector de pantalla. */
function armarTabla(n, hijos) {
  const filas = filasWeb(n), atributos = filas.map((f) => (Array.isArray(f.content) ? f.content : []).map((c) => objeto(c.attrs)));
  const rej = rejilla(atributos), anchos = anchosDeColumnas(atributos, rej), total = anchos.reduce((s, x) => s + x, 0);
  const colgroup = el('colgroup', '', anchos.map((w) => el('col', '', [], {}, { width: `${redondo((w / total) * 100, 10000)}%` })));
  const enc = hayEncabezado(filas);
  const lugar = new Map(rej.celdas.map((c) => [`${c.fila}:${c.indice}`, c]));
  const trs = hijos.map((tr, r) => {
    const fila = filas[r], celdas = (tr.hijos || []).map((td, i) => {
      const nodo = fila.content[i], c = lugar.get(`${r}:${i}`), a = objeto(nodo.attrs), cabecera = nodo.type === 'tableHeader';
      const attrs = {};
      if (c.cols > 1) attrs.colspan = String(c.cols);
      if (c.filas > 1) attrs.rowspan = String(c.filas);
      /* Una celda de encabezado de la primera fila titula su columna, sea la fila de encabezado o no; las demas, su fila */
      if (cabecera) attrs.scope = r === 0 ? 'col' : 'row';
      const clase = [c.col === 0 ? 'tb-c0' : '', r === 0 ? 'tb-r0' : '', claseDeCelda(a)].filter(Boolean).join(' ');
      return el(cabecera ? 'th' : 'td', clase, td.hijos || [], attrs, estiloDeCelda(a));
    });
    const alto = datos('tableRow', objeto(fila.attrs)).alto;
    return el('tr', '', celdas, {}, alto ? { height: `${alto}mm` } : {});
  });
  const d = datos('table', objeto(n.attrs)).descripcion;
  /* El nombre de la tabla va en su <caption> (escondido a la vista, no a quien lee en voz alta: lo oyen el lector de pantalla y el PDF con etiquetas) */
  const nombre = d ? [el('caption', 'tabla__nombre', [txt(d)])] : [];
  const secciones = enc ? [el('thead', '', trs.slice(0, 1)), el('tbody', '', trs.slice(1))] : [el('tbody', '', trs)];
  if (enc && trs.length === 1) secciones.pop();
  /* Una tabla mas angosta que la hoja va a la izquierda; con `alinear: 'centro'` lleva su clase y el CSS la centra */
  const centro = datos('table', objeto(n.attrs)).alinear === 'centro';
  return el('table', centro ? 'tabla tabla--centro' : 'tabla', [...nombre, colgroup, ...secciones], {}, estiloDeTabla(objeto(n.attrs), anchos));
}

export function web(n, hijos) {
  if (n.type === 'table') return armarTabla(n, hijos);
  if (n.type === 'tableRow') return el('tr', '', hijos);
  return el(n.type === 'tableHeader' ? 'th' : 'td', '', hijos);
}
export const pdf = web;

/* ---- El estilo ------------------------------------------------------------------------------------------------------------- */
/* Igual en la mesa y en el PDF (hoja.cssLibro). En la mesa la fila de encabezado no esta en un <thead> (el editor no puede): su primera fila
   se vuelve el grupo de encabezado con CSS y su caja `tbody` desaparece, asi el navegador la repite igual. */
const LINEA_DE_SIEMPRE = 'var(--tb-d, .75pt solid currentcolor)';
/* El boton de una celda: su aire de arriba y de abajo (margin-top y margin-bottom). La abreviatura `margin: .3em 0` ponia izquierda y derecha en 0 con mas fuerza
   (3 clases) que `.boton--centro` y `.boton--derecha` (2 clases, hoja.js) y el boton no iba a donde se le mandaba: izquierda y derecha las pone su lugar.
   Y si su celda esta centrada o a la derecha, el boton SIN lugar propio la sigue (`.tb-al-centro > .boton`, la clase que pone claseDeCelda); uno con lugar
   propio (izquierda, centro, derecha) gana: sus reglas van despues y con la misma fuerza. Nunca `inline-block`: cambiaria la altura de las filas. */
export const CSS_TABLA = `.libro .tabla { table-layout: fixed; border-collapse: separate; border-spacing: 0; margin: .2em 0 .7em; break-inside: auto; }
.libro .tabla--centro { margin-left: auto; margin-right: auto; }
.libro .tabla tr { break-inside: avoid; }
.libro .tabla > caption { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.libro .tabla td, .libro .tabla th { position: relative; box-sizing: border-box; padding: var(--tb-p, ${LIMITES.padDefectoMm}mm); vertical-align: top; text-align: inherit; overflow-wrap: break-word; }
.libro .tabla th { font-weight: 700; }
.libro .tabla td::after, .libro .tabla th::after { content: ""; position: absolute; inset: 0; box-sizing: border-box; pointer-events: none; border: 0 solid transparent; border-right: var(--tb-r, ${LINEA_DE_SIEMPRE}); border-bottom: var(--tb-b, ${LINEA_DE_SIEMPRE}); }
.libro .tabla .tb-r0::after { border-top: var(--tb-t, ${LINEA_DE_SIEMPRE}); }
.libro .tabla .tb-c0::after { border-left: var(--tb-l, ${LINEA_DE_SIEMPRE}); }
.libro .tabla td > :first-child, .libro .tabla th > :first-child { margin-top: 0; }
.libro .tabla td > :last-child, .libro .tabla th > :last-child { margin-bottom: 0; }
.libro .tabla p { margin-bottom: .4em; }
.libro .tabla ul, .libro .tabla ol { margin-bottom: .4em; }
.libro .tabla .imagen { float: none; margin: .2em 0; break-inside: avoid; }
.libro .tabla .imagen--izq, .libro .tabla .imagen--linea { margin-right: auto; }
.libro .tabla .imagen--centro, .libro .tabla .imagen--linea { margin-left: auto; margin-right: auto; }
.libro .tabla .imagen--der { margin-left: auto; margin-right: 0; }
.libro .tabla .imagen--izq { margin-left: 0; }
.libro .tabla .boton { margin-top: .3em; margin-bottom: .3em; }
.libro .tabla .tb-al-centro > .boton { margin-left: auto; margin-right: auto; }
.libro .tabla .tb-al-derecha > .boton { margin-left: auto; }
.libro .tabla .tb-al-centro > .boton--izquierda, .libro .tabla .tb-al-centro > .boton--justificado { margin-left: 0; margin-right: 0; }
.libro .tabla .tb-al-derecha > .boton--izquierda, .libro .tabla .tb-al-derecha > .boton--justificado { margin-left: 0; }
.libro .tabla .tb-al-centro > .boton--derecha { margin-right: 0; }
.libro .tabla .tb-al-derecha > .boton--centro { margin-right: auto; }`;
