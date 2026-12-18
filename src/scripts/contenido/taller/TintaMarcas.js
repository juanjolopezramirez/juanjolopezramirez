/* LA TINTA DEL NUMERO Y DE LA CABEZA, sin pantalla. El numero de la pagina y la linea de arriba son letra chica: sobre un papel de
   color a media luz (un verde azulado, un dorado) la tinta oscura de siempre pasa la regla de contraste de la web y aun asi no se
   lee. Aqui se usa la tinta del texto de esa hoja, sin medidas aparte (una sola tinta por hoja).

   De donde sale el color, de mas fuerte a mas flojo:
     1. el de la PAGINA (`tinta` de una pagina libre),
     2. el de la SECCION (`tintaMarcas` del capitulo),
     3. la letra que el autor eligio para todo el libro (ajustada si el capitulo tiene su propio papel),
     4. el AUTOMATICO: la misma tinta que el texto de esa hoja, a toda su fuerza (el oscuro de siempre; el blanco si el oscuro no se lee).
   Un color elegido a mano se respeta tal cual: el autor manda. Puro: la mesa y la hoja de impresion dan el mismo color.

   Tambien vive aqui el nombre de las paginas con nombre del PDF de un capitulo (`nombreDeEstilo`): crece con cada cosa que un
   capitulo pueda traer (el papel, la tinta y la franja) sin cambiar el nombre de lo que ya existe. */
import { colorValido } from './marcas.js';
import { PAPEL_BASE, legibleSobre, tonosDe } from './colores.js';
import { limpiarFranja, sufijoDeFranja } from './Franja.js';

export const VARIABLE_MARCAS = '--marcas-tinta';

/* La tinta automatica de un papel: LA MISMA que lleva el texto de esa hoja (la oscura de siempre; la blanca si la oscura no pasa 4.5 de
   contraste WCAG; el negro puro si ninguna pasa). Una sola tinta por hoja: el numero y la cabeza no se ven distintos del texto, y
   sobre papel blanco y claro es la de siempre, asi un libro sin colores sale igual. */
export function tintaAutomatica(papel) {
  return tonosDe(colorValido(papel) || PAPEL_BASE).tinta;
}

/* El color de las marcas (numero y cabeza) de unas hojas.
   `papel`: el papel de esas hojas ('' = el del libro); `base`: el papel del libro; `pagina`, `seccion`: los colores elegidos;
   `letra`: la letra de todo el libro, si se eligio una. */
export function tintaDeMarcas({ papel = '', base = '', pagina = '', seccion = '', letra = '' } = {}) {
  const libro = colorValido(base) || PAPEL_BASE, hoja = colorValido(papel) || libro;
  const elegido = colorValido(pagina) || colorValido(seccion);
  if (elegido) return elegido;
  const l = colorValido(letra);
  if (l) return hoja === libro ? l : legibleSobre(l, hoja);
  return tintaAutomatica(hoja);
}

/* Lo que dice el selector cuando no se eligio color: si el capitulo trae el suyo, ese («El del capitulo»); si no, el automatico que saldra.
   Asi la muestra nunca miente: es el color que de verdad va a salir. */
export function vacioDeMarcas({ papel = '', base = '', seccion = '', letra = '' } = {}) {
  const s = colorValido(seccion);
  return { delCapitulo: !!s, muestra: tintaDeMarcas({ papel, base, seccion: s, letra }) };
}

/* Lo mismo para un texto que el autor no pinto a mano sobre un papel que si eligio (la pagina de creditos, el contenido): `elegido` si hay,
   y si no la automatica; '' si la de siempre ya es esa (asi quien no toca nada no cambia). `siempre`: la que da el estilo del libro. */
export const tintaDeTexto = (papel, elegido, siempre) => {
  const e = colorValido(elegido);
  if (e) return e;
  const a = tintaAutomatica(papel);
  return colorValido(siempre) === a ? '' : a;
};

/* Un color para escribirlo en el css: el valido, o `transparent` (nunca un texto que pueda cerrar la regla) */
export const cssColor = (c) => colorValido(c) || 'transparent';

export const variablesDeMarcas = (tinta) => ({ [VARIABLE_MARCAS]: colorValido(tinta) });

/* ---- Las paginas con nombre del PDF ---- */
export const ESTILO_PARTES = Object.freeze(['papel', 'tinta', 'franja']);
const hex = (c) => colorValido(c).slice(1);
const PREFIJO = { papel: '', tinta: 't' };

/* El estilo propio de un capitulo: solo lo que trae, ya limpio. `{}` = ninguno. */
function estiloDeCapitulo({ papel = '', tinta = '', franja = null } = {}) {
  const e = {};
  if (colorValido(papel)) e.papel = colorValido(papel);
  if (colorValido(tinta)) e.tinta = colorValido(tinta);
  const f = limpiarFranja(franja);
  if (f) e.franja = f;
  return e;
}
/* La parte del nombre: «4a8e90» (solo papel: igual que siempre), «4a8e90-t1f2a44», «t1f2a44», «4a8e90-f1f2a440». '' si no trae nada. */
export const sufijoDeEstilo = (estilo) => {
  const e = estiloDeCapitulo(estilo);
  return ESTILO_PARTES.filter((k) => e[k]).map((k) => (k === 'franja' ? sufijoDeFranja(e.franja) : PREFIJO[k] + hex(e[k]))).join('-');
};
export const nombreDeEstilo = (estilo) => { const s = sufijoDeEstilo(estilo); return s ? `cap-${s}` : ''; };
/* ¿Difieren el papel, el color del numero o la franja de dos capitulos? (para avisar al unirlos). Cada uno: { papel, tintaMarcas, franja } */
export const difierenEstilo = (a, b) => llaveDeEstilo({ papel: a && a.papel, tinta: a && a.tintaMarcas, franja: a && a.franja }) !== llaveDeEstilo({ papel: b && b.papel, tinta: b && b.tintaMarcas, franja: b && b.franja });
/* Una llave para contar cada estilo distinto una sola vez */
export const llaveDeEstilo = (estilo) => ESTILO_PARTES.map((k) => (k === 'franja' ? sufijoDeFranja(estiloDeCapitulo(estilo).franja) : estiloDeCapitulo(estilo)[k] || '')).join('|');

/* El color de la letra de una pagina libre que tiene papel propio o letra elegida (hoy lo usan los creditos): lo elegido, o el automatico
   si cambia lo de siempre; '' = nada que escribir (la pagina sale como antes). `a`: los datos de la pagina (tipos/paginaLibre.datos). */
export function tintaTextoDePagina(a) {
  const papel = colorValido(a && a.papel), tinta = colorValido(a && a.tinta);
  if (!papel && !tinta) return '';
  return tintaDeTexto(papel || PAPEL_BASE, tinta, tonosDe(papel || PAPEL_BASE).tinta);
}
