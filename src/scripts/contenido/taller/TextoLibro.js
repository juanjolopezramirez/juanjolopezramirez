/* EL TEXTO DE UN CAPITULO: el JSON que produce el editor (ProseMirror), revisado.

   LA REGLA: lo que entra a la base y lo que sale hacia la vista pasa por aqui. Solo quedan los
   tipos del registro (tipos/indice.js), sus atributos y las marcas de marcas.js. De lo que no
   se conoce se conserva el TEXTO y se cuenta en `descartados`: un libro nunca pierde palabras
   en silencio, y por eso tampoco se corta: si algo pasa de los topes, no se guarda y se avisa.

   Aqui no se usan `trozos()` ni `textoCrudo` de bloques.js: uno corta a las 2000 letras y el otro
   quita las marcas invisibles que el hebreo y el arabe necesitan para leerse bien. */
import { bytes, objeto } from '../comun.js';
import { POR_NODO } from './tipos/indice.js';
import { colorValido, limpiarMarcas } from './marcas.js';
import { esMarcaDeVoz } from './voces.js';
import { el, txt } from './tipos/ayuda.js';
import { VERSION_CONTENIDO } from './Migrar.js';
import { palabraLimpia, rolLimpio } from './IndiceLibro.js';
import { citasConVoz, enlaceDeMarca, esMarcaNota, estiloDeNotas, letraDeVersos } from './notasLibro.js';
import { nombreDeTono, tonoSobrePapel } from '../../lector/resalteNota.js';
import { esOscuro, leerColor } from '../../lector/colorNota.js';
import { conContextoBoton } from './tipos/boton.js';
import { CELDAS, DENTRO_DE_TABLA } from './tipos/tabla.js';
import { limpiarFranja } from './Franja.js';

export const TOPE_BYTES = 3 * 1000 * 1000;
export const TOPE_NODOS = 50000;
const TITULO_MAX = 300;                       // el mismo tope de supabase/012_taller.sql
/* El nombre de un capitulo: sin controles ni lo que da la vuelta al texto, en un renglon, y cortado sin dejar medio
   emoji (la base rechaza un caracter partido y el guardado no terminaria nunca) */
export const tituloLimpio = (v) => textoLibro(v).replace(/\s+/g, ' ').trim().slice(0, TITULO_MAX).replace(/[\uD800-\uDBFF]$/, '');
const PROFUNDIDAD_MAX = 40;

/* Quita controles y lo que da la vuelta al texto; conserva ZWJ, ZWNJ, LRM y RLM */
const QUITAR = /[\u0000-\u0008\u000B-\u001F\u007F‪-‮⁦-⁩﻿]/g;
export const textoLibro = (v) => (typeof v === 'string' ? v.replace(QUITAR, '') : '');

const LLAVE = /\{([^{}\n]{1,60})\}/g;

function soloTexto(n) {
  const o = objeto(n);
  if (typeof o.text === 'string') return textoLibro(o.text);
  return (Array.isArray(o.content) ? o.content : []).map(soloTexto).join(' ').trim();
}

/* `ctx`: { enColumnas, enTabla, padre } (el tipo del nodo de arriba). Una fila solo cuelga de una tabla y una celda solo de una fila; dentro de
   una tabla solo viven los bloques de tipos/tabla.js (DENTRO_DE_TABLA) y ninguna tabla dentro de otra: lo demas queda como texto. */
function fueraDeLugar(tipo, o, ctx, enColumnas) {
  /* Ni dentro de otra tabla ni dentro de columnas (que no pasan de una hoja): queda su texto */
  if (o.type === 'table') return ctx.enTabla || enColumnas;
  if (o.type === 'tableRow') return ctx.padre !== 'table';
  if (CELDAS.has(o.type)) return ctx.padre !== 'tableRow';
  return ctx.enTabla && !DENTRO_DE_TABLA.has(o.type);
}

