/* Pruebas de la huella de lo publicado (R3: la web se arma sola cada madrugada, solo si algo cambio). Sin
   dependencias y sin red:

     node tools/test-huella.mjs

   Prueba dos cosas puras:
     · src/scripts/contenido/huella.js: de las filas publicadas (solo id y editado) sale un texto estable;
     · tools/revisar-cambios.mjs → decidir(): armar o no armar. Ante cualquier duda, ARMA.
   Y que el flujo de GitHub y traer-contenido.mjs estan cableados como se espera. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => fs.readFileSync(path.join(raiz, ruta), 'utf8');

const H = await cargar('src/scripts/contenido/huella.js');
const { decidir, revisar, sitioDe, escribirSalida } = await cargar('tools/revisar-cambios.mjs');

let n = 0;
let mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e.message).split('\n')[0]); }
};
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

const T1 = '2026-12-14T10:00:00.123+00:00';
const T2 = '2026-12-15T08:30:00.000456+00:00';
const base = () => ({
  biblioteca: [{ id: 'ahava', editado: T1 }, { id: 'jesus', editado: T2 }],
  casas: [{ id: 'radico', editado: T1 }],
  etapas: [{ id: 'e1', editado: T2 }, { id: 'e2', editado: T1 }]
});

/* ---- huellaDeFilas --------------------------------------------------------------- */
await ok('la huella es un texto JSON con las tres tablas, solo [id, editado], ordenadas por id', () => {
  const t = H.huellaDeFilas(base());
  assert.equal(typeof t, 'string');
  assert.deepEqual(JSON.parse(t), {
    biblioteca: [['ahava', T1], ['jesus', T2]],
    casas: [['radico', T1]],
    etapas: [['e1', T2], ['e2', T1]]
  });
  assert.equal(t.includes('\n'), false);
});
await ok('estable ante el orden de las filas', () => {
  const a = base();
  const b = { biblioteca: [...a.biblioteca].reverse(), casas: a.casas, etapas: [...a.etapas].reverse() };
  assert.equal(H.huellaDeFilas(a), H.huellaDeFilas(b));
});
await ok('estable ante el orden de las claves del objeto', () => {
  const a = { biblioteca: [{ id: 'x', editado: T1 }], casas: [], etapas: [] };
  const b = { etapas: [], casas: [], biblioteca: [{ editado: T1, id: 'x' }] };
  assert.equal(H.huellaDeFilas(a), H.huellaDeFilas(b));
});
await ok('cambia si cambia un «editado»', () => {
  const b = base();
  b.biblioteca[0].editado = '2026-12-16T00:00:00+00:00';
  assert.notEqual(H.huellaDeFilas(base()), H.huellaDeFilas(b));
});
await ok('cambia si se añade una fila', () => {
  const b = base();
  b.casas.push({ id: 'otra', editado: T1 });
  assert.notEqual(H.huellaDeFilas(base()), H.huellaDeFilas(b));
});
await ok('cambia si se quita una fila (por ejemplo, una despublicada)', () => {
  const b = base();
  b.etapas.pop();
  assert.notEqual(H.huellaDeFilas(base()), H.huellaDeFilas(b));
});
await ok('cambia si el mismo id pasa de una tabla a otra', () => {
  const a = { biblioteca: [{ id: 'x', editado: T1 }], casas: [], etapas: [] };
  const b = { biblioteca: [], casas: [{ id: 'x', editado: T1 }], etapas: [] };
  const c = { biblioteca: [], casas: [], etapas: [{ id: 'x', editado: T1 }] };
  const hs = [a, b, c].map(H.huellaDeFilas);
  assert.equal(new Set(hs).size, 3);
});
await ok('ignora los campos que no son id ni editado (el contenido no cuenta; el «editado» ya lo dice)', () => {
  const a = { biblioteca: [{ id: 'x', editado: T1, titulo: 'uno', orden: 1, pdf: { es: 'libros/x/es.pdf' } }], casas: [], etapas: [] };
  const b = { biblioteca: [{ id: 'x', editado: T1, titulo: 'otro', orden: 9, extra: true }], casas: [], etapas: [] };
  assert.equal(H.huellaDeFilas(a), H.huellaDeFilas(b));
});
await ok('entradas vacias o ausentes dan la misma huella y no rompen', () => {
  const vacia = H.huellaDeFilas({ biblioteca: [], casas: [], etapas: [] });
  assert.equal(vacia, '{"biblioteca":[],"casas":[],"etapas":[]}');
  for (const x of [undefined, null, {}, [], 'texto', 5, { biblioteca: null, casas: undefined, etapas: 'no' }]) {
    assert.equal(H.huellaDeFilas(x), vacia, String(x));
  }
  assert.equal(H.huellaDeFilas(), vacia);
});
await ok('filas sin id, nulas o raras se ignoran sin romper', () => {
  const sucio = {
    biblioteca: [null, undefined, 7, 'x', [], { editado: T1 }, { id: '', editado: T1 }, { id: null, editado: T1 }, { id: {}, editado: T1 }, { id: 'ok', editado: T1 }],
    casas: 'no es lista',
    etapas: [{ id: 'e', editado: T2 }]
  };
  assert.deepEqual(JSON.parse(H.huellaDeFilas(sucio)), { biblioteca: [['ok', T1]], casas: [], etapas: [['e', T2]] });
});
await ok('un «editado» ausente o raro no rompe: cuenta como vacio, pero la fila cuenta', () => {
  const a = { biblioteca: [{ id: 'x' }], casas: [], etapas: [] };
  const b = { biblioteca: [{ id: 'x', editado: null }], casas: [], etapas: [] };
  const c = { biblioteca: [{ id: 'x', editado: { a: 1 } }], casas: [], etapas: [] };
  assert.equal(H.huellaDeFilas(a), H.huellaDeFilas(b));
  assert.equal(H.huellaDeFilas(a), H.huellaDeFilas(c));
  assert.deepEqual(JSON.parse(H.huellaDeFilas(a)).biblioteca, [['x', '']]);
});
await ok('filas repetidas: el resultado es determinista, venga en el orden que venga', () => {
  const a = { biblioteca: [{ id: 'x', editado: T2 }, { id: 'x', editado: T1 }, { id: 'x', editado: T1 }], casas: [], etapas: [] };
  const b = { biblioteca: [{ id: 'x', editado: T1 }, { id: 'x', editado: T1 }, { id: 'x', editado: T2 }], casas: [], etapas: [] };
  assert.equal(H.huellaDeFilas(a), H.huellaDeFilas(b));
});
await ok('el orden no depende del idioma del equipo (ids con tildes y mayusculas)', () => {
  const ids = ['b', 'A', 'á', 'a', 'Z', 'ñ', '10', '9'];
  const a = H.huellaDeFilas({ biblioteca: ids.map((id) => ({ id, editado: T1 })), casas: [], etapas: [] });
  const b = H.huellaDeFilas({ biblioteca: [...ids].reverse().map((id) => ({ id, editado: T1 })), casas: [], etapas: [] });
  assert.equal(a, b);
  assert.deepEqual(JSON.parse(a).biblioteca.map((f) => f[0]), ['10', '9', 'A', 'Z', 'a', 'b', 'á', 'ñ']);
});
await ok('ids con emojis, comillas y signos de SQL no rompen el texto', () => {
  const ids = ['😀', '"; drop table x;--', "o'brien", '\\u0000', 'a\nb'];
  const t = H.huellaDeFilas({ biblioteca: ids.map((id) => ({ id, editado: T1 })), casas: [], etapas: [] });
  assert.equal(JSON.parse(t).biblioteca.length, ids.length);
});
await ok('un id numerico se acepta como texto; un id que no es texto ni numero finito se ignora', () => {
  const t = H.huellaDeFilas({ biblioteca: [{ id: 5, editado: T1 }, { id: NaN, editado: T1 }, { id: Infinity, editado: T1 }, { id: true, editado: T1 }], casas: [], etapas: [] });
  assert.deepEqual(JSON.parse(t).biblioteca, [['5', T1]]);
});
await ok('no cambia lo que recibe', () => {
  const a = base();
  const copia = JSON.stringify(a);
  H.huellaDeFilas(a);
  assert.equal(JSON.stringify(a), copia);
});
await ok('rendimiento: 10 000 filas en un instante', () => {
  const filas = Array.from({ length: 10000 }, (_, i) => ({ id: 'l' + ((i * 7919) % 10000), editado: T1 }));
  const t0 = Date.now();
  const t = H.huellaDeFilas({ biblioteca: filas, casas: [], etapas: [] });
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(JSON.parse(t).biblioteca.length, 10000);
});
await ok('normalizarEditado: usa el texto tal cual llega (sin adivinar fechas)', () => {
  assert.equal(H.normalizarEditado(T1), T1);
  assert.equal(H.normalizarEditado('  ' + T1 + '\n'), T1);
  assert.equal(H.normalizarEditado(null), '');
  assert.equal(H.normalizarEditado(undefined), '');
  assert.equal(H.normalizarEditado({}), '');
  assert.equal(H.normalizarEditado(12), '');
});

