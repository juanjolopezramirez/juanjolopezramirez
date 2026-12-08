/* GUARDAR EL LIBRO (la «pagina» del libro: renglones, colores, notas…), sin navegador:
     node tools/test-guardar-obra.mjs
   El fallo que vio Juanjo: al cambiar un campo de Diseño → Renglones saltaba «Algo no salió bien. Intenta otra vez.». Cada cambio guardaba
   al instante y los guardados se pisaban (cada uno lee `rev`, y la base solo acepta el que trae la ultima); con tres encimados el segundo
   reintento volvia con `{ reintentar: true }` sin error, y se llamaba a `error(undefined)`, que cae al texto generico. Ademas ese guardado
   no dejaba el libro «sin guardar»: el ultimo valor podia perderse en silencio.
   Ahora: un guardado a la vez y UNO en espera (con lo ultimo), `{ reintentar }` de esta misma pestaña es «mas tarde» (no un error), nunca
   se avisa con una clave vacia, y un fallo deja el libro sin guardar. Los campos de Renglones esperan ~400 ms antes de guardar. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RepositorioTallerMemoria } from '../src/scripts/contenido/taller/Repositorio.js';
import { Obra } from '../src/scripts/contenido/taller/Obra.js';
import { ConfigPagina } from '../src/scripts/contenido/taller/ConfigPagina.js';
import { cadenaDeRenglones } from '../src/scripts/contenido/taller/Renglones.js';
import { PORTAL_TEXTOS } from '../src/data/portal/textos.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const G = await import('../src/scripts/portal/panel/dev/taller/GuardarObra.js');

/* El repositorio de la demo, con red lenta: cada viaje tarda lo que diga `latencia()` (ida y vuelta por separado), y se cuenta cuantos van a la vez */
function conRed(repo, latencia) {
  const red = { enVuelo: 0, maximo: 0, llamadas: 0, escrituras: [] };
  red.guardarObra = async (datos, pestana) => {
    red.llamadas++;
    red.enVuelo++;
    red.maximo = Math.max(red.maximo, red.enVuelo);
    await dormir(latencia());
    const r = await repo.guardarObra(datos, pestana);
    if (r.ok) red.escrituras.push(datos.pagina.renglones);
    await dormir(latencia());
    red.enVuelo--;
    return r;
  };
  return red;
}
async function libro(latencia = () => 1) {
  const repo = new RepositorioTallerMemoria();
  const obra = new Obra({ titulo: 'Libro', pagina: {} });
  obra.id = (await repo.crearObra(obra.aDatos())).id;
  obra.rev = 1;
  return { repo, obra, red: conRed(repo, latencia) };
}
const poner = (obra, renglones) => { obra.pagina = new ConfigPagina({ ...obra.pagina.aDatos(), renglones }); };
const valor = (n) => cadenaDeRenglones({ t1: 1 + n / 100 });
/* El que usa el Taller: lo que hace falta de afuera, anotado para mirarlo */
function controlador(obra, red, extra = {}) {
  const notas = { errores: [], sucia: [], programado: [], cancelado: 0, conflictos: 0, accion: null, oculto: false };
  const actual = { obra };
  const g = new G.GuardadoDeObra({
    obra: () => actual.obra,
    escribir: (d) => red.guardarObra(d, 'pestana-1'),
    sucia: (v) => notas.sucia.push(v),
    error: (c) => notas.errores.push(c),
    conflicto: async () => { notas.conflictos++; },
    programar: (ms, f) => { notas.programado.push(ms); notas.accion = f; },
    oculto: () => notas.oculto,
    cancelar: () => { notas.cancelado++; },
    reintentoMs: 5000,
    tardeMs: 400,
    ...extra
  });
  return { g, notas, actual };
}

