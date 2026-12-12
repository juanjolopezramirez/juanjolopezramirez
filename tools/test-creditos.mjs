/* Pruebas de la pagina de creditos (src/scripts/contenido/taller/Creditos.js). Sin dependencias:

     node tools/test-creditos.mjs

   Prueban la limpieza de lo guardado, cada frase en español y en ingles, los avisos de las Biblias, el ISBN, y que la hoja del PDF
   los lleva (y que un libro sin creditos sale igual que siempre). Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const C = await cargar('src/scripts/contenido/taller/Creditos.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
const { Obra } = await cargar('src/scripts/contenido/taller/Obra.js');
const { OBJETOS, limpiarObjetos } = await cargar('src/scripts/contenido/taller/tipos/objetos.js');
const { limpiarContenido } = await cargar('src/scripts/contenido/taller/TextoLibro.js');

let bien = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); bien++; console.log('  ok   ' + nombre); } catch (e) { mal++; console.log('  MAL  ' + nombre + '\n       ' + String(e && e.message).split('\n').slice(0, 8).join('\n       ')); }
};
const CTX = { titulo: 'El camino', autor: 'Ana Ruiz', idioma: 'es', notas: true, jesus: true, color: '' };
const lineas = (o, ctx = CTX) => C.gruposDeCreditos(o, ctx).flat().map((x) => x.t);
const textoDe = (n) => (typeof n.texto === 'string' ? n.texto : (n.hijos || []).map(textoDe).join('|'));
const todos = (n, f, s = []) => { if (f(n)) s.push(n); (n.hijos || []).forEach((h) => todos(h, f, s)); return s; };

console.log('lo guardado');
await ok('basura da un bloque de siempre, y limpiar dos veces es lo mismo', () => {
  for (const x of [null, 7, [], 'x', { lineas: 'x', textos: [], biblias: {}, anio: '2026', licencia: '__proto__', tam: '<b>', lugar: 'constructor' }]) {
    const d = C.datosDeCreditos(x);
    assert.deepEqual(d, { tam: '9pt', lugar: 'abajo', alinear: 'izquierda', anio: 0, licencia: 'todos', lineas: [...C.FRASES], textos: {}, biblias: [] });
    assert.deepEqual(C.datosDeCreditos(d), d);
  }
});
await ok('los textos: solo las claves conocidas, sin controles, con tope', () => {
  const d = C.datosDeCreditos({ textos: { isbn: ' 978 ', otras: 'uno\r\ndos' + String.fromCharCode(0x202e), web: 'x'.repeat(5000), mala: 'no', portada: 7 } });
  assert.deepEqual(Object.keys(d.textos), ['isbn', 'web', 'otras']);
  assert.equal(d.textos.isbn, '978'); assert.equal(d.textos.otras, 'uno\ndos'); assert.equal(d.textos.web.length, C.LINEA_MAX);
});
await ok('las Biblias: cada version una vez, «otra» las que hagan falta, con tope', () => {
  const d = C.datosDeCreditos({ biblias: [{ v: 'ntv' }, { v: 'ntv' }, { v: 'toString' }, null, ...Array(12).fill({ v: 'otra', texto: 'a' })] });
  assert.equal(d.biblias.length, C.BIBLIAS_MAX); assert.equal(d.biblias.filter((b) => b.v === 'ntv').length, 1);
});
await ok('el objeto de la pagina se guarda y se lee igual, sin giro', () => {
  const nuevo = C.creditosNuevos(2026, { izq: 10, der: 12, sup: 8, inf: 9 });
  assert.deepEqual([nuevo.x, nuevo.y, nuevo.w, nuevo.h], [10, 8, 78, 83]);
  const [o] = limpiarObjetos([{ ...nuevo, id: 'o-aaaaaaaa', rot: 30, textos: { isbn: '1' } }]);
  assert.equal(o.rot, 0); assert.equal(o.anio, 2026); assert.deepEqual(limpiarObjetos([o]), [o]);
  const doc = { type: 'doc', content: [{ type: 'paginaLibre', attrs: { objetos: [o] } }] };
  assert.deepEqual(limpiarContenido({ doc }).contenido.doc.content[0].attrs.objetos, [o]);
});

console.log('las frases');
await ok('en español, con todo encendido', () => {
  assert.deepEqual(lineas({ anio: 2026 }), [
    'El camino\nAna Ruiz', '© 2026 Ana Ruiz. Todos los derechos reservados.',
    'Ninguna parte de este libro puede reproducirse sin permiso escrito del autor, salvo citas breves que mencionen la fuente.',
    'Primera edición, 2026', 'En la edición digital, los versículos de las notas son de la Reina-Valera 1909, de dominio público.', 'Las palabras de Jesús aparecen en rojo.'
  ]);
});
await ok('en ingles', () => {
  const l = lineas({ anio: 2026 }, { ...CTX, idioma: 'en' });
  assert.equal(l[1], '© 2026 Ana Ruiz. All rights reserved.'); assert.equal(l[3], 'First edition, 2026');
  assert.ok(l[4].includes('World English Bible')); assert.equal(l[5], 'The words of Jesus are printed in red.');
});
await ok('nada sale a medias: sin año, sin autor, sin titulo, sin notas, sin rojo', () => {
  const l = lineas({}, { idioma: 'es' });
  assert.deepEqual(l.slice(0, 1), ['Todos los derechos reservados.']); assert.ok(l.includes('Primera edición')); assert.equal(l.length, 3);
  assert.equal(lineas({}, { autor: 'J. R.' })[1], '© J. R. Todos los derechos reservados.', 'un autor que termina en punto no lleva dos');
  assert.deepEqual(lineas({ lineas: [] }), []);
});
await ok('lo que escribe el autor manda; apagada, no sale', () => {
  assert.ok(lineas({ textos: { edicion: 'Segunda edición' } }).includes('Segunda edición'));
  assert.ok(!lineas({ lineas: ['titulo'], textos: { edicion: 'Segunda edición' } }).includes('Segunda edición'));
});
await ok('con Creative Commons se dice la licencia y no «ninguna parte puede reproducirse»', () => {
  const l = lineas({ anio: 2026, licencia: 'by-nc' });
  assert.equal(l[1], '© 2026 Ana Ruiz. Publicado con la licencia Creative Commons Atribución-NoComercial 4.0 Internacional (CC BY-NC 4.0): creativecommons.org/licenses/by-nc/4.0/deed.es');
  assert.ok(!l.some((x) => x.startsWith('Ninguna parte')));
});
await ok('los datos llevan su nombre delante', () => {
  const l = lineas({ lineas: [], textos: { isbn: '978-0-306-40615-7', portada: 'Luz', ilustraciones: 'Sol', impreso: 'Colombia', contacto: 'a@b.c', editorial: 'Edición del autor', otras: 'uno\n\ndos' } });
  assert.deepEqual(l, ['ISBN 978-0-306-40615-7', 'Edición del autor', 'Impreso en Colombia', 'Diseño de portada: Luz', 'Ilustraciones: Sol', 'Contacto: a@b.c', 'uno\n\ndos']);
  assert.equal(lineas({ lineas: [], textos: { isbn: 'ISBN 1' } })[0], 'ISBN 1');
});
await ok('el color de Jesus se llama rojo solo si lo es', () => {
  for (const c of ['', '#c0392b', '#b3261e', '#9b1c1c', '#d64541', '#ff0000']) assert.equal(C.esRojo(c), true, c);
  for (const c of ['#1a4f8a', '#8b1e3f', '#6d1a36', '#111111', '#b8860b', '#2f7d32']) assert.equal(C.esRojo(c), false, c);
  assert.ok(lineas({}, { ...CTX, color: '#1a4f8a' }).includes('Las palabras de Jesús aparecen en este color.'));
});

console.log('las Biblias');
await ok('el aviso de la editorial, tal cual; lo pegado manda; sin aviso no sale nada', () => {
  const l = (biblias) => lineas({ lineas: [], biblias });
  assert.ok(l([{ v: 'rvr1960' }])[0].startsWith('El texto bíblico ha sido tomado de la versión Reina-Valera © 1960 Sociedades Bíblicas en América Latina; © renovado 1988'));
  assert.deepEqual(l([{ v: 'rvr1960', texto: 'mío' }]), ['mío']);
  assert.deepEqual(l([{ v: 'nvi' }, { v: 'otra' }]), [], 'lo que no se confirmo no se inventa');
  assert.deepEqual(l([{ v: 'rv1909' }]), ['Las citas bíblicas son de la Reina-Valera 1909, de dominio público.']);
});
await ok('la NTV sola dice «sin otra indicación»; con otra, «indicado con «NTV»»', () => {
  const l = (biblias) => lineas({ lineas: [], biblias });
  assert.ok(l([{ v: 'ntv' }])[0].startsWith('Todo el texto bíblico sin otra indicación'));
  assert.ok(l([{ v: 'ntv' }, { v: 'lbla' }])[0].startsWith('El texto bíblico indicado con «NTV»'));
});
await ok('ningun aviso pasa del tope de lo que el autor puede pegar', () => { for (const b of Object.values(C.BIBLIAS)) assert.ok((b.aviso || '').length <= C.AVISO_MAX); });

console.log('el ISBN');
await ok('bien, mal y vacio', () => {
  for (const x of ['978-0-306-40615-7', 'ISBN 978 0 306 40615 7', '0-306-40615-2', '080442957X', 'ISBN-13: 9780306406157']) assert.equal(C.revisarIsbn(x), 'bien', x);
  for (const x of ['978-0-306-40615-8', '123', 'hola', '9770306406157']) assert.equal(C.revisarIsbn(x), 'mal', x);
  for (const x of ['', '  ', null]) assert.equal(C.revisarIsbn(x), '');
});

console.log('lo que usa el libro');
const p = (...content) => ({ type: 'paragraph', content });
const t = (text, ...marks) => ({ type: 'text', text, marks });
const CITA = { type: 'citaBiblica', attrs: { r: 'JHN.3.16' } };
await ok('citas en notas, en pasajes; palabras de Jesus a mano y en un pasaje', () => {
  const uso = (...content) => C.usoBiblico([{ doc: { type: 'doc', content } }], 'es');
  assert.deepEqual(uso(p(t('hola'))), { notas: false, jesus: false });
  assert.deepEqual(uso(p(t('hola', CITA))), { notas: true, jesus: false });
  assert.deepEqual(uso(p(t('hola', { type: 'citaBiblica', attrs: { r: 'ZZZ.1.1' } }))), { notas: false, jesus: false }, 'una cita mala no cuenta');
  assert.deepEqual(uso({ type: 'bulletList', content: [p(t('yo', { type: 'jesus' }))] }), { notas: false, jesus: true });
  assert.deepEqual(uso({ type: 'pasaje', attrs: { texto: 'Yo soy el camino, y la verdad, y la vida', referencia: 'Juan 15:5' } }), { notas: true, jesus: true });
  assert.deepEqual(uso({ type: 'pasaje', attrs: { texto: 'En el principio', referencia: 'Génesis 1:1' } }), { notas: true, jesus: false });
  assert.deepEqual(C.usoBiblico(null), { notas: false, jesus: false });
});

console.log('la hoja del PDF');
const libro = (objetos, extra = {}) => ({ obra: new Obra({ titulo: 'El camino', idioma: 'es', pagina: { autor: 'Ana Ruiz', ...extra } }).aDatos(), caps: [
  { id: 'a', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [p(t('hola', CITA)), p(t('Yo soy', { type: 'jesus' }))] } } },
  { id: 'b', titulo: 'Créditos', contenido: { doc: { type: 'doc', content: [{ type: 'paginaLibre', attrs: { objetos } }] } } }
] });
await ok('la hoja lleva los creditos con los datos del libro, y lo de Jesus en su color', () => {
  const { obra, caps } = libro([{ ...C.creditosNuevos(2026, { izq: 10, der: 10, sup: 10, inf: 10 }), id: 'o-aaaaaaaa' }]);
  const h = aHoja(obra, caps, { libres: [[], [2]] }), [caja] = todos(h.nodos[0], (n) => /\bobj--creditos\b/.test(n.clase || ''));
  assert.ok(caja, 'esta'); assert.equal(caja.clase, 'obj obj--creditos creditos--abajo creditos--al-izquierda');
  const s = textoDe(caja);
  assert.ok(s.includes('El camino|Ana Ruiz|© 2026 Ana Ruiz.')); assert.ok(s.includes('Reina-Valera 1909'));
  assert.equal(textoDe(todos(caja, (n) => n.clase === 'jesus')[0]), 'Las palabras de Jesús aparecen en rojo.');
  assert.ok(h.css.includes('.obj--creditos .creditos')); assert.equal(caja.estilo['font-size'], '9pt');
});
await ok('un libro sin creditos no lleva ni su estilo', () => {
  const { obra, caps } = libro([]);
  assert.ok(!aHoja(obra, caps, { libres: [[], [2]] }).css.includes('creditos'));
  assert.equal(C.hayCreditos(caps.map((c) => c.contenido)), false); assert.equal(C.hayCreditos(null), false);
});
await ok('una hoja sin los datos del libro no se rompe', () => { assert.ok(OBJETOS.creditos.pdf(limpiarObjetos([{ tipo: 'creditos' }])[0])); });

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
