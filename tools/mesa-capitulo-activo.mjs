/* PRUEBA EN NAVEGADOR: de que capitulo hablan los paneles, y donde nace un capitulo nuevo (plan 2026-12-18, etapas S1 y S3).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-capitulo-activo.mjs
   Variables: BASE, NAVEGADOR, PLAYWRIGHT_CORE, SHOTS (ver tools/lib-libro-errores.mjs). Sale con codigo 1 si algo falla.

   El error de Juanjo: «para editar la linea del capitulo 1 la franja es imposible, no se la puedo quitar y me sigue editando una de PDF».
   Los paneles de Colores, Franja, Papel y Numero actuaban sobre `mesa.activo`, que solo cambiaba al entrar el cursor al texto o a una pagina
   libre: un clic en una miniatura, en el margen o en la franja no lo cambiaba. Ahora todo lo pone `Mesa.ponerActivo`, y el panel dice arriba
   de que capitulo habla.

   Cubre (libro A con PDF y papel azul + B sin titulo con franja, como el de Juanjo):
     1. clic en el PDF de A, ir a B, clic en el margen de B y quitar la franja: se quita de B (y A no se toca);
     2. clic en la miniatura de B y cambiar el papel: cambia B;
     3. la cabecera del panel dice el nombre del capitulo y sus paginas;
     4. despues de «Unir con el anterior» el panel habla del capitulo que quedo;
     5. las acciones del panel dicen por que no pudieron (solo mirar, moviendo, portada);
     6. «Capitulo nuevo» con una pagina de B a la vista va despues de B, y con el Contenido a la vista, justo despues de el;
     7. un clic NO suelta la seleccion de texto. */
import { lanzar, abrir, sembrar, capitulos, dicho, limpiarDicho, abrirColores, elegirColor, SHOTS } from './lib-libro-errores.mjs';

const { p, verifica, esperar, fin } = await lanzar();
const mesa = (f, ...a) => p.evaluate(f, ...a);
const irA = async (n) => { await mesa((x) => window.__taller.mesa.irA(x), n); await esperar(250); };
const cabecera = () => p.locator('[data-tal-cap-activo]').first().textContent({ timeout: 1500 }).catch(() => null);
const franjaMarcada = () => p.locator('[data-tal-colores] .tal-franja input[type=checkbox]').first().isChecked();
/* Un clic en el margen de la izquierda de una hoja de texto del capitulo k (donde corre la franja): no cae en el texto */
const clicEnMargen = async (k) => {
  const r = await mesa((i) => { const m = window.__taller.mesa, c = m.vivos[i].caja.getBoundingClientRect(), f = m.fondo.getBoundingClientRect(); return { x: c.left + 5, y: f.top + f.height / 2 }; }, k);
  await p.mouse.click(r.x, r.y); await esperar(300);
};

console.log('0. el libro armado');
await abrir(p, esperar);
const info = await sembrar(p, esperar);
verifica(info.vivos === 2 && info.paginas >= 6, 'A y B armados, con varias hojas', info);
const A0 = (await capitulos(p))[0], B0 = (await capitulos(p))[1];
verifica(A0.papel === '#4a8e90' && !A0.franja && B0.franja && B0.franja.color === '#1f2a44', 'A tiene el papel azul y B la franja', [A0, B0]);
const nombreB = info.nombres[1];
verifica(/^Capítulo \d+$/.test(nombreB), 'B no tiene titulo: sale «Capítulo N»', nombreB);

