/* AYUDA DE LAS PRUEBAS DE NAVEGADOR de «errores del Taller» (plan 2026-12-18): arranca el navegador, abre el «Libro de prueba» de la demo
   y le arma un libro con la forma del de Juanjo:
     - capitulo A: titulo, un texto, UNA PAGINA DE PDF y una cola de texto; papel #4a8e90 (la «pagina azul»).
     - capitulo B: SIN titulo, muchos bloques (varias hojas) y una franja de seccion.
   Lo usan tools/mesa-capitulo-activo.mjs, mesa-borrar-pagina.mjs y mesa-franja-pagina.mjs. No es una prueba por si sola.

   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (msedge por defecto; "chromium" usa el de Playwright), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta donde dejar capturas). */
import { pathToFileURL } from 'node:url';

export const BASE = process.env.BASE || 'http://127.0.0.1:4321';
export const SHOTS = process.env.SHOTS || '';

export async function lanzar(ancho = 1280, alto = 800) {
  const PW = process.env.PLAYWRIGHT_CORE;
  const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
  const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'msedge' : process.env.NAVEGADOR;
  const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } });
  const p = await ctx.newPage();
  const errores = [], fallos = [];
  let bien = 0;
  p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
  const verifica = (c, m, d) => { if (c) bien++; else fallos.push(d === undefined ? m : `${m} :: ${JSON.stringify(d)}`); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
  const esperar = (ms) => p.waitForTimeout(ms);
  const fin = async () => {
    await nav.close();
    console.log(`\n${bien} bien, ${fallos.length} mal${errores.length ? `, ${errores.length} errores de pagina: ${JSON.stringify(errores.slice(0, 4))}` : ''}`);
    if (fallos.length || errores.length) { console.log(fallos.map((f) => ` - ${f}`).join('\n')); process.exit(1); }
  };
  return { nav, ctx, p, verifica, esperar, fin, errores };
}

/* El Libro de prueba abierto en el Taller, con el libro de Juanjo armado (sembrar) */
export async function abrir(p, esperar) {
  await p.goto('about:blank');
  await p.goto(`${BASE}/es/portal/panel/?demo=admin#taller`);
  await p.waitForSelector('.tal-obra', { timeout: 120000 });
  await p.locator('.tal-obra', { hasText: 'Libro de prueba' }).click();
  await p.waitForSelector('.tal-fondo .flujo', { timeout: 60000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await esperar(1000);
}

/* A (con PDF y papel azul) + B (sin titulo, varias hojas, con franja). El contenido va ANTES de A (como viene). */
export async function sembrar(p, esperar, { parrafos = 60 } = {}) {
  await p.evaluate(() => {
    const t = window.__taller, m = t.mesa, A = m.vivos[0];
    const par = (s) => ({ type: 'paragraph', content: [{ type: 'text', text: s }] });
    A.ponerTexto({ type: 'doc', content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Capítulo azul' }] },
      par('Texto de A.'),
      { type: 'paginaLibre', attrs: { nombre: 'Página de PDF', fondo: 'taller/prueba/pdf/p0001-aaaaaaaa.webp', pdf: 'taller/prueba/doc.pdf', pdfPagina: 1, pdfTotal: 1, objetos: [] } },
      par('Cola de A.')
    ] });
    A.cap.titulo = 'Capítulo azul';
    A.papel = '#4a8e90';
    A.pintarPapel();
    A.guardado.marcar();
    m.medir();
  });
  await esperar(600);
  /* B nace despues de A: se mira lo ultimo de A (asi cae ahi con cualquier regla) */
  await p.evaluate(async () => { const m = window.__taller.mesa; m.irA(m.paginas.length); await m.nuevoCapitulo(); });
  await esperar(800);
  await p.evaluate((n) => {
    const m = window.__taller.mesa, B = m.vivos[1];
    const par = (s) => ({ type: 'paragraph', content: [{ type: 'text', text: s }] });
    B.ponerTexto({ type: 'doc', content: Array.from({ length: n }, (_, i) => par(`Párrafo ${i + 1} del capítulo sin título. ${'Texto de relleno para llenar las hojas. '.repeat(6)}`)) });
    B.franja = { color: '#1f2a44', anchoMm: 0 };
    B.guardado.marcar();
    m.medir();
  }, parrafos);
  await esperar(900);
  return p.evaluate(() => {
    const m = window.__taller.mesa;
    return { vivos: m.vivos.length, paginas: m.paginas.length, nombres: m.nombresDeCapitulos() };
  });
}

/* Los datos que las pruebas miran de cada capitulo, en el orden del libro */
export const capitulos = (p) => p.evaluate(() => window.__taller.mesa.vivos.map((v) => ({ id: v.cap.id, papel: v.papel, franja: v.franja, tinta: v.tintaMarcas, primera: v.primera })));
export const dicho = (p) => p.evaluate(() => (document.querySelector('[data-tal-dicho]') || {}).textContent || '');
export const limpiarDicho = (p) => p.evaluate(() => { const d = document.querySelector('[data-tal-dicho]'); if (d) d.textContent = ''; });

/* Abre Diseño → Colores (el panel de papel, numero y franja del capitulo) */
export async function abrirColores(p, esperar) {
  await p.locator('[data-pestana="diseno"]').click(); await esperar(150);
  const d = p.locator('[data-grupo="diseno"] details.tal-b-mas', { has: p.locator('summary', { hasText: /^Colores/ }) }).first();
  if (!(await d.evaluate((n) => n.open))) await d.locator('summary').click();
  await esperar(250);
  return d;
}

/* El selector de color de una fila del panel de Colores (por el nombre de la fila) */
export const selectorDe = (p, nombre) => p.locator('[data-tal-colores] .tal-colores__uno', { has: p.locator('span', { hasText: new RegExp(`^${nombre}$`) }) }).first().locator('.tal-color');
export const elegirColor = (p, nombre, c) => selectorDe(p, nombre).evaluate((n, x) => n.selector.elegir(x), c);
