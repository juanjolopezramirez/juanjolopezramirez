/* LEER LA LISTA DE GLYSSEN (CharacterVerse.txt: quien habla en cada versiculo). Puro: entra el texto, salen numeros. El archivo es
   un dato NO confiable: una fila que no se entiende, o un versiculo que no existe, detiene todo en vez de pasar callada. */
export const numerosDe = (texto) => {
  const r = [];
  for (const t of String(texto).split(',')) {
    const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(t.trim());
    if (!m) throw new Error(`versiculos que no se entienden: «${String(texto).slice(0, 40)}»`);
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (b < a) throw new Error(`versiculos al reves: ${t}`);
    for (let v = a; v <= b; v++) r.push(v);
  }
  return r;
};
export const tramosDe = (vs) => {
  const o = [...new Set(vs)].sort((a, b) => a - b), r = [];
  for (let i = 0; i < o.length; i++) { const a = o[i]; while (o[i + 1] === o[i] + 1) i++; r.push(a === o[i] ? `${a}` : `${a}-${o[i]}`); }
  return r.join(',');
};

/* Los que dicen que Dios habla de verdad ahi. Fuera: «Potential» y «Alternate» (dudosos), «Indirect», «Rare» e «Hypothetical». */
export const SEGUROS = Object.freeze(['Normal', 'Implicit', 'ImplicitWithPotentialSelfQuote', 'Quotation', 'Dialogue']);

/* Donde unos oyen a ese personaje y otros no: para decir «dudoso», nunca para pintar ni para filtrar */
export const DUDOSOS = Object.freeze(['Potential', 'Alternate']);

/* → [[libro, capitulo, versiculo]] donde habla `personaje`. `versosDe(libro, capitulo)`: cuantos versiculos tiene (0 = no existe). */
export function versosDePersonaje(texto, personaje, versosDe, tipos = SEGUROS) {
  const salida = [];
  for (const linea of String(texto).replace(/^﻿/, '').split(/\r?\n/)) {
    if (!linea || linea.startsWith('#') || linea.startsWith('Control File Version')) continue;
    const [libro, cap, vs, quien, , , tipo] = linea.split('\t');
    if (quien !== personaje) continue;
    if (!/^[1-3A-Z][A-Z]{2}$/.test(libro) || !/^\d{1,3}$/.test(cap) || !tipo) throw new Error(`fila que no se entiende: «${linea.slice(0, 60)}»`);
    if (!tipos.includes(tipo)) continue;
    const total = versosDe(libro, Number(cap));
    for (const v of numerosDe(vs)) {
      if (v < 1 || v > total) throw new Error(`${libro} ${cap}:${v} no existe`);
      salida.push([libro, Number(cap), v]);
    }
  }
  return salida;
}
