/* UNA NOTA SOBRE UNA PAGINA DE PDF O DE DISEÑO: un AREA que el autor marca encima del arte, donde el arte del PDF ya trae
   un versiculo o una palabra. En la mesa se ve (rectangulo de rayas con su icono y su nombre, AreaNota.js); en el PDF no se
   ve nada: solo sale el MISMO enlace /nota/#n=… que lleva una nota del texto (notasLibro.js). Asi el lector la pone en
   su «Índice» (Referencias bíblicas / Definiciones) y la abre al tocarla, sin cambiar nada del lector.

     { id, tipo: 'nota', x, y, w, h (en % de la hoja), rot: 0, marca: { type: 'definicion' | 'citaBiblica', attrs } | null }

   Reglas:
   - Nunca gira: un enlace del PDF es un rectangulo derecho.
   - Nunca pasa del 24 % de la hoja (AREA_NOTA_MAX): el lector del enlace privado (PaginasEdicion.AREA_MAX) y books.py tiran
     un enlace de mas de ¼ de la pagina. El punto de margen cubre el redondeo de Chrome al sacar el PDF.
   - Nunca se sale de la hoja: lo que se sale se correria hacia adentro.
   - La nota pasa por la misma regla de siempre (marcaLimpia); una mala deja el area sin nota, y esa no sale en el PDF.

   Es PURO (sin navegador): se prueba en Node (tools/test-nota-area.mjs). */
import { marcaLimpia, enlaceDeMarcaEnLibro } from './notasLibro.js';
import { el } from './tipos/ayuda.js';

export const AREA_NOTA_MAX = 0.24;
/* Como nace: 60 x 14 mm (una linea de titulo o un versiculo corto), en el centro de la hoja */
export const NOTA_NUEVA_MM = Object.freeze([60, 14]);
const MIN = .5;
const dos = (v) => Math.round(v * 100) / 100;
/* Hacia abajo: lo que se achica por el tope nunca vuelve a pasarlo al redondear */
const dosAbajo = (v) => Math.floor(v * 100) / 100;
const numero = (v, siNo) => (typeof v === 'number' && Number.isFinite(v) ? v : siNo);
const RE_ID = /^o-[a-z0-9]{8}$/;

/* La caja dentro de la hoja y bajo el tope: { x, y, w, h } en % (lo que sobra se achica parejo, conservando la forma) */
export function acotarArea(c) {
  const o = c && typeof c === 'object' ? c : {};
  let w = Math.min(100, Math.max(MIN, numero(o.w, 40))), h = Math.min(100, Math.max(MIN, numero(o.h, 10)));
  const area = (w / 100) * (h / 100);
  if (area > AREA_NOTA_MAX) {
    const k = Math.sqrt(AREA_NOTA_MAX / area);
    w = Math.max(MIN, dosAbajo(w * k));
    h = Math.max(MIN, dosAbajo(h * k));
  } else {
    w = dos(w); h = dos(h);
    /* Redondear hacia arriba podria pasarlo un pelo (90 x 26,67): entonces el alto baja al centesimo */
    if ((w / 100) * (h / 100) > AREA_NOTA_MAX) h = Math.max(MIN, dosAbajo((AREA_NOTA_MAX * 10000) / w));
  }
  const x = dos(Math.min(100 - w, Math.max(0, numero(o.x, 0)))), y = dos(Math.min(100 - h, Math.max(0, numero(o.y, 0))));
  return { x, y, w, h };
}

/* Los datos de un area, ya limpios */
export function limpiarNotaArea(o) {
  const x = o && typeof o === 'object' ? o : {};
  return { id: typeof x.id === 'string' && RE_ID.test(x.id) ? x.id : '', tipo: 'nota', ...acotarArea(x), rot: 0, marca: marcaLimpia(x.marca) || null };
}

/* Mientras se agranda con el raton (en px de la hoja `W` x `H`): el lado que se arrastra para en el tope; con una esquina
   se achican los dos parejo. `tope` dice si se llego (la mesa lo avisa una vez). */
export function tamanoConTope(nw, nh, W, H, sx, sy) {
  /* Una hoja sin medida (aun no pintada) no tiene tope que medir: se deja como venia */
  if (!(W > 0) || !(H > 0)) return { w: nw, h: nh, tope: false };
  const max = AREA_NOTA_MAX * W * H;
  if (!(nw * nh > max)) return { w: nw, h: nh, tope: false };
  if (sx && !sy) return { w: max / nh, h: nh, tope: true };
  if (sy && !sx) return { w: nw, h: max / nw, tope: true };
  const k = Math.sqrt(max / (nw * nh));
  return { w: nw * k, h: nh * k, tope: true };
}

/* Una nueva, en el centro de una hoja de `anchoMm` x `altoMm` */
export function cajaNuevaNota(anchoMm, altoMm) {
  const A = numero(anchoMm, 148) > 0 ? anchoMm : 148, B = numero(altoMm, 210) > 0 ? altoMm : 210;
  const c = acotarArea({ w: Math.min(90, (NOTA_NUEVA_MM[0] / A) * 100), h: Math.min(40, (NOTA_NUEVA_MM[1] / B) * 100) });
  return { x: dos((100 - c.w) / 2), y: dos((100 - c.h) / 2), w: c.w, h: c.h, rot: 0 };
}

/* En el PDF: un enlace sin nada dentro, en su lugar. `salida`: las opciones de la hoja (idioma y notas del libro). */
export function pdfNotaArea(o, salida = {}) {
  if (!o || !o.marca) return null;
  const href = enlaceDeMarcaEnLibro(o.marca, salida);
  if (!href) return null;
  return el('a', 'obj obj--nota', [], { href }, { left: `${o.x}%`, top: `${o.y}%`, width: `${o.w}%`, height: `${o.h}%` });
}
