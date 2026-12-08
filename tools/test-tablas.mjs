/* LAS TABLAS DEL TALLER (etapas 8 y 9 del plan 2026-12-05), sin navegador:
     node tools/test-tablas.mjs
   El modelo y sus topes (40 filas y columnas, uniones de hasta 10, medidas en mm con minimo y maximo, lineas de 0,75 a 12 pt), lo que llega
   de la base o de un pegado (todo pasa por `datos` y `limpiarContenido`: lo malo se tira, y el texto nunca), las lineas a CSS, el arbol que
   sale al PDF (encabezado repetido, `scope`, columnas que suman 100 %), la puerta de armar.js (estilos y atributos nuevos, uno por uno) y las
   ordenes del editor sobre un estado real de ProseMirror: agregar y quitar filas y columnas, unir y dividir, medidas, lineas por ambito, y un
   solo Ctrl+Z por cambio. Lo que necesita navegador (arrastrar bordes, la hoja y el PDF) esta en tools/mesa-tablas.mjs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
const imp = (r) => import(pathToFileURL(join(raiz, r)).href);
let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message.split('\n').slice(0, 6).join('\n         ')}`); }
}

const T = await imp('src/scripts/contenido/taller/tipos/tabla.js');
const { limpiarContenido, aNodos, cabeEnElCapitulo } = await imp('src/scripts/contenido/taller/TextoLibro.js');
const { bytes } = await imp('src/scripts/contenido/comun.js');
const { estiloSeguro, valorSeguro } = await imp('src/scripts/contenido/taller/armar.js');
const { ETIQUETAS_HOJA, ATRIBUTOS_HOJA, ESTILOS_HOJA, cssLibro } = await imp('src/scripts/contenido/taller/hoja.js');
const { PORTAL_TEXTOS } = await imp('src/data/portal/textos.js');
const { CASOS } = await imp('tools/pruebas-taller.mjs');

const par = (t, extra = {}) => ({ type: 'paragraph', ...extra, content: t === undefined ? undefined : [{ type: 'text', text: t }] });
const cel = (t, a = {}, tipo = 'tableCell') => ({ type: tipo, attrs: a, content: [par(t)] });
const fila = (cs, a) => ({ type: 'tableRow', ...(a ? { attrs: a } : {}), content: cs });
const tabla = (filas, a = {}) => ({ type: 'table', attrs: a, content: filas });
const limpio = (nodos) => limpiarContenido({ doc: { type: 'doc', content: nodos } });
const textos = (j) => { const t = []; const a = (n) => { if (n && typeof n.text === 'string') t.push(n.text); (n && n.content || []).forEach(a); }; a(j); return t.join('|'); };
const arbolTexto = (n, acc = []) => { if (n.texto !== undefined) acc.push(n.texto); (n.hijos || []).forEach((h) => arbolTexto(h, acc)); return acc; };
const recorrer = (n, fn) => { fn(n); (n.hijos || []).forEach((h) => recorrer(h, fn)); };

console.log('los limites y las medidas');
await ok('los topes del plan', () => {
  assert.deepEqual([T.LIMITES.filas, T.LIMITES.columnas, T.LIMITES.span], [40, 40, 10]);
  assert.ok(T.LIMITES.anchoMinMm > 0 && T.LIMITES.anchoMaxMm > T.LIMITES.anchoMinMm);
  assert.ok(T.LIMITES.lineaMinPt === 0.75 && T.LIMITES.lineaMaxPt === 12);
});
await ok('spanValido: de 1 a 10, lo que no es entero es 1', () => {
  assert.equal(T.spanValido(3), 3); assert.equal(T.spanValido(10), 10);
  assert.equal(T.spanValido(11), 10); assert.equal(T.spanValido(0), 1); assert.equal(T.spanValido(-4), 1);
  for (const raro of [1.5, NaN, Infinity, '2', null, undefined, {}, []]) assert.equal(T.spanValido(raro), 1, String(raro));
});
await ok('anchoColValido: mm entre el minimo y el maximo, un decimal', () => {
  assert.equal(T.anchoColValido(30), 30); assert.equal(T.anchoColValido(30.26), 30.3);
  assert.equal(T.anchoColValido(1), T.LIMITES.anchoMinMm); assert.equal(T.anchoColValido(9999), T.LIMITES.anchoMaxMm);
  for (const raro of [NaN, Infinity, -Infinity, '30', null, undefined, {}, []]) assert.equal(T.anchoColValido(raro), null, String(raro));
});

console.log('las lineas');
await ok('ladoLimpio: el grosor va de 0,75 en 0,75 pt (lo mas fino que dibuja el navegador), de 0,75 a 12', () => {
  assert.equal(T.ladoLimpio('0.75s'), '0.75s'); assert.equal(T.ladoLimpio('1s'), '0.75s'); assert.equal(T.ladoLimpio('1.5s'), '1.5s');
  assert.equal(T.ladoLimpio('2s'), '2.25s'); assert.equal(T.ladoLimpio('3d#C9A227'.toLowerCase()), '3d#c9a227');
  assert.equal(T.ladoLimpio('0.2s'), '0.75s', 'lo muy fino sube al minimo'); assert.equal(T.ladoLimpio('99s'), '12s');
  assert.equal(T.ladoLimpio('0s'), 'n'); assert.equal(T.ladoLimpio('n'), 'n');
  assert.equal(T.ladoLimpio('4p#112233'), '3.75p#112233');
});
await ok('ladoLimpio: lo que no es una linea es vacio (la de siempre)', () => {
  for (const raro of ['', 'x', '5', '5q', '1s#zzzzzz', '1s#12345', '1s#1234567', 'url(x)', '1s;color:red', '1s url(x)', '-1s', '1.234s', '100s', null, undefined, 4, {}, [], ['1s']]) assert.equal(T.ladoLimpio(raro), '', JSON.stringify(raro));
});
await ok('leerLado y escribirLado: ida y vuelta, y la linea de siempre es 0,75 continua', () => {
  assert.deepEqual(T.leerLado('1.5d#112233'), { g: 1.5, e: 'dashed', c: '#112233' });
  assert.deepEqual(T.leerLado(''), { g: 0.75, e: 'solid', c: '' });
  assert.deepEqual(T.leerLado('n'), { g: 0, e: 'none', c: '' });
  for (const v of ['0.75s', '1.5d', '3p#abcdef', 'n', '12s#000000']) assert.equal(T.escribirLado(T.leerLado(v)), v);
  assert.equal(T.escribirLado({ g: 2, e: 'none', c: '' }), 'n'); assert.equal(T.escribirLado({ g: 0, e: 'solid', c: '' }), 'n');
  assert.equal(T.escribirLado({ g: 1.5, e: 'solid', c: 'red' }), '1.5s', 'un color malo se va');
});
await ok('cssLado: pt, estilo y color; la linea de «ninguna» es none', () => {
  assert.equal(T.cssLado('1.5d#112233'), '1.5pt dashed #112233'); assert.equal(T.cssLado('3p'), '3pt dotted currentcolor');
  assert.equal(T.cssLado('n'), 'none'); assert.equal(T.cssLado('basura'), '0.75pt solid currentcolor');
  for (const v of ['0.75s', '1.5d#112233', '3p', 'n', '12s#ffffff']) assert.ok(estiloSeguro('--tb-t', T.cssLado(v)), v);
});

console.log('lo que se guarda: solo lo pedido, y todo por su regla');
await ok('una tabla, una fila y una celda sin nada especial no llevan ni una clave', () => {
  assert.deepEqual(T.datos('table', {}), {}); assert.deepEqual(T.datos('tableRow', {}), {}); assert.deepEqual(T.datos('tableCell', {}), {});
  assert.deepEqual(T.datos('tableHeader', { colspan: 1, rowspan: 1, colwidth: null, alinear: '', valign: 'arriba', fondo: '', pad: null, bt: '', br: '', bb: '', bl: '' }), {});
  assert.deepEqual(T.datos('table', { pad: 1.5, borde: '0.75s', descripcion: '' }), {}, 'lo de siempre no se guarda');
});
await ok('lo pedido se guarda, limpio', () => {
  assert.deepEqual(T.datos('table', { pad: 3.04, borde: '2s#112233', descripcion: '  Horarios ' }), { pad: 3, borde: '2.25s#112233', descripcion: 'Horarios' });
  assert.deepEqual(T.datos('tableRow', { alto: 12.34 }), { alto: 12.3 });
  assert.deepEqual(T.datos('tableCell', { colspan: 2, rowspan: 3, colwidth: [30, 40], alinear: 'centro', valign: 'abajo', fondo: '#EEEEEE', pad: 0, bt: 'n', bl: '3d' }),
    { colspan: 2, rowspan: 3, colwidth: [30, 40], alinear: 'centro', valign: 'abajo', fondo: '#eeeeee', pad: 0, bt: 'n', bl: '3d' });
});
await ok('lo hostil no pasa: numeros, colores, textos y claves de mas', () => {
  const m = T.datos('tableCell', { colspan: 1e9, rowspan: -5, colwidth: ['1e999', NaN, 'url(x)'], alinear: 'url(x)', valign: '"><x', fondo: 'url(javascript:x)', pad: 1e9, bt: 'expression(1)', br: '5q#zzzzzz', bb: { x: 1 }, bl: ['1s'], onclick: 'x', style: 'color:red' });
  assert.deepEqual(m, { colspan: 10, pad: 10 });
  assert.equal(T.datos('tableCell', { colspan: 2, colwidth: [30] }).colwidth, undefined, 'el largo de colwidth es el de las columnas que abarca');
  assert.deepEqual(T.datos('tableCell', { colspan: 2, colwidth: [30, 40, 50] }).colwidth, [30, 40], 'lo que sobra se corta');
  assert.equal(T.datos('table', { descripcion: 'x'.repeat(999) }).descripcion.length, T.LIMITES.descripcionMax);
  assert.deepEqual(T.datos('table', { pad: 'url(x)', borde: '9999s;x:url(y)', onclick: 'x' }), {});
  assert.equal(T.datos('tableRow', { alto: 1e9 }).alto, T.LIMITES.altoMaxMm);
  assert.deepEqual(T.datos('tableRow', { alto: NaN }), {});
  assert.deepEqual(T.datos('tableCell', JSON.parse('{"__proto__":{"fondo":"#ffffff"},"alinear":"centro"}')), { alinear: 'centro' });
  for (const raro of [null, undefined, 5, 'x', [], () => 1]) assert.deepEqual(T.datos('tableCell', raro), {});
});

console.log('la rejilla y las columnas');
await ok('rejilla: donde empieza cada celda con uniones de filas y de columnas', () => {
  const r = T.rejilla([[{ colspan: 2 }, {}], [{ rowspan: 2 }, {}, {}], [{}, {}]]);
  assert.equal(r.ancho, 3); assert.equal(r.alto, 3);
  assert.deepEqual(r.celdas.map((c) => [c.fila, c.col, c.cols, c.filas]), [[0, 0, 2, 1], [0, 2, 1, 1], [1, 0, 1, 2], [1, 1, 1, 1], [1, 2, 1, 1], [2, 1, 1, 1], [2, 2, 1, 1]]);
  assert.deepEqual(T.rejilla([]), { ancho: 0, alto: 0, celdas: [] }); assert.deepEqual(T.rejilla(null), { ancho: 0, alto: 0, celdas: [] });
});
await ok('anchosDeColumnas: cada celda dice el de sus columnas; el que nadie dice es el de siempre; todo entre el minimo y el maximo', () => {
  const f = [[{ colwidth: [20] }, { colspan: 2, colwidth: [40, 50] }], [{}, {}, {}]];
  assert.deepEqual(T.anchosDeColumnas(f), [20, 40, 50]);
  assert.deepEqual(T.anchosDeColumnas([[{}, {}]]), [T.LIMITES.anchoDefectoMm, T.LIMITES.anchoDefectoMm]);
  assert.deepEqual(T.anchosDeColumnas([[{ colwidth: [1] }, { colwidth: [9999] }]]), [T.LIMITES.anchoMinMm, T.LIMITES.anchoMaxMm]);
});
await ok('hayEncabezado: toda la primera fila es de encabezado', () => {
  assert.equal(T.hayEncabezado([fila([cel('a', {}, 'tableHeader'), cel('b', {}, 'tableHeader')])]), true);
  assert.equal(T.hayEncabezado([fila([cel('a', {}, 'tableHeader'), cel('b')])]), false);
  assert.equal(T.hayEncabezado([]), false); assert.equal(T.hayEncabezado(null), false); assert.equal(T.hayEncabezado([fila([])]), false);
});

console.log('limpiarContenido: la forma de una tabla');
const base = () => tabla([fila([cel('A', {}, 'tableHeader'), cel('B', { colspan: 2, colwidth: [30, 40] }, 'tableHeader')]), fila([cel('1', { rowspan: 2 }), cel('2'), cel('3')]), fila([cel('4')])]);
await ok('una fila corta se llena y una columna cubierta por una union no se llena', () => {
  const t = limpio([base()]).contenido.doc.content[0], g = T.rejilla(t.content.map((f) => f.content.map((c) => c.attrs)));
  assert.equal(g.ancho, 3);
  assert.deepEqual(t.content.map((f) => f.content.length), [2, 3, 2], 'la tercera fila: el hueco de la union de arriba no lleva celda, y se llena lo que falta al final');
  assert.equal(textos(t), 'A|B|1|2|3|4');
  for (const f of t.content) for (const c of f.content) assert.ok(c.content.length >= 1 && c.content.every((x) => x.type === 'paragraph'));
});
await ok('el encabezado no baja a la fila de abajo, y la fila de encabezado llena con celdas de encabezado', () => {
  const t = limpio([tabla([fila([cel('A', { rowspan: 2 }, 'tableHeader'), cel('B', {}, 'tableHeader'), cel('C', {}, 'tableHeader')]), fila([cel('1'), cel('2')]), fila([cel('3')])])]).contenido.doc.content[0];
  assert.equal(t.content[0].content[0].type, 'tableCell', 'una celda del encabezado que baja pasa a ser normal: la fila de abajo no se corre'); assert.equal(t.content[0].content[0].attrs.rowspan, 2);
  const corta = limpio([tabla([fila([cel('A', {}, 'tableHeader'), cel('B', {}, 'tableHeader'), cel('C', {}, 'tableHeader')]), fila([cel('1'), cel('2'), cel('3')])])]).contenido.doc.content[0];
  assert.deepEqual(corta.content[0].content.map((c) => c.type), ['tableHeader', 'tableHeader', 'tableHeader']);
});
await ok('una union que se sale de la tabla se acota; una celda que pisaria otra se acota', () => {
  const t = limpio([tabla([fila([cel('a', { rowspan: 10 }), cel('b')]), fila([cel('c', { colspan: 5 })])])]).contenido.doc.content[0];
  assert.equal(t.content[0].content[0].attrs.rowspan, 2, 'no pasa de la ultima fila');
  assert.equal(t.content[1].content[0].attrs.colspan, 5, 'la primera columna es de la union de arriba: la celda empieza en la segunda y ensancha la tabla');
  const g = T.rejilla(t.content.map((f) => f.content.map((c) => c.attrs)));
  assert.equal(g.ancho, 6); assert.deepEqual(t.content.map((f) => f.content.length), [6, 1], 'la primera fila se llena hasta las seis columnas');
});
await ok('mas de 40 filas o 40 columnas: se corta y se cuenta; las palabras de lo que sobra se cuentan como descartadas', () => {
  const muchas = limpio([tabla(Array.from({ length: 60 }, (_, i) => fila([cel(`f${i}`)])))]);
  assert.equal(muchas.contenido.doc.content[0].content.length, 40); assert.ok(muchas.descartados >= 20);
  const anchas = limpio([tabla([fila(Array.from({ length: 60 }, (_, i) => cel(`c${i}`)))])]);
  assert.equal(anchas.contenido.doc.content[0].content[0].content.length, 40); assert.ok(anchas.descartados >= 20);
  const g = T.rejilla(limpio([tabla([fila([cel('a', { colspan: 9 }), cel('b', { colspan: 9 }), cel('c', { colspan: 9 }), cel('d', { colspan: 9 }), cel('e', { colspan: 9 })])])]).contenido.doc.content[0].content.map((f) => f.content.map((c) => c.attrs)));
  assert.ok(g.ancho <= 40);
});
await ok('lo que no es de la forma se envuelve: el texto nunca se pierde', () => {
  const t = limpio([tabla([{ type: 'paragraph', content: [{ type: 'text', text: 'suelto en la tabla' }] }, fila([{ type: 'paragraph', content: [{ type: 'text', text: 'suelto en la fila' }] }, cel('ok')])])]);
  const x = t.contenido.doc.content[0];
  assert.ok(x.content.every((f) => f.type === 'tableRow' && f.content.every((c) => c.type === 'tableCell')));
  assert.ok(textos(x).includes('suelto en la tabla') && textos(x).includes('suelto en la fila') && textos(x).includes('ok'));
});
await ok('una tabla sin filas, y una fila o celda sueltas fuera de una tabla', () => {
  const v = limpio([{ type: 'table' }]).contenido.doc.content[0];
  assert.equal(v.content.length, 1); assert.equal(v.content[0].content.length, 1);
  const fuera = limpio([fila([cel('de una fila')]), cel('de una celda', {}, 'tableHeader')]).contenido.doc.content;
  assert.ok(fuera.every((n) => n.type === 'paragraph'), fuera.map((n) => n.type).join()); assert.equal(textos({ content: fuera }), 'de una fila|de una celda');
});
await ok('dentro de una celda: parrafos, listas, imagenes y botones; lo demas queda como texto', () => {
  const dentro = limpio([tabla([fila([{ type: 'tableCell', content: [
    par('p'), { type: 'bulletList', content: [{ type: 'listItem', content: [par('li')] }] },
    { type: 'imagen', attrs: { ruta: 'taller/o/img/a.webp', alt: 'A' } }, { type: 'boton', attrs: { texto: 'Ir', accion: 'enlace', enlace: 'https://fraterni.co/x', suelto: { dx: 4, dy: 4, rot: 0 } } },
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'titulo' }] }, { type: 'blockquote', content: [par('cita')] },
    { type: 'subetapa', attrs: { texto: 'sub' } }, { type: 'table', content: [fila([cel('anidada')])] }, { type: 'paginaLibre', attrs: { objetos: [] } }
  ] }])])]).contenido.doc.content[0].content[0].content[0].content;
  assert.deepEqual(dentro.map((n) => n.type), ['paragraph', 'bulletList', 'imagen', 'boton', 'paragraph', 'paragraph', 'paragraph', 'paragraph']);
  assert.equal(dentro[3].attrs.suelto, null, 'un boton de una celda va en su linea');
  assert.equal(textos({ content: dentro }), 'p|li|titulo|cita|sub|anidada', 'ni una palabra perdida (la pagina libre no trae texto)');
});
await ok('una tabla no entra en columnas (queda su texto) pero si vive arriba', () => {
  const t = limpio([{ type: 'columnas', attrs: { anchos: [1, 1] }, content: [{ type: 'columna', content: [tabla([fila([cel('en columna')])])] }, { type: 'columna', content: [par('b')] }] }]).contenido.doc.content[0];
  assert.equal(textos(t), 'en columna|b');
});
await ok('los casos de pruebas-taller (bueno y hostil) salen limpios, y salen al PDF y al libro', () => {
  assert.ok(CASOS.tabla && CASOS.tabla.bueno.length && CASOS.tabla.hostil.length);
  for (const c of [...CASOS.tabla.bueno, ...CASOS.tabla.hostil]) {
    const l = limpio([c]);
    assert.ok(l.contenido.doc.content.length >= 1);
    for (const salida of ['pdf', 'web']) assert.ok(Array.isArray(aNodos(l.contenido, salida)));
    const g = (n) => n.type === 'table' ? T.rejilla(n.content.map((f) => f.content.map((x) => x.attrs))) : null;
    for (const n of l.contenido.doc.content) { const r = g(n); if (r) { assert.ok(r.ancho <= 40 && r.alto <= 40); assert.ok(n.content.length <= 40); } }
  }
  /* lo bueno no pierde nada */
  const b = limpio(CASOS.tabla.bueno).contenido.doc.content[0];
  assert.deepEqual(b.attrs, { pad: 2, borde: '1.5s#112233', descripcion: 'Horarios' });
  assert.equal(b.content[0].attrs.alto, 12);
  assert.equal(b.content[1].content[0].attrs.bt, 'n'); assert.equal(b.content[1].content[0].attrs.br, '2.25d'); assert.equal(b.content[1].content[0].attrs.bl, '0.75p#ff0000');
});
await ok('limpiar dos veces da lo mismo (lo que se guarda y se vuelve a abrir no cambia)', () => {
  for (const c of [...CASOS.tabla.bueno, ...CASOS.tabla.hostil, base()]) {
    const a = limpio([c]).contenido, b = limpiarContenido(a).contenido;
    assert.deepEqual(b, a);
  }
});

