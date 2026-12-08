/* PRUEBA EN NAVEGADOR: el interlineado de un pasaje biblico y el guardado de los renglones del libro (Taller).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-pasaje-interlineado.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas), SOLO (letras de las partes a correr, p. ej. "AB").
   Sale con codigo 1 si algo falla.

   A. Un clic en un pasaje lo selecciona; «Interlineado ▾» de la cinta cambia EL PASAJE (no el parrafo de arriba) y muestra su valor; el campo
      «Int.» de su panel hace lo mismo; un Ctrl+Z por cambio; el aviso; sobrevive a cerrar y abrir el libro.
   B. La mesa, «Ver como libro» y la hoja de impresion (el arbol del PDF) llevan el mismo interlineado del pasaje.
   C. Diseño → Renglones con la red lenta y flechas seguidas: nada de «Algo no salió bien», un guardado por rafaga y el ultimo valor guardado.
   D. «Interlineado ▾» en la cinta y el campo «Int.» del panel del pasaje, de noche (Developer-Mode, `data-modo="dev"`) y de dia (Self-Mode, `self`) a 1280 y 1440 px:
      nombre completo en el aviso y el nombre accesible; el rotulo visible solo desde 1400 px (a 1280 no cabe sin mandar «Nota ▾» a una segunda fila). */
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

