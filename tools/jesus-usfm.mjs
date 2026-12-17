/* LAS PALABRAS DE JESUS en un libro USFM de la World English Bible, sin pantalla ni disco (lo usa tools/biblia-jesus.mjs y
   lo prueba tools/test-jesus.mjs).

   eBible.org marca lo que dice Jesus con \wj … \wj* (y \+wj dentro de otra marca). Aqui se lee el libro tal como viene: se
   quitan las notas (\f … \f*) y las referencias cruzadas (\x … \x*), cada marca se come el espacio que la sigue (asi es el
   formato), \w palabra|strong="…"\w* deja solo la palabra, y los espacios seguidos quedan en uno: el texto que sale es el mismo
   del formato VPL que ya usa el sitio (public/biblia/web), palabra por palabra. Ese texto NO se guarda en ningun lado: solo
   sirve para saber QUE palabras (por su numero, contando desde 1, separadas por un espacio) dice Jesus.

   Con { titulos: true } (la Nueva Biblia Viva, que trae titulos de seccion y versiculos unidos) tambien se quitan las lineas de
   titulo (\s1, \s2, \r, \d, \sp, \ms1, \mr, \b…: eBible los quita del VPL) y se aceptan los versiculos unidos (\v 11-12): el
   versiculo lleva el numero del primero y `hasta` el del ultimo.

   Lo que se lee es dato ajeno: un numero de capitulo o de versiculo raro, o repetido, detiene todo. */
export const CAPS_MAX = 200;
export const VERSOS_MAX = 200;

const MARCA = /(\\\+?[a-z][a-z0-9]*\*?)/;
const ESPACIO = /[\s ]/;

/* El texto de un versiculo y cuales de sus palabras son de Jesus: { plano, n (cuantas palabras), rojas: [numeros, desde 1], hasta? } */
function versoDe(partes) {
  let plano = '';
  const rojo = [];
  for (const { t, r } of partes) {
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ESPACIO.test(ch)) { if (plano && !plano.endsWith(' ')) { plano += ' '; rojo.push(false); } continue; }
      plano += ch; rojo.push(r);
    }
  }
  if (plano.endsWith(' ')) { plano = plano.slice(0, -1); rojo.pop(); }
  const rojas = [];
  let n = 0, i = 0;
  while (i < plano.length) {
    n++;
    let fin = plano.indexOf(' ', i);
    if (fin < 0) fin = plano.length;
    for (let k = i; k < fin; k++) if (rojo[k]) { rojas.push(n); break; }
    i = fin + 1;
  }
  return { plano, n: plano ? n : 0, rojas };
}

/* Todos los versiculos del libro: Map 'cap.verso' → { plano, n, rojas } */
const TITULOS = /^\\(?:s\d?|ms\d?|mr|r|sr|sp|d|b|cl|cp|qa|h|mt\d?|toc\d|rem)(?=\s|$).*$/gm;
export function versosDeUsfm(fuente, { titulos = false } = {}) {
  let src = String(fuente).replace(/\r/g, '').replace(/\\f [\s\S]*?\\f\*/g, '').replace(/\\x [\s\S]*?\\x\*/g, '');
  if (titulos) src = src.replace(TITULOS, '');
  const trozos = src.split(MARCA);
  const crudos = new Map();
  let cap = 0, rojo = false, actual = null;
  for (let i = 0; i < trozos.length; i++) {
    const t = trozos[i];
    if (i % 2 === 1) {
      const m = t.slice(1);
      /* La marca se come el espacio que la sigue (las de cierre, «\w*», no) */
      if (!m.endsWith('*') && typeof trozos[i + 1] === 'string') trozos[i + 1] = trozos[i + 1].replace(/^ /, '');
      if (m === 'c' || m === 'v') {
        const num = (titulos && m === 'v' ? /^\s*(\d{1,3})(?:-(\d{1,3}))?(?=\s|$)/ : /^\s*(\d{1,3})(?=\s|$)/).exec(trozos[i + 1] || '');
        if (!num) throw new Error(`\\${m} sin numero`);
        trozos[i + 1] = trozos[i + 1].slice(num[0].length).replace(/^ /, '');
        const k = Number(num[1]);
        if (m === 'c') {
          if (k < 1 || k > CAPS_MAX) throw new Error(`capitulo ${k} fuera de rango`);
          cap = k; actual = null; rojo = false;
        } else {
          if (!cap || k < 1 || k > VERSOS_MAX) throw new Error(`versiculo ${cap}:${k} fuera de rango`);
          const clave = `${cap}.${k}`;
          if (crudos.has(clave)) throw new Error(`versiculo ${clave} repetido`);
          actual = [];
          if (num[2]) {
            const h = Number(num[2]);
            if (h <= k || h > VERSOS_MAX) throw new Error(`versiculos unidos ${cap}:${k}-${h} raros`);
            actual.hasta = h;
          }
          crudos.set(clave, actual);
        }
        continue;
      }
      if (m === 'wj' || m === '+wj') rojo = true;
      else if (m === 'wj*' || m === '+wj*') rojo = false;
      continue;
    }
    /* «palabra|strong="G1234"» antes de su cierre: solo la palabra */
    if (actual) actual.push({ t: t.replace(/\|[^\\]*$/, ''), r: rojo });
  }
  const salida = new Map();
  for (const [k, partes] of crudos) salida.set(k, { ...versoDe(partes), ...(partes.hasta ? { hasta: partes.hasta } : {}) });
  return salida;
}

/* Como esta puesto lo que dice Jesus en un versiculo a medias: [antes, rojas, despues, cita].
     antes    frases que dicen otros (o el narrador) antes de que hable Jesus
     rojas    frases de su primer tramo
     despues  frases desde que calla hasta el final, o -1 si habla hasta el final
     cita     1 si otro lo esta citando («¿Quién es el que te dijo, ‘Toma tu lecho…’?»: su tramo abre con comilla simple)
   Una frase = una palabra que termina en . ? ! (aunque la siga una comilla). Sirve a la Reina-Valera, que no trae marcas
   (biblia/rojo.js). null si no habla, o si habla todo el versiculo. */
const CIERRA = /[.?!][”’"»)]*$/;
export function frasesDeVerso({ plano, n, rojas }) {
  if (!rojas.length || rojas.length === n) return null;
  const palabras = plano.split(' ');
  let fin = 0;
  while (fin + 1 < rojas.length && rojas[fin + 1] === rojas[fin] + 1) fin++;
  const cuenta = (lista) => lista.filter((w) => CIERRA.test(w)).length;
  return [
    cuenta(palabras.slice(0, rojas[0] - 1)),
    cuenta(palabras.slice(rojas[0] - 1, rojas[fin])),
    rojas[fin] === n ? -1 : cuenta(palabras.slice(rojas[fin])),
    /^‘/.test(palabras[rojas[0] - 1]) ? 1 : 0
  ];
}

/* Numeros seguidos en tramos: [3,4,5,9] → '3-5,9'. Con `hasta` (las palabras del versiculo), el tramo que llega al final se
   escribe abierto: '6-' (desde la 6 hasta la ultima). */
export function tramos(numeros, hasta = 0) {
  const l = [...new Set(numeros)].filter((x) => Number.isInteger(x) && x > 0).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < l.length;) {
    let j = i;
    while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++;
    const a = l[i], b = l[j];
    out.push(hasta && b === hasta && a < b ? `${a}-` : a === b ? String(a) : `${a}-${b}`);
    i = j + 1;
  }
  return out.join(',');
}
