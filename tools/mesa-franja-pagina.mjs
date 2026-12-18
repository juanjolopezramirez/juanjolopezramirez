/* PRUEBA EN NAVEGADOR: la franja de UNA pagina libre (plan 2026-12-18, etapa S4).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-franja-pagina.mjs
   Variables: BASE, NAVEGADOR, PLAYWRIGHT_CORE, SHOTS (ver tools/lib-libro-errores.mjs). Sale con codigo 1 si algo falla.

   Juanjo: «la franja se la ponen a todas las hojas del capitulo, pero y si quiero que una no lo tenga o lo tenga de color diferente?».
   `paginaLibre.franja`: null = como el capitulo; {off:true} = sin franja; {color, anchoMm} = otra. Pagina > capitulo, en la mesa y en el PDF.

   Cubre (libro de prueba: A con PDF y B con franja navy y dos paginas libres):
     - «Franja de esta página» en Propiedades: «Del capítulo / Ninguna / Otra» (color y ancho), una sola transaccion cada una
       (un Ctrl+Z), y la mesa pinta lo mismo que el capitulo cuando hereda;
     - la misma opcion a varias elegidas (una sola transaccion) y en «Todo este PDF»;
     - la portada y la contraportada no la ofrecen;
     - el PDF: la hoja sin franja no la lleva, la de otro color lleva el suyo, la que hereda lleva la del capitulo. */
import { lanzar, abrir, sembrar, capitulos, dicho, limpiarDicho, SHOTS } from './lib-libro-errores.mjs';
import { writeFileSync } from 'node:fs';

const { p, ctx, verifica, esperar, fin } = await lanzar();
const mesa = (f, ...a) => p.evaluate(f, ...a);
const NAVY = 'rgb(31, 42, 68)', OTRO = 'rgb(122, 31, 43)';

/* Las hojas libres de diseño de B (en la mesa): su franja propia y el color de la pieza que se ve */
const libresDeB = () => mesa(() => {
  const m = window.__taller.mesa, B = m.vivos[1];
  return m.paginas.filter((q) => q.vivo === B && q.vista).map((q) => {
    const f = q.vista.hoja.querySelector('.franja-libre');
    return { n: m.paginas.indexOf(q) + 1, attr: q.vista.node.attrs.franja, pieza: f ? getComputedStyle(f).backgroundColor : null, ancho: f ? Math.round(parseFloat(f.style.width)) : null };
  });
});
const elegirHoja = async (n) => { await mesa((i) => { const m = window.__taller.mesa; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); m.irA(i); m.paginas[i - 1].vista.hoja.focus({ preventScroll: true }); }, n); await esperar(450); };
const opcion = (texto) => p.locator('[data-tal-panel] [data-tal-franja-pagina] .tal-seg__op', { hasText: texto }).first();
const undo = async () => { await mesa(() => window.__taller.historia('undo')); await esperar(500); };

await abrir(p, esperar);
await sembrar(p, esperar, { parrafos: 20 });
/* dos paginas libres en B */
for (let i = 0; i < 2; i++) {
  await mesa(() => { const m = window.__taller.mesa, B = m.vivos[1]; m.hojaActiva = null; m.activo = B; const ult = m.paginas.map((q, k) => (q.vivo === B ? k + 1 : 0)).filter(Boolean).pop(); m.irA(ult); m.ponerLibre({ nombre: 'Página libre', objetos: [] }); });
  await esperar(500);
}
await mesa(() => { const m = window.__taller.mesa; m.soltarElegidos(); m.medir(); });
await esperar(600);
let L = await libresDeB();
verifica(L.length === 2 && L.every((x) => x.attr == null && x.pieza === NAVY), 'dos paginas libres en B, las dos con la franja del capitulo', L);

