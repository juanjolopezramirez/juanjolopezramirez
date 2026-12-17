/* ¿QUIEN HABLA EN ESTE VERSICULO? La consulta del comprobador del Taller (panel/dev/taller/ConsultaVoz.js). Puro: entra lo escrito, salen datos.

     consultar('Éxodo 3:14', 'es') →
       { estado: 'ok', r: 'EXO.3.14', nombre: 'Éxodo 3:14', de: 1, otra: null,
         voces: { d: { n: 1, parte: 0 }, j: …, e: … },          en cuantos versiculos habla cada uno, y en cuantos solo una parte (Jesus)
         versos: [{ cap, v, voces: 'd', parte, citado, fuentes, duda }], dudas: 'd' }

   estado   'vacia' | 'mala' (no se entiende, son varias o no existe) | 'larga' (mas de VERSOS_MAX) | 'ok'
   parte    Jesus dice solo una parte (se sabe cual cuando el texto lo deja ver: biblia/rojo.js). De Dios y del Espiritu se sabe el
            versiculo, no las palabras: eso lo dice quien lo pinta
   citado   otro repite lo que dijo Dios ('d', con sus `fuentes`) o Jesus ('j')
   duda     las voces que unos oyen ahi y otros no. Nunca se suma a `voces`
   otra     la Reina-Valera 1909 numera distinto ese capitulo: { nombre } como se llama ese texto en las Biblias de hoy, y `voces`, quien
            habla ahi si lo escrito ya venia con los numeros de hoy ('' = nadie). null cuando las dos cuentan igual

   Nunca dice «no es palabra de Dios»: dice quien habla, segun nuestras listas. */
import { canonica, leerReferencias, rotulo } from './referencias.js';
import { versosDe, versosEn } from './libros.js';
import { FRASES_WEB } from './jesus.js';
import { palabrasWeb } from './rojo.js';
import { VOCES, enListaDe, vocesEn } from './vozEnCita.js';
import { deHoy, numeraComoHoy, numeracionDe } from './numeracion.js';
import { CITADO, DUDOSO } from './trinidadNotas.js';

export const VERSOS_MAX = 200;
const propio = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const en = (tramos, v) => tramos.split(',').some((x) => { const [a, b = a] = x.split('-').map(Number); return v >= a && v <= b; });

/* Todo lo de un versiculo: cada numero de la 1909 puede ser uno o varios de hoy */
function delVerso(libro, cap, v, version) {
  const voces = vocesEn(libro, cap, v, version), hoy = deHoy(version, libro, cap, v).flatMap((r) => Array.from({ length: r.b - r.a + 1 }, (_, i) => [r.cap, r.a + i]));
  const citas = hoy.flatMap(([c, n]) => (propio(propio(CITADO, libro), c) || []).filter(([vs]) => en(vs, n)));
  const frases = hoy.map(([c, n]) => propio(propio(propio(FRASES_WEB, libro), c), n)).filter(Boolean);
  return {
    cap, v, voces,
    parte: voces.includes('j') && (hoy.length > 1 || hoy.some(([c, n]) => !!palabrasWeb(libro, c, n))),
    citado: (citas.length ? 'd' : '') + (voces.includes('j') && frases.some((f) => f[3] === 1) ? 'j' : ''),
    fuentes: [...new Set(citas.flatMap(([, f]) => f))],
    duda: [...VOCES].filter((x) => !voces.includes(x) && hoy.some(([c, n]) => enListaDe(DUDOSO[x], libro, c, n))).join('')
  };
}

export function consultar(escrito, idioma) {
  const texto = typeof escrito === 'string' ? escrito.trim().slice(0, 200) : '';
  if (!texto) return { estado: 'vacia' };
  const lengua = idioma === 'en' ? 'en' : 'es', refs = leerReferencias(texto, { idioma: lengua }), r = refs.length === 1 ? canonica(refs[0]) : null;
  if (!r) return { estado: 'mala' };
  const ref = refs[0], version = numeracionDe(ref, lengua === 'en' ? 'web' : 'rv1909'), ultimo = ref.cap2 ?? ref.cap, versos = [];
  for (let cap = ref.cap; cap <= ultimo; cap++) {
    /* Un capitulo entero termina donde termina en ESTA Biblia; un numero pedido se respeta aunque solo exista en las de hoy */
    const total = Number.isInteger(ref.v2) && cap === ultimo ? Math.min(ref.v2, versosDe(ref.libro, cap)) : numeraComoHoy(version) ? versosDe(ref.libro, cap) : versosEn(ref.libro, cap, version);
    for (let v = cap === ref.cap && Number.isInteger(ref.v1) ? ref.v1 : 1; v <= total; v++) {
      if (versos.length >= VERSOS_MAX) return { estado: 'larga', r, nombre: rotulo(ref, lengua) };
      versos.push(delVerso(ref.libro, cap, v, version));
    }
  }
  if (!versos.length) return { estado: 'mala' };
  const voces = Object.fromEntries([...VOCES].map((x) => { const suyos = versos.filter((y) => y.voces.includes(x)); return [x, { n: suyos.length, parte: x === 'j' ? suyos.filter((y) => y.parte).length : 0 }]; }));
  return { estado: 'ok', r, nombre: rotulo(ref, lengua), de: versos.length, voces, versos, dudas: [...VOCES].filter((x) => versos.some((y) => y.duda.includes(x))).join(''), otra: enLasDeHoy(ref, versos, version, lengua) };
}

/* Solo si el texto que se muestra tiene otros numeros en las Biblias de hoy. Un capitulo entero no confunde: es el mismo nombre. */
function enLasDeHoy(ref, versos, version, lengua) {
  if (numeraComoHoy(version) || !Number.isInteger(ref.v1)) return null;
  const puntas = (x) => deHoy(version, ref.libro, x.cap, x.v);
  /* Basta con que UNO cambie: en 2 Corintios 13:11-13 el primero es igual y el ultimo no */
  if (versos.every((x) => { const p = puntas(x); return p.length === 1 && p[0].cap === x.cap && p[0].a === x.v && p[0].b === x.v; })) return null;
  const a = puntas(versos[0])[0], fin = puntas(versos[versos.length - 1]), b = fin[fin.length - 1];
  const hoy = { libro: ref.libro, cap: a.cap, v1: a.a, v2: b.b, ...(b.cap !== a.cap ? { cap2: b.cap } : {}) };
  return { nombre: rotulo(hoy, lengua), voces: [...VOCES].filter((x) => versos.some((y) => vocesEn(ref.libro, y.cap, y.v, 'web').includes(x))).join('') };
}
