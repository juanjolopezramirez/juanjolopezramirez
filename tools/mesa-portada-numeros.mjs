/* PRUEBA EN NAVEGADOR: los numeros de las hojas de la portada despues de su respaldo (2026-12-11).
     npm run dev                      (en otra terminal)
     BASE=http://127.0.0.1:4391 PLAYWRIGHT_CORE=… node tools/mesa-portada-numeros.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar el PDF). Sale con codigo 1 si algo falla.

   Cubre: una portada de seis hojas (texto, cuatro paginas libres, texto) en el libro de prueba; en la mesa, la portada y su
   respaldo sin numero y las demas con el suyo, en «La primera hoja» (3…6) y en «como un libro» (1…4); y el PDF impreso, hoja por
   hoja, con los mismos numeros (las hojas de texto por el contador del margen, las libres por su marca). */
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '';
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;
const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
const fallos = []; let bien = 0;
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(d === undefined ? m : `${m} :: ${JSON.stringify(d)}`); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const esperar = (ms) => p.waitForTimeout(ms);

await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
await p.waitForSelector('.tal-obra', { timeout: 120000 });
await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
await esperar(1000);

/* Cuatro paginas libres en el primer capitulo, y ese capitulo es la portada */
for (let i = 0; i < 4; i++) {
  await p.locator('[data-pestana="insertar"]').click(); await esperar(200);
  await p.locator('[data-grupo="insertar"] details.tal-b-mas', { hasText: 'Página' }).first().locator('summary').click(); await esperar(150);
  await p.locator('[data-insertar="libre"]').click(); await esperar(600);
}
await p.locator('.cap-mini__nombre').first().click({ button: 'right' }); await esperar(300);
await p.locator('.tal-menu:popover-open .tal-menu__op', { hasText: 'Es la portada' }).click(); await esperar(1200);

const mesa = () => p.evaluate(() => ({
  libres: [...document.querySelectorAll('.tal-lienzo .pag-libre-ed .hoja')].map((h) => [...h.querySelectorAll('.marca-libre__texto')].map((x) => x.textContent).join('|')),
  pies: [...document.querySelectorAll('.tal-lienzo .pie-pagina, .tal-lienzo .pie')].map((x) => x.textContent.trim())
}));
const modo = async (m) => {
  await p.evaluate((v) => { const s = document.querySelector('select[name=numeracionModo]'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, m);
  await esperar(1500);
};

console.log('A. la mesa');
await modo('continua');
let m = await mesa();
verifica(JSON.stringify(m.libres) === JSON.stringify(['', '3', '4', '5']) && JSON.stringify(m.pies) === JSON.stringify(['6']), '«La primera hoja»: la portada y su respaldo sin numero; las hojas 3–6 dicen 3–6', m);
await modo('libro');
m = await mesa();
verifica(JSON.stringify(m.libres) === JSON.stringify(['', '1', '2', '3']) && JSON.stringify(m.pies) === JSON.stringify(['4']), '«como un libro»: las hojas 3–6 dicen 1–4', m);

console.log('B. el PDF');
await p.locator('[data-tal-imprimir]').click();
const marco = () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
let f = null;
for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = marco(); }
await esperar(4000);
f = marco();
let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
html = html.replace(/<script[\s\S]*?<\/script>/g, '');
const q = await ctx.newPage();
await q.goto(`${BASE}/es/legal/`).catch(() => {});
await q.setContent(html, { waitUntil: 'load' });
await q.waitForTimeout(1500);
const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true });
if (SHOTS) writeFileSync(`${SHOTS}/portada-numeros.pdf`, pdf);
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true, verbosity: 0 }).promise;
const paginas = [], nums = [];
for (let i = 1; i <= doc.numPages; i++) {
  const pg = await doc.getPage(i), tc = await pg.getTextContent(), alto = pg.view[3];
  paginas.push(tc.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim());
  /* El numero de la hoja: una cifra sola en el margen de abajo (el ultimo 12 % de la hoja) */
  nums.push(tc.items.filter((x) => /^\d{1,3}$/.test(x.str.trim()) && x.transform[5] < alto * 0.12).map((x) => x.str.trim()).join('|'));
}
console.log('   paginas del PDF', doc.numPages); paginas.forEach((x, i) => console.log(`    ${i + 1}: «${x.slice(0, 70)}»  pie: «${nums[i]}»`));
verifica(nums[0] === '' && nums[1] === '', 'la portada y su respaldo: sin numero', nums);
verifica(JSON.stringify(nums.slice(2, 6)) === JSON.stringify(['1', '2', '3', '4']), 'las hojas 3–6: 1, 2, 3, 4 (como en la mesa)', nums);

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`);
if (fallos.length) process.exit(1);
