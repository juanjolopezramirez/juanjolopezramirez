/* LA FRANJA «ESTE LIBRO YA ESTÁ EN RECURSOS» del enlace privado (etapa R4). Aqui solo estan las cuentas; la pantalla es
   /vista/ (pages/[lang]/vista.astro y lector/vista.js).

   La edicion que se sube trae el id de su libro de Recursos, si la obra ya esta ahi (PaginasEdicion.ponerRecursos). Ese id
   viene de fuera: se valida con la regla de ids de Libro, y el enlace se arma SOLO con el id ya validado: /<id>/ (el enlace
   corto; /vista/ esta en el mismo dominio).

   La franja se ve solo si esa direccion YA existe: la pagina de un libro nace cuando la web se arma (de madrugada, o con
   «Actualizar la web»); antes de eso llevaria a un 404. Se pregunta con un HEAD al mismo sitio (la politica de contenido deja
   `connect-src 'self'` en /vista/), sin galletas ni referencia, sin guardar la respuesta, y con tope de tiempo: sin
   respuesta, 404, red caida o una redireccion, no hay franja y nadie se entera. */
import { Libro } from '../contenido/Libro.js';

export const TIEMPO_MAX_MS = 4000;

/* '/<id>/' si el id es un id valido de un libro; si no, '' */
export const rutaDeRecursos = (id) => (Libro.idValido(id) ? `/${id}/` : '');

/* ¿Hay que mostrar la franja? `fetchFn` se puede cambiar para las pruebas. Nunca lanza. */
export async function recursosVisible(id, { fetchFn = typeof fetch === 'function' ? fetch : null, tiempoMs = TIEMPO_MAX_MS } = {}) {
  const ruta = rutaDeRecursos(id);
  if (!ruta || typeof fetchFn !== 'function') return false;
  const control = typeof AbortController === 'function' ? new AbortController() : null;
  const reloj = control ? setTimeout(() => control.abort(), tiempoMs) : null;
  try {
    const r = await fetchFn(ruta, { method: 'HEAD', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...(control ? { signal: control.signal } : {}) });
    /* Una redireccion o una direccion de otro sitio no es la pagina del libro */
    return !!(r && r.ok && r.status === 200 && !r.redirected && (typeof r.url !== 'string' || !r.url || r.url.startsWith('/') || (typeof location !== 'undefined' && r.url.startsWith(location.origin))));
  } catch (e) {
    return false;
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}
