/* Pruebas de las piezas puras de la biblioteca. Sin dependencias:

     node tools/test-biblioteca.mjs

   Prueban src/scripts/biblioteca.js (la ancla, lo guardado, que idioma abre
   cada libro, el grosor del lomo y la comprobacion de la compilacion) con los
   datos de verdad y con datos de mentira. Se paran con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);

const { idDeHash, leerUltimo, guardarUltimo, CLAVE, variante, grosorDe, comprobar, ORDEN, colorLomo, contraste, ola, GIRO_MAX, TONOS, fichaLibro, normalizar, indexar, coincide, BUSCAR_MAX, rutaPortadaValida,
  RESERVADOS, ANCLAS_RESERVADAS, RUTAS_RESERVADAS, enlaceCorto, enlaceVisible, enlaceLargo, idiomaDeEnlace, comprobarRutas, urlAbsoluta, recortarTexto, portadaDeLibro, ogDeLibro, OG_MAX_BYTES, OG_RESPALDO, OG_LOCALES } = await cargar('src/scripts/biblioteca.js');
const { SECCIONES, TIPOS, LIBROS, PORTADAS, CARTELERA } = await cargar('src/data/biblioteca.js');
const { BOOKS } = await cargar('src/data/books.js');
const { PIEZAS_PUBLICAS, ABANICO_TRABAJOS } = await cargar('src/data/piezas.js');
const { PARTNERS } = await cargar('src/data/partners.js');
const { TERMS } = await cargar('src/i18n/terms.js');
const { GLOSS, CARDS } = await cargar('src/i18n/term-cards.js');
const { DEEP } = await cargar('src/i18n/term-book.js');

let n = 0;
let mal = 0;
const ok = (nombre, fn) => {
  try { fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e.message).split('\n')[0]); }
};
const real = { SECCIONES, TIPOS, LIBROS, BOOKS, TERMS, GLOSS, CARDS, DEEP, PORTADAS, CARTELERA };
const con = (cambios) => ({ ...real, ...cambios });
const generico = (extra) => ({ id: 'prueba', seccion: 'teologia', tipo: 'tapa-dura', idiomas: ['es'], titulo: { es: 'Prueba', en: 'Test' }, ...extra });
const hechos = (id, idiomas, pages = 12, ratio = 0.7143) => ({ [id]: Object.fromEntries(idiomas.map((l) => [l, { pages, ratio, v: 'abc', board: ['#000', '#000'] }])) });

console.log('datos de verdad');
ok('la comprobacion pasa con los libros de hoy', () => comprobar(real));
ok('hay 9 temas (con «Contrabando teologico» y «Matematicas» despues de Diseño) y los 4 libros de palabra son revistas', () => {
  assert.equal(SECCIONES.length, 9);
  assert.deepEqual(SECCIONES.map((x) => x.id), ['tecnologia', 'teologia', 'contrabando', 'diseno', 'matematicas', 'musica', 'prompts', 'viajes', 'experiencias']);
  assert.deepEqual(LIBROS.filter((l) => l.glosario).map((l) => [l.id, l.tipo]), [['ahava', 'revista'], ['emet', 'revista'], ['agape', 'revista'], ['rhema', 'revista']]);
});

const validos = new Set(LIBROS.map((b) => b.id));
console.log('idDeHash');
ok('#ahava', () => assert.equal(idDeHash('#ahava', validos), 'ahava'));
ok('#AHAVA se acepta en minusculas', () => assert.equal(idDeHash('#AHAVA', validos), 'ahava'));
ok('#foo, #constructor, #__proto__, #toString no son libros', () => {
  for (const h of ['#foo', '#constructor', '#__proto__', '#toString']) assert.equal(idDeHash(h, validos), null);
});
ok('%E0 mal codificada no lanza', () => assert.equal(idDeHash('#%E0', validos), null));
ok('vacio, "#", sin # y no-texto', () => {
  for (const h of ['', '#', 'ahava', undefined, null, 5]) assert.equal(idDeHash(h, validos), null);
});
ok('un id muy largo no revienta', () => assert.equal(idDeHash('#' + 'a'.repeat(100000), validos), null));

console.log('guardar / leer');
const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const roto = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('lleno'); } };
ok('guarda y lee', () => { const a = memoria(); assert.equal(guardarUltimo(a, 'emet', validos), true); assert.equal(a.m.get(CLAVE), 'emet'); assert.equal(leerUltimo(a, validos), 'emet'); });
ok('no guarda un id que no es libro', () => { const a = memoria(); assert.equal(guardarUltimo(a, 'constructor', validos), false); assert.equal(a.m.size, 0); });
ok('lo guardado que ya no es libro, o es basura, se ignora', () => {
  const a = memoria();
  for (const v of ['borrado', '{"id":"emet"}', '<img src=x onerror=1>', '["emet"]', '', 'constructor']) { a.m.set(CLAVE, v); assert.equal(leerUltimo(a, validos), null); }
});
ok('almacen bloqueado o ausente: no lanza', () => {
  assert.equal(leerUltimo(roto, validos), null); assert.equal(guardarUltimo(roto, 'emet', validos), false);
  assert.equal(leerUltimo(undefined, validos), null); assert.equal(guardarUltimo(undefined, 'emet', validos), false);
});

console.log('variante: los libros de una palabra');
const ahava = LIBROS.find((l) => l.id === 'ahava');
ok('ahava en /es/ abre su PDF español, sin marca', () => {
  const v = variante(ahava, 'es', BOOKS);
  assert.equal(v.lang, 'es'); assert.equal(v.cual, 'es'); assert.ok(v.pdf && v.pdf.pages > 0); assert.equal(v.marca, null); assert.equal(v.texto, true);
});
ok('ahava en /en/, /fr/ abre el texto en el idioma de la pagina, sin marca', () => {
  for (const p of ['en', 'pt', 'fr', 'it']) { const v = variante(ahava, p, BOOKS); assert.equal(v.pdf, null); assert.equal(v.lang, p); assert.equal(v.marca, null); assert.equal(v.texto, true); }
});
ok('un PDF «all» sirve a todos los idiomas', () => {
  const v = variante(ahava, 'fr', hechos('ahava', ['all']));
  assert.equal(v.cual, 'all'); assert.ok(v.pdf);
});

console.log('variante: los demas libros (solo es / en)');
const B = (...ls) => hechos('prueba', ls);
ok('solo español: se ve en todas las paginas, con marca ES salvo en /es/', () => {
  const lib = generico({ idiomas: ['es'] });
  for (const p of ['es', 'en', 'pt', 'fr', 'it']) {
    const v = variante(lib, p, B('es'));
    assert.equal(v.lang, 'es'); assert.equal(v.texto, false); assert.equal(v.marca, p === 'es' ? null : 'ES');
  }
});
ok('solo ingles: se ve en todas, con marca EN salvo en /en/', () => {
  const lib = generico({ idiomas: ['en'] });
  for (const p of ['es', 'en', 'pt', 'fr', 'it']) { const v = variante(lib, p, B('en')); assert.equal(v.lang, 'en'); assert.equal(v.marca, p === 'en' ? null : 'EN'); }
});
ok('los dos idiomas: cada pagina abre el suyo o el mas cercano', () => {
  const lib = generico({ idiomas: ['es', 'en'] });
  const esperado = { es: ['es', null], en: ['en', null], pt: ['es', 'ES'], fr: ['en', 'EN'], it: ['en', 'EN'] };
  for (const [p, [l, m]] of Object.entries(esperado)) { const v = variante(lib, p, B('es', 'en')); assert.equal(v.lang, l, p); assert.equal(v.marca, m, p); }
});
ok('si el idioma esta declarado pero no convertido, no se abre (null)', () => assert.equal(variante(generico({ idiomas: ['es'] }), 'es', B('en')), null));
ok('un libro sin nada convertido no se abre (null)', () => assert.equal(variante(generico(), 'es', {}), null));
ok('un id hostil no busca en el prototipo', () => {
  for (const id of ['constructor', '__proto__', 'toString']) assert.equal(variante(generico({ id }), 'es', {}), null);
});
ok('la regla cubre las 5 paginas', () => assert.deepEqual(Object.keys(ORDEN).sort(), ['en', 'es', 'fr', 'it', 'pt']));

console.log('grosorDe');
ok('tapa dura: 12 fino, 13 medio, 40 medio, 41 grueso', () => {
  const lib = generico();
  assert.equal(grosorDe(lib, hechos('prueba', ['es'], 12), TIPOS), 'fino');
  assert.equal(grosorDe(lib, hechos('prueba', ['es'], 13), TIPOS), 'medio');
  assert.equal(grosorDe(lib, hechos('prueba', ['es'], 40), TIPOS), 'medio');
  assert.equal(grosorDe(lib, hechos('prueba', ['es'], 41), TIPOS), 'grueso');
});
ok('revista / comic: fino hasta 40, medio de ahi', () => {
  for (const tipo of ['revista', 'comic']) {
    assert.equal(grosorDe(generico({ tipo }), hechos('prueba', ['es'], 40), TIPOS), 'fino');
    assert.equal(grosorDe(generico({ tipo }), hechos('prueba', ['es'], 41), TIPOS), 'medio');
  }
});
ok('sin PDF es un libro escrito de doce paginas; se puede fijar a mano', () => {
  assert.equal(grosorDe(generico(), {}, TIPOS), 'fino');
  assert.equal(grosorDe(generico({ grosor: 'grueso' }), hechos('prueba', ['es'], 5), TIPOS), 'grueso');
});
ok('no cambia con el idioma de la pagina: mira el primer PDF que hay (es, luego en)', () => {
  const b = { prueba: { en: { pages: 80 }, es: { pages: 10 } } };
  assert.equal(grosorDe(generico({ idiomas: ['es', 'en'] }), b, TIPOS), 'fino');
});

console.log('colorLomo');
ok('el ambar de Ahava (#a27005) se oscurece hasta leerse (4.5:1)', () => {
  const c = colorLomo('#a27005');
  assert.ok(contraste(c.fondo, c.tinta) >= 4.5, 'contraste ' + contraste(c.fondo, c.tinta));
  assert.notEqual(c.fondo, '#a27005');
});
ok('el pino y los colores que ya se leen no se tocan', () => {
  assert.deepEqual(colorLomo('#263b28'), { fondo: '#263b28', tinta: '#F1EFE9' });
  assert.equal(colorLomo('#ffffff').tinta, '#263B28');
});
ok('cualquier color de carton, el peor caso incluido, da 4.5:1 o mas', () => {
  for (const base of ['#808080', '#777777', '#00a0a0', '#a0a000', '#ff0000', '#0000ff', '#ffffff', '#000000']) {
    const c = colorLomo(base); assert.ok(contraste(c.fondo, c.tinta) >= 4.5, base + ' -> ' + contraste(c.fondo, c.tinta));
  }
});
ok('un valor que no es un color cae al pino (sin lanzar)', () => {
  for (const base of [undefined, null, '', 'rojo', '#12', 'url(x)', '#GGGGGG', 5]) assert.equal(colorLomo(base).fondo, '#263b28');
});

console.log('TONOS y fichaLibro');
const datos = { BOOKS, TIPOS, TERMS, GLOSS };
const FICHA_ES = (l, pagina = 'es', b = BOOKS) => fichaLibro(l, pagina, { ...datos, BOOKS: b }, '/');
ok('cada tono es un #rrggbb y su tinta se lee (4.5:1)', () => {
  for (const [k, hex] of Object.entries(TONOS)) {
    assert.match(hex, /^#[0-9a-f]{6}$/, k);
    const c = colorLomo(hex); assert.ok(contraste(c.fondo, c.tinta) >= 4.5, k + ' -> ' + contraste(c.fondo, c.tinta));
  }
});
ok('el tono de cada libro, si lo tiene, existe; los de hoy (4) son distintos entre si', () => {
  const tonos = LIBROS.map((l) => l.tono).filter((t) => t !== undefined);
  assert.ok(tonos.every((t) => Object.prototype.hasOwnProperty.call(TONOS, t)), tonos.join());
  assert.equal(tonos.length, 4); assert.equal(new Set(tonos).size, 4);
});
ok('los tonos que son un color de la casa repiten el hex de base.css (ocre es la mezcla de ring y ring 300)', () => {
  const css = fs.readFileSync(path.join(raiz, 'src/styles/base.css'), 'utf8').toLowerCase();
  for (const [tono, token] of [['salvia', '--celtic-400'], ['pizarra', '--slate'], ['tierra', '--ring-700'], ['niebla', '--slate-100'], ['arena', '--ring-300']]) {
    assert.ok(css.includes(`${token}:`) && new RegExp(`${token}:\\s*${TONOS[tono]};`).test(css), `${tono} ≠ ${token}`);
  }
  const m = (a, b) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');
  assert.equal(TONOS.ocre, m('#c08a2e', '#e0b778'));
});
ok('la ficha de un libro de una palabra: titulo, glosa, alfabeto y portada', () => {
  const f = FICHA_ES(LIBROS.find((l) => l.id === 'ahava'));
  assert.equal(f.id, 'ahava'); assert.equal(f.titulo, TERMS.ahava.title.es); assert.equal(f.glosa, GLOSS.ahava.es);
  assert.equal(f.guion, TERMS.ahava.script); assert.equal(f.lengua, 'he'); assert.equal(f.dir, 'rtl');
  assert.equal(f.blando, true); assert.equal(f.grosor, 'fino'); assert.equal(f.marca, null);
  assert.equal(f.portada, `/books/ahava/es/01-900.jpg?v=${BOOKS.ahava.es.v}`);
});
ok('sin PDF en ese idioma no hay portada, pero hay ficha (se dibuja)', () => {
  const f = FICHA_ES(LIBROS.find((l) => l.id === 'emet'));
  assert.equal(f.portada, null); assert.equal(f.titulo, TERMS.emet.title.es);
});
ok('el tono manda sobre el carton del PDF (el de Ahava era el ambar #a27005)', () => {
  const sin = FICHA_ES({ ...LIBROS.find((l) => l.id === 'ahava'), tono: undefined });
  const con = FICHA_ES(LIBROS.find((l) => l.id === 'ahava'));
  assert.notEqual(sin.color.fondo, con.color.fondo);
  assert.equal(con.color.fondo, TONOS.ocre);
});
ok('sin tono ni PDF cae al pino; un tono que no existe tambien (no lanza)', () => {
  assert.equal(FICHA_ES({ ...LIBROS.find((l) => l.id === 'emet'), tono: undefined }).color.fondo, '#263b28');
  assert.equal(FICHA_ES({ ...LIBROS.find((l) => l.id === 'emet'), tono: 'constructor' }).color.fondo, '#263b28');
});
ok('un libro de otro idioma: titulo del idioma que se abre y marca', () => {
  const l = generico({ idiomas: ['en'], titulo: { es: 'Prueba', en: 'Test' }, subtitulo: { en: 'A sub' } });
  const f = FICHA_ES(l, 'es', hechos('prueba', ['en']));
  assert.equal(f.titulo, 'Test'); assert.equal(f.glosa, 'A sub'); assert.equal(f.marca, 'EN'); assert.equal(f.idioma, 'en'); assert.equal(f.glosario, undefined);
  assert.equal(f.guion, null); assert.equal(f.dir, null);
});
ok('un libro que no se puede abrir no tiene ficha (null)', () => assert.equal(FICHA_ES(generico({ idiomas: ['es'] }), 'es', {}), null));
ok('es la misma ficha en las cinco paginas para los libros de hoy (mismo id, grosor y color)', () => {
  for (const l of LIBROS) {
    const fs = ['es', 'en', 'pt', 'fr', 'it'].map((p) => FICHA_ES(l, p));
    assert.ok(fs.every(Boolean), l.id);
    assert.equal(new Set(fs.map((f) => f.grosor)).size, 1, l.id + ' grosor'); assert.equal(new Set(fs.map((f) => f.color.fondo)).size, 1, l.id + ' color');
  }
});
console.log('buscar: normalizar, indexar, coincide');
const indiceDe = (id) => { const l = LIBROS.find((x) => x.id === id); const f = FICHA_ES(l); return indexar([f.titulo, f.glosa, f.guion, id, f.seccion]); };
ok('normalizar quita acentos, mayusculas y espacios de mas', () => {
  assert.equal(normalizar('  ÁGAPE   Amor '), 'agape amor');
  assert.equal(normalizar('Ahavá'), 'ahava');
});
ok('normalizar quita los puntos del hebreo y los tonos del griego', () => {
  assert.equal(normalizar('אֱמֶת'), 'אמת');
  assert.equal(normalizar('ἀγάπη'), 'αγαπη');
});
ok('normalizar corta lo largo y lo que no es texto da vacio', () => {
  assert.equal(normalizar('x'.repeat(10000)).length, BUSCAR_MAX);
  for (const v of [null, undefined, 5, {}, [], () => 1, Symbol.iterator]) assert.equal(normalizar(v), '');
});
ok('indexar junta las partes, ignora lo que no es texto y no se corta a 60', () => {
  assert.equal(indexar(['Ahavá', null, 'אַהֲבָה', '', 5]), 'ahava אהבה');
  assert.ok(indexar(['a'.repeat(300)]).length === 300);
  assert.equal(indexar('no es lista'), '');
});
ok('coincide: sin acentos ni mayusculas, y todas las palabras', () => {
  assert.equal(coincide('agape', indiceDe('agape')), true);
  assert.equal(coincide('ÁGAPE', indiceDe('agape')), true);
  assert.equal(coincide('אהבה', indiceDe('ahava')), true);
  assert.equal(coincide('αγαπη', indiceDe('agape')), true);
  assert.equal(coincide('teologia', indiceDe('rhema')), true);
  assert.equal(coincide('agape rhema', indiceDe('agape')), false);
  assert.equal(coincide('xyz', indiceDe('agape')), false);
});
ok('coincide: vacio o solo espacios encaja con todo', () => {
  for (const q of ['', '   ', '\n\t', null, undefined, 5]) assert.equal(coincide(q, indiceDe('emet')), true, JSON.stringify(q));
});
ok('coincide: nada de lo escrito se toma por una expresion, un selector o un objeto', () => {
  for (const q of ['.*', '(', '[', '\\', '^$', '<img src=x onerror=1>', 'constructor', '__proto__', 'toString']) {
    assert.doesNotThrow(() => coincide(q, indiceDe('emet')), q);
  }
  assert.equal(coincide('.*', indiceDe('emet')), false);
  assert.equal(coincide('constructor', indiceDe('emet')), false);
  assert.equal(coincide('x', null), false);
  assert.equal(coincide('x', {}), false);
});
ok('normalizar quita los invisibles de un copiar y pegar (ancho cero, guion blando, direccion)', () => {
  assert.equal(normalizar('a​ga­pe‏'), 'agape');
  assert.equal(normalizar('‮agape⁠﻿'), 'agape');
  assert.equal(coincide('a​gape', indiceDe('agape')), true);
});
ok('coincide con diez mil letras no se cuelga ni encaja con todo', () => {
  const t0 = Date.now(); assert.equal(coincide('zq '.repeat(5000), indiceDe('emet')), false); assert.ok(Date.now() - t0 < 200);
});

console.log('abanico de la cabecera de Trabajos');
ok('ABANICO_TRABAJOS: tres piezas publicas y verticales, sin repetir, con su portada en disco', () => {
  assert.equal(ABANICO_TRABAJOS.length, 3); assert.equal(new Set(ABANICO_TRABAJOS).size, 3);
  for (const id of ABANICO_TRABAJOS) {
    const p = PIEZAS_PUBLICAS.find((x) => x.id === id);
    assert.ok(p, id + ' no esta en PIEZAS_PUBLICAS'); assert.equal(p.orientacion, 'vertical', id);
    assert.ok(PARTNERS.some((x) => x.id === p.casa), `${id}: su casa «${p.casa}» no esta en PARTNERS, asi que no hay tarjeta que abrir`);
    for (const ext of ['jpg', 'webp']) assert.ok(fs.existsSync(path.join(raiz, 'public/assets/videos/piezas', `${p.archivo}.${ext}`)), `${p.archivo}.${ext}`);
  }
});

console.log('rutas de portada');
ok('rutaPortadaValida: solo assets/portadas/nombre.jpg|png|webp', () => {
  for (const r of ['assets/portadas/nada-que-demostrar.jpg', 'assets/portadas/a1.png', 'assets/portadas/x.webp']) assert.equal(rutaPortadaValida(r), true, r);
  for (const r of ['../secreto.jpg', 'assets/portadas/../x.jpg', 'assets/portadas/a/b.jpg', '/assets/portadas/a.jpg', 'assets/portadas/A.jpg', 'assets/portadas/a.svg', 'assets/portadas/a.jpg\n', '', null, undefined, 5, {}]) assert.equal(rutaPortadaValida(r), false, String(r));
});

console.log('ola');
ok('justo debajo del puntero sube del todo y no se inclina', () => { const o = ola(100, 100, 170); assert.equal(o.ola, 1); assert.equal(o.giro, 0); });
ok('a distancia R o mas, ni sube ni se inclina', () => {
  for (const x of [270, 400, -500, 1e6]) { const o = ola(x, 100, 170); assert.ok(Math.abs(o.ola) < 1e-12, 'ola ' + o.ola); assert.ok(Math.abs(o.giro) < 1e-9, 'giro ' + o.giro); }
});
ok('baja sin saltos y de forma simetrica al alejarse', () => {
  let antes = 1.0001;
  for (let d = 0; d <= 170; d += 5) {
    const a = ola(100 + d, 100, 170), b = ola(100 - d, 100, 170);
    assert.ok(a.ola <= antes + 1e-12, 'no monotona en ' + d); antes = a.ola;
    assert.ok(Math.abs(a.ola - b.ola) < 1e-12); assert.ok(Math.abs(a.giro + b.giro) < 1e-9);
    assert.ok(a.ola >= 0 && a.ola <= 1);
  }
});
ok('los de la izquierda se inclinan a la izquierda, los de la derecha a la derecha, hasta GIRO_MAX', () => {
  assert.ok(ola(200, 100, 170).giro < 0); assert.ok(ola(0, 100, 170).giro > 0);
  const max = Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(ola(100 + i * 0.85, 100, 170).giro)));
  assert.ok(max <= GIRO_MAX + 1e-9 && max > GIRO_MAX - 0.05, 'max ' + max);
});
ok('datos que no son numeros no dan NaN: dan 0', () => {
  for (const args of [[NaN, 1, 100], [1, NaN, 100], [1, 1, 0], [1, 1, -5], [1, 1, NaN], [Infinity, 1, 100], [1, 1, undefined]]) { const o = ola(...args); assert.deepEqual(o, { ola: 0, giro: 0 }); }
});

console.log('comprobar: lo que para la compilacion');
const para = (nombre, cambios, texto) => ok('para: ' + nombre, () => assert.throws(() => comprobar(con(cambios)), (e) => (texto ? texto.test(e.message) : true), nombre));
const bien = (cambios) => comprobar(con(cambios));
ok('un libro de otro idioma bien puesto pasa', () => bien({ LIBROS: [...LIBROS, generico({ idiomas: ['es', 'en'] })], BOOKS: { ...BOOKS, ...hechos('prueba', ['es', 'en']) } }));
para('id repetido', { LIBROS: [LIBROS[0], LIBROS[0]] }, /repetido/);
para('seccion que no existe', { LIBROS: [{ ...LIBROS[0], seccion: 'cocina' }] }, /no existe/);
para('palabra que no existe', { LIBROS: [{ ...LIBROS[0], id: 'nada' }] }, /palabra completa/);
para('id con guion', { LIBROS: [generico({ id: 'a-b' })] }, /minusculas sin guiones/);
para('id con mayusculas', { LIBROS: [generico({ id: 'Libertad' })] }, /minusculas sin guiones/);
para('id como ancla', { LIBROS: [generico({ id: 'main' })], BOOKS: hechos('main', ['es']) }, /ancla/);
para('id como la ancla de Destacados', { LIBROS: [generico({ id: 'destacados' })], BOOKS: hechos('destacados', ['es']) }, /ancla/);
para('tipo que no existe', { LIBROS: [generico({ tipo: 'enciclopedia' })], BOOKS: B('es') }, /tipo/);
para('grosor que no existe', { LIBROS: [generico({ grosor: 'gordo' })], BOOKS: B('es') }, /grosor/);
para('un libro que no es de palabra sin idiomas', { LIBROS: [generico({ idiomas: undefined })], BOOKS: B('es') }, /idiomas/);
para('un idioma que no es es/en (pt)', { LIBROS: [generico({ idiomas: ['pt'] })], BOOKS: B('pt') }, /idiomas/);
para('idioma repetido', { LIBROS: [generico({ idiomas: ['es', 'es'] })], BOOKS: B('es') }, /repite/);
para('sin titulo en un idioma declarado', { LIBROS: [generico({ idiomas: ['es', 'en'], titulo: { es: 'x' } })], BOOKS: B('es', 'en') }, /titulo en «en»/);
para('PDF sin convertir', { LIBROS: [generico({ idiomas: ['es', 'en'] })], BOOKS: B('es') }, /books\/prueba\.en\.pdf/);
para('un subtitulo en un idioma que el libro no tiene', { LIBROS: [generico({ subtitulo: { en: 'x' } })], BOOKS: B('es') }, /subtitulo/);
para('palabra sin titulo en TERMS', { TERMS: { ...TERMS, ahava: { ...TERMS.ahava, title: undefined } } }, /titulo, escritura/);
para('palabra sin glosa', { GLOSS: { ...GLOSS, ahava: undefined } }, /glosa/);
para('tema repetido', { SECCIONES: [...SECCIONES, SECCIONES[0]] }, /repetida/);
ok('la cartelera de hoy es un libro de LIBROS', () => assert.ok(LIBROS.some((l) => l.id === CARTELERA), String(CARTELERA)));
para('cartelera: un libro que no esta en LIBROS', { CARTELERA: 'nada' }, /cartelera/);
para('cartelera: algo que no es un id (null, numero, objeto)', { CARTELERA: null }, /cartelera/);
para('cartelera: un id hostil (constructor)', { CARTELERA: 'constructor' }, /cartelera/);
ok('sin cartelera (undefined) la comprobacion pasa: sale el primero que se abra', () => bien({ CARTELERA: undefined }));
para('un tono que no existe', { LIBROS: [{ ...LIBROS[0], tono: 'fucsia' }] }, /tono «fucsia»/);
para('un tono hostil (constructor)', { LIBROS: [{ ...LIBROS[0], tono: 'constructor' }] }, /tono/);
ok('un titulo muy largo AVISA, no para', () => {
  const largo = 'x'.repeat(60);
  const avisos = bien({ LIBROS: [...LIBROS, generico({ titulo: { es: largo, en: 'T' } })], BOOKS: { ...BOOKS, ...hechos('prueba', ['es']) } });
  assert.ok(avisos.some((a) => /60 letras/.test(a)));
});
ok('portadas: una lista vacia o con mas de tres pasa (la fila «Pronto» no tiene limite)', () => {
  bien({ PORTADAS: [] });
  bien({ PORTADAS: Array.from({ length: 5 }, (_, i) => ({ imagen: `assets/portadas/a${i}.jpg`, ancho: 840, alto: 1189, titulo: 'x' })) });
});
para('portadas: algo que no es una lista', { PORTADAS: 'nada' }, /tiene que ser una lista/);
para('un tema con un id raro (mayusculas, guion, espacio)', { SECCIONES: [{ id: 'Mi-tema', nombre: SECCIONES[0].nombre }] }, /id que no es una palabra/);
para('un tema que se llama «pronto» (es la fila de Destacados)', { SECCIONES: [{ id: 'pronto', nombre: SECCIONES[0].nombre }] }, /pronto/);
para('portadas: un libro que no esta en LIBROS', { PORTADAS: [{ id: 'nada' }] }, /no esta en LIBROS/);
para('portadas: una imagen fuera de assets/portadas', { PORTADAS: [{ imagen: '../secreto.jpg', ancho: 1, alto: 1, titulo: 'x' }] }, /assets\/portadas/);
para('portadas: una imagen con una ruta rara', { PORTADAS: [{ imagen: 'assets/portadas/a/b.jpg', ancho: 1, alto: 1, titulo: 'x' }] }, /assets\/portadas/);
para('portadas: sin medidas', { PORTADAS: [{ imagen: 'assets/portadas/a.jpg', titulo: 'x' }] }, /ancho y el alto/);
para('portadas: sin titulo', { PORTADAS: [{ imagen: 'assets/portadas/a.jpg', ancho: 1, alto: 1 }] }, /titulo/);
ok('portadas: una suelta y un libro, bien', () => bien({ PORTADAS: [{ id: 'emet' }, { imagen: 'assets/portadas/a.jpg', ancho: 840, alto: 1189, titulo: 'x' }] }));
para('lectura que falta en CARDS', { CARDS: { ...CARDS, ahava: { ...CARDS.ahava, now: undefined } } }, /lectura «now»/);
para('nivel que falta en DEEP', { DEEP: { ...DEEP, ahava: { ...DEEP.ahava, sod: undefined } } }, /«sod»/);
para('«sources» que no es una lista', { DEEP: { ...DEEP, ahava: { ...DEEP.ahava, sources: 'x' } } }, /no es una lista/);
para('tema sin nombre en un idioma', { SECCIONES: [{ id: 'a', nombre: { es: 'a' } }] }, /nombre en/);
ok('un PDF que se aleja de su tipo AVISA, no para', () => {
  const avisos = bien({ LIBROS: [...LIBROS, generico({ tipo: 'comic' })], BOOKS: { ...BOOKS, ...hechos('prueba', ['es'], 12, 0.8) } });
  assert.ok(avisos.some((a) => /proporcion/.test(a)));
});
ok('un PDF convertido que no esta en LIBROS AVISA', () => {
  assert.ok(bien({ BOOKS: { ...BOOKS, ...hechos('huerfano', ['es']) } }).some((a) => /huerfano/.test(a)));
});

/* =====================================================================
   LA ESTANTERIA DE «LIBROS» (2026-11-30): el lema de cada placa, el adorno de cada
   tema, el reparto en dos tablas y, si hay dist/, la pagina compilada.
   ===================================================================== */
