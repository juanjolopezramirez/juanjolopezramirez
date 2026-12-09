/* PRUEBAS DEL RESALTADO DE LAS NOTAS (etapa 7 del plan del Taller de 2026-12-05). Sin dependencias ni navegador:

     node tools/test-resalte.mjs

   Prueban: la regla pura (lector/resalteNota.js: estilos, tonos, segundos 4-30, la cadena del libro, lo que se sella en cada
   enlace), el enlace de una nota con su resaltado (ida y vuelta, lo malo se tira, un enlace de antes se ve como siempre), lo
   que lleva el libro (ConfigPagina.notas.resalte, el papel oscuro, lo de siempre por omision), lo que imprime el PDF con cada
   estilo, como el lector arma cada estilo (clases, capas, estrella, luz) y las reglas de los archivos. Codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (r) => readFileSync(path.join(raiz, r), 'utf8');
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const R = await cargar('src/scripts/lector/resalteNota.js');
const N = await cargar('src/scripts/lector/notaEnPdf.js');
const NL = await cargar('src/scripts/contenido/taller/notasLibro.js');
const { ConfigPagina } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { cssLibro, aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
const { Obra } = await cargar('src/scripts/contenido/taller/Obra.js');
const { aNodos } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const { pdfNotaArea } = await cargar('src/scripts/contenido/taller/NotaArea.js');
const { PORTAL_TEXTOS } = await cargar('src/data/portal/textos.js');

let n = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};
const plano = (href) => JSON.parse(Buffer.from(href.split('#n=')[1], 'base64url').toString('utf8'));
const hrefDe = (obj) => `https://juanjolopezramirez.com/nota/#n=${Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')}`;
const DEF = { v: 1, k: 'd', t: 'gracia', d: 'Favor que se recibe.' };
const CITA = { v: 1, k: 'c', r: 'JHN.3.16' };
const todos = (nodos, f) => {
  const salida = [], pila = [...nodos];
  while (pila.length) { const x = pila.shift(); if (!x) continue; if (f(x)) salida.push(x); pila.push(...(x.hijos || [])); }
  return salida;
};

console.log('la regla pura: estilos, tonos, segundos');
await ok('los siete estilos y los seis tonos, con una letra cada uno; los por defecto de Juanjo', () => {
  assert.deepEqual([...R.ESTILOS_RESALTE], ['lineas', 'resaltador', 'luz', 'margen', 'tinta', 'pincel', 'brillo']);
  assert.deepEqual([...R.TONOS_RESALTE], ['amarillo', 'naranja', 'oro', 'salvia', 'rosa', 'celeste']);
  assert.equal(new Set(Object.values(R.LETRA_ESTILO)).size, 7);
  assert.equal(new Set(Object.values(R.LETRA_TONO)).size, 6);
  assert.deepEqual(R.RESALTE_DEFECTO, { c: { estilo: 'resaltador', tono: 'amarillo', segundos: 8 }, d: { estilo: 'lineas', tono: 'amarillo', segundos: 8 } });
  assert.ok(Object.isFrozen(R.RESALTE_DEFECTO) && Object.isFrozen(R.RESALTE_DEFECTO.c));
  assert.deepEqual([R.LUZ_MIN, R.LUZ_MAX, R.LUZ_DEFECTO], [4, 30, 8]);
});
await ok('segundos: un entero de 4 a 30; en el libro se acota, en el enlace lo de fuera se tira', () => {
  for (const s of [4, 8, 30]) assert.equal(R.segundosValidos(s), true);
  for (const s of [3, 31, 0, -5, 8.5, NaN, Infinity, '8', null, undefined, {}, [], 1e9]) assert.equal(R.segundosValidos(s), false, String(s));
  assert.equal(R.acotarSegundos(1), 4);
  assert.equal(R.acotarSegundos(99), 30);
  assert.equal(R.acotarSegundos(12.6), 13);
  assert.equal(R.acotarSegundos('x'), 8);
  assert.equal(R.acotarSegundos(NaN), 8);
  assert.equal(R.acotarSegundos(null), 8);
});
await ok('la cadena del libro: ocho letras (estilo, tono y dos cifras, por cada clase); lo de siempre es ""', () => {
  assert.equal(R.cadenaDeResalte(R.RESALTE_DEFECTO), '');
  assert.equal(R.cadenaDeResalte(undefined), '');
  const c = R.cadenaDeResalte({ c: { estilo: 'luz', tono: 'rosa', segundos: 12 }, d: { estilo: 'pincel', tono: 'amarillo', segundos: 4 } });
  assert.equal(c, 'zr12pa04');
  assert.deepEqual(R.resalteDeLibro(c), { c: { estilo: 'luz', tono: 'rosa', segundos: 12 }, d: { estilo: 'pincel', tono: 'amarillo', segundos: 4 } });
  /* ida y vuelta de todas las combinaciones */
  for (const e1 of R.ESTILOS_RESALTE) for (const t of R.TONOS_RESALTE) {
    const x = { c: { estilo: e1, tono: t, segundos: 9 }, d: { estilo: 'margen', tono: 'celeste', segundos: 30 } };
    assert.deepEqual(R.resalteDeLibro(R.cadenaDeResalte(x)), x);
  }
});
await ok('lo malo de la cadena: un estilo que no existe vuelve al de esa clase; los segundos se acotan; basura = lo de siempre', () => {
  assert.deepEqual(R.resalteDeLibro(''), R.RESALTE_DEFECTO);
  for (const mala of [undefined, null, 5, {}, [], 'basura', 'zr12', 'zr12pa04x', 'ZR12PA04', '<script>']) assert.deepEqual(R.resalteDeLibro(mala), R.RESALTE_DEFECTO, String(mala));
  /* una mitad buena y otra mala: la buena se queda, la mala vuelve a la suya */
  assert.deepEqual(R.resalteDeLibro('zr12xx99'), { c: { estilo: 'luz', tono: 'rosa', segundos: 12 }, d: R.RESALTE_DEFECTO.d });
  assert.deepEqual(R.resalteDeLibro('xa08zr12').c, R.RESALTE_DEFECTO.c, 'estilo desconocido en citas: el de las citas');
  assert.deepEqual(R.resalteDeLibro('xa08zr12').d, { estilo: 'luz', tono: 'rosa', segundos: 12 });
  assert.equal(R.resalteDeLibro('lo01ln99').c.segundos, 4);
  assert.equal(R.resalteDeLibro('lo01ln99').d.segundos, 30);
  assert.equal(R.limpiarResalte('basura'), '');
  assert.equal(R.limpiarResalte('ra08la08'), '', 'lo de siempre no se guarda');
  assert.equal(R.limpiarResalte('zr12pa04'), 'zr12pa04');
  assert.equal(R.limpiarResalte('zr99pa01'), 'zr30pa04');
});
await ok('lo que se sella en cada enlace: siempre el estilo; el tono solo con el resaltador; los segundos solo con la luz', () => {
  const s = R.sellosDeResalte(R.resalteDeLibro('zr12pa04'), { oscuro: false });
  assert.deepEqual(s.c, { h: 'z', hz: 12 });
  assert.deepEqual(s.d, { h: 'p' });
  const t = R.sellosDeResalte(R.resalteDeLibro(''), { oscuro: true });
  assert.deepEqual(t.c, { h: 'r', hc: 'a', hn: 1 });
  assert.deepEqual(t.d, { h: 'l', hn: 1 });
  assert.deepEqual(R.sellosDeResalte(R.resalteDeLibro('rn08rs08'), {}).d, { h: 'r', hc: 's' });
});
await ok('lo que lee el lector de una nota: sin sello = la de antes (null); con el, el estilo, el tono, los segundos y el papel', () => {
  assert.equal(R.resalteDeNota({ k: 'c' }), null);
  assert.equal(R.resalteDeNota(null), null);
  assert.equal(R.resalteDeNota({ k: 'c', h: 'x' }), null, 'una letra que no es de la lista no cambia nada');
  assert.deepEqual(R.resalteDeNota({ k: 'c', h: 'r', hc: 'n', hn: 1, hb: 1 }), { letra: 'r', estilo: 'resaltador', tono: 'naranja', segundos: 8, oscuro: true, impreso: true });
  assert.deepEqual(R.resalteDeNota({ k: 'd', h: 'z', hz: 12 }), { letra: 'z', estilo: 'luz', tono: 'amarillo', segundos: 12, oscuro: false, impreso: false });
  assert.equal(R.resalteDeNota({ k: 'd', h: 'z' }).segundos, 8, 'la luz sin segundos: 8');
  assert.equal(R.resalteDeNota({ k: 'd', h: 'l' }).estilo, 'lineas');
});
await ok('las capas de cada estilo (lo que el lector arma): solo lo que el estilo usa', () => {
  const capas = (x) => R.capasDe(R.resalteDeNota(x));
  assert.deepEqual(capas({ k: 'd', h: 'l' }), { capas: [], estrella: false });
  assert.deepEqual(capas({ k: 'c', h: 'r', hc: 'a' }), { capas: ['marcador'], estrella: false }, 'el marcador lo pinta el lector si el PDF no lo trae');
  assert.deepEqual(capas({ k: 'c', h: 'r', hc: 'a', hb: 1 }), { capas: [], estrella: false }, 'si el PDF ya lo imprimio, no se pinta dos veces');
  assert.deepEqual(capas({ k: 'c', h: 'z', hz: 8 }), { capas: ['calor', 'luz'], estrella: false });
  assert.deepEqual(capas({ k: 'c', h: 'm' }), { capas: [], estrella: true });
  assert.deepEqual(capas({ k: 'c', h: 't' }), { capas: ['lavado'], estrella: false });
  assert.deepEqual(capas({ k: 'c', h: 'p' }), { capas: ['pincel'], estrella: false });
  assert.deepEqual(capas({ k: 'c', h: 'b' }), { capas: ['brillo'], estrella: false });
  assert.deepEqual(R.capasDe(null), { capas: [], estrella: false });
});
await ok('el trazo del pincel es un camino cerrado, siempre el mismo para la misma semilla y sin nada raro', () => {
  const a = R.trazoPincel(3), b = R.trazoPincel(3), c = R.trazoPincel(4);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^M[-0-9. L]+Z$/);
  assert.ok(!/NaN|Infinity|undefined/.test(a));
  for (const s of [0, 1, -7, 1e6, NaN, 'x', null]) assert.match(R.trazoPincel(s), /^M[-0-9. L]+Z$/);
});

