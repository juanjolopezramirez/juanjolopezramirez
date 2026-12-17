/* Pruebas de «Actualizar la web» que se entiende (etapa E2). Sin dependencias y sin red:

     node tools/test-estado-web.mjs

   Cuatro cosas:
     1. la decision pura (src/scripts/contenido/estadoWeb.js): «ya esta» / «esta madrugada» / «no se»;
     2. que el navegador (crypto.subtle) y Node (crypto) dan la MISMA huella para las mismas filas, y que la decision
        de aqui coincide con la del armado de la madrugada (tools/revisar-cambios.mjs);
     3. los textos y el cableado: pasos numerados, un solo lugar de ajustes, el estado dentro de cada editor;
     4. la politica de contenido deja pedir /contenido.huella (connect-src 'self') y la casilla «comprobar» esta en llano.
   Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => fs.readFileSync(path.join(raiz, ruta), 'utf8');

const H = await cargar('src/scripts/contenido/huella.js');
const W = await cargar('src/scripts/contenido/estadoWeb.js');
const { AJUSTES } = await cargar('src/data/ajustes.js');
const { PORTAL_TEXTOS } = await cargar('src/data/portal/textos.js');
const { revisar } = await cargar('tools/revisar-cambios.mjs');
const { ponerPolitica } = await cargar('tools/politica-contenido.mjs');

let n = 0;
let mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e.message).split('\n')[0]); }
};
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

const T1 = '2026-12-14T10:00:00.123+00:00';
const T2 = '2026-12-15T08:30:00.000456+00:00';
const filas = () => ({
  biblioteca: [{ id: 'ahava', editado: T1 }, { id: 'jesus', editado: T2 }],
  casas: [{ id: 'radico', editado: T1 }],
  etapas: [{ id: 'e1', editado: T2 }]
});
const HASH = sha(H.huellaDeFilas(filas()));

/* ---- 1. La decision ----------------------------------------------------------------- */
await ok('huellas iguales y completas: «ya esta»', () => {
  assert.equal(W.estadoDeWeb({ huellaBase: HASH, textoPublicado: HASH + '\n' }), 'ya');
});
await ok('huellas distintas: «esta madrugada»', () => {
  assert.equal(W.estadoDeWeb({ huellaBase: HASH, textoPublicado: sha('otra') + '\n' }), 'madrugada');
});
await ok('la ultima armada quedo incompleta: «esta madrugada»', () => {
  assert.equal(W.estadoDeWeb({ huellaBase: HASH, textoPublicado: HASH + '-incompleta\n' }), 'madrugada');
});
await ok('la web no tiene huella (404, HTML, vacio, basura): «esta madrugada» (el armado tambien armaria)', () => {
  for (const t of ['', '<!doctype html><title>404</title>', 'hola', HASH + '\n' + HASH, null, undefined, 42]) {
    assert.equal(W.estadoDeWeb({ huellaBase: HASH, textoPublicado: t }), 'madrugada', String(t));
  }
});
await ok('error de red, o sin huella de la base: «no se»', () => {
  assert.equal(W.estadoDeWeb({ huellaBase: HASH, textoPublicado: HASH, errorRed: true }), 'nose');
  assert.equal(W.estadoDeWeb({ huellaBase: HASH, errorRed: new Error('x') }), 'nose');
  for (const h of ['', null, undefined, 'abc', HASH.toUpperCase(), HASH + 'a']) {
    assert.equal(W.estadoDeWeb({ huellaBase: h, textoPublicado: HASH }), 'nose', String(h));
  }
});
await ok('argumentos raros no lanzan', () => {
  for (const a of [undefined, null, 5, 'x', [], {}]) assert.equal(W.estadoDeWeb(a), 'nose');
});
await ok('respuesta de /contenido.huella: 200 da el texto, 404 es «sin huella», lo demas es error', () => {
  assert.deepEqual(W.respuestaDeHuella(200, HASH + '\n'), { textoPublicado: HASH + '\n', errorRed: false });
  assert.deepEqual(W.respuestaDeHuella(404, '<html>'), { textoPublicado: '', errorRed: false });
  for (const s of [0, 301, 403, 500, 503, undefined, null, '200']) assert.equal(W.respuestaDeHuella(s, 'x').errorRed, true, String(s));
  assert.equal(W.respuestaDeHuella(200, 'a'.repeat(5000)).textoPublicado, '');      // enorme: no es una huella
  assert.equal(W.respuestaDeHuella(200, 123).textoPublicado, '');
});

