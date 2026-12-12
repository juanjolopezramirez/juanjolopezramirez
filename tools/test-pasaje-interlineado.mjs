/* EL INTERLINEADO DE UN PASAJE BIBLICO (Taller), sin navegador:
     node tools/test-pasaje-interlineado.mjs
   El pasaje lleva su propio `interlinea`, `antes` y `despues` (como un parrafo): se valida con las mismas reglas de Renglones.js, se dibuja en
   su estilo (la mesa, «Ver como libro» y el PDF comparten el arbol de tipos/pasaje.js) y gana al del libro. Un libro de antes se ve igual.
   «Interlineado ▾» de la cinta acepta un pasaje elegido (o dentro de varios bloques) y el panel de la derecha trae su campo. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as P from '../src/scripts/contenido/taller/tipos/pasaje.js';
import * as R from '../src/scripts/contenido/taller/Renglones.js';
import { armar, estiloSeguro } from '../src/scripts/contenido/taller/armar.js';
import { aHoja, cssLibro, ESTILOS_HOJA } from '../src/scripts/contenido/taller/hoja.js';
import { limpiarContenido, aNodos } from '../src/scripts/contenido/taller/TextoLibro.js';
import { Obra } from '../src/scripts/contenido/taller/Obra.js';
import { PORTAL_TEXTOS } from '../src/data/portal/textos.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const sha = (t) => createHash('sha1').update(t).digest('hex');
const tx = PORTAL_TEXTOS.es.panel.taller;
/* El nodo del editor se carga ANTES del documento de mentira de mas abajo: ProseMirror mira `document` al cargarse */
const { Pasaje } = await import('../src/scripts/portal/panel/dev/taller/nodos/pasaje.js');
const hijoDe = (n, tag) => n.hijos.find((h) => h.tag === tag);
const todos = (n, f, l = []) => { if (n && typeof n === 'object') { if (f(n)) l.push(n); (n.hijos || []).forEach((h) => todos(h, f, l)); } return l; };

console.log('los datos del pasaje: interlinea, antes y despues, validados como los de un parrafo');
await ok('un pasaje de siempre se guarda IGUAL (ni una clave de mas, tambien con null del editor)', () => {
  assert.deepEqual(P.datos(null, { texto: 'Uno', referencia: 'Juan 3:16' }), { texto: 'Uno', referencia: 'Juan 3:16' });
  assert.deepEqual(P.datos(null, { texto: 'Uno', referencia: 'R', interlinea: null, antes: null, despues: null }), { texto: 'Uno', referencia: 'R' });
  assert.deepEqual(P.datos(null, {}), { texto: '', referencia: '' });
});
await ok('lo valido se guarda, con el mismo tope que «Interlineado ▾» (0,8 a 4 renglones, 0 a 72 pt)', () => {
  assert.deepEqual(P.datos(null, { texto: 'a', referencia: 'b', interlinea: 2, antes: 12, despues: 0 }), { texto: 'a', referencia: 'b', interlinea: 2, antes: 12, despues: 0 });
  for (const v of R.INTERLINEAS) assert.equal(P.datos(null, { interlinea: v }).interlinea, v, `uno de los seis de Word: ${v}`);
  const tope = P.datos(null, { interlinea: 99, antes: -3, despues: 500 });
  assert.deepEqual([tope.interlinea, tope.antes, tope.despues], [4, 0, 72], 'se quedan en el tope');
  assert.equal(P.datos(null, { interlinea: .1 }).interlinea, .8);
  assert.equal(P.datos(null, { interlinea: 1.23456 }).interlinea, 1.23);
});
await ok('lo malo no entra: textos, numeros imposibles, inyeccion de CSS', () => {
  const malos = ['2', '1.5; color: red', 'url(x)', 'calc(1 + 1)', '</style><script>', 'var(--x)', '', {}, [], [2], NaN, Infinity, -Infinity, 1e999, '1e999', true, false, null, undefined, () => 2, Symbol('x'), 10n];
  for (const m of malos) {
    for (const k of ['interlinea', 'antes', 'despues']) {
      let d;
      try { d = P.datos(null, { texto: 'x', [k]: m }); } catch (e) { assert.fail(`${k}=${String(typeof m)}: lanzo ${e.message}`); }
      assert.equal(k in d, false, `${k} = ${typeof m === 'symbol' || typeof m === 'bigint' ? typeof m : JSON.stringify(m)} no entra`);
    }
  }
  /* Numeros enormes: se quedan en el tope, nunca en un exponente */
  const g = P.datos(null, { interlinea: 1.7976931348623157e308, antes: 9e15, despues: Number.MAX_VALUE });
  assert.deepEqual([g.interlinea, g.antes, g.despues], [4, 72, 72]);
  /* Una clave heredada no cuenta */
  const hered = Object.create({ interlinea: 3 });
  assert.equal('interlinea' in P.datos(null, hered), false);
  assert.equal('interlinea' in P.datos(null, JSON.parse('{"__proto__":{"interlinea":3},"texto":"x"}')), false);
  assert.deepEqual(Object.keys(P.datos(null, { texto: 'x', onclick: 'x', style: 'color:red', interlinea: 2 })).sort(), ['interlinea', 'referencia', 'texto']);
});

