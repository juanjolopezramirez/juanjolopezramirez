/* PRUEBA EN NAVEGADOR: el campo «Pág.» del lector nunca tapa las flechas, diga lo que diga (un numero largo, «Respaldo de contraportada» o
   un nombre inventado larguisimo), y nunca baja de 16 px (con menos, el iPhone acerca la pantalla al tocarlo).
     npm run dev -- --port 4391       (en otra terminal)
     BASE=http://localhost:4391 node tools/mesa-campo-pagina.mjs
   Variables: BASE, NAVEGADOR ("chrome", "msedge", "chromium" o "webkit", el motor de Safari; WEBKIT: la ruta de su ejecutable si la version
   no es la de playwright-core), PLAYWRIGHT_CORE, SHOTS. Sale con codigo 1 si algo falla. El acercamiento del iPhone solo se ve en un iPhone. */
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium, webkit } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '', NAVEGADOR = process.env.NAVEGADOR || 'chromium';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const nav = NAVEGADOR === 'webkit' ? await webkit.launch(process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {}) : await chromium.launch(NAVEGADOR === 'chromium' ? {} : { channel: NAVEGADOR });
let bien = 0; const fallos = [], errores = [];
const verifica = (c, m, d) => { if (c) bien++; else { fallos.push(m); console.log('  MAL', m, JSON.stringify(d)); } };

const N = 9, IMG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1260"><rect width="900" height="1260" fill="#f6f3ea"/></svg>').toString('base64');
const archivos = {};
for (let i = 1; i <= N; i++) for (const w of [900, 1600]) archivos[`ed/p00${i}-${w}.webp`] = IMG;
const enlace = (page) => ({ x: .1, y: .1 + page * .05, w: .5, h: .03, page });
/* Las guardas, sin numero (salen por su nombre); las de dentro, con uno de cuatro cifras; con y sin hoja de contenido */
const hojas = (conIndice) => Array.from({ length: N }, (_, p) => ({ text: 'Hoja ' + p, links: conIndice && p === 2 ? [4, 5, 6].map(enlace) : [], ...(p > 1 && p < N - 2 ? { folio: 1230 + p } : { sinFolio: true }) }));
const token = { es: 'Q'.repeat(43), en: 'U'.repeat(43) };
const hash = (t) => '\\x' + createHash('sha256').update(Buffer.from(t + '=', 'base64')).digest('hex');
const demo = JSON.stringify({
  ediciones: ['es', 'en'].map((l) => ({ id: l, obraId: null, titulo: 'Libro', idioma: l, paginas: N, ratio: .714, blando: false, hojas: hojas(l === 'es'), ficha: {}, carpeta: 'ed/' })),
  enlaces: ['es', 'en'].map((l) => ({ hash: hash(token[l]), vence: new Date(Date.now() + 864e5).toISOString(), revocado: false, edicionId: l, vistas: 0 })), archivos
});
const INVENTADO = 'Reconocimientos y agradecimientos internacionales del autor de este libro';

