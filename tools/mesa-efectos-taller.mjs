/* PRUEBA EN NAVEGADOR: la ventana «Efectos…» del Taller y los efectos de los botones en «Ver como libro» (etapa E3, pendientes/efectos-botones/plan-2026-12-08.md).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-efectos-taller.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta de las capturas), SOLO (letras de las partes, p. ej. "ABC"). Codigo 1 si algo falla.

   Usa el libro de prueba del portal en modo demo (en memoria, sin base de datos) y le pone tres botones: copiar un texto, abrir una
   pagina web, y otro de abrir una pagina web con un texto larguisimo (llena la columna).
   A. La mesa deja el aire bajo el boton ancho (el mismo del PDF) y ninguno bajo los angostos; en la mesa de escribir no hay efectos.
   B. «Efectos…» junto a «Aviso…»; la ventana: tres clases, dos interruptores cada una (encendidos), la muestra sobre papel claro y oscuro con
      la instruccion, los anillos y el brillo quieto del lector; apagar uno cambia la muestra; «menos movimiento» no deja anillos pero si brillo.
   C. Guardar, volver a abrir (queda), y el libro lo guarda por el camino de siempre.
   D. «Ver como libro»: la instruccion junto a cada boton, el brillo quieto, los anillos al llegar y CADA vez que se vuelve a la hoja; tocar la
      instruccion hace lo del boton (copia, abre) y no gira la hoja; la respuesta se queda; lo apagado no sale; la tira de abajo.
   E. El brillo no tiene ninguna animacion corriendo cuando acaban los anillos. */
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '', SOLO = (process.env.SOLO || 'ABCDEF').toUpperCase();
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
const fallos = []; let bien = 0;
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(d === undefined ? m : `${m} :: ${JSON.stringify(d)}`); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const errores = [];
const ANCHO = 'Christmas with The Chosen: Holy Night, y mucho mas texto para que este boton llene toda la columna de la hoja del libro de prueba';