console.log('el arbol del pasaje: el mismo en la mesa, la web y el PDF');
/* LO QUE DABA origin/main ba79f9b: SHA1 de datos, de la pieza de la mesa y de la pieza del libro (con `o`) para cinco pasajes. Un pasaje de antes tiene que dar EXACTAMENTE esto. */
const SNAPSHOT = [["3d820c8f3770a0bea8d934f6f40dac42071b6d12", "bf9edee52d2edf4512cda7f45987498618d61af3", "bf9edee52d2edf4512cda7f45987498618d61af3"], ["9bc316f38e856d6ff7d7d2c9b38ac172711b2c1f", "75a33186e4d2379029432508bf4f05ac5af7b354", "d861a4e2d4231d1e7512b481c253c5b9250184e7"], ["3893e376e880fc38a5d61aab733288ed03809e68", "0fbadffd0b5fbe453ef3b5877f4b80494821571f", "0fbadffd0b5fbe453ef3b5877f4b80494821571f"], ["499c9a27259a254caa5b81b7ab4bc7f7be82a7c5", "6a7a6464942db9cdaea5fb71d31a76cb1e917b13", "6a7a6464942db9cdaea5fb71d31a76cb1e917b13"], ["82ec012f6ca29424008bad7313d81770629ee62e", "9e5e616f028b0327bd54c1c90c633d899754e580", "93580bf56cfa6c45a6efcd88b1a4537b5ebee910"]];
await ok('un pasaje de antes (sin interlinea) da lo MISMO que origin/main: datos y arbol, por SHA1', () => {
  const entradas = [{}, { texto: 'Uno\nDos', referencia: 'Juan 3:16' }, { texto: 'שְׁמַע', referencia: '' }, { texto: 'Solo texto' }, { texto: 'x', referencia: 'Génesis 1:1', otro: 1 }];
  const o = { idioma: 'es', notas: {} };
  /* Desde 2026-12-11 lo que dice Jesus va en su trozo rojo (biblia/rojo.js; Juan 3:16 entero). Sin ese trozo, todo lo demas
     tiene que seguir dando EXACTAMENTE lo de antes. */
  const sinRojo = (n) => {
    if (!n || typeof n !== 'object' || !Array.isArray(n.hijos)) return n;
    const hijos = [];
    for (const h of n.hijos.map((x) => (x && x.clase === 'pasaje__jesus' ? { texto: x.hijos.map((y) => y.texto).join('') } : sinRojo(x)))) {
      const u = hijos[hijos.length - 1];
      if (u && 'texto' in u && 'texto' in h && Object.keys(u).length === 1 && Object.keys(h).length === 1) u.texto += h.texto; else hijos.push(h);
    }
    return { ...n, hijos };
  };
  assert.deepEqual(entradas.map((e) => [sha(JSON.stringify(P.datos(null, e))), sha(JSON.stringify(sinRojo(P.piezaDePasaje(e)))), sha(JSON.stringify(sinRojo(P.piezaDePasaje(e, o))))]), SNAPSHOT);
  const cita = P.piezaDePasaje(entradas[1]).hijos[0];
  assert.deepEqual(cita.hijos.map((h) => h.clase), ['pasaje__jesus'], 'Juan 3:16 lo dice Jesus entero: en rojo');
  /* Y ninguna otra muestra trae rojo: quitarlo no puede esconder un rojo de mas */
  const conRojo = (n) => !!n && typeof n === 'object' && (n.clase === 'pasaje__jesus' || (Array.isArray(n.hijos) && n.hijos.some(conRojo)));
  entradas.forEach((e, i) => { if (i !== 1) assert.ok(!conRojo(P.piezaDePasaje(e)) && !conRojo(P.piezaDePasaje(e, o)), `muestra ${i} sin rojo`); });
});
await ok('sin interlinea ninguna pieza lleva estilo propio (gana el del libro)', () => {
  for (const e of [{ texto: 'Uno', referencia: 'R' }, { texto: 'שְׁמַע', referencia: 'R' }]) {
    const f = P.piezaDePasaje(e);
    for (const n of todos(f, (x) => x.tag)) assert.deepEqual(n.estilo, {}, n.tag);
  }
});
await ok('con interlinea: va en el estilo del texto y de la referencia; con antes y despues, en el del pasaje', () => {
  const f = P.piezaDePasaje({ texto: 'Uno\nDos', referencia: 'Juan 3:16', interlinea: 2, antes: 12, despues: 0 });
  assert.equal(f.tag, 'figure');
  assert.deepEqual(f.estilo, { 'margin-top': '12pt', 'margin-bottom': '0pt' });
  assert.deepEqual(hijoDe(f, 'blockquote').estilo, { 'line-height': '2' });
  assert.deepEqual(hijoDe(f, 'figcaption').estilo, { 'line-height': '2' });
  /* Solo el interlineado: el pasaje conserva sus margenes de siempre */
  const solo = P.piezaDePasaje({ texto: 'Uno', referencia: 'R', interlinea: 1.15 });
  assert.deepEqual(solo.estilo, {});
  assert.deepEqual(hijoDe(solo, 'blockquote').estilo, { 'line-height': '1.15' });
  /* Solo el espacio de arriba */
  assert.deepEqual(P.piezaDePasaje({ texto: 'Uno', antes: 6.5 }).estilo, { 'margin-top': '6.5pt' });
  /* Sin referencia no hay figcaption y el texto igual lo lleva */
  const sin = P.piezaDePasaje({ texto: 'Uno', interlinea: 3 });
  assert.equal(hijoDe(sin, 'figcaption'), undefined);
  assert.deepEqual(hijoDe(sin, 'blockquote').estilo, { 'line-height': '3' });
  /* El pdf y la web son el mismo arbol */
  const n = { attrs: { texto: 'Uno', referencia: 'R', interlinea: 2.5, antes: 3 } };
  assert.deepEqual(P.pdf(n, [], {}), P.web(n, [], {}));
  assert.deepEqual(P.pdf(n, [], {}), P.piezaDePasaje(n.attrs));
});
await ok('el hebreo lleva su cuarto de renglon de mas, como el del libro entero (1,3 -> 1,55); el tope sigue siendo 4', () => {
  const lh = (e) => hijoDe(P.piezaDePasaje({ referencia: 'R', ...e }), 'blockquote').estilo['line-height'];
  assert.equal(lh({ texto: 'שְׁמַע', interlinea: 1.3 }), '1.55', 'el de siempre del hebreo');
  assert.equal(lh({ texto: 'שְׁמַע', interlinea: 2 }), '2.25');
  assert.equal(lh({ texto: 'שְׁמַע', interlinea: 1.15 }), '1.4');
  assert.equal(lh({ texto: 'שְׁמַע', interlinea: 4 }), '4', 'no pasa del tope');
  assert.equal(lh({ texto: 'שְׁמַע', interlinea: .8 }), '1.05');
  assert.equal(lh({ texto: 'Oye, Israel', interlinea: 2 }), '2', 'en español, tal cual');
  assert.equal(lh({ texto: 'שְׁמַע' }), undefined, 'sin pedirlo, nada (queda 1,55 del libro)');
  /* La referencia no lleva el cuarto de mas */
  assert.equal(hijoDe(P.piezaDePasaje({ texto: 'שְׁמַע', referencia: 'R', interlinea: 2 }), 'figcaption').estilo['line-height'], '2');
  /* Cada valor que sale pasa por la puerta de armar */
  for (const v of [.8, 1, 1.15, 1.3, 1.5, 2, 2.5, 3, 3.9, 4]) for (const t of ['שְׁמַע', 'Hola']) assert.equal(estiloSeguro('line-height', lh({ texto: t, interlinea: v })), true, `${t} ${v}`);
});

