/* EL ESPACIO ENTRE RENGLONES Y ENTRE PARRAFOS (etapas 5 y 6 del plan del Taller de 2026-12-05).

   Dos lugares donde se pide, y los dos van a CSS del libro (hoja.cssLibro), asi la mesa, «Ver como libro» y el PDF miden igual:
   1. POR TIPO DE TEXTO, para todo el libro (`ConfigPagina.renglones`): titulos 1, 2 y 3, cita, pasaje, listas, cuadros de texto y el
      contenido, mas el espacio ANTES y DESPUES de los parrafos. Una cadena de treinta cifras, como `notas.pesos`: diez lugares de tres
      cifras. Cero («000») es «el de siempre»; asi un libro de antes se ve igual, y un libro sin pedir nada no gasta ni un byte de CSS.
   2. POR PARRAFO O TITULO (`interlinea`, `antes`, `despues`, como `alinear`): van en el estilo del bloque y mandan sobre el libro.

   Topes: de 0,8 a 4 renglones y de 0 a 72 pt. Un numero fuera del tope se queda en el tope; lo que no es un numero se tira. */
import { objeto, tiene } from '../comun.js';

export const LINEA_MIN = .8;
export const LINEA_MAX = 4;
export const PUNTOS_MAX = 72;
/* Lo que pone «Agregar espacio antes / despues», como Word */
export const ESPACIO_PT = 12;
/* Los de Word: sencillo, 1,15, 1,5, doble, 2,5 y triple */
export const INTERLINEAS = Object.freeze([1, 1.15, 1.5, 2, 2.5, 3]);

const redondo = (v, pasos) => Math.round(v * pasos) / pasos;
export const lineaValida = (v) => (typeof v === 'number' && Number.isFinite(v) ? redondo(Math.min(LINEA_MAX, Math.max(LINEA_MIN, v)), 100) : null);
export const puntosValidos = (v) => (typeof v === 'number' && Number.isFinite(v) ? redondo(Math.min(PUNTOS_MAX, Math.max(0, v)), 10) : null);

/* De un estilo que el navegador devuelve (`e.style.lineHeight` = '1.5', `e.style.marginTop` = '12pt'), al valor; lo que no es de este modulo da null.
   Es lo que lee el editor al pegar dentro del libro: un valor vacio NO es cero. */
export const lineaDeCss = (t) => (typeof t === 'string' && /^\d(?:\.\d{1,2})?$/.test(t) ? lineaValida(Number(t)) : null);
export function puntosDeCss(t) {
  /* La unidad es obligatoria: un «0» pelado de un HTML pegado no es «0 pt» pedido por nadie (el navegador devuelve «0px» de un 0pt nuestro) */
  const m = typeof t === 'string' ? /^(\d{1,3}(?:\.\d+)?)(pt|px)$/.exec(t) : null;
  return m ? puntosValidos(Number(m[1]) * (m[2] === 'px' ? .75 : 1)) : null;
}

/* Los atributos globales del parrafo y del titulo en el editor (Editor.js): de su estilo al atributo y del atributo a su estilo. Aqui y no en
   Editor.js para probarlos en Node (tools/test-interlineado.mjs): `e` es cualquier cosa con `style.lineHeight`, `.marginTop`, `.marginBottom`. */
export const atributosDeEspacio = () => {
  const dibuja = (clave, css) => (a) => { const v = estiloDeEspacio(a)[clave]; return v ? { style: `${css}:${v}` } : {}; };
  return {
    interlinea: { default: null, parseHTML: (e) => lineaDeCss(e.style.lineHeight), renderHTML: dibuja('line-height', 'line-height') },
    antes: { default: null, parseHTML: (e) => puntosDeCss(e.style.marginTop), renderHTML: dibuja('margin-top', 'margin-top') },
    despues: { default: null, parseHTML: (e) => puntosDeCss(e.style.marginBottom), renderHTML: dibuja('margin-bottom', 'margin-bottom') }
  };
};

/* 1 -> «1,0», 1.15 -> «1,15»: asi se escribe en español */
export const formatoLineas = (n) => (typeof n === 'number' && Number.isFinite(n) ? (Number.isInteger(n) ? n.toFixed(1) : String(n)).replace('.', ',') : '');

/* ---- Un parrafo o un titulo ---------------------------------------------------------------------------------------------- */
/* Lo que se guarda en su nodo: solo lo valido, y nada cuando no se pidio (el parrafo de siempre no cambia ni una clave) */
export function datosDeEspacio(a) {
  const o = objeto(a), salida = {}, propio = (k) => (tiene(o, k) ? o[k] : undefined);
  const l = lineaValida(propio('interlinea')), antes = puntosValidos(propio('antes')), despues = puntosValidos(propio('despues'));
  if (l !== null) salida.interlinea = l;
  if (antes !== null) salida.antes = antes;
  if (despues !== null) salida.despues = despues;
  return salida;
}
/* Su estilo en la hoja: renglones sin unidad (se miden con la letra de ese bloque), espacio en pt */
export function estiloDeEspacio(a) {
  const d = datosDeEspacio(a), e = {};
  if ('interlinea' in d) e['line-height'] = String(d.interlinea);
  if ('antes' in d) e['margin-top'] = `${d.antes}pt`;
  if ('despues' in d) e['margin-bottom'] = `${d.despues}pt`;
  return e;
}

