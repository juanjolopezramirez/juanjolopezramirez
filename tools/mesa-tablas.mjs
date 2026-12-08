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
   H. La mesa y el PDF: cada fila en la misma hoja, el encabezado repetido, ninguna fila partida, con unir celdas, imagen y nota, a dos escalas.
   T. Un boton en una celda va a donde se le manda (izquierda, centro, derecha): en la mesa, al guardar y volver, y en la hoja de impresion; y el texto de las celdas con la cinta.
   U. El boton sigue a su celda centrada o a la derecha (si no tiene lugar propio), y los botones de alinear de la cinta mandan al boton elegido: en una celda, fuera de ella, con una seleccion de nodo; un paso de Ctrl+Z, guardar y volver, y la hoja de impresion. */
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '', SOLO = (process.env.SOLO || 'ABCDEFGHIJKLMNOPQRSTU').toUpperCase();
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
/* El cursor del puntero en (x, y): lo pone el borde de la celda (editor) o la tira visible (TiradoresTabla.js): da lo mismo */
const cursorEn = (x, y) => p.evaluate(([px, py]) => { const e = document.elementFromPoint(px, py), c = e ? getComputedStyle(e).cursor : ''; return c === 'col-resize' ? 'col' : c === 'row-resize' ? 'fila' : c === 'nwse-resize' ? 'esquina' : ''; }, [x, y]);
const cerca = (a, b, t = 1.5) => Math.abs(a - b) <= t;

const par = (t) => ({ type: 'paragraph', content: t === undefined ? undefined : [{ type: 'text', text: t }] });
const cel = (t, a = {}, tipo = 'tableCell') => ({ type: tipo, attrs: a, content: [par(t)] });
const fila = (cs, a) => ({ type: 'tableRow', ...(a ? { attrs: a } : {}), content: cs });
const cuadro = (f, c, extra = {}) => ({ type: 'table', attrs: extra, content: Array.from({ length: f }, (_, r) => fila(Array.from({ length: c }, (_, k) => cel(`${r}${k}`, { colwidth: [30] }, r === 0 ? 'tableHeader' : 'tableCell')))) });

let especial = false;
/* `extra`: opciones del contexto (hasTouch para el tacto); el contexto especial no se reutiliza en la siguiente parte */
async function abrir(escala = 1, extra = null) {
  if (escala !== 1 || !p.url().includes('demo') || extra || especial) {
    await ctx.close();
    especial = !!extra;
    ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: escala, ...(extra || {}) });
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
/* Los campos del panel de la tabla llevan su columna o su fila en el nombre («Ancho de la columna 2 (mm)»): se buscan por lo que va antes del parentesis */
const campo = (etiqueta) => p.locator(`[data-tal-panel] input[aria-label^="${etiqueta.replace(/ \(.*\)$/, '')}"]`).first();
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
  const cajaMm = await p.evaluate(() => Math.floor(document.querySelector('.tal-fondo .flujo').offsetWidth * 25.4 / 96 * 10 + 1e-6) / 10);
  const w9 = t.content[1].content[1].attrs.colwidth[0];
  verifica(cerca(w9, cajaMm - 8, 0.05) && t.content[1].content[0].attrs.colwidth[0] === 4 && t.content[1].content[2].attrs.colwidth[0] === 4, 'uno muy grande se acota a lo que cabe en la hoja (las otras en 4 mm): lo guardado es lo dibujado', { w9, cajaMm });
  const caja = await p.evaluate(() => { const f = document.querySelector('.tal-fondo .flujo'), tb = f.querySelector('table'); return { caja: f.offsetWidth, tabla: tb.offsetWidth }; });
  verifica(caja.tabla <= caja.caja + 1 && Math.abs(caja.tabla * 25.4 / 96 - t.content[1].content.reduce((s, c) => s + c.attrs.colwidth[0], 0)) < 0.6, 'la tabla llena la caja del texto sin pasarse y mide lo que suman sus columnas', caja);
  verifica(/Ajustado a/.test(await p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent)), 'y se dice a cuanto quedo', await p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent));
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
  await escribir('Ancho de la columna (mm)', 38);
  t = await tabla0();
  verifica(t.content[2].content[2].attrs.colwidth[0] === 38 && t.content[2].content[0].attrs.colwidth[0] === 40 && t.content[2].content[1].attrs.colwidth[0] === 30, 'y escribir ahi cambia la columna del cursor, no la de antes', t.content[2].content.map((c) => c.attrs.colwidth));
  /* arrastrar el borde de una columna */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 3), par('Despues')] });
  const w0 = (await tabla0()).content[1].content[0].attrs.colwidth[0];
  const c = await p.locator('.tal-fondo .flujo table tr').nth(1).locator('td').nth(0).boundingBox();
  await p.mouse.move(c.x + c.width - 1, c.y + 10);
  await esperar(200);
  verifica(await cursorEn(c.x + c.width - 1, c.y + 10) === 'col', 'cerca del borde el cursor es de columna');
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
  verifica(await cursorEn(f1.x + 20, f1.y + f1.height - 1) === 'fila', 'cerca del borde de abajo el cursor es de fila');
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
  /* 4 columnas de 30 mm miden mas que la hoja: al escribir 50 las demas ceden para que todo quepa, y lo escrito se queda tal cual */
  verifica(unida.attrs.colspan === 2 && unida.attrs.colwidth[1] === 50 && unida.attrs.colwidth[0] < 30, 'el campo del panel mide la ultima columna de la celda unida', unida.attrs.colwidth);
  const antesUnida = unida.attrs.colwidth;
  const cu = await p.locator('.tal-fondo .flujo table tr').nth(1).locator('td').nth(1).boundingBox();
  await p.mouse.move(cu.x + cu.width - 1, cu.y + 10); await esperar(200);
  await p.mouse.down(); await p.mouse.move(cu.x + cu.width + 30, cu.y + 10, { steps: 6 });
  /* Escape cancela el arrastre */
  await p.keyboard.press('Escape'); await p.mouse.up(); await esperar(500);
  const tras = (await tabla0()).content[1].content[1].attrs.colwidth;
  verifica(JSON.stringify(tras) === JSON.stringify(antesUnida), 'Escape cancela el arrastre: nada cambia', tras);
  await p.mouse.move(cu.x + cu.width - 1, cu.y + 10); await esperar(200);
  await p.mouse.down(); await p.mouse.move(cu.x + cu.width + 30, cu.y + 10, { steps: 6 }); await p.mouse.up(); await esperar(500);
  const arr = (await tabla0()).content[1].content[1].attrs.colwidth;
  verifica(arr[0] === antesUnida[0] && arr[1] > 55, 'el arrastre del borde de la celda unida mide la misma columna (la ultima)', arr);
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
  const bots = await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] .tal-tabla-acciones:not(.tal-tabla-acciones--tres) .tal-tabla-boton')].map((b) => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { t: b.textContent.trim(), n: b.getAttribute('aria-label'), h: Math.round(r.height), una: b.scrollHeight <= b.clientHeight + 1, pad: parseFloat(cs.paddingTop), fuente: cs.fontSize }; }));
  verifica(bots.length >= 8 && bots.every((b) => b.una && b.h <= 36 && b.pad >= 4 && b.fuente === '12px'), 'los botones de filas y columnas caben en un renglon, con 4 px de aire arriba y abajo y letra de 12 px', bots);
  verifica(['Fila', 'Fila', 'Columna', 'Columna', 'Fila', 'Columna', 'Unir', 'Dividir'].join() === bots.slice(0, 8).map((b) => b.t).join(), 'dicen «Fila», «Columna», «Unir» y «Dividir» a la vista', bots.map((b) => b.t));
  verifica(bots.slice(0, 4).map((b) => b.n).join('|') === 'Agregar fila arriba|Agregar fila abajo|Agregar columna a la izquierda|Agregar columna a la derecha' && bots.every((b) => b.n.toLowerCase().includes(b.t.toLowerCase())), 'su nombre entero («Agregar fila arriba») contiene lo que se ve (WCAG 2.5.3)', bots.map((b) => b.n));
  verifica(await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] [data-tal-panel] .tal-rotulo, [data-tal-panel] .tal-rotulo')].map((x) => x.textContent).filter((x) => x === 'Agregar' || x === 'Quitar').join()) === 'Agregar,Quitar', 'con sus dos titulos «Agregar» y «Quitar»');
  verifica(!/Puedes llegar a 40/.test(todo), 'la linea del tope no sale con una tabla de 3 × 3');
  await pliegue('Medidas');
  const med = await p.evaluate(() => ({ prefijos: [...document.querySelectorAll('[data-tal-panel] .tal-tabla-campo > span')].map((x) => x.textContent), ph: [...document.querySelectorAll('[data-tal-panel] .tal-tabla-campo input')].map((i) => [i.value, i.placeholder]), ayuda: [...document.querySelectorAll('[data-tal-panel] .tal-ayuda')].map((x) => x.textContent) }));
  verifica(med.prefijos.slice(0, 4).join() === 'Columna,Fila,Aire,Tabla' && med.ph[1][0] === '' && med.ph[1][1] === 'Auto', 'los campos de medidas dicen Columna, Fila, Aire y Tabla, y un alto de 0 se ve vacio con «Auto»', med);
  verifica(med.ayuda.includes('Doble clic en un borde: la columna se ajusta a su texto.'), 'y hay una linea de ayuda de las medidas');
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

/* ===== K. Arrastrar el borde de una tabla de ancho completo, con el mouse de verdad (zoom 70, 100, 150 y 170 %, panel abierto) ===== */
async function tablaLlenaEnMesa(c = 3, f = 3) {
  await poner({ type: 'doc', content: [par('Texto de antes'), par()] });
  await p.locator('.tal-fondo .flujo p').last().click();
  await menuTabla();
  await p.locator(`.tal-rejilla__celda[data-c="${c}"][data-f="${f}"]`).click();
  await esperar(900);
}
const zoomActual = () => p.evaluate(() => parseInt(document.querySelector('[data-z-valor]').textContent, 10));
async function zoomA(pct) {
  for (let i = 0; i < 20 && (await zoomActual()) !== pct; i++) { await p.locator((await zoomActual()) < pct ? '[data-z-mas]' : '[data-z-menos]').click(); await esperar(120); }
  await esperar(500);
  return (await zoomActual()) === pct;
}
/* La fila `fila` (1 por omision: la primera de datos) en pixeles de la pantalla, y la tabla entera */
const geometria = (fila = 1) => p.evaluate((fi) => {
  const f = document.querySelector('.tal-fondo .flujo'), tb = f.querySelector('table'), z = tb.getBoundingClientRect().width / tb.offsetWidth, t = tb.getBoundingClientRect();
  const celdas = [...tb.querySelectorAll('tr')[fi].children].map((c) => { const r = c.getBoundingClientRect(); return { x: r.x, r: r.right, y: r.y, h: r.height, w: r.width }; });
  return { z, celdas, tabla: { x: t.x, r: t.right, y: t.y, w: t.width, h: t.height }, caja: f.offsetWidth * z, cajaMm: Math.floor(f.offsetWidth * 25.4 / 96 * 10 + 1e-6) / 10 };
}, fila);
const anchosGuardados = async () => ((await tabla0()).content[1].content.map((c) => c.attrs.colwidth[0]));
const sumar = (a) => Math.round(a.reduce((s, x) => s + x, 0) * 10) / 10;
const mmDe = (px, z) => (px / z) * 25.4 / 96;
const dicho = () => p.evaluate(() => document.querySelector('[data-tal-dicho]').textContent);
const campoNum = async (e) => parseFloat((await campo(e).inputValue()).replace(',', '.'));
/* Apretar en (x, y), arrastrar (dx, dy) y NO soltar */
async function apretarYMover(x, y, dx, dy = 0, pasos = 8) {
  await p.mouse.move(x, y, { steps: 3 }); await esperar(150);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: pasos });
  await esperar(150);
}

if (SOLO.includes('K')) {
  for (const pct of [70, 100, 150, 170]) {
    console.log(`K. arrastrar con el mouse de verdad, zoom ${pct} %`);
    await abrir();
    await tablaLlenaEnMesa();
    verifica(await zoomA(pct), `el zoom llega a ${pct} %`);
    await enCelda(1, 0);
    await pliegue('Medidas');
    const g0 = await geometria(), antes = await anchosGuardados(), D = 40;
    verifica(cerca(sumar(antes), g0.cajaMm, 0.4) && cerca(g0.tabla.w, g0.caja, 1.5), 'la tabla de «Tabla ▾» nace llena: lo guardado suma la caja y se dibuja de lado a lado', { antes, g0: g0.tabla.w, caja: g0.caja });
    /* el borde de adentro entre la columna 1 y la 2: lo que avanza el mouse es lo que avanza el borde */
    const y = g0.celdas[0].y + g0.celdas[0].h / 2, x = g0.celdas[0].r - 2;
    await p.mouse.move(x, y, { steps: 3 }); await esperar(200);
    verifica(await cursorEn(x, y) === 'col', 'a 2 px del borde el cursor es de columna');
    await apretarYMover(x, y, D);
    const g1 = await geometria();
    verifica(cerca(g1.celdas[0].r - g0.celdas[0].r, D, 1.2), `en vivo el borde avanza lo que el mouse (${D} px)`, g1.celdas[0].r - g0.celdas[0].r);
    verifica(cerca(g1.tabla.w, g0.tabla.w, 1), 'la tabla entera no cambia de ancho (lo que gana una columna lo pierde su vecina)', [g1.tabla.w, g0.tabla.w]);
    verifica(cerca(g1.celdas[1].w - g0.celdas[1].w, -D, 1.2), 'la vecina pierde lo mismo', g1.celdas[1].w - g0.celdas[1].w);
    verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antes), 'el documento no cambia hasta soltar');
    await p.mouse.up(); await esperar(700);
    const despues = await anchosGuardados(), g2 = await geometria();
    verifica(cerca(sumar(despues), sumar(antes), 0.15), 'al soltar, lo guardado suma lo mismo', { antes, despues });
    verifica(cerca(despues[0] - antes[0], mmDe(D, g0.z), 0.25), `la columna creció lo arrastrado (${D} px de pantalla = ${mmDe(D, g0.z).toFixed(1)} mm de hoja)`, { antes, despues });
    verifica(cerca(mmDe(g2.celdas[0].w, g2.z), despues[0], 0.3) && cerca(mmDe(g2.celdas[1].w, g2.z), despues[1], 0.3), 'lo guardado es lo dibujado', { despues, dibujado: g2.celdas.map((c) => mmDe(c.w, g2.z)) });
    verifica(cerca(await campoNum('Ancho de la columna (mm)'), despues[0], 0.06), 'y el panel dice lo mismo que se ve', await campoNum('Ancho de la columna (mm)'));
    verifica(/Columna 1: [0-9,]+ mm/.test(await dicho()), 'se dice lo que quedo', await dicho());
    await deshacer();
    verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antes), 'un solo «Deshacer» la devuelve');
    /* el borde derecho de la ultima columna: solo ella cambia y la tabla se achica; hacia afuera no pasa de la caja */
    const g3 = await geometria(), c2 = g3.celdas[2], alcanzable = await p.evaluate(([px, py]) => { const e = document.elementFromPoint(px, py); return !!e && !!e.closest('.tal-fondo .flujo table, .tal-tira'); }, [c2.r - 2, c2.y + c2.h / 2]);
    if (alcanzable) {
      const yy = c2.y + c2.h / 2;
      await apretarYMover(c2.r - 2, yy, -60);
      const g4 = await geometria();
      verifica(cerca(g3.tabla.r - g4.tabla.r, 60, 1.2) && cerca(g4.celdas[0].w, g3.celdas[0].w, 1) && cerca(g4.celdas[1].w, g3.celdas[1].w, 1), 'el borde derecho se achica lo que el mouse y solo cambia la ultima columna', { tabla: g3.tabla.r - g4.tabla.r });
      await p.mouse.up(); await esperar(700);
      const a2 = await anchosGuardados();
      verifica(cerca(a2[0], antes[0], 0.05) && cerca(a2[1], antes[1], 0.05) && cerca(a2[2], antes[2] - mmDe(60, g0.z), 0.25), 'lo guardado: las otras no se tocan', { a2, antes });
      const g5 = await geometria(), c2b = g5.celdas[2];
      await apretarYMover(c2b.r - 2, yy, 25);
      const g6 = await geometria();
      verifica(cerca(g6.tabla.r - g5.tabla.r, 25, 1.2), 'y hacia afuera crece lo que el mouse, mientras quepa', g6.tabla.r - g5.tabla.r);
      await p.mouse.move(c2b.r - 2 + 400, yy, { steps: 6 }); await esperar(150);
      const g7 = await geometria();
      verifica(g7.tabla.w <= g7.caja + 1 && cerca(g7.tabla.w, g7.caja, 1.5), 'pero no pasa de la caja del texto: ahi se queda', { w: g7.tabla.w, caja: g7.caja });
      await p.mouse.up(); await esperar(700);
      verifica(sumar(await anchosGuardados()) <= g0.cajaMm + 1e-6, 'y lo guardado tampoco', await anchosGuardados());
      await deshacer(); await deshacer();
      verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antes), 'dos «Deshacer» (uno por arrastre) la devuelven');
    } else console.log(`  (el borde derecho queda bajo el panel a ${pct} %: lo cubre la parte L, con las tiras y el margen)`);
    /* Escape cancela */
    const g8 = await geometria(), c0 = g8.celdas[0];
    await apretarYMover(c0.r - 2, c0.y + c0.h / 2, 30);
    await p.keyboard.press('Escape'); await p.mouse.up(); await esperar(500);
    const g9 = await geometria();
    verifica(cerca(g9.celdas[0].r, g8.celdas[0].r, 1) && JSON.stringify(await anchosGuardados()) === JSON.stringify(antes), 'Escape cancela el arrastre y la tabla vuelve a lo que era');
  }
  /* una tabla de antes, mas ancha que la hoja: se dibujaba achicada y el borde no seguia al mouse */
  console.log('K. una tabla de antes, mas ancha que la hoja');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), cuadro(3, 6).content ? { type: 'table', attrs: {}, content: cuadro(3, 6).content.map((fi) => fila(fi.content.map((c) => ({ ...c, attrs: { colwidth: [40] } })))) } : par(), par('Despues')] });
  await enCelda(1, 0);
  const v0 = await geometria(), vAntes = await anchosGuardados();
  verifica(sumar(vAntes) === 240 && v0.tabla.w <= v0.caja + 1, 'la tabla de antes guarda 240 mm y se dibuja achicada a la caja', { suma: sumar(vAntes), w: v0.tabla.w });
  await apretarYMover(v0.celdas[1].r - 2, v0.celdas[1].y + v0.celdas[1].h / 2, 30);
  const v1 = await geometria();
  verifica(cerca(v1.celdas[1].r - v0.celdas[1].r, 30, 1.2), 'el borde sigue al mouse a pesar de que la tabla estaba achicada (antes avanzaba 35 de 60)', v1.celdas[1].r - v0.celdas[1].r);
  await p.mouse.up(); await esperar(700);
  const vDespues = await anchosGuardados(), v2 = await geometria();
  verifica(sumar(vDespues) <= v0.cajaMm + 1e-6 && cerca(mmDe(v2.celdas[1].w, v2.z), vDespues[1], 0.3), 'la primera edicion la deja guardada como se ve: ya cabe en la caja', { vDespues });
  await deshacer();
  verifica(sumar(await anchosGuardados()) === 240, 'y un solo «Deshacer» devuelve los 240 mm');
}