console.log('A. «Franja de esta página» en Propiedades');
await elegirHoja(L[0].n);
verifica((await p.locator('[data-tal-panel] [data-tal-franja-pagina]').count()) === 1, 'el panel de la pagina trae «Franja de esta página»');
const etiquetas = await mesa(() => [...document.querySelectorAll('[data-tal-panel] [data-tal-franja-pagina] .tal-seg__op')].map((b) => [b.textContent.trim(), b.getAttribute('aria-pressed')]));
verifica(JSON.stringify(etiquetas) === JSON.stringify([['Del capítulo', 'true'], ['Ninguna', 'false'], ['Otra', 'false']]), 'tres opciones; «Del capítulo» esta marcada', etiquetas);
const lineaDeFranja = () => mesa(() => { const a = document.querySelector('[data-tal-panel] [data-tal-franja-pagina] .tal-ayuda'); const mu = a && a.querySelector('.tal-franja-muestra'); return { texto: a ? a.textContent.trim() : '', muestra: mu ? getComputedStyle(mu).backgroundColor : '' }; });
const lineaB = await lineaDeFranja();
verifica(/^El capítulo «.+» tiene franja/.test(lineaB.texto) && lineaB.muestra === NAVY, 'debajo de los botones, una linea dice como es la franja del capitulo, con su muestra de color', lineaB);
/* «Otra» nace con la franja del capitulo DE ESA PAGINA aunque el capitulo activo sea otro (A, que no tiene) */
await mesa(() => { const m = window.__taller.mesa; m.activo = m.vivos[0]; const q = m.paginas.find((x) => x.vivo === m.vivos[1] && x.vista && !x.vista.node.attrs.fondo); m.alElegir(q.vista); });
await esperar(500);
await opcion('Otra').click(); await esperar(900);
L = await libresDeB();
verifica(L[0].attr && L[0].attr.color === '#1f2a44', '«Otra» parte de la franja del capitulo de la pagina (no del activo)', L[0]);
verifica((await p.locator('[data-tal-panel] [data-tal-franja-pagina] .tal-color').count()) === 1 && (await p.locator('[data-tal-panel] [data-tal-franja-pagina] input[type=number]').count()) === 1, '«Otra» abierto: trae su color, sus anchos y el campo de mm');
if (SHOTS) { await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: `${SHOTS}/errores2-franja-otra-abierto.png` }); }
await undo();
await elegirHoja(L[0].n); await esperar(300);
if (SHOTS) { await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: `${SHOTS}/errores2-franja-pagina.png` }); }
await opcion('Ninguna').click(); await esperar(900);
L = await libresDeB();
verifica(JSON.stringify(L[0].attr) === '{"off":true}' && L[0].pieza === null, '«Ninguna»: esa pagina ya no la lleva', L[0]);
verifica(L[1].attr == null && L[1].pieza === NAVY, 'la otra sigue con la del capitulo', L[1]);
verifica(JSON.stringify((await capitulos(p))[1].franja) === '{"color":"#1f2a44","anchoMm":0}', 'y la franja del capitulo no se toco', (await capitulos(p))[1].franja);
await undo();
L = await libresDeB();
verifica(L[0].attr == null && L[0].pieza === NAVY, 'un Ctrl+Z la devuelve', L[0]);
await opcion('Ninguna').click(); await esperar(700);
await opcion('Otra').click(); await esperar(900);
L = await libresDeB();
verifica(L[0].attr && L[0].attr.color && L[0].pieza !== null, '«Otra»: lleva su propia franja', L[0]);
await p.evaluate(() => document.querySelector('[data-tal-panel] [data-tal-franja-pagina] .tal-color').selector.elegir('#7a1f2b')); await esperar(900);
L = await libresDeB();
verifica(L[0].attr.color === '#7a1f2b' && L[0].pieza === OTRO, 'con el color que se eligio', L[0]);
await p.locator('[data-tal-panel] [data-tal-franja-pagina] .tal-seg__op', { hasText: 'Fina' }).first().click(); await esperar(800);
L = await libresDeB();
verifica(L[0].attr && L[0].attr.anchoMm === 4, 'y el ancho elegido (fina = 4 mm)', L[0]);
await opcion('Del capítulo').click(); await esperar(900);
L = await libresDeB();
verifica(L[0].attr == null && L[0].pieza === NAVY, '«Del capítulo»: vuelve a heredar (el atributo se va)', L[0]);

