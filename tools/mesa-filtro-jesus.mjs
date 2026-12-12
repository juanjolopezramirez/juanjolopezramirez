/* PRUEBA EN NAVEGADOR: «Palabras de Jesús», el filtro del Índice › Referencias bíblicas (pendientes/citas-biblicas/plan-filtro-jesus.md).
     npm run dev -- --port 4391       (en otra terminal)
     BASE=http://localhost:4391 node tools/mesa-filtro-jesus.mjs
   Variables: BASE, NAVEGADOR (por omision el chromium de Playwright; "chrome" o "msedge" usan el instalado), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta de las capturas). Sale con codigo 1 si algo falla.

   Abre en el lector del enlace privado (/es/vista/?demo, en memoria) tres libros de prueba: uno con citas de los dos testamentos (de
   Jesus, suyas en parte, de otros y una del Antiguo junto a palabras marcadas a mano), uno sin ninguna palabra suya, y uno que solo
   cita Juan. En el telefono (390 x 844, oscuro) y en el escritorio (1280 x 800, claro). */
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '';
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'chromium' : process.env.NAVEGADOR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const { enlaceDeNota } = await import(new URL('../src/scripts/lector/notaEnPdf.js', import.meta.url).href);

let bien = 0; const fallos = [], errores = [];
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(m); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };

const LIBROS = {
  A: ['GEN.1.1', 'PSA.23', 'ISA.61.1+', 'ISA.53.5', 'MAT.5.3-12', 'MAT.1.1', 'LUK.15.11-32', 'JHN.3.1-11', 'JHN.14.6', 'ACT.20.35', 'ROM.8.28', 'EPH.2.8-9', 'REV.3.20'],
  B: ['GEN.1.1', 'ROM.8.28', 'EPH.2.8-9'],
  C: ['JHN.1.1', 'JHN.14.6', 'JHN.15.5']
};
const token = { A: 'Q'.repeat(43), B: 'U'.repeat(43), C: 'g'.repeat(42) + 'A' };
const bytea = (t) => '\\x' + createHash('sha256').update(Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/') + '=', 'base64')).digest('hex');
const hojas = (refs) => Array.from({ length: 6 }, (_, p) => ({ text: 'Hoja ' + p, links: p === 1 ? refs.map((r, i) => ({ x: 0.1, y: 0.05 + i * 0.06, w: 0.4, h: 0.03, href: enlaceDeNota({ v: 1, k: 'c', r: r.replace('+', ''), ...(r.endsWith('+') ? { j: 1 } : {}) }) })) : [] }));
const IMG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1260"><rect width="900" height="1260" fill="#f6f3ea"/></svg>').toString('base64');
const archivos = {};
for (let i = 1; i <= 6; i++) for (const w of [900, 1600]) archivos[`ed/p00${i}-${w}.webp`] = IMG;
const demo = JSON.stringify({
  ediciones: Object.keys(LIBROS).map((k) => ({ id: 'ed-' + k, obraId: null, titulo: 'Libro ' + k, idioma: 'es', paginas: 6, ratio: 0.714, blando: false, hojas: hojas(LIBROS[k]), ficha: {}, carpeta: 'ed/' })),
  enlaces: Object.keys(LIBROS).map((k) => ({ hash: bytea(token[k]), vence: new Date(Date.now() + 864e5).toISOString(), revocado: false, edicionId: 'ed-' + k, vistas: 0 })),
  archivos
});

const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
async function abrir(libro, { ancho, alto, tema, tactil = false }) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, hasTouch: tactil, isMobile: tactil, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(`try { localStorage.setItem('jlr:tema', '${tema}'); } catch (e) {} window.__vistaDemo = ${demo};`);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
  await p.goto(`${BASE}/es/vista/?demo#k=${token[libro]}&p=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('.flip__page img', { state: 'attached', timeout: 120000 });
  await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('astro-dev-toolbar')?.remove(); document.querySelector('[data-lector-indice]').click(); });
  await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('[data-pestana="citas"]').click());
  await p.waitForTimeout(400);
  return p;
}
const filas = (p) => p.$$eval('[data-lector-filas] .lector__fila strong', (x) => x.map((y) => y.textContent.trim()));
const texto = (p, s) => p.$eval(s, (x) => x.textContent.replace(/\s+/g, ' ').trim());
const visible = (p, s) => p.$eval(s, (x) => !x.hidden && x.getClientRects().length > 0);
const cielo = async (p) => { await p.click('[data-lector-filtrar]'); await p.waitForTimeout(700); };
const foto = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/jesus-${n}.png` }); };
const DE_JESUS = ['Isaías 61:1', 'Mateo 5:3-12', 'Lucas 15:11-32', 'Juan 3:1-11', 'Juan 14:6', 'Hechos 20:35', 'Apocalipsis 3:20'];