async function abrir() {
  await p.goto('about:blank');
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
  await p.waitForSelector('.tal-obra', { timeout: 180000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await esperar(1000);
}
const menu = async () => { await p.locator('[data-pestana="inicio"]').click(); await p.locator('.tal-interlineado__boton').click(); await esperar(200); };
const elegir = async (texto) => { await p.locator('.tal-interlineado button', { hasText: texto }).first().click(); await esperar(350); };
const deshacer = async () => { await p.locator('[data-tal-deshacer]').click(); await esperar(500); };
const rehacer = async () => { await p.locator('[data-tal-rehacer]').click(); await esperar(500); };
const valorCinta = () => p.evaluate(() => document.querySelector('.tal-interlineado__valor').textContent);
const nombreCinta = () => p.evaluate(() => { const s = document.querySelector('.tal-interlineado__boton'); return [s.getAttribute('aria-label'), s.title, s.textContent.trim()]; });
const campoPanel = () => p.locator('.tal-panel .tal-medida input[title^="Espacio entre renglones del pasaje"]');
const aviso = () => p.evaluate(() => [document.querySelector('[data-tal-dicho]'), document.querySelector('[data-tal-anuncio]')].map((e) => (e ? e.textContent : '')).join(' | '));
const error = () => p.evaluate(() => (document.querySelector('[data-tal-error]') || {}).textContent || '');

/* Lo que el navegador dibuja del primer pasaje: renglones del texto (sin unidad), los margenes de la figura y el estilo escrito */
const pasaje = (raiz = '.tal-fondo .flujo') => p.evaluate((r) => {
  const f = document.querySelector(`${r} figure.pasaje`), q = f && f.querySelector('blockquote');
  if (!f) return null;
  const c = getComputedStyle(q), g = getComputedStyle(f), cap = f.querySelector('figcaption');
  return { l: Math.round((parseFloat(c.lineHeight) / parseFloat(c.fontSize)) * 100) / 100, a: Math.round(parseFloat(g.marginTop) * 7.5) / 10, d: Math.round(parseFloat(g.marginBottom) * 7.5) / 10,
    estilo: f.getAttribute('style') || '', estiloTexto: q.getAttribute('style') || '', estiloRef: cap ? cap.getAttribute('style') || '' : '' };
}, raiz);
/* El parrafo que va justo antes del pasaje: lo que se mide y lo que lleva escrito */
const arriba = () => p.evaluate(() => {
  const f = document.querySelector('.tal-fondo .flujo figure.pasaje'), a = f && f.previousElementSibling;
  if (!a) return null;
  const c = getComputedStyle(a);
  return { tag: a.tagName.toLowerCase(), l: Math.round((parseFloat(c.lineHeight) / parseFloat(c.fontSize)) * 100) / 100, estilo: a.getAttribute('style') || '', texto: a.textContent.slice(0, 30) };
});

/* ===== A. Desde la cinta y desde el panel ===== */
if (SOLO.includes('A')) {
  console.log('A. un pasaje en el editor');
  await abrir();
  /* Un parrafo, un pasaje y otro parrafo despues */
  await p.locator('.tal-fondo .flujo p').first().click();
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  await p.keyboard.insertText('Parrafo de arriba: lo que viene antes del pasaje.');
  await esperar(500);
  await p.locator('[data-pestana="insertar"]').click();
  await p.locator('[data-insertar="pasaje"]').click();
  await esperar(800);
  await p.locator('.tal-panel textarea').fill('Porque de tal manera amó Dios al mundo,\nque ha dado a su Hijo unigénito.');
  await p.locator('.tal-panel textarea').blur();
  await esperar(500);
  await p.locator('.tal-panel input[type="text"]').first().fill('Juan 3:16');
  await p.locator('.tal-panel input[type="text"]').first().blur();
  await esperar(600);
  /* El parrafo de abajo, para que el pasaje no quede al final */
  await p.evaluate(() => { const e = window.__taller.mesa.vivos[0].editor; e.commands.insertContentAt(e.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'Parrafo de abajo.' }] }); });
  await esperar(500);
  const base = await pasaje(), arr0 = await arriba();
  verifica(base && base.l === 1.3 && base.estilo === '' && base.estiloTexto === '', 'de partida: el pasaje vale 1,3 y no lleva estilo propio', base);
  verifica(arr0 && arr0.tag === 'p' && arr0.estilo === '', 'y el parrafo de arriba tampoco', arr0);

  /* Un clic en el pasaje lo selecciona en el editor y abre su panel con su campo */
  await p.locator('.tal-fondo .flujo figure.pasaje').click();
  await esperar(500);
  verifica(await p.evaluate(() => !!document.querySelector('.tal-fondo .flujo figure.pasaje.ProseMirror-selectednode')), 'un clic selecciona el pasaje (NodeSelection)');
  verifica((await campoPanel().count()) === 1 && (await campoPanel().inputValue()) === '1.3', 'su panel trae el campo «Int.» con el valor del libro', await campoPanel().count());
  /* Con el pasaje elegido, escribir NO lo reemplaza (un clic ya lo selecciona): el texto no entra y el pasaje sigue ahi */
  const cuantos = () => p.evaluate(() => window.__taller.mesa.vivos[0].editor.state.doc.content.content.filter((x) => x.type.name === 'pasaje').length);
  await p.keyboard.type('hola');
  await esperar(400);
  verifica((await cuantos()) === 1 && !(await p.evaluate(() => window.__taller.mesa.vivos[0].editor.getText().includes('hola'))), 'escribir con el pasaje elegido no lo borra ni mete texto', await cuantos());
  verifica(await p.evaluate(() => !!document.querySelector('.tal-fondo .flujo figure.pasaje.ProseMirror-selectednode')), 'y sigue elegido');

  await p.locator('[data-pestana="inicio"]').click();
  await esperar(300);
  verifica((await valorCinta()) === '1,3', 'la cinta muestra el valor del pasaje: 1,3', await valorCinta());
  const nombre = await nombreCinta();
  verifica(nombre[0] === 'Interlineado de este pasaje: 1,3' && nombre[1] === nombre[0] && /^Interlineado/.test(nombre[2]), 'el nombre del boton dice «de este pasaje», con el valor, y el rotulo se ve', nombre);

  /* Desde la cinta: 2,0 */
  await menu();
  await elegir('2,0');
  let m = await pasaje(), a = await arriba();
  verifica(m.l === 2 && m.estiloTexto.includes('line-height: 2') && m.estiloRef.includes('line-height: 2'), 'la cinta: el pasaje a 2,0 (en el estilo del texto y de la referencia)', m);
  verifica(JSON.stringify(a) === JSON.stringify(arr0), 'el parrafo de arriba NO cambio', { antes: arr0, ahora: a });
  verifica((await valorCinta()) === '2,0', 'la cinta dice 2,0', await valorCinta());
  verifica((await campoPanel().count()) === 1 && (await campoPanel().inputValue()) === '2', 'el panel sigue abierto y dice 2', await campoPanel().count());
  verifica(await p.evaluate(() => !!document.querySelector('.tal-fondo .flujo figure.pasaje.ProseMirror-selectednode')), 'y el pasaje sigue elegido');
  /* Un Ctrl+Z */
  await deshacer();
  m = await pasaje();
  verifica(m.l === 1.3 && m.estilo === '' && m.estiloTexto === '', 'UN Deshacer lo deja como estaba', m);
  verifica((await campoPanel().inputValue()) === '1.3', 'y el panel dice 1,3 otra vez', await campoPanel().inputValue());
  await rehacer();
  verifica((await pasaje()).l === 2, 'Rehacer lo vuelve a poner');
  /* Con el teclado: Ctrl+Z con el foco en el editor */
  await p.locator('.tal-fondo .flujo figure.pasaje').click();
  await p.keyboard.press('Control+z');
  await esperar(500);
  verifica((await pasaje()).l === 1.3, 'Ctrl+Z desde el teclado tambien', await pasaje());
  await p.keyboard.press('Control+y');
  await esperar(500);

  /* Desde el panel: 2,5, con su aviso, y un solo Ctrl+Z */
  await campoPanel().fill('2.5');
  await campoPanel().press('Tab');
  await esperar(500);
  m = await pasaje();
  verifica(m.l === 2.5, 'el panel: el pasaje a 2,5', m);
  verifica(/Interlineado del pasaje: 2,5/.test(await aviso()), 'se anuncia: «Interlineado del pasaje: 2,5.»', await aviso());
  verifica(JSON.stringify(await arriba()) === JSON.stringify(arr0), 'el parrafo de arriba sigue igual');
  verifica((await valorCinta()) === '2,5', 'la cinta dice 2,5', await valorCinta());
  await deshacer();
  verifica((await pasaje()).l === 2, 'UN Deshacer del panel: vuelve a 2,0 (no al principio)', await pasaje());
  await rehacer();
  /* Fuera del tope: se queda en el tope y lo dice */
  await campoPanel().fill('9');
  await campoPanel().press('Tab');
  await esperar(500);
  verifica((await pasaje()).l === 4 && (await campoPanel().inputValue()) === '4', 'un 9 queda en 4 (tope), y el campo lo dice', { m: await pasaje(), campo: await campoPanel().inputValue() });
  /* Vacio (0): el del libro */
  await campoPanel().fill('');
  await campoPanel().press('Tab');
  await esperar(500);
  m = await pasaje();
  verifica(m.l === 1.3 && m.estiloTexto === '', 'vacio vuelve al del libro (sin estilo propio)', m);
  verifica(/como el libro/.test(await aviso()), 'y se anuncia «como el libro»', await aviso());
  /* Antes y despues desde la cinta */
  await menu();
  await elegir('2,0');
  await menu();
  await elegir('Quitar espacio antes');
  m = await pasaje();
  verifica(m.l === 2 && m.a === 0 && /margin-top: 0pt/.test(m.estilo), 'Quitar espacio antes: el pasaje (que trae 1,7 em de siempre) queda sin espacio arriba', m);
  verifica(JSON.stringify(await arriba()) === JSON.stringify(arr0), 'el parrafo de arriba sigue igual');
  await menu();
  await elegir('Como el libro');
  m = await pasaje();
  verifica(m.l === 1.3 && m.estilo === '' && m.estiloTexto === '', '«Como el libro» quita lo del pasaje', m);

  /* Un cursor en el parrafo de arriba y el menu: cambia SU parrafo y no el pasaje */
  await p.locator('.tal-fondo .flujo p', { hasText: 'Parrafo de arriba' }).click();
  await esperar(300);
  verifica(!(await p.evaluate(() => !!document.querySelector('.tal-panel .tal-medida input[title^="Espacio entre renglones del pasaje"]'))), 'con el cursor en el texto, el panel del pasaje se va');
  await menu();
  await elegir('3,0');
  m = await pasaje(); a = await arriba();
  verifica(m.l === 1.3 && a.l === 3, 'con el cursor en el parrafo de arriba, el menu cambia el parrafo y no el pasaje', { m, a });
  await deshacer();

  /* Varios bloques: Ctrl+A cambia el parrafo, el pasaje y los demas, en un paso */
  await p.locator('.tal-fondo .flujo p', { hasText: 'Parrafo de arriba' }).click();
  await p.keyboard.press('Control+A');
  await menu();
  await elegir('2,5');
  m = await pasaje();
  verifica(m.l === 2.5, 'Ctrl+A + 2,5: el pasaje tambien', m);
  await deshacer();
  verifica((await pasaje()).l === 1.3, 'un solo Deshacer los devuelve', await pasaje());

  /* Dejar el pasaje a 2,5 y sobrevivir a cerrar y abrir el libro */
  await p.locator('.tal-fondo .flujo figure.pasaje').click();
  await esperar(300);
  await campoPanel().fill('2.5');
  await campoPanel().press('Tab');
  await esperar(1500);
  await p.evaluate(() => window.__taller.vaciarTodo());
  await esperar(500);
  await p.locator('[data-tal-volver]').click();
  await esperar(1200);
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await esperar(1500);
  m = await pasaje();
  verifica(m && m.l === 2.5 && /line-height: 2\.5/.test(m.estiloTexto), 'al cerrar y abrir el libro, el pasaje sigue a 2,5', m);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/pasaje-2-5.png` });
}

/* ===== B. La mesa, «Ver como libro» y el PDF ===== */
if (SOLO.includes('B')) {
  console.log('B. «Ver como libro» y la hoja de impresion');
  if (!SOLO.includes('A')) await abrir();
  const mesa = await pasaje();
  verifica(mesa && mesa.l === 2.5, 'la mesa: 2,5', mesa);
  await p.locator('button', { hasText: 'Ver como libro' }).first().click();
  await p.waitForSelector('.tal-vista-libro .clon__dentro', { timeout: 20000 });
  let libro = null;
  for (let i = 0; i < 8 && !libro; i++) {
    libro = await p.evaluate(() => {
      for (const f of document.querySelectorAll('.tal-vista-libro .clon__dentro figure.pasaje')) {
        if (!f.offsetWidth) continue;
        const q = f.querySelector('blockquote'), c = getComputedStyle(q);
        return { l: Math.round((parseFloat(c.lineHeight) / parseFloat(c.fontSize)) * 100) / 100, estilo: q.getAttribute('style') || '' };
      }
      return null;
    });
    if (!libro) { await p.locator('.tal-vista-libro button', { hasText: '›' }).first().click().catch(() => {}); await esperar(1500); }
  }
  verifica(libro && libro.l === 2.5, '«Ver como libro»: el mismo 2,5', libro);
  await p.keyboard.press('Escape');
  await esperar(500);
  const cerrar = p.locator('.tal-vista-libro button', { hasText: /Volver|Cerrar|Listo|salir/i }).first();
  if (await cerrar.count()) await cerrar.click().catch(() => {});
  await esperar(500);
  if (await p.evaluate(() => !!document.querySelector('.tal-vista-libro:not([hidden])'))) { await abrir(); }
  await p.locator('[data-tal-imprimir]').click({ timeout: 8000 }).catch(() => {});
  const marco = () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
  let f = null;
  for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = marco(); }
  await esperar(4000);
  f = marco();
  verifica(!!f, 'la hoja de impresion se arma');
  if (f) {
    const impr = await f.evaluate(() => {
      const fig = document.querySelector('.flujo-pdf figure.pasaje');
      if (!fig) return null;
      const q = fig.querySelector('blockquote'), c = getComputedStyle(q), cap = fig.querySelector('figcaption');
      return { l: Math.round((parseFloat(c.lineHeight) / parseFloat(c.fontSize)) * 100) / 100, estiloTexto: q.getAttribute('style') || '', estiloRef: cap ? cap.getAttribute('style') || '' : '' };
    });
    verifica(impr && impr.l === 2.5 && /line-height: 2\.5/.test(impr.estiloTexto), 'la hoja de impresion (el arbol del PDF): el mismo 2,5, en el texto', impr);
    verifica(impr && /line-height: 2\.5/.test(impr.estiloRef), 'y en la referencia', impr);
    /* El PDF de verdad: la distancia entre los dos renglones del pasaje es la de 2,5 (la letra es 2 em del cuerpo) */
    let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
    html = html.replace(/<script[\s\S]*?<\/script>/g, '');
    const q = await ctx.newPage();
    await q.goto(`${BASE}/es/legal/`).catch(() => {});
    await q.setContent(html, { waitUntil: 'load' });
    await q.waitForTimeout(1500);
    const medida = await q.evaluate(() => {
      const bq = document.querySelector('.flujo-pdf figure.pasaje blockquote'), r = document.createRange();
      r.selectNodeContents(bq);
      const cajas = [...r.getClientRects()].map((x) => Math.round(x.top * 10) / 10);
      const c = getComputedStyle(bq);
      return { fuente: parseFloat(c.fontSize), alto: parseFloat(c.lineHeight), cajas: [...new Set(cajas)] };
    });
    verifica(Math.abs(medida.alto - medida.fuente * 2.5) < .6, 'el PDF (hoja armada para imprimir): el alto de renglon es 2,5 veces la letra', medida);
    if (medida.cajas.length >= 2) verifica(Math.abs(medida.cajas[1] - medida.cajas[0] - medida.fuente * 2.5) < 1, 'y los dos versiculos estan a esa distancia', medida);
    if (SHOTS) writeFileSync(`${SHOTS}/pasaje.pdf`, await q.pdf({ preferCSSPageSize: true, printBackground: true }));
    await q.close();
  }
}

/* ===== C. Renglones con la red lenta ===== */
if (SOLO.includes('C')) {
  console.log('C. Diseño → Renglones: red lenta y flechas seguidas');
  await abrir();
  /* La red del Taller (la demo guarda en memoria) con 150 a 350 ms de ida y 150 a 350 de vuelta */
  await p.evaluate(() => {
    const t = window.__taller, original = t.be.taller.guardarObra.bind(t.be.taller);
    window.__guardados = { llamadas: 0, enVuelo: 0, maximo: 0, ok: 0 };
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    t.be.taller.guardarObra = async (d, pest) => {
      const g = window.__guardados;
      g.llamadas++; g.enVuelo++; g.maximo = Math.max(g.maximo, g.enVuelo);
      await dormir(150 + Math.random() * 200);
      const r = await original(d, pest);
      await dormir(150 + Math.random() * 200);
      g.enVuelo--;
      if (r.ok) g.ok++;
      return r;
    };
  });
  await p.locator('[data-pestana="diseno"]').click();
  await p.locator('[data-grupo="diseno"] summary', { hasText: 'Renglones' }).click();
  await esperar(300);
  const campo = p.locator('[data-tal-renglones] input[data-rg="t1"]');
  const otro = p.locator('[data-tal-renglones] input[data-rg="pasaje"]');
  /* Rafagas de flechas, como clics en la flechita del campo: cada una dispara un «change» */
  for (let ronda = 0; ronda < 3; ronda++) {
    await campo.focus();
    for (let i = 0; i < 6; i++) { await p.keyboard.press('ArrowUp'); await esperar(60); }
    await otro.focus();
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowUp'); await esperar(50); }
    await esperar(250);
    verifica(!/Algo no salió bien/.test(await error()), `ronda ${ronda + 1}: sin «Algo no salió bien»`, await error());
  }
  await campo.press('Tab');
  await esperar(4000);
  const g = await p.evaluate(() => window.__guardados);
  const dentro = await p.evaluate(() => {
    const t = window.__taller, o = t.obra;
    const fila = t.be.taller.obrasM ? t.be.taller.obrasM.get(o.id) : null;
    return { aqui: o.pagina.renglones, base: fila ? fila.pagina.renglones : null, sucia: t.obraSucia, campos: [...document.querySelectorAll('[data-tal-renglones] input[data-rg]')].map((i) => [i.dataset.rg, i.value]).filter((x) => x[1]) };
  });
  console.log('   guardados:', JSON.stringify(g), JSON.stringify(dentro));
  verifica(!/Algo no salió bien/.test(await error()), 'al terminar: sin «Algo no salió bien»', await error());
  verifica(g.maximo <= 1, 'nunca dos guardados a la vez', g);
  verifica(g.llamadas >= 1 && g.llamadas <= 8, 'pocos guardados para 30 cambios (la espera junta las flechas)', g);
  verifica(dentro.base === null || dentro.base === dentro.aqui, 'lo guardado en la base es el ULTIMO valor', dentro);
  verifica(dentro.sucia === false, 'el libro termina «guardado»', dentro);
  verifica(dentro.campos.some((x) => x[0] === 't1') && dentro.campos.some((x) => x[0] === 'pasaje'), 'los campos conservan lo ultimo que se hizo', dentro.campos);
  /* Guardados encimados sin pasar por la espera de los campos (colores, notas, ficha…): seis pedidos a 40 ms con la red lenta */
  const enc = await p.evaluate(async () => {
    const t = window.__taller, g = window.__guardados, antes = g.llamadas, rs = [];
    for (let i = 1; i <= 6; i++) {
      t.obra.pagina = new t.obra.pagina.constructor({ ...t.obra.pagina.aDatos(), renglones: String(100 + i * 10) + '0'.repeat(27) });
      rs.push(t.guardarObra());
      await new Promise((r) => setTimeout(r, 40));
    }
    const res = await Promise.all(rs);
    const fila = t.be.taller.obrasM ? t.be.taller.obrasM.get(t.obra.id) : null;
    return { res, llamadas: g.llamadas - antes, maximo: g.maximo, base: fila ? fila.pagina.renglones : null, aqui: t.obra.pagina.renglones, sucia: t.obraSucia, error: (document.querySelector('[data-tal-error]') || {}).textContent || '' };
  });
  console.log('   encimados:', JSON.stringify(enc));
  verifica(enc.res.every((x) => x === true) && !/Algo no salió bien/.test(enc.error) && enc.error === '', 'seis guardados encimados: todos bien y sin error', enc);
  verifica(enc.maximo <= 1 && enc.llamadas <= 3, 'uno a la vez, y los de en medio se juntan en uno (a lo mas 3 viajes)', enc);
  verifica(enc.base === enc.aqui && enc.sucia === false, 'queda guardado el ULTIMO valor y el libro «guardado»', enc);
  /* Lo que espera en los campos (400 ms) y lo que viaja cuentan como «sin guardar», y vaciarTodo (lo que corre al ocultar la pestaña, sacar el PDF o cerrar) lo guarda */
  const espera = await p.evaluate(async () => {
    const t = window.__taller, campo = document.querySelector('[data-tal-renglones] input[data-rg="t2"]');
    campo.value = '1.6';
    campo.dispatchEvent(new Event('change', { bubbles: true }));
    const antes = { pendiente: t.renglones.pendiente, sinGuardar: t.haySinGuardar() };
    const ok = await t.vaciarTodo();
    const fila = t.be.taller.obrasM.get(t.obra.id);
    return { antes, ok, despues: { pendiente: t.renglones.pendiente, sinGuardar: t.haySinGuardar(), ocupado: t.guardado.ocupado }, base: fila.pagina.renglones.slice(3, 6), aqui: t.obra.pagina.renglones.slice(3, 6) };
  });
  console.log('   espera:', JSON.stringify(espera));
  verifica(espera.antes.pendiente === true && espera.antes.sinGuardar === true, 'un cambio de los campos esperando (400 ms) cuenta como «sin guardar»', espera);
  verifica(espera.ok === true && espera.base === '160' && espera.aqui === '160', 'vaciarTodo (ocultar la pestaña) lo guarda ya, sin esperar los 400 ms: llega a la base', espera);
  verifica(espera.despues.pendiente === false && espera.despues.sinGuardar === false && espera.despues.ocupado === false, 'y despues no queda nada sin guardar', espera);
  const viaja = await p.evaluate(async () => {
    const t = window.__taller;
    t.obra.pagina = new t.obra.pagina.constructor({ ...t.obra.pagina.aDatos(), renglones: '170' + '0'.repeat(27) });
    const g = t.guardarObra();
    const durante = { ocupado: t.guardado.ocupado, sinGuardar: t.haySinGuardar() };
    const fin = await t.vaciarTodo();
    await g;
    return { durante, fin, base: t.be.taller.obrasM.get(t.obra.id).pagina.renglones.slice(0, 3), despues: t.haySinGuardar() };
  });
  verifica(viaja.durante.ocupado === true && viaja.durante.sinGuardar === true, 'un guardado en vuelo cuenta como «sin guardar»', viaja);
  verifica(viaja.fin === true && viaja.base === '170' && viaja.despues === false, 'y vaciarTodo espera a que termine', viaja);
  /* Una red que falla: el libro queda sin guardar y se avisa con su razon */
  await p.evaluate(() => { window.__taller.be.taller.guardarObra = async () => ({}); });
  await campo.focus();
  await p.keyboard.press('ArrowUp');
  await campo.press('Tab');
  await esperar(1500);
  const roto = await p.evaluate(() => ({ sucia: window.__taller.obraSucia, error: (document.querySelector('[data-tal-error]') || {}).textContent || '' }));
  verifica(roto.sucia === true, 'un guardado que falla deja el libro sin guardar', roto);
  verifica(/No pude guardar el diseño del libro/.test(roto.error) && !/Algo no salió bien/.test(roto.error), 'y dice su razon, no la frase generica', roto);
  await p.evaluate(() => { window.__taller.cerrar && window.__taller.cerrar(); });
}

/* ===== D. La cinta y el panel del pasaje, de noche y de dia ===== */
if (SOLO.includes('D')) {
  console.log('D. «Interlineado ▾» y el campo «Int.»: noche (Developer-Mode) y dia (Self-Mode), a 1280 y 1440 px');
  const contraste = `(e) => {
    const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
    let nodo = e, bg = null;
    while (nodo) { const c = rgb(getComputedStyle(nodo).backgroundColor), al = c.length === 4 ? c[3] : 1; if (al > .98) { bg = c; break; } nodo = nodo.parentElement; }
    if (!bg) bg = [255, 255, 255];
    const fg = rgb(getComputedStyle(e).color), a = lum(fg), b = lum(bg);
    return Math.round(((Math.max(a, b) + .05) / (Math.min(a, b) + .05)) * 10) / 10;
  }`;
  const medir = () => p.evaluate(() => {
    const b = document.querySelector('.tal-interlineado__boton'), rot = b.querySelector('.tal-interlineado__rotulo');
    const nota = [...document.querySelectorAll('summary')].find((s) => s.textContent.trim().startsWith('Nota'));
    const cap = document.querySelector('[data-b-capital]');
    const caja = b.getBoundingClientRect(), cinta = b.closest('[data-grupo]') || b.parentElement, c = cinta.getBoundingClientRect();
    return { modo: document.documentElement.dataset.modo, rotuloVisible: rot.getBoundingClientRect().width > 20, nombre: b.getAttribute('aria-label'), tooltip: b.title, dentro: caja.left >= c.left - 1 && caja.right <= c.right + 1, alto: Math.round(caja.height), ancho: Math.round(caja.width),
      mismaFila: Math.abs(nota.getBoundingClientRect().top - cap.getBoundingClientRect().top) < 8, notaDerecha: Math.round(nota.getBoundingClientRect().right), ventana: window.innerWidth, desborda: document.documentElement.scrollWidth > window.innerWidth + 1, cortado: nota.getBoundingClientRect().right > window.innerWidth };
  });
  for (const modo of ['dev', 'self']) {
    const etiqueta = modo === 'dev' ? 'noche' : 'dia';
    for (const ancho of [1280, 1440]) {
      await p.setViewportSize({ width: ancho, height: 900 });
      await abrir();
      await p.evaluate((m) => { document.documentElement.dataset.modo = m; }, modo);
      await esperar(400);
      await p.locator('[data-pestana="inicio"]').click();
      await esperar(400);
      const r = await medir();
      console.log(`   ${etiqueta} ${ancho}:`, JSON.stringify(r));
      verifica(r.modo === modo, `${etiqueta} ${ancho}: el modo puesto`, r);
      verifica(/^Interlineado de este párrafo/.test(r.nombre) && r.tooltip === r.nombre, `${etiqueta} ${ancho}: el nombre accesible y el aviso dicen «Interlineado de este párrafo»`, r);
      verifica(r.dentro && r.alto <= 36 && !r.desborda && !r.cortado, `${etiqueta} ${ancho}: el boton cabe en la cinta, sin cortarse ni desbordar la ventana`, r);
      verifica(r.mismaFila, `${etiqueta} ${ancho}: «Nota ▾» sigue en la misma fila que «Capital» (sin segunda fila de cinta)`, r);
      verifica(r.rotuloVisible === (ancho >= 1400), `${etiqueta} ${ancho}: el rotulo «Interlineado» ${ancho >= 1400 ? 'se ve' : 'no se muestra (no cabe)'}`, r);
      const cr = await p.evaluate(`(${contraste})(document.querySelector('.tal-interlineado__boton .tal-interlineado__valor'))`);
      verifica(cr >= 4.5, `${etiqueta} ${ancho}: el valor de la cinta se lee (contraste ${cr}:1)`, cr);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/cinta-${etiqueta}-${ancho}.png`, clip: { x: 0, y: 0, width: ancho, height: 200 } });
      await p.locator('.tal-interlineado__boton').focus();
      await p.keyboard.press('Enter');
      await esperar(300);
      verifica(await p.evaluate(() => document.querySelector('.tal-interlineado__boton').closest('details').open), `${etiqueta} ${ancho}: con el teclado se abre`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/menu-${etiqueta}-${ancho}.png`, clip: { x: 0, y: 0, width: ancho, height: 520 } });
      await p.keyboard.press('Escape');
      /* El panel del pasaje: su campo «Int.» */
      await p.evaluate(() => { const e = window.__taller.mesa.vivos[0].editor; e.commands.insertContentAt(e.state.doc.content.size, [{ type: 'pasaje', attrs: { texto: 'Verso uno\\nVerso dos', referencia: 'Juan 3:16' } }, { type: 'paragraph', content: [{ type: 'text', text: 'Abajo.' }] }]); });
      await esperar(500);
      await p.locator('.tal-fondo .flujo figure.pasaje').click();
      await esperar(500);
      const campo = await p.evaluate(`((c) => { const i = document.querySelector('.tal-panel .tal-medida input[title^="Espacio entre renglones del pasaje"]'); if (!i) return null; const r = i.getBoundingClientRect(), m = i.closest('.tal-medida').getBoundingClientRect(), pan = i.closest('.tal-panel__dentro').getBoundingClientRect(); return { ancho: Math.round(r.width), alto: Math.round(m.height), dentro: m.left >= pan.left - 1 && m.right <= pan.right + 1, valor: i.value, rotulo: i.closest('.tal-medida').firstElementChild.textContent, contraste: c(i), contrasteRotulo: c(i.closest('.tal-medida').firstElementChild), nombre: i.getAttribute('aria-label') }; })(${contraste})`);
      console.log(`   campo ${etiqueta} ${ancho}:`, JSON.stringify(campo));
      verifica(!!campo && campo.ancho >= 24 && campo.dentro && campo.valor === '1.3' && campo.rotulo === 'Int.', `${etiqueta} ${ancho}: el campo «Int.» del pasaje cabe en su panel y dice 1,3`, campo);
      verifica(!!campo && campo.contraste >= 4.5 && campo.contrasteRotulo >= 4.5, `${etiqueta} ${ancho}: el campo y su rotulo se leen (contraste ${campo && campo.contraste}:1 y ${campo && campo.contrasteRotulo}:1)`, campo);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/panel-${etiqueta}-${ancho}.png` });
    }
  }
  await p.setViewportSize({ width: 1280, height: 900 });
}

console.log(errores);
verifica(errores.length === 0, 'sin errores de pagina', errores);
await nav.close();
console.log(`\n${bien} bien, ${fallos.length} mal`); fallos.forEach((x) => console.log('  MAL:', x));
process.exit(fallos.length ? 1 : 0);
