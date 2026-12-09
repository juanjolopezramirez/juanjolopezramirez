/* PRUEBAS DE LOS EFECTOS DE LOS BOTONES DEL LIBRO, etapa E1 «Regla y sello» (pendientes/efectos-botones/plan-2026-12-08.md). Sin dependencias:

     node tools/test-efecto-boton.mjs

   Prueban: la regla pura (lector/efectoBoton.js: la cadena del libro, el sello de cada categoria, lo que lee el lector, las capas
   que se dibujan), su limpieza en ConfigPagina.notas.botones, el sello que el Taller escribe en el enlace de cada boton
   (tipos/boton.js → lector/botonEnPdf.js), la ida y vuelta por el enlace, que todo lo malo se tire, que los enlaces y los libros de
   antes sigan igual, que todo boton de enlace dentro de un libro pase por /ir/ (decision 3) y lo que pesa en la base (8000 bytes). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => readFileSync(path.join(raiz, ruta), 'utf8');

const E = await cargar('src/scripts/lector/efectoBoton.js');
const B = await cargar('src/scripts/lector/botonEnPdf.js');
const C = await cargar('src/scripts/lector/copiaEnPdf.js');
const BT = await cargar('src/scripts/contenido/taller/tipos/boton.js');
const { aNodos, limpiarContenido } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const { ConfigPagina, PAGINA_BYTES_MAX } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { POR_NODO } = await cargar('src/scripts/contenido/taller/tipos/indice.js');
const { hrefDeHoja } = await cargar('src/scripts/contenido/taller/armar.js');
const PE = await cargar('src/scripts/contenido/taller/PaginasEdicion.js');

let n = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};

/* El libro de prueba: la hoja y el papel que pone hoja.js al armar el PDF */
const hoja = { paginaMm: { anchoMm: 148, altoMm: 210 }, cuerpo: { tamanoPt: 11, fuente: 'Young Serif' }, papelCapitulo: '#fbf8f1', idioma: 'es' };
const doc = (...attrs) => ({ type: 'doc', content: attrs.map((a) => ({ type: 'boton', attrs: a })) });
const COPIAR = { texto: 'Copiar', accion: 'copiar', copia: 'Hola mundo' };
const PROMPT = { texto: 'Prompt', accion: 'copiar', que: 'prompt', copia: 'Actua como un tutor.' };
const WEB = { texto: 'Abrir', accion: 'enlace', enlace: 'https://a.co/x?y=1' };
const DUO = { texto: 'Verde', accion: 'enlace', enlace: 'https://a.co/', aspecto: { estilo: 'duolingo' }, fondo: '#58cc02' };
const href = (a, o = hoja, salida = 'pdf') => aNodos(doc(a), salida, o)[0].attrs.href;
const aspectoDe = (h) => B.aspectoDeBoton(h);
const libro = (botones) => new ConfigPagina({ notas: { botones } }).notas;

