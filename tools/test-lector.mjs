/* LAS AYUDAS PARA RECORRER UN LIBRO EN EL LECTOR PUBLICO (Volver, la barra, Contenido, RePag/AvPag, los toques seguidos).
   Lo que no necesita navegador: las cuentas puras (src/scripts/lector/pliegos.js), el recorrido con un motor de mentira
   (src/scripts/lector/recorrido.js), que los textos esten en todos los idiomas y las reglas del archivo.
     node tools/test-lector.mjs     (tambien lo corre tools/test-taller.mjs) */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as P from '../src/scripts/lector/pliegos.js';
import * as T from '../src/scripts/portal/panel/dev/taller/pliegos.js';
import { crearRecorrido, SEGUIDO_MS } from '../src/scripts/lector/recorrido.js';
import { UI, LANGS } from '../src/i18n/ui.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(path.join(raiz, r), 'utf8');

let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}

console.log('una sola cuenta de los pliegos');
await ok('el Taller re-exporta las mismas funciones del lector (no hay dos copias)', () => {
  for (const k of ['paginasDe', 'pliegoDe', 'pliegoVecino', 'planDeViaje', 'apilarVuelta', 'sacarVuelta', 'pliegoDeBarra', 'barraDePliego', 'pliegoALaVuelta', 'totalPliegos', 'PILA_MAX']) {
    assert.equal(T[k], P[k], k);
  }
});
await ok('el lector publico no importa nada del portal, y su pila no guarda nada en el navegador', () => {
  for (const f of ['src/scripts/lector/pliegos.js', 'src/scripts/lector/recorrido.js']) {
    const s = leer(f);
    assert.ok(!/portal\/panel|panel\/dev|taller\//.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), `${f} no debe importar del portal`);
    assert.ok(!/localStorage|sessionStorage|indexedDB|innerHTML|insertAdjacentHTML|eval\(|document\.write/.test(s), `${f}: nada de almacenamiento ni HTML a mano`);
  }
  const site = leer('src/scripts/site.js');
  assert.ok(!/portal\/panel\/dev/.test(site), 'site.js no importa de portal/panel/dev');
  assert.match(site, /from '\.\/lector\/pliegos\.js'/);
  assert.match(site, /from '\.\/lector\/recorrido\.js'/);
});

console.log('donde esta el contenido');
const salto = (page, y = 0.1) => ({ x: 0.1, y, w: 0.6, h: 0.04, page });
const ext = (href = 'https://example.com/') => ({ x: 0.1, y: 0.9, w: 0.3, h: 0.04, href });
await ok('la primera hoja con tres saltos internos a hojas distintas es el contenido', () => {
  const hojas = Array.from({ length: 30 }, () => ({ text: 'x' }));
  hojas[2] = { text: 'contenido', links: [salto(4), salto(9), salto(15), salto(21)] };
  hojas[3] = { text: 'sigue', links: [salto(22), salto(23), salto(24)] };
  assert.equal(P.hojaDelContenido(hojas), 2);
  assert.equal(P.hojaDelContenido(hojas, 30), 2);
});
await ok('con menos de tres hay duda: no hay contenido', () => {
  const hojas = Array.from({ length: 10 }, () => ({ text: '' }));
  hojas[1] = { links: [salto(3), salto(5)] };
  assert.equal(P.hojaDelContenido(hojas), -1);
  hojas[1] = { links: [salto(3), salto(3), salto(3), salto(3)] };       // cuatro filas, una sola hoja: no
  assert.equal(P.hojaDelContenido(hojas), -1);
  hojas[1] = { links: [salto(3), salto(5), ext(), ext('https://example.org/')] };   // los de fuera no cuentan
  assert.equal(P.hojaDelContenido(hojas), -1);
  hojas[1] = { links: [salto(1), salto(1), salto(5), salto(6)] };      // a si misma no cuenta
  assert.equal(P.hojaDelContenido(hojas), -1);
});
await ok('lo que viene mal formado no rompe nada', () => {
  assert.equal(P.hojaDelContenido(null), -1);
  assert.equal(P.hojaDelContenido([]), -1);
  assert.equal(P.hojaDelContenido('x'), -1);
  assert.equal(P.hojaDelContenido([null, undefined, 3, { links: 'no' }, { links: [null, 5, { page: '4' }, { page: -1 }, { page: 1.5 }, { page: 99 }] }], 5), -1);
  assert.equal(P.hojaDelContenido([{ links: [salto(1), salto(2), salto(3)] }, {}, {}, {}], 0), -1);
  /* los destinos fuera del libro no cuentan */
  assert.equal(P.hojaDelContenido([{ links: [salto(1), salto(2), salto(40)] }, {}, {}], 3), -1);
});
await ok('el libro del enlace privado (hojasSeguras) y el de Recursos (pages.json) se leen igual', async () => {
  const { hojasSeguras } = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const crudo = Array.from({ length: 12 }, (_, i) => ({ text: `hoja ${i}`, ...(i === 1 ? { links: [salto(3), salto(5), salto(7), ext('https://example.com/a')] } : {}) }));
  assert.equal(P.hojaDelContenido(crudo), 1);
  assert.equal(P.hojaDelContenido(hojasSeguras(crudo, 12), 12), 1);
  /* sin enlaces internos (el libro de pruebas de Recursos): no hay boton */
  assert.equal(P.hojaDelContenido(Array.from({ length: 12 }, (_, i) => ({ text: `hoja ${i}`, links: i === 4 ? [ext()] : undefined }))), -1);
});

await ok('un contenido apunta hacia delante; unas «notas» que enlazan de vuelta no son contenido', () => {
  const hojas = Array.from({ length: 40 }, () => ({ text: '' }));
  /* un indice normal: todo hacia delante */
  hojas[3] = { links: [salto(5), salto(10), salto(20), salto(30)] };
  assert.equal(P.hojaDelContenido(hojas), 3);
  /* notas al final: cuatro enlaces que vuelven al texto → no */
  const notas = Array.from({ length: 40 }, () => ({ text: '' }));
  notas[35] = { links: [salto(4), salto(9), salto(14), salto(19)] };
  assert.equal(P.hojaDelContenido(notas), -1);
  /* un prologo con tres referencias cruzadas mezcladas (una adelante, dos atras) → no; la mayoria manda */
  const prologo = Array.from({ length: 40 }, () => ({ text: '' }));
  prologo[10] = { links: [salto(2), salto(5), salto(25)] };
  assert.equal(P.hojaDelContenido(prologo), -1);
  /* dos adelante y una atras: la mayoria es hacia delante */
  prologo[10] = { links: [salto(2), salto(25), salto(30)] };
  assert.equal(P.hojaDelContenido(prologo), 10);
  /* si las notas vienen despues de un indice de verdad, gana el indice (la primera hoja que cumple) */
  notas[2] = { links: [salto(6), salto(12), salto(24)] };
  assert.equal(P.hojaDelContenido(notas), 2);
  /* la mitad justa no basta */
  prologo[10] = { links: [salto(2), salto(5), salto(25), salto(30)] };
  assert.equal(P.hojaDelContenido(prologo), -1);
});

console.log('hacia donde se mira al llegar');
await ok('miradaDe: izquierda o derecha del pliego, o nada si va de una hoja', () => {
  assert.equal(P.miradaDe(3, 20), 'l');
  assert.equal(P.miradaDe(4, 20), 'r');
  assert.equal(P.miradaDe(0, 20), null);
  assert.equal(P.miradaDe(19, 20), null);          // la contratapa sola (par)
  assert.equal(P.miradaDe(18, 21), 'r');
  assert.equal(P.miradaDe(5, 0), null);
});

/* ---- el recorrido, con un libro de mentira ---- */
function libro(n, { tope = 10, t0 = 0 } = {}) {
  const e = { pos: 0, estado: 'read', vuelo: null, saltos: [], girados: [], rapidas: [], tareas: [], llegos: [], acabas: [], cambios: 0, empieza: 0, t: t0 };
  const motor = {
    n: () => n,
    estado: () => e.estado,
    aqui: () => e.pos,
    saltar(i) { e.saltos.push(i); e.pos = i; },
    girar(d, rapida) {
      const v = P.pliegoVecino(e.pos, n, d);
      if (v == null) return;
      e.estado = 'flipping'; e.vuelo = v; e.girados.push(v); e.rapidas.push(!!rapida);
    },
    paso(d) { motor.girar(d, false); },
    llego(i, m) { e.llegos.push([i, m]); },
    empieza() { e.empieza++; },
    acaba(i, m, forzar) { e.acabas.push([i, m, forzar]); },
    cambio() { e.cambios++; },
    tope: () => tope,
    programar: (f) => e.tareas.push(f),
    ahora: () => e.t,
  };
  const rec = crearRecorrido(motor);
  const correr = () => { while (e.tareas.length) e.tareas.shift()(); };
  /* La hoja que gira cae: la libreria vuelve a «read» y avisa */
  const cae = () => { assert.equal(e.estado, 'flipping'); e.pos = e.vuelo; e.vuelo = null; e.estado = 'read'; rec.alCaer(); correr(); };
  /* Deja caer todo lo que gira hasta que el libro queda quieto */
  const todo = () => { let guarda = 0; while (e.estado === 'flipping' && guarda++ < 500) cae(); correr(); return e.pos; };
  return { e, rec, motor, cae, todo, correr };
}

console.log('el viaje y «Volver»');
await ok('ir lejos salta y gira solo los ultimos diez, rapido, y llega al pliego pedido', () => {
  const L = libro(200);
  L.rec.irA(150);
  assert.equal(L.e.saltos.length, 1, 'un salto sin girar');
  assert.equal(P.totalPliegos(200) > 10, true);
  assert.equal(L.todo(), P.pliegoDe(150, 200));
  assert.equal(L.e.girados.length, 10, 'giran diez');
  assert.ok(L.e.rapidas.every(Boolean), 'rapidas');
  assert.equal(L.e.empieza, 1);
  assert.deepEqual(L.e.acabas.map((a) => a[2]), [false]);
  L.rec.reiniciar();
});
await ok('una hoja cerca gira normal (no rapida) y sin salto', () => {
  const L = libro(40);
  L.rec.irA(1);
  assert.equal(L.e.saltos.length, 0);
  assert.deepEqual(L.e.rapidas, [false]);
  L.rec.reiniciar();
});
await ok('«Volver» repetido deshace los saltos de uno en uno, sin apilar, hasta vaciar la pila', () => {
  const L = libro(200);
  const sitios = [60, 120, 180];
  const salidas = [];
  for (const s of sitios) { salidas.push(L.e.pos); L.rec.irA(s); L.todo(); }
  assert.deepEqual(L.rec.pila(), salidas, 'de donde se salto cada vez');
  assert.equal(L.rec.hayVuelta(), true);
  for (let i = sitios.length - 1; i >= 0; i--) {
    L.rec.volver(); L.todo();
    assert.equal(L.e.pos, salidas[i], `volvio a ${salidas[i]}`);
  }
  assert.equal(L.rec.hayVuelta(), false);
  assert.deepEqual(L.rec.pila(), []);
  const antes = L.e.pos; L.rec.volver(); L.todo();
  assert.equal(L.e.pos, antes, 'vacia: no hace nada');
  L.rec.reiniciar();
});
await ok('la pila guarda veinte: el mas viejo se olvida', () => {
  const L = libro(400);
  for (let i = 0; i < 30; i++) { L.rec.irA(i % 2 ? 11 : 301 + 2 * i); L.todo(); }
  assert.ok(L.rec.pila().length <= P.PILA_MAX, `${L.rec.pila().length}`);
  assert.equal(L.rec.pila().length, P.PILA_MAX);
  L.rec.reiniciar();
});
await ok('dos saltos desde el mismo lugar seguidos no se repiten en la pila', () => {
  const L = libro(100);
  L.rec.irA(60); L.todo();
  L.rec.volver(); L.todo();
  L.rec.irA(60); L.todo();
  assert.deepEqual(L.rec.pila(), [0]);
  L.rec.reiniciar();
});
await ok('pasar una hoja suelta no apila', () => {
  const L = libro(40);
  L.rec.paso(1, true); L.todo();
  L.rec.paso(1, true); L.todo();
  L.rec.paso(-1, true); L.todo();
  assert.deepEqual(L.rec.pila(), []);
  assert.equal(L.rec.hayVuelta(), false);
});
await ok('un lugar que es donde ya se esta no cuenta como a donde volver', () => {
  const L = libro(100);
  L.rec.irA(40); L.todo();            // pila: [0]
  assert.equal(L.rec.hayVuelta(40), true);
  assert.equal(L.rec.hayVuelta(0), false, 'estando en 0 no hay a donde volver');
  L.rec.reiniciar();
});
await ok('lo que se pide con un viaje en marcha: el ultimo manda, y de donde salio el primero ya esta guardado', () => {
  const L = libro(300);
  L.rec.irA(200);                      // pila [0]
  L.cae(); L.cae();                    // dos hojas
  L.rec.irA(40);                       // se pide otra cosa
  L.todo();
  assert.equal(L.e.pos, P.pliegoDe(40, 300));
  assert.deepEqual(L.rec.pila(), [0], 'solo el lugar de donde salio el primero');
  L.rec.reiniciar();
});
await ok('«Volver» en pleno viaje frena y regresa al lugar de salida', () => {
  const L = libro(300);
  L.rec.irA(250);
  L.cae();
  L.rec.volver();
  L.todo();
  assert.equal(L.e.pos, 0);
  assert.equal(L.rec.hayVuelta(), false);
});
await ok('con movimiento reducido (tope 1) salta y gira una sola hoja', () => {
  const L = libro(100, { tope: 1 });
  L.rec.irA(80);
  assert.equal(L.e.saltos.length, 1);
  assert.equal(L.todo(), P.pliegoDe(80, 100));
  assert.equal(L.e.girados.length, 1);
  assert.deepEqual(L.e.rapidas, [false]);
  L.rec.reiniciar();
});
await ok('si la libreria no gira la hoja, el viaje no se queda esperando', () => {
  const L = libro(40);
  L.motor.girar = () => {};            // no gira nada: el estado sigue en «read»
  L.rec.irA(20);
  assert.equal(L.rec.enViaje(), false);
  assert.equal(L.e.acabas.length, 1);
});
await ok('cerrar el libro (reiniciar) olvida la pila y lo que giraba', () => {
  const L = libro(100);
  L.rec.irA(80);
  L.cae();
  L.rec.reiniciar();
  assert.equal(L.rec.enViaje(), false);
  assert.deepEqual(L.rec.pila(), []);
  L.e.estado = 'read';
  L.correr();
  assert.equal(L.e.pos < P.pliegoDe(80, 100), true, 'nada sigue girando solo');
});
await ok('cortar (cambio de tamaño) conserva la pila', () => {
  const L = libro(100);
  L.rec.irA(80); L.todo();
  L.rec.cortar();
  assert.deepEqual(L.rec.pila(), [0]);
  L.rec.recortar(50);
  assert.deepEqual(L.rec.pila(), [0]);
  L.rec.recortar(0);
  assert.deepEqual(L.rec.pila(), []);
});

console.log('toques seguidos, barra y RePag/AvPag');
await ok('toques seguidos en «siguiente» mientras gira una hoja se cuentan y giran juntos (no apilan)', () => {
  const L = libro(60);
  L.rec.paso(1, true);                 // empieza a girar
  L.rec.paso(1, true); L.rec.paso(1, true); L.rec.paso(1, true);      // tres mas, con una girando
  assert.equal(L.e.girados.length, 1);
  L.todo();
  assert.equal(L.e.pos, P.pliegoDe(1 + 2 + 2 + 2 + 1 - 1, 60) , 'cuatro pliegos adelante');
  assert.equal(L.e.pos, 7);
  assert.deepEqual(L.rec.pila(), [], 'no cuenta para «Volver»');
});
await ok('toques seguidos hacia atras, y se detienen en el borde del libro', () => {
  const L = libro(20);
  L.rec.irA(8); L.todo();              // pliego 7
  L.rec.paso(-1, true);
  for (let i = 0; i < 30; i++) L.rec.paso(-1, true);
  L.todo();
  assert.equal(L.e.pos, 0);
});
await ok('un toque suelto con una hoja girando, sin `junta` (un clic en la hoja), no se cuenta', () => {
  const L = libro(30);
  L.rec.paso(1, true);
  L.rec.paso(1, false);
  L.todo();
  assert.equal(L.e.pos, 1);
});
await ok('la barra: se suelta, viaja; mover varias veces seguidas con el teclado es UN salto', () => {
  const L = libro(120);
  assert.equal(L.rec.desdeBarra(1), false, 'ya esta ahi');
  assert.deepEqual(L.e.llegos.pop(), [0, null], 'la tapa va sola: no hay lado al que mirar');
  L.rec.irA(51); L.todo();
  L.e.llegos.length = 0;
  assert.equal(L.rec.desdeBarra(53), false, 'misma hoja doble (52 y 53): no viaja, solo mira al lado que toca');
  assert.deepEqual(L.e.llegos.pop(), [51, 'r']);
  assert.equal(L.rec.desdeBarra(52), false);
  assert.deepEqual(L.e.llegos.pop(), [51, 'l']);
  L.rec.reiniciar();
  L.e.pos = 0;
  assert.equal(L.rec.desdeBarra(50), true);
  L.todo();
  assert.equal(L.e.pos, P.pliegoDeBarra(50, 120));
  L.e.t += 100;
  assert.equal(L.rec.desdeBarra(52), true);          // teclado: otro paso a los 100 ms
  L.todo();
  L.e.t += 100;
  assert.equal(L.rec.desdeBarra(54), true);
  L.todo();
  assert.deepEqual(L.rec.pila(), [0], 'un solo salto desde el inicio');
  L.e.t += SEGUIDO_MS + 10;
  assert.equal(L.rec.desdeBarra(100), true);         // pasado el segundo y medio: otro salto
  L.todo();
  assert.equal(L.rec.pila().length, 2);
  L.rec.reiniciar();
});
await ok('RePag y AvPag: diez pliegos desde donde va el libro', () => {
  const L = libro(200);
  L.rec.irA(P.pliegoALaVuelta(L.e.pos, 200, 1)); L.todo();
  assert.equal(L.e.pos, 19, 'diez pliegos son veinte paginas');
  L.rec.irA(P.pliegoALaVuelta(L.rec.lugar(), 200, 1)); L.todo();
  assert.equal(L.e.pos, 39);
  L.rec.irA(P.pliegoALaVuelta(L.e.pos, 200, -1)); L.todo();
  assert.equal(L.e.pos, 19);
  /* y despues de cada salto, anterior y siguiente siguen sirviendo */
  L.rec.paso(-1, true); L.todo();
  assert.equal(L.e.pos, 17);
  L.rec.paso(1, true); L.todo();
  assert.equal(L.e.pos, 19);
  L.rec.irA(0); L.todo();
  assert.equal(L.e.pos, 0);
  L.rec.reiniciar();
});
await ok('Inicio y Fin viajan y dejan volver', () => {
  const L = libro(100);
  L.rec.irA(99); L.todo();
  assert.equal(L.e.pos, 99);
  L.rec.irA(0); L.todo();
  assert.equal(L.e.pos, 0);
  L.rec.volver(); L.todo();
  assert.equal(L.e.pos, 99);
  L.rec.volver(); L.todo();
  assert.equal(L.e.pos, 0);
  L.rec.reiniciar();
});
await ok('el sonido en un viaje: una hoja de cada tres, las de carton siempre', () => {
  const L = libro(100);
  assert.equal(L.rec.suena(false), true, 'fuera de un viaje siempre');
  L.rec.irA(40);
  const dicho = [];
  for (let i = 0; i < 6 && L.e.estado === 'flipping'; i++) { dicho.push(L.rec.suena(false)); L.cae(); }
  assert.deepEqual(dicho.slice(0, 4), [true, false, false, true]);
  assert.equal(L.rec.suena(true), true);
  L.todo();
  L.rec.reiniciar();
});

console.log('la numeracion que se ve y el campo «Pág.»');
await ok('numeracion sin offset: la tapa y la contratapa no llevan numero, y las de en medio van de la 1 a la n - 2', () => {
  const N = P.numeracion(11);
  assert.equal(N.total, 9); assert.equal(N.primero, 1); assert.equal(N.ultimo, 9);
  assert.equal(N.folioDe(0), null); assert.equal(N.folioDe(1), 1); assert.equal(N.folioDe(9), 9); assert.equal(N.folioDe(10), null);
  assert.equal(N.folioDe(11), null); assert.equal(N.folioDe(-1), null); assert.equal(N.folioDe(1.5), null);
  assert.equal(N.indiceDe(7), 7); assert.equal(N.indiceDe(10), -1); assert.equal(N.indiceDe(0), -1);
  /* es lo mismo que decir que el 1 va justo despues de la tapa */
  const M = P.numeracion(11, { offset: 1 });
  assert.deepEqual([...Array(11).keys()].map(N.folioDe), [...Array(11).keys()].map(M.folioDe));
});
await ok('numeracion sin offset: un libro de una o dos hojas es solo tapa (y contratapa), sin numeros', () => {
  for (const n of [1, 2]) {
    const N = P.numeracion(n);
    assert.equal(N.primero, null); assert.equal(N.total, 0);
    for (let i = 0; i < n; i++) assert.equal(N.folioDe(i), null);
  }
  assert.equal(P.numeracion(3).folioDe(1), 1);
});
await ok('numeracion con offset: tapa y contratapa sin numero, y lo de antes del 1 tampoco', () => {
  const N = P.numeracion(12, { offset: 2 });          // tapa, guarda, 1 … 9, contratapa
  assert.equal(N.folioDe(0), null); assert.equal(N.folioDe(1), null);
  assert.equal(N.folioDe(2), 1); assert.equal(N.folioDe(10), 9); assert.equal(N.folioDe(11), null);
  assert.equal(N.total, 9); assert.equal(N.indiceDe(1), 2); assert.equal(N.indiceDe(9), 10); assert.equal(N.indiceDe(10), -1);
  /* la misma cuenta que hacia el lector: x + 1 - off, y el total n - 1 - off */
  for (const [n, off] of [[10, 1], [11, 1], [40, 3], [41, 3]]) {
    const M = P.numeracion(n, { offset: off });
    assert.equal(M.total, n - 1 - off, `${n}/${off}`);
    assert.equal(M.folioDe(off), 1); assert.equal(M.folioDe(n - 1), null); assert.equal(M.folioDe(0), null);
  }
});
await ok('numeracion con una lista de folios: manda sobre el offset; sin paginas no hay nada', () => {
  const N = P.numeracion(5, { offset: 1, folios: [null, 1, 2, 'x', 4] });
  assert.deepEqual([0, 1, 2, 3, 4].map(N.folioDe), [null, 1, 2, null, 4]);
  assert.equal(N.total, 4); assert.equal(N.indiceDe(4), 4); assert.equal(N.indiceDe(3), -1);
  const V = P.numeracion(0);
  assert.equal(V.total, 0); assert.equal(V.primero, null); assert.equal(V.folioDe(0), null);
  assert.deepEqual(P.leerPagina('3', V), { error: 'no-numero' });
});
await ok('leerPagina: solo cifras, «p. 12» vale, de «4–5» se lee el 4', () => {
  const N = P.numeracion(13);                        // tapa, 1 … 11, contratapa
  assert.deepEqual(P.leerPagina('7', N), { indice: 7, ajustado: null });
  assert.deepEqual(P.leerPagina(' p. 10 ', N), { indice: 10, ajustado: null });
  assert.deepEqual(P.leerPagina('4–5', N), { indice: 4, ajustado: null });
  assert.deepEqual(P.leerPagina('4-5', N), { indice: 4, ajustado: null });
  assert.deepEqual(P.leerPagina('6—7', N), { indice: 6, ajustado: null });
  assert.deepEqual(P.leerPagina(7, N), { indice: 7, ajustado: null });
});
await ok('leerPagina: fuera del libro se ajusta a la primera o a la ultima; «0» es bajo', () => {
  const N = P.numeracion(11);
  assert.deepEqual(P.leerPagina('99', N), { indice: 9, ajustado: 'alto' });
  assert.deepEqual(P.leerPagina('0', N), { indice: 1, ajustado: 'bajo' });
  assert.deepEqual(P.leerPagina('000', N), { indice: 1, ajustado: 'bajo' });
  assert.deepEqual(P.leerPagina('99999999999999', N), { indice: 9, ajustado: 'alto' });
  const O = P.numeracion(12, { offset: 2 });
  assert.deepEqual(P.leerPagina('1', O), { indice: 2, ajustado: null });
  assert.deepEqual(P.leerPagina('9', O), { indice: 10, ajustado: null });
  assert.deepEqual(P.leerPagina('10', O), { indice: 10, ajustado: 'alto' }, 'la contratapa no tiene numero: se queda en la ultima con numero');
  assert.deepEqual(P.leerPagina('0', O), { indice: 2, ajustado: 'bajo' });
  /* un hueco en la lista: el anterior que exista */
  assert.deepEqual(P.leerPagina('3', P.numeracion(5, { folios: [null, 1, 2, null, 4] })), { indice: 2, ajustado: null });
});
await ok('leerPagina: vacio y letras son errores distintos', () => {
  const N = P.numeracion(11);
  assert.deepEqual(P.leerPagina('', N), { error: 'vacio' });
  assert.deepEqual(P.leerPagina('   ', N), { error: 'vacio' });
  assert.deepEqual(P.leerPagina(null, N), { error: 'vacio' });
  assert.deepEqual(P.leerPagina('abc', N), { error: 'no-numero' });
  assert.deepEqual(P.leerPagina('-3', N), { error: 'no-numero' });
  assert.deepEqual(P.leerPagina('—', N), { error: 'no-numero' });
});
await ok('el campo cae en el pliego correcto con numero par e impar de paginas', () => {
  for (const n of [10, 11]) {
    const N = P.numeracion(n);
    for (let f = 1; f <= n - 2; f++) {
      const r = P.leerPagina(String(f), N);
      assert.ok(P.paginasDe(P.pliegoDe(r.indice, n), n).includes(f), `${n}: pag ${f}`);
    }
    assert.equal(P.leerPagina('999', N).indice, n - 2, 'la contratapa no tiene numero: la ultima con numero');
  }
});
await ok('folios hostiles: enormes, negativos, no enteros, repetidos y listas largas responden rapido y con sentido', () => {
  const t0 = performance.now();
  /* numeros enormes: no tienen numero (no se cuenta hasta ellos) */
  const A = P.numeracion(6, { folios: [1, 2, 1e15, Number.MAX_SAFE_INTEGER, 5, 6] });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(A.folioDe), [1, 2, null, null, 5, 6]);
  assert.equal(A.total, 6);
  assert.deepEqual(P.leerPagina('4', A), { indice: 1, ajustado: null }, 'el 4 no esta: el de debajo que si (el 2)');
  assert.deepEqual(P.leerPagina('999999999', A), { indice: 5, ajustado: 'alto' });
  /* un solo folio en el tope y un pedido en el tope: nada de cuenta atras */
  const B = P.numeracion(3, { folios: [1, null, P.FOLIO_MAX] });
  assert.deepEqual(P.leerPagina(String(P.FOLIO_MAX - 1), B), { indice: 0, ajustado: null });
  assert.equal(P.numeracion(2, { folios: [P.FOLIO_MAX + 1, 2] }).folioDe(0), null);
  /* negativos, cero, fracciones, texto, NaN, Infinity: sin numero */
  const C = P.numeracion(8, { folios: [-1, 0, 1.5, '3', NaN, Infinity, null, 4] });
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(C.folioDe), [null, null, null, null, null, null, null, 4]);
  assert.equal(C.primero, 4); assert.equal(C.ultimo, 4);
  /* repetidos: el numero lleva a la PRIMERA imagen que lo tiene */
  const D = P.numeracion(4, { folios: [2, 2, 3, 3] });
  assert.equal(D.indiceDe(2), 0); assert.equal(D.indiceDe(3), 2);
  /* una lista de un millon (mas larga que el libro, y un libro de un millon de hojas) */
  const largo = Array.from({ length: 1e6 }, (_, i) => (i % 7 === 0 ? null : i + 1));
  const E = P.numeracion(11, { folios: largo });
  assert.equal(E.total, 11);
  const F = P.numeracion(1e6, { folios: largo });
  assert.ok(F.total <= P.FOLIO_MAX && F.ultimo === P.FOLIO_MAX, 'los folios por encima del tope no cuentan');
  assert.deepEqual(P.leerPagina('99999', F), { indice: 99998, ajustado: null });
  assert.equal(F.folioDe(P.PAGINAS_LECTOR_MAX), null, 'mas imagenes que el tope: no se cuentan');
  /* un offset fuera de sitio no rompe nada */
  assert.equal(P.numeracion(5, { offset: -3 }).total, 3, 'sin un offset que valga: como si el 1 fuera la hoja que sigue a la tapa');
  assert.equal(P.numeracion(5, { offset: 1e9 }).total, 3);
  assert.ok(performance.now() - t0 < 3000, `rapido (${Math.round(performance.now() - t0)} ms)`);
});
await ok('el rotulo de «Volver»: numero impreso, tapa, contratapa o solo «Volver» para las guardas', () => {
  const N = P.numeracion(12, { offset: 2 });          // tapa, guarda, 1 … 9, contratapa
  assert.deepEqual(P.rotuloDeVuelta(0, 12, N.folioDe), { clave: 'volverTapa' });
  assert.deepEqual(P.rotuloDeVuelta(1, 12, N.folioDe), { folios: '1' }, 'guarda + pag 1: dice la 1');
  assert.deepEqual(P.rotuloDeVuelta(1, 12, N.folioDe, { cam: true }), { folios: '1' }, 'en el telefono, si la de la izquierda no lleva numero, la otra');
  assert.deepEqual(P.rotuloDeVuelta(5, 12, N.folioDe), { folios: '4–5' });
  assert.deepEqual(P.rotuloDeVuelta(5, 12, N.folioDe, { cam: true }), { folios: '4' });
  assert.deepEqual(P.rotuloDeVuelta(11, 12, N.folioDe), { clave: 'volverContra' });
  /* unas guardas sin numero en medio del libro: ni tapa ni contratapa */
  const G = P.numeracion(10, { folios: [null, 1, 2, null, null, 3, 4, 5, 6, null] });
  assert.deepEqual(P.rotuloDeVuelta(3, 10, G.folioDe), { clave: 'volverSolo' });
  /* libro impar: el ultimo pliego lleva la contratapa junto a una hoja sin numero */
  const H = P.numeracion(11, { folios: [null, 1, 2, 3, 4, 5, 6, 7, 8, null, null] });
  assert.deepEqual(P.rotuloDeVuelta(9, 11, H.folioDe), { clave: 'volverContra' });
  assert.equal(P.rotuloDeVuelta(null, 11, H.folioDe), null);
  assert.equal(P.rotuloDeVuelta(20, 11, H.folioDe), null);
  /* sin offset (Ahavá): la tapa y la contratapa no llevan numero, la hoja que sigue a la tapa es la 1 */
  const S = P.numeracion(11);
  assert.deepEqual(P.rotuloDeVuelta(0, 11, S.folioDe), { clave: 'volverTapa' });
  assert.deepEqual(P.rotuloDeVuelta(1, 11, S.folioDe), { folios: '1–2' });
  assert.deepEqual(P.rotuloDeVuelta(9, 11, S.folioDe), { folios: '9' }, 'el ultimo pliego: la 9 junto a la contratapa, que no lleva numero');
  for (const k of ['volverTapa', 'volverContra', 'volverSolo']) for (const l of ['es', 'en']) assert.ok(UI[l]['lector.' + k], `${l} lector.${k}`);
});
await ok('proximaVuelta mira sin sacar, y dice lo mismo que sacarVuelta', () => {
  const pila = [1, 5, 9, 9];
  assert.equal(P.proximaVuelta(pila, 9), 5);
  assert.equal(P.proximaVuelta(pila, 3), 9);
  assert.equal(P.proximaVuelta([7, 7], 7), null);
  assert.equal(P.proximaVuelta([], 0), null);
  assert.equal(P.proximaVuelta(null, 0), null);
  assert.deepEqual(pila, [1, 5, 9, 9], 'no toca la lista');
  for (const [l, a] of [[[1, 5, 9, 9], 9], [[1, 5], 3], [[4, 4], 4], [[], 1], [[0, 3, 0], 0]]) {
    assert.equal(P.proximaVuelta(l, a), P.sacarVuelta(l, a).pliego, JSON.stringify([l, a]));
  }
});
await ok('recorrido.proxima(): dice a donde iria «Volver» y no gasta la pila', () => {
  let aqui = 0, estado = 'read';
  const rec = crearRecorrido({
    n: () => 20, estado: () => estado, aqui: () => aqui, saltar: (i) => { aqui = i; },
    girar() { estado = 'flipping'; }, paso() {}, llego() {}, empieza() {}, acaba() {}, cambio() {}, tope: () => 10,
    programar: (f) => f(), ahora: () => 0,
  });
  assert.equal(rec.proxima(), null);
  rec.irA(7);                                  // sale del pliego 0
  assert.equal(rec.proxima(7), 0);
  assert.equal(rec.proxima(7), 0, 'mirar dos veces da lo mismo');
  assert.deepEqual(rec.pila(), [0]);
  assert.equal(rec.proxima(0), null, 'donde ya se esta no cuenta');
  assert.equal(rec.hayVuelta(7), true);
});
await ok('el idioma del lector es el del libro; si no lo dice, el de la pagina o el mas cercano', () => {
  assert.equal(P.idiomaDelLector('en', 'es'), 'en');
  assert.equal(P.idiomaDelLector('es', 'fr'), 'es');
  assert.equal(P.idiomaDelLector(undefined, 'en'), 'en');
  assert.equal(P.idiomaDelLector('all', 'es'), 'es');
  assert.equal(P.idiomaDelLector(null, 'pt'), 'es');
  assert.equal(P.idiomaDelLector('de', 'fr'), 'en');
  assert.equal(P.idiomaDelLector('pt', 'it'), 'en');
  assert.equal(P.idiomaDelLector(), 'en');
});
await ok('la otra edicion: solo si el libro tiene su PDF en el otro idioma', () => {
  assert.equal(P.otraEdicion('es', { es: { pages: 11 } }), null);
  assert.equal(P.otraEdicion('es', { es: {}, en: { pages: 11 } }), 'en');
  assert.equal(P.otraEdicion('en', { es: { pages: 3 }, en: { pages: 3 } }, ['es', 'en']), 'es');
  assert.equal(P.otraEdicion('en', { es: { pages: 3 }, en: { pages: 3 } }, ['en']), null);
  assert.equal(P.otraEdicion('pt', { es: {}, en: {} }), null);
  assert.equal(P.otraEdicion('es', null), null);
  assert.equal(P.otraEdicion('es', Object.create({ en: { pages: 1 } })), null, 'solo claves propias');
});

