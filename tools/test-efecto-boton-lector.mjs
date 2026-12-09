/* PRUEBAS DE LOS EFECTOS DE LOS BOTONES EN EL LECTOR, etapa E2 (pendientes/efectos-botones/plan-2026-12-08.md). Sin navegador:

     node tools/test-efecto-boton-lector.mjs

   Prueban, con un documento de mentira: el nombre de cada boton para quien no ve, lo que lee el lector de cada enlace (un boton de
   antes no recibe nada), los colores segun el papel de la hoja (contraste), la zona de toque de 24 px sin chocar con otros enlaces,
   donde cae la instruccion (al lado, en dos renglones, del otro lado, y solo al final debajo), la forma de los anillos, como se
   arma cada boton (capas, clases, sin HTML escrito, instruccion que se va y respuesta), el reloj comun con las notas
   (ControlResalte: anillos una vez por boton y por visita, en orden de lectura, ninguno con «menos movimiento» ni con la
   pestaña escondida, y se callan si se toca la hoja) y las reglas de los archivos (CSS, textos es/en, importaciones). Codigo 1 si algo falla.
   Lo que solo se ve en un navegador (la forma, el color, que no tape el texto) lo mira tools/mesa-efectos-lector.mjs. */
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => readFileSync(path.join(raiz, ruta), 'utf8');
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const E = await cargar('src/scripts/lector/efectoBoton.js');
const L = await cargar('src/scripts/lector/efectoBotonLector.js');
const B = await cargar('src/scripts/lector/botonEnPdf.js');
const { ControlResalte } = await cargar('src/scripts/lector/resalteLector.js');
const { UI } = await cargar('src/i18n/ui.js');

let n = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};

/* Los textos del lector, como los da site.js (tl): es y en de verdad */
const tlDe = (lang) => (k) => (UI[lang] && UI[lang]['lector.' + k]) || UI.en['lector.' + k] || k;
const es = tlDe('es'), en = tlDe('en');

/* ---------- Un documento de mentira ---------- */
function falso() {
  const nodo = (tag) => {
    const x = { tag, hijos: [], attrs: {}, dataset: {}, oyentes: {}, clases: new Set(), estilo: {}, pr: {}, padre: null, medida: { ancho: 120, alto: 14 }, quitado: false, clicks: 0 };
    x.style = new Proxy({ setProperty: (k, v) => { x.pr[k] = String(v); }, removeProperty: (k) => { delete x.pr[k]; } }, {
      set(o, k, v) { x.estilo[k] = v; return true; },
      get(o, k) { return k in o ? o[k] : x.estilo[k]; }
    });
    x.classList = { add: (...c) => c.forEach((k) => x.clases.add(k)), remove: (...c) => c.forEach((k) => x.clases.delete(k)), contains: (c) => x.clases.has(c) };
    Object.defineProperty(x, 'className', { set(v) { x.clases = new Set(String(v).split(/\s+/).filter(Boolean)); }, get() { return [...x.clases].join(' '); } });
    let texto = '';
    Object.defineProperty(x, 'textContent', { set(v) { texto = String(v); x.hijos = []; }, get() { return x.hijos.length ? x.hijos.map((h) => h.textContent).join('') : texto; } });
    x.setAttribute = (k, v) => { x.attrs[k] = String(v); if (k === 'class') x.clases = new Set(String(v).split(/\s+/).filter(Boolean)); };
    x.getAttribute = (k) => (k in x.attrs ? x.attrs[k] : null);
    x.removeAttribute = (k) => { delete x.attrs[k]; };
    x.hasAttribute = (k) => k in x.attrs;
    const sube = (h) => { if (h && typeof h === 'object') h.padre = x; return h; };
    x.append = (...h) => { h.forEach((y) => x.hijos.push(sube(y))); };
    x.appendChild = (h) => { x.hijos.push(sube(h)); return h; };
    x.remove = () => { x.quitado = true; if (x.padre) x.padre.hijos = x.padre.hijos.filter((y) => y !== x); x.padre = null; };
    Object.defineProperty(x, 'isConnected', { get() { return !x.quitado && !!x.padre; } });
    Object.defineProperty(x, 'offsetWidth', { get() { return x.medida.ancho; } });
    Object.defineProperty(x, 'scrollWidth', { get() { return x.medida.ancho; } });
    Object.defineProperty(x, 'offsetHeight', { get() { return x.medida.alto; } });
    x.addEventListener = (k, f) => { (x.oyentes[k] = x.oyentes[k] || []).push(f); };
    x.dispara = (k, e = {}) => (x.oyentes[k] || []).forEach((f) => f({ preventDefault() {}, stopPropagation() {}, ...e }));
    x.click = () => { x.clicks++; x.dispara('click'); };
    x.querySelector = (q) => buscar(x, q.replace(/^\./, ''));
    x.querySelectorAll = (q) => todosLos(x, q.replace(/^\./, ''));
    x.getBoundingClientRect = () => ({ left: 10, top: 10, width: 100, height: 30, right: 110, bottom: 40 });
    return x;
  };
  const buscar = (x, c) => { for (const h of x.hijos) { if (h.clases && h.clases.has(c)) return h; const r = buscar(h, c); if (r) return r; } return null; };
  const todosLos = (x, c) => x.hijos.flatMap((h) => [...(h.clases && h.clases.has(c) ? [h] : []), ...todosLos(h, c)]);
  return { createElement: nodo, createElementNS: (ns, tag) => nodo(tag), hidden: false };
}
const pagina = (doc) => doc.createElement('div');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/* Un enlace de boton de verdad, como lo escribe el Taller, y lo que lee de el el lector */
const ASP = { e: 'duolingo', f: '#58cc02', c: '#ffffff', s: '#46a302', lh: 0.0063, rr: 0.0143, n: 1, x: 'Copiar la oración', fs: 0.0254, pf: '#f6f3ea', k: 'Copiado' };
const botonDe = (aspecto, tipo = 'copia') => ({ tipo, texto: 'Hola', url: 'https://example.com/x', aspecto: B.aspectoDeCodigo(B.codigoDeAspecto(aspecto)) });
const hrefCopia = (aspecto) => B.enlaceDeCopiaConAspecto('Hola mundo', aspecto);
const hrefIr = (aspecto) => B.enlaceDeIr('https://example.com/x', aspecto);

console.log('el nombre de cada boton para quien no ve');
await ok('un boton de antes (sin ef) se llama como siempre: su texto, «Copiar mensaje», o a donde lleva', () => {
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP }), es), 'Copiar la oración');
  assert.equal(E.nombreDeBoton({ tipo: 'copia', texto: 'x', aspecto: null }, es), 'Copiar mensaje');
  assert.equal(E.nombreDeBoton({ tipo: 'copia', texto: 'x', aspecto: { e: 'base' } }, es), 'Copiar mensaje');
  assert.equal(E.nombreDeBoton({ tipo: 'ir', url: 'https://example.com/x', aspecto: { e: 'base', x: 'Ver el mapa' } }, es), 'Ver el mapa. Abre example.com en otra pestaña');
  assert.equal(E.nombreDeBoton({ tipo: 'ir', url: 'https://example.com/x', aspecto: null }, en), 'Opens example.com in a new tab');
});
await ok('uno nuevo dice lo que hace DESPUES de sus palabras (quien manda por voz dice lo que ve) aunque su texto no lo diga; si el texto ya empieza con el verbo no se repite', () => {
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, x: 'Estudiar Juan 15' }), es), 'Estudiar Juan 15. Copia el texto');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0 }), es), 'Copiar la oración', 'ya empieza con «Copiar»: no se repite el verbo');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, x: 'Estudiar Juan 15' }), en), 'Estudiar Juan 15. Copies the text');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, x: 'Copy the line' }), en), 'Copy the line');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, x: '' }), es), 'Copiar mensaje');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 2, q: 'p', x: 'Estudiar Juan 15' }), es), 'Estudiar Juan 15. Copia el prompt');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, q: 'p', x: 'Estudiar Juan 15' }), en), 'Estudiar Juan 15. Copies the prompt');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, q: 'p', x: 'Copiar prompt de Juan' }), es), 'Copiar prompt de Juan');
  assert.equal(E.nombreDeBoton(botonDe({ ...ASP, ef: 0, q: 'p', x: '' }), es), 'Copiar prompt');
  /* a donde lleva y que abre otra pestaña: ya lo decia; lo mismo con ef */
  assert.equal(E.nombreDeBoton({ tipo: 'ir', url: 'https://example.com/x', aspecto: { e: 'base', ef: 0, x: 'Ver el mapa' } }, es), 'Ver el mapa. Abre example.com en otra pestaña');
});
await ok('el texto del boton es hostil: «{u}», «$&» y «{t}» quedan como texto, y lo que no es un boton no revienta', () => {
  assert.equal(E.nombreDeBoton({ tipo: 'ir', url: 'https://example.com/x', aspecto: { e: 'base', ef: 0, x: 'A {u} $& {t}' } }, es), 'A {u} $& {t}. Abre example.com en otra pestaña');
  assert.equal(E.nombreDeBoton({ tipo: 'copia', texto: 'x', aspecto: { ef: 0, x: '$& {t}' } }, es), '$& {t}. Copia el texto');
  for (const malo of [null, undefined, {}, { tipo: 'copia' }, { tipo: 'ir', url: 'no es una url' }, 'x', 5]) assert.equal(typeof E.nombreDeBoton(malo, es), 'string');
});

console.log('lo que lee el lector de cada boton');
await ok('sin ef (un boton de antes) no recibe nada; con ef 0 recibe instruccion y anillos; ef 1 y 2 apagan una; ef 3 las dos', () => {
  assert.equal(L.leerEfecto(botonDe({ ...ASP })), null);
  assert.equal(L.leerEfecto(botonDe({ e: 'base' }, 'ir')), null);
  assert.equal(L.leerEfecto(null), null);
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 0 })), { categoria: 'texto', instruccion: true, anillos: true, brillo: true });
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 1 })), { categoria: 'texto', instruccion: false, anillos: true, brillo: true });
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 2, q: 'p' })), { categoria: 'prompt', instruccion: true, anillos: false, brillo: false });
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 3 }, 'ir')), { categoria: 'web', instruccion: false, anillos: false, brillo: false });
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 0 }, 'ir')), { categoria: 'web', instruccion: true, anillos: true, brillo: true });
  /* el aire que dejo el Taller (`ai`): solo se lee con la instruccion encendida; sin el, el resultado es el de siempre (nada de `aire`) */
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 0, ai: 1 })), { categoria: 'texto', instruccion: true, anillos: true, brillo: true, aire: true });
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 2, ai: 1, q: 'p' })), { categoria: 'prompt', instruccion: true, anillos: false, brillo: false, aire: true });
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 0, ai: 1 }, 'ir'), { reducido: true }), { categoria: 'web', instruccion: true, anillos: false, brillo: true, aire: true });
  for (const x of [{ ef: 1, ai: 1 }, { ef: 3, ai: 1 }, { ef: 0, ai: 2 }, { ef: 0, ai: '1' }, { ef: 0, ai: true }]) assert.equal('aire' in L.leerEfecto(botonDe({ ...ASP, ...x })), false, JSON.stringify(x));
  assert.equal(L.leerEfecto(botonDe({ ...ASP, ai: 1 })), null, 'sin `ef` el boton es de antes');
});
await ok('con «menos movimiento» no hay anillos y la instruccion se queda', () => {
  assert.deepEqual(L.leerEfecto(botonDe({ ...ASP, ef: 0 }), { reducido: true }), { categoria: 'texto', instruccion: true, anillos: false, brillo: true });
});
await ok('lo hostil: un ef que no es un entero de 0 a 3, o una q que no es «p», o un aspecto que no es un objeto, no reciben nada', () => {
  for (const ef of ['1', 4, -1, 1.5, NaN, null, true, {}, []]) assert.equal(L.leerEfecto({ tipo: 'copia', aspecto: { ef } }), null, String(ef));
  assert.deepEqual(L.leerEfecto({ tipo: 'copia', aspecto: { ef: 0, q: 'prompt' } }), { categoria: 'texto', instruccion: true, anillos: true, brillo: true });
  assert.equal(L.leerEfecto({ tipo: 'copia', aspecto: Object.create({ ef: 0 }) }), null, 'lo heredado no vale');
  assert.equal(L.leerEfecto({ tipo: 'otro', aspecto: { ef: 0 } }), null);
  for (const m of ['x', 5, [], undefined]) assert.equal(L.leerEfecto({ tipo: 'copia', aspecto: m }), null);
});
await ok('el enlace de verdad: lo que sale del Taller con ef se lee; sin ef no', () => {
  const c = B.copiaDeEnlace(hrefCopia({ ...ASP, ef: 2, q: 'p' }));
  assert.deepEqual(L.leerEfecto({ tipo: 'copia', aspecto: c.aspecto }), { categoria: 'prompt', instruccion: true, anillos: false, brillo: false });
  const i = B.irDeEnlace(hrefIr({ ...ASP, ef: 0 }));
  assert.deepEqual(L.leerEfecto({ tipo: 'ir', aspecto: i.aspecto }), { categoria: 'web', instruccion: true, anillos: true, brillo: true });
  assert.equal(L.leerEfecto({ tipo: 'copia', aspecto: B.copiaDeEnlace(hrefCopia({ ...ASP })).aspecto }), null);
});