console.log('el fallo de antes: tres guardados encimados daban error(undefined)');
await ok('el camino de antes (una copia de lo que hacia Taller.guardarObra) falla con tres guardados a la vez', async () => {
  const { obra, red } = await libro(() => 5 + Math.random() * 20);
  const errores = [];
  const guardarViejo = async () => {
    let r = await red.guardarObra(obra.aDatos(), 'pestana-1');
    if (r.reintentar) { obra.rev = r.rev; r = await red.guardarObra(obra.aDatos(), 'pestana-1'); }
    if (r.ok) { obra.rev = r.rev; return true; }
    errores.push(r.error);
    return false;
  };
  await Promise.all([guardarViejo(), guardarViejo(), guardarViejo(), guardarViejo()]);
  assert.ok(errores.length > 0, 'se reprodujo');
  assert.ok(errores.every((e) => e === undefined), 'y sin clave de error: «Algo no salió bien»');
  assert.equal(PORTAL_TEXTOS.es.errores.generico, 'Algo no salió bien. Intenta otra vez.');
});

console.log('el guardado en cola: uno en vuelo y uno en espera');
await ok('serializar: nunca dos a la vez; muchos pedidos juntos hacen, a lo mas, uno en vuelo y uno despues', async () => {
  let corriendo = 0, maximo = 0, hechas = 0;
  const pedir = G.serializar(async () => { corriendo++; maximo = Math.max(maximo, corriendo); await dormir(15); corriendo--; return ++hechas; });
  const r = await Promise.all([pedir(), pedir(), pedir(), pedir(), pedir()]);
  assert.equal(maximo, 1);
  assert.equal(hechas, 2, 'el primero y UNO que junta a los otros cuatro');
  assert.deepEqual(r, [1, 2, 2, 2, 2]);
  /* Pasado el tumulto, vuelve a empezar */
  assert.equal(await pedir(), 3);
  assert.equal(await pedir(), 4);
});
await ok('serializar: si la tarea lanza, la cola sigue viva y quien pidio recibe false', async () => {
  let n = 0;
  const pedir = G.serializar(async () => { n++; if (n === 1) throw new Error('boom'); return true; });
  assert.equal(await pedir(), false);
  assert.equal(await pedir(), true);
  assert.equal(await Promise.all([pedir(), pedir()]).then((x) => x.every(Boolean)), true);
});
await ok('muchos guardados encimados con red lenta: ningun error, uno a la vez, y se guarda el ULTIMO valor', async () => {
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    const { repo, obra, red } = await libro(() => 10 + Math.random() * 30);
    const { g, notas } = controlador(obra, red);
    const promesas = [];
    for (let i = 1; i <= 7; i++) {
      poner(obra, valor(i));
      promesas.push(g.pedir());
      await dormir(Math.random() * 12);
    }
    const r = await Promise.all(promesas);
    assert.deepEqual(notas.errores, [], `vuelta ${vuelta}: sin errores`);
    assert.ok(r.every((x) => x === true), 'todos terminaron bien');
    assert.equal(red.maximo, 1, 'un solo viaje a la vez');
    assert.equal(repo.obrasM.get(obra.id).pagina.renglones, valor(7), 'en la base queda el ultimo');
    assert.equal(obra.rev, repo.obrasM.get(obra.id).rev, 'y la revision de aqui es la de la base');
    assert.equal(notas.sucia[notas.sucia.length - 1], false, 'al final el libro esta guardado');
    assert.ok(red.escrituras.length <= 7);
  }
});
await ok('el guardado en espera lleva lo ULTIMO: lo que se cambia mientras el primero viaja entra en el segundo', async () => {
  const { repo, obra, red } = await libro(() => 25);
  const { g, notas } = controlador(obra, red);
  poner(obra, valor(1));
  const a = g.pedir();
  await dormir(10);
  poner(obra, valor(2)); const b = g.pedir();
  poner(obra, valor(3)); const c = g.pedir();
  poner(obra, valor(4)); const d = g.pedir();
  assert.deepEqual(await Promise.all([a, b, c, d]), [true, true, true, true]);
  assert.deepEqual(red.escrituras, [valor(1), valor(4)], 'dos guardados: el primero y el de lo ultimo');
  assert.equal(repo.obrasM.get(obra.id).pagina.renglones, valor(4));
  assert.deepEqual(notas.errores, []);
});
await ok('el libro no queda «guardado» mientras haya un cambio esperando: solo el ultimo guardado lo deja limpio', async () => {
  const { obra, red } = await libro(() => 20);
  const { g, notas } = controlador(obra, red);
  poner(obra, valor(1)); const a = g.pedir();
  await dormir(5);
  poner(obra, valor(2)); const b = g.pedir();
  await a;
  assert.deepEqual(notas.sucia, [], 'el primero termino pero el segundo espera: nada de «guardado» todavia');
  await b;
  assert.deepEqual(notas.sucia, [false]);
});
await ok('un guardado pedido sin libro abierto no hace nada; si el libro se cambia en vuelo, la respuesta no toca el nuevo', async () => {
  const { obra, red } = await libro(() => 10);
  const sin = controlador(obra, red);
  sin.actual.obra = null;
  assert.equal(await sin.g.pedir(), false);
  assert.equal(red.llamadas, 0);
  const { g, notas, actual } = controlador(obra, { guardarObra: async () => ({ error: 'red' }) });
  const p = g.pedir();
  actual.obra = new Obra({ titulo: 'Otro', pagina: {} });
  assert.equal(await p, false);
  assert.deepEqual(notas.errores, [], 'el aviso de un libro cerrado no sale');
  assert.deepEqual(notas.sucia, []);
  assert.deepEqual(notas.programado, []);
});