const { repartirEnTablas, repartirBahias, cabeEnUnaTabla, filaPara, FILA_MIN, FILA_MAX, goma, cercano, proyectar, velocidad, decidirGesto, ruedaSeSuelta, pasoMuelle, asentada, temasDeLaEstanteria } = await cargar('src/scripts/biblioteca.js');
const { DEFS: DEFS_ADORNOS, DIBUJOS, ADORNOS, ADORNO_RESPALDO, adornoDe } = await cargar('src/data/adornos.js');

console.log('estanteria: el lema de cada placa');
ok('cada tema tiene su lema en español e ingles (una linea, sin saltos)', () => {
  for (const s of SECCIONES) for (const l of ['es', 'en']) {
    assert.equal(typeof s.lema?.[l], 'string', `${s.id} ${l}`);
    assert.ok(s.lema[l].trim().length > 3 && !/[\n\r]/.test(s.lema[l]), `${s.id} ${l}`);
  }
});
ok('los lemas son los aprobados (frases.md) y «Matematicas» va despues de Diseño', () => {
  const lema = (id) => SECCIONES.find((x) => x.id === id).lema.es;
  assert.equal(lema('teologia'), 'Quién es Dios, palabra por palabra.');
  assert.equal(lema('matematicas'), 'Los números y cómo pensar con ellos.');
  const ids = SECCIONES.map((x) => x.id);
  assert.equal(ids.indexOf('matematicas'), ids.indexOf('diseno') + 1);
});
para('un tema sin lema', { SECCIONES: [{ ...SECCIONES[0], lema: undefined }] }, /lema\.es/);
para('un tema con lema pero sin español', { SECCIONES: [{ ...SECCIONES[0], lema: { en: 'Only English' } }] }, /lema\.es/);
para('un tema con el lema en español vacio', { SECCIONES: [{ ...SECCIONES[0], lema: { es: '   ', en: 'x' } }] }, /lema\.es/);
para('un lema que no es texto', { SECCIONES: [{ ...SECCIONES[0], lema: { es: 'Bien.', en: 5 } }] }, /no es un texto/);
ok('un lema muy largo AVISA, no para', () => {
  const avisos = bien({ SECCIONES: [{ ...SECCIONES[0], lema: { es: 'x'.repeat(90), en: 'y' } }, ...SECCIONES.slice(1)] });
  assert.ok(avisos.some((a) => /lema/.test(a)));
});

