/* Pruebas del portal «The Alef Code». Sin dependencias:

     node tools/test-portal.mjs

   Cuatro cosas:
     1. las piezas puras (src/scripts/portal/estado.js) con datos buenos y con
        datos hostiles;
     2. los textos y las secciones (que no falte ninguno y que la voz de la casa
        se cumpla);
     3. que NINGUNA clave secreta, ni nada que se parezca, este en el repositorio
        ni en lo compilado (dist/), y que los guiones del portal no usen
        innerHTML, eval ni localStorage;
     4. la forma del SQL (supabase/*.sql): toda tabla con RLS, funciones con
        search_path fijo, `anon` solo lee, nadie se hace admin ni se cambia el estado.

   El punto 4 lee el texto de los archivos: NO sustituye a pegar 990_comprobar_rls.sql
   en Supabase, que mira la base de verdad. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => fs.readFileSync(path.join(raiz, ruta), 'utf8');

const E = await cargar('src/scripts/portal/estado.js');
const T = await cargar('src/data/portal/textos.js');
const S = await cargar('src/data/portal/secciones.js');
const { ICONS } = await cargar('src/data/icons.js');

let n = 0;
let mal = 0;
/* Una prueba que devuelve una promesa (async) tambien cuenta: hay que esperarla con «await ok(…)» (antes, su fallo
   se perdia: el process.exit del final llegaba primero). */
const ok = (nombre, fn) => {
  const bien = () => { n++; console.log('  ok  ' + nombre); };
  const falla = (e) => { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); };
  try {
    const r = fn();
    if (r && typeof r.then === 'function') return r.then(bien, falla);
    bien();
  } catch (e) { falla(e); }
  return Promise.resolve();
};

