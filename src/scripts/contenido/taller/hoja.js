/* DEL LIBRO A LA HOJA: lo que se imprime. La pantalla y el PDF usan EL MISMO estilo del libro (`cssLibro`)
   y el mismo motor del navegador: por eso cada pagina empieza en la misma palabra en los dos lados
   (prueba de la Etapa 1: 65 paginas iguales). La caja del texto mide pixeles enteros; el margen de
   impresion absorbe la fraccion, asi la hoja sale exacta en milimetros.

   `aHoja` es PURA, para probarla en Node: devuelve el estilo y un arbol neutro, y la pagina /taller-hoja/
   lo convierte en elementos uno por uno. Todo numero que entra al estilo ya paso por ConfigPagina, y
   toda fuente por fuentes.js, asi que aqui no llega nada escrito por nadie. */
import { CABEZA_INTERLINEA, colorDeLetra, ConfigPagina, fuenteDeCabeza, fuenteDeNumero, ladoDelNumero, tamanoDeNumero } from './ConfigPagina.js';
import { cadenaCss, contextosDeCabeza, lugaresDeCabeza, repartirCabeza } from './CabezaLibro.js';
import { familiaCss } from './fuentes.js';
import { aNodos, propiosDe } from './TextoLibro.js';
import { colorValido } from './marcas.js';
import { PAPEL_BASE, TINTA_SOBRE_PDF, coloresDeVoces, tonosDe, variablesDe } from './colores.js';
import { cssColor, llaveDeEstilo, sufijoDeEstilo, tintaDeMarcas } from './TintaMarcas.js';
import { CSS_FRANJA_LIBRE, franjaDeLibre, franjaEfectiva, limpiarFranja, reglasDeFranja } from './Franja.js';
import { objeto } from '../comun.js';
import { el } from './tipos/ayuda.js';
import { FUENTE_HEBREO } from './tipos/pasaje.js';
import { FORMAS } from './iconosBoton.js';
import { conMinis, entradasDe, esContraportada, hayPortada, hojasDeIndice, lugarDelIndice, opcionesDeIndice } from './IndiceLibro.js';
import { arbolDeMarcas, CSS_MARCAS, marcasDeLibre, numeroDeHoja } from './MarcasLibre.js';
import { cuentaDeImpresion, folioDeImpresion } from './Numeracion.js';
import { cssRenglones } from './Renglones.js';
import { cssResalteDeLibro } from './notasLibro.js';
import { CSS_TABLA } from './tipos/tabla.js';
import { contextoDeCreditos, CSS_CREDITOS, CSS_CREDITOS_CURSIVA, hayCreditos, letrasDeCreditos, usoBiblico } from './Creditos.js';

const tieneClase = (n, c) => !!n && ((n.clase || '').split(' ').includes(c) || (n.hijos || []).some((h) => tieneClase(h, c)));

/* Lo unico que el arbol puede pedir. La pagina de la vista vuelve a mirar estas listas. */
export const ETIQUETAS_HOJA = new Set(['section', 'nav', 'div', 'figure', 'figcaption', 'img', 'p', 'h1', 'h2', 'h3',
  'ul', 'ol', 'li', 'blockquote', 'hr', 'br', 'a', 'span', 'strong', 'em', 'u', 's', 'sup', 'sub',
  /* Las tablas (tipos/tabla.js) */
  'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tr', 'th', 'td']);
/* Los iconos de los botones: un SVG de formas simples, nada mas. armar.js revisa cada valor. */
export const ETIQUETAS_SVG = new Set(['svg', ...FORMAS]);
export const ATRIBUTOS_SVG = new Set(['viewBox', 'aria-hidden', 'focusable', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2',
  'points', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'transform']);
ETIQUETAS_SVG.forEach((t) => ETIQUETAS_HOJA.add(t));
export const ATRIBUTOS_HOJA = new Set(['src', 'alt', 'role', 'aria-label', 'href', 'id', 'start', 'data-tex', 'dir', 'lang', 'colspan', 'rowspan', 'scope', ...ATRIBUTOS_SVG]);
export const ESTILOS_HOJA = new Set(['color', 'background-color', 'font-size', 'font-family', 'text-align', 'width', 'height', 'left', 'top', 'transform', 'grid-template-columns',
  /* El aspecto de un boton (aspectoBoton.js): armar.js revisa cada valor, uno por uno */
  'border-width', 'border-style', 'border-color', 'border-radius', 'box-shadow', 'opacity', 'font-weight',
  /* El espacio propio de un parrafo, un titulo o un cuadro de texto (Renglones.js): armar.js revisa cada valor */
  'line-height', 'margin-top', 'margin-bottom',
  /* Las celdas y las lineas de una tabla (tipos/tabla.js): armar.js revisa cada valor */
  'vertical-align', '--tb-t', '--tb-r', '--tb-b', '--tb-l', '--tb-d', '--tb-p']);

/* Las formas en que el navegador escribe una letra. Con su nombre entero: «Noto Serif» no es «Noto Serif Hebrew». */
const conLetra = (f) => [`font-family: ${f};`, `font-family: ${f},`, `"${f}"`].map((v) => `.libro [style*='${v}']`).concat(`.libro [style$='font-family: ${f}']`).join(', ');

/* LA CAPITAL. Todo en CSS del libro: la mesa y el PDF la miden igual y cortan la pagina en la misma palabra.
   - El espacio a su lado crece con ella (en 'auto'): 1,2 mm fijos la dejaban pegada al texto cuando era grande.
   - Nada sale de la caja del texto: la sencilla sube dentro de un aire que el parrafo reserva
     arriba, y una letra elegida aparte (suele traer adornos) recibe un poco de aire sobre la hundida.
   - La sencilla se mide en renglones y no en em: asi sale del mismo alto con cualquier letra (Estonia es chica).
   - `box-sizing` va escrito: el portal mide con border-box y la hoja de impresion no; con alto minimo y aire
     arriba, un parrafo corto mediria distinto en la mesa y en el PDF. */