console.log('el arbol que sale al PDF y al libro');
const salida = (n, s = 'pdf') => aNodos(limpio([n]).contenido, s)[0];
await ok('la forma: colgroup que suma 100 %, thead con la fila de encabezado, tbody con lo demas', () => {
  const x = salida(base()), nombres = x.hijos.map((h) => h.tag);
  assert.deepEqual(nombres, ['colgroup', 'thead', 'tbody']);
  const cols = x.hijos[0].hijos.map((c) => parseFloat(c.estilo.width));
  assert.equal(cols.length, 3); assert.ok(Math.abs(cols.reduce((s, v) => s + v, 0) - 100) < 0.01);
  assert.equal(x.hijos[1].hijos.length, 1); assert.equal(x.hijos[2].hijos.length, 2);
  assert.deepEqual(x.hijos[1].hijos[0].hijos.map((c) => c.tag), ['th', 'th']);
  assert.equal(x.clase, 'tabla'); assert.equal(x.estilo.width, 'min(100mm, 100%)', 'tres columnas: 30 + 30 + 40');
});
await ok('scope en los th: col en la fila de encabezado, row en una columna de encabezado', () => {
  const x = salida(base());
  assert.ok(x.hijos[1].hijos[0].hijos.every((c) => c.attrs.scope === 'col'));
  const columna = salida(tabla([fila([cel('A', {}, 'tableHeader'), cel('x')]), fila([cel('B', {}, 'tableHeader'), cel('y')])]));
  assert.deepEqual(columna.hijos.map((h) => h.tag), ['colgroup', 'tbody'], 'sin fila de encabezado no hay thead');
  const ths = []; recorrer(columna, (n) => { if (n.tag === 'th') ths.push(n.attrs.scope); });
  assert.deepEqual(ths, ['col', 'row'], 'una celda de encabezado de la primera fila titula su columna, aunque no haya fila de encabezado');
});
await ok('colspan y rowspan salen como atributos, las lineas de afuera como clases y las de adentro como variables', () => {
  const x = salida(tabla([fila([cel('a', { colspan: 2, bb: '3s#112233' }), cel('b')]), fila([cel('c'), cel('d', { rowspan: 1, br: 'n', bt: '1.5d' }), cel('e')])]));
  const tds = []; recorrer(x, (n) => { if (n.tag === 'td' || n.tag === 'th') tds.push(n); });
  assert.equal(tds[0].attrs.colspan, '2'); assert.equal(tds[0].estilo['--tb-b'], '3pt solid #112233');
  assert.ok(tds[0].clase.includes('tb-c0') && tds[0].clase.includes('tb-r0')); assert.ok(tds[1].clase.includes('tb-r0') && !tds[1].clase.includes('tb-c0'));
  assert.ok(tds[2].clase === 'tb-c0'); assert.equal(tds[3].clase, ''); assert.equal(tds[3].estilo['--tb-r'], 'none'); assert.equal(tds[3].estilo['--tb-t'], '1.5pt dashed currentcolor');
});
await ok('fila con alto, relleno y linea de siempre de la tabla, alineacion, vertical y fondo', () => {
  const x = salida(tabla([fila([cel('a', { alinear: 'derecha', valign: 'centro', fondo: '#ffeeaa', pad: 4 })], { alto: 15 })], { pad: 2.5, borde: '1.5d#334455', descripcion: 'Una tabla' }));
  assert.equal(x.estilo['--tb-p'], '2.5mm'); assert.equal(x.estilo['--tb-d'], '1.5pt dashed #334455'); assert.equal(x.attrs['aria-label'], undefined, 'el nombre va en un <caption>'); assert.equal(x.hijos[0].tag, 'caption'); assert.equal(x.hijos[0].hijos[0].texto, 'Una tabla');
  const tr = x.hijos[2].hijos[0], td = tr.hijos[0];
  assert.equal(tr.estilo.height, '15mm');
  assert.deepEqual(td.estilo, { 'text-align': 'right', 'vertical-align': 'middle', 'background-color': '#ffeeaa', '--tb-p': '4mm' }, 'el relleno propio es la variable de la tabla, puesta en la celda');
});
await ok('una nota (cita o definicion) dentro de una celda sale como enlace /nota/', () => {
  const nota = { type: 'text', text: 'amor', marks: [{ type: 'definicion', attrs: { t: 'Ahavá', d: 'Amor que decide.' } }] };
  const x = salida(tabla([fila([{ type: 'tableCell', content: [{ type: 'paragraph', content: [nota] }] }])]), 'pdf');
  const enlaces = []; recorrer(x, (n) => { if (n.tag === 'a') enlaces.push(n); });
  assert.equal(enlaces.length, 1); assert.ok(enlaces[0].attrs.href.includes('/nota/'), enlaces[0].attrs.href); assert.ok(valorSeguro('a', 'href', enlaces[0].attrs.href));
});
await ok('tabla de una sola fila de encabezado: solo thead', () => {
  const x = salida(tabla([fila([cel('a', {}, 'tableHeader')])]));
  assert.deepEqual(x.hijos.map((h) => h.tag), ['colgroup', 'thead']);
});
await ok('una imagen en una celda sale con su direccion (data:) y cabe en la celda (porcentaje de la celda)', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const t = limpio([tabla([fila([{ type: 'tableCell', content: [{ type: 'imagen', attrs: { ruta: 'taller/o/img/a.png', alt: 'Icono', anchoPct: 40 } }] }])])]).contenido;
  const x = aNodos(t, 'pdf', { imagenes: { 'taller/o/img/a.png': png } })[0], f = [];
  recorrer(x, (n) => { if (n.tag === 'figure') f.push(n); });
  assert.equal(f.length, 1); assert.equal(f[0].estilo.width, '40%'); assert.equal(f[0].hijos[0].attrs.src, png);
});
await ok('todo lo que sale pasa la puerta de armar: etiquetas, atributos y estilos de las listas, valor por valor', () => {
  const todos = [...CASOS.tabla.bueno, ...CASOS.tabla.hostil, base()];
  let vistos = 0;
  for (const c of todos) {
    for (const nodo of aNodos(limpio([c]).contenido, 'pdf', { imagenes: {} })) {
      recorrer(nodo, (n) => {
        if (n.texto !== undefined) return;
        vistos++;
        assert.ok(ETIQUETAS_HOJA.has(n.tag), `etiqueta ${n.tag}`);
        for (const [k, v] of Object.entries(n.attrs || {})) assert.ok(ATRIBUTOS_HOJA.has(k) && valorSeguro(n.tag, k, v), `atributo ${n.tag} ${k}=${v}`);
        for (const [k, v] of Object.entries(n.estilo || {})) assert.ok(ESTILOS_HOJA.has(k) && estiloSeguro(k, v), `estilo ${k}: ${v}`);
      });
    }
  }
  assert.ok(vistos > 100);
});
await ok('la puerta de armar: los valores nuevos pasan y lo hostil no', () => {
  for (const [k, v] of [['width', 'min(100mm, 100%)'], ['width', 'min(37.5mm, 100%)'], ['width', '30%'], ['vertical-align', 'middle'], ['--tb-p', '1.5mm'], ['--tb-p', '10mm'], ['--tb-p', '0mm'],
    ['--tb-t', '0.75pt solid currentcolor'], ['--tb-r', '12pt dotted #abcdef'], ['--tb-d', 'none'], ['--tb-l', '2.25pt dashed #000000']]) assert.ok(estiloSeguro(k, v), `${k}: ${v}`);
  for (const [k, v] of [['width', 'min(100mm, 100%);background:red'], ['width', 'min(100mm, 100%) url(x)'], ['width', 'min(1e9mm, 100%)'], ['width', 'min(100px, 100%)'], ['width', 'calc(100% - 1px)'],
    ['vertical-align', 'sub'], ['vertical-align', 'url(x)'], ['padding', '1.5mm'], ['padding', '11mm'], ['padding', 'url(x)'], ['--tb-p', '11mm'], ['--tb-p', '1mm 2mm'], ['--tb-p', '1px'], ['--tb-p', 'url(x)'],
    ['--tb-t', '13pt solid #000000'], ['--tb-t', '0pt solid #000000'], ['--tb-t', '1pt double #000000'], ['--tb-t', '1pt solid red'], ['--tb-t', '1pt solid url(x)'], ['--tb-t', '1pt solid #000000; x:y'],
    ['--tb-t', 'var(--x)'], ['--tb-d', '1pt solid var(--c)'], ['--tb-z', 'none'], ['border', '1px solid red'], ['background-image', 'url(x)'], ['position', 'fixed']]) assert.ok(!estiloSeguro(k, v), `${k}: ${v}`);
  assert.ok(valorSeguro('td', 'colspan', '2') && valorSeguro('th', 'rowspan', '10') && valorSeguro('th', 'scope', 'col') && valorSeguro('th', 'scope', 'row'));
  assert.ok(!valorSeguro('td', 'colspan', '11') && !valorSeguro('td', 'colspan', '0') && !valorSeguro('td', 'colspan', '1e3') && !valorSeguro('div', 'colspan', '2') && !valorSeguro('td', 'scope', 'col') && !valorSeguro('th', 'scope', 'x"y'));
  for (const t of ['table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tr', 'th', 'td']) assert.ok(ETIQUETAS_HOJA.has(t), t);
  for (const t of ['tfoot', 'script', 'style', 'iframe', 'object', 'form']) assert.ok(!ETIQUETAS_HOJA.has(t), t);
});
await ok('padding sigue fuera de lo permitido (el relleno propio es la variable --tb-p) y las variables nuevas estan', () => {
  assert.ok(!ESTILOS_HOJA.has('padding') && !ESTILOS_HOJA.has('border') && !ESTILOS_HOJA.has('position'));
  for (const k of ['--tb-t', '--tb-r', '--tb-b', '--tb-l', '--tb-d', '--tb-p', 'vertical-align', 'width']) assert.ok(ESTILOS_HOJA.has(k), k);
});
await ok('el CSS de las tablas va antes de las letras: los renglones y el resaltado siguen al final del css del libro', () => {
  const css = cssLibro({});
  const i = css.indexOf(T.CSS_TABLA);
  assert.ok(i > css.indexOf('.libro .imagen img { max-height'), 'despues del css de la imagen');
  assert.ok(i + T.CSS_TABLA.length < css.trimEnd().length, 'y todavia queda css despues (las letras, los renglones y el resaltado se agregan al final)');
});
await ok('una tabla de 40 × 40 con texto cabe en el capitulo (3 MB, 50.000 nodos) y se guarda sin perder una celda', () => {
  const grande = tabla(Array.from({ length: 40 }, (_, r) => fila(Array.from({ length: 40 }, (_, c) => cel(`Texto de la celda ${r}-${c}`, { colwidth: [4], bt: '1.5s#112233', fondo: '#eeeeee', alinear: 'centro' }, r === 0 ? 'tableHeader' : 'tableCell')))));
  const l = limpio([grande]);
  assert.equal(l.descartados, 0); assert.ok(l.nodos <= 6000, String(l.nodos)); assert.ok(cabeEnElCapitulo(l), 'cabe');
  assert.ok(bytes(l.contenido) < 800000, `pesa ${bytes(l.contenido)}`);
  assert.equal(T.rejilla(l.contenido.doc.content[0].content.map((f) => f.content.map((c) => c.attrs))).celdas.length, 1600);
});
await ok('el CSS del libro lleva el de las tablas, sin url() ni var() de afuera, y las lineas no son border de la celda', () => {
  const css = cssLibro({});
  assert.ok(css.includes('.libro .tabla') && css.includes('break-inside: avoid'));
  assert.ok(!/url\s*\(|@import|!important/.test(T.CSS_TABLA));
  assert.ok(/td::after[\s\S]*position: absolute/.test(T.CSS_TABLA), 'la linea va en una capa que no ocupa sitio');
  for (const [, sel, cuerpo] of T.CSS_TABLA.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (!sel.includes('::after') && /\.tabla/.test(sel)) assert.ok(!/(^|[;\s])border(-top|-right|-bottom|-left)?(-width|-style|-color)?\s*:/.test(cuerpo), `${sel.trim()} lleva border`);
  assert.ok(/table-layout: fixed/.test(T.CSS_TABLA) && /border-spacing: 0/.test(T.CSS_TABLA));
});

console.log('el editor: ordenes sobre un estado real');
const { getSchema } = await imp('node_modules/@tiptap/core/dist/index.js');
const SK = (await imp('node_modules/@tiptap/starter-kit/dist/index.js')).default;
const { tablas, ajustesDeAncho, tablaExcede, anchosDeNodo, Topes, revisarTablas } = await imp('src/scripts/portal/panel/dev/taller/nodos/tabla.js');
const { Imagen } = await imp('src/scripts/portal/panel/dev/taller/nodos/imagen.js');
const { Boton } = await imp('src/scripts/portal/panel/dev/taller/nodos/boton.js');
const { Columna, Columnas } = await imp('src/scripts/portal/panel/dev/taller/nodos/columnas.js');
const { svgPeligroso } = await imp('src/scripts/portal/panel/dev/taller/SvgAImagen.js');
const { estiloInterno } = await imp('src/scripts/portal/panel/dev/taller/pegado.js');
const { EditorState, TextSelection } = await imp('node_modules/@tiptap/pm/dist/state/index.js');
const { tableEditing, CellSelection, addRowAfter, addRowBefore, addColumnAfter, addColumnBefore, deleteRow, deleteColumn, mergeCells, splitCell, toggleHeader, TableMap } = await imp('node_modules/@tiptap/pm/dist/tables/index.js');
const { history, undo, redo } = await imp('node_modules/@tiptap/pm/dist/history/index.js');
const Op = await imp('src/scripts/portal/panel/dev/taller/OperacionesTabla.js');
const esquema = getSchema([SK.configure({ heading: { levels: [1, 2, 3] } }), Imagen, Boton, Columna, Columnas, ...tablas(null)]);
const estadoDe = (json) => EditorState.create({ doc: esquema.nodeFromJSON({ type: 'doc', content: json }), plugins: [history(), tableEditing()] });
const aplicar = (e, tr) => { assert.ok(tr, 'la orden no hizo nada'); return e.apply(tr); };
const orden = (e, cmd) => { let nuevo = null; const hecho = cmd(e, (tr) => { nuevo = e.apply(tr); }); return { hecho, estado: nuevo || e }; };
const primeraTabla = (e) => { let t = null; e.doc.descendants((n, p) => { if (!t && n.type.name === 'table') t = { n, p }; return !t; }); return t; };
const enCelda = (e, fila, col) => {
  const t = primeraTabla(e), mapa = TableMap.get(t.n), pos = t.p + 1 + mapa.map[fila * mapa.width + col] + 2;
  return e.apply(e.tr.setSelection(TextSelection.create(e.doc, pos)));
};
const elegir = (e, f0, c0, f1, c1) => {
  const t = Op.tablaEn(enCelda(e, 0, 0)), a = t.inicio + t.mapa.map[f0 * t.mapa.width + c0], b = t.inicio + t.mapa.map[f1 * t.mapa.width + c1];
  return e.apply(e.tr.setSelection(CellSelection.create(e.doc, a, b)));
};
const cuadro = (f, c) => tabla(Array.from({ length: f }, (_, r) => fila(Array.from({ length: c }, (_, k) => ({ type: r === 0 ? 'tableHeader' : 'tableCell', attrs: { colwidth: [30] }, content: [{ type: 'paragraph', content: [{ type: 'text', text: `${r}${k}` }] }] })))));
const forma = (e) => { const t = Op.tablaEn(enCelda(e, 0, 0)); return { f: t.mapa.height, c: t.mapa.width }; };

await ok('el esquema trae tabla, fila, celda y encabezado, y la celda acepta parrafos, listas, imagenes y botones', () => {
  for (const n of ['table', 'tableRow', 'tableCell', 'tableHeader']) assert.ok(esquema.nodes[n], n);
  const e = estadoDe([cuadro(2, 2)]);
  assert.equal(forma(e).f, 2);
  assert.ok(esquema.nodes.tableCell.contentMatch.matchType(esquema.nodes.imagen) && esquema.nodes.tableCell.contentMatch.matchType(esquema.nodes.boton) && esquema.nodes.tableCell.contentMatch.matchType(esquema.nodes.bulletList));
  assert.ok(!esquema.nodes.tableCell.contentMatch.matchType(esquema.nodes.table) && !esquema.nodes.tableCell.contentMatch.matchType(esquema.nodes.heading), 'ni tablas dentro de tablas ni titulos');
});
await ok('agregar una fila y una columna, antes y despues', () => {
  let e = estadoDe([cuadro(3, 3)]);
  e = orden(enCelda(e, 1, 1), addRowAfter).estado; assert.deepEqual(forma(e), { f: 4, c: 3 });
  e = orden(enCelda(e, 0, 0), addRowBefore).estado; assert.deepEqual(forma(e), { f: 5, c: 3 });
  e = orden(enCelda(e, 2, 2), addColumnAfter).estado; assert.deepEqual(forma(e), { f: 5, c: 4 });
  e = orden(enCelda(e, 2, 0), addColumnBefore).estado; assert.deepEqual(forma(e), { f: 5, c: 5 });
});
await ok('quitar una fila y una columna', () => {
  let e = estadoDe([cuadro(3, 3)]);
  e = orden(enCelda(e, 1, 1), deleteRow).estado; assert.deepEqual(forma(e), { f: 2, c: 3 });
  e = orden(enCelda(e, 1, 1), deleteColumn).estado; assert.deepEqual(forma(e), { f: 2, c: 2 });
});
await ok('unir celdas (filas y columnas), el texto de las unidas se junta, y dividir', () => {
  let e = estadoDe([cuadro(3, 3)]);
  e = elegir(e, 1, 0, 2, 1);
  const r = orden(e, mergeCells); assert.ok(r.hecho); e = r.estado;
  const t = Op.tablaEn(enCelda(e, 1, 0)), celda = t.nodo.nodeAt(t.mapa.map[1 * 3]);
  assert.deepEqual([celda.attrs.colspan, celda.attrs.rowspan], [2, 2]); assert.deepEqual(celda.attrs.colwidth, [30, 30]);
  assert.ok(['10', '11', '20', '21'].every((x) => celda.textContent.includes(x)), celda.textContent);
  const d = orden(enCelda(e, 1, 0), splitCell); assert.ok(d.hecho);
  assert.equal(Op.tablaEn(enCelda(d.estado, 0, 0)).nodo.nodeAt(Op.tablaEn(enCelda(d.estado, 0, 0)).mapa.map[3]).attrs.colspan, 1);
});
await ok('unir una celda sola, o dos que no hacen un rectangulo, no hace nada', () => {
  const e = estadoDe([cuadro(3, 3)]);
  assert.equal(orden(enCelda(e, 1, 1), mergeCells).hecho, false);
  assert.equal(orden(enCelda(e, 1, 1), splitCell).hecho, false, 'dividir una celda que no esta unida tampoco');
});
await ok('la fila de encabezado se prende y se apaga', () => {
  let e = estadoDe([cuadro(2, 2)]);
  const t0 = () => Op.tablaEn(enCelda(e, 0, 0)).nodo.child(0).child(0).type.name;
  assert.equal(t0(), 'tableHeader');
  e = orden(enCelda(e, 0, 0), toggleHeader('row')).estado; assert.equal(t0(), 'tableCell');
  e = orden(enCelda(e, 0, 0), toggleHeader('row')).estado; assert.equal(t0(), 'tableHeader');
});
await ok('el ancho de una columna: la columna nueva recibe el de siempre y cada celda lo dice', () => {
  let e = estadoDe([cuadro(2, 2)]);
  e = orden(enCelda(e, 1, 1), addColumnAfter).estado;
  assert.ok(ajustesDeAncho(e.doc).length > 0, 'la columna nueva no tiene medida en sus celdas');
  const tr = e.tr; for (const c of ajustesDeAncho(e.doc)) tr.setNodeMarkup(c.pos, null, c.attrs);
  e = e.apply(tr);
  const t = Op.tablaEn(enCelda(e, 0, 0));
  assert.deepEqual(anchosDeNodo(t.nodo), [30, 30, T.LIMITES.anchoDefectoMm]);
  assert.equal(ajustesDeAncho(e.doc).length, 0, 'ya esta: no se vuelve a tocar');
});
await ok('fijarAnchoColumnas: una o varias columnas, acotado, en UNA transaccion y un solo Ctrl+Z', () => {
  let e = estadoDe([cuadro(3, 3)]);
  const antes = JSON.stringify(e.doc.toJSON());
  const t = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.fijarAnchoColumnas(e, t, [1], 55.55));
  assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(e, 0, 0)).nodo), [30, 55.6, 30]);
  assert.equal(Op.fijarAnchoColumnas(e, Op.tablaEn(enCelda(e, 0, 0)), [1], NaN), null); assert.equal(Op.fijarAnchoColumnas(e, Op.tablaEn(enCelda(e, 0, 0)), [], 30), null);
  const u = orden(e, undo).estado; assert.equal(JSON.stringify(u.doc.toJSON()), antes, 'un solo Ctrl+Z lo deshace todo');
  const r = orden(u, redo).estado; assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(r, 0, 0)).nodo), [30, 55.6, 30]);
  const chico = aplicar(e, Op.fijarAnchoColumnas(e, Op.tablaEn(enCelda(e, 0, 0)), [0, 2], 1));
  assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(chico, 0, 0)).nodo), [T.LIMITES.anchoMinMm, 55.6, T.LIMITES.anchoMinMm]);
});
await ok('el ancho de una columna unida se reparte: cada celda dice el de las que abarca', () => {
  let e = estadoDe([cuadro(3, 3)]);
  e = orden(elegir(e, 1, 0, 1, 1), mergeCells).estado;
  const t = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.fijarAnchoColumnas(e, t, [1], 45));
  const u = Op.tablaEn(enCelda(e, 0, 0)), unida = u.nodo.nodeAt(u.mapa.map[3]);
  assert.deepEqual(unida.attrs.colwidth, [30, 45]); assert.deepEqual(anchosDeNodo(u.nodo), [30, 45, 30]);
});
await ok('el alto minimo de una fila: mm, 0 lo quita, y un solo Ctrl+Z', () => {
  let e = estadoDe([cuadro(3, 2)]);
  const t = Op.tablaEn(enCelda(e, 0, 0)), antes = JSON.stringify(e.doc.toJSON());
  e = aplicar(e, Op.fijarAltoFila(e, t, 1, 14.44));
  assert.equal(Op.tablaEn(enCelda(e, 0, 0)).nodo.child(1).attrs.alto, 14.4);
  e = aplicar(e, Op.fijarAltoFila(e, Op.tablaEn(enCelda(e, 0, 0)), 1, 0)); assert.equal(Op.tablaEn(enCelda(e, 0, 0)).nodo.child(1).attrs.alto, null);
  assert.equal(Op.fijarAltoFila(e, Op.tablaEn(enCelda(e, 0, 0)), 9, 5), null); assert.equal(Op.fijarAltoFila(e, Op.tablaEn(enCelda(e, 0, 0)), 0, NaN), null);
  assert.equal(JSON.stringify(orden(orden(e, undo).estado, undo).estado.doc.toJSON()), antes);
  assert.equal(Op.tablaEn(enCelda(aplicar(e, Op.fijarAltoFila(e, Op.tablaEn(enCelda(e, 0, 0)), 0, 99999)), 0, 0)).nodo.child(0).attrs.alto, T.LIMITES.altoMaxMm);
});
await ok('las celdas elegidas: alineacion, fondo y relleno de todas a la vez', () => {
  let e = elegir(estadoDe([cuadro(3, 3)]), 1, 1, 2, 2);
  const t = Op.tablaEn(e), r = Op.rectElegido(e, t);
  assert.deepEqual(r, { left: 1, top: 1, right: 3, bottom: 3 });
  e = aplicar(e, Op.ponerEnCeldas(e, t, r, { fondo: '#ffeeaa', alinear: 'centro' }));
  const u = Op.tablaEn(e), con = Op.celdasDe(u).filter((c) => c.nodo.attrs.fondo === '#ffeeaa');
  assert.equal(con.length, 4); assert.ok(con.every((c) => c.left >= 1 && c.top >= 1));
  assert.equal(Op.rectElegido(enCelda(e, 2, 0), Op.tablaEn(enCelda(e, 2, 0))).left, 0, 'el cursor en una celda: esa celda');
});
await ok('lineas: contorno de toda la tabla; escribe las dos caras de cada borde compartido', () => {
  let e = estadoDe([cuadro(3, 3)]);
  const t = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.aplicarLinea(e, t, Op.rectDeTabla(t), 'contorno', { g: 3, e: 'solid', c: '#112233' }));
  const u = Op.tablaEn(enCelda(e, 0, 0)), cs = Op.celdasDe(u), por = (f, c) => cs.find((x) => x.top === f && x.left === c).nodo.attrs;
  assert.equal(por(0, 0).bt, '3s#112233'); assert.equal(por(0, 0).bl, '3s#112233'); assert.equal(por(0, 0).bb, ''); assert.equal(por(0, 0).br, '');
  assert.equal(por(2, 2).bb, '3s#112233'); assert.equal(por(2, 2).br, '3s#112233'); assert.equal(por(1, 1).bt, ''); assert.equal(por(1, 1).bl, '');
});
await ok('lineas: horizontales y verticales de adentro (y su lado de la celda vecina)', () => {
  let e = estadoDe([cuadro(3, 3)]);
  const t = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.aplicarLinea(e, t, Op.rectDeTabla(t), 'h', { g: 1.5, e: 'dashed', c: '' }));
  const cs = Op.celdasDe(Op.tablaEn(enCelda(e, 0, 0))), por = (f, c) => cs.find((x) => x.top === f && x.left === c).nodo.attrs;
  assert.equal(por(0, 1).bb, '1.5d'); assert.equal(por(1, 1).bt, '1.5d'); assert.equal(por(1, 1).bb, '1.5d'); assert.equal(por(2, 1).bt, '1.5d');
  assert.equal(por(0, 1).bt, '', 'el borde de arriba de la tabla no es de adentro'); assert.equal(por(1, 1).br, '', 'ni las verticales');
  const t2 = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.aplicarLinea(e, t2, Op.rectDeTabla(t2), 'v', 'n'));
  const c2 = Op.celdasDe(Op.tablaEn(enCelda(e, 0, 0))), p2 = (f, c) => c2.find((x) => x.top === f && x.left === c).nodo.attrs;
  assert.equal(p2(1, 0).br, 'n'); assert.equal(p2(1, 1).bl, 'n'); assert.equal(p2(1, 2).bl, 'n'); assert.equal(p2(1, 2).br, '');
});
await ok('lineas: un lado de las celdas elegidas, y el contorno de lo elegido; las celdas de afuera no se tocan', () => {
  let e = elegir(estadoDe([cuadro(4, 4)]), 1, 1, 2, 2);
  const t = Op.tablaEn(e), r = Op.rectElegido(e, t);
  e = aplicar(e, Op.aplicarLinea(e, t, r, 'contorno', '2.25s#ff0000'));
  const cs = Op.celdasDe(Op.tablaEn(e)), por = (f, c) => cs.find((x) => x.top === f && x.left === c).nodo.attrs;
  assert.equal(por(1, 1).bt, '2.25s#ff0000'); assert.equal(por(0, 1).bb, '2.25s#ff0000', 'el lado de la celda de arriba'); assert.equal(por(1, 0).br, '2.25s#ff0000'); assert.equal(por(2, 3).bl, '2.25s#ff0000');
  assert.equal(por(1, 1).br, '', 'lo de adentro de lo elegido no entra en el contorno'); assert.equal(por(0, 0).bb, ''); assert.equal(por(3, 3).bt, '');
  const e2 = aplicar(e, Op.aplicarLinea(e, Op.tablaEn(e), r, 'b', 'n'));
  const c2 = Op.celdasDe(Op.tablaEn(e2)), p2 = (f, c) => c2.find((x) => x.top === f && x.left === c).nodo.attrs;
  assert.equal(p2(2, 1).bb, 'n'); assert.equal(p2(3, 1).bt, 'n'); assert.equal(p2(1, 1).bb, '', 'solo el de abajo de lo elegido');
});
await ok('lineas: una celda unida lleva el borde por completo; una linea mala no hace nada; un solo Ctrl+Z', () => {
  let e = estadoDe([cuadro(3, 3)]);
  e = orden(elegir(e, 1, 0, 2, 0), mergeCells).estado;
  const antes = JSON.stringify(e.doc.toJSON()), t = Op.tablaEn(enCelda(e, 0, 0));
  assert.equal(Op.aplicarLinea(e, t, Op.rectDeTabla(t), 'todas', 'basura'), null); assert.equal(Op.aplicarLinea(e, t, Op.rectDeTabla(t), 'todas', '1s;x:y'), null);
  const f = aplicar(e, Op.aplicarLinea(e, t, Op.rectDeTabla(t), 'v', '3s'));
  const unida = Op.celdasDe(Op.tablaEn(enCelda(f, 0, 0))).find((c) => c.top === 1 && c.left === 0 && c.bottom === 3);
  assert.equal(unida.nodo.attrs.br, '3s');
  assert.equal(JSON.stringify(orden(f, undo).estado.doc.toJSON()), antes);
});
await ok('leerLinea: la de la celda, o la de siempre de la tabla', () => {
  let e = estadoDe([cuadro(2, 2)]);
  let t = Op.tablaEn(enCelda(e, 0, 0));
  assert.equal(Op.leerLinea(t, Op.rectDeTabla(t), 'contorno'), T.LINEA_DEFECTO);
  e = aplicar(e, Op.ponerEnTabla(e, t, { borde: '1.5s' })); t = Op.tablaEn(enCelda(e, 0, 0));
  assert.equal(Op.leerLinea(t, Op.rectDeTabla(t), 'h'), '1.5s');
  e = aplicar(e, Op.aplicarLinea(e, t, Op.rectDeTabla(t), 'h', '3d#112233')); t = Op.tablaEn(enCelda(e, 0, 0));
  assert.equal(Op.leerLinea(t, Op.rectDeTabla(t), 'h'), '3d#112233'); assert.equal(Op.leerLinea(t, Op.rectDeTabla(t), 'v'), '1.5s');
});
await ok('los topes del editor: 40 filas y 40 columnas, uniones de hasta 10', () => {
  const llena = estadoDe([cuadro(40, 2)]);
  assert.equal(tablaExcede(Op.tablaEn(enCelda(llena, 0, 0)).nodo), false);
  const mas = orden(enCelda(llena, 1, 0), addRowAfter).estado;
  assert.equal(tablaExcede(Op.tablaEn(enCelda(mas, 0, 0)).nodo), true, 'la orden deja 41 filas: el filtro de la tabla la rechaza');
  const ancha = orden(enCelda(estadoDe([cuadro(2, 40)]), 0, 0), addColumnAfter).estado;
  assert.equal(tablaExcede(Op.tablaEn(enCelda(ancha, 0, 0)).nodo), true);
  const unida = orden(elegir(estadoDe([cuadro(2, 12)]), 0, 0, 0, 10), mergeCells).estado;
  assert.equal(tablaExcede(Op.tablaEn(enCelda(unida, 0, 0)).nodo), true, '11 columnas unidas: mas de 10');
  const bien = orden(elegir(estadoDe([cuadro(2, 12)]), 0, 0, 0, 9), mergeCells).estado;
  assert.equal(tablaExcede(Op.tablaEn(enCelda(bien, 0, 0)).nodo), false);
});

