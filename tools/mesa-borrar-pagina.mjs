/* PRUEBA EN NAVEGADOR: borrar una pagina SIEMPRE dice algo (plan 2026-12-18, etapa S2).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-borrar-pagina.mjs
   Variables: BASE, NAVEGADOR, PLAYWRIGHT_CORE, SHOTS (ver tools/lib-libro-errores.mjs). Sale con codigo 1 si algo falla.

   El error de Juanjo: «a veces no puedo eliminar paginas y ni entiendo por que». Habia casos mudos: Supr en la miniatura de una hoja de
   texto o del Contenido, un capitulo que solo se mira, y Retroceso que nunca borraba. Ahora `Mesa.porQueNoBorrar(pagina)` da el motivo en
   palabras llanas (o '' si se puede) y lo usan la ayuda del menu, `borrarPagina`, Supr y Retroceso de la hoja y Supr de las miniaturas.

   Cubre: Supr en la miniatura de una hoja de texto y en la del Contenido avisan; Retroceso con la hoja enfocada y sin objeto elegido borra la
   pagina libre igual que Supr (un solo Ctrl+Z la trae); con un objeto elegido, Retroceso borra el objeto y no la pagina; un capitulo que solo
   se mira avisa en Supr, en Retroceso, en el boton del panel y en la ayuda del menu; mientras se mueve otra pagina, borrar avisa y no borra. */
import { lanzar, abrir, sembrar, limpiarDicho, dicho, SHOTS } from './lib-libro-errores.mjs';

const { p, verifica, esperar, fin } = await lanzar();
const mesa = (f, ...a) => p.evaluate(f, ...a);
const libres = () => mesa(() => window.__taller.mesa.paginas.filter((q) => q.vista).length);
const conTexto = (re) => (t) => re.test(t);

await abrir(p, esperar);
await sembrar(p, esperar);

/* Una pagina libre nueva (de diseño) al final de A, y la hoja enfocada */
const nuevaLibre = async () => {
  await mesa(() => { const m = window.__taller.mesa; m.irA(m.paginas.findIndex((q) => q.vivo === m.vivos[0] && q.vista && q.vista.node.attrs.fondo) + 1); m.activo = m.vivos[0]; m.hojaActiva = null; const h = m.ponerLibre({ nombre: 'Página libre', objetos: [] }); h.hoja.focus({ preventScroll: true }); });
  await esperar(500);
};
/* Quita todas las paginas libres de diseño que hayan quedado (directo, sin teclas) para que cada seccion parta de cero */
const limpiarLibres = async () => { for (let i = 0; i < 10; i++) { const hay = await mesa(() => { const m = window.__taller.mesa, q = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); if (!q) return false; m.borrarPagina(q.vista); return true; }); if (!hay) break; await esperar(250); } };
const hojaDeDiseno = () => mesa(() => { const q = window.__taller.mesa.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); return q ? window.__taller.mesa.paginas.indexOf(q) + 1 : 0; });
const enfocarHoja = async (n) => { if (!n) { await nuevaLibre(); n = await hojaDeDiseno(); } await mesa((i) => { const q = window.__taller.mesa.paginas[i - 1]; q.vista.hoja.focus({ preventScroll: true }); }, n); await esperar(250); };

console.log('A. Supr en la miniatura de una hoja de texto y en la del Contenido');
const nTexto = await mesa(() => window.__taller.mesa.paginas.findIndex((q) => !q.indice && !q.vista) + 1);
await p.locator(`.tal-miniaturas .mini[data-n="${nTexto}"]`).click(); await esperar(300);
await limpiarDicho(p);
await p.locator(`.tal-miniaturas .mini[data-n="${nTexto}"]`).press('Delete'); await esperar(300);
let d = await dicho(p);
verifica(conTexto(/texto/i)(d) && d.length > 10, 'Supr en una hoja de texto dice por que no', d);
const nIndice = await mesa(() => window.__taller.mesa.paginas.findIndex((q) => q.indice) + 1);
await p.locator(`.tal-miniaturas .mini[data-n="${nIndice}"]`).click(); await esperar(300);
await limpiarDicho(p);
await p.locator(`.tal-miniaturas .mini[data-n="${nIndice}"]`).press('Delete'); await esperar(300);
d = await dicho(p);
verifica(/contenido/i.test(d), 'Supr en el Contenido dice por que no', d);
await limpiarDicho(p);
await p.locator(`.tal-miniaturas .mini[data-n="${nTexto}"]`).press('Backspace'); await esperar(300);
verifica((await dicho(p)).length > 10, 'Retroceso en una hoja de texto tambien dice por que no', await dicho(p));

