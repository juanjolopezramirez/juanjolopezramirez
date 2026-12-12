/* CUANTO DE UNA CITA LO DICE JESUS (puro). Lo usa el filtro «Palabras de Jesús» del Índice (lector/indiceLector.js).

     jesusEnRef({ libro, cap, v1, v2, cap2? }) → { n, de }     n versiculos donde habla Jesus, de los `de` que tiene la cita

   `ref` es la de referencias.deCanonica: sin versiculo es el capitulo entero, y cap2 un tramo de varios. Un versiculo cuenta
   aunque Jesus hable solo en una parte (los mismos datos que pintan el rojo: biblia/jesus.js, biblia/rojo.js). */
import { esDeJesus } from './rojo.js';
import { versosDe } from './libros.js';

/* Por capitulo, cuantos versiculos de Jesus van hasta cada uno ([0, 0, 1, 2…]): se arma una vez, y una cita de muchos capitulos
   (un enlace puede pedir «Mateo 1-28», y un libro traer miles) es una resta por capitulo, no mil busquedas */
const sumas = new Map();
function sumaDe(libro, cap, total) {
  const k = libro + cap;
  let s = sumas.get(k);
  if (!s) {
    s = [0];
    for (let v = 1; v <= total; v++) s.push(s[v - 1] + (esDeJesus(libro, cap, v) ? 1 : 0));
    sumas.set(k, s);
  }
  return s;
}

export function jesusEnRef(ref) {
  const r = { n: 0, de: 0 };
  if (!ref || typeof ref !== 'object' || !Number.isInteger(ref.cap)) return r;
  const ultimo = Number.isInteger(ref.cap2) ? ref.cap2 : ref.cap;
  for (let cap = ref.cap; cap <= ultimo; cap++) {
    const total = versosDe(ref.libro, cap);
    if (!total) break;                      // un capitulo que no existe: no hay mas
    const a = cap === ref.cap && Number.isInteger(ref.v1) ? ref.v1 : 1;
    const b = cap === ultimo && Number.isInteger(ref.v2) ? Math.min(ref.v2, total) : total;
    if (a < 1 || b < a) continue;
    const s = sumaDe(ref.libro, cap, total);
    r.de += b - a + 1;
    r.n += s[b] - s[a - 1];
  }
  return r;
}
