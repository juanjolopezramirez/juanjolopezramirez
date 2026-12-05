/* PRUEBA EN NAVEGADOR: cada lista desplegable del Taller se abre con UN solo clic.
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-desplegables.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright),
   PLAYWRIGHT_CORE (ruta de playwright-core si no esta instalado aqui). Sale con codigo 1 si algo falla.

   Cubre lo que se rompia con "pide doble clic": un scroll que seguia rodando cerraba la lista recien abierta, el clic
   sobre el nombre del campo no abria, Escape no cerraba una lista abierta con el raton, y un clic enseguida de otro
   se perdia por un reloj. Prueba la cinta (cada pestana y cada menu), la ventana de estilo de las notas y el panel
   de la derecha. */
import { pathToFileURL } from 'node:url';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;

const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(`pageerror: ${(e.stack || e.message).slice(0, 300)}`));

const fallos = [];
let bien = 0;
const verifica = (cond, mensaje, detalle) => { if (cond) bien++; else fallos.push(detalle === undefined ? mensaje : `${mensaje} :: ${JSON.stringify(detalle)}`); };
const esperar = (ms) => p.waitForTimeout(ms);

async function arrancar() {
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
  await p.waitForSelector('.tal-obra', { timeout: 120000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  /* Lo que pasa en la pagina, con su objetivo: sirve para explicar un fallo */
  await p.evaluate(() => {
    window.__ev = [];
    const nombre = (t) => (!t ? '?' : t === document ? 'document' : `${(t.tagName || '?').toLowerCase()}${typeof t.className === 'string' && t.className ? `.${t.className.split(' ')[0]}` : ''}`);
    for (const tipo of ['pointerdown', 'click', 'beforetoggle', 'scroll', 'keydown']) {
      addEventListener(tipo, (e) => window.__ev.push(`${Math.round(performance.now())} ${tipo} ${nombre(e.target)}${e.newState ? ` ${e.newState}` : ''}${e.key ? ` ${e.key}` : ''}`), true);
    }
  });
}

/* ---- Lo que se mira ---- */
/* Una lista propia (boton con aria-expanded), la flechita de un campo, un color o un select de Windows */
const estaAbierto = (sel) => p.evaluate((sel) => {
  const n = document.querySelector(sel);
  if (!n) return 'nada';
  if (n.tagName === 'SUMMARY') return n.parentElement.open;
  if (n.classList.contains('tal-sel')) return n.getAttribute('aria-expanded') === 'true';
  if (n.classList.contains('tal-sel__abrir')) return n.parentElement.querySelector('.tal-sel__lista').matches(':popover-open');
  if (n.classList.contains('tal-color__boton')) return !!n.popoverTargetElement && n.popoverTargetElement.matches(':popover-open');
  if (n.matches('select')) return n.matches(':open');
  return 'raro';
}, sel);
const eventos = () => p.evaluate(() => window.__ev.slice(-14));
const limpiarEventos = () => p.evaluate(() => { window.__ev.length = 0; });
const centro = async (sel) => {
  const b = await p.locator(sel).first().boundingBox();
  return b && { x: b.x + b.width / 2, y: b.y + b.height / 2, caja: b };
};
const cerrarTodo = async () => {
  await p.evaluate(() => {
    document.querySelectorAll(':popover-open').forEach((x) => x.hidePopover());
    document.querySelectorAll('details[open]').forEach((d) => { d.open = false; });
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  });
  await esperar(250);
};
/* Un clic de verdad: el raton se mueve, baja, espera un poco y sube */
const clic = (x, y, delay = 80) => p.mouse.click(x, y, { delay });
const listaDe = (sel) => `${sel} ~ .tal-sel__lista, ${sel} + .tal-sel__lista`;

await arrancar();

/* ================= A. Un clic abre cada lista de la cinta (cada pestana, cada menu) ================= */
let probados = 0;
const saltados = [];
const vistos = new Set();
for (const pasada of (process.env.PASADAS ? process.env.PASADAS.split(',') : ['inicio', 'insertar', 'diseno', 'diseno+'])) {
  const pestana = pasada.replace('+', '');
  await cerrarTodo();
  await p.locator(`[data-pestana="${pestana}"]`).click();
  await esperar(300);
  /* Algunos grupos del menu (la palabra y el formato de los numeros, el encabezado) estan escondidos hasta marcar su casilla: se marcan para probar tambien esas listas */
  if (pasada === 'diseno+') {
    await p.evaluate(() => document.querySelectorAll('[data-grupo="diseno"] input[name="rotuloVer"], [data-grupo="diseno"] input[name="cabezaVer"]').forEach((cb) => { if (!cb.checked) cb.click(); }));
    await esperar(800);
  }
  const controles = await p.evaluate((pestana) => {
    let k = window.__k || 0;
    const sal = [];
    for (const n of document.querySelectorAll(`[data-grupo="${pestana}"] :is(.tal-sel, .tal-sel__abrir, .tal-color__boton, summary)`)) {
      n.dataset.f0 = String(++k);
      const d = n.closest('details');
      sal.push({ id: k, resumen: n.matches('summary'), menu: !n.matches('summary') && d ? (d.dataset.f0m = d.dataset.f0m || `m${++k}`) : '', nombre: (n.getAttribute('aria-label') || n.textContent || '').trim().slice(0, 90) });
    }
    window.__k = k;
    return sal;
  }, pestana);
  for (const c of controles) {
    /* El nombre dice tambien el valor («Combinacion: Personalizado»): la identidad es lo de antes de los dos puntos */
    const clave = `${pestana}|${c.nombre.split(':')[0]}`;
    if (vistos.has(clave)) continue;
    await cerrarTodo();
    if (c.menu) await p.locator(`[data-f0m="${c.menu}"] > summary`).first().click({ timeout: 4000 });
    await esperar(200);
    const sel = `[data-f0="${c.id}"]`;
    /* Fuera de la ventana por abajo o por un lado: se trae a la vista antes de decidir que no se puede tocar */
    await p.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
    const pos = await centro(sel);
    const visible = pos && await p.evaluate(([x, y, sel]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest(sel); }, [pos.x, pos.y, sel]);
    if (!visible) {
      if (!saltados.includes(clave)) saltados.push(clave);
      if (process.env.DEPURAR) console.log('saltado', clave, JSON.stringify(pos && pos.caja), await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}.${String(e.className).slice(0, 30)}` : null; }, [pos ? pos.x : 0, pos ? pos.y : 0]));
      continue;
    }
    await clic(pos.x, pos.y, 90);
    await esperar(450);
    probados++;
    vistos.add(clave);
    for (let k = saltados.indexOf(clave); k >= 0; k = saltados.indexOf(clave)) saltados.splice(k, 1);
    verifica(await estaAbierto(sel) === true, `un clic abre «${c.nombre}» (${pestana})`, await eventos());
  }
}
verifica(probados >= 40, `se probaron al menos 40 controles de la cinta (fueron ${probados})`);
/* Lo unico que puede quedar sin tocar son las listas de las ventanas (ajustes e indice), que se prueban aparte en la seccion I */
verifica(saltados.every((n) => /Idioma|Va antes de/.test(n)), 'ninguna lista de la cinta quedo sin probar', saltados);

/* ================= B. Un scroll que sigue rodando no cierra la lista; la lista sigue a su boton ================= */
await cerrarTodo();
await p.locator('[data-pestana="diseno"]').click();
/* Un menu mas alto que su caja (letra grande, zoom, otro idioma): hace scroll */
const estilo = await p.addStyleTag({ content: '.tal-b-panel { max-height: 150px !important; }' });
await p.locator('summary', { hasText: 'Números e índice' }).click();
await esperar(400);
const BOTON = 'details[open] button.tal-sel[aria-label^="La página 1"]';
const PANEL = 'details[open] > .tal-b-panel';
const medidas = () => p.evaluate(([b, pa]) => {
  const r = document.querySelector(b).getBoundingClientRect(), l = document.querySelector(b).nextElementSibling;
  const pr = document.querySelector(pa).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, pTop: pr.top, pBottom: pr.bottom, listaTop: l.getBoundingClientRect().top, listaAbierta: l.matches(':popover-open'), exp: document.querySelector(b).getAttribute('aria-expanded') };
}, [BOTON, PANEL]);
{
  const m0 = await medidas();
  verifica(m0.pBottom - m0.pTop < 200, 'el menu de prueba quedo con scroll', m0);
  const y = Math.max(m0.top, m0.pTop) + (Math.min(m0.bottom, m0.pBottom) - Math.max(m0.top, m0.pTop)) / 2;
  const x = (await centro(BOTON)).x;
  await limpiarEventos();
  await clic(x, y, 90);
  await esperar(250);
  verifica(await estaAbierto(BOTON) === true, 'la lista abre con el boton a medias dentro del menu', await eventos());
  const antes = await medidas();
  /* Los scrolls que llegan despues del clic (inercia de la rueda o del trackpad) */
  for (const dy of [3, 5, 8]) {
    await p.evaluate(([pa, dy]) => { document.querySelector(pa).scrollTop += dy; }, [PANEL, dy]);
    await esperar(40);
  }
  const despues = await medidas();
  verifica(await estaAbierto(BOTON) === true, 'un scroll de unos pixeles no cierra la lista', { antes, despues, ev: await eventos() });
  verifica(Math.abs((despues.listaTop - despues.bottom) - (antes.listaTop - antes.bottom)) < 2, 'la lista sigue a su boton mientras el menu rueda', { antes, despues });
  /* Rueda de verdad justo despues del clic (la mano sigue rodando: la inercia llega con la lista ya abierta) */
  await cerrarTodo();
  await p.locator('summary', { hasText: 'Números e índice' }).click();
  await esperar(400);
  const pr = await p.evaluate((pa) => { const r = document.querySelector(pa).getBoundingClientRect(); return [r.x + r.width / 2, r.y + 18]; }, PANEL);
  let abrio = 0;
  for (let i = 0; i < 4; i++) {
    await p.evaluate((pa) => { document.querySelectorAll('.tal-sel__lista:popover-open').forEach((l) => l.hidePopover()); document.querySelector(pa).scrollTop = 0; }, PANEL);
    await esperar(200);
    const m = await medidas();
    const yy = Math.max(m.top, m.pTop) + (Math.min(m.bottom, m.pBottom) - Math.max(m.top, m.pTop)) / 2;
    await clic((await centro(BOTON)).x, yy, 60);
    await p.mouse.move(pr[0], pr[1]);
    await p.mouse.wheel(0, 40);
    await esperar(450);
    if (await estaAbierto(BOTON) === true) abrio++;
  }
  verifica(abrio === 4, `clic y rueda enseguida: la lista sigue abierta las 4 veces (quedo ${abrio})`, await eventos());
  /* Si el boton sale de la vista del menu, ahi si se cierra */
  await cerrarTodo();
  await p.locator('summary', { hasText: 'Números e índice' }).click();
  await esperar(400);
  const ARRIBA = 'details[open] button.tal-sel[aria-label^="Dónde va el número"]';
  const pa = await centro(ARRIBA);
  await clic(pa.x, pa.y, 90);
  await esperar(250);
  verifica(await estaAbierto(ARRIBA) === true, 'abre el primer selector del menu', await eventos());
  await p.evaluate((pa) => { document.querySelector(pa).scrollTop = 300; }, PANEL);
  await esperar(200);
  verifica(await estaAbierto(ARRIBA) === false, 'si su boton sale del menu, la lista se cierra');
  /* Y se puede volver a abrir con un clic al traerlo de vuelta */
  await p.evaluate((pa) => { document.querySelector(pa).scrollTop = 0; }, PANEL);
  await esperar(200);
  const otra = await centro(ARRIBA);
  await clic(otra.x, otra.y, 90);
  await esperar(300);
  verifica(await estaAbierto(ARRIBA) === true, 'vuelve a abrir con un clic', await eventos());
}
await estilo.evaluate((s) => s.remove());

/* ================= C. Clic sobre el nombre del campo, Escape, y abrir-cerrar-abrir enseguida ================= */
await cerrarTodo();
await p.locator('[data-pestana="diseno"]').click();
await p.locator('summary', { hasText: 'Números e índice' }).click();
await esperar(400);
{
  const BTN = 'details[open] button.tal-sel[aria-label^="Dónde va el número"]';
  const nombre = await p.evaluate((b) => { const s = document.querySelector(b).closest('label').querySelector('span'); s.dataset.f0n = '1'; return s.textContent; }, BTN);
  const cap = await centro('[data-f0n="1"]');
  verifica(!!cap, `hay un nombre de campo para tocar («${nombre}»)`);
  await clic(cap.x, cap.y, 80);
  await esperar(400);
  verifica(await estaAbierto(BTN) === true, 'un clic sobre el nombre del campo abre la lista', await eventos());
  await clic(cap.x, cap.y, 80);
  await esperar(400);
  verifica(await estaAbierto(BTN) === false, 'otro clic sobre el nombre la cierra y no la reabre', await eventos());
  /* Abierta con el raton, Escape la cierra aunque el foco siga en otro lado */
  const b = await centro(BTN);
  await clic(b.x, b.y, 80);
  await esperar(350);
  verifica(await estaAbierto(BTN) === true, 'se abre con el raton');
  await p.keyboard.press('Escape');
  await esperar(250);
  verifica(await estaAbierto(BTN) === false, 'Escape cierra una lista abierta con el raton', await eventos());
  verifica(await p.evaluate(() => !!document.querySelector('details[open]')), 'ese Escape cerro solo la lista, no el menu');
  await clic(b.x, b.y, 80);
  await esperar(350);
  verifica(await estaAbierto(BTN) === true, 'y un clic enseguida de Escape la abre');
  /* Cerrar con el clic en el boton y abrir otra vez sin esperar: no hay reloj que se trague el segundo clic */
  await clic(b.x, b.y, 60);
  await esperar(30);
  await clic(b.x, b.y, 60);
  await esperar(300);
  verifica(await estaAbierto(BTN) === true, 'cerrar con su boton y volver a abrir al instante abre', await eventos());
  /* Teclado: Enter abre, flechas recorren, Enter elige, Escape cierra */
  await cerrarTodo();
  await p.locator('summary', { hasText: 'Números e índice' }).click();
  await esperar(300);
  await p.locator(BTN).focus();
  await p.keyboard.press('Enter');
  await esperar(250);
  verifica(await estaAbierto(BTN) === true && await p.evaluate((b) => document.querySelector(b).getAttribute('aria-expanded') === 'true' && !!document.querySelector(b).getAttribute('aria-controls'), BTN), 'Enter abre con el teclado y dice aria-expanded');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  await esperar(250);
  verifica(await estaAbierto(BTN) === false && await p.evaluate((b) => document.activeElement === document.querySelector(b), BTN), 'Escape con teclado cierra y deja el foco en el boton');
}

/* Abierta con el raton desde la cinta de arriba el foco se queda en el editor: Escape tiene que cerrarla igual */
await cerrarTodo();
await p.locator('[data-pestana="inicio"]').click();
await p.locator('.tal-fondo .flujo').first().click();
{
  const LETRA = 'button.tal-sel[aria-label^="Letra:"]';
  const pos = await centro(LETRA);
  await clic(pos.x, pos.y, 80);
  await esperar(350);
  verifica(await estaAbierto(LETRA) === true, 'la letra de la cinta abre con un clic con el foco en el editor');
  verifica(await p.evaluate(() => !!document.activeElement.closest('.tiptap')), 'el foco sigue en el editor');
  await p.keyboard.press('Escape');
  await esperar(250);
  verifica(await estaAbierto(LETRA) === false, 'Escape cierra la lista aunque el foco siga en el editor', await eventos());
  await clic(pos.x, pos.y, 80);
  await esperar(350);
  verifica(await estaAbierto(LETRA) === true, 'y el clic siguiente la abre (no hacen falta dos)');
  await cerrarTodo();
}

/* ================= D. Una ventana con scroll (Estilo de las notas) ================= */
await cerrarTodo();
await p.locator('[data-pestana="inicio"]').click();
await p.locator('summary', { hasText: /^Nota/ }).first().click();
await p.locator('button.tal-btn', { hasText: /Estilo de las notas/ }).first().click({ timeout: 4000 });
await esperar(600);
{
  const DIALOGO = 'dialog[open]';
  const BTN = 'dialog[open] button.tal-sel[aria-label^="Letra de los versículos"]';
  const pos = await centro(BTN);
  verifica(!!pos, 'la ventana de estilo de las notas tiene su lista de letra');
  if (pos) {
    await clic(pos.x, pos.y, 90);
    await esperar(300);
    verifica(await estaAbierto(BTN) === true, 'un clic abre la lista dentro de la ventana', await eventos());
    await p.evaluate((d) => { const el = document.querySelector(d); el.scrollTop += 4; el.scrollTop += 4; }, DIALOGO);
    await esperar(120);
    const sigue = await p.evaluate((d) => document.querySelector(d).scrollHeight > document.querySelector(d).clientHeight, DIALOGO);
    verifica(await estaAbierto(BTN) === true, `un scroll de la ventana no cierra la lista (la ventana ${sigue ? 'tiene' : 'no tiene'} scroll)`, await eventos());
    await p.keyboard.press('Escape');
    await esperar(250);
    verifica(await estaAbierto(BTN) === false && await p.evaluate(() => !!document.querySelector('dialog[open]')), 'Escape cierra la lista y deja la ventana abierta', await eventos());
    await p.keyboard.press('Escape');
    await esperar(300);
    verifica(await p.evaluate(() => !document.querySelector('dialog[open]')), 'el segundo Escape cierra la ventana', await eventos());
  }
}

/* Los colores de la ventana tienen nombre de verdad («Titulo de las citas, en claro»), no «: #FFFFFF» */
await cerrarTodo();
await p.locator('summary', { hasText: /^Nota/ }).first().click();
await p.locator('button.tal-btn', { hasText: /Estilo de las notas/ }).first().click({ timeout: 4000 });
await esperar(500);
{
  const nombres = await p.evaluate(() => [...document.querySelectorAll('dialog[open] .tal-color__boton')].map((b) => b.getAttribute('aria-label')));
  verifica(nombres.length === 4, 'la ventana de estilo tiene 4 colores', nombres);
  verifica(nombres.every((n) => n && !n.startsWith(':') && /, tema (claro|oscuro):/i.test(n)), 'cada color dice a que corresponde, sin empezar con dos puntos', nombres);
  const dialogo = await p.evaluate(() => { const b = document.querySelector('dialog[open] .tal-color__boton'); return { haspopup: b.getAttribute('aria-haspopup'), role: b.popoverTargetElement.getAttribute('role'), etiqueta: b.popoverTargetElement.getAttribute('aria-label') }; });
  verifica(dialogo.haspopup === 'dialog' && dialogo.role === 'dialog' && !!dialogo.etiqueta && !dialogo.etiqueta.startsWith(':'), 'el color anuncia un dialogo con nombre', dialogo);
  /* Cerrar con Tab: un panel de color sin el foco se cierra */
  const C0 = 'dialog[open] .tal-color__boton';
  const pc = await centro(C0);
  await clic(pc.x, pc.y, 80);
  await esperar(400);
  verifica(await estaAbierto(C0) === true, 'abre el color de la ventana');
  await p.keyboard.press('Shift+Tab');
  await p.keyboard.press('Shift+Tab');
  await esperar(300);
  verifica(await estaAbierto(C0) === false, 'salir del panel de color con el teclado lo cierra', await p.evaluate(() => document.activeElement.className));
}

/* ================= E. El panel de la derecha (Propiedades): lista de Windows y color ================= */
await cerrarTodo();
await p.locator('[data-pestana="insertar"]').click();
await p.locator('.tal-fondo .flujo').first().click();
await p.locator('summary', { hasText: 'Figuras' }).first().click();
await p.locator('[data-insertar="figura:rect"]').click();
await p.waitForSelector('.tal-fondo .pag-libre-ed .obj--figura svg', { timeout: 10000 });
await esperar(900);
{
  const COLOR = '.tal-panel .tal-color__boton';
  /* El panel de la derecha rueda: se le pone un tope bajo para que de verdad haga scroll, y el color tiene que seguir a su boton */
  await p.evaluate(() => {
    let n = document.querySelector('.tal-panel .tal-color__boton').parentElement;
    while (n && !/(auto|scroll)/.test(getComputedStyle(n).overflowY)) n = n.parentElement;
    window.__rueda = n;
    /* Lo bastante bajo para que ruede, y lo bastante alto para que el boton del color se siga viendo dentro */
    const b = document.querySelector('.tal-panel .tal-color__boton').getBoundingClientRect(), r = n.getBoundingClientRect();
    n.style.maxHeight = `${Math.round(b.bottom - r.top + 24)}px`;
  });
  await esperar(200);
  const c = await centro(COLOR);
  if (c) {
    await cerrarTodo();
    await clic(c.x, c.y, 90);
    await esperar(400);
    verifica(await estaAbierto(COLOR) === true, 'un clic abre el color del panel', await eventos());
    const antes = await p.evaluate((sel) => ({ boton: document.querySelector(sel).getBoundingClientRect().top, panel: document.querySelector(sel).popoverTargetElement.getBoundingClientRect().top, rodado: window.__rueda.scrollTop, puedeRodar: window.__rueda.scrollHeight > window.__rueda.clientHeight }), COLOR);
    verifica(antes.puedeRodar, 'el panel de la derecha de prueba si puede rodar', antes);
    await p.evaluate(() => { window.__rueda.scrollTop += 6; });
    await esperar(200);
    const despues = await p.evaluate((sel) => ({ boton: document.querySelector(sel).getBoundingClientRect().top, panel: document.querySelector(sel).popoverTargetElement.getBoundingClientRect().top, rodado: window.__rueda.scrollTop }), COLOR);
    verifica(despues.rodado > antes.rodado, 'el panel roda de verdad', { antes, despues });
    verifica(await estaAbierto(COLOR) === true, 'un scroll corto del panel no cierra el color', { antes, despues, ev: await eventos() });
    verifica(Math.abs((despues.panel - despues.boton) - (antes.panel - antes.boton)) < 2, 'el color sigue a su boton mientras el panel rueda', { antes, despues });
  }
  await cerrarTodo();
  const SELECT = '.tal-panel select';
  const pos = await centro(SELECT);
  verifica(!!pos, 'el panel de la figura tiene su lista');
  if (pos) {
    await p.evaluate((s) => { window.__sel = document.querySelector(s); }, SELECT);
    await clic(pos.x, pos.y, 100);
    await esperar(500);
    const r = await p.evaluate(() => ({ abierto: window.__sel.matches(':open'), mismo: document.querySelector('.tal-panel select') === window.__sel }));
    verifica(r.abierto && r.mismo, 'un clic abre la lista del panel y el panel no la reemplaza', r);
    /* Un cambio de valor pintado por el panel mientras la lista esta abierta no la deshace */
    await p.keyboard.press('Escape');
    await esperar(300);
  }
}

/* ================= F. Ventana baja: la lista nunca tapa a su boton ================= */
await cerrarTodo();
await p.setViewportSize({ width: 1280, height: 260 });
await esperar(300);
await p.locator('[data-pestana="inicio"]').click();
{
  const solapa = (a, b) => a.top < b.bottom && a.bottom > b.top;
  const LETRA = 'button.tal-sel[aria-label^="Letra:"]';
  const pos = await centro(LETRA);
  await clic(pos.x, pos.y, 80);
  await esperar(400);
  verifica(await estaAbierto(LETRA) === true, 'con la ventana baja la lista abre');
  const m = await p.evaluate((b) => { const r = document.querySelector(b).getBoundingClientRect(), l = document.querySelector(b).nextElementSibling.getBoundingClientRect(); return { boton: { top: r.top, bottom: r.bottom }, lista: { top: l.top, bottom: l.bottom }, alto: innerHeight, tope: document.querySelector(b).nextElementSibling.style.maxHeight }; }, LETRA);
  verifica(!solapa(m.boton, m.lista), 'la lista no tapa a su boton en una ventana baja', m);
  verifica(m.lista.top >= 0 && m.lista.bottom <= m.alto, 'la lista cabe en la ventana baja', m);
  verifica(m.tope !== '', 'la lista se acorto (tiene tope de alto)', m);
  /* Una lista acortada que ya rodo por dentro no salta arriba cuando se reacomoda (cambia el alto de la ventana) */
  await p.evaluate((b) => { document.querySelector(b).nextElementSibling.scrollTop = 60; }, LETRA);
  const r0 = await p.evaluate((b) => document.querySelector(b).nextElementSibling.scrollTop, LETRA);
  await p.setViewportSize({ width: 1280, height: 272 });
  await esperar(350);
  const r1 = await p.evaluate((b) => document.querySelector(b).nextElementSibling.scrollTop, LETRA);
  verifica(r0 > 20 && r1 > 20, 'la lista acortada conserva su scroll interior al reacomodarse', { r0, r1 });
  verifica(await estaAbierto(LETRA) === true, 'y sigue abierta tras cambiar el alto de la ventana');
  await p.keyboard.press('Escape');
  await esperar(250);
  const CO = '.tal-cinta .tal-color__boton';
  const pc = await centro(CO);
  await clic(pc.x, pc.y, 80);
  await esperar(500);
  const mc = await p.evaluate((b) => { const r = document.querySelector(b).getBoundingClientRect(), l = document.querySelector(b).popoverTargetElement.getBoundingClientRect(); return { boton: { top: r.top, bottom: r.bottom }, panel: { top: l.top, bottom: l.bottom }, alto: innerHeight }; }, CO);
  verifica(await estaAbierto(CO) === true && !solapa(mc.boton, mc.panel) && mc.panel.top >= 0 && mc.panel.bottom <= mc.alto, 'el panel de color tampoco tapa a su boton ni se sale en una ventana baja', mc);
  await cerrarTodo();
}
await p.setViewportSize({ width: 1280, height: 800 });
await esperar(300);

/* ================= G. Una lista que se quita del documento abierta no deja un Escape atrapado ================= */
await cerrarTodo();
await p.locator('[data-pestana="inicio"]').click();
await p.evaluate(() => { window.__esc = 0; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__esc += 1; }); });
{
  const TIPO = 'button.tal-sel[aria-label^="Tipo de texto"]';
  const pos = await centro(TIPO);
  await clic(pos.x, pos.y, 80);
  await esperar(300);
  /* Con la lista abierta, Escape lo atrapa ella (no llega a los demas) */
  await p.keyboard.press('Escape');
  await esperar(150);
  verifica(await p.evaluate(() => window.__esc) === 0 && await estaAbierto(TIPO) === false, 'abierta, la lista atrapa Escape y lo gasta', await p.evaluate(() => window.__esc));
  /* Cerrada, ya no oye: el Escape llega al resto de la pagina sin marcar */
  await p.keyboard.press('Escape');
  await esperar(150);
  verifica(await p.evaluate(() => window.__esc) === 1, 'cerrada, la lista ya no atrapa Escape (se soltaron sus oyentes)', await p.evaluate(() => window.__esc));
  await p.evaluate(() => { window.__esc = 0; });
  /* Abierta y quitada del documento sin avisar: el primer Escape llega entero a la pagina */
  await clic(pos.x, pos.y, 80);
  await esperar(300);
  await p.evaluate((b) => { document.querySelector(b).nextElementSibling.remove(); }, TIPO);
  await p.keyboard.press('Escape');
  await esperar(150);
  verifica(await p.evaluate(() => window.__esc) === 1, 'una lista quitada del documento abierta no se traga el Escape', await p.evaluate(() => window.__esc));
  await p.keyboard.press('Escape');
  await esperar(150);
  verifica(await p.evaluate(() => window.__esc) === 2, 'y los siguientes tampoco', await p.evaluate(() => window.__esc));
}

/* ================= H. Teclado: la barra espaciadora elige, el aro de la opcion marcada, el campo de tamano ================= */
await cerrarTodo();
await p.locator('[data-pestana="diseno"]').click();
await p.locator('summary', { hasText: 'Números e índice' }).click();
await esperar(400);
{
  const BTN = 'details[open] button.tal-sel[aria-label^="La página 1"]';
  const valor = () => p.evaluate((b) => document.querySelector(b).parentElement.querySelector('select').value, BTN);
  const antes = await valor();
  await p.locator(BTN).focus();
  await p.keyboard.press('Enter');
  await esperar(250);
  const aro = await p.evaluate((b) => { const o = document.querySelector(b).nextElementSibling.querySelector('.tal-sel__op--activa'); return o ? getComputedStyle(o).boxShadow : 'sin opcion marcada'; }, BTN);
  verifica(aro !== 'none' && aro !== 'sin opcion marcada', 'la opcion marcada tiene un aro, no solo color de fondo', aro);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Space');
  await esperar(250);
  verifica(await estaAbierto(BTN) === false && await valor() !== antes, 'la barra espaciadora elige la opcion marcada y cierra', { antes, ahora: await valor() });
  /* A mitad de una busqueda el espacio es una letra mas y no elige */
  await p.locator(BTN).focus();
  await p.keyboard.press('Enter');
  await esperar(200);
  await p.keyboard.press('L');
  await p.keyboard.press('Space');
  await esperar(150);
  verifica(await estaAbierto(BTN) === true, 'a mitad de una busqueda el espacio no elige');
  await p.keyboard.press('Escape');
}
await cerrarTodo();
await p.locator('[data-pestana="inicio"]').click();
{
  const t = await p.evaluate(() => { const i = document.querySelector('.tal-campo input'); return { popup: i.getAttribute('aria-haspopup'), teclas: i.getAttribute('aria-keyshortcuts'), desc: i.getAttribute('aria-description') }; });
  verifica(t.popup === 'listbox' && t.teclas === 'Alt+ArrowDown' && !!t.desc, 'el campo de tamano avisa de su lista y de Alt+Flecha abajo', t);
}

/* ================= I. Las ventanas con listas: ajustes del libro y orden del indice ================= */
await cerrarTodo();
await p.locator('[data-pestana="diseno"]').click();
await p.locator('[data-tal-mas-ajustes]').click({ timeout: 4000 });
await esperar(500);
{
  const hechos = await p.evaluate(() => { let k = window.__k || 0; const o = []; for (const n of document.querySelectorAll('dialog[open] .tal-sel')) { const r = n.getBoundingClientRect(); if (r.width > 0) { n.dataset.f0 = String(++k); o.push({ id: k, nombre: n.getAttribute('aria-label') }); } } window.__k = k; return o; });
  verifica(hechos.length >= 1, 'la ventana de ajustes del libro tiene listas', hechos);
  for (const h of hechos) {
    await p.evaluate(() => document.querySelectorAll('.tal-sel__lista:popover-open').forEach((x) => x.hidePopover()));
    await esperar(200);
    const sel = `[data-f0="${h.id}"]`;
    await p.locator(sel).scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
    const pos = await centro(sel);
    await clic(pos.x, pos.y, 80);
    await esperar(350);
    verifica(await estaAbierto(sel) === true, `un clic abre «${h.nombre}» en los ajustes del libro`, await eventos());
  }
}
await cerrarTodo();
await p.locator('summary', { hasText: 'Números e índice' }).click();
await p.locator('[data-tal-indice-abrir]').click({ timeout: 4000 });
await esperar(500);
{
  const hechos = await p.evaluate(() => { let k = window.__k || 0; const o = []; for (const n of document.querySelectorAll('dialog[open] .tal-sel')) { const r = n.getBoundingClientRect(); if (r.width > 0) { n.dataset.f0 = String(++k); o.push({ id: k, nombre: n.getAttribute('aria-label') }); } } window.__k = k; return o; });
  verifica(hechos.length >= 1, 'la ventana del indice tiene su lista («Va antes de»)', hechos);
  for (const h of hechos) {
    const sel = `[data-f0="${h.id}"]`;
    const pos = await centro(sel);
    await clic(pos.x, pos.y, 80);
    await esperar(350);
    verifica(await estaAbierto(sel) === true, `un clic abre «${h.nombre}» en la ventana del indice`, await eventos());
  }
}

/* ================= J. Todo menu de la cinta cabe en la ventana (1024, 1280 y 1536 px) ================= */
const menusProbados = {};
for (const ancho of [1024, 1280, 1536]) {
  await cerrarTodo();
  await p.setViewportSize({ width: ancho, height: 800 });
  await esperar(400);
  const pestanas = await p.evaluate(() => [...document.querySelectorAll('[data-pestana]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.pestana));
  let n = 0;
  for (const pestana of [null, ...pestanas]) {
    if (pestana) { await p.locator(`[data-pestana="${pestana}"]`).click(); await esperar(250); }
    const menus = await p.evaluate(() => {
      let k = window.__k || 0;
      const o = [];
      for (const d of document.querySelectorAll('details.tal-b-mas')) {
        const sm = d.querySelector(':scope > summary'), r = sm.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0) || !d.querySelector(':scope > .tal-b-panel')) continue;
        d.dataset.f0j = String(++k);
        o.push({ id: k, nombre: (sm.getAttribute('aria-label') || sm.textContent || '').trim().slice(0, 40) });
      }
      window.__k = k;
      return o;
    });
    for (const m of menus) {
      await cerrarTodo();
      await p.locator(`[data-f0j="${m.id}"] > summary`).click({ timeout: 4000 });
      await esperar(250);
      const r = await p.evaluate((id) => { const pa = document.querySelector(`[data-f0j="${id}"] > .tal-b-panel`).getBoundingClientRect(); return { left: Math.round(pa.left), right: Math.round(pa.right), top: Math.round(pa.top), bottom: Math.round(pa.bottom), vw: document.documentElement.clientWidth, vh: innerHeight }; }, m.id);
      n++;
      verifica(r.left >= 0 && r.right <= r.vw && r.top >= 0 && r.bottom <= r.vh, `el menu «${m.nombre}» cabe en la ventana de ${ancho} px`, r);
    }
  }
  menusProbados[ancho] = n;
  verifica(n >= 12, `a ${ancho} px se revisaron al menos 12 menus (fueron ${n})`);
  /* Y sus listas de dentro siguen abriendo con un clic en ese ancho */
  await cerrarTodo();
  await p.locator('[data-pestana="inicio"]').click();
  await p.locator('summary[aria-label^="Cómo se ven las citas"]').first().click();
  await esperar(300);
  const LC = 'details[open] button.tal-sel[aria-label^="Letra de las citas"]';
  const pc = await centro(LC);
  const dentro = pc && await p.evaluate(([x, y, s]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest(s); }, [pc.x, pc.y, LC]);
  verifica(!!dentro, `a ${ancho} px el menu de las citas se puede tocar entero`, pc);
  if (dentro) { await clic(pc.x, pc.y, 80); await esperar(350); verifica(await estaAbierto(LC) === true, `a ${ancho} px la lista del menu de las citas abre con un clic`, await eventos()); }
}
await cerrarTodo();
await p.setViewportSize({ width: 1280, height: 800 });

console.log(JSON.stringify({ bien, fallos: fallos.length, probadosEnCinta: probados, saltados, menusProbados, errores }, null, 1));
for (const f of fallos) console.log(`  FALLA  ${f}`);
await nav.close();
if (fallos.length || errores.length) process.exit(1);
