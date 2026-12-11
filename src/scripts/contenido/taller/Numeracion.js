/* DONDE EMPIEZA LA CUENTA DE LAS PAGINAS, sin pantalla. Lo usan igual la mesa (el pie y el encabezado de cada hoja, el
   contenido, «Ver como libro»), la hoja de impresion y el enlace privado: asi el numero que se ve es el mismo en todas partes.

   Tres maneras (ConfigPagina.numeracion):
   - 'continua': la de siempre. Cada hoja lleva el numero de su lugar en el archivo; las tapas (la portada y la contraportada)
     no lo llevan, pero cuentan. Es la de los libros hechos antes de esto: un enlace ya compartido no cambia de numeros.
   - 'libro': como un libro de papel. La portada y su respaldo no cuentan: la pagina 1 es la hoja 3, la primera de la derecha
     despues de ellos. Si el libro tiene contraportada, la hoja de antes es su respaldo y tampoco lleva numero.
     Es la de los libros nuevos.
   - 'hoja': la pagina 1 es la hoja que el autor elige (`hoja`, su lugar en el archivo: 1 es la primera). Las de antes no llevan
     numero; el final, como en 'libro'.

   De la portada, solo sus dos primeras hojas (la portada y su respaldo) van sin numero: si el capitulo de la portada tiene mas
   (una presentacion, una dedicatoria…), esas son hojas del libro y cuentan como las demas, en cualquiera de las tres maneras.

   `total`: las hojas del libro; `enPortada`: cuantas son de la portada (0 = el libro no tiene); `enContra`: cuantas son de la
   contraportada (0 = no tiene); `tras`: cuantas hojas van DESPUES de la contraportada (el contenido «Al final del libro»: la
   contraportada no siempre es lo ultimo). Las hojas se cuentan desde 1, como en la mesa. */
export const MODOS_NUMERACION = ['continua', 'libro', 'hoja'];
/* Ningun libro del Taller llega a tanto (la mesa y el lector ponen sus topes); mas es un dato roto */
export const HOJA_MAX = 5000;
export const ETIQUETAS_TAPA = ['portada', 'respaldoPortada', 'respaldoContra', 'contraportada'];

const entero = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : 0);

/* Lo guardado, limpio. Sin nada (un libro de antes) es 'continua'. */
export function limpiarNumeracion(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const modo = MODOS_NUMERACION.includes(o.modo) ? o.modo : 'continua';
  const hoja = Number.isInteger(o.hoja) ? Math.min(HOJA_MAX, Math.max(1, o.hoja)) : 1;
  return { modo, hoja };
}

/* La cuenta de un libro: { uno (la hoja que es la pagina 1), ultimo (la ultima hoja con numero), folioDe(hoja) → el numero
   que se ve (0 = sin numero), etiquetaDe(hoja) → 'portada' | 'respaldoPortada' | 'respaldoContra' | 'contraportada' | '' } */
export function cuentaDeHojas(numeracion, { total = 0, enPortada = 0, enContra = 0, tras = 0 } = {}) {
  const n = limpiarNumeracion(numeracion), t = entero(total, 0, HOJA_MAX);
  const ep = Math.min(t, entero(enPortada, 0, HOJA_MAX)), ec = Math.min(t - ep, entero(enContra, 0, HOJA_MAX));
  /* Las hojas de la contraportada: de `cd` a `ch` (las ultimas, salvo las que van despues de ella) */
  const tr = ec ? Math.min(t - ep - ec, entero(tras, 0, HOJA_MAX)) : 0, ch = t - tr, cd = ch - ec + 1;
  /* Las hojas que nunca llevan numero al comienzo: la portada y su respaldo (si es del capitulo de la portada) */
  const tapa = Math.min(ep, 2);
  /* 'continua': cada hoja su lugar (lo de antes, tambien el contenido que va despues de la contraportada) */
  let uno = 1, ultimo = t;
  if (n.modo !== 'continua') {
    /* La primera de la derecha despues de la portada y su respaldo: la hoja 3 */
    if (n.modo === 'libro') uno = ep ? 3 : 1;
    else uno = Math.max(1, Math.min(n.hoja, Math.max(1, t)));
    /* Hasta la contraportada; con una de una sola hoja, la de antes es su respaldo. Lo que va despues de ella no lleva numero
       (la hoja de impresion tampoco se lo pone: su cuenta llega solo hasta `ultimo`) */
    if (ec) ultimo = cd - 1 - (ec === 1 ? 1 : 0);
  }
  const enLaContra = (h) => ec > 0 && h >= cd && h <= ch;
  const folioDe = (h) => {
    if (!Number.isInteger(h) || h < 1 || h > t || h <= tapa || enLaContra(h)) return 0;
    return h >= uno && h <= ultimo ? h - uno + 1 : 0;
  };
  /* La primera hoja que puede llevar numero (las de antes, aunque cuenten, no se escriben) */
  const desde = Math.max(uno, tapa + 1);
  const etiquetaDe = (h) => {
    if (!Number.isInteger(h) || h < 1 || h > t || folioDe(h)) return '';
    if (ep && h === 1) return 'portada';
    if (ec && h === ch) return 'contraportada';
    if (ep && h === 2) return 'respaldoPortada';
    if (ec && h === ch - 1) return 'respaldoContra';
    return '';
  };
  return { modo: n.modo, uno, ultimo, desde, enPortada: ep, total: t, folioDe, etiquetaDe };
}

