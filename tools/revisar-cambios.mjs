/* ¿Cambio algo de lo publicado desde el Taller? (R3: la web se arma sola cada madrugada, solo si algo cambio)

     node tools/revisar-cambios.mjs [https://sitio]

   Lo corre el job «revisar» de .github/workflows/astro.yml, solo en la tarea de la madrugada. Sin `npm install`:
   solo `fetch` y `crypto` de Node.
     1. pide a la base, con la clave PUBLICABLE, «id, editado» de las filas publicadas de biblioteca, casas y etapas
        (una peticion muy pequeña por tabla: no baja ningun archivo ni gasta el cupo de Supabase);
     2. calcula la huella con src/scripts/contenido/huella.js (la misma que escribe tools/traer-contenido.mjs);
     3. pide a la web la huella de la ultima compilacion: <sitio>/contenido.huella;
     4. escribe `cambiar=true` o `cambiar=false` en $GITHUB_OUTPUT (o en la consola, fuera de GitHub).

   REGLA DE SEGURIDAD: ante cualquier duda, ARMA. Error de red, 404, respuesta rara, base caida, sin variables, huella
   «-incompleta» → cambiar=true. Solo dice `false` si las dos huellas son identicas y completas.
   Este script NUNCA falla (sale con codigo 0 pase lo que pase): un fallo aqui no debe dejar la web sin armar.

   El sitio sale del primer argumento, de SITIO_URL o de `site` en astro.config.mjs (se lee como texto: importarlo
   correria toda la compilacion). NUNCA se imprimen claves ni direcciones: los avisos llevan solo el nombre de la tabla
   y el codigo de la respuesta. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TABLAS, huellaDeFilas, decidir } from '../src/scripts/contenido/huella.js';
import { limpiarUrl, revisarVariables } from '../src/scripts/portal/estado.js';

export { decidir };

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ESPERA_MS = 15000;     // cada peticion; una espera colgada no deja la revision parada
const TOPE_FILAS = 500;      // el mismo que tools/traer-contenido.mjs: si hay mas, las dos huellas ven las mismas filas
const TOPE_TEXTO = 200;      // una huella real mide 76 caracteres como mucho

/* La direccion del sitio: argumento, variable o `site` de astro.config.mjs. Solo https. */
export function sitioDe({ argumento, entorno = {}, configuracion = '' } = {}) {
  const deConfig = /\bsite:\s*['"]([^'"]+)['"]/.exec(configuracion);
  const crudo = String(argumento || entorno.SITIO_URL || (deConfig ? deConfig[1] : '')).trim().replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(crudo) ? crudo : '';
}

/* Una peticion con tope de tiempo (cubre tambien la lectura del cuerpo). Lanza si algo sale mal; el error que lanza
   NO lleva la direccion ni las cabeceras. */
async function pedir(fetchFn, url, opciones, esperaMs, leer) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), esperaMs);
  try {
    const r = await fetchFn(url, { ...opciones, signal: control.signal });
    if (!r || r.status !== 200) throw new Error('respuesta ' + (r ? r.status : 'vacia'));
    return await leer(r);
  } catch (e) {
    throw new Error(e && e.name === 'AbortError' ? 'tardo demasiado' : (e && e.message && /^respuesta /.test(e.message) ? e.message : 'fallo de red'));
  } finally {
    clearTimeout(reloj);
  }
}

/* Lo que se hace: devuelve { cambiar, motivo, huella }. `fetchFn` y `entorno` se pueden dar para probarlo sin red. */
export async function revisar({ entorno = process.env, fetchFn = globalThis.fetch, sitio = '', esperaMs = ESPERA_MS } = {}) {
  try {
    const url = limpiarUrl(entorno.PUBLIC_SUPABASE_URL || '');
    const clave = String(entorno.PUBLIC_SUPABASE_ANON_KEY || '').trim();
    const v = revisarVariables(url, clave);
    if (!v.ok || v.vacio) return { ...decidir({ errorRed: true }), motivo: 'sin variables de Supabase validas: se arma' };
    if (typeof fetchFn !== 'function') return decidir({ errorRed: true });
    if (!sitio) return { ...decidir({ errorRed: true }), motivo: 'no se sabe la direccion del sitio: se arma' };

    /* Solo `apikey`: una clave publicable (sb_publishable_) NO va en `Authorization: Bearer` (la documentacion de
       Supabase lo dice: se intentaria leer como JWT). Sin Authorization, PostgREST trata la peticion como anonima. */
    const cabeceras = { apikey: clave, Accept: 'application/json' };
    const filas = {};
    try {
      const listas = await Promise.all(TABLAS.map((t) => pedir(
        fetchFn,
        `${url}/rest/v1/${t}?select=id,editado&publicado=eq.true&order=orden.asc&limit=${TOPE_FILAS}`,
        { headers: cabeceras, cache: 'no-store' },
        esperaMs,
        async (r) => { const j = await r.json(); if (!Array.isArray(j)) throw new Error('respuesta rara'); return j; }
      ).catch((e) => { throw new Error(`${t}: ${e.message}`); })));
      TABLAS.forEach((t, i) => { filas[t] = listas[i]; });
    } catch (e) {
      return { ...decidir({ errorRed: true }), motivo: `la base no contesto bien (${e.message}): se arma` };
    }
    const huellaBase = crypto.createHash('sha256').update(huellaDeFilas(filas)).digest('hex');

    let textoPublicado = null;
    try {
      textoPublicado = await pedir(
        fetchFn,
        `${sitio}/contenido.huella?r=${Date.now()}`,
        { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } },
        esperaMs,
        async (r) => { const t = await r.text(); return t.length > TOPE_TEXTO ? null : t; }
      );
    } catch (e) {
      return { ...decidir({ huellaBase, errorRed: true }), motivo: `la web no dio su huella (${e.message}): se arma` };
    }
    return { ...decidir({ huellaBase, textoPublicado, errorRed: null }), huella: huellaBase };
  } catch (e) {
    return { ...decidir({ errorRed: true }), motivo: 'fallo inesperado al revisar: se arma' };
  }
}

/* `cambiar=true|false` donde GitHub lo espera; sin esa variable, por la consola */
export function escribirSalida(cambiar, entorno = process.env) {
  const linea = `cambiar=${cambiar ? 'true' : 'false'}`;
  const destino = entorno.GITHUB_OUTPUT;
  if (destino) {
    try { fs.appendFileSync(destino, linea + '\n'); return; } catch (e) { /* abajo: tambien por consola */ }
  }
  console.log(linea);
}

const esElPrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esElPrincipal) {
  let configuracion = '';
  try { configuracion = fs.readFileSync(path.join(raiz, 'astro.config.mjs'), 'utf8'); } catch (e) { /* sin config: se arma */ }
  const sitio = sitioDe({ argumento: process.argv[2], entorno: process.env, configuracion });
  const r = await revisar({ sitio });
  console.log(`[revisar-cambios] ${r.cambiar ? 'ARMAR' : 'NO ARMAR'}: ${r.motivo}`);
  escribirSalida(r.cambiar);
}
