/* LA BIBLIA QUE ELIGIO QUIEN LEE (sin pagina, sin red): se guarda en este aparato, una por idioma del libro.
   La hoja de nota (hojaNota.js) y la pagina /nota/ la leen al abrir una cita y la guardan al tocar otra.

     versionGuardada('es')            → 'bes' | 'onbv' | 'rv1909'      (BES, la Sencillo, si no hay nada guardado o lo guardado no vale)
     versionGuardada('en')            → 'web'                          (en ingles solo hay una)
     guardarVersion('es', 'onbv')     → true | false                   (false: no es de ese idioma, o el aparato no deja guardar)

   El aparato puede no dejar guardar (modo privado, almacenamiento lleno o apagado): leer o escribir lanzan error y aqui nunca
   sube: se queda la de por defecto para esta pagina. Lo que haya guardado se trata como dato ajeno: solo vale una de la lista
   blanca de ese idioma. `almacen` (con getItem y setItem) se puede pasar para probar; si no, es el localStorage del aparato. */
import { VERSIONES_DE, versionPorDefecto } from './notaTexto.js';

export const clave = (idioma) => 'biblia.' + (idioma === 'en' ? 'en' : 'es');

function delAparato() {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch (e) { return null; }
}

const lista = (idioma) => VERSIONES_DE[idioma === 'en' ? 'en' : 'es'];

export function versionGuardada(idioma, almacen = delAparato()) {
  const defecto = versionPorDefecto(idioma);
  if (!almacen || typeof almacen.getItem !== 'function') return defecto;
  let v;
  try { v = almacen.getItem(clave(idioma)); } catch (e) { return defecto; }
  return typeof v === 'string' && lista(idioma).includes(v) ? v : defecto;
}

export function guardarVersion(idioma, version, almacen = delAparato()) {
  if (typeof version !== 'string' || !lista(idioma).includes(version)) return false;
  if (!almacen || typeof almacen.setItem !== 'function') return false;
  try { almacen.setItem(clave(idioma), version); return true; } catch (e) { return false; }
}
