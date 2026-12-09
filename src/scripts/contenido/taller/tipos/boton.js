/* Un boton: abre un enlace o copia un texto que deja el fundador. Va en su propia linea del texto, o suelto
   en una pagina libre (tipos/objetos.js). Un PDF no puede tocar el portapapeles: ahi el boton de copiar
   solo se dibuja, y funciona en el libro web. Sin su enlace o su texto se avisa en la mesa, y sale sin accion. */
import { enlaceSeguro, texto } from '../../comun.js';
import { enlaceDeCopia } from '../../../lector/copiaEnPdf.js';
import { destinoSeguro, enlaceDeCopiaConAspecto, enlaceDeIr, enlaceDePaginaBoton, ORIGEN_BOTON, paginaValidaDeBoton } from '../../../lector/botonEnPdf.js';
import { CON_INSTRUCCION, SIN_INSTRUCCION, aireEnPt, categoriaDeBoton, decodificarOndas, deLibro, necesitaAire, sello } from '../../../lector/efectoBoton.js';
import { colorValido } from '../marcas.js';
import { tintaPara } from '../colores.js';
import { alineacion, el, txt } from './ayuda.js';
import { LADOS, arbolIcono, limpiarIcono } from '../iconosBoton.js';
import { claseDeAspecto, esHueco, estiloAspecto, estiloSuelto, limpiarAspecto, limpiarSuelto, PILDORA, sombraDe } from '../aspectoBoton.js';

export const tipo = 'boton';
export const nodos = ['boton'];
export const contextos = ['texto'];
export const contiene = 'nada';
export const editor = 'boton';
export const TEXTO_MAX = 120;
export const COPIA_MAX = 5000;

/* Lo que se copia va a parar a otra herramienta, como una IA, que puede leer lo que aqui no se ve: se va todo
   caracter invisible. Quedan el salto de linea, el tabulador y lo que necesitan el hebreo y los emojis. */
const OCULTOS = new RegExp('[\\u0000-\\u0008\\u000B-\\u001F\\u007F-\\u009F\\u200B\\u2028-\\u202E\\u2060-\\u206F\\uFEFF\\u{E0000}-\\u{E007F}\\u{E0100}-\\u{E01EF}]', 'gu');

export const enlaceDeBoton = (v) => (enlaceSeguro(v) && v.startsWith('https://') ? v : '');
export function enlacePublicoDeLibro(v) {
  const enlace = destinoSeguro(v);
  if (!enlace) return '';
  const u = new URL(enlace);
  if (!/^(?:www\.)?juanjolopezramirez\.com$/i.test(u.hostname)) return enlace;
  try { return /(?:^|\/)vista\/?$/i.test(decodeURIComponent(u.pathname)) ? '' : enlace; }
  catch { return ''; }
}

/* `que` dice que se copia: un 'texto' (lo de siempre) o un 'prompt'. Solo cuenta al copiar; un boton de antes no lo trae y copia texto. */
export const datosDeBoton = (a) => ({
  texto: texto(a.texto, TEXTO_MAX), accion: ['copiar', 'pagina', 'libro'].includes(a.accion) ? a.accion : 'enlace', que: a.que === 'prompt' ? 'prompt' : 'texto',
  enlace: a.accion === 'libro' ? enlacePublicoDeLibro(a.enlace) : enlaceDeBoton(a.enlace),
  ...(a.accion === 'pagina' || a.accion === 'libro' ? { pagina: paginaValidaDeBoton(a.pagina) } : {}),
  copia: typeof a.copia === 'string' ? a.copia.replace(OCULTOS, '').slice(0, COPIA_MAX) : '', fondo: colorValido(a.fondo), color: colorValido(a.color),
  icono: limpiarIcono(a.icono), lado: LADOS.includes(a.lado) ? a.lado : 'izq', aspecto: limpiarAspecto(a.aspecto)
});

/* El icono va a un lado del texto, o solo: entonces el texto no se ve pero sigue siendo el nombre del boton
   (lo lee el lector de pantalla y lo copia quien selecciona en el PDF) */
