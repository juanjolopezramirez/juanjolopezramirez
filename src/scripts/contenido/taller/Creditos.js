/* LA PAGINA DE CREDITOS: titulo, autor, derechos, edicion, ISBN y el aviso de cada Biblia. Es un objeto de una pagina libre
   (tipos/objetos.js, tipo `creditos`): se mueve, se duplica y se borra como los demas, y puede ir en cualquier pagina de diseño.

     { tipo: 'creditos', x, y, w, h, tam: '9pt', lugar, alinear, anio, licencia, lineas: ['titulo', …], textos: { isbn: '…' },
       biblias: [{ v: 'rvr1960', texto: '' }] }

   Dos clases de linea:
     - FRASES: el Taller las escribe solo con los datos del libro. Se encienden o se apagan (`lineas`); si el autor escribe la suya
       (`textos`), manda la suya. La de las notas biblicas y la de las palabras de Jesus solo salen si el libro las usa.
     - DATOS: lo que solo sabe el autor (ISBN, editorial…). Vacio no sale.
   Nunca sale una linea a medias. El mismo arbol en la mesa y en el PDF (`arbolCreditos`), con el mismo estilo (`CSS_CREDITOS`).
   Puro: sin pagina y sin red. */
import { objeto, textoCrudo } from '../comun.js';
import { colorValido, tamanoValido } from './marcas.js';
import { hayCitas } from './notasLibro.js';
import { datos as datosDePasaje, jesusDePasaje } from './tipos/pasaje.js';
import { el, txt } from './tipos/ayuda.js';

export const FRASES = Object.freeze(['titulo', 'derechos', 'reproduccion', 'edicion', 'notas', 'jesus']);
export const DATOS = Object.freeze(['isbn', 'editorial', 'impreso', 'portada', 'ilustraciones', 'contacto', 'web', 'otras']);
export const LUGARES = Object.freeze(['arriba', 'centro', 'abajo']);
export const ALINEAR_CREDITOS = Object.freeze(['izquierda', 'centro', 'derecha']);
export const LINEA_MAX = 600;
export const OTRAS_MAX = 2000;
export const AVISO_MAX = 1200;
export const BIBLIAS_MAX = 8;
export const ANIO_MIN = 1400;
export const ANIO_MAX = 2200;

/* LOS AVISOS DE CADA BIBLIA, copiados de la pagina o del archivo de su propia editorial el 2026-12-12 (con sus enlaces en
   pendientes/citas-biblicas/avisos-oficiales-biblias.md). `aviso`: lo que se imprime, sin cambiarle una letra; '' = no se pudo
   confirmar con la editorial, asi que lo pega el autor. `solo`: el que la editorial da cuando es la unica Biblia del libro.
   `permiso`: donde se pide. Un aviso no es un permiso: los limites van en el panel (textos.js, credLimites). */
export const BIBLIAS = Object.freeze({
  rvr1960: { nombre: 'Reina-Valera 1960', permiso: 'licensing@americanbible.org', aviso: 'El texto bíblico ha sido tomado de la versión Reina-Valera © 1960 Sociedades Bíblicas en América Latina; © renovado 1988 Sociedades Bíblicas Unidas. Utilizado con permiso. Reina-Valera 1960® es una marca registrada de Sociedades Bíblicas Unidas, y se puede usar solamente bajo licencia.' },
  ntv: {
    nombre: 'Nueva Traducción Viviente', permiso: 'permisos@tyndale.com',
    aviso: 'El texto bíblico indicado con «NTV» ha sido tomado de la Santa Biblia, Nueva Traducción Viviente, © 2010 Tyndale House Foundation. Usado con permiso de Tyndale House Publishers, 351 Executive Dr., Carol Stream, IL 60188, Estados Unidos de América. Todos los derechos reservados.',
    solo: 'Todo el texto bíblico sin otra indicación ha sido tomado de la Santa Biblia, Nueva Traducción Viviente, © 2010 Tyndale House Foundation. Usado con permiso de Tyndale House Publishers, 351 Executive Dr., Carol Stream, IL 60188, Estados Unidos de América. Todos los derechos reservados.'
  },
  nvi: { nombre: 'Nueva Versión Internacional', permiso: 'biblica.com/permissions', aviso: '' },
  lbla: { nombre: 'La Biblia de las Américas', permiso: 'lockman.org', aviso: 'Escrituras tomadas de La Biblia de las Américas (LBLA), Copyright © 1986, 1995, 1997 por The Lockman Foundation. Usadas con permiso. www.LBLA.com' },
  nbla: { nombre: 'Nueva Biblia de las Américas', permiso: 'lockman.org', aviso: 'Escrituras tomadas de la Nueva Biblia de las Américas (NBLA), Copyright © 2005 por The Lockman Foundation. Usadas con permiso. www.NuevaBiblia.com' },
  nlt: { nombre: 'New Living Translation', permiso: 'tyndale.com', aviso: 'Scripture quotations marked NLT are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved.' },
  nkjv: { nombre: 'New King James Version', permiso: 'harpercollinschristian.com', aviso: 'Scripture taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved.' },
  rv1909: { nombre: 'Reina-Valera 1909', libre: true },
  web: { nombre: 'World English Bible', libre: true },
  otra: { nombre: '', aviso: '' }
});