console.log('los textos, en todos los idiomas');
const CLAVES = ['a11y.bookPrevHelp', 'a11y.bookNextHelp', 'a11y.bookBack', 'a11y.bookContents', 'a11y.bookSlider', 'book.back', 'book.toContents', 'book.sliderCover', 'book.sliderBack', 'book.pageOf'];
await ok('las claves nuevas estan en todos los idiomas, con texto y sin dejar un idioma a medias', () => {
  assert.ok(LANGS.length >= 5);
  for (const l of LANGS) {
    for (const k of CLAVES) assert.ok(typeof UI[l][k] === 'string' && UI[l][k].trim().length > 1, `${l} · ${k}`);
    assert.match(UI[l]['book.pageOf'], /\{n\}.*\{t\}/, `${l}: Pagina {n} de {t}`);
  }
  assert.equal(UI.es['book.back'], 'Volver');
  assert.equal(UI.es['book.toContents'], 'Contenido');
  assert.equal(UI.es['a11y.bookSlider'], 'Recorrer el libro');
});
await ok('todos los idiomas tienen las mismas claves de libro que el español', () => {
  const claves = (l) => Object.keys(UI[l]).filter((k) => /^(book|a11y\.book)/.test(k));
  const es = new Set(claves('es'));
  for (const l of LANGS) {
    const otra = new Set(claves(l));
    for (const k of es) assert.ok(otra.has(k), `${l} no tiene ${k}`);
  }
});

await ok('ui.js: ninguna clave repetida dentro de un idioma (la segunda taparia a la primera)', () => {
  const src = leer('src/i18n/ui.js');
  const cortes = [...src.matchAll(/^ {4}([a-z]{2}): \{$/gm)];
  assert.equal(cortes.length, LANGS.length, 'un bloque por idioma');
  for (let i = 0; i < cortes.length; i++) {
    const bloque = src.slice(cortes[i].index, i + 1 < cortes.length ? cortes[i + 1].index : src.length);
    const vistas = new Set();
    for (const m of bloque.matchAll(/^ {6}'([^']+)':/gm)) {
      assert.ok(!vistas.has(m[1]), `${cortes[i][1]}: la clave '${m[1]}' esta repetida`);
      vistas.add(m[1]);
    }
    assert.ok(vistas.size > 100, `${cortes[i][1]}: se leyeron las claves`);
  }
});
await ok('book.contents (el titulo del indice del libro de TEXTO) conserva su texto de siempre', () => {
  const antes = { en: 'In this book', es: 'En este libro', pt: 'Neste livro', fr: 'Dans ce livre', it: 'In questo libro' };
  for (const l of LANGS) assert.equal(UI[l]['book.contents'], antes[l], l);
  /* y el boton del lector en PDF usa su propia clave, en el idioma del libro (site.js la pone con tl) */
  assert.match(leer('src/scripts/site.js'), /tl\('contenido'\)/);
  assert.equal(UI.es['lector.contenido'], 'Contenido');
  assert.ok(!/t\('book\.contents'\)/.test(leer('src/components/Panels.astro')));
});
await ok('las palabras del lector (lector.*) estan en español e ingles, enteras, y SOLO ahi', () => {
  const claves = (l) => Object.keys(UI[l]).filter((k) => k.startsWith('lector.'));
  const es = claves('es'), en = claves('en');
  assert.ok(es.length >= 30, 'hay palabras del lector');
  assert.deepEqual([...es].sort(), [...en].sort(), 'las mismas claves en es y en');
  for (const l of ['es', 'en']) for (const k of claves(l)) assert.ok(typeof UI[l][k] === 'string' && UI[l][k].trim().length > 0, `${l} · ${k}`);
  for (const l of LANGS.filter((x) => x !== 'es' && x !== 'en')) assert.deepEqual(claves(l), [], `${l} no lleva lector.*: el lector habla el idioma del libro`);
  /* las que llevan un hueco, lo llevan en los dos idiomas */
  for (const [k, hueco] of [['lector.volver', '{n}'], ['lector.de', '{t}'], ['lector.paginaDe', '{n}'], ['lector.paginaDe', '{t}'], ['lector.llega', '{n}'], ['lector.empieza', '{n}'], ['lector.numero', '{a}'], ['lector.numero', '{n}'],
    ['lector.marcada', '{n}'], ['lector.quitarMarca', '{n}'], ['lector.pagN', '{n}'], ['lector.hojaN', '{n}'],
    ['lector.marcarLa', '{n}'], ['lector.quitarLa', '{n}'], ['lector.laPag', '{n}'], ['lector.laHoja', '{n}']]) {
    for (const l of ['es', 'en']) assert.ok(UI[l][k].includes(hueco), `${l} · ${k} · ${hueco}`);
  }
  assert.equal(UI.es['lector.volver'], 'Volver a la pág. {n}');
  assert.equal(UI.en['lector.volver'], 'Back to p. {n}');
  assert.equal(UI.es['lector.copiado'], 'Copiado');
  /* toda clave que site.js pide con tl() existe */
  const site = leer('src/scripts/site.js');
  const pedidas = new Set([...site.matchAll(/\btl\('([A-Za-z]+)'\)/g)].map((m) => m[1]));
  assert.ok(pedidas.size >= 20);
  for (const k of pedidas) assert.ok(UI.es['lector.' + k] && UI.en['lector.' + k], `falta lector.${k}`);
  /* las que se piden con un «? :» (no las ve la busqueda de arriba) */
  for (const k of ['marcarPagina', 'desmarcar', 'marcaNo', 'marcaQuitada', 'marcarCual', 'marcarCualAyuda', 'marcarAyuda', 'compartir', 'enlaceCopiado', 'marcarLa', 'quitarLa']) assert.ok(UI.es['lector.' + k] && UI.en['lector.' + k], `falta lector.${k}`);
  /* «Compartir», no «Copiar enlace» (sonaba raro); al copiar, «Enlace copiado». La clave vieja y el «se quitaron las dos» se fueron */
  assert.equal(UI.es['lector.compartir'], 'Compartir');
  assert.equal(UI.en['lector.compartir'], 'Share');
  assert.equal(UI.es['lector.enlaceCopiado'], 'Enlace copiado');
  assert.equal(UI.en['lector.enlaceCopiado'], 'Link copied');
  for (const k of ['lector.enlace', 'lector.marcaQueda']) assert.ok(!(k in UI.es) && !(k in UI.en), `${k} ya no se usa`);
});

