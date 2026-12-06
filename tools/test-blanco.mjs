/* LA PAGINA EN BLANCO del Taller (etapa 4 del plan 2026-12-05), sin navegador:
     node tools/test-blanco.mjs
   Una pagina en blanco es una pagina libre sin fondo y sin objetos, que nace sin encabezado y sin numero (los dos se pueden
   encender, tambien a varias a la vez). Cuenta en la numeracion como cualquier hoja. En la mesa lleva un «En blanco» tenue que
   no es contenido: nunca llega al PDF, a las miniaturas ni a «Ver como libro». */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { datos as datosLibre, enBlanco, paginaEnBlanco } from '../src/scripts/contenido/taller/tipos/paginaLibre.js';
import { limpiarContenido } from '../src/scripts/contenido/taller/TextoLibro.js';
import { aHoja, capitulosParaIndice, cssLibro } from '../src/scripts/contenido/taller/hoja.js';
import { Obra } from '../src/scripts/contenido/taller/Obra.js';
import { cuentaDeHojas } from '../src/scripts/contenido/taller/Numeracion.js';
import * as ML from '../src/scripts/contenido/taller/MarcasLibre.js';
import * as I from '../src/scripts/contenido/taller/IndiceLibro.js';
import { rutasDe } from '../src/scripts/contenido/taller/RutasLibro.js';
import { textosPocoVisibles } from '../src/scripts/contenido/taller/colores.js';
import { PORTAL_TEXTOS } from '../src/data/portal/textos.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}

const parrafo = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const hoja = (extra = {}) => ({ type: 'paginaLibre', attrs: { objetos: [], ...extra } });
const blanca = () => ({ type: 'paginaLibre', attrs: paginaEnBlanco('Página libre') });
const capi = (id, titulo, extra, ...bloques) => ({ id, titulo, contenido: { ...extra, doc: { type: 'doc', content: bloques } } });
const todos = (n, f, l = []) => { if (n && typeof n === 'object') { if (f(n)) l.push(n); (n.hijos || []).forEach((h) => todos(h, f, l)); } return l; };
const textos = (n) => todos(n, (x) => typeof x.texto === 'string').map((x) => x.texto);
const conClase = (n, c) => todos(n, (x) => (x.clase || '').split(' ').includes(c));
const tx = PORTAL_TEXTOS.es.panel.taller;

console.log('la pagina en blanco: el modelo');
await ok('nace sin encabezado y sin numero, sin fondo y sin objetos, y es «en blanco»', () => {
  const a = datosLibre(null, paginaEnBlanco('Página libre'));
  assert.deepEqual([a.sinCabeza, a.sinNumero, a.fondo, a.objetos.length, a.titulo, a.ancla], [true, true, '', 0, '', '']);
  assert.equal(enBlanco(a), true);
  /* Sin nombre en el contenido: una pagina en blanco no sale en el indice si nadie se lo pone */
  assert.equal(paginaEnBlanco('x').titulo, undefined);
  assert.equal(paginaEnBlanco(null).nombre, '');
  assert.equal(paginaEnBlanco(`${'a'.repeat(300)}`).nombre.length, 120);
});
await ok('«en blanco» se deduce de lo que la pagina tiene: en cuanto lleva algo, deja de serlo', () => {
  assert.equal(enBlanco(datosLibre(null, { objetos: [] })), true, 'una pagina libre vacia tambien');
  assert.equal(enBlanco(datosLibre(null, { objetos: [], papel: '#fdf6e3' })), true, 'el color de papel no la llena');
  assert.equal(enBlanco(datosLibre(null, { objetos: [], fondo: 'taller/o/p/1.webp' })), false, 'una pagina de PDF');
  assert.equal(enBlanco(datosLibre(null, { objetos: [{ id: 'o-aaaaaaaa', tipo: 'texto', texto: 'Hola', x: 10, y: 10, w: 50, h: 10 }] })), false);
  assert.equal(enBlanco(datosLibre(null, { objetos: [{ id: 'o-bbbbbbbb', tipo: 'zona', nombre: 'Z', x: 10, y: 10, w: 50, h: 10, bloques: [] }] })), false, 'una zona se ve en la mesa');
  for (const raro of [null, undefined, 0, 'x', [], {}, { objetos: 'x' }, { objetos: null }, { fondo: 3 }]) assert.doesNotThrow(() => enBlanco(raro));
  assert.equal(enBlanco(null), false);
  assert.equal(enBlanco({ objetos: 'x' }), false, 'un dato roto no se declara blanco');
});
await ok('el libro guardado la conserva tal cual (las dos marcas apagadas) y una cadena rara no entra', () => {
  const l = limpiarContenido({ doc: { type: 'doc', content: [blanca()] } }).contenido.doc.content[0].attrs;
  assert.deepEqual([l.sinCabeza, l.sinNumero, l.objetos.length], [true, true, 0]);
  const r = limpiarContenido({ doc: { type: 'doc', content: [{ type: 'paginaLibre', attrs: { ...paginaEnBlanco('x'), sinCabeza: 'si', enBlanco: true, onclick: 'x' } }] } }).contenido.doc.content[0].attrs;
  assert.equal(r.sinCabeza, false);
  assert.equal(r.enBlanco, undefined, 'no es un dato guardado: se deduce');
  assert.equal(r.onclick, undefined);
});