console.log('1. clic en el PDF de A, ir a B, clic en el margen de B y quitar la franja');
const pdfA = await mesa(() => window.__taller.mesa.paginas.findIndex((q) => q.vista && q.vista.node.attrs.fondo) + 1);
await irA(pdfA);
await p.locator('.tal-lienzo .pag-libre-ed .hoja').first().click({ position: { x: 40, y: 40 } }); await esperar(400);
verifica((await mesa(() => window.__taller.mesa.activo === window.__taller.mesa.vivos[0])), 'con la hoja de PDF elegida, el activo es A');
await irA((await capitulos(p))[1].primera + 1);
await clicEnMargen(1);
verifica((await mesa(() => window.__taller.mesa.activo === window.__taller.mesa.vivos[1])), 'un clic en el margen de B lo vuelve el capitulo activo', await mesa(() => window.__taller.mesa.vivos.indexOf(window.__taller.mesa.activo)));
await abrirColores(p, esperar);
verifica(await franjaMarcada(), 'el panel de la franja muestra la franja de B (marcada)');
await limpiarDicho(p);
await p.locator('[data-tal-colores] .tal-franja label.tal-marca').first().click(); await esperar(500);
let cs = await capitulos(p);
verifica(cs[1].franja === null, 'la franja se quito de B', cs[1]);
verifica(cs[0].franja === null && cs[0].papel === '#4a8e90', 'A sigue como estaba (sin franja, papel azul)', cs[0]);
verifica((await dicho(p)).length > 0, 'se dice algo al quitarla', await dicho(p));

console.log('2. clic en la miniatura de B y cambiar el papel');
await p.locator('.tal-lienzo .pag-libre-ed .hoja').first().click({ position: { x: 40, y: 40 } }).catch(() => {}); await esperar(300);
await irA(1); await esperar(200);
await p.locator('.tal-lienzo .pag-libre-ed .hoja').first().click({ position: { x: 40, y: 40 } }).catch(() => {}); await esperar(300);
const nB = (await capitulos(p))[1].primera + 1;
await p.locator(`.tal-miniaturas .mini[data-n="${nB}"]`).click(); await esperar(400);
verifica((await mesa(() => window.__taller.mesa.activo === window.__taller.mesa.vivos[1])), 'un clic en la miniatura de B lo vuelve el activo');
await abrirColores(p, esperar);
await elegirColor(p, 'Papel del capítulo', '#a1b2c3'); await esperar(400);
cs = await capitulos(p);
verifica(cs[1].papel === '#a1b2c3', 'el papel cambio en B', cs[1]);
verifica(cs[0].papel === '#4a8e90', 'A conserva su papel azul', cs[0]);

console.log('3. la cabecera del panel');
const nombresAhora = await mesa(() => window.__taller.mesa.nombresDeCapitulos());
const cab = await cabecera();
const rango = await mesa(() => { const m = window.__taller.mesa, v = m.vivos[1], k = m.paginas.map((q, i) => (q.vivo === v ? i + 1 : 0)).filter(Boolean); return [k[0], k[k.length - 1]]; });
verifica(cab !== null && cab.includes(`«${nombresAhora[1]}»`), 'la cabecera dice el nombre de B', [cab, nombresAhora]);
verifica(cab !== null && cab.includes(`págs. ${rango[0]}–${rango[1]}`), 'y sus paginas', [cab, rango]);
await p.locator(`.tal-miniaturas .mini[data-n="${pdfA}"]`).click(); await esperar(400);
const cabA = await cabecera();
verifica(cabA !== null && cabA.includes(`«${nombresAhora[0]}»`) && !cabA.includes(`«${nombresAhora[1]}»`), 'al pulsar la miniatura de A, la cabecera pasa a A', cabA);
await mesa(() => { const d = document.querySelector('[data-tal-colores-menu]'); const t = document.querySelector('[data-pestana="diseno"]'); if (t) t.click(); if (d) d.open = true; });
await esperar(400);
if (SHOTS) { await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: `${SHOTS}/errores2-cabecera-panel.png` }); }

