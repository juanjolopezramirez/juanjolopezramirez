/* «¿YA ESTA EN LA WEB?» (etapa E2): lo que el panel de Developer-Mode dice junto a «Actualizar la web».

   Compara lo publicado en la base con lo que lleva la web ya armada, con la MISMA huella que usa el armado de la
   madrugada (huella.js: huellaDeFilas + decidir). Asi lo que el panel dice es lo que la madrugada va a hacer:

     'ya'         las dos huellas son iguales y completas: no hay nada que armar.
     'madrugada'  hay algo nuevo (o la web no tiene huella valida, o quedo incompleta): la madrugada la armara.
     'nose'       no se pudo saber (red, base caida, sin crypto.subtle). Se dice sin alarmar; nunca se afirma «ya».

   REGLA DE SEGURIDAD: «ya» solo sale si las dos huellas son identicas. Ante cualquier duda, no sale «ya»:
   una fecha que llega escrita distinto, una respuesta rara, un orden distinto de lo esperado: «madrugada» o «nose».

   PURO: sin DOM, sin red y sin Node. Quien llama da las dos peticiones (`pedirFilas`, `pedirHuella`) y `subtle`
   (crypto.subtle del navegador; en Node 20+ tambien existe: globalThis.crypto.subtle), asi se prueba sin red.
   Nada lanza: lo que falle es 'nose'. */
import { TABLAS, huellaDeFilas, decidir } from './huella.js';

export const ESTADOS_WEB = Object.freeze(['ya', 'madrugada', 'nose']);

const TOPE_TEXTO = 200;          // una huella real mide 76 caracteres como mucho (igual que tools/revisar-cambios.mjs)
const HEX64 = /^[0-9a-f]{64}$/;

/* La decision: { huellaBase (hex), textoPublicado (lo que contesto /contenido.huella), errorRed } → 'ya' | 'madrugada' | 'nose' */
export function estadoDeWeb(argumentos) {
  const { huellaBase, textoPublicado, errorRed } = argumentos !== null && typeof argumentos === 'object' ? argumentos : {};
  if (errorRed) return 'nose';
  if (typeof huellaBase !== 'string' || !HEX64.test(huellaBase)) return 'nose';
  return decidir({ huellaBase, textoPublicado, errorRed: null }).cambiar ? 'madrugada' : 'ya';
}

/* Lo que contesto /contenido.huella, en lo que la decision necesita:
     200 → su texto (si es enorme, no es una huella: vacio)
     404 → la web aun no tiene huella: vacio (la madrugada armaria; es «madrugada», no un error)
     otra cosa (red caida, 500, redireccion…) → error: «no se» */
export function respuestaDeHuella(estado, texto) {
  if (estado === 200) return { textoPublicado: typeof texto === 'string' && texto.length <= TOPE_TEXTO ? texto : '', errorRed: false };
  if (estado === 404) return { textoPublicado: '', errorRed: false };
  return { textoPublicado: '', errorRed: true };
}

/* El SHA-256 de un texto, en hexadecimal minusculas, con crypto.subtle (el mismo resultado que createHash de Node). */
export async function sha256Hex(texto, subtle) {
  if (!subtle || typeof subtle.digest !== 'function') throw new Error('sin crypto.subtle');
  const bytes = new TextEncoder().encode(String(texto));
  const resumen = new Uint8Array(await subtle.digest('SHA-256', bytes));
  let hex = '';
  for (const b of resumen) hex += b.toString(16).padStart(2, '0');
  return hex;
}

/* Todo junto. `pedirFilas()` → { ok: true, filas: { biblioteca:[{id,editado}], casas:[…], etapas:[…] } } | { error }
   `pedirHuella()` → { estado: <codigo HTTP>, texto } (o lanza si no hubo red). Devuelve 'ya' | 'madrugada' | 'nose'. */
export async function comprobarWeb({ pedirFilas, pedirHuella, subtle } = {}) {
  try {
    if (typeof pedirFilas !== 'function' || typeof pedirHuella !== 'function') return 'nose';
    /* A la vez: una sola espera. Cada una cuenta su propio fallo. */
    const [base, web] = await Promise.all([
      Promise.resolve().then(pedirFilas).catch(() => null),
      Promise.resolve().then(pedirHuella).catch(() => null)
    ]);
    if (!base || base.error || !base.filas || typeof base.filas !== 'object') return 'nose';
    if (!TABLAS.every((t) => Array.isArray(base.filas[t]))) return 'nose';
    if (!web) return 'nose';
    const { textoPublicado, errorRed } = respuestaDeHuella(web.estado, web.texto);
    if (errorRed) return 'nose';
    const huellaBase = await sha256Hex(huellaDeFilas(base.filas), subtle);
    return estadoDeWeb({ huellaBase, textoPublicado, errorRed: false });
  } catch (e) {
    return 'nose';
  }
}
