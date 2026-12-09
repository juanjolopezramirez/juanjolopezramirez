/* LOS EFECTOS DE LOS BOTONES DEL LIBRO, la regla (etapa E1 del plan pendientes/efectos-botones/plan-2026-12-08.md): como avisa
   un boton del libro (el objeto «Botón» del Taller) que se le puede dar clic y que hace. Puro: sin pagina, sin red, y sin nada que
   importar. Lo usan el Taller (la cadena del libro y el sello de cada enlace, tipos/boton.js y ConfigPagina.js) y, despues, el
   lector (lo que lee de cada enlace y las capas que dibuja). El prototipo aprobado: pendientes/efectos-botones/prototipo.html.

   LO QUE SE VE (decidido por Juanjo sobre el prototipo, 2026-12-08; lo dibuja el lector, no esta aqui):
     - En reposo, al lado de cada boton, una instruccion corta: «Haz clic para…» (con raton) o «Toca para…» (en tacto), y lo que
       hace: copiar · copiar el prompt · abrir la pagina web · ir a la pagina N. Despues del toque la instruccion se va y queda
       la respuesta («Copiado», «Prompt copiado», «Se abrio en otra pestaña»).
     - Dos anillos de oro, una vez por boton y por visita, cuando llega la pagina, en orden de lectura. Con «menos movimiento»
       no hay anillos y la instruccion se queda.
     Eso es lo RECOMENDADO. Lo unico que el autor puede cambiar (ventana del Taller, etapa E3) es, por categoria, apagar la
     instruccion y apagar los anillos. Por eso aqui solo hay dos interruptores por categoria.

   LAS CATEGORIAS, en este orden: texto (copiar un texto) · prompt (copiar un prompt) · web (abrir una pagina web) · pagina (ir a una
   pagina del libro: etapa E5, reservada; aqui solo tiene su sitio, ningun boton la usa todavia).

   EL LIBRO lo guarda en `ConfigPagina.notas.botones`: cuatro cifras, una por categoria, de 0 a 3. Cada cifra suma 1 si se APAGA la
   instruccion y 2 si se APAGAN los anillos: 0 = lo recomendado (las dos), 1 = sin instruccion, 2 = sin anillos, 3 = ninguna. Asi
   «0000» es lo recomendado y no se guarda (queda ''), y una categoria nueva que se agregue al final nace con su 0. Lo que no son
   exactamente cuatro cifras 0-3 se tira entero, no se arregla a medias.

   EL BOTON lo lleva sellado en su enlace, dentro del aspecto (lector/botonEnPdf.js), igual que las notas llevan el suyo, asi sirve
   en un enlace privado y en un libro de Recursos sin pedir nada a la base:
     q   «p» si copia un PROMPT (sin `q`, copia un texto; un enlace a /ir/ es siempre una pagina web)
     ef  la cifra de su categoria (0-3). Lo lleva TODO boton que sale de un libro de ahora. Un enlace sin `ef` es de antes (o de
         quien arma nodos sin libro): el lector lo ve como siempre, sin instruccion ni anillos.
   Todo lo que llega se trata como hostil: una `q` que no sea «p» o un `ef` que no sea un entero de 0 a 3 se tira. */

export const CATEGORIAS = Object.freeze(['texto', 'prompt', 'web', 'pagina']);
export const SIN_INSTRUCCION = 1;
export const SIN_ANILLOS = 2;
export const EFECTO_MAX = SIN_INSTRUCCION + SIN_ANILLOS;
const CADENA = /^[0-3]{4}$/;

const propia = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const cifra = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= EFECTO_MAX;

/* ---- La categoria de un boton ---- */
/* Un boton del Taller (con `accion` y `que`): 'texto' | 'prompt' | 'web', o '' si no es ninguno que conozcamos */
export function categoriaDeBoton(o) {
  if (!objeto(o) || !propia(o, 'accion')) return '';
  if (o.accion === 'copiar') return propia(o, 'que') && o.que === 'prompt' ? 'prompt' : 'texto';
  return o.accion === 'enlace' ? 'web' : '';
}
/* Un enlace del PDF: `clase` es 'copiar' o 'ir' (los dos que lee botonEnPdf.js) y `aspecto` lo que trae (o null) */
export function categoriaDeEnlace(clase, aspecto) {
  if (clase === 'ir') return 'web';
  if (clase !== 'copiar') return '';
  return objeto(aspecto) && propia(aspecto, 'q') && aspecto.q === 'p' ? 'prompt' : 'texto';
}

/* ---- La cadena del libro ---- */
/* De la cadena a { texto, prompt, web, pagina }, cada una de 0 a 3. Lo que no se entiende es todo en 0 (lo recomendado). */
export function deLibro(cadena) {
  const s = typeof cadena === 'string' && CADENA.test(cadena) ? cadena : '0000';
  return Object.fromEntries(CATEGORIAS.map((c, i) => [c, Number(s[i])]));
}
/* De { texto, prompt, web, pagina } a la cadena; '' si es lo recomendado (un libro que no pidio nada no gasta ni un byte) */
export function aCadena(efectos) {
  const e = objeto(efectos) ? efectos : {};
  const s = CATEGORIAS.map((c) => (propia(e, c) && cifra(e[c]) ? e[c] : 0)).join('');
  return s === '0000' ? '' : s;
}
export const limpiar = (cadena) => aCadena(deLibro(cadena));

