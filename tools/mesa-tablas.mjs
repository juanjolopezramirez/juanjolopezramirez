/* PRUEBA EN NAVEGADOR: las tablas del Taller (etapas 8 y 9 del plan 2026-12-05).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-tablas.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas y el PDF de prueba), SOLO (letras de las partes a correr,
   p. ej. "AB"), DSF (escala del aparato para la parte H; por defecto 1 y 1.25). Sale con codigo 1 si algo falla.

   A. «Tabla ▾» en Insertar: la rejilla de 8 × 8 y sus numeros, los topes (1 a 40), nunca dentro de otra tabla, un solo Ctrl+Z.
   B. El panel: filas y columnas, unir y dividir, fila de encabezado, borrar en dos pasos, el tope de 40 filas.
   C. Medidas: el ancho de una columna y el alto de una fila escritos en mm y arrastrando el borde (un solo Ctrl+Z).
   D. Lineas: contorno, horizontales y verticales de adentro, un lado, de toda la tabla y de las celdas elegidas; grosor y estilo.
   E. Imagenes en una celda: un PNG, un SVG hostil (se vuelve PNG: no corre nada ni pide nada de afuera) y que quepa en la celda.
   F. Un boton dentro de una celda, y lo hostil pegado.
   G. El teclado: Tab y Shift+Tab entre celdas, y Tab en la ultima agrega una fila.
   H. La mesa y el PDF: cada fila en la misma hoja, el encabezado repetido, ninguna fila partida, con unir celdas, imagen y nota, a dos escalas. */
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '', SOLO = (process.env.SOLO || 'ABCDEFGHIJ').toUpperCase();
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;
const ESCALAS = process.env.DSF ? [Number(process.env.DSF)] : [1, 1.25];
const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
let ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
let p = await ctx.newPage();
const errores = [], pedidos = [];
const mirar = (pagina) => {
  pagina.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
  pagina.on('request', (r) => pedidos.push(r.url()));
};
mirar(p);
const fallos = []; let bien = 0;
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(d === undefined ? m : `${m} :: ${JSON.stringify(d)}`); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const esperar = (ms) => p.waitForTimeout(ms);
const cerca = (a, b, t = 1.5) => Math.abs(a - b) <= t;

const par = (t) => ({ type: 'paragraph', content: t === undefined ? undefined : [{ type: 'text', text: t }] });
const cel = (t, a = {}, tipo = 'tableCell') => ({ type: tipo, attrs: a, content: [par(t)] });
const fila = (cs, a) => ({ type: 'tableRow', ...(a ? { attrs: a } : {}), content: cs });
const cuadro = (f, c, extra = {}) => ({ type: 'table', attrs: extra, content: Array.from({ length: f }, (_, r) => fila(Array.from({ length: c }, (_, k) => cel(`${r}${k}`, { colwidth: [30] }, r === 0 ? 'tableHeader' : 'tableCell')))) });

async function abrir(escala = 1) {
  if (escala !== 1 || !p.url().includes('demo')) {
    await ctx.close();
    ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: escala });
    p = await ctx.newPage();
    mirar(p);
  }
  await p.goto('about:blank');
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('.tal-obra', { timeout: 180000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await esperar(1000);
}
const poner = async (doc) => { await p.evaluate((d) => { document.querySelector('.tal-fondo .flujo').editor.commands.setContent(d, { emitUpdate: true }); }, doc); await esperar(900); };
const json = () => p.evaluate(() => document.querySelector('.tal-fondo .flujo').editor.getJSON());
const tabla0 = async () => (await json()).content.find((n) => n.type === 'table');
const filasDe = (t) => t.content.length;
const colsDe = (t) => t.content[0].content.reduce((s, c) => s + ((c.attrs && c.attrs.colspan) || 1), 0);
const deshacer = async () => { await p.locator('[data-tal-deshacer]').click(); await esperar(600); };
const rehacer = async () => { await p.locator('[data-tal-rehacer]').click(); await esperar(600); };
const error = () => p.evaluate(() => (document.querySelector('[data-tal-error]') || {}).textContent || '');
/* Los botones de «Filas y columnas» dicen «Fila» o «Columna» a la vista y su nombre entero a quien no los ve: se buscan por su clave */
const CLAVES = { 'Fila abajo': 'filaAbajo', 'Fila arriba': 'filaArriba', 'Columna a la derecha': 'colDer', 'Columna a la izquierda': 'colIzq', 'Quitar fila': 'quitarFila', 'Quitar columna': 'quitarColumna', 'Unir celdas': 'unir', 'Dividir celda': 'dividir' };
const panel = (texto) => (CLAVES[texto] ? p.locator('[data-tal-panel] [data-clave="tabla:' + CLAVES[texto] + '"]').first() : p.locator('[data-tal-panel] button', { hasText: texto }).first());
const NOMBRES_LINEA = { Contorno: 'Contorno', Horizontales: 'Líneas de adentro, horizontales', Verticales: 'Líneas de adentro, verticales', Abajo: 'Línea de abajo' };
const linea = async (nombre) => { await p.locator('[data-tal-panel] button[aria-label="' + (NOMBRES_LINEA[nombre] || nombre) + '"]').click(); await esperar(300); };
const panelTitulo = () => p.evaluate(() => { const h = document.querySelector('[data-tal-panel]:not([hidden]) h2'); return h ? h.textContent : ''; });
const pliegue = async (titulo) => {
  const s = p.locator('[data-tal-panel] details.tal-pliegue > summary', { hasText: titulo }).first();
  if (!(await s.evaluate((n) => n.parentElement.open))) await s.click();
  await esperar(150);
};
const campo = (etiqueta) => p.locator(`[data-tal-panel] input[aria-label="${etiqueta}"]`).first();
async function escribir(etiqueta, valor) { const c = campo(etiqueta); await c.fill(String(valor)); await c.evaluate((n) => n.blur()); await esperar(500); }
const enCelda = async (f, c) => {
  const cuerpo = p.locator('.tal-fondo .flujo table tr').nth(f).locator('th, td').nth(c);
  const r = await cuerpo.boundingBox();
  await p.mouse.click(r.x + 12, r.y + 10);
  await esperar(300);
};
async function elegirCeldas(f0, c0, f1, c1) {
  const a = await p.locator('.tal-fondo .flujo table tr').nth(f0).locator('th, td').nth(c0).boundingBox(), b = await p.locator('.tal-fondo .flujo table tr').nth(f1).locator('th, td').nth(c1).boundingBox();
  await p.mouse.move(a.x + 12, a.y + 10); await p.mouse.down(); await p.mouse.move(b.x + 12, b.y + 10, { steps: 8 }); await p.mouse.up();
  await esperar(400);
}
async function menuTabla() {
  await p.locator('[data-pestana="insertar"]').click();
  await esperar(150);
  await p.locator('summary[data-b-tabla]').click();
  await esperar(250);
}
/* Un PNG de verdad (zlib y CRC), de un solo color */
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
const trozo = (tipo, datos) => { const l = Buffer.alloc(4); l.writeUInt32BE(datos.length); const td = Buffer.concat([Buffer.from(tipo), datos]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function crearPng(w, h, [r, g, b]) {
  const cab = Buffer.alloc(13); cab.writeUInt32BE(w, 0); cab.writeUInt32BE(h, 4); cab[8] = 8; cab[9] = 2;
  const fila = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', cab), trozo('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => fila)))), trozo('IEND', Buffer.alloc(0))]);
}
const PNG = crearPng(64, 64, [201, 162, 39]);
const PNG_ANCHO = crearPng(400, 40, [17, 34, 51]);

