/* EL INTERLINEADO DEL TALLER (etapas 5 y 6 del plan 2026-12-05), sin navegador:
     node tools/test-interlineado.mjs
   Etapa 5: el espacio entre renglones por tipo de texto (titulos, cita, pasaje, listas, cuadros, contenido) y el espacio antes y
   despues de los parrafos, guardado en `ConfigPagina.renglones` (una cadena corta, como `notas.pesos`). Un libro de antes se ve igual.
   Etapa 6: `interlinea`, `antes` y `despues` en cada parrafo y titulo (como `alinear`): tope 0,8 a 4 renglones y 0 a 72 pt, lo malo
   se tira; varios parrafos a la vez y un solo Ctrl+Z; la cinta lee el valor de lo elegido (en blanco si hay mezcla).
   Lo que toca hoja.js, objetos.js… se prueba en tools/test-interlineado-hoja.mjs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from '../src/scripts/contenido/taller/Renglones.js';
import { ConfigPagina, PAGINA_BYTES_MAX } from '../src/scripts/contenido/taller/ConfigPagina.js';
import { limpiarContenido, aNodos } from '../src/scripts/contenido/taller/TextoLibro.js';
import * as P from '../src/scripts/contenido/taller/tipos/parrafo.js';
import * as T from '../src/scripts/contenido/taller/tipos/titulo.js';
import * as E from '../src/scripts/contenido/taller/estiloCopiado.js';
import { estiloSeguro } from '../src/scripts/contenido/taller/armar.js';
import { PORTAL_TEXTOS } from '../src/data/portal/textos.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const tx = PORTAL_TEXTOS.es.panel.taller;

console.log('los valores: renglones entre 0,8 y 4, espacio entre 0 y 72 pt');
await ok('lineaValida: el tope se queda en el tope, lo que no es un numero se tira', () => {
  assert.equal(R.lineaValida(1.5), 1.5);
  assert.equal(R.lineaValida(1.15), 1.15);
  assert.equal(R.lineaValida(.8), .8);
  assert.equal(R.lineaValida(4), 4);
  assert.equal(R.lineaValida(.2), .8, 'de menos: el minimo');
  assert.equal(R.lineaValida(0), .8);
  assert.equal(R.lineaValida(9), 4, 'de mas: el maximo');
  assert.equal(R.lineaValida(1.23456), 1.23, 'dos decimales');
  for (const raro of [null, undefined, NaN, Infinity, -Infinity, '1.5', '', 'x', true, {}, [], [1.5], () => 1, 1n === 1n ? Symbol('x') : 0]) assert.equal(R.lineaValida(raro), null, String(typeof raro));
});
await ok('puntosValidos: de 0 a 72, un decimal; cero es un valor (quita el espacio)', () => {
  assert.equal(R.puntosValidos(12), 12);
  assert.equal(R.puntosValidos(0), 0);
  assert.equal(R.puntosValidos(72), 72);
  assert.equal(R.puntosValidos(-5), 0);
  assert.equal(R.puntosValidos(500), 72);
  assert.equal(R.puntosValidos(6.25), 6.3);
  for (const raro of [null, undefined, NaN, Infinity, '12', '', false, {}, []]) assert.equal(R.puntosValidos(raro), null, String(typeof raro));
});
await ok('los seis interlineados de Word y el de siempre caben', () => {
  assert.deepEqual(R.INTERLINEAS, [1, 1.15, 1.5, 2, 2.5, 3]);
  for (const v of R.INTERLINEAS) assert.equal(R.lineaValida(v), v);
  assert.equal(R.ESPACIO_PT, 12);
});
await ok('formatoLineas escribe con coma, como en Word', () => {
  assert.equal(R.formatoLineas(1), '1,0');
  assert.equal(R.formatoLineas(1.15), '1,15');
  assert.equal(R.formatoLineas(1.5), '1,5');
  assert.equal(R.formatoLineas(2), '2,0');
  assert.equal(R.formatoLineas(null), '');
});

console.log('el espacio de un parrafo: lo que va al estilo');
await ok('datosDeEspacio guarda solo lo valido; el estilo lleva renglones y pt', () => {
  assert.deepEqual(R.datosDeEspacio({}), {});
  assert.deepEqual(R.datosDeEspacio({ interlinea: 1.5, antes: 12, despues: 0 }), { interlinea: 1.5, antes: 12, despues: 0 });
  assert.deepEqual(R.datosDeEspacio({ interlinea: 99, antes: -3, despues: 8000 }), { interlinea: 4, antes: 0, despues: 72 });
  assert.deepEqual(R.datosDeEspacio({ interlinea: 'x', antes: null, despues: '12pt' }), {}, 'lo malo se tira');
  assert.deepEqual(R.datosDeEspacio(null), {});
  assert.deepEqual(R.datosDeEspacio({ interlinea: 1.5, onclick: 'x', __proto__: { antes: 5 } }), { interlinea: 1.5 });
  assert.deepEqual(R.estiloDeEspacio({}), {});
  assert.deepEqual(R.estiloDeEspacio({ interlinea: 1.15, antes: 12, despues: 0 }), { 'line-height': '1.15', 'margin-top': '12pt', 'margin-bottom': '0pt' });
  assert.deepEqual(R.estiloDeEspacio({ interlinea: 2 }), { 'line-height': '2' });
  assert.deepEqual(R.estiloDeEspacio({ antes: 'url(x)', interlinea: '1; color: red' }), {});
});

console.log('el parrafo y el titulo guardan su espacio (como la alineacion)');
await ok('un parrafo sin espacio propio se guarda IGUAL que siempre (ni una clave de mas)', () => {
  assert.deepEqual(P.datos('paragraph', { capital: false, alinear: '' }), { capital: false, alinear: '' });
  assert.deepEqual(T.datos('heading', { level: 2, alinear: '', id: '' }), { level: 2, alinear: '', id: '' });
  assert.deepEqual(P.datos('paragraph', { capital: true, alinear: 'centro', interlinea: null, antes: null, despues: null }), { capital: true, alinear: 'centro' });
  assert.deepEqual(P.web({ attrs: { capital: false, alinear: '' } }, []).estilo, {}, 'sin estilo propio');
});
await ok('el parrafo y el titulo guardan interlinea, antes y despues, y los dibujan en su estilo', () => {
  const a = { capital: false, alinear: 'centro', interlinea: 1.5, antes: 6, despues: 0 };
  assert.deepEqual(P.datos('paragraph', a), a);
  assert.deepEqual(P.web({ attrs: a }, []).estilo, { 'text-align': 'center', 'line-height': '1.5', 'margin-top': '6pt', 'margin-bottom': '0pt' });
  assert.deepEqual(P.pdf({ attrs: a }, []).estilo, P.web({ attrs: a }, []).estilo);
  const h = T.web({ attrs: { level: 2, alinear: '', id: '', interlinea: 2, despues: 24 } }, []);
  assert.equal(h.tag, 'h2');
  assert.deepEqual(h.estilo, { 'line-height': '2', 'margin-bottom': '24pt' });
  assert.deepEqual(T.datos('heading', { level: 3, interlinea: 3 }), { level: 3, alinear: '', id: '', interlinea: 3 });
});
await ok('lo malo no entra: topes, textos, cosas raras', () => {
  const r = P.datos('paragraph', { interlinea: 9, antes: -4, despues: 500 });
  assert.deepEqual([r.interlinea, r.antes, r.despues], [4, 0, 72]);
  const m = P.datos('paragraph', { interlinea: '1.5', antes: 'mucho', despues: { a: 1 } });
  assert.equal('interlinea' in m || 'antes' in m || 'despues' in m, false);
  assert.deepEqual(P.web({ attrs: { interlinea: 'calc(1+1); color: red', antes: '1pt; x' } }, []).estilo, {});
});
await ok('el capitulo entero: limpiarContenido lo guarda, lo malo se tira y el arbol del PDF lo lleva', () => {
  const doc = { type: 'doc', content: [
    { type: 'paragraph', attrs: { interlinea: 2, antes: 12, despues: 0 }, content: [{ type: 'text', text: 'Uno' }] },
    { type: 'heading', attrs: { level: 1, interlinea: 1.15 }, content: [{ type: 'text', text: 'Dos' }] },
    { type: 'paragraph', attrs: { interlinea: 'mal', antes: 1e9 }, content: [{ type: 'text', text: 'Tres' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Cuatro' }] }
  ] };
  const l = limpiarContenido({ doc }).contenido.doc.content;
  assert.deepEqual([l[0].attrs.interlinea, l[0].attrs.antes, l[0].attrs.despues], [2, 12, 0]);
  assert.equal(l[1].attrs.interlinea, 1.15);
  assert.deepEqual([l[2].attrs.interlinea, l[2].attrs.antes], [undefined, 72], 'el texto no entra; lo enorme se queda en 72');
  assert.deepEqual(l[3].attrs, { capital: false, alinear: '' }, 'el de siempre, igual');
  const arbol = aNodos({ doc }, 'pdf');
  assert.equal(arbol[0].estilo['line-height'], '2');
  assert.equal(arbol[0].estilo['margin-top'], '12pt');
  assert.equal(arbol[0].estilo['margin-bottom'], '0pt');
  assert.equal(arbol[1].estilo['line-height'], '1.15');
  assert.deepEqual(arbol[3].estilo, {});
  /* La misma puerta de siempre: el estilo solo pasa si es lo que fabrica este modulo */
  for (const [k, v] of Object.entries(arbol[0].estilo)) assert.equal(estiloSeguro(k, v), true, `${k}: ${v}`);
});
await ok('estiloSeguro: line-height y margin-top / margin-bottom, y nada mas', () => {
  for (const v of ['0.8', '1', '1.15', '1.5', '2', '4']) assert.equal(estiloSeguro('line-height', v), true, v);
  for (const v of ['0.5', '4.5', '5', '-1', '1.5em', '150%', 'normal', '1.555', '1e3', 'calc(1+1)', '1.5; color: red', 'var(--x)', 'url(x)', '1.5 !important', '']) assert.equal(estiloSeguro('line-height', v), false, v);
  for (const k of ['margin-top', 'margin-bottom']) {
    for (const v of ['0pt', '12pt', '72pt', '6.5pt']) assert.equal(estiloSeguro(k, v), true, `${k} ${v}`);
    for (const v of ['73pt', '-1pt', '12', '12px', '1em', '12pt 4pt', 'auto', '1e2pt', '12pt; x', 'var(--m)', '6.55pt', '']) assert.equal(estiloSeguro(k, v), false, `${k} ${v}`);
  }
  assert.equal(estiloSeguro('margin-left', '12pt'), false, 'solo arriba y abajo');
});

