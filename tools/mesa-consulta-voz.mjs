/* PRUEBA EN NAVEGADOR: el comprobador «¿Quién habla?» del Taller (taller/ConsultaVoz.js): abrir, consultar, poner en el libro, y lo que pasa
   sin red, con el panel abierto y en pantallas chicas.
     npm run dev                      (en otra terminal)
     BASE=http://127.0.0.1:4391 PLAYWRIGHT_CORE=… node tools/mesa-consulta-voz.mjs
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
const foto = async (n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/consulta-${n}.png` }); };
const caja = p.locator('[data-tal-voz]'), campo = p.locator('[data-tal-voz-ref]'), abre = p.locator('[data-tal-voz-abre]');
const dicho = () => p.locator('[data-tal-voz-dicho]').innerText();
const versos = () => p.locator('[data-tal-voz-versos]').innerText();
const pasajes = () => p.evaluate(() => { const s = []; window.__taller.mesa.activo.editor.state.doc.descendants((n) => { if (n.type.name === 'pasaje') s.push([n.attrs.referencia, n.attrs.texto]); }); return s; });
const consulta = async (t) => { await campo.fill(t); await p.waitForFunction(() => { const l = document.querySelector('[data-tal-voz-versos]'); return l.hidden || !/Buscando/.test(l.textContent); }, null, { timeout: 20000 }); await esperar(450); };
const mide = (s) => p.evaluate((x) => { const e = document.querySelector(x); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, d: r.right, b: r.bottom }; }, s);
const tocan = (a, b) => !!a && !!b && a.x < b.d - 1 && b.x < a.d - 1 && a.y < b.b - 1 && b.y < a.b - 1;

await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
await p.waitForSelector('.tal-obra', { timeout: 120000 });
await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
await esperar(1000);

console.log('A. abrir y consultar');
await p.locator('.tal-lienzo .ProseMirror > h1, .tal-lienzo .ProseMirror > h2').first().click(); await esperar(300);
const antes = await mide('.tal-lienzo .flujo');
verifica(await abre.isVisible() && await caja.isHidden(), 'el boton esta abajo a la derecha y la tarjeta, cerrada');
await abre.click(); await esperar(400);
verifica(await caja.isVisible() && await abre.getAttribute('aria-expanded') === 'true', 'se abre');
verifica(await campo.evaluate((e) => e === document.activeElement), 'y el cursor queda en el campo');
verifica(/Escribe una referencia/.test(await dicho()), 'vacia: dice que hacer', await dicho());
verifica(await p.locator('[data-tal-voz-pasaje]').isDisabled() && await p.locator('[data-tal-voz-solo]').isDisabled(), 'y no deja poner nada');
const cm = await mide('[data-tal-voz]'), cuerpo = await mide('.tal-cuerpo');
verifica(cuerpo.d - cm.d < 24 && cuerpo.b - cm.b < 24 && cm.y >= cuerpo.y, 'en la esquina de abajo a la derecha, dentro de la mesa', { cm, cuerpo });
await foto('vacia');
await consulta('Éxodo 3:14');
verifica(/Sí\. Aquí habla Dios\./.test(await dicho()) && /no las palabras exactas/.test(await dicho()), 'Éxodo 3:14: Dios, y dice que no sabe las palabras', await dicho());
verifica(/YO SOY EL QUE SOY/.test(await versos()) && /Reina-Valera 1909/.test(await versos()), 'con su texto y su version', await versos());
verifica(await p.locator('[data-tal-voz-dicho] .tal-persona[data-voz="dios"] svg').count() === 1, 'con la zarza');
await foto('dios');
await consulta('Hechos 20:35');
verifica(/Jesús habla en una parte/.test(await dicho()) && /Otro repite/.test(await dicho()), 'Hechos 20:35: Jesús en una parte, repetido por otro', await dicho());
verifica(await p.locator('.tal-voz__jesus').count() === 0 && /No sé qué palabras exactas/.test(await versos()), 'y, si no sabe que palabras, lo dice', await versos());
await consulta('Juan 4:10');
verifica(/^ ?Si conocieses el don de Dios/.test(await p.locator('.tal-voz__jesus').first().textContent({ timeout: 4000 }).catch(() => '')), 'Juan 4:10: sus palabras, y solo esas, en su color', await versos());
await foto('jesus');
await consulta('Romanos 9:15');
verifica(/se repite lo que Dios dijo en Éxodo 33:19/.test(await dicho()), 'Romanos 9:15: de donde viene', await dicho());
await consulta('Isaías 40:6');
verifica(/Dudoso/.test(await dicho()) && !/Sí\./.test(await dicho()) && !/no habla Dios/.test(await dicho()), 'Isaías 40:6: dudoso, ni si ni no', await dicho());
await consulta('Rut 1:1');
verifica(/En mi lista no habla/.test(await dicho()), 'Rut 1:1: ninguno', await dicho());
await consulta('Job 40:4');
verifica(/habla Dios/.test(await dicho()) && /Job 40:9/.test(await dicho()) && /no habla ninguno/.test(await dicho()), 'Job 40:4: avisa que otras Biblias lo numeran distinto', await dicho());
await foto('numeracion');
await consulta('Jonás 1:17');
verifica(/no tiene ese número/.test(await versos()) && await p.locator('[data-tal-voz-pasaje]').isDisabled() && await p.locator('[data-tal-voz-solo]').isEnabled(), 'un numero que la 1909 no tiene: lo dice, y deja poner la referencia', await versos());
await consulta('Juan 3:99');
verifica(/No encuentro/.test(await dicho()) && await campo.getAttribute('aria-invalid') === 'true', 'lo que no existe', await dicho());
await consulta('Juan 4:7-14');
verifica(/Habla Jesús en 4 de 8/.test(await dicho()) || /Habla Jesús en \d de 8/.test(await dicho()), 'varios versiculos: en cuantos', await dicho());
await foto('varios');
verifica(JSON.stringify(await mide('.tal-lienzo .flujo')) === JSON.stringify(antes), 'la hoja no se movio');

console.log('B. cerrar y atajos');
await campo.press('Escape'); await esperar(250);
verifica(await caja.isHidden() && await p.evaluate(() => !!document.activeElement.closest('.ProseMirror')), 'Escape la cierra y el cursor vuelve al texto', await p.evaluate(() => document.activeElement.className));
await p.keyboard.press('Alt+Shift+V'); await esperar(250);
verifica(await caja.isVisible(), 'Alt+Mayús+V la abre');
await p.keyboard.press('F6'); await esperar(150);
verifica(await caja.evaluate((c) => !c.contains(document.activeElement)), 'F6 sale de la tarjeta sin cerrarla');
await p.locator('[data-tal-voz-cierra]').click(); await esperar(250);
verifica(await caja.isHidden(), 'la equis la cierra');

console.log('C. poner en el libro');
const habia = (await pasajes()).length;
await p.locator('.tal-lienzo .ProseMirror > p').first().click(); await esperar(250);
await abre.click(); await consulta('Éxodo 3:14');
await p.locator('[data-tal-voz-pasaje]').click(); await esperar(900);
let hay = await pasajes();
verifica(hay.length === habia + 1 && hay.some(([r, t]) => r === 'Éxodo 3:14' && /YO SOY EL QUE SOY/.test(t)), 'pone el pasaje con su texto y su referencia', hay);
verifica(await p.locator('.tal-panel textarea:visible').last().evaluate((e) => e === document.activeElement), 'y el cursor queda en su texto, para marcar');
verifica(/márcalas/.test(await p.locator('[data-tal-dicho]').innerText()), 'el pie dice como seguir', await p.locator('[data-tal-dicho]').innerText());
const panel = await mide('.tal-panel'), voz = await mide('[data-tal-voz]');
verifica(!tocan(panel, voz), 'con el panel abierto, la tarjeta no lo tapa', { panel, voz });
await foto('con-panel');
await consulta('Juan 14:6-7');
await p.locator('[data-tal-voz-pasaje]').click(); await esperar(900);
hay = await pasajes();
const i14 = hay.findIndex(([r]) => r === 'Juan 14:6-7'), i3 = hay.findIndex(([r]) => r === 'Éxodo 3:14');
verifica(hay.length === habia + 2 && i14 === i3 + 1, 'otro seguido: justo despues del que estaba elegido', hay.map((x) => x[0]));
verifica(hay[i14] && hay[i14][1].split('\n').length === 2, 'un renglon por versiculo', hay[i14]);
const rojo = await p.evaluate(() => [...document.querySelectorAll('.tal-lienzo figure.pasaje')].filter((f) => /Juan 14:6-7/.test(f.textContent)).map((f) => f.querySelectorAll('blockquote span').length));
verifica(rojo[0] > 0, 'lo que dice Jesús sale ya en su color', rojo);
await consulta('Rut 1:1');
await p.locator('[data-tal-voz-solo]').click(); await esperar(900);
hay = await pasajes();
verifica(hay.some(([r, t]) => r === 'Rut 1:1' && t === ''), 'diga lo que diga, se puede poner: solo la referencia', hay);
await consulta('Rut 1:16');
await p.locator('[data-tal-voz-pasaje]').click(); await esperar(900);
hay = await pasajes();
verifica(hay.length === habia + 4 && hay.some(([r, t]) => r === 'Rut 1:16' && t) && hay.some(([r, t]) => r === 'Rut 1:1' && t === ''), 'el que espera el texto de otra referencia no se toca', hay.map((x) => x[0]));
/* Ctrl+Z vive en el texto, no en el campo del panel */
await p.evaluate(() => window.__taller.historia('undo')); await esperar(500);
hay = await pasajes();
verifica(hay.length === habia + 3 && !hay.some(([r]) => r === 'Rut 1:16'), 'un solo deshacer lo quita', hay.map((x) => x[0]));
await p.evaluate(() => { const f = [...document.querySelectorAll('.tal-lienzo figure.pasaje')].find((x) => /Rut 1:1/.test(x.textContent)); f.click(); }); await esperar(600);
await consulta('Rut 1:1');
await p.locator('[data-tal-voz-pasaje]').click(); await esperar(900);
hay = await pasajes();
verifica(hay.length === habia + 3 && hay.some(([r, t]) => r === 'Rut 1:1' && /Moab/.test(t)), 'con esa misma referencia y sin texto, lo llena', hay.map((x) => x[0]));
await consulta('Job 40:15-22');
verifica(/no tiene ese número/.test(await versos()) && await p.locator('[data-tal-voz-largo]').isHidden() && await p.locator('[data-tal-voz-pasaje]').isDisabled(), 'un rango que la 1909 no tiene entero: no muestra otros versiculos', await versos());
await esperar(900);
verifica(/habla Dios|Habla Dios/.test(await p.locator('[data-tal-voz-leido]').textContent()), 'al lector de pantalla se le dice al dejar de escribir', await p.locator('[data-tal-voz-leido]').textContent());

