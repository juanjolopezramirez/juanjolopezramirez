/* PRUEBA: la Biblia que elige quien lee (lector/versionGuardada.js) y las pastillas «Sencillo · Viva · 1909» de la hoja de una cita
   (lector/hojaNota.js, llenarCita), con un document de mentira y los archivos de verdad de public/biblia.

     node tools/test-version-biblia.mjs

   Cubre: lo guardado vacio, invalido, manipulado o que lanza error (modo privado); BES por defecto; el selector solo en español;
   elegir recarga el pasaje y lo guarda; la Viva lleva el credito de Biblica con sus enlaces; los versiculos unidos «11-12»; un
   versiculo que la Biblia elegida no tiene (3 Juan 1:15) avisa y deja las pastillas a la vista. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let bien = 0, mal = 0;
const ok = async (n, f) => { try { await f(); bien++; console.log('  ok  ', n); } catch (e) { mal++; console.log('  MAL ', n, '\n      ', String(e && e.message).split('\n').slice(0, 8).join('\n       ')); } };

/* ---- un document de mentira: guarda lo que se escribe; innerHTML no existe (si alguien lo usa, revienta) ---- */
class Nodo {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.attrs = {}; this.dataset = {}; this.className = ''; this.oyentes = {}; this._t = ''; this.style = { setProperty() {}, removeProperty() {} }; this.parent = null; }
  set innerHTML(_) { throw new Error('innerHTML'); }
  set textContent(v) { this._t = String(v); this.children.forEach((c) => { c.parent = null; }); this.children = []; }
  get textContent() { return this._t + this.children.map((c) => c.textContent).join(''); }
  get isConnected() { return true; }
  get firstElementChild() { return this.children.find((c) => c instanceof Nodo) || null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...xs) { for (const x of xs) this.appendChild(typeof x === 'string' ? new Texto(x) : x); }
  appendChild(x) { x.parent = this; this.children.push(x); return x; }
  replaceChildren(...xs) { this._t = ''; this.children = []; this.append(...xs); }
  addEventListener(t, f) { (this.oyentes[t] ||= []).push(f); }
  dispara(t) { (this.oyentes[t] || []).forEach((f) => f({ target: this })); }
  focus() {}
  todos(f, out = []) { for (const c of this.children) if (c instanceof Nodo) { if (f(c)) out.push(c); c.todos(f, out); } return out; }
  conClase(cl) { return this.todos((n) => n.className.split(' ').includes(cl)); }
  /* las pastillas: un radio por version, y al marcar uno se desmarcan los otros de su grupo, como el navegador */
  marca() { const g = this.name; this.checked = true; if (this.raiz) this.raiz.todos((n) => n.tagName === 'INPUT' && n.name === g && n !== this).forEach((n) => { n.checked = false; }); this.dispara('change'); }
}
class Texto { constructor(t) { this._t = String(t); this.parent = null; } get textContent() { return this._t; } }
globalThis.document = { createElement: (t) => new Nodo(t), createElementNS: (ns, t) => new Nodo(t), createTextNode: (t) => new Texto(t) };

/* ---- un localStorage de mentira (y uno que lanza, como el modo privado) ---- */
const memoria = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };
const quePeta = { getItem() { throw new DOMException('denegado', 'SecurityError'); }, setItem() { throw new DOMException('lleno', 'QuotaExceededError'); } };
const ponerAlmacen = (a) => Object.defineProperty(globalThis, 'localStorage', { value: a, configurable: true, writable: true });