console.log('el rodillo de estilo copia el espacio del parrafo');
await ok('Copiar estilo lleva interlinea, antes y despues; un bloque sin espacio propio queda como siempre', () => {
  assert.deepEqual(E.estiloDeBloque({ type: 'paragraph', attrs: { alinear: 'centro' } }), { tipo: 'paragraph', alinear: 'centro' });
  assert.deepEqual(E.estiloDeBloque({ type: 'paragraph', attrs: { alinear: '', interlinea: 2, antes: 12, despues: 0 } }), { tipo: 'paragraph', alinear: '', interlinea: 2, antes: 12, despues: 0 });
  assert.deepEqual(E.estiloDeBloque({ type: 'heading', attrs: { level: 2, alinear: '', interlinea: 99 } }), { tipo: 'heading', nivel: 2, alinear: '', interlinea: 4 });
  const e = E.capturarEstilo([], { type: 'paragraph', attrs: { alinear: 'derecha', interlinea: 1.5, despues: 6 } });
  assert.deepEqual(E.bloquePintado({ type: 'paragraph', attrs: { capital: true, alinear: '' } }, e), { type: 'paragraph', attrs: { alinear: 'derecha', capital: true, interlinea: 1.5, despues: 6 } });
  /* Pintar con un bloque sin espacio propio deja al pintado sin el suyo (como la alineacion) */
  const sin = E.capturarEstilo([], { type: 'paragraph', attrs: { alinear: '' } });
  assert.deepEqual(E.bloquePintado({ type: 'paragraph', attrs: { interlinea: 3, alinear: 'centro' } }, sin), { type: 'paragraph', attrs: { alinear: '', capital: false } });
});