/* ===== L. Los tiradores visibles: tiras de 10 px a cualquier zoom, el panel que se desvanece, la guia en vivo, el tacto y la tabla de dos paginas ===== */
const tiras = () => p.evaluate(() => [...document.querySelectorAll('.tal-tira')].map((e) => { const r = e.getBoundingClientRect(); return { tipo: e.dataset.tipo, indice: Number(e.dataset.indice), x: r.x, y: r.y, w: r.width, h: r.height, bajo: e.classList.contains('tal-tira--bajo'), pastilla: e.classList.contains('tal-tira--pastilla') }; }));
const panelCaja = () => p.evaluate(() => { const e = document.querySelector('[data-tal-panel]'); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, opacidad: Number(getComputedStyle(e).opacity), oculto: e.hidden }; });
const guia = () => p.evaluate(() => { const g = document.querySelector('.tal-guia'); return g && !g.hidden ? g.textContent : null; });
const tipoTira = () => p.evaluate(() => document.querySelector('.tal-mesa').dataset.tablaTira || '');
const enRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

if (SOLO.includes('L')) {
  for (const pct of [70, 100, 150, 170]) {
    console.log(`L. tiradores, zoom ${pct} %`);
    await abrir();
    await tablaLlenaEnMesa();
    await zoomA(pct);
    await enCelda(1, 0);
    await pliegue('Medidas');
    const g0 = await geometria(), antes = await anchosGuardados();
    const c0 = g0.celdas[0], c2 = g0.celdas[2], yMed = c0.y + c0.h / 2, panelAntes = await panelCaja();
    if (pct >= 150) verifica(g0.tabla.r < panelAntes.x - 4, 'al tocar la tabla la hoja se desplaza sola: el borde derecho queda fuera de debajo del panel', { r: g0.tabla.r, panel: panelAntes.x });
    /* sin tocar la tabla, con el cursor adentro, ya hay tiradores; con el puntero en el papel de afuera, tambien (el cursor sigue en la tabla) */
    await p.mouse.move(c0.x + 20, yMed, { steps: 4 }); await esperar(300);
    const t1 = await tiras();
    const cols = t1.filter((t) => t.tipo === 'col' && !t.bajo), filas = t1.filter((t) => t.tipo === 'fila' && !t.bajo);
    verifica(cols.length >= 2 && filas.length >= 3 && t1.some((t) => t.tipo === 'esquina'), `hay tiras de columna, de fila y la esquina (${t1.length})`, t1.length);
    verifica(cols.every((t) => cerca(t.w, 10, 0.6)) && filas.every((t) => t.h >= 8 && t.h <= 10.6), 'las tiras miden 10 px de pantalla (una fila baja, el 40 % de su alto), sin importar el zoom', { cols: cols.map((t) => t.w), filas: filas.map((t) => t.h) });
    /* el panel y las tiras: lo que cae bajo el panel no se dibuja encima */
    const panel = await panelCaja();
    verifica(!t1.some((t) => !t.bajo && t.tipo !== 'fila' && enRect(panel, t.x + t.w / 2, t.y + t.h / 2) && t.tipo === 'col'), 'ninguna tira de columna se dibuja encima del panel');
    /* el borde derecho: alcanzable con el mouse de verdad, este o no bajo el panel */
    const xDer = c2.r, bajoPanel = enRect(panel, xDer, yMed);
    await p.mouse.move(xDer, yMed, { steps: 6 }); await esperar(450);
    const fade = await panelCaja();
    if (bajoPanel) verifica(fade.opacidad < 0.35 && (await tipoTira()) === 'col', 'el borde derecho esta bajo el panel: al pasar el puntero el panel se desvanece', { fade: fade.opacidad, tipo: await tipoTira() });
    else verifica(fade.opacidad > 0.9 && (await tipoTira()) === '', 'el borde derecho no esta bajo el panel: el panel no se mueve', { fade: fade.opacidad });
    await p.mouse.down();
    await p.mouse.move(xDer - 40, yMed, { steps: 8 }); await esperar(150);
    const g1 = await geometria();
    verifica(cerca(g0.tabla.r - g1.tabla.r, 40, 1.4) && cerca(g1.celdas[0].w, g0.celdas[0].w, 1) && cerca(g1.celdas[1].w, g0.celdas[1].w, 1), `el borde derecho se arrastra desde el mouse y sigue lo que este avanza (40 px), a ${pct} %`, { delta: g0.tabla.r - g1.tabla.r });
    const gu = await guia(), anchoUltima = mmDe(g1.celdas[2].w, g1.z);
    verifica(!!gu && /^[0-9]+(,[0-9])? mm$/.test(gu) && cerca(parseFloat(gu.replace(',', '.')), anchoUltima, 0.15), 'mientras se arrastra, la guia dice los mm de la columna (los de la pantalla)', { gu, anchoUltima });
    await p.mouse.up(); await esperar(700);
    const a2 = await anchosGuardados();
    verifica(cerca(a2[0], antes[0], 0.05) && cerca(a2[1], antes[1], 0.05) && cerca(a2[2], antes[2] - mmDe(40, g0.z), 0.3) && (await guia()) === null, 'al soltar: solo cambia la ultima columna y la guia se va', { antes, a2 });
    verifica(/Columna 3: [0-9,]+ mm/.test(await dicho()), 'se dice lo que quedo', await dicho());
    await p.mouse.move(g0.tabla.x - 30, g0.tabla.y + 200, { steps: 4 }); await esperar(500);
    verifica((await panelCaja()).opacidad > 0.9 && (await tipoTira()) === '', 'al irse el puntero el panel vuelve');
    await deshacer();
    verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antes), 'un solo «Deshacer»');
    /* el margen: la hoja se puede desplazar hacia la izquierda, fuera de debajo del panel */
    const sc = await p.evaluate(() => { const f = document.querySelector('.tal-fondo'); const max = f.scrollWidth - f.clientWidth; return { max, escrito: f.hasAttribute('data-tabla-panel') }; });
    const paginaDer = await p.evaluate(() => document.querySelector('.tal-lienzo-caja').getBoundingClientRect().right), panelX = (await panelCaja()).x;
    verifica(sc.escrito && (sc.max > 20 || paginaDer < panelX - 4), 'con el panel puesto hay margen para desplazar la hoja a la izquierda (o la hoja ni toca el panel)', { sc, paginaDer, panelX });
    await p.evaluate(() => { document.querySelector('.tal-fondo').scrollLeft = 0; }); await esperar(300);
    const antesScroll = (await geometria()).tabla.r;
    await p.evaluate(() => { const f = document.querySelector('.tal-fondo'); f.scrollLeft = f.scrollWidth; });
    await esperar(500);
    const g3 = await geometria(), p2 = await panelCaja();
    verifica((sc.max <= 20 || g3.tabla.r < antesScroll - 10) && (pct < 150 || g3.tabla.r < p2.x - 4), 'desplazada la hoja, el borde derecho queda fuera de debajo del panel (a zoom grande)', { antes: antesScroll, despues: g3.tabla.r, panelX: p2.x });
    /* una celda, el clic sin arrastrar: pone el cursor y no cambia nada */
    await p.evaluate(() => { const f = document.querySelector('.tal-fondo'); f.scrollLeft = 0; });
    await esperar(300);
    const g4 = await geometria(), t4 = (await tiras()).find((t) => t.tipo === 'col' && t.indice === 0 && !t.bajo), jSolo = JSON.stringify(await json());
    await p.mouse.click(t4.x + t4.w / 2, g4.celdas[0].y + g4.celdas[0].h / 2 + 3); await esperar(400);
    const celdaCursor = await p.evaluate(() => { const s = getSelection(), n = s && s.anchorNode, c = n && (n.nodeType === 1 ? n : n.parentElement).closest('td, th'); return c ? { col: c.cellIndex, fila: c.parentElement.rowIndex } : null; });
    verifica(celdaCursor && celdaCursor.col === 0 && celdaCursor.fila === 1 && JSON.stringify(await json()) === jSolo, 'un clic sin arrastrar en una tira pone el cursor en la celda de al lado y no cambia el documento', celdaCursor);
  }

  /* el alto de la fila: «Mas bajo no» */
  console.log('L. el alto de una fila y lo que pide su texto');
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 0);
  const f0 = await geometria(), ft = (await tiras()).find((t) => t.tipo === 'fila' && t.indice === 1 && !t.bajo);
  await apretarYMover(f0.celdas[0].x + 30, ft.y + ft.h / 2, 0, 30);
  const f1 = await geometria();
  verifica(cerca(f1.celdas[0].h - f0.celdas[0].h, 30, 1.5), 'el borde de abajo de una fila sigue al mouse', f1.celdas[0].h - f0.celdas[0].h);
  verifica(/^[0-9]+(,[0-9])? mm$/.test((await guia()) || ''), 'y la guia dice los mm', await guia());
  await p.mouse.up(); await esperar(600);
  const alto1 = (await tabla0()).content[1].attrs.alto;
  verifica(cerca(alto1, mmDe(f1.celdas[0].h, f1.z), 0.4), 'se guarda el alto', alto1);
  verifica(/Fila 2: [0-9,]+ mm/.test(await dicho()), 'y se dice', await dicho());
  const f2 = await geometria(), ft2 = (await tiras()).find((t) => t.tipo === 'fila' && t.indice === 1 && !t.bajo);
  await apretarYMover(f2.celdas[0].x + 30, ft2.y + ft2.h / 2, 0, -200, 10);
  const f3 = await geometria();
  verifica(/Más bajo no: lo pide el texto/.test(await dicho()), 'arrastrar la fila mas abajo de lo que pide su texto lo dice: «Más bajo no: lo pide el texto.»', await dicho());
  verifica(/lo pide el texto/.test((await guia()) || ''), 'y la guia tambien', await guia());
  await p.mouse.up(); await esperar(600);
  verifica(!(await tabla0()).content[1].attrs.alto, 'la fila vuelve a «Auto» (el alto de su texto)', (await tabla0()).content[1].attrs);
  verifica(f3.celdas[0].h > 20 && f3.celdas[0].h < f2.celdas[0].h, 'y no se corta el texto: la fila mide lo que pide', [f3.celdas[0].h, f2.celdas[0].h]);
  await deshacer();
  verifica(cerca((await tabla0()).content[1].attrs.alto, alto1, 0.01), 'un solo «Deshacer» devuelve el alto de antes');

  /* una tabla de dos paginas */
  console.log('L. una tabla de dos paginas');
  await abrir();
  const filas40 = [fila([0, 1, 2].map((c) => cel(`C${c}`, { colwidth: [37] }, 'tableHeader')))];
  for (let r = 1; r < 40; r++) filas40.push(fila([0, 1, 2].map((c) => cel(`R${r}C${c}`, { colwidth: [37] }))));
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: filas40 }, par('Despues')] });
  await enCelda(1, 0);
  await p.mouse.move(400, 500); await esperar(200);
  const frag = await p.evaluate(() => [...document.querySelector('.tal-fondo .flujo table').getClientRects()].map((r) => ({ y: r.top, h: r.height })));
  verifica(frag.length >= 3, `la tabla se parte en ${frag.length} paginas`, frag);
  const mouseSobre = async () => { const t = await p.evaluate(() => document.querySelector('.tal-fondo .flujo table').getBoundingClientRect()); await p.mouse.move(t.x + 30, t.y + 40, { steps: 3 }); await esperar(300); };
  await mouseSobre();
  const t2p = (await tiras()).filter((t) => t.tipo === 'col' && t.indice === 0 && !t.bajo);
  verifica(t2p.length === frag.length, 'hay una tira de la columna 1 en cada pagina de la tabla', { tiras: t2p.length, paginas: frag.length });
  verifica(t2p.every((t, i) => cerca(t.y, frag[i].y, 1.5) && cerca(t.h, frag[i].h, 1.5)), 'y cada una mide lo que la tabla mide en su pagina', t2p.map((t) => [t.y, t.h]));
  const encabezados = (await tiras()).filter((t) => t.tipo === 'fila' && t.indice === 0);
  verifica(encabezados.length === frag.length, 'el encabezado repetido tiene su tira de fila en cada pagina', encabezados.length);
  /* arrastrar el borde en la segunda pagina: cambia toda la columna */
  await p.evaluate((y) => { const f = document.querySelector('.tal-fondo'); f.scrollTop = f.scrollTop + y - 250; }, frag[1].y);
  await esperar(500);
  const tf = await p.evaluate(() => { const r = document.querySelector('.tal-fondo').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  const tiras2 = (await tiras()).filter((t) => t.tipo === 'col' && t.indice === 0 && !t.bajo && t.y + t.h > tf.top + 80 && t.y < tf.bottom - 80);
  verifica(tiras2.length >= 1, 'a la vista esta una tira de la segunda pagina', tiras2.length);
  const tr2 = tiras2[0], yy = Math.max(tr2.y, tf.top) + 90, xx = tr2.x + tr2.w / 2;
  const w1 = await p.evaluate(() => [...document.querySelectorAll('.tal-fondo .flujo table tr')].map((tr) => tr.children[0].getBoundingClientRect().width));
  await p.mouse.move(xx, yy, { steps: 4 }); await esperar(200);
  await p.mouse.down(); await p.mouse.move(xx + 30, yy, { steps: 6 }); await p.mouse.up(); await esperar(700);
  const w2 = await p.evaluate(() => [...document.querySelectorAll('.tal-fondo .flujo table tr')].map((tr) => tr.children[0].getBoundingClientRect().width));
  verifica(w2.every((w, i) => cerca(w - w1[i], 30, 1.5)), 'el borde arrastrado en la segunda pagina cambia la columna en todas las filas de todas las paginas', w2.slice(0, 3).map((w, i) => w - w1[i]));
  const sumas = await p.evaluate(() => [...document.querySelectorAll('.tal-fondo .flujo table tr')].slice(0, 3).map((tr) => [...tr.children].reduce((s, c) => s + c.getBoundingClientRect().width, 0)));
  verifica(sumas.every((s) => cerca(s, sumas[0], 1)), 'y la tabla no cambia de ancho');
  await deshacer();

  /* el tacto: las tiras de 20 px y el arrastre con el dedo (eventos de tacto de verdad por CDP) */
  console.log('L. el tacto (CDP)');
  /* El Taller en un celular (el dedo como puntero principal) es solo para leer; el tacto vale en un aparato con mouse y pantalla tactil: se abre y se arma la tabla con el mouse y luego se prende el tacto por CDP */
  await abrir();
  await tablaLlenaEnMesa();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const toque = async (tipo, x, y) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: tipo === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const g5 = await geometria(), cc = g5.celdas[1];
  await toque('touchStart', cc.x + 25, cc.y + cc.h / 2); await toque('touchEnd'); await esperar(500);
  const tt = await tiras();
  verifica(tt.filter((t) => t.tipo === 'col' && !t.bajo).every((t) => cerca(t.w, 24, 0.6)) && tt.some((t) => t.tipo === 'col'), 'tras tocar la tabla las tiras miden 24 px (lo dibujado es mas fino)', tt.filter((t) => t.tipo === 'col').map((t) => t.w));
  verifica(await p.evaluate(() => getComputedStyle(document.querySelector('.tal-agarre')).touchAction) === 'none', 'y el touch-action del agarre es none desde antes de tocar (no se pone tarde)');
  /* con el dedo se arrastra desde el AGARRE (el resto de la tira deja desplazar la hoja) */
  const grip = await p.evaluate(() => { const g = document.querySelector('.tal-tira--col > .tal-agarre'), r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const antesT = await anchosGuardados(), yT = grip.y, xT = grip.x;
  await toque('touchStart', xT, yT);
  for (let i = 1; i <= 8; i++) await toque('touchMove', xT + i * 5, yT);
  await esperar(150);
  const g6 = await geometria();
  verifica(cerca(g6.celdas[0].r - g5.celdas[0].r, 40, 2.5), 'con el dedo el borde sigue lo que el dedo avanza (40 px)', g6.celdas[0].r - g5.celdas[0].r);
  await toque('touchEnd'); await esperar(700);
  const despuesT = await anchosGuardados();
  verifica(cerca(despuesT[0] - antesT[0], mmDe(40, g5.z), 0.8) && cerca(sumar(despuesT), sumar(antesT), 0.15), 'se guarda lo arrastrado con el dedo y la suma no cambia', { antesT, despuesT });
  await deshacer();
  verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antesT), 'un solo «Deshacer»');
  await cdp.detach();

  /* 40 × 40: el tiempo de los tiradores y del arrastre */
  console.log('L. 40 × 40: el tiempo');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: Array.from({ length: 40 }, (_, r) => fila(Array.from({ length: 40 }, (_, c) => cel(`${r}`, { colwidth: [2.7] }, r === 0 ? 'tableHeader' : 'tableCell')))) }, par('Despues')] });
  await enCelda(1, 0);
  const sobre = await p.evaluate(() => { const t = document.querySelector('.tal-fondo .flujo table').getBoundingClientRect(); return { x: t.x, y: t.y }; });
  await p.mouse.move(sobre.x + 20, sobre.y + 30, { steps: 3 }); await esperar(500);
  const n40 = (await tiras()).length;
  verifica(n40 >= 80, `con 40 × 40 hay tiradores (${n40} tiras)`, n40);
  /* igual que en la parte A: lo que tarda la orden (el panel de la tabla de 1.600 celdas y los tiradores) hasta que el editor responde */
  const tAlt = await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor, m = []; for (let i = 0; i < 6; i++) { const a = performance.now(); e.commands.insertContent('x'); m.push(performance.now() - a); } return m; });
  const medio40 = tAlt.reduce((s, x) => s + x, 0) / tAlt.length;
  verifica(medio40 < 150, `escribir una letra con los tiradores puestos en 40 × 40 tarda ${medio40.toFixed(0)} ms (menos de 150)`, tAlt.map((x) => Math.round(x)));
  const tCol = (await tiras()).find((t) => t.tipo === 'col' && t.indice === 3 && !t.bajo);
  if (tCol) {
    /* lo que cuesta el viaje del mouse solo (otra ventana pesada en el equipo lo encarece): se mide aparte y se resta */
    const b0 = Date.now();
    for (let i = 1; i <= 12; i++) await p.mouse.move(60 + i * 2, 620);
    const viaje = (Date.now() - b0) / 12;
    await p.mouse.move(tCol.x + tCol.w / 2, tCol.y + 60, { steps: 2 }); await esperar(200);
    await p.mouse.down();
    const t0 = Date.now();
    for (let i = 1; i <= 12; i++) await p.mouse.move(tCol.x + tCol.w / 2 + i * 2, tCol.y + 60);
    const porPaso = (Date.now() - t0) / 12 - viaje;
    verifica(porPaso < 200, `arrastrar un borde en 40 × 40 cuesta ${porPaso.toFixed(0)} ms por paso, sin contar el viaje del mouse (${viaje.toFixed(0)} ms) (menos de 200)`, { porPaso, viaje });
    await p.mouse.up(); await esperar(900);
    verifica(true, 'y se suelta sin error');
  }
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
/* H se puede repetir con otra tabla (la parte N la corre con una tabla ajustada): `antes` se hace despues de armar la tabla y antes de medir */
async function parteH(escala, { etiqueta = 'H. la mesa y el PDF', antes = null } = {}) {
  {
    console.log(`${etiqueta} (escala ${escala})`);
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
    if (antes) await antes();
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
if (SOLO.includes('H')) for (const escala of ESCALAS) await parteH(escala);

/* ===== M. Toda la tabla: la esquina, «Ancho de la tabla», «Al ancho de la hoja» y «Columnas iguales» ===== */
const botonPanel = (clave) => p.locator(`[data-tal-panel] [data-clave="tabla:${clave}"]`).first();
const anchoMm = (g) => mmDe(g.tabla.w, g.z);

if (SOLO.includes('M')) {
  for (const pct of [100, 150, 170]) {
    console.log(`M. toda la tabla, zoom ${pct} %`);
    await abrir();
    await tablaLlenaEnMesa();
    await zoomA(pct);
    await enCelda(1, 1);
    await pliegue('Medidas');
    const g0 = await geometria(), antes = await anchosGuardados();
    /* la esquina de abajo a la derecha, con el mouse de verdad (a 150 y 170 % cae bajo el panel: se desvanece) */
    const esquinaX = g0.tabla.x + g0.tabla.w, esquinaY = g0.tabla.y + g0.tabla.h;
    await p.mouse.move(esquinaX - 3, esquinaY - 3, { steps: 6 }); await esperar(500);
    verifica((await tiras()).some((t) => t.tipo === 'esquina'), 'hay una esquina para agarrar');
    await p.mouse.move(esquinaX, esquinaY, { steps: 3 }); await esperar(450);
    const panel = await panelCaja();
    if (enRect(panel, esquinaX, esquinaY)) verifica(panel.opacidad < 0.35 && (await tipoTira()) === 'esquina', 'la esquina esta bajo el panel: el panel se desvanece al pasar', { op: panel.opacidad, tipo: await tipoTira() });
    await p.mouse.down();
    await p.mouse.move(esquinaX - 90, esquinaY, { steps: 9 }); await esperar(150);
    const g1 = await geometria();
    verifica(cerca(g0.tabla.r - g1.tabla.r, 90, 2), `la esquina achica toda la tabla lo que avanza el mouse (90 px) a ${pct} %`, g0.tabla.r - g1.tabla.r);
    const r0 = g0.celdas.map((c) => c.w / g0.tabla.w), r1 = g1.celdas.map((c) => c.w / g1.tabla.w);
    verifica(r0.every((x, i) => Math.abs(x - r1[i]) < 0.012), 'todas las columnas se achican en proporcion', { r0, r1 });
    verifica(cerca(g1.tabla.h, g0.tabla.h, 2), 'el alto de las filas no cambia');
    const gu = await guia();
    verifica(!!gu && /^Tabla [0-9]+(,[0-9])? mm$/.test(gu) && cerca(parseFloat(gu.replace(/[^0-9,]/g, '').replace(',', '.')), anchoMm(g1), 0.2), 'la guia dice «Tabla … mm» con lo que mide', { gu, mm: anchoMm(g1) });
    await p.mouse.up(); await esperar(700);
    const a1 = await anchosGuardados(), g2 = await geometria();
    verifica(cerca(sumar(a1), anchoMm(g2), 0.5) && cerca(sumar(a1), sumar(antes) - mmDe(90, g0.z), 0.6), 'se guarda lo que se ve', { a1, mm: anchoMm(g2) });
    verifica(a1.every((w, i) => Math.abs(w / sumar(a1) - antes[i] / sumar(antes)) < 0.01), 'con la proporcion de las columnas');
    verifica(/La tabla mide [0-9,]+ mm de ancho/.test(await dicho()), 'se dice lo que mide', await dicho());
    verifica(cerca(await campoNum('Ancho de la tabla (mm)'), sumar(a1), 0.15), 'y el campo «Ancho de la tabla» lo muestra', await campoNum('Ancho de la tabla (mm)'));
    await deshacer();
    verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antes), 'un solo «Deshacer»');
    /* hacia afuera no pasa de la caja */
    await p.mouse.move(esquinaX, esquinaY, { steps: 3 }); await esperar(300);
    await p.mouse.down();
    await p.mouse.move(esquinaX - 150, esquinaY, { steps: 6 });
    await p.mouse.move(esquinaX + 200, esquinaY, { steps: 10 }); await esperar(150);
    const g3 = await geometria();
    verifica(g3.tabla.w <= g3.caja + 1.5, 'hacia afuera la tabla no pasa de la caja del texto', [g3.tabla.w, g3.caja]);
    await p.mouse.up(); await esperar(700);
    verifica(sumar(await anchosGuardados()) <= g0.cajaMm + 1e-6, 'y lo guardado tampoco');
    await deshacer(); await esperar(300);
  }

  console.log('M. el campo «Ancho de la tabla» y los botones');
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 1);
  await pliegue('Medidas');
  const a0 = await anchosGuardados(), caja = (await geometria()).cajaMm;
  await escribir('Ancho de la tabla (mm)', 60);
  let a = await anchosGuardados();
  verifica(cerca(sumar(a), 60, 0.15) && a.every((w) => cerca(w, 20, 0.15)), 'escribir 60 mm en «Ancho de la tabla»: la tabla mide 60 y las columnas se escalan', a);
  verifica(/La tabla mide 60 mm/.test(await dicho()), 'se dice', await dicho());
  const gT = await geometria();
  verifica(cerca(anchoMm(gT), 60, 0.4), 'y en la mesa se ve de 60 mm', anchoMm(gT));
  await escribir('Ancho de la columna (mm)', 40);
  a = await anchosGuardados();
  verifica(a[1] === 40 && cerca(sumar(a), 80, 0.15), 'una columna sola se cambia sin tocar las otras (cabe)', a);
  const aAntesBotones = await anchosGuardados();
  await botonPanel('alAncho').click(); await esperar(600);
  a = await anchosGuardados();
  verifica(sumar(a) <= caja && sumar(a) >= caja - 0.4 && cerca(a[1] / a[0], 2, 0.05), '«Al ancho de la hoja»: la tabla llena la caja del texto y conserva la proporcion', { a, caja });
  verifica(/Tabla al ancho de la hoja: [0-9,]+ mm/.test(await dicho()), 'se dice', await dicho());
  await botonPanel('alAncho').click(); await esperar(400);
  verifica(/Ya está así/.test(await dicho()), 'otra vez: dice que ya esta asi y no gasta un paso de Ctrl+Z', await dicho());
  await botonPanel('iguales').click(); await esperar(600);
  a = await anchosGuardados();
  verifica(a.every((w) => w === a[0]) && sumar(a) >= caja - 0.4, '«Columnas iguales»: todas del mismo ancho y la tabla del mismo total', a);
  verifica(/Columnas iguales: [0-9,]+ mm cada una/.test(await dicho()), 'se dice', await dicho());
  await deshacer(); await deshacer();
  verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(aAntesBotones), 'dos «Deshacer» (uno por boton: el segundo toque de «Al ancho de la hoja» no gasto paso) vuelven a las medidas de antes de los botones', await anchosGuardados());
  await escribir('Ancho de la tabla (mm)', 9999);
  a = await anchosGuardados();
  verifica(sumar(a) <= caja && sumar(a) >= caja - 0.4, 'un ancho de tabla de mas se acota a la caja del texto', a);
  verifica(/Ajustado a/.test(await dicho()), 'y se dice', await dicho());
  verifica(a0.length === a.length, 'las columnas son las mismas');
  /* varios botones por el teclado: la orden queda en el boton (aria-label con su nombre) */
  verifica(await botonPanel('alAncho').getAttribute('aria-label') === 'Al ancho de la hoja' && await botonPanel('iguales').getAttribute('aria-label') === 'Columnas iguales' && await botonPanel('ajustar').getAttribute('aria-label') === 'Al contenido', 'los botones tienen nombre');
}

