/* LA FRANJA DE SECCION, sin pantalla. Una linea de color que marca una parte especial del libro (las paginas azules de una seccion, por
   ejemplo) sin cambiar la hoja: la hoja sigue siendo la misma, y por fuera, pegada al borde, corre una franja de arriba a abajo.

   - Siempre POR FUERA: a la derecha en las paginas impares y a la izquierda en las pares, como se ve un libro abierto.
   - Su ancho es casi el del margen de ese lado (el margen menos 4 mm), o el que se elija (de 2 a 40 mm, de medio en medio). Nunca pasa del
     margen menos 3 mm: asi no toca el texto. Los margenes de los dos lados pueden ser distintos; cada franja usa el suyo.
   - Va DENTRO del papel, en el borde de afuera, de arriba a abajo de la hoja. Con «PDF para imprenta» entra tambien en la sangre (por arriba, por abajo y por fuera).
   - Es de un capitulo (`contenido.franja = { color, anchoMm }`). `anchoMm` 0 = «casi el margen». Sin franja no se guarda nada.

   La hoja de impresion la escribe como una caja del margen exterior con un borde de color (`reglasDeFranja`), una regla por caja: asi llega
   al borde de la hoja y cubre todo el alto. Una pagina libre (sin margen) la lleva como una pieza suya (`franjaDeLibre`). La mesa dibuja
   lo mismo con estos mismos numeros: lo que se ve es lo que sale. */
import { colorValido } from './marcas.js';
import { el } from './tipos/ayuda.js';

export const FRANJA_COLOR = '#1f2a44';
export const FRANJA_MIN_MM = 2;
export const FRANJA_MAX_MM = 40;
export const FRANJA_PASO_MM = 0.5;
/* «Casi el margen»: el margen menos esto. El tope: el margen menos esto otro (aire para que no toque el texto). */
export const FRANJA_RESTA_MM = 4;
export const FRANJA_AIRE_MM = 3;
/* Lo que entra a la sangre con «PDF para imprenta»: 9 pt, como la hoja (hoja.js SANGRE_PT) */
export const SANGRE_MM = 3.175;
/* Las medidas de un clic. 0 = casi el margen. */
export const ATAJOS = Object.freeze([{ id: 'fina', mm: 4 }, { id: 'media', mm: 8 }, { id: 'casi', mm: 0 }]);

const dos = (v) => Math.round(v * 100) / 100;
const tres = (v) => Math.round(v * 1000) / 1000;
const aMedios = (v) => Math.round(v / FRANJA_PASO_MM) * FRANJA_PASO_MM;

/* Una franja limpia, o null si no es una. Sin un color valido no hay franja. Un ancho que no sirve queda en 0 (casi el margen). */
export function limpiarFranja(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const color = colorValido(x.color);
  if (!color) return null;
  const a = x.anchoMm;
  const anchoMm = typeof a === 'number' && Number.isFinite(a) && a > 0 ? Math.min(FRANJA_MAX_MM, Math.max(FRANJA_MIN_MM, aMedios(a))) : 0;
  return { color, anchoMm };
}

/* LA FRANJA DE UNA PAGINA LIBRE (`paginaLibre.franja`): null/ausente = lleva la del capitulo; { off: true } = esa hoja no lleva franja; una franja
   buena ({ color, anchoMm }) = la suya, que manda sobre la del capitulo. Solo vale `{ off: true }` EXACTO (ni `off: false`, ni mezclado con un color);
   todo lo demas que no sea una franja buena hereda (null): un dato roto nunca quita ni pone una franja por su cuenta. */
export function limpiarFranjaDePagina(x) {
  if (x && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, 'off')) {
    const k = Object.keys(x);
    return k.length === 1 && x.off === true ? { off: true } : null;
  }
  return limpiarFranja(x);
}

/* La franja que de verdad lleva una pagina libre: la suya si la tiene, ninguna si pide `{ off: true }`, o la del capitulo. null = ninguna. */
export function franjaEfectiva(pagina, capitulo) {
  const propia = limpiarFranjaDePagina(pagina);
  if (propia) return propia.off ? null : propia;
  return limpiarFranja(capitulo);
}

/* De que lado cae en la hoja `n` (su lugar en el libro): la 1 es de la derecha. Lo raro es la derecha, como `ladoDelNumero`. */
export const ladoDeFranja = (n) => (Number.isFinite(n) && Math.abs(Math.trunc(n)) % 2 === 0 && Math.trunc(n) !== 0 ? 'izq' : 'der');