/* ===== A. «Tabla ▾» en Insertar ===== */
if (SOLO.includes('A')) {
  console.log('A. el menu de Insertar');
  await abrir();
  await poner({ type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Titulo' }] }, par('Texto de antes'), par()] });
  await p.locator('.tal-fondo .flujo p').last().click();
  await menuTabla();
  verifica((await p.locator('.tal-rejilla__celda').count()) === 64, 'la rejilla es de 8 × 8');
  await p.locator('.tal-rejilla__celda[data-c="4"][data-f="3"]').hover();
  const en = await p.evaluate(() => ({ rotulo: document.querySelector('.tal-tabla-menu__rotulo').textContent, encendidas: document.querySelectorAll('.tal-rejilla__celda--en').length, campos: document.querySelector('.tal-tabla-menu input[name="columnas"]').value + 'x' + document.querySelector('.tal-tabla-menu input[name="filas"]').value }));
  verifica(en.rotulo === '4 columnas × 3 filas' && en.encendidas === 12 && en.campos === '4x3', 'al pasar el puntero el titulo dice «4 columnas × 3 filas», enciende 12 celdas y pone 4 y 3 en los campos', en);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/t-a1-menu.png` });
  await p.locator('.tal-rejilla__celda[data-c="3"][data-f="2"]').click();
  await esperar(800);
  let j = await json(), t = j.content.find((n) => n.type === 'table');
  verifica(!!t && filasDe(t) === 2 && colsDe(t) === 3, 'un clic en (3,2): una tabla de 2 filas y 3 columnas', t && [filasDe(t), colsDe(t)]);
  verifica(t && t.content[0].content.every((c) => c.type === 'tableHeader') && t.content[1].content.every((c) => c.type === 'tableCell'), 'con fila de encabezado');
  verifica(t && t.content.every((f) => f.content.every((c) => Array.isArray(c.attrs.colwidth) && c.attrs.colwidth[0] > 4)), 'cada celda dice el ancho de su columna', t && t.content[0].content[0].attrs);
  verifica(j.content.map((n) => n.type).join() === 'heading,paragraph,table,paragraph', 'la tabla ocupo el renglon vacio y dejo un renglon debajo', j.content.map((n) => n.type));
  verifica(await p.evaluate(() => document.querySelector('.tal-fondo .flujo').editor.isActive('tableHeader')), 'el cursor queda en la primera celda');
  verifica((await panelTitulo()) === 'Tabla', 'el panel de la derecha habla de la tabla', await panelTitulo());
  verifica(await p.evaluate(() => !document.querySelector('details.tal-b-mas[open] .tal-tabla-menu')), 'el menu se cerro');
  verifica(/2 filas y 3 columnas/.test(await p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent)), 'el pie lo dice');
  await deshacer();
  j = await json();
  verifica(!j.content.some((n) => n.type === 'table'), 'un solo «Deshacer» la quita');
  await rehacer();
  verifica(!!(await tabla0()), 'y «Rehacer» la trae');
  /* dos numeros */
  await p.locator('.tal-fondo .flujo p').last().click();
  await menuTabla();
  await p.locator('.tal-tabla-menu input[name="columnas"]').fill('5');
  await p.locator('.tal-tabla-menu input[name="filas"]').fill('4');
  await p.locator('.tal-tabla-menu input[name="encabezado"]').uncheck();
  await p.locator('.tal-tabla-menu button[type="submit"]').click();
  await esperar(700);
  j = await json();
  const tablas = j.content.filter((n) => n.type === 'table');
  verifica(tablas.length === 2, 'con el cursor fuera de la primera, entra otra (por los numeros)', tablas.length);
  const nueva = tablas[1];
  verifica(nueva && filasDe(nueva) === 4 && colsDe(nueva) === 5 && nueva.content[0].content.every((c) => c.type === 'tableCell'), '5 columnas por 4 filas, sin encabezado', nueva && [filasDe(nueva), colsDe(nueva)]);
  /* dentro de una tabla: se avisa */
  await menuTabla();
  await p.locator('.tal-rejilla__celda[data-c="2"][data-f="2"]').click();
  await esperar(500);
  verifica(/dentro de una tabla/i.test(await error()), 'con el cursor en una celda no entra otra: se avisa', await error());
  verifica((await json()).content.filter((n) => n.type === 'table').length === 2, 'y no cambio nada');
  /* los topes */
  await p.keyboard.press('Control+End');
  await p.locator('.tal-fondo .flujo > p').last().click();
  await menuTabla();
  await p.locator('.tal-tabla-menu input[name="filas"]').fill('41');
  await p.locator('.tal-tabla-menu button[type="submit"]').click();
  await esperar(400);
  verifica(/1 a 40/.test(await error()), '41 filas: se avisa «de 1 a 40»', await error());
  await p.locator('.tal-tabla-menu input[name="filas"]').fill('0');
  await p.locator('.tal-tabla-menu button[type="submit"]').click();
  await esperar(300);
  verifica(/1 a 40/.test(await error()), '0 filas tampoco');
  await p.locator('.tal-tabla-menu input[name="filas"]').fill('40');
  await p.locator('.tal-tabla-menu input[name="columnas"]').fill('40');
  await p.locator('.tal-tabla-menu button[type="submit"]').click();
  await esperar(900);
  const grande = (await json()).content.filter((n) => n.type === 'table')[2];
  verifica(!!grande && filasDe(grande) === 40 && colsDe(grande) === 40, '40 × 40 si cabe', grande && [filasDe(grande), colsDe(grande)]);
  verifica(grande && grande.content[0].content[0].attrs.colwidth[0] >= 4, 'y cada columna mide lo minimo (4 mm)', grande && grande.content[0].content[0].attrs.colwidth);
  /* escribir en la tabla mas grande no se traba: 1.600 celdas */
  await p.locator('.tal-fondo .flujo table').last().locator('tr').nth(20).locator('td').nth(20).click();
  const tiempos = await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor, m = []; for (let i = 0; i < 6; i++) { const a = performance.now(); e.commands.insertContent('x'); m.push(performance.now() - a); } return m; });
  const medio = tiempos.reduce((s, x) => s + x, 0) / tiempos.length;
  verifica(medio < 150, `escribir una letra en una tabla de 40 × 40 tarda ${medio.toFixed(0)} ms (menos de 150)`, tiempos);
  /* columnas: no */
  await poner({ type: 'doc', content: [{ type: 'columnas', attrs: { anchos: [1, 1] }, content: [{ type: 'columna', content: [par('a')] }, { type: 'columna', content: [par('b')] }] }, par()] });
  await p.locator('.tal-fondo .flujo .tal-columna p').first().click();
  await menuTabla();
  await p.locator('.tal-rejilla__celda[data-c="2"][data-f="2"]').click();
  await esperar(500);
  verifica(/columnas/i.test(await error()) && !(await json()).content.some((n) => n.type === 'table'), 'dentro de columnas no entra: se avisa', await error());
}

/* ===== B. El panel: filas, columnas, unir, dividir, encabezado, borrar ===== */
if (SOLO.includes('B')) {
  console.log('B. el panel');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 1);
  verifica((await panelTitulo()) === 'Tabla', 'el cursor en una celda abre el panel');
  await panel('Fila abajo').click(); await esperar(500);
  let t = await tabla0();
  verifica(filasDe(t) === 4 && colsDe(t) === 3, 'Fila abajo', [filasDe(t), colsDe(t)]);
  await panel('Columna a la derecha').click(); await esperar(500);
  t = await tabla0();
  verifica(filasDe(t) === 4 && colsDe(t) === 4, 'Columna a la derecha', [filasDe(t), colsDe(t)]);
  verifica(t.content.every((f) => f.content.every((c) => Array.isArray(c.attrs.colwidth) && c.attrs.colwidth[0] >= 4)), 'la columna nueva ya trae su ancho (el de siempre) en cada celda', t.content[1].content.map((c) => c.attrs.colwidth));
  await deshacer(); t = await tabla0();
  verifica(filasDe(t) === 4 && colsDe(t) === 3, 'un solo «Deshacer» quita la columna (la fila de antes se queda)', [filasDe(t), colsDe(t)]);
  await panel('Fila arriba').click(); await esperar(400);
  await panel('Columna a la izquierda').click(); await esperar(400);
  t = await tabla0();
  verifica(filasDe(t) === 5 && colsDe(t) === 4, 'Fila arriba y Columna a la izquierda', [filasDe(t), colsDe(t)]);
  await panel('Quitar fila').click(); await esperar(400);
  await panel('Quitar columna').click(); await esperar(400);
  t = await tabla0();
  verifica(filasDe(t) === 4 && colsDe(t) === 3, 'Quitar fila y Quitar columna', [filasDe(t), colsDe(t)]);
  /* unir y dividir */
  verifica(await panel('Unir celdas').isDisabled(), '«Unir celdas» no sirve con una sola celda');
  await elegirCeldas(1, 0, 2, 1);
  verifica(!(await panel('Unir celdas').isDisabled()), 'con celdas elegidas «Unir celdas» sirve');
  await pliegue('Celda');
  verifica(/4 celdas elegidas/.test(await p.evaluate(() => document.querySelector('[data-tal-panel]').innerText)), 'el panel dice cuantas celdas hay elegidas');
  await panel('Unir celdas').click(); await esperar(500);
  t = await tabla0();
  const unida = t.content[1].content[0];
  verifica(unida.attrs.colspan === 2 && unida.attrs.rowspan === 2, 'unir: colspan 2 y rowspan 2', unida.attrs);
  verifica(await p.evaluate(() => !!document.querySelector('.tal-fondo .flujo td[colspan="2"][rowspan="2"]')), 'y la mesa la dibuja');
  await deshacer();
  verifica((await tabla0()).content[1].content[0].attrs.colspan === undefined || (await tabla0()).content[1].content[0].attrs.colspan === 1, 'un solo «Deshacer» la divide de vuelta');
  await rehacer();
  await enCelda(1, 0);
  verifica(!(await panel('Dividir celda').isDisabled()), '«Dividir celda» sirve en una celda unida');
  await panel('Dividir celda').click(); await esperar(500);
  t = await tabla0();
  verifica(t.content[1].content.length === 3 && t.content[1].content[0].attrs.colspan !== 2, 'dividir: vuelve a haber una celda por casilla', t.content[1].content.length);
  /* encabezado */
  await enCelda(1, 1);
  verifica(t.content[0].content.every((c) => c.type === 'tableHeader'), 'la fila de arriba es de encabezado');
  await p.locator('[data-tal-panel] label', { hasText: 'Fila de encabezado' }).locator('input').click(); await esperar(500);
  t = await tabla0();
  verifica(t.content[0].content.every((c) => c.type === 'tableCell'), 'apagar la fila de encabezado');
  await p.locator('[data-tal-panel] label', { hasText: 'Fila de encabezado' }).locator('input').click(); await esperar(500);
  t = await tabla0();
  verifica(t.content[0].content.every((c) => c.type === 'tableHeader'), 'y prenderla otra vez');
  /* el tope de 40 filas */
  await poner({ type: 'doc', content: [cuadro(40, 2), par('x')] });
  await enCelda(5, 0);
  await panel('Fila abajo').click(); await esperar(600);
  t = await tabla0();
  verifica(filasDe(t) === 40, 'con 40 filas, «Fila abajo» no agrega y avisa', filasDe(t));
  verifica(/40 filas/.test(await p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent + document.querySelector('[data-tal-anuncio]').textContent)), 'el aviso dice el tope', await p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent));
  /* borrar: dos pasos */
  await poner({ type: 'doc', content: [par('Antes'), cuadro(2, 2), par('Despues')] });
  await enCelda(1, 1);
  const borrar = p.locator('[data-tal-panel] .tal-accion--aviso').first();
  await borrar.click(); await esperar(300);
  verifica(!!(await tabla0()), 'un toque a «Borrar la tabla» no la borra');
  await borrar.click(); await esperar(600);
  const j = await json();
  verifica(!j.content.some((n) => n.type === 'table') && j.content.length >= 2, 'el segundo la borra y deja el texto', j.content.map((n) => n.type));
  await deshacer();
  verifica(!!(await tabla0()), 'y «Deshacer» la trae');
}

/* ===== C. Medidas ===== */
if (SOLO.includes('C')) {
  console.log('C. medidas');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 1);
  await pliegue('Medidas');
  await escribir('Ancho de la columna (mm)', 50);
  let t = await tabla0();
  verifica(t.content.every((f) => f.content[1].attrs.colwidth[0] === 50), 'escribir 50 mm: la columna del cursor mide 50 en todas sus celdas', t.content.map((f) => f.content[1].attrs.colwidth));
  const medido = await p.evaluate(() => { const td = document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[1]; return td.getBoundingClientRect().width * 25.4 / 96; });
  verifica(cerca(medido, 50, 1.2), 'y en la mesa se ve de 50 mm', medido);
  await escribir('Ancho de la columna (mm)', 1);
  t = await tabla0();
  verifica(t.content[1].content[1].attrs.colwidth[0] === 4, 'un ancho muy chico se queda en el minimo (4 mm)', t.content[1].content[1].attrs.colwidth);
  await escribir('Ancho de la columna (mm)', 9999);
  t = await tabla0();
  verifica(t.content[1].content[1].attrs.colwidth[0] === 400, 'uno muy grande en el maximo (400 mm)', t.content[1].content[1].attrs.colwidth);
  const caja = await p.evaluate(() => { const f = document.querySelector('.tal-fondo .flujo'), tb = f.querySelector('table'); return { caja: f.offsetWidth, tabla: tb.offsetWidth }; });
  verifica(caja.tabla <= caja.caja + 1, 'una tabla mas ancha que la hoja se achica para caber, nunca sale de la caja del texto', caja);
  verifica(/se achica/.test(await p.evaluate(() => document.querySelector('[data-tal-panel]').innerText)), 'y el panel lo dice');
  await escribir('Ancho de la columna (mm)', 40);
  await escribir('Alto mínimo de la fila (mm, 0 = el del texto)', 20);
  t = await tabla0();
  verifica(t.content[1].attrs.alto === 20, 'alto minimo de la fila 20 mm', t.content[1].attrs);
  const alto = await p.evaluate(() => document.querySelectorAll('.tal-fondo .flujo table tr')[1].getBoundingClientRect().height * 25.4 / 96);
  verifica(cerca(alto, 20, 1), 'la fila mide 20 mm en la mesa', alto);
  await escribir('Alto mínimo de la fila (mm, 0 = el del texto)', 0);
  verifica((await tabla0()).content[1].attrs.alto === null || (await tabla0()).content[1].attrs.alto === undefined, 'cero la deja del alto de su texto');
  await escribir('Aire dentro de las celdas (mm)', 4);
  verifica((await tabla0()).attrs.pad === 4, 'el aire dentro de las celdas es de la tabla', (await tabla0()).attrs);
  /* un solo Ctrl+Z por cambio */
  const antes = JSON.stringify(await tabla0());
  await escribir('Ancho de la columna (mm)', 33);
  await deshacer();
  verifica(JSON.stringify(await tabla0()) === antes, 'un solo «Deshacer» devuelve el ancho');
  /* el panel sigue al cursor: cambiar de columna no deja el campo apuntando a la de antes */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 0);
  await pliegue('Medidas');
  await escribir('Ancho de la columna (mm)', 40);
  await enCelda(2, 2);
  verifica(parseFloat(await campo('Ancho de la columna (mm)').inputValue()) === 30, 'al pasar a otra columna el campo dice el ancho de la nueva', await campo('Ancho de la columna (mm)').inputValue());
  await escribir('Ancho de la columna (mm)', 55);
  t = await tabla0();
  verifica(t.content[2].content[2].attrs.colwidth[0] === 55 && t.content[2].content[0].attrs.colwidth[0] === 40 && t.content[2].content[1].attrs.colwidth[0] === 30, 'y escribir ahi cambia la columna del cursor, no la de antes', t.content[2].content.map((c) => c.attrs.colwidth));
  /* arrastrar el borde de una columna */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  const w0 = (await tabla0()).content[1].content[0].attrs.colwidth[0];
  const c = await p.locator('.tal-fondo .flujo table tr').nth(1).locator('td').nth(0).boundingBox();
  await p.mouse.move(c.x + c.width - 1, c.y + 10);
  await esperar(200);
  verifica(await p.evaluate(() => document.querySelector('.tal-fondo .flujo').dataset.tablaBorde) === 'col', 'cerca del borde el cursor es de columna');
  await p.mouse.down();
  await p.mouse.move(c.x + c.width + 30, c.y + 10, { steps: 6 });
  const vivo = await p.evaluate(() => document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[0].getBoundingClientRect().width);
  verifica(vivo > c.width + 20, 'mientras se arrastra se ve la medida nueva', [vivo, c.width]);
  verifica(cerca(Number((await tabla0()).content[1].content[0].attrs.colwidth[0]), w0, 0.01), 'pero el documento no cambia hasta soltar');
  await p.mouse.move(c.x + c.width + 60, c.y + 10, { steps: 6 });
  await p.mouse.up();
  await esperar(600);
  const w1 = (await tabla0()).content[1].content[0].attrs.colwidth[0];
  const esperado = w0 + (60 * 25.4) / 96;
  verifica(cerca(w1, esperado, 2.5), 'al soltar, la columna creció lo arrastrado (60 px = 15,9 mm)', { w0, w1, esperado });
  verifica((await tabla0()).content.every((f) => f.content[0].attrs.colwidth[0] === w1), 'en todas las celdas de la columna');
  await deshacer();
  verifica((await tabla0()).content[1].content[0].attrs.colwidth[0] === w0, 'un solo «Deshacer» deshace el arrastre', (await tabla0()).content[1].content[0].attrs.colwidth);
  /* arrastrar el borde de una fila */
  const f1 = await p.locator('.tal-fondo .flujo table tr').nth(1).locator('td').nth(1).boundingBox();
  await p.mouse.move(f1.x + 20, f1.y + f1.height - 1);
  await esperar(200);
  verifica(await p.evaluate(() => document.querySelector('.tal-fondo .flujo').dataset.tablaBorde) === 'fila', 'cerca del borde de abajo el cursor es de fila');
  await p.mouse.down();
  await p.mouse.move(f1.x + 20, f1.y + f1.height + 40, { steps: 6 });
  await p.mouse.up();
  await esperar(600);
  const alto1 = (await tabla0()).content[1].attrs.alto;
  verifica(alto1 > f1.height * 0.2646 + 8 && alto1 < f1.height * 0.2646 + 13, 'la fila crecio 40 px (10,6 mm)', { alto1, antes: f1.height * 0.2646 });
  await deshacer();
  verifica(!(await tabla0()).content[1].attrs.alto, 'un solo «Deshacer» la devuelve');
  /* una columna no pasa de su minimo */
  const c2 = await p.locator('.tal-fondo .flujo table tr').nth(1).locator('td').nth(0).boundingBox();
  await p.mouse.move(c2.x + c2.width - 1, c2.y + 10);
  await p.mouse.down(); await p.mouse.move(c2.x - 400, c2.y + 10, { steps: 8 }); await p.mouse.up(); await esperar(500);
  verifica((await tabla0()).content[1].content[0].attrs.colwidth[0] === 4, 'arrastrar hacia atras no baja del minimo (4 mm)', (await tabla0()).content[1].content[0].attrs.colwidth);
}

/* ===== D. Lineas ===== */
if (SOLO.includes('D')) {
  console.log('D. lineas');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 1);
  await pliegue('Líneas');
  const borde = (f, c, lado) => p.evaluate(([f, c, lado]) => { const td = document.querySelectorAll('.tal-fondo .flujo table tr')[f].children[c], s = getComputedStyle(td, '::after'); return { w: parseFloat(s[`border${lado}Width`]), e: s[`border${lado}Style`], c: s[`border${lado}Color`] }; }, [f, c, lado]);
  const grosor = campo('Grosor de la línea');
  const por = async (grupo, texto) => { await p.locator('[data-tal-panel] .tal-seg', { has: p.locator(`button:text-is("${texto}")`) }).locator(`button:text-is("${texto}")`).last().click(); await esperar(300); };
  let b = await borde(0, 0, 'Top');
  verifica(b.w === 1 && b.e === 'solid', 'la linea de siempre: 0,75 pt (1 px) continua', b);
  await por('', 'Toda la tabla'); await linea('Contorno');
  await escribir('Grosor de la línea', 3);
  b = await borde(0, 0, 'Top');
  verifica(b.w === 4 && b.e === 'solid', 'contorno de 3 pt: la linea de arriba mide 4 px', b);
  verifica((await borde(0, 0, 'Left')).w === 4 && (await borde(2, 2, 'Bottom')).w === 4 && (await borde(2, 2, 'Right')).w === 4, 'las cuatro orillas');
  verifica((await borde(1, 1, 'Right')).w === 1 && (await borde(1, 1, 'Bottom')).w === 1, 'lo de adentro sigue como estaba');
  await escribir('Grosor de la línea', 2);
  verifica((await borde(0, 0, 'Top')).w === 3, 'el grosor va de 0,75 en 0,75: 2 pt es 2,25 pt = 3 px', await borde(0, 0, 'Top'));
  await deshacer();
  verifica((await borde(0, 0, 'Top')).w === 4, 'un solo «Deshacer» devuelve el grosor anterior', await borde(0, 0, 'Top'));
  await linea('Horizontales');
  await p.locator('[data-tal-panel] select[data-clave="lista:tabla:estilo"]').selectOption('d'); await esperar(400);
  b = await borde(1, 1, 'Bottom');
  verifica(b.e === 'dashed', 'horizontales de adentro: guiones', b);
  verifica((await borde(2, 1, 'Top')).e === 'none' || (await borde(2, 1, 'Top')).w === 0, 'la de arriba de la celda de abajo no se dibuja (es la misma linea: no se suman dos)', await borde(2, 1, 'Top'));
  verifica((await borde(1, 1, 'Right')).e === 'solid', 'las verticales siguen continuas', await borde(1, 1, 'Right'));
  await linea('Verticales');
  await p.locator('[data-tal-panel] select[data-clave="lista:tabla:estilo"]').selectOption('n'); await esperar(400);
  b = await borde(1, 0, 'Right');
  verifica(b.e === 'none' || b.w === 0, 'verticales de adentro: sin linea', b);
  verifica((await borde(1, 2, 'Right')).e === 'solid' && (await borde(1, 2, 'Right')).w === 4, 'la de la orilla derecha no es «de adentro» y sigue', await borde(1, 2, 'Right'));
  await linea('Abajo');
  await p.locator('[data-tal-panel] select[data-clave="lista:tabla:estilo"]').selectOption('p'); await esperar(400);
  verifica((await borde(2, 1, 'Bottom')).e === 'dotted' && (await borde(1, 1, 'Bottom')).e === 'dashed', 'un solo lado: abajo de la tabla, con puntos; las de adentro no cambian', [await borde(2, 1, 'Bottom'), await borde(1, 1, 'Bottom')]);
  /* de las celdas elegidas */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(4, 4), par('Despues')] });
  await elegirCeldas(1, 1, 2, 2);
  await pliegue('Líneas');
  await por('', 'Celdas elegidas'); await linea('Contorno');
  await escribir('Grosor de la línea', 1.5);
  const t = await tabla0();
  const lados = (f, c) => t.content[f].content.find((x, i) => i === c).attrs;
  verifica(lados(1, 1).bt === '1.5s' && lados(1, 1).bl === '1.5s' && lados(2, 2).bb === '1.5s' && lados(2, 2).br === '1.5s', 'contorno de las celdas elegidas', [lados(1, 1), lados(2, 2)]);
  verifica(lados(0, 1).bb === '1.5s' && lados(1, 0).br === '1.5s', 'y el lado de las celdas de afuera que tocan', [lados(0, 1), lados(1, 0)]);
  verifica(!lados(1, 1).br && !lados(0, 0).bb && !lados(3, 3).bt, 'lo de adentro y lo de lejos no se tocan', [lados(1, 1), lados(0, 0), lados(3, 3)]);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/t-d1-lineas.png` });
  /* el color de la linea: el codigo escrito se valida; uno malo no se acepta */
  const colorDe = async (clave, hex) => {
    await p.locator(`[data-tal-panel] button[data-clave="color:${clave}"]`).click();
    await esperar(250);
    const i = p.locator('.tal-color__panel:popover-open .tal-color__codigo input');
    await i.fill(hex); await i.press('Enter'); await esperar(500);
  };
  await colorDe('Color de la línea', '#c9a227');
  const conColor = await tabla0();
  verifica(conColor.content[1].content[1].attrs.bt === '1.5s#c9a227' && conColor.content[2].content[2].attrs.bb === '1.5s#c9a227', 'el color de la linea, validado, se guarda en cada lado', [conColor.content[1].content[1].attrs.bt, conColor.content[2].content[2].attrs.bb]);
  verifica(await p.evaluate(() => getComputedStyle(document.querySelectorAll('.tal-fondo .flujo table tr')[0].children[1], '::after').borderBottomColor) === 'rgb(201, 162, 39)', 'y la mesa la dibuja de ese color (la linea de arriba de lo elegido es la de abajo de la fila de arriba)');
  /* fondo */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await elegirCeldas(1, 0, 1, 1);
  await pliegue('Celda');
  await p.locator('[data-tal-panel] .tal-seg button:text-is("Centro")').first().click(); await esperar(300);
  verifica((await tabla0()).content[1].content[0].attrs.valign === 'centro' && (await tabla0()).content[1].content[1].attrs.valign === 'centro', 'alineacion vertical de las celdas elegidas');
  await colorDe('Fondo de la celda', '#ffeeaa');
  verifica((await tabla0()).content[1].content[0].attrs.fondo === '#ffeeaa' && (await tabla0()).content[1].content[1].attrs.fondo === '#ffeeaa' && !(await tabla0()).content[1].content[2].attrs.fondo, 'el fondo de las celdas elegidas (y solo de ellas)');
  verifica(await p.evaluate(() => getComputedStyle(document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[0]).backgroundColor) === 'rgb(255, 238, 170)', 'y se ve');
  await p.locator('[data-tal-panel] .tal-seg button[aria-label="A la derecha"]').first().click();
  await esperar(300);
  verifica((await tabla0()).content[1].content[0].attrs.alinear === 'derecha', 'alinear a la derecha las celdas elegidas');
  verifica(await p.evaluate(() => getComputedStyle(document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[0]).verticalAlign) === 'middle', 'y la mesa lo dibuja');
}

