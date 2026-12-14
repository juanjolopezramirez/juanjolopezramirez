/* LO QUE SE GUARDA DE CADA PAGINA de una edicion del libro (el que se comparte con un enlace privado): su texto
   (para quien no ve la imagen) y sus enlaces, para que se puedan tocar en el lector igual que en el PDF.

   Es la MISMA cuenta que hace tools/books.py con los PDF de Recursos, con los mismos topes, para que el lector
   (site.js) lea lo mismo de un libro y del otro:

     solo https:// y mailto: (un enlace «javascript:» de un PDF ajeno llegaria al href de la pagina; http va sin cifrar)
     un enlace que tapa mas de un cuarto de la pagina no es un enlace, es una trampa
     200 enlaces por pagina como mucho
     un salto interno cae SIEMPRE en una pagina del libro (un entero entre 0 y paginas - 1)
     todo recortado a la pagina y redondeado a 4 decimales

   Aqui no hay pdf.js ni red: `rect` ya viene en coordenadas de la pagina (origen arriba a la izquierda, mismas
   unidades que `ancho` y `alto`), y el destino de un salto interno ya viene resuelto a un numero de pagina.
   El PDF puede ser de cualquiera, asi que cada dato se trata como hostil.

   LO QUE ES DEL LIBRO ENTERO viaja en la primera y la ultima fila (no hay otra columna para eso: asi no se toca la base ni
   la funcion `vista`, que devuelve `hojas` tal cual):
     hojas[0].tapa      el color del carton de la tapa de delante ('#rrggbb'), solo si el libro es de tapa dura
     hojas[n-1].tapa    el de la tapa de detras
     hojas[0].lomo      el lomo { c, t, x, g, img } (lector/lomo.js: su color, su letra, su texto, su grueso y una imagen pequeña)
     hojas[0].recursos  el id del libro en Recursos (solo si la obra ya esta ahi): el lector del enlace privado avisa «Ahora esta en Recursos».
                        Se valida con la MISMA regla de ids de Libro; un valor raro se tira
   Un `tapa` en otra fila, o que no es un color, se tira; un `lomo` fuera de la fila 0 tambien, y del de la fila 0 solo queda lo
   que vale. Una edicion de antes no los trae: el lector usa su color de siempre y el titulo en el lomo. */

import { esEnlaceCopia } from '../../lector/copiaEnPdf.js';
import { colorValido } from './marcas.js';
import { esEnlaceNota, pareceEnlaceNota } from '../../lector/notaEnPdf.js';
import { esEnlaceBoton, pareceEnlaceBoton } from '../../lector/botonEnPdf.js';
import { FOLIO_MAX } from '../../lector/pliegos.js';
import { limpiarLomoEdicion } from '../../lector/lomo.js';
import { limpiarApertura } from '../../lector/apertura.js';
import { Libro } from '../Libro.js';

export const ENLACES_MAX = 200;
export const AREA_MAX = 0.25;
export const TEXTO_MAX = 30000;               // letras por pagina
/* El capitulo o dia de cada hoja («Día 5», «Capítulo 2 · El desierto»): lo pone la mesa al subir la edicion, para el mensaje de
   compartir y para «Abrir en…» (lector/destino.js: `ancla`, la del capitulo que empieza en esa hoja) */
export const CAP_MAX = 120;
const ANCLA_CAP = /^cap-[1-9][0-9]{0,3}$/;
// eslint-disable-next-line no-control-regex
const capLimpio = (v) => (typeof v === 'string' ? Array.from(v.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CAP_MAX).join('').trim() : '');
const ponerCapitulo = (hoja, c) => {
  const cap = capLimpio(c && c.cap);
  if (cap) hoja.cap = cap;
  if (c && typeof c.ancla === 'string' && ANCLA_CAP.test(c.ancla)) hoja.ancla = c.ancla;
};
export const HOJAS_MAX_BYTES = 3500000;       // la base deja 4 MB (supabase/013_publicar.sql): aqui queda margen
export const PAGINAS_MAX = 300;
const HREF_MAX = 2000;
const HREF_BUENO = /^(https:\/\/|mailto:)/i;
// eslint-disable-next-line no-control-regex
const HREF_MALO = /[\u0000-\u0020\u007f-\u009f<>"\\`]/;
/* ¿Puede quedarse este enlace? Un boton de copiar (copiaEnPdf.js) y una nota (notaEnPdf.js: una definicion o una cita, hasta
   8000 letras) llevan su contenido en la direccion y pueden ser mas largos que un enlace normal. Lo que DICE ser una nota y no
   se deja leer como una (falsa, rota, demasiado larga) se tira: no queda como un enlace cualquiera a /nota/. */
const hrefBueno = (href) => {
  if (pareceEnlaceNota(href)) return esEnlaceNota(href);
  /* Un boton con su aspecto (lector/botonEnPdf.js): copiar con `&b=`, o un enlace por /ir/. El de copiar de siempre sigue valiendo. */
  if (pareceEnlaceBoton(href)) return esEnlaceCopia(href) || esEnlaceBoton(href);
  return esEnlaceCopia(href) || (href.length <= HREF_MAX && HREF_BUENO.test(href) && !HREF_MALO.test(href));
};
const r4 = (x) => Math.round(x * 10000) / 10000;
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : NaN);

