/* LAS PALABRAS DE JESUS EN ROJO (puro: entra el texto de un versiculo, salen sus trozos; quien pinta usa textContent).

     tramosDeJesus(texto, { version, libro, cap, v }) → null | [{ t, rojo }]

   Los datos (biblia/jesus.js) salen de la World English Bible de eBible.org, que marca lo que dice Jesus. El texto de la Biblia
   nunca se cambia: el rojo va APARTE, por versiculo y, en la WEB, por palabra (su nombre exige no tocar el texto).
     - World English Bible: palabra por palabra (PALABRAS_WEB), o el versiculo entero.
     - Reina-Valera 1909 (no trae marcas): el versiculo entero; si en la WEB Jesus habla a medias, desde los dos puntos que lo
       anuncian («Respondió Jesús, y díjole: ¿Tú eres…?») hasta donde vuelven a hablar otros, contando frases como en la WEB
       (FRASES_WEB). Si no se sabe donde empieza o termina, nada. En un capitulo que las dos versiones numeran distinto
       (versos.js, MENOS) tampoco: el versiculo podria ser otro.
   null = nada en rojo. */
import { FRASES_WEB, JESUS, PALABRAS_WEB } from './jesus.js';
import { MENOS } from './versos.js';

/* '3-5,9' → ¿esta 4? ; '6-' llega hasta el final */
function enTramos(lista, x) {
  if (typeof lista !== 'string' || !Number.isInteger(x)) return false;
  for (const t of lista.split(',')) {
    const m = /^(\d+)(?:-(\d*))?$/.exec(t);
    if (!m) continue;
    const a = Number(m[1]), b = m[2] === undefined ? a : m[2] === '' ? Infinity : Number(m[2]);
    if (x >= a && x <= b) return true;
  }
  return false;
}
const propio = (o, k) => (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

/* ¿Dice Jesus algo en ese versiculo (en la numeracion de la WEB)? */
export function esDeJesus(libro, cap, v) {
  return enTramos(propio(propio(JESUS, libro), cap), v);
}
/* Las palabras de Jesus en ese versiculo de la WEB ('4-', '1-12,20-'…), o '' si son todas */
export const palabrasWeb = (libro, cap, v) => propio(propio(propio(PALABRAS_WEB, libro), cap), v) || '';

const otraNumeracion = (libro, cap) => Object.values(MENOS).some((m) => propio(propio(m, libro), cap) !== undefined);

export function tramosDeJesus(texto, { version, libro, cap, v } = {}) {
  if (typeof texto !== 'string' || !texto || !esDeJesus(libro, cap, v)) return null;
  const partes = palabrasWeb(libro, cap, v);
  if (version === 'web') {
    if (!partes) return [{ t: texto, rojo: true }];
    /* Palabra por palabra (separadas por un espacio, como las conto el generador); los vecinos del mismo color van juntos */
    const salida = [];
    texto.split(' ').forEach((w, i) => {
      const rojo = enTramos(partes, i + 1), t = (i ? ' ' : '') + w, ultimo = salida[salida.length - 1];
      if (ultimo && ultimo.rojo === rojo) ultimo.t += t; else salida.push({ t, rojo });
    });
    return salida;
  }
  if (version !== 'rv1909' || otraNumeracion(libro, cap)) return null;
  if (!partes) return [{ t: texto, rojo: true }];
  /* Jesus habla a medias. Como esta puesto en la WEB: [frases de otros antes, frases suyas, frases despues (-1: hasta el
     final), 1 si otro lo cita]. Cuando algo no cuadra, no se pinta: mejor quedarse corto que pintar a otro. */
  const f = propio(propio(propio(FRASES_WEB, libro), cap), v) || [0, 0, -1, 0];
  if (!Array.isArray(f) || f.length !== 4 || !f.every(Number.isInteger)) return null;
  const [antes, suyas, despues, cita] = f;
  const puntos = [...texto.matchAll(/[.?!]+/g)];
  const tras = (m) => m.index + m[0].length;
  /* Empieza en los dos puntos que lo anuncian («…y díjole: ¿Tú eres…?»), despues de lo que dijeron otros («Pedro le dice: De
     los extraños. Jesús le dijo: …»). Si otro lo esta citando, en los ultimos antes de cerrar la frase («¿Quién es el que te
     dijo: Toma tu lecho y anda?»). */
  let ini = 0;
  if (!enTramos(partes, 1)) {
    if (antes < 0 || antes > puntos.length) return null;
    const desde = antes ? tras(puntos[antes - 1]) : 0, hasta = antes < puntos.length ? puntos[antes].index : texto.length;
    const i = cita ? texto.lastIndexOf(': ', hasta) : texto.indexOf(': ', desde);
    if (i < desde || i >= hasta) return null;
    ini = i + 1;
  }
  /* Termina donde al versiculo le quedan las mismas frases que en la WEB (las de otros: «Y luego su lepra fué limpiada.»): se
     cuenta desde el final porque lo de Jesus no siempre se parte igual («I want to. Be made clean.» / «Quiero; sé limpio.»).
     Si su parte en rojo tuviera aqui MAS frases que alli, el corte cayo mal: nada. */
  let fin = texto.length;
  if (despues >= 0) {
    if (despues < 1) return null;
    const q = puntos[puntos.length - despues - 1];
    if (!q || q.index < ini) return null;
    fin = tras(q);
    if ((texto.slice(ini, fin).match(/[.?!]+/g) || []).length > suyas) return null;
  }
  return [{ t: texto.slice(0, ini), rojo: false }, { t: texto.slice(ini, fin), rojo: true }, { t: texto.slice(fin), rojo: false }].filter((x) => x.t);
}