console.log('la pagina en blanco: la numeracion');
await ok('cuenta como cualquier hoja: con una en blanco de verdad en el libro, las de despues corren un numero, en las tres maneras de contar', () => {
  /* Un libro de dos capitulos: la portada (2 hojas) y ocho paginas; se mete una en blanco antes de la 4.ª del segundo */
  const portada = capi('p', '', {}, hoja({ fondo: 'taller/o/p/1.webp' }), hoja({ fondo: 'taller/o/p/2.webp' }));
  const hojas8 = (...extra) => { const l = Array.from({ length: 8 }, (_, k) => hoja({ titulo: `P${k + 1}` })); l.splice(3, 0, ...extra); return l; };
  const sin = capitulosParaIndice([portada, capi('c', 'Dos', { titulo: 'Dos' }, ...hojas8())]);
  const con = capitulosParaIndice([portada, capi('c', 'Dos', { titulo: 'Dos' }, ...hojas8(blanca()))]);
  const medida = (caps) => ({ total: caps.reduce((n, c) => n + I.hojasSinMedir(c.doc), 0), enPortada: I.hojasSinMedir(caps[0].doc) });
  const ms = medida(sin), mc = medida(con);
  assert.deepEqual([ms.total, mc.total, mc.enPortada], [10, 11, 2], 'la en blanco es una hoja mas del libro');
  for (const num of [{ modo: 'libro' }, { modo: 'continua' }, { modo: 'hoja', hoja: 3 }]) {
    const antes = cuentaDeHojas(num, ms), despues = cuentaDeHojas(num, mc);
    /* La portada son las hojas 1 y 2; el capitulo 2 empieza en la 3: su 4.ª pagina es la hoja 6, y ahi cae la en blanco */
    assert.ok(antes.folioDe(6) > 0, `${num.modo}: la hoja 6 lleva numero`);
    assert.equal(despues.folioDe(6), antes.folioDe(6), `${num.modo}: la en blanco toma el lugar de la 6 y lleva su numero`);
    assert.equal(despues.folioDe(7), antes.folioDe(6) + 1, `${num.modo}: la que era 6 es ahora la siguiente`);
    assert.equal(despues.folioDe(11), antes.folioDe(10) + 1, `${num.modo}: la ultima tambien`);
  }
});
await ok('en blanco no pinta nada, pero el numero del libro sigue contando: la de despues dice el que le toca', () => {
  const caps = [capi('a', 'Uno', {}, hoja(), blanca(), hoja())];
  const pagina = { cabeza: { ver: true } };
  const h = aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), caps, { libres: [[1, 2, 3]] });
  const libres = conClase(h.nodos[0], 'pag-libre');
  assert.equal(libres.length, 3);
  const marcasDe = libres.map((l) => conClase(l, 'marcas-libre'));
  assert.deepEqual(marcasDe.map((m) => m.length), [1, 0, 1], 'la en blanco no lleva ni encabezado ni numero');
  assert.ok(textos(marcasDe[0][0]).includes('1'));
  assert.ok(textos(marcasDe[2][0]).includes('3'), 'la tercera hoja es la 3: la en blanco conto');
});
await ok('si se le enciende el numero (o el encabezado), lo lleva como cualquier pagina libre', () => {
  const encendida = { type: 'paginaLibre', attrs: { ...paginaEnBlanco('x'), sinNumero: false } };
  const h = aHoja(new Obra({ titulo: 'L', pagina: { cabeza: { ver: true } } }).aDatos(), [capi('a', 'Uno', {}, hoja(), encendida)], { libres: [[1, 2]] });
  const m = conClase(h.nodos[0], 'pag-libre').map((l) => conClase(l, 'marcas-libre'));
  assert.deepEqual(m.map((x) => x.length), [1, 1]);
  assert.ok(textos(m[1][0]).includes('2'));
});