/* ===== E. Imagenes ===== */
if (SOLO.includes('E')) {
  console.log('E. imagenes en una celda');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 1);
  await p.locator('[data-pestana="insertar"]').click();
  const subir = async (nombre, tipo, cuerpo) => {
    await p.locator('[data-b-imagen-archivo]').setInputFiles({ name: nombre, mimeType: tipo, buffer: Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.from(cuerpo) });
    await esperar(2500);
  };
  await subir('icono.png', 'image/png', PNG_ANCHO);
  let t = await tabla0();
  const dentro = (n) => JSON.stringify(n).includes('"type":"imagen"');
  verifica(dentro(t.content[1].content[1]) && !dentro(t.content[1].content[0]), 'el PNG entro en la celda del cursor', t.content[1].content[1].content.map((n) => n.type));
  const img = t.content[1].content[1].content.find((n) => n.type === 'imagen');
  verifica(img && /^taller\/.+\.(png|webp|jpg)$/.test(img.attrs.ruta), 'por la misma ruta de siempre (el cajon taller/ del libro)', img && img.attrs.ruta);
  verifica(await p.evaluate(() => !!document.querySelector('.tal-fondo .flujo td figure.imagen img[src^="data:"]')), 'y la mesa la dibuja dentro de la celda');
  /* cabe en la celda */
  await esperar(600);
  const m = await p.evaluate(() => { const td = document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[1], i = td.querySelector('figure img'), r = td.getBoundingClientRect(), ri = i.getBoundingClientRect(), cs = getComputedStyle(td); return { celda: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), img: ri.width, tablaW: td.closest('table').getBoundingClientRect().width }; });
  verifica(m.img <= m.celda + 1, 'la imagen cabe en el ancho de la celda', m);
  /* una imagen ancha en una celda angosta: se achica a la celda */
  await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor; let pos = -1; e.state.doc.descendants((n, q) => { if (n.type.name === 'imagen' && pos < 0) pos = q; }); e.view.dispatch(e.state.tr.setNodeMarkup(pos, null, { ...e.state.doc.nodeAt(pos).attrs, anchoPct: 100, modo: 'linea' })); });
  await esperar(500);
  const m2 = await p.evaluate(() => { const td = document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[1], i = td.querySelector('figure img'), r = td.getBoundingClientRect(), ri = i.getBoundingClientRect(); return { celda: r.width, img: ri.width }; });
  verifica(m2.img <= m2.celda, 'al 100 % ocupa la celda y no sale de ella', m2);
  /* un icono chico en otra celda */
  await enCelda(1, 2);
  await p.locator('[data-pestana="insertar"]').click();
  await subir('icono.png', 'image/png', PNG);
  verifica(dentro((await tabla0()).content[1].content[2]), 'un icono PNG chico en otra celda');
  /* un SVG hostil se vuelve PNG */
  await enCelda(2, 2);
  await p.locator('[data-pestana="insertar"]').click();
  await p.evaluate(() => { window.__pwn = 0; });
  const antesPedidos = pedidos.length;
  const peligroso = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64" viewBox="0 0 64 64" onload="window.__pwn=1">
    <script>window.__pwn = 2;</script>
    <image href="https://evil.example/pixel.png" width="10" height="10"/>
    <image xlink:href="https://evil.example/otro.png" width="10" height="10"/>
    <use href="https://evil.example/x.svg#a"/>
    <foreignObject width="64" height="64"><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://evil.example/frame"></iframe><body xmlns="http://www.w3.org/1999/xhtml" onload="window.__pwn=3"/></foreignObject>
    <style>@import url(https://evil.example/c.css); rect { fill: url(https://evil.example/f); }</style>
    <rect width="64" height="64" fill="#c9a227" onclick="window.__pwn=4"/><a href="javascript:window.__pwn=5"><circle cx="32" cy="32" r="20" fill="#112233"/></a>
  </svg>`;
  /* con filtros, patrones, foreignObject o use ni se abre: se rechaza antes de dibujarlo */
  await subir('peligroso.svg', 'image/svg+xml', peligroso);
  verifica(!JSON.stringify((await tabla0()).content[2].content[2]).includes('imagen') && /No pude abrir ese SVG/.test(await error()), 'un SVG con <use> y <foreignObject> se rechaza sin dibujarlo', await error());
  const hostil = peligroso.split('\n').filter((l) => !/<use|<foreignObject/.test(l)).join('\n');
  await subir('malo.svg', 'image/svg+xml', hostil);
  t = await tabla0();
  const imgs = JSON.stringify(t.content[2].content[2]).match(/"ruta":"[^"]+"/g) || [];
  verifica(imgs.length === 1 && /\.png"$/.test(imgs[0]), 'el SVG hostil entro como PNG (el libro nunca guarda un SVG)', imgs);
  verifica(!JSON.stringify(await json()).includes('<svg') && !JSON.stringify(await json()).includes('evil.example'), 'ni una marca del SVG en el documento');
  verifica((await p.evaluate(() => window.__pwn)) === 0, 'no corrio nada (ni script, ni onload, ni onclick, ni javascript:)', await p.evaluate(() => window.__pwn));
  verifica(!pedidos.slice(antesPedidos).some((u) => /evil\.example/.test(u)), 'y no se pidio nada a un sitio de afuera', pedidos.slice(antesPedidos).filter((u) => /evil/.test(u)));
  verifica(await p.evaluate(() => { const i = document.querySelectorAll('.tal-fondo .flujo table tr')[2].children[2].querySelector('img'); return !!i && i.src.startsWith('data:image/'); }), 'la celda dibuja el PNG', null);
  /* un SVG roto no entra */
  await enCelda(2, 0);
  await p.locator('[data-pestana="insertar"]').click();
  await subir('roto.svg', 'image/svg+xml', '<svg><nada');
  verifica(!JSON.stringify((await tabla0()).content[2].content[0]).includes('imagen'), 'un SVG roto no entra en la celda', await error());
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/t-e1-imagenes.png` });
  /* el panel de la imagen dentro de una celda */
  await p.locator('.tal-fondo .flujo td figure.imagen').first().click();
  await esperar(400);
  verifica(/Imagen/.test(await panelTitulo()), 'elegir la imagen abre su panel', await panelTitulo());
}