console.log('el marcado');
await ok('Panels.astro lleva Volver, Contenido (oculto de entrada) y la barra con su etiqueta y sus teclas', () => {
  const a = leer('src/components/Panels.astro');
  /* «Volver» nace ESCONDIDO (no apagado): solo sale si hay a donde volver */
  assert.match(a, /data-book-volver[^>]*aria-keyshortcuts="B"[^>]*hidden/);
  assert.ok(!/data-book-volver[^>]*disabled/.test(a));
  assert.match(a, /data-book-contenido[^>]*hidden/);
  assert.match(a, /type="range"[^>]*data-book-barra/);
  assert.match(a, /<span class="sr-only" data-lector-barra-rotulo><\/span>/);
  assert.match(a, /data-book-prev[^>]*aria-keyshortcuts="ArrowLeft"/);
  assert.match(a, /data-book-next[^>]*aria-keyshortcuts="ArrowRight"/);
});
await ok('los estilos de la fila: toque de 44 px, foco visible y movimiento reducido', () => {
  const css = leer('src/styles/base.css');
  assert.match(css, /\.book__ruta-btn \{[^}]*min-height: 2\.75rem/);
  assert.match(css, /\.book__ruta-rango \{[^}]*height: 2\.75rem/);
  assert.match(css, /\.book__ruta-rango:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.book-panel\.is-open \.book__ruta \{ animation: none/);
  assert.match(leer('src/styles/carga.css'), /\.book-panel\[data-carga\] \.book__ruta/);
});

await ok('el lector: la banda, el campo de pagina, el asa y «Más» estan en el marcado, y el titulo nombra el dialogo', () => {
  const a = leer('src/components/Panels.astro');
  assert.match(a, /id="book-panel" role="dialog" aria-modal="true" aria-labelledby="book-title"/);
  assert.match(a, /<h2 class="lector__titulo" id="book-title">/);
  /* Cifras con el teclado numerico, pero tambien el nombre de una tapa («Portada», «Respaldo de contraportada»): sin `pattern` */
  assert.match(a, /<input type="text" inputmode="text" enterkeyhint="go" maxlength="30" autocomplete="off" aria-label=\{t\('lector\.irA'\)\} data-lector-pagina \/>/);
  /* Su nombre para un lector de pantalla no depende del «Pág.» de al lado (que se esconde con «Portada»): site.js lo pone en cada idioma */
  assert.match(leer('src/scripts/site.js'), /campo\.setAttribute\('aria-label', tl\('irA'\)\)/);
  /* Un nombre largo no ensancha el campo (tapaba las flechas del telefono): va aparte, y el campo, encima, nunca baja de 16 px (el iPhone acercaria la pantalla) */
  assert.match(a, /<span class="lector__campo-nombre" aria-hidden="true" data-lector-campo-nombre><\/span>/);
  assert.match(leer('src/styles/base.css'), /\.lector__campo \{[^}]*max-width: 100%/);
  assert.match(leer('src/styles/base.css'), /\.lector__campo input \{[^}]*font-size: max\(16px, 1rem\)/);
  assert.match(leer('src/styles/base.css'), /\.lector__campo\[data-nombre\] input \{[^}]*position: absolute/);
  assert.ok(!/\.lector__campo\[data-nombre\] input \{[^}]*font-size/.test(leer('src/styles/base.css')) && !/campo\.size/.test(leer('src/scripts/site.js')));
  assert.match(leer('src/scripts/site.js'), /leerPagina\(campo\.value, num, count\(\)\)/);
  /* el asa dice lo que hara con su nombre; sin aria-pressed (las dos cosas se anunciaban dos veces) */
  assert.match(a, /<button class="lector__asa" type="button" data-lector-asa>/);
  assert.ok(!/data-lector-asa[^>]*aria-pressed/.test(a));
  /* la firma no se escribe otra vez en cada pagina: la copia site.js de la cabecera (sin ids repetidos) */
  assert.match(a, /<span class="lector__marca-firma" data-lector-firma><\/span>/);
  assert.ok(!/lector__marca-firma[^\n]*Icon id="lockup"/.test(a));
  assert.match(a, /data-lector-mas aria-haspopup="dialog" aria-expanded="false"/);
  assert.match(a, /data-lector-tema aria-pressed="false"/);
  assert.match(a, /data-lector-idioma-btn aria-expanded="false"/);
  assert.match(a, /lector__compartir" type="button" data-lector-compartir hidden>/);
  assert.ok(!/data-lector-copiar\b/.test(a), 'el boton viejo «Copiar enlace» del muelle se fue');
  /* «¿Cuál marcar?» nace escondido, con el id al que apunta «Marcar» (aria-controls) */
  assert.match(a, /<div class="lector__elige" id="lector-elige" role="group" data-lector-elige hidden><\/div>/);
  assert.ok(!/\son[a-z]+=["{]/.test(a.slice(a.indexOf('id="book-panel"'), a.indexOf('id="book-mark"'))), 'sin manejadores en linea (la politica de contenido no los deja)');
  /* «Marcar» nace escondido (solo sale si el navegador deja guardar), con su tecla; «Índice» ocupa el sitio de «Marcadores»
     (que ahora es una de sus pestañas) */
  assert.match(a, /data-lector-marcar aria-pressed="false" aria-keyshortcuts="M" hidden/);
  assert.match(a, /data-lector-indice aria-haspopup="dialog" aria-expanded="false" aria-controls="lector-indice" hidden/);
  assert.match(a, /id="lector-indice" role="dialog" aria-modal="true" aria-labelledby="lector-indice-t"/);
  assert.ok(!/data-lector-marcas\b/.test(a), 'la hoja vieja de marcadores se fue');
  assert.match(a, /role="tablist" data-lector-pestanas/);
  for (const p of ['palabras', 'citas', 'marcadores', 'buscar']) assert.match(a, new RegExp(`role="tab" id="lector-tab-${p}" aria-controls="lector-tabpanel"[^>]*data-pestana="${p}"`));
  assert.match(a, /id="lector-tabpanel" role="tabpanel"/);
  assert.match(a, /<input type="search"[^>]*data-lector-busca \/>/);
});
await ok('el lector: sus estilos piden toque de 44 px, foco visible, tema claro por el mecanismo del sitio y menos movimiento', () => {
  const css = leer('src/styles/base.css');
  assert.match(css, /--l-toque: 2\.75rem/);
  assert.match(css, /\.lector__redondo \{[^}]*width: var\(--l-toque\); height: var\(--l-toque\)/);
  assert.match(css, /\.lector__idioma-actual \{[^}]*width: var\(--l-toque\); height: var\(--l-toque\)/);
  assert.match(css, /\.lector__tema \{[^}]*width: var\(--l-toque\); height: var\(--l-toque\)/);
  assert.match(css, /\.lector__asa \{[^}]*height: var\(--l-toque\)/);
  assert.match(css, /\.lector__campo \{[^}]*min-height: var\(--l-toque\)/);
  assert.match(css, /\.book-panel\[data-lector\] :focus-visible/);
  assert.match(css, /html\[data-tema="claro"\] \.book-panel\[data-lector\] \{/);
  assert.match(css, /prefers-color-scheme: light\) \{\s*html:not\(\[data-tema="oscuro"\]\) \.book-panel\[data-lector\]/);
  assert.match(css, /--p-borde: 1\.5px solid var\(--ring\)/);
  const aviso = css.slice(css.indexOf('.book__toast {'), css.indexOf('.book__toast[data-visible]'));
  assert.ok(aviso.length > 50 && !/#1c1c1c|system-ui/.test(aviso), 'el aviso usa la paleta de la casa');
  /* el aviso se posa encima del muelle y de la fila de «Volver» y el asa, nunca sobre ellos */
  assert.match(aviso, /bottom: calc\(var\(--l-suelo[^)]*\) \+ var\(--l-hueco[^)]*\) \+ [.0-9]+rem\)/);
  /* el «ese numero no» del campo es un oficio, con su tono hondo sobre el papel */
  assert.match(css, /\.lector__campo\.is-mal \{[^}]*var\(--l-mal\)/);
  assert.equal((css.match(/--l-mal: #A8401A/g) || []).length, 2, 'los dos bloques del tema claro');
  /* «Volver» en el telefono no llega hasta el asa */
  assert.match(css, /\.lector__volver \{[^}]*max-width: calc\(100% - 2 \* \(var\(--l-gut-r\) \+ var\(--l-toque\)/);
});
await ok('la carga sobre el papel: sus botones pasan por encima con oficios, no con blanco ni hueso fijos', () => {
  const carga = leer('src/styles/carga.css');
  assert.match(carga, /\.carga__btn:hover \{ background: var\(--carga-velo, rgb\(241 239 233 \/ \.1\)\); \}/);
  assert.match(carga, /\.carga__btn--si:hover \{ background: var\(--carga-lleno-sobre, #fff\); \}/);
  assert.match(leer('src/styles/base.css'), /--carga-velo: var\(--l-velo\); --carga-lleno-sobre: var\(--l-lleno-sobre\)/);
});
await ok('el lector se va sin dejar rastro, y empieza cada libro igual', () => {
  const site = leer('src/scripts/site.js');
  const salir = site.slice(site.indexOf('function salirDelLector()'), site.indexOf('/* Abre el libro en PDF con su carga'));
  assert.match(salir, /\[banda, ruta, hojaMas, hojaIndice, \.\.\.lados\]\.forEach\(\(x\) => x\.removeAttribute\('lang'\)\)/, 'el idioma del libro no se queda en el libro escrito');
  assert.match(salir, /cerrarIndice\(true\);/, 'el indice no se queda abierto');
  assert.match(salir, /if \(hojaNota\) hojaNota\.cerrar\(true\);/, 'ni la nota');
  const entrar = site.slice(site.indexOf('function entrarAlLector('), site.indexOf('function salirDelLector()'));
  assert.match(entrar, /solo = false;/, 'el asa no se arrastra al libro siguiente');
  assert.match(entrar, /sitioLink\.rel = 'noopener noreferrer'/);
});
await ok('defensas del lector: otra edicion, tema, «Más», reencuadernar y el foco', () => {
  const site = leer('src/scripts/site.js');
  /* un libro privado no busca otra edicion, ni desde la bandera ni desde ficha() */
  assert.match(site, /if \(!id \|\| !otro \|\| privado\.has\(id\)\) return;/);
  assert.match(site, /if \(privado\.has\(id\)\) return edicion \? null : privado\.get\(id\);/);
  /* el tema de /vista/ escribe solo un valor que el sitio acepta, con la misma clave y la misma regla */
  assert.match(site, /const TEMA_MODOS = \['claro', 'oscuro', 'sol'\];/);
  assert.match(site, /const MODOS = TEMA_MODOS;/);
  assert.match(site, /const valido = temaValido;/);
  assert.match(site, /const modo = temaValido\(/);
  assert.match(site, /localStorage\.setItem\(TEMA_CLAVE, modo\)/);
  /* detras de «Más» tambien quedan inertes el velo y el «Copiar enlace» viejo */
  assert.match(site, /const detras = \(\) => \[banda, marco, ruta, \.\.\.lados, lz\('\.book-panel__scrim'\), copiarBtn\]/);
  /* no se desarma el libro con hojas girando: se espera */
  assert.match(site, /if \(rec\.enViaje\(\) \|\| fb\.getState\(\) !== 'read'\) \{ reajustar\(150\); return; \}/);
  /* al volver a pintar las filas de «Más», el foco se queda en la suya */
  assert.match(site, /const enFila = filasAntes\.indexOf\(d\.activeElement\);/);
  /* la copia de la firma lleva sus ids renombrados */
  assert.match(site, /x\.id \+ '-lector'/);
});
await ok('el lector en site.js: mide la banda y el muelle, no reencuaderna con el campo en la mano y no escribe HTML a mano', () => {
  const site = leer('src/scripts/site.js');
  const medir = site.slice(site.indexOf('function flipSize('), site.indexOf('const count = () => fb.getPageCount()'));
  assert.match(medir, /banda\.getBoundingClientRect\(\)/);
  assert.match(medir, /ruta\.getBoundingClientRect\(\)/);
  assert.ok(!/11\.2|9\.4/.test(medir), 'ya no hay alturas fijas en rem');
  assert.match(site, /if \(d\.activeElement === campo\) \{ medidaPendiente = true; return; \}/);
  const lector = site.slice(site.indexOf('/* ---- EL LECTOR: la banda, el muelle, el asa y «Más»'), site.indexOf('/* Abre el libro en PDF con su carga'));
  assert.ok(lector.length > 2000);
  assert.ok(!/innerHTML|insertAdjacentHTML|sessionStorage|document\.write/.test(lector));
  assert.match(lector, /sitioLink\.target = '_blank'; sitioLink\.rel = 'noopener noreferrer'/);
  assert.match(site, /import \{[^}]*idiomaDelLector[^}]*leerPagina[^}]*numeracion[^}]*\} from '\.\/lector\/pliegos\.js'/);
});

console.log('los folios del enlace privado (el numero impreso de cada pagina)');
const PE = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
const ALTO = 800;
/* Un texto de la pagina: `donde` = 'pie' | 'cabeza' | 'medio' */
const txt = (str, donde = 'pie') => ({ str, y0: donde === 'pie' ? 760 : donde === 'cabeza' ? 30 : 400, y1: donde === 'pie' ? 772 : donde === 'cabeza' ? 42 : 412 });
/* Un libro de `n` paginas: `num(i)` dice que lleva impreso la pagina i (o null) */
const leerLibro = (n, num, donde = 'pie') => Array.from({ length: n }, (_, i) => {
  const items = [txt('Un parrafo de la pagina', 'medio')];
  const f = num(i);
  if (f != null) items.push(txt(String(f), donde));
  return PE.folioDeTextos(items, ALTO);
});
await ok('folioDeTextos: un numero solo en el pie; si no, en la cabeza; con duda, ninguno', () => {
  assert.equal(PE.folioDeTextos([txt('12')], ALTO), 12);
  assert.equal(PE.folioDeTextos([txt(' 7 ')], ALTO), 7);
  assert.equal(PE.folioDeTextos([txt('12', 'cabeza')], ALTO), 12);
  assert.equal(PE.folioDeTextos([txt('3', 'cabeza'), txt('12')], ALTO), 12, 'el pie manda');
  assert.equal(PE.folioDeTextos([txt('12', 'medio')], ALTO), null, 'en medio de la pagina no es un folio');
  assert.equal(PE.folioDeTextos([txt('12'), txt('13')], ALTO), null, 'dos numeros distintos en el pie: duda');
  assert.equal(PE.folioDeTextos([txt('12'), txt('12')], ALTO), 12, 'el mismo dos veces es uno');
  for (const malo of ['12345', '0', '1a', '-3', '2.5', 'xii', '']) assert.equal(PE.folioDeTextos([txt(malo)], ALTO), null, malo);
  for (const roto of [null, 'x', 5, {}, { str: 5, y0: 760 }, { str: '4', y0: 'abajo' }]) assert.equal(PE.folioDeTextos([roto], ALTO), null);
  assert.equal(PE.folioDeTextos('no', ALTO), null);
  assert.equal(PE.folioDeTextos([txt('4')], 0), null);
});
await ok('un año en el pie junto al folio no lo tapa; un año solo pierde la votacion', () => {
  assert.equal(PE.folioDeTextos([txt('2026'), txt('12')], ALTO), 12);
  assert.equal(PE.folioDeTextos([txt('12'), txt('1999')], ALTO), 12);
  assert.equal(PE.folioDeTextos([txt('2026'), txt('1999')], ALTO), null, 'dos años: duda');
  assert.equal(PE.folioDeTextos([txt('2026'), txt('12'), txt('13')], ALTO), null, 'dos numeros de verdad: duda');
  assert.equal(PE.folioDeTextos([txt('2026', 'cabeza'), txt('7', 'cabeza')], ALTO), 7);
  assert.equal(PE.folioDeTextos([txt('2026')], ALTO), 2026, 'solo, cuenta aqui…');
  /* …pero el libro vota otra cosa: la pagina 5 (con el año solo en el pie) lleva su numero de verdad */
  const n = 10;
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i === 5 ? 2026 : i >= 1 && i <= 8 ? i : null)), n);
  assert.equal(f[5], 5);
  assert.deepEqual(f.slice(1, 9), [1, 2, 3, 4, 5, 6, 7, 8]);
});
await ok('numeroDeTexto (LeerEdicion): la caja de una cifra en la pagina vista, derecha y girada', async () => {
  const { numeroDeTexto } = await import('../src/scripts/portal/panel/dev/taller/LeerEdicion.js');
  /* pdf.js, escala 1: una pagina de 600 x 800 puntos sin girar → origen arriba */
  const recta = { transform: [1, 0, 0, -1, 0, 800] };
  const it = (str, x = 294, y = 30) => ({ str, transform: [10, 0, 0, 10, x, y], width: 12, height: 10 });
  assert.deepEqual(numeroDeTexto(recta, it('12')), { str: '12', y0: 760, y1: 770 });
  assert.equal(PE.folioDeTextos([numeroDeTexto(recta, it('12'))], 800), 12, 'cae en el pie');
  assert.equal(PE.folioDeTextos([numeroDeTexto(recta, it('3', 294, 780))], 800), 3, 'y arriba, en la cabeza');
  /* girada 90°: la matriz de pdf.js es [0, 1, 1, 0, 0, 0] (la pagina vista mide 800 x 600) */
  const girada = { transform: [0, 1, 1, 0, 0, 0] };
  const g = numeroDeTexto(girada, it('12', 294, 30));
  assert.deepEqual(g, { str: '12', y0: 294, y1: 306 });
  /* lo que no es una cifra suelta, o viene roto, no es candidato */
  for (const malo of [it('12a'), it('12345'), it(''), { str: '4' }, { str: '4', transform: [1, 0, 0, 1, 'x', 5] }, null, { str: 4, transform: [1, 0, 0, 1, 0, 0] }]) {
    assert.equal(numeroDeTexto(recta, malo), null);
  }
  const fuente = leer('src/scripts/portal/panel/dev/taller/LeerEdicion.js');
  assert.ok(!/localStorage|innerHTML/.test(fuente));
});
await ok('foliosDeEdicion: tapa sin numero y 4 hojas de principio, luego 1, 2, 3…', () => {
  /* tapa (0), 4 hojas sin numero (1-4), el texto numerado desde la 5 (folio 1), un comienzo de capitulo sin numero (la 9), contratapa */
  const n = 20;
  const cand = leerLibro(n, (i) => (i >= 5 && i <= 18 && i !== 9 ? i - 4 : null));
  const f = PE.foliosDeEdicion(cand, n);
  assert.equal(f.length, n);
  assert.deepEqual(f.slice(0, 5), [null, null, null, null, null], 'la tapa y el principio no llevan numero');
  assert.equal(f[5], 1);
  assert.equal(f[9], 5, 'el comienzo del capitulo lleva su numero aunque no lo tenga impreso');
  assert.equal(f[18], 14);
  assert.equal(f[19], null, 'la contratapa no');
  /* y el lector lo usa tal cual: la pagina 1 es la imagen 5 */
  const num = P.numeracion(n, { folios: f });
  assert.equal(num.primero, 1);
  assert.equal(num.indiceDe(1), 5);
  assert.equal(P.leerPagina('5', num).indice, 9);
});
await ok('foliosDeEdicion: un «139» suelto al pie de 2 paginas no inventa numeros: la cuenta empieza en la 1 tras la tapa', () => {
  const n = 12;
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i === 3 || i === 8 ? 139 : null)), n);
  assert.deepEqual(f, [null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null]);
  /* y en un libro numerado, el 139 suelto pierde la votacion y su pagina lleva el numero de verdad */
  const g = PE.foliosDeEdicion(leerLibro(n, (i) => (i === 4 ? 139 : i >= 1 && i <= 10 ? i : null)), n);
  assert.equal(g[4], 4);
  assert.equal(g[1], 1);
  assert.equal(g[10], 10);
  assert.equal(g[0], null);
});
await ok('foliosDeEdicion: sin ningun numero impreso, la hoja tras la tapa es la 1; tapa y contratapa sin numero', () => {
  const n = 8;
  const f = PE.foliosDeEdicion(leerLibro(n, () => null), n);
  assert.deepEqual(f, [null, 1, 2, 3, 4, 5, 6, null]);
  const r = PE.hojasDeEdicion(Array.from({ length: n }, () => ({ texto: 'x' })), 100, 200, f);
  assert.deepEqual(r.hojas.map((h) => h.folio), [undefined, 1, 2, 3, 4, 5, 6, undefined]);
  assert.deepEqual(PE.foliosDeHojas(PE.hojasSeguras(r.hojas, n)), f);
  const num = P.numeracion(n, { folios: PE.foliosDeHojas(r.hojas) });
  assert.equal(num.folioDe(0), null, 'la tapa no lleva numero');
  assert.equal(num.primero, 1); assert.equal(num.total, 6);
  assert.deepEqual(P.leerPagina('0', num), { indice: 1, ajustado: 'bajo' });
  assert.deepEqual(P.leerPagina('4', num), { indice: 4, ajustado: null });
});
await ok('foliosDeEdicion: TODA hoja entre las tapas lleva numero con el desfase ganador (PDF escaneado sin texto al principio)', () => {
  /* tapa, 5 hojas de PDF sin texto (1-5), texto numerado de la 6 a la 17 (el 6 al 17 impreso), un comienzo de capitulo sin numero, contratapa */
  const n = 20;
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i >= 6 && i <= 17 && i !== 10 ? i : null)), n);
  assert.deepEqual(f, [null, ...Array.from({ length: 18 }, (_, i) => i + 1), null]);
  assert.equal(f[1], 1, 'la primera hoja de PDF sin texto ya es la 1');
  assert.equal(f[18], 18, 'y las de despues del ultimo numero impreso tambien');
  const num = P.numeracion(n, { folios: f });
  assert.equal(num.primero, 1);
  assert.equal(num.indiceDe(1), 1);
  assert.deepEqual(P.leerPagina('3', num), { indice: 3, ajustado: null });
  assert.deepEqual(P.leerPagina('0', num), { indice: 1, ajustado: 'bajo' });
  for (let i = 1; i < n - 1; i++) assert.notEqual(num.folioDe(i), null, 'hoja ' + i);
});
await ok('foliosDeEdicion: numeros impresos que no concuerdan: manda el desfase que mas votos tiene, para todas las hojas', () => {
  const n = 14;
  /* 9 hojas dicen «i» (desfase 1); la 4 dice «40» y la 7 dice «2»: dos intrusos */
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i === 4 ? 40 : i === 7 ? 2 : i >= 1 && i <= 11 ? i : null)), n);
  assert.deepEqual(f, [null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, null]);
});
await ok('foliosDeEdicion: el desfase ganador pasa de 1 (el libro numera desde otro numero) y las hojas de antes del «1» quedan sin numero', () => {
  /* el 1 impreso cae en la hoja 3: las hojas 1 y 2 serian la -1 y la 0, que no existen */
  const n = 9;
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i >= 3 && i <= 6 ? i - 2 : null)), n);
  assert.deepEqual(f, [null, null, null, 1, 2, 3, 4, 5, null]);
  assert.equal(f[7], 5, 'despues del ultimo impreso, sigue la cuenta');
});
await ok('foliosDeEdicion: un libro SIN contratapa (la ultima hoja lleva su numero impreso) la numera', () => {
  const n = 8;
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i >= 1 ? i : null)), n);
  assert.deepEqual(f, [null, 1, 2, 3, 4, 5, 6, 7]);
  /* y si la ultima no lleva numero, es la contratapa */
  const g = PE.foliosDeEdicion(leerLibro(n, (i) => (i >= 1 && i <= 6 ? i : null)), n);
  assert.deepEqual(g, [null, 1, 2, 3, 4, 5, 6, null]);
});
await ok('foliosDeEdicion: hojas sueltas: una sola es tapa; dos son tapa y contratapa; tres, una con numero', () => {
  assert.deepEqual(PE.foliosDeEdicion([null], 1), [null]);
  assert.deepEqual(PE.foliosDeEdicion([null, null], 2), [null, null]);
  assert.deepEqual(PE.foliosDeEdicion([null, null, null], 3), [null, 1, null]);
  assert.deepEqual(PE.foliosDeEdicion([5], 1), [null], 'una hoja sola: la tapa, aunque lleve un numero');
});
await ok('foliosDeHojas: arregla al leer un enlace de antes (solo traia los numeros de la primera a la ultima hoja impresa)', () => {
  const hoja = (folio) => (folio ? { text: 'x', folio } : { text: 'x' });
  /* un PDF escaneado al principio: las hojas 1 y 2 sin texto, el 3 impreso en la hoja 3 (desfase 1), el 8 en la 8; la 9 y la 10 sin numero impreso */
  const viejo = [0, 0, 0, 3, 4, 5, 6, 7, 8, 0, 0, 0].map(hoja);
  assert.deepEqual(PE.foliosDeHojas(PE.hojasSeguras(viejo, 12)), [null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null]);
  /* un enlace de antes de los folios (ninguna hoja lo trae): lo mismo que un libro sin numeros */
  assert.deepEqual(PE.foliosDeHojas(PE.hojasSeguras([{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }], 4)), [null, 1, 2, null]);
  /* los numeros de una edicion nueva (ya completos) quedan como estan */
  const nuevo = PE.foliosDeEdicion(leerLibro(10, (i) => (i >= 1 && i <= 8 ? i : null)), 10);
  assert.deepEqual(PE.foliosDeHojas(nuevo.map(hoja)), nuevo);
  /* una edicion con el desfase en otra parte: 6 hojas de antes del «1» siguen sin numero */
  const otro = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 0].map(hoja);
  assert.deepEqual(PE.foliosDeHojas(otro), [null, null, null, null, 1, 2, 3, 4, 5, 6, 7].map((x, i, a) => (i === a.length - 1 ? null : x)));
  /* sin hojas: nada; una hoja: solo la tapa */
  assert.equal(PE.foliosDeHojas([]), null);
  assert.equal(PE.foliosDeHojas(null), null);
  assert.deepEqual(PE.foliosDeHojas([{ text: 'a' }]), [null]);
  /* lo hostil (hojas sin forma, folios como texto o enormes) no rompe la cuenta */
  assert.deepEqual(PE.foliosDeHojas([null, 5, { folio: '2' }, { folio: 1e9 }, undefined]), [null, 1, 2, 3, null]);
});
await ok('el campo «Pág.» de un enlace privado: la hoja de antes del texto ya tiene numero y escribir 1, 2, 3… llega a cada una', () => {
  const viejo = [0, 0, 0, 3, 4, 5, 6, 7, 8, 0, 0, 0].map((f) => (f ? { text: 'x', folio: f } : { text: 'x' }));
  const num = P.numeracion(12, { folios: PE.foliosDeHojas(PE.hojasSeguras(viejo, 12)) });
  for (let p = 1; p <= 10; p++) assert.deepEqual(P.leerPagina(String(p), num), { indice: p, ajustado: null }, 'pag ' + p);
  assert.equal(num.folioDe(1), 1, 'la hoja 1 de PDF sin texto ya no marca «—»');
  assert.deepEqual(P.leerPagina('11', num), { indice: 10, ajustado: 'alto' });
});
await ok('etiquetaDeHoja: una sola cuenta para la barra: numero, portada, contratapa, o sin numero; nunca «x / n» de imagenes', () => {
  const N = P.numeracion(8);
  assert.deepEqual(P.etiquetaDeHoja(N, 0, 8), { clave: 'portada' });
  assert.deepEqual(P.etiquetaDeHoja(N, 1, 8), { folio: 1 });
  assert.deepEqual(P.etiquetaDeHoja(N, 6, 8), { folio: 6 });
  assert.deepEqual(P.etiquetaDeHoja(N, 7, 8), { clave: 'contratapa' });
  /* una hoja de antes del «1» impreso (offset 3): ni portada ni contratapa, ni un numero de imagen */
  const O = P.numeracion(8, { offset: 3 });
  assert.deepEqual(P.etiquetaDeHoja(O, 2, 8), { clave: 'sinNumero' });
  assert.deepEqual(P.etiquetaDeHoja(O, 3, 8), { folio: 1 });
  /* fuera del libro: lo mas cercano */
  assert.deepEqual(P.etiquetaDeHoja(N, -4, 8), { clave: 'portada' });
  assert.deepEqual(P.etiquetaDeHoja(N, 99, 8), { clave: 'contratapa' });
  assert.deepEqual(P.etiquetaDeHoja(N, 'x', 8), { clave: 'portada' });
  for (const l of ['es', 'en']) for (const k of ['portada', 'contratapa', 'sinNumero']) assert.ok(UI[l]['lector.' + k], `${l} lector.${k}`);
  /* un libro de una hoja: solo es la tapa */
  assert.deepEqual(P.etiquetaDeHoja(P.numeracion(1), 0, 1), { clave: 'portada' });
});
await ok('etiquetaDeHoja: la hoja tras la tapa sin numero es el respaldo de la portada; la de antes de la contratapa, su respaldo', () => {
  /* Un libro impreso: portada, su respaldo, 1 … 8, el respaldo de la contraportada y la contraportada */
  const folios = [null, null, 1, 2, 3, 4, 5, 6, 7, 8, null, null];
  const N = P.numeracion(12, { folios });
  assert.deepEqual([...Array(12).keys()].map((x) => { const e = P.etiquetaDeHoja(N, x, 12); return e.folio || e.clave; }),
    ['portada', 'respaldoPortada', 1, 2, 3, 4, 5, 6, 7, 8, 'respaldoContra', 'contratapa']);
  /* Con numero, la hoja dice su numero (un libro que cuenta desde la hoja tras la tapa) */
  assert.deepEqual(P.etiquetaDeHoja(P.numeracion(12), 1, 12), { folio: 1 });
  assert.deepEqual(P.etiquetaDeHoja(P.numeracion(12), 10, 12), { folio: 10 });
  /* Las de en medio sin numero siguen siendo «sin número»; un libro de 3 hojas no tiene respaldo de contraportada */
  assert.deepEqual(P.etiquetaDeHoja(P.numeracion(12, { offset: 4 }), 2, 12), { clave: 'sinNumero' });
  assert.deepEqual(P.etiquetaDeHoja(P.numeracion(3, { folios: [null, null, null] }), 1, 3), { clave: 'respaldoPortada' });
  for (const l of ['es', 'en']) for (const k of ['respaldoPortada', 'respaldoContra']) assert.ok(UI[l]['lector.' + k], `${l} lector.${k}`);
  assert.equal(UI.es['lector.portada'], 'Portada');
  assert.equal(UI.es['lector.respaldoPortada'], 'Respaldo de portada');
  assert.equal(UI.es['lector.respaldoContra'], 'Respaldo de contraportada');
  assert.equal(UI.es['lector.contratapa'], 'Contraportada');
  assert.deepEqual(['portada', 'respaldoPortada', 'respaldoContra', 'contratapa'].map((k) => UI.en['lector.' + k]), ['Cover', 'Inside cover', 'Inside back cover', 'Back cover']);
});
await ok('leerPagina: «Portada», «Respaldo de portada», «Contraportada»… (y en ingles) llevan a su hoja', () => {
  const folios = [null, null, 1, 2, 3, 4, 5, 6, 7, 8, null, null], N = P.numeracion(12, { folios });
  const ir = (t) => P.leerPagina(t, N, 12);
  assert.deepEqual(ir('Portada'), { indice: 0, ajustado: null });
  assert.deepEqual(ir('  respaldo de portada '), { indice: 1, ajustado: null });
  assert.deepEqual(ir('Respaldo de la portada'), { indice: 1, ajustado: null });
  assert.deepEqual(ir('Respaldo de contraportada'), { indice: 10, ajustado: null });
  assert.deepEqual(ir('CONTRAPORTADA'), { indice: 11, ajustado: null });
  assert.deepEqual(ir('Contratapa'), { indice: 11, ajustado: null });
  assert.deepEqual(ir('Cover'), { indice: 0, ajustado: null });
  assert.deepEqual(ir('Front cover'), { indice: 0, ajustado: null });
  assert.deepEqual(ir('Inside cover'), { indice: 1, ajustado: null });
  assert.deepEqual(ir('Inside back cover'), { indice: 10, ajustado: null });
  assert.deepEqual(ir('Back cover'), { indice: 11, ajustado: null });
  /* Las cifras mandan: «3» sigue siendo la pág. 3; una palabra cualquiera no es una hoja */
  assert.deepEqual(ir('3'), { indice: 4, ajustado: null });
  assert.deepEqual(ir('hola'), { error: 'no-numero' });
  /* Sin saber cuantas hojas tiene el libro, solo cifras (como antes) */
  assert.deepEqual(P.leerPagina('Portada', N), { error: 'no-numero' });
});
await ok('una edicion nueva se numera como la mesa aunque el PDF no traiga ningun numero que leer (un PDF escaneado, o «Sin número» en todo)', async () => {
  const PE2 = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const NU = await import('../src/scripts/contenido/taller/Numeracion.js');
  const n = 12, c = NU.cuentaDeHojas({ modo: 'libro' }, { total: n, enPortada: 1, enContra: 1 });
  const mesa = Array.from({ length: n }, (_, i) => c.folioDe(i + 1));
  const e = NU.edicionDeMesa(mesa, n);
  assert.deepEqual(e.folios, [null, null, 1, 2, 3, 4, 5, 6, 7, 8, null, null]);
  /* Ni un numero impreso: sin la mesa, el lector contaria desde la hoja tras la tapa (2…9); con ella, lo mismo que la mesa */
  assert.deepEqual(PE2.foliosDeEdicion(Array(n).fill(null), n, e.sin).slice(2, 10), [2, 3, 4, 5, 6, 7, 8, 9]);
  const hojas = PE2.hojasDeEdicion(Array.from({ length: n }, () => ({ texto: '' })), 100, 140, e.folios, e.sin).hojas;
  assert.deepEqual(PE2.foliosDeHojas(PE2.hojasSeguras(hojas, n)), e.folios);
  /* Desde otra hoja (la 5) y una portada larga: igual */
  const otra = NU.cuentaDeHojas({ modo: 'hoja', hoja: 5 }, { total: n, enPortada: 3, enContra: 2 });
  const e2 = NU.edicionDeMesa(Array.from({ length: n }, (_, i) => otra.folioDe(i + 1)), n);
  assert.deepEqual(PE2.foliosDeHojas(PE2.hojasSeguras(PE2.hojasDeEdicion(Array.from({ length: n }, () => ({ texto: '' })), 100, 140, e2.folios, e2.sin).hojas, n)), e2.folios);
  /* Si el PDF no tiene las mismas hojas que la mesa, nada: el lector lee los numeros impresos, como siempre */
  assert.equal(NU.edicionDeMesa(mesa, n + 1), null);
  assert.equal(NU.edicionDeMesa(null, n), null);
});
await ok('PaginasEdicion: una hoja que el Taller dice sin numero (sinFolio) queda sin numero en el lector; las de antes no cambian', async () => {
  const PE2 = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const n = 12, cand = [null, null, 1, 2, 3, 4, 5, 6, 7, 8, null, null];
  /* Sin la marca, el desfase ganador numera toda hoja de en medio (lo de siempre) */
  assert.equal(PE2.foliosDeEdicion(cand, n)[10], 9);
  const sin = cand.map((_, i) => i === 1 || i === 10);
  const f = PE2.foliosDeEdicion(cand, n, sin);
  assert.deepEqual(f, [null, null, 1, 2, 3, 4, 5, 6, 7, 8, null, null]);
  /* La marca viaja en la hoja y vuelve al leerla; solo `true` cuenta */
  const r = PE2.hojasDeEdicion(Array.from({ length: n }, () => ({ texto: '' })), 100, 140, f, sin);
  assert.equal(r.hojas[10].sinFolio, true);
  assert.equal(r.hojas[3].sinFolio, undefined);
  const seguras = PE2.hojasSeguras([...r.hojas.slice(0, 3), { text: '', sinFolio: 'si' }, ...r.hojas.slice(4)], n);
  assert.equal(seguras[10].sinFolio, true);
  assert.equal(seguras[3].sinFolio, undefined);
  assert.deepEqual(PE2.foliosDeHojas(seguras), f);
  /* Una edicion de antes (sin la marca) se numera igual que antes */
  assert.deepEqual(PE2.foliosDeHojas(PE2.hojasSeguras(PE2.hojasDeEdicion(Array.from({ length: n }, () => ({ texto: '' })), 100, 140, cand).hojas, n))[10], 9);
});
await ok('el lector usa esa misma cuenta en la barra y en el asa (site.js ya no cuenta imagenes «x / n»)', () => {
  const fuente = leer('src/scripts/site.js');
  assert.ok(fuente.includes('etiquetaDeHoja'), 'site.js usa etiquetaDeHoja');
  assert.ok(!/vis.map((x) => x + 1).join('–')/.test(fuente), 'el asa ya no cuenta imagenes');
  assert.ok(!/replace('{n}', x + 1)/.test(fuente), 'la barra ya no cuenta imagenes');
});
await ok('foliosDeEdicion: respeta PAGINAS_MAX y no numera mas alla de FOLIO_MAX', () => {
  const f = PE.foliosDeEdicion(null, PE.PAGINAS_MAX + 50);
  assert.equal(f.length, PE.PAGINAS_MAX);
  assert.equal(f[0], null); assert.equal(f[1], 1); assert.equal(f[PE.PAGINAS_MAX - 2], PE.PAGINAS_MAX - 2); assert.equal(f[PE.PAGINAS_MAX - 1], null);
});
await ok('foliosDeEdicion: numeros en la cabeza, y un voto flojo (menos de la mitad) no vale', () => {
  const n = 10;
  const f = PE.foliosDeEdicion(leerLibro(n, (i) => (i >= 2 && i <= 8 ? i + 10 : null), 'cabeza'), n);
  assert.deepEqual(f, [null, 11, 12, 13, 14, 15, 16, 17, 18, null]);
  /* dos de acuerdo y tres sueltos: no son mas de la mitad */
  const g = PE.foliosDeEdicion([null, 50, 2, 3, 70, 90, null], 7);
  assert.deepEqual(g, [null, 1, 2, 3, 4, 5, null], 'voto flojo: la cuenta empieza en la 1 tras la tapa');
  assert.deepEqual(PE.foliosDeEdicion(null, 3), [null, 1, null]);
  assert.deepEqual(PE.foliosDeEdicion([1, 2, 3], 0), []);
});
await ok('los folios viajan en las hojas y lo hostil se tira: «3», -1, 2.5, 1e9', () => {
  const r = PE.hojasDeEdicion([{ texto: 'a' }, { texto: 'b' }, { texto: 'c' }], 100, 200, [null, 1, 2]);
  assert.deepEqual(r.hojas, [{ text: 'a' }, { text: 'b', folio: 1 }, { text: 'c', folio: 2 }]);
  assert.deepEqual(PE.foliosDeHojas(r.hojas), [null, 1, 2]);
  assert.deepEqual(PE.hojaDe({ texto: 'x' }, 100, 200, 1, '3'), { text: 'x' });
  const sucias = [{ text: 'a', folio: '3' }, { text: 'b', folio: -1 }, { text: 'c', folio: 2.5 }, { text: 'd', folio: 1e9 }, { text: 'e', folio: 0 }, { text: 'f', folio: true }, { text: 'g', folio: 7 }];
  const s = PE.hojasSeguras(sucias, 7);
  assert.deepEqual(s.map((h) => h.folio), [undefined, undefined, undefined, undefined, undefined, undefined, 7]);
  assert.deepEqual(PE.foliosDeHojas(s), [null, 1, 2, 3, 4, 5, null], 'un solo numero suelto no es un voto: la cuenta empieza en la 1 tras la tapa');
  /* y numeracion() tampoco se fia */
  const num = P.numeracion(3, { folios: ['3', -1, 1e9] });
  assert.equal(num.primero, null);
});