console.log('la pagina en blanco: lo que se imprime');
await ok('el PDF la saca como una hoja del papel y nada mas: ni etiqueta, ni texto, ni marca de la mesa', () => {
  const caps = [capi('a', 'Uno', {}, hoja(), blanca(), { type: 'paginaLibre', attrs: { ...paginaEnBlanco('x'), papel: '#fdf6e3' } })];
  const h = aHoja(new Obra({ titulo: 'L', pagina: { cabeza: { ver: true } } }).aDatos(), caps, { libres: [[1, 2, 3]] });
  const libres = conClase(h.nodos[0], 'pag-libre');
  assert.equal(libres.length, 3);
  for (const k of [1, 2]) {
    assert.deepEqual(libres[k].hijos.map((x) => x.clase), ['pag-libre__caja'], 'solo su caja');
    assert.deepEqual(libres[k].hijos[0].hijos, [], 'la caja esta vacia');
    assert.deepEqual(textos(libres[k]), [], 'sin una sola letra');
  }
  assert.match(libres[2].clase, /papel-fdf6e3/, 'lleva el color de papel que se le puso');
  const todo = JSON.stringify(h.nodos) + h.css + JSON.stringify(cssLibro({}));
  assert.ok(!/en-blanco|En blanco|data-en/i.test(todo), 'la etiqueta de la mesa no se imprime');
  assert.ok(!todo.includes(tx.enBlanco), 'tampoco con las letras de la mesa');
});

console.log('la pagina en blanco: el contenido, las notas y los demas recorridos');
await ok('el contenido no la lista sola; con nombre, si; las notas y las rutas no la notan', () => {
  const caps = capitulosParaIndice([capi('a', 'Uno', {}, parrafo('t'), blanca(), { type: 'paginaLibre', attrs: { ...paginaEnBlanco('x'), titulo: 'Para respirar', ancla: 'p-00ff00aa' } })]);
  const ent = I.entradasDe(caps, { subtemas: true });
  assert.deepEqual(ent.map((e) => e.titulo), ['Uno', 'Para respirar']);
  assert.equal(I.hojasSinMedir(caps[0].doc), 3, 'cuenta como una hoja mas');
  assert.equal(rutasDe(caps[0].doc).size, 0);
  assert.equal(textosPocoVisibles({ doc: caps[0].doc }, '#ffffff'), 0);
  const sola = capitulosParaIndice([capi('a', 'Uno', {}, blanca()), capi('b', 'Dos', {}, parrafo('t'))]);
  assert.doesNotThrow(() => I.entradasDe(sola, { subtemas: true }));
  assert.equal(ML.avisoDeLibres({}, capitulosParaIndice([capi('a', 'Uno', {}, blanca())]), [[1]]).lleva, 0, 'no avisa de «llevaran numero»: no lleva');
});
await ok('una en blanco al inicio de un capitulo con nombre o con titulo no lo vuelve la portada del libro', () => {
  const titulo = { type: 'heading', attrs: { level: 1, id: 't-0a1b2c3d' }, content: [{ type: 'text', text: 'Uno' }] };
  const resto = capi('b', 'Dos', { titulo: 'Dos' }, parrafo('t'));
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', 'Uno', { titulo: 'Uno' }, blanca(), parrafo('texto')), resto]), 'auto'), false, 'con nombre propio');
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca(), titulo, parrafo('texto')), resto]), 'auto'), false, 'con un titulo en su texto');
  /* Lo de siempre no cambia: una pagina libre sola al inicio, sin nombre, sigue siendo una portada que el autor puede desmarcar */
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca()), resto]), 'auto'), true);
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca()), resto]), 'no'), false);
});
await ok('una en blanco al inicio de un capitulo SIN nombre pero con texto no lo vuelve la portada; sola, sigue siendo una portada', () => {
  const resto = capi('b', 'Dos', { titulo: 'Dos' }, parrafo('t'));
  const largo = Array.from({ length: 40 }, (_, k) => parrafo(`Parrafo ${k + 1} de un capitulo sin nombre ni titulo.`));
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca(), ...largo), resto]), 'auto'), false, '40 parrafos y una en blanco delante');
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca(), parrafo('texto')), resto]), 'auto'), false, 'un parrafo');
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, { type: 'paragraph' }, blanca(), parrafo('texto')), resto]), 'auto'), false, 'con un renglon vacio antes');
  assert.equal(I.debeFijarPortada(capitulosParaIndice([capi('a', '', {}, blanca(), parrafo('texto')), resto]), 'auto'), false);
  /* Lo que no cambia */
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca()), resto]), 'auto'), true, 'una pagina vacia sola');
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca(), blanca()), resto]), 'auto'), true, 'dos en blanco solas');
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, blanca(), hoja({ fondo: 'taller/o/p/1.webp' })), resto]), 'auto'), true, 'una en blanco y luego la portada de verdad');
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, hoja({ fondo: 'taller/o/p/1.webp' }), parrafo('texto')), resto]), 'auto'), true, 'sin en blanco: como siempre');
  const conCuadro = hoja({ objetos: [{ id: 'o-aaaaaaaa', tipo: 'texto', texto: 'Mi libro', x: 10, y: 10, w: 50, h: 10 }] });
  assert.equal(I.hayPortada(capitulosParaIndice([capi('a', '', {}, conCuadro, parrafo('texto')), resto]), 'auto'), true, 'una pagina libre con su titulo: una portada, como siempre');
});

