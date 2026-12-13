/* LOS SONIDOS DE «¿QUIÉN HABLA?» (Web Audio). Cada persona tiene lo suyo y UNA nota de un mismo acorde (re mayor): la zarza es una llama que no
   consume, quieta y encendida (re); la cruz se planta en madera y el manto cae (fa sostenido); la paloma baja batiendo las alas (la). La Trinidad son las tres notas a la vez: un solo acorde.
   Lo llama site.js (tocarVoz) solo cuando alguien ACABA de elegirse, con el mismo contexto y el mismo volumen que las paginas del libro.
   Este modulo no sabe de botones: recibe el contexto, la salida y que suena, y devuelve como callarlo. */
const NOTA = { d: 293.66, j: 369.99, e: 440 };
/* Lo fuerte de cada uno sobre el volumen del libro (que va al 25 %), medido para que ninguno tape a los demas */
const FUERZA = { d: 3.5, j: 3.5, e: 5.6, dje: 3.5 };
/* Cuanto dura cada uno, con su eco: pasado ese rato se suelta todo */
export const DURA = { d: 4.6, j: 4.6, e: 4.4, dje: 6 };
const azar = (a, b) => a + Math.random() * (b - a);

/* El ruido y el eco se hacen una vez por contexto: son lo unico que cuesta */
const piezas = new WeakMap();
function piezasDe(c) {
  let p = piezas.get(c);
  if (p) return p;
  const sr = c.sampleRate, ruido = c.createBuffer(1, sr * 2, sr), r = ruido.getChannelData(0);
  for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
  const eco = c.createBuffer(2, Math.round(sr * 1.9), sr);
  for (let k = 0; k < 2; k++) {
    const x = eco.getChannelData(k);
    for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.2);
  }
  p = { ruido, eco };
  piezas.set(c, p);
  return p;
}

/* Las herramientas: un soplo (ruido filtrado), un tono y una voz calida (la nota y dos armonicas) */
function taller(c, salida) {
  const { ruido, eco } = piezasDe(c);
  const sala = c.createConvolver(), vuelta = c.createGain();
  sala.buffer = eco; vuelta.gain.value = .3; sala.connect(vuelta).connect(salida);
  const alEco = (n, cuanto) => { const s = c.createGain(); s.gain.value = cuanto; n.connect(s).connect(sala); };
  const env = (t, pico, sube, dura, lejos) => {
    const g = c.createGain();
    g.gain.setValueAtTime(.0001, t);
    g.gain.linearRampToValueAtTime(pico, t + sube);
    g.gain.exponentialRampToValueAtTime(.0001, t + dura);
    g.connect(salida);
    if (lejos) alEco(g, lejos);
    return g;
  };
  const soplo = (t, dura, { tipo = 'bandpass', f = 800, a = f, q = .8, pico = .3, sube = .02, lejos = 0 }) => {
    const s = c.createBufferSource(), x = c.createBiquadFilter();
    s.buffer = ruido; s.loop = true;
    x.type = tipo; x.Q.value = q;
    x.frequency.setValueAtTime(f, t);
    x.frequency.exponentialRampToValueAtTime(a, t + dura);
    s.connect(x).connect(env(t, pico, sube, dura, lejos));
    s.start(t, Math.random() * 1.2); s.stop(t + dura + .02);
  };
  const tono = (t, f, dura, { pico = .2, sube = .15, a = f, lejos = .5, temblor = 0 } = {}) => {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(f, t);
    if (a !== f) o.frequency.exponentialRampToValueAtTime(a, t + dura);
    if (temblor) {
      const l = c.createOscillator(), g = c.createGain();
      l.frequency.value = 4.6; g.gain.value = temblor;
      l.connect(g).connect(o.detune); l.start(t); l.stop(t + dura);
    }
    o.connect(env(t, pico, sube, dura, lejos));
    o.start(t); o.stop(t + dura + .02);
  };
  const voz = (t, f, dura, pico, sube) => {
    tono(t, f, dura, { pico, sube, temblor: 5 });
    tono(t, f * 2, dura * .85, { pico: pico * .32, sube: sube * 1.3 });
    tono(t, f * 3, dura * .6, { pico: pico * .1, sube: sube * 1.5 });
  };
  return { soplo, tono, voz };
}

