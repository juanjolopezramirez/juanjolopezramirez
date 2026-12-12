/* LAS NOTAS DE UN LIBRO DEL TALLER: una palabra con su definicion o una cita biblica, marcadas sobre cualquier trozo de
   texto (marcas `definicion` y `citaBiblica` del editor, nodos/notas.js). En el PDF salen como el enlace /nota/#n=… que el
   lector ya entiende (lector/notaEnPdf.js). UNA sola regla para el Taller y el lector: `limpiarNota`.

     marca   { type: 'definicion',  attrs: { t, d?, r?: { a, y, ti, f, u } , rf?, ft?, fd? } }
             { type: 'citaBiblica', attrs: { r: 'JER.1.4-5', x?, rv? } }

   El idioma (`l`) no se guarda en la marca: es el del libro y se pone al sacar el PDF. La letra de los versiculos (`fv`)
   tampoco: es UNA para todo el libro (ConfigPagina.notas.letraVersos) y va en cada cita al sacar el PDF. Lo mismo el ESTILO de
   las notas (sus colores por tema y sus efectos: ConfigPagina.notas), que va en cada nota como cl/cd/ee/el (estiloDeNotas).
   Puro: sin pagina, sin red. */
import { enlaceDeNota, fuenteValida, limpiarNota, parDeColores, entradaValida, bucleValido, pesoMasCercano } from '../../lector/notaEnPdf.js';
import { sellosDeResalte, resalteDeLibro, cssImpreso } from '../../lector/resalteNota.js';
import { esOscuro, leerColor } from '../../lector/colorNota.js';
import { canonica, deCanonica, leerReferencias, rotulo } from '../../biblia/referencias.js';
import { VOCES_A_MANO } from './voces.js';
import { letrasDePasaje } from './vocesPasaje.js';

export const TIPO_DE_MARCA = Object.freeze({ definicion: 'd', citaBiblica: 'c' });
export const MARCA_DE_TIPO = Object.freeze({ d: 'definicion', c: 'citaBiblica' });
export const esMarcaNota = (type) => type === 'definicion' || type === 'citaBiblica';
const objeto = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const idiomaLibro = (l) => (l === 'en' ? 'en' : 'es');

/* LA LETRA DE LOS VERSICULOS de un libro nuevo, si el autor no eligio otra. Se ESCRIBE en cada cita al sacar el PDF: un PDF
   de antes, sin `fv`, se sigue viendo con la de siempre (Young Serif), y uno nuevo no depende de lo que el lector suponga. */
export const LETRA_VERSOS = 'bricolage-grotesque';
export const letraDeVersos = (v) => (fuenteValida(v) ? v : LETRA_VERSOS);

/* EL GROSOR DE LAS NOTAS DE UN LIBRO: ConfigPagina.notas.pesos, cuatro cifras (grosor / 100; 0 = el de siempre) en este
   orden. pesosDeLibro('7030') -> [700, 0, 300, 0]; cadenaDePesos([700, 0, 300, 0]) -> '7030' (todo en cero: ''). */
export const ORDEN_PESOS = Object.freeze(['tituloRef', 'versos', 'tituloDef', 'textoDef']);
export function pesosDeLibro(s) {
  return typeof s === 'string' && /^[0-9]{4}$/.test(s) ? Array.from(s, (c) => Number(c) * 100) : [0, 0, 0, 0];
}
export function cadenaDePesos(lista) {
  const cifras = [0, 1, 2, 3].map((i) => {
    const w = Array.isArray(lista) ? lista[i] : 0;
    return Number.isInteger(w) && w >= 100 && w <= 900 && w % 100 === 0 ? w / 100 : 0;
  }).join('');
  return cifras === '0000' ? '' : cifras;
}

/* EL ESTILO DE LAS NOTAS DE UN LIBRO, listo para cada nota: de ConfigPagina.notas -> { c: { cl?, cd?, ft?, wt?, wd? },
   d: { cl?, cd?, ft?, wt?, wd? }, ee?, el? } (c las citas, d las definiciones; ft la letra del titulo para todo el libro; wt / wd
   el grosor PEDIDO del titulo y del texto: cada nota lo acerca al que tiene su letra, notaDeMarca; h, hc, hz y hn como se MARCA
   la clase en la pagina: resaltado + papel oscuro del libro, lector/resalteNota.js, siempre presentes: sin pedir nada, las citas
   van en «Resaltador» amarillo y las definiciones en «Líneas»). Lo que falta no va: una nota sin estilo se ve como siempre. */
