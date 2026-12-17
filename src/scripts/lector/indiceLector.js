/* EL INDICE DEL LIBRO (puro: sin pagina, sin red). Lee las hojas del libro (las filas de pages.json, o las del enlace
   privado: { text, links: [{ href | page, x, y, w, h }] }) y arma lo que muestran las pestañas del «Índice»:

     palabrasDe(hojas)            las definiciones, una por palabra (sin mirar tildes ni mayusculas), con sus paginas
     citasDe(hojas)               las citas biblicas, en el orden de la Biblia, una por pasaje, con sus paginas
     buscar(hojas, q, { max })    las paginas donde sale lo buscado (sin tildes ni mayusculas), con el trozo de alrededor

   Las paginas van desde 0 (la primera imagen del libro). Las notas se leen con notaDeEnlace: una falsa no cuenta. */
import { notaDeEnlace } from './notaEnPdf.js';
import { versionGuardada } from './versionGuardada.js';
export { tituloDeNota } from './notaEnPdf.js';
import { deCanonica } from '../biblia/referencias.js';
import { libroDe } from '../biblia/libros.js';
import { SECCIONES, testamentoDe, seccionDe } from '../biblia/secciones.js';
import { VOCES, vocesLimpias, vozEnRef } from '../biblia/vozEnCita.js';
/* Lo que el cielo del filtro necesita (site.js lo pide por aqui, que ya llega con import() al abrir el Índice) */
export { SECCIONES, FAMILIAS, ORDEN, librosDe, tramos, corridas, zoomDe, testamentoDe, seccionDe, familiaDe } from '../biblia/secciones.js';
export { nombreLibro } from '../biblia/libros.js';

export const BUSCA_MIN = 2;
export const BUSCA_MAX = 100;
const ANTES = 40, DESPUES = 70;

/* Sin tildes, sin mayusculas: «Ahavá» y «AHAVA» son la misma palabra */
export const llano = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function notasDe(hojas, k, opciones) {
  const salida = [];
  (Array.isArray(hojas) ? hojas : []).forEach((h, p) => {
    for (const l of h && Array.isArray(h.links) ? h.links : []) {
      if (!l || typeof l.href !== 'string') continue;
      const nota = notaDeEnlace(l.href, opciones);
      if (nota && nota.k === k) salida.push({ nota, p });
    }
  });
  return salida;
}
const agregar = (mapa, clave, nota, p) => {
  const ya = mapa.get(clave);
  if (!ya) mapa.set(clave, { nota, paginas: [p] });
  else if (!ya.paginas.includes(p)) ya.paginas.push(p);
};

/* [{ nota, paginas }] por orden alfabetico; la primera vez que sale una palabra manda (su definicion es la que se ve) */
export function palabrasDe(hojas, opciones = {}) {
  const mapa = new Map();
  for (const { nota, p } of notasDe(hojas, 'd', opciones)) agregar(mapa, llano(nota.t).replace(/\s+/g, ' ').trim(), nota, p);
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([, v]) => v);
}