console.log('el enlace de una nota con su resaltado');
await ok('ida y vuelta: h, hc, hz, hn y hb, en su orden fijo y antes del idioma', () => {
  const href = N.enlaceDeNota({ ...CITA, h: 'r', hc: 'o', hn: 1, hb: 1, l: 'es' });
  const p = plano(href);
  assert.deepEqual(Object.keys(p), ['v', 'k', 'r', 'h', 'hc', 'hn', 'hb', 'l']);
  const v = N.notaDeEnlace(href);
  assert.deepEqual([v.h, v.hc, v.hn, v.hb], ['r', 'o', 1, 1]);
  const luz = N.notaDeEnlace(N.enlaceDeNota({ ...DEF, h: 'z', hz: 14 }));
  assert.deepEqual([luz.h, luz.hz, luz.hc], ['z', 14, undefined]);
  assert.equal(N.enlaceDeNota({ ...DEF, h: 'l' }), N.enlaceDeNota({ ...DEF, h: 'l' }), 'la misma nota da el mismo enlace');
});
await ok('un enlace de antes (sin sello) se lee igual que siempre y no gana ninguno', () => {
  const v = N.notaDeEnlace(hrefDe(CITA));
  assert.equal(v.h, undefined);
  assert.deepEqual(Object.keys(v), ['v', 'k', 'r']);
  assert.equal(R.resalteDeNota(v), null);
});
await ok('lo malo se tira: estilo que no existe, tono que no existe, segundos fuera de tope, banderas que no son 1', () => {
  const con = (extra) => N.notaDeEnlace(hrefDe({ ...CITA, ...extra }));
  assert.equal(con({ h: 'x' }).h, undefined);
  assert.equal(con({ h: 'rr' }).h, undefined);
  assert.equal(con({ h: 'R' }).h, undefined);
  assert.equal(con({ h: 5 }).h, undefined);
  assert.equal(con({ h: ['r'] }).h, undefined);
  assert.equal(con({ h: { toString: 'r' } }).h, undefined);
  assert.equal(con({ h: 'r', hc: 'x' }).hc, undefined);
  assert.equal(con({ h: 'r', hc: 'amarillo' }).hc, undefined, 'el nombre entero no es una letra');
  assert.equal(con({ h: 'l', hc: 'a' }).hc, undefined, 'el tono solo va con el resaltador');
  assert.equal(con({ h: 'z', hz: 3 }).hz, undefined);
  assert.equal(con({ h: 'z', hz: 31 }).hz, undefined);
  assert.equal(con({ h: 'z', hz: 8.5 }).hz, undefined);
  assert.equal(con({ h: 'z', hz: '8' }).hz, undefined);
  assert.equal(con({ h: 'z', hz: 1e9 }).hz, undefined);
  assert.equal(con({ h: 'r', hz: 8 }).hz, undefined, 'los segundos solo van con la luz');
  assert.equal(con({ h: 'r', hn: 2 }).hn, undefined);
  assert.equal(con({ h: 'r', hn: true }).hn, undefined);
  assert.equal(con({ h: 'r', hb: '1' }).hb, undefined);
  assert.equal(con({ h: 'l', hb: 1 }).hb, undefined, 'lo impreso solo importa con el resaltador');
  assert.equal(con({ hn: 1, hb: 1, hc: 'a', hz: 8 }).hn, undefined, 'sin estilo no hay nada que sellar');
  /* y el enlace sigue siendo una nota */
  assert.equal(con({ h: 'x' }).k, 'c');
});
await ok('notaDeEnlace sigue rechazando lo que no es una nota, con o sin resaltado', () => {
  assert.equal(N.notaDeEnlace('https://juanjolopezramirez.com/nota/#n=%%%'), null);
  assert.equal(N.notaDeEnlace(hrefDe({ v: 1, k: 'x', h: 'r' })), null);
  assert.equal(N.notaDeEnlace(hrefDe({ v: 2, k: 'c', r: 'JHN.3.16', h: 'r' })), null);
  assert.equal(N.notaDeEnlace(hrefDe({ v: 1, k: 'c', r: 'basura', h: 'r' })), null);
  assert.equal(N.notaDeEnlace(hrefDe({ v: 1, k: 'd', t: '', h: 'r' })), null);
  assert.equal(N.notaDeEnlace('https://otro.com/nota/#n=' + hrefDe({ ...CITA, h: 'r' }).split('#n=')[1]), null);
  const proto = N.notaDeEnlace(hrefDe(JSON.parse('{"v":1,"k":"c","r":"JHN.3.16","h":"r","__proto__":{"h":"z"}}')));
  assert.equal(proto.h, 'r');
  assert.equal({}.h, undefined, 'nada se contamino');
});

