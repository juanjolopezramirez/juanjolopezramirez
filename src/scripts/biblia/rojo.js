/* LAS PALABRAS DE JESUS EN ROJO (puro: entra el texto de un versiculo, salen sus trozos; quien pinta usa textContent).

     tramosDeJesus(texto, { version, libro, cap, v, hasta? }) → null | [{ t, rojo }]     un versiculo de la Biblia del sitio (el lector)
     rojoDePasaje(texto, ref, idioma)                 → null | [{ t, rojo }]     el texto de un autor (el Taller y su PDF)

   Los datos (biblia/jesus.js) salen de la World English Bible de eBible.org, que marca lo que dice Jesus. El texto de la Biblia
   nunca se cambia: el rojo va APARTE, por versiculo y, en la WEB y la ONBV, por palabra (el nombre de la WEB exige no tocar el texto).
     - World English Bible: palabra por palabra (PALABRAS_WEB), o el versiculo entero.
     - Biblica Open Nueva Biblia Viva (ONBV): trae sus PROPIAS marcas \wj: palabra por palabra (PALABRAS_ONBV), pero solo en los
       versiculos donde la lista de Jesus del sitio (la de la WEB) tambien lo da por suyo, para que el rojo y el filtro «¿Quién habla?»
       cuenten lo mismo; '0' = ella no lo marca ahi: nada. Un versiculo unido («11-12») se mira con todos sus numeros (`hasta`).
     - Reina-Valera 1909 y La Biblia en Español Sencillo (BES) (no traen marcas): el versiculo entero; si en la WEB Jesus habla a
       medias, desde los dos puntos que lo anuncian («Respondió Jesús, y díjole: ¿Tú eres…?», «dijo: «…», «dijo: ―…») hasta donde
       vuelven a hablar otros, contando frases como en la WEB (FRASES_WEB). Si no se sabe donde empieza o termina, nada.
     - En un capitulo que la version y la WEB numeran distinto (versos.js, MENOS) tampoco: el versiculo podria ser otro.
   Lo que nunca se hace: pintar de rojo lo que no se sabe. Antes nada que mal pintado.
   null = nada en rojo. */
import { FRASES_WEB, JESUS, PALABRAS_ONBV, PALABRAS_WEB } from './jesus.js';
import { versosDe, versosEn } from './libros.js';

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

/* Las palabras de Jesus en ese versiculo de la ONBV: '' = todas, '0' = ninguna (ella no lo marca), o un tramo ('4-', '3-5,9') */
export const palabrasOnbv = (libro, cap, v) => propio(propio(propio(PALABRAS_ONBV, libro), cap), v) || '';

/* ¿Este capitulo lo numeran distinto la version y la WEB (la lista de Jesus va con los numeros de la WEB)? La WEB, nunca. */
const otraNumeracion = (version, libro, cap) => version !== 'web' && versosEn(libro, cap, version) !== versosEn(libro, cap, 'web');

/* Palabra por palabra (separadas por un espacio, como las conto el generador); los vecinos del mismo color van juntos */
function porPalabras(texto, partes) {
  const salida = [];
  texto.split(' ').forEach((w, i) => {
    const rojo = enTramos(partes, i + 1), t = (i ? ' ' : '') + w, ultimo = salida[salida.length - 1];
    if (ultimo && ultimo.rojo === rojo) ultimo.t += t; else salida.push({ t, rojo });
  });
  return salida;
}

/* Versiculos donde el corte por frases se ve mal en una version (revisados uno a uno contra las marcas de la ONBV): ahi, nada.
   BES Juan 16:18: «Decían, pues: ¿Qué significa esto de un poco de tiempo?»: la cita de Jesus («un poco de tiempo») va DENTRO de la
   pregunta de los discipulos y el texto no trae otro dos puntos que la anuncie; el corte por frases pintaria toda su pregunta. */
const NO_PINTAR = { bes: { JHN: { 16: [18] } } };
const noPintar = (version, libro, cap, v) => (propio(propio(propio(NO_PINTAR, version), libro), cap) || []).includes(v);

