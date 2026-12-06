/* «ABRIR EN…»: A QUE HOJA LLEVA UN ENLACE. Puro (sin pagina): se prueba en Node (tools/test-lector.mjs).

   Un enlace puede decir donde abrir el libro, con UN dato:
     p=12                         la pagina 12 (el numero que se ve impreso, pliegos.js → numeracion)
     p=portada · p=respaldo-portada · p=respaldo-contraportada · p=contraportada   una tapa o su respaldo
     c=cap-5                      el comienzo de un capitulo (su ancla, la misma del contenido del Taller)
   Donde va el dato:
     Recursos, enlace largo       /es/recursos/#ahava&p=12
     Recursos, enlace corto       /ahava?p=12            (pages/[book]/index.astro lo pasa a la larga: destinoDeBusqueda)
     enlace privado               /es/vista/#k=<secreto>&p=12   (vista.js lo quita de la barra junto con el secreto)
   Todo lo que llega se revisa: un dato raro no abre otra cosa, solo se ignora (el libro abre en la portada). */
import { etiquetaDeHoja, hojaDeNombre, leerPagina } from './pliegos.js';
import { TAPA_MS } from './apertura.js';

/* El valor del sitio para la espera en la portada (Recursos y los enlaces sin uno propio): vive en apertura.js */
export { TAPA_MS };

export const TAPAS_DESTINO = ['portada', 'respaldo-portada', 'respaldo-contraportada', 'contraportada'];
const NUMERO = /^[1-9][0-9]{0,4}$/;
const ANCLA_CAP = /^cap-[1-9][0-9]{0,3}$/;
const LARGO_MAX = 200;

/* «p=12&c=cap-5» → { p: 12 } | { p: 'portada' } | { c: 'cap-5' } | null. La pagina manda sobre el capitulo. */
export function leerDestino(texto) {
  if (typeof texto !== 'string' || !texto || texto.length > LARGO_MAX) return null;
  let p = null, c = null;
  for (const par of texto.split('&')) {
    const i = par.indexOf('=');
    if (i < 1) continue;
    const k = par.slice(0, i), v = par.slice(i + 1);
    if (k === 'p' && p === null) p = v;
    else if (k === 'c' && c === null) c = v;
  }
  if (p !== null && NUMERO.test(p)) return { p: Number(p) };
  if (p !== null && TAPAS_DESTINO.includes(p)) return { p };
  if (p === null && c !== null && ANCLA_CAP.test(c)) return { c };
  return null;
}

/* { p: 12 } → «p=12»; lo que no es un destino valido → '' */
export function parametrosDe(d) {
  if (!d || typeof d !== 'object') return '';
  const texto = 'p' in d ? `p=${d.p}` : 'c' in d ? `c=${d.c}` : '';
  const vuelta = leerDestino(texto);
  return vuelta && ((vuelta.p !== undefined && vuelta.p === d.p) || (vuelta.c !== undefined && vuelta.c === d.c)) ? texto : '';
}

/* La ancla de Recursos: «#ahava» o «#ahava&p=12» → { id, destino } (destino null si no hay o no vale); null si no es un libro */
export function anclaDeLibro(hash, validos) {
  if (typeof hash !== 'string' || hash.length < 2 || hash.charAt(0) !== '#' || hash.length > 300) return null;
  const resto = hash.slice(1), y = resto.indexOf('&');
  let id;
  try { id = decodeURIComponent(y < 0 ? resto : resto.slice(0, y)).toLowerCase(); } catch (err) { return null; }
  if (!validos || typeof validos.has !== 'function' || !validos.has(id)) return null;
  return { id, destino: y < 0 ? null : leerDestino(resto.slice(y + 1)) };
}

/* El enlace privado: «#k=<secreto>» o «#k=<secreto>&p=12» → { token, destino }. Sin «#k=», el token queda vacio. */
export function hashDeVista(hash) {
  const m = typeof hash === 'string' && hash.length <= 400 ? /^#k=([^&]*)(?:&(.*))?$/.exec(hash) : null;
  return { token: m ? m[1] : '', destino: m && m[2] ? leerDestino(m[2]) : null };
}

/* La direccion con su destino. `forma`: 'corto' (…/ahava?p=12) o 'ancla' (…#ahava&p=12, …#k=…&p=12). La portada es el
   libro entero: no lleva nada. null si no hay direccion. */
export function conDestino(base, d, forma) {
  if (typeof base !== 'string' || !base) return null;
  const params = d && d.p === 'portada' ? '' : parametrosDe(d);
  if (!params) return base;
  return base + (forma === 'corto' ? '?' : '&') + params;
}

/* EL ENLACE CORTO: lo que trae «?p=…» o «?c=…», listo para pegarlo detras del «#ahava» de la direccion larga («&p=12»), o ''
   si no trae nada que valga. Se ESCRIBE TAL CUAL en la pagina del enlace corto (pages/[book]/index.astro, como
   idiomaDeEnlace): no puede usar nada de fuera de si misma. */