export function estiloDeNotas(notas) {
  const o = objeto(notas), col = objeto(o.colores), p = pesosDeLibro(o.pesos);
  const sellos = sellosDeResalte(resalteDeLibro(o.resalte), { oscuro: o.oscuro === true });
  const porTipo = (k, letra, wt, wd) => {
    const t = objeto(col[k]), salida = {};
    const cl = parDeColores(t.claro), cd = parDeColores(t.oscuro);
    if (cl) salida.cl = cl;
    if (cd) salida.cd = cd;
    if (fuenteValida(letra)) salida.ft = letra;
    if (wt) salida.wt = wt;
    if (wd) salida.wd = wd;
    Object.assign(salida, sellos[k === 'cita' ? 'c' : 'd']);
    return salida;
  };
  return { c: porTipo('cita', o.tituloRef, p[0], p[1]), d: porTipo('definicion', o.tituloDef, p[2], p[3]), ...(entradaValida(o.entrada) ? { ee: o.entrada } : {}), ...(bucleValido(o.bucle) ? { el: o.bucle } : {}) };
}

/* LO QUE IMPRIME EL PDF (y se ve en la mesa) con el resaltado del libro: el CSS que agrega cssLibro (hoja.js) al final. `notas`:
   ConfigPagina.notas. Solo el «Resaltador» imprime algo (su color plano); «Líneas» es la regla de siempre. Un libro mal armado da
   lo de siempre. */
export const cssResalteDeLibro = (notas) => { const o = objeto(notas); return cssImpreso(resalteDeLibro(o.resalte), { oscuro: o.oscuro === true }); };

/* La nota (limpia) que dice una marca, o null. `idioma`: el del libro (va como `l`). `fv`: la letra de los versiculos del
   libro (solo en una cita; una que no es de la lista se tira). `estilo`: el de estiloDeNotas (colores de su clase, efectos y
   la letra del titulo del libro: en una cita es la suya; en una definicion solo si ella no eligio una propia). El grosor va
   con la letra que de verdad usa la nota (la propia de la definicion o la del libro; fd; fv), el mas cercano que ella tenga;
   una letra de un solo grosor no lleva ninguno. `impreso`: la nota sale del TEXTO del libro, donde el PDF ya trae el marcador del
   «Resaltador» en la pagina (hb: el lector no lo pinta dos veces); en un area de nota o un pasaje no. `oscuro` (true / false): el
   papel de donde va la nota (el de su capitulo); sin el, el del libro (estilo.hn). `voces`: la cita esta junto a palabras
   marcadas a mano de quien dice ('d', 'je'…: citasConVoz); van en la nota como `j` y `vo`, para el filtro del Índice. */
export function notaDeMarca(m, idioma, { fv, estilo, impreso = false, oscuro, voces = '' } = {}) {
  const o = objeto(m), k = typeof o.type === 'string' && Object.hasOwn(TIPO_DE_MARCA, o.type) ? TIPO_DE_MARCA[o.type] : null;
  if (!k) return null;
  const a = objeto(o.attrs), e = objeto(estilo), deTipo = objeto(e[k]), vo = typeof voces === 'string' ? voces.replace('j', '') : '';
  const extra = { cl: deTipo.cl, cd: deTipo.cd, ee: e.ee, el: e.el, h: deTipo.h, hc: deTipo.hc, hz: deTipo.hz, hn: typeof oscuro === 'boolean' ? (oscuro ? 1 : undefined) : deTipo.hn, ...(impreso === true && deTipo.h === 'r' ? { hb: 1 } : {}) };
  const ft = k === 'd' ? (fuenteValida(a.ft) ? a.ft : deTipo.ft) : deTipo.ft;
  const pesos = { wt: pesoMasCercano(ft, deTipo.wt), wd: pesoMasCercano(k === 'd' ? a.fd : fv, deTipo.wd) };
  const n = limpiarNota({ ...(k === 'd' ? { t: a.t, d: a.d, r: a.r, rf: a.rf, ft, fd: a.fd } : { r: a.r, x: a.x, rv: a.rv, ft, fv, ...(vo !== voces && typeof voces === 'string' ? { j: 1 } : {}), ...(vo ? { vo } : {}) }), ...pesos, ...extra, v: 1, k, ...(idioma ? { l: idiomaLibro(idioma) } : {}) });
  return n;
}