export function tramosDeJesus(texto, { version, libro, cap, v, hasta } = {}) {
  if (typeof texto !== 'string' || !texto) return null;
  if (version === 'onbv') {
    /* Un versiculo unido («11-12») es de Jesus si lo es cualquiera de sus numeros; la palabra la dicen las marcas de la ONBV */
    const fin = Number.isInteger(v) && Number.isInteger(hasta) && hasta > v && hasta - v <= 60 ? hasta : v;
    let suyo = false;
    for (let k = v; k <= fin && !suyo; k++) suyo = esDeJesus(libro, cap, k);
    if (!suyo || otraNumeracion(version, libro, cap)) return null;
    const propias = palabrasOnbv(libro, cap, v);
    if (propias === '0') return null;
    return propias ? porPalabras(texto, propias) : [{ t: texto, rojo: true }];
  }
  if (!esDeJesus(libro, cap, v)) return null;
  const partes = palabrasWeb(libro, cap, v);
  if (version === 'web') return partes ? porPalabras(texto, partes) : [{ t: texto, rojo: true }];
  if ((version !== 'rv1909' && version !== 'bes') || otraNumeracion(version, libro, cap) || noPintar(version, libro, cap, v)) return null;
  return partes ? porFrases(texto, libro, cap, v, 'es') : [{ t: texto, rojo: true }];
}

/* Un versiculo donde Jesus habla a medias, en un texto sin marcas: se busca su parte por frases. Como esta puesto en la WEB:
   [frases de otros antes, frases suyas, frases despues (-1: hasta el final), 1 si otro lo cita]. Cuando algo no cuadra, no se
   pinta: mejor quedarse corto que pintar a otro. `lengua`: 'es' (Jesus empieza tras los dos puntos que lo anuncian, como en
   la Reina-Valera) o 'en' (empieza en la comilla que abre, como en la WEB; la comilla va en rojo). */