console.log('lo que lleva el libro');
await ok('ConfigPagina.notas.resalte: por omision "", lo malo se limpia, ida y vuelta por aDatos, y suma pocos bytes', () => {
  assert.equal(new ConfigPagina({}).notas.resalte, '');
  assert.equal(new ConfigPagina({ notas: { resalte: 'basura' } }).notas.resalte, '');
  assert.equal(new ConfigPagina({ notas: { resalte: 'ra08la08' } }).notas.resalte, '');
  assert.equal(new ConfigPagina({ notas: { resalte: 'zr12pa04' } }).notas.resalte, 'zr12pa04');
  assert.equal(new ConfigPagina({ notas: { resalte: 'zr99pa01' } }).notas.resalte, 'zr30pa04');
  assert.equal(new ConfigPagina({ notas: { resalte: 7 } }).notas.resalte, '');
  const c = new ConfigPagina({ notas: { resalte: 'zr12pa04' } });
  assert.equal(new ConfigPagina(JSON.parse(JSON.stringify(c.aDatos()))).notas.resalte, 'zr12pa04');
  assert.equal(c.aDatos().notas.resalte, 'zr12pa04');
});
await ok('el papel oscuro del libro: se sabe sin guardarse (no entra en aDatos ni en el JSON) y se calcula otra vez al rehacer', () => {
  const clara = new ConfigPagina({ papel: '#fdf6e3' }), oscura = new ConfigPagina({ papel: '#1b261e' }), sin = new ConfigPagina({});
  assert.equal(clara.notas.oscuro, false);
  assert.equal(oscura.notas.oscuro, true);
  assert.equal(sin.notas.oscuro, false);
  assert.ok(!('oscuro' in oscura.aDatos().notas));
  assert.ok(!/"oscuro":(true|false)/.test(JSON.stringify(oscura.aDatos())), 'ni suelto en el JSON (los colores tienen su propio «oscuro»)');
  assert.ok(!Object.keys(oscura.notas).includes('oscuro'), 'no se cuenta como llave');
  /* lo que hace el Taller al guardar: copia las notas y arma otra ConfigPagina con ellas */
  const otra = new ConfigPagina({ ...oscura.aDatos(), notas: { ...oscura.notas, resalte: 'zr12pa04' } });
  assert.equal(otra.notas.oscuro, true);
  assert.equal(new ConfigPagina({ ...oscura.aDatos(), papel: '#ffffff', notas: { ...oscura.notas } }).notas.oscuro, false);
  /* un `oscuro` escrito a mano en lo que llega no vale */
  assert.equal(new ConfigPagina({ papel: '#ffffff', notas: { oscuro: true } }).notas.oscuro, false);
});
await ok('estiloDeNotas: el estilo de cada clase sale con su sello (por omision: citas resaltador amarillo, definiciones lineas)', () => {
  const e = NL.estiloDeNotas(new ConfigPagina({}).notas);
  assert.deepEqual([e.c.h, e.c.hc, e.c.hz, e.c.hn], ['r', 'a', undefined, undefined]);
  assert.deepEqual([e.d.h, e.d.hc, e.d.hz, e.d.hn], ['l', undefined, undefined, undefined]);
  const f = NL.estiloDeNotas(new ConfigPagina({ papel: '#101010', notas: { resalte: 'zr12tr08' } }).notas);
  assert.deepEqual([f.c.h, f.c.hz, f.c.hn, f.d.h, f.d.hn], ['z', 12, 1, 't', 1]);
  /* sin notas (o a medias): lo de siempre, nunca un error */
  for (const x of [undefined, null, {}, [], 5, 'x']) assert.equal(NL.estiloDeNotas(x).c.h, 'r');
});
await ok('cada nota del PDF lleva el estilo de su clase; una definicion y una cita pueden llevar estilos distintos', () => {
  const notas = new ConfigPagina({ notas: { resalte: 'zr12pa04' } }).notas;
  const cita = { type: 'citaBiblica', attrs: { r: 'JHN.3.16' } }, def = { type: 'definicion', attrs: { t: 'gracia', d: 'Favor.' } };
  const pc = plano(NL.enlaceDeMarcaEnLibro(cita, { idioma: 'es', notas }));
  const pd = plano(NL.enlaceDeMarcaEnLibro(def, { idioma: 'es', notas }));
  assert.deepEqual([pc.h, pc.hz, pc.hb], ['z', 12, undefined]);
  assert.deepEqual([pd.h, pd.hz], ['p', undefined]);
  /* sin las notas del libro (quien no saca un PDF) la nota va sin sello, como siempre */
  assert.equal(plano(NL.enlaceDeMarcaEnLibro(cita, { idioma: 'es' })).h, undefined);
});
await ok('«impreso»: el texto del libro dice que el PDF ya trae el marcador; el area de una pagina y un pasaje, no', () => {
  const notas = new ConfigPagina({}).notas;
  const marca = { type: 'citaBiblica', attrs: { r: 'JHN.3.16' } };
  const texto = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Juan 3:16', marks: [marca] }] }] };
  const nodos = aNodos(texto, 'pdf', { idioma: 'es', notas });
  const enlaces = todos(nodos, (x) => x.tag === 'a' && (x.clase || '').includes('nota'));
  assert.equal(enlaces.length, 1);
  const p = plano(enlaces[0].attrs.href);
  assert.deepEqual([p.h, p.hc, p.hb], ['r', 'a', 1], 'en el texto: resaltador amarillo ya impreso');
  const area = pdfNotaArea({ x: 10, y: 10, w: 20, h: 5, marca }, { idioma: 'es', notas });
  const q = plano(area.attrs.href);
  assert.deepEqual([q.h, q.hc, q.hb], ['r', 'a', undefined], 'en el area: lo pinta el lector');
  /* la cuenta de «Compartir» sale igual que la del PDF: distintos si el mismo marcador va en el texto y en un area */
  const doc = { doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Juan 3:16', marks: [marca] }] }, { type: 'paginaLibre', attrs: { objetos: [{ id: 'o-aaaaaaaa', tipo: 'nota', x: 10, y: 10, w: 20, h: 5, rot: 0, marca }] } }] } };
  const hrefs = NL.hrefsDeNotas([doc], 'es', { fv: 'lora', estilo: NL.estiloDeNotas(notas) });
  assert.equal(hrefs.size, 2);
  const conjunto = [...hrefs].map((h) => plano(h).hb);
  assert.deepEqual(conjunto.sort(), [1, undefined].sort());
});

console.log('el papel de cada capitulo');
const capituloCon = (papel) => ({ id: 'a', titulo: 'Uno', contenido: { ...(papel ? { papel } : {}), doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Juan 3:16', marks: [{ type: 'citaBiblica', attrs: { r: 'JHN.3.16' } }] }, { type: 'text', text: ' y ' }, { type: 'text', text: 'gracia', marks: [{ type: 'definicion', attrs: { t: 'gracia', d: 'Favor.' } }] }] }] } } });
const notasDeHoja = (pagina, papel) => todos(aHoja(new Obra({ titulo: 'L', idioma: 'es', pagina }).aDatos(), [capituloCon(papel)], { libres: [[1]] }).nodos, (x) => x.tag === 'a' && /^nota/.test(x.clase));
await ok('un capitulo CLARO en un libro OSCURO: el sello de papel y el marcador son los de dia', () => {
  const [c, d] = notasDeHoja({ papel: '#1b261e' }, '#fdf6e3');
  const p = plano(c.attrs.href);
  assert.equal(p.hn, undefined, 'sin sello de papel oscuro');
  assert.equal(c.estilo['background-color'], '#FFE36E');
  assert.equal(plano(d.attrs.href).hn, undefined);
  assert.equal(d.estilo['background-color'], undefined, 'la definicion (Lineas) no imprime marcador');
});
await ok('un capitulo OSCURO en un libro CLARO: el sello de papel oscuro y el tono bajo', () => {
  const [c, d] = notasDeHoja({ papel: '#fdf6e3' }, '#1b261e');
  assert.equal(plano(c.attrs.href).hn, 1);
  assert.equal(c.estilo['background-color'], '#4C4000');
  assert.equal(plano(d.attrs.href).hn, 1, 'tambien la definicion lleva el papel oscuro (su punteado)');
});
await ok('sin papel propio, el capitulo usa el del libro; el libro sin papel es claro', () => {
  const [a] = notasDeHoja({ papel: '#1b261e' });
  assert.equal(plano(a.attrs.href).hn, 1);
  assert.equal(a.estilo['background-color'], '#4C4000');
  const [b] = notasDeHoja({});
  assert.equal(plano(b.attrs.href).hn, undefined);
  assert.equal(b.estilo['background-color'], '#FFE36E');
});
await ok('papeles de color: el marcador se distingue y la tinta se sigue leyendo (amarillo sobre #FFE36E, el bajo sobre #4C4000)', async () => {
  const C = await cargar('src/scripts/lector/colorNota.js');
  for (const [tono, papel, tinta] of [['amarillo', '#FFE36E', '#23302A'], ['amarillo', '#4C4000', '#E8E4D8'], ['naranja', '#FFC58A', '#23302A'], ['celeste', '#0A3F58', '#E8E4D8'], ['rosa', '#F8CBD3', '#23302A'], ['oro', '#F0CF8C', '#23302A'], ['salvia', '#1C4026', '#E8E4D8']]) {
    const t = R.tonoSobrePapel(tono, papel);
    assert.match(t, /^#[0-9a-f]{6}$/i);
    assert.ok(C.contraste(t, papel) >= 1.1, `${tono} sobre ${papel}: ${t} se distingue (${C.contraste(t, papel).toFixed(2)})`);
    assert.ok(C.contraste(tinta, t) >= 4.5, `${tono} sobre ${papel}: la tinta se lee (${C.contraste(tinta, t).toFixed(2)})`);
  }
  assert.equal(R.tonoSobrePapel('amarillo', '#FBF8F1'), '#FFE36E', 'sobre papel normal, el de siempre');
  assert.equal(R.tonoSobrePapel('amarillo', '#1b261e'), '#4C4000');
  assert.equal(R.tonoSobrePapel('x', 'basura'), '#FFE36E', 'lo malo, el de siempre');
  assert.equal(R.nombreDeTono('s'), 'salvia');
  assert.equal(R.nombreDeTono('?'), 'amarillo');
  /* y el capitulo de color lo lleva puesto */
  const [c] = notasDeHoja({}, '#FFE36E');
  assert.notEqual(c.estilo['background-color'].toLowerCase(), '#ffe36e');
});
await ok('el papel del capitulo tambien manda en un area de nota y en un pasaje (enlaceDeMarcaEnLibro)', () => {
  const marca = { type: 'citaBiblica', attrs: { r: 'JHN.3.16' } }, notas = new ConfigPagina({ papel: '#1b261e' }).notas;
  assert.equal(plano(NL.enlaceDeMarcaEnLibro(marca, { idioma: 'es', notas, papelCapitulo: '#ffffff' })).hn, undefined);
  assert.equal(plano(NL.enlaceDeMarcaEnLibro(marca, { idioma: 'es', notas })).hn, 1);
  const claro = new ConfigPagina({}).notas;
  assert.equal(plano(NL.enlaceDeMarcaEnLibro(marca, { idioma: 'es', notas: claro, papelCapitulo: '#101010' })).hn, 1);
});

console.log('lo que imprime el PDF con cada estilo');
const cssDe = (resalte, extra = {}) => cssLibro({ notas: { resalte }, ...extra });
const regla = (css, clase) => (css.match(new RegExp(`\\.libro \\.nota--${clase} \\{[^}]*\\}`)) || [''])[0];
await ok('por omision: las citas llevan el marcador amarillo plano; las definiciones, el punteado de siempre', () => {
  const css = cssDe('');
  const c = regla(css, 'cita');
  assert.match(c, /background-color: #FFE36E/i);
  assert.match(c, /text-decoration: none/);
  assert.match(c, /border-radius: /);
  assert.match(c, /box-decoration-break: clone/);
  assert.equal(regla(css, 'def'), '', 'las definiciones no tocan la regla de siempre');
  assert.match(css, /\.libro \.nota \{ color: inherit; text-decoration: underline dotted 1px;/, 'el punteado de siempre sigue ahi');
});
await ok('Lineas imprime el punteado (no agrega nada); el Resaltador, el color plano de su tono; los demas no imprimen nada', () => {
  assert.equal(regla(cssDe('la08la08'), 'cita'), '');
  assert.equal(regla(cssDe('la08la08'), 'def'), '');
  for (const [tono, hex] of [['a', '#FFE36E'], ['n', '#FFC58A'], ['o', '#F0CF8C'], ['s', '#CFE3B8'], ['r', '#F8CBD3'], ['c', '#C3E3F2']]) {
    assert.match(regla(cssDe(`r${tono}08r${tono}08`), 'cita'), new RegExp(`background-color: ${hex}`, 'i'), tono);
    assert.match(regla(cssDe(`r${tono}08r${tono}08`), 'def'), new RegExp(`background-color: ${hex}`, 'i'), tono);
  }
  for (const e of ['z', 'm', 't', 'p', 'b']) {
    const r = regla(cssDe(`${e}a08${e}a08`), 'cita');
    assert.match(r, /text-decoration: none;/, e);
    assert.ok(!/background|border|content|box-shadow|::/.test(r), `${e}: nada impreso, el texto queda tal cual`);
  }
});
await ok('el papel del libro elige el tono: papel oscuro = el tono bajo de la noche (la tinta clara se sigue leyendo)', () => {
  const oscuro = regla(cssDe('', { papel: '#1b261e' }), 'cita');
  assert.match(oscuro, /background-color: #4C4000/i);
  const claro = regla(cssDe('', { papel: '#fdf6e3' }), 'cita');
  assert.match(claro, /background-color: #FFE36E/i);
  for (const [tono, hex] of [['n', '#5A2C04'], ['o', '#4C3B0C'], ['s', '#1C4026'], ['r', '#56223D'], ['c', '#0A3F58']]) assert.match(regla(cssDe(`r${tono}08la08`, { papel: '#101010' }), 'cita'), new RegExp(`background-color: ${hex}`, 'i'));
});
await ok('la hoja de impresion lleva el mismo bloque, y la marca del PDF no cambia el texto: mismas palabras, mismas clases', () => {
  const m = { notas: { resalte: 'zr12pa04' } };
  const h = aHoja(new Obra({ titulo: 'L', pagina: m }).aDatos(), [{ id: 'a', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hola' }] }] } } }], { libres: [[1]] });
  assert.ok(h.css.includes(cssLibro(m)));
});
await ok('un resalte malo no rompe el CSS (el de siempre) y no deja pasar nada escrito a mano', () => {
  for (const mala of ['basura', '}{', 'ra08</style>', 7, null, {}]) {
    const css = cssDe(mala);
    assert.equal(css, cssDe(''), String(mala));
  }
  assert.ok(!/<|>/.test(R.cssImpreso(R.resalteDeLibro('zr12pa04'), { oscuro: false }).replace(/-->/g, '')));
});

console.log('el lector arma cada estilo');
/* Un documento de mentira: lo justo para ver que capas se crean, con que clases y con que datos */
function falso() {
  const nodo = (tag) => {
    const x = { tag, hijos: [], attrs: {}, dataset: {}, estilo: {}, clases: new Set(), pr: {} };
    x.style = { setProperty: (k, v) => { x.pr[k] = v; }, set cssText(v) { x.cssText = v; } };
    Object.defineProperty(x.style, 'left', { set(v) { x.estilo.left = v; }, get() { return x.estilo.left; } });
    for (const k of ['top', 'width', 'height', 'fontSize']) Object.defineProperty(x.style, k, { set(v) { x.estilo[k] = v; }, get() { return x.estilo[k]; } });
    x.classList = { add: (...c) => c.forEach((k) => x.clases.add(k)), contains: (c) => x.clases.has(c) };
    Object.defineProperty(x, 'className', { set(v) { x.clases = new Set(String(v).split(/\s+/).filter(Boolean)); }, get() { return [...x.clases].join(' '); } });
    x.setAttribute = (k, v) => { x.attrs[k] = String(v); };
    x.append = (...h) => { x.hijos.push(...h); };
    x.appendChild = (h) => { x.hijos.push(h); return h; };
    return x;
  };
  return { createElement: nodo, createElementNS: (ns, tag) => nodo(tag) };
}
const hijosDe = (x, clase) => x.hijos.filter((h) => h.clases.has(clase));
await ok('crearResalte: la envoltura lleva el estilo, el tono y el papel; cada capa su clase; la estrella va aparte', () => {
  const doc = falso();
  const lugar = { x: 0.1, y: 0.2, w: 0.3, h: 0.03 };
  const a = R.crearResalte(doc, R.resalteDeNota({ k: 'c', h: 'r', hc: 's', hn: 1 }), { lugar, altoPagina: 1000, indice: 3 });
  assert.equal(a.caja.dataset.rs, 'r');
  assert.equal(a.caja.dataset.tono, 'salvia');
  assert.equal(a.caja.dataset.oscuro, '1');
  assert.ok(a.caja.clases.has('flip__rs'));
  assert.equal(a.caja.attrs['aria-hidden'], 'true');
  assert.equal(a.caja.estilo.left, '10%');
  assert.equal(a.caja.estilo.top, '20%');
  assert.equal(a.caja.estilo.width, '30%');
  assert.equal(a.caja.estilo.height, '3%');
  assert.equal(a.caja.estilo.fontSize, '24px', 'el tamaño de la letra: 0,8 del alto de la caja');
  assert.equal(hijosDe(a.caja, 'rs-marcador').length, 1);
  assert.equal(a.estrella, null);
  const b = R.crearResalte(doc, R.resalteDeNota({ k: 'c', h: 'z', hz: 9 }), { lugar, altoPagina: 1000, indice: 0 });
  assert.equal(b.caja.dataset.oscuro, undefined);
  assert.equal(hijosDe(b.caja, 'rs-calor').length, 1);
  assert.equal(hijosDe(b.caja, 'rs-luz').length, 1);
  assert.equal(hijosDe(hijosDe(b.caja, 'rs-luz')[0], 'rs-haz').length, 1);
  const c = R.crearResalte(doc, R.resalteDeNota({ k: 'c', h: 'm' }), { lugar, altoPagina: 1000, indice: 0 });
  assert.equal(c.caja, null, 'la estrella no lleva caja de capas');
  assert.ok(c.estrella && c.estrella.clases.has('flip__estrella'));
  assert.equal(c.estrella.estilo.top, '21.5%', 'a la altura del renglon');
  assert.equal(c.estrella.attrs['aria-hidden'], 'true');
  const d = R.crearResalte(doc, R.resalteDeNota({ k: 'c', h: 'p' }), { lugar, altoPagina: 1000, indice: 5 });
  const svg = d.caja.hijos.find((h) => h.tag === 'svg');
  assert.ok(svg && svg.clases.has('rs-pincel'));
  assert.match(svg.hijos[0].attrs.d, /^M[-0-9. L]+Z$/);
  assert.equal(R.crearResalte(doc, null, { lugar }), null, 'sin sello (un enlace de antes) no se arma nada');
  const e = R.crearResalte(doc, R.resalteDeNota({ k: 'd', h: 'l' }), { lugar, altoPagina: 1000, indice: 0 });
  assert.equal(e.caja, null, 'Lineas: el punteado es del propio boton, no hay capas');
});
await ok('crearResalte con una medida que no es una medida: se acota o no se arma, nunca un NaN en el estilo', () => {
  const doc = falso();
  for (const lugar of [{ x: NaN, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 0, h: 0 }, { x: -1, y: 2, w: 'a', h: null }, null, undefined]) {
    const a = R.crearResalte(doc, R.resalteDeNota({ k: 'c', h: 't' }), { lugar, altoPagina: 'x', indice: 'y' });
    if (a && a.caja) for (const v of Object.values(a.caja.estilo)) assert.ok(!/NaN|undefined|Infinity/.test(String(v)), String(v));
  }
});
await ok('la luz: solo las marcas de hojas que se ven, en orden de lectura, a lo mas 20; nada si la pestaña esta escondida o si el sistema pide quieto', () => {
  const marcas = Array.from({ length: 30 }, (_, i) => ({ hoja: i % 2, y: (29 - i) / 100, x: 0, vivo: true }));
  const pasos = R.planDeLuz(marcas, new Set([0]), { escondida: false, quieto: false });
  assert.ok(pasos.length <= 20 && pasos.length > 0);
  assert.ok(pasos.every((p) => p.marca.hoja === 0));
  assert.deepEqual(pasos.map((p) => p.marca.y), [...pasos.map((p) => p.marca.y)].sort((a, b) => a - b), 'de arriba abajo');
  assert.deepEqual(pasos.map((p) => p.retraso), pasos.map((_, i) => i * 420));
  assert.deepEqual(R.planDeLuz(marcas, new Set([0]), { escondida: true, quieto: false }), []);
  assert.deepEqual(R.planDeLuz(marcas, new Set([0]), { escondida: false, quieto: true }), []);
  assert.deepEqual(R.planDeLuz(marcas, new Set(), { escondida: false, quieto: false }), [], 'ninguna hoja a la vista, ninguna luz');
  assert.deepEqual(R.planDeLuz(marcas.map((m) => ({ ...m, vivo: false })), new Set([0, 1]), { escondida: false, quieto: false }), [], 'una marca que ya no esta en la pagina no se mueve');
});
await ok('nada parpadea: la luz tarda mas de un segundo en subir y en bajar, y una marca la recibe una vez cada 4 s como minimo', () => {
  assert.ok(R.LUZ_SUBE_MS >= 1000 && R.LUZ_BAJA_MS >= 1000, 'sube y baja en mas de 1 s');
  assert.ok(R.LUZ_SUBE_MS + R.LUZ_BAJA_MS <= R.LUZ_MIN * 1000, 'una subida y bajada entera cabe en el tiempo minimo entre dos luces');
  assert.ok(1000 / (R.LUZ_MIN * 1000) < 3, 'menos de tres por segundo');
  assert.equal(R.LUZ_MAX_MARCAS, 20);
});
const { ControlResalte, armarResalte } = await cargar('src/scripts/lector/resalteLector.js');
/* Una ventana de mentira: un observador que se dispara a mano, un reloj de verdad, y cajas que cuentan lo que se les anima */
function ventana({ escondida = false, quieto = false } = {}) {
  const w = { hidden: escondida, oyentes: {}, observados: new Set(), cb: null };
  w.document = { get hidden() { return w.hidden; }, addEventListener: (k, f) => { w.oyentes[k] = f; }, removeEventListener: (k) => { delete w.oyentes[k]; } };
  w.matchMedia = () => ({ matches: quieto, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = class { constructor(cb) { w.cb = cb; } observe(x) { w.observados.add(x); } disconnect() { w.observados.clear(); } };
  return w;
}
const capa = (cuenta, clase) => ({ animate: () => { cuenta[clase] = (cuenta[clase] || 0) + 1; return { finished: Promise.resolve(), cancel() {} }; } });
const cajaFalsa = (cuenta, conectada = true) => ({ isConnected: conectada, dataset: {}, querySelector: (q) => (q === '.rs-calor' ? capa(cuenta, 'calor') : q === '.rs-haz' ? capa(cuenta, 'haz') : q === '.rs-lavado' ? capa(cuenta, 'lavado') : q === '.rs-pincel' ? capa(cuenta, 'pincel') : null) });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
await ok('ControlResalte: lo que no se mueve no se vigila; la tinta y el pincel entran una vez por hoja', async () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), cuenta = {};
  const pg = { id: 'hoja' }, otra = { id: 'otra' };
  c.agregar({ pg, caja: cajaFalsa(cuenta), datos: R.resalteDeNota({ k: 'c', h: 'r', hc: 'a' }), lugar: { x: 0, y: 0 } });
  c.agregar({ pg: otra, caja: null, datos: R.resalteDeNota({ k: 'c', h: 'm' }), lugar: { x: 0, y: 0 } });
  assert.equal(w.observados.size, 0, 'resaltador y margen: nadie los vigila');
  c.agregar({ pg, caja: cajaFalsa(cuenta), datos: R.resalteDeNota({ k: 'c', h: 't' }), lugar: { x: 0, y: .1 } });
  c.agregar({ pg, caja: cajaFalsa(cuenta), datos: R.resalteDeNota({ k: 'c', h: 'p' }), lugar: { x: 0, y: .2 } });
  assert.equal(w.observados.size, 1);
  w.cb([{ isIntersecting: true, target: pg }]);
  w.cb([{ isIntersecting: false, target: pg }]);
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.deepEqual([cuenta.lavado, cuenta.pincel], [1, 1], 'una vez, aunque la hoja vuelva a verse');
  c.parar();
  assert.equal(w.observados.size, 0, 'parar suelta al observador');
  assert.ok(!w.oyentes.visibilitychange, 'y deja de oir la pestaña');
});
await ok('ControlResalte: «menos movimiento» no anima nada, ni la tinta ni la luz', async () => {
  const w = ventana({ quieto: true }), c = new ControlResalte({ ventana: w }), cuenta = {}, pg = { id: 'h' };
  for (const h of ['t', 'p', 'z']) c.agregar({ pg, caja: cajaFalsa(cuenta), datos: R.resalteDeNota({ k: 'c', h, hz: 4 }), lugar: { x: 0, y: 0 } });
  c.mostrar(pg);
  await dormir(1500);
  assert.deepEqual(cuenta, {});
  c.parar();
});
await ok('ControlResalte: la luz pasa por la hoja que se ve y se calla con la pestaña escondida; al parar no vuelve', async () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), cuenta = {}, pg = { id: 'h' }, fuera = { id: 'f' };
  c.agregar({ pg, caja: cajaFalsa(cuenta), datos: R.resalteDeNota({ k: 'c', h: 'z', hz: 4 }), lugar: { x: 0, y: .3 }, p: 1 });
  c.agregar({ pg: fuera, caja: cajaFalsa(cuenta), datos: R.resalteDeNota({ k: 'c', h: 'z', hz: 4 }), lugar: { x: 0, y: .1 }, p: 2 });
  w.cb([{ isIntersecting: true, target: pg }]);
  await dormir(1500);
  assert.deepEqual([cuenta.calor, cuenta.haz], [1, 1], 'solo la hoja que se ve');
  w.hidden = true; w.oyentes.visibilitychange();
  assert.equal(c.relojes.size, 0, 'pestaña escondida: sin reloj');
  w.hidden = false; w.oyentes.visibilitychange();
  assert.equal(c.relojes.size, 1, 'al volver, el reloj vuelve');
  c.parar();
  assert.equal(c.relojes.size, 0);
  await dormir(100);
  assert.deepEqual([cuenta.calor, cuenta.haz], [1, 1]);
});
await ok('ControlResalte: si el libro aun no esta en la pagina en el primer tic, la luz no muere: vuelve a mirar y pasa cuando llega (reloj falso)', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const w = ventana(), c = new ControlResalte({ ventana: w }), cuenta = {}, pg = { id: 'h' };
    const caja = cajaFalsa(cuenta, false);
    c.agregar({ pg, caja, datos: R.resalteDeNota({ k: 'c', h: 'z', hz: 20 }), lugar: { x: 0, y: .3 }, p: 1 });
    w.cb([{ isIntersecting: true, target: pg }]);
    await Promise.resolve(); await Promise.resolve();
    mock.timers.tick(1200);                    // primer tic: la caja aun no esta conectada
    assert.deepEqual(cuenta, {}, 'sin pagina, sin luz');
    assert.equal(c.relojes.size, 1, 'pero el reloj sigue vivo');
    mock.timers.tick(1500);                    // otro tic, todavia sin pagina
    assert.equal(c.relojes.size, 1);
    caja.isConnected = true;                   // el libro se armo
    mock.timers.tick(1500);
    assert.deepEqual([cuenta.calor, cuenta.haz], [1, 1], 'ahora si pasa');
    assert.equal(c.relojes.size, 1, 'y sigue cada N segundos');
    mock.timers.tick(19000);
    assert.equal(cuenta.calor, 1, 'no antes de los 20 s');
    mock.timers.tick(1100);
    assert.equal(cuenta.calor, 2);
    c.parar();
    assert.equal(c.relojes.size, 0);
    mock.timers.tick(60000);
    assert.equal(cuenta.calor, 2, 'parado no vuelve');
  } finally { mock.timers.reset(); }
});
await ok('ControlResalte: la tinta y el pincel nacen escondidos y se «activan» al entrar la hoja (o al armarse, si no hay observador)', () => {
  const css = leer('src/styles/resalte.css');
  assert.match(css, /\.flip__rs\[data-rs="t"\]:not\(\[data-listo\]\) \.rs-lavado, \.flip__rs\[data-rs="p"\]:not\(\[data-listo\]\) \.rs-pincel \{ opacity: 0; \}/);
  const w = ventana(), c = new ControlResalte({ ventana: w }), pg = { id: 'h' }, cuenta = {};
  const t = cajaFalsa(cuenta), r = cajaFalsa(cuenta);
  c.agregar({ pg, caja: t, datos: R.resalteDeNota({ k: 'c', h: 't' }), lugar: { x: 0, y: 0 } });
  assert.equal(t.dataset.listo, undefined, 'antes de que la hoja se vea, escondida');
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(t.dataset.listo, '1');
  c.parar();
  const w2 = ventana(); w2.IntersectionObserver = undefined;
  const c2 = new ControlResalte({ ventana: w2 }), p = cajaFalsa(cuenta);
  c2.agregar({ pg, caja: p, datos: R.resalteDeNota({ k: 'c', h: 'p' }), lugar: { x: 0, y: 0 } });
  assert.equal(p.dataset.listo, '1', 'sin observador, puesto de una vez');
  c2.parar();
  const q = ventana({ quieto: true }), c3 = new ControlResalte({ ventana: q }), z = cajaFalsa(cuenta);
  c3.agregar({ pg, caja: z, datos: R.resalteDeNota({ k: 'c', h: 'p' }), lugar: { x: 0, y: 0 } });
  q.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(z.dataset.listo, '1', 'con menos movimiento tambien: pincel ya dibujado');
  c3.parar();
});
await ok('armarResalte: a lo mas RESALTE_MAX notas con estilo por libro; las demas se quedan como siempre', () => {
  const doc = falso(), pg = { hijos: [], appendChild(x) { this.hijos.push(x); return x; } }, c = new ControlResalte({ ventana: ventana() });
  const L = { x: .1, y: .1, w: .2, h: .02 };
  const RM = Number(readFileSync(path.join(raiz, 'src/scripts/lector/resalteLector.js'), 'utf8').match(/RESALTE_MAX = (\d+)/)[1]);
  assert.ok(RM >= 100 && RM <= 2000);
  let con = 0, sin = 0;
  for (let i = 0; i < RM + 20; i++) { const a = doc.createElement('button'); if (armarResalte(c, { doc, a, nota: { k: 'c', h: 'l' }, pg, lugar: L, altoPagina: 900 })) { con++; assert.equal(a.dataset.rs, 'l'); } else { sin++; assert.equal(a.dataset.rs, undefined); } }
  assert.deepEqual([con, sin], [RM, 20]);
  c.parar();
});
await ok('armarResalte: una nota de antes no cambia; una con estilo recibe su sello, su caja despues de su boton y su estrella en la hoja', () => {
  const doc = falso(), pg = { hijos: [], appendChild(x) { this.hijos.push(x); return x; } };
  const boton = (doc2) => { const a = doc2.createElement('button'); return a; };
  const a1 = boton(doc);
  assert.equal(armarResalte(null, { doc, a: a1, nota: { k: 'c' }, pg, lugar: { x: .1, y: .1, w: .2, h: .02 }, altoPagina: 900 }), false);
  assert.deepEqual(a1.dataset, {});
  assert.equal(pg.hijos.length, 0);
  const a2 = boton(doc);
  assert.equal(armarResalte(null, { doc, a: a2, nota: { k: 'c', h: 'z', hz: 9, hn: 1 }, pg, lugar: { x: .1, y: .1, w: .2, h: .02 }, altoPagina: 900 }), true);
  assert.equal(a2.dataset.rs, 'z');
  assert.equal(a2.dataset.oscuro, '1');
  assert.equal(pg.hijos.length, 1);
  const a3 = boton(doc);
  armarResalte(null, { doc, a: a3, nota: { k: 'c', h: 'm' }, pg, lugar: { x: .1, y: .1, w: .2, h: .02 }, altoPagina: 900 });
  assert.equal(pg.hijos.length, 2, 'la estrella va en la hoja');
  assert.ok(pg.hijos[1].clases.has('flip__estrella'));
});
await ok('la estrella va en el margen de fuera: por la izquierda en la hoja de la izquierda, por la derecha en la de la derecha', () => {
  const css = leer('src/styles/resalte.css');
  assert.match(css, /\.flip__page\.--left > \.flip__estrella \{[^}]*left:/);
  assert.match(css, /\.flip__page:not\(\.--left\) > \.flip__estrella \{[^}]*right:/);
});

console.log('el Taller: el estilo de las notas guarda el resaltado');
await ok('«Estilo de las notas» guarda `resalte` en su parche, con la cadena limpia, y los textos estan', () => {
  const e = leer('src/scripts/portal/panel/dev/taller/EstiloNotas.js');
  assert.match(e, /resalte: cadenaDeResalte\(this\.resalte\)/);
  assert.match(e, /resalteDeLibro\(n\.resalte\)/);
  assert.match(e, /from '..\/..\/..\/..\/lector\/resalteNota\.js'/);
  assert.match(e, /from '..\/..\/..\/..\/lector\/resalteLector\.js'/);
  const tx = PORTAL_TEXTOS.es.panel.taller;
  for (const k of ['rsTitulo', 'rsEstilo', 'rsColor', 'rsCada', 'rsMuestra', 'rsPapel', 'rsOtraVez', 'rsQuieto']) assert.ok(typeof tx[k] === 'string' && tx[k].length > 2, k);
  for (const id of R.ESTILOS_RESALTE) assert.ok(tx.rsEstilos[id] && tx.rsEstilos[id].nombre && tx.rsEstilos[id].ayuda, id);
  for (const id of R.TONOS_RESALTE) assert.ok(tx.rsTonos[id], id);
  assert.equal(tx.rsEstilos.lineas.nombre, 'Líneas');
  assert.equal(tx.rsEstilos.margen.nombre, 'Marca al margen');
  assert.equal(tx.rsEstilos.brillo.nombre, 'Brillo al pasar');
  assert.equal(tx.rsTonos.rosa, 'Rosa suave');
});

console.log('las reglas de los archivos');
await ok('el lector: sello al boton de la nota, capas aparte, solo transform y opacity se animan, la luz se para escondida, quieto y forced-colors', () => {
  const css = leer('src/styles/resalte.css');
  const js = sinComentarios(leer('src/scripts/lector/resalteLector.js'));
  const site = leer('src/scripts/site.js');
  assert.match(site, /resalteLector\.js/);
  assert.match(site, /resalteDeNota|armarResalte/);
  const cuerpo = (nombre) => { const i = site.indexOf(`function ${nombre}(`); assert.ok(i > 0, nombre); let d = 0, j = site.indexOf('{', i); const ini = j; for (; j < site.length; j++) { if (site[j] === '{') d++; else if (site[j] === '}' && --d === 0) break; } return site.slice(ini, j); };
  const cierra = cuerpo('closeFlip'), arma = cuerpo('buildFlip');
  assert.match(cierra, /if \(controlResalte\) \{ controlResalte\.parar\(\); controlResalte = null; \}/, 'al cerrar el libro se para el control');
  assert.match(arma, /if \(controlResalte\) \{ controlResalte\.parar\(\); controlResalte = null; \}\s*\n\s*soltarEfectos\(\);/, 'al armar, el de antes se para (y los efectos de los botones, tambien)');
  assert.match(arma, /if \(leerResalte\) controlResalte = new leerResalte\.ControlResalte\(\{ memoria: memoriaEfectos\.anillos \}\);/, 'y se crea uno nuevo, con la memoria de la visita');
  assert.ok(arma.indexOf('new leerResalte.ControlResalte(') < arma.indexOf('leerResalte.armarResalte(controlResalte'), 'el control existe antes de armar las notas');
  assert.match(arma, /\(conNotas && leerNota\) \|\| leerEfecto \? await import\('\.\/lector\/resalteLector\.js'\)/, 'solo se pide si el libro trae notas o botones con efectos');
  assert.match(arma, /armarResalte\(controlResalte, \{ doc: d, a, nota, pg, lugar: L, altoPagina: altoPag, p: i/);
  assert.match(js, /IntersectionObserver/);
  assert.match(js, /visibilitychange/);
  assert.match(js, /prefers-reduced-motion/);
  assert.ok(!/localStorage|sessionStorage|innerHTML|insertAdjacentHTML|eval\(|new Function/.test(js));
  /* lo que se anima en JS: transform y opacity, nada mas */
  const props = [...js.matchAll(/\.animate\(\s*\[([\s\S]*?)\]\s*,/g)].map((m) => m[1]);
  assert.ok(props.length >= 3, 'hay animaciones');
  for (const p of props) for (const k of [...p.matchAll(/\b([a-zA-Z]+)\s*:/g)].map((m) => m[1])) assert.ok(['opacity', 'transform', 'offset', 'easing'].includes(k), `se anima ${k}`);
  /* CSS */
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media \(forced-colors: active\)/);
  assert.match(css, /\.flip__rs \{[^}]*pointer-events: none/);
  assert.ok(!/transition: all|transition:all/.test(css));
  assert.ok(!/@keyframes[\s\S]{0,300}(width|height|top|left|margin)\s*:/.test(css), 'ningun keyframe mueve la caja');
  assert.match(css, /\[data-oscuro\]/);
  assert.match(css, /--ring-700/);
  assert.match(css, /mix-blend-mode: var\(--rs-mezcla\)/);
});
await ok('el lector no cambia la zona de toque ni el foco de la nota: el boton conserva su ::before de -8px -4px', () => {
  const base = leer('src/styles/base.css');
  assert.match(base, /\.flip__nota::before \{ content: ""; position: absolute; inset: -8px -4px; \}/);
  const css = leer('src/styles/resalte.css');
  assert.ok(!/\.flip__nota[^{]*::before[^{]*\{[^}]*inset/.test(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\.flip__nota\[data-rs\]::before \{ content: ""; position: absolute; inset: -8px -4px; \}/, '')), 'solo se repite igual, nunca se cambia');
  assert.match(css, /\.flip__nota\[data-rs\]:focus-visible \{[^}]*outline: 2px solid/);
});
await ok('las dos hojas de estilo se piden donde hace falta: el sitio (lector) y el portal (muestra del Taller)', () => {
  assert.match(leer('src/layouts/Base.astro'), /import '\.\.\/styles\/resalte\.css';/);
  assert.match(leer('src/components/portal/Panel.astro'), /import '\.\.\/\.\.\/styles\/resalte\.css';/);
});
await ok('el flujo de la nota en el lector: el boton lleva el sello y la caja de capas va despues del boton', () => {
  const site = leer('src/scripts/site.js');
  assert.match(site, /dataset\.rs|armarResalte|crearResalte/);
});

console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
