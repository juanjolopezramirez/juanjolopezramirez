/* Pruebas de la LETRA Y EL TAMAÑO del numero de pagina y del encabezado (ConfigPagina: `numeros.tamanoPt`, `numeros.fuente`, `cabeza.fuente`;
   `cabeza.tamanoPt` ya existia). Es para TODO el libro; el color sigue siendo por seccion o por pagina. Sin navegador:

     node tools/test-marcas-letra.mjs

   Prueban que sin estos ajustes el libro sale IGUAL (datos y css), que se guarda y se lee, los topes, que una letra mala se quita,
   y que la hoja de impresion (margenes @bottom y @top, paginas libres) lleva la letra y el tamaño elegidos y carga la letra. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const C = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
const { Obra } = await cargar('src/scripts/contenido/taller/Obra.js');
const { familiaCss } = await cargar('src/scripts/contenido/taller/fuentes.js');
const { marcasDeLibre, arbolDeMarcas } = await cargar('src/scripts/contenido/taller/MarcasLibre.js');
const { PORTAL_TEXTOS } = await cargar('src/data/portal/textos.js');
const { ConfigPagina } = C;

let bien = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); bien++; console.log('  ok   ' + nombre); } catch (e) { mal++; console.log('  MAL  ' + nombre + '\n       ' + String(e && e.message).split('\n').slice(0, 8).join('\n       ')); }
};

const BRICOLAGE = 'Bricolage Grotesque', PETEMOSS = 'Petemoss';
const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const h = (t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] });
const libre = (a = {}) => ({ type: 'paginaLibre', attrs: { objetos: [], ...a } });
const caps = (n = 2) => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, titulo: 'Cap ' + (i + 1), contenido: { doc: { type: 'doc', content: [h('Cap ' + (i + 1)), p('texto'), libre()] } } }));
const libro = (pagina, fuentes = ['Young Serif', BRICOLAGE, PETEMOSS], n = 2) => aHoja(new Obra({ titulo: 'Libro', idioma: 'es', pagina, fuentes }).aDatos(), caps(n), { indice: { numeros: {}, reparto: [2] }, libres: caps(n).map(() => [3]) });

console.log('los datos');
await ok('un libro sin estos ajustes guarda exactamente lo de siempre: ni una clave nueva', () => {
  const d = new ConfigPagina({}).aDatos();
  assert.deepEqual(Object.keys(d.numeros), ['ver', 'lugar']);
  assert.ok(!('fuente' in d.cabeza)); assert.deepEqual(Object.keys(d.cabeza).sort(), ['distanciaMm', 'lados', 'partes', 'tamanoPt', 'ver']);
  const e = new ConfigPagina({ numeros: { ver: true, tamanoPt: 9, fuente: '' }, cabeza: { fuente: 'x'.repeat(200) } }).aDatos();
  assert.deepEqual(e.numeros, d.numeros, '9 pt y vacio son los de siempre: no se guardan'); assert.ok(!('fuente' in e.cabeza));
});
await ok('el tamaño del numero: de 6 a 14, de medio en medio; lo que se pasa queda en el borde; lo que no es numero, el de siempre (9)', () => {
  const t = (v) => new ConfigPagina({ numeros: { tamanoPt: v } }).numeros.tamanoPt;
  assert.equal(t(12), 12); assert.equal(t(6), 6); assert.equal(t(14), 14); assert.equal(t(10.5), 10.5); assert.equal(t(10.74), 10.5);
  assert.equal(t(2), 6); assert.equal(t(99), 14);
  for (const raro of ['x', NaN, Infinity, null, undefined, [], {}, '12']) assert.equal(t(raro), undefined, String(raro));
  assert.equal(t(9), undefined, 'el de siempre no se guarda');
  assert.equal(C.tamanoDeNumero(new ConfigPagina({})), 9); assert.equal(C.tamanoDeNumero(new ConfigPagina({ numeros: { tamanoPt: 12 } })), 12);
});
await ok('la letra: solo un nombre de letra valido; lo demas, la del libro (vacio)', () => {
  const c = new ConfigPagina({ numeros: { fuente: BRICOLAGE }, cabeza: { fuente: PETEMOSS } });
  assert.equal(c.numeros.fuente, BRICOLAGE); assert.equal(c.cabeza.fuente, PETEMOSS);
  for (const mala of ['', 7, null, ['x'], {}, 'a;b{c}', 'x'.repeat(200), '<b>']) {
    const m = new ConfigPagina({ numeros: { fuente: mala }, cabeza: { fuente: mala } });
    assert.ok(!('fuente' in m.numeros) && !('fuente' in m.cabeza), JSON.stringify(mala));
  }
  assert.equal(C.fuenteDeNumero(new ConfigPagina({})), 'Young Serif', 'vacio = la letra del libro');
  assert.equal(C.fuenteDeCabeza(new ConfigPagina({ cuerpo: { fuente: BRICOLAGE } })), BRICOLAGE);
  assert.equal(C.fuenteDeNumero(c), BRICOLAGE); assert.equal(C.fuenteDeCabeza(c), PETEMOSS);
});
await ok('se guarda y se lee: releer da lo mismo, y el cuerpo y el encabezado siguen donde estaban', () => {
  const c = new ConfigPagina({ numeros: { ver: true, lugar: 'pie-exterior', tamanoPt: 11.5, fuente: BRICOLAGE }, cabeza: { ver: true, tamanoPt: 10, fuente: PETEMOSS } }).aDatos();
  assert.deepEqual(c.numeros, { ver: true, lugar: 'pie-exterior', tamanoPt: 11.5, fuente: BRICOLAGE });
  assert.equal(c.cabeza.fuente, PETEMOSS); assert.equal(c.cabeza.tamanoPt, 10);
  assert.deepEqual(new ConfigPagina(c).aDatos(), c);
  const o = new Obra({ titulo: 'L', pagina: c }).aDatos(); assert.deepEqual(o.pagina.numeros, c.numeros);
  assert.ok(JSON.stringify(c).length < C.PAGINA_BYTES_MAX);
});
await ok('el aviso del margen de arriba sigue midiendo el renglon del encabezado con su tamaño', () => {
  assert.equal(new ConfigPagina({ margenes: { sup: 12 }, cabeza: { ver: true, distanciaMm: 10, tamanoPt: 14 } }).cabezaApretada(), true);
  assert.equal(new ConfigPagina({ margenes: { sup: 14 }, cabeza: { ver: true, distanciaMm: 10, tamanoPt: 6, fuente: PETEMOSS } }).cabezaApretada(), false);
});

console.log('la hoja que se imprime');
await ok('SIN estos ajustes el css y los nodos son los de siempre (el numero a 9 pt con la letra del cuerpo, el encabezado a su tamaño)', () => {
  const a = libro({ cabeza: { ver: true } }), b = libro({ cabeza: { ver: true, fuente: '' }, numeros: { ver: true, tamanoPt: 9, fuente: '' } });
  assert.equal(b.css, a.css); assert.equal(JSON.stringify(b.nodos), JSON.stringify(a.nodos)); assert.deepEqual(b.fuentes, a.fuentes);
  assert.ok(a.css.includes(`font: 9pt ${familiaCss('Young Serif')};`));
});
await ok('el numero con su letra y su tamaño: en las cajas @bottom de la hoja', () => {
  const r = libro({ numeros: { ver: true, tamanoPt: 12, fuente: BRICOLAGE } });
  const esperado = `font: 12pt ${familiaCss(BRICOLAGE)};`;
  assert.equal((r.css.match(new RegExp(esperado.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length >= 1, true, r.css.slice(0, 400));
  assert.ok(!r.css.includes(`font: 9pt ${familiaCss('Young Serif')}; color`), 'ya no sale a 9 pt con la letra del cuerpo');
  const solo = libro({ numeros: { ver: true, tamanoPt: 7 } });
  assert.ok(solo.css.includes(`font: 7pt ${familiaCss('Young Serif')};`), 'solo el tamaño: la letra del libro');
  const letra = libro({ numeros: { ver: true, fuente: PETEMOSS } });
  assert.ok(letra.css.includes(`font: 9pt ${familiaCss(PETEMOSS)};`), 'solo la letra: 9 pt');
});
await ok('el encabezado con su letra: en las cajas @top; el tamaño que ya tenia sigue mandando', () => {
  const r = libro({ cabeza: { ver: true, tamanoPt: 10, fuente: PETEMOSS } });
  assert.ok(r.css.includes(`font: 10pt/1.2 ${familiaCss(PETEMOSS)};`), r.css.slice(0, 200));
  const sin = libro({ cabeza: { ver: true, tamanoPt: 10 } });
  assert.ok(sin.css.includes(`font: 10pt/1.2 ${familiaCss('Young Serif')};`));
  assert.ok(!r.css.includes(`font: 10pt/1.2 ${familiaCss('Young Serif')}`));
});
await ok('el numero y el encabezado son cosas aparte: cambiar uno no mueve al otro', () => {
  const r = libro({ cabeza: { ver: true, fuente: PETEMOSS }, numeros: { ver: true, fuente: BRICOLAGE, tamanoPt: 13 } });
  assert.ok(r.css.includes(`font: 13pt ${familiaCss(BRICOLAGE)};`) && r.css.includes(`/1.2 ${familiaCss(PETEMOSS)};`));
});
await ok('la letra elegida viaja con el libro aunque no este en su lista: el PDF la carga una sola vez', () => {
  const LORA = 'Lora', CORMORANT = 'Cormorant Garamond';
  const r = libro({ numeros: { ver: true, fuente: LORA }, cabeza: { ver: true, fuente: CORMORANT } });
  assert.ok(r.fuentes.includes(LORA) && r.fuentes.includes(CORMORANT), r.fuentes.join());
  assert.equal(new Set(r.fuentes).size, r.fuentes.length, 'sin repetir');
  const ya = libro({ numeros: { ver: true, fuente: PETEMOSS } });
  assert.equal(ya.fuentes.filter((f) => f === PETEMOSS).length, 1);
  const base = libro({}).fuentes; assert.ok(!base.includes(LORA), 'sin elegir, nada de mas');
});

console.log('las paginas libres');
const config = (o) => new ConfigPagina({ cabeza: { ver: true, tamanoPt: 10 }, ...o });
const ctx = { inicial: '', rotulo: 'Capítulo 1', nombre: 'Uno', rol: '', libro: 'L' };
await ok('sus marcas llevan el tamaño y la letra de cada cosa: el numero lo suyo, el encabezado lo suyo', async () => {
  const { contextosDeCabeza } = await cargar('src/scripts/contenido/taller/CabezaLibro.js');
  const c = config({ cabeza: { ver: true, tamanoPt: 10, fuente: PETEMOSS }, numeros: { ver: true, tamanoPt: 13, fuente: BRICOLAGE } });
  const cx = contextosDeCabeza([{ id: 'a', titulo: 'Uno', doc: { type: 'doc', content: [] } }], { rotulo: c.rotulo, idioma: 'es', portada: false })[0];
  const m = marcasDeLibre({ config: c, attrs: {}, numero: 3, ctx: cx, datos: { titulo: 'L', autor: '' } });
  const numero = m.lista.find((x) => x.tipo === 'numero'), arriba = m.lista.find((x) => x.tipo === 'cabeza');
  assert.equal(numero.pt, 13); assert.equal(arriba.pt, 10);
  const arbol = arbolDeMarcas(m, c), pie = arbol.hijos.find((x) => /marca-libre--pie/.test(x.clase)), cab = arbol.hijos.find((x) => /marca-libre--arriba/.test(x.clase));
  assert.equal(pie.estilo['font-size'], '13pt'); assert.equal(pie.estilo['font-family'], familiaCss(BRICOLAGE));
  assert.equal(cab.estilo['font-size'], '10pt'); assert.equal(cab.estilo['font-family'], familiaCss(PETEMOSS));
});
await ok('sin ajustes, la pagina libre lleva 9 pt y la letra del cuerpo (como siempre)', () => {
  const m = marcasDeLibre({ config: new ConfigPagina({}), attrs: {}, numero: 3 });
  const pie = arbolDeMarcas(m, new ConfigPagina({})).hijos[0];
  assert.equal(pie.estilo['font-size'], '9pt'); assert.equal(pie.estilo['font-family'], familiaCss('Young Serif'));
});
await ok('en el PDF, la pagina libre del libro con ajustes lleva el numero con lo elegido', () => {
  const r = libro({ numeros: { ver: true, tamanoPt: 13, fuente: BRICOLAGE } });
  const t = JSON.stringify(r.nodos);
  assert.ok(t.includes('"font-size":"13pt"') && t.includes(familiaCss(BRICOLAGE).replace(/"/g, '\\"')), t.slice(0, 300));
});

console.log('los textos');
const tx = PORTAL_TEXTOS.es.panel.taller;
await ok('el panel lo dice con palabras llanas', () => {
  assert.equal(tx.marcaLetra, 'Letra'); assert.equal(tx.marcaTamano, 'Tamaño (pt)'); assert.equal(tx.fuenteLaDelLibro, 'La del libro');
  assert.ok(typeof tx.numerosLetraRotulo === 'string' && typeof tx.cabezaLetraRotulo === 'string');
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
