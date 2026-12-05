/* LA FUNCION DE BORDE `vista`, EJECUTADA DE VERDAD (sin Deno ni Supabase): se carga supabase/functions/vista/index.ts tal
   cual, con un `Deno` de mentira y un cliente de Supabase de mentira que guarda las filas en memoria. Se comprueba lo
   que importa: que TODO fallo da la MISMA respuesta (cuerpo, codigo y cabeceras), que un enlace bueno entrega el libro y
   cuenta UNA visita, y que renovar las direcciones no cuenta otra.
     node tools/test-vista.mjs     (tambien lo corre tools/test-taller.mjs) */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { huella } from '../src/scripts/contenido/taller/Enlaces.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* `npm:@supabase/supabase-js@…` → el cliente de mentira */
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, n) {
  if (s.startsWith('npm:@supabase/supabase-js')) return { url: 'data:text/javascript,' + encodeURIComponent('export const createClient = (...a) => globalThis.__crearCliente(...a);'), shortCircuit: true };
  return n(s, c);
}`));

const bd = { enlaces: [], firma: 'bien', actualizaciones: [], consultas: [], rpcs: [], reloj: () => Date.now() };
globalThis.__bd = bd;
globalThis.__crearCliente = () => ({
  from(tabla) {
    const q = { tabla, filtros: {}, accion: 'select', orden: [] };
    const api = {
      select(c) { q.cols = c; return api; },
      update(v) { q.accion = 'update'; q.valores = v; return api; },
      eq(k, v) { q.filtros[k] = v; return api; },
      order(k, o) { q.orden.push([k, o]); return api; },
      gt(k, v) { q.mayor = [k, v]; return api; },
      limit() { return api; },
      async rpc() { return null; },
      async maybeSingle() {
        bd.consultas.push({ tabla, filtros: { ...q.filtros }, cols: q.cols });
        if (bd.error) return { data: null, error: { message: 'boom' } };
        /* v3 (022): las ediciones de un libro, para el enlace fijo; la mas nueva primero */
        if (tabla === 'taller_ediciones') {
          const sube = q.orden.length && q.orden[0][1] && q.orden[0][1].ascending === true;
          const filas = (bd.ediciones || []).filter((e) => Object.entries(q.filtros).every(([k, v]) => e[k] === v))
            .filter((e) => !q.mayor || e[q.mayor[0]] > q.mayor[1])
            .sort((a, b) => (a.creado < b.creado ? 1 : -1) * (sube ? -1 : 1));
          return { data: filas[0] || null, error: null };
        }
        /* una base sin 022 (o deshecha con 922) no tiene obra_id: 42703, como PostgREST */
        if (bd.sin022 && /obra_id/.test(q.cols || '')) return { data: null, error: { code: '42703', message: 'column taller_enlaces.obra_id does not exist' } };
        const f = bd.enlaces.find((e) => e.hash === q.filtros.hash);
        return { data: f ? { id: f.id, revocado: f.revocado, vence: f.vence, ...(f.obra_id ? { obra_id: f.obra_id } : {}), taller_ediciones: f.edicion } : null, error: null };
      },
      then(ok, mal) {
        if (q.accion === 'update') {
          const f = bd.enlaces.find((e) => e.id === q.filtros.id && e.vistas === q.filtros.vistas);
          bd.actualizaciones.push({ ...q.valores });
          if (f) { f.vistas = q.valores.vistas; f.ultima = q.valores.ultima_vista; }
        }
        return Promise.resolve({ data: null, error: null }).then(ok, mal);
      }
    };
    return api;
  },
  async rpc(nombre, args) {
    bd.rpcs.push({ nombre, args });
    const f = bd.enlaces.find((e) => e.id === args.p_enlace);
    /* como la funcion de 013: una por minuto y enlace */
    if (nombre === 'taller_contar_vista' && f && (!f.ultima || f.ultima < bd.reloj() - 60000)) { f.vistas += 1; f.ultima = bd.reloj(); }
    return { data: null, error: null };
  },
  storage: {
    from: (cajon) => ({
      async createSignedUrls(rutas, segundos) {
        bd.firmadas = { cajon, rutas, segundos };
        if (bd.firma === 'falla') return { data: null, error: { message: 'x' } };
        return { data: rutas.map((p, i) => ({ path: p, signedUrl: bd.firma === 'una-mala' && i === 1 ? null : `https://x.supabase.co/storage/v1/object/sign/${cajon}/${p}?token=t`, error: bd.firma === 'una-mala' && i === 1 ? { message: 'no' } : null })), error: null };
      }
    })
  }
});
let manejador = null;
globalThis.Deno = {
  env: { get: (k) => ({ SUPABASE_URL: 'https://x.supabase.co', ['SUPABASE_SERVICE_' + 'ROLE_KEY']: 'llave-de-mentira-del-entorno' }[k]) },
  serve: (h) => { manejador = h; }
};
await import(pathToFileURL(path.join(raiz, 'supabase/functions/vista/index.ts')).href);