export const SENCILLA_RENGLONES = 1.7;
/* `cap` es el de ConfigPagina (ya limpio). Aun asi, lo que va al CSS es un numero o no va. */
export function estiloCapital(cap, cuerpoPt) {
  const espacio = (factor) => (Number.isFinite(cap.separaMm) ? `${cap.separaMm}mm` : `${Math.round(cuerpoPt * factor * 100) / 100}pt`);
  /* Una letra elegida para la capital ya trae su forma: engrosarla a la fuerza la deforma */
  const letra = `font-weight: ${cap.fuente ? 400 : 700};${cap.fuente ? ` font-family: ${familiaCss(cap.fuente)};` : ''}`;
  const n = cap.lineas;
  if (cap.estilo === 'sencilla') {
    return { capital: `initial-letter: ${SENCILLA_RENGLONES} 1; ${letra} margin-right: ${espacio(0.08)};`, conCapital: `padding-top: ${Math.round((SENCILLA_RENGLONES - 1) * 100) / 100}lh;` };
  }
  return {
    capital: `initial-letter: ${n}; ${letra} margin: 0 ${espacio(0.5 + 0.15 * (n - 2))} .6mm 0;`,
    conCapital: `min-height: ${n}lh; orphans: ${n};${cap.fuente ? ' padding-top: .4lh;' : ''}`
  };
}

/* El libro por dentro: igual en el editor (raiz .libro) y en la hoja */
export function cssLibro(config) {
  const c = new ConfigPagina(config), b = c.cuerpo, t = c.titulos, cap = c.capital, ci = c.cita;
  const letra = colorDeLetra(c, b.fuente) || 'var(--hoja-tinta)';
  const { capital, conCapital } = estiloCapital(cap, b.tamanoPt);
  const cita = `margin: 1em ${ci.sangriaMm}mm; font-style: ${ci.cursiva ? 'italic' : 'normal'};${ci.tamanoPct !== 100 ? ` font-size: ${ci.tamanoPct / 100}em;` : ''}${ci.fuente ? ` font-family: ${familiaCss(ci.fuente)};` : ''}`;
  /* El hilo del pasaje: la tinta a medias con el papel. Asi sirve en papel claro y en papel oscuro. */
  const hilo = 'color-mix(in srgb, var(--hoja-tinta) 45%, var(--hoja-papel))';
  /* Cada letra con su color. Lo que se pinto a mano va en el trozo mismo, y eso siempre manda. */
  const porLetra = Object.entries(c.letras).filter(([f]) => f !== b.fuente).map(([f, x]) => `${conLetra(f)} { color: ${x}; }`).join('\n');
  const porTitulo = [1, 2, 3].filter((n) => t[`t${n}`]).map((n) => `.libro h${n} { color: ${t[`t${n}`]}; }`).join('\n');
  /* Los espacios se tratan igual que en el editor: si no, una palabra cambia de linea y la pagina se corre */
  /* El estilo de siempre va primero y no cambia; las plantillas solo tocan su propia clase */
  return `${cssBaseDe(letra, b, capital, conCapital, cita, hilo)}
${cssPlantillas(c)}
${CSS_SUBETAPA}
${CSS_MARCAS}
${cssImagenAlta(c.enPixeles())}
${CSS_TABLA}
${porLetra}
${porTitulo}${cssRenglones(c.renglones)}${cssResalteDeLibro(c.notas)}`;
}

/* UNA IMAGEN NO PASA DE LA CAJA DEL TEXTO. Una imagen entera no se parte: si es mas alta que la hoja se sale de su columna y
   su sobrante tapa el texto de las hojas que siguen (en el PDF, ademas, se corta). Se limita a lo que cabe, menos el aire de
   arriba y abajo y la leyenda (4 em), y se ve entera dentro de su caja. Igual en la mesa y en el PDF. */
export const cssImagenAlta = (p) => `.libro .imagen img { max-height: calc(${p.alto}px - 4em); object-fit: contain; }`;

/* LA SUBETAPA: una franja pequeña. Empieza una hoja nueva (la mesa corta la columna, el PDF la pagina; cada uno lo
   dice en su sitio), asi que no lleva margen de arriba: en los dos lados nace en lo alto de la caja del texto. */
const CSS_SUBETAPA = `.libro .subetapa { box-sizing: border-box; margin: 0 0 .9em; padding: .3em .9em; min-height: 1.9em; border-radius: .3em; font-size: .78em; font-weight: 700; line-height: 1.3; letter-spacing: .14em; text-transform: uppercase; text-align: center; background: color-mix(in srgb, var(--hoja-tinta) 9%, var(--hoja-papel)); break-after: avoid; }`;

/* EL TEXTO CORRIDO DEL PDF SE PARTE EN HOJAS IGUAL QUE EN LA MESA. La mesa corta el texto con columnas del navegador
   (.flujo: cada hoja es una columna del alto de la caja del texto). El motor de impresion corta con otra regla de
   ajuste (fracciones de pixel, huerfanas y viudas): en un libro largo una linea caia en otra hoja y todo lo que seguia
   se corria. Por eso el texto del PDF va en la MISMA columna, con las mismas medidas: cada fila de columnas es
   exactamente una hoja impresa (sin hueco entre filas). Las hojas libres y las paginas del PDF quedan fuera: ocupan
   la hoja entera y ya la cortan solas. */
export const CSS_FLUJO = (p) => `.flujo-pdf { width: ${p.ancho}px; column-width: ${p.ancho}px; column-height: ${p.alto}px; column-wrap: wrap; column-gap: 0; row-gap: 0; column-fill: auto; }`;

/* Parte lo que lleva un capitulo en trozos de texto corrido (cada uno en su columna) y hojas libres sueltas */
export function flujos(hijos) {
  const salida = [];
  let tramo = [];
  const cerrar = () => { if (tramo.length) { salida.push(el('div', 'flujo-pdf', tramo)); tramo = []; } };
  for (const n of hijos) {
    if ((n.clase || '').split(' ').includes('pag-libre')) { cerrar(); salida.push(n); } else tramo.push(n);
  }
  cerrar();
  return salida;
}