/* Un enlace de la pagina → { x, y, w, h, href | page } o null (no vale). `paginas` es cuantas tiene el libro. */
export function enlaceDePagina(a, ancho, alto, paginas) {
  if (!a || typeof a !== 'object' || !Array.isArray(a.rect) || a.rect.length !== 4) return null;
  if (!(num(ancho) > 0) || !(num(alto) > 0)) return null;
  const [p, q, r, s] = a.rect.map(num);
  if ([p, q, r, s].some(Number.isNaN)) return null;
  /* Dentro de la pagina siempre: lo que se sale se recorta al borde */
  const x0 = Math.max(0, Math.min(p, r)), x1 = Math.min(ancho, Math.max(p, r));
  const y0 = Math.max(0, Math.min(q, s)), y1 = Math.min(alto, Math.max(q, s));
  if (!(x1 > x0) || !(y1 > y0)) return null;
  const spot = { x: r4(x0 / ancho), y: r4(y0 / alto), w: r4((x1 - x0) / ancho), h: r4((y1 - y0) / alto) };
  if (spot.w * spot.h > AREA_MAX) return null;
  if (typeof a.href === 'string' && a.href) {
    if (!hrefBueno(a.href)) return null;
    spot.href = a.href;
  } else if (Number.isInteger(a.pagina) && a.pagina >= 0 && a.pagina < paginas) {
    spot.page = a.pagina;
  } else return null;
  return spot;
}

/* EL NUMERO IMPRESO DE UNA PAGINA (su folio), como lo lee tools/books.py folio(): un numero SOLO, de 1 a 4 cifras, en el
   ultimo 12 % de la altura (el pie); si el pie no tiene uno, en el primer 12 % (la cabeza). Si en esa franja hay dos
   numeros distintos (una nota al pie y el folio), hay duda: no se elige ninguno; salvo que uno sea un año (1900–2100),
   que se aparta. Un año SOLO en el pie si cuenta aqui, y la votacion de foliosDeEdicion lo deja fuera si el libro dice otra cosa.
   `items`: [{ str, y0, y1 }], la caja de cada texto en coordenadas de la pagina (origen arriba, mismas unidades que `alto`). */
export const FRANJA_FOLIO = 0.12;
const FOLIO_TEXTO = /^\d{1,4}$/;
const folioBueno = (f) => Number.isInteger(f) && f >= 1 && f <= FOLIO_MAX;
export function folioDeTextos(items, alto) {
  if (!Array.isArray(items) || !(num(alto) > 0)) return null;
  const pie = new Set(), cabeza = new Set();
  for (const it of items) {
    if (!it || typeof it !== 'object' || typeof it.str !== 'string') continue;
    const s = it.str.trim();
    if (!FOLIO_TEXTO.test(s)) continue;
    const f = Number(s);
    const y0 = num(it.y0), y1 = Number.isNaN(num(it.y1)) ? y0 : num(it.y1);
    if (!folioBueno(f) || Number.isNaN(y0)) continue;
    if (y0 >= alto * (1 - FRANJA_FOLIO)) pie.add(f);
    else if (y1 <= alto * FRANJA_FOLIO) cabeza.add(f);
  }
  /* Un año suelto («2026» junto al folio en el pie) no es un numero de pagina: con otro numero en la franja, se aparta */
  const uno = (franja) => {
    if (franja.size > 1) for (const f of franja) if (f >= 1900 && f <= 2100) franja.delete(f);
    return franja.size === 1 ? [...franja][0] : null;
  };
  if (pie.size) return uno(pie);
  return cabeza.size ? uno(cabeza) : null;
}