const SITIO = 'https://juanjolopezramirez.com';
const OBRA = '0123abcd-0123-4abc-8abc-0123456789ab', ED = 'fedc0123-0123-4abc-8abc-0123456789ab';
const edicion = (x = {}) => ({ titulo: 'Mi libro', idioma: 'es', paginas: 3, ratio: '0.7048', blando: true, carpeta: `taller/${OBRA}/ediciones/${ED}/`, hojas: [{ text: 'a' }, { text: 'b', links: [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1, page: 0 }] }, { text: 'c' }], ...x });
const ahora = Date.now();
async function enlace(token, x = {}) {
  const h = await huella(token);
  const f = { id: crypto.randomUUID(), hash: h.bytea, revocado: false, vence: new Date(ahora + 864e5).toISOString(), vistas: 0, edicion: edicion(), ...x };
  bd.enlaces.push(f);
  return f;
}
let ipN = 0;
const pedir = (cuerpo, { metodo = 'POST', origen = SITIO, crudo, ip } = {}) => manejador(new Request('https://x.supabase.co/functions/v1/vista', {
  method: metodo, headers: { origin: origen, 'content-type': 'application/json', 'x-forwarded-for': ip || `10.0.${Math.floor(++ipN / 250)}.${ipN % 250}` }, ...(metodo === 'GET' || metodo === 'OPTIONS' ? {} : { body: crudo !== undefined ? crudo : JSON.stringify(cuerpo) })
}));
const forma = async (r) => ({ status: r.status, cuerpo: await r.text(), cabeceras: [...r.headers.entries()].sort().map(([k, v]) => `${k}: ${v}`).join('|') });

let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
console.log('la funcion de borde `vista`, ejecutada');
const TOKEN = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
const buena = await enlace(TOKEN);