/* ===== N. Ajustar al contenido: el boton de la tabla entera y el doble clic en el borde de una columna ===== */
const celdaDe = (t, { colspan, rowspan } = {}) => ({ type: 'tableCell', attrs: { ...(colspan ? { colspan } : {}), ...(rowspan ? { rowspan } : {}) }, content: [par(t)] });
const desbordes = () => p.evaluate(() => [...document.querySelectorAll('.tal-fondo .flujo table td, .tal-fondo .flujo table th')].filter((c) => c.scrollWidth > c.clientWidth + 1).length);
/* Lo que mide la linea de texto mas ancha de una columna, en mm de la hoja (con la letra y el tamaño de la propia tabla), mas el aire de la celda */
const anchoDeTexto = (col, filas = [0, 1]) => p.evaluate(([c, fs]) => {
  const trs = document.querySelectorAll('.tal-fondo .flujo table tr'), r = document.createRange();
  let max = 0, pad = 0;
  for (const f of fs) {
    const td = trs[f].children[c], z = td.getBoundingClientRect().width / td.offsetWidth;
    for (const q of td.querySelectorAll('p')) { const n = q.firstChild; if (n && n.nodeType === 3) { r.selectNodeContents(n); max = Math.max(max, r.getBoundingClientRect().width / z); } }
    const cs = getComputedStyle(td); pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  }
  return { texto: (max * 25.4) / 96, pad: (pad * 25.4) / 96 };
}, [col, filas]);