console.log('la regla pura (efectoBoton.js)');
await ok('las categorias: texto, prompt y web, y la de ir a una pagina reservada, en ese orden', () => {
  assert.deepEqual([...E.CATEGORIAS], ['texto', 'prompt', 'web', 'pagina']);
  assert.ok(Object.isFrozen(E.CATEGORIAS));
  assert.equal(E.categoriaDeBoton({ accion: 'copiar', que: 'texto' }), 'texto');
  assert.equal(E.categoriaDeBoton({ accion: 'copiar' }), 'texto', 'un boton de antes (sin `que`) copia texto');
  assert.equal(E.categoriaDeBoton({ accion: 'copiar', que: 'prompt' }), 'prompt');
  assert.equal(E.categoriaDeBoton({ accion: 'enlace', que: 'prompt' }), 'web', '`que` solo cuenta al copiar');
  for (const x of [null, undefined, 7, 'copiar', [], {}, { accion: 'pagina' }, { accion: '__proto__' }]) assert.equal(E.categoriaDeBoton(x), '', String(x));
  assert.equal(E.categoriaDeEnlace('copiar', { q: 'p' }), 'prompt');
  assert.equal(E.categoriaDeEnlace('copiar', { q: 'x' }), 'texto');
  assert.equal(E.categoriaDeEnlace('copiar', null), 'texto');
  assert.equal(E.categoriaDeEnlace('ir', { q: 'p' }), 'web', 'un enlace a /ir/ es siempre una pagina web');
  assert.equal(E.categoriaDeEnlace('otra', null), '');
});
await ok('la cadena del libro: cuatro cifras 0-3 (instruccion y anillos), y «0000» (lo recomendado) no se guarda', () => {
  assert.equal(E.limpiar(''), '');
  assert.equal(E.limpiar('0000'), '');
  assert.equal(E.limpiar('1230'), '1230');
  assert.equal(E.limpiar('3333'), '3333');
  assert.equal(E.limpiar('0003'), '0003', 'la ultima es la de ir a una pagina: ya tiene su sitio');
  assert.deepEqual(E.deLibro('1230'), { texto: 1, prompt: 2, web: 3, pagina: 0 });
  assert.deepEqual(E.deLibro(''), { texto: 0, prompt: 0, web: 0, pagina: 0 });
  assert.equal(E.aCadena({ texto: 1, prompt: 2, web: 3, pagina: 0 }), '1230');
  assert.equal(E.aCadena({}), '');
  assert.equal(E.aCadena({ texto: 0, prompt: 0, web: 0, pagina: 0 }), '');
  assert.equal(E.aCadena({ texto: 9, prompt: -1, web: 1.5, pagina: '2' }), '', 'lo que no es 0-3 entero es lo recomendado');
  assert.equal(E.aCadena(null), '');
  for (const c of ['1230', '0100', '3003', '']) assert.equal(E.limpiar(E.aCadena(E.deLibro(c))), c, `ida y vuelta de «${c}»`);
});
await ok('la cadena del libro: lo malo se tira entero (no se arregla a medias)', () => {
  for (const malo of [null, undefined, 0, 1230, true, [], ['1230'], {}, { toString: () => '1230' }, '123', '12300', '1234', '4000', '-100', '12 0', ' 1230', '1230 ', '1230\n', 'abcd', '١٢٣٤', '１２３０',
    '__proto__', 'constructor', '1,2,3', '1.20', '＋123', '12​30', '\u0000\u0000\u0000\u0000', 'x'.repeat(9000)]) {
    assert.equal(E.limpiar(malo), '', JSON.stringify(malo)?.slice(0, 30));
    assert.deepEqual(E.deLibro(malo), { texto: 0, prompt: 0, web: 0, pagina: 0 });
  }
});
await ok('el sello de cada categoria: el prompt dice `q`; todos dicen `ef` (0-3) para que el lector sepa que el libro es de ahora', () => {
  assert.deepEqual(E.sellos(''), { texto: { ef: 0 }, prompt: { q: 'p', ef: 0 }, web: { ef: 0 }, pagina: { ef: 0 } });
  assert.deepEqual(E.sellos('1230'), { texto: { ef: 1 }, prompt: { q: 'p', ef: 2 }, web: { ef: 3 }, pagina: { ef: 0 } });
  assert.deepEqual(E.sellos(['1230']), E.sellos(''), 'lo malo no cambia nada');
  assert.deepEqual(E.sello('prompt', '0000'), { q: 'p', ef: 0 });
  assert.deepEqual(E.sello('texto', '3000'), { ef: 3 });
  /* sin libro (quien arma nodos sin `notas`): ni `ef` (no se sabe que quiere el libro); el prompt si dice que es prompt */
  assert.deepEqual(E.sello('texto', undefined), {});
  assert.deepEqual(E.sello('prompt', undefined), { q: 'p' });
  assert.deepEqual(E.sello('', '0000'), {}, 'sin categoria no hay sello');
  assert.deepEqual(E.sello('__proto__', '0000'), {});
  assert.deepEqual(E.sello('constructor', '0000'), {});
  /* la salida no se comparte: cambiarla no cambia la siguiente */
  const a = E.sellos(''); a.texto.ef = 3;
  assert.equal(E.sellos('').texto.ef, 0);
});
await ok('el sello que llega en un enlace: solo `q` = «p» y `ef` entero de 0 a 3; todo lo demas se tira', () => {
  assert.deepEqual(E.limpiarSello({ q: 'p', ef: 2 }), { q: 'p', ef: 2 });
  assert.deepEqual(E.limpiarSello({ ef: 0 }), { ef: 0 });
  assert.deepEqual(E.limpiarSello({ q: 'p' }), { q: 'p' });
  assert.deepEqual(E.limpiarSello({}), {});
  for (const q of ['P', 'prompt', 't', '', 1, true, null, ['p'], { p: 1 }, 'p ', '<img>']) assert.equal(E.limpiarSello({ q }).q, undefined, JSON.stringify(q));
  for (const ef of [4, -1, 1.5, NaN, Infinity, '2', '', null, true, false, [2], { v: 2 }, 2 ** 53, 1e309]) assert.equal(E.limpiarSello({ ef }).ef, undefined, String(ef));
  for (const x of [null, undefined, 3, 'ef', [], [{ ef: 1 }], () => ({ ef: 1 })]) assert.deepEqual(E.limpiarSello(x), {}, String(x));
  /* lo heredado no vale: solo lo propio del objeto */
  assert.deepEqual(E.limpiarSello(Object.create({ ef: 2, q: 'p' })), {});
  assert.deepEqual(E.limpiarSello(JSON.parse('{"__proto__":{"ef":1},"ef":2}')), { ef: 2 });
  assert.ok(Object.keys(E.limpiarSello({ q: 'p', ef: 1, x: 'otra cosa', css: 'url(x)' })).every((k) => ['q', 'ef'].includes(k)));
});
await ok('lo que lee el lector: sin `ef` es un boton de antes (nada nuevo); con `ef`, lo que el libro pidio', () => {
  assert.equal(E.deSello(null), null);
  assert.equal(E.deSello({}), null);
  assert.equal(E.deSello({ q: 'p' }), null, 'solo `q` no basta: el libro no dijo nada de efectos');
  assert.equal(E.deSello(undefined), null);
  assert.equal(E.deSello('ef'), null);
  assert.deepEqual(E.deSello({ ef: 0 }), { instruccion: true, anillos: true });
  assert.deepEqual(E.deSello({ ef: 1 }), { instruccion: false, anillos: true });
  assert.deepEqual(E.deSello({ ef: 2 }), { instruccion: true, anillos: false });
  assert.deepEqual(E.deSello({ ef: 3 }), { instruccion: false, anillos: false });
  assert.equal(E.deSello({ ef: 9 }), null, 'un valor fuera de tope se tira, no se arregla');
  assert.equal(E.deSello({ ef: '1' }), null);
});
await ok('las capas que se dibujan: instruccion en todos los botones; anillos solo si el libro los quiere y sin «menos movimiento»', () => {
  const normal = E.deSello({ ef: 0 });
  for (const c of ['texto', 'prompt', 'web', 'pagina']) assert.deepEqual(E.capasDe(c, normal), { categoria: c, instruccion: true, anillos: true }, c);
  assert.deepEqual(E.capasDe('texto', normal, { reducido: true }), { categoria: 'texto', instruccion: true, anillos: false }, 'menos movimiento: no hay anillos y la instruccion se queda');
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 1 })), { categoria: 'web', instruccion: false, anillos: true });
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 2 })), { categoria: 'web', instruccion: true, anillos: false });
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 3 })), { categoria: 'web', instruccion: false, anillos: false });
  /* un boton de antes (sin sello) o una categoria que no existe: nada */
  const nada = (c) => ({ categoria: c, instruccion: false, anillos: false });
  assert.deepEqual(E.capasDe('texto', null), nada('texto'));
  for (const c of ['', 'otra', '__proto__', 'constructor', null, undefined, 3, {}]) assert.deepEqual(E.capasDe(c, normal), nada(''), String(c));
});

