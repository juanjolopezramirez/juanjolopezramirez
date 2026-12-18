/* Pruebas de la FRANJA DE SECCION (contenido/taller/Franja.js): una linea de color del ancho del margen exterior (casi), de arriba a abajo
   de la hoja, siempre por fuera: a la derecha en las paginas impares y a la izquierda en las pares. Sin navegador:

     node tools/test-franja.mjs

   Prueban la parte pura (limpiar, lado, ancho con su tope), que la hoja de impresion la escribe bien (las dos caras, la sangre de imprenta,
   el encabezado, las paginas libres), que la portada y la contraportada no la llevan, que se guarda y se lee, y sobre todo que un libro
   SIN franja sale con el mismo css y los mismos nodos de siempre. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const F = await cargar('src/scripts/contenido/taller/Franja.js').catch((e) => ({ error: e }));
const T = await cargar('src/scripts/contenido/taller/TintaMarcas.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
const { Obra } = await cargar('src/scripts/contenido/taller/Obra.js');
const { ConfigPagina } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { limpiarContenido, propiosDe } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const { PORTAL_TEXTOS } = await cargar('src/data/portal/textos.js');

let bien = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); bien++; console.log('  ok   ' + nombre); } catch (e) { mal++; console.log('  MAL  ' + nombre + '\n       ' + String(e && e.message).split('\n').slice(0, 8).join('\n       ')); }
};

const NAVY = '#1f2a44';
const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const h = (t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] });
const libre = (a = {}) => ({ type: 'paginaLibre', attrs: { objetos: [], ...a } });
const caps = (lista) => lista.map((x, i) => ({ id: 'c' + i, titulo: 'Cap ' + (i + 1), contenido: { ...x, doc: { type: 'doc', content: [h('Cap ' + (i + 1)), p('texto'), libre()] } } }));
const libro = (pagina, lista, o = {}) => aHoja(new Obra({ titulo: 'Libro', idioma: 'es', pagina }).aDatos(), caps(lista), { indice: { numeros: {}, reparto: [2] }, libres: lista.map(() => [2]), ...o });
const regla = (css, cabecera) => { const i = css.indexOf(cabecera); if (i < 0) return ''; let n = 0, j = css.indexOf('{', i); const ini = j; for (; j < css.length; j++) { if (css[j] === '{') n++; else if (css[j] === '}' && --n === 0) break; } return css.slice(ini, j + 1); };
const MARGENES = { sup: 20, inf: 22, izq: 20, der: 18 };
const cfg = (m = MARGENES, extra = {}) => new ConfigPagina({ margenes: m, ...extra });

console.log('lo puro');
await ok('el modulo existe', () => { assert.ok(!F.error, String(F.error && F.error.message)); });
await ok('limpiar: solo un color valido y un ancho entre 2 y 40 de medio en medio; sin ancho = «casi el margen» (0)', () => {
  assert.deepEqual(F.limpiarFranja({ color: '#1F2A44', anchoMm: 8 }), { color: NAVY, anchoMm: 8 });
  assert.deepEqual(F.limpiarFranja({ color: NAVY }), { color: NAVY, anchoMm: 0 });
  assert.deepEqual(F.limpiarFranja({ color: NAVY, anchoMm: 0 }), { color: NAVY, anchoMm: 0 });
  assert.equal(F.limpiarFranja({ color: NAVY, anchoMm: 8.26 }).anchoMm, 8.5, 'a medios');
  assert.equal(F.limpiarFranja({ color: NAVY, anchoMm: 8.24 }).anchoMm, 8);
  assert.equal(F.limpiarFranja({ color: NAVY, anchoMm: 1 }).anchoMm, 2, 'el minimo');
  assert.equal(F.limpiarFranja({ color: NAVY, anchoMm: 99 }).anchoMm, 40, 'el maximo');
  for (const malo of [null, undefined, 7, 'azul', [], {}, { anchoMm: 5 }, { color: 'azul' }, { color: '#fff' }, { color: 7 }]) assert.equal(F.limpiarFranja(malo), null, JSON.stringify(malo));
  for (const raro of ['x', NaN, Infinity, -3, null, [], {}]) assert.equal(F.limpiarFranja({ color: NAVY, anchoMm: raro }).anchoMm, 0, String(raro));
});
await ok('el lado es siempre el de afuera: derecha en impares, izquierda en pares', () => {
  assert.equal(F.ladoDeFranja(1), 'der'); assert.equal(F.ladoDeFranja(2), 'izq'); assert.equal(F.ladoDeFranja(3), 'der'); assert.equal(F.ladoDeFranja(10), 'izq'); assert.equal(F.ladoDeFranja(101), 'der');
  assert.equal(F.ladoDeFranja(0), 'der'); assert.equal(F.ladoDeFranja('x'), 'der'); assert.equal(F.ladoDeFranja(undefined), 'der');
});
await ok('el ancho: «casi el margen» = el margen de ESE lado menos 4; fina 4; media 8; libre tal cual', () => {
  const c = cfg();
  assert.deepEqual(F.anchoReal({ color: NAVY, anchoMm: 0 }, c, 'der'), { mm: 14, ajustada: false, auto: true });
  assert.deepEqual(F.anchoReal({ color: NAVY, anchoMm: 0 }, c, 'izq'), { mm: 16, ajustada: false, auto: true }, 'los margenes no se espejan: cada lado el suyo');
  assert.equal(F.anchoReal({ color: NAVY, anchoMm: 4 }, c, 'der').mm, 4); assert.equal(F.anchoReal({ color: NAVY, anchoMm: 8 }, c, 'izq').mm, 8);
  assert.equal(F.anchoReal({ color: NAVY, anchoMm: 11.5 }, c, 'der').mm, 11.5);
  assert.equal(F.anchoReal(null, c, 'der'), null); assert.equal(F.anchoReal({ color: 'x' }, c, 'der'), null);
});
await ok('el tope: nunca mas que el margen menos 3 mm; si se pasa se ajusta y lo dice', () => {
  const c = cfg();
  assert.deepEqual(F.anchoReal({ color: NAVY, anchoMm: 40 }, c, 'der'), { mm: 15, ajustada: true, auto: false });
  assert.deepEqual(F.anchoReal({ color: NAVY, anchoMm: 40 }, c, 'izq'), { mm: 17, ajustada: true, auto: false });
  assert.equal(F.anchoReal({ color: NAVY, anchoMm: 15 }, c, 'der').ajustada, false, 'justo en el tope no se ajusta');
  /* un margen chico: el automatico y el tope no se cruzan, y nunca da menos de 1 mm */
  for (const m of [3.5, 4, 5, 6, 10]) {
    const r = F.anchoReal({ color: NAVY, anchoMm: 0 }, cfg({ ...MARGENES, der: m }), 'der');
    assert.ok(r.mm >= 0.5 && r.mm <= m - 3, `margen ${m}: ${r.mm}`);
    assert.equal(r.ajustada, false, 'el automatico no se «ajusta»: es lo que sale');
  }
});
await ok('un margen de 3 mm o menos no deja sitio: no hay franja de ese lado (ni numero raro, ni caja)', () => {
  for (const m of [0, 1, 2, 3]) {
    assert.equal(F.anchoReal({ color: NAVY, anchoMm: 0 }, cfg({ ...MARGENES, der: m }), 'der'), null, 'auto, margen ' + m);
    assert.equal(F.anchoReal({ color: NAVY, anchoMm: 8 }, cfg({ ...MARGENES, izq: m }), 'izq'), null, 'elegida, margen ' + m);
  }
  assert.notEqual(F.anchoReal({ color: NAVY, anchoMm: 0 }, cfg({ ...MARGENES, der: 3.5 }), 'der'), null);
  /* solo el lado sin sitio se queda sin franja: el otro sigue */
  const c = cfg({ ...MARGENES, der: 2 }), css = F.reglasDeFranja('cap-x', { color: NAVY, anchoMm: 0 }, c);
  assert.ok(!css.includes(':right') && css.includes('@page cap-x:left {'), css);
  assert.equal(F.reglasDeFranja('cap-x', { color: NAVY, anchoMm: 0 }, cfg({ ...MARGENES, der: 1, izq: 1 })), '');
  assert.equal(F.franjaDeLibre({ franja: { color: NAVY, anchoMm: 0 }, config: c, numero: 3 }), null, 'la pagina derecha no lleva');
  assert.notEqual(F.franjaDeLibre({ franja: { color: NAVY, anchoMm: 0 }, config: c, numero: 2 }), null, 'la izquierda si');
});
await ok('los atajos de la pantalla: fina, media, casi el margen, o libre', () => {
  assert.deepEqual(F.ATAJOS.map((a) => [a.id, a.mm]), [['fina', 4], ['media', 8], ['casi', 0]]);
  assert.equal(F.atajoDe({ color: NAVY, anchoMm: 4 }), 'fina'); assert.equal(F.atajoDe({ color: NAVY, anchoMm: 8 }), 'media');
  assert.equal(F.atajoDe({ color: NAVY, anchoMm: 0 }), 'casi'); assert.equal(F.atajoDe({ color: NAVY, anchoMm: 9 }), 'libre'); assert.equal(F.atajoDe(null), '');
});
await ok('el nombre de la pagina con nombre: f + color + ancho a medios; distinto para cada franja y estable', () => {
  assert.equal(F.sufijoDeFranja({ color: '#1F2A44', anchoMm: 0 }), 'f1f2a440');
  assert.equal(F.sufijoDeFranja({ color: NAVY, anchoMm: 8.5 }), 'f1f2a4417');
  assert.equal(F.sufijoDeFranja(null), ''); assert.equal(F.sufijoDeFranja({ color: 'x' }), '');
  assert.notEqual(F.sufijoDeFranja({ color: NAVY, anchoMm: 8 }), F.sufijoDeFranja({ color: NAVY, anchoMm: 8.5 }));
  assert.equal(T.nombreDeEstilo({ franja: { color: NAVY, anchoMm: 0 } }), 'cap-f1f2a440');
  assert.equal(T.nombreDeEstilo({ papel: '#4a8e90', tinta: '#ffd700', franja: { color: NAVY, anchoMm: 4 } }), 'cap-4a8e90-tffd700-f1f2a448');
  assert.equal(T.nombreDeEstilo({ papel: '#4a8e90' }), 'cap-4a8e90', 'sin franja, el nombre de siempre');
  assert.deepEqual(T.ESTILO_PARTES, ['papel', 'tinta', 'franja']);
  assert.notEqual(T.llaveDeEstilo({ franja: { color: NAVY, anchoMm: 4 } }), T.llaveDeEstilo({ franja: { color: NAVY, anchoMm: 8 } }));
  assert.equal(T.llaveDeEstilo({ papel: '#4a8e90' }).includes('f1f2a44'), false);
});