console.log('los renglones del libro: una cadena corta en ConfigPagina');
await ok('limpiarRenglones: treinta cifras, cada lugar su valor; lo malo se pone en cero; todo en cero es «»', () => {
  assert.equal(R.limpiarRenglones(''), '');
  assert.equal(R.limpiarRenglones(undefined), '');
  assert.equal(R.limpiarRenglones('0'.repeat(30)), '');
  assert.equal(R.limpiarRenglones('140'.padEnd(30, '0')), '140'.padEnd(30, '0'));
  for (const raro of [null, 3, {}, [], 'x'.repeat(30), '1'.repeat(29), '1'.repeat(31), '12 345678901234567890123456789']) assert.equal(R.limpiarRenglones(raro), '', String(raro));
  /* Un lugar con un numero que no es un interlineado (50 = 0,5 renglones; 999) se queda en cero; los demas se guardan */
  assert.equal(R.limpiarRenglones('050' + '150' + '0'.repeat(24)), '000' + '150' + '0'.repeat(24));
  assert.equal(R.limpiarRenglones('999' + '0'.repeat(27)), '', 'solo uno y malo: todo en cero');
  /* El espacio de los parrafos: 001 es 0 pt, 721 es 72 pt, 722 no existe */
  assert.equal(R.limpiarRenglones('0'.repeat(24) + '001' + '722'), '0'.repeat(24) + '001' + '000');
});
await ok('leerRenglones / cadenaDeRenglones: ida y vuelta; el cero de los pt es un valor, no «nada»', () => {
  const o = R.leerRenglones('');
  assert.deepEqual(Object.keys(o), [...R.TIPOS_RENGLON, 'antes', 'despues']);
  assert.ok(Object.values(o).every((v) => v === null));
  const c = R.cadenaDeRenglones({ t1: 1.4, t2: 1.15, t3: null, cita: 2, pasaje: 1.5, listas: 1.25, cuadros: 1.8, indice: 1, antes: 0, despues: 12.5 });
  assert.equal(c.length, 30);
  assert.deepEqual(R.leerRenglones(c), { t1: 1.4, t2: 1.15, t3: null, cita: 2, pasaje: 1.5, listas: 1.25, cuadros: 1.8, indice: 1, antes: 0, despues: 12.5 });
  assert.equal(R.cadenaDeRenglones({}), '');
  assert.equal(R.cadenaDeRenglones(null), '');
  assert.equal(R.cadenaDeRenglones({ t1: 'x', antes: '3' }), '', 'lo que no es numero se tira');
  assert.deepEqual(R.leerRenglones(R.cadenaDeRenglones({ t1: 9, despues: 900 })), { ...R.leerRenglones(''), t1: 4, despues: 72 }, 'los topes');
  /* Un valor suelto cambia solo su lugar */
  assert.equal(R.cadenaDeRenglones({ ...R.leerRenglones(c), t1: null }).slice(0, 3), '000');
});
await ok('ConfigPagina: sin datos, como siempre; con datos, los guarda; lo malo no entra', () => {
  const vieja = new ConfigPagina({ cuerpo: { interlinea: 1.5 } });
  assert.equal(vieja.renglones, '');
  assert.equal(vieja.aDatos().renglones, '');
  const c = R.cadenaDeRenglones({ t1: 1.4, antes: 6 });
  assert.equal(new ConfigPagina({ renglones: c }).renglones, c);
  assert.equal(new ConfigPagina(new ConfigPagina({ renglones: c }).aDatos()).renglones, c, 'ida y vuelta');
  for (const raro of [1, null, {}, 'abc', '9'.repeat(30), '0'.repeat(30)]) assert.equal(new ConfigPagina({ renglones: raro }).renglones, '', String(raro));
  /* Lo de antes no se mueve: el interlineado del cuerpo sigue donde estaba */
  assert.equal(new ConfigPagina({ cuerpo: { interlinea: 2 }, renglones: c }).cuerpo.interlinea, 2);
});
await ok('`pagina` sigue cabiendo en los 8000 bytes de la base con los renglones al maximo', () => {
  const pg = (x) => Array.isArray(x) ? '[' + x.map(pg).join(', ') + ']' : x && typeof x === 'object'
    ? '{' + Object.entries(x).map(([k, v]) => JSON.stringify(k) + ': ' + pg(v)).join(', ') + '}' : JSON.stringify(x);
  const bytes = (x) => new TextEncoder().encode(pg(x)).length;
  const sin = new ConfigPagina({}).aDatos(), con = new ConfigPagina({ renglones: R.cadenaDeRenglones({ t1: 4, t2: 4, t3: 4, cita: 4, pasaje: 4, listas: 4, cuadros: 4, indice: 4, antes: 72, despues: 72 }) }).aDatos();
  const mas = bytes(con) - bytes(sin);
  console.log(`      (los renglones suman ${mas} bytes a la pagina; con el peor caso de test-marcas-notas, que mide el total, queda dentro de ${PAGINA_BYTES_MAX})`);
  assert.ok(mas <= 40, `${mas} bytes`);
  assert.equal(PAGINA_BYTES_MAX, 8000);
});
await ok('el CSS de los renglones: nada si no se pidio nada; una regla por lugar pedido, con su variable', () => {
  assert.equal(R.cssRenglones(''), '');
  assert.equal(R.cssRenglones('0'.repeat(30)), '');
  const css = R.cssRenglones(R.cadenaDeRenglones({ t1: 1.4, cita: 2, pasaje: 1.5, listas: 1.25, cuadros: 1.8, indice: 1, antes: 6, despues: 0 }));
  assert.match(css, /--rg-t1: 1\.4;/);
  assert.match(css, /\.libro h1 \{ line-height: var\(--rg-t1\); \}/);
  assert.ok(!/\.libro h2|--rg-t2|--rg-t3/.test(css), 't2 y t3 no se pidieron');
  assert.match(css, /\.libro blockquote \{ line-height: var\(--rg-cita\); \}/);
  assert.match(css, /\.libro \.pasaje blockquote \{ line-height: var\(--rg-pasaje\); \}/);
  assert.match(css, /\.libro \.pasaje--hebreo blockquote \{ line-height: calc\(var\(--rg-pasaje\) \+ \.25\); \}/, 'el hebreo conserva su .25 de mas');
  assert.match(css, /\.libro \.pasaje figcaption \{ line-height: var\(--rg-pasaje\); \}/);
  assert.match(css, /\.libro ul, \.libro ol \{ line-height: var\(--rg-listas\); \}/);
  assert.match(css, /\.obj--texto \{ line-height: var\(--rg-cuadros\); \}/);
  assert.match(css, /\.libro \.indice \{ line-height: var\(--rg-indice\); \}/);
  assert.match(css, /\.libro p \{ margin-top: 6pt; margin-bottom: 0pt; \}/);
  /* Cada valor es un numero: nunca texto */
  assert.ok(!/NaN|undefined|null|;;/.test(css));
  const solo = R.cssRenglones(R.cadenaDeRenglones({ despues: 9 }));
  assert.match(solo, /\.libro p \{ margin-bottom: 9pt; \}/);
  assert.ok(!/margin-top|line-height/.test(solo));
});
await ok('los valores de siempre son los de hoy (el panel los muestra como ayuda)', () => {
  assert.deepEqual(R.RENGLON_BASE, { t1: 1.2, t2: 1.25, t3: 1.3, pasaje: 1.3, cuadros: 1.3 });
  assert.deepEqual(R.TIPOS_RENGLON, ['t1', 't2', 't3', 'cita', 'pasaje', 'listas', 'cuadros', 'indice']);
});

