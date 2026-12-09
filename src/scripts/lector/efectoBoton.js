/* LOS EFECTOS DE LOS BOTONES DEL LIBRO, la regla (etapa E1 del plan pendientes/efectos-botones/plan-2026-12-08.md): como avisa
   un boton del libro (el objeto «Botón» del Taller) que se le puede dar clic y que hace. Puro: sin pagina, sin red, y sin nada que
   importar. Lo usan el Taller (la cadena del libro y el sello de cada enlace, tipos/boton.js y ConfigPagina.js) y, despues, el
   lector (lo que lee de cada enlace y las capas que dibuja). El prototipo aprobado: pendientes/efectos-botones/prototipo.html.

   LO QUE SE VE (decidido por Juanjo sobre el prototipo, 2026-12-08; lo dibuja el lector, no esta aqui):
     - En reposo, al lado de cada boton, una instruccion corta: «Haz clic para…» (con raton) o «Toca para…» (en tacto), y lo que
       hace: copiar · copiar el prompt · abrir la pagina web · ir a la pagina N. Despues del toque la instruccion se va y queda
       la respuesta («Copiado», «Prompt copiado», «Se abrio en otra pestaña»).
     - Dos anillos de oro, CADA vez que llega la pagina (tambien al volver a leerla), en orden de lectura, y un brillo dorado QUIETO y muy
       suave alrededor del boton mientras la pagina esta a la vista. Con «menos movimiento» no hay anillos, y la instruccion y el brillo se quedan.
     Eso es lo RECOMENDADO. Lo unico que el autor puede cambiar (ventana «Efectos…» del Taller, etapa E3) es, por categoria, apagar la
     instruccion y apagar las ondas (los anillos y el brillo, que van juntos). Por eso aqui solo hay dos interruptores por categoria (`interruptores`, `cadenaDeInterruptores`).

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
     ai  1 si el Taller dejo un renglon de AIRE debajo del boton, para que el lector dibuje ahi la instruccion cuando no cabe al lado
         (etapa E3; ver «El aire bajo un boton muy ancho»). Sin `ai`, un boton que solo deja sitio debajo no lleva instruccion.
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
  /* `ai`: el Taller dejo aire debajo del boton (ver «El aire»). Solo cuenta con un `ef` bueno y con la instruccion encendida: sin ella no hay para quien. */
  if (propia(x, 'ai') && x.ai === 1 && s.ef !== undefined && (s.ef & SIN_INSTRUCCION) === 0) s.ai = 1;
  return s;
}

/* ---- Lo que lee el lector ---- */
/* De un aspecto ya limpio: null si el boton es de antes (sin `ef`), o { instruccion, anillos } (lo que el libro quiere) */
export function deSello(x) {
  const s = limpiarSello(x);
  if (s.ef === undefined) return null;
  return { instruccion: (s.ef & SIN_INSTRUCCION) === 0, anillos: (s.ef & SIN_ANILLOS) === 0 };
}
/* ¿El Taller dejo aire debajo de este boton para su instruccion? (de un aspecto ya limpio; solo con un `ef` bueno y la instruccion encendida) */
export const conAire = (x) => limpiarSello(x).ai === 1;
/* Las capas que se dibujan junto a un boton: { categoria, instruccion, anillos, brillo }. Sin sello (un boton de antes) o sin categoria,
   ninguna. El segundo interruptor del libro («Ondas y brillo») manda sobre las dos cosas que lo hacen notar: los anillos (se mueven, cada vez
   que llega la hoja) y el brillo (un halo dorado QUIETO, siempre). Con «menos movimiento» (`reducido`) no hay anillos, el brillo y la
   instruccion se quedan. */
export function capasDe(categoria, selloLeido, { reducido = false } = {}) {
  const c = typeof categoria === 'string' && CATEGORIAS.includes(categoria) ? categoria : '';
  const s = objeto(selloLeido) ? selloLeido : null;
  if (!c || !s) return { categoria: c, instruccion: false, anillos: false, brillo: false };
  return { categoria: c, instruccion: s.instruccion === true, anillos: s.anillos === true && reducido !== true, brillo: s.anillos === true };
}


/* ---- Los dos interruptores por categoria (la ventana «Efectos…» del Taller, etapa E3) ---- */
/* De la cifra de una categoria (0-3) a { instruccion, anillos }: lo que no se entiende es lo recomendado (las dos encendidas) */
export function interruptores(n) {
  return cifra(n) ? { instruccion: (n & SIN_INSTRUCCION) === 0, anillos: (n & SIN_ANILLOS) === 0 } : { instruccion: true, anillos: true };
}
/* De { instruccion, anillos } a la cifra: un interruptor apagado (`false`) suma; lo que no se entiende no apaga nada */
export function deInterruptores(x) {
  if (!objeto(x)) return 0;
  return (x.instruccion === false ? SIN_INSTRUCCION : 0) + (x.anillos === false ? SIN_ANILLOS : 0);
}
/* Lo que la ventana guarda: la cadena del libro con lo que dicen sus interruptores ({ texto, prompt, web } → { instruccion, anillos }).
   `base` es lo que el libro ya tenia: lo que la ventana no toca (la categoria «ir a una pagina», etapa E5) se queda como estaba.
   '' si todo es lo recomendado. */
