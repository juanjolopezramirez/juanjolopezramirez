/* LAS PRUEBAS DE LAS LISTAS DESPLEGABLES DEL TALLER (Selector.js, SelectorColor.js): la parte que no necesita navegador.
     node tools/test-selector.mjs
   Lo que se ve de verdad (clic, rueda, Escape, etiqueta) lo prueba tools/mesa-desplegables.mjs en un navegador. */
import assert from 'node:assert/strict';
import { vistaDeColor } from '../src/scripts/portal/panel/dev/taller/SelectorColor.js';
import { Alternador, afectaA, colocarLista, quedaVisible } from '../src/scripts/portal/panel/dev/taller/posicionLista.js';

let bien = 0, mal = 0;
function ok(nombre, fn) {
  try { fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const caja = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });

console.log('la lista sigue al boton: solo se cierra si el boton sale de la vista');
const VENTANA = caja(0, 0, 1280, 800);
ok('un boton a la vista se queda', () => assert.equal(quedaVisible(caja(100, 100, 200, 132), [VENTANA]), true));
ok('un boton a medias dentro de un menu con scroll se queda', () => assert.equal(quedaVisible(caja(100, 260, 200, 292), [VENTANA, caja(80, 120, 400, 270)]), true));
ok('un boton arriba de todo el menu se cierra', () => assert.equal(quedaVisible(caja(100, 100, 200, 132), [VENTANA, caja(80, 150, 400, 300)]), false));
ok('un boton debajo del menu se cierra', () => assert.equal(quedaVisible(caja(100, 320, 200, 352), [VENTANA, caja(80, 150, 400, 300)]), false));
ok('un boton a la izquierda del menu se cierra', () => assert.equal(quedaVisible(caja(10, 160, 60, 192), [VENTANA, caja(80, 150, 400, 300)]), false));
ok('un boton a la derecha de la ventana se cierra', () => assert.equal(quedaVisible(caja(1300, 100, 1400, 132), [VENTANA]), false));
ok('tocar solo el borde no cuenta como verse', () => assert.equal(quedaVisible(caja(100, 270, 200, 302), [VENTANA, caja(80, 120, 400, 270)]), false));
ok('un boton sin caja (el menu se cerro) se cierra', () => assert.equal(quedaVisible(caja(0, 0, 0, 0), [VENTANA]), false));
ok('sin recortes cuenta como visto', () => assert.equal(quedaVisible(caja(5, 5, 50, 30), []), true));
ok('sin caja de boton no revienta', () => assert.equal(quedaVisible(null, [VENTANA]), false));
ok('un cuadro de recorte vacio esconde todo', () => assert.equal(quedaVisible(caja(100, 100, 200, 132), [caja(0, 0, 0, 0)]), false));
ok('un scroll de unos pocos pixeles no cambia lo visible', () => {
  const menu = caja(80, 120, 400, 270);
  for (let dy = 0; dy <= 30; dy += 3) assert.equal(quedaVisible(caja(100, 200 - dy, 200, 232 - dy), [VENTANA, menu]), true, `dy=${dy}`);
});

console.log('quien oye el scroll: lo que mueve al boton');
const nodo = (...dentro) => ({ contains: (x) => dentro.includes(x) });
const ancla = {}, otro = {}, documento = { contains: () => true };
const lista = nodo();
ok('el scroll del documento la afecta', () => assert.equal(afectaA(documento, ancla, documento, lista), true));
ok('el scroll de un contenedor del boton la afecta', () => assert.equal(afectaA(nodo(ancla), ancla, documento, lista), true));
ok('el scroll de otro contenedor no la afecta', () => assert.equal(afectaA(nodo(otro), ancla, documento, lista), false));
ok('el scroll de la propia lista no la afecta', () => assert.equal(afectaA(lista, ancla, documento, lista), false));
ok('un objetivo sin contains no revienta', () => assert.equal(afectaA({}, ancla, documento, lista), false));
ok('un objetivo nulo no revienta', () => assert.equal(afectaA(null, ancla, documento, lista), false));