const medir = (p) => p.evaluate(() => {
  const r = document.querySelector('.book__ruta'), q = (s) => r.querySelector(s), b = (e) => { const x = e.getBoundingClientRect(); return { x: x.left, d: x.right, y: x.top, b: x.bottom, w: x.width }; };
  const caja = b(q('[data-lector-campo]')), nombre = q('[data-lector-campo-nombre]'), campo = q('[data-lector-pagina]');
  const choca = [...r.querySelectorAll('button, .book__ruta-barra')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').filter((e) => { const x = b(e); return x.x < caja.d - .5 && caja.x < x.d - .5 && x.y < caja.b - .5 && caja.y < x.b - .5; }).map((e) => e.className);
  const toca = [...r.querySelectorAll('.lector__paso')].filter((e) => e.getClientRects().length).every((e) => { const x = b(e); return [.15, .5, .85].every((k) => { const t = document.elementFromPoint(x.x + x.w * k, (x.y + x.b) / 2); return t && t.closest('button') === e; }); });
  const n = nombre.getClientRects().length ? b(nombre) : null;
  return { valor: campo.value, nombre: nombre.textContent, caja, choca, toca, letra: parseFloat(getComputedStyle(campo).fontSize), renglones: n ? Math.round((n.b - n.y) / (parseFloat(getComputedStyle(nombre).fontSize) * 1.15)) : 0, cortado: n ? nombre.scrollHeight > nombre.clientHeight + 2 : false, alto: b(r).b - b(r).y, ancho: document.documentElement.scrollWidth, numCortado: !n && campo.scrollWidth > campo.clientWidth + 1 };
});

for (const [ancho, alto] of [[320, 640], [360, 740], [375, 667], [390, 844], [412, 915], [430, 932], [520, 900], [667, 375], [844, 390], [820, 1180], [1280, 800]]) for (const l of ['es', 'en']) {
  const tactil = ancho < 1280, ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, hasTouch: tactil, isMobile: tactil, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(`window.__vistaDemo = ${demo};`);
  const p = await ctx.newPage(), aqui = `${ancho}x${alto} ${l}`;
  p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
  await p.goto(`${BASE}/es/vista/?demo#k=${token[l]}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('.flip__page img', { state: 'attached', timeout: 120000 });
  await p.waitForTimeout(2200);
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  const vistos = []; let altoMuelle = 0;
  const revisa = async (m, que) => {
    altoMuelle = altoMuelle || m.alto;
    verifica(!m.choca.length && m.toca, `${aqui}: «${que}» no toca a nadie`, m);
    verifica(m.ancho <= ancho && m.letra >= 16 && m.renglones <= 2 && Math.abs(m.alto - altoMuelle) < 1.5, `${aqui}: «${que}» cabe, a 16 px y sin mover el muelle`, m);
  };
  const pasos = ancho < 820;
  for (let k = 0; k < N; k++) {
    const m = await medir(p); vistos.push(m.nombre || m.valor);
    await revisa(m, m.valor);
    verifica(!m.cortado && !m.numCortado, `${aqui}: «${m.valor}» se lee entero`, m);
    if (SHOTS && /Respaldo de contra|Inside back/.test(m.valor)) await p.screenshot({ path: `${SHOTS}/campo-${NAVEGADOR}-${ancho}-${l}.png` });
    const b = p.locator(pasos ? '.lector__paso--d' : '.lector__lado--d button').first();
    if (await b.isDisabled()) break;
    /* Un toque de verdad, en la orilla de la flecha que da al campo: ahi era donde fallaba */
    const r = await b.boundingBox();
    if (tactil) await p.touchscreen.tap(r.x + (pasos ? 7 : r.width / 2), r.y + r.height / 2); else await p.mouse.click(r.x + 7, r.y + r.height / 2);
    await p.waitForTimeout(1150);
  }
  const contra = l === 'es' ? 'Respaldo de contraportada' : 'Inside back cover';
  verifica(vistos[vistos.length - 1] === (l === 'es' ? 'Contraportada' : 'Back cover') && (vistos.includes(contra) || !pasos) && vistos.length >= (pasos ? N - 1 : 4), `${aqui}: las flechas pasan el libro entero`, vistos);
  /* Cualquier otro nombre, por largo que sea */
  await p.evaluate((t) => { const r = document.querySelector('.book__ruta'); r.querySelector('[data-lector-campo-nombre]').textContent = t; r.querySelector('[data-lector-campo]').setAttribute('data-nombre', ''); }, INVENTADO);
  await revisa(await medir(p), 'un nombre inventado');
  /* Escribir: el campo se ve, y el nombre no estorba */
  await p.locator('[data-lector-pagina]').focus(); await p.waitForTimeout(120);
  const e = await p.evaluate(() => { const i = document.querySelector('[data-lector-pagina]'), n = document.querySelector('[data-lector-campo-nombre]'); return [getComputedStyle(i).opacity, getComputedStyle(n).visibility, getComputedStyle(n).display]; });
  verifica(e[0] === '1' && (e[1] === 'hidden' || e[2] === 'none'), `${aqui}: al escribir se ve lo que se escribe`, e);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  verifica(!!(await medir(p)).valor && await p.evaluate(() => document.activeElement !== document.querySelector('[data-lector-pagina]')), `${aqui}: Escape lo deja como estaba`, await medir(p));
  await p.locator('[data-lector-pagina]').fill('1234'); await p.keyboard.press('Enter'); await p.waitForTimeout(1600);
  verifica(/1234/.test((await medir(p)).valor), `${aqui}: y lleva a la pagina`, await medir(p));
  await revisa(await medir(p), 'con «Volver» a la vista');
  await ctx.close();
}
verifica(!errores.length, 'sin errores de JavaScript', errores);
console.log(`\n${NAVEGADOR}: ${bien} bien, ${fallos.length} mal`);
await nav.close();
process.exit(fallos.length ? 1 : 0);