console.log('armar: la puerta de los estilos, con valores hostiles');
/* Un documento de mentira: lo justo para que armar() construya elementos */
const falso = (tag) => ({ tag, attrs: {}, estilo: {}, hijos: [], style: { setProperty(k, v) { this.parent.estilo[k] = v; } }, setAttribute(k, v) { this.attrs[k] = v; }, append(...c) { this.hijos.push(...c); } });
const fabrica = (tag) => { const e = falso(tag); e.style.parent = e; return e; };
globalThis.document = { createElement: fabrica, createElementNS: (_, t) => fabrica(t), createTextNode: (t) => ({ texto: t }) };
await ok('el pasaje armado lleva su estilo en la figura, el texto y la referencia', () => {
  const e = armar(P.piezaDePasaje({ texto: 'Uno', referencia: 'R', interlinea: 2, antes: 12, despues: 6 }));
  assert.equal(e.tag, 'figure');
  assert.deepEqual(e.estilo, { 'margin-top': '12pt', 'margin-bottom': '6pt' });
  assert.deepEqual(e.hijos.find((h) => h.tag === 'blockquote').estilo, { 'line-height': '2' });
  assert.deepEqual(e.hijos.find((h) => h.tag === 'figcaption').estilo, { 'line-height': '2' });
});
await ok('armar tira lo que no es un numero con su forma: inyeccion, enormes, unidades raras', () => {
  const hostiles = ['1; color: red', 'url(javascript:x)', '5', '4.01', '0.79', '-1', 'calc(1+1)', '1e3', '1.5em', '150%', 'normal', 'var(--x)', '1 !important', '1.555', 'expression(1)', '\n2', '2' + String.fromCharCode(0), '1}</style><script>x</script>'];
  for (const v of hostiles) {
    const e = armar({ tag: 'blockquote', clase: '', hijos: [], attrs: {}, estilo: { 'line-height': v, 'margin-top': v, 'margin-bottom': v } });
    assert.deepEqual(e.estilo, {}, `«${v.replace(/\n/g, '\\n')}» no pasa`);
  }
  for (const v of ['73pt', '1e9pt', '-4pt', '12', '12px', '12pt; x', '12pt 3pt', 'auto', '99999pt']) {
    const e = armar({ tag: 'figure', clase: '', hijos: [], attrs: {}, estilo: { 'margin-top': v, 'margin-bottom': v } });
    assert.deepEqual(e.estilo, {}, `${v} no pasa`);
  }
  /* Y lo que no es de este modulo, tampoco: ni margenes de los lados ni posiciones */
  const raro = armar({ tag: 'figure', clase: '', hijos: [], attrs: {}, estilo: { 'margin-left': '5pt', 'position': 'fixed', 'margin': '0', 'padding': '0', 'line-height': '2' } });
  assert.deepEqual(raro.estilo, { 'line-height': '2' });
});
await ok('de punta a punta: lo hostil en el nodo no llega al estilo; solo sale lo que fabrica datos()', () => {
  for (const m of ['1; color: red', 'url(x)', 1e999, '2', { toString: () => '2' }, 999, -999]) {
    const f = armar(P.piezaDePasaje({ texto: 'Uno', referencia: 'R', interlinea: m, antes: m, despues: m }));
    const estilos = todos(f, (n) => n.estilo).map((n) => n.estilo);
    for (const est of estilos) for (const [k, v] of Object.entries(est)) assert.ok(ESTILOS_HOJA.has(k) && estiloSeguro(k, v), `${k}: ${v}`);
    for (const est of estilos) for (const v of Object.values(est)) assert.ok(!/[;:<>{}()]|url|red/.test(v), `valor limpio: ${v}`);
  }
});

