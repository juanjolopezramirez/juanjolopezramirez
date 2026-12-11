/* PRUEBAS DE LA BÓVEDA DE PALABRAS (contenido/taller/boveda.js): cada palabra del libro se define una vez. Sin red:

     node tools/test-boveda.mjs

   Prueban: como se reconoce una palabra (claveDe), la Bóveda de varios capitulos (la primera gana, cuantas veces, versiones,
   «Solo aquí», notas sobre paginas), que un cambio llegue a todas las notas de la palabra conservando sus letras, que se
   hallen las veces SIN marcar (palabra entera, varias palabras, ni en titulos ni dentro de otra nota o enlace), que «Solo
   aquí» se guarde en el Taller y no llegue al PDF, y que la ventana de la nota use la Bóveda. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => readFileSync(path.join(raiz, ruta), 'utf8');

const B = await cargar('src/scripts/contenido/taller/boveda.js');
const NL = await cargar('src/scripts/contenido/taller/notasLibro.js');
const { limpiarMarcas } = await cargar('src/scripts/contenido/taller/marcas.js');
const { getSchema } = await cargar('node_modules/@tiptap/core/dist/index.js');
const SK = (await cargar('node_modules/@tiptap/starter-kit/dist/index.js')).default;
const { EditorState } = await cargar('node_modules/@tiptap/pm/dist/state/index.js');
const { Definicion, CitaBiblica } = await cargar('src/scripts/portal/panel/dev/taller/nodos/notas.js');

let n = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};

const esquema = getSchema([SK.configure({ heading: { levels: [1, 2, 3] } }), Definicion, CitaBiblica]);
const txt = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const def = (attrs) => ({ type: 'definicion', attrs });
const p = (...hijos) => ({ type: 'paragraph', content: hijos });
const docDe = (...bloques) => esquema.nodeFromJSON({ type: 'doc', content: bloques });
const AHAVA = { t: 'Ahavá', d: 'Amor que decide.', r: { a: 'Brown, F.', y: '1906' } };
const textoDe = (doc, x) => doc.textBetween(x.desde, x.hasta);

console.log('como se reconoce una palabra');
await ok('acentos, mayusculas, signos y espacios no cuentan', () => {
  for (const s of ['Ahavá', 'ahava', 'AHAVA,', ' «Ahavá» ', 'Aha­vá']) assert.equal(B.claveDe(s), 'ahava', s);
  assert.equal(B.claveDe('Espíritu   Santo'), 'espiritu santo');
});
await ok('hebreo con puntos y griego con sigma final', () => {
  assert.equal(B.claveDe('שָׁלוֹם'), B.claveDe('שלום'));
  assert.equal(B.claveDe('λόγος'), B.claveDe('ΛΟΓΟΣ'));
  assert.equal(B.claveDe('λόγος'), 'λογοσ');
});
await ok('nunca junta formas distintas', () => {
  assert.notEqual(B.claveDe('gracia'), B.claveDe('gracias'));
  assert.notEqual(B.claveDe('amor'), B.claveDe('amores'));
  assert.equal(B.claveDe('¿?'), '');
});

console.log('la Bóveda de un libro');
const cap1 = docDe(p(txt('El '), txt('ahava', [def(AHAVA)]), txt(' de Dios.')), p(txt('Otra vez '), txt('Ahavá', [def({ ...AHAVA, ft: 'lora' })]), txt('.')));
const cap2 = docDe(p(txt('AHAVA', [def({ t: 'ahava', d: 'Otra cosa.' })]), txt(' y '), txt('ahava', [def({ t: 'Ahavá', d: 'Solo aquí.', s: 1 })])));
await ok('la primera definicion del libro gana; cuenta veces y versiones', () => {
  const e = B.entradasDe([cap1, cap2]).get('ahava');
  assert.ok(e);
  assert.equal(e.base.d, 'Amor que decide.');
  assert.equal(e.base.t, 'Ahavá');
  assert.equal(e.veces, 3);
  assert.equal(e.versiones, 2, 'la de cap2 dice otra cosa');
  assert.equal(e.soloAqui, 1);
  assert.deepEqual(e.lugares.map((l) => l.cap), [0, 0, 1]);
});
await ok('las letras de cada nota no hacen otra version', () => {
  assert.equal(B.entradasDe([cap1]).get('ahava').versiones, 1);
});
await ok('una nota en negrita a medias sigue siendo UNA nota', () => {
  const d = docDe(p(txt('Ah', [def(AHAVA)]), txt('avá', [def(AHAVA), { type: 'bold' }])));
  const lista = B.definicionesDe(d);
  assert.equal(lista.length, 1);
  assert.equal(textoDe(d, lista[0]), 'Ahavá');
});
await ok('una palabra que solo esta en «Solo aquí» no sale en la Bóveda', () => {
  const d = docDe(p(txt('gracia', [def({ t: 'gracia', d: 'x', s: 1 })])));
  assert.equal(B.entradasDe([d]).size, 0);
});
await ok('las notas sobre una pagina cuentan (sin tramo)', () => {
  const lista = B.definicionesDe({ descendants: (f) => { f({ type: { name: 'paginaLibre' }, attrs: { objetos: [{ tipo: 'nota', marca: { type: 'definicion', attrs: AHAVA } }, { tipo: 'imagen' }] } }, 0); } });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].area, true);
});

console.log('un cambio llega a todas las notas de la palabra');
await ok('sincronizar cambia todas menos «Solo aquí» y conserva sus letras', () => {
  const nuevo = { t: 'Ahavá', d: 'Amor que se entrega.', rf: 'Mi diccionario.' };
  const tr1 = EditorState.create({ doc: cap1 }).tr, tr2 = EditorState.create({ doc: cap2 }).tr;
  assert.equal(B.sincronizar(tr1, ['ahava'], nuevo), 2);
  assert.equal(B.sincronizar(tr2, ['ahava'], nuevo), 1);
  const e = B.entradasDe([tr1.doc, tr2.doc]).get('ahava');
  assert.equal(e.versiones, 1);
  assert.equal(e.base.d, 'Amor que se entrega.');
  assert.equal(e.base.r, null, 'la referencia vieja por partes se fue');
  const notas = B.definicionesDe(tr1.doc);
  assert.equal(notas[1].attrs.ft, 'lora', 'la letra propia se queda');
  const solo = B.definicionesDe(tr2.doc).find((x) => x.attrs.s);
  assert.equal(solo.attrs.d, 'Solo aquí.');
});
await ok('la nota que se guarda no se toca dos veces, y lo que ya es igual no cambia', () => {
  const tr = EditorState.create({ doc: cap1 }).tr;
  const [a] = B.definicionesDe(cap1);
  assert.equal(B.sincronizar(tr, ['ahava'], AHAVA, { excepto: a }), 0);
  assert.equal(tr.steps.length, 0);
});

console.log('las veces que aparece sin marcar');
const libre = docDe(
  { type: 'heading', attrs: { level: 1 }, content: [txt('La gracia')] },
  p(txt('Por gracia sois salvos; gracias a Dios. La '), txt('gracia', [def({ t: 'gracia', d: 'Favor.' })]), txt(' y la '), txt('GRACIA', [{ type: 'link', attrs: { href: 'https://example.com' } }]), txt('. ¡Gracia!')),
  p(txt('El Espíritu  Santo y el espíritu.'))
);
await ok('palabra entera, sin titulos, sin otra nota ni enlace', () => {
  const h = B.libresDe(libre, new Set(['gracia']));
  assert.deepEqual(h.map((x) => textoDe(libre, x)), ['gracia', 'Gracia']);
});
await ok('varias palabras, con cualquier espacio; la mas larga gana', () => {
  const h = B.libresDe(libre, new Set(['espiritu', 'espiritu santo']));
  assert.deepEqual(h.map((x) => [x.clave, textoDe(libre, x)]), [['espiritu santo', 'Espíritu  Santo'], ['espiritu', 'espíritu']]);
});
await ok('el tramo hallado cubre los puntos del hebreo', () => {
  const d = docDe(p(txt('Dijo שָׁלוֹם a todos')));
  const [x] = B.libresDe(d, new Set([B.claveDe('שלום')]));
  assert.equal(textoDe(d, x), 'שָׁלוֹם');
});
await ok('marcarLibres pone la definicion en lo hallado (y la Bóveda lo cuenta)', () => {
  const tr = EditorState.create({ doc: libre }).tr;
  const h = B.libresDe(libre, new Set(['gracia']));
  assert.equal(B.marcarLibres(tr, h, { t: 'gracia', d: 'Favor.' }), 2);
  assert.equal(B.entradasDe([tr.doc]).get('gracia').veces, 3);
  assert.equal(B.libresDe(tr.doc, new Set(['gracia'])).length, 0);
});

await ok('no marca mas de MARCAR_MAX de una vez por capitulo', () => {
  const muchas = docDe(p(txt(Array.from({ length: B.MARCAR_MAX + 20 }, () => 'gracia').join(' '))));
  const tr = EditorState.create({ doc: muchas }).tr;
  assert.equal(B.marcarLibres(tr, B.libresDe(muchas, new Set(['gracia'])), { t: 'gracia', d: 'Favor.' }), B.MARCAR_MAX);
});
await ok('un texto raro no demora: signos y una palabra enorme', () => {
  const t0 = Date.now();
  B.claveDe('.'.repeat(200000) + 'a');
  B.claveDe('a' + '…'.repeat(200000) + 'b');
  assert.ok(Date.now() - t0 < 500, `tardo ${Date.now() - t0} ms`);
});
await ok('la busqueda lee la definicion entera, sin acentos', () => {
  assert.ok(B.textoBuscable('x '.repeat(100) + 'Corazón').includes('corazon'));
});

console.log('«Solo aquí» se queda en el Taller');
await ok('se guarda con la marca, pero el enlace del PDF no lo lleva', () => {
  const m = { type: 'definicion', attrs: { ...AHAVA, s: 1 } };
  assert.equal(NL.marcaLimpia(m).attrs.s, 1);
  assert.equal(limpiarMarcas([m])[0].attrs.s, 1);
  assert.equal(NL.enlaceDeMarca(m, 'es'), NL.enlaceDeMarca({ type: 'definicion', attrs: AHAVA }, 'es'));
  assert.equal(NL.marcaLimpia({ type: 'definicion', attrs: { ...AHAVA, s: 'si' } }).attrs.s, undefined, 'solo vale 1');
  assert.equal(NL.marcaLimpia({ type: 'citaBiblica', attrs: { r: 'JHN.3.16', s: 1 } }).attrs.s, undefined, 'una cita no lo lleva');
});

console.log('la ventana de la nota usa la Bóveda');
const ne = leer('src/scripts/portal/panel/dev/taller/NotaEditor.js');
await ok('se llena sola, cambia en todo el libro y recomienda las libres', () => {
  assert.match(ne, /from '..\/..\/..\/..\/contenido\/taller\/boveda.js'/);
  assert.match(ne, /sincronizar\(/);
  assert.match(ne, /libresDe\(/);
  assert.match(ne, /soloAqui/);
});
await ok('cambiar el nombre de una nota la separa: solo se sincroniza la palabra que queda', () => {
  assert.ok(!/claves: \[[^\]]*claveVieja/.test(ne), 'la palabra vieja no se reescribe');
  assert.match(ne, /claves: \[clave\]/);
  assert.match(ne, /tx\.ndReemplazar/);
});
await ok('el recorrido no queda a medias si la ventana no abre', () => {
  assert.match(ne, /if \(!this\.dialogo\.open\) this\.recorrido = null;/);
});
await ok('el Taller le da los editores de todos los capitulos', () => {
  assert.match(leer('src/scripts/portal/panel/dev/Taller.js'), /editores: \(\) =>/);
});
await ok('los textos de la Bóveda existen', () => {
  const t = leer('src/data/portal/textos.js');
  for (const k of ['bvAbrir', 'bvTitulo', 'ndLlena', 'ndVeces', 'ndSoloAqui', 'ndMarcarTambien', 'bvMarcarTodas', 'bvUnaPorUna', 'ndReemplazar']) assert.match(t, new RegExp(`${k}: '`), k);
});

console.log(`\n${n} bien, ${mal} mal`);
if (mal) process.exit(1);
