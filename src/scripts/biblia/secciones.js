/* LAS PARTES DE LA BIBLIA (canon protestante, 66 libros), puro y sin dependencias del navegador.
   Las usa el filtro del «Índice › Referencias bíblicas» del lector (lector/indiceLector.js, site.js).
   Cada parte: id, testamento ('at' | 'nt') y sus libros (codigos USFM, en el orden de la Biblia). Los nombres
   para mostrar estan en i18n/ui.js como 'lector.s.<id>' (es y en).
   Hebreos va con las cartas generales (como en la mayoria de las Biblias en espanol). Las 13 cartas de Pablo
   se abren, si se quiere, en cuatro grupos: grandes cartas, de prision, a los tesalonicenses y pastorales. */

export const SECCIONES = Object.freeze([
  { id: 'ley', t: 'at', libros: ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'] },
  { id: 'historia', t: 'at', libros: ['JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST'] },
  { id: 'poesia', t: 'at', libros: ['JOB', 'PSA', 'PRO', 'ECC', 'SNG'] },
  { id: 'mayores', t: 'at', libros: ['ISA', 'JER', 'LAM', 'EZK', 'DAN'] },
  { id: 'menores', t: 'at', libros: ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'] },
  { id: 'evangelios', t: 'nt', libros: ['MAT', 'MRK', 'LUK', 'JHN'] },
  { id: 'hechos', t: 'nt', libros: ['ACT'] },
  { id: 'pablo', t: 'nt', libros: ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM'] },
  { id: 'generales', t: 'nt', libros: ['HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD'] },
  { id: 'profecia', t: 'nt', libros: ['REV'] },
].map((s) => Object.freeze({ ...s, libros: Object.freeze(s.libros) })));

/* Los grupos dentro de una parte (hoy, solo las cartas de Pablo) */
export const SUBSECCIONES = Object.freeze([
  { id: 'pablo-grandes', padre: 'pablo', libros: ['ROM', '1CO', '2CO', 'GAL'] },
  { id: 'pablo-prision', padre: 'pablo', libros: ['EPH', 'PHP', 'COL', 'PHM'] },
  { id: 'pablo-tes', padre: 'pablo', libros: ['1TH', '2TH'] },
  { id: 'pablo-pastorales', padre: 'pablo', libros: ['1TI', '2TI', 'TIT'] },
].map((s) => Object.freeze({ ...s, libros: Object.freeze(s.libros) })));

const PARTE = new Map(SECCIONES.flatMap((s) => s.libros.map((u) => [u, s])));
const GRUPO = new Map(SUBSECCIONES.flatMap((s) => s.libros.map((u) => [u, s])));

/* 'at' | 'nt' | null (un codigo que no es de los 66) */
export const testamentoDe = (usfm) => (PARTE.get(usfm) || {}).t || null;
/* el id de su parte ('ley', 'pablo'...) o null */
export const seccionDe = (usfm) => (PARTE.get(usfm) || {}).id || null;
/* el id de su grupo ('pablo-prision'...) o null si su parte no tiene grupos */
export const subseccionDe = (usfm) => (GRUPO.get(usfm) || {}).id || null;

/* PARA EL «CIELO» DEL FILTRO (el mapa de los 66 libros y «de que libro a que libro» va cada parte) */
export const ORDEN = Object.freeze(SECCIONES.flatMap((s) => s.libros));
const POS = new Map(ORDEN.map((u, i) => [u, i]));
const parteODeGrupo = (id) => SECCIONES.find((x) => x.id === id) || SUBSECCIONES.find((x) => x.id === id) || null;
/* Los libros de un filtro { t, s } en el orden de la Biblia: sin filtro, los 66; una parte de otro testamento, ninguno */
export function librosDe(f) {
  const { t = null, s = null } = f || {};
  let libros = ORDEN;
  if (s) { const p = parteODeGrupo(s); libros = p ? p.libros : []; }
  return t ? libros.filter((u) => testamentoDe(u) === t) : [...libros];
}
/* Los libros seguidos, juntos: ['EPH','PHP','COL','PHM'] → [['EPH','COL'], ['PHM','PHM']] (Efesios → Colosenses y Filemón) */
export function tramos(libros) {
  const r = [];
  for (const u of [...libros].filter((x) => POS.has(x)).sort((a, b) => POS.get(a) - POS.get(b))) {
    const ultimo = r.at(-1);
    if (ultimo && POS.get(u) === POS.get(ultimo[1]) + 1) ultimo[1] = u;
    else r.push([u, u]);
  }
  return r;
}
/* A que testamento se acerca el mapa: el elegido, o el de la parte elegida; sin nada, a ninguno (se ve la Biblia entera) */
export function zoomDe(f) {
  const { t = null, s = null } = f || {};
  if (t) return t;
  const p = s && parteODeGrupo(s);
  return p ? testamentoDe(p.libros[0]) : null;
}