/* LAS PLANTILLAS DEL CONTENIDO. Solo estilo, igual en la mesa y en el PDF, y nunca una imagen de fondo (la hoja de
   impresion no acepta `url(`). Las cajas de las imagenes tienen medida fija: la hoja no cambia cuando llegan.
   - La linea del tiempo: cada fila dibuja su trozo de linea (asi no queda hueco entre filas, y en un contenido de dos
     hojas cada hoja empieza y termina en un circulo). El circulo va a media altura del primer renglon.
   - Dos columnas: la hoja tiene el alto exacto de la caja del texto (menos 2 px, para que el PDF no saque una hoja
     de mas por una fraccion), y las filas llenan la primera columna antes de pasar a la segunda. */
function cssPlantillas(c) {
  const p = c.enPixeles(), img = c.indice.imagen;
  const altoImagen = Math.round((p.alto * img.altoPct) / 100);
  const raya = 'color-mix(in srgb, var(--hoja-tinta) 26%, var(--hoja-papel))', suave = 'color-mix(in srgb, var(--hoja-tinta) 7%, var(--hoja-papel))';
  const centro = 'calc(.45em + .5lh)';
  return `.libro .indice__orden { flex: none; min-width: 1.7em; font-variant-numeric: tabular-nums; }
.libro .indice__mini { flex: none; display: block; width: 2.4em; aspect-ratio: ${p.W} / ${p.H}; object-fit: cover; border-radius: .15em; background: ${suave}; }
.libro .indice__imagen { margin: 0 0 1.1em; height: ${altoImagen}px; overflow: hidden; }
.libro .indice__foto { display: block; width: 100%; height: 100%; object-fit: ${img.ajuste === 'contener' ? 'contain' : 'cover'}; }
.libro .indice--minimalista .indice__titulo { font-weight: 400; letter-spacing: .04em; margin-bottom: 1.3em; }
.libro .indice--minimalista .indice__fila { margin: 0 0 .7em; }
.libro .indice--minimalista .indice__puntos, .libro .indice--tarjetas .indice__puntos { visibility: hidden; border: 0; }
.libro .indice--minimalista .indice__rotulo { display: block; font-size: .7em; letter-spacing: .14em; text-transform: uppercase; opacity: .65; }
.libro .indice--minimalista .indice__rotulo::after, .libro .indice--tarjetas .indice__rotulo::after { content: none; }
.libro .indice--tarjetas .indice__fila--1 { align-items: center; padding: .6em .8em; margin: 0 0 .45em; border-radius: .45em; background: ${suave}; }
.libro .indice--tarjetas .indice__fila--2 + .indice__fila--1 { margin-top: .45em; }
.libro .indice--tarjetas .indice__fila--2 { padding-left: 2em; margin: 0 0 .35em; }
.libro .indice--tarjetas .indice__rotulo { display: block; font-size: .72em; letter-spacing: .08em; opacity: .7; }
.libro .indice--columnas { columns: 2; column-gap: 7mm; column-fill: auto; height: ${Math.max(0, p.alto - 2)}px; }
.libro .indice--columnas .indice__titulo, .libro .indice--columnas .indice__imagen { column-span: all; }
.libro .indice--tabla .indice__fila { margin: 0; padding: .42em 0; border-bottom: .5pt solid ${raya}; }
.libro .indice--tabla .indice__fila--2 + .indice__fila--1 { margin-top: 0; }
.libro .indice--tabla .indice__fila--2 { padding-left: 2.1em; }
.libro .indice--tabla .indice__orden { font-weight: 700; }
.libro .indice--linea .indice__fila { position: relative; margin: 0; padding: .45em 0 .45em 2.2em; }
.libro .indice--linea.indice--orden .indice__fila { padding-left: 2.7em; }
.libro .indice--linea .indice__fila--2 + .indice__fila--1 { margin-top: 0; }
.libro .indice--linea .indice__fila--2 { font-size: 1em; padding-left: 3em; }
.libro .indice--linea.indice--orden .indice__fila--2 { padding-left: 3.4em; }
.libro .indice--linea .indice__fila--2 > * { font-size: .92em; }
.libro .indice--linea .indice__fila::before { content: ""; position: absolute; left: .85em; top: 0; bottom: 0; border-left: 1.2pt solid var(--hoja-tinta); transform: translateX(-50%); }
.libro .indice--linea .indice__fila:first-of-type::before { top: ${centro}; }
.libro .indice--linea .indice__fila:last-of-type::before { bottom: auto; height: ${centro}; }
.libro .indice--linea .indice__fila:only-of-type::before { content: none; }
.libro .indice--linea .indice__fila::after { content: ""; position: absolute; left: .85em; top: ${centro}; width: .8em; height: .8em; box-sizing: border-box; transform: translate(-50%, -50%); border-radius: 50%; background: var(--hoja-papel); border: 1.2pt solid var(--hoja-tinta); }
.libro .indice--linea .indice__fila--2::after { width: .42em; height: .42em; background: var(--hoja-tinta); border: 0; }
.libro .indice--linea .indice__orden { position: absolute; left: .85em; top: ${centro}; transform: translate(-50%, -50%); z-index: 1; min-width: 1.7em; height: 1.7em; padding: 0 .3em; box-sizing: border-box; border-radius: .85em; display: flex; align-items: center; justify-content: center; background: var(--hoja-tinta); color: var(--hoja-papel); }
.libro .indice--linea .indice__orden:empty { display: none; }
.libro .indice--linea .indice__fila--1:has(.indice__orden:not(:empty))::after { content: none; }`;
}