/* ===== F. Boton en una celda y lo pegado ===== */
if (SOLO.includes('F')) {
  console.log('F. boton y pegado');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(2, 1);
  await p.locator('[data-pestana="insertar"]').click();
  await p.locator('[data-insertar="boton"]').click();
  await esperar(700);
  let t = await tabla0();
  verifica(t.content[2].content[1].content.some((n) => n.type === 'boton') && !JSON.stringify(t.content[2].content[0]).includes('boton'), 'el boton entra en la celda del cursor', t.content[2].content[1].content.map((n) => n.type));
  verifica(await p.evaluate(() => !!document.querySelector('.tal-fondo .flujo td .boton')), 'y se ve dentro de la celda');
  /* un boton suelto en una celda se vuelve de su linea al guardar: lo hostil pegado */
  const html = '<table onclick="window.__pwn=1" style="position:fixed"><tbody><tr><td colspan="99" rowspan="-4" style="background:url(https://evil.example/x);width:9999px" data-t="{&quot;fondo&quot;:&quot;url(x)&quot;,&quot;bt&quot;:&quot;9s;x:y&quot;,&quot;colwidth&quot;:[1e9]}" onclick="window.__pwn=2">pegado <b onclick="window.__pwn=3">uno</b></td><td><img src="https://evil.example/i.png" onerror="window.__pwn=4">dos</td></tr><tr><td><h1>titulo</h1></td><td><table><tr><td>anidada</td></tr></table></td></tr></tbody></table>';
  await poner({ type: 'doc', content: [par('Antes'), par()] });
  await p.locator('.tal-fondo .flujo p').last().click();
  await p.evaluate((h) => { document.querySelector('.tal-fondo .flujo').editor.view.pasteHTML(h); }, html);
  await esperar(900);
  t = await tabla0();
  const todo = JSON.stringify(t);
  verifica(!!t, 'el HTML pegado de afuera entra como tabla');
  verifica(!/evil\.example|onclick|position|url\(|99/.test(todo), 'sin estilos, sin atributos peligrosos y sin la union de 99 columnas', todo.slice(0, 400));
  verifica(t && colsDe(t) <= 40 && t.content.every((f) => f.content.every((c) => (c.attrs.colspan || 1) <= 10 && (c.attrs.rowspan || 1) <= 10)), 'las uniones quedan entre 1 y 10');
  verifica(/titulo/.test(todo) && /anidada/.test(todo) && /pegado/.test(todo) && /dos/.test(todo), 'y ningun texto se perdio');
  verifica((await p.evaluate(() => window.__pwn)) === undefined, 'no corrio nada');
  const guardado = await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor; return JSON.stringify(e.getJSON()); });
  verifica(!/"type":"table"[^]*"type":"table"/.test(guardado), 'una tabla no lleva otra adentro');
}