/* LOS FOLIOS DE TODO EL LIBRO, de los numeros que se leyeron pagina por pagina (`candidatos`: un numero o null por pagina).
   Como tools/books.py offset(): cada numero vota por un desfase (pagina + 1 - numero) y gana el que mas votos tiene.
   La cuenta es UNA sola, la misma que la del PDF impreso: la tapa (la primera hoja) y la contratapa no llevan numero, y TODA hoja
   de en medio lleva el suyo con el desfase ganador (pagina + 1 - desfase), lleve o no el numero impreso (el comienzo de un
   capitulo, las hojas de PDF escaneado sin texto del principio, las del final). Lo unico que queda sin numero es lo que el
   desfase deja en 0 o menos (las hojas de antes del «1» impreso: no hay numeros romanos) o lo que pasa de FOLIO_MAX.
   La ultima hoja es la contratapa, salvo que lleve impreso un numero que concuerda con el desfase ganador (un libro sin contratapa).
   Si el voto es flojo (menos de dos paginas de acuerdo, o no son mas de la mitad de las que tienen un numero) o no hay ningun
   numero impreso, el desfase es 1: la hoja que sigue a la tapa es la 1.
   `sin`: las hojas que el Taller sabe que NO llevan numero (un `true` por hoja: el respaldo de la portada o de la contraportada,
   las de antes de la pagina 1): quedan sin numero aunque el desfase les diera uno. Sin `sin`, todo como siempre. */
export const VOTOS_MIN = 2;
export const DESFASE_SIN_VOTOS = 1;
export function foliosDeEdicion(candidatos, n, sin = null) {
  const total = Number.isInteger(n) && n > 0 ? Math.min(n, PAGINAS_MAX) : 0;
  const salida = new Array(total).fill(null);
  if (total < 2) return salida;                     // una sola hoja es la tapa: sin numero
  const lista = Array.isArray(candidatos) ? candidatos : [];
  const votos = new Map();
  let numerados = 0;
  for (let i = 0; i < total; i++) {
    const c = lista[i];
    if (!folioBueno(c)) continue;
    numerados++;
    const d = i + 1 - c;
    votos.set(d, (votos.get(d) || 0) + 1);
  }
  let off = null, mas = 0;
  for (const [d, v] of votos) if (v > mas) { off = d; mas = v; }
  if (off == null || mas < VOTOS_MIN || mas * 2 <= numerados) off = DESFASE_SIN_VOTOS;
  for (let i = 1; i < total; i++) {
    const f = i + 1 - off;
    if (!folioBueno(f)) continue;
    if (i === total - 1 && !(folioBueno(lista[i]) && lista[i] === f)) continue;   // la contratapa
    if (Array.isArray(sin) && sin[i] === true) continue;                              // el Taller dice que no lleva numero
    salida[i] = f;
  }
  return salida;
}

/* Los folios que trae una edicion ya guardada (las filas de hojasSeguras): la lista, o null si no hay hojas. Una edicion de antes
   solo traia los numeros de la primera a la ultima hoja con numero impreso (y un enlace mas viejo, ninguno): se vuelve a hacer la
   cuenta con esos numeros como candidatos, asi que un enlace ya compartido queda numerado igual que uno nuevo, sin volver a subirlo. */
export function foliosDeHojas(hojas) {
  if (!Array.isArray(hojas) || !hojas.length) return null;
  const candidatos = hojas.map((h) => (h && folioBueno(h.folio) ? h.folio : null));
  return foliosDeEdicion(candidatos, hojas.length, hojas.map((h) => !!h && h.sinFolio === true));
}

/* { text, links?, folio?, sinFolio? }, como una fila de pages.json (mas su numero impreso, si lo tiene, y `sinFolio: true` si el
   Taller sabe que esa hoja no lleva numero) */
export function hojaDe(pagina, ancho, alto, paginas, folio = null, sinFolio = false, capitulo = null) {
  const texto = String((pagina && pagina.texto) || '').replace(/\s+/g, ' ').trim().slice(0, TEXTO_MAX);
  const links = [];
  for (const a of Array.isArray(pagina && pagina.enlaces) ? pagina.enlaces : []) {
    if (links.length >= ENLACES_MAX) break;
    const e = enlaceDePagina(a, ancho, alto, paginas);
    if (e) links.push(e);
  }
  const hoja = links.length ? { text: texto, links } : { text: texto };
  if (folioBueno(folio)) hoja.folio = folio;
  if (sinFolio === true) hoja.sinFolio = true;
  ponerCapitulo(hoja, capitulo);
  return hoja;
}

/* Todas las paginas: { hojas } o { error: 'paginas' | 'grande' }. Si no cabe en 4 MB se recorta el texto de cada
   pagina (lo que ayuda a quien no ve la imagen, no lo que se ve) y, si ni asi, no se guarda. `folios`: los de
   foliosDeEdicion (o nada: el lector contara las imagenes). */