const cssBaseDe = (letra, b, capital, conCapital, cita, hilo) => `.libro, .libro .capitulo, .libro .pag-libre, .libro .hoja { color: ${letra}; }
.libro { font: ${b.tamanoPt}pt/${b.interlinea} ${familiaCss(b.fuente)}; font-variant-ligatures: none; font-feature-settings: "liga" 0; }
.libro p, .libro h1, .libro h2, .libro h3 { white-space: break-spaces; overflow-wrap: break-word; -webkit-line-break: after-white-space; }
.libro p { margin: 0 0 .7em; orphans: 2; widows: 2; }
.libro h1 { font-size: 1.9em; line-height: 1.2; margin: 0 0 .9em; break-after: avoid; }
.libro h2 { font-size: 1.45em; line-height: 1.25; margin: 1em 0 .5em; break-after: avoid; }
.libro h3 { font-size: 1.2em; line-height: 1.3; margin: 1em 0 .4em; break-after: avoid; }
.libro .capital::first-letter { ${capital} }
.libro .capital { box-sizing: content-box; ${conCapital} }
.libro .imagen { margin: 1em 0; break-inside: avoid; }
.libro .imagen img { display: block; max-width: 100%; height: auto; }
.libro .imagen--izq { float: left; margin: .3em 1em .5em 0; }
.libro .imagen--der { float: right; margin: .3em 0 .5em 1em; }
.libro .imagen--centro { margin: .3em auto .5em; }
.libro .imagen--linea img { margin: 0 auto; }
.libro .imagen figcaption { font-size: .85em; margin-top: .4em; }
.libro .columnas { display: grid; gap: 6mm; margin: 1em 0; break-inside: avoid; }
.libro .columna > :first-child { margin-top: 0; }
.libro blockquote { ${cita} }
.libro .pasaje { margin: 1.7em 0; padding: .95em 0 .85em; border-top: .75pt solid ${hilo}; border-bottom: .75pt solid ${hilo}; text-align: center; break-inside: avoid; }
.libro .pasaje blockquote { margin: 0; font: 2em/1.3 ${familiaCss('Estonia')}; font-style: normal; white-space: pre-line; overflow-wrap: break-word; font-variant-ligatures: normal; font-feature-settings: normal; }
.libro .pasaje figcaption { margin-top: .8em; font: .74em/1.3 ${familiaCss('Young Serif')}; font-style: normal; letter-spacing: .07em; color: color-mix(in srgb, var(--hoja-tinta) 68%, var(--hoja-papel)); }
/* La referencia de un pasaje es el enlace de su nota (tipos/pasaje.js): se ve igual que antes, sin color de enlace ni subrayado */
.libro .pasaje figcaption a { color: inherit; text-decoration: none; }
.libro .pasaje--hebreo blockquote { font: 1.25em/1.55 ${familiaCss(FUENTE_HEBREO)}; }
/* Lo que dice Jesus (tipos/pasaje.js): el rojo que se lee sobre el papel de esa hoja (colores.js, tonosDe) */
.libro .pasaje__jesus { color: var(--hoja-rojo, #a82a1e); }
/* Y las que el autor marca a mano en su texto (nodos/voces.js): el mismo rojo */
.libro .jesus { color: var(--hoja-rojo, #a82a1e); }
/* Dios y el Espiritu Santo, tambien a mano: cada uno con su color */
.libro .dios { color: var(--hoja-dios, #9a4b00); }
.libro .espiritu { color: var(--hoja-espiritu, #1d5fa8); }
.libro hr { border: 0; border-top: 1px solid #888; margin: 1.4em 0; }
.libro ul, .libro ol { margin: 0 0 .7em; padding-left: 1.4em; }
.libro a { color: var(--hoja-enlace); }
.libro .indice__titulo { margin: 0 0 .8em; }
.libro .indice__fila { display: flex; align-items: baseline; gap: .4em; color: inherit; text-decoration: none; margin: 0 0 .3em; break-inside: avoid; }
.libro .indice__fila--2 { padding-left: 1.3em; font-size: .92em; }
.libro .indice__fila--2 + .indice__fila--1 { margin-top: .7em; }
.libro .indice--cap-negrita .indice__fila--1, .libro .indice--sub-negrita .indice__fila--2 { font-weight: 700; }
.libro .indice__texto { min-width: 0; }
.libro .indice__rotulo:not(:last-child)::after { content: " · "; }
.libro .indice__puntos { flex: 1 1 auto; min-width: 1.5em; border-bottom: .12em dotted currentColor; opacity: .45; }
.libro .indice__num { flex: none; margin-left: auto; font-variant-numeric: tabular-nums; }
.libro .boton { box-sizing: border-box; display: block; width: fit-content; max-width: 100%; margin: .8em 0; padding: .5em 1.2em; border-radius: .45em; background: var(--hoja-tinta); color: var(--hoja-papel); font-size: .95em; line-height: 1.3; text-align: center; text-decoration: none; overflow-wrap: anywhere; break-inside: avoid; }
.libro .boton--centro { margin-left: auto; margin-right: auto; }
.libro .boton--derecha { margin-left: auto; }
.libro .obj--boton { display: flex; align-items: center; justify-content: center; max-width: none; margin: 0; padding: .2em .6em; }
.libro .boton--icono { display: flex; align-items: center; justify-content: center; gap: .45em; }
.libro .boton__icono { width: 1.15em; height: 1.15em; flex: none; overflow: hidden; }
.libro .boton--solo { padding-left: .75em; padding-right: .75em; }
.libro .boton--solo:not(.obj) { position: relative; }
.libro .boton--solo .boton__texto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.libro .boton--hueco { background-color: transparent; color: var(--hoja-tinta); }
.libro .boton--duo { font-weight: 700; }
.libro .boton-suelto { position: relative; height: 0; margin: 0; padding: 0; break-inside: avoid; }
.libro .boton-suelto > .boton--suelta { position: absolute; left: 0; top: 0; margin: 0; width: max-content; max-width: 100%; }
.libro .nota { color: inherit; text-decoration: underline dotted 1px; text-underline-offset: .2em; text-decoration-skip-ink: none; }
.libro .obj--figura > svg { display: block; width: 100%; height: 100%; overflow: visible; }`;

/* Para imprenta: el papel crece 9 pt (3,2 mm) por lado, y la caja del texto se queda donde estaba */
const SANGRE_PT = 9, SANGRE_PX = 12;