console.log('\nConfigPagina.notas.botones');
await ok('un libro sin eso (o con lo recomendado) guarda «»; lo malo, tambien; lo bueno queda', () => {
  assert.equal(new ConfigPagina({}).notas.botones, '');
  assert.equal(libro('0000').botones, '');
  assert.equal(libro('1230').botones, '1230');
  for (const malo of [null, 1230, '4444', 'abcd', '12', ['1230'], '1230 ', '__proto__']) assert.equal(libro(malo).botones, '', String(malo));
  assert.equal(new ConfigPagina({ notas: 'botones' }).notas.botones, '');
  assert.equal(new ConfigPagina({ notas: null }).notas.botones, '');
});
await ok('va dentro de `notas`, a continuacion del resaltado, y vuelve en aDatos y en una copia', () => {
  const ks = Object.keys(new ConfigPagina({}).notas);
  assert.equal(ks[ks.length - 1], 'botones');
  assert.equal(ks[ks.length - 2], 'resalte');
  const a = new ConfigPagina({ notas: { botones: '2010', resalte: 'zr30pa04' } }).aDatos().notas;
  assert.equal(a.botones, '2010');
  assert.equal(a.resalte, 'zr30pa04', 'el resaltado sigue donde estaba');
  assert.equal(new ConfigPagina(new ConfigPagina({ notas: { botones: '2010' } }).aDatos()).notas.botones, '2010');
  /* el Taller guarda un parche mezclado con lo que ya habia: `botones` sobrevive a editar el estilo de las notas */
  const viejo = new ConfigPagina({ notas: { botones: '2010' } });
  assert.equal(new ConfigPagina({ ...viejo.aDatos(), notas: { ...viejo.notas, letraVersos: 'lora' } }).notas.botones, '2010');
});
await ok('el peor caso: lo que pesa en la base (la clave y sus cuatro cifras) cabe en lo que quedaba', () => {
  const k = JSON.stringify('botones') + ': ' + JSON.stringify('3333');   // como lo escribe jsonb::text
  const bytes = new TextEncoder().encode(', ' + k).length;
  console.log(`      (la clave «botones» con «3333»: ${bytes} bytes de ${PAGINA_BYTES_MAX}; el peor caso completo lo mide test-marcas-notas.mjs)`);
  assert.ok(bytes <= 24, `${bytes} bytes`);
  assert.equal(new ConfigPagina({ notas: { botones: '3333' } }).notas.botones, '3333');
});

