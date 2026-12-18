/* Pruebas del color del numero y de la cabeza (contenido/taller/TintaMarcas.js) y de los colores de la pagina de creditos y del contenido.
   Sin dependencias:

     node tools/test-marcas-tinta.mjs

   Prueban que el numero y la cabeza se leen siempre sobre el papel de su capitulo (el caso real: «ESPECIAL NAVIDEÑO», papel #4a8e90),
   que lo elegido manda (pagina, luego seccion, luego automatico), que un libro sin colores sale IGUAL, que se guarda y se lee, y que
   la pagina de creditos y el contenido pueden llevar su papel y su letra. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const T = await cargar('src/scripts/contenido/taller/TintaMarcas.js');
const { MUESTRAS, VARIABLES_HOJA, variablesVacias, tonosDe, contraste, legibleSobre, marcasPocoVisibles } = await cargar('src/scripts/contenido/taller/colores.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
const { Obra } = await cargar('src/scripts/contenido/taller/Obra.js');
const { ConfigPagina, PAGINA_BYTES_MAX } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { marcasDeLibre, arbolDeMarcas } = await cargar('src/scripts/contenido/taller/MarcasLibre.js');
const { limpiarContenido, propiosDe } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const { datos: datosDeLibre, pdf: pdfDeLibre } = await cargar('src/scripts/contenido/taller/tipos/paginaLibre.js');
const { limpiarObjetos } = await cargar('src/scripts/contenido/taller/tipos/objetos.js');
const { trMarcas, marcasDe, tintaDe } = await cargar('src/scripts/portal/panel/dev/taller/Varias.js').catch(() => ({}));

let bien = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); bien++; console.log('  ok   ' + nombre); } catch (e) { mal++; console.log('  MAL  ' + nombre + '\n       ' + String(e && e.message).split('\n').slice(0, 8).join('\n       ')); }
};

const NAVIDAD = '#4a8e90';
const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const h = (t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] });
const libre = (a = {}) => ({ type: 'paginaLibre', attrs: { objetos: [], ...a } });
const caps = (lista) => lista.map((x, i) => ({ id: 'c' + i, titulo: 'Cap ' + (i + 1), contenido: { ...x, doc: { type: 'doc', content: [h('Cap ' + (i + 1)), p('texto'), libre()] } } }));
const libro = (pagina, lista, o = {}) => aHoja(new Obra({ titulo: 'Libro', idioma: 'es', pagina }).aDatos(), caps(lista), { indice: { numeros: {}, reparto: [2] }, libres: lista.map(() => [2]), ...o });
const reglaDe = (css, cabecera) => { const i = css.indexOf(cabecera); return i < 0 ? '' : css.slice(i, css.indexOf('\n', i) < 0 ? undefined : css.indexOf('\n', i)); };
const numeroDe = (css, pagina) => { const r = reglaDe(css, `@page ${pagina} {`); return [...r.matchAll(/@bottom-(?:left|center|right) \{ color: (#[0-9a-f]{6}); \}/g)].map((m) => m[1]); };

console.log('el automatico: UNA sola tinta por hoja');
await ok('sobre #4a8e90 sale #111111 (la misma del texto); sobre blanco y papeles claros, la de siempre; sobre oscuros, blanca', () => {
  assert.equal(T.tintaAutomatica(NAVIDAD), '#111111');
  assert.equal(T.tintaAutomatica(NAVIDAD), tonosDe(NAVIDAD).tinta, 'la misma que el texto de esa hoja');
  assert.equal(T.tintaAutomatica('#ffffff'), '#111111');
  assert.equal(T.tintaAutomatica(''), '#111111'); assert.equal(T.tintaAutomatica('nada'), '#111111');
  for (const claro of MUESTRAS.slice(0, 8)) assert.equal(T.tintaAutomatica(claro), '#111111', claro);
  for (const oscuro of ['#111111', '#2b2b2b', '#1f2a44', '#1e3a34', '#4a2c2a', '#7a1f2b']) assert.equal(T.tintaAutomatica(oscuro), '#ffffff', oscuro);
});
await ok('para cada papel de las muestras y cada gris: es la tinta del texto y se lee (WCAG 4.5)', () => {
  for (const papel of MUESTRAS) { const t = T.tintaAutomatica(papel); assert.equal(t, tonosDe(papel).tinta, papel); assert.ok(contraste(t, papel) >= 4.5, papel); }
  for (let v = 0; v < 256; v++) { const g = '#' + v.toString(16).padStart(2, '0').repeat(3); assert.equal(T.tintaAutomatica(g), tonosDe(g).tinta, g); assert.ok(contraste(T.tintaAutomatica(g), g) >= 4.5, g); }
  assert.equal(T.tintaAutomatica(null), '#111111'); assert.equal(T.tintaAutomatica(7), '#111111');
});
await ok('ya no hay medida de contraste aparte: el automatico no depende de APCA', () => {
  assert.equal(T.contrasteVisto, undefined); assert.equal(T.LC_MARCAS, undefined);
});

await ok('la variable de la mesa viaja con las copias de las miniaturas y se vacia con las demas', () => {
  assert.ok(VARIABLES_HOJA.includes(T.VARIABLE_MARCAS)); assert.equal(variablesVacias()[T.VARIABLE_MARCAS], '');
  assert.deepEqual(T.variablesDeMarcas('#FFD700'), { '--marcas-tinta': '#ffd700' });
});

console.log('quien manda: pagina, luego seccion, luego automatico');
await ok('la prioridad', () => {
  const base = { papel: NAVIDAD };
  assert.equal(T.tintaDeMarcas(base), '#111111');
  assert.equal(T.tintaDeMarcas({ ...base, seccion: '#ffd700' }), '#ffd700');
  assert.equal(T.tintaDeMarcas({ ...base, seccion: '#ffd700', pagina: '#ff0000' }), '#ff0000');
  assert.equal(T.tintaDeMarcas({ ...base, pagina: '#FF0000' }), '#ff0000', 'se guarda en minusculas');
  assert.equal(T.tintaDeMarcas({ ...base, seccion: 'amarillo', pagina: 'x' }), '#111111', 'lo que no es un color no cuenta');
  assert.equal(T.tintaDeMarcas({}), '#111111'); assert.equal(T.tintaDeMarcas(), '#111111');
});
await ok('la letra elegida para el libro: tal cual sobre el papel del libro; ajustada sobre un papel propio donde no se lee', () => {
  assert.equal(T.tintaDeMarcas({ papel: '', base: '#ffffff', letra: '#7a1f2b' }), '#7a1f2b');
  assert.equal(T.tintaDeMarcas({ papel: '#ffffff', base: '#ffffff', letra: '#7a1f2b' }), '#7a1f2b');
  /* un color pastel casi invisible, pero es el papel del libro: el autor lo eligio */
  assert.equal(T.tintaDeMarcas({ papel: '', base: '#ffffff', letra: '#cccccc' }), '#cccccc');
  const sobreNavidad = T.tintaDeMarcas({ papel: NAVIDAD, base: '#ffffff', letra: '#2b2b2b' });
  assert.notEqual(sobreNavidad, '#2b2b2b'); assert.equal(sobreNavidad, legibleSobre('#2b2b2b', NAVIDAD)); assert.ok(contraste(sobreNavidad, NAVIDAD) >= 4.5);
  assert.equal(T.tintaDeMarcas({ papel: '#fbf6e9', base: '#ffffff', letra: '#7a1f2b' }), '#7a1f2b', 'si ya se lee, no se toca');
  assert.equal(T.tintaDeMarcas({ papel: NAVIDAD, base: '#ffffff', letra: '#7a1f2b', seccion: '#ffd700' }), '#ffd700');
});
await ok('el texto de una pagina con papel propio: lo elegido, o el automatico solo si cambia lo de siempre', () => {
  assert.equal(T.tintaDeTexto(NAVIDAD, '#ff0000', '#111111'), '#ff0000');
  assert.equal(T.tintaDeTexto(NAVIDAD, '', '#111111'), '', 'sobre #4a8e90 el texto ya es #111111: igual a el');
  assert.equal(T.tintaDeTexto(NAVIDAD, '', '#ffffff'), '#111111', 'si el estilo daba blanco, la hoja pide la que se lee');
  assert.equal(T.tintaDeTexto('#fbf6e9', '', '#111111'), '', 'sobre papel claro ya es la de siempre');
  assert.equal(T.tintaDeTexto('#1f2a44', '', '#ffffff'), '');
  assert.equal(T.tintaDeTexto('#1f2a44', '', '#111111'), '#ffffff');
});

