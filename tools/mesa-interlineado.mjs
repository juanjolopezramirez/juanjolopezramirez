/* PRUEBA EN NAVEGADOR: el interlineado del Taller (etapas 5 y 6 del plan 2026-12-05).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-interlineado.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas), SOLO (letras de las partes a correr, p. ej. "AB").
   Sale con codigo 1 si algo falla.

   A. «Interlineado ▾» en Inicio: los seis valores de Word, el valor de lo elegido (en blanco si se mezcla), un solo Deshacer para varios
      parrafos, «Personalizado…» con sus topes, Agregar / Quitar espacio, «Como el libro».
   B. Diseño → Renglones: cada tipo de texto del libro; vacio es el de siempre; un libro sin pedir nada no lleva ninguna variable.
   C. Cuadros de texto: su campo en el panel de la derecha y el del libro.
   D. La mesa, «Ver como libro» y el PDF ponen cada renglon en el mismo lugar: mismas lineas en cada hoja y la misma distancia entre ellas. */
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '', SOLO = (process.env.SOLO || 'ABCD').toUpperCase();
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;
const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
const fallos = []; let bien = 0;
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(d === undefined ? m : `${m} :: ${JSON.stringify(d)}`); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const esperar = (ms) => p.waitForTimeout(ms);
const cerca = (a, b, t = 0.6) => Math.abs(a - b) <= t;

