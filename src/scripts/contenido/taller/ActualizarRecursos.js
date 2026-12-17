/* «ACTUALIZAR TAMBIEN RECURSOS» (etapa R2): al subir la edicion del dia en «Compartir», si el libro YA esta en Recursos, la misma
   subida lo pone al dia (sin ir a «Publicar en Recursos»). Aqui solo estan las cuentas, sin pantalla (la pantalla es
   panel/dev/taller/Publicar.js, que solo llama a estas funciones). Todo devuelve un objeto; nada lanza.

     datosDeRecursos({ be, obraId, lang, tituloEdicion })
         → { casilla: false }                                   sin libro en Recursos, o no se puede saber
         → { casilla: false, libroId, quitado: true }           ya estuvo y se quito: no se vuelve a publicar en silencio
         → { casilla: false, libroId, otroIdioma: true }        en Recursos no esta en ESTE idioma: se publica a mano
         → { casilla: true, libroId, tema, titulo }             el tema y el titulo que YA tiene en Recursos (lo mismo que ve
                                                                «Publicar en Recursos» al abrirse: la fila de `biblioteca`)
         → { casilla: true, libroId, error: 'noLeo' }           hay libro, pero no se pudo leer su fila
     actualizarRecursos({ be, obraId, edicionId, lang, tituloEdicion, blando })
         publica ESA edicion con publicarLibro (que exige que sea la ultima: si hay otra mas nueva, `edicionNueva`). El TIPO del libro
         (revista / tapa dura) no cambia: se queda el que ya tiene en Recursos.
         Sin leer bien su fila no publica nada: { error: 'noLeo' | 'quitado' | 'sinLibro' }.
     resumenDeActualizar(r)
         → { ok, clave, detalle?, error?, reintentar }          que texto decir y si «Reintentar» tiene sentido

   «Reintentar» publica SOLO Recursos con la MISMA edicion (la subida ya esta hecha), y solo se ofrece cuando el fallo puede ser
   pasajero (sin red, un tropiezo). Una edicion mas nueva, un borrador pendiente o un libro quitado no se arreglan repitiendo. */
import { Libro } from '../Libro.js';
import { TEMAS, publicarLibro, recortarTitulo } from './Recursos.js';

const REINTENTABLES = new Set(['red', 'generico', 'noLeo']);

export async function datosDeRecursos({ be, obraId, lang, tituloEdicion }) {
  if (!be || !be.taller || typeof be.taller.libroDe !== 'function' || !be.contenido || !obraId) return { casilla: false };
  let l;
  try { l = await be.taller.libroDe(obraId); } catch (e) { return { casilla: false }; }
  if (!l || l.error || !l.libroId || !Libro.idValido(l.libroId)) return { casilla: false };
  const libroId = l.libroId;
  let lista;
  try { lista = await be.contenido.repositorio(Libro).listar(); } catch (e) { return { casilla: true, libroId, error: 'noLeo' }; }
  if (!lista || lista.error || !Array.isArray(lista.entradas)) return { casilla: true, libroId, error: 'noLeo' };
  const entrada = lista.entradas.find((x) => x.id === libroId) || null;
  if (!entrada || !entrada.enBase) return { casilla: true, libroId, error: 'noLeo' };
  if (!entrada.publicado) return { casilla: false, libroId, quitado: true };
  const previo = entrada.enBase;
  /* Solo el idioma que el libro YA tiene en Recursos: un idioma nuevo se publica a proposito, con «Publicar en Recursos» */
  if (!previo.pdf || typeof previo.pdf[lang] !== 'string' || !previo.pdf[lang]) return { casilla: false, libroId, otroIdioma: true };
  const tema = previo.seccion;
  if (!TEMAS.some((t) => t.id === tema)) return { casilla: true, libroId, error: 'noLeo' };
  /* El titulo es el que ya tiene en Recursos en el idioma de la edicion; si aun no tiene en ese idioma, el de la edicion */
  const propio = previo.titulo && typeof previo.titulo[lang] === 'string' ? previo.titulo[lang] : '';
  const titulo = recortarTitulo(propio || tituloEdicion).texto;
  if (!titulo) return { casilla: true, libroId, error: 'noLeo' };
  return { casilla: true, libroId, tema, titulo };
}

export async function actualizarRecursos({ be, obraId, edicionId, lang, tituloEdicion, blando }) {
  const d = await datosDeRecursos({ be, obraId, lang, tituloEdicion });
  if (d.quitado) return { error: 'quitado' };
  if (d.otroIdioma) return { error: 'otroIdioma' };
  if (!d.libroId) return { error: 'sinLibro' };
  if (d.error) return { error: d.error };
  try {
    /* Sin `tipo`: la casilla NO cambia el tipo de Recursos (publicarLibro conserva el que ya tiene). Para cambiarlo, el selector de
       «Publicar en Recursos» o de Developer-Mode → Recursos (E3). */
    return await publicarLibro({ be, obraId, edicionId, libroId: d.libroId, lang, tema: d.tema, titulo: d.titulo, blando });
  } catch (e) {
    return { error: 'generico' };
  }
}

/* Los errores de publicarLibro que se dicen con el texto de «Publicar en Recursos» (PublicarRecursos.js: mismas palabras) */
const DETALLES = {
  edicionNueva: 'rcEdicionNueva', hayBorrador: 'rcHayBorrador', noLeo: 'cpRecursosNoLeo', quitado: 'cpRecursosQuitado',
  invalido: 'rcLibroNoPasa', idOcupado: 'rcIdOcupado', idCambia: 'rcIdCambia', idNoValido: 'rcIdNoValido', temaNoExiste: 'rcTemaFalta', tituloFalta: 'rcTituloFalta'
};

/* Lo que se dice. `clave` es un texto de `tx`; `detalle` (otro texto de `tx`) o `error` (para textoDe) explican por que. */
export function resumenDeActualizar(r) {
  if (r && r.ok) return { ok: true, clave: 'cpRecursosListo', reintentar: false };
  const error = r && typeof r.error === 'string' ? r.error : 'generico';
  const detalle = DETALLES[error] || '';
  return { ok: false, clave: 'cpRecursosFalla', ...(detalle ? { detalle } : { error }), reintentar: REINTENTABLES.has(error) };
}

/* La frase completa para la pantalla. `tx` son los textos del Taller; `textoDe(clave)` dice un error de la base en palabras.
   Un fallo se dice asi: lo que SI quedo hecho (el enlace privado) y despues lo que no, con su motivo si lo hay. */
export function textoDeActualizar(res, r, tx, textoDe) {
  const poner = (t, n) => String(t || '').split('{n}').join(String(n));
  if (res.ok) return tx[res.clave] + (r && r.sueltos ? ` ${poner(tx.cpSueltos, r.sueltos)}` : '') + (r && r.lomo === 'fallo' && tx.cpLomoFallo ? ` ${tx.cpLomoFallo}` : '');
  const motivo = res.detalle ? tx[res.detalle] : res.error && res.error !== 'generico' && typeof textoDe === 'function' ? textoDe(res.error) : '';
  return [tx[res.clave], motivo].filter(Boolean).join(' ');
}
