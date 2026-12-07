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

console.log('el cableado');
await ok('el estilo de la mesa esta cargado y el HTML pegado de afuera no trae atributos peligrosos a las celdas', () => {
  assert.match(leer('src/components/portal/Panel.astro'), /taller-tabla\.css/);
  const css = leer('src/styles/taller-tabla.css');
  assert.ok(!/!important|url\s*\(/.test(css));
  assert.ok(css.includes('table-header-group') && css.includes('display: contents'));
});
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
  for (const k of ['tabla', 'tablaMenu', 'tablaTope', 'tablaEstructura', 'unirCeldas', 'dividirCelda', 'filaEncabezado', 'borrarTabla', 'tablaAnchoCol', 'tablaAltoFila', 'tablaLineas', 'tablaGrosor', 'tablaImagen']) assert.equal(typeof tx[k], 'string', k);
  for (const k of ['tabla', 'celdas', 'contorno', 'h', 'v', 'todas']) assert.equal(typeof tx.tablaAmbitos[k], 'string', k);
  for (const k of ['t', 'b', 'l', 'r']) assert.equal(typeof tx.tablaLados[k], 'string', k);
  for (const k of ['s', 'd', 'p', 'n']) assert.equal(typeof tx.tablaEstilos[k], 'string', k);
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
