/* UNA PAGINA LIBRE: como Canva. Una hoja entera con su fondo (la pagina de un PDF, o nada) y sus objetos
   encima. Vive dentro del capitulo, asi deshacer, guardar y las copias valen para todo. Al imprimir es
   una hoja sin margenes: su encabezado y su numero no van en el margen sino dibujados encima (MarcasLibre.js). */
import { objeto, rutaAlmacen, texto } from '../../comun.js';
import { el } from './ayuda.js';
import { limpiarObjetos, OBJETOS } from './objetos.js';
import { conContextoBoton } from './boton.js';
import { colorValido } from '../marcas.js';
import { limpiarFranjaDePagina } from '../Franja.js';
import { PAPEL_BASE } from '../colores.js';
import { tintaTextoDePagina } from '../TintaMarcas.js';
import { esAncla, RE_ANCLA_PAGINA, textoIndice, TITULO_INDICE_MAX } from '../IndiceLibro.js';
import { PAGINAS_MAX } from '../Pieza.js';

export const tipo = 'paginaLibre';
export const nodos = ['paginaLibre'];
export const contextos = ['texto'];
export const contiene = 'nada';
export const editor = 'paginaLibre';

const pct = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v * 100) / 100)) : 0);
const positivo = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 30000 ? v : 0);

export function datos(_, a) {
  const c = objeto(a.caja);
  return {
    nombre: texto(a.nombre, 120),
    fondo: rutaAlmacen(a.fondo, ['webp', 'jpg', 'png']) && a.fondo.startsWith('taller/') ? a.fondo : '',
    pdf: rutaAlmacen(a.pdf, ['pdf']) && a.pdf.startsWith('taller/') ? a.pdf : '',
    /* Que pagina era en su PDF (0 = no se sabe: OrigenPdf la saca del nombre del fondo) y si quedo de un PDF anterior.
       Solo la mesa los muestra: el PDF del libro no los dibuja. */
    pdfPagina: Number.isInteger(a.pdfPagina) && a.pdfPagina >= 1 && a.pdfPagina <= PAGINAS_MAX ? a.pdfPagina : 0,
    /* Cuantas paginas tenia ese PDF al subirlo (0 = no se sabe): el cambio de PDF no trae de vuelta lo que se borro del final */
    pdfTotal: Number.isInteger(a.pdfTotal) && a.pdfTotal >= 1 && a.pdfTotal <= PAGINAS_MAX ? a.pdfTotal : 0,
    sobra: a.sobra === true,
    anchoMm: positivo(a.anchoMm), altoMm: positivo(a.altoMm),
    ajuste: a.ajuste === 'cubrir' ? 'cubrir' : 'contener',
    texto: texto(a.texto, 20000), alt: texto(a.alt, 600),
    caja: a.caja ? { x: pct(c.x), y: pct(c.y), w: pct(c.w), h: pct(c.h) } : null,
    sangre: a.sangre === true,
    papel: colorValido(a.papel),
    objetos: limpiarObjetos(a.objetos),
    /* Su nombre en el contenido del libro ('' = no sale) y su ancla fija (p-xxxxxxxx) */
    titulo: textoIndice(a.titulo, TITULO_INDICE_MAX),
    ancla: esAncla(RE_ANCLA_PAGINA, a.ancla) ? a.ancla : '',
    /* Esta pagina sin el encabezado o sin el numero del libro (MarcasLibre.js); por omision los lleva */
    sinCabeza: a.sinCabeza === true,
    sinNumero: a.sinNumero === true,
    /* El color de su numero y de su encabezado (TintaMarcas.js); sin color, no se guarda la clave: un libro de antes queda igual */
    ...(colorValido(a.tinta) ? { tinta: colorValido(a.tinta) } : {}),
    /* Su franja de seccion propia (Franja.js): { off: true } = sin franja, { color, anchoMm } = otra; sin clave = la del capitulo (un libro de antes queda igual) */
    ...(limpiarFranjaDePagina(a.franja) ? { franja: limpiarFranjaDePagina(a.franja) } : {})
  };
}

/* «En blanco» se deduce de lo que la pagina tiene (PaginaBlanca.js): se sigue pidiendo desde aqui. */
export { enBlanco } from '../PaginaBlanca.js';

/* Los datos de una pagina en blanco NUEVA: nace sin encabezado y sin numero (las dos casillas de su panel la dejan llevarlos),
   pero cuenta en la numeracion como cualquier hoja: el numero se mide por su lugar en el libro, no por lo que lleva. */
export const paginaEnBlanco = (nombre) => ({ nombre: texto(nombre, 120), objetos: [], sinCabeza: true, sinNumero: true });

export function pdf(n, _, o = {}) {
  const a = n.attrs, hijos = [];
  const src = (o.imagenes || {})[a.fondo];
  if (src) hijos.push(el('img', `pag-libre__fondo pag-libre__fondo--${a.ajuste}`, [], { src, alt: a.alt || a.texto.slice(0, 1000) }));
  /* Un PDF traido conserva su dibujo, que va encima: lo que no cubre es el papel de su capitulo o del libro */
  const papel = (!a.fondo && a.papel) || o.papelCapitulo || PAPEL_BASE;
  /* Un boton de esta hoja dice al lector sobre que papel esta (su aspecto, tipos/boton.js) */
  /* Su papel propio o su color de letra elegidos llegan a lo que lleva letra de la pagina (los creditos); sin ellos, nada cambia */
  const tintaTexto = a.fondo ? '' : tintaTextoDePagina(a);
  const salida = tintaTexto ? { ...o, tintaTexto } : o;
  conContextoBoton({ papel }, () => { for (const obj of a.objetos) { const e = OBJETOS[obj.tipo].pdf(obj, salida); if (e) hijos.push(e); } });
  if (o.papelesLibres) o.papelesLibres.add(papel);
  const hoja = el('div', `pag-libre papel-${papel.slice(1)}${a.fondo ? ' pag-libre--pdf' : ''}`, [el('div', 'pag-libre__caja', hijos)], a.titulo && a.ancla ? { id: a.ancla } : {});
  /* Lo que la hoja de impresion necesita para dibujarle encima su encabezado y su numero (hoja.aHoja → MarcasLibre).
     No se enumera: no viaja con el arbol ni llega a ningun elemento. */
  Object.defineProperty(hoja, 'libre', { value: { fondo: a.fondo, papel: a.papel, sinCabeza: a.sinCabeza === true, sinNumero: a.sinNumero === true, tinta: colorValido(a.tinta), franja: limpiarFranjaDePagina(a.franja) } });
  return hoja;
}
export const web = (n, h, o = {}) => pdf(n, h, { ...o, web: true });

/* Lo que se pasa de los margenes del libro, sin leer ningun pixel. Una zona y una nota no cuentan: no se imprimen. */
const HOLGURA = .3;
export function fueraDeMargen(attrs, m) {
  const fuera = (c) => c.y < m.sup - HOLGURA || c.y + c.h > 100 - m.inf + HOLGURA || c.x < m.izq - HOLGURA || c.x + c.w > 100 - m.der + HOLGURA;
  return { fondo: !!attrs.caja && fuera(attrs.caja), objetos: attrs.objetos.filter((o) => o.tipo !== 'zona' && o.tipo !== 'nota' && fuera(o)).map((o) => o.id) };
}
