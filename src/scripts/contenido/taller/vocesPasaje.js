/* QUIEN HABLA, MARCADO A MANO DENTRO DE UN «PASAJE BÍBLICO» (tipos/pasaje.js). El texto de un pasaje es una sola pieza, sin marcas del
   editor: aqui las voces son tramos sobre sus letras, `voces: [[desde, hasta, letra], …]`, en orden y sin pisarse.

     letra    d, j, e (voces.js → VOCES_A_MANO) o n: «nadie», para quitar el rojo que la Biblia pone solo (biblia/rojo.js)
     manda    lo puesto a mano; donde no hay nada a mano, el rojo automatico de Jesus

   Las posiciones son las del texto YA LIMPIO (limpiarPasaje): el que se dibuja. Puro: sin DOM. */
import { VOCES_A_MANO } from './voces.js';

export const TEXTO_MAX = 1200;
export const VOCES_MAX = 80;
export const NADIE = 'n';
const LETRAS = new Set([...VOCES_A_MANO.map((v) => v.letra), NADIE]);

/* La misma limpieza del texto del libro (TextoLibro.js, sin importarlo: el importa a pasaje.js): se van los
   controles y lo que da la vuelta al texto, y se quedan las marcas invisibles que el hebreo necesita */
const rango = (a, b) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`;
const QUITAR = new RegExp(`[${rango(0, 8)}${rango(11, 31)}${String.fromCharCode(127)}${rango(0x202a, 0x202e)}${rango(0x2066, 0x2069)}${String.fromCharCode(0xfeff)}]`, 'g');
const sinControles = (v) => v.replace(/\r\n?/g, '\n').replace(QUITAR, '');
export const limpiarPasaje = (v, max = TEXTO_MAX) => (typeof v === 'string' ? sinControles(v).trim().slice(0, max) : '');

/* De una posicion en lo escrito (el campo del panel) a la misma letra en el texto limpio */
export function posicionLimpia(crudo, p) {
  const todo = typeof crudo === 'string' ? crudo : '', antes = sinControles(todo.slice(0, Math.max(0, p))), limpio = limpiarPasaje(todo);
  const sobra = sinControles(todo).length - sinControles(todo).trimStart().length;
  return Math.min(limpio.length, Math.max(0, antes.length - sobra));
}

/* Nunca se corta una letra de dos piezas (un emoji, un signo raro) por la mitad */
const entero = (texto, i) => (i > 0 && i < texto.length && /[\uD800-\uDBFF]/.test(texto[i - 1]) && /[\uDC00-\uDFFF]/.test(texto[i]) ? i + 1 : i);

/* Letra por letra ('' = nada) y al reves */
function porLetra(voces, largo) {
  const s = new Array(largo).fill('');
  for (const [a, b, l] of voces) s.fill(l, a, b);
  return s;
}
function enTramos(letras) {
  const salida = [];
  letras.forEach((l, i) => {
    if (!l) return;
    const u = salida[salida.length - 1];
    if (u && u[1] === i && u[2] === l) u[1] = i + 1; else salida.push([i, i + 1, l]);
  });
  return salida.slice(0, VOCES_MAX);
}

/* Los tramos limpios de un pasaje, o [] . `texto`: el limpio. Lo que llega puede venir de cualquier parte: se lee, nunca se confia. */
export function vocesDePasaje(v, texto) {
  if (!Array.isArray(v) || !texto) return [];
  const buenos = [];
  for (const x of v.slice(0, VOCES_MAX)) {
    if (!Array.isArray(x) || !Number.isInteger(x[0]) || !Number.isInteger(x[1]) || !LETRAS.has(x[2])) continue;
    const a = entero(texto, Math.max(0, x[0])), b = entero(texto, Math.min(texto.length, x[1]));
    if (a < b) buenos.push([a, b, x[2]]);
  }
  return buenos.length ? enTramos(porLetra(buenos, texto.length)) : [];
}

/* Quien dice cada trozo: [{ t, voz }], con voz 'd', 'j', 'e' o ''. `rojo`: lo automatico (rojoDePasaje → [{ t, rojo }] o null). */
function quienDice(texto, voces, rojo) {
  const auto = [];
  for (const x of rojo || []) for (let i = 0; i < x.t.length; i++) auto.push(x.rojo ? 'j' : '');
  const mano = porLetra(voces, texto.length);
  return { auto, voz: mano.map((l, i) => (l === NADIE ? '' : l || auto[i] || '')), mano };
}
export function trozosDePasaje(texto, voces, rojo) {
  const { voz } = quienDice(texto, voces, rojo), salida = [];
  voz.forEach((l, i) => {
    const u = salida[salida.length - 1];
    if (u && u.voz === l) u.t += texto[i]; else salida.push({ t: texto[i], voz: l });
  });
  return salida;
}

/* Quien dice TODO lo elegido (sin contar espacios), o '' si nadie o si son varios */
export function vozDeTramo(texto, voces, rojo, a, b) {
  const { voz } = quienDice(texto, voces, rojo), cuales = new Set();
  for (let i = a; i < b; i++) if (/\S/.test(texto[i])) cuales.add(voz[i]);
  return cuales.size === 1 ? [...cuales][0] : '';
}

/* Pone una voz en lo elegido; si ya la dice toda, la quita (y donde el rojo era automatico, queda «nadie») */
export function alternarEnPasaje(texto, voces, rojo, a, b, letra) {
  const desde = entero(texto, Math.max(0, a)), hasta = entero(texto, Math.min(texto.length, b));
  if (desde >= hasta || !LETRAS.has(letra) || letra === NADIE) return voces;
  const { auto, mano } = quienDice(texto, voces, rojo), quitar = vozDeTramo(texto, voces, rojo, desde, hasta) === letra;
  for (let i = desde; i < hasta; i++) mano[i] = !quitar ? letra : auto[i] ? NADIE : '';
  return enTramos(mano);
}

/* El texto cambio: cada tramo sigue en sus palabras. Lo que hay antes y despues del cambio no se toca; lo escrito en medio de un tramo
   entra en el; lo borrado se va. Si se cambio un pedazo grande (o todo) y las mismas palabras de un tramo vuelven a salir ahi, enteras, siguen
   siendo de quien eran. */
const LETRA_O_CIFRA = /[\p{L}\p{N}]/u;
/* Donde salen unas palabras, enteras: nunca un pedazo de otra («luz» no es «luzbel») */
function enteras(texto, palabras) {
  const salida = [], pegada = (i) => i > 0 && i < texto.length && LETRA_O_CIFRA.test(texto[i - 1]) && LETRA_O_CIFRA.test(texto[i]);
  for (let p = texto.indexOf(palabras); p >= 0; p = texto.indexOf(palabras, p + 1)) if (!pegada(p) && !pegada(p + palabras.length)) salida.push(p);
  return salida;
}
/* Si se repiten, la misma es la que tiene lo mismo alrededor: cuantas letras iguales antes y despues (20 de cada lado, como mucho) */
function parecido(a, pa, b, pb, largo) {
  let n = 0, m = 0;
  while (n < 20 && pa - n > 0 && pb - n > 0 && a[pa - n - 1] === b[pb - n - 1]) n++;
  while (m < 20 && pa + largo + m < a.length && pb + largo + m < b.length && a[pa + largo + m] === b[pb + largo + m]) m++;
  return n + m;
}
export function moverVoces(voces, antes, despues) {
  if (!voces.length || antes === despues) return voces;
  const tope = Math.min(antes.length, despues.length);
  let ini = 0, fin = 0;
  while (ini < tope && antes[ini] === despues[ini]) ini++;
  while (fin < tope - ini && antes[antes.length - 1 - fin] === despues[despues.length - 1 - fin]) fin++;
  const viejas = porLetra(voces, antes.length), cola = antes.length - fin;
  const dentro = ini > 0 && cola < antes.length && viejas[ini - 1] === viejas[cola] ? viejas[cola] : '';
  const medio = new Array(despues.length - fin - ini).fill(dentro);
  const nuevas = [...viejas.slice(0, ini), ...medio, ...viejas.slice(cola)];
  let desde = 0;
  for (const [a, b, l] of voces) {
    if (b <= ini || a >= cola) continue;
    const palabras = antes.slice(a, b).trim(), hasta = despues.length - fin + Math.max(0, b - cola);
    if (!LETRA_O_CIFRA.test(palabras)) continue;
    /* Lo que quedo del tramo a un lado y otro del cambio; un punto suelto que coincidio no es suyo */
    const d = despues.length - antes.length, restos = [[a, Math.min(b, ini)], [Math.max(a, cola) + d, b + d]].filter(([x, y]) => x < y);
    const borrar = (cuales) => cuales.forEach(([x, y]) => nuevas.fill('', x, y));
    borrar(restos.filter(([x, y]) => !LETRA_O_CIFRA.test(despues.slice(x, y)) && !dentro));
    const salio = a + antes.slice(a, b).indexOf(palabras), orden = enteras(antes, palabras).indexOf(salio);
    const sitios = enteras(despues, palabras).map((p, k) => ({ p, puntos: parecido(antes, salio, despues, p, palabras.length), lejos: Math.abs(k - orden) }))
      .filter(({ p }) => p >= Math.max(desde, Math.min(a, ini)) && p + palabras.length <= hasta)
      .sort((x, y) => y.puntos - x.puntos || x.lejos - y.lejos || x.p - y.p);
    if (!sitios.length) continue;
    borrar(restos);
    if (dentro) nuevas.fill('', Math.max(desde, ini), despues.length - fin);
    desde = sitios[0].p + palabras.length;
    nuevas.fill(l, sitios[0].p, desde);
  }
  return vocesDePasaje(enTramos(nuevas), despues);
}

/* Lo pegado ya traia sus voces: `plano` es el texto que entra y `trozos` sus pedazos en orden ([{ t, letra }], '' = nadie). Da los tramos sobre `plano`. */
export function tramosPegados(plano, trozos) {
  const salida = [];
  let i = 0;
  for (const { t, letra } of trozos) {
    const p = t ? plano.indexOf(t, i) : -1;
    if (p < 0) continue;
    i = p + t.length;
    if (LETRAS.has(letra)) salida.push([p, i, letra]);
  }
  return salida;
}
/* Pone unos tramos encima de los que hay */
export function ponerVoces(voces, tramos, texto) {
  const s = porLetra(voces, texto.length);
  for (const [a, b, l] of tramos) s.fill(l, Math.max(0, a), Math.max(0, b));
  return vocesDePasaje(enTramos(s), texto);
}

/* Las voces puestas a mano en los datos de un pasaje ('d', 'je'…, en el orden de siempre): van en el enlace de su referencia, para el
   filtro «¿Quién habla?» del lector, como las de una cita del texto (notasLibro.citasConVoz) */
export function letrasDePasaje(attrs) {
  const o = attrs && typeof attrs === 'object' ? attrs : {};
  const v = vocesDePasaje(o.voces, limpiarPasaje(o.texto));
  return VOCES_A_MANO.map((x) => x.letra).filter((l) => v.some((x) => x[2] === l)).join('');
}