await ok('un enlace bueno entrega el libro, firma las dos medidas por diez minutos y cuenta una visita', async () => {
  const r = await pedir({ k: TOKEN });
  assert.equal(r.status, 200);
  const j = JSON.parse(await r.text());
  assert.deepEqual(Object.keys(j).sort(), ['blando', 'hojas', 'idioma', 'paginas', 'ratio', 'segundos', 'titulo', 'urls']);
  assert.equal(j.titulo, 'Mi libro');
  assert.equal(j.ratio, 0.7048);
  assert.equal(j.urls.w900.length, 3);
  assert.equal(j.urls.w1600.length, 3);
  assert.ok(j.urls.w900[0].includes(`/taller/${OBRA}/ediciones/${ED}/p001-900.webp?token=`));
  assert.ok(j.urls.w1600[2].includes('/p003-1600.webp?'));
  assert.equal(bd.firmadas.cajon, 'taller');
  assert.equal(bd.firmadas.segundos, 300, 'v3: cinco minutos (el lector renueva cada cuatro)');
  assert.equal(bd.firmadas.rutas.length, 6);
  assert.ok(bd.firmadas.rutas.every((x) => !x.startsWith('taller/')), 'el cajon se llama taller: su nombre no va en la ruta');
  assert.equal(buena.vistas, 1);
  assert.equal(bd.rpcs.at(-1).nombre, 'taller_contar_vista');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(r.headers.get('access-control-allow-origin'), SITIO);
  /* se busco por la huella, nunca por el secreto */
  const h = await huella(TOKEN);
  assert.equal(bd.consultas.at(-1).filtros.hash, h.bytea);
  assert.ok(!JSON.stringify(bd.consultas).includes(TOKEN));
});
await ok('las hojas llegan tal cual: el numero impreso de cada pagina (folio) viaja con ellas', async () => {
  const k = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 3) & 255)).toString('base64url');
  const hojas = [{ text: 'tapa' }, { text: 'uno', folio: 1 }, { text: 'dos', folio: 2, links: [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1, page: 1 }] }];
  await enlace(k, { edicion: edicion({ hojas }) });
  const r = await pedir({ k });
  assert.equal(r.status, 200);
  const j = JSON.parse(await r.text());
  assert.deepEqual(j.hojas, hojas);
  assert.equal(j.idioma, 'es');
  const N = await import('../supabase/functions/vista/nucleo.js');
  assert.deepEqual(JSON.parse(N.cuerpoBueno(edicion({ hojas }), { 900: [], 1600: [] })).hojas[2].folio, 2);
});
await ok('016: la ficha de la edicion se pide, se limpia y se entrega; sin ficha, la respuesta es la de antes', async () => {
  const k = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => (i * 13 + 5) & 255)).toString('base64url');
  const ficha = { resumen: 'Un libro.\r\nPara leer\u0007 despacio.', tema: ' Amor ', claves: ['Uno', '', 'Dos', 3], para_quien: 'Quien\nquiera', otra: 'x', __proto__: { mala: 1 } };
  await enlace(k, { edicion: edicion({ ficha }) });
  const r = await pedir({ k });
  assert.equal(r.status, 200);
  const j = JSON.parse(await r.text());
  assert.deepEqual(j.ficha, { resumen: 'Un libro.\nPara leer despacio.', tema: 'Amor', claves: ['Uno', 'Dos'], para_quien: 'Quien quiera' });
  const vacia = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => (i * 17 + 9) & 255)).toString('base64url');
  await enlace(vacia, { edicion: edicion({ ficha: { tema: '   ', claves: [] } }) });
  const v = JSON.parse(await (await pedir({ k: vacia })).text());
  assert.ok(!('ficha' in v), 'una ficha que no dice nada no viaja');
  const N = await import('../supabase/functions/vista/nucleo.js');
  for (const raro of [null, undefined, 'texto', 42, ['a'], { resumen: 7, claves: 'no' }]) assert.ok(!('ficha' in JSON.parse(N.cuerpoBueno(edicion({ ficha: raro }), { 900: [], 1600: [] }))), String(raro));
  assert.equal(N.fichaLimpia({ tema: 'x'.repeat(200) }).tema.length, 60);
  assert.equal(N.fichaLimpia({ claves: Array(9).fill('a') }).claves.length, 5);
});
await ok('renovar las direcciones no cuenta otra visita', async () => {
  const antes = buena.vistas;
  const r = await pedir({ k: TOKEN, renovar: true });
  assert.equal(r.status, 200);
  assert.equal(buena.vistas, antes);
  assert.equal((await pedir({ k: TOKEN })).status, 200);
  assert.equal(buena.vistas, antes, 'otra apertura dentro del minuto no cuenta: la cuenta es aproximada');
  buena.ultima = Date.now() - 61000;
  assert.equal((await pedir({ k: TOKEN })).status, 200);
  assert.equal(buena.vistas, antes + 1);
});
await ok('TODO fallo da la misma respuesta: mismo codigo, mismo cuerpo, mismas cabeceras', async () => {
  const t = (n) => Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + n) & 255)).toString('base64url');
  const apagado = t(1), vencido = t(2), sinEdicion = t(3), carpetaMala = t(4), conBorde = t(5);
  await enlace(apagado, { revocado: true });
  await enlace(vencido, { vence: new Date(ahora - 1000).toISOString() });
  await enlace(sinEdicion, { edicion: null });
  await enlace(carpetaMala, { edicion: edicion({ carpeta: 'taller/../otra/' }) });
  await enlace(conBorde, { vence: new Date(ahora).toISOString() });
  const casos = {
    desconocido: () => pedir({ k: t(99) }), apagado: () => pedir({ k: apagado }), vencido: () => pedir({ k: vencido }), sinEdicion: () => pedir({ k: sinEdicion }),
    carpetaMala: () => pedir({ k: carpetaMala }), corto: () => pedir({ k: 'abc' }), vacio: () => pedir({ k: '' }), sinK: () => pedir({}), kNumero: () => pedir({ k: 42 }),
    kLista: () => pedir({ k: [TOKEN] }), kObjeto: () => pedir({ k: { toString: 1 } }), otraForma: () => pedir({ k: `${TOKEN.slice(0, 42)}B` }), conEspacios: () => pedir({ k: ` ${TOKEN}` }),
    noJson: () => pedir(null, { crudo: 'k=' + TOKEN }), jsonVacio: () => pedir(null, { crudo: '' }), jsonNulo: () => pedir(null, { crudo: 'null' }), jsonLista: () => pedir(null, { crudo: '[1]' }),
    enorme: () => pedir({ k: TOKEN, basura: 'x'.repeat(2000) }), get: () => pedir(null, { metodo: 'GET' }), put: () => pedir({ k: TOKEN }, { metodo: 'PUT' }), delete: () => pedir({ k: TOKEN }, { metodo: 'DELETE' })
  };
  const formas = {};
  for (const [k, f] of Object.entries(casos)) formas[k] = await forma(await f());
  const unica = formas.desconocido;
  assert.equal(unica.status, 404);
  assert.deepEqual(JSON.parse(unica.cuerpo), { error: 'Este enlace ya no abre' });
  for (const [k, x] of Object.entries(formas)) assert.deepEqual(x, unica, k);
  /* y la visita del enlace bueno no se tocó por nada de lo anterior */
  const consultasAntes = bd.consultas.length;
  await pedir({ k: 'abc' }); await pedir({ k: [TOKEN] }); await pedir(null, { metodo: 'GET' });
  assert.equal(bd.consultas.length, consultasAntes, 'lo que no es un token ni llega a la base');
});
await ok('si la firma de las imagenes falla, es el mismo fallo y no cuenta visita', async () => {
  const n = (await enlace(Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => 200 - i)).toString('base64url')));
  const k = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => 200 - i)).toString('base64url');
  const desconocido = await forma(await pedir({ k: 'A'.repeat(43) }));
  for (const modo of ['falla', 'una-mala']) {
    bd.firma = modo;
    assert.deepEqual(await forma(await pedir({ k })), desconocido, modo);
    assert.equal(n.vistas, 0, modo);
  }
  bd.firma = 'bien';
  bd.error = true;
  assert.deepEqual(await forma(await pedir({ k })), desconocido, 'la base falla');
  bd.error = false;
  assert.equal((await pedir({ k })).status, 200);
});
await ok('limite por IP: pasado ~30 por minuto, el mismo 404; renovar tiene su propia cuenta', async () => {
  const desconocido = await forma(await pedir({ k: 'A'.repeat(43) }, { ip: '203.0.113.9' }));
  /* 1 ya se uso arriba: quedan 29 buenas */
  for (let i = 0; i < 29; i++) assert.equal((await pedir({ k: TOKEN }, { ip: '203.0.113.9' })).status, 200, `peticion ${i + 2}`);
  assert.deepEqual(await forma(await pedir({ k: TOKEN }, { ip: '203.0.113.9' })), desconocido, 'la 31 es el mismo 404');
  assert.equal((await pedir({ k: TOKEN, renovar: true }, { ip: '203.0.113.9' })).status, 200, 'renovar tiene su cubo aparte');
  assert.equal((await pedir({ k: TOKEN }, { ip: '203.0.113.10' })).status, 200, 'otra IP, otra cuenta');
  const N3 = await import('../supabase/functions/vista/nucleo.js');
  const l = N3.crearLimitador(2, 1000);
  assert.deepEqual([l('a', 0), l('a', 1), l('a', 2), l('b', 2), l('a', 1001)], [true, true, false, true, true]);
  /* nunca la PRIMERA de x-forwarded-for (la escribe quien pregunta): cf-connecting-ip, o la ULTIMA */
  assert.equal(N3.ipDe(new Headers({ 'x-forwarded-for': ' 1.2.3.4 , 5.6.7.8' })), '5.6.7.8');
  assert.equal(N3.ipDe(new Headers({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8', 'cf-connecting-ip': ' 9.9.9.9 ' })), '9.9.9.9');
  assert.equal(N3.ipDe(new Headers({ 'x-forwarded-for': ' , ' })), 'sin-ip');
  assert.equal(N3.ipDe(new Headers()), 'sin-ip');
  /* cambiar la primera de x-forwarded-for en cada pedido no salta el freno */
  const desconocido2 = await forma(await pedir({ k: 'A'.repeat(43) }, { ip: '203.0.113.50' }));
  for (let i = 0; i < 29; i++) await pedir({ k: TOKEN }, { ip: `10.9.9.${i}, 203.0.113.50` });
  assert.deepEqual(await forma(await pedir({ k: TOKEN }, { ip: '10.9.9.200, 203.0.113.50' })), desconocido2, 'la misma ultima IP, el mismo freno');
  /* el lector renueva antes de que venzan las firmas */
  const vjs = (await import('node:fs')).readFileSync(path.join(raiz, 'src/scripts/lector/vista.js'), 'utf8');
  const ms = Number(eval(/const RENOVAR_MS = ([^;]+);/.exec(vjs)[1]));
  assert.ok(ms < N3.SEGUNDOS_URL * 1000 - 30000, `renueva cada ${ms} ms y las firmas valen ${N3.SEGUNDOS_URL} s`);
});
/* ---- v3 (supabase/022_enlace_fijo.sql): el enlace FIJO de un libro ---- */
const ED_A = 'aaaa0123-0123-4abc-8abc-0123456789ab', ED_B = 'bbbb0123-0123-4abc-8abc-0123456789ab', OTRO = '9999abcd-0123-4abc-8abc-0123456789ab';
const deLibro = (id, creado, x = {}) => ({ id, obra_id: OBRA, creado, ...edicion({ carpeta: `taller/${OBRA}/ediciones/${id}/` }), ...x });
await ok('v3: el enlace fijo abre la ULTIMA edicion del libro, sin fecha «hasta que lo quites», y dice cual es', async () => {
  bd.ediciones = [deLibro(ED_A, '2026-12-01T00:00:00Z', { titulo: 'Primera' })];
  const k = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => (i * 19 + 1) & 255)).toString('base64url');
  const f = await enlace(k, { obra_id: OBRA, vence: null, edicion: null });
  let j = JSON.parse(await (await pedir({ k })).text());
  assert.equal(j.titulo, 'Primera');
  assert.equal(j.edicion, ED_A);
  assert.ok(j.urls.w900[0].includes(`/ediciones/${ED_A}/p001-900.webp`));
  assert.equal(f.vistas, 1);
  /* una subida nueva pasa sola */
  const haceMin = (m) => new Date(Date.now() - m * 60000).toISOString();
  bd.ediciones.push(deLibro(ED_B, haceMin(5), { titulo: 'Segunda' }));
  j = JSON.parse(await (await pedir({ k })).text());
  assert.equal(j.edicion, ED_B);
  assert.equal(j.titulo, 'Segunda');
  /* quien leia la primera renueva SUS direcciones (de esa edicion): la que la reemplazo llego hace 5 minutos (< 30) */
  j = JSON.parse(await (await pedir({ k, renovar: true, edicion: ED_A })).text());
  assert.equal(j.edicion, ED_A);
  /* pasada la gracia (la que la reemplazo llego hace 31 minutos): la ultima */
  const b = bd.ediciones.find((e) => e.id === ED_B);
  b.creado = haceMin(31);
  assert.equal(JSON.parse(await (await pedir({ k, renovar: true, edicion: ED_A })).text()).edicion, ED_B, 'sin gracia');
  /* la gracia cuenta desde la que vino JUSTO DESPUES: A, luego B (hace 2 h), luego C (hace 5 min) → quien lee A pasa a C */
  const ED_C = 'cccc9999-0123-4abc-8abc-0123456789ab';
  b.creado = haceMin(120);
  bd.ediciones.push(deLibro(ED_C, haceMin(5), { titulo: 'Tercera' }));
  assert.equal(JSON.parse(await (await pedir({ k, renovar: true, edicion: ED_A })).text()).edicion, ED_C, 'A: su siguiente (B) llego hace 2 h');
  assert.equal(JSON.parse(await (await pedir({ k, renovar: true, edicion: ED_B })).text()).edicion, ED_B, 'B: su siguiente (C) llego hace 5 min');
  bd.ediciones = bd.ediciones.filter((e) => e.id !== ED_C);
  b.creado = haceMin(5);
  /* pedirla al ABRIR (no al renovar) no cuenta: abrir siempre da la ultima */
  assert.equal(JSON.parse(await (await pedir({ k, edicion: ED_A })).text()).edicion, ED_B);
  /* una de OTRO libro o algo que no es un id: la ultima de este */
  bd.ediciones.push({ ...deLibro(OTRO, '2026-12-05T00:00:00Z'), obra_id: 'cccc0123-0123-4abc-8abc-0123456789ab' });
  for (const malo of [OTRO, 'nada', 42, null, ['x']]) assert.equal(JSON.parse(await (await pedir({ k, renovar: true, edicion: malo })).text()).edicion, ED_B, String(malo));
  /* el lector manda la edicion al renovar (preguntar.js) */
  const { preguntar } = await import('../src/scripts/lector/preguntar.js');
  const porLaFuncion = (url, o) => manejador(new Request(url, { method: o.method, headers: { ...o.headers, origin: SITIO, 'x-forwarded-for': '198.51.100.70' }, body: o.body }));
  assert.equal((await preguntar({ url: 'https://x.supabase.co', clave: 'c' }, k, ED_A, porLaFuncion)).datos.edicion, ED_A);
  assert.equal((await preguntar({ url: 'https://x.supabase.co', clave: 'c' }, k, true, porLaFuncion)).datos.edicion, ED_B);
  /* apagado o sin ediciones: el mismo 404 de siempre */
  const unica = await forma(await pedir({ k: 'A'.repeat(43) }));
  f.revocado = true;
  assert.deepEqual(await forma(await pedir({ k })), unica, 'apagado');
  f.revocado = false;
  const guardadas = bd.ediciones;
  bd.ediciones = [];
  assert.deepEqual(await forma(await pedir({ k })), unica, 'sin ediciones');
  bd.ediciones = guardadas;
  /* con fecha, vence como cualquiera */
  f.vence = new Date(ahora - 1000).toISOString();
  assert.deepEqual(await forma(await pedir({ k })), unica, 'vencido');
});
await ok('v3: un enlace de edicion SIN fecha no abre; y sin 022 en la base, la v3 pregunta como la v2', async () => {
  const k = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => (i * 23 + 7) & 255)).toString('base64url');
  await enlace(k, { vence: null });
  const unica = await forma(await pedir({ k: 'A'.repeat(43) }));
  assert.deepEqual(await forma(await pedir({ k })), unica);
  bd.sin022 = true;
  try {
    const r = await pedir({ k: TOKEN });
    assert.equal(r.status, 200, 'el enlace de edicion abre igual');
    assert.ok(bd.consultas.slice(-2).every((c) => c.tabla === 'taller_enlaces'));
    assert.ok(!/obra_id/.test(bd.consultas.at(-1).cols), 'la segunda pregunta es la de la v2');
  } finally { bd.sin022 = false; }
  const N = await import('../supabase/functions/vista/nucleo.js');
  assert.equal(N.vigente({ revocado: false, vence: null, obra_id: OBRA }), true);
  assert.equal(N.vigente({ revocado: true, vence: null, obra_id: OBRA }), false);
  assert.equal(N.vigente({ revocado: false, vence: null }), false);
  assert.ok(!('edicion' in JSON.parse(N.cuerpoBueno(edicion({ id: '../x' }), { 900: [], 1600: [] }))), 'un id raro no viaja');
});