/* ---- etiqueta del archivo y su lectura --------------------------------------------- */
const HASH = sha(H.huellaDeFilas(base()));
await ok('etiquetaDeHuella: el hash solo, o con «-incompleta»', () => {
  assert.equal(H.etiquetaDeHuella(HASH, false), HASH);
  assert.equal(H.etiquetaDeHuella(HASH, true), HASH + '-incompleta');
  assert.equal(H.SUFIJO_INCOMPLETA, '-incompleta');
});
await ok('leerEtiqueta: lee lo que escribe etiquetaDeHuella, con o sin salto de linea', () => {
  assert.deepEqual(H.leerEtiqueta(HASH), { hash: HASH, incompleta: false });
  assert.deepEqual(H.leerEtiqueta(HASH + '\n'), { hash: HASH, incompleta: false });
  assert.deepEqual(H.leerEtiqueta('  ' + HASH + '-incompleta\r\n'), { hash: HASH, incompleta: true });
});
await ok('leerEtiqueta: lo que no es una huella da null (una pagina 404, vacio, dos lineas, mayusculas, largo raro)', () => {
  for (const x of [null, undefined, 5, {}, '', '   ', '<!DOCTYPE html><html>404</html>', 'Not Found', HASH.slice(1), HASH + 'a', HASH.toUpperCase(), HASH + '\n' + HASH, HASH + '-otra', HASH + '-incompleta-incompleta', 'g'.repeat(64)]) {
    assert.equal(H.leerEtiqueta(x), null, String(x).slice(0, 30));
  }
});

