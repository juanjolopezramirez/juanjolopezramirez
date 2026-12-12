/* PRUEBA EN NAVEGADOR: la pagina de creditos del Taller (contenido/taller/Creditos.js, PanelCreditos.js).
     npm run dev                      (en otra terminal)
     BASE=http://127.0.0.1:4391 PLAYWRIGHT_CORE=… node tools/mesa-creditos.mjs
   Las mismas variables que tools/mesa-pasaje-jesus.mjs (BASE, NAVEGADOR, PLAYWRIGHT_CORE, SHOTS). Sale con codigo 1 si algo falla.

   Cubre: Insertar → Página → «Página de créditos»; el panel (autor, licencia, Biblias, frases, ISBN); que la pagina cambia sola con
   el titulo del libro y con las primeras palabras de Jesus; Ctrl+Z; el bloque en una pagina de diseño; papel oscuro; y que la hoja
   del PDF dice lo mismo que la mesa. */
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
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(m); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const esperar = (ms) => p.waitForTimeout(ms);

await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
await p.waitForSelector('.tal-obra', { timeout: 120000 });
await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
await esperar(1000);

const CAJA = '.tal-lienzo .obj--creditos';
const renglones = () => p.evaluate((s) => { const c = [...document.querySelectorAll(s)]; return c.length ? [...c[0].querySelectorAll('p')].map((x) => x.textContent) : null; }, CAJA);
const tiene = async (t) => (await renglones() || []).some((x) => x.includes(t));
const panel = p.locator('[data-tal-panel]');
const escribir = async (l, t) => { await l.fill(t); await l.press('Tab'); await esperar(500); };
const abrir = async (t) => { const s = panel.locator('summary', { hasText: t }); if (!(await s.evaluate((x) => x.parentElement.open))) await s.click(); await esperar(200); };

console.log('A. ponerla');
const antes = await p.evaluate(() => document.querySelectorAll('.tal-lienzo .pag-libre-ed').length);
await p.locator('.tal-lienzo .ProseMirror p').first().click(); await esperar(300);
await p.locator('[data-pestana="insertar"]').click(); await esperar(200);
await p.locator('.tal-grupo[data-grupo="insertar"] summary', { hasText: 'Página' }).first().click();
if (SHOTS) await p.screenshot({ path: `${SHOTS}/creditos-menu.png` });
await p.locator('[data-insertar="creditos"]').click(); await esperar(1200);
verifica(await p.evaluate(() => document.querySelectorAll('.tal-lienzo .pag-libre-ed').length) === antes + 1, 'hay una pagina mas');
const titulo = await p.locator('[data-tal-titulo]').inputValue(), anio = new Date().getFullYear();
let r = await renglones();
verifica(r && r[0] === titulo, 'empieza con el titulo del libro', r);
verifica(await tiene(`© ${anio}`) && await tiene('Todos los derechos reservados.') && await tiene(`Primera edición, ${anio}`), 'derechos y edicion con el año de hoy', r);
verifica(await panel.isVisible() && (await panel.locator('h2').textContent()) === 'Créditos', 'su panel queda abierto');
verifica(await p.evaluate((s) => { const h = document.querySelector(s).closest('.hoja'); return !h.querySelector('.asa--giro') && h.querySelectorAll('.asa').length === 8; }, CAJA), 'se agranda, pero no gira');
const lugar = await p.evaluate((s) => { const c = document.querySelector(s), i = c.querySelector('.creditos').getBoundingClientRect(), k = c.getBoundingClientRect(); return { abajo: Math.abs(i.bottom - k.bottom), izq: Math.abs(i.left - k.left) }; }, CAJA);
verifica(lugar.abajo < 2 && lugar.izq < 2, 'abajo, a la izquierda', lugar);
const ve = await p.evaluate((s) => { const i = document.querySelector(`${s} .creditos`).getBoundingClientRect(), k = document.querySelector('.tal-fondo').getBoundingClientRect(); return { arriba: i.top - k.top, abajo: k.bottom - i.bottom }; }, CAJA);
verifica(ve.arriba >= 0 && ve.abajo >= 0, 'y el texto se ve sin bajar a buscarlo', ve);