console.log('\nel sello en el enlace de cada boton');
await ok('`datosDeBoton` agrega `que` (texto o prompt); lo demas es texto; un boton de antes copia texto', () => {
  assert.equal(BT.datosDeBoton({ accion: 'copiar', copia: 'x' }).que, 'texto');
  assert.equal(BT.datosDeBoton({ accion: 'copiar', que: 'prompt', copia: 'x' }).que, 'prompt');
  assert.equal(BT.datosDeBoton({ que: 'texto' }).que, 'texto');
  for (const q of ['Prompt', 'PROMPT', 'web', '', 1, null, true, ['prompt'], { v: 'prompt' }, '__proto__', 'prompt ']) assert.equal(BT.datosDeBoton({ que: q }).que, 'texto', JSON.stringify(q));
  assert.equal(BT.datos('boton', { que: 'prompt' }).que, 'prompt');
  /* pasa por la limpieza de todo el libro: el `que` de un boton guardado llega a su enlace */
  const [b] = limpiarContenido(doc(PROMPT)).contenido.doc.content;
  assert.equal(b.attrs.que, 'prompt');
  const [v] = limpiarContenido(doc({ texto: 'Viejo', accion: 'copiar', copia: 'x' })).contenido.doc.content;
  assert.equal(v.attrs.que, 'texto', 'un boton guardado antes de esto sigue siendo de copiar texto');
});
await ok('el nodo del editor lista `que` con «texto» de partida (si no, se perderia en silencio al guardar)', () => {
  const f = leer('src/scripts/portal/panel/dev/taller/nodos/boton.js');
  assert.match(f, /const ATRIBUTOS = \{[^}]*\bque: 'texto'[^}]*\}/);
  for (const k of Object.keys(POR_NODO.get('boton').datos('boton', {}))) assert.ok(new RegExp(`\\b${k}: `).test(f), `nodos/boton.js no lista «${k}»`);
});
await ok('un libro nuevo sin elegir nada: todo boton con aspecto lleva `ef` 0; el de copiar un prompt, tambien `q`', () => {
  const o = { ...hoja, notas: libro('') };
  const t = aspectoDe(href(COPIAR, o)), p = aspectoDe(href(PROMPT, o)), w = aspectoDe(href(WEB, o)), d = aspectoDe(href(DUO, o));
  assert.equal(t.ef, 0); assert.equal(t.q, undefined);
  assert.equal(p.ef, 0); assert.equal(p.q, 'p');
  assert.equal(w.ef, 0); assert.equal(w.q, undefined);
  assert.equal(d.ef, 0);
  assert.equal(t.k, 'Copiado');
  assert.equal(p.k, 'Prompt copiado', 'la cara del boton dice lo que paso');
  assert.equal(aspectoDe(href(PROMPT, { ...o, idioma: 'en' })).k, 'Prompt copied');
  assert.equal(aspectoDe(href(COPIAR, { ...o, idioma: 'en' })).k, 'Copied');
});
await ok('lo que el libro eligio llega a cada categoria (y solo a ella)', () => {
  const o = { ...hoja, notas: libro('1230') };
  assert.equal(aspectoDe(href(COPIAR, o)).ef, 1);
  assert.equal(aspectoDe(href(PROMPT, o)).ef, 2);
  assert.equal(aspectoDe(href(WEB, o)).ef, 3);
  assert.equal(aspectoDe(href(DUO, o)).ef, 3, 'el «Duolingo» tambien es una pagina web');
  /* ida y vuelta hasta lo que lee el lector */
  assert.deepEqual(E.deSello(aspectoDe(href(PROMPT, o))), { instruccion: true, anillos: false });
  assert.deepEqual(E.deSello(aspectoDe(href(WEB, o))), { instruccion: false, anillos: false });
  /* `notas` a mano y sucio: no rompe nada, vale lo recomendado */
  for (const notas of [{ botones: '4444' }, { botones: null }, {}, { botones: ['3333'] }]) assert.equal(aspectoDe(href(COPIAR, { ...hoja, notas })).ef, 0, JSON.stringify(notas));
  /* otros idiomas, mismas cifras */
  assert.equal(aspectoDe(href(COPIAR, { ...o, idioma: 'en' })).ef, 1);
});
await ok('sin libro (sin `notas`) no hay `ef`: el boton sale como siempre; el prompt solo dice que es prompt', () => {
  assert.equal(aspectoDe(href(COPIAR)).ef, undefined);
  assert.equal(aspectoDe(href(WEB)).ef, undefined);
  assert.equal(aspectoDe(href(PROMPT)).ef, undefined);
  assert.equal(aspectoDe(href(PROMPT)).q, 'p');
  assert.equal(E.deSello(aspectoDe(href(COPIAR))), null);
});
await ok('el sello llega por el PDF: copiar y /ir/ (con aspecto); en la web (el Taller y el lector) no hay enlace de boton', () => {
  const o = { ...hoja, notas: libro('0200') };
  const h1 = href(PROMPT, o), h2 = href(WEB, o);
  assert.ok(h1.startsWith('https://juanjolopezramirez.com/copiar/#t='));
  assert.ok(h2.startsWith('https://juanjolopezramirez.com/ir/#u='));
  assert.deepEqual(E.sello('prompt', '0200'), { q: 'p', ef: 2 });
  assert.equal(B.copiaDeEnlace(h1).aspecto.ef, 2);
  assert.equal(B.irDeEnlace(h2).aspecto.ef, 0);
  assert.ok(B.esEnlaceBoton(h1) && B.esEnlaceBoton(h2));
  /* lo que arma la hoja y los filtros del enlace privado aceptan los dos enlaces nuevos (con `q` y `ef`) */
  for (const h of [h1, h2]) assert.ok(hrefDeHoja(h) && PE.enlaceDePagina({ rect: [1, 1, 20, 10], href: h }, 100, 200, 1), h.slice(0, 50));
  const [r] = aNodos(doc(PROMPT), 'web', o);
  assert.equal(r.attrs['data-copiar'], PROMPT.copia);
  assert.equal(r.attrs.href, undefined, 'la web no lleva enlace de boton');
});
await ok('el aspecto cabe en su tope (700 letras) aun con `q` y `ef` en el peor caso razonable', () => {
  const peor = { e: 'duolingo', f: '#58cc02', c: '#ffffff', s: '#46a302', lh: 0.0123, rr: 0.00789, n: 1, x: 'W'.repeat(120), i: 'a'.repeat(24), l: 'izq', fu: 'A'.repeat(60), fs: 0.01755, pf: '#fbf8f1', k: 'Prompt copiado', bw: 0.00378, bc: '#123456', bl: 'rayado', o: 99, q: 'p', ef: 3 };
  const c = B.codigoDeAspecto(peor);
  assert.ok(c, 'cabe');
  console.log(`      (aspecto de un boton de 120 letras con todo: ${c.length} de ${B.ASPECTO_MAX})`);
  assert.ok(c.length <= B.ASPECTO_MAX - 80, `${c.length} letras: sin margen`);
  assert.deepEqual(B.aspectoDeCodigo(c).q, 'p');
  assert.equal(B.aspectoDeCodigo(c).ef, 3);
});