function limpiarNodo(n, cuenta, prof, enColumnas, ctx = { enTabla: false, padre: '' }) {
  const o = objeto(n);
  cuenta.nodos++;
  const tipo = POR_NODO.get(o.type);
  if (!tipo || prof > PROFUNDIDAD_MAX || (o.type === 'columnas' && enColumnas) || (tipo.soloArriba && enColumnas) || fueraDeLugar(tipo, o, ctx, enColumnas)) {
    cuenta.descartados++;
    /* Una franja de subetapa guarda su nombre en un atributo: dentro de columnas queda como texto */
    const t = soloTexto(o) || (tipo && tipo.soloArriba ? textoLibro(objeto(o.attrs).texto) : '');
    return t ? [{ type: 'paragraph', attrs: { capital: false, alinear: '' }, content: [{ type: 'text', text: t }] }] : [];
  }
  const attrs = tipo.datos(o.type, objeto(o.attrs));
  /* Un boton dentro de una celda va en su linea: uno suelto no ocupa renglon y no tiene hoja a la que acotarse */
  if (ctx.enTabla && o.type === 'boton') attrs.suelto = null;
  const salida = { type: o.type, attrs };
  if (tipo.contiene === 'enlinea') salida.content = enLinea(o.content, cuenta);
  else if (tipo.contiene === 'bloques') {
    const dentro = enColumnas || o.type === 'columnas';
    const hijos = bloques(o.content, cuenta, prof + 1, dentro, { enTabla: ctx.enTabla || o.type === 'table', padre: o.type });
    if (o.type === 'columnas') {
      const cols = hijos.filter((h) => h.type === 'columna').slice(0, attrs.anchos.length);
      while (cols.length < attrs.anchos.length) cols.push({ type: 'columna', attrs: {}, content: [vacio()] });
      salida.content = cols;
    } else if (tipo.arreglar) salida.content = tipo.arreglar(o.type, attrs, hijos, cuenta);
    else salida.content = hijos.length || !(tipo.minimo && tipo.minimo(o.type)) ? hijos : [vacio()];
    /* La celda vacia lleva un parrafo, como el editor */
    if (CELDAS.has(o.type) && !salida.content.length) salida.content = [vacio()];
  }
  if (salida.content && !salida.content.length) delete salida.content;
  return [salida];
}
const vacio = () => ({ type: 'paragraph', attrs: { capital: false, alinear: '' } });

function bloques(lista, cuenta, prof, enColumnas, ctx) {
  return (Array.isArray(lista) ? lista : []).flatMap((n) => limpiarNodo(n, cuenta, prof, enColumnas, ctx));
}

function enLinea(lista, cuenta) {
  const salida = [];
  for (const n of Array.isArray(lista) ? lista : []) {
    const o = objeto(n);
    cuenta.nodos++;
    if (o.type === 'hardBreak') { salida.push({ type: 'hardBreak' }); continue; }
    const fila = POR_NODO.get(o.type);
    if (fila && fila.enLinea) { salida.push({ type: o.type, attrs: fila.datos(o.type, objeto(o.attrs)) }); continue; }
    const t = o.type === 'text' ? textoLibro(o.text) : soloTexto(o);
    if (o.type !== 'text') cuenta.descartados++;
    if (!t) continue;
    cuenta.letras += t.length;
    const marcas = o.type === 'text' ? limpiarMarcas(o.marks) : [];
    /* Un enlace que no pasa las reglas pierde el enlace, no el texto: se cuenta para avisar */
    if (Array.isArray(o.marks) && o.marks.some((m) => objeto(m).type === 'link') && !marcas.some((m) => m.type === 'link')) cuenta.descartados++;
    /* Lo mismo una definicion o una cita que no pasa (notasLibro.js): se queda la palabra, sin su nota */
    if (Array.isArray(o.marks) && o.marks.some((m) => esMarcaNota(objeto(m).type)) && !marcas.some((m) => esMarcaNota(m.type))) cuenta.descartados++;
    salida.push({ type: 'text', text: t, ...(marcas.length ? { marks: marcas } : {}) });
  }
  return salida;
}

/* LO PROPIO DE UN CAPITULO, ademas de su texto y su color de papel: el nombre puesto a mano, si sale en el contenido, si
   lleva numero, su papel en el libro (`rol`: prefacio, introduccion… o `custom` con `rolTexto`) y su palabra propia
   (`palabra`: «Etapa»). Un solo lugar los lee y los escribe: asi ninguna copia (guardar, unir, bajar, recargar) pierde
   uno. Se guardan solo cuando no son los de siempre. */