console.log('B. el panel');
await escribir(panel.locator('label', { hasText: 'Autor del libro' }).locator('input'), 'Ana Ruiz');
verifica(await tiene(`© ${anio} Ana Ruiz. Todos`), 'el autor entra en la linea de derechos', await renglones());
verifica(await p.evaluate(() => document.querySelector('[data-tal-pagina]').elements.autor.value) === 'Ana Ruiz', 'y es el autor del libro (el del encabezado)');
await panel.locator('select').filter({ hasText: 'CC BY-NC-ND' }).selectOption('by-nc'); await esperar(500);
verifica(await tiene('CC BY-NC 4.0') && !(await tiene('Ninguna parte')), 'con Creative Commons, sin «ninguna parte puede reproducirse»', await renglones());
await panel.locator('select').filter({ hasText: 'CC BY-NC-ND' }).selectOption('todos'); await esperar(500);
const masBiblias = panel.locator('select').filter({ hasText: 'Elige una' });
await masBiblias.selectOption('rvr1960'); await esperar(500);
verifica(await tiene('Sociedades Bíblicas en América Latina'), 'la RVR1960 trae su aviso');
verifica((await panel.locator('.tal-cred__ojo').first().textContent()).includes('Si el libro se vende, pide antes permiso'), 'y avisa del permiso si el libro se vende');
await masBiblias.selectOption('nvi'); await esperar(500);
const nBiblias = (await renglones()).length;
verifica(await panel.locator('.tal-cred__biblia').count() === 2 && !(await tiene('Internacional')), 'la NVI sin confirmar no imprime nada inventado');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/creditos-panel.png` });
await escribir(panel.locator('.tal-cred__biblia').nth(1).locator('textarea'), 'Aviso de la NVI pegado.');
verifica(await tiene('Aviso de la NVI pegado.') && (await renglones()).length === nBiblias + 1, 'lo pegado si sale');
await panel.locator('.tal-cred__biblia').nth(1).locator('button').click(); await esperar(500);
verifica(await panel.locator('.tal-cred__biblia').count() === 1 && !(await tiene('NVI')), 'y se quita');
await p.locator('.tal-lienzo .hoja:has(.obj--creditos)').first().focus(); await p.keyboard.press('Control+z'); await esperar(600);
verifica(await tiene('Aviso de la NVI pegado.'), 'Ctrl+Z la devuelve', await renglones());
await p.keyboard.press('Control+y'); await esperar(600);

await p.locator(CAJA).first().click(); await esperar(400);
await abrir('Frases');
const edicion = panel.locator('textarea[aria-label="Edición"]');
verifica((await edicion.getAttribute('placeholder')) === `Primera edición, ${anio}`, 'la frase del Taller se ve de fondo');
await escribir(panel.locator('label', { hasText: 'Autor del libro' }).locator('input'), 'Ana Ruiz Gil');
verifica((await panel.locator('textarea[aria-label="Derechos"]').getAttribute('placeholder')).includes('Ana Ruiz Gil.'), 'y cambia enseguida con el autor');
await escribir(edicion, 'Segunda edición, 2030');
verifica(await tiene('Segunda edición, 2030') && !(await tiene('Primera edición')), 'la del autor manda');
await panel.locator('label', { hasText: 'Aviso de copia' }).locator('input').uncheck(); await esperar(500);
verifica(!(await tiene('Ninguna parte')), 'una linea se apaga');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/creditos-frases.png` });
await abrir('Edición, contacto y más');
const isbn = panel.locator('label', { hasText: 'ISBN' }).locator('input').first();
await escribir(isbn, '978-0-306-40615-8');
verifica(await tiene('ISBN 978-0-306-40615-8') && (await panel.textContent()).includes('los números no cuadran'), 'un ISBN que no cuadra avisa, sin bloquear');
await escribir(isbn, '978-0-306-40615-7');
verifica(!(await panel.textContent()).includes('los números no cuadran'), 'uno bueno, no');