if (SOLO.includes('N')) {
  console.log('N. ajustar al contenido: palabras largas, una columna vacia y una celda unida');
  await abrir();
  const palabraLarga = 'Anticonstitucionalissimamente';
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Uno', { colwidth: [30] }, 'tableHeader'), cel('Segunda columna', { colwidth: [30] }, 'tableHeader'), cel('Tres', { colwidth: [30] }, 'tableHeader'), cel(undefined, { colwidth: [30] }, 'tableHeader')]),
    fila([cel('Hola', { colwidth: [30] }), cel('Una frase bastante larga para la segunda columna de esta tabla', { colwidth: [30] }), cel(palabraLarga, { colwidth: [30] }), cel(undefined, { colwidth: [30] })]),
    fila([{ type: 'tableCell', attrs: { colspan: 2, colwidth: [30, 30] }, content: [par('Una celda unida con un texto largo que cruza dos columnas')] }, cel('c', { colwidth: [30] }), cel(undefined, { colwidth: [30] })])] }, par('Despues')] });
  await enCelda(1, 0);
  await pliegue('Medidas');
  const cajaN = (await geometria()).cajaMm, antesN = JSON.stringify(await tabla0());
  const t0n = Date.now();
  await botonPanel('ajustar').click(); await esperar(900);
  const tabN = await tabla0(), fN = tabN.content[1].content.map((c) => c.attrs.colwidth[0]), gN = await geometria();
  verifica(sumar(fN) <= cajaN + 1e-6 && cerca(mmDe(gN.tabla.w, gN.z), sumar(fN), 0.6), 'la tabla cabe en la caja del texto y se dibuja como se guardo', { fN, cajaN });
  verifica(fN[3] === 10, 'una columna vacia mide 10 mm (para poder agarrarla)', fN);
  verifica(await desbordes() === 0, 'ninguna celda desborda: la palabra mas larga cabe entera y el texto largo se parte en renglones', await desbordes());
  const palabra = await anchoDeTexto(2);
  verifica(fN[2] >= palabra.texto + palabra.pad - 0.3, `la columna de la palabra larga (${fN[2]} mm) mide al menos esa palabra (${(palabra.texto + palabra.pad).toFixed(1)} mm)`, { fN, palabra });
  const unida = tabN.content[2].content[0];
  verifica(unida.attrs.colspan === 2 && unida.attrs.colwidth.length === 2 && unida.attrs.colwidth[0] === fN[0] && unida.attrs.colwidth[1] === fN[1], 'la celda unida lleva el ancho de las dos columnas que abarca', unida.attrs);
  verifica(/Tabla ajustada a lo escrito: [0-9,]+ mm/.test(await dicho()), 'se dice', await dicho());
  verifica(cerca(sumar(fN), cajaN, 0.4), 'lo que sobra de la hoja se reparte (la tabla llena la caja cuando todo en una linea no cabe)', { suma: sumar(fN), cajaN });
  await deshacer();
  verifica(JSON.stringify(await tabla0()) === antesN, 'un solo «Deshacer» devuelve todas las medidas');
  await botonPanel('ajustar').click(); await esperar(900);
  await botonPanel('ajustar').click(); await esperar(700);
  verifica(/Ya mide lo que pide lo escrito/.test(await dicho()), 'ajustar una tabla ya ajustada no cambia nada y lo dice', await dicho());
  await deshacer();
  verifica(JSON.stringify(await tabla0()) === antesN, 'y ese segundo ajuste no gasto un paso: un «Deshacer» vuelve al principio');
  console.log(`   (ajustar una tabla de 4 × 3: ${Date.now() - t0n} ms con las esperas)`);

  console.log('N. todo cabe en una linea: la tabla queda mas angosta que la hoja, a la izquierda');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Nombre', { colwidth: [30] }, 'tableHeader'), cel('Edad', { colwidth: [30] }, 'tableHeader'), cel('Ciudad', { colwidth: [30] }, 'tableHeader')]),
    fila([cel('Juan', { colwidth: [30] }), cel('42', { colwidth: [30] }), cel('Medellín', { colwidth: [30] })])] }, par('Despues')] });
  await enCelda(1, 0);
  await pliegue('Medidas');
  await botonPanel('ajustar').click(); await esperar(900);
  const fS = (await tabla0()).content[1].content.map((c) => c.attrs.colwidth[0]), gS = await geometria();
  verifica(sumar(fS) < 60 && gS.tabla.w < gS.caja * 0.6, 'la tabla queda mas angosta que la hoja', { fS });
  verifica(cerca(gS.tabla.x, (await p.evaluate(() => document.querySelector('.tal-fondo .flujo').getBoundingClientRect().x)), 1.5), 'y se queda a la izquierda');
  for (const [c, texto] of [[0, 'Nombre'], [1, 'Edad'], [2, 'Ciudad']]) {
    const m = await anchoDeTexto(c), esperado = m.texto + m.pad, w = fS[c];
    verifica(cerca(w, Math.max(esperado, 4), 0.9), `la columna «${texto}» mide su texto en una linea (${esperado.toFixed(1)} mm) más el aire`, { w, esperado });
  }
  /* doble clic en un borde: esa columna a lo escrito (las demas no se tocan si cabe) */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Nombre', { colwidth: [50] }, 'tableHeader'), cel('Edad', { colwidth: [50] }, 'tableHeader')]),
    fila([cel('Juan', { colwidth: [50] }), cel('Una descripcion bastante larga que ocupa mas de una linea de la hoja', { colwidth: [50] })])] }, par('Despues')] });
  await enCelda(1, 0);
  const gD = await geometria(), antesD = await anchosGuardados();
  const yD = gD.celdas[0].y + gD.celdas[0].h / 2;
  await p.mouse.move(gD.celdas[0].r, yD, { steps: 4 }); await esperar(350);
  await p.mouse.dblclick(gD.celdas[0].r, yD); await esperar(1100);
  const dD = await anchosGuardados(), m0 = await anchoDeTexto(0);
  verifica(cerca(dD[0], Math.max(m0.texto + m0.pad, 4), 0.9) && dD[0] < antesD[0], 'doble clic en el borde de una columna: esa columna mide lo escrito (la mas larga de sus lineas) más el aire', { antesD, dD, m0 });
  verifica(cerca(dD[1], antesD[1], 0.05), 'las demas no se tocan (cabe)', { antesD, dD });
  verifica(/Columna 1 ajustada a lo escrito: [0-9,]+ mm/.test(await dicho()), 'se dice', await dicho());
  await deshacer();
  verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antesD), 'un solo «Deshacer» (el doble clic no gasta otro paso con sus clics)', await anchosGuardados());
  /* doble clic en la ultima: crece hasta lo escrito y, si no cabe, las demas ceden */
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Nombre', { colwidth: [40] }, 'tableHeader'), cel('Descripcion', { colwidth: [30] }, 'tableHeader'), cel('Edad', { colwidth: [30] }, 'tableHeader')]),
    fila([cel('Juan', { colwidth: [40] }), cel('Una descripcion bastante larga que no cabe junto a las otras dos columnas de la tabla', { colwidth: [30] }), cel('42', { colwidth: [30] })])] }, par('Despues')] });
  await enCelda(1, 1);
  const gL = await geometria(), antesL = await anchosGuardados();
  await p.mouse.move(gL.celdas[1].r, gL.celdas[1].y + gL.celdas[1].h / 2, { steps: 4 }); await esperar(350);
  await p.mouse.dblclick(gL.celdas[1].r, gL.celdas[1].y + gL.celdas[1].h / 2); await esperar(1100);
  const dL = await anchosGuardados();
  verifica(dL[1] > antesL[1] && sumar(dL) <= gL.cajaMm + 1e-6 && dL[0] < antesL[0] && dL[2] <= antesL[2], 'una columna que pide mas de lo que cabe: crece y las demas ceden, y la tabla no pasa de la hoja', { antesL, dL });
  verifica(await desbordes() === 0, 'sin celdas que desborden');

  console.log('N. una imagen conserva el tamaño con que se dibuja');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Icono', { colwidth: [60] }, 'tableHeader'), cel('Nombre', { colwidth: [30] }, 'tableHeader')]),
    fila([cel(undefined, { colwidth: [60] }), cel('Hola', { colwidth: [30] })])] }, par('Despues')] });
  await enCelda(1, 0);
  await p.locator('[data-pestana="insertar"]').click();
  await p.locator('[data-b-imagen-archivo]').setInputFiles({ name: 'icono.png', mimeType: 'image/png', buffer: PNG });
  await esperar(2500);
  /* al 50 % de la celda: si el ajuste no la cuidara, saldria de la mitad de la columna nueva */
  await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor; let pos = -1; e.state.doc.descendants((n, q) => { if (n.type.name === 'imagen' && pos < 0) pos = q; }); e.view.dispatch(e.state.tr.setNodeMarkup(pos, null, { ...e.state.doc.nodeAt(pos).attrs, anchoPct: 50 })); });
  await esperar(600);
  const anchoImg = () => p.evaluate(() => { const f = document.querySelector('.tal-fondo .flujo table figure.imagen'), z = f.getBoundingClientRect().width / f.offsetWidth; return { px: f.getBoundingClientRect().width / z, pct: f.style.width }; });
  const i0 = await anchoImg(), jAntes = JSON.stringify(await tabla0());
  await enCelda(1, 1);
  await pliegue('Medidas');
  await botonPanel('ajustar').click(); await esperar(1100);
  const i1 = await anchoImg(), fI = (await tabla0()).content[1].content.map((c) => c.attrs.colwidth[0]);
  verifica(cerca(i1.px, i0.px, 1.6), `la imagen sigue midiendo lo mismo (${i0.px.toFixed(1)} px antes, ${i1.px.toFixed(1)} px despues) aunque su columna cambie`, { i0, i1, fI });
  verifica(fI[0] < 60, 'y la columna se ajusto a la imagen (ya no mide 60 mm)', fI);
  verifica(await desbordes() === 0, 'sin desbordes');
  await deshacer();
  verifica(JSON.stringify(await tabla0()) === jAntes, 'un solo «Deshacer» devuelve el ancho de las columnas Y el % de la imagen', await anchoImg());

  console.log('N. 40 × 40: el tiempo de ajustar');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: Array.from({ length: 40 }, (_, r) => fila(Array.from({ length: 40 }, (_, c) => cel(r % 3 === 0 ? `Dato ${c}` : `${c}`, { colwidth: [2.7] }, r === 0 ? 'tableHeader' : 'tableCell')))) }, par('Despues')] });
  await enCelda(1, 0);
  await pliegue('Medidas');
  const t40 = Date.now();
  await botonPanel('ajustar').click();
  await p.waitForFunction(() => /Tabla ajustada|Ya mide|No se pudo/.test(document.querySelector('[data-tal-dicho]').textContent), null, { timeout: 15000 });
  const ms40 = Date.now() - t40;
  verifica(ms40 < 3000, `ajustar una tabla de 40 × 40 tarda ${ms40} ms (menos de 3 s)`, ms40);
  verifica(sumar(await p.evaluate(() => document.querySelector('.tal-fondo .flujo').editor.getJSON().content[1].content[1].content.map((c) => c.attrs.colwidth[0]))) <= Math.max((await geometria()).cajaMm, 40 * 4) + 1e-6, 'y no pasa de lo que se puede: 40 columnas de 4 mm (el minimo) miden 160 mm, mas que la caja');

  /* la mesa y el PDF, con una tabla ajustada */
  await parteH(1, { etiqueta: 'N. la mesa y el PDF con una tabla AJUSTADA', antes: async () => { await enCelda(5, 0); await pliegue('Medidas'); await botonPanel('ajustar').click(); await esperar(1500); } });
}

/* ===== O. Una tabla mas angosta que la hoja: a la izquierda, o al centro (mesa y hoja de impresion) ===== */
if (SOLO.includes('O')) {
  console.log('O. alinear una tabla angosta');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Nombre', { colwidth: [30] }, 'tableHeader'), cel('Edad', { colwidth: [30] }, 'tableHeader')]),
    fila([cel('Juan', { colwidth: [30] }), cel('42', { colwidth: [30] })])] }, par('Despues')] });
  await enCelda(1, 0);
  await pliegue('Medidas');
  const flujoX = () => p.evaluate(() => { const f = document.querySelector('.tal-fondo .flujo'), t = f.querySelector('table'); return { f: f.getBoundingClientRect().x, fw: f.getBoundingClientRect().width, t: t.getBoundingClientRect().x, tw: t.getBoundingClientRect().width }; });
  const pos = (texto) => p.locator('[data-tal-panel] [role="group"] button', { hasText: texto }).first();
  let x = await flujoX();
  verifica(cerca(x.t, x.f, 1), 'una tabla angosta nace a la izquierda', x);
  verifica(await pos('A la izquierda').getAttribute('aria-pressed') === 'true' && await pos('Al centro').getAttribute('aria-pressed') === 'false', 'y el panel dice «A la izquierda»');
  await pos('Al centro').click(); await esperar(500);
  x = await flujoX();
  verifica(cerca(x.t - x.f, (x.fw - x.tw) / 2, 1.5) && x.t > x.f + 20, '«Al centro»: la tabla queda en medio de la caja del texto', x);
  verifica((await tabla0()).attrs.alinear === 'centro', 'se guarda «centro»', (await tabla0()).attrs);
  verifica(await pos('Al centro').getAttribute('aria-pressed') === 'true', 'y el panel lo muestra');
  verifica(/Tabla al centro de la hoja/.test(await dicho()), 'se dice', await dicho());
  await pos('Al centro').click(); await esperar(400);
  verifica(/Ya está así/.test(await dicho()), 'pedir lo mismo otra vez no hace nada y lo dice', await dicho());
  /* el PDF: la hoja de impresion centra igual */
  await p.locator('[data-tal-imprimir]').click();
  let f = null;
  for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = p.frames().find((q) => q.url().includes('/taller-hoja/')); }
  await esperar(3500);
  f = p.frames().find((q) => q.url().includes('/taller-hoja/'));
  const hoja = await f.evaluate(() => { const fl = document.querySelector('.flujo-pdf'), t = fl.querySelector('table'), a = fl.getBoundingClientRect(), b = t.getBoundingClientRect(); return { fx: a.x, fw: a.width, tx: b.x, tw: b.width, clase: t.className }; });
  verifica(/tabla--centro/.test(hoja.clase) && cerca(hoja.tx - hoja.fx, (hoja.fw - hoja.tw) / 2, 1.5) && hoja.tx > hoja.fx + 20, 'la hoja de impresion (el PDF) la centra igual', hoja);
  await ctx.pages().find((q) => q !== p)?.close();
  await pos('A la izquierda').click(); await esperar(500);
  x = await flujoX();
  verifica(cerca(x.t, x.f, 1) && !(await tabla0()).attrs.alinear, '«A la izquierda» la devuelve y no guarda nada (lo de siempre no lleva clave)', { x, a: (await tabla0()).attrs });
  await deshacer();
  verifica((await tabla0()).attrs.alinear === 'centro', 'un solo «Deshacer» por cambio');
  /* una tabla llena: centrar no cambia nada que se vea */
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 1);
  await pliegue('Medidas');
  const l0 = await flujoX();
  await pos('Al centro').click({ force: true }); await esperar(500);
  const l1 = await flujoX();
  verifica(cerca(l0.t, l1.t, 1) && cerca(l0.tw, l1.tw, 1) && !(await tabla0()).attrs.alinear && /ya llena la hoja/.test(await dicho()), 'en una tabla que llena la hoja, «Al centro» (aria-disabled) dice por que y no mueve nada', { l0, l1 });
}