export function cadenaDeInterruptores(porCategoria, base = '') {
  const e = objeto(porCategoria) ? porCategoria : {};
  const antes = deLibro(base);
  return aCadena(Object.fromEntries(CATEGORIAS.map((c) => [c, CON_INSTRUCCION.includes(c) && propia(e, c) && objeto(e[c]) ? deInterruptores(e[c]) : antes[c]])));
}

/* ---- Donde cae la instruccion (la cuenta del lector, y la del Taller al dejar aire) ---- */
const finito = (v) => typeof v === 'number' && Number.isFinite(v);
const redondo = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
const entre = (v, a, b) => Math.min(b, Math.max(a, v));
const cajaBuena = (c) => objeto(c) && [c.x, c.y, c.w, c.h].every(finito) && c.w > 0 && c.h > 0;
const FS_MAX = 13.5;

/* ---- La letra de la instruccion ----
   Como mucho 1,1 veces la del cuerpo del libro (el boton imprime .95 del cuerpo: `fs` del aspecto, en parte del alto de la hoja),
   entre 10 y 13,5 px; en una hoja estrecha (el telefono) no baja de 11 para que se lea. */
export function tamanoDeInstruccion({ pw, ph, fs } = {}) {
  if (!finito(pw) || !(pw > 0)) return 12;
  const cuerpo = finito(fs) && fs > 0 && finito(ph) && ph > 0 ? (fs * ph) / 0.95 : pw * 0.0263;
  return redondo(entre(cuerpo * 1.1, pw < 400 ? 11 : 10, FS_MAX), 1);
}

/* ---- Donde cae la instruccion ----
   `caja`: la cara del boton en fracciones de la hoja; `ancho`: lo que mide la instruccion en UN renglon (px); `altoCara`: lo que mide
   la cara (px); `medirDos(maxAncho)`: lo que mediria de alto en renglones con ese ancho maximo. El orden es el de E0: al lado en un
   renglon · al lado en dos · del otro lado en uno · del otro lado en dos · y solo al final, debajo. Devuelve
   { lado: 'der' | 'izq' | 'abajo', dos, maxAncho, alinea? } (alinea, solo debajo: 'izq' | 'centro' | 'der'). */
export function lugarDeInstruccion({ pw, caja, fs, ancho, altoCara, medirDos } = {}) {
  const abajo = { lado: 'abajo', dos: false, maxAncho: null, alinea: 'izq' };
  if (!finito(pw) || !(pw > 0) || !cajaBuena(caja) || !finito(ancho) || !finito(fs) || fs <= 0) return abajo;
  const hueco = fs * 0.75, seguro = Math.max(8, pw * 0.03);
  const der = pw * (1 - (caja.x + caja.w)) - seguro, izq = pw * caja.x - seguro;
  /* Dos renglones caben si no pasan mucho del alto de la cara: el boton ocupa su renglon y los de arriba y abajo quedan a salvo */
  const limite = finito(altoCara) && altoCara > 0 ? Math.max(altoCara * 1.2 + 2, altoCara + fs * 0.9) : fs * 2.4;
  const enDos = (sitio) => {
    const mx = sitio - hueco;
    if (!(mx >= 60) || typeof medirDos !== 'function') return null;
    const alto = medirDos(mx);
    return finito(alto) && alto <= limite ? redondo(mx, 1) : null;
  };
  if (der - hueco >= ancho) return { lado: 'der', dos: false, maxAncho: null };
  let mx = enDos(der);
  if (mx !== null) return { lado: 'der', dos: true, maxAncho: mx };
  if (izq - hueco >= ancho) return { lado: 'izq', dos: false, maxAncho: null };
  mx = enDos(izq);
  if (mx !== null) return { lado: 'izq', dos: true, maxAncho: mx };
  const centro = caja.x + caja.w / 2;
  const alinea = Math.abs(centro - 0.5) < 0.06 ? 'centro' : caja.x * pw + ancho > pw - seguro ? 'der' : 'izq';
  return { lado: 'abajo', dos: false, maxAncho: redondo(Math.max(60, pw - 2 * seguro), 1), alinea };
}

/* ---- El aire bajo un boton muy ancho (etapa E3: «Sí, que deje aire») ----
   El lector no sabe donde esta el texto de la hoja (la hoja es una imagen), asi que un boton que ocupa casi toda la columna y deja
   la instruccion SOLO debajo se quedaba sin ella. Ahora el Taller, al sacar el PDF, deja un renglon de aire debajo de esos botones
   (solo espacio en blanco, un margen) y lo sella con `ai`: el lector dibuja ahi la instruccion.
   Para decidir cuales, el Taller hace la MISMA cuenta que el lector (`lugarDeInstruccion`) con medidas estimadas: lo que mide el boton
   (letras de su texto y su icono, tope la columna), donde cae (su lado) y lo que mide la instruccion de su categoria, en dos hojas de
   referencia (la del telefono y la del escritorio). Si en alguna la instruccion solo cabe debajo, el boton pide aire. Si la
   estimacion se queda corta (una letra muy ancha), el boton queda como antes: sin instruccion, nunca peor. Los margenes de la hoja
   (izquierdo y derecho, mm) los trae quien arma el libro en `margenes`; sin ellos se supone el de siempre (18 mm), y entonces un libro de
   margenes mas anchos puede quedarse sin aire (la columna es mas angosta y la cuenta cree que sobra sitio al lado). */