/* [{ nota, paginas }] en el orden de la Biblia (libro, capitulo, versiculo); el mismo pasaje dos veces es una fila */
export function citasDe(hojas, opciones = {}) {
  const mapa = new Map();
  /* `mano`: las voces ('j', 'de'…) que el autor marco a mano en el Taller junto a alguna de sus veces (nota.j, nota.vo) */
  for (const { nota, p } of notasDe(hojas, 'c', opciones)) { agregar(mapa, nota.r, nota, p); const m = vocesLimpias((nota.j ? 'j' : '') + (nota.vo || '')); if (m) { const c = mapa.get(nota.r); c.mano = vocesLimpias((c.mano || '') + m); } }
  const lugar = (r) => {
    const ref = deCanonica(r);
    const l = ref && libroDe(ref.libro);
    return [l ? l.n : 999, ref ? ref.cap : 0, ref && ref.v1 != null ? ref.v1 : 0, ref ? ref.cap2 ?? ref.cap : 0, ref && ref.v2 != null ? ref.v2 : 999];
  };
  return [...mapa.entries()]
    .sort(([a], [b]) => {
      const x = lugar(a), y = lugar(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
      return 0;
    })
    /* `numera`: con los numeros de que Biblia se busca quien habla, la misma que muestra su texto (la 1909 cuenta distinto unos capitulos) */
    /* `numera` se lee cada vez (una funcion): si quien lee cambia de Biblia con el indice ya armado, la cuenta sigue a la que ve */
    .map(([, v]) => (opciones.idioma ? Object.defineProperty(v, 'numera', { get: () => opciones.version || versionGuardada(opciones.idioma), enumerable: true, configurable: true }) : v));
}

/* LAS CITAS POR TESTAMENTO Y POR PARTE (biblia/secciones.js). Reciben lo que da citasDe (ya en el orden de la Biblia)
   y no lo reordenan. Una referencia que no se entiende (no deberia pasar: notaDeEnlace ya la reviso) no es de ninguna
   parte: va al final sin titulo, y ningun filtro la muestra. */
const usfmDe = (c) => { const ref = c && c.nota ? deCanonica(c.nota.r) : null; return ref ? ref.libro : null; };

/* [{ t: 'at' | 'nt' | null, filas }]: solo los grupos que tienen filas, el AT antes que el NT */
export function gruposDeCitas(citas) {
  const grupos = { at: [], nt: [], otro: [] };
  for (const c of Array.isArray(citas) ? citas : []) grupos[testamentoDe(usfmDe(c)) || 'otro'].push(c);
  return [['at', grupos.at], ['nt', grupos.nt], [null, grupos.otro]].filter(([, f]) => f.length).map(([t, filas]) => ({ t, filas }));
}

/* QUIEN HABLA en una cita: { n, de } versiculos de las voces `q` (biblia/vozEnCita.js: d Dios, j Jesus, e el Espiritu). Cuenta para el
   filtro si alguna habla en uno al menos, o si el autor marco a mano sus palabras junto a ella (`mano`). Se calcula una vez. */
const deVoz = new Map();
export function vozDeCita(c, q) {
  const r = c && c.nota ? c.nota.r : null, k = q + r + ((c && c.numera) || '');
  if (typeof r !== 'string') return { n: 0, de: 0 };
  if (!deVoz.has(k)) {
    if (deVoz.size > 20000) deVoz.clear();      // muchos libros abiertos en la misma visita: no crece sin fin
    deVoz.set(k, vozEnRef(deCanonica(r), q, c.numera));
  }
  return deVoz.get(k);
}
export const esCitaDe = (c, q) => !!c && ([...(c.mano || '')].some((x) => q.includes(x)) || vozDeCita(c, q).n > 0);
export { VOCES, vocesLimpias };

/* Lo que el filtro puede ofrecer para ESTE libro, con cuantas citas tiene cada cosa:
   { testamentos: [{ t, n }], secciones: [{ id, t, n }], voces: { d, j, e } }, todo en el orden de la Biblia */
export function filtrosDeCitas(citas) {
  const cuenta = new Map();
  const voces = { d: 0, j: 0, e: 0 };
  const sumar = (k) => { if (k) cuenta.set(k, (cuenta.get(k) || 0) + 1); };
  for (const c of Array.isArray(citas) ? citas : []) {
    const u = usfmDe(c);
    sumar(testamentoDe(u) && 't:' + testamentoDe(u));
    sumar(seccionDe(u));
    for (const x of VOCES) if (esCitaDe(c, x)) voces[x]++;
  }
  return {
    testamentos: ['at', 'nt'].filter((t) => cuenta.has('t:' + t)).map((t) => ({ t, n: cuenta.get('t:' + t) })),
    secciones: SECCIONES.filter((s) => cuenta.has(s.id)).map((s) => ({ id: s.id, t: s.t, n: cuenta.get(s.id) })),
    voces,
  };
}

/* filtro { t?: 'at' | 'nt', s?: id de etapa, l?: un libro (USFM), q?: quien habla ('j', 'de'…: cualquiera de esas voces) }; todo lo puesto se cumple; sin filtro, todas. Una etapa
   o un libro que no existe no muestra nada. */
export function filtrarCitas(citas, filtro) {
  const lista = Array.isArray(citas) ? citas : [];
  const { t, s, l } = filtro || {}, q = vocesLimpias((filtro || {}).q);
  if (!t && !s && !l && !q) return lista;
  return lista.filter((c) => {
    const u = usfmDe(c);
    if (t && testamentoDe(u) !== t) return false;
    if (s && seccionDe(u) !== s) return false;
    if (l && u !== l) return false;
    if (q && !esCitaDe(c, q)) return false;
    return true;
  });
}
/* Los libros que el libro cita (codigos USFM, sin repetir): son las estrellas que brillan mas en el mapa del filtro */
export function librosCitados(citas) {
  return new Set((Array.isArray(citas) ? citas : []).map(usfmDe).filter((u) => testamentoDe(u)));
}

/* Para buscar: sin tildes, sin mayusculas, y todo espacio (salto de linea, doble, el que no se parte) como uno solo */
const ESPACIOS = /\s+/g;
const paraBuscar = (s) => llano(s).replace(ESPACIOS, ' ');

/* El texto llano de cada pagina se arma UNA vez por libro (las hojas son siempre el mismo arreglo mientras el libro esta
   abierto): buscar otra palabra es solo un indexOf por pagina. */
const planos = new WeakMap();
function planosDe(hojas) {
  let p = planos.get(hojas);
  if (!p) {
    p = hojas.map((h) => (h && typeof h.text === 'string' && h.text ? paraBuscar(h.text) : ''));
    planos.set(hojas, p);
  }
  return p;
}

/* El texto llano con, por cada letra llana, de que posicion del texto original viene (asi el trozo se corta en el original).
   Letra a letra: es lento, asi que solo se hace con las paginas donde algo se hallo (100 como mucho). */
function llanoConMapa(texto) {
  let plano = '';
  const de = [];
  let espacio = false;
  for (let i = 0; i < texto.length;) {
    const ch = String.fromCodePoint(texto.codePointAt(i));
    if (/\s/.test(ch)) {
      if (!espacio) { plano += ' '; de.push(i); }
      espacio = true;
    } else {
      espacio = false;
      const l = llano(ch);
      for (let j = 0; j < l.length; j++) de.push(i);
      plano += l;
    }
    i += ch.length;
  }
  de.push(texto.length);
  return { plano, de };
}

/* Corta en un espacio cercano para no partir una palabra (si lo hay a menos de 12 letras) */
function cortarAntes(texto, desde) {
  if (desde <= 0) return 0;
  const sp = texto.indexOf(' ', desde);
  return sp >= 0 && sp - desde < 12 ? sp + 1 : desde;
}
function cortarDespues(texto, hasta) {
  if (hasta >= texto.length) return texto.length;
  const sp = texto.lastIndexOf(' ', hasta);
  return sp > 0 && hasta - sp < 12 ? sp : hasta;
}

/* { q, filas: [{ p, antes, hallado, despues }], tope } — una fila por pagina (lo primero que sale en ella).
   `q` corto (menos de BUSCA_MIN letras sin espacios) → filas vacias y `corto: true`. */
export function buscar(hojas, q, { max = BUSCA_MAX } = {}) {
  const pedido = paraBuscar(String(q ?? '')).trim().slice(0, 80);
  if (pedido.replace(/\s/g, '').length < BUSCA_MIN) return { q: pedido, filas: [], corto: true, tope: false };
  const filas = [];
  let tope = false;
  const lista = Array.isArray(hojas) ? hojas : [];
  const cache = planosDe(lista);
  for (let p = 0; p < lista.length; p++) {
    if (!cache[p] || cache[p].indexOf(pedido) < 0) continue;
    if (filas.length >= max) { tope = true; break; }
    const texto = lista[p].text;
    /* Ahora si, letra a letra, para cortar el trozo en el texto original */
    const { plano, de } = llanoConMapa(texto);
    const k = plano.indexOf(pedido);
    if (k < 0) continue;              // (una letra que cambia segun lo que la rodea: rarisimo, y no se inventa un trozo)
    const ini = de[k], fin = de[k + pedido.length];
    const a = cortarAntes(texto, Math.max(0, ini - ANTES));
    const b = cortarDespues(texto, Math.min(texto.length, fin + DESPUES));
    filas.push({
      p,
      antes: (a > 0 ? '…' : '') + texto.slice(a, ini).replace(/^\s+/, '').replace(ESPACIOS, ' '),
      hallado: texto.slice(ini, fin).replace(ESPACIOS, ' '),
      despues: (b < texto.length ? texto.slice(fin, b).replace(/[\s.,;:]+$/, '') + '…' : texto.slice(fin, b).trimEnd()).replace(ESPACIOS, ' '),
    });
  }
  return { q: pedido, filas, corto: false, tope };
}

/* ¿Tiene el libro texto en el que buscar? (un PDF escaneado no trae) */
export const hayTexto = (hojas) => Array.isArray(hojas) && hojas.some((h) => h && typeof h.text === 'string' && h.text.trim());