export function hijosDeBoton(o) {
  const icono = arbolIcono(o.icono), t = txt(o.texto);
  if (!icono) return [t];
  if (!o.texto) return [icono];            // sin texto, el icono va centrado y sin hueco a su lado
  const nombre = el('span', 'boton__texto', [t]);
  return o.lado === 'der' ? [nombre, icono] : [icono, nombre];
}
export const claseDeIcono = (o) => (limpiarIcono(o.icono) ? ` boton--icono${o.lado === 'solo' ? ' boton--solo' : ''}` : '');
/* Lo que dice la clase: el icono y el aspecto (sin relleno, «Duolingo»). Sin ninguno de los dos, '' como siempre. */
export const claseDeBoton = (o) => claseDeIcono(o) + claseDeAspecto(o);

/* `suelto`: null, o { dx, dy, rot }: el boton no ocupa renglon y se mueve desde el lugar de su parrafo */
export const datos = (_, a) => ({ ...datosDeBoton(a), alinear: alineacion(a.alinear), suelto: limpiarSuelto(a.suelto) });
export const botonIncompleto = (o) => (o.accion === 'copiar' ? !o.copia : o.accion === 'pagina' ? !paginaValidaDeBoton(o.pagina) : !o.enlace);

export function destinoDeBoton(o) {
  const enlace = o.accion === 'libro' ? enlacePublicoDeLibro(o.enlace) : enlaceDeBoton(o.enlace);
  if (o.accion !== 'libro' || !enlace || !paginaValidaDeBoton(o.pagina)) return enlace;
  try {
    const u = new URL(enlace);
    if (u.origin === ORIGEN_BOTON && /\/recursos\/?$/.test(u.pathname)) {
      const partes = u.hash.slice(1).split('&').filter((s) => s && !/^[pc]=/.test(s));
      u.hash = [...partes, `p=${o.pagina}`].join('&');
    } else if (u.origin === ORIGEN_BOTON && /^\/[a-z0-9-]+\/?$/.test(u.pathname)) {
      u.searchParams.delete('c');
      u.searchParams.set('p', String(o.pagina));
    } else u.hash = `page=${o.pagina}`;
    return u.href;
  } catch { return ''; }
}

/* Sin relleno (contorno y texto), el color del boton pinta la letra y la linea (y, si no hay, el color de la letra); con relleno, el fondo y su letra legible */
export const estiloDeBoton = (o) => ({
  ...(esHueco(o)
    ? (o.fondo || o.color ? { color: o.fondo || o.color } : {})
    : { ...(o.fondo ? { 'background-color': o.fondo, color: o.color || tintaPara(o.fondo) } : {}), ...(o.color ? { color: o.color } : {}) }),
  ...estiloAspecto(o)
});

/* EL ASPECTO QUE VIAJA EN EL ENLACE (lector/botonEnPdf.js): para que el lector dibuje encima un gemelo que se hunde y dice
   «Copiado». Necesita la hoja (sus medidas van en fraccion del alto de la hoja), la letra del cuerpo y el papel: los pone
   quien arma el libro (TextoLibro.aNodos y la pagina libre) mientras arma, con `conContextoBoton`. Sin hoja (una prueba, la
   mesa) el boton sale como siempre: el enlace de siempre, sin aspecto. */
let contexto = null;
export function conContextoBoton(parche, fn) {
  const antes = contexto;
  contexto = parche ? { ...(antes || {}), ...parche } : antes;
  try { return fn(); } finally { contexto = antes; }
}
const PT_POR_MM = 72 / 25.4, PT_POR_PX = 0.75;
const RADIO_BASE_EM = 0.45;                          // .libro .boton { border-radius: .45em } (hoja.js)
const LETRA_BASE_EM = 0.95;                          // .libro .boton { font-size: .95em }
const COPIADO = { es: 'Copiado', en: 'Copied' };
const PROMPT_COPIADO = { es: 'Prompt copiado', en: 'Prompt copied' };
/* La letra del boton en pt: la que pide su estilo (un boton de pagina libre), o .95 del cuerpo del libro */
const tamanoPtDe = (c, estilo) => (/^\d+(?:\.\d+)?pt$/.test((estilo && estilo['font-size']) || '') ? parseFloat(estilo['font-size']) : (Number(c && c.cuerpo && c.cuerpo.tamanoPt) || 11) * LETRA_BASE_EM);