console.log('\nlo que llega (hostil)');
const aCodigo = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
await ok('un enlace con `q` o `ef` malos: se tiran esas claves y el boton sigue siendo el de siempre', () => {
  const mal = [{ q: 'x' }, { q: 'prompt' }, { q: 1 }, { ef: 7 }, { ef: -1 }, { ef: '2' }, { ef: 1.2 }, { ef: null }, { ef: [1] }, { q: { a: 1 }, ef: { b: 2 } }];
  for (const extra of mal) {
    const a = B.aspectoDeCodigo(aCodigo({ e: 'duolingo', f: '#58cc02', x: 'Ir', ...extra }));
    assert.ok(a, JSON.stringify(extra));
    assert.equal(a.q, undefined, JSON.stringify(extra));
    assert.equal(a.ef, undefined, JSON.stringify(extra));
    assert.equal(a.e, 'duolingo');
    assert.equal(E.deSello(a), null);
  }
  /* claves de mas y propiedades escondidas: no pasan */
  const a = B.aspectoDeCodigo(aCodigo({ e: 'base', ef: 1, evil: '<script>', css: 'url(x)', __proto__: { ef: 3 }, constructor: { ef: 3 } }));
  assert.deepEqual(Object.keys(a).sort(), ['e', 'ef']);
  assert.equal(Object.getPrototypeOf(a), null);
  const b = B.aspectoDeCodigo(Buffer.from('{"e":"base","__proto__":{"ef":3},"ef":2,"q":"p"}').toString('base64url'));
  assert.deepEqual([b.ef, b.q], [2, 'p']);
  assert.equal(({}).ef, undefined, 'nada se contamino');
});
await ok('un enlace con `q`/`ef` bien puesto se lee entero; el orden de las claves no cambia el enlace', () => {
  const a = { e: 'duolingo', f: '#58cc02', x: 'Ir', ef: 2, q: 'p' };
  const b = { q: 'p', ef: 2, x: 'Ir', f: '#58cc02', e: 'duolingo' };
  assert.equal(B.codigoDeAspecto(a), B.codigoDeAspecto(b), 'siempre el mismo orden');
  const r = B.aspectoDeCodigo(B.codigoDeAspecto(a));
  assert.deepEqual({ ...r }, { e: 'duolingo', f: '#58cc02', x: 'Ir', q: 'p', ef: 2 });
});

