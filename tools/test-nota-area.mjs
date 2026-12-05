/* PRUEBAS DE LA «NOTA» SOBRE UNA PAGINA DE PDF O DE DISEÑO (2026-12-04). Sin dependencias:

     node tools/test-nota-area.mjs

   Una nota en una pagina libre es un AREA invisible: en la mesa se ve (con su icono y su nombre), en el PDF no se ve nada,
   pero sale el mismo enlace /nota/#n=… que llevan las notas del texto. Asi el «Índice» del lector (Referencias bíblicas /
   Definiciones) y el toque que abre la nota funcionan sin tocar el lector.

   Prueban: el objeto (tipos/objetos.js → NotaArea.js), el tope de ¼ de pagina (con margen: 24 %), que nunca se sale de la hoja
   ni gira, su salida en el PDF (el mismo enlace que una nota del texto, y en su lugar en puntos de PDF), la cuenta de notas del
   libro (notasLibro.hrefsDeNotas, la que usa «Compartir» para avisar si el PDF que vuelve trae menos), y el indice del lector
   con notas del texto y de areas juntas, en el orden del libro. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);

const NA = await cargar('src/scripts/contenido/taller/NotaArea.js');
const { OBJETOS, limpiarObjetos, OBJETOS_MAX: OBJETOS_MAX_DE_OBJETOS } = await cargar('src/scripts/contenido/taller/tipos/objetos.js');
const NL = await cargar('src/scripts/contenido/taller/notasLibro.js');
const N = await cargar('src/scripts/lector/notaEnPdf.js');
const IL = await cargar('src/scripts/lector/indiceLector.js');
const PE = await cargar('src/scripts/contenido/taller/PaginasEdicion.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
const { valorSeguro, estiloSeguro } = await cargar('src/scripts/contenido/taller/armar.js');
const { ATRIBUTOS_HOJA, ESTILOS_HOJA, ETIQUETAS_HOJA } = await cargar('src/scripts/contenido/taller/hoja.js');
const { fueraDeMargen, datos: datosLibre } = await cargar('src/scripts/contenido/taller/tipos/paginaLibre.js');

let n = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};
const todos = (nodos, f) => {
  const salida = [], pila = [...nodos];
  while (pila.length) { const x = pila.shift(); if (!x || typeof x !== 'object') continue; if (f(x)) salida.push(x); pila.push(...(x.hijos || [])); }
  return salida;
};

const DEF = { type: 'definicion', attrs: { t: 'Ahavá', d: 'Amor que decide.', r: { a: 'Brown, F.', y: '1906', ti: 'A Hebrew and English lexicon', f: 'Clarendon Press' } } };
const CITA = { type: 'citaBiblica', attrs: { r: 'JHN.13.3', x: 'Juan 13:3', rv: 'NVI' } };
const area = (marca, caja = {}) => ({ id: 'o-0a0b0c0d', tipo: 'nota', x: 10, y: 20, w: 30, h: 10, rot: 0, marca, ...caja });
const areaDe = (o) => (o.w / 100) * (o.h / 100);

/* ---- El objeto ---- */
await ok('una nota es un objeto de pagina libre: guarda su caja y su nota limpia, nunca gira', () => {
  const [o] = limpiarObjetos([{ ...area(DEF), rot: 33, onclick: 'x', texto: '<script>' }]);
  assert.equal(o.tipo, 'nota');
  assert.equal(o.id, 'o-0a0b0c0d');
  assert.equal(o.rot, 0, 'un enlace del PDF es un rectangulo derecho: el area no gira');
  assert.deepEqual([o.x, o.y, o.w, o.h], [10, 20, 30, 10]);
  assert.deepEqual(o.marca, NL.marcaLimpia(DEF));
  assert.ok(!('onclick' in o) && !('texto' in o));
  const [c] = limpiarObjetos([area(CITA)]);
  assert.deepEqual(c.marca, { type: 'citaBiblica', attrs: { r: 'JHN.13.3', x: 'Juan 13:3', rv: 'NVI' } });
});