/* Las licencias Creative Commons 4.0, con el nombre que les da creativecommons.org */
export const LICENCIAS = Object.freeze({
  todos: null,
  by: { es: 'Atribución', en: 'Attribution' },
  'by-sa': { es: 'Atribución-CompartirIgual', en: 'Attribution-ShareAlike' },
  'by-nc': { es: 'Atribución-NoComercial', en: 'Attribution-NonCommercial' },
  'by-nc-sa': { es: 'Atribución-NoComercial-CompartirIgual', en: 'Attribution-NonCommercial-ShareAlike' },
  'by-nc-nd': { es: 'Atribución-NoComercial-SinDerivadas', en: 'Attribution-NonCommercial-NoDerivatives' }
});

const TX = {
  es: {
    todos: 'Todos los derechos reservados.', cc: (n, s) => `Publicado con la licencia Creative Commons ${n} 4.0 Internacional (CC ${s.toUpperCase()} 4.0): creativecommons.org/licenses/${s}/4.0/deed.es`,
    reproduccion: 'Ninguna parte de este libro puede reproducirse sin permiso escrito del autor, salvo citas breves que mencionen la fuente.',
    edicion: (a) => (a ? `Primera edición, ${a}` : 'Primera edición'), portada: 'Diseño de portada: ', ilustraciones: 'Ilustraciones: ', contacto: 'Contacto: ', impreso: 'Impreso en ',
    libre: { rv1909: 'Las citas bíblicas son de la Reina-Valera 1909, de dominio público.', web: 'Las citas bíblicas son de la World English Bible, de dominio público.' },
    notas: 'En la edición digital, los versículos de las notas son de la Reina-Valera 1909, de dominio público.',
    jesus: ['Las palabras de Jesús aparecen en rojo.', 'Las palabras de Jesús aparecen en este color.']
  },
  en: {
    todos: 'All rights reserved.', cc: (n, s) => `Published under the Creative Commons ${n} 4.0 International license (CC ${s.toUpperCase()} 4.0): creativecommons.org/licenses/${s}/4.0/`,
    reproduccion: 'No part of this book may be reproduced without the written permission of the author, except for brief quotations that credit the source.',
    edicion: (a) => (a ? `First edition, ${a}` : 'First edition'), portada: 'Cover design: ', ilustraciones: 'Illustrations: ', contacto: 'Contact: ', impreso: 'Printed in ',
    libre: { rv1909: 'Scripture quotations are from the Reina-Valera 1909, which is in the public domain.', web: 'Scripture quotations are from the World English Bible, which is in the public domain.' },
    notas: 'In the digital edition, the verses in the notes are from the World English Bible, which is in the public domain.',
    jesus: ['The words of Jesus are printed in red.', 'The words of Jesus are printed in this color.']
  }
};
const lengua = (idioma) => (idioma === 'en' ? 'en' : 'es');
const esDe = (tabla, k) => typeof k === 'string' && Object.hasOwn(tabla, k);

/* ---- Los datos guardados ---- */
const escrito = (v, max) => textoCrudo(typeof v === 'string' ? v.replace(/\r\n?/g, '\n') : '', max).trim();
export const topeDe = (k) => (k === 'otras' ? OTRAS_MAX : LINEA_MAX);

export function datosDeCreditos(o) {
  const a = objeto(o), t = objeto(a.textos), textos = {};
  for (const k of [...FRASES, ...DATOS]) { const v = escrito(Object.hasOwn(t, k) ? t[k] : '', topeDe(k)); if (v) textos[k] = v; }
  const lineas = Array.isArray(a.lineas) ? FRASES.filter((k) => a.lineas.includes(k)) : [...FRASES];
  const vistas = new Set(), biblias = [];
  for (const x of Array.isArray(a.biblias) ? a.biblias.slice(0, 50) : []) {
    const v = objeto(x).v;
    /* Cada version una vez; «otra», las que hagan falta */
    if (!esDe(BIBLIAS, v) || (v !== 'otra' && vistas.has(v)) || biblias.length >= BIBLIAS_MAX) continue;
    vistas.add(v);
    biblias.push({ v, texto: escrito(objeto(x).texto, AVISO_MAX) });
  }
  return {
    tam: tamanoValido(a.tam) || '9pt',
    lugar: LUGARES.includes(a.lugar) ? a.lugar : 'abajo', alinear: ALINEAR_CREDITOS.includes(a.alinear) ? a.alinear : 'izquierda',
    anio: Number.isInteger(a.anio) && a.anio >= ANIO_MIN && a.anio <= ANIO_MAX ? a.anio : 0,
    licencia: esDe(LICENCIAS, a.licencia) ? a.licencia : 'todos', lineas, textos, biblias
  };
}