console.log('el editor: lo que pega y lo que escribe (Editor.js usa estos mismos atributos)');
await ok('lineaDeCss y puntosDeCss: lo que el navegador devuelve; lo vacio o sin unidad no es un valor', () => {
  assert.equal(R.lineaDeCss('1.5'), 1.5);
  assert.equal(R.lineaDeCss('4'), 4);
  assert.equal(R.lineaDeCss('9'), 4, 'de mas: el tope');
  assert.equal(R.lineaDeCss('0'), .8, 'de menos: el tope');
  for (const raro of ['', 'normal', '1.5em', '150%', '-1', null, undefined, 3]) assert.equal(R.lineaDeCss(raro), null, String(raro));
  assert.equal(R.puntosDeCss('12pt'), 12);
  assert.equal(R.puntosDeCss('16px'), 12, 'el navegador devuelve px');
  assert.equal(R.puntosDeCss('0px'), 0, 'un 0pt nuestro vuelve como 0px y se conserva');
  assert.equal(R.puntosDeCss('0pt'), 0);
  assert.equal(R.puntosDeCss('500pt'), 72, 'el tope');
  for (const raro of ['0', '12', '', 'auto', '1em', '12%', '-4pt', '12pt 4pt', null, undefined, 12]) assert.equal(R.puntosDeCss(raro), null, `${raro}`);
});
await ok('los atributos del editor: estilo → atributo → estilo; lo invalido se tira; sin valor no escriben nada', () => {
  const A = R.atributosDeEspacio();
  assert.deepEqual(Object.keys(A), ['interlinea', 'antes', 'despues']);
  for (const k of Object.keys(A)) assert.equal(A[k].default, null);
  const el = (s) => ({ style: { lineHeight: '', marginTop: '', marginBottom: '', ...s } });
  assert.equal(A.interlinea.parseHTML(el({ lineHeight: '1.15' })), 1.15);
  assert.equal(A.antes.parseHTML(el({ marginTop: '12pt' })), 12);
  assert.equal(A.despues.parseHTML(el({ marginBottom: '0px' })), 0);
  assert.equal(A.antes.parseHTML(el({ marginTop: '0' })), null, 'un 0 pelado no es un valor');
  for (const k of Object.keys(A)) assert.equal(A[k].parseHTML(el({})), null, 'sin estilo: sin atributo');
  assert.equal(A.interlinea.parseHTML(el({ lineHeight: 'calc(1 + 1)' })), null);
  /* Del atributo al estilo */
  assert.deepEqual(A.interlinea.renderHTML({ interlinea: 1.5 }), { style: 'line-height:1.5' });
  assert.deepEqual(A.antes.renderHTML({ antes: 12 }), { style: 'margin-top:12pt' });
  assert.deepEqual(A.despues.renderHTML({ despues: 0 }), { style: 'margin-bottom:0pt' }, 'el cero se escribe: quita el espacio de siempre');
  for (const k of Object.keys(A)) { assert.deepEqual(A[k].renderHTML({}), {}); assert.deepEqual(A[k].renderHTML({ [k]: null }), {}); assert.deepEqual(A[k].renderHTML({ [k]: 'x; color: red' }), {}); }
  /* Ida y vuelta: lo que escribe se lee igual (con el px que devuelve el navegador) */
  const vuelta = (k, css, px) => { const [prop, valor] = A[k].renderHTML({ [k]: css }).style.split(':'); return A[k].parseHTML(el({ [{ 'line-height': 'lineHeight', 'margin-top': 'marginTop', 'margin-bottom': 'marginBottom' }[prop]]: px || valor })); };
  assert.equal(vuelta('interlinea', 2.5), 2.5);
  assert.equal(vuelta('antes', 6.5), 6.5);
  assert.equal(vuelta('antes', 12, '16px'), 12);
  assert.equal(vuelta('despues', 0, '0px'), 0);
  /* Y Editor.js los usa tal cual */
  assert.match(leer('src/scripts/portal/panel/dev/taller/Editor.js'), /types: \['paragraph', 'heading'\], attributes: atributosDeEspacio\(\)/);
});