/* ===== P. La ronda de revision (impeccable, accesibilidad y codigo): los tiradores siguen al borde, «Medidas» liviano, los campos, el ajuste y el panel ===== */
const demora = (ms) => p.evaluate((t) => { Object.defineProperty(document.fonts, 'ready', { configurable: true, get: () => new Promise((r) => setTimeout(r, t)) }); }, ms);
const celdaCentro = async (c) => { const g = await geometria(); return { x: g.celdas[c].x + g.celdas[c].w / 2, y: g.celdas[c].y + g.celdas[c].h / 2 }; };

if (SOLO.includes('P')) {
  console.log('P. los tiradores siguen al borde mientras se arrastra');
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 0);
  const g0 = await geometria(), y0 = g0.celdas[0].y + g0.celdas[0].h / 2;
  await p.mouse.move(g0.celdas[0].x + 25, y0, { steps: 4 }); await esperar(400);
  const reposo = await p.evaluate(() => {
    const o = (e, ps) => getComputedStyle(e, ps).opacity, col = [...document.querySelectorAll('.tal-tira--col')].at(-1), fila = [...document.querySelectorAll('.tal-tira--fila')].at(-1);
    return { colLinea: o(col, '::before'), filaLinea: o(fila, '::before'), colAgarre: o(col, '::after'), filaAgarre: o(fila, '::after'), filaPastilla: fila.classList.contains('tal-tira--pastilla') };
  });
  verifica(cerca(Number(reposo.colLinea), 0.6, 0.02) && cerca(Number(reposo.filaLinea), 0.6, 0.02), 'en reposo la linea de columnas y de filas pesa lo mismo (opacidad .6)', reposo);
  verifica(reposo.filaPastilla && Number(reposo.filaAgarre) === 1 && Number(reposo.colAgarre) === 1, 'y los agarres de filas se ven en reposo igual que los de columnas', reposo);
  await p.mouse.move(g0.celdas[0].r, y0, { steps: 4 }); await esperar(250);
  await p.mouse.down(); await p.mouse.move(g0.celdas[0].r + 46, y0, { steps: 8 }); await esperar(250);
  const m = await p.evaluate(() => {
    const viva = document.querySelector('.tal-tira--col.tal-tira--viva'), r = viva.getBoundingClientRect(), c = document.querySelectorAll('.tal-fondo .flujo table tr')[1].children[0].getBoundingClientRect(), g = document.querySelector('.tal-guia').getBoundingClientRect();
    return { tira: r.x + r.width / 2, borde: c.right, guia: g.x + g.width / 2 };
  });
  verifica(cerca(m.tira, m.borde, 1), 'mientras se arrastra una columna la tira va en el borde de verdad (a menos de 1 px)', m);
  verifica(cerca(m.guia, m.tira, 1.5), 'y la guia tambien', m);
  await p.mouse.up(); await esperar(500);
  await deshacer();
  const g1 = await geometria();
  await p.mouse.move(g1.tabla.r - 3, g1.tabla.y + g1.tabla.h - 3, { steps: 4 }); await esperar(300);
  await p.mouse.move(g1.tabla.r, g1.tabla.y + g1.tabla.h, { steps: 3 }); await esperar(250);
  await p.mouse.down(); await p.mouse.move(g1.tabla.r - 90, g1.tabla.y + g1.tabla.h, { steps: 8 }); await esperar(250);
  const e = await p.evaluate(() => { const c = document.querySelector('.tal-tira--esquina'), r = c.getBoundingClientRect(), t = document.querySelector('.tal-fondo .flujo table').getBoundingClientRect(); return { x: r.x + r.width / 2 - t.right, y: r.y + r.height / 2 - t.bottom }; });
  verifica(Math.abs(e.x) <= 1.5 && Math.abs(e.y) <= 1.5, 'la esquina sigue a la esquina de verdad mientras se achica la tabla', e);
  await p.mouse.up(); await esperar(400); await deshacer();

  console.log('P. «Mas bajo no» una vez por arrastre, «Cancelado» con Escape, y un solo puntero');
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 0);
  await p.evaluate(() => { window.__dichos = []; const d = document.querySelector('[data-tal-dicho]'); new MutationObserver(() => window.__dichos.push(d.textContent)).observe(d, { childList: true, characterData: true, subtree: true }); });
  const f0 = await geometria(), ft = (await tiras()).find((t) => t.tipo === 'fila' && t.indice === 1 && !t.bajo), xf = f0.celdas[0].x + 30;
  await p.mouse.move(xf, ft.y + ft.h / 2, { steps: 3 }); await esperar(200);
  await p.mouse.down();
  for (const dy of [40, -200, 60, -200, 60, -200]) { await p.mouse.move(xf, ft.y + ft.h / 2 + dy, { steps: 5 }); await esperar(60); }
  const veces = await p.evaluate(() => window.__dichos.filter((t) => /Más bajo no/.test(t)).length);
  verifica(veces === 1, '«Más bajo no: lo pide el texto.» se dice UNA vez por arrastre, aunque se cruce la linea varias veces', veces);
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 77, bubbles: true })));
  await esperar(200);
  verifica(!!(await guia()), 'un pointerup de otro puntero no termina el arrastre');
  await p.keyboard.press('Escape'); await p.mouse.up(); await esperar(400);
  verifica(/Cancelado/.test(await dicho()), 'Escape lo cancela y lo dice: «Cancelado»', await dicho());

  console.log('P. la rueda y el dedo: las tiras no se tragan el desplazamiento');
  await abrir();
  const filas50 = [fila([0, 1, 2].map((c) => cel(`C${c}`, { colwidth: [37] }, 'tableHeader')))];
  for (let r = 1; r < 40; r++) filas50.push(fila([0, 1, 2].map((c) => cel(`R${r}C${c}`, { colwidth: [37] }))));
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: filas50 }, par('Despues')] });
  await enCelda(1, 0);
  const tb = await p.evaluate(() => document.querySelector('.tal-fondo .flujo table').getBoundingClientRect());
  await p.mouse.move(tb.x + 40, tb.y + 40, { steps: 3 }); await esperar(300);
  const tira = (await tiras()).find((t) => t.tipo === 'col' && t.indice === 0 && !t.bajo);
  await p.mouse.move(tira.x + tira.w / 2, tira.y + 30, { steps: 3 }); await esperar(300);
  const s0 = await p.evaluate(() => document.querySelector('.tal-fondo').scrollTop);
  await p.mouse.wheel(0, 300); await esperar(500);
  const s1 = await p.evaluate(() => document.querySelector('.tal-fondo').scrollTop);
  verifica(s1 > s0 + 100, 'la rueda sobre una tira desplaza la hoja', { s0, s1 });
  const taMouse = await p.evaluate(() => getComputedStyle(document.querySelector('.tal-tira--col')).touchAction);
  verifica(taMouse !== 'none', 'con el mouse las tiras no llevan touch-action: none (200 tiras lo hacian lento en 40 × 40)', taMouse);
  /* con el dedo, desde la tira pero fuera del agarre, no se arrastra */
  await p.evaluate(() => { document.querySelector('.tal-fondo').scrollTop = 0; });
  await esperar(300);
  const cdpP = await ctx.newCDPSession(p);
  await cdpP.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const toqueP = async (tipo, x, y) => cdpP.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: tipo === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const celdaT = await p.locator('.tal-fondo .flujo table tr').nth(2).locator('td').nth(1).boundingBox();
  await toqueP('touchStart', celdaT.x + 20, celdaT.y + 10); await toqueP('touchEnd'); await esperar(500);
  const ta = await p.evaluate(() => ({ tira: getComputedStyle(document.querySelector('.tal-tira--col')).touchAction, agarre: getComputedStyle(document.querySelector('.tal-agarre')).touchAction, tacto: document.querySelector('.tal-tiradores').dataset.tacto }));
  verifica(ta.agarre === 'none' && ta.tira === 'none' && ta.tacto === '1', 'tras el primer toque en la tabla la tira y el agarre llevan touch-action: none desde el CSS (antes de tocarlos): el navegador no toma el dedo y la tira desplaza la hoja a mano', ta);
  const antesTouch = JSON.stringify(await tabla0());
  const fuera = await p.evaluate(() => { const s = [...document.querySelectorAll('.tal-tira--col')].find((e) => e.dataset.indice === '0'), r = s.getBoundingClientRect(), g = s.querySelector('.tal-agarre').getBoundingClientRect(); return { x: r.x + r.width / 2, y: Math.max(r.y, document.querySelector('.tal-fondo').getBoundingClientRect().top) + 6, gy: g.y + g.height / 2, gx: g.x + g.width / 2, gh: g.height }; });
  const hoja0 = await p.evaluate(() => ({ t: document.querySelector('.tal-fondo').scrollTop, l: document.querySelector('.tal-fondo').scrollLeft, maxL: document.querySelector('.tal-fondo').scrollWidth - document.querySelector('.tal-fondo').clientWidth }));
  await toqueP('touchStart', fuera.x, fuera.y);
  for (let i = 1; i <= 8; i++) await toqueP('touchMove', fuera.x - i * 4, fuera.y - i * 20);
  await toqueP('touchEnd'); await esperar(600);
  const hoja1 = await p.evaluate(() => ({ t: document.querySelector('.tal-fondo').scrollTop, l: document.querySelector('.tal-fondo').scrollLeft }));
  verifica(JSON.stringify(await tabla0()) === antesTouch, 'un dedo sobre la tira pero fuera del agarre no cambia la tabla', fuera);
  verifica(hoja1.t > hoja0.t + 100 && (hoja0.maxL <= 10 || hoja1.l > hoja0.l + 10), 'y desplaza la hoja como un dedo (hacia arriba y, si hay sitio, hacia la izquierda)', { hoja0, hoja1 });
  /* un toque sin moverse sobre la tira (fuera del agarre) pone el cursor en la celda de al lado */
  await toqueP('touchStart', celdaT.x + 20, celdaT.y + 10); await toqueP('touchEnd'); await esperar(300);
  await cdpP.detach();

  console.log('P. una tabla centrada: el borde derecho sigue al mouse');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: { alinear: 'centro' }, content: [
    fila([cel('A', { colwidth: [30] }, 'tableHeader'), cel('B', { colwidth: [30] }, 'tableHeader')]), fila([cel('1', { colwidth: [30] }), cel('2', { colwidth: [30] })])] }, par('Despues')] });
  await enCelda(1, 0);
  const gc = await geometria(), xr = gc.celdas[1].r, yr = gc.celdas[1].y + gc.celdas[1].h / 2;
  await p.mouse.move(xr, yr, { steps: 4 }); await esperar(300);
  await p.mouse.down(); await p.mouse.move(xr + 40, yr, { steps: 8 }); await esperar(200);
  const gc1 = await geometria();
  verifica(cerca(gc1.tabla.r - gc.tabla.r, 40, 2.5), 'en una tabla centrada el borde derecho avanza lo que el mouse (no la mitad)', gc1.tabla.r - gc.tabla.r);
  await p.mouse.up(); await esperar(400);
  const gc2 = await geometria();
  await p.mouse.move(gc2.tabla.r - 3, gc2.tabla.y + gc2.tabla.h - 3, { steps: 4 }); await esperar(250);
  await p.mouse.move(gc2.tabla.r, gc2.tabla.y + gc2.tabla.h, { steps: 3 }); await esperar(250);
  await p.mouse.down(); await p.mouse.move(gc2.tabla.r + 30, gc2.tabla.y + gc2.tabla.h, { steps: 8 }); await esperar(200);
  const gc3 = await geometria();
  verifica(cerca(gc3.tabla.r - gc2.tabla.r, 30, 2.5), 'y la esquina tambien', gc3.tabla.r - gc2.tabla.r);
  await p.mouse.up(); await esperar(300);
}