/* EL AIRE bajo un boton muy ancho (lector/efectoBoton.js, «El aire bajo un boton muy ancho»): los pt de margen de abajo que se le dejan,
   o 0 si no hace falta. Solo en un libro de ahora (con lo que pidio para sus botones), con la instruccion de su categoria encendida, en
   un boton que va en su renglon (no suelto) y cuya instruccion, con la misma cuenta del lector, solo cabria debajo. `c`: { paginaMm,
   cuerpo, botones }, lo que arma el libro; la mesa pasa lo mismo desde su configuracion (nodos/boton.js): si no, la mesa y el PDF
   cortarian las paginas distinto. */
export function aireDeBoton(o, c = contexto, estilo = {}) {
  if (!o || typeof o !== 'object' || !c || !c.paginaMm || typeof c.botones !== 'string' || o.suelto || botonIncompleto(o)) return 0;
  const cat = categoriaDeBoton(o);
  if (!CON_INSTRUCCION.includes(cat) || (deLibro(c.botones)[cat] & SIN_INSTRUCCION) !== 0) return 0;
  const tamPt = tamanoPtDe(c, estilo), i = limpiarIcono(o.icono);
  const { caja } = decodificarOndas(c.ondasBoton?.[cat]);
  return necesitaAire({ categoria: cat, anchoMm: Number(c.paginaMm.anchoMm), altoMm: Number(c.paginaMm.altoMm), margenes: c.paginaMm.margenes, tamPt, letras: Array.from(o.texto || '').length, icono: !!i, solo: !!i && o.lado === 'solo', alinear: o.alinear, caja })
    ? aireEnPt(tamPt, caja) : 0;
}
/* Lo que arma el libro para sus botones, desde la configuracion de la hoja (ConfigPagina): la mesa y «Ver como libro» pasan lo mismo que hoja.js */
export const contextoDeConfig = (cfg) => (cfg && typeof cfg === 'object'
  ? { paginaMm: { anchoMm: cfg.anchoMm, altoMm: cfg.altoMm, margenes: cfg.margenes }, cuerpo: cfg.cuerpo, botones: cfg.notas && typeof cfg.notas.botones === 'string' ? cfg.notas.botones : '', ondasBoton: cfg.notas?.ondasBoton }
  : null);
/* Se dice cuando cambia algo que mueve el aire (la ventana «Efectos…»): la mesa vuelve a dibujar sus botones en linea */
export const EVENTO_AIRE = 'taller:aire-de-botones';
export function estiloDeAire(o, c = contexto, estilo = {}) {
  const pt = aireDeBoton(o, c, estilo);
  return pt > 0 ? { 'margin-bottom': `${pt}pt` } : {};
}