export function destinoDeBusqueda(s) {
  var q = typeof s === 'string' && s.length <= 300 ? s.replace(/^\?/, '') : '';
  var p = null, c = null;
  q.split('&').forEach(function (par) {
    var i = par.indexOf('=');
    if (i < 1) return;
    var k = par.slice(0, i), v = par.slice(i + 1);
    if (k === 'p' && p === null) p = v;
    if (k === 'c' && c === null) c = v;
  });
  if (p !== null && /^([1-9][0-9]{0,4}|portada|respaldo-portada|respaldo-contraportada|contraportada)$/.test(p)) return '&p=' + p;
  if (p === null && c !== null && /^cap-[1-9][0-9]{0,3}$/.test(c)) return '&c=' + c;
  return '';
}

/* A QUE HOJA (indice de imagen, desde 0) lleva un destino. `num`: la cuenta del libro (pliegos.numeracion); `n`: sus hojas;
   `hojas`: las del libro privado (cada una puede traer `ancla`, la del capitulo que empieza en ella). Devuelve
   { indice, ajustado } — `ajustado` 'bajo' | 'alto' si el numero se salia del libro (se va a la primera o a la ultima con
   numero) — o null si no hay a donde (un capitulo que no esta, un libro sin numeros). */
export function indiceDeDestino(d, { num, n, hojas } = {}) {
  if (!d || typeof d !== 'object' || !Number.isInteger(n) || n < 1) return null;
  if (typeof d.p === 'number') {
    const r = leerPagina(String(d.p), num);
    return r && Number.isInteger(r.indice) && r.indice >= 0 ? { indice: r.indice, ajustado: r.ajustado || null } : null;
  }
  if (typeof d.p === 'string') {
    const nombres = { portada: 'portada', 'respaldo-portada': 'respaldo de portada', 'respaldo-contraportada': 'respaldo de contraportada', contraportada: 'contraportada' };
    const i = Object.prototype.hasOwnProperty.call(nombres, d.p) ? hojaDeNombre(nombres[d.p], n) : -1;
    return i >= 0 ? { indice: i, ajustado: null } : null;
  }
  if (typeof d.c === 'string' && Array.isArray(hojas)) {
    const i = hojas.findIndex((h) => h && h.ancla === d.c);
    return i >= 0 && i < n ? { indice: i, ajustado: null } : null;
  }
  return null;
}

/* «ESTA PÁGINA»: el destino de la hoja `i` que se mira: su numero, o el nombre de su tapa. Una hoja sin numero de en medio no
   tiene como decirse en un enlace: null (se comparte el libro entero). */
const DE_CLAVE = { portada: 'portada', respaldoPortada: 'respaldo-portada', respaldoContra: 'respaldo-contraportada', contratapa: 'contraportada' };
export function destinoDeHoja(i, num, n) {
  const e = etiquetaDeHoja(num, i, n);
  if (e.folio != null) return { p: e.folio };
  return Object.prototype.hasOwnProperty.call(DE_CLAVE, e.clave) ? { p: DE_CLAVE[e.clave] } : null;
}

/* QUE HACER AL ABRIR UN LIBRO QUE TRAE DESTINO. `r`: lo que dio indiceDeDestino (null si no se encontro); `ya`: el libro ya
   estaba abierto (sin la espera de la tapa). Devuelve { accion, aviso }:
     accion  'normal'  el libro se abre como siempre (la tapa y, a su rato, se abre solo)
             'esperar' la tapa `ms` milisegundos y despues el viaje   ·   'viajar' el viaje ya (ya abierto, o ms = 0)
     aviso   'noEncontrada' (no hay esa pagina: se dice y se abre como siempre) | 'alto' | 'bajo' (se ajusto) | 'abierto' | null */
export function planDeApertura(r, { ya = false, ms = TAPA_MS } = {}) {
  if (!r || !Number.isInteger(r.indice) || r.indice < 0) return { accion: 'normal', aviso: 'noEncontrada' };
  if (r.indice === 0) return { accion: 'normal', aviso: null };
  /* `ms`: lo que se ve la portada (lector/apertura.js); 0 (o algo que no es un tiempo) = sin espera: el viaje ya */
  return { accion: ya || !(ms > 0) ? 'viajar' : 'esperar', aviso: r.ajustado === 'alto' || r.ajustado === 'bajo' ? r.ajustado : 'abierto' };
}

/* EL PASO A PASO, sin pagina: site.js pone el reloj, el viaje y los avisos (aqui se prueba con un reloj de mentira).
     esperar(ms, fn) → id · quitar(id) · viajar(indice, alLlegar) (el viaje; llama a alLlegar cuando el libro se posa)
     avisar(aviso, r) · normal() (abrir como siempre)
   Devuelve { cancelar() }: un toque o una tecla en el libro antes de que empiece el viaje lo deja donde esta. El aviso de
   llegada se dice AL LLEGAR, no al salir. */
export function abrirEnDestino(r, { ya = false, esperar, quitar, viajar, avisar, normal, ms = TAPA_MS }) {
  const plan = planDeApertura(r, { ya, ms });
  if (plan.accion === 'normal') { normal(); if (plan.aviso) avisar(plan.aviso, r); return { cancelar() {}, plan }; }
  let pendiente = true, id = null;
  const ir = () => { if (!pendiente) return; pendiente = false; viajar(r.indice, () => avisar(plan.aviso, r)); };
  if (plan.accion === 'viajar') ir(); else id = esperar(ms, ir);
  return { cancelar() { if (pendiente) { pendiente = false; if (id !== null) quitar(id); } }, plan };
}