const fijas = (v, voces) => Object.entries(variablesDe(v, voces)).map(([k, x]) => `${k}: ${x};`).join(' ');
const nombre = (color) => color.slice(1);

/* DONDE EMPIEZA LA CUENTA (Numeracion.js). Sin `cuenta` (la de siempre) nada cambia: counter(page) es el lugar de la hoja. Con
   ella, el contador de paginas arranca para que la hoja `uno` diga 1, y lo que queda antes de ella o despues de `ultimo` (las
   tapas, sus respaldos) no se escribe: el estilo «folio-libro» solo pinta del 1 al ultimo, y lo demas, un espacio. */
const contadorCss = (cuenta) => (cuenta ? 'counter(page, folio-libro)' : 'counter(page)');
function cssCuenta(cuenta) {
  if (!cuenta) return '';
  /* `desde`: la portada y su respaldo cuentan pero no se escriben (la pagina 1 esta en ellas o antes) */
  const hasta = cuenta.ultimo - cuenta.uno + 1, primero = cuenta.desde ? cuenta.desde - cuenta.uno + 1 : 1;
  const estilo = hasta >= primero ? `system: extends decimal; range: ${primero} ${hasta}; fallback: folio-nada;` : 'system: cyclic; symbols: " ";';
  return `${cuenta.uno !== 1 ? `html { counter-reset: page ${1 - cuenta.uno}; }
` : ''}@counter-style folio-nada { system: cyclic; symbols: " "; }
@counter-style folio-libro { ${estilo} }
`;
}