export const propiosDe = (contenido) => {
  const x = objeto(contenido);
  return { titulo: tituloLimpio(x.titulo), enIndice: x.enIndice !== false, numerar: x.numerar !== false, ...rolLimpio(x.rol, x.rolTexto), palabra: palabraLimpia(x.palabra), ...(colorValido(x.tintaMarcas) ? { tintaMarcas: colorValido(x.tintaMarcas) } : {}), ...(limpiarFranja(x.franja) ? { franja: limpiarFranja(x.franja) } : {}) };
};
export const propiosAGuardar = (p) => {
  const x = objeto(p), titulo = tituloLimpio(x.titulo), { rol, rolTexto } = rolLimpio(x.rol, x.rolTexto), palabra = palabraLimpia(x.palabra), tintaMarcas = colorValido(x.tintaMarcas), franja = limpiarFranja(x.franja);
  return {
    ...(titulo ? { titulo } : {}), ...(x.enIndice === false ? { enIndice: false } : {}), ...(x.numerar === false ? { numerar: false } : {}),
    ...(rol ? { rol } : {}), ...(rolTexto ? { rolTexto } : {}), ...(palabra ? { palabra } : {}), ...(tintaMarcas ? { tintaMarcas } : {}), ...(franja ? { franja } : {})
  };
};

/* { contenido: { version, papel?, doc }, letras, nodos, descartados }. `papel` es el color del capitulo. */
export function limpiarContenido(json) {
  const o = objeto(json), doc = objeto(o.doc || o), cuenta = { nodos: 0, letras: 0, descartados: 0 };
  const hijos = bloques(doc.content, cuenta, 0, false);
  const papel = colorValido(o.papel);
  /* El nombre puesto a mano (gana al primer titulo: hace falta cuando el capitulo empieza con una pagina de PDF)
     y si el capitulo sale en el contenido. Sin datos, como siempre. */
  return {
    contenido: { version: VERSION_CONTENIDO, ...(papel ? { papel } : {}), ...propiosAGuardar(o), doc: { type: 'doc', content: hijos.length ? hijos : [vacio()] } },
    ...cuenta
  };
}

/* ¿Cabe? Si no, no se guarda: nunca se corta un libro */
export function cabeEnElCapitulo(limpio) {
  return limpio.nodos <= TOPE_NODOS && bytes(limpio.contenido) <= TOPE_BYTES;
}

/* Las llaves que aparecen en el texto, sin repetir */
export function llavesDe(contenido) {
  const halladas = new Set();
  const andar = (n) => {
    if (typeof n.text === 'string') for (const m of n.text.matchAll(LLAVE)) halladas.add(m[1].trim());
    (n.content || []).forEach(andar);
  };
  andar(objeto(objeto(contenido).doc));
  return [...halladas];
}

/* ---- Del JSON al arbol neutro -------------------------------------------------- */
/* Una palabra con nota es un ENLACE a /nota/#n=… (lector/notaEnPdf.js) con el idioma del libro: el lector abre la nota encima
   del libro, un visor cualquiera abre la pagina /nota/. Una nota que no cabe en un enlace ya no llega aqui: limpiarMarcas la
   quita al limpiar y enLinea la cuenta en `descartados`. Si aun asi faltara el enlace, queda la palabra sola.
   `o.notas` (las del libro, ConfigPagina.notas): una cita lleva la letra de los versiculos del libro, o la de los libros
   nuevos si no se eligio (letraDeVersos), y toda nota el estilo del libro (colores por tema y efectos: estiloDeNotas). Sin
   `o.notas` (quien no saca el PDF de un libro), la nota va sin letra ni estilo. */
function conNota(nodo, m, o) {
  const libro = o.notas && typeof o.notas === 'object' ? o.notas : null;
  const fv = libro && m.type === 'citaBiblica' ? letraDeVersos(libro.letraVersos) : undefined;
  /* `impreso`: el marcador del «Resaltador» ya sale impreso en la pagina (hoja.js), el lector no lo pinta de nuevo.
     El PAPEL de su capitulo (`o.papelCapitulo`) decide el sello de papel oscuro y el tono del marcador impreso (resalteNota.
     tonoSobrePapel: el claro sobre papel claro, el bajo sobre oscuro, y uno que se distinga sobre un papel de color); sin el
     (la mesa), el del libro. */
  const estilo = libro ? estiloDeNotas(libro) : undefined;
  const papel = leerColor(o.papelCapitulo);
  const href = enlaceDeMarca(m, o.idioma, { fv, estilo, impreso: true, voces: o.citaVoces, ...(papel ? { oscuro: esOscuro(papel) } : {}) });
  const deClase = estilo ? estilo[m.type === 'definicion' ? 'd' : 'c'] : null;
  const marcador = href && papel && deClase && deClase.h === 'r' ? { 'background-color': tonoSobrePapel(nombreDeTono(deClase.hc), o.papelCapitulo) } : {};
  return href ? el('a', `nota ${m.type === 'definicion' ? 'nota--def' : 'nota--cita'}`, [nodo], { href }, marcador) : nodo;
}

