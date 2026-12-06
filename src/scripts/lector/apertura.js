/* CUANTO SE VE LA PORTADA AL ABRIR UN ENLACE A UNA PAGINA. Puro (sin pagina): se prueba en Node (tools/test-lector.mjs).

   Un enlace que dice «abre en la pagina 5» puede mostrar la portada un momento antes de viajar (lector/destino.js) o ir
   directo. El tiempo viene de DOS sitios:
     · un enlace privado: el que eligio el autor para ese libro en el Taller («Ajustes del libro»). Viaja en la primera
       hoja de la edicion, junto al lomo: `apertura: { tapaMs }` (PaginasEdicion.js). Se escribe AL SUBIR el PDF: cambiarlo
       en el Taller se aplica al volver a subir.
     · Recursos, y un enlace privado sin ese dato (una edicion subida antes): UN solo valor para todo el sitio, TAPA_MS.
   0 = sin espera: el libro abre directo en la pagina. El tope son 3 segundos. */
export const TAPA_MS = 0;
export const TAPA_MS_MAX = 3000;

/* Milisegundos enteros de 0 a TAPA_MS_MAX; lo que se pasa se queda en el tope. Lo que no es un numero finito (un texto, null,
   NaN, un arreglo) no vale: null. */
export function limpiarTapaMs(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.min(TAPA_MS_MAX, Math.max(0, Math.round(v)));
}

/* Lo que llega de la base o de un enlace es dato ajeno: { tapaMs } limpio, o null si no trae uno que valga. */
export function limpiarApertura(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const t = limpiarTapaMs(Object.prototype.hasOwnProperty.call(v, 'tapaMs') ? v.tapaMs : undefined);
  return t === null ? null : { tapaMs: t };
}

/* Cuanto esperar en la portada: el del libro si lo trae, y si no, el del sitio (o `porDefecto`) */
export function tapaMsDe(apertura, porDefecto = TAPA_MS) {
  const a = limpiarApertura(apertura);
  return a ? a.tapaMs : porDefecto;
}
