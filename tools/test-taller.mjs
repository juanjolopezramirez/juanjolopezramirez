/* LAS PRUEBAS DEL TALLER (Developer-Mode → Taller): lo que no necesita navegador.
     node tools/test-taller.mjs
   Las pruebas de `pruebas-taller.mjs` y la puerta de los cinco requisitos corren aqui tambien. */
import assert from 'node:assert/strict';
import { ConfigPagina, mmAPx, pxAMm, TAMANOS } from '../src/scripts/contenido/taller/ConfigPagina.js';
import { contraste, textosPocoVisibles, tintaPara } from '../src/scripts/contenido/taller/colores.js';
import { Imagenes } from '../src/scripts/portal/panel/dev/taller/Imagenes.js';
import { POR_NODO } from '../src/scripts/contenido/taller/tipos/indice.js';
import { Zona } from '../src/scripts/contenido/taller/Zona.js';
import { Pieza } from '../src/scripts/contenido/taller/Pieza.js';
import { Obra } from '../src/scripts/contenido/taller/Obra.js';
import { nombreDeFuente, urlGoogle, listaDeFuentes, FUENTES_MARCA } from '../src/scripts/contenido/taller/fuentes.js';
import { colorValido, tamanoValido, limpiarMarcas } from '../src/scripts/contenido/taller/marcas.js';
import { limpiarContenido, cabeEnElCapitulo, llavesDe, aNodos, textoLibro, TOPE_NODOS } from '../src/scripts/contenido/taller/TextoLibro.js';
import { limpiarObjetos } from '../src/scripts/contenido/taller/tipos/objetos.js';
import { aHoja, cssLibro, ETIQUETAS_HOJA, ATRIBUTOS_HOJA, ESTILOS_HOJA } from '../src/scripts/contenido/taller/hoja.js';
import { aVersion2, necesitaMigrar, tituloDe } from '../src/scripts/contenido/taller/Migrar.js';
import { fueraDeMargen } from '../src/scripts/contenido/taller/tipos/paginaLibre.js';
import { OPCIONES_KATEX } from '../src/scripts/contenido/taller/tipos/formula.js';
import { RepositorioTallerMemoria, RepositorioTallerSupabase, decidir } from '../src/scripts/contenido/taller/Repositorio.js';
import { Autoguardado } from '../src/scripts/portal/panel/dev/taller/Autoguardado.js';
import { CASOS } from './pruebas-taller.mjs';
import { estiloSeguro, ponerEstilo, valorSeguro } from '../src/scripts/contenido/taller/armar.js';
import { arbolFigura, limpiarFigura, opacidadCss, FORMAS as FORMAS_FIGURA, VARIANTES as VARIANTES_FIGURA, FIGURA_NUEVA } from '../src/scripts/contenido/taller/Figuras.js';
import * as A from '../src/scripts/contenido/taller/aspectoBoton.js';
import * as I from '../src/scripts/contenido/taller/IndiceLibro.js';
import { revisarTiposTaller } from './revisar-tipos-taller.mjs';
import { grupoDe, gruposDe, paginaDe, planCambio, totalDe } from '../src/scripts/contenido/taller/OrigenPdf.js';
import { partirEnTres, planRango } from '../src/scripts/portal/panel/dev/taller/Partir.js';

let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const parrafo = (t, marks) => ({ type: 'paragraph', content: [{ type: 'text', text: t, ...(marks ? { marks } : {}) }] });
const doc = (...c) => ({ doc: { type: 'doc', content: c } });

console.log('el texto del libro');
await ok('un parrafo de 5000 letras no se corta', () => {
  const t = 'a'.repeat(5000);
  assert.equal(limpiarContenido(doc(parrafo(t))).contenido.doc.content[0].content[0].text, t);
});
await ok('el hebreo conserva RLM y ZWJ; se va lo que da la vuelta al texto', () => {
  assert.equal(textoLibro('אהבה‏ a‍b'), 'אהבה‏ a‍b');
  assert.equal(textoLibro('a‮b\u0007'), 'ab');
});
await ok('lo desconocido pierde su forma pero no sus palabras, y se cuenta', () => {
  const r = limpiarContenido(doc({ type: 'iframe', content: [{ type: 'text', text: 'palabra' }] }));
  assert.equal(r.descartados, 1);
  assert.equal(r.contenido.doc.content[0].content[0].text, 'palabra');
});
await ok('__proto__, enlaces javascript y estilos colados no pasan', () => {
  const r = limpiarContenido(JSON.parse('{"doc":{"type":"doc","content":[{"type":"paragraph","__proto__":{"x":1},"content":[{"type":"text","text":"a","marks":[{"type":"link","attrs":{"href":"javascript:x"}},{"type":"textStyle","attrs":{"color":"red;background:url(x)","fontFamily":"x\\");}"}}]}]}]}}'));
  assert.equal(r.contenido.doc.content[0].content[0].marks, undefined);
});
await ok('columnas dentro de columnas se aplanan sin perder texto', () => {
  const col = (c) => ({ type: 'columna', content: c });
  const r = limpiarContenido(doc({ type: 'columnas', attrs: { anchos: [1, 1] }, content: [col([{ type: 'columnas', attrs: { anchos: [1, 1] }, content: [col([parrafo('dentro')]), col([])] }]), col([])] }));
  assert.ok(JSON.stringify(r.contenido).includes('dentro'));
  assert.equal(JSON.stringify(r.contenido).match(/"columnas"/g).length, 1);
});
await ok('limpiar dos veces da lo mismo, con un libro de 218 mil letras', () => {
  const c = Array.from({ length: 1400 }, (_, i) => parrafo(`Parrafo ${i} `.repeat(13)));
  const uno = limpiarContenido(doc(...c)), dos = limpiarContenido(uno.contenido);
  assert.deepEqual(uno.contenido, dos.contenido);
  assert.ok(uno.letras > 200000);
  assert.ok(cabeEnElCapitulo(uno));
});
await ok('lo que pasa de los topes no cabe: nunca se corta', () => {
  assert.equal(cabeEnElCapitulo({ nodos: TOPE_NODOS + 1, contenido: {} }), false);
  assert.equal(cabeEnElCapitulo({ nodos: 1, contenido: { t: 'a'.repeat(3100000) } }), false);
});
await ok('las llaves se leen del texto, sin repetir', () => {
  assert.deepEqual(llavesDe(limpiarContenido(doc(parrafo('Hola {nombre}, {nombre} y {mascota}. {sin cerrar'))).contenido), ['nombre', 'mascota']);
});

console.log('marcas y fuentes');
await ok('color y tamaño', () => {
  assert.equal(colorValido('rgb(255, 0, 16)'), '#ff0010');
  assert.equal(colorValido('red'), '');
  assert.equal(tamanoValido('13.5pt'), '13.5pt');
  assert.equal(tamanoValido('1000pt'), '');
  assert.equal(tamanoValido('12px;x'), '');
  assert.equal(limpiarMarcas([{ type: 'bold' }, { type: 'mala' }]).length, 1);
});
await ok('el nombre de una fuente no puede colar nada', () => {
  for (const n of ['Inter&family=x', 'x");}', '../a', '', 'a'.repeat(61)]) assert.equal(nombreDeFuente(n), false, n);
  assert.equal(urlGoogle('Noto Serif Hebrew'), 'https://fonts.googleapis.com/css2?family=Noto+Serif+Hebrew&display=swap');
  assert.equal(urlGoogle('x&y'), '');
});
await ok('las de la marca estan siempre y Estonia entre ellas', () => {
  assert.ok(FUENTES_MARCA.includes('Estonia'));
  assert.deepEqual(listaDeFuentes(['Lora', 'x&y', 'Lora']).slice(-1), ['Lora']);
});
await ok('Montserrat viene puesta, con su negrita y su cursiva de verdad, y no le quita el lugar a ninguna', () => {
  assert.ok(listaDeFuentes([]).includes('Montserrat') && listaDeFuentes(null).includes('Montserrat'));
  assert.equal(listaDeFuentes(['Lora', 'Montserrat']).filter((f) => f === 'Montserrat').length, 1);
  assert.equal(urlGoogle('Montserrat'), 'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,700;1,400;1,700&display=swap');
  assert.equal(urlGoogle('constructor'), 'https://fonts.googleapis.com/css2?family=constructor&display=swap');
  /* Una lista llena de antes (las 4 de la casa y 36 suyas): no pierde ninguna, y sigue en 40, que es lo que acepta la base */
  const llena = ['Young Serif', 'Bricolage Grotesque', 'Petemoss', 'Estonia', ...Array.from({ length: 36 }, (_, i) => `Letra ${i}`)];
  assert.deepEqual(listaDeFuentes(llena), llena);
  assert.equal(listaDeFuentes(llena.slice(0, 39)).length, 40);
  assert.deepEqual(listaDeFuentes(listaDeFuentes(['Lora'])), listaDeFuentes(['Lora']));
});

console.log('la pagina');
await ok('148 mm a 300 ppp son 1748 px; los margenes dan porcentajes', () => {
  const c = new ConfigPagina({});
  assert.deepEqual(c.pxPara(), { ancho: 1748, alto: 2480 });
  assert.equal(c.aPorcentajes().izq, 12.16);
});
await ok('los valores raros caen a los de siempre, y sin caja de texto hay error', () => {
  assert.equal(new ConfigPagina({ anchoMm: 1, altoMm: 'x' }).anchoMm, 148);
  assert.deepEqual(new ConfigPagina({ margenes: { izq: 70, der: 70 } }).errores(), ['margenes']);
});

console.log('los diseños de Figma');
const ahava = new Pieza({ anchoMm: 578.6, altoMm: 818.4, paginas: [
  { n: 1, caja: { x: 0, y: 0, w: 100, h: 100 }, sangre: true, texto: 'corto' },
  { n: 2, caja: { x: 20, y: 20, w: 60, h: 60 }, texto: 'a'.repeat(30) }
] });
await ok('Ahava: la proporcion encaja en A5 aunque el tamaño no', () => {
  const r = ahava.revisarContraLibro(new ConfigPagina({}));
  assert.equal(r.proporcion, true);
  assert.equal(r.tamano, false);
});
await ok('avisa lo que se sale y lo que no tiene texto; al cambiar margenes, cambia sin leer pixeles', () => {
  const r = ahava.revisarContraLibro(new ConfigPagina({}));
  assert.deepEqual(r.fuera.map((f) => f.n), [1]);
  assert.equal(r.fuera[0].sangre, true);
  assert.deepEqual(r.sinTexto, [1]);
  assert.deepEqual(ahava.revisarContraLibro(new ConfigPagina({ margenes: { izq: 50, der: 18, sup: 20, inf: 22 } })).fuera.map((f) => f.n), [1, 2]);
});
await ok('una ruta ajena en una pagina no entra', () => {
  assert.equal(new Pieza({ paginas: [{ ruta: 'https://x.com/a.webp' }] }).paginas[0].ruta, '');
});
await ok('una zona no sale de la pagina, y conserva sus bloques', () => {
  const z = new Zona({ id: 'z-abcd1234', x: 90, y: 90, w: 50, h: 1, bloques: [{ tipo: 'quiz', id: 'q', datos: { a: 1 } }, { tipo: '<x>' }] });
  assert.equal(z.x + z.w, 100);
  assert.equal(z.h, 5);
  assert.equal(z.bloques.length, 1);
  assert.equal(new Zona({ x: 0, y: 0, w: 10, h: 10 }).seCruzaCon(new Zona({ x: 50, y: 50, w: 10, h: 10 })), false);
});

console.log('la hoja');
const permitido = (n) => {
  if ('texto' in n) return;
  assert.ok(ETIQUETAS_HOJA.has(n.tag), n.tag);
  Object.keys(n.attrs || {}).forEach((k) => assert.ok(ATRIBUTOS_HOJA.has(k), k));
  Object.keys(n.estilo || {}).forEach((k) => assert.ok(ESTILOS_HOJA.has(k), k));
  /* Lo que fabrican los tipos pasa la puerta tal cual: ni un valor se pierde ni hace falta limpiar de nuevo */
  Object.entries(n.estilo || {}).forEach(([k, v]) => assert.ok(estiloSeguro(k, v), `${k}: ${v}`));
  (n.hijos || []).forEach(permitido);
};
await ok('todos los casos salen solo con etiquetas, atributos y estilos permitidos', () => {
  for (const c of Object.values(CASOS).flatMap((x) => [...x.bueno, ...x.hostil])) aNodos(doc(c), 'pdf').forEach(permitido);
});
await ok('contraportada: es un papel, no sale en el contenido, no lleva numero ni encabezado y su hoja no cuenta en el PDF', () => {
  assert.ok(I.ROLES.includes('contraportada'));
  assert.equal(I.nombreDeRol('contraportada', '', 'es'), 'Contraportada');
  assert.equal(I.nombreDeRol('contraportada', '', 'en'), 'Back cover');
  assert.equal(I.esContraportada({ rol: 'contraportada' }), true);
  assert.equal(I.esContraportada({ rol: 'prefacio' }), false);
  const caps = [{ titulo: 'Uno', ancla: 't-00000001' }, { titulo: 'Atras', ancla: 't-00000002', rol: 'contraportada' }];
  const ent = I.entradasDe(caps, { verRol: true });
  assert.deepEqual(ent.filter((e) => e.nivel === 1).map((e) => e.titulo), ['Uno'], 'la contraportada no sale en el contenido');
  const rs = I.rotulosDe(caps, { rotulo: { ver: true }, verRol: true });
  assert.deepEqual([rs[1].numero, rs[1].rotulo, rs[1].rol], [0, '', ''], 'ni numero ni rotulo ni papel visible');
  assert.equal(rs[0].numero, 1, 'el capitulo 1 sigue siendo el primero');
  const obra = new Obra({ titulo: 'T', pagina: { cabeza: { ver: true } } }).aDatos();
  const h = aHoja(obra, [{ titulo: 'Uno', contenido: doc(parrafo('a')) }, { titulo: 'Atras', contenido: { ...doc(parrafo('fin')), rol: 'contraportada' } }], { indice: { numeros: {}, reparto: [] } });
  assert.match(h.css, /@page contraportada \{[^}]*@bottom-center \{ content: none; \}/, 'su pagina con nombre no lleva numero');
  assert.match(h.css, /\.capitulo\.capitulo--contraportada \{ page: contraportada; \}/);
});
await ok('el indice sale con sus numeros, cada capitulo con su ancla, y la caja del texto en pixeles enteros', () => {
  const obra = new Obra({ titulo: 'T', pagina: { indice: true } }).aDatos();
  const h = aHoja(obra, [{ titulo: 'Uno', contenido: doc(parrafo('a')) }], { indice: { numeros: { 'cap-1': 2 }, reparto: [1] } });
  assert.match(h.css, /size: 420pt 595pt/);
  assert.ok(!/target-counter/.test(h.css));
  h.nodos.forEach(permitido);
  assert.ok(JSON.stringify(h.nodos).includes('#cap-1'));
  assert.ok(JSON.stringify(h.nodos).includes('"texto":"2"'));
  assert.equal(h.titulo, 'T');
  const p = new ConfigPagina({}).enPixeles();
  assert.deepEqual([p.W, p.H, p.ancho, p.alto], [559, 794, 423, 635]);
  assert.ok(Math.abs(p.mrImpresion - 69) < .02 && Math.abs(p.mbImpresion - 82.33) < .02, `${p.mrImpresion} ${p.mbImpresion}`);
});
console.log('el contenido del libro');
{
  const h = (texto, level, id) => ({ type: 'heading', attrs: { level, ...(id ? { id } : {}) }, content: [{ type: 'text', text: texto }] });
  const libre = (titulo, ancla) => ({ type: 'paginaLibre', attrs: { titulo, ancla, objetos: [] } });
  const caps = () => [
    { id: 'c1', titulo: 'Portada', contenido: { titulo: 'Portada', enIndice: false, doc: { type: 'doc', content: [libre('', '')] } } },
    { id: 'c2', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [h('Uno', 1, 't-00000001'), parrafo('a'), h('Sub A', 2, 't-00000002'), h('Menor', 3, 't-00000003'), libre('Mapa', 'p-00000004'),
      { type: 'columnas', attrs: { anchos: [1, 1] }, content: [{ type: 'columna', content: [h('En columna', 2, 't-00000005')] }, { type: 'columna', content: [parrafo('b')] }] }] } } },
    { id: 'c3', titulo: 'Dos a mano', contenido: { titulo: 'Dos a mano', doc: { type: 'doc', content: [h('Primero', 1, 't-00000006'), h('Repetido', 2, 't-00000002')] } } }
  ];
  await ok('entradas: capitulos visibles, Título 1 y 2 y paginas con nombre; nunca Título 3 ni el titulo que nombra al capitulo', async () => {
    const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
    const e = I.entradasDe(capitulosParaIndice(caps()));
    assert.deepEqual(e.map((f) => `${f.nivel}:${f.titulo}:${f.ancla}`), [
      '1:Uno:cap-2', '2:Sub A:t-00000002', '2:Mapa:p-00000004', '2:En columna:t-00000005',
      '1:Dos a mano:cap-3', '2:Primero:t-00000006'
    ]);
    assert.deepEqual(I.entradasDe(capitulosParaIndice(caps()), { subtemas: false }).map((f) => f.titulo), ['Uno', 'Dos a mano']);
  });
  await ok('anclas: un libro viejo recibe siempre las mismas, y las repetidas cambian', () => {
    const viejo = { type: 'doc', content: [h('A', 1), h('B', 2), h('C', 2, 't-0000000a'), h('D', 2, 't-0000000a'), libre('X', ''), libre('', '')] };
    const a = I.conAnclas(viejo, 'cap-uuid'), b = I.conAnclas(viejo, 'cap-uuid');
    assert.deepEqual(a, b);
    const ids = a.content.filter((n) => n.type === 'heading').map((n) => n.attrs.id);
    ids.forEach((x) => assert.match(x, I.RE_ANCLA_TITULO));
    assert.equal(new Set(ids).size, 4);
    assert.equal(ids[2], 't-0000000a');
    assert.match(a.content[4].attrs.ancla, I.RE_ANCLA_PAGINA);
    assert.equal(a.content[5].attrs.ancla, '');
    assert.notDeepEqual(I.conAnclas(viejo, 'otro').content[0].attrs.id, ids[0]);
    assert.equal(viejo.content[0].attrs.id, undefined, 'no toca el original');
  });
  await ok('hojas: el reparto de la mesa manda, el nombre solo en la primera, y ninguna fila se pierde', () => {
    const e = [{ nivel: 1, titulo: 'A', ancla: 'cap-1' }, { nivel: 2, titulo: 'a', ancla: 't-00000001' }, { nivel: 1, titulo: 'B', ancla: 'cap-2' }];
    const hs = I.hojasDeIndice(e, { 'cap-1': 3, 't-00000001': 4, 'cap-2': 9 }, [2], { titulo: 'Índice', puntos: false });
    assert.equal(hs.length, 1);
    assert.equal(hs[0].hijos.length, 4, 'la que no cupo va en la ultima');
    assert.equal(hs[0].hijos[0].hijos[0].texto, 'Índice');
    assert.ok(!JSON.stringify(hs).includes('indice__puntos'));
    const dos = I.hojasDeIndice(e, {}, [2, 1], {});
    assert.equal(dos.length, 2);
    assert.equal(dos[1].hijos[0].clase, 'indice__fila indice__fila--1');
    assert.equal(dos[0].hijos[0].hijos[0].texto, 'Contenido');
    dos.forEach(permitido);
  });
  await ok('la hoja: el contenido va antes del capitulo elegido, y titulos y paginas llevan su ancla como id', () => {
    const obra = new Obra({ titulo: 'T', idioma: 'en', pagina: { indice: { ver: true, antesDe: 'c2', puntos: true } } }).aDatos();
    const hj = aHoja(obra, caps(), { indice: { numeros: { 'cap-2': 3, 't-00000002': 4 }, reparto: [6] } });
    const hijos = hj.nodos[0].hijos;
    assert.deepEqual(hijos.map((n) => n.tag), ['section', 'nav', 'section', 'section']);
    assert.equal(hijos[1].hijos[0].hijos[0].texto, 'Contents');
    assert.ok(JSON.stringify(hijos[1]).includes('indice__puntos'));
    const s = JSON.stringify(hijos[2]);
    assert.ok(s.includes('"id":"t-00000002"') && s.includes('"id":"p-00000004"'));
    hj.nodos.forEach(permitido);
    assert.match(hj.css, /\.libro > \.indice:first-child \{ break-before: auto; \}/);
    assert.match(cssLibro({}), /\.libro \.indice__fila \{/);
    /* El capitulo elegido ya no esta: al comienzo */
    const otra = aHoja(new Obra({ pagina: { indice: { ver: true, antesDe: 'nada' } } }).aDatos(), caps(), { indice: { numeros: {}, reparto: [6] } });
    assert.equal(otra.nodos[0].hijos[0].tag, 'nav');
    /* Sin «ver», sin hoja */
    assert.ok(!aHoja(new Obra({ pagina: {} }).aDatos(), caps(), { indice: { numeros: {}, reparto: [6] } }).nodos[0].hijos.some((n) => n.tag === 'nav'));
  });
  await ok('portada: se reconoce sola, se elige a mano, no sale en el contenido y el contenido va despues de ella', async () => {
    const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
    const pdf = { id: 'c0', titulo: '', contenido: { doc: { type: 'doc', content: [libre('', ''), libre('', '')] } } };
    const conTitulo = { id: 'c0', titulo: 'Intro', contenido: { doc: { type: 'doc', content: [libre('', ''), h('Intro', 1, 't-0000000f')] } } };
    const libro = [pdf, ...caps().slice(1)];
    assert.equal(I.hayPortada(capitulosParaIndice(libro), 'auto'), true);
    assert.equal(I.hayPortada(capitulosParaIndice([pdf]), 'auto'), false, 'un libro de un solo capitulo no es todo portada');
    assert.equal(I.hayPortada(capitulosParaIndice([conTitulo, ...caps().slice(1)]), 'auto'), false);
    assert.equal(I.hayPortada(capitulosParaIndice(caps().slice(1)), 'auto'), false, 'un libro que empieza con texto');
    assert.equal(I.hayPortada(capitulosParaIndice(libro), 'no'), false);
    assert.equal(I.hayPortada(capitulosParaIndice(caps().slice(1)), 'si'), true);
    assert.equal(I.hayPortada([], 'si'), false);
    /* Un capitulo nuevo empieza con un renglon vacio antes de la pagina del PDF: sigue siendo portada */
    const conVacio = { ...pdf, contenido: { doc: { type: 'doc', content: [{ type: 'paragraph' }, libre('', '')] } } };
    assert.equal(I.hayPortada(capitulosParaIndice([conVacio, ...caps().slice(1)]), 'auto'), true);
    const conTexto = { ...pdf, contenido: { doc: { type: 'doc', content: [parrafo('Hola'), libre('', '')] } } };
    assert.equal(I.hayPortada(capitulosParaIndice([conTexto, ...caps().slice(1)]), 'auto'), false);
    /* Un PDF traido con la forma vieja (paginasPdf) tambien es portada */
    const vieja = { ...pdf, contenido: { doc: { type: 'doc', content: [{ type: 'paginasPdf', attrs: {} }] } } };
    assert.equal(I.hayPortada(capitulosParaIndice([vieja, ...caps().slice(1)]), 'auto'), true);
    /* Se fija la primera vez que se reconoce sola; nunca si ya la eligio el autor, ni sin portada */
    assert.equal(I.debeFijarPortada(capitulosParaIndice(libro), 'auto'), true);
    assert.equal(I.debeFijarPortada(capitulosParaIndice(libro), 'si'), false);
    assert.equal(I.debeFijarPortada(capitulosParaIndice(libro), 'no'), false);
    assert.equal(I.debeFijarPortada(capitulosParaIndice(caps().slice(1)), 'auto'), false);
    /* Una pagina arriba y texto debajo: se reconoce como portada, pero no se fija (puede estar escribiendo) */
    /* La pagina de arriba es una de diseño con su fondo (una vacia seria «en blanco» y no decide: PaginaBlanca.js) */
    const escribiendo = { ...pdf, contenido: { doc: { type: 'doc', content: [{ type: 'paginaLibre', attrs: { fondo: 'taller/o/p/1.webp', objetos: [] } }, parrafo('Aquí empiezo a escribir')] } } };
    assert.equal(I.hayPortada(capitulosParaIndice([escribiendo, ...caps().slice(1)]), 'auto'), true);
    assert.equal(I.debeFijarPortada(capitulosParaIndice([escribiendo, ...caps().slice(1)]), 'auto'), false);
    assert.equal(I.debeFijarPortada(capitulosParaIndice([conVacio, ...caps().slice(1)]), 'auto'), true, 'renglones vacios no cuentan');
    /* Un hueco (null) en un libro guardado no rompe nada */
    const roto = { id: 'r', titulo: '', contenido: { doc: { type: 'doc', content: [null, { type: 'columnas', content: [null] }, libre('', '')] } } };
    assert.doesNotThrow(() => I.hayPortada(capitulosParaIndice([roto, ...caps().slice(1)]), 'auto'));
    assert.doesNotThrow(() => I.entradasDe(capitulosParaIndice([roto, ...caps().slice(1)])));
    const cs = capitulosParaIndice(libro);
    assert.equal(I.lugarDelIndice(cs, { antesDe: '' }, true), 1);
    assert.equal(I.lugarDelIndice(cs, { antesDe: 'c0' }, true), 1, 'nunca antes de la portada');
    assert.equal(I.lugarDelIndice(cs, { antesDe: 'c3' }, true), 2);
    assert.equal(I.lugarDelIndice(cs, { antesDe: 'nada' }, false), 0);
    assert.equal(I.lugarDelIndice(cs.slice(0, 1), { antesDe: '' }, true), 1, 'la portada es todo el libro: al final');
    /* Con «Mostrar en el contenido» y todo, la portada no sale */
    const nombrada = [{ ...pdf, titulo: 'Tapa' }, ...caps().slice(1)];
    assert.ok(!I.entradasDe(capitulosParaIndice(nombrada), { portada: true }).some((f) => f.ancla === 'cap-1'));
    assert.ok(I.entradasDe(capitulosParaIndice(nombrada), { portada: false }).some((f) => f.ancla === 'cap-1'));
    const hj = aHoja(new Obra({ pagina: { indice: { ver: true }, portada: 'auto' } }).aDatos(), libro, { indice: { numeros: {}, reparto: [9] } });
    assert.deepEqual(hj.nodos[0].hijos.map((n) => n.tag), ['section', 'nav', 'section', 'section']);
    const sola = aHoja(new Obra({ pagina: { indice: { ver: true }, portada: 'si' } }).aDatos(), [{ ...pdf, titulo: 'Tapa' }], { indice: { numeros: {}, reparto: [9] } });
    assert.ok(!sola.nodos[0].hijos.some((n) => n.tag === 'nav'), 'sin capitulos fuera de la portada no hay contenido');
    assert.deepEqual([true, false, 'si', 'no', 'x', undefined].map((v) => new ConfigPagina({ portada: v }).portada), ['si', 'no', 'si', 'no', 'auto', 'auto']);
    assert.equal(new ConfigPagina(new ConfigPagina({ portada: 'no' }).aDatos()).portada, 'no');
  });
  await ok('numeros: cinco lugares, la misma tabla en la mesa y el PDF, y la portada sin numero', async () => {
    const { ladoDelNumero } = await import('../src/scripts/contenido/taller/ConfigPagina.js');
    const tabla = (l) => [1, 2, 3, 4].map((n) => ladoDelNumero(l, n)).join(' ');
    assert.equal(tabla('pie-centro'), 'centro centro centro centro');
    assert.equal(tabla('pie-izquierda'), 'izq izq izq izq');
    assert.equal(tabla('pie-derecha'), 'der der der der');
    assert.equal(tabla('pie-exterior'), 'der izq der izq', 'la pagina 1 es de la derecha');
    assert.equal(tabla('pie-interior'), 'izq der izq der');
    assert.equal(ladoDelNumero('raro', 3), 'centro');
    assert.equal(new ConfigPagina({ numeros: { lugar: 'pie-derecha' } }).numeros.lugar, 'pie-derecha');
    assert.equal(new ConfigPagina({ numeros: { lugar: 'arriba' } }).numeros.lugar, 'pie-centro');
    const css = (lugar, portada = 'no', libro = caps()) => aHoja(new Obra({ pagina: { numeros: { lugar }, portada } }).aDatos(), libro).css;
    assert.match(css('pie-centro'), /@page \{ @bottom-center \{ content: counter\(page\)/);
    assert.match(css('pie-izquierda'), /@page \{ @bottom-left \{ content: counter\(page\)/);
    assert.match(css('pie-derecha'), /@page \{ @bottom-right \{ content: counter\(page\)/);
    assert.match(css('pie-exterior'), /@page :left \{ @bottom-left \{ content: counter\(page\)[^}]*\} \} @page :right \{ @bottom-right \{/);
    assert.match(css('pie-interior'), /@page :left \{ @bottom-right \{ content: counter\(page\)[^}]*\} \} @page :right \{ @bottom-left \{/);
    /* Sin portada, nada de portada en el estilo; con ella, su pagina con nombre y sin numero */
    assert.ok(!css('pie-centro').includes('portada'));
    const pdf = { id: 'c0', titulo: '', contenido: { doc: { type: 'doc', content: [libre('', ''), parrafo('Texto de la portada')] } } };
    const conPortada = css('pie-centro', 'si', [pdf, ...caps().slice(1)]);
    assert.match(conPortada, /@page portada \{ @bottom-center \{ content: none; \}/);
    assert.match(conPortada, /\.capitulo\.capitulo--portada \{ page: portada; \}/);
    const hj = aHoja(new Obra({ pagina: { portada: 'si' } }).aDatos(), [pdf, ...caps().slice(1)]);
    assert.deepEqual(hj.nodos[0].hijos.map((n) => n.clase), ['capitulo capitulo--portada', 'capitulo', 'capitulo']);
    /* Una portada con su propio papel: la pagina con nombre lleva ese papel */
    const conPapel = { ...pdf, contenido: { ...pdf.contenido, papel: '#1E3A5F' } };
    const c2 = css('pie-centro', 'si', [conPapel, ...caps().slice(1)]);
    assert.match(c2, /@page portada-1e3a5f \{ background: #1e3a5f; @bottom-center \{ content: none; \}/);
    assert.match(c2, /\.capitulo\.capitulo--portada\.papel-1e3a5f \{ page: portada-1e3a5f; \}/);
  });
  await ok('rotulos: «Episodio IV», sin portada ni ocultos ni «Sin número», y la fila en dos trozos', async () => {
    const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
    const { propiosDe, propiosAGuardar } = await import('../src/scripts/contenido/taller/TextoLibro.js');
    assert.deepEqual([1, 4, 9, 14, 40, 90, 400, 1994, 3999].map(I.romano), ['I', 'IV', 'IX', 'XIV', 'XL', 'XC', 'CD', 'MCMXCIV', 'MMMCMXCIX']);
    assert.equal(I.romano(0), '0');
    const pdf = { id: 'c0', titulo: '', contenido: { doc: { type: 'doc', content: [libre('', '')] } } };
    const prologo = { id: 'cp', titulo: 'Prólogo', contenido: { titulo: 'Prólogo', numerar: false, doc: { type: 'doc', content: [parrafo('x')] } } };
    const sinNombre = { id: 'cs', titulo: '', contenido: { doc: { type: 'doc', content: [parrafo('y')] } } };
    const libro = [pdf, prologo, ...caps().slice(1), sinNombre];
    const cs = capitulosParaIndice(libro);
    assert.equal(cs[1].numerar, false);
    const r = I.rotulosDe(cs, { rotulo: { ver: true, palabra: 'Episodio', cifras: 'romano' }, portada: true });
    assert.deepEqual(r.map((x) => x.rotulo), ['', '', 'Episodio I', 'Episodio II', 'Episodio III']);
    assert.deepEqual(r.map((x) => x.numero), [0, 0, 1, 2, 3]);
    /* Un capitulo oculto no cuenta: los demas se corren */
    const oculto = capitulosParaIndice([pdf, prologo, ...caps().slice(1), sinNombre]);
    oculto[2].enIndice = false;
    assert.deepEqual(I.rotulosDe(oculto, { rotulo: { ver: true }, idioma: 'en', portada: true }).map((x) => x.rotulo), ['', '', '', 'Chapter 1', 'Chapter 2']);
    /* Sin «ver»: no hay rotulo, pero si el orden (para las plantillas con numero delante) */
    assert.deepEqual(I.rotulosDe(cs, { portada: true }).map((x) => `${x.rotulo}|${x.orden}`), ['|', '|', '|1', '|2', '|3']);
    /* El contenido: el sin nombre que cuenta sale como «Capítulo 3»; el prologo con su nombre y sin rotulo */
    const e = I.entradasDe(cs, { subtemas: false, portada: true, rotulo: { ver: true } });
    assert.deepEqual(e.map((f) => `${f.rotulo || ''}|${f.titulo}|${f.orden || ''}`), ['|Prólogo|', 'Capítulo 1|Uno|1', 'Capítulo 2|Dos a mano|2', 'Capítulo 3||3']);
    /* Sin rotulo, el sin nombre no sale (como siempre) */
    assert.ok(!I.entradasDe(cs, { subtemas: false, portada: true }).some((f) => f.ancla === 'cap-5'));
    const [nav] = I.hojasDeIndice(e, { 'cap-3': 4 }, [4], { titulo: 'Contenido' });
    nav.hijos.forEach(permitido);
    const fila = nav.hijos[2].hijos[0];
    assert.deepEqual(fila.hijos.map((x) => x.clase), ['indice__rotulo', 'indice__nombre']);
    assert.deepEqual(nav.hijos[4].hijos[0].hijos.map((x) => x.clase), ['indice__rotulo'], 'sin nombre: solo el rotulo');
    assert.deepEqual(nav.hijos[1].hijos[0].hijos, [{ texto: 'Prólogo' }], 'sin rotulo: el texto solo, como antes');
    assert.match(cssLibro({}), /\.indice__rotulo:not\(:last-child\)::after \{ content: " · "; \}/);
    /* La palabra se limpia y se corta; las cifras raras son arabigas */
    const raro = new ConfigPagina({ rotulo: { ver: 'si', palabra: `  Epi‮sodio\u0007 ${'x'.repeat(50)}`, cifras: 'griego' } }).rotulo;
    assert.equal(raro.ver, false);
    assert.ok(raro.palabra.startsWith('Episodio') && raro.palabra.length <= I.PALABRA_MAX);
    assert.equal(raro.cifras, 'arabe');
    assert.deepEqual(new ConfigPagina({}).rotulo, { ver: false, palabra: '', cifras: 'arabe' });
    /* Lo propio del capitulo: solo se guarda lo que no es de siempre, y limpiarContenido lo conserva */
    assert.deepEqual(propiosAGuardar({ titulo: '', enIndice: true, numerar: true }), {});
    assert.deepEqual(propiosAGuardar({ titulo: 'Pró', enIndice: false, numerar: false }), { titulo: 'Pró', enIndice: false, numerar: false });
    assert.deepEqual(propiosDe({ numerar: 'no' }), { titulo: '', enIndice: true, numerar: true, rol: '', rolTexto: '', palabra: '' });
    const limpio = limpiarContenido({ numerar: false, enIndice: true, doc: { type: 'doc', content: [parrafo('a')] } }).contenido;
    assert.equal(limpio.numerar, false);
    assert.ok(!('enIndice' in limpio));
    assert.ok(!('numerar' in limpiarContenido({ numerar: true, doc: { type: 'doc', content: [] } }).contenido));
  });
  await ok('plantillas: seis, la clasica como siempre, numero delante sin repetir «Capítulo», imagenes con su caja', async () => {
    const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
    const { rutasDelLibro } = await import('../src/scripts/contenido/taller/RutasLibro.js');
    const e = I.entradasDe(capitulosParaIndice(caps()), { rotulo: { ver: true } });
    /* Clasica sin numero: el nav de siempre, sin clase nueva */
    assert.equal(I.hojasDeIndice(e, {}, [e.length], { plantilla: 'clasico' })[0].clase, 'indice');
    assert.equal(I.hojasDeIndice(e, {}, [e.length], { plantilla: 'raro' })[0].clase, 'indice');
    for (const v of I.PLANTILLAS.slice(1)) assert.equal(I.hojasDeIndice(e, {}, [e.length], { plantilla: v })[0].clase, `indice indice--${v}`);
    const [nav] = I.hojasDeIndice(e, {}, [e.length], { plantilla: 'tabla', orden: true });
    assert.equal(nav.clase, 'indice indice--tabla indice--orden');
    nav.hijos.forEach(permitido);
    const uno = nav.hijos.find((h) => h.clase === 'indice__fila indice__fila--1');
    assert.equal(uno.hijos[0].clase, 'indice__orden');
    assert.equal(uno.hijos[0].hijos[0].texto, '1');
    assert.ok(!JSON.stringify(uno).includes('indice__rotulo'), 'con numero delante no se repite «Capítulo 1»');
    assert.ok(!nav.hijos.some((h) => h.clase === 'indice__fila indice__fila--2' && JSON.stringify(h).includes('indice__orden')), 'los subtemas sin numero');
    /* La imagen de arriba solo en la primera hoja; si aun no llego, su caja vacia; sin imagen, nada */
    const dos = I.hojasDeIndice(e, {}, [2, e.length - 2], { imagen: '' });
    assert.equal(dos[0].hijos[0].clase, 'indice__imagen');
    assert.equal(dos[0].hijos[0].hijos[0].tag, 'span');
    assert.ok(!dos[1].hijos.some((h) => h.clase === 'indice__imagen'));
    const src = 'data:image/webp;base64,AAAA';
    assert.equal(I.hojasDeIndice(e, {}, [e.length], { imagen: src })[0].hijos[0].hijos[0].attrs.src, src);
    assert.equal(I.hojasDeIndice(e, {}, [e.length], { imagen: 'javascript:alert(1)' })[0].hijos[0].hijos[0].tag, 'span');
    assert.ok(!I.hojasDeIndice(e, {}, [e.length], { imagen: null })[0].hijos.some((h) => h.clase === 'indice__imagen'));
    /* Una hoja de mas adelante (asi mide la mesa) no lleva ni nombre ni imagen */
    assert.ok(!I.hojasDeIndice(e, {}, [e.length], { imagen: '', primera: false })[0].hijos.some((h) => h.tag === 'h1' || h.clase === 'indice__imagen'));
    /* Tarjetas con portadas: la del capitulo que empieza con una pagina de PDF */
    const conPdf = [caps()[0], { id: 'c9', titulo: 'Con PDF', contenido: { titulo: 'Con PDF', doc: { type: 'doc', content: [{ type: 'paginaLibre', attrs: { fondo: 'taller/o1/pdf/p1.webp', objetos: [] } }] } } }];
    const em = I.entradasDe(capitulosParaIndice(conPdf), { minis: true });
    assert.equal(em.find((f) => f.titulo === 'Con PDF').mini, 'taller/o1/pdf/p1.webp');
    const malo = [{ id: 'c9', titulo: 'X', contenido: { titulo: 'X', doc: { type: 'doc', content: [{ type: 'paginaLibre', attrs: { fondo: 'taller/../x.webp' } }] } } }];
    assert.ok(!I.entradasDe(capitulosParaIndice(malo), { minis: true })[0].mini);
    const [t] = I.hojasDeIndice(em, {}, [em.length], { plantilla: 'tarjetas', minis: true, imagenes: { 'taller/o1/pdf/p1.webp': src } });
    t.hijos.forEach(permitido);
    assert.equal(t.hijos.find((h) => JSON.stringify(h).includes('Con PDF')).hijos[0].tag, 'img');
    /* La configuracion: lo raro no pasa */
    const ind = new ConfigPagina({ indice: { plantilla: 'linea', orden: 'si', imagen: { ruta: 'taller/o1/img/a1.webp', altoPct: 99, ajuste: 'x' }, portadas: true } }).indice;
    assert.deepEqual([ind.plantilla, ind.orden, ind.imagen.altoPct, ind.imagen.ajuste, ind.portadas], ['linea', false, 60, 'cubrir', true]);
    assert.equal(new ConfigPagina({ indice: { imagen: { ruta: 'libros/a.webp' } } }).indice.imagen.ruta, '', 'solo una imagen del libro');
    assert.equal(new ConfigPagina({ indice: { imagen: { ruta: 'taller/o1/img/a.svg' } } }).indice.imagen.ruta, '');
    assert.equal(new ConfigPagina({ indice: { imagen: { ruta: 'taller/o1/img/../a.webp' } } }).indice.imagen.ruta, '');
    /* El estilo: cada plantilla tiene sus reglas, ninguna con url( ni @import; la clasica conserva las suyas */
    const css = cssLibro({ indice: { imagen: { altoPct: 40, ajuste: 'contener' } } });
    for (const v of I.PLANTILLAS.slice(1)) assert.ok(css.includes(`.indice--${v}`), v);
    assert.ok(!/url\(|@import/i.test(css));
    assert.match(css, /\.libro \.indice__fila \{ display: flex; align-items: baseline; gap: \.4em; color: inherit; text-decoration: none; margin: 0 0 \.3em; break-inside: avoid; \}/);
    assert.match(css, /\.indice__foto \{ display: block; width: 100%; height: 100%; object-fit: contain; \}/);
    /* La imagen de arriba va al PDF y a la copia del libro */
    const obra = { pagina: { indice: { imagen: { ruta: 'taller/o1/img/a1.webp' } } } };
    const rutas = rutasDelLibro(obra, conPdf);
    assert.ok(rutas.has('taller/o1/img/a1.webp') && rutas.has('taller/o1/pdf/p1.webp'));
    /* En la hoja de impresion, con la imagen que trajo la vista */
    const hj = aHoja(new Obra({ pagina: { indice: { ver: true, plantilla: 'linea', imagen: { ruta: 'taller/o1/img/a1.webp' } } } }).aDatos(), caps(), { imagenes: { 'taller/o1/img/a1.webp': src }, indice: { numeros: {}, reparto: [9] } });
    const navs = hj.nodos[0].hijos.filter((n) => n.tag === 'nav');
    assert.equal(navs[0].clase, 'indice indice--linea');
    assert.equal(navs[0].hijos[0].hijos[0].attrs.src, src);
    /* Lo mas grande que puede guardar un libro sigue cabiendo */
    const grande = new ConfigPagina({ colores: Array(40).fill('#123456'), letras: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`Fuente${i}`, '#123456'])), rotulo: { ver: true, palabra: 'x'.repeat(30) }, indice: { ver: true, titulo: 'y'.repeat(120), plantilla: 'columnas', orden: true, imagen: { ruta: `taller/${'a'.repeat(40)}/img/${'b'.repeat(40)}.webp` }, portadas: true } });
    assert.ok(new TextEncoder().encode(JSON.stringify(grande.aDatos())).length < 8000);
  });
  await ok('lo propio de un capitulo pasa siempre por un solo lugar (nadie lo copia a mano)', async () => {
    const { readFile } = await import('node:fs/promises');
    const leer = (r) => readFile(new URL(`../src/scripts/${r}`, import.meta.url), 'utf8');
    const archivos = ['portal/panel/dev/Taller.js', 'portal/panel/dev/taller/Mesa.js', 'portal/panel/dev/taller/CapituloVivo.js', 'contenido/taller/hoja.js'];
    for (const a of archivos) {
      const t = await leer(a);
      assert.ok(!/enIndice: (?:v|a|this|x)\.enIndice !== false|\.enIndice === false \? \{ enIndice/.test(t), `${a} copia enIndice a mano`);
      assert.ok(!/limpiarContenido\(\{[^)]*tituloPropio/.test(t), `${a} arma los propios a mano`);
    }
  });
  await ok('ConfigPagina: el indice de antes (true) sigue, y lo raro no pasa', () => {
    assert.deepEqual(new ConfigPagina({ indice: true }).indice, { ver: true, titulo: '', subtemas: true, puntos: true, antesDe: '', plantilla: 'clasico', orden: false, imagen: { ruta: '', altoPct: 30, ajuste: 'cubrir' }, portadas: false, verRol: false, negrita: { n1: false, n2: false } });
    assert.equal(new ConfigPagina({}).indice.ver, false);
    const raro = new ConfigPagina({ indice: { ver: 'si', titulo: `  Mi\u0007  índice ${'x'.repeat(300)}`, subtemas: false, puntos: 0, antesDe: '../x;y' } }).indice;
    assert.equal(raro.ver, false);
    assert.ok(raro.titulo.startsWith('Mi índice') && raro.titulo.length <= I.TITULO_INDICE_MAX);
    assert.equal(raro.subtemas, false);
    assert.equal(raro.puntos, true);
    assert.equal(raro.antesDe, '');
    assert.deepEqual(new ConfigPagina(new ConfigPagina({ indice: { ver: true, antesDe: 'abc-1' } }).aDatos()).indice.antesDe, 'abc-1');
  });
  await ok('lo raro en anclas y nombres: arreglos, «__proto__», marcas de direccion y libros enormes', () => {
    assert.equal(POR_NODO.get('heading').datos('heading', { level: 2, id: ['t-12345678'] }).id, '');
    assert.equal(POR_NODO.get('paginaLibre').datos('paginaLibre', { titulo: 'a‮b⁦c', ancla: ['p-12345678'] }).ancla, '');
    assert.equal(POR_NODO.get('paginaLibre').datos('paginaLibre', { titulo: 'a‮b⁦c' }).titulo, 'abc');
    assert.equal(new ConfigPagina({ indice: { ver: true, titulo: 'x‮y' } }).indice.titulo, 'xy');
    const [nav] = I.hojasDeIndice([{ nivel: 2, titulo: 'X', ancla: '__proto__' }, { nivel: 9, titulo: 'Y', ancla: 'cap-1' }], { 'cap-1': 2.5 }, [2], {});
    assert.deepEqual(nav.hijos.slice(1).map((f) => f.hijos[f.hijos.length - 1].hijos[0].texto), ['', '']);
    assert.equal(nav.hijos[2].clase, 'indice__fila indice__fila--1');
    const muchos = [{ ancla: 'cap-1', titulo: 'A', doc: { type: 'doc', content: Array.from({ length: 900 }, (_, k) => h(`T${k}`, 2, `t-${String(k).padStart(8, '0')}`)) } }];
    assert.equal(I.entradasDe(muchos).length, I.ENTRADAS_MAX);
  });
  await ok('limpiarContenido conserva las anclas buenas y quita las malas', () => {
    const l = limpiarContenido(doc(h('A', 2, 't-00000001'), h('B', 2, 'x'), libre('Mapa', 'p-00000002'), libre('Otra', 'malo'))).contenido.doc.content;
    assert.deepEqual(l.map((n) => n.attrs.id ?? n.attrs.ancla), ['t-00000001', '', 'p-00000002', '']);
    assert.equal(l[2].attrs.titulo, 'Mapa');
  });
}

await ok('una pagina libre: fondo, recorte que no toca la imagen, y lo raro no pasa', () => {
  const nodo = (o) => ({ type: 'paginaLibre', attrs: { fondo: 'taller/o/p/1.webp', objetos: o } });
  const img = { id: 'o-abcd1234', tipo: 'imagen', ruta: 'taller/o/i.webp', x: 10, y: 10, w: 40, h: 30, rot: 12, crop: { l: .25, t: 0, r: .25, b: 0 } };
  const imagenes = { 'taller/o/p/1.webp': 'data:image/webp;base64,AA', 'taller/o/i.webp': 'data:image/webp;base64,BB' };
  const [{ hijos: [h] }] = aNodos(doc(nodo([img])), 'pdf', { imagenes });
  h.hijos.forEach(permitido);
  assert.equal(h.hijos.length, 2);
  assert.equal(h.hijos[1].estilo.transform, 'rotate(12deg)');
  assert.equal(h.hijos[1].hijos[0].estilo.width, '200%');
  assert.equal(h.hijos[1].hijos[0].estilo.left, '-50%');
  const r = limpiarContenido(doc(nodo([{ tipo: 'imagen', ruta: 'https://x.com/a.png', crop: { l: 9, r: 9 } }, { tipo: 'malo' }, { tipo: 'zona', x: 95, w: 50 }])));
  const o = r.contenido.doc.content[0].attrs.objetos;
  assert.equal(o.length, 2);
  assert.equal(o[0].ruta, '');
  assert.ok(o[0].crop.l + o[0].crop.r < 1);
  assert.equal(o[1].x + o[1].w, 100);
  assert.equal(aNodos(doc(nodo([{ tipo: 'zona', id: 'o-abcd1236', x: 1, y: 1, w: 9, h: 9 }])), 'pdf', {})[0].hijos[0].hijos.length, 0);
});
await ok('avisa lo que pasa los margenes, sin leer pixeles', () => {
  const m = new ConfigPagina({}).aPorcentajes();
  const r = fueraDeMargen({ caja: { x: 2, y: 20, w: 50, h: 50 }, objetos: [{ id: 'a', tipo: 'imagen', x: 80, y: 20, w: 40, h: 10 }, { id: 'b', tipo: 'imagen', x: 20, y: 20, w: 20, h: 10 }, { id: 'c', tipo: 'zona', x: 0, y: 0, w: 100, h: 100 }] }, m);
  assert.equal(r.fondo, true);
  assert.deepEqual(r.objetos, ['a']);
});
await ok('lo de la version anterior: cada pagina del PDF sale suelta con sus zonas, y el titulo entra al texto', () => {
  const pieza = { id: 'p1', nombre: 'ahava', pdf: 'taller/o/p/o.pdf', anchoMm: 578, altoMm: 818, ajuste: 'contener', paginas: [
    { n: 1, ruta: 'taller/o/p/1.webp', texto: 'a', alt: '', caja: null, sangre: false, zonas: [{ id: 'z-abcd1234', nombre: 'Z', x: 1, y: 2, w: 30, h: 40, bloques: [] }] },
    { n: 2, ruta: 'taller/o/p/2.webp', texto: 'b', alt: '', caja: null, sangre: false, zonas: [] }
  ] };
  const v1 = { titulo: 'Uno', contenido: { version: 1, doc: { type: 'doc', content: [parrafo('Hola'), { type: 'paginasPdf', attrs: { pieza: 'p1' } }] } } };
  assert.equal(necesitaMigrar(v1.contenido), true);
  const v2 = aVersion2(v1, [pieza]);
  assert.deepEqual(v2.doc.content.map((n) => n.type), ['heading', 'paragraph', 'paginaLibre', 'paginaLibre']);
  const limpio = limpiarContenido(v2).contenido;
  assert.equal(limpio.doc.content[2].attrs.objetos[0].tipo, 'zona');
  assert.equal(limpio.doc.content[2].attrs.objetos[0].w, 30);
  assert.equal(necesitaMigrar(limpio), false);
  assert.equal(tituloDe(limpio.doc), 'Uno');
});

await ok('si la pieza vieja ya no esta, su bloque se queda: no se borra lo unico que la nombra', () => {
  const v1 = { titulo: 'Uno', contenido: { version: 1, doc: { type: 'doc', content: [{ type: 'paginasPdf', attrs: { pieza: 'nada' } }] } } };
  assert.deepEqual(aVersion2(v1, []).doc.content.map((n) => n.type), ['heading', 'paginasPdf']);
});
await ok('el titulo viejo solo se omite si el texto ya empieza con ese mismo titulo', () => {
  const con = (t) => ({ titulo: 'Uno', contenido: { version: 1, doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] }] } } });
  assert.equal(aVersion2(con('Uno'), []).doc.content.length, 1);
  assert.equal(aVersion2(con('Otro'), []).doc.content.length, 2);
});
await ok('un titulo larguisimo no pasa de lo que admite la base', () => {
  assert.equal(tituloDe({ type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'a'.repeat(900) }] }] }).length, 300);
});
console.log('las imagenes');
globalThis.FileReader = class { readAsDataURL(b) { this.result = `data:${b}`; setTimeout(() => this.onload()); } };
await ok('un libro de PDF pide de a pocas, y dos hojas iguales una sola vez', async () => {
  let a = 0, tope = 0, n = 0;
  const im = new Imagenes(async () => { a++; n++; tope = Math.max(tope, a); await new Promise((ok) => { setTimeout(ok, 2); }); a--; return { ok: true, blob: 'x' }; }, 1);
  const r = await Promise.all(['a', 'a', ...Array.from({ length: 20 }, (_, i) => `r${i}`)].map((x) => im.dame(x)));
  assert.ok(r.every(Boolean));
  assert.equal(n, 21);
  assert.ok(tope <= 4, String(tope));
});
await ok('una falla de red se reintenta; un error de otra clase no', async () => {
  let n = 0;
  const im = new Imagenes(async () => (++n < 3 ? { error: 'red' } : { ok: true, blob: 'x' }), 1);
  assert.ok(await im.dame('a'));
  assert.equal(n, 3);
  n = 0;
  const mal = new Imagenes(async () => { n++; return { error: 'archivoRuta' }; }, 1);
  assert.equal(await mal.dame('a'), '');
  assert.equal(n, 1);
});
await ok('tres fallas seguidas dicen que no llego, y una cola atascada no bloquea a las demas', async () => {
  const im = new Imagenes(async (r) => (r.startsWith('mal') ? { error: 'red' } : { ok: true, blob: 'x' }), 1);
  const r = await Promise.all([...Array.from({ length: 8 }, (_, i) => `mal${i}`), 'bien'].map((x) => im.dame(x)));
  assert.equal(r.filter(Boolean).length, 1);
});
await ok('una descarga colgada no tapa la fila, y una imagen dañada no deja nada esperando', async () => {
  const colgada = new Imagenes((r) => (r.startsWith('c') ? new Promise(() => {}) : Promise.resolve({ ok: true, blob: 'x' })), 1, 5);
  const r = await Promise.all(['c1', 'c2', 'c3', 'c4', 'bien'].map((x) => colgada.dame(x)));
  assert.deepEqual(r.map(Boolean), [false, false, false, false, true]);
  assert.equal(colgada.activas, 0);
  const lector = globalThis.FileReader;
  globalThis.FileReader = class { readAsDataURL() { setTimeout(() => this.onerror()); } };
  const danada = new Imagenes(async () => ({ ok: true, blob: 'x' }), 1);
  assert.equal(await danada.dame('a'), '');
  assert.equal(danada.activas, 0);
  globalThis.FileReader = lector;
});
await ok('olvidar corta lo que iba en camino: al cerrar sesion no vuelve a la memoria', async () => {
  let suelta;
  const im = new Imagenes(() => new Promise((ok) => { suelta = () => ok({ ok: true, blob: 'x' }); }), 1);
  const p = im.dame('a');
  await new Promise((ok) => { setTimeout(ok, 1); });
  im.olvidar();
  suelta();
  assert.equal(await p, '');
  assert.equal(im.mapa.size, 0);
  assert.equal(im.activas, 0);
});
await ok('los px de Figma ida y vuelta: todo ancho entero vuelve igual tras pasar por milimetros', () => {
  for (let px = 591; px <= 4960; px++) assert.equal(mmAPx(new ConfigPagina({ anchoMm: pxAMm(px) }).anchoMm), px, String(px));
});
await ok('cada formato dice sus px de imprenta, sin topes', () => {
  const px = (a, b) => ({ ancho: mmAPx(a), alto: mmAPx(b) });
  const de = (id) => { const t = TAMANOS.find((x) => x.id === id); return px(t.anchoMm, t.altoMm); };
  assert.deepEqual(de('a5'), { ancho: 1748, alto: 2480 });
  assert.deepEqual(de('a4'), { ancho: 2480, alto: 3508 });
  assert.deepEqual(de('carta'), { ancho: 2550, alto: 3300 });
  assert.deepEqual(de('oficio'), { ancho: 2551, alto: 3898 });
  assert.deepEqual(px(pxAMm(1600), pxAMm(2240)), { ancho: 1600, alto: 2240 });
});
await ok('la letra automatica siempre se lee: claro, oscuro y gris medio', () => {
  for (const p of ['#ffffff', '#111111', '#777777', '#808080', '#2f7bff', '#fbf6e9']) assert.ok(contraste(tintaPara(p), p) >= 4.5, p);
});
await ok('el color del libro, de sus titulos y de sus letras vuelve igual; lo raro no entra', () => {
  const c = new ConfigPagina({ papel: '#1F2A44', letras: { Lora: '#ff0000', 'x"}': '#000000', Otra: 'url(x)' }, titulos: { t1: '#00ff00', t2: 'red' }, colores: ['#123456', 'x'], imprenta: true });
  const d = new ConfigPagina(c.aDatos());
  assert.equal(d.papel, '#1f2a44');
  assert.deepEqual(d.letras, { Lora: '#ff0000' });
  assert.deepEqual(d.titulos, { t1: '#00ff00', t2: '', t3: '' });
  assert.deepEqual(d.colores, ['#123456']);
  assert.equal(d.imprenta, true);
  assert.ok(new TextEncoder().encode(JSON.stringify(new ConfigPagina({ colores: Array(40).fill('#123456'), letras: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`Fuente${i}`, '#123456'])) }).aDatos())).length < 8000);
});
await ok('el papel llega a la hoja: libro, capitulo y pagina libre, y el PDF traido no cambia', () => {
  const obra = { titulo: 'T', pagina: new ConfigPagina({ papel: '#112233' }).aDatos() };
  const libre = (a) => ({ type: 'paginaLibre', attrs: a });
  const limpio = limpiarContenido({ papel: '#445566', doc: { type: 'doc', content: [parrafo('a'), libre({ papel: '#778899' }), libre({ fondo: 'taller/o/p/1.webp', papel: '#778899' }), libre({})] } }).contenido;
  assert.equal(limpio.papel, '#445566');
  const h = aHoja(obra, [{ contenido: limpio }]), texto = JSON.stringify(h.nodos);
  assert.ok(/size: [^;]+; margin: [^;]+; background: #112233/.test(h.css));
  assert.ok(h.css.includes('@page cap-445566 { background: #445566'));
  assert.ok(texto.includes('capitulo papel-445566'));
  /* La pagina con PDF toma el papel de su capitulo: su dibujo va encima y lo que no cubre es papel */
  for (const c of ['778899', '445566']) { assert.ok(texto.includes(`pag-libre papel-${c}`), c); assert.ok(h.css.includes(`@page libre-${c}`), c); }
  assert.ok(!texto.includes('pag-libre papel-ffffff'));
  /* Sobre un dibujo la letra automatica es oscura, aunque el papel de atras sea oscuro */
  assert.ok(texto.includes('pag-libre--pdf') && h.css.includes('.pag-libre.pag-libre--pdf { --hoja-tinta: #111111; }'));
  assert.ok(!h.css.includes('background: #fff;'));
  assert.equal(limpiarContenido({ papel: 'url(x)', doc: { type: 'doc', content: [] } }).contenido.papel, undefined);
});
await ok('para imprenta el papel crece y la caja del texto no se mueve', () => {
  const con = (imprenta) => aHoja({ titulo: 'T', pagina: new ConfigPagina({ imprenta }).aDatos() }, [{ contenido: doc(parrafo('a')) }]).css;
  const medida = (css) => css.match(/size: (\d+)pt (\d+)pt/).slice(1).map(Number);
  assert.deepEqual(medida(con(true)), medida(con(false)).map((v) => v + 18));
  assert.ok(con(true).includes('inset: 9pt'));
});
await ok('un boton: solo enlaces https, y en el PDF copiar no finge ser enlace', () => {
  const b = (attrs) => limpiarContenido({ doc: { type: 'doc', content: [{ type: 'boton', attrs }] } }).contenido.doc.content[0];
  const malos = ['http://a.co', 'javascript:alert(1)', '/ruta', 'mailto:a@b.co', 'https://a.co/"x'];
  for (const m of malos) assert.equal(b({ enlace: m }).attrs.enlace, '', m);
  assert.equal(b({ enlace: 'https://a.co/x' }).attrs.enlace, 'https://a.co/x');
  const pdfDe = (attrs) => POR_NODO.get('boton').pdf(b(attrs));
  assert.equal(pdfDe({ accion: 'enlace', enlace: 'https://a.co/x', texto: 'Ir' }).tag, 'a');
  /* En el PDF el boton de copiar es un enlace con el texto dentro (lector/copiaEnPdf.js): el lector lo copia, un visor de PDF abre /copiar/ */
  const copiaPdf = pdfDe({ accion: 'copiar', copia: 'Hola', texto: 'Copiar' });
  assert.equal(copiaPdf.tag, 'a');
  assert.equal(copiaPdf.attrs.href, 'https://juanjolopezramirez.com/copiar/#t=Hola');
  assert.equal(pdfDe({ accion: 'enlace', enlace: 'http://a.co', texto: 'Ir' }).tag, 'div');
  const w = POR_NODO.get('boton').web(b({ accion: 'copiar', copia: 'Hola', texto: 'Copiar' }));
  assert.equal(w.attrs['data-copiar'], 'Hola');
  assert.equal(b({ copia: 'x'.repeat(9000), accion: 'copiar' }).attrs.copia.length, 5000);
  assert.deepEqual(Object.keys(pdfDe({ fondo: '#123456' }).estilo).sort(), ['background-color', 'color']);
  for (const k of Object.keys(pdfDe({ fondo: '#123456' }).estilo)) assert.ok(ESTILOS_HOJA.has(k), k);
});
await ok('copiar dentro de un PDF: el texto viaja en el enlace, vuelve igual, y lo filtran la puerta y las ediciones', async () => {
  const C = await import('../src/scripts/lector/copiaEnPdf.js');
  const { enlaceDePagina } = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const largo = 'Hola, ñandú «raro» & <b>\nlínea dos (con paréntesis) ¡!*\' '.repeat(80).slice(0, C.COPIA_MAX);
  const href = C.enlaceDeCopia(largo);
  assert.ok(href && href.length > 2000 && href.length <= C.HREF_COPIA_MAX, `largo ${href && href.length}`);
  assert.equal(C.textoDeCopia(href), largo.trim() === largo ? largo : C.textoDeCopia(href));
  assert.equal(C.textoDeCopia(href).slice(0, 12), largo.slice(0, 12));
  assert.equal(C.enlaceDeCopia('   '), null);
  assert.equal(C.enlaceDeCopia(''), null);
  assert.equal(C.textoDeCopia('https://juanjolopezramirez.com/'), null);
  assert.equal(C.textoDeCopia('https://evil.example/copiar/#t=hola'), null);
  assert.equal(C.textoDeCopia(C.BASE_COPIA + '%E0%A4%A'), null, 'un %XX roto no copia nada');
  assert.equal(C.textoDeCopia(C.BASE_COPIA + 'a b'), null, 'un espacio sin codificar no vale');
  assert.equal(C.textoDeCopia(C.BASE_COPIA + 'a'.repeat(C.HREF_COPIA_MAX)), null, 'demasiado largo');
  assert.equal(C.textoDeCopia(C.enlaceDeCopia('a‮b​c')), 'abc', 'sin invisibles ni direccion');
  /* Las ediciones del enlace privado (y books.py en Recursos) conservan el enlace de copia; un enlace normal larguisimo no */
  const { hojasSeguras } = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const spot = enlaceDePagina({ rect: [10, 10, 110, 40], href }, 595, 842, 5);
  assert.equal(spot && spot.href, href);
  assert.equal(enlaceDePagina({ rect: [10, 10, 110, 40], href: 'https://a.co/' + 'x'.repeat(2500) }, 595, 842, 5), null);
  const seg = hojasSeguras([{ text: 'x', links: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.05, href }, { x: 0.1, y: 0.3, w: 0.2, h: 0.05, href: 'https://a.co/' + 'x'.repeat(2500) }] }], 1);
  assert.equal(seg[0].links.length, 1);
  assert.equal(seg[0].links[0].href, href);
});
await ok('lo que copia un boton no lleva caracteres invisibles; el hebreo y los emojis si quedan', () => {
  const b = (copia) => limpiarContenido({ doc: { type: 'doc', content: [{ type: 'boton', attrs: { accion: 'copiar', copia } }] } }).contenido.doc.content[0].attrs.copia;
  const ocultos = ['\u202E', '\u2066', '\u200B', '\uFEFF', '\u0007', '\r', String.fromCodePoint(0xE0041), String.fromCodePoint(0xE0100)];
  assert.equal(b(`a${ocultos.join('')}b`), 'ab');
  const bueno = 'uno\ndos\ttres \u05D0\u200F \u{1F469}\u200D\u{1F4BB}\uFE0F';
  assert.equal(b(bueno), bueno);
  const obj = limpiarObjetos([{ id: 'o-abcd1234', tipo: 'boton', accion: 'copiar', copia: 'a\u202Eb' }]);
  assert.equal(obj[0].copia, 'ab');
});
await ok('una fuente llamada constructor no escribe nada raro en el estilo', () => {
  const c = new ConfigPagina({ cuerpo: { fuente: 'constructor' } }).aDatos();
  assert.ok(!cssLibro(c).includes('native code'));
  assert.ok(!aHoja({ titulo: 'T', pagina: c }, [{ contenido: doc(parrafo('a')) }]).css.includes('native code'));
});
await ok('avisa de lo pintado a mano que casi no se ve sobre su hoja', () => {
  const c = { papel: '#111111', doc: { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'a', marks: [{ type: 'textStyle', attrs: { color: '#222222' } }] }] },
    { type: 'paginaLibre', attrs: { papel: '#ffffff', objetos: [{ tipo: 'texto', color: '#fefefe' }, { tipo: 'texto', color: '#111111' }, { tipo: 'texto', color: '' }] } }
  ] } };
  assert.equal(textosPocoVisibles(c, ''), 2);
});
await ok('un salto de linea al final tambien ocupa su renglon', () => {
  const obra = { titulo: 'T', pagina: new ConfigPagina({ indice: false }).aDatos() };
  const h = aHoja(obra, [{ contenido: doc({ type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'hardBreak' }] }) }]);
  assert.equal(JSON.stringify(h.nodos).match(/"tag":"br"/g).length, 2);
});
await ok('un renglon vacio ocupa su lugar en la hoja, y una pagina libre empieza en el borde', () => {
  const obra = { titulo: 'T', pagina: new ConfigPagina({ indice: false }).aDatos() };
  const h = aHoja(obra, [{ contenido: doc({ type: 'paragraph' }, { type: 'heading', attrs: { level: 2 } }) }]);
  const texto = JSON.stringify(h.nodos);
  assert.equal(texto.match(/"tag":"br"/g).length, 2);
  assert.ok(!/\.pag-libre \{[^}]*margin-left/.test(h.css));
});

await ok('una formula se guarda como texto y sale marcada para dibujarse; nada de scripts', () => {
  const r = limpiarContenido(doc({ type: 'paragraph', content: [{ type: 'text', text: 'a ' }, { type: 'formula', attrs: { tex: '\\frac{1}{2}\u0007', x: 1 } }] }));
  const f = r.contenido.doc.content[0].content[1];
  assert.deepEqual(f, { type: 'formula', attrs: { tex: '\\frac{1}{2}' } });
  const [p] = aNodos(r.contenido, 'pdf');
  p.hijos.forEach(permitido);
  assert.equal(p.hijos[1].attrs['data-tex'], '\\frac{1}{2}');
  assert.equal(OPCIONES_KATEX.trust, false);
  assert.equal(limpiarContenido(r.contenido).contenido.doc.content[0].content[1].attrs.tex.length, 11);
});
await ok('exponente y subindice salen como tales', () => {
  const [p] = aNodos(doc(parrafo('2', [{ type: 'superscript' }])), 'pdf');
  assert.equal(p.hijos[0].tag, 'sup');
});

console.log('dos pestañas');
await ok('guardar normal, mi guardado tardio y el conflicto', async () => {
  const r = new RepositorioTallerMemoria();
  const { id } = await r.crearObra({ titulo: 'T' });
  const { capitulos: [c] } = await r.abrir(id);
  const uno = await r.guardarCapitulo({ ...c, titulo: 'a' }, 'yo');
  assert.equal(uno.rev, 2);
  assert.deepEqual(await r.guardarCapitulo({ ...c, titulo: 'b' }, 'yo'), { reintentar: true, rev: 2 });
  await r.guardarCapitulo({ ...c, rev: 2, titulo: 'c' }, 'otra');
  assert.deepEqual(await r.guardarCapitulo({ ...c, titulo: 'd' }, 'yo'), { error: 'conflicto', rev: 3 });
});
await ok('sin fila a la vista (la sesion se fue) es permiso, no conflicto', () => {
  assert.deepEqual(decidir(null, 'yo'), { error: 'permiso' });
});
await ok('una copia automatica sin cambios no se repite, y restaurar devuelve lo de antes', async () => {
  const r = new RepositorioTallerMemoria();
  const { id } = await r.crearObra({ titulo: 'T' });
  await r.copia(id, 'auto');
  assert.equal((await r.copia(id, 'auto')).omitida, true);
  const { capitulos: [c] } = await r.abrir(id);
  await r.guardarCapitulo({ ...c, titulo: 'nuevo' }, 'yo');
  const [v] = (await r.versiones(id)).filas;
  await r.restaurar(v.id);
  assert.equal((await r.abrir(id)).capitulos[0].titulo, '');        // nace sin nombre, y restaurar lo devuelve asi, no «nuevo»
});

console.log('el guardado automatico');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const guardador = (respuestas) => {
  const estados = [], llamadas = [];
  const g = new Autoguardado({ inactivoMs: 5, maximoMs: 30, reintentoMs: 5, alEstado: (e) => estados.push(e),
    guardar: async () => { llamadas.push(1); await dormir(2); return respuestas.length > 1 ? respuestas.shift() : respuestas[0]; } });
  return { g, estados, llamadas };
};
await ok('guarda al dejar de escribir, y nunca dos a la vez', async () => {
  const { g, estados, llamadas } = guardador([{ ok: true }]);
  g.marcar(); g.marcar();
  await dormir(30);
  assert.equal(llamadas.length, 1);
  assert.equal(estados.at(-1), 'guardado');
});
await ok('lo escrito mientras guardaba no se pierde', async () => {
  const { g, llamadas } = guardador([{ ok: true }]);
  g.marcar();
  await dormir(6);
  g.marcar();
  await dormir(30);
  assert.equal(llamadas.length, 2);
  assert.equal(g.sucio, false);
});
await ok('sin red reintenta solo', async () => {
  const { g, estados } = guardador([{ error: 'red' }, { ok: true }]);
  g.marcar();
  await dormir(150);
  assert.ok(estados.includes('red'));
  assert.equal(estados.at(-1), 'guardado');
});
await ok('un conflicto detiene el guardado y lo escrito sigue marcado', async () => {
  const { g, estados, llamadas } = guardador([{ error: 'conflicto' }]);
  g.marcar();
  await dormir(20);
  assert.equal(estados.at(-1), 'conflicto');
  g.marcar();
  await dormir(20);
  assert.equal(llamadas.length, 1);
  assert.equal(await g.vaciar(), false);
});
await ok('vaciar guarda ya y espera', async () => {
  const { g } = guardador([{ ok: true }]);
  g.marcar();
  assert.equal(await g.vaciar(), true);
});

await ok('un error desconocido se reintenta, y lleno o permiso vuelven a probar al siguiente cambio', async () => {
  const uno = guardador([{ error: 'generico' }, { ok: true }]);
  uno.g.marcar();
  await dormir(150);
  assert.equal(uno.estados.at(-1), 'guardado');
  const dos = guardador([{ error: 'lleno' }, { ok: true }]);
  dos.g.marcar();
  await dormir(40);
  assert.equal(dos.estados.at(-1), 'lleno');
  assert.equal(dos.llamadas.length, 1);
  dos.g.marcar();
  await dormir(40);
  assert.equal(dos.estados.at(-1), 'guardado');
});
await ok('escribir no repite «sin guardar» a cada tecla', () => {
  const { g, estados } = guardador([{ ok: true }]);
  g.marcar(); g.marcar(); g.marcar();
  g.soltar();
  assert.equal(estados.filter((e) => e === 'sucio').length, 1);
});

console.log('el repositorio de la base');
await ok('sin red, el cliente devuelve un error sin codigo: eso es «red», no «generico»', async () => {
  const repo = new RepositorioTallerSupabase({});
  assert.deepEqual(await repo.pedir(Promise.resolve({ data: null, error: { code: '', message: 'Failed to fetch' } })), { error: 'red' });
  assert.deepEqual(await repo.pedir(Promise.resolve({ data: null, error: { code: '42501' } })), { error: 'permiso' });
  assert.deepEqual(await repo.pedir(Promise.resolve({ data: null, error: { code: 'TA001' } })), { error: 'lleno' });
  assert.deepEqual(await repo.pedir(Promise.resolve({ data: null, error: { code: 'XX000' } })), { error: 'generico' });
  assert.deepEqual(await repo.pedir(Promise.reject(new Error('x'))), { error: 'red' });
});
await ok('restaurar deja a la otra pestaña en conflicto, y guardar no cambia el orden', async () => {
  const r = new RepositorioTallerMemoria();
  const { id } = await r.crearObra({ titulo: 'T' });
  await r.crearCapitulo(id, 'Dos');
  const { capitulos: [a, b] } = await r.abrir(id);
  await r.ordenar(id, [b.id, a.id]);
  await r.guardarCapitulo(a, 'b');
  assert.equal((await r.abrir(id)).capitulos[0].id, b.id);
  await r.copia(id, 'manual');
  const [v] = (await r.versiones(id)).filas;
  const { capitulos } = await r.abrir(id);
  const mio = capitulos.find((c) => c.id === a.id);
  await r.restaurar(v.id);
  assert.equal((await r.guardarCapitulo(mio, 'b')).error, 'conflicto');
});
await ok('lo que el editor deja: numero de inicio de una lista, titulos en hebreo, enlaces malos contados', () => {
  const l = limpiarContenido(doc({ type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [parrafo('a')] }] }));
  assert.equal(l.contenido.doc.content[0].attrs.start, 3);
  assert.equal(aNodos(l.contenido, 'pdf')[0].attrs.start, '3');
  assert.equal(new Obra({ titulo: 'אהבה\u200F' }).titulo, 'אהבה\u200F');
  assert.equal(limpiarContenido(doc(parrafo('a', [{ type: 'link', attrs: { href: 'http://x.com' } }]))).descartados, 1);
  let hondo = parrafo('palabra');
  for (let i = 0; i < 60; i++) hondo = { type: 'blockquote', content: [hondo] };
  assert.ok(JSON.stringify(limpiarContenido(doc(hondo)).contenido).includes('palabra'));
  assert.equal(new ConfigPagina({ cuerpo: { interlinea: 1.45 } }).cuerpo.interlinea, 1.45);
});

console.log('capital, citas y pasaje');
await ok('capital y citas: sin datos quedan como siempre; lo de mas se queda en el borde; una letra rara no pasa', () => {
  const base = new ConfigPagina({});
  assert.deepEqual(base.capital, { estilo: 'hundida', fuente: '', lineas: 3, separaMm: 'auto' });
  assert.deepEqual(base.cita, { fuente: '', tamanoPct: 100, sangriaMm: 4.7, cursiva: true });
  const c = new ConfigPagina({ capital: { fuente: 'Estonia', lineas: 9, separaMm: 50 }, cita: { fuente: 'x");}', tamanoPct: 300, sangriaMm: -4, cursiva: false } });
  assert.deepEqual(c.capital, { estilo: 'hundida', fuente: 'Estonia', lineas: 3, separaMm: 6 });
  assert.deepEqual(c.cita, { fuente: '', tamanoPct: 160, sangriaMm: 0, cursiva: false });
  assert.deepEqual(new ConfigPagina(c.aDatos()).capital, c.capital);
  const css = cssLibro(c.aDatos());
  assert.ok(css.includes('initial-letter: 3; font-weight: 400; font-family: "Estonia", Georgia, serif; margin: 0 6mm .6mm 0;'));
  assert.ok(css.includes('.libro blockquote { margin: 1em 0mm; font-style: normal; font-size: 1.6em; }'));
  assert.ok(cssLibro({}).includes('initial-letter: 3; font-weight: 700; margin: 0 7.15pt .6mm 0;'));
  assert.ok(cssLibro({}).includes('.libro blockquote { margin: 1em 4.7mm; font-style: italic; }'));
});
await ok('la capital: libros de antes, sus tres estilos y nada fuera de la caja del texto', () => {
  /* Un libro de antes: sin estilo es hundida, y su 1,2 mm de siempre pasa a automatico; 5 renglones se conservan */
  assert.deepEqual(new ConfigPagina({ capital: { lineas: 5, separaMm: 1.2 } }).capital, { estilo: 'hundida', fuente: '', lineas: 5, separaMm: 'auto' });
  assert.equal(new ConfigPagina({ capital: { estilo: '<x>', separaMm: 'mucho' } }).capital.estilo, 'hundida');
  assert.equal(new ConfigPagina({ capital: { separaMm: 'mucho' } }).capital.separaMm, 'auto');
  assert.equal(new ConfigPagina({ capital: { separaMm: 2.5 } }).capital.separaMm, 2.5);
  /* Quien hoy escribe 1,2 mm lo conserva, y vuelve igual al guardarse */
  const doce = new ConfigPagina({ capital: { estilo: 'hundida', separaMm: 1.2 } });
  assert.equal(doce.capital.separaMm, 1.2);
  assert.equal(new ConfigPagina(doce.aDatos()).capital.separaMm, 1.2);
  /* La caja se mide igual en la mesa (border-box) y en la hoja de impresion */
  assert.ok(cssLibro({ capital: { fuente: 'Petemoss' } }).includes('.libro .capital { box-sizing: content-box; min-height: 3lh;'));
  const css = (capital, tamanoPt = 11) => cssLibro({ capital, cuerpo: { tamanoPt } });
  /* El espacio automatico crece con la letra y con el cuerpo */
  assert.ok(css({ lineas: 2 }).includes('margin: 0 5.5pt .6mm 0;'));
  assert.ok(css({ lineas: 4 }).includes('margin: 0 8.8pt .6mm 0;'));
  assert.ok(css({ lineas: 3 }, 12).includes('margin: 0 7.8pt .6mm 0;'));
  assert.ok(css({ lineas: 3 }).includes('.libro .capital { box-sizing: content-box; min-height: 3lh; orphans: 3; }'));
  /* Con una letra propia (suele traer adornos) la hundida deja aire arriba */
  assert.ok(css({ lineas: 3, fuente: 'Petemoss' }).includes('.libro .capital { box-sizing: content-box; min-height: 3lh; orphans: 3; padding-top: .4lh; }'));
  /* La elevada ya no existe: un libro que la tenia vuelve a la hundida */
  assert.equal(new ConfigPagina({ capital: { estilo: 'elevada' } }).capital.estilo, 'hundida');
  const e = css({ estilo: 'elevada', lineas: 3 });
  assert.ok(e.includes('initial-letter: 3;') && !e.includes('initial-letter: 3 1;'));
  /* La sencilla tiene un solo alto en renglones, igual con cualquier letra */
  const s = css({ estilo: 'sencilla', lineas: 4, fuente: 'Estonia' });
  assert.ok(s.includes('initial-letter: 1.7 1;') && s.includes('.libro .capital { box-sizing: content-box; padding-top: 0.7lh; }'));
  assert.ok(!s.includes('initial-letter: 4'));
});
await ok('el pasaje: texto con renglones, referencia en una linea, hebreo de derecha a izquierda y con su letra en el PDF', async () => {
  const pasaje = await import('../src/scripts/contenido/taller/tipos/pasaje.js');
  const d = pasaje.datos('pasaje', { texto: 'Uno\r\nDos‮', referencia: ' Juan\n3:16 ' });
  assert.deepEqual(d, { texto: 'Uno\nDos', referencia: 'Juan 3:16' });
  assert.equal(pasaje.datos('pasaje', { texto: 'x'.repeat(5000) }).texto.length, pasaje.TEXTO_MAX);
  const es = pasaje.piezaDePasaje(d);
  assert.equal(es.clase, 'pasaje');
  assert.deepEqual(es.hijos.map((h) => h.tag), ['blockquote', 'figcaption']);
  const he = pasaje.piezaDePasaje({ texto: 'שְׁמַע', referencia: '' });
  assert.equal(he.clase, 'pasaje pasaje--hebreo');
  assert.deepEqual(he.hijos[0].attrs, { dir: 'rtl', lang: 'he' });
  assert.equal(he.hijos.length, 1);
  assert.equal(pasaje.piezaDePasaje({ texto: 'El Nombre (יהוה) es santo y bueno', referencia: '' }).clase, 'pasaje');
  assert.equal(pasaje.datos('pasaje', { texto: 'שמע‏' }).texto, 'שמע‏');
  assert.equal(pasaje.piezaDePasaje({ texto: '\n\nUno\n\n\n', referencia: '' }).hijos[0].hijos[0].texto, 'Uno');
  assert.ok(ATRIBUTOS_HOJA.has('dir') && ATRIBUTOS_HOJA.has('lang'));
  const cap = (texto) => ({ contenido: { version: 2, doc: { type: 'doc', content: [{ type: 'pasaje', attrs: { texto, referencia: 'R' } }] } } });
  const obra = { pagina: {}, fuentes: ['Young Serif', 'Estonia'] };
  assert.ok(aHoja(obra, [cap('שְׁמַע')]).fuentes.includes(pasaje.FUENTE_HEBREO));
  assert.ok(!aHoja(obra, [cap('Oye, Israel')]).fuentes.includes(pasaje.FUENTE_HEBREO));
  assert.ok(JSON.stringify(aHoja(obra, [cap('Oye')]).nodos).includes('"figcaption"'));
});

console.log('borrar un libro');
await ok('borrar se lleva capitulos, piezas y copias; un libro que ya no esta dice noExiste; restaurar no pierde su copia', async () => {
  const r = new RepositorioTallerMemoria();
  const { id } = await r.crearObra({ titulo: 'Uno' });
  const otro = (await r.crearObra({ titulo: 'Dos' })).id;
  await r.crearPieza({ obraId: id, nombre: 'p' });
  await r.copia(id, 'manual');
  await r.copia(otro, 'manual');
  assert.ok((await r.borrarObra(id)).ok);
  assert.equal((await r.abrir(id)).error, 'noExiste');
  assert.equal([...r.piezasM.values()].filter((p) => p.obraId === id).length, 0);
  assert.equal((await r.versiones(id)).filas.length, 0);
  assert.equal((await r.versiones(otro)).filas.length, 1);
  assert.equal((await r.borrarObra(id)).error, 'noExiste');
  const [v] = (await r.versiones(otro)).filas;
  assert.ok((await r.restaurar(v.id)).ok);
  assert.equal((await r.versiones(otro)).filas.length, 2);
});
await ok('en la base, borrar sin filas borradas (reglas que no dejan) no es «listo»', async () => {
  const con = (data) => new RepositorioTallerSupabase({ from: () => ({ delete: () => ({ eq: () => ({ select: () => Promise.resolve({ data, error: null }) }) }) }) });
  assert.ok((await con([{ id: 'a' }]).borrarObra('a')).ok);
  assert.equal((await con([]).borrarObra('a')).error, 'noExiste');
});
await ok('borrar un libro encuentra tambien los archivos de sus ediciones (taller/<libro>/ediciones/<id>/…)', async () => {
  const { listarObra, nombresDeObra } = await import('../src/scripts/contenido/taller/ArchivosObra.js');
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e', ed = 'fedc0123-0123-4abc-8abc-0123456789ab';
  const arbol = { [id]: [{ name: 'ediciones', id: null }], [`${id}/ediciones`]: [{ name: ed, id: null }], [`${id}/ediciones/${ed}`]: [{ name: 'original.pdf', id: 'a', metadata: { size: 9 } }, { name: 'p001-900.webp', id: 'b', metadata: { size: 5 } }, { name: 'p001-1600.webp', id: 'c', metadata: { size: 7 } }] };
  const r = await listarObra(async (c, d) => ({ data: (arbol[c] || []).slice(d, d + 100), error: null }), id);
  assert.deepEqual(r.archivos.map((a) => a.ruta).sort(), [`taller/${id}/ediciones/${ed}/original.pdf`, `taller/${id}/ediciones/${ed}/p001-1600.webp`, `taller/${id}/ediciones/${ed}/p001-900.webp`]);
  assert.equal(nombresDeObra(r.archivos.map((a) => a.ruta), id).length, 3);
  /* Los nombres que sube el Taller son los que firma la funcion de borde */
  const { rutasDeEdicion } = await import('../src/scripts/portal/panel/dev/taller/Publicar.js');
  const N2 = await import('../supabase/functions/vista/nucleo.js');
  const subidas = rutasDeEdicion(id, ed, 3);
  assert.equal(subidas[0], `taller/${id}/ediciones/${ed}/original.pdf`);
  const firmadas = N2.rutasDe(`taller/${id}/ediciones/${ed}/`, 3);
  assert.deepEqual(subidas.slice(1).sort(), [...firmadas[900], ...firmadas[1600]].map((x) => `taller/${x}`).sort());
});
await ok('los archivos de un libro: todas las carpetas, de a paginas, y nunca fuera de su carpeta', async () => {
  const { listarObra, nombresDeObra, enTandas, pesoLegible, POR_PAGINA } = await import('../src/scripts/contenido/taller/ArchivosObra.js');
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  const muchos = Array.from({ length: POR_PAGINA + 5 }, (_, i) => ({ name: `p${i}.webp`, id: `x${i}`, metadata: { size: 10 } }));
  const arbol = { [id]: [{ name: 'img', id: null }, { name: 'pdf', id: null }], [`${id}/img`]: [{ name: 'a.webp', id: '1', metadata: { size: 1000 } }], [`${id}/pdf`]: muchos };
  const pedidas = [];
  const listar = async (carpeta, desde) => { pedidas.push(`${carpeta}@${desde}`); return { data: (arbol[carpeta] || []).slice(desde, desde + POR_PAGINA), error: null }; };
  const r = await listarObra(listar, id);
  assert.equal(r.archivos.length, POR_PAGINA + 6);
  assert.equal(r.archivos[0].ruta, `taller/${id}/img/a.webp`);
  assert.ok(pedidas.includes(`${id}/pdf@${POR_PAGINA}`));
  assert.equal((await listarObra(listar, '../otro')).error, 'invalido');
  assert.equal((await listarObra(async () => ({ data: null, error: { message: 'x' } }), id)).error, 'red');
  assert.deepEqual(nombresDeObra([`taller/${id}/img/a.webp`, `taller/${id}/img/a.webp`, 'taller/otro/x.webp', `taller/${id}/../x`, `taller/${id}/`, 5], id), [`${id}/img/a.webp`]);
  assert.deepEqual(nombresDeObra([`taller/${id}/a`], 'malo'), []);
  assert.deepEqual(enTandas([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(pesoLegible(15.1 * 1024 * 1024), '15,1 MB');
  assert.equal(pesoLegible(0), '0 KB');
});

console.log('partir y unir capitulos');
{
  const P = await import('../src/scripts/portal/panel/dev/taller/Partir.js');
  const par = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }), tit = (t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] });
  const pdf = { type: 'paginaLibre', attrs: { fondo: 'taller/o/p/1.webp', objetos: [] } };
  const libro = { type: 'doc', content: [tit('Uno'), par('a'), par('b'), pdf, par('c'), { type: 'columnas', content: [] }] };
  await ok('partir nunca pierde nada: cabeza y cola son el capitulo de antes, bloque por bloque', () => {
    for (let i = 1; i < libro.content.length; i++) {
      const r = P.cortar(libro, i);
      assert.equal(r.cabeza.content.length + r.cola.content.length, libro.content.length);
      assert.deepEqual([...r.cabeza.content, ...r.cola.content], libro.content);
      assert.deepEqual(P.unir(r.cabeza, r.cola), libro);
    }
    /* Ni al principio ni al final ni fuera: ahi ya empieza o no queda nada */
    for (const i of [0, libro.content.length, -1, 1.5, '2']) assert.equal(P.cortar(libro, i), null);
  });
  await ok('una portada en PDF no trae titulo: hay que ponerle nombre; con un titulo de texto, no', () => {
    assert.equal(P.tieneTitulo(P.cortar(libro, 3).cola), false);
    assert.equal(P.tieneTitulo(P.cortar(libro, 0 + 1).cabeza), true);
  });
  await ok('unir un capitulo vacio no deja un renglon de mas', () => {
    assert.deepEqual(P.unir({ type: 'doc', content: [{ type: 'paragraph' }] }, libro), libro);
    assert.deepEqual(P.unir({ type: 'doc', content: [{ type: 'paragraph' }] }, { type: 'doc', content: [{ type: 'paragraph' }] }), { type: 'doc', content: [{ type: 'paragraph' }] });
  });
  await ok('el nombre puesto a mano y «fuera del contenido» se guardan; sin datos, como siempre', () => {
    const c = limpiarContenido({ doc: libro, titulo: '  Portada <b>\n del  libro ', enIndice: false }).contenido;
    assert.equal(c.titulo, 'Portada <b> del libro');
    assert.equal(c.enIndice, false);
    const s = limpiarContenido({ doc: libro }).contenido;
    assert.ok(!('titulo' in s) && !('enIndice' in s));
    assert.equal(limpiarContenido({ doc: libro, titulo: 'x'.repeat(900), enIndice: 'no' }).contenido.titulo.length, 300);
    assert.ok(!('enIndice' in limpiarContenido({ doc: libro, enIndice: 'no' }).contenido));
  });
}

console.log('la cinta');
await ok('cada ajuste del libro es del formulario, este donde este en la cinta', async () => {
  const { readFile } = await import('node:fs/promises');
  const astro = await readFile(new URL('../src/components/portal/dev/Taller.astro', import.meta.url), 'utf8');
  const ini = astro.indexOf('<form class="tal-pagina" id="tal-pagina-f"'), fin = astro.indexOf('</form>', astro.indexOf('</dialog>', ini));
  assert.ok(ini > 0 && fin > ini);
  const dentro = astro.slice(ini, fin);
  /* Lo que leerPagina lee del formulario: dentro de el, o fuera con form="tal-pagina-f" */
  const nombres = ['tamano', 'anchoMm', 'altoMm', 'anchoPx', 'altoPx', 'fuente', 'tamanoPt', 'interlinea', 'idioma', 'numerosVer', 'lugar', 'portada', 'indice', 'indiceTitulo', 'indiceAntes', 'indiceSubtemas', 'indicePuntos', 'imprenta',
    'capitalEstilo', 'capitalFuente', 'capitalLineas', 'capitalSepara', 'citaFuente', 'citaTamano', 'citaSangria', 'citaCursiva'];
  for (const n of nombres) {
    /* «Agregar letra» tiene su propio formulario con un campo «fuente»: ese no es del libro */
    const otra = astro.indexOf('data-b-otra'), otraFin = astro.indexOf('</form>', otra);
    const etiquetas = [...astro.matchAll(new RegExp(`<[^>]*name="${n}"[^>]*>`, 'g'))].map((m) => ({ tag: m[0], i: m.index })).filter((e) => !(e.i > otra && e.i < otraFin));
    assert.ok(etiquetas.length, `falta ${n}`);
    for (const e of etiquetas) assert.ok((e.i > ini && e.i < fin) || e.tag.includes('form="tal-pagina-f"'), `${n} quedo fuera del formulario`);
  }
  assert.ok(dentro.includes('name={m}'), 'los cuatro margenes van dentro');
  /* «Normal» es el margen de un libro nuevo */
  assert.deepEqual(new ConfigPagina({}).margenes, { sup: 20, inf: 22, izq: 18, der: 18 });
});

console.log('los iconos de los botones');
{
  const I = await import('../src/scripts/contenido/taller/iconosBoton.js');
  const { valorSeguro } = await import('../src/scripts/contenido/taller/armar.js');
  const B = await import('../src/scripts/contenido/taller/tipos/boton.js');
  const propio = (formas, caja = [0, 0, 24, 24]) => I.limpiarIcono({ propio: { caja, formas } });
  await ok('la coleccion: cada icono pasa su propia revision y dibuja solo formas permitidas', () => {
    for (const n of I.NOMBRES_ICONO) {
      assert.deepEqual(I.limpiarIcono({ nombre: n }), { nombre: n });
      const a = I.arbolIcono({ nombre: n });
      assert.equal(a.tag, 'svg');
      assert.equal(a.attrs['aria-hidden'], 'true');
      for (const h of a.hijos) {
        assert.ok(ETIQUETAS_HOJA.has(h.tag), h.tag);
        for (const [k, v] of Object.entries(h.attrs)) { assert.ok(ATRIBUTOS_HOJA.has(k), k); assert.ok(valorSeguro(h.tag, k, v), `${n} ${k}=${v}`); }
      }
    }
    assert.equal(I.limpiarIcono({ nombre: 'constructor' }), null);
    assert.equal(I.limpiarIcono({ nombre: '__proto__' }), null);
    assert.equal(I.limpiarIcono('copiar'), null);
  });
  await ok('un icono propio: se queda lo que es forma y numero, el color siempre es el del boton', () => {
    const i = propio([{ t: 'circle', cx: 12, cy: 12, r: 8, relleno: true }, { t: 'path', d: 'M1 1L9 9', trazo: 2.5, punta: 'x' }]);
    assert.deepEqual(i.propio.formas, [{ t: 'circle', cx: 12, cy: 12, r: 8, relleno: true, trazo: 0 }, { t: 'path', d: 'M1 1L9 9', relleno: false, trazo: 2.5, punta: 'butt', union: 'miter' }]);
    const a = I.arbolIcono(i);
    assert.equal(a.attrs.viewBox, '0 0 24 24');
    assert.deepEqual(a.hijos.map((h) => [h.attrs.fill, h.attrs.stroke]), [['currentColor', 'none'], ['none', 'currentColor']]);
  });
  await ok('un icono hostil: fuera scripts, enlaces, url(), numeros raros y lo invisible', () => {
    assert.equal(propio([{ t: 'script', d: 'x' }, { t: 'image', href: 'javascript:x' }, { t: 'use', href: '#a' }]), null);
    assert.equal(propio([{ t: 'path', d: 'M0 0 url(javascript:x)', relleno: true }]), null);
    assert.equal(propio([{ t: 'rect', x: Infinity, y: 0, width: 1, height: 1, relleno: true }]), null);
    assert.equal(propio([{ t: 'polygon', points: '0,0 1,1"><script>', relleno: true }]), null);
    assert.equal(propio([{ t: 'path', d: 'M0 0L1 1' }]), null);                     // ni relleno ni trazo: no se ve
    assert.equal(propio([{ t: 'circle', r: 1, relleno: true }], [0, 0, 0, 24]), null);
    const raro = propio([{ t: 'path', d: 'M0 0L9 9', relleno: true, onload: 'x', fill: 'url(#a)' }]);
    assert.deepEqual(raro.propio.formas[0], { t: 'path', d: 'M0 0L9 9', relleno: true, trazo: 0 });
    /* Un giro que no se puede leer dejaria la forma en otro lugar: la forma no va */
    assert.equal(propio([{ t: 'path', d: 'M0 0L9 9', relleno: true, transform: 'translate(0) url(x)' }]), null);
    assert.equal(propio([{ t: 'path', d: 'M0 0L9 9', relleno: true, transform: 'skewX(10)' }]), null);
    /* Los huecos se respetan */
    assert.equal(propio([{ t: 'path', d: 'M0 0L9 9z', relleno: true, regla: 'evenodd' }]).propio.formas[0].regla, 'evenodd');
    assert.equal(I.arbolIcono(propio([{ t: 'path', d: 'M0 0L9 9z', relleno: true, regla: 'evenodd' }])).hijos[0].attrs['fill-rule'], 'evenodd');
    assert.equal(propio([{ t: 'path', d: `M0 0${' L1 1'.repeat(3000)}`, relleno: true }]), null);   // demasiado trazado
    assert.equal(propio(Array.from({ length: 200 }, () => ({ t: 'circle', cx: 1, cy: 1, r: 1, relleno: true }))).propio.formas.length, I.FORMAS_MAX);
  });
  await ok('la puerta del dibujo: atributos de icono solo en el icono, y solo valores de forma', () => {
    assert.ok(valorSeguro('path', 'd', 'M0 0L1 1z'));
    assert.ok(!valorSeguro('path', 'd', 'M0 0 url(x)'));
    assert.ok(!valorSeguro('div', 'd', 'M0 0'));
    assert.ok(!valorSeguro('img', 'width', '10'));
    assert.ok(valorSeguro('circle', 'r', '1.5e2'));
    assert.ok(!valorSeguro('circle', 'r', '1;x'));
    assert.ok(valorSeguro('path', 'fill', 'currentColor') && !valorSeguro('path', 'fill', 'url(#a)') && !valorSeguro('path', 'stroke', 'red'));
    assert.ok(valorSeguro('svg', 'viewBox', '0 0 24 24') && !valorSeguro('svg', 'viewBox', '0 0 24'));
    assert.ok(!valorSeguro('path', 'transform', 'translate(1) url(x)'));
    assert.ok(!valorSeguro('svg', 'aria-hidden', 'false'));
    assert.ok(valorSeguro('a', 'href', 'https://fraterni.co/x') && !valorSeguro('a', 'href', 'javascript:x'));
    assert.ok(!valorSeguro('path', 'href', '#a') && !valorSeguro('div', 'href', 'https://fraterni.co'));
    assert.ok(!valorSeguro('circle', 'r', '1'.repeat(40)));
    assert.ok(valorSeguro('path', 'fill-rule', 'evenodd') && !valorSeguro('path', 'fill-rule', 'x'));
  });
  await ok('un giro armado para trabar la pestaña se rechaza al instante', () => {
    const inicio = performance.now();
    for (const t of ['rotate(1)   '.repeat(24) + '!', 'scale(1)    '.repeat(24) + 'x', ' translate( 1 2 )  '.repeat(15) + 'y']) {
      assert.equal(I.RE_TRANSFORM.test(t), false);
      assert.equal(valorSeguro('path', 'transform', t), false);
    }
    assert.ok(I.RE_TRANSFORM.test('translate(1 2) rotate(45)') && I.RE_TRANSFORM.test('matrix(1,0,0,1,1e3,-2.5)') && I.RE_TRANSFORM.test(' scale( 2 ) '));
    assert.ok(performance.now() - inicio < 200, `tardo ${Math.round(performance.now() - inicio)} ms`);
  });
  await ok('el boton con icono: a un lado o solo, y su texto sigue siendo su nombre', () => {
    const d = B.datosDeBoton({ texto: 'Copiar', accion: 'copiar', copia: 'x', icono: { nombre: 'copiar' }, lado: 'solo' });
    assert.deepEqual([d.icono, d.lado], [{ nombre: 'copiar' }, 'solo']);
    const p = B.piezaDeBoton(d, 'boton', {}, false);
    assert.equal(p.clase, 'boton boton--icono boton--solo');
    assert.deepEqual(p.hijos.map((h) => h.tag), ['svg', 'span']);
    assert.equal(p.hijos[1].hijos[0].texto, 'Copiar');
    const der = B.piezaDeBoton({ ...d, lado: 'der' }, 'boton', {}, false);
    assert.deepEqual([der.clase, der.hijos.map((h) => h.tag)], ['boton boton--icono', ['span', 'svg']]);
    /* Sin icono queda como siempre: un texto suelto, sin clases nuevas, y mide lo mismo */
    const sin = B.piezaDeBoton(B.datosDeBoton({ texto: 'Abrir', enlace: 'https://fraterni.co' }), 'boton', {}, false);
    assert.deepEqual([sin.clase, sin.hijos], ['boton', [{ texto: 'Abrir' }]]);
    assert.equal(B.datosDeBoton({ lado: 'url(x)' }).lado, 'izq');
    /* Sin texto, solo el icono: sin hueco a su lado */
    assert.deepEqual(B.piezaDeBoton({ ...d, texto: '' }, 'boton', {}, false).hijos.map((h) => h.tag), ['svg']);
    /* Un boton solo icono en una pagina libre sigue en su lugar: no se vuelve relativo */
    assert.ok(cssLibro({}).includes('.libro .boton--solo:not(.obj) { position: relative; }'));
    assert.ok(cssLibro({}).includes('.libro .boton--solo .boton__texto { position: absolute;'));
  });
}

console.log('el aspecto y el lugar suelto del boton');
{
  const B = await import('../src/scripts/contenido/taller/tipos/boton.js');
  const { OBJETOS } = await import('../src/scripts/contenido/taller/tipos/objetos.js');
  const { readFileSync } = await import('node:fs');
  const nodoBoton = (attrs) => limpiarContenido({ doc: { type: 'doc', content: [{ type: 'boton', attrs }] } }).contenido.doc.content[0];
  await ok('el aspecto sale con topes: numeros, colores y palabras de una lista', () => {
    const a = A.limpiarAspecto({ estilo: 'url(x)', borde: 99999, bordeColor: 'red;x:url(y)', linea: '"><x', radio: 1e9, negrita: 'si', opacidad: -5, sombra: { tipo: 'url(x)', auto: 'x', color: 'expression(1)' }, onclick: 'x' });
    assert.deepEqual(a, { estilo: 'relleno', borde: 8, bordeColor: '', linea: 'solido', radio: 40, negrita: false, opacidad: 20, sombra: { tipo: 'ninguna', auto: true, color: '' } });
    assert.equal(A.limpiarAspecto('url(x)'), null);
    assert.equal(A.limpiarAspecto([1]), null);
    assert.equal(A.limpiarAspecto({ radio: 'pildora' }).radio, 'pildora');
    assert.equal(A.limpiarAspecto({ radio: '12' }).radio, null);
    assert.equal(A.limpiarAspecto({ bordeColor: 'rgb(1, 2, 3)' }).bordeColor, '#010203');
    const hostil = A.limpiarAspecto(JSON.parse('{"__proto__":{"estilo":"duolingo"},"sombra":{"__proto__":{"tipo":"dura"},"color":"#zzzzzz"}}'));
    assert.equal(hostil.estilo, 'relleno');
    assert.deepEqual(hostil.sombra, { tipo: 'ninguna', auto: true, color: '' });
    assert.equal(Object.keys(A.limpiarAspecto({})).length, 8);
  });
  await ok('el borde de abajo de «Duolingo» sale del relleno: mas oscuro, mismo tono; o el color que se elija', () => {
    const luz = (h) => { const n = parseInt(h.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255); return (Math.max(r, g, b) + Math.min(r, g, b)) / 2; };
    const claro = '#58cc02', oscuro = A.bordeInferiorDe(claro);
    assert.match(oscuro, /^#[0-9a-f]{6}$/);
    assert.ok(luz(oscuro) < luz(claro) * 0.9, `${oscuro} no es mas oscuro`);
    assert.equal(A.bordeInferiorDe('#58cc02'), A.bordeInferiorDe('rgb(88, 204, 2)'));
    /* Un relleno casi negro no puede oscurecerse: el escalon sale un poco mas claro */
    assert.ok(luz(A.bordeInferiorDe('#111111')) > luz('#111111'));
    assert.ok(luz(A.bordeInferiorDe('#ffffff')) < 1);
    assert.equal(A.bordeInferiorDe('url(x)'), '');
    assert.equal(A.bordeInferiorDe(''), '');
    const duo = A.conEstilo(null, 'duolingo');
    assert.deepEqual([duo.estilo, duo.borde, duo.radio, duo.negrita, duo.sombra.tipo, duo.sombra.auto], ['duolingo', 0, 8, true, 'dura', true]);
    const base = { fondo: '#58cc02', color: '#ffffff', aspecto: duo };
    assert.deepEqual(A.sombraDe(base), { x: 0, y: 5, blur: 0, color: oscuro });
    assert.equal(A.estiloAspecto(base)['box-shadow'], `0px 5px 0px ${oscuro}`);
    /* A mano: el color elegido gana, y si se vuelve a «calcular» el calculado vuelve */
    const manual = { ...base, aspecto: { ...duo, sombra: { tipo: 'dura', auto: false, color: '#7a1f2b' } } };
    assert.equal(A.estiloAspecto(manual)['box-shadow'], '0px 5px 0px #7a1f2b');
    assert.equal(A.estiloAspecto({ ...manual, aspecto: { ...manual.aspecto, sombra: { ...manual.aspecto.sombra, auto: true } } })['box-shadow'], `0px 5px 0px ${oscuro}`);
    /* A mano pero sin color elegido: no se queda sin escalon */
    assert.equal(A.estiloAspecto({ ...base, aspecto: { ...duo, sombra: { tipo: 'dura', auto: false, color: '' } } })['box-shadow'], `0px 5px 0px ${oscuro}`);
    /* Cambiar el relleno cambia el escalon: va con el */
    assert.notEqual(A.estiloAspecto({ ...base, fondo: '#2f7bff' })['box-shadow'], A.estiloAspecto(base)['box-shadow']);
    const e = A.estiloAspecto(base);
    assert.equal(e['font-weight'], '700');
    assert.equal(e['border-radius'], '8px');
    assert.ok(!('border-width' in e));
    assert.equal(A.claseDeAspecto(base), ' boton--duo');
  });
  await ok('un boton sin aspecto ni suelto sale exactamente como siempre', () => {
    const d = B.datosDeBoton({ texto: 'Abrir', enlace: 'https://fraterni.co', fondo: '#123456' });
    assert.equal(d.aspecto, null);
    const p = B.piezaDeBoton(d, 'boton', {}, false);
    assert.equal(p.clase, 'boton');
    assert.deepEqual(p.estilo, { 'background-color': '#123456', color: '#ffffff' });
    assert.deepEqual(B.estiloDeBoton({ fondo: '', color: '#222222' }), { color: '#222222' });
    const n = nodoBoton({ texto: 'Abrir', enlace: 'https://fraterni.co', alinear: 'centro' });
    assert.equal(n.attrs.suelto, null);
    const t = POR_NODO.get('boton').pdf(n);
    assert.deepEqual([t.tag, t.clase], ['a', 'boton boton--centro']);
  });
  await ok('contorno y solo texto no llevan relleno; la pildora es del todo redonda', () => {
    const c = { fondo: '#58cc02', color: '#ffffff', aspecto: A.conEstilo(null, 'contorno') };
    assert.equal(A.claseDeAspecto(c), ' boton--hueco boton--contorno');
    const e = B.estiloDeBoton(c);
    assert.ok(!('background-color' in e));
    assert.equal(e.color, '#58cc02');
    assert.deepEqual([e['border-width'], e['border-style'], e['border-color']], ['2px', 'solid', 'currentcolor']);
    assert.equal(A.claseDeAspecto({ aspecto: A.conEstilo(null, 'texto') }), ' boton--hueco');
    assert.equal(A.estiloAspecto({ aspecto: A.conEstilo(null, 'pildora') })['border-radius'], '999px');
    const punteado = A.estiloAspecto({ aspecto: { ...A.conEstilo(null, 'relleno'), borde: 3, linea: 'punteado', bordeColor: '#112233' } });
    assert.deepEqual([punteado['border-width'], punteado['border-style'], punteado['border-color']], ['3px', 'dotted', '#112233']);
    assert.equal(A.estiloAspecto({ aspecto: { ...A.conEstilo(null, 'relleno'), linea: 'rayado', borde: 1 } })['border-style'], 'dashed');
    assert.equal(A.estiloAspecto({ aspecto: A.limpiarAspecto({ opacidad: 50 }) }).opacity, '0.5');
    assert.equal(A.estiloAspecto({ aspecto: A.limpiarAspecto({ sombra: { tipo: 'suave' } }) })['box-shadow'], '0px 3px 10px #00000040');
  });
  await ok('suelto: sus tres numeros con tope, y el giro cuenta para que no se salga', () => {
    assert.deepEqual(A.limpiarSuelto({ dx: 1e9, dy: '</style>', rot: Infinity }), { dx: 400, dy: 0, rot: 0 });
    assert.deepEqual(A.limpiarSuelto({ dx: -12.34, dy: 5.55, rot: 725 }), { dx: -12.3, dy: 5.6, rot: 360 });
    assert.equal(A.limpiarSuelto(null), null);
    assert.equal(A.limpiarSuelto('x'), null);
    assert.equal(A.limpiarSuelto([1]), null);
    const lim = { x0: 0, x1: 100, y0: 0, y1: 50 }, caja = { w: 40, h: 10 };
    assert.deepEqual(A.acotarSuelto({ dx: 10, dy: 5, rot: 0 }, caja, lim), { dx: 10, dy: 5, rot: 0 });
    assert.deepEqual(A.acotarSuelto({ dx: 999, dy: 999, rot: 0 }, caja, lim), { dx: 60, dy: 40, rot: 0 });
    assert.deepEqual(A.acotarSuelto({ dx: -999, dy: -999, rot: 0 }, caja, lim), { dx: 0, dy: 0, rot: 0 });
    /* Girado 90 grados un boton de 40 por 10 ocupa 10 por 40: su centro queda a 5 del borde izquierdo y a 20 del de arriba */
    const g = A.acotarSuelto({ dx: -999, dy: -999, rot: 90 }, caja, lim);
    assert.ok(Math.abs(g.dx + 15) < .2 && Math.abs(g.dy - 15) < .2, JSON.stringify(g));
    /* Una hoja mas chica que el boton no rompe nada */
    const t = A.acotarSuelto({ dx: 5, dy: 5, rot: 0 }, { w: 200, h: 200 }, lim);
    assert.ok(Number.isFinite(t.dx) && Number.isFinite(t.dy));
    /* Y si es mas chica, manda arriba/izquierda: el borde izquierdo y el de arriba quedan dentro de la hoja */
    const ch = A.acotarSuelto({ dx: 5, dy: 5, rot: 0 }, { w: 200, h: 10 }, { x0: 0, x1: 100, y0: 0, y1: 50 });
    assert.ok(ch.dx >= -1e-9 && ch.dy >= -1e-9, JSON.stringify(ch));
    const bajo = A.acotarSuelto({ dx: 5, dy: 0, rot: 0 }, { w: 10, h: 200 }, { x0: 0, x1: 100, y0: 0, y1: 50 });
    assert.ok(bajo.dy >= -1e-9, JSON.stringify(bajo));
    /* 60x10 girado 45 grados en una caja de 30 mm de alto: ocupa ~49 mm de alto, no pasa de arriba */
    const gi = A.acotarSuelto({ dx: 20, dy: -50, rot: 45 }, { w: 60, h: 10 }, { x0: 0, x1: 100, y0: 0, y1: 30 });
    const hyG = (60 * Math.sin(Math.PI / 4) + 10 * Math.cos(Math.PI / 4)) / 2;
    assert.ok(gi.dy + 5 - hyG >= -.2, JSON.stringify(gi));
    assert.deepEqual(A.estiloSuelto({ dx: 12.3, dy: -4, rot: 15 }), { transform: 'translate(12.3mm, -4mm) rotate(15deg)' });
    assert.deepEqual(A.estiloSuelto({ dx: 0, dy: 0, rot: 0 }), { transform: 'translate(0mm, 0mm)' });
  });
  await ok('un boton suelto sale en un marco sin alto, y su lugar es solo un transform', () => {
    const n = nodoBoton({ texto: 'Ir', enlace: 'https://fraterni.co/x', fondo: '#58cc02', aspecto: A.conEstilo(null, 'duolingo'), suelto: { dx: 12.3, dy: -4, rot: 15 } });
    assert.deepEqual(n.attrs.suelto, { dx: 12.3, dy: -4, rot: 15 });
    const t = POR_NODO.get('boton').pdf(n);
    assert.deepEqual([t.tag, t.clase, t.hijos.length], ['div', 'boton-suelto', 1]);
    const b = t.hijos[0];
    assert.deepEqual([b.tag, b.clase, b.attrs.href], ['a', 'boton boton--suelta boton--duo', 'https://fraterni.co/x']);
    assert.equal(b.estilo.transform, 'translate(12.3mm, -4mm) rotate(15deg)');
    assert.ok(!('left' in b.estilo) && !('top' in b.estilo));
    const css = cssLibro({});
    assert.ok(css.includes('.libro .boton-suelto { position: relative; height: 0; margin: 0;'));
    assert.ok(css.includes('.libro .boton-suelto > .boton--suelta { position: absolute; left: 0; top: 0; margin: 0;'));
    assert.ok(!/url\s*\(|@import/i.test(css));
    /* Y en el PDF entero: el marco, el boton y nada mas */
    const h = aHoja({ titulo: 'T' }, [{ contenido: doc(parrafo('a'), { type: 'boton', attrs: n.attrs }).doc }]);
    assert.ok(JSON.stringify(h.nodos).includes('boton-suelto'));
    assert.ok(!/url\s*\(|@import/i.test(h.css));
  });
  await ok('la puerta de estilos: solo lo que fabrica aspectoBoton.js; nunca texto libre', () => {
    const buenos = [['border-width', '8px'], ['border-style', 'dashed'], ['border-color', 'currentcolor'], ['border-color', '#aabbcc'], ['border-radius', '40px'], ['border-radius', '999px'],
      ['box-shadow', '0px 5px 0px #46a302'], ['box-shadow', '0px 3px 10px #00000040'], ['opacity', '0.5'], ['opacity', '1'], ['font-weight', '700'], ['background-color', 'transparent'],
      ['transform', 'translate(1mm, -2.5mm) rotate(20deg)'], ['transform', 'rotate(-12deg)'], ['transform', 'translate(500mm, -500px) rotate(360deg)'], ['left', '12.5%'], ['width', '40%'], ['font-size', '12pt']];
    for (const [k, v] of buenos) assert.ok(estiloSeguro(k, v), `${k}: ${v}`);
    const malos = [['border-width', '9px'], ['border-width', '1e9px'], ['border-width', '2px;x:y'], ['border-style', 'url(x)'], ['border-color', 'red'], ['border-color', 'url(x)'], ['border-radius', '41px'], ['border-radius', '1e9px'],
      ['box-shadow', '0px 5px 0px red'], ['box-shadow', '0px 5px 0px #46a302, 0 0 0 99px red'], ['box-shadow', '99px 5px 0px #46a302'], ['box-shadow', '0px 5px 999px #46a302'], ['box-shadow', 'inset 0px 5px 0px #46a302'], ['opacity', '0'], ['opacity', '0.05'], ['opacity', '2'], ['opacity', 'var(--x)'],
      ['font-weight', 'bold'], ['font-weight', '700;x:y'], ['background-color', 'url(x)'], ['background-color', 'expression(alert(1))'], ['background-color', '</style><script>'], ['color', 'red;x:url(y)'],
      ['transform', 'translate(1mm, 2mm) url(x)'], ['transform', 'rotate(1deg); x'], ['transform', 'translate(1e999mm, 0mm)'], ['transform', 'rotate(1e999deg)'], ['transform', 'translate(1000mm, 0mm)'], ['transform', 'translate(0mm, 501px)'], ['transform', 'rotate(361deg)'], ['transform', 'translate(1mm, 2mm) rotate(1e999deg)'], ['transform', 'translate(99999999999999999999999999999999999999999999999999999999999999999999999999999mm,0mm)x'], ['left', 'calc(1px + 2px)'], ['left', '1e999999px'], ['width', 'url(x)'],
      ['font-family', '"x", url(y)'], ['grid-template-columns', '1fr; x:y'], ['position', 'fixed'], ['__proto__', '1px'], ['background-image', 'none'], ['border', '1px solid red'], ['box-shadow', 5], ['opacity', null]];
    for (const [k, v] of malos) assert.ok(!estiloSeguro(k, v), `${k}: ${v}`);
    /* Lo que se pone en un elemento pasa por la misma puerta, y las propiedades fuera de lista no entran */
    const puesto = {};
    ponerEstilo({ style: { setProperty: (k, v) => { puesto[k] = v; } } }, { 'box-shadow': '0px 5px 0px #46a302', 'border-color': 'url(x)', position: 'fixed', 'font-weight': '700', background: 'red' });
    assert.deepEqual(puesto, { 'box-shadow': '0px 5px 0px #46a302', 'font-weight': '700' });
    ponerEstilo({}, null);
  });
  await ok('el aspecto y el lugar suelto sobreviven a guardar, copiar y pegar, duplicar y a una pagina libre', () => {
    const attrs = { texto: 'Ir', enlace: 'https://fraterni.co/x', fondo: '#58cc02', color: '#ffffff', aspecto: { ...A.conEstilo(null, 'duolingo'), borde: 2, bordeColor: '#112233', linea: 'rayado', opacidad: 80, sombra: { tipo: 'dura', auto: false, color: '#7a1f2b' } }, suelto: { dx: 3, dy: 4, rot: 5 } };
    const n = nodoBoton(attrs);
    /* Pegar: los atributos viajan como JSON dentro del HTML (nodos/boton.js) y se vuelven a limpiar */
    const pegado = nodoBoton(JSON.parse(JSON.stringify(n.attrs)));
    assert.deepEqual(pegado.attrs, n.attrs);
    assert.deepEqual(nodoBoton(pegado.attrs).attrs, n.attrs);
    assert.deepEqual([n.attrs.aspecto.sombra.color, n.attrs.aspecto.linea, n.attrs.suelto.rot], ['#7a1f2b', 'rayado', 5]);
    /* «Pasar a pagina libre»: lleva todo lo del boton, y ahi ya no hay marco */
    const [o] = limpiarObjetos([{ id: 'o-abcd1234', ...B.datosDeBoton(n.attrs), tipo: 'boton', x: 30, y: 45, w: 40, h: 7, rot: 5, tam: '12pt' }]);
    assert.deepEqual(o.aspecto, n.attrs.aspecto);
    assert.equal(o.suelto, undefined);
    const e = OBJETOS.boton.pdf(o);
    assert.ok(e.clase.includes('boton--duo') && e.estilo['box-shadow'] === '0px 5px 0px #7a1f2b' && e.estilo['font-size'] === '12pt');
    assert.equal(e.estilo.transform, 'rotate(5deg)');
    /* Cada campo del boton esta en la lista de atributos del editor: si faltara uno, se perderia en silencio al guardar */
    const fuente = readFileSync(new URL('../src/scripts/portal/panel/dev/taller/nodos/boton.js', import.meta.url), 'utf8');
    for (const k of Object.keys(POR_NODO.get('boton').datos('boton', {}))) assert.ok(new RegExp(`\\b${k}: `).test(fuente), `nodos/boton.js no lista «${k}»`);
  });
}

console.log('varias paginas a la vez');
{
  const { Schema } = await import('@tiptap/pm/model');
  const { EditorState } = await import('@tiptap/pm/state');
  const { history, undo, redo } = await import('@tiptap/pm/history');
  const V = await import('../src/scripts/portal/panel/dev/taller/Varias.js');
  const s = new Schema({ nodes: { doc: { content: 'block+' }, text: { group: 'inline' }, paragraph: { group: 'block', content: 'inline*' },
    paginaLibre: { group: 'block', atom: true, attrs: { nombre: { default: '' }, objetos: { default: [] }, fondo: { default: '' }, papel: { default: '' }, ajuste: { default: 'contener' } } },
    columnas: { group: 'block', content: 'columna+' }, columna: { content: 'block+' } } });
  const P = (n) => s.nodes.paginaLibre.create({ nombre: n, objetos: [{ id: `o${n}` }] }), T = (t) => s.nodes.paragraph.create(null, s.text(t));
  const original = s.nodes.doc.create(null, [T('a'), P('1'), P('2'), T('b'), P('3'), s.nodes.columnas.create(null, [s.nodes.columna.create(null, [P('4')])])]);
  const libres = [];
  original.descendants((x) => { if (x.type.name === 'paginaLibre') libres.push(x); });
  const nombres = (d) => { const o = []; d.descendants((x) => { if (x.type.name === 'paginaLibre') o.push(x.attrs.nombre); }); return o.join(''); };
  const nuevo = () => ({ st: EditorState.create({ doc: original, plugins: [history()] }) });
  const hacer = (c, tr) => { c.st = c.st.apply(tr); };
  const atras = (c) => undo(c.st, (tr) => hacer(c, tr)), adelante = (c) => redo(c.st, (tr) => hacer(c, tr));

  await ok('elegir de la 2 a la 5: solo libres, solo de un capitulo, y avisa si se salia', () => {
    const a = {}, b = {}, lista = [{ vivo: a, nodo: null }, { vivo: a, nodo: 'p1' }, { vivo: a, nodo: null }, { vivo: a, nodo: 'p2' }, { vivo: b, nodo: 'q1' }];
    assert.deepEqual(V.rango(lista, 1, 3), { nodos: ['p1', 'p2'], fuera: false });
    assert.deepEqual(V.rango(lista, 3, 1), { nodos: ['p1', 'p2'], fuera: false });
    assert.deepEqual(V.rango(lista, 1, 4), { nodos: ['p1', 'p2'], fuera: true });
    assert.deepEqual(V.alternar(['p1', 'p2'], 'p1'), ['p2']);
    assert.deepEqual(V.alternar(['p2'], 'p1'), ['p2', 'p1']);
    assert.deepEqual(V.todasDelCapitulo(lista, a), ['p1', 'p2']);
  });
  await ok('borrar tres paginas: un solo Ctrl+Z las devuelve en su orden, y Ctrl+Y las vuelve a quitar', () => {
    const c = nuevo(), tr = V.trBorrar(c.st, [libres[0], libres[2], libres[3]]);
    assert.equal(tr.getMeta(V.META_PAGINA), true);
    hacer(c, tr);
    assert.equal(nombres(c.st.doc), '2');
    assert.ok(atras(c));
    assert.ok(c.st.doc.eq(original));
    adelante(c);
    assert.equal(nombres(c.st.doc), '2');
  });
  await ok('borrar la unica pagina de una columna deja la columna con un parrafo', () => {
    const c = nuevo();
    hacer(c, V.trBorrar(c.st, [libres[3]]));
    c.st.doc.check();
    assert.equal(nombres(c.st.doc), '123');
  });
  await ok('dos borrados seguidos son dos Ctrl+Z', () => {
    const c = nuevo();
    hacer(c, V.trBorrar(c.st, [libres[0]]));
    hacer(c, V.trBorrar(c.st, [libres[1]]));
    assert.equal(nombres(c.st.doc), '34');
    atras(c);
    assert.equal(nombres(c.st.doc), '234');
  });
  await ok('duplicar dos: las copias van juntas tras la ultima, son otras, y un Ctrl+Z las quita', () => {
    const c = nuevo(), r = V.trDuplicar(c.st, [libres[2], libres[0]]);
    hacer(c, r.tr);
    assert.equal(nombres(c.st.doc), '123134');
    assert.equal(V.posicionesDe(c.st.doc, r.copias).length, 2);
    assert.notEqual(r.copias[0].attrs.objetos, libres[0].attrs.objetos);
    atras(c);
    assert.ok(c.st.doc.eq(original));
  });
  await ok('donde cae el bloque: dentro de su capitulo, sobre si mismo es «aqui», y nunca en otro', () => {
    const a = {}, b = {}, L = [{ vivo: a, nodo: null }, { vivo: a, nodo: 'x' }, { vivo: a, nodo: 'y' }, { vivo: a, nodo: 'z' }, { vivo: b, nodo: 'q' }];
    assert.deepEqual(V.destinoDelBloque(L, ['y'], 1), { antes: 1 });
    assert.deepEqual(V.destinoDelBloque(L, ['x', 'y'], 1), { antes: 3 });
    assert.deepEqual(V.destinoDelBloque(L, ['x'], 4), { fin: true });
    assert.equal(V.destinoDelBloque(L, ['x'], 5), null);
    assert.equal(V.destinoDelBloque([{ vivo: b, nodo: 'q' }, ...L], ['x'], 0), null);
    assert.equal(V.destinoDelBloque(L, ['nada'], 1), null);
    /* «que la primera quede en la pagina d» */
    assert.equal(V.antesDelNumero(L, ['z'], 2), 1);
    assert.equal(V.antesDelNumero(L, ['x'], 3), 3);
    assert.equal(V.antesDelNumero(L, ['x'], 99), 5);
  });
  await ok('mover tres al inicio: juntas, en su orden, las mismas, y un Ctrl+Z las regresa', () => {
    const c = nuevo(), tr = V.trMover(c.st, [libres[3], libres[1], libres[2]], 0);
    hacer(c, tr);
    c.st.doc.check();
    assert.equal(nombres(c.st.doc), '2341');
    assert.equal(V.posicionesDe(c.st.doc, [libres[1], libres[2], libres[3]]).length, 3);
    atras(c);
    assert.ok(c.st.doc.eq(original));
  });
  await ok('mover al medio, dentro de una columna y con elegidas sueltas', () => {
    const casos = [
      { elegidas: [0, 2], pos: (d) => V.posicionesDe(d, [libres[3]])[0].pos, da: '2134' },   // dentro de la columna
      { elegidas: [3], pos: (d) => V.posicionesDe(d, [libres[1]])[0].pos, da: '1423' },      // de la columna al medio
      { elegidas: [0, 3], pos: (d) => d.content.size, da: '2314' },                          // sueltas, al final
      { elegidas: [1], pos: (d) => V.posicionesDe(d, [libres[1]])[0].pos, da: '1234' }        // sobre si misma
    ];
    for (const k of casos) {
      const c = nuevo(), tr = V.trMover(c.st, k.elegidas.map((i) => libres[i]), k.pos(c.st.doc));
      hacer(c, tr);
      c.st.doc.check();
      assert.equal(nombres(c.st.doc), k.da);
    }
  });
  await ok('tras deshacer el papel, las mismas paginas siguen elegidas por su lugar', () => {
    const c = nuevo(), elegidas = [libres[1], libres[3]], lugares = V.lugaresDe(c.st.doc, elegidas), cuantas = V.libresDe(c.st.doc).length;
    assert.deepEqual(lugares, [1, 3]);
    const r = V.trPapel(c.st, elegidas, { papel: '#000000' });
    hacer(c, r.tr);
    atras(c);
    assert.equal(V.posicionesDe(c.st.doc, r.nodos).length, 0);
    const otra = V.nodosEnLugares(c.st.doc, lugares, cuantas);
    assert.deepEqual(otra.map((n) => n.attrs.nombre), ['2', '4']);
    assert.equal(V.nodosEnLugares(c.st.doc, lugares, cuantas + 1), null);
  });
  await ok('el papel de todas, menos las de PDF; el ajuste solo a las de PDF; un Ctrl+Z', () => {
    const pdf = s.nodes.paginaLibre.create({ nombre: 'P', fondo: 'taller/a/pdf/1.webp' });
    const d = s.nodes.doc.create(null, [P('1'), pdf, P('2')]);
    const c = { st: EditorState.create({ doc: d, plugins: [history()] }) }, todas = [d.child(0), d.child(1), d.child(2)];
    assert.deepEqual(V.resumenDe(todas), { n: 3, pdf: 1, hojas: 2, papel: '', ajuste: 'contener' });
    const r = V.trPapel(c.st, todas, { papel: '#F4EBDD' });
    hacer(c, r.tr);
    assert.equal(r.saltadas, 1);
    assert.deepEqual(r.nodos.map((n) => n.attrs.papel), ['#F4EBDD', '', '#F4EBDD']);
    assert.equal(V.resumenDe(r.nodos).papel, '#F4EBDD');
    const r2 = V.trPapel(c.st, r.nodos, { ajuste: 'cubrir' });
    hacer(c, r2.tr);
    assert.deepEqual(r2.nodos.map((n) => n.attrs.ajuste), ['contener', 'cubrir', 'contener']);
    atras(c); atras(c);
    assert.ok(c.st.doc.eq(d));
  });
  await ok('nada elegido que siga en el capitulo: no se hace nada', () => {
    const c = nuevo();
    assert.equal(V.trBorrar(c.st, [P('x')]), null);
    assert.equal(V.trDuplicar(c.st, []), null);
  });
}

console.log('los pliegos de ver como libro');
{
  const P = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  const lista = (n) => { const l = []; for (let i = n > 0 ? 0 : null; i != null; i = P.pliegoVecino(i, n, 1)) l.push(P.paginasDe(i, n)); return l; };
  await ok('la portada va sola; luego de dos en dos', () => {
    assert.deepEqual(lista(5), [[0], [1, 2], [3, 4]]);
    assert.deepEqual(lista(1), [[0]]);
  });
  await ok('con paginas pares la contratapa va sola al final', () => {
    assert.deepEqual(lista(4), [[0], [1, 2], [3]]);
    assert.deepEqual(lista(2), [[0], [1]]);
  });
  await ok('sin paginas no hay pliegos', () => {
    assert.deepEqual(lista(0), []);
    assert.equal(P.totalPliegos(0), 0);
    assert.deepEqual([...P.ventana(0, 0)], []);
  });
  await ok('cada pagina cae en el pliego que la trae, par o impar', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 40, 41]) {
      for (let p = 0; p < n; p++) assert.ok(P.paginasDe(P.pliegoDe(p, n), n).includes(p), `n=${n} p=${p}`);
    }
  });
  await ok('adelante y atras son inversos; en los extremos no hay vecino', () => {
    for (const n of [1, 2, 3, 4, 5, 8, 9]) {
      const l = lista(n);
      assert.equal(P.totalPliegos(n), l.length);
      for (let i = 0; i < l.length; i++) {
        const a = P.pliegoDe(l[i][0], n), s = P.pliegoVecino(a, n, 1);
        if (i < l.length - 1) assert.equal(P.pliegoVecino(s, n, -1), a);
        else assert.equal(s, null);
      }
      assert.equal(P.pliegoVecino(0, n, -1), null);
    }
  });
  await ok('la ventana de un libro de 300 paginas dibuja pocas', () => {
    assert.ok(P.ventana(P.pliegoDe(150, 300), 300).size <= 6);
    assert.ok(P.ventana([P.pliegoDe(150, 300), P.pliegoDe(152, 300)], 300).size <= 8);
    assert.deepEqual([...P.ventana(0, 300)].sort((a, b) => a - b), [0, 1, 2]);
  });
  await ok('la ventana no se sale del libro', () => {
    for (const n of [1, 2, 3, 7]) for (const x of P.ventana(0, n, 4)) assert.ok(x >= 0 && x < n);
    assert.deepEqual([...P.ventana(P.pliegoDe(6, 7), 7)].sort((a, b) => a - b), [3, 4, 5, 6]);
  });
  await ok('el lomo y el canto son numeros pequenos y finitos', () => {
    for (const n of [0, 1, 40, 5000]) {
      const l = P.lomoDe(n, 400), c = P.cantoDe(n, Math.max(n, 1), 400);
      assert.ok(Number.isFinite(l) && l >= 0 && l <= 64, `lomo ${l}`);
      assert.ok(Number.isFinite(c) && c >= 0 && c <= 9, `canto ${c}`);
    }
    assert.equal(P.lomoDe(NaN, 400), 0);
    assert.equal(P.cantoDe(3, 10, -5), 0);
  });
  await ok('un libro de una sola pagina nunca da un pliego negativo', () => {
    assert.equal(P.pliegoDe(5, 1), 0);
    assert.equal(P.pliegoDe(1, 1), 0);
    assert.equal(P.pliegoDe(2, 3), 1);
  });
  await ok('cerrado mira a un lado; abierto, al centro', () => {
    assert.equal(P.ladoDe(0, 5), 'r');
    assert.equal(P.ladoDe(1, 5), 'c');
    assert.equal(P.ladoDe(3, 4), 'l');
  });
}

console.log('el contenido despues de cualquier hoja');
{
  const caps = [{ id: 'a1', doc: { type: 'doc', content: [] } }, { id: 'b2', doc: { type: 'doc', content: [] } }, { id: 'c3', doc: { type: 'doc', content: [] } }];
  await ok('«al final» pone el contenido despues del ultimo capitulo', () => {
    assert.equal(I.lugarDelIndice(caps, { antesDe: I.AL_FINAL }, false), 3);
    assert.equal(I.lugarDelIndice(caps, { antesDe: 'b2' }, false), 1);
    assert.equal(I.lugarDelIndice(caps, { antesDe: 'no-existe' }, false), 0);
  });
  await ok('con portada de un solo capitulo, «al final» tambien cae despues de ella', () => {
    assert.equal(I.lugarDelIndice(caps.slice(0, 1), { antesDe: I.AL_FINAL }, true), 1);
    assert.equal(I.lugarDelIndice(caps, { antesDe: I.AL_FINAL }, true), 3);
    assert.equal(I.lugarDelIndice([], { antesDe: I.AL_FINAL }, false), 0);
  });
  await ok('el libro guarda y relee «al final»', () => {
    const c = new ConfigPagina({ indice: { ver: true, antesDe: I.AL_FINAL } });
    assert.equal(c.indice.antesDe, 'fin');
    assert.equal(new ConfigPagina(c.aDatos()).indice.antesDe, 'fin');
  });
}

console.log('papeles, palabra propia, subetapa y encabezado');
{
  const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
  const { propiosDe, propiosAGuardar } = await import('../src/scripts/contenido/taller/TextoLibro.js');
  const C = await import('../src/scripts/contenido/taller/CabezaLibro.js');
  const sub = (texto) => ({ type: 'subetapa', attrs: { texto } });
  const cap = (titulo, extra = {}, ...bloques) => ({ id: `c-${titulo}`, titulo, contenido: { ...extra, doc: { type: 'doc', content: bloques.length ? bloques : [parrafo(titulo)] } } });
  await ok('papeles: no cuentan, el Capítulo 1 es el primero de verdad, y el rotulo es el nombre del papel', () => {
    const cs = capitulosParaIndice([cap('Intro', { rol: 'introduccion' }), cap('Uno'), cap('Dos'), cap('Fin', { rol: 'custom', rolTexto: ' Mi  cierre ' })]);
    const r = I.rotulosDe(cs, { rotulo: { ver: true } });
    assert.deepEqual(r.map((x) => x.rotulo), ['Introducción', 'Capítulo 1', 'Capítulo 2', 'Mi cierre']);
    assert.deepEqual(r.map((x) => x.numero), [0, 1, 2, 0]);
    assert.deepEqual(r.map((x) => x.rol), ['Introducción', '', '', 'Mi cierre']);
    /* Sin rotulos: ninguno, pero el papel se sabe (miniaturas y encabezado) */
    assert.deepEqual(I.rotulosDe(cs, {}).map((x) => `${x.rotulo}|${x.rol}`), ['|Introducción', '|', '|', '|Mi cierre']);
    /* En ingles, los nombres de siempre en ingles; un papel inventado no es papel */
    assert.equal(I.rotulosDe(cs, { rotulo: { ver: true }, idioma: 'en' })[0].rotulo, 'Introduction');
    assert.equal(I.nombreDeRol('hackeo', ''), '');
    assert.equal(I.nombreDeRol('custom', '  '), '');
    assert.equal(I.nombreDeRol('__proto__', 'x'), '');
    /* La portada y un capitulo oculto no llevan papel en su rotulo */
    assert.equal(I.rotulosDe(cs, { rotulo: { ver: true }, portada: true })[0].rotulo, '');
  });
  await ok('palabra propia: cuenta aparte por palabra; sin ella, la del libro; los papeles no entran', () => {
    const cs = capitulosParaIndice([cap('A'), cap('B', { palabra: 'Etapa' }), cap('C'), cap('D', { palabra: 'etapa' }), cap('E', { palabra: 'Capítulo' }), cap('F', { rol: 'prefacio', palabra: 'Etapa' })]);
    const r = I.rotulosDe(cs, { rotulo: { ver: true } });
    assert.deepEqual(r.map((x) => x.rotulo), ['Capítulo 1', 'Etapa 1', 'Capítulo 2', 'Etapa 2', 'Capítulo 3', 'Prefacio']);
    assert.deepEqual(I.rotulosDe(cs, { rotulo: { ver: true, cifras: 'romano', palabra: 'Parte' } }).map((x) => x.rotulo), ['Parte I', 'Etapa I', 'Parte II', 'Etapa II', 'Capítulo I', 'Prefacio']);
    /* Con los rotulos apagados no hay palabra que mostrar */
    assert.deepEqual(I.rotulosDe(cs, {}).map((x) => x.rotulo), ['', '', '', '', '', '']);
    assert.equal(propiosDe({ palabra: `  Et​apa ${'x'.repeat(50)}` }).palabra.length, I.PALABRA_MAX);
  });
  await ok('lo propio del capitulo: papel y palabra se guardan, se releen y lo raro no pasa', () => {
    assert.deepEqual(propiosAGuardar({ rol: 'introduccion', palabra: 'Etapa' }), { rol: 'introduccion', palabra: 'Etapa' });
    assert.deepEqual(propiosAGuardar({ rol: 'custom', rolTexto: 'Mi papel' }), { rol: 'custom', rolTexto: 'Mi papel' });
    assert.deepEqual(propiosAGuardar({ rol: 'custom', rolTexto: '' }), {}, 'otro sin texto no es papel');
    assert.deepEqual(propiosAGuardar({ rol: 'introduccion', rolTexto: 'sobra' }), { rol: 'introduccion' });
    assert.deepEqual(propiosAGuardar({ rol: 'x"><script>', palabra: 5 }), {});
    assert.deepEqual(propiosAGuardar({ titulo: '', enIndice: true, numerar: true, rol: '', rolTexto: '', palabra: '' }), {}, 'lo de siempre no se guarda');
    const limpio = limpiarContenido({ rol: 'conclusion', palabra: 'Etapa', doc: { type: 'doc', content: [parrafo('a')] } }).contenido;
    assert.equal(limpio.rol, 'conclusion');
    assert.equal(limpio.palabra, 'Etapa');
    assert.ok(!('rolTexto' in limpio));
    assert.deepEqual(propiosDe(limpio), { titulo: '', enIndice: true, numerar: true, rol: 'conclusion', rolTexto: '', palabra: 'Etapa' });
    assert.ok(!('rol' in limpiarContenido({ rol: 'malo', doc: { type: 'doc', content: [] } }).contenido));
    /* Los capitulos para el contenido los traen */
    const [c] = capitulosParaIndice([cap('X', { rol: 'apendice', palabra: 'Etapa' })]);
    assert.deepEqual([c.rol, c.palabra, c.titulo, c.tituloPropio], ['apendice', 'Etapa', 'X', '']);
  });
  await ok('el contenido: con «verRol» el papel va delante, aunque los rotulos esten apagados; las seis plantillas se arman', () => {
    const cs = capitulosParaIndice([cap('Hola', { rol: 'introduccion' }), cap('Uno'), cap('Sin nombre', { rol: 'referencias', titulo: '' })]);
    const sin = I.entradasDe(cs, { subtemas: false });
    assert.ok(sin.every((f) => !f.rotulo), 'apagado por omision: el contenido de siempre');
    const con = I.entradasDe(cs, { subtemas: false, verRol: true });
    assert.deepEqual(con.map((f) => `${f.rotulo || ''}|${f.titulo}`), ['Introducción|Hola', '|Uno', 'Referencias|Sin nombre']);
    assert.ok(!('orden' in con[0]), 'un papel no lleva numero');
    for (const v of I.PLANTILLAS) {
      const [nav] = I.hojasDeIndice(con, {}, [con.length], { plantilla: v, orden: v === 'tabla' || v === 'linea' });
      nav.hijos.forEach(permitido);
      const fila = nav.hijos.find((x) => JSON.stringify(x).includes('Hola'));
      assert.ok(JSON.stringify(fila).includes('indice__rotulo'), `${v}: el papel va en su trozo`);
      assert.ok(JSON.stringify(fila).includes('indice__nombre'), `${v}: y el nombre en el suyo`);
    }
    assert.equal(new ConfigPagina({ indice: { verRol: 'si' } }).indice.verRol, false);
    assert.equal(new ConfigPagina({ indice: { verRol: true } }).indice.verRol, true);
    assert.equal(new ConfigPagina(new ConfigPagina({ indice: { verRol: true } }).aDatos()).indice.verRol, true);
  });
  await ok('encabezado: el texto junta solo las partes encendidas, sin repetir ni pasarse', () => {
    const cs = capitulosParaIndice([cap('Intro', { rol: 'introduccion', titulo: 'Intro' }), cap('El desierto'), cap('', { enIndice: false, titulo: '' }, sub('Quiz'), parrafo('x'))]);
    const ctx = C.contextosDeCabeza(cs, { rotulo: { ver: true } });
    const todo = { rotulo: true, nombre: true, rol: true, subetapa: true };
    assert.equal(C.textoDeCabeza(ctx[1], '', { rotulo: true, nombre: true }), 'Capítulo 1 · El desierto');
    assert.equal(C.textoDeCabeza(ctx[1], 'Actividades', todo), 'Capítulo 1 · El desierto · Actividades');
    /* El rotulo de un papel es su nombre: no se dice dos veces. Y el nombre igual al papel tampoco. */
    assert.equal(C.textoDeCabeza(ctx[0], '', todo), 'Introducción · Intro');
    assert.equal(C.textoDeCabeza({ rotulo: '', nombre: 'Introducción', rol: 'Introducción' }, '', todo), 'Introducción');
    assert.equal(C.textoDeCabeza(ctx[1], 'Actividades', { rotulo: false, nombre: false, rol: false, subetapa: false }), '');
    assert.equal(C.textoDeCabeza(ctx[1], '', { nombre: true, subetapa: true }), 'El desierto');
    /* Sin rotulos en el libro: la parte del rotulo simplemente no esta */
    assert.equal(C.textoDeCabeza(C.contextosDeCabeza(cs, {})[1], '', todo), 'El desierto');
    /* El capitulo oculto y sin nombre hereda nombre, rotulo y papel del de antes (y su ultima subetapa) */
    assert.deepEqual([ctx[2].rotulo, ctx[2].nombre, ctx[2].rol, ctx[2].inicial, ctx[2].final], ['Capítulo 1', 'El desierto', '', '', 'Quiz']);
    assert.equal(C.textoDeCabeza(ctx[2], ctx[2].inicial, todo), 'Capítulo 1 · El desierto');
    /* Pero si tiene nombre, es suyo; y tras la portada no hereda nada */
    const nombrado = C.contextosDeCabeza(capitulosParaIndice([cap('A'), cap('Oculto', { enIndice: false, titulo: 'Oculto' })]), { rotulo: { ver: true } });
    assert.equal(nombrado[1].nombre, 'Oculto');
    /* Un titulo dentro de la cola oculta no le da nombre: sigue siendo el capitulo de antes */
    const conTitulo = C.contextosDeCabeza(capitulosParaIndice([cap('Uno'), cap('Seccion 2', { enIndice: false })]), { rotulo: { ver: true } });
    assert.equal(conTitulo[1].nombre, 'Uno');
    const trasPortada = C.contextosDeCabeza(capitulosParaIndice([cap('Portada'), cap('', { enIndice: false, titulo: '' })]), { rotulo: { ver: true }, portada: true });
    assert.equal(trasPortada[1].nombre, '');
    /* Largo: se corta con puntos suspensivos, sin medio emoji */
    const largo = C.textoDeCabeza({ nombre: 'a'.repeat(200) }, '', { nombre: true });
    assert.equal(largo.length, C.CABEZA_MAX);
    assert.ok(largo.endsWith('…'));
    assert.ok(!/[\uD800-\uDBFF]…$/.test(C.textoDeCabeza({ nombre: `${'a'.repeat(C.CABEZA_MAX - 2)}😀😀` }, '', { nombre: true })));
    /* Las subetapas de un capitulo se leen del JSON y del nodo vivo */
    assert.deepEqual(C.subetapasDe({ type: 'doc', content: [parrafo('a'), sub('Quiz'), sub(' Proyecto  ')] }), ['Quiz', 'Proyecto']);
    assert.deepEqual(C.subetapasDe({ type: 'doc', content: [{ type: 'columnas', content: [sub('Dentro')] }] }), [], 'solo las de arriba');
  });
  await ok('encabezado: el texto va a CSS escapado, sin url( ni @import ni comillas sueltas', () => {
    const feo = 'He said "hi" \\ url(http://x) @import \n y</style>';
    const css = C.cadenaCss(feo);
    assert.ok(css.startsWith('"') && css.endsWith('"'));
    assert.ok(!/url\s*\(|@import/i.test(css), css);
    assert.ok(!css.slice(1, -1).includes('"') || /\\22 /.test(css));
    assert.ok(!/\n/.test(css), 'sin saltos de linea');
    assert.ok(css.includes('\\22 hi\\22 '), css);
    assert.ok(css.includes('\\5c '), 'la barra se escapa');
    assert.equal(C.cadenaCss('Capítulo 2 · Él'), '"Capítulo 2 · Él"');
  });
  await ok('ConfigPagina.cabeza: apagado por omision, topes en sus bordes, y viaja con el libro', () => {
    const c = new ConfigPagina({});
    assert.deepEqual(c.cabeza, { ver: false, partes: { rotulo: true, nombre: true, rol: false, subetapa: false }, distanciaMm: 10, tamanoPt: 9, lados: C.lugaresDeCombinacion('solo-capitulo') });
    assert.equal(c.autor, '');
    const raro = new ConfigPagina({ cabeza: { ver: 'si', partes: { rol: 1, nombre: 0 }, distanciaMm: 999, tamanoPt: -3 } }).cabeza;
    assert.deepEqual([raro.ver, raro.partes.rol, raro.partes.nombre, raro.distanciaMm, raro.tamanoPt], [false, false, true, 30, 6]);
    assert.deepEqual([new ConfigPagina({ cabeza: { distanciaMm: 0, tamanoPt: 99 } }).cabeza.distanciaMm, new ConfigPagina({ cabeza: { distanciaMm: 0, tamanoPt: 99 } }).cabeza.tamanoPt], [4, 14]);
    assert.deepEqual([new ConfigPagina({ cabeza: { distanciaMm: 'x', tamanoPt: NaN } }).cabeza.distanciaMm, new ConfigPagina({ cabeza: { distanciaMm: undefined } }).cabeza.tamanoPt], [10, 9]);
    const guardado = new ConfigPagina({ cabeza: { ver: true, partes: { rol: true, subetapa: true, rotulo: false }, distanciaMm: 8.5, tamanoPt: 11 } });
    assert.deepEqual(new ConfigPagina(guardado.aDatos()).cabeza, guardado.cabeza);
    /* El margen de arriba que no alcanza solo se avisa: 10 mm + un renglon de 9 pt no caben en 12 mm */
    assert.equal(new ConfigPagina({ cabeza: { ver: true }, margenes: { sup: 12 } }).cabezaApretada(), true);
    assert.equal(new ConfigPagina({ cabeza: { ver: true }, margenes: { sup: 20 } }).cabezaApretada(), false);
    assert.equal(new ConfigPagina({ cabeza: { ver: false }, margenes: { sup: 1 } }).cabezaApretada(), false);
    assert.equal(new ConfigPagina({ cabeza: { ver: true }, margenes: { sup: 12 } }).margenes.sup, 12, 'los margenes no se tocan solos');
  });
  await ok('encabezado izquierda/derecha: un libro de antes queda en «Solo capitulo» y se ve igual; las combinaciones de partida', () => {
    /* Sin `lados` (guardado antes): el capitulo al centro de las dos, sin negrita; el selector lo llama «solo-capitulo» */
    const viejo = new ConfigPagina({ cabeza: { ver: true, partes: { rotulo: true, nombre: true } } });
    assert.deepEqual(viejo.cabeza.lados, C.lugaresDeCombinacion('solo-capitulo'));
    assert.equal(C.combinacionDe(viejo.cabeza.lados), 'solo-capitulo');
    for (const malo of [null, 7, 'x', [], [1, 2]]) assert.equal(C.combinacionDe(new ConfigPagina({ cabeza: { lados: malo } }).cabeza.lados), 'solo-capitulo', `lados ${JSON.stringify(malo)}`);
    const cs = capitulosParaIndice([cap('Intro', { rol: 'introduccion' }), cap('El desierto')]);
    const ctx = C.contextosDeCabeza(cs, { rotulo: { ver: true } });
    const datos = { titulo: 'Mi libro', autor: 'Ana Pérez' }, texto = (pag, id = 'solo-capitulo', sub = '') => C.lugaresDeCabeza(ctx[1], sub, { partes: { rotulo: true, nombre: true }, lados: C.lugaresDeCombinacion(id) }, datos, pag).map((x) => [x.lugar, x.texto || (x.numero ? '#' : ''), x.negrita]);
    /* Lo de siempre: el mismo texto que textoDeCabeza, al centro, en las dos hojas */
    assert.deepEqual(texto('izquierda'), [['centro', 'Capítulo 1 · El desierto', false]]);
    assert.deepEqual(texto('derecha'), texto('izquierda'));
    assert.equal(texto('derecha')[0][1], C.textoDeCabeza(ctx[1], '', { rotulo: true, nombre: true }));
    /* Clasico: izquierda = autor en el borde izquierdo y libro en el derecho; derecha = el capitulo */
    assert.deepEqual(texto('izquierda', 'clasico'), [['izq', 'Ana Pérez', false], ['der', 'Mi libro', false]]);
    assert.deepEqual(texto('derecha', 'clasico'), [['centro', 'Capítulo 1 · El desierto', false]]);
    assert.deepEqual(texto('izquierda', 'libro-autor'), [['izq', 'Ana Pérez', false], ['der', 'Mi libro', false]]);
    assert.deepEqual(texto('derecha', 'libro-autor'), texto('izquierda', 'libro-autor'));
    assert.deepEqual([texto('izquierda', 'ninguno'), texto('derecha', 'ninguno')], [[], []]);
    for (const id of C.COMBINACIONES) assert.equal(C.combinacionDe(C.lugaresDeCombinacion(id)), id);
    /* Un autor vacio no deja un lugar vacio; la pagina 1 es derecha */
    assert.deepEqual(C.lugaresDeCabeza(ctx[1], '', { partes: {}, lados: C.lugaresDeCombinacion('clasico') }, { titulo: 'L', autor: '' }, 'izquierda').map((x) => x.lugar), ['der']);
    assert.deepEqual([1, 2, 3, 4, 0, -1].map(C.paginaDeNumero), ['derecha', 'izquierda', 'derecha', 'izquierda', 'izquierda', 'derecha']);
    /* La seccion y el numero de pagina */
    const mixto = { partes: { nombre: true }, lados: { izquierda: { izq: { que: 'numero', negrita: true }, centro: { que: 'seccion' }, der: { que: 'nada' } }, derecha: {} } };
    assert.deepEqual(C.lugaresDeCabeza(ctx[1], 'Actividades', mixto, datos, 'izquierda'), [{ lugar: 'izq', texto: '', numero: true, negrita: true }, { lugar: 'centro', texto: 'Actividades', numero: false, negrita: false }]);
    assert.deepEqual(C.lugaresDeCabeza(ctx[1], '', mixto, datos, 'izquierda').map((x) => x.lugar), ['izq'], 'sin seccion no hay texto en su lugar');
    /* Cambiar un lugar a mano: ya no es ninguna de las de partida */
    const cambiada = C.lugaresDeCombinacion('clasico'); cambiada.derecha.centro.negrita = true;
    assert.equal(C.combinacionDe(cambiada), 'personalizado');
    const propio = C.lugaresDeCombinacion('ninguno'); propio.izquierda.izq = { que: 'texto', negrita: false, texto: 'Hola' };
    assert.equal(C.combinacionDe(propio), 'personalizado');
    /* La negrita de un lugar vacio no cuenta */
    const nada = C.lugaresDeCombinacion('ninguno'); nada.derecha.der.negrita = true;
    assert.equal(C.combinacionDe(nada), 'ninguno');
  });
  await ok('encabezado izquierda/derecha: listas blancas, topes y textos hostiles', () => {
    const lados = new ConfigPagina({ cabeza: { lados: {
      izquierda: { izq: { que: 'autor', negrita: 'si' }, centro: { que: '__proto__', negrita: true }, der: { que: 'constructor' }, extra: { que: 'libro' } },
      derecha: { izq: { que: 'texto', negrita: true, texto: `  A‮B\u0000\n${'x'.repeat(100)}` }, centro: 5, der: { que: 'numero', negrita: true, texto: 'no va' } }
    } } }).cabeza.lados;
    assert.deepEqual(Object.keys(lados), ['izquierda', 'derecha']);
    assert.deepEqual(Object.keys(lados.izquierda), ['izq', 'centro', 'der'], 'solo los tres lugares');
    assert.deepEqual(lados.izquierda.izq, { que: 'autor', negrita: false, texto: '' }, 'la negrita solo vale con true');
    assert.deepEqual([lados.izquierda.centro.que, lados.izquierda.der.que, lados.derecha.centro.que], ['nada', 'nada', 'nada']);
    assert.equal(lados.izquierda.centro.negrita, false, 'un lugar sin nada no guarda negrita');
    assert.equal(lados.derecha.izq.texto.length, C.TEXTO_PROPIO_MAX);
    assert.ok(/^ABx{58}$/.test(lados.derecha.izq.texto), 'sin controles ni direccionales, y a 60');
    assert.ok(!/[\u0000-\u001F‪-‮]/.test(lados.derecha.izq.texto));
    assert.deepEqual(lados.derecha.der, { que: 'numero', negrita: true, texto: 'no va' }, 'el texto escrito se conserva por si vuelve a «Texto propio», pero no se muestra');
    assert.deepEqual(C.lugaresDeCabeza({}, '', { partes: {}, lados }, {}, 'derecha').filter((x) => x.lugar === 'der'), [{ lugar: 'der', texto: '', numero: true, negrita: true }]);
    /* El autor: una linea, sin direccionales, 80 como mucho, sin medio emoji */
    assert.equal(new ConfigPagina({ autor: 'x'.repeat(300) }).autor.length, C.AUTOR_MAX);
    assert.equal(new ConfigPagina({ autor: `  Ana‮\n\u0000 Pérez  ` }).autor, 'Ana Pérez');
    assert.ok(!/[\uD800-\uDBFF]$/.test(new ConfigPagina({ autor: `${'a'.repeat(79)}😀` }).autor));
    for (const raro of [7, null, {}, ['x']]) assert.equal(new ConfigPagina({ autor: raro }).autor, '');
    /* Va y viene con el libro, sin cambiar */
    const c = new ConfigPagina({ autor: 'Ana', cabeza: { ver: true, lados: lados } });
    assert.deepEqual(new ConfigPagina(c.aDatos()).cabeza, c.cabeza);
    assert.equal(new ConfigPagina(c.aDatos()).autor, 'Ana');
    c.aDatos().cabeza.lados.derecha.izq.texto = 'otro';
    assert.equal(c.cabeza.lados.derecha.izq.texto.length, C.TEXTO_PROPIO_MAX, 'aDatos entrega copias');
    /* Caben en los 8000 bytes de `pagina` aun llenos de texto de 3 bytes por letra */
    const lleno = { que: 'texto', negrita: true, texto: '€'.repeat(60) };
    const peor = new ConfigPagina({ autor: '€'.repeat(80), cabeza: { ver: true, lados: { izquierda: { izq: lleno, centro: lleno, der: lleno }, derecha: { izq: lleno, centro: lleno, der: lleno } } } });
    assert.ok(Buffer.byteLength(JSON.stringify({ lados: peor.cabeza.lados, autor: peor.autor })) < 1800, 'el encabezado nuevo pesa poco');
  });
  await ok('hoja de impresion con encabezado izquierda/derecha: @page :left y :right, negrita, numero, textos hostiles', () => {
    const libro = (pagina, ...caps) => aHoja(new Obra({ titulo: 'Mi "libro"', pagina }).aDatos(), caps);
    const c1 = cap('Uno'), lados = C.lugaresDeCombinacion('clasico');
    /* Las dos hojas iguales: una sola regla, como siempre (los libros de antes no cambian) */
    const igual = libro({ cabeza: { ver: true } }, c1);
    assert.match(igual.css, /@page cab-1 \{ @top-center \{ content: "Uno";/);
    assert.ok(!/@page cab-1:(left|right)/.test(igual.css));
    assert.ok(!/@top-(left|right)/.test(igual.css));
    /* Clasico: la izquierda con autor y libro en sus bordes, la derecha con el capitulo */
    const cl = libro({ autor: 'Ana', cabeza: { ver: true, lados } }, c1);
    assert.match(cl.css, /@page cab-1:left \{ @top-left \{ content: "Ana";[^}]*text-align: left;[^}]*\} @top-right \{ content: "Mi \\22 libro\\22 ";[^}]*text-align: right;/);
    assert.match(cl.css, /@page cab-1:right \{ @top-center \{ content: "Uno";[^}]*text-align: center;/);
    assert.ok(!/font-weight/.test(cl.css.replace(/\.libro[^]*$/, '')), 'sin negrita pedida no hay font-weight en el encabezado');
    assert.match(cl.css, /\.capitulo\.cab-1, \.cabeza-parte\.cab-1 \{ page: cab-1; \}/);
    /* Negrita, numero de pagina y seccion */
    const nb = C.lugaresDeCombinacion('ninguno');
    nb.izquierda.izq = { que: 'numero', negrita: true, texto: '' }; nb.derecha.der = { que: 'capitulo', negrita: true, texto: '' };
    const num = libro({ cabeza: { ver: true, lados: nb } }, c1);
    assert.match(num.css, /@page cab-1:left \{ @top-left \{ content: counter\(page\);[^}]*font-weight: 700; \} \}/);
    assert.match(num.css, /@page cab-1:right \{ @top-right \{ content: "Uno";[^}]*font-weight: 700; \} \}/);
    /* Un texto cambia por capitulo: una pagina con nombre por cada texto distinto, tambien a izquierda y derecha */
    const dos = libro({ autor: 'Ana', cabeza: { ver: true, lados } }, cap('Uno'), cap('Dos'));
    assert.match(dos.css, /@page cab-1:right \{ @top-center \{ content: "Uno"/);
    assert.match(dos.css, /@page cab-2:right \{ @top-center \{ content: "Dos"/);
    assert.match(dos.css, /@page cab-2:left \{ @top-left/);
    /* Hostil: ni url( ni @import ni cierre de estilo ni saltos ni controles en la hoja */
    const feo = 'x"y\\z url(http://a) @import </style>\nq';
    const h = C.lugaresDeCombinacion('ninguno');
    h.izquierda.izq = { que: 'texto', negrita: false, texto: feo }; h.izquierda.centro = { que: 'autor', negrita: false, texto: '' }; h.derecha.der = { que: 'libro', negrita: false, texto: '' };
    const hostil = libro({ autor: feo, cabeza: { ver: true, lados: h } }, cap(feo));
    const cabezas = hostil.css.split('\n').filter((l) => /@top-|@page cab-/.test(l)).join('\n');
    assert.ok(cabezas.includes('@top-left') && cabezas.includes('@top-center') && cabezas.includes('@top-right'));
    assert.ok(!/url\s*\(|@import|<\/style|[\u0000-\u0008\u000B-\u001F]/i.test(cabezas), cabezas);
    assert.ok(![0x2028, 0x2029].some((k) => cabezas.includes(String.fromCharCode(k))), 'sin separadores de linea');
    assert.ok(!/@page[^{]*\{[^}]*\{[^}]*"[^"]*\n/.test(cabezas), 'sin saltos de linea dentro de una cadena');
    /* Sin encabezado, nada de esto aparece */
    assert.ok(!/@top-|cab-/.test(libro({ autor: 'Ana', cabeza: { ver: false, lados } }, c1).css));
    /* La portada sigue sin encabezado */
    const pdf = cap('P', {}, { type: 'paginaLibre', attrs: { objetos: [] } });
    const conPortada = libro({ portada: 'si', cabeza: { ver: true, lados } }, pdf, c1);
    assert.equal(conPortada.nodos[0].hijos[0].clase, 'capitulo capitulo--portada');
  });
  await ok('encabezado: el reparto del ancho es fijo (uno = todo, dos = mitades, con centro = tercios) y va igual al PDF', () => {
    const l = (...ls) => ls.map((lugar) => ({ lugar, texto: 'x', numero: false, negrita: false }));
    const r = (...ls) => C.repartirCabeza(l(...ls), 300).map((s) => [s.lugar, s.x, s.ancho]);
    assert.deepEqual(r('centro'), [['centro', 0, 300]]);
    assert.deepEqual(r('izq'), [['izq', 0, 300]]);
    assert.deepEqual(r('der'), [['der', 0, 300]]);
    assert.deepEqual(r('izq', 'der'), [['izq', 0, 150], ['der', 150, 150]]);
    assert.deepEqual(r('izq', 'centro'), [['izq', 0, 100], ['centro', 100, 100]]);
    assert.deepEqual(r('centro', 'der'), [['centro', 100, 100], ['der', 200, 100]]);
    assert.deepEqual(r('izq', 'centro', 'der'), [['izq', 0, 100], ['centro', 100, 100], ['der', 200, 100]]);
    assert.deepEqual(C.repartirCabeza([], 300), []);
    /* En la hoja de impresion: el ancho de la caja de texto (423 px en A5), sin tocar el resto de la regla */
    const libro = (pagina, ...caps) => aHoja(new Obra({ titulo: 'T', pagina }).aDatos(), caps);
    const cl = libro({ autor: 'Ana', cabeza: { ver: true, lados: C.lugaresDeCombinacion('clasico') } }, cap('Uno'));
    assert.match(cl.css, /@top-left \{ content: "Ana";[^}]*padding-top: 37\.8px; width: 211\.5px; white-space: nowrap;/);
    assert.match(cl.css, /@top-right \{ content: "T";[^}]*width: 211\.5px;/);
    assert.match(cl.css, /@page cab-1:right \{ @top-center \{ content: "Uno";[^}]*width: 423px;/);
  });
  await ok('subetapa: nombre limpio, nunca dentro de columnas, y sale como franja', () => {
    const t = POR_NODO.get('subetapa');
    assert.equal(t.datos('subetapa', { texto: `  Acti‮vidades ${'x'.repeat(80)}` }).texto.length, 40);
    assert.deepEqual(t.datos('subetapa', { texto: { x: 1 }, onclick: 'x' }), { texto: '' });
    const lim = limpiarContenido(doc(sub('Quiz'), { type: 'columnas', attrs: { anchos: [1, 1] }, content: [{ type: 'columna', content: [sub('Dentro')] }, { type: 'columna', content: [parrafo('b')] }] }));
    assert.equal(lim.contenido.doc.content[0].type, 'subetapa');
    assert.ok(!JSON.stringify(lim.contenido.doc.content[1]).includes('subetapa'), 'dentro de columnas es texto');
    assert.ok(JSON.stringify(lim.contenido.doc.content[1]).includes('Dentro'), 'y no pierde su palabra');
    const [franja] = aNodos(doc(sub('Quiz')), 'pdf');
    assert.deepEqual([franja.tag, franja.clase, franja.hijos], ['div', 'subetapa', [{ texto: 'Quiz' }]]);
    permitido(franja);
    assert.match(cssLibro({}), /\.libro \.subetapa \{/);
    assert.ok(!/url\(|@import/i.test(cssLibro({})));
  });
  await ok('hoja de impresion con encabezado: una pagina con nombre por texto, la subetapa abre hoja, la portada y los libros viejos no cambian', () => {
    const libro = (pagina, ...caps) => aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), caps);
    const caps = [cap('Intro', { rol: 'introduccion' }, parrafo('a'), sub('Actividades'), parrafo('b')), cap('Dos'), cap('', { enIndice: false, titulo: '' })];
    /* Apagado: ni una linea del encabezado en el estilo, ni una parte envuelta; la subetapa solo abre hoja */
    const viejo = libro({ rotulo: { ver: true } }, ...caps);
    assert.ok(!/@top-|cab-|cabeza/.test(viejo.css), 'sin encabezado, el estilo no cambia');
    assert.ok(!JSON.stringify(viejo.nodos).includes('cabeza-parte'));
    assert.match(viejo.css, /\.subetapa \{ break-before: column; \}/, 'la subetapa abre hoja: corta la columna, igual que en la mesa');
    /* Encendido */
    const nuevo = libro({ rotulo: { ver: true }, cabeza: { ver: true, partes: { rol: true, subetapa: true } } }, ...caps);
    assert.match(nuevo.css, /@page cab-1 \{ @top-center \{ content: "Introducción · Intro"; font: 9pt\/1\.2 /);
    assert.match(nuevo.css, /content: "Introducción · Intro · Actividades"/);
    assert.match(nuevo.css, /content: "Capítulo 1 · Dos"/);
    assert.match(nuevo.css, /padding-top: 37\.8px/, '10 mm = 37,8 px desde el borde de arriba');
    assert.match(nuevo.css, /\.capitulo\.cabeza-envuelta \{ page: auto; \}/);
    const [lib] = nuevo.nodos;
    assert.deepEqual(lib.hijos.map((s) => s.clase), ['capitulo cabeza-envuelta', 'capitulo cab-3', 'capitulo cab-3']);
    assert.deepEqual(lib.hijos[0].hijos.map((d) => d.clase), ['cabeza-parte cab-1', 'cabeza-parte cab-2']);
    assert.equal(lib.hijos[0].hijos[1].hijos[0].clase, 'flujo-pdf', 'cada parte lleva su texto en la columna de la hoja');
    assert.equal(lib.hijos[0].hijos[1].hijos[0].hijos[0].clase, 'subetapa', 'la franja abre su parte');
    lib.hijos.forEach(permitido);
    /* El capitulo oculto y sin nombre dice lo mismo que el de antes: misma pagina con nombre */
    assert.equal(lib.hijos[1].clase, lib.hijos[2].clase);
    /* La portada no lleva encabezado; el papel propio va dentro de la pagina con nombre */
    const pdf = cap('P', {}, { type: 'paginaLibre', attrs: { objetos: [] } });
    const conPortada = libro({ portada: 'si', cabeza: { ver: true } }, pdf, cap('Uno', { papel: '#1E3A5F' }));
    assert.equal(conPortada.nodos[0].hijos[0].clase, 'capitulo capitulo--portada');
    assert.match(conPortada.css, /@page cab-1 \{ background: #1e3a5f; @bottom-left \{ color: #ffffff; \}/);
    assert.match(conPortada.css, /@top-center \{ content: "Uno"; font: 9pt\/1\.2 [^;]+; color: #ffffff;/);
    /* Un nombre con comillas, parentesis y arroba no rompe la hoja ni cuela url( */
    const hostil = libro({ cabeza: { ver: true } }, cap('Ho"la url(x) @import</style>'));
    assert.ok(!/url\s*\(|@import/i.test(hostil.css));
    assert.match(hostil.css, /content: "Ho\\22 la url\\28 x\\29  \\40 import\\3c \/style\\3e "/);
    /* Con imprenta, la sangre empuja el encabezado hacia adentro */
    assert.match(libro({ imprenta: true, cabeza: { ver: true, distanciaMm: 5 } }, cap('X')).css, /padding-top: 30\.9px/);
  });
  /* LA MESA Y EL PDF CORTAN IGUAL: el texto del PDF va en la misma columna que la mesa (mesa56.mjs mide el libro entero) */
  await ok('el texto del PDF va en la columna de la mesa: mismo ancho y alto, una fila por hoja, y las hojas libres quedan fuera', async () => {
    const { flujos, CSS_FLUJO } = await import('../src/scripts/contenido/taller/hoja.js');
    const libre = { type: 'paginaLibre', attrs: { objetos: [] } };
    const H = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), [cap('Uno', {}, parrafo('a'), sub('Actividades'), parrafo('b'), libre, parrafo('c'))]);
    const px = new ConfigPagina({}).enPixeles();
    assert.ok(H.css.includes(CSS_FLUJO(px)));
    assert.ok(!/cabeza-parte/.test(H.css), 'sin encabezado, el estilo no trae reglas de partes');
    /* Una imagen no pasa de la caja del texto: mismo limite en la mesa (cssLibro) y en el PDF */
    const { cssImagenAlta } = await import('../src/scripts/contenido/taller/hoja.js');
    assert.equal(cssImagenAlta(px), `.libro .imagen img { max-height: calc(${px.alto}px - 4em); object-fit: contain; }`);
    assert.ok(H.css.includes(cssImagenAlta(px)) && cssLibro({}).includes(cssImagenAlta(px)), 'el PDF y la mesa comparten el limite');
    assert.match(H.css, new RegExp(`\\.flujo-pdf \\{ width: ${px.ancho}px; column-width: ${px.ancho}px; column-height: ${px.alto}px; column-wrap: wrap; column-gap: 0; row-gap: 0; column-fill: auto; \\}`));
    /* Lo mismo que cuenta la mesa (taller.css: .flujo): la fila es del alto de la caja del texto y no hay hueco entre filas */
    const hoja = H.nodos[0].hijos[0].hijos;
    assert.deepEqual(hoja.map((n) => n.clase.split(' ')[0]), ['flujo-pdf', 'pag-libre', 'flujo-pdf'], 'la hoja libre parte el texto y ocupa su hoja');
    assert.equal(hoja[0].hijos.length, 3, 'texto, franja de subetapa y texto: todo en la misma columna');
    /* flujos: sin hojas libres, un solo trozo; solo hojas libres, ninguno vacio; y no pierde ni cambia nada */
    const t = (c) => ({ clase: c, hijos: [] });
    assert.deepEqual(flujos([t('a'), t('b')]).map((n) => n.clase), ['flujo-pdf']);
    assert.deepEqual(flujos([t('pag-libre x'), t('pag-libre y')]).map((n) => n.clase), ['pag-libre x', 'pag-libre y']);
    assert.deepEqual(flujos([]), []);
    const todo = flujos([t('a'), t('pag-libre'), t('b'), t('c'), t('pag-libre'), t('pag-libre'), t('d')]);
    assert.deepEqual(todo.map((n) => n.clase), ['flujo-pdf', 'pag-libre', 'flujo-pdf', 'pag-libre', 'pag-libre', 'flujo-pdf']);
    assert.deepEqual(todo.flatMap((n) => (n.clase === 'flujo-pdf' ? n.hijos : [n])).map((n) => n.clase), ['a', 'pag-libre', 'b', 'c', 'pag-libre', 'pag-libre', 'd']);
    /* Con encabezado: cada parte (una por subetapa) lleva su columna */
    const N = aHoja(new Obra({ titulo: 'L', pagina: { rotulo: { ver: true }, cabeza: { ver: true, partes: { subetapa: true } } } }).aDatos(), [cap('I', {}, parrafo('a'), sub('S'), parrafo('b'))]);
    assert.deepEqual(N.nodos[0].hijos[0].hijos.map((p) => p.hijos.map((x) => x.clase)), [['flujo-pdf'], ['flujo-pdf']]);
    /* Partes de un capitulo con encabezado: siempre en hoja nueva, aunque dos seguidas se llamen igual */
    assert.match(N.css, /\.cabeza-parte \+ \.cabeza-parte \{ break-before: page; \}/);
  });
  await ok('la letra de las hojas: se espera de verdad y si no llega se avisa (ni en la mesa ni en el PDF se sigue en silencio)', async () => {
    const { readFile } = await import('node:fs/promises');
    const leer = (r) => readFile(new URL(`../src/scripts/${r}`, import.meta.url), 'utf8');
    const th = await leer('portal/taller-hoja/hoja.js'), fu = await leer('portal/panel/dev/taller/Fuentes.js'), ta = await leer('portal/panel/dev/Taller.js'), me = await leer('portal/panel/dev/taller/Mesa.js');
    assert.match(th, /tipo: 'pintada', id: m\.id, letras/, 'la hoja dice si las letras llegaron');
    assert.match(fu, /export async function esperarLetras/);
    assert.match(ta, /await esperarLetras\(/, 'la mesa espera la letra antes de medirse');
    assert.match(ta, /error\('letraTarda'\)/);
    assert.match(me, /document\.fonts\.addEventListener\('loadingdone'/, 'si llega una letra tarde, la mesa se mide otra vez');
    const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
    assert.ok(JSON.stringify(PORTAL_TEXTOS.es).includes('letraTarda'));
  });
}

console.log('de que PDF viene una hoja, cambiar el PDF y marcar un tramo');
await ok('paginaDe: el numero guardado, o el del nombre del fondo en los libros viejos', () => {
  const O = 'taller/o1/pdf/';
  assert.equal(paginaDe({ fondo: `${O}p0003-1a2b3c4d5e6f7a8b.webp`, pdf: `${O}original-aa.pdf`, pdfPagina: 7 }), 7, 'manda el numero guardado');
  assert.equal(paginaDe({ fondo: `${O}p0003-1a2b3c4d5e6f7a8b.webp`, pdf: `${O}original-aa.pdf` }), 3, 'viejo: sale del nombre');
  assert.equal(paginaDe({ fondo: `${O}p0012-ff.jpg`, pdf: `${O}original-aa.pdf`, pdfPagina: 0 }), 12);
  assert.equal(paginaDe({ fondo: 'taller/o1/img/abc.webp', pdf: `${O}original-aa.pdf` }), 0, 'una imagen cualquiera no dice pagina');
  assert.equal(paginaDe({ fondo: `${O}p0003-aa.webp`, pdf: '' }), 0, 'sin PDF no es de un PDF');
  assert.equal(paginaDe({ fondo: '', pdf: `${O}original-aa.pdf`, pdfPagina: 4 }), 0, 'sin dibujo tampoco');
  for (const malo of [-1, 0, 1.5, 201, 1e9, '3', null, {}, [3]]) assert.equal(paginaDe({ fondo: `${O}p0005-aa.webp`, pdf: `${O}x.pdf`, pdfPagina: malo }), 5, `pdfPagina ${JSON.stringify(malo)} se ignora`);
  assert.equal(paginaDe(null), 0);
  assert.equal(paginaDe('x'), 0);
  assert.equal(grupoDe({ fondo: `${O}p0001-aa.webp`, pdf: `${O}original-aa.pdf` }), `${O}original-aa.pdf`);
  assert.equal(grupoDe({ fondo: `${O}p0001-aa.webp` }), '');
});
await ok('paginaLibre.datos guarda pdfPagina y sobra limpios', () => {
  const d = (a) => POR_NODO.get('paginaLibre').datos('paginaLibre', a);
  assert.equal(d({ pdfPagina: 4, sobra: true }).pdfPagina, 4);
  assert.equal(d({ pdfPagina: 4, sobra: true }).sobra, true);
  assert.equal(d({ pdfPagina: 4 }).sobra, false);
  assert.equal(d({ pdfPagina: '4', sobra: 'si' }).pdfPagina, 0);
  assert.equal(d({ pdfPagina: '4', sobra: 'si' }).sobra, false);
  assert.equal(d({ pdfPagina: 1e9 }).pdfPagina, 0);
});
await ok('gruposDe junta por PDF, en orden, y deja aparte las que sobran', () => {
  const A = { fondo: 'taller/o/pdf/p0001-aa.webp', pdf: 'taller/o/pdf/original-1.pdf' }, B = { fondo: 'taller/o/pdf/p0001-bb.webp', pdf: 'taller/o/pdf/original-2.pdf' };
  const g = gruposDe([{ clave: 'c1', attrs: A }, { clave: 'c1', attrs: null }, { clave: 'c2', attrs: { ...B, pdfPagina: 9 } }, { clave: 'c2', attrs: { ...A, pdfPagina: 2 } }, { clave: 'c2', attrs: { ...A, sobra: true } }]);
  assert.deepEqual(g.map((x) => [x.pdf.endsWith('1.pdf') ? 1 : 2, x.sobra, x.paginas.length, x.claves.size]), [[1, false, 2, 2], [2, false, 1, 1], [1, true, 1, 1]]);
  assert.deepEqual(g[0].paginas.map((q) => [q.i, q.pagina]), [[0, 1], [3, 2]]);
  assert.deepEqual(gruposDe([]), []);
  assert.deepEqual(gruposDe(null), []);
});
await ok('planCambio: igual, con mas y con menos paginas', () => {
  const viejas = (...n) => n.map((pagina) => ({ pagina }));
  assert.deepEqual(planCambio(viejas(1, 2, 3), 3), { modo: 'numero', asignar: [{ i: 0, n: 1 }, { i: 1, n: 2 }, { i: 2, n: 3 }], sobran: [], nuevas: [] });
  const mas = planCambio(viejas(1, 2, 3), 5);
  assert.deepEqual(mas.asignar.length, 3);
  assert.deepEqual(mas.nuevas, [4, 5]);
  assert.deepEqual(mas.sobran, []);
  const menos = planCambio(viejas(1, 2, 3, 4), 2);
  assert.deepEqual(menos.asignar, [{ i: 0, n: 1 }, { i: 1, n: 2 }]);
  assert.deepEqual(menos.sobran, [2, 3]);
  assert.deepEqual(menos.nuevas, []);
});
await ok('planCambio: una hoja movida sigue siendo su pagina; una borrada se queda borrada', () => {
  /* En el libro van 3, 1, 2: la que esta primera recibe la pagina 3 del PDF nuevo */
  assert.deepEqual(planCambio([{ pagina: 3 }, { pagina: 1 }, { pagina: 2 }], 3).asignar, [{ i: 0, n: 3 }, { i: 1, n: 1 }, { i: 2, n: 2 }]);
  /* Se borro la 2: no vuelve; solo se agregan las que pasan de la ultima que habia */
  const p = planCambio([{ pagina: 1 }, { pagina: 3 }], 4);
  assert.deepEqual(p.asignar, [{ i: 0, n: 1 }, { i: 1, n: 3 }]);
  assert.deepEqual(p.nuevas, [4]);
  /* Con el numero de pagina 5 de un PDF que ahora tiene 3: sobra solo esa */
  const q = planCambio([{ pagina: 1 }, { pagina: 5 }, { pagina: 2 }], 3);
  assert.deepEqual(q.sobran, [1]);
  assert.deepEqual(q.nuevas, []);
});
await ok('planCambio: sin numeros (o repetidos) va por orden; nunca revienta', () => {
  const o = planCambio([{ pagina: 0 }, { pagina: 0 }, { pagina: 0 }], 2);
  assert.equal(o.modo, 'orden');
  assert.deepEqual(o.asignar, [{ i: 0, n: 1 }, { i: 1, n: 2 }]);
  assert.deepEqual(o.sobran, [2]);
  /* Un numero repetido (hoja duplicada) ya no manda al modo por orden: va por numero, las dos con la misma pagina nueva */
  assert.equal(planCambio([{ pagina: 2 }, { pagina: 2 }], 3).modo, 'numero');
  assert.equal(planCambio([{ pagina: 1 }, { pagina: 0 }, { pagina: 3 }], 3).modo, 'orden', 'un numero que falta si manda al modo por orden');
  assert.deepEqual(planCambio([{ pagina: 1 }, { pagina: 2 }], 0), { modo: 'numero', asignar: [], sobran: [0, 1], nuevas: [] });
  assert.deepEqual(planCambio(null, 3).asignar, []);
  assert.deepEqual(planCambio([{ pagina: 1 }], NaN).asignar, []);
});
await ok('planCambio: una hoja duplicada recibe la misma pagina nueva y las demas no se corren', () => {
  /* Libro: p1, p2, p3 y una copia de p2 detras de p2 */
  const d = planCambio([{ pagina: 1 }, { pagina: 2 }, { pagina: 2 }, { pagina: 3 }], 3);
  assert.equal(d.modo, 'numero');
  assert.deepEqual(d.asignar, [{ i: 0, n: 1 }, { i: 1, n: 2 }, { i: 2, n: 2 }, { i: 3, n: 3 }]);
  assert.deepEqual(d.sobran, []);
  assert.deepEqual(d.nuevas, []);
  /* Ademas se borro la p1 */
  const b = planCambio([{ pagina: 2 }, { pagina: 2 }, { pagina: 3 }], 4);
  assert.deepEqual(b.asignar, [{ i: 0, n: 2 }, { i: 1, n: 2 }, { i: 2, n: 3 }]);
  assert.deepEqual(b.nuevas, [4]);
  /* Una copia de la p3 en un PDF que se acorta a 2: las dos copias sobran */
  assert.deepEqual(planCambio([{ pagina: 3 }, { pagina: 3 }, { pagina: 1 }], 2).sobran, [0, 1]);
});
await ok('planCambio: lo que se borro del final del PDF viejo no vuelve (total del PDF viejo)', () => {
  /* El PDF viejo tenia 4; se borro la 4. Un PDF nuevo de 4 paginas no la trae de vuelta */
  const a = planCambio([{ pagina: 1, total: 4 }, { pagina: 2, total: 4 }, { pagina: 3, total: 4 }], 4);
  assert.deepEqual(a.nuevas, []);
  assert.equal(a.asignar.length, 3);
  /* Si el nuevo pasa del total viejo, solo entran las que pasan */
  assert.deepEqual(planCambio([{ pagina: 1, total: 4 }, { pagina: 2, total: 4 }, { pagina: 3, total: 4 }], 6).nuevas, [5, 6]);
  /* Sin total guardado (libros de antes) se sigue por la ultima que se ve */
  assert.deepEqual(planCambio([{ pagina: 1 }, { pagina: 2 }, { pagina: 3 }], 4).nuevas, [4]);
  /* Un total raro se ignora */
  assert.deepEqual(planCambio([{ pagina: 1, total: -3 }, { pagina: 2, total: 'x' }], 3).nuevas, [3]);
});
await ok('pdfTotal: se guarda limpio y gruposDe lo lleva', () => {
  const d = (a) => POR_NODO.get('paginaLibre').datos('paginaLibre', a);
  assert.equal(d({ pdfTotal: 12 }).pdfTotal, 12);
  for (const malo of [0, -1, 1.5, 201, '3', null, {}]) assert.equal(d({ pdfTotal: malo }).pdfTotal, 0);
  const A = { fondo: 'taller/o/pdf/p0001-aa.webp', pdf: 'taller/o/pdf/original-1.pdf', pdfTotal: 7 };
  assert.equal(totalDe(A), 7);
  assert.equal(totalDe({ ...A, pdf: '' }), 0);
  assert.equal(gruposDe([{ clave: 1, attrs: A }])[0].paginas[0].total, 7);
});
await ok('escalaDePagina: una pagina de medida absurda no cuelga la pestaña', async () => {
  const { escalaDePagina, LADO_PX_MAX, AREA_PX_MAX } = await import('../src/scripts/portal/panel/dev/taller/Pdf.js');
  const px = { ancho: 1748, alto: 2480 };                       // A5 a 300 ppp
  /* Una pagina como la del libro: a su escala de siempre */
  assert.ok(Math.abs(escalaDePagina(419.5, 595.3, px) - 4.1667) < 0.01);
  /* 1 x 14400 puntos: el dibujo seria de miles de millones de pixeles */
  assert.equal(escalaDePagina(1, 14400, px), 0);
  assert.equal(escalaDePagina(14400, 1, px), 0);
  /* Un poco mas alta que la primera: se baja la escala, nunca se pasa de los topes */
  const e = escalaDePagina(300, 1400, px);
  assert.ok(e > 0 && 300 * e <= LADO_PX_MAX + 1 && 1400 * e <= LADO_PX_MAX + 1 && 300 * 1400 * e * e <= AREA_PX_MAX * 1.001);
  /* El libro mas grande (420 x 420 mm a 300 ppp) pasa entero */
  const gr = { ancho: 4961, alto: 4961 };
  assert.ok(escalaDePagina(595, 595, gr) > 0);
  for (const malo of [[0, 10], [10, 0], [NaN, 5], [-5, 5], [Infinity, 5]]) assert.equal(escalaDePagina(malo[0], malo[1], px), 0, JSON.stringify(malo));
  assert.equal(escalaDePagina(100, 100, null), 0);
});
const bl = (t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] });
const pg = (k) => ({ type: 'paginaLibre', attrs: { nombre: `p${k}` } });
await ok('planRango: el tramo, con los renglones vacios pegados', () => {
  const vacio = { type: 'paragraph' };
  assert.deepEqual(planRango([pg(1), pg(2), pg(3)], 0, 2), { desde: 0, hasta: 2, antes: false, despues: false, todo: true });
  assert.deepEqual(planRango([pg(1), pg(2), pg(3)], 1, 1), { desde: 1, hasta: 1, antes: true, despues: true, todo: false });
  /* Un renglon vacio al final o al comienzo cuenta como parte del tramo: no queda una hoja en blanco sola */
  assert.equal(planRango([pg(1), pg(2), vacio], 0, 1).todo, true);
  assert.equal(planRango([vacio, pg(1), pg(2)], 1, 2).todo, true);
  assert.equal(planRango([pg(1), vacio, vacio, pg(2)], 0, 0).hasta, 2, 'toma los vacios pegados, no los que ya van con otra hoja');
  for (const [d, h] of [[-1, 1], [0, 3], [2, 1], [0.5, 1], [NaN, 0]]) assert.equal(planRango([pg(1), pg(2), pg(3)], d, h), null);
  assert.equal(planRango(null, 0, 0), null);
});
await ok('partirEnTres: antes, tramo y despues, y juntos arman el original', () => {
  const doc = { type: 'doc', content: [bl('A'), pg(1), pg(2), pg(3), bl('B'), pg(4)] };
  const t = partirEnTres(doc, 2, 3);
  assert.deepEqual(t.antes.content.map((b) => b.type), ['heading', 'paginaLibre']);
  assert.deepEqual(t.medio.content.map((b) => b.attrs && b.attrs.nombre), ['p2', 'p3']);
  assert.deepEqual(t.despues.content.map((b) => b.type), ['heading', 'paginaLibre']);
  assert.deepEqual([...t.antes.content, ...t.medio.content, ...t.despues.content], doc.content);
  /* Al comienzo: sin parte de antes. Al final: sin parte de despues. */
  const ini = partirEnTres(doc, 0, 1);
  assert.equal(ini.antes, null);
  assert.equal(ini.medio.content.length, 2);
  assert.equal(ini.despues.content.length, 4);
  const fin = partirEnTres(doc, 4, 5);
  assert.equal(fin.despues, null);
  assert.equal(fin.antes.content.length, 4);
  /* Todo el capitulo: nada que partir */
  const todo = partirEnTres(doc, 0, 5);
  assert.equal(todo.plan.todo, true);
  assert.equal(todo.antes, null);
  assert.equal(todo.despues, null);
  assert.equal(partirEnTres({ type: 'doc', content: [] }, 0, 0), null);
  assert.equal(partirEnTres(null, 0, 0), null);
  /* Lo devuelto es una copia: tocarlo no cambia el original */
  t.medio.content[0].attrs.nombre = 'x';
  assert.equal(doc.content[2].attrs.nombre, 'p2');
});

console.log('el lomo, el aviso y la negrita del contenido (ronda 2)');
const { limpiarLomo, estiloDeLomo, LOMO_GROSOR, LOMO_TEXTO_MAX } = await import('../src/scripts/contenido/taller/LomoLibro.js');
const { limpiarAviso, textoDeAviso, colorDeAviso, AVISO_SEGUNDOS, AVISO_TEXTO_MAX } = await import('../src/scripts/contenido/taller/AvisoLibro.js');
const LOMO_VACIO = { texto: '', color: '', tinta: '', grosor: 'auto', tapas: { delante: '', detras: '' } };
await ok('lomo: un libro viejo (sin lomo) queda con lo de siempre, y lo raro tambien', () => {
  assert.deepEqual(new ConfigPagina({}).lomo, LOMO_VACIO);
  for (const raro of [null, 7, 'x', [], [1, 2], { tapas: 5 }, { tapas: [] }, JSON.parse('{"__proto__": {"color": "#ff0000"}}')]) assert.deepEqual(limpiarLomo(raro), LOMO_VACIO, JSON.stringify(raro));
});
await ok('lomo: el texto es corto y limpio; los colores son de colorValido', () => {
  const l = limpiarLomo({ texto: `  Mi\u0007 libro‮ ${'x'.repeat(100)}`, color: '#1F3B2C', tinta: 'rgb(1, 2, 3)', tapas: { delante: 'red', detras: 'url(x)' } });
  assert.ok(l.texto.startsWith('Mi libro') && l.texto.length <= LOMO_TEXTO_MAX && !/[\u0007‮]/.test(l.texto));
  assert.equal(l.color, '#1f3b2c');
  assert.equal(l.tinta, '#010203');
  assert.deepEqual(l.tapas, { delante: '', detras: '' });
  assert.equal(limpiarLomo({ texto: 'a'.repeat(39) + '😀' }).texto, 'a'.repeat(39));      // medio emoji no queda
});
await ok('lomo: el grueso es «auto» o milimetros entre 4 y 40; lo que se pasa se queda en el tope', () => {
  const g = (v) => limpiarLomo({ grosor: v }).grosor;
  assert.equal(g(undefined), 'auto');
  assert.equal(g('12'), 'auto');
  assert.equal(g(NaN), 'auto');
  assert.equal(g(Infinity), 'auto');
  assert.equal(g(null), 'auto');
  assert.equal(g(3), LOMO_GROSOR.min);
  assert.equal(g(-50), LOMO_GROSOR.min);
  assert.equal(g(100), LOMO_GROSOR.max);
  assert.equal(g(12.34), 12.3);
  assert.equal(g(4), 4);
  assert.equal(g(40), 40);
});
await ok('lomo: guarda y vuelve igual, y aDatos entrega copias', () => {
  const dato = { texto: 'Ahavá', color: '#7a1f2b', tinta: '#fbf6e9', grosor: 18.5, tapas: { delante: '#111111', detras: '#222222' } };
  const c = new ConfigPagina({ lomo: dato });
  assert.deepEqual(c.lomo, dato);
  const otra = new ConfigPagina(JSON.parse(JSON.stringify(c.aDatos())));
  assert.deepEqual(otra.lomo, dato);
  c.aDatos().lomo.tapas.delante = '#ffffff';
  c.aDatos().lomo.texto = 'otro';
  assert.equal(c.lomo.tapas.delante, '#111111');
  assert.equal(c.lomo.texto, 'Ahavá');
});
await ok('lomo: sin nada elegido se pinta como siempre; con color, la letra se escoge sola y las tapas lo siguen', () => {
  const e0 = estiloDeLomo(undefined, 'Mi libro', { autoPx: 14 });
  assert.deepEqual(e0, { texto: 'Mi libro', color: '', tinta: '', grosorPx: 14, delante: '', detras: '' });
  const claro = estiloDeLomo({ color: '#fbf6e9' }, '');
  assert.equal(claro.tinta, '#111111');
  assert.equal(claro.delante, '#fbf6e9');
  assert.equal(claro.detras, '#fbf6e9');
  assert.equal(estiloDeLomo({ color: '#1e3a34' }, '').tinta, '#ffffff');
  assert.ok(contraste(claro.tinta, claro.color) >= 4.5);
  /* La letra elegida manda; una tapa elegida manda sobre el lomo */
  const propio = estiloDeLomo({ color: '#fbf6e9', tinta: '#7a1f2b', tapas: { delante: '#000000' } }, '');
  assert.equal(propio.tinta, '#7a1f2b');
  assert.equal(propio.delante, '#000000');
  assert.equal(propio.detras, '#fbf6e9');
});
await ok('lomo: el texto sin escribir es el titulo del libro; el grueso en mm cuenta con el ancho de la pagina', () => {
  assert.equal(estiloDeLomo({}, 'T'.repeat(300)).texto.length, 120);
  assert.equal(estiloDeLomo({ texto: 'Mio' }, 'Otro').texto, 'Mio');
  /* 20 mm a 2 px por mm = 40 px; nunca menos de 6, ni mas de 35 % de la pagina */
  assert.equal(estiloDeLomo({ grosor: 20 }, '', { pxPorMm: 2, ancho: 600 }).grosorPx, 40);
  assert.equal(estiloDeLomo({ grosor: 4 }, '', { pxPorMm: 0.1, ancho: 600 }).grosorPx, 6);
  assert.equal(estiloDeLomo({ grosor: 40 }, '', { pxPorMm: 20, ancho: 300 }).grosorPx, 105);
  assert.equal(estiloDeLomo({}, '', { autoPx: 17, pxPorMm: 20 }).grosorPx, 17);
});
await ok('aviso: sin nada, los textos de siempre; lo raro no pasa', () => {
  const v = limpiarAviso(undefined);
  assert.deepEqual(v, { copiado: '', enlace: '', falla: '', fondo: '', tinta: '', lugar: 'abajo', segundos: AVISO_SEGUNDOS.siNo });
  assert.deepEqual(new ConfigPagina({}).aviso, v);
  for (const raro of [null, 3, 'x', [], { lugar: 'izquierda', segundos: '4', fondo: 'blue', tinta: 5, copiado: 9, enlace: [], falla: {} }]) assert.deepEqual(limpiarAviso(raro), v, JSON.stringify(raro));
  const d = { copiado: 'Copiado' };
  assert.equal(textoDeAviso({}, 'copiado', { copiado: 'Copiado.' }), 'Copiado.');
  assert.equal(textoDeAviso({ copiado: ' Listo ' }, 'copiado', { copiado: 'Copiado.' }), 'Listo');
  assert.equal(textoDeAviso({ copiado: 'x' }, 'otro', d), '');
  assert.equal(textoDeAviso({ enlace: 'x' }, 'constructor', d), '');
});
await ok('aviso: los segundos van de 1,5 a 6; el lugar es arriba o abajo; los textos son cortos y limpios', () => {
  const s = (v) => limpiarAviso({ segundos: v }).segundos;
  assert.equal(s(0.2), AVISO_SEGUNDOS.min);
  assert.equal(s(-3), AVISO_SEGUNDOS.min);
  assert.equal(s(99), AVISO_SEGUNDOS.max);
  assert.equal(s(2.26), 2.3);
  assert.equal(s(NaN), AVISO_SEGUNDOS.siNo);
  assert.equal(s(Infinity), AVISO_SEGUNDOS.siNo);
  assert.equal(s(null), AVISO_SEGUNDOS.siNo);
  assert.equal(limpiarAviso({ lugar: 'arriba' }).lugar, 'arriba');
  assert.equal(limpiarAviso({ lugar: 'abajo' }).lugar, 'abajo');
  assert.equal(limpiarAviso({ lugar: 'ARRIBA' }).lugar, 'abajo');
  const a = limpiarAviso({ copiado: `\u0000Hecho‮ ${'y'.repeat(200)}`, falla: 'a'.repeat(59) + '😀' });
  assert.ok(a.copiado.startsWith('Hecho') && a.copiado.length <= AVISO_TEXTO_MAX && !/[\u0000‮]/.test(a.copiado));
  assert.equal(a.falla, 'a'.repeat(59));
});
await ok('aviso: los colores son de colorValido, la letra se escoge sola sobre el fondo, y vuelve igual', () => {
  assert.deepEqual(colorDeAviso({}), { fondo: '', tinta: '' });
  assert.deepEqual(colorDeAviso({ fondo: '#111111' }), { fondo: '#111111', tinta: '#ffffff' });
  assert.deepEqual(colorDeAviso({ fondo: '#fbf6e9' }), { fondo: '#fbf6e9', tinta: '#111111' });
  assert.deepEqual(colorDeAviso({ fondo: '#fbf6e9', tinta: '#7a1f2b' }), { fondo: '#fbf6e9', tinta: '#7a1f2b' });
  assert.deepEqual(colorDeAviso({ fondo: 'url(x)', tinta: 'red' }), { fondo: '', tinta: '' });
  const dato = { copiado: 'Listo', enlace: 'Abri el enlace', falla: 'No pude', fondo: '#1f3b2c', tinta: '#ffffff', lugar: 'arriba', segundos: 4.5 };
  assert.deepEqual(new ConfigPagina(JSON.parse(JSON.stringify(new ConfigPagina({ aviso: dato }).aDatos()))).aviso, dato);
  const c = new ConfigPagina({ aviso: dato });
  c.aDatos().aviso.copiado = 'otro';
  assert.equal(c.aviso.copiado, 'Listo');
});
await ok('la pagina con lo nuevo cabe en los 8000 bytes de la base, aun con todo al maximo', () => {
  /* jsonb::text escribe «": »y «, »: un espacio de mas por cada dos puntos y cada coma */
  const pg = (v) => {
    if (Array.isArray(v)) return `[${v.map(pg).join(', ')}]`;
    if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${pg(x)}`).join(', ')}}`;
    return JSON.stringify(v);
  };
  const letras = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`Fuente numero ${String(i).padStart(2, '0')} con nombre largo`, '#aabbcc']));
  const max = new ConfigPagina({
    letras, colores: Array(12).fill('#aabbcc'), titulos: { t1: '#aabbcc', t2: '#aabbcc', t3: '#aabbcc' }, papel: '#aabbcc',
    lomo: { texto: '漢'.repeat(60), color: '#aabbcc', tinta: '#aabbcc', grosor: 40, tapas: { delante: '#aabbcc', detras: '#aabbcc' } },
    aviso: { copiado: '漢'.repeat(80), enlace: '漢'.repeat(80), falla: '漢'.repeat(80), fondo: '#aabbcc', tinta: '#aabbcc', lugar: 'arriba', segundos: 6 },
    indice: { ver: true, titulo: '漢'.repeat(200), antesDe: 'x'.repeat(40), negrita: { n1: true, n2: true }, imagen: { ruta: '', altoPct: 60 } },
    rotulo: { ver: true, palabra: '漢'.repeat(60) }
  }).aDatos();
  const bytes = Buffer.byteLength(pg(max), 'utf8');
  assert.ok(bytes <= 8000, `la pagina pesa ${bytes} bytes`);
});
await ok('contenido: la negrita de cada nivel vale «apagada» y lo raro tampoco la enciende', () => {
  assert.deepEqual(new ConfigPagina({}).indice.negrita, { n1: false, n2: false });
  assert.deepEqual(new ConfigPagina({ indice: true }).indice.negrita, { n1: false, n2: false });
  for (const raro of [1, 'si', [], {}, null, { n1: 'true', n2: 1 }, { n1: [true] }]) assert.deepEqual(new ConfigPagina({ indice: { ver: true, negrita: raro } }).indice.negrita, { n1: false, n2: false }, JSON.stringify(raro));
  const c = new ConfigPagina({ indice: { ver: true, negrita: { n1: true, n2: false } } });
  assert.deepEqual(c.indice.negrita, { n1: true, n2: false });
  assert.deepEqual(new ConfigPagina(JSON.parse(JSON.stringify(c.aDatos()))).indice.negrita, { n1: true, n2: false });
  c.aDatos().indice.negrita.n2 = true;
  assert.equal(c.indice.negrita.n2, false);
});
await ok('contenido: sin negrita las hojas salen EXACTAMENTE como antes; con ella solo se agregan las dos clases', () => {
  const e = [{ nivel: 1, titulo: 'Uno', ancla: 'cap-1' }, { nivel: 2, titulo: 'Sub', ancla: 'cap-2' }];
  const clases = (o) => I.hojasDeIndice(e, { 'cap-1': 1, 'cap-2': 2 }, [2], o).map((n) => n.clase);
  assert.deepEqual(clases({}), ['indice']);
  assert.deepEqual(clases({ negrita: undefined }), ['indice']);
  assert.deepEqual(clases({ negrita: { n1: false, n2: false } }), ['indice']);
  assert.deepEqual(clases({ plantilla: 'tarjetas' }), ['indice indice--tarjetas']);
  assert.deepEqual(clases({ plantilla: 'tabla', orden: true }), ['indice indice--tabla indice--orden']);
  assert.deepEqual(clases({ negrita: { n1: true } }), ['indice indice--cap-negrita']);
  assert.deepEqual(clases({ negrita: { n2: true } }), ['indice indice--sub-negrita']);
  assert.deepEqual(clases({ plantilla: 'linea', negrita: { n1: true, n2: true } }), ['indice indice--linea indice--cap-negrita indice--sub-negrita']);
  /* Lo raro no enciende nada */
  assert.deepEqual(clases({ negrita: { n1: 'si', n2: 1 } }), ['indice']);
  assert.deepEqual(I.negritaDe('x'), { n1: false, n2: false });
  assert.deepEqual(I.opcionesDeIndice({ plantilla: 'clasico', negrita: { n1: true } }, 'es').negrita, { n1: true, n2: false });
});
await ok('contenido: la negrita se dibuja con CSS del libro (mesa y PDF por igual), solo por nivel, y las filas de antes no pesan', async () => {
  const css = cssLibro(new ConfigPagina({}));
  assert.ok(/\.libro \.indice--cap-negrita \.indice__fila--1, \.libro \.indice--sub-negrita \.indice__fila--2 \{ font-weight: 700; \}/.test(css));
  /* Lo que hoy pesa es solo el numero de la tabla: ninguna otra regla de filas pone peso */
  const filas = css.split('\n').filter((l) => /\.indice__fila/.test(l) && /font-weight/.test(l));
  assert.equal(filas.length, 1);
  assert.ok(!/url\(/.test(css));
});
await ok('la hoja de impresion con negrita lleva la clase en el nav del contenido, y sin ella no', () => {
  const caps = [{ id: 'c1', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] } } }, { id: 'c2', titulo: 'Dos', contenido: { doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'b' }] }] } } }];
  const html = (negrita) => JSON.stringify(aHoja({ id: 'o', titulo: 'T', idioma: 'es', pagina: { indice: { ver: true, negrita } } }, caps, { indice: { numeros: { 'cap-1': 1, 'cap-2': 2 }, reparto: [2] } }).nodos);
  assert.ok(!html({ n1: false, n2: false }).includes('negrita'));
  assert.ok(html({ n1: true, n2: false }).includes('indice--cap-negrita'));
  assert.ok(!html({ n1: true, n2: false }).includes('indice--sub-negrita'));
});

console.log('el viaje de «Ver como libro»');
await ok('viaje: sin paginas, con una, o ya ahi, no hay nada que pasar', async () => {
  const { planDeViaje } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  const nada = { dir: 0, distancia: 0, salto: null, pasos: [] };
  assert.deepEqual(planDeViaje(0, 5, 0), nada);
  assert.deepEqual(planDeViaje(0, 0, 1), nada);
  assert.deepEqual(planDeViaje(0, 9, 1), nada);
  assert.deepEqual(planDeViaje(3, 3, 40), nada);
  assert.deepEqual(planDeViaje(2, 1, 40), nada);          // la 2 es del pliego de la 1 (1 y 2)
  assert.deepEqual(planDeViaje(NaN, NaN, 5), nada);
  assert.deepEqual(planDeViaje(1, 2, -4), nada);
});
await ok('viaje: libros de 2 y de 3 paginas', async () => {
  const { planDeViaje } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  /* 2 paginas: [0] y [1] */
  assert.deepEqual(planDeViaje(0, 1, 2), { dir: 1, distancia: 1, salto: null, pasos: [1] });
  assert.deepEqual(planDeViaje(1, 0, 2), { dir: -1, distancia: 1, salto: null, pasos: [0] });
  /* 3 paginas: [0] y [1,2] */
  assert.deepEqual(planDeViaje(0, 2, 3), { dir: 1, distancia: 1, salto: null, pasos: [1] });
  assert.deepEqual(planDeViaje(1, 0, 3), { dir: -1, distancia: 1, salto: null, pasos: [0] });
  assert.deepEqual(planDeViaje(2, 0, 3), { dir: -1, distancia: 1, salto: null, pasos: [0] });
});
await ok('viaje: cerca, todas las hojas giran; lejos, se salta hasta diez antes y giran las ultimas diez', async () => {
  const { planDeViaje, pliegoDe, paginasDe } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  /* 40 paginas: [0] [1,2] [3,4] … [37,38] [39] */
  const cerca = planDeViaje(0, 7, 40);
  assert.deepEqual(cerca, { dir: 1, distancia: 4, salto: null, pasos: [1, 3, 5, 7] });
  const lejos = planDeViaje(0, 39, 40);
  assert.equal(lejos.distancia, 20);
  assert.equal(lejos.dir, 1);
  assert.equal(lejos.pasos.length, 10);
  assert.equal(lejos.pasos[9], 39);
  assert.equal(lejos.salto, 19);
  assert.deepEqual(lejos.pasos, [21, 23, 25, 27, 29, 31, 33, 35, 37, 39]);
  /* Hacia atras */
  const atras = planDeViaje(39, 0, 40);
  assert.equal(atras.dir, -1);
  assert.deepEqual(atras.pasos, [17, 15, 13, 11, 9, 7, 5, 3, 1, 0]);
  assert.equal(atras.salto, 19);
  /* Exactamente el tope: gira todo; uno mas: salta uno */
  assert.equal(planDeViaje(0, 19, 40).salto, null);
  assert.equal(planDeViaje(0, 19, 40).pasos.length, 10);
  assert.equal(planDeViaje(0, 21, 40).salto, 1);
  assert.equal(planDeViaje(0, 21, 40).pasos.length, 10);
  /* Cada paso es el pliego vecino del anterior, y el salto el vecino de lo que no se gira */
  for (const [d, h, n] of [[0, 300, 301], [250, 3, 301], [1, 100, 101], [5, 6, 7]]) {
    const p = planDeViaje(d, h, n);
    let k = p.salto != null ? p.salto : pliegoDe(d, n);
    for (const x of p.pasos) { assert.ok(Math.abs(x - k) >= 1 && Math.abs(x - k) <= 2, `${d}→${h}: ${k}→${x}`); k = x; }
    assert.equal(k, pliegoDe(h, n));
    assert.ok(paginasDe(k, n).includes(Math.min(h, n - 1)) || h >= n);
  }
});
await ok('viaje: un destino fuera del libro cae en el borde, y el tope siempre es al menos uno', async () => {
  const { planDeViaje } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  assert.deepEqual(planDeViaje(0, 999, 6).pasos, [1, 3, 5]);
  assert.equal(planDeViaje(5, -40, 6).pasos.at(-1), 0);
  /* movimiento reducido: una sola hoja, despues de saltar a su vecino */
  const uno = planDeViaje(0, 39, 40, { tope: 1 });
  assert.deepEqual(uno.pasos, [39]);
  assert.equal(uno.salto, 37);
  assert.deepEqual(planDeViaje(0, 1, 40, { tope: 1 }), { dir: 1, distancia: 1, salto: null, pasos: [1] });
  for (const tope of [0, -3, NaN, 0.4, undefined]) assert.ok(planDeViaje(0, 39, 40, { tope }).pasos.length >= 1, String(tope));
  assert.equal(planDeViaje(0, 39, 40, { tope: 0 }).pasos.length, 1);
  assert.equal(planDeViaje(0, 39, 40, { tope: 3 }).pasos.length, 3);
  assert.equal(planDeViaje(0, 39, 40, { tope: Infinity }).pasos.length, 10);
});
await ok('viaje largo HACIA ATRAS (de la pagina 145 de 160 al comienzo): salta y gira las ultimas diez, y acaba en el destino', async () => {
  const { planDeViaje, pliegoDe, pliegoVecino } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  const p = planDeViaje(145, 0, 160);
  assert.equal(p.dir, -1);
  assert.equal(p.pasos.length, 10);
  assert.equal(p.pasos.at(-1), 0);
  assert.ok(p.salto != null && p.salto < 145 && p.salto > 0);
  /* el salto cae justo diez pliegos antes del final y cada paso es el vecino anterior del anterior */
  assert.equal(pliegoVecino(p.pasos[0], 160, 1), p.salto);
  for (let i = 1; i < p.pasos.length; i++) assert.equal(pliegoVecino(p.pasos[i - 1], 160, -1), p.pasos[i]);
  assert.equal(p.distancia, 73);                         // pliegos 145, 143, … 1, 0
  /* desde el final (contratapa sola, 160 es par) hasta una pagina del medio, y de vuelta */
  const ida = planDeViaje(159, 60, 160), vuelta = planDeViaje(pliegoDe(60, 160), 159, 160);
  assert.equal(ida.pasos.at(-1), pliegoDe(60, 160));
  assert.equal(vuelta.pasos.at(-1), 159);
  assert.equal(ida.dir, -1);
  assert.equal(vuelta.dir, 1);
  /* en el movimiento reducido no gira mas que una hoja, tambien hacia atras */
  const calmo = planDeViaje(145, 0, 160, { tope: 1 });
  assert.deepEqual(calmo.pasos, [0]);
  assert.equal(calmo.salto, 1);
});
await ok('«Volver»: la pila guarda de donde se salto, sin repetidos seguidos y con tope de 20', async () => {
  const { apilarVuelta, sacarVuelta, PILA_MAX } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  assert.equal(PILA_MAX, 20);
  let pila = [];
  pila = apilarVuelta(pila, 0);
  pila = apilarVuelta(pila, 0);                          // dos iguales seguidos: uno solo
  assert.deepEqual(pila, [0]);
  pila = apilarVuelta(pila, 33);
  pila = apilarVuelta(pila, 0);                          // iguales pero no seguidos: se guardan los dos
  assert.deepEqual(pila, [0, 33, 0]);
  /* no se toca la lista que llega */
  const antes = [1, 3];
  const nueva = apilarVuelta(antes, 5);
  assert.deepEqual(antes, [1, 3]);
  assert.deepEqual(nueva, [1, 3, 5]);
  /* tope: se olvida el mas viejo */
  let larga = [];
  for (let i = 0; i < 35; i++) larga = apilarVuelta(larga, i * 2 + 1);
  assert.equal(larga.length, 20);
  assert.equal(larga[0], 15 * 2 + 1);
  assert.equal(larga.at(-1), 34 * 2 + 1);
  assert.equal(apilarVuelta([1, 2, 3], 9, 2).length, 2);
  assert.deepEqual(apilarVuelta([1, 2, 3], 9, 2), [3, 9]);
  /* basura: no entra */
  for (const x of [NaN, -1, 2.5, null, undefined, '4']) assert.deepEqual(apilarVuelta([7], x), [7], String(x));
  assert.deepEqual(apilarVuelta(null, 4), [4]);
  /* sacar: el ultimo primero; se repite hasta vaciar */
  let s = sacarVuelta([0, 33, 71], 90);
  assert.deepEqual(s, { pliego: 71, pila: [0, 33] });
  s = sacarVuelta(s.pila, 71);
  assert.deepEqual(s, { pliego: 33, pila: [0] });
  s = sacarVuelta(s.pila, 33);
  assert.deepEqual(s, { pliego: 0, pila: [] });
  assert.deepEqual(sacarVuelta(s.pila, 0), { pliego: null, pila: [] });
  assert.deepEqual(sacarVuelta([], 5), { pliego: null, pila: [] });
  /* volver «a donde ya estoy» no cuenta: se tira y se sigue con el de antes */
  assert.deepEqual(sacarVuelta([4, 9, 9], 9), { pliego: 4, pila: [] });
  assert.deepEqual(sacarVuelta([9, 9], 9), { pliego: null, pila: [] });
  const arriba = [1, 3];
  sacarVuelta(arriba, 0);
  assert.deepEqual(arriba, [1, 3], 'no toca la lista que llega');
});
await ok('la barra: del valor (1 a n) al pliego, y del pliego al valor, sin tropezar', async () => {
  const { pliegoDeBarra, barraDePliego, pliegoDe, paginasDe, totalPliegos } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  for (const n of [1, 2, 3, 7, 40, 108, 159, 160]) {
    assert.equal(pliegoDeBarra(1, n), 0, `1 es la portada (n=${n})`);
    for (let v = 1; v <= n; v++) {
      const p = pliegoDeBarra(v, n);
      assert.ok(paginasDe(p, n).includes(v - 1), `la pagina ${v} esta en su pliego (n=${n})`);
      /* ida y vuelta: el valor que la barra pone para un pliego cae en ese mismo pliego */
      assert.equal(pliegoDeBarra(barraDePliego(p, n), n), p, `v=${v} n=${n}`);
      assert.ok(barraDePliego(p, n) >= 1 && barraDePliego(p, n) <= n);
    }
    assert.equal(pliegoDeBarra(n, n), pliegoDe(n - 1, n));
    assert.equal(barraDePliego(0, n), 1);
  }
  assert.equal(barraDePliego(31, 108), 32);              // el pliego 31 son las paginas 32 y 33
  assert.equal(pliegoDeBarra(32, 108), 31);
  assert.equal(pliegoDeBarra(33, 108), 31);
  assert.equal(pliegoDeBarra(108, 108), 107);
  /* fuera de rango o basura: el borde mas cercano, nunca un error */
  assert.equal(pliegoDeBarra(0, 108), 0);
  assert.equal(pliegoDeBarra(-5, 108), 0);
  assert.equal(pliegoDeBarra(9999, 108), 107);
  assert.equal(pliegoDeBarra('45', 108), pliegoDeBarra(45, 108));
  assert.equal(pliegoDeBarra(NaN, 108), 0);
  assert.equal(pliegoDeBarra(undefined, 108), 0);
  assert.equal(barraDePliego(5, 0), 1);
  /* cada valor de la barra lleva a algun pliego del libro, y cada pliego se alcanza */
  const alcanzados = new Set();
  for (let v = 1; v <= 108; v++) alcanzados.add(pliegoDeBarra(v, 108));
  assert.equal(alcanzados.size, totalPliegos(108));
});
await ok('RePag y AvPag: diez pliegos, y se detienen en el borde del libro', async () => {
  const { pliegoALaVuelta, pliegoVecino, totalPliegos } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  assert.equal(pliegoALaVuelta(0, 108, 1), 19);          // 1, 3, 5, … 19
  assert.equal(pliegoALaVuelta(19, 108, -1), 0);
  assert.equal(pliegoALaVuelta(31, 108, 1), 51);
  assert.equal(pliegoALaVuelta(51, 108, -1), 31);
  assert.equal(pliegoALaVuelta(100, 108, 1), 107);       // la contratapa sola: el borde
  assert.equal(pliegoALaVuelta(107, 108, 1), 107);
  assert.equal(pliegoALaVuelta(3, 108, -1), 0);
  assert.equal(pliegoALaVuelta(0, 108, -1), 0);
  assert.equal(pliegoALaVuelta(2, 108, 1), pliegoALaVuelta(1, 108, 1));   // la 2 es del pliego de la 1
  /* mismo resultado que pasar 10 veces una hoja */
  let k = 7;
  for (let i = 0; i < 10; i++) k = pliegoVecino(k, 108, 1);
  assert.equal(pliegoALaVuelta(7, 108, 1), k);
  assert.equal(pliegoALaVuelta(5, 0, 1), 0);
  assert.equal(totalPliegos(108), 55);
});
await ok('«Contenido»: la primera hoja del contenido de la mesa, o -1 si no hay', async () => {
  const { paginaDelContenido } = await import('../src/scripts/portal/panel/dev/taller/pliegos.js');
  assert.equal(paginaDelContenido([{ indice: true }, { indice: true }, {}]), 0);
  assert.equal(paginaDelContenido([{ vivo: 1 }, { vivo: 2 }, { indice: true, fila: 0 }, { indice: true, fila: 1 }]), 2);
  assert.equal(paginaDelContenido([{ vivo: 1 }, null, {}]), -1);
  assert.equal(paginaDelContenido([]), -1);
  assert.equal(paginaDelContenido(undefined), -1);
  assert.equal(paginaDelContenido([{ indice: 'si' }]), -1);
});

console.log('compartir con un enlace privado (A3a)');
const E = await import('../src/scripts/contenido/taller/Enlaces.js');
const N = await import('../supabase/functions/vista/nucleo.js');
const PE = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
const RP = await import('../src/scripts/contenido/taller/RevisarPdf.js');
const VECTOR = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
const VECTOR_HUELLA = '630dcd2966c4336691125448bbb25b4ff412a49c732db2c8abc1b8581bd710dd';
await ok('token: 32 bytes al azar → 43 letras base64url, y dos nunca salen iguales', () => {
  const a = E.crearToken(), b = E.crearToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
  assert.equal(E.leerToken(a).length, 32);
  let pedidos = 0;
  E.crearToken((x) => { pedidos = x.length; return x.fill(7); });
  assert.equal(pedidos, 32, 'pide exactamente 32 bytes');
});
await ok('token: un vector conocido da la misma huella en el Taller y en la funcion de borde', async () => {
  const bytes = Uint8Array.from({ length: 32 }, (_, i) => i);
  assert.equal(E.aBase64Url(bytes), VECTOR);
  const h = await E.huella(VECTOR);
  assert.equal(h.hex, VECTOR_HUELLA);
  assert.equal(h.bytea, `\\x${VECTOR_HUELLA}`);
  assert.equal(await N.huellaBytea(N.leerToken(VECTOR)), h.bytea);
  assert.deepEqual([...N.leerToken(VECTOR)], [...bytes]);
});
await ok('token: lo que no es EXACTAMENTE un token no se lee (largo, letras, otra forma de decir lo mismo)', () => {
  const malos = ['', 'a', VECTOR + 'A', VECTOR.slice(0, 42), VECTOR.replace('A', '+'), VECTOR.replace('A', '='), ` ${VECTOR.slice(1)}`, VECTOR.slice(0, 42) + '9', null, undefined, 42, {}, [VECTOR], 'é'.repeat(43), '__proto__'.padEnd(43, 'x')];
  for (const m of malos) { assert.equal(E.leerToken(m), null, String(m)); assert.equal(N.leerToken(m), null, String(m)); }
  assert.ok(E.leerToken(VECTOR));
});
await ok('direccion: el secreto va detras de «#», y el idioma solo es de dos letras', () => {
  assert.equal(E.direccion('https://juanjolopezramirez.com/', 'es', VECTOR), `https://juanjolopezramirez.com/es/vista/#k=${VECTOR}`);
  assert.equal(E.direccion('http://localhost:4321', 'xx-evil', VECTOR), `http://localhost:4321/es/vista/#k=${VECTOR}`);
});
await ok('vence: 7, 30 o 90; todo lo demas vale 30; nunca mas de 90 dias ni «para siempre»', () => {
  for (const d of [7, 30, 90, '7', '90']) assert.equal(E.diasValidos(d), Number(d));
  for (const d of [0, -5, 1, 365, 91, 1e9, Infinity, NaN, 'siempre', null, undefined, {}, [], 30.5]) assert.equal(E.diasValidos(d), 30, String(d));
  const t0 = Date.UTC(2026, 10, 14);
  assert.equal(E.vencimiento(7, t0), new Date(t0 + 7 * 864e5).toISOString());
  assert.equal(E.vencimiento(99999, t0), new Date(t0 + 30 * 864e5).toISOString());
  assert.ok(Date.parse(E.vencimiento(90, t0)) - t0 <= 90 * 864e5);
  assert.equal(E.DIAS_MAX, 90);
});
await ok('nombre: 80 letras, sin saltos ni signos de control', () => {
  assert.equal(E.nombreLimpio('  Ana\n\tLopez\u0000  '), 'Ana Lopez');
  assert.equal(E.nombreLimpio('x'.repeat(500)).length, 80);
  assert.equal(E.nombreLimpio(null), '');
  assert.equal(E.nombreLimpio({ toString() { return 'a b'; } }), 'a b');
});
await ok('estado de un enlace: activo, vencido, apagado (y lo raro, vencido)', () => {
  const t = Date.UTC(2026, 10, 14), f = (x) => ({ vence: new Date(t + x).toISOString(), revocado: false });
  assert.equal(E.estadoDe(f(1000), t), 'activo');
  assert.equal(E.estadoDe(f(0), t), 'vencido');
  assert.equal(E.estadoDe(f(-1), t), 'vencido');
  assert.equal(E.estadoDe({ ...f(1000), revocado: true }, t), 'apagado');
  assert.equal(E.estadoDe({ vence: 'ayer', revocado: false }, t), 'vencido');
  assert.equal(E.estadoDe(null, t), 'vencido');
});
await ok('funcion de borde: vigente solo si existe, no esta apagado y no ha vencido; un solo mensaje malo', () => {
  const t = Date.UTC(2026, 10, 14);
  assert.equal(N.vigente({ vence: new Date(t + 1).toISOString(), revocado: false }, t), true);
  for (const x of [null, undefined, {}, { vence: new Date(t).toISOString(), revocado: false }, { vence: new Date(t + 9e9).toISOString(), revocado: true }, { vence: 'x', revocado: false }]) {
    assert.equal(N.vigente(x, t), false, JSON.stringify(x));
  }
  assert.deepEqual(JSON.parse(N.CUERPO_MALO), { error: 'Este enlace ya no abre' });
  assert.equal(N.MENSAJE, 'Este enlace ya no abre');
});
await ok('funcion de borde: las rutas a firmar salen de una carpeta con la forma de la base, y de ninguna otra', () => {
  const o = '0123abcd-0123-4abc-8abc-0123456789ab', e = 'fedc0123-0123-4abc-8abc-0123456789ab';
  const r = N.rutasDe(`taller/${o}/ediciones/${e}/`, 3);
  assert.deepEqual(r[900], [`${o}/ediciones/${e}/p001-900.webp`, `${o}/ediciones/${e}/p002-900.webp`, `${o}/ediciones/${e}/p003-900.webp`]);
  assert.equal(r[1600].length, 3);
  for (const c of ['', 'taller/../x/', `taller/${o}/ediciones/${e}`, `taller/${o}/ediciones/${e}/../`, `libros/${o}/ediciones/${e}/`, null, `taller/${o}/img/${e}/`]) assert.equal(N.rutasDe(c, 3), null, String(c));
  for (const n of [0, 301, 1.5, '3', NaN, -1]) assert.equal(N.rutasDe(`taller/${o}/ediciones/${e}/`, n), null, String(n));
});
await ok('funcion de borde: CORS solo para el sitio y localhost; la respuesta no se guarda ni cuenta de donde vienes', () => {
  const h = N.cabeceras('https://juanjolopezramirez.com');
  assert.equal(h['Access-Control-Allow-Origin'], 'https://juanjolopezramirez.com');
  assert.equal(h['Cache-Control'], 'no-store');
  assert.equal(h['Referrer-Policy'], 'no-referrer');
  for (const o of ['https://evil.example', 'null', '', null, undefined, 'https://juanjolopezramirez.com.evil.example', 'http://juanjolopezramirez.com']) assert.equal(N.cabeceras(o)['Access-Control-Allow-Origin'], undefined, String(o));
  assert.equal(N.cabeceras('http://localhost:4321')['Access-Control-Allow-Origin'], 'http://localhost:4321');
  const cuerpo = JSON.parse(N.cuerpoBueno({ titulo: 'T', idioma: 'es', paginas: 2, ratio: '0.7', blando: true, hojas: [{ text: 'a' }, { text: 'b' }] }, { 900: ['a', 'b'], 1600: ['c', 'd'] }));
  assert.deepEqual(Object.keys(cuerpo).sort(), ['blando', 'hojas', 'idioma', 'paginas', 'ratio', 'segundos', 'titulo', 'urls']);
  assert.equal(cuerpo.ratio, 0.7);
  assert.equal(cuerpo.segundos, 300);
});

const enlace = (rect, extra) => ({ rect, ...extra });
await ok('hoja: solo https y mailto, nada de http, javascript, data ni direcciones con espacios o signos', () => {
  const bien = (href) => PE.enlaceDePagina(enlace([10, 10, 50, 20], { href }), 100, 200, 5);
  assert.deepEqual(bien('https://a.com/x?y=1'), { x: 0.1, y: 0.05, w: 0.4, h: 0.05, href: 'https://a.com/x?y=1' });
  assert.ok(bien('HTTPS://A.COM'));
  assert.ok(bien('mailto:a@b.co'));
  for (const m of ['http://a.com', 'javascript:alert(1)', 'JaVaScRiPt:1', 'data:text/html,x', 'ftp://a', '//a.com', 'https://a.com/ b', 'https://a.com/\u0000', 'https://a.com/"onclick=', 'https://a.com/<x>', ` https://a.com`, 'https://a.com/\\x', 'https://' + 'a'.repeat(2100), '', 42, null, {}]) assert.equal(bien(m), null, String(m).slice(0, 30));
});
await ok('hoja: un salto interno cae siempre dentro del libro', () => {
  const sal = (pagina) => PE.enlaceDePagina(enlace([0, 0, 10, 10], { pagina }), 100, 200, 5);
  assert.equal(sal(0).page, 0);
  assert.equal(sal(4).page, 4);
  for (const p of [5, -1, 1.5, '2', NaN, Infinity, null, undefined, {}]) assert.equal(sal(p), null, String(p));
});
await ok('hoja: recortado a la pagina, redondeado, y un enlace que tapa mas de un cuarto es una trampa', () => {
  const l = (rect) => PE.enlaceDePagina(enlace(rect, { href: 'https://a.com' }), 100, 200, 1);
  assert.deepEqual(l([-50, -50, 20, 20]), { x: 0, y: 0, w: 0.2, h: 0.1, href: 'https://a.com' });
  assert.deepEqual(l([90, 190, 500, 900]), { x: 0.9, y: 0.95, w: 0.1, h: 0.05, href: 'https://a.com' });
  assert.deepEqual(l([50, 20, 10, 10]), { x: 0.1, y: 0.05, w: 0.4, h: 0.05, href: 'https://a.com' }, 'las esquinas en cualquier orden');
  assert.equal(l([0, 0, 100, 200]), null, 'toda la pagina');
  assert.equal(l([0, 0, 100, 51]), null, 'mas de un cuarto');
  assert.ok(l([0, 0, 100, 49]), 'justo menos de un cuarto');
  assert.equal(l([200, 0, 300, 10]), null, 'fuera de la pagina');
  assert.equal(l([10, 10, 10, 50]), null, 'sin ancho');
  for (const r of [null, [], [1, 2, 3], [NaN, 0, 5, 5], ['a', 0, 5, 5], [0, 0, Infinity, 5], { 0: 1 }]) assert.equal(l(r), null, JSON.stringify(r));
  assert.equal(PE.enlaceDePagina(enlace([0, 0, 5, 5], { href: 'https://a.com' }), 0, 200, 1), null);
  assert.equal(PE.enlaceDePagina(enlace([0, 0, 5, 5], { href: 'https://a.com' }), 100, NaN, 1), null);
  assert.equal(PE.enlaceDePagina(null, 100, 200, 1), null);
});
await ok('hoja: 200 enlaces por pagina como mucho, y el texto se junta en una linea', () => {
  const muchos = Array.from({ length: 500 }, (_, i) => enlace([i % 90, 0, (i % 90) + 5, 5], { href: `https://a.com/${i}` }));
  const h = PE.hojaDe({ texto: ' uno \n\n dos\t tres ', enlaces: muchos }, 100, 200, 1);
  assert.equal(h.links.length, 200);
  assert.equal(h.text, 'uno dos tres');
  assert.deepEqual(PE.hojaDe({ texto: 'x', enlaces: [{ rect: [0, 0, 1, 1], href: 'http://no' }] }, 100, 200, 1), { text: 'x' });
  assert.deepEqual(PE.hojaDe(null, 100, 200, 1), { text: '' });
  assert.equal(PE.hojaDe({ texto: 'a'.repeat(99999) }, 100, 200, 1).text.length, PE.TEXTO_MAX);
});
await ok('edicion: de 1 a 300 paginas; si el texto no cabe se recorta, y si ni asi, no se guarda', () => {
  assert.equal(PE.hojasDeEdicion([], 100, 200).error, 'paginas');
  assert.equal(PE.hojasDeEdicion(Array.from({ length: 301 }, () => ({})), 100, 200).error, 'paginas');
  assert.equal(PE.hojasDeEdicion(null, 100, 200).error, 'paginas');
  assert.equal(PE.hojasDeEdicion([{ texto: 'a' }], [100], [200]).hojas.length, 1);
  const largo = Array.from({ length: 300 }, () => ({ texto: 'a'.repeat(PE.TEXTO_MAX) }));
  const r = PE.hojasDeEdicion(largo, 100, 200);
  assert.ok(r.hojas, 'recortado');
  assert.ok(r.hojas.every((h) => h.text.length <= 1500));
  assert.ok(new TextEncoder().encode(JSON.stringify(r.hojas)).length <= PE.HOJAS_MAX_BYTES);
  const hostil = Array.from({ length: 300 }, () => ({ texto: 'a', enlaces: Array.from({ length: 200 }, (_, i) => enlace([i % 90, 0, (i % 90) + 1, 1], { href: 'https://a.com/' + 'x'.repeat(1900) })) }));
  assert.equal(PE.hojasDeEdicion(hostil, 100, 200).error, 'grande');
});
await ok('hoja segura: lo que llega de fuera se vuelve a limpiar y siempre salen `n` filas', () => {
  const sucio = [{ text: 'a', links: [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1, href: 'javascript:alert(1)' }, { x: 0.1, y: 0.1, w: 0.1, h: 0.1, page: 99 }, { x: -1, y: 0, w: 0.1, h: 0.1, page: 0 }, { x: 0, y: 0, w: 1, h: 1, page: 0 }, { x: 0.95, y: 0, w: 0.1, h: 0.1, page: 0 }, { x: 0.1, y: 0.1, w: 0.1, h: 0.1, page: 1 }, { x: 0.2, y: 0.2, w: 0.1, h: 0.1, href: 'https://ok.com' }, null, 5, 'x', { x: '0.1', y: 0.1, w: 0.1, h: 0.1, page: 0 }] }, null, 'basura', { text: 5, links: 'no' }];
  const r = PE.hojasSeguras(sucio, 6);
  assert.equal(r.length, 6);
  assert.deepEqual(r[0], { text: 'a', links: [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1, page: 1 }, { x: 0.2, y: 0.2, w: 0.1, h: 0.1, href: 'https://ok.com' }] });
  assert.deepEqual(r[1], { text: '' });
  assert.deepEqual(r[3], { text: '' });
  assert.deepEqual(r[5], { text: '' });
  assert.equal(PE.hojasSeguras('no', 2).length, 2);
  assert.equal(Object.getPrototypeOf(r[0]), Object.prototype);
});
const buenoPdf = () => ({ paginas: 40, ratioPdf: 148 / 210, ratioLibro: 148 / 210, titulo: 'Mi libro', tituloPdf: 'Mi libro', textos: ['uno', 'dos'], saltos: [{ ancla: 'cap-1', pagina: 3 }], numeros: { 'cap-1': 3 }, paginasMesa: 40 });
await ok('revisar el PDF: uno bueno no trae ni errores ni avisos', () => {
  assert.deepEqual(RP.revisarPdf(buenoPdf()), { errores: [], avisos: [] });
});
await ok('revisar el PDF: paginas 0, de mas de 300 o raras', () => {
  const claves = (o) => RP.revisarPdf({ ...buenoPdf(), ...o }).errores.map((e) => e.clave);
  assert.deepEqual(claves({ paginas: 0 }), ['edVacio']);
  assert.deepEqual(claves({ paginas: 301 }), ['edLargo']);
  assert.deepEqual(claves({ paginas: 300 }), []);
  assert.deepEqual(claves({ paginas: 1 }), []);
  for (const p of [NaN, -3, 2.5, undefined, null, '40x']) assert.deepEqual(claves({ paginas: p }), ['edVacio'], String(p));
});
await ok('revisar el PDF: otra proporcion, otro titulo, la direccion del Taller impresa, un contenido que salta mal', () => {
  const claves = (o) => RP.revisarPdf({ ...buenoPdf(), ...o }).errores.map((e) => e.clave);
  assert.deepEqual(claves({ ratioPdf: 2 / 3 }), ['edProporcion']);
  assert.deepEqual(claves({ ratioPdf: 148 / 210 * 1.005 }), [], 'un 1 % de margen');
  assert.deepEqual(claves({ ratioPdf: 0 }), ['edVacio']);
  assert.deepEqual(claves({ tituloPdf: 'Otro libro' }), [], 'un titulo distinto NO frena: el navegador puede escribir otro');
  const aviso = RP.revisarPdf({ ...buenoPdf(), tituloPdf: 'Otro libro' }).avisos.find((a) => a.clave === 'edTitulo');
  assert.equal(aviso.pdf, 'Otro libro');
  assert.equal(aviso.libro, 'Mi libro', 'el aviso dice los dos nombres');
  assert.deepEqual(RP.revisarPdf({ ...buenoPdf(), tituloPdf: '  MI   libro ' }).avisos, [], 'mayusculas y espacios no cuentan');
  assert.deepEqual(claves({ textos: ['hola', 'http://localhost:4321/taller-hoja/ 1/40'] }), ['edEncabezado']);
  assert.deepEqual(claves({ textos: ['TALLER-HOJA'] }), ['edEncabezado']);
  assert.deepEqual(claves({ saltos: [{ ancla: 'cap-1', pagina: 4 }] }), ['edContenido']);
  assert.deepEqual(claves({ saltos: [{ ancla: 'otra', pagina: 9 }] }), [], 'un salto que el Taller no conoce no se juzga');
  assert.deepEqual(claves({ saltos: [{ ancla: '__proto__', pagina: 1 }, { ancla: 'constructor', pagina: 1 }] }), []);
  const dos = RP.revisarPdf({ ...buenoPdf(), tituloPdf: 'Otro', textos: ['taller-hoja', 'taller-hoja'] }).errores;
  assert.deepEqual(dos.map((e) => e.clave), ['edEncabezado']);
  assert.equal(dos[0].n, 2);
});
await ok('PDF para imprenta: la hoja impresa crece 6,35 mm en cada medida y el PDF de sangre NO se rechaza', () => {
  const normal = new ConfigPagina({ anchoMm: 148, altoMm: 210 }), imprenta = new ConfigPagina({ anchoMm: 148, altoMm: 210, imprenta: true });
  assert.equal(RP.ratioDeHoja(normal), 148 / 210);
  assert.equal(RP.ratioDeHoja(imprenta), (148 + 6.35) / (210 + 6.35));
  /* el mismo PDF, con la medida de sangre que imprime el Taller (9 pt = 3,175 mm por lado) */
  const pdfDeSangre = (148 + 6.35) / (210 + 6.35);
  assert.deepEqual(RP.revisarPdf({ ...buenoPdf(), ratioPdf: pdfDeSangre, ratioLibro: RP.ratioDeHoja(imprenta) }).errores, []);
  assert.deepEqual(RP.revisarPdf({ ...buenoPdf(), ratioPdf: pdfDeSangre, ratioLibro: RP.ratioDeHoja(normal) }).errores.map((e) => e.clave), ['edProporcion'], 'sin contar la sangre (el error de antes), tambien en A5 se rechazaba: 1,2 %');
  const chico = new ConfigPagina({ anchoMm: 100, altoMm: 150, imprenta: true });
  const pdfChico = (100 + 6.35) / (150 + 6.35);
  assert.deepEqual(RP.revisarPdf({ ...buenoPdf(), ratioPdf: pdfChico, ratioLibro: RP.ratioDeHoja(chico) }).errores, []);
  assert.equal(chico.imprenta, true);
  assert.equal(RP.SANGRE_TOTAL_MM, 2 * 9 * 25.4 / 72);
});
await ok('imagen en el texto: «Centro» es un modo valido (mesa y PDF lo centran), y un modo raro vuelve a «en linea»', () => {
  const con = (modo) => limpiarContenido({ doc: { type: 'doc', content: [{ type: 'imagen', attrs: { ruta: 'taller/x/img/a.png', modo, anchoPct: 40 } }] } }).contenido.doc.content[0].attrs.modo;
  for (const m of ['linea', 'izq', 'centro', 'der']) assert.equal(con(m), m);
  assert.equal(con('medio'), 'linea');
  assert.match(cssLibro({}), /\.libro \.imagen--centro \{ margin: \.3em auto \.5em; \}/);
});
await ok('revisar el PDF: avisos que no frenan (otro numero de hojas que la mesa, sin titulo)', () => {
  const r = RP.revisarPdf({ ...buenoPdf(), paginas: 42, tituloPdf: '' });
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.avisos.map((a) => a.clave), ['edDistintas', 'edSinTitulo']);
});

await ok('repositorio en memoria: ediciones y enlaces con las reglas de la base', async () => {
  const repo = new RepositorioTallerMemoria();
  const ahora = Date.UTC(2026, 10, 14);
  repo.reloj = () => ahora;
  const o = (await repo.crearObra({ titulo: 'L', idioma: 'es', pagina: {}, fuentes: [] })).id;
  const hojas = (n) => Array.from({ length: n }, () => ({ text: 'x' }));
  assert.equal((await repo.crearEdicion({ obraId: 'no', titulo: 'x', paginas: 1, ratio: 0.7, hojas: hojas(1) })).error, 'noExiste');
  for (const malo of [{ paginas: 0, hojas: [] }, { paginas: 301, hojas: hojas(301) }, { paginas: 2, hojas: hojas(1) }, { paginas: 1, hojas: hojas(1), ratio: 9 }, { paginas: 1, hojas: hojas(1), titulo: '' }]) {
    assert.equal((await repo.crearEdicion({ obraId: o, titulo: 'T', paginas: 1, ratio: 0.7, hojas: hojas(1), ...malo })).error, 'lleno', JSON.stringify(malo).slice(0, 40));
  }
  const e = await repo.crearEdicion({ obraId: o, titulo: 'T', paginas: 2, ratio: 0.7, hojas: hojas(2) });
  assert.ok(e.ok);
  assert.equal(e.carpeta, `taller/${o}/ediciones/${e.id}/`);
  const lista = await repo.ediciones(o);
  assert.equal(lista.filas.length, 1);
  assert.equal(lista.filas[0].hojas, undefined, 'la lista no trae las hojas');
  const hash = `\\x${'ab'.repeat(32)}`;
  for (const malo of ['', 'ab', `\\x${'ab'.repeat(31)}`, `\\x${'AB'.repeat(32)}`, null, 5]) assert.equal((await repo.crearEnlace({ edicionId: e.id, hash: malo, vence: E.vencimiento(30, ahora) })).error, 'lleno', String(malo));
  assert.equal((await repo.crearEnlace({ edicionId: 'no', hash, vence: E.vencimiento(30, ahora) })).error, 'noExiste');
  assert.equal((await repo.crearEnlace({ edicionId: e.id, hash, vence: E.vencimiento(30, ahora), nombre: 'x'.repeat(81) })).error, 'lleno');
  assert.equal((await repo.crearEnlace({ edicionId: e.id, hash, vence: new Date(ahora - 1).toISOString() })).error, 'lleno', 'ya vencido');
  const l = await repo.crearEnlace({ edicionId: e.id, hash, nombre: 'Ana', vence: new Date(ahora + 400 * 864e5).toISOString() });
  assert.ok(l.ok);
  assert.equal(Date.parse(l.vence) - ahora, 90 * 864e5, 'nunca mas de 90 dias');
  assert.equal((await repo.crearEnlace({ edicionId: e.id, hash, vence: E.vencimiento(30, ahora) })).error, 'generico', 'la misma huella no se repite');
  const filas = (await repo.enlaces(e.id)).filas;
  assert.equal(filas.length, 1);
  assert.equal(filas[0].hash, undefined, 'la huella no sale de la base');
  assert.equal(filas[0].vistas, 0);
  assert.equal(filas[0].revocado, false);
  assert.equal(repo.buscarEnlace(hash).id, l.id);
  assert.equal((await repo.apagarEnlace('no')).error, 'noExiste');
  assert.ok((await repo.apagarEnlace(l.id)).ok);
  assert.equal((await repo.enlaces(e.id)).filas[0].revocado, true);
  assert.ok((await repo.apagarEnlace(l.id)).ok, 'apagar dos veces sigue apagado');
  assert.ok((await repo.borrarEdicion(e.id)).ok);
  assert.equal((await repo.enlaces(e.id)).filas.length, 0, 'los enlaces se van con su edicion');
  assert.equal((await repo.borrarEdicion(e.id)).error, 'noExiste');
  /* borrar el libro se lleva sus ediciones y enlaces */
  const e2 = await repo.crearEdicion({ obraId: o, titulo: 'T', paginas: 1, ratio: 0.7, hojas: hojas(1) });
  await repo.crearEnlace({ edicionId: e2.id, hash: `\\x${'cd'.repeat(32)}`, vence: E.vencimiento(7, ahora) });
  assert.ok((await repo.borrarObra(o)).ok);
  assert.equal(repo.edicionesM.size, 0);
  assert.equal(repo.enlacesM.size, 0);
});

const R = await import('../src/scripts/contenido/taller/Recursos.js');
const { Libro } = await import('../src/scripts/contenido/Libro.js');
const { RepositorioMemoria } = await import('../src/scripts/contenido/Repositorio.js');
await ok('Recursos: la direccion se propone desde el titulo, y siempre pasa Libro.idValido', () => {
  assert.equal(R.proponerId('Mi Libro Árbol'), 'milibroarbol');
  assert.equal(R.proponerId('  El camino — Año 2  '), 'elcaminoano2');
  assert.equal(R.proponerId('2024 Plan'), 'plan');
  assert.equal(R.proponerId('¿¿¿???'), 'libro');
  assert.equal(R.proponerId(''), 'libro');
  assert.equal(R.proponerId(null), 'libro');
  assert.equal(R.proponerId('x'.repeat(100)).length, 40);
  /* un titulo que daria un nombre protegido nunca se propone tal cual */
  for (const t of ['Ahava', 'AHAVAH', 'Agapi', 'Emet', 'Rhema', 'Agape', 'Top', 'Book', 'Info']) {
    const id = R.proponerId(t);
    assert.ok(Libro.idValido(id), `${t} → ${id}`);
    assert.notEqual(id, t.toLowerCase());
  }
  for (const t of ['Ñandú', 'שלום', '日本語', 'a b-c_d', '---', 'Ça va?']) assert.ok(Libro.idValido(R.proponerId(t)), t);
});
await ok('Recursos: el titulo mide 120 como mucho (se recorta y se avisa), y la pasta sale de la tapa dura de la edicion', () => {
  assert.deepEqual(R.recortarTitulo('  Un   titulo\ncorto '), { texto: 'Un titulo corto', recortado: false });
  const largo = R.recortarTitulo('a'.repeat(200));
  assert.equal(largo.texto.length, 120);
  assert.equal(largo.recortado, true);
  assert.equal(R.recortarTitulo('a'.repeat(120)).recortado, false);
  assert.equal(R.recortarTitulo(null).texto, '');
  assert.equal(R.tipoDeEdicion(true), 'revista');
  assert.equal(R.tipoDeEdicion(false), 'tapa-dura');
  assert.equal(R.tipoDeEdicion(undefined), 'revista');
  assert.deepEqual(R.TEMAS.map((t) => t.id), ['tecnologia', 'teologia', 'contrabando', 'diseno', 'matematicas', 'musica', 'prompts', 'viajes', 'experiencias']);
});
await ok('Recursos: un titulo de 120 letras con un emoji en el borde no se parte (ni lo corta el modelo del libro)', () => {
  const emoji = String.fromCodePoint(0x1F600);
  const mitadAlta = (t) => { const u = t.charCodeAt(t.length - 1); return u >= 0xD800 && u <= 0xDBFF; };
  const mitadBaja = (t) => { const u = t.charCodeAt(0); return u >= 0xDC00 && u <= 0xDFFF; };
  const pega = (n) => `${'a'.repeat(n)}${emoji}${'b'.repeat(40)}`;
  for (const n of [117, 118, 119, 120, 121]) {
    const t = R.recortarTitulo(pega(n));
    assert.ok(t.texto.length <= 120, `${n}: ${t.texto.length}`);
    assert.ok(!mitadAlta(t.texto) && !mitadBaja(t.texto), `${n}: sin mitades de emoji`);
    assert.equal(Libro.deFila({ id: 'x', idioma_original: 'es', titulo: { es: t.texto } }).titulo.es, t.texto, `${n}: el modelo no lo corta`);
  }
  assert.equal(R.recortarTitulo(pega(119)).texto, 'a'.repeat(119), 'el emoji que no cabe entero se va entero');
  assert.equal(R.recortarTitulo(`${'a'.repeat(118)}${emoji}`).texto, `${'a'.repeat(118)}${emoji}`, 'justo 120 unidades: cabe');
  assert.equal(R.recortarTitulo(emoji.repeat(100)).texto.length, 120);
});
await ok('Recursos: un id es de este libro, libre, o no vale (nunca protegido ni de otro)', () => {
  assert.deepEqual(R.veredictoDeId('milibro'), { ok: true, propio: false });
  assert.deepEqual(R.veredictoDeId('milibro', { propio: 'milibro', hayEnBiblioteca: true }), { ok: true, propio: true }, 'el propio siempre');
  assert.deepEqual(R.veredictoDeId('otro', { propio: 'milibro' }), { error: 'idCambia' });
  assert.deepEqual(R.veredictoDeId('milibro', { hayOtraObra: true }), { error: 'idOcupado' });
  assert.deepEqual(R.veredictoDeId('milibro', { hayEnBiblioteca: true }), { error: 'idOcupado' });
  for (const id of ['ahava', 'ahavah', 'agapi', 'agape', 'emet', 'rhema', 'top', 'flip', 'Ahava', '', null, 'con-guion']) assert.deepEqual(R.veredictoDeId(id, { propio: id }), { error: 'idNoValido' }, String(id));
});
/* Un backend de mentira con Taller y Recursos en memoria, como la demo */
function beDeMemoria() {
  const taller = new RepositorioTallerMemoria();
  const libros = new RepositorioMemoria(Libro);
  const archivos = new Map();
  taller.libroOcupado = async (id) => libros.filas.has(id) || libros.borradores.has(id);
  taller.copiarArchivo = async (o, d) => { if (!archivos.has(o)) return { error: 'red' }; archivos.set(d, archivos.get(o)); return { ok: true }; };
  taller.quitarArchivoRecursos = async (r) => { archivos.delete(r); return { ok: true }; };
  return { taller, libros, archivos, be: { taller, contenido: { repositorio: () => libros } } };
}
async function conEdicion(m, { titulo = 'Mi libro', blando = true } = {}) {
  const o = (await m.taller.crearObra({ titulo, idioma: 'es', pagina: {}, fuentes: [] })).id;
  const e = await m.taller.crearEdicion({ obraId: o, titulo, idioma: 'es', paginas: 1, ratio: 0.7, blando, hojas: [{ text: '' }] });
  m.archivos.set(`taller/${o}/ediciones/${e.id}/original.pdf`, 'PDF');
  return { o, e: e.id };
}
await ok('Recursos: publicar crea la fila (publicado, pasta por la tapa dura), copia el PDF a libros/<id>/<idioma>-<azar>.pdf y vincula', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m, { blando: false });
  const r = await R.publicarLibro({ be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', tema: 'teologia', titulo: 'Mi libro', blando: false });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.reemplaza, false);
  const fila = m.libros.filas.get('milibro');
  assert.equal(fila.publicado, true);
  assert.equal(fila.tipo, 'tapa-dura');
  assert.equal(fila.seccion, 'teologia');
  assert.equal(fila.idioma_original, 'es');
  assert.deepEqual(fila.titulo, { es: 'Mi libro' });
  assert.match(fila.pdf.es, /^libros\/milibro\/es-[a-f0-9]{12}\.pdf$/);
  assert.ok(Libro.esPdfDe(fila.pdf.es, 'milibro', 'es'));
  assert.ok(m.archivos.has(fila.pdf.es), 'el PDF se copio');
  assert.equal(m.archivos.get(fila.pdf.es), 'PDF');
  assert.deepEqual(await m.taller.libroDe(o), { ok: true, libroId: 'milibro' });
  assert.equal(m.taller.enlacesM.size, 0, 'publicar no crea enlaces privados');
});
await ok('Recursos: la pasta blanda es «revista»; un titulo largo se recorta; sin tema o sin titulo no se publica', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m, { titulo: 'T'.repeat(190), blando: true });
  const base = { be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', blando: true };
  assert.equal((await R.publicarLibro({ ...base, tema: 'nada', titulo: 'x' })).error, 'temaNoExiste');
  assert.equal((await R.publicarLibro({ ...base, tema: 'musica', titulo: '   ' })).error, 'tituloFalta');
  assert.equal(m.libros.filas.size, 0);
  assert.equal(m.archivos.size, 1, 'nada se copio');
  const r = await R.publicarLibro({ ...base, tema: 'musica', titulo: 'T'.repeat(190) });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.recortado, true);
  assert.equal(m.libros.filas.get('milibro').titulo.es.length, 120);
  assert.equal(m.libros.filas.get('milibro').tipo, 'revista');
});
await ok('Recursos: publicar otra edicion REEMPLAZA el mismo libro (mismo id), conserva lo demas, quita el PDF anterior; el id no cambia', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m);
  const a = await R.publicarLibro({ be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', tema: 'teologia', titulo: 'Primero', blando: true });
  assert.ok(a.ok);
  const primera = m.libros.filas.get('milibro');
  /* el fundador le puso un subtitulo y etiquetas en Developer-Mode */
  m.libros.filas.set('milibro', { ...primera, subtitulo: { es: 'Un subtitulo' }, etiquetas: ['uno'], orden: 3 });
  const e2 = await m.taller.crearEdicion({ obraId: o, titulo: 'Segundo', idioma: 'es', paginas: 1, ratio: 0.7, blando: false, hojas: [{ text: '' }] });
  m.archivos.set(`taller/${o}/ediciones/${e2.id}/original.pdf`, 'PDF2');
  const b = await R.publicarLibro({ be: m.be, obraId: o, edicionId: e2.id, libroId: 'milibro', lang: 'es', tema: 'diseno', titulo: 'Segundo', blando: false });
  assert.ok(b.ok, JSON.stringify(b));
  assert.equal(b.reemplaza, true);
  assert.equal(b.sueltos, 0);
  assert.equal(m.libros.filas.size, 1, 'no crea otro libro');
  const f = m.libros.filas.get('milibro');
  assert.equal(f.titulo.es, 'Primero', 'E4a: despues de la primera vez el titulo es de Developer-Mode: el Taller solo cambia el PDF');
  assert.equal(f.seccion, 'teologia', 'E4a: el tema tambien se conserva');
  assert.equal(f.tipo, 'revista', 'E3: republicar sin pedir otro tipo conserva el que ya tenia en Recursos (la edicion ya no lo pisa)');
  assert.notEqual(f.pdf.es, primera.pdf.es, 'un PDF nuevo, con otro trozo al azar');
  assert.equal(m.archivos.get(f.pdf.es), 'PDF2');
  assert.ok(!m.archivos.has(primera.pdf.es), 'el PDF anterior de ese idioma se quito del cajon');
  assert.deepEqual(f.subtitulo, { es: 'Un subtitulo' });
  assert.deepEqual(f.etiquetas, ['uno']);
  assert.equal(f.publicado, true);
  /* el id es de este libro y no cambia */
  const c = await R.publicarLibro({ be: m.be, obraId: o, edicionId: e2.id, libroId: 'otroid', lang: 'es', tema: 'diseno', titulo: 'x', blando: true });
  assert.equal(c.error, 'idCambia');
});
await ok('Recursos: no se pisa el libro de otro, ni uno del codigo, ni una edicion ajena', async () => {
  const m = beDeMemoria();
  const uno = await conEdicion(m, { titulo: 'Uno' }), dos = await conEdicion(m, { titulo: 'Dos' });
  const pub = (x, id, extra = {}) => R.publicarLibro({ be: m.be, obraId: x.o, edicionId: x.e, libroId: id, lang: 'es', tema: 'musica', titulo: 'T', blando: true, ...extra });
  assert.ok((await pub(uno, 'libroa')).ok);
  /* otro libro del Taller quiere ese id */
  assert.equal((await pub(dos, 'libroa')).error, 'idOcupado');
  /* un libro de Recursos que hizo el fundador a mano, publicado, quitado o en borrador */
  m.libros.filas.set('aparte', { ...m.libros.filas.get('libroa'), id: 'aparte' });
  m.libros.borradores.set('mediohecho', { id: 'mediohecho', clase: null, fila: {} });
  assert.equal((await pub(dos, 'aparte')).error, 'idOcupado');
  assert.equal((await pub(dos, 'mediohecho')).error, 'idOcupado');
  for (const id of ['ahava', 'ahavah', 'agapi', 'agape', 'emet', 'rhema', 'top', 'Mal', 'a-b', '']) assert.equal((await pub(dos, id)).error, 'idNoValido', id);
  /* la edicion de otro libro */
  assert.equal((await pub(dos, 'librob', { edicionId: uno.e })).error, 'noExiste');
  assert.equal(m.libros.filas.size, 2);
  assert.equal([...m.libros.filas.keys()].sort().join(), 'aparte,libroa');
  assert.equal((await m.taller.libroDe(dos.o)).libroId, '', 'el que fallo no se quedo con ningun id');
  assert.ok((await pub(dos, 'librob')).ok);
});
await ok('Recursos: un id que llega entre medias NO se pisa (idOcupado), y no queda ni PDF copiado ni vinculo', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m);
  const listar = m.libros.listar.bind(m.libros);
  /* alguien crea «milibro» justo despues de mirar que estaba libre */
  m.libros.listar = async () => { const r = await listar(); m.libros.filas.set('milibro', { id: 'milibro', publicado: true, titulo: { es: 'AJENO' } }); return r; };
  const r = await R.publicarLibro({ be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', tema: 'musica', titulo: 'T', blando: true });
  assert.equal(r.error, 'idOcupado');
  assert.deepEqual(m.libros.filas.get('milibro').titulo, { es: 'AJENO' }, 'no se sobrescribio');
  assert.deepEqual([...m.archivos.keys()].filter((k) => k.startsWith('libros/')), [], 'el PDF copiado se quito');
  assert.deepEqual(await m.taller.libroDe(o), { ok: true, libroId: '' }, 'el vinculo nuevo se solto');
  /* el repositorio, solo: «nuevo» no pisa; sin «nuevo» reemplaza */
  const libro = new Libro({ id: 'otrolib', idiomaOriginal: 'es', seccion: 'musica', tipo: 'revista', titulo: { es: 'A' }, pdf: { es: 'libros/otrolib/es-aaaaaa.pdf' }, publicado: true });
  assert.ok((await m.libros.publicar(libro, { nuevo: true })).ok);
  assert.equal((await m.libros.publicar(libro, { nuevo: true })).error, 'repetido');
  assert.ok((await m.libros.publicar(libro)).ok, 'sin `nuevo` se reemplaza: asi se edita algo ya publicado');
});
await ok('Recursos: un borrador pendiente en Developer-Mode NO se pisa en silencio; y una edicion que ya no es la ultima, tampoco', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m);
  const pub = (extra = {}) => R.publicarLibro({ be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', tema: 'musica', titulo: 'T', blando: true, ...extra });
  assert.ok((await pub()).ok);
  m.libros.borradores.set('milibro', { id: 'milibro', clase: null, fila: { titulo: { es: 'Mi borrador' } } });
  const antes = JSON.stringify([...m.libros.filas.values()]);
  assert.equal((await pub()).error, 'hayBorrador');
  assert.equal(JSON.stringify([...m.libros.filas.values()]), antes, 'lo publicado no cambio');
  assert.ok(m.libros.borradores.has('milibro'), 'el borrador sigue ahi');
  assert.equal([...m.archivos.keys()].filter((k) => k.startsWith('libros/')).length, 1, 'no se copio otro PDF');
  m.libros.borradores.delete('milibro');
  /* una edicion mas nueva */
  const e2 = await m.taller.crearEdicion({ obraId: o, titulo: 'Mi libro', idioma: 'es', paginas: 1, ratio: 0.7, hojas: [{ text: '' }] });
  m.archivos.set(`taller/${o}/ediciones/${e2.id}/original.pdf`, 'PDF2');
  assert.equal((await pub()).error, 'edicionNueva');
  assert.ok((await pub({ edicionId: e2.id })).ok);
});
await ok('Recursos: si publicar falla despues de copiar, no queda el PDF; y solo se quita un PDF de ESTE libro, por su ruta exacta', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m);
  m.libros.publicar = async () => ({ error: 'red' });
  const r = await R.publicarLibro({ be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', tema: 'musica', titulo: 'T', blando: true });
  assert.equal(r.error, 'red');
  assert.deepEqual([...m.archivos.keys()].filter((k) => k.startsWith('libros/')), []);
  assert.equal((await m.taller.libroDe(o)).libroId, '');
  /* quitar un PDF: solo de este libro vinculado */
  const m2 = beDeMemoria();
  const x = await conEdicion(m2);
  assert.ok((await R.publicarLibro({ be: m2.be, obraId: x.o, edicionId: x.e, libroId: 'milibro', lang: 'es', tema: 'musica', titulo: 'T', blando: true })).ok);
  m2.archivos.set('libros/otro/es.pdf', 'X');
  const q = (ruta, id = 'milibro') => m2.taller.quitarPdfDeRecursos(x.o, id, ruta);
  for (const ruta of ['libros/otro/es.pdf', 'libros/milibro/../otro/es.pdf', 'taller/x/original.pdf', 'libros/milibro/es.png', 'libros/milibro/', '', null, 'libros/milibro/xx-no.pdf', 'libros/milibro/es-abc.pdf']) assert.equal((await q(ruta)).error, 'archivoRuta', String(ruta));
  assert.equal((await q('libros/otro/es.pdf', 'otro')).error, 'idNoVinculado');
  assert.ok(m2.archivos.has('libros/otro/es.pdf'), 'el de otro libro sigue');
  assert.equal(R.nombrePdfDeRecursos('milibro', 'libros/milibro/es-abcdef123456.pdf'), 'milibro/es-abcdef123456.pdf');
  assert.equal(R.nombrePdfDeRecursos('milibro', 'libros/milibro/es.pdf'), 'milibro/es.pdf');
  assert.equal(R.nombrePdfDeRecursos('ahava', 'libros/ahava/es.pdf'), null, 'ni uno del codigo');
});
await ok('Recursos: «Quitar de Recursos» deja el libro sin publicar (el PDF ya no se baja) y no borra nada', async () => {
  const m = beDeMemoria();
  const { o, e } = await conEdicion(m);
  assert.equal((await R.quitarDeRecursos({ be: m.be, obraId: o })).error, 'noExiste', 'sin libro en Recursos');
  assert.ok((await R.publicarLibro({ be: m.be, obraId: o, edicionId: e, libroId: 'milibro', lang: 'es', tema: 'musica', titulo: 'T', blando: true })).ok);
  assert.ok((await R.quitarDeRecursos({ be: m.be, obraId: o })).ok);
  assert.equal(m.libros.filas.get('milibro').publicado, false);
  assert.ok(m.archivos.has(m.libros.filas.get('milibro').pdf.es), 'el archivo sigue: solo se corta la descarga');
  /* borrar la edicion o el libro del Taller no toca Recursos */
  await m.taller.borrarEdicion(e);
  await m.taller.borrarObra(o);
  assert.ok(m.libros.filas.has('milibro'));
  /* se puede volver a publicar y sale otra vez */
  const m2 = beDeMemoria();
  const x = await conEdicion(m2);
  await R.publicarLibro({ be: m2.be, obraId: x.o, edicionId: x.e, libroId: 'otrolib', lang: 'es', tema: 'musica', titulo: 'T', blando: true });
  await R.quitarDeRecursos({ be: m2.be, obraId: x.o });
  assert.ok((await R.publicarLibro({ be: m2.be, obraId: x.o, edicionId: x.e, libroId: 'otrolib', lang: 'es', tema: 'musica', titulo: 'T', blando: true })).ok);
  assert.equal(m2.libros.filas.get('otrolib').publicado, true);
});
/* R2 · «Actualizar también Recursos» al subir la edicion del dia (contenido/taller/ActualizarRecursos.js) */
const AR = await import('../src/scripts/contenido/taller/ActualizarRecursos.js');
async function libroEnRecursos(m, extra = {}) {
  const x = await conEdicion(m, { titulo: 'Jesús es la Razón', blando: true });
  const p = await R.publicarLibro({ be: m.be, obraId: x.o, edicionId: x.e, libroId: 'jesusrazon', lang: 'es', tema: 'teologia', titulo: 'Jesús es la Razón', blando: true, ...extra });
  assert.ok(p.ok, JSON.stringify(p));
  return x;
}
async function edicionNueva(m, o, { blando = true, titulo = 'Jesús es la Razón · día 2' } = {}) {
  const e = await m.taller.crearEdicion({ obraId: o, titulo, idioma: 'es', paginas: 1, ratio: 0.7, blando, hojas: [{ text: '' }] });
  m.archivos.set(`taller/${o}/ediciones/${e.id}/original.pdf`, `PDF-${e.id}`);
  return e.id;
}
const pedir = (m, o, e, extra = {}) => ({ be: m.be, obraId: o, edicionId: e, lang: 'es', tituloEdicion: 'Jesús es la Razón · día 2', blando: true, ...extra });
await ok('R2: casilla solo si la obra YA esta en Recursos (publicada); sin libro, quitada o sin poder saberlo, no hay casilla', async () => {
  const m = beDeMemoria();
  const sin = await conEdicion(m);
  assert.deepEqual(await AR.datosDeRecursos({ be: m.be, obraId: sin.o, lang: 'es', tituloEdicion: 'x' }), { casilla: false });
  const x = await libroEnRecursos(m);
  const d = await AR.datosDeRecursos({ be: m.be, obraId: x.o, lang: 'es', tituloEdicion: 'otro' });
  assert.deepEqual(d, { casilla: true, libroId: 'jesusrazon', tema: 'teologia', titulo: 'Jesús es la Razón' }, 'lee tema y titulo de la fila de Recursos, no de la edicion');
  /* en Recursos solo esta en español: una edicion en ingles NO lo publica en silencio en otro idioma */
  assert.deepEqual(await AR.datosDeRecursos({ be: m.be, obraId: x.o, lang: 'en', tituloEdicion: 'x' }), { casilla: false, libroId: 'jesusrazon', otroIdioma: true });
  const eEn = await edicionNueva(m, x.o);
  assert.equal((await AR.actualizarRecursos(pedir(m, x.o, eEn, { lang: 'en' }))).error, 'otroIdioma');
  /* quitada de Recursos: no se vuelve a publicar en silencio */
  await R.quitarDeRecursos({ be: m.be, obraId: x.o });
  assert.deepEqual(await AR.datosDeRecursos({ be: m.be, obraId: x.o, lang: 'es', tituloEdicion: 'x' }), { casilla: false, libroId: 'jesusrazon', quitado: true });
  /* no se puede leer el vinculo: sin casilla */
  const mal = { ...m.be, taller: { libroDe: async () => ({ error: 'red' }) } };
  assert.equal((await AR.datosDeRecursos({ be: mal, obraId: x.o, lang: 'es', tituloEdicion: 'x' })).casilla, false);
  for (const be of [null, {}, { taller: {} }]) assert.equal((await AR.datosDeRecursos({ be, obraId: x.o, lang: 'es', tituloEdicion: 'x' })).casilla, false);
});
await ok('R2: exito. Reemplaza el mismo libro con la edicion nueva, con el tema, el titulo y el tipo que ya tenia', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  const viejo = m.libros.filas.get('jesusrazon').pdf.es;
  const e2 = await edicionNueva(m, x.o, { blando: false });
  const r = await AR.actualizarRecursos(pedir(m, x.o, e2, { blando: false }));
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.reemplaza, true);
  const fila = m.libros.filas.get('jesusrazon');
  assert.equal(fila.titulo.es, 'Jesús es la Razón', 'el titulo de Recursos no cambia con el del PDF');
  assert.equal(fila.seccion, 'teologia');
  assert.equal(fila.tipo, 'revista', 'E3: la casilla no cambia el tipo (el de Recursos manda, aunque la edicion nueva sea de tapa dura)');
  assert.equal(fila.publicado, true);
  assert.notEqual(fila.pdf.es, viejo);
  assert.equal(m.archivos.get(fila.pdf.es), `PDF-${e2}`, 'copio el PDF de la edicion nueva');
  assert.ok(!m.archivos.has(viejo), 'el PDF anterior se quito');
  assert.equal(m.libros.filas.size, 1);
  assert.equal(m.taller.enlacesM.size, 0, 'no toca enlaces privados');
  const res = AR.resumenDeActualizar(r);
  assert.deepEqual([res.ok, res.clave, res.reintentar], [true, 'cpRecursosListo', false]);
});
await ok('R2: si Recursos falla, la edicion sigue subida, nada queda a medias, y «Reintentar» publica SOLO Recursos con esa misma edicion', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  const e2 = await edicionNueva(m, x.o);
  const filaAntes = JSON.stringify(m.libros.filas.get('jesusrazon'));
  const publicarReal = m.libros.publicar.bind(m.libros);
  m.libros.publicar = async () => ({ error: 'red' });
  const r = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.equal(r.error, 'red');
  assert.equal(JSON.stringify(m.libros.filas.get('jesusrazon')), filaAntes, 'lo publicado no cambio');
  assert.equal([...m.archivos.keys()].filter((k) => k.startsWith('libros/')).length, 1, 'no quedo un PDF copiado de mas');
  assert.equal((await m.taller.ediciones(x.o)).filas.length, 2, 'la edicion subida sigue ahi');
  const res = AR.resumenDeActualizar(r);
  assert.deepEqual([res.ok, res.clave, res.reintentar], [false, 'cpRecursosFalla', true]);
  /* Reintentar: la misma edicion, solo Recursos */
  m.libros.publicar = publicarReal;
  const total = (await m.taller.ediciones(x.o)).filas.length;
  const otra = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.ok(otra.ok, JSON.stringify(otra));
  assert.equal((await m.taller.ediciones(x.o)).filas.length, total, 'no se subio otra edicion');
  assert.equal(m.archivos.get(m.libros.filas.get('jesusrazon').pdf.es), `PDF-${e2}`);
});
await ok('R2: si entre medias hay una edicion mas nueva, sale edicionNueva en llano y no se reintenta; un borrador tampoco', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  const e2 = await edicionNueva(m, x.o);
  const e3 = await edicionNueva(m, x.o, { titulo: 'tercera' });
  const filaAntes = JSON.stringify(m.libros.filas.get('jesusrazon'));
  const r = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.equal(r.error, 'edicionNueva');
  assert.equal(JSON.stringify(m.libros.filas.get('jesusrazon')), filaAntes);
  const res = AR.resumenDeActualizar(r);
  assert.deepEqual([res.ok, res.clave, res.detalle, res.reintentar], [false, 'cpRecursosFalla', 'rcEdicionNueva', false]);
  assert.ok((await AR.actualizarRecursos(pedir(m, x.o, e3))).ok, 'con la ultima si');
  m.libros.borradores.set('jesusrazon', { id: 'jesusrazon', clase: null, fila: { titulo: { es: 'borrador' } } });
  const e4 = await edicionNueva(m, x.o, { titulo: 'cuarta' });
  const b = AR.resumenDeActualizar(await AR.actualizarRecursos(pedir(m, x.o, e4)));
  assert.deepEqual([b.ok, b.detalle, b.reintentar], [false, 'rcHayBorrador', false]);
});
await ok('R2: si no se puede leer como esta en Recursos, no publica nada y lo explica; sin libro o quitado, tampoco', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  const e2 = await edicionNueva(m, x.o);
  const filaAntes = JSON.stringify(m.libros.filas.get('jesusrazon'));
  const listar = m.libros.listar.bind(m.libros);
  m.libros.listar = async () => ({ error: 'red', entradas: [] });
  const r = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.equal(r.error, 'noLeo');
  assert.equal(JSON.stringify(m.libros.filas.get('jesusrazon')), filaAntes);
  assert.equal([...m.archivos.keys()].filter((k) => k.startsWith('libros/')).length, 1, 'no copio nada');
  const res = AR.resumenDeActualizar(r);
  assert.deepEqual([res.ok, res.detalle], [false, 'cpRecursosNoLeo']);
  assert.equal(res.reintentar, true, 'sin red puede ser pasajero');
  m.libros.listar = listar;
  /* sin libro_id */
  const s = await conEdicion(m);
  assert.equal((await AR.actualizarRecursos(pedir(m, s.o, s.e))).error, 'sinLibro');
  assert.equal(m.libros.filas.size, 1);
  /* quitado */
  await R.quitarDeRecursos({ be: m.be, obraId: x.o });
  const q = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.equal(q.error, 'quitado');
  assert.equal(m.libros.filas.get('jesusrazon').publicado, false, 'no se vuelve a publicar en silencio');
  assert.deepEqual([AR.resumenDeActualizar(q).detalle, AR.resumenDeActualizar(q).reintentar], ['cpRecursosQuitado', false]);
});
await ok('R2: solo se reintenta lo pasajero; los textos nuevos existen, son claros y la UI solo llama a la funcion', async () => {
  for (const e of ['red', 'generico']) assert.equal(AR.resumenDeActualizar({ error: e }).reintentar, true, e);
  for (const e of ['edicionNueva', 'hayBorrador', 'quitado', 'sinLibro', 'invalido', 'idOcupado', 'permiso', 'base', 'temaNoExiste']) assert.equal(AR.resumenDeActualizar({ error: e }).reintentar, false, e);
  assert.equal(AR.resumenDeActualizar(null).ok, false);
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const tx = PORTAL_TEXTOS.es.panel.taller;
  const fs = await import('node:fs');
  const ui = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/taller/Publicar.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../src/components/portal/dev/Taller.astro', import.meta.url), 'utf8');
  for (const m of ui.matchAll(/\btx\.(cpRecursos[A-Za-z0-9]+)\b/g)) assert.ok(typeof tx[m[1]] === 'string' && tx[m[1]], m[1]);
  for (const k of ['cpRecursosActualizar', 'cpRecursosActualizando', 'cpRecursosListo', 'cpRecursosFalla', 'cpRecursosReintentar', 'cpRecursosNoLeo', 'cpRecursosQuitado']) assert.ok(tx[k], k);
  assert.equal(tx.cpRecursosActualizar, 'Actualizar también Recursos (lo ve todo el mundo)');
  assert.match(tx.cpRecursosListo, /^Listo\. El enlace privado ya lo tiene/);
  assert.match(tx.cpRecursosListo, /«Actualizar la web»/);
  assert.equal(tx.cpRecursosFalla, 'El enlace privado ya está al día. Recursos no se pudo actualizar.');
  assert.equal(tx.cpRecursosReintentar, 'Reintentar');
  for (const k of ['cpRecursosListo', 'cpRecursosFalla', 'cpRecursosNoLeo', 'cpRecursosQuitado']) assert.ok(!/\bCEO\b|JSON|backend|API|bucket|SQL/i.test(tx[k]), `sin tecnicismos: ${k}`);
  /* la frase completa: lo que SI quedo hecho, y despues lo que no, con su motivo */
  const dicho = (r) => AR.textoDeActualizar(AR.resumenDeActualizar(r), r, tx, (k) => `[${k}]`);
  assert.equal(dicho({ ok: true }), tx.cpRecursosListo);
  assert.ok(dicho({ ok: true, sueltos: 2 }).endsWith('Quedaron 2 archivos sueltos. Solo ocupan espacio.'));
  assert.equal(dicho({ error: 'red' }), `${tx.cpRecursosFalla} [red]`);
  assert.equal(dicho({ error: 'generico' }), tx.cpRecursosFalla);
  assert.equal(dicho({ error: 'edicionNueva' }), `${tx.cpRecursosFalla} ${tx.rcEdicionNueva}`);
  assert.equal(dicho({ error: 'noLeo' }), `${tx.cpRecursosFalla} ${tx.cpRecursosNoLeo}`);
  assert.match(dicho({ error: 'edicionNueva' }), /^El enlace privado ya está al día\. Recursos no se pudo actualizar\. Hay una edición más nueva/);
  assert.match(ui, /actualizarRecursos\(/, 'Publicar.js llama a la funcion');
  assert.ok(!/publicarLibro\(/.test(fs.readFileSync(new URL('../src/scripts/portal/panel/dev/taller/Publicar.js', import.meta.url), 'utf8')), 'la UI no hace las cuentas ella misma');
});
await ok('Recursos: la ventana trae todos sus textos y no nombra palabras prohibidas en el portal', async () => {
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const tx = PORTAL_TEXTOS.es.panel.taller;
  const fs = await import('node:fs');
  const fuente = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/taller/PublicarRecursos.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../src/components/portal/dev/Taller.astro', import.meta.url), 'utf8');
  for (const m of fuente.matchAll(/\btx\.(rc[A-Za-z0-9]+|borrarRecursos|cpRecursosQuedo)\b/g)) assert.ok(typeof tx[m[1]] === 'string' && tx[m[1]], m[1]);
  assert.match(tx.rcPublicoAviso, /Recursos es público: cualquiera podrá bajar el PDF completo de «\{id\}»/);
  assert.match(tx.rcQuitado, /próxima madrugada, hacia las 5:00 \(hora de Colombia\)/);
  assert.match(tx.rcQuitado, /«Actualizar la web»/);
  for (const k of ['rcListo', 'rcReemplazado']) { assert.match(tx[k], /cada madrugada, hacia las 5:00 \(hora de Colombia\)/); assert.match(tx[k], /«Actualizar la web»/); }
  assert.ok(!/localStorage|sessionStorage|innerHTML|insertAdjacentHTML|eval\(|document\.write/.test(fuente));
  assert.match(tx.borrarRecursos, /NO lo quita de Recursos/);
});
/* E3 · «¿Cómo es tu libro?»: revista o tapa dura, facil de elegir y de cambiar sin subir el PDF otra vez */
const TL = await import('../src/scripts/contenido/taller/TipoLibro.js');
const tipoEnRecursos = (m, id) => m.libros.filas.get(id).tipo;
await ok('E3 · primera publicacion: sin tipo, sale de la edicion; con tipo, manda el tipo', async () => {
  const a = beDeMemoria(), xa = await conEdicion(a, { blando: false });
  assert.ok((await R.publicarLibro({ be: a.be, obraId: xa.o, edicionId: xa.e, libroId: 'unlibro', lang: 'es', tema: 'teologia', titulo: 'Uno', blando: false })).ok);
  assert.equal(tipoEnRecursos(a, 'unlibro'), 'tapa-dura');
  const b = beDeMemoria(), xb = await conEdicion(b, { blando: true });
  assert.ok((await R.publicarLibro({ be: b.be, obraId: xb.o, edicionId: xb.e, libroId: 'unlibro', lang: 'es', tema: 'teologia', titulo: 'Uno', blando: true })).ok);
  assert.equal(tipoEnRecursos(b, 'unlibro'), 'revista');
  const c = beDeMemoria(), xc = await conEdicion(c, { blando: true });
  assert.ok((await R.publicarLibro({ be: c.be, obraId: xc.o, edicionId: xc.e, libroId: 'unlibro', lang: 'es', tema: 'teologia', titulo: 'Uno', blando: true, tipo: 'tapa-dura' })).ok);
  assert.equal(tipoEnRecursos(c, 'unlibro'), 'tapa-dura', 'si se pide otro tipo, se usa ese aunque la edicion sea blanda');
});
await ok('E3 · republicar sin tipo conserva el de Recursos; con otro tipo lo cambia; despues se vuelve a conservar', async () => {
  const m = beDeMemoria(), x = await conEdicion(m, { blando: true });
  const pub = (e, extra) => R.publicarLibro({ be: m.be, obraId: x.o, edicionId: e, libroId: 'unlibro', lang: 'es', tema: 'teologia', titulo: 'Uno', ...extra });
  assert.ok((await pub(x.e, { blando: true })).ok);
  assert.equal(tipoEnRecursos(m, 'unlibro'), 'revista');
  const e2 = await edicionNueva(m, x.o, { blando: false });
  assert.ok((await pub(e2, { blando: false })).ok);
  assert.equal(tipoEnRecursos(m, 'unlibro'), 'revista', 'una edicion de tapa dura no cambia lo que ya tiene Recursos');
  const e3 = await edicionNueva(m, x.o, { blando: false });
  const r = await pub(e3, { blando: false, tipo: 'tapa-dura' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(tipoEnRecursos(m, 'unlibro'), 'tapa-dura', 'pedido a proposito: cambia');
  const e4 = await edicionNueva(m, x.o, { blando: true });
  assert.ok((await pub(e4, { blando: true })).ok);
  assert.equal(tipoEnRecursos(m, 'unlibro'), 'tapa-dura', 'y vuelve a conservarse');
  assert.equal(m.libros.filas.size, 1);
});
await ok('E3 · solo se acepta un tipo de las tarjetas (o el que el libro ya tiene): lo demas se ignora y rige la regla de siempre', async () => {
  for (const tipo of ['zzz', 'Revista', '<b>', 7, false, 'comic', {}]) {
    const m = beDeMemoria(), x = await conEdicion(m, { blando: false });
    const r = await R.publicarLibro({ be: m.be, obraId: x.o, edicionId: x.e, libroId: 'unlibro', lang: 'es', tema: 'teologia', titulo: 'Uno', blando: false, tipo });
    assert.ok(r.ok, `${String(tipo)} ${JSON.stringify(r)}`);
    assert.equal(tipoEnRecursos(m, 'unlibro'), 'tapa-dura', `pedir ${JSON.stringify(tipo)} en un libro nuevo no lo guarda: sale el de la edicion`);
  }
  /* pedir «comic» en un libro nuevo blando tampoco da comic */
  const n = beDeMemoria(), xn = await conEdicion(n, { blando: true });
  assert.ok((await R.publicarLibro({ be: n.be, obraId: xn.o, edicionId: xn.e, libroId: 'unlibro', lang: 'es', tema: 'teologia', titulo: 'Uno', blando: true, tipo: 'comic' })).ok);
  assert.equal(tipoEnRecursos(n, 'unlibro'), 'revista');
  /* un libro que YA es comic puede volver a pedir comic (es lo que manda el selector sin tocar); pero no se le pone a uno que es revista */
  const c = beDeMemoria(), xc = await libroEnRecursos(c);
  assert.equal(tipoEnRecursos(c, 'jesusrazon'), 'revista');
  const e2 = await edicionNueva(c, xc.o, { blando: true });
  assert.ok((await R.publicarLibro({ be: c.be, obraId: xc.o, edicionId: e2, libroId: 'jesusrazon', lang: 'es', tema: 'teologia', titulo: 'J', blando: true, tipo: 'comic' })).ok);
  assert.equal(tipoEnRecursos(c, 'jesusrazon'), 'revista', 'un revista no se vuelve comic por pedirlo');
  assert.equal(R.tipoParaLibro({ tipo: 'comic', previo: { tipo: 'comic' }, blando: false }), 'comic');
  assert.equal(R.tipoParaLibro({ tipo: 'tapa-dura', previo: { tipo: 'comic' }, blando: true }), 'tapa-dura');
  assert.equal(R.tipoParaLibro({ tipo: 'zzz', previo: null, blando: true }), 'revista');
});
await ok('E3 · la casilla «Actualizar tambien Recursos» (R2) no cambia el tipo, sea revista o tapa dura', async () => {
  for (const [antes, blandoNuevo] of [['revista', false], ['tapa-dura', true]]) {
    const m = beDeMemoria();
    const x = await libroEnRecursos(m, { tipo: antes });
    assert.equal(tipoEnRecursos(m, 'jesusrazon'), antes);
    const e2 = await edicionNueva(m, x.o, { blando: blandoNuevo });
    const r = await AR.actualizarRecursos(pedir(m, x.o, e2, { blando: blandoNuevo }));
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal(tipoEnRecursos(m, 'jesusrazon'), antes, `R2 conserva ${antes}`);
  }
});
await ok('E3 · un libro con «comic» no se rompe: se conserva al republicar y al actualizar, y se puede cambiar a proposito', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  m.libros.filas.set('jesusrazon', { ...m.libros.filas.get('jesusrazon'), tipo: 'comic' });
  const d = await AR.datosDeRecursos({ be: m.be, obraId: x.o, lang: 'es', tituloEdicion: 'x' });
  assert.equal(d.casilla, true, 'el libro con comic se lee bien');
  const e2 = await edicionNueva(m, x.o, { blando: false });
  assert.ok((await AR.actualizarRecursos(pedir(m, x.o, e2, { blando: false }))).ok);
  assert.equal(tipoEnRecursos(m, 'jesusrazon'), 'comic', 'R2 no lo toca');
  const e3 = await edicionNueva(m, x.o, { blando: false });
  assert.ok((await R.publicarLibro({ be: m.be, obraId: x.o, edicionId: e3, libroId: 'jesusrazon', lang: 'es', tema: 'teologia', titulo: 'J', blando: false })).ok);
  assert.equal(tipoEnRecursos(m, 'jesusrazon'), 'comic', 'republicar sin tipo tampoco');
  const e4 = await edicionNueva(m, x.o, { blando: true });
  assert.ok((await R.publicarLibro({ be: m.be, obraId: x.o, edicionId: e4, libroId: 'jesusrazon', lang: 'es', tema: 'teologia', titulo: 'J', blando: true, tipo: 'tapa-dura' })).ok);
  assert.equal(tipoEnRecursos(m, 'jesusrazon'), 'tapa-dura');
});
await ok('E3 · TipoLibro: solo dos tarjetas, «comic» se ve como revista (es de pasta blanda) pero se conserva si nadie lo toca', () => {
  assert.deepEqual(TL.TIPOS_ELEGIBLES, ['revista', 'tapa-dura']);
  assert.equal(TL.tipoVisible('revista'), 'revista');
  assert.equal(TL.tipoVisible('tapa-dura'), 'tapa-dura');
  assert.equal(TL.tipoVisible('comic'), 'revista', 'el comic es de pasta blanda: se muestra como revista');
  for (const raro of ['', null, undefined, 'zzz', 3, {}]) assert.equal(TL.tipoVisible(raro), '', `no se inventa un tipo: ${String(raro)}`);
  assert.equal(TL.tipoReal('revista', 'comic'), 'comic', 'sin tocar nada, el comic sigue siendo comic');
  assert.equal(TL.tipoReal('tapa-dura', 'comic'), 'tapa-dura', 'si eligio tapa dura, manda lo que eligio');
  assert.equal(TL.tipoReal('revista', ''), 'revista');
  assert.equal(TL.tipoReal('revista', 'zzz'), 'revista', 'lo conservado solo vale si es un tipo del codigo');
  assert.equal(TL.tipoReal('', 'comic'), '');
  assert.equal(TL.conservable('comic'), 'comic');
  assert.equal(TL.conservable('revista'), '', 'solo se conserva lo que las tarjetas no pueden decir');
  assert.equal(TL.conservable('zzz'), '');
  /* la vista previa: la revista es mas baja y mas fina, con grapas, y va al final; la de tapa dura, de pie, primero */
  const r = TL.VISTA.revista, d = TL.VISTA['tapa-dura'];
  assert.ok(r.alto < d.alto && r.ancho < d.ancho);
  assert.equal(r.alto, 88);
  assert.equal(r.grapas, true);
  assert.equal(d.grapas, false);
  assert.deepEqual([r.lugar, d.lugar], ['final', 'primero']);
});
await ok('E3 · ElegirTipo.astro: un solo componente, accesible (fieldset, legend, radios de verdad), sin Comic y con los textos de la casa', async () => {
  const fs = await import('node:fs');
  const lee = (r) => fs.readFileSync(new URL(r, import.meta.url), 'utf8');
  const comp = lee('../src/components/portal/dev/ElegirTipo.astro');
  assert.match(comp, /<fieldset/); assert.match(comp, /<legend/);
  assert.match(comp, /type="radio"/);
  assert.ok(!/comic|c[oó]mic/i.test(comp), 'sin la opcion Comic');
  assert.match(comp, /class="et__bloqueo"[^>]*role="status"/, 'el bloqueo se explica con palabras');
  assert.match(comp, /et__letrero/); assert.match(comp, /tx\.letrero/, 'el letrero sale de los textos');
  assert.ok(comp.indexOf('et__medida') > comp.indexOf('class="et__vista"'), 'la medida va una sola vez, bajo el estante, y no en cada tarjeta');
  assert.equal((comp.match(/class="et__medida"/g) || []).length, 1);
  assert.ok(!/<img\b|https?:\/\/|url\(/i.test(comp), 'sin imagenes ni direcciones externas: solo dibujo SVG propio');
  assert.match(comp, /<svg/);
  const css = lee('../src/styles/elegir-tipo.css');
  assert.match(css, /:focus-visible/, 'el foco se ve');
  assert.match(css, /prefers-reduced-motion/);
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const t = PORTAL_TEXTOS.es.panel.elegirTipo;
  assert.equal(t.pregunta, '¿Cómo es tu libro?');
  assert.equal(t.revista.nombre, 'Revista');
  assert.equal(t.revista.ayuda, 'Fina y blanda, unida con grapas.');
  assert.equal(t.tapaDura.nombre, 'Libro de tapa dura');
  assert.equal(t.tapaDura.ayuda, 'Gruesa, con tapas duras.');
  assert.equal(t.letrero, 'Revistas');
  assert.equal(t.medida, 'Si haces tú las páginas: {w} × {h} píxeles cada una.');
  assert.equal(Object.values(t).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v))).filter((s) => s.includes('?')).length, 1, 'una sola pregunta');
  for (const v of [t.revista.ayuda, t.tapaDura.ayuda]) assert.ok(!/JSON|backend|API|bucket|SQL|CEO|blando|ratio|PDF/i.test(v), 'sin jerga');
});
await ok('E3 · los tres sitios usan el mismo selector; la casilla «Con tapa dura» ya no existe; los avisos dicen la hora de AJUSTES', async () => {
  const fs = await import('node:fs');
  const lee = (r) => fs.readFileSync(new URL(r, import.meta.url), 'utf8');
  const taller = lee('../src/components/portal/dev/Taller.astro'), libro = lee('../src/components/portal/dev/EditorLibro.astro');
  assert.equal((taller.match(/<ElegirTipo\b/g) || []).length, 2, 'Compartir y Publicar en Recursos');
  assert.match(libro, /<ElegirTipo\b/);
  assert.ok(!/data-cp-duro/.test(taller + lee('../src/scripts/portal/panel/dev/taller/Publicar.js')), 'sin la casilla vieja');
  assert.ok(!/name="tipo"/.test(libro), 'el editor ya no dibuja sus tres radios');
  const pub = lee('../src/scripts/portal/panel/dev/taller/Publicar.js'), rec = lee('../src/scripts/portal/panel/dev/taller/PublicarRecursos.js');
  assert.ok(!/blando:\s*!duro/.test(pub) || /tipoElegido|\.tipo\b/.test(pub));
  assert.match(rec, /tipo:/, 'Publicar en Recursos manda el tipo elegido');
  assert.ok(!/nota=/.test(libro), 'el editor ya no pasa la nota');
  assert.match(pub, /tipo\.bloquear\(si, [^)]*tx\.cpTipoEspera/, 'Compartir dice por que esta bloqueado');
  assert.match(rec, /tipo\.bloquear\(true, this\.tx\.rcTipoEspera\)/, 'Publicar en Recursos tambien al publicar');
  assert.match(rec, /rcTipoSinPdf/);
  const ctrl = lee('../src/scripts/portal/panel/dev/ElegirTipo.js');
  assert.match(ctrl, /bloquear\(si, motivo\)/);
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const { AJUSTES } = await import('../src/data/ajustes.js');
  const tt = PORTAL_TEXTOS.es.panel.taller, dd = PORTAL_TEXTOS.es.panel.dev.libros;
  assert.equal(tt.cpTipoAviso, 'El enlace privado usa esto desde tu próxima subida.');
  assert.equal(tt.cpTipoEspera, 'Espera, se está subiendo.'); assert.equal(tt.rcTipoEspera, 'Espera, se está publicando.'); assert.equal(tt.rcTipoSinPdf, 'Primero sube el PDF.');
  assert.ok(!('tipoAyuda' in dd), 'la nota de las medidas ya no esta en el editor');
  const listo = `Listo. El estante cambiará esta madrugada (${AJUSTES.hora}). No hace falta subir el PDF otra vez.`;
  assert.equal(tt.rcTipoListo, listo); assert.equal(dd.tipoListo, listo);
  assert.equal(listo, 'Listo. El estante cambiará esta madrugada (hacia las 5:00). No hace falta subir el PDF otra vez.');
  for (const m of (pub + rec + taller + libro).matchAll(/\btx\.(cpTipo[A-Za-z0-9]*|rcTipo[A-Za-z0-9]*)\b/g)) assert.ok(typeof tt[m[1]] === 'string' && tt[m[1]], m[1]);
  assert.ok(!('cpTapaDura' in tt) && !('rcPasta' in tt), 'los textos de la casilla vieja ya no estan');
});
await ok('/vista/ pregunta a la funcion: 404 = «ya no abre»; sin red, tiempo agotado, 5xx, 429 o una respuesta rota = «no se pudo abrir ahora»', async () => {
  const { preguntar, TOPE_RESPUESTA } = await import('../src/scripts/lector/preguntar.js');
  const cfg = { url: 'https://x.supabase.co', clave: 'sb_publishable_x' };
  const resp = (status, cuerpo, cabeceras = {}) => async () => new Response(cuerpo, { status, headers: cabeceras });
  assert.equal(await preguntar(cfg, 'k', false, resp(404, '{"error":"x"}')), null);
  for (const [status, cuerpo] of [[500, '{}'], [502, ''], [503, ''], [429, ''], [401, ''], [400, '']]) assert.deepEqual(await preguntar(cfg, 'k', false, resp(status, cuerpo)), { red: true }, String(status));
  assert.deepEqual(await preguntar(cfg, 'k', false, async () => { throw new TypeError('Failed to fetch'); }), { red: true });
  assert.deepEqual(await preguntar(cfg, 'k', false, resp(200, '{no json')), { red: true });
  assert.deepEqual(await preguntar(cfg, 'k', false, resp(200, '{}', { 'content-length': String(TOPE_RESPUESTA + 1) })), { red: true });
  assert.deepEqual(await preguntar(cfg, 'k', false, resp(200, 'x'.repeat(TOPE_RESPUESTA + 1))), { red: true });
  const ok1 = await preguntar(cfg, 'k', true, async (url, o) => {
    assert.equal(url, 'https://x.supabase.co/functions/v1/vista');
    assert.deepEqual(JSON.parse(o.body), { k: 'k', renovar: true });
    assert.equal(o.credentials, 'omit');
    assert.equal(o.referrerPolicy, 'no-referrer');
    assert.equal(o.cache, 'no-store');
    return new Response('{"paginas":1}', { status: 200 });
  });
  assert.deepEqual(ok1, { ok: true, datos: { paginas: 1 } });
  assert.deepEqual(JSON.parse((await (async () => { let b; await preguntar(cfg, 'k', false, async (u, o) => { b = o.body; return new Response('{}', { status: 404 }); }); return { toString: () => b }; })()).toString()), { k: 'k' });
});
await ok('la funcion de borde `vista` corre de verdad (tools/test-vista.mjs): una sola respuesta mala, una visita por apertura', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [(await import('node:url')).fileURLToPath(new URL('./test-vista.mjs', import.meta.url))], { encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /FALLA|Error|mal/.test(l)).slice(0, 6).join('\n'));
  assert.match(r.stdout, /\d+ bien, 0 mal/);
});
await ok('las ayudas para recorrer el libro del lector publico (tools/test-lector.mjs): pliegos, recorrido, contenido, textos', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [(await import('node:url')).fileURLToPath(new URL('./test-lector.mjs', import.meta.url))], { encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /FALLA|Error|mal|\s{9}/.test(l)).slice(0, 8).join('\n'));
  assert.match(r.stdout, /\d+ bien, 0 mal/);
});

/* E4a · un solo lugar para «cómo se ve en Recursos»: el Taller solo cambia el PDF; el lomo con imagen pasa a Recursos */
const RUTA_LOMO = (o, n = 'abc123def456') => `taller/${o}/img/lomo-${n}.png`;
async function conLomo(m, { titulo = 'Mi libro', blando = true, nombre } = {}) {
  const x = await conEdicion(m, { titulo, blando });
  const ruta = RUTA_LOMO(x.o, nombre);
  m.taller.obrasM.get(x.o).pagina = { lomo: { imagen: { ruta } } };
  m.archivos.set(ruta, 'PNG');
  return { ...x, ruta };
}
const pubE4 = (m, x, extra = {}) => R.publicarLibro({ be: m.be, obraId: x.o, edicionId: x.e, libroId: 'milibro', lang: 'es', tema: 'teologia', titulo: 'Del Taller', blando: true, ...extra });
const edicionConFicha = async (m, o, ficha, { idioma = 'es', titulo = 'Del Taller' } = {}) => {
  const e = await m.taller.crearEdicion({ obraId: o, titulo, idioma, paginas: 1, ratio: 0.7, blando: true, hojas: [{ text: '' }], ficha });
  m.archivos.set(`taller/${o}/ediciones/${e.id}/original.pdf`, `PDF-${e.id}`);
  return e.id;
};
await ok('E4a · la primera vez, el titulo y la ficha salen del Taller', async () => {
  const m = beDeMemoria(), x = await conEdicion(m);
  const e = await edicionConFicha(m, x.o, { resumen: 'Resumen del Taller', claves: ['Uno', 'Dos'], para_quien: 'Para todos' });
  const r = await pubE4(m, { o: x.o, e }, { titulo: 'Titulo del Taller', tema: 'musica' });
  assert.ok(r.ok, JSON.stringify(r));
  const f = m.libros.filas.get('milibro');
  assert.equal(f.titulo.es, 'Titulo del Taller');
  assert.equal(f.seccion, 'musica');
  assert.deepEqual(f.ficha.es, { resumen: 'Resumen del Taller', claves: ['Uno', 'Dos'], para_quien: 'Para todos' });
});
await ok('E4a · republicar conserva titulo, subtitulo, tema y ficha de Recursos: la edicion nueva solo cambia el PDF', async () => {
  const m = beDeMemoria(), x = await conEdicion(m);
  const e1 = await edicionConFicha(m, x.o, { resumen: 'Del Taller' });
  assert.ok((await pubE4(m, { o: x.o, e: e1 }, { titulo: 'Primero', tema: 'teologia' })).ok);
  /* el fundador lo deja como quiere en Developer-Mode */
  const primera = m.libros.filas.get('milibro');
  m.libros.filas.set('milibro', { ...primera, titulo: { es: 'Titulo del panel' }, subtitulo: { es: 'Subtitulo del panel' }, seccion: 'musica', ficha: { es: { resumen: 'Resumen del panel', tema: 'Tema del panel', claves: ['A'], para_quien: 'Quien quiera' } } });
  const e2 = await edicionConFicha(m, x.o, { resumen: 'Otro resumen del Taller', claves: ['Z'] }, { titulo: 'Segundo titulo' });
  const b = await pubE4(m, { o: x.o, e: e2 }, { titulo: 'Segundo titulo', tema: 'diseno' });
  assert.ok(b.ok, JSON.stringify(b));
  assert.equal(b.reemplaza, true);
  const f = m.libros.filas.get('milibro');
  assert.equal(f.titulo.es, 'Titulo del panel');
  assert.deepEqual(f.subtitulo, { es: 'Subtitulo del panel' });
  assert.equal(f.seccion, 'musica', 'el tema tambien es de Developer-Mode');
  assert.deepEqual(f.ficha.es, { resumen: 'Resumen del panel', tema: 'Tema del panel', claves: ['A'], para_quien: 'Quien quiera' });
  assert.notEqual(f.pdf.es, primera.pdf.es, 'lo unico que cambia es el PDF');
  assert.equal(m.archivos.get(f.pdf.es), `PDF-${e2}`);
  assert.equal(m.libros.filas.size, 1);
});
await ok('E4a · un idioma que Recursos aun no tiene si toma titulo y ficha del Taller, sin tocar los demas', async () => {
  const m = beDeMemoria(), x = await conEdicion(m);
  assert.ok((await pubE4(m, x, { titulo: 'En español', tema: 'teologia' })).ok);
  const antes = m.libros.filas.get('milibro');
  m.libros.filas.set('milibro', { ...antes, titulo: { es: 'Titulo del panel' }, ficha: { es: { resumen: 'Resumen en español' } } });
  const eEn = await edicionConFicha(m, x.o, { resumen: 'Summary from the Workshop' }, { idioma: 'en', titulo: 'In English' });
  const r = await R.publicarLibro({ be: m.be, obraId: x.o, edicionId: eEn, libroId: 'milibro', lang: 'en', tema: 'teologia', titulo: 'In English', blando: true });
  assert.ok(r.ok, JSON.stringify(r));
  const f = m.libros.filas.get('milibro');
  assert.equal(f.titulo.es, 'Titulo del panel');
  assert.equal(f.titulo.en, 'In English');
  assert.equal(f.ficha.es.resumen, 'Resumen en español');
  assert.equal(f.ficha.en.resumen, 'Summary from the Workshop');
});
await ok('E4a · con el libro ya publicado en ese idioma, la ficha es de Developer-Mode: la del Taller no entra; una ficha vacia del Taller no borra nada', async () => {
  const m = beDeMemoria(), x = await conEdicion(m);
  assert.ok((await pubE4(m, x)).ok);
  assert.deepEqual(m.libros.filas.get('milibro').ficha, {}, 'sin ficha en el Taller, sin ficha en Recursos');
  const e2 = await edicionConFicha(m, x.o, { resumen: 'Ahora si hay' });
  assert.ok((await pubE4(m, { o: x.o, e: e2 })).ok);
  const f2 = (m.libros.filas.get('milibro').ficha || {}).es || {};
  assert.ok(!f2.resumen, 'el libro ya tiene titulo en es: su ficha (aunque este vacia) es de Developer-Mode');
  /* lo que el fundador escribe alla, una ficha vacia del Taller no lo borra */
  m.libros.filas.set('milibro', { ...m.libros.filas.get('milibro'), ficha: { es: { resumen: 'Del panel' } } });
  const e3 = await edicionConFicha(m, x.o, {});
  assert.ok((await pubE4(m, { o: x.o, e: e3 })).ok);
  assert.equal(m.libros.filas.get('milibro').ficha.es.resumen, 'Del panel');
});
await ok('E4a · «Actualizar tambien Recursos» (R2) tampoco pisa titulo ni ficha del panel', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  m.libros.filas.set('jesusrazon', { ...m.libros.filas.get('jesusrazon'), titulo: { es: 'Jesus es la Razon (panel)' }, ficha: { es: { resumen: 'Del panel' } }, seccion: 'contrabando' });
  const e2 = await edicionNueva(m, x.o);
  const r = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.ok(r.ok, JSON.stringify(r));
  const f = m.libros.filas.get('jesusrazon');
  assert.equal(f.titulo.es, 'Jesus es la Razon (panel)');
  assert.equal(f.seccion, 'contrabando');
  assert.equal(f.ficha.es.resumen, 'Del panel');
});

/* ---- E4a · parte B: el lomo con imagen llega a Recursos ---- */
await ok('E4a · el lomo: se copia a «portadas» con un nombre que sale de su contenido y su ruta se guarda en biblioteca.lomo', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  const r = await pubE4(m, x);
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.lomo, 'copiado');
  const f = m.libros.filas.get('milibro');
  assert.match(f.lomo.todos, /^lomos\/milibro-t[0-9a-f]{14}\.png$/);
  assert.deepEqual(Object.keys(f.lomo), ['todos']);
  assert.ok(Libro.esLomoDe(f.lomo.todos, 'milibro', 'todos'), 'pasa la regla de rutas del modelo');
  assert.ok(Libro.esLomoDelTaller(f.lomo.todos, 'milibro'));
  assert.equal(m.archivos.get(f.lomo.todos), 'PNG', 'el archivo se copio');
  assert.ok(m.archivos.has(x.ruta), 'el original del Taller se queda');
  assert.ok(Libro.deFila(f).validar().ok, 'la fila entera pasa las reglas');
  assert.equal(R.nombreLomoDeRecursos('milibro', f.lomo.todos), f.lomo.todos);
});
await ok('E4a · republicar con la MISMA imagen no la copia otra vez; con otra, la cambia y quita la vieja', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  let copias = 0;
  const copiar = m.taller.copiarArchivo;
  m.taller.copiarArchivo = async (o, d) => { if (d.startsWith('lomos/')) copias++; return copiar(o, d); };
  assert.ok((await pubE4(m, x)).ok);
  const primera = m.libros.filas.get('milibro').lomo.todos;
  const e2 = await edicionNueva(m, x.o);
  const r2 = await pubE4(m, { o: x.o, e: e2 });
  assert.ok(r2.ok, JSON.stringify(r2));
  assert.equal(r2.lomo, 'igual');
  assert.equal(copias, 1, 'misma imagen, una sola copia');
  assert.equal(m.libros.filas.get('milibro').lomo.todos, primera);
  /* el autor cambia la imagen en el Taller */
  const nueva = RUTA_LOMO(x.o, 'zzz999yyy888');
  m.taller.obrasM.get(x.o).pagina = { lomo: { imagen: { ruta: nueva } } };
  m.archivos.set(nueva, 'PNG2');
  const e3 = await edicionNueva(m, x.o);
  const r3 = await pubE4(m, { o: x.o, e: e3 });
  assert.equal(r3.lomo, 'copiado');
  const f = m.libros.filas.get('milibro');
  assert.notEqual(f.lomo.todos, primera);
  assert.equal(m.archivos.get(f.lomo.todos), 'PNG2');
  assert.ok(!m.archivos.has(primera), 'la copia vieja se quito del cajon');
  assert.equal([...m.archivos.keys()].filter((k) => k.startsWith('lomos/')).length, 1);
});
await ok('E4a · sin imagen de lomo no se rompe nada: se publica y el lomo queda como estaba', async () => {
  for (const pagina of [{}, { lomo: {} }, { lomo: { imagen: null } }, { lomo: { imagen: {} } }, { lomo: { imagen: { ruta: '' } } }, null]) {
    const m = beDeMemoria(), x = await conEdicion(m);
    m.taller.obrasM.get(x.o).pagina = pagina;
    const r = await pubE4(m, x);
    assert.ok(r.ok, JSON.stringify(pagina) + JSON.stringify(r));
    assert.equal(r.lomo, 'sin');
    assert.deepEqual(m.libros.filas.get('milibro').lomo, {});
    assert.deepEqual([...m.archivos.keys()].filter((k) => k.startsWith('lomos/')), []);
  }
  /* un libro que ya tenia lomo y el Taller ya no trae imagen: no se le quita nada en silencio */
  const m = beDeMemoria(), x = await conLomo(m);
  assert.ok((await pubE4(m, x)).ok);
  const lomo = m.libros.filas.get('milibro').lomo;
  m.taller.obrasM.get(x.o).pagina = {};
  const e2 = await edicionNueva(m, x.o);
  const r = await pubE4(m, { o: x.o, e: e2 });
  assert.ok(r.ok);
  assert.deepEqual(m.libros.filas.get('milibro').lomo, lomo);
  assert.ok(m.archivos.has(lomo.todos));
});
await ok('E4a · una ruta de lomo maliciosa se rechaza: el libro se publica sin ella y nada se copia', async () => {
  const m0 = beDeMemoria(), x0 = await conEdicion(m0);
  const otra = '0a1b2c3d-1111-2222-3333-444455556667';
  const malas = [
    `taller/${otra}/img/lomo-abc123.png`,                       // la carpeta de OTRO libro
    `taller/${x0.o}/img/../lomo.png`, `taller/${x0.o}/img/%2e%2e/x.png`, `taller/${x0.o}/img/a/b.png`,
    `taller/${x0.o}/ediciones/${x0.e}/original.pdf`,             // el PDF
    `taller/${x0.o}/img/lomo-abc.webp`, `taller/${x0.o}/img/lomo-abc.jpg`,   // la estanteria solo mide PNG
    `taller/${x0.o}/img/lomo abc.png`, `taller/${x0.o}/img/LOMO.png`,
    'lomos/otro-aaaaaa.png', 'libros/milibro/es.pdf', '../taller/x.png', `/taller/${x0.o}/img/x.png`, `taller/${x0.o}/img/`,
    'x'.repeat(5000), 5, {}, ['a'], true
  ];
  for (const ruta of malas) {
    const m = beDeMemoria(), x = await conEdicion(m);
    m.taller.obrasM.get(x.o).pagina = { lomo: { imagen: { ruta: typeof ruta === 'string' ? ruta.split(x0.o).join(x.o) : ruta } } };
    const r = await pubE4(m, x);
    assert.ok(r.ok, `${String(ruta).slice(0, 60)} ${JSON.stringify(r)}`);
    assert.ok(['sin', 'rechazado'].includes(r.lomo), `${String(ruta).slice(0, 60)}: ${r.lomo}`);
    assert.deepEqual(m.libros.filas.get('milibro').lomo, {}, String(ruta).slice(0, 60));
    assert.deepEqual([...m.archivos.keys()].filter((k) => k.startsWith('lomos/')), [], 'nada se copio');
  }
  /* y el plan puro tampoco la acepta */
  assert.deepEqual(R.planDeCopiaLomo({ obraId: x0.o, ruta: `taller/${otra}/img/lomo-abc123.png`, libroId: 'milibro' }), { error: 'archivoRuta' });
  assert.deepEqual(R.planDeCopiaLomo({ obraId: 'no-es-uuid', ruta: RUTA_LOMO('no-es-uuid'), libroId: 'milibro' }), { error: 'archivoRuta' });
  assert.deepEqual(R.planDeCopiaLomo({ obraId: x0.o, ruta: RUTA_LOMO(x0.o), libroId: 'ahava' }), { error: 'idNoValido' });
  const bueno = R.planDeCopiaLomo({ obraId: x0.o, ruta: RUTA_LOMO(x0.o), libroId: 'milibro' });
  assert.equal(bueno.origen, RUTA_LOMO(x0.o));
  assert.match(bueno.destino, /^lomos\/milibro-t[0-9a-f]{14}\.png$/);
  assert.equal(bueno.nombreOrigen, `${x0.o}/img/lomo-abc123def456.png`, 'sin «taller/» delante: es el nombre dentro de su cajon');
  assert.equal(bueno.nombreDestino, bueno.destino, 'en «portadas» la ruta es el nombre');
  assert.deepEqual(R.planDeCopiaLomo({ obraId: x0.o, ruta: RUTA_LOMO(x0.o), libroId: 'milibro' }), bueno, 'mismo contenido, mismo nombre');
  assert.notEqual(R.planDeCopiaLomo({ obraId: x0.o, ruta: RUTA_LOMO(x0.o, 'otro111222'), libroId: 'milibro' }).destino, bueno.destino);
  /* el repositorio tampoco copia una ruta ajena aunque se la pidan directamente */
  const m = beDeMemoria(), x = await conLomo(m);
  assert.ok((await pubE4(m, x)).ok);
  m.taller.obrasM.get(x.o).pagina = { lomo: { imagen: { ruta: `taller/${otra}/img/lomo-abc123.png` } } };
  assert.equal((await m.taller.copiarLomoARecursos(x.o, 'milibro')).error, 'archivoRuta');
  assert.equal((await m.taller.copiarLomoARecursos(x.o, 'otroid')).error, 'idNoVinculado');
});
await ok('E4a · lo que se puede quitar de «portadas» es solo la copia del Taller de ESTE libro', async () => {
  const f = (id, s) => `lomos/${id}-${s}.png`;
  assert.equal(R.nombreLomoDeRecursos('milibro', f('milibro', 'tabcdef01234567')), f('milibro', 'tabcdef01234567'));
  for (const ruta of [
    f('milibro', 'a1b2c3d4e5f60718'),            // un lomo que subio Developer-Mode: no se toca
    f('otro', 'tabcdef01234567'), 'lomos/milibro.es-tabcdef01234567.png', 'lomos/../milibro-tabcdef01234567.png',
    'libros/milibro/es.pdf', 'casas/milibro/logo.png', 'lomos/milibro-tabcdef01234567.svg', '', null, undefined, 4
  ]) assert.equal(R.nombreLomoDeRecursos('milibro', ruta), null, String(ruta));
  assert.equal(R.nombreLomoDeRecursos('ahava', f('ahava', 'tabcdef01234567')), null);
  const m = beDeMemoria(), x = await conLomo(m);
  assert.ok((await pubE4(m, x)).ok);
  const mio = m.libros.filas.get('milibro').lomo.todos;
  m.archivos.set(f('milibro', 'a1b2c3d4e5f60718'), 'MANUAL');
  assert.equal((await m.taller.quitarLomoDeRecursos(x.o, 'milibro', f('milibro', 'a1b2c3d4e5f60718'))).error, 'archivoRuta');
  assert.ok(m.archivos.has(f('milibro', 'a1b2c3d4e5f60718')), 'el lomo manual sigue ahi');
  assert.ok((await m.taller.quitarLomoDeRecursos(x.o, 'milibro', mio)).ok);
  assert.ok(!m.archivos.has(mio));
  assert.equal((await m.taller.quitarLomoDeRecursos(x.o, 'otroid', mio)).error, 'idNoVinculado');
});
await ok('E4a · el lomo que puso Developer-Mode manda: el del Taller no lo pisa (decision 6)', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  assert.ok((await pubE4(m, x)).ok);
  const manual = 'lomos/milibro-a1b2c3d4e5f60718.png';
  m.archivos.delete(m.libros.filas.get('milibro').lomo.todos);       // (Developer-Mode lo reemplazo)
  m.archivos.set(manual, 'MANUAL');
  m.libros.filas.set('milibro', { ...m.libros.filas.get('milibro'), lomo: { todos: manual } });
  const e2 = await edicionNueva(m, x.o);
  const r = await pubE4(m, { o: x.o, e: e2 });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.lomo, 'propio');
  assert.deepEqual(m.libros.filas.get('milibro').lomo, { todos: manual });
  assert.equal(m.archivos.get(manual), 'MANUAL');
  assert.equal([...m.archivos.keys()].filter((k) => k.startsWith('lomos/')).length, 1, 'ni se copio ni se quito nada');
  /* y un lomo por idioma tambien es de Developer-Mode */
  m.libros.filas.set('milibro', { ...m.libros.filas.get('milibro'), lomo: { es: 'lomos/milibro.es-a1b2c3d4e5f60718.png' } });
  const e3 = await edicionNueva(m, x.o);
  assert.equal((await pubE4(m, { o: x.o, e: e3 })).lomo, 'propio');
  assert.deepEqual(m.libros.filas.get('milibro').lomo, { es: 'lomos/milibro.es-a1b2c3d4e5f60718.png' });
});
await ok('E4a · si el lomo no se puede copiar, el libro se publica igual y se dice (la politica de «portadas» puede faltar)', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  const copiar = m.taller.copiarArchivo;
  m.taller.copiarArchivo = async (o, d) => (d.startsWith('lomos/') ? { error: 'subida' } : copiar(o, d));
  const r = await pubE4(m, x);
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.lomo, 'fallo');
  const f = m.libros.filas.get('milibro');
  assert.deepEqual(f.lomo, {});
  assert.match(f.pdf.es, /^libros\/milibro\/es-/);
  assert.ok(m.archivos.has(f.pdf.es), 'el PDF si llego');
  /* cuando la politica exista, la proxima publicacion lo copia */
  m.taller.copiarArchivo = copiar;
  const e2 = await edicionNueva(m, x.o);
  const r2 = await pubE4(m, { o: x.o, e: e2 });
  assert.equal(r2.lomo, 'copiado');
  assert.match(m.libros.filas.get('milibro').lomo.todos, /^lomos\/milibro-t/);
});
await ok('E4a · si publicar la fila falla, no queda ni el PDF ni el lomo copiados', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  m.libros.publicar = async () => ({ error: 'permiso' });
  const r = await pubE4(m, x);
  assert.equal(r.error, 'permiso');
  assert.deepEqual([...m.archivos.keys()].filter((k) => k.startsWith('lomos/') || k.startsWith('libros/')), []);
  assert.deepEqual(await m.taller.libroDe(x.o), { ok: true, libroId: '' }, 'el vinculo nuevo se solto');
});
await ok('E4a · «Actualizar tambien Recursos» (R2) tambien lleva el lomo', async () => {
  const m = beDeMemoria();
  const x = await libroEnRecursos(m);
  assert.deepEqual(m.libros.filas.get('jesusrazon').lomo, {}, 'hoy sale el lomo automatico: biblioteca.lomo es {}');
  const ruta = RUTA_LOMO(x.o, 'a1b2c3d4e5f6');
  m.taller.obrasM.get(x.o).pagina = { lomo: { imagen: { ruta } } };
  m.archivos.set(ruta, 'PNG');
  const e2 = await edicionNueva(m, x.o);
  const r = await AR.actualizarRecursos(pedir(m, x.o, e2));
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(m.libros.filas.get('jesusrazon').lomo.todos, /^lomos\/jesusrazon-t[0-9a-f]{14}\.png$/);
  assert.equal(r.lomo, 'copiado');
});
await ok('E4a · un backend sin las funciones del lomo (o que falla) no tumba la publicacion', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  m.taller.lomoDeObra = undefined;
  const r = await pubE4(m, x);
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.lomo, 'sin');
  const n = beDeMemoria(), y = await conLomo(n);
  n.taller.lomoDeObra = async () => { throw new Error('boom'); };
  const r2 = await pubE4(n, y);
  assert.ok(r2.ok, JSON.stringify(r2));
  assert.equal(r2.lomo, 'fallo');
});
await ok('E4a · republicar respeta una ficha que Developer-Mode dejo vacia a proposito (la del Taller no vuelve)', async () => {
  const m = beDeMemoria(), x = await conEdicion(m);
  const e1 = await edicionConFicha(m, x.o, { resumen: 'Del Taller' });
  assert.ok((await pubE4(m, { o: x.o, e: e1 }, { titulo: 'Primero' })).ok);
  assert.equal(m.libros.filas.get('milibro').ficha.es.resumen, 'Del Taller');
  /* el fundador la deja vacia en Developer-Mode */
  const f1 = m.libros.filas.get('milibro');
  m.libros.filas.set('milibro', { ...f1, ficha: { es: {} } });
  const e2 = await edicionConFicha(m, x.o, { resumen: 'Otro del Taller', claves: ['Z'] }, { titulo: 'Segundo' });
  assert.ok((await pubE4(m, { o: x.o, e: e2 }, { titulo: 'Segundo' })).ok);
  const f = m.libros.filas.get('milibro');
  const ficha = (f.ficha && f.ficha.es) || {};
  assert.ok(!ficha.resumen && !(ficha.claves || []).length, 'sigue vacia: ' + JSON.stringify(f.ficha));
});
await ok('E4a · cuando Developer-Mode pone su propio lomo, la copia vieja del Taller se quita de «portadas» (y nada mas)', async () => {
  const m = beDeMemoria(), x = await conLomo(m);
  assert.ok((await pubE4(m, x)).ok);
  const copia = m.libros.filas.get('milibro').lomo.todos;
  const antes = Libro.deFila(m.libros.filas.get('milibro'));
  const manual = 'lomos/milibro-a1b2c3d4e5f60718.png';
  m.archivos.set(manual, 'MANUAL');
  const nuevo = new Libro({ ...antes.datos(), lomo: { todos: manual } });
  assert.equal(R.lomoViejoDelTaller(antes, nuevo), copia);
  assert.equal(R.lomoViejoDelTaller(antes, antes), '', 'el mismo lomo: nada que quitar');
  assert.equal(R.lomoViejoDelTaller(nuevo, antes), '', 'uno de Developer-Mode nunca se quita por aqui');
  assert.equal(R.lomoViejoDelTaller(null, nuevo), '');
  assert.equal(R.lomoViejoDelTaller(antes, null), '');
  const r = await R.quitarLomoViejoDelTaller({ be: m.be, publicadoAntes: antes, nuevo });
  assert.equal(r.quitado, true);
  assert.ok(!m.archivos.has(copia), 'la copia vieja se fue');
  assert.equal(m.archivos.get(manual), 'MANUAL', 'el nuevo se queda');
  assert.ok(m.archivos.has(x.ruta), 'el original del Taller se queda');
  /* sin obra enlazada, o con un backend que falla: no pasa nada y se dice */
  const sin = await R.quitarLomoViejoDelTaller({ be: { taller: { obras: async () => ({ ok: true, filas: [] }) } }, publicadoAntes: antes, nuevo });
  assert.equal(sin.quitado, false);
  const roto = await R.quitarLomoViejoDelTaller({ be: { taller: { obras: async () => { throw new Error('x'); } } }, publicadoAntes: antes, nuevo });
  assert.equal(roto.quitado, false);
  assert.equal((await R.quitarLomoViejoDelTaller({ be: {}, publicadoAntes: antes, nuevo })).quitado, false);
});
await ok('E4a · si «portadas» dice que la copia YA esta (409), es la misma imagen: vale; otro error, no', async () => {
  const { yaExiste } = await import('../src/scripts/contenido/taller/Repositorio.js');
  assert.equal(yaExiste({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }), true);
  assert.equal(yaExiste({ message: 'The resource already exists' }), true);
  assert.equal(yaExiste({ status: 409 }), true);
  assert.equal(yaExiste({ statusCode: '500', message: 'boom' }), false);
  assert.equal(yaExiste(null), false);
  assert.equal(yaExiste('x'), false);
  const obra = '0a1b2c3d-1111-2222-3333-444455556666';
  const fila = { id: 'o', libro_id: 'milibro', pagina: { lomo: { imagen: { ruta: `taller/${obra}/img/lomo-abc123def456.png` } } } };
  const hacer = (respuesta) => new RepositorioTallerSupabase({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fila, error: null }) }) }) }),
    storage: { from: () => ({ copy: respuesta }) }
  });
  const igual = await hacer(async () => ({ error: { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } })).copiarLomoARecursos(obra, 'milibro');
  assert.ok(igual.ok && /^lomos\/milibro-t[0-9a-f]{14}\.png$/.test(igual.ruta), JSON.stringify(igual));
  const lanza = await hacer(async () => { throw Object.assign(new Error('Duplicate'), { statusCode: '409' }); }).copiarLomoARecursos(obra, 'milibro');
  assert.ok(lanza.ok);
  assert.equal((await hacer(async () => ({ error: { statusCode: '500', message: 'boom' } })).copiarLomoARecursos(obra, 'milibro')).error, 'subida');
  assert.equal((await hacer(async () => { throw new Error('red'); }).copiarLomoARecursos(obra, 'milibro')).error, 'red');
});
await ok('E4a · el almacen de verdad copia de «taller» a «portadas» (y solo borra la copia del Taller)', async () => {
  const llamadas = [];
  const fila = { id: 'o', libro_id: 'milibro', pagina: null };
  const obra = '0a1b2c3d-1111-2222-3333-444455556666';
  fila.pagina = { lomo: { imagen: { ruta: `taller/${obra}/img/lomo-abc123def456.png` } } };
  const sb = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fila, error: null }) }) }) }),
    storage: { from: (c) => ({
      copy: async (a, b, o) => { llamadas.push(['copy', c, a, b, o]); return { error: null }; },
      remove: async (xs) => { llamadas.push(['remove', c, xs]); return { error: null }; }
    }) }
  };
  const repo = new RepositorioTallerSupabase(sb);
  const l = await repo.lomoDeObra(obra);
  assert.deepEqual(l, { ok: true, ruta: `taller/${obra}/img/lomo-abc123def456.png` });
  const c = await repo.copiarLomoARecursos(obra, 'milibro');
  assert.ok(c.ok, JSON.stringify(c));
  assert.deepEqual(llamadas[0].slice(0, 4), ['copy', 'taller', `${obra}/img/lomo-abc123def456.png`, c.ruta]);
  assert.deepEqual(llamadas[0][4], { destinationBucket: 'portadas' });
  const q = await repo.quitarLomoDeRecursos(obra, 'milibro', c.ruta);
  assert.ok(q.ok);
  assert.deepEqual(llamadas[1], ['remove', 'portadas', [c.ruta]]);
  assert.equal((await repo.quitarLomoDeRecursos(obra, 'milibro', 'lomos/milibro-a1b2c3d4e5f60718.png')).error, 'archivoRuta');
  assert.equal(llamadas.length, 2, 'el lomo manual no se toco');
  /* una ruta ajena en la obra: ni se pide copiar */
  fila.pagina = { lomo: { imagen: { ruta: 'taller/0a1b2c3d-1111-2222-3333-444455556667/img/x.png' } } };
  assert.deepEqual(await repo.lomoDeObra(obra), { ok: true, ruta: '', rechazada: true });
  assert.equal((await repo.copiarLomoARecursos(obra, 'milibro')).error, 'archivoRuta');
  assert.equal(llamadas.length, 2);
});
await ok('E4a · el modelo del lomo del Taller: nombre por contenido, jamas confundible con uno de Developer-Mode', () => {
  const o = '0a1b2c3d-1111-2222-3333-444455556666';
  const a = Libro.rutaLomoDelTaller('milibro', `taller/${o}/img/lomo-aaa.png`);
  assert.match(a, /^lomos\/milibro-t[0-9a-f]{14}\.png$/);
  assert.equal(Libro.rutaLomoDelTaller('milibro', `taller/${o}/img/lomo-aaa.png`), a);
  assert.notEqual(Libro.rutaLomoDelTaller('milibro', `taller/${o}/img/lomo-aab.png`), a);
  assert.equal(Libro.rutaLomoDelTaller('Mal', 'x'), null);
  assert.equal(Libro.rutaLomoDelTaller('milibro', ''), null);
  assert.equal(Libro.esLomoDelTaller(a, 'milibro'), true);
  assert.equal(Libro.esLomoDelTaller(a, 'otro'), false);
  /* el trozo al azar de Developer-Mode son 16 cifras hexadecimales: nunca empieza por «t» */
  for (let i = 0; i < 200; i++) {
    const hex = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    assert.equal(Libro.esLomoDelTaller(`lomos/milibro-${hex}.png`, 'milibro'), false, hex);
  }
  assert.equal(Libro.esLomoDelTaller('lomos/milibro.es-tabcdef01234567.png', 'milibro'), false);
  assert.equal(Libro.esLomoDelTaller(null, 'milibro'), false);
});

/* ---- E4a · el editor por pasos, «Dónde se ve:», el enlace del Taller y los textos ---- */
await ok('E4a · el editor de Recursos tiene cinco pasos, en este orden y con estos nombres', async () => {
  const { ETAPAS } = await import('../src/data/portal/etapas.js');
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  assert.deepEqual(ETAPAS.libros, ['basico', 'aspecto', 'ficha', 'pdf', 'revisar']);
  const n = PORTAL_TEXTOS.es.panel.dev.etapas;
  assert.deepEqual(ETAPAS.libros.map((e) => n[e]), ['Lo básico', 'Cómo se ve', 'Sobre este libro', 'El PDF', 'Revisar']);
  const fs = await import('node:fs');
  const astro = fs.readFileSync(new URL('../src/components/portal/dev/EditorLibro.astro', import.meta.url), 'utf8');
  const pasos = [...astro.matchAll(/<Paso pre="lb" id="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(pasos, ['basico', 'aspecto', 'ficha', 'pdf'], 'y «Revisar» va aparte, al final');
  assert.ok(astro.indexOf('<Revisar') > astro.indexOf('id="pdf"'));
  /* cada campo en su paso */
  const trozo = (id) => { const i = astro.indexOf(`<Paso pre="lb" id="${id}"`); return astro.slice(i, astro.indexOf('</Paso>', i)); };
  for (const [paso, campos] of Object.entries({
    basico: ['name="idiomaOriginal"', 'name="titulo"', 'name="subtitulo"', 'name="id"', 'name="seccion"'],
    aspecto: ['<ElegirTipo', 'name="grosor"', 'name="lomo"', 'name="tono"'],
    ficha: ['name="ficha-resumen"', 'name="ficha-tema"', 'name="ficha-clave"', 'name="ficha-para"', 'name="etiquetas"'],
    pdf: ['name="pdf"', 'data-versiones']
  })) for (const c of campos) assert.ok(trozo(paso).includes(c), `${c} en «${paso}»`);
});
await ok('E4a · debajo de cada campo, una linea «Dónde se ve:»; nada de jerga; una sola pregunta en todo el editor', async () => {
  const fs = await import('node:fs');
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const l = PORTAL_TEXTOS.es.panel.dev.libros;
  assert.equal(l.dondeRotulo, 'Dónde se ve:');
  const astro = fs.readFileSync(new URL('../src/components/portal/dev/EditorLibro.astro', import.meta.url), 'utf8');
  const usados = [...astro.matchAll(/<Donde tx=\{tx\} k="([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...usados].sort(), Object.keys(l.donde).sort(), 'cada frase se usa una vez, y no sobra ninguna');
  assert.equal(new Set(usados).size, usados.length);
  for (const k of ['titulo', 'tipo', 'lomo', 'tono', 'grosor', 'seccion', 'resumen', 'fichaTema', 'claves', 'paraQuien', 'etiquetas', 'pdf', 'subtitulo']) assert.ok(typeof l.donde[k] === 'string' && l.donde[k].length > 10, k);
  assert.match(l.donde.titulo, /lomo del estante/);
  assert.match(l.donde.titulo, /libro abierto/);
  assert.match(l.donde.etiquetas, /buscador/);
  assert.match(l.donde.resumen, /Sobre este libro/);
  for (const [k, v] of Object.entries(l.donde)) {
    assert.ok(v.endsWith('.'), k);
    assert.ok(!/JSON|backend|API|bucket|SQL|CEO|blando|ratio|jsonb|id\b|slug|metadato|string/i.test(v), `${k}: sin jerga`);
    assert.ok(!v.includes('?'), `${k}: una frase, no una pregunta`);
  }
  /* cada «Dónde se ve» cuelga de su campo: el lector de pantalla lo dice (aria-describedby) */
  const donde = fs.readFileSync(new URL('../src/components/portal/dev/Donde.astro', import.meta.url), 'utf8');
  assert.match(donde, /class="portal__ayuda dev__donde" id=\{id\}/);
  for (const m of astro.matchAll(/<Donde tx=\{tx\} k="[A-Za-z]+" id="([a-z-]+)"/g)) assert.ok(astro.includes(`${m[1]}"`) && (astro.match(new RegExp(m[1], 'g')) || []).length >= 2, `${m[1]} lo nombra un campo`);
});
await ok('E4a · los textos del editor y de las etapas hablan llano: sin jerga y con pocas preguntas', async () => {
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const l = PORTAL_TEXTOS.es.panel.dev.libros;
  for (const k of ['fichaLinea', 'fichaResumen', 'fichaResumenAyuda', 'fichaTema', 'fichaClaves', 'fichaPara', 'fichaOtrosIdiomas', 'vistaTitulo', 'vistaAuto', 'vistaImagen', 'vistaElegida', 'vistaDelTaller', 'vistaNoCargo', 'vistaAlt', 'abrirOcupado', 'lomoDelTaller']) {
    assert.ok(typeof l[k] === 'string' && l[k], k);
    assert.ok(!/JSON|backend|API|bucket|SQL|CEO|jsonb|canvas|storage/i.test(l[k]), `${k}: sin jerga`);
    assert.ok(!l[k].includes('?'), k);
  }
  assert.equal(l.tema, 'En qué estante va');
  assert.equal(l.fichaClave.replace('{n}', '2'), 'Línea 2');
});
await ok('E4a · la ficha y las etiquetas: los topes del formulario son los del modelo', async () => {
  const fs = await import('node:fs');
  const { TOPES } = await import('../src/scripts/lector/ficha.js');
  const astro = fs.readFileSync(new URL('../src/components/portal/dev/EditorLibro.astro', import.meta.url), 'utf8');
  assert.match(astro, /maxlength=\{TOPES\.resumen\}/); assert.match(astro, /maxlength=\{TOPES\.tema\}/);
  assert.match(astro, /maxlength=\{TOPES\.clave\}/); assert.match(astro, /maxlength=\{TOPES\.para_quien\}/);
  assert.match(astro, /Array\.from\(\{ length: TOPES\.claves \}/);
  assert.equal(TOPES.claves, 5);
  const js = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/EditorLibro.js', import.meta.url), 'utf8');
  assert.match(js, /fichaConIdioma\(a && a\.ficha \? a\.ficha : \{\}, orig, this\.camposDeFicha\(\)\)/, 'guardar escribe la ficha del idioma original y deja las demas');
  assert.match(js, /ponerFicha\(camposDeFicha\(l\.ficha, l\.idiomaOriginal\)\)/);
  assert.ok(!/innerHTML|insertAdjacentHTML|eval\(|document\.write|localStorage|sessionStorage/.test(js), 'todo con textContent / value');
  assert.match(js, /closest\('\[data-recursos\]'\)/, 'el enlace del Taller muestra el editor, no las tarjetas de «¿Qué vas a subir?»');
  assert.match(js, /alEntrar\(\) \{\s*super\.alEntrar\(\);\s*const id = tomarPedido\(\);/);
});
await ok('E4a · «Revisar» ensena el lomo: el hueco es el del estante y la imagen lo cubre', async () => {
  const fs = await import('node:fs');
  const js = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/EditorLibro.js', import.meta.url), 'utf8');
  assert.match(js, /pintarRevisar\(\) \{\s*super\.pintarRevisar\(\);\s*this\.pintarVista\(\);/);
  assert.match(js, /formaDelLomo\(tipo, grosor\)/);
  assert.match(js, /encajeCubrir\(/);
  assert.match(js, /contenido\.descargar/, 'la imagen ya subida se baja de «portadas» y se pinta en un canvas');
  const astro = fs.readFileSync(new URL('../src/components/portal/dev/EditorLibro.astro', import.meta.url), 'utf8');
  assert.match(astro, /<Revisar pre="lb" tx=\{tx\}>[\s\S]*data-vista-lomo[\s\S]*<\/Revisar>/);
  assert.match(astro, /<canvas class="dev__vista-lomo"[^>]*role="img" aria-label=/);
  assert.match(fs.readFileSync(new URL('../src/components/portal/dev/Revisar.astro', import.meta.url), 'utf8'), /<slot \/>/);
});
await ok('E4a · la vista del libro es SU libro (no tres de ejemplo), se repinta al cambiar y el lomo del Taller se ve entero', async () => {
  const fs = await import('node:fs');
  const leer = (r) => fs.readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');
  const astro = leer('src/components/portal/dev/EditorLibro.astro');
  /* «Cómo se ve» ya no trae el estante de ejemplo: trae el canvas del libro */
  assert.match(astro, /clase="et--caja" describedby="lb-tipo-donde" sinVista/);
  const aspecto = astro.slice(astro.indexOf('id="aspecto"'), astro.indexOf('id="ficha"'));
  assert.match(aspecto, /<canvas class="dev__vista-lomo" data-vista-lomo/);
  assert.match(aspecto, /\{tipo\.vista\}/, 'el titulo es «Así se verá en el estante»');
  const et = leer('src/components/portal/dev/ElegirTipo.astro');
  assert.match(et, /\{!sinVista && <div class="et__vista"/);
  /* las otras dos copias del selector (Compartir y Publicar) siguen con su vista de ejemplo */
  assert.ok(!/sinVista/.test(leer('src/components/portal/dev/Taller.astro')));
  const js = leer('src/scripts/portal/panel/dev/EditorLibro.js');
  for (const cambio of ['this.tipo.alCambiar(repintar)', "r.addEventListener('change', repintar)", "f.elements.tono.addEventListener('change', repintar)", "f.elements.lomo.addEventListener('change', repintar)"]) assert.ok(js.includes(cambio), cambio);
  assert.match(js, /alEntrarPaso\(id\) \{ if \(id === 'aspecto'\) this\.pintarVista\(\); \}/);
  /* el lomo que vino del Taller: ancho por proporcion y entero, como en la estanteria */
  assert.match(js, /Libro\.esLomoDelTaller\(ruta, this\.actual\.id\)/);
  assert.match(js, /formaDelTaller\(imagen\.width \/ imagen\.height, tipo\)/);
  assert.match(js, /encajeContener\(/);
  assert.match(js, /querySelectorAll\('\[data-vista-lomo\]'\)/, 'pinta todos los lienzos');
  assert.ok(leer('src/scripts/portal/panel/dev/EditorContenido.js').includes('this.alEntrarPaso(id)'));
});
await ok('E4a · «Revisar» dice lo que se puso en cada paso, y Publicar queda apagado y dice que falta', async () => {
  const fs = await import('node:fs');
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const l = PORTAL_TEXTOS.es.panel.dev.libros;
  const js = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/EditorLibro.js', import.meta.url), 'utf8');
  assert.match(js, /resumenDePaso\(id\)/);
  assert.match(js, /alPintarRevisar\(porPaso\)/);
  assert.match(js, /pub\.disabled = dice\.length > 0;/);
  const base = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/EditorContenido.js', import.meta.url), 'utf8');
  assert.match(base, /this\.resumenDePaso\(id\)\) \|\| rx\.listo/, '«Listo.» solo si el editor no sabe decir mas');
  assert.match(base, /this\.alPintarRevisar\(porPaso, igual\)/);
  assert.equal(l.resumenBasico, '{titulo} · estante {tema} · {ruta}');
  assert.equal(l.faltaParaPublicar.replace('{campos}', 'el PDF'), 'Falta el PDF para publicar.');
  assert.match(l.revisaParaPublicar, /\{campos\}/);
  const revisar = fs.readFileSync(new URL('../src/components/portal/dev/Revisar.astro', import.meta.url), 'utf8');
  assert.match(revisar, /data-dev-publicar aria-describedby=\{`\$\{pre\}-revisar-estado`\}/, 'quien no ve el boton oye por que esta apagado');
  const css = fs.readFileSync(new URL('../src/styles/dev.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-dev-publicar\]:disabled \{[^}]*cursor: not-allowed/);
  for (const k of ['resumenBasico', 'resumenAspecto', 'resumenPdfPuesto', 'resumenSinFicha', 'faltaParaPublicar', 'revisaParaPublicar']) assert.ok(!/JSON|backend|API|bucket|SQL|CEO|canvas|storage/i.test(l[k]), k);
  /* las cuentas del resumen, sin pantalla: reproducen el montaje con un formulario de mentira */
  const { EditorLibro } = await import('../src/scripts/portal/panel/dev/EditorLibro.js').catch(() => ({}));
  if (EditorLibro) {
    const e = Object.create(EditorLibro.prototype);
    const campo = (value) => ({ value, files: [] });
    const f = {
      elements: { titulo: campo(' Jesús es la Razón '), id: campo('jesuseslarazon2026'), seccion: { selectedOptions: [{ textContent: ' Teología ' }] }, lomo: campo(''), pdf: campo(''), 'ficha-resumen': campo('\n  Primera línea del resumen.\nSegunda.') },
      querySelector: (s) => (s.includes('grosor') ? { value: 'medio' } : null),
      querySelectorAll: () => []
    };
    Object.defineProperty(e, 'form', { value: f });
    Object.defineProperty(e, 'tx', { value: PORTAL_TEXTOS.es.panel.dev });
    e.tipo = { visible: 'tapa-dura' }; e.actual = null; e.ctx = { p: PORTAL_TEXTOS.es.panel };
    assert.equal(e.resumenDePaso('basico'), 'Jesús es la Razón · estante Teología · /es/recursos/#jesuseslarazon2026');
    assert.equal(e.resumenDePaso('aspecto'), 'Libro de tapa dura · grosor medio · lomo dibujado solo');
    assert.equal(e.resumenDePaso('ficha'), 'Primera línea del resumen.');
    assert.equal(e.resumenDePaso('pdf'), 'Tiene su PDF');
    f.elements['ficha-resumen'] = campo('');
    assert.equal(e.resumenDePaso('ficha'), 'Sin ficha por ahora.');
  }
});
await ok('E4a · textos de la revision: nombre en el enlace, sin «px» en los grosores, imagen del lomo, palabras para encontrarlo, PDF en otro idioma', async () => {
  const fs = await import('node:fs');
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const p = PORTAL_TEXTOS.es.panel.dev, l = p.libros;
  assert.equal(p.nombreCorto, 'Nombre en el enlace');
  assert.equal(p.nombreCortoAyuda, 'Solo minúsculas, sin espacios. Después no se puede cambiar.');
  assert.ok(!('id' in l.donde), 'ya no repite el nombre del enlace');
  assert.equal(l.elegirLomo, 'Elegir la imagen del lomo');
  assert.match(l.donde.fichaTema, /en la etiquetita bajo el título/);
  assert.ok(!/pastilla/.test(l.donde.fichaTema));
  assert.equal(l.etiquetas, 'Palabras para encontrarlo');
  assert.equal(l.otraVersion, 'Añadir el PDF en otro idioma');
  assert.match(PORTAL_TEXTOS.es.panel.taller.fichaAyuda, /Después de publicar en Recursos, lo que se ve en Recursos se cambia en Developer-Mode → Recursos\./);
  assert.match(l.lomoDelTaller, /Si la quitas en el Taller, en Recursos sigue/);
  assert.match(l.lomoDelTaller, /para quitarla de Recursos, cámbiala aquí/);
  const astro = fs.readFileSync(new URL('../src/components/portal/dev/EditorLibro.astro', import.meta.url), 'utf8');
  assert.ok(!/dev__opcion-medida">\{medida\(/.test(astro) && !/ px`/.test(astro), 'la medida de pixeles solo va junto al boton de la imagen');
  assert.match(astro, /\{l\.etiquetas\}/);
  assert.match(astro, /\{l\.otraVersion\}<\/button>/);
  /* el editor de Casas y Etapas no se toca: su boton sigue diciendo «Otra versión» */
  assert.equal(p.otraVersion, 'Otra versión');
  assert.equal(p.etiquetas, 'Etiquetas');
  const pr = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/taller/PublicarRecursos.js', import.meta.url), 'utf8');
  assert.equal((pr.match(/^import .*contenido\/taller\/Recursos\.js/gm) || []).length, 1, 'un solo import de Recursos.js');
  const css = fs.readFileSync(new URL('../src/styles/dev.css', import.meta.url), 'utf8');
  assert.match(css, /\.dev__donde-rotulo \{ font-weight: 400; color: var\(--tiza-2\); \}/);
  assert.match(css, /\.dev__ruta-lista \{[^}]*flex-wrap: nowrap;[^}]*overflow-x: auto;/);
});
await ok('E4a · AbrirLibro: un pedido vale una vez y solo si es el nombre corto de un libro', async () => {
  const A = await import('../src/scripts/portal/panel/dev/AbrirLibro.js');
  assert.equal(A.tomarPedido(), '');
  assert.equal(A.pedirLibro('jesuseslarazon2026'), true);
  assert.equal(A.tomarPedido(), 'jesuseslarazon2026');
  assert.equal(A.tomarPedido(), '', 'se gasta al leerlo');
  for (const raro of ['', null, undefined, 5, {}, 'Mal', 'con-guion', 'ahava', 'emet', '../x', '<b>', 'a b', 'x'.repeat(41)]) {
    A.pedirLibro('libro1');
    assert.equal(A.pedirLibro(raro), false, String(raro));
    assert.equal(A.tomarPedido(), '', 'un pedido malo borra el anterior: no se abre otro libro');
  }
  const ir = { location: { hash: '' } };
  A.irAlEditor(ir);
  assert.equal(ir.location.hash, '#libros');
  assert.doesNotThrow(() => A.irAlEditor(null));
});
await ok('E4a · en el Taller: «Editar cómo se ve en Recursos →», solo-PDF y el aviso del borrador, todo con textos llanos', async () => {
  const fs = await import('node:fs');
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const tx = PORTAL_TEXTOS.es.panel.taller;
  assert.equal(tx.rcEditar, 'Editar cómo se ve en Recursos →');
  assert.match(tx.rcSoloPdf, /solo cambia el PDF/);
  const taller = fs.readFileSync(new URL('../src/components/portal/dev/Taller.astro', import.meta.url), 'utf8');
  for (const a of ['data-rc-editar', 'data-rc-solo-pdf', 'data-rc-borrador']) assert.ok(taller.includes(a), a);
  const js = fs.readFileSync(new URL('../src/scripts/portal/panel/dev/taller/PublicarRecursos.js', import.meta.url), 'utf8');
  assert.match(js, /pedirLibro\(this\.libroId\)/);
  assert.match(js, /irAlEditor\(window\)/);
  /* el borrador: se dice que hacer, con los nombres de los botones de alla, y por que se pide */
  assert.match(tx.rcHayBorrador, /Developer-Mode → Recursos/);
  assert.match(tx.rcHayBorrador, /«Publicar los cambios»/);
  assert.match(tx.rcHayBorrador, /«Descartar los cambios»/);
  assert.match(tx.rcHayBorrador, /Después vuelve aquí/);
  assert.ok(!/Developer-Mode → Libros/.test(tx.rcHayBorrador + tx.rcHayBorradorAntes), 'la seccion se llama Recursos');
  assert.match(tx.rcHayBorradorAntes, /no se puede cambiar el PDF/);
  const { PORTAL_TEXTOS: P2 } = await import('../src/data/portal/textos.js');
  const dev = P2.es.panel.dev;
  assert.equal(dev.publicarCambios, 'Publicar los cambios');
  assert.equal(dev.descartar, 'Descartar los cambios');
  for (const k of ['rcHayBorrador', 'rcHayBorradorAntes', 'rcSoloPdf', 'rcLomoFallo', 'cpLomoFallo']) assert.ok(!/JSON|backend|API|bucket|SQL|storage/i.test(tx[k]), k);
  /* el aviso de antes de pulsar y el de despues dicen lo mismo de fondo; ambos usan la misma regla que publicarLibro */
  assert.match(js, /entrada && entrada\.borrador/);
  assert.match(js, /if \(hayBorrador\) this\.publicar\.disabled = true/);
  assert.match(js, /rc-editar|data-rc-editar/);
});
await ok('E4a · «Actualizar tambien Recursos»: un lomo que no se pudo copiar se dice, y un exito normal no dice nada de mas', async () => {
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const tx = PORTAL_TEXTOS.es.panel.taller;
  const ok1 = AR.textoDeActualizar({ ok: true, clave: 'cpRecursosListo' }, { ok: true, lomo: 'copiado' }, tx, () => '');
  assert.equal(ok1, tx.cpRecursosListo);
  const ok2 = AR.textoDeActualizar({ ok: true, clave: 'cpRecursosListo' }, { ok: true, lomo: 'fallo' }, tx, () => '');
  assert.ok(ok2.endsWith(tx.cpLomoFallo));
  assert.equal(AR.textoDeActualizar({ ok: true, clave: 'cpRecursosListo' }, { ok: true, lomo: 'sin' }, tx, () => ''), tx.cpRecursosListo);
});

console.log('las figuras (D1)');
{
  const A5 = { anchoMm: 148, altoMm: 210 }, CARTA = { anchoMm: 215.9, altoMm: 279.4 };
  /* Todo valor del arbol pasa la misma puerta de armar.js: etiqueta, atributo (con su valor) y estilo */
  const revisar = (n, dentro = false) => {
    assert.ok(ETIQUETAS_HOJA.has(n.tag), n.tag);
    assert.ok(dentro || n.tag === 'svg', 'la raiz es un svg');
    assert.ok(!dentro || n.tag !== 'svg', 'sin svg anidado');
    assert.ok(!n.hijos.length || n.tag === 'svg', 'solo el svg tiene hijos');
    for (const [k, v] of Object.entries(n.attrs)) { assert.ok(ATRIBUTOS_HOJA.has(k), k); assert.ok(valorSeguro(n.tag, k, v), `${n.tag} ${k}=${v}`); }
    for (const [k, v] of Object.entries(n.estilo)) { assert.ok(ESTILOS_HOJA.has(k), k); assert.ok(estiloSeguro(k, v), `${k}: ${v}`); }
    n.hijos.forEach((h) => revisar(h, true));
  };
  const base = { id: 'o-abcd1234', tipo: 'figura', x: 10, y: 10, w: 50, h: 25, rot: 0, relleno: '#c9a227', borde: '#112233', grosor: 2 };
  const hijos = (o, mm = A5) => arbolFigura(o, mm).hijos;
  const num = (v) => Number(v);

  await ok('cada forma y cada variante dibuja solo lo que armar.js deja pasar, con colores distintos, iguales o ninguno', () => {
    for (const forma of FORMAS_FIGURA) {
      for (const variante of VARIANTES_FIGURA[forma].length ? VARIANTES_FIGURA[forma] : ['']) {
        for (const colores of [{}, { borde: '#c9a227' }, { relleno: '' }, { borde: '' }, { relleno: '', borde: '' }, { grosor: 0 }]) {
          for (const extra of [{}, { radio: 6 }, { cuadricula: false }, { w: .5, h: .5 }, { w: 300, h: 300 }]) {
            const a = arbolFigura({ ...base, forma, variante, ...colores, ...extra }, A5);
            revisar(a);
            assert.ok(JSON.stringify(a).length < 20000);
            for (const h of a.hijos) { assert.ok(!h.attrs.d || h.attrs.d.length <= 10000); assert.ok(!h.attrs.points || h.attrs.points.length <= 4000); }
          }
        }
      }
    }
  });
  await ok('el viewBox mide milimetros reales y cambia con la hoja; sin medida de hoja, 148 × 210', () => {
    assert.equal(arbolFigura(base, A5).attrs.viewBox, '0 0 74 52.5');
    assert.equal(arbolFigura(base, CARTA).attrs.viewBox, `0 0 ${Math.round(215.9 * 50) / 100} ${Math.round(279.4 * 25 * 10) / 1000}`);
    for (const mm of [undefined, null, {}, { anchoMm: 'x', altoMm: -5 }, { anchoMm: Infinity, altoMm: 1e999 }, 'a']) assert.equal(arbolFigura(base, mm).attrs.viewBox, '0 0 74 52.5');
  });
  await ok('cuadrado: el borde se mete su mitad (mas una holgura de 0,12 mm) y las esquinas no pasan de la mitad del lado', () => {
    const [rellena, borde] = hijos({ ...base, forma: 'rect', radio: 5 });
    assert.deepEqual([rellena.attrs.x, rellena.attrs.y, rellena.attrs.width, rellena.attrs.height, rellena.attrs.rx], ['1.12', '1.12', '71.76', '50.26', '5']);
    assert.equal(rellena.attrs.fill, 'currentColor'); assert.equal(rellena.attrs.stroke, 'none'); assert.equal(rellena.estilo.color, '#c9a227');
    assert.equal(borde.attrs.fill, 'none'); assert.equal(borde.attrs.stroke, 'currentColor'); assert.equal(borde.attrs['stroke-width'], '2'); assert.equal(borde.estilo.color, '#112233');
    assert.equal(hijos({ ...base, forma: 'rect', radio: 20, w: 10, h: 10 })[0].attrs.rx, String(Math.round(((14.8 - 2.24) / 2) * 1000) / 1000));
    assert.equal(hijos({ ...base, forma: 'rect', radio: 0 })[0].attrs.rx, undefined);
    /* El borde no engorda al agrandar: mismo grosor en mm con otra caja */
    assert.equal(hijos({ ...base, forma: 'rect', w: 90, h: 80 })[1].attrs['stroke-width'], '2');
  });
  await ok('un solo color en relleno y borde da una sola forma; sin ninguno, nada; sin grosor, sin borde', () => {
    assert.equal(hijos({ ...base, forma: 'elipse', borde: '#c9a227' }).length, 1);
    const [u] = hijos({ ...base, forma: 'elipse', borde: '#c9a227' });
    assert.deepEqual([u.attrs.fill, u.attrs.stroke], ['currentColor', 'currentColor']);
    assert.equal(hijos({ ...base, forma: 'elipse', relleno: '', borde: '' }).length, 0);
    assert.equal(hijos({ ...base, forma: 'elipse', grosor: 0 }).length, 1);
    assert.equal(hijos({ ...base, forma: 'elipse', grosor: 0 })[0].attrs.rx, '37');
  });
  await ok('circulo u ovalo: centrado, dentro de la caja con su borde', () => {
    const [e] = hijos({ ...base, forma: 'elipse', relleno: '#c9a227' });
    assert.deepEqual([e.tag, e.attrs.cx, e.attrs.cy, e.attrs.rx, e.attrs.ry], ['ellipse', '37', '26.25', '35.88', '25.13']);
  });
  await ok('triangulo: punta arriba o esquina recta, y esquinas redondas con curvas', () => {
    const iso = hijos({ ...base, forma: 'triangulo', variante: 'isosceles', borde: '' })[0];
    assert.equal(iso.tag, 'polygon'); assert.equal(iso.attrs.points, '37,0 74,52.5 0,52.5');
    assert.equal(hijos({ ...base, forma: 'triangulo', variante: 'rectangulo', borde: '' })[0].attrs.points, '0,0 0,52.5 74,52.5');
    const red = hijos({ ...base, forma: 'triangulo', variante: 'isosceles', radio: 6, borde: '' })[0];
    assert.equal(red.tag, 'path'); assert.equal((red.attrs.d.match(/Q/g) || []).length, 3); assert.ok(red.attrs.d.endsWith('Z'));
    assert.equal(hijos({ ...base, forma: 'triangulo', variante: 'raro', borde: '' })[0].attrs.points, '37,0 74,52.5 0,52.5');
  });
  await ok('flecha: una o dos puntas, siempre dentro de su caja', () => {
    for (const [v, n] of [['una', 7], ['doble', 10]]) {
      const p = hijos({ ...base, forma: 'flecha', variante: v, borde: '' })[0].attrs.points.split(' ').map((q) => q.split(',').map(num));
      assert.equal(p.length, n);
      assert.ok(p.every(([x, y]) => x >= 0 && x <= 74 && y >= 0 && y <= 52.5));
    }
  });
  await ok('plano cartesiano: ejes con punta, cuadricula opcional a 0,35, sin texto, y cada variante con su origen', () => {
    for (const v of VARIANTES_FIGURA.plano) {
      const h = hijos({ ...base, forma: 'plano', variante: v, relleno: '', celdas: 5 });
      const rayas = h.filter((x) => x.tag === 'line'), cuad = h.find((x) => x.tag === 'path' && x.estilo.opacity), cabezas = h.find((x) => x.tag === 'path' && !x.estilo.opacity);
      assert.equal(rayas.length, 2, v);
      assert.equal(cuad.estilo.opacity, '0.35');
      assert.equal((cabezas.attrs.d.match(/Z/g) || []).length, v === 'completo' ? 4 : v === 'cuadrante' ? 2 : 3, v);
      assert.ok(h.every((x) => !x.hijos.length && !('texto' in x)));
      assert.equal(hijos({ ...base, forma: 'plano', variante: v, relleno: '', cuadricula: false }).filter((x) => x.estilo.opacity).length, 0);
    }
    /* Mas celdas, mas rayas; y las rayas nunca pasan del tope */
    const rayas = (c) => hijos({ ...base, forma: 'plano', variante: 'completo', celdas: c, relleno: '' })[0].attrs.d.split('M').length - 1;
    assert.ok(rayas(10) > rayas(2));
    assert.ok(hijos({ ...base, forma: 'plano', variante: 'completo', celdas: 20, w: 300, h: .5 }).every((x) => !x.attrs.d || x.attrs.d.length <= 10000));
    /* El fondo del plano sale solo si hay relleno; sin color de ejes, no hay ejes */
    assert.equal(hijos({ ...base, forma: 'plano', relleno: '#eeeeee' })[0].tag, 'rect');
    assert.equal(hijos({ ...base, forma: 'plano', relleno: '', borde: '' }).length, 0);
  });
  await ok('lo hostil se limpia: listas blancas, topes y numeros raros', () => {
    const l = limpiarFigura({ forma: '<script>', variante: 'url(x)', relleno: 'url(#x)', borde: 'red;x:url(y)', grosor: 1e999, radio: -9, opacidad: NaN, celdas: Infinity, cuadricula: 'x' });
    assert.deepEqual(l, { forma: 'rect', variante: '', relleno: '', borde: '', grosor: .5, radio: 0, opacidad: 100, celdas: 4, cuadricula: true, alt: '' });
    const t = limpiarFigura({ forma: 'plano', variante: 'x', grosor: 99, radio: 99, opacidad: 1, celdas: 99, relleno: 'RGB(10, 20, 30)', borde: '#ABCDEF' });
    assert.deepEqual([t.variante, t.grosor, t.radio, t.opacidad, t.celdas, t.relleno, t.borde], ['completo', 10, 20, 20, 20, '#0a141e', '#abcdef']);
    assert.equal(limpiarFigura({ forma: 'triangulo', variante: { x: 1 } }).variante, 'isosceles');
    assert.equal(limpiarFigura({ forma: 'flecha', variante: 'rectangulo' }).variante, 'una');
    assert.equal(limpiarFigura({ forma: ['rect'] }).forma, 'rect');
    assert.equal(limpiarFigura({ forma: '__proto__' }).forma, 'rect');
    assert.equal(limpiarFigura({ grosor: '5', opacidad: '50', radio: '3' }).grosor, .5);
    for (const raro of [null, undefined, 5, 'x', [], () => 1]) assert.equal(limpiarFigura(raro).forma, 'rect');
    for (const v of [NaN, Infinity, -Infinity, 1e999, -1e999, -5, 0, '1e999', 'url(x)', {}, [], null, undefined, true]) {
      for (const forma of FORMAS_FIGURA) {
        const a = arbolFigura({ forma, variante: VARIANTES_FIGURA[forma][0], relleno: '#112233', borde: '#445566', w: v, h: v, grosor: v, radio: v, opacidad: v, celdas: v, rot: v }, { anchoMm: v, altoMm: v });
        revisar(a);
        const s = JSON.stringify(a);
        assert.ok(!/NaN|Infinity|undefined|url\(|null/.test(s), s.slice(0, 200));
      }
    }
  });
  await ok('texto, URL o SVG escritos en cualquier campo no llegan al dibujo', () => {
    const malo = '"><script>alert(1)</script>url(javascript:x)<svg onload=x>';
    const o = { ...base, forma: 'plano', variante: malo, relleno: malo, borde: malo, texto: malo, d: malo, points: malo, href: malo, nombre: malo, estilo: malo, transform: malo, svg: malo };
    const s = JSON.stringify(arbolFigura(o, A5)) + JSON.stringify(limpiarObjetos([{ ...o, tipo: 'figura' }]));
    assert.ok(!/script|alert|javascript|onload|url\(|href|nombre/.test(s), s.slice(0, 300));
    const r = limpiarObjetos([{ ...o, tipo: 'figura' }])[0];
    assert.deepEqual(Object.keys(r).sort(), ['alt', 'borde', 'celdas', 'cuadricula', 'forma', 'grosor', 'h', 'id', 'opacidad', 'radio', 'relleno', 'rot', 'tipo', 'variante', 'w', 'x', 'y']);
  });
  await ok('es determinista, y limpiar es idempotente', () => {
    const o = { ...base, forma: 'triangulo', variante: 'rectangulo', radio: 3, opacidad: 55, rot: 12.3456 };
    assert.equal(JSON.stringify(arbolFigura(o, A5)), JSON.stringify(arbolFigura(o, A5)));
    const una = limpiarObjetos([o]), dos = limpiarObjetos(una);
    assert.deepEqual(una, dos);
    assert.equal(una[0].rot, 12.35);
    assert.equal(una[0].opacidad, 55);
  });
  await ok('en el PDF: caja, giro y opacidad con lo que armar.js acepta; el CSS compartido no lleva url()', () => {
    const f = (extra) => aNodos(doc({ type: 'paginaLibre', attrs: { objetos: [{ ...base, forma: 'flecha', rot: 30, ...extra }] } }), 'pdf', { paginaMm: CARTA })[0].hijos[0].hijos[0];
    const e = f({ opacidad: 60 });
    assert.equal(e.clase, 'obj obj--figura');
    assert.deepEqual([e.estilo.left, e.estilo.top, e.estilo.width, e.estilo.height, e.estilo.transform, e.estilo.opacity], ['10%', '10%', '50%', '25%', 'rotate(30deg)', '0.6']);
    assert.equal(e.hijos[0].attrs.viewBox, '0 0 107.95 69.85');
    permitido(e);
    assert.equal(f({ opacidad: 100 }).estilo.opacity, undefined);
    assert.equal(f({ opacidad: 20 }).estilo.opacity, '0.2');
    assert.equal(f({ opacidad: 7 }).estilo.opacity, '0.2');
    for (const p of [20, 21, 33, 35, 99, 100]) assert.ok(estiloSeguro('opacity', opacidadCss(p)), String(p));
    const css = cssLibro({});
    assert.match(css, /\.libro \.obj--figura > svg \{[^}]*width: 100%[^}]*height: 100%/);
    assert.ok(!/url\s*\(|@import/i.test(css));
  });
  await ok('el libro entero: cada hoja manda su medida, y la figura sale igual que en la mesa (mismo arbol)', () => {
    const cap = [{ id: 'c1', titulo: 'Uno', contenido: doc({ type: 'paginaLibre', attrs: { objetos: [{ ...base, forma: 'elipse' }] } }) }];
    for (const [pagina, vb] of [[{}, '0 0 74 52.5'], [{ anchoMm: 215.9, altoMm: 279.4 }, '0 0 107.95 69.85']]) {
      const h = aHoja(new Obra({ titulo: 'T', pagina }).aDatos(), cap, {});
      h.nodos.forEach(permitido);
      assert.ok(JSON.stringify(h.nodos).includes(`"viewBox":"${vb}"`), vb);
      assert.ok(JSON.stringify(h.nodos).includes(JSON.stringify(arbolFigura({ ...base, forma: 'elipse' }, new ConfigPagina(pagina)))));
    }
  });
  await ok('cada figura nueva nace valida y con medida propia', () => {
    for (const forma of FORMAS_FIGURA) {
      const n = FIGURA_NUEVA[forma];
      assert.deepEqual(limpiarFigura({ forma, ...n.datos }), { forma, ...n.datos });
      assert.ok(n.mm[0] > 0 && n.mm[1] > 0);
    }
  });
  await ok('la medida de la hoja rara se limpia igual en la mesa y en el PDF (ConfigPagina)', () => {
    for (const pagina of [{}, { anchoMm: 1e9, altoMm: -5 }, { anchoMm: 'x' }, { anchoMm: NaN, altoMm: Infinity }, { anchoMm: 0, altoMm: 99999 }]) {
      const c = new ConfigPagina(pagina), mesa = arbolFigura({ ...base, forma: 'triangulo', radio: 3 }, { anchoMm: c.anchoMm, altoMm: c.altoMm });
      const h = aHoja(new Obra({ titulo: 'T', pagina }).aDatos(), [{ id: 'c1', titulo: 'U', contenido: doc({ type: 'paginaLibre', attrs: { objetos: [{ ...base, forma: 'triangulo', radio: 3 }] } }) }], {});
      assert.ok(JSON.stringify(h.nodos).includes(JSON.stringify(mesa)), JSON.stringify(pagina));
      revisar(mesa);
    }
  });
  await ok('el plano con una caja enorme sigue dentro de los topes de armar.js, y un numero fuera de 1e6 no pasa', () => {
    const a = arbolFigura({ ...base, forma: 'plano', celdas: 20, w: 300, h: 300, relleno: '' }, { anchoMm: 30000, altoMm: 30000 });
    revisar(a);
    assert.ok(a.hijos.every((h) => !h.attrs.d || h.attrs.d.length <= 10000));
    assert.ok(a.hijos[0].attrs.d.length > 1000);
    assert.equal(valorSeguro('rect', 'width', '999999'), true);
    for (const v of ['1000001', '1e7', '-2e6', '99999999']) assert.equal(valorSeguro('rect', 'width', v), false, v);
    assert.equal(valorSeguro('svg', 'viewBox', '0 0 2000000 10'), false);
  });
  await ok('el borde del cuadrado sale con esquina viva, y redondo solo si hay radio; todo cabe en su caja', () => {
    const union = (o) => hijos({ ...base, relleno: '', ...o })[0].attrs['stroke-linejoin'];
    assert.equal(union({ forma: 'rect', radio: 0 }), 'miter');
    assert.equal(union({ forma: 'rect', radio: 4 }), 'round');
    assert.equal(union({ forma: 'triangulo', radio: 0 }), 'round');
    assert.equal(union({ forma: 'flecha' }), 'round');
    assert.equal(union({ forma: 'elipse' }), 'round');
    /* La punta de la esquina viva queda dentro: el trazo mas la holgura caben */
    const r = hijos({ ...base, relleno: '', forma: 'rect', radio: 0 })[0].attrs;
    assert.ok(num(r.x) - num(r['stroke-width']) / 2 >= 0 && num(r.x) + num(r.width) + num(r['stroke-width']) / 2 <= 74);
  });
  await ok('el plano nunca se sale de su caja, ni con un grosor de 10 mm en una caja pequena', () => {
    const dentro = (n, W, H) => {
      const e = .01;
      const par = (cadena) => (cadena.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      for (const h of n.hijos) {
        if (h.tag === 'line') {
          const a = h.attrs, m = num(a['stroke-width']) / 2;
          const horizontal = a.y1 === a.y2;
          for (const [x, y] of [[num(a.x1), num(a.y1)], [num(a.x2), num(a.y2)]]) assert.ok(x - (horizontal ? 0 : m) >= -e && x + (horizontal ? 0 : m) <= W + e && y - (horizontal ? m : 0) >= -e && y + (horizontal ? m : 0) <= H + e, `linea ${x},${y} +-${m}`);
        } else if (h.attrs.d) {
          const p = par(h.attrs.d);
          for (let k = 0; k < p.length; k += 2) assert.ok(p[k] >= -e && p[k] <= W + e && p[k + 1] >= -e && p[k + 1] <= H + e, `trazo ${p[k]},${p[k + 1]}`);
        } else if (h.tag === 'rect') assert.ok(num(h.attrs.width) <= W + e && num(h.attrs.height) <= H + e);
      }
    };
    for (const [w, h] of [[8, 8], [5, 30], [30, 5], [1, 1], [40, 20]]) for (const variante of VARIANTES_FIGURA.plano) for (const grosor of [10, 3, .2]) {
      const o = { ...base, forma: 'plano', variante, w, h, grosor, relleno: '#eeeeee', celdas: 6 }, a = arbolFigura(o, A5);
      const [, , W, H] = a.attrs.viewBox.split(' ').map(Number);
      dentro(a, W, H);
    }
  });
  await ok('la flecha de una punta en una caja estrecha: la cabeza no pasa de la mitad del largo', () => {
    for (const w of [1, 3, 8, 50]) {
      const p = hijos({ ...base, forma: 'flecha', variante: 'una', w, h: 40, borde: '' })[0].attrs.points.split(' ').map((q) => q.split(',').map(num));
      const W = num(arbolFigura({ ...base, w }, A5).attrs.viewBox.split(' ')[2]), xs = p.map((q) => q[0]), cuerpoFin = Math.max(...xs.filter((x) => x < Math.max(...xs)));
      assert.ok(Math.max(...xs) - cuerpoFin <= W * .5 + .01, `w=${w}`);
      assert.ok(p.every(([x, y]) => x >= -.01 && x <= W + .01 && y >= -.01));
    }
  });
  await ok('«Qué muestra»: una linea limpia, y en el PDF role=img con su texto o aria-hidden', () => {
    const malo = '  Un mapa\n</style><script>x</script>\r\n\u0007‮⁦con\tcontrol​  ';
    const l = limpiarFigura({ alt: malo });
    assert.ok(!/[\n\r\t\u0007‮⁦​]/.test(l.alt), JSON.stringify(l.alt));
    assert.equal(l.alt.startsWith('Un mapa </style>'), true);
    assert.equal(limpiarFigura({ alt: 'a'.repeat(900) }).alt.length, 300);
    for (const raro of [5, {}, [], null, NaN, ['x']]) assert.equal(limpiarFigura({ alt: raro }).alt, '');
    const e = (alt) => aNodos(doc({ type: 'paginaLibre', attrs: { objetos: [{ ...base, forma: 'rect', alt }] } }), 'pdf', {})[0].hijos[0].hijos[0];
    assert.deepEqual([e('Un mapa').attrs.role, e('Un mapa').attrs['aria-label'], e('Un mapa').attrs['aria-hidden']], ['img', 'Un mapa', undefined]);
    assert.deepEqual([e('').attrs.role, e('').attrs['aria-hidden']], [undefined, 'true']);
    permitido(e('Un mapa')); permitido(e(malo)); permitido(e(''));
    for (const [k, v] of [['role', 'img'], ['aria-label', 'Un mapa']]) assert.equal(valorSeguro('div', k, v), true, k);
    for (const [t2, k, v] of [['span', 'role', 'img'], ['div', 'role', 'button'], ['div', 'aria-label', 'a\nb'], ['div', 'aria-label', 'a‮b'], ['div', 'aria-label', 'x'.repeat(301)], ['div', 'aria-hidden', 'false'], ['div', 'role', 'img" onclick="x']]) assert.equal(valorSeguro(t2, k, v), false, `${t2} ${k}`);
  });
  await ok('un objeto sin id o con un id repetido recibe uno propio en la mesa, estable, y objeto("") no elige nada', async () => {
    const { HojaLibre } = await import('../src/scripts/portal/panel/dev/taller/HojaLibre.js');
    const ctx = { ids: [] }, lista = [{ id: '' }, { id: 'o-aaaaaaaa' }, { id: 'o-aaaaaaaa' }, { id: '' }, { id: 'o-bbbbbbbb' }];
    const a = HojaLibre.prototype.conIds.call(ctx, lista);
    assert.equal(new Set(a.map((x) => x.id)).size, 5);
    assert.ok(a.every((x) => /^o-[a-z0-9]{8}$/.test(x.id)));
    assert.deepEqual([a[1].id, a[4].id], ['o-aaaaaaaa', 'o-bbbbbbbb']);
    assert.deepEqual(HojaLibre.prototype.conIds.call(ctx, lista).map((x) => x.id), a.map((x) => x.id));
    assert.equal(HojaLibre.prototype.objeto.call({ elegido: '', objetos: a }), null);
    assert.equal(HojaLibre.prototype.objeto.call({ elegido: '', objetos: [{ id: '' }] }, ''), null);
    assert.equal(HojaLibre.prototype.objeto.call({ elegido: a[0].id, objetos: a }).id, a[0].id);
  });
  await ok('una pagina con 200 figuras se guarda entera, y la 201 no', () => {
    const muchas = Array.from({ length: 205 }, (_, i) => ({ ...base, id: `o-${String(i).padStart(8, '0')}`, forma: FORMAS_FIGURA[i % 5] }));
    assert.equal(limpiarObjetos(muchas).length, 200);
  });
}

console.log('encabezado y numero en paginas de PDF y de diseño (pasos 2 y 3)');
{
  const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
  const C = await import('../src/scripts/contenido/taller/CabezaLibro.js');
  const ML = await import('../src/scripts/contenido/taller/MarcasLibre.js');
  const { datos: datosLibre } = await import('../src/scripts/contenido/taller/tipos/paginaLibre.js');
  const hoja = (extra = {}) => ({ type: 'paginaLibre', attrs: { objetos: [], ...extra } });
  const capi = (id, titulo, extra, ...bloques) => ({ id, titulo, contenido: { ...extra, doc: { type: 'doc', content: bloques } } });
  const todos = (n, f, l = []) => { if (n && typeof n === 'object') { if (f(n)) l.push(n); (n.hijos || []).forEach((h) => todos(h, f, l)); } return l; };
  const textos = (n) => todos(n, (x) => typeof x.texto === 'string').map((x) => x.texto);
  const conClase = (n, c) => todos(n, (x) => (x.clase || '').split(' ').includes(c));
  await ok('B0: sin nombre, el encabezado dice el papel («Día 1»); con nombre, lo de siempre', () => {
    const cs = capitulosParaIndice([capi('a', 'Portada', {}, hoja()), capi('b', '', { rol: 'custom', rolTexto: 'Día 1' }, hoja(), parrafo('x')),
      capi('c', 'Lo que dice', { titulo: 'Lo que dice', rol: 'custom', rolTexto: 'Día 2' }, parrafo('y')), capi('d', '', { rol: 'introduccion' }, parrafo('z'))]);
    const ctx = C.contextosDeCabeza(cs, { rotulo: {}, portada: true });
    const partes = { rotulo: true, nombre: true, rol: false, subetapa: false };
    assert.equal(C.textoDeCabeza(ctx[1], '', partes), 'Día 1');
    assert.equal(C.textoDeCabeza(ctx[2], '', partes), 'Lo que dice', 'con nombre, el nombre');
    assert.equal(C.textoDeCabeza(ctx[3], '', partes), 'Introducción', 'un papel de la lista, con su nombre');
    assert.equal(C.textoDeCabeza(ctx[1], '', { ...partes, rol: true }), 'Día 1', 'no se repite');
    assert.equal(C.textoDeCabeza(ctx[1], '', { nombre: false, rotulo: false }), '', 'apagado sigue apagado');
  });
  await ok('B0: el contenido lleva el capitulo sin nombre con su papel; con «verRol», como antes', () => {
    const cs = capitulosParaIndice([capi('b', '', { rol: 'custom', rolTexto: 'Día 1' }, parrafo('x')), capi('c', 'Uno', {}, parrafo('y'))]);
    assert.deepEqual(I.entradasDe(cs, { subtemas: false }).map((f) => `${f.rotulo || ''}|${f.titulo}`), ['|Día 1', '|Uno']);
    assert.deepEqual(I.entradasDe(cs, { subtemas: false, verRol: true }).map((f) => `${f.rotulo || ''}|${f.titulo}`), ['Día 1|', '|Uno']);
  });
  await ok('B1: en automatico, el capitulo 1 es portada solo con dos hojas o menos; «si» sigue siendo si', () => {
    const resto = capi('z', 'Uno', {}, parrafo('a'));
    const de = (n) => capitulosParaIndice([capi('p', '', {}, ...Array.from({ length: n }, () => hoja())), resto]);
    assert.equal(I.hayPortada(de(1), 'auto'), true);
    assert.equal(I.hayPortada(de(2), 'auto'), true);
    assert.equal(I.hayPortada(de(3), 'auto'), false);
    assert.equal(I.hayPortada(de(6), 'auto'), false);
    assert.equal(I.hayPortada(de(6), 'si'), true);
    assert.equal(I.debeFijarPortada(de(6), 'auto'), false);
    assert.equal(I.debeFijarPortada(de(2), 'auto'), true);
    /* Dos hojas y texto debajo son tres: ya no es portada */
    assert.equal(I.hayPortada(capitulosParaIndice([capi('p', '', {}, hoja(), hoja(), parrafo('texto')), resto]), 'auto'), false);
    assert.equal(I.hayPortada(capitulosParaIndice([capi('p', '', {}, { type: 'paragraph' }, hoja(), hoja(), { type: 'paragraph' }), resto]), 'auto'), true, 'renglones vacios no cuentan');
  });
  await ok('el libro y cada pagina: encendido por omision, «Sin encabezado» y «Sin número» por pagina', () => {
    assert.equal(new ConfigPagina({}).enLibres, true);
    assert.equal(new ConfigPagina({ enLibres: false }).enLibres, false);
    assert.equal(new ConfigPagina({ enLibres: 'no' }).enLibres, true);
    assert.equal(new ConfigPagina(new ConfigPagina({ enLibres: false }).aDatos()).enLibres, false);
    const a = datosLibre(null, { sinCabeza: true, sinNumero: true, objetos: [] });
    assert.deepEqual([a.sinCabeza, a.sinNumero], [true, true]);
    const b = datosLibre(null, { sinCabeza: 'si', sinNumero: 1, objetos: [] });
    assert.deepEqual([b.sinCabeza, b.sinNumero], [false, false]);
    const l = limpiarContenido(doc(hoja({ sinNumero: true }))).contenido.doc.content[0].attrs;
    assert.deepEqual([l.sinCabeza, l.sinNumero], [false, true]);
  });
  await ok('las marcas: el mismo texto, lado y lugar que una hoja de texto; nada en las tapas ni sin numero', () => {
    const config = new ConfigPagina({ numeros: { lugar: 'pie-exterior' }, cabeza: { ver: true, lados: C.lugaresDeCombinacion('clasico') }, autor: 'Ana' });
    const p = config.enPixeles(), ctx = { rotulo: '', nombre: 'Día 1', rol: '', inicial: '' }, datos = { titulo: 'El libro', autor: 'Ana' };
    const base = { config, attrs: datosLibre(null, { objetos: [] }), ctx, sub: '', datos, papelCapitulo: '#ffffff' };
    const izq = ML.marcasDeLibre({ ...base, numero: 4 }), der = ML.marcasDeLibre({ ...base, numero: 5 });
    assert.deepEqual(izq.lista.map((m) => `${m.tipo}:${m.texto}:${m.alinear}`), ['cabeza:Ana:izq', 'cabeza:El libro:der', 'numero:4:izq']);
    assert.deepEqual(der.lista.map((m) => `${m.tipo}:${m.texto}:${m.alinear}`), ['cabeza:Día 1:centro', 'numero:5:der']);
    const cab = der.lista[0], num = der.lista[1];
    assert.equal(cab.y, Math.round((10 / 25.4) * 96 * 100) / 100);
    assert.equal(cab.pt, 9);
    assert.deepEqual([num.x, num.ancho, num.y, num.pt], [p.ml, p.ancho, p.H - p.mb / 2, 9]);
    /* Sin fondo de imagen no hay etiqueta; con fondo, una del papel del capitulo; la tinta, la que se lee sobre ese papel */
    assert.deepEqual([der.fondo, der.tinta], ['', '#111111']);
    const sobre = ML.marcasDeLibre({ ...base, attrs: datosLibre(null, { fondo: 'taller/o/p/1.webp', objetos: [] }), papelCapitulo: '#1a1a1a', numero: 5 });
    assert.deepEqual([sobre.fondo, sobre.tinta], ['#1a1a1a', '#ffffff']);
    assert.equal(ML.marcasDeLibre({ ...base, numero: 5, tapa: true }), null);
    assert.equal(ML.marcasDeLibre({ ...base, numero: 0 }), null);
    assert.equal(ML.marcasDeLibre({ ...base, numero: 1.5 }), null);
    assert.deepEqual(ML.marcasDeLibre({ ...base, attrs: datosLibre(null, { sinCabeza: true, objetos: [] }), numero: 5 }).lista.map((m) => m.tipo), ['numero']);
    assert.deepEqual(ML.marcasDeLibre({ ...base, attrs: datosLibre(null, { sinNumero: true, objetos: [] }), numero: 5 }).lista.map((m) => m.tipo), ['cabeza']);
    assert.equal(ML.marcasDeLibre({ ...base, attrs: datosLibre(null, { sinNumero: true, sinCabeza: true, objetos: [] }), numero: 5 }), null);
    assert.equal(ML.marcasDeLibre({ ...base, config: new ConfigPagina({ enLibres: false, cabeza: { ver: true } }), numero: 5 }), null);
    assert.deepEqual(ML.marcasDeLibre({ ...base, ctx: null, numero: 5 }).lista.map((m) => m.tipo), ['numero'], 'sin encabezado en el libro');
    assert.equal(ML.marcasDeLibre({ ...base, config: new ConfigPagina({ numeros: { ver: false } }), ctx: null, numero: 5 }), null);
    /* El numero dentro del encabezado tambien es el de la hoja */
    const conNum = new ConfigPagina({ numeros: { ver: false }, cabeza: { ver: true, lados: { izquierda: {}, derecha: { der: { que: 'numero' } } } } });
    assert.deepEqual(ML.marcasDeLibre({ ...base, config: conNum, numero: 7 }).lista.map((m) => `${m.tipo}:${m.texto}`), ['cabeza:7']);
    /* El arbol pasa la puerta de la hoja */
    const arbol = ML.arbolDeMarcas(sobre, config);
    permitido(arbol);
    assert.equal(arbol.clase, 'marcas-libre');
    assert.ok(JSON.stringify(arbol).includes('"background-color":"#1a1a1a"'));
    assert.ok(!JSON.stringify(ML.arbolDeMarcas(der, config)).includes('background-color'));
  });
  await ok('la hoja de impresion: cada pagina libre lleva sus marcas dentro de su caja, con el numero que mide la mesa', () => {
    const caps = [
      capi('p', '', {}, hoja({ fondo: 'taller/o/p/1.webp' })),
      capi('d1', '', { rol: 'custom', rolTexto: 'Día 1' }, hoja({ fondo: 'taller/o/p/2.webp' }), parrafo('Texto')),
      capi('d2', 'Día 2', { titulo: 'Día 2' }, hoja({ sinNumero: true }), parrafo('Más')),
      capi('f', '', { rol: 'contraportada' }, hoja())
    ];
    const pagina = { portada: 'si', cabeza: { ver: true } };
    const h = aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), caps, { libres: [[1], [2], [4], [6]] });
    h.nodos.forEach(permitido);
    const libres = conClase(h.nodos[0], 'pag-libre');
    assert.equal(libres.length, 4);
    const marcas = libres.map((l) => conClase(l, 'marcas-libre'));
    assert.deepEqual(marcas.map((m) => m.length), [0, 1, 1, 0], 'ni la portada ni la contraportada');
    assert.deepEqual(textos(marcas[1][0]), ['Día 1', '2']);
    assert.deepEqual(textos(marcas[2][0]), ['Día 2'], 'sin numero en esa pagina');
    /* Dentro de la caja, despues de lo demas: va encima de la imagen */
    const caja = libres[1].hijos[0];
    assert.equal(caja.clase, 'pag-libre__caja');
    assert.equal(caja.hijos[caja.hijos.length - 1].clase, 'marcas-libre');
    assert.match(h.css, /\.marcas-libre \{/);
    /* Sin numeros medidos (otra llamada vieja), nada: mejor sin marca que con un numero inventado */
    assert.equal(conClase(aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), caps, {}).nodos[0], 'marcas-libre').length, 0);
    assert.equal(conClase(aHoja(new Obra({ titulo: 'L', pagina: { ...pagina, enLibres: false } }).aDatos(), caps, { libres: [[1], [2], [4], [6]] }).nodos[0], 'marcas-libre').length, 0);
    /* Lo que no es un numero de verdad no entra */
    assert.equal(conClase(aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), caps, { libres: [[1], ['2'], [-4], null] }).nodos[0], 'marcas-libre').length, 0);
    /* El estilo de las marcas es el mismo en la mesa (cssLibro) y en el PDF */
    assert.match(cssLibro({}), /\.marca-libre--pie \{[^}]*translateY\(-50%\)/);
  });
  await ok('al sacar el PDF: cuantas paginas llevaran marcas (aviso de una vez) y cuantas se quedan sin ellas', async () => {
    const caps = capitulosParaIndice([
      capi('p', '', {}, hoja({ fondo: 'taller/o/p/1.webp' })),
      capi('d1', '', { rol: 'custom', rolTexto: 'Día 1' }, hoja({ fondo: 'taller/o/p/2.webp' }), hoja({ sinCabeza: true, sinNumero: true }), parrafo('Texto')),
      capi('d2', 'Día 2', { titulo: 'Día 2' }, hoja(), parrafo('Más')),
      capi('f', '', { rol: 'contraportada' }, hoja())
    ]);
    const pagina = { portada: 'si' };
    assert.deepEqual(ML.avisoDeLibres(pagina, caps, [[1], [2, 3], [5], [7]]), { lleva: 2, faltan: 0 }, 'ni las tapas ni la que apago todo');
    assert.deepEqual(ML.avisoDeLibres(new ConfigPagina(pagina), caps, [[1], [], [5], [7]]), { lleva: 1, faltan: 1 }, 'un capitulo que la mesa no pudo contar');
    assert.deepEqual(ML.avisoDeLibres(pagina, caps, null), { lleva: 0, faltan: 2 });
    assert.deepEqual(ML.avisoDeLibres(pagina, caps, [[1], [2, '3'], [5], [7]]), { lleva: 1, faltan: 1 }, 'un numero que no es numero');
    assert.deepEqual(ML.avisoDeLibres({ ...pagina, enLibres: false }, caps, [[1], [2, 3], [5], [7]]), { lleva: 0, faltan: 0 });
    assert.deepEqual(ML.avisoDeLibres({ ...pagina, numeros: { ver: false } }, caps, [[1], [2, 3], [5], [7]]), { lleva: 0, faltan: 0 }, 'sin numero ni encabezado en el libro');
    assert.deepEqual(ML.avisoDeLibres({ portada: 'no' }, capitulosParaIndice([capi('a', 'Uno', {}, parrafo('x'))]), []), { lleva: 0, faltan: 0 });
    /* Los textos del aviso existen y dicen donde se apaga */
    const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
    const tx = PORTAL_TEXTOS.es.panel.taller;
    assert.match(tx.avisoLibres, /encabezado y número/);
    assert.match(tx.avisoLibres, new RegExp(tx.numerosEIndice));
    assert.match(tx.libresSinMarcas, /\{n\}/);
    assert.match(tx.libreSinMarcas, /^1 página/);
    for (const k of ['numerosEnLibres', 'libreSinCabeza', 'libreSinNumero']) assert.ok(tx[k], k);
  });
}

console.log('la pagina 1, las tapas y las marcas por PDF (numeracion)');
{
  const N = await import('../src/scripts/contenido/taller/Numeracion.js');
  const ML = await import('../src/scripts/contenido/taller/MarcasLibre.js');
  const { capitulosParaIndice } = await import('../src/scripts/contenido/taller/hoja.js');
  const { datos: datosLibre } = await import('../src/scripts/contenido/taller/tipos/paginaLibre.js');
  const hoja = (extra = {}) => ({ type: 'paginaLibre', attrs: { objetos: [], ...extra } });
  const capi = (id, titulo, extra, ...bloques) => ({ id, titulo, contenido: { ...extra, doc: { type: 'doc', content: bloques } } });
  const todos = (n, f, l = []) => { if (n && typeof n === 'object') { if (f(n)) l.push(n); (n.hijos || []).forEach((h) => todos(h, f, l)); } return l; };
  const textos = (n) => todos(n, (x) => typeof x.texto === 'string').map((x) => x.texto);
  const serie = (c, total) => Array.from({ length: total }, (_, i) => c.folioDe(i + 1));
  const nombres = (c, total) => Array.from({ length: total }, (_, i) => c.etiquetaDe(i + 1) || c.folioDe(i + 1));
  await ok('la numeracion del libro: un libro de antes cuenta como siempre; uno nuevo, como un libro de papel; o desde la hoja que se elija', () => {
    assert.deepEqual(N.limpiarNumeracion(undefined), { modo: 'continua', hoja: 1 });
    assert.deepEqual(N.limpiarNumeracion({ modo: 'libro' }), { modo: 'libro', hoja: 1 });
    assert.deepEqual(N.limpiarNumeracion({ modo: 'hoja', hoja: 5 }), { modo: 'hoja', hoja: 5 });
    assert.deepEqual(N.limpiarNumeracion({ modo: 'hoja', hoja: 2.5 }), { modo: 'hoja', hoja: 1 });
    assert.deepEqual(N.limpiarNumeracion({ modo: 'hoja', hoja: -3 }), { modo: 'hoja', hoja: 1 });
    assert.deepEqual(N.limpiarNumeracion({ modo: 'hoja', hoja: 1e9 }), { modo: 'hoja', hoja: N.HOJA_MAX });
    assert.deepEqual(N.limpiarNumeracion({ modo: '__proto__' }), { modo: 'continua', hoja: 1 });
    assert.deepEqual(new ConfigPagina({}).numeracion, { modo: 'continua', hoja: 1 });
    assert.deepEqual(new ConfigPagina({ numeracion: { modo: 'hoja', hoja: 4 } }).numeracion, { modo: 'hoja', hoja: 4 });
    assert.deepEqual(new ConfigPagina(new ConfigPagina({ numeracion: { modo: 'libro' } }).aDatos()).numeracion, { modo: 'libro', hoja: 1 });
  });
  await ok('como un libro de papel: la portada y su respaldo no cuentan; la pagina 1 es la primera de la derecha', () => {
    const c = N.cuentaDeHojas({ modo: 'libro' }, { total: 12, enPortada: 1, enContra: 1 });
    assert.deepEqual([c.uno, c.ultimo], [3, 10]);
    assert.deepEqual(nombres(c, 12), ['portada', 'respaldoPortada', 1, 2, 3, 4, 5, 6, 7, 8, 'respaldoContra', 'contraportada']);
    /* Una portada de seis paginas («Jesús es la razón»): sus hojas de despues del respaldo son hojas del libro y llevan numero
       (antes iban en blanco); la 1 es la hoja 3, la primera de la derecha despues de la portada y su respaldo */
    const larga = N.cuentaDeHojas({ modo: 'libro' }, { total: 20, enPortada: 6, enContra: 0 });
    assert.equal(larga.uno, 3);
    assert.deepEqual(nombres(larga, 8), ['portada', 'respaldoPortada', 1, 2, 3, 4, 5, 6]);
    /* Sin portada: la primera hoja es la 1; con una contraportada de dos hojas, su respaldo es la primera de ellas */
    assert.deepEqual(nombres(N.cuentaDeHojas({ modo: 'libro' }, { total: 6, enPortada: 0, enContra: 2 }), 6), [1, 2, 3, 4, 'respaldoContra', 'contraportada']);
  });
  await ok('un libro de antes (continua): cada hoja lleva su lugar; las tapas no llevan numero; nada mas cambia', () => {
    const c = N.cuentaDeHojas({ modo: 'continua' }, { total: 12, enPortada: 1, enContra: 1 });
    assert.deepEqual(nombres(c, 12), ['portada', 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 'contraportada']);
    assert.equal(N.paraImpresion(c), null, 'la hoja de impresion no cambia nada');
    assert.deepEqual(nombres(N.cuentaDeHojas({}, { total: 5, enPortada: 2, enContra: 0 }), 5), ['portada', 'respaldoPortada', 3, 4, 5]);
  });
  await ok('desde la hoja que se elija: las de antes no llevan numero; fuera del libro, la ultima', () => {
    const c = N.cuentaDeHojas({ modo: 'hoja', hoja: 5 }, { total: 10, enPortada: 1, enContra: 1 });
    assert.deepEqual(nombres(c, 10), ['portada', 'respaldoPortada', 0, 0, 1, 2, 3, 4, 'respaldoContra', 'contraportada']);
    assert.deepEqual(N.paraImpresion(c), { uno: 5, ultimo: 8 });
    assert.equal(N.cuentaDeHojas({ modo: 'hoja', hoja: 50 }, { total: 10 }).uno, 10);
    assert.equal(N.cuentaDeHojas({ modo: 'hoja', hoja: 1 }, { total: 10, enPortada: 1 }).folioDe(1), 0, 'la portada nunca lleva numero');
    assert.equal(c.folioDe(0), 0); assert.equal(c.folioDe(11), 0); assert.equal(c.folioDe('3'), 0);
    /* Lo que viene de fuera (la mesa al imprimir) se revisa */
    assert.deepEqual(N.cuentaDeImpresion({ uno: 3, ultimo: 10 }), { uno: 3, ultimo: 10 });
    for (const malo of [null, {}, { uno: 0, ultimo: 3 }, { uno: 3, ultimo: 1.5 }, { uno: '3', ultimo: 9 }, { uno: 3, ultimo: 1e9 }]) assert.equal(N.cuentaDeImpresion(malo), null, JSON.stringify(malo));
    assert.deepEqual(N.cuentaDeImpresion({ uno: 5, ultimo: 4 }), { uno: 5, ultimo: 4 }, 'un libro sin ninguna hoja con numero');
  });
  await ok('el contenido «Al final del libro» va despues de la contraportada: un libro de antes lo numera como antes; uno nuevo, sin numero', () => {
    /* 12 hojas: portada, 1…8, contraportada (hoja 10) y dos de contenido al final (11 y 12) */
    const viejo = N.cuentaDeHojas({ modo: 'continua' }, { total: 12, enPortada: 1, enContra: 1, tras: 2 });
    assert.deepEqual(nombres(viejo, 12), ['portada', 2, 3, 4, 5, 6, 7, 8, 9, 'contraportada', 11, 12], 'lo de 3ff7155: el contenido lleva su lugar');
    assert.equal(N.paraImpresion(viejo), null);
    const nuevo = N.cuentaDeHojas({ modo: 'libro' }, { total: 12, enPortada: 1, enContra: 1, tras: 2 });
    assert.deepEqual(nombres(nuevo, 12), ['portada', 'respaldoPortada', 1, 2, 3, 4, 5, 6, 'respaldoContra', 'contraportada', 0, 0]);
    assert.deepEqual(N.paraImpresion(nuevo), { uno: 3, ultimo: 8 });
    /* Sin contraportada, `tras` no cuenta */
    assert.deepEqual(nombres(N.cuentaDeHojas({ modo: 'libro' }, { total: 5, enPortada: 0, enContra: 0, tras: 2 }), 5), [1, 2, 3, 4, 5]);
  });
  await ok('una contraportada de tres hojas o mas: la ultima es la contraportada, la de antes su respaldo, las otras sin numero', () => {
    const c = N.cuentaDeHojas({ modo: 'libro' }, { total: 12, enPortada: 1, enContra: 3 });
    assert.deepEqual(nombres(c, 12), ['portada', 'respaldoPortada', 1, 2, 3, 4, 5, 6, 7, 0, 'respaldoContra', 'contraportada']);
    assert.deepEqual(nombres(N.cuentaDeHojas({ modo: 'continua' }, { total: 8, enPortada: 1, enContra: 3 }), 8), ['portada', 2, 3, 4, 5, 0, 'respaldoContra', 'contraportada']);
  });
  await ok('una portada de varias hojas: solo la portada y su respaldo van sin numero; las demas cuentan segun «La página 1 es…»', () => {
    /* Como un libro, portada de siete hojas: la 1 es la hoja 3 y no queda ninguna en blanco */
    const siete = N.cuentaDeHojas({ modo: 'libro' }, { total: 12, enPortada: 7 });
    assert.equal(siete.uno, 3);
    assert.equal(siete.folioDe(8), 6);
    /* La portada cuenta («continua»): cada hoja su lugar, tambien las de la portada despues del respaldo */
    const seguida = N.cuentaDeHojas({ modo: 'continua' }, { total: 10, enPortada: 6 });
    assert.deepEqual(nombres(seguida, 10), ['portada', 'respaldoPortada', 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.deepEqual(N.paraImpresion(seguida), { uno: 1, ultimo: 10, desde: 3 }, 'la hoja de impresion tambien las numera');
    /* Con una portada de una o dos hojas, un libro de antes se imprime exactamente como antes */
    assert.equal(N.paraImpresion(N.cuentaDeHojas({ modo: 'continua' }, { total: 10, enPortada: 2 })), null);
    assert.equal(N.paraImpresion(N.cuentaDeHojas({ modo: 'continua' }, { total: 10, enPortada: 1 })), null);
    /* Otra hoja: desde la que se elija, tambien dentro de la portada */
    const cinco = N.cuentaDeHojas({ modo: 'hoja', hoja: 5 }, { total: 20, enPortada: 6 });
    assert.deepEqual(nombres(cinco, 8), ['portada', 'respaldoPortada', 0, 0, 1, 2, 3, 4]);
    assert.deepEqual(N.paraImpresion(cinco), { uno: 5, ultimo: 20 });
    /* Otra hoja = 1: la portada y su respaldo cuentan pero no se escriben */
    const una = N.cuentaDeHojas({ modo: 'hoja', hoja: 1 }, { total: 20, enPortada: 6 });
    assert.deepEqual(nombres(una, 4), ['portada', 'respaldoPortada', 3, 4]);
    const p = N.paraImpresion(una);
    assert.deepEqual(p, { uno: 1, ultimo: 20, desde: 3 });
    assert.deepEqual([1, 2, 3, 20].map((h) => N.folioDeImpresion(N.cuentaDeImpresion(p), h)), [0, 0, 3, 20]);
    /* Lo que llega a la hoja de impresion se revisa tambien en `desde` */
    assert.deepEqual(N.cuentaDeImpresion({ uno: 1, ultimo: 20, desde: 3 }), { uno: 1, ultimo: 20, desde: 3 });
    /* El borde: una portada de tres hojas es la primera que cambia (su tercera hoja lleva numero) */
    assert.deepEqual(nombres(N.cuentaDeHojas({ modo: 'libro' }, { total: 6, enPortada: 3 }), 4), ['portada', 'respaldoPortada', 1, 2]);
    assert.deepEqual(nombres(N.cuentaDeHojas({ modo: 'continua' }, { total: 6, enPortada: 3 }), 4), ['portada', 'respaldoPortada', 3, 4]);
    for (const malo of [{ uno: 3, ultimo: 10, desde: 3 }, { uno: 3, ultimo: 10, desde: 2 }, { uno: 1, ultimo: 10, desde: '3' }, { uno: 1, ultimo: 10, desde: 2.5 }, { uno: 1, ultimo: 10, desde: 1e9 }]) assert.equal(N.cuentaDeImpresion(malo), null, JSON.stringify(malo));
  });
  await ok('una portada de varias hojas en el PDF: las de despues del respaldo llevan su numero (texto y PDF), nunca encabezado', () => {
    const caps = [
      capi('p', '', {}, hoja({ fondo: 'taller/o/p/1.webp' }), hoja({ fondo: 'taller/o/p/2.webp' }), hoja({ fondo: 'taller/o/p/3.webp' }), hoja({ fondo: 'taller/o/p/4.webp' })),
      capi('d1', 'Uno', { titulo: 'Uno' }, hoja({ fondo: 'taller/o/p/5.webp' }), parrafo('Texto'))
    ];
    const pagina = { portada: 'si', cabeza: { ver: true }, numeracion: { modo: 'libro' } };
    const obra = new Obra({ titulo: 'L', pagina }).aDatos();
    const h = aHoja(obra, caps, { libres: [[1, 2, 3, 4], [5]], cuenta: { uno: 3, ultimo: 6 } });
    h.nodos.forEach(permitido);
    const libres = todos(h.nodos[0], (x) => (x.clase || '').split(' ').includes('pag-libre'));
    const marcas = (k) => { const m = todos(libres[k], (x) => x.clase === 'marcas-libre')[0]; return m ? textos(m) : []; };
    assert.deepEqual([0, 1, 2, 3].map(marcas), [[], [], ['1'], ['2']], 'la portada y su respaldo nada; las otras su numero, sin encabezado');
    assert.ok(!/@page portada \{[^}]*content: none/.test(h.css), 'las hojas de texto de la portada pueden llevar numero (el contador decide)');
    /* Otra hoja = 1: el contador no escribe la portada ni su respaldo */
    const desde1 = aHoja(new Obra({ titulo: 'L', pagina: { portada: 'si', numeracion: { modo: 'hoja', hoja: 1 } } }).aDatos(), caps, { libres: [[1, 2, 3, 4], [5]], cuenta: { uno: 1, ultimo: 6, desde: 3 } });
    assert.match(desde1.css, /@counter-style folio-libro \{ system: extends decimal; range: 3 6; fallback: folio-nada; \}/);
    /* Un libro de antes sin cuenta: la portada sigue sin numero, como siempre */
    const viejo = aHoja(new Obra({ titulo: 'L', pagina: { portada: 'si' } }).aDatos(), caps, { libres: [[1, 2, 3, 4], [5]] });
    assert.match(viejo.css, /@page portada \{ @bottom-center \{ content: none; \}/);
    assert.equal(todos(viejo.nodos[0], (x) => x.clase === 'marcas-libre').length, 1, 'solo la del capitulo');
    /* Con papel en la portada: su pagina con nombre lleva el color del numero, no lo apaga */
    const capsPapel = [{ ...caps[0], contenido: { ...caps[0].contenido, papel: '#1f3a5f' } }, caps[1]];
    const conPapel = aHoja(obra, capsPapel, { libres: [[1, 2, 3, 4], [5]], cuenta: { uno: 3, ultimo: 6 } });
    assert.match(conPapel.css, /@page portada-1f3a5f \{ background: #1f3a5f; @bottom-left \{ color: #ffffff; \}/);
    assert.ok(!/@page portada-1f3a5f \{[^}]*content: none/.test(conPapel.css));
    /* El aviso de «Sacar PDF» cuenta las de la portada que llevaran numero; si la mesa no las ubico, faltan */
    assert.deepEqual(ML.avisoDeLibres(pagina, capitulosParaIndice(caps), [[1, 2, 3, 4], [5]]), { lleva: 3, faltan: 0 });
    assert.deepEqual(ML.avisoDeLibres(pagina, capitulosParaIndice(caps), [[], [5]]), { lleva: 1, faltan: 2 });
  });
  await ok('el lector va por numero a las hojas de la portada despues del respaldo: el mismo numero de la mesa y del PDF', async () => {
    const PE = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
    const L = await import('../src/scripts/lector/pliegos.js');
    /* «Jesús es la razón»: portada de seis hojas, 14 hojas, contraportada de dos */
    const c = N.cuentaDeHojas({ modo: 'libro' }, { total: 14, enPortada: 6, enContra: 2 });
    const folios = Array.from({ length: 14 }, (_, i) => c.folioDe(i + 1));
    const ed = N.edicionDeMesa(folios, 14);
    const r = PE.hojasDeEdicion(Array.from({ length: 14 }, () => ({ texto: '' })), 600, 800, ed.folios, ed.sin);
    const num = L.numeracion(14, { folios: PE.foliosDeHojas(PE.hojasSeguras(r.hojas, 14)) });
    assert.deepEqual(Array.from({ length: 14 }, (_, i) => num.folioDe(i)), [null, null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null, null]);
    assert.equal(L.leerPagina('1', num, 14).indice, 2, '«1» lleva a la hoja 3 (la primera despues del respaldo)');
    assert.equal(L.leerPagina('4', num, 14).indice, 5);
    assert.deepEqual(['portada', 'respaldoPortada', 'respaldoContra', 'contratapa'], [0, 1, 12, 13].map((x) => L.etiquetaDeHoja(num, x, 14).clave), 'las tapas y sus respaldos no cuentan');
  });
  await ok('las marcas de una pagina libre: el lado por su lugar en el libro, el numero el que se ve', () => {
    const config = new ConfigPagina({ numeros: { lugar: 'pie-exterior' }, cabeza: { ver: true, lados: { izquierda: {}, derecha: { izq: { que: 'numero' } } } } });
    const base = { config, attrs: datosLibre(null, { objetos: [] }), ctx: { rotulo: '', nombre: 'Día 1', rol: '', inicial: '' }, datos: {}, papelCapitulo: '#ffffff' };
    const m = ML.marcasDeLibre({ ...base, numero: 5, folio: 3 });
    assert.deepEqual(m.lista.map((x) => `${x.tipo}:${x.texto}:${x.alinear}`), ['cabeza:3:izq', 'numero:3:der']);
    const sin = ML.marcasDeLibre({ ...base, config: new ConfigPagina({ numeros: { lugar: 'pie-exterior' }, cabeza: { ver: true } }), numero: 2, folio: 0 });
    assert.deepEqual(sin.lista.map((x) => `${x.tipo}:${x.texto}`), ['cabeza:Día 1'], 'antes de la pagina 1: encabezado, sin numero');
    assert.equal(ML.marcasDeLibre({ ...base, config: new ConfigPagina({}), numero: 2, folio: 0 }), null);
    assert.deepEqual(ML.marcasDeLibre({ ...base, config: new ConfigPagina({}), numero: 4 }).lista.map((x) => x.texto), ['4'], 'sin folio, el de siempre');
  });
  await ok('la hoja de impresion cuenta como la mesa: el contador corre, lo de fuera no sale, y el contenido dice el numero que se ve', () => {
    const caps = [
      capi('p', '', {}, hoja({ fondo: 'taller/o/p/1.webp' })),
      capi('d1', 'Uno', { titulo: 'Uno' }, hoja({ fondo: 'taller/o/p/2.webp' }), parrafo('Texto')),
      capi('f', '', { rol: 'contraportada' }, hoja())
    ];
    const pagina = { portada: 'si', indice: { ver: true, antesDe: 'd1' }, numeracion: { modo: 'libro' } };
    const obra = new Obra({ titulo: 'L', pagina }).aDatos();
    const h = aHoja(obra, caps, { indice: { numeros: { 'cap-2': 4 }, reparto: [1] }, libres: [[1], [4], [7]], cuenta: { uno: 3, ultimo: 5 } });
    h.nodos.forEach(permitido);
    assert.match(h.css, /html \{ counter-reset: page -2; \}/);
    assert.match(h.css, /@counter-style folio-libro \{ system: extends decimal; range: 1 3; fallback: folio-nada; \}/);
    assert.match(h.css, /@bottom-center \{ content: counter\(page, folio-libro\);/);
    assert.ok(!/counter\(page\)/.test(h.css), 'ningun numero sin su cuenta');
    const nav = todos(h.nodos[0], (x) => x.tag === 'nav')[0];
    assert.ok(textos(nav).includes('2'), 'el capitulo de la hoja 4 dice 2');
    assert.ok(!textos(nav).includes('4'));
    const libres = todos(h.nodos[0], (x) => (x.clase || '').split(' ').includes('pag-libre'));
    assert.deepEqual(textos(todos(libres[1], (x) => x.clase === 'marcas-libre')[0]), ['2']);
    /* La hoja 2 (el respaldo) iria sin numero: una pagina libre alli lleva solo su encabezado (aqui, nada) */
    const antes = aHoja(obra, caps, { libres: [[1], [2], [7]], cuenta: { uno: 3, ultimo: 5 } });
    assert.equal(todos(antes.nodos[0], (x) => x.clase === 'marcas-libre').length, 0);
    /* Sin cuenta (un libro de antes, o una llamada vieja): el estilo de siempre */
    const viejo = aHoja(new Obra({ titulo: 'L', pagina: { portada: 'si' } }).aDatos(), caps, { libres: [[1], [2], [3]] });
    assert.ok(!/counter-reset|folio-libro/.test(viejo.css));
    assert.match(viejo.css, /counter\(page\)/);
    assert.ok(!/counter-reset|folio-libro/.test(aHoja(obra, caps, { cuenta: { uno: 0, ultimo: 3 } }).css), 'una cuenta rota no entra');
  });
  await ok('varias paginas a la vez: «Sin encabezado» y «Sin número» a todas (de PDF o de diseño), con un Ctrl+Z', async () => {
    const { Schema } = await import('@tiptap/pm/model');
    const { EditorState } = await import('@tiptap/pm/state');
    const { history, undo } = await import('@tiptap/pm/history');
    const V = await import('../src/scripts/portal/panel/dev/taller/Varias.js');
    const s = new Schema({ nodes: { doc: { content: 'block+' }, text: { group: 'inline' }, paragraph: { group: 'block', content: 'inline*' },
      paginaLibre: { group: 'block', atom: true, attrs: { nombre: { default: '' }, fondo: { default: '' }, sinCabeza: { default: false }, sinNumero: { default: false } } } } });
    const L = (n, a = {}) => s.nodes.paginaLibre.create({ nombre: n, ...a });
    const d = s.nodes.doc.create(null, [L('1', { fondo: 'taller/a/pdf/1.webp' }), L('2'), L('3', { sinNumero: true })]);
    let st = EditorState.create({ doc: d, plugins: [history()] });
    const tres = [d.child(0), d.child(1), d.child(2)];
    assert.deepEqual(V.marcasDe(tres), { sinCabeza: false, sinNumero: null });
    const r = V.trMarcas(st, [d.child(0), d.child(2)], { sinNumero: true, sinCabeza: true, papel: '#000000', ajuste: 'cubrir' });
    st = st.apply(r.tr);
    assert.deepEqual([0, 1, 2].map((i) => [st.doc.child(i).attrs.sinCabeza, st.doc.child(i).attrs.sinNumero]), [[true, true], [false, false], [true, true]]);
    assert.equal(st.doc.child(0).attrs.fondo, 'taller/a/pdf/1.webp', 'solo las marcas cambian');
    assert.deepEqual(V.marcasDe(r.nodos), { sinCabeza: true, sinNumero: true });
    undo(st, (tr) => { st = st.apply(tr); });
    assert.ok(st.doc.eq(d));
    assert.equal(V.trMarcas(st, tres, { sinNumero: 'si' }), null, 'solo verdadero o falso');
    assert.equal(V.trMarcas(st, [], { sinNumero: true }), null);
  });
  await ok('al publicar un enlace: las hojas que la mesa cuenta sin numero van marcadas (el lector no les inventa uno)', () => {
    assert.deepEqual(N.sinFolioDe([0, 0, 1, 2, 0, 0], 6), [true, true, false, false, true, true]);
    assert.equal(N.sinFolioDe([0, 1], 3), null, 'si la mesa y el PDF no tienen las mismas hojas, nada');
    assert.equal(N.sinFolioDe(null, 3), null);
    assert.equal(N.sinFolioDe([0, 'x', 2], 3), null);
  });
  await ok('los textos de la cuenta y de las tapas existen (la mesa, «Ver como libro» y el panel)', async () => {
    const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
    const tx = PORTAL_TEXTOS.es.panel.taller;
    for (const k of ['paginaUno', 'paginaUnoLibro', 'paginaUnoContinua', 'paginaUnoHoja', 'paginaUnoNumero', 'contarDesdeAqui', 'paginaUnoAqui', 'todoEstePdf', 'pdfMarcasHechas', 'marcasDeVarias', 'vlPagN', 'vlHojaDe', 'vlHojasDe']) assert.ok(typeof tx[k] === 'string' && tx[k], k);
    assert.deepEqual(Object.keys(tx.vlTapas).sort(), ['contraportada', 'portada', 'respaldoContra', 'respaldoPortada', 'sinNumero']);
    assert.equal(tx.vlTapas.respaldoContra, 'Respaldo de contraportada');
  });
}

console.log('la puerta de los bloques');
await ok('un tipo sin pruebas para la compilacion', async () => {
  const { TIPOS } = await import('../src/scripts/contenido/taller/tipos/indice.js');
  await assert.rejects(revisarTiposTaller(undefined, { CASOS: { ...CASOS, cita: undefined } }, { TIPOS }), /faltan sus pruebas/);
});

console.log(`\n${bien} bien, ${mal} mal`);
if (mal) process.exit(1);