console.log('estanteria: el adorno de cada tema');
ok('cada tema de SECCIONES tiene SU adorno (no el de respaldo), y su dibujo existe', () => {
  for (const s of SECCIONES) {
    const a = adornoDe(s.id);
    assert.notEqual(a.clave, ADORNO_RESPALDO, s.id);
    assert.ok(DIBUJOS[a.clave] && a.ancho > 0 && a.cuerpo.length > 50, s.id);
  }
  assert.deepEqual(Object.entries(ADORNOS).map(([k, v]) => k + ':' + v), ['tecnologia:computador', 'teologia:cruz', 'contrabando:pez', 'diseno:paleta', 'matematicas:abaco', 'musica:gramofono', 'prompts:maquina', 'viajes:globo', 'experiencias:camara']);
});
ok('un tema sin adorno (o un id raro) cae a la pila de libros, sin lanzar', () => {
  for (const id of ['cocina', '', null, undefined, 5, 'constructor', '__proto__', 'toString']) {
    const a = adornoDe(id);
    assert.equal(a.clave, ADORNO_RESPALDO, String(id)); assert.ok(a.cuerpo.includes('<rect'), String(id));
  }
});
ok('los dibujos son SVG quietos: sin guiones, sin enlaces, sin nada de fuera; cada url(#…) existe en DEFS', () => {
  const ids = new Set([...DEFS_ADORNOS.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  for (const [k, { cuerpo }] of Object.entries(DIBUJOS)) {
    assert.ok(!/<script|<foreignObject|<image|\son\w+\s*=|href|javascript:|<style/i.test(cuerpo), k);
    for (const m of cuerpo.matchAll(/url\(([^)]*)\)/g)) assert.ok(m[1].startsWith('#') && ids.has(m[1].slice(1)), `${k}: ${m[1]}`);
  }
  assert.ok(!/<script|\son\w+\s*=|href/i.test(DEFS_ADORNOS));
  assert.ok([...ids].every((i) => i.startsWith('ad-')), 'los ids llevan ad- para no chocar');
});
ok('el pez (Contrabando) tiene la cabeza ARRIBA: el arco se cierra en lo alto (y=8) y la cola abre abajo', () => {
  assert.match(DIBUJOS.pez.cuerpo, /M46 8 C12 32, 14 74, 74 106 M46 8 C80 32, 78 74, 18 106/);
});

console.log('estanteria: repartir en dos tablas');
ok('lo que cabe en dos tablas queda en una bahia', () => assert.deepEqual(repartirEnTablas([100, 50, 50, 50], 200), [[0, 1, 2, 3]]));
ok('lo que no cabe sigue en otra bahia, que empieza despues de su placa', () => {
  assert.deepEqual(repartirEnTablas([100, 100, 100, 100, 100, 100], 200, 120), [[0, 1, 2, 3], [4, 5]]);
  assert.deepEqual(repartirEnTablas([100, 100, 100, 100, 90, 90, 90], 200, 120), [[0, 1, 2, 3], [4, 5], [6]], 'junto a la placa no cabe: empieza abajo');
  assert.deepEqual(repartirEnTablas([100, 100, 100, 100, 60, 60, 60], 200, 120), [[0, 1, 2, 3], [4, 5, 6]], 'junto a la placa si cabe uno');
});
ok('nada se pierde ni se repite, con anchos raros', () => {
  const anchos = Array.from({ length: 40 }, (_, i) => [30, 45, 60, 250, NaN, -5, undefined][i % 7]);
  const p = repartirEnTablas(anchos, 200, 90);
  assert.deepEqual(p.flat(), anchos.map((_, i) => i));
  assert.deepEqual(repartirEnTablas('no', 200), [[]]);
  assert.deepEqual(repartirEnTablas([10, 10], 0), [[0, 1]]);
});

/* E1 (2026-12-14): sin revistero. Las revistas van de pie en la misma fila, tras un separador de laton
   («Revistas»). La fila es: cabecera, [duros…], separador, [revistas…]. El separador va PEGADO a la primera
   revista (el indice del separador se pasa en `pegados`): nunca queda solo al final de una tabla. */
console.log('estanteria: el separador de las revistas');
ok('mixto: el separador baja con su primera revista y nunca queda solo al final de una tabla', () => {
  // cabecera 100, duros 60 60, separador 40, revistas 30 30 30 (util 280: sin pegar, separador cabria al final de la 1a tabla)
  const anchos = [100, 60, 60, 40, 30, 30, 30];
  const sin = repartirEnTablas(anchos, 280);
  assert.deepEqual(sin, [[0, 1, 2, 3, 4, 5, 6]], 'caben todas en 2 tablas');
  const util = 262;
  const lista = repartirEnTablas(anchos, util, 0, 2, [3]);
  for (const bahia of lista) assert.notEqual(bahia[bahia.length - 1], 3, 'el separador no es lo ultimo de una bahia');
  // tablas: [100 60 60 = 220] + sep(40)+rev(30)=70 -> 290 > 262: las dos piezas pegadas pasan juntas a la tabla de abajo
  const tabla2 = repartirBahias(anchos, util, 0, [3]);
  assert.deepEqual(tabla2.flatMap((b) => b.indices), anchos.map((_, i) => i), 'nada se pierde ni se repite');
  assert.deepEqual(tabla2, [{ indices: [0, 1, 2, 3, 4, 5, 6], tablas: 2 }]);
});
ok('pegado: el separador pasa a la tabla de abajo CON su primera revista, no se queda arriba solo', () => {
  // util 200: duros 90 90 = 180; separador 15 cabria en la tabla (195), la revista (30) no: sin pegar, el separador quedaria solo al final
  const anchos = [90, 90, 15, 30, 30];
  const sin = repartirBahias(anchos, 200, 0);
  assert.equal(sin[0].indices.length, 5);
  const pegado = repartirEnTablas(anchos, 200, 0, 1, [2]);    // UNA tabla por bahia: se ve donde corta
  assert.deepEqual(pegado, [[0, 1], [2, 3, 4]], 'el separador se va con la revista');
  const sinPegar = repartirEnTablas(anchos, 200, 0, 1);
  assert.deepEqual(sinPegar, [[0, 1, 2], [3, 4]], 'sin pegar, el separador quedaba solo al final (el fallo que se evita)');
});
ok('solo revistas: el separador va al principio, tras la cabecera, y la bahia no pierde nada', () => {
  const anchos = [100, 40, 30, 30, 30, 30];                    // cabecera, separador, 4 revistas
  const p = repartirBahias(anchos, 200, 0, [1]);
  assert.deepEqual(p.flatMap((b) => b.indices), [0, 1, 2, 3, 4, 5]);
  for (const b of p) { const i = b.indices.indexOf(1); if (i >= 0) assert.ok(b.indices[i + 1] === 2, 'el separador va seguido de la primera revista'); }
  assert.deepEqual(repartirEnTablas(anchos, 200, 0, 2, [1]), [[0, 1, 2, 3, 4, 5]]);
});
ok('sin revistas: no hay separador (sin pegados) y el reparto es el de siempre', () => {
  const anchos = [100, 100, 100, 100, 100, 100];
  assert.deepEqual(repartirEnTablas(anchos, 200, 120, 2, []), repartirEnTablas(anchos, 200, 120));
  assert.deepEqual(repartirEnTablas(anchos, 200, 120, 2, undefined), [[0, 1, 2, 3], [4, 5]]);
  assert.deepEqual(repartirBahias(anchos, 200, 120, []), repartirBahias(anchos, 200, 120));
});
ok('pegados raros: fuera de rango, repetidos, el ultimo, no numericos o en cadena; nada se pierde ni se repite', () => {
  const anchos = [60, 60, 60, 60, 60];
  assert.deepEqual(repartirEnTablas(anchos, 200, 0, 2, [4, 99, -1, 1.5, 'x', null]).flat(), [0, 1, 2, 3, 4], 'el ultimo y los invalidos no pegan con nada');
  assert.deepEqual(repartirEnTablas(anchos, 200, 0, 2, [1, 1, 1]).flat(), [0, 1, 2, 3, 4]);
  // una cadena de pegados (0→1→2) se queda junta aunque no quepa
  const cadena = repartirEnTablas([50, 50, 50, 50], 120, 0, 1, [0, 1]);
  assert.deepEqual(cadena, [[0, 1, 2], [3]], 'el trio pegado va junto (aunque pase del ancho, solo en su tabla)');
  assert.deepEqual(repartirEnTablas(anchos, 200, 0, 2, 'no').flat(), [0, 1, 2, 3, 4]);
});
ok('con muchas piezas (10 000) y pegados, el reparto es completo y el separador nunca es el ultimo de su bahia', () => {
  const n = 10000;
  const anchos = Array.from({ length: n }, (_, i) => 20 + (i % 7) * 9);
  const pegados = Array.from({ length: n / 50 }, (_, k) => k * 50 + 17);
  const p = repartirBahias(anchos, 300, 40, pegados);
  assert.deepEqual(p.flatMap((b) => b.indices), anchos.map((_, i) => i));
  for (const b of p) for (const s of pegados) { const i = b.indices.indexOf(s); if (i >= 0) assert.ok(i < b.indices.length - 1, 'separador ' + s + ' pegado a su revista'); }
});
ok('el HTML del separador: aria-hidden, sin caja, las revistas marcadas y nombradas', () => {
  const astro = fs.readFileSync(path.join(raiz, 'src/components/Biblioteca.astro'), 'utf8');
  assert.ok(!/revistero/i.test(astro), 'ya no hay revistero en la pagina');
  assert.match(astro, /<li class="bahia__separador" aria-hidden="true">/);
  assert.match(astro, /data-tipo=\{b\.blando \? 'blando' : 'duro'\}/);
  assert.match(astro, /t\('lib\.magazines'\)/);
  assert.ok(!/revistero/i.test(fs.readFileSync(path.join(raiz, 'src/styles/biblioteca.css'), 'utf8')), 'ni en el CSS');
  assert.ok(!/revistero/i.test(fs.readFileSync(path.join(raiz, 'src/scripts/estanteria.js'), 'utf8')), 'ni en el script del carrusel');
  assert.match(fs.readFileSync(path.join(raiz, 'src/scripts/estanteria.js'), 'utf8'), /bahia__separador/, 'el carrusel conoce el separador para pegarlo');
});

console.log('estanteria: la cuenta del carrusel (pura)');
ok('una bahia que cabe en una tabla es de UNA tabla; si no, de dos; la continuacion, igual', () => {
  assert.deepEqual(repartirBahias([100, 50, 40], 200), [{ indices: [0, 1, 2], tablas: 1 }]);
  assert.deepEqual(repartirBahias([100, 50, 60], 200), [{ indices: [0, 1, 2], tablas: 2 }]);
  assert.deepEqual(repartirBahias([100, 100, 100, 100, 60, 60, 60], 200, 120), [{ indices: [0, 1, 2, 3], tablas: 2 }, { indices: [4, 5, 6], tablas: 2 }]);
  assert.deepEqual(repartirBahias([100, 100, 100, 100, 60], 200, 120), [{ indices: [0, 1, 2, 3], tablas: 2 }, { indices: [4], tablas: 1 }]);
  assert.deepEqual(repartirBahias([100, 100, 100, 100, 90], 200, 120), [{ indices: [0, 1, 2, 3], tablas: 2 }, { indices: [4], tablas: 2 }], 'junto a la placa no cabe: empieza abajo, son dos');
});
ok('cabeEnUnaTabla: la misma regla (una pieza sola siempre cabe)', () => {
  assert.equal(cabeEnUnaTabla([250], 200), true);
  assert.equal(cabeEnUnaTabla([150, 60], 200), false);
  assert.equal(cabeEnUnaTabla([60], 200, 150), false);
  assert.equal(cabeEnUnaTabla([], 200), true);
  assert.equal(cabeEnUnaTabla('no', 200), true);
});
ok('un tema sin libros (la placa y el letrero «Pronto») cabe en una tabla', () => {
  const temas = temasDeLaEstanteria(SECCIONES, [{ id: 'a', seccion: 'teologia' }]);
  assert.equal(temas.length, SECCIONES.length);
  assert.deepEqual(temas.filter((t) => !t.vacio).map((t) => t.id), ['teologia']);
  assert.ok(temas.every((t) => Array.isArray(t.libros)));
  assert.deepEqual(repartirBahias([276, 136], 580), [{ indices: [0, 1], tablas: 1 }]);
  assert.deepEqual(temasDeLaEstanteria(null, null), []);
});
ok('filaPara: pixeles enteros entre FILA_MIN y FILA_MAX, para una o dos tablas', () => {
  assert.equal(filaPara(600, 160, 2), 220);
  assert.equal(filaPara(600, 160, 1), FILA_MAX);
  assert.equal(filaPara(200, 160, 2), FILA_MIN, 'zoom: no baja del minimo (la seccion crece)');
  assert.equal(filaPara(NaN, 160, 2), FILA_MIN);
  assert.ok(Number.isInteger(filaPara(601.7, 160.3, 2)));
});
ok('goma: dentro no cambia; pasado el primero o el ultimo se resiste (30%)', () => {
  assert.equal(goma(-50, 0, -800), -50);
  assert.equal(goma(100, 0, -800), 30);
  assert.equal(goma(-900, 0, -800), -830);
  assert.equal(goma(NaN, 0, -800), 0);
});
ok('cercano: la bahia cuyo centro queda mas cerca del centro de la ventana', () => {
  const pos = [320, 1006, 1692];
  assert.equal(cercano(pos, 640, 0), 0);
  assert.equal(cercano(pos, 640, -366 - 10), 1);
  assert.equal(cercano(pos, 640, -1052), 2);
  assert.equal(cercano([], 640, 0), 0);
});
ok('la inercia: proyectar el impulso decide hasta donde llega', () => {
  assert.equal(proyectar(-100, -2000), -500);
  assert.equal(proyectar(-100, 0), -100);
  assert.equal(proyectar(-100, NaN), -100);
});
ok('velocidad: con las muestras de los ultimos 90 ms, en px/s', () => {
  assert.equal(velocidad([[0, 0], [50, 50], [100, 100]]), 1000);
  assert.equal(velocidad([[0, 0], [200, 500], [250, 550]]), 1000, 'lo viejo no cuenta');
  assert.equal(velocidad([[0, 0]]), 0);
  assert.equal(velocidad('no'), 0);
});
ok('decidirGesto: poco de lado es nada; de arriba abajo, la pagina; de lado, arrastre', () => {
  assert.equal(decidirGesto(3, 2), 'nada');
  assert.equal(decidirGesto(2, 12), 'pagina');
  assert.equal(decidirGesto(8, 20), 'pagina');
  assert.equal(decidirGesto(-14, 4), 'arrastre');
});
ok('la rueda de lado se suelta a la pagina solo en los extremos (y con una sola bahia)', () => {
  assert.equal(ruedaSeSuelta(-30, 0, 9, 320, 320, -5000), true);
  assert.equal(ruedaSeSuelta(30, 0, 9, 320, 320, -5000), false);
  assert.equal(ruedaSeSuelta(30, 8, 9, -5000, 320, -5000), true);
  assert.equal(ruedaSeSuelta(-30, 8, 9, -5000, 320, -5000), false);
  assert.equal(ruedaSeSuelta(-30, 0, 9, 200, 320, -5000), false, 'aun estirada: no se suelta');
  assert.equal(ruedaSeSuelta(30, 0, 1, 0, 0, 0), true);
  assert.equal(ruedaSeSuelta(0, 3, 9, 0, 0, 0), true);
});
ok('el muelle llega y se asienta, sin pasarse mucho (un paso de bahia)', () => {
  let x = 0, v = 0, max = 0, t = 0;
  for (; t < 300 && !asentada(x, v, -686); t++) { [x, v] = pasoMuelle(x, v, -686, 1 / 60); max = Math.min(max, x); }
  assert.ok(asentada(x, v, -686), 'se asienta');
  assert.ok(t < 150, 'en menos de 2.5 s: ' + t);
  assert.ok(max > -686 * 1.12, 'rebota poco: ' + max);
});
ok('un arrastre de puntero (la secuencia de verdad): hacia la izquierda con impulso pasa a la siguiente', () => {
  /* el carril: tres bahias de 686 px de paso, centradas en una ventana de 1280 */
  const pos = [320, 1006, 1692], centro = 640, dest = (i) => centro - pos[i];
  const eventos = [[0, 900], [16, 896], [32, 880], [48, 850], [64, 810], [80, 770], [96, 740]];
  let base = null, x = dest(0); const muestras = []; let estado = 'nada';
  for (const [tt, cx] of eventos) {
    const dx = cx - eventos[0][1];
    if (estado === 'nada') { estado = decidirGesto(dx, 0) === 'arrastre' ? 'arrastre' : 'nada'; if (estado === 'arrastre') base = x - dx; else continue; }
    x = goma(base + dx, dest(0), dest(2));
    muestras.push([tt, cx]);
  }
  const v = velocidad(muestras);
  assert.ok(v < -1000, 'va hacia la izquierda: ' + v);
  assert.equal(cercano(pos, centro, x), 0, 'sin impulso se quedaria');
  assert.equal(cercano(pos, centro, proyectar(x, v)), 1, 'con el impulso llega a la siguiente');
});

console.log('estanteria: los adornos se mueven al tocarlos (ronda 4)');
const { ACCIONES, DURACION_ADORNO, accionDe } = await cargar('src/data/adornos.js');
const cssBiblio = fs.readFileSync(path.join(raiz, 'src/styles/biblioteca.css'), 'utf8');
ok('cada tema tiene su reaccion: el nombre de su boton en español e ingles, distinto de los demas (y el de respaldo tambien)', () => {
  const claves = [...new Set([...SECCIONES.map((s) => adornoDe(s.id).clave), ADORNO_RESPALDO])];
  for (const k of claves) for (const l of ['es', 'en']) assert.ok(typeof ACCIONES[k]?.[l] === 'string' && ACCIONES[k][l].length > 6, `${k} ${l}`);
  for (const l of ['es', 'en']) assert.equal(new Set(claves.map((k) => ACCIONES[k][l])).size, claves.length, l + ': sin repetir');
  assert.equal(accionDe('computador', 'es'), 'Prender el computador');
  assert.equal(accionDe('computador', 'en'), 'Turn on the computer');
  assert.equal(accionDe('computador', 'pt'), 'Prender el computador', 'un idioma sin el suyo: español');
  assert.equal(accionDe('constructor', 'es'), ACCIONES[ADORNO_RESPALDO].es, 'una clave rara: la del respaldo');
});
ok('cada dibujo lleva sus piezas que se mueven (clases ad-*) y el CSS le da su gesto', () => {
  for (const [k, { cuerpo }] of Object.entries(DIBUJOS)) {
    const piezas = [...cuerpo.matchAll(/class="(ad-[a-z0-9 -]+)"/g)].map((m) => m[1]);
    assert.ok(piezas.length >= 1, k + ': sin piezas');
    assert.ok(cssBiblio.includes(`.is-jugando[data-adorno="${k}"]`), k + ': sin animacion en biblioteca.css');
    for (const p of piezas.flatMap((x) => x.split(' '))) assert.ok(cssBiblio.includes('.' + p), `${k}: la pieza .${p} no se mueve`);
  }
});
ok('ninguna reaccion pasa de DURACION_ADORNO (1,2 s), nada corre sin tocar y con movimiento reducido solo hay luz', () => {
  assert.equal(DURACION_ADORNO, 1200);
  const i = cssBiblio.indexOf('LOS ADORNOS SE MUEVEN'), j = cssBiblio.indexOf('Con movimiento reducido nada se mueve');
  const bloque = cssBiblio.slice(i, j);
  assert.ok(i > 0 && j > i);
  assert.match(bloque, /\.adorno\.is-jugando \{ --t: 1\.1s; \}/);
  for (const m of bloque.matchAll(/animation: ad-[a-z-]+ ([\d.]+)s [^;]*?(?: ([\d.]+)s)? both;/g)) {
    const dur = parseFloat(m[1]); const retraso = m[2] ? parseFloat(m[2]) : 0;
    const veces = /linear 3 both/.test(m[0]) ? 3 : 1;
    assert.ok(dur * veces + retraso <= 1.2 + 1e-9, m[0]);
  }
  for (const m of bloque.matchAll(/^\.[^{]*\{[^}]*animation:[^}]*\}/gm)) assert.ok(/\.is-jugando/.test(m[0].split('{')[0]), 'solo con .is-jugando: ' + m[0].slice(0, 60));
  assert.match(cssBiblio, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.adorno\.is-jugando \*, \.adorno\.is-jugando svg \{ animation: none !important; \}[\s\S]*?\.adorno\.is-jugando::after \{ animation: ad-luz-quieta/);
  assert.ok(!/animation:[^;]*infinite/.test(bloque), 'nada sin fin');
});
ok('cada pieza termina su gesto donde descansa: el ultimo fotograma deja la opacidad de reposo y la pieza en su sitio', () => {
  const bloque = cssBiblio.slice(cssBiblio.indexOf('LOS ADORNOS SE MUEVEN'), cssBiblio.indexOf('Con movimiento reducido nada se mueve'));
  const fotogramas = {};
  for (const m of cssBiblio.matchAll(/@keyframes (ad-[a-z-]+) \{([\s\S]*?\})\s*\}/g)) {
    const pasos = [...m[2].matchAll(/([^{}]+)\{([^}]*)\}/g)].map((p) => ({ en: p[1].trim(), decl: p[2] }));
    fotogramas[m[1]] = pasos.find((p) => p.en.split(',').map((x) => x.trim()).some((x) => x === '100%' || x === 'to'));
  }
  /* el globo termina corrido justo un continente entero: su copia (translate(-76 0)) queda donde estaba el original */
  const GIRO_COMPLETO = new Set(['ad-gira-globo']);
  const neutro = (t) => t.replace(/translate[XY]?\(0(px)?(, ?0(px)?)?\)|rotate\(0(deg)?\)|scale[XY]?\(1\)/g, '').trim() === '';
  let piezas = 0;
  for (const m of bloque.matchAll(/\.is-jugando\[data-adorno="([a-z]+)"\] \.(ad-[a-z0-9]+) \{[^}]*animation: (ad-[a-z-]+)/g)) {
    const [, clave, clase, nombre] = m;
    const ultimo = fotogramas[nombre];
    assert.ok(ultimo, `${nombre}: sin fotograma final (100% o to)`);
    const elementos = [...DIBUJOS[clave].cuerpo.matchAll(new RegExp(`<[a-z]+ [^>]*class="[^"]*\\b${clase}\\b[^"]*"[^>]*>`, 'g'))].map((x) => x[0]);
    assert.ok(elementos.length, `${clave}: .${clase} no esta en su dibujo`);
    const op = /opacity:\s*([\d.]+)/.exec(ultimo.decl);
    if (op) for (const el of elementos) {
      const reposo = /\sopacity="([\d.]+)"/.exec(el);
      assert.equal(parseFloat(op[1]), reposo ? parseFloat(reposo[1]) : 1, `${clave} .${clase} (${nombre}): termina en opacity ${op[1]} y descansa en ${reposo ? reposo[1] : 1}`);
    }
    /* el sitio solo importa si en reposo se ve (un brillo que descansa en opacity 0 puede terminar donde sea) */
    const seVe = elementos.some((el) => { const r = /\sopacity="([\d.]+)"/.exec(el); return !r || parseFloat(r[1]) > 0; });
    const tr = /transform:\s*([^;]+)/.exec(ultimo.decl);
    if (tr && seVe && !GIRO_COMPLETO.has(nombre)) assert.ok(neutro(tr[1]), `${clave} .${clase} (${nombre}): termina en «${tr[1]}», no en su sitio`);
    piezas++;
  }
  assert.ok(piezas >= 20, 'se revisaron las piezas: ' + piezas);
});
ok('sin el carrusel los adornos no hacen nada: nacen sin foco ni nombre y el carrusel los enciende', () => {
  const b = fs.readFileSync(path.join(raiz, 'src/components/Biblioteca.astro'), 'utf8');
  assert.match(b, /aria-label=\{accionDe\(m\.adorno\.clave, lang\)\} tabindex="-1" aria-hidden="true" data-adorno-apagado/);
  assert.match(cssBiblio, /\.adorno \{[^}]*pointer-events: none;[^}]*\}/);
  assert.match(cssBiblio, /\.estanteria\.is-js \.adorno \{ pointer-events: auto; cursor: pointer; \}/);
  const e = fs.readFileSync(path.join(raiz, 'src/scripts/estanteria.js'), 'utf8');
  assert.ok(e.indexOf("caja.classList.add('is-js');") < e.indexOf("removeAttribute('aria-hidden')"), 'se encienden despues de is-js');
  assert.match(e, /a\.removeAttribute\('tabindex'\);\s*a\.removeAttribute\('aria-hidden'\);\s*a\.removeAttribute\('data-adorno-apagado'\);/);
  assert.match(cssBiblio, /@media \(forced-colors: active\) \{[\s\S]*?\.adorno \{ forced-color-adjust: none; background: transparent; border: 0; \}/);
});
ok('el adorno es un boton de verdad y solo juega el de la bahia del centro (el de un lado primero la trae)', () => {
  const e = fs.readFileSync(path.join(raiz, 'src/scripts/estanteria.js'), 'utf8');
  assert.match(e, /e\.target\.closest\('\.adorno'\)/);
  assert.match(e, /if \(i !== idx\) \{ cerrarTemas\(false\); ir\(i\); return; \}/);
  assert.match(e, /boton\._fin = setTimeout\(\(\) => boton\.classList\.remove\('is-jugando'\), DURACION_ADORNO\)/);
  const b = fs.readFileSync(path.join(raiz, 'src/components/Biblioteca.astro'), 'utf8');
  assert.match(b, /<button class="adorno" type="button" data-adorno=\{m\.adorno\.clave\} aria-label=\{accionDe\(m\.adorno\.clave, lang\)\}/);
});