function cssImpresion(config, usados, cuenta = null) {
  const c = new ConfigPagina(config), p = c.enPixeles(), b = c.cuerpo, tono = tonosDe(c.papel), cab = c.cabeza;
  const s = c.imprenta ? SANGRE_PX : 0, sPt = c.imprenta ? SANGRE_PT : 0;
  /* El color del numero y de la cabeza (TintaMarcas.js): el de la seccion, la letra del libro o el automatico que se lee sobre cada papel */
  const letraLibro = colorDeLetra(c, b.fuente), tintaDe = (papel, seccion = '') => tintaDeMarcas({ papel, base: c.papel, seccion, letra: letraLibro });
  const tintaNumero = tintaDe('');
  const numero = (lugar) => (c.numeros.ver ? `@bottom-${lugar} { content: ${contadorCss(cuenta)}; font: ${tamanoDeNumero(c)}pt ${familiaCss(fuenteDeNumero(c))}; color: ${tintaNumero}; }` : '');
  const color3 = (x) => ['left', 'center', 'right'].map((l) => `@bottom-${l} { color: ${x}; }`).join(' ');
  /* Lo que lleva el pie de una pagina con nombre: con la letra del libro y sin ajustes, nada (lo hereda del libro, como siempre) */
  const pieDe = (papel, seccion = '') => { const x = tintaDe(papel, seccion); return letraLibro && !seccion && x === letraLibro ? '' : color3(x); };
  /* Cada papel es una pagina con nombre: asi el color llega al borde, tambien por fuera del margen */
  const deCapitulos = [...usados.capitulos].map((x) => `@page cap-${nombre(x)} { background: ${x}; ${pieDe(x)} }
.capitulo.papel-${nombre(x)} { page: cap-${nombre(x)}; ${fijas(x, coloresDeVoces(c))} }`).join('\n');
  /* Un capitulo con color de numero elegido: su pagina con nombre lleva el papel (si tiene) y la tinta */
  const deEstilos = [...usados.estilos.values()].map(({ papel, tinta, franja, sufijo }) => `@page cap-${sufijo} { ${papel ? `background: ${cssColor(papel)}; ` : ''}${papel || tinta ? pieDe(papel, tinta) : ''} }
.capitulo.marcas-${sufijo} { page: cap-${sufijo}; }${franja ? `\n${reglasDeFranja(`cap-${sufijo}`, franja, c, c.imprenta)}` : ''}`).join('\n');
  /* El contenido con su papel o su letra: su pagina con nombre y sus colores (ConfigPagina.indice.papel e .indice.tinta) */
  const deIndice = usados.indice ? (() => {
    const papel = colorValido(usados.indice.papel), x = tintaDe(papel, usados.indice.tinta), vars = { ...variablesDe(papel || c.papel, coloresDeVoces(c)), '--hoja-tinta': x };
    return `\n@page indice { ${papel ? `background: ${cssColor(papel)}; ` : ''}${color3(x)} }
.libro > .indice { page: indice; ${Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(' ')} color: ${x}; }`;
  })() : '';
  const deLibres = [...usados.libres].map((x) => `@page libre-${nombre(x)} { margin: 0; background: ${x}; @bottom-center { content: none; } @bottom-left { content: none; } @bottom-right { content: none; } }
.pag-libre.papel-${nombre(x)} { page: libre-${nombre(x)}; background: ${x}; ${fijas(x, coloresDeVoces(c))} }`).join('\n');
  /* El lado sale de la misma tabla que usa la mesa: pagina 2 = izquierda, pagina 1 = derecha */
  const lado = { izq: 'left', centro: 'center', der: 'right' }, l = c.numeros.lugar;
  const reglas = l === 'pie-centro' ? `@page { ${numero('center')} }`
    : l === 'pie-izquierda' || l === 'pie-derecha' ? `@page { ${numero(lado[ladoDelNumero(l, 1)])} }`
      : `@page :left { ${numero(lado[ladoDelNumero(l, 2)])} } @page :right { ${numero(lado[ladoDelNumero(l, 1)])} }`;
  /* Las paginas de texto de la portada cuentan. Sin cuenta (un libro de antes), ninguna lleva numero. Con ella, el contador decide:
     la portada y su respaldo no se escriben, y las hojas de despues (una presentacion, una dedicatoria…) llevan el suyo.
     Con su papel, la pagina con nombre lo lleva (y la tinta del numero, la que se lee sobre el). */
  const sinNumero = '@bottom-center { content: none; } @bottom-left { content: none; } @bottom-right { content: none; }';
  const pieDePortada = (papel, seccion = '') => (!cuenta ? sinNumero : papel || seccion ? pieDe(papel, seccion) : '');
  const dePortada = usados.portada === undefined ? ''
    : usados.portada ? `\n@page portada-${nombre(usados.portada)} { background: ${usados.portada}; ${pieDePortada(usados.portada, usados.portadaTinta)} }
.capitulo.capitulo--portada.papel-${nombre(usados.portada)} { page: portada-${nombre(usados.portada)}; }`
      : `\n@page portada { ${pieDePortada('', usados.portadaTinta)} }
.capitulo.capitulo--portada { page: portada; }`;
  /* La contraportada, lo mismo: su pagina con nombre no lleva numero (y con su papel, el color llega al borde) */
  const deContra = usados.contra === undefined ? ''
    : usados.contra ? `\n@page contraportada-${nombre(usados.contra)} { background: ${usados.contra}; ${sinNumero} }
.capitulo.capitulo--contraportada.papel-${nombre(usados.contra)} { page: contraportada-${nombre(usados.contra)}; }`
      : `\n@page contraportada { ${sinNumero} }
.capitulo.capitulo--contraportada { page: contraportada; }`;
  /* EL ENCABEZADO. Chrome no cambia el texto de un margen a mitad de hoja: cada texto distinto es una pagina con nombre
     (cab-N), y lo que sigue a una subetapa va en su propia parte (la subetapa siempre abre hoja). La distancia es la
     del borde de arriba de la hoja (con la sangre de imprenta incluida); el renglon mide lo mismo que en la mesa. */
  const arribaPx = Math.round(((cab.distanciaMm / 25.4) * 96 + s) * 100) / 100;
  const deCabezas = [...usados.cabezas.values()].map(({ nombre: n, papel, tinta: seccion, franja, lados }) => {
    const tinta = tintaDe(papel, seccion);
    const fondo = papel ? `background: ${papel}; ${pieDe(papel, seccion)} ` : seccion ? `${color3(tinta)} ` : '';
    /* Un lugar por caja del margen de arriba (@top-left, @top-center, @top-right); el numero de pagina es counter(page) */
    const cajas = (lista) => repartirCabeza(lista, p.ancho).map((s) => `@top-${lado[s.lugar]} { content: ${s.numero ? contadorCss(cuenta) : cadenaCss(s.texto)}; font: ${cab.tamanoPt}pt/${CABEZA_INTERLINEA} ${familiaCss(fuenteDeCabeza(c))}; color: ${tinta}; text-align: ${lado[s.lugar]}; vertical-align: top; padding-top: ${arribaPx}px; width: ${s.ancho}px; white-space: nowrap; overflow: hidden;${s.negrita ? ' font-weight: 700;' : ''} }`).join(' ');
    /* Si las dos hojas dicen lo mismo, una sola regla; si no, una para la izquierda y otra para la derecha */
    const iguales = JSON.stringify(lados.izquierda) === JSON.stringify(lados.derecha);
    const reglas = iguales ? `@page ${n} { ${fondo}${cajas(lados.derecha)} }`
      : `@page ${n} { ${fondo}}\n@page ${n}:left { ${cajas(lados.izquierda)} }\n@page ${n}:right { ${cajas(lados.derecha)} }`;
    return `${reglas}${franja ? `\n${reglasDeFranja(n, franja, c, c.imprenta)}` : ''}\n.capitulo.${n}, .cabeza-parte.${n} { page: ${n}; }`;
  }).join('\n');
  /* Cada parte abre hoja, aunque dos seguidas lleven el mismo nombre de pagina (entonces el cambio de nombre no la parte) */
  const conCabezas = deCabezas ? `\n.capitulo.cabeza-envuelta { page: auto; }\n.cabeza-parte + .cabeza-parte { break-before: page; }\n${deCabezas}` : '';
  return `${cssCuenta(cuenta)}@page { size: ${p.anchoPt + sPt * 2}pt ${p.altoPt + sPt * 2}pt; margin: ${p.mt + s}px ${p.mrImpresion + s}px ${p.mbImpresion + s}px ${p.ml + s}px; background: ${tono.papel}; }
${reglas}
html, body { margin: 0; background: transparent; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.libro { width: ${p.ancho}px; ${fijas(tono.papel, coloresDeVoces(c))} }
.capitulo { break-before: page; }
.capitulo:first-child { break-before: auto; }
${CSS_FLUJO(p)}
.indice { break-before: page; break-after: page; }
.libro > .indice:first-child { break-before: auto; }
.pag-libre { break-before: page; position: relative; overflow: hidden; width: ${p.anchoPt + sPt * 2}pt; height: ${p.altoPt + sPt * 2}pt; }
.pag-libre__caja { position: absolute; inset: ${sPt}pt; }
.pag-libre__fondo { position: absolute; inset: 0; width: 100%; height: 100%; }
.pag-libre__fondo--contener { object-fit: contain; } .pag-libre__fondo--cubrir { object-fit: cover; }
.pag-libre .obj { position: absolute; box-sizing: border-box; }
.obj--imagen { overflow: hidden; } .obj--imagen img { position: absolute; max-width: none; }
.obj--texto { white-space: pre-wrap; overflow-wrap: anywhere; padding: 4px; font-family: ${familiaCss(b.fuente)}; line-height: 1.3; }
${deCapitulos}${deEstilos ? `\n${deEstilos}` : ''}
${deLibres}${dePortada}${deContra}${deIndice}${conCabezas}${usados.franjaLibre ? `\n${CSS_FRANJA_LIBRE}` : ''}
.subetapa { break-before: column; }
.pag-libre.pag-libre--pdf { --hoja-tinta: ${TINTA_SOBRE_PDF}; }
${cssLibro(config)}`;
}

