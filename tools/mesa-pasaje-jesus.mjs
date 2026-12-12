/* PRUEBA EN NAVEGADOR: lo que dice Jesus en rojo en el «Pasaje bíblico» del Taller (2026-12-11).
     npm run dev                      (en otra terminal)
     BASE=http://127.0.0.1:4391 PLAYWRIGHT_CORE=… node tools/mesa-pasaje-jesus.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas y el PDF). Sale con codigo 1 si algo falla.

   Cubre: en el libro de prueba, un pasaje de Juan 3:9-10 con un versiculo por renglon; en la mesa, Nicodemo en la tinta y Jesus en
   rojo desde «¿Tú eres…»; con papel oscuro, el rojo suave; y la hoja que se imprime (el mismo arbol que el PDF) con el mismo rojo. */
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

const TEXTO = 'Respondió Nicodemo, y díjole: ¿Cómo puede esto hacerse?\nRespondió Jesús, y díjole: ¿Tú eres el maestro de Israel, y no sabes esto?';
const JESUS = ' ¿Tú eres el maestro de Israel, y no sabes esto?';
const ROJO_CLARO = 'rgb(168, 42, 30)', ROJO_OSCURO = 'rgb(255, 156, 143)';

await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
await p.waitForSelector('.tal-obra', { timeout: 120000 });
await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
await esperar(1000);

/* El cursor en un parrafo del texto, y el pasaje desde «Insertar» */
await p.locator('.tal-lienzo .ProseMirror p').first().click(); await esperar(300);
await p.locator('[data-pestana="insertar"]').click(); await esperar(200);
await p.locator('[data-insertar="pasaje"]').click(); await esperar(800);
await p.locator('textarea:visible').last().fill(TEXTO); await esperar(400);
const ref = p.locator('input[maxlength="120"]:visible').last();
await ref.fill('Juan 3:9-10'); await ref.press('Tab'); await esperar(1200);

const enMesa = () => p.evaluate(() => {
  const f = [...document.querySelectorAll('.tal-lienzo figure.pasaje')].pop();
  if (!f) return null;
  const q = f.querySelector('blockquote');
  return {
    rojos: [...q.querySelectorAll('.pasaje__jesus')].map((s) => ({ t: s.textContent, c: getComputedStyle(s).color })),
    tinta: getComputedStyle(q).color,
    texto: q.textContent
  };
});
console.log('A. la mesa');
let m = await enMesa();
verifica(m && m.texto === TEXTO, 'el texto queda igual', m && m.texto);
verifica(m && m.rojos.length === 1 && m.rojos[0].t === JESUS, 'solo lo que dice Jesus va en rojo (Nicodemo no)', m);
verifica(m && m.rojos[0] && m.rojos[0].c === ROJO_CLARO && m.tinta !== ROJO_CLARO, 'el rojo de siempre sobre el papel blanco', m);
if (SHOTS) await p.locator('.tal-lienzo figure.pasaje').last().screenshot({ path: `${SHOTS}/pasaje-jesus-mesa.png` });

console.log('B. papel oscuro');
const caja = '.tal-lienzo .capitulo';
const papel = await p.evaluate((sel) => {
  const c = document.querySelector(sel) || document.querySelector('.tal-lienzo .libro');
  for (const [k, v] of Object.entries({ '--hoja-papel': '#111111', '--hoja-tinta': '#ffffff', '--hoja-rojo': '#ff9c8f' })) c.style.setProperty(k, v);
  return !!c;
}, caja);
m = await enMesa();
verifica(papel && m && m.rojos[0] && m.rojos[0].c === ROJO_OSCURO, 'sobre papel oscuro, el rojo suave', m);
await p.evaluate((sel) => { const c = document.querySelector(sel) || document.querySelector('.tal-lienzo .libro'); for (const k of ['--hoja-papel', '--hoja-tinta', '--hoja-rojo']) c.style.removeProperty(k); }, caja);

console.log('B2. cambia la lengua del libro');
const lengua = async (v) => {
  const hay = await p.evaluate((x) => {
    const s = document.querySelector('select[name=idioma]');
    if (!s) return false;
    s.value = x; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, v);
  await esperar(1200);
  return hay;
};
const hayLengua = await lengua('en');
m = await enMesa();
verifica(hayLengua && m && m.rojos.length === 0, 'en ingles, este texto en español ya no se alinea: la mesa lo quita sin tocar el pasaje', m);
await lengua('es');
m = await enMesa();
verifica(m && m.rojos.length === 1 && m.rojos[0].t === JESUS, 'de vuelta en español, vuelve el rojo', m);

console.log('C. la hoja que se imprime');
await p.locator('[data-tal-imprimir]').click();
const marco = () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
let f = null;
for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = marco(); }
await esperar(4000);
f = marco();
const hoja = f ? await f.evaluate(() => [...document.querySelectorAll('.pasaje__jesus')].map((s) => ({ t: s.textContent, c: getComputedStyle(s).color }))) : null;
verifica(hoja && hoja.some((x) => x.t === JESUS && x.c === ROJO_CLARO), 'en la hoja del PDF, el mismo rojo', hoja);
if (f && SHOTS) {
  let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const q = await ctx.newPage();
  await q.goto(`${BASE}/es/legal/`).catch(() => {});
  await q.setContent(html, { waitUntil: 'load' });
  await q.waitForTimeout(1500);
  writeFileSync(`${SHOTS}/pasaje-jesus.pdf`, await q.pdf({ preferCSSPageSize: true, printBackground: true }));
}

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`);
if (fallos.length) process.exit(1);