await ok('CORS: el preflight solo se contesta al sitio y a localhost, y no se publica nada para otros', async () => {
  const ok1 = await pedir(null, { metodo: 'OPTIONS' });
  assert.equal(ok1.status, 204);
  assert.equal(ok1.headers.get('access-control-allow-origin'), SITIO);
  assert.match(ok1.headers.get('access-control-allow-methods'), /POST/);
  const local = await pedir(null, { metodo: 'OPTIONS', origen: 'http://localhost:4321' });
  assert.equal(local.headers.get('access-control-allow-origin'), 'http://localhost:4321');
  for (const o of ['https://evil.example', 'null', 'http://juanjolopezramirez.com', 'https://juanjolopezramirez.com.evil.example']) {
    const r = await pedir(null, { metodo: 'OPTIONS', origen: o });
    assert.equal(r.headers.get('access-control-allow-origin'), null, o);
    const m = await pedir({ k: 'abc' }, { origen: o });
    assert.equal(m.headers.get('access-control-allow-origin'), null, o);
  }
});

/* ---- F8 (plan freemium): del lado del lector, «sin conexion» no es «sin acceso» ----
   preguntar() (src/scripts/lector/preguntar.js) separa el 404 de la funcion —«Este enlace ya no abre»— de todo lo que
   NO es una respuesta de la funcion: sin red, CORS, tiempo agotado, 5xx, Supabase en pausa (540, 503). */