console.log('«reintentar» de esta misma pestaña es «mas tarde», no un error');
await ok('escribirObra: sigue con la revision que da la base, hasta tres veces, y nunca devuelve un {reintentar} sin explicar', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  let n = 0;
  const r = await G.escribirObra(obra, async () => (++n < 3 ? { reintentar: true, rev: 10 + n } : { ok: true, rev: 20 }));
  assert.deepEqual(r, { ok: true, rev: 20 });
  assert.equal(n, 3);
  assert.equal(obra.rev, 12, 'cada vuelta se lleva la revision que dio la base');
  let m = 0;
  const siempre = await G.escribirObra(obra, async () => { m++; return { reintentar: true, rev: 99 }; });
  assert.deepEqual(siempre, { tarde: true });
  assert.equal(m, 1 + G.REINTENTOS_PROPIOS);
  assert.equal(obra.rev, 99);
});
await ok('si el guardado vuelve siempre con «reintentar»: libro sin guardar, otro intento en un momento y NINGUN aviso (al principio)', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  const { g, notas } = controlador(obra, { guardarObra: async () => ({ reintentar: true, rev: 7 }) });
  assert.equal(await g.pedir(), false);
  assert.deepEqual(notas.errores, [], 'no es un error');
  assert.deepEqual(notas.sucia, [true]);
  assert.deepEqual(notas.programado, [400]);
});
await ok('pero si nunca se arregla, tras varias veces seguidas SI se avisa, con su propia frase y no la generica', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  const { g, notas } = controlador(obra, { guardarObra: async () => ({ reintentar: true, rev: 7 }) });
  for (let i = 0; i < G.TARDES_MAX + 1; i++) await g.pedir();
  assert.deepEqual(notas.errores, ['guardarLibro']);
  assert.equal(notas.programado[notas.programado.length - 1], 5000, 'y se espera el tiempo largo');
  assert.ok(notas.programado.slice(0, G.TARDES_MAX).every((ms) => ms === 400));
});
await ok('un guardado que sale bien despues de un «mas tarde» empieza de cero', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  let n = 0;
  const { g, notas } = controlador(obra, { guardarObra: async () => (++n <= 4 + 4 ? { reintentar: true, rev: 7 } : { ok: true, rev: 8 }) });
  await g.pedir();
  await g.pedir();
  assert.equal(await g.pedir(), true);
  assert.equal(notas.sucia[notas.sucia.length - 1], false);
  assert.deepEqual(notas.errores, []);
  assert.equal(g.tardes, 0);
});