export function aspectoParaEnlace(o, estilo = {}, { aire = false } = {}) {
  const c = contexto, p = c && c.paginaMm;
  const altoPt = p && Number(p.altoMm) > 0 ? Number(p.altoMm) * PT_POR_MM : 0;
  if (!altoPt) return null;
  const cuerpo = c.cuerpo || {};
  const tamPt = tamanoPtDe(c, estilo);
  const a = o.aspecto, s = sombraDe(o), x = {};
  x.e = a ? a.estilo : 'base';
  const hueco = esHueco(o);
  const fondo = hueco ? '' : o.fondo || '', letra = hueco ? o.fondo || o.color || '' : o.color || (o.fondo ? tintaPara(o.fondo) : '');
  if (fondo) x.f = fondo;
  if (letra) x.c = letra;
  if (s && s.blur === 0 && /^#[0-9a-f]{6}$/.test(s.color)) { x.s = s.color; x.lh = (s.y * PT_POR_PX) / altoPt; }
  x.rr = a && a.radio === PILDORA ? 1 : ((a && typeof a.radio === 'number' ? a.radio * PT_POR_PX : RADIO_BASE_EM * tamPt) / altoPt);
  if (a && a.negrita) x.n = 1;
  if (o.texto) x.x = o.texto;
  const i = limpiarIcono(o.icono);
  if (i && i.nombre) x.i = i.nombre;
  if (i) x.l = o.lado;
  if (cuerpo.fuente) x.fu = cuerpo.fuente;
  x.fs = tamPt / altoPt;
  const papel = colorValido(c.papel);
  if (papel) x.pf = papel;
  if (o.accion === 'copiar') x.k = (o.que === 'prompt' ? PROMPT_COPIADO : COPIADO)[c.idioma === 'en' ? 'en' : 'es'];
  if (a && a.borde > 0) { x.bw = (a.borde * PT_POR_PX) / altoPt; if (a.bordeColor) x.bc = a.bordeColor; x.bl = a.linea; }
  if (a && a.opacidad < 100) x.o = a.opacidad;
  /* Los efectos (lector/efectoBoton.js): `q` si copia un prompt y `ef` con lo que el libro pidio para su categoria. Con `c.botones`
     sin definir (quien arma nodos sin un libro) no hay `ef`: el boton sale como siempre. */
  Object.assign(x, sello(categoriaDeBoton(o), c.botones, c.ondasBoton));
  if (o.accion === 'libro') x.q = 'l';
  /* `ai`: el Taller dejo un renglon de aire debajo de este boton (estiloDeAire): el lector dibuja ahi la instruccion si no cabe al lado */
  if (aire && x.ef !== undefined && (x.ef & SIN_INSTRUCCION) === 0) x.ai = 1;
  return x;
}
/* Todo boton que abre un enlace, dentro de un libro, va por /ir/ (botonEnPdf.js; decision de Juanjo, 2026-12-08): asi el lector lo
   reconoce como boton (se hunde, avisa y dice «Se abrio en otra pestaña»), y en otro visor de PDF la pagina dice a donde lleva antes
   de ir. Antes solo el «Duolingo» iba asi y los demas iban directos. Fuera de un libro (sin hoja, no hay aspecto) y en la web, directo. */
export const vaPorIr = (o) => ['enlace', 'libro'].includes(o.accion) && !!o.enlace;

export function piezaDeBoton(o, claseBase, estilo, web) {
  const hijos = hijosDeBoton(o), clase = claseBase + claseDeBoton(o);
  /* El aire solo va en un boton de su renglon (ni suelto ni objeto de una pagina libre), en el PDF; se sella en su enlace (`ai`) */
  const enLinea = !o.suelto && !/\bobj\b/.test(claseBase);
  const aire = !web && enLinea ? aireDeBoton(o, contexto, estilo) : 0;
  const aspecto = web ? null : aspectoParaEnlace(o, estilo, { aire: aire > 0 });
  const e = { ...estiloDeBoton(o), ...(aspecto && aspecto.ai ? { 'margin-bottom': `${aire}pt` } : {}), ...estilo };
  if (o.accion === 'pagina' && !botonIncompleto(o)) {
    return el('a', clase, hijos, { href: enlaceDePaginaBoton(o.pagina, aspecto) }, e);
  }
  if (vaPorIr(o)) {
    const destino = destinoDeBoton(o);
    if (destino) return el('a', clase, hijos, { href: aspecto ? enlaceDeIr(destino, aspecto) || destino : destino }, e);
  }
  if (web && o.accion === 'copiar' && o.copia) return el('button', clase, hijos, { type: 'button', 'data-copiar': o.copia }, e);
  /* En el PDF el boton de copiar es un ENLACE que lleva el texto (lector/copiaEnPdf.js) y, al armar el libro, su aspecto
     (lector/botonEnPdf.js): el lector de Recursos y del enlace privado lo reconoce y copia; un visor de PDF cualquiera abre la
     pagina /copiar/, que muestra el texto y lo copia. */
  if (!web && o.accion === 'copiar' && o.copia) { const href = aspecto ? enlaceDeCopiaConAspecto(o.copia, aspecto) : enlaceDeCopia(o.copia); if (href) return el('a', clase, hijos, { href }, e); }
  return el('div', clase, hijos, {}, e);
}

const clase = (a) => `boton${a.alinear ? ` boton--${a.alinear}` : ''}`;
/* Un boton suelto va dentro de un marco sin alto, que ocupa su lugar en el texto pero ningun renglon. El boton se
   pone con `left`/`top` en mm desde ese punto, y se gira sobre su centro: lo mismo en la mesa y en el PDF. */
export const claseSuelto = 'boton-suelto';
const armarBoton = (n, web) => {
  const a = n.attrs;
  if (!a.suelto) return piezaDeBoton(a, clase(a), {}, web);
  return el('div', claseSuelto, [piezaDeBoton(a, 'boton boton--suelta', estiloSuelto(a.suelto), web)]);
};
export const pdf = (n) => armarBoton(n, false);
export const web = (n) => armarBoton(n, true);
