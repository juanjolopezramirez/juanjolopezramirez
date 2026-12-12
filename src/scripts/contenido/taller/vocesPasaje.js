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
   entra en el; lo borrado se va. */
export function moverVoces(voces, antes, despues) {
  if (!voces.length || antes === despues) return voces;
  const tope = Math.min(antes.length, despues.length);
  let ini = 0, fin = 0;
  while (ini < tope && antes[ini] === despues[ini]) ini++;
  while (fin < tope - ini && antes[antes.length - 1 - fin] === despues[despues.length - 1 - fin]) fin++;
  const viejas = porLetra(voces, antes.length), cola = antes.length - fin;
  const dentro = ini > 0 && cola < antes.length && viejas[ini - 1] === viejas[cola] ? viejas[cola] : '';
  const medio = new Array(despues.length - fin - ini).fill(dentro);
  return vocesDePasaje(enTramos([...viejas.slice(0, ini), ...medio, ...viejas.slice(cola)]), despues);
}

/* Las voces puestas a mano en los datos de un pasaje ('d', 'je'…, en el orden de siempre): van en el enlace de su referencia, para el
   filtro «¿Quién habla?» del lector, como las de una cita del texto (notasLibro.citasConVoz) */
export function letrasDePasaje(attrs) {
  const o = attrs && typeof attrs === 'object' ? attrs : {};
  const v = vocesDePasaje(o.voces, limpiarPasaje(o.texto));
  return VOCES_A_MANO.map((x) => x.letra).filter((l) => v.some((x) => x[2] === l)).join('');
}