console.log('el capitulo y el libro entero');
const pasaje = (a) => ({ type: 'pasaje', attrs: { texto: 'Uno\nDos', referencia: 'Juan 3:16', ...a } });
const parrafo = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
await ok('limpiarContenido guarda lo valido y tira lo malo; un pasaje de antes no cambia', () => {
  const doc = { type: 'doc', content: [parrafo('a'), pasaje({ interlinea: 2, antes: 12, despues: 0 }), pasaje({ interlinea: 'mal', antes: 1e9 }), pasaje({})] };
  const l = limpiarContenido({ doc }).contenido.doc.content;
  assert.deepEqual([l[1].attrs.interlinea, l[1].attrs.antes, l[1].attrs.despues], [2, 12, 0]);
  assert.deepEqual([l[2].attrs.interlinea, l[2].attrs.antes], [undefined, 72]);
  assert.deepEqual(l[3].attrs, { texto: 'Uno\nDos', referencia: 'Juan 3:16' });
});
await ok('el arbol del PDF lleva el estilo del pasaje y solo del que lo pidio', () => {
  const doc = { type: 'doc', content: [pasaje({ interlinea: 2, antes: 12 }), pasaje({})] };
  const a = aNodos({ doc }, 'pdf');
  assert.deepEqual(a[0].estilo, { 'margin-top': '12pt' });
  assert.deepEqual(hijoDe(a[0], 'blockquote').estilo, { 'line-height': '2' });
  assert.deepEqual(a[1].estilo, {});
  assert.deepEqual(hijoDe(a[1], 'blockquote').estilo, {});
});
await ok('la hoja de impresion: el css del libro no cambia (el estilo va en el pasaje) y el arbol lo lleva', () => {
  const sin = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), [{ id: 'a', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [pasaje({})] } } }], { libres: [[1]] });
  const con = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), [{ id: 'a', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [pasaje({ interlinea: 2 })] } } }], { libres: [[1]] });
  assert.equal(con.css, sin.css, 'el mismo css');
  assert.equal(cssLibro({}), cssLibro({}));
  assert.ok(!/--rg-/.test(con.css), 'ninguna variable');
  const bq = (h) => todos(h.nodos[0], (n) => n.tag === 'blockquote');
  assert.deepEqual(bq(con)[0].estilo, { 'line-height': '2' });
  assert.deepEqual(bq(sin)[0].estilo, {});
  /* El estilo del pasaje gana al del libro: inline contra la regla de la hoja */
  const css = cssLibro({ renglones: R.cadenaDeRenglones({ pasaje: 1.6 }) });
  assert.match(css, /\.libro \.pasaje blockquote \{ line-height: var\(--rg-pasaje\); \}/, 'el del libro sigue funcionando para los demas');
});