const CIERRES = /^[”’"»]*/;
/* Los dos puntos que anuncian lo que dice: seguidos de un espacio, de una raya de dialogo o de una comilla que abre («dijo: ―Te…»,
   «dijo:—Te…», «dijo: «Que…», «dijo: “Que…»). Devuelve el primero (o el ultimo, si otro lo cita) entre `desde` y `hasta`, o -1. */
const ANUNCIO = /:(?= |\u00a0|[—―«“])/g;
function dosPuntos(texto, desde, hasta, ultimo) {
  let r = -1;
  for (const m of texto.matchAll(ANUNCIO)) {
    if (m.index < desde) continue;
    if (m.index > hasta) break;
    r = m.index;
    if (!ultimo) break;
  }
  return r;
}
function porFrases(texto, libro, cap, v, lengua) {
  const partes = palabrasWeb(libro, cap, v);
  const f = propio(propio(propio(FRASES_WEB, libro), cap), v) || [0, 0, -1, 0];
  if (!Array.isArray(f) || f.length !== 4 || !f.every(Number.isInteger)) return null;
  const [antes, suyas, despues, cita] = f;
  const puntos = [...texto.matchAll(/[.?!]+/g)];
  const tras = (m) => m.index + m[0].length;
  /* Empieza en lo que lo anuncia («…y díjole: ¿Tú eres…?», «…answered him, “Are you…»), despues de lo que dijeron otros
     («Pedro le dice: De los extraños. Jesús le dijo: …»). Si otro lo esta citando, en lo ultimo antes de cerrar la frase
     («¿Quién es el que te dijo: Toma tu lecho y anda?»). */
  let ini = 0;
  if (!enTramos(partes, 1)) {
    if (antes < 0 || antes > puntos.length) return null;
    const desde = antes ? tras(puntos[antes - 1]) : 0, hasta = antes < puntos.length ? puntos[antes].index : texto.length;
    let i;
    if (lengua === 'en') {
      const tramo = texto.slice(desde, hasta);
      /* Solo una comilla que ABRE: al principio o tras un espacio, y pegada a lo que sigue. Con comillas rectas, la que cierra lo
         que dijo otro (‘…Rabbi?" When he came…’) no cuenta. */
      const abre = cita ? /(?:^|(?<=[\s(—–]))‘(?=\S)/g : /(?:^|(?<=[\s(—–]))[“"](?=\S)/g;
      const todas = [...tramo.matchAll(abre)];
      const j = !todas.length ? -1 : cita ? todas[todas.length - 1].index : todas[0].index;
      i = j < 0 ? -1 : desde + j;
      if (i < desde || i >= hasta) return null;
      ini = i;
    } else {
      i = dosPuntos(texto, desde, hasta, cita);
      if (i < desde || i >= hasta) return null;
      ini = i + 1;
    }
  }
  /* Termina donde al versiculo le quedan las mismas frases que en la WEB (las de otros: «Y luego su lepra fué limpiada.»): se
     cuenta desde el final porque lo de Jesus no siempre se parte igual («I want to. Be made clean.» / «Quiero; sé limpio.»).
     La comilla que cierra va con el. Si su parte en rojo tuviera aqui MAS frases que alli, el corte cayo mal: nada. */
  let fin = texto.length;
  if (despues >= 0) {
    if (despues < 1) return null;
    const q = puntos[puntos.length - despues - 1];
    if (!q || q.index < ini) return null;
    fin = tras(q);
    fin += CIERRES.exec(texto.slice(fin))[0].length;
    if ((texto.slice(ini, fin).match(/[.?!]+/g) || []).length > suyas) return null;
  }
  return [{ t: texto.slice(0, ini), rojo: false }, { t: texto.slice(ini, fin), rojo: true }, { t: texto.slice(fin), rojo: false }].filter((x) => x.t);
}

/* EL TEXTO DE UN AUTOR (el «Pasaje bíblico» del Taller): no se sabe de que traduccion es, asi que el versiculo entero o, si
   Jesus habla a medias, por frases en la lengua del libro. Una Biblia en español cuenta como la Reina-Valera: en un capitulo
   que numera distinto, nada. */
export function tramosDeTexto(texto, { idioma, libro, cap, v } = {}) {
  if (typeof texto !== 'string' || !texto.trim() || !esDeJesus(libro, cap, v)) return null;
  const lengua = idioma === 'en' ? 'en' : 'es';
  if (lengua === 'es' && otraNumeracion('rv1909', libro, cap)) return null;
  return palabrasWeb(libro, cap, v) ? porFrases(texto, libro, cap, v, lengua) : [{ t: texto, rojo: true }];
}

/* Los versiculos de una referencia ya leida ({ libro, cap, v1, v2, cap2 }, biblia/referencias.js), en orden; null si no existe
   o pasa de VERSOS_PASAJE_MAX (un pasaje del Taller cabe en una pagina). */
export const VERSOS_PASAJE_MAX = 200;
function versosDeRef(ref) {
  if (!ref || typeof ref !== 'object' || !Number.isInteger(ref.cap)) return null;
  const c2 = Number.isInteger(ref.cap2) ? ref.cap2 : ref.cap, lista = [];
  for (let c = ref.cap; c <= c2; c++) {
    const n = versosDe(ref.libro, c);
    if (!n) return null;
    const a = c === ref.cap && Number.isInteger(ref.v1) ? ref.v1 : 1;
    const b = c === c2 && Number.isInteger(ref.v2) ? Math.min(ref.v2, n) : n;
    for (let v = a; v <= b; v++) {
      lista.push({ cap: c, v });
      if (lista.length > VERSOS_PASAJE_MAX) return null;
    }
  }
  return lista;
}

/* El «Pasaje bíblico» del Taller: el texto lo escribe el autor, asi que se alinea por su referencia.
     - un solo versiculo: todo el texto es ese versiculo;
     - tantos renglones con texto como versiculos: el renglon i es el versiculo i;
     - si no: en rojo solo si Jesus dice entero cada versiculo; si no, nada (no se sabe que renglon es cual).
   → null | [{ t, rojo }] (los saltos de renglon van en los trozos, tal cual). El hebreo no pasa por aqui. */
export function rojoDePasaje(texto, ref, idioma) {
  if (typeof texto !== 'string' || !texto.trim()) return null;
  const versos = versosDeRef(ref);
  if (!versos || !versos.length) return null;
  const libro = ref.libro;
  const de = (t, x) => tramosDeTexto(t, { idioma, libro, cap: x.cap, v: x.v });
  let salida;
  if (versos.length === 1) salida = de(texto, versos[0]);
  else {
    const renglones = texto.split('\n');
    if (renglones.filter((r) => r.trim()).length === versos.length) {
      let k = 0;
      salida = [];
      renglones.forEach((r, i) => {
        if (i) salida.push({ t: '\n', rojo: false });
        salida.push(...((r.trim() && de(r, versos[k++])) || [{ t: r, rojo: false }]));
      });
    } else {
      const entero = (x) => esDeJesus(libro, x.cap, x.v) && !palabrasWeb(libro, x.cap, x.v) && (idioma === 'en' || !otraNumeracion('rv1909', libro, x.cap));
      salida = versos.every(entero) ? [{ t: texto, rojo: true }] : null;
    }
  }
  if (!salida || !salida.some((x) => x.rojo)) return null;
  /* Los vecinos del mismo color, juntos */
  const juntos = [];
  for (const x of salida) {
    if (!x.t) continue;
    const u = juntos[juntos.length - 1];
    if (u && u.rojo === x.rojo) u.t += x.t; else juntos.push({ ...x });
  }
  return juntos;
}