console.log('un fallo de verdad: se dice con su razon y el libro queda sin guardar');
await ok('claveDeFalla: la razon real; si falta, una frase propia (nunca undefined ni vacia)', () => {
  assert.equal(G.claveDeFalla('red'), 'red');
  assert.equal(G.claveDeFalla('permiso'), 'permiso');
  for (const v of [undefined, null, '', 0, {}, [], true, 7, () => 'x']) assert.equal(G.claveDeFalla(v), 'guardarLibro', String(typeof v));
  assert.match(PORTAL_TEXTOS.es.errores.guardarLibro, /^No pude guardar el diseño del libro\. Intenta otra vez\.$/);
});
await ok('error de red: libro sin guardar, aviso «red» y nuevo intento en 5 s', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  const { g, notas } = controlador(obra, { guardarObra: async () => ({ error: 'red' }) });
  assert.equal(await g.pedir(), false);
  assert.deepEqual(notas.errores, ['red']);
  assert.deepEqual(notas.sucia, [true]);
  assert.deepEqual(notas.programado, [5000]);
});
await ok('un error que se puede reintentar (base, sin clave): libro sin guardar, aviso con su razon (o la frase propia) y otro intento', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  for (const [respuesta, clave] of [[{ error: 'base' }, 'base'], [{}, 'guardarLibro'], [undefined, 'guardarLibro'], [null, 'guardarLibro'], [{ ok: false }, 'guardarLibro'], ['x', 'guardarLibro']]) {
    const { g, notas } = controlador(obra, { guardarObra: async () => respuesta });
    assert.equal(await g.pedir(), false);
    assert.deepEqual(notas.errores, [clave], JSON.stringify(respuesta));
    assert.deepEqual(notas.sucia, [true], 'sin guardar');
    assert.deepEqual(notas.programado, [5000], 'y se vuelve a intentar');
    assert.ok(!notas.errores.includes(undefined));
  }
});
await ok('un error PERMANENTE (permiso, noExiste, lleno): se dice con su razon pero no deja el libro «sin guardar» (no frena el PDF) ni se reintenta', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  assert.deepEqual([...G.PERMANENTES].sort(), ['lleno', 'noExiste', 'permiso']);
  for (const clave of ['permiso', 'noExiste', 'lleno']) {
    const { g, notas } = controlador(obra, { guardarObra: async () => ({ error: clave }) });
    assert.equal(await g.pedir(), false);
    assert.deepEqual(notas.errores, [clave]);
    assert.deepEqual(notas.sucia, [], 'no queda sin guardar');
    assert.deepEqual(notas.programado, [], 'y no se reintenta');
    /* Cada intento a mano lo vuelve a decir: es una razon que quien escribe tiene que ver */
    await g.pedir();
    assert.deepEqual(notas.errores, [clave, clave]);
  }
});
await ok('si la red lanza una excepcion no se rompe nada: es un fallo de red', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  const { g, notas } = controlador(obra, { guardarObra: async () => { throw new Error('socket'); } });
  assert.equal(await g.pedir(), false);
  assert.deepEqual(notas.errores, ['red']);
  assert.deepEqual(notas.sucia, [true]);
});
await ok('despues de un fallo, el siguiente guardado bueno deja el libro guardado', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  let n = 0;
  const { g, notas } = controlador(obra, { guardarObra: async () => (++n === 1 ? { error: 'red' } : { ok: true, rev: 2 }) });
  await g.pedir();
  assert.equal(await g.pedir(), true);
  assert.deepEqual(notas.sucia, [true, false]);
  assert.ok(notas.cancelado >= 2, 'cada guardado apaga el reintento que esperaba');
});
await ok('conflicto con otra pestaña: se avisa, no queda «sin guardar», y el Taller recarga el libro', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  const { g, notas } = controlador(obra, { guardarObra: async () => ({ error: 'conflicto', rev: 9 }) });
  assert.equal(await g.pedir(), false);
  assert.deepEqual(notas.errores, ['conflicto']);
  assert.deepEqual(notas.sucia, [false]);
  assert.equal(notas.conflictos, 1);
  assert.deepEqual(notas.programado, []);
});