async function abrir({ quieto = false, ancho = 1280, alto = 900 } = {}) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, reducedMotion: quieto ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`, { waitUntil: 'load', timeout: 240000 });
  await p.waitForSelector('.tal-obra', { timeout: 240000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await p.waitForTimeout(1200);
  return { ctx, p };
}
async function nuevoBoton(p, texto, accion, valor) {
  await p.locator('[data-pestana="insertar"]').click();
  await p.locator('[data-insertar="boton"]').click();
  await p.waitForTimeout(500);
  const t = p.locator('label.tal-par input[type=text]').first();
  await t.fill(texto); await t.press('Enter'); await t.blur();
  await p.waitForTimeout(200);
  if (accion === 'copiar') { await p.locator('button', { hasText: 'Copiar texto' }).first().click(); await p.waitForTimeout(200); const a = p.locator('label.tal-par textarea'); await a.fill(valor); await a.blur(); }
  else { const e = p.locator('label.tal-par input[placeholder="https://"]'); await e.fill(valor); await e.blur(); }
  await p.waitForTimeout(400);
}
async function ponerBotones(p) {
  await p.locator('.tal-fondo .flujo').first().click();
  await nuevoBoton(p, 'Copiar la oración', 'copiar', 'Hola mundo');
  await p.locator('.tal-fondo .flujo').first().click();
  await p.keyboard.press('Control+End');
  await nuevoBoton(p, 'Ver el mapa', 'enlace', 'https://example.com/mapa');
  await p.locator('.tal-fondo .flujo').first().click();
  await p.keyboard.press('Control+End');
  await nuevoBoton(p, ANCHO, 'enlace', 'https://example.com/ancho');
  await p.locator('.tal-fondo .flujo').first().click();
  await p.waitForTimeout(600);
}
const abrirVisor = async (p) => {
  await p.locator('button', { hasText: 'Ver como libro' }).first().click();
  await p.waitForSelector('.tal-vista-libro:not([hidden]) .flip__page', { timeout: 60000 });
  await p.waitForTimeout(2500);
};
const D = (p) => p.locator('dialog.tal-eb[open]');
const abrirEfectos = async (p) => {
  await p.locator('.tal-vista-libro button', { hasText: 'Efectos…' }).click();
  await p.waitForSelector('dialog.tal-eb[open]', { timeout: 10000 });
  await p.waitForTimeout(1600);
};
const estadoVentana = (p) => p.evaluate(() => {
  const d = document.querySelector('dialog.tal-eb[open]');
  const cat = (c) => {
    const f = d.querySelector(`.tal-eb__cat[data-cat="${c}"]`);
    const papeles = [...f.querySelectorAll('.tal-eb__papel')].map((pa) => ({
      tema: pa.dataset.tema, dice: pa.querySelector('.flip__eb-dice') ? { listo: pa.querySelector('.flip__eb-dice').hasAttribute('data-listo'), texto: pa.querySelector('.flip__eb-dice .eb-t')?.textContent, lado: pa.querySelector('.flip__eb-dice').dataset.lado, oscuro: pa.querySelector('.flip__eb-dice').hasAttribute('data-oscuro') } : null,
      halo: !!pa.querySelector('.eb-halo'), anillos: pa.querySelectorAll('.eb-anillo').length
    }));
    return { leyenda: f.querySelector('.tal-eb__nombre').textContent, instruccion: f.querySelector('input').checked, ondas: f.querySelectorAll('input')[1].checked, papeles };
  };
  return { titulo: d.querySelector('h2').textContent, texto: cat('texto'), prompt: cat('prompt'), web: cat('web'), quieto: !d.querySelector('.tal-eb__cat ~ p.tal-ayuda[hidden]') && [...d.querySelectorAll('p.tal-ayuda')].some((x) => /menos movimiento/.test(x.textContent) && !x.hidden), anim: document.getAnimations().length };
});
const cat = (p, c, k) => D(p).locator(`.tal-eb__cat[data-cat="${c}"] label.tal-eb__sw`).nth(k);

/* ===================== A. el aire en la mesa ===================== */
let sesion = null;
if (/A|B|C|D|E/.test(SOLO)) {
  console.log('A. la mesa de escribir');
  sesion = await abrir();
  await ponerBotones(sesion.p);
  const p = sesion.p;
  const medidas = await p.evaluate(() => [...document.querySelectorAll('.tal-fondo .libro .boton:not(.boton--suelta)')].map((b) => ({ texto: b.textContent.slice(0, 20), ancho: b.getBoundingClientRect().width, margen: parseFloat(getComputedStyle(b).marginBottom), estilo: b.style.marginBottom })));
  verifica(medidas.length === 3, 'tres botones en la mesa', medidas);
  const ancho = medidas.find((m) => /^Christmas/.test(m.texto)), uno = medidas.find((m) => /^Copiar/.test(m.texto)), dos = medidas.find((m) => /^Ver el/.test(m.texto));
  verifica(!uno.estilo && !dos.estilo, 'los angostos no llevan aire (ni un margen propio)', medidas);
  verifica(/pt$/.test(ancho.estilo) && ancho.margen > uno.margen * 1.8, 'el ancho lleva su renglon de aire debajo (mas del doble del margen de siempre)', ancho);
  verifica(await p.evaluate(() => !document.querySelector('.tal-fondo .flip__eb, .tal-fondo .flip__eb-dice, .tal-fondo .eb-halo')), 'la mesa de escribir no muestra ningun efecto');
  /* lo mismo que arma el PDF: el aire en pt es el de la regla */
  const pdf = await p.evaluate(async () => {
    const { aireEnPt } = await import('/src/scripts/lector/efectoBoton.js');
    return aireEnPt(11 * 0.95);
  });
  verifica(Math.abs(parseFloat(ancho.estilo) - pdf) < 0.05, 'el aire de la mesa es el del PDF', { mesa: ancho.estilo, pdf });
}

/* ===================== B. la ventana ===================== */
if (/B|C|D|E/.test(SOLO)) {
  const p = sesion.p;
  console.log('B. «Efectos…»');
  await abrirVisor(p);
  const orden = await p.evaluate(() => { const a = document.querySelector('[data-vl-aviso]'); return { sig: a.nextElementSibling && a.nextElementSibling.textContent, ayuda: a.nextElementSibling && a.nextElementSibling.title, padre: a.parentElement === a.nextElementSibling.parentElement }; });
  verifica(orden.sig === 'Efectos…' && orden.padre, 'el boton «Efectos…» esta justo a la derecha de «Aviso…»', orden);
  await abrirEfectos(p);
  let v = await estadoVentana(p);
  verifica(v.titulo === 'Efectos de los botones', 'la ventana tiene su titulo', v.titulo);
  verifica(v.texto.leyenda === 'Copiar un texto' && v.prompt.leyenda === 'Copiar un prompt' && v.web.leyenda === 'Abrir una página web', 'tres clases, sin «ir a una pagina»', [v.texto.leyenda, v.prompt.leyenda, v.web.leyenda]);
  verifica(await D(p).locator('.tal-eb__cat').count() === 3, 'solo tres grupos');
  verifica([v.texto, v.prompt, v.web].every((c) => c.instruccion && c.ondas), 'todo nace encendido (lo recomendado)');
  verifica(await D(p).locator('input[role="switch"]').count() === 6, 'seis interruptores de verdad (role=switch)');
  verifica(await p.evaluate(() => [...document.querySelectorAll('dialog.tal-eb[open] .tal-eb__titulo')].map((x) => x.textContent).slice(0, 2).join('|')) === 'Instrucción|Ondas y brillo', 'se llaman «Instrucción» y «Ondas y brillo» (los titulos de la cabeza)');
  verifica(v.texto.papeles.every((x) => x.dice && x.dice.listo && x.halo) && v.web.papeles.every((x) => x.dice && x.dice.listo), 'cada papel muestra la instruccion y el brillo', v.texto);
  verifica(v.texto.papeles[0].dice.texto === 'Haz clic para copiar' && v.prompt.papeles[0].dice.texto === 'Haz clic para copiar el prompt' && /abrir la página web/.test(v.web.papeles[0].dice.texto), 'las palabras son las del lector', [v.texto.papeles[0].dice.texto, v.prompt.papeles[0].dice.texto, v.web.papeles[0].dice.texto]);
  verifica(v.texto.papeles[0].dice.lado === 'der' && v.texto.papeles[1].dice.oscuro && !v.texto.papeles[0].dice.oscuro, 'la instruccion cae al lado y el papel oscuro lleva su tono');
  /* los anillos salen una vez al abrir (los dos papeles) */
  const anillos = await p.evaluate(async () => { await new Promise((r) => setTimeout(r, 50)); return document.querySelectorAll('dialog.tal-eb[open] .eb-anillo').length; });
  console.log('   anillos vivos al abrir:', anillos);
  if (SHOTS) await D(p).screenshot({ path: `${SHOTS}/1280-ventana-efectos.png` });
  /* «Ver otra vez» los repite */
  await p.waitForTimeout(4500);
  verifica(await p.evaluate(() => document.querySelectorAll('dialog.tal-eb[open] .eb-anillo').length) === 0, 'los anillos acaban y se retiran');
  verifica(await p.evaluate(() => document.querySelectorAll('dialog.tal-eb[open] .eb-halo').length) === 6, 'el brillo se queda en los seis papeles');
  const corriendo = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.tal-eb__papel, .flip__eb, .flip__eb-dice')).map((a) => (a.effect && a.effect.target && (a.effect.target.className || a.effect.target.tagName)) + ':' + (a.animationName || a.transitionProperty || '')));
  verifica(corriendo.length === 0, 'E. con los anillos acabados no corre NINGUNA animacion (el brillo es quieto)', corriendo);
  const antes = await p.evaluate(() => document.querySelectorAll('dialog.tal-eb[open] .eb-anillo').length);
  await D(p).locator('button', { hasText: 'Ver otra vez' }).click();
  await p.waitForTimeout(1900);
  const despues = await p.evaluate(() => document.querySelectorAll('dialog.tal-eb[open] .eb-anillo').length);
  verifica(despues > antes, '«Ver otra vez» hace salir los anillos de nuevo', { antes, despues });
  await p.waitForTimeout(3500);
  /* apagar la instruccion del texto: su muestra pierde la frase; las otras clases no */
  await cat(p, 'texto', 0).click();
  await p.waitForTimeout(900);
  v = await estadoVentana(p);
  verifica(!v.texto.instruccion && v.texto.papeles.every((x) => !x.dice || !x.dice.listo) && v.web.papeles.every((x) => x.dice && x.dice.listo), 'apagar «Instrucción» del texto quita su frase y deja las demas clases', v.texto);
  verifica(v.texto.papeles.every((x) => x.halo), 'el brillo sigue (es del otro interruptor)');
  /* apagar «Ondas y brillo» de la web: sin brillo ni anillos en su muestra */
  await cat(p, 'web', 1).click();
  await p.waitForTimeout(1900);
  v = await estadoVentana(p);
  verifica(!v.web.ondas && v.web.papeles.every((x) => !x.halo && x.anillos === 0), 'apagar «Ondas y brillo» quita el brillo y los anillos', v.web);
  verifica(v.web.papeles.every((x) => x.dice && x.dice.listo), 'y la instruccion de esa clase se queda');
  if (SHOTS) await D(p).screenshot({ path: `${SHOTS}/1280-ventana-efectos-apagados.png` });

  /* ===================== C. guardar y volver a abrir ===================== */
  console.log('C. guardar');
  await D(p).locator('button', { hasText: 'Guardar' }).click();
  await p.waitForTimeout(900);
  verifica(await D(p).count() === 0, 'guardar cierra la ventana');
  const franja = await p.locator('[data-vl-aviso-franja]').innerText();
  verifica(/Efectos guardados/.test(franja), 'el visor lo dice', franja);
  await abrirEfectos(p);
  v = await estadoVentana(p);
  verifica(!v.texto.instruccion && v.texto.ondas && v.prompt.instruccion && v.prompt.ondas && v.web.instruccion && !v.web.ondas, 'al volver a abrir quedan los interruptores como se guardaron', [v.texto, v.prompt, v.web].map((c) => [c.instruccion, c.ondas]));
  await D(p).locator('button', { hasText: 'Cancelar' }).click();
  await p.waitForTimeout(300);
  verifica(await p.evaluate(() => document.activeElement && /Efectos/.test(document.activeElement.textContent)), 'el foco vuelve al boton «Efectos…»');
}

/* ===================== D. «Ver como libro» ===================== */
if (/D|E/.test(SOLO)) {
  const p = sesion.p;
  console.log('D. «Ver como libro»');
  await p.waitForTimeout(1500);
  const hojas = () => p.evaluate(() => [...document.querySelectorAll('.tal-vista-libro .flip__page')].filter((h) => h.querySelector('.flip__eb') && h.offsetParent !== null).map((h) => ({
    dices: [...h.querySelectorAll(':scope > .flip__eb-dice')].map((d) => ({ cat: d.dataset.cat, lado: d.dataset.lado, alinea: d.dataset.alinea, texto: d.querySelector('.eb-t').textContent, listo: d.hasAttribute('data-listo'), estado: d.dataset.estado || '' })),
    halos: h.querySelectorAll(':scope > .flip__eb > .eb-halo').length, cajas: h.querySelectorAll(':scope > .flip__eb').length
  })));
  let h = await hojas();
  console.log('   hojas con efectos:', JSON.stringify(h));
  const dices = h.flatMap((x) => x.dices);
  verifica(h.length >= 1 && h.reduce((n, x) => n + x.cajas, 0) === 3, 'las copias llevan las capas de los tres botones', h);
  verifica(!dices.some((d) => d.cat === 'texto' && d.listo), 'la instruccion apagada del texto no se ve', dices);
  verifica(dices.filter((d) => d.cat === 'web').length >= 2 && dices.filter((d) => d.cat === 'web').every((d) => d.listo), 'las de las paginas web si, a la vista', dices);
  const ancho = dices.find((d) => d.lado === 'abajo');
  verifica(!!ancho && ancho.texto === 'Haz clic para abrir la página web', 'el boton ancho lleva su instruccion DEBAJO, en el aire de la mesa', dices);
    verifica(await p.evaluate(() => document.querySelectorAll('.tal-vista-libro .flip__page > .flip__eb > .eb-halo').length) === 1, 'el brillo: solo el del texto (las dos paginas web tienen apagadas las ondas)');
  /* la tira de abajo */
  const tira = await p.evaluate(() => [...document.querySelectorAll('[data-vl-botones-lista] button')].map((b) => ({ n: b.getAttribute('aria-label'), e: b.querySelector('.tal-vl-ef') && b.querySelector('.tal-vl-ef').textContent })));
  const porNombre = (t) => tira.find((x) => x.n.startsWith(t));
  verifica(tira.length === 3 && !porNombre('Copiar la').e && /abrir la página web/.test(porNombre('Ver el mapa').e) && /abrir la página web/.test(porNombre('Christmas').e), 'la tira dice lo mismo que el lector (y calla lo apagado)', tira);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1280-ver-como-libro.png` });
  /* E. sin animaciones corriendo despues de los anillos */
  await p.waitForTimeout(3500);
  const corre = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.flip__eb')).length);
  verifica(corre === 0, 'E. el brillo de las copias no anima nada (ninguna animacion corriendo en sus capas)', corre);
  /* tocar la instruccion de la web angosta abre otra pestaña, responde y no gira la hoja */
  const pagina0 = await p.locator('[data-vl-dice]').innerText();
  const [popup] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.locator('.tal-vista-libro .flip__eb-dice[data-cat="web"]:not([data-lado="abajo"])').first().click()]);
  verifica(!!popup, 'tocar la instruccion abre la pagina en otra pestaña');
  if (popup) await popup.close();
  await p.waitForTimeout(500);
  verifica((await p.locator('[data-vl-dice]').innerText()) === pagina0, 'y no gira la hoja', pagina0);
  const resp = await p.locator('.tal-vista-libro .flip__eb-dice[data-cat="web"]:not([data-lado="abajo"])').first().evaluate((d) => ({ estado: d.dataset.estado, t: d.querySelector('.eb-t').textContent }));
  verifica(resp.estado === 'hecho' && resp.t === 'Se abrió en otra pestaña', 'la respuesta se queda donde estaba la instruccion', resp);
  const trs = await p.evaluate(() => [...document.querySelectorAll('[data-vl-botones-lista] .tal-vl-ef')].map((x) => x.textContent));
  verifica(trs.includes('Se abrió en otra pestaña'), 'la tira tambien dice la respuesta', trs);
  /* el boton ancho: la instruccion de abajo tambien funciona */
  const [popup2] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.locator('.tal-vista-libro .flip__eb-dice[data-lado="abajo"]').click()]);
  verifica(!!popup2, 'tocar la instruccion de abajo del boton ancho tambien abre su pagina');
  if (popup2) await popup2.close();
  /* tocar el boton mismo (sin instruccion, del texto) copia y responde en la tira */
  const caja = await p.locator('.tal-vista-libro .flip__page .clon .boton', { hasText: 'Copiar la oración' }).first().boundingBox();
  const x0 = Math.max(caja.x, 4), x1 = caja.x + caja.width;
  await p.mouse.click((x0 + x1) / 2, caja.y + caja.height / 2);
  await p.waitForTimeout(600);
  const copiado = await p.evaluate(() => navigator.clipboard.readText());
  verifica(copiado === 'Hola mundo', 'tocar el boton de copiar copia su texto', copiado);
  verifica((await p.locator('[data-vl-aviso-franja]').innerText()) !== '', 'y el aviso de siempre sale');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1280-ver-como-libro-respuesta.png` });
  /* encender la instruccion del texto y comprobar que se viste de nuevo sin volver a armar el libro */
  await p.locator('.tal-vista-libro button', { hasText: 'Efectos…' }).click();
  await p.waitForSelector('dialog.tal-eb[open]');
  await cat(p, 'texto', 0).click(); await cat(p, 'web', 1).click();
  await D(p).locator('button', { hasText: 'Guardar' }).click();
  await p.waitForTimeout(2200);
  h = await hojas();
  const d2 = h.flatMap((x) => x.dices);
  verifica(d2.some((d) => d.cat === 'texto' && d.listo), 'al guardar, la instruccion encendida sale en las hojas (sin volver a abrir el visor)', d2);
  verifica(await p.evaluate(() => document.querySelectorAll('.tal-vista-libro .flip__page > .flip__eb > .eb-halo').length) === 3, 'y el brillo de los tres botones');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1280-ver-como-libro-todo-encendido.png` });
  /* cerrar el visor deja la mesa limpia */
  await p.evaluate(() => document.querySelector('[data-vl-cerrar]').click());
  await p.waitForTimeout(500);
  const quedan = await p.evaluate(() => [...document.querySelectorAll('.flip__eb, .flip__eb-dice, .eb-halo')].map((x) => x.className + ' en ' + (x.closest('dialog, .tal-vista-libro, .tal-fondo') || x.parentElement).className));
  verifica(quedan.length === 0, 'al cerrar el visor y la ventana no queda ninguna capa de efectos en la pagina', quedan);
  verifica(errores.length === 0, 'sin errores de pagina', errores);
  await sesion.ctx.close();
}