const SONIDOS = {
  /* La zarza: nace de un soplo tibio y queda encendida, sin chasquidos, como un resplandor */
  d({ soplo, tono, voz }, t, v) {
    soplo(t, .9, { tipo: 'lowpass', f: 180, a: 620, pico: .8 * v, sube: .3, lejos: .3 });
    soplo(t + .5, 1.7, { tipo: 'lowpass', f: 480, a: 200, pico: .34 * v, sube: .4, lejos: .3 });
    voz(t + .15, NOTA.d, 2.5, .2 * v, .5);
    tono(t + .2, NOTA.d / 2, 2.4, { pico: .2 * v, sube: .5, temblor: 9 });
    tono(t + .55, NOTA.d * 4, 1.8, { pico: .025 * v, sube: .5, temblor: 12 });
  },
  /* La cruz: un golpe de madera, y el manto que cae y se acomoda */
  j({ soplo, tono, voz }, t, v) {
    tono(t, 196, .16, { pico: .42 * v, sube: .003, a: 120, lejos: .3 });
    soplo(t, .05, { f: 900, q: 3, pico: .4 * v, sube: .001, lejos: .2 });
    soplo(t + .38, .5, { f: 2600, a: 800, q: .6, pico: .22 * v, sube: .12 });
    soplo(t + .78, .42, { f: 1500, a: 600, q: .6, pico: .13 * v, sube: .14 });
    voz(t + .35, NOTA.j, 2.1, .18 * v, .3);
  },
  /* La paloma: baja batiendo las alas, cada vez mas despacio, y se posa */
  e({ soplo, voz }, t, v) {
    [0, .115, .235, .365, .51, .68, .88].forEach((x, i) => {
      const k = v * (1 - i * .085);
      soplo(t + x, .085, { f: 520, a: 1250, q: .9, pico: k, sube: .03, lejos: .1 });
      soplo(t + x + .055, .06, { f: 1900, a: 900, q: 1, pico: .22 * k, sube: .015 });
    });
    soplo(t + 1.02, .3, { f: 1500, a: 420, q: .6, pico: .1 * v, sube: .08, lejos: .2 });
    voz(t + .25, NOTA.e, 1.9, .11 * v, .4);
  },
  /* La Trinidad: cada una entra con lo suyo, y las tres notas se abren en un solo acorde que brilla */
  dje(T, t, v) {
    SONIDOS.d(T, t, .34 * v); SONIDOS.j(T, t + .16, .34 * v); SONIDOS.e(T, t + .32, .34 * v);
    [[0, NOTA.d], [.18, NOTA.j], [.36, NOTA.e]].forEach(([x, f]) => T.voz(t + x, f, 3.3 - x, .17 * v, .22));
    T.voz(t + .7, NOTA.d * 2, 2.6, .12 * v, .5);
    T.tono(t + .7, NOTA.d / 2, 2.6, { pico: .2 * v, sube: .5 });
    const alto = [1174.66, 1479.98, 1760, 2349.32, 2959.96];      // el mismo acorde, arriba: el destello
    for (let i = 0; i < 15; i++) T.tono(t + .62 + i * .075 + azar(0, .03), alto[i % 5], azar(.5, .95), { pico: azar(.018, .042) * v, sube: .004, lejos: .9 });
  }
};

/* Suena `cual` ('d', 'j', 'e' o 'dje') por `salida`. Devuelve la funcion que lo calla sin chasquido (llamarla de mas no hace nada). */
export function sonar(c, salida, cual) {
  if (!Object.hasOwn(SONIDOS, cual)) return () => {};
  const bus = c.createGain();
  bus.gain.value = FUERZA[cual];
  bus.connect(salida);
  let vivo = true;
  const soltar = () => { if (vivo) { vivo = false; bus.disconnect(); } };
  const fin = setTimeout(soltar, DURA[cual] * 1000);
  SONIDOS[cual](taller(c, bus), c.currentTime + .03, 1);
  return () => {
    if (!vivo) return;
    clearTimeout(fin);
    bus.gain.setTargetAtTime(0, c.currentTime, .03);
    setTimeout(soltar, 400);
  };
}