console.log('el editor: elegir varios parrafos y cambiarlos de una vez');
const { Schema } = await import('@tiptap/pm/model');
const { EditorState, TextSelection, AllSelection } = await import('@tiptap/pm/state');
const { history, undo, redo } = await import('@tiptap/pm/history');
const I = await import('../src/scripts/portal/panel/dev/taller/Interlineado.js');
const espacio = { interlinea: { default: null }, antes: { default: null }, despues: { default: null } };
const esquema = new Schema({ nodes: {
  doc: { content: 'block+' }, text: { group: 'inline' },
  paragraph: { group: 'block', content: 'inline*', attrs: { capital: { default: false }, alinear: { default: '' }, ...espacio } },
  heading: { group: 'block', content: 'inline*', attrs: { level: { default: 1 }, alinear: { default: '' }, id: { default: '' }, ...espacio } },
  blockquote: { group: 'block', content: 'block+' },
  columna: { content: 'block+' },
  columnas: { group: 'block', content: 'columna+' },
  bulletList: { group: 'block', content: 'listItem+' },
  listItem: { content: 'paragraph block*' },
  imagen: { group: 'block', atom: true, attrs: { src: { default: '' } } }
} });
const par = (t, a) => esquema.nodes.paragraph.create(a, t ? esquema.text(t) : null);
const tit = (t, a) => esquema.nodes.heading.create({ level: 2, ...a }, esquema.text(t));
const docDe = (...h) => esquema.nodes.doc.create(null, h);
const tres = (n) => [n.attrs.interlinea, n.attrs.antes, n.attrs.despues];
const ver = (d) => d.children.map((n) => (n.type.name === 'blockquote' ? n.children.map(tres) : n.type.name === 'bulletList' ? n.children.map((li) => tres(li.child(0))) : n.type.name === 'imagen' ? 'imagen' : tres(n)));
const estado = (d, sel) => { const e = EditorState.create({ doc: d, plugins: [history()] }); return sel ? e.apply(e.tr.setSelection(sel(e.doc))) : e; };
/* Una posicion dentro de cada bloque de arriba: el comienzo de su texto */
const dentro = (d, k) => { let p = 0; for (let i = 0; i < k; i++) p += d.child(i).nodeSize; return p + 1; };