/* ===== F2. Copiar y pegar dentro del libro ===== */
if (SOLO.includes('F')) {
  console.log('F2. copiar y pegar una tabla dentro del libro');
  await abrir();
  const origen = { type: 'table', attrs: { pad: 3, borde: '1.5d#334455', descripcion: 'Original' }, content: [
    fila([cel('A', { colwidth: [30], fondo: '#eeeeee', alinear: 'centro' }, 'tableHeader'), cel('B', { colspan: 2, colwidth: [20, 40], bb: '3s#c9a227' }, 'tableHeader')], { alto: 12 }),
    fila([cel('1', { colwidth: [30], rowspan: 2, valign: 'centro' }), cel('2', { colwidth: [20], br: 'n' }), cel('3', { colwidth: [40] })]),
    fila([cel('4', { colwidth: [20] }), cel('5', { colwidth: [40] })])
  ] };
  await poner({ type: 'doc', content: [par('Antes'), origen, par()] });
  await p.locator('.tal-fondo .flujo p').last().click();
  await p.evaluate(() => {
    const e = document.querySelector('.tal-fondo .flujo').editor, v = e.view;
    let pos = -1, nodo = null; e.state.doc.descendants((n, q) => { if (n.type.name === 'table' && pos < 0) { pos = q; nodo = n; } return pos < 0; });
    const rebanada = e.state.doc.slice(pos, pos + nodo.nodeSize), { dom } = v.serializeForClipboard(rebanada);
    const fin = e.state.doc.content.size - 1;
    e.commands.setTextSelection(fin);
    v.pasteHTML(dom.innerHTML);
  });
  await esperar(800);
  const dos = (await json()).content.filter((n) => n.type === 'table');
  const norma = (t) => JSON.stringify(t).replace(/"id":"[^"]*",?/g, '');
  verifica(dos.length === 2, 'pegar una tabla copiada del propio libro trae una tabla', dos.length);
  verifica(dos.length === 2 && norma(dos[0]) === norma(dos[1]), 'igual a la original: uniones, anchos, lineas, fondo, alineacion, alto de fila y lo que muestra', dos.length === 2 && [dos[0].attrs, dos[1].attrs]);
}

/* ===== G. El teclado ===== */
if (SOLO.includes('G')) {
  console.log('G. el teclado');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 0);
  const donde = () => p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor, { $from } = e.state.selection; for (let d = $from.depth; d > 0; d--) { const n = $from.node(d); if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') { const fila = $from.node(d - 1), tabla = $from.node(d - 2); let f = 0, c = 0; tabla.forEach((x, _, i) => { if (x === fila) f = i; }); fila.forEach((x, _, i) => { if (x === n) c = i; }); return [f, c]; } } return null; });
  verifica(JSON.stringify(await donde()) === '[1,0]', 'arranca en la fila 1, columna 0', await donde());
  await p.keyboard.press('Tab'); verifica(JSON.stringify(await donde()) === '[1,1]', 'Tab: a la celda de la derecha', await donde());
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); verifica(JSON.stringify(await donde()) === '[2,0]', 'Tab al final de la fila: a la primera de la siguiente', await donde());
  await p.keyboard.press('Shift+Tab'); verifica(JSON.stringify(await donde()) === '[1,2]', 'Shift+Tab: a la anterior', await donde());
  await enCelda(2, 2);
  const filasAntes = filasDe(await tabla0());
  await p.keyboard.press('Tab'); await esperar(500);
  verifica(filasDe(await tabla0()) === filasAntes + 1 && JSON.stringify(await donde()) === `[${filasAntes},0]`, 'Tab en la ultima celda agrega una fila y entra en ella', [filasDe(await tabla0()), await donde()]);
  /* escribir en una celda guarda y el texto queda ahi */
  await p.keyboard.type('hola celda');
  await esperar(400);
  verifica(JSON.stringify(await tabla0()).includes('hola celda'), 'escribir en una celda');
  /* a11y: la tabla dice que es y las celdas de encabezado son th */
  const a = await p.evaluate(() => ({ th: document.querySelectorAll('.tal-fondo .flujo table th').length, tabla: document.querySelectorAll('.tal-fondo .flujo table').length }));
  verifica(a.th === 3 && a.tabla === 1, 'la fila de encabezado son celdas «th»', a);
  await enCelda(1, 1);
  await p.locator('[data-tal-panel] input[aria-label="Qué muestra (para quien no la ve)"], [data-tal-panel] label:has-text("Qué muestra") input').first().fill('Horario de la semana');
  await p.locator('[data-tal-panel] label:has-text("Qué muestra") input').first().evaluate((n) => n.blur());
  await esperar(500);
  verifica(await p.evaluate(() => document.querySelector('.tal-fondo .flujo table').querySelector(':scope > caption')?.textContent) === 'Horario de la semana', 'lo que muestra la tabla es su nombre (un caption) para el lector de pantalla');
}

