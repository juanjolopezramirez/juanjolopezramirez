/* LAS ETAPAS DE LA BIBLIA (canon protestante, 66 libros), puro y sin dependencias del navegador.
   Las usa el filtro del «Índice › Referencias bíblicas» del lector (lector/indiceLector.js, site.js).
   Son 13 (las aprobo el, 2026-12-11): cada una con id, testamento ('at' | 'nt') y sus libros (codigos USFM, en el orden de
   la Biblia). Los nombres estan en i18n/ui.js: 'lector.s.<id>' el entero y 'lector.c.<id>' el corto (el del corchete).
   Las cartas de Pablo van en sus cuatro familias; Filemon es carta de prision aunque en la Biblia va despues de Tito.
   Hebreos va con las cartas generales (como en la mayoria de las Biblias en espanol). */
import { LIBROS } from './libros.js';

export const SECCIONES = Object.freeze([
  { id: 'ley', t: 'at', libros: ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'] },
  { id: 'historia', t: 'at', libros: ['JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST'] },
  { id: 'poesia', t: 'at', libros: ['JOB', 'PSA', 'PRO', 'ECC', 'SNG'] },
  { id: 'mayores', t: 'at', libros: ['ISA', 'JER', 'LAM', 'EZK', 'DAN'] },
  { id: 'menores', t: 'at', libros: ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'] },
  { id: 'evangelios', t: 'nt', libros: ['MAT', 'MRK', 'LUK', 'JHN'] },
  { id: 'hechos', t: 'nt', libros: ['ACT'] },
  { id: 'pablo-grandes', t: 'nt', libros: ['ROM', '1CO', '2CO', 'GAL'] },
  { id: 'pablo-prision', t: 'nt', libros: ['EPH', 'PHP', 'COL', 'PHM'] },
  { id: 'pablo-tes', t: 'nt', libros: ['1TH', '2TH'] },
  { id: 'pablo-pastorales', t: 'nt', libros: ['1TI', '2TI', 'TIT'] },
  { id: 'generales', t: 'nt', libros: ['HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD'] },
  { id: 'profecia', t: 'nt', libros: ['REV'] },
].map((s) => Object.freeze({ ...s, libros: Object.freeze(s.libros) })));

/* LAS FAMILIAS: los corchetes grandes de abajo, que juntan etapas para que «Grandes» no quede suelto («Cartas › Grandes») */
export const FAMILIAS = Object.freeze([
  { id: 'profetas', partes: ['mayores', 'menores'] },
  { id: 'cartas', partes: ['pablo-grandes', 'pablo-prision', 'pablo-tes', 'pablo-pastorales', 'generales'] },
].map((f) => Object.freeze({ ...f, partes: Object.freeze(f.partes) })));

const PARTE = new Map(SECCIONES.flatMap((s) => s.libros.map((u) => [u, s])));

/* 'at' | 'nt' | null (un codigo que no es de los 66) */
export const testamentoDe = (usfm) => (PARTE.get(usfm) || {}).t || null;
/* el id de su etapa ('ley', 'pablo-prision'...) o null */
export const seccionDe = (usfm) => (PARTE.get(usfm) || {}).id || null;
/* el id de la familia de una etapa ('cartas', 'profetas') o null si no tiene */
export const familiaDe = (id) => (FAMILIAS.find((f) => f.partes.includes(id)) || {}).id || null;

/* PARA EL «CIELO» DEL FILTRO (la linea de los 66 libros y «de que libro a que libro» va cada etapa) */
export const ORDEN = Object.freeze(LIBROS.map((l) => l.usfm));
const POS = new Map(ORDEN.map((u, i) => [u, i]));
const seccion = (id) => SECCIONES.find((x) => x.id === id) || null;
/* Los libros de un filtro { t, s, l } en el orden de la Biblia (todo lo puesto se cumple): sin filtro, los 66; una etapa de
   otro testamento, ninguno; l es un solo libro */
export function librosDe(f) {
  const { t = null, s = null, l = null } = f || {};
  let libros = ORDEN;
  if (s) { const p = seccion(s); libros = p ? p.libros : []; }
  if (l) libros = libros.filter((u) => u === l);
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
/* La linea del mapa, de punta a punta: un trozo (un corchete) por cada tramo seguido de una etapa, en el orden de la Biblia.
   [{ id, t, libros, segundo }]: segundo = el segundo tramo de su etapa (Filemon), que no repite el nombre */
export function corridas() {
  const vistos = new Set();
  return SECCIONES
    .flatMap((s) => tramos(s.libros).map(([a, z]) => ({ id: s.id, t: s.t, libros: ORDEN.slice(POS.get(a), POS.get(z) + 1) })))
    .sort((x, y) => POS.get(x.libros[0]) - POS.get(y.libros[0]))
    .map((c) => { const segundo = vistos.has(c.id); vistos.add(c.id); return { ...c, segundo }; });
}
/* A que testamento se acerca el mapa: el elegido, o el de la etapa o el libro elegido; sin nada, a ninguno (la Biblia entera) */
export function zoomDe(f) {
  const { t = null, s = null, l = null } = f || {};
  if (t) return t;
  if (l) return testamentoDe(l);
  const p = s && seccion(s);
  return p ? p.t : null;
}
