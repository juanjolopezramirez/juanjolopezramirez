/* PRUEBA EN NAVEGADOR: lo que dice Jesus en rojo en el «Pasaje bíblico» del Taller (2026-12-11).
     npm run dev                      (en otra terminal)
     BASE=http://127.0.0.1:4391 PLAYWRIGHT_CORE=… node tools/mesa-pasaje-jesus.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas y el PDF). Sale con codigo 1 si algo falla.

   Cubre: en el libro de prueba, un pasaje de Juan 3:9-10 con un versiculo por renglon; en la mesa, Nicodemo en la tinta y Jesus en
   rojo desde «¿Tú eres…»; con papel oscuro, el rojo suave; y la hoja que se imprime (el mismo arbol que el PDF) con el mismo rojo.
   Y lo marcado a mano (nodos/voces.js): el boton «Palabras de Jesús» de la burbuja lo pone y lo quita, Alt+Mayús+J tambien, Ctrl+Z
   lo deshace, lo escrito justo despues no sale en rojo, y la hoja del PDF lo trae en rojo. */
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

/* Primero, antes del pasaje: el parrafo elegido no queda en el borde de una hoja (al cambiar, pasaria a la siguiente) */
console.log('D. marcadas a mano: el boton de la burbuja y Alt+Mayús+J');
const parrafo = p.locator('.tal-lienzo .ProseMirror > p').filter({ hasText: /\S{3,}\s+\S{3,}/ }).first();
await parrafo.click(); await p.keyboard.press('Home');
await p.keyboard.press('Control+Shift+ArrowRight'); await p.keyboard.press('Control+Shift+ArrowRight'); await esperar(600);
const elegido = await p.evaluate(() => getSelection().toString());
const rojosMano = () => p.evaluate(() => [...document.querySelectorAll('.tal-lienzo .ProseMirror span.jesus')].map((s) => ({ t: s.textContent, c: getComputedStyle(s).color })));
const boton = p.locator('.tal-burbuja__voz[data-voz="jesus"]');
verifica(await boton.isVisible(), 'la burbuja trae «Palabras de Jesús»', elegido);
await boton.click(); await esperar(400);
let r = await rojosMano();
verifica(r.length === 1 && r[0].t === elegido && r[0].c === ROJO_CLARO, 'lo elegido queda en rojo, y solo eso', { elegido, r });
verifica(await boton.getAttribute('aria-pressed') === 'true', 'el boton se ve apretado');
await boton.click(); await esperar(400);
verifica((await rojosMano()).length === 0, 'otro clic lo quita', await rojosMano());
await p.keyboard.press('Alt+Shift+J'); await esperar(300);
verifica((await rojosMano()).length === 1, 'Alt+Mayús+J lo pone', await rojosMano());
await p.keyboard.press('Control+z'); await esperar(300);
verifica((await rojosMano()).length === 0, 'Ctrl+Z lo deshace', await rojosMano());
/* Dios y el Espiritu Santo: lo mismo, con su color; uno quita al otro */
const deVoz = () => p.evaluate(() => ['dios', 'jesus', 'espiritu'].map((k) => [...document.querySelectorAll(`.tal-lienzo .ProseMirror span.${k}`)].map((s) => [s.textContent, getComputedStyle(s).color])));
const bVoz = (k) => p.locator(`.tal-burbuja__voz[data-voz="${k}"]`);
verifica(await bVoz('dios').getAttribute('aria-label') === 'Palabras de Dios' && await bVoz('espiritu').getAttribute('aria-label') === 'Palabras del Espíritu Santo', 'la burbuja trae tambien la zarza y la paloma, con su nombre');
await bVoz('dios').click(); await esperar(400);
let tres = await deVoz();
verifica(JSON.stringify(tres) === JSON.stringify([[[elegido, 'rgb(154, 75, 0)']], [], []]), 'la zarza: lo elegido, en su color', tres);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/voces-burbuja.png` });
await bVoz('espiritu').click(); await esperar(400);
tres = await deVoz();
verifica(JSON.stringify(tres) === JSON.stringify([[], [], [[elegido, 'rgb(29, 95, 168)']]]) && await bVoz('dios').getAttribute('aria-pressed') === 'false' && await bVoz('espiritu').getAttribute('aria-pressed') === 'true', 'la paloma toma su lugar: un trozo lo dice uno solo', tres);
await p.keyboard.press('Alt+Shift+E'); await esperar(300);
await p.keyboard.press('Alt+Shift+D'); await esperar(300);
tres = await deVoz();
verifica(tres[0].length === 1 && !tres[2].length, 'con el teclado tambien (Alt+Mayús+E, Alt+Mayús+D)', tres);
await p.keyboard.press('Alt+Shift+D'); await esperar(300);
verifica((await deVoz()).every((x) => !x.length), 'y otro toque lo quita');
await p.keyboard.press('Alt+Shift+J'); await esperar(300);
await p.keyboard.press('ArrowRight'); await p.keyboard.type('Q'); await esperar(300);
r = await rojosMano();
verifica(r.length === 1 && r[0].t === elegido, 'lo que se escribe justo despues ya no sale en rojo', r);
await p.keyboard.press('Backspace'); await esperar(300);
if (SHOTS) await parrafo.screenshot({ path: `${SHOTS}/jesus-a-mano.png` });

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
/* El papel del capitulo DE ESTE pasaje: el editor que lo tiene (.libro) */
const papel = await p.evaluate(() => {
  const f = [...document.querySelectorAll('.tal-lienzo figure.pasaje')].pop(), c = f && f.closest('.libro');
  if (!c) return false;
  for (const [k, v] of Object.entries({ '--hoja-papel': '#111111', '--hoja-tinta': '#ffffff', '--hoja-rojo': '#ff9c8f' })) c.style.setProperty(k, v);
  return true;
});
m = await enMesa();
verifica(papel && m && m.rojos[0] && m.rojos[0].c === ROJO_OSCURO, 'sobre papel oscuro, el rojo suave', m);
await p.evaluate(() => { const f = [...document.querySelectorAll('.tal-lienzo figure.pasaje')].pop(), c = f && f.closest('.libro'); if (c) for (const k of ['--hoja-papel', '--hoja-tinta', '--hoja-rojo']) c.style.removeProperty(k); });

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
const aMano = f ? await f.evaluate(() => [...document.querySelectorAll('.jesus')].map((s) => ({ t: s.textContent, c: getComputedStyle(s).color }))) : null;
verifica(aMano && aMano.some((x) => x.t === elegido && x.c === ROJO_CLARO), 'y lo marcado a mano, tambien en rojo en la hoja del PDF', aMano);
if (f && SHOTS) {
  let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const q = await ctx.newPage();
  await q.goto(`${BASE}/es/legal/`).catch(() => {});
  await q.setContent(html, { waitUntil: 'load' });
  await q.waitForTimeout(1500);
  writeFileSync(`${SHOTS}/pasaje-jesus.pdf`, await q.pdf({ preferCSSPageSize: true, printBackground: true }));
}

console.log('E. el color del libro para las palabras de Jesus');
/* Un azul que se lee sobre el papel blanco: va tal cual (uno que no se lee se oscurece solo; eso lo prueba test-jesus.mjs) */
const AZUL = 'rgb(26, 79, 138)';
const elegirColor = (c) => p.evaluate((x) => {
  const n = [...document.querySelectorAll('.tal-color')].find((e) => e.selector && e.selector.boton.dataset.clave === 'color:Palabras de Jesús');
  if (!n) return false;
  n.selector.elegir(x);
  return true;
}, c);
const coloresMesa = () => p.evaluate(() => ({
  mano: [...document.querySelectorAll('.tal-lienzo .ProseMirror span.jesus')].map((s) => getComputedStyle(s).color),
  pasaje: [...document.querySelectorAll('.tal-lienzo .pasaje__jesus')].map((s) => getComputedStyle(s).color)
}));
const hayFila = await elegirColor('#1a4f8a'); await esperar(800);
let col = await coloresMesa();
verifica(hayFila && col.mano.length && col.mano.every((c) => c === AZUL) && col.pasaje.length && col.pasaje.every((c) => c === AZUL), 'al elegir un color, cambian a la vez lo marcado a mano y los pasajes', col);
const guardado = await p.evaluate(() => document.querySelector('.tal-colores__nota') && document.querySelector('.tal-colores__nota').hidden);
verifica(guardado === true, 'en papel blanco no hace falta aclarar: la nota no sale', guardado);
await p.locator('[data-tal-imprimir]').click();
let g = null;
for (let i = 0; i < 80; i++) { await esperar(250); const fr = p.frames().filter((x) => x.url().includes('/taller-hoja/')).pop(); if (fr && fr !== f) { g = fr; break; } }
await esperar(4000);
g = p.frames().filter((x) => x.url().includes('/taller-hoja/')).pop();
const enHoja = g ? await g.evaluate(() => [...document.querySelectorAll('.jesus, .pasaje__jesus')].map((s) => getComputedStyle(s).color)) : null;
verifica(enHoja && enHoja.length >= 2 && enHoja.every((c) => c === AZUL), 'y la hoja del PDF sale con el color elegido', enHoja);
await elegirColor(''); await esperar(800);
col = await coloresMesa();
verifica(col.mano.every((c) => c === ROJO_CLARO) && col.pasaje.every((c) => c === ROJO_CLARO), '«Automático» vuelve al rojo de siempre', col);

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`);
if (fallos.length) process.exit(1);