console.log('la cola no se cuela: un pedido que llega justo al terminar uno');
await ok('serializar: pedir desde el «despues» de un guardado mientras otro espera NUNCA pone dos a la vez (la carrera de la revision)', async () => {
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    let corriendo = 0, maximo = 0, hechas = 0;
    const pedir = G.serializar(async () => { corriendo++; maximo = Math.max(maximo, corriendo); await dormir(vuelta % 3); corriendo--; return ++hechas; });
    const a = pedir();
    let c;
    const tarde = (async () => { await a; c = pedir(); })();
    const b = pedir();
    await Promise.all([a, b, tarde]);
    await c;
    assert.equal(maximo, 1, `vuelta ${vuelta}`);
    assert.equal(corriendo, 0);
    assert.ok(hechas >= 3 - 1 && hechas <= 3, `hechas ${hechas}`);
    assert.equal(pedir.ocupado, false);
  }
});
await ok('serializar: ocupado (en vuelo o esperando) y fin() (espera a que no quede nada)', async () => {
  const pedir = G.serializar(async () => { await dormir(20); return true; });
  assert.equal(pedir.ocupado, false);
  await pedir.fin();
  const a = pedir();
  assert.equal(pedir.ocupado, true, 'en vuelo');
  const b = pedir();
  let listo = false;
  const fin = pedir.fin().then(() => { listo = true; });
  await a;
  assert.equal(pedir.ocupado, true, 'el segundo espera o corre');
  assert.equal(listo, false);
  await b;
  await fin;
  assert.equal(pedir.ocupado, false);
  assert.equal(listo, true);
});
await ok('GuardadoDeObra: ocupado mientras viaja; fin() espera lo ultimo', async () => {
  const { repo, obra, red } = await libro(() => 25);
  const { g } = controlador(obra, red);
  assert.equal(g.ocupado, false);
  poner(obra, valor(1)); g.pedir();
  poner(obra, valor(2)); g.pedir();
  assert.equal(g.ocupado, true);
  await g.fin();
  assert.equal(g.ocupado, false);
  assert.equal(repo.obrasM.get(obra.id).pagina.renglones, valor(2), 'al volver fin(), lo ultimo ya esta en la base');
});

console.log('un guardado pedido para un libro nunca escribe otro');
await ok('un guardado en espera del libro A, con el libro B ya abierto, no escribe nada (cada libro tiene su cola)', async () => {
  const repo = new RepositorioTallerMemoria();
  const A = new Obra({ titulo: 'A', pagina: {} }), B = new Obra({ titulo: 'B', pagina: {} });
  A.id = (await repo.crearObra(A.aDatos())).id; B.id = (await repo.crearObra(B.aDatos())).id; A.rev = B.rev = 1;
  const escritos = [];
  const red = { guardarObra: async (d) => { escritos.push(d.id); await dormir(25); return repo.guardarObra(d, 'pestana-1'); } };
  const actual = { obra: A };
  const { g, notas } = controlador(A, red, { obra: () => (actual.obra === A ? A : null) });
  poner(A, valor(1)); const a = g.pedir();
  poner(A, valor(2)); const a2 = g.pedir();
  actual.obra = B;                                         // se abre el libro B mientras el de A viaja y otro espera
  assert.deepEqual([await a, await a2], [true, false], 'el que viajaba termino; el que esperaba ya no es de este libro');
  assert.deepEqual(escritos, [A.id], 'solo se escribio A, una vez');
  assert.equal(repo.obrasM.get(B.id).pagina.renglones, '', 'B intacto');
  assert.deepEqual(notas.errores, []);
});