const CABEZAS_MAX = 400, ESTILOS_MAX = 400;
/* La pagina con nombre de un encabezado: una por papel y texto. Sin texto ni papel propio no hace falta ninguna. */
function paginaDeCabeza(usados, papel, lados, seccion = '', franja = null) {
  const texto = lados.izquierda.length || lados.derecha.length;
  if (!papel && !seccion && !texto && !franja) return null;
  const llave = `${llaveDeEstilo({ papel, tinta: seccion, franja })}|${JSON.stringify(lados)}`;
  /* Un libro normal usa unas pocas; pasado el tope, el resto comparte la ultima (mejor un encabezado repetido que
     miles de reglas) */
  if (!usados.cabezas.has(llave)) {
    if (usados.cabezas.size >= CABEZAS_MAX) return `cab-${CABEZAS_MAX}`;
    usados.cabezas.set(llave, { nombre: `cab-${usados.cabezas.size + 1}`, papel, tinta: seccion, franja, lados });
  }
  return usados.cabezas.get(llave).nombre;
}

/* El texto de una franja de subetapa ya armada (su unico hijo de texto) */
const textoDeFranja = (n) => (n.hijos[0] && typeof n.hijos[0].texto === 'string' ? n.hijos[0].texto : '');

/* Lo que va en un capitulo para que sus hojas lleven su encabezado. Sin subetapas, el capitulo entero es de una pagina
   con nombre. Con ellas, cada parte (desde una subetapa hasta la siguiente) va envuelta y es de la suya: asi el texto
   del margen cambia justo donde empieza la hoja de la subetapa. Devuelve { clase, hijos } o null si no hace falta nada. */
function conCabeza(hijos, ctx, cab, datos, papel, usados, seccion = '', franja = null) {
  const esSub = (n) => n.clase === 'subetapa';
  const pagina = (sub) => paginaDeCabeza(usados, papel, { izquierda: lugaresDeCabeza(ctx, sub, cab, datos, 'izquierda'), derecha: lugaresDeCabeza(ctx, sub, cab, datos, 'derecha') }, seccion, franja);
  if (!hijos.some(esSub)) {
    const n = pagina(ctx.inicial);
    return n ? { clase: ` ${n}`, hijos: flujos(hijos) } : null;
  }
  const trozos = [];
  let actual = { sub: ctx.inicial, nodos: [] };
  for (const n of hijos) {
    if (esSub(n)) { if (actual.nodos.length) trozos.push(actual); actual = { sub: textoDeFranja(n), nodos: [n] }; } else actual.nodos.push(n);
  }
  if (actual.nodos.length) trozos.push(actual);
  return { clase: ' cabeza-envuelta', hijos: trozos.map((t) => { const n = pagina(t.sub); return el('div', `cabeza-parte${n ? ` ${n}` : ''}`, flujos(t.nodos)); }) };
}

/* EL ENCABEZADO Y EL NUMERO DE LAS PAGINAS LIBRES de un capitulo (MarcasLibre): van dentro de su caja, encima de todo.
   Y la franja de su seccion, si la lleva (Franja.js); devuelve cuantas puso.
   `numeros`: la pagina de cada una en el libro, en orden, como la cuenta la mesa (Mesa.numerosDeLibres). La subetapa
   que le toca a cada una es la ultima franja de antes, como en la mesa. */
function marcarLibres(hijos, numeros, o) {
  let sub = o.ctx ? o.ctx.inicial : '', k = 0, franjas = 0;
  for (const n of hijos) {
    if (n.clase === 'subetapa') { sub = textoDeFranja(n); continue; }
    if (!n.libre) continue;
    const numero = numeros[k++];
    /* La franja de la seccion va ENCIMA de lo que lleve la pagina (imagenes de PDF, objetos) a proposito: es la marca de la seccion y debe verse
       tambien sobre una pagina de arte. Debajo del numero y del encabezado. Solo si se sabe de que lado cae la hoja. */
    /* La franja PROPIA de la pagina manda sobre la del capitulo ({ off: true } la quita); la portada y la contraportada no llevan ninguna. */
    const efectiva = o.sinFranja ? null : franjaEfectiva(n.libre ? n.libre.franja : null, o.franja);
    const franja = efectiva && n.hijos[0] && numeroDeHoja(numero) ? franjaDeLibre({ franja: efectiva, config: o.config, numero, sangre: o.config.imprenta }) : null;
    if (franja) { n.hijos[0].hijos.push(franja); franjas++; }
    const m = marcasDeLibre({ ...o, attrs: n.libre, numero, folio: o.cuenta ? folioDeImpresion(o.cuenta, numero) : undefined, sub });
    if (m && n.hijos[0]) n.hijos[0].hijos.push(arbolDeMarcas(m, o.config));
  }
  return franjas;
}

/* Lo que el contenido necesita de cada capitulo: igual que lo arma la mesa (Mesa.capitulosParaIndice) */
export const capitulosParaIndice = (capitulos) => capitulos.map((c, i) => {
  const x = objeto(c.contenido);
  const { titulo, ...propios } = propiosDe(x);
  return { id: c.id || '', ancla: `cap-${i + 1}`, ...propios, titulo: c.titulo || '', tituloPropio: titulo, doc: objeto(x.doc) };
});

/* `capitulos` ya en orden. `o`: { imagenes: {ruta: data:…}, indice: { numeros: {ancla: pagina}, reparto: [filas por hoja] },
   libres: [[pagina de cada pagina libre] por capitulo] }.
   Los numeros y el reparto los mide la mesa; las filas salen de los capitulos mismos, con la misma regla. */
