/* PRUEBA: los sonidos de «¿Quién habla?» (src/scripts/lector/sonidosVoces.js), con un contexto de audio de mentira que apunta lo que se le pide.
     node tools/test-sonidos-voces.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sonar, DURA } from '../src/scripts/lector/sonidosVoces.js';

let bien = 0;
const ok = (m, f) => { f(); bien++; console.log('  ok ', m); };
const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* setTimeout de mentira: se guarda, y se corre cuando la prueba quiera */
let pendientes = new Map(), id = 0;
globalThis.setTimeout = (f, ms) => { pendientes.set(++id, { f, ms }); return id; };
globalThis.clearTimeout = (x) => pendientes.delete(x);
const correr = () => { const p = [...pendientes.values()]; pendientes = new Map(); p.forEach((x) => x.f()); };

function contexto() {
  const c = { currentTime: 10, sampleRate: 800, notas: [], ramas: [], fuentes: [], buses: 0 };
  const param = (nombre) => ({ value: 0, pide: [], ...Object.fromEntries(['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime'].map((k) => [k, function (v, t) { assert.ok(Number.isFinite(v) && Number.isFinite(t), nombre); if (k.startsWith('exp')) assert.ok(v > 0, 'una rampa exponencial no puede llegar a cero'); this.pide.push([k, v, t]); }])) });
  const nodo = (o) => ({ va: [], connect(x) { assert.ok(x); this.va.push(x); return x; }, disconnect() { this.suelto = true; this.va = []; }, ...o });
  const fuente = (o) => { const n = nodo({ ...o, start(t) { this.desde = t; }, stop(t) { this.hasta = t; } }); c.fuentes.push(n); return n; };
  Object.assign(c, {
    createGain: () => nodo({ gain: param('gain') }), createConvolver: () => nodo({}),
    createBiquadFilter: () => nodo({ frequency: param('f'), Q: param('q') }),
    createBuffer: (k, n) => { const d = Array.from({ length: k }, () => new Float32Array(n)); return { getChannelData: (i) => d[i] }; },
    createBufferSource: () => fuente({ tipo: 'ruido' }),
    createOscillator: () => fuente({ tipo: 'tono', frequency: param('f'), detune: param('d') })
  });
  return c;
}
const suena = (cual) => { const c = contexto(), salida = { va: [] }; salida.pone = null; const callar = sonar(c, salida, cual); return { c, callar }; };
const tonos = (c) => c.fuentes.filter((x) => x.tipo === 'tono' && x.frequency.pide.length).map((x) => x.frequency.pide[0][1]);

ok('cada persona tiene su nota, y la Trinidad las tres: un solo acorde de re mayor', () => {
  const nota = { d: 293.66, j: 369.99, e: 440 };
  for (const [v, f] of Object.entries(nota)) {
    const t = tonos(suena(v).c);
    assert.ok(t.includes(f), v);
    for (const [otra, g] of Object.entries(nota)) if (otra !== v) assert.ok(!t.includes(g), `${v} no canta la de ${otra}`);
  }
  const t = tonos(suena('dje').c);
  for (const f of Object.values(nota)) assert.ok(t.includes(f));
  /* Toda nota larga de la Trinidad es re, fa sostenido o la, en alguna octava (o su quinta armonica): nada desafina */
  const clase = (f) => ((Math.round(12 * Math.log2(f / 440)) % 12) + 12) % 12;
  const largas = suena('dje').c.fuentes.filter((x) => x.tipo === 'tono' && x.frequency.pide.length && x.hasta - x.desde > .45);
  assert.ok(largas.length > 20 && largas.every((x) => [0, 5, 9, 4, 7].includes(clase(x.frequency.pide[0][1]))));
});
ok('todo lo que suena se apaga, antes de soltar el bus', () => {
  for (const v of ['d', 'j', 'e', 'dje']) {
    const { c } = suena(v);
    assert.ok(c.fuentes.length > 3, v);
    for (const x of c.fuentes) assert.ok(x.hasta > x.desde && x.desde >= 10 && x.hasta <= 10 + DURA[v], `${v}: ${x.desde} a ${x.hasta}`);
  }
});
ok('callar baja sin chasquido y suelta; callar dos veces, o al terminar, no hace nada', () => {
  pendientes = new Map();
  const c = contexto(); let bus = null;
  const gana = c.createGain; c.createGain = () => { const g = gana(); bus ||= g; return g; };
  const callar = sonar(c, {}, 'j');
  assert.equal(pendientes.size, 1);
  callar();
  assert.deepEqual(bus.gain.pide.map((x) => x.slice(0, 2)), [['setTargetAtTime', 0]]);
  assert.ok(!bus.suelto); correr(); assert.ok(bus.suelto);
  callar(); assert.equal(bus.gain.pide.length, 1);
  assert.equal(pendientes.size, 0);
});
ok('lo que no existe no suena ni falla', () => {
  for (const x of ['', 'dj', 'toString', null, undefined]) { const { c, callar } = suena(x); assert.equal(c.fuentes.length, 0); callar(); }
});
ok('site.js: suena solo al elegir, con el sonido del libro puesto, y se calla al quitar, al apagar el sonido, al cerrar y al irse', () => {
  const site = leer('src/scripts/site.js');
  assert.equal(site.match(/\btocarVoz\(/g).length, 2, 'la funcion y una sola llamada');
  const toque = site.slice(site.indexOf('personas.forEach((b) => b.addEventListener'), site.indexOf('DESLIZAR LA LINEA'));
  assert.match(toque, /if \(si\) tocarVoz\(trino \? 'dje' : v\); else callarVoz\(\);/);
  const tocar = site.slice(site.indexOf('function tocarVoz'), site.indexOf('/* `heavy`: es carton.'));
  assert.ok(tocar.indexOf('if (!soundOn) return') < tocar.indexOf('audio()') && tocar.indexOf('c.resume()') < tocar.indexOf('.then('), 'apagado no crea audio, y se despierta dentro del toque');
  assert.ok(toque.indexOf('elegirEnCielo(') < toque.indexOf('tocarVoz('), 'primero se pinta, luego empieza su reloj');
  assert.match(site, /if \(!filtroCitas\.q\) callarVoz\(\);/, 'quitar el filtro lo calla');
  assert.match(tocar, /performance\.now\(\) - desde < 400/);
  assert.match(tocar, /if \(d\.hidden\) callarVoz\(\)/);
  assert.match(site, /else callarVoz\(\);\n  \};\n  soundBtns/);
  assert.match(site, /function closeFlip\(\) \{\n    fbGen\+\+;\n    callarVoz\(\);/);
  assert.ok(!/fetch|https?:/.test(leer('src/scripts/lector/sonidosVoces.js')), 'sin archivos ni direcciones');
});
console.log(`\n${bien} bien`);