if (SOLO.includes('Q')) {
  console.log('Q. «Medidas» mas liviano, campos con su nombre y lo que no cambia nada');
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 1);
  await pliegue('Medidas');
  const med = await p.evaluate(() => {
    const q = (s) => document.querySelector(s), btn = (c) => q(`[data-tal-panel] [data-clave="tabla:${c}"]`), r = (e) => e.getBoundingClientRect();
    const b = ['alAncho', 'iguales', 'ajustar'].map(btn), mesura = [...document.querySelectorAll('[data-tal-panel] details.tal-pliegue')].find((d) => d.querySelector('summary').textContent.trim() === 'Medidas');
    return { texto: b.map((x) => x.textContent.trim()), nombres: b.map((x) => x.getAttribute('aria-label')), ys: b.map((x) => Math.round(r(x).y)), ws: b.map((x) => Math.round(r(x).width)), desborda: b.filter((x) => x.scrollWidth > x.clientWidth + 1).length,
      esta: btn('estaColumna').textContent.trim(), estaNombre: btn('estaColumna').getAttribute('aria-label'),
      campos: [...document.querySelectorAll('[data-tal-panel] .tal-medidas .tal-tabla-campo')].map((l) => [l.querySelector('span').textContent, l.querySelector('input').value, l.querySelector('input').getAttribute('aria-label')]),
      ayudas: [...mesura.querySelectorAll('.tal-ayuda')].map((x) => x.textContent), avisos: mesura.querySelectorAll('[role="status"], .tal-ayuda--aviso').length };
  });
  verifica(med.texto.join() === 'Hoja,Iguales,Contenido' && med.ys[0] === med.ys[1] && med.ys[1] === med.ys[2], 'las tres acciones de toda la tabla van en una fila, con su palabra corta', med);
  verifica(med.nombres.join() === 'Al ancho de la hoja,Columnas iguales,Al contenido' && med.desborda === 0, 'con su nombre entero para quien no las ve, y sin desbordar', med);
  verifica(med.esta === 'Esta columna' && med.estaNombre === 'Ajustar esta columna', '«Esta columna» (Ajustar esta columna) esta en Medidas', med);
  verifica(med.campos.map((c) => c[0]).join() === 'Columna,Fila,Aire,Tabla' && med.campos.every((c) => /mm$/.test(c[1]) || c[0] === 'Fila'), 'los campos se llaman Columna, Fila, Aire y Tabla y llevan «mm»', med.campos);
  verifica(med.campos[0][2] === 'Ancho de la columna 2 (mm)' && med.campos[1][2] === 'Alto mínimo de la fila 2 (mm, 0 = el del texto)', 'y su nombre dice de que columna y de que fila hablan', med.campos.map((c) => c[2]));
  verifica(med.ayudas.length === 1 && med.ayudas[0] === 'Doble clic en un borde: la columna se ajusta a su texto.' && med.avisos === 0, 'una sola linea de ayuda y ninguna nota del ancho cuando la tabla cabe', { a: med.ayudas, n: med.avisos });
  /* la tabla llena la hoja: «En la hoja» no tiene a donde mover nada y lo dice */
  const seg = await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] [role="group"][aria-label="Dónde queda la tabla"] button')].map((b) => [b.getAttribute('aria-disabled'), b.getAttribute('aria-label')]));
  verifica(seg.length === 2 && seg.every((x) => x[0] === 'true' && /ya llena la hoja/.test(x[1])), 'con la tabla llena, «A la izquierda / Al centro» llevan aria-disabled con su razon', seg);
  await p.locator('[data-tal-panel] [role="group"][aria-label="Dónde queda la tabla"] button').nth(1).click({ force: true }); await esperar(300);
  verifica(/ya llena la hoja/.test(await dicho()) && !(await tabla0()).attrs.alinear, 'tocar «Al centro» dice por que y no cambia nada', await dicho());
  /* «Esta columna»: lo mismo que el doble clic */
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Nombre', { colwidth: [50] }, 'tableHeader'), cel('Edad', { colwidth: [50] }, 'tableHeader')]), fila([cel('Juan', { colwidth: [50] }), cel('Una descripcion bastante larga que ocupa mas de una linea de la hoja', { colwidth: [50] })])] }, par('Despues')] });
  await enCelda(1, 0);
  const seg2 = await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] [role="group"][aria-label="Dónde queda la tabla"] button')].map((b) => b.getAttribute('aria-disabled')));
  verifica(seg2.every((x) => x === null), 'con la tabla angosta «En la hoja» funciona (sin aria-disabled)', seg2);
  const antesE = await anchosGuardados();
  await botonPanel('estaColumna').click(); await esperar(1000);
  const despE = await anchosGuardados(), mE = await anchoDeTexto(0);
  verifica(cerca(despE[0], Math.max(mE.texto + mE.pad, 4), 0.9) && despE[0] < antesE[0] && cerca(despE[1], antesE[1], 0.05), '«Esta columna» ajusta solo la columna del cursor a lo escrito', { antesE, despE, mE });
  await deshacer();
  verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(antesE), 'un solo «Deshacer»');
  /* el campo enfocado se ve */
  await campo('Aire dentro de las celdas (mm)').focus(); await esperar(200);
  verifica(await p.evaluate(() => { const l = document.querySelector('[data-tal-panel] .tal-tabla-campo:focus-within'); return !!l && getComputedStyle(l).outlineStyle === 'solid' && parseFloat(getComputedStyle(l).outlineWidth) >= 2; }), 'el campo con el foco lleva un contorno de 2 px');

  console.log('Q. un cambio que no cambia nada, «Fila» mas baja que el texto');
  await abrir();
  await tablaLlenaEnMesa();
  await enCelda(1, 1);
  await pliegue('Medidas');
  const w0 = await anchosGuardados(), cAncho = campo('Ancho de la columna (mm)');
  await cAncho.fill('abc'); await cAncho.evaluate((n) => n.blur()); await esperar(300);
  verifica(await cAncho.getAttribute('aria-invalid') === 'true', 'un campo que no es numero se marca');
  await cAncho.fill(String(w0[1]).replace('.', ',')); await cAncho.evaluate((n) => n.blur()); await esperar(400);
  verifica(await cAncho.getAttribute('aria-invalid') === null && /Ya está así/.test(await dicho()) && (await cAncho.inputValue()) === `${String(w0[1]).replace('.', ',')} mm`, 'escribir lo mismo: «Ya está así», el valor vuelve al guardado y la marca se va', { v: await cAncho.inputValue(), d: await dicho() });
  verifica(JSON.stringify(await anchosGuardados()) === JSON.stringify(w0), 'y no se gasto un paso de Ctrl+Z');
  const cFila = campo('Alto mínimo de la fila (mm, 0 = el del texto)');
  await cFila.fill('3'); await cFila.evaluate((n) => n.blur()); await esperar(400);
  verifica(/Más bajo no: lo pide el texto/.test(await dicho()) && !(await tabla0()).content[1].attrs.alto, '«Fila» mas baja que el texto dice «Más bajo no: lo pide el texto.» y se queda en Auto', await dicho());
  await cFila.fill('15'); await cFila.evaluate((n) => n.blur()); await esperar(400);
  verifica((await tabla0()).content[1].attrs.alto === 15 && (await cFila.inputValue()) === '15 mm', 'y 15 mm si se puede');
  const cAire = campo('Aire dentro de las celdas (mm)');
  await cAire.fill('1,5'); await cAire.evaluate((n) => n.blur()); await esperar(300);
  verifica(/Ya está así/.test(await dicho()), 'el aire igual al de ahora tambien dice «Ya está así»', await dicho());
  /* dos cambios en un solo aviso */
  await tablaLlenaEnMesa(); await esperar(300);
  await enCelda(1, 0);
  await escribir('Ancho de la columna (mm)', 9999);
  verifica(/Ajustado a [0-9,]+ mm/.test(await dicho()) && /otras columnas se achicaron/.test(await dicho()), 'lo acotado y lo que ceden las otras columnas, en un solo aviso', await dicho());
}

if (SOLO.includes('R')) {
  console.log('R. el panel y los tiradores: el clic en un control, el desvanecer y el teclado (zoom 170 %)');
  await abrir();
  await tablaLlenaEnMesa(3, 8);
  verifica(await zoomA(170), 'zoom 170 %');
  await enCelda(1, 0);
  await pliegue('Medidas');
  /* la hoja se desplazo sola al tocar la tabla: se vuelve atras para que el borde derecho quede bajo el panel */
  await p.evaluate(() => { document.querySelector('.tal-fondo').scrollLeft = 0; }); await esperar(400);
  const gR = await geometria();
  await p.mouse.move(gR.celdas[0].x + 30, gR.celdas[0].y + 12, { steps: 4 }); await esperar(400);
  const cruce = await p.evaluate(() => {
    const piezas = [...document.querySelectorAll('.tal-tira--bajo')].map((e) => e.getBoundingClientRect()), ctrls = [...document.querySelectorAll('[data-tal-panel] button, [data-tal-panel] summary, [data-tal-panel] input')];
    for (const c of ctrls) { const r = c.getBoundingClientRect(); if (!r.width) continue; for (const q of piezas) { const x0 = Math.max(r.left, q.left), x1 = Math.min(r.right, q.right), y0 = Math.max(r.top, q.top), y1 = Math.min(r.bottom, q.bottom); if (x1 - x0 > 3 && y1 - y0 > 3) return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ctl: c.dataset.clave || c.tagName }; } }
    return null;
  });
  verifica(!!cruce, 'a 170 % hay una tira bajo el panel que cruza un control del panel', cruce);
  if (cruce) {
    await p.evaluate(() => { window.__clic = null; document.addEventListener('click', (e) => { window.__clic = (e.target.closest('button, summary, input, label') || {}).tagName || 'otra cosa'; }, true); });
    await p.mouse.move(cruce.x, cruce.y, { steps: 4 }); await esperar(450);
    verifica((await tipoTira()) === '' && (await panelCaja()).opacidad > 0.9, 'sobre un control del panel el panel no se desvanece', { tipo: await tipoTira() });
    const ant = JSON.stringify(await anchosGuardados());
    await p.mouse.down(); await p.mouse.move(cruce.x - 30, cruce.y, { steps: 4 }); await p.mouse.up(); await esperar(300);
    verifica(JSON.stringify(await anchosGuardados()) === ant, 'y apretar ahi no arrastra la tira: es del panel', cruce);
    await p.mouse.click(cruce.x, cruce.y); await esperar(300);
    verifica((await p.evaluate(() => window.__clic)) !== 'otra cosa' && (await p.evaluate(() => window.__clic)) !== null, 'el clic llega al control del panel', await p.evaluate(() => window.__clic));
  }
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.mouse.move(gR.celdas[0].x + 30, gR.celdas[0].y + 12, { steps: 4 }); await esperar(300);
  const libre = await p.evaluate(() => {
    const piezas = [...document.querySelectorAll('.tal-tira--bajo')].filter((e) => e.dataset.tipo === 'col').map((e) => e.getBoundingClientRect()), ctrls = [...document.querySelectorAll('[data-tal-panel] button, [data-tal-panel] summary, [data-tal-panel] input, [data-tal-panel] label')].map((c) => c.getBoundingClientRect());
    for (const q of piezas) for (let y = q.top + 4; y < q.bottom - 4; y += 3) { const x = q.x + q.width / 2; if (!ctrls.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) return { x, y }; }
    return null;
  });
  verifica(!!libre, 'hay un punto de la tira bajo el panel que no es de ningun control', libre);
  if (libre) {
    await p.mouse.move(libre.x, libre.y, { steps: 5 }); await esperar(500);
    verifica((await tipoTira()) === 'col' && (await panelCaja()).opacidad < 0.35, 'ahi el panel se desvanece', { tipo: await tipoTira(), op: (await panelCaja()).opacidad });
    await p.keyboard.press('Shift'); await esperar(500);
    verifica((await tipoTira()) === '' && (await panelCaja()).opacidad > 0.9, 'escribir (cualquier tecla) devuelve el panel', { tipo: await tipoTira() });
    await campo('Aire dentro de las celdas (mm)').focus();
    await p.mouse.move(libre.x + 3, libre.y, { steps: 3 }); await p.mouse.move(libre.x, libre.y, { steps: 3 }); await esperar(500);
    verifica((await panelCaja()).opacidad > 0.9, 'con el foco dentro del panel no se desvanece', (await panelCaja()).opacidad);
    /* apretar la tira saca el foco del panel y se arrastra: la tira de abajo se alcanza */
    await p.mouse.down(); await p.mouse.move(libre.x - 25, libre.y, { steps: 5 }); await esperar(250);
    verifica(!!(await guia()), 'apretar la tira con el foco en el panel la arrastra', await guia());
    await p.keyboard.press('Escape'); await p.mouse.up(); await esperar(300);
  }
}

if (SOLO.includes('S')) {
  console.log('S. «Al contenido»: ocupado a la vista, un ajuste a la vez, la tabla de ahora, los fallos dichos');
  const docS = { type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([cel('Uno', { colwidth: [30] }, 'tableHeader'), cel('Segunda columna', { colwidth: [30] }, 'tableHeader'), cel('Tres', { colwidth: [30] }, 'tableHeader')]),
    fila([cel('Hola', { colwidth: [30] }), cel('Una frase bastante larga para la segunda columna de esta tabla', { colwidth: [30] }), cel('Anticonstitucionalissimamente', { colwidth: [30] })])] }, par('Despues')] };
  await abrir();
  await poner(docS);
  await enCelda(1, 0);
  await pliegue('Medidas');
  const antesS = JSON.stringify(await tabla0());
  await demora(2500);
  await botonPanel('ajustar').click(); await esperar(150);
  const ocup = await p.evaluate(() => { const b = document.querySelector('[data-tal-panel] [data-clave="tabla:ajustar"]'); return { busy: b.getAttribute('aria-busy'), dis: b.getAttribute('aria-disabled'), texto: b.textContent.trim() }; });
  verifica(ocup.busy === 'true' && ocup.dis === 'true' && ocup.texto === 'Midiendo…', 'mientras mide el boton esta ocupado (aria-busy, aria-disabled) y dice «Midiendo…»', ocup);
  /* los toques de mas van directos al boton (sin esperar a Playwright: con la maquina lenta el ajuste ya habria terminado) */
  await p.evaluate(() => { document.querySelector('[data-tal-panel] [data-clave="tabla:ajustar"]').click(); document.querySelector('[data-tal-panel] [data-clave="tabla:estaColumna"]').click(); });
  await esperar(700);
  verifica(/Midiendo/.test(await dicho()), 'y si tarda mas de 400 ms se dice «Midiendo…»', await dicho());
  await p.waitForFunction(() => /Tabla ajustada|Ya mide/.test(document.querySelector('[data-tal-dicho]').textContent), null, { timeout: 15000 });
  await esperar(300);
  const fin = await p.evaluate(() => { const b = document.querySelector('[data-tal-panel] [data-clave="tabla:ajustar"]'); return { busy: b.getAttribute('aria-busy'), dis: b.getAttribute('aria-disabled'), texto: b.textContent.trim() }; });
  verifica(fin.busy === null && fin.dis === null && fin.texto === 'Contenido' && /Tabla ajustada a lo escrito/.test(await dicho()), 'al terminar el boton vuelve a ser el de siempre y se dice el resultado', { fin, d: await dicho() });
  await deshacer();
  verifica(JSON.stringify(await tabla0()) === antesS, 'los toques de mas no empezaron otro ajuste: un solo «Deshacer» devuelve todo');

  console.log('S. lo que se escribe mientras se esperan las letras cuenta');
  await abrir();
  await poner(docS);
  await enCelda(1, 0);
  await pliegue('Medidas');
  await demora(2500);
  await botonPanel('ajustar').click(); await esperar(200);
  await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor; e.commands.addColumnAfter(); e.commands.insertContent('zz'); });
  await p.waitForFunction(() => /Tabla ajustada|Ya mide|cambió/.test(document.querySelector('[data-tal-dicho]').textContent), null, { timeout: 15000 });
  await esperar(300);
  const tS = await tabla0(), wS = tS.content[1].content.map((c) => c.attrs.colwidth && c.attrs.colwidth[0]), cajaS = (await geometria()).cajaMm;
  verifica(wS.length === 4 && wS.every((x) => typeof x === 'number') && sumar(wS) <= cajaS + 1e-6 && !/La tabla cambió/.test(await dicho()), 'una columna agregada mientras se esperaba entra en el ajuste (4 medidas, caben en la hoja)', { wS, d: await dicho() });

  console.log('S. la tabla desaparece mientras se espera: se dice');
  await abrir();
  await poner(docS);
  await enCelda(1, 0);
  await pliegue('Medidas');
  await demora(2500);
  await botonPanel('ajustar').click(); await esperar(150);
  await p.evaluate(() => { document.querySelector('.tal-fondo .flujo').editor.commands.deleteTable(); });
  await p.waitForFunction(() => /Tabla ajustada|Ya mide|cambió/.test(document.querySelector('[data-tal-dicho]').textContent), null, { timeout: 15000 });
  await esperar(200);
  verifica(/La tabla cambió; intenta otra vez/.test(await dicho()), 'si la tabla ya no esta, «La tabla cambió; intenta otra vez.»', await dicho());
}

