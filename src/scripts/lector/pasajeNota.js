/* EL TEXTO DE UNA CITA, listo para pintar (puro: la red pasa por biblia/cargar.js, que recibe su `fetch`). Lo usan la hoja del
   lector y la pagina /nota/. La version la elige quien lee entre las del idioma del libro (notaTexto.js, VERSIONES_DE): en español
   BES, Nueva Biblia Viva o Reina-Valera 1909; en ingles, la World English Bible. Sin `version` (el Taller), la de siempre: 1909 / WEB.
   La limpieza para leer (corchetes del traductor, versalitas, rotulos del Salmo 119) es de biblia/mostrar.js: aqui no hay
   otra. Devuelve datos; quien pinta usa textContent. */
import { cargarPasaje, cobertura, limitarVersos } from '../biblia/cargar.js';
import { textoParaLeer } from '../biblia/mostrar.js';
import { tramosDeJesus } from '../biblia/rojo.js';
import { deCanonica } from '../biblia/referencias.js';
import { ATRIBUCION, NOMBRE_VERSION, VERSIONES_DE, versionDeIdioma } from './notaTexto.js';

/* → { estado, version, nombre, atribucion, versos: [{ cap, v, hasta?, t, omitido, jesus }], recortado, parcial, varios }
     `hasta`: un versiculo unido de la Nueva Biblia Viva («11-12»): se muestra con los dos numeros y el texto va una sola vez
     `atribucion`: el credito que pide la version (la ONBV: Biblica, CC BY-SA 4.0), o null
     estado 'ok'          hay texto (`parcial`: solo una parte del pasaje existe en esta version)
            'numeracion'  esta version cuenta ese pasaje de otra manera: no hay texto que mostrar, no es un fallo
            'error'       no llego (sin red, archivo roto) o la cita no existe
   `omitido`: un versiculo que esta version deja fuera (WEB: Lc 17:36, Hch 8:37...). `recortado`: se muestran los primeros. */
export async function pasajeDeNota(nota, idioma, { base = '/', fetch, version: pedida } = {}) {
  /* Solo una de las del idioma del libro (lista blanca); cualquier otra cosa, la de siempre */
  const lista = VERSIONES_DE[idioma === 'en' ? 'en' : 'es'];
  const version = lista.includes(pedida) ? pedida : versionDeIdioma(idioma);
  const salida = { estado: 'error', version, nombre: NOMBRE_VERSION[version], atribucion: ATRIBUCION[version] || null, versos: [], recortado: false, parcial: false, varios: false };
  const ref = nota && nota.k === 'c' ? deCanonica(nota.r) : null;
  if (!ref) return salida;
  const c = cobertura(ref, version);
  if (c === 'numeracion') return { ...salida, estado: 'numeracion' };
  if (c === 'invalida') return salida;
  const versos = await cargarPasaje(ref, version, fetch ? { base, fetch } : { base });
  if (!versos) return salida;
  const corto = limitarVersos(versos);
  const versos2 = corto.versos.map(({ cap, v, hasta, t }) => {
    const limpio = textoParaLeer(t, { version, libro: ref.libro, cap, v });
    /* `jesus`: los trozos del versiculo con lo que dice Jesus en rojo (biblia/rojo.js), o null */
    return { cap, v, ...(hasta ? { hasta } : {}), t: limpio, omitido: !limpio, jesus: limpio ? tramosDeJesus(limpio, { version, libro: ref.libro, cap, v, ...(hasta ? { hasta } : {}) }) : null };
  });
  return { ...salida, estado: 'ok', versos: versos2, recortado: corto.recortado, parcial: c === 'parcial', varios: ref.cap2 != null };
}