/* ---- Lo que se sella en cada enlace ---- */
/* Por categoria: { q?, ef }. Una copia nueva cada vez (nadie comparte lo que otro puede cambiar). */
export function sellos(cadena) {
  const e = deLibro(cadena);
  return Object.fromEntries(CATEGORIAS.map((c) => [c, { ...(c === 'prompt' ? { q: 'p' } : {}), ef: e[c] }]));
}
/* El sello de UNA categoria. Con `cadena` undefined (quien arma nodos sin un libro) no hay `ef`: no se sabe que quiere el libro, y
   el boton sale como siempre; solo el prompt dice que es prompt. Una categoria que no existe no lleva sello. */
export function sello(categoria, cadena) {
  if (typeof categoria !== 'string' || !CATEGORIAS.includes(categoria)) return {};
  if (cadena === undefined) return categoria === 'prompt' ? { q: 'p' } : {};
  return sellos(cadena)[categoria];
}

/* Lo que de verdad vale de lo que trae un enlace (botonEnPdf.limpiarAspectoBoton): { q?, ef? }. Solo lo propio, nunca lo heredado. */
export function limpiarSello(x) {
  const s = {};
  if (!objeto(x)) return s;
  if (propia(x, 'q') && x.q === 'p') s.q = 'p';
  if (propia(x, 'ef') && cifra(x.ef)) s.ef = x.ef;
  return s;
}

/* ---- Lo que lee el lector ---- */
/* De un aspecto ya limpio: null si el boton es de antes (sin `ef`), o { instruccion, anillos } (lo que el libro quiere) */
export function deSello(x) {
  const s = limpiarSello(x);
  if (s.ef === undefined) return null;
  return { instruccion: (s.ef & SIN_INSTRUCCION) === 0, anillos: (s.ef & SIN_ANILLOS) === 0 };
}
/* Las capas que se dibujan junto a un boton: { categoria, instruccion, anillos }. Sin sello (un boton de antes) o sin categoria,
   ninguna. Con «menos movimiento» (`reducido`) no hay anillos, y la instruccion se queda. */
export function capasDe(categoria, selloLeido, { reducido = false } = {}) {
  const c = typeof categoria === 'string' && CATEGORIAS.includes(categoria) ? categoria : '';
  const s = objeto(selloLeido) ? selloLeido : null;
  if (!c || !s) return { categoria: c, instruccion: false, anillos: false };
  return { categoria: c, instruccion: s.instruccion === true, anillos: s.anillos === true && reducido !== true };
}

/* ---- El nombre de un boton para quien no ve (etapa E2) ---- */
/* `b`: un boton del PDF como lo lee gemeloBoton.botonDeEnlace: { tipo: 'copia' | 'ir', url?, aspecto }. `tl(k)`: los textos del lector
   (site.js), con «lector.» ya puesto. Un boton de antes (sin `ef`) se llama como siempre: su texto, «Copiar mensaje» o, el de ir, a
   donde lleva. Uno de ahora dice ademas lo que hace aunque su texto no lo diga («Copiar: Estudiar Juan 15», «Copiar prompt: …»), y
   si su texto ya empieza con el verbo no se repite (nada de «Copiar: Copiar la oración»). Despues del toque la instruccion de al lado
   se va, y el nombre del boton sigue diciendo lo que hace. Los huecos se llenan con una funcion, y primero el del dominio: un «{u}»,
   un «{t}» o un «$&» escrito en el boton se queda como texto. */
const VERBO_COPIAR = /^(?:copiar|copy)(?:\s|$)/i;
const VERBO_PROMPT = /^(?:copiar|copy)\s+(?:el\s+|the\s+)?prompt(?:\s|$)/i;
export function nombreDeBoton(b, tl) {
  const dice = typeof tl === 'function' ? tl : (k) => k;
  const lleno = (plantilla, t) => String(plantilla).replace('{t}', () => t);
  if (!objeto(b)) return '';
  const a = objeto(b.aspecto) ? b.aspecto : null;
  const x = a && typeof a.x === 'string' ? a.x : '';
  const nuevo = !!a && propia(a, 'ef') && cifra(a.ef);
  if (b.tipo === 'copia') {
    if (!nuevo) return x || dice('copiarMsg');
    if (propia(a, 'q') && a.q === 'p') return x ? (VERBO_PROMPT.test(x) ? x : lleno(dice('efNomPrompt'), x)) : dice('efNomPromptSolo');
    if (!x) return dice('copiarMsg');
    return VERBO_COPIAR.test(x) ? x : lleno(dice('efNomTexto'), x);
  }
  let host = '';
  try { host = new URL(b.url).hostname; } catch { host = ''; }
  const plantilla = String(x ? dice('irBoton') : dice('irBotonSolo')).replace('{u}', () => host);
  return x ? lleno(plantilla, x) : plantilla;
}
