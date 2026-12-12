/* Pruebas de «¿Quién habla?»: Dios, Jesus y el Espiritu Santo. Sin dependencias:
     node tools/test-trinidad.mjs
   Los datos generados (src/scripts/biblia/trinidad.js) contra la Biblia, la cuenta de una cita (vozEnCita.js), las marcas a mano del
   Taller (contenido/taller/voces.js) con su color, su enlace en el PDF y su aclaracion en los creditos. Sale con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (r) => import(pathToFileURL(path.join(raiz, r)).href);
let bien = 0, mal = 0;
const ok = async (que, f) => { try { await f(); bien++; console.log('  ok  ' + que); } catch (e) { mal++; console.log('  MAL  ' + que + '\n       ' + e.message.split('\n').slice(0, 12).join('\n       ')); } };

const { DIOS, ESPIRITU } = await cargar('src/scripts/biblia/trinidad.js');
const { LIBROS, versosDe } = await cargar('src/scripts/biblia/libros.js');
const { vozEnRef, vocesLimpias } = await cargar('src/scripts/biblia/vozEnCita.js');
const { deCanonica } = await cargar('src/scripts/biblia/referencias.js');
const L = await cargar('tools/trinidad-listas.mjs');
const voz = (r, q) => vozEnRef(deCanonica(r), q).n;

console.log('los datos');
await ok('cada versiculo existe en la Biblia, en orden y sin repetirse', () => {
  const usfm = new Set(LIBROS.map((l) => l.usfm));
  for (const tabla of [DIOS, ESPIRITU]) for (const [l, caps] of Object.entries(tabla)) {
    assert.ok(usfm.has(l), l);
    for (const [c, t] of Object.entries(caps)) {
      let ultimo = 0;
      for (const x of t.split(',')) {
        const [a, b = a] = x.split('-').map(Number);
        assert.ok(a > ultimo && b >= a && b <= versosDe(l, Number(c)), `${l} ${c}:${x}`);
        ultimo = b;
      }
    }
  }
});
await ok('donde Dios habla, y donde no', () => {
  for (const r of ['GEN.1.3', 'EXO.3.14', 'EXO.20.3', 'JOB.38.4', 'MAT.3.17', 'MAT.17.5', 'MRK.1.11']) assert.equal(voz(r, 'd'), 1, r);
  for (const r of ['GEN.1.1', 'PSA.23.1', 'PRO.3.5', 'ROM.8.28', 'JHN.3.16', 'JOB.4.7']) assert.equal(voz(r, 'd'), 0, r);
});
await ok('donde habla el Espiritu Santo, y donde no', () => {
  for (const r of ['ACT.8.29', 'ACT.10.19', 'ACT.13.2', 'REV.14.13']) assert.equal(voz(r, 'e'), 1, r);
  for (const r of ['ACT.2.4', 'GEN.1.2', 'JHN.14.26']) assert.equal(voz(r, 'e'), 0, r);
});
await ok('lo que se quito y lo que se agrego a mano esta como dicen las listas', () => {
  const cada = (lista, f) => { for (const [l, c, vs, motivo] of lista) { assert.ok(motivo, l + c); for (const x of vs.split(',')) { const [a, b = a] = x.split('-').map(Number); for (let v = a; v <= b; v++) f(`${l}.${c}.${v}`); } } };
  for (const lista of [L.DIOS_SUMAR, L.DIOS_CITADO]) cada(lista, (r) => assert.equal(voz(r, 'd'), 1, r));
  cada(L.DIOS_QUITAR, (r) => assert.equal(voz(r, 'd'), 0, r));
  let n = 0;
  cada(L.ESPIRITU_LISTA, (r) => { n++; assert.equal(voz(r, 'e'), 1, r); });
  assert.equal(LIBROS.reduce((t, l) => { for (let c = 1; versosDe(l.usfm, c); c++) t += vozEnRef({ libro: l.usfm, cap: c, v1: null, v2: null }, 'e').n; return t; }, 0), n, 'el Espiritu, solo lo de su lista');
});

console.log('la cuenta de una cita');
await ok('las letras: solo d, j, e, una vez y en orden', () => {
  assert.deepEqual(['jd', 'eejx', '', null, 'dje', 7].map(vocesLimpias), ['dj', 'je', '', '', 'dje', '']);
});
await ok('varias voces se suman, y un versiculo de dos cuenta una vez', () => {
  const r = deCanonica('EXO.3.1-14');
  assert.deepEqual(vozEnRef(r, 'd'), { n: 9, de: 14 });
  assert.deepEqual(vozEnRef(r, 'dje'), { n: 9, de: 14 });
  const mt = deCanonica('MAT.3'), d = vozEnRef(mt, 'd').n, j = vozEnRef(mt, 'j').n;
  assert.ok(d >= 1 && j >= 1); assert.equal(vozEnRef(mt, 'dj').n, d + j);
  for (const l of LIBROS) for (const q of ['d', 'j', 'e']) { const todos = vozEnRef(deCanonica(`${l.usfm}.1`), 'dje'); assert.ok(todos.n <= todos.de && todos.n >= vozEnRef(deCanonica(`${l.usfm}.1`), q).n); }
});
await ok('una referencia o una voz rota: nada', () => {
  for (const x of [null, {}, { libro: 'XYZ', cap: 1 }, { libro: '__proto__', cap: 1 }, 'EXO.3.14']) assert.deepEqual(vozEnRef(x, 'd'), { n: 0, de: 0 });
  assert.deepEqual(vozEnRef(deCanonica('EXO.3.14'), ''), { n: 0, de: 0 });
  assert.deepEqual(vozEnRef(deCanonica('EXO.3.14'), 'x'), { n: 0, de: 0 });
});

console.log('marcadas a mano en el Taller');
const { limpiarMarcas } = await cargar('src/scripts/contenido/taller/marcas.js');
const { aNodos } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const { VOCES_A_MANO, MARCAS_DE_VOZ } = await cargar('src/scripts/contenido/taller/voces.js');
const C = await cargar('src/scripts/contenido/taller/colores.js');
const { ConfigPagina } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const NL = await cargar('src/scripts/contenido/taller/notasLibro.js'), N = await cargar('src/scripts/lector/notaEnPdf.js'), IL = await cargar('src/scripts/lector/indiceLector.js');
const t = (text, ...marks) => ({ type: 'text', text, marks }), M = (type) => ({ type }), cita = (r) => ({ type: 'citaBiblica', attrs: { r } });
const doc = (...content) => ({ doc: { type: 'doc', content: [{ type: 'paragraph', content }] } });
await ok('un trozo lo dice uno solo; sin atributos', () => {
  assert.deepEqual(limpiarMarcas([{ type: 'dios', attrs: { x: 1 } }, M('espiritu'), M('bold')]), [M('dios'), M('bold')]);
});
await ok('en el libro, cada uno con su clase, por dentro de lo demas', () => {
  for (const k of MARCAS_DE_VOZ) {
    let n = aNodos(doc(t('Yo soy', M('bold'), M(k))), 'pdf')[0].hijos[0];
    assert.equal(n.tag, 'strong'); n = n.hijos[0];
    assert.deepEqual([n.tag, n.clase, n.hijos], ['span', k, [{ texto: 'Yo soy' }]]);
  }
});
await ok('sus colores de siempre se leen en cualquier papel y son tres distintos; el elegido se guarda solo si se elige', () => {
  for (const papel of C.MUESTRAS) { const x = C.tonosDe(papel); for (const k of MARCAS_DE_VOZ) assert.ok(C.contraste(x[k], papel) >= 4.5 || x[k] === x.tinta, `${k} ${papel}`); }
  for (const papel of ['#ffffff', '#111111']) assert.equal(new Set(MARCAS_DE_VOZ.map((k) => C.tonosDe(papel)[k])).size, 3);
  for (const v of VOCES_A_MANO) if (v.marca !== 'jesus') for (const m of v.muestras) assert.ok(C.contraste(m, '#ffffff') >= 4.5, `${v.marca} ${m}`);
  const datos = new ConfigPagina({ dios: { color: '#5A3D8A' }, espiritu: { color: 'url(x)' } }).aDatos();
  assert.deepEqual([datos.dios, 'espiritu' in datos, 'jesus' in datos], [{ color: '#5a3d8a' }, false, false]);
  assert.equal(C.variablesDe('#ffffff', C.coloresDeVoces(new ConfigPagina(datos)))['--hoja-dios'], '#5a3d8a');
});
await ok('la cita de al lado lo dice en su enlace (`j`, `vo`), y el filtro del lector la encuentra', () => {
  const enlaces = (n, s = []) => { if (Array.isArray(n)) n.forEach((x) => enlaces(x, s)); else if (n && typeof n === 'object') { if (n.attrs && n.attrs.href) s.push(n.attrs.href); enlaces(n.hijos, s); } return s; };
  const de = (...c) => { const d = doc(...c), h = enlaces(aNodos(d, 'pdf', { idioma: 'es' })); assert.deepEqual([...NL.hrefsDeNotas([d], 'es')].sort(), [...new Set(h)].sort(), 'la cuenta del libro y el PDF, igual'); return h; };
  const nota = (h) => { const n = N.notaDeEnlace(h); return [n.j || 0, n.vo || '']; };
  const ref = t('Salmo 1:1', cita('PSA.1.1'));
  assert.deepEqual(de(t('dijo', M('dios')), ref).map(nota), [[0, 'd']]);
  assert.deepEqual(de(t('dijo', M('espiritu')), ref).map(nota), [[0, 'e']]);
  assert.deepEqual(de(t('uno', M('dios')), t('dos', M('jesus')), t('tres', M('espiritu')), ref).map(nota), [[1, 'de']]);
  const citas = IL.citasDe([{ links: de(t('dijo', M('espiritu')), ref).map((href) => ({ href })) }]);
  assert.equal(citas[0].mano, 'e');
  assert.deepEqual(['e', 'd', 'j', 'de'].map((q) => IL.filtrarCitas(citas, { q }).length), [1, 0, 0, 1]);
  const raro = (vo) => N.enlaceDeNota({ v: 1, k: 'c', r: 'PSA.1.1', vo });
  for (const x of ['ed', 'j', 'x', 1, {}, '']) assert.equal(raro(x), raro(undefined), String(x));
});

console.log('la aclaracion en los creditos');
const Cr = await cargar('src/scripts/contenido/taller/Creditos.js');
const lineas = (uso, o = {}, idioma = 'es', pagina = {}) => Cr.gruposDeCreditos({ lineas: ['jesus'], ...o }, Cr.contextoDeCreditos({ idioma, pagina }, uso)).flat().map((r) => `${r.k}: ${r.t}`);
await ok('un renglon por cada voz que el libro usa, en orden, en su color', () => {
  assert.deepEqual(lineas({}), []);
  assert.deepEqual(lineas({ jesus: true }), ['jesus: Las palabras de Jesús aparecen en rojo.']);
  assert.deepEqual(lineas({ dios: true, jesus: true, espiritu: true }), ['dios: Las palabras de Dios aparecen en este color.', 'jesus: Las palabras de Jesús aparecen en rojo.', 'espiritu: Las palabras del Espíritu Santo aparecen en este color.']);
  assert.deepEqual(lineas({ espiritu: true }, {}, 'en'), ['espiritu: The words of the Holy Spirit are printed in this color.']);
  assert.deepEqual(lineas({ dios: true, jesus: true }, { textos: { jesus: 'La mía' } }), ['dios: Las palabras de Dios aparecen en este color.', 'jesus: La mía']);
  assert.deepEqual(lineas({ dios: true }, { lineas: [] }), [], 'apagada');
  const arbol = JSON.stringify(Cr.arbolCreditos({ lineas: ['jesus'] }, Cr.contextoDeCreditos({}, { dios: true, espiritu: true })));
  assert.ok(arbol.includes('"dios"') && arbol.includes('"espiritu"'));
});
await ok('el Taller sabe cuales usa el libro, y su renglon no puede cambiar de color', () => {
  assert.deepEqual(Cr.usoBiblico([doc(t('a', M('dios')), t('b', M('espiritu')))], 'es'), { notas: false, dios: true, jesus: false, espiritu: true });
  assert.deepEqual(Cr.datosDeCreditos({ estilos: { dios: { color: '#000000', tam: '10pt' }, espiritu: { color: '#000000' } } }).estilos, { dios: { tam: '10pt' } });
});

console.log(`\n${bien} bien, ${mal} mal`);
if (mal) process.exit(1);
