/* PRUEBA EN NAVEGADOR: la pagina en blanco del Taller (etapa 4 del plan 2026-12-05).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-blanco.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas y el PDF de prueba). Sale con codigo 1 si algo falla.

   Cubre: Insertar → Pagina → Pagina en blanco, su etiqueta «En blanco» y su nombre para el lector de pantalla, las dos casillas
   encendidas al nacer, un solo Deshacer / Rehacer, «Agregar pagina en blanco antes / despues» en el menu de una pagina libre, de
   una hoja de texto y de varias elegidas, que los numeros de las de despues corren (la en blanco cuenta), que deja de ser «en blanco»
   en cuanto lleva algo, las dos marcas a varias a la vez, que las miniaturas y «Ver como libro» no llevan la etiqueta, y el PDF:
   una hoja sin una sola letra, sin etiqueta, y la siguiente con el numero que le toca. */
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


async function abrir() {
  await p.goto('about:blank');
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
  await p.waitForSelector('.tal-obra', { timeout: 120000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await esperar(1000);
}
const minis = () => p.evaluate(() => [...document.querySelectorAll('.tal-miniaturas .mini')].map((m) => (m.querySelector('.mini__nombre, .mini__etiqueta, [class*=nombre]') || m).textContent.trim().replace(/\s+/g, ' ').slice(0, 24)));
const hojas = () => p.evaluate(() => [...document.querySelectorAll('.tal-lienzo .pag-libre-ed .hoja')].map((h) => ({
  blanca: h.classList.contains('hoja--en-blanco'), data: h.dataset.enBlanco || '', aria: h.getAttribute('aria-label'),
  marcas: [...h.querySelectorAll('.marcas-libre .marca-libre__texto')].map((x) => x.textContent), antes: getComputedStyle(h, '::before').content,
  objetos: h.querySelectorAll('.obj').length
})));
async function insertar(sel) {
  await p.locator('[data-pestana="insertar"]').click();
  await esperar(200);
  await p.locator('[data-grupo="insertar"] details.tal-b-mas', { hasText: 'Página' }).first().locator('summary').click();
  await esperar(150);
  await p.locator(sel).click();
  await esperar(500);
}


const menuItems = () => p.evaluate(() => [...document.querySelectorAll('.tal-menu:popover-open .tal-menu__op')].map((b) => b.textContent.trim()));
const clicDerecho = async (k, mods = []) => { await p.locator('.tal-miniaturas .mini').nth(k).click({ button: 'right', modifiers: mods }); await esperar(250); };
const elegirItem = async (texto) => { await p.locator('.tal-menu:popover-open .tal-menu__op', { hasText: texto }).first().click(); await esperar(700); };
const total = () => p.locator('.tal-miniaturas .mini').count();
const blancas = async () => (await hojas()).map((h, k) => (h.blanca ? k : -1)).filter((k) => k >= 0);
const marcas = async () => (await hojas()).map((h) => h.marcas.join('|'));
const casillas = () => p.evaluate(() => [...document.querySelectorAll('label')].filter((l) => /Sin encabezado|Sin número/.test(l.textContent) && l.offsetParent).map((l) => [l.textContent.trim(), l.querySelector('input').checked]));
const rehacer = async () => { await p.locator('[data-tal-rehacer]').click(); await esperar(600); };
const deshacer = async () => { await p.locator('[data-tal-deshacer]').click(); await esperar(600); };
const seleccionarHoja = async (k) => { await p.locator('.tal-lienzo .pag-libre-ed .hoja').nth(k).click({ position: { x: 40, y: 40 } }); await esperar(300); };

/* ===== A. Insertar → Página → Página en blanco; Deshacer / Rehacer ===== */
console.log('A. insertar, deshacer, rehacer');
await abrir();
verifica((await hojas()).length === 0, 'arranque: ninguna pagina libre');
await insertar('[data-insertar="blanca"]');
let h = await hojas();
verifica(h.length === 1 && h[0].blanca && h[0].data === 'En blanco' && h[0].antes.includes('En blanco'), 'la en blanco sale con su etiqueta «En blanco»', h);
verifica(h[0].aria === 'Página libre, En blanco', 'el nombre de la hoja para el lector de pantalla', h[0].aria);
verifica(h[0].marcas.length === 0, 'sin encabezado ni numero dibujados', h[0].marcas);
verifica(JSON.stringify(await casillas()) === JSON.stringify([['Sin encabezado', true], ['Sin número', true]]), 'nace con las dos casillas encendidas', await casillas());
verifica((await p.locator('h2', { hasText: 'Página en blanco' }).count()) >= 1, 'el panel dice «Página en blanco»');
const sombra = await p.evaluate(() => { const b = document.querySelector('.tal-lienzo .pag-libre-ed .hoja').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
console.log('   hoja px', sombra);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/b1.png` });
await deshacer();
verifica((await hojas()).length === 0, 'un solo «Deshacer» la quita');
await rehacer();
verifica((await blancas()).length === 1, 'un solo «Rehacer» la devuelve', await hojas());

/* ===== B. Numeracion: una en blanco antes de una libre corre su numero ===== */
console.log('B. numeracion');
await abrir();
await insertar('[data-insertar="libre"]');
const numeros = async () => (await marcas()).filter(Boolean).map(Number);
const m0 = await numeros();
verifica(m0.length === 1 && m0[0] >= 2, 'la libre lleva su numero', m0);
const cuantas0 = (await hojas()).length;
const kLibre = (await p.locator('.tal-miniaturas .mini').count()) >= 3 ? 1 : 0;
/* la mini de la libre: la que tiene su numero en la hoja */
const miniDeLibre = await p.evaluate(() => [...document.querySelectorAll('.tal-miniaturas .mini')].findIndex((m) => !m.querySelector('.clon__dentro .flujo, .clon__dentro [class*=flujo]')));
await clicDerecho(miniDeLibre);
const items = await menuItems();
verifica(items.includes('Agregar página en blanco antes') && items.includes('Agregar página en blanco después'), 'el menu de una pagina libre trae las dos', items);
await elegirItem('Agregar página en blanco antes');
const m1 = await numeros();
verifica((await hojas()).length === cuantas0 + 1, 'una hoja mas', (await hojas()).length);
verifica(m1.length === 1 && m1[0] === m0[0] + 1, 'la libre corrio un numero: la en blanco nueva conto', { m0, m1 });
await deshacer();
verifica(JSON.stringify(await numeros()) === JSON.stringify(m0) && (await hojas()).length === cuantas0, 'un «Deshacer» y todo vuelve', { m: await numeros() });
await rehacer();
await clicDerecho(miniDeLibre + 1);
await elegirItem('Agregar página en blanco después');
const m2 = await numeros();
verifica(m2.length === 1 && m2[0] === m1[0], 'despues de la libre: su numero no cambia', { m1, m2 });
verifica((await hojas()).length === cuantas0 + 2, 'otra mas', (await hojas()).length);
console.log('   numeros', m0, m1, m2, 'minis', await minis());

/* ===== C. Menu de una hoja de texto ===== */
console.log('C. hoja de texto');
await abrir();
const t0 = await total();
await clicDerecho(0);
const it = await menuItems();
verifica(it.includes('Agregar página en blanco antes') && it.includes('Agregar página en blanco después') && it.includes('Insertar página libre aquí'), 'la hoja de texto tambien trae las dos', it);
await elegirItem('Agregar página en blanco antes');
verifica((await total()) === t0 + 1 && (await blancas()).length === 1, 'antes de la hoja de texto: una mas, y es la primera', { t0, ahora: await total(), minis: await minis() });
const libresPrimero = await p.evaluate(() => { const m = [...document.querySelectorAll('.tal-miniaturas .mini')]; return [!m[0].querySelector('.clon__dentro .flujo'), !!m[1].querySelector('.clon__dentro .flujo')]; });
verifica(libresPrimero[0] && libresPrimero[1], 'la en blanco queda antes del texto', libresPrimero);
await clicDerecho(1);
await elegirItem('Agregar página en blanco después');
verifica((await blancas()).length === 2, 'despues de la en blanco: ya son dos');
console.log('   minis', await minis());

/* ===== D. Varias elegidas ===== */
console.log('D. varias elegidas');
await abrir();
await insertar('[data-insertar="libre"]');
await insertar('[data-insertar="libre"]');
/* El libro de prueba nace con el capitulo sin nombre guardado: al guardarse solo (2 s despues de lo ultimo escrito) toma el titulo del texto y, en la
   siguiente medida, aparece la pagina de Contenido DELANTE de todo y corre dos numeros. Se espera a que guarde y se mide ya, para que el Contenido
   este antes de contar (y no aparezca a mitad de la prueba segun lo rapido que vaya la maquina). */
await esperar(2800);
await p.evaluate(() => window.__taller.mesa.medir());
await esperar(600);
const nl = (await hojas()).length;
const ms = await marcas();
console.log('   marcas', ms, 'minis', await minis());
const idx = await p.evaluate(() => [...document.querySelectorAll('.tal-miniaturas .mini')].map((m, k) => (m.querySelector('.clon__dentro .flujo') || /Contenido/.test(m.textContent) ? -1 : k)).filter((k) => k >= 0));
verifica(idx.length === 2, 'dos paginas libres para elegir', idx);
await p.locator('.tal-miniaturas .mini').nth(idx[0]).click();
await p.locator('.tal-miniaturas .mini').nth(idx[1]).click({ modifiers: ['Control'] });
await esperar(300);
const n0 = await numeros();
await clicDerecho(idx[1], ['Control']);
const itv = await menuItems();
verifica(itv.some((x) => /Duplicar 2/.test(x)) && itv.includes('Agregar página en blanco antes') && itv.includes('Agregar página en blanco después'), 'con dos elegidas el menu del bloque las trae', itv);
await elegirItem('Agregar página en blanco antes');
const n1 = await numeros();
verifica((await hojas()).length === nl + 1 && n1.length === 2 && n1.every((x, k) => x === n0[k] + 1), 'antes del bloque: las dos libres corren un numero', { n0, n1 });
await p.locator('.tal-miniaturas .mini').nth(idx[0] + 1).click();
await p.locator('.tal-miniaturas .mini').nth(idx[1] + 1).click({ modifiers: ['Control'] });
await esperar(300);
await clicDerecho(idx[1] + 1, ['Control']);
await elegirItem('Agregar página en blanco después');
const sec = await marcas();
verifica((await hojas()).length === nl + 2 && sec.length === 4 && sec[0] === '' && sec[3] === '' && Number(sec[2]) - Number(sec[1]) === 1 && sec[1] !== '' , 'despues del bloque: la nueva queda detras de la ultima elegida, y las dos libres no se separan', sec);
console.log('   minis', await minis());

/* ===== E. En cuanto lleva algo, deja de ser «en blanco» ===== */
console.log('E. con contenido');
await abrir();
await insertar('[data-insertar="blanca"]');
await seleccionarHoja(0);
await p.locator('[data-pestana="insertar"]').click();
await p.locator('[data-insertar="cuadro"]').click(); await esperar(700);
let h5 = await hojas();
verifica(!h5[0].blanca && h5[0].antes === 'none' && h5[0].aria === 'Página libre', 'con un cuadro de texto ya no es «en blanco»', h5[0]);
await p.locator('.tal-lienzo .pag-libre-ed .hoja').nth(0).click({ position: { x: 6, y: 6 } }); await esperar(300);
verifica((await p.locator('h2', { hasText: 'Página libre' }).count()) >= 1 && (await p.locator('h2', { hasText: 'Página en blanco' }).count()) === 0, 'el panel vuelve a decir «Página libre»', await p.locator('h2').allInnerTexts());
await deshacer();
h5 = await hojas();
verifica(h5[0].blanca && h5[0].antes.includes('En blanco'), 'Deshacer quita el cuadro y la etiqueta vuelve', h5[0]);

/* ===== F. Las dos marcas a varias a la vez ===== */
console.log('F. marcas a varias');
await abrir();
await insertar('[data-insertar="blanca"]');
await insertar('[data-insertar="blanca"]');
const bl = await p.evaluate(() => [...document.querySelectorAll('.tal-miniaturas .mini')].map((m, k) => (m.querySelector('.clon__dentro .flujo') || /Contenido/.test(m.textContent) ? -1 : k)).filter((k) => k >= 0));
verifica(bl.length === 2, 'dos en blanco', bl);
await p.locator('.tal-miniaturas .mini').nth(bl[0]).click();
await p.locator('.tal-miniaturas .mini').nth(bl[1]).click({ modifiers: ['Control'] });
await esperar(400);
verifica(JSON.stringify(await casillas()) === JSON.stringify([['Sin encabezado', true], ['Sin número', true]]), 'el panel de varias dice que las dos llevan las dos casillas', await casillas());
await p.locator('label', { hasText: 'Sin número' }).locator('input').click(); await esperar(600);
const marcasF = await marcas();
verifica(marcasF.filter(Boolean).length === 2 && (await blancas()).length === 2, 'sin numero apagado: las dos llevan su numero y siguen en blanco', { marcasF, blancas: await blancas() });
await deshacer();
verifica((await marcas()).filter(Boolean).length === 0, 'un solo «Deshacer» las apaga a las dos');
await rehacer();

/* ===== G. Las copias (miniaturas y «Ver como libro») no llevan la etiqueta ===== */
console.log('G. copias');
await abrir();
await insertar('[data-insertar="blanca"]');
const cop = await p.evaluate(() => [...document.querySelectorAll('.tal-miniaturas .clon__dentro')].map((c) => ({ blanca: c.classList.contains('hoja--en-blanco'), antes: getComputedStyle(c, '::before').content })));
verifica(cop.some((c) => c.blanca) && cop.every((c) => c.antes === 'none' || c.antes === 'normal'), 'las miniaturas: la clase viaja pero la etiqueta no se pinta', cop);
await p.locator('button', { hasText: 'Ver como libro' }).first().click();
await p.waitForSelector('.tal-vista-libro .clon__dentro', { timeout: 20000 }).catch(() => {});
await esperar(1500);
const cop2 = await p.evaluate(() => [...document.querySelectorAll('.tal-vista-libro .clon__dentro')].map((c) => ({ blanca: c.classList.contains('hoja--en-blanco'), antes: getComputedStyle(c, '::before').content })));
verifica(cop2.length > 0 && cop2.every((c) => c.antes === 'none' || c.antes === 'normal'), '«Ver como libro»: sin etiqueta', cop2);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/b7-vercomolibro.png` });


/* ===== H. El PDF ===== */
console.log('H. el PDF');
await abrir();
/* [texto, en blanco, texto] */
await p.locator('[data-pestana="insertar"]').click();
await p.locator('[data-grupo="insertar"] details.tal-b-mas', { hasText: 'Página' }).first().locator('summary').click();
await p.locator('[data-insertar="blanca"]').click(); await esperar(700);
/* una pagina libre mas tras la en blanco (con su numero) */
await p.locator('[data-grupo="insertar"] details.tal-b-mas', { hasText: 'Página' }).first().locator('summary').click();
await p.locator('[data-insertar="libre"]').click(); await esperar(700);
const mesa = await p.evaluate(() => [...document.querySelectorAll('.tal-lienzo .pag-libre-ed .hoja')].map((h) => ({ blanca: h.classList.contains('hoja--en-blanco'), marcas: [...h.querySelectorAll('.marca-libre__texto')].map((x) => x.textContent) })));
console.log('mesa', JSON.stringify(mesa));
await p.locator('[data-tal-imprimir]').click();
const marco = async () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
let f = null;
for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = await marco(); }
await esperar(4000);
f = await marco();
const info = await f.evaluate(() => {
  const libres = [...document.querySelectorAll('.pag-libre')];
  return { n: libres.length, libres: libres.map((l) => ({ texto: l.textContent.trim(), hijos: l.children.length, caja: l.firstElementChild ? l.firstElementChild.children.length : -1, marcas: [...l.querySelectorAll('.marca-libre__texto')].map((x) => x.textContent), clases: l.className })),
    etiqueta: /En blanco|en-blanco/i.test(document.documentElement.outerHTML), caps: document.querySelectorAll('.capitulo').length };
});
console.log('PDF html', JSON.stringify(info));
verifica(info.n === 2, 'el PDF trae las dos paginas libres', info);
verifica(info.libres[0].texto === '' && info.libres[0].caja === 0 && info.libres[0].marcas.length === 0, 'la en blanco: caja vacia, sin una letra, sin marcas', info.libres[0]);
verifica(!info.etiqueta, 'ni «En blanco» ni la clase de la mesa en el HTML del PDF');
let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
html = html.replace(/<script[\s\S]*?<\/script>/g, '');
const q = await ctx.newPage();
await q.goto(`${BASE}/es/legal/`).catch(() => {});
await q.setContent(html, { waitUntil: 'load' });
await q.waitForTimeout(1500);
const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true });
if (SHOTS) writeFileSync(`${SHOTS}/blanco.pdf`, pdf);
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true, verbosity: 0 }).promise;
const paginas = [];
for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); paginas.push(tc.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim()); }
console.log('paginas del PDF', doc.numPages); paginas.forEach((x, i) => console.log(`  ${i + 1}: «${x.slice(0, 80)}»`));
/* la en blanco es la hoja con indice (mesa) donde la libre vacia: buscamos hojas sin ninguna letra */
const vacias = paginas.map((x, i) => (x === '' ? i + 1 : 0)).filter(Boolean);
verifica(vacias.length >= 1, 'el PDF tiene al menos una pagina sin una sola letra (la en blanco)', paginas);
verifica(!paginas.some((x) => /En blanco/i.test(x)), 'ninguna pagina del PDF dice «En blanco»', paginas);
console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`
${bien} bien, ${fallos.length} mal`); fallos.forEach((f) => console.log('  MAL:', f));
process.exit(fallos.length ? 1 : 0);