/* Un bloque nuevo: la caja del texto del libro (`m`: sus margenes en %), con la letra pequeña abajo, como en los libros impresos */
export const creditosNuevos = (anio, m) => ({
  tipo: 'creditos', x: m.izq, y: m.sup, w: Math.max(5, 100 - m.izq - m.der), h: Math.max(5, 100 - m.sup - m.inf), rot: 0, ...datosDeCreditos({ anio })
});

/* ---- Lo que el bloque sabe del libro ---- */
/* ¿Usa el libro citas biblicas en sus notas? ¿Trae palabras de Jesus en su color? `contenidos`: el JSON de los capitulos. */
export function usoBiblico(contenidos, idioma) {
  const lista = (Array.isArray(contenidos) ? contenidos : []).map((c) => objeto(objeto(c).doc || c));
  const pila = [...lista];
  let jesus = false, vistos = 0;
  while (pila.length && !jesus && vistos++ < 200000) {
    const n = objeto(pila.pop());
    if (n.type === 'text') jesus = Array.isArray(n.marks) && n.marks.some((m) => objeto(m).type === 'jesus');
    else if (n.type === 'pasaje') { const r = jesusDePasaje(datosDePasaje(null, objeto(n.attrs)), idioma); jesus = !!r && r.some((x) => x.rojo); }
    else if (Array.isArray(n.content)) for (const h of n.content) pila.push(h);
  }
  return { notas: hayCitas(lista, idioma), jesus };
}

/* ¿El color elegido se llama «rojo»? Un vino o un azul no: entonces la frase dice «en este color». '' = el rojo de siempre. */
export function esRojo(color) {
  const c = colorValido(color);
  if (!c) return true;
  const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (max !== r || d < 90) return false;
  const tono = ((g - b) / d) * 60;
  return tono >= -15 && tono <= 15;
}

/* Lo que las frases necesitan del libro. `obra`: sus datos (Obra); `uso`: lo que dio usoBiblico. */
export const contextoDeCreditos = (obra, uso) => {
  const o = objeto(obra), p = objeto(o.pagina);
  return { titulo: typeof o.titulo === 'string' ? o.titulo.trim() : '', autor: typeof p.autor === 'string' ? p.autor.trim() : '', idioma: o.idioma === 'en' ? 'en' : 'es', color: colorValido(objeto(p.jesus).color), notas: objeto(uso).notas === true, jesus: objeto(uso).jesus === true };
};

export const hayCreditos = (contenidos) => (Array.isArray(contenidos) ? contenidos : []).some((c) => {
  const doc = objeto(objeto(c).doc || c);
  return (Array.isArray(doc.content) ? doc.content : []).some((n) => objeto(n).type === 'paginaLibre' && Array.isArray(objeto(n.attrs).objetos) && n.attrs.objetos.some((o) => objeto(o).tipo === 'creditos'));
});

/* ---- Las frases ---- */
/* La frase que el Taller escribe sola para `k`, o '' si ahora no toca. `ctx`: { titulo, autor, idioma, notas, jesus, color }. */
export function fraseDe(k, o, ctx = {}) {
  const tx = TX[lengua(ctx.idioma)], cc = LICENCIAS[o.licencia];
  switch (k) {
    case 'titulo': return [ctx.titulo, ctx.autor].filter(Boolean).join('\n');
    case 'derechos': {
      const quien = ['©', o.anio || '', ctx.autor || ''].filter(Boolean).join(' ');
      /* «©» solo, sin año ni autor, no dice nada: queda la reserva de derechos */
      const antes = quien === '©' ? '' : `${quien}${quien.endsWith('.') ? '' : '.'} `;
      return antes + (cc ? tx.cc(cc[lengua(ctx.idioma)], o.licencia) : tx.todos);
    }
    /* Con una licencia Creative Commons si se puede copiar: esta frase diria lo contrario */
    case 'reproduccion': return cc ? '' : tx.reproduccion;
    case 'edicion': return tx.edicion(o.anio);
    case 'notas': return ctx.notas ? tx.notas : '';
    case 'jesus': return ctx.jesus ? tx.jesus[esRojo(ctx.color) ? 0 : 1] : '';
    default: return '';
  }
}