await ok('una nota mala no pasa: el area queda sin nota (y no sale en el PDF)', () => {
  for (const marca of [null, 'x', { type: 'link', attrs: { href: 'https://x.com' } }, { type: 'definicion', attrs: { t: '' } }, { type: 'citaBiblica', attrs: { r: 'NO.1' } }, { type: '__proto__', attrs: { t: 'x' } }]) {
    const [o] = limpiarObjetos([area(marca)]);
    assert.equal(o.tipo, 'nota');
    assert.equal(o.marca, null, JSON.stringify(marca).slice(0, 60));
    assert.equal(OBJETOS.nota.pdf(o, { idioma: 'es' }), null);
  }
  assert.equal(limpiarObjetos([{ ...area(DEF), id: '"><x' }])[0].id, '');
});

/* ---- El tope y la hoja ---- */
await ok('el tope: un area nunca pasa del 24 % de la pagina (los lectores tiran un enlace de mas de ¼)', () => {
  assert.equal(NA.AREA_NOTA_MAX, 0.24);
  assert.ok(NA.AREA_NOTA_MAX < PE.AREA_MAX, 'con margen bajo el ¼ de PaginasEdicion y books.py');
  for (const caja of [{ x: 0, y: 0, w: 100, h: 100 }, { x: 0, y: 0, w: 90, h: 40 }, { x: 5, y: 5, w: 60, h: 60 }, { x: 0, y: 0, w: 300, h: 300 }, { x: 0, y: 0, w: 49.99, h: 49.99 }]) {
    const [o] = limpiarObjetos([area(DEF, caja)]);
    assert.ok(areaDe(o) <= NA.AREA_NOTA_MAX + 1e-9, `${JSON.stringify(caja)} -> ${o.w} x ${o.h}`);
    assert.ok(o.w > 0 && o.h > 0);
  }
  /* la forma se conserva: se achica parejo */
  const [o] = limpiarObjetos([area(DEF, { x: 0, y: 0, w: 80, h: 40 })]);
  assert.ok(Math.abs(o.w / o.h - 2) < 0.02, `${o.w} / ${o.h}`);
  /* al redondear nunca se pasa (el teclado deja 90 x 26,666…) */
  for (const caja of [{ x: 0, y: 0, w: 90, h: 24 / .9 }, { x: 0, y: 0, w: 33.333, h: 72.0007 }]) {
    const [r] = limpiarObjetos([area(DEF, caja)]);
    assert.ok(areaDe(r) <= NA.AREA_NOTA_MAX + 1e-12, `${r.w} x ${r.h}`);
  }
  /* una que cabe no cambia */
  assert.deepEqual(NA.acotarArea({ x: 10, y: 10, w: 40, h: 50 }), { x: 10, y: 10, w: 40, h: 50 });
});

await ok('el area nunca se sale de la hoja (un enlace fuera de la pagina se recortaria)', () => {
  const casos = [[{ x: -20, y: -5, w: 30, h: 10 }, { x: 0, y: 0 }], [{ x: 95, y: 98, w: 30, h: 10 }, { x: 70, y: 90 }], [{ x: 'a', y: null, w: -5, h: Infinity }, null]];
  for (const [caja, esperado] of casos) {
    const [o] = limpiarObjetos([area(DEF, caja)]);
    assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= 100 + 1e-9 && o.y + o.h <= 100 + 1e-9, JSON.stringify(o));
    if (esperado) assert.deepEqual({ x: o.x, y: o.y }, esperado);
  }
});

await ok('agrandar con el raton: el lado que se arrastra para en el tope; la esquina achica los dos parejo', () => {
  const W = 600, H = 800, tope = NA.AREA_NOTA_MAX * W * H;
  const lado = NA.tamanoConTope(500, 600, W, H, 1, 0);
  assert.ok(lado.tope && lado.h === 600 && Math.abs(lado.w * lado.h - tope) < 1, JSON.stringify(lado));
  const arriba = NA.tamanoConTope(400, 700, W, H, 0, -1);
  assert.ok(arriba.tope && arriba.w === 400 && arriba.w * arriba.h <= tope + 1);
  const esquina = NA.tamanoConTope(600, 800, W, H, 1, 1);
  assert.ok(esquina.tope && Math.abs(esquina.w / esquina.h - 600 / 800) < 1e-6 && esquina.w * esquina.h <= tope + 1);
  assert.deepEqual(NA.tamanoConTope(100, 100, W, H, 1, 1), { w: 100, h: 100, tope: false });
});