console.log('\nel lector: «sin conexion» no es «sin acceso» (F8)');
const { preguntar } = await import('../src/scripts/lector/preguntar.js');
const CFG = { url: 'https://x.supabase.co', clave: 'sb_publishable_de_mentira' };
const respuesta = (status, cuerpo = '', cabeceras = {}) => async () => new Response(status === 204 ? null : cuerpo, { status, headers: cabeceras });

await ok('lo que contesta la funcion de verdad: un enlace bueno abre y cualquier 404 suyo es «ya no abre»', async () => {
  const porLaFuncion = (url, o) => manejador(new Request(url, { method: o.method, headers: { ...o.headers, origin: SITIO, 'x-forwarded-for': '198.51.100.7' }, body: o.body }));
  const bueno = await preguntar(CFG, TOKEN, true, porLaFuncion);
  assert.equal(bueno.ok, true);
  assert.equal(bueno.datos.titulo, 'Mi libro');
  for (const k of ['A'.repeat(43), 'abc', '']) assert.equal(await preguntar(CFG, k, false, porLaFuncion), null, k || 'vacio');
});
await ok('un 404 siempre es «ya no abre», diga lo que diga su cuerpo', async () => {
  for (const cuerpo of ['{"error":"Este enlace ya no abre"}', '', '{"code":"NOT_FOUND"}']) assert.equal(await preguntar(CFG, TOKEN, false, respuesta(404, cuerpo)), null, cuerpo);
});
await ok('Supabase en pausa o caido (540, 503, 5xx, 429) es «sin conexion», nunca «ya no abre»', async () => {
  for (const status of [540, 503, 500, 502, 504, 520, 522, 429]) {
    assert.deepEqual(await preguntar(CFG, TOKEN, false, respuesta(status, '{"message":"Project paused"}')), { red: true }, String(status));
  }
});
await ok('sin red o sin CORS (fetch rechaza) es «sin conexion»', async () => {
  assert.deepEqual(await preguntar(CFG, TOKEN, false, async () => { throw new TypeError('Failed to fetch'); }), { red: true });
  assert.deepEqual(await preguntar(CFG, TOKEN, false, async () => { throw new DOMException('aborted', 'AbortError'); }), { red: true });
});
await ok('si la funcion no contesta a tiempo, se corta y es «sin conexion»', async () => {
  let cortada = false;
  const colgada = (url, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => { cortada = true; no(new DOMException('aborted', 'AbortError')); }));
  const t0 = Date.now();
  assert.deepEqual(await preguntar(CFG, TOKEN, false, colgada, 40), { red: true });
  assert.ok(cortada, 'la pregunta se aborta');
  assert.ok(Date.now() - t0 < 2000);
});
await ok('una respuesta 200 rota es «sin conexion» (no culpa al enlace)', async () => {
  assert.deepEqual(await preguntar(CFG, TOKEN, false, respuesta(200, '<html>pausa</html>')), { red: true });
});
await ok('la pagina: los dos mensajes son distintos, el de conexion trae «Intentar otra vez» y el 404 olvida el secreto', async () => {
  const fs = await import('node:fs');
  const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
  const { UI, LANGS } = await import('../src/i18n/ui.js');
  assert.equal(UI.es['vista.red'], 'No pudimos conectar. Intenta de nuevo en un rato.');
  assert.equal(UI.es['vista.malo'], 'Este enlace ya no abre');
  for (const l of LANGS) {
    for (const k of ['vista.red', 'vista.malo', 'vista.reintentar']) assert.ok(typeof UI[l][k] === 'string' && UI[l][k], `${l} ${k}`);
    assert.notEqual(UI[l]['vista.red'], UI[l]['vista.malo'], l);
  }
  const pag = leer('src/pages/[lang]/vista.astro');
  assert.match(pag, /data-red=\{t\('vista\.red'\)\}/);
  assert.match(pag, /data-vista-reintentar hidden[\s\S]{0,200}?\}>\{t\('vista\.reintentar'\)\}/);
  /* y, sabido el idioma del libro, el boton pasa a ese idioma (vista.js lee data-es / data-en) */
  assert.match(pag, /data-vista-reintentar hidden \{\.\.\.Object\.fromEntries\(IDIOMAS_ACTIVOS\.map\(\(l\) => \[`data-\$\{l\}`, useT\(l\)\('vista\.reintentar'\)\]\)\)\}/);
  const js = leer('src/scripts/lector/vista.js');
  assert.match(js, /if \(primera && primera\.red\) \{\s*noAbre\(true\);\s*await otraVez\(\);/, 'sin conexion: espera el boton (o la red) y vuelve a preguntar');
  assert.match(js, /if \(!libro\) \{ token = ''; noAbre\(\); return; \}/, 'el 404 olvida el secreto y dice «ya no abre»');
  assert.match(js, /window\.addEventListener\('online', fin\)/, 'al volver la red se intenta solo');
  assert.match(js, /otra\.hidden = !red/, 'el boton solo sale sin conexion');
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