console.log('donde se pone la lista');
const V = { ancho: 1280, alto: 800 };
ok('cabe abajo: va abajo, a la altura del boton', () => {
  const r = colocarLista({ ancla: caja(100, 100, 220, 132), ancho: 200, alto: 300, ventana: V });
  assert.deepEqual(r, { top: 136, left: 100, arriba: false, maxAlto: null });
});
ok('no cabe abajo: va arriba', () => {
  const r = colocarLista({ ancla: caja(100, 700, 220, 732), ancho: 200, alto: 300, ventana: V });
  assert.deepEqual(r, { top: 396, left: 100, arriba: true, maxAlto: null });
});
ok('no cabe ni arriba ni abajo: va del lado con mas sitio y se acorta', () => {
  const r = colocarLista({ ancla: caja(100, 400, 220, 432), ancho: 200, alto: 790, ventana: V });
  assert.equal(r.arriba, true);
  assert.equal(r.maxAlto, 388);
  assert.equal(r.top, 8);
});
ok('si abajo hay mas sitio, se acorta abajo', () => {
  const r = colocarLista({ ancla: caja(100, 40, 220, 72), ancho: 200, alto: 790, ventana: V });
  assert.equal(r.arriba, false);
  assert.equal(r.top, 76);
  assert.equal(r.maxAlto, 800 - 76 - 8);
});
ok('no se sale por la derecha', () => {
  const r = colocarLista({ ancla: caja(1200, 100, 1270, 132), ancho: 200, alto: 100, ventana: V });
  assert.equal(r.left, 1280 - 200 - 8);
});
ok('no se sale por la izquierda', () => {
  const r = colocarLista({ ancla: caja(-50, 100, 20, 132), ancho: 200, alto: 100, ventana: V });
  assert.equal(r.left, 8);
});
ok('sigue al boton cuando el scroll lo sube unos pixeles', () => {
  const a = colocarLista({ ancla: caja(100, 100, 220, 132), ancho: 200, alto: 300, ventana: V });
  const b = colocarLista({ ancla: caja(100, 94, 220, 126), ancho: 200, alto: 300, ventana: V });
  assert.equal(a.top - b.top, 6);
});
ok('NUNCA tapa a su boton ni se sale de la ventana: ventanas bajas, zoom 400 %, botones en cualquier sitio', () => {
  let n = 0;
  for (const altoVentana of [120, 200, 300, 480, 800]) for (const top of [0, 8, 40, 90, 150, 280, 400, altoVentana - 32]) for (const alto of [40, 120, 352, 790, 2000]) {
    if (top < 0 || top + 32 > altoVentana) continue;
    const ancla = caja(100, top, 220, top + 32);
    const r = colocarLista({ ancla, ancho: 200, alto, ventana: { ancho: 1280, alto: altoVentana } });
    const h = r.maxAlto === null ? alto : Math.min(alto, r.maxAlto);
    const fin = r.top + h;
    const tapa = r.top < ancla.bottom && fin > ancla.top;
    assert.equal(tapa, false, `ventana ${altoVentana}, boton en ${top}, lista ${alto}: ${JSON.stringify(r)}`);
    assert.ok(r.top >= 0 && fin <= altoVentana + 0.001, `fuera de la ventana: ${JSON.stringify(r)} (${altoVentana}, ${top}, ${alto})`);
    assert.ok(r.maxAlto === null || r.maxAlto >= 0);
    n++;
  }
  assert.ok(n > 150);
});
ok('un boton pegado a la parte de abajo de una ventana baja: la lista sube y se acorta', () => {
  const r = colocarLista({ ancla: caja(100, 88, 220, 120), ancho: 200, alto: 500, ventana: { ancho: 1280, alto: 120 } });
  assert.equal(r.arriba, true);
  assert.equal(r.maxAlto, 76);
  assert.equal(r.top, 8);
});