export function hojasDeEdicion(paginas, ancho, alto, folios = null, sinFolio = null, capitulos = null) {
  const n = Array.isArray(paginas) ? paginas.length : 0;
  if (n < 1 || n > PAGINAS_MAX) return { error: 'paginas' };
  const medidas = (i) => (Array.isArray(ancho) ? ancho[i] : ancho);
  const altos = (i) => (Array.isArray(alto) ? alto[i] : alto);
  const folioDe = (i) => (Array.isArray(folios) ? folios[i] : null);
  let hojas = paginas.map((p, i) => hojaDe(p, medidas(i), altos(i), n, folioDe(i), Array.isArray(sinFolio) && sinFolio[i] === true, Array.isArray(capitulos) ? capitulos[i] : null));
  const peso = () => new TextEncoder().encode(JSON.stringify(hojas)).length;
  if (peso() > HOJAS_MAX_BYTES) {
    hojas = hojas.map((h) => ({ ...h, text: h.text.slice(0, 1500) }));
    if (peso() > HOJAS_MAX_BYTES) return { error: 'grande' };
  }
  return { hojas };
}

/* Lo que llega de la base o de un enlace es dato ajeno: antes de dar una hoja al lector se vuelve a limpiar.
   Devuelve siempre `n` filas con la forma de pages.json. */
export function hojasSeguras(hojas, n) {
  const salida = [];
  for (let i = 0; i < n; i++) {
    const h = Array.isArray(hojas) ? hojas[i] : null;
    const text = h && typeof h.text === 'string' ? h.text.slice(0, TEXTO_MAX) : '';
    const links = [];
    for (const l of h && Array.isArray(h.links) ? h.links : []) {
      if (links.length >= ENLACES_MAX) break;
      if (!l || typeof l !== 'object') continue;
      const caja = [l.x, l.y, l.w, l.h].map(num);
      if (caja.some((v) => Number.isNaN(v) || v < 0 || v > 1) || caja[0] + caja[2] > 1.0001 || caja[1] + caja[3] > 1.0001 || caja[2] * caja[3] > AREA_MAX) continue;
      const spot = { x: caja[0], y: caja[1], w: caja[2], h: caja[3] };
      if (typeof l.href === 'string') {
        if (!hrefBueno(l.href)) continue;
        spot.href = l.href;
      } else if (Number.isInteger(l.page) && l.page >= 0 && l.page < n) spot.page = l.page;
      else continue;
      links.push(spot);
    }
    const hoja = links.length ? { text, links } : { text };
    /* El numero impreso: solo un entero de 1 a FOLIO_MAX ('3', -1, 2.5, 1e9 no son un folio) */
    if (h && folioBueno(h.folio)) hoja.folio = h.folio;
    /* Una hoja que el Taller dijo sin numero (el respaldo de una tapa…): solo `true` */
    if (h && h.sinFolio === true) hoja.sinFolio = true;
    /* El capitulo de la hoja y su ancla: texto en una linea con tope, y solo un ancla «cap-N» */
    if (h) ponerCapitulo(hoja, h);
    /* El color de una tapa: solo en la primera y la ultima fila, y solo si es un color */
    const tapa = h && (i === 0 || i === n - 1) ? colorValido(h.tapa) : '';
    if (tapa) hoja.tapa = tapa;
    /* El lomo: solo en la primera fila, y de el solo lo que vale (lector/lomo.js) */
    const lomo = h && i === 0 ? limpiarLomoEdicion(h.lomo) : null;
    if (lomo) hoja.lomo = lomo;
    /* Cuanto se ve la portada al abrir un enlace a una pagina: solo en la primera fila, y solo { tapaMs } (lector/apertura.js) */
    const apertura = h && i === 0 ? limpiarApertura(h.apertura) : null;
    if (apertura) hoja.apertura = apertura;
    /* El libro de Recursos de esta obra: solo en la primera fila, y solo un id valido de Libro */
    if (h && i === 0 && Libro.idValido(h.recursos)) hoja.recursos = h.recursos;
    salida.push(hoja);
  }
  return salida;
}

/* Los colores de las tapas de una edicion (las filas de hojasSeguras) → [delante, detras] o null si no trae ninguno.
   Si trae uno solo, el otro lado lo repite (un carton de un color y otro del de siempre se veria roto). */
