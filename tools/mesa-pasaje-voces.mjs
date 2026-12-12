/* PRUEBA EN NAVEGADOR: «¿Quién habla?» en el panel de un «Pasaje bíblico» (taller/VocesPasaje.js) y el aviso de version nueva
   (taller/VersionNueva.js).
     npm run dev                      (en otra terminal)
     BASE=http://127.0.0.1:4391 PLAYWRIGHT_CORE=… node tools/mesa-pasaje-voces.mjs
   Variables: las de mesa-pasaje-jesus.mjs (BASE, NAVEGADOR, PLAYWRIGHT_CORE, SHOTS). Sale con codigo 1 si algo falla. */
import { pathToFileURL } from 'node:url';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '';
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;
const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage(), errores = [];
p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
const fallos = []; let bien = 0;
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(m); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const esperar = (ms) => p.waitForTimeout(ms);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DIOS = 'rgb(154, 75, 0)', JESUS = 'rgb(168, 42, 30)', ESPIRITU = 'rgb(29, 95, 168)';

async function abrir() {
  await p.waitForSelector('.tal-obra', { timeout: 120000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await esperar(1000);
}
await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
await abrir();

console.log('A. marcar dentro del pasaje');
const TEXTO = 'Y respondió Dios á Moisés: YO SOY EL QUE SOY.', SUYO = 'YO SOY EL QUE SOY.';
await p.locator('.tal-lienzo .ProseMirror > p').first().click(); await esperar(300);
await p.locator('[data-pestana="insertar"]').click(); await esperar(200);
await p.locator('[data-insertar="pasaje"]').click(); await esperar(800);
const campo = p.locator('.tal-panel textarea:visible').last();
await campo.fill(TEXTO); await esperar(200);
const ref = p.locator('input[maxlength="120"]:visible').last();
await ref.fill('Éxodo 3:14'); await ref.press('Tab'); await esperar(900);
const elegir = async (x) => { await campo.focus(); await campo.evaluate((t, y) => { const i = t.value.indexOf(y); t.setSelectionRange(i, i + y.length); }, x); await esperar(200); };
const voz = (k) => p.locator(`.tal-voces [data-voz="${k}"]`);
const enHoja = () => p.evaluate(() => [...[...document.querySelectorAll('.tal-lienzo figure.pasaje')].pop().querySelectorAll('blockquote span')].map((s) => [s.textContent, getComputedStyle(s).color]));
verifica(await voz('dios').isVisible() && await voz('jesus').isVisible() && await voz('espiritu').isVisible(), 'el panel del pasaje trae la zarza, la cruz y la paloma');
verifica((await enHoja()).length === 0, 'al principio, sin color', await enHoja());
await elegir(SUYO); await voz('dios').click(); await esperar(500);
verifica(igual(await enHoja(), [[SUYO, DIOS]]), 'la zarza: lo elegido, en su color, y solo eso', await enHoja());
verifica(await voz('dios').getAttribute('aria-pressed') === 'true' && await campo.evaluate((t) => t.value.slice(t.selectionStart, t.selectionEnd)) === SUYO, 'queda apretada y lo elegido sigue elegido');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/pasaje-voces.png` });
await voz('espiritu').click(); await esperar(500);
verifica(igual(await enHoja(), [[SUYO, ESPIRITU]]), 'la paloma toma su lugar', await enHoja());
await voz('espiritu').click(); await esperar(500);
verifica((await enHoja()).length === 0 && await voz('espiritu').getAttribute('aria-pressed') === 'false', 'otro toque la quita', await enHoja());
await p.keyboard.press('Alt+Shift+D'); await esperar(500);
verifica(igual(await enHoja(), [[SUYO, DIOS]]), 'Alt+Mayús+D tambien', await enHoja());
await campo.evaluate((t) => t.setSelectionRange(2, 2)); await voz('jesus').click(); await esperar(300);
verifica(igual(await enHoja(), [[SUYO, DIOS]]) && /Primero elige/.test(await p.textContent('[data-tal-dicho]')), 'sin nada elegido no marca: lo dice', await p.textContent('[data-tal-dicho]'));

console.log('B. corregir el texto, escribir y marcar sin salir del campo, y Ctrl+Z');
await campo.fill(`Entonces dijo: ${SUYO}`); await campo.press('Tab'); await esperar(600);
verifica(igual(await enHoja(), [[SUYO, DIOS]]), 'el color sigue en sus palabras', await enHoja());
await campo.focus(); await campo.press('End'); await campo.pressSequentially(' Amén'); await elegir('Amén'); await voz('espiritu').click(); await esperar(600);
verifica(igual(await enHoja(), [[SUYO, DIOS], ['Amén', ESPIRITU]]), 'lo recien escrito se puede marcar de una', await enHoja());
await p.locator('[data-tal-deshacer]').click(); await esperar(600);
verifica(igual(await enHoja(), [[SUYO, DIOS]]), 'deshacer quita esa marca y deja la otra', await enHoja());

await campo.fill(`Dijo: ${SUYO} Y fue.`); await campo.press('Tab'); await esperar(400);
verifica(igual(await enHoja(), [[SUYO, DIOS]]), 'reemplazar todo el texto: las mismas palabras siguen en su color', await enHoja());
await campo.focus(); await campo.press('Control+Home'); await campo.pressSequentially('Y '); await campo.press('Control+End'); await campo.pressSequentially(' Fin.'); await campo.press('Tab'); await esperar(600);
verifica(await campo.inputValue() === `Y Dijo: ${SUYO} Y fue. Fin.` && igual(await enHoja(), [[SUYO, DIOS]]), 'dos correcciones de una vez: el color de en medio se queda', await enHoja());

await elegir(SUYO); await campo.press('Delete'); await esperar(150); await campo.press('Control+z'); await esperar(150); await campo.press('Tab'); await esperar(500);
verifica((await campo.inputValue()).includes(SUYO) && igual(await enHoja(), [[SUYO, DIOS]]), 'borrar y Ctrl+Z en el campo: vuelve con su color', [await campo.inputValue(), await enHoja()]);

console.log('B2. copiar y pegar con sus colores');
await campo.focus(); await campo.press('Control+a'); await campo.press('Control+c'); await campo.press('Control+v'); await esperar(600);
verifica(igual(await enHoja(), [[SUYO, DIOS]]), 'de un pasaje a otro: entra con su color, sin salir del campo', await enHoja());
await p.evaluate(() => { const e = window.__taller.mesa.vivos.find((x) => x.editor).editor; e.commands.insertContentAt(e.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'Y dijo: ' }, { type: 'text', text: 'Sea la luz', marks: [{ type: 'dios' }] }, { type: 'text', text: ' y ' }, { type: 'text', text: 'abogara', marks: [{ type: 'espiritu' }] }] }); });
await esperar(500);
const parrafo = p.locator('.tal-lienzo .ProseMirror > p', { hasText: 'Sea la luz' }).last();
await parrafo.click(); await p.keyboard.press('Home'); await p.keyboard.press('Shift+End'); await p.keyboard.press('Control+c'); await esperar(200);
await p.locator('.tal-lienzo figure.pasaje').last().click(); await esperar(500);
await campo.focus(); await campo.press('Control+a'); await campo.press('Control+v'); await esperar(600);
verifica(await campo.inputValue() === 'Y dijo: Sea la luz y abogara' && igual(await enHoja(), [['Sea la luz', DIOS], ['abogara', ESPIRITU]]), 'de un parrafo de la hoja al pasaje', [await campo.inputValue(), await enHoja()]);
/* La pausa de una mano: el editor suelta la caja elegida unos 20 ms despues del clic, y pegar antes caeria sobre ella */
await campo.press('Control+a'); await campo.press('Control+c'); await parrafo.click(); await esperar(250); await p.keyboard.press('End'); await p.keyboard.press('Control+v'); await esperar(600);
const enParrafo = await p.evaluate(() => [...document.querySelectorAll('.tal-lienzo .ProseMirror > p')].map((x) => [...x.querySelectorAll('.dios, .espiritu')].map((s) => s.textContent)).filter((x) => x.length));
verifica(igual(enParrafo.flat(), ['Sea la luz', 'abogara', 'Sea la luz', 'abogara']), 'y del pasaje a un parrafo', enParrafo);
await p.locator('.tal-lienzo figure.pasaje').last().click(); await esperar(500);

console.log('C. el rojo automatico de Jesus');
await campo.fill('Porque de tal manera amó Dios al mundo'); await ref.fill('Juan 3:16'); await ref.press('Tab'); await esperar(700);
verifica(igual(await enHoja(), [['Porque de tal manera amó Dios al mundo', JESUS]]), 'Juan 3:16 sale solo en rojo', await enHoja());
await elegir('Porque'); verifica(await voz('jesus').getAttribute('aria-pressed') === 'true', 'la cruz se ve apretada ahi');
await voz('jesus').click(); await esperar(500);
verifica(igual(await enHoja(), [[' de tal manera amó Dios al mundo', JESUS]]), 'y se le puede quitar a unas palabras', await enHoja());
await elegir('Porque'); await voz('dios').click(); await esperar(500);

console.log('D. la hoja del PDF');
await p.locator('[data-tal-imprimir]').click();
let f = null;
for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = p.frames().find((x) => x.url().includes('/taller-hoja/')); }
await esperar(4000);
f = p.frames().find((x) => x.url().includes('/taller-hoja/'));
const papel = f ? await f.evaluate(() => [...document.querySelectorAll('.pasaje blockquote span')].map((s) => [s.textContent, getComputedStyle(s).color])) : null;
verifica(igual(papel, [['Porque', DIOS], [' de tal manera amó Dios al mundo', JESUS]]), 'los mismos colores en el PDF', papel);

console.log('E. el aviso de version nueva');
const aviso = p.locator('[data-tal-version-nueva]');
verifica(!(await aviso.isVisible()), 'sin version nueva no hay aviso');
const prepara = (guion) => p.evaluate((g) => { const v = window.__taller.version; v.propios = ['/_astro/viejo.js']; v.ultima = 0; v.pedir = async () => ({ ok: true, text: async () => `<script type="module" src="/_astro/${g}.js"></script>` }); return v.mirar(); }, guion);
await prepara('viejo'); verifica(!(await aviso.isVisible()), 'la misma version: nada');
const antes = await p.evaluate(() => document.querySelector('.tal-fondo').getBoundingClientRect().top);
await prepara('nuevo'); await esperar(300);
verifica(await aviso.isVisible() && await p.evaluate(() => document.querySelector('.tal-fondo').getBoundingClientRect().top) === antes, 'otra version: avisa, sin mover la hoja');
const caja = await aviso.boundingBox();
verifica(caja.x >= 0 && caja.x + caja.width <= 1280 && caja.y + caja.height <= 900, 'cabe en la pantalla', caja);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/version-nueva.png` });
await p.locator('[data-tal-version-luego]').click(); await p.evaluate(() => window.__taller.version.mirar());
verifica(!(await aviso.isVisible()), '«Después» lo calla');
await p.evaluate(() => { const v = window.__taller.version; v.callada = 0; v.pintar(); v.__g = v.alGuardar; v.alGuardar = async () => false; });
await p.locator('[data-tal-version-si]').click(); await esperar(500);
verifica(await p.evaluate(() => !!window.__taller.mesa && !document.querySelector('[data-tal-error]').hidden), 'si no se pudo guardar, no recarga: lo dice');
await p.evaluate(() => { const v = window.__taller.version; v.alGuardar = v.__g; window.__vieja = 1; });
await p.locator('[data-tal-version-si]').click();
await p.waitForFunction(() => !window.__vieja, null, { timeout: 60000 });
await p.waitForSelector('.tal-obra', { timeout: 60000 }); await esperar(800);
verifica(await p.evaluate(() => !window.__taller.mesa), 'guarda, recarga y queda en la lista de libros');
verifica(!errores.length, 'sin errores en la pagina', errores);
console.log(`\n${bien} bien, ${fallos.length} mal`);
await nav.close();
process.exit(fallos.length ? 1 : 0);
