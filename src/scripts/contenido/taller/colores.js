/* LOS COLORES DEL LIBRO. El papel lo elige el fundador; la letra automatica sale de aqui, para que siempre
   se lea. Es pura: la usan la mesa y la hoja que se imprime, asi los dos lados dan el mismo color. */
import { objeto } from '../comun.js';
import { colorValido } from './marcas.js';
import { VOCES_A_MANO } from './voces.js';

export const PAPEL_BASE = '#ffffff';
export const TINTA_SOBRE_PDF = '#111111';     // la letra automatica sobre un dibujo: el papel de atras no dice si es claro
export const RECIENTES_MAX = 12;
const LEGIBLE = 4.5;                          // el contraste minimo de un texto
const VISIBLE = 3;                            // por debajo de esto, un texto ya casi no se ve
const ENLACE = '#1a4f8a';

export const MUESTRAS = [
  '#ffffff', '#fbf6e9', '#f3e7d3', '#e8dcc4', '#dce6d8', '#d6e3ec', '#e7d8e6', '#f4d9cf',
  '#111111', '#2b2b2b', '#1f2a44', '#1e3a34', '#4a2c2a', '#7a1f2b', '#b8860b', '#2f7bff'
];

const canal = (v) => { const c = v / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
function luz(hex) {
  const n = parseInt(hex.slice(1), 16);
  return .2126 * canal(n >> 16) + .7152 * canal((n >> 8) & 255) + .0722 * canal(n & 255);
}

export function contraste(a, b) {
  const x = luz(a), y = luz(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

/* La letra que se lee sobre este papel. Entre el negro suave y el blanco siempre uno pasa; si no, el negro puro. */
export function tintaPara(papel) {
  const mejor = ['#111111', '#ffffff'].find((c) => contraste(c, papel) >= LEGIBLE);
  return mejor || '#000000';
}

/* LOS COLORES DE QUIEN HABLA (voces.js): el que eligio el autor en ConfigPagina (dios.color, jesus.color, espiritu.color; '' = el de
   siempre). El de siempre son dos tonos: uno sobre papel claro y otro, suave, sobre papel oscuro (los de Jesus, los mismos del
   lector). Si ninguno se lee sobre ese papel (un vino, un rojo), la tinta: mejor sin color que sin letra. */
export const colorDeVoz = (pagina, marca) => colorValido(objeto(objeto(pagina)[marca]).color);
export const coloresDeVoces = (pagina) => Object.fromEntries(VOCES_A_MANO.map((v) => [v.marca, colorDeVoz(pagina, v.marca)]));
const tonoDeVoz = (v, elegido, papel) => (colorValido(elegido) && legibleSobre(elegido, papel)) || v.tonos.find((t) => contraste(t, papel) >= LEGIBLE) || tintaPara(papel);

const aHsl = (hex) => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};
const deHsl = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
};

/* El color elegido, pero que se lea sobre este papel: el mismo tono, mas oscuro sobre papel claro o mas claro sobre papel oscuro,
   de 2 en 2 %, hasta que se lea. Si nunca se lee, la tinta. Pura: la mesa y el PDF dan el mismo. */
export function legibleSobre(color, papelColor) {
  const c = colorValido(color), papel = colorValido(papelColor) || PAPEL_BASE;
  if (!c) return '';
  if (contraste(c, papel) >= LEGIBLE) return c;
  const [h, s, l0] = aHsl(c), paso = contraste('#000000', papel) >= contraste('#ffffff', papel) ? -0.02 : 0.02;
  for (let l = l0 + paso; l >= 0 && l <= 1; l += paso) {
    const x = deHsl(h, s, Math.min(1, Math.max(0, l)));
    if (contraste(x, papel) >= LEGIBLE) return x;
  }
  return tintaPara(papel);
}

/* Las variables de estilo de una hoja de este papel. `voces`: los colores elegidos (coloresDeVoces); sin ellos, los de siempre. */
export function tonosDe(color, voces = {}) {
  const papel = colorValido(color) || PAPEL_BASE, tinta = tintaPara(papel);
  return {
    papel, tinta,
    enlace: contraste(ENLACE, papel) >= LEGIBLE ? ENLACE : tinta,
    ...Object.fromEntries(VOCES_A_MANO.map((v) => [v.marca, tonoDeVoz(v, objeto(voces)[v.marca], papel)]))
  };
}

export const variablesDe = (color, voces = {}) => {
  const t = tonosDe(color, voces);
  return { '--hoja-papel': t.papel, '--hoja-tinta': t.tinta, '--hoja-enlace': t.enlace, ...Object.fromEntries(VOCES_A_MANO.map((v) => [v.variable, t[v.marca]])) };
};

/* ¿Algun papel de estos obliga a cambiar el color elegido? (para decirlo debajo de la fila del color) */
export const seAclaraEn = (color, papeles) => {
  const c = colorValido(color);
  return !!c && papeles.some((p) => legibleSobre(c, p) !== c);
};
/* ¿El color elegido casi no se distingue de la tinta de ese papel? (un casi negro sobre blanco): aviso al sacar el PDF */
export const casiComoLaTinta = (color, papelColor) => {
  const c = colorValido(color);
  if (!c) return false;
  const t = parseInt(tintaPara(colorValido(papelColor) || PAPEL_BASE).slice(1), 16), x = parseInt(legibleSobre(c, papelColor).slice(1), 16);
  return Math.hypot((t >> 16) - (x >> 16), ((t >> 8) & 255) - ((x >> 8) & 255), (t & 255) - (x & 255)) < 48;
};
/* Sus nombres, para quien las copia o las borra (una hoja sin papel propio hereda el de su capitulo) */
/* (y la tinta del numero y la cabeza: TintaMarcas.VARIABLE_MARCAS) */
export const VARIABLES_HOJA = Object.freeze([...Object.keys(variablesDe(PAPEL_BASE)), '--marcas-tinta']);
export const variablesVacias = () => Object.fromEntries(VARIABLES_HOJA.map((k) => [k, '']));

/* Lo pintado a mano no sigue al papel: cuantos textos ya casi no se ven sobre su hoja */
export function textosPocoVisibles(contenido, base) {
  let n = 0;
  const mirar = (color, papel) => { const c = colorValido(color); if (c && contraste(c, papel) < VISIBLE) n++; };
  const recorrer = (nodo, papel) => {
    const o = objeto(nodo);
    if (o.type === 'paginaLibre') {
      const a = objeto(o.attrs), hoja = (!a.fondo && colorValido(a.papel)) || papel;
      for (const x of Array.isArray(a.objetos) ? a.objetos : []) if (x.tipo === 'texto') mirar(x.color, hoja);
      return;
    }
    if (o.type === 'text') for (const m of Array.isArray(o.marks) ? o.marks : []) if (m.type === 'textStyle') mirar(objeto(m.attrs).color, papel);
    for (const h of Array.isArray(o.content) ? o.content : []) recorrer(h, papel);
  };
  recorrer(objeto(contenido).doc, colorValido(objeto(contenido).papel) || colorValido(base) || PAPEL_BASE);
  return n;
}

/* Lo mismo para el color del numero y del encabezado ELEGIDO A MANO (el del capitulo, el de una pagina, el del contenido): cuantos casi no se ven
   sobre su papel. Solo cuenta, nunca cambia el color: el autor manda. Sobre un dibujo de PDF no se mide (no se sabe de que color es). */
export function marcasPocoVisibles(contenido, base, indice = null) {
  const o = objeto(contenido), libro = colorValido(base) || PAPEL_BASE, cap = colorValido(o.papel) || libro;
  let n = 0;
  const mirar = (color, papel) => { const c = colorValido(color); if (c && contraste(c, papel) < VISIBLE) n++; };
  mirar(o.tintaMarcas, cap);
  const recorrer = (nodo) => {
    const x = objeto(nodo);
    if (x.type === 'paginaLibre') { const a = objeto(x.attrs); if (!a.fondo) mirar(a.tinta, colorValido(a.papel) || cap); return; }
    for (const h of Array.isArray(x.content) ? x.content : []) recorrer(h);
  };
  recorrer(o.doc);
  if (indice) mirar(objeto(indice).tinta, colorValido(objeto(indice).papel) || libro);
  return n;
}