console.log('reintentos: espera que crece, pausa con la ventana oculta, un solo aviso por tanda');
await ok('esperaDeReintento: base por 2 a la n, con tope de 60 s', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 20].map((n) => G.esperaDeReintento(5000, n)), [5000, 10000, 20000, 40000, 60000, 60000, 60000, 60000]);
  assert.equal(G.REINTENTO_MAX_MS, 60000);
});
await ok('sin red: 5, 10, 20, 40, 60, 60 s; el aviso sale UNA vez por tanda; al guardar bien se empieza de cero', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  let bien = false;
  const { g, notas } = controlador(obra, { guardarObra: async () => (bien ? { ok: true, rev: 2 } : { error: 'red' }) });
  for (let i = 0; i < 6; i++) { await g.pedir(); }
  assert.deepEqual(notas.programado, [5000, 10000, 20000, 40000, 60000, 60000]);
  assert.deepEqual(notas.errores, ['red'], 'un solo aviso en toda la tanda');
  bien = true;
  assert.equal(await g.pedir(), true);
  bien = false;
  await g.pedir();
  assert.equal(notas.programado[notas.programado.length - 1], 5000, 'tras un exito, otra vez 5 s');
  assert.deepEqual(notas.errores, ['red', 'red'], 'y la tanda nueva avisa de nuevo');
});
await ok('un «mas tarde» que no se arregla tambien crece y avisa una vez', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  const { g, notas } = controlador(obra, { guardarObra: async () => ({ reintentar: true, rev: 7 }) });
  for (let i = 0; i < G.TARDES_MAX + 4; i++) await g.pedir();
  assert.deepEqual(notas.programado.slice(0, G.TARDES_MAX), Array(G.TARDES_MAX).fill(400));
  assert.deepEqual(notas.programado.slice(G.TARDES_MAX), [5000, 10000, 20000, 40000]);
  assert.deepEqual(notas.errores, ['guardarLibro']);
});
await ok('con la ventana oculta el reintento espera; al volver a verse, reintenta', async () => {
  const obra = new Obra({ titulo: 'L', pagina: {} });
  let llamadas = 0;
  const { g, notas } = controlador(obra, { guardarObra: async () => { llamadas++; return { error: 'red' }; } });
  await g.pedir();
  assert.equal(llamadas, 1);
  notas.oculto = true;
  notas.accion();                                   // vence el reloj con la ventana oculta
  await dormir(5);
  assert.equal(llamadas, 1, 'oculta: no se intenta');
  g.visible();
  await dormir(5);
  assert.equal(llamadas, 2, 'visible: se intenta');
  g.visible();
  await dormir(5);
  assert.equal(llamadas, 2, 'y solo una vez');
  notas.oculto = false;
  notas.accion();
  await dormir(5);
  assert.equal(llamadas, 3, 'visible: el reloj reintenta directo');
});

