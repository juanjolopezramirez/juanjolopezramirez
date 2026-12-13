/* PRUEBA EN NAVEGADOR: «¿Quién habla?» (Dios, Jesús, el Espíritu Santo), el filtro del Índice › Referencias bíblicas.
     npm run dev -- --port 4391       (en otra terminal)
     BASE=http://localhost:4391 node tools/mesa-filtro-voces.mjs
   Variables: BASE, NAVEGADOR (por omision el chromium de Playwright; "chrome" o "msedge" usan el instalado), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta de las capturas). Sale con codigo 1 si algo falla.

   Abre en el lector del enlace privado (/es/vista/?demo, en memoria) tres libros de prueba: uno con citas de los dos testamentos (de
   los tres, suyas en parte, de otros y dos junto a palabras marcadas a mano), uno donde no habla ninguno, y uno que solo cita Juan. En el telefono (390 x 844, oscuro) y en el escritorio (1280 x 800, claro). */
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
  A: ['GEN.1.1', 'EXO.3.1-14', 'PSA.23', 'ISA.61.1+', 'PRO.3.5', 'MAT.1.1', 'MAT.3.17', 'MAT.5.3-12', 'LUK.15.11-32', 'JHN.3.1-11', 'JHN.14.6', 'ACT.13.2', 'ACT.20.35', 'ROM.8.28*', 'EPH.2.8-9', 'REV.3.20'],
  /* + palabras de Jesus marcadas a mano al lado; * del Espiritu */
  B: ['GEN.1.1', 'ROM.8.28', 'EPH.2.8-9'],
  C: ['JHN.1.1', 'JHN.14.6', 'JHN.15.5']
};
const token = { A: 'Q'.repeat(43), B: 'U'.repeat(43), C: 'g'.repeat(42) + 'A' };
const bytea = (t) => '\\x' + createHash('sha256').update(Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/') + '=', 'base64')).digest('hex');
const hojas = (refs) => Array.from({ length: 6 }, (_, p) => ({ text: 'Hoja ' + p, links: p === 1 ? refs.map((r, i) => ({ x: 0.1, y: 0.05 + i * 0.06, w: 0.4, h: 0.03, href: enlaceDeNota({ v: 1, k: 'c', r: r.replace(/[+*]/, ''), ...(r.endsWith('+') ? { j: 1 } : r.endsWith('*') ? { vo: 'e' } : {}) }) })) : [] }));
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
  /* Un oido en la salida del audio: cuanto llega a sonar */
  await ctx.addInitScript(() => { const C = window.AudioContext; window.AudioContext = class extends C { get destination() { if (!this.oido) { this.oido = this.createAnalyser(); this.oido.fftSize = 2048; this.oido.connect(super.destination); window.__oido = this.oido; } return this.oido; } }; });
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
const foto = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/voces-${n}.png` }); };
const DE_JESUS = ['Isaías 61:1', 'Mateo 5:3-12', 'Lucas 15:11-32', 'Juan 3:1-11', 'Juan 14:6', 'Hechos 20:35', 'Apocalipsis 3:20'];

const DE_DIOS = ['Éxodo 3:1-14', 'Mateo 3:17'], DEL_ESPIRITU = ['Hechos 13:2', 'Romanos 8:28'];
const V = (v) => `[data-lector-voces] [data-v="${v}"]`, BOTON = '[data-lector-habla-b]';
const apretado = (p, v) => p.getAttribute(V(v), 'aria-pressed').then((x) => x === 'true');
const numero = (p, v) => texto(p, V(v) + ' [data-lector-voz-n]');
const moviendose = (p, s) => p.evaluate((x) => document.querySelector(x).getAnimations({ subtree: true }).filter((a) => a.animationName && /^voz/.test(a.animationName)).map((a) => a.animationName), s);
const ver = async (p) => { await p.click('[data-lector-cielo-ver]'); await p.waitForTimeout(700); };
const oye = (p, ms) => p.evaluate(async (ms) => { let alto = 0; const x = new Float32Array(2048), fin = performance.now() + ms; while (performance.now() < fin) { if (window.__oido) { window.__oido.getFloatTimeDomainData(x); for (const v of x) alto = Math.max(alto, Math.abs(v)); } await new Promise((r) => setTimeout(r, 25)); } return Number(alto.toFixed(3)); }, ms);
const fondo = (p, s, seudo = null) => p.$eval(s, (x, y) => getComputedStyle(x, y).backgroundImage, seudo);
const ORO = /rgb\(154, 106, 31\)/;
const sinCorte = (p, s) => p.$$eval(s, (x) => x.every((y) => y.scrollWidth <= y.clientWidth + 1));

for (const [donde, o] of [['telefono', { ancho: 390, alto: 844, tema: 'oscuro', tactil: true }], ['escritorio', { ancho: 1280, alto: 800, tema: 'claro' }]]) {
  console.log(donde);
  const p = await abrir('A', o);
  verifica((await filas(p)).length === 16, 'sin filtro, las 16', await filas(p));
  await cielo(p);
  verifica(await visible(p, BOTON) && await texto(p, '[data-lector-habla-t]') === '¿Quién habla?', 'el boton «¿Quién habla?» se ve al abrir');
  verifica(await p.getAttribute(BOTON, 'aria-expanded') === 'false' && !(await p.isVisible(V('j'))), 'con las tres personas guardadas');
  const m = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const j = r('[data-lector-habla-b]'), v = r('[data-lector-cielo-ver]'), c = r('.lector__cielo-cuerpo'), h = r('[data-lector-cielo]'); return { alto: j.height, sobre: j.bottom <= v.top, bajo: j.top >= c.bottom, dentro: j.left >= h.left && j.right <= h.right && v.bottom <= h.bottom, lista: c.height }; });
  verifica(m.alto >= 44 && m.sobre && m.bajo && m.dentro, 'abajo, aparte, de 44 px o mas y dentro de la hoja', m);
  verifica(m.lista >= 300, 'lo de arriba conserva su sitio', m);
  await foto(p, donde + '-1-cerrado');
  await p.click(BOTON); await p.waitForTimeout(600);
  const t = await p.$$eval('[data-lector-voces] [data-v]', (x) => x.map((y) => { const k = y.getBoundingClientRect(); return { n: y.textContent.replace(/\s+/g, ' ').trim(), w: Math.round(k.width), h: Math.round(k.height) }; }));
  verifica(t.length === 3 && t.every((x) => x.h >= 44 && x.w >= 44) && /^Dios2,/.test(t[0].n) && /^Jesús7,/.test(t[1].n) && /^Espíritu Santo2,/.test(t[2].n), 'al tocarlo salen las tres, con sus cuentas', t);
  verifica(await p.$eval('.lector__cielo-cuerpo', (x) => x.getBoundingClientRect().height) >= 200 && await p.evaluate(() => document.querySelector('[data-lector-cielo-ver]').getBoundingClientRect().bottom <= document.querySelector('[data-lector-cielo]').getBoundingClientRect().bottom), 'y todo sigue cabiendo');
  await foto(p, donde + '-2-abierto');

  await p.click(V('j')); await p.waitForTimeout(120);
  verifica((await moviendose(p, V('j'))).includes('vozLevanta') && (await moviendose(p, V('j'))).includes('vozOndea') && !(await moviendose(p, V('d'))).length, 'al elegir a Jesus se levanta su cruz y ondea el lienzo, y solo la suya', await moviendose(p, V('j')));
  await p.waitForTimeout(1700);
  verifica(await apretado(p, 'j') && await p.evaluate((s) => document.activeElement === document.querySelector(s), V('j')), 'se queda puesto, con el foco');
  verifica(await texto(p, '[data-lector-cielo-ver]') === 'Ver 7 referencias' && await texto(p, '[data-lector-habla-t]') === 'Palabras de Jesús', 'Ver 7 referencias', await texto(p, '[data-lector-cielo-ver]'));
  verifica(/^Palabras de Jesús/.test(await texto(p, '[data-lector-mapa-lectura]')), 'la linea lo dice', await texto(p, '[data-lector-mapa-lectura]'));
  const etapas = await p.$$eval('[data-lector-partes] .lector__parte', (x) => x.map((y) => [y.dataset.f.slice(2), y.disabled]));
  verifica(JSON.stringify(etapas) === JSON.stringify([['mayores', false], ['evangelios', false], ['hechos', false], ['profecia', false]]), 'solo las etapas donde hay palabras suyas', etapas);
  await ver(p);
  verifica(JSON.stringify(await filas(p)) === JSON.stringify(DE_JESUS), 'la lista: las suyas, con la marcada a mano (Isaías)', await filas(p));
  const resto = await p.$$eval('[data-lector-filas] .lector__fila', (x) => x.map((y) => [...y.querySelectorAll('span')].map((s) => s.textContent).find((s) => /^\d+ de \d+ versículos$/.test(s)) || ''));
  verifica(JSON.stringify(resto) === JSON.stringify(['', '', '', '7 de 11 versículos', '', '', '']), 'solo Juan 3:1-11 dice «7 de 11 versículos»', resto);
  verifica(/Palabras de Jesús$/.test(await texto(p, '[data-lector-filtrar-texto]')) && await p.isVisible('[data-lector-filtrar] .voz--j') && !(await p.isVisible('[data-lector-filtrar] > svg')), '«Filtrar» lo dice, con la cruz y sin el embudo');
  verifica(await p.$eval('[data-lector-filtrar] .voz--j', (x) => getComputedStyle(x).fill) === (o.tema === 'oscuro' ? 'rgb(168, 42, 30)' : 'rgb(255, 156, 143)'), 'y la cruz conserva su rojo', await p.$eval('[data-lector-filtrar] .voz--j', (x) => getComputedStyle(x).fill));

  /* Con un lugar: las dos cosas, en dos renglones, sin cortarse */
  await cielo(p);
  verifica(await p.isVisible(V('j')), 'al volver, las tres siguen a la vista');
  await p.click('[data-f="s:evangelios"]'); await p.waitForTimeout(600);
  verifica(await apretado(p, 'j') && await texto(p, '[data-lector-cielo-ver]') === 'Ver 4 referencias', 'con Evangelios: 4, y Jesus sigue', await texto(p, '[data-lector-cielo-ver]'));
  verifica(!(await moviendose(p, V('j'))).length, 'escoger un lugar no repite la animacion');
  await ver(p);
  const f = await p.evaluate(() => { const b = document.querySelector('[data-lector-filtrar-texto] > b'), l = document.querySelector('.lector__filtrar-lugar'); return { b: b.textContent, l: l.textContent, dos: l.getBoundingClientRect().top >= b.getBoundingClientRect().bottom - 1, alto: document.querySelector('[data-lector-filtrar]').getBoundingClientRect().height }; });
  verifica(f.b === 'Palabras de Jesús' && f.l === 'Evangelios (NT)' && f.dos && f.alto >= 44 && await sinCorte(p, '[data-lector-filtrar-texto] > *:not(.sr-only)'), '«Filtrar» dice «Palabras de Jesús» y debajo «Evangelios (NT)»', f);
  verifica((await filas(p)).length === 4 && /^Filtrar: Palabras de Jesús, Evangelios \(NT\)$/.test(await texto(p, '[data-lector-filtrar-texto]')), 'y asi se lee en voz alta', await texto(p, '[data-lector-filtrar-texto]'));
  await foto(p, donde + '-3-lista');
  await p.click('[data-lector-filtrar-quita]'); await p.waitForTimeout(400);
  verifica((await filas(p)).length === 16, 'la × lo quita todo');

  /* Dios y el Espiritu */
  await cielo(p); await p.click(BOTON); await p.waitForTimeout(500);
  await p.click(V('d'));
  const fuego = oye(p, 1300);
  await p.waitForTimeout(450);
  const zarza = await moviendose(p, V('d'));
  verifica(zarza.includes('vozPrende') && zarza.includes('vozLuz'), 'al elegir a Dios, la zarza prende', zarza);
  await foto(p, donde + '-4-zarza');
  await p.waitForTimeout(2000);
  verifica(await fuego > .03 && await fuego < .8, 'la zarza suena, sin saturar', await fuego);
  verifica(await p.$eval(V('d') + ' .voz__llama', (x) => getComputedStyle(x).opacity) === '0.55', 'y queda encendida', await p.$eval(V('d') + ' .voz__llama', (x) => getComputedStyle(x).opacity));
  await ver(p);
  verifica(JSON.stringify(await filas(p)) === JSON.stringify(DE_DIOS), 'la lista de Dios', await filas(p));
  verifica((await p.$$eval('[data-lector-filas] .lector__fila', (x) => x[0].textContent)).includes('9 de 14 versículos'), 'Éxodo 3:1-14 dice cuantos versiculos', await p.$$eval('[data-lector-filas] .lector__fila', (x) => x[0].textContent));
  await cielo(p);
  await p.click(V('e'));
  const alas = oye(p, 1200);
  await p.waitForTimeout(200);
  const ave = await moviendose(p, V('e'));
  verifica(await alas > .03 && await alas < .8, 'la paloma suena, sin saturar', await alas);
  verifica(ave.includes('vozBaja') && ave.includes('vozAletea'), 'al sumar al Espiritu, baja la paloma', ave);
  await p.waitForTimeout(1500);
  verifica(await apretado(p, 'd') && await apretado(p, 'e') && await texto(p, '[data-lector-habla-t]') === 'Dios y el Espíritu' && await texto(p, '[data-lector-cielo-ver]') === 'Ver 4 referencias', 'los dos se suman', await texto(p, '[data-lector-cielo-ver]'));
  verifica(!(await p.getAttribute('[data-lector-voces]', 'data-trino') !== null) && !ORO.test(await fondo(p, BOTON)) && await p.$eval('.lector__voces-fila', (x) => getComputedStyle(x, '::before').opacity) === '0', 'con dos, nada de oro');
  await p.waitForTimeout(2600);
  await p.click(V('j'));
  const [alto] = await Promise.all([oye(p, 1200), p.waitForTimeout(120).then(async () => {
    const m = await p.evaluate(() => document.querySelector('[data-lector-habla]').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').map((a) => a.animationName));
    verifica(m.includes('trinoPasa') && m.includes('trinoChispa') && ['vozPrende', 'vozLevanta', 'vozBaja'].every((x) => m.includes(x)), 'al juntarse las tres: el brillo cruza el oro, saltan las chispas y se encienden las tres', m);
  }), p.waitForTimeout(760).then(() => foto(p, donde + '-5-brillo'))]);
  verifica(alto > .03 && alto < .8, 'la Trinidad suena, sin saturar', alto);
  await p.waitForTimeout(1500);
  const oro = await p.evaluate(() => { const r = document.querySelector('[data-lector-voces]'), g = (s, k, e) => getComputedStyle(r.querySelector(s), e)[k]; return { hay: r.hasAttribute('data-trino'), op: g('.lector__voces-fila', 'opacity', '::before'), letra: g('[data-v="d"] b', 'color'), num: g('[data-v="d"] small', 'color'), dibujos: ['.voz--d', '.voz--j', '.voz--e'].map((s) => g(s, 'fill')), chispa: g('.lector__chispas i', 'opacity'), brilla: document.querySelector('[data-lector-habla]').hasAttribute('data-brilla') }; });
  verifica(oro.hay && oro.op === '1' && [oro.letra, oro.num, ...oro.dibujos].every((x) => x === 'rgb(255, 255, 255)') && oro.chispa === '0' && !oro.brilla && ORO.test(await fondo(p, '.lector__voces-fila', '::before')) && ORO.test(await fondo(p, BOTON)), 'las tres en oro, los dibujos y las letras en blanco, y el brillo ya paso', oro);
  await foto(p, donde + '-5-los-tres');
  await ver(p);
  verifica((await filas(p)).length === 11 && await sinCorte(p, '[data-lector-filtrar-texto] > *:not(.sr-only)') && await sinCorte(p, '[data-lector-filtro]'), 'los tres: 11, y el boton cabe', await texto(p, '[data-lector-filtrar-texto]'));
  verifica(ORO.test(await fondo(p, '[data-lector-filtrar]')) && await p.$$eval('[data-lector-filtrar] .voz', (x) => x.every((y) => getComputedStyle(y).fill === 'rgb(255, 255, 255)')), '«Filtrar» tambien va en oro, con los dibujos en blanco');
  await foto(p, donde + '-6-tres-lista');
  /* las parejas, con el lugar mas largo debajo: nada se corta */
  for (const quita of ['d', 'j', 'e']) {
    await cielo(p); await p.click(V(quita)); await p.waitForTimeout(250); await ver(p);
    verifica(await sinCorte(p, '[data-lector-filtrar-texto] > *:not(.sr-only)') && await p.$eval('[data-lector-filtro]', (x) => x.scrollWidth <= x.clientWidth + 1), 'la pareja cabe', await texto(p, '[data-lector-filtrar-texto]'));
    await cielo(p); await p.click(V(quita)); await p.waitForTimeout(250); await ver(p);
  }
  await cielo(p); await p.click(V('d')); await p.click(V('j')); await p.waitForTimeout(400); await ver(p);
  verifica(JSON.stringify(await filas(p)) === JSON.stringify(DEL_ESPIRITU), 'solo el Espiritu, con la marcada a mano (Romanos)', await filas(p));
  await p.click('[data-lector-filtrar-quita]'); await p.waitForTimeout(400);

  /* Poesia (sin ninguna suya): al poner a Jesus, se suelta y quedan todas las de Jesus */
  await cielo(p);
  await p.click('[data-f="s:poesia"]'); await p.waitForTimeout(500);
  await p.focus(BOTON); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  await p.focus(V('j')); await p.keyboard.press('Space'); await p.waitForTimeout(500);
  const suenaJ = await oye(p, 500);
  verifica(suenaJ > .01, 'la cruz suena, tambien con el teclado', suenaJ);
  await p.keyboard.press('Space'); await p.waitForTimeout(350);
  const calla = await oye(p, 300);
  verifica(calla < .004, 'al quitarla se calla enseguida', calla);
  await p.evaluate(() => document.querySelector('[data-book-sound]').click());
  await p.focus(V('j')); await p.keyboard.press('Space');
  const mudo = await oye(p, 700);
  verifica(mudo < .004 && await apretado(p, 'j'), 'con el sonido del libro apagado no suena nada, y se elige igual', mudo);
  await p.evaluate(() => document.querySelector('[data-book-sound]').click()); await p.waitForTimeout(300);
  verifica(await texto(p, '[data-lector-cielo-ver]') === 'Ver 7 referencias', 'con el teclado, desde Poesia: nunca cero', await texto(p, '[data-lector-cielo-ver]'));
  await p.click(V('e')); await p.waitForTimeout(250);
  await p.click('[data-lector-cielo-todo]'); await p.waitForTimeout(600);
  const despues = await oye(p, 250);
  verifica(despues < .004, '«Ver todo» tambien calla el sonido', despues);
  verifica((await filas(p)).length === 16, '«Ver todo» lo quita');
  await p.context().close();

  const b = await abrir('B', o);
  await cielo(b);
  verifica(!(await visible(b, BOTON)), 'un libro donde no habla ninguno: el boton no aparece');
  await b.context().close();
  const c = await abrir('C', o);
  verifica(await visible(c, '[data-lector-filtro]'), 'un libro que solo cita Juan: «Filtrar» aparece');
  await cielo(c); await c.click(BOTON); await c.waitForTimeout(500);
  verifica(await c.isDisabled(V('d')) && await c.isDisabled(V('e')) && await numero(c, 'd') === '–', 'quien no habla en ese libro se ve apagado');
  await c.click(V('j')); await c.waitForTimeout(400);
  verifica(await texto(c, '[data-lector-cielo-ver]') === 'Ver 2 referencias', 'y deja 2 de 3', await texto(c, '[data-lector-cielo-ver]'));
  await c.context().close();
}
console.log('telefono acostado y movimiento reducido');
{
  const p = await abrir('A', { ancho: 844, alto: 390, tema: 'oscuro', tactil: true });
  await cielo(p); await p.click(BOTON); await p.waitForTimeout(600);
  const m = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const v = r('[data-lector-cielo-ver]'), h = r('[data-lector-cielo]'), c = r('.lector__cielo-cuerpo'); return { dentro: v.bottom <= h.bottom + 1, cuerpo: c.height, voz: r('[data-lector-voces] [data-v]').height }; });
  verifica(m.dentro && m.cuerpo >= 60 && m.voz >= 44, 'acostado, todo cabe y se puede tocar', m);
  await foto(p, 'acostado');
  await p.click(V('d')); await p.click(V('j')); await p.click(V('e')); await p.waitForTimeout(1900);
  await foto(p, 'acostado-trino');
  await p.context().close();
  const q = await abrir('A', { ancho: 390, alto: 844, tema: 'claro', tactil: true });
  await q.emulateMedia({ reducedMotion: 'reduce' });
  await cielo(q); await q.click(BOTON); await q.waitForTimeout(300); await q.click(V('d')); await q.waitForTimeout(100);
  verifica(!(await moviendose(q, V('d'))).length && await apretado(q, 'd') && await q.$eval(V('d') + ' .voz__llama', (x) => getComputedStyle(x).opacity) === '0.55', 'con movimiento reducido no se mueve nada, y la zarza sale ya encendida', await moviendose(q, V('d')));
  await foto(q, 'telefono-claro');
  await q.click(V('j')); await q.click(V('e')); await q.waitForTimeout(200);
  const quieto = await q.evaluate(() => document.querySelector('[data-lector-habla]').getAnimations({ subtree: true }).filter((a) => a.animationName).length);
  verifica(quieto === 0 && await q.getAttribute('[data-lector-voces]', 'data-trino') !== null, 'y la Trinidad sale en oro, sin brillo que se mueva', quieto);
  await foto(q, 'trino-quieto');
  await q.context().close();
}
verifica(!errores.length, 'sin errores en la pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`);
if (fallos.length) process.exit(1);