await ok('una nota nueva nace en el centro de la hoja, con medida en mm que se ve bien (y bajo el tope)', () => {
  for (const [a, b] of [[148, 210], [578.6, 818.4], [90, 90]]) {
    const c = NA.cajaNuevaNota(a, b);
    assert.ok(Math.abs(c.x + c.w / 2 - 50) < .02 && Math.abs(c.y + c.h / 2 - 50) < .02, JSON.stringify(c));
    assert.ok(areaDe(c) <= NA.AREA_NOTA_MAX);
    assert.equal(c.rot, 0);
  }
});

await ok('la zona segura no avisa por una nota: es invisible, puede ir sobre el borde del arte', () => {
  const m = { sup: 10, inf: 10, izq: 10, der: 10 };
  const r = fueraDeMargen({ caja: null, objetos: [area(DEF, { x: 0, y: 0, w: 20, h: 5 })] }, m);
  assert.deepEqual(r.objetos, []);
  const libre = datosLibre(null, { fondo: 'taller/o/p/1.webp', objetos: [area(CITA)] });
  assert.equal(libre.objetos[0].tipo, 'nota');
});

/* ---- En el PDF ---- */
const ESTILO = { letraVersos: 'estonia', colores: { cita: { claro: ['#112233', '#445566'] } }, entrada: 'sube' };
await ok('en el PDF: un enlace /nota/ sin nada que se vea, en su lugar, el MISMO que llevaria la nota en el texto', () => {
  const [o] = limpiarObjetos([area(CITA)]);
  const a = OBJETOS.nota.pdf(o, { idioma: 'es', notas: ESTILO });
  assert.equal(a.tag, 'a');
  assert.deepEqual(a.hijos, [], 'nada que se vea: ni texto ni forma');
  assert.ok(a.clase.split(' ').includes('obj') && a.clase.split(' ').includes('obj--nota'));
  const esperado = NL.enlaceDeMarca(CITA, 'es', { fv: NL.letraDeVersos(ESTILO.letraVersos), estilo: NL.estiloDeNotas(ESTILO) });
  assert.equal(a.attrs.href, esperado);
  const nota = N.notaDeEnlace(a.attrs.href);
  assert.equal(nota.r, 'JHN.13.3');
  assert.equal(nota.fv, 'estonia');
  assert.equal(nota.l, 'es');
  assert.deepEqual(a.estilo, { left: '10%', top: '20%', width: '30%', height: '10%' });
  /* sin color ni fondo ni borde: lo que no se pinta no sale en el arte */
  for (const k of ['color', 'background-color', 'border-width', 'border-style', 'opacity']) assert.ok(!(k in a.estilo), k);
  /* y pasa la puerta de la hoja (armar.js) entero */
  assert.ok(ETIQUETAS_HOJA.has('a'));
  for (const [k, v] of Object.entries(a.attrs)) assert.ok(ATRIBUTOS_HOJA.has(k) && valorSeguro('a', k, v), k);
  for (const [k, v] of Object.entries(a.estilo)) assert.ok(ESTILOS_HOJA.has(k) && estiloSeguro(k, v), k);
  /* una definicion en ingles lleva su idioma */
  const d = OBJETOS.nota.pdf(limpiarObjetos([area(DEF)])[0], { idioma: 'en' });
  assert.equal(N.notaDeEnlace(d.attrs.href).l, 'en');
  assert.equal(N.notaDeEnlace(d.attrs.href).t, 'Ahavá');
});

/* Donde queda el enlace en la pagina del PDF, en puntos y con el origen abajo (como lo guarda el PDF), LEIDO de lo que de verdad
   sale en la hoja (el estilo del <a> que arma OBJETOS.nota.pdf): el navegador lo pone en ese lugar de la hoja */