console.log('\nlo de antes sigue igual');
/* Los enlaces que escribia el sitio antes de esta etapa (sacados de origin/main = d1cce8d): un libro sin `notas` los vuelve a escribir igual */
const ANTES = {
  copiar: 'https://juanjolopezramirez.com/copiar/#t=Hola%20mundo&b=eyJlIjoiYmFzZSIsInJyIjowLjAwNzksIngiOiJDb3BpYXIiLCJmdSI6IllvdW5nIFNlcmlmIiwiZnMiOjAuMDE3NTUsInBmIjoiI2ZiZjhmMSIsImsiOiJDb3BpYWRvIn0',
  duolingo: 'https://juanjolopezramirez.com/ir/#u=https%3A%2F%2Fa.co%2F&b=eyJlIjoiZHVvbGluZ28iLCJmIjoiIzU4Y2MwMiIsImMiOiIjMTExMTExIiwicnIiOjAuMDA3OSwieCI6IlZlcmRlIiwiZnUiOiJZb3VuZyBTZXJpZiIsImZzIjowLjAxNzU1LCJwZiI6IiNmYmY4ZjEifQ',
  contorno: 'https://juanjolopezramirez.com/copiar/#t=Otro&b=eyJlIjoiY29udG9ybm8iLCJjIjoiIzEyMzQ1NiIsInJyIjoxLCJ4IjoiRG9sIiwiaSI6ImNvcGlhciIsImwiOiJpenEiLCJmdSI6IllvdW5nIFNlcmlmIiwiZnMiOjAuMDE3NTUsInBmIjoiI2ZiZjhmMSIsImsiOiJDb3BpYWRvIiwiYnciOjAuMDAzNzgsImJsIjoic29saWRvIiwibyI6NjB9'
};
const CONTORNO = { texto: 'Dol', accion: 'copiar', copia: 'Otro', aspecto: { estilo: 'contorno', borde: 3, radio: 'pildora', opacidad: 60 }, fondo: '#123456', icono: { nombre: 'copiar' } };
await ok('un enlace de antes se lee igual: sin `q` ni `ef`, y el lector no ve nada nuevo', () => {
  for (const h of Object.values(ANTES)) {
    const a = B.aspectoDeBoton(h);
    assert.ok(a && a.q === undefined && a.ef === undefined, h.slice(0, 60));
    assert.equal(E.deSello(a), null);
    assert.ok(B.esEnlaceBoton(h));
  }
  assert.equal(B.copiaDeEnlace(ANTES.copiar).texto, 'Hola mundo');
  assert.equal(B.irDeEnlace(ANTES.duolingo).url, 'https://a.co/');
  /* y el de antes de antes: copiar sin aspecto */
  assert.equal(C.textoDeCopia(C.enlaceDeCopia('x')), 'x');
  assert.equal(B.copiaDeEnlace(C.enlaceDeCopia('x')).aspecto, null);
  assert.equal(B.irDeEnlace(B.enlaceDeIr('https://a.co/')).aspecto, null);
});
await ok('el mismo aspecto, escrito por el codigo nuevo, da el enlace de antes (los botones sin sello no cambian ni una letra)', () => {
  for (const h of Object.values(ANTES)) {
    const a = B.aspectoDeBoton(h);
    const nuevo = B.codigoDeAspecto(a);
    assert.equal(h.endsWith('&b=' + nuevo), true, h.slice(0, 50));
  }
});
await ok('un libro armado sin `notas` escribe los mismos enlaces de copiar y «Duolingo» que antes', () => {
  assert.equal(href(COPIAR), ANTES.copiar);
  assert.equal(href(DUO), ANTES.duolingo);
  assert.equal(href(CONTORNO), ANTES.contorno);
});
await ok('un boton de copiar sin hoja (la mesa, una prueba) sigue siendo el enlace de siempre, sin aspecto', () => {
  const h = aNodos(doc(COPIAR), 'pdf', {})[0].attrs.href;
  assert.equal(h, C.enlaceDeCopia('Hola mundo'));
  assert.equal(B.aspectoDeBoton(h), null);
});