console.log('los marcadores (solo en este navegador)');
const M = await import('../src/scripts/lector/marcadores.js');
const almacenDe = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
};
const TOKEN = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
await ok('la clave de un enlace privado: siempre la misma, 32 hex, y nunca lleva el secreto', async () => {
  const a = await M.claveDeEnlace(TOKEN), b = await M.claveDeEnlace(TOKEN);
  assert.equal(a, b);
  assert.match(a, /^v:[0-9a-f]{32}$/);
  assert.ok(!a.includes(TOKEN) && !a.includes(TOKEN.slice(0, 8)));
  assert.notEqual(await M.claveDeEnlace(TOKEN.slice(0, 42) + 'B'), a);
  /* es SHA-256 de 'jlr-marcas-v1|' + secreto, cortado a 16 bytes */
  const { createHash } = await import('node:crypto');
  assert.equal(a, 'v:' + createHash('sha256').update('jlr-marcas-v1|' + TOKEN).digest('hex').slice(0, 32));
  assert.equal(await M.claveDeEnlace(''), null);
  assert.equal(await M.claveDeEnlace(TOKEN, null), null);
  /* lo guardado tampoco lo lleva */
  const al = almacenDe();
  M.crearMarcadores(al, a, 10).poner(3, 4);
  assert.ok(![...al.m].join('|').includes(TOKEN));
});
await ok('la clave de Recursos: id e idioma con su forma, o nada', () => {
  assert.equal(M.claveRecursos('ahava', 'es'), 'r:ahava:es');
  assert.equal(M.claveRecursos('libro-2', 'all'), 'r:libro-2:all');
  for (const [id, l] of [['', 'es'], ['../x', 'es'], ['Ahava', 'es'], ['a b', 'es'], ['ahava', 'ES'], ['ahava', 'e'], ['x'.repeat(65), 'es'], [5, 'es'], ['ahava', null], ['-a', 'es']]) assert.equal(M.claveRecursos(id, l), null, `${id}/${l}`);
  assert.ok(M.claveValida('r:ahava:es') && M.claveValida('v:' + '0'.repeat(32)));
  assert.ok(!M.claveValida('v:' + TOKEN) && !M.claveValida('r:ahava') && !M.claveValida(null));
});
await ok('marcar y desmarcar: se guarda en su sitio, por orden, sin texto de la pagina', () => {
  const al = almacenDe();
  const mk = M.crearMarcadores(al, 'r:ahava:es', 12, { ahora: () => 1700000000 });
  assert.equal(mk.poner(7, 6), 'ok');
  assert.equal(mk.poner(2, 1), 'ok');
  assert.equal(mk.poner(7, 6), 'ya');
  assert.equal(mk.tiene(7), true);
  assert.deepEqual(JSON.parse(al.m.get('jlr:marcas:v1:r:ahava:es')), { n: 12, m: [{ p: 2, f: 1, t: 1700000000 }, { p: 7, f: 6, t: 1700000000 }] });
  assert.deepEqual(JSON.parse(al.m.get('jlr:marcas:v1')), ['r:ahava:es']);
  /* vuelve a leerse igual al abrir otra vez (una recarga) */
  assert.deepEqual(M.crearMarcadores(al, 'r:ahava:es', 12).lista().map((x) => x.p), [2, 7]);
  assert.equal(mk.quitar(2), 'ok');
  assert.equal(mk.quitar(2), 'no');
  assert.equal(mk.quitar(7), 'ok');
  assert.equal(al.m.has('jlr:marcas:v1:r:ahava:es'), false, 'sin marcas no queda nada');
  assert.equal(al.m.has('jlr:marcas:v1'), false);
  /* fuera del libro, no */
  for (const p of [-1, 12, 1.5, '3', null]) assert.equal(mk.poner(p, 1), 'fuera');
  assert.equal(mk.poner(4, '9'), 'ok');
  assert.equal(mk.lista()[0].f, null, 'un folio que no es numero no se guarda');
});
await ok('topes: 100 marcas por libro y 60 libros; se olvida el libro tocado hace mas tiempo', () => {
  const al = almacenDe();
  const mk = M.crearMarcadores(al, 'r:ahava:es', 500);
  for (let p = 0; p < M.MARCAS_MAX; p++) assert.equal(mk.poner(p, p + 1), 'ok');
  assert.equal(mk.poner(300, 301), 'lleno');
  assert.equal(mk.lista().length, 100);
  for (let i = 0; i < M.LIBROS_MAX; i++) M.crearMarcadores(al, `r:libro-${i}:es`, 10).poner(1, 1);
  assert.equal(al.m.has('jlr:marcas:v1:r:ahava:es'), false, 'el mas viejo (ahava) se olvido');
  assert.ok(al.m.has('jlr:marcas:v1:r:libro-0:es'));
  const indice = JSON.parse(al.m.get('jlr:marcas:v1'));
  assert.equal(indice.length, 60);
  /* tocar uno lo hace el mas nuevo: el siguiente en irse es otro */
  M.crearMarcadores(al, 'r:libro-0:es', 10).poner(2, 2);
  M.crearMarcadores(al, 'r:nuevo:es', 10).poner(1, 1);
  assert.ok(al.m.has('jlr:marcas:v1:r:libro-0:es'));
  assert.equal(al.m.has('jlr:marcas:v1:r:libro-1:es'), false);
});
await ok('lo guardado se revisa: paginas fuera, repetidas, un libro con otro numero de paginas, JSON roto', () => {
  const al = almacenDe();
  al.setItem('jlr:marcas:v1:r:ahava:es', JSON.stringify({ n: 20, m: [{ p: 3, f: 2, t: 5 }, { p: 3, f: 2, t: 5 }, { p: 15, f: 14, t: 5 }, { p: -1 }, { p: 2.5 }, { p: '4' }, null, 7, { p: 5, f: 'x', t: -3 }] }));
  const mk = M.crearMarcadores(al, 'r:ahava:es', 10);
  assert.deepEqual(mk.lista(), [{ p: 3, f: 2, t: 5 }, { p: 5, f: null, t: 0 }], 'el libro ahora tiene 10 paginas: la 15 se cae');
  mk.poner(9, 8);
  assert.equal(JSON.parse(al.getItem('jlr:marcas:v1:r:ahava:es')).n, 10);
  for (const roto of ['{', 'null', '[]', '"x"', '{"m":"no"}', '{"m":[{"p":1e400}]}', 'x'.repeat(300000)]) {
    al.setItem('jlr:marcas:v1:r:emet:es', roto);
    assert.deepEqual(M.crearMarcadores(al, 'r:emet:es', 10).lista(), [], roto.slice(0, 20));
  }
  al.setItem('jlr:marcas:v1', '{roto');
  assert.equal(M.crearMarcadores(al, 'r:emet:es', 10).poner(1, 1), 'ok');
  assert.deepEqual(JSON.parse(al.getItem('jlr:marcas:v1')), ['r:emet:es']);
  assert.equal(M.crearMarcadores(al, 'no-vale', 10), null);
  assert.equal(M.crearMarcadores(null, 'r:emet:es', 10), null);
});
await ok('un almacen que falla no rompe nada: se dice, y no se marca', () => {
  const tira = { getItem() { throw new Error('x'); }, setItem() { throw new Error('lleno'); }, removeItem() { throw new Error('x'); } };
  assert.equal(M.almacenDisponible(tira), false);
  assert.equal(M.almacenDisponible(null), false);
  assert.equal(M.almacenDisponible({}), false);
  assert.equal(M.almacenDisponible(almacenDe()), true);
  const mk = M.crearMarcadores(tira, 'r:ahava:es', 10);
  assert.deepEqual(mk.lista(), []);
  assert.equal(mk.poner(1, 1), 'falla');
  assert.equal(mk.tiene(1), false, 'lo que no se guardo no se muestra como marcado');
  /* lleno a medias: guarda la marca pero no el indice */
  const al = almacenDe();
  const medio = { getItem: al.getItem, removeItem: al.removeItem, setItem: (k, v) => { if (k === 'jlr:marcas:v1') throw new Error('lleno'); al.setItem(k, v); } };
  const m2 = M.crearMarcadores(medio, 'r:ahava:es', 10);
  assert.equal(m2.poner(1, 1), 'ok');
  assert.equal(m2.tiene(1), true);
});
await ok('dos pestañas con el mismo libro: una no pisa las marcas de la otra (ni el indice)', () => {
  const al = almacenDe();
  const a = M.crearMarcadores(al, 'r:ahava:es', 12);
  const b = M.crearMarcadores(al, 'r:ahava:es', 12);
  assert.equal(a.poner(2, 2), 'ok');
  assert.equal(b.poner(5, 5), 'ok');
  assert.deepEqual(JSON.parse(al.getItem('jlr:marcas:v1:r:ahava:es')).m.map((x) => x.p), [2, 5], 'la segunda vio la marca de la primera');
  assert.deepEqual(b.lista().map((x) => x.p), [2, 5]);
  assert.equal(a.quitar(5), 'ok', 'la primera puede quitar la que puso la otra');
  assert.deepEqual(JSON.parse(al.getItem('jlr:marcas:v1:r:ahava:es')).m.map((x) => x.p), [2]);
  assert.equal(b.quitar(5), 'no', 'ya no estaba');
  assert.deepEqual(b.lista().map((x) => x.p), [2], 'y la otra se pone al dia');
  assert.equal(b.poner(2, 2), 'ya');
  /* el indice tambien se vuelve a leer: otro libro en otra pestaña no se pierde */
  M.crearMarcadores(al, 'r:emet:es', 12).poner(1, 1);
  a.poner(7, 7);
  assert.deepEqual(JSON.parse(al.getItem('jlr:marcas:v1')).sort(), ['r:ahava:es', 'r:emet:es']);
  /* un almacen que no deja LEER no hace que se pisen las marcas guardadas */
  const datos = al.getItem('jlr:marcas:v1:r:ahava:es');
  const ciego = { getItem: () => { throw new Error('x'); }, setItem: al.setItem, removeItem: al.removeItem };
  const c = M.crearMarcadores(ciego, 'r:ahava:es', 12);
  assert.equal(c.poner(9, 9), 'falla');
  assert.equal(c.quitar(2), 'falla');
  assert.equal(al.getItem('jlr:marcas:v1:r:ahava:es'), datos, 'lo guardado sigue igual');
});
await ok('un libro privado se olvida a los 90 dias de su ultima marca; uno de Recursos no', () => {
  const al = almacenDe();
  const DIA = 86400, HOY = 1800000000;
  const v1 = 'v:' + 'a'.repeat(32), v2 = 'v:' + 'b'.repeat(32);
  M.crearMarcadores(al, v1, 10, { ahora: () => HOY - 91 * DIA }).poner(1, 1);
  M.crearMarcadores(al, v2, 10, { ahora: () => HOY - 10 * DIA }).poner(1, 1);
  M.crearMarcadores(al, 'r:ahava:es', 10, { ahora: () => HOY - 400 * DIA }).poner(1, 1);
  /* al abrir el viejo, ya no tiene nada */
  const viejo = M.crearMarcadores(al, v1, 10, { ahora: () => HOY });
  assert.deepEqual(viejo.lista(), []);
  assert.equal(al.m.has('jlr:marcas:v1:' + v1), false);
  assert.ok(!JSON.parse(al.getItem('jlr:marcas:v1')).includes(v1));
  /* al tocar el indice (marcar otro libro), los privados vencidos se van; el reciente y el de Recursos se quedan */
  M.crearMarcadores(al, v1, 10, { ahora: () => HOY - 100 * DIA }).poner(2, 2);
  M.crearMarcadores(al, 'r:emet:es', 10, { ahora: () => HOY }).poner(3, 3);
  const indice = JSON.parse(al.getItem('jlr:marcas:v1'));
  assert.ok(!indice.includes(v1) && !al.m.has('jlr:marcas:v1:' + v1), 'el privado vencido se olvido');
  assert.ok(indice.includes(v2) && al.m.has('jlr:marcas:v1:' + v2));
  assert.ok(indice.includes('r:ahava:es') && al.m.has('jlr:marcas:v1:r:ahava:es'));
  /* una marca reciente en el viejo lo mantiene vivo */
  const reabierto = M.crearMarcadores(al, v2, 10, { ahora: () => HOY + 70 * DIA });
  assert.equal(reabierto.lista().length, 1);
  assert.equal(reabierto.poner(4, 4), 'ok');
  assert.equal(M.crearMarcadores(al, v2, 10, { ahora: () => HOY + 150 * DIA }).lista().length, 2, 'la marca mas nueva manda');
  assert.equal(M.crearMarcadores(al, v2, 10, { ahora: () => HOY + 161 * DIA }).lista().length, 0);
});
await ok('un indice enorme y ajeno: se recorta a 60 y el trabajo tiene tope', () => {
  const al = almacenDe();
  const ajenos = Array.from({ length: 2000 }, (_, i) => `r:x${i}:es`);
  al.setItem('jlr:marcas:v1', JSON.stringify(ajenos));
  let borrados = 0;
  const cuenta = { getItem: al.getItem, setItem: al.setItem, removeItem: (k) => { borrados++; al.removeItem(k); } };
  M.crearMarcadores(cuenta, 'r:ahava:es', 10).poner(1, 1);
  const indice = JSON.parse(al.getItem('jlr:marcas:v1'));
  assert.equal(indice.length, 60);
  assert.equal(indice.at(-1), 'r:ahava:es');
  assert.ok(borrados <= 60, `borro ${borrados}`);
});
await ok('el lector y sus marcas: el secreto no sale de vista.js, solo la huella llega a site.js; pliegos y recorrido sin almacen', () => {
  const vista = leer('src/scripts/lector/vista.js');
  assert.match(vista, /const marcas = await claveDeEnlace\(token\);/);
  assert.match(vista, /folios: libro\.folios, marcas, src/);
  assert.ok(!/token[^\n]*localStorage|localStorage/.test(vista), 'vista.js no guarda nada');
  const site = leer('src/scripts/site.js');
  assert.match(site, /claveValida\(x\.marcas\) && x\.marcas\.startsWith\('v:'\) \? x\.marcas : null/);
  assert.match(site, /almacenDisponible\(window\.localStorage\)/);
  const mod = leer('src/scripts/lector/marcadores.js');
  const codigo = mod.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/localStorage|sessionStorage|indexedDB|innerHTML|document\./.test(codigo), 'marcadores.js recibe su almacen; no toca la pagina');
  for (const f of ['src/scripts/lector/pliegos.js', 'src/scripts/lector/recorrido.js']) assert.ok(!/localStorage|sessionStorage|marcadores/.test(leer(f)), f);
  /* la tecla M no choca con otra del lector, y dejarla apretada no marca y desmarca sin parar */
  assert.equal((site.match(/e\.key === 'm' \|\| e\.key === 'M'/g) || []).length, 1);
  assert.match(site, /if \(e\.repeat\) return;\s*alternarMarca\(\);/);
});