export function aHoja(obra, capitulos, o = {}) {
  const config = new ConfigPagina(obra.pagina), ind = config.indice;
  /* Donde empieza la cuenta, como la mide la mesa (`o.cuenta`: { uno, ultimo }); sin ella, la de siempre */
  const cuenta = cuentaDeImpresion(o.cuenta);
  /* El contenido dice el numero que se ve, no el lugar de la hoja */
  const vistos = (numeros) => (cuenta && numeros ? Object.fromEntries(Object.entries(numeros).map(([k, v]) => [k, folioDeImpresion(cuenta, v)])) : numeros);
  const caps = capitulosParaIndice(capitulos), portada = hayPortada(caps, config.portada);
  const entradas = ind.ver && o.indice ? entradasDe(caps, { subtemas: ind.subtemas, portada, rotulo: config.rotulo, idioma: obra.idioma, minis: conMinis(ind), verRol: ind.verRol }) : [];
  const indice = entradas.length ? hojasDeIndice(entradas, vistos(o.indice.numeros), o.indice.reparto, opcionesDeIndice(ind, obra.idioma, objeto(o.imagenes))) : [];
  const nodos = [];
  const usados = { capitulos: new Set(), libres: new Set(), cabezas: new Map(), estilos: new Map() };
  /* El contenido con papel o letra propios */
  if (indice.length && (ind.papel || ind.tinta)) usados.indice = { papel: ind.papel, tinta: ind.tinta };
  const contextos = config.cabeza.ver ? contextosDeCabeza(caps, { rotulo: config.rotulo, idioma: obra.idioma, portada }) : null;
  const antes = lugarDelIndice(caps, ind, portada);
  /* Solo un libro con creditos los calcula y lleva su estilo: los demas salen identicos */
  const contenidos = capitulos.map((c) => c.contenido), creditos = hayCreditos(contenidos) ? contextoDeCreditos(obra, usoBiblico(contenidos, obra.idioma)) : null;
  capitulos.forEach((c, i) => {
    if (i === antes) nodos.push(...indice);
    const propio = colorValido(objeto(c.contenido).papel), seccion = colorValido(objeto(c.contenido).tintaMarcas);
    /* La franja de su seccion: nunca la portada ni la contraportada */
    const franjaPropia = limpiarFranja(objeto(c.contenido).franja);
    if (propio) usados.capitulos.add(propio);
    const hijos = aNodos(c.contenido, 'pdf', { ...o, ...(creditos ? { creditos } : {}), papelCapitulo: propio || config.papel || PAPEL_BASE, papelesLibres: usados.libres, paginaMm: { anchoMm: config.anchoMm, altoMm: config.altoMm, margenes: config.margenes }, idioma: obra.idioma, cuerpo: config.cuerpo, notas: config.notas });
    const esPortada = portada && i === 0;
    if (esPortada) { usados.portada = propio || ''; usados.portadaTinta = seccion; }
    /* La contraportada: sin numero ni encabezado, como la portada (la mesa hace lo mismo) */
    const esContra = !esPortada && esContraportada(caps[i]);
    if (esContra) usados.contra = propio || '';
    /* Las paginas libres llevan encima el encabezado y el numero que el margen no les puede dar. Nunca la contraportada; la
       portada, sin encabezado, y numero solo con cuenta (lo que la cuenta da: nada en la portada y su respaldo) */
    const franja = esPortada || esContra ? null : franjaPropia;
    const conFranja = marcarLibres(hijos, Array.isArray(o.libres) && Array.isArray(o.libres[i]) ? o.libres[i] : [], {
      config, cuenta, franja, sinFranja: esPortada || esContra, ctx: contextos && !esPortada && !esContra ? contextos[i] : null, tapa: esContra || (esPortada && !cuenta),
      datos: { titulo: obra.titulo, autor: config.autor }, papelCapitulo: propio || config.papel || PAPEL_BASE, tintaCapitulo: seccion
    });
    if (conFranja) usados.franjaLibre = true;
    /* El encabezado de sus hojas de texto (nunca el de la portada ni el de la contraportada) */
    const cabeza = contextos && !esPortada && !esContra ? conCabeza(hijos, contextos[i], config.cabeza, { titulo: obra.titulo, autor: config.autor }, propio, usados, seccion, franja) : null;
    /* Su color de numero elegido: una pagina con nombre propia (nunca la portada ni la contraportada, que ya tienen la suya) */
    let marcas = '';
    if ((seccion || franja) && !esPortada && !esContra) {
      const estilo = { papel: propio, tinta: seccion, ...(franja ? { franja } : {}) }, llave = llaveDeEstilo(estilo);
      /* Pasado el tope, el resto comparte el ultimo estilo (mejor un color repetido que miles de reglas) */
      if (!usados.estilos.has(llave) && usados.estilos.size < ESTILOS_MAX) usados.estilos.set(llave, { ...estilo, sufijo: sufijoDeEstilo(estilo) });
      marcas = ` marcas-${(usados.estilos.get(llave) || [...usados.estilos.values()].pop()).sufijo}`;
    }
    nodos.push(el('section', `capitulo${esPortada ? ' capitulo--portada' : ''}${esContra ? ' capitulo--contraportada' : ''}${propio ? ` papel-${nombre(propio)}` : ''}${marcas}${cabeza ? cabeza.clase : ''}`, cabeza ? cabeza.hijos : flujos(hijos), { id: `cap-${i + 1}` }));
  });
  if (antes >= capitulos.length) nodos.push(...indice);
  const libro = el('div', 'libro', nodos);
  /* El hebreo de un pasaje necesita su letra, aunque el libro no la tenga en su lista */
  const fuentes = [...(obra.fuentes || [])];
  /* La letra elegida para el numero y el encabezado tambien se carga, aunque no este en la lista del libro */
  for (const x of [config.numeros.fuente, config.cabeza.fuente]) if (x && !fuentes.includes(x)) fuentes.push(x);
  if (tieneClase(libro, 'pasaje--hebreo') && !fuentes.includes(FUENTE_HEBREO)) fuentes.push(FUENTE_HEBREO);
  /* Y los creditos, las que se les haya elegido (un bloque traido de otro libro puede usar una que aqui no este) */
  const letras = creditos ? letrasDeCreditos(contenidos) : null;
  if (letras) fuentes.push(...letras.fuentes.filter((f) => !fuentes.includes(f)));
  return { css: cssImpresion(config, usados, cuenta) + (creditos ? CSS_CREDITOS : '') + (letras && letras.cursiva ? CSS_CREDITOS_CURSIVA : ''), nodos: [libro], fuentes, titulo: obra.titulo || '', idioma: obra.idioma || 'es' };
}