console.log('4. «Unir con el anterior»: el panel habla del capitulo que quedo');
await p.locator(`.tal-miniaturas .mini[data-n="${nB}"]`).click(); await esperar(300);
await mesa(() => { window.__taller.mesa.alCopiaSegura = async () => true; });
await mesa(async () => { const m = window.__taller.mesa; await m.unirConAnterior(m.vivos[1]); });
await esperar(900);
verifica((await mesa(() => window.__taller.mesa.vivos.length)) === 1, 'quedo un solo capitulo');
verifica((await mesa(() => window.__taller.mesa.activo === window.__taller.mesa.vivos[0])), 'el activo es el capitulo que quedo');
const cabU = await cabecera();
verifica(cabU !== null && cabU.includes(`«${(await mesa(() => window.__taller.mesa.nombresDeCapitulos()))[0]}»`), 'la cabecera dice el capitulo que quedo', cabU);
verifica(!(await franjaMarcada()), 'y la franja del panel es la del que quedo (A no la tiene), no la de B que ya no esta');

console.log('5. las acciones dicen por que no pudieron');
await abrir(p, esperar);
await sembrar(p, esperar);
const accion = async (cuerpo) => { await limpiarDicho(p); await mesa(cuerpo); await esperar(250); return dicho(p); };
const quieta = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; v.editor.setEditable(false, false); t.ponerFranjaCapitulo(null, v); });
verifica(/solo se puede mirar/i.test(quieta), 'un capitulo que solo se mira: lo dice (franja)', quieta);
await mesa(() => { const t = window.__taller, v = t.mesa.vivos[1]; v.editor.setEditable(true, false); });
const quietaPapel = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; v.editor.setEditable(false, false); t.ponerPapelCapitulo('#112233', v); });
verifica(/solo se puede mirar/i.test(quietaPapel) && (await capitulos(p))[1].papel !== '#112233', 'idem con el papel (y no cambia nada)', quietaPapel);
const quietaTinta = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; t.ponerTintaCapitulo('#112233', v); });
verifica(/solo se puede mirar/i.test(quietaTinta), 'idem con el color del numero', quietaTinta);
await mesa(() => { const t = window.__taller, v = t.mesa.vivos[1]; v.editor.setEditable(true, false); t.mesa.moviendo = true; });
const mov = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; t.ponerFranjaCapitulo(null, v); });
verifica(/moviendo/i.test(mov) && (await capitulos(p))[1].franja !== null, 'mientras se mueve algo: lo dice y no cambia', mov);
await mesa(() => { window.__taller.mesa.moviendo = false; });
const contra = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; v.rol = 'contraportada'; t.ponerFranjaCapitulo({ color: '#112233', anchoMm: 0 }, v); });
verifica(/contraportada/i.test(contra), 'la contraportada no lleva franja: lo dice', contra);
await mesa(() => { window.__taller.mesa.vivos[1].rol = ''; });
const igual = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; t.ponerFranjaCapitulo({ ...v.franja }, v); });
verifica(igual.length > 0, 'poner la misma franja tambien dice algo (ya estaba asi)', igual);
const fuera = await accion(() => { const t = window.__taller, v = t.mesa.vivos[1]; t.mesa.quitarVivo(v); t.ponerFranjaCapitulo(null, v); });
verifica(fuera.length > 0 && (await mesa(() => window.__taller.mesa.vivos.length)) === 1, 'un capitulo que ya no esta: se dice y el panel se repinta', fuera);

console.log('6. «Capitulo nuevo»');
await abrir(p, esperar);
await sembrar(p, esperar);
/* El contenido va entre A y B (como en el libro de Juanjo): [A, Contenido, B] */
await mesa(() => { const t = window.__taller, m = t.mesa; t.ponerIndiceAntes(m.vivos[1].cap.id); });
await esperar(800);
const ids = () => mesa(() => window.__taller.mesa.vivos.map((v) => v.cap.id));
const [idA, idB] = await ids();
const ultimaDeB = await mesa(() => { const m = window.__taller.mesa; return m.paginas.map((q, i) => (q.vivo === m.vivos[1] ? i + 1 : 0)).filter(Boolean).pop(); });
await irA(ultimaDeB - 3);
await limpiarDicho(p);
await mesa(async () => { const m = window.__taller.mesa; m.activo = m.vivos[0]; await m.nuevoCapitulo(); });
await esperar(900);
let orden = await ids();
verifica(orden.length === 3 && orden[0] === idA && orden[1] === idB && orden[2] !== idB && orden[2] !== idA, 'con una hoja de B a la vista: el capitulo nuevo va DESPUES de B (no antes del Contenido)', orden.map((x) => [idA, idB].indexOf(x)));
const dNuevo = await dicho(p);
verifica(/Capítulo nuevo después de/.test(dNuevo) && /pág\. \d+/.test(dNuevo), 'y avisa donde quedo', dNuevo);
const idN = orden[2];
verifica((await mesa(() => window.__taller.mesa.activo.cap.id)) === idN, 'el capitulo nuevo es el activo');
verifica((await mesa(() => window.__taller.mesa.obra().pagina.indice.antesDe)) === idB, 'el Contenido sigue donde estaba (delante de B)');