const enPuntos = (a, mm = { anchoMm: 148, altoMm: 210 }) => {
  const W = (mm.anchoMm * 72) / 25.4, H = (mm.altoMm * 72) / 25.4, p = (k) => parseFloat(a.estilo[k]) / 100;
  return { W, H, rect: [p('left') * W, H - (p('top') + p('height')) * H, (p('left') + p('width')) * W, H - p('top') * H] };
};
await ok('el lugar del enlace en puntos de PDF (origen abajo), sacado del <a> que se exporta, y de vuelta en el lector', () => {
  const a = OBJETOS.nota.pdf(limpiarObjetos([area(CITA)])[0], { idioma: 'es' });
  const { W, H, rect: r } = enPuntos(a);
  const cerca = (x, y) => Math.abs(x - y) < 1e-6;
  assert.ok(cerca(r[0], W * .1) && cerca(r[2], W * .4), JSON.stringify(r));
  assert.ok(cerca(r[1], H * (1 - .3)) && cerca(r[3], H * (1 - .2)), JSON.stringify(r));
  /* como lo lee el lector del enlace privado (PaginasEdicion.enlaceDePagina, origen arriba) */
  const spot = PE.enlaceDePagina({ rect: [r[0], H - r[3], r[2], H - r[1]], href: a.attrs.href }, W, H, 10);
  assert.deepEqual({ x: spot.x, y: spot.y, w: spot.w, h: spot.h }, { x: .1, y: .2, w: .3, h: .1 });
  assert.equal(spot.href, a.attrs.href);
});

await ok('un area en el tope (24 %) la aceptan los lectores; mas de ¼ la tirarian', () => {
  const a = OBJETOS.nota.pdf(limpiarObjetos([area(CITA, { x: 0, y: 0, w: 100, h: 100 })])[0], { idioma: 'es' });
  const { W, H, rect: r } = enPuntos(a);
  /* Chrome redondea el rectangulo hacia afuera: un punto de mas en cada lado sigue bajo el ¼ */
  assert.ok(PE.enlaceDePagina({ rect: [r[0] - 1, H - r[3] - 1, r[2] + 1, H - r[1] + 1], href: a.attrs.href }, W, H, 10));
  assert.equal(PE.enlaceDePagina({ rect: [0, 0, W * .6, H * .6], href: a.attrs.href }, W, H, 10), null);
});

await ok('agrandar sobre una hoja que aun no mide nada (0 px) deja la medida como venia', () => {
  assert.deepEqual(NA.tamanoConTope(500, 600, 0, 800, 1, 1), { w: 500, h: 600, tope: false });
  assert.deepEqual(NA.tamanoConTope(500, 600, 600, NaN, 1, 1), { w: 500, h: 600, tope: false });
  /* con el teclado se mide en % de la hoja (100 x 100): el tope es el mismo 24 % */
  const t = NA.tamanoConTope(90, 40, 100, 100, 0, 1);
  assert.ok(t.tope && t.w === 90 && Math.abs(t.h - 24 / .9) < 1e-9);
});

/* ---- El libro entero ---- */
const parrafo = (...hijos) => ({ type: 'paragraph', attrs: { capital: false, alinear: '' }, content: hijos });
const texto = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const libre = (objetos) => ({ type: 'paginaLibre', attrs: { fondo: 'taller/o/pdf/p0001-aa.webp', pdf: 'taller/o/pdf/original-aa.pdf', pdfPagina: 1, objetos } });
const CITA2 = { type: 'citaBiblica', attrs: { r: 'GEN.1.1', x: 'Génesis 1:1' } };
const DEF2 = { type: 'definicion', attrs: { t: 'Emet', d: 'Verdad.' } };
const caps = () => [
  { doc: { type: 'doc', content: [parrafo(texto('Juan 13:3', [CITA]), texto(' y '), texto('Ahavá', [DEF]))] } },
  { doc: { type: 'doc', content: [libre([area(CITA2, { id: 'o-00000001' }), area(DEF2, { id: 'o-00000002', y: 60 }), area(null, { id: 'o-00000003', y: 80 })]), parrafo(texto('fin'))] } }
];