console.log('estanteria: la fuente');
ok('site.js baja el carrusel con import() antes de la biblioteca, y la rueda de arriba abajo es de la pagina', () => {
  const s = fs.readFileSync(path.join(raiz, 'src/scripts/site.js'), 'utf8');
  assert.match(s, /import \{ estanteria \} from '\.\/estanteria-puente\.js';/);
  assert.ok(!/from '\.\/estanteria\.js'/.test(s), 'el carrusel no va en el paquete de todas las paginas');
  assert.ok(s.indexOf("import('./estanteria.js')") > 0 && s.indexOf("import('./estanteria.js')") < s.indexOf('\ninitGlossary();'));
  const e = fs.readFileSync(path.join(raiz, 'src/scripts/estanteria.js'), 'utf8');
  assert.match(e, /if \(!deLado && !e\.shiftKey\) return;/);
  assert.match(e, /if \(arrastre \|\| !e\.isPrimary/);
  assert.match(e, /matches\(':focus-visible'\)/);
  assert.match(e, /prefers-reduced-motion: reduce/);
  assert.match(e, /visibilitychange/);
  assert.ok(!/innerHTML/.test(e), 'la bahia de continuacion sale de un <template>, no de innerHTML');
  assert.ok(!/\.disabled\s*=/.test(e), 'las flechas usan aria-disabled (disabled tira el foco)');
});


const { rutaDe, slugDe, rutasMovidas, SLUGS } = await cargar('src/i18n/rutas.js');
console.log('las direcciones por idioma (i18n/rutas.js)');
ok('Recursos: /es/recursos/ y /en/resources/; las demas secciones, igual que su clave', () => {
  assert.equal(rutaDe('es', 'writing'), '/es/recursos/');
  assert.equal(rutaDe('en', 'writing'), '/en/resources/');
  assert.equal(rutaDe('pt', 'writing'), '/pt/recursos/', 'un idioma sin el suyo usa el de español');
  assert.equal(rutaDe('es', 'about'), '/es/camino/');
  assert.equal(rutaDe('en', 'about'), '/en/about/');
  assert.equal(rutaDe('es', 'portal'), '/es/portal/', 'el portal no cambia (Supabase y Google tienen su direccion)');
  assert.equal(rutaDe('es', 'vista'), '/es/vista/', 'los enlaces privados tampoco');
  assert.equal(rutaDe('es', 'privacidad'), '/es/privacidad/', 'la que tiene registrada Google Cloud Branding');
  assert.equal(rutaDe('es', 'terminos'), '/es/terminos/', 'la que tiene registrada Google Cloud Branding');
  assert.equal(rutaDe('en', 'privacidad'), '/en/privacy/');
  assert.equal(rutaDe('en', 'terminos'), '/en/terms/');
  assert.equal(rutaDe('es', 'meet'), '/es/agendar/');
  assert.equal(rutaDe('en', 'meet'), '/en/meet/');
  assert.equal(rutaDe('en', ''), '/en/');
  assert.equal(rutaDe('es', '/writing/x/'), '/es/recursos/x/');
  assert.equal(slugDe('en', 'constructor'), 'constructor', 'un nombre raro no busca en el prototipo');
});
ok('rutasMovidas: la direccion vieja de cada idioma lleva a la nueva; un idioma apagado, a la de español', () => {
  const m = rutasMovidas(['es', 'en', 'pt', 'fr', 'it'], ['es', 'en'], 'es');
  const de = Object.fromEntries(m.map((x) => [x.desde, x.hacia]));
  assert.deepEqual(de, {
    'es/work': '/es/trabajos/', 'pt/work': '/es/trabajos/', 'fr/work': '/es/trabajos/', 'it/work': '/es/trabajos/',
    'es/projects': '/es/proyectos/', 'pt/projects': '/es/proyectos/', 'fr/projects': '/es/proyectos/', 'it/projects': '/es/proyectos/',
    'es/writing': '/es/recursos/', 'en/writing': '/en/resources/', 'pt/writing': '/es/recursos/', 'fr/writing': '/es/recursos/', 'it/writing': '/es/recursos/',
    'es/about': '/es/camino/', 'pt/about': '/es/camino/', 'fr/about': '/es/camino/', 'it/about': '/es/camino/',
    'es/contact': '/es/contacto/', 'pt/contact': '/es/contacto/', 'fr/contact': '/es/contacto/', 'it/contact': '/es/contacto/',
    'es/meet': '/es/agendar/', 'pt/meet': '/es/agendar/', 'fr/meet': '/es/agendar/', 'it/meet': '/es/agendar/',
    'en/privacidad': '/en/privacy/', 'pt/privacidad': '/es/privacidad/', 'fr/privacidad': '/es/privacidad/', 'it/privacidad': '/es/privacidad/',
    'en/terminos': '/en/terms/', 'pt/terminos': '/es/terminos/', 'fr/terminos': '/es/terminos/', 'it/terminos': '/es/terminos/'
  }, 'cada direccion vieja lleva DIRECTO a la final (sin cadenas); en ingles solo cambio Recursos');
  assert.equal(m.length, Object.keys(de).length, 'sin repetidas');
  assert.ok(m.every((x) => !m.some((y) => y.desde === x.hacia.replace(/^\/|\/$/g, ''))), 'ninguna lleva a otra direccion vieja');
  for (const m of rutasMovidas(['es', 'en', 'pt'], ['es', 'en'])) {
    assert.match(m.desde, /^[a-z]{2}\/[a-z0-9-]+$/);
    assert.match(m.hacia, /^\/[a-z]{2}\/([a-z0-9-]+\/)*$/, 'la misma forma que acepta /idioma-apagado.js');
  }
  assert.ok(Object.keys(SLUGS).every((k) => RUTAS_RESERVADAS.includes(k) && Object.values(SLUGS[k]).every((v) => RUTAS_RESERVADAS.includes(v))), 'claves y slugs reservados para los enlaces cortos');
});
ok('el tema `prompts` se llama «Instrucciones» en español y sigue siendo «Prompts» en ingles; su id no cambia', () => {
  const p = SECCIONES.find((x) => x.id === 'prompts');
  assert.equal(p.nombre.es, 'Instrucciones');
  assert.equal(p.nombre.en, 'Prompts');
  assert.equal(adornoDe('prompts').clave, 'maquina');
});
ok('ningun enlace del codigo apunta a una direccion vieja (/xx/writing/, /es/work/, /es/projects/, /es/about/, /es/contact/)', () => {
  const malos = [];
  const mirar = (dir) => {
    for (const e of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })) {
      const r = path.join(dir, e.name);
      if (e.isDirectory()) { if (!/un-mismo-sentir|node_modules/.test(r)) mirar(r); continue; }
      if (!/\.(astro|js|mjs|jsx)$/.test(e.name)) continue;
      const t = fs.readFileSync(path.join(raiz, r), 'utf8');
      /* rutas.js y la pagina nombran las direcciones viejas en su comentario: es lo que documentan */
      if (/i18n[\\/]rutas\.js$|\[recursos\]\.astro$/.test(r)) continue;
      if (/["'`(]\/(\$\{[^}]+\}|[a-z]{2})\/writing\//.test(t)) malos.push(r);
      /* las de español: en ingles /en/work/ sigue siendo la buena, asi que solo se busca /es/… o /${lang}/… escrito a mano */
      else if (/["'`(]\/(\$\{lang\}|es)\/(work|projects|about|contact|meet)\//.test(t)) malos.push(r);
      /* las legales: en ingles ya no son /en/privacidad/; un /${lang}/privacidad/ escrito a mano daria la vieja en /en/ */
      else if (/["'`(]\/(\$\{lang\}|en)\/(privacidad|terminos)\//.test(t)) malos.push(r);
    }
  };
  mirar('src');
  assert.deepEqual(malos, []);
});

console.log('estanteria: la pagina compilada (dist/)');
const distDe = (l) => path.join(raiz, 'dist', ...rutaDe(l, 'writing').split('/').filter(Boolean), 'index.html');
if (!fs.existsSync(distDe('es'))) {
  console.log('      (sin dist/: se salta; corre despues de `astro build`)');
} else {
  const { useT } = await cargar('src/i18n/utils.js');
  for (const l of ['es', 'en']) {
    const html = fs.readFileSync(distDe(l), 'utf8');
    const sinPlantilla = html.replace(/<template[\s\S]*?<\/template>/g, '');
    const say = (o) => o[l] ?? o.es;
    const t = useT(l);
    const conLibros = SECCIONES.filter((s) => LIBROS.some((b) => b.seccion === s.id && fichaLibro(b, l, datos, '/')));
    ok(`${rutaDe(l, 'writing')}: una bahia por CADA tema (${SECCIONES.length}), con su h3, su lema y su adorno; «Pronto» en los ${SECCIONES.length - conLibros.length} sin libros`, () => {
      const bahias = [...sinPlantilla.matchAll(/<div class="estante bahia"[^>]*>/g)].map((m) => m[0]);
      assert.equal(bahias.length, SECCIONES.length);
      SECCIONES.forEach((s, i) => {
        assert.match(bahias[i], new RegExp(`data-tema="${s.id}"`));
        assert.match(bahias[i], /role="group"/);
        assert.ok(!/data-tags/.test(bahias[i]), 'sin data-tags (ya no hay filtro)');
        assert.ok(bahias[i].includes(`aria-roledescription="${t('lib.shelf.role')}"`));
        assert.ok(bahias[i].includes(`aria-label="${t('lib.shelf.of').replace('{i}', i + 1).replace('{n}', SECCIONES.length).replace('{tema}', say(s.nombre))}"`), bahias[i]);
        assert.equal(/data-vacio/.test(bahias[i]), !conLibros.includes(s), s.id + ' vacio');
        assert.ok(sinPlantilla.includes(`id="tema-${s.id}">${say(s.nombre)}</h3>`), s.id + ' h3');
        const bahia = sinPlantilla.slice(sinPlantilla.indexOf(`id="estante-${s.id}"`));
        assert.ok(bahia.indexOf('class="bahia__rotulo"') < bahia.indexOf('class="bahia__mueble"') && bahia.indexOf(`id="tema-${s.id}"`) < bahia.indexOf('class="bahia__mueble"'), s.id + ': la placa cuelga encima, fuera del mueble');
        assert.ok(sinPlantilla.includes(`class="placa__linea">${say(s.lema)}</p>`), s.id + ' lema');
        assert.ok(sinPlantilla.includes(`<button class="adorno" type="button" data-adorno="${adornoDe(s.id).clave}" aria-label="${ACCIONES[adornoDe(s.id).clave][l]}"`), s.id + ': su adorno es un boton con su nombre');
      });
      assert.equal((sinPlantilla.match(/class="bahia__pronto"/g) || []).length, SECCIONES.length - conLibros.length);
      assert.ok(sinPlantilla.includes(`<span class="letrero__carta">${t('soon.badge')}</span>`));
    });
    ok(`${rutaDe(l, 'writing')}: el carrusel dice lo que es (region con nombre y foco, grupos sin lista, flechas con nombre, aviso, plantilla)`, () => {
      assert.match(html, new RegExp(`class="estanteria__ventana" role="region" aria-roledescription="${t('lib.shelf.carousel')}" aria-label="${t('lib.shelf.region')}" tabindex="0"`));
      assert.match(html, /<div class="estanteria__carril">/);
      assert.ok(!/<ul class="estanteria__carril"/.test(html));
      assert.ok(html.includes(`data-ir="-1" aria-label="${t('lib.shelf.prev')}" aria-disabled="true"`) && html.includes(`data-ir="1" aria-label="${t('lib.shelf.next')}"`));
      assert.match(html, /role="status" aria-live="polite" data-anuncio/);
      assert.match(html, /<template data-sigue-plantilla>\s*<div class="estante bahia bahia--sigue"[\s\S]*<\/template>/);
      assert.ok(html.includes(t('lib.shelf.more')));
      assert.match(html, /data-estanteria-mandos hidden/, 'las flechas nacen escondidas: sin JavaScript no sirven');
      assert.match(html, /data-estanteria-temas hidden/, 'el boton de los temas tambien');
      assert.ok(!/biblio__chip/.test(html), 'ya no hay fila de fichas');
      assert.match(html, new RegExp(`<button class="temas__boton" type="button" aria-expanded="false" aria-controls="temas-panel" data-temas-boton>\\s*<span>${t('lib.topics')}</span>`));
      assert.match(html, /<div class="temas__panel" id="temas-panel" role="group" aria-label="[^"]+" data-temas-panel hidden>/);
      assert.equal((sinPlantilla.match(/<button class="temas__item" type="button" data-tema-id="[a-z]+" aria-current="false">/g) || []).length, SECCIONES.length);
      SECCIONES.forEach((s) => assert.ok(sinPlantilla.includes(`<span class="temas__nombre">${say(s.nombre)}</span>`), s.id + ' en el panel'));
      assert.equal((sinPlantilla.match(/<span class="temas__icono" aria-hidden="true">\s*<svg viewBox/g) || []).length, SECCIONES.length, 'cada tema con su icono');
      const estante = sinPlantilla.slice(sinPlantilla.indexOf('id="biblioteca"'), sinPlantilla.indexOf('id="destacados"'));
      assert.ok(estante.length > 1000 && !new RegExp(`>${t('lib.book')}: <`).test(estante), 'sin «Libro:» delante de cada lomo (el grupo ya lo dice)');
    });
    ok(`${rutaDe(l, 'writing')}: Destacados ya no tiene filas por tema ni buscador (cartelera y «Pronto», si hay)`, () => {
      const dest = html.slice(html.indexOf('id="destacados"'));
      assert.ok(html.includes('id="destacados"'));
      assert.ok(!/data-dest-buscar|data-dest-campo|data-dest-vacio|data-dest-filas/.test(html));
      assert.ok(!/<a class="dest__tarjeta"/.test(dest), 'ninguna tarjeta de libro en filas');
      assert.ok((dest.match(/data-fila/g) || []).length <= 1);
      assert.match(dest, /class="cartelera"/);
    });
    ok(`${rutaDe(l, 'writing')}: la busqueda de la cabecera lleva a la estanteria y su aviso ya esta en la pagina`, () => {
      assert.match(html, /action="#biblioteca" data-hero-buscar/);
      assert.match(html, /<p class="sr-only" role="status" data-hero-estado><\/p>/);
      assert.match(html, /data-hero-nada aria-hidden="true" hidden/);
      assert.ok((sinPlantilla.match(/class="libro-item"[^>]*data-buscar="/g) || []).length > 0);
    });
  }
}

console.log('libros del panel (Developer-Mode): en el idioma en que se escribieron');
const delPanel = (extra) => generico({ id: 'liberdade', panel: true, idiomas: ['pt'], idiomaOriginal: 'pt', titulo: { pt: 'Liberdade' }, ...extra });
ok('un libro del panel en portugues pasa la comprobacion; uno del codigo en portugues no', () => {
  const B2 = { ...BOOKS, ...hechos('liberdade', ['pt']) };
  comprobar(con({ LIBROS: [...LIBROS, delPanel()], BOOKS: B2 }));
  assert.throws(() => comprobar(con({ LIBROS: [...LIBROS, delPanel({ panel: undefined })], BOOKS: B2 })), /idiomas/);
  assert.throws(() => comprobar(con({ LIBROS: [...LIBROS, delPanel({ idiomas: ['../'] })], BOOKS: B2 })), /idiomas/);
});
ok('variante: el libro en portugues se abre en portugues en TODAS las paginas, con su marca fuera de /pt/', () => {
  const B2 = hechos('liberdade', ['pt']);
  const l = delPanel();
  assert.deepEqual([variante(l, 'pt', B2).lang, variante(l, 'pt', B2).marca], ['pt', null]);
  for (const p of ['es', 'en', 'fr', 'it']) assert.deepEqual([variante(l, p, B2).lang, variante(l, p, B2).marca], ['pt', 'PT'], p);
});
ok('variante: un libro en portugues Y español se abre en portugues en /pt/ y en español en /es/', () => {
  const B2 = hechos('liberdade', ['pt', 'es']);
  const l = delPanel({ idiomas: ['pt', 'es'], titulo: { pt: 'Liberdade', es: 'Libertad' } });
  assert.equal(variante(l, 'pt', B2).lang, 'pt');
  assert.equal(variante(l, 'es', B2).lang, 'es');
  assert.equal(variante(l, 'en', B2).lang, 'es', 'en /en/ sigue el orden de siempre: ingles, luego español');
});
ok('un libro del panel que pierde un idioma (su PDF no se convirtio) no tumba la compilacion', () => {
  const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
  /* La misma cuenta que data/biblioteca.js → convertido(), con un libro es+en del que solo quedo el es */
  const l = delPanel({ id: 'dos', idiomas: ['es', 'en'], titulo: { es: 'Dos', en: 'Two' }, subtitulo: { es: 'a', en: 'b' } });
  const B2 = { ...BOOKS, ...hechos('dos', ['es']) };
  const solo = (o) => Object.fromEntries(Object.entries(o).filter(([x]) => ['es'].includes(x)));
  const queda = { ...l, idiomas: ['es'], titulo: solo(l.titulo), subtitulo: solo(l.subtitulo) };
  comprobar(con({ LIBROS: [...LIBROS, queda], BOOKS: B2 }));
  assert.match(leer('src/data/biblioteca.js'), /titulo: solo\(l\.titulo\)/);
});
ok('variante: los libros de hoy (español/ingles) se abren igual que antes', () => {
  const B2 = hechos('prueba', ['es', 'en']);
  const l = generico({ idiomas: ['es', 'en'] });
  for (const [p, esperado] of [['es', 'es'], ['en', 'en'], ['pt', 'es'], ['fr', 'en'], ['it', 'en']]) assert.equal(variante(l, p, B2).lang, esperado, p);
});

/* =====================================================================
   EL ENLACE CORTO: juanjolopezramirez.com/<id>
   ===================================================================== */
const leerFuente = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const SITIO = 'https://juanjolopezramirez.com';
const { enlacesDeLibros, nombresDeLaRaiz, ANCHO_LIVIANA, aligerar } = await cargar('src/data/enlaces-libros.js');
const { UI, LANGS } = await cargar('src/i18n/ui.js');

console.log('enlace corto: nombres reservados');
ok('la lista incluye la de la raiz del sitio y los cinco idiomas', () => {
  /* copiar, nota e ir: las paginas a las que llevan el boton de copiar, las notas y los botones de enlace de un PDF
     (pages/copiar.astro, pages/nota.astro, pages/ir.astro) */
  for (const id of ['es', 'en', 'pt', 'fr', 'it', 'portal', 'vista', 'actividad', 'taller-hoja', 'api', 'robots', 'sitemap', 'favicon', 'assets', 'books', 'sounds', '_astro', 'admin', 'login', 'www', 'index', '404', 'ads', 'humans', 'security', 'manifest', 'feed', 'rss', 'sw', 'static', 'public', 'copiar', 'nota', 'ir']) {
    assert.ok(RUTAS_RESERVADAS.includes(id), id);
    assert.ok(RESERVADOS.has(id), id);
  }
  for (const a of ANCLAS_RESERVADAS) assert.ok(RESERVADOS.has(a), a);
});
ok('todo lo que HAY en la raiz (public/ y src/pages) esta en la lista reservada', () => {
  const hay = nombresDeLaRaiz(raiz);
  assert.ok(hay.length >= 8, 'se leyo la raiz');
  for (const nombre of hay) assert.ok(RESERVADOS.has(nombre) || nombre === 'robots', `${nombre}: una pagina o carpeta de la raiz que un libro podria quitar`);
  /* y lo que compila Astro en dist/ si esta */
  const dist = path.join(raiz, 'dist');
  if (fs.existsSync(dist)) {
    for (const e of fs.readdirSync(dist)) {
      if (e.startsWith('.')) continue;   // .nojekyll
      const nombre = e.split('.')[0].toLowerCase();
      if (LIBROS.some((l) => l.id === nombre)) continue;   // las paginas de los libros
      assert.ok(RESERVADOS.has(nombre), `dist/${e}`);
    }
  }
});
ok('ningun libro de hoy (ni alias) se llama como una direccion reservada', () => {
  for (const l of LIBROS) assert.equal(RESERVADOS.has(l.id), false, l.id);
  for (const alias of ['ahavah', 'agapi']) assert.equal(RESERVADOS.has(alias), false, alias);
});
ok('comprobar() para la compilacion si un libro se llama como una direccion, y lo dice en claro', () => {
  for (const id of ['portal', 'vista', 'actividad', 'api', 'robots', 'sitemap', 'favicon', 'assets', 'books', 'sounds', 'admin', 'login', 'www', 'index', 'es', 'en', 'pt', 'fr', 'it']) {
    assert.throws(() => comprobar(con({ LIBROS: [...LIBROS, generico({ id })], BOOKS: { ...BOOKS, ...hechos(id, ['es']) } })), /direccion de la web/, id);
  }
  assert.throws(() => comprobar(con({ LIBROS: [...LIBROS, generico({ id: 'portal' })], BOOKS: { ...BOOKS, ...hechos('portal', ['es']) } })), /«portal»/);
  /* y uno normal sigue pasando */
  comprobar(con({ LIBROS: [...LIBROS, generico({ id: 'libertad' })], BOOKS: { ...BOOKS, ...hechos('libertad', ['es']) } }));
});

console.log('enlace corto: la direccion');
ok('enlaceCorto: https://dominio/<id>, sin barra doble y sin ids reservados', () => {
  assert.equal(enlaceCorto(SITIO, 'ahava'), 'https://juanjolopezramirez.com/ahava');
  assert.equal(enlaceCorto(SITIO + '/', 'ahava'), 'https://juanjolopezramirez.com/ahava');
  assert.equal(enlaceCorto('http://localhost:4325', 'ahava'), 'http://localhost:4325/ahava');
  for (const malo of ['portal', 'es', 'Ahava', 'a-b', '', 'ahava/x', '../x', '__proto__', null, undefined, 5]) assert.equal(enlaceCorto(SITIO, malo), null, String(malo));
  for (const malo of ['', null, undefined, 'juanjolopezramirez.com', 'javascript:alert(1)', 'https://', 'https://a.com/x']) assert.equal(enlaceCorto(malo, 'ahava'), null, String(malo));
});
ok('enlaceVisible: sin https:// («juanjolopezramirez.com/ahava»)', () => {
  assert.equal(enlaceVisible(SITIO, 'ahava'), 'juanjolopezramirez.com/ahava');
  assert.equal(enlaceVisible(SITIO, 'portal'), null);
});
ok('enlaceLargo: la direccion de Recursos de cada idioma + #<id> (/es/recursos/, /en/resources/)', () => {
  assert.equal(enlaceLargo(SITIO, 'es', 'ahava'), 'https://juanjolopezramirez.com/es/recursos/#ahava');
  assert.equal(enlaceLargo(SITIO, 'en', 'ahava'), 'https://juanjolopezramirez.com/en/resources/#ahava');
  assert.equal(enlaceLargo(SITIO, 'xx1', 'ahava'), null);
  assert.equal(enlaceLargo(SITIO, 'es', 'A b'), null);
});
ok('idiomaDeEnlace: el del navegador si la web lo tiene; si no, español', () => {
  const L = ['es', 'en', 'pt', 'fr', 'it'];
  assert.equal(idiomaDeEnlace(['en-US', 'es'], L, 'es'), 'en');
  assert.equal(idiomaDeEnlace(['pt-BR'], L, 'es'), 'pt');
  assert.equal(idiomaDeEnlace(['de-DE', 'FR-ca', 'en'], L, 'es'), 'fr');
  assert.equal(idiomaDeEnlace(['de', 'ja'], L, 'es'), 'es');
  assert.equal(idiomaDeEnlace([], L, 'es'), 'es');
  assert.equal(idiomaDeEnlace('it-IT', L, 'es'), 'it');
  assert.equal(idiomaDeEnlace(undefined, L, 'es'), 'es');
  assert.equal(idiomaDeEnlace(['constructor', '__proto__'], L, 'es'), 'es');
});
ok('idiomaDeEnlace con idiomas apagados: el primero que se reconoce manda; si esta apagado, al de siempre', () => {
  const A = ['es', 'en'], OFF = ['pt', 'fr', 'it'];
  assert.equal(idiomaDeEnlace(['pt-BR', 'en'], A, 'es', OFF), 'es', 'portugues primero: español, no ingles');
  assert.equal(idiomaDeEnlace(['de', 'fr-CA', 'en'], A, 'es', OFF), 'es');
  assert.equal(idiomaDeEnlace(['en-GB', 'it'], A, 'es', OFF), 'en');
  assert.equal(idiomaDeEnlace(['de', 'ja', 'en'], A, 'es', OFF), 'en');
  assert.equal(idiomaDeEnlace(['it-IT'], A, 'es', OFF), 'es');
  assert.equal(idiomaDeEnlace(['es-CO'], A, 'es', OFF), 'es');
});

console.log('enlace corto: comprobarRutas (las paginas)');
ok('los libros de hoy pasan, aun con lo que hay de verdad en la raiz', () => {
  assert.deepEqual(comprobarRutas(LIBROS.map((l) => l.id), nombresDeLaRaiz(raiz)), LIBROS.map((l) => l.id));
});
ok('se para, en español claro, si un id choca con la lista, con un archivo de la raiz o con otro libro', () => {
  assert.throws(() => comprobarRutas(['ahava', 'portal']), /«portal».*direccion que ya es de la web/s);
  assert.throws(() => comprobarRutas(['ahava', 'misitio'], ['MiSitio']), /«misitio».*raiz de la web/s);
  assert.throws(() => comprobarRutas(['ahava', 'ahava']), /repetido/);
  assert.throws(() => comprobarRutas(['con-guion']), /sin guiones/);
  assert.throws(() => comprobarRutas([5]), /enlace corto/);
});

console.log('enlace corto: una pagina por libro y su vista previa');
ok('urlAbsoluta: con dominio, sin // ni .. ni esquemas', () => {
  assert.equal(urlAbsoluta(SITIO, 'books/ahava/es/01-900.jpg'), 'https://juanjolopezramirez.com/books/ahava/es/01-900.jpg');
  assert.equal(urlAbsoluta(SITIO, '/assets/img/me-quote.jpg'), 'https://juanjolopezramirez.com/assets/img/me-quote.jpg');
  for (const mala of ['//otro.sitio/x.jpg', 'https://otro.sitio/x.jpg', 'javascript:alert(1)', '../x', 'a b', '', null]) assert.equal(urlAbsoluta(SITIO, mala), null, String(mala));
  assert.equal(urlAbsoluta('', 'x.jpg'), null);
});
ok('recortarTexto: una frase entera si cabe; si no, una palabra entera con «…»', () => {
  const t = 'Ahavá es amor que se decide más que se siente: como quien defiende a un desconocido del linchamiento aunque le cueste seguidores. No espera «tener ganas»; quiere el bien del otro y actúa por él.';
  assert.equal(recortarTexto(t), 'Ahavá es amor que se decide más que se siente: como quien defiende a un desconocido del linchamiento aunque le cueste seguidores.');
  const largo = 'palabra '.repeat(60);
  const r = recortarTexto(largo, 50);
  assert.ok(r.endsWith('…') && r.length <= 50 && !/palabr…$/.test(r), r);
  assert.equal(recortarTexto('  corto   y\nlimpio '), 'corto y limpio');
  assert.equal(recortarTexto(null), '');
});
ok('portadaDeLibro: la primera pagina del PDF a 900 px, con sus medidas; sin PDF, null', () => {
  const ahava = LIBROS.find((l) => l.id === 'ahava');
  const p = portadaDeLibro(ahava, BOOKS);
  assert.deepEqual([p.ruta, p.ancho, p.alto], ['books/ahava/es/01-900.jpg', 900, Math.round(900 / BOOKS.ahava.es.ratio)]);
  assert.equal(portadaDeLibro(LIBROS.find((l) => l.id === 'emet'), BOOKS), null);
});
ok('ogDeLibro: titulo, descripcion, imagen ABSOLUTA, url corta, tipo, locale y medidas', () => {
  const og = ogDeLibro({ id: 'ahava', titulo: 'Ahavá', glosa: 'Amor', resumen: '', idioma: 'es', origen: SITIO, imagen: { ruta: 'books/ahava/es/01-900.jpg', ancho: 900, alto: 1273, v: 'abc' } });
  assert.equal(og.title, 'Ahavá · Amor');
  assert.equal(og.description, 'Amor. Un libro de Juan José López Ramírez.');
  assert.equal(og.image, 'https://juanjolopezramirez.com/books/ahava/es/01-900.jpg?v=abc');
  assert.equal(og.url, 'https://juanjolopezramirez.com/ahava/');
  assert.deepEqual([og.type, og.locale, og.imageWidth, og.imageHeight], ['book', 'es_LA', 900, 1273]);
  assert.equal(og.imageAlt, 'Portada de «Ahavá»');
  /* sin glosa ni resumen: una frase corta */
  assert.match(ogDeLibro({ id: 'x', titulo: 'X', glosa: '', idioma: 'zz', origen: SITIO, imagen: OG_RESPALDO }).description, /^Un libro de Juan José López Ramírez, en su biblioteca de Recursos\.$/);
  assert.equal(ogDeLibro({ id: 'x', titulo: 'X', idioma: 'zz', origen: SITIO, imagen: OG_RESPALDO }).locale, null);
  /* un id reservado, o un dominio roto, no dan etiquetas */
  assert.equal(ogDeLibro({ id: 'portal', titulo: 'X', origen: SITIO, imagen: OG_RESPALDO }), null);
  assert.equal(ogDeLibro({ id: 'x', titulo: 'X', origen: '', imagen: OG_RESPALDO }), null);
  assert.ok(Object.keys(OG_LOCALES).every((l) => ['es', 'en', 'pt', 'fr', 'it'].includes(l)));
});
ok('una pagina por libro: ahava, emet, agape, rhema; cada una con su vista previa completa', () => {
  const lista = enlacesDeLibros(SITIO, raiz);
  /* los que se pueden abrir en algun idioma (un libro del panel sin PDF convertido no sale ni en la estanteria) */
  assert.deepEqual(lista.map((l) => l.id), LIBROS.filter((l) => fichaLibro(l, 'es', { BOOKS, TIPOS, TERMS, GLOSS }, '/')).map((l) => l.id));
  for (const id of ['ahava', 'emet', 'agape', 'rhema']) assert.ok(lista.some((l) => l.id === id), id);
  for (const l of lista) {
    const og = l.og;
    assert.ok(og.title && og.description, l.id);
    assert.equal(og.url, `${SITIO}/${l.id}/`);
    assert.match(og.image, /^https:\/\/juanjolopezramirez\.com\/[a-z0-9/._-]+\.jpg(\?v=[a-z0-9]+)?$/, l.id);
    assert.ok(og.imageWidth >= 600 && og.imageHeight > 0, l.id);
    assert.ok(og.description.length <= 160, l.id);
    assert.ok(og.imageAlt.includes(og.title.split(' · ')[0]), l.id);
  }
  const ahava = lista.find((l) => l.id === 'ahava').og;
  assert.equal(ahava.image, `${SITIO}/books/ahava/es/01-900.jpg?v=${BOOKS.ahava.es.v}`);
  assert.equal(lista.find((l) => l.id === 'emet').og.image, `${SITIO}/${OG_RESPALDO.ruta}`);
});
ok('las imagenes de la vista previa existen en el disco, miden ≥ 600 px y pesan menos de 300 KB', () => {
  for (const l of enlacesDeLibros(SITIO, raiz)) {
    if (l.liviana) continue;   // se arma al compilar (otra prueba)
    const ruta = new URL(l.og.image).pathname.replace(/^\//, '');
    const archivo = path.join(raiz, 'public', ruta);
    assert.ok(fs.existsSync(archivo), ruta);
    assert.ok(fs.statSync(archivo).size < 300 * 1024, `${ruta}: ${fs.statSync(archivo).size}`);
  }
});
ok('si la portada pesa mas que OG_MAX_BYTES, se ofrece /<id>/portada.jpg (liviana, 700 px) y se marca para aligerar', () => {
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TEMP || process.env.TMP || '/tmp'), 'og-'));
  try {
    const carpeta = path.join(tmp, 'public', 'books', 'ahava', 'es');
    fs.mkdirSync(carpeta, { recursive: true });
    fs.writeFileSync(path.join(carpeta, '01-900.jpg'), Buffer.alloc(OG_MAX_BYTES + 1024, 7));
    const a = enlacesDeLibros(SITIO, tmp).find((l) => l.id === 'ahava');
    assert.equal(a.liviana, path.join(carpeta, '01-900.jpg'));
    assert.equal(a.og.image, `${SITIO}/ahava/portada.jpg?v=${BOOKS.ahava.es.v}`);
    assert.equal(a.og.imageWidth, ANCHO_LIVIANA);
    assert.ok(ANCHO_LIVIANA >= 600);
    /* si la portada no esta, se usa la foto de siempre y no se rompe nada */
    const sin = enlacesDeLibros(SITIO, path.join(tmp, 'vacio')).find((l) => l.id === 'ahava');
    assert.equal(sin.liviana, null);
    assert.equal(sin.og.image, `${SITIO}/${OG_RESPALDO.ruta}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

console.log('enlace corto: las paginas y el boton «Copiar enlace»');
ok('la pagina del libro: noindex, canonical a la larga, vista previa, enlace de respaldo y refresco solo sin JavaScript', () => {
  const p = leerFuente('src/pages/[book]/index.astro');
  assert.match(p, /<meta name="robots" content="noindex, follow"/);
  assert.match(p, /<link rel="canonical" href=\{larga\}/);
  assert.match(p, /<OpenGraph og=\{og\}/);
  assert.match(p, /<noscript><meta http-equiv="refresh"/);
  assert.match(p, /class="enlace__abrir" href=/);
  assert.match(p, /enlacesDeLibros\(/);
  assert.ok(!/<script[^>]*\bsrc=/.test(p), 'sin guiones de fuera: la politica de contenido solo pone huella a los de adentro');
});
ok('no esta en el mapa del sitio', () => {
  const s = leerFuente('src/pages/sitemap.xml.js');
  assert.ok(!/enlaces-libros|LIBROS|biblioteca/.test(s));
});
ok('Base.astro: la vista previa es opcional (`og`) y solo se emite si se pasa', () => {
  const b = leerFuente('src/layouts/Base.astro');
  assert.match(b, /og = null/);
  assert.match(b, /\{og && <OpenGraph og=\{og\} \/>\}/);
  assert.ok(!/og:title|og:image/.test(b), 'las etiquetas viven en OpenGraph.astro');
  const o = leerFuente('src/components/OpenGraph.astro');
  for (const k of ['og:title', 'og:description', 'og:image"', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:url', 'og:type', 'og:locale', 'twitter:card']) assert.ok(o.includes(k), k);
  assert.match(o, /summary_large_image/);
});
ok('«Copiar enlace»: el boton nace escondido, no sale en el libro privado y usa el dominio de `site`', () => {
  const p = leerFuente('src/components/Panels.astro');
  assert.match(p, /<button class="book-panel__enlace"[^>]*data-book-copiar[^>]*\shidden>/);
  const s = leerFuente('src/scripts/site.js');
  assert.match(s, /copiarBtn\.hidden = privado\.has\(id\) \|\| !LIBRO\.has\(id\)/);
  assert.match(s, /enlaceCorto\(import\.meta\.env\.SITE, id\)/);
  assert.ok(!/location\.origin/.test(s.slice(s.indexOf('copiarBtn'), s.indexOf('copiarBtn') + 4000)), 'copia el dominio del sitio, no el de donde se abrio');
});
ok('«Copiar enlace» y «Enlace copiado» estan en los cinco idiomas, sin repetirse', () => {
  for (const l of LANGS) {
    for (const k of ['book.copy', 'book.copied', 'book.copyFail', 'a11y.bookCopy', 'enlace.rotulo', 'enlace.abriendo', 'enlace.abrir']) assert.ok(typeof UI[l][k] === 'string' && UI[l][k].length > 2, `${l} ${k}`);
  }
  assert.equal(UI.es['book.copy'], 'Copiar enlace');
  assert.equal(UI.es['book.copied'], 'Enlace copiado');
  /* una clave de UI repetida dentro de un idioma la pisa en silencio */
  const fuente = leerFuente('src/i18n/ui.js');
  for (const k of ['book.copy', 'book.copied', 'book.copyFail', 'a11y.bookCopy', 'enlace.rotulo', 'enlace.abriendo', 'enlace.abrir']) assert.equal(fuente.split(`'${k}':`).length - 1, LANGS.length, k);
});

console.log('enlace corto: revision (titulos hostiles, portada pesada, guion de la pagina)');
const oka = async (nombre, fn) => { try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + ' | ' + String(e.message).split('\n')[0]); } };
ok('ogDeLibro: un titulo o glosa con saltos de linea, U+2028 o U+2029 sale en UNA linea en title, alt y descripcion', () => {
  const og = ogDeLibro({ id: 'x', titulo: 'Linea uno\nlinea dos\u2028tres\u2029cuatro\r\n  cinco', glosa: 'sub\ntitulo\u2028raro.', idioma: 'es', origen: SITIO, imagen: OG_RESPALDO });
  for (const campo of [og.title, og.imageAlt, og.description]) assert.ok(!/[\n\r\u2028\u2029]/.test(campo), JSON.stringify(campo));
  assert.equal(og.title, 'Linea uno linea dos tres cuatro cinco · sub titulo raro');
  assert.equal(og.imageAlt, 'Portada de «Linea uno linea dos tres cuatro cinco»');
  /* un titulo que es solo espacios y saltos cae al id */
  assert.equal(ogDeLibro({ id: 'x', titulo: ' \n\u2028\u2029 ', origen: SITIO, imagen: OG_RESPALDO }).title, 'x');
});
await oka('aligerar: una portada de ruido de mas de 250 KB baja a OG_MAX_BYTES (si `sharp` carga) y, si no carga, se sirve la original sin fallar', async () => {
  let sharp = null;
  try { sharp = (await import('sharp')).default; } catch (e) { /* sin sharp en este equipo */ }
  /* la rama SIN sharp, siempre */
  const aviso = []; const avisar = console.warn; console.warn = (m) => aviso.push(m);
  const orig = Buffer.alloc(OG_MAX_BYTES + 5000, 3);
  try {
    const r = await aligerar(orig, { cargarSharp: () => Promise.reject(new Error('no carga')) });
    assert.equal(r.aligerada, false);
    assert.equal(r.buffer, orig);
    assert.ok(aviso.length === 1 && /sharp/.test(aviso[0]), 'avisa en el registro');
  } finally { console.warn = avisar; }
  if (sharp) {
    const ruido = await sharp({ create: { width: 1800, height: 2400, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 70 } } }).jpeg({ quality: 95 }).toBuffer();
    assert.ok(ruido.length > OG_MAX_BYTES, `el ruido pesa ${ruido.length}`);
    const r = await aligerar(ruido);
    assert.equal(r.aligerada, true);
    assert.ok(r.buffer.length <= OG_MAX_BYTES, `pesa ${r.buffer.length}`);
    const m = await sharp(r.buffer).metadata();
    assert.ok(m.width >= 600 && m.format === 'jpeg', `${m.width} ${m.format}`);
  }
});
await oka('el guion en linea de dist/ahava/index.html (con un navigator simulado): es-CO → es, en → en, pt/fr/it (apagados) → es, zh → es', async () => {
  const html = path.join(raiz, 'dist', 'ahava', 'index.html');
  if (!fs.existsSync(html)) { console.log('      (sin dist/: se salta; corre despues de `astro build`)'); return; }
  const vm = await import('node:vm');
  const guion = [...fs.readFileSync(html, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('location.replace'));
  assert.ok(guion, 'hay un guion con la redireccion');
  const destino = (nav) => { let ir = null; vm.runInNewContext(guion, { navigator: nav, location: { replace: (u) => { ir = u; } } }); return ir; };
  assert.equal(destino({ languages: ['es-CO', 'es'], language: 'es-CO' }), '/es/recursos/#ahava');
  /* pt, fr e it estan apagados (src/i18n/activos.js, 2026-11-30): llevan al español, aunque despues venga el ingles */
  assert.equal(destino({ languages: ['pt-BR'], language: 'pt-BR' }), '/es/recursos/#ahava');
  assert.equal(destino({ languages: ['pt-BR', 'en'], language: 'pt-BR' }), '/es/recursos/#ahava');
  assert.equal(destino({ languages: ['zh'], language: 'zh' }), '/es/recursos/#ahava');
  assert.equal(destino({ languages: [], language: 'fr-FR' }), '/es/recursos/#ahava');
  assert.equal(destino({ languages: ['it'], language: 'it' }), '/es/recursos/#ahava');
  assert.equal(destino({ languages: ['zh-CN', 'en-GB'], language: 'zh-CN' }), '/en/resources/#ahava');
  assert.equal(destino({ languages: ['en-US', 'pt'], language: 'en-US' }), '/en/resources/#ahava');
});

console.log('E4a · las etiquetas en el buscador y el lomo con imagen en el estante');
const { indiceDeLibro } = await cargar('src/scripts/biblioteca.js');
ok('las etiquetas de un libro del panel entran en el buscador de Recursos (data-buscar)', () => {
  const l = delPanel({ etiquetas: ['Fe', 'Libertad interior'], titulo: { pt: 'Liberdade' } });
  const f = fichaLibro(l, 'pt', { ...datos, BOOKS: { ...BOOKS, ...hechos('liberdade', ['pt']) } }, '/');
  assert.deepEqual(f.etiquetas, ['Fe', 'Libertad interior']);
  const indice = indiceDeLibro(f, ['Teología']);
  assert.ok(coincide('libertad interior', indice));
  assert.ok(coincide('FE', indice), 'sin acentos ni mayusculas');
  assert.ok(coincide('liberdade teologia', indice), 'sigue buscando por titulo y tema');
  assert.ok(!coincide('musica', indice));
  /* un libro sin etiquetas, o del codigo, busca como siempre */
  const a = FICHA_ES(LIBROS.find((x) => x.id === 'ahava'));
  assert.equal(a.etiquetas, undefined, 'los libros del codigo no traen etiquetas');
  assert.equal(indiceDeLibro(a, [a.seccion]), indexar([a.titulo, a.glosa, a.guion, a.id, a.seccion]));
  for (const raro of [null, undefined, 5, 'x', {}]) assert.doesNotThrow(() => indiceDeLibro({ id: 'x', titulo: 'T', etiquetas: raro }, []));
});
ok('Biblioteca.astro arma data-buscar con indiceDeLibro, y el lomo se pinta cubriendo el hueco', () => {
  const astro = fs.readFileSync(path.join(raiz, 'src/components/Biblioteca.astro'), 'utf8');
  assert.match(astro, /indiceDeLibro\(/);
  assert.match(astro, /lomoDe\(f\.id, f\.idioma, f\.grosor, base/);
  assert.match(astro, /<img class="libro__foto" src=\{b\.lomo\}/);
  const css = fs.readFileSync(path.join(raiz, 'src/styles/biblioteca.css'), 'utf8');
  assert.match(css, /\.libro__foto \{[^}]*object-fit: cover/);
  assert.ok(!/\.libro__foto \{[^}]*object-fit: fill/.test(css), 'ya no se estira');
  /* los numeros de VistaLomo son los de la hoja de estilo */
  assert.match(css, /--w-fino: calc\(var\(--lomo-h\) \* \.2\)/);
  assert.match(css, /--w-medio: calc\(var\(--lomo-h\) \* \.245\)/);
  assert.match(css, /--w-grueso: calc\(var\(--lomo-h\) \* \.3\)/);
  assert.match(css, /--w-revista: calc\(var\(--lomo-h\) \* \.17\)/);
  assert.match(css, /data-tipo="blando"\] \.libro \{ height: calc\(var\(--lomo-h\) \* var\(--k, 1\) \* \.88\)/);
});
await oka('lomoTaller: da {src, ratio} sin recortar; rechaza lo que no es de pie, lo enorme y lo que no es un PNG de verdad; lomoDe ya no lo mira', async () => {
  const { lomoDe, lomoTaller } = await cargar('src/data/lomos.js');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lomos-e4a-'));
  const avisos = [];
  const aviso = console.warn; console.warn = (...a) => avisos.push(a.join(' '));
  try {
    const png = (w, h, { trozo = 'IHDR', largo = 13 } = {}) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(largo, 8); b.write(trozo, 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
    const poner = (nombre, w, h, o) => fs.writeFileSync(path.join(dir, nombre), png(w, h, o));
    const buscar = (id, g = 'medio', l = 'es') => lomoDe(id, l, g, '/', { dir });
    const taller = (id) => lomoTaller(id, '/', { dir });
    assert.equal(buscar('sinlomo'), null, 'sin archivo, el lomo se dibuja solo');
    assert.equal(taller('sinlomo'), null);
    /* el del Taller: 154 x 2400 es mucho mas fino que un lomo medio y vale; trae su proporcion para darle ancho */
    poner('jesus.taller.png', 154, 2400);
    const j = taller('jesus');
    assert.match(j.src, /^\/assets\/lomos\/jesus\.taller\.png\?v=[0-9a-f]{8}$/);
    assert.ok(Math.abs(j.ratio - 154 / 2400) < 1e-9, 'ratio = ancho / alto');
    assert.equal(lomoTaller('jesus', '/base/', { dir }).src.slice(0, 7), '/base/a', 'respeta la base');
    assert.equal(buscar('jesus'), null, 'lomoDe ya no mira el del Taller: cada uno por su camino');
    /* acostada, cuadrada o a medias de pie (mas del doble de ancho que de alto) no es un lomo */
    poner('plano.taller.png', 2400, 154); assert.equal(taller('plano'), null);
    poner('cuadro.taller.png', 800, 800); assert.equal(taller('cuadro'), null);
    poner('justo.taller.png', 500, 1000); assert.equal(taller('justo').ratio, 0.5, 'justo la mitad vale');
    /* tope de tamano (item 8): mas de 4000 de alto, o mas de 8 millones de pixeles */
    poner('alto.taller.png', 100, 4001); assert.equal(taller('alto'), null, 'mas de 4000 de alto');
    poner('limite.taller.png', 100, 4000); assert.ok(taller('limite'), '4000 de alto vale');
    poner('ancho.taller.png', 2100, 4000); assert.equal(taller('ancho'), null, 'mas de 8 millones de pixeles');
    /* el primer trozo tiene que ser IHDR y medir 13 */
    poner('chunk.taller.png', 154, 2400, { trozo: 'tEXt' }); assert.equal(taller('chunk'), null, 'primer trozo no es IHDR');
    poner('largo.taller.png', 154, 2400, { largo: 14 }); assert.equal(taller('largo'), null, 'IHDR de otro largo');
    fs.writeFileSync(path.join(dir, 'roto.taller.png'), Buffer.from('<html>no soy un png</html>'));
    assert.equal(taller('roto'), null);
    assert.ok(avisos.some((a) => /alto\.taller\.png/.test(a) && /grande/.test(a)), 'avisa por que no lo usa');
    /* uno de Developer-Mode con otra forma, como siempre, no se usa; con la buena, si */
    poner('mal.png', 154, 2400); assert.equal(buscar('mal'), null);
    poner('bien.png', 300, 1200); assert.match(buscar('bien'), /bien\.png/);
    /* un nombre raro no sale del directorio */
    for (const id of ['../x', 'a/b', 'A', '', 'x.y']) { assert.equal(buscar(id), null, id); assert.equal(taller(id), null, id); }
  } finally { console.warn = aviso; fs.rmSync(dir, { recursive: true, force: true }); }
});
ok('Biblioteca.astro: el lomo del Taller toma su ANCHO por proporcion y se ve entero (contain)', () => {
  const astro = fs.readFileSync(path.join(raiz, 'src/components/Biblioteca.astro'), 'utf8');
  assert.match(astro, /lomoTaller\(f\.id, base\)/);
  assert.match(astro, /Math\.min\(0\.3, Math\.max\(0\.1, taller\.ratio\)\)/, 'entre .10 y .30');
  assert.match(astro, /\(f\.blando \? 0\.88 : 1\)/, 'la revista, al 88 %');
  assert.match(astro, /style=\{b\.delTaller \? `--w:calc\(var\(--lomo-h\) \* \$\{b\.anchoTaller\}\)` : undefined\}/, 'el --w va en linea, en el li');
  assert.match(astro, /'libro__lomo--taller': b\.delTaller/);
  assert.match(astro, /--fondo:\$\{b\.color\.fondo\};--tinta:\$\{b\.color\.tinta\}/);
  const css = fs.readFileSync(path.join(raiz, 'src/styles/biblioteca.css'), 'utf8');
  assert.match(css, /\.libro__lomo--taller \.libro__foto \{ object-fit: contain; \}/);
  assert.match(css, /\.libro__lomo--taller \{[^}]*background-color: var\(--fondo/);
  /* la cuenta, a mano: 154 x 2400 -> .0642 -> sube a .10; revista -> .088; 300 x 1200 (no es de pie, doble) -> .25 */
  const R = (r, blando) => Math.round(Math.min(0.3, Math.max(0.1, r)) * (blando ? 0.88 : 1) * 10000) / 10000;
  assert.equal(R(154 / 2400, false), 0.1); assert.equal(R(154 / 2400, true), 0.088); assert.equal(R(0.5, false), 0.3);
});

console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