console.log('6b. con el Contenido a la vista, va justo despues de el');
const pagContenido = await mesa(() => window.__taller.mesa.paginas.findIndex((q) => q.indice) + 1);
await irA(pagContenido);
await limpiarDicho(p);
await mesa(async () => { await window.__taller.mesa.nuevoCapitulo(); });
await esperar(900);
orden = await ids();
verifica(orden.length === 4 && orden[0] === idA && orden[2] === idB && orden[1] !== idN && orden[3] === idN, 'va entre A y B, justo despues del Contenido', orden.map((x) => [idA, idB, idN].indexOf(x)));
const antes = await mesa(() => window.__taller.mesa.obra().pagina.indice.antesDe);
verifica(antes === orden[1], 'el Contenido queda delante del nuevo (no se corre detras)', antes);
verifica(/Contenido/i.test(await dicho(p)), 'y avisa que quedo despues del Contenido', await dicho(p));

console.log('6c. respeta «moviendo» y «solo mirar»');
const nAntes = (await ids()).length;
await limpiarDicho(p);
await mesa(async () => { const m = window.__taller.mesa; m.moviendo = true; await m.nuevoCapitulo(); m.moviendo = false; });
verifica((await ids()).length === nAntes && /moviendo/i.test(await dicho(p)), 'mientras se mueve algo no crea nada y lo dice', await dicho(p));
await limpiarDicho(p);
/* El libro entero solo se mira: no crea nada y lo dice claro */
await mesa(async () => { const m = window.__taller.mesa; m.irA(m.paginas.length); m.editable = false; await m.nuevoCapitulo(); m.editable = true; });
verifica((await ids()).length === nAntes && /este libro solo se puede mirar/i.test(await dicho(p)), 'si el libro entero solo se mira, no crea nada y lo dice claro', await dicho(p));
/* Un capitulo que se mira pero el libro se puede editar: no se escribe dentro de el, asi que SI se crea el nuevo despues */
await limpiarDicho(p);
await mesa(async () => { const m = window.__taller.mesa; m.irA(m.paginas.length); m.hojaActiva = null; const u = m.vivos[m.vivos.length - 1]; u.editor.setEditable(false, false); await m.nuevoCapitulo(); u.editor.setEditable(true, false); });
await esperar(500);
verifica((await ids()).length === nAntes + 1, 'si solo ese capitulo se mira y el libro es editable, el capitulo nuevo se crea', (await ids()).length);

console.log('7. un clic no suelta la seleccion de texto');
await abrir(p, esperar);
await sembrar(p, esperar);
const sel = await mesa(() => {
  const m = window.__taller.mesa, v = m.vivos[1], e = v.editor;
  e.commands.setTextSelection({ from: 3, to: 12 });
  e.view.focus();
  return { from: e.state.selection.from, to: e.state.selection.to };
});
await esperar(300);
await irA((await capitulos(p))[1].primera + 1);
await clicEnMargen(1);
const sel2 = await mesa(() => { const s = window.__taller.mesa.vivos[1].editor.state.selection; return { from: s.from, to: s.to }; });
verifica(sel.to > sel.from && sel2.from === sel.from && sel2.to === sel.to, 'la seleccion de texto sigue igual despues de pulsar en el margen', [sel, sel2]);

