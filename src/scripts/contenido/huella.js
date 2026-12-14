/* LA HUELLA DE LO PUBLICADO. Sirve para que la web se arme sola cada madrugada SOLO si algo cambio
   (.github/workflows/astro.yml → job «revisar»), sin bajar un solo PDF de Supabase cuando todo sigue igual.

   Hay dos huellas y se comparan:
     · la de la BASE: tools/revisar-cambios.mjs pide solo «id, editado» de las filas publicadas;
     · la de la WEB: la que dejo la ultima compilacion en /contenido.huella (la escribe tools/traer-contenido.mjs
       con las filas que LEYO).
   Las dos salen de aqui, asi que si las filas son las mismas, el texto es el mismo.

   Por que basta «id + editado»: cada fila de biblioteca, casas y etapas tiene un aviso en la base (tocar_editado) que
   pone «editado» al dia en cada cambio, tambien al publicar, reemplazar un PDF o quitar algo de la web. Quitar o
   añadir una fila publicada cambia la lista. El contenido no entra: ya lo dice «editado».

   PURO: sin red, sin DOM y sin APIs de Node. El SHA-256 lo calcula quien llama (con `crypto` de Node). La fecha se usa
   TAL CUAL llega de la base (las dos rutas leen el mismo texto de PostgREST): no se interpreta ni se reescribe, para
   que un cambio de formato no se confunda con «no cambio» ni al reves.

   REGLA DE SEGURIDAD: ante cualquier duda, se ARMA. Solo «las dos huellas son idénticas y completas» salta el armado. */

export const TABLAS = ['biblioteca', 'casas', 'etapas'];
export const SUFIJO_INCOMPLETA = '-incompleta';

/* La fecha de «editado», tal cual llega. Si no es un texto, queda vacia (la fila cuenta igual). */
export function normalizarEditado(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

/* El id de una fila: un texto no vacio, o un numero finito (como texto). Cualquier otra cosa: sin id. */
function idDe(fila) {
  if (fila === null || typeof fila !== 'object' || Array.isArray(fila)) return '';
  const id = fila.id;
  if (typeof id === 'string') return id;
  if (typeof id === 'number' && Number.isFinite(id)) return String(id);
  return '';
}

/* Orden por unidades de codigo: igual en cualquier equipo e idioma (localeCompare no lo es). */
const menor = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function paresDe(lista) {
  if (!Array.isArray(lista)) return [];
  const pares = [];
  for (const fila of lista) {
    const id = idDe(fila);
    if (id === '') continue;
    pares.push([id, normalizarEditado(fila.editado)]);
  }
  return pares.sort((a, b) => menor(a[0], b[0]) || menor(a[1], b[1]));
}

/* El texto estable de las filas publicadas: {biblioteca:[[id,editado],…],casas:[…],etapas:[…]}, cada lista por id. */
export function huellaDeFilas(filas) {
  const origen = filas !== null && typeof filas === 'object' ? filas : {};
  const salida = {};
  for (const t of TABLAS) salida[t] = paresDe(origen[t]);
  return JSON.stringify(salida);
}

/* Lo que se escribe en public/contenido.huella: el hash, y «-incompleta» si algun libro o casa se quedo fuera
   (un archivo que no bajo): la proxima madrugada se reintenta aunque nada haya cambiado. */
export function etiquetaDeHuella(hash, incompleta) {
  return String(hash) + (incompleta ? SUFIJO_INCOMPLETA : '');
}

const FORMA = /^([0-9a-f]{64})(-incompleta)?$/;

/* Lee el texto de un archivo de huella: { hash, incompleta } o null si no es una huella
   (una pagina 404 en HTML, un archivo vacio, dos lineas, basura). */
export function leerEtiqueta(texto) {
  if (typeof texto !== 'string') return null;
  const m = FORMA.exec(texto.trim());
  return m ? { hash: m[1], incompleta: m[2] === SUFIJO_INCOMPLETA } : null;
}

const hashValido = (h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);

/* ¿Hay que armar la web? Solo se dice que NO si la huella de la base y la publicada son identicas y la publicada esta
   completa. Todo lo demas (error de red, 404, respuesta rara, base caida, sin variables, huella incompleta,
   huellas distintas) dice que SI.
   `huellaBase`: el hash (hex) de la base, o nada si no se pudo calcular. `textoPublicado`: lo que contesto /contenido.huella.
   `errorRed`: lo que fallo al pedir cualquiera de las dos (cualquier valor verdadero). El motivo es una frase fija:
   nunca lleva claves ni direcciones. */
export function decidir(argumentos) {
  const { huellaBase, textoPublicado, errorRed } = argumentos !== null && typeof argumentos === 'object' ? argumentos : {};
  if (errorRed) return { cambiar: true, motivo: 'no se pudo comparar (error de red): se arma' };
  if (!hashValido(huellaBase)) return { cambiar: true, motivo: 'no hay huella de la base: se arma' };
  const publicada = leerEtiqueta(textoPublicado);
  if (!publicada) return { cambiar: true, motivo: 'la web no tiene una huella valida: se arma' };
  if (publicada.incompleta) return { cambiar: true, motivo: 'la ultima compilacion quedo incompleta: se reintenta' };
  if (publicada.hash !== huellaBase) return { cambiar: true, motivo: 'lo publicado cambio: se arma' };
  return { cambiar: false, motivo: 'nada cambio desde la ultima compilacion: no se arma' };
}