console.log('la pagina en blanco: meterla, deshacer y las dos marcas a varias');
await ok('una sola transaccion: un Ctrl+Z la quita y un Ctrl+Y la devuelve; antes y despues de la elegida; a varias', async () => {
  const { Schema } = await import('@tiptap/pm/model');
  const { EditorState } = await import('@tiptap/pm/state');
  const { history, undo, redo } = await import('@tiptap/pm/history');
  const V = await import('../src/scripts/portal/panel/dev/taller/Varias.js');
  const s = new Schema({ nodes: { doc: { content: 'block+' }, text: { group: 'inline' }, paragraph: { group: 'block', content: 'inline*' },
    paginaLibre: { group: 'block', atom: true, attrs: { nombre: { default: '' }, fondo: { default: '' }, objetos: { default: [] }, titulo: { default: '' }, ancla: { default: '' }, sinCabeza: { default: false }, sinNumero: { default: false } } } } });
  const L = (n, a = {}) => s.nodes.paginaLibre.create({ nombre: n, ...a });
  const d = s.nodes.doc.create(null, [L('1', { fondo: 'taller/a/pdf/1.webp' }), L('2'), s.nodes.paragraph.create(null, s.text('t')), L('3')]);
  let st = EditorState.create({ doc: d, plugins: [history()] });
  const aplicar = (tr) => { st = st.apply(tr); };
  const deshacer = () => undo(st, aplicar), rehacer = () => redo(st, aplicar);
  const orden = () => st.doc.children.map((n) => (n.type.name === 'paginaLibre' ? n.attrs.nombre : 'texto'));

  /* Los bordes de lo elegido: antes de la primera, despues de la ultima, en el orden del libro aunque se elijan al reves */
  const b = V.bordesDeBloque(st, [d.child(3), d.child(1)]);
  assert.deepEqual(b, { antes: d.child(0).nodeSize, despues: d.content.size });
  assert.equal(V.bordesDeBloque(st, []), null);
  assert.equal(V.bordesDeBloque(st, [L('ajena')]), null, 'una pagina que ya no esta');

  /* Antes de la elegida (la 2) */
  aplicar(V.trBlanca(st, b.antes, 'Página libre'));
  assert.deepEqual(orden(), ['1', 'Página libre', '2', 'texto', '3']);
  const n = st.doc.child(1);
  assert.deepEqual([n.attrs.sinCabeza, n.attrs.sinNumero, enBlanco(n.attrs)], [true, true, true]);
  deshacer();
  assert.ok(st.doc.eq(d), 'un solo Ctrl+Z la quita');
  rehacer();
  assert.deepEqual(orden(), ['1', 'Página libre', '2', 'texto', '3']);
  deshacer();

  /* Despues de la ultima, al final del capitulo */
  aplicar(V.trBlanca(st, b.despues, 'Página libre'));
  assert.deepEqual(orden(), ['1', '2', 'texto', '3', 'Página libre']);
  deshacer();
  assert.ok(st.doc.eq(d));

  /* Posiciones que no existen: nada */
  assert.equal(V.trBlanca(st, -1, 'x'), null);
  assert.equal(V.trBlanca(st, d.content.size + 1, 'x'), null);
  assert.equal(V.trBlanca(st, 1.5, 'x'), null);

  /* Dos en blanco: las dos marcas a ambas, de una vez, y un solo Ctrl+Z */
  aplicar(V.trBlanca(st, 0, 'A'));
  aplicar(V.trBlanca(st, 0, 'B'));
  const dos = [st.doc.child(0), st.doc.child(1)];
  assert.deepEqual(V.marcasDe(dos), { sinCabeza: true, sinNumero: true });
  const antes = st.doc;
  const r = V.trMarcas(st, dos, { sinNumero: false });
  aplicar(r.tr);
  assert.deepEqual(V.marcasDe(r.nodos), { sinCabeza: true, sinNumero: false });
  assert.ok(r.nodos.every((x) => enBlanco(x.attrs)), 'siguen en blanco: solo cambia el numero');
  deshacer();
  assert.ok(st.doc.eq(antes), 'un Ctrl+Z para las dos');
});