console.log('la hoja que se imprime');
await ok('UN LIBRO SIN FRANJA da el mismo css y los mismos nodos: con las claves vacias, malas o ausentes', () => {
  const a = libro({}, [{}, {}]), b = libro({}, [{ franja: null }, { franja: { color: 'x' } }]);
  assert.equal(b.css, a.css); assert.equal(JSON.stringify(b.nodos), JSON.stringify(a.nodos));
  assert.ok(!/border-right: [\d.]+mm solid|border-left: [\d.]+mm solid|franja/.test(a.css));
  const pag = { cabeza: { ver: true }, imprenta: true }, c1 = libro(pag, [{ papel: '#fbf6e9' }, {}]), c2 = libro(pag, [{ papel: '#fbf6e9', franja: {} }, {}]);
  assert.equal(c2.css, c1.css); assert.equal(JSON.stringify(c2.nodos), JSON.stringify(c1.nodos));
});
await ok('una franja: las dos caras, cada una con su margen, en UNA caja alta del margen exterior (sin costuras)', () => {
  const r = libro({ margenes: MARGENES }, [{}, { franja: { color: '#1F2A44', anchoMm: 0 } }]);
  assert.ok(r.css.includes('.capitulo.marcas-f1f2a440 { page: cap-f1f2a440; }'), 'la seccion lleva su pagina con nombre');
  const der = regla(r.css, '@page cap-f1f2a440:right {'), izq = regla(r.css, '@page cap-f1f2a440:left {');
  for (const [x, lado, mm] of [[der, 'right', 14], [izq, 'left', 16]]) {
    const caja = lado === 'right' ? 'right-middle' : 'left-middle';
    assert.ok(new RegExp(`@${caja} \\{ content: ""; border-${lado}: ${mm}mm solid ${NAVY}; box-sizing: border-box; height: 1000mm; \\}`).test(x), `${lado} ${caja}: ${x}`);
    assert.equal((x.match(/@[a-z-]+ \{/g) || []).length, 1, 'UNA sola caja (sin costuras entre cajas) y nada mas');
    assert.ok(!/,\s*@/.test(x), 'ninguna regla agrupada con coma');
  }
  assert.ok(!r.css.includes('border-left: 14mm') && !r.css.includes('border-right: 16mm'), 'ni el lado de adentro ni el ancho del otro lado');
  const clase = JSON.stringify(r.nodos).match(/"clase":"capitulo[^"]*"/g);
  assert.ok(clase[1].includes('marcas-f1f2a440') && !clase[0].includes('marcas-'), clase.join(' '));
});
await ok('el ancho elegido y su tope se escriben ya resueltos', () => {
  const r = libro({ margenes: MARGENES }, [{ franja: { color: NAVY, anchoMm: 8 } }, { franja: { color: NAVY, anchoMm: 40 } }]);
  assert.ok(regla(r.css, '@page cap-f1f2a4416:right {').includes('border-right: 8mm solid'));
  assert.ok(regla(r.css, '@page cap-f1f2a4480:right {').includes('border-right: 15mm solid'), 'el tope: 18 - 3');
  assert.ok(regla(r.css, '@page cap-f1f2a4480:left {').includes('border-left: 17mm solid'), 'el tope: 20 - 3');
});
await ok('con imprenta entra a la sangre: 3.175 mm mas por fuera, y la hoja sigue igual por dentro', () => {
  const r = libro({ margenes: MARGENES, imprenta: true }, [{ franja: { color: NAVY, anchoMm: 0 } }]);
  assert.ok(regla(r.css, '@page cap-f1f2a440:right {').includes('border-right: 17.175mm solid'));
  assert.ok(regla(r.css, '@page cap-f1f2a440:left {').includes('border-left: 19.175mm solid'));
  assert.ok(/@page \{ size: calc|@page \{ size: [\d.]+pt/.test(r.css));
});
await ok('junto al papel y al color del numero: un solo nombre, y el papel y el numero siguen donde estaban', () => {
  const r = libro({}, [{ papel: '#4a8e90', tintaMarcas: '#ffd700', franja: { color: NAVY, anchoMm: 4 } }]);
  const n = 'cap-4a8e90-tffd700-f1f2a448', base = regla(r.css, `@page ${n} {`);
  assert.ok(base.includes('background: #4a8e90;') && /@bottom-left \{ color: #ffd700; \}/.test(base), base);
  assert.ok(r.css.includes(`.capitulo.marcas-4a8e90-tffd700-f1f2a448 { page: ${n}; }`));
  assert.ok(regla(r.css, `@page ${n}:right {`).includes('border-right: 14mm') === false && regla(r.css, `@page ${n}:right {`).includes('border-right: 4mm solid'));
});
await ok('con encabezado: la hoja con nombre del encabezado tambien lleva la franja', () => {
  const r = libro({ cabeza: { ver: true }, margenes: MARGENES }, [{}, { franja: { color: NAVY, anchoMm: 0 } }]);
  const nombres = [...r.css.matchAll(/@page (cab-\d+)[: {]/g)].map((m) => m[1]);
  const conFranja = [...new Set(nombres)].filter((n) => regla(r.css, `@page ${n}:right {`).includes('border-right: 14mm solid'));
  assert.ok(conFranja.length >= 1, 'una pagina de encabezado lleva la franja: ' + nombres.join(' '));
  for (const n of conFranja) assert.ok(regla(r.css, `@page ${n}:left {`).includes('border-left: 16mm solid'), n + ' izquierda');
  /* la otra seccion (sin franja) no la hereda */
  const sin = libro({ cabeza: { ver: true }, margenes: MARGENES }, [{}, {}]);
  assert.ok(!/border-right: [\d.]+mm solid/.test(sin.css));
});
await ok('la misma franja con el mismo encabezado en dos secciones comparte pagina; con otra franja, no', () => {
  const r = libro({ cabeza: { ver: true } }, [{ franja: { color: NAVY, anchoMm: 0 } }, { franja: { color: NAVY, anchoMm: 0 } }, { franja: { color: '#7a1f2b', anchoMm: 0 } }]);
  const n = (re) => (r.css.match(re) || []).length;
  assert.equal(n(/^@page cap-f1f2a440 \{/gm), 1); assert.equal(n(/^@page cap-f7a1f2b0 \{/gm), 1);
});
await ok('la portada y la contraportada no llevan franja, aunque la tengan guardada', () => {
  const r = libro({ portada: 'si', numeracion: { modo: 'libro' } }, [{ franja: { color: NAVY, anchoMm: 0 } }, {}, { rol: 'contraportada', franja: { color: NAVY, anchoMm: 0 } }]);
  assert.ok(!/border-right: [\d.]+mm solid/.test(r.css), 'ni css');
  assert.ok(!JSON.stringify(r.nodos).includes('marcas-f') && !JSON.stringify(r.nodos).includes('franja-libre'));
  const sin = libro({ portada: 'si', numeracion: { modo: 'libro' } }, [{}, {}, { rol: 'contraportada' }]);
  assert.equal(r.css, sin.css); assert.equal(JSON.stringify(r.nodos), JSON.stringify(sin.nodos));
});
await ok('muchas franjas distintas: no hacen miles de reglas', () => {
  const lista = Array.from({ length: 450 }, (_, i) => ({ franja: { color: '#' + (0x100000 + i * 997).toString(16).padStart(6, '0'), anchoMm: 0 } }));
  const r = libro({}, lista), reglas = (r.css.match(/^@page cap-f[0-9a-f]{6}0 \{/gm) || []).length;
  assert.ok(reglas > 0 && reglas <= 400, 'reglas: ' + reglas);
  for (const k of new Set([...JSON.stringify(r.nodos).matchAll(/marcas-(f[0-9a-f]{6}0)/g)].map((m) => m[1]))) assert.ok(r.css.includes('@page cap-' + k + ' {'), k);
});

console.log('las paginas libres');
const hojaLibre = (franja, pagina = {}, nums = [2, 3]) => {
  const cap = { id: 'c', titulo: 'U', contenido: { ...(franja ? { franja } : {}), doc: { type: 'doc', content: [libre(), libre()] } } };
  return aHoja(new Obra({ titulo: 'L', pagina: { margenes: MARGENES, ...pagina } }).aDatos(), [{ id: 'p', titulo: 'P', contenido: { doc: { type: 'doc', content: [p('x')] } } }, cap], { libres: [[], nums] });
};
const franjas = (r) => { const out = []; const ir = (n) => { if (/\bfranja-libre\b/.test(n.clase || '')) out.push(n); (n.hijos || []).forEach(ir); }; r.nodos.forEach(ir); return out; };
await ok('una pagina libre lleva su franja: la 2 a la izquierda, la 3 a la derecha, de arriba a abajo', () => {
  const f = franjas(hojaLibre({ color: NAVY, anchoMm: 0 }));
  assert.equal(f.length, 2);
  assert.equal(f[0].estilo['background-color'], NAVY);
  assert.equal(f[0].estilo.left, '0mm'); assert.equal(f[0].estilo.width, '16mm'); assert.equal(f[0].estilo.top, '0mm');
  assert.equal(f[1].estilo.left, '134mm'); assert.equal(f[1].estilo.width, '14mm', 'a la derecha, 14 mm de ancho');
  const c = new ConfigPagina({ margenes: MARGENES });
  assert.equal(f[0].estilo.height, c.altoMm + 'mm');
});
await ok('con imprenta, la franja de una pagina libre sale hacia la sangre por arriba, por abajo y por fuera', () => {
  const c = new ConfigPagina({ margenes: MARGENES, imprenta: true }), f = franjas(hojaLibre({ color: NAVY, anchoMm: 0 }, { imprenta: true }));
  assert.equal(f[0].estilo.left, '-3.175mm'); assert.equal(f[0].estilo.width, '19.175mm'); assert.equal(f[0].estilo.top, '-3.175mm');
  assert.equal(f[0].estilo.height, +(c.altoMm + 6.35).toFixed(3) + 'mm');
  assert.equal(f[1].estilo.left, +(c.anchoMm - 14).toFixed(3) + 'mm'); assert.equal(f[1].estilo.width, '17.175mm');
});
await ok('lleva la franja aunque el libro no ponga numero ni encabezado en las paginas libres', () => {
  assert.equal(franjas(hojaLibre({ color: NAVY, anchoMm: 0 }, { enLibres: false })).length, 2);
  assert.equal(franjas(hojaLibre({ color: NAVY, anchoMm: 0 }, { numeros: { ver: false } })).length, 2);
});
await ok('sin franja, ni un nodo ni una regla de mas (la pagina libre sale igual que siempre)', () => {
  const a = hojaLibre(null), b = hojaLibre({ color: 'x' });
  assert.equal(franjas(a).length, 0); assert.equal(b.css, a.css); assert.equal(JSON.stringify(b.nodos), JSON.stringify(a.nodos));
  assert.ok(!a.css.includes('franja-libre'));
  assert.ok(hojaLibre({ color: NAVY, anchoMm: 0 }).css.includes('.franja-libre {'), 'con franja, su regla viaja en el css');
});
await ok('la franja de una pagina libre pasa la puerta de la hoja (armar) con sus estilos', async () => {
  const { estiloSeguro } = await cargar('src/scripts/contenido/taller/armar.js');
  const f = franjas(hojaLibre({ color: NAVY, anchoMm: 0 }, { imprenta: true }))[0];
  for (const [k, v] of Object.entries(f.estilo)) assert.ok(estiloSeguro(k, v), `${k}: ${v}`);
});

console.log('se guarda y se lee');
await ok('el capitulo: la franja se guarda solo si es buena, limpia, y releer da lo mismo', () => {
  const doc = { type: 'doc', content: [p('a')] };
  assert.ok(!('franja' in limpiarContenido({ doc }).contenido)); assert.ok(!('franja' in limpiarContenido({ doc, franja: { color: 'x' } }).contenido));
  const g = limpiarContenido({ doc, papel: '#4a8e90', franja: { color: '#1F2A44', anchoMm: 8.3, otra: 1 } }).contenido;
  assert.deepEqual(g.franja, { color: NAVY, anchoMm: 8.5 }); assert.equal(g.papel, '#4a8e90');
  assert.deepEqual(limpiarContenido({ doc: g.doc, ...g }).contenido, g, 'releer da lo mismo');
  assert.deepEqual(propiosDe(g).franja, { color: NAVY, anchoMm: 8.5 });
  assert.ok(!('franja' in propiosDe({}))); assert.deepEqual(Object.keys(propiosDe({})).sort(), ['enIndice', 'numerar', 'palabra', 'rol', 'rolTexto', 'titulo'], 'la misma forma de siempre');
  assert.ok(!('franja' in propiosDe({ franja: 'azul' })));
  const q = limpiarContenido({ doc, franja: { color: NAVY, anchoMm: 0 } }).contenido.franja; assert.equal(q.anchoMm, 0);
});

/* ===== S4 (plan 2026-12-18): la franja de UNA pagina libre =====
   `franja` en la pagina: null/ausente = hereda la del capitulo; {off:true} = sin franja; {color, anchoMm} = otra. Pagina > capitulo. */
console.log('la franja de una pagina libre (S4)');
const OTRO = '#7a1f2b';
await ok('limpiarFranjaDePagina: solo {off:true} exacto o una franja valida; todo lo demas hereda (null)', () => {
  assert.equal(typeof F.limpiarFranjaDePagina, 'function');
  assert.deepEqual(F.limpiarFranjaDePagina({ off: true }), { off: true });
  assert.deepEqual(F.limpiarFranjaDePagina({ color: '#7A1F2B', anchoMm: 8.3 }), { color: OTRO, anchoMm: 8.5 });
  assert.deepEqual(F.limpiarFranjaDePagina({ color: OTRO }), { color: OTRO, anchoMm: 0 });
  for (const malo of [null, undefined, 0, 1, true, 'off', 'azul', [], [{ off: true }], {}, { off: false }, { off: 1 }, { off: 'true' }, { off: null }, { off: true, color: OTRO }, { off: true, anchoMm: 5 }, { off: true, otra: 1 }, { color: 'x' }, { anchoMm: 5 }]) {
    assert.equal(F.limpiarFranjaDePagina(malo), null, JSON.stringify(malo));
  }
  /* lo limpio no comparte objeto con lo de afuera (nadie lo muta desde fuera) */
  const x = { color: OTRO, anchoMm: 4 }, y = F.limpiarFranjaDePagina(x); assert.notEqual(x, y);
});
await ok('limpiarFranjaDePagina: datos hostiles (__proto__, off mezclado, anchos raros) nunca quitan ni inventan una franja', () => {
  const L = F.limpiarFranjaDePagina;
  assert.equal(L(JSON.parse('{"__proto__":{"off":true}}')), null, '__proto__ con off');
  assert.equal(L(JSON.parse('{"__proto__":{"color":"#7a1f2b"}}')), null, '__proto__ con color');
  assert.equal(L(JSON.parse('{"off":true,"color":"#7a1f2b"}')), null, 'off + color');
  assert.equal(L({ off: 'true' }), null); assert.equal(L({ off: 1 }), null); assert.equal(L({ off: false }), null);
  assert.equal(L(Object.create({ off: true })), null, 'off heredado, no propio');
  assert.deepEqual(L(Object.create({ off: true }, { color: { value: OTRO, enumerable: true } })), { color: OTRO, anchoMm: 0 }, 'off heredado no la quita');
  for (const ancho of [Infinity, -Infinity, NaN, '8', '', null, undefined, -3, 0, {}, [], true]) assert.deepEqual(L({ color: OTRO, anchoMm: ancho }), { color: OTRO, anchoMm: 0 }, 'ancho ' + String(ancho));
  assert.deepEqual(L({ color: OTRO, anchoMm: 1e9 }), { color: OTRO, anchoMm: F.FRANJA_MAX_MM }, 'ancho enorme: el tope');
  assert.deepEqual(L({ color: OTRO, anchoMm: 0.01 }), { color: OTRO, anchoMm: F.FRANJA_MIN_MM }, 'ancho diminuto: el piso');
  assert.equal(L({ color: '__proto__' }), null); assert.equal(L({ color: { toString: () => OTRO } }), null);
  assert.equal(({}).off, undefined, 'nada contamino Object.prototype');
});
await ok('rellenar: el dato se pone tal cual, en una pasada (nombres con $&, $1 y {paginas})', async () => {
  const { rellenar } = await cargar('src/scripts/portal/panel/dev/taller/rellenar.js');
  assert.equal(rellenar('Capítulo: «{nombre}» · {paginas}', { nombre: 'X$&Y', paginas: 'págs. 2–4' }), 'Capítulo: «X$&Y» · págs. 2–4');
  assert.equal(rellenar('«{nombre}» · {paginas}', { nombre: 'A{paginas}B', paginas: 'págs. 2–4' }), '«A{paginas}B» · págs. 2–4', 'un nombre con {paginas} no se rellena otra vez');
  assert.equal(rellenar('{nombre}', { nombre: "$1 $' $`  $$" }), "$1 $' $`  $$");
  assert.equal(rellenar('pág. {n}', { n: 5 }), 'pág. 5');
  assert.equal(rellenar('hola {x}', {}), 'hola {x}', 'sin dato, el hueco se queda');
  assert.equal(rellenar('{__proto__} {constructor}', {}), '{__proto__} {constructor}', 'ni __proto__ ni constructor son datos');
  assert.equal(rellenar('{nombre}', { nombre: null }), '{nombre}');
});
await ok('franjaEfectiva: la de la pagina manda sobre la del capitulo; {off:true} la quita; null hereda', () => {
  const cap = { color: NAVY, anchoMm: 0 };
  assert.deepEqual(F.franjaEfectiva(null, cap), cap); assert.deepEqual(F.franjaEfectiva(undefined, cap), cap); assert.deepEqual(F.franjaEfectiva({ off: false }, cap), cap, 'basura: hereda');
  assert.equal(F.franjaEfectiva({ off: true }, cap), null);
  assert.deepEqual(F.franjaEfectiva({ color: OTRO, anchoMm: 4 }, cap), { color: OTRO, anchoMm: 4 });
  assert.deepEqual(F.franjaEfectiva({ color: OTRO, anchoMm: 4 }, null), { color: OTRO, anchoMm: 4 }, 'sin franja de capitulo, la de la pagina se ve igual');
  assert.equal(F.franjaEfectiva(null, null), null); assert.equal(F.franjaEfectiva({ off: true }, null), null); assert.equal(F.franjaEfectiva(null, { color: 'x' }), null);
});
await ok('la pagina libre guarda `franja` solo si es buena; sin ella, no hay clave y el JSON es el de siempre; releer da lo mismo', () => {
  const guardada = (a) => limpiarContenido({ doc: { type: 'doc', content: [libre(a)] } }).contenido.doc.content[0].attrs;
  assert.ok(!('franja' in guardada({}))); assert.ok(!('franja' in guardada({ franja: null }))); assert.ok(!('franja' in guardada({ franja: 'azul' }))); assert.ok(!('franja' in guardada({ franja: { off: false } })));
  assert.ok(!('franja' in guardada({ franja: { off: true, color: OTRO } })), 'mezclado no vale');
  assert.deepEqual(guardada({ franja: { off: true } }).franja, { off: true });
  assert.deepEqual(guardada({ franja: { color: '#7A1F2B', anchoMm: 8.3, otra: 1 } }).franja, { color: OTRO, anchoMm: 8.5 });
  const g = limpiarContenido({ doc: { type: 'doc', content: [libre({ franja: { color: OTRO, anchoMm: 4 } }), libre({ franja: { off: true } }), libre()] } }).contenido;
  assert.deepEqual(limpiarContenido({ doc: g.doc }).contenido, g, 'releer da lo mismo');
  /* el JSON de una pagina sin franja es EXACTAMENTE el de antes */
  assert.equal(JSON.stringify(guardada({})), JSON.stringify(guardada({ franja: null })));
  assert.ok(!JSON.stringify(guardada({})).includes('franja'));
});
/* Un capitulo [P (texto), U (dos libres, la 2 y la 3)], con la franja del capitulo `cap` y la de cada pagina libre `paginas` */
const conPaginas = (cap, paginas, pagina = {}, extra = {}) => {
  const c = { id: 'c', titulo: 'U', contenido: { ...(cap ? { franja: cap } : {}), ...extra, doc: { type: 'doc', content: paginas.map((a) => libre(a)) } } };
  return aHoja(new Obra({ titulo: 'L', pagina: { margenes: MARGENES, ...pagina } }).aDatos(), [{ id: 'p', titulo: 'P', contenido: { doc: { type: 'doc', content: [p('x')] } } }, c], { libres: [[], [2, 3]] });
};
await ok('al imprimir: «hereda» sale igual que antes; «sin franja» la quita de ESA pagina; «otra» pone la suya (el color y el ancho de esa)', () => {
  const cap = { color: NAVY, anchoMm: 0 };
  const hereda = franjas(conPaginas(cap, [{}, {}])), igual = franjas(hojaLibre(cap));
  assert.equal(JSON.stringify(hereda), JSON.stringify(igual), 'sin excepciones: las mismas dos piezas de siempre');
  const sin = franjas(conPaginas(cap, [{ franja: { off: true } }, {}]));
  assert.equal(sin.length, 1, 'la primera no lleva, la segunda si'); assert.equal(sin[0].estilo['background-color'], NAVY); assert.equal(sin[0].estilo.left, '134mm', 'la que queda es la 3, a la derecha');
  const otra = franjas(conPaginas(cap, [{ franja: { color: OTRO, anchoMm: 4 } }, {}]));
  assert.equal(otra.length, 2); assert.equal(otra[0].estilo['background-color'], OTRO); assert.equal(otra[0].estilo.width, '4mm', 'su ancho'); assert.equal(otra[0].estilo.left, '0mm', 'por fuera: la 2 a la izquierda');
  assert.equal(otra[1].estilo['background-color'], NAVY, 'la otra sigue con la del capitulo');
});
await ok('una pagina con su propia franja la lleva aunque el capitulo no tenga; y {off:true} sin franja de capitulo no pone nada', () => {
  const f = franjas(conPaginas(null, [{ franja: { color: OTRO, anchoMm: 0 } }, {}]));
  assert.equal(f.length, 1); assert.equal(f[0].estilo['background-color'], OTRO); assert.equal(f[0].estilo.width, '16mm', 'casi el margen de la izquierda (20 - 4)');
  assert.equal(franjas(conPaginas(null, [{ franja: { off: true } }, {}])).length, 0);
  assert.ok(conPaginas(null, [{ franja: { color: OTRO, anchoMm: 0 } }, {}]).css.includes('.franja-libre {'), 'y su regla viaja en el css');
  assert.ok(!conPaginas(null, [{ franja: { off: true } }, {}]).css.includes('franja-libre'), 'sin ninguna pieza, ni la regla');
});
await ok('con imprenta, la franja propia de una pagina tambien entra a la sangre', () => {
  const f = franjas(conPaginas({ color: NAVY, anchoMm: 0 }, [{ franja: { color: OTRO, anchoMm: 4 } }, {}], { imprenta: true }));
  assert.equal(f[0].estilo.left, '-3.175mm'); assert.equal(f[0].estilo.width, '7.175mm'); assert.equal(f[0].estilo.top, '-3.175mm');
});
await ok('la franja de la pagina no cambia el css de las hojas de texto del capitulo ni su pagina con nombre', () => {
  const cap = { color: NAVY, anchoMm: 0 }, a = conPaginas(cap, [{}, {}]), b = conPaginas(cap, [{ franja: { off: true } }, { franja: { color: OTRO, anchoMm: 4 } }]);
  assert.equal(regla(a.css, '@page cap-f1f2a440:right {'), regla(b.css, '@page cap-f1f2a440:right {'));
  assert.ok(!b.css.includes('f7a1f2b'), 'una pagina con otra franja no crea una pagina con nombre');
});
await ok('la portada y la contraportada no llevan franja, ni por pagina', () => {
  const lib = (cap, extra) => aHoja(new Obra({ titulo: 'L', pagina: { margenes: MARGENES, portada: 'si', numeracion: { modo: 'libro' } } }).aDatos(), [
    { id: 'a', titulo: 'Port', contenido: { ...(cap ? { franja: cap } : {}), doc: { type: 'doc', content: [libre({ franja: { color: OTRO, anchoMm: 0 } })] } } },
    { id: 'b', titulo: 'B', contenido: { doc: { type: 'doc', content: [p('x')] } } },
    { id: 'c', titulo: 'Con', contenido: { rol: 'contraportada', doc: { type: 'doc', content: [libre({ franja: { color: OTRO, anchoMm: 0 } })] } } }], { libres: [[2], [], [3]], ...extra });
  assert.equal(franjas(lib(null)).length, 0, 'ni portada ni contraportada');
  assert.equal(franjas(lib({ color: NAVY, anchoMm: 0 })).length, 0);
});
await ok('UN LIBRO SIN EXCEPCIONES SALE IGUAL: con la clave ausente, nula o rota en las paginas, el css y los nodos son los mismos', () => {
  const cap = { color: NAVY, anchoMm: 0 };
  for (const pag of [{}, { cabeza: { ver: true }, imprenta: true }, { cabeza: { ver: true }, numeros: { ver: false } }]) {
    const base = conPaginas(cap, [{}, {}], pag), nula = conPaginas(cap, [{ franja: null }, { franja: null }], pag), rota = conPaginas(cap, [{ franja: 'azul' }, { franja: { off: 'si' } }], pag);
    for (const otra of [nula, rota]) { assert.equal(otra.css, base.css); assert.equal(JSON.stringify(otra.nodos), JSON.stringify(base.nodos)); }
    const sinCap = conPaginas(null, [{}, {}], pag), sinCapNula = conPaginas(null, [{ franja: null }, {}], pag);
    assert.equal(sinCapNula.css, sinCap.css); assert.equal(JSON.stringify(sinCapNula.nodos), JSON.stringify(sinCap.nodos)); assert.ok(!sinCap.css.includes('franja'));
  }
});
await ok('la franja de la pagina pasa la puerta de la hoja (armar) con sus estilos', async () => {
  const { estiloSeguro } = await cargar('src/scripts/contenido/taller/armar.js');
  for (const x of franjas(conPaginas(null, [{ franja: { color: OTRO, anchoMm: 6 } }, {}], { imprenta: true }))) for (const [k, v] of Object.entries(x.estilo)) assert.ok(estiloSeguro(k, v), `${k}: ${v}`);
});
await ok('varias paginas a la vez (y «todo este PDF»): una sola transaccion, un Ctrl+Z, sin tocar lo demas', async () => {
  const { trMarcas, franjaDe } = await cargar('src/scripts/portal/panel/dev/taller/Varias.js');
  const { Schema } = await import('@tiptap/pm/model'), { EditorState } = await import('@tiptap/pm/state'), { history, undo } = await import('@tiptap/pm/history');
  const s = new Schema({ nodes: { doc: { content: 'block+' }, text: { group: 'inline' }, paragraph: { group: 'block', content: 'inline*' },
    paginaLibre: { group: 'block', atom: true, attrs: { nombre: { default: '' }, fondo: { default: '' }, sinCabeza: { default: false }, sinNumero: { default: false }, tinta: { default: '' }, franja: { default: null } } } } });
  const L = (n, a = {}) => s.nodes.paginaLibre.create({ nombre: n, ...a });
  const d = s.nodes.doc.create(null, [L('1', { fondo: 'taller/a/pdf/1.webp' }), L('2'), L('3', { franja: { off: true } })]);
  let st = EditorState.create({ doc: d, plugins: [history()] });
  assert.equal(typeof franjaDe, 'function');
  const r = trMarcas(st, [d.child(0), d.child(1), d.child(2)], { franja: { color: '#7A1F2B', anchoMm: 4 } });
  st = st.apply(r.tr);
  assert.deepEqual([0, 1, 2].map((i) => st.doc.child(i).attrs.franja), [{ color: OTRO, anchoMm: 4 }, { color: OTRO, anchoMm: 4 }, { color: OTRO, anchoMm: 4 }]);
  assert.equal(st.doc.child(0).attrs.fondo, 'taller/a/pdf/1.webp', 'no toca lo demas');
  assert.deepEqual(franjaDe(r.nodos), { modo: 'otra', franja: { color: OTRO, anchoMm: 4 } });
  undo(st, (tr) => { st = st.apply(tr); }); assert.ok(st.doc.eq(d), 'un solo Ctrl+Z las devuelve todas');
  const sin = trMarcas(st, [d.child(0), d.child(1)], { franja: { off: true } }); assert.deepEqual(sin.nodos.map((n) => n.attrs.franja), [{ off: true }, { off: true }]);
  assert.deepEqual(franjaDe(sin.nodos), { modo: 'sin', franja: null });
  const hereda = trMarcas(st, [d.child(2)], { franja: null }); assert.equal(hereda.nodos[0].attrs.franja, null, 'null = como el capitulo');
  assert.deepEqual(franjaDe(hereda.nodos), { modo: 'hereda', franja: null });
  assert.equal(franjaDe([d.child(0), d.child(2)]), null, 'mezcladas: null');
  assert.equal(franjaDe([]), null);
  /* lo que no es una franja de pagina no cambia nada */
  assert.equal(trMarcas(st, [d.child(0)], { franja: 'azul' }), null); assert.equal(trMarcas(st, [d.child(0)], { franja: { off: false } }), null); assert.equal(trMarcas(st, [d.child(0)], { franja: 7 }), null);
  /* y las otras marcas siguen igual */
  assert.equal(trMarcas(st, [d.child(0)], { sinNumero: true }).nodos[0].attrs.sinNumero, true);
});

console.log('los textos');
const tx = PORTAL_TEXTOS.es.panel.taller;
await ok('el panel dice cada cosa con palabras sencillas', () => {
  for (const k of ['franja', 'franjaAyuda', 'franjaColor', 'franjaAncho', 'franjaFina', 'franjaMedia', 'franjaCasi', 'franjaMm', 'franjaAjustada', 'franjaQuitar']) assert.ok(typeof tx[k] === 'string' && tx[k].length > 1, 'falta ' + k);
  assert.ok(tx.franjaAjustada.includes('{mm}'), 'dice cuanto quedo');
  assert.ok(!/\bcabeza\b/i.test(Object.values(tx).filter((v) => typeof v === 'string' && /Número y/.test(v)).join(' ')), 'encabezado, no cabeza');
});

await ok('los textos de la ronda 2: llaves nuevas, cortas y sin «por fuera de la hoja»', async () => {
  const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
  const t = PORTAL_TEXTOS.es.panel.taller;
  assert.equal(t.cabezaTamano, t.marcaTamano, 'encabezado y numeros dicen igual');
  assert.ok(t.numerosTamanoRotulo && t.cabezaTamanoRotulo && t.franjaMargen.includes('{mm}'));
  assert.ok(t.numerosEnLibres.length <= 40 && t.paginaUnoLibro.length <= 40 && t.paginaUnoContinua.length <= 40);
  assert.ok(!/por fuera de la hoja/i.test(t.franjaAyuda) && /borde de afuera/.test(t.franjaAyuda));
});

await ok('los textos de «errores del capitulo activo»: llaves con palabras sencillas y sus huecos', () => {
  const t = PORTAL_TEXTOS.es.panel.taller;
  for (const k of ['capituloDelPanel', 'capituloYaNoEsta', 'capituloPortadaNo', 'capituloContraNo', 'franjaIgual', 'franjaCambiada', 'pdfFondoDelCapitulo', 'pdfFondoDelLibro', 'pdfCambiarColorCapitulo', 'noBorrarTexto', 'noBorrarContenido', 'noBorrarNada', 'capituloNuevoDespues', 'capituloNuevoContenido',
    'franjaPagina', 'franjaPaginaVarias', 'franjaPaginaPdf', 'franjaPaginaHereda', 'franjaPaginaSin', 'franjaPaginaOtra', 'franjaPaginaPortada', 'franjaPaginaMezcla', 'franjaPaginaColor', 'franjaPaginaHecha', 'franjaPaginaHechaUna']) assert.ok(typeof t[k] === 'string' && t[k].length > 3, 'falta ' + k);
  assert.ok(t.capituloDelPanel.includes('{nombre}') && t.capituloDelPanel.includes('{paginas}') && t.pdfFondoDelCapitulo.includes('{nombre}') && t.pdfFondoDelLibro.includes('{nombre}') && t.capituloYaNoEsta.includes('{nombre}'));
  assert.ok(t.capituloNuevoDespues.includes('{nombre}') && t.capituloNuevoDespues.includes('{n}') && t.capituloNuevoContenido.includes('{n}') && t.franjaPaginaHecha.includes('{n}'));
  assert.equal(t.franjaPagina, 'Franja de esta página'); assert.deepEqual([t.franjaPaginaHereda, t.franjaPaginaSin, t.franjaPaginaOtra], ['Del capítulo', 'Ninguna', 'Otra']);
});

await ok('los textos del lote de revision: avisos que dicen que hacer, un solo nombre para la franja, un solo mensaje del PDF', () => {
  const t = PORTAL_TEXTOS.es.panel.taller;
  assert.equal(t.noBorrarTexto, 'Esta hoja es de texto. Para quitarla, borra su texto.');
  assert.ok(/Diseño → Números e índice/.test(t.noBorrarContenido) && /Hoja de contenido/.test(t.noBorrarContenido), 'el camino exacto en la cinta');
  assert.equal(t.indice, 'Hoja de contenido', 'la casilla se llama como lo dice el aviso');
  assert.ok(/solo se puede mirar/.test(t.variasQuietas) && t.variasQuietas.length > 40, 'solo mirar: dice por que y que hacer');
  assert.ok(/libro solo se puede mirar/.test(t.libroSoloVer));
  assert.ok(/otra vez/i.test(t.suprPagina) && /borrar la página/.test(t.suprPagina));
  assert.equal(t.pdfFondoDelCapitulo, 'Este PDF conserva su diseño. Donde no cubre, se ve el color del capítulo «{nombre}».');
  assert.equal(t.pdfFondoDelLibro, 'Donde no cubre, se ve el color del libro. Puedes darle uno al capítulo «{nombre}».');
  assert.equal(t.pdfCambiarColorCapitulo, 'Cambiar ese color');
  assert.equal(t.franja, 'Franja del capítulo'); assert.equal(t.franjaPoner, 'Poner franja a este capítulo');
  assert.ok(/Para una sola hoja: elígela y usa «Franja de esta página»\./.test(t.franjaAyuda));
  assert.ok(t.franjaDelCapitulo.includes('{nombre}') && t.franjaDelCapituloSin.includes('{nombre}'));
  assert.ok(/tiene franja/.test(t.franjaDelCapitulo) && /no tiene franja/.test(t.franjaDelCapituloSin));
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