/* ---- 2. Misma huella en el navegador y en Node ---------------------------------------- */
await ok('sha256Hex (crypto.subtle) == createHash de Node, tambien con acentos y emojis', async () => {
  for (const t of ['', 'a', H.huellaDeFilas(filas()), 'ñandú 🦜 «x» — ü', 'x'.repeat(100000)]) {
    assert.equal(await W.sha256Hex(t, globalThis.crypto.subtle), sha(t));
  }
});
await ok('sha256Hex sin crypto.subtle (pagina sin https): lanza, y comprobarWeb dice «no se»', async () => {
  await assert.rejects(() => W.sha256Hex('x', undefined));
  const r = await W.comprobarWeb({ pedirFilas: async () => ({ ok: true, filas: filas() }), pedirHuella: async () => ({ estado: 200, texto: HASH }), subtle: undefined });
  assert.equal(r, 'nose');
});

const pedirFilasDe = (f) => async () => ({ ok: true, filas: f });
const pedirHuellaDe = (estado, texto) => async () => ({ estado, texto });
const subtle = globalThis.crypto.subtle;

await ok('comprobarWeb: la base y la web con las mismas filas: «ya»', async () => {
  assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(filas()), pedirHuella: pedirHuellaDe(200, HASH + '\n'), subtle }), 'ya');
});
await ok('comprobarWeb: las filas llegan con otro orden, con columnas de mas y los ids numericos: sigue «ya»', async () => {
  const f = filas();
  const revuelto = {
    etapas: f.etapas.map((x) => ({ ...x, extra: 1 })),
    casas: f.casas,
    biblioteca: [...f.biblioteca].reverse()
  };
  assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(revuelto), pedirHuella: pedirHuellaDe(200, HASH), subtle }), 'ya');
});
await ok('comprobarWeb: un «editado» nuevo o una fila de mas: «madrugada»', async () => {
  const a = filas(); a.biblioteca[0].editado = '2026-12-16T00:00:00+00:00';
  const b = filas(); b.casas.push({ id: 'nueva', editado: T1 });
  const c = filas(); c.etapas = [];
  for (const f of [a, b, c]) assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(f), pedirHuella: pedirHuellaDe(200, HASH), subtle }), 'madrugada');
});
await ok('comprobarWeb: la fecha en otro formato cae del lado seguro («madrugada»), nunca en «ya»', async () => {
  const f = filas(); f.biblioteca[0].editado = '2026-12-14T05:00:00.123-05:00';      // la misma hora, escrita distinto
  assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(f), pedirHuella: pedirHuellaDe(200, HASH), subtle }), 'madrugada');
});
await ok('comprobarWeb: /contenido.huella da 404: «madrugada»; 500 o red caida: «no se»', async () => {
  assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(filas()), pedirHuella: pedirHuellaDe(404, '<html>'), subtle }), 'madrugada');
  assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(filas()), pedirHuella: pedirHuellaDe(500, ''), subtle }), 'nose');
  assert.equal(await W.comprobarWeb({ pedirFilas: pedirFilasDe(filas()), pedirHuella: async () => { throw new TypeError('Failed to fetch'); }, subtle }), 'nose');
});
await ok('comprobarWeb: la base falla (error, lanza, filas raras): «no se»', async () => {
  const huella = pedirHuellaDe(200, HASH);
  assert.equal(await W.comprobarWeb({ pedirFilas: async () => ({ error: 'red' }), pedirHuella: huella, subtle }), 'nose');
  assert.equal(await W.comprobarWeb({ pedirFilas: async () => { throw new Error('boom'); }, pedirHuella: huella, subtle }), 'nose');
  assert.equal(await W.comprobarWeb({ pedirFilas: async () => ({ ok: true }), pedirHuella: huella, subtle }), 'nose');
  assert.equal(await W.comprobarWeb({ pedirFilas: async () => null, pedirHuella: huella, subtle }), 'nose');
  assert.equal(await W.comprobarWeb({ pedirFilas: async () => ({ ok: true, filas: { biblioteca: 'x', casas: [], etapas: [] } }), pedirHuella: huella, subtle }), 'nose');
});
await ok('comprobarWeb: sin funciones o sin nada: «no se», no lanza', async () => {
  assert.equal(await W.comprobarWeb({}), 'nose');
  assert.equal(await W.comprobarWeb(), 'nose');
});
await ok('comprobarWeb: las dos peticiones salen a la vez (una sola espera) y, si la base falla, es «no se»', async () => {
  let pedida = false;
  await W.comprobarWeb({ pedirFilas: async () => ({ error: 'red' }), pedirHuella: async () => { pedida = true; return { estado: 200, texto: HASH }; }, subtle });
  assert.equal(pedida, true);          // se piden a la vez (una sola espera); el resultado es «no se» igual
});