export function tapasDeHojas(hojas) {
  if (!Array.isArray(hojas) || !hojas.length) return null;
  const a = colorValido(hojas[0] && hojas[0].tapa), b = colorValido(hojas[hojas.length - 1] && hojas[hojas.length - 1].tapa);
  if (!a && !b) return null;
  return [a || b, b || a];
}

/* Escribe las tapas en las filas de una edicion nueva (una copia; las de en medio no cambian). Para cada lado gana el color que
   eligio el autor en el Taller («Lomo ▾»); si no eligio, el medido en el borde de la tapa (CantoTapa.js); si tampoco, nada.
   `elegidas` y `medidas`: [delante, detras], cada uno un color o vacio. */
export function ponerTapas(hojas, elegidas, medidas) {
  if (!Array.isArray(hojas) || !hojas.length) return hojas;
  const lado = (k) => colorValido(Array.isArray(elegidas) ? elegidas[k] : '') || colorValido(Array.isArray(medidas) ? medidas[k] : '');
  const salida = hojas.map((h) => {
    const { tapa, ...resto } = h && typeof h === 'object' ? h : {};
    return resto;
  });
  const delante = lado(0), detras = lado(1);
  if (delante) salida[0].tapa = delante;
  if (detras) salida[salida.length - 1].tapa = detras;
  return salida;
}

/* La apertura de una edicion (las filas de hojasSeguras) → { tapaMs } o null si no trae (una edicion subida antes: vale el del sitio) */
export function aperturaDeHojas(hojas) {
  return Array.isArray(hojas) && hojas.length ? limpiarApertura(hojas[0] && hojas[0].apertura) : null;
}

/* Escribe la apertura en la primera fila de una edicion nueva (una copia; las demas no cambian). Lo que no vale no entra.
   0 SE ESCRIBE: es lo que eligio el autor (directo), no una falta; pesa unos 25 bytes. */
export function ponerApertura(hojas, apertura) {
  if (!Array.isArray(hojas) || !hojas.length) return hojas;
  const a = limpiarApertura(apertura);
  return hojas.map((h, i) => {
    if (i !== 0) return h;
    const { apertura: vieja, ...resto } = h && typeof h === 'object' ? h : {};
    return a ? { ...resto, apertura: a } : resto;
  });
}

/* El id del libro de Recursos de una edicion (las filas de hojasSeguras) → 'id' o null si no trae (una edicion subida antes) */
export function recursosDeHojas(hojas) {
  const id = Array.isArray(hojas) && hojas.length && hojas[0] && typeof hojas[0] === 'object' ? hojas[0].recursos : null;
  return Libro.idValido(id) ? id : null;
}

/* Escribe ese id en la primera fila de una edicion nueva (una copia; las demas no cambian). Lo que no vale no entra. */
export function ponerRecursos(hojas, id) {
  if (!Array.isArray(hojas) || !hojas.length) return hojas;
  return hojas.map((h, i) => {
    if (i !== 0) return h;
    const resto = h && typeof h === 'object' ? { ...h } : {};
    delete resto.recursos;
    return Libro.idValido(id) ? { ...resto, recursos: id } : resto;
  });
}

/* El lomo de una edicion (las filas de hojasSeguras) → { c?, t?, x?, g?, img? } o null si no trae */
export function lomoDeHojas(hojas) {
  return Array.isArray(hojas) && hojas.length ? limpiarLomoEdicion(hojas[0] && hojas[0].lomo) : null;
}

/* Escribe el lomo en la primera fila de una edicion nueva (una copia; las demas no cambian). Lo que no vale se tira; si con la
   imagen las filas pasaran de HOJAS_MAX_BYTES + LOMO_HOLGURA, el lomo va sin imagen (su color y su texto si caben). La base deja
   4 MB (013): hojasDeEdicion ya dejo las filas por debajo de 3,5 MB y la imagen no pasa de 160 000 letras. */
export const LOMO_HOLGURA = 170000;
export function ponerLomo(hojas, lomo) {
  if (!Array.isArray(hojas) || !hojas.length) return hojas;
  const salida = hojas.map((h, i) => {
    if (i !== 0) return h;
    const { lomo: viejo, ...resto } = h && typeof h === 'object' ? h : {};
    return resto;
  });
  let l = limpiarLomoEdicion(lomo);
  if (!l) return salida;
  const peso = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
  const con = (v) => salida.map((h, i) => (i === 0 ? { ...h, lomo: v } : h));
  if (l.img && peso(con(l)) > HOJAS_MAX_BYTES + LOMO_HOLGURA) {
    const { img, ...sinImagen } = l;
    l = Object.keys(sinImagen).length ? sinImagen : null;
  }
  return l ? con(l) : salida;
}