export const CON_INSTRUCCION = Object.freeze(['texto', 'prompt', 'web']);
export const AIRE_EM = 1.3;                         // un renglon del boton (su interlineado, 1,3 em) mas de lo que ya habia
export const AIRE_ANCHOS_PX = Object.freeze([360, 620]);   // hojas de referencia: la del telefono y la del escritorio
export const AIRE_MARGEN_MM = 18;
const LETRAS_DE_INSTRUCCION = { texto: 20, prompt: 30, web: 33 };   // «Haz clic para copiar el prompt»: la frase mas larga de cada una
const ANCHO_DE_LETRA = 0.52;                        // lo que mide una letra de la instruccion (sans, peso medio), en em
const ANCHO_DE_LETRA_BOTON = 0.55;                  // lo que mide una letra del boton (serif), en em
const MARGEN_BOTON_EM = 0.8;                        // .libro .boton { margin: .8em 0 } (hoja.js)

/* El aire en pt: lo que ya habia (0,8 em) mas uno de AIRE_EM, en pt del boton, con un decimal y sin pasar de 72 (armar.js). 0 si no se entiende. */
export function aireEnPt(tamPt) {
  if (!finito(tamPt) || !(tamPt > 0)) return 0;
  return Math.min(72, redondo((MARGEN_BOTON_EM + AIRE_EM) * tamPt, 1));
}

/* Lo que mide un boton y donde cae, estimado: { w, x, em, lineas, ... } en mm, o null si no hay con que contar.
   p: { categoria, anchoMm, altoMm, margenes? { izq, der } (mm), tamPt (de su letra), letras (de su texto), icono, solo (solo icono), alinear } */
function medidaDeBoton(p) {
  if (!objeto(p) || !CON_INSTRUCCION.includes(p.categoria)) return null;
  if (![p.anchoMm, p.altoMm, p.tamPt].every(finito) || !(p.anchoMm > 0) || !(p.altoMm > 0) || !(p.tamPt > 0)) return null;
  const mg = objeto(p.margenes) ? p.margenes : {};
  const izq = finito(mg.izq) && mg.izq >= 0 ? mg.izq : AIRE_MARGEN_MM, der = finito(mg.der) && mg.der >= 0 ? mg.der : AIRE_MARGEN_MM;
  const columna = p.anchoMm - izq - der;
  if (!(columna > 0)) return null;
  const em = (p.tamPt * 25.4) / 72;
  const letras = p.solo === true || !finito(p.letras) ? 0 : Math.max(0, Math.floor(p.letras));
  const icono = p.icono ? 1.15 + (letras > 0 ? 0.45 : 0) : 0;
  const relleno = p.solo === true ? 1.5 : 2.4;
  const w = Math.min((relleno + letras * ANCHO_DE_LETRA_BOTON + icono) * em, columna);
  const x = p.alinear === 'centro' ? izq + (columna - w) / 2 : p.alinear === 'derecha' ? izq + columna - w : izq;
  const sitioDelTexto = w - (relleno + icono) * em;
  const lineas = letras > 0 && sitioDelTexto > 0 ? Math.max(1, Math.ceil((letras * ANCHO_DE_LETRA_BOTON * em) / sitioDelTexto)) : 1;
  return { w, x, em, alto: (lineas * 1.3 + 1) * em };
}

/* Lo que se le da a lugarDeInstruccion en una hoja de `pw` px de ancho (la misma forma que arma el lector) */
export function entradaDeLugar(p, pw) {
  const m = medidaDeBoton(p);
  if (!m || !finito(pw) || !(pw > 0)) return {};
  const ph = (pw * p.altoMm) / p.anchoMm, porMm = pw / p.anchoMm;
  const fs = tamanoDeInstruccion({ pw, ph, fs: p.tamPt / ((p.altoMm * 72) / 25.4) });
  const ancho = LETRAS_DE_INSTRUCCION[p.categoria] * ANCHO_DE_LETRA * fs + (p.categoria === 'web' ? fs * 1.1 : 0);
  const altoCara = m.alto * porMm;
  return {
    pw, fs, ancho, altoCara,
    caja: { x: m.x / p.anchoMm, y: 0.5, w: m.w / p.anchoMm, h: altoCara / ph },
    medirDos: (maxAncho) => Math.ceil(ancho / maxAncho) * fs * 1.12
  };
}

/* ¿La instruccion de este boton solo cabria debajo, en alguna de las hojas de referencia? */
export function necesitaAire(p) {
  if (!medidaDeBoton(p)) return false;
  return AIRE_ANCHOS_PX.some((pw) => lugarDeInstruccion(entradaDeLugar(p, pw)).lado === 'abajo');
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