console.log('8. una pagina de PDF dice de quien es su color de fondo');
await abrir(p, esperar);
await sembrar(p, esperar);
const nombreA = (await mesa(() => window.__taller.mesa.nombresDeCapitulos()))[0];
const pdfN = await mesa(() => window.__taller.mesa.paginas.findIndex((q) => q.vista && q.vista.node.attrs.fondo) + 1);
await mesa((n) => { const m = window.__taller.mesa; m.irA(n); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); m.paginas[n - 1].vista.hoja.focus({ preventScroll: true }); }, pdfN);
await esperar(500);
const textoPanel = await mesa(() => document.querySelector('[data-tal-panel]').textContent);
verifica(textoPanel.includes(`se ve el color del capítulo «${nombreA}»`), 'Propiedades de la pagina de PDF dice de quien es el color que se ve donde el PDF no cubre', textoPanel.slice(0, 360));
verifica(!/Un PDF traído conserva su diseño/.test(textoPanel) && (textoPanel.match(/conserva su diseño/g) || []).length === 1, 'y el mensaje es uno solo, sin repetir ni contradecirse', textoPanel.slice(0, 360));
if (SHOTS) { await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: `${SHOTS}/errores2-pdf-aviso-color.png` }); }
await mesa(() => { window.__taller.mesa.activo = window.__taller.mesa.vivos[1]; });
await p.locator('[data-tal-panel] button', { hasText: 'Cambiar ese color' }).first().click(); await esperar(500);
const abierto = await mesa(() => { const d = document.querySelector('[data-tal-colores-menu]'); return { abierto: d.open, visible: d.offsetParent !== null, pestana: document.querySelector('[data-pestana="diseno"]').getAttribute('aria-selected') }; });
verifica(abierto.abierto && abierto.pestana === 'true', 'el boton abre Diseño → Colores', abierto);
const cabPdf = await cabecera();
verifica(cabPdf !== null && cabPdf.includes(`«${nombreA}»`), 'y el panel habla del capitulo de esa pagina (aunque el activo era otro)', cabPdf);

console.log('9. la cinta (Negrita, Lista) NO sigue al capitulo activo de los paneles');
await abrir(p, esperar);
await sembrar(p, esperar);
await mesa(() => {
  const m = window.__taller.mesa, A = m.vivos[0], B = m.vivos[1];
  B.editor.commands.setTextSelection({ from: 3, to: 12 });
  A.editor.commands.setTextSelection({ from: 3, to: 9 });
  A.editor.view.focus();
});
await esperar(300);
const htmlB = await mesa(() => window.__taller.mesa.vivos[1].editor.getHTML());
const primeraB = await mesa(() => window.__taller.mesa.vivos[1].primera);
await p.locator(`.tal-miniaturas .mini[data-n="${primeraB + 1}"]`).click(); await esperar(300);
const activoTrasClic = await mesa(() => window.__taller.mesa.vivos.indexOf(window.__taller.mesa.activo));
verifica(activoTrasClic === 1, 'el clic en la miniatura de B lo vuelve el capitulo de los paneles', activoTrasClic);
await p.locator('[data-pestana="inicio"]').first().click().catch(() => {}); await esperar(200);
await p.locator('[data-b-marca="bold"]').first().click(); await esperar(400);
const tras = await mesa(() => ({ B: window.__taller.mesa.vivos[1].editor.getHTML(), A: window.__taller.mesa.vivos[0].editor.getHTML() }));
verifica(tras.B === htmlB, 'pero Negrita NO se aplica en B (su seleccion vieja): se aplica en A o no hace nada', tras.B.slice(0, 120));
verifica(/<strong>/.test(tras.A), 'y se aplico en A, donde esta el cursor', tras.A.slice(0, 160));