console.log('los campos de Renglones esperan antes de guardar');
const { PanelRenglones } = await import('../src/scripts/portal/panel/dev/taller/PanelRenglones.js');
function panelFalso() {
  const escuchas = {}, campos = ['t1', 'pasaje', 'despues'].map((k) => ({ dataset: { rg: k }, value: '', placeholder: '', closest: (s) => (s === '[data-rg]' ? campos.find((c) => c.dataset.rg === k) : null) }));
  const volver = { escuchas: {}, addEventListener(t, f) { this.escuchas[t] = f; } };
  const panel = {
    querySelectorAll: () => campos,
    querySelector: (s) => (s === '[data-rg-volver]' ? volver : null),
    addEventListener: (t, f) => { escuchas[t] = f; },
    contains: (n) => !!n && (n === panel || campos.includes(n))
  };
  return { panel, campos, escuchas, volver };
}
function reloj() {
  let ahora = 0, id = 0; const cola = new Map();
  return {
    programar: (f, ms) => { cola.set(++id, { f, en: ahora + ms }); return id; },
    cancelar: (i) => { cola.delete(i); },
    pasar(ms) { ahora += ms; for (const [i, t] of [...cola]) if (t.en <= ahora) { cola.delete(i); t.f(); } },
    pendientes: () => cola.size
  };
}
const cambiar = (f, k, v) => { const c = f.campos.find((x) => x.dataset.rg === k); c.value = v; f.escuchas.change({ target: c }); };
await ok('varios clics seguidos en un campo: UN solo guardado, ~400 ms despues del ultimo, con el ultimo valor', () => {
  const f = panelFalso(), r = reloj(), guardados = [];
  new PanelRenglones(f.panel, { libro: () => null, alCambiar: (c) => guardados.push(c), programar: r.programar, cancelar: r.cancelar });
  for (const v of ['1.3', '1.35', '1.4', '1.45', '1.5']) { cambiar(f, 't1', v); r.pasar(100); }
  assert.deepEqual(guardados, [], 'aun esperando');
  r.pasar(299);
  assert.deepEqual(guardados, []);
  r.pasar(2);
  assert.deepEqual(guardados, [cadenaDeRenglones({ t1: 1.5 })]);
  assert.equal(r.pendientes(), 0);
});
await ok('dos campos distintos en la misma espera: un guardado con los dos', () => {
  const f = panelFalso(), r = reloj(), guardados = [];
  new PanelRenglones(f.panel, { libro: () => null, alCambiar: (c) => guardados.push(c), programar: r.programar, cancelar: r.cancelar });
  cambiar(f, 't1', '1.6'); r.pasar(50);
  cambiar(f, 'pasaje', '2'); r.pasar(500);
  assert.deepEqual(guardados, [cadenaDeRenglones({ t1: 1.6, pasaje: 2 })]);
});
await ok('salir del panel guarda al instante lo que esperaba; moverse entre sus campos, no', () => {
  const f = panelFalso(), r = reloj(), guardados = [];
  new PanelRenglones(f.panel, { libro: () => null, alCambiar: (c) => guardados.push(c), programar: r.programar, cancelar: r.cancelar });
  cambiar(f, 't1', '1.7');
  f.escuchas.focusout({ relatedTarget: f.campos[1] });
  assert.deepEqual(guardados, [], 'el foco sigue en el panel');
  f.escuchas.focusout({ relatedTarget: { fuera: true } });
  assert.deepEqual(guardados, [cadenaDeRenglones({ t1: 1.7 })]);
  r.pasar(1000);
  assert.equal(guardados.length, 1, 'y el reloj ya no guarda otra vez');
  f.escuchas.focusout({ relatedTarget: null });
  assert.equal(guardados.length, 1, 'sin nada esperando no guarda');
});
await ok('«Todo como siempre» guarda ya y borra lo que esperaba; repintar no pisa lo que se esta cambiando', () => {
  const f = panelFalso(), r = reloj(), guardados = [];
  const p = new PanelRenglones(f.panel, { libro: () => ({ renglones: '', cuerpo: { interlinea: 1.5, tamanoPt: 11 } }), alCambiar: (c) => guardados.push(c), programar: r.programar, cancelar: r.cancelar });
  cambiar(f, 't1', '1.9');
  p.pintar();
  assert.equal(f.campos[0].value, '1.9', 'lo escrito se queda mientras espera guardarse');
  f.volver.escuchas.click();
  assert.deepEqual(guardados, ['']);
  r.pasar(1000);
  assert.deepEqual(guardados, [''], 'lo que esperaba se descarto');
  p.pintar();
  assert.equal(f.campos[0].value, '', 'sin nada esperando, el panel dice lo que vale el libro');
});