/* ---- fetch de mentira: lee public/ ---- */
const pedidas = [];
globalThis.fetch = async (url) => {
  pedidas.push(String(url));
  try { const t = fs.readFileSync(path.join(raiz, 'public', String(url).replace(/^\//, ''))); return { ok: true, headers: { get: () => String(t.length) }, text: async () => t.toString('utf8') }; } catch { return { ok: false }; }
};

const { versionGuardada, guardarVersion, clave } = await import('../src/scripts/lector/versionGuardada.js');
const { VERSIONES_DE, versionPorDefecto, versionValida, NOMBRE_VERSION, ATRIBUCION, versionDeIdioma } = await import('../src/scripts/lector/notaTexto.js');
const { llenarCita, lineaAtribucion } = await import('../src/scripts/lector/hojaNota.js');
const { UI } = await import('../src/i18n/ui.js');
const tl = (idioma) => (k) => UI[idioma]['lector.' + k] || UI.es['lector.' + k] || k;

console.log('la version guardada');
await ok('listas blancas: español Sencillo, Viva, 1909 (BES primero); ingles solo la WEB', () => {
  assert.deepEqual([...VERSIONES_DE.es], ['bes', 'onbv', 'rv1909']);
  assert.deepEqual([...VERSIONES_DE.en], ['web']);
  assert.equal(versionPorDefecto('es'), 'bes');
  assert.equal(versionPorDefecto('en'), 'web');
  assert.equal(versionPorDefecto('fr'), 'bes');
  assert.equal(versionValida('es', 'onbv'), 'onbv');
  assert.equal(versionValida('es', 'web'), 'bes');
  assert.equal(versionValida('en', 'bes'), 'web');
  for (const v of ['bes', 'onbv', 'rv1909', 'web']) assert.ok(NOMBRE_VERSION[v], v);
  /* la de siempre (el Taller) no cambia */
  assert.equal(versionDeIdioma('es'), 'rv1909');
  assert.equal(versionDeIdioma('en'), 'web');
});
await ok('sin nada guardado: BES; guardar y volver a leer; la clave es una por idioma', () => {
  const a = memoria();
  assert.equal(versionGuardada('es', a), 'bes');
  assert.equal(guardarVersion('es', 'onbv', a), true);
  assert.equal(a.m.get('biblia.es'), 'onbv');
  assert.equal(versionGuardada('es', a), 'onbv');
  assert.equal(versionGuardada('en', a), 'web');
  assert.equal(clave('en'), 'biblia.en');
  assert.equal(clave('xx'), 'biblia.es');
});
await ok('lo guardado vacio, invalido o manipulado no vale: BES; solo cuenta una de la lista de ese idioma', () => {
  for (const malo of ['', ' ', 'onbv ', 'ONBV', 'kjv', 'web', '__proto__', 'constructor', 'bes,onbv', '<b>bes</b>', 'rv1909\n', '1', 'null', 'undefined', 'a'.repeat(5000)]) {
    const a = memoria(); a.m.set('biblia.es', malo);
    assert.equal(versionGuardada('es', a), 'bes', JSON.stringify(malo).slice(0, 30));
  }
  const b = memoria(); b.m.set('biblia.en', 'bes'); assert.equal(versionGuardada('en', b), 'web');
  for (const raro of [null, undefined, 42, {}, { getItem: () => 7 }, { getItem: () => ({}) }, { getItem: () => null }, { getItem: 'x' }]) assert.equal(versionGuardada('es', raro), 'bes');
});
await ok('modo privado: leer o guardar lanzan error y no sube nada; queda BES y guardar dice que no', () => {
  assert.equal(versionGuardada('es', quePeta), 'bes');
  assert.equal(guardarVersion('es', 'onbv', quePeta), false);
  assert.equal(guardarVersion('es', 'web', memoria()), false, 'una que no es de ese idioma');
  assert.equal(guardarVersion('es', '<script>', memoria()), false);
  assert.equal(guardarVersion('es', undefined, memoria()), false);
  assert.equal(guardarVersion('es', 'bes', null), false);
});
await ok('sin almacen pasado: usa el localStorage del aparato, o BES si falta o lanza al tocarlo', () => {
  const a = memoria(); ponerAlmacen(a);
  assert.equal(guardarVersion('es', 'rv1909'), true);
  assert.equal(versionGuardada('es'), 'rv1909');
  ponerAlmacen(quePeta);
  assert.equal(versionGuardada('es'), 'bes');
  assert.equal(guardarVersion('es', 'onbv'), false);
  Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('bloqueado'); }, configurable: true });
  assert.equal(versionGuardada('es'), 'bes');
  assert.equal(guardarVersion('es', 'onbv'), false);
  ponerAlmacen(undefined);
  assert.equal(versionGuardada('es'), 'bes');
});

console.log('las pastillas en la hoja de una cita');
const hacer = (lang = 'es') => {
  const raizN = new Nodo('div');
  const caja = new Nodo('div'), estado = new Nodo('p'), pie = new Nodo('p'), extra = new Nodo('div');
  raizN.append(caja, estado, pie, extra);
  const poner = (n) => { n.raiz = raizN; n.children.forEach((c) => c instanceof Nodo && poner(c)); };
  return { raizN, caja, estado, pie, extra, poner, lang };
};
const abrir = async (nota, lang = 'es') => {
  const x = hacer(lang);
  await llenarCita({ nota, idioma: lang, tl: tl(lang), base: '/', caja: x.caja, estado: x.estado, pie: x.pie, extra: x.extra });
  x.poner(x.raizN);
  return x;
};
const radios = (x) => x.extra.todos((n) => n.tagName === 'INPUT');
const esperar = () => new Promise((r) => setTimeout(r, 30));
const jn = { k: 'c', r: 'JHN.3.16' };

await ok('en español: tres pastillas en un fieldset con leyenda, BES marcada, y el pasaje es el de la BES', async () => {
  ponerAlmacen(memoria());
  const x = await abrir(jn);
  const r = radios(x);
  assert.deepEqual(r.map((n) => n.value), ['bes', 'onbv', 'rv1909']);
  assert.deepEqual(r.map((n) => n.checked), [true, false, false]);
  assert.ok(r.every((n) => n.type === 'radio' && n.name === r[0].name), 'un solo grupo');
  assert.deepEqual(r.map((n) => n.attrs['aria-label']), ['La Biblia en Español Sencillo 2026', 'Biblica® Open Nueva Biblia Viva™', 'Reina-Valera 1909']);
  assert.equal(x.extra.todos((n) => n.tagName === 'FIELDSET').length, 1);
  assert.equal(x.extra.todos((n) => n.tagName === 'LEGEND')[0].textContent, 'Léelo con otra Biblia');
  assert.deepEqual(x.extra.conClase('lector__nota-pastilla-t').map((n) => n.textContent), ['Sencillo', 'Viva', '1909']);
  assert.ok(x.caja.textContent.includes('Porque de tal manera amó Dios al mundo, que dio a su Hijo único'));
  assert.equal(x.pie.textContent, 'La Biblia en Español Sencillo 2026');
  assert.ok(x.pie.conClase('lector__nota-atrib').length === 0, 'la BES es dominio publico: sin credito en la linea');
});
await ok('tocar «Viva»: se pide el pasaje en la ONBV, se guarda y la linea de Biblica con sus enlaces (y el Aviso completo, en el sitio) sale bajo el pasaje', async () => {
  const a = memoria(); ponerAlmacen(a);
  const x = await abrir(jn);
  radios(x)[1].marca();
  await esperar();
  assert.equal(a.m.get('biblia.es'), 'onbv');
  assert.ok(pedidas.at(-1).endsWith('/biblia/onbv/43-JHN.json'), pedidas.at(-1));
  assert.ok(x.caja.textContent.includes('Dios amó tanto al mundo'));
  assert.ok(x.pie.textContent.startsWith('Biblica® Open Nueva Biblia Viva™'));
  const [atrib] = x.pie.conClase('lector__nota-atrib');
  assert.ok(atrib, 'la linea de atribucion esta');
  assert.ok(atrib.textContent.includes('© 2006, 2008 Biblica, Inc.'));
  const enlaces = atrib.conClase('lector__nota-enlace');
  assert.deepEqual(enlaces.map((n) => n.href), ['https://creativecommons.org/licenses/by-sa/4.0', 'https://www.biblica.com', 'https://open.bible', '/biblia/onbv/LICENCIA.txt']);
  assert.deepEqual(enlaces.map((n) => n.textContent), ['CC BY-SA 4.0', 'biblica.com', 'open.bible', 'Aviso']);
  assert.ok(enlaces.every((n) => n.target === '_blank' && n.rel === 'noopener noreferrer' && n.referrerPolicy === 'no-referrer'), 'enlaces de fuera sin decir de donde se viene');
  assert.deepEqual(radios(x).map((n) => n.checked), [false, true, false]);
  assert.equal(x.extra.conClase('lector__nota-version-dice')[0].textContent, 'La cuenta con sus propias palabras, como una historia.');
});
await ok('la eleccion queda guardada: la siguiente cita abre ya en esa Biblia, con su credito, y «1909» quita el credito', async () => {
  const a = memoria(); a.m.set('biblia.es', 'onbv'); ponerAlmacen(a);
  const x = await abrir({ k: 'c', r: 'PSA.23.1' });
  assert.deepEqual(radios(x).map((n) => n.checked), [false, true, false]);
  assert.equal(x.pie.conClase('lector__nota-atrib').length, 1);
  radios(x)[2].marca();
  await esperar();
  assert.equal(a.m.get('biblia.es'), 'rv1909');
  assert.equal(x.pie.textContent, 'Reina-Valera 1909');
  assert.equal(x.pie.conClase('lector__nota-atrib').length, 0);
  assert.ok(x.caja.textContent.includes('Jehová es mi pastor'));
});
await ok('modo privado: se puede elegir aunque no se guarde (esa pagina sigue con la elegida)', async () => {
  ponerAlmacen(quePeta);
  const x = await abrir(jn);
  assert.deepEqual(radios(x).map((n) => n.checked), [true, false, false]);
  radios(x)[1].marca();
  await esperar();
  assert.ok(x.caja.textContent.includes('Dios amó tanto al mundo'));
});
await ok('versiculos unidos de la Viva: «11-12» con un solo texto (Genesis 1:11)', async () => {
  ponerAlmacen(memoria());
  const x = await abrir({ k: 'c', r: 'GEN.1.10-13' });
  radios(x)[1].marca();
  await esperar();
  const nums = x.caja.conClase('lector__nota-v').map((n) => n.textContent);
  assert.deepEqual(nums, ['10', '11-12', '13']);
  const t = x.caja.textContent;
  assert.equal(t.split('Que de la tierra brote toda clase de vegetación').length - 1, 1, 'el texto del 11-12 va una vez');
  /* en un pasaje de varios capitulos el numero lleva su capitulo */
  const y = await abrir({ k: 'c', r: 'GEN.1.11-2.1' });
  radios(y)[1].marca();
  await esperar();
  assert.equal(y.caja.conClase('lector__nota-v')[0].textContent, '1:11-12');
});
await ok('un versiculo que la Biblia elegida no tiene (3 Juan 1:15): aviso con las pastillas a la vista; en la Viva, si esta', async () => {
  ponerAlmacen(memoria());
  const x = await abrir({ k: 'c', r: '3JN.1.15' });
  assert.equal(x.estado.textContent, 'En esta Biblia, este versículo tiene otro número.');
  assert.equal(x.caja.textContent, '');
  assert.equal(radios(x).length, 3, 'las pastillas siguen ahi para cambiar');
  radios(x)[1].marca();
  await esperar();
  assert.equal(x.estado.textContent, '');
  assert.ok(x.caja.textContent.length > 10);
  assert.deepEqual(x.caja.conClase('lector__nota-v').map((n) => n.textContent), ['15']);
  radios(x)[2].marca();
  await esperar();
  assert.equal(x.estado.textContent, 'En esta Biblia, este versículo tiene otro número.');
  assert.equal(x.pie.textContent, '');
});
await ok('el rojo de Jesus sigue a la Biblia elegida (Juan 3:10 en la Viva: desde la raya de dialogo)', async () => {
  ponerAlmacen(memoria());
  const x = await abrir({ k: 'c', r: 'JHN.3.10' });
  radios(x)[1].marca();
  await esperar();
  assert.deepEqual(x.caja.conClase('lector__nota-jesus').map((n) => n.textContent.trim()), ['―Tú eres maestro de Israel, ¿y no sabes estas cosas?']);
  radios(x)[0].marca();
  await esperar();
  assert.deepEqual(x.caja.conClase('lector__nota-jesus').map((n) => n.textContent.trim()), ['¿Tú eres maestro de Israel, y no sabes estas cosas?']);
});
await ok('al cambiar de Biblia el pasaje de antes se queda (apagado, aria-busy) hasta que llega el nuevo; «Buscando» solo la primera vez; la frase de la version cambia al llegar', async () => {
  ponerAlmacen(memoria());
  const nuevo = { k: 'c', r: 'ISA.53.5' };            // un libro que la Viva aun no ha cargado: la respuesta tarda de verdad
  const x = await abrir(nuevo);
  const antes = x.caja.firstElementChild;
  const pieAntes = x.pie.textContent;
  assert.ok(antes && antes.textContent.length > 10);
  /* la siguiente respuesta tarda: se puede mirar lo que hay mientras viene */
  const real = globalThis.fetch;
  let suelta; const espera = new Promise((r) => { suelta = r; });
  globalThis.fetch = async (u) => { await espera; return real(u); };
  try {
  radios(x)[1].marca();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(x.caja.firstElementChild, antes, 'el pasaje de antes sigue ahi');
  assert.equal(antes.getAttribute('aria-busy'), 'true');
  assert.equal(x.pie.textContent, pieAntes, 'el nombre tampoco se vacia');
  assert.equal(x.estado.conClase('lector__nota-cargando').length, 0, 'sin «Buscando el texto…» si ya hay pasaje');
  assert.equal(x.extra.conClase('lector__nota-version-dice')[0].textContent, 'La más fácil de leer, con palabras de hoy.', 'la frase no cambia antes de tiempo');
  } finally { suelta(); globalThis.fetch = real; }
  await esperar();
  assert.notEqual(x.caja.firstElementChild, antes);
  assert.equal(x.caja.firstElementChild.getAttribute('aria-busy'), null);
  assert.equal(x.caja.getAttribute('aria-busy'), null);
  assert.equal(x.extra.conClase('lector__nota-version-dice')[0].textContent, 'La cuenta con sus propias palabras, como una historia.');
});
await ok('la primera carga si dice «Buscando el texto…»', async () => {
  ponerAlmacen(memoria());
  const real = globalThis.fetch;
  let suelta; const espera = new Promise((r) => { suelta = r; });
  globalThis.fetch = async (u) => { await espera; return real(u); };
  const x = hacer();
  let p;
  try {
  p = llenarCita({ nota: { k: 'c', r: 'ROM.8.1' }, idioma: 'es', tl: tl('es'), base: '/', caja: x.caja, estado: x.estado, pie: x.pie, extra: x.extra });
  assert.equal(x.estado.conClase('lector__nota-cargando').length, 1);
  } finally { suelta(); globalThis.fetch = real; }
  await p;
  assert.equal(x.estado.textContent, '');
});
await ok('el orden de la hoja: avisos del pasaje primero y «Léelo con otra Biblia» al final', async () => {
  ponerAlmacen(memoria());
  const x = await abrir({ k: 'c', r: 'PSA.119.1-176', rv: 'NVI' });
  const hijos = x.extra.children.filter((c) => c instanceof Nodo);
  assert.equal(hijos.length, 2);
  assert.ok(hijos[0].className.includes('lector__nota-resto'), 'primero los avisos');
  assert.ok(hijos[0].textContent.length > 0, 'hay aviso de pasaje recortado');
  assert.equal(hijos[1].tagName, 'FIELDSET', 'al final las pastillas');
});
await ok('dos elecciones seguidas: manda la ultima (una respuesta que llega tarde no pinta)', async () => {
  ponerAlmacen(memoria());
  const x = await abrir(jn);
  radios(x)[1].marca(); radios(x)[2].marca();
  await esperar();
  assert.equal(x.pie.textContent, 'Reina-Valera 1909');
  assert.equal(x.caja.conClase('lector__nota-pasaje').length, 1);
});
await ok('en ingles no hay pastillas: solo la WEB, sin credito ni nada guardado', async () => {
  const a = memoria(); ponerAlmacen(a);
  const x = await abrir({ k: 'c', r: 'JHN.3.16' }, 'en');
  assert.equal(radios(x).length, 0);
  assert.equal(x.extra.todos((n) => n.tagName === 'FIELDSET').length, 0);
  assert.equal(x.pie.textContent, 'World English Bible');
  assert.equal(a.m.size, 0);
});
await ok('pasajeDeNota sin version (el Taller) sigue en la 1909, y una version que no es del idioma se ignora', async () => {
  const { pasajeDeNota } = await import('../src/scripts/lector/pasajeNota.js');
  assert.equal((await pasajeDeNota(jn, 'es', { base: '/' })).version, 'rv1909');
  assert.equal((await pasajeDeNota(jn, 'es', { base: '/', version: 'web' })).version, 'rv1909');
  assert.equal((await pasajeDeNota(jn, 'en', { base: '/', version: 'bes' })).version, 'web');
  assert.equal((await pasajeDeNota(jn, 'es', { base: '/', version: '__proto__' })).version, 'rv1909');
  assert.equal((await pasajeDeNota(jn, 'es', { base: '/', version: 'onbv' })).atribucion, ATRIBUCION.onbv);
  assert.equal((await pasajeDeNota(jn, 'es', { base: '/', version: 'bes' })).atribucion, null);
});
await ok('la linea de atribucion es solo texto y enlaces de la lista (nada de HTML)', () => {
  const l = lineaAtribucion(ATRIBUCION.onbv);
  assert.equal(l.textContent, '© 2006, 2008 Biblica, Inc. · CC BY-SA 4.0 · biblica.com · open.bible · Aviso');
  for (const e of ATRIBUCION.onbv.enlaces.filter((x) => x.href)) assert.match(e.href, /^https:\/\/(creativecommons\.org\/licenses\/by-sa\/4\.0|www\.biblica\.com|open\.bible)$/);
  /* el Aviso respeta la base del sitio */
  assert.equal(lineaAtribucion(ATRIBUCION.onbv, '/sitio/').conClase('lector__nota-enlace').at(-1).href, '/sitio/biblia/onbv/LICENCIA.txt');
  assert.equal(lineaAtribucion(ATRIBUCION.onbv).conClase('lector__nota-enlace').at(-1).href, '/biblia/onbv/LICENCIA.txt');
});
await ok('el codigo: el selector se arma con nodos (sin HTML a mano) y el CSS tiene el foco visible de las pastillas', () => {
  const j = fs.readFileSync(path.join(raiz, 'src/scripts/lector/hojaNota.js'), 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(j));
  assert.match(j, /radio\.type = 'radio';/);
  const css = fs.readFileSync(path.join(raiz, 'src/styles/base.css'), 'utf8');
  assert.match(css, /\.lector__nota-pastilla input:focus-visible \+ \.lector__nota-pastilla-t \{ outline:/);
  assert.match(css, /\.lector__nota-pasaje\[aria-busy="true"\] \{ opacity: \.45; transition: opacity \.2s; \}/);
  assert.match(css, /\.lector__nota-v \{ white-space: nowrap;/);
  assert.match(css, /\.lector__nota-atrib \.lector__nota-enlace \{ padding-block: \.35rem;/);
  const nota = fs.readFileSync(path.join(raiz, 'src/pages/nota.astro'), 'utf8');
  assert.match(nota, /\.lector__nota-pastilla input:focus-visible \+ \.lector__nota-pastilla-t \{ outline:/);
  assert.match(nota, /\.lector__nota-pasaje\[aria-busy="true"\] \{ opacity: \.45; transition: opacity \.2s; \}/);
  assert.match(nota, /\.lector__nota-v \{ white-space: nowrap;/);
  assert.match(nota, /padding-block: \.35rem;/);
  assert.match(nota, /prefers-reduced-motion: reduce\) \{ \.lector__nota-pasaje\[aria-busy/);
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