/* El aviso de una Biblia del bloque: el que pego el autor o, si no, el de su editorial */
export function avisoDeBiblia(b, o, idioma) {
  if (b.texto) return b.texto;
  const d = BIBLIAS[b.v];
  if (d.libre) return TX[lengua(idioma)].libre[b.v];
  return (d.solo && o.biblias.length === 1 ? d.solo : d.aviso) || '';
}

/* El ISBN, bien escrito o no: '' | 'bien' | 'mal' (el ultimo numero no cuadra, o faltan o sobran numeros). Solo avisa. */
export function revisarIsbn(v) {
  const s = String(v || '').replace(/^\s*isbn(?:-1[03])?:?/i, '').replace(/[\s‐-―-]/g, '').toUpperCase();
  if (!s) return '';
  if (/^97[89]\d{10}$/.test(s)) return [...s].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0 ? 'bien' : 'mal';
  if (/^\d{9}[\dX]$/.test(s)) return [...s].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 === 0 ? 'bien' : 'mal';
  return 'mal';
}

const datoDe = (k, v, tx) => (k === 'isbn' ? (/^isbn/i.test(v) ? v : `ISBN ${v}`) : (typeof tx[k] === 'string' ? tx[k] : '') + v);

/* Los renglones que salen, por grupos (entre grupo y grupo va un aire): [[{ k, t }]] */
export function gruposDeCreditos(datos, ctx = {}) {
  const o = datosDeCreditos(datos), tx = TX[lengua(ctx.idioma)];
  const frase = (k) => (o.lineas.includes(k) ? o.textos[k] || fraseDe(k, o, ctx) : '');
  const dato = (k) => (o.textos[k] ? datoDe(k, o.textos[k], tx) : '');
  const de = (ks, f) => ks.flatMap((k) => { const t = f(k); return t ? [{ k, t }] : []; });
  return [
    de(['titulo'], frase),
    de(['derechos', 'reproduccion'], frase),
    [...de(['edicion'], frase), ...de(['isbn', 'editorial', 'impreso'], dato)],
    de(['portada', 'ilustraciones'], dato),
    o.biblias.flatMap((b) => { const t = avisoDeBiblia(b, o, ctx.idioma); return t ? [{ k: 'biblia', t }] : []; }),
    de(['notas', 'jesus'], frase),
    de(['contacto', 'web', 'otras'], dato)
  ].filter((g) => g.length);
}

/* ---- El dibujo ---- */
export const claseDeCreditos = (o) => `creditos--${o.lugar} creditos--al-${o.alinear}`;

/* En el titulo, el primer renglon es el titulo y los demas, el autor. Lo de Jesus va en su propio color (la clase del texto). */
export function arbolCreditos(o, ctx = {}) {
  const parrafo = ({ k, t }) => {
    const trozos = t.split('\n').map((x) => x.trim()).filter(Boolean);
    if (k === 'titulo') return trozos.map((x, i) => el('p', i ? '' : 'creditos__titulo', [txt(x)]));
    return trozos.map((x) => el('p', '', [k === 'jesus' ? el('span', 'jesus', [txt(x)]) : txt(x)]));
  };
  return el('div', 'creditos', gruposDeCreditos(o, ctx).map((g) => el('div', 'creditos__grupo', g.flatMap(parrafo))));
}

/* El mismo estilo en la mesa (Mesa.aplicarPagina) y en el PDF (hoja.aHoja, solo si el libro tiene creditos). La medida del renglon no
   pasa de unas 70 letras: en una hoja grande la letra pequeña no se vuelve una linea larguisima. */
export const CSS_CREDITOS = `
.obj--creditos { display: flex; flex-direction: column; line-height: 1.45; text-align: left; }
.obj--creditos.creditos--centro { justify-content: center; }
.obj--creditos.creditos--abajo { justify-content: flex-end; }
.obj--creditos .creditos { width: 100%; max-width: 34em; }
.obj--creditos.creditos--al-centro { text-align: center; align-items: center; }
.obj--creditos.creditos--al-derecha { text-align: right; align-items: flex-end; }
.obj--creditos .creditos__grupo + .creditos__grupo { margin-top: 1.1em; }
.obj--creditos .creditos__grupo p { margin: 0; font-size: 1em; line-height: inherit; text-align: inherit; text-indent: 0; white-space: normal; overflow-wrap: anywhere; text-wrap: pretty; }
.obj--creditos .creditos__grupo p + p { margin-top: .3em; }
.obj--creditos .creditos__grupo .creditos__titulo { font-size: 1.2em; font-weight: 700; line-height: 1.3; }`;