/* Paridad con el armado de la madrugada: para las mismas filas y la misma huella publicada, las dos dicen lo mismo. */
await ok('PARIDAD con tools/revisar-cambios.mjs: «ya» <=> cambiar=false, «madrugada» <=> cambiar=true', async () => {
  const URL_BASE = 'https://abcdefghijklmnopqrst.supabase.co';
  const ENTORNO = { PUBLIC_SUPABASE_URL: URL_BASE, PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_' + 'a'.repeat(30) };
  const SITIO = 'https://sitio.example';
  const casos = [
    { f: filas(), publicada: HASH + '\n' },
    { f: filas(), publicada: sha('otra') + '\n' },
    { f: filas(), publicada: HASH + '-incompleta\n' },
    { f: filas(), publicada: 'no es una huella' }
  ];
  for (const c of casos) {
    const fetchFn = async (url) => {
      const u = String(url);
      if (u.includes('/contenido.huella')) return { status: 200, text: async () => c.publicada };
      const tabla = /\/rest\/v1\/(\w+)\?/.exec(u)[1];
      return { status: 200, json: async () => c.f[tabla] };
    };
    const armado = await revisar({ entorno: ENTORNO, sitio: SITIO, fetchFn });
    const aqui = await W.comprobarWeb({ pedirFilas: pedirFilasDe(c.f), pedirHuella: pedirHuellaDe(200, c.publicada), subtle });
    assert.equal(aqui === 'ya', armado.cambiar === false, c.publicada.slice(0, 12));
    assert.equal(aqui === 'madrugada', armado.cambiar === true, c.publicada.slice(0, 12));
  }
});

/* ---- 3. Textos y cableado --------------------------------------------------------------- */
const tx = PORTAL_TEXTOS.es.panel.dev.actualizar;
await ok('los pasos: cinco, cortos, con el boton gris y el verde, sin pregunta doble', () => {
  assert.ok(Array.isArray(tx.pasos) && tx.pasos.length === 5, 'cinco pasos');
  assert.match(tx.pasos[0], /GitHub/);
  assert.match(tx.pasos[1], /gris/);
  assert.match(tx.pasos[1], /Run workflow/);
  assert.match(tx.pasos[2], /sin marcar/);
  assert.match(tx.pasos[3], /verde/);
  assert.match(tx.pasos[3], /Run workflow/);
  assert.match(tx.pasos[4], /círculo verde/);
  assert.match(tx.pasos[4], /recarga/);
  for (const p of tx.pasos) { assert.ok(p.length <= 90, p); assert.ok((p.match(/\?/g) || []).length <= 1, p); }
});
await ok('la linea de antes de los pasos dice que no hace falta y la hora sale del ajuste', () => {
  assert.match(tx.linea, /^No hace falta: la web se pone al día sola cada madrugada/);
  assert.ok(tx.linea.includes(AJUSTES.madrugada));
  assert.equal(AJUSTES.hora, 'hacia las 5:00');
  assert.equal(AJUSTES.madrugada, 'hacia las 5:00 (hora de Colombia)');
  assert.match(AJUSTES.madrugada, /Colombia/);
});
await ok('los tres estados dicen lo que se pidio, y «no se» no alarma', () => {
  const e = tx.estado;
  assert.equal(e.ya, 'Todo lo que publicaste ya está en la web.');
  assert.equal(e.madrugada, `Hay cambios que se verán esta madrugada, ${AJUSTES.hora}. Si los quieres ya, sigue los pasos.`);
  assert.equal(e.nose, 'No pude comprobarlo ahora.');
  assert.ok(!/[!]|error|falló|fallo/i.test(e.nose));
  assert.ok(e.cargando && !/[!]/.test(e.cargando));
});
await ok('el enlace de GitHub sale de un solo lugar (ajustes), y es el de siempre', () => {
  assert.equal(AJUSTES.armadoUrl, 'https://github.com/juanjolopezramirez/juanjolopezramirez/actions/workflows/astro.yml');
  const astro = leer('src/components/portal/dev/Actualizar.astro');
  assert.match(astro, /from '\.\.\/\.\.\/\.\.\/data\/ajustes\.js'/);
  assert.ok(!/https:\/\/github\.com/.test(astro.replace(/\/\*[\s\S]*?\*\//g, '')), 'el enlace no se repite en el componente');
  assert.match(astro, /href=\{AJUSTES\.armadoUrl\}/);
  assert.match(astro, /<ol\b/);
  assert.match(astro, /tx\.pasos\.map/);
  assert.match(astro, /data-estado-web/);
  assert.match(astro, /aria-live="polite"/);
  assert.match(astro, /rel="noopener noreferrer"/);
});
await ok('«hacia las 5:00 (hora de Colombia)» ya no esta escrito a mano en textos.js: sale de ajustes', () => {
  const t = leer('src/data/portal/textos.js');
  assert.ok(!/5:00/.test(t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')), 'sin «5:00» suelto');
  assert.match(t, /from '\.\.\/ajustes\.js'/);
  const dev = PORTAL_TEXTOS.es.panel.dev;
  for (const c of [dev.publicado, dev.despublicado]) assert.ok(c.includes(AJUSTES.madrugada), c);
  const dentro = JSON.stringify(PORTAL_TEXTOS.es).split(AJUSTES.madrugada).length - 1;
  assert.ok(dentro >= 7, 'las frases de siempre usan el ajuste: ' + dentro);
});
await ok('cada editor de Developer-Mode arma su estado una sola vez y lo refresca al recargar la lista', () => {
  const ed = leer('src/scripts/portal/panel/dev/EditorContenido.js');
  assert.match(ed, /import \{ EstadoWeb \} from '\.\/EstadoWeb\.js'/);
  assert.match(ed, /new EstadoWeb\(/);
  assert.match(ed, /this\.estadoWeb\.revisar\(\)/);
  const ui = leer('src/scripts/portal/panel/dev/EstadoWeb.js');
  assert.match(ui, /cache: 'no-store'/);
  assert.match(ui, /textContent/);
  assert.ok(!/innerHTML|eval\s*\(|localStorage|sessionStorage/.test(ui));
  assert.match(ui, /AJUSTES\.rutaHuella|rutaHuella/);
});
await ok('real.js lee «id, editado» publicados con el mismo orden y tope que el armado; demo.js no inventa nada', () => {
  const real = leer('src/scripts/portal/real.js');
  const trozo = real.slice(real.indexOf('filasPublicadas'));
  assert.match(trozo, /select\('id,editado'\)/);
  assert.match(trozo, /\.eq\('publicado', true\)/);
  assert.match(trozo, /order\('orden', \{ ascending: true \}\)/);
  assert.match(trozo, /\.limit\(500\)/);
  assert.match(trozo, /TABLAS/);
  assert.match(leer('src/scripts/portal/demo.js'), /filasPublicadas/);
  assert.match(leer('tools/traer-contenido.mjs'), /TOPE_FILAS\s*=\s*500|limit=\$\{TOPE/);
});

/* ---- 4. La CSP y la casilla del flujo ------------------------------------------------------------ */
await ok('la politica de contenido deja pedir /contenido.huella al mismo sitio (connect-src \'self\') y a Supabase', () => {
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>x</title></head><body></body></html>';
  const con = ponerPolitica(html, { supabase: 'https://abcdefghijklmnopqrst.supabase.co' });
  assert.match(con, /connect-src 'self' https:\/\/abcdefghijklmnopqrst\.supabase\.co wss:\/\//);
  const sin = ponerPolitica(html, {});
  assert.match(sin, /connect-src 'self'(;|")/);
});
await ok('la casilla «comprobar» del flujo se explica en llano y el flujo sigue igual', () => {
  const y = leer('.github/workflows/astro.yml');
  assert.match(y, /comprobar:\s*\n\s+description: 'Déjala sin marcar \(solo para pruebas\)'/);
  assert.match(y, /type: boolean\s*\n\s+default: false/);
  assert.match(y, /node tools\/test-estado-web\.mjs/);
  assert.ok(!/description: 'Solo comprobar/.test(y));
});

console.log(`\n${n} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