/* ===== I. La ronda de revision: encabezado, accesibilidad, lineas heredadas, pegado recortado ===== */
if (SOLO.includes('I')) {
  console.log('I. revision');
  await abrir();
  const dicho = () => p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent);
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  /* el encabezado no baja */
  await elegirCeldas(0, 0, 1, 0);
  verifica((await panel('Unir celdas').getAttribute('aria-disabled')) === 'true' && !(await panel('Unir celdas').evaluate((n) => n.disabled)), '«Unir celdas» del encabezado con la de abajo: aria-disabled (no disabled), el Tab sigue llegando');
  await panel('Unir celdas').click({ force: true }); await esperar(300);
  verifica(/encabezado no se une hacia abajo/.test(await dicho()), 'y al tocarlo dice por que', await dicho());
  await p.evaluate(() => document.querySelector('.tal-fondo .flujo').editor.commands.mergeCells());
  await esperar(300);
  let t = await tabla0();
  verifica(!t.content[0].content[0].attrs.rowspan || t.content[0].content[0].attrs.rowspan === 1, 'unirlo por la orden tampoco: la tabla no cambia', t.content[0].content[0].attrs);
  verifica(/No se pudo: una celda del encabezado/.test(await dicho()), 'y se dice «No se pudo»', await dicho());
  /* dividir una que no esta unida */
  await enCelda(1, 1);
  verifica((await panel('Dividir celda').getAttribute('aria-disabled')) === 'true', '«Dividir celda» de una celda sola: aria-disabled');
  await panel('Dividir celda').click({ force: true }); await esperar(300);
  verifica(/no está unida/.test(await dicho()), 'dice por que', await dicho());
  /* los grupos tienen nombre */
  const nombres = await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] [role="group"]')].map((g) => g.getAttribute('aria-label')));
  verifica(['Alinear', 'En vertical', 'Dónde', 'Qué líneas'].every((n) => nombres.includes(n)), 'los grupos de botones se anuncian con su nombre', nombres);
  /* el foco se queda en el panel y cada accion se dice */
  await enCelda(1, 1);
  await panel('Fila abajo').focus();
  await p.keyboard.press('Enter'); await esperar(500);
  verifica(await p.evaluate(() => !!document.activeElement.closest('[data-tal-panel]')), 'tras «Fila abajo» el foco sigue en el panel', await p.evaluate(() => document.activeElement.tagName));
  verifica(/Fila agregada. Ahora 4 filas/.test(await dicho()), 'y se dice «Fila agregada. Ahora 4 filas.»', await dicho());
  await panel('Quitar columna').click(); await esperar(400);
  verifica(/Columna eliminada. Ahora 2 columnas/.test(await dicho()), 'quitar columna se dice', await dicho());
  await elegirCeldas(1, 0, 1, 1);
  await panel('Unir celdas').click(); await esperar(400);
  verifica(/Celdas unidas/.test(await dicho()), 'unir se dice', await dicho());
  /* ancho acotado, dicho */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 1);
  await pliegue('Medidas');
  await escribir('Ancho de la columna (mm)', 1);
  verifica(/Ajustado a 4 mm \(mínimo\)/.test(await dicho()), 'un ancho que se acota dice a cuanto quedo', await dicho());
  /* lineas heredadas al agregar una fila junto a una linea propia */
  await pliegue('Líneas');
  const por = async (texto) => { await p.locator('[data-tal-panel] .tal-seg', { has: p.locator(`button:text-is("${texto}")`) }).locator(`button:text-is("${texto}")`).last().click(); await esperar(300); };
  await por('Toda la tabla'); await linea('Horizontales');
  await escribir('Grosor de la línea', 3);
  await enCelda(1, 1);
  await panel('Fila abajo').click(); await esperar(500);
  t = await tabla0();
  verifica(t.content[2].content.every((c) => c.attrs.bt === '3s' && c.attrs.bb === '3s'), 'la fila nueva toma la linea de 3 pt que ya habia (no la de siempre)', t.content[2].content.map((c) => [c.attrs.bt, c.attrs.bb]));
  verifica(t.content[3].content.every((c) => c.attrs.bt === '3s'), 'y la de abajo sigue igual');
  await deshacer();
  verifica((await tabla0()).content.length === 3, 'agregar la fila y heredar la linea es un solo «Deshacer»');
  /* celda unida: el panel y el arrastre miden la misma columna */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 4), par('Despues')] });
  await elegirCeldas(1, 1, 2, 2);
  await panel('Unir celdas').click(); await esperar(500);
  await enCelda(1, 1);
  await pliegue('Medidas');
  await escribir('Ancho de la columna (mm)', 50);
  t = await tabla0();
  const unida = t.content[1].content[1];
  verifica(unida.attrs.colspan === 2 && unida.attrs.colwidth[0] === 30 && unida.attrs.colwidth[1] === 50, 'el campo del panel mide la ultima columna de la celda unida', unida.attrs.colwidth);
  const cu = await p.locator('.tal-fondo .flujo table tr').nth(1).locator('td').nth(1).boundingBox();
  await p.mouse.move(cu.x + cu.width - 1, cu.y + 10); await esperar(200);
  await p.mouse.down(); await p.mouse.move(cu.x + cu.width + 30, cu.y + 10, { steps: 6 });
  /* Escape cancela el arrastre */
  await p.keyboard.press('Escape'); await p.mouse.up(); await esperar(500);
  const tras = (await tabla0()).content[1].content[1].attrs.colwidth;
  verifica(tras[0] === 30 && tras[1] === 50, 'Escape cancela el arrastre: nada cambia', tras);
  await p.mouse.move(cu.x + cu.width - 1, cu.y + 10); await esperar(200);
  await p.mouse.down(); await p.mouse.move(cu.x + cu.width + 30, cu.y + 10, { steps: 6 }); await p.mouse.up(); await esperar(500);
  const arr = (await tabla0()).content[1].content[1].attrs.colwidth;
  verifica(arr[0] === 30 && arr[1] > 55, 'el arrastre del borde de la celda unida mide la misma columna (la ultima)', arr);
  /* borrar en dos pasos: se ve en palabras y se dice «Cancelado» */
  await enCelda(1, 0);
  const borrar = p.locator('[data-tal-panel] .tal-accion--aviso').first();
  await borrar.click(); await esperar(300);
  verifica((await borrar.locator('.tal-accion__texto').count()) === 1 && /otra vez/i.test(await borrar.innerText()), 'el boton de borrar armado dice en palabras que hay que tocar otra vez', await borrar.innerText());
  await borrar.evaluate((n) => n.blur()); await esperar(300);
  verifica(/Cancelado/.test(await dicho()) && (await tabla0()), 'al salir se dice «Cancelado» y la tabla sigue', await dicho());
  /* el menu con el teclado cae en la rejilla */
  await p.locator('[data-pestana="insertar"]').click();
  await p.locator('summary[data-b-tabla]').focus();
  await p.keyboard.press('Enter'); await esperar(400);
  verifica(await p.evaluate(() => document.activeElement.classList.contains('tal-rejilla__celda') && document.activeElement.hasAttribute('data-foco-inicial')), 'abrir «Tabla ▾» con el teclado pone el foco en la primera celda de la rejilla, no en la casilla del encabezado', await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
  const caja = await p.locator('.tal-rejilla__celda').first().boundingBox();
  verifica(Math.round(caja.width) >= 24 && Math.round(caja.height) >= 24, 'las celdas de la rejilla miden 24 px o mas', caja);
  verifica(await p.locator('.tal-rejilla__celda').nth(10).getAttribute('aria-label') === '3 columnas por 2 filas', 'y se anuncian «3 columnas por 2 filas»', await p.locator('.tal-rejilla__celda').nth(10).getAttribute('aria-label'));
  await p.keyboard.press('ArrowUp');
  await p.mouse.move(5, 5);
  await esperar(150);
  verifica(await p.evaluate(() => document.querySelector('.tal-tabla-menu__rotulo').textContent) === '3 columnas × 2 filas', 'al salir el puntero se queda marcada la celda con el foco');
  await p.keyboard.press('Escape'); await esperar(200);
  /* la celda elegida se ve tambien sin color */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await elegirCeldas(1, 0, 1, 1);
  const veo = await p.evaluate(() => { const td = document.querySelector('.tal-fondo .flujo td.selectedCell'); return td ? getComputedStyle(td, '::before').boxShadow : ''; });
  verifica(/rgb\(26, 79, 138\)/.test(veo), 'una celda elegida lleva un contorno de 2 px, no solo un velo de color', veo);
  /* contraste del fondo contra la letra */
  await pliegue('Celda');
  await p.locator('[data-tal-panel] button[data-clave="color:Fondo de la celda"]').click(); await esperar(250);
  const ic = p.locator('.tal-color__panel:popover-open .tal-color__codigo input');
  await ic.fill('#222222'); await ic.press('Enter'); await esperar(500);
  verifica(/se distinguen poco/.test(await p.evaluate(() => document.querySelector('[data-tal-panel]').innerText)), 'un fondo oscuro con letra oscura avisa que se distinguen poco', null);
  /* pegar mas de 40 filas: entra recortada y se dice cuantas quedaron fuera */
  await poner({ type: 'doc', content: [par('Antes'), par()] });
  await p.locator('.tal-fondo .flujo p').last().click();
  const grande = '<table><tbody>' + Array.from({ length: 45 }, (_, i) => '<tr><td>f' + i + '</td><td>x</td></tr>').join('') + '</tbody></table>';
  await p.evaluate((h) => { document.querySelector('.tal-fondo .flujo').editor.view.pasteHTML(h); }, grande);
  await esperar(900);
  t = await tabla0();
  verifica(!!t && t.content.length === 40, 'pegar 45 filas: entran las primeras 40', t && t.content.length);
  verifica(/5 filas o celdas quedaron fuera/.test(await dicho()), 'y se dice cuantas quedaron fuera', await dicho());
}

