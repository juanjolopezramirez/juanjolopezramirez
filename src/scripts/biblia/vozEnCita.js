/* QUIEN HABLA EN UNA CITA (puro). Lo usa el filtro «¿Quién habla?» del Índice (lector/indiceLector.js).

     vozEnRef({ libro, cap, v1, v2, cap2? }, 'dje') → { n, de }     n versiculos donde habla alguna de esas voces, de los `de` de la cita

   Las voces son letras: d Dios, j Jesus, e el Espiritu Santo; varias se suman, y un versiculo donde hablan dos cuenta una vez.
   `ref` es la de referencias.deCanonica: sin versiculo es el capitulo entero, y cap2 un tramo de varios. Un versiculo cuenta aunque
   solo hable en una parte. Los de Jesus son los mismos que pintan el rojo (biblia/jesus.js); los otros dos, biblia/trinidad.js. */
import { esDeJesus } from './rojo.js';
import { versosDe } from './libros.js';
import { DIOS, ESPIRITU } from './trinidad.js';

export const VOCES = 'dje';
/* Solo letras que son voces, una vez cada una y siempre en el mismo orden: 'jd' → 'dj' */
export const vocesLimpias = (q) => (typeof q === 'string' ? [...VOCES].filter((x) => q.includes(x)).join('') : '');

const propio = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const enLista = (tabla, libro, cap, v) => {
  const t = propio(propio(tabla, libro), cap);
  return !!t && t.split(',').some((x) => { const [a, b = a] = x.split('-').map(Number); return v >= a && v <= b; });
};
const HABLA = { d: (l, c, v) => enLista(DIOS, l, c, v), j: esDeJesus, e: (l, c, v) => enLista(ESPIRITU, l, c, v) };

/* Por capitulo, cuantos versiculos suyos van hasta cada uno ([0, 0, 1, 2…]): se arma una vez, y una cita de muchos capitulos
   (un enlace puede pedir «Mateo 1-28», y un libro traer miles) es una resta por capitulo, no mil busquedas */
const sumas = new Map();
function sumaDe(q, libro, cap, total) {
  const k = q + libro + cap;
  let s = sumas.get(k);
  if (!s) {
    s = [0];
    for (let v = 1; v <= total; v++) s.push(s[v - 1] + ([...q].some((x) => HABLA[x](libro, cap, v)) ? 1 : 0));
    sumas.set(k, s);
  }
  return s;
}

export function vozEnRef(ref, voces) {
  const r = { n: 0, de: 0 }, q = vocesLimpias(voces);
  if (!q || !ref || typeof ref !== 'object' || !Number.isInteger(ref.cap)) return r;
  const ultimo = Number.isInteger(ref.cap2) ? ref.cap2 : ref.cap;
  for (let cap = ref.cap; cap <= ultimo; cap++) {
    const total = versosDe(ref.libro, cap);
    if (!total) break;                      // un capitulo que no existe: no hay mas
    const a = cap === ref.cap && Number.isInteger(ref.v1) ? ref.v1 : 1;
    const b = cap === ultimo && Number.isInteger(ref.v2) ? Math.min(ref.v2, total) : total;
    if (a < 1 || b < a) continue;
    const s = sumaDe(q, ref.libro, cap, total);
    r.de += b - a + 1;
    r.n += s[b] - s[a - 1];
  }
  return r;
}
