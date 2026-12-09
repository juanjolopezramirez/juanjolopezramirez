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
const { hrefDeHoja, estiloSeguro: armarEstiloSeguro } = await cargar('src/scripts/contenido/taller/armar.js');
const PE = await cargar('src/scripts/contenido/taller/PaginasEdicion.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');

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
await ok('las categorias guardadas conservan su orden al activar el salto de página', () => {
  assert.deepEqual([...E.CATEGORIAS], ['texto', 'prompt', 'web', 'pagina']);
  assert.ok(Object.isFrozen(E.CATEGORIAS));
  assert.equal(E.categoriaDeBoton({ accion: 'copiar', que: 'texto' }), 'texto');
  assert.equal(E.categoriaDeBoton({ accion: 'copiar' }), 'texto', 'un boton de antes (sin `que`) copia texto');
  assert.equal(E.categoriaDeBoton({ accion: 'copiar', que: 'prompt' }), 'prompt');
  assert.equal(E.categoriaDeBoton({ accion: 'enlace', que: 'prompt' }), 'web', '`que` solo cuenta al copiar');
  assert.equal(E.categoriaDeBoton({ accion: 'pagina' }), 'pagina');
  assert.equal(E.categoriaDeBoton({ accion: 'libro' }), 'web');
  for (const x of [null, undefined, 7, 'copiar', [], {}, { accion: '__proto__' }]) assert.equal(E.categoriaDeBoton(x), '', String(x));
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
await ok('las capas que se dibujan: instruccion en todos los botones; ondas (anillos + brillo quieto) solo si el libro las quiere; sin «menos movimiento» no hay anillos pero el brillo se queda', () => {
  const normal = E.deSello({ ef: 0 });
  for (const c of ['texto', 'prompt', 'web', 'pagina']) assert.deepEqual(E.capasDe(c, normal), { categoria: c, instruccion: true, anillos: true, brillo: true }, c);
  assert.deepEqual(E.capasDe('texto', normal, { reducido: true }), { categoria: 'texto', instruccion: true, anillos: false, brillo: true }, 'menos movimiento: no hay anillos; la instruccion y el brillo quieto se quedan');
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 1 })), { categoria: 'web', instruccion: false, anillos: true, brillo: true });
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 2 })), { categoria: 'web', instruccion: true, anillos: false, brillo: false }, 'el segundo interruptor apaga las dos cosas');
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 3 })), { categoria: 'web', instruccion: false, anillos: false, brillo: false });
  assert.deepEqual(E.capasDe('web', E.deSello({ ef: 2 }), { reducido: true }), { categoria: 'web', instruccion: true, anillos: false, brillo: false });
  /* un boton de antes (sin sello) o una categoria que no existe: nada */
  const nada = (c) => ({ categoria: c, instruccion: false, anillos: false, brillo: false });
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

console.log('\nlos dos interruptores por categoria (la ventana «Efectos…» del Taller, etapa E3)');
await ok('una cifra 0-3 se lee como dos interruptores, y dos interruptores se escriben como una cifra', () => {
  assert.deepEqual(E.interruptores(0), { instruccion: true, anillos: true });
  assert.deepEqual(E.interruptores(1), { instruccion: false, anillos: true });
  assert.deepEqual(E.interruptores(2), { instruccion: true, anillos: false });
  assert.deepEqual(E.interruptores(3), { instruccion: false, anillos: false });
  for (const n of [0, 1, 2, 3]) assert.equal(E.deInterruptores(E.interruptores(n)), n, String(n));
  assert.equal(E.deInterruptores({ instruccion: true, anillos: true }), 0);
  assert.equal(E.deInterruptores({ instruccion: false, anillos: false }), 3);
  for (const x of [null, undefined, 5, 'x', [], {}]) assert.equal(E.deInterruptores(x), 0, String(x) + ': lo que no se entiende es lo recomendado');
  for (const n of [-1, 4, 1.5, NaN, '1', null, undefined, {}]) assert.deepEqual(E.interruptores(n), { instruccion: true, anillos: true }, String(n));
});
await ok('la ventana arma la cadena del libro con las cifras de sus categorias; todo encendido es «»', () => {
  const todo = { texto: { instruccion: true, anillos: true }, prompt: { instruccion: true, anillos: true }, web: { instruccion: true, anillos: true } };
  assert.equal(E.cadenaDeInterruptores(todo), '');
  assert.equal(E.cadenaDeInterruptores({ ...todo, prompt: { instruccion: false, anillos: true } }), '0100');
  assert.equal(E.cadenaDeInterruptores({ ...todo, web: { instruccion: false, anillos: false }, texto: { instruccion: true, anillos: false } }), '2030');
  /* la cuarta cifra (ir a una pagina, etapa E5) se conserva tal cual venia: la ventana no la toca */
  assert.equal(E.cadenaDeInterruptores({ ...todo, texto: { instruccion: false, anillos: true } }, '0003'), '1003');
  assert.equal(E.cadenaDeInterruptores(todo, '0003'), '0003');
  /* ida y vuelta con lo que lee el libro */
  for (const c of ['', '1230', '3333', '0100']) {
    const e = E.deLibro(c);
    const m = Object.fromEntries(['texto', 'prompt', 'web'].map((k) => [k, E.interruptores(e[k])]));
    assert.equal(E.cadenaDeInterruptores(m, c), E.limpiar(c), c);
  }
  assert.equal(E.cadenaDeInterruptores(null), '');
});

