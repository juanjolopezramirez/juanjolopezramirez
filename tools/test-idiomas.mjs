/* LOS IDIOMAS EN VIVO Y LOS APAGADOS (2026-11-30). Sin dependencias:

     node tools/test-idiomas.mjs

   El fundador: el portugues, el frances y el italiano, «desactivarlos, tenerlos en el codigo pero no en vivo, y
   tampoco los botones». Se prueba que:
     1. el interruptor es UNO (src/i18n/activos.js) y todo lo que arma, enlaza o anuncia paginas lo lee;
     2. las traducciones apagadas siguen enteras en el codigo;
     3. las direcciones viejas (/pt/…) llevan a la MISMA en español, con su ?busqueda y su #ancla.
   Lo compilado (dist/) lo prueba tools/test-idiomas-dist.mjs, que corre DESPUES de `astro build`. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => fs.readFileSync(path.join(raiz, ruta), 'utf8');

let n = 0;
let mal = 0;
const oka = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + ' | ' + String(e && e.message).split(String.fromCharCode(10))[0]); }
};
const ok = (nombre, fn) => {
  try { fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};

const A = await cargar('src/i18n/activos.js');
const U = await cargar('src/i18n/ui.js');
const UT = await cargar('src/i18n/utils.js');
const IA = await cargar('tools/idiomas-apagados.mjs');
const PC = await cargar('tools/politica-contenido.mjs');
const E = await cargar('src/scripts/portal/estado.js');

console.log('el interruptor');
ok('un solo interruptor: es y en en vivo; pt, fr e it apagados pero en el codigo', () => {
  assert.deepEqual(A.IDIOMAS_ACTIVOS, ['es', 'en']);
  assert.equal(A.IDIOMA_RESPALDO, 'es');
  assert.deepEqual(U.LANGS, ['es', 'en', 'pt', 'fr', 'it']);
  assert.deepEqual(U.IDIOMAS_ACTIVOS, A.IDIOMAS_ACTIVOS);
  assert.deepEqual(U.IDIOMAS_APAGADOS, ['pt', 'fr', 'it']);
  assert.ok(A.IDIOMAS_ACTIVOS.every((l) => U.LANGS.includes(l)), 'solo se enciende lo que tiene traduccion');
  assert.ok(A.IDIOMAS_ACTIVOS.includes(A.IDIOMA_RESPALDO));
  assert.equal(E.IDIOMAS_ACTIVOS, A.IDIOMAS_ACTIVOS, 'el portal lee el mismo');
  /* activos.js no carga nada: lo leen astro.config.mjs y el portal sin los diccionarios */
  assert.ok(!/^\s*import\b/m.test(leer('src/i18n/activos.js')));
});
ok('las traducciones apagadas siguen enteras (presentes, pero no en vivo)', () => {
  for (const l of U.IDIOMAS_APAGADOS) {
    assert.ok(U.META[l] && U.META[l].flag && U.META[l].name, l + ': su bandera y su nombre');
    assert.ok(Object.keys(U.UI[l]).length > 100, l + ': su diccionario');
    for (const k of ['nav.work', 'nav.writing', 'footer.privacidad', 'lang.title']) assert.ok(U.UI[l][k], `${l} ${k}`);
  }
});
ok('el selector de idioma solo ofrece los idiomas en vivo', () => {
  assert.deepEqual(UT.otherLangs('es'), ['en']);
  assert.deepEqual(UT.otherLangs('en'), ['es']);
  assert.deepEqual(UT.otherLangs('pt'), ['es', 'en']);
  assert.match(leer('src/components/LangPicker.astro'), /\{otherLangs\(lang\)\.map\(/);
});
ok('cada pagina de src/pages/[lang]/ se arma solo en los idiomas en vivo', () => {
  const dir = path.join(raiz, 'src/pages/[lang]');
  const astros = [];
  const andar = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const r = path.join(d, e.name); if (e.isDirectory()) andar(r); else if (e.name.endsWith('.astro')) astros.push(r); } };
  andar(dir);
  assert.ok(astros.length >= 14, 'se leyeron las paginas');
  for (const f of astros) {
    const t = fs.readFileSync(f, 'utf8');
    const rel = path.relative(raiz, f);
    assert.match(t, /export function getStaticPaths\(\) \{\s*return IDIOMAS_ACTIVOS\.(map|flatMap)\(/, rel);
    assert.ok(!/\bLANGS\b/.test(t), rel + ': sin LANGS');
  }
});
ok('buscadores: hreflang de Base.astro y el mapa del sitio solo con los idiomas en vivo', () => {
  const base = leer('src/layouts/Base.astro');
  assert.match(base, /idiomas: pedidos = IDIOMAS_ACTIVOS \} = Astro\.props;/);
  assert.match(base, /const idiomas = pedidos\.filter\(\(l\) => IDIOMAS_ACTIVOS\.includes\(l\)\);/, 'ni aunque una pagina pida uno apagado');
  assert.match(base, /\{idiomas\.map\(\(l\) => <link rel="alternate" hreflang=\{l\}/);
  const mapa = leer('src/pages/sitemap.xml.js');
  assert.match(mapa, /^import \{ IDIOMAS_ACTIVOS as LANGS \} from '\.\.\/i18n\/ui\.js';$/m);
  assert.match(leer('astro.config.mjs'), /locales: \[\.\.\.IDIOMAS_ACTIVOS\]/);
});
ok('el idioma del navegador (raiz, enlace corto, 404): solo en vivo; uno apagado lleva al español', () => {
  const inicio = leer('src/pages/index.astro');
  assert.match(inicio, /const langs = JSON\.stringify\(IDIOMAS_ACTIVOS\);/);
  assert.match(inicio, /if \(off\.indexOf\(tag\) !== -1\) break;/);
  const libro = leer('src/pages/[book]/index.astro');
  assert.match(libro, /\$\{JSON\.stringify\(IDIOMAS_ACTIVOS\)\},\$\{JSON\.stringify\(DEFAULT_LANG\)\},\$\{JSON\.stringify\(IDIOMAS_APAGADOS\)\}/);
  assert.match(libro, /IDIOMAS_ACTIVOS\.filter\(\(l\) => l !== DEFAULT_LANG\)/);
  assert.match(leer('src/pages/404.astro'), /import \{ IDIOMAS_ACTIVOS as LANGS \} from '\.\.\/i18n\/ui\.js';/);
  /* La raiz, ejecutada con un navigator de mentira */
  const guion = inicio.match(/<script is:inline define:vars=\{\{ langs, apagados, DEFAULT_LANG \}\}>([\s\S]*?)<\/script>/)[1];
  const ir = (languages) => {
    let destino = null;
    const ctx = {
      langs: JSON.stringify(U.IDIOMAS_ACTIVOS), apagados: JSON.stringify(U.IDIOMAS_APAGADOS), DEFAULT_LANG: 'es',
      navigator: { languages }, sessionStorage: { getItem: () => '1', setItem: () => {} },
      matchMedia: () => ({ matches: true }),
      document: { createElement: () => ({}), head: { appendChild: () => {} } },
      location: { replace: (u) => { destino = u; } },
      setTimeout: (f) => f()
    };
    vm.runInNewContext(guion, ctx);
    return destino;
  };
  assert.equal(ir(['en-US']), '/en/');
  assert.equal(ir(['es-CO', 'en']), '/es/');
  assert.equal(ir(['pt-BR', 'en']), '/es/', 'portugues primero: español');
  assert.equal(ir(['fr-FR']), '/es/');
  assert.equal(ir(['it', 'en']), '/es/');
  assert.equal(ir(['de', 'en']), '/en/');
  assert.equal(ir(['zh']), '/es/');
});
ok('el portal: Google vuelve siempre a un idioma en vivo', () => {
  for (const l of ['pt', 'fr', 'it']) assert.equal(E.rutaPortal(l), '/es/portal/', l);
  assert.equal(E.rutaPortal('en'), '/en/portal/');
});

console.log('las direcciones viejas');
ok('destinoDe: la misma direccion en español', () => {
  assert.equal(IA.destinoDe('index.html'), '/es/');
  assert.equal(IA.destinoDe('about/index.html'), '/es/about/');
  assert.equal(IA.destinoDe('portal/panel/index.html'), '/es/portal/panel/');
  assert.equal(IA.destinoDe('casa-san-pedro/index.html'), '/es/casa-san-pedro/');
  for (const malo of ['../x/index.html', 'a b/index.html', '/x/index.html', 'a//b/index.html', 'A/index.html', 'x\\..\\y/index.html']) assert.throws(() => IA.destinoDe(malo), malo);
});
ok('la pagina de redireccion: canonical, noindex, guion de archivo, noscript y enlace; pasa la politica de contenido', () => {
  const h = IA.paginaDeRedireccion('/es/about/', 'https://juanjolopezramirez.com');
  assert.match(h, /<link rel="canonical" href="https:\/\/juanjolopezramirez\.com\/es\/about\/">/);
  assert.match(h, /<meta name="robots" content="noindex">/);
  assert.match(h, /<meta name="referrer" content="no-referrer">[\s\S]*<script src="\/idioma-apagado\.js"><\/script>/, 'sin referer al pedir el guion (la ?busqueda puede traer el codigo de Google)');
  assert.match(h, /<script src="\/idioma-apagado\.js"><\/script>\n<noscript><meta http-equiv="refresh" content="0; url=\/es\/about\/"><\/noscript>/, 'el meta refresh SOLO sin JavaScript: si no, ganaria y perderia el #ancla');
  assert.match(h, /<a href="\/es\/about\/">Ir a la página<\/a>/);
  assert.ok(!/<script>/.test(h), 'ningun guion escrito en la pagina');
  assert.ok(!/\son[a-z]+=/i.test(h), 'ningun manejador en linea');
  const conPolitica = PC.ponerPolitica(h, {});
  assert.match(conPolitica, /<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self';/);
  assert.ok(PC.esRedireccionDeIdioma(h), 'la politica la reconoce (sin las imagenes de Supabase de /vista/)');
  assert.ok(!PC.esRedireccionDeIdioma('<script src="/_astro/x.js"></script>'));
  assert.throws(() => IA.paginaDeRedireccion('https://otro.sitio/', ''));
  assert.throws(() => IA.paginaDeRedireccion('/es/"><script>/', ''));
});
ok('la pagina de redireccion y su detector no se separan: lo que escribe paginaDeRedireccion lo reconoce esRedireccionDeIdioma', () => {
  for (const texto of [IA.TEXTOS.idioma, IA.TEXTOS.movida.es, IA.TEXTOS.movida.en]) {
    const h = IA.paginaDeRedireccion('/es/recursos/', 'https://juanjolopezramirez.com', texto);
    assert.equal(PC.esRedireccionDeIdioma(h), true, texto.dice);
    assert.ok(h.includes(`<script src="${IA.GUION}"></script>`), 'el guion de la pagina es el que el detector busca');
  }
  assert.equal(PC.esRedireccionDeIdioma('<!doctype html><html><head><script type="module" src="/_astro/site.js"></script></head></html>'), false);
});
await oka('escribirMovidas: una direccion nueva rara se rechaza ANTES de tocar el disco', async () => {
  const sinTocar = path.join(raiz, 'no-existe-' + Date.now());
  for (const hacia of ['/es/../../x/', 'https://otro.sitio/es/', '/es/recursos', 'es/recursos/', '/es/"><script>/']) {
    await assert.rejects(IA.escribirMovidas(sinTocar, [{ desde: 'es/writing', hacia }]), /direccion nueva rara/, hacia);
  }
  assert.equal(fs.existsSync(sinTocar), false, 'no creo nada');
});
ok('el guion (public/idioma-apagado.js): la ruta del canonical + ?busqueda + #ancla, siempre en este sitio', () => {
  const guion = leer('public/idioma-apagado.js');
  const ir = (canonical, search, hash) => {
    let destino = null;
    vm.runInNewContext(guion, {
      URL,
      document: { querySelector: () => (canonical === null ? null : { href: canonical }) },
      location: { search, hash, replace: (u) => { destino = u; } }
    });
    return destino;
  };
  assert.equal(ir('https://juanjolopezramirez.com/es/about/', '', ''), '/es/about/');
  assert.equal(ir('https://juanjolopezramirez.com/es/recursos/', '', '#ahava'), '/es/recursos/#ahava', 'el libro de /es/writing/#ahava llega a su direccion nueva');
  assert.equal(ir('https://juanjolopezramirez.com/en/resources/', '?q=1', '#emet'), '/en/resources/?q=1#emet');
  assert.equal(ir('https://juanjolopezramirez.com/es/portal/', '?code=abc', ''), '/es/portal/?code=abc', 'el regreso de Google (PKCE)');
  assert.equal(ir('https://juanjolopezramirez.com/es/portal/', '', '#access_token=x&type=bearer'), '/es/portal/#access_token=x&type=bearer', 'el regreso de Google (implicito)');
  assert.equal(ir('https://juanjolopezramirez.com/es/vista/', '', '#k=secreto'), '/es/vista/#k=secreto');
  assert.equal(ir('https://otro.sitio/es/about/', '', ''), '/es/about/', 'el dominio del canonical nunca se usa');
  assert.equal(ir('https://juanjolopezramirez.com//evil.com/', '', ''), '/es/');
  assert.equal(ir('javascript:alert(1)', '', ''), '/es/');
  assert.equal(ir(null, '', ''), '/es/');
  assert.equal(ir('no es una url', '', ''), '/es/');
  assert.ok(!/localStorage|sessionStorage|innerHTML|eval\(/.test(guion));
});
ok('astro.config.mjs: primero las redirecciones, despues la politica de contenido', () => {
  const c = leer('astro.config.mjs');
  assert.ok(c.indexOf('idiomasApagados(') < c.indexOf('politicaDeContenido({'), 'el orden importa');
  assert.match(c, /idiomasApagados\(\{ activos: IDIOMAS_ACTIVOS, apagados: LANGS\.filter\(\(l\) => !IDIOMAS_ACTIVOS\.includes\(l\)\), respaldo: IDIOMA_RESPALDO, movidas: rutasMovidas\(LANGS, IDIOMAS_ACTIVOS, IDIOMA_RESPALDO\) \}\)/, 'y las direcciones movidas (i18n/rutas.js)');
});

/* Lo compilado (dist/) lo mira tools/test-idiomas-dist.mjs, DESPUES de `astro build` (en CI, tras la compilacion). */

console.log(`\n${n} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