/* Cuanto mide de verdad en mm sobre la hoja de ese lado: { mm, ajustada (se pidio mas de lo que cabe), auto (casi el margen) }.
   `config`: ConfigPagina. null si no hay franja o si el margen de ese lado no deja sitio (3 mm o menos). */
export function anchoReal(franja, config, lado) {
  const f = limpiarFranja(franja);
  if (!f) return null;
  const margen = lado === 'izq' ? config.margenes.izq : config.margenes.der;
  /* Con un margen de 3 mm o menos no queda sitio sin tocar el texto: de ese lado no hay franja */
  const tope = margen - FRANJA_AIRE_MM, auto = f.anchoMm === 0;
  if (!(tope > 0)) return null;
  const quiere = auto ? Math.max(margen - FRANJA_RESTA_MM, 1) : f.anchoMm;
  return { mm: dos(Math.min(quiere, tope)), ajustada: !auto && quiere > tope, auto };
}

/* Cual de los atajos es: 'fina', 'media', 'casi', o 'libre' (otra medida); '' si no hay franja */
export function atajoDe(franja) {
  const f = limpiarFranja(franja);
  if (!f) return '';
  const a = ATAJOS.find((x) => x.mm === f.anchoMm);
  return a ? a.id : 'libre';
}

/* La parte del nombre de la pagina con nombre: «f» + el color + el ancho en medios de mm (4,5 mm = 9). Cada franja distinta, la suya. */
export function sufijoDeFranja(franja) {
  const f = limpiarFranja(franja);
  return f ? `f${f.color.slice(1)}${Math.round(f.anchoMm / FRANJA_PASO_MM)}` : '';
}

/* La franja en el PDF: UNA caja del margen exterior (`@right-middle` o `@left-middle`) con un borde de color del ancho de la franja y mas alta
   que cualquier hoja: la caja crece por igual hacia arriba y hacia abajo y la hoja la recorta, asi cubre todo el alto sin costuras (cinco cajas
   juntas dejaban una raya clara tenue entre ellas en algunos visores). El borde parte del filo de la hoja: con sangre se le suma lo que entra en ella. */
export const ALTO_CAJA_MM = 1000;
/* `nombre`: la pagina con nombre; `sangre`: ¿con imprenta? Devuelve las dos reglas (:right y :left), o '' si no hay franja. */
export function reglasDeFranja(nombre, franja, config, sangre = false) {
  const f = limpiarFranja(franja);
  if (!f) return '';
  return ['der', 'izq'].map((lado) => {
    const a = anchoReal(f, config, lado);
    if (!a) return '';
    const borde = lado === 'der' ? 'right' : 'left', ancho = `${tres(a.mm + (sangre ? SANGRE_MM : 0))}mm`;
    return `@page ${nombre}:${borde} { @${borde}-middle { content: ""; border-${borde}: ${ancho} solid ${f.color}; box-sizing: border-box; height: ${ALTO_CAJA_MM}mm; } }`;
  }).filter(Boolean).join('\n');
}

/* La franja de una pagina libre: una pieza posada sobre la caja de la hoja, que mide la hoja ya recortada (la sangre queda fuera, por eso
   se sale con numeros negativos). null si no hay franja. `numero`: su lugar en el libro. */
export function franjaDeLibre({ franja, config, numero, sangre = false }) {
  const f = limpiarFranja(franja);
  if (!f) return null;
  const lado = ladoDeFranja(numero), a = anchoReal(f, config, lado);
  if (!a) return null;
  const { mm } = a, s = sangre ? SANGRE_MM : 0;
  const izquierda = lado === 'izq' ? -s : config.anchoMm - mm;
  return el('div', 'franja-libre', [], {}, {
    'background-color': f.color, left: `${tres(izquierda)}mm`, top: `${tres(-s)}mm`, width: `${tres(mm + s)}mm`, height: `${tres(config.altoMm + s * 2)}mm`
  });
}

/* El css de la pieza de una pagina libre. Solo viaja en la hoja de un libro que la usa (la mesa lo trae en styles/taller.css). */
export const CSS_FRANJA_LIBRE = '.franja-libre { position: absolute; pointer-events: none; }';