async function abrir() {
  await p.goto('about:blank');
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
  await p.waitForSelector('.tal-obra', { timeout: 180000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await esperar(1000);
}
const parrafos = () => p.locator('.tal-fondo .flujo > p, .tal-fondo .flujo > h1, .tal-fondo .flujo > h2, .tal-fondo .flujo > h3');
/* Lo que el navegador dibuja de cada bloque del capitulo: renglones (sin unidad), antes y despues (pt) */
const medidas = () => p.evaluate(() => [...document.querySelectorAll('.tal-fondo .flujo > p, .tal-fondo .flujo > h1, .tal-fondo .flujo > h2, .tal-fondo .flujo > h3')].map((e) => {
  const c = getComputedStyle(e), f = parseFloat(c.fontSize);
  return { tag: e.tagName.toLowerCase(), l: Math.round((parseFloat(c.lineHeight) / f) * 100) / 100, a: Math.round(parseFloat(c.marginTop) * 7.5) / 10, d: Math.round(parseFloat(c.marginBottom) * 7.5) / 10, estilo: e.getAttribute('style') || '' };
}));
const valorCinta = () => p.evaluate(() => document.querySelector('.tal-interlineado__valor').textContent);
const botones = () => p.evaluate(() => [...document.querySelectorAll('.tal-interlineado__rejilla .tal-btn')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]));
async function menu() {
  await p.locator('[data-pestana="inicio"]').click();
  await p.locator('.tal-interlineado__boton').click();
  await esperar(200);
}
const elegir = async (texto) => { await p.locator('.tal-interlineado button', { hasText: texto }).first().click(); await esperar(350); };
const deshacer = async () => { await p.locator('[data-tal-deshacer]').click(); await esperar(500); };
const rehacer = async () => { await p.locator('[data-tal-rehacer]').click(); await esperar(500); };
const error = () => p.evaluate(() => (document.querySelector('[data-tal-error]') || {}).textContent || '');

/* El texto de prueba: 40 parrafos largos, sin capital */
async function escribir() {
  await p.locator('.tal-fondo .flujo p').first().click();
  await p.keyboard.press('Control+End');
  for (let i = 0; i < 40; i++) { await p.keyboard.press('Enter'); await p.keyboard.insertText(`Párrafo ${i + 1}: la luz del día entra por la ventana y el libro se abre sobre la mesa de madera, despacio, sin prisa alguna.`); }
  await esperar(900);
  await p.keyboard.press('Control+A');
  if ((await p.locator('[data-b-capital]').getAttribute('aria-pressed')) === 'true') await p.locator('[data-b-capital]').click();
  await esperar(500);
  const cap = await p.evaluate(() => document.querySelectorAll('.tal-fondo .flujo p.capital').length);
  if (cap) { await p.locator('[data-b-capital]').click(); await esperar(400); }
  console.log('   parrafos con capital que quedan:', await p.evaluate(() => document.querySelectorAll('.tal-fondo .flujo p.capital').length));
}

/* ===== A. El menu del Inicio ===== */
if (SOLO.includes('A')) {
  console.log('A. «Interlineado ▾»');
  await abrir();
  await escribir();
  const base = await medidas();
  verifica(base.length > 40 && base.every((m) => m.estilo === '' || !/line-height|margin/.test(m.estilo)), 'de partida: ningun parrafo lleva estilo propio', base.slice(0, 3));
  verifica(base[0].tag === 'h1' && base[0].l === 1.2, 'el titulo vale 1,2 como siempre', base[0]);
  verifica(base[2].tag === 'p' && base[2].l === 1.5 && base[2].a === 0 && base[2].d === 7.7, 'el parrafo: 1,5, 0 antes y 7,7 pt despues (.7 em de 11 pt)', base[2]);
  await menu();
  verifica((await p.locator('.tal-interlineado__rejilla .tal-btn').allTextContents()).join('|') === '1,0|1,15|1,5|2,0|2,5|3,0', 'los seis de Word');
  verifica((await p.locator('.tal-interlineado .tal-ayuda').textContent()) === 'Entre dos párrafos vale el mayor de los dos espacios.', 'el menu avisa que entre dos parrafos vale el mayor');
  await p.keyboard.press('Escape');
  /* Todo el capitulo a 2,0 */
  await p.keyboard.press('Control+A');
  await esperar(300);
  verifica((await valorCinta()) === '', 'con titulo y parrafos mezclados la cinta queda en blanco', await valorCinta());
  await menu();
  await elegir('2,0');
  let m = await medidas();
  verifica(m.every((x) => x.l === 2), 'Ctrl+A + 2,0: todos a 2,0 (titulo incluido)', m.filter((x) => x.l !== 2).slice(0, 3));
  verifica((await valorCinta()) === '2,0', 'la cinta dice 2,0', await valorCinta());
  verifica(JSON.stringify((await botones()).filter((b) => b[1] === 'true')) === '[["2,0","true"]]', 'el boton de 2,0 esta marcado', await botones());
  await deshacer();
  m = await medidas();
  verifica(m[0].l === 1.2 && m.slice(1).every((x) => x.l === 1.5), 'UN solo Deshacer los deja todos como estaban (titulo 1,2; parrafos 1,5)', m.filter((x, i) => (i === 0 ? x.l !== 1.2 : x.l !== 1.5)).slice(0, 3));
  await rehacer();
  m = await medidas();
  verifica(m.every((x) => x.l === 2), 'Rehacer los vuelve a poner', m.slice(0, 2));
  await deshacer();
  /* Un parrafo, por teclado: click y menu */
  await parrafos().nth(3).click();
  await menu();
  await elegir('1,15');
  m = await medidas();
  verifica(m[3].l === 1.15 && m.filter((x, i) => i !== 3 && x.l === 1.15).length === 0, 'un solo parrafo a 1,15', m.slice(2, 5));
  verifica((await valorCinta()) === '1,15', 'la cinta lo dice al volver el cursor', await valorCinta());
  verifica(m[3].estilo.includes('line-height: 1.15'), 'va en el estilo del parrafo', m[3].estilo);
  await parrafos().nth(4).click();
  await esperar(300);
  verifica((await valorCinta()) === '1,5', 'otro parrafo: el del libro, 1,5', await valorCinta());
  /* De uno a tres: mezcla */
  await parrafos().nth(3).click();
  await parrafos().nth(5).click({ modifiers: ['Shift'] });
  await esperar(300);
  verifica((await valorCinta()) === '', 'varios con valores distintos: en blanco', await valorCinta());
  /* Multiples: tres parrafos a 2,5 en un paso */
  await menu();
  await elegir('2,5');
  m = await medidas();
  const dos5 = m.map((x, i) => (x.l === 2.5 ? i : -1)).filter((i) => i >= 0);
  verifica(JSON.stringify(dos5) === '[3,4,5]', 'los tres parrafos elegidos (del 3 al 5) quedan a 2,5, y solo ellos', dos5);
  await deshacer();
  m = await medidas();
  verifica(m.filter((x) => x.l === 2.5).length === 0 && m[3].l === 1.15, 'un Deshacer: vuelven a lo que tenian (el de 1,15 sigue)', m.slice(2, 8).map((x) => x.l));
  /* Personalizado */
  await parrafos().nth(10).click();
  await menu();
  await p.locator('.tal-interlineado button', { hasText: 'Personalizado' }).click();
  await esperar(200);
  const campos = await p.evaluate(() => [...document.querySelectorAll('.tal-interlineado__otro input')].map((i) => [i.name, i.value]));
  verifica(JSON.stringify(campos) === '[["interlinea","1.5"],["antes","0"],["despues","7.7"]]', 'el formulario dice lo que vale hoy', campos);
  await p.locator('.tal-interlineado__otro input[name="interlinea"]').fill('9');
  await p.locator('.tal-interlineado__otro button[type="submit"]').click();
  await esperar(400);
  verifica(/0,8 a 4/.test(await error()), 'fuera del tope: avisa y no aplica', await error());
  verifica((await medidas())[10].l === 1.5, 'y el parrafo sigue igual');
  await p.locator('.tal-interlineado__otro input[name="interlinea"]').fill('1.35');
  await p.locator('.tal-interlineado__otro input[name="antes"]').fill('12');
  await p.locator('.tal-interlineado__otro input[name="despues"]').fill('80');
  await p.locator('.tal-interlineado__otro button[type="submit"]').click();
  await esperar(400);
  verifica(/0 a 72/.test(await error()), 'el espacio de mas de 72 pt: avisa', await error());
  await p.locator('.tal-interlineado__otro input[name="despues"]').fill('3');
  await p.locator('.tal-interlineado__otro button[type="submit"]').click();
  await esperar(500);
  m = await medidas();
  verifica(m[10].l === 1.35 && m[10].a === 12 && m[10].d === 3, 'Personalizado: 1,35 renglones, 12 antes, 3 despues', m[10]);
  /* Agregar / Quitar */
  await parrafos().nth(11).click();
  await menu();
  verifica((await p.locator('.tal-interlineado button', { hasText: 'espacio antes' }).first().textContent()) === 'Agregar espacio antes', 'sin espacio antes: «Agregar espacio antes»');
  verifica((await p.locator('.tal-interlineado button', { hasText: 'espacio después' }).first().textContent()) === 'Quitar espacio después', 'con 7,7 pt despues: «Quitar espacio después»');
  await elegir('Agregar espacio antes');
  m = await medidas();
  verifica(m[11].a === 12, 'Agregar: 12 pt antes', m[11]);
  await menu();
  await elegir('Quitar espacio después');
  m = await medidas();
  verifica(m[11].d === 0 && m[11].a === 12, 'Quitar despues: 0 pt (el de 7,7 se va)', m[11]);
  await menu();
  verifica((await p.locator('.tal-interlineado button', { hasText: 'espacio antes' }).first().textContent()) === 'Quitar espacio antes', 'ahora ofrece quitar antes');
  await elegir('Como el libro');
  m = await medidas();
  verifica(m[11].l === 1.5 && m[11].a === 0 && m[11].d === 7.7 && !/line-height|margin/.test(m[11].estilo), '«Como el libro»: vuelve a lo del libro y sin estilo propio', m[11]);
  /* Teclado: Escape cierra y el foco vuelve al boton */
  await menu();
  await p.keyboard.press('Escape');
  await esperar(200);
  verifica(!(await p.evaluate(() => document.querySelector('[data-b-interlineado] details').open)), 'Escape cierra el menu');
  /* Solo con el teclado: Enter en el boton abre el menu y el foco cae en el valor de hoy; Tab pasa al siguiente; Enter lo aplica y el foco vuelve al boton */
  await parrafos().nth(14).click();
  await esperar(300);
  await p.locator('.tal-interlineado__boton').focus();
  await p.keyboard.press('Enter');
  await esperar(300);
  const foco = () => p.evaluate(() => document.activeElement && (document.activeElement.textContent || document.activeElement.className).trim().slice(0, 20));
  verifica((await foco()) === '1,5', 'el foco cae en el valor de hoy (1,5)', await foco());
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  verifica((await foco()) === '2,5', 'Tab pasa al siguiente (2,0 y 2,5)', await foco());
  await p.keyboard.press('Enter');
  await esperar(400);
  m = await medidas();
  verifica(m[14].l === 2.5 && m.filter((x, i) => i !== 14 && x.l === 2.5).length === 0, 'Enter lo aplica solo a ese parrafo', m[14]);
  verifica((await p.evaluate(() => document.activeElement.className)).includes('tal-interlineado__boton'), 'y el foco vuelve al boton de la cinta');
  await p.keyboard.press('Control+z');
  if (SHOTS) { await menu(); await p.screenshot({ path: `${SHOTS}/i-menu.png` }); await p.keyboard.press('Escape'); }
}

/* ===== B. Diseño → Renglones ===== */
if (SOLO.includes('B')) {
  console.log('B. Diseño → Renglones');
  await abrir();
  await escribir();
  const estilosDelLibro = () => p.evaluate(() => [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n'));
  verifica(!/--rg-/.test(await estilosDelLibro()), 'sin pedir nada: ni una variable en el estilo del libro');
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  await esperar(300);
  const campos = await p.evaluate(() => [...document.querySelectorAll('[data-tal-renglones] input')].map((i) => [i.name || i.dataset.rg, i.value, i.placeholder]));
  console.log('   campos', JSON.stringify(campos));
  verifica(campos.length === 11 && campos.find((c) => c[0] === 'interlinea')[1] === '1.5', 'el panel: el del texto y diez mas', campos);
  verifica(campos.find((c) => c[0] === 't1')[2] === '1,2' && campos.find((c) => c[0] === 'cita')[2] === '1,5' && campos.find((c) => c[0] === 'despues')[2] === '7,7', 'los de siempre, en gris', campos);
  verifica(campos.filter((c) => c[0] !== 'interlinea').every((c) => c[1] === ''), 'todos vacios');
  verifica((await p.locator('[data-tal-renglones] .tal-ayuda').allTextContents()).some((t) => t === 'Entre dos párrafos vale el mayor de los dos espacios.'), 'el panel avisa que entre dos parrafos vale el mayor');
  const titulo = p.locator('[data-tal-renglones] input[data-rg="t1"]');
  await titulo.fill('1.6');
  await titulo.press('Tab');
  await esperar(700);
  let m = await medidas();
  verifica(m[0].tag === 'h1' && m[0].l === 1.6, 'Titulo a 1,6', m[0]);
  verifica(m[2].l === 1.5, 'los parrafos no cambian', m[2]);
  verifica(/--rg-t1: 1.6/.test(await estilosDelLibro()), 'el estilo del libro lleva la variable');
  await p.keyboard.press('Escape');
  await esperar(200);
  await parrafos().nth(0).click();
  await esperar(300);
  verifica((await valorCinta()) === '1,6', 'la cinta sigue al libro: el titulo dice 1,6', await valorCinta());
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  /* Espacio despues de los parrafos: 14 pt para todos los que no pidieron el suyo */
  await p.locator('[data-tal-renglones] input[data-rg="despues"]').fill('14');
  await p.locator('[data-tal-renglones] input[data-rg="despues"]').press('Tab');
  await esperar(700);
  m = await medidas();
  verifica(m[2].d === 14 && m[2].a === 0, 'Despues: 14 pt en los parrafos', m[2]);
  /* Lo propio manda sobre el libro */
  await p.keyboard.press('Escape');
  await esperar(200);
  await parrafos().nth(5).click();
  await menu();
  await elegir('Quitar espacio después');
  m = await medidas();
  verifica(m[5].d === 0 && m[6].d === 14, 'el parrafo con lo suyo (0) gana al libro (14)', [m[5].d, m[6].d]);
  /* Un valor fuera del tope vuelve al tope; vacio es el de siempre */
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  await p.locator('[data-tal-renglones] input[data-rg="t1"]').fill('9');
  await p.locator('[data-tal-renglones] input[data-rg="t1"]').press('Tab');
  await esperar(600);
  verifica((await p.locator('[data-tal-renglones] input[data-rg="t1"]').inputValue()) === '4', 'el titulo a 9: se queda en 4');
  await p.locator('[data-tal-renglones] button[data-rg-volver]').click();
  await esperar(700);
  m = await medidas();
  verifica(m[0].l === 1.2 && m[2].d === 7.7, '«Todo como siempre»: titulo 1,2 y 7,7 pt', [m[0], m[2]]);
  verifica(!/--rg-/.test(await estilosDelLibro()), 'y otra vez sin una variable');
  /* El del texto del libro sigue siendo del formulario de siempre */
  const cuerpo = p.locator('[data-tal-renglones] input[name="interlinea"]');
  await cuerpo.fill('1.15');
  await cuerpo.press('Tab');
  await esperar(700);
  m = await medidas();
  verifica(m[3].l === 1.15 && m[0].l === 1.2, 'el del texto del libro: 1,15 (los titulos no cambian)', [m[0].l, m[3].l]);
  await p.keyboard.press('Escape');
  await esperar(200);
  await parrafos().nth(3).click();
  await esperar(300);
  verifica((await valorCinta()) === '1,15', 'la cinta sigue al libro: un parrafo dice 1,15', await valorCinta());
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  verifica((await p.locator('[data-tal-renglones] input[data-rg="cita"]').getAttribute('placeholder')) === '1,15', 'lo que sigue al texto lo dice en gris', await p.locator('[data-tal-renglones] input[data-rg="cita"]').getAttribute('placeholder'));
  if (SHOTS) { await p.screenshot({ path: `${SHOTS}/i-renglones.png` }); }
}

/* ===== C. Cuadros de texto ===== */
if (SOLO.includes('C')) {
  console.log('C. cuadros de texto');
  await abrir();
  await p.locator('[data-pestana="insertar"]').click();
  await p.locator('[data-grupo="insertar"] details.tal-b-mas', { hasText: 'Página' }).first().locator('summary').click();
  await p.locator('[data-insertar="libre"]').click(); await esperar(700);
  await p.locator('[data-grupo="insertar"] button[data-insertar="cuadro"]').click(); await esperar(600);
  const cuadro = () => p.evaluate(() => { const e = document.querySelector('.tal-lienzo .pag-libre-ed .obj--texto'); if (!e) return null; const c = getComputedStyle(e); return { l: Math.round((parseFloat(c.lineHeight) / parseFloat(c.fontSize)) * 100) / 100, estilo: e.getAttribute('style') }; });
  let c = await cuadro();
  verifica(c && c.l === 1.3, 'un cuadro de texto: 1,3 como siempre', c);
  const pliegue = p.locator('.tal-panel summary', { hasText: 'Posición' });
  if (await pliegue.count()) await pliegue.click();
  await esperar(300);
  const campo = p.locator('.tal-panel input[aria-label*="Espacio entre renglones del cuadro"]');
  verifica((await campo.count()) === 1 && (await campo.inputValue()) === '1.3', 'su campo dice 1,3', await campo.count());
  await campo.fill('2');
  await campo.press('Tab');
  await esperar(700);
  c = await cuadro();
  verifica(c && c.l === 2 && /line-height: 2/.test(c.estilo), 'el cuadro a 2 renglones', c);
  await campo.fill('9');
  await campo.press('Tab');
  await esperar(500);
  c = await cuadro();
  verifica(c && c.l === 4, 'fuera del tope: 4', c);
  await campo.fill('0');
  await campo.press('Tab');
  await esperar(500);
  c = await cuadro();
  verifica(c && c.l === 1.3 && !/line-height/.test(c.estilo), 'vacio (0): el del libro otra vez', c);
  /* El del libro: Diseño → Renglones → Cuadros de texto */
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  const k = p.locator('[data-tal-renglones] input[data-rg="cuadros"]');
  await k.fill('1.8'); await k.press('Tab'); await esperar(700);
  c = await cuadro();
  verifica(c && c.l === 1.8, 'el del libro para todos los cuadros: 1,8 (en la mesa)', c);
  await p.locator('[data-pestana="inicio"]').click();
}

/* ===== D. Mesa = «Ver como libro» = PDF ===== */
if (SOLO.includes('D')) {
  console.log('D. la mesa, «Ver como libro» y el PDF');
  await abrir();
  await escribir();
  /* Variedad: titulo a 2,0; parrafos 4 a 6 a 2,5 con 24 pt antes; el 9 a 1,0 sin espacio despues; el 13 con 40 pt despues; todo lo demas, del libro */
  const aplicar = async (i, j, f) => { await parrafos().nth(i).click(); if (j > i) await parrafos().nth(j).click({ modifiers: ['Shift'] }); await f(); };
  await aplicar(0, 0, async () => { await menu(); await elegir('2,0'); });
  await aplicar(4, 6, async () => { await menu(); await elegir('2,5'); await menu(); await elegir('Agregar espacio antes'); await menu(); await p.locator('.tal-interlineado button', { hasText: 'Personalizado' }).click(); await p.locator('.tal-interlineado__otro input[name="antes"]').fill('24'); await p.locator('.tal-interlineado__otro button[type="submit"]').click(); await esperar(300); });
  await aplicar(9, 9, async () => { await menu(); await elegir('1,0'); await menu(); await elegir('Quitar espacio después'); });
  await aplicar(13, 13, async () => { await menu(); await p.locator('.tal-interlineado button', { hasText: 'Personalizado' }).click(); await p.locator('.tal-interlineado__otro input[name="despues"]').fill('40'); await p.locator('.tal-interlineado__otro button[type="submit"]').click(); await esperar(300); });
  /* y los renglones del libro: citas no hay; titulo 1 a 1,4 desde Diseño */
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  await p.locator('[data-tal-renglones] input[data-rg="antes"]').fill('3'); await p.locator('[data-tal-renglones] input[data-rg="antes"]').press('Tab'); await esperar(800);
  await p.locator('[data-pestana="inicio"]').click();
  await esperar(1500);
  /* Las lineas de lo que dibuja un navegador, por hoja: [{ texto, y (relativa a la hoja, en pt), pt (la letra) }] */
  const LINEAS = `(raiz) => {
    const r0 = raiz.getBoundingClientRect(), c = getComputedStyle(raiz);
    /* Las hojas de «Ver como libro» son copias a escala: se mide en el tamaño de la mesa */
    const esc = raiz.offsetWidth ? r0.width / raiz.offsetWidth : 1;
    const anchoH = parseFloat(c.columnWidth) + parseFloat(c.columnGap || 0), altoH = parseFloat(c.columnHeight) + parseFloat(c.rowGap || 0);
    const cols = Math.max(1, Math.round((raiz.offsetWidth + parseFloat(c.columnGap || 0)) / anchoH));
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    const crudas = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim()) continue;
      const bloque = n.parentElement.closest('p, h1, h2, h3'); if (!bloque) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const q of rg.getClientRects()) {
        if (q.width < 1 * esc) continue;
        const x = (q.left - r0.left) / esc, y = (q.top - r0.top) / esc, fila = Math.floor(y / altoH), col = Math.floor(x / anchoH);
        crudas.push({ hoja: fila * cols + col, y: y - fila * altoH, x, texto: n.textContent, bloque: bloque.tagName, pt: parseFloat(getComputedStyle(n.parentElement).fontSize) * 0.75, lh: parseFloat(getComputedStyle(bloque).lineHeight) * 0.75 });
      }
    }
    return crudas;
  }`;
  const lineasDe = async (marco, selector) => {
    const crudas = await marco.evaluate(`(${LINEAS})([...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetWidth > 0) || document.querySelector(${JSON.stringify(selector)}))`);
    /* Cada renglon: lo que cae en la misma hoja y a la misma altura (±3 px), de izquierda a derecha */
    const por = new Map();
    for (const q of crudas) { const k = `${q.hoja}:${Math.round(q.y / 3)}`; if (!por.has(k)) por.set(k, []); por.get(k).push(q); }
    const lineas = [...por.values()].map((g) => g.sort((a, b) => a.x - b.x)).map((g) => ({ hoja: g[0].hoja, y: g[0].y * 0.75, pt: g[0].pt, bloque: g[0].bloque, texto: g.map((x) => x.texto).join(''), lh: g[0].lh }));
    return lineas.sort((a, b) => a.hoja - b.hoja || a.y - b.y);
  };
  /* El texto de un renglon no esta en los nodos de texto: es lo que cabe en su ancho. Comparamos hoja a hoja: cuantos renglones y a que
     distancia uno de otro (de arriba a abajo). */
  const resumen = (lineas) => {
    const hojas = new Map();
    for (const l of lineas) { if (!hojas.has(l.hoja)) hojas.set(l.hoja, []); hojas.get(l.hoja).push(l); }
    return [...hojas.entries()].sort((a, b) => a[0] - b[0]).map(([, ls]) => ({ n: ls.length, pasos: ls.slice(1).map((l, i) => Math.round((l.y - ls[i].y) * 10) / 10), primero: ls[0].bloque, letras: ls.map((l) => Math.round(l.pt * 10) / 10) }));
  };
  const mesa = await lineasDe(p, '.tal-fondo .flujo');
  const rm = resumen(mesa);
  console.log('   mesa: hojas', rm.length, 'renglones por hoja', rm.map((h) => h.n).join(','));
  verifica(rm.length >= 4, 'el texto de prueba ocupa varias hojas', rm.length);
  /* «Ver como libro» */
  await p.locator('button', { hasText: 'Ver como libro' }).first().click();
  await p.waitForSelector('.tal-vista-libro .clon__dentro', { timeout: 20000 });
  /* El libro se abre en la primera hoja (el contenido, si lo trae): se pasa a la del texto, que es la que dibuja la copia */
  for (let i = 0; i < 3; i++) {
    if (await p.evaluate(() => [...document.querySelectorAll('.tal-vista-libro .clon__dentro .flujo')].some((f) => f.offsetWidth > 0))) break;
    await p.locator('.tal-vista-libro button', { hasText: '›' }).first().click();
    await esperar(1500);
  }
  await p.waitForFunction(() => [...document.querySelectorAll('.tal-vista-libro .clon__dentro .flujo')].some((f) => f.offsetWidth > 0), null, { timeout: 30000 }).catch(() => {});
  await esperar(1500);
  const libro = await lineasDe(p, '.tal-vista-libro .clon__dentro .flujo');
  const rl = resumen(libro);
  console.log('   libro: hojas', rl.length, 'renglones por hoja', rl.map((h) => h.n).join(','));
  const igualesA = (a, b) => a.length === b.length && a.every((h, i) => h.n === b[i].n && h.primero === b[i].primero && h.pasos.length === b[i].pasos.length && h.pasos.every((x, k) => cerca(x, b[i].pasos[k], 0.6)));
  verifica(igualesA(rl, rm), '«Ver como libro»: las mismas hojas, los mismos renglones y la misma distancia que la mesa', { mesa: rm.slice(0, 2), libro: rl.slice(0, 2) });
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/i-vercomolibro.png` });
  await p.keyboard.press('Escape');
  await esperar(500);
  const cerrar = p.locator('.tal-vista-libro button', { hasText: /Volver|Cerrar|Listo|salir/i }).first();
  if (await cerrar.count()) await cerrar.click().catch(() => {});
  await esperar(500);
  /* El PDF */
  const abierta = await p.evaluate(() => !!document.querySelector('.tal-vista-libro:not([hidden])'));
  if (abierta) await p.goto('about:blank').then(async () => { await abrir(); });
  await p.locator('[data-tal-imprimir]').click({ timeout: 8000 }).catch(() => {});
  const marco = async () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
  let f = null;
  for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = await marco(); }
  await esperar(4000);
  f = await marco();
  verifica(!!f, 'la hoja de impresion se arma');
  if (f) {
    const hoja = await f.evaluate(() => ({ css: [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n').length, flujos: document.querySelectorAll('.flujo-pdf').length, paginas: document.querySelectorAll('.flujo-pdf p').length }));
    console.log('   hoja de impresion', JSON.stringify(hoja));
    const impr = await lineasDe(f, '.flujo-pdf');
    const ri = resumen(impr);
    console.log('   impresion: hojas', ri.length, 'renglones por hoja', ri.map((h) => h.n).join(','));
    verifica(JSON.stringify(ri.map((h) => h.n)) === JSON.stringify(rm.map((h) => h.n)), 'la hoja de impresion: los mismos renglones por hoja que la mesa', { mesa: rm.map((h) => h.n), impr: ri.map((h) => h.n) });
    verifica(ri.every((h, i) => h.pasos.length === rm[i].pasos.length && h.pasos.every((x, k) => cerca(x, rm[i].pasos[k]))), 'y la misma distancia entre renglones, hoja por hoja', { mesa: rm.slice(0, 2), impr: ri.slice(0, 2) });
    /* El PDF de verdad */
    let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
    html = html.replace(/<script[\s\S]*?<\/script>/g, '');
    const q = await ctx.newPage();
    await q.goto(`${BASE}/es/legal/`).catch(() => {});
    await q.setContent(html, { waitUntil: 'load' });
    await q.waitForTimeout(1500);
    const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true });
    if (SHOTS) writeFileSync(`${SHOTS}/interlineado.pdf`, pdf);
    const pdfjs = await import(process.env.PDFJS || 'pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true, verbosity: 0 }).promise;
    const hojasPdf = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i), tc = await pg.getTextContent(), alto = pg.getViewport({ scale: 1 }).height;
      const filas = new Map();
      for (const it of tc.items) { if (!it.str.trim()) continue; const y = Math.round((alto - it.transform[5]) * 2) / 2; const k = Math.round(y / 2); if (!filas.has(k)) filas.set(k, []); filas.get(k).push({ y, x: it.transform[4], h: it.height, s: it.str }); }
      hojasPdf.push([...filas.values()].map((g) => ({ y: g[0].y, h: g[0].h, texto: g.sort((a, b) => a.x - b.x).map((x) => x.s).join('') })).sort((a, b) => a.y - b.y).filter((l) => !/^\d+$/.test(l.texto.trim())));
    }
    /* La hoja del contenido (la demo la agrega sola al rato) no es del texto corrido: no se compara */
    let delIndice = 0;
    while (hojasPdf.length > rm.length && /Contenido|Índice/i.test(hojasPdf[0].map((l) => l.texto).join(' '))) { hojasPdf.shift(); delIndice++; }
    console.log('   PDF: hojas', doc.numPages, '(del contenido:', delIndice + ')', 'renglones por hoja', hojasPdf.map((h) => h.length).join(','));
    verifica(doc.numPages - delIndice === rm.length, 'el PDF tiene las mismas hojas que la mesa', { pdf: doc.numPages, delIndice, mesa: rm.length });
    verifica(JSON.stringify(hojasPdf.map((h) => h.length)) === JSON.stringify(rm.map((h) => h.n)), 'el PDF: los mismos renglones por hoja que la mesa', { pdf: hojasPdf.map((h) => h.length), mesa: rm.map((h) => h.n) });
    /* La distancia entre renglones seguidos de la misma letra: la de la mesa (arriba del renglon) y la del PDF (linea base) coinciden */
    let comparados = 0, malos = [];
    hojasPdf.forEach((ls, i) => {
      const m = mesa.filter((x) => x.hoja === i).sort((a, b) => a.y - b.y);
      const por = new Map(); for (const x of m) { const k = Math.round(x.y / 2.5); if (!por.has(k)) por.set(k, x); }
      const mm = [...por.values()].sort((a, b) => a.y - b.y);
      for (let k = 1; k < ls.length && k < mm.length; k++) {
        if (!cerca(ls[k].h, ls[k - 1].h, 0.3) || !cerca(mm[k].pt, mm[k - 1].pt, 0.3)) continue;
        comparados++;
        const dPdf = ls[k].y - ls[k - 1].y, dMesa = mm[k].y - mm[k - 1].y;
        if (!cerca(dPdf, dMesa, 1)) malos.push({ hoja: i + 1, renglon: k, pdf: Math.round(dPdf * 10) / 10, mesa: Math.round(dMesa * 10) / 10 });
      }
    });
    verifica(comparados > 30 && malos.length === 0, `el PDF: la distancia entre renglones seguidos coincide con la mesa (${comparados} pares)`, malos.slice(0, 5));
    await q.close();
  }
}

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`); fallos.forEach((x) => console.log('  MAL:', x));
process.exit(fallos.length ? 1 : 0);