/* ===== J. La critica de diseño: menu y panel ===== */
if (SOLO.includes('J')) {
  console.log('J. diseño del menu y del panel');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), par()] });
  await p.locator('.tal-fondo .flujo p').last().click();
  await menuTabla();
  const campos = () => p.evaluate(() => ({ c: document.querySelector('.tal-tabla-menu input[name="columnas"]').value, f: document.querySelector('.tal-tabla-menu input[name="filas"]').value, titulo: document.querySelector('.tal-tabla-menu__rotulo').textContent, encendidas: document.querySelectorAll('.tal-rejilla__celda--en').length }));
  await p.locator('.tal-tabla-menu input[name="columnas"]').fill('20');
  let c = await campos();
  verifica(c.titulo === '20 columnas × 3 filas' && c.encendidas === 24, 'escribir 20 columnas: el titulo lo dice y la rejilla se enciende hasta 8 (8 × 3)', c);
  await p.locator('.tal-rejilla__celda[data-c="2"][data-f="2"]').hover();
  c = await campos();
  verifica(c.c === '2' && c.f === '2' && c.encendidas === 4, 'pasar por una celda escribe su tamaño en los campos', c);
  await p.mouse.move(5, 5);
  c = await campos();
  verifica(c.c === '2' && c.f === '2' && c.encendidas === 4 && c.titulo === '2 columnas × 2 filas', 'al salir el puntero sigue lo que dicen los campos', c);
  await p.locator('.tal-tabla-menu input[name="columnas"]').fill('12');
  await p.locator('.tal-tabla-menu button[type="submit"]').click();
  await esperar(700);
  const t0 = await tabla0();
  verifica(!!t0 && colsDe(t0) === 12 && filasDe(t0) === 2, '«Insertar tabla» inserta lo que dicen los campos (12 × 2)', t0 && [colsDe(t0), filasDe(t0)]);
  await p.locator('.tal-fondo .flujo > p').last().click();
  await menuTabla();
  const caja = await p.evaluate(() => { const i = document.querySelector('.tal-tabla-menu input[name="encabezado"]').getBoundingClientRect(), l = document.querySelector('.tal-tabla-menu .tal-marca span').getBoundingClientRect(); return { dy: Math.abs((i.top + i.height / 2) - (l.top + l.height / 2)), dx: l.left - i.right }; });
  verifica(caja.dy < 4 && caja.dx >= 0 && caja.dx < 16, 'la casilla de encabezado va junto a su texto, en el mismo renglon', caja);
  const color = await p.evaluate(() => getComputedStyle(document.querySelector('.tal-tabla-menu input[name="columnas"]')).color === getComputedStyle(document.querySelector('.tal-tabla-menu__rotulo')).color);
  verifica(color, 'el numero de un campo tiene el color del texto, no el de una pista');
  await p.keyboard.press('Escape');
  /* el panel */
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  await enCelda(1, 1);
  const todo = await p.evaluate(() => document.querySelector('[data-tal-panel]').innerText);
  verifica(!/Arrastra el borde de una columna o de una fila para cambiar/.test(todo), 'ya no hay un parrafo de ayuda arriba del panel');
  const bots = await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] .tal-tabla-boton')].map((b) => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { t: b.textContent.trim(), n: b.getAttribute('aria-label'), h: Math.round(r.height), una: b.scrollHeight <= b.clientHeight + 1, pad: parseFloat(cs.paddingTop), fuente: cs.fontSize }; }));
  verifica(bots.length >= 8 && bots.every((b) => b.una && b.h <= 36 && b.pad >= 4 && b.fuente === '12px'), 'los botones de filas y columnas caben en un renglon, con 4 px de aire arriba y abajo y letra de 12 px', bots);
  verifica(['Fila', 'Fila', 'Columna', 'Columna', 'Fila', 'Columna', 'Unir', 'Dividir'].join() === bots.slice(0, 8).map((b) => b.t).join(), 'dicen «Fila», «Columna», «Unir» y «Dividir» a la vista', bots.map((b) => b.t));
  verifica(bots.slice(0, 4).map((b) => b.n).join('|') === 'Agregar fila arriba|Agregar fila abajo|Agregar columna a la izquierda|Agregar columna a la derecha' && bots.every((b) => b.n.toLowerCase().includes(b.t.toLowerCase())), 'su nombre entero («Agregar fila arriba») contiene lo que se ve (WCAG 2.5.3)', bots.map((b) => b.n));
  verifica(await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] [data-tal-panel] .tal-rotulo, [data-tal-panel] .tal-rotulo')].map((x) => x.textContent).filter((x) => x === 'Agregar' || x === 'Quitar').join()) === 'Agregar,Quitar', 'con sus dos titulos «Agregar» y «Quitar»');
  verifica(!/Puedes llegar a 40/.test(todo), 'la linea del tope no sale con una tabla de 3 × 3');
  await pliegue('Medidas');
  const med = await p.evaluate(() => ({ prefijos: [...document.querySelectorAll('[data-tal-panel] .tal-tabla-campo > span')].map((x) => x.textContent), ph: [...document.querySelectorAll('[data-tal-panel] .tal-tabla-campo input')].map((i) => [i.value, i.placeholder]), ayuda: [...document.querySelectorAll('[data-tal-panel] .tal-ayuda')].map((x) => x.textContent) }));
  verifica(med.prefijos.slice(0, 3).join() === 'Ancho,Alto,Aire' && med.ph[1][0] === '' && med.ph[1][1] === 'Auto', 'los campos de medidas dicen Ancho, Alto y Aire, y un alto de 0 se ve vacio con «Auto»', med);
  verifica(med.ayuda.includes('Medidas en milímetros. También puedes arrastrar los bordes en la hoja.'), 'y hay una linea de ayuda de las medidas');
  await escribir('Aire dentro de las celdas (mm)', '2,5');
  verifica((await tabla0()).attrs.pad === 2.5 && /2,5/.test(await campo('Aire dentro de las celdas (mm)').inputValue()), 'los decimales se escriben y se ven con coma', await campo('Aire dentro de las celdas (mm)').inputValue());
  await pliegue('Líneas');
  const por = async (g, texto) => { await p.locator('[data-tal-panel] .tal-seg', { has: p.locator('button:text-is("' + texto + '")') }).locator('button:text-is("' + texto + '")').last().click(); await esperar(300); };
  const lin = await p.evaluate(() => { const g = document.querySelector('[data-tal-panel] .tal-seg--lineas'); return { n: g.querySelectorAll('button').length, nombres: [...g.querySelectorAll('button')].map((b) => [b.getAttribute('aria-label'), b.title, !!b.querySelector('svg')]), grupo: g.getAttribute('aria-label'), rotulos: [...document.querySelectorAll('[data-tal-panel] .tal-rotulo')].map((x) => x.textContent) }; });
  verifica(lin.n === 8 && lin.nombres.every(([a, t, ic]) => a === t && ic) && lin.grupo === 'Qué líneas' && lin.rotulos.includes('Qué líneas') && lin.rotulos.includes('Dónde'), 'ocho iconos de linea, con su nombre igual a su tooltip, bajo «Qué líneas» y «Dónde»', lin);
  verifica(lin.nombres[0][0] === 'Contorno' && lin.nombres[1][0] === 'Líneas de adentro, horizontales', 'se llaman «Contorno», «Líneas de adentro, horizontales»…', lin.nombres.map((x) => x[0]));
  const pulsado = (n) => p.locator('[data-tal-panel] .tal-seg', { has: p.locator('button:text-is("' + n + '")') }).locator('button[aria-pressed="true"]').innerText();
  verifica((await pulsado('Toda la tabla')) === 'Toda la tabla', 'con una celda, «Dónde» es toda la tabla');
  await elegirCeldas(1, 0, 2, 1);
  await pliegue('Líneas');
  verifica((await pulsado('Toda la tabla')) === 'Celdas elegidas', 'con varias celdas elegidas, «Dónde» pasa solo a «Celdas elegidas»', await pulsado('Toda la tabla'));
  await por('', 'Toda la tabla');
  verifica((await pulsado('Toda la tabla')) === 'Toda la tabla', 'y se puede cambiar a mano');
  await pliegue('Celda');
  verifica((await p.evaluate(() => { const f = document.querySelector('[data-tal-panel] .tal-tabla-cuantas'); return f ? f.textContent : ''; })) === '4 celdas elegidas', '«4 celdas elegidas» va arriba del pliegue Celda');
  /* el tope solo se dice cerca */
  await poner({ type: 'doc', content: [par('Antes'), cuadro(36, 2), par('Despues')] });
  await enCelda(3, 0);
  verifica(/Puedes llegar a 40 filas y 40 columnas\./.test(await p.evaluate(() => document.querySelector('[data-tal-panel]').innerText)), 'con 36 filas (a 5 del tope) se dice «Puedes llegar a 40 filas y 40 columnas.»');
  /* borrar: al final, a la derecha */
  const fin = await p.evaluate(() => { const panel = document.querySelector('[data-tal-panel]'), b = panel.querySelector('.tal-junto .tal-accion--aviso'), pr = panel.getBoundingClientRect(), br = b.getBoundingClientRect(); const todos = [...panel.querySelectorAll('input, button, select, summary')].filter((x) => x.offsetParent); return { ultimo: todos[todos.length - 1] === b || todos[todos.length - 1].closest('.tal-junto') === b.closest('.tal-junto'), derecha: pr.right - br.right }; });
  verifica(fin.ultimo && fin.derecha < 30, 'el borrado de la tabla es el ultimo control, alineado a la derecha del panel', fin);
}