console.log('la ronda de revision: encabezado, medidas sin medir, columnas, lineas heredadas, pegado');
const dicho = [];
const TX = { tablaTope: 'tope', tablaEncabezadoUnido: 'enc', tablaEnColumnasAviso: 'col' };
const conTopes = (json) => EditorState.create({ doc: esquema.nodeFromJSON({ type: 'doc', content: json }), plugins: [history(), tableEditing(), Topes({ mesa: { decir: (t) => dicho.push(t), tx: TX } })] });
const filtrada = (e, tr) => e.applyTransaction(tr).transactions.length === 0;
const capturar = (e, cmd) => { let tr = null; cmd(e, (t) => { tr = t; }); return tr; };
await ok('una celda de encabezado no se une hacia abajo: la transaccion se rechaza y se dice por que', () => {
  let e = elegir(conTopes([cuadro(3, 3)]), 0, 0, 1, 0);
  dicho.length = 0;
  assert.ok(filtrada(e, capturar(e, mergeCells)), 'unir el encabezado con la celda de abajo: rechazado');
  assert.deepEqual(dicho, ['enc']);
  e = elegir(conTopes([cuadro(3, 3)]), 1, 0, 2, 0);
  assert.ok(!filtrada(e, capturar(e, mergeCells)), 'unir dos celdas del cuerpo sigue sirviendo');
  e = elegir(conTopes([cuadro(3, 3)]), 0, 0, 0, 1);
  assert.ok(!filtrada(e, capturar(e, mergeCells)), 'y unir dos del encabezado hacia el lado tambien');
});
await ok('prender la fila de encabezado en una primera fila que ya baja de fila, se rechaza', () => {
  const cuerpo = tabla([fila([cel('a', { rowspan: 2, colwidth: [30] }), cel('b', { colwidth: [30] })]), fila([cel('c', { colwidth: [30] })]), fila([cel('d', { colwidth: [30] }), cel('e', { colwidth: [30] })])]);
  const e = enCelda(conTopes([cuerpo]), 0, 1);
  dicho.length = 0;
  assert.ok(filtrada(e, capturar(e, toggleHeader('row'))));
  assert.deepEqual(dicho, ['enc']);
});
await ok('una tabla que ya llegaba asi (de antes) no frena lo que se escribe despues', () => {
  const rara = esquema.nodeFromJSON({ type: 'doc', content: [tabla([fila([{ type: 'tableHeader', attrs: { rowspan: 2 }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] }, cel('b', {}, 'tableHeader')]), fila([cel('c')])])] });
  assert.equal(revisarTablas(rara).encabezado, 1);
  const e = EditorState.create({ doc: rara, plugins: [history(), tableEditing(), Topes({ mesa: { decir: (t) => dicho.push(t), tx: TX } })] });
  assert.ok(!filtrada(e, e.tr.insertText('y', 3)), 'escribir sigue');
});
await ok('una tabla nueva dentro de columnas se rechaza; las que ya estaban no frenan', () => {
  const col = (c) => ({ type: 'columna', content: c });
  const e = conTopes([{ type: 'columnas', attrs: { anchos: [1, 1] }, content: [col([{ type: 'paragraph' }]), col([{ type: 'paragraph' }])] }]);
  const nodo = esquema.nodeFromJSON(cuadro(2, 2));
  dicho.length = 0;
  assert.ok(filtrada(e, e.tr.insert(2, nodo)));
  assert.deepEqual(dicho, ['col']);
  assert.ok(!filtrada(e, e.tr.insert(e.doc.content.size, nodo)), 'arriba si');
});
await ok('colwidth 0 es «sin medir»: una columna nueva dentro de una union recibe el ancho de siempre, no el minimo', () => {
  assert.deepEqual(T.datos('tableCell', { colspan: 3, colwidth: [30, 0, 40] }).colwidth, [30, 0, 40]);
  assert.equal(T.datos('tableCell', { colspan: 2, colwidth: [0, 0] }).colwidth, undefined);
  assert.equal(T.datos('tableCell', { colspan: 2, colwidth: [30, NaN] }).colwidth, undefined);
  assert.deepEqual(T.anchosDeColumnas([[{ colspan: 3, colwidth: [30, 0, 40] }]]), [30, T.LIMITES.anchoDefectoMm, 40]);
  const base = tabla([fila([cel('A', { colspan: 2, colwidth: [30, 40] }, 'tableHeader')]), fila([cel('1', { colwidth: [30] }), cel('2', { colwidth: [40] })])]);
  let e = orden(enCelda(estadoDe([base]), 1, 0), addColumnAfter).estado;
  const t = Op.tablaEn(enCelda(e, 0, 0));
  assert.equal(t.nodo.child(0).child(0).attrs.colspan, 3);
  const tr = e.tr; for (const c of ajustesDeAncho(e.doc)) tr.setNodeMarkup(c.pos, null, c.attrs);
  e = e.apply(tr);
  assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(e, 0, 0)).nodo), [30, T.LIMITES.anchoDefectoMm, 40]);
});
await ok('un encabezado con una celda que baja se carga como celda normal: nada se corre ni se pierde', () => {
  const l = limpio([tabla([fila([cel('A', { rowspan: 2 }, 'tableHeader'), cel('B', {}, 'tableHeader')]), fila([cel('1')])])]);
  const t = l.contenido.doc.content[0];
  assert.deepEqual(t.content[0].content.map((c) => c.type), ['tableCell', 'tableHeader']);
  const g = T.rejilla(t.content.map((f) => f.content.map((c) => c.attrs)));
  assert.deepEqual(g.celdas.map((c) => [c.fila, c.col, c.filas]), [[0, 0, 2], [0, 1, 1], [1, 1, 1]], 'la fila de abajo sigue en su columna');
  assert.equal(textos(t), 'A|B|1');
  assert.equal(T.hayEncabezado(t.content), false);
});
await ok('una tabla dentro de columnas solo deja su texto, al cargar y al guardar', () => {
  const l = limpio([{ type: 'columnas', attrs: { anchos: [1, 1] }, content: [{ type: 'columna', content: [tabla([fila([cel('en columna')])])] }, { type: 'columna', content: [par('b')] }] }]);
  assert.ok(!JSON.stringify(l.contenido.doc).includes('"table"') && !JSON.stringify(l.contenido.doc).includes('tableRow'));
  assert.equal(textos(l.contenido.doc), 'en columna|b');
});
await ok('lo que se recorta se cuenta (recortes) para avisar al abrir', () => {
  assert.equal(limpio([tabla(Array.from({ length: 60 }, (_, i) => fila([cel('f' + i)])))]).recortes, 20);
  assert.equal(limpio([tabla([fila(Array.from({ length: 45 }, (_, i) => cel('c' + i)))])]).recortes, 5);
  assert.equal(limpio([base()]).recortes, undefined, 'una tabla que cabe no avisa');
});
await ok('el boton suelto de una celda se pone en su linea tambien al pegar (la regla es la misma al guardar)', () => {
  const l = limpio([tabla([fila([{ type: 'tableCell', content: [{ type: 'boton', attrs: { texto: 'x', suelto: { dx: 1, dy: 1, rot: 0 } } }] }])])]);
  assert.equal(l.contenido.doc.content[0].content[0].content[0].content[0].attrs.suelto, null);
  assert.match(leer('src/scripts/portal/panel/dev/taller/Editor.js'), /ctx\.enTabla && n\.type\.name === 'boton'\) a\.suelto = null/);
});
await ok('una fila o columna nueva copia la linea que comparte con la de al lado', () => {
  const linea = '3s#112233';
  const base = tabla([0, 1, 2].map((r) => fila([0, 1].map((c) => cel(r + '' + c, { colwidth: [30], ...(r === 1 ? { bb: linea } : {}), ...(r === 2 ? { bt: linea } : {}) })))));
  let e = enCelda(estadoDe([base]), 1, 0);
  let tr = capturar(e, addRowAfter);
  const t0 = Op.tablaEn(e);
  Op.heredarLineas(tr, t0.pos, 'fila', 2, 1);
  e = e.apply(tr);
  const t = Op.tablaEn(enCelda(e, 0, 0)), nueva = t.nodo.child(2);
  assert.equal(t.mapa.height, 4);
  nueva.forEach((c) => { assert.equal(c.attrs.bt, linea, 'arriba de la nueva: la de siempre de ahi'); assert.equal(c.attrs.bb, linea, 'abajo de la nueva tambien'); });
  assert.equal(t.nodo.child(3).child(0).attrs.bt, linea, 'la de la fila que le sigue no se toco');
  /* una columna, a la izquierda */
  const base2 = tabla([0, 1].map((r) => fila([0, 1].map((c) => cel(r + '' + c, { colwidth: [30], ...(c === 0 ? { br: linea } : {}), ...(c === 1 ? { bl: linea } : {}) })))));
  e = enCelda(estadoDe([base2]), 0, 1);
  tr = capturar(e, addColumnBefore);
  Op.heredarLineas(tr, Op.tablaEn(e).pos, 'columna', 1, 2);
  e = e.apply(tr);
  const t2 = Op.tablaEn(enCelda(e, 0, 0));
  for (let r = 0; r < 2; r++) { const c = t2.nodo.child(r).child(1); assert.equal(c.attrs.bl, linea); assert.equal(c.attrs.br, linea); }
});
await ok('el panel y el arrastre miden la misma columna y la misma fila: la ultima de la celda unida', async () => {
  const { columnasDe, filaDe } = await imp('src/scripts/portal/panel/dev/taller/PanelTabla.js');
  let e = orden(elegir(estadoDe([cuadro(3, 4)]), 1, 1, 2, 2), mergeCells).estado;
  e = enCelda(e, 1, 1);
  const t = Op.tablaEn(e), r = Op.rectElegido(e, t);
  assert.deepEqual(r, { left: 1, top: 1, right: 3, bottom: 3 });
  assert.deepEqual(columnasDe(t, r), [2], 'una celda unida de las columnas 1 y 2: la 2 (la del borde de la derecha)');
  assert.equal(filaDe(r), 2);
  const e2 = elegir(estadoDe([cuadro(3, 4)]), 1, 0, 1, 2);
  const t2 = Op.tablaEn(e2);
  assert.deepEqual(columnasDe(t2, Op.rectElegido(e2, t2)), [0, 1, 2], 'varias celdas elegidas: todas sus columnas');
});
await ok('SVG: se cierra a 1 MB y no se abre uno con filtros, patrones, foreignObject ni use', () => {
  for (const malo of ['<svg><filter id="f"/></svg>', '<svg><pattern id="p"/></svg>', '<svg><foreignObject/></svg>', '<svg><use href="#a"/></svg>', '<svg><svg:use xlink:href="x"/></svg>', '<svg><FILTER/></svg>', '<svg>< use/></svg>']) assert.ok(svgPeligroso(malo), malo);
  for (const bueno of ['<svg viewBox="0 0 1 1"><path d="M0 0L1 1"/><circle r="1"/></svg>', '<svg><user/></svg>', '<svg><g id="usar"/></svg>']) assert.ok(!svgPeligroso(bueno), bueno);
  assert.match(leer('src/scripts/portal/panel/dev/taller/SvgAImagen.js'), /TOPE_BYTES = 1024 \* 1024/);
});
await ok('lo pegado de dentro del libro: sin src, srcset ni estilo que no sea del editor', () => {
  assert.equal(estiloInterno('text-align: center; line-height: 1.5'), 'text-align: center;line-height: 1.5');
  assert.equal(estiloInterno('background:url(https://x/y); position: fixed; color: red !important; text-align:left'), 'text-align:left');
  assert.equal(estiloInterno('width: expression(alert(1))'), '');
  const f = leer('src/scripts/portal/panel/dev/taller/pegado.js');
  assert.match(f, /nombre === 'src' \|\| nombre === 'srcset'/);
});
await ok('el aviso al abrir un capitulo con una tabla recortada esta cableado, y dice que se pierde al guardar', () => {
  assert.match(leer('src/scripts/portal/panel/dev/taller/CapituloVivo.js'), /abierto\.recortes\) mesa\.alFalla\('tablaRecortada'\)/);
  assert.match(PORTAL_TEXTOS.es.errores.tablaRecortada, /se pierde/);
});