console.log('\ntodo boton de enlace dentro de un libro pasa por /ir/ (decision 3)');
await ok('un boton de enlace comun (sin «Duolingo») va por /ir/ con su aspecto; antes iba directo', () => {
  const h = href(WEB);
  assert.ok(h.startsWith('https://juanjolopezramirez.com/ir/#u='), h.slice(0, 60));
  const r = B.irDeEnlace(h);
  assert.equal(r.url, 'https://a.co/x?y=1');
  assert.equal(r.aspecto.e, 'base');
  assert.equal(r.aspecto.x, 'Abrir');
  assert.ok(h.length <= B.HREF_IR_MAX);
});
await ok('«Duolingo», «Contorno», «Texto», «Pildora» y con icono: todos por /ir/', () => {
  for (const estilo of ['relleno', 'contorno', 'texto', 'pildora', 'duolingo']) {
    const h = href({ texto: 'X', accion: 'enlace', enlace: 'https://a.co/', aspecto: { estilo }, fondo: '#58cc02' });
    assert.ok(B.irDeEnlace(h), estilo);
    assert.equal(B.irDeEnlace(h).aspecto.e, estilo);
  }
  assert.ok(B.irDeEnlace(href({ texto: '', accion: 'enlace', enlace: 'https://a.co/', icono: { nombre: 'flecha' }, lado: 'solo' })));
});
await ok('lo que el boton no deja pasar sigue sin pasar (sale sin accion), y lo que pasa vuelve igual por /ir/', () => {
  for (const malo of ['http://a.co/', 'javascript:alert(1)', 'data:text/html,x', '//a.co', 'https://u:p@a.co/', 'https://a.co/ x', 'https://a.co/"x', 'https://localhost/x', 'https://a.co/' + 'x'.repeat(600), '']) {
    const e = aNodos(doc({ texto: 'X', accion: 'enlace', enlace: malo }), 'pdf', hoja)[0];
    assert.equal(e.attrs.href, undefined, malo.slice(0, 30));       // sin enlace: sale sin accion, como siempre
    assert.equal(e.tag, 'div', malo.slice(0, 30));
  }
  for (const bueno of ['https://a.co/p?q=%22&r=ab#x', 'https://a.co/ñ', 'https://münchen.de/', 'https://a.co/' + 'x'.repeat(480), 'https://a.co/?u=https%3A%2F%2Fb.co%2F']) {
    const h = href({ texto: 'X', accion: 'enlace', enlace: bueno });
    const r = B.irDeEnlace(h);
    assert.ok(r, bueno.slice(0, 40));
    assert.equal(r.url, new URL(bueno).href, 'el mismo destino, ya normalizado');
    assert.ok(!/[ "<>]/.test(h), 'el enlace del boton no lleva espacios ni comillas');
  }
});
await ok('si /ir/ no puede escribir el enlace (su direccion ya escrita pasa de 2000 letras), el boton se queda con el enlace directo, no se rompe', () => {
  const largo = 'https://a.co/' + '😀'.repeat(170);          // 353 letras: el boton lo deja pasar; ya escrita pesa mas de 2000
  assert.ok(BT.enlaceDeBoton(largo), 'el boton lo acepta');
  assert.equal(B.enlaceDeIr(largo), null, '/ir/ no lo escribe');
  const e = aNodos(doc({ texto: 'X', accion: 'enlace', enlace: largo }), 'pdf', hoja)[0];
  assert.equal(e.tag, 'a');
  assert.equal(e.attrs.href, largo, 'directo, como antes');
});
await ok('«Ver como libro» y la mesa (salida web) no cambian: el enlace va directo', () => {
  const [w] = aNodos(doc(WEB), 'web', { ...hoja, notas: libro('') });
  assert.equal(w.attrs.href, WEB.enlace);
  assert.equal(aNodos(doc(WEB), 'pdf', {})[0].attrs.href, WEB.enlace, 'sin hoja, directo');
  assert.equal(BT.vaPorIr({ accion: 'enlace', enlace: 'https://a.co/' }), true);
  assert.equal(BT.vaPorIr({ accion: 'copiar', copia: 'x' }), false);
  assert.equal(BT.vaPorIr({ accion: 'enlace', enlace: '' }), false, 'un boton sin direccion no va a ninguna parte');
});
await ok('un boton de enlace en una pagina libre (suelto) tambien: lleva la hoja de su libro', () => {
  const libre = { type: 'doc', content: [{ type: 'paginaLibre', attrs: { nombre: 'P', objetos: [{ id: 'o-abcd1234', tipo: 'boton', x: 10, y: 10, w: 40, h: 8, rot: 0, tam: '12pt', texto: 'Abrir', accion: 'enlace', enlace: 'https://a.co/z' }] } }] };
  const arbol = aNodos(libre, 'pdf', { ...hoja, notas: libro('') });
  const hrefs = [];
  const buscar = (x) => { if (!x || typeof x !== 'object') return; if (x.attrs && typeof x.attrs.href === 'string') hrefs.push(x.attrs.href); (x.hijos || []).forEach(buscar); };
  arbol.forEach(buscar);
  assert.equal(hrefs.length, 1);
  assert.equal(B.irDeEnlace(hrefs[0]).url, 'https://a.co/z');
  assert.equal(B.irDeEnlace(hrefs[0]).aspecto.ef, 0);
});

console.log('\nel archivo de la regla');
await ok('la regla es pura: sin pagina, sin red, sin HTML escrito', () => {
  const f = leer('src/scripts/lector/efectoBoton.js');
  assert.ok(!/\b(document|window|fetch|localStorage|sessionStorage|innerHTML|XMLHttpRequest|eval)\b/.test(f.replace(/\/\*[\s\S]*?\*\//g, '')), 'toca la pagina');
  assert.ok(!/^import /m.test(f), 'no depende de nada');
});

console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