await ok('la cuenta de notas del libro suma las de las areas (el aviso de «Compartir» cuadra con el PDF)', () => {
  const hrefs = NL.hrefsDeNotas(caps(), 'es');
  assert.equal(hrefs.size, 4);
  const titulos = [...hrefs].map((h) => N.tituloDeNota(N.notaDeEnlace(h), 'es'));
  assert.deepEqual(titulos, ['Juan 13:3', 'Ahavá', 'Génesis 1:1', 'Emet'], 'en el orden del libro');
  /* la version recomendada que propone el editor tambien las mira */
  assert.equal(NL.versionDelLibro([{ doc: { type: 'doc', content: [libre([area({ type: 'citaBiblica', attrs: { r: 'GEN.1.1', rv: 'LBLA' } })])] } }]), 'LBLA');
});

await ok('aHoja: el PDF lleva los enlaces de las areas en su pagina, y son los mismos que cuenta el libro', () => {
  const h = aHoja({ titulo: 'L', idioma: 'es', pagina: { notas: ESTILO }, fuentes: [] }, [{ contenido: caps()[0] }, { contenido: caps()[1] }]);
  const enlaces = todos(h.nodos, (x) => x.tag === 'a' && N.esEnlaceNota(x.attrs && x.attrs.href));
  const areas = enlaces.filter((a) => /obj--nota/.test(a.clase));
  assert.equal(areas.length, 2, 'el area sin nota no sale');
  const hoja = todos(h.nodos, (x) => /pag-libre\b/.test(x.clase || ''))[0];
  assert.ok(hoja && areas.every((a) => todos([hoja], (x) => x === a).length === 1), 'van dentro de la hoja del PDF');
  const libro = NL.hrefsDeNotas(caps(), 'es', { fv: NL.letraDeVersos(ESTILO.letraVersos), estilo: NL.estiloDeNotas(ESTILO) });
  assert.deepEqual(new Set(enlaces.map((a) => a.attrs.href)), libro);
});

await ok('el «Índice» del lector: notas del texto y de areas juntas, con sus paginas, sin cambiar el lector', () => {
  /* Las hojas como las da el enlace privado o pages.json: la 0 con el texto, la 1 con la pagina de PDF */
  const hjs = [
    { text: 'Juan 13:3 y Ahavá', links: [{ x: .1, y: .1, w: .2, h: .02, href: NL.enlaceDeMarca(CITA, 'es') }, { x: .4, y: .1, w: .1, h: .02, href: NL.enlaceDeMarca(DEF, 'es') }] },
    { text: '', links: [
      { x: .1, y: .2, w: .3, h: .1, href: OBJETOS.nota.pdf(limpiarObjetos([area(CITA2)])[0], { idioma: 'es' }).attrs.href },
      { x: .1, y: .6, w: .3, h: .1, href: OBJETOS.nota.pdf(limpiarObjetos([area(DEF2)])[0], { idioma: 'es' }).attrs.href },
      { x: .5, y: .6, w: .3, h: .1, href: OBJETOS.nota.pdf(limpiarObjetos([area(CITA)])[0], { idioma: 'es' }).attrs.href }
    ] }
  ];
  const citas = IL.citasDe(hjs);
  assert.deepEqual(citas.map((c) => [c.nota.r, c.paginas]), [['GEN.1.1', [1]], ['JHN.13.3', [0, 1]]], 'orden de la Biblia, la misma cita en las dos paginas');
  const palabras = IL.palabrasDe(hjs);
  assert.deepEqual(palabras.map((p) => [p.nota.t, p.paginas]), [['Ahavá', [0]], ['Emet', [1]]]);
});

/* ---- El bloque «Pasaje bíblico» (texto + referencia en un cuadro): su referencia tambien es una cita del libro ---- */
const PJ = await cargar('src/scripts/contenido/taller/tipos/pasaje.js');
const { aNodos } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const pasaje = (referencia, textoP = 'Porque de tal manera amó Dios al mundo') => ({ type: 'pasaje', attrs: { texto: textoP, referencia } });