/* ---- decidir(): armar o no ------------------------------------------------------- */
const ARMAR = (r) => assert.equal(r.cambiar, true, JSON.stringify(r));
await ok('decidir: dos huellas identicas → NO armar (el unico caso en que no se arma)', () => {
  const r = decidir({ huellaBase: HASH, textoPublicado: HASH + '\n', errorRed: null });
  assert.equal(r.cambiar, false);
  assert.equal(typeof r.motivo, 'string');
  assert.ok(r.motivo.length > 0);
});
await ok('decidir: huellas distintas → armar', () => {
  ARMAR(decidir({ huellaBase: HASH, textoPublicado: sha('otra'), errorRed: null }));
});
await ok('decidir: la publicada termina en «-incompleta» → armar, aunque el hash coincida', () => {
  ARMAR(decidir({ huellaBase: HASH, textoPublicado: HASH + '-incompleta', errorRed: null }));
});
await ok('decidir: error de red (de cualquier tipo) → armar', () => {
  for (const e of [new Error('boom'), 'timeout', true, 1, { name: 'AbortError' }]) {
    ARMAR(decidir({ huellaBase: HASH, textoPublicado: HASH, errorRed: e }));
  }
});
await ok('decidir: sin huella publicada (404, vacio, HTML, indefinido) → armar', () => {
  for (const t of [undefined, null, '', '   \n', '<html>404 Not Found</html>', 'File not found', 404, {}]) {
    ARMAR(decidir({ huellaBase: HASH, textoPublicado: t, errorRed: null }));
  }
});
await ok('decidir: la base no dio huella (caida, sin variables, rara) → armar', () => {
  for (const b of [undefined, null, '', 'abc', 5, {}, HASH.toUpperCase(), HASH + 'x']) {
    ARMAR(decidir({ huellaBase: b, textoPublicado: HASH, errorRed: null }));
  }
});
await ok('decidir: sin argumentos, o con null, no rompe y arma', () => {
  ARMAR(decidir());
  ARMAR(decidir({}));
  ARMAR(decidir(null));
});
await ok('decidir: dos «huellas» iguales pero que no son hash (basura igual) → armar', () => {
  ARMAR(decidir({ huellaBase: 'xxxx', textoPublicado: 'xxxx', errorRed: null }));
});
await ok('decidir: nunca imprime ni devuelve claves (el motivo es una frase fija)', () => {
  const clave = 'sb_publishable_ABCDEFGHIJKLMNOP';
  const r = decidir({ huellaBase: HASH, textoPublicado: HASH, errorRed: new Error('fallo con ' + clave) });
  assert.equal(r.motivo.includes(clave), false);
});