console.log('«Interlineado ▾» y un pasaje elegido');
const { Schema } = await import('@tiptap/pm/model');
const { EditorState, TextSelection, AllSelection, NodeSelection } = await import('@tiptap/pm/state');
const { history, undo, redo } = await import('@tiptap/pm/history');
const I = await import('../src/scripts/portal/panel/dev/taller/Interlineado.js');
const espacio = { interlinea: { default: null }, antes: { default: null }, despues: { default: null } };
const esquema = new Schema({ nodes: {
  doc: { content: 'block+' }, text: { group: 'inline' },
  paragraph: { group: 'block', content: 'inline*', attrs: { capital: { default: false }, alinear: { default: '' }, ...espacio } },
  heading: { group: 'block', content: 'inline*', attrs: { level: { default: 1 }, alinear: { default: '' }, id: { default: '' }, ...espacio } },
  pasaje: { group: 'block', atom: true, attrs: { texto: { default: '' }, referencia: { default: '' }, ...espacio } },
  imagen: { group: 'block', atom: true, attrs: { src: { default: '' } } }
} });
const par = (t, a) => esquema.nodes.paragraph.create(a, t ? esquema.text(t) : null);
const pas = (a) => esquema.nodes.pasaje.create({ texto: 'Verso', referencia: 'R', ...a });
const docDe = (...h) => esquema.nodes.doc.create(null, h);
const tres = (n) => [n.attrs.interlinea, n.attrs.antes, n.attrs.despues];
const ver = (d) => d.children.map((n) => (n.type.name === 'imagen' ? 'imagen' : tres(n)));
const estado = (d, sel) => { const e = EditorState.create({ doc: d, plugins: [history()] }); return sel ? e.apply(e.tr.setSelection(sel(e.doc))) : e; };
const posDe = (d, k) => { let p = 0; for (let i = 0; i < k; i++) p += d.child(i).nodeSize; return p; };
const sobre = (k) => (doc) => NodeSelection.create(doc, posDe(doc, k));