await ok('pasaje: su referencia se lee como una cita (es y en); una que no se entiende o trae dos, no', () => {
  assert.deepEqual(NL.marcaDePasaje({ referencia: 'Juan 3:16' }, 'es'), { type: 'citaBiblica', attrs: { r: 'JHN.3.16', x: 'Juan 3:16' } });
  assert.equal(NL.marcaDePasaje({ referencia: 'John 3:16' }, 'en').attrs.r, 'JHN.3.16');
  assert.equal(NL.marcaDePasaje({ referencia: '  Salmo   139 ' }, 'es').attrs.x, 'Salmo 139');
  for (const r of ['', 'Hola mundo', 'Juan 3:16 y Mateo 4:3', null, { x: 1 }]) assert.equal(NL.marcaDePasaje({ referencia: r }, 'es'), null, String(r));
});

await ok('pasaje en el PDF: la referencia es el enlace /nota/ (solo ese renglon), el mismo que cuenta el libro', () => {
  const doc = { doc: { type: 'doc', content: [pasaje('Juan 3:16'), parrafo(texto('x'))] } };
  const nodos = aNodos(doc, 'pdf', { idioma: 'es', notas: ESTILO });
  const fig = todos(nodos, (x) => /^pasaje\b/.test(x.clase || ''))[0];
  const a = todos([fig], (x) => x.tag === 'a')[0];
  assert.ok(a, 'hay enlace');
  assert.equal(a.clase, 'pasaje__nota');
  assert.deepEqual(a.hijos, [{ texto: 'Juan 3:16' }], 'el texto de la referencia no cambia');
  assert.ok(todos([fig], (x) => x.tag === 'figcaption')[0].hijos[0] === a, 'el enlace va dentro de la referencia, no sobre el pasaje');
  const nota = N.notaDeEnlace(a.attrs.href);
  assert.equal(nota.r, 'JHN.3.16');
  assert.equal(nota.fv, 'estonia', 'con la letra de versiculos del libro');
  assert.equal(nota.l, 'es');
  assert.ok(valorSeguro('a', 'href', a.attrs.href));
  assert.deepEqual([...NL.hrefsDeNotas([doc], 'es', { fv: 'estonia', estilo: NL.estiloDeNotas(ESTILO) })], [a.attrs.href]);
});

await ok('pasaje: sin referencia entendible queda como antes; la mesa (sin opciones) nunca lleva enlace', () => {
  const sin = aNodos({ doc: { type: 'doc', content: [pasaje('Mi abuela')] } }, 'pdf', { idioma: 'es' });
  assert.equal(todos(sin, (x) => x.tag === 'a').length, 0);
  assert.deepEqual(todos(sin, (x) => x.tag === 'figcaption')[0].hijos, [{ texto: 'Mi abuela' }]);
  const mesa = PJ.piezaDePasaje({ texto: 't', referencia: 'Juan 3:16' });
  assert.equal(todos([mesa], (x) => x.tag === 'a').length, 0);
});

await ok('aHoja: el pasaje sale en el orden del libro junto a las notas del texto y de las areas', () => {
  const c = caps();
  c[0].doc.content.push(pasaje('Romanos 8:28'));
  const hrefs = NL.hrefsDeNotas(c, 'es');
  assert.deepEqual([...hrefs].map((h) => N.tituloDeNota(N.notaDeEnlace(h), 'es')), ['Juan 13:3', 'Ahavá', 'Romanos 8:28', 'Génesis 1:1', 'Emet']);
  const h = aHoja({ titulo: 'L', idioma: 'es', pagina: {}, fuentes: [] }, c.map((contenido) => ({ contenido })));
  const delPdf = new Set(todos(h.nodos, (x) => x.tag === 'a' && N.esEnlaceNota(x.attrs && x.attrs.href)).map((a) => a.attrs.href));
  assert.deepEqual(delPdf, NL.hrefsDeNotas(c, 'es', { fv: NL.letraDeVersos(''), estilo: NL.estiloDeNotas({}) }));
  /* el estilo del libro deja la referencia como se veia: sin color de enlace ni subrayado */
  assert.match(h.css, /\.pasaje figcaption a\s*\{[^}]*color:\s*inherit[^}]*text-decoration:\s*none/);
});