console.log('B. Retroceso y Supr borran una pagina libre, pero a la segunda pulsacion');
await nuevaLibre();
let antes = await libres();
let n = await hojaDeDiseno();
await enfocarHoja(n);
await limpiarDicho(p);
await p.keyboard.press('Backspace'); await esperar(300);
verifica((await libres()) === antes && /otra vez/i.test(await dicho(p)), 'UNA sola pulsacion de Retroceso NO borra: avisa «pulsa otra vez»', { libres: await libres(), antes, dice: await dicho(p) });
await p.keyboard.press('Backspace'); await esperar(500);
verifica((await libres()) === antes - 1, 'la segunda pulsacion de Retroceso borra la pagina', [antes, await libres()]);
await mesa(() => window.__taller.historia('undo')); await esperar(900);
verifica((await libres()) === antes, 'un solo Deshacer la trae', { antes, ahora: await libres() });
n = await hojaDeDiseno(); await enfocarHoja(n);
await limpiarDicho(p);
await p.keyboard.press('Delete'); await esperar(300);
verifica((await libres()) === antes && /otra vez/i.test(await dicho(p)), 'Supr en la hoja tambien pide otra pulsacion (igual que en las miniaturas)', await dicho(p));
await p.keyboard.press('Delete'); await esperar(500);
verifica((await libres()) === antes - 1, 'la segunda pulsacion de Supr borra la pagina', await libres());
/* Una pulsacion, espera larga, otra pulsacion: ya no es la segunda de la pareja */
await nuevaLibre(); antes = await libres(); n = await hojaDeDiseno(); await enfocarHoja(n);
await p.keyboard.press('Backspace'); await esperar(3400);
await p.keyboard.press('Backspace'); await esperar(400);
verifica((await libres()) === antes, 'pasados unos segundos, la pareja se desarma: la pulsacion nueva vuelve a preguntar', await libres());

console.log('B2. recien salido de un cuadro de texto, Retroceso y Supr se ignoran 600 ms');
await limpiarLibres();
await nuevaLibre(); antes = await libres(); n = await hojaDeDiseno(); await enfocarHoja(n);
await mesa(() => { const m = window.__taller.mesa, q = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo), v = q.vista; v.agregar({ tipo: 'texto', texto: 'hola', x: 20, y: 30, w: 40, h: 10, rot: 0, tam: '14pt', color: '', fuente: '', alinear: '' }); const o = v.objetos[v.objetos.length - 1]; v.escribir(v.hoja.querySelector('[data-o="' + o.id + '"]'), o); });
await esperar(200);
await p.keyboard.type('x'); await p.keyboard.press('Escape');
await limpiarDicho(p);
await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await p.keyboard.press('Delete'); await p.keyboard.press('Delete'); await esperar(300);
const objsB2 = await mesa(() => { const q = window.__taller.mesa.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); return q ? q.vista.objetos.length : -1; });
verifica((await libres()) === antes && objsB2 === 1, 'Esc y enseguida Retroceso/Supr (dos veces): ni borra la pagina ni el objeto', { libres: await libres(), antes, objsB2 });
await esperar(800);
await mesa(() => { const m = window.__taller.mesa, q = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); if (q) m.borrarPagina(q.vista); });
await esperar(500);

console.log('C. con un objeto elegido, Retroceso borra el objeto y no la pagina');
await limpiarLibres();
await nuevaLibre();
antes = await libres();
await mesa(() => { const m = window.__taller.mesa, q = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); q.vista.agregar({ tipo: 'texto', texto: 'hola', x: 20, y: 30, w: 40, h: 10, rot: 0, tam: '14pt', color: '', fuente: '', alinear: '' }); });
await esperar(400);
await p.keyboard.press('Backspace'); await esperar(500);
const objs = await mesa(() => { const q = window.__taller.mesa.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); return q ? q.vista.objetos.length : -1; });
verifica((await libres()) === antes && objs === 0, 'Retroceso quita el objeto elegido y la pagina se queda', { libres: await libres(), antes, objs });

