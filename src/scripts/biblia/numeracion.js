/* LA REINA-VALERA 1909 NUMERA DISTINTO UNOS POCOS CAPITULOS (puro). Su texto, el que muestra el sitio, cuenta como la Biblia hebrea en
   Job 39-40, Jonas 2, Oseas 12…; las listas de quien habla (trinidad.js, jesus.js) cuentan como las Biblias de hoy (la 1960, la WEB).
   Las otras tres Biblias del sitio (la WEB, La Biblia en Español Sencillo y la Nueva Biblia Viva) cuentan como las de hoy:
   numeraComoHoy(version) dice cual es cual.
   Aqui esta la equivalencia, hecha a mano con los dos textos delante (tools/test-consulta-voz.mjs la comprueba contra ellos).

     deHoy('rv1909', 'JOB', 40, 4) → [{ cap: 40, a: 9, b: 9 }]     Job 40:4 de la 1909 es Job 40:9 en las de hoy
     deHoy('web', 'JOB', 40, 4)    → [{ cap: 40, a: 4, b: 4 }]

   Cada fila: [desde, hasta, capitulo de hoy, versiculo de hoy de `desde`, ultimo?]. `ultimo`: el de la 1909 junta varios de hoy. Lo que no
   esta en la tabla es igual en las dos. */
import { versosEn } from './libros.js';

const RV1909 = Object.freeze({
  NUM: { 13: [[1, 1, 12, 16], [2, 32, 13, 1], [33, 33, 13, 32, 33]], 30: [[1, 1, 29, 40], [2, 15, 30, 1], [16, 16, 30, 15, 16]] },
  '1SA': { 24: [[1, 1, 23, 29], [2, 21, 24, 1], [22, 22, 24, 21, 22]] },
  '2SA': { 20: [[25, 25, 20, 25, 26]] },
  '2CH': { 33: [[10, 10, 33, 10, 11], [11, 24, 33, 12]] },
  JOB: { 35: [[15, 15, 35, 15, 16]], 39: [[1, 3, 38, 39], [4, 29, 39, 1], [30, 30, 39, 27, 30], [30, 30, 40, 1, 5]], 40: [[1, 19, 40, 6]] },
  HOS: { 12: [[1, 1, 11, 12], [2, 13, 12, 1], [14, 14, 12, 13, 14]] },
  JON: { 2: [[1, 1, 1, 17], [2, 9, 2, 1], [10, 10, 2, 9, 10]] },
  ACT: { 19: [[40, 40, 19, 40, 41]] },
  '2CO': { 13: [[12, 12, 13, 12, 13], [13, 13, 13, 14]] }
});
const propio = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);

/* ¿Esta version numera como las Biblias de hoy (los numeros de las listas de quien habla)? Todas menos la Reina-Valera 1909. */
export const numeraComoHoy = (version) => version !== 'rv1909';

/* Un numero que la 1909 no tiene (Jonas 1:17) solo puede ser de otra Biblia: se lee como las de hoy */
export function deHoy(version, libro, cap, v) {
  const filas = !numeraComoHoy(version) && v <= versosEn(libro, cap, version) ? propio(propio(RV1909, libro), cap) : null;
  const suyas = (filas || []).filter(([a, b]) => v >= a && v <= b);
  return suyas.length ? suyas.map(([a, b, c, n, fin]) => ({ cap: c, a: n + v - a, b: fin && v === b ? fin : n + v - a })) : [{ cap, a: v, b: v }];
}
/* Con que numeros se lee una cita entera: si pide un versiculo que la 1909 no tiene (Job 40:15-22), toda venia con los de hoy; no se mezclan */
export function numeracionDe(ref, version) {
  const sobra = (cap, v) => Number.isInteger(v) && v > versosEn(ref.libro, cap, version);
  return !numeraComoHoy(version) && (sobra(ref.cap, ref.v1) || sobra(ref.cap2 ?? ref.cap, ref.v2)) ? 'web' : version;
}

/* Los capitulos de esa tabla: [['JOB', 40]…] (para las pruebas) */
export const CAPITULOS_RV1909 = Object.freeze(Object.entries(RV1909).flatMap(([l, c]) => Object.keys(c).map((k) => Object.freeze([l, Number(k)]))));