/* De una nota limpia, la marca que se guarda (solo lo que hay, un objeto comun) */
export function marcaDeNota(nota) {
  const n = limpiarNota(nota);
  if (!n) return null;
  const attrs = {};
  const llaves = n.k === 'd' ? ['t', 'd', 'r', 'rf', 'ft', 'fd'] : ['r', 'x', 'rv'];
  for (const k of llaves) if (n[k] !== undefined) attrs[k] = n.k === 'd' && k === 'r' ? { ...n.r } : n[k];
  return { type: MARCA_DE_TIPO[n.k], attrs };
}

/* La marca limpia, o null si no es una nota (marcas.js la usa al guardar: una nota mala no se guarda).
   «Solo aquí» (`s: 1`, solo en una definicion): esa nota no entra en la Bóveda de palabras (boveda.js), porque ahi la palabra
   significa otra cosa. Es del Taller: se guarda con la marca, pero nunca llega a la nota del PDF (notaDeMarca no la lee). */
export const marcaLimpia = (m) => {
  const n = notaDeMarca(m), marca = n ? marcaDeNota(n) : null;
  if (marca && marca.type === 'definicion' && objeto(objeto(m).attrs).s === 1) marca.attrs.s = 1;
  return marca;
};

/* El enlace de la nota de una marca, o null (si no es nota, o no cabe en 8000 letras). `opciones`: { fv, estilo } (notaDeMarca).
   Una nota que llega justo al tope y no cabe con su estilo sale sin el: mejor la nota de siempre que la palabra sola. */
export const enlaceDeMarca = (m, idioma, opciones) => {
  const n = notaDeMarca(m, idioma, opciones);
  if (!n) return null;
  const href = enlaceDeNota(n);
  if (href || !opciones || !opciones.estilo) return href;
  const sin = notaDeMarca(m, idioma, { ...opciones, estilo: undefined });
  return sin ? enlaceDeNota(sin) : null;
};

/* EL ENLACE DE UNA NOTA TAL COMO LO LLEVA EL PDF DE UN LIBRO. `o`: las opciones de la hoja ({ idioma, notas }: el idioma del
   libro y ConfigPagina.notas). Una cita lleva la letra de los versiculos del libro (o la de los libros nuevos) y toda nota el
   estilo del libro; sin `o.notas`, sin letra ni estilo. Es lo mismo que hace TextoLibro con una nota del texto: un area sobre
   una pagina de PDF (NotaArea.js) y la referencia de un «Pasaje bíblico» (tipos/pasaje.js) salen con el mismo enlace.
   `voces`: quien habla en ese pasaje, marcado a mano (vocesPasaje.letrasDePasaje). */
export function enlaceDeMarcaEnLibro(m, o = {}, voces = '') {
  const x = objeto(o), libro = x.notas && typeof x.notas === 'object' ? x.notas : null;
  const fv = libro && objeto(m).type === 'citaBiblica' ? letraDeVersos(libro.letraVersos) : undefined;
  /* el papel del capitulo (`papelCapitulo`), si lo dice, decide el sello de papel oscuro; si no, el del libro */
  const papel = leerColor(x.papelCapitulo);
  return enlaceDeMarca(m, x.idioma, { fv, estilo: libro ? estiloDeNotas(libro) : undefined, voces, ...(papel ? { oscuro: esOscuro(papel) } : {}) });
}