await ok('con el pasaje elegido, el menu cambia el pasaje y NO el parrafo de arriba', () => {
  const d = docDe(par('arriba'), pas(), par('abajo'));
  let st = estado(d, sobre(1));
  const tr = I.trEspacio(st, { interlinea: 2 });
  assert.ok(tr, 'hay cambio');
  st = st.apply(tr);
  assert.deepEqual(ver(st.doc), [[null, null, null], [2, null, null], [null, null, null]]);
  /* antes y despues tambien */
  st = st.apply(I.trEspacio(st, { antes: 12, despues: 6 }));
  assert.deepEqual(tres(st.doc.child(1)), [2, 12, 6]);
  /* los demas atributos del pasaje se quedan */
  assert.equal(st.doc.child(1).attrs.texto, 'Verso');
});
await ok('un solo Ctrl+Z por cambio, y Ctrl+Y lo vuelve a poner', () => {
  const d = docDe(par('arriba'), pas(), par('abajo'));
  let st = estado(d, sobre(1));
  st = st.apply(I.trEspacio(st, { interlinea: 2 }));
  undo(st, (t) => { st = st.apply(t); });
  assert.ok(st.doc.eq(d), 'un Ctrl+Z lo deja como estaba');
  redo(st, (t) => { st = st.apply(t); });
  assert.equal(st.doc.child(1).attrs.interlinea, 2);
  /* Dos cambios seguidos, dos pasos: «aparte» (closeHistory) */
  undo(st, (t) => { st = st.apply(t); });
  st = st.apply(I.trEspacio(st, { interlinea: 2 }));
  st = st.apply(I.trEspacio(st, { interlinea: 3 }));
  undo(st, (t) => { st = st.apply(t); });
  assert.equal(st.doc.child(1).attrs.interlinea, 2, 'el primero sigue');
  undo(st, (t) => { st = st.apply(t); });
  assert.equal(st.doc.child(1).attrs.interlinea, null);
});
await ok('un pasaje dentro de varios bloques (y Ctrl+A) cambia con los demas, en UNA transaccion', () => {
  const d = docDe(par('a'), pas(), par('b'), pas({ interlinea: 1.15 }), par('c'));
  let st = estado(d, (doc) => TextSelection.create(doc, 2, posDe(doc, 4) + 2));
  st = st.apply(I.trEspacio(st, { interlinea: 2.5 }));
  assert.deepEqual(ver(st.doc).map((x) => x[0]), [2.5, 2.5, 2.5, 2.5, 2.5]);
  undo(st, (t) => { st = st.apply(t); });
  assert.deepEqual(ver(st.doc).map((x) => x[0]), [null, null, null, 1.15, null], 'un Ctrl+Z los deja como estaban');
  const todo = estado(d, (doc) => new AllSelection(doc));
  assert.deepEqual(ver(todo.apply(I.trEspacio(todo, { despues: 0 })).doc).map((x) => x[2]), [0, 0, 0, 0, 0]);
});
await ok('un cursor en el parrafo de arriba NO toca el pasaje de abajo; una imagen sigue sin renglones', () => {
  const d = docDe(par('arriba'), pas(), par('abajo'));
  let st = estado(d, (doc) => TextSelection.create(doc, 3));
  st = st.apply(I.trEspacio(st, { interlinea: 2 }));
  assert.deepEqual(ver(st.doc), [[2, null, null], [null, null, null], [null, null, null]]);
  const img = estado(docDe(esquema.nodes.imagen.create(), par('x')));
  assert.equal(I.trEspacio(img, { interlinea: 2 }), null);
});
await ok('null devuelve el pasaje al del libro; lo que ya esta no hace transaccion; lo malo se tira', () => {
  const st = estado(docDe(pas({ interlinea: 2, antes: 6 })), sobre(0));
  assert.equal(I.trEspacio(st, { interlinea: 2 }), null);
  assert.deepEqual(tres(st.apply(I.trEspacio(st, { interlinea: null, antes: null, despues: null })).doc.child(0)), [null, null, null]);
  assert.equal(I.trEspacio(st, { interlinea: 'x' }), null);
  assert.equal(st.apply(I.trEspacio(st, { interlinea: 99 })).doc.child(0).attrs.interlinea, 4);
});
await ok('espacioDeSeleccion: el valor del pasaje elegido, o el del libro si no pidio nada', () => {
  const libro = { pasaje: { interlinea: 1.3, antes: 12.7, despues: 12.7 }, paragraph: { interlinea: 1.5, antes: 0, despues: 7.7 } };
  const efectivo = (n, pos, k) => libro[n.type.name][k];
  const d = docDe(par('a'), pas({ interlinea: 2, antes: 3 }), pas());
  assert.deepEqual(I.espacioDeSeleccion(estado(d, sobre(1)), efectivo), { bloques: 1, interlinea: 2, antes: 3, despues: 12.7 });
  assert.deepEqual(I.espacioDeSeleccion(estado(d, sobre(2)), efectivo), { bloques: 1, interlinea: 1.3, antes: 12.7, despues: 12.7 }, 'el del libro');
  const mezcla = I.espacioDeSeleccion(estado(d, (doc) => new AllSelection(doc)), efectivo);
  assert.deepEqual([mezcla.bloques, mezcla.interlinea], [3, null], 'varios distintos: en blanco');
  assert.deepEqual(I.espacioDeSeleccion(estado(docDe(par('a'), pas()), sobre(1))), { bloques: 1, interlinea: null, antes: null, despues: null }, 'sin libro: sin valor');
});
await ok('la memoria del menu distingue el pasaje de un parrafo (clase propia por tipo de bloque)', () => {
  const visto = [];
  I.espacioDeSeleccion(estado(docDe(par('a'), pas()), (doc) => new AllSelection(doc)), (n, pos, k, padre, primero) => { if (k === 'interlinea') visto.push(n.type.name); return 1; });
  assert.deepEqual(visto, ['paragraph', 'pasaje']);
});