await ok('PanelRenglones.pendiente: verdadero mientras algo espera guardarse (para que cerrar o ocultar la pestaña no lo pierda)', () => {
  const f = panelFalso(), r = reloj(), guardados = [];
  const p = new PanelRenglones(f.panel, { libro: () => null, alCambiar: (c) => guardados.push(c), programar: r.programar, cancelar: r.cancelar });
  assert.equal(p.pendiente, false);
  cambiar(f, 't1', '1.8');
  assert.equal(p.pendiente, true);
  p.vaciar();
  assert.equal(p.pendiente, false);
  assert.deepEqual(guardados, [cadenaDeRenglones({ t1: 1.8 })], 'vaciar guarda ya');
  cambiar(f, 'pasaje', '2');
  p.descartar();
  assert.equal(p.pendiente, false);
  r.pasar(1000);
  assert.equal(guardados.length, 1, 'descartar no guarda');
});

console.log('el cableado en el Taller');
await ok('Taller.js guarda por la cola (GuardarObra.js), con sus esperas, y el error ya no puede ser undefined', () => {
  const t = leer('src/scripts/portal/panel/dev/Taller.js');
  assert.match(t, /import \{ GuardadoDeObra \} from '\.\/taller\/GuardarObra\.js';/);
  const g = t.slice(t.indexOf('  guardarObra() {'), t.indexOf('  /* ---- Lo que entra de fuera ---- */'));
  assert.match(g, /new GuardadoDeObra\(/);
  assert.match(g, /\.pedir\(\)/);
  assert.ok(!/this\.error\(r\.error\)/.test(g), 'nada de error(r.error) a pelo');
  assert.match(g, /reintentoMs: REINTENTO_OBRA_MS/);
  assert.match(g, /this\.relojObra/);
  assert.match(t, /cambiarRenglones\(cadena\) \{[\s\S]*?this\.guardarObra\(\);[\s\S]*?this\.mesa\.repintarHojas\(\);/);
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(leer('src/scripts/portal/panel/dev/taller/GuardarObra.js')));
});
await ok('Taller.js: vaciarTodo y haySinGuardar cuentan lo que espera (la espera de los campos y el guardado en vuelo); cada libro tiene su cola', () => {
  const t = leer('src/scripts/portal/panel/dev/Taller.js');
  const trozo = (a, b) => t.slice(t.indexOf(a), t.indexOf(b));
  const tiene = (s, x, m) => assert.ok(s.includes(x), `${m}: falta «${x}»`);
  const v = trozo('  async vaciarTodo() {', '  alEstado(v, e) {');
  tiene(v, 'this.renglones.vaciar()', 'vaciarTodo guarda ya lo que esperaba');
  tiene(v, 'this.guardado.ocupado', 'y cuenta un guardado en vuelo');
  tiene(v, 'this.guardado.fin()', 'y espera el final de la cola');
  const hay = v.slice(v.indexOf('  haySinGuardar() {'));
  tiene(hay, 'this.renglones.pendiente', 'haySinGuardar cuenta la espera de los campos');
  tiene(hay, 'this.guardado.ocupado', 'y el guardado en vuelo');
  const c = trozo('  cerrarObra() {', '  /* ---- Guardar ---- */');
  tiene(c, 'this.guardado = null;', 'al cerrar, la cola se va con el libro');
  tiene(c, 'this.renglones.descartar()', 'y lo que esperaba');
  const r = trozo('  async recargarObra(obra) {', '  /* ---- Lo que entra de fuera ---- */');
  tiene(r, 'this.renglones.descartar()', 'al recargar el libro de la base, lo que esperaba se descarta');
  const g = trozo('  guardarObra() {', '  async recargarObra(obra) {');
  for (const x of ['this.guardado.para !== para', 'obra: () => (this.obra === para ? para : null)', 'oculto: () => document.hidden', 'visibilitychange', 'programar: (ms, accion)']) tiene(g, x, 'guardarObra');
});
await ok('el texto propio del fallo esta entre los errores del panel', () => {
  assert.equal(typeof PORTAL_TEXTOS.es.errores.guardarLibro, 'string');
});

console.log(`\n${bien} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