console.log('B2. la letra de cada renglon');
const estiloDe = (t) => p.evaluate(([s, x]) => { const e = [...document.querySelectorAll(`${s} p`)].find((n) => n.textContent.includes(x)), c = getComputedStyle(e); return { f: c.fontFamily.split(',')[0].replace(/"/g, ''), w: c.fontWeight, i: c.fontStyle, c: c.color, t: parseFloat(c.fontSize) }; }, [CAJA, t]);
const cajaLetra = panel.locator('.tal-pliegue', { has: p.locator('.tal-cred__letra') });
const renglon = panel.locator('select[data-clave="lista:credito:renglon"]'), fuente = panel.locator('select[data-clave="lista:credito:fuente"]');
const tocar = async (t) => { await p.locator(`${CAJA} p`, { hasText: t }).first().click(); await esperar(500); };
const normal = await estiloDe('Todos los derechos');
await tocar(titulo);
verifica(await renglon.isVisible() && (await renglon.inputValue()) === 'titulo', 'tocar un renglon abre su letra', await renglon.inputValue().catch(() => 'no esta'));
verifica((await fuente.locator('option').allTextContents()).includes('Montserrat'), 'Montserrat viene puesta');
await fuente.selectOption('Montserrat'); await esperar(400);
await panel.locator('button[aria-label="Cursiva"]').click(); await esperar(300);
await panel.locator('button[aria-label="Negrita"]').click(); await esperar(300);
await panel.locator('.tal-cred__letra input').fill('20'); await panel.locator('.tal-cred__letra input').press('Enter'); await esperar(500);
let e1 = await estiloDe(titulo);
verifica(e1.f === 'Montserrat' && e1.i === 'italic' && e1.w === '400' && e1.t > normal.t * 1.8, 'fuente, cursiva, sin negrita y a 20 puntos', e1);
verifica(JSON.stringify(await estiloDe('Todos los derechos')) === JSON.stringify(normal), 'los demas renglones no cambian');
verifica((await renglon.locator('option').allTextContents()).includes('• Título'), 'la lista marca cual tiene letra propia', await renglon.locator('option').allTextContents());
await tocar('Sociedades Bíblicas');
verifica((await renglon.locator('option:checked').textContent()) === 'Reina-Valera 1960' && (await fuente.inputValue()) === '', 'al tocar la Biblia, la barra habla de ella');
await cajaLetra.locator('.tal-color__boton').click(); await esperar(300);
await cajaLetra.locator('.tal-color__m').nth(9).click(); await esperar(500);
const biblia1 = await estiloDe('Sociedades Bíblicas');
verifica(biblia1.c !== normal.c && (await estiloDe('Todos los derechos')).c === normal.c, 'su color es solo suyo', { biblia1, normal });
await renglon.selectOption('todo'); await esperar(400);
await fuente.selectOption('Bricolage Grotesque'); await esperar(500);
verifica((await estiloDe('Todos los derechos')).f === 'Bricolage Grotesque' && (await estiloDe(titulo)).f === 'Montserrat', 'la letra de todos respeta la propia de cada uno');
verifica((await fuente.locator('option').first().textContent()) === 'Letra del libro', 'en «Todos», la primera opcion es la letra del libro');
await renglon.selectOption('derechos'); await esperar(400);
verifica((await fuente.locator('option').first().textContent()) === 'Como los demás' && (await fuente.inputValue()) === '', 'y en un renglon, «Como los demás»');
await renglon.selectOption('todo'); await esperar(400);
const ancho = await panel.evaluate((x) => ({ s: x.scrollWidth, c: x.clientWidth }));
verifica(ancho.s <= ancho.c + 1, 'el panel no se desborda', ancho);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/creditos-letra.png` });
await fuente.selectOption(''); await esperar(500);
await p.locator('.tal-lienzo .hoja:has(.obj--creditos)').first().focus(); await p.keyboard.press('Control+z'); await esperar(600);
verifica((await estiloDe('Todos los derechos')).f === 'Bricolage Grotesque', 'Ctrl+Z la devuelve');
await p.keyboard.press('Control+y'); await esperar(500);
const letraAntes = await estiloDe(titulo);

console.log('C. sigue al libro');
await escribir(p.locator('[data-tal-titulo]'), 'Otro título');
verifica((await renglones())[0] === 'Otro título', 'cambia el titulo del libro y cambia aqui', await renglones());
const jesusAntes = await tiene('Las palabras de Jesús aparecen');
const parrafo = p.locator('.tal-lienzo .ProseMirror > p').filter({ hasText: /\S{3,}\s+\S{3,}/ }).first();
await parrafo.click(); await p.keyboard.press('Home'); await p.keyboard.press('Control+Shift+ArrowRight'); await esperar(400);
await p.keyboard.press('Alt+Shift+J'); await esperar(1500);
verifica(!jesusAntes && await tiene('Las palabras de Jesús aparecen en rojo.'), 'con las primeras palabras de Jesus marcadas, sale su linea', { jesusAntes, r: await renglones() });
verifica(await p.evaluate((s) => getComputedStyle(document.querySelector(`${s} .jesus`)).color, CAJA) === 'rgb(168, 42, 30)', 'en el mismo rojo del libro');
/* Dios y el Espiritu Santo: cada uno suma su renglon, en su color */
for (const tecla of ['D', 'E']) {
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Control+Shift+ArrowRight'); await esperar(200);
  await p.keyboard.press('Alt+Shift+' + tecla); await esperar(1500);
}
const aclara = await p.evaluate((s) => ['dios', 'jesus', 'espiritu'].map((k) => { const e = document.querySelector(`${s} .${k}`); return e ? [e.textContent, getComputedStyle(e).color] : null; }), CAJA);
verifica(JSON.stringify(aclara) === JSON.stringify([['Las palabras de Dios aparecen en este color.', 'rgb(154, 75, 0)'], ['Las palabras de Jesús aparecen en rojo.', 'rgb(168, 42, 30)'], ['Las palabras del Espíritu Santo aparecen en este color.', 'rgb(29, 95, 168)']]), 'los creditos aclaran los tres colores', aclara);
if (SHOTS) await p.locator(CAJA).first().screenshot({ path: `${SHOTS}/creditos-voces.png` });

console.log('D. el bloque en otra pagina de diseño');
await p.locator('[data-pestana="insertar"]').click(); await esperar(200);
await p.locator('.tal-grupo[data-grupo="insertar"] summary', { hasText: 'Página' }).first().click();
await p.locator('[data-insertar="libre"]').click(); await esperar(900);
await panel.locator('button[aria-label="Agregar créditos"]').click(); await esperar(700);
verifica(await p.locator(CAJA).count() === 2, 'el boton «Agregar créditos» lo pone ahi');
await p.keyboard.press('Delete'); await esperar(600);
verifica(await p.locator(CAJA).count() === 1, 'y Supr lo borra');

console.log('D2. papel oscuro');
await p.locator(CAJA).first().click(); await p.keyboard.press('Escape'); await esperar(300);
const hojaCred = () => p.evaluate((s) => { const c = document.querySelector(s), h = c.closest('.hoja'); const cs = (e) => getComputedStyle(e); return { papel: cs(h).backgroundColor, letra: cs(c.querySelector('p')).color, rojo: cs(c.querySelector('.jesus')).color }; }, CAJA);
await panel.locator('.tal-color__boton').first().click(); await esperar(300);
await panel.locator('.tal-color__m[title="#111111"], .tal-color__m[aria-label*="#111111"]').first().click(); await esperar(700);
const osc = await hojaCred();
verifica(osc.papel === 'rgb(17, 17, 17)' && osc.letra === 'rgb(255, 255, 255)' && osc.rojo === 'rgb(255, 156, 143)', 'en papel oscuro la letra va clara y el rojo se aclara', osc);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/creditos-oscuro.png` });
await p.locator('.tal-lienzo .hoja:has(.obj--creditos)').first().focus(); await p.keyboard.press('Control+z'); await esperar(600);

console.log('E. la hoja que se imprime');
await p.locator('[data-tal-imprimir]').click();
const marco = () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
let f = null;
for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = marco(); }
await esperar(4000);
f = marco();
const hoja = f ? await f.evaluate(() => { const c = document.querySelector('.obj--creditos'); return c ? { t: [...c.querySelectorAll('p')].map((x) => x.textContent), letra: getComputedStyle(c).fontSize, rojo: getComputedStyle(c.querySelector('.jesus')).color } : null; }) : null;
r = await renglones();
verifica(hoja && JSON.stringify(hoja.t) === JSON.stringify(r), 'dice lo mismo que la mesa', { hoja, r });
const enHoja = f ? await f.evaluate(() => { const e = document.querySelector('.obj--creditos p'), c = getComputedStyle(e); return { f: c.fontFamily.split(',')[0].replace(/"/g, ''), w: c.fontWeight, i: c.fontStyle, c: c.color, t: Math.round(parseFloat(c.fontSize)) , lista: document.fonts.check('italic 400 16px Montserrat') }; }) : null;
verifica(enHoja && enHoja.f === letraAntes.f && enHoja.i === 'italic' && enHoja.w === '400' && enHoja.t === 27 && enHoja.lista, 'el titulo sale con la letra elegida, ya cargada', { enHoja, letraAntes });
verifica(hoja && hoja.letra === '12px' && hoja.rojo === 'rgb(168, 42, 30)', 'a 9 puntos, y lo de Jesus en su rojo', hoja);
if (f && SHOTS) {
  let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const q = await ctx.newPage();
  await q.goto(`${BASE}/es/legal/`).catch(() => {});
  await q.setContent(html, { waitUntil: 'load' });
  await q.waitForTimeout(1500);
  writeFileSync(`${SHOTS}/creditos.pdf`, await q.pdf({ preferCSSPageSize: true, printBackground: true }));
}

verifica(errores.length === 0, 'sin errores en la pagina', errores);
console.log(`\n${bien} bien, ${fallos.length} mal`);
await nav.close();
process.exit(fallos.length ? 1 : 0);