/* ===================== B2. menos movimiento ===================== */
if (/B|E/.test(SOLO)) {
  console.log('B2. menos movimiento');
  const { ctx, p } = await abrir({ quieto: true });
  await abrirVisor(p);
  await abrirEfectos(p);
  const v = await estadoVentana(p);
  verifica(v.quieto, 'la ventana dice que el equipo pide menos movimiento');
  verifica(v.texto.papeles.every((x) => x.anillos === 0 && x.halo && x.dice && x.dice.listo), 'sin anillos, con la instruccion y el brillo quietos', v.texto);
  await p.waitForTimeout(1200);
  verifica(await p.evaluate(() => document.querySelectorAll('dialog.tal-eb[open] .eb-anillo').length) === 0, 'ningun anillo, ni al pedir «Ver otra vez»'.slice(0, 20) + '…');
  await D(p).locator('button', { hasText: 'Ver otra vez' }).click();
  await p.waitForTimeout(1500);
  verifica(await p.evaluate(() => document.querySelectorAll('dialog.tal-eb[open] .eb-anillo').length) === 0, 'tampoco al pedir «Ver otra vez»');
  verifica(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.flip__eb')).length) === 0, 'ninguna animacion corriendo en las capas');
  if (SHOTS) await D(p).screenshot({ path: `${SHOTS}/1280-ventana-efectos-menos-movimiento.png` });
  await ctx.close();
}

/* ===================== F. segunda ronda de revision: tabla sin desplazar, Enter, sin cambios, 320 px, un libro de una hoja ===================== */
if (/F/.test(SOLO)) {
  console.log('F. la ventana a 1280 x 800, Enter, «Guardar» sin cambios, 320 px y el libro de una hoja');
  const { ctx, p } = await abrir({ alto: 800 });
  await ponerBotones(p);
  await abrirVisor(p);
  /* un libro de UNA sola hoja se ve al centro, sin media hoja vacia que la corte */
  const col = await p.evaluate(() => { const c = document.querySelector('.tal-vista-libro').getBoundingClientRect(); const pg = [...document.querySelectorAll('.tal-vista-libro .flip__page')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 50 && r.right > 0 && r.left < innerWidth); return { c: { x: c.left, w: c.width }, pg: pg.map((r) => ({ x: r.left, r: r.right })) }; });
  console.log('   hojas visibles:', JSON.stringify(col));
  verifica(col.pg.length >= 1 && col.pg.every((r) => r.x >= col.c.x - 1 && r.r <= col.c.x + col.c.w + 1), 'el libro de una hoja entra entero en el visor (no lo corta por la izquierda)', col);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/1280-ver-como-libro-una-hoja.png` });
  await abrirEfectos(p);
  const alto = await p.evaluate(() => { const d = document.querySelector('dialog.tal-eb[open]'); const r = d.getBoundingClientRect(); return { sh: d.scrollHeight, ch: d.clientHeight, h: r.height, top: r.top, bottom: r.bottom, caja: [...d.querySelectorAll('.tal-nota__caja')].map((c) => c.scrollHeight - c.clientHeight) }; });
  verifica(alto.sh <= alto.ch + 1 && alto.bottom <= 800 && alto.top >= 0, 'a 1280 x 800 la ventana entra entera, sin desplazarse', alto);
  const filas = await p.evaluate(() => { const d = document.querySelector('dialog.tal-eb[open]'); const f = [...d.querySelectorAll('.tal-eb__cat')].map((x) => x.getBoundingClientRect()); const papel = d.querySelector('.tal-eb__papel').getBoundingClientRect(); return { n: f.length, alto: papel.height, ayudas: [...d.querySelectorAll('.tal-eb__ayuda[id^="tal-eb-ayuda-"]')].length, fuentes: [...d.querySelectorAll('.tal-eb__ayuda')].map((x) => getComputedStyle(x).fontSize) }; });
  verifica(filas.n === 3 && filas.alto === 60, 'tres filas, la muestra de 60 px', filas);
  verifica(filas.ayudas === 2 && filas.fuentes.every((f) => f === '12px'), 'la ayuda se escribe UNA vez por interruptor (dos en total) y mide 12 px', filas);
  const nombres = await p.evaluate(() => [...document.querySelectorAll('dialog.tal-eb[open] input[role="switch"]')].map((i) => ({ nombre: i.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(' '), desc: i.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent.slice(0, 12)).join(' '), grupo: i.closest('[role="group"]').getAttribute('aria-labelledby') })));
  verifica(nombres.length === 6 && nombres.every((n) => /^(Instrucción|Ondas y brillo)$/.test(n.nombre) && /^(Dice qué|Dos anillos)/.test(n.desc) && n.grupo), 'cada interruptor se llama por su rotulo y se describe con la ayuda escrita una vez', nombres);
  verifica(await p.evaluate(() => { const d = document.querySelector('dialog.tal-eb[open]'); const hint = [...d.querySelectorAll('p.tal-ayuda')].find((x) => /muestra/.test(x.textContent)); return !!hint && hint.getAttribute('aria-hidden') === 'true' && /^Toca o haz clic en la muestra/.test(hint.textContent); }), 'la pista de la muestra va oculta a lectores de pantalla y dice «Toca o haz clic…»');
  if (SHOTS) await D(p).screenshot({ path: `${SHOTS}/1280x800-ventana-efectos.png` });
  /* Enter en un interruptor lo cambia y NO envia el formulario */
  const primero = D(p).locator('input[role="switch"]').first();
  await primero.focus();
  const antes = await primero.isChecked();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  verifica((await primero.isChecked()) === !antes && await D(p).count() === 1, 'Enter en un interruptor lo cambia y la ventana sigue abierta (no envia el formulario)', { antes });
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  verifica((await primero.isChecked()) === antes && await D(p).count() === 1, 'otro Enter lo devuelve');
  /* 320 px: reflow sin desplazarse de lado */
  await p.setViewportSize({ width: 320, height: 700 });
  await p.waitForTimeout(500);
  const estrecho = await p.evaluate(() => { const d = document.querySelector('dialog.tal-eb[open]'); const r = d.getBoundingClientRect(); const fuera = [...d.querySelectorAll('*')].filter((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).length; return { sw: d.scrollWidth, cw: d.clientWidth, ancho: r.width, fuera }; });
  verifica(estrecho.sw <= estrecho.cw + 1 && estrecho.fuera === 0 && estrecho.ancho <= 320, 'a 320 px la ventana se acomoda sin desplazarse de lado', estrecho);
  if (SHOTS) await D(p).screenshot({ path: `${SHOTS}/320-ventana-efectos.png` });
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(500);
  /* «Guardar» sin cambios solo cierra (no dice «guardado») */
  await D(p).locator('button', { hasText: 'Guardar' }).click();
  await p.waitForTimeout(700);
  const franjaF = await p.locator('[data-vl-aviso-franja]').innerText();
  verifica(await D(p).count() === 0 && !/Efectos guardados/.test(franjaF), '«Guardar» sin cambios cierra la ventana sin tocar el libro', franjaF);
  await ctx.close();
}

await nav.close();
console.log(`\n${bien} bien${fallos.length ? `, ${fallos.length} MAL` : ''}`);
if (fallos.length) console.log(fallos.map((f) => ' - ' + f).join('\n'));
process.exit(fallos.length ? 1 : 0);