await ok('un cursor cambia su parrafo; varios parrafos y titulos elegidos cambian todos, en UNA transaccion', () => {
  const d = docDe(par('uno'), tit('dos'), par('tres'), par('cuatro'));
  let st = estado(d, (doc) => TextSelection.create(doc, dentro(doc, 1) + 1));
  let tr = I.trEspacio(st, { interlinea: 2 });
  assert.ok(tr, 'hay cambio');
  st = st.apply(tr);
  assert.deepEqual(ver(st.doc), [[null, null, null], [2, null, null], [null, null, null], [null, null, null]], 'solo el titulo del cursor');
  /* de la mitad del 1.º a la mitad del 3.º: los tres */
  st = estado(d, (doc) => TextSelection.create(doc, dentro(doc, 0) + 1, dentro(doc, 2) + 2));
  tr = I.trEspacio(st, { interlinea: 1.5, antes: 12 });
  st = st.apply(tr);
  assert.deepEqual(ver(st.doc), [[1.5, 12, null], [1.5, 12, null], [1.5, 12, null], [null, null, null]]);
  /* un solo Ctrl+Z los deja a todos como estaban; un Ctrl+Y los vuelve a poner */
  undo(st, (t) => { st = st.apply(t); });
  assert.ok(st.doc.eq(d), 'un solo Ctrl+Z');
  redo(st, (t) => { st = st.apply(t); });
  assert.deepEqual(ver(st.doc)[2], [1.5, 12, null]);
});
await ok('Ctrl+A: todo el libro; parrafos dentro de una cita tambien; una imagen en medio no estorba', () => {
  const d = docDe(par('a'), esquema.nodes.blockquote.create(null, [par('b'), par('c')]), esquema.nodes.imagen.create(), par('d'));
  const st = estado(d, (doc) => new AllSelection(doc));
  const tr = I.trEspacio(st, { despues: 0 });
  assert.deepEqual(ver(st.apply(tr).doc), [[null, null, 0], [[null, null, 0], [null, null, 0]], 'imagen', [null, null, 0]]);
});
await ok('los parrafos de una lista tambien (y Ctrl+A los alcanza)', () => {
  const lista = esquema.nodes.bulletList.create(null, [esquema.nodes.listItem.create(null, par('uno')), esquema.nodes.listItem.create(null, par('dos'))]);
  const d = docDe(par('a'), lista);
  const st = estado(d, (doc) => new AllSelection(doc));
  assert.deepEqual(ver(st.apply(I.trEspacio(st, { interlinea: 2 })).doc), [[2, null, null], [[2, null, null], [2, null, null]]]);
});
await ok('el primero de una columna se distingue (la memoria del libro no lo mezcla con los demas)', () => {
  const col = esquema.nodes.columnas.create(null, [esquema.nodes.columna.create(null, [par('a'), par('b')])]);
  const st = estado(docDe(col), (doc) => new AllSelection(doc));
  const visto = [];
  I.espacioDeSeleccion(st, (n, pos, k, padre, primero) => { if (k === 'antes') visto.push([n.textContent, padre, primero]); return 0; });
  assert.deepEqual(visto, [['a', 'columna', true], ['b', 'columna', false]]);
});
await ok('null quita lo propio (vuelve al del libro); lo que ya esta no hace transaccion; lo malo no entra', () => {
  const d = docDe(par('a', { interlinea: 2, antes: 12, despues: 6 }), par('b', { interlinea: 2 }));
  const st = estado(d, (doc) => new AllSelection(doc));
  const quita = st.apply(I.trEspacio(st, { interlinea: null, antes: null, despues: null }));
  assert.deepEqual(ver(quita.doc), [[null, null, null], [null, null, null]], '«Como el libro»');
  assert.equal(I.trEspacio(estado(docDe(par('a', { interlinea: 2 }))), { interlinea: 2 }), null, 'igual: nada que hacer');
  assert.equal(I.trEspacio(st, {}), null, 'sin parche: nada');
  assert.equal(I.trEspacio(st, { interlinea: 'x', antes: '3' }), null, 'lo que no es numero no cambia nada');
  const tope = st.apply(I.trEspacio(st, { interlinea: 99, antes: -9 }));
  assert.deepEqual(ver(tope.doc)[1], [4, 0, null], 'se quedan en el tope');
  /* Sin bloques de texto elegidos (una imagen): nada */
  const solo = estado(docDe(esquema.nodes.imagen.create(), par('x')), (doc) => TextSelection.create(doc, dentro(doc, 1)));
  assert.deepEqual(ver(solo.apply(I.trEspacio(solo, { interlinea: 2 })).doc), ['imagen', [2, null, null]]);
  const imagen = estado(docDe(esquema.nodes.imagen.create(), par('x')));
  assert.equal(imagen.selection.node && imagen.selection.node.type.name, 'imagen', 'la imagen esta elegida');
  assert.equal(I.trEspacio(imagen, { interlinea: 2 }), null, 'una imagen no tiene renglones');
});
await ok('espacioDeSeleccion: el valor de lo elegido; en blanco (null) si hay mezcla; lo que no se puso lo dice el estilo del libro', () => {
  /* El libro dice: parrafo 1,5 renglones, 0 antes, 7,7 despues; titulos 1,25 */
  const libro = { heading: { interlinea: 1.25, antes: 14, despues: 7 }, paragraph: { interlinea: 1.5, antes: 0, despues: 7.7 } };
  const efectivo = (n, pos, k) => libro[n.type.name][k];
  const d = docDe(par('a'), par('b', { interlinea: 2, antes: 12 }), par('c', { interlinea: 2, antes: 12, despues: 0 }), tit('t'));
  const de = (desde, hasta) => I.espacioDeSeleccion(estado(d, (doc) => TextSelection.create(doc, dentro(doc, desde) + 1, dentro(doc, hasta) + 1)), efectivo);
  assert.deepEqual(de(0, 0), { bloques: 1, interlinea: 1.5, antes: 0, despues: 7.7 }, 'el del libro');
  assert.deepEqual(de(1, 1), { bloques: 1, interlinea: 2, antes: 12, despues: 7.7 }, 'lo propio y lo que falta, del libro');
  assert.deepEqual(de(1, 2), { bloques: 2, interlinea: 2, antes: 12, despues: null }, 'despues se mezcla: en blanco');
  assert.deepEqual(de(0, 1), { bloques: 2, interlinea: null, antes: null, despues: 7.7 }, 'mezcla en dos');
  assert.deepEqual(de(0, 3), { bloques: 4, interlinea: null, antes: null, despues: null });
  /* Sin nada de texto elegido */
  const img = docDe(esquema.nodes.imagen.create(), par('x'));
  assert.deepEqual(I.espacioDeSeleccion(estado(img), efectivo), { bloques: 0, interlinea: null, antes: null, despues: null });
  /* Sin la funcion del libro: lo que no se puso es «sin valor» (null), no un numero inventado */
  const sinLibro = I.espacioDeSeleccion(estado(docDe(par('a'))));
  assert.deepEqual(sinLibro, { bloques: 1, interlinea: null, antes: null, despues: null });
});
await ok('el texto de «Agregar / Quitar espacio»: Quitar solo si TODO lo elegido ya tiene espacio', () => {
  assert.equal(I.hayEspacio(12), true);
  assert.equal(I.hayEspacio(0), false);
  assert.equal(I.hayEspacio(null), false, 'mezcla: se ofrece Agregar');
  assert.equal(I.hayEspacio(.1), true);
});
/* ProseMirror recorre los hijos de la raiz paso a paso: cuesta mas que lineal (1000 parrafos: 0,1 s; 3000: 0,9 s; 10 000: 9 s). Un capitulo del Taller
   tiene cientos, no miles; se prueba con 2000 */