console.log('cada pagina se marca sola (el pliego de pantalla ancha)');
const tiene = (...ps) => (p) => ps.includes(p);
const folios = (p) => (p >= 2 && p <= 17 ? p - 1 : null);     // tapa, guarda, 1…16, guarda, contratapa (20 imagenes)
const palabras = (l) => (k) => UI[l]['lector.' + k];
await ok('opcionesDeMarca: una pagina a la vista es un toque; dos, elegir; la de la izquierda primero', () => {
  /* el telefono (una pagina), la tapa y la contratapa: un toque */
  assert.deepEqual(M.opcionesDeMarca([6], { n: 20, folioDe: folios }), { modo: 'una', ops: [{ p: 6, lado: 'sola', nombre: { k: 'pag', n: 5 }, marcada: false }] });
  assert.equal(M.opcionesDeMarca([0], { n: 20, folioDe: folios }).ops[0].nombre.k, 'portada');
  assert.equal(M.opcionesDeMarca([19], { n: 20, folioDe: folios }).ops[0].nombre.k, 'contratapa');
  /* un pliego: las dos, por orden, cada una con su estado (no «el pliego»: marcar la derecha no marca la izquierda) */
  const o = M.opcionesDeMarca([7, 6], { n: 20, folioDe: folios, tiene: tiene(7) });
  assert.equal(o.modo, 'elegir');
  assert.deepEqual(o.ops.map((x) => [x.p, x.lado, x.marcada]), [[6, 'izq', false], [7, 'der', true]]);
  assert.deepEqual(o.ops.map((x) => x.nombre), [{ k: 'pag', n: 5 }, { k: 'pag', n: 6 }]);
  /* la guarda sin numero tras la tapa es su respaldo; la de antes de la contratapa, el suyo; otra de en medio, «Hoja N» */
  assert.deepEqual(M.opcionesDeMarca([1, 2], { n: 20, folioDe: folios }).ops.map((x) => x.nombre), [{ k: 'respaldoPortada', n: null }, { k: 'pag', n: 1 }]);
  assert.deepEqual(M.opcionesDeMarca([18], { n: 20, folioDe: folios }).ops[0].nombre, { k: 'respaldoContra', n: null });
  assert.deepEqual(M.opcionesDeMarca([3], { n: 20, folioDe: (p) => (p >= 5 ? p : null) }).ops[0].nombre, { k: 'hoja', n: 4 });
  /* lo que no es una pagina del libro no cuenta, ni se repite, ni pasa de dos */
  assert.deepEqual(M.opcionesDeMarca([], { n: 20 }), { modo: 'nada', ops: [] });
  assert.deepEqual(M.opcionesDeMarca(null, { n: 20 }), { modo: 'nada', ops: [] });
  assert.equal(M.opcionesDeMarca([4, 4], { n: 20 }).modo, 'una');
  assert.deepEqual(M.opcionesDeMarca([-1, 2.5, '3', 20, 5], { n: 20 }).ops.map((x) => x.p), [5]);
  assert.equal(M.opcionesDeMarca([3, 4, 5], { n: 20 }).ops.length, 2);
  assert.equal(M.opcionesDeMarca([3, 4], { n: 0 }).modo, 'nada');
  assert.equal(M.opcionesDeMarca([3, 4]).modo, 'nada');
});
await ok('las palabras de una hoja: «Pág. 12» en el selector, y la cinta dice lo que hara', () => {
  const es = palabras('es'), en = palabras('en');
  assert.equal(M.decirHoja({ k: 'pag', n: 12 }, es), 'Pág. 12');
  assert.equal(M.decirHoja({ k: 'hoja', n: 3 }, es), 'Hoja 3 (sin número)');
  assert.equal(M.decirHoja({ k: 'portada', n: null }, en), 'Cover');
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: { k: 'pag', n: 12 } }, es), 'Marcar la pág. 12');
  assert.equal(M.rotuloDeCinta({ marcada: true, nombre: { k: 'pag', n: 12 } }, es), 'Quitar la marca de la pág. 12');
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: { k: 'hoja', n: 2 } }, es), 'Marcar la hoja 2 (sin número)');
  assert.equal(M.rotuloDeCinta({ marcada: true, nombre: { k: 'contratapa', n: null } }, es), 'Quitar la marca de la contraportada');
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: { k: 'pag', n: 12 } }, en), 'Bookmark page 12');
  assert.equal(M.rotuloDeCinta({ marcada: true, nombre: { k: 'portada', n: null } }, en), 'Remove the bookmark from the cover');
  assert.equal(M.decirHoja({ k: 'respaldoPortada', n: null }, es), 'Respaldo de portada');
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: { k: 'respaldoContra', n: null } }, es), 'Marcar el respaldo de la contraportada');
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: { k: 'respaldoPortada', n: null } }, en), 'Bookmark the inside cover');
  assert.deepEqual(M.nombreDeHoja(1, null, 12), { k: 'respaldoPortada', n: null });
  assert.deepEqual(M.nombreDeHoja(10, null, 12), { k: 'respaldoContra', n: null });
  assert.deepEqual(M.nombreDeHoja(1, 1, 12), { k: 'pag', n: 1 });
  assert.deepEqual(M.nombreDeHoja(2, null, 12), { k: 'hoja', n: 3 });
  /* un «$&» en lo que llega no se vuelve otra cosa al reemplazar */
  assert.equal(M.decirHoja({ k: 'pag', n: '$&' }, es), 'Pág. $&');
  for (const k of M.CLAVES_HOJA) assert.ok(UI.es['lector.' + k] && UI.en['lector.' + k], `falta lector.${k}`);
});
await ok('los nombres de las marcas no se repiten: una hoja sin numero (antes del «1» impreso) no se confunde con una «Pág. N»', () => {
  const es = palabras('es'), en = palabras('en');
  const n = 12, N = P.numeracion(n, { offset: 4 });          // tapa, 3 hojas sin numero, 1 … 7, contratapa
  const nombres = [...Array(n).keys()].map((p) => M.decirHoja(M.nombreDeHoja(p, N.folioDe(p), n), es));
  assert.equal(new Set(nombres).size, n, nombres.join(' | '));
  assert.equal(nombres[0], 'Portada'); assert.equal(nombres[n - 1], 'Contraportada');
  assert.equal(nombres[1], 'Respaldo de portada'); assert.equal(nombres[2], 'Hoja 3 (sin número)'); assert.equal(nombres[5], 'Pág. 2');
  const ingles = [...Array(n).keys()].map((p) => M.decirHoja(M.nombreDeHoja(p, N.folioDe(p), n), en));
  assert.equal(new Set(ingles).size, n, ingles.join(' | '));
  assert.ok(M.decirHoja({ k: 'hoja', n: 2 }, en, 'frase').includes('no page number'));
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: M.nombreDeHoja(2, N.folioDe(2), n) }, es), 'Marcar la hoja 3 (sin número)');
  assert.equal(M.rotuloDeCinta({ marcada: false, nombre: M.nombreDeHoja(1, N.folioDe(1), n) }, es), 'Marcar el respaldo de la portada');
});
await ok('marcar una pagina del pliego no toca la otra; quitar una deja la otra', () => {
  const mk = M.crearMarcadores(almacenDe(), 'r:ahava:es', 20, { ahora: () => 1700000000 });
  /* solo la derecha */
  assert.equal(mk.poner(7, 6), 'ok');
  let o = M.opcionesDeMarca([6, 7], { n: 20, folioDe: folios, tiene: mk.tiene });
  assert.deepEqual(o.ops.map((x) => x.marcada), [false, true]);
  /* y la izquierda: las dos */
  assert.equal(mk.poner(6, 5), 'ok');
  o = M.opcionesDeMarca([6, 7], { n: 20, folioDe: folios, tiene: mk.tiene });
  assert.deepEqual(o.ops.map((x) => x.marcada), [true, true]);
  /* quitar una (la derecha) deja la izquierda */
  assert.equal(mk.quitar(7), 'ok');
  o = M.opcionesDeMarca([6, 7], { n: 20, folioDe: folios, tiene: mk.tiene });
  assert.deepEqual(o.ops.map((x) => x.marcada), [true, false]);
  assert.deepEqual(mk.lista().map((x) => x.p), [6]);
});
await ok('site.js: «Marcar» y M eligen con dos paginas, alternan con una; la cinta de cada pagina es un boton', () => {
  const site = leer('src/scripts/site.js');
  const alternar = site.slice(site.indexOf('function alternarMarca()'), site.indexOf('/* «¿CUÁL MARCAR?»'));
  assert.ok(alternar.length > 100);
  assert.match(alternar, /if \(eligeAbierto\(\)\) \{ cerrarElige\(true\); return; \}/);
  assert.match(alternar, /if \(o\.modo === 'una'\) alternarPagina\(o\.ops\[0\]\.p\);\s*else if \(o\.modo === 'elegir'\) \{/);
  /* M con los botones escondidos (el asa): vuelven y el selector se abre (antes no pasaba nada) */
  assert.match(alternar, /if \(solo\) ponerSolo\(false\);\s*abrirElige\(\);/);
  /* un dedo a ciegas sobre una cinta sin marca no marca; el teclado (detail 0) y el raton si */
  assert.match(site, /if \(cm && !toqueACiegas\(e, cm\)\) alternarPagina\(/);
  assert.match(site, /const toqueACiegas = \(e, cinta\) => e\.detail > 0 && \(e\.pointerType \|\| tipoDeToque\) === 'touch' && !cinta\.parentElement\.hasAttribute\('data-marca'\);/);
  /* el «una pulsada quita las dos» se fue */
  const bloque = site.slice(site.indexOf('/* ---- LOS MARCADORES ----'), site.indexOf('/* ---- EL ÍNDICE ----'));
  assert.ok(bloque.length > 2000 && !/puestas|quedan|marcaQueda/.test(bloque), 'ya no se quitan dos marcas de una vez');
  assert.ok(!/marcaQueda/.test(site));
  /* una pagina: se quita o se pone, y si el almacen falla se dice (y no se dice «quitada») */
  const una = site.slice(site.indexOf('function alternarPagina(p)'), site.indexOf('function alternarMarca()'));
  assert.match(una, /if \(r === 'falla'\) decir\(tl\('marcaNoQuita'\), 4200\);\s*else decir\(tl\('marcaQuitada'\)\);/);
  assert.match(una, /else if \(r === 'lleno'\) decir\(tl\('marcasLlenas'\), 4200\);\s*else decir\(tl\('marcaNo'\), 4200\);/);
  /* «Marcar» es interruptor con una pagina y abre el selector con dos (nunca las dos cosas a la vez) */
  const pintar = site.slice(site.indexOf('function pintarMarcar()'), site.indexOf('function alternarPagina(p)'));
  assert.match(pintar, /marcarBtn\.removeAttribute\('aria-pressed'\);\s*marcarBtn\.setAttribute\('aria-expanded'/);
  assert.match(pintar, /marcarBtn\.setAttribute\('aria-pressed'[^;]*;\s*marcarBtn\.removeAttribute\('aria-expanded'\);/);
  /* el selector: flechas sin pasar hojas, Escape (por orden) y M lo cierran; cada opcion es un interruptor */
  assert.match(site, /elige\.addEventListener\('keydown'[\s\S]{0,400}e\.stopPropagation\(\);/);
  assert.match(site, /else if \(eligeAbierto\(\)\) cerrarElige\(true\);/);
  assert.match(site, /b\.setAttribute\('aria-pressed', String\(op\.marcada\)\);/);
  /* la cinta: un boton sin hijos (la libreria solo deja pasar el toque que cae en el boton mismo), que el libro escucha */
  const cinta = site.slice(site.indexOf("const cinta = h('button', 'flip__cinta');"), site.indexOf("const txt = texts[i] && texts[i].text;"));
  assert.match(cinta, /cinta\.type = 'button';\s*cinta\.dataset\.flipMarca = String\(i\);\s*cinta\.hidden = true;\s*pg\.appendChild\(cinta\);/);
  assert.ok(!/cinta\.append|cinta\.textContent|cinta\.innerHTML/.test(site));
  assert.match(site, /const cm = e\.target\.closest\('\[data-flip-marca\]'\);\s*if \(cm && !toqueACiegas\(e, cm\)\) alternarPagina\(Number\(cm\.dataset\.flipMarca\)\);/);
  /* y el dedo del telefono y el raton no empiezan a pasar la hoja sobre un boton */
  assert.match(site, /if \(!fb \|\| e\.button > 0 \|\| e\.target\.closest\('a, button'\)\) return;/);
  /* se cierra con todo lo que mueve el muelle: el asa, salir del lector, cambiar de tamaño */
  assert.ok((site.match(/cerrarElige\(/g) || []).length >= 8);
});
await ok('la cinta en la pagina: junto al lomo (las esquinas de fuera doblan la hoja), con sitio para el dedo y foco visible', () => {
  const css = leer('src/styles/base.css');
  const c = css.slice(css.indexOf('.flip__cinta {'), css.indexOf('/* Mientras el libro llega'));
  assert.match(c, /\.flip__cinta \{[^}]*left: 6%/);
  assert.match(c, /\.flip__page\.--left > \.flip__cinta \{ left: auto; right: 6%; \}/);
  assert.match(c, /\.flip__cinta::after \{[^}]*width: max\(100%, 2\.75rem\); height: max\(100%, 2\.75rem\)/);
  assert.match(c, /\.flip__cinta:focus-visible \{ outline: 2px solid #16231A/);
  assert.match(c, /@media \(hover: none\) \{ \.flip__page:not\(\[data-marca\]\) > \.flip__cinta \{ pointer-events: none; \} \}/);
  assert.ok(!/pointer-events/.test(c.slice(0, c.indexOf('}'))), 'la cinta recibe toques');
  assert.match(css, /\.lector__elige-op \{[^}]*min-height: var\(--l-toque\)/);
  assert.match(css, /\.lector__elige-op\[aria-pressed="true"\] svg \{ color: var\(--l-oro\); fill: currentColor; \}/);
});

console.log('«Compartir»');
const C = await import('../src/scripts/lector/compartir.js');
await ok('compartir.js: solo { title, text, url } del enlace corto, y las tres direcciones bien codificadas', () => {
  const url = 'https://juanjolopezramirez.com/ahava';
  assert.deepEqual(C.datosParaCompartir('Ahavá', url), { title: 'Ahavá', text: 'Ahavá', url });
  assert.deepEqual(C.datosParaCompartir('', url), { url });
  assert.deepEqual(C.datosParaCompartir('  Uno\n\tdos  ', url), { title: 'Uno dos', text: 'Uno dos', url });
  /* nunca un archivo, y solo un enlace https limpio */
  assert.ok(!('files' in C.datosParaCompartir('x', url)));
  for (const malo of ['http://a.co/x', 'javascript:alert(1)', 'https://a.co/ x', 'https://a.co/"x', '', null, 'https://a.co/' + 'x'.repeat(400)]) {
    assert.equal(C.datosParaCompartir('x', malo), null, String(malo));
    assert.equal(C.enlacesParaCompartir('x', malo), null, String(malo));
  }
  /* tildes, «&», «#» y «?» del titulo no rompen la direccion */
  const t = 'Fe & Ágape #1? Sí';
  const e = C.enlacesParaCompartir(t, url);
  assert.equal(e.whatsapp, 'https://wa.me/?text=' + encodeURIComponent(t + '\n' + url));
  assert.equal(e.whatsapp, 'https://wa.me/?text=Fe%20%26%20%C3%81gape%20%231%3F%20S%C3%AD%0Ahttps%3A%2F%2Fjuanjolopezramirez.com%2Fahava');
  assert.equal(e.correo, 'mailto:?subject=Fe%20%26%20%C3%81gape%20%231%3F%20S%C3%AD&body=https%3A%2F%2Fjuanjolopezramirez.com%2Fahava');
  assert.equal(e.telegram, 'https://t.me/share/url?url=https%3A%2F%2Fjuanjolopezramirez.com%2Fahava&text=Fe%20%26%20%C3%81gape%20%231%3F%20S%C3%AD');
  /* cada valor, leido de vuelta, es exactamente lo que se queria mandar */
  assert.equal(new URL(e.whatsapp).searchParams.get('text'), t + '\n' + url);
  assert.equal(new URL(e.telegram).searchParams.get('text'), t);
  assert.equal(new URL(e.telegram).searchParams.get('url'), url);
  for (const v of Object.values(e)) assert.ok(!/\.pdf/i.test(v) && !/#/.test(v), v);
  /* sin titulo: solo el enlace */
  const s0 = C.enlacesParaCompartir('', url);
  assert.equal(s0.correo, 'mailto:?body=https%3A%2F%2Fjuanjolopezramirez.com%2Fahava');
  assert.equal(s0.telegram, 'https://t.me/share/url?url=https%3A%2F%2Fjuanjolopezramirez.com%2Fahava');
  assert.equal(s0.whatsapp, 'https://wa.me/?text=https%3A%2F%2Fjuanjolopezramirez.com%2Fahava');
  /* un emoji justo en el tope (200 caracteres) no queda partido, y una mitad suelta no rompe nada */
  const largo = 'a'.repeat(199) + '\u{1F54A}' + 'b';
  const cortado = C.datosParaCompartir(largo, url).title;
  assert.equal(Array.from(cortado).length, 200);
  assert.ok(cortado.endsWith('\u{1F54A}'), 'el emoji entero');
  assert.ok(cortado.isWellFormed ? cortado.isWellFormed() : true);
  assert.equal(C.datosParaCompartir('a'.repeat(200) + '\u{1F54A}', url).title, 'a'.repeat(200));
  const suelta = C.datosParaCompartir('Fe \uD83D y \uDC4D', url).title;
  assert.equal(suelta, 'Fe � y �');
  assert.doesNotThrow(() => C.enlacesParaCompartir('x\uD800', url));
  assert.equal(new URL(C.enlacesParaCompartir('x\uD800', url).telegram).searchParams.get('text'), 'x�');
  assert.equal(C.enlacesParaCompartir('\u{1F54A} Paz', url).correo, 'mailto:?subject=' + encodeURIComponent('\u{1F54A} Paz') + '&body=' + encodeURIComponent(url));
  /* el modulo no toca la pagina, ni archivos */
  const mod = leer('src/scripts/lector/compartir.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/document\.|window\.|navigator\.|files|Blob|File\(|\.pdf|fetch\(/.test(mod));
});
await ok('compartir en site.js: la hoja del aparato (tambien en el ordenador) con { title, url } y nada mas; sin ella, el menu', () => {
  const site = leer('src/scripts/site.js');
  const c = site.slice(site.indexOf('const puedeCompartir = '), site.indexOf('/* EL MENU DE REPUESTO'));
  assert.ok(c.length > 200);
  assert.match(c, /typeof navigator\.share !== 'function'\) return false;/);
  assert.match(c, /navigator\.canShare\(datos\) !== false/);
  /* el libro privado no se comparte */
  assert.match(c, /if \(!id \|\| privado\.has\(id\) \|\| !LIBRO\.has\(id\) \|\| compartiendo\) return;/);
  assert.match(site, /if \(!id \|\| privado\.has\(id\) \|\| !LIBRO\.has\(id\)\) return;\s*const corto = enlaceCorto/, 'copiarEnlace: solo libros de la biblioteca');
  /* el enlace corto del libro, con la pagina de «Abrir en…» (por omision, la que se mira) y el mensaje «Título · Pág. 12» */
  assert.match(c, /const datos = paqueteCompartir\(id, f, destino, enLector\);/);
  assert.match(site, /return datosParaCompartir\(texto, conDestino\(enlaceCorto\(import\.meta\.env\.SITE, id\), destino, 'corto'\)\);/);
  /* un enlace que no es https no deja el boton mudo: se copia */
  assert.match(c, /if \(!datos\) \{ copiarEnlace\(desde, enLector\); return; \}/);
  /* una hoja que nunca contesto no deja «Compartir» muerto: al volver a la pagina o al abrir otro libro */
  assert.match(site, /if \(d\.visibilityState === 'visible'\) compartiendo = false;/);
  assert.match(site, /cerrarMenuCompartir\(\);\s*compartiendo = false;/);
  /* desde «Más», el foco vuelve a quien abrio «Más» (nunca al body) */
  assert.match(site, /vuelve = hojaVuelve && hojaVuelve !== d\.body \? hojaVuelve : masBtn;/);
  /* un titulo raro no rompe el menu: si las direcciones no se arman, se copia */
  assert.match(site, /try \{ ligas = enlacesParaCompartir\(datos\.title, datos\.url\); \} catch \(err\) \{ ligas = null; \}/);
  /* lo unico que se le da a la hoja es ese { title, url }: nunca files, un Blob ni el PDF; y en todo site.js no hay otra llamada */
  assert.equal((site.match(/navigator\.share\(/g) || []).length, 1);
  assert.match(c, /pedido = navigator\.share\(datos\);/);
  assert.equal((site.match(/navigator\.canShare\(/g) || []).length, 1);
  const todo = c + site.slice(site.indexOf('/* EL MENU DE REPUESTO'), site.indexOf("if (copiarMuelle) copiarMuelle.addEventListener('click'"));
  assert.ok(!/files\s*:|new Blob|new File|\.pdf|pageSrc/.test(todo), 'ni archivos ni el PDF');
  /* se pide en el mismo toque: nada se espera antes de navigator.share */
  const antes = c.slice(c.indexOf('const compartir = '), c.indexOf('navigator.share(datos)'));
  assert.ok(!/await|\.then\(/.test(antes), 'navigator.share va antes de cualquier espera');
  /* sin hoja, o si falla (no AbortError) con el mismo libro abierto: el menu de repuesto */
  assert.match(c, /if \(!puedeCompartir\(datos\)\) \{ repuesto\(\); return; \}/);
  assert.match(c, /if \(\(!err \|\| err\.name !== 'AbortError'\) && abiertoId === id\) repuesto\(\);/);
  /* la decision vive en un solo sitio; el ordenador tambien abre la hoja del sistema (decidido: sin la pista de «pointer: coarse») */
  assert.equal((site.match(/puedeCompartir\(/g) || []).length, 1);
  assert.ok(!/bastaria con añadir/.test(site) && !/casi todo ordenador/.test(site));
  /* los tres que comparten: el muelle, la fila de «Más» (lector) y el boton de arriba del libro escrito */
  assert.match(site, /copiarMuelle\.addEventListener\('click', \(\) => compartir\(copiarMuelle, true\)\)/);
  assert.match(site, /tl\(copiado \? 'enlaceCopiado' : 'compartir'\), \(e\) => compartir\(e\.currentTarget, true\)/);
  assert.match(site, /copiarBtn\.addEventListener\('click', \(\) => compartir\(copiarBtn, false\)\)/);
  assert.match(site, /copiarBtn\.setAttribute\('aria-label', t\('book\.share'\)\);/);
  assert.match(site, /lz\('\[data-lector-compartir-hecho\]'\)\.textContent = tl\('enlaceCopiado'\);/);
  /* sigue escondido en el libro privado */
  assert.match(site, /copiarMuelle\.hidden = copiarBtn\.hidden;/);
  /* no hace falta ningun origen nuevo en la politica de contenido: compartir no llama a nadie */
  assert.ok(!/share|wa\.me|t\.me/i.test(leer('tools/politica-contenido.mjs')));
});
await ok('el menu de repuesto: WhatsApp, Correo, Telegram y «Copiar enlace»; los de fuera en otra pestaña sin referer, el correo en la misma', () => {
  const a = leer('src/components/Panels.astro');
  const m = a.slice(a.indexOf('<section class="compartir"'), a.indexOf('</section>', a.indexOf('<section class="compartir"')));
  assert.ok(m.length > 200);
  assert.match(a, /<section class="compartir" id="compartir-menu" role="dialog" aria-labelledby="compartir-t" data-compartir hidden>/);
  assert.match(a, /<div class="compartir__fondo" data-compartir-fondo hidden><\/div>/);
  const ops = [...m.matchAll(/data-compartir-op="([a-z]+)"/g)].map((x) => x[1]);
  assert.deepEqual(ops, ['whatsapp', 'correo', 'telegram', 'copiar']);
  for (const k of ['whatsapp', 'telegram']) assert.match(m, new RegExp('<a class="compartir__op" data-compartir-op="' + k + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'));
  assert.match(m, /<a class="compartir__op" data-compartir-op="correo">/);
  assert.match(m, /<button class="compartir__op" type="button" data-compartir-op="copiar">/);
  assert.ok(!/drive/i.test(m), 'Drive no tiene direccion para compartir: no se finge');
  assert.ok(!/href=/.test(m), 'las direcciones las pone site.js con lector/compartir.js');
  /* el boton de arriba del libro escrito: «Compartir» */
  assert.match(a, /<span data-book-copiar-texto>\{t\('book\.share'\)\}<\/span>/);
  const site = leer('src/scripts/site.js');
  const menu = site.slice(site.indexOf('/* EL MENU DE REPUESTO'), site.indexOf("if (copiarMuelle) copiarMuelle.addEventListener('click'"));
  assert.match(menu, /ligas = enlacesParaCompartir\(datos\.title, datos\.url\);/);
  assert.match(menu, /op\.href = ligas\[k\];/);
  /* Escape cierra solo el menu (captura de la ventana) y el foco vuelve; el velo y Tab hacia fuera tambien cierran */
  assert.match(menu, /if \(e\.key !== 'Escape' \|\| !menuAbierto\(\)\) return;\s*e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);\s*cerrarMenuCompartir\(true\);/);
  assert.match(menu, /menuFondo\.addEventListener\('click', \(\) => cerrarMenuCompartir\(true\)\);/);
  /* focusout: hacia fuera, o a ninguna parte, cierra (salvo con el dedo apretando dentro: Safari no da el foco al tocar) */
  assert.match(menu, /if \(!menuAbierto\(\) \|\| \(a && menuCompartir\.contains\(a\)\)\) return;\s*if \(!a && pulsandoMenu\) return;\s*cerrarMenuCompartir\(false\);/);
  /* los rotulos: el lector en es/en (lector.*); el libro escrito en los cinco idiomas (book.*) */
  assert.match(menu, /titulo: tl\('compartir'\), correo: tl\('correo'\), copiar: tl\('copiarEnlace'\), nueva: tl\('otraPestana'\)/);
  assert.match(menu, /titulo: t\('book\.share'\), correo: t\('book\.shareMail'\), copiar: t\('book\.copy'\), nueva: t\('book\.shareNewTab'\)/);
  for (const l of LANGS) for (const k of ['book.share', 'book.shareHelp', 'book.shareMail', 'book.shareNewTab', 'book.copy', 'book.copied']) assert.ok(typeof UI[l][k] === 'string' && UI[l][k].trim(), l + ' ' + k);
  const esperado = { es: 'Compartir', en: 'Share', pt: 'Compartilhar', fr: 'Partager', it: 'Condividi' };
  for (const l of LANGS) assert.equal(UI[l]['book.share'], esperado[l], l);
  for (const l of LANGS) assert.ok(UI[l]['book.shareNewTab'].includes('{n}'), l);
  for (const l of ['es', 'en']) for (const k of ['correo', 'copiarEnlace', 'otraPestana']) assert.ok(UI[l]['lector.' + k], l + ' ' + k);
  /* el telefono: hoja de abajo; de 820 px, junto al boton; un dedo de alto */
  const css = leer('src/styles/base.css');
  assert.match(css, /\.compartir__op \{[^}]*min-height: 3\.25rem/);
  assert.match(css, /@media \(min-width: 820px\) \{\s*\.compartir__fondo \{ background: transparent; animation: none; \}/);
});

/* ---- Etapa 5b: los botones del PDF de verdad (lector/gemeloBoton.js) ---- */
console.log('los botones «Duolingo» del PDF: el gemelo que se hunde y dice «Copiado»');
{
  const G = await import('../src/scripts/lector/gemeloBoton.js');
  const B = await import('../src/scripts/lector/botonEnPdf.js');
  const { enlaceDeCopia } = await import('../src/scripts/lector/copiaEnPdf.js');
  const { FUENTES_NOTA } = await import('../src/scripts/lector/notaEnPdf.js');
  const DUO = { e: 'duolingo', f: '#58cc02', c: '#ffffff', s: '#46a302', lh: 0.008, rr: 0.014, n: 1, x: 'Copiar', fu: 'Lora', fs: 0.025, pf: '#f6f3ea', k: 'Copiado' };
  const L = { x: 0.1, y: 0.5, w: 0.3, h: 0.05 };

  /* Un document de mentira: guarda lo que se escribe; innerHTML no existe (si alguien lo usa, revienta) */
  class Nodo {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {}; this.dataset = {}; this._t = ''; this.className = '';
      const props = {}; this.style = { props, setProperty: (k, v) => { props[k] = String(v); } };
    }
    set innerHTML(_) { throw new Error('innerHTML'); }
    set textContent(v) { this._t = String(v); this.children = []; }
    get textContent() { return this._t + this.children.map((c) => c.textContent).join(''); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) || (k.startsWith('data-') && k.slice(5) in this.dataset); }
    removeAttribute(k) { delete this.attrs[k]; if (k.startsWith('data-')) delete this.dataset[k.slice(5)]; }
    click() { this.clics = (this.clics || 0) + 1; }
    append(...xs) { this.children.push(...xs); }
    querySelector(sel) {
      const cls = sel.replace(/^\./, '');
      for (const c of this.children) { if (c.className.split(' ').includes(cls)) return c; const r = c.querySelector(sel); if (r) return r; }
      return null;
    }
  }
  const doc = { createElement: (t) => new Nodo(t) };

  await ok('copiar: el de siempre (#t=) sigue copiando, sin gemelo', () => {
    const r = G.botonDeEnlace(enlaceDeCopia('hola'));
    assert.deepEqual({ ...r }, { tipo: 'copia', texto: 'hola', aspecto: null });
  });
  await ok('copiar con aspecto: el texto y el aspecto limpio', () => {
    const r = G.botonDeEnlace(B.enlaceDeCopiaConAspecto('hola mundo', DUO));
    assert.equal(r.tipo, 'copia');
    assert.equal(r.texto, 'hola mundo');
    assert.equal(r.aspecto.e, 'duolingo');
    assert.equal(r.aspecto.k, 'Copiado');
  });
  await ok('un `&b=` falso no rompe el boton: copia como el de siempre, sin gemelo', () => {
    for (const b of ['zz', '!!!', 'eyJlIjoiZHVvbGluZ28ifQ&x=1', '']) {
      const r = G.botonDeEnlace(enlaceDeCopia('hola') + '&b=' + b);
      assert.ok(r && r.tipo === 'copia' && r.texto === 'hola' && r.aspecto === null, b);
    }
    /* y un copiar sin texto bueno no es nada */
    assert.equal(G.botonDeEnlace(B.BASE_COPIA + '&b=zz'), null);
    assert.equal(G.botonDeEnlace(B.BASE_COPIA + '%E0%A4%A'), null);
  });
  await ok('/ir/: solo https y en la forma exacta del Taller; lo demas no es nada (la zona queda quieta)', () => {
    const bueno = B.enlaceDeIr('https://example.com/a?b=1', DUO);
    const r = G.botonDeEnlace(bueno);
    assert.equal(r.tipo, 'ir');
    assert.equal(r.url, 'https://example.com/a?b=1');
    for (const u of ['http://example.com/', 'javascript:alert(1)', 'https://user:pw@example.com/', 'data:text/html,hi']) {
      assert.equal(G.botonDeEnlace(B.BASE_IR + encodeURIComponent(u)), null, u);
    }
    assert.equal(G.botonDeEnlace(B.BASE_IR + 'https://example.com/'), null, 'sin codificar');
    assert.equal(G.botonDeEnlace(bueno.replace('&b=', '&b=x')), null, 'aspecto falso en /ir/');
    assert.ok(G.pareceBoton(B.BASE_IR + 'loquesea'));
    assert.ok(!G.pareceBoton('https://example.com/'));
    /* la copia local (npm run dev) vale solo si se pide */
    const local = B.enlaceDeIr('https://example.com/', DUO, { origen: 'http://localhost:4321' });
    assert.equal(G.botonDeEnlace(local), null);
    assert.equal(G.botonDeEnlace(local, { origenes: ['http://localhost:4321/'] }).tipo, 'ir');
  });
  await ok('la caja del gemelo: la cara y su escalon; baja lo que mide el escalon', () => {
    const g = G.geometriaGemelo(L, DUO);
    assert.deepEqual(g.caja, { x: 0.1, y: 0.5, w: 0.3, h: 0.058 });
    assert.ok(Math.abs(g.cara - 0.05 / 0.058) < 1e-4);
    assert.ok(Math.abs(g.lh - 0.008 / 0.058) < 1e-4);
    assert.ok(Math.abs(g.cara + g.lh - 1) < 1e-4, 'la cara mas el escalon llenan el gemelo');
    assert.equal(g.hunde, true);
    assert.ok(Math.abs(g.radio - 0.014 / 0.058) < 1e-4);
    assert.ok(Math.abs(g.fs - 0.025 / 0.058) < 1e-4);
    /* la imagen de la pagina dentro de la cara: de la misma escala que la pagina */
    assert.ok(Math.abs(g.recorte.w - 1 / 0.3) < 1e-4 && Math.abs(g.recorte.h - 1 / 0.05) < 1e-4);
    assert.ok(Math.abs(g.recorte.x + 0.1 / 0.3) < 1e-4 && Math.abs(g.recorte.y + 0.5 / 0.05) < 1e-4);
    assert.equal(G.geometriaGemelo(L, { ...DUO, rr: 1 }).radio, 'pildora');
  });
  await ok('el escalon no se sale de la hoja; sin escalon, sin su color o sin papel, no baja', () => {
    const g = G.geometriaGemelo({ x: 0.1, y: 0.95, w: 0.3, h: 0.048 }, DUO);
    assert.ok(g.caja.y + g.caja.h <= 1 + 1e-9);
    for (const quita of ['lh', 's', 'pf']) { const a = { ...DUO }; delete a[quita]; assert.equal(G.geometriaGemelo(L, a).hunde, false, quita); }
    assert.equal(G.geometriaGemelo({ x: 0.1, y: 0.1, w: 0, h: 0.05 }, DUO), null);
    /* ni una mota (menos de LADO_MIN) ni una trampa que tapa la hoja (mas de AREA_MAX) */
    assert.equal(G.geometriaGemelo({ x: 0.1, y: 0.1, w: 0.008, h: 0.05 }, DUO), null);
    assert.equal(G.geometriaGemelo({ x: 0, y: 0, w: 0.9, h: 0.9 }, DUO), null);
    assert.ok(G.geometriaGemelo({ x: 0, y: 0, w: 0.7, h: 0.8 }, DUO), '0.56 de la hoja aun vale');
    assert.ok(G.LADO_MIN >= 0.01 && G.AREA_MAX <= 0.6 && G.GEMELOS_MAX > 0 && G.GEMELOS_MAX <= 40);
    assert.equal(G.geometriaGemelo({ x: 'a', y: 0, w: 1, h: 1 }, DUO), null);
    assert.equal(G.geometriaGemelo(null, DUO), null);
  });
  await ok('«Copiado»: el del Taller, o el del idioma del libro; dura un momento', () => {
    assert.equal(G.rotuloCopiado(DUO, 'en'), 'Copiado');
    assert.equal(G.rotuloCopiado({ ...DUO, k: undefined }, 'en'), 'Copied');
    assert.equal(G.rotuloCopiado(null, 'es'), 'Copiado');
    assert.equal(G.rotuloCopiado(null, 'pt'), 'Copiado');
    assert.ok(G.COPIADO_MS >= 1200 && G.COPIADO_MS <= 1800);
    /* sin sitio para la palabra (solo un icono) o sin nada que tape lo impreso, la pastilla de siempre */
    assert.equal(G.caraDibujable(DUO), true);
    assert.equal(G.caraDibujable({ ...DUO, l: 'solo' }), false);
    assert.equal(G.caraDibujable({ e: 'contorno', c: '#000000' }), false);
    assert.equal(G.caraDibujable({ e: 'relleno', f: '#000000', o: 50 }), false, 'medio transparente sin papel');
    assert.equal(G.caraDibujable({ e: 'relleno', f: '#000000' }), true);
  });
  await ok('la letra solo sale de la lista fija de las notas; otra cualquiera = la del sitio', () => {
    assert.equal(G.fuenteDeBoton('Lora', FUENTES_NOTA), 'lora');
    assert.equal(G.fuenteDeBoton('bricolage grotesque', FUENTES_NOTA), 'bricolage-grotesque');
    for (const f of ['Comic Sans', 'Lora;}body{display:none', '', null, 'constructor', '__proto__']) assert.equal(G.fuenteDeBoton(f, FUENTES_NOTA), null, String(f));
  });
  await ok('el gemelo se arma con textContent y setProperty: un «<img onerror>» en `x` o `k` es solo texto', () => {
    const malo = '<img src=x onerror=alert(1)>';
    const aspecto = B.aspectoDeCodigo(B.codigoDeAspecto({ ...DUO, x: malo, k: malo + '!' }));
    assert.equal(aspecto.x, malo, 'el aspecto lo deja como texto');
    const el = G.armarGemelo(doc, { tipo: 'copia', aspecto, L, etiqueta: aspecto.x });
    assert.equal(el.tagName, 'BUTTON');
    assert.equal(el.attrs['aria-label'], malo);
    const rotulo = el.querySelector('.flip__boton-rotulo');
    assert.equal(rotulo.textContent, malo);
    assert.equal(rotulo.children.length, 0, 'no se volvio un elemento');
    assert.ok(G.ponerCopiado(el, G.rotuloCopiado(aspecto, 'es')));
    assert.equal(rotulo.textContent, malo + '!');
    assert.equal(el.dataset.copiado, '');
    G.quitarCopiado(el, aspecto.x);
    assert.equal(rotulo.textContent, malo);
    assert.ok(!('copiado' in el.dataset));
    /* solo numeros y colores #rrggbb en las variables */
    for (const [k, v] of Object.entries(el.style.props)) assert.match(v, /^(-?\d+(\.\d+)?(e-?\d+)?|#[0-9a-f]{6})$/, k);
    assert.equal(el.style.props['--gb-f'], '#58cc02');
    assert.equal(el.dataset.hunde, '');
  });
  await ok('un color o un numero que no es del aspecto no llega al estilo', () => {
    const v = G.variablesGemelo(G.geometriaGemelo(L, DUO), { ...DUO, f: 'red;background:url(x)', c: '#FFF', bl: 'x' });
    assert.ok(!('--gb-f' in v) && !('--gb-c' in v) && !('--gb-bl' in v));
    assert.equal(G.variablesGemelo(G.geometriaGemelo(L, DUO), { ...DUO, bl: 'punteado' })['--gb-bl'], 'dotted');
    for (const bl of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) assert.ok(!('--gb-bl' in G.variablesGemelo(G.geometriaGemelo(L, DUO), { ...DUO, bl })), bl);
  });
  await ok('el gemelo de /ir/ es un enlace a la direccion, en otra pestaña, sin decir de donde viene', () => {
    const el = G.armarGemelo(doc, { tipo: 'ir', url: 'https://example.com/', aspecto: DUO, L, etiqueta: 'x' });
    assert.equal(el.tagName, 'A');
    assert.equal(el.href, 'https://example.com/');
    assert.equal(el.target, '_blank');
    assert.equal(el.rel, 'noopener noreferrer');
    assert.equal(el.referrerPolicy, 'no-referrer');
    assert.equal(G.armarGemelo(doc, { tipo: 'otro', aspecto: DUO, L }), null);
  });
  await ok('reglas del archivo: sin HTML a mano, sin las notas en el paquete, letras solo por la lista', () => {
    const s = leer('src/scripts/lector/gemeloBoton.js').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|eval\(|document\.write|fonts\.googleapis/.test(s));
    assert.ok(!/notaEnPdf/.test(s), 'no importa las notas (llegan con import() en site.js)');
    const site = leer('src/scripts/site.js');
    const g = site.slice(site.indexOf('/* LOS GEMELOS DE LOS BOTONES'), site.indexOf('let fb = null;'));
    /* la letra: solo por la lista fija, y la pide la MISMA pieza que la de las notas (hojaNota.ponerFuente), despues de que el
       gemelo salio (sin caja buena no se pide nada) */
    assert.match(g, /if \(!g\) return null;[\s\S]*fuenteDeBoton\(boton\.aspecto\.fu, leerNota\.FUENTES_NOTA\)/);
    assert.match(site, /import\('\.\/lector\/hojaNota\.js'\)\.then\(\(m\) => \{ if \(gen === fbGen\) letras\.forEach\(\(\[r, id\]\) => m\.ponerFuente\(r, id\)\); \}\)/);
    assert.ok(!/createElement\('link'\)/.test(g), 'ninguna hoja de letras escrita aqui');
    assert.ok(!/aspecto\.fu[^,)]*\+|`[^`]*\$\{[^}]*\.fu/.test(g), 'el nombre de la letra nunca se escribe en una direccion ni en un CSS');
    /* la imagen de la pagina se escucha una sola vez */
    assert.match(g, /img\.addEventListener\('load', igualar, \{ once: true \}\)/);
    /* el nombre del /ir/: primero el dominio, con funciones */
    /* (la cuenta del nombre vive en lector/efectoBoton.js, nombreDeBoton: la pasa por aqui y la prueba test-efecto-boton-lector.mjs) */
    assert.match(g, /const etiquetaDeBoton = \(b\) => nombreDeBoton\(b, tl\);/);
    assert.match(leer('src/scripts/lector/efectoBoton.js'), /\.replace\('\{u\}', \(\) => host\);\s*return x \? lleno\(plantilla, x\) : plantilla;/);
    /* las notas llegan solo si hay un boton de verdad con aspecto, no cualquier enlace con «&b=» */
    assert.match(site, /L\.href\.includes\('&b='\) && pareceBoton\(L\.href, \{ origenes: ORIGENES_NOTA \}\)/);
    /* tope de gemelos por pagina */
    assert.match(site, /gemelosAqui < GEMELOS_MAX \? gemeloDe\(/);
    assert.ok(!/innerHTML/.test(g));
    /* el /ir/ sin aspecto tambien va directo, sin decir de donde viene */
    assert.match(site, /a\.href = boton\.url; a\.target = '_blank'; a\.rel = 'noopener noreferrer'; a\.referrerPolicy = 'no-referrer';/);
    /* lo que dice ser un boton y no lo es no se pinta */
    assert.match(site, /if \(dice && !boton\) return;/);
    /* el pulsador sabe si se pidio menos movimiento; un pulsado no se queda abajo; al salir del lector todo vuelve */
    assert.match(site, /crearPulsador\(\{ quieto: \(\) => quiet\.matches \}\)/);
    assert.match(site, /addEventListener\('blur', pulsador\.soltar\);/);
    assert.match(site, /flipBox\.addEventListener\('lostpointercapture'/);
    const salir = site.slice(site.indexOf('function salirDelLector() {'), site.indexOf('function salirDelLector() {') + 1500);
    assert.match(salir, /pulsador\.limpiar\(\);\s*clearTimeout\(copiadoTimer\);/);
    const css = leer('src/styles/base.css');
    assert.match(css, /\.flip__boton > span, \.flip__boton-cara > \* \{ position: absolute; pointer-events: none; \}/, 'los hijos no reciben toques');
    assert.match(css, /\.flip__boton:focus-visible::after \{ outline: 2px solid/);
    assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*\.flip__boton-cara, \.flip__boton-papel, \.flip__boton-foto \{ transition: none; \}/);
    /* solo el que se hunde deja el tinte de los enlaces; la sombra del lomo pasa por encima */
    assert.match(css, /\.flip__link\.flip__boton\[data-hunde\]:hover, \.flip__link\.flip__boton\[data-hunde\]:focus-visible, \.flip__link\.flip__boton\[data-hunde\]:active \{ background: none; box-shadow: none; \}/);
    assert.ok(!/\.flip__link\.flip__boton:hover/.test(css));
    assert.match(css, /\.flip__page:has\(> \.flip__boton\)::after \{ z-index: 1; \}/);
  });
  /* EL PULSADOR, con un reloj de mentira */
  const reloj = () => {
    let n = 0; const pend = new Map();
    return { poner: (f, ms) => { n++; pend.set(n, { f, ms }); return n; }, quitar: (id) => pend.delete(id), correr: () => { const xs = [...pend.values()]; pend.clear(); xs.forEach((x) => x.f()); }, pend };
  };
  const gemelo = (tipo, aspecto = DUO) => G.armarGemelo(doc, { tipo, url: 'https://example.com/', aspecto, L, etiqueta: 'e' });
  await ok('pulsador: baja con escalon y vuelve; sin escalon o con «menos movimiento», no baja', () => {
    const r = reloj();
    let quieto = false;
    const P = G.crearPulsador({ quieto: () => quieto, poner: r.poner, quitar: r.quitar });
    const a = gemelo('copia'), b = gemelo('copia');
    assert.equal(P.hundir(a), true);
    assert.ok(a.hasAttribute('data-pulsado'));
    assert.equal(P.hundir(b), true);
    assert.ok(!a.hasAttribute('data-pulsado') && b.hasAttribute('data-pulsado'), 'solo uno abajo');
    P.soltar();
    assert.ok(!b.hasAttribute('data-pulsado'));
    assert.equal(P.abajo(), null);
    const plano = gemelo('copia', { ...DUO, lh: undefined });
    assert.equal(P.hundir(plano), false);
    quieto = true;
    assert.equal(P.hundir(a), false);
    assert.ok(!a.hasAttribute('data-pulsado'));
  });
  await ok('pulsador: Espacio en un enlace abre al soltar, solo si empezo en el mismo; Enter no lo abre dos veces', () => {
    const P = G.crearPulsador();
    const ir = gemelo('ir'), otro = gemelo('ir');
    const ev = (key, extra = {}) => ({ key, ...extra });
    assert.equal(P.teclaAbajo(ir, ev(' ')), true, 'Espacio en un enlace: se impide bajar la pagina');
    assert.ok(ir.hasAttribute('data-pulsado'));
    P.teclaArriba(ir, ev(' '));
    assert.equal(ir.clics, 1);
    assert.ok(!ir.hasAttribute('data-pulsado'));
    /* empezo en otro: no abre */
    P.teclaAbajo(otro, ev(' '));
    P.teclaArriba(ir, ev(' '));
    assert.equal(ir.clics, 1);
    assert.equal(otro.clics || 0, 0);
    /* soltar sin haber bajado aqui: nada */
    P.teclaArriba(ir, ev(' '));
    assert.equal(ir.clics, 1);
    /* Enter: el navegador ya hace clic al bajar; al soltar no se repite */
    assert.equal(P.teclaAbajo(ir, ev('Enter')), false);
    P.teclaArriba(ir, ev('Enter'));
    assert.equal(ir.clics, 1);
    /* con Ctrl, o la tecla repetida, no baja otra vez */
    assert.equal(P.teclaAbajo(ir, ev(' ', { ctrlKey: true })), false);
    P.soltar();
    P.teclaAbajo(ir, ev(' ', { repeat: true }));
    assert.ok(!ir.hasAttribute('data-pulsado'));
    /* un boton de copiar: Espacio no se impide (el navegador hace el clic) */
    assert.equal(P.teclaAbajo(gemelo('copia'), ev(' ')), false);
    assert.equal(P.teclaAbajo(null, ev(' ')), false);
  });
  await ok('pulsador: «Copiado» dura COPIADO_MS y vuelve; otro lo cambia; limpiar lo quita todo', () => {
    const r = reloj();
    const P = G.crearPulsador({ poner: r.poner, quitar: r.quitar });
    const a = gemelo('copia'), b = gemelo('copia');
    let fin = 0;
    assert.ok(P.copiado(a, 'Copiado', 'Copiar', () => fin++));
    assert.equal(a.querySelector('.flip__boton-rotulo').textContent, 'Copiado');
    assert.equal([...r.pend.values()][0].ms, G.COPIADO_MS);
    P.copiado(b, 'Copied', 'Copy');
    assert.equal(a.querySelector('.flip__boton-rotulo').textContent, 'Copiar', 'el primero vuelve al copiar otro');
    assert.ok(!('copiado' in a.dataset));
    assert.equal(r.pend.size, 1, 'un solo reloj');
    r.correr();
    assert.equal(b.querySelector('.flip__boton-rotulo').textContent, 'Copy');
    assert.equal(P.diciendo(), null);
    assert.equal(fin, 0, 'el aviso del primero no corre: lo corto el segundo');
    P.copiado(a, 'Copiado', 'Copiar', () => fin++);
    r.correr();
    assert.equal(fin, 1);
    P.copiado(a, 'Copiado', 'Copiar');
    P.hundir(a);
    P.limpiar();
    assert.equal(r.pend.size, 0);
    assert.ok(!a.hasAttribute('data-pulsado') && !('copiado' in a.dataset));
    assert.equal(a.querySelector('.flip__boton-rotulo').textContent, 'Copiar');
    assert.equal(P.copiado({}, 'x', 'y'), false, 'sin rotulo no hay «Copiado»');
  });
  await ok('los textos nuevos, en es y en', () => {
    for (const k of ['irBoton', 'irBotonSolo']) for (const l of ['es', 'en']) assert.ok(UI[l]['lector.' + k].includes('{u}'), `${l} ${k}`);
    assert.equal(UI.es['lector.irA'], 'Ir a la página', 'la clave vieja sigue igual');
  });
}

/* LAS TAPAS DE UN ENLACE PRIVADO (ronda 2): el color del carton viaja en hojas[0].tapa y hojas[n-1].tapa */
console.log('las tapas de un enlace privado');
{
  const { colorDeCanto, ANCHO_CANTO } = await import('../src/scripts/contenido/taller/CantoTapa.js');
  const PE = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  /* Una tapa de 120 x 168 px: borde (5 px, el 4 % de 120) de un color, centro de otro */
  const tapa = (borde, centro, w = ANCHO_CANTO, h = 168) => {
    const d = new Uint8ClampedArray(w * h * 4), m = Math.max(2, Math.round(w * 0.04));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = x >= m && x < w - m && y >= m && y < h - m ? centro : borde, i = (y * w + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    return d;
  };
  await ok('colorDeCanto: la media del borde (4 %), como tools/books.py board(); el centro no cuenta', () => {
    assert.equal(colorDeCanto(tapa([0x6b, 0x2d, 0x3a], [255, 255, 255]), 120, 168), '#6b2d3a');
    assert.equal(colorDeCanto(tapa([10, 20, 30], [250, 0, 0], 50, 70), 50, 70), '#0a141e', 'con 2 px de borde minimo');
    /* mitad del borde negra, mitad blanca: la media es gris (la misma cuenta, pixel a pixel) */
    const w = 120, h = 168, d = tapa([0, 0, 0], [9, 9, 9]);
    for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; }
    const g = parseInt(colorDeCanto(d, w, h).slice(1, 3), 16);
    assert.ok(Math.abs(g - 128) <= 2, `gris: ${g}`);
    assert.match(leer('tools/books.py'), /m = max\(2, round\(w \* 0\.04\)\)/, 'books.py sigue midiendo el mismo borde');
  });
  await ok('colorDeCanto: datos que no sirven dan vacio', () => {
    assert.equal(colorDeCanto(null, 10, 10), '');
    assert.equal(colorDeCanto(new Uint8ClampedArray(4), 10, 10), '', 'menos pixeles de los que dice');
    assert.equal(colorDeCanto(new Uint8ClampedArray(400), 0, 10), '');
    assert.equal(colorDeCanto(new Uint8ClampedArray(400), 2.5, 10), '');
  });
  await ok('hojasSeguras: la tapa solo en la primera y la ultima fila, y solo si es un color', () => {
    const h = PE.hojasSeguras([
      { text: 'a', tapa: '#6B2D3A' }, { text: 'b', tapa: '#123456' }, { text: 'c', tapa: 'red' },
      { text: 'd', tapa: 'url(x)' }
    ], 4);
    assert.equal(h[0].tapa, '#6b2d3a', 'normalizado');
    assert.ok(!('tapa' in h[1]) && !('tapa' in h[2]), 'una fila de en medio no lleva tapa');
    assert.ok(!('tapa' in h[3]), 'algo que no es un color se tira');
    const malas = ['#12345', '#1234567', 'rgb(300,0,0)', 'expression(1)', '#abc;color:red', 12, null, {}, ['#ffffff']];
    for (const t of malas) assert.ok(!('tapa' in PE.hojasSeguras([{ text: '', tapa: t }], 1)[0]), String(t));
    assert.equal(PE.hojasSeguras([{ text: '', tapa: 'rgb(1, 2, 3)' }], 1)[0].tapa, '#010203');
  });
  await ok('tapasDeHojas: [delante, detras], un lado solo se repite, sin tapas es null (las ediciones de antes)', () => {
    const viejas = PE.hojasSeguras([{ text: 'a' }, { text: 'b', folio: 1 }, { text: 'c' }], 3);
    assert.equal(PE.tapasDeHojas(viejas), null);
    assert.deepEqual(PE.tapasDeHojas(PE.hojasSeguras([{ text: 'a', tapa: '#111111' }, { text: 'b' }, { text: 'c', tapa: '#222222' }], 3)), ['#111111', '#222222']);
    assert.deepEqual(PE.tapasDeHojas(PE.hojasSeguras([{ text: 'a', tapa: '#111111' }, { text: 'b' }], 2)), ['#111111', '#111111']);
    assert.deepEqual(PE.tapasDeHojas(PE.hojasSeguras([{ text: 'a' }, { text: 'b', tapa: '#222222' }], 2)), ['#222222', '#222222']);
    assert.equal(PE.tapasDeHojas(PE.hojasSeguras([{ text: 'a' }, { text: 'b', tapa: '#333333' }, { text: 'c' }], 3)), null, 'la de en medio no cuenta');
    assert.equal(PE.tapasDeHojas([]), null);
    assert.equal(PE.tapasDeHojas(null), null);
  });
  await ok('ponerTapas: gana lo elegido en el Taller, luego lo medido; las filas de en medio no cambian', () => {
    const hojas = [{ text: 'a' }, { text: 'b', tapa: '#999999' }, { text: 'c' }];
    const r = PE.ponerTapas(hojas, ['#aa0000', ''], ['#00aa00', '#0000aa']);
    assert.equal(r[0].tapa, '#aa0000', 'elegida');
    assert.equal(r[2].tapa, '#0000aa', 'medida');
    assert.ok(!('tapa' in r[1]), 'una tapa en medio se quita');
    assert.ok(!('tapa' in hojas[0]) && hojas[1].tapa === '#999999', 'no toca las de entrada');
    const nada = PE.ponerTapas([{ text: 'a' }, { text: 'b' }], undefined, ['', 'x']);
    assert.ok(!('tapa' in nada[0]) && !('tapa' in nada[1]), 'sin color, nada');
    /* y lo que se escribe se vuelve a leer igual */
    assert.deepEqual(PE.tapasDeHojas(PE.hojasSeguras(r, 3)), ['#aa0000', '#0000aa']);
  });
  await ok('vista.js no pinta un carton fijo: usa las tapas de la edicion o el color de la hoja de estilo', () => {
    const v = leer('src/scripts/lector/vista.js');
    assert.ok(!/#263B28/i.test(v), 'ningun #263B28');
    assert.ok(!/board:[^,]*'#[0-9a-f]{3,6}'/i.test(v), 'ningun color escrito en board');
    assert.match(v, /board: libro\.blando \? null : libro\.tapas/);
    assert.match(v, /tapasDeHojas\(hojas\)/);
  });
  await ok('site.js quita el color del carton cuando el libro no trae uno (el siguiente libro no hereda el anterior)', () => {
    const s = leer('src/scripts/site.js');
    assert.match(s, /removeProperty\('--board-front'\)/);
    assert.match(s, /removeProperty\('--board-back'\)/);
    /* el camino de verdad, con un estilo de mentira */
    const props = new Map();
    const style = { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) };
    const poner = (board) => {
      const [front, back] = board || [];
      if (front) style.setProperty('--board-front', front); else style.removeProperty('--board-front');
      if (back) style.setProperty('--board-back', back); else style.removeProperty('--board-back');
    };
    poner(['#6b2d3a', '#4a2a4f']);
    assert.equal(props.get('--board-front'), '#6b2d3a');
    poner(null);
    assert.equal(props.size, 0);
    assert.ok(s.includes("if (front) flipBox.style.setProperty('--board-front', front); else flipBox.style.removeProperty('--board-front');"), 'site.js hace lo mismo que esta prueba');
  });
  await ok('la demo de /vista/ trae sus tapas en la primera y la ultima hoja', () => {
    const d = leer('src/scripts/lector/vistaDemo.js');
    assert.match(d, /if \(i === 0\) h\.tapa = TAPAS\[0\]/);
    assert.match(d, /if \(i === n - 1\) h\.tapa = TAPAS\[1\]/);
  });
}


console.log('cuanto se ve la portada al abrir un enlace a una pagina (etapa 3)');
{
  const A = await import('../src/scripts/lector/apertura.js');
  const D = await import('../src/scripts/lector/destino.js');
  const PE4 = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const { ConfigPagina } = await import('../src/scripts/contenido/taller/ConfigPagina.js');
  await ok('limpiarTapaMs: un entero de 0 a 3000; lo que se pasa se queda en el tope; lo que no es un numero no vale', () => {
    assert.equal(A.TAPA_MS_MAX, 3000);
    for (const [v, e] of [[0, 0], [1000, 1000], [3000, 3000], [3001, 3000], [1e9, 3000], [-5, 0], [1234.6, 1235], [0.4, 0]]) assert.equal(A.limpiarTapaMs(v), e, String(v));
    for (const v of ['1000', '', null, undefined, NaN, Infinity, -Infinity, true, {}, [], [1000], 10n]) assert.equal(A.limpiarTapaMs(v), null, String(v));
  });
  await ok('limpiarApertura: solo { tapaMs } limpio, y nada mas; lo que no vale es null', () => {
    assert.deepEqual(A.limpiarApertura({ tapaMs: 1500 }), { tapaMs: 1500 });
    assert.deepEqual(A.limpiarApertura({ tapaMs: 9999, otra: 'x', __proto__: { y: 1 } }), { tapaMs: 3000 });
    for (const v of [null, undefined, 'x', 3, [], {}, { tapaMs: 'x' }, { otra: 1 }]) assert.equal(A.limpiarApertura(v), null, JSON.stringify(v));
    assert.equal(A.tapaMsDe({ tapaMs: 700 }, 5), 700);
    assert.equal(A.tapaMsDe(null, 5), 5);
    assert.equal(A.tapaMsDe({ tapaMs: 'x' }, 5), 5);
    assert.equal(A.tapaMsDe(undefined), A.TAPA_MS);
  });
  await ok('el valor del sitio (Recursos y enlaces viejos) es UNO solo, en el codigo, y es 0: directo a la pagina', () => {
    assert.equal(A.TAPA_MS, 0);
    assert.equal(D.TAPA_MS, A.TAPA_MS, 'destino.js lo re-exporta: no hay dos');
    assert.equal(new ConfigPagina({}).apertura.tapaMs, 0, 'un libro sin elegir: directo');
  });
  await ok('hojasSeguras: la apertura solo en la primera fila, limpia; en otra fila se tira; ida y vuelta con ponerApertura', () => {
    const hs = PE4.hojasSeguras([{ text: 'a', apertura: { tapaMs: 99999, x: 1 } }, { text: 'b', apertura: { tapaMs: 500 } }, { text: 'c' }], 3);
    assert.deepEqual(hs[0].apertura, { tapaMs: 3000 });
    assert.ok(!('apertura' in hs[1]) && !('apertura' in hs[2]));
    assert.deepEqual(PE4.aperturaDeHojas(hs), { tapaMs: 3000 });
    for (const m of ['no', 7, [], { tapaMs: 'x' }, { z: 1 }]) assert.ok(!('apertura' in PE4.hojasSeguras([{ text: 'a', apertura: m }], 1)[0]), JSON.stringify(m));
    assert.equal(PE4.aperturaDeHojas([]), null); assert.equal(PE4.aperturaDeHojas(null), null);
    assert.equal(PE4.aperturaDeHojas(PE4.hojasSeguras([{ text: 'a' }], 1)), null, 'una edicion vieja no trae: el valor del sitio');
    /* ponerApertura: una copia; quita la vieja; lo que no vale no entra; las demas filas no cambian */
    const base = [{ text: 'a', apertura: { tapaMs: 100 }, tapa: '#111111' }, { text: 'b' }];
    const r = PE4.ponerApertura(base, { tapaMs: 2000 });
    assert.deepEqual(r, [{ text: 'a', tapa: '#111111', apertura: { tapaMs: 2000 } }, { text: 'b' }]);
    assert.deepEqual(base[0].apertura, { tapaMs: 100 }, 'no toca la original');
    assert.deepEqual(PE4.ponerApertura(base, { tapaMs: 0 })[0].apertura, { tapaMs: 0 }, '0 se escribe: es una eleccion, no una falta');
    assert.ok(!('apertura' in PE4.ponerApertura(base, { tapaMs: 'x' })[0]));
    assert.ok(!('apertura' in PE4.ponerApertura(base, undefined)[0]));
    assert.deepEqual(PE4.ponerApertura([], { tapaMs: 1 }), []);
    assert.deepEqual(PE4.aperturaDeHojas(PE4.hojasSeguras(PE4.ponerApertura([{ text: 'a' }, { text: 'b' }], { tapaMs: 1000 }), 2)), { tapaMs: 1000 });
    /* la apertura no estorba a lo demas de la fila 0 */
    const dos = PE4.hojasSeguras(PE4.ponerLomo(PE4.ponerApertura([{ text: 'a' }], { tapaMs: 500 }), { c: '#123456' }), 1);
    assert.deepEqual([dos[0].apertura, dos[0].lomo.c], [{ tapaMs: 500 }, '#123456']);
  });
  await ok('ConfigPagina guarda la apertura (entero 0–3000) y la devuelve en aDatos; basura vuelve a 0', () => {
    assert.deepEqual(new ConfigPagina({ apertura: { tapaMs: 1500 } }).aDatos().apertura, { tapaMs: 1500 });
    assert.equal(new ConfigPagina({ apertura: { tapaMs: 99999 } }).apertura.tapaMs, 3000);
    for (const v of ['x', null, 7, [], { tapaMs: 'x' }, { tapaMs: NaN }]) assert.equal(new ConfigPagina({ apertura: v }).apertura.tapaMs, 0, JSON.stringify(v));
    const c = new ConfigPagina({ apertura: { tapaMs: 2000 } });
    assert.equal(new ConfigPagina({ ...c.aDatos() }).apertura.tapaMs, 2000, 'ida y vuelta (leerPagina reconstruye desde aDatos)');
    assert.deepEqual(Object.keys(new ConfigPagina({ apertura: { tapaMs: 1, otra: 2 } }).aDatos().apertura), ['tapaMs']);
  });
  await ok('planDeApertura con ms: 0 = viajar ya; 1000 y 3000 = esperar; ya abierto = viajar; portada y no encontrada, como siempre', () => {
    const r = { indice: 5, ajustado: null };
    assert.deepEqual(D.planDeApertura(r), { accion: 'viajar', aviso: 'abierto' }, 'sin decir nada: el valor del sitio (0)');
    assert.equal(D.planDeApertura(r, { ms: 0 }).accion, 'viajar');
    assert.equal(D.planDeApertura(r, { ms: 1000 }).accion, 'esperar');
    assert.equal(D.planDeApertura(r, { ms: 3000 }).accion, 'esperar');
    assert.equal(D.planDeApertura(r, { ms: 3000, ya: true }).accion, 'viajar');
    assert.equal(D.planDeApertura({ indice: 5, ajustado: 'alto' }, { ms: 0 }).aviso, 'alto');
    assert.deepEqual(D.planDeApertura({ indice: 0, ajustado: null }, { ms: 0 }), { accion: 'normal', aviso: null });
    assert.deepEqual(D.planDeApertura(null, { ms: 1000 }), { accion: 'normal', aviso: 'noEncontrada' });
    assert.equal(D.planDeApertura(r, { ms: -1 }).accion, 'viajar', 'un valor raro no espera');
    assert.equal(D.planDeApertura(r, { ms: NaN }).accion, 'viajar');
  });
  await ok('abrirEnDestino con ms: 0 viaja en el acto (sin reloj); 1000 y 3000 esperan exactamente eso; un toque cancela la espera', () => {
    const reloj = () => { const t = new Map(); let id = 0, ahora = 0; return { esperar: (ms, fn) => { t.set(++id, { c: ahora + ms, fn }); return id; }, quitar: (i) => t.delete(i), avanzar(ms) { ahora += ms; for (const [i, x] of [...t]) if (x.c <= ahora) { t.delete(i); x.fn(); } }, cuantas: () => t.size }; };
    const reg = () => { const l = []; return { l, viajar: (i, llego) => { l.push(`viaje ${i}`); l.push(llego); }, avisar: (a) => l.push(`aviso ${a}`), normal: () => l.push('normal') }; };
    let rl = reloj(), g = reg();
    D.abrirEnDestino({ indice: 5, ajustado: null }, { ...rl, ...g, ms: 0 });
    assert.equal(g.l[0], 'viaje 5', 'al instante'); assert.equal(rl.cuantas(), 0, 'sin reloj'); g.l[1](); assert.equal(g.l[2], 'aviso abierto');
    rl = reloj(); g = reg();
    D.abrirEnDestino({ indice: 5, ajustado: null }, { ...rl, ...g });
    assert.equal(g.l[0], 'viaje 5', 'sin ms: el valor del sitio, directo');
    for (const ms of [1000, 3000]) {
      rl = reloj(); g = reg();
      D.abrirEnDestino({ indice: 5, ajustado: null }, { ...rl, ...g, ms });
      rl.avanzar(ms - 1); assert.deepEqual(g.l, [], `${ms} - 1`);
      rl.avanzar(1); assert.equal(g.l[0], 'viaje 5', String(ms));
    }
    rl = reloj(); g = reg();
    const c = D.abrirEnDestino({ indice: 5, ajustado: null }, { ...rl, ...g, ms: 2000 });
    c.cancelar(); rl.avanzar(9000); assert.deepEqual(g.l, []);
    /* con 0 no hay nada que cancelar: ya viajo */
    g = reg(); D.abrirEnDestino({ indice: 5, ajustado: null }, { ...reloj(), ...g, ms: 0 }).cancelar(); assert.equal(g.l[0], 'viaje 5');
  });
  await ok('movimiento reducido: el viaje de un enlace es de un solo salto (tope 1) y la hoja gira ligera; con ms 0 tampoco espera', async () => {
    const site = leer('src/scripts/site.js');
    assert.match(site, /tope: \(\) => \(quiet\.matches \? 1 : 10\)/);
    assert.match(site, /flippingTime = quiet\.matches \? LIGHT/);
    assert.equal(D.planDeApertura({ indice: 9, ajustado: null }, { ms: 0 }).accion, 'viajar');
  });
  await ok('site.js: el libro privado trae su apertura y el viaje usa SU tiempo; Recursos usa el valor del sitio; la apertura normal sigue en 1500', () => {
    const site = leer('src/scripts/site.js');
    assert.match(site, /apertura: limpiarApertura\(x\.apertura\)/);
    assert.match(site, /const ms = tapaMsDe\(cur && cur\.f && cur\.f\.v\.pdf \? cur\.f\.v\.pdf\.apertura : null\);/);
    assert.match(site, /abrirEnDestino\(r, \{[^}]*\bms\b[^}]*\}\)/);
    assert.match(site, /step\(1\); \}, 1500\);/, 'la tapa que se abre sola (sin destino) no cambia');
    const v = leer('src/scripts/lector/vista.js');
    assert.match(v, /apertura: aperturaDeHojas\(hojas\)/);
    assert.match(v, /apertura: libro\.apertura/);
  });
  await ok('Publicar escribe la apertura del libro en la primera hoja al subir, y el Taller la ofrece y la guarda', async () => {
    const pub = leer('src/scripts/portal/panel/dev/taller/Publicar.js');
    assert.match(pub, /ponerApertura\(/);
    assert.match(pub, /c\.apertura/);
    const ap = leer('src/scripts/portal/panel/dev/taller/Apertura.js');
    assert.match(ap, /TAPA_MS_MAX/);
    assert.match(ap, /\(await this\.alCambiar\(ms\)\) === true/, 'solo dice «Guardado» si la base ya lo tiene');
    assert.match(ap, /if \(bien\) this\.alDecir\(this\.tx\.aperturaAviso\)/);
    const { PORTAL_TEXTOS: PT } = await import('../src/data/portal/textos.js');
    const tx = PT.es.panel.taller;
    for (const k of ['aperturaRotulo', 'aperturaAyuda', 'aperturaDirecto', 'aperturaSegundos', 'aperturaAviso']) assert.ok(typeof tx[k] === 'string' && tx[k], k);
    assert.match(tx.aperturaAyuda, /volver a subir|vuelvas a subir|subas de nuevo/i, 'dice que se aplica al volver a subir el PDF');
  });
}

/* Las notas y el indice (etapa 5a): tools/test-notas.mjs, con el mismo contador */
console.log('compartir y «Abrir en…» (S1–S3)');
{
  const D = await import('../src/scripts/lector/destino.js');
  const PE3 = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const validos = new Set(['ahava', 'emet']);
  await ok('leerDestino: «p» es un numero de pagina o el nombre de una tapa; «c» el ancla de un capitulo; lo demas no', () => {
    assert.deepEqual(D.leerDestino('p=12'), { p: 12 });
    assert.deepEqual(D.leerDestino('p=portada'), { p: 'portada' });
    assert.deepEqual(D.leerDestino('p=respaldo-contraportada'), { p: 'respaldo-contraportada' });
    assert.deepEqual(D.leerDestino('c=cap-5'), { c: 'cap-5' });
    assert.deepEqual(D.leerDestino('p=12&c=cap-5'), { p: 12 }, 'la pagina manda');
    for (const malo of ['', 'p=', 'p=0', 'p=-3', 'p=1.5', 'p=123456', 'p=hola', 'c=x', 'c=cap-', 'c=cap-99999', 'p=%E0', 'p=12x', 'q=12', null, 5, 'p=' + '1'.repeat(400)]) assert.equal(D.leerDestino(malo), null, String(malo));
    assert.equal(D.parametrosDe({ p: 12 }), 'p=12');
    assert.equal(D.parametrosDe({ p: 'portada' }), 'p=portada');
    assert.equal(D.parametrosDe({ c: 'cap-5' }), 'c=cap-5');
    assert.equal(D.parametrosDe(null), '');
    assert.equal(D.parametrosDe({ p: 'malo' }), '');
  });
  await ok('el ancla de Recursos: «#ahava» y «#ahava&p=12» abren el libro; lo demas, como antes', () => {
    assert.deepEqual(D.anclaDeLibro('#ahava', validos), { id: 'ahava', destino: null });
    assert.deepEqual(D.anclaDeLibro('#ahava&p=12', validos), { id: 'ahava', destino: { p: 12 } });
    assert.deepEqual(D.anclaDeLibro('#AHAVA&p=portada', validos), { id: 'ahava', destino: { p: 'portada' } });
    assert.deepEqual(D.anclaDeLibro('#ahava&p=nada', validos), { id: 'ahava', destino: null }, 'un destino malo no impide abrir el libro');
    for (const malo of ['#foo&p=1', '#&p=1', '', '#', null, '#__proto__&p=1']) assert.equal(D.anclaDeLibro(malo, validos), null, String(malo));
  });
  await ok('el enlace privado: «#k=…» y «#k=…&p=12»; el secreto y el destino salen de la barra juntos', () => {
    const k = 'A'.repeat(43);
    assert.deepEqual(D.hashDeVista(`#k=${k}`), { token: k, destino: null });
    assert.deepEqual(D.hashDeVista(`#k=${k}&p=12`), { token: k, destino: { p: 12 } });
    assert.deepEqual(D.hashDeVista(`#k=${k}&c=cap-3`), { token: k, destino: { c: 'cap-3' } });
    assert.deepEqual(D.hashDeVista(`#k=${k}&p=mal`), { token: k, destino: null });
    assert.deepEqual(D.hashDeVista('#x=1'), { token: '', destino: null });
    assert.deepEqual(D.hashDeVista(''), { token: '', destino: null });
  });
  await ok('las direcciones con destino: corta (?p=), larga (#ahava&p=) y privada (#k=…&p=)', () => {
    assert.equal(D.conDestino('https://juanjolopezramirez.com/ahava', { p: 12 }, 'corto'), 'https://juanjolopezramirez.com/ahava?p=12');
    assert.equal(D.conDestino('https://juanjolopezramirez.com/es/recursos/#ahava', { p: 12 }, 'ancla'), 'https://juanjolopezramirez.com/es/recursos/#ahava&p=12');
    assert.equal(D.conDestino('https://juanjolopezramirez.com/en/vista/#k=AAA', { c: 'cap-2' }, 'ancla'), 'https://juanjolopezramirez.com/en/vista/#k=AAA&c=cap-2');
    assert.equal(D.conDestino('https://juanjolopezramirez.com/ahava', null, 'corto'), 'https://juanjolopezramirez.com/ahava');
    assert.equal(D.conDestino('https://juanjolopezramirez.com/ahava', { p: 'portada' }, 'corto'), 'https://juanjolopezramirez.com/ahava', 'la portada es el libro entero');
    assert.equal(D.conDestino(null, { p: 3 }, 'corto'), null);
  });
  await ok('el enlace corto pasa a la direccion larga un «p» o «c» que vale (y nada mas)', () => {
    const f = D.destinoDeBusqueda;
    assert.equal(f('?p=5'), '&p=5');
    assert.equal(f('?p=contraportada'), '&p=contraportada');
    assert.equal(f('?c=cap-12'), '&c=cap-12');
    assert.equal(f('?p=5&c=cap-1'), '&p=5');
    for (const malo of ['', '?', '?p=', '?p=0', '?p=<script>', '?p=5%26x=1', '?x=1', '?p=999999', null]) assert.equal(f(malo), '', String(malo));
    /* Se escribe tal cual en la pagina (como idiomaDeEnlace): no puede depender de nada de fuera */
    const g = new Function(`return (${f.toString()})`)();
    assert.equal(g('?p=7'), '&p=7');
    const corto = leer('src/pages/[book]/index.astro');
    assert.match(corto, /destinoDeBusqueda\.toString\(\)/);
    assert.match(corto, /\+'#'\+\$\{JSON\.stringify\(book\)\}\+d\(location\.search\)/);
  });
  await ok('a que hoja lleva un destino: el numero, el nombre de una tapa o el capitulo; fuera del libro, la ultima con aviso', () => {
    const folios = [null, null, 1, 2, 3, 4, 5, 6, 7, 8, null, null], n = 12, num = P.numeracion(n, { folios });
    const hojas = Array.from({ length: n }, (_, i) => (i === 2 ? { ancla: 'cap-2' } : i === 6 ? { ancla: 'cap-3' } : {}));
    const ir = (d) => D.indiceDeDestino(d, { num, n, hojas });
    assert.deepEqual(ir({ p: 5 }), { indice: 6, ajustado: null });
    assert.deepEqual(ir({ p: 'portada' }), { indice: 0, ajustado: null });
    assert.deepEqual(ir({ p: 'respaldo-portada' }), { indice: 1, ajustado: null });
    assert.deepEqual(ir({ p: 'respaldo-contraportada' }), { indice: 10, ajustado: null });
    assert.deepEqual(ir({ p: 'contraportada' }), { indice: 11, ajustado: null });
    assert.deepEqual(ir({ c: 'cap-3' }), { indice: 6, ajustado: null });
    assert.deepEqual(ir({ p: 99 }), { indice: 9, ajustado: 'alto' });
    assert.equal(ir({ c: 'cap-9' }), null, 'un capitulo que no esta: se queda en la portada');
    assert.equal(ir(null), null);
    /* Un libro sin numeros impresos (cuenta las imagenes) */
    assert.deepEqual(D.indiceDeDestino({ p: 3 }, { num: P.numeracion(10), n: 10, hojas: [] }), { indice: 3, ajustado: null });
  });
  await ok('«Esta página»: la que se mira, por su numero o por el nombre de su tapa (una sin numero de en medio: el libro entero)', () => {
    const folios = [null, null, 1, 2, 3, null, 4, null, null], n = 9, num = P.numeracion(n, { folios });
    assert.deepEqual(D.destinoDeHoja(3, num, n), { p: 2 });
    assert.deepEqual(D.destinoDeHoja(0, num, n), { p: 'portada' });
    assert.deepEqual(D.destinoDeHoja(1, num, n), { p: 'respaldo-portada' });
    assert.deepEqual(D.destinoDeHoja(7, num, n), { p: 'respaldo-contraportada' });
    assert.deepEqual(D.destinoDeHoja(8, num, n), { p: 'contraportada' });
    assert.equal(D.destinoDeHoja(5, num, n), null);
  });
  await ok('el mensaje: «Título · Día 5», «Título · Pág. 12» o solo «Título»; va como title Y text', () => {
    assert.equal(C.textoParaCompartir({ titulo: 'Jesús es la razón', rotulo: 'Día 5', pagina: 23, idioma: 'es' }), 'Jesús es la razón · Día 5');
    assert.equal(C.textoParaCompartir({ titulo: 'Jesús es la razón', pagina: 12, idioma: 'es' }), 'Jesús es la razón · Pág. 12');
    assert.equal(C.textoParaCompartir({ titulo: 'Ahava', pagina: 12, idioma: 'en' }), 'Ahava · Page 12');
    assert.equal(C.textoParaCompartir({ titulo: 'Ahava', pagina: 'portada', idioma: 'es' }), 'Ahava');
    assert.equal(C.textoParaCompartir({ titulo: 'Ahava', pagina: 'contraportada', idioma: 'es' }), 'Ahava · Contraportada');
    assert.equal(C.textoParaCompartir({ titulo: 'Ahava', pagina: 'respaldo-portada', idioma: 'en' }), 'Ahava · Inside cover');
    assert.equal(C.textoParaCompartir({ titulo: 'Ahava' }), 'Ahava');
    assert.equal(C.textoParaCompartir({ titulo: '  Uno\n dos ', rotulo: ' Día\t5 ' }), 'Uno dos · Día 5');
    assert.equal(C.textoParaCompartir({ titulo: '', rotulo: 'Día 5' }), 'Día 5');
    assert.equal(C.textoParaCompartir({}), '');
    const url = 'https://juanjolopezramirez.com/ahava?p=12';
    assert.deepEqual(C.datosParaCompartir('Ahava · Pág. 12', url), { title: 'Ahava · Pág. 12', text: 'Ahava · Pág. 12', url });
    assert.equal(new URL(C.enlacesParaCompartir('Ahava · Pág. 12', url).whatsapp).searchParams.get('text'), 'Ahava · Pág. 12\n' + url);
  });
  await ok('la etiqueta del capitulo de cada hoja viaja en la edicion (al subirla) y vuelve revisada', () => {
    const n = 4, caps = [null, { cap: 'Día 1', ancla: 'cap-2' }, { cap: 'Día 1' }, { cap: 'Día 2\x07 y mas', ancla: 'cap-3' }];
    const r = PE3.hojasDeEdicion(Array.from({ length: n }, () => ({ texto: '' })), 100, 140, null, null, caps);
    assert.equal(r.hojas[1].cap, 'Día 1'); assert.equal(r.hojas[1].ancla, 'cap-2');
    assert.equal(r.hojas[2].ancla, undefined);
    assert.equal(r.hojas[3].cap, 'Día 2 y mas', 'sin controles');
    assert.equal(PE3.hojasDeEdicion([{ texto: '' }], 100, 140, null, null, [{ cap: 'Día\x075' }]).hojas[0].cap, 'Día 5', 'un control separa como un espacio: no pega dos palabras');
    assert.equal(r.hojas[0].cap, undefined);
    const crudo = [{ text: '', cap: 5 }, { text: '', cap: 'x'.repeat(500), ancla: 'cap-2' }, { text: '', cap: 'Bien', ancla: 'javascript:x' }, { text: '', ancla: 'cap-123456' }];
    const s2 = PE3.hojasSeguras(crudo, 4);
    assert.equal(s2[0].cap, undefined);
    assert.equal(s2[1].cap.length, PE3.CAP_MAX);
    assert.equal(s2[1].ancla, 'cap-2');
    assert.equal(s2[2].cap, 'Bien'); assert.equal(s2[2].ancla, undefined);
    assert.equal(s2[3].ancla, undefined);
  });
  await ok('el enlace corto y el lector aceptan EXACTAMENTE lo mismo (destinoDeBusqueda frente a leerDestino)', () => {
    const valores = ['1', '12', '99999', '100000', '0', '01', '-1', '1.5', '1e3', ' 5', '5 ', '%35', 'portada', 'PORTADA', 'respaldo-portada', 'respaldo-contraportada', 'contraportada', 'tapa', '', 'cap-1', 'cap-0', 'cap-9999', 'cap-10000', '<b>'];
    const pares = [];
    for (const v of valores) { pares.push(`p=${v}`); pares.push(`c=${v}`); }
    pares.push('p=5&c=cap-1', 'c=cap-2&p=7', 'c=cap-2&p=mal', 'p=mal&c=cap-2', 'x=1&p=3', 'p=3&p=4', '&p=3', 'p', '=3', 'p=3&');
    for (const q of pares) {
      const corto = D.destinoDeBusqueda('?' + q), lector = D.leerDestino(q);
      const esperado = lector ? '&' + D.parametrosDe(lector) : '';
      assert.equal(corto, esperado, q);
    }
  });
  await ok('abrir en un destino: la tapa un momento, el viaje, y el aviso AL LLEGAR; un toque lo cancela; sin destino, lo de siempre con aviso', () => {
    const reloj = () => {
      const tareas = new Map(); let id = 0, ahora = 0;
      return { esperar: (ms, fn) => { tareas.set(++id, { cuando: ahora + ms, fn }); return id; }, quitar: (i) => tareas.delete(i),
        avanzar(ms) { ahora += ms; for (const [i, t] of [...tareas]) if (t.cuando <= ahora) { tareas.delete(i); t.fn(); } }, cuantas: () => tareas.size };
    };
    const registro = () => { const l = []; return { l, viajar: (i, llego) => { l.push(`viaje ${i}`); l.push(() => llego()); }, avisar: (a) => l.push(`aviso ${a}`), normal: () => l.push('normal') }; };
    /* La tapa 1 s y luego el viaje; el aviso solo cuando el libro se posa */
    let rl = reloj(), g = registro();
    D.abrirEnDestino({ indice: 6, ajustado: null }, { ...rl, ...g, ms: 1000 });
    assert.deepEqual(g.l, []);
    rl.avanzar(999); assert.deepEqual(g.l, []);
    rl.avanzar(1); assert.equal(g.l[0], 'viaje 6'); assert.equal(g.l.length, 2, 'aun sin aviso: el libro va girando');
    g.l[1](); assert.equal(g.l[2], 'aviso abierto');
    /* Un toque durante la tapa: nada mas pasa */
    rl = reloj(); g = registro();
    const c = D.abrirEnDestino({ indice: 6, ajustado: null }, { ...rl, ...g, ms: 1000 });
    c.cancelar(); rl.avanzar(5000);
    assert.deepEqual(g.l, []); assert.equal(rl.cuantas(), 0);
    /* No se encontro (un capitulo que no esta, un libro sin numeros): lo de siempre, y se dice */
    rl = reloj(); g = registro();
    D.abrirEnDestino(null, { ...rl, ...g });
    assert.deepEqual(g.l, ['normal', 'aviso noEncontrada']);
    /* La portada: lo de siempre, sin aviso */
    g = registro(); D.abrirEnDestino({ indice: 0, ajustado: null }, { ...reloj(), ...g });
    assert.deepEqual(g.l, ['normal']);
    /* Ya abierto: el viaje sin esperar; fuera del libro: el aviso del ajuste */
    g = registro(); D.abrirEnDestino({ indice: 9, ajustado: 'alto' }, { ya: true, ...reloj(), ...g });
    assert.equal(g.l[0], 'viaje 9'); g.l[1](); assert.equal(g.l[2], 'aviso alto');
    assert.deepEqual(D.planDeApertura({ indice: 3, ajustado: 'bajo' }, { ms: 1000 }), { accion: 'esperar', aviso: 'bajo' });
    for (const k of ['noEncontrada', 'abiertoEn']) assert.ok(UI.es['lector.' + k] && UI.en['lector.' + k], k);
    /* site.js usa este paso a paso, y el destino no se vuelve a usar al cerrar y abrir otra vez */
    const site = leer('src/scripts/site.js');
    assert.match(site, /abrirEnDestino\(r, \{/);
    assert.match(site, /destinoPendiente = null;/);
    assert.match(leer('src/scripts/lector/vista.js'), /destino = null;/);
  });
  await ok('la ventana del Taller: las paginas de «Abrir en…» salen de la edicion subida (no de la mesa de ahora)', async () => {
    const { RepositorioTallerMemoria } = await import('../src/scripts/contenido/taller/Repositorio.js');
    const rp = new RepositorioTallerMemoria();
    const o = await rp.crearObra({ titulo: 'L', idioma: 'es', pagina: {}, fuentes: [] });
    const hs = [{ text: '' }, { text: '', sinFolio: true }, { text: '', folio: 1, cap: 'Día 1', ancla: 'cap-2' }, { text: '', folio: 2 }];
    const e = await rp.crearEdicion({ obraId: o.id, titulo: 'L', idioma: 'es', paginas: 4, ratio: 0.7, blando: true, hojas: hs, ficha: {} });
    const r = await rp.hojasDeEdicion(e.id);
    assert.equal(r.ok, true); assert.equal(r.hojas.length, 4); assert.equal(r.hojas[2].ancla, 'cap-2');
    assert.equal((await rp.hojasDeEdicion('nada')).error, 'noExiste');
    const pub = leer('src/scripts/portal/panel/dev/taller/Publicar.js');
    assert.match(pub, /be\.taller\.hojasDeEdicion\(this\.ultima\.id\)/);
    const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
    assert.ok(PORTAL_TEXTOS.es.panel.taller.cpAbrirEnSubir);
  });
  await ok('S1: la carga habla en el idioma del LIBRO; /vista/ no dice nada hasta saberlo; el enlace nuevo va al idioma del libro', async () => {
    const site = leer('src/scripts/site.js');
    const carga = site.slice(site.indexOf('function ldSync()'), site.indexOf('async function reveal('));
    assert.ok(!/\bt\('book\.load/.test(carga), 'ni una palabra de la carga en el idioma de la pagina');
    assert.match(carga, /tb\('book\.load\.s\.' \+ key\)/);
    assert.match(site, /const tb = \(k\) => \(UI\[lectorLang\] && UI\[lectorLang\]\[k\]\) \|\| UI\.en\[k\] \|\| k;/);
    const vista = leer('src/pages/[lang]/vista.astro');
    assert.match(vista, /data-vista-rosa/);
    assert.match(vista, /<h1 class="vista__titulo" data-vista-titulo hidden>/);
    assert.match(leer('src/scripts/portal/panel/dev/taller/Publicar.js'), /direccion\(window\.location\.origin, idiomaDelEnlace\(/);
    const { idiomaDelEnlace, direccion } = await import('../src/scripts/contenido/taller/Enlaces.js');
    assert.equal(idiomaDelEnlace('en', 'es', ['es', 'en']), 'en', 'el del libro');
    assert.equal(idiomaDelEnlace('pt', 'es', ['es', 'en']), 'es', 'uno apagado: el del panel');
    assert.equal(idiomaDelEnlace(null, 'en', ['es', 'en']), 'en');
    assert.equal(idiomaDelEnlace(null, 'xx', ['es', 'en']), 'es');
    assert.equal(direccion('https://juanjolopezramirez.com', idiomaDelEnlace('en', 'es'), 'A'.repeat(43)), 'https://juanjolopezramirez.com/en/vista/#k=' + 'A'.repeat(43));
  });
  await ok('la ventana «Compartir» del Taller: «Abrir en…», «Compartir» y su menu de repuesto, con sus textos', async () => {
    const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
    const tx = PORTAL_TEXTOS.es.panel.taller;
    for (const k of ['cpAbrirEn', 'cpCompartir', 'cpCorreo', 'cpAbrirEnAyuda', 'cpLibroEntero', 'cpEstaPagina', 'cpPagN', 'cpCapitulos', 'cpPaginas', 'cpRespaldoPortada', 'cpRespaldoContra', 'cpContraportada']) assert.ok(typeof tx[k] === 'string' && tx[k], k);
    assert.match(tx.cpPagina, /\{total\}/, 'la clave vieja (el avance de la subida) sigue siendo la suya');
    const pub = leer('src/scripts/portal/panel/dev/taller/Publicar.js');
    /* el mismo cuidado que el lector: la hoja del aparato en el mismo toque, sin esperar; sin ella, el menu */
    const c = pub.slice(pub.indexOf('  compartir() {'), pub.indexOf('  menuDeRepuesto('));
    assert.ok(c.length > 100 && !/await|\.then\(/.test(c.slice(0, c.indexOf('navigator.share(datos)'))));
    assert.match(c, /err\.name !== 'AbortError'/);
    assert.match(pub, /textoParaCompartir\(\{ titulo: this\.tituloLibro, rotulo: o \? o\.rotulo : '', pagina: destino \? destino\.p : null, idioma: this\.idiomaLibro \}\)/);
    /* el secreto y lo armado con el se olvidan al cerrar */
    assert.match(pub, /olvidarSecreto\(\) \{\s*this\.direccion\.value = '';\s*this\.base = '';\s*this\.opciones = \[\];/);
    /* y el lector privado sigue sin boton de compartir */
    assert.match(leer('src/scripts/site.js'), /if \(!id \|\| privado\.has\(id\) \|\| !LIBRO\.has\(id\) \|\| compartiendo\) return;/);
  });
}

console.log('la franja «Este libro ya está en Recursos» del enlace privado (R4)');
{
  const PE = await import('../src/scripts/contenido/taller/PaginasEdicion.js');
  const AV = await import('../src/scripts/lector/avisoRecursos.js');
  await ok('hojasSeguras: el id de Recursos solo viaja en la primera fila, y solo si es un id valido de Libro; ida y vuelta con ponerRecursos', () => {
    const hs = PE.hojasSeguras([{ text: 'a', recursos: 'jesusrazon' }, { text: 'b', recursos: 'jesusrazon' }, { text: 'c' }], 3);
    assert.equal(hs[0].recursos, 'jesusrazon');
    assert.ok(!('recursos' in hs[1]) && !('recursos' in hs[2]), 'en otra fila se tira');
    assert.equal(PE.recursosDeHojas(hs), 'jesusrazon');
    /* lo raro se descarta: mayusculas, guiones, rutas, direcciones, reservados del codigo, tipos que no son texto */
    for (const raro of ['Jesus', 'con-guion', '../x', 'a/b', 'https://x.com', 'x'.repeat(41), '1libro', '', ' jesus', 'jesus ', 'ahava', 'emet', 'es', 'vista', '<b>', 7, null, [], { id: 'x' }, true]) {
      const fila = PE.hojasSeguras([{ text: 'a', recursos: raro }], 1)[0];
      assert.ok(!('recursos' in fila), `se descarta: ${JSON.stringify(raro)}`);
    }
    assert.equal(PE.recursosDeHojas(PE.hojasSeguras([{ text: 'a' }], 1)), null, 'una edicion vieja no trae');
    assert.equal(PE.recursosDeHojas([]), null); assert.equal(PE.recursosDeHojas(null), null);
    /* ponerRecursos: una copia; quita el viejo; lo que no vale no entra; no pisa lo demas de la fila 0 */
    const base = [{ text: 'a', recursos: 'viejo', tapa: '#111111' }, { text: 'b' }];
    assert.deepEqual(PE.ponerRecursos(base, 'jesusrazon'), [{ text: 'a', tapa: '#111111', recursos: 'jesusrazon' }, { text: 'b' }]);
    assert.equal(base[0].recursos, 'viejo', 'no toca la original');
    for (const raro of ['Mal', '', null, undefined, 7, 'ahava']) assert.ok(!('recursos' in PE.ponerRecursos(base, raro)[0]), String(raro));
    assert.deepEqual(PE.ponerRecursos([], 'jesusrazon'), []);
    const junto = PE.hojasSeguras(PE.ponerRecursos(PE.ponerApertura(PE.ponerLomo([{ text: 'a' }], { c: '#123456' }), { tapaMs: 500 }), 'jesusrazon'), 1);
    assert.deepEqual([junto[0].recursos, junto[0].apertura, junto[0].lomo.c], ['jesusrazon', { tapaMs: 500 }, '#123456']);
  });
  await ok('Publicar.js manda el id de Recursos en la primera hoja de la edicion que sube (solo el que da libroDe, ya validado por ponerRecursos)', () => {
    const pub = leer('src/scripts/portal/panel/dev/taller/Publicar.js');
    assert.match(pub, /be\.taller\.libroDe\(obraId\)[\s\S]*ponerRecursos\(ponerApertura\(/);
    assert.match(pub, /ponerRecursos[^\n]*from '\.\.\/\.\.\/\.\.\/\.\.\/contenido\/taller\/PaginasEdicion\.js'/);
  });
  await ok('el enlace sale solo del id ya validado: /<id>/', () => {
    assert.equal(AV.rutaDeRecursos('jesusrazon'), '/jesusrazon/');
    for (const raro of ['Mal', '../x', 'a/b', '', null, undefined, 3, 'ahava', 'javascript:alert(1)', '//evil.com']) assert.equal(AV.rutaDeRecursos(raro), '', String(raro));
  });
  await ok('mostrar la franja: id valido + HEAD ok → si; 404, red caida, tiempo agotado, redireccion a otro sitio o id raro → no (y sin id raro ni se pregunta)', async () => {
    const llamadas = [];
    const resp = (status, extra = {}) => async (url, o) => { llamadas.push([url, o]); return { ok: status >= 200 && status < 300, status, ...extra }; };
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: resp(200) }), true);
    assert.equal(llamadas[0][0], '/jesusrazon/');
    assert.equal(llamadas[0][1].method, 'HEAD');
    assert.equal(llamadas[0][1].cache, 'no-store');
    assert.equal(llamadas[0][1].credentials, 'omit');
    assert.equal(llamadas[0][1].referrerPolicy, 'no-referrer');
    for (const st of [404, 403, 500, 503, 301]) assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: resp(st) }), false, String(st));
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: async () => { throw new TypeError('Failed to fetch'); } }), false, 'red caida');
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } }), false);
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: async () => null }), false);
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: async () => ({ ok: true, status: 200, redirected: true }) }), false, 'una redireccion no es el libro');
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: async () => ({ ok: true, status: 200, url: 'https://otro.com/x/' }) }), false);
    /* tiempo agotado: una pregunta que no contesta no deja la franja esperando */
    const colgada = (url, o) => new Promise((_, rechazar) => o.signal.addEventListener('abort', () => rechazar(Object.assign(new Error('abortado'), { name: 'AbortError' }))));
    assert.equal(await AV.recursosVisible('jesusrazon', { fetchFn: colgada, tiempoMs: 20 }), false);
    const antes = llamadas.length;
    for (const raro of ['Mal', '../x', '', null, 'ahava']) assert.equal(await AV.recursosVisible(raro, { fetchFn: resp(200) }), false);
    assert.equal(llamadas.length, antes, 'un id raro no pregunta nada');
    assert.equal(await AV.recursosVisible('jesusrazon', {}), false, 'sin fetch (entorno sin red) no se muestra');
  });
  await ok('la politica de contenido deja a /vista/ preguntar a su propio sitio (connect-src \'self\')', async () => {
    const { ponerPolitica } = await import('../tools/politica-contenido.mjs');
    const html = '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>';
    for (const supabase of ['', 'https://x.supabase.co']) {
      const out = ponerPolitica(html, { supabase, imagenesDe: supabase ? [supabase] : [] });
      assert.match(out, /connect-src 'self'[ ;"]/, supabase || 'sin supabase');
    }
  });
  await ok('vista.astro y vista.js: la franja es un <a> real con foco visible, se cierra con ×, sin innerHTML, y sus textos estan en los 5 idiomas', () => {
    const astro = leer('src/pages/[lang]/vista.astro'), js = leer('src/scripts/lector/vista.js'), css = leer('src/styles/vista.css'), av = leer('src/scripts/lector/avisoRecursos.js');
    assert.match(astro, /data-recursos=\{recursos\}/, 'los textos de cada idioma en vivo viajan en la pagina');
    assert.match(js, /createElement\('a'\)[\s\S]*data-vista-recursos-enlace[\s\S]*enlace\.href = ruta/, 'un <a> real con la ruta ya validada');
    assert.match(js, /createElement\('button'\)[\s\S]*data-vista-recursos-cerrar/, 'se cierra con ×');
    assert.match(js, /getElementById\('book-panel'\)[\s\S]*panel\.append\(franja\)/, 'vive dentro del lector: lo de fuera queda inerte al abrir el libro');
    assert.match(css, /\.vista__recursos[^{]*:focus-visible/);
    assert.match(css, /prefers-reduced-motion/);
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(/.test(js + av), 'nada de HTML armado con datos');
    assert.match(js, /rutaDeRecursos\(/);
    assert.match(js, /recursosVisible\(/);
    assert.ok(!/localStorage|sessionStorage|import .*portal\//.test(av), 'el aviso no guarda nada ni importa del portal');
    for (const l of LANGS) for (const k of ['vista.recursos', 'vista.recursosAbrir', 'vista.recursosCerrar']) assert.ok(typeof UI[l][k] === 'string' && UI[l][k].length > 3, `${l} ${k}`);
    assert.equal(UI.es['vista.recursos'], 'Este libro ya está en Recursos');
    assert.equal(UI.es['vista.recursosAbrir'], 'Ábrelo allí');
  });
}

const { probarNotas } = await import('./test-notas.mjs');
await probarNotas(ok);

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