/* ===== T. Un boton en una celda va a donde se le manda: centro, derecha, izquierda (2026-12-08) ===== */
if (SOLO.includes('T')) {
  console.log('T. el boton de una celda: izquierda, centro y derecha');
  const botonIr = (texto, extra = {}) => ({ type: 'boton', attrs: { texto, accion: 'enlace', enlace: 'https://example.com/', ...extra } });
  const docT = () => ({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([{ type: 'tableHeader', attrs: { colwidth: [60] }, content: [botonIr('Encabezado')] }, cel('Titulo', { colwidth: [60] }, 'tableHeader')]),
    fila([{ type: 'tableCell', attrs: { colwidth: [60] }, content: [botonIr('Cuerpo')] }, { type: 'tableCell', attrs: { colwidth: [60] }, content: [botonIr('Otro'), par('Texto de la celda')] }])
  ] }, botonIr('Fuera'), par('Despues')] });
  /* Se mide dentro de la pagina de la mesa o del marco de impresion: el boton frente a la caja de su celda (el borde de su relleno) */
  const MEDIR_BOTON = (raiz) => {
    const r = document.querySelector(raiz), celdas = [...r.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('th, td')]);
    const caja = (td, b) => { const c = td.getBoundingClientRect(), s = getComputedStyle(td), x = b.getBoundingClientRect(); const i = c.left + parseFloat(s.paddingLeft), d = c.right - parseFloat(s.paddingRight); return { izq: x.left - i, der: d - x.right, centro: (x.left + x.width / 2) - (i + d) / 2, ancho: x.width, celda: d - i, mlt: getComputedStyle(b).marginLeft, mrt: getComputedStyle(b).marginRight }; };
    const fuera = r.querySelector(':scope > .boton, :scope > a.boton, :scope > div.boton');
    const f = fuera ? (() => { const q = r.getBoundingClientRect(), x = fuera.getBoundingClientRect(); return { izq: x.left - q.left, der: q.right - x.right, centro: (x.left + x.width / 2) - (q.left + q.width / 2) }; })() : null;
    return { enc: caja(celdas[0][0], celdas[0][0].querySelector('.boton')), cuerpo: caja(celdas[1][0], celdas[1][0].querySelector('.boton')), otro: caja(celdas[1][1], celdas[1][1].querySelector('.boton')), fuera: f };
  };
  const aqui = () => p.evaluate(`(${MEDIR_BOTON})('.tal-fondo .flujo')`);
  const lugares = async () => { const t = await tabla0(); const q = (n) => n.content.find((x) => x.type === 'boton').attrs.alinear; return { enc: q(t.content[0].content[0]), cuerpo: q(t.content[1].content[0]), otro: q(t.content[1].content[1]) }; };
  const NOMBRE = { '': 'A la izquierda', izquierda: 'A la izquierda', centro: 'Centrar', derecha: 'A la derecha' };
  const mandar = async (selector, lugar) => {
    await p.locator(selector).first().click();
    await esperar(350);
    await p.locator(`[data-tal-panel] .tal-seg button[aria-label="${NOMBRE[lugar]}"]`).first().click();
    await esperar(450);
  };
  const SEL = { enc: '.tal-fondo .flujo th .boton', cuerpo: '.tal-fondo .flujo tr:nth-child(2) td:nth-child(1) .boton', otro: '.tal-fondo .flujo tr:nth-child(2) td:nth-child(2) .boton' };
  /* donde debe quedar, segun el lugar: la medida que cuenta y su valor */
  const queda = (m, lugar) => (lugar === 'centro' ? Math.abs(m.centro) <= 1 : lugar === 'derecha' ? Math.abs(m.der) <= 1 && m.izq > 20 : Math.abs(m.izq) <= 1 && m.der > 20);
  const dicen = (m, lugar) => ({ lugar, ...m });

  await abrir();
  await poner(docT());
  const inicio = await aqui();
  verifica(queda(inicio.enc, '') && queda(inicio.cuerpo, '') && queda(inicio.otro, '') && inicio.fuera && Math.abs(inicio.fuera.izq) <= 1, 'al nacer, los botones estan a la izquierda de su caja (en la celda y fuera)', inicio);

  for (const lugar of ['centro', 'derecha', 'izquierda']) {
    for (const k of ['enc', 'cuerpo', 'otro']) {
      await mandar(SEL[k], lugar);
      const l = await lugares(), m = await aqui();
      verifica(l[k] === lugar, `${k} (${lugar}): el modelo guarda su lugar (la izquierda se guarda como «izquierda», para ganarle a una celda centrada)`, l);
      verifica(queda(m[k], lugar), `${k}: en la mesa el boton queda ${lugar === 'centro' ? 'en el centro de su celda (1 px)' : lugar === 'derecha' ? 'pegado al lado derecho de su celda (1 px)' : 'pegado al lado izquierdo de su celda (1 px)'}`, dicen(m[k], lugar));
    }
  }
  /* Todo en el mismo orden que lo pidio: centro, derecha, izquierda, y cada cambio es un solo Ctrl+Z */
  await mandar(SEL.cuerpo, 'derecha');
  await deshacer();
  verifica((await lugares()).cuerpo === 'izquierda' && queda((await aqui()).cuerpo, ''), 'un solo «Deshacer» devuelve el boton de la celda a su lugar de antes', [await lugares(), (await aqui()).cuerpo]);
  await rehacer();
  verifica((await lugares()).cuerpo === 'derecha' && queda((await aqui()).cuerpo, 'derecha'), 'y «Rehacer» lo vuelve a mandar a la derecha');

  /* Para el resto: encabezado al centro, cuerpo a la derecha, otro (con su parrafo) al centro */
  await mandar(SEL.enc, 'centro'); await mandar(SEL.otro, 'centro');
  verifica(JSON.stringify(await lugares()) === JSON.stringify({ enc: 'centro', cuerpo: 'derecha', otro: 'centro' }), 'quedan: encabezado al centro, cuerpo a la derecha, otro al centro', await lugares());
  /* el boton de afuera del cuadro se manda igual, y el panel dice donde esta cada uno */
  await mandar('.tal-fondo .flujo > .boton', 'derecha');
  let m = await aqui();
  verifica(m.fuera && Math.abs(m.fuera.der) <= 1, 'fuera de la tabla, a la derecha: lo de siempre sigue igual', m.fuera);
  await p.locator(SEL.cuerpo).first().click(); await esperar(300);
  const marcado = await p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] .tal-seg button[aria-pressed="true"]')].map((b) => b.getAttribute('aria-label')));
  verifica(marcado.includes('A la derecha'), 'el panel del boton de la celda marca «A la derecha»', marcado);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/t-t1-mesa.png` });

  /* guardar, salir y volver a abrir el libro: el lugar de cada boton esta donde estaba */
  const antesGuardar = JSON.stringify(await lugares());
  await p.evaluate(() => window.__taller.guardarObra());
  await esperar(500);
  await p.locator('[data-tal-volver]').click();
  await p.waitForSelector('.tal-obra', { timeout: 60000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await esperar(1500);
  verifica(JSON.stringify(await lugares()) === antesGuardar, 'al guardar y volver a abrir el libro, cada boton conserva su lugar', [antesGuardar, await lugares()]);
  m = await aqui();
  verifica(queda(m.enc, 'centro') && queda(m.cuerpo, 'derecha') && queda(m.otro, 'centro'), 'y se ven donde estaban (centro, derecha, centro) en la mesa', m);

  /* la hoja de impresion: el PDF y «Ver como libro» arman con el mismo css */
  await p.locator('[data-tal-imprimir]').click();
  let marco = null;
  for (let i = 0; i < 80 && !marco; i++) { await esperar(250); marco = p.frames().find((q) => q.url().includes('/taller-hoja/')); }
  await esperar(3500);
  marco = p.frames().find((q) => q.url().includes('/taller-hoja/'));
  const hojaPdf = await marco.evaluate(`(${MEDIR_BOTON})('.flujo-pdf')`);
  verifica(queda(hojaPdf.enc, 'centro') && queda(hojaPdf.cuerpo, 'derecha') && queda(hojaPdf.otro, 'centro'), 'la hoja de impresion (el PDF) los pone en el mismo lugar', hojaPdf);
  const dentroPdf = await marco.evaluate(() => [...document.querySelectorAll('.flujo-pdf td .boton, .flujo-pdf th .boton')].map((b) => b.className));
  verifica(dentroPdf.length === 3 && dentroPdf.filter((c) => /boton--centro/.test(c)).length === 2 && dentroPdf.filter((c) => /boton--derecha/.test(c)).length === 1, 'y sus clases de lugar viajan al PDF', dentroPdf);
  await ctx.pages().find((q) => q !== p)?.close();

  /* el texto de las celdas (y del encabezado) tambien va donde se le manda con la cinta; el boton de al lado no se mueve */
  console.log('T. el texto de una celda y de un encabezado con la cinta');
  await abrir();
  await poner({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([{ type: 'tableHeader', attrs: { colwidth: [60] }, content: [par('Encabezado')] }, { type: 'tableHeader', attrs: { colwidth: [60] }, content: [par('Otro')] }]),
    fila([{ type: 'tableCell', attrs: { colwidth: [60] }, content: [par('Cuerpo')] }, { type: 'tableCell', attrs: { colwidth: [60] }, content: [botonIr('Al lado'), par('Texto')] }])
  ] }, par('Despues')] });
  const texto = (f, c) => p.evaluate(([fi, ci]) => { const td = [...document.querySelectorAll('.tal-fondo .flujo tr')][fi].querySelectorAll('th, td')[ci], pr = [...td.querySelectorAll('p')].pop(), s = getComputedStyle(td), r = document.createRange(); r.selectNodeContents(pr); const x = r.getBoundingClientRect(), c0 = td.getBoundingClientRect(), i = c0.left + parseFloat(s.paddingLeft), d = c0.right - parseFloat(s.paddingRight); return { izq: x.left - i, der: d - x.right, centro: (x.left + x.width / 2) - (i + d) / 2 }; }, [f, c]);
  const alinear = async (valor) => { await p.locator(`[data-b-alinear="${valor}"]`).first().click(); await esperar(350); };
  const parrafoDe = async (f, c) => { const t = await tabla0(); const pr = t.content[f].content[c].content.filter((n) => n.type === 'paragraph').pop(); return (pr.attrs || {}).alinear || ''; };
  for (const [f, c, nombre] of [[0, 0, 'encabezado'], [1, 0, 'cuerpo'], [1, 1, 'cuerpo junto a un boton']]) {
    await enCelda(f, c);
    if (f === 1 && c === 1) { await p.locator('.tal-fondo .flujo tr:nth-child(2) td:nth-child(2) p').click(); await esperar(250); }
    const antesBoton = f === 1 && c === 1 ? (await p.evaluate(() => document.querySelector('.tal-fondo .flujo tr:nth-child(2) td:nth-child(2) .boton').getBoundingClientRect().left)) : null;
    await alinear('centro');
    verifica(await parrafoDe(f, c) === 'centro' && Math.abs((await texto(f, c)).centro) <= 1.5, `${nombre}: «Centrar» de la cinta pone su texto en medio de la celda`, [await parrafoDe(f, c), await texto(f, c)]);
    await alinear('derecha');
    verifica(await parrafoDe(f, c) === 'derecha' && Math.abs((await texto(f, c)).der) <= 1.5, `${nombre}: «A la derecha» de la cinta lo pone al lado derecho`, [await parrafoDe(f, c), await texto(f, c)]);
    await alinear('izquierda');
    verifica(await parrafoDe(f, c) === 'izquierda' && Math.abs((await texto(f, c)).izq) <= 1.5, `${nombre}: «A la izquierda» de la cinta lo pone al lado izquierdo`, [await parrafoDe(f, c), await texto(f, c)]);
    if (antesBoton !== null) verifica(Math.abs(antesBoton - (await p.evaluate(() => document.querySelector('.tal-fondo .flujo tr:nth-child(2) td:nth-child(2) .boton').getBoundingClientRect().left))) < 0.5, 'y el boton de al lado no se movio con el texto');
  }
  /* Un clic en el boton lo ELIGE (abre su panel «Botón»): desde ese momento los botones de alinear de la cinta le hablan a EL (como en Word), no al parrafo donde
     quedo el cursor. La parte U lo mide entero; aqui solo que el boton elegido va con la cinta y que el texto ya no se movio. */
  await p.locator('.tal-fondo .flujo tr:nth-child(2) td:nth-child(2) .boton').click(); await esperar(300);
  const lugarDelBoton = async () => (await tabla0()).content[1].content[1].content.find((x) => x.type === 'boton').attrs.alinear;
  const textoAntes = await parrafoDe(1, 1);
  await alinear('centro');
  verifica(await lugarDelBoton() === 'centro' && await parrafoDe(1, 1) === textoAntes, 'con el boton elegido, «Centrar» de la cinta lo manda a el (y no al parrafo de al lado)', [await lugarDelBoton(), textoAntes, await parrafoDe(1, 1)]);
  await alinear('derecha');
  verifica(await lugarDelBoton() === 'derecha' && await parrafoDe(1, 1) === textoAntes, 'y «A la derecha» tambien', [await lugarDelBoton(), await parrafoDe(1, 1)]);
}

/* ===== U. El boton sigue a su celda, y la cinta manda al boton elegido (2026-12-08) ===== */
if (SOLO.includes('U')) {
  console.log('U. el boton sigue a la celda alineada, y los botones de alinear de la cinta mandan al boton elegido');
  const bt = (texto, extra = {}) => ({ type: 'boton', attrs: { texto, accion: 'enlace', enlace: 'https://example.com/', ...extra } });
  const dc = (t, extra = [], a = {}, tipo = 'tableCell') => ({ type: tipo, attrs: { colwidth: [36], ...a }, content: [par(t), ...extra] });
  const docU = () => ({ type: 'doc', content: [par('Antes'), { type: 'table', attrs: {}, content: [
    fila([dc('Cab', [bt('CabSigue')], {}, 'tableHeader'), dc('Cab2', [], {}, 'tableHeader'), dc('Cab3', [], {}, 'tableHeader')]),
    fila([dc('Uno', [bt('Sigue')]), dc('Dos', [bt('Propio', { alinear: 'izquierda' })]), dc('Tres', [bt('Centro', { alinear: 'centro' })])])
  ] }, par('Fuera'), bt('Suelto'), par('Despues')] });
  /* Las cajas: cada boton frente a su celda (el borde de su relleno) o frente a la caja del texto de la pagina, para los de afuera */
  const MEDIR_U = (raiz) => {
    const r = document.querySelector(raiz), celdas = [...r.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('th, td')]), salida = {};
    const caja = (td, b) => { const c = td.getBoundingClientRect(), s = getComputedStyle(td), x = b.getBoundingClientRect(), i = c.left + parseFloat(s.paddingLeft), d = c.right - parseFloat(s.paddingRight); return { izq: x.left - i, der: d - x.right, centro: (x.left + x.width / 2) - (i + d) / 2, ancho: x.width, celda: d - i }; };
    for (const [nombre, f, c] of [['cab', 0, 0], ['sigue', 1, 0], ['propio', 1, 1], ['centro', 1, 2]]) { const b = celdas[f][c].querySelector('.boton'); salida[nombre] = b ? caja(celdas[f][c], b) : null; }
    const fuera = r.querySelector(':scope > .boton, :scope > a.boton, :scope > div.boton');
    if (fuera) { const q = r.getBoundingClientRect(), x = fuera.getBoundingClientRect(); salida.fuera = { izq: x.left - q.left, der: q.right - x.right, centro: (x.left + x.width / 2) - (q.left + q.width / 2), ancho: x.width }; }
    return salida;
  };
  const aquiU = () => p.evaluate(`(${MEDIR_U})('.tal-fondo .flujo')`);
  const en = (m, lugar) => (lugar === 'centro' ? Math.abs(m.centro) <= 1 : lugar === 'derecha' ? Math.abs(m.der) <= 1 && m.izq > 20 : Math.abs(m.izq) <= 1 && m.der > 20);
  const lugaresU = async () => {
    const j = await json(), t = j.content.find((n) => n.type === 'table'), b = (c) => (c.content.find((x) => x.type === 'boton') || { attrs: {} }).attrs.alinear;
    return { cab: b(t.content[0].content[0]), sigue: b(t.content[1].content[0]), propio: b(t.content[1].content[1]), centro: b(t.content[1].content[2]), fuera: j.content.find((x) => x.type === 'boton').attrs.alinear };
  };
  const celdasU = async () => { const t = await tabla0(); return t.content.map((f) => f.content.map((c) => (c.attrs && c.attrs.alinear) || '')); };
  /* El cursor en el texto de una celda (un clic de verdad) y «Celda → Alinear» del panel de la tabla */
  const alinearCelda = async (f, c, nombre) => {
    await p.locator('.tal-fondo .flujo tr').nth(f).locator('th, td').nth(c).locator('p').first().click();
    await esperar(300);
    await pliegue('Celda');
    await p.locator(`[data-tal-panel] [role="group"][aria-label="Alinear"] button[aria-label="${nombre}"]`).first().click();
    await esperar(450);
  };
  const SELU = { cab: '.tal-fondo .flujo tr:nth-child(1) td .boton, .tal-fondo .flujo th .boton', sigue: '.tal-fondo .flujo tr:nth-child(2) td:nth-child(1) .boton', propio: '.tal-fondo .flujo tr:nth-child(2) td:nth-child(2) .boton', centro: '.tal-fondo .flujo tr:nth-child(2) td:nth-child(3) .boton', fuera: '.tal-fondo .flujo > .boton' };
  const elegirU = async (k) => { await p.locator(SELU[k]).first().click(); await esperar(350); };
  /* La cinta: sus botones de alinear (aria-pressed) y cual esta marcado */
  const cintaMarcada = () => p.evaluate(() => [...document.querySelectorAll('[data-b-alinear]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.bAlinear));
  const panelMarcado = () => p.evaluate(() => [...document.querySelectorAll('[data-tal-panel] .tal-seg button[aria-pressed="true"]')].map((b) => b.getAttribute('aria-label')));
  const cinta = async (valor) => { await p.locator(`[data-b-alinear="${valor}"]`).first().click(); await esperar(450); };
  const dice = (m, lugar) => ({ lugar, ...m });

  await abrir();
  await poner(docU());
  let m = await aquiU();
  verifica(en(m.cab, 'izquierda') && en(m.sigue, 'izquierda') && en(m.propio, 'izquierda') && en(m.centro, 'centro'), 'al nacer: sin alinear a la izquierda, y el que tiene lugar propio en el centro', m);

  /* ---- 1. La celda manda al boton que no tiene lugar propio ---- */
  await alinearCelda(1, 0, 'Centrar');
  m = await aquiU();
  verifica((await celdasU())[1][0] === 'centro' && en(m.sigue, 'centro'), 'celda del cuerpo «Centrar»: el boton sin lugar propio va al centro de su celda (1 px)', [await celdasU(), dice(m.sigue, 'centro')]);
  verifica((await lugaresU()).sigue === '', 'y su dato sigue siendo «sin lugar» (no se le escribio nada: es la celda la que manda)', await lugaresU());
  await alinearCelda(1, 0, 'A la derecha');
  m = await aquiU();
  verifica((await celdasU())[1][0] === 'derecha' && en(m.sigue, 'derecha'), 'la misma celda «A la derecha»: el boton va al lado derecho (1 px)', dice(m.sigue, 'derecha'));
  await alinearCelda(1, 1, 'A la derecha'); await alinearCelda(1, 2, 'A la derecha');
  m = await aquiU();
  verifica(en(m.propio, 'izquierda'), 'un boton con su propio lugar «izquierda» NO sigue a la celda de la derecha', dice(m.propio, 'izquierda'));
  verifica(en(m.centro, 'centro'), 'un boton con su propio lugar «centro» tampoco', dice(m.centro, 'centro'));
  await alinearCelda(0, 0, 'Centrar');
  m = await aquiU();
  verifica(en(m.cab, 'centro'), 'una celda de ENCABEZADO centrada: su boton va al centro', dice(m.cab, 'centro'));
  await alinearCelda(1, 0, 'A la izquierda');
  m = await aquiU();
  verifica(en(m.sigue, 'izquierda'), 'la celda «A la izquierda»: el boton vuelve a la izquierda', dice(m.sigue, 'izquierda'));
  /* un solo Ctrl+Z por cambio de la celda, y el boton la sigue en el camino de vuelta */
  await alinearCelda(1, 0, 'Centrar');
  await deshacer();
  m = await aquiU();
  verifica((await celdasU())[1][0] === 'izquierda' && en(m.sigue, 'izquierda'), 'un solo «Deshacer» deja la celda como estaba y su boton a la izquierda', [await celdasU(), dice(m.sigue, 'izquierda')]);
  await rehacer();
  m = await aquiU();
  verifica((await celdasU())[1][0] === 'centro' && en(m.sigue, 'centro'), '«Rehacer» lo vuelve al centro', dice(m.sigue, 'centro'));
  /* ---- el panel del boton dice donde esta DE VERDAD ---- */
  await elegirU('sigue');
  verifica((await panelMarcado()).includes('Centrar') && !(await panelMarcado()).includes('A la izquierda'), 'el panel «Botón» de uno sin lugar en una celda centrada marca «Centrar» (donde esta)', await panelMarcado());
  verifica(JSON.stringify(await cintaMarcada()) === '["centro"]', 'y la cinta marca solo «Centrar»', await cintaMarcada());
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/u-1-celda-centrada.png`, clip: { x: 0, y: 0, width: 1280, height: 700 } });

  /* ---- 2. La cinta manda al boton elegido ---- */
  await cinta('derecha');
  m = await aquiU();
  let l = await lugaresU();
  verifica(l.sigue === 'derecha' && en(m.sigue, 'derecha'), 'con el boton elegido (en una celda), «A la derecha» de la cinta pone SU lugar y lo lleva al lado derecho (1 px)', [l, dice(m.sigue, 'derecha')]);
  verifica(JSON.stringify(await cintaMarcada()) === '["derecha"]' && (await panelMarcado()).includes('A la derecha'), 'la cinta y el panel marcan «A la derecha» a la vez', [await cintaMarcada(), await panelMarcado()]);
  verifica((await celdasU())[1][0] === 'centro', 'la celda no cambio', await celdasU());
  await cinta('izquierda');
  m = await aquiU(); l = await lugaresU();
  verifica(l.sigue === 'izquierda' && en(m.sigue, 'izquierda'), '«A la izquierda» de la cinta gana a una celda centrada (queda a la izquierda, su lugar es «izquierda»)', [l, dice(m.sigue, 'izquierda')]);
  await cinta('centro');
  m = await aquiU(); l = await lugaresU();
  verifica(l.sigue === 'centro' && en(m.sigue, 'centro'), '«Centrar» de la cinta: su lugar es «centro»', [l, dice(m.sigue, 'centro')]);
  await cinta('derecha');
  await deshacer();
  m = await aquiU(); l = await lugaresU();
  verifica(l.sigue === 'centro' && en(m.sigue, 'centro') && JSON.stringify(await cintaMarcada()) === '["centro"]', 'un solo «Deshacer» devuelve el boton al paso de antes, y la cinta lo marca', [l, dice(m.sigue, 'centro'), await cintaMarcada()]);
  await rehacer();
  m = await aquiU();
  verifica((await lugaresU()).sigue === 'derecha' && en(m.sigue, 'derecha'), '«Rehacer» lo manda otra vez a la derecha', dice(m.sigue, 'derecha'));
  const antesJ = JSON.stringify([await lugaresU(), await celdasU(), (await json()).content.map((n) => (n.attrs || {}).alinear || '')]);
  await cinta('justificado');
  const despuesJ = JSON.stringify([await lugaresU(), await celdasU(), (await json()).content.map((n) => (n.attrs || {}).alinear || '')]);
  verifica(antesJ === despuesJ, '«Justificar» con un boton elegido no mueve nada (ni el boton, ni su celda, ni un parrafo): un boton no se justifica', [antesJ, despuesJ]);
  verifica((await p.locator('[data-tal-estado], [data-tal-aviso], [role="status"]').allTextContents()).join(' ').includes('Un botón va'), 'y lo dice con palabras sencillas', await p.locator('[data-tal-estado], [data-tal-aviso], [role="status"]').allTextContents());
  verifica(JSON.stringify(await cintaMarcada()) === '["derecha"]', 'la cinta sigue marcando donde esta el boton', await cintaMarcada());

  /* ---- los otros botones de la tabla: el encabezado, el de lugar propio ---- */
  await elegirU('propio');
  verifica(JSON.stringify(await cintaMarcada()) === '["izquierda"]', 'un boton con lugar propio «izquierda» en una celda a la derecha: la cinta marca «izquierda»', await cintaMarcada());
  await cinta('centro');
  m = await aquiU();
  verifica((await lugaresU()).propio === 'centro' && en(m.propio, 'centro'), 'y la cinta lo manda al centro', dice(m.propio, 'centro'));
  /* y al reves: lo que se manda desde el panel «Botón» tambien lo marca la cinta, al momento */
  await p.locator('[data-tal-panel] .tal-seg button[aria-label="A la derecha"]').first().click(); await esperar(450);
  m = await aquiU();
  verifica((await lugaresU()).propio === 'derecha' && en(m.propio, 'derecha') && JSON.stringify(await cintaMarcada()) === '["derecha"]', 'desde el panel «Botón», «A la derecha»: la cinta lo marca al momento', [await lugaresU(), await cintaMarcada()]);
  await p.locator('[data-tal-panel] .tal-seg button[aria-label="A la izquierda"]').first().click(); await esperar(450);
  m = await aquiU();
  verifica((await lugaresU()).propio === 'izquierda' && en(m.propio, 'izquierda') && JSON.stringify(await cintaMarcada()) === '["izquierda"]', 'y «A la izquierda» del panel se guarda como «izquierda» (no vacio) y la cinta lo marca', [await lugaresU(), await cintaMarcada()]);
  await elegirU('cab');
  await cinta('derecha');
  m = await aquiU();
  verifica((await lugaresU()).cab === 'derecha' && en(m.cab, 'derecha'), 'el boton de una celda de encabezado tambien (a la derecha)', dice(m.cab, 'derecha'));
  /* con el teclado de verdad: un solo Ctrl+Z devuelve el lugar de antes (era «sin lugar»: lo lleva su celda), Ctrl+Y lo vuelve a mandar */
  await p.keyboard.press('Control+z'); await esperar(500);
  m = await aquiU();
  verifica((await lugaresU()).cab === '' && en(m.cab, 'centro'), 'Ctrl+Z (el teclado) deshace el cambio de la cinta en un solo paso (queda «sin lugar»: su celda de encabezado esta centrada y lo lleva)', [await lugaresU(), dice(m.cab, 'centro')]);
  await p.keyboard.press('Control+y'); await esperar(500);
  verifica((await lugaresU()).cab === 'derecha' && en((await aquiU()).cab, 'derecha'), 'y Ctrl+Y lo vuelve a mandar a la derecha', await lugaresU());

  /* ---- 3. Un boton en un parrafo normal (fuera de la tabla) ---- */
  await elegirU('fuera');
  m = await aquiU();
  verifica((await lugaresU()).fuera === '' && en(m.fuera, 'izquierda') && JSON.stringify(await cintaMarcada()) === '["izquierda"]', 'un boton de siempre (sin lugar) fuera de la tabla: a la izquierda, y la cinta marca «izquierda»', [dice(m.fuera, 'izquierda'), await cintaMarcada()]);
  await cinta('centro');
  m = await aquiU();
  verifica((await lugaresU()).fuera === 'centro' && en(m.fuera, 'centro'), 'fuera de la tabla: «Centrar» de la cinta lo pone en el centro de la hoja', dice(m.fuera, 'centro'));
  await cinta('derecha');
  m = await aquiU();
  verifica((await lugaresU()).fuera === 'derecha' && en(m.fuera, 'derecha'), '«A la derecha»', dice(m.fuera, 'derecha'));
  await cinta('izquierda');
  m = await aquiU();
  verifica((await lugaresU()).fuera === 'izquierda' && en(m.fuera, 'izquierda'), '«A la izquierda»', dice(m.fuera, 'izquierda'));
  const parrafosAntes = (await json()).content.filter((n) => n.type === 'paragraph').map((n) => (n.attrs || {}).alinear || '');
  verifica(parrafosAntes.every((x) => x === ''), 'los parrafos de la hoja no se movieron con la cinta', parrafosAntes);

  /* ---- 4. Con el cursor en el texto, la cinta alinea el texto como siempre ---- */
  const antesBotones = JSON.stringify(await lugaresU()), posAntes = JSON.stringify(await aquiU());
  await p.locator('.tal-fondo .flujo > p', { hasText: 'Fuera' }).click(); await esperar(300);
  await cinta('centro');
  const parr = (await json()).content.filter((n) => n.type === 'paragraph').map((n) => (n.attrs || {}).alinear || '');
  verifica(parr[1] === 'centro' && JSON.stringify(await lugaresU()) === antesBotones && JSON.stringify(await aquiU()) === posAntes, 'tras elegir un boton, un clic en un texto y «Centrar»: se centra el parrafo y ningun boton se mueve', [parr, await lugaresU()]);
  verifica(JSON.stringify(await cintaMarcada()) === '["centro"]', 'la cinta marca el parrafo', await cintaMarcada());
  await cinta('centro');
  await p.locator('.tal-fondo .flujo tr').nth(1).locator('td').nth(0).locator('p').first().click(); await esperar(300);
  await cinta('derecha');
  const pc = (await tabla0()).content[1].content[0].content.find((x) => x.type === 'paragraph');
  verifica((pc.attrs || {}).alinear === 'derecha' && JSON.stringify(await lugaresU()) === antesBotones, 'con el cursor en el texto de una celda, la cinta alinea ese texto (y no el boton de su celda)', [pc.attrs, await lugaresU()]);

  /* ---- 5. Una seleccion de nodo (con el teclado): el boton esta elegido sin su panel ---- */
  await p.locator('.tal-fondo .flujo > p', { hasText: 'Fuera' }).click(); await esperar(250);
  await p.keyboard.press('End'); await p.keyboard.press('ArrowRight'); await esperar(300);
  const seleccion = await p.evaluate(() => { const e = document.querySelector('.tal-fondo .flujo').editor, s = e.state.selection; return s.node ? s.node.type.name : s.constructor.name; });
  verifica(seleccion === 'boton', 'con el teclado, la flecha se detiene en el boton (seleccion de nodo)', seleccion);
  verifica(JSON.stringify(await cintaMarcada()) === '["izquierda"]', 'la cinta marca el lugar del boton seleccionado', await cintaMarcada());
  await cinta('centro');
  m = await aquiU();
  verifica((await lugaresU()).fuera === 'centro' && en(m.fuera, 'centro'), 'con el boton seleccionado por teclado, «Centrar» de la cinta lo manda a el', [await lugaresU(), dice(m.fuera, 'centro')]);
  await cinta('izquierda');

  /* ---- 6. Guardar, volver a abrir, y la hoja de impresion ---- */
  /* Un libro limpio: celda 1-0 centrada (su boton la sigue), celda 1-1 a la derecha (su boton «izquierda» propio no), la 1-2 sin alinear (su boton «centro» propio) */
  await poner(docU());
  await alinearCelda(1, 0, 'Centrar'); await alinearCelda(1, 1, 'A la derecha');
  await elegirU('cab'); await cinta('derecha');
  const lugaresAntes = JSON.stringify(await lugaresU()), celdasAntes = JSON.stringify(await celdasU());
  await p.evaluate(() => window.__taller.guardarObra());
  await esperar(500);
  await p.locator('[data-tal-volver]').click();
  await p.waitForSelector('.tal-obra', { timeout: 60000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await esperar(1500);
  verifica(JSON.stringify(await lugaresU()) === lugaresAntes && JSON.stringify(await celdasU()) === celdasAntes, 'al guardar y volver a abrir: cada boton y cada celda conservan su lugar', [lugaresAntes, await lugaresU()]);
  const mesaU = await aquiU();
  verifica(en(mesaU.sigue, 'centro') && en(mesaU.cab, 'derecha') && en(mesaU.propio, 'izquierda') && en(mesaU.centro, 'centro'), 'y se ven donde estaban en la mesa (el de la celda centrada al centro, el de lugar propio a la izquierda en una celda a la derecha)', mesaU);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/u-2-despues-de-abrir.png`, clip: { x: 0, y: 0, width: 1280, height: 700 } });
  await p.locator('[data-tal-imprimir]').click();
  let marcoU = null;
  for (let i = 0; i < 80 && !marcoU; i++) { await esperar(250); marcoU = p.frames().find((q) => q.url().includes('/taller-hoja/')); }
  await esperar(3500);
  marcoU = p.frames().find((q) => q.url().includes('/taller-hoja/'));
  const hojaU = await marcoU.evaluate(`(${MEDIR_U})('.flujo-pdf')`);
  verifica(en(hojaU.sigue, 'centro') && en(hojaU.cab, 'derecha') && en(hojaU.propio, 'izquierda') && en(hojaU.centro, 'centro') && hojaU.fuera && en(hojaU.fuera, 'izquierda'), 'la hoja de impresion (PDF) los pone en los mismos lugares que la mesa', hojaU);
  const clasesU = await marcoU.evaluate(() => [...document.querySelectorAll('.flujo-pdf td, .flujo-pdf th')].map((c) => c.className).filter((k) => /tb-al-/.test(k)));
  verifica(clasesU.length === 2 && /tb-al-centro/.test(clasesU[0]) && /tb-al-derecha/.test(clasesU[1]), 'y cada celda lleva su clase al PDF (la centrada y la de la derecha, nada mas)', clasesU);
  await ctx.pages().find((q) => q !== p)?.close();
}

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`); fallos.forEach((x) => console.log('  MAL:', x));
process.exit(fallos.length ? 1 : 0);