/* Lo que la hoja de impresion necesita: { uno, ultimo } (y `desde`, la primera hoja que se escribe, si no es `uno`), o null si la
   cuenta es la de siempre: asi un libro de antes se imprime igual que antes, sin una regla de mas. Un libro de antes cuya
   portada tiene mas de dos hojas si la necesita: sus hojas de despues del respaldo llevan numero. */
export function paraImpresion(c) {
  if (!c || (c.modo === 'continua' && !(c.enPortada > 2))) return null;
  const desde = Number.isInteger(c.desde) && c.desde > c.uno ? c.desde : 0;
  return desde ? { uno: c.uno, ultimo: c.ultimo, desde } : { uno: c.uno, ultimo: c.ultimo };
}

/* Lo que llega a la hoja de impresion se revisa: dos enteros con tope (`ultimo` puede quedar antes de `uno`: ninguna hoja
   lleva numero) y, si viene, `desde`: un entero despues de `uno` */
export function cuentaDeImpresion(v) {
  if (!v || typeof v !== 'object') return null;
  const uno = entero(v.uno, 1, HOJA_MAX), ultimo = entero(v.ultimo, 0, HOJA_MAX);
  if (!uno || !Number.isInteger(v.ultimo) || v.ultimo !== ultimo) return null;
  if (v.desde === undefined) return { uno, ultimo };
  const desde = entero(v.desde, uno + 1, HOJA_MAX);
  return desde ? { uno, ultimo, desde } : null;
}

/* El numero de una hoja segun lo que la hoja de impresion recibio (`cuenta` ya revisada, o null: el de siempre) */
export const folioDeImpresion = (cuenta, h) => (!cuenta ? h
  : h >= cuenta.uno && h >= (cuenta.desde || 0) && h <= cuenta.ultimo ? h - cuenta.uno + 1 : 0);

/* Para el enlace privado: un `true` por cada hoja que la mesa cuenta SIN numero (PaginasEdicion → sinFolio), si la mesa y el PDF
   tienen las mismas hojas; si no, null (el lector numera con lo que lee, como siempre). `folios`: el de cada hoja (0 = sin). */
export function sinFolioDe(folios, n) {
  if (!Array.isArray(folios) || folios.length !== n || !folios.every((f) => Number.isInteger(f) && f >= 0 && f <= HOJA_MAX)) return null;
  return folios.map((f) => f === 0);
}

/* LA NUMERACION DE UNA EDICION NUEVA, de la mesa: el numero de cada hoja (o null) y cuales no llevan ninguno. La mesa manda: un
   PDF escaneado no trae numeros que leer, y sin ella el lector contaria desde la hoja que sigue a la tapa. null si el PDF no
   tiene las mismas hojas que la mesa (entonces el lector lee los numeros impresos, como siempre). */
export function edicionDeMesa(folios, n) {
  const sin = sinFolioDe(folios, n);
  return sin ? { folios: folios.map((f) => (f > 0 ? f : null)), sin } : null;
}