for (const [donde, o] of [['telefono', { ancho: 390, alto: 844, tema: 'oscuro', tactil: true }], ['escritorio', { ancho: 1280, alto: 800, tema: 'claro' }]]) {
  console.log(donde);
  const p = await abrir('A', o), J = '[data-lector-jesus]';
  verifica((await filas(p)).length === 13, 'sin filtro, las 13', await filas(p));
  await cielo(p);
  verifica(await visible(p, J), 'el boton «Palabras de Jesús» se ve al abrir');
  verifica(/^Palabras de Jesús/.test(await texto(p, '[data-lector-jesus-t]')) && await texto(p, '[data-lector-jesus-n]') === '7', 'con su numero (7)', await texto(p, J));
  const m = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const j = r('[data-lector-jesus]'), v = r('[data-lector-cielo-ver]'), c = r('.lector__cielo-cuerpo'), h = r('[data-lector-cielo]'); return { alto: j.height, sobre: j.bottom <= v.top, bajo: j.top >= c.bottom, dentro: j.left >= h.left && j.right <= h.right && v.bottom <= h.bottom, lista: c.height }; });
  verifica(m.alto >= 44 && m.sobre && m.bajo && m.dentro, 'abajo, aparte, de 44 px o mas y dentro de la hoja', m);
  verifica(m.lista >= 300, 'lo de arriba conserva su sitio', m);
  await foto(p, donde + '-1-apagado');
  await p.click(J); await p.waitForTimeout(900);
  verifica(await p.getAttribute(J, 'aria-pressed') === 'true', 'se queda puesto');
  verifica(await p.evaluate(() => document.activeElement === document.querySelector('[data-lector-jesus]')), 'el foco sigue en el boton');
  verifica(await texto(p, '[data-lector-cielo-ver]') === 'Ver 7 referencias', 'abajo: Ver 7 referencias', await texto(p, '[data-lector-cielo-ver]'));
  verifica(/^Palabras de Jesús/.test(await texto(p, '[data-lector-mapa-lectura]')), 'la linea lo dice', await texto(p, '[data-lector-mapa-lectura]'));
  const etapas = await p.$$eval('[data-lector-partes] .lector__parte', (x) => x.map((y) => [y.dataset.f.slice(2), y.disabled]));
  verifica(JSON.stringify(etapas) === JSON.stringify([['mayores', false], ['evangelios', false], ['hechos', false], ['profecia', false]]), 'solo las etapas donde hay palabras suyas', etapas);
  await foto(p, donde + '-2-puesto');
  await p.click('[data-lector-cielo-ver]'); await p.waitForTimeout(700);
  verifica(JSON.stringify(await filas(p)) === JSON.stringify(DE_JESUS), 'la lista: las suyas, con la marcada a mano (Isaías)', await filas(p));
  const resto = await p.$$eval('[data-lector-filas] .lector__fila', (x) => x.map((y) => [...y.querySelectorAll('span')].map((s) => s.textContent).find((s) => /^\d+ de \d+ versículos$/.test(s)) || ''));
  verifica(JSON.stringify(resto) === JSON.stringify(['', '', '', '7 de 11 versículos', '', '', '']), 'solo Juan 3:1-11 dice «7 de 11 versículos»', resto);
  verifica(/Palabras de Jesús$/.test(await texto(p, '[data-lector-filtrar-texto]')), '«Filtrar» lo dice');
  verifica(await visible(p, '[data-lector-filtrar] .lector__cruz') && !(await visible(p, '[data-lector-filtrar] svg:not(.lector__cruz)')), '«Filtrar» lleva la cruz, no el embudo');
  await foto(p, donde + '-3-lista');
  /* Se suma a lo demas: Evangelios + Jesus */
  await cielo(p);
  await p.click('[data-f="s:evangelios"]'); await p.waitForTimeout(600);
  verifica(await p.getAttribute(J, 'aria-pressed') === 'true' && await texto(p, '[data-lector-cielo-ver]') === 'Ver 4 referencias', 'con Evangelios: 4 y la cruz sigue', await texto(p, '[data-lector-cielo-ver]'));
  await p.click('[data-lector-cielo-ver]'); await p.waitForTimeout(700);
  verifica((await filas(p)).length === 4 && /^Filtrar: Palabras de Jesús, Evangelios \(NT\)$/.test(await texto(p, '[data-lector-filtrar-texto]')), 'la lista y el boton: Evangelios (NT)', await texto(p, '[data-lector-filtrar-texto]'));
  /* Ley (sin ninguna suya): al poner la cruz, se suelta y quedan todas las de Jesus */
  await p.click('[data-lector-filtrar-quita]'); await p.waitForTimeout(400);
  verifica((await filas(p)).length === 13, 'la × lo quita todo');
  await cielo(p);
  await p.click('[data-f="s:ley"]'); await p.waitForTimeout(500);
  await p.focus(J); await p.keyboard.press('Space'); await p.waitForTimeout(500);
  verifica(await texto(p, '[data-lector-cielo-ver]') === 'Ver 7 referencias', 'con el teclado, desde Ley: nunca cero', await texto(p, '[data-lector-cielo-ver]'));
  await p.click('[data-lector-cielo-todo]'); await p.waitForTimeout(600);
  verifica((await filas(p)).length === 13, '«Ver todo» lo quita');
  await p.context().close();

  const b = await abrir('B', o);
  await cielo(b);
  verifica(!(await visible(b, J)), 'un libro sin palabras suyas: el boton no aparece');
  await b.context().close();
  const c = await abrir('C', o);
  verifica(await visible(c, '[data-lector-filtro]'), 'un libro que solo cita Juan: «Filtrar» aparece');
  await cielo(c); await c.click(J); await c.waitForTimeout(400);
  verifica(await texto(c, '[data-lector-cielo-ver]') === 'Ver 2 referencias', 'y deja 2 de 3', await texto(c, '[data-lector-cielo-ver]'));
  await c.context().close();
}
verifica(!errores.length, 'sin errores en la pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`);
if (fallos.length) process.exit(1);
