/* EL ENCABEZADO Y EL NUMERO DE UNA PAGINA LIBRE (de diseño o de PDF), sin pantalla.
   Una pagina libre se imprime sin margen, asi que las cajas del margen (@top-*, @bottom-*) no se dibujan en ella: aqui
   se dibujan encima de la hoja, en el mismo lugar, con la misma letra, el mismo tamaño y el mismo texto que en una
   hoja de texto (CabezaLibro y ConfigPagina.ladoDelNumero). La mesa y la hoja de impresion arman el MISMO arbol
   (`arbolDeMarcas`) con el MISMO estilo (`CSS_MARCAS`, dentro de hoja.cssLibro): lo que se ve es lo que sale.

   Nunca en la contraportada; en la portada, solo el numero que la cuenta le da (ninguno a la portada y su respaldo). El libro las enciende o apaga todas (`ConfigPagina.enLibres`) y cada
   pagina puede quitarse el encabezado (`sinCabeza`) o el numero (`sinNumero`).

   Sobre una imagen el texto va en una etiqueta del papel del capitulo, con la tinta que se lee sobre ese papel (la misma
   de sus hojas de texto): se lee sobre cualquier imagen y sale en el PDF como forma, sin sombras ni transparencias. */
import { colorDeLetra, ConfigPagina, fuenteDeCabeza, fuenteDeNumero, ladoDelNumero, tamanoDeNumero } from './ConfigPagina.js';
import { esContraportada, hayPortada, hijosDe, tipoDe } from './IndiceLibro.js';
import { lugaresDeCabeza, paginaDeNumero, repartirCabeza } from './CabezaLibro.js';
import { PAPEL_BASE, tonosDe } from './colores.js';
import { tintaDeMarcas } from './TintaMarcas.js';
import { colorValido } from './marcas.js';
import { familiaCss } from './fuentes.js';
import { el, txt } from './tipos/ayuda.js';

/* Ningun libro llega a tanto: un numero mas grande no es una pagina */
export const NUMERO_MAX = 100000;
const dos = (v) => Math.round(v * 100) / 100;
export const numeroDeHoja = (n) => (Number.isInteger(n) && n >= 1 && n <= NUMERO_MAX ? n : 0);

/* Lo que lleva una pagina libre, o null si no lleva nada.
   `config`: ConfigPagina; `attrs`: los de la pagina (tipos/paginaLibre.datos); `numero`: su pagina en el libro, la que
   cuenta la mesa (0 o algo raro = no se sabe: nada, mejor que un numero inventado); `ctx` y `sub`: su encabezado
   (CabezaLibro.contextosDeCabeza; null = el libro no lleva encabezado); `datos`: { titulo, autor } del libro;
   `papelCapitulo`: el papel de su capitulo; `tintaCapitulo`: el color de numero y cabeza que se eligio para su capitulo; `tapa`: es la portada o la contraportada.
   Devuelve { tinta, fondo (la etiqueta, '' = sin etiqueta), lista: [{ tipo, texto, alinear, negrita, x, y, ancho, pt }] }
   con x e y en px desde la esquina de arriba a la izquierda de la hoja. */
export function marcasDeLibre({ config, attrs = {}, numero, folio, ctx = null, sub = '', datos = {}, papelCapitulo = '', tintaCapitulo = '', tapa = false }) {
  /* `numero`: su lugar en el libro (de el sale si es hoja izquierda o derecha); `folio`: el numero que se ve (Numeracion.js;
     0 = esta hoja no lleva numero, pero si su encabezado). Sin `folio`, el mismo `numero`. */
  const n = numeroDeHoja(numero), f = folio === undefined ? n : numeroDeHoja(folio);
  if (tapa || !n || !config.enLibres) return null;
  const p = config.enPixeles(), lista = [];
  if (ctx && config.cabeza.ver && attrs.sinCabeza !== true) {
    const distancia = dos((config.cabeza.distanciaMm / 25.4) * 96);
    for (const l of repartirCabeza(lugaresDeCabeza(ctx, sub, config.cabeza, datos, paginaDeNumero(n)), p.ancho)) {
      if (l.numero && !f) continue;
      lista.push({ tipo: 'cabeza', texto: l.numero ? String(f) : l.texto, alinear: l.lugar, negrita: l.negrita, x: dos(p.ml + l.x), y: distancia, ancho: l.ancho, pt: config.cabeza.tamanoPt });
    }
  }
  if (config.numeros.ver && attrs.sinNumero !== true && f) {
    lista.push({ tipo: 'numero', texto: String(f), alinear: ladoDelNumero(config.numeros.lugar, n), negrita: false, x: p.ml, y: dos(p.H - p.mb / 2), ancho: p.ancho, pt: tamanoDeNumero(config) });
  }
  if (!lista.length) return null;
  const papelCap = colorValido(papelCapitulo) || colorValido(config.papel) || PAPEL_BASE;
  /* Sobre una imagen, la etiqueta es del papel del capitulo; sin imagen, el papel de la hoja ya esta detras */
  const papel = attrs.fondo ? papelCap : colorValido(attrs.papel) || papelCap;
  /* El color: el de la pagina, el de su seccion o el automatico que se lee sobre su papel (TintaMarcas.js). Con uno elegido en la pagina, sobre una imagen no lleva etiqueta: el autor ya escogio como se ve. */
  const elegidoAqui = !!colorValido(attrs.tinta);
  const tinta = tintaDeMarcas({ papel, base: config.papel, pagina: attrs.tinta, seccion: tintaCapitulo, letra: colorDeLetra(config, config.cuerpo.fuente) });
  return { tinta, fondo: attrs.fondo && !elegidoAqui ? tonosDe(papel).papel : '', lista };
}