console.log('arrastrar y ajustar (plan 2026-12-07), etapa 1: la matematica, y lo guardado es lo dibujado');
const suma = (a) => Math.round(a.reduce((s, x) => s + x, 0) * 10) / 10;
const CAJA = 111.9;
await ok('cajaEnMm: los pixeles de la caja del texto a mm, hacia abajo y con un decimal (nunca pasa de la caja)', () => {
  assert.equal(T.cajaEnMm(423), 111.9); assert.equal(T.cajaEnMm(96), 25.4);
  assert.ok(T.cajaEnMm(423.4) * 96 / 25.4 <= 423.4 + 1e-9);
  for (const raro of [0, -5, NaN, Infinity, null, undefined, '423']) assert.equal(T.cajaEnMm(raro), 0, String(raro));
});
await ok('anchosQueCaben: si la suma cabe en la caja no cambia nada, y devuelve su propia copia', () => {
  const a = [30, 30, 30], b = T.anchosQueCaben(a, CAJA);
  assert.deepEqual(b, [30, 30, 30]); assert.notEqual(a, b);
  assert.deepEqual(T.anchosQueCaben([37.3, 37.3, 37.3], CAJA), [37.3, 37.3, 37.3], 'justo en la caja (111,9)');
  assert.deepEqual(T.anchosQueCaben([], CAJA), []);
  assert.deepEqual(T.anchosQueCaben([30, 30], 0), [30, 30], 'sin caja no se toca');
});
await ok('anchosQueCaben: si la suma pasa de la caja se escalan TODAS las columnas, conservando la proporcion', () => {
  const b = T.anchosQueCaben([60, 30, 30, 60], CAJA);
  assert.ok(suma(b) <= CAJA && suma(b) >= CAJA - 0.1 * b.length, `suma ${suma(b)}`);
  assert.ok(Math.abs(b[0] / b[1] - 2) < 0.08 && Math.abs(b[0] - b[3]) < 0.11, JSON.stringify(b));
  for (const w of b) assert.equal(Math.round(w * 10) / 10, w, 'un decimal');
  assert.deepEqual(T.anchosQueCaben(b, CAJA), b, 'ya cabe: otra vez no cambia (idempotente)');
});
await ok('anchosQueCaben: nunca baja una columna del minimo (4 mm); si ni asi cabe, deja las de 4 mm', () => {
  const b = T.anchosQueCaben([4, 4, 200], 50);
  assert.deepEqual(b.slice(0, 2), [4, 4]); assert.ok(b[2] >= 4 && suma(b) <= 50 + 1e-9, JSON.stringify(b));
  const c = T.anchosQueCaben(new Array(40).fill(4), 100);
  assert.deepEqual(c, new Array(40).fill(4), 'cuarenta columnas de 4 mm miden 160: mas que la caja y no se pueden achicar mas');
});
await ok('moverBorde, de adentro: lo que gana una columna lo pierde su vecina y la suma no cambia', () => {
  assert.deepEqual(T.moverBorde([30, 30, 30], 0, 12.34, CAJA), [42.3, 17.7, 30]);
  assert.deepEqual(T.moverBorde([30, 30, 30], 1, -10, CAJA), [30, 20, 40]);
  for (const d of [-26, -5.55, 0, 3.3, 7.77, 25.9]) assert.equal(suma(T.moverBorde([30, 30, 30], 0, d, CAJA)), 90, `delta ${d}`);
  assert.deepEqual(T.moverBorde([30, 30, 30], 0, 0, CAJA), [30, 30, 30]);
});
await ok('moverBorde, de adentro: la vecina no baja de 4 mm ni la columna pasa de 400 mm; la suma sigue igual', () => {
  assert.deepEqual(T.moverBorde([30, 30, 30], 0, 999, CAJA), [56, 4, 30]);
  assert.deepEqual(T.moverBorde([30, 30, 30], 0, -999, CAJA), [4, 56, 30]);
  assert.deepEqual(T.moverBorde([300, 300, 30], 0, 999, 9999), [400, 200, 30]);
  assert.deepEqual(T.moverBorde([30, 390, 30], 1, -999, 9999), [30, 20, 400], 'la vecina de la derecha tampoco pasa de 400: el borde no llega mas a la izquierda');
});
await ok('moverBorde, el borde derecho: solo cambia la ultima columna (la tabla crece o se achica), con tope en la caja', () => {
  assert.deepEqual(T.moverBorde([30, 30, 30], 2, 10, CAJA), [30, 30, 40]);
  assert.deepEqual(T.moverBorde([30, 30, 30], 2, -10, CAJA), [30, 30, 20]);
  assert.deepEqual(T.moverBorde([30, 30, 30], 2, 999, CAJA), [30, 30, 51.9], 'llega a la caja (111,9) y ahi se queda');
  assert.deepEqual(T.moverBorde([30, 30, 30], 2, -999, CAJA), [30, 30, 4]);
  assert.deepEqual(T.moverBorde([30], 0, 20, CAJA), [50], 'una sola columna');
  assert.deepEqual(T.moverBorde([30, 30], 1, 999, 9999), [30, 400], 'sin caja de verdad, el tope es el maximo');
});
await ok('moverBorde: un indice que no existe, o un numero que no lo es, no cambia nada', () => {
  for (const [i, d] of [[-1, 5], [3, 5], [0.5, 5], [NaN, 5], [0, NaN], [0, Infinity], [0, '5'], [0, null]]) assert.deepEqual(T.moverBorde([30, 30, 30], i, d, CAJA), [30, 30, 30], `${i} ${d}`);
});
await ok('fijarAnchos: todas las medidas en UNA transaccion y un solo Ctrl+Z; si nada cambia, no hay transaccion', () => {
  let e = estadoDe([cuadro(3, 3)]);
  const antes = JSON.stringify(e.doc.toJSON()), t = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.fijarAnchos(e, t, [40.1, 25.2, 24.7]));
  assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(e, 0, 0)).nodo), [40.1, 25.2, 24.7]);
  assert.equal(Op.fijarAnchos(e, Op.tablaEn(enCelda(e, 0, 0)), [40.1, 25.2, 24.7]), null, 'lo mismo: nada');
  assert.equal(Op.fijarAnchos(e, Op.tablaEn(enCelda(e, 0, 0)), [40, 25]), null, 'de otra cantidad de columnas: nada');
  assert.equal(Op.fijarAnchos(e, Op.tablaEn(enCelda(e, 0, 0)), [40, NaN, 25]), null);
  assert.equal(JSON.stringify(orden(e, undo).estado.doc.toJSON()), antes, 'un solo Ctrl+Z');
  const fuera = aplicar(e, Op.fijarAnchos(e, Op.tablaEn(enCelda(e, 0, 0)), [1, 9999, 30]));
  assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(fuera, 0, 0)).nodo), [4, 400, 30], 'acotado');
});
await ok('fijarAnchos con celdas unidas: cada celda dice el de las columnas que abarca', () => {
  let e = orden(elegir(estadoDe([cuadro(3, 3)]), 1, 0, 1, 1), mergeCells).estado;
  e = aplicar(e, Op.fijarAnchos(e, Op.tablaEn(enCelda(e, 0, 0)), [20, 35, 40]));
  const u = Op.tablaEn(enCelda(e, 0, 0)), unida = u.nodo.nodeAt(u.mapa.map[3]);
  assert.deepEqual(unida.attrs.colwidth, [20, 35]); assert.deepEqual(anchosDeNodo(u.nodo), [20, 35, 40]);
});
await ok('una tabla vieja mas ancha que la caja se normaliza en su primera edicion de anchos (lo guardado es lo dibujado), en un solo paso', () => {
  let e = estadoDe([cuadro(3, 6)]);
  const antes = JSON.stringify(e.doc.toJSON()), t = Op.tablaEn(enCelda(e, 0, 0));
  assert.equal(suma(anchosDeNodo(t.nodo)), 180);
  e = aplicar(e, Op.fijarAnchoColumnas(e, t, [0], 20, CAJA));
  const a = anchosDeNodo(Op.tablaEn(enCelda(e, 0, 0)).nodo);
  assert.equal(a[0], 20, 'lo escrito se queda tal cual');
  assert.ok(suma(a) <= CAJA && suma(a) >= CAJA - 0.6, `la suma ${suma(a)} cabe en la caja`);
  assert.ok(a.slice(1).every((w) => w === a[1] || Math.abs(w - a[1]) <= 0.11), 'las demas se achicaron igual');
  assert.equal(JSON.stringify(orden(e, undo).estado.doc.toJSON()), antes, 'un solo Ctrl+Z devuelve la tabla de antes');
});
await ok('escribir una medida que no cabe: las otras columnas ceden; la escrita se acota solo si ni asi cabe', () => {
  const e = estadoDe([cuadro(3, 3)]), t = Op.tablaEn(enCelda(e, 0, 0));
  const a = anchosDeNodo(Op.tablaEn(enCelda(aplicar(e, Op.fijarAnchoColumnas(e, t, [0], 80, CAJA)), 0, 0)).nodo);
  assert.equal(a[0], 80); assert.ok(suma(a) <= CAJA && a[1] === a[2] && a[1] >= 4, JSON.stringify(a));
  const b = anchosDeNodo(Op.tablaEn(enCelda(aplicar(e, Op.fijarAnchoColumnas(e, t, [0], 9999, CAJA)), 0, 0)).nodo);
  assert.deepEqual(b, [103.9, 4, 4], 'las otras en el minimo y la escrita en lo que queda de la caja');
  const c = anchosDeNodo(Op.tablaEn(enCelda(aplicar(e, Op.fijarAnchoColumnas(e, t, [0], 9999)), 0, 0)).nodo);
  assert.deepEqual(c, [400, 30, 30], 'sin caja (las pruebas de antes) el tope es el maximo de siempre');
});
await ok('arrastre de punta a punta sobre una tabla de ancho completo: lo guardado suma lo mismo que lo dibujado', () => {
  let e = estadoDe([cuadro(3, 3)]);
  const t0 = Op.tablaEn(enCelda(e, 0, 0)), llena = T.anchosQueCaben(anchosDeNodo(t0.nodo).map((w) => w * 1.24), CAJA);
  e = aplicar(e, Op.fijarAnchos(e, t0, llena));
  const base = anchosDeNodo(Op.tablaEn(enCelda(e, 0, 0)).nodo);
  assert.ok(suma(base) <= CAJA && suma(base) > CAJA - 0.5);
  const pasos = [[0, 20], [1, -7.3], [0, 4.4], [2, 15], [2, -3]];
  let ahora = base;
  for (const [i, d] of pasos) { ahora = T.moverBorde(ahora, i, d, CAJA); assert.ok(suma(ahora) <= CAJA + 1e-9, `${i} ${d}: ${suma(ahora)}`); }
  assert.ok(ahora.every((w) => w >= 4));
});