console.log('la pagina en blanco: la pantalla');
await ok('esta en Insertar → Pagina, en el menu de clic derecho (una, de texto, varias) y en las miniaturas', () => {
  const astro = leer('src/components/portal/dev/Taller.astro');
  assert.match(astro, /data-insertar="blanca"[^>]*>\{tx\.paginaBlanca\}</);
  assert.ok(astro.indexOf('data-insertar="blanca"') > astro.indexOf('data-insertar="libre"'), 'junto a «Página libre»');
  const mesa = leer('src/scripts/portal/panel/dev/taller/Mesa.js');
  assert.match(mesa, /que === 'blanca'/);
  assert.match(mesa, /tx\.blancaAntes/);
  assert.match(mesa, /tx\.blancaDespues/);
  assert.match(mesa, /trBlanca\(/);
  assert.match(mesa, /accionesBlanca\(i, apagado, bloque = false\) \{\s+const tx = this\.tx, p = this\.paginas\[i\];/, 'guarda la hoja al abrir el menu');
  assert.match(mesa, /const lugar = \(\) => this\.paginas\.findIndex/, 'y la busca al hacer clic');
  assert.match(mesa, /bordesDeBloque\(/);
  assert.ok(!/ponerBlanca[^]{0,400}ponerLibre\(/.test(mesa), 'una sola transaccion, sin pasar por ponerLibre');
  assert.match(leer('src/scripts/portal/panel/dev/taller/Miniaturas.js'), /enBlanco\(a\)/);
  assert.match(leer('src/scripts/portal/panel/dev/taller/Propiedades.js'), /enBlanco\(a\) \? tx\.paginaBlanca/, 'el panel dice «Página en blanco»');
});
await ok('«En blanco» es de la mesa: tenue pero legible, sin recibir el puntero, y ni las miniaturas ni «Ver como libro» la llevan', () => {
  const css = leer('src/styles/taller-blanco.css');
  assert.match(css, /\.hoja--en-blanco:not\(\.clon__dentro\)::before/);
  assert.match(css, /content: attr\(data-en-blanco\) \/ ""/, 'el lector de pantalla la dice en la hoja, no dos veces');
  assert.match(css, /pointer-events: none/);
  assert.match(css, /\[data-tal-hoja-uno\] > \.tal-ayuda \{[^}]*white-space: normal/, 'la ayuda de «Hoja nº» baja de renglon');
  assert.match(css, /\.clon__dentro \.hoja--en-blanco::before \{ content: none; \}/, 'tampoco dentro de una copia anidada');
  assert.match(css, /user-select: none/);
  assert.ok(!/@media print/.test(css), 'la mesa no se imprime: no hace falta, y el PDF no usa estas clases');
  assert.match(leer('src/components/portal/Panel.astro'), /taller-blanco\.css/);
  const vivo = leer('src/scripts/portal/panel/dev/taller/CapituloVivo.js');
  assert.match(vivo, /hoja--en-blanco/);
  assert.match(vivo, /enBlanco\(/);
  assert.match(vivo, /dataset\.enBlanco/);
});
await ok('los textos existen y no se contradicen (nada de «hoja libre» donde dice «en blanco»)', () => {
  for (const k of ['paginaBlanca', 'paginaBlancaAyuda', 'blancaAntes', 'blancaDespues', 'enBlanco', 'blancaPuesta', 'paginaUnoAyuda']) assert.ok(typeof tx[k] === 'string' && tx[k].length > 2, k);
  assert.equal(tx.enBlanco, 'En blanco');
  assert.match(tx.blancaPuesta, /\{n\}/);
  assert.match(tx.paginaBlancaAyuda, /número/);
  assert.match(tx.paginaBlancaAyuda, /cuenta/);
  assert.match(tx.blancaAntes, /antes$/);
  assert.match(tx.paginaUnoAyuda, /antes/);
  assert.match(leer('src/components/portal/dev/Taller.astro'), /name="numeracionHoja"[^>]*\/><span class="tal-ayuda">\{tx\.paginaUnoAyuda\}</, 'la ayuda va junto a «Hoja nº»');
  assert.match(tx.blancaDespues, /después$/);
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