console.log('\nbotones tan anchos que solo caben debajo: el aire (etapa E3, «Sí, que deje aire»)');
const PARAM = { categoria: 'texto', anchoMm: 148, altoMm: 210, tamPt: 10.45, letras: 18, icono: false, solo: false, alinear: '' };
await ok('la colocacion de la instruccion es UNA sola funcion: el lector y el Taller la comparten (misma cuenta, no una parecida)', async () => {
  const L = await cargar('src/scripts/lector/efectoBotonLector.js');
  assert.equal(L.lugarDeInstruccion, E.lugarDeInstruccion, 'el lector usa la de la regla');
  assert.equal(L.tamanoDeInstruccion, E.tamanoDeInstruccion);
  assert.equal(typeof E.lugarDeInstruccion, 'function');
  const f = leer('src/scripts/lector/efectoBotonLector.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/function lugarDeInstruccion|function tamanoDeInstruccion/.test(f), 'el lector no tiene su propia copia');
});
await ok('un boton angosto (o de ancho normal) no pide aire; uno que llena la columna, si', () => {
  assert.equal(E.necesitaAire(PARAM), false, 'un «Copiar» de 18 letras');
  assert.equal(E.necesitaAire({ ...PARAM, letras: 30 }), false);
  assert.equal(E.necesitaAire({ ...PARAM, letras: 120 }), true, 'el texto mas largo que cabe en un boton: llena la columna');
  assert.equal(E.necesitaAire({ ...PARAM, letras: 120, alinear: 'centro' }), true);
  assert.equal(E.necesitaAire({ ...PARAM, letras: 120, alinear: 'derecha' }), true);
  /* de menos a mas: una vez que pide aire, mas ancho tampoco lo quita */
  let pidio = false;
  for (let n = 1; n <= 130; n++) { const v = E.necesitaAire({ ...PARAM, letras: n }); if (pidio) assert.equal(v, true, `${n} letras`); if (v) pidio = true; }
  assert.ok(pidio);
});
await ok('el umbral es el del lector: pide aire justo cuando, con la medida estimada, la instruccion no cabe a ningun lado', () => {
  for (const categoria of ['texto', 'prompt', 'web']) for (const alinear of ['', 'centro', 'derecha']) for (const anchoMm of [100, 148, 210]) for (const letras of [5, 20, 40, 60, 90, 120]) {
    const p = { ...PARAM, categoria, alinear, anchoMm, altoMm: Math.round(anchoMm * 1.42), letras };
    const abajo = E.AIRE_ANCHOS_PX.map((pw) => E.lugarDeInstruccion(E.entradaDeLugar(p, pw))).some((l) => l.lado === 'abajo');
    assert.equal(E.necesitaAire(p), abajo, JSON.stringify(p));
  }
  /* y esa funcion, con una instruccion que cabe de sobra, no baja nunca */
  assert.notEqual(E.lugarDeInstruccion({ ...E.entradaDeLugar(PARAM, 620), ancho: 40 }).lado, 'abajo');
  assert.ok(E.AIRE_ANCHOS_PX.length >= 2 && E.AIRE_ANCHOS_PX.every((x) => x > 100 && x < 1000));
});
await ok('lo que no es una categoria con instruccion, un boton de solo icono o medidas que no sirven: no pide aire (nunca un NaN)', () => {
  for (const categoria of ['', 'otra', '__proto__', null, undefined, 3]) assert.equal(E.necesitaAire({ ...PARAM, letras: 120, categoria }), false, String(categoria));
  assert.ok(E.aireEnPt(12, true) > E.aireEnPt(12));
  assert.equal(E.necesitaAire({ ...PARAM, letras: 120, solo: true, icono: true }), false, 'un boton de solo icono es angosto');
  for (const m of [{ anchoMm: 0 }, { anchoMm: NaN }, { altoMm: -1 }, { tamPt: 0 }, { tamPt: NaN }, { tamPt: 'x' }, { letras: NaN }, { letras: -3 }, { alinear: 'abajo' }]) assert.equal(typeof E.necesitaAire({ ...PARAM, ...m }), 'boolean', JSON.stringify(m));
  for (const x of [null, undefined, 5, 'x', []]) assert.equal(E.necesitaAire(x), false, String(x));
  assert.equal(E.necesitaAire({ ...PARAM, letras: 120, anchoMm: 30 }), false, 'una hoja sin columna: no se inventa nada');
});
await ok('el aire que se deja: un renglon mas de lo que ya habia, en pt de un decimal y dentro de lo que armar.js deja pasar', () => {
  assert.equal(E.AIRE_EM, 1.3);
  assert.equal(E.aireEnPt(10.45), 21.9, '(0,8 + 1,3) em de un boton de 10,45 pt');
  for (const t of [6, 8, 9.5, 10.45, 12, 14, 24, 100]) { const pt = E.aireEnPt(t); assert.ok(Number.isFinite(pt) && pt > 0 && pt <= 72, String(t)); assert.ok(armarEstiloSeguro('margin-bottom', `${pt}pt`), `${pt}pt`); }
  for (const t of [0, -1, NaN, 'x', null, undefined]) assert.equal(E.aireEnPt(t), 0, String(t));
});
await ok('el sello «ai»: solo con `ef` bueno y con la instruccion encendida; lo demas se tira', () => {
  assert.deepEqual(E.limpiarSello({ ef: 0, ai: 1 }), { ef: 0, ai: 1 });
  assert.deepEqual(E.limpiarSello({ q: 'p', ef: 2, ai: 1 }), { q: 'p', ef: 2, ai: 1 });
  assert.deepEqual(E.limpiarSello({ ef: 1, ai: 1 }), { ef: 1 }, 'sin instruccion no hay para quien dejar aire');
  assert.deepEqual(E.limpiarSello({ ef: 3, ai: 1 }), { ef: 3 });
  assert.deepEqual(E.limpiarSello({ ai: 1 }), {}, 'sin `ef` el boton es de antes: nada nuevo');
  for (const ai of [0, 2, -1, '1', true, null, [1], { a: 1 }, 1.5, NaN]) assert.equal(E.limpiarSello({ ef: 0, ai }).ai, undefined, JSON.stringify(ai));
  assert.deepEqual(E.limpiarSello(Object.create({ ai: 1, ef: 0 })), {});
  assert.deepEqual(E.limpiarSello(JSON.parse('{"__proto__":{"ai":1},"ef":0}')), { ef: 0 });
  /* lo que lee el lector: `conAire` */
  assert.equal(E.conAire({ ef: 0, ai: 1 }), true);
  assert.equal(E.conAire({ ef: 2, ai: 1 }), true);
  for (const x of [{ ef: 0 }, { ef: 1, ai: 1 }, { ai: 1 }, null, undefined, 'x', {}]) assert.equal(E.conAire(x), false, JSON.stringify(x));
  /* lo que ya leia el lector no cambia */
  assert.deepEqual(E.deSello({ ef: 0, ai: 1 }), { instruccion: true, anillos: true });
});

console.log('\nel aire en la exportacion (tipos/boton.js)');
const ANCHO = { texto: 'Copiar esta oracion larga para pegarla despues en la nota del cuaderno de la noche y leerla otra vez mañana en la mañana', accion: 'copiar', copia: 'Hola mundo' };
const ANCHO_WEB = { texto: 'Abrir la pagina donde esta todo el estudio de este libro con sus mapas y sus notas, paso a paso, sin prisa', accion: 'enlace', enlace: 'https://a.co/x?y=1' };
const nodoDe = (a, o = hoja) => aNodos(doc(a), 'pdf', o)[0];
await ok('un boton muy ancho de un libro nuevo: el sello dice «ai» y deja un renglon de aire debajo (margen en pt, solo en ese boton)', () => {
  const o = { ...hoja, notas: libro('') };
  for (const a of [ANCHO, ANCHO_WEB, { ...ANCHO, que: 'prompt' }]) {
    const n = nodoDe(a, o), asp = aspectoDe(n.attrs.href);
    assert.equal(asp.ai, 1, a.texto.slice(0, 12));
    assert.equal(asp.ef, 0);
    assert.equal(n.estilo['margin-bottom'], `${E.aireEnPt(10.45)}pt`);
  }
});
await ok('el libro apago la instruccion de esa categoria: ni sello ni aire', () => {
  for (const [a, c] of [[ANCHO, '1000'], [{ ...ANCHO, que: 'prompt' }, '0100'], [ANCHO_WEB, '0010'], [ANCHO, '3000']]) {
    const n = nodoDe(a, { ...hoja, notas: libro(c) }), asp = aspectoDe(n.attrs.href);
    assert.equal(asp.ai, undefined, c);
    assert.equal(n.estilo['margin-bottom'], undefined, c);
  }
  /* apagar solo los anillos deja el aire (la instruccion sigue) */
  const n = nodoDe(ANCHO, { ...hoja, notas: libro('2000') });
  assert.equal(aspectoDe(n.attrs.href).ai, 1);
  assert.ok(n.estilo['margin-bottom']);
  /* y lo que se apaga en una categoria no toca a otra */
  const m = nodoDe(ANCHO, { ...hoja, notas: libro('0300') });
  assert.equal(aspectoDe(m.attrs.href).ai, 1);
});
await ok('un boton angosto sale EXACTAMENTE como salia: sin «ai» y sin margen', () => {
  for (const a of [COPIAR, PROMPT, WEB, DUO, { ...COPIAR, texto: 'x'.repeat(30) }]) {
    const o = { ...hoja, notas: libro('') }, n = nodoDe(a, o);
    assert.equal(aspectoDe(n.attrs.href).ai, undefined, a.texto);
    assert.equal(n.estilo['margin-bottom'], undefined);
    assert.ok(!Object.keys(n.estilo).some((k) => /margin/.test(k)), 'ni un margen');
  }
});
await ok('un libro de antes (sin `notas`) y un boton sin hoja salen igual que antes aunque el boton sea muy ancho', () => {
  const n = nodoDe(ANCHO, hoja), asp = aspectoDe(n.attrs.href);
  assert.equal(asp.ai, undefined); assert.equal(asp.ef, undefined);
  assert.equal(n.estilo['margin-bottom'], undefined);
  assert.equal(BT.aspectoParaEnlace(BT.datosDeBoton(ANCHO)), null, 'sin hoja no hay aspecto');
  const web = aNodos(doc(ANCHO), 'web', { ...hoja, notas: libro('') })[0];
  assert.equal(web.estilo['margin-bottom'], undefined, 'la web no lleva aire');
});
await ok('un boton suelto o de pagina libre no va en el renglon del texto: no hay aire que dejar', () => {
  const o = { ...hoja, notas: libro('') };
  const suelto = { ...ANCHO, suelto: { dx: 0, dy: 0, rot: 0 } };
  const pieza = nodoDe(suelto, o).hijos[0];
  assert.equal(aspectoDe(pieza.attrs.href).ai, undefined);
  assert.equal(pieza.estilo['margin-bottom'], undefined);
  const obj = BT.conContextoBoton({ paginaMm: hoja.paginaMm, cuerpo: hoja.cuerpo, papel: '#fbf8f1', idioma: 'es', botones: '' }, () => BT.piezaDeBoton(BT.datosDeBoton(ANCHO), 'obj obj--boton boton', {}, false));
  assert.equal(aspectoDe(obj.attrs.href).ai, undefined);
  assert.equal(obj.estilo['margin-bottom'], undefined);
});
await ok('el centrado y el de la derecha tambien piden aire cuando llenan la columna; uno de 40 letras cabe con su instruccion al lado', () => {
  const o = { ...hoja, notas: libro('') };
  for (const alinear of ['centro', 'derecha', 'izquierda']) assert.equal(aspectoDe(nodoDe({ ...ANCHO, alinear }, o).attrs.href).ai, 1, alinear);
  assert.equal(aspectoDe(nodoDe({ ...COPIAR, texto: 'Copiar la oracion de la noche para pegarla' }, o).attrs.href).ai, undefined);
});
await ok('la mesa y el PDF dejan el mismo aire (si no, las paginas se cortarian distinto): una sola funcion con las mismas entradas', () => {
  const ctx = { paginaMm: hoja.paginaMm, cuerpo: hoja.cuerpo, botones: '' };
  const d = BT.datosDeBoton(ANCHO);
  assert.deepEqual(BT.estiloDeAire(d, ctx), { 'margin-bottom': `${E.aireEnPt(10.45)}pt` });
  assert.equal(nodoDe(ANCHO, { ...hoja, notas: libro('') }).estilo['margin-bottom'], BT.estiloDeAire(d, ctx)['margin-bottom']);
  assert.deepEqual(BT.estiloDeAire(BT.datosDeBoton(COPIAR), ctx), {});
  assert.deepEqual(BT.estiloDeAire(d, null), {}, 'sin libro no hay aire');
  assert.deepEqual(BT.estiloDeAire(d, { ...ctx, botones: '1000' }), {});
  assert.deepEqual(BT.estiloDeAire(d, { ...ctx, botones: undefined }), {}, 'sin lo que pidio el libro no se sabe: nada');
  assert.deepEqual(BT.estiloDeAire({ ...d, suelto: { dx: 1, dy: 1, rot: 0 } }, ctx), {});
  assert.deepEqual(BT.estiloDeAire(d, { ...ctx, paginaMm: null }), {});
  /* el cuerpo del libro cambia el tamaño del boton y con el, el aire */
  assert.equal(BT.estiloDeAire(d, { ...ctx, cuerpo: { tamanoPt: 14 } })['margin-bottom'], `${E.aireEnPt(14 * 0.95)}pt`);
  /* lo que arma la mesa pasa por la puerta de armar.js */
  assert.ok(armarEstiloSeguro('margin-bottom', BT.estiloDeAire(d, ctx)['margin-bottom']));
  /* la mesa lo pone en cada boton de su linea (nodos/boton.js) con lo que dice la configuracion del libro */
  const nodo = leer('src/scripts/portal/panel/dev/taller/nodos/boton.js');
  assert.match(nodo, /estiloDeAire\(/);
  assert.match(nodo, /ponerEstilo\(dom, \{ \.\.\.estiloDeBoton\(a\), \.\.\.estiloDeAire\(a, .*\) \}\)/, 'el boton en linea de la mesa lleva el mismo aire');
});
await ok('un caso real: «Christmas with The Chosen: Holy Night» (Duolingo, icono video) en una hoja de margenes de 30 mm llena la columna: pide aire y lo sella', () => {
  const real = { texto: 'Christmas with The Chosen: Holy Night', accion: 'enlace', enlace: 'https://example.com/chosen', aspecto: { estilo: 'duolingo' }, fondo: '#131732', color: '#ffffff', icono: { nombre: 'video' }, lado: 'izq' };
  const conMargen = { ...hoja, paginaMm: { anchoMm: 148, altoMm: 210, margenes: { sup: 20, inf: 22, izq: 30, der: 30 } }, papelCapitulo: '#fbfdff', notas: libro('') };
  const n = nodoDe(real, conMargen), asp = aspectoDe(n.attrs.href);
  assert.equal(asp.ai, 1, 'sello de aire');
  assert.equal(asp.ef, 0);
  assert.equal(asp.i, 'video');
  assert.equal(n.estilo['margin-bottom'], `${E.aireEnPt(10.45)}pt`);
  /* sin margenes (quien arma el libro no los pasa) se supone 18 mm: este boton igual pide aire, pero otros no. Por eso hoja.js tiene que pasarlos (prueba de abajo, con el camino real de hoja.js): la mesa y el PDF tienen que contar con lo mismo */
  assert.equal(aspectoDe(nodoDe(real, { ...conMargen, paginaMm: { anchoMm: 148, altoMm: 210 } }).attrs.href).ai, 1);
  /* la mesa lo ve igual si le pasan la configuracion */
  const cfg = new ConfigPagina({ anchoMm: 148, altoMm: 210, margenes: { sup: 20, inf: 22, izq: 30, der: 30 }, notas: { botones: '' } });
  assert.deepEqual(BT.estiloDeAire(BT.datosDeBoton(real), BT.contextoDeConfig(cfg)), { 'margin-bottom': `${E.aireEnPt(10.45)}pt` });
  assert.equal(BT.contextoDeConfig(null), null);
  assert.equal(BT.contextoDeConfig(cfg).paginaMm.margenes.izq, 30);
});
await ok('el camino REAL de hoja.js (aHoja) cuenta el aire con los margenes de la hoja, igual que la mesa (contextoDeConfig): con 25 mm de margen', () => {
  const pagina = { anchoMm: 148, altoMm: 210, margenes: { sup: 20, inf: 22, izq: 25, der: 25 }, notas: { botones: '' } };
  const cfg = new ConfigPagina(pagina), ctxMesa = BT.contextoDeConfig(cfg);
  assert.equal(ctxMesa.paginaMm.margenes.izq, 25);
  const sinMargenes = { paginaMm: { anchoMm: 148, altoMm: 210 }, cuerpo: cfg.cuerpo, botones: '' };
  const botonDe = (t) => ({ texto: t, accion: 'copiar', copia: 'Hola' });
  /* un largo de texto donde los margenes de 25 mm y la suposicion de 18 mm DECIDEN DISTINTO (si no existiera, la prueba no probaria nada) */
  let largo = 0;
  for (let l = 10; l < 120 && !largo; l++) if ((BT.aireDeBoton(botonDe('x'.repeat(l)), ctxMesa) > 0) !== (BT.aireDeBoton(botonDe('x'.repeat(l)), sinMargenes) > 0)) largo = l;
  assert.ok(largo > 0, 'hay un boton donde 25 mm y 18 mm deciden distinto');
  const b = botonDe('x'.repeat(largo)), esperado = BT.aireDeBoton(b, ctxMesa) > 0;
  const todosLos = (nodos, f) => { const sal = [], pila = [...nodos]; while (pila.length) { const x = pila.shift(); if (!x) continue; if (f(x)) sal.push(x); pila.push(...(x.hijos || [])); } return sal; };
  const h = aHoja({ titulo: 'L', idioma: 'es', pagina, fuentes: [] }, [{ contenido: { doc: { type: 'doc', content: [{ type: 'boton', attrs: b }] } } }]);
  const enlaces = todosLos(h.nodos, (x) => x.tag === 'a' && x.attrs && /#t=/.test(x.attrs.href || ''));
  assert.equal(enlaces.length, 1, 'el boton sale en el PDF');
  assert.equal(aspectoDe(enlaces[0].attrs.href).ai === 1, esperado, 'el PDF decide el aire con los mismos margenes que la mesa');
  assert.equal(!!(enlaces[0].estilo && enlaces[0].estilo['margin-bottom']), esperado, 'y el margen de abajo va con el sello');
});
await ok('el caso real del dueño, vuelto a sacar: el aspecto es EL MISMO que ya tiene su libro, mas `ai` (nada se mueve de lo demas)', () => {
  const suyo = { e: 'duolingo', f: '#131732', c: '#ffffff', s: '#272f66', lh: 0.0063, rr: 0.01008, n: 1, x: 'Christmas with The Chosen: Holy Night', i: 'video', l: 'izq', fu: 'Young Serif', fs: 0.01755, pf: '#fbfdff', ef: 0 };
  const real = { texto: suyo.x, accion: 'enlace', enlace: 'https://example.com/chosen', aspecto: { estilo: 'duolingo', radio: 8, sombra: { tipo: 'dura', x: 0, y: 5, color: '#272f66' }, negrita: true }, fondo: '#131732', color: '#ffffff', icono: { nombre: 'video' }, lado: 'izq' };
  const conMargen = { paginaMm: { anchoMm: 148, altoMm: 210, margenes: { sup: 20, inf: 22, izq: 30, der: 30 } }, cuerpo: { tamanoPt: 11, fuente: 'Young Serif' }, papelCapitulo: '#fbfdff', idioma: 'es', notas: libro('') };
  const nuevo = aspectoDe(nodoDe(real, conMargen).attrs.href);
  assert.equal(nuevo.ai, 1);
  for (const k of ['e', 'f', 'c', 's', 'n', 'x', 'i', 'l', 'fu', 'pf', 'ef']) assert.equal(nuevo[k], suyo[k], k);
  for (const k of ['fs', 'rr', 'lh']) assert.ok(Math.abs(nuevo[k] - suyo[k]) < 0.0005, k);
  const sinAi = { ...nuevo }; delete sinAi.ai;
  assert.deepEqual(Object.keys(sinAi).sort(), Object.keys(suyo).filter((k) => k in sinAi || true).sort().filter((k) => k in sinAi), 'ninguna clave de mas ni de menos');
});
await ok('los margenes de la hoja cuentan: con margenes angostos el mismo boton deja sitio al lado y no pide aire', () => {
  const p = { ...PARAM, letras: 37, icono: true };
  assert.equal(E.necesitaAire({ ...p, margenes: { izq: 30, der: 30 } }), true);
  assert.equal(E.necesitaAire({ ...p, margenes: { izq: 10, der: 10 } }), false);
  assert.equal(E.necesitaAire({ ...p, margenes: { izq: NaN, der: -4 } }), E.necesitaAire(p), 'margenes que no sirven: los de siempre');
  assert.equal(E.necesitaAire({ ...p, margenes: { izq: 80, der: 80 } }), false, 'sin columna no se inventa nada');
  assert.equal(E.necesitaAire({ ...p, margenes: 'x' }), E.necesitaAire(p));
});
await ok('el aspecto con «ai» cabe en su tope (700 letras) y se lee de vuelta; el enlace lo acepta el lector y los filtros del enlace privado', () => {
  const n = nodoDe(ANCHO, { ...hoja, notas: libro('') });
  assert.equal(B.aspectoDeCodigo(B.codigoDeAspecto({ ...aspectoDe(n.attrs.href) })).ai, 1);
  assert.ok(B.esEnlaceBoton(n.attrs.href));
  assert.ok(hrefDeHoja(n.attrs.href) && PE.enlaceDePagina({ rect: [1, 1, 20, 10], href: n.attrs.href }, 100, 200, 1));
  const peor = { e: 'duolingo', f: '#58cc02', c: '#ffffff', s: '#46a302', lh: 0.0123, rr: 0.00789, n: 1, x: 'W'.repeat(120), i: 'a'.repeat(24), l: 'izq', fu: 'A'.repeat(60), fs: 0.01755, pf: '#fbf8f1', k: 'Prompt copiado', bw: 0.00378, bc: '#123456', bl: 'rayado', o: 99, q: 'p', ef: 0, ai: 1 };
  const c = B.codigoDeAspecto(peor);
  assert.ok(c, 'cabe');
  console.log(`      (el peor aspecto con «ai»: ${c.length} de ${B.ASPECTO_MAX})`);
  assert.ok(c.length <= B.ASPECTO_MAX - 70, `${c.length} letras: sin margen`);
  assert.equal(B.aspectoDeCodigo(c).ai, 1);
  const largo = { ...peor, x: '\u6F22'.repeat(24) + 'W'.repeat(96), ob: '2000:ffffff,2000:111111,d,15' };
  const conOndas = B.codigoDeAspecto(largo);
  assert.ok(conOndas.length > B.ASPECTO_MAX);
  assert.deepEqual(B.aspectoDeCodigo(conOndas), B.limpiarAspectoBoton(largo));
  assert.equal(B.copiaDeEnlace(B.enlaceDeCopiaConAspecto('Hola', largo)).aspecto.ob, largo.ob);
  assert.equal(B.irDeEnlace(B.enlaceDeIr('https://example.com/', largo)).aspecto.ob, largo.ob);
});
await ok('lo que llega con «ai» mal puesto se tira y el boton sigue siendo el de siempre', () => {
  for (const extra of [{ ai: 2 }, { ai: '1' }, { ai: true }, { ai: null }, { ai: [1] }, { ai: 1, ef: 1 }, { ai: 1, ef: 9 }, { ai: 1 }]) {
    const asp = B.aspectoDeCodigo(aCodigo({ e: 'relleno', x: 'Hola', ...extra }));
    assert.ok(asp, JSON.stringify(extra));
    assert.equal(asp.ai, undefined, JSON.stringify(extra));
  }
  const bien = B.aspectoDeCodigo(aCodigo({ e: 'relleno', x: 'Hola', ef: 0, ai: 1 }));
  assert.equal(bien.ai, 1);
  assert.deepEqual(E.deSello(bien), { instruccion: true, anillos: true });
});

console.log('\nel archivo de la regla');
await ok('la regla es pura: sin pagina, sin red, sin HTML escrito', () => {
  const f = leer('src/scripts/lector/efectoBoton.js');
  assert.ok(!/\b(document|window|fetch|localStorage|sessionStorage|innerHTML|XMLHttpRequest|eval)\b/.test(f.replace(/\/\*[\s\S]*?\*\//g, '')), 'toca la pagina');
  assert.ok(!/^import /m.test(f), 'no depende de nada');
});

await ok('personaliza dos ondas y el contorno, del libro al enlace', () => {
  const ondas = [{ ms: 450, color: '#AaB123' }, { ms: 1600, color: '#2080fe' }];
  const ajuste = E.codificarOndas(ondas, 'contorno', true, 12);
  const cfg = new ConfigPagina({ notas: { ondasBoton: { texto: ajuste, ajeno: ajuste } } }).aDatos();
  assert.deepEqual(cfg.notas.ondasBoton, { texto: ajuste });
  const nodo = nodoDe({ ...ANCHO, accion: 'copiar', que: 'texto', copia: 'Hola' }, { ...hoja, notas: cfg.notas });
  assert.equal(aspectoDe(nodo.attrs.href).ob, ajuste);
  const aspecto = E.sello('texto', '', cfg.notas.ondasBoton);
  const href = B.enlaceDeCopiaConAspecto('Hola', aspecto);
  const leido = B.copiaDeEnlace(href).aspecto;
  assert.deepEqual(E.decodificarOndas(leido.ob), {
    ondas: [{ ms: 450, color: '#aab123' }, ondas[1]],
    acento: 'contorno', caja: true, segundos: 12
  });
  assert.equal(E.limpiarSello({ ef: 0, ob: '450:javascript,1600:2080fe,1' }).ob, undefined);
  assert.equal(E.limpiarSello({ ob: ajuste }).ob, undefined);
  assert.equal(E.codificarOndas([{ ms: 1150 }, { ms: 1150 }], '', false), '');
  for (const acento of E.ACENTOS_BOTON) {
    assert.deepEqual(E.decodificarOndas(E.codificarOndas(ondas, acento, true)), {
      ondas: [{ ms: 450, color: '#aab123' }, ondas[1]], acento, caja: true, segundos: 6
    });
  }
  assert.equal(E.limpiarSello({ ef: 0, ob: '450:aab123,1600:2080fe,9,99' }).ob, undefined);
});

await ok('un botón de página conserva el destino físico y los ajustes en el enlace exportado', () => {
  const nodo = nodoDe({ texto: 'Continuar', accion: 'pagina', pagina: 7 }, { ...hoja, notas: { botones: '0001' } });
  const enlace = B.paginaDeEnlace(nodo.attrs.href);
  assert.equal(enlace.pagina, 7);
  assert.equal(enlace.aspecto.ef, 1);
  assert.equal(B.paginaDeEnlace(nodo.attrs.href.replace('#p=7', '#p=07')), null);
  assert.equal(B.paginaDeEnlace(nodo.attrs.href.replace('#p=7', '#p=7\n')), null);
  assert.equal(B.enlaceDePaginaBoton(0), null);
  assert.equal(B.enlaceDePaginaBoton(10000), null);
});

await ok('otro libro conserva su destino en Recursos o en un PDF y solo admite enlaces públicos válidos', () => {
  const destino = (enlace) => BT.destinoDeBoton({ accion: 'libro', enlace, pagina: 12 });
  assert.equal(destino('https://juanjolopezramirez.com/ahava?c=cap-1'), 'https://juanjolopezramirez.com/ahava?p=12');
  assert.equal(destino('https://juanjolopezramirez.com/es/recursos/#ahava&p=2'), 'https://juanjolopezramirez.com/es/recursos/#ahava&p=12');
  assert.equal(destino('https://example.com/libro.pdf#page=2'), 'https://example.com/libro.pdf#page=12');
  assert.equal(destino('https://juanjolopezramirez.com/es/vista/#k=privado'), '');
  assert.equal(destino('https://juanjolopezramirez.com/%GG'), '');
  const n = nodoDe({ texto: 'Otro libro', accion: 'libro', enlace: 'https://example.com/libro.pdf', pagina: 3 }, { ...hoja, notas: libro('') });
  assert.equal(B.irDeEnlace(n.attrs.href).aspecto.q, 'l');
  assert.equal(B.irDeEnlace(n.attrs.href).url, 'https://example.com/libro.pdf#page=3');
});

console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