console.log('B. varias paginas elegidas: una sola transaccion');
await mesa(() => { const m = window.__taller.mesa; m.soltarElegidos(); });
const minis = L.map((x) => x.n);
await p.locator(`.tal-miniaturas .mini[data-n="${minis[0]}"]`).click(); await esperar(250);
await p.locator(`.tal-miniaturas .mini[data-n="${minis[1]}"]`).click({ modifiers: ['Control'] }); await esperar(500);
verifica((await p.locator('[data-tal-panel] [data-tal-franja-pagina]').count()) === 1, 'con dos elegidas, el panel de varias trae la franja');
await opcion('Ninguna').click(); await esperar(900);
L = await libresDeB();
verifica(L.every((x) => x.attr && x.attr.off === true && x.pieza === null), 'las dos sin franja', L);
await undo();
L = await libresDeB();
verifica(L.every((x) => x.attr == null && x.pieza === NAVY), 'UN Ctrl+Z las devuelve a las dos', L);
await opcion('Otra').click(); await esperar(900);
L = await libresDeB();
verifica(L.every((x) => x.attr && x.attr.color && x.pieza !== null), 'y «Otra» a las dos', L);
await mesa(() => { const m = window.__taller.mesa; m.soltarEleccion(); });

console.log('C. todo este PDF');
await mesa(() => {
  const m = window.__taller.mesa, A = m.vivos[0], q = m.paginas.find((x) => x.vivo === A && x.vista && x.vista.node.attrs.fondo);
  m.meterPagina(A.editor, q.vista.getPos() + 1, { ...q.vista.node.attrs, pdfPagina: 2 });
  m.medir();
});
await esperar(700);
const pdfs = () => mesa(() => { const m = window.__taller.mesa; return m.paginas.filter((x) => x.vista && x.vista.node.attrs.fondo).map((x) => ({ n: m.paginas.indexOf(x) + 1, attr: x.vista.node.attrs.franja, pieza: (() => { const f = x.vista.hoja.querySelector('.franja-libre'); return f ? getComputedStyle(f).backgroundColor : null; })() })); });
let P = await pdfs();
verifica(P.length === 2 && P.every((x) => x.attr == null && x.pieza === null), 'A trae dos paginas de PDF, sin franja (A no tiene)', P);
await elegirHoja(P[0].n);
const lineaA = await lineaDeFranja();
verifica(/^El capítulo «.+» no tiene franja/.test(lineaA.texto), 'y si el capitulo no tiene franja, la linea lo dice', lineaA);
verifica((await p.locator('[data-tal-panel] [data-tal-franja-pdf]').count()) === 1, 'con un PDF de varias paginas, «Todo este PDF» trae su franja');
await p.locator('[data-tal-panel] [data-tal-franja-pdf] .tal-seg__op', { hasText: 'Otra' }).first().click(); await esperar(900);
P = await pdfs();
verifica(P.every((x) => x.attr && x.attr.color && x.pieza !== null), 'todas las paginas del PDF llevan su franja', P);
await undo();
P = await pdfs();
verifica(P.every((x) => x.attr == null), 'un Ctrl+Z las deja a todas como estaban (un solo capitulo = una transaccion)', P);
await mesa(() => { const m = window.__taller.mesa; m.soltarElegidos(); });

console.log('D. la portada y la contraportada no la ofrecen');
await mesa(() => { const m = window.__taller.mesa, B = m.vivos[1]; B.rol = 'contraportada'; m.medir(); });
await esperar(500);
L = await libresDeB();
await elegirHoja(L[0].n);
verifica((await p.locator('[data-tal-panel] [data-tal-franja-pagina]').count()) === 0 && /no llevan franja/.test(await mesa(() => document.querySelector('[data-tal-panel]').textContent)), 'en la contraportada el panel dice que no lleva franja', await mesa(() => document.querySelector('[data-tal-panel]').textContent.slice(0, 200)));
await mesa(() => { const m = window.__taller.mesa; m.vivos[1].rol = ''; m.soltarElegidos(); m.medir(); });
await esperar(500);