/* ---- revisar(): el flujo completo con un fetch de mentira --------------------------- */
const URL_SB = 'https://abcdefghij.supabase.co';
const CLAVE = 'sb_publishable_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6';
const ENTORNO = { PUBLIC_SUPABASE_URL: URL_SB, PUBLIC_SUPABASE_ANON_KEY: CLAVE };
const SITIO = 'https://ejemplo.test';
const resp = (cuerpo, status = 200) => ({ status, json: async () => cuerpo, text: async () => (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) });
/* La base de mentira: contesta las tres tablas con lo de `base()` y la web con `texto` */
function mentira({ texto, estadoWeb = 200, tabla = {}, llamadas = [] } = {}) {
  const b = base();
  return async (url, op) => {
    llamadas.push({ url, op });
    if (url.startsWith(SITIO)) {
      if (estadoWeb === 'cae') throw new TypeError('fetch failed');
      return resp(texto, estadoWeb);
    }
    const t = /\/rest\/v1\/(\w+)\?/.exec(url)[1];
    if (tabla[t] === 'cae') throw new TypeError('fetch failed ' + CLAVE);
    if (tabla[t]) return resp(tabla[t].cuerpo, tabla[t].status);
    return resp(b[t]);
  };
}
await ok('revisar: todo igual → no arma, y pide a la base solo id,editado de lo publicado con la clave en las cabeceras', async () => {
  const llamadas = [];
  const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: mentira({ texto: HASH + '\n', llamadas }) });
  assert.equal(r.cambiar, false, r.motivo);
  assert.equal(llamadas.length, 4);
  const aBase = llamadas.filter((l) => l.url.startsWith(URL_SB));
  assert.equal(aBase.length, 3);
  for (const l of aBase) {
    assert.match(l.url, /^https:\/\/abcdefghij\.supabase\.co\/rest\/v1\/(biblioteca|casas|etapas)\?select=id,editado&publicado=eq\.true/);
    assert.equal(l.op.headers.apikey, CLAVE);
    assert.equal(l.op.headers.Authorization, undefined);
    assert.ok(l.op.signal, 'lleva tope de tiempo');
  }
  const web = llamadas.find((l) => l.url.startsWith(SITIO));
  assert.match(web.url, /^https:\/\/ejemplo\.test\/contenido\.huella\?r=\d+$/);
  assert.equal(web.op.cache, 'no-store');
});
await ok('revisar: la base cambio → arma', async () => {
  const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: mentira({ texto: sha('vieja') }) });
  assert.equal(r.cambiar, true);
});
await ok('revisar: la web dice «-incompleta» → arma', async () => {
  const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: mentira({ texto: HASH + '-incompleta' }) });
  assert.equal(r.cambiar, true);
});
await ok('revisar: 404, pagina HTML, texto enorme o red caida en la web → arma', async () => {
  for (const o of [{ texto: 'x', estadoWeb: 404 }, { texto: '<html>' + 'a'.repeat(50) + '</html>' }, { texto: 'a'.repeat(5000) }, { texto: HASH, estadoWeb: 'cae' }, { texto: HASH, estadoWeb: 500 }]) {
    const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: mentira(o) });
    assert.equal(r.cambiar, true, JSON.stringify(o).slice(0, 40));
  }
});
await ok('revisar: base caida, 5xx, 401, respuesta que no es lista → arma, y el aviso no lleva la clave ni la direccion', async () => {
  for (const tabla of [{ casas: 'cae' }, { etapas: { status: 503, cuerpo: [] } }, { biblioteca: { status: 401, cuerpo: [] } }, { biblioteca: { status: 200, cuerpo: { message: 'x' } } }]) {
    const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: mentira({ texto: HASH, tabla }) });
    assert.equal(r.cambiar, true);
    assert.ok(!r.motivo.includes(CLAVE) && !r.motivo.includes(URL_SB) && !r.motivo.includes(SITIO), r.motivo);
  }
});
await ok('revisar: sin variables, con la URL sola, o con una clave SECRETA → arma sin pedir nada', async () => {
  for (const e of [{}, { PUBLIC_SUPABASE_URL: URL_SB }, { PUBLIC_SUPABASE_ANON_KEY: CLAVE }, { ...ENTORNO, PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_' + 'x'.repeat(30) }, { PUBLIC_SUPABASE_URL: 'http://raro.test', PUBLIC_SUPABASE_ANON_KEY: CLAVE }]) {
    const llamadas = [];
    const r = await revisar({ entorno: e, sitio: SITIO, fetchFn: mentira({ texto: HASH, llamadas }) });
    assert.equal(r.cambiar, true);
    assert.equal(llamadas.length, 0);
  }
});
await ok('revisar: sin sitio o sin fetch → arma', async () => {
  assert.equal((await revisar({ entorno: ENTORNO, sitio: '', fetchFn: mentira({ texto: HASH }) })).cambiar, true);
  assert.equal((await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: null })).cambiar, true);
});
await ok('revisar: una peticion colgada se corta por tiempo y arma', async () => {
  const cuelga = (url, op) => new Promise((_, no) => op.signal.addEventListener('abort', () => no(Object.assign(new Error('abort'), { name: 'AbortError' }))));
  const t0 = Date.now();
  const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: cuelga, esperaMs: 50 });
  assert.equal(r.cambiar, true);
  assert.ok(Date.now() - t0 < 2000);
  assert.match(r.motivo, /tardo demasiado/);
});
await ok('revisar: un fallo inesperado (json que revienta) no lanza: arma', async () => {
  const rota = async (url) => ({ status: 200, json: async () => { throw new SyntaxError('mal'); }, text: async () => { throw new Error('mal'); } });
  const r = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn: rota });
  assert.equal(r.cambiar, true);
});
await ok('sitioDe: argumento, variable o `site` del config; solo https; nada raro', () => {
  assert.equal(sitioDe({ argumento: 'https://a.test/' }), 'https://a.test');
  assert.equal(sitioDe({ entorno: { SITIO_URL: 'https://b.test' } }), 'https://b.test');
  assert.equal(sitioDe({ configuracion: "export default defineConfig({\n  site: 'https://c.test',\n})" }), 'https://c.test');
  assert.equal(sitioDe({ argumento: 'https://a.test', configuracion: "site: 'https://c.test'" }), 'https://a.test');
  for (const malo of ['http://a.test', 'javascript:alert(1)', 'https://a.test/ruta?x=1', 'https://usuario:clave@a.test', '']) assert.equal(sitioDe({ argumento: malo }), '', malo);
  assert.equal(sitioDe(), '');
});
await ok('el astro.config.mjs de verdad trae un `site` que sitioDe entiende', () => {
  assert.match(sitioDe({ configuracion: leer('astro.config.mjs') }), /^https:\/\/[a-z0-9.-]+$/);
});
await ok('escribirSalida: va a $GITHUB_OUTPUT si existe, y por consola si no', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'huella-'));
  const archivo = path.join(dir, 'salida');
  try {
    escribirSalida(true, { GITHUB_OUTPUT: archivo });
    escribirSalida(false, { GITHUB_OUTPUT: archivo });
    assert.equal(fs.readFileSync(archivo, 'utf8'), 'cambiar=true\ncambiar=false\n');
    const viejo = console.log; const vistos = [];
    console.log = (x) => vistos.push(x);
    try { escribirSalida(true, {}); escribirSalida(true, { GITHUB_OUTPUT: path.join(dir, 'no', 'existe', 'salida') }); } finally { console.log = viejo; }
    assert.deepEqual(vistos, ['cambiar=true', 'cambiar=true']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
await ok('el script de verdad, sin variables, termina con codigo 0 y escribe cambiar=true', async () => {
  const { spawnSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'huella-'));
  const archivo = path.join(dir, 'salida');
  try {
    const entorno = { ...process.env, GITHUB_OUTPUT: archivo };
    delete entorno.PUBLIC_SUPABASE_URL; delete entorno.PUBLIC_SUPABASE_ANON_KEY;
    const r = spawnSync(process.execPath, [path.join(raiz, 'tools', 'revisar-cambios.mjs')], { env: entorno, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readFileSync(archivo, 'utf8'), 'cambiar=true\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ---- Cableado: lo que no se puede probar sin GitHub, se lee del archivo ---------- */
await ok('traer-contenido.mjs escribe public/contenido.huella con la huella de lo que leyo y «-incompleta» solo si un archivo fallo de paso (red)', () => {
  const t = leer('tools/traer-contenido.mjs');
  assert.match(t, /contenido\.huella/);
  assert.match(t, /huella\.js/);
  assert.match(t, /etiquetaDeHuella/);
  assert.match(t, /huellaDeFilas\(datos\)/);
  assert.match(t, /createHash\('sha256'\)/);
  assert.match(t, /const incompleta = fallosDePaso > 0;/);
  /* solo la descarga (red, espera, Storage) cuenta como «de paso»; las reglas (tamano, formato, ruta) no */
  assert.match(t, /catch \(e\) \{ throw dePaso\(/);
  assert.match(t, /if \(error \|\| !data\) throw dePaso\(/);
  assert.match(t, /if \(e && e\.dePaso\) fallosDePaso \+= 1;/);
  assert.equal((t.match(/throw dePaso\(/g) || []).length, 2);
});
await ok('public/contenido.huella no se sube al repositorio', () => {
  assert.ok(leer('.gitignore').split(/\r?\n/).map((l) => l.trim()).includes('public/contenido.huella'));
});
await ok('revisar-cambios.mjs: solo fetch y crypto nativos, tope de tiempo, sin imprimir claves', () => {
  const t = leer('tools/revisar-cambios.mjs');
  assert.match(t, /AbortController/);
  assert.match(t, /no-store/);
  assert.match(t, /GITHUB_OUTPUT/);
  assert.match(t, /publicado=eq\.true/);
  assert.ok(!/from '@supabase|require\(/.test(t));
  assert.ok(!/console\.(log|error|warn)\([^)]*\b(clave|key|apikey)\b/i.test(t.replace(/\/\*[\s\S]*?\*\//g, '')));
});
await ok('astro.yml: cron de las 10:00 UTC, job revisar y build/deploy encadenados', () => {
  const y = leer('.github/workflows/astro.yml');
  assert.match(y, /schedule:\s*\n\s*- cron: '0 10 \* \* \*'/);
  assert.match(y, /\n  revisar:\n/);
  assert.match(y, /needs\.revisar\.outputs\.cambiar != 'false'/);
  assert.match(y, /\n    needs: build\n/);
  assert.match(y, /node tools\/test-huella\.mjs/);
  assert.match(y, /node tools\/revisar-cambios\.mjs/);
  /* con push o con el boton, se arma siempre y sin consultar nada */
  assert.match(y, /github\.event_name/);
});

console.log(`\n${n} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