console.log('10. pulsar en el capitulo que ya habla el panel no lo repinta');
await abrir(p, esperar);
await sembrar(p, esperar);
await mesa(() => { const m = window.__taller.mesa; m.ponerActivo(m.vivos[1]); });
await esperar(300);
const kB = (await capitulos(p))[1].primera;
await irA(kB + 1);
await mesa(() => { const e = document.querySelector('[data-tal-cap-activo]'); e.dataset.marca = '1'; });
await clicEnMargen(1);
await clicEnMargen(1);
verifica(await mesa(() => { const e = document.querySelector('[data-tal-cap-activo]'); return !!e && e.dataset.marca === '1'; }), 'dos pulsaciones en el margen de B (ya activo): el panel sigue siendo el mismo, no se repinta');
/* Un selector de color abierto sigue abierto cuando se vuelve a pulsar en el capitulo que ya es el activo */
await abrirColores(p, esperar);
const boton = p.locator('[data-tal-colores] .tal-color__boton').first();
await boton.click(); await esperar(300);
const abiertoAntes = await boton.getAttribute('aria-expanded');
const repintes = await mesa(() => { const t = window.__taller, m = t.mesa, orig = t.ponerColoresCapitulo.bind(t); let n = 0; t.ponerColoresCapitulo = (...a) => { n++; return orig(...a); }; m.ponerActivo(m.vivos[1]); m.ponerActivo(m.vivos[1]); t.ponerColoresCapitulo = orig; return n; });
await esperar(300);
verifica(abiertoAntes === 'true' && (await boton.getAttribute('aria-expanded')) === 'true' && repintes === 0, 'con un selector de color abierto, volver a pulsar el mismo capitulo no lo cierra ni repinta el panel', { abiertoAntes, repintes });
await p.keyboard.press('Escape'); await esperar(200);

console.log('11. el aviso no se queda pegado en otro capitulo');
await mesa(() => { const m = window.__taller.mesa; m.decir('Aviso de prueba'); });
await esperar(700);
await mesa(() => { const m = window.__taller.mesa; m.ponerActivo(m.vivos[0]); });
await esperar(300);
verifica((await dicho(p)) === '', 'al pasar a otro capitulo, el aviso de antes se va', await dicho(p));

console.log('12. el boton «Esta imagen no llegó» se lee (tiene el color de los demas avisos)');
const pdfAbs = await mesa(() => { const m = window.__taller.mesa; return m.paginas.findIndex((q) => q.vista && q.vista.node.attrs.fondo) + 1; });
await irA(pdfAbs); await esperar(500);
const lum = await mesa(() => { const b = document.querySelector('.hoja__falla'); if (!b) return -1; const [r, g, bl] = getComputedStyle(b).color.match(/\d+/g).map(Number); return 0.299 * r + 0.587 * g + 0.114 * bl; });
verifica(lum === -1 || lum > 150, 'su texto es claro sobre el fondo oscuro', lum);

console.log('13. un nombre con \$& y {paginas} se muestra tal cual');
await abrir(p, esperar);
await sembrar(p, esperar);
const raro = 'X$&{paginas}$1Y';
await mesa((t) => { const m = window.__taller.mesa; m.vivos[0].cap.titulo = t; m.medir(); m.ponerActivo(m.vivos[0]); }, raro);
await esperar(500);
const cab13 = await cabecera();
verifica(cab13 !== null && cab13.includes('«' + raro + '»'), 'la cabecera del panel lleva el nombre tal cual (sin que $& ni {paginas} se sustituyan)', cab13);
const nPdf13 = await mesa(() => window.__taller.mesa.paginas.findIndex((q) => q.vista && q.vista.node.attrs.fondo) + 1);
await mesa((n) => { const m = window.__taller.mesa; m.irA(n); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); m.paginas[n - 1].vista.hoja.focus({ preventScroll: true }); }, nPdf13);
await esperar(500);
verifica((await mesa(() => document.querySelector('[data-tal-panel]').textContent)).includes('«' + raro + '»'), 'y el aviso de la pagina de PDF tambien', '');

await fin();