/* UN «PASAJE BÍBLICO» (el bloque con su texto y su referencia, tipos/pasaje.js) TAMBIEN ES UNA CITA DEL LIBRO: su referencia
   («Juan 3:16») se lee como una referencia escrita a mano. La marca de su nota, o null si la referencia no se entiende o trae
   mas de una (entonces no sale en el indice: el panel lo dice). `idioma`: el del libro.
   La referencia pasa por la MISMA limpieza que al guardar el bloque (pasaje.datos: sin controles ni signos que den la vuelta al
   texto, 120 letras, un espacio): asi lo que cuenta el libro es lo que sale en el PDF. El nombre que se guarda (`x`) va sin el
   adorno de alrededor («— Juan 3:16», «(Juan 3:16)», «Juan 3:16.»). */
export const REFERENCIA_PASAJE_MAX = 120;
const rango = (a, b) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`;
/* Los mismos que quita pasaje.js (escritos por su numero: nada de esto se escribe a mano en el archivo) */
const QUITAR_REF = new RegExp(`[${rango(0, 8)}${rango(11, 31)}${String.fromCharCode(127)}${rango(0x202a, 0x202e)}${rango(0x2066, 0x2069)}${String.fromCharCode(0xfeff)}]`, 'g');
export const referenciaDePasaje = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(QUITAR_REF, '').trim().slice(0, REFERENCIA_PASAJE_MAX).replace(/\s+/g, ' ') : '');
const sinAdorno = (r) => r.replace(/^[\s—–\-(\[«"“]+/u, '').replace(/[\s)\]»"”.,;:]+$/u, '');
export function marcaDePasaje(attrs, idioma) {
  const ref = referenciaDePasaje(objeto(attrs).referencia);
  const c = ref ? citaEscrita(ref, idioma) : null;
  return c ? marcaLimpia({ type: 'citaBiblica', attrs: { r: c.r, x: sinAdorno(ref) || ref } }) : null;
}

/* LAS CITAS JUNTO A PALABRAS DE DIOS, DE JESUS O DEL ESPIRITU MARCADAS A MANO (voces.js). `linea`: lo que hay dentro de UN parrafo
   (n.content). Da un Map de los trozos de texto cuya cita cuenta en el filtro «¿Quién habla?» del Índice a sus voces ('d', 'je'…): la
   cita marcada encima de esas palabras o, si no hay, la mas cercana del mismo parrafo a VOZ_CERCA letras o menos (a igual
   distancia, la de despues: «Yo soy el camino» (Juan 14:6)). Una cita partida en varios trozos (una palabra en negrita) es una
   sola. Lo usan el PDF (TextoLibro) y la cuenta del libro (marcasDe): asi los dos escriben el mismo enlace. */
export const VOZ_CERCA = 120;
const NADA = new Map();
export function citasConVoz(linea) {
  const citas = [], dichos = VOCES_A_MANO.map(() => []);
  let pos = 0;
  for (const n of Array.isArray(linea) ? linea : []) {
    const o = objeto(n);
    if (o.type !== 'text' || typeof o.text !== 'string') continue;
    const marcas = Array.isArray(o.marks) ? o.marks : [], fin = pos + o.text.length;
    const cita = marcas.find((m) => objeto(m).type === 'citaBiblica'), r = cita ? objeto(cita.attrs).r : null;
    if (r && deCanonica(r)) {      // una cita mala no sale en el PDF: tampoco le quita el sitio a la de al lado
      const u = citas[citas.length - 1];
      if (u && u.r === r && u.b === pos) { u.b = fin; u.trozos.push(n); } else citas.push({ r, a: pos, b: fin, trozos: [n] });
    }
    VOCES_A_MANO.forEach((v, i) => {
      if (!marcas.some((m) => objeto(m).type === v.marca)) return;
      const suyos = dichos[i], u = suyos[suyos.length - 1];
      if (u && u.b === pos) u.b = fin; else suyos.push({ a: pos, b: fin });
    });
    pos = fin;
  }
  if (!citas.length || !dichos.some((d) => d.length)) return NADA;
  const salida = new Map();
  VOCES_A_MANO.forEach(({ letra }, cual) => {
    const poner = (c) => c.trozos.forEach((x) => { const ya = salida.get(x) || ''; if (!ya.includes(letra)) salida.set(x, ya + letra); });
    /* Las dos listas van en orden: `i` es la primera cita que termina despues de empezar lo marcado, y solo avanza */
    let i = 0;
    for (const j of dichos[cual]) {
      while (i < citas.length && citas[i].b <= j.a) i++;
      let k = i;
      while (k < citas.length && citas[k].a < j.b) poner(citas[k++]);
      if (k > i) continue;
      const despues = i < citas.length ? citas[i].a - j.b : Infinity, antes = i ? j.a - citas[i - 1].b : Infinity;
      if (Math.min(despues, antes) <= VOZ_CERCA) poner(despues <= antes ? citas[i] : citas[i - 1]);
    }
  });
  return salida;
}

/* Recorre el texto de los capitulos (el JSON del editor, o `{ doc }`) y da cada marca de nota que encuentra como [marca, impreso, voces]
   (impreso: sale del texto del libro, donde el PDF ya trae el marcador; un area o un pasaje no; voces: citasConVoz, o letrasDePasaje en un pasaje), EN EL ORDEN DEL
   LIBRO (capitulo por capitulo, de arriba abajo): la pila se llena al reves para sacar primero lo primero. Cuentan tambien las
   areas de nota de una pagina de PDF o de diseño y la referencia de un «Pasaje bíblico», con la misma limpieza que al sacar el
   PDF: de una pagina solo sus primeros OBJETOS_HOJA objetos (tipos/objetos.limpiarObjetos), y la nota del area limpia.
   Los pasajes: cada referencia se lee una vez (las repetidas salen de la memoria) y no mas de PASAJES_MAX. */
export const OBJETOS_HOJA = 200;
export const PASAJES_MAX = 2000;
function* marcasDe(contenidos, idioma) {
  const pila = [];
  const lista = Array.isArray(contenidos) ? contenidos : [];
  for (let i = lista.length - 1; i >= 0; i--) { const x = objeto(lista[i]); pila.push(objeto(x.doc || x)); }
  const leidas = new Map(), conVoz = new Map();
  let vistos = 0, pasajes = 0;
  while (pila.length && vistos < 200000) {
    const n = pila.pop();
    vistos++;
    if (n.type === 'text') { for (const m of Array.isArray(n.marks) ? n.marks : []) if (esMarcaNota(objeto(m).type)) yield [m, true, conVoz.get(n)]; continue; }
    if (n.type === 'paginaLibre') {
      const objetos = objeto(n.attrs).objetos;
      for (const o of Array.isArray(objetos) ? objetos.slice(0, OBJETOS_HOJA) : []) {
        if (objeto(o).tipo !== 'nota') continue;
        const m = marcaLimpia(o.marca);
        if (m) yield [m, false];
      }
      continue;
    }
    if (n.type === 'pasaje') {
      const ref = referenciaDePasaje(objeto(n.attrs).referencia);
      if (!ref) continue;
      if (!leidas.has(ref)) { if (pasajes >= PASAJES_MAX) continue; pasajes++; leidas.set(ref, marcaDePasaje({ referencia: ref }, idioma)); }
      const m = leidas.get(ref);
      if (m) yield [m, false, letrasDePasaje(n.attrs)];
      continue;
    }
    if (!Array.isArray(n.content)) continue;
    for (const [x, voces] of citasConVoz(n.content)) conVoz.set(x, voces);
    for (let i = n.content.length - 1; i >= 0; i--) pila.push(objeto(n.content[i]));
  }
}

/* Los enlaces de nota distintos que deberia llevar el PDF de estos capitulos. `opciones`: { fv, estilo }, la misma letra de
   versiculos y el mismo estilo que lleva el PDF (asi la cuenta de «Compartir» sale igual que la del PDF) */
export function hrefsDeNotas(contenidos, idioma, opciones) {
  const salida = new Set();
  for (const [m, impreso, voces] of marcasDe(contenidos, idioma)) { const h = enlaceDeMarca(m, idioma, { ...opciones, impreso, voces }); if (h) salida.add(h); }
  return salida;
}

/* ¿Hay alguna cita biblica en las notas de estos capitulos? (la linea de la Biblia digital en la pagina de creditos) */
export function hayCitas(contenidos, idioma) {
  for (const [m] of marcasDe(contenidos, idioma)) if (objeto(m).type === 'citaBiblica' && marcaLimpia(m)) return true;
  return false;
}

/* La version recomendada que propone el editor para una cita nueva: la que MAS usan las citas del libro; si dos empatan, la
   de la cita que va mas adelante en el libro (la ultima nota en el orden del libro). '' si ninguna cita tiene version. */
export function versionDelLibro(contenidos) {
  const cuenta = new Map(), ultimaVez = new Map();
  let i = 0;
  for (const [m] of marcasDe(contenidos)) {
    const n = notaDeMarca(m);
    i++;
    if (n && n.k === 'c' && n.rv) { cuenta.set(n.rv, (cuenta.get(n.rv) || 0) + 1); ultimaVez.set(n.rv, i); }
  }
  let mejor = '';
  for (const [v, c] of cuenta) {
    const b = cuenta.get(mejor) || 0;
    if (c > b || (c === b && ultimaVez.get(v) > (ultimaVez.get(mejor) || 0))) mejor = v;
  }
  return mejor;
}

/* EL TEXTO ELEGIDO Y DONDE ESTA CADA LETRA. `trozos`: [{ texto, pos }] en orden (pos = donde empieza ese texto en el
   documento) o { corte: true } entre dos bloques. Devuelve { texto, mapa } con mapa[i] = posicion de la letra i (-1 en un corte). */
export function textoConMapa(trozos) {
  let texto = '';
  const mapa = [];
  for (const t of Array.isArray(trozos) ? trozos : []) {
    if (!t) continue;
    if (t.corte) { texto += '\n'; mapa.push(-1); continue; }
    if (typeof t.texto !== 'string' || !Number.isInteger(t.pos)) continue;
    for (let i = 0; i < t.texto.length; i++) { texto += t.texto[i]; mapa.push(t.pos + i); }
  }
  return { texto, mapa };
}

/* Las citas del texto elegido (`leerReferencias`, no el modo «auto»: el autor ya eligio). Cada una con su tramo en el
   documento: [{ desde, hasta, r, x, texto }]. Una que cruza de un bloque a otro, o cuyas letras no van seguidas, se salta.
   `x` dice siempre la referencia entera: en «Mateo 3:17 y 4:3» la segunda es solo «4:3» en el texto, y su nota se llama
   «Mateo 4:3» (sin el nombre del libro en lo escrito, se usa el de la cita, en el idioma del libro). */
export const SELECCION_MAX = 50000;
export function citasDeSeleccion(texto, mapa, idioma) {
  const salida = [];
  /* Mas de SELECCION_MAX letras no se leen: nadie marca un capitulo entero como cita */
  if (typeof texto !== 'string' || texto.length > SELECCION_MAX || !Array.isArray(mapa)) return salida;
  for (const ref of leerReferencias(texto, { idioma: idiomaLibro(idioma) })) {
    const r = canonica(ref);
    if (!r || ref.hasta <= ref.desde) continue;
    const tramo = mapa.slice(ref.desde, ref.hasta);
    if (tramo.some((p, i) => p < 0 || (i > 0 && p !== tramo[i - 1] + 1))) continue;
    const escrito = ref.texto.replace(/\s+/g, ' ').trim();
    const x = /\p{L}/u.test(escrito) ? escrito : rotulo(ref, idiomaLibro(idioma)) || escrito;
    salida.push({ desde: tramo[0], hasta: tramo[tramo.length - 1] + 1, r, x, texto: ref.texto });
  }
  return salida;
}

/* Como se lee una referencia escrita a mano («Jer 1:4-5» → la canonica y su nombre); null si no se entiende o trae mas de una */
export function citaEscrita(texto, idioma) {
  const refs = leerReferencias(String(texto || '').slice(0, 200), { idioma: idiomaLibro(idioma) });
  if (refs.length !== 1) return null;
  const r = canonica(refs[0]);
  return r ? { r, nombre: rotulo(refs[0], idiomaLibro(idioma)) } : null;
}