console.log('E. el PDF');
await mesa(() => { const m = window.__taller.mesa; m.soltarElegidos(); m.soltarEleccion(); });
/* B: tres paginas libres seguidas (una par y otra impar entre ellas): la primera como el capitulo, la segunda sin franja, la tercera con otro color */
await mesa(() => { const m = window.__taller.mesa, B = m.vivos[1]; m.hojaActiva = null; m.activo = B; const ult = m.paginas.map((q, k) => (q.vivo === B ? k + 1 : 0)).filter(Boolean).pop(); m.irA(ult); m.ponerLibre({ nombre: 'Página libre', objetos: [] }); m.soltarElegidos(); m.medir(); });
await esperar(800);
L = await libresDeB();
verifica(L.length === 3, 'B trae tres paginas libres seguidas', L.length);
await elegirHoja(L[0].n); await opcion('Ninguna').click(); await esperar(700);
L = await libresDeB();
await elegirHoja(L[2].n); await opcion('Otra').click(); await esperar(500);
await p.evaluate(() => document.querySelector('[data-tal-panel] [data-tal-franja-pagina] .tal-color').selector.elegir('#7a1f2b')); await esperar(900);
L = await libresDeB();
verifica(L[0].pieza === null && L[1].pieza === NAVY && L[2].pieza === OTRO, 'la mesa: la primera sin franja, la segunda como el capitulo, la tercera de otro color', L);
await mesa(() => { const m = window.__taller.mesa; m.soltarElegidos(); });
/* Las paginas de PDF de la prueba no tienen imagen en el almacen (no hay PDF de verdad): para imprimir pasan a ser paginas de diseño */
await mesa(() => {
  const m = window.__taller.mesa, A = m.vivos[0], e = A.editor, tr = e.state.tr;
  e.state.doc.descendants((n, pos) => { if (n.type.name === 'paginaLibre' && n.attrs.fondo) tr.setNodeMarkup(pos, null, { ...n.attrs, fondo: '', pdf: '' }); });
  e.view.dispatch(tr); m.medir();
});
await esperar(600);
await p.locator('[data-tal-imprimir]').click();
const marco = () => p.frames().find((f) => f.url().includes('/taller-hoja/'));
let f = null;
for (let i = 0; i < 80 && !f; i++) { await esperar(250); f = marco(); }
await esperar(4000);
f = marco();
const info = await f.evaluate(() => {
  const caps = [...document.querySelectorAll('.capitulo')], b = caps[1];
  const libres = [...b.querySelectorAll('.pag-libre')].map((l) => { const x = l.querySelector('.franja-libre'); return x ? { color: x.style.backgroundColor, w: x.style.width } : null; });
  return { caps: caps.length, libres, css: [...document.querySelectorAll('style')].map((s) => s.textContent).join('').includes('.franja-libre') };
});
verifica(info.libres.length === 3 && info.libres[1] && /rgb\(31, 42, 68\)|#1f2a44/i.test(info.libres[1].color) && info.libres[0] === null && info.libres[2] && /rgb\(122, 31, 43\)|#7a1f2b/i.test(info.libres[2].color), 'el PDF: la primera hoja sin franja, la segunda con la del capitulo, la tercera con la suya', info);
if (SHOTS) {
  let html = await f.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const q = await ctx.newPage();
  await q.setViewportSize({ width: 1280, height: 800 });
  await q.goto(`${process.env.BASE || 'http://127.0.0.1:4321'}/es/legal/`).catch(() => {});
  await q.setContent(html, { waitUntil: 'load' });
  await q.waitForTimeout(1500);
  const lib = q.locator('.capitulo').nth(1).locator('.pag-libre');
  /* Las tres hojas seguidas, una al lado de otra y a escala (10 par: ninguna; 11 impar: la del capitulo, a la derecha; 12 par: la suya, a la izquierda): la franja va por fuera, de arriba abajo */
  await q.addStyleTag({ content: '@media screen { body { background: #888 !important; } }' });
  await q.evaluate(() => {
    const l = [...document.querySelectorAll('.capitulo')[1].querySelectorAll('.pag-libre')];
    const caja = document.createElement('div');
    caja.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#777;display:flex;gap:24px;justify-content:center;align-items:flex-start;padding-top:12px;';
    l.forEach((x) => { const c = x.cloneNode(true); c.style.cssText += ';zoom:.48;flex:none;margin:0;break-after:auto;'; caja.append(c); });
    document.body.append(caja);
  });
  await q.waitForTimeout(500);
  await q.screenshot({ path: `${SHOTS}/errores2-pdf-franjas.png` });
  const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true });
  writeFileSync(`${SHOTS}/errores2-franja-pagina.pdf`, pdf);
  await q.close();
  void lib;
}
await fin();