console.log('D. la marca que no coincide');
const area = p.locator('.tal-panel textarea:visible').last();
await p.evaluate(() => { const f = [...document.querySelectorAll('.tal-lienzo figure.pasaje')].find((x) => /Éxodo 3:14/.test(x.textContent)); f.scrollIntoView({ block: 'center' }); f.click(); }); await esperar(600);
const nota = () => p.locator('.tal-voces .tal-ayuda--aviso').last().textContent();
await area.evaluate((t) => { t.focus(); const i = t.value.indexOf('YO SOY'); t.setSelectionRange(i, i + 6); }); await p.locator('.tal-voces [data-voz="dios"]').click(); await esperar(500);
verifica(await nota() === '', 'la zarza en Éxodo 3:14: nada que decir', await nota());
await p.locator('.tal-voces [data-voz="espiritu"]').click(); await esperar(500);
verifica(/La marca dice el Espíritu Santo/.test(await nota()) && /habla Dios/.test(await nota()), 'la paloma: lo dice, y no la quita', await nota());
verifica(await p.locator('.tal-voces [data-voz="espiritu"]').getAttribute('aria-pressed') === 'true', 'la marca sigue puesta');
await foto('no-coincide');

console.log('E. lo elegido ya viene escrito, y sin red');
await p.keyboard.press('Escape'); await esperar(200);
if (await caja.isVisible()) { await p.locator('[data-tal-voz-cierra]').click(); await esperar(200); }
await p.evaluate(() => { const f = [...document.querySelectorAll('.tal-lienzo figure.pasaje')].find((x) => /Juan 14:6-7/.test(x.textContent)); f.click(); }); await esperar(500);
await abre.click(); await esperar(700);
verifica(await campo.inputValue() === 'Juan 14:6-7', 'abre con la referencia del pasaje elegido', await campo.inputValue());
await ctx.setOffline(true);
await campo.fill('Habacuc 2:2'); await esperar(1500);
verifica(/habla Dios/.test(await dicho()) && /No pude traer/.test(await versos()) && await p.locator('[data-tal-voz-solo]').isEnabled(), 'sin red dice quien habla igual, y deja poner la referencia', [await dicho(), await versos()]);
await foto('sin-red');
await ctx.setOffline(false);
await p.getByRole('button', { name: 'Intentar otra vez' }).click(); await esperar(1500);
verifica(/visión/i.test(await versos()), 'y al volver, trae el texto', await versos());