/* ---- Todo el libro ----------------------------------------------------------------------------------------------------- */
/* Los lugares, en el orden de la cadena. `cita`, `listas` y `indice` siguen al cuerpo del libro mientras no se elijan. */
export const TIPOS_RENGLON = Object.freeze(['t1', 't2', 't3', 'cita', 'pasaje', 'listas', 'cuadros', 'indice']);
/* Lo que valen HOY los que tienen un valor propio (hoja.js): sin pedir nada, esto es lo que se ve */
export const RENGLON_BASE = Object.freeze({ t1: 1.2, t2: 1.25, t3: 1.3, pasaje: 1.3, cuadros: 1.3 });
const LUGARES = [...TIPOS_RENGLON, 'antes', 'despues'];
const DE_PUNTOS = new Set(['antes', 'despues']);
const CIFRAS = 3;
const LARGO = LUGARES.length * CIFRAS;

/* Renglones: 3 cifras = renglones x 100 (80 a 400). Puntos: 3 cifras = pt x 10 + 1 (1 a 721), asi «0 pt» (001) no es «nada» (000). */
const dePartes = (lugar, codigo) => (DE_PUNTOS.has(lugar) ? (codigo >= 1 && codigo <= PUNTOS_MAX * 10 + 1 ? (codigo - 1) / 10 : null)
  : (codigo >= LINEA_MIN * 100 && codigo <= LINEA_MAX * 100 ? codigo / 100 : null));
const aCodigo = (lugar, v) => (DE_PUNTOS.has(lugar) ? (puntosValidos(v) === null ? 0 : Math.round(puntosValidos(v) * 10) + 1) : (lineaValida(v) === null ? 0 : Math.round(lineaValida(v) * 100)));
const escribir = (codigos) => (codigos.every((c) => c === 0) ? '' : codigos.map((c) => String(c).padStart(CIFRAS, '0')).join(''));

/* De lo guardado: treinta cifras o nada. Un lugar con un numero que no existe se pone en cero; los demas se quedan. */
export function limpiarRenglones(v) {
  if (typeof v !== 'string' || v.length !== LARGO || !/^[0-9]+$/.test(v)) return '';
  return escribir(LUGARES.map((lugar, i) => {
    const c = Number(v.slice(i * CIFRAS, (i + 1) * CIFRAS));
    return dePartes(lugar, c) === null ? 0 : c;
  }));
}
/* { t1: 1.4 | null, ..., antes: 6 | null, despues: ... }: null es «el de siempre» */
export function leerRenglones(s) {
  const l = limpiarRenglones(s);
  return Object.fromEntries(LUGARES.map((lugar, i) => [lugar, l ? dePartes(lugar, Number(l.slice(i * CIFRAS, (i + 1) * CIFRAS))) : null]));
}
/* Al reves: cada valor pasa por sus topes; lo que no es un numero queda en «el de siempre» */
export function cadenaDeRenglones(o) {
  const x = objeto(o);
  return escribir(LUGARES.map((lugar) => aCodigo(lugar, tiene(x, lugar) ? x[lugar] : undefined)));
}

/* El CSS: solo lo que se pidio. Cada valor va en una variable (--rg-…) y la regla la lee. Sin pedir nada: nada.
   Las variables van en :root, porque los cuadros de texto de la mesa estan fuera de `.libro`. */
export function cssRenglones(s) {
  const v = leerRenglones(s);
  if (LUGARES.every((k) => v[k] === null)) return '';
  const vars = [], reglas = [];
  const pedir = (k) => { vars.push(`--rg-${k}: ${v[k]};`); return `var(--rg-${k})`; };
  for (const [n, k] of [[1, 't1'], [2, 't2'], [3, 't3']]) if (v[k] !== null) reglas.push(`.libro h${n} { line-height: ${pedir(k)}; }`);
  if (v.cita !== null) reglas.push(`.libro blockquote { line-height: ${pedir('cita')}; }`);
  if (v.pasaje !== null) {
    const x = pedir('pasaje');
    /* El hebreo lleva siempre un cuarto de renglon mas (sus vocales): 1,3 -> 1,55 */
    reglas.push(`.libro .pasaje blockquote { line-height: ${x}; }`, `.libro .pasaje--hebreo blockquote { line-height: calc(${x} + .25); }`, `.libro .pasaje figcaption { line-height: ${x}; }`);
  }
  if (v.listas !== null) reglas.push(`.libro ul, .libro ol { line-height: ${pedir('listas')}; }`);
  if (v.cuadros !== null) reglas.push(`.libro .obj--texto, .hoja .obj--texto { line-height: ${pedir('cuadros')}; }`);
  if (v.indice !== null) reglas.push(`.libro .indice { line-height: ${pedir('indice')}; }`);
  if (v.antes !== null || v.despues !== null) {
    reglas.push(`.libro p { ${[v.antes !== null ? `margin-top: ${v.antes}pt;` : '', v.despues !== null ? `margin-bottom: ${v.despues}pt;` : ''].filter(Boolean).join(' ')} }`);
  }
  return `\n${vars.length ? `:root { ${vars.join(' ')} }\n` : ''}${reglas.join('\n')}`;
}