console.log('abrir y cerrar con un clic: sin reloj');
ok('cerrada y sin pulsar: el clic la abre', () => assert.equal(new Alternador().clic(false), 'abrir'));
ok('abierta y con teclado (sin pulsar): el clic la cierra', () => assert.equal(new Alternador().clic(true), 'cerrar'));
ok('pulsada estando abierta: el navegador la cerro al soltar y el clic no la vuelve a abrir', () => {
  const a = new Alternador();
  a.pulsar(true);
  assert.equal(a.clic(false), 'nada');
});
ok('pulsada estando abierta y aun abierta (otro navegador): el clic la cierra', () => {
  const a = new Alternador();
  a.pulsar(true);
  assert.equal(a.clic(true), 'cerrar');
});
ok('pulsada estando cerrada: el clic la abre', () => {
  const a = new Alternador();
  a.pulsar(false);
  assert.equal(a.clic(false), 'abrir');
});
ok('el clic siguiente, enseguida, la abre: ningun reloj lo frena', () => {
  const a = new Alternador();
  a.pulsar(true);
  assert.equal(a.clic(false), 'nada');
  a.pulsar(false);
  assert.equal(a.clic(false), 'abrir');
});
ok('pulsar y soltar fuera del boton no deja la marca puesta para el teclado', () => {
  const a = new Alternador();
  a.pulsar(true);
  a.soltar();
  assert.equal(a.clic(false), 'abrir');
});
ok('la marca se gasta con un solo clic', () => {
  const a = new Alternador();
  a.pulsar(true);
  a.clic(false);
  assert.equal(a.clic(false), 'abrir');
});
ok('Alternador no usa el reloj', () => {
  const real = performance.now;
  performance.now = () => { throw new Error('toco el reloj'); };
  try { const a = new Alternador(); a.pulsar(true); a.clic(false); a.clic(true); } finally { performance.now = real; }
});

console.log('lo que dice el selector de color: lo mostrado y el boton de volver son cosas distintas');
const TXC = { colorAuto: 'Automático' };
ok('con color: el codigo en mayusculas y su muestra', () => assert.deepEqual(vistaDeColor({ valor: '#ffd700', tx: TXC }), { dice: '#FFD700', muestra: '#ffd700', sinColor: false }));
ok('sin color y sin nada mas: «Automático» con la muestra rayada', () => assert.deepEqual(vistaDeColor({ valor: '', tx: TXC }), { dice: 'Automático', muestra: '', sinColor: true }));
ok('sin color pero con el que saldra: dice lo suyo y la muestra es ese color (no rayada)', () => {
  assert.deepEqual(vistaDeColor({ valor: '', tx: TXC, vacio: { dice: 'El del capítulo', muestra: '#1f2a44' } }), { dice: 'El del capítulo', muestra: '#1f2a44', sinColor: false });
  assert.deepEqual(vistaDeColor({ valor: '', tx: TXC, vacio: { dice: 'Automático', muestra: '#111111' } }), { dice: 'Automático', muestra: '#111111', sinColor: false });
});
ok('«Varios colores»: lo dice, sin muestra de un color; el boton de volver sigue siendo «Automático»', () => {
  const v = vistaDeColor({ valor: '', tx: TXC, vacio: { dice: 'Varios colores', muestra: '' } });
  assert.deepEqual(v, { dice: 'Varios colores', muestra: '', sinColor: true }); assert.equal(TXC.colorAuto, 'Automático');
});
ok('un color elegido manda sobre el vacio; basura no es un color', () => {
  assert.equal(vistaDeColor({ valor: '#112233', tx: TXC, vacio: { dice: 'x', muestra: '#000000' } }).dice, '#112233');
  assert.equal(vistaDeColor({ valor: 'azul', tx: TXC, vacio: { dice: 'x', muestra: 'no' } }).muestra, '');
  assert.equal(vistaDeColor({ valor: undefined, tx: TXC }).dice, 'Automático');
});

console.log(`\n${bien} bien, ${mal} mal`);
if (mal) process.exit(1);