console.log('los colores segun el papel de la hoja');
await ok('contraste de la WCAG con valores conocidos', () => {
  assert.equal(Math.round(L.contraste('#000000', '#ffffff') * 10) / 10, 21);
  assert.equal(L.contraste('#336699', '#336699'), 1);
  assert.ok(Math.abs(L.contraste('#767676', '#ffffff') - 4.54) < 0.05);
  assert.equal(L.luminancia('#ffffff'), 1);
  assert.equal(L.luminancia('#000000'), 0);
});
await ok('el texto de la instruccion llega a 4,5 a 1 y el oro a 3 a 1 sobre cualquier papel: claro, oscuro o de color', () => {
  const papeles = ['#f6f3ea', '#fbf8f1', '#ffffff', '#1d2e1f', '#1b261e', '#000000', '#f3d9c7', '#d9e8f5', '#fff3b0', '#e7e4db', '#c9c3b4', '#8f8f8f', '#7a7a7a', '#6b2d3a', '#263b28', '#c08a2e', '#58cc02'];
  for (const pf of papeles) {
    assert.ok(L.contraste(L.colorDeTexto(pf), pf) >= 4.5, `texto sobre ${pf}: ${L.contraste(L.colorDeTexto(pf), pf).toFixed(2)}`);
    /* la meta es ~5,2 (para absorber el tinte del brillo); donde el papel no da para tanto (gris medio), lo mejor que dan el negro o el blanco */
    const tope = Math.max(L.contraste('#000000', pf), L.contraste('#ffffff', pf));
    assert.ok(L.contraste(L.colorDeTexto(pf), pf) >= Math.min(5.2, tope) - 0.01, `meta 5,2 sobre ${pf}: ${L.contraste(L.colorDeTexto(pf), pf).toFixed(2)}`);
    assert.ok(L.contraste(L.colorDeOro(pf), pf) >= 3, `oro sobre ${pf}: ${L.contraste(L.colorDeOro(pf), pf).toFixed(2)}`);
  }
});
await ok('el papel oscuro lleva letra clara y oro claro; el claro, letra oscura y oro oscuro', () => {
  assert.equal(L.esOscuro('#1d2e1f'), true);
  assert.equal(L.esOscuro('#f6f3ea'), false);
  assert.ok(L.luminancia(L.colorDeTexto('#1d2e1f')) > 0.3);
  assert.ok(L.luminancia(L.colorDeTexto('#f6f3ea')) < 0.3);
  assert.equal(L.colorDeOro('#f6f3ea'), '#9a6a1f');
  assert.equal(L.colorDeOro('#1d2e1f'), '#e0b778');
});
await ok('sin papel (o con un papel que no es un color) se usa el claro, y nunca sale un color escrito por el libro', () => {
  for (const pf of [undefined, null, '', 'red', '#fff', '#12345', 'url(x)', 5, {}]) {
    assert.equal(L.esOscuro(pf), false, String(pf));
    assert.match(L.colorDeTexto(pf), /^#[0-9a-f]{6}$/);
    assert.match(L.colorDeOro(pf), /^#[0-9a-f]{6}$/);
  }
});

console.log('las palabras');
await ok('la instruccion: «Haz clic» con raton, «Toca» en tacto; copiar · copiar el prompt · abrir la pagina web (es y en)', () => {
  assert.equal(L.textoDeInstruccion('texto', true, es), 'Haz clic para copiar');
  assert.equal(L.textoDeInstruccion('texto', false, es), 'Toca para copiar');
  assert.equal(L.textoDeInstruccion('prompt', true, es), 'Haz clic para copiar el prompt');
  assert.equal(L.textoDeInstruccion('prompt', false, es), 'Toca para copiar el prompt');
  assert.equal(L.textoDeInstruccion('web', true, es), 'Haz clic para abrir la página web');
  assert.equal(L.textoDeInstruccion('web', false, es), 'Toca para abrir la página web');
  assert.equal(L.textoDeInstruccion('texto', true, en), 'Click to copy');
  assert.equal(L.textoDeInstruccion('texto', false, en), 'Tap to copy');
  assert.equal(L.textoDeInstruccion('prompt', false, en), 'Tap to copy the prompt');
  assert.equal(L.textoDeInstruccion('web', true, en), 'Click to open the web page');
  assert.equal(L.textoDeInstruccion('pagina', true, es, 7), 'Haz clic para ir a la hoja 7');
  assert.equal(L.textoDeInstruccion('x', true, es), '');
});
await ok('la respuesta: «Ya puedes pegarlo» · «Pégalo en tu chat» · «Se abrió en otra pestaña» (es y en); y lo que oye quien no ve', () => {
  assert.equal(L.textoDeRespuesta('texto', es), 'Ya puedes pegarlo');
  assert.equal(L.textoDeRespuesta('prompt', es), 'Pégalo en tu chat');
  assert.equal(L.textoDeRespuesta('web', es), 'Se abrió en otra pestaña');
  assert.equal(L.textoDeRespuesta('texto', en), 'You can paste it now');
  assert.equal(L.textoDeRespuesta('prompt', en), 'Paste it into your chat');
  assert.equal(L.textoDeRespuesta('web', en), 'Opened in a new tab');
  assert.equal(L.textoDeRespuesta('pagina', es), 'Abriendo la hoja');
  /* UNA frase por accion */
  assert.equal(L.anuncioDe('texto', es), 'Texto copiado. Ya puedes pegarlo');
  assert.equal(L.anuncioDe('prompt', es), 'Prompt copiado. Pégalo en tu chat');
  assert.equal(L.anuncioDe('web', es), 'Se abrió en otra pestaña');
  assert.equal(L.anuncioDe('texto', en), 'Text copied. You can paste it now');
  assert.equal(L.anuncioDe('prompt', en), 'Prompt copied. Paste it into your chat');
  assert.equal(L.anuncioDe('web', en), 'Opened in a new tab');
  assert.equal(L.anuncioDe('pagina', en), 'Opening the sheet');
});

console.log('la zona de toque: 24 px como minimo, sin chocar con otro enlace');
const caja = (x, y, w, h) => ({ x, y, w, h });
await ok('un boton bajo (15 px) crece hasta 24 por arriba y por abajo; uno ancho no crece a los lados; uno alto no crece', () => {
  const z = L.zonaDeToque(caja(0.1, 0.5, 0.4, 0.03), [], { pw: 500, ph: 500 });
  assert.equal(z.t, 4.5); assert.equal(z.b, 4.5); assert.equal(z.l, 0); assert.equal(z.r, 0);
  const alto = L.zonaDeToque(caja(0.1, 0.5, 0.4, 0.08), [], { pw: 500, ph: 500 });
  assert.deepEqual(alto, { t: 0, r: 0, b: 0, l: 0 });
  const estrecho = L.zonaDeToque(caja(0.1, 0.5, 0.02, 0.08), [], { pw: 500, ph: 500 });
  assert.equal(estrecho.l, 7); assert.equal(estrecho.r, 7);
});
await ok('lo que de verdad toca: zona + boton llega a 24 x 24 aunque haga falta crecer por los dos lados', () => {
  for (const [w, h] of [[0.4, 0.03], [0.01, 0.01], [0.02, 0.05], [0.3, 0.049]]) {
    const z = L.zonaDeToque(caja(0.3, 0.3, w, h), [], { pw: 500, ph: 500 });
    assert.ok(w * 500 + z.l + z.r >= 24 - 1e-9 && h * 500 + z.t + z.b >= 24 - 1e-9, `${w}x${h}`);
  }
});
await ok('no se agranda hacia un vecino: lo que sobra entre los dos se reparte, y uno encima no deja crecer nada', () => {
  /* un enlace 3 px mas abajo: el hueco se reparte (1,5 px para cada uno) */
  const arriba = caja(0.1, 0.5, 0.4, 0.03);
  const debajo = caja(0.1, 0.5 + 0.03 + 3 / 500, 0.4, 0.03);
  const z = L.zonaDeToque(arriba, [debajo], { pw: 500, ph: 500 });
  assert.ok(Math.abs(z.b - 1.5) < 1e-9, String(z.b));
  assert.equal(z.t, 4.5);
  const encima = L.zonaDeToque(arriba, [caja(0.1, 0.505, 0.4, 0.03)], { pw: 500, ph: 500 });
  assert.equal(encima.t, 0); assert.equal(encima.b, 0);
  /* uno que no comparte columna no estorba */
  const lado = L.zonaDeToque(arriba, [caja(0.6, 0.5, 0.2, 0.03)], { pw: 500, ph: 500 });
  assert.equal(lado.t, 4.5); assert.equal(lado.b, 4.5);
  /* su propia caja no cuenta */
  assert.equal(L.zonaDeToque(arriba, [arriba], { pw: 500, ph: 500 }).t, 4.5);
});
await ok('medidas que no son medidas: ninguna zona (nunca un NaN en el estilo)', () => {
  for (const c of [null, undefined, caja(NaN, 0, 1, 1), caja(0, 0, 0, 0), caja(0, 0, -1, 1)]) assert.deepEqual(L.zonaDeToque(c, [], { pw: 500, ph: 500 }), { t: 0, r: 0, b: 0, l: 0 });
  assert.deepEqual(L.zonaDeToque(caja(0.1, 0.1, 0.3, 0.03), [null, 5, caja(NaN, 1, 1, 1)], { pw: 0, ph: NaN }), { t: 0, r: 0, b: 0, l: 0 });
  const z = L.zonaDeToque(caja(0.1, 0.1, 0.3, 0.03), [null, 'x', caja(NaN, 1, 1, 1)], { pw: 500, ph: 500 });
  assert.ok(Object.values(z).every((v) => Number.isFinite(v)));
});

console.log('donde cae la instruccion');
const lugar = (o) => L.lugarDeInstruccion({ pw: 420, caja: caja(0.13, 0.4, 0.3, 0.05), fs: 12, ancho: 130, altoCara: 24, medirDos: () => 27, ...o });
await ok('al lado, en un renglon, si cabe', () => {
  assert.deepEqual(lugar({}), { lado: 'der', dos: false, maxAncho: null });
});
await ok('si no cabe en uno, al lado en dos renglones (con su ancho maximo)', () => {
  const l = lugar({ caja: caja(0.13, 0.4, 0.62, 0.05), ancho: 150 });
  assert.equal(l.lado, 'der'); assert.equal(l.dos, true);
  assert.ok(l.maxAncho >= 60 && l.maxAncho < 150);
});
await ok('si dos renglones tampoco caben (o son demasiado altos), del otro lado; y solo al final, debajo', () => {
  /* a la derecha casi nada y a la izquierda mucho */
  const l = lugar({ caja: caja(0.7, 0.4, 0.27, 0.05), ancho: 130 });
  assert.equal(l.lado, 'izq'); assert.equal(l.dos, false);
  /* dos renglones altos que tapan el renglon de arriba: no valen */
  const l2 = lugar({ caja: caja(0.13, 0.4, 0.62, 0.05), ancho: 150, medirDos: () => 80 });
  assert.notEqual(l2.dos && l2.lado === 'der', true);
  /* sin sitio a ningun lado: debajo, con el ancho de la hoja como tope */
  const l3 = lugar({ caja: caja(0.03, 0.4, 0.94, 0.05), ancho: 150 });
  assert.equal(l3.lado, 'abajo');
  assert.ok(l3.maxAncho > 0 && l3.maxAncho <= 420);
});
await ok('el boton centrado deja la instruccion centrada debajo; uno pegado al borde derecho, alineada a su derecha', () => {
  const c = lugar({ caja: caja(0.05, 0.4, 0.9, 0.05), ancho: 130 });
  assert.equal(c.lado, 'abajo'); assert.equal(c.alinea, 'centro');
  const d = lugar({ caja: caja(0.1, 0.4, 0.88, 0.05), ancho: 130 });
  assert.equal(d.lado, 'abajo'); assert.ok(['izq', 'der', 'centro'].includes(d.alinea));
});
await ok('lo que no es una medida no revienta: debajo y sin NaN', () => {
  for (const o of [{ pw: NaN }, { ancho: NaN }, { fs: 'x' }, { caja: null }, { medirDos: null }]) {
    const l = lugar(o);
    assert.ok(['der', 'izq', 'abajo'].includes(l.lado));
    assert.ok(l.maxAncho === null || Number.isFinite(l.maxAncho));
  }
});

console.log('los anillos');
await ok('con la forma del boton: mas grandes hacia los lados que hacia arriba y abajo; pildora = media cara de radio', () => {
  const g = L.geometriaAnillos({ caja: { w: 0.3, h: 0.0585 }, cara: 0.9, radio: 0.2, pw: 420, ph: 600, fs: 12 });
  assert.equal(g.w, 126); assert.ok(Math.abs(g.h - 35.1) < 1e-9);
  assert.ok(g.D >= 3 && g.D <= 16 && g.Dy >= 3 && g.Dy <= g.D);
  assert.ok(g.D <= 12 * 0.75 - 2 + 1e-9, 'a los lados no pasan de lo que deja la instruccion de al lado (no la cruzan)');
  assert.ok(L.geometriaAnillos({ caja: { w: 0.3, h: 0.1 }, cara: 1, radio: 0, pw: 420, ph: 600, fs: 13.5 }).D > g.D, 'con letra mas grande, mas margen');
  assert.ok(g.Dy < g.D, 'casi nada hacia arriba y abajo');
  assert.ok(g.sx > 0 && g.sx < 1 && g.sy > 0 && g.sy < 1, 'nacen encogidos y crecen hasta su tamaño');
  assert.ok(g.w * (1 / g.sx - 1) / 2 > g.h * (1 / g.sy - 1) / 2, 'en pixeles crecen mas hacia los lados que hacia arriba y abajo');
  const p = L.geometriaAnillos({ caja: { w: 0.3, h: 0.05 }, cara: 1, radio: 'pildora', pw: 420, ph: 600, fs: 12 });
  assert.equal(p.r, 15);
  assert.equal(L.geometriaAnillos({ caja: { w: 0, h: 0 }, cara: 1, radio: 0, pw: 420, ph: 600 }), null);
  assert.equal(L.geometriaAnillos({ caja: { w: NaN, h: 0.1 }, cara: 1, radio: 0, pw: 420, ph: 600 }), null);
  assert.equal(L.geometriaAnillos({ caja: { w: 0.3, h: 0.1 }, cara: 1, radio: 0, pw: 0, ph: 600 }), null);
});

console.log('como se arma cada boton');
const geoCaja = { x: 0.13, y: 0.4, w: 0.3, h: 0.05 };
const ARMA = (doc, o = {}) => {
  const pg = pagina(doc), control = doc.createElement('button');
  pg.appendChild(control);
  const memoria = o.memoria || { tocados: new Set() };
  const ef = 'ef' in o ? o.ef : { categoria: 'texto', instruccion: true, anillos: true };
  const aspecto = o.aspecto || B.aspectoDeCodigo(B.codigoDeAspecto({ ...ASP, ef: 0 }));
  const api = L.armarEfecto(doc, { pg, control, ef, aspecto, L: 'L' in o ? o.L : geoCaja, pw: o.pw || 420, ph: o.ph || 594, clave: o.clave || '1:0', memoria, tl: o.tl || es, conRaton: o.conRaton || (() => true), quieto: o.quieto || (() => false), controlResalte: o.controlResalte === undefined ? null : o.controlResalte, p: 1 });
  return { pg, control, api, memoria };
};
await ok('capas: una caja que no recibe toques (con la cara y los anillos) y una instruccion que es un boton oculto para quien no ve', () => {
  const doc = falso(), { pg, control, api } = ARMA(doc);
  assert.ok(api);
  assert.ok(api.caja.clases.has('flip__eb'));
  assert.equal(api.caja.attrs['aria-hidden'], 'true');
  assert.equal(api.caja.dataset.cat, 'texto');
  assert.equal(api.caja.estilo.left, '13%'); assert.equal(api.caja.estilo.top, '40%');
  assert.equal(api.caja.estilo.width, '30%');
  assert.ok(api.caja.querySelector('.eb-cara') && api.caja.querySelector('.eb-anillos'));
  assert.ok(api.dice.clases.has('flip__eb-dice'));
  assert.equal(api.dice.tag, 'button');
  assert.equal(api.dice.attrs.type, 'button');
  assert.equal(api.dice.attrs['aria-hidden'], 'true');
  assert.equal(api.dice.attrs.tabindex, '-1', 'sin parada de teclado: el boton de verdad es el otro');
  assert.ok(pg.hijos.includes(api.caja) && pg.hijos.includes(api.dice));
  assert.ok(pg.hijos.indexOf(api.caja) > pg.hijos.indexOf(control), 'las capas van DESPUES del boton');
  assert.equal(control.dataset.eb, '');
  assert.equal(control.dataset.ebCat, 'texto');
});
await ok('el papel de la hoja decide el tono: claro u oscuro, y los colores salen de una cuenta, no del libro', () => {
  const doc = falso();
  const a = ARMA(doc).api, b = ARMA(doc, { aspecto: B.aspectoDeCodigo(B.codigoDeAspecto({ ...ASP, ef: 0, pf: '#1d2e1f' })) }).api;
  assert.equal(a.caja.dataset.oscuro, undefined);
  assert.equal(b.caja.dataset.oscuro, '1');
  assert.equal(b.dice.dataset.oscuro, '1');
  assert.match(a.dice.pr['--eb-dice'], /^#[0-9a-f]{6}$/);
  assert.match(a.caja.pr['--eb-oro'], /^#[0-9a-f]{6}$/);
  assert.notEqual(a.dice.pr['--eb-dice'], b.dice.pr['--eb-dice']);
});
await ok('su letra: 1,1 veces la del cuerpo del libro, de 10 a 13,5 px (11 como minimo en una hoja estrecha)', () => {
  /* un libro de 148 mm con cuerpo de 11 pt: el boton imprime .95 del cuerpo (fs = 10,45 / 595 del alto) */
  const fsBoton = 10.45 / 595;
  assert.equal(L.tamanoDeInstruccion({ pw: 420, ph: 594, fs: fsBoton }), 12.1, 'hoja del escritorio: poco mas que el cuerpo');
  assert.equal(L.tamanoDeInstruccion({ pw: 340, ph: 481, fs: fsBoton }), 11, 'telefono: el cuerpo mide 9 px; la instruccion no baja de 11');
  assert.equal(L.tamanoDeInstruccion({ pw: 900, ph: 1273, fs: fsBoton }), 13.5, 'nunca mas de 13,5');
  assert.equal(L.tamanoDeInstruccion({ pw: 500, ph: 700, fs: 0.001 }), 10, 'en una hoja ancha el piso es 10');
  assert.equal(L.tamanoDeInstruccion({ pw: 340, ph: 481, fs: 0.001 }), 11);
  assert.equal(L.tamanoDeInstruccion({ pw: 420 }), 12.2, 'sin la medida del boton, la del cuerpo estandar');
  for (const m of [{}, { pw: NaN }, { pw: -1 }, { pw: 'x' }, { pw: 420, ph: NaN, fs: 0.02 }]) assert.ok(Number.isFinite(L.tamanoDeInstruccion(m)) && L.tamanoDeInstruccion(m) >= 10 && L.tamanoDeInstruccion(m) <= 13.5, JSON.stringify(m));
  const doc = falso();
  const a = ARMA(doc, { pw: 340, ph: 481, aspecto: B.aspectoDeCodigo(B.codigoDeAspecto({ ...ASP, ef: 0, fs: fsBoton })) }).api;
  assert.equal(a.dice.pr['--eb-fs'], '11px');
});
await ok('un boton sin sitio para el gemelo (caja que no sirve) no recibe efectos', () => {
  const doc = falso();
  for (const Lx of [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0.9, h: 0.9 }, { x: NaN, y: 0, w: 0.1, h: 0.1 }, null]) assert.equal(ARMA(doc, { L: Lx }).api, null);
  assert.equal(ARMA(doc, { ef: null }).api, null);
  assert.ok(ARMA(doc, { ef: { categoria: 'pagina', instruccion: true, anillos: true } }).api);
});
await ok('al llegar la pagina: se mide, se pone el texto (Haz clic / Toca) y la instruccion se ve', () => {
  const doc = falso(), { api, control } = ARMA(doc);
  assert.equal(api.dice.dataset.listo, undefined, 'hasta que llega la pagina no se ve');
  api.colocar();
  assert.equal(api.dice.querySelector('.eb-t').textContent, 'Haz clic para copiar');
  assert.equal(api.dice.dataset.listo, '');
  assert.equal(api.dice.dataset.lado, 'der');
  assert.equal(api.dice.estilo.top, '42.5%', 'centrada en alto con la cara');
  assert.match(String(api.dice.estilo.left), /^calc\(43% \+ [\d.]+px\)$/);
  const tacto = ARMA(falso(), { conRaton: () => false }).api; tacto.colocar();
  assert.equal(tacto.dice.querySelector('.eb-t').textContent, 'Toca para copiar');
  const web = ARMA(falso(), { ef: { categoria: 'web', instruccion: true, anillos: true } }).api; web.colocar();
  assert.equal(web.dice.querySelector('.eb-t').textContent, 'Haz clic para abrir la página web');
  const prompt = ARMA(falso(), { ef: { categoria: 'prompt', instruccion: true, anillos: true } }).api; prompt.colocar();
  assert.equal(prompt.dice.querySelector('.eb-t').textContent, 'Haz clic para copiar el prompt');
  assert.ok(control.attrs.tabindex === undefined, 'el boton de verdad no pierde su parada de teclado');
});
await ok('dos renglones al lado; y si solo cabe DEBAJO no se dibuja (pisaria el texto de la hoja, que no se ve desde aqui)', () => {
  const doc = falso();
  const dos = ARMA(doc, { L: { x: 0.13, y: 0.4, w: 0.62, h: 0.05 } }).api;
  dos.dice.medida = { ancho: 150, alto: 27 };
  dos.colocar();
  assert.equal(dos.dice.dataset.envuelve, '');
  assert.match(String(dos.dice.estilo.maxWidth), /^[\d.]+px$/);
  const A = ARMA(doc, { L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 } });
  A.api.dice.medida = { ancho: 150, alto: 14 };
  A.api.colocar();
  assert.equal(A.api.sinSitio, true);
  assert.ok(!A.api.dice.isConnected, 'la instruccion se retira de la hoja');
  assert.equal(A.api.dice.dataset.listo, undefined);
  /* tocar el boton sigue funcionando: se apunta y se anuncia (lo dice site.js), sin respuesta al lado */
  assert.equal(A.api.responder(true), true);
  assert.ok(A.memoria.tocados.has('1:0'));
  assert.equal(A.api.dice.dataset.estado, undefined);
  assert.ok(A.pg.hijos.includes(A.control) && !A.pg.hijos.includes(A.api.dice));
});
await ok('con el aire que dejo el Taller (`ai`), la instruccion SI se dibuja debajo del boton muy ancho: centrada, a su izquierda o a su derecha', () => {
  const abajoCon = (Lx, ancho, extra = {}) => {
    const A = ARMA(falso(), { L: Lx, ef: { categoria: 'texto', instruccion: true, anillos: true, aire: true, ...extra } });
    A.api.dice.medida = { ancho, alto: 14 };
    A.api.colocar();
    return A;
  };
  const c = abajoCon({ x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, 130);
  assert.equal(c.api.sinSitio, false);
  assert.ok(c.api.dice.isConnected, 'se queda en la hoja');
  assert.equal(c.api.dice.dataset.lado, 'abajo');
  assert.equal(c.api.dice.dataset.alinea, 'centro');
  assert.equal(c.api.dice.dataset.listo, '', 'se ve');
  assert.equal(c.api.dice.estilo.left, '50%', 'al centro del boton');
  const arriba = Number(String(c.api.dice.estilo.top).match(/^calc\(([\d.]+)% \+ [\d.]+px\)$/)[1]);
  assert.ok(arriba >= 45 && arriba < 48, 'justo debajo de la caja del boton (con su escalon): ' + c.api.dice.estilo.top);
  assert.match(String(c.api.dice.estilo.maxWidth), /^[\d.]+px$/);
  assert.equal(c.api.dice.estilo.right, undefined);
  /* pegada a la izquierda de un boton que no esta centrado */
  const i = abajoCon({ x: 0.15, y: 0.4, w: 0.83, h: 0.05 }, 130);
  assert.equal(i.api.dice.dataset.lado, 'abajo'); assert.equal(i.api.dice.dataset.alinea, 'izq');
  assert.equal(i.api.dice.estilo.left, '15%');
  /* y a su derecha si, empezando en el borde izquierdo del boton, no cabria */
  const d = abajoCon({ x: 0.15, y: 0.4, w: 0.83, h: 0.05 }, 380);
  assert.equal(d.api.dice.dataset.lado, 'abajo'); assert.equal(d.api.dice.dataset.alinea, 'der');
  assert.equal(d.api.dice.estilo.right, '2%', 'alineada al borde derecho del boton');
  assert.equal(d.api.dice.estilo.left, undefined);
});
await ok('el aire no cambia lo demas: si la instruccion cabe al lado, va al lado aunque el libro haya dejado aire; sin `ai`, sigue sin dibujarse', () => {
  const lado = ARMA(falso(), { ef: { categoria: 'texto', instruccion: true, anillos: true, aire: true } });
  lado.api.colocar();
  assert.equal(lado.api.dice.dataset.lado, 'der');
  const sin = ARMA(falso(), { L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, ef: { categoria: 'texto', instruccion: true, anillos: true } });
  sin.api.dice.medida = { ancho: 150, alto: 14 };
  sin.api.colocar();
  assert.equal(sin.api.sinSitio, true, 'un libro de antes: igual que antes');
  assert.ok(!sin.api.dice.isConnected);
  for (const aire of [false, undefined, 0, 1, 'si', null]) {
    const x = ARMA(falso(), { L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, ef: { categoria: 'texto', instruccion: true, anillos: true, aire } });
    x.api.dice.medida = { ancho: 150, alto: 14 };
    x.api.colocar();
    assert.equal(x.api.sinSitio, true, String(aire) + ': solo `aire === true` cuenta');
  }
});
await ok('la respuesta tambien sale debajo: tocar el boton muy ancho cambia la instruccion por «Ya puedes pegarlo» y la deja ahi', () => {
  const A = ARMA(falso(), { L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, ef: { categoria: 'prompt', instruccion: true, anillos: true, aire: true } });
  A.api.dice.medida = { ancho: 200, alto: 14 };
  A.api.colocar();
  assert.equal(A.api.dice.querySelector('.eb-t').textContent, 'Haz clic para copiar el prompt');
  assert.equal(A.api.responder(true), true);
  assert.equal(A.api.dice.dataset.estado, 'hecho');
  assert.equal(A.api.dice.querySelector('.eb-t').textContent, 'Pégalo en tu chat');
  assert.equal(A.api.dice.dataset.lado, 'abajo');
  assert.ok(A.memoria.tocados.has('1:0'));
  /* un reencuadernado conserva la respuesta, tambien debajo */
  const B2 = ARMA(falso(), { memoria: A.memoria, L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, ef: { categoria: 'prompt', instruccion: true, anillos: true, aire: true } });
  B2.api.dice.medida = { ancho: 200, alto: 14 };
  B2.api.colocar();
  assert.equal(B2.api.dice.dataset.estado, 'hecho');
});
await ok('debajo, la instruccion deja pasar a los anillos: su borde de arriba queda mas abajo que lo que bajan los anillos', () => {
  const A = ARMA(falso(), { L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, ef: { categoria: 'texto', instruccion: true, anillos: true, aire: true } });
  A.api.dice.medida = { ancho: 130, alto: 14 };
  A.api.colocar();
  const hueco = Number(String(A.api.dice.estilo.top).match(/\+ ([\d.]+)px/)[1]);
  const g = L.geometriaAnillos({ caja: { w: 0.94, h: 0.05 }, cara: 1, radio: 0, pw: 420, ph: 594, fs: 12.1 });
  assert.ok(hueco >= g.Dy + 1 - 1e-9, `hueco ${hueco} px, el anillo baja ${g.Dy}`);
});
await ok('una categoria con el aire pero sin la instruccion (el libro la apago, `ef` 1) no dibuja nada debajo', () => {
  const x = ARMA(falso(), { L: { x: 0.03, y: 0.4, w: 0.94, h: 0.05 }, ef: { categoria: 'texto', instruccion: false, anillos: true, aire: true } });
  x.api.dice.medida = { ancho: 150, alto: 14 };
  x.api.colocar();
  assert.equal(x.api.dice.dataset.listo, undefined);
});
await ok('la instruccion se coloca desde la caja ya acotada del gemelo, no desde la del enlace (nada fuera de la hoja, nunca Infinity%)', () => {
  const doc = falso();
  /* una caja que se sale de la hoja por la derecha: geometriaGemelo la recorta a 1 */
  const a = ARMA(doc, { L: { x: 0.9, y: 0.4, w: 0.3, h: 0.05 } }).api;
  a.colocar();
  for (const k of ['left', 'right', 'top']) if (a.dice.estilo[k] !== undefined) assert.ok(!/NaN|Infinity|undefined/.test(String(a.dice.estilo[k])), k + ' ' + a.dice.estilo[k]);
  assert.equal(a.caja.estilo.width, '10%', 'la caja del gemelo queda recortada a la hoja');
  assert.equal(a.dice.dataset.lado, 'izq', 'pegado al borde derecho: va del otro lado');
});
await ok('el libro la apago (ef 1): no hay instruccion, pero el boton igual responde despues del toque', () => {
  const doc = falso(), { api } = ARMA(doc, { ef: { categoria: 'texto', instruccion: false, anillos: true } });
  api.colocar();
  assert.equal(api.dice.dataset.listo, undefined);
  api.responder(true);
  assert.equal(api.dice.dataset.estado, 'hecho');
  assert.equal(api.dice.querySelector('.eb-t').textContent, 'Ya puedes pegarlo');
});
await ok('tras el toque la instruccion se va y la RESPUESTA SE QUEDA en su lugar (no se va sola); tocarla otra vez la repite', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const doc = falso(), { api, memoria } = ARMA(doc, { ef: { categoria: 'prompt', instruccion: true, anillos: true } });
    api.colocar();
    assert.equal(api.responder(true), true);
    assert.equal(api.dice.dataset.estado, 'hecho');
    assert.equal(api.dice.querySelector('.eb-t').textContent, 'Pégalo en tu chat');
    assert.ok(memoria.tocados.has('1:0'), 'queda apuntado: un reencuadernado no la trae de vuelta');
    mock.timers.tick(60000);
    assert.equal(api.dice.dataset.estado, 'hecho', 'pasen los segundos que pasen, ahi sigue');
    assert.equal(api.dice.dataset.listo, '');
    /* tocarla otra vez (copiar de nuevo): la marca se dibuja otra vez, o sea el estado se reinicia */
    const estados = [];
    const orig = api.dice.dataset;
    Object.defineProperty(api.dice, 'dataset', { value: new Proxy(orig, { set(o, k, v) { if (k === 'estado') estados.push(v); o[k] = v; return true; }, deleteProperty(o, k) { if (k === 'estado') estados.push('(quitado)'); delete o[k]; return true; } }) });
    api.responder(true);
    assert.deepEqual(estados, ['(quitado)', 'hecho']);
    assert.equal(api.dice.dataset.estado, 'hecho');
  } finally { mock.timers.reset(); }
});
await ok('el boton de la respuesta vuelve a copiar (tocarla es tocar el boton)', () => {
  const doc = falso(), { api, control } = ARMA(doc);
  api.colocar(); api.responder(true);
  api.dice.dispara('click');
  assert.equal(control.clicks, 1);
});
await ok('si no se pudo copiar nada cambia: la instruccion se queda y se puede volver a intentar', () => {
  const doc = falso(), { api, memoria } = ARMA(doc);
  api.colocar();
  assert.equal(api.responder(false), false);
  assert.equal(api.dice.dataset.estado, undefined);
  assert.equal(api.dice.dataset.listo, '');
  assert.equal(memoria.tocados.size, 0);
});
await ok('un boton ya tocado (un reencuadernado por cambio de tamaño) no vuelve a pedir el toque: conserva su respuesta', () => {
  const doc = falso(), memoria = { tocados: new Set(['1:0']) }, { api } = ARMA(doc, { memoria });
  api.colocar();
  assert.equal(api.dice.dataset.listo, undefined);
  assert.equal(api.dice.dataset.estado, 'hecho');
  assert.equal(api.dice.querySelector('.eb-t').textContent, 'Ya puedes pegarlo');
});
await ok('la respuesta de una pagina web lleva la flecha que sale; la de copiar, la marca', () => {
  const doc = falso();
  const w = ARMA(doc, { ef: { categoria: 'web', instruccion: true, anillos: true } }).api;
  assert.ok(w.dice.querySelector('.eb-sale'));
  assert.equal(ARMA(doc).api.dice.querySelector('.eb-sale'), null);
  assert.ok(ARMA(doc).api.dice.querySelector('.eb-ok'));
});
/* Hace que los nodos que arma `doc` desde ahora sepan animarse (como un navegador); cuenta lo que se anima */
function conAnimate(doc) {
  const cuenta = { n: 0 }, orig = doc.createElement;
  doc.createElement = (t) => { const x = orig(t); x.animate = () => { cuenta.n++; const a = { finished: new Promise(() => {}), cancel() {}, set onfinish(f) { a.f = f; } }; return a; }; return x; };
  return cuenta;
}
await ok('el brillo: un halo dorado QUIETO en la caja del boton, solo si el libro lo quiere (`brillo`), sin recibir toques y sin ninguna animacion', () => {
  const doc = falso(); const cuenta = conAnimate(doc);
  const con = ARMA(doc, { ef: { categoria: 'texto', instruccion: true, anillos: true, brillo: true } });
  const halo = con.api.caja.querySelector('.eb-halo');
  assert.ok(halo, 'hay halo');
  assert.equal(halo.tag, 'span');
  assert.equal(con.api.caja.hijos[0], halo, 'va debajo de la cara y de los anillos');
  con.api.colocar();
  assert.equal(cuenta.n, 0, 'ni el halo ni nada anima al armar o colocar');
  assert.equal(halo.attrs['aria-hidden'], undefined, 'la caja entera ya es aria-hidden');
  assert.equal(con.api.caja.attrs['aria-hidden'], 'true');
  for (const ef of [{ categoria: 'texto', instruccion: true, anillos: true }, { categoria: 'texto', instruccion: true, anillos: false, brillo: false }, { categoria: 'texto', instruccion: false, anillos: false, brillo: 'si' }]) {
    assert.equal(ARMA(falso(), { ef }).api.caja.querySelector('.eb-halo'), null, JSON.stringify(ef) + ': solo `brillo === true` lo pone');
  }
  /* con «menos movimiento» (sin anillos) el brillo se queda; no depende de los anillos */
  const quieto = ARMA(falso(), { quieto: () => true, ef: { categoria: 'web', instruccion: true, anillos: false, brillo: true } });
  assert.ok(quieto.api.caja.querySelector('.eb-halo'));
  /* tocar y responder no lo quitan ni lo mueven */
  con.api.responder(true);
  assert.ok(con.api.caja.querySelector('.eb-halo'));
  /* el color del halo es el oro elegido contra el papel (el mismo de los anillos) */
  assert.match(con.api.caja.pr['--eb-oro'], /^#[0-9a-f]{6}$/);
});
await ok('tocar la instruccion hace lo mismo que tocar el boton (su click va al boton, con un pulso en el centro)', () => {
  const doc = falso(); conAnimate(doc);
  const { api, control } = ARMA(doc);
  api.colocar();
  const enfocado = [];
  control.focus = (o) => enfocado.push(o);
  let evitado = 0;
  api.dice.dispara('mousedown', { preventDefault() { evitado++; } });
  assert.equal(evitado, 1, 'el raton no deja el foco en la instruccion (esta oculta para quien no ve)');
  api.dice.dispara('click');
  assert.equal(control.clicks, 1);
  assert.deepEqual(enfocado, [{ preventScroll: true }], 'el foco pasa al boton de verdad antes de su click');
  assert.equal(api.caja.querySelector('.eb-cara').hijos.length, 1, 'un pulso');
});
await ok('el raton sobre el boton subraya la instruccion de al lado', () => {
  const doc = falso(), { api, control } = ARMA(doc);
  control.dispara('mouseenter');
  assert.equal(api.dice.dataset.sobre, '');
  control.dispara('mouseleave');
  assert.equal(api.dice.dataset.sobre, undefined);
});
await ok('el pulso nace donde cae el dedo, dentro de la cara, y se retira solo; con «menos movimiento» no hay pulso', () => {
  const doc = falso(), { api, control } = ARMA(doc);
  const cuenta = conAnimate(doc);
  control.dispara('pointerdown', { button: 0, clientX: 40, clientY: 25 });
  const cara = api.caja.querySelector('.eb-cara');
  const pulso = cara.hijos[0];
  assert.ok(pulso && pulso.clases.has('eb-pulso'));
  assert.equal(pulso.attrs['aria-hidden'], 'true');
  for (const k of ['left', 'top', 'width', 'height']) assert.match(String(pulso.estilo[k]), /^-?[\d.]+px$/);
  assert.equal(cuenta.n, 2, 'crece (transform) y se apaga (opacity): solo esas dos');
  /* otro boton, con el boton derecho: nada */
  const otro = ARMA(doc);
  otro.control.dispara('pointerdown', { button: 2, clientX: 10, clientY: 10 });
  assert.equal(otro.api.caja.querySelector('.eb-cara').hijos.length, 0);
  /* quieto */
  const q = ARMA(doc, { quieto: () => true });
  q.control.dispara('pointerdown', { button: 0, clientX: 10, clientY: 10 });
  q.api.dice.dispara('click');
  assert.equal(q.api.caja.querySelector('.eb-cara').hijos.filter((h) => h.clases.has('eb-pulso')).length, 0, 'ningun pulso');
  /* ...pero la cara se tine un instante (solo opacidad) para decir que el toque llego */
  const tintes = q.api.caja.querySelector('.eb-cara').hijos.filter((h) => h.clases.has('eb-tinte'));
  assert.equal(tintes.length, 2, 'uno por toque (el del boton y el de la instruccion)');
  assert.equal(tintes[0].attrs['aria-hidden'], 'true');
});
await ok('con «menos movimiento» el tinte es solo opacidad, ~150 ms', () => {
  const doc = falso(), cuenta = [];
  const orig = doc.createElement;
  doc.createElement = (t) => { const x = orig(t); x.animate = (kf, op) => { cuenta.push({ kf, op }); return { cancel() {}, set onfinish(f) {} }; }; return x; };
  const { control } = ARMA(doc, { quieto: () => true });
  control.dispara('pointerdown', { button: 0, clientX: 10, clientY: 10 });
  assert.equal(cuenta.length, 1);
  assert.equal(cuenta[0].op.duration, L.TINTE_MS);
  assert.ok(L.TINTE_MS >= 100 && L.TINTE_MS <= 200);
  assert.ok(cuenta[0].kf.every((k) => Object.keys(k).every((p) => p === 'opacity')));
});
await ok('la zona de toque se pone en el boton como variables en px (nunca estilo escrito)', () => {
  const doc = falso(), { api, control } = ARMA(doc, { L: { x: 0.13, y: 0.4, w: 0.3, h: 0.03 }, pw: 500, ph: 500 });
  api.ajustarToque([]);
  for (const k of ['--eb-t', '--eb-r', '--eb-b', '--eb-l']) assert.match(control.pr[k], /^[\d.]+px$/);
  assert.equal(control.pr['--eb-t'], '4.5px');
  /* un boton grande no pide nada */
  const g = ARMA(doc, { L: { x: 0.13, y: 0.4, w: 0.3, h: 0.08 }, pw: 500, ph: 500 });
  g.api.ajustarToque([]);
  assert.equal(g.control.pr['--eb-t'], '0px');
});
await ok('la zona de toque no cuenta la caja de su propio enlace como vecino, pero si la de otro enlace pegado', () => {
  const doc = falso(), Lx = { x: 0.13, y: 0.4, w: 0.3, h: 0.03 };
  const a = ARMA(doc, { L: Lx, pw: 500, ph: 500 });
  a.api.ajustarToque([{ ...Lx }]);
  assert.equal(a.control.pr['--eb-t'], '4.5px', 'su propia caja no estorba');
  a.api.ajustarToque([{ ...Lx }, { x: 0.13, y: 0.4 + 0.03 + 3 / 500, w: 0.3, h: 0.03 }]);
  assert.equal(a.control.pr['--eb-b'], '1.5px', 'un vecino a 3 px: se reparte');
});
await ok('ningun nodo lleva HTML escrito ni un atributo style: todo con textContent, setProperty y propiedades', () => {
  const doc = falso(), { api, control } = ARMA(doc);
  api.colocar();
  const todos = (x) => [x, ...x.hijos.flatMap(todos)];
  for (const x of [...todos(api.caja), ...todos(api.dice), control]) assert.ok(!('style' in x.attrs), x.tag);
  const f = sinComentarios(leer('src/scripts/lector/efectoBotonLector.js'));
  assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval|new Function)\b/.test(f));
  assert.ok(!/setAttribute\(\s*['"]style['"]/.test(f));
  assert.ok(!/\bfetch\b|XMLHttpRequest|localStorage|sessionStorage/.test(f), 'sin red ni almacenamiento');
});
await ok('el texto de la instruccion y de la respuesta va por textContent (nunca HTML), aunque el idioma traiga signos', () => {
  const doc = falso();
  const tl = (k) => (k === 'efTexto' ? '<b>{v}</b> & copiar' : es(k));
  const { api } = ARMA(doc, { tl });
  api.colocar();
  assert.equal(api.dice.querySelector('.eb-t').textContent, '<b>Haz clic</b> & copiar');
});

console.log('el reloj comun con las notas (ControlResalte)');
function ventana({ escondida = false, quieto = false } = {}) {
  const w = { hidden: escondida, oyentes: {}, observados: new Set(), cb: null };
  w.document = { get hidden() { return w.hidden; }, addEventListener: (k, f) => { w.oyentes[k] = f; }, removeEventListener: (k) => { delete w.oyentes[k]; } };
  w.matchMedia = () => ({ matches: quieto, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = class { constructor(cb) { w.cb = cb; } observe(x) { w.observados.add(x); } disconnect() { w.observados.clear(); } };
  return w;
}
/* Un anillo de mentira: cuenta cada animacion y recuerda si se retiro; `sale` fabrica uno por llamada */
function anillos(registro, clave) {
  return (i) => {
    const el = { clave, i, quitado: false, remove() { el.quitado = true; }, animate(kf, op) { const a = { kf, op, cancelada: false, finished: new Promise(() => {}), cancel() { a.cancelada = true; } }; registro.push({ el, a, clave, i }); return a; } };
    return el;
  };
}
const boton = (c, o = {}) => ({ pg: o.pg, lugar: { x: o.x || 0, y: o.y || 0 }, p: o.p || 0, clave: c, anillo: anillos(o.registro, c), escala: { sx: 0.8, sy: 0.9 }, alLlegar: o.alLlegar || null });
await ok('los anillos salen cuando llega la hoja, en orden de lectura (de arriba abajo), 420 ms entre un boton y otro, dos por boton', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  c.agregarBoton(boton('1:2', { pg, y: 0.7, registro: reg }));
  c.agregarBoton(boton('1:0', { pg, y: 0.2, registro: reg }));
  c.agregarBoton(boton('1:1', { pg, y: 0.4, registro: reg }));
  assert.equal(w.observados.size, 1);
  assert.equal(reg.length, 0, 'ninguno antes de que llegue la hoja');
  w.cb([{ isIntersecting: true, target: pg }]);
  const escalas = reg.filter((r) => r.a.kf[0] && r.a.kf[0].transform);
  assert.equal(escalas.length, 6, 'tres botones, dos anillos cada uno');
  const retrasos = [...new Set(escalas.map((r) => r.clave))].map((k) => escalas.find((r) => r.clave === k).a.op.delay);
  assert.deepEqual([...new Set(escalas.map((r) => r.clave))], ['1:0', '1:1', '1:2'], 'de arriba abajo');
  assert.equal(retrasos[1] - retrasos[0], 420); assert.equal(retrasos[2] - retrasos[1], 420);
  const delDos = escalas.filter((r) => r.clave === '1:0').map((r) => r.a.op.delay);
  assert.ok(delDos[1] > delDos[0] && delDos[1] - delDos[0] < 420, 'el segundo anillo sigue al primero');
  for (const r of reg) assert.ok(r.a.kf.every((k) => Object.keys(k).every((p) => ['transform', 'opacity', 'offset'].includes(p))), 'solo transform y opacity');
  c.parar();
});
/* Termina los anillos que estan en el registro (lo que haria el navegador al acabar su animacion) */
const acabar = (reg) => reg.forEach((r) => { if (typeof r.a.onfinish === 'function') r.a.onfinish(); });
await ok('CADA vez que llega la hoja suenan los anillos (volver a leerla tambien); un reencuadernado de la misma hoja a la vista NO los repite (la memoria pasa al control nuevo)', () => {
  const w = ventana(), memoria = new Set(), reg = [], pg = { id: 'h' };
  const c = new ControlResalte({ ventana: w, memoria });
  c.agregarBoton(boton('1:0', { pg, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const primeras = reg.length;
  assert.ok(primeras > 0);
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(reg.length, primeras, 'la hoja sigue a la vista: nada nuevo');
  acabar(reg);
  w.cb([{ isIntersecting: false, target: pg }]);
  assert.ok(!memoria.has('1:0'), 'al salir la hoja de la vista, el boton queda sin apuntar');
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(reg.length, primeras * 2, 'volver a la hoja: suenan otra vez');
  acabar(reg);
  assert.ok(memoria.has('1:0'), 'lo que acaba de sonar queda apuntado mientras la hoja esta a la vista');
  c.parar();
  /* un reencuadernado (cambio de tamaño): control nuevo, la misma hoja sigue a la vista, la misma clave: no suena */
  const w2 = ventana(), c2 = new ControlResalte({ ventana: w2, memoria }), pg2 = { id: 'h2' };
  c2.agregarBoton(boton('1:0', { pg: pg2, registro: reg }));
  w2.cb([{ isIntersecting: true, target: pg2 }]);
  assert.equal(reg.length, primeras * 2, 'reencuadernar no los repite');
  c2.parar();
});
await ok('lo que sale de la vista solo olvida los botones de SU hoja; las demas siguen apuntadas', () => {
  const w = ventana(), memoria = new Set(), reg = [], izq = { id: 'i' }, der = { id: 'd' };
  const c = new ControlResalte({ ventana: w, memoria });
  c.agregarBoton(boton('3:0', { pg: izq, p: 3, registro: reg }));
  c.agregarBoton(boton('4:0', { pg: der, p: 4, registro: reg }));
  w.cb([{ isIntersecting: true, target: izq }, { isIntersecting: true, target: der }]);
  assert.ok(memoria.has('3:0') && memoria.has('4:0'));
  const n = reg.length;
  w.cb([{ isIntersecting: false, target: izq }]);
  assert.ok(!memoria.has('3:0') && memoria.has('4:0'));
  w.cb([{ isIntersecting: true, target: izq }]);
  assert.equal(reg.length, n + 4, 'solo suena el boton de la hoja que volvio (dos anillos)');
  c.parar();
});
await ok('los anillos de cada llegada siguen con sus topes: a lo mas 10 botones por pliego, ~4,5 s, y nunca con la pestaña escondida ni con «menos movimiento»', () => {
  const reg = [], pg = { id: 'h' };
  const w = ventana(), c = new ControlResalte({ ventana: w });
  for (let k = 0; k < 14; k++) c.agregarBoton(boton('5:' + k, { pg, y: k / 20, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(new Set(reg.filter((r) => r.a.kf[0] && r.a.kf[0].transform).map((r) => r.clave)).size, 10);
  acabar(reg);
  const antes = reg.length;
  w.cb([{ isIntersecting: false, target: pg }]);
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(new Set(reg.slice(antes).filter((r) => r.a.kf[0] && r.a.kf[0].transform).map((r) => r.clave)).size, 10, 'la segunda llegada tambien tiene su tren de 10');
  const maxRet = Math.max(...reg.slice(antes).map((r) => r.a.op.delay));
  assert.ok(maxRet <= 800 + 2300 + 420 + 210, 'el tren no pasa de unos 4,5 s en total');
  c.parar();
  const reg2 = [], w2 = ventana({ quieto: true }), c2 = new ControlResalte({ ventana: w2 }), pg2 = { id: 'q' };
  c2.agregarBoton(boton('6:0', { pg: pg2, registro: reg2 }));
  w2.cb([{ isIntersecting: true, target: pg2 }]); w2.cb([{ isIntersecting: false, target: pg2 }]); w2.cb([{ isIntersecting: true, target: pg2 }]);
  assert.equal(reg2.length, 0, 'con menos movimiento, ninguna llegada hace sonar nada');
  const reg3 = [], w3 = ventana({ escondida: true }), c3 = new ControlResalte({ ventana: w3 }), pg3 = { id: 'e' };
  c3.agregarBoton(boton('7:0', { pg: pg3, registro: reg3 }));
  w3.cb([{ isIntersecting: true, target: pg3 }]);
  assert.equal(reg3.length, 0, 'con la pestaña escondida, nada');
});
await ok('la tinta y el pincel de las notas siguen siendo UNA vez por hoja: volver a la hoja repite los anillos de los botones, no las notas', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  let capas = 0;
  const capa = { animate: () => { capas++; return { finished: Promise.resolve(), cancel() {} }; } };
  const caja = { isConnected: true, dataset: {}, querySelector: () => capa };
  c.agregar({ pg, caja, datos: { estilo: 'tinta' }, lugar: { x: 0, y: 0.1 } });
  c.agregarBoton(boton('8:0', { pg, y: 0.5, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(capas, 1);
  const anillosAntes = reg.length;
  w.cb([{ isIntersecting: false, target: pg }]);
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(capas, 1, 'la tinta no se repite');
  assert.ok(reg.length > anillosAntes, 'los anillos si');
  c.parar();
});
await ok('un tren cortado a medias (un reencuadernado por cambio de tamaño, o cerrar el libro) NO apunta los botones que aun no sonaron: suenan en el control nuevo', () => {
  const memoria = new Set(), reg = [], w = ventana(), pg = { id: 'h' };
  const c = new ControlResalte({ ventana: w, memoria });
  c.agregarBoton(boton('1:0', { pg, y: 0.1, registro: reg }));
  c.agregarBoton(boton('1:1', { pg, y: 0.2, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const antes = reg.length;
  assert.ok(memoria.has('1:0') && memoria.has('1:1'));
  c.parar();                                                    // se reencuaderna a mitad del tren: ninguno habia acabado
  assert.equal(memoria.size, 0, 'ninguno se queda apuntado');
  const w2 = ventana(), c2 = new ControlResalte({ ventana: w2, memoria }), pg2 = { id: 'h2' };
  c2.agregarBoton(boton('1:0', { pg: pg2, registro: reg }));
  c2.agregarBoton(boton('1:1', { pg: pg2, registro: reg }));
  w2.cb([{ isIntersecting: true, target: pg2 }]);
  assert.equal(reg.length, antes * 2, 'suenan otra vez, enteros');
  c2.parar();
});
await ok('pestaña escondida a mitad del tren: los anillos se cortan SIN apuntarse, y al volver suenan', () => {
  const w = ventana(), reg = [], pg = { id: 'h' };
  const c = new ControlResalte({ ventana: w });
  c.agregarBoton(boton('1:0', { pg, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const primeras = reg.length;
  assert.ok(primeras > 0 && c.memoria.has('1:0'));
  w.hidden = true; w.oyentes.visibilitychange();
  assert.ok(reg.every((r) => r.a.cancelada && r.el.quitado), 'cortados');
  assert.equal(c.memoria.has('1:0'), false, 'no se apunto: nadie los vio');
  w.hidden = false; w.oyentes.visibilitychange();
  assert.equal(reg.length, primeras * 2, 'al volver, el tren entero otra vez');
  c.parar();
});
await ok('tocar la hoja, una tecla o el foco calla los anillos pero SI los apunta (ya se invito)', () => {
  const w = ventana(), reg = [], pg = { id: 'h' };
  const c = new ControlResalte({ ventana: w });
  c.agregarBoton(boton('1:0', { pg, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const n0 = reg.length;
  c.pararAnillos();
  assert.ok(reg.every((r) => r.a.cancelada));
  assert.ok(c.memoria.has('1:0'));
  w.hidden = true; w.oyentes.visibilitychange(); w.hidden = false; w.oyentes.visibilitychange();
  assert.equal(reg.length, n0, 'ni al esconder y volver la pestaña vuelven a salir');
  c.parar();
});
await ok('«menos movimiento»: ningun anillo, pero la instruccion igual se coloca; con la pestaña escondida, tampoco, y al volver salen', () => {
  const reg = [], pg = { id: 'h' };
  let llego = 0;
  const q = new ControlResalte({ ventana: ventana({ quieto: true }) });
  q.agregarBoton(boton('1:0', { pg, registro: reg, alLlegar: () => { llego++; } }));
  q.mostrar(pg);
  assert.equal(reg.length, 0); assert.equal(llego, 1);
  q.parar();
  const w = ventana({ escondida: true }), c = new ControlResalte({ ventana: w }), pg2 = { id: 'h2' };
  c.agregarBoton(boton('2:0', { pg: pg2, registro: reg, alLlegar: () => { llego++; } }));
  w.cb([{ isIntersecting: true, target: pg2 }]);
  assert.equal(reg.length, 0, 'escondida: ninguno'); assert.equal(llego, 2, 'pero se coloca');
  w.hidden = false; w.oyentes.visibilitychange();
  assert.ok(reg.length > 0, 'al volver la pestaña, salen');
  c.parar();
});
await ok('dos hojas de un pliego: la de la izquierda primero, y el tren sigue por la de la derecha', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], izq = { id: 'i' }, der = { id: 'd' };
  c.agregarBoton(boton('5:0', { pg: der, p: 5, registro: reg }));
  c.agregarBoton(boton('4:0', { pg: izq, p: 4, registro: reg }));
  w.cb([{ isIntersecting: true, target: der }, { isIntersecting: true, target: izq }]);
  const esc = reg.filter((r) => r.a.kf[0] && r.a.kf[0].transform);
  assert.deepEqual([...new Set(esc.map((r) => r.clave))], ['4:0', '5:0']);
  assert.equal(esc.find((r) => r.clave === '5:0').a.op.delay - esc.find((r) => r.clave === '4:0').a.op.delay, 420);
  c.parar();
});
await ok('el tren de un pliego dura como mucho ~4,5 s: a lo mas 10 botones suenan, el paso baja de 420 ms, y todos quedan apuntados', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  for (let i = 0; i < 30; i++) c.agregarBoton(boton(`1:${i}`, { pg, y: i / 100, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const esc = reg.filter((r) => r.a.kf[0] && r.a.kf[0].transform);
  assert.equal(new Set(esc.map((r) => r.clave)).size, 10, 'solo suenan 10');
  assert.equal(c.memoria.size, 30, 'los 30 quedan apuntados (los 20 de mas no vuelven a invitarse tampoco)');
  const fin = Math.max(...reg.map((r) => r.a.op.delay + r.a.op.duration));
  assert.ok(fin <= 4600, 'el tren entero acaba en ~4,5 s: ' + fin);
  c.parar();
  /* con pocos botones, 420 ms; con 8, el paso se acorta para que quepan */
  const w2 = ventana(), c2 = new ControlResalte({ ventana: w2 }), reg2 = [], pg2 = { id: 'h2' };
  for (let i = 0; i < 8; i++) c2.agregarBoton(boton(`2:${i}`, { pg: pg2, y: i / 100, registro: reg2 }));
  w2.cb([{ isIntersecting: true, target: pg2 }]);
  const ini = [...new Set(reg2.filter((r) => r.a.kf[0] && r.a.kf[0].transform).map((r) => r.clave))].map((k) => reg2.find((r) => r.clave === k && r.a.kf[0].transform).a.op.delay);
  const pasos = ini.slice(1).map((d, i) => d - ini[i]);
  assert.ok(pasos.every((x) => Math.abs(x - pasos[0]) < 1e-6 && x <= 420 && x >= 200), 'mismo paso, entre 200 y 420: ' + pasos[0]);
  assert.ok(Math.max(...reg2.map((r) => r.a.op.delay + r.a.op.duration)) <= 4600);
  c2.parar();
});
await ok('si se toca la hoja los anillos se cancelan y se retiran; las notas no se tocan', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  c.agregarBoton(boton('1:0', { pg, registro: reg }));
  let notas = 0;
  c.animar({ cancel() { notas++; }, finished: new Promise(() => {}) });
  w.cb([{ isIntersecting: true, target: pg }]);
  c.pararAnillos();
  assert.ok(reg.length > 0 && reg.every((r) => r.a.cancelada && r.el.quitado));
  assert.equal(notas, 0, 'lo de las notas sigue');
  c.parar();
  assert.equal(notas, 1);
});
await ok('parar suelta todo: sin hojas vigiladas ni anillos, y un boton nuevo despues de parar no hace nada', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  c.agregarBoton(boton('1:0', { pg, registro: reg }));
  c.parar();
  assert.equal(w.observados.size, 0);
  c.agregarBoton(boton('1:1', { pg, registro: reg }));
  c.mostrar(pg);
  assert.equal(reg.length, 0);
});
await ok('las notas con tinta o pincel y los botones de una misma hoja salen en un solo tren: los anillos esperan a la tinta', () => {
  const R = null;
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  const cuenta = [];
  const capa = { animate: (kf, op) => { cuenta.push(op.delay); return { finished: Promise.resolve(), cancel() {} }; } };
  const caja = { isConnected: true, dataset: {}, querySelector: () => capa };
  c.agregar({ pg, caja, datos: { estilo: 'tinta' }, lugar: { x: 0, y: 0.1 } });
  c.agregar({ pg, caja, datos: { estilo: 'pincel' }, lugar: { x: 0, y: 0.2 } });
  c.agregarBoton(boton('1:0', { pg, y: 0.5, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const primero = reg.find((r) => r.a.kf[0] && r.a.kf[0].transform).a.op.delay;
  assert.ok(cuenta.length === 2 && primero > Math.max(...cuenta), 'los anillos salen despues de la tinta y del pincel');
  assert.equal(R, null);
  c.parar();
});

console.log('las reglas de los archivos');
const css = leer('src/styles/efecto-boton.css');
await ok('el CSS: anillos y pulso sin recibir toques; solo transform/opacity; curva de la casa; sin sonido', () => {
  assert.match(css, /\.flip__eb[^{]*\{[^}]*pointer-events: none/);
  assert.match(css, /\.eb-anillo[^{]*\{[^}]*pointer-events: none/);
  assert.match(css, /\.eb-pulso[^{]*\{[^}]*pointer-events: none/);
  assert.ok(!/\banimation:[^;]*\b(width|height|left|top|margin)\b/.test(css));
  assert.match(css, /cubic-bezier\(\.16, 1, \.3, 1\)/);
  assert.ok(!/@keyframes[^{]+\{[^}]*\b(width|height|left|top|margin)\s*:/.test(css.replace(/\s+/g, ' ')), 'nada que cambie la caja de un keyframe');
});
await ok('el CSS del brillo: estatico (sin animation ni transition), con la forma del boton, sin toques, oculto en colores forzados y al imprimir', () => {
  const regla = (sel) => { const i = css.indexOf(`\n${sel} {`); return i < 0 ? '' : css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i)); };
  const h = regla('.eb-halo');
  assert.ok(h, 'regla de .eb-halo');
  assert.match(h, /border-radius: var\(--eb-radio/);
  assert.match(h, /box-shadow: 0 0 \d+px \d+px var\(--eb-oro\)/);
  assert.match(h, /opacity: \.[1-4]\d?;/, 'tenue');
  assert.ok(!/animation|transition|transform/.test(h), 'quieto: nada se mueve');
  assert.match(h, /height: calc\(var\(--eb-cara/, 'solo la cara, no el escalon');
  assert.match(css, /\.flip__eb > \* \{[^}]*pointer-events: none/);
  const forzados = css.slice(css.indexOf('@media (forced-colors: active)'));
  assert.match(forzados, /\.eb-halo[^{]*\{[^}]*display: none/);
  assert.match(css, /@media print \{[^}]*\.eb-halo[^}]*display: none/);
  assert.match(css, /@keyframes eb-halo-gradual/);
  assert.match(css, /\.flip__eb-dice\[data-caja\].*box-shadow: 0 0 0 1px CanvasText/);
  /* con «menos movimiento» el halo NO se esconde */
  const reducido = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'), css.indexOf('@media (forced-colors: active)'));
  assert.ok(!/\.eb-halo/.test(reducido));
});
await ok('el CSS: «menos movimiento» (sin anillos ni pulso, la instruccion se queda) y colores forzados', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  const reducido = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reducido, /\.eb-anillo[^{]*\{[^}]*display: none/);
  assert.match(reducido, /\.eb-pulso[^{]*\{[^}]*display: none/);
  assert.ok(!/\.flip__eb-dice[^{]*\{[^}]*display: none/.test(reducido), 'la instruccion se queda');
  assert.match(css, /@media \(forced-colors: active\)/);
  const forzado = css.slice(css.indexOf('@media (forced-colors: active)'));
  assert.match(forzado, /CanvasText/);
  assert.match(forzado, /\.eb-anillo[^{]*\{[^}]*display: none/);
});
await ok('el CSS: la zona de toque (::before con las variables), el foco visible en el boton de antes y la instruccion tocable', () => {
  assert.match(css, /\[data-eb\]::before\s*\{[^}]*var\(--eb-t/);
  assert.match(css, /\[data-eb\]:not\(\.flip__boton\):focus-visible/);
  assert.match(css, /\.flip__eb-dice[^{]*\{[^}]*cursor: pointer/);
  assert.match(css, /\.flip__eb-dice > \*\s*\{[^}]*pointer-events: none/, 'los hijos de la instruccion no reciben el toque: la libreria de las hojas mira el elemento exacto');
  assert.match(css, /\[data-estado="hecho"\]/);
  assert.ok(!/data-estado="(responde|visto)"/.test(css), 'la respuesta no se va sola');
  assert.ok(!/flip__eb-dice\[data-estado="hecho"\][^{]*\{[^}]*pointer-events: none/.test(css), 'la respuesta se puede volver a tocar');
  assert.match(css, /\.flip__eb-dice::before\s*\{[^}]*calc\(50% - 12px\)/, 'la instruccion llega a 24 px de alto sin mover el renglon');
  assert.match(css, /\[data-eb\]:focus-visible\s*\{[^}]*z-index: 2/, 'el foco del boton queda sobre la instruccion');
  assert.match(css, /\.eb-tinte/);
  assert.ok(!/@keyframes eb-rotulo/.test(css), 'la respuesta aparece sin entrada');
});
await ok('el CSS en colores forzados: placa del sistema para la instruccion, foco grueso en Highlight, sin contorno en reposo', () => {
  const forzado = css.slice(css.indexOf('@media (forced-colors: active)'));
  assert.match(forzado, /\.flip__eb-dice\s*\{[^}]*forced-color-adjust: none[^}]*color: CanvasText[^}]*background: Canvas/);
  assert.match(forzado, /\.flip__boton:focus-visible::after\s*\{[^}]*outline: 3px solid Highlight/);
  assert.match(forzado, /\.eb-tinte/);
  assert.ok(!/^\s*\[data-eb\]\s*\{/m.test(forzado), 'ningun contorno en reposo');
});
await ok('el CSS se importa donde se importa resalte.css: Base.astro y el panel', () => {
  assert.match(leer('src/layouts/Base.astro'), /import '\.\.\/styles\/efecto-boton\.css';/);
  assert.match(leer('src/components/portal/Panel.astro'), /import '\.\.\/\.\.\/styles\/efecto-boton\.css';/);
});
await ok('los textos: las mismas claves en es y en, y ninguna vacia', () => {
  const claves = (l) => Object.keys(UI[l]).filter((k) => /^lector\.ef/.test(k) || ['lector.msgPromptCopiado', 'lector.copiadoPrompt', 'lector.msgTextoCopiado'].includes(k)).sort();
  assert.deepEqual(claves('es'), claves('en'));
  assert.ok(claves('es').length >= 14);
  for (const k of claves('es')) assert.ok(UI.es[k].length > 0 && UI.en[k].length > 0, k);
});
await ok('el lector usa todo esto: el sello se lee solo si hay ef, las capas van por el control comun y los nombres salen de la regla', () => {
  const s = sinComentarios(leer('src/scripts/site.js'));
  assert.match(s, /leerEfecto\(/);
  assert.match(s, /armarEfecto\(/);
  assert.match(s, /nombreDeBoton\(/);
  assert.match(s, /pararAnillos\(\)/);
  assert.match(s, /flipBox\.addEventListener\('keydown', callarAnillos, true\)/, 'una tecla calla los anillos');
  assert.match(s, /flipBox\.addEventListener\('focusin'[\s\S]{0,200}callarAnillos\(\)/, 'el foco en un boton calla los anillos');
  assert.match(s, /const anunciar = \(texto\) => \{\s*clearTimeout\(anunciarTimer\);\s*copiarEstado\.textContent = '';/, 'repetir el aviso: se borra y se vuelve a poner');
  assert.match(s, /agregarBoton|new leerResalte\.ControlResalte\(\{[^}]*memoria/);
  /* el aviso de copiar dice «Prompt copiado» y el de abrir, «Se abrió en otra pestaña»: por la zona de estado de siempre */
  assert.match(s, /anuncioDe\(/);
});
await ok('los archivos nuevos quedan en LF', () => {
  for (const f of ['src/scripts/lector/efectoBotonLector.js', 'src/scripts/lector/resalteLector.js', 'src/scripts/site.js', 'src/styles/efecto-boton.css', 'src/i18n/ui.js', 'tools/test-efecto-boton-lector.mjs']) assert.ok(!leer(f).includes('\r'), f);
});

console.log('segunda ronda de revision (E3): halo en papeles de color, copia fallida, anillos tras el toque, presupuesto de anillos');
await ok('el halo en un papel de color (crema, salmon, pizarra): el lector marca `papelMedio` si la luminancia esta entre .18 y .88; el claro y el oscuro de siempre no', () => {
  assert.equal(typeof L.esPapelMedio, 'function');
  const casos = { '#fbf8f1': false, '#ffffff': false, '#f6f3ea': false, '#1d2e1f': false, '#000000': false, '#f7e8a4': true, '#f2c6b4': true, '#7f91b8': true, '#8f8f8f': true };
  for (const [pf, esperado] of Object.entries(casos)) {
    assert.equal(L.esPapelMedio(pf), esperado, pf + ' L=' + L.luminancia(pf).toFixed(3));
    const { api } = ARMA(falso(), { aspecto: B.aspectoDeCodigo(B.codigoDeAspecto({ ...ASP, ef: 0, pf })) });
    assert.equal(api.caja.dataset.papelMedio, esperado ? '1' : undefined, pf);
  }
  for (const pf of [undefined, 'red', '#12345', 5]) assert.equal(L.esPapelMedio(pf), false, String(pf));
  /* sobre un papel medio frio u oscuro (pizarra) el brillo usa un oro claro; el de los anillos no cambia */
  const pizarra = ARMA(falso(), { aspecto: B.aspectoDeCodigo(B.codigoDeAspecto({ ...ASP, ef: 0, pf: '#7f91b8' })) }).api.caja;
  assert.equal(pizarra.pr['--eb-brillo'], '#f0d29a');
  assert.equal(pizarra.pr['--eb-oro'], L.colorDeOro('#7f91b8'), 'los anillos siguen con su oro, elegido contra el papel');
  const crema = ARMA(falso(), { aspecto: B.aspectoDeCodigo(B.codigoDeAspecto({ ...ASP, ef: 0, pf: '#f7e8a4' })) }).api.caja;
  assert.equal(crema.pr['--eb-brillo'], undefined, 'en crema el oro de siempre (el oscuro) ya se ve');
});
await ok('CSS del halo en papel medio: un resplandor de dos capas (no un borde), opacidad de .65 o menos, quieto, y se esconde con mas contraste, colores forzados e impresion', () => {
  const regla = (sel) => { const i = css.indexOf(`\n${sel} {`); return i < 0 ? '' : css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i)); };
  const m = regla('.flip__eb[data-papel-medio] .eb-halo');
  assert.ok(m, 'regla del halo en papel medio');
  assert.match(m, /box-shadow: 0 0 6px 2px var\(--eb-brillo, var\(--eb-oro\)\), 0 0 16px 3px var\(--eb-brillo, var\(--eb-oro\)\)/);
  const op = Number(/opacity: (\.?\d*\.?\d+)/.exec(m)[1]);
  assert.ok(op > 0.42 && op <= 0.65, 'mas marcado que el base, nunca mas de .65: ' + op);
  assert.ok(!/animation|transition|transform/.test(m));
  assert.match(css, /@media \(prefers-contrast: more\) \{[^}]*\.eb-halo[^}]*display: none/);
});
await ok('si no se pudo copiar, la linea de la instruccion lo dice 3 s («No se pudo copiar. Toca otra vez», es y en) y luego vuelve la instruccion', async () => {
  assert.equal(L.FALLA_MS, 3000);
  assert.equal(es('efFalla'), 'No se pudo copiar. Toca otra vez');
  assert.equal(en('efFalla'), 'Couldn’t copy. Tap again');
  const doc = falso(), { api, memoria } = ARMA(doc);
  api.colocar();
  const texto = () => api.dice.querySelector('.eb-t').textContent;
  assert.equal(texto(), 'Haz clic para copiar');
  assert.equal(api.fallar(25), true, 'hay linea donde decirlo');
  assert.equal(texto(), 'No se pudo copiar. Toca otra vez');
  assert.equal(api.dice.dataset.estado, 'falla');
  assert.equal(api.dice.dataset.listo, '');
  assert.equal(memoria.tocados.size, 0, 'no cuenta como tocado');
  await dormir(60);
  assert.equal(texto(), 'Haz clic para copiar', 'vuelve la instruccion');
  assert.equal(api.dice.dataset.estado, undefined);
  /* tocarla otra vez sigue siendo tocar el boton (la libreria no la cambia) */
  /* un exito antes de que acabe cancela el regreso: queda la respuesta */
  assert.equal(api.fallar(25), true);
  api.responder(true);
  await dormir(60);
  assert.equal(texto(), 'Ya puedes pegarlo');
  assert.equal(api.dice.dataset.estado, 'hecho');
  /* un fallo tras una respuesta: dice la falla y vuelve a la respuesta */
  assert.equal(api.fallar(25), true);
  assert.equal(texto(), 'No se pudo copiar. Toca otra vez');
  await dormir(60);
  assert.equal(texto(), 'Ya puedes pegarlo');
  assert.equal(api.dice.dataset.estado, 'hecho');
  api.parar();
});
await ok('copia fallida sin linea donde decirlo (instruccion apagada, o solo cabia debajo): `fallar` dice false (el aviso de siempre lo dice) y no deja nada', () => {
  const doc = falso();
  const sin = ARMA(doc, { ef: { categoria: 'texto', instruccion: false, anillos: true } }).api;
  sin.colocar();
  assert.equal(sin.fallar(), false);
  assert.equal(sin.dice.dataset.estado, undefined);
  const w = ARMA(doc).api;
  w.dice.medida.ancho = 900; w.dice.medida.alto = 200; w.colocar();
  assert.equal(w.sinSitio, true);
  assert.equal(w.fallar(), false);
});
await ok('site.js: una copia fallida de un boton con efectos se dice UNA vez (la linea de la instruccion y la zona de estado; el aviso de abajo solo si no hubo linea)', () => {
  const s = sinComentarios(leer('src/scripts/site.js'));
  const i = s.indexOf('const avisarCopia = (bien, boton) =>');
  const c = s.slice(i, s.indexOf('/* Abrir una pagina web con efectos', i) > 0 ? s.indexOf('/* Abrir una pagina web con efectos', i) : i + 4000);
  assert.match(c, /mano\.fallar\(\)/);
  assert.match(c, /anunciar\(tl\('efFalla'\)\)/);
  assert.match(c, /decir\(tl\('msgNo'\), 4200\)/, 'sin linea: el aviso de siempre');
});
await ok('los anillos salen en CADA llegada, se haya tocado el boton o no: tocarlo no los quita (quien arma el boton no lo decide al armarlo)', () => {
  const doc = falso(), llamadas = [];
  const control = { agregarBoton: (b) => llamadas.push(b) };
  const memoria = { tocados: new Set(['1:0']) };
  const { api } = ARMA(doc, { memoria, controlResalte: control });
  assert.equal(llamadas.length, 1);
  assert.equal(typeof llamadas[0].anillo, 'function', 'un boton ya tocado sigue con anillos');
  assert.ok(llamadas[0].escala);
  const b = ARMA(doc, { controlResalte: control }); b.api.colocar(); b.api.responder(true);
  assert.equal(typeof llamadas[1].anillo, 'function');
  /* con la instruccion apagada o sin anillos en el libro: sin anillos, como siempre */
  ARMA(doc, { ef: { categoria: 'texto', instruccion: true, anillos: false }, controlResalte: control });
  assert.equal(llamadas[2].anillo, null);
  const f = sinComentarios(leer('src/scripts/lector/efectoBotonLector.js'));
  assert.ok(!/const conAnillos = [^;]*tocados/.test(f), 'sin la puerta de `tocados` para los anillos');
});
await ok('presupuesto de anillos por pliego: del primer arranque al fin del ultimo anillo no pasan de ~4,7 s, contando el retraso de las notas y las dos hojas', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], izq = { id: 'i' }, der = { id: 'd' };
  for (let k = 0; k < 5; k++) c.agregarBoton(boton('1:' + k, { pg: izq, y: 0.1 * k, p: 1, registro: reg }));
  for (let k = 0; k < 5; k++) c.agregarBoton(boton('2:' + k, { pg: der, y: 0.1 * k, p: 2, registro: reg }));
  const nota = () => ({ dataset: {}, isConnected: true, querySelector: () => null });
  for (let k = 0; k < 30; k++) c.agregar({ pg: der, caja: nota(), datos: { estilo: 'tinta' }, lugar: { x: 0, y: k / 30 }, p: 2 });
  w.cb([{ isIntersecting: true, target: izq }, { isIntersecting: true, target: der }]);
  const esc = reg.filter((r) => r.a.kf[0] && r.a.kf[0].transform);
  assert.equal(esc.length, 20, 'los 10 botones suenan, dos anillos cada uno');
  const ini = Math.min(...esc.map((r) => r.a.op.delay)), fin = Math.max(...esc.map((r) => r.a.op.delay + r.a.op.duration));
  assert.ok(fin - ini <= 4700 + 1, `del primero al ultimo: ${fin - ini} ms`);
  c.parar();
});
await ok('el presupuesto no cambia lo de siempre: sin notas, 8 botones en una hoja siguen a 329 ms y 420 ms entre uno y otro (los de uno o dos botones)', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], pg = { id: 'h' };
  for (let k = 0; k < 8; k++) c.agregarBoton(boton('1:' + k, { pg, y: 0.1 * k, registro: reg }));
  w.cb([{ isIntersecting: true, target: pg }]);
  const esc = reg.filter((r) => r.a.kf[0] && r.a.kf[0].transform);
  const d = [...new Set(esc.map((r) => r.clave))].map((k) => esc.find((r) => r.clave === k).a.op.delay);
  assert.ok(Math.abs((d[1] - d[0]) - 328.57) < 1);
  c.parar();
});
await ok('al salir una hoja de la vista se cancelan en el acto los anillos que iban en camino (y se retiran); los de la otra hoja siguen', () => {
  const w = ventana(), c = new ControlResalte({ ventana: w }), reg = [], izq = { id: 'i' }, der = { id: 'd' };
  c.agregarBoton(boton('1:0', { pg: izq, p: 1, registro: reg }));
  c.agregarBoton(boton('2:0', { pg: der, p: 2, registro: reg }));
  w.cb([{ isIntersecting: true, target: izq }, { isIntersecting: true, target: der }]);
  assert.ok(reg.length >= 8);
  w.cb([{ isIntersecting: false, target: izq }]);
  const de = (clave) => reg.filter((r) => r.clave === clave);
  assert.ok(de('1:0').length > 0 && de('1:0').every((r) => r.a.cancelada && r.el.quitado), 'los de la hoja que salio, cancelados y retirados');
  assert.ok(de('2:0').every((r) => !r.a.cancelada && !r.el.quitado), 'los de la otra hoja siguen');
  assert.equal(c.anillosVivos.size, de('2:0').length / 2);
  c.parar();
});

await ok('las ondas personalizadas usan su duración y color; la marca se desactiva al salir la hoja', () => {
  const w = ventana(), reloj = new ControlResalte({ ventana: w });
  const aspecto = { ...ASP, ef: 0, ob: '450:aab123,1600:2080fe,9,12' };
  const { pg, api } = ARMA(falso(), { aspecto, controlResalte: reloj });
  const marca = api.caja.querySelector('.eb-acento');
  assert.equal(marca.dataset.estilo, 'contorno');
  assert.equal(marca.pr['--eb-cada'], '12s');
  assert.equal(api.dice.dataset.caja, '');
  w.cb([{ isIntersecting: true, target: pg }]);
  assert.equal(marca.dataset.activa, '');
  const boton = reloj.botones[0];
  assert.deepEqual([boton.anillo(0).style.borderColor, boton.anillo(1).style.borderColor], ['#aab123', '#2080fe']);
  w.cb([{ isIntersecting: false, target: pg }]);
  assert.equal(marca.dataset.activa, undefined);
  reloj.parar();
});

await ok('las ondas personalizadas salen en orden y respetan el presupuesto del pliego', () => {
  const w = ventana(), reloj = new ControlResalte({ ventana: w }), pg = { id: 'p' }, registro = [];
  for (let i = 0; i < 10; i++) {
    reloj.agregarBoton({ ...boton(String(i), { pg, y: i / 10, registro }), duraciones: [250, 2000] });
  }
  reloj.anillar(pg, { k: 0, max: 10, paso: 420, base: reloj.inicioDe(pg) });
  const ondas = registro.filter(({ a }) => a.kf[0]?.transform);
  assert.ok(ondas.length > 0 && ondas.length < 20);
  for (let i = 0; i < ondas.length; i += 2) {
    const [uno, dos] = ondas.slice(i, i + 2).map(({ a }) => a.op);
    assert.equal(dos.delay - uno.delay, 210);
    assert.deepEqual([uno.duration, dos.duration], [250, 2000]);
    assert.ok(dos.delay + dos.duration <= ondas[0].a.op.delay + 4700);
  }
  reloj.parar();
});

console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