/* ===== H. La mesa y el PDF ===== */
async function pdfDe(html) {
  const q = await ctx.newPage();
  await q.goto(`${BASE}/es/legal/`).catch(() => {});
  await q.setContent(html.replace(/<script[\s\S]*?<\/script>/g, ''), { waitUntil: 'load' });
  await q.waitForTimeout(1500);
  const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true });
  await q.close();
  return pdf;
}
const MEDIR = `(sel) => {
  const f = [...document.querySelectorAll(sel)].find((e) => e.offsetWidth > 0), cs = getComputedStyle(f);
  const alto = parseFloat(cs.getPropertyValue('--alto')) || parseFloat(cs.columnHeight || cs.getPropertyValue('column-height')), salto = parseFloat(cs.rowGap) || 0;
  const r0 = f.getBoundingClientRect(), z = r0.width / f.offsetWidth, out = [];
  for (const tr of f.querySelectorAll('tr')) {
    const celda = tr.querySelector('td, th'), t = celda.textContent.trim().split(/\\s/)[0], r = tr.getBoundingClientRect(), top = (r.top - r0.top) / z, h = r.height / z;
    out.push({ t, top, h, hoja: Math.floor((top + 0.01) / (alto + salto)), fin: Math.floor((top + h - 0.01) / (alto + salto)), enc: celda.tagName === 'TH' });
  }
  return { alto, salto, filas: out };
}`;
if (SOLO.includes('H')) {
  for (const escala of ESCALAS) {
    console.log(`H. la mesa y el PDF (escala ${escala})`);
    await abrir(escala);
    const nota = { type: 'text', text: 'amor', marks: [{ type: 'definicion', attrs: { t: 'Ahavá', d: 'Amor que decide.' } }] };
    const filas = [fila(['Fila', 'Detalle', 'Valor'].map((x) => cel(x, { colwidth: [x === 'Detalle' ? 70 : 30] }, 'tableHeader')))];
    for (let i = 1; i < 40; i++) {
      const alta = i % 7 === 0, media = i % 3 === 0;
      const celdas = [cel(`R${i}`), { type: 'tableCell', attrs: i % 5 === 0 ? { bb: '1.5s#c9a227', br: '3d' } : {}, content: [par(alta ? 'Un texto largo para que la fila ocupe varios renglones dentro de la celda del medio, con su propio ancho. '.repeat(1) : media ? 'Dos renglones de texto que se parten' : 'Corto')].concat(i === 12 ? [{ type: 'paragraph', content: [nota] }] : []) }, cel(String(i * 10))];
      filas.push(fila(celdas, i % 4 === 0 ? { alto: 14 } : undefined));
    }
    await poner({ type: 'doc', content: [par('Antes de la tabla'), { type: 'table', attrs: { descripcion: 'Una tabla de prueba' }, content: filas }, par('Despues de la tabla'), par('Fin')] });
    /* unir celdas en el cuerpo: una de dos filas */
    await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor; const d = e.getJSON(); const t = d.content.find((n) => n.type === 'table'); t.content[20].content[2].attrs = { rowspan: 2 }; t.content[21].content.pop(); e.commands.setContent(d, { emitUpdate: true }); });
    await esperar(1500);
    const mesa = await p.evaluate(`(${MEDIR})('.tal-fondo .flujo')`);
    const hojasMesa = [...new Set(mesa.filas.map((x) => x.hoja))];
    verifica(mesa.filas.length === 40 && hojasMesa.length >= 3, 'la mesa pone la tabla en varias hojas', { filas: mesa.filas.length, hojas: hojasMesa });
    verifica(mesa.filas.every((x) => x.hoja === x.fin), 'ninguna fila se parte entre dos hojas (mesa)', mesa.filas.filter((x) => x.hoja !== x.fin).map((x) => x.t));
    if (SHOTS && escala === 1) await p.screenshot({ path: `${SHOTS}/t-h1-mesa.png` });
    /* la hoja de impresion */
    await p.locator('[data-tal-imprimir]').click();
    const marco = async () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
    let f = null;
    for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = await marco(); }
    await esperar(4000);
    f = await marco();
    const info = await f.evaluate(() => ({
      thead: document.querySelectorAll('.flujo-pdf thead').length, ths: [...document.querySelectorAll('.flujo-pdf thead th')].map((x) => x.getAttribute('scope')), tbodyFilas: document.querySelectorAll('.flujo-pdf tbody tr').length,
      aria: (document.querySelector('.flujo-pdf table > caption') || {}).textContent, colspan: !!document.querySelector('.flujo-pdf td[rowspan="2"]'),
      nota: [...document.querySelectorAll('.flujo-pdf td a')].map((a) => a.getAttribute('href')).filter((h) => /\/nota\//.test(h)).length, estilosMalos: [...document.querySelectorAll('.flujo-pdf table, .flujo-pdf table *')].filter((n) => /url\(|expression|javascript/i.test(n.getAttribute('style') || '')).length
    }));
    verifica(info.thead === 1 && info.ths.join() === 'col,col,col' && info.tbodyFilas === 39, 'el PDF: la fila de encabezado va en un thead con scope=col y el resto en el tbody', info);
    verifica(info.aria === 'Una tabla de prueba' && info.colspan && info.nota === 1 && info.estilosMalos === 0, 'el PDF: nombre de la tabla, celda unida y la nota como enlace /nota/', info);
    let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
    const pdf = await pdfDe(html);
    if (SHOTS && escala === 1) writeFileSync(`${SHOTS}/tablas.pdf`, pdf);
    const pdfjs = await import(process.env.PDFJS || 'pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true, verbosity: 0 }).promise;
    const hojas = [], pos = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i), tc = await pg.getTextContent(), alto = pg.getViewport({ scale: 1 }).height;
      hojas.push(tc.items.map((x) => x.str.trim()).filter(Boolean));
      for (const it of tc.items) { const s = it.str.trim(); if (/^R[0-9]+$/.test(s)) pos.push({ t: s, hoja: i - 1, y: ((alto - it.transform[5]) * 96) / 72 }); }
    }
    const primera = hojas.findIndex((h) => h.includes('R1')), h0 = mesa.filas.find((x) => x.t === 'R1').hoja;
    const otra = mesa.filas.filter((x) => /^R[0-9]+$/.test(x.t)).filter((x) => hojas.findIndex((h) => h.includes(x.t)) - primera !== x.hoja - h0).map((x) => x.t);
    verifica(otra.length === 0, 'cada fila cae en la MISMA hoja del PDF que en la mesa', otra);
    const conTabla = hojas.map((h, i) => (h.includes('Detalle') ? i : -1)).filter((i) => i >= 0);
    verifica(conTabla.length === hojasMesa.length && conTabla[0] === primera, 'el encabezado se repite arriba de cada hoja con tabla en el PDF', { pdf: conTabla, mesa: hojasMesa });
    verifica(!hojas.slice(primera).some((h) => h.includes('Fila') && !h.includes('Detalle')), 'sin un encabezado a medias');
    /* la distancia de cada fila al comienzo de su hoja: igual en la mesa y en el PDF */
    const pitch = mesa.alto + mesa.salto, desv = [];
    for (const m of mesa.filas) { const q = pos.find((x) => x.t === m.t && x.hoja - primera === m.hoja - h0); if (q) desv.push(q.y - (m.top - m.hoja * pitch)); }
    const spread = Math.max(...desv) - Math.min(...desv);
    verifica(desv.length >= 38 && spread <= 1.6, `la altura de cada fila dentro de su hoja es la misma en la mesa y en el PDF (${desv.length} filas, diferencia ${spread.toFixed(2)} px)`, { n: desv.length, spread });
    await ctx.pages().find((x) => x !== p) ?.close();
  }
}

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`); fallos.forEach((x) => console.log('  MAL:', x));
process.exit(fallos.length ? 1 : 0);