/* ---- La cuenta del libro usa lo mismo que el PDF (asi el aviso «el PDF trae menos notas» se quita sacando el PDF otra vez) ---- */
await ok('cuenta = PDF: solo los primeros 200 objetos de una hoja, y la nota limpia del area', () => {
  const OB = OBJETOS_MAX_DE_OBJETOS;
  assert.equal(NL.OBJETOS_HOJA, OB, 'el mismo tope que tipos/objetos.js');
  const relleno = Array.from({ length: OB }, (_, i) => ({ id: '', tipo: 'texto', texto: String(i), x: 1, y: 1, w: 5, h: 5 }));
  const doc = { doc: { type: 'doc', content: [libre([...relleno, area(CITA2)]), libre([area({ type: 'citaBiblica', attrs: { r: 'JHN.3.16', x: 'x'.repeat(999), onclick: 'y' } })])] } };
  const libro = NL.hrefsDeNotas([doc], 'es');
  const h = aHoja({ titulo: 'L', idioma: 'es', pagina: {}, fuentes: [] }, [{ contenido: doc }]);
  const delPdf = new Set(todos(h.nodos, (x) => x.tag === 'a' && N.esEnlaceNota(x.attrs && x.attrs.href)).map((a) => a.attrs.href));
  assert.equal(libro.size, 1, 'la nota 201 de una hoja no sale en el PDF, asi que no se cuenta');
  assert.deepEqual(delPdf, NL.hrefsDeNotas([doc], 'es', { fv: NL.letraDeVersos(''), estilo: NL.estiloDeNotas({}) }));
});

await ok('cuenta = PDF en un pasaje: la misma limpieza de la referencia que al guardar el bloque (controles, 120 letras, espacios)', () => {
  const raras = ['  Juan'+String.fromCharCode(9)+' 3:16  ', 'Juan 3:16' + String.fromCharCode(0x202e), String.fromCharCode(0xfeff) + 'Juan 3:16', 'Juan 3:16 ' + 'y '.repeat(80), 'Juan' + String.fromCharCode(13, 10) + '3:16', 'Mi abuela'];
  for (const r of raras) assert.equal(NL.referenciaDePasaje(r), PJ.datos(null, { referencia: r }).referencia, JSON.stringify(r));
  for (const r of raras) {
    const doc = { doc: { type: 'doc', content: [pasaje(r)] } };
    const delPdf = todos(aNodos(doc, 'pdf', { idioma: 'es' }), (x) => x.tag === 'a').map((a) => a.attrs.href);
    assert.deepEqual([...NL.hrefsDeNotas([doc], 'es')], delPdf, JSON.stringify(r));
  }
});

await ok('pasaje: el nombre de la cita va sin el adorno de alrededor; el panel dice lo mismo que el indice', () => {
  for (const r of ['— Juan 3:16', '(Juan 3:16)', 'Juan 3:16.', '«Juan 3:16»', '- Juan 3:16;']) {
    const m = NL.marcaDePasaje({ referencia: r }, 'es');
    assert.ok(m, r);
    assert.equal(m.attrs.r, 'JHN.3.16', r);
    assert.equal(m.attrs.x, 'Juan 3:16', r);
  }
  assert.equal(NL.marcaDePasaje({ referencia: 'Salmo 139' }, 'es').attrs.x, 'Salmo 139');
});

await ok('pasajes: cada referencia se lee una vez y nunca mas de PASAJES_MAX distintas', () => {
  assert.equal(NL.PASAJES_MAX, 2000);
  const muchos = [];
  for (let c = 1; c <= 150 && muchos.length < NL.PASAJES_MAX + 50; c++) for (let v = 1; v <= 20 && muchos.length < NL.PASAJES_MAX + 50; v++) muchos.push(pasaje(`Salmo ${c}:${v}`));
  const iguales = Array.from({ length: 5000 }, () => pasaje('Juan 3:16'));
  const t0 = Date.now();
  assert.equal(NL.hrefsDeNotas([{ doc: { type: 'doc', content: iguales } }], 'es').size, 1);
  assert.ok(NL.hrefsDeNotas([{ doc: { type: 'doc', content: muchos } }], 'es').size <= NL.PASAJES_MAX);
  assert.ok(Date.now() - t0 < 20000);
});

console.log(`\n${n} bien, ${mal} mal`);
if (mal) process.exit(1);