console.log('el cableado: el nodo, la mesa, el panel y los textos');
await ok('nodos/pasaje.js: los tres atributos (vacios por omision), el estilo en la figura y el aviso de cambio a la mesa', () => {
  const n = leer('src/scripts/portal/panel/dev/taller/nodos/pasaje.js');
  assert.match(n, /interlinea: null, antes: null, despues: null/);
  assert.match(n, /ponerEstilo|armar\(/, 'el estilo pasa por la puerta de armar.js');
  assert.match(n, /mesa\.alCambiarPasaje\(/, 'la mesa se entera de un cambio hecho desde la cinta o con Ctrl+Z');
  assert.match(n, /export const vistaDePasaje = new WeakMap\(\)/);
  assert.match(n, /handleTextInput/, 'escribir con el pasaje elegido no lo reemplaza');
  assert.match(n, /import \{ NodeSelection, Plugin \} from '@tiptap\/pm\/state';/);
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(n), 'sin escapes \\u de cuatro cifras');
});
await ok('lo que entra por HTML pegado (data-pasaje) pasa por datos(): solo sus claves, con tope, y lo que no es un objeto se rechaza', async () => {
  const reglas = Pasaje.config.parseHTML.call({});
  const entra = (json) => reglas[0].getAttrs({ getAttribute: () => json });
  assert.deepEqual(entra('{"texto":"Uno","referencia":"R"}'), { texto: 'Uno', referencia: 'R', interlinea: null, antes: null, despues: null, voces: null }, 'un pasaje de siempre: sus claves, el espacio y las voces vacios');
  assert.deepEqual(entra('{"texto":"Uno","referencia":"R","interlinea":2,"antes":12,"despues":0}'), { texto: 'Uno', referencia: 'R', interlinea: 2, antes: 12, despues: 0, voces: null });
  const hostil = entra('{"texto":"x","interlinea":"1;color:red","antes":1e9,"despues":"url(x)","onclick":"x","style":"color:red","__proto__":{"interlinea":3}}');
  assert.deepEqual(hostil, { texto: 'x', referencia: '', interlinea: null, antes: 72, despues: null, voces: null });
  assert.deepEqual(Object.keys(entra('{"interlinea":99,"texto":"x","extra":1}')).sort(), ['antes', 'despues', 'interlinea', 'referencia', 'texto', 'voces']);
  assert.equal(entra('{"interlinea":99}').interlinea, 4);
  assert.equal(entra(JSON.stringify({ texto: 'x'.repeat(5000) })).texto.length, P.TEXTO_MAX);
  assert.equal(entra(JSON.stringify({ texto: 'a\u202Eb' + String.fromCharCode(0) })).texto, 'ab', 'sin los controles ni lo que da la vuelta al texto');
  for (const malo of ['null', '[1,2]', '"texto"', '5', 'true', '{mal', '', undefined]) assert.equal(entra(malo), false, String(malo));
});
await ok('Mesa.js: elegir un pasaje lo selecciona en el editor, y un cambio desde la cinta repinta su panel', () => {
  const m = leer('src/scripts/portal/panel/dev/taller/Mesa.js');
  const f = m.slice(m.indexOf('  elegirPasaje(v) {'), m.indexOf('  elegirImagen(v) {'));
  assert.match(f, /NodeSelection\.create\(/);
  assert.match(f, /this\.prop\.dePasaje\(v\);/);
  assert.match(m, /alCambiarPasaje\(v\) \{/);
  assert.match(m, /import \{ NodeSelection, Selection \} from '@tiptap\/pm\/state';/);
  assert.match(m, /panelDePasajeElegido\(v\);/, 'al volver el foco al editor, el pasaje sigue elegido');
});
await ok('Propiedades.js: el panel del pasaje trae su campo «Int.» con el patron del cuadro de texto, un paso de Ctrl+Z y un aviso', () => {
  const p = leer('src/scripts/portal/panel/dev/taller/Propiedades.js');
  const f = p.slice(p.indexOf('  pintarPasaje(v) {'), p.indexOf('  /* Una subetapa'));
  assert.match(f, /this\.medida\(tx\.interlineadoCuadroCorto, tx\.pasajeInterlineado,/);
  assert.match(f, /v\.updateAttributes\(\{ interlinea:/);
  assert.match(f, /, true\)/, 'aparte: un Ctrl+Z por cambio');
  assert.match(f, /this\.mesa\.decir\(/);
  assert.match(f, /lineaValida/);
});
await ok('Interlineado.js acepta el pasaje y la cinta lo nombra', () => {
  const m = leer('src/scripts/portal/panel/dev/taller/Interlineado.js');
  assert.match(m, /const BLOQUES = new Set\(\['paragraph', 'heading', 'pasaje'\]\);/);
  assert.match(m, /pasaje/);
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(m));
});
await ok('los textos nuevos estan en español', () => {
  for (const k of ['pasajeInterlineado', 'pasajeInterlineadoHecho', 'pasajeInterlineadoLibro', 'interlineadoDeParrafo', 'interlineadoDePasaje']) assert.equal(typeof tx[k], 'string', k);
  assert.match(tx.pasajeInterlineadoHecho, /\{n\}/);
  assert.equal(tx.interlineadoDeParrafo, 'Interlineado de este párrafo');
});

console.log(`\n${bien} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