function marcado(n, o = {}) {
  let nodo = txt(n.text);
  /* Quien habla (voces.js) va por DENTRO de todo: un color puesto a mano o un enlace encima no lo tapan (hoja.js → .libro .jesus) */
  const voz = (n.marks || []).find((m) => esMarcaDeVoz(m.type));
  if (voz) nodo = el('span', voz.type, [nodo]);
  for (const m of n.marks || []) {
    if (esMarcaDeVoz(m.type)) continue;
    if (esMarcaNota(m.type)) { nodo = conNota(nodo, m, o); continue; }
    if (m.type === 'bold') nodo = el('strong', '', [nodo]);
    else if (m.type === 'italic') nodo = el('em', '', [nodo]);
    else if (m.type === 'underline') nodo = el('u', '', [nodo]);
    else if (m.type === 'strike') nodo = el('s', '', [nodo]);
    else if (m.type === 'superscript') nodo = el('sup', '', [nodo]);
    else if (m.type === 'subscript') nodo = el('sub', '', [nodo]);
    else if (m.type === 'link') nodo = el('a', '', [nodo], { href: m.attrs.href });
    else if (m.type === 'textStyle') {
      const a = m.attrs, estilo = {};
      if (a.color) estilo.color = a.color;
      if (a.fontSize) estilo['font-size'] = a.fontSize;
      if (a.fontFamily) estilo['font-family'] = `"${a.fontFamily}", Georgia, serif`;
      nodo = el('span', '', [nodo], {}, estilo);
    }
  }
  return nodo;
}

function aArbol(n, salida, o) {
  if (n.type === 'text') return marcado(n, o);
  if (n.type === 'hardBreak') return el('br');
  const tipo = POR_NODO.get(n.type);
  if (!tipo) return null;
  /* Una cita junto a palabras marcadas a mano (de Dios, de Jesus, del Espiritu) lo dice en su enlace: el filtro «¿Quién habla?» */
  const conVoz = citasConVoz(n.content);
  const hijos = (n.content || []).map((h) => aArbol(h, salida, conVoz.has(h) ? { ...o, citaVoces: conVoz.get(h) } : o)).filter(Boolean);
  return tipo[salida]({ ...n, attrs: n.attrs || {} }, hijos, o);
}

/* `salida` es 'pdf' o 'web'. Se vuelve a limpiar: esto no depende de que alguien haya limpiado antes.
   `o.citaVoces` lo pone aArbol, no quien llama. `o.idioma` (el del libro) va en cada nota, y `o.notas.letraVersos` en cada cita; `o.paginaMm`, `o.cuerpo` y `o.papelCapitulo` dicen a los botones como se ven
   y `o.notas.botones` que efectos tienen (tipos/boton.js: su aspecto viaja en su enlace). */
export function aNodos(contenido, salida, o = {}) {
  /* `botones`: lo que el libro eligio para sus botones (notas.botones, lector/efectoBoton.js). Sin `o.notas` queda sin definir: no se
     inventa un efecto para quien no arma un libro. */
  const botones = o.notas && typeof o.notas === 'object' ? (typeof o.notas.botones === 'string' ? o.notas.botones : '') : undefined;
  const ctx = o.paginaMm ? { paginaMm: o.paginaMm, cuerpo: o.cuerpo, papel: o.papelCapitulo, idioma: o.idioma, botones, ondasBoton: o.notas?.ondasBoton } : null;
  return conContextoBoton(ctx, () => limpiarContenido(contenido).contenido.doc.content.map((n) => aArbol(n, salida, o)).filter(Boolean));
}