/* El arbol neutro (el de tipos/ayuda.js). Las clases dicen «arriba» y «pie» (no «cabeza»: esa palabra en el estilo es
   la del encabezado del margen, y un libro sin el no la lleva): solo etiquetas y estilos que la puerta de la hoja deja pasar (armar.js) */
export function arbolDeMarcas(m, config) {
  /* Cada cosa con su letra: el numero la suya, el encabezado la suya (sin elegir, la del libro) */
  const letraDe = { numero: familiaCss(fuenteDeNumero(config)), cabeza: familiaCss(fuenteDeCabeza(config)) };
  return el('div', 'marcas-libre', m.lista.map((s) => el('div', `marca-libre marca-libre--${s.tipo === 'numero' ? 'pie' : 'arriba'} marca-libre--${s.alinear}${s.negrita ? ' marca-libre--negrita' : ''}`, [
    el('span', `marca-libre__texto${m.fondo ? ' marca-libre__texto--fondo' : ''}`, [txt(s.texto)], {}, m.fondo ? { 'background-color': m.fondo } : {})
  ], {}, { left: `${s.x}px`, top: `${s.y}px`, width: `${s.ancho}px`, color: m.tinta, 'font-size': `${s.pt}pt`, 'font-family': letraDe[s.tipo === 'numero' ? 'numero' : 'cabeza'] })), { 'aria-hidden': 'true' });
}

/* LO QUE AVISA EL PASO DE SACAR EL PDF. `pagina`: la del libro (datos o ConfigPagina); `capitulos`: los de
   hoja.capitulosParaIndice; `libres`: lo que manda la mesa (Mesa.numerosDeLibres). Devuelve { lleva: cuantas paginas de PDF o
   de diseño (fuera de las tapas) llevaran encabezado o numero, faltan: cuantas se quedan sin ellos porque la mesa no las pudo
   contar }. Las que el autor apago del todo no cuentan en `lleva`. */
export function avisoDeLibres(pagina, capitulos, libres) {
  const config = pagina instanceof ConfigPagina ? pagina : new ConfigPagina(pagina);
  if (!config.enLibres || (!config.cabeza.ver && !config.numeros.ver)) return { lleva: 0, faltan: 0 };
  const portada = hayPortada(capitulos, config.portada);
  let lleva = 0, faltan = 0;
  capitulos.forEach((c, k) => {
    if (esContraportada(c) && !(portada && k === 0)) return;
    const hojas = hijosDe(c.doc).filter((n) => tipoDe(n) === 'paginaLibre'), suyas = Array.isArray(libres) && Array.isArray(libres[k]) ? libres[k] : [];
    /* La portada: sin encabezado nunca; numero solo en las hojas de despues de su respaldo (si la mesa las conto) */
    if (portada && k === 0) {
      if (!config.numeros.ver) return;
      const conNumero = (n) => (n.attrs || {}).sinNumero !== true;
      if (suyas.length === hojas.length) lleva += hojas.filter((n, i) => numeroDeHoja(suyas[i]) > 2 && conNumero(n)).length;
      /* Sin ubicar: las dos primeras son la portada y su respaldo (o van antes que ellos); las demas pudieron llevarlo */
      else faltan += hojas.filter((n, i) => i >= 2 && conNumero(n)).length;
      return;
    }
    const con = hojas.filter((n) => { const a = n.attrs || {}; return !(a.sinCabeza === true && a.sinNumero === true); }).length;
    if (suyas.length === hojas.length && suyas.every((n) => numeroDeHoja(n))) lleva += con; else faltan += con;
  });
  return { lleva, faltan };
}

/* El estilo de las marcas, igual en la mesa y en el PDF (va en hoja.cssLibro). El renglon del encabezado mide 1,2 veces su
   letra y empieza a su distancia del borde (como @top-*); el numero va centrado a media altura del margen de abajo (como
   @bottom-* y CapituloVivo.piePagina). Lo que no cabe en su lugar se corta, como en el margen. La etiqueta no mueve el
   renglon: crece hacia los lados y hacia arriba y abajo. */
export const CSS_MARCAS = `.marcas-libre { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
.marca-libre { position: absolute; box-sizing: border-box; white-space: nowrap; font-style: normal; font-weight: 400; letter-spacing: normal; text-indent: 0; text-transform: none; }
.marca-libre--arriba { line-height: 1.2; }
.marca-libre--pie { line-height: 1; transform: translateY(-50%); }
.marca-libre--izq { text-align: left; } .marca-libre--centro { text-align: center; } .marca-libre--der { text-align: right; }
.marca-libre--negrita { font-weight: 700; }
.marca-libre__texto { display: inline-block; box-sizing: border-box; max-width: 100%; overflow: hidden; vertical-align: top; }
.marca-libre__texto--fondo { padding: .12em .45em; margin: -.12em -.45em; max-width: calc(100% + .9em); border-radius: .25em; }`;