console.log('F. pantallas chicas');
for (const [w, h] of [[1024, 700], [820, 1000], [390, 760]]) {
  await p.setViewportSize({ width: w, height: h }); await esperar(700);
  if (await caja.isHidden()) { await abre.click(); await esperar(400); }
  await consulta('Juan 4:7-14');
  const c = await mide('[data-tal-voz]');
  verifica(c && c.x >= 0 && c.d <= w && c.b <= h && c.y >= 0, `${w} px: cabe entera`, c);
  const pie = await mide('[data-tal-voz-solo]'), doc = await p.evaluate(() => document.documentElement.scrollWidth);
  verifica(pie && pie.b <= c.b && pie.d <= c.d && doc <= w, `${w} px: los botones se ven y nada se sale`, { pie, doc });
  const l = await mide('[data-tal-voz-versos]');
  verifica(l && l.b - l.y > 90 && l.b <= pie.y, `${w} px: se lee el texto, sin quedar bajo los botones`, { l, pie });
  await foto(String(w));
}

console.log('G. en un telefono, solo se consulta');
const tel = await nav.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }), t = await tel.newPage();
t.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
await t.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
await t.waitForSelector('.tal-obra', { timeout: 60000 });
await t.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
await t.waitForSelector('.tal-fondo .flujo', { timeout: 60000 }); await esperar(800);
await t.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
const tb = t.locator('[data-tal-voz-abre]');
await tb.scrollIntoViewIfNeeded(); await tb.tap(); await esperar(400);
await t.locator('[data-tal-voz-ref]').fill('Juan 4:10'); await esperar(1200);
verifica(/Jesús habla en una parte/.test(await t.locator('[data-tal-voz-dicho]').innerText()) && await t.locator('[data-tal-voz-pie]').isHidden(), 'responde, y no ofrece poner nada');
const ct = await t.evaluate(() => { const r = document.querySelector('[data-tal-voz]').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, innerWidth, innerHeight]; });
verifica(ct[0] >= 0 && ct[1] <= ct[4] && ct[2] >= 0 && ct[3] <= ct[5], 'y cabe en la pantalla', ct);
if (SHOTS) await t.screenshot({ path: `${SHOTS}/consulta-telefono.png` });
verifica(!errores.length, 'sin errores de JavaScript', errores);
console.log(`\n${bien} bien, ${fallos.length} mal${fallos.length ? ': ' + fallos.join(' | ') : ''}`);
await nav.close();
process.exit(fallos.length ? 1 : 0);