await ok('muchos bloques: Ctrl+A en un capitulo de 2000 parrafos da el valor y no se dispara frente a 500 (cota relativa, no de reloj)', () => {
  const de = (n) => {
    const st = estado(docDe(...Array.from({ length: n }, (_, i) => par(`p${i}`))), (doc) => new AllSelection(doc));
    const t0 = performance.now();
    const lee = I.espacioDeSeleccion(st.apply(I.trEspacio(st, { interlinea: 2 })), () => 0);
    assert.equal(lee.bloques, n);
    assert.equal(lee.interlinea, 2);
    return performance.now() - t0;
  };
  de(200);                                       // calentar
  const t500 = de(500), t2000 = de(2000);
  console.log(`      (500 parrafos: ${Math.round(t500)} ms; 2000: ${Math.round(t2000)} ms)`);
  /* ProseMirror es mas que lineal (cuatro veces los parrafos, unas 16 veces el tiempo): se deja mucho aire para no depender de la maquina */
  assert.ok(t2000 <= Math.max(150, t500 * 80), `${Math.round(t2000)} ms contra ${Math.round(t500)} ms`);
});

console.log('la pantalla: el menu del Inicio, el panel de Diseño y los textos');
await ok('Interlineado.js: la clase, los seis de Word, el aviso de «el mayor» y sin escapes \\u de cuatro cifras (el cableado con Cinta y Taller esta en test-interlineado-hoja)', () => {
  const m = leer('src/scripts/portal/panel/dev/taller/Interlineado.js');
  assert.match(m, /export class Interlineado/);
  assert.match(m, /INTERLINEAS/, 'los seis de Word');
  assert.match(m, /tx\.espacioJuntan/, 'el aviso va en el menu');
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(m), 'sin escapes \\u de cuatro cifras');
});
await ok('los textos del menu, del panel y de los errores estan en español', () => {
  for (const k of ['interlineadoMenu', 'interlineadoOtro', 'interlineadoLineas', 'espacioAntesPt', 'espacioDespuesPt', 'espacioAgregarAntes', 'espacioQuitarAntes', 'espacioAgregarDespues', 'espacioQuitarDespues', 'interlineadoVolver', 'interlineadoAplicar', 'interlineadoAyuda',
    'espacioJuntan', 'renglonesTitulo', 'renglonesCuerpo', 'renglonesParrafos', 'renglonesAyuda', 'renglonesVolver', 'renglonesAntes', 'renglonesDespues', 'interlineadoCuadro']) assert.equal(typeof tx[k], 'string', k);
  for (const k of ['t1', 't2', 't3', 'cita', 'pasaje', 'listas', 'cuadros', 'indice']) assert.equal(typeof tx.renglonesTipos[k], 'string', k);
  assert.match(leer('src/data/portal/textos.js'), /interlineadoMalo: '/);
  assert.match(leer('src/data/portal/textos.js'), /espacioMalo: '/);
});
await ok('taller-renglones.css existe y no usa colores fijos ni !important', () => {
  const css = leer('src/styles/taller-renglones.css');
  assert.ok(!/!important/.test(css));
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(css), 'solo los colores del portal (variables)');
  assert.match(leer('src/components/portal/Panel.astro'), /taller-renglones\.css/);
});

console.log(`\n${bien} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