await ok('la zona para agarrar un borde mide 6 px de PANTALLA a cualquier zoom (antes se achicaba con el: 4 px a 0,7 eran 2,8)', async () => {
  const A = await imp('src/scripts/portal/panel/dev/taller/ArrastreTabla.js');
  assert.equal(A.TOLERANCIA_PX, 6);
  for (const zoom of [0.7, 1, 1.5, 1.7]) {
    const celda = { dom: { getBoundingClientRect: () => ({ left: 100, right: 100 + 140 * zoom, top: 50, bottom: 50 + 33 * zoom, width: 140 * zoom }), offsetWidth: 140 }, rect: { left: 0, top: 0, right: 1, bottom: 1 } };
    const r = 100 + 140 * zoom, y = 50 + 10;
    assert.equal(A.bordeCerca(celda, r + 5.9, y).tipo, 'col'); assert.equal(A.bordeCerca(celda, r - 5.9, y).tipo, 'col');
    assert.equal(A.bordeCerca(celda, r + 6.5, y), null, `zoom ${zoom}: a 6,5 px ya no`);
    assert.equal(A.bordeCerca(celda, 100 + 70 * zoom, 50 + 16 * zoom), null, 'en medio de la celda, nada');
  }
});

console.log('etapa 2: los tiradores (la geometria y el cableado)');
const TD = await imp('src/scripts/portal/panel/dev/taller/TiradoresTabla.js');
const frag1 = [{ x: 100, y: 50, w: 400, h: 120 }], filas3 = [0, 1, 2].map((i) => ({ indice: i, x: 100, y: 50 + i * 40, w: 400, h: 40 })), cols3 = [0.25, 0.75, 1];
await ok('calcularTiras: una tira por borde de columna (centrada en el borde, de 10 px) y una por borde de fila, y la esquina', () => {
  const t = TD.calcularTiras({ fragmentos: frag1, filas: filas3, columnas: cols3 });
  const col = t.filter((x) => x.tipo === 'col'), fi = t.filter((x) => x.tipo === 'fila'), es = t.filter((x) => x.tipo === 'esquina');
  assert.deepEqual(col.map((x) => [x.indice, x.x, x.y, x.w, x.h]), [[0, 195, 50, 10, 120], [1, 395, 50, 10, 120], [2, 495, 50, 10, 120]]);
  assert.deepEqual(fi.map((x) => [x.indice, x.x, x.y, x.w, x.h]), [[0, 100, 85, 400, 10], [1, 100, 125, 400, 10], [2, 100, 165, 400, 10]]);
  assert.equal(es.length, 1); assert.deepEqual([es[0].x, es[0].y, es[0].w, es[0].h], [488, 158, 24, 24], 'centrada en la esquina de abajo a la derecha (se agarra 24 px aunque lo dibujado es de 12)');
  assert.equal(t[t.length - 1].tipo, 'esquina', 'la esquina se apila arriba de todo');
  assert.ok(t.every((x) => x.bajoPanel === false));
});
await ok('calcularTiras: con el dedo las tiras miden 24 px y la esquina 32', () => {
  const t = TD.calcularTiras({ fragmentos: frag1, filas: filas3, columnas: cols3, ancho: TD.TIRA_TACTO, esquina: TD.ESQUINA_TACTO });
  assert.ok(t.filter((x) => x.tipo === 'col').every((x) => x.w === 24)); assert.ok(t.filter((x) => x.tipo === 'fila').every((x) => x.h === 20), 'una fila de 40 px: la mitad con el dedo');
  assert.equal(t.find((x) => x.tipo === 'esquina').w, 32);
  assert.deepEqual([TD.TIRA_MOUSE, TD.TIRA_TACTO, TD.ESQUINA_MOUSE, TD.ESQUINA_TACTO], [10, 24, 24, 32], 'lo que se agarra es mas grande que lo que se dibuja');
});
await ok('calcularTiras: una tabla en dos paginas tiene sus tiras en cada una (y el encabezado repetido, la suya), y la esquina solo en la ultima', () => {
  const frag = [{ x: 100, y: 50, w: 400, h: 100 }, { x: 100, y: 450, w: 400, h: 60 }];
  const filas = [{ indice: 0, x: 100, y: 50, w: 400, h: 30 }, { indice: 1, x: 100, y: 80, w: 400, h: 70 }, { indice: 0, x: 100, y: 450, w: 400, h: 30 }, { indice: 2, x: 100, y: 480, w: 400, h: 30 }];
  const t = TD.calcularTiras({ fragmentos: frag, filas, columnas: [0.5, 1] });
  const col = t.filter((x) => x.tipo === 'col');
  assert.equal(col.length, 4, 'dos columnas por dos paginas'); assert.deepEqual(col.map((x) => [x.indice, x.y, x.h]), [[0, 50, 100], [1, 50, 100], [0, 450, 60], [1, 450, 60]]);
  assert.deepEqual(t.filter((x) => x.tipo === 'fila').map((x) => [x.indice, x.y]), [[0, 75], [1, 145], [0, 475], [2, 505]], 'el encabezado repetido tiene una tira en cada pagina');
  const es = t.filter((x) => x.tipo === 'esquina'); assert.equal(es.length, 1); assert.equal(es[0].y + es[0].h / 2, 510, 'abajo de la ultima pagina');
});
await ok('partirPorPanel: lo que cae bajo el panel se marca y se separa de lo que no; nada se pierde ni se repite', () => {
  const r = { x: 0, y: 0, w: 100, h: 10 }, area = (l) => l.reduce((s, x) => s + x.w * x.h, 0);
  assert.deepEqual(TD.partirPorPanel(r, null), [{ ...r, bajoPanel: false }]);
  assert.deepEqual(TD.partirPorPanel(r, { x: 200, y: 0, w: 50, h: 50 }), [{ ...r, bajoPanel: false }], 'lejos del panel: igual');
  const p = TD.partirPorPanel(r, { x: 60, y: -5, w: 100, h: 50 });
  assert.equal(area(p), 1000); assert.equal(p.filter((x) => x.bajoPanel).length, 1);
  assert.deepEqual(p.find((x) => x.bajoPanel), { x: 60, y: 0, w: 40, h: 10, bajoPanel: true });
  assert.deepEqual(p.find((x) => !x.bajoPanel), { x: 0, y: 0, w: 60, h: 10, bajoPanel: false });
  const v = TD.partirPorPanel({ x: 0, y: 0, w: 10, h: 100 }, { x: -5, y: 20, w: 50, h: 30 });
  assert.equal(area(v), 1000); assert.equal(v.length, 3, 'arriba, adentro y abajo');
});
await ok('calcularTiras con el panel: la tira de afuera lleva la pastilla y la de adentro no; la esquina bajo el panel no se dibuja', () => {
  const panel = { x: 380, y: 0, w: 300, h: 500 };
  const t = TD.calcularTiras({ fragmentos: frag1, filas: filas3, columnas: cols3, panel });
  const der = t.filter((x) => x.tipo === 'col' && x.indice === 2);
  assert.ok(der.length === 1 && der[0].bajoPanel === true && der[0].pastilla === false, 'el borde derecho (x 495) cae entero bajo el panel');
  const medio = t.filter((x) => x.tipo === 'col' && x.indice === 1);
  assert.ok(medio.length === 1 && medio[0].bajoPanel && !medio[0].pastilla, 'x 395 tambien');
  const izq = t.filter((x) => x.tipo === 'col' && x.indice === 0);
  assert.ok(izq.length === 1 && !izq[0].bajoPanel && izq[0].pastilla, 'la de la izquierda (x 200) no esta bajo el panel y lleva su pastilla');
  const es = t.find((x) => x.tipo === 'esquina'); assert.ok(es.bajoPanel && !es.pastilla);
  const fila = t.filter((x) => x.tipo === 'fila' && x.indice === 0);
  assert.ok(fila.some((x) => x.bajoPanel) && fila.some((x) => !x.bajoPanel && x.pastilla), 'una fila que cruza bajo el panel se parte: lo de afuera se agarra y lleva su pastilla');
});
await ok('calcularTiras: en una tabla de muchas columnas las tiras se achican (nunca mas del 40 % de la celda, nunca menos de 4 px) y no tapan las celdas', () => {
  const n = 40, w = 424, cols = Array.from({ length: n }, (_, i) => (i + 1) / n), t = TD.calcularTiras({ fragmentos: [{ x: 100, y: 50, w, h: 200 }], filas: [{ indice: 0, x: 100, y: 50, w, h: 20 }], columnas: cols });
  const c = t.filter((x) => x.tipo === 'col'), celda = w / n;
  assert.equal(c.length, n);
  assert.ok(c.every((x) => x.w >= 4 && x.w <= celda * 0.4 + 1e-9 || x.w === 4), `ancho ${c[0].w} de una celda de ${celda}`);
  assert.ok(c[5].w < 5 && c[5].w >= 4, 'a 10,6 px por celda: tiras de 4,2 px');
  assert.ok(t.find((x) => x.tipo === 'fila').h <= 8 + 1e-9, 'una fila de 20 px: tira de 8 px');
  const ancha = TD.calcularTiras({ fragmentos: [{ x: 0, y: 0, w: 400, h: 100 }], filas: [{ indice: 0, x: 0, y: 0, w: 400, h: 40 }], columnas: [0.5, 1] });
  assert.ok(ancha.filter((x) => x.tipo === 'col').every((x) => x.w === 10) && ancha.find((x) => x.tipo === 'fila').h === 10, 'en una tabla normal siguen midiendo 10 px');
});
await ok('calcularTiras: sin fragmentos o con datos raros no revienta ni inventa tiras', () => {
  assert.deepEqual(TD.calcularTiras({}), []); assert.deepEqual(TD.calcularTiras(), []);
  assert.deepEqual(TD.calcularTiras({ fragmentos: [], filas: filas3, columnas: cols3 }), []);
  assert.equal(TD.calcularTiras({ fragmentos: frag1, filas: [], columnas: [] }).length, 1, 'solo la esquina');
});
await ok('los tiradores estan cableados: en el plugin de la tabla, fuera del editor y de la hoja de impresion; el tacto y el desvanecer del panel estan en el CSS', () => {
  const nodo = leer('src/scripts/portal/panel/dev/taller/nodos/tabla.js'), css = leer('src/styles/taller-tabla.css'), cod = leer('src/scripts/portal/panel/dev/taller/TiradoresTabla.js');
  assert.match(nodo, /tiradoresDeTabla\(o\)/);
  assert.match(cod, /closest\('\.tal-mesa'\)/); assert.match(cod, /setAttribute\('aria-hidden', 'true'\)/);
  assert.match(css, /\.tal-agarre \{[^}]*touch-action: none/, 'touch-action puesto de antes, en el CSS (no al tocar), solo en el agarre');
  assert.match(css, /\.tal-tiradores\[data-tacto="1"\] \.tal-tira \{ touch-action: none; \}/, 'con el dedo la tira no deja que el navegador tome el dedo: la hoja la desplaza la tira a mano');
  assert.ok(!/^\.tal-tira \{[^}]*touch-action/m.test(css), 'con el mouse las tiras no llevan touch-action (cada una cuesta en una tabla de 40 × 40)');
  assert.match(cod, /empezarPaneo/); assert.match(cod, /scrollBy\(-/);
  assert.match(cod, /destruido/, 'nada corre despues de destruir los tiradores');
  assert.match(cod, /'wheel'[^\n]*passive: false/, 'la rueda se pasa a la hoja');
  assert.match(cod, /scrollBy/); assert.match(cod, /this\.despejar/, 'al tocar la tabla la hoja se desplaza una vez fuera de debajo del panel'); assert.match(cod, /pointerType === 'touch' && !e\.target\.closest\('\.tal-agarre'\)/);
  assert.match(cod, /enControlDelPanel\(e\.target\)/, 'un control del panel manda sobre una tira que quede debajo');
  assert.match(cod, /'keydown'/); assert.match(cod, /'blur'/); assert.match(cod, /let enFoco/);
  assert.match(css, /\.tal-panel:not\(:focus-within\)/, 'el panel no se desvanece con el foco dentro'); assert.match(css, /transition-delay: \.08s/);
  assert.match(css, /\.tal-panel \.tal-medida:focus-within \{ outline: 2px solid var\(--prompt\)/, 'el campo enfocado se ve');
  assert.match(css, /\.tal-tira--esquina\.tal-tira--pastilla::after \{[^}]*background: #fff/, 'la esquina es blanca con filo azul, como los agarres');
  assert.match(css, /\.tal-mesa\[data-tabla-tira\] \.tal-panel:not\(:focus-within\) \{[^}]*opacity/); assert.match(css, /\.tal-fondo\[data-tabla-panel\]/);
  assert.match(css, /prefers-reduced-motion/); assert.match(css, /forced-colors/);
  for (const f of ['src/scripts/contenido/taller/hoja.js', 'src/scripts/contenido/taller/armar.js', 'src/scripts/contenido/taller/tipos/tabla.js']) assert.ok(!/tal-tira|tiradores/i.test(leer(f)), `${f} no sabe de los tiradores: no se imprimen`);
  assert.ok(!/!important|url\s*\(/.test(css));
});
await ok('el mensaje «Más bajo no» y lo que se dice al soltar estan en los textos', () => {
  const tx = PORTAL_TEXTOS.es.panel.taller;
  for (const k of ['tablaMideCol', 'tablaMideFila', 'tablaMideFilaAuto', 'tablaMasBajoNo', 'tablaOtrasCeden', 'tablaYaAsi']) assert.equal(typeof tx[k], 'string', k);
  assert.match(tx.tablaMasBajoNo, /Más bajo no: lo pide el texto/);
});

console.log('etapa 3: toda la tabla (esquina, ancho, al ancho de la hoja, columnas iguales)');
await ok('escalarAnchos: todas las columnas en proporcion hasta que la tabla mida lo pedido (con tope en la caja)', () => {
  assert.deepEqual(T.escalarAnchos([30, 30, 30], 60, CAJA), [20, 20, 20]);
  assert.deepEqual(T.escalarAnchos([60, 30], 45, CAJA), [30, 15]);
  const b = T.escalarAnchos([30, 40, 20], 100, CAJA);
  assert.equal(suma(b), 100, JSON.stringify(b)); assert.ok(b[1] > b[0] && b[0] > b[2]);
  const llena = T.escalarAnchos([30, 30, 30], 9999, CAJA);
  assert.ok(suma(llena) <= CAJA && suma(llena) >= CAJA - 0.3, 'pedir de mas llega a la caja y ahi se queda');
  assert.equal(suma(T.escalarAnchos([30, 30, 30], 9999)), 1200, 'sin caja el tope es 400 mm por columna');
});
await ok('escalarAnchos: ninguna columna baja de 4 mm ni pasa de 400; lo imposible se acota; lo que no es numero no cambia nada', () => {
  assert.deepEqual(T.escalarAnchos([4, 4, 40], 20, CAJA), [4, 4, 12]);
  assert.deepEqual(T.escalarAnchos([30, 30, 30], 1, CAJA), [4, 4, 4], 'la tabla mas chica posible: 4 mm por columna');
  assert.deepEqual(T.escalarAnchos([200, 200], 9999), [400, 400]);
  for (const raro of [NaN, Infinity, '60', null, undefined, 0, -5]) assert.deepEqual(T.escalarAnchos([30, 30, 30], raro, CAJA), [30, 30, 30], String(raro));
  assert.deepEqual(T.escalarAnchos([], 60, CAJA), []);
});
await ok('escalar la tabla es una sola transaccion y un solo Ctrl+Z (anchoDeTabla, alAnchoDeLaHoja, columnasIguales)', () => {
  let e = estadoDe([cuadro(3, 3)]);
  const antes = JSON.stringify(e.doc.toJSON());
  e = aplicar(e, Op.anchoDeTabla(e, Op.tablaEn(enCelda(e, 0, 0)), 60, CAJA));
  assert.deepEqual(anchosDeNodo(Op.tablaEn(enCelda(e, 0, 0)).nodo), [20, 20, 20]);
  assert.equal(JSON.stringify(orden(e, undo).estado.doc.toJSON()), antes, 'un solo Ctrl+Z');
  const ancha = aplicar(e, Op.anchoDeTabla(e, Op.tablaEn(enCelda(e, 0, 0)), CAJA, CAJA));
  assert.ok(suma(anchosDeNodo(Op.tablaEn(enCelda(ancha, 0, 0)).nodo)) >= CAJA - 0.3);
  assert.equal(Op.anchoDeTabla(e, Op.tablaEn(enCelda(e, 0, 0)), 60, CAJA), null, 'ya mide eso: nada');
  assert.equal(Op.anchoDeTabla(e, Op.tablaEn(enCelda(e, 0, 0)), NaN, CAJA), null);
  let f = estadoDe([tabla([fila([cel('a', { colwidth: [60] }), cel('b', { colwidth: [30] })])])]);
  f = aplicar(f, Op.alAnchoDeLaHoja(f, Op.tablaEn(enCelda(f, 0, 0)), CAJA));
  const w = anchosDeNodo(Op.tablaEn(enCelda(f, 0, 0)).nodo);
  assert.ok(suma(w) >= CAJA - 0.3 && suma(w) <= CAJA && Math.abs(w[0] / w[1] - 2) < 0.1, `al ancho de la hoja conserva la proporcion: ${w}`);
  assert.equal(Op.alAnchoDeLaHoja(f, Op.tablaEn(enCelda(f, 0, 0)), CAJA), null, 'ya llena la hoja: nada');
  let g = estadoDe([tabla([fila([cel('a', { colwidth: [60] }), cel('b', { colwidth: [30] }), cel('c', { colwidth: [10] })])])]);
  g = aplicar(g, Op.columnasIguales(g, Op.tablaEn(enCelda(g, 0, 0)), CAJA));
  const q = anchosDeNodo(Op.tablaEn(enCelda(g, 0, 0)).nodo);
  assert.ok(q.every((x) => x === q[0]) && suma(q) <= 100 && suma(q) >= 99.7, `iguales y con el mismo total: ${q}`);
  assert.equal(Op.columnasIguales(g, Op.tablaEn(enCelda(g, 0, 0)), CAJA), null, 'ya son iguales: nada');
});
await ok('«Ancho de la tabla» y los botones nuevos estan en el panel, con su nombre y su aviso', () => {
  const tx = PORTAL_TEXTOS.es.panel.taller, p = leer('src/scripts/portal/panel/dev/taller/PanelTabla.js');
  for (const k of ['tablaAnchoTabla', 'tablaAlAncho', 'tablaIguales', 'tablaAlAnchoDicho', 'tablaIgualesDicho']) assert.equal(typeof tx[k], 'string', k);
  for (const k of ['anchoDeTabla', 'alAnchoDeLaHoja', 'columnasIguales']) assert.ok(p.includes(k), k);
});

console.log('etapa 4: ajustar al contenido (repartoAuto y ajustarUna)');
await ok('repartoAuto: si todo cabe en una linea, cada columna mide lo que pide lo escrito (y la tabla queda mas angosta que la hoja)', () => {
  assert.deepEqual(T.repartoAuto([10, 20], [40, 60], CAJA), [40, 60]);
  assert.deepEqual(T.repartoAuto([10], [25.3], CAJA), [25.3]);
});
await ok('repartoAuto: si no cabe, sobre el minimo de cada una el espacio se reparte en proporcion a lo que le falta para su maximo (la regla de las tablas de HTML y de Word)', () => {
  const iguales = T.repartoAuto([20, 20, 20], [100, 100, 100], CAJA);
  assert.ok(iguales.every((x) => x === iguales[0]) && suma(iguales) <= CAJA && suma(iguales) >= CAJA - 0.3, JSON.stringify(iguales));
  const w = T.repartoAuto([10, 10], [110, 30], 100);
  assert.ok(Math.abs(w[0] - 76.6) <= 0.11 && Math.abs(w[1] - 23.3) <= 0.11 && suma(w) <= 100, JSON.stringify(w));
  assert.ok(w[0] >= 10 && w[1] >= 10);
});
await ok('repartoAuto: ninguna baja de su minimo mientras quepan los minimos; si ni los minimos caben, se achican todas para caber (una palabra se parte, no se sale de la hoja)', () => {
  const a = T.repartoAuto([60, 60], [80, 80], 100);
  assert.deepEqual(a, [50, 50]);
  const b = T.repartoAuto([30, 30, 30], [90, 90, 90], 100);
  assert.ok(b.every((x) => x >= 30 - 1e-9) && suma(b) <= 100 + 1e-9, JSON.stringify(b));
});
await ok('repartoAuto: una columna vacia mide 10 mm (para poder agarrarla), una palabra mas larga que 400 mm se acota, y los numeros raros no revientan', () => {
  assert.deepEqual(T.repartoAuto([0.5, 20], [0.5, 40], CAJA, [true, false]), [10, 40]);
  assert.deepEqual(T.repartoAuto([1, 1], [2, 2], CAJA), [4, 4], 'nunca menos de 4 mm');
  assert.deepEqual(T.repartoAuto([10], [9999], 0), [400], 'sin caja, 400 mm');
  assert.deepEqual(T.repartoAuto([10, 20], [40], CAJA), [], 'de distinto largo: nada');
  assert.deepEqual(T.repartoAuto([], [], CAJA), []);
  assert.deepEqual(T.repartoAuto([NaN, 20], [40, 60], CAJA), [], 'un numero que no lo es: nada');
});
await ok('repartoAuto: siempre cabe en la caja, entre 4 y 400 mm, con un decimal (500 casos al azar)', () => {
  let semilla = 7; const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
  for (let i = 0; i < 500; i++) {
    const n = 1 + Math.floor(azar() * 12), min = Array.from({ length: n }, () => 2 + azar() * 60), max = min.map((m) => m + azar() * 200), vac = min.map(() => azar() < 0.1);
    const caja = Math.floor((40 + azar() * 140) * 10) / 10, w = T.repartoAuto(min, max, caja, vac);
    assert.equal(w.length, n);
    assert.ok(suma(w) <= Math.max(caja, 4 * n) + 1e-9, `caso ${i}: suma ${suma(w)} caja ${caja}`);
    for (const x of w) assert.ok(x >= 4 && x <= 400 && Math.round(x * 10) / 10 === x, `caso ${i}: ${x}`);
  }
});
await ok('ajustarUna: la columna toma lo que pide lo escrito; si la tabla ya no cabe, las demas ceden desde lo que les sobra de su minimo; una mas angosta achica la tabla', () => {
  assert.deepEqual(T.ajustarUna([30, 30, 30], [10, 10, 10], [10, 20, 40], 2, CAJA), [30, 30, 40], 'cabe: las demas no se tocan');
  assert.deepEqual(T.ajustarUna([30, 30, 30], [10, 10, 10], [10, 20, 15], 2, CAJA), [30, 30, 15], 'mas angosta: la tabla se achica');
  const a = T.ajustarUna([30, 30, 30], [10, 10, 10], [10, 20, 60], 2, CAJA);
  assert.equal(a[2], 60); assert.ok(suma(a) <= CAJA && a[0] === a[1] && a[0] >= 10, JSON.stringify(a));
  const b = T.ajustarUna([30, 30, 30], [28, 28, 10], [28, 28, 90], 2, CAJA);
  assert.ok(suma(b) <= CAJA && b[0] >= 4 && b[2] <= 90, JSON.stringify(b));
  assert.ok(b[0] === 28 && b[1] === 28 || b[2] < 90, 'primero se achican las que tienen holgura sobre su minimo, despues la propia');
  const c = T.ajustarUna([30, 30], [10, 10], [10, 9999], 1, CAJA);
  assert.ok(c[1] <= 400 && suma(c) <= CAJA && c[0] >= 4, JSON.stringify(c));
});
await ok('ajustarUna: una columna vacia mide 10 mm; un indice que no existe no cambia nada', () => {
  assert.deepEqual(T.ajustarUna([30, 30], [1, 10], [1, 20], 0, CAJA, [true, false]), [10, 30]);
  for (const i of [-1, 2, 0.5, NaN]) assert.deepEqual(T.ajustarUna([30, 30], [10, 10], [20, 20], i, CAJA), [30, 30], String(i));
});
await ok('el ajuste esta cableado: AjusteTabla.js mide un clon fuera de pantalla con table-layout: auto despues de cargar las letras, y no toca el documento hasta tener las medidas', () => {
  const a = leer('src/scripts/portal/panel/dev/taller/AjusteTabla.js');
  assert.match(a, /document\.fonts\.ready/); assert.match(a, /table-layout/); assert.match(a, /min-content/); assert.match(a, /max-content/);
  assert.match(a, /cloneNode/); assert.ok(!/innerHTML\s*=/.test(a), 'nada de innerHTML');
  assert.match(leer('src/scripts/portal/panel/dev/taller/nodos/tabla.js'), /alDobleClic/);
  assert.match(leer('src/scripts/portal/panel/dev/taller/PanelTabla.js'), /ajustarTabla/);
});

console.log('etapa 5: una tabla angosta a la izquierda, o al centro');
await ok('alinear: solo «centro» se guarda (izquierda es lo de siempre y no lleva ni una clave); lo hostil no pasa', () => {
  assert.deepEqual(T.datos('table', { alinear: 'centro' }), { alinear: 'centro' });
  for (const nada of ['izquierda', '', 'derecha', 'CENTRO', 'center', 'auto', 1, null, undefined, {}, [], ['centro'], 'centro;color:red']) assert.deepEqual(T.datos('table', { alinear: nada }), {}, String(nada));
  assert.deepEqual(T.datos('table', { alinear: 'centro', pad: 3, descripcion: 'x' }), { pad: 3, alinear: 'centro', descripcion: 'x' });
});
await ok('una tabla centrada sale al PDF y al libro con su clase; una que no lo pide sale EXACTAMENTE como antes', () => {
  for (const modo of ['pdf', 'web']) {
    assert.equal(salida(tabla(base().content, { alinear: 'centro' }), modo).clase, 'tabla tabla--centro');
    assert.equal(salida(base(), modo).clase, 'tabla');
    assert.equal(salida(tabla(base().content, { alinear: 'izquierda' }), modo).clase, 'tabla', 'izquierda no cambia nada');
  }
  assert.deepEqual(JSON.parse(JSON.stringify(salida(tabla(base().content, { alinear: 'centro' })))).estilo, salida(base()).estilo, 'el ancho es el mismo: centrar no cambia las medidas');
});
await ok('el CSS del libro centra con margenes automaticos, solo para la clase, y lo demas del CSS de las tablas no cambia', () => {
  assert.match(T.CSS_TABLA, /\.libro \.tabla--centro \{ margin-left: auto; margin-right: auto; \}/);
  assert.ok(T.CSS_TABLA.indexOf('.libro .tabla--centro') > T.CSS_TABLA.indexOf('.libro .tabla { table-layout'), 'despues de la regla base (misma fuerza: manda la ultima)');
  assert.ok(!/!important|url\s*\(/.test(T.CSS_TABLA));
});
await ok('el editor: la alineacion de la tabla se pone, se deshace de un paso, viaja en el HTML y se limpia al pegar', () => {
  let e = estadoDe([cuadro(2, 2)]);
  const antes = JSON.stringify(e.doc.toJSON()), t = Op.tablaEn(enCelda(e, 0, 0));
  e = aplicar(e, Op.ponerEnTabla(e, t, { alinear: 'centro' }));
  assert.equal(Op.tablaEn(enCelda(e, 0, 0)).nodo.attrs.alinear, 'centro');
  assert.equal(JSON.stringify(orden(e, undo).estado.doc.toJSON()), antes, 'un solo Ctrl+Z');
  const lim = limpio([tabla(cuadro(1, 1).content, { alinear: 'centro' })]);
  assert.equal(lim.contenido.doc.content.find((n) => n.type === 'table').attrs.alinear, 'centro');
  const malo = limpio([tabla(cuadro(1, 1).content, { alinear: 'derecha;x' })]);
  assert.ok(!('alinear' in (malo.contenido.doc.content.find((n) => n.type === 'table').attrs || {})), 'lo que no es «centro» se tira al limpiar');
  assert.equal(limpio([lim.contenido.doc.content.find((n) => n.type === 'table')]).contenido.doc.content[0].attrs.alinear, 'centro', 'limpiar dos veces da lo mismo');
});
await ok('la vista de la mesa y el panel ponen y muestran la alineacion', () => {
  assert.match(leer('src/scripts/portal/panel/dev/taller/VistaTabla.js'), /tabla--centro/);
  assert.match(leer('src/scripts/portal/panel/dev/taller/nodos/tabla.js'), /alinear/);
  const panel = leer('src/scripts/portal/panel/dev/taller/PanelTabla.js'), tx = PORTAL_TEXTOS.es.panel.taller;
  assert.match(panel, /tablaPosGrupo/); assert.match(panel, /alinear: k/);
  for (const k of ['tablaPosGrupo', 'tablaPosIzq', 'tablaPosCentro', 'tablaPosIzqDicho', 'tablaPosCentroDicho', 'tablaPosAyuda']) assert.equal(typeof tx[k], 'string', k);
});

console.log('ronda de revision (impeccable, a11y, codigo): el panel, el ajuste y los tiradores');
await ok('«Medidas» mas liviano: tres acciones de a tres con palabra corta y nombre entero, «Esta columna», una sola linea de ayuda y el ancho solo cuando pasa', () => {
  const tx = PORTAL_TEXTOS.es.panel.taller, panel = leer('src/scripts/portal/panel/dev/taller/PanelTabla.js');
  assert.deepEqual([tx.tablaAlAnchoCorto, tx.tablaIgualesCorto, tx.tablaAjustarCorto], ['Hoja', 'Iguales', 'Contenido']);
  assert.deepEqual([tx.tablaAlAncho, tx.tablaIguales, tx.tablaAjustar], ['Al ancho de la hoja', 'Columnas iguales', 'Al contenido'], 'el nombre entero es el del boton');
  assert.equal(tx.tablaMedidasAyuda, 'Doble clic en un borde: la columna se ajusta a su texto.');
  assert.equal(tx.tablaEstaColumnaNombre, 'Ajustar esta columna');
  assert.ok(!('tablaPosAyuda' in tx) || !panel.includes('tablaPosAyuda'), 'la ayuda de «En la hoja» ya no se pinta: es la razon de aria-disabled');
  assert.match(panel, /tablaPosLlena/); assert.match(panel, /aria-disabled/);
  assert.deepEqual([tx.tablaAncho, tx.tablaAlto, tx.tablaAire, tx.tablaAnchoTablaCorto], ['Columna', 'Fila', 'Aire', 'Tabla'], 'los cuatro campos se llaman por lo que miden');
  assert.match(panel, /tablaAnchoColN/); assert.match(panel, /tablaAltoFilaN/);
  assert.equal(tx.tablaAnchoColN.replace('{n}', '2'), 'Ancho de la columna 2 (mm)');
  assert.ok(!/aviso\.setAttribute\('role', 'status'\)/.test(panel), 'el aviso del ancho ya no es role=status (se decia dos veces)');
  assert.match(panel, /avisadoPos/, 'el aviso de que la tabla pasa de la hoja se dice una vez');
});
await ok('los campos: un cambio que no cambia nada dice «Ya está así» y devuelve el valor; «Fila» mas baja que el texto dice lo mismo que el arrastre', () => {
  const panel = leer('src/scripts/portal/panel/dev/taller/PanelTabla.js');
  assert.match(panel, /=== 'igual'\) \{ i\.value = texto\(ahora \? ahora\(\) : valor\); this\.decir\(this\.prop\.tx\.tablaYaAsi\)/);
  assert.match(panel, /i\.removeAttribute\('aria-invalid'\)/);
  assert.match(panel, /escribirAlto/); assert.match(panel, /tablaMasBajoNo/); assert.match(panel, /naturalDeFila/);
  assert.match(panel, /partes\.join\(' '\)/, 'lo acotado y lo que ceden las demas, en un solo aviso');
});
await ok('el ajuste a lo escrito: ocupado a la vista, un solo ajuste a la vez, «Midiendo…» solo si tarda, y todo fallo dicho', () => {
  const a = leer('src/scripts/portal/panel/dev/taller/AjusteTabla.js'), panel = leer('src/scripts/portal/panel/dev/taller/PanelTabla.js'), tx = PORTAL_TEXTOS.es.panel.taller;
  assert.match(a, /const ocupadas = new WeakSet\(\)/); assert.match(a, /ocupadas\.has\(view\)/); assert.match(a, /\} finally \{/); assert.match(a, /setTimeout\(\(\) => decir\(mesa, tx\.tablaMidiendo\), 400\)/);
  assert.match(a, /catch \(e\) \{\s*decir\(mesa, tx\.tablaAjusteFallo\)/);
  assert.ok(a.indexOf('await letrasListas()') < a.lastIndexOf('medirColumnas(view, t, tablaDom)'), 'primero se esperan las letras y despues se mira la tabla de ahora');
  assert.ok(!/await medirColumnas/.test(a), 'medir no espera: no hay tabla vieja entre una cosa y otra');
  assert.match(panel, /aria-busy/); assert.match(panel, /\.catch\(\(\) => this\.decir/); assert.match(panel, /ajustarAhora/); assert.match(panel, /data-ajuste|dataset\.ajuste/);
  for (const k of ['tablaMidiendo', 'tablaAjusteCambio', 'tablaPosLlena', 'tablaEstaColumna']) assert.equal(typeof tx[k], 'string', k);
  assert.equal(tx.tablaMidiendo, 'Midiendo…'); assert.equal(tx.tablaAjusteCambio, 'La tabla cambió; intenta otra vez.');
});
await ok('el arrastre: un solo puntero, «Más bajo no» una vez por arrastre, «Cancelado» con Escape, y la tabla centrada compensa el doble recorrido', () => {
  const a = leer('src/scripts/portal/panel/dev/taller/ArrastreTabla.js');
  assert.match(a, /pid: e\.pointerId/); assert.match(a, /ev\.pointerId !== a\.pid/);
  assert.ok(!/if \(!a\.pideMenos\) a\.avisado = false/.test(a), 'se dice una vez por arrastre');
  assert.match(a, /decir\(tx\.cancelado\)/);
  assert.match(a, /tabla--centro'\)\) a\.k \*= 2/);
});

console.log('el cableado');
await ok('el estilo de la mesa esta cargado y el HTML pegado de afuera no trae atributos peligrosos a las celdas', () => {
  assert.match(leer('src/components/portal/Panel.astro'), /taller-tabla\.css/);
  const css = leer('src/styles/taller-tabla.css');
  assert.ok(!/!important|url\s*\(/.test(css));
  assert.ok(css.includes('table-header-group') && css.includes('display: contents'));
});
/* ---- Un boton en una celda va a donde se le manda (2026-12-08: «mandar el boton al centro o al otro lado no me deja, se queda donde se puso») ----
   La causa: `.libro .tabla .boton { margin: .3em 0 }` (3 clases) borraba `margin-left/right: auto` de `.libro .boton--centro` y
   `--derecha` (2 clases). Se prueba la CASCADA del css del libro (el mismo de la mesa y del PDF), no el texto de una regla. */
function cascada(css, cadena, propiedad) {
  const separar = (s) => s.trim().split(/\s*(>)\s*|\s+/).filter(Boolean);
  const compuesto = (t) => { const m = /^([a-z0-9]*)((?:\.[\w-]+)*)$/.exec(t); return m ? { tag: m[1], clases: m[2].split('.').filter(Boolean) } : null; };
  const calza = (c, n) => (!c.tag || c.tag === n.tag) && c.clases.every((k) => (n.clases || []).includes(k));
  const casa = (toks, i, j) => { /* toks[i] es un compuesto; cadena[j] su elemento */
    if (!calza(toks[i], cadena[j])) return false;
    if (i === 0) return true;
    const dir = toks[i - 1] === '>';
    const k = dir ? i - 2 : i - 1;
    if (dir) return j > 0 && casa(toks, k, j - 1);
    for (let a = j - 1; a >= 0; a--) if (casa(toks, k, a)) return true;
    return false;
  };
  const lado = { 'margin-left': 3, 'margin-right': 1, 'margin-top': 0, 'margin-bottom': 2 };
  const ganadoras = [];
  let orden = 0;
  for (const [, sel, cuerpo] of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    for (const uno of sel.split(',')) {
      if (uno.includes(':')) continue;
      const toks = separar(uno).map((t) => (t === '>' ? t : compuesto(t)));
      if (toks.some((t) => !t)) continue;
      const partes = toks.filter((t) => t !== '>'), fuerza = partes.reduce((s, t) => s + t.clases.length * 10 + (t.tag ? 1 : 0), 0);
      if (!casa(toks, toks.length - 1, cadena.length - 1)) continue;
      for (const dec of cuerpo.split(';')) {
        const [k, ...v] = dec.split(':'), nombre = (k || '').trim(), valor = v.join(':').trim();
        if (!nombre) continue;
        let valores = null;
        if (nombre === propiedad) valores = valor;
        else if (nombre === 'margin' && propiedad in lado) { const w = valor.split(/\s+/), t = w.length === 1 ? [w[0], w[0], w[0], w[0]] : w.length === 2 ? [w[0], w[1], w[0], w[1]] : w.length === 3 ? [w[0], w[1], w[2], w[1]] : w; valores = t[lado[propiedad]]; }
        if (valores !== null) ganadoras.push({ fuerza, orden: orden++, valor: valores });
      }
    }
  }
  ganadoras.sort((a, b) => a.fuerza - b.fuerza || a.orden - b.orden);
  return ganadoras.length ? ganadoras[ganadoras.length - 1].valor : undefined;
}
const hoja = (extra = []) => [{ tag: 'div', clases: ['libro'] }, { tag: 'table', clases: ['tabla'] }, { tag: 'tbody', clases: [] }, { tag: 'tr', clases: [] }, { tag: 'td', clases: [] }, ...extra];
await ok('la cascada de prueba entiende el css del libro (un boton suelto en la pagina: centro y derecha ya funcionan)', () => {
  const css = cssLibro({});
  const fuera = (c) => [{ tag: 'div', clases: ['libro'] }, { tag: 'div', clases: ['boton', ...c] }];
  assert.equal(cascada(css, fuera(['boton--centro']), 'margin-left'), 'auto'); assert.equal(cascada(css, fuera(['boton--centro']), 'margin-right'), 'auto');
  assert.equal(cascada(css, fuera(['boton--derecha']), 'margin-left'), 'auto'); assert.notEqual(cascada(css, fuera(['boton--derecha']), 'margin-right'), 'auto');
  assert.equal(cascada(css, fuera([]), 'margin-left'), '0', 'sin lugar: a la izquierda');
});
await ok('un boton en una celda: «Centrar» y «A la derecha» ganan sobre el margen de la tabla (la cascada del css del libro)', () => {
  const css = cssLibro({});
  const c = hoja([{ tag: 'div', clases: ['boton', 'boton--centro'] }]), d = hoja([{ tag: 'div', clases: ['boton', 'boton--derecha'] }]), i = hoja([{ tag: 'div', clases: ['boton'] }]);
  assert.equal(cascada(css, c, 'margin-left'), 'auto', 'centro: margen izquierdo auto'); assert.equal(cascada(css, c, 'margin-right'), 'auto', 'centro: margen derecho auto');
  assert.equal(cascada(css, d, 'margin-left'), 'auto', 'derecha: margen izquierdo auto'); assert.notEqual(cascada(css, d, 'margin-right'), 'auto', 'derecha: el derecho no es auto');
  assert.notEqual(cascada(css, i, 'margin-left'), 'auto', 'a la izquierda: nada de auto'); assert.notEqual(cascada(css, i, 'margin-right'), 'auto');
});
await ok('el boton de una celda guarda su aire de arriba y de abajo (.3em) y con icono tambien se manda', () => {
  const css = cssLibro({});
  for (const clases of [['boton'], ['boton', 'boton--centro'], ['boton', 'boton--derecha'], ['boton', 'boton--icono', 'boton--centro'], ['boton', 'boton--duo', 'boton--derecha']]) {
    const e = hoja([{ tag: 'a', clases }]);
    assert.equal(cascada(css, e, 'margin-top'), '.3em', clases.join(' ')); assert.equal(cascada(css, e, 'margin-bottom'), '.3em', clases.join(' '));
    if (clases.includes('boton--centro')) assert.equal(cascada(css, e, 'margin-left'), 'auto', clases.join(' '));
    if (clases.includes('boton--derecha')) assert.equal(cascada(css, e, 'margin-left'), 'auto', clases.join(' '));
  }
});
await ok('ninguna regla de la tabla toca el margen de la izquierda ni el de la derecha de un boton (lo manda su lugar)', () => {
  for (const [, sel, cuerpo] of T.CSS_TABLA.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/\.boton/.test(sel)) continue;
    /* las que siguen a una celda alineada (`.tb-al-centro > .boton`, 2026-12-08) SI mandan izquierda y derecha: es su trabajo, y las prueba la cascada de arriba */
    if (sel.split(',').every((u) => /\.tb-al-(centro|derecha) > \.boton/.test(u))) continue;
    assert.ok(!/(^|[;\s])margin-(left|right|inline[\w-]*)\s*:/.test(cuerpo), `${sel.trim()} pisa el lugar del boton: ${cuerpo.trim()}`);
    assert.ok(!/(^|[;\s])margin\s*:/.test(cuerpo), `${sel.trim()} usa la abreviatura margin: borra izquierda y derecha (usar margin-top y margin-bottom)`);
  }
});
await ok('el lugar del boton de una celda se guarda y sale al PDF y a la web con su clase (centro, derecha, izquierda)', () => {
  for (const [alinear, clase] of [['centro', 'boton boton--centro'], ['derecha', 'boton boton--derecha'], ['', 'boton']]) {
    const t = tabla([fila([{ type: 'tableCell', attrs: {}, content: [{ type: 'boton', attrs: { texto: 'Ir', accion: 'enlace', enlace: 'https://fraterni.co/x', alinear, suelto: { dx: 4, dy: 4, rot: 0 } } }] }])]);
    const guardado = limpio([t]).contenido.doc.content[0].content[0].content[0].content[0];
    assert.equal(guardado.attrs.alinear, alinear, `se guarda «${alinear}»`); assert.equal(guardado.attrs.suelto, null, 'en una celda va en su linea');
    for (const s of ['pdf', 'web']) {
      const x = aNodos(limpio([t]).contenido, s)[0], b = []; recorrer(x, (n) => { if (/\bboton\b/.test(n.clase || '')) b.push(n); });
      assert.equal(b.length, 1, s); assert.equal(b[0].clase, clase, `${s}: ${b[0].clase}`);
    }
  }
});
await ok('el texto de una celda y el de un encabezado siguen el lugar de su parrafo y de su celda (text-align heredado)', () => {
  assert.match(T.CSS_TABLA, /\.libro \.tabla td, \.libro \.tabla th \{[^}]*text-align: inherit/, 'la celda no fuerza la izquierda');
  const x = salida(tabla([fila([cel('a', { alinear: 'centro' }, 'tableHeader'), cel('b', { alinear: 'derecha' })])]));
  const trs = []; recorrer(x, (n) => { if (n.tag === 'th' || n.tag === 'td') trs.push(n); });
  assert.deepEqual(trs.map((n) => n.estilo['text-align']), ['center', 'right']);
  const p = aNodos(limpio([tabla([fila([{ type: 'tableCell', attrs: {}, content: [par('c', { attrs: { alinear: 'centro' } })] }, { type: 'tableHeader', attrs: {}, content: [par('d', { attrs: { alinear: 'derecha' } })] }])])]).contenido, 'pdf')[0], ps = [];
  recorrer(p, (n) => { if (n.tag === 'p') ps.push(n.estilo['text-align']); });
  assert.deepEqual(ps, ['center', 'right']);
});
/* ---- El boton sigue a su celda, y la cinta manda al boton elegido (2026-12-08) ----
   «Cuando centras o alineas una CELDA el boton tambien sigue a la celda» (si no tiene su propio lugar) y «los botones de alinear de la cinta mueven el boton elegido, como en Word».
   La celda dice su alineacion con una clase (`tb-al-centro`, `tb-al-derecha`): un css no puede leer el `text-align` de su celda. Un boton con lugar propio
   (izquierda, centro, derecha) gana; sin lugar (`''`, los de antes) sigue a su celda. Fuera de una tabla nada cambia. */
const celdaClases = (celda) => (celda === 'centro' ? ['tb-al-centro'] : celda === 'derecha' ? ['tb-al-derecha'] : []);
const cadenaBoton = (celda, lugar, tag = 'div') => [{ tag: 'div', clases: ['libro'] }, { tag: 'table', clases: ['tabla'] }, { tag: 'tbody', clases: [] }, { tag: 'tr', clases: [] }, { tag: 'td', clases: celdaClases(celda) }, { tag, clases: ['boton', ...(lugar ? [`boton--${lugar}`] : [])] }];
/* Donde cae el boton segun los margenes que le tocan: los dos auto, centro; solo el izquierdo, derecha; si no, izquierda */
const dondeCae = (css, cadena) => {
  const i = cascada(css, cadena, 'margin-left'), d = cascada(css, cadena, 'margin-right');
  return i === 'auto' && d === 'auto' ? 'centro' : i === 'auto' ? 'derecha' : 'izquierda';
};
await ok('la celda lleva su alineacion en una clase: centro y derecha si, izquierda, justificado y sin alinear no (th y td, junto a las lineas de afuera)', () => {
  const x = salida(tabla([fila([cel('a', { alinear: 'centro' }, 'tableHeader'), cel('b', { alinear: 'derecha' }, 'tableHeader'), cel('x', {}, 'tableHeader')]), fila([cel('c', { alinear: 'centro' }), cel('d', { alinear: 'derecha' }), cel('e', { alinear: 'izquierda' })]), fila([cel('f', { alinear: 'justificado' }), cel('g'), cel('h')])]));
  const celdas = []; recorrer(x, (n) => { if (n.tag === 'th' || n.tag === 'td') celdas.push(n); });
  assert.deepEqual(celdas.map((n) => n.clase.split(' ').filter((k) => k.startsWith('tb-al-')).join('')), ['tb-al-centro', 'tb-al-derecha', '', 'tb-al-centro', 'tb-al-derecha', '', '', '', '']);
  assert.ok(celdas[0].clase.split(' ').includes('tb-c0') && celdas[0].clase.split(' ').includes('tb-r0'), 'las lineas de afuera siguen donde estaban');
  assert.deepEqual(celdas[3].clase.split(' ').filter(Boolean), ['tb-c0', 'tb-al-centro']);
  for (const s of ['pdf', 'web']) { const y = salida(tabla([fila([cel('z', { alinear: 'derecha' })])]), s), c = []; recorrer(y, (n) => { if (n.tag === 'td') c.push(n.clase); }); assert.match(c[0], /tb-al-derecha/, s); }
});
await ok('el boton de una celda sin lugar propio sigue a su celda (centro y derecha); con lugar propio gana; fuera de una tabla nada cambia', () => {
  const css = cssLibro({});
  const esperado = (celda, lugar) => (lugar === 'centro' || lugar === 'derecha' ? lugar : lugar ? 'izquierda' : celda === 'centro' || celda === 'derecha' ? celda : 'izquierda');
  for (const celda of ['', 'izquierda', 'centro', 'derecha', 'justificado']) {
    for (const lugar of ['', 'izquierda', 'centro', 'derecha', 'justificado']) {
      const cadena = cadenaBoton(celda, lugar);
      assert.equal(dondeCae(css, cadena), esperado(celda, lugar), `celda «${celda || 'sin alinear'}», boton «${lugar || 'sin lugar'}»`);
      assert.equal(dondeCae(css, cadenaBoton(celda, lugar, 'a')), esperado(celda, lugar), 'un boton de enlace (a) igual');
    }
  }
  /* un lugar propio izquierda: sus dos margenes NO son auto aunque la celda este centrada o a la derecha */
  assert.notEqual(cascada(css, cadenaBoton('centro', 'izquierda'), 'margin-left'), 'auto'); assert.notEqual(cascada(css, cadenaBoton('centro', 'izquierda'), 'margin-right'), 'auto');
  assert.notEqual(cascada(css, cadenaBoton('derecha', 'izquierda'), 'margin-left'), 'auto');
  assert.notEqual(cascada(css, cadenaBoton('derecha', 'derecha'), 'margin-right'), 'auto', 'a la derecha: su margen derecho no es auto');
  assert.notEqual(cascada(css, cadenaBoton('centro', 'derecha'), 'margin-right'), 'auto', 'a la derecha en una celda centrada: tampoco');
  /* fuera de la tabla (la pagina) : lo de siempre */
  const fuera = (c) => [{ tag: 'div', clases: ['libro'] }, { tag: 'div', clases: ['boton', ...c] }];
  assert.deepEqual(['', 'boton--izquierda', 'boton--centro', 'boton--derecha', 'boton--justificado'].map((k) => dondeCae(css, fuera(k ? [k] : []))), ['izquierda', 'izquierda', 'centro', 'derecha', 'izquierda']);
});
await ok('lo de arriba y de abajo del boton de una celda sigue en .3em en una celda alineada (con icono y con Duolingo tambien)', () => {
  const css = cssLibro({});
  for (const celda of ['centro', 'derecha']) for (const k of [['boton'], ['boton', 'boton--icono', 'boton--centro'], ['boton', 'boton--duo', 'boton--izquierda']]) {
    const e = [...cadenaBoton(celda, '').slice(0, 5), { tag: 'a', clases: k }];
    assert.equal(cascada(css, e, 'margin-top'), '.3em', `${celda} ${k}`); assert.equal(cascada(css, e, 'margin-bottom'), '.3em', `${celda} ${k}`);
  }
});
await ok('las reglas nuevas solo tocan un boton que es hijo directo de una celda alineada: nunca margen de arriba o de abajo, nunca fuera de la tabla, nunca display', () => {
  const nuevas = [...T.CSS_TABLA.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => /tb-al-/.test(s));
  assert.ok(nuevas.length >= 2, 'hay reglas para las celdas alineadas');
  for (const [, sel, cuerpo] of nuevas) {
    assert.ok(sel.split(',').every((u) => /^\s*\.libro \.tabla \.tb-al-(centro|derecha) > \.boton/.test(u)), `solo botones directos de la celda: ${sel.trim()}`);
    assert.ok(!/(^|[;\s])(margin\s*:|margin-top|margin-bottom|display|width|float|position)/.test(cuerpo), `${sel.trim()} toca de mas: ${cuerpo.trim()}`);
    assert.ok(!/!important/.test(cuerpo));
  }
});
await ok('el lugar «izquierda» se guarda y sale con su clase; el vacio de siempre sale sin clase de lugar (un libro viejo no cambia)', () => {
  for (const [alinear, clase] of [['izquierda', 'boton boton--izquierda'], ['', 'boton'], ['centro', 'boton boton--centro']]) {
    const t = tabla([fila([{ type: 'tableCell', attrs: { alinear: 'centro' }, content: [{ type: 'boton', attrs: { texto: 'Ir', accion: 'enlace', enlace: 'https://fraterni.co/x', alinear } }] }])]);
    const guardado = limpio([t]).contenido.doc.content[0].content[0].content[0].content[0];
    assert.equal(guardado.attrs.alinear, alinear);
    for (const s of ['pdf', 'web']) { const b = []; recorrer(aNodos(limpio([t]).contenido, s)[0], (n) => { if (/\bboton\b/.test(n.clase || '')) b.push(n.clase); }); assert.deepEqual(b, [clase], s); }
  }
});
await ok('la mesa pone la MISMA clase a la celda (toDOM) y claseDeCelda no deja pasar nada raro', () => {
  for (const [alinear, clase] of [['centro', 'tb-al-centro'], ['derecha', 'tb-al-derecha'], ['izquierda', undefined], ['justificado', undefined], ['', undefined], [undefined, undefined], ['url(x)', undefined], ['centro" onclick="x', undefined]]) {
    assert.equal(T.claseDeCelda({ alinear }), clase || '', String(alinear));
    for (const tipo of ['tableCell', 'tableHeader']) {
      const dom = esquema.nodes[tipo].spec.toDOM(esquema.nodes[tipo].create(alinear === undefined ? {} : { alinear }));
      assert.equal(dom[1].class, clase, `${tipo} ${alinear}`);
    }
  }
  assert.equal(T.claseDeCelda(null), ''); assert.equal(T.claseDeCelda(undefined), '');
});
{
  const A = await imp('src/scripts/portal/panel/dev/taller/AlinearBoton.js');
  const { NodeSelection } = await imp('node_modules/@tiptap/pm/dist/state/index.js');
  const { Boton: BotonNodo } = await imp('src/scripts/portal/panel/dev/taller/nodos/boton.js');
  const esq = getSchema([SK.configure({ heading: { levels: [1, 2, 3] } }), BotonNodo, Imagen, Columna, Columnas, ...tablas(null)]);
  const boton = (a = {}) => ({ type: 'boton', attrs: { texto: 'Ir', accion: 'enlace', enlace: 'https://fraterni.co/x', ...a } });
  /* una vista de boton de mentira: lo que la mesa le da a la cinta (getPos, updateAttributes, node, dom) */
  const vistaDe = (attrs, celda = '') => {
    const llamadas = [], v = { node: { type: { name: 'boton' }, attrs: { alinear: '', suelto: null, ...attrs } }, dom: { closest: () => (celda ? { classList: { contains: (k) => k === `tb-al-${celda}` } } : null) }, llamadas, updateAttributes: (x, aparte) => { llamadas.push([x, aparte]); v.node = { ...v.node, attrs: { ...v.node.attrs, ...x } }; } };
    return v;
  };
  const caja = [];
  const decir = (t) => caja.push(t);
  await ok('lugarDeBoton: el propio, si no el de la celda (centro o derecha), si no la izquierda; suelto es suelto', () => {
    assert.equal(A.lugarDeBoton({ alinear: '' }, ''), 'izquierda'); assert.equal(A.lugarDeBoton({ alinear: '' }, 'centro'), 'centro'); assert.equal(A.lugarDeBoton({ alinear: '' }, 'derecha'), 'derecha');
    assert.equal(A.lugarDeBoton({ alinear: '' }, 'izquierda'), 'izquierda'); assert.equal(A.lugarDeBoton({ alinear: '' }, 'justificado'), 'izquierda');
    assert.equal(A.lugarDeBoton({ alinear: 'izquierda' }, 'centro'), 'izquierda'); assert.equal(A.lugarDeBoton({ alinear: 'derecha' }, 'centro'), 'derecha'); assert.equal(A.lugarDeBoton({ alinear: 'centro' }, 'derecha'), 'centro');
    assert.equal(A.lugarDeBoton({ alinear: 'justificado' }, 'centro'), 'izquierda', 'un justificado viejo es una linea a la izquierda');
    assert.equal(A.lugarDeBoton({ alinear: 'centro', suelto: { dx: 1, dy: 1, rot: 0 } }, 'centro'), 'suelto');
    assert.equal(A.lugarDeBoton(undefined, ''), 'izquierda'); assert.equal(A.lugarDeBoton(null, 'basura'), 'izquierda');
  });
  await ok('alinearDeCelda lee la clase de la celda de un boton (y nada fuera de una celda)', () => {
    assert.equal(A.alinearDeCelda(vistaDe({}, 'centro').dom), 'centro'); assert.equal(A.alinearDeCelda(vistaDe({}, 'derecha').dom), 'derecha');
    assert.equal(A.alinearDeCelda(vistaDe({}, '').dom), ''); assert.equal(A.alinearDeCelda(null), ''); assert.equal(A.alinearDeCelda({}), '');
  });
  await ok('lugarVisible: lo que marcan el panel y la cinta (el lugar de verdad: un boton sin lugar en una celda centrada marca «centro»)', () => {
    assert.equal(A.lugarVisible(vistaDe({}, 'centro')), 'centro'); assert.equal(A.lugarVisible(vistaDe({ alinear: 'izquierda' }, 'centro')), 'izquierda');
    assert.equal(A.lugarVisible(vistaDe({})), 'izquierda'); assert.equal(A.lugarVisible(vistaDe({ suelto: { dx: 0, dy: 0, rot: 0 } }, 'centro')), 'suelto');
  });
  await ok('botonDeCinta: el boton elegido, o el de una seleccion de nodo; un cursor de texto no es un boton', () => {
    const estado = EditorState.create({ doc: esq.nodeFromJSON({ type: 'doc', content: [par('Antes'), boton({ texto: 'Uno' }), par('Despues')] }) });
    const posBoton = estado.doc.child(0).nodeSize, v = vistaDe({});
    const sel = estado.apply(estado.tr.setSelection(NodeSelection.create(estado.doc, posBoton)));
    const ed = (st, vista) => ({ isEditable: true, state: st, view: { nodeDOM: () => (vista ? { vistaBoton: vista } : null) } });
    assert.equal(A.botonDeCinta(ed(sel, v), null), v, 'seleccion de nodo');
    assert.equal(A.botonDeCinta(ed(estado, v), null), null, 'cursor de texto');
    assert.equal(A.botonDeCinta(ed(estado, v), v), v, 'elegido con un clic');
    assert.equal(A.botonDeCinta(null, v), v, 'elegido, aunque la cinta no tenga editor');
    assert.equal(A.botonDeCinta(ed(sel, null), null), null, 'sin vista no hay a quien mandar');
    assert.equal(A.botonDeCinta({ ...ed(sel, v), isEditable: false }, null), null, 'una mesa que solo se mira no se toca');
    assert.equal(A.botonDeCinta(ed(estado, v), { node: { type: { name: 'imagen' } } }), null, 'una imagen elegida no es un boton');
    assert.equal(A.botonDeCinta(null, null), null);
  });
  await ok('alinearBotonDeCinta: izquierda, centro y derecha mandan al boton (su lugar y a su linea) en UN paso; el cursor del texto no se toca', () => {
    for (const [valor, lugar] of [['izquierda', 'izquierda'], ['centro', 'centro'], ['derecha', 'derecha']]) {
      const v = vistaDe({ alinear: '' }, 'centro');
      const hecho = A.alinearBotonDeCinta(null, v, valor, { decir, tx: {} });
      /* en una celda centrada un boton sin lugar YA esta en el centro: pedir «centro» lo hace propio (explicito), y es un solo cambio */
      assert.equal(hecho, true, valor); assert.equal(v.llamadas.length, 1, valor); assert.deepEqual(v.llamadas[0], [{ alinear: lugar, suelto: null }, true], `${valor}: un solo paso aparte`);
    }
    const sin = vistaDe({ alinear: 'derecha' });
    assert.equal(A.alinearBotonDeCinta(null, sin, 'derecha', { decir, tx: {} }), true); assert.equal(sin.llamadas.length, 0, 'ya estaba ahi: no se hace un paso de mas');
    const suelto = vistaDe({ alinear: 'centro', suelto: { dx: 3, dy: 3, rot: 0 } });
    A.alinearBotonDeCinta(null, suelto, 'centro', { decir, tx: {} }); assert.deepEqual(suelto.llamadas[0][0], { alinear: 'centro', suelto: null }, 'un boton suelto vuelve a su linea, igual que con «Dónde va»');
  });
  await ok('alinearBotonDeCinta: «Justificar» no mueve al boton ni al parrafo de al lado: lo dice y listo', () => {
    caja.length = 0;
    const v = vistaDe({}), tx = { botonNoJustifica: 'Un botón va a la izquierda, al centro o a la derecha.' };
    assert.equal(A.alinearBotonDeCinta(null, v, 'justificado', { decir, tx }), true, 'lo atiende la cinta del boton: no pasa al parrafo');
    assert.equal(v.llamadas.length, 0); assert.deepEqual(caja, [tx.botonNoJustifica]);
  });
  await ok('alinearBotonDeCinta: sin boton elegido devuelve false (la cinta alinea el texto como siempre)', () => {
    assert.equal(A.alinearBotonDeCinta(null, null, 'centro', { decir, tx: {} }), false);
    assert.equal(A.alinearBotonDeCinta(null, { node: { type: { name: 'imagen' } } }, 'centro', { decir, tx: {} }), false);
  });
  await ok('un boton elegido que ya no esta en la hoja (Ctrl+Z, tabla rehecha) no cuenta: la cinta vuelve a alinear el texto', () => {
    const muerto = { ...vistaDe({}), getPos: () => undefined }, roto = { ...vistaDe({}), getPos: () => { throw new Error('vista destruida'); } };
    const vivo = { ...vistaDe({}), getPos: () => 7 };
    assert.equal(A.botonDeCinta(null, muerto), null, 'getPos sin numero'); assert.equal(A.botonDeCinta(null, roto), null, 'getPos que falla');
    assert.equal(A.botonDeCinta(null, vivo), vivo, 'getPos con numero');
    assert.equal(A.alinearBotonDeCinta(null, muerto, 'centro', { decir, tx: {} }), false, 'la orden pasa al texto');
    assert.equal(muerto.llamadas.length, 0);
  });
}
await ok('el registro de tipos incluye la tabla y su parte de editor', () => {
  assert.match(leer('src/scripts/contenido/taller/tipos/indice.js'), /tabla/);
  assert.match(leer('src/scripts/portal/panel/dev/taller/Editor.js'), /tablas\(o\.mesa\)/);
});
await ok('la dependencia esta fijada (sin ^) y es solo del Taller', () => {
  const p = JSON.parse(leer('package.json'));
  assert.equal(p.dependencies['@tiptap/extension-table'], p.dependencies['@tiptap/core'], 'la misma version que el nucleo');
  assert.ok(!/[\^~]/.test(p.dependencies['@tiptap/extension-table']));
  const quien = [];
  for (const f of ['src/scripts/portal/panel/dev/taller/nodos/tabla.js']) if (leer(f).includes('@tiptap/extension-table')) quien.push(f);
  assert.deepEqual(quien, ['src/scripts/portal/panel/dev/taller/nodos/tabla.js']);
  assert.match(leer('THIRD-PARTY.md'), /extension-table/);
});
await ok('los textos del panel existen', () => {
  const tx = PORTAL_TEXTOS.es.panel.taller;
  for (const k of ['tabla', 'tablaMenu', 'tablaTope', 'tablaEstructura', 'unirCeldas', 'dividirCelda', 'filaEncabezado', 'borrarTabla', 'tablaAnchoCol', 'tablaAltoFila', 'tablaLineas', 'tablaGrosor', 'tablaImagen', 'botonNoJustifica']) assert.equal(typeof tx[k], 'string', k);
  for (const k of ['tabla', 'celdas', 'contorno', 'h', 'v', 'todas']) assert.equal(typeof tx.tablaAmbitos[k], 'string', k);
  for (const k of ['t', 'b', 'l', 'r']) assert.equal(typeof tx.tablaLados[k], 'string', k);
  for (const k of ['s', 'd', 'p', 'n']) assert.equal(typeof tx.tablaEstilos[k], 'string', k);
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