console.log('D. un capitulo que solo se mira');
n = await hojaDeDiseno(); await enfocarHoja(n);
await mesa(() => { window.__taller.mesa.vivos[0].editor.setEditable(false, false); });
antes = await libres();
for (const tecla of ['Delete', 'Backspace']) {
  await limpiarDicho(p);
  await p.keyboard.press(tecla); await esperar(300);
  d = await dicho(p);
  verifica((await libres()) === antes && /solo se puede mirar/i.test(d), `${tecla}: no borra y dice que solo se mira`, d);
}
await limpiarDicho(p);
await mesa(() => { const m = window.__taller.mesa; const q = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); m.borrarPagina(q.vista); });
await esperar(300);
verifica(/solo se puede mirar/i.test(await dicho(p)) && (await libres()) === antes, 'borrarPagina directo tambien lo dice', await dicho(p));
/* el boton del panel (dos pasos) */
await mesa(() => { const m = window.__taller.mesa; m.vivos[0].editor.setEditable(true, false); });
await mesa(() => { const m = window.__taller.mesa; m.vivos[0].editor.setEditable(false, false); });
await esperar(200);
const boton = p.locator('[data-tal-panel] [aria-label="Eliminar página"]').first();
if (await boton.count()) {
  await limpiarDicho(p);
  const asa = await boton.elementHandle();
  await asa.click(); await esperar(150); await asa.click(); await esperar(300);
  verifica(/solo se puede mirar/i.test(await dicho(p)), 'el boton «Eliminar página» del panel tambien lo dice', await dicho(p));
} else verifica(true, 'el panel no esta abierto: no hay boton que probar (se prueba el camino por borrarPagina)');
/* la ayuda del menu */
n = await hojaDeDiseno();
await p.locator(`.tal-miniaturas .mini[data-n="${n}"]`).click({ button: 'right' }); await esperar(300);
const ayudaMenu = await mesa(() => { const b = [...document.querySelectorAll('.tal-menu:popover-open .tal-menu__op')].find((x) => /Eliminar página/.test(x.textContent)); return b ? { apagado: b.disabled || b.getAttribute('aria-disabled') === 'true', title: b.title } : null; });
verifica(ayudaMenu && ayudaMenu.apagado && /solo se puede mirar/i.test(ayudaMenu.title), 'en el menu, «Eliminar página» apagado explica por que', ayudaMenu);
await p.keyboard.press('Escape'); await esperar(200);
const ayudaTexto = await (async () => {
  await p.locator(`.tal-miniaturas .mini[data-n="${nTexto}"]`).click({ button: 'right' }); await esperar(300);
  const r = await mesa(() => { const b = [...document.querySelectorAll('.tal-menu:popover-open .tal-menu__op')].find((x) => /Eliminar página/.test(x.textContent)); return b ? { apagado: b.disabled || b.getAttribute('aria-disabled') === 'true', title: b.title } : null; });
  await p.keyboard.press('Escape'); await esperar(200);
  return r;
})();
verifica(ayudaTexto && ayudaTexto.apagado && /texto/i.test(ayudaTexto.title), 'en el menu de una hoja de texto, tambien', ayudaTexto);
await mesa(() => { window.__taller.mesa.vivos[0].editor.setEditable(true, false); });

console.log('E. mientras se mueve otra pagina');
n = await hojaDeDiseno(); await enfocarHoja(n);
antes = await libres();
await limpiarDicho(p);
await mesa(() => { const m = window.__taller.mesa; m.moviendo = true; const q = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo); m.borrarPagina(q.vista); m.moviendo = false; });
await esperar(300);
verifica((await libres()) === antes && /moviendo/i.test(await dicho(p)), 'borrar mientras se mueve: avisa y no borra', await dicho(p));

console.log('F. porQueNoBorrar, directo');
const motivos = await mesa(() => {
  const m = window.__taller.mesa, ok = m.paginas.find((x) => x.vista && !x.vista.node.attrs.fondo), tex = m.paginas.find((x) => !x.indice && !x.vista), ind = m.paginas.find((x) => x.indice);
  return { ok: m.porQueNoBorrar(ok), texto: m.porQueNoBorrar(tex), indice: m.porQueNoBorrar(ind), nada: m.porQueNoBorrar(null) };
});
verifica(motivos.ok === '' && /texto/i.test(motivos.texto) && /contenido/i.test(motivos.indice) && motivos.nada.length > 0, 'una libre se puede (vacio); texto, Contenido y «nada» dan su motivo', motivos);

if (SHOTS) {
  await limpiarDicho(p);
  await p.setViewportSize({ width: 1280, height: 800 });
  /* el aviso mas largo: el del Contenido, que dice el camino exacto */
  await p.locator(`.tal-miniaturas .mini[data-n="${nIndice}"]`).click(); await esperar(300);
  await p.locator(`.tal-miniaturas .mini[data-n="${nIndice}"]`).press('Delete'); await esperar(300);
  await p.screenshot({ path: `${SHOTS}/errores2-no-borrar.png` });
  const pie = await mesa(() => { const d = document.querySelector('[data-tal-dicho]'); return { texto: d.textContent, title: d.title, alto: d.getBoundingClientRect().height, scroll: d.scrollHeight }; });
  verifica(pie.title === pie.texto && pie.texto.length > 60, 'el aviso completo tambien va en el title del pie', pie);
}
await fin();
