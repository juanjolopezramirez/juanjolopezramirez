/* LO COMPILADO de los idiomas en vivo y los apagados (2026-11-30). Corre DESPUES de `astro build`:

     npm run build && node tools/test-idiomas-dist.mjs

   En CI va en su propio paso, tras la compilacion (las pruebas de «Portal checks» corren antes y no ven dist/).
   Sin dist/ FALLA: una comprobacion que se salta en silencio no comprueba nada.

   Mira que:
     · en /pt/, /fr/ e /it/ solo hay paginas de redireccion, una por cada pagina de /en/, y cada una lleva a una
       pagina en español que existe;
     · el guion /idioma-apagado.js esta publicado;
     · la redireccion de /pt/vista/ (y las otras) NO lleva la regla de imagenes de Supabase del libro privado;
     · el selector de idioma de las paginas compiladas ofrece solo es y en; nada enlaza ni anuncia un apagado;
     · el mapa del sitio no nombra los apagados. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const dist = path.join(raiz, 'dist');

if (!fs.existsSync(path.join(dist, 'es', 'index.html'))) {
  console.log(' MAL  no hay dist/: corre `npm run build` antes (en CI, este paso va DESPUES de la compilacion)');
  process.exit(1);
}

const U = await cargar('src/i18n/ui.js');
const IA = await cargar('tools/idiomas-apagados.mjs');

let n = 0;
let mal = 0;
const ok = (nombre, fn) => {
  try { fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};
const paginasDe = (d) => {
  const salida = [];
  const andar = (x) => { if (!fs.existsSync(x)) return; for (const e of fs.readdirSync(x, { withFileTypes: true })) { const r = path.join(x, e.name); if (e.isDirectory()) andar(r); else if (e.name.endsWith('.html')) salida.push(path.relative(d, r).split(path.sep).join('/')); } };
  andar(d);
  return salida.sort();
};
const leerDist = (rel) => fs.readFileSync(path.join(dist, rel), 'utf8');
const R = await import(pathToFileURL(path.join(raiz, 'src/i18n/rutas.js')).href);

console.log('lo compilado (dist/)');
ok('hay idiomas apagados y en vivo, y las paginas en vivo existen', () => {
  assert.deepEqual(U.IDIOMAS_APAGADOS, ['pt', 'fr', 'it']);
  for (const l of U.IDIOMAS_ACTIVOS) assert.ok(paginasDe(path.join(dist, l)).length >= 20, l);
});
ok('en /pt/, /fr/ e /it/ solo hay redirecciones, una por cada pagina de /en/, y cada una lleva a una pagina que existe', () => {
  /* Las de /en/ menos las que tienen un slug propio de un idioma (/en/resources/: i18n/rutas.js); la vieja
     (/en/writing/) si esta en todos, y en un idioma apagado lleva a la de español (/es/recursos/) */
  const propios = Object.entries(R.SLUGS).flatMap(([k, v]) => Object.values(v).filter((x) => x !== k));
  const movida = (rel) => Object.keys(R.SLUGS).find((k) => rel.startsWith(k + '/'));
  const en = paginasDe(path.join(dist, 'en')).filter((rel) => !propios.some((p) => rel.startsWith(p + '/')));
  for (const l of U.IDIOMAS_APAGADOS) {
    const suyas = paginasDe(path.join(dist, l));
    assert.deepEqual(suyas, en, l + ': las mismas direcciones que /en/');
    for (const rel of suyas) {
      const h = leerDist(`${l}/${rel}`);
      const destino = movida(rel) && rel === movida(rel) + '/index.html' ? R.rutaDe('es', movida(rel)) : IA.destinoDe(rel);
      assert.ok(h.length < 3000, `${l}/${rel}: es una pagina minima`);
      assert.match(h, new RegExp(`<link rel="canonical" href="https://juanjolopezramirez\\.com${destino.replace(/\//g, '\\/')}">`), `${l}/${rel}`);
      assert.match(h, /<script src="\/idioma-apagado\.js"><\/script>/);
      assert.match(h, /<meta name="robots" content="noindex">/);
      assert.ok(!/<script>/.test(h), `${l}/${rel}: ningun guion escrito`);
      assert.match(h, /<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self';/, `${l}/${rel}: con su politica`);
      assert.ok(fs.existsSync(path.join(dist, destino, 'index.html')), `${l}/${rel} → ${destino} existe`);
    }
  }
  assert.ok(fs.existsSync(path.join(dist, 'idioma-apagado.js')));
});
ok('las redirecciones no heredan las imagenes de Supabase del libro privado (/xx/vista/)', () => {
  for (const l of U.IDIOMAS_APAGADOS) {
    const h = leerDist(`${l}/vista/index.html`);
    const img = (h.match(/img-src ([^;"]+)/) || [])[1];
    assert.equal(img, "'self' data:", `${l}/vista: img-src`);
    assert.match(h, /connect-src 'self';/, `${l}/vista: connect-src solo 'self'`);
  }
});
ok('el selector de las paginas compiladas: dos banderas (la actual y la otra)', () => {
  for (const [pagina, otro] of [['es/index.html', 'en'], ['en/index.html', 'es'], ['es/about/index.html', 'en'], ['en/resources/index.html', 'es']]) {
    const h = leerDist(pagina);
    const opciones = [...h.matchAll(/<a class="lang__option" href="([^"]+)" lang="([a-z]{2})"/g)].map((m) => m[2]);
    assert.deepEqual(opciones, [otro], pagina);
    assert.ok(!/hreflang="(pt|fr|it)"/.test(h), pagina + ': sin hreflang apagado');
    assert.ok(!/href="\/(pt|fr|it)\//.test(h), pagina + ': sin enlaces a idiomas apagados');
  }
});
ok('Recursos tiene su direccion en cada idioma: /es/recursos/ y /en/resources/, emparejadas (selector y hreflang)', () => {
  const es = leerDist('es/recursos/index.html'), en = leerDist('en/resources/index.html');
  assert.match(es, /<a class="lang__option" href="\/en\/resources\/" lang="en"/);
  assert.match(en, /<a class="lang__option" href="\/es\/recursos\/" lang="es"/);
  for (const h of [es, en]) {
    assert.match(h, /<link rel="alternate" hreflang="es" href="https:\/\/juanjolopezramirez\.com\/es\/recursos\/"/);
    assert.match(h, /<link rel="alternate" hreflang="en" href="https:\/\/juanjolopezramirez\.com\/en\/resources\/"/);
    assert.ok(!/href="\/(es|en)\/writing\//.test(h), 'ningun enlace a la direccion vieja');
  }
  const x = leerDist('sitemap.xml');
  assert.ok(/\/es\/recursos\//.test(x) && /\/en\/resources\//.test(x) && !/\/writing\//.test(x));
});
ok('las direcciones viejas de Recursos (/es/writing/, /en/writing/, /pt|fr|it/writing/) llevan a la nueva, con su politica', () => {
  const esperado = { es: '/es/recursos/', en: '/en/resources/', pt: '/es/recursos/', fr: '/es/recursos/', it: '/es/recursos/' };
  for (const [l, destino] of Object.entries(esperado)) {
    const h = leerDist(`${l}/writing/index.html`);
    assert.ok(h.includes(`<link rel="canonical" href="https://juanjolopezramirez.com${destino}">`), `${l}/writing → ${destino}`);
    assert.match(h, /<script src="\/idioma-apagado\.js"><\/script>/);
    assert.match(h, /<meta name="robots" content="noindex">/);
    assert.ok(!/<script>/.test(h), `${l}/writing: ningun guion escrito`);
    assert.match(h, /<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self';/);
    assert.ok(h.includes(`<noscript><meta http-equiv="refresh" content="0; url=${destino}"></noscript>`));
    assert.ok(!/lang__option|data-estanteria/.test(h), `${l}/writing es solo una redireccion`);
    assert.match(h, /connect-src 'self';/, `${l}/writing: una redireccion no habla con Supabase`);
  }
  assert.match(leerDist('en/writing/index.html'), /<html lang="en">[\s\S]*This page has moved\./);
  assert.match(leerDist('es/writing/index.html'), /Esta página ahora está en otra dirección\./);
  assert.match(leerDist('pt/writing/index.html'), /Esta página ahora está en español\./);
});
ok('el mapa del sitio no nombra los idiomas apagados', () => {
  const x = leerDist('sitemap.xml');
  assert.ok(!/\/(pt|fr|it)\//.test(x) && !/hreflang="(pt|fr|it)"/.test(x));
  assert.ok(/\/en\/about\//.test(x) && /\/es\/about\//.test(x));
});

console.log(`\n${n} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