/* Un JWT de mentira con la carga que se le diga (la firma no importa aqui). */
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (carga) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(carga)}.firmafalsafirmafalsafirmafalsa`;
const ANON = jwt({ role: 'anon', iss: 'supabase' });
const SERVICIO = jwt({ role: 'service_role', iss: 'supabase' });
const URL_BUENA = 'https://abcdefghijklmnop.supabase.co';

console.log('estado.js · pantalla segun quien eres');
ok('apagado y demo: lo que no es real ni demo, apagado', () => {
  assert.equal(E.pantallaPara({ modo: 'apagado' }), 'apagado');
  assert.equal(E.pantallaPara({ modo: 'cualquiera' }), 'apagado');
  assert.equal(E.pantallaPara({ modo: undefined }), 'apagado');
});
ok('sin conexion: problema; sin sesion: entrar; sin saber: cargando', () => {
  assert.equal(E.pantallaPara({ modo: 'real', conexion: false }), 'problema');
  assert.equal(E.pantallaPara({ modo: 'real', sesion: null }), 'entrar');
  assert.equal(E.pantallaPara({ modo: 'real', sesion: { id: 'x' }, perfil: undefined }), 'cargando');
});
ok('los cuatro estados (018): lector y pendiente van al panel de lector; un estado raro NO abre nada', () => {
  const s = { id: 'x' };
  assert.deepEqual(E.ESTADOS, ['lector', 'pendiente', 'aprobado', 'rechazado']);
  assert.equal(E.pantallaPara({ modo: 'real', sesion: s, perfil: { estado: 'aprobado' } }), 'aprobado');
  assert.equal(E.pantallaPara({ modo: 'real', sesion: s, perfil: { estado: 'lector' } }), 'lector');
  assert.equal(E.pantallaPara({ modo: 'real', sesion: s, perfil: { estado: 'pendiente' } }), 'lector');
  assert.equal(E.pantallaPara({ modo: 'real', sesion: s, perfil: { estado: 'rechazado' } }), 'rechazado');
  for (const raro of ['admin', 'APROBADO', 'LECTOR', 'desconocido', '', null, undefined, 1, {}, '__proto__', 'constructor']) {
    const p = E.pantallaPara({ modo: 'real', sesion: s, perfil: { estado: raro } });
    assert.ok(p !== 'aprobado' && p !== 'lector', String(raro) + ' → ' + p);
    assert.equal(E.rolDe({ estado: raro, esAdmin: true }), null, String(raro));
    assert.ok(!E.esEstado(raro), String(raro));
  }
  assert.equal(E.pantallaPara({ modo: 'real', sesion: s, perfil: null }), 'pendiente');
});
ok('rolDe: admin solo si es aprobado Y admin; miembro; lector (tambien quien espera); nadie mas', () => {
  assert.equal(E.rolDe({ estado: 'aprobado', esAdmin: true }), 'admin');
  assert.equal(E.rolDe({ estado: 'aprobado', esAdmin: 'true' }), 'miembro', 'esAdmin tiene que ser true de verdad');
  assert.equal(E.rolDe({ estado: 'aprobado' }), 'miembro');
  assert.equal(E.rolDe({ estado: 'lector' }), 'lector');
  assert.equal(E.rolDe({ estado: 'pendiente', esAdmin: true }), 'lector', 'un admin que no esta aprobado no es admin');
  assert.equal(E.rolDe({ estado: 'rechazado' }), null);
  assert.equal(E.rolDe(null), null);
  assert.equal(E.rolDe(undefined), null);
  assert.match(E.CONSENTIMIENTO, /^\d{4}-\d{2}-\d{2}$/);
});

console.log('estado.js · lo que se escribe');
ok('limpiar: quita controles, recorta y corta', () => {
  assert.equal(E.limpiar('  hola\u0000\u0007 mundo  ', 80), 'hola mundo');
  assert.equal(E.limpiar('abcdef', 3), 'abc');
  assert.equal(E.limpiar(null, 5), '');
  assert.equal(E.limpiar({ toString: () => 'x' }, 5), '');
  assert.equal(E.limpiar('a\nb', 10), 'a\nb');
});
ok('correoValido', () => {
  for (const b of ['a@b.co', 'juan.perez+tag@dominio.com']) assert.ok(E.correoValido(b), b);
  for (const m of ['', 'a', 'a@b', 'a b@c.co', '@b.co', 'a@@b.co', null, undefined, 7, 'a@b.c o', 'x'.repeat(250) + '@b.co']) assert.ok(!E.correoValido(m), String(m));
});
ok('errorDeClave: 10 a 72', () => {
  assert.equal(E.errorDeClave('1234567890'), null);
  assert.equal(E.errorDeClave('x'.repeat(72)), null);
  assert.equal(E.errorDeClave('123456789'), 'claveCorta');
  assert.equal(E.errorDeClave('x'.repeat(73)), 'claveLarga');
  assert.equal(E.errorDeClave(undefined), 'claveCorta');
  assert.equal(E.errorDeClave(1234567890), 'claveCorta');
});

console.log('estado.js · configuracion y claves');
ok('urlSupabaseValida: solo https://<proyecto>.supabase.co', () => {
  assert.ok(E.urlSupabaseValida(URL_BUENA));
  for (const m of ['http://abcdefghijklmnop.supabase.co', 'https://evil.com', 'https://abcdefghijklmnop.supabase.co.evil.com',
    'https://abcdefghijklmnop.supabase.co/', 'https://abc.supabase.co', '', null, undefined, 'https://abcdefghijklmnop.supabase.co@evil.com']) {
    assert.ok(!E.urlSupabaseValida(m), String(m));
  }
});
ok('esClaveSecreta: sb_secret_ y JWT de service_role, no la publica', () => {
  assert.ok(E.esClaveSecreta('sb_secret_abcdefghijklmnopqrstuvwxyz'));
  assert.ok(E.esClaveSecreta(SERVICIO));
  assert.ok(!E.esClaveSecreta(ANON));
  assert.ok(!E.esClaveSecreta('sb_publishable_abcdefghijklmnopqrstuvwxyz'));
  assert.ok(!E.esClaveSecreta(undefined));
  assert.ok(!E.esClaveSecreta('a.b.c'));
});
ok('claveVale: rechaza vacia, con espacios, enorme y secreta', () => {
  assert.ok(E.claveVale(ANON));
  assert.ok(E.claveVale('sb_publishable_abcdefghijklmnopqrstuvwxyz'));
  for (const m of ['', 'corta', 'con espacio ' + 'x'.repeat(30), 'x'.repeat(401), SERVICIO, 'sb_secret_' + 'x'.repeat(30), null, 5]) assert.ok(!E.claveVale(m), String(m).slice(0, 20));
});
ok('modoDe: real, demo (solo en desarrollo), apagado; una clave secreta NO abre el modo real', () => {
  assert.equal(E.modoDe({ url: URL_BUENA, clave: ANON }), 'real');
  assert.equal(E.modoDe({ url: URL_BUENA, clave: ANON, dev: true }), 'real');
  assert.equal(E.modoDe({ url: URL_BUENA, clave: ANON, dev: true, demo: true }), 'demo');
  assert.equal(E.modoDe({ dev: true }), 'demo');
  assert.equal(E.modoDe({}), 'apagado');
  assert.equal(E.modoDe({ demo: true }), 'apagado');                       // `?demo=` no cuenta fuera de desarrollo
  assert.equal(E.modoDe({ url: URL_BUENA, clave: SERVICIO }), 'apagado');
  assert.equal(E.modoDe({ url: URL_BUENA, clave: SERVICIO, dev: true }), 'demo');
  assert.equal(E.modoDe({ url: 'https://evil.com', clave: ANON }), 'apagado');
});

ok('limpiar: fuera lo invisible y lo que da la vuelta al texto', () => {
  assert.equal(E.limpiar('Ana‮adnA​⁦x﻿', 80), 'AnaadnAx');
  assert.equal(E.limpiar('‏hola‎', 80), 'hola');
});
ok('limpiarUrl: espacios y «/» de mas', () => {
  assert.equal(E.limpiarUrl(`  ${URL_BUENA}/  `), URL_BUENA);
  assert.equal(E.limpiarUrl(`${URL_BUENA}//`), URL_BUENA);
  assert.ok(E.urlSupabaseValida(E.limpiarUrl(`${URL_BUENA}/`)));
  assert.equal(E.limpiarUrl(undefined), undefined);
});
ok('revisarVariables: la compilacion se para con una clave secreta, una URL rara o media configuracion', () => {
  assert.deepEqual(E.revisarVariables(undefined, undefined), { ok: true, vacio: true });
  assert.deepEqual(E.revisarVariables('', '  '), { ok: true, vacio: true });
  assert.deepEqual(E.revisarVariables(URL_BUENA, ANON), { ok: true });
  assert.deepEqual(E.revisarVariables(URL_BUENA + '/', ' ' + ANON + '\n'), { ok: true });     // una «/» o un salto de linea pegados no tumban nada
  const mal = [
    [URL_BUENA, undefined], [undefined, ANON], [URL_BUENA, ''],
    [URL_BUENA, SERVICIO], [URL_BUENA, 'sb_secret_' + 'x'.repeat(30)],
    ['https://evil.com', ANON], ['http://abcdefghijklmnop.supabase.co', ANON], [URL_BUENA, 'corta'], [URL_BUENA, 'con espacio ' + 'x'.repeat(30)]
  ];
  for (const [u, k] of mal) {
    const r = E.revisarVariables(u, k);
    assert.equal(r.ok, false, String(u) + ' / ' + String(k).slice(0, 14));
    assert.ok(typeof r.motivo === 'string' && r.motivo.length > 20);
    assert.ok(!r.motivo.includes('x'.repeat(30)) && !(typeof k === 'string' && k.length > 20 && r.motivo.includes(k)), 'el aviso repite la clave');
  }
});
ok('la compilacion llama a esa revision', () => {
  const c = leer('astro.config.mjs');
  assert.match(c, /revisarVariables\(/);
  assert.match(c, /throw new Error/);
});

console.log('estado.js · errores y direcciones');
ok('claveDeError: por codigo; lo raro es generico (incluidos los nombres de Object.prototype)', () => {
  assert.equal(E.claveDeError({ code: 'invalid_credentials' }), 'credenciales');
  assert.equal(E.claveDeError({ code: 'user_not_found' }), 'credenciales');
  assert.equal(E.claveDeError({ code: 'email_not_confirmed' }), 'sinConfirmar');
  assert.equal(E.claveDeError({ code: 'weak_password' }), 'claveDebil');
  assert.equal(E.claveDeError({ code: 'same_password' }), 'claveIgual');
  assert.equal(E.claveDeError({ status: 429 }), 'demasiados');
  assert.equal(E.claveDeError({ name: 'AuthRetryableFetchError' }), 'red');
  for (const raro of [null, undefined, 'x', 5, {}, { code: 'constructor' }, { code: '__proto__' }, { code: 'toString' }, { code: 'hasOwnProperty' }]) {
    assert.equal(E.claveDeError(raro), 'generico', JSON.stringify(raro));
  }
});
ok('claveDeError: un correo que no existe y una clave mala dicen LO MISMO', () => {
  assert.equal(E.claveDeError({ code: 'user_not_found' }), E.claveDeError({ code: 'invalid_credentials' }));
});
ok('idiomaDe y rutas: siempre una direccion propia', () => {
  /* Solo los idiomas EN VIVO (i18n/activos.js, 2026-11-30: es y en). pt, fr e it siguen en el codigo (IDIOMAS)
     pero apagados: Google vuelve al portal en español. */
  assert.deepEqual(E.IDIOMAS, ['es', 'en', 'pt', 'fr', 'it'], 'los cinco siguen en el codigo');
  assert.deepEqual(E.IDIOMAS_ACTIVOS, ['es', 'en']);
  assert.equal(E.idiomaDe('en'), 'en');
  for (const apagado of ['pt', 'fr', 'it']) assert.equal(E.idiomaDe(apagado), 'es', apagado);
  for (const raro of ['../evil', '//evil.com', 'javascript:alert(1)', '', null, undefined, '__proto__', 'ES']) assert.equal(E.idiomaDe(raro), 'es', String(raro));
  assert.equal(E.rutaPortal('en'), '/en/portal/');
  assert.equal(E.rutaPanel('pt'), '/es/portal/panel/');
  assert.equal(E.rutaPortal('//evil.com'), '/es/portal/');
  assert.equal(E.urlPortal('https://juanjolopezramirez.com/', 'it'), 'https://juanjolopezramirez.com/es/portal/');
  assert.equal(E.urlPortal('https://juanjolopezramirez.com/', 'en'), 'https://juanjolopezramirez.com/en/portal/');
});
ok('anclaValida: solo las secciones que le tocan', () => {
  const ids = S.idsPara('admin');
  assert.equal(E.anclaValida('#accesos', ids), 'accesos');
  assert.equal(E.anclaValida('#ACCESOS', ids), 'accesos');
  for (const raro of ['', '#', 'accesos', '#__proto__', '#constructor', '#nada', '#%E0%A4%A', '#a b', null, undefined, 3]) assert.equal(E.anclaValida(raro, ids), null, String(raro));
  assert.equal(E.anclaValida('#accesos', S.idsPara('miembro')), null);       // un miembro no llega a «Quién entra»
  assert.equal(E.anclaValida('#accesos', S.idsPara('lector')), null);        // ni un lector
  assert.equal(E.anclaValida('#inicio', S.idsPara('lector')), null);         // un lector no llega al test
  assert.equal(E.anclaValida('#perfil', S.idsPara('lector')), 'perfil');
  assert.equal(E.anclaValida('#accesos', undefined), null);
});

console.log('textos y secciones');
const es = T.tp('es');
ok('tp: lo que falta sale en español y nada se rompe con idiomas raros', () => {
  for (const l of ['en', 'pt', 'fr', 'it', 'zz', '__proto__', 'constructor', undefined, null]) assert.equal(T.tp(l).nombre, 'The Alef Code', String(l));
});
ok('todo error que el codigo puede devolver tiene su texto', () => {
  const claves = new Set(['credenciales', 'correoInvalido', 'claveCorta', 'claveLarga', 'nombreVacio', 'demasiados', 'red', 'claveDebil', 'claveIgual', 'sinConfirmar', 'google', 'enlaceCaducado', 'generico']);
  for (const c of claves) assert.ok(typeof es.errores[c] === 'string' && es.errores[c].length > 3, c);
  for (const codigo of ['invalid_credentials', 'user_not_found', 'email_not_confirmed', 'weak_password', 'same_password', 'over_request_rate_limit',
    'over_email_send_rate_limit', 'request_timeout', 'provider_disabled', 'oauth_provider_not_supported', 'bad_oauth_callback', 'bad_oauth_state', 'provider_email_needs_verification']) {
    assert.ok(claves.has(E.claveDeError({ code: codigo })), codigo);
  }
});
ok('jsonSeguro: ningun texto puede cerrar la etiqueta ni romper la linea', () => {
  const j = T.jsonSeguro({ a: '</script><script>alert(1)</script>', b: '  ', c: '<!--' });
  assert.ok(!j.includes('<'));
  assert.ok(!j.includes(' ') && !j.includes(' '));
  assert.deepEqual(JSON.parse(j), { a: '</script><script>alert(1)</script>', b: '  ', c: '<!--' });
});
ok('la voz de la casa: UNA sola pregunta en la tarjeta, y es «¿Prefieres escribirme?»', () => {
  const textos = [];
  const recorrer = (o, ruta) => {
    for (const [k, v] of Object.entries(o)) {
      if (ruta === '' && k === 'panel') continue;
      if (typeof v === 'string') textos.push(v); else if (v && typeof v === 'object') recorrer(v, ruta + k + '.');
    }
  };
  recorrer(es, '');
  assert.deepEqual(textos.filter((t) => t.includes('?')), ['¿Prefieres escribirme?']);
});
ok('nunca «CEO»: es «fundador»', () => {
  const todo = JSON.stringify(es);
  assert.ok(!/\bCEO\b/i.test(todo));
});
ok('cada seccion tiene titulo y linea, cada grupo su nombre, y solo hay admin donde debe', () => {
  for (const s of S.SECCIONES) {
    assert.ok(es.panel.secciones[s.id]?.titulo, s.id);
    assert.ok(es.panel.secciones[s.id]?.linea, s.id);
    assert.ok(S.GRUPOS.includes(s.grupo), s.id);
  }
  for (const g of S.GRUPOS) assert.ok(es.panel.grupos[g], g);
  for (const s of S.SECCIONES) assert.ok(s.roles.length && s.roles.every((r) => S.ROLES.includes(r)), s.id);
  assert.deepEqual(S.idsPara('lector'), ['mislibros', 'perfil', 'compras']);
  assert.deepEqual(S.idsPara('miembro'), ['inicio', 'mislibros', 'perfil', 'compras']);
  assert.ok(S.idsPara('admin').includes('accesos') && S.idsPara('admin').includes('diario'));
  for (const id of ['inicio', 'mislibros', 'perfil', 'compras']) assert.ok(!S.idsPara('admin').includes(id), 'el admin no ve ' + id);
  /* lo que no es un papel no ve nada (tambien los booleanos de antes) */
  for (const raro of [true, false, null, undefined, 'ADMIN', '__proto__', 'constructor', 'rechazado', 'pendiente']) assert.deepEqual(S.idsPara(raro), [], String(raro));
  for (const raro of [true, null, 'rechazado', '__proto__']) assert.equal(S.inicioPara(raro), null, String(raro));
  assert.ok(S.HECHAS.every((h) => S.IDS.includes(h)));
  assert.equal(new Set(S.IDS).size, S.IDS.length);
});
ok('Self-Mode y Developer-Mode: el admin entra en «Hoy» y NO ve el test; el miembro entra en el test', () => {
  assert.equal(S.inicioPara('admin'), 'hoy');
  assert.equal(S.inicioPara('miembro'), 'inicio');
  assert.equal(S.inicioPara('lector'), 'mislibros');
  assert.ok(!S.idsPara('admin').includes('inicio'), 'el primer paso del admin no es el test');
  for (const r of S.ROLES) assert.ok(S.idsPara(r).includes(S.inicioPara(r)), r);
  const de = (g) => S.SECCIONES.filter((s) => s.grupo === g).map((s) => s.id);
  assert.equal(de('self')[0], 'hoy');
  for (const id of ['proyectos', 'trabajos', 'libros', 'camino']) assert.ok(de('dev').includes(id), id);
  assert.deepEqual(de('acceso'), ['accesos', 'seguridad']);
  assert.deepEqual(S.MODOS, ['self', 'dev']);
  for (const s of S.SECCIONES) assert.equal(s.admin, s.roles.length === 1 && s.roles[0] === 'admin', s.id);
});
ok('los dos modos: la seccion dice el modo; Acceso se queda en el que estabas; al llegar sin nada, Self-Mode', () => {
  assert.equal(S.modoDe('libros'), 'dev');
  assert.equal(S.modoDe('hoy'), 'self');
  assert.equal(S.modoDe('accesos'), null);
  assert.equal(S.modoDe('inicio'), null);
  assert.equal(S.modoPara('libros', 'self'), 'dev');
  assert.equal(S.modoPara('accesos', 'dev'), 'dev');
  assert.equal(S.modoPara('seguridad', ''), 'self');
  assert.equal(S.modoPara('__proto__', 'raro'), 'self');
  assert.equal(S.inicioDeModo('self'), 'hoy');
  assert.equal(S.modoDe(S.inicioDeModo('dev')), 'dev');
});
ok('el boton de los modos: un boton de verdad con aria-pressed, nombre fijo y solo para el admin; Acceso al final de la barra', () => {
  const panel = leer('src/components/portal/Panel.astro');
  assert.match(panel, /<button class="panel__modo" type="button" aria-pressed="false" data-modo-boton data-roles="admin"/);
  assert.match(panel, /aria-live="polite" data-modo-voz/);
  assert.match(panel, /data-modo-grupo=\{MODOS\.includes\(g\) \? g : undefined\}/);
  assert.equal(S.GRUPOS[S.GRUPOS.length - 1], 'acceso', 'Acceso se pinta el ultimo (abajo)');
  const menu = leer('src/scripts/portal/panel/Menu.js');
  assert.match(menu, /setAttribute\('aria-pressed', String\(modo === 'dev'\)\)/);
  assert.match(menu, /document\.documentElement\.dataset\.modo = modo/);
  assert.match(menu, /e\.key !== 'Escape'/);
  assert.match(menu, /setAttribute\('aria-current', 'true'\)/);
  /* De dia nada se mueve: el fondo se para */
  assert.match(leer('src/scripts/portal/fondo.js'), /const quieto = \(\) => reducir\.matches \|\| pausado \|\| deDia\(\)/);
});
ok('los iconos: cada seccion tiene el suyo (data/icons.js, o la א del logo) y el menu lo pinta', () => {
  for (const sec of S.SECCIONES) assert.ok(sec.icono === 'alef' || ICONS[sec.icono], sec.id + ' → ' + sec.icono);
  const panel = leer('src/components/portal/Panel.astro');
  assert.match(panel, /<IconoSeccion icono=\{s\.icono\} \/>/);
  const ico = leer('src/components/portal/IconoSeccion.astro');
  assert.ok(!/titulo=/.test(ico), 'adorno: sin titulo, el nombre lo dice el texto de al lado');
  for (const k of ['casa', 'tablero', 'maletin', 'pluma', 'compartir', 'ajustes']) assert.match(ICONS[k], /aria-hidden="true"/, k);
});
ok('la barra del telefono (como una app): 5 botones como mucho —4 secciones y «Más»—, cada modo con las suyas', () => {
  assert.ok(S.BARRA_MAX + 1 <= 5);
  assert.deepEqual(Object.keys(S.BARRA), S.MODOS);
  for (const m of S.MODOS) {
    const ids = S.BARRA[m];
    assert.ok(ids.length >= 1 && ids.length <= S.BARRA_MAX, m + ': ' + ids.length);
    assert.equal(new Set(ids).size, ids.length, m + ' repetidos');
    for (const id of ids) {
      assert.equal(S.modoDe(id), m, id + ' no es de ' + m);
      assert.ok(S.idsPara('admin').includes(id) && !S.idsPara('miembro').includes(id) && !S.idsPara('lector').includes(id), id + ' es del admin');
    }
  }
  /* «Más» nunca queda vacio: Acceso (Compartir, Configuración) no esta en la barra */
  for (const id of ['accesos', 'seguridad']) assert.ok(!S.enBarra(id), id);
  const panel = leer('src/components/portal/Panel.astro');
  assert.match(panel, /<nav class="panel__barra" aria-label=\{p\.barra\} data-barra>/);
  /* el lector y el miembro: TODAS sus secciones en la barra (3 y 4) y sin «Más»; el admin, las de su modo y «Más» */
  for (const r of ['lector', 'miembro']) {
    const suyas = S.idsPara(r);
    assert.ok(suyas.length <= S.BARRA_MAX && suyas.every((id) => S.BARRA_CUENTA.includes(id)), r);
  }
  assert.ok(S.BARRA_CUENTA.every((id) => !S.SECCIONES.find((x) => x.id === id).roles.includes('admin')), 'la barra de la cuenta no es del admin');
  assert.match(panel, /<li class="panel__tab-item" data-roles="admin">\s*<button class="panel__tab panel__tab--mas"/, '«Más» es solo del admin');
  assert.match(panel, /<li class="panel__tab-item" data-modo-grupo=\{m\} data-roles="admin">/);
  assert.match(panel, /BARRA_CUENTA\.map\(\(id\) => \(\s*<li class="panel__tab-item" data-roles=\{seccion\(id\)\.roles\.join\(' '\)\}>/);
  assert.match(panel, /aria-expanded="false" aria-controls="panel-menu" data-menu-boton/);
  assert.match(panel, /data-velo aria-hidden="true"/);
  for (const k of ['barra', 'mas']) assert.ok(es.panel[k], k);
});
ok('la barra y la hoja de «Más»: zonas seguras del telefono, Escape cierra, lo de atras queda inert y todo se suelta al cerrar', () => {
  const css = leer('src/styles/panel.css');
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.ok(!/display:\s*contents/.test(css), 'sin display:contents: ya escondio la hoja del escritorio una vez');
  assert.match(css, /prefers-reduced-motion: reduce\) \{[^}]*\.panel__tab[^}]*\}\s*\.panel__riel:not\(\.is-solo\) \.panel__menu \{ transition: none; \}/);   // misma fuerza que la regla de la hoja
  assert.match(css, /max-height: 30rem\) \{\s*\.panel__marco \{[^}]*backdrop-filter: none[^}]*\}\s*\.panel__barra \{ position: sticky; bottom: 0; \}/);   // telefono de lado: la barra no queda al final de la pagina
  const menu = leer('src/scripts/portal/panel/Menu.js');
  assert.match(menu, /hoja\.inert = abierto/);
  assert.match(menu, /olvidar\(\) \{\s+this\.abrirEnTelefono\(false\);/);      // salir tambien suelta lo de atras
  assert.ok(!/localStorage|sessionStorage|innerHTML/.test(menu));
});
ok('Recursos: primero se elige que subir; hoy solo el libro, y el video y el escrito dicen «Pronto»', () => {
  const panel = leer('src/components/portal/Panel.astro');
  assert.match(panel, /data-recursos-abrir="libro"/);
  assert.equal((panel.match(/data-recursos-abrir=/g) || []).length, 1, 'solo el libro abre algo');
  assert.match(panel, /panel__eleccion--pronto/);
  assert.deepEqual(Object.keys(es.panel.recursos.tipos), ['libro', 'video', 'escrito']);
  assert.ok(es.panel.recursos.pregunta.split('?').length === 2, 'UNA sola pregunta');
  for (const id of ['escribir', 'videos', 'habitos', 'crecimiento']) assert.ok(!S.IDS.includes(id), id + ' ya no es una opcion del menu');
});
ok('el panel cabe en la pantalla (sin scroll de pagina) y vuelve al scroll de siempre en una pantalla muy baja', () => {
  const css = leer('src/styles/panel.css');
  assert.match(css, /html:has\(\.panel\), html:has\(\.panel\) body \{ height: 100%; overflow: hidden; \}/);
  assert.match(css, /height: 100dvh/);
  assert.match(css, /@media \(max-height: 30rem\)/);
});
ok('Self-Mode de dia: el texto se lee (4.5:1) y los bordes y el foco se ven (3:1) sobre el hueso; sin oro', () => {
  const t = leer('src/styles/terminal.css');
  const self = t.slice(t.indexOf('[data-modo="self"] .pagina--noche {'));
  const val = (n) => (self.match(new RegExp(`--${n}: (#[0-9A-Fa-f]{6})`)) || [])[1];
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hueso = '#F1EFE9';
  assert.ok(con('#263B28', hueso) >= 4.5, 'tiza (pino)');
  assert.ok(con(val('tiza-2'), hueso) >= 4.5, 'tiza-2 ' + val('tiza-2'));
  assert.ok(con(val('prompt'), hueso) >= 3, 'prompt ' + val('prompt'));
  assert.ok(!/--ring|#C08A2E|#9A6A1F/i.test(self.slice(0, 2000)), 'nada de oro');
  assert.match(self, /--mono: var\(--sans\)/);
});
const guionesPanel = ['src/scripts/portal/panel.js', ...fs.readdirSync(path.join(raiz, 'src/scripts/portal/panel')).filter((f) => f.endsWith('.js')).map((f) => 'src/scripts/portal/panel/' + f)];
ok('el panel: las claves de textos que usan panel.js y sus secciones existen', () => {
  for (const f of guionesPanel) {
    const src = leer(f);
    for (const m of src.matchAll(/\ba\.([a-zA-Z]+)\b/g)) assert.ok(m[1] in es.panel.accesos, f + ': a.' + m[1]);
    for (const m of src.matchAll(/\bp\.([a-zA-Z]+)\b/g)) assert.ok(m[1] in es.panel, f + ': p.' + m[1]);
    for (const m of src.matchAll(/\bps\.([a-zA-Z]+)\b/g)) assert.ok(m[1] in es.panel.seguridad, f + ': ps.' + m[1]);
  }
});

console.log('secretos y guiones');
const archivos = (dir, filtro = () => true) => {
  const salida = [];
  const ir = (d) => {
    for (const e of fs.readdirSync(path.join(raiz, d), { withFileTypes: true })) {
      const r = path.posix.join(d, e.name);
      if (e.isDirectory()) { if (!['node_modules', '.astro', '_respaldos'].includes(e.name)) ir(r); } else if (filtro(r)) salida.push(r);
    }
  };
  if (fs.existsSync(path.join(raiz, dir))) ir(dir);
  return salida;
};
const TEXTO = /\.(astro|js|mjs|ts|css|json|html|xml|md|sql|txt|svg|example)$/;
/* Este mismo archivo se queda fuera: lleva claves de MENTIRA para probar el guardian. */
const aBuscar = [...archivos('src', (r) => TEXTO.test(r)), ...archivos('supabase'),
  ...archivos('tools', (r) => /\.(mjs|py)$/.test(r) && r !== 'tools/test-portal.mjs'),
  ...['package.json', '.env.example', '.gitignore', 'astro.config.mjs', 'README.md', 'PORTAL.md'].filter((f) => fs.existsSync(path.join(raiz, f)))];

const SECRETA = /sb_secret_[A-Za-z0-9_-]{16,}/;
const UN_JWT = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;
ok('ni una clave secreta ni un JWT en el codigo, el SQL ni los ajustes', () => {
  const culpables = aBuscar.filter((f) => { const t = leer(f); return SECRETA.test(t) || UN_JWT.test(t); });
  assert.deepEqual(culpables, []);
});
ok('ni en lo compilado (dist/), si existe', () => {
  const dist = archivos('dist', (r) => TEXTO.test(r));
  const culpables = dist.filter((f) => { const t = leer(f); return SECRETA.test(t) || UN_JWT.test(t); });
  assert.deepEqual(culpables, []);
});
ok('«service_role» solo aparece en el guardian (estado.js y config.js)', () => {
  const donde = aBuscar.filter((f) => /service_role/i.test(leer(f)) && !f.startsWith('supabase/') && f !== 'PORTAL.md' && f !== 'README.md');
  /* `.env.example` la nombra solo para decir que NO se ponga. */
  const permitidos = ['src/scripts/portal/estado.js', 'src/scripts/portal/config.js', '.env.example', 'tools/test-taller-base.mjs', 'tools/test-lectores.mjs', 'tools/test-publicar-base.mjs', 'tools/test-enlace-fijo.mjs'];   // las tres ultimas solo crean el ROL de mentira de sus pruebas (013 y 014 lo nombran)
  assert.deepEqual(donde.filter((f) => !permitidos.includes(f)), []);
});
ok('.env no se sube, .env.example no lleva valores', () => {
  const ign = leer('.gitignore');
  assert.ok(/^\.env$/m.test(ign) && /^!\.env\.example$/m.test(ign));
  const ej = leer('.env.example').split('\n').filter((l) => /^PUBLIC_/.test(l));
  assert.ok(ej.length >= 2);
  for (const l of ej) assert.ok(/^PUBLIC_[A-Z_]+=$/.test(l.trim()), l);
});
const guionesPortal = archivos('src/scripts/portal', (r) => r.endsWith('.js'));
ok('los guiones del portal: nada de innerHTML, eval, document.write ni localStorage', () => {
  assert.ok(guionesPortal.length >= 8, guionesPortal.join(','));
  const prohibido = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function|localStorage|sessionStorage)\b/;
  for (const f of guionesPortal) {
    const sinComentarios = leer(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!prohibido.test(sinComentarios), f);
  }
});
ok('la demo solo se carga detras de import.meta.env.DEV, y solo ella', () => {
  const b = leer('src/scripts/portal/backend.js');
  assert.match(b, /import\.meta\.env\.DEV\s*&&/);
  const importan = archivos('src', (r) => /\.(js|astro)$/.test(r)).filter((f) => /import\(\s*['"][^'"]*demo\.js['"]\s*\)/.test(leer(f)));
  assert.deepEqual(importan, ['src/scripts/portal/backend.js']);
});
ok('supabase-js: versión fija e importación limitada a los clientes del portal y del juego', () => {
  const v = JSON.parse(leer('package.json')).dependencies['@supabase/supabase-js'];
  assert.match(v, /^\d+\.\d+\.\d+$/);
  const importan = archivos('src', (r) => /\.(jsx?|astro)$/.test(r)).filter((f) => /@supabase\/supabase-js/.test(leer(f).replace(/\/\*[\s\S]*?\*\//g, '')));
  assert.deepEqual(importan.sort(), ['src/components/un-mismo-sentir/live-session.js', 'src/scripts/portal/cliente.js']);
});
ok('el cliente: PKCE y no el flujo por defecto', () => {
  assert.match(leer('src/scripts/portal/cliente.js'), /flowType:\s*'pkce'/);
});
ok('las paginas del portal y de lo que va detras llevan noindex y no estan en el mapa', () => {
  for (const p of ['src/pages/[lang]/[contacto].astro', 'src/pages/[lang]/[agendar].astro']) {
    assert.match(leer(p), /\bnoindex\b/, p);
  }
  /* El portal y el panel van sobre layouts/Terminal.astro, que pone `noindex` siempre */
  assert.match(leer('src/layouts/Terminal.astro').split('---')[2], /<Base\b[^>]*\bnoindex\b/);
  for (const p of ['src/pages/[lang]/portal/index.astro', 'src/pages/[lang]/portal/panel.astro']) {
    assert.match(leer(p), /<Terminal\b/, p);
  }
  const mapa = leer('src/pages/sitemap.xml.js');
  for (const q of ['portal', 'contact', 'direct', 'meet']) assert.ok(!new RegExp(`['"]${q}['"]`).test(mapa.replace(/\/\*[\s\S]*?\*\//g, '')), q);
  for (const p of ['src/pages/[lang]/[contacto].astro', 'src/pages/[lang]/[agendar].astro']) assert.match(leer(p), /data-guardia/, p);
});

console.log('esperas, fondo y la vuelta a la portada');
ok('la entrada no hace esperar: ENTRADA_MS <= 800, y 0 con el fondo quieto o «reducir movimiento»', () => {
  const c = leer('src/scripts/portal/carga.js');
  const ms = Number((c.match(/export const ENTRADA_MS = (\d+);/) || [])[1]);
  assert.ok(ms > 0 && ms <= 800, String(ms));
  assert.match(c, /esperaDeEntrada = \(\) => \(fondoQuieto\(\) \? 0 : ENTRADA_MS\)/);
  assert.match(c, /prefers-reduced-motion: reduce/);
  assert.match(c, /fondo-quieto/);
  assert.match(leer('src/scripts/portal/entrar.js'), /setTimeout\(\(\) => \{ if \(sigue\(\)\) irAlPanel\(perfil\); \}, esperaDeEntrada\(\)\)/);
});
ok('el fondo tiene sus tres modos y se queda quieto cuando debe', () => {
  const f = leer('src/scripts/portal/fondo.js');
  assert.match(f, /const RAPIDEZ = \{ reposo: 1, carga: 1, entrada: [\d.]+, salida: [\d.]+ \}/);
  assert.match(f, /addEventListener\('alef:fondo'/);
  assert.match(f, /if \(quieto\(\)\) \{ pintar\(0\); return; \}/);
  assert.match(f, /document\.hidden \|\| quieto\(\)/);
});
ok('las tres letras de Emet: la א al entrar (verde), la מ al cargar (amarilla) y la ת al salir (roja); archivos por lo que DIBUJAN', () => {
  for (const f of ['mem', 'tav']) {
    const svg = leer(`src/assets/alef/${f}.svg`);
    assert.ok(!/white|width=|height=/.test(svg), f + ': sin blanco fijo ni tamaño (el color lo pone el tono)');
    assert.match(svg, /fill="currentColor"/, f);
    assert.match(svg, /viewBox="0 0 \d+ \d+"/, f);
    assert.ok(!/<(?!\/?(svg|path)\b)/.test(svg), f + ': solo svg y path');
  }
  const ico = leer('src/components/portal/AlefIcono.astro');
  assert.match(ico, /const DIBUJOS = \{[^}]*\bmem\b[^}]*\btav\b[^}]*\}/);
  assert.match(ico, /nemPixel\.svg/, 'la nota de los nombres cruzados');
  /* Cada pantalla de espera usa la suya */
  assert.match(leer('src/components/portal/Panel.astro'), /<AlefIcono nombre="mem" tono="amarillo" class="portal__espera-logo" \/>/);
  assert.match(leer('src/components/portal/Tarjeta.astro'), /<AlefIcono nombre="mem" tono="amarillo" class="portal__espera-logo" \/>/);
  assert.match(leer('src/components/portal/Panel.astro'), /data-saliendo[\s\S]{0,80}<AlefIcono nombre="tav" tono="rojo"/);
  const f = leer('src/scripts/portal/fondo.js');
  assert.match(f, /const LETRAS = \{\s*alef: [^}]*VERDE[^}]*\},\s*mem: [^}]*AMARILLO[^}]*\},\s*tav: [^}]*ROJO/);
  assert.match(f, /if \(modo === 'entrada'\) return 'alef';/);
  assert.match(f, /if \(modo === 'salida'\) return 'tav';/);
  assert.match(f, /MEM_MS/);
});
ok('el amarillo de la carga y el rojo de la salida se ven: de noche sobre la consola y de dia sobre el hueso; el oro sigue sin existir', () => {
  const t = leer('src/styles/terminal.css');
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const noche = t.slice(t.indexOf('.pagina--noche {'), t.indexOf('/* ---- SELF-MODE'));
  const dia = t.slice(t.indexOf('[data-modo="self"] .pagina--noche {'), t.indexOf('[data-modo="self"] .fondo'));
  const v = (bloque, n) => (bloque.match(new RegExp(`--${n}: (#[0-9A-Fa-f]{6})`)) || [])[1];
  assert.ok(con(v(noche, 'alef-amarillo'), '#0B110D') >= 7, 'amarillo de noche');
  assert.ok(con(v(noche, 'alef-rojo'), '#0B110D') >= 4.5, 'rojo de noche');
  assert.ok(con(v(dia, 'alef-amarillo'), '#F1EFE9') >= 4.4, 'amarillo de dia (ambar) sobre el hueso');
  assert.ok(con(v(dia, 'alef-rojo'), '#F1EFE9') >= 4.5, 'rojo de dia sobre el hueso');
  assert.match(t, /\.tono--amarillo \{ color: var\(--alef-amarillo\); \}/);
  assert.ok(!/--ring|#C08A2E|#9A6A1F/i.test(dia.slice(0, 2500)), 'nada de oro de dia');
  /* los latidos y su pausa cubren tambien el amarillo (WCAG 2.2.2) */
  const css = leer('src/styles/portal.css');
  assert.match(css, /\.fondo-quieto \.portal__espera \.tono--amarillo/);
  assert.match(css, /\.portal__espera \.tono--amarillo \{ animation: latido/);
});
ok('salir: la ת se ve SALIDA_MS (<= 600) EN PARALELO con el cierre real, y 0 con el fondo quieto; lo de otras personas se borra al empezar', () => {
  const c = leer('src/scripts/portal/carga.js');
  const ms = Number((c.match(/export const SALIDA_MS = (\d+);/) || [])[1]);
  assert.ok(ms > 0 && ms <= 600, String(ms));
  assert.match(c, /esperaDeSalida = \(\) => \(fondoQuieto\(\) \? 0 : SALIDA_MS\)/);
  const p = leer('src/scripts/portal/panel.js');
  assert.match(p, /async function salir\(cerrar\) \{/);
  assert.match(p, /Promise\.all\(\[limite\(cerrar\(\), 8000\), new Promise\(\(resolver\) => setTimeout\(resolver, esperaDeSalida\(\)\)\)\]\)/);   // en paralelo, y con tope
  assert.match(p, /problema\(p\.salirFallo\)/);
  assert.match(leer('src/components/portal/Panel.astro'), /data-saliendo-texto/);
  assert.ok(p.indexOf("modoFondo('salida');") < p.indexOf('olvidar();', p.indexOf('async function salir')), 'primero la ת y el borrado, luego la espera');
  assert.match(p, /salir\(\(\) => be\.salir\(\)\)/);
  assert.match(p, /evento === 'SIGNED_OUT' \|\| \(s && s\.id !== ses\.id\)\) salir\(/);        // una sesion que se cierra sola, o que cambia de cuenta, pasa por lo mismo
  assert.ok(es.panel.saliendo, 'el texto «Saliendo…»');
  assert.ok(typeof es.panel.saliendo === 'string' && !es.panel.saliendo.includes('?'));
});
console.log('Brand Assets');
const M = await cargar('src/data/portal/marca.js');
const SV = await cargar('src/scripts/portal/marca/svg.js');
const raizPublic = (ruta) => path.join(raiz, 'public', ruta);
ok('Brand Assets: cada pieza existe, tiene su categoria y nombre, y lo «fijo» no ofrece colores; sin marcas de clientes ni iconos de la web', () => {
  assert.equal(new Set(M.ACTIVOS.map((a) => a.id)).size, M.ACTIVOS.length, 'ids repetidos');
  const cats = new Set(M.CATEGORIAS.map((c) => c.id));
  assert.equal(cats.size, M.CATEGORIAS.length);
  for (const c of M.CATEGORIAS) assert.ok(c.titulo && c.linea && M.ACTIVOS.some((a) => a.categoria === c.id), 'categoria vacia: ' + c.id);
  for (const a of M.ACTIVOS) {
    assert.ok(cats.has(a.categoria), a.id);
    assert.ok(a.nombre && /^[a-z0-9-]+$/.test(a.id), a.id);
    assert.ok(['uno', 'fijo'].includes(a.colores), a.id);
    assert.ok(['noche', 'hueso'].includes(a.vista), a.id);
    assert.ok(!!a.ruta !== !!a.letra, a.id + ': o ruta o letra');
    if (a.ruta) {
      assert.ok(fs.existsSync(raizPublic(a.ruta)), 'no existe ' + a.ruta);
      const svg = fs.readFileSync(raizPublic(a.ruta), 'utf8');
      assert.ok(SV.esSeguro(svg), a.ruta + ' no es un SVG seguro');
      assert.ok(SV.leerCaja(svg), a.ruta + ' sin caja');
    } else assert.ok(['logo', 'mem', 'tav'].includes(a.letra), a.id);
    if (a.base) assert.ok(SV.colorValido(a.base), a.id);
    /* una pieza «uno» SI cambia de color; una con un estilo por tema (como mark-icon) no entra */
    const texto = a.ruta ? fs.readFileSync(raizPublic(a.ruta), 'utf8') : fs.readFileSync(path.join(raiz, 'src/assets/alef', (a.letra === 'logo' ? 'logo' : a.letra) + '.svg'), 'utf8');
    if (a.colores === 'uno') assert.ok(SV.recolorar(texto, '#123456').includes('#123456'), a.id + ': «uno» pero no tiene nada que recolorar');
    assert.ok(!/prefers-color-scheme/.test(texto), a.id + ': su color cambiaria segun el tema del sistema');
  }
  /* solo los proyectos: nada de clientes, redes ni banderas */
  const rutas = M.ACTIVOS.map((a) => a.ruta || '').join(' ');
  assert.ok(!/partners|icons\/|flag-|instagram|mini-logo/.test(rutas), 'solo logos de sus proyectos');
  assert.ok(M.TONOS.every((t) => SV.colorValido(t.hex)) && M.FONDOS.every((f) => f.hex === null || SV.colorValido(f.hex)));
  assert.ok(M.TAMANOS.every((n) => n <= M.TAMANO_MAX) && M.TAMANO_MAX <= 4096);
  for (const t of M.TONOS) assert.ok(es.panel.marca.tonos[t.id], t.id);
  for (const f of M.FONDOS) assert.ok(es.panel.marca.fondos[f.id], f.id);
  for (const k of ['svg', 'png']) assert.ok(es.panel.marca.formatos[k], k);
  assert.ok(es.panel.marca.tamanoPx.includes('{n}'));
});
ok('Brand Assets: recolorar, fondo, margen y medida (las piezas puras)', () => {
  const svg = '<svg width="10" height="20" viewBox="0 0 10 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 20" fill="white" fill-rule="evenodd"/><path d="M1 1" stroke="currentColor"/><path d="M2 2" fill="none"/></svg>';
  const r = SV.recolorar(svg, '#FF3B3B');
  assert.equal((r.match(/fill="#FF3B3B"/g) || []).length, 1);
  assert.match(r, /stroke="#FF3B3B"/);
  assert.match(r, /fill-rule="evenodd"/, 'no toca fill-rule');
  assert.equal((r.match(/fill="none"/g) || []).length, 2, '«none» se queda');
  assert.throws(() => SV.recolorar(svg, 'rojo'));
  assert.throws(() => SV.recolorar(svg, '#FF3B3B" onload="x'));
  assert.equal(SV.normalizarColor(' 00ff66 '), '#00ff66');
  assert.equal(SV.normalizarColor('nada'), 'nada');
  const caja = SV.leerCaja(svg);
  assert.deepEqual(caja, { x: 0, y: 0, w: 10, h: 20 });
  const f = SV.conFondo(svg, caja, '#050806', 0.1);
  assert.deepEqual(f.caja, { x: -2, y: -2, w: 14, h: 24 });
  assert.match(f.svg, /<svg viewBox="-2 -2 14 24"[^>]*>/);
  assert.ok(!/ width="10"| height="20"/.test(f.svg.match(/<svg\b[^>]*>/)[0]), 'quita el ancho y alto de siempre');
  assert.match(f.svg, /<rect x="-2" y="-2" width="14" height="24" fill="#050806"\/>/);
  assert.ok(!/<rect/.test(SV.conFondo(svg, caja, null).svg), 'sin fondo, sin rect');
  assert.throws(() => SV.conFondo(svg, caja, 'azul'));
  /* el espacio «muchisimo» (1 = una vez el lado mas largo por cada lado) cabe, y mas que eso se recorta */
  assert.deepEqual(SV.conFondo(svg, caja, null, 1).caja, { x: -20, y: -20, w: 50, h: 60 });
  assert.deepEqual(SV.conFondo(svg, caja, null, 9).caja, { x: -20, y: -20, w: 50, h: 60 }, 'tope');
  assert.deepEqual(M.ESPACIOS.map((e) => e.id), ['ninguno', 'poco', 'mucho', 'muchisimo']);
  assert.ok(M.ESPACIOS.every((e, i, a) => e.margen >= 0 && e.margen <= SV.MARGEN_MAX && (i === 0 || e.margen > a[i - 1].margen)), 'de menos a mas');
  for (const e of M.ESPACIOS) assert.ok(es.panel.marca.espacios[e.id], 'texto de ' + e.id);
  assert.deepEqual(SV.medidasPara(caja, 1000), { w: 500, h: 1000 });
  assert.deepEqual(SV.medidasPara(caja, 99999), { w: 2048, h: 4096 }, 'tope de 4096');
  assert.equal(SV.conMedida('<svg viewBox="0 0 1 1">', 5.4, 8.6), '<svg width="5" height="9" preserveAspectRatio="none" viewBox="0 0 1 1">', 'el fondo llena el lienzo aunque se redondee');
  assert.equal(SV.mejorFondo('#000000'), 'hueso'); assert.equal(SV.mejorFondo('#263B28'), 'hueso');
  assert.equal(SV.mejorFondo('#FFFFFF'), 'noche'); assert.equal(SV.mejorFondo('#00FF66'), 'noche'); assert.equal(SV.mejorFondo('nada'), 'noche');
  assert.deepEqual(SV.leerCaja('<svg width="100%" height="50%">'), null, 'un ancho en % no sirve para medir');
  assert.equal(SV.nombreDeArchivo({ id: 'Let Be', color: 'original', fondo: 'transparente', lado: 512, formato: 'svg' }), 'let-be.svg');
  assert.equal(SV.nombreDeArchivo({ id: 'mem', color: '#FFD60A', fondo: 'noche', lado: 1024, formato: 'png' }), 'mem-ffd60a-sobre-noche-1024px.png');
  assert.equal(SV.nombreDeArchivo({ id: 'x', color: 'original', fondo: 'transparente', espacio: 'mucho', lado: 1, formato: 'svg' }), 'x-espacio-mucho.svg');
  assert.equal(SV.nombreDeArchivo({ id: 'x', color: 'original', fondo: 'transparente', espacio: 'ninguno', lado: 1, formato: 'svg' }), 'x.svg');
  assert.ok(!/[^a-z0-9.-]/.test(SV.nombreDeArchivo({ id: '../x', color: '"><b>', fondo: '/', lado: 1, formato: 'png' })));
});
ok('Brand Assets: un SVG con guiones, enlaces, imagenes o cosas de afuera NO se pinta ni se baja', () => {
  const bien = (t) => assert.ok(SV.esSeguro(t), t);
  const mal = (t) => assert.ok(!SV.esSeguro(t), String(t).slice(0, 60));
  bien('<svg viewBox="0 0 1 1"><defs><clipPath id="a"><rect/></clipPath></defs><path clip-path="url(#a)" d="M0 0"/></svg>');
  bien('<svg viewBox="0 0 1 1"><style>.a{fill:#fff}</style><path class="a" d="M0 0"/></svg>');
  mal('<svg viewBox="0 0 1 1"><script>alert(1)</script></svg>');
  mal('<svg viewBox="0 0 1 1" onload="x()"><path d="M0 0"/></svg>');
  mal('<svg viewBox="0 0 1 1"><a href="https://x.com"><path d="M0 0"/></a></svg>');
  mal('<svg viewBox="0 0 1 1"><image href="https://x.com/a.png"/></svg>');
  mal('<svg viewBox="0 0 1 1"><foreignObject><div/></foreignObject></svg>');
  mal('<svg viewBox="0 0 1 1"><use href="#a"/></svg>');
  mal('<svg viewBox="0 0 1 1"><path fill="url(https://x.com/a)" d="M0 0"/></svg>');
  mal('<svg viewBox="0 0 1 1"><style>@import "https://x.com/a.css";</style></svg>');
  mal('<svg xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><svg:script>alert(1)</svg:script></svg>');
  mal('<svg viewBox="0 0 1 1"><path style="fill:u&#114;l(https://x.com)" d="M0 0"/></svg>');
  mal('<svg viewBox="0 0 1 1"><style>@\\69mport "https://x.com"</style></svg>');
  mal('<svg viewBox="0 0 1 1"><style>a{background:image-set("https://x.com/a.png" 1x)}</style></svg>');
  mal('<svg viewBox="0 0 1 1"><animate attributeName="href" values="https://x.com"/></svg>');
  mal('<svg viewBox="0 0 1 1"><feImage href="https://x.com/a.png"/></svg>');
  mal('<html><body>no soy un svg</body></html>');
  mal('');
  mal(null);
  mal('<svg viewBox="0 0 1 1">' + 'x'.repeat(2_100_000) + '</svg>');
});
ok('Brand Assets: la seccion esta en Developer-Mode, va a «Más» en el telefono y lo suyo no usa almacenamiento ni innerHTML', () => {
  const sec = S.SECCIONES.find((x) => x.id === 'marca');
  assert.ok(sec && sec.grupo === 'dev' && sec.admin && ICONS[sec.icono], 'seccion marca');
  assert.ok(S.HECHAS.includes('marca'));
  assert.ok(!S.enBarra('marca'), 'la barra del telefono esta llena a 4: «Brand Assets» sale en «Más»');
  assert.equal(es.panel.secciones.marca.titulo, 'Brand Assets');
  for (const k of ['pista', 'volver', 'color', 'colorFijo', 'original', 'otro', 'otroEtiqueta', 'otroAyuda', 'fondo', 'espacio', 'espacios', 'espacioAyuda', 'formato', 'tamano', 'preparando', 'bajar', 'listo', 'vista', 'sinFondo', 'piezas']) assert.ok(es.panel.marca[k], k);
  for (const k of ['archivo', 'imagen', 'color', 'bajar']) assert.ok(es.panel.marca.errores[k], k);
  assert.ok(es.panel.marca.listo.includes('{archivo}'));
  assert.match(leer('src/components/portal/Panel.astro'), /s\.id === 'marca' && <EditorMarca tx=\{p\.marca\} \/>/);
  assert.match(leer('src/scripts/portal/panel.js'), /marca: \(\) => import\('\.\/panel\/dev\/Marca\.js'\)/);
  for (const f of ['src/scripts/portal/panel/dev/Marca.js', 'src/scripts/portal/marca/svg.js']) {
    assert.ok(!/localStorage|sessionStorage|innerHTML|insertAdjacentHTML|eval\(|new Function|document\.write/.test(leer(f)), f);
  }
  /* los archivos que se bajan se sueltan: nada de direcciones temporales que se queden */
  assert.match(leer('src/scripts/portal/panel/dev/Marca.js'), /URL\.revokeObjectURL/);
  const html = leer('src/components/portal/dev/EditorMarca.astro');
  assert.ok(!/\sstyle=|\son[a-z]+=/.test(html), 'sin style= ni manejadores en linea (la politica de seguridad)');
  assert.ok(!/src="https?:/.test(html), 'las miniaturas son del propio sitio');
});
console.log('Tablero de Fraterni');
const TB = await cargar('src/data/portal/tablero.js');
const TM = await cargar('src/scripts/portal/tablero.js');
ok('Tablero: 4 ejes × 3 áreas × 5 dominios = 60, sin repetidos, con sus dibujos, y lo que no son casillas aparte', () => {
  assert.equal(TB.EJES.length, 4);
  assert.deepEqual(TB.EJES.map((e) => e.id).sort(), ['base', 'bond', 'center', 'terrain']);
  for (const e of TB.EJES) {
    assert.equal(e.areas.length, 3, e.id + ' tiene 3 areas');
    assert.match(e.color, /^#[0-9A-F]{6}$/);
    assert.ok(fs.existsSync(path.join(raiz, 'public', e.icono)), 'falta ' + e.icono);
    for (const a of e.areas) {
      assert.equal(a.dominios.length, 5, `${e.id}/${a.id} tiene 5 dominios`);
      for (const d of a.dominios) assert.ok(d.nombre && d.mide && /^[a-z]+(-[a-z]+)*$/.test(d.id), d.id);
    }
  }
  assert.equal(TB.DOMINIOS.length, 60);
  assert.equal(new Set(TB.IDS_DOMINIOS).size, 60, 'ningun dominio repetido');
  assert.equal(new Set(TB.EJES.flatMap((e) => e.areas.map((a) => a.id))).size, 12, 'doce areas distintas');
  /* los colores son los que dibujo el fundador (bridgeDiagram/4cornerstone.svg) */
  assert.deepEqual(Object.fromEntries(TB.EJES.map((e) => [e.id, e.color])), { center: '#4E5B35', bond: '#B68915', terrain: '#A80E0E', base: '#2D4962' });
  /* el Amor y los principios NO son casillas */
  for (const noCasilla of ['amor', 'fe', 'esperanza', 'proposito', 'caracter', 'presencia', 'conciencia', 'love']) assert.ok(!TB.IDS_DOMINIOS.includes(noCasilla), noCasilla);
  assert.equal(TB.PRINCIPIOS.length, 4); assert.equal(TB.PERMANENTES.length, 3);
  for (const x of [...TB.PRINCIPIOS, ...TB.PERMANENTES]) assert.ok(fs.existsSync(path.join(raiz, 'public', x.icono)), 'falta ' + x.icono);
  for (const f of Object.values(TB.FICHAS)) assert.ok(fs.existsSync(path.join(raiz, 'public', f)), 'falta ' + f);
  for (const f of Object.values(TB.FICHAS)) assert.match(fs.readFileSync(path.join(raiz, 'public', f), 'utf8'), /^<svg/, f);
});
ok('Tablero: la rueda — 60 sectores distintos dentro del circulo, cada eje en su cuarto', () => {
  const s = TM.sectoresDeLaRueda();
  assert.equal(s.length, 60);
  assert.equal(new Set(s.map((x) => x.d)).size, 60, 'ninguna forma repetida');
  assert.deepEqual(s.map((x) => x.id), TB.IDS_DOMINIOS, 'en el orden del catalogo');
  for (const x of s) {
    assert.match(x.d, /^M[-\d. ]+A[-\d. ]+L[-\d. ]+A[-\d. ]+Z$/, x.id);
    const dist = Math.hypot(x.mx - TB.RUEDA.centro, x.my - TB.RUEDA.centro);
    assert.ok(dist > TB.RUEDA.hueco && dist < TB.RUEDA.borde, `${x.id} cae en el anillo (${dist})`);
  }
  /* cuartos: el Centro arriba a la izquierda, el Lazo arriba a la derecha, el Entorno abajo a la derecha, la Base abajo a la izquierda */
  const cuarto = (id) => { const m = s.filter((x) => x.eje === id); const cx = m.reduce((t, x) => t + x.mx, 0) / m.length - 360, cy = m.reduce((t, x) => t + x.my, 0) / m.length - 360; return [Math.sign(cx), Math.sign(cy)]; };
  assert.deepEqual(cuarto('center'), [-1, -1]); assert.deepEqual(cuarto('bond'), [1, -1]);
  assert.deepEqual(cuarto('terrain'), [1, 1]); assert.deepEqual(cuarto('base'), [-1, 1]);
  /* los 5 anillos de cada area van de adentro hacia afuera */
  for (const e of TB.EJES) for (const a of e.areas) {
    const r = s.filter((x) => x.area === a.id).map((x) => Math.hypot(x.mx - 360, x.my - 360));
    assert.ok(r.every((v, i) => i === 0 || v > r[i - 1]), a.id + ' crece hacia afuera');
  }
});
ok('Tablero: tres niveles en la rueda (cuartos, areas, dominios) y la clave de arco en el area de la piedra', () => {
  const cu = TM.cuartosDeLaRueda(), ar = TM.areasDeLaRueda();
  assert.deepEqual(cu.map((x) => x.eje), TB.EJES.map((e) => e.id));
  assert.equal(ar.length, 12);
  assert.deepEqual(ar.map((x) => x.id), TB.EJES.flatMap((e) => e.areas.map((a) => a.id)));
  for (const a of ar) { assert.match(a.d, /^M[-\d. ]+A[-\d. ]+L[-\d. ]+A[-\d. ]+Z$/, a.id); assert.match(a.clave, /^M[-\d. ]+(L[-\d. ]+){3}Z$/, a.id + ' (la clave de arco son 4 puntos)'); }
  assert.equal(new Set(ar.map((x) => x.clave)).size, 12, 'cada area, su clave de arco');
  const astro = leer('src/components/portal/Tablero.astro'), css = leer('src/styles/tablero.css');
  for (const clase of ['tab__area', 'tab__cuarto', 'tab__clave-arco', 'tab__rotulo']) { assert.ok(astro.includes(clase) && css.includes('.' + clase), clase); }
  assert.match(css, /\.tab__clave-arco\[hidden\] \{ display: none; \}/, 'las claves de arco sin elegir no se ven');
  /* la piedra se elige de una lista de las 3 areas del eje */
  assert.match(astro, /<select[^>]*name="piedra"/);
  assert.ok(!/<input[^>]*name="piedra"/.test(astro), 'la piedra no se escribe');
  const sql10 = leer('supabase/010_tablero_piedra_area.sql');
  assert.match(sql10, /tablero_piedras_piedra_es_un_area/);
  for (const e of TB.EJES) assert.ok(sql10.includes(`(eje = '${e.id}' and piedra in (${e.areas.map((x) => `'${x.id}'`).join(', ')}))`), 'SQL 010: las areas de ' + e.id + ' son las del catalogo');
});
ok('Tablero: la base solo acepta estos 60 (SQL 009 idéntico al catálogo), es del admin y nada se sale', () => {
  const sql = leer('supabase/009_tablero.sql');
  const sinComentario = sql.split('\n').filter((l) => !/^\s*--/.test(l)).join('\n');
  const lista = (sinComentario.match(/clave\s+text not null check \(clave in \(([^)]*)\)\)/) || [])[1];
  assert.ok(lista, 'la lista de dominios');
  assert.deepEqual(lista.match(/'([a-z-]+)'/g).map((x) => x.slice(1, -1)), TB.IDS_DOMINIOS, 'la lista del SQL es la del catalogo, en orden');
  assert.match(sinComentario, /eje\s+text not null check \(eje in \('center', 'bond', 'terrain', 'base'\)\)/);
  assert.match(sinComentario, /semana\s+date not null check \(extract\(isodow from semana\) = 1\)/, 'la semana es un lunes');
  assert.match(sinComentario, /unique \(user_id, semana, clave\)/);
  assert.match(sinComentario, /unique \(user_id, eje, desde\)/);
  /* las reglas nuevas, con nombre y fuera de create table: se ponen aunque la tabla ya exista y volver a pegar no falla */
  for (const c of ['tablero_lecturas_semana_rango', 'tablero_piedras_desde_rango', 'tablero_piedras_no_vacia']) {
    assert.match(sinComentario, new RegExp(`drop constraint if exists ${c};`), 'borra ' + c);
    assert.match(sinComentario, new RegExp(`add constraint ${c}`), 'pone ' + c);
  }
  assert.match(sinComentario, /btrim\(piedra\) <> ''/);
  assert.ok(sinComentario.includes(`date '${TM.FECHA_MIN}'`) && sinComentario.includes(`date '${TM.FECHA_MAX}'`), 'los limites del SQL son los del modelo');
  assert.match(sinComentario, /array\['tablero_lecturas', 'tablero_piedras'\]/);
  assert.match(sinComentario, /revoke all on table public\.%I from anon, authenticated/);
  assert.match(sinComentario, /user_id = \(select auth\.uid\(\)\) and \(select public\.es_admin\(\)\)/g);
  assert.ok(!/drop table|truncate|esta_aprobado|to anon/i.test(sinComentario), 'nada destructivo ni abierto');
  assert.match(leer('supabase/990_comprobar_rls.sql'), /tablero_lecturas/);
  assert.ok(leer('supabase/003_privado.sql').includes('diario_solo_lo_mio') || /_solo_lo_mio/.test(leer('supabase/003_privado.sql')), '003 no se toca');
});
ok('Tablero: semanas (lunes, hora local) y lo que se manda a la base', () => {
  /* las cuentas de semana no dependen de la zona de quien las hace (Bogota no cambia la hora; Madrid y Auckland, si) */
  const TZ0 = process.env.TZ;
  try {
    for (const tz of ['America/Bogota', 'Europe/Madrid', 'Pacific/Auckland', 'America/Los_Angeles']) {
      process.env.TZ = tz;
      assert.equal(TM.lunesDe('2026-10-30'), '2026-10-26', tz);
      assert.equal(TM.lunesDe('2026-11-01'), '2026-10-26', tz);
      assert.equal(TM.sumarSemanas('2026-03-23', 1), '2026-03-30', tz + ' (cambio de hora en marzo)');
      assert.equal(TM.sumarSemanas('2026-10-26', 1), '2026-11-02', tz + ' (cambio de hora en octubre/noviembre)');
      assert.equal(TM.semanaDe(new Date(2026, 9, 25, 23, 59)), '2026-10-19', tz);
    }
  } finally { if (TZ0 === undefined) delete process.env.TZ; else process.env.TZ = TZ0; }
  assert.equal(TM.lunesDe('2026-10-30'), '2026-10-26');            // viernes → su lunes
  assert.equal(TM.lunesDe('2026-10-26'), '2026-10-26');
  assert.equal(TM.lunesDe('2026-11-01'), '2026-10-26');            // domingo → el lunes de antes
  assert.equal(TM.lunesDe('2026-03-01'), '2026-02-23');            // cruza de mes
  assert.equal(TM.lunesDe('2027-01-01'), '2026-12-28');            // cruza de año
  assert.equal(TM.lunesDe('2024-03-03'), '2024-02-26');            // año bisiesto
  assert.equal(TM.sumarSemanas('2026-10-26', 1), '2026-11-02');
  assert.equal(TM.sumarSemanas('2026-10-26', -9), '2026-08-24');
  assert.equal(TM.sumarSemanas('2026-03-23', 1), '2026-03-30');    // por el cambio de hora no se corre un dia
  assert.equal(TM.semanaDe(new Date(2026, 9, 25, 23, 59)), '2026-10-19');   // domingo de noche, hora local: sigue siendo la semana del 19
  assert.equal(TM.semanaDe(new Date(2026, 9, 26, 0, 1)), '2026-10-26');
  assert.ok(TM.esLunes('2026-10-26') && !TM.esLunes('2026-10-27') && !TM.esLunes('2026-02-30') && !TM.esLunes('hoy'));
  const bien = { semana: '2026-10-26', clave: 'identity', cargue: true, nota: '  ok​ ' };
  assert.deepEqual(TM.validarLectura(bien), { ok: true, valor: { semana: '2026-10-26', clave: 'identity', cargue: true, nota: 'ok' } });
  assert.equal(TM.validarLectura({ ...bien, semana: '2026-10-27' }).error, 'tableroSemana');
  assert.equal(TM.validarLectura({ ...bien, clave: 'amor' }).error, 'generico', 'el Amor no es casilla');
  assert.equal(TM.validarLectura({ ...bien, semana: '1999-12-27' }).error, 'tableroSemana', 'antes de lo que la base acepta');
  assert.equal(TM.validarLectura({ ...bien, semana: '2100-01-04' }).error, 'tableroSemana', 'despues de lo que la base acepta');
  assert.equal(TM.validarLectura({ ...bien, semana: TM.FECHA_MIN }).ok, true);
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: 'root', desde: '1999-01-01' }).error, 'tableroSemana');
  assert.equal(TM.validarLectura({ ...bien, cargue: 'si' }).error, 'generico', 'solo cargue o no cargue: sin medios');
  assert.equal(TM.validarLectura({ ...bien, cargue: 2 }).error, 'generico');
  assert.equal(TM.validarLectura({ ...bien, nota: 'x'.repeat(900) }).valor.nota.length, TM.NOTA_MAX);
  /* la piedra angular de un eje es UNA DE SUS TRES AREAS: se elige, no se escribe */
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: 'root', desde: '2026-10-30' }).valor.piedra, 'root');
  for (const e of TB.EJES) assert.deepEqual(TM.areasDelEje(e.id), e.areas.map((a) => a.id));
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: 'essence', desde: '2026-10-30' }).error, 'generico', 'un area de otro eje no vale');
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: 'Mis padres', desde: '2026-10-30' }).error, 'generico', 'texto libre no vale');
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: 'identity', desde: '2026-10-30' }).error, 'generico', 'un dominio no es un area');
  assert.equal(TM.validarPiedra({ eje: 'dios', piedra: 'root', desde: '2026-10-30' }).error, 'generico');
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: '', desde: '2026-10-30' }).error, 'tableroPiedraVacia');
  assert.equal(TM.validarPiedra({ eje: 'bond', piedra: 'root', desde: 'ayer' }).error, 'tableroSemana');
  for (const k of ['tableroSemana', 'tableroPiedraVacia']) assert.ok(es.panel && T.tp('es').errores[k], k);
});
ok('Tablero: resumen por eje y piedra angular vigente con su historia', () => {
  const r = TM.resumen([{ clave: 'identity', cargue: true }, { clave: 'paradigms', cargue: false }, { clave: 'sleep', cargue: true }]);
  assert.deepEqual(r.center, { cargue: 1, noCargue: 1, sinRevisar: 13, total: 15 });
  assert.deepEqual(r.terrain, { cargue: 1, noCargue: 0, sinRevisar: 14, total: 15 });
  assert.deepEqual(r.todo, { cargue: 2, noCargue: 1, sinRevisar: 57, total: 60 });
  const p = TM.piedrasDe([
    { eje: 'bond', piedra: 'Mi pareja', desde: '2025-02-01' }, { eje: 'bond', piedra: 'Mis padres', desde: '2026-01-05' },
    { eje: 'bond', piedra: 'Del futuro', desde: '2099-01-01' }, { eje: 'base', piedra: 'Mi oficio', desde: '2026-03-01' }
  ], '2026-10-30');
  assert.equal(p.bond.actual.piedra, 'Mis padres', 'la vigente es la mas reciente sin pasarse de hoy');
  assert.deepEqual(p.bond.anteriores.map((x) => x.piedra), ['Mi pareja']);
  assert.equal(p.center.actual, null);
  assert.equal(p.base.actual.piedra, 'Mi oficio');
});
await ok('Tablero: el panel, el backend real y el de prueba tienen la misma forma, y nada de HTML escrito a mano ni almacenamiento', async () => {
  assert.ok(S.HECHAS.includes('tablero'));
  assert.match(leer('src/scripts/portal/panel.js'), /tablero: \(\) => import\('\.\/panel\/Tablero\.js'\)/);
  assert.match(leer('src/components/portal/Panel.astro'), /s\.id === 'tablero' && <Tablero/);
  const real = leer('src/scripts/portal/real.js'), demo = leer('src/scripts/portal/demo.js'), back = leer('src/scripts/portal/backend.js');
  for (const m of ['lecturas', 'historial', 'marcar', 'quitar', 'piedras', 'ponerPiedra']) {
    assert.match(real, new RegExp(`async ${m}\\(`), 'real: ' + m);
    assert.match(demo, new RegExp(`async ${m}\\(`), 'demo: ' + m);
    assert.ok(back.includes(m + '('), 'backend.js documenta ' + m);
  }
  const js = leer('src/scripts/portal/panel/Tablero.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/innerHTML|insertAdjacentHTML|localStorage|sessionStorage|document\.write|eval\(|new Function|Math\.random/.test(js), 'Tablero.js');
  const astro = leer('src/components/portal/Tablero.astro');
  assert.ok(!/ style=|set:html|<script/.test(astro), 'sin estilos puestos a mano, sin set:html, sin script');
  /* todos los textos que usa existen */
  const tx = T.tp('es').panel.tablero;
  for (const m of js.matchAll(/this\.tx\.([a-zA-Z]+)(?:\.([a-zA-Z]+))?/g)) {
    assert.ok(m[1] in tx, 'tx.' + m[1]);
    if (m[2] && typeof tx[m[1]] === 'object') assert.ok(m[2] in tx[m[1]], `tx.${m[1]}.${m[2]}`);
  }
  for (const m of astro.matchAll(/\btx\.([a-zA-Z]+)(?:\.([a-zA-Z]+))?/g)) {
    assert.ok(m[1] in tx, 'astro tx.' + m[1]);
    if (m[2] && typeof tx[m[1]] === 'object') assert.ok(m[2] in tx[m[1]], `astro tx.${m[1]}.${m[2]}`);
  }
});
console.log('Animaciones en video');
const AN = await cargar('src/data/portal/animaciones.js');
const LL = await cargar('src/scripts/portal/animacion/lluvia.js');
/* Un «lienzo» de mentira que apunta cada llamada: sirve para comprobar que el dibujo es el mismo siempre */
const grabadora = () => {
  const registro = [];
  const ctx = new Proxy({}, {
    get: (o, k) => ((k === 'createRadialGradient' || k === 'createLinearGradient') ? (...a) => { registro.push(k + JSON.stringify(a)); return { addColorStop: (...b) => registro.push('stop' + JSON.stringify(b)) }; }
      : (...a) => registro.push(String(k) + JSON.stringify(a))),
    set: (o, k, v) => { registro.push(String(k) + '=' + (typeof v === 'object' ? 'objeto' : v)); return true; }
  });
  return { ctx, registro };
};
const rastro = (semilla, modo, cuadros = 80) => {
  const letra = { ancho: 100, alto: 100, dentro: (x, y) => (x - 50) ** 2 + (y - 50) ** 2 < 1600 };
  const { ctx, registro } = grabadora();
  const sim = LL.crearLluvia({ ancho: 1280, alto: 720, azar: LL.crearAzar(semilla), letra, modo, duracionMs: 6000 });
  const pasos = [];
  for (let n = 0; n < cuadros; n++) { sim.avanzar(1000 / 30); pasos.push(sim.pasos); sim.pintar(ctx); }
  return { huella: crypto.createHash('sha1').update(registro.join('|')).digest('hex'), pasos, llamadas: registro.length, letra: sim.letra };
};
ok('Animaciones: la misma semilla dibuja EXACTAMENTE lo mismo, otra semilla otra cosa, y la letra se descifra', () => {
  const a = rastro(7, 'entrada'), b = rastro(7, 'entrada'), c = rastro(8, 'entrada');
  assert.equal(a.huella, b.huella, 'misma semilla, mismo dibujo');
  assert.notEqual(a.huella, c.huella, 'otra semilla, otro dibujo');
  assert.deepEqual(a.pasos, b.pasos);
  assert.ok(a.llamadas > 50_000, 'dibuja de verdad: ' + a.llamadas);
  assert.ok(a.pasos.some((n) => n > 0), 'la lluvia da pasos (el sonido los usa)');
  const larga = rastro(7, 'salida', 130);       // pasados los 3.2 s la letra ya esta entera
  assert.equal(larga.letra, 1, 'la letra llega a descifrarse');
  for (const modo of ['entrada', 'carga', 'salida']) assert.ok(rastro(3, modo, 20).llamadas > 1000, modo);
  assert.ok(rastro(7, 'carga').huella !== a.huella && rastro(7, 'salida').huella !== a.huella, 'cada modo se ve distinto');
});
ok('Animaciones: la Alef en blanco y negro es una terminal normal (sin verde, ni amarillo, ni rojo, fondo negro puro)', () => {
  const colores = (paleta, modo) => {
    const letra = { ancho: 100, alto: 100, dentro: (x, y) => (x - 50) ** 2 + (y - 50) ** 2 < 1600 };
    const { ctx, registro } = grabadora();
    const sim = LL.crearLluvia({ ancho: 1280, alto: 720, azar: LL.crearAzar(5), letra, modo, duracionMs: 6000, paleta });
    for (let n = 0; n < 130; n++) { sim.avanzar(1000 / 30); sim.pintar(ctx); }
    return new Set(registro.filter((r) => r.startsWith('fillStyle=')).map((r) => r.slice(10).toLowerCase()));
  };
  const bn = colores('bn', 'entrada'), color = colores(undefined, 'entrada');
  assert.ok(bn.has('#000000'), 'fondo negro puro');
  for (const c of ['#00ff66', '#ffd60a', '#ff3b3b', '#050806', '#f1efe9']) assert.ok(!bn.has(c), 'sin ' + c);
  assert.ok(color.has('#00ff66') && !color.has('#000000'), 'la de color sigue verde');
  assert.ok(colores('bn', 'carga').has('#ffffff') && !colores('bn', 'carga').has('#ffd60a'), 'ni el barrido de la carga es amarillo');
  const a = AN.ANIMACIONES.find((x) => x.id === 'lluvia-alef-bn');
  assert.ok(a && a.paleta === 'bn' && a.motor === 'lluvia' && a.letra === 'logo' && a.modo === 'entrada');
});
ok('Animaciones: los signos son los del fondo del portal, y la letra termina antes del desvanecido final del video mas corto', () => {
  const sacar = (t) => ['HEBREO', 'GRIEGO', 'ARAMEO', 'CODIGO'].map((n) => (t.match(new RegExp(`const ${n} = '([^']*)'`)) || [])[1]);
  const fondo = sacar(leer('src/scripts/portal/fondo.js'));
  const lluvia = sacar(leer('src/scripts/portal/animacion/lluvia.js'));
  assert.ok(fondo.every(Boolean) && fondo.join('|') === lluvia.join('|'), 'fondo.js y lluvia.js usan los mismos signos');
  const corto = Math.min(...AN.DURACIONES) * 1000;
  assert.ok(LL.TIEMPO.letraInicio + LL.TIEMPO.letraMs <= corto - LL.TIEMPO.sale, 'la letra queda entera antes del desvanecido');
  assert.ok(LL.TIEMPO.entra > 0 && LL.TIEMPO.sale > 0);
});
ok('Animaciones: las opciones son pares (H.264), el 4K es 3840×2160 y cada una tiene su texto', () => {
  const m = (f, c) => AN.medidasDeSalida(AN.FORMATOS.find((x) => x.id === f), AN.CALIDADES.find((x) => x.id === c));
  assert.deepEqual([m('horizontal', '720').w, m('horizontal', '720').h], [1280, 720]);
  assert.deepEqual([m('horizontal', '1080').w, m('horizontal', '1080').h], [1920, 1080]);
  assert.deepEqual([m('horizontal', '2160').w, m('horizontal', '2160').h], [3840, 2160]);
  assert.deepEqual([m('vertical', '1080').w, m('vertical', '1080').h], [1080, 1920]);
  assert.deepEqual([m('cuadrado', '2160').w, m('cuadrado', '2160').h], [2160, 2160]);
  for (const f of AN.FORMATOS) for (const c of AN.CALIDADES) {
    const s = AN.medidasDeSalida(f, c);
    assert.ok(s.w % 2 === 0 && s.h % 2 === 0, `${f.id} ${c.id}: ${s.w}×${s.h} no es par`);
    assert.equal(Math.min(s.w, s.h), c.lado, 'el lado corto es la calidad');
  }
  assert.equal(new Set(AN.ANIMACIONES.map((a) => a.id)).size, AN.ANIMACIONES.length);
  assert.equal(new Set(AN.ANIMACIONES.map((a) => a.semilla)).size, AN.ANIMACIONES.length, 'cada una, su semilla');
  for (const a of AN.ANIMACIONES) {
    assert.ok(a.nombre && a.linea && ['lluvia', 'papiro', 'rosa', 'salto'].includes(a.motor) && ['noche', 'papiro'].includes(a.vista) && a.vistaSegundos > 0, a.id);
    if (a.motor === 'lluvia') assert.ok(['entrada', 'carga', 'salida'].includes(a.modo) && ['logo', 'mem', 'tav'].includes(a.letra), a.id);
    else assert.ok(ICONS[a.icono], a.id + ': su icono');
  }
  const v = es.panel.marca.video;
  for (const f of AN.FORMATOS) assert.ok(v.formatos[f.id], f.id);
  for (const c of AN.CALIDADES) assert.ok(v.calidades[c.id], c.id);
  for (const k of ['vista', 'vistaAlt', 'pantalla', 'calidad', 'duracion', 'duraciones', 'sonido', 'sonidoNo', 'peso', 'hacer', 'cancelar', 'mantener', 'listo', 'cancelado', 'sinSoporte', 'noPuede']) assert.ok(v[k], k);
  for (const k of ['video', 'sonido', 'archivo']) assert.ok(v.progreso[k], k);
  assert.ok(v.duraciones.includes('{n}') && v.peso.includes('{mb}') && v.listo.includes('{archivo}'));
  for (const k of ['video', 'lienzo']) assert.ok(v.errores[k], k);
  assert.ok(es.panel.marca.errores.video && es.panel.marca.animaciones && es.panel.marca.animacionesLinea);
  assert.ok(AN.AUDIO.frecuencia === 48000 && AN.AUDIO.canales === 2 && AN.FPS === 30);
});
ok('Animaciones: la libreria de MP4 va con version EXACTA, se carga solo al exportar, y lo nuevo no abre hilos ni usa almacenamiento ni HTML escrito a mano', () => {
  const pkg = JSON.parse(leer('package.json'));
  assert.match(pkg.dependencies.mediabunny, /^\d+\.\d+\.\d+$/, 'sin ^ ni ~: ' + pkg.dependencies.mediabunny);
  const lock = JSON.parse(leer('package-lock.json'));
  assert.equal(lock.packages['node_modules/mediabunny'].version, pkg.dependencies.mediabunny, 'el lock coincide');
  assert.equal(lock.packages['node_modules/mediabunny'].license, 'MPL-2.0');
  /* mediabunny entra SOLO con import() dentro de exportarVideo: ningun import estatico en el portal */
  const todos = archivos('src', (r) => /\.(js|astro)$/.test(r));
  const estaticos = todos.filter((f) => /^\s*import\b[^\n]*from\s+['"]mediabunny['"]/m.test(leer(f)));
  assert.deepEqual(estaticos, [], 'import estatico de mediabunny');
  const video = leer('src/scripts/portal/animacion/video.js');
  assert.equal((video.match(/import\('mediabunny'\)/g) || []).length, 1);
  for (const f of ['src/scripts/portal/animacion/lluvia.js', 'src/scripts/portal/animacion/sonido.js', 'src/scripts/portal/animacion/video.js', 'src/scripts/portal/panel/dev/MarcaVideo.js', 'src/scripts/portal/animacion/rosa.js', 'src/scripts/portal/animacion/hiperespacio.js', 'src/scripts/portal/animacion/sonidoRosa.js', 'src/scripts/portal/animacion/sonidoHiperespacio.js', 'src/scripts/portal/animacion/sonidoPapiro.js', 'src/scripts/portal/animacion/papiro.js']) {
    const t = leer(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/localStorage|sessionStorage|innerHTML|insertAdjacentHTML|eval\(|new Function|document\.write|new Worker|createObjectURL|WebAssembly|Math\.random/.test(t), f);
  }
  /* sin Math.random: todo el azar sale de la semilla (que el video salga igual cada vez) */
  assert.ok(!/Math\.random|Date\.now|performance\.now/.test(['lluvia', 'sonido', 'rosa', 'hiperespacio', 'sonidoRosa', 'sonidoHiperespacio', 'sonidoPapiro', 'papiro'].map((n) => leer(`src/scripts/portal/animacion/${n}.js`).replace(/\/\*[\s\S]*?\*\//g, '')).join('')));
  /* Mp4 en memoria, h264 + aac, y el audio no entra si no se pidio */
  assert.match(video, /codec: 'avc'/);
  assert.match(video, /codec: 'aac'/);
  assert.match(video, /if \(conSonido\)/);
  assert.match(video, /senal && senal\.aborted/);       // se puede cancelar
  /* 4K: no se le pregunta al codificador (en algunos equipos cuelga la pagina) */
  assert.match(video, /if \(c\.lado > 1080\) continue;/);
});
ok('Animaciones: cancelar corta en cualquier fase, un codificador atascado se corta solo, y la libreria lleva su aviso de licencia', () => {
  const v = leer('src/scripts/portal/animacion/video.js');
  assert.match(v, /const PLAZO_MS = \d+;/);
  const plazo = Number((v.match(/const PLAZO_MS = (\d+);/) || [])[1]);
  assert.ok(plazo >= 10000 && plazo <= 60000, 'plazo razonable: ' + plazo);
  for (const llamada of ['fuente.add(', 'sonido(', 'fuenteAudio.add(', 'output.finalize(']) {
    assert.ok(v.includes('esperar(' + llamada), llamada + ' pasa por esperar()');
  }
  assert.match(v, /await esperar\(output\.finalize\(\), senal\);\s*if \(senal && senal\.aborted\) throw new Error\('cancelado'\)/);
  assert.match(v, /alpha: 'discard'/);                                    // sin transparencia: ni se intenta
  assert.match(v, /if \(!DURACIONES\.includes\(duracion\)\) throw/);       // la duracion se comprueba tambien aqui
  const ui = leer('src/scripts/portal/panel/dev/MarcaVideo.js');
  assert.match(ui, /DURACIONES\.includes\(n\) \? n : 6/);
  assert.match(ui, /cancelarAhora\(\)/);
  assert.match(ui, /Date\.now\(\) - this\.inicio < 400/);                  // no se cancela por una tecla sostenida
  const v2 = es.panel.marca.video;
  for (const k of ['cancelando', 'avance']) assert.ok(v2[k], k);
  assert.ok(v2.errores.atascado);
  assert.match(leer('src/components/portal/dev/EditorMarca.astro'), /aria-label=\{tx\.video\.avance\}/);
  const terceros = leer('THIRD-PARTY.md');
  const pkg = JSON.parse(leer('package.json'));
  assert.ok(terceros.includes('mediabunny ' + pkg.dependencies.mediabunny) && terceros.includes('MPL-2.0') && terceros.includes('github.com/Vanilagy/mediabunny'), 'aviso de licencia al dia');
});
ok('Animaciones: la ficha nace apagada, se bloquea mientras trabaja, avisa sin leer cada cuadro y se puede cancelar', () => {
  const html = leer('src/components/portal/dev/EditorMarca.astro');
  assert.match(html, /data-marca-anim=\{a\.id\} aria-disabled="true"/);
  assert.match(html, /<progress class="marca__progreso" data-video-progreso/);
  assert.match(html, /data-video-cancelar hidden/);
  assert.match(html, /data-video-estado role="status"/);
  assert.match(html, /data-video-error role="alert" hidden/);
  const js = leer('src/scripts/portal/panel/dev/MarcaVideo.js');
  assert.match(js, /Math\.floor\(\(hecho \/ total\) \* 4\)/);        // la frase cambia por cuartos
  assert.match(js, /fieldset|FIELDSET/);
  assert.match(js, /this\.control\.abort\(\)/);
  assert.match(leer('src/scripts/portal/panel/dev/Marca.js'), /this\.cargaVideo \|\|= import\('\.\/MarcaVideo\.js'\)/);      // una sola carga y una sola ficha, aunque se pulse dos veces
});
const PA = await cargar('src/scripts/portal/animacion/papiro.js');
/* Capas de mentira (una por componente): lo unico que el movimiento necesita es su caja y algo que dibujar */
/* ---- La rosa, el libro que llega y el salto al hiperespacio ---- */
if (typeof Path2D === 'undefined') globalThis.Path2D = class { moveTo() {} lineTo() {} };
const RO = await cargar('src/scripts/portal/animacion/rosa.js');
const HI = await cargar('src/scripts/portal/animacion/hiperespacio.js');
const rosaRastro = (modo, semilla, duracionMs = 6000, cuadros = 150) => {
  const { ctx, registro } = grabadora();
  const lienzoDe = () => ({ getContext: () => ctx });
  const sim = RO.crearRosa({ ancho: 1280, alto: 720, azar: LL.crearAzar(semilla), duracionMs, escala: 1, lienzoDe, modo });
  for (let n = 0; n < cuadros; n++) { sim.avanzar(1000 / 30); sim.pintar(ctx); }
  return { huella: crypto.createHash('sha1').update(registro.join('|')).digest('hex'), llamadas: registro.length, sim };
};
ok('La rosa: sus trazos son LOS DE Rosa.astro (letra por letra), y el largo de un trazo se mide bien', () => {
  const astro = leer('src/components/Rosa.astro');
  const de = (clase) => (astro.match(new RegExp(`class="${clase}"[^>]* d="([^"]+)"`)) || [])[1];
  assert.equal(RO.ARO_A, de('carga__aro carga__aro--a'));
  assert.equal(RO.ARO_B, de('carga__aro carga__aro--b'));
  assert.equal(RO.NORTE, de('carga__norte'));
  assert.equal(RO.RAYADO, de('carga__rayado'));
  assert.equal(RO.SUR, de('carga__sur'));
  assert.equal(RO.PIVOTE, de('carga__pivote'));
  assert.equal(RO.LISTO, de('carga__listo'));
  assert.ok(Math.abs(RO.largoDe('M0 0L3 4') - 5) < 1e-9, 'una recta de 3-4-5');
  const aro = RO.largoDe(RO.ARO_A);
  assert.ok(aro > 420 && aro < 470, 'un aro de radio ~70 mide ~440: ' + aro);
  assert.throws(() => RO.largoDe('M0 0A5 5 0 0 1 10 0'), /trazo/, 'lo que no entiende, lo dice');
});
ok('La rosa: las curvas son las de carga.css y el libro llega a tiempo en 4, 6 y 10 s con una marca por pagina', () => {
  assert.equal(RO.dibujado(0), 0); assert.equal(RO.dibujado(0.5), 0.625); assert.equal(RO.dibujado(1), 0);
  assert.equal(RO.giroAro(0), -45); assert.equal(RO.giroAro(0.5), -180); assert.equal(RO.giroAro(1), -45);
  assert.equal(RO.escondida(0), 1); assert.equal(RO.escondida(0.2), 0); assert.equal(RO.escondida(0.8), 1);
  const m = RO.marcasDe(10), otra = RO.marcasDe(10);
  assert.deepEqual(m.map((x) => x.d), otra.map((x) => x.d), 'el mismo libro, la misma rosa');
  assert.equal(new Set(m.map((x) => x.d)).size, 10, 'cada marca, un poco distinta');
  assert.ok(m.every((x) => x.largo > 9 && x.largo < 20), 'marcas cortas');
  assert.ok(m[0].giro > 170 && m[0].giro < 190 && m[5].giro > 350 && m[5].giro < 370, 'repartidas desde arriba, hacia la derecha');
  for (const dur of [4000, 6000, 10000]) {
    const p = RO.tiempoLibro(dur);
    assert.equal(p.llegadas.length, 10);
    assert.ok(p.llegadas.every((t, i) => i === 0 || t > p.llegadas[i - 1]), 'una tras otra');
    assert.ok(p.llegadas[0] >= RO.LIBRO.entra, 'la primera llega despues de la entrada');
    assert.ok(p.listo > p.llegadas.at(-1), 'el «listo» es despues de la ultima');
    assert.ok(p.fin <= dur - RO.LIBRO.sale, `${dur} ms: el «listo» queda entero antes del desvanecido (${p.fin})`);
  }
  for (const id of ['la-rosa-de-los-vientos', 'el-libro-llega']) {
    const a = AN.ANIMACIONES.find((x) => x.id === id);
    assert.ok(a && a.motor === 'rosa' && ['brujula', 'libro'].includes(a.modo) && ICONS[a.icono], id);
  }
});
ok('La rosa: la tiza cubre lo mismo a 720p que a 4K, y sin lienzo no arranca; el salto no alarga la estela a 30 cuadros', () => {
  const cobertura = (escala) => {
    const { ctx, registro } = grabadora();
    RO.crearRosa({ ancho: 1280, alto: 720, azar: LL.crearAzar(31), duracionMs: 6000, escala, lienzoDe: () => ({ getContext: () => ctx }), modo: 'brujula' });
    const arcos = registro.filter((r) => r.startsWith('arc[')).map((r) => JSON.parse(r.slice(3)));
    const lado = Math.max(64, Math.round(Math.round(Math.min(1280, 720) * 0.56 * escala) * 0.94));
    return arcos.reduce((s, a) => s + Math.PI * a[2] * a[2], 0) / (lado * lado);
  };
  const [c1, c3] = [cobertura(1), cobertura(3)];
  assert.ok(c1 > 0.02 && c1 < 0.4, 'cobertura razonable: ' + c1);
  assert.ok(Math.abs(c1 - c3) / c1 < 0.1, `la misma a escala 1 y 3: ${c1} contra ${c3}`);
  assert.throws(() => RO.crearRosa({ ancho: 1280, alto: 720, azar: LL.crearAzar(1), duracionMs: 6000, escala: 1, lienzoDe: () => ({ getContext: () => null }) }), /lienzo/);
  const sim = HI.crearHiperespacio({ ancho: 1280, alto: 720, azar: LL.crearAzar(41), duracionMs: 6000 });
  const { ctx, registro } = grabadora();
  for (let n = 0; n < 100; n++) { sim.avanzar(1000 / 30); sim.pintar(ctx); }
  assert.equal(registro.filter((r) => r.startsWith('globalAlpha=')).at(-1), 'globalAlpha=1', 'deja el lienzo como lo encontro');
});
ok('La rosa: la misma semilla dibuja EXACTAMENTE lo mismo (la brujula y el libro), y el libro trae un evento por pagina y el «listo»', () => {
  for (const modo of ['brujula', 'libro']) {
    const a = rosaRastro(modo, 31), b = rosaRastro(modo, 31), c = rosaRastro(modo, 32);
    assert.equal(a.huella, b.huella, modo + ': misma semilla, mismo dibujo');
    assert.notEqual(a.huella, c.huella, modo + ': otra semilla, otra tiza');
    assert.ok(a.llamadas > 400, modo + ' dibuja de verdad: ' + a.llamadas);
  }
  const ev = rosaRastro('libro', 37, 6000, 1).sim.eventos;
  assert.equal(ev.filter((e) => e.tipo === 'pagina').length, 10);
  assert.equal(ev.filter((e) => e.tipo === 'listo').length, 1);
  assert.equal(rosaRastro('brujula', 31, 6000, 1).sim.eventos.length, 0, 'la brujula no cuenta paginas');
  assert.ok(rosaRastro('libro', 37).huella !== rosaRastro('brujula', 37).huella, 'cada escena se ve distinta');
});
const hiperRastro = (semilla, duracionMs = 6000, cuadros = 180) => {
  const { ctx, registro } = grabadora();
  const sim = HI.crearHiperespacio({ ancho: 1280, alto: 720, azar: LL.crearAzar(semilla), duracionMs });
  const vel = [];
  for (let n = 0; n < cuadros; n++) { sim.avanzar(1000 / 30); vel.push(sim.velocidad); sim.pintar(ctx); }
  return { huella: crypto.createHash('sha1').update(registro.join('|')).digest('hex'), llamadas: registro.length, vel };
};
ok('El salto al hiperespacio: acelera, salta y frena (y cabe en 4, 6 y 10 s), y sale igual con la misma semilla', () => {
  for (const dur of [4000, 6000, 10000]) {
    const x = HI.tiempos(dur);
    assert.ok(x.acelera[1] === x.salto[0] && x.salto[1] === x.frena[0] && x.frena[1] < dur, 'las partes van una tras otra y acaban antes del final');
    assert.ok(HI.velocidad(0, dur) < HI.velocidad(x.acelera[1] - 1, dur), 'acelera');
    assert.ok(HI.velocidad(x.salto[0] + 1, dur) >= 3.7, 'en el salto va a toda velocidad');
    assert.ok(HI.velocidad(x.frena[1] - 1, dur) < 0.05 && HI.velocidad(dur, dur) === 0, 'frena hasta quedarse quieto');
  }
  const a = hiperRastro(41), b = hiperRastro(41), c = hiperRastro(42);
  assert.equal(a.huella, b.huella, 'misma semilla, mismo dibujo');
  assert.notEqual(a.huella, c.huella, 'otra semilla, otras letras');
  assert.ok(a.llamadas > 3000, 'dibuja de verdad: ' + a.llamadas);
  assert.deepEqual(a.vel, b.vel);
  /* los signos son los de salto.js (el del sitio) */
  const de = (t) => [...t.matchAll(/\.\.\.'([^']+)'/g)].map((m) => m[1]).join('|');
  assert.ok(de(leer('src/scripts/portal/salto.js')).length > 20, 'se leen los signos de salto.js');
  assert.equal(de(leer('src/scripts/portal/animacion/hiperespacio.js')), de(leer('src/scripts/portal/salto.js')), 'hiperespacio.js usa los signos de salto.js');
  const an = AN.ANIMACIONES.find((x) => x.id === 'salto-al-hiperespacio');
  assert.ok(an && an.motor === 'salto' && ICONS[an.icono]);
});
const capasFalsas = () => Object.fromEntries(PA.COMPONENTES.map((c, i) => [c.id, { lienzo: { nombre: c.id }, x: 100 + i * 10, y: 80 + i * 5, w: 300, h: 200, ...(c.id === 'tablero' ? { lineas: [0, 1, 2, 3].map((k) => ({ nombre: 'linea' + k, width: 300, height: 200 })) } : {}) }]));
const papiroRastro = (semilla, duracionMs = 6000, cuadros = 140) => {
  const { ctx, registro } = grabadora();
  const lienzoDe = () => ({ getContext: () => ctx });
  const sim = PA.crearPapiro({ ancho: 1280, alto: 720, azar: LL.crearAzar(semilla), duracionMs, escala: 1, lienzoDe, capas: capasFalsas() });
  for (let n = 0; n < cuadros; n++) { sim.avanzar(1000 / 30); sim.pintar(ctx); }
  return { huella: crypto.createHash('sha1').update(registro.join('|')).digest('hex'), llamadas: registro.length, sim, registro };
};
ok('«El juego que el amor ya ganó»: usa SUS dibujos (el tablero, cinco piezas y los corazones), en ese orden, y sale igual con la misma semilla', () => {
  assert.deepEqual(PA.COMPONENTES.map((c) => c.id), ['tablero', 'clavos', 'moneda', 'lanza', 'corona', 'cruz', 'corazones']);
  assert.deepEqual([...new Set(PA.GUION.map((g) => g.capa))], PA.COMPONENTES.map((c) => c.id), 'el guion pone cada cosa, en orden');
  assert.deepEqual(PA.GUION.filter((g) => g.capa === 'tablero').map((g) => g.linea), [0, 1, 2, 3], 'el tablero se pinta linea por linea: cuatro');
  assert.equal(PA.LINEAS.length, 4);
  for (const l of PA.LINEAS) assert.ok(l.de.every((n) => n > 0 && n < 1080) && l.a.every((n) => n > 0 && n < 1080), 'las lineas caen dentro del dibujo');
  assert.ok(PA.GUION.filter((g) => g.tipo === 'linea').at(-1).t1 < PA.GUION.find((g) => g.capa === 'clavos').t0, 'el tablero esta entero antes de la primera pieza');
  for (const c of PA.COMPONENTES) assert.ok(fs.existsSync(path.join(raiz, 'public', c.url)), 'falta ' + c.url);
  for (const g of PA.GUION) assert.ok(g.t1 > g.t0 && g.t0 >= 0);
  assert.ok(PA.GUION.every((g, i) => i === 0 || g.t0 > PA.GUION[i - 1].t0), 'en orden de tiempo');
  assert.ok(PA.LATIDOS.every((b) => b >= PA.GUION.at(-1).t0), 'los latidos son de los corazones, despues de que aparecen');
  const a = papiroRastro(21), b = papiroRastro(21), c = papiroRastro(22);
  assert.equal(a.huella, b.huella, 'misma semilla, mismo dibujo');
  assert.notEqual(a.huella, c.huella, 'otra semilla, otro papel');
  assert.ok(a.llamadas > 1500, 'dibuja el papel y las piezas: ' + a.llamadas);
  /* cada pieza se dibuja: al final del video las siete capas han salido (el ultimo cuadro esta en el desvanecido) */
  const vistas = a.registro.filter((r) => r.startsWith('drawImage')).length;
  assert.ok(vistas >= 7 * 20, 'las capas se dibujan cuadro a cuadro: ' + vistas);
});
ok('«El juego que el amor ya ganó»: cada pixel del tablero es de UNA linea (los cruces los pinta la primera y no asoman trozos de las horizontales), y el pincel tiene la punta suave', () => {
  const [v0, v1, h0, h1] = PA.LINEAS;
  const en = (l, t, desvio = 0) => { const [x0, y0] = l.de, [x1, y1] = l.a; const n = Math.hypot(x1 - x0, y1 - y0); return [x0 + (x1 - x0) * t - (y1 - y0) / n * desvio, y0 + (y1 - y0) * t + (x1 - x0) / n * desvio]; };
  /* sobre el eje de cada linea (lejos de los cruces): es de ella */
  assert.equal(PA.duenoDeLinea(...en(v0, 0.1)), 0);
  assert.equal(PA.duenoDeLinea(...en(v1, 0.9)), 1);
  assert.equal(PA.duenoDeLinea(...en(h0, 0.05)), 2);
  assert.equal(PA.duenoDeLinea(...en(h1, 0.95)), 3);
  /* en el cruce de una vertical con una horizontal, la que llega antes (la vertical) se lleva el cruce... */
  const cruce = (v, h) => { for (let t = 0; t <= 1; t += 0.001) { const p = en(v, t); const d = Math.abs((p[0] - h.de[0]) * (h.a[1] - h.de[1]) - (p[1] - h.de[1]) * (h.a[0] - h.de[0])) / Math.hypot(h.a[0] - h.de[0], h.a[1] - h.de[1]); if (d < 1) return p; } return null; };
  const c = cruce(v0, h0);
  assert.ok(c, 'las rectas se cruzan');
  assert.equal(PA.duenoDeLinea(...c), 0, 'el cruce es de la vertical');
  /* ...pero un pixel de la horizontal a mas de RADIO_CRUCE de la vertical ya NO es de la vertical (antes asomaba) */
  const diente = [c[0] + (h0.a[0] - h0.de[0]) / Math.hypot(h0.a[0] - h0.de[0], h0.a[1] - h0.de[1]) * (PA.RADIO_CRUCE + 6), c[1] + (h0.a[1] - h0.de[1]) / Math.hypot(h0.a[0] - h0.de[0], h0.a[1] - h0.de[1]) * (PA.RADIO_CRUCE + 6)];
  assert.equal(PA.duenoDeLinea(...diente), 2, 'a un lado del cruce, sobre la horizontal: es de la horizontal');
  /* el pincel se pasa de las puntas y tiene pluma; y el tablero se parte en cuatro capas que se dibujan al terminar */
  assert.ok(PA.TRAZO.mas > 0 && PA.TRAZO.pluma > 0 && PA.TRAZO.pluma <= PA.TRAZO.mas, 'pluma <= mas: al acabar el trazo queda todo destapado');
  const { registro } = papiroRastro(21, 6000, 90);
  assert.ok(registro.some((r) => r.startsWith('createLinearGradient')), 'la punta del pincel es un degradado');
  assert.ok(registro.some((r) => r === 'globalCompositeOperation=destination-in'), 'y se destapa con destination-in');
  const t = leer('src/scripts/portal/animacion/papiro.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/ctx\.clip\(\)/.test(t) && !/ASIENTA/.test(t), 'ya no hay franjas con recorte ni un reemplazo final del tablero');
});
ok('«El juego que el amor ya ganó»: el juego empieza al acabar la entrada, cabe en 4, 6 y 10 s, la muestra lo enseña casi entero, y dibujar NO gasta azar', () => {
  const anim = AN.ANIMACIONES.find((a) => a.id === 'el-juego-que-el-amor-ya-gano');
  const nuevo = (dur, azar = LL.crearAzar(21)) => PA.crearPapiro({ ancho: 1280, alto: 720, azar, duracionMs: dur, escala: 1, lienzoDe: () => ({ getContext: () => grabadora().ctx }), capas: capasFalsas() });
  for (const dur of [4000, 6000, 10000]) {
    const ev = nuevo(dur).eventos;
    assert.equal(ev.length, PA.GUION.length + PA.LATIDOS.length);
    assert.ok(ev[0].t0 >= PA.PAPIRO.ENTRA_MS, `${dur} ms: lo primero (${Math.round(ev[0].t0)}) llega despues de la entrada`);
    const ultimo = Math.max(...ev.map((e) => e.t1));
    assert.ok(ultimo <= dur - PA.PAPIRO.SALE_MS + 1, `${dur} ms: lo ultimo (${Math.round(ultimo)}) acaba antes del desvanecido`);
  }
  assert.ok(Math.max(...nuevo(6000).eventos.map((e) => e.t1)) <= anim.vistaSegundos * 1000 + 700, 'la muestra enseña los corazones');
  /* dibujar es puro: ni una llamada al azar (si no, el video cambiaria segun cuantas veces se dibuje) */
  let usos = 0;
  const base = LL.crearAzar(21);
  const sim = nuevo(6000, () => { usos++; return base(); });
  const antes = usos;
  const { ctx } = grabadora();
  for (let n = 0; n < 12; n++) { sim.avanzar(1000 / 30); sim.pintar(ctx); }
  assert.equal(usos, antes, 'pintar() no llama al azar');
  /* la geometria: el cuadrado de 1080 queda centrado y ampliado */
  const g = PA.geometria(1280, 720);
  assert.ok(Math.abs(g.ox + 540 * g.e - 640) < 1e-6 && Math.abs(g.oy + 540 * g.e - 360) < 1e-6, 'centrado');
});
ok('«El juego que el amor ya ganó»: el papel es CLARO (el primero salio oscuro) y se entra y sale desde el color del papel', () => {
  const t = leer('src/scripts/portal/animacion/papiro.js');
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  for (const hex of (t.match(/addColorStop\([\d.]+, '(#[0-9A-F]{6})'\)/g) || []).map((m) => m.match(/#[0-9A-F]{6}/)[0])) assert.ok(lum(hex) > 0.5, 'papel claro: ' + hex + ' ' + lum(hex).toFixed(2));
  const velo = (t.match(/const VELO = '(#[0-9A-F]{6})'/) || [])[1];
  assert.ok(velo && lum(velo) > 0.7, 'se entra desde el papel, no desde lo oscuro: ' + velo);
  assert.ok(!/macizo/.test(t), 'los corazones se quedan como los dibujó (contorno y relleno casi transparente): sutiles');
  /* el latido y la aparicion de los corazones apenas se notan, y todo es ~22 % mas chico que la primera version (1.75) */
  assert.match(t, /const AMPLIA = 1[.]3[0-9]/);
  assert.match(t, /const s = 1 [+] 0[.]0[0-3] [*]/, 'el latido apenas agranda');
  assert.match(t, /globalAlpha = 0[.][5-7] [*] suave[(]q[)]/, 'los corazones no llegan a macizos');
});
ok('Lluvia: cada letra llueve en SU color (verde, amarillo, rojo)', () => {
  const t = leer('src/scripts/portal/animacion/lluvia.js');
  assert.match(t, /entrada: \{ color: VERDE, brillo: '0,255,102', estela: VERDE \}/);
  assert.match(t, /carga: \{ color: AMARILLO, brillo: '255,214,10', estela: AMARILLO \}/);
  assert.match(t, /salida: \{ color: ROJO, brillo: '255,59,59', estela: ROJO \}/);
});
ok('Sonido: lo comparte un estudio con sala de eco, compresor y fundidos; sin Math.random; la lluvia y el papiro lo usan', () => {
  const e = leer('src/scripts/portal/animacion/estudio.js');
  assert.match(e, /createConvolver\(\)/);
  assert.match(e, /createDynamicsCompressor\(\)/);
  assert.match(e, /maestro\.gain\.linearRampToValueAtTime\(0, duracion\)/);   // se va con un fundido
  for (const f of ['estudio', 'sonido', 'sonidoPapiro', 'papiro']) {
    const t = leer(`src/scripts/portal/animacion/${f}.js`).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/Math\.random|new Worker|innerHTML|localStorage|sessionStorage|eval\(|createObjectURL/.test(t), f);
  }
  assert.match(leer('src/scripts/portal/animacion/sonido.js'), /from '\.\/estudio\.js'/);
  assert.match(leer('src/scripts/portal/animacion/sonidoPapiro.js'), /from '\.\/estudio\.js'/);
  const v = leer('src/scripts/portal/animacion/video.js');
  assert.match(v, /animacion\.motor === 'papiro'/);
  assert.match(v, /sintetizarPapiro\(\{ duracion, eventos: sim\.eventos/);
});
ok('Brand Assets: Estáticos y Dinámicos (dos partes), Let Be con su logo NUEVO y su ícono, y sin el Lazo equivocado ni el Let Be viejo', () => {
  const html = leer('src/components/portal/dev/EditorMarca.astro');
  assert.match(html, /role="group" aria-label=\{tx\.grupo\}/);
  assert.match(html, /data-marca-ver="estaticos" aria-pressed="true"/);
  assert.match(html, /data-marca-ver="dinamicos" aria-pressed="false"/);
  assert.match(html, /data-marca-grupo="estaticos"/);
  assert.match(html, /data-marca-grupo="dinamicos" hidden/);
  const marca = leer('src/scripts/portal/panel/dev/Marca.js');
  assert.match(marca, /ver\(grupo\) \{/);
  assert.match(marca, /this\.ver\('estaticos'\)/);                 // al salir se vuelve a los estaticos
  for (const k of ['grupo', 'pistaDinamicos']) assert.ok(es.panel.marca[k], k);
  for (const k of ['estaticos', 'dinamicos']) assert.ok(es.panel.marca.grupos[k], k);
  const ids = M.ACTIVOS.map((a) => a.id);
  assert.ok(ids.includes('let-be') && ids.includes('let-be-icono'), 'Let Be: palabra e ícono');
  assert.ok(!ids.includes('let-be-color') && !fs.existsSync(path.join(raiz, 'public/assets/marca/let-be-color.svg')), 'el Let Be viejo ya no está');
  assert.ok(ids.includes('eje-lazo') && fs.readFileSync(path.join(raiz, 'public/assets/fraterni/ejes/lazo.svg'), 'utf8').includes('#E6C829'), 'El Lazo: el archivo correcto (bondIcon.svg, una tarjeta)');
  assert.ok(AN.ANIMACIONES.some((a) => a.id === 'el-juego-que-el-amor-ya-gano' && a.motor === 'papiro'));
});
ok('la bitacora: cada paso que se escribe tiene su texto', () => {
  const pasos = ['src/scripts/portal/entrar.js', 'src/scripts/portal/panel.js']
    .flatMap((f) => [...leer(f).matchAll(/log\.paso\('(\w+)'\)/g)].map((m) => m[1]));
  assert.ok(pasos.length >= 6);
  for (const p of pasos) assert.ok(typeof es.bitacora[p] === 'string' && es.bitacora[p], p);
});
ok('«Inicio»: la barra enlaza a la portada del idioma, en el portal y en el panel', () => {
  assert.match(leer('src/components/portal/BarraTerminal.astro'), /href=\{`\/\$\{idiomaDe\(lang\)\}\/`\}/);
  for (const f of ['src/components/portal/Tarjeta.astro', 'src/components/portal/Panel.astro']) {
    assert.match(leer(f), /<BarraTerminal\b[^>]*\blang=\{lang\}[^>]*\binicio=\{x\.inicio\}/, f);
  }
  assert.ok(es.inicio.nombre.toLowerCase().includes(es.inicio.texto.toLowerCase()), 'el nombre contiene lo que se ve (WCAG 2.5.3)');
  assert.match(es.inicio.texto, /volver/i, 'la frase entera a la vista, no solo «Inicio»');
});
ok('el salto al hiperespacio: sin telon verde de noche, y no hace esperar', () => {
  const b = leer('src/layouts/Base.astro');
  assert.match(b, /\{!noche && <Curtain \/>\}/, 'el portal no lleva el telon verde');
  assert.match(b, /curtain-noche/);
  assert.match(b, /js-llegada/);
  assert.match(b, /prefers-reduced-motion: reduce\)'\)\.matches\) h\.classList\.add\('js-llegada'\)/, 'con quietud no hay llegada');
  const s = leer('src/scripts/portal/salto.js');
  const ms = (n) => Number((s.match(new RegExp(`export const ${n} = (\\d+);`)) || [])[1]);
  assert.ok(ms('SALTO_MS') > 0 && ms('SALTO_MS') <= 450, 'SALTO_MS');
  assert.ok(ms('LLEGADA_MS') > 0 && ms('LLEGADA_MS') <= 700, 'LLEGADA_MS');
  assert.ok(!/ܐ/.test(s), 'sin arameo fuera del portal (no hay letra para el)');
  const site = leer('src/scripts/site.js');
  assert.match(site, /setTimeout\(\(\) => \{ location\.href = url\.href; \}, 420\)/, 'se navega a los 420 ms de siempre');
  assert.match(site, /if \(!e\.persisted\) return;\s*leaving = false;/, '«atrás» suelta los enlaces');
});
ok('la brujula: una sola pieza (Rosa) en el libro, el telon y la espera de la guardia', () => {
  assert.match(leer('src/components/Panels.astro'), /<Rosa prefijo="carga" idMarcas="book-load-ticks" \/>/);
  assert.match(leer('src/components/Curtain.astro'), /<Rosa prefijo="telon"/);
  assert.ok(!/curtain__mark|mark-bone/.test(leer('src/components/Curtain.astro')), 'la marca no va en el telon (no se rota ni se encierra)');
  for (const p of ['src/pages/[lang]/[contacto].astro', 'src/pages/[lang]/[agendar].astro']) assert.match(leer(p), /<EsperaRosa lang=\{lang\} \/>/, p);
  assert.match(leer('src/scripts/portal/guardia.js'), /\[data-guardia-espera\][\s\S]*?remove\(\)/);
});
ok('«atrás» no enseña una pagina vieja: el portal y el panel se recargan al volver de la memoria', () => {
  for (const f of ['src/scripts/portal/entrar.js', 'src/scripts/portal/panel.js']) {
    assert.match(leer(f), /addEventListener\('pageshow', \(e\) => \{ if \(e\.persisted\)[^}]*window\.location\.reload\(\)/, f);
  }
  assert.match(leer('src/scripts/portal/panel.js'), /function olvidar\(\)[\s\S]*?\[data-lista\][\s\S]*?replaceChildren\(\)/);
});

console.log('politica de contenido (CSP)');
const PC = await cargar('tools/politica-contenido.mjs');
ok('cada guion en linea entra por su huella; JSON y guiones de fuera no cuentan; nada de unsafe-inline/eval en script-src', () => {
  const html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><script>uno()</script><script type="module">dos()</script>'
    + '<script type="application/json">{"a":1}</script><script type="module" src="/_astro/x.js"></script>'
    + '<link rel="stylesheet" media="print" onload="this.media=\'all\'" href="https://fonts.googleapis.com/x"></head><body></body></html>';
  const r = PC.ponerPolitica(html, { supabase: URL_BUENA });
  const meta = r.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
  const script = meta.split('; ').find((d) => d.startsWith('script-src'));
  assert.equal((script.match(/'sha256-/g) || []).length, 3, 'dos guiones + el manejador de las letras');
  assert.ok(!/unsafe-inline|unsafe-eval|\*/.test(script), script);
  assert.match(meta, /object-src 'none'/);
  assert.match(meta, /frame-src 'self' https:\/\/www\.youtube-nocookie\.com(;|$)/);
  assert.match(meta, /base-uri 'self'/);
  assert.match(meta, new RegExp(`connect-src 'self' ${URL_BUENA} ${URL_BUENA.replace('https:', 'wss:')}`));
  assert.ok(r.indexOf('Content-Security-Policy') < r.indexOf('<script>uno()'), 'la politica va antes del primer guion');
});
ok('un manejador en linea que no es el de las letras PARA la compilacion (con cualquier comilla)', () => {
  const pag = (cuerpo) => `<!DOCTYPE html><head><meta charset="UTF-8"></head><body>${cuerpo}</body>`;
  assert.throws(() => PC.ponerPolitica(pag('<button onclick="alert(1)">x</button>')), /manejador/);
  assert.throws(() => PC.ponerPolitica(pag("<img src=x onerror='alert(1)'>")), /manejador/);
  assert.throws(() => PC.ponerPolitica(pag('<img src=x onerror=alert(1)>')), /manejador/);
  assert.throws(() => PC.ponerPolitica(pag('<img src=x onload="this.media=\'all\'" onerror="alert(1)">')), /manejador/);
  assert.throws(() => PC.ponerPolitica(pag('<script>var s = "<!--";</script>')), /guion/);
  /* un «onclick=» escrito DENTRO de un guion no es un manejador */
  assert.doesNotThrow(() => PC.ponerPolitica(pag('<script>const t = \' onclick="x"\';</script>')));
});
ok('cada marco (iframe) que el sitio abre esta permitido en frame-src', () => {
  const origenes = new Set();
  for (const f of archivos('src/scripts', (r) => r.endsWith('.js'))) {
    const t = leer(f);
    if (!/createElement\('iframe'\)/.test(t)) continue;
    for (const m of t.matchAll(/`(https:\/\/[^/`$]+)\//g)) if (/embed|player|video/.test(t.slice(m.index, m.index + 80))) origenes.add(m[1]);
  }
  assert.ok(origenes.size >= 1, 'no encontre el reproductor');
  for (const o of origenes) assert.ok(PC.MARCOS.includes(o), o);
});
ok('la compilacion pone la politica en todas las paginas (astro.config.mjs)', () => {
  const c = leer('astro.config.mjs');
  /* La politica va la ULTIMA: tambien protege las paginas de los idiomas apagados (tools/idiomas-apagados.mjs) */
  assert.match(c, /integrations: \[\s*idiomasApagados\([^\n]*\),\s*politicaDeContenido\(\{ supabase: supabaseUrl, juego: gameSupabaseUrl \}\)\s*\]/);
});
ok('lo compilado (dist/), si existe: TODAS las paginas llevan su politica', () => {
  const html = archivos('dist', (r) => r.endsWith('.html'));
  if (!html.length) return;
  const sin = html.filter((f) => !/<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'/.test(leer(f)));
  assert.deepEqual(sin, []);
});

console.log('SQL (forma, no sustituye a 990_comprobar_rls.sql)');
const sql = Object.fromEntries(archivos('supabase', (r) => r.endsWith('.sql')).map((f) => [path.posix.basename(f), leer(f)]));
const sinComentarioSql = (t) => t.replace(/^\s*--.*$/gm, '');
const base = ['001_perfiles_y_acceso.sql', '002_contenido.sql', '003_privado.sql', '004_almacen.sql', '007_desarrollo.sql'];
ok('estan los archivos de siempre', () => {
  for (const f of [...base, '900_semilla_admin.ejemplo.sql', '990_comprobar_rls.sql']) assert.ok(f in sql, f);
});
ok('TODA tabla creada tiene RLS encendido', () => {
  const todo = base.map((f) => sinComentarioSql(sql[f])).join('\n');
  const creadas = [...todo.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  const conRls = new Set([...todo.matchAll(/alter table public\.(\w+) enable row level security/g)].map((m) => m[1]));
  for (const m of todo.matchAll(/foreach t in array array\[([^\]]+)\]/g)) for (const nombre of m[1].matchAll(/'(\w+)'/g)) conRls.add(nombre[1]);
  assert.ok(creadas.length >= 10, 'solo ' + creadas.length);
  assert.deepEqual(creadas.filter((c) => !conRls.has(c)), []);
});
ok('toda funcion «security definer» fija su search_path', () => {
  for (const f of base) {
    const trozos = sinComentarioSql(sql[f]).split(/create or replace function/i).slice(1);
    for (const t of trozos) {
      const cabecera = t.split(/\$\$/)[0];
      if (/security definer/i.test(cabecera)) assert.match(cabecera, /set search_path\s*=\s*''/i, f + ': ' + cabecera.slice(0, 40).trim());
    }
  }
});
ok('«anon» solo lee: ningun insert, update, delete ni all para anon', () => {
  for (const f of base) {
    const t = sinComentarioSql(sql[f]);
    for (const g of t.matchAll(/grant\s[^;]*?\bto\b[^;]*;/gi)) {
      if (/\banon\b/i.test(g[0])) assert.ok(/^grant\s+(select|usage)\b/i.test(g[0].trim()) && !/\b(insert|update|delete|all|truncate)\b/i.test(g[0]), f + ': ' + g[0].slice(0, 60));
    }
  }
});
ok('nadie se hace admin ni cambia su estado desde la web', () => {
  const t = sinComentarioSql(sql['001_perfiles_y_acceso.sql']);
  assert.ok(!/create policy[^;]*on public\.admins[^;]*for\s+(insert|update|delete|all)/i.test(t));
  assert.ok(!/grant[^;]*\b(insert|update|delete)\b[^;]*on table public\.admins/i.test(t));
  assert.match(t, /grant update \(nombre, motivo\) on table public\.perfiles/);
  assert.ok(!/grant[^;]*update[^;(]*on table public\.perfiles/i.test(t.replace(/grant update \(nombre, motivo\)[^;]*;/g, '')));
  assert.match(t, /no puedes decidir sobre tu propia cuenta/);
});
ok('lo privado (003) solo se abre con «la fila es tuya Y eres el admin» (ni miembros, ni filas ajenas)', () => {
  const t = sinComentarioSql(sql['003_privado.sql']);
  const regla = /user_id = \(select auth\.uid\(\)\) and \(select public\.es_admin\(\)\)/g;
  assert.equal((t.match(regla) || []).length, 2, 'using y with check');
  assert.ok(!/esta_aprobado\(\)/.test(t), 'un miembro aprobado no escribe en lo privado');
  assert.ok(!/using \(\(select public\.es_admin\(\)\)\)/.test(t), 'ser admin, solo, no abre las filas de otros');
});
ok('006: ser admin pide el codigo (aal2), con el seguro contra quedarse fuera y la receta de deshacer', () => {
  const t = sql['006_admin_aal2.sql'];
  assert.ok(t, 'falta 006_admin_aal2.sql');
  const vivo = sinComentarioSql(t);
  assert.match(vivo, /create or replace function public\.es_admin\(\)[\s\S]*?security definer\s+set search_path = ''/);
  assert.match(vivo, /coalesce\(\(select auth\.jwt\(\)->>'aal'\), 'aal1'\) in \('aal2', 'aal3'\)\s+and exists \(\s*select 1 from public\.admins a where a\.user_id = \(select auth\.uid\(\)\)/);
  /* El seguro va ANTES de crear la funcion y en el mismo bloque: no se puede aplicar sin el. */
  const seguro = vivo.search(/raise exception/), crea = vivo.search(/create or replace function public\.es_admin/);
  assert.ok(seguro > 0 && crea > seguro, 'el seguro antes de crear');
  assert.match(vivo, /where not exists \(\s*select 1 from auth\.mfa_factors f\s+where f\.user_id = a\.user_id and f\.status = 'verified'/, 'todo admin con dispositivo');
  assert.match(vivo, /execute \$f\$/);
  assert.ok(!/esta_aprobado/.test(vivo));
  const deshacer = sinComentarioSql(sql['910_deshacer_006.sql'] || '');
  assert.match(deshacer, /create or replace function public\.es_admin\(\)/);
  assert.match(deshacer, /confirmo constant text := 'NO';/, 'el 910 viene apagado');
  assert.ok(deshacer.search(/raise exception/) < deshacer.search(/create or replace function/), 'el 910 se para antes de tocar nada');
  assert.match(deshacer, /delete from auth\.mfa_factors where user_id in \(select user_id from public\.admins\)/, 'deshacer borra los dispositivos');
  assert.match(sql['990_comprobar_rls.sql'], /es_admin_pide_codigo/);
});
ok('007: Developer-Mode escribe solo el admin, lo publicado lo lee cualquiera, y los PDF de borradores no salen', () => {
  const t = sinComentarioSql(sql['007_desarrollo.sql']);
  assert.match(t, /foreach t in array array\['biblioteca', 'casas', 'etapas'\]/);
  assert.match(t, /using \(\(select public\.es_admin\(\)\)\) with check \(\(select public\.es_admin\(\)\)\)/);
  assert.match(t, /for select to anon, authenticated using \(publicado\)/);
  assert.ok(!/drop table/i.test(t), 'nada se borra');
  /* El cajon de los PDF es privado y solo deja bajar los de libros publicados */
  assert.match(t, /values \('libros', 'libros', false\)/);
  assert.match(t, /"alef_libros_leer_publicados"[\s\S]*?where b\.publicado/);
  assert.match(t, /allowed_mime_types = array\['application\/pdf'\]/);
  /* Las mismas secciones reservadas que el modelo (Casa.RESERVADOS) */
  for (const s of ['work', 'projects', 'writing', 'about', 'contact', 'direct', 'meet', 'portal', 'status']) assert.ok(t.includes(`'${s}'`), s);
  for (const f of ['rutas_validas', 'claves_de_idioma']) assert.match(t, new RegExp(`function public\\.${f}\\([^)]*\\)[\\s\\S]*?immutable\\s+set search_path = ''`), f);
});
ok('008: los borradores los ve y los toca SOLO el admin; nadie sin entrar llega a ellos', () => {
  const t = sinComentarioSql(sql['008_borradores.sql']);
  assert.match(t, /create table if not exists public\.borradores/);
  assert.match(t, /alter table public\.borradores enable row level security/);
  assert.match(t, /revoke all on table public\.borradores from anon, authenticated/);
  assert.ok(!/grant[^;]*on table public\.borradores to[^;]*anon/.test(t), 'anon no tiene nada');
  assert.match(t, /create policy borradores_todo_el_admin on public\.borradores\s+for all to authenticated\s+using \(\(select public\.es_admin\(\)\)\)\s+with check \(\(select public\.es_admin\(\)\)\)/);
  assert.match(t, /tabla\s+text not null check \(tabla in \('biblioteca', 'casas', 'etapas'\)\)/);
  assert.match(t, /octet_length\(fila::text\) <= 2500000/, 'un borrador no puede ser enorme');
  assert.ok(!/drop table/i.test(t), 'nada se borra');
  /* La web sigue leyendo solo lo publicado: el PDF que baja es el de un libro publicado */
  assert.match(t, /"alef_libros_leer_publicados"[\s\S]*?where b\.publicado/);
  assert.match(t, /function public\.pdf_de_libro\([^)]*\)[\s\S]*?immutable\s+set search_path = ''/);
  /* Y el modelo pide lo mismo que la base: PDF con o sin su trozo al azar */
  assert.match(t, /\(-\[a-z0-9\]\{6,16\}\)\?\\\.pdf\$/);
  /* Cada borrador con la forma de su tabla, y una casa no cambia de clase */
  assert.match(t, /add constraint borradores_clase_check\s+check \(\(tabla = 'casas'\) = \(clase is not null\)\)/);
  assert.match(t, /create trigger casas_clase_fija before update on public\.casas/);
  /* Volver a pegar 007 despues de 008 no deshace el trozo al azar: las dos dicen lo mismo */
  const pdf = (s) => (s.match(/create or replace function public\.pdf_de_libro[\s\S]*?\$\$;/) || [''])[0];
  const leerPdf = (s) => (s.match(/create policy "alef_libros_leer_publicados"[\s\S]*?\);/) || [''])[0];
  const siete = sinComentarioSql(sql['007_desarrollo.sql']);
  assert.ok(pdf(t) && pdf(t) === pdf(siete), 'pdf_de_libro igual en 007 y 008');
  assert.ok(leerPdf(t) && leerPdf(t) === leerPdf(siete), 'la regla de leer los PDF igual en 007 y 008');
});
ok('el codigo de la app: seis numeros, y cada error de Supabase tiene su texto', () => {
  for (const b of ['123456', '123 456', ' 000000 ']) assert.ok(E.codigoValido(b), b);
  for (const m of ['12345', '1234567', 'abcdef', '12345a', '', null, undefined, 123456]) assert.ok(!E.codigoValido(m), String(m));
  for (const c of ['mfa_verification_failed', 'mfa_challenge_expired', 'mfa_ip_address_mismatch', 'insufficient_aal']) {
    const clave = E.claveDeError({ code: c });
    assert.ok(clave !== 'generico' && typeof es.errores[clave] === 'string', c);
  }
});
ok('el QR entra como imagen (img.src), nunca como HTML, y solo si es un SVG en data:', () => {
  assert.match(leer('src/scripts/portal/real.js'), /\/\^data:image\\\/svg\\\+xml\[;,\]\/\.test\(qr\)/);
  assert.match(leer('src/scripts/portal/panel/Seguridad.js'), /img\.src = r\.qr;/);
});
ok('la semilla es un ejemplo sin correo real, y las copias con correo no se suben', () => {
  assert.match(sql['900_semilla_admin.ejemplo.sql'], /TU_CORREO_AQUI/);
  for (const f of Object.keys(sql)) assert.ok(!/@(gmail|hotmail|outlook|yahoo)\.com/i.test(sql[f]), f);
  assert.match(leer('.gitignore'), /supabase\/900_semilla_admin\.sql/);
});

console.log('el taller de libros');
ok('Taller: esta en Developer-Mode, va a «Más» en el telefono, y Tiptap, pdf.js y Paged.js solo entran por su archivo', () => {
  const sec = S.SECCIONES.find((x) => x.id === 'taller');
  assert.ok(sec && sec.grupo === 'dev' && sec.admin && ICONS[sec.icono]);
  assert.ok(S.HECHAS.includes('taller'));
  assert.ok(!S.enBarra('taller'));
  assert.match(leer('src/scripts/portal/panel.js'), /taller: \(\) => import\('\.\/panel\/dev\/Taller\.js'\)/);
  const andar = (d) => fs.readdirSync(path.join(raiz, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const unicos = { '@tiptap/core': 'taller', 'pdfjs-dist': 'Pdf.js', mathlive: 'Formulas.js' };
  for (const f of andar('src').filter((x) => /\.(js|astro)$/.test(x))) {
    const t = leer(f);
    for (const [pq, donde] of Object.entries(unicos)) if (new RegExp(`from '${pq}|import\\('${pq}`).test(t)) assert.ok(f.includes(donde), `${pq} en ${f}`);
    if (f.includes('/taller')) assert.ok(!/innerHTML|insertAdjacentHTML|localStorage|sessionStorage|document\.write|eval\(|new Function/.test(t), f);
  }
  assert.ok(!/from '\.\/panel\/dev\/Taller/.test(leer('src/scripts/portal/panel.js')), 'solo se carga al abrirlo');
});
ok('Taller: el backend de verdad y el de prueba lo tienen en el mismo lugar, `be.taller`', () => {
  for (const f of ['src/scripts/portal/real.js', 'src/scripts/portal/demo.js']) assert.match(leer(f), /^ {4}taller: /m, `${f}: debe ir al primer nivel`);
});
ok('Taller: versiones exactas, y la hoja no esta en el mapa del sitio ni la encuentran los buscadores', () => {
  const pq = JSON.parse(leer('package.json'));
  for (const n of ['@tiptap/core', '@tiptap/pm', '@tiptap/starter-kit', '@tiptap/extension-text-style', '@tiptap/extension-superscript', '@tiptap/extension-subscript', 'pdfjs-dist', 'mathlive', 'katex']) {
    assert.match(pq.dependencies[n], /^\d+\.\d+\.\d+$/, n);
    assert.ok(leer('THIRD-PARTY.md').includes(n.split('/')[0]), `${n} en THIRD-PARTY.md`);
  }
  assert.match(leer('src/pages/taller-hoja.astro'), /noindex/);
  assert.ok(!leer('src/pages/sitemap.xml.js').includes('taller'));
  assert.match(leer('.github/workflows/astro.yml'), /copiar-pdfjs/);
  assert.match(leer('.github/workflows/astro.yml'), /test-taller/);
});
ok('012: todo es solo del admin, nadie sin entrar llega, el cajon es privado y las funciones fijan su ruta', () => {
  const sql = leer('supabase/012_taller.sql');
  for (const t of ['taller_obras', 'taller_capitulos', 'taller_piezas', 'taller_versiones']) assert.ok(sql.includes(`'${t}'`), t);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.%I from anon, authenticated/);
  assert.ok(!/grant [^;]* to anon/i.test(sql), 'nada para anon');
  assert.match(sql, /values \('taller', 'taller', false\)/);
  assert.equal((sql.match(/create or replace function/g) || []).length, (sql.match(/set search_path = ''/g) || []).length);
  assert.equal((sql.match(/create policy "alef_taller_admin/g) || []).length, 4);
  assert.ok(!/security definer/i.test(sql));
  assert.match(leer('supabase/990_comprobar_rls.sql'), /taller_versiones/);
});
ok('013: compartir con un enlace privado: solo el admin, nada para anon, sin «security definer», con sus topes', () => {
  const sql = sinComentarioSql(leer('supabase/013_publicar.sql'));
  for (const t of ['taller_ediciones', 'taller_enlaces']) { assert.ok(sql.includes(`'${t}'`), t); assert.ok(sql.includes(`public.${t}`), t); }
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.%I from anon, authenticated/);
  assert.match(sql, /grant select, insert, delete on table public\.%I to authenticated/);
  assert.match(sql, /using \(\(select public\.es_admin\(\)\)\) with check \(\(select public\.es_admin\(\)\)\)/);
  assert.ok(!/\bto anon\b/i.test(sql), 'nada para anon');
  assert.ok(!/security definer/i.test(sql), 'ninguna funcion «security definer»');
  assert.equal((sql.match(/create or replace function/g) || []).length, (sql.match(/set search_path = ''/g) || []).length);
  assert.ok(!/drop table/i.test(sql), 'nada se borra');
  /* del enlace, el admin solo cambia si esta apagado; la huella son 32 bytes; nunca mas de 90 dias; la carpeta sale de los ids */
  assert.match(sql, /grant update \(revocado\) on table public\.taller_enlaces to authenticated/);
  assert.ok(!/grant update on table public\.%I/.test(sql), 'ninguna tabla se abre a «update» entera');
  assert.match(sql, /octet_length\(hash\) = 32/);
  assert.match(sql, /vence <= creado \+ interval '90 days'/);
  assert.match(sql, /carpeta = 'taller\/' \|\| obra_id \|\| '\/ediciones\/' \|\| id \|\| '\/'/);
  assert.match(sql, /octet_length\(hojas::text\) <= 4000000/);
  assert.match(sql, /un enlace apagado no se enciende/);
  for (const s of ['vista', 'actividad']) assert.ok(sql.includes(`'${s}'`), s);
  /* la funcion de borde (llave de servicio): solo lo que necesita, y la cuenta de visitas por una funcion que no es «definer» */
  assert.match(sql, /grant select on public\.taller_ediciones, public\.taller_enlaces to service_role/);
  assert.match(sql, /grant update \(vistas, ultima_vista\) on public\.taller_enlaces to service_role/);
  assert.match(sql, /function public\.taller_contar_vista\(p_enlace uuid\)[\s\S]*?security invoker\s+set search_path = ''/);
  assert.match(sql, /revoke execute on function public\.taller_contar_vista\(uuid\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.taller_contar_vista\(uuid\) to service_role/);
  assert.match(sql, /interval '60 seconds'/);
  assert.match(sql, /vence es obligatorio/);
  assert.match(leer('supabase/990_comprobar_rls.sql'), /taller_enlaces/);
});
ok('014: publicar en Recursos: indice unico, `rev` que ignora libro_id, libro_id fijo, sin llave foranea ni «security definer»', () => {
  const sql = sinComentarioSql(leer('supabase/014_recursos.sql'));
  assert.match(sql, /create unique index if not exists taller_obras_libro_id_unico on public\.taller_obras \(libro_id\) where libro_id is not null/);
  assert.match(sql, /function public\.taller_subir_rev\(\)[\s\S]*?set search_path = ''/);
  assert.match(sql, /tg_table_name = 'taller_obras'[\s\S]*?new\.libro_id is distinct from old\.libro_id[\s\S]*?new\.rev := old\.rev/);
  assert.match(sql, /old\.libro_id is not null and new\.libro_id is distinct from old\.libro_id/);
  assert.match(sql, /drop trigger if exists taller_obras_libro_fijo/);
  assert.equal((sql.match(/create or replace function/g) || []).length, (sql.match(/set search_path = ''/g) || []).length);
  assert.ok(!/security definer/i.test(sql) && !/\bto anon\b/i.test(sql) && !/drop table|references public\.biblioteca/i.test(sql));
  assert.ok(!/alter table public\.taller_obras[^;]*foreign key/i.test(sql));
  assert.match(leer('supabase/990_comprobar_rls.sql'), /taller_obras_libro_id_unico/);
});
ok('014: nada del cliente escribe en public/books ni toca la compilacion: solo copia el PDF dentro del almacen y publica la fila', () => {
  const rec = leer('src/scripts/contenido/taller/Recursos.js'), rep = leer('src/scripts/contenido/taller/Repositorio.js');
  assert.ok(!/public\/books|writeFile|books\.py/.test(rec + rep));
  assert.match(rep, /\.copy\(plan\.nombreOrigen, plan\.nombreDestino, \{ destinationBucket: 'libros' \}\)/);
  assert.ok(!/\.copy\([^)]*(obraId|edicionId|rutaLibre)/.test(rep.replace(/plan\.nombre/g, '')), 'la copia solo usa el plan');
});
ok('013: la funcion de borde: una sola respuesta mala, la llave del entorno, el token no se escribe en ningun registro', () => {
  const ts = leer('supabase/functions/vista/index.ts'), nucleo = leer('supabase/functions/vista/nucleo.js'), leame = leer('supabase/functions/vista/README.md');
  assert.match(ts, /Deno\.env\.get\('SUPABASE_SERVICE_ROLE_KEY'\)/);
  assert.ok(!SECRETA.test(ts + nucleo) && !UN_JWT.test(ts + nucleo), 'ninguna llave escrita');
  assert.ok(!/console\.(log|info|warn|error|debug|trace)/.test(ts + nucleo), 'no escribe en ningun registro');
  assert.ok(!/status:\s*(400|401|403|405|429|500|503)\b/.test(ts), 'ningun otro codigo de error que delate algo');
  assert.equal((ts.match(/status:\s*404/g) || []).length, 1, 'un solo sitio fabrica la respuesta mala');
  assert.ok(ts.includes('CUERPO_MALO'));
  assert.match(nucleo, /export const MENSAJE = 'Este enlace ya no abre'/);
  assert.match(ts, /VERIFY_JWT DEBE ESTAR APAGADO/);
  assert.match(leame, /supabase functions deploy vista --no-verify-jwt/);
  /* v3 (022): la busqueda vive en nucleo.js (buscarLibro), por la huella, y mira si sigue abierto */
  assert.match(nucleo, /\.eq\('hash', huella\)/);
  assert.match(ts, /buscarLibro\(sb, huella,/);
  assert.ok(!/\.from\('taller_(obras|capitulos|piezas|versiones|enlace_secretos)'\)/.test(ts + nucleo), 'solo lee lo de compartir (nunca el secreto guardado)');
  assert.match(nucleo, /if \(!enlace \|\| !vigente\(enlace, ahora\)\) return null;/);
  assert.match(ts, /sb\.rpc\('taller_contar_vista'/);
  assert.ok(!/\.update\(/.test(ts), 'la cuenta de visitas va por la funcion de 013, no por un update suelto');
  assert.match(ts, /crearLimitador\(\)/);
  const toml = leer('supabase/config.toml');
  assert.match(toml, /\[functions\.vista\]\s+verify_jwt = false/);
  assert.ok(!SECRETA.test(toml) && !UN_JWT.test(toml) && !/project_id|project-ref/i.test(toml.replace(/#.*$/gm, '')), 'config.toml sin llaves ni id de proyecto');
  assert.match(nucleo, /'Cache-Control': 'no-store'/);
  assert.match(nucleo, /'Referrer-Policy': 'no-referrer'/);
});
ok('013: la pagina del libro privado: quita el secreto de la barra antes de nada, sin buscadores ni referencias, fuera del mapa', () => {
  const js = leer('src/scripts/lector/vista.js'), pag = leer('src/pages/[lang]/vista.astro');
  assert.ok(js.indexOf('replaceState') > 0 && js.indexOf('replaceState') < js.indexOf('await pedir('), 'el secreto sale de la barra antes de preguntar');
  const pregunta = leer('src/scripts/lector/preguntar.js');
  assert.match(pregunta, /referrerPolicy: 'no-referrer'/);
  assert.match(pregunta, /credentials: 'omit'/);
  assert.ok(!/console\./.test(pregunta) && !/localStorage|sessionStorage|document\.cookie|innerHTML/.test(pregunta));
  assert.ok(!/console\./.test(js), 'el secreto no se escribe en la consola');
  assert.ok(!/localStorage|sessionStorage|document\.cookie|innerHTML/.test(js), 'ni se guarda ni se pinta como codigo');
  assert.match(pag, /\bnoindex\b/);
  assert.match(pag, /\bsinReferencia\b/);
  assert.ok(!/vista/.test(leer('src/pages/sitemap.xml.js')), 'fuera del mapa del sitio');
  assert.ok(!archivos('src', (r) => TEXTO.test(r)).some((f) => /SERVICE_ROLE/.test(leer(f))), 'ninguna llave de servicio en src/');
  /* la direccion buena es https://<sitio>/<idioma>/vista/#k=… y el reservado no deja que una casa la tape */
  assert.ok(leer('src/scripts/contenido/Casa.js').includes("'vista', 'actividad'"));
});
ok('013: la politica deja imagenes de Supabase SOLO a la pagina del libro privado', () => {
  const html = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body></body></html>';
  const otra = PC.ponerPolitica(html, { supabase: URL_BUENA }).match(/content="([^"]+)"/)[1];
  assert.match(otra, /img-src 'self' data:(;|$)/);
  assert.ok(!otra.split('; ').find((d) => d.startsWith('img-src')).includes('supabase'));
  const vista = PC.ponerPolitica(html, { supabase: URL_BUENA, imagenesDe: [URL_BUENA] }).match(/content="([^"]+)"/)[1];
  assert.ok(vista.split('; ').find((d) => d.startsWith('img-src')) === `img-src 'self' data: ${URL_BUENA}`);
  assert.match(vista, /default-src 'self'/);
  assert.ok(!/img-src[^;]*\*/.test(vista));
});

console.log('lectores (B1, supabase/018)');
await ok('Accesos: «Esperando» trae SOLO los pendientes; los lectores se cuentan aparte y no se listan solos', async () => {
  const { Accesos } = await cargar('src/scripts/portal/panel/Accesos.js');
  const nodo = () => ({ hidden: false, textContent: '', addEventListener() {}, replaceChildren() {}, appendChild() {}, focus() {} });
  const nodos = new Map();
  const caja = { isConnected: true, querySelector: (sel) => { if (!nodos.has(sel)) nodos.set(sel, nodo()); return nodos.get(sel); }, querySelectorAll: () => [] };
  nodos.set('[data-form="invitar"]', null);
  const llenado = {};
  let lectoresPedidos = 0;
  const be = {
    accesos: {
      listarPerfiles: async () => ({ ok: true, filas: [
        { id: '1', estado: 'pendiente' }, { id: '2', estado: 'aprobado' }, { id: '3', estado: 'rechazado' },
        { id: '4', estado: 'lector' }, { id: '5', estado: 'desconocido' }, { id: '6', estado: 'pendiente' }
      ], totales: { pendiente: 2, aprobado: 1, rechazado: 1, lector: 7 } }),
      listarInvitaciones: async () => ({ ok: true, filas: [] }),
      listarLectores: async () => { lectoresPedidos++; return { ok: true, filas: [{ id: '4', estado: 'lector' }] }; }
    }
  };
  const ctx = { p: es.panel, be, esAdmin: true, textoDe: () => '', conOcupado: async (b, t) => t(), plantilla: () => null, poner() {}, fecha: () => '' };
  const acc = new Accesos({ querySelector: () => caja }, ctx);
  acc.llenar = (nombre, filas, hacer, total) => { llenado[nombre] = { ids: filas.map((f) => f.id), total }; };
  assert.equal(await acc.recargar(), true);
  assert.deepEqual(llenado.pendientes.ids, ['1', '6'], 'ni el lector ni el estado raro esperan');
  assert.deepEqual(llenado.aprobados.ids, ['2']);
  assert.deepEqual(llenado.rechazados.ids, ['3']);
  assert.equal(llenado.lectores, undefined, 'los lectores no se listan solos');
  assert.equal(lectoresPedidos, 0);
  assert.equal(nodos.get('[data-cuenta="lectores"]').textContent, '(7)');
  await acc.verLectores(nodo());
  assert.deepEqual(llenado.lectores.ids, ['4']);
  assert.equal(lectoresPedidos, 1);
  /* «Ahora no» devuelve a lector y dice su aviso */
  for (const k of ['ahoraNo', 'listoLector', 'lectores', 'lectoresLinea', 'verLectores', 'nadieLectores', 'entro']) assert.ok(es.panel.accesos[k], k);
  const panel = leer('src/components/portal/Panel.astro');
  assert.match(panel, /data-accion="lector" data-en="pendiente">\{p\.accesos\.ahoraNo\}/);
  assert.match(panel, /data-accion="aprobado" data-en="pendiente rechazado lector"/);
});
await ok('la demo (?demo=lector): nace lector, pide ser miembro una vez, acepta la version de hoy y Google crea lectores', async () => {
  const antes = globalThis.window;
  globalThis.window = { location: { search: '?demo=lector' } };
  try {
    const { abrirDemo } = await cargar('src/scripts/portal/demo.js');
    const be = abrirDemo('es');
    const ses = await be.sesion();
    assert.equal((await be.perfil(ses.id)).estado, 'lector');
    assert.deepEqual(await be.cuenta.consentimiento(ses.id), { version: null, en: null });
    const a = await be.cuenta.aceptar();
    assert.equal(a.version, E.CONSENTIMIENTO);
    assert.equal((await be.cuenta.aceptar()).en, a.en, 'la misma version no cambia la fecha');
    assert.equal((await be.cuenta.guardarNombre(ses.id, '  ')).error, 'nombreVacio');
    assert.equal((await be.cuenta.guardarNombre(ses.id, 'Sofía <P>')).nombre, 'Sofía P');
    assert.equal((await be.cuenta.pedirSerMiembro('Quiero leer')).estado, 'pendiente');
    assert.equal((await be.cuenta.pedirSerMiembro('otra vez')).estado, 'pendiente');
    const lista = await be.accesos.listarPerfiles();
    assert.ok(lista.filas.every((f) => f.estado !== 'lector') && lista.totales.lector > 0, 'como el de verdad: los lectores solo se cuentan');
    assert.ok((await be.accesos.listarLectores()).filas.every((f) => f.estado === 'lector'));
    await be.google();
    assert.equal((await be.perfil((await be.sesion()).id)).estado, 'lector', 'una cuenta nueva de Google es lectora');
  } finally { globalThis.window = antes; }
});
ok('el backend de verdad y el de prueba tienen la misma `cuenta`; el perfil no pide columnas de 018 (asi nada se cae si la web sale antes que el SQL)', () => {
  const real = leer('src/scripts/portal/real.js'), demo = leer('src/scripts/portal/demo.js'), back = leer('src/scripts/portal/backend.js');
  for (const m of ['consentimiento', 'aceptar', 'guardarNombre', 'pedirSerMiembro', 'listarLectores']) {
    assert.match(real, new RegExp(`async ${m}\\(`), 'real: ' + m);
    assert.match(demo, new RegExp(`async ${m}\\(`), 'demo: ' + m);
    assert.ok(back.includes(m + '('), 'backend.js documenta ' + m);
  }
  assert.match(real, /const PERFIL_VISTO = 'estado,nombre,motivo,correo';/);
  assert.match(real, /sb\.rpc\('guardar_consentimiento', \{ p_version: CONSENTIMIENTO \}\)/);
  assert.match(real, /sb\.rpc\('pedir_ser_miembro'/);
  assert.match(real, /esEstado\(p\.data\.estado\) \? p\.data\.estado : 'desconocido'/, 'un estado raro no se hace pasar por pendiente');
  assert.match(real, /s\.user\.is_anonymous !== true/, 'un invitado del juego no cuenta como sesion del portal');
  assert.match(real, /\.select\('id', \{ count: 'exact', head: true \}\)\.eq\('estado', 'lector'\)/, 'los lectores solo se cuentan');
  assert.ok(!/ESTADOS\.includes\(data\) \? data : 'pendiente'/.test(real));
});
ok('las puertas: el panel deja entrar a lector, pendiente y aprobado; /contact/ y /meet/ solo a aprobados; la invitacion se reclama tambien desde lector', () => {
  const panel = leer('src/scripts/portal/panel.js');
  assert.match(panel, /if \(!perfil \|\| !ROLES\.includes\(rolDe\(perfil\)\)\) \{ alPortal\(\); return; \}/);
  assert.match(panel, /querySelectorAll\('\[data-roles\]'\)\.forEach\(\(el\) => \{ if \(!String\(el\.dataset\.roles\)\.split\(' '\)\.includes\(rol\)\) el\.remove\(\); \}\)/);
  assert.match(panel, /ids = idsPara\(rol\);/);
  assert.match(panel, /if \(rolDe\(perfil\) === 'admin' && be\.mfa\)/, 'el codigo de la app solo para el admin aprobado');
  const astro = leer('src/components/portal/Panel.astro');
  assert.ok(!/data-solo-(admin|miembros)/.test(astro + panel), 'nada de las marcas viejas');
  assert.match(leer('src/scripts/portal/guardia.js'), /perfil\.estado !== 'aprobado'\) \{ alPortal\(\); return; \}/);
  const entrar = leer('src/scripts/portal/entrar.js');
  assert.match(entrar, /perfil\.estado === 'lector' \|\| perfil\.estado === 'pendiente'\)\) \{\s*const estado = await limite\(be\.reclamarInvitacion\(\)\);/);
  assert.match(entrar, /if \(cual === 'aprobado' \|\| cual === 'lector'\) \{/);
});
ok('Perfil: nombre (80), correo que solo se ve, el consentimiento con «Ver Privacidad», «Quiero ser miembro»; textos que existen; nada de HTML a mano', () => {
  const js = leer('src/scripts/portal/panel/Perfil.js');
  const tx = es.panel.perfil;
  for (const m of js.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/this\.t\.([a-zA-Z]+)/g)) assert.ok(typeof tx[m[1]] === 'string' && tx[m[1]], 'perfil.' + m[1]);
  assert.ok(tx.aceptada.includes('{fecha}'));
  const astro = leer('src/components/portal/Panel.astro');
  assert.match(astro, /<Campo id="l-nombre" name="nombre" label=\{p\.perfil\.nombre\} ayuda=\{p\.perfil\.nombreAyuda\} autocomplete="name" maxlength="80" \/>/);
  assert.match(astro, /href=\{rutaDe\(lang, 'privacidad'\)\}>\{p\.perfil\.verPrivacidad\}/);
  assert.match(astro, /<form class="portal__form panel__form" data-form="miembro" novalidate hidden>/);
  assert.ok(!/<input[^>]*name="(email|correo)"[^>]*data-perfil/.test(astro), 'el correo no es un campo');
  for (const k of ['librosVacio', 'librosLinea', 'irRecursos', 'comprasVacio', 'comprasLinea']) assert.ok(es.panel.lector[k], k);
  assert.match(es.panel.lector.comprasLinea, /pronto/i, 'la tienda no existe todavia: se dice «pronto»');
  for (const id of ['mislibros', 'perfil', 'compras']) assert.ok(S.HECHAS.includes(id) && es.panel.secciones[id].titulo, id);
  assert.equal(es.panel.perfil.pedir, 'Quiero ser miembro');
});
ok('los archivos del portal no nombran el almacenamiento del navegador ni innerHTML, ni en comentarios', () => {
  const todos = [...archivos('src/scripts/portal', (r) => r.endsWith('.js')), ...archivos('src/components/portal', (r) => r.endsWith('.astro')), ...archivos('src/data/portal', (r) => r.endsWith('.js'))];
  assert.deepEqual(todos.filter((f) => /localStorage|sessionStorage|innerHTML/.test(leer(f))), []);
});
ok('018: re-pegable, los invitados sin perfil (WHEN y conversion), sin nada para anon, la version del consentimiento es la de la web y casas reserva lo mismo que Casa.RESERVADOS', () => {
  const t = sql['018_lectores.sql'];
  assert.ok(t, 'falta 018_lectores.sql');
  const vivo = sinComentarioSql(t);
  assert.match(vivo, /create or replace trigger on_auth_user_created\s+after insert on auth\.users\s+for each row when \(new\.is_anonymous is not true\)/);
  assert.match(vivo, /create or replace trigger ums_profile_on_guest_conversion\s+after update of is_anonymous on auth\.users\s+for each row when \(old\.is_anonymous is true and new\.is_anonymous is false\)/);
  assert.match(vivo, /as restrictive for all to authenticated\s+using \(\(select auth\.jwt\(\)->>'is_anonymous'\) is distinct from 'true'\)/);
  assert.match(vivo, /alter column estado set default 'lector'/);
  assert.ok(vivo.includes(`p_version not in ('${E.CONSENTIMIENTO}')`), 'la version de estado.js esta en la lista de la base');
  assert.ok(!/\bto anon\b/i.test(vivo) && !/drop table|truncate/i.test(vivo));
  assert.equal((vivo.match(/security definer/g) || []).length, (vivo.match(/set search_path = ''/g) || []).length);
  const reservados = (leer('src/scripts/contenido/Casa.js').match(/static RESERVADOS = \[([^\]]+)\]/) || [])[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  const enSql = (vivo.match(/id not in \(([^)]+)\)/) || [])[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(enSql, reservados);
  const deshacer = sinComentarioSql(sql['918_deshacer_lectores.sql'] || '');
  assert.match(deshacer, /confirmo constant text := 'NO';/, 'el 918 viene apagado');
  assert.ok(deshacer.search(/raise exception/) < deshacer.search(/drop function/), 'el 918 se para antes de tocar nada');
  for (const n of ['36.', '37.', '38.', '39.', '40.', '41.']) assert.ok(sql['990_comprobar_rls.sql'].includes('-- ' + n), '990 ' + n);
  assert.match(sql['001_perfiles_y_acceso.sql'], /NO lo vuelvas a pegar/);
});
ok('limpiar quita LAS MISMAS marcas que la base (018 → pedir_ser_miembro), corta por letras de verdad y no parte un emoji', () => {
  const CP = (...c) => String.fromCodePoint(...c);
  for (const [a, b] of E.INVISIBLES) for (const n of new Set([a, b, Math.floor((a + b) / 2)])) assert.equal(E.limpiar('a' + CP(n) + 'b', 9), 'ab', n.toString(16));
  assert.equal(E.limpiar('a\tb\nc\rd', 20), 'a\tb\nc\rd', 'tabulador y saltos se quedan');
  assert.equal(E.limpiar('ok' + CP(0x1F600).repeat(5), 4), 'ok' + CP(0x1F600).repeat(2));
  assert.ok(!/[\uD800-\uDBFF]$/.test(E.limpiar('a' + CP(0x1F600), 2)));
  /* las mismas que el SQL: la lista de chr() de 018 (sin «<», «>» ni el 0, que en la base no existe) */
  const t = sql['018_lectores.sql'];
  const clase = t.slice(t.indexOf("v_raros   constant text := '[<>'"), t.indexOf("|| ']';"));
  const nums = [...clase.matchAll(/chr\((\d+)\)( \|\| '-' \|\| chr\((\d+)\))?/g)].map((m) => [Number(m[1]), Number(m[3] || m[1])]);
  const enSql = new Set(nums.flatMap(([a, b]) => (b - a > 200 ? [a, b] : Array.from({ length: b - a + 1 }, (x, i) => a + i))));
  const enJs = new Set(E.INVISIBLES.flatMap(([a, b]) => (b - a > 200 ? [a, b] : Array.from({ length: b - a + 1 }, (x, i) => a + i))).filter((n) => n !== 0));
  assert.deepEqual([...enSql].sort((x, y) => x - y), [...enJs].sort((x, y) => x - y));
  const sinEscapes = leer('src/scripts/portal/estado.js');
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(sinEscapes), 'estado.js sin escapes \\u de cuatro cifras');
});
ok('busquedaCorreo: solo letras de correo, sin comodines ni comas, 60 como mucho', () => {
  assert.equal(E.busquedaCorreo('  Ana.Perez+x@Gmail.com '), 'ana.perez+x@gmail.com');
  assert.equal(E.busquedaCorreo('a%b_c*d,e(f)'), 'abcdef');
  assert.equal(E.busquedaCorreo('x'.repeat(99)).length, 60);
  for (const raro of [null, undefined, 3, {}]) assert.equal(E.busquedaCorreo(raro), '');
  const real = leer('src/scripts/portal/real.js');
  assert.match(real, /const b = busquedaCorreo\(busqueda\);/);
  assert.match(real, /if \(b\) q = q\.ilike\('correo', `%\$\{b\}%`\);/);
  assert.match(leer('src/components/portal/Panel.astro'), /data-form="buscar-lectores" role="search" novalidate hidden>/);
});
ok('guardar el nombre pide la fila de vuelta (si no cambio ninguna, no dice «Guardado»); «ahora no» da los dias que faltan', () => {
  const real = leer('src/scripts/portal/real.js');
  assert.match(real, /\.update\(\{ nombre: n \}\)\.eq\('id', id\)\.select\('nombre'\);\s*if \(error \|\| !Array\.isArray\(data\) \|\| data\.length !== 1\) return \{ error: 'generico' \};/);
  assert.match(real, /\/\^espera:\(\[1-7\]\)\$\/\.exec\(data\)/);
  assert.match(real, /return \{ error: 'esperaMiembro', dias: Number\(espera\[1\]\) \};/);
  assert.ok(es.panel.perfil.esperaDias.includes('{n}') && es.panel.perfil.esperaUnDia);
  assert.match(leer('src/scripts/portal/panel/Perfil.js'), /if \(r\.error === 'esperaMiembro'\) \{ this\.avisar\(this\.esperaTexto\(r\.dias\)\); return; \}/);
  assert.match(sql['018_lectores.sql'], /return 'espera:' \|\| v_faltan;/);
});
await ok('la demo (?demo=ahorano): tras «ahora no», «Quiero ser miembro» dice cuantos dias faltan y no cambia nada', async () => {
  const antes = globalThis.window;
  globalThis.window = { location: { search: '?demo=ahorano' } };
  try {
    const { abrirDemo } = await cargar('src/scripts/portal/demo.js');
    const be = abrirDemo('es');
    const ses = await be.sesion();
    const r = await be.cuenta.pedirSerMiembro('x');
    assert.deepEqual(r, { error: 'esperaMiembro', dias: 5 });
    assert.equal((await be.perfil(ses.id)).estado, 'lector');
    assert.deepEqual((await be.accesos.listarLectores('ELENA@')).filas.map((f) => f.correo), ['elena@ejemplo.com']);
  } finally { globalThis.window = antes; }
});
ok('la tarjeta (palabras del fundador, 2026-11-29): «Entra con Google» y para que sirve; sin «Pedir acceso» ni revisar solicitudes; la linea legal sigue', () => {
  assert.equal(es.entrar.titulo, 'Entra con Google');
  assert.equal(es.entrar.linea, 'Para guardar tus libros, tus marcadores y tus compras.');
  const tarjeta = leer('src/components/portal/Tarjeta.astro');
  assert.match(tarjeta, /const SOLO_GOOGLE = true;/);
  assert.match(tarjeta, /\{!SOLO_GOOGLE && \(\s*<p class="portal__enlaces">\s*<button class="portal__enlace" type="button" data-ir="recuperar">[\s\S]*?data-ir="pedir"/, '«Pedir acceso» solo vuelve con el correo');
  const entrar = tarjeta.slice(tarjeta.indexOf('data-pantalla="entrar"'), tarjeta.indexOf('<!-- PEDIR ACCESO -->'));
  assert.match(entrar, /<p class="portal__legal" id="legal-entrar" data-legal>/);
  assert.ok(!/reviso/i.test(es.entrar.titulo + es.entrar.linea));
});
ok('Compartir: «Quitar acceso» devuelve a lector; «Bloquear» (rojo) se confirma en la fila; los bloqueados tienen «Desbloquear»', () => {
  const panel = leer('src/components/portal/Panel.astro');
  assert.match(panel, /data-accion="lector" data-en="aprobado">\{p\.accesos\.quitar\}/);
  assert.match(panel, /data-accion="lector" data-en="rechazado">\{p\.accesos\.desbloquear\}/);
  assert.match(panel, /class="panel__boton panel__boton--peligro" data-accion="rechazado" data-en="pendiente aprobado lector" data-confirmar>\{p\.accesos\.bloquear\}/);
  assert.ok(!/data-accion="rechazado" data-en="aprobado">/.test(panel), 'quitar acceso ya no bloquea');
  assert.match(panel, /<div class="panel__confirmar" data-confirmacion hidden>\s*<p class="panel__confirmar-texto" tabindex="-1" data-confirmacion-texto>\{p\.accesos\.bloquearAviso\}<\/p>/);
  assert.equal(es.panel.accesos.bloquearAviso, 'No podrá entrar a nada, ni a sus libros.');
  assert.equal(es.panel.accesos.rechazados, 'Bloqueados');
  const js = leer('src/scripts/portal/panel/Accesos.js');
  assert.match(js, /if \(b\.hasAttribute\('data-confirmar'\)\) b\.addEventListener\('click', \(\) => this\.pedirConfirmacion\(li, b\)\);/, 'el primer toque no bloquea');
  assert.match(js, /si\.addEventListener\('click', \(\) => this\.decidir\(f, 'rechazado', si\)\)/);
  assert.match(js, /if \(texto\) texto\.focus\(\);/, 'el foco va a la frase, no al «Sí»');
  for (const k of ['quitar', 'bloquear', 'bloquearSi', 'cancelar', 'desbloquear', 'listoBloqueado', 'listoDesbloqueado']) assert.ok(es.panel.accesos[k], k);
});
await ok('Compartir (paso a paso, con una fila de mentira): Bloquear pide confirmar, Cancelar vuelve, «Sí, bloquear» decide «rechazado»', async () => {
  const { Accesos } = await cargar('src/scripts/portal/panel/Accesos.js');
  const el = (attrs = {}) => {
    const oyentes = {};
    const e = { hidden: false, textContent: attrs.texto || '', dataset: { ...(attrs.dataset || {}) }, atributos: { ...(attrs.atributos || {}) }, hijos: attrs.hijos || [], enfocado: false,
      addEventListener: (t, f) => { oyentes[t] = f; }, click: () => oyentes.click && oyentes.click(), focus() { foco = e; }, remove() { e.quitado = true; },
      setAttribute(k, v) { e.atributos[k] = v; }, hasAttribute: (k) => k in e.atributos };
    return e;
  };
  let foco = null;
  const bloquear = el({ texto: 'Bloquear', dataset: { accion: 'rechazado', en: 'pendiente aprobado lector' }, atributos: { 'data-confirmar': '' } });
  const quitar = el({ texto: 'Quitar acceso', dataset: { accion: 'lector', en: 'aprobado' } });
  const si = el({ texto: 'Sí, bloquear' }), no = el({ texto: 'Cancelar' }), frase = el({ texto: 'No podrá entrar a nada, ni a sus libros.' });
  const caja = el(); caja.hidden = true;
  caja.querySelector = (s) => ({ '[data-confirmar-si]': si, '[data-confirmar-no]': no, '[data-confirmacion-texto]': frase })[s] || null;
  const acciones = el();
  const li = { dataset: {}, querySelectorAll: (s) => (s === '[data-accion]' ? [quitar, bloquear] : []),
    querySelector: (s) => ({ '[data-confirmacion]': caja, ':scope > .panel__acciones': acciones, '[data-confirmar]': bloquear })[s] || null };
  const decisiones = [];
  const ctx = { p: es.panel, esAdmin: true, yo: 'admin', textoDe: () => '', poner() {}, fecha: () => '', plantilla: () => ({ cloneNode: () => ({ firstElementChild: li }) }), conOcupado: async (b, t) => t() };
  const acc = new Accesos({ querySelector: () => null }, ctx);
  acc.caja = { querySelectorAll: () => [], querySelector: () => null };
  acc.decidir = (f, estado) => { decisiones.push(estado); };
  acc.fila({ id: 'u1', nombre: 'Marta', correo: 'marta@ejemplo.com', estado: 'aprobado', creado: '' });
  bloquear.click();
  assert.deepEqual(decisiones, [], 'el primer toque no bloquea');
  assert.equal(caja.hidden, false); assert.equal(acciones.hidden, true); assert.equal(foco, frase);
  no.click();
  assert.equal(caja.hidden, true); assert.equal(acciones.hidden, false); assert.equal(foco, bloquear);
  bloquear.click(); si.click();
  assert.deepEqual(decisiones, ['rechazado']);
  quitar.click();
  assert.deepEqual(decisiones, ['rechazado', 'lector'], '«Quitar acceso» devuelve a lector');
});
await ok('la demo: desbloquear devuelve a lector y quitar acceso a un miembro tambien', async () => {
  const antes = globalThis.window;
  globalThis.window = { location: { search: '?demo=admin' } };
  try {
    const { abrirDemo } = await cargar('src/scripts/portal/demo.js');
    const be = abrirDemo('es');
    const lista = await be.accesos.listarPerfiles();
    assert.ok(lista.filas.some((f) => f.estado === 'rechazado'), 'hay alguien bloqueado para ver «Desbloquear»');
    await be.accesos.decidir('g6', 'lector');
    await be.accesos.decidir('g3', 'lector');
    const lectores = (await be.accesos.listarLectores()).filas.map((f) => f.id);
    assert.ok(lectores.includes('g6') && lectores.includes('g3'));
  } finally { globalThis.window = antes; }
});
/* ---- La aceptacion, una sola vez (2026-11-30): la linea ENCIMA del boton de Google, la marca al volver y la tarjeta del panel ---- */
ok('la linea legal va ENCIMA de cada boton de Google y el boton la nombra (se lee antes de pulsar)', () => {
  const tarjeta = leer('src/components/portal/Tarjeta.astro');
  for (const [pantalla, id] of [['entrar', 'legal-entrar'], ['pedir', 'legal-pedir']]) {
    const desde = tarjeta.indexOf(`data-pantalla="${pantalla}"`);
    const trozo = tarjeta.slice(desde, tarjeta.indexOf('</section>', desde));
    const linea = trozo.indexOf(`<p class="portal__legal" id="${id}" data-legal>`);
    const boton = trozo.indexOf('data-google');
    assert.ok(linea > 0 && boton > linea, `${pantalla}: la linea antes del boton`);
    assert.match(trozo, new RegExp(`data-google aria-describedby="${id}"`), `${pantalla}: el boton la nombra`);
    assert.equal((trozo.match(/data-legal>/g) || []).length, 1, `${pantalla}: una sola linea`);
  }
  const lg = T.PORTAL_TEXTOS ? T.PORTAL_TEXTOS.es.legal : T.tp('es').legal;
  assert.equal(lg.antes + lg.privacidad + lg.y + lg.terminos + lg.despues, 'Al continuar con Google aceptas la Política de privacidad y los Términos.');
  assert.match(leer('src/styles/portal.css'), /\.portal__legal \{ margin: 0 0 -\.45rem;/, 'pegada al boton de abajo');
});
ok('la marca de Google: solo la version de hoy Y algo de Google (code o access_token); se quita sin tocar lo demas', () => {
  const V = E.CONSENTIMIENTO;
  assert.equal(E.urlVolverDeGoogle('https://juanjolopezramirez.com/', 'es'), `https://juanjolopezramirez.com/es/portal/?acepto=${V}`);
  assert.equal(E.urlVolverDeGoogle('https://juanjolopezramirez.com', 'pt'), `https://juanjolopezramirez.com/es/portal/?acepto=${V}`, 'un idioma apagado vuelve al español');
  assert.equal(E.volvioAceptando(`?acepto=${V}&code=abc`, ''), true, 'PKCE');
  assert.equal(E.volvioAceptando(`?acepto=${V}`, '#access_token=x&type=bearer'), true, 'implicito');
  assert.equal(E.volvioAceptando(`?acepto=${V}`, ''), false, 'una direccion guardada con la marca, sin nada de Google');
  assert.equal(E.volvioAceptando('?code=abc', ''), false, 'sin la marca (otra entrada)');
  assert.equal(E.volvioAceptando('?acepto=2025-01-01&code=abc', ''), false, 'una marca vieja no vale');
  for (const raro of [undefined, null, 5, {}]) assert.equal(E.volvioAceptando(raro, raro), false);
  assert.equal(E.sinMarcaDeAcepto(`?acepto=${V}&code=abc`), '?code=abc');
  assert.equal(E.sinMarcaDeAcepto(`?acepto=${V}`), '');
  assert.equal(E.sinMarcaDeAcepto('?demo=lector&acepto=x&quieto=1'), '?demo=lector&quieto=1');
  /* real.js manda a Google con la marca; entrar.js la lee al cargar y la quita */
  assert.match(leer('src/scripts/portal/real.js'), /redirectTo: urlVolverDeGoogle\(window\.location\.origin, L\)/);
  const entrar = leer('src/scripts/portal/entrar.js');
  assert.match(entrar, /let aceptando = volvioAceptando\(window\.location\.search, window\.location\.hash\);/);
  assert.match(entrar, /window\.history\.replaceState\(window\.history\.state, '', window\.location\.pathname \+ sinMarcaDeAcepto\(window\.location\.search\) \+ window\.location\.hash\)/);
  assert.match(entrar, /if \(leido !== TARDO && queHacerConConsentimiento\(leido, true\) === 'guardar'\) \{\s*await limite\(be\.cuenta\.aceptar\(\)\);/);
});
ok('queHacerConConsentimiento: guardar SOLO con la marca y sin nada guardado; una version vieja siempre por la tarjeta', () => {
  const V = E.CONSENTIMIENTO;
  const nada = { version: null, en: null };
  const hoy = { version: V, en: '2026-11-29T10:00:00Z' };
  const vieja = { version: '2025-01-01', en: '2025-01-01T00:00:00Z' };
  assert.equal(E.queHacerConConsentimiento(hoy, true), 'listo');
  assert.equal(E.queHacerConConsentimiento(hoy, false), 'listo');
  assert.equal(E.queHacerConConsentimiento(nada, true), 'guardar', 'acaba de pulsar el boton con la linea');
  assert.equal(E.queHacerConConsentimiento(nada, false), 'tarjeta', 'cuenta de antes o sesion abierta: nunca se guarda sola');
  assert.equal(E.queHacerConConsentimiento(nada), 'tarjeta');
  assert.equal(E.queHacerConConsentimiento(vieja, true), 'tarjeta', 'version vieja (cambio futuro): se enseña lo nuevo antes, aun con la marca');
  assert.equal(E.queHacerConConsentimiento(vieja, false), 'tarjeta');
  assert.equal(E.queHacerConConsentimiento(nada, 'si'), 'tarjeta', 'solo `true` cuenta');
  for (const x of [undefined, null, 0, '', 'x', { error: 'red' }]) assert.equal(E.queHacerConConsentimiento(x, true), 'nose', JSON.stringify(x));
});
ok('Perfil sin «Acepto»; la tarjeta del panel: la misma linea, sus dos enlaces y un solo «Continuar»', () => {
  const astro = leer('src/components/portal/Panel.astro');
  const js = leer('src/scripts/portal/panel/Perfil.js');
  assert.ok(!/data-aceptar\b|perfil\.aceptar\b/.test(astro), 'Panel.astro sin el boton de Perfil');
  assert.ok(!/data-aceptar\b|botonAceptar|cuenta\.aceptar/.test(js), 'Perfil.js no guarda nada');
  const tx = T.tp('es').panel.perfil;
  assert.equal(tx.aceptar, undefined);
  assert.equal(tx.pendiente, 'Aún no has aceptado la Política de privacidad y los Términos.');
  assert.equal(tx.aceptada, 'Aceptaste la Política de privacidad y los Términos el {fecha}.');
  const tarjeta = astro.slice(astro.indexOf('<section class="panel__aceptacion"'), astro.indexOf('</section>', astro.indexOf('<section class="panel__aceptacion"')));
  assert.match(tarjeta, /data-aceptacion aria-labelledby="aceptacion-linea" hidden>/, 'nace escondida');
  assert.match(tarjeta, /href=\{rutaDe\(lang, 'privacidad'\)\}/);
  assert.match(tarjeta, /href=\{rutaDe\(lang, 'terminos'\)\}/);
  assert.equal((tarjeta.match(/<button/g) || []).length, 1, 'un solo boton');
  assert.ok(tarjeta.indexOf('aceptacion-linea">') < tarjeta.indexOf('<button'), 'la linea antes del boton');
  const a = T.tp('es').aceptacion;
  const lg = T.tp('es').legal;
  assert.equal(a.antes + lg.privacidad + lg.y + lg.terminos + lg.despues, 'Al continuar aceptas la Política de privacidad y los Términos.');
  assert.equal(a.continuar, 'Continuar');
  const panel = leer('src/scripts/portal/panel.js');
  assert.match(panel, /aceptacion\.alAbrir\(\);/);
  assert.ok(!/asegurarConsentimiento/.test(panel + js));
});
/* Una tarjeta de mentira: lo justo para Aceptacion.js */
const tarjetaFalsa = () => {
  const boton = { listeners: [], addEventListener(t, f) { this.listeners.push(f); }, setAttribute() {}, removeAttribute() {}, click() { return Promise.all(this.listeners.map((f) => f())); } };
  const error = { hidden: true, textContent: '' };
  const caja = {
    hidden: true, isConnected: true, parentElement: null,
    querySelector: (s) => (s === '[data-aceptacion-continuar]' ? boton : s === ':scope > [data-error]' ? error : null),
    querySelectorAll: () => [],
    contains: () => false
  };
  return { caja, boton, error };
};
const ctxFalso = (be, extra = {}) => {
  let ocupado = false;
  return {
    be, yo: 'u1', aTiempo: (x) => x, fecha: (iso) => String(iso).slice(0, 10), textoDe: (k) => k,
    async conOcupado(b, tarea, alFallar = () => {}) { if (ocupado) return; ocupado = true; try { await tarea(); } catch (e) { alFallar(); } finally { ocupado = false; } },
    ...extra
  };
};
await ok('la tarjeta del panel: sale sin aceptacion o con una version vieja, NUNCA guarda sola, y «Continuar» guarda una vez', async () => {
  const { Aceptacion } = await cargar('src/scripts/portal/panel/Aceptacion.js');
  const montar = (leido, aceptar = () => ({ ok: true, version: E.CONSENTIMIENTO, en: '2026-11-30T12:00:00Z' })) => {
    const llamadas = { leer: 0, aceptar: 0 };
    const be = { cuenta: { async consentimiento() { llamadas.leer++; return typeof leido === 'function' ? leido() : leido; }, async aceptar() { llamadas.aceptar++; return aceptar(); } } };
    const t = tarjetaFalsa();
    let guardado = 0;
    const a = new Aceptacion({ querySelector: () => t.caja }, ctxFalso(be), { alGuardar: () => { guardado++; } });
    return { a, t, llamadas, guardado: () => guardado };
  };
  /* Sin aceptacion: sale la tarjeta y no se guarda nada solo */
  const x = montar({ version: null, en: null });
  await x.a.alAbrir();
  assert.equal(x.t.caja.hidden, false);
  assert.equal(x.llamadas.aceptar, 0, 'nunca se guarda sola');
  await x.t.boton.click();
  assert.equal(x.llamadas.aceptar, 1);
  assert.equal(x.t.caja.hidden, true, 'se va al guardar');
  assert.equal(x.guardado(), 1, 'Perfil se pone al dia');
  assert.equal(x.a.aceptada, true);
  await x.a.alAbrir();
  assert.equal(x.t.caja.hidden, true, 'no vuelve a salir');
  assert.equal(x.llamadas.leer, 1, 'ya se sabe: no se vuelve a leer');
  /* Version vieja (un cambio futuro): tambien por la tarjeta */
  const v = montar({ version: '2025-01-01', en: '2025-01-01T00:00:00Z' });
  await v.a.alAbrir();
  assert.equal(v.t.caja.hidden, false);
  assert.equal(v.llamadas.aceptar, 0);
  /* Ya acepto la de hoy: nada */
  const h = montar({ version: E.CONSENTIMIENTO, en: '2026-11-29T08:00:00Z' });
  await h.a.alAbrir();
  assert.equal(h.t.caja.hidden, true);
  /* No se pudo leer: ni tarjeta ni guardado */
  const n0 = montar(undefined);
  await n0.a.alAbrir();
  assert.equal(n0.t.caja.hidden, true);
  assert.equal(n0.llamadas.aceptar, 0);
  /* «Continuar» falla: la tarjeta se queda y dice el error */
  const f = montar({ version: null, en: null }, () => ({ error: 'red' }));
  await f.a.alAbrir();
  await f.t.boton.click();
  assert.equal(f.t.caja.hidden, false);
  assert.equal(f.t.error.hidden, false);
});
await ok('Perfil: la fecha si acepto; «Aún no has aceptado…» si falta; si no se pudo leer, al volver a abrir Perfil se lee otra vez', async () => {
  const { Aceptacion } = await cargar('src/scripts/portal/panel/Aceptacion.js');
  const { Perfil } = await cargar('src/scripts/portal/panel/Perfil.js');
  const linea = { textContent: '' };
  const caja = { isConnected: true, querySelector: (s) => (s === '[data-consentimiento]' ? linea : null), querySelectorAll: () => [], addEventListener: () => {} };
  const textos = { aceptada: 'Aceptaste el {fecha}.', pendiente: 'Aún no has aceptado la Política de privacidad y los Términos.', noCarga: 'No pude traer esto.' };
  const montar = (respuestas) => {
    let i = 0;
    const llamadas = { leer: 0 };
    const be = { cuenta: { async consentimiento() { llamadas.leer++; return respuestas[Math.min(i++, respuestas.length - 1)]; }, async aceptar() { throw new Error('Perfil no guarda'); } } };
    const ctx = ctxFalso(be, { p: { perfil: textos }, perfil: { estado: 'lector' }, poner: () => {} });
    ctx.aceptacion = new Aceptacion({ querySelector: () => null }, ctx);
    return { p: new Perfil({ querySelector: () => caja }, ctx), llamadas };
  };
  const a = montar([{ version: E.CONSENTIMIENTO, en: '2026-11-30T12:00:00Z' }]);
  await a.p.mostrarConsentimiento();
  assert.equal(linea.textContent, 'Aceptaste el 2026-11-30.');
  const b = montar([{ version: null, en: null }]);
  await b.p.mostrarConsentimiento();
  assert.equal(linea.textContent, 'Aún no has aceptado la Política de privacidad y los Términos.');
  /* Sin red la primera vez: «No pude traer esto»; al volver a abrir Perfil, lee otra vez y ya sale */
  const c = montar([undefined, { version: E.CONSENTIMIENTO, en: '2026-11-30T12:00:00Z' }]);
  await c.p.mostrarConsentimiento();
  assert.equal(linea.textContent, 'No pude traer esto.');
  await c.p.mostrarConsentimiento();
  assert.equal(linea.textContent, 'Aceptaste el 2026-11-30.');
  assert.equal(c.llamadas.leer, 2, 'un fallo no se queda guardado');
});
ok('el correo, si vuelve, necesita su propia linea legal y la misma marca (PORTAL.md y Tarjeta.astro lo dicen)', () => {
  const md = leer('PORTAL.md');
  assert.match(md, /SOLO_GOOGLE = false/);
  assert.match(md, /línea legal \*\*justo encima\*\* del botón de enviar/);
  assert.match(md, /\*\*misma marca\*\* en la dirección de vuelta del registro/);
  assert.match(leer('src/components/portal/Tarjeta.astro'), /si algun dia vuelve el correo \(`false`\), cada formulario necesita SU linea legal JUSTO ENCIMA/);
});
console.log(`\n${n} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