console.log('la hoja que se imprime');
await ok('un libro sin papeles de color da EL MISMO css: con o sin las claves nuevas vacias, y sin una sola regla de mas', () => {
  const a = libro({}, [{}, {}]), b = libro({}, [{ tintaMarcas: '' }, { tintaMarcas: 'no' }]);
  assert.equal(b.css, a.css); assert.equal(JSON.stringify(b.nodos), JSON.stringify(a.nodos));
  assert.ok(!/@page cap-|\.capitulo\.marcas-|@page indice/.test(a.css));
  /* y con la cabeza encendida, los papeles claros y el contenido */
  const pag = { cabeza: { ver: true }, indice: { ver: true } }, c1 = libro(pag, [{ papel: '#fbf6e9' }, {}]), c2 = libro({ ...pag, indice: { ver: true, papel: '', tinta: '' } }, [{ papel: '#fbf6e9', tintaMarcas: '' }, {}]);
  assert.equal(c2.css, c1.css); assert.equal(JSON.stringify(c2.nodos), JSON.stringify(c1.nodos));
});
await ok('los papeles claros llevan la tinta de siempre, escrita igual que antes', () => {
  const c = libro({}, [{ papel: '#fbf6e9' }, {}]).css;
  assert.ok(c.includes('@page cap-fbf6e9 { background: #fbf6e9; @bottom-left { color: #111111; } @bottom-center { color: #111111; } @bottom-right { color: #111111; } }'));
  assert.ok(c.includes('html, body {') && c.includes('@page { size:'));
});
await ok('ESPECIAL NAVIDEÑO: el numero y la cabeza salen con la misma tinta que el texto (#111111) sobre #4a8e90', () => {
  const c = libro({ cabeza: { ver: true } }, [{}, { papel: NAVIDAD }]).css;
  assert.deepEqual(numeroDe(c, 'cap-4a8e90'), ['#111111', '#111111', '#111111']);
  const cab = [...c.matchAll(/@page (cab-\d+) \{ background: #4a8e90;[^\n]*\n?/g)];
  assert.ok(cab.length >= 1);
  assert.ok(/@page cab-\d+ \{ background: #4a8e90; [^\n]*@top-center \{[^}]*color: #111111;/.test(c), 'la cabeza va con la tinta del texto');
  assert.ok(!/@page cab-\d+ \{ background: #4a8e90;[^\n]*color: #ffffff/.test(c), 'ni blanca: una sola tinta por hoja');
});
await ok('el color de la seccion llega al numero y a la cabeza, y manda sobre el automatico', () => {
  const c = libro({ cabeza: { ver: true } }, [{}, { papel: NAVIDAD, tintaMarcas: '#FFD700' }]);
  assert.ok(/@page cap-4a8e90-tffd700 \{ background: #4a8e90; @bottom-left \{ color: #ffd700; \}/.test(c.css), c.css.slice(0, 0));
  assert.ok(/@page cab-\d+ \{ background: #4a8e90; @bottom-left \{ color: #ffd700; \}[^\n]*@top-center \{[^}]*color: #ffd700;/.test(c.css));
  const seccion = JSON.stringify(c.nodos).match(/"clase":"capitulo[^"]*"/g);
  assert.ok(seccion.some((x) => x.includes('papel-4a8e90') && x.includes('marcas-4a8e90-tffd700')), seccion.join(' '));
});
await ok('un capitulo con solo el color de la seccion (sin papel propio) tambien lo lleva', () => {
  const c = libro({}, [{ tintaMarcas: '#7a1f2b' }, {}]);
  assert.deepEqual(numeroDe(c.css, 'cap-t7a1f2b'), ['#7a1f2b', '#7a1f2b', '#7a1f2b']);
  assert.ok(c.css.includes('.capitulo.marcas-t7a1f2b { page: cap-t7a1f2b; }'));
  assert.ok(!/@page cap-t7a1f2b \{ background/.test(c.css), 'sin papel propio no pinta fondo');
});
await ok('con la letra del libro elegida: un papel claro no cambia; uno donde no se lee, la ajusta', () => {
  const letras = { 'Young Serif': '#7a1f2b' };
  const claro = libro({ letras }, [{ papel: '#fbf6e9' }, {}]).css;
  assert.ok(!/@page cap-fbf6e9 \{ background: #fbf6e9; @bottom/.test(claro), 'como antes: lo hereda del libro');
  const oscuro = libro({ letras: { 'Young Serif': '#2b2b2b' } }, [{ papel: NAVIDAD }, {}]).css;
  assert.ok(/@page cap-4a8e90 \{ background: #4a8e90; @bottom-left \{ color: #[0-9a-f]{6}; \}/.test(oscuro) && !numeroDe(oscuro, 'cap-4a8e90').includes('#2b2b2b'));
});
await ok('la portada con su papel lleva el numero legible', () => {
  const c = libro({ numeracion: { modo: 'libro' } }, [{ papel: NAVIDAD }, {}, {}]).css;
  assert.ok(!/@page portada-4a8e90 \{[^}]*color: #ffffff/.test(c));
});
await ok('muchos colores distintos: el nombre de cada estilo es unico, estable y ordenado', () => {
  assert.equal(T.nombreDeEstilo({ papel: NAVIDAD }), 'cap-4a8e90'); assert.equal(T.nombreDeEstilo({}), '');
  assert.equal(T.nombreDeEstilo({ papel: NAVIDAD, tinta: '#FFD700' }), 'cap-4a8e90-tffd700'); assert.equal(T.nombreDeEstilo({ tinta: '#ffd700' }), 'cap-tffd700');
  assert.equal(T.nombreDeEstilo({ papel: 'x', tinta: 'y' }), '');
  assert.notEqual(T.llaveDeEstilo({ papel: NAVIDAD }), T.llaveDeEstilo({ tinta: NAVIDAD }));
  assert.equal(T.llaveDeEstilo({ papel: NAVIDAD, tinta: '#FFFFFF' }), T.llaveDeEstilo({ papel: NAVIDAD, tinta: '#ffffff' }));
  assert.deepEqual(T.ESTILO_PARTES, ['papel', 'tinta', 'franja']);
});

await ok('tope: miles de colores distintos no hacen miles de reglas (el resto comparte la ultima)', () => {
  const lista = Array.from({ length: 450 }, (_, i) => ({ tintaMarcas: '#' + (0x100000 + i * 997).toString(16).padStart(6, '0') }));
  const c = libro({}, lista);
  const reglas = (c.css.match(/^@page cap-t[0-9a-f]{6} \{/gm) || []).length;
  assert.ok(reglas > 0 && reglas <= 400, 'reglas: ' + reglas);
  const clases = new Set([...JSON.stringify(c.nodos).matchAll(/marcas-(t[0-9a-f]{6})/g)].map((m) => m[1]));
  for (const k of clases) assert.ok(c.css.includes('@page cap-' + k + ' {'), 'sin regla: ' + k);
});
await ok('lo que se escribe en el css siempre es un color (una pagina con basura no rompe la regla)', () => {
  assert.equal(T.cssColor('#FFD700'), '#ffd700'); assert.equal(T.cssColor('red; } body { x: y'), 'transparent'); assert.equal(T.cssColor(undefined), 'transparent');
});

await ok('lo que dice «sin elegir»: el del capitulo si lo tiene; si no, el automatico que saldra', () => {
  const u = (o) => T.vacioDeMarcas({ base: '#ffffff', ...o });
  assert.deepEqual(u({ papel: NAVIDAD }), { delCapitulo: false, muestra: '#111111' }, 'automatico sobre #4a8e90');
  assert.deepEqual(u({ papel: NAVIDAD, seccion: '#FFD700' }), { delCapitulo: true, muestra: '#ffd700' }, 'el del capitulo');
  assert.deepEqual(u({ papel: '#1f2a44' }), { delCapitulo: false, muestra: '#ffffff' });
  assert.deepEqual(u({}), { delCapitulo: false, muestra: '#111111' }, 'sin nada: la de siempre');
  assert.equal(u({ papel: NAVIDAD, seccion: 'x' }).delCapitulo, false, 'una basura no cuenta');
  assert.equal(u({ papel: '', letra: '#7a1f2b' }).muestra, '#7a1f2b', 'la letra del libro');
  assert.equal(u({ papel: NAVIDAD }).muestra, T.tintaDeMarcas({ papel: NAVIDAD, base: '#ffffff' }), 'lo mismo que saldra');
});

await ok('el aviso de «casi no se ve» tambien cuenta el numero y el encabezado elegidos a mano (solo avisa, no cambia nada)', () => {
  const doc = (...p) => ({ type: 'doc', content: p });
  assert.equal(typeof marcasPocoVisibles, 'function');
  assert.equal(marcasPocoVisibles({ doc: doc(libre()) }, '#ffffff'), 0, 'sin elegir nada, nada que avisar');
  assert.equal(marcasPocoVisibles({ papel: NAVIDAD, tintaMarcas: '#4a8e91', doc: doc() }, '#ffffff'), 1, 'el del capitulo, casi igual al papel');
  assert.equal(marcasPocoVisibles({ papel: NAVIDAD, tintaMarcas: '#ffffff', doc: doc() }, '#ffffff'), 0, 'blanco sobre #4a8e90 da 3.77: se ve, no avisa');
  assert.equal(marcasPocoVisibles({ tintaMarcas: '#111111', doc: doc() }, '#ffffff'), 0, 'bien visible');
  assert.equal(marcasPocoVisibles({ papel: NAVIDAD, doc: doc(libre({ tinta: '#4a8e91' }), libre({ tinta: '#111111' }), libre({ tinta: '#4a8e91', papel: '#ffffff' })) }, '#ffffff'), 1, 'una pagina con su tinta mala; la de su propio papel blanco se lee');
  assert.equal(marcasPocoVisibles({ doc: doc(libre({ tinta: '#ffffff', fondo: 'taller/a/pdf/1.webp' })) }, '#ffffff'), 0, 'sobre un dibujo de PDF no se mide');
  assert.equal(marcasPocoVisibles({ doc: doc() }, '#ffffff', { papel: '#fbf6e9', tinta: '#fbf6e8' }), 1, 'el contenido');
  assert.equal(marcasPocoVisibles(null, '#ffffff'), 0); assert.equal(marcasPocoVisibles({ doc: 7, tintaMarcas: 'x' }, 7), 0);
});

await ok('al unir dos capitulos: se avisa si difieren el papel, el color del numero o la franja (y solo entonces)', () => {
  const a = { papel: NAVIDAD, tintaMarcas: '#ffd700', franja: { color: '#1f2a44', anchoMm: 0 } };
  assert.equal(typeof T.difierenEstilo, 'function');
  assert.equal(T.difierenEstilo(a, { ...a }), false); assert.equal(T.difierenEstilo({}, {}), false);
  assert.equal(T.difierenEstilo({ papel: '', tintaMarcas: '' }, { papel: undefined }), false, 'vacio es vacio');
  assert.equal(T.difierenEstilo({ papel: NAVIDAD }, {}), true); assert.equal(T.difierenEstilo(a, { ...a, tintaMarcas: '#ff0000' }), true);
  assert.equal(T.difierenEstilo(a, { ...a, franja: null }), true); assert.equal(T.difierenEstilo(a, { ...a, franja: { color: '#1f2a44', anchoMm: 8 } }), true);
  assert.equal(T.difierenEstilo(a, { ...a, franja: { color: '#1F2A44', anchoMm: 0 } }), false, 'mismo color escrito en mayusculas');
  assert.equal(T.difierenEstilo({ franja: { color: 'x' } }, {}), false, 'una franja mala es ninguna');
});

console.log('las paginas libres');
const config = new ConfigPagina({});
const marca = (o) => marcasDeLibre({ config, numero: 3, ...o });
await ok('sobre #4a8e90 el numero y la etiqueta salen con la tinta del texto; sin imagen no hay etiqueta', () => {
  const m = marca({ attrs: {}, papelCapitulo: NAVIDAD });
  assert.equal(m.tinta, '#111111'); assert.equal(m.fondo, '');
  const con = marca({ attrs: { fondo: 'taller/a/img/p.webp' }, papelCapitulo: NAVIDAD });
  assert.equal(con.tinta, '#111111'); assert.equal(con.fondo, NAVIDAD);
  assert.equal(marca({ attrs: { papel: NAVIDAD } }).tinta, '#111111', 'el papel propio de la pagina');
  assert.equal(marca({ attrs: {} }).tinta, '#111111');
});
await ok('la prioridad en la pagina: la suya, la de la seccion, la automatica', () => {
  assert.equal(marca({ attrs: {}, papelCapitulo: NAVIDAD, tintaCapitulo: '#ffd700' }).tinta, '#ffd700');
  assert.equal(marca({ attrs: { tinta: '#ff0000' }, papelCapitulo: NAVIDAD, tintaCapitulo: '#ffd700' }).tinta, '#ff0000');
  assert.equal(marca({ attrs: { tinta: 'rojo' }, papelCapitulo: NAVIDAD }).tinta, '#111111');
});
await ok('con un color elegido en la pagina, sobre una imagen no lleva etiqueta; el de la seccion la conserva', () => {
  const imagen = { fondo: 'taller/a/img/p.webp' };
  assert.equal(marca({ attrs: { ...imagen, tinta: '#ff0000' }, papelCapitulo: NAVIDAD }).fondo, '');
  assert.equal(marca({ attrs: imagen, papelCapitulo: NAVIDAD, tintaCapitulo: '#ffd700' }).fondo, NAVIDAD);
  assert.equal(marca({ attrs: imagen, papelCapitulo: '#ffffff' }).fondo, '#ffffff', 'como siempre');
});
await ok('la letra del libro sobre un capitulo con papel: ajustada para que se lea; sobre el papel del libro, igual', () => {
  const c2 = new ConfigPagina({ letras: { 'Young Serif': '#2b2b2b' } });
  assert.equal(marcasDeLibre({ config: c2, attrs: {}, numero: 3 }).tinta, '#2b2b2b');
  assert.notEqual(marcasDeLibre({ config: c2, attrs: {}, numero: 3, papelCapitulo: NAVIDAD }).tinta, '#2b2b2b');
});
await ok('el arbol dibuja el color elegido tal cual', () => {
  const m = marca({ attrs: { tinta: '#ff0000' }, papelCapitulo: NAVIDAD });
  assert.equal(arbolDeMarcas(m, config).hijos[0].estilo.color, '#ff0000');
});
await ok('en el PDF: la pagina libre lleva el color de la seccion y el suyo hasta las marcas', () => {
  const c = libro({}, [{ papel: NAVIDAD, tintaMarcas: '#ffd700' }, { papel: NAVIDAD }]);
  const t = JSON.stringify(c.nodos);
  assert.ok(t.includes('"color":"#ffd700"'), 'la seccion');
  assert.ok(t.includes('"color":"#111111"'), 'el automatico de la otra');
  const una = libro({}, [{ papel: NAVIDAD }]), conPropio = aHoja(new Obra({ titulo: 'L' }).aDatos(), [{ id: 'c', titulo: 'U', contenido: { papel: NAVIDAD, doc: { type: 'doc', content: [libre({ tinta: '#ff0000' })] } } }], { libres: [[2]] });
  assert.ok(JSON.stringify(conPropio.nodos).includes('"color":"#ff0000"')); assert.ok(!JSON.stringify(una.nodos).includes('#ff0000'));
});

console.log('se guarda y se lee');
await ok('la seccion: solo con valor, en minusculas, y las demas propiedades siguen', () => {
  const doc = { type: 'doc', content: [p('a')] };
  assert.ok(!('tintaMarcas' in limpiarContenido({ doc }).contenido));
  assert.ok(!('tintaMarcas' in limpiarContenido({ doc, tintaMarcas: 'azul' }).contenido));
  const g = limpiarContenido({ doc, papel: NAVIDAD, tintaMarcas: '#FFD700', palabra: 'Etapa' }).contenido;
  assert.equal(g.tintaMarcas, '#ffd700'); assert.equal(g.papel, NAVIDAD); assert.equal(g.palabra, 'Etapa');
  assert.deepEqual(limpiarContenido({ doc: g.doc, ...g }).contenido, g, 'releer da lo mismo');
  assert.equal(propiosDe(g).tintaMarcas, '#ffd700'); assert.ok(!('tintaMarcas' in propiosDe({}))); assert.deepEqual(Object.keys(propiosDe({})).sort(), ['enIndice', 'numerar', 'palabra', 'rol', 'rolTexto', 'titulo'], 'sin color, la misma forma de siempre');
  assert.ok(!('tintaMarcas' in propiosDe({ tintaMarcas: ['#ffffff'] })));
});
await ok('la pagina libre: `tinta` se guarda solo si hay valor y se limpia', () => {
  assert.ok(!('tinta' in datosDeLibre('paginaLibre', {})));
  assert.ok(!('tinta' in datosDeLibre('paginaLibre', { tinta: 'x' })));
  assert.equal(datosDeLibre('paginaLibre', { tinta: '#FF0000' }).tinta, '#ff0000');
  const doc = { type: 'doc', content: [libre({ tinta: '#FF0000' })] };
  const g = limpiarContenido({ doc }).contenido; assert.equal(g.doc.content[0].attrs.tinta, '#ff0000');
  assert.deepEqual(limpiarContenido({ doc: g.doc }).contenido, g);
  assert.ok(!JSON.stringify(limpiarContenido({ doc: { type: 'doc', content: [libre({ tinta: '' })] } }).contenido).includes('tinta'));
});
await ok('varias paginas a la vez: la tinta va por el mismo camino que las otras marcas', () => {
  assert.equal(typeof trMarcas, 'function'); assert.equal(typeof marcasDe, 'function');
  const n = (a) => ({ attrs: { sinCabeza: false, sinNumero: false, tinta: '', ...a } });
  assert.equal(tintaDe([n({ tinta: '#ff0000' }), n({ tinta: '#ff0000' })]), '#ff0000');
  assert.equal(tintaDe([n({ tinta: '#ff0000' }), n({})]), null, 'mezcladas');
  assert.equal(tintaDe([n({}), n({})]), ''); assert.equal(tintaDe([]), null);
  assert.deepEqual(marcasDe([n({ tinta: '#ff0000' })]), { sinCabeza: false, sinNumero: false }, 'las casillas de siempre no cambian');
});
await ok('varias paginas: poner y quitar el color en una sola transaccion (un Ctrl+Z), sin tocar lo demas', async () => {
  const { Schema } = await import('@tiptap/pm/model'), { EditorState } = await import('@tiptap/pm/state'), { history, undo } = await import('@tiptap/pm/history');
  const s = new Schema({ nodes: { doc: { content: 'block+' }, text: { group: 'inline' }, paragraph: { group: 'block', content: 'inline*' },
    paginaLibre: { group: 'block', atom: true, attrs: { nombre: { default: '' }, fondo: { default: '' }, sinCabeza: { default: false }, sinNumero: { default: false }, tinta: { default: '' } } } } });
  const L = (n, a = {}) => s.nodes.paginaLibre.create({ nombre: n, ...a });
  const d = s.nodes.doc.create(null, [L('1', { fondo: 'taller/a/pdf/1.webp' }), L('2'), L('3', { tinta: '#00ff00' })]);
  let st = EditorState.create({ doc: d, plugins: [history()] });
  const r = trMarcas(st, [d.child(0), d.child(1), d.child(2)], { tinta: '#FFD700' });
  st = st.apply(r.tr);
  assert.deepEqual([0, 1, 2].map((i) => st.doc.child(i).attrs.tinta), ['#ffd700', '#ffd700', '#ffd700']);
  assert.equal(st.doc.child(0).attrs.fondo, 'taller/a/pdf/1.webp'); assert.equal(tintaDe(r.nodos), '#ffd700');
  undo(st, (tr) => { st = st.apply(tr); }); assert.ok(st.doc.eq(d));
  const q = trMarcas(st, [d.child(2)], { tinta: '' }); assert.equal(q.nodos[0].attrs.tinta, '', 'quitar el color');
  assert.equal(trMarcas(st, [d.child(2)], { tinta: 7 }), null, 'lo que no es un texto no cambia nada');
  assert.equal(trMarcas(st, [d.child(2)], { tinta: 'azul' }).nodos[0].attrs.tinta, '', 'lo que no es un color se quita');
});
await ok('el contenido: papel y tinta se guardan solo con valor y caben en lo que la base acepta', () => {
  const vacio = new ConfigPagina({}).aDatos();
  assert.ok(!('papel' in vacio.indice) && !('tinta' in vacio.indice));
  const c = new ConfigPagina({ indice: { ver: true, papel: NAVIDAD.toUpperCase(), tinta: '#FFD700' } });
  assert.equal(c.indice.papel, NAVIDAD); assert.equal(c.indice.tinta, '#ffd700');
  const d = c.aDatos(); assert.equal(d.indice.papel, NAVIDAD); assert.equal(d.indice.tinta, '#ffd700');
  assert.deepEqual(new ConfigPagina(d).aDatos(), d, 'releer da lo mismo');
  const mala = new ConfigPagina({ indice: { ver: true, papel: 'x', tinta: 7 } }); assert.ok(!mala.indice.papel && !mala.indice.tinta);
  assert.ok(!('papel' in mala.aDatos().indice));
  assert.ok(JSON.stringify(d).length < PAGINA_BYTES_MAX);
  const o = new Obra({ titulo: 'L', pagina: d }).aDatos(); assert.equal(o.pagina.indice.papel, NAVIDAD);
});

console.log('la pagina de creditos y el contenido con color');
const creditos = { tipo: 'creditos', x: 5, y: 5, w: 80, h: 80, id: 'o-abcd1234', anio: 2026 };
const hojaCreditos = (attrs, pagina = {}) => aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), [{ id: 'c', titulo: 'U', contenido: { doc: { type: 'doc', content: [libre({ objetos: limpiarObjetos([creditos]), ...attrs })] } } }], { libres: [[2]] });
const caja = (r) => { const out = []; const ir = (n) => { if (/\bobj--creditos\b/.test(n.clase || '')) out.push(n); (n.hijos || []).forEach(ir); }; r.nodos.forEach(ir); return out[0]; };
await ok('creditos: sin papel ni letra elegidos, el bloque sale como siempre', () => {
  const c = caja(hojaCreditos({})); assert.ok(c); assert.ok(!('color' in c.estilo));
  assert.ok(!('color' in caja(hojaCreditos({ papel: '#fbf6e9' })).estilo), 'sobre papel claro, la de siempre');
});
await ok('creditos: solo el papel #4a8e90: la letra es #111111 igual que el texto, y el bloque no cambia; con letra elegida, esa', () => {
  assert.ok(!('color' in caja(hojaCreditos({ papel: NAVIDAD })).estilo), 'ya es la de siempre');
  assert.ok(!('color' in caja(hojaCreditos({ papel: '#1f2a44' })).estilo), 'sobre oscuro tampoco: la tinta del papel ya la pone su clase');
  assert.equal(caja(hojaCreditos({ papel: NAVIDAD, tinta: '#ffd700' })).estilo.color, '#ffd700');
  assert.equal(caja(hojaCreditos({ tinta: '#ffd700' })).estilo.color, '#ffd700');
  assert.ok(hojaCreditos({ papel: NAVIDAD, tinta: '#ffd700' }).css.includes('background: #4a8e90'), 'el papel de la pagina llega al PDF');
  assert.equal(pdfDeLibre({ attrs: datosDeLibre('paginaLibre', { papel: NAVIDAD }) }, null, {}).clase.includes('papel-4a8e90'), true);
});
await ok('creditos: la letra propia de un renglon sigue mandando', () => {
  const c = hojaCreditos({ papel: NAVIDAD, objetos: limpiarObjetos([{ ...creditos, estilos: { todo: { color: '#ff0000' } } }]) });
  const raiz = caja(c); assert.ok(!('color' in raiz.estilo));
  assert.ok(JSON.stringify(raiz).includes('"color":"#ff0000"'));
});
await ok('contenido: sin papel ni letra elegidos, sale como siempre (misma hoja, mismo css)', () => {
  const a = libro({ indice: { ver: true } }, [{}, {}]), b = libro({ indice: { ver: true, papel: '', tinta: '' } }, [{}, {}]);
  assert.equal(b.css, a.css); assert.ok(!/@page indice/.test(a.css));
});
await ok('contenido: el papel y la letra llegan al papel, a la letra del contenido y al numero de sus hojas', () => {
  const c = libro({ indice: { ver: true, papel: NAVIDAD, tinta: '#ffd700' } }, [{}, {}]).css;
  assert.ok(/@page indice \{ background: #4a8e90; @bottom-left \{ color: #ffd700; \} @bottom-center \{ color: #ffd700; \} @bottom-right \{ color: #ffd700; \} \}/.test(c));
  const r = reglaDe(c, '.libro > .indice {'); assert.ok(r.includes('page: indice;') && r.includes('--hoja-papel: #4a8e90;') && r.includes('--hoja-tinta: #ffd700;') && r.includes('color: #ffd700;'), r);
});
await ok('contenido: solo el papel #4a8e90: letra y numero #111111 (la tinta del texto)', () => {
  const c = libro({ indice: { ver: true, papel: NAVIDAD } }, [{}, {}]).css;
  assert.deepEqual(numeroDe(c, 'indice'), ['#111111', '#111111', '#111111']);
  assert.ok(reglaDe(c, '.libro > .indice {').includes('--hoja-tinta: #111111;'));
});
await ok('contenido: solo la letra elegida, sin papel: no pinta fondo', () => {
  const c = libro({ indice: { ver: true, tinta: '#7a1f2b' } }, [{}, {}]).css;
  assert.ok(/@page indice \{ @bottom-left \{ color: #7a1f2b; \}/.test(c)); assert.ok(!/@page indice \{ background/.test(c));
});
await ok('un papel claro en el contenido con letra automatica: la de siempre, sin tocar el numero', () => {
  const c = libro({ indice: { ver: true, papel: '#fbf6e9' } }, [{}, {}]).css;
  assert.ok(/@page indice \{ background: #fbf6e9;/.test(c)); assert.deepEqual(numeroDe(c, 'indice'), ['#111111', '#111111', '#111111']);
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
