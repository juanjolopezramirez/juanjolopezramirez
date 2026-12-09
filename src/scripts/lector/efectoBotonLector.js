/* LOS EFECTOS DE LOS BOTONES EN EL LECTOR (etapa E2 del plan pendientes/efectos-botones/plan-2026-12-08.md; el aspecto aprobado
   esta en pendientes/efectos-botones/prototipo.html). Lo carga site.js solo si algun boton del libro lleva `ef` (lector/efectoBoton.js);
   un libro de antes (sin `ef`) no baja ni arma nada de esto y se ve exactamente como siempre.

   LO QUE SE VE, junto a cada boton con `ef` (el boton impreso es parte de la IMAGEN de la hoja: todo va ENCIMA, en cajas aparte,
   sin mover nada de la pagina):
     - En reposo, una INSTRUCCION al lado, en letra pequeña y en el mismo renglon: «Haz clic para copiar» (con raton) o «Toca para
       copiar» (en tacto); «…para copiar el prompt»; «…para abrir la página web». Si no cabe en un renglon, en dos; si no cabe al
       lado, del otro lado; y solo al final, debajo. Tocarla hace lo mismo que tocar el boton.
     - Un BRILLO dorado quieto y muy suave alrededor del boton, mientras su hoja esta a la vista (`eb-halo`, sin animacion alguna).
     - DOS ANILLOS de oro con la forma del boton, que crecen sobre todo hacia los lados: cada vez que
       llega su hoja (tambien al volver a leerla), en orden de lectura (el tren de los anillos lo lleva el mismo ControlResalte de las notas, resalteLector.js).
     - Al tocar, un PULSO de luz que nace donde cae el dedo, dentro de la cara del boton.
     - Despues del toque la instruccion se va y la RESPUESTA se queda en su lugar («Ya puedes pegarlo», «Pégalo en tu chat», «Se abrió en
       otra pestaña»): tocarla otra vez vuelve a copiar. El nombre del boton para quien no ve sigue diciendo lo que hace
       (efectoBoton.nombreDeBoton), y la respuesta se anuncia UNA vez por la zona de estado del lector, en una sola frase
       (site.js: anuncioDe). Si no se pudo copiar, no cambia nada: la instruccion se queda y se puede volver a intentar.
     - Si la instruccion solo cabe DEBAJO del boton no se dibuja (el lector no sabe donde esta el texto de la hoja y la pisaria): ahi
       lo dicen los anillos y el nombre del boton, y la respuesta es la cara «Copiado» de siempre. EXCEPTO si el Taller dejo un renglon
       de aire debajo de ese boton al sacar el PDF y lo sello (`ai`, efectoBoton.js): entonces SI se dibuja ahi, junto al borde del
       boton (centrada, a su izquierda o a su derecha), en el aire. Un libro de antes no lo tiene: sigue sin dibujarse.
     - Con «menos movimiento»: ni anillos ni pulso, y la instruccion se queda. Con colores forzados: texto del sistema y un contorno.
     - El libro puede apagar, por categoria, la instruccion o los anillos (ef 1, 2, 3); la respuesta es siempre.

   Reglas: solo `opacity` y `transform` se mueven; nada recibe toques salvo la instruccion (que es un boton oculto para quien no ve:
   la libreria de las hojas solo deja pasar el toque que cae en un `a` o un `button`, y uno que no lo fuera giraria la hoja); la zona de toque del boton se
   agranda hasta 24 x 24 px sin chocar con otro enlace; el color de la instruccion y del oro se elige contra el PAPEL de la hoja
   (`pf` del aspecto), que el autor puede poner de cualquier color; todo se arma nodo por nodo (sin HTML escrito, sin atributo
   `style`: la CSP del sitio no los deja) y todo lo que llega del enlace es hostil. «Ir a una página» es la etapa E5: aqui no tiene
   palabras ni capas. */
import { geometriaGemelo } from './gemeloBoton.js';
import { capasDe, categoriaDeEnlace, conAire, decodificarOndas, deSello, lugarDeInstruccion, tamanoDeInstruccion } from './efectoBoton.js';

/* La letra y el lugar de la instruccion son de la regla (efectoBoton.js): el Taller hace la misma cuenta al dejar aire bajo un boton
   muy ancho. Aqui se vuelven a ofrecer porque asi las pidio siempre este modulo. */
export { lugarDeInstruccion, tamanoDeInstruccion };

export const TINTE_MS = 150;                // con «menos movimiento»: la cara se tine un instante (solo opacidad) al tocar
export const PULSO_MS = 520;
export const FALLA_MS = 3000;              // una copia fallida: la linea de la instruccion lo dice tanto tiempo, y vuelve
export const TOQUE_MIN = 24;                // WCAG 2.5.8: el dedo siempre alcanza
export const EFECTOS_MAX = 200;             // botones con efectos por libro: de ahi se quedan como los de siempre
const SVG_NS = 'http://www.w3.org/2000/svg';
const HEX = /^#[0-9a-f]{6}$/;
const CON_PALABRAS = ['texto', 'prompt', 'web', 'pagina', 'libro'];

const finito = (v) => typeof v === 'number' && Number.isFinite(v);
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const redondo = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
const entre = (v, a, b) => Math.min(b, Math.max(a, v));
const cajaBuena = (c) => objeto(c) && [c.x, c.y, c.w, c.h].every(finito) && c.w > 0 && c.h > 0;

/* ---- Lo que lee el lector de un boton ---- */
/* `b`: { tipo: 'copia' | 'ir', aspecto } (gemeloBoton.botonDeEnlace). null si el boton es de antes (sin `ef`) o no es uno que conozcamos;
   si no, { categoria, instruccion, anillos, brillo } y, si el Taller dejo aire debajo del boton para su instruccion (`ai`), `aire: true`.
   Con «menos movimiento» no hay anillos. */
export function leerEfecto(b, { reducido = false } = {}) {
  if (!objeto(b) || !objeto(b.aspecto)) return null;
  const sello = deSello(b.aspecto);
  if (!sello) return null;
  const categoria = b.tipo === 'pagina' ? 'pagina' : categoriaDeEnlace(b.tipo === 'copia' ? 'copiar' : b.tipo === 'ir' ? 'ir' : '', b.aspecto);
  if (!categoria) return null;
  const c = capasDe(categoria, sello, { reducido });
  return { categoria: categoria === 'web' && b.aspecto.q === 'l' ? 'libro' : c.categoria, instruccion: c.instruccion, anillos: c.anillos, brillo: c.brillo, ...(c.instruccion && conAire(b.aspecto) ? { aire: true } : {}) };
}

/* ---- Los colores, contra el papel de la hoja ---- */
const canal = (n) => { const c = n / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminancia(hex) {
  if (typeof hex !== 'string' || !HEX.test(hex)) return 0;
  const [r, g, b] = [1, 3, 5].map((i) => canal(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const PAPEL_BASE = '#fbf8f1';
const papel = (pf) => (typeof pf === 'string' && HEX.test(pf.toLowerCase()) ? pf.toLowerCase() : PAPEL_BASE);
export const esOscuro = (pf) => luminancia(papel(pf)) < 0.18;
/* Un papel de color (crema, salmon, pizarra…): ni el claro ni el oscuro de siempre. El brillo se marca un poco mas ahi, o no se ve. */
export const esPapelMedio = (pf) => { const l = luminancia(papel(pf)); return l >= 0.18 && l < 0.88; };
/* Sobre un papel medio frio u oscuro (pizarra: luminancia de .18 a .4) el brillo usa un oro claro: el oscuro se ahogaba en el papel */
const BRILLO_CLARO = '#f0d29a';
/* El primero de cada familia que llega al contraste pedido, del mas suave al mas fuerte; el ultimo (negro o blanco) es el tope */
const TEXTOS = { oscuro: ['#5a665e', '#3d4a42', '#16231a', '#000000'], claro: ['#b4bdb0', '#d6dbd2', '#f1efe9', '#ffffff'] };
const ORO = { oscuro: ['#9a6a1f', '#6f4a10', '#3d2808', '#000000'], claro: ['#e0b778', '#f0d29a', '#fff4dc', '#ffffff'] };
const AZUL = { oscuro: ['#25569d', '#132947', '#000000'], claro: ['#9bd4ff', '#ddf2ff', '#ffffff'] };
function elegir(familias, pf, minimo) {
  const p = papel(pf);
  const mejor = (lista) => contraste(lista[lista.length - 1], p);
  const lista = mejor(familias.oscuro) >= mejor(familias.claro) ? familias.oscuro : familias.claro;
  return lista.find((c) => contraste(c, p) >= minimo) || lista[lista.length - 1];
}
/* La letra de la instruccion: ~5,2 a 1 sobre cualquier papel (donde el papel no da para tanto, lo mejor que dan el negro o el blanco): le
   sobra para el tinte del brillo que la rodea. El oro de los anillos: 3 a 1 (es una marca, no un texto). */
export const colorDeTexto = (pf) => elegir(TEXTOS, pf, 5.2);
export const colorDeOro = (pf) => elegir(ORO, pf, 3.2);

/* ---- Las palabras ---- */
const CLAVE = { texto: 'efTexto', prompt: 'efPrompt', web: 'efWeb', pagina: 'efPagina', libro: 'efLibro' };
const DESPUES = { texto: 'efTextoDespues', prompt: 'efPromptDespues', web: 'efWebDespues', pagina: 'efPaginaDespues', libro: 'efWebDespues' };
const ANUNCIO = { texto: 'msgTextoCopiado', prompt: 'msgPromptCopiado', web: 'efWebDespues', pagina: 'efPaginaDespues', libro: 'efWebDespues' };
/* `tl(k)`: los textos del lector (site.js). El hueco «{v}» se llena con una funcion: lo que traiga el texto queda como texto. */
export function textoDeInstruccion(categoria, conRaton, tl, destino = null) {
  if (!CON_PALABRAS.includes(categoria) || typeof tl !== 'function') return '';
  if (categoria === 'pagina' && !destino) return '';
  return String(tl(CLAVE[categoria])).replace('{v}', () => String(tl(conRaton ? 'efHaz' : 'efToca'))).replace('{n}', () => String(destino ?? ''));
}
export const textoDeRespuesta = (categoria, tl) => (CON_PALABRAS.includes(categoria) && typeof tl === 'function' ? String(tl(DESPUES[categoria])) : '');
/* Lo que oye quien no ve, una vez por accion (la zona de estado de siempre) */
export const anuncioDe = (categoria, tl) => (CON_PALABRAS.includes(categoria) && typeof tl === 'function' ? String(tl(ANUNCIO[categoria])) : '');

/* ---- La zona de toque ----
   La caja del boton (fracciones de la hoja) crece hasta `min` x `min` px. No crece hacia un vecino: lo que sobra entre los dos se
   reparte (cada uno la mitad); uno que ya se pisa con el boton no deja crecer nada. Devuelve { t, r, b, l } en px. */
export function zonaDeToque(c, otros, { pw, ph, min = TOQUE_MIN } = {}) {
  const cero = { t: 0, r: 0, b: 0, l: 0 };
  if (!cajaBuena(c) || !finito(pw) || !finito(ph) || !(pw > 0) || !(ph > 0)) return cero;
  let t = Math.max(0, (min - c.h * ph) / 2), l = Math.max(0, (min - c.w * pw) / 2), b = t, r = l;
  for (const o of Array.isArray(otros) ? otros : []) {
    if (!cajaBuena(o) || (o.x === c.x && o.y === c.y && o.w === c.w && o.h === c.h)) continue;
    const enX = o.x < c.x + c.w && o.x + o.w > c.x, enY = o.y < c.y + c.h && o.y + o.h > c.y;
    if (enX && enY) return cero;
    if (enX) {
      if (o.y >= c.y + c.h) b = Math.min(b, ((o.y - (c.y + c.h)) * ph) / 2);
      else if (o.y + o.h <= c.y) t = Math.min(t, ((c.y - (o.y + o.h)) * ph) / 2);
    } else if (enY) {
      if (o.x >= c.x + c.w) r = Math.min(r, ((o.x - (c.x + c.w)) * pw) / 2);
      else if (o.x + o.w <= c.x) l = Math.min(l, ((c.x - (o.x + o.w)) * pw) / 2);
    }
  }
  return { t: redondo(Math.max(0, t), 2), r: redondo(Math.max(0, r), 2), b: redondo(Math.max(0, b), 2), l: redondo(Math.max(0, l), 2) };
}

/* ---- Los anillos ----
   `caja`: { w, h } del gemelo (la cara y su escalon) en fracciones de la hoja; `cara`: que parte de ese alto es la cara; `radio`:
   'pildora' o la parte del alto del gemelo (geometriaGemelo). Crecen hasta 16 px hacia los lados y casi nada hacia arriba y abajo
   (para no pasar por encima de los renglones de al lado). Devuelve { w, h, D, Dy, r, sx, sy } en px, o null. */
export function geometriaAnillos({ caja, cara, radio, pw, ph, fs = 12 } = {}) {
  if (!objeto(caja) || ![caja.w, caja.h, pw, ph].every(finito) || !(caja.w > 0) || !(caja.h > 0) || !(pw > 0) || !(ph > 0)) return null;
  const w = redondo(caja.w * pw), h = redondo(caja.h * ph);
  const carita = finito(cara) && cara > 0 && cara <= 1 ? cara : 1, alto = h * carita;
  /* Hacia los lados no pasan de lo que mide la instruccion de al lado menos un poco: en lo mas alto del anillo no la cruzan */
  const D = Math.max(3, Math.min(entre(alto * 0.42, 8, 16), (finito(fs) && fs > 0 ? fs : 12) * 0.75 - 2)), Dy = Math.max(3, Math.min(D, alto * 0.2));
  const r = radio === 'pildora' ? alto / 2 : entre(finito(radio) ? radio * h : 0, 0, alto / 2);
  return { w, h, D: redondo(D, 2), Dy: redondo(Dy, 2), r: redondo(r, 2), sx: redondo(w / (w + 2 * D), 4), sy: redondo(h / (h + 2 * Dy), 4) };
}

/* ---- Armar un boton ---- */
const nodo = (doc, tag, clase, ns) => {
  const x = ns ? doc.createElementNS(ns, tag) : doc.createElement(tag);
  if (clase) { if (ns) x.setAttribute('class', clase); else x.className = clase; }
  return x;
};
function dibujo(doc, clase, trazos) {
  const s = nodo(doc, 'svg', clase, SVG_NS);
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  for (const d of trazos) {
    const p = nodo(doc, 'path', '', SVG_NS);
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '2.3'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p);
  }
  return s;
}
const pct = (v) => `${redondo(v * 100)}%`;

/* Arma las capas de UN boton (la caja de la cara y los anillos, la instruccion), las pone en su hoja `pg` DESPUES del boton `control`
   y devuelve su mano: { caja, dice, colocar, tocar, responder, ajustarToque, parar } (null si el boton no puede tener efectos).
     ef             lo que leyo leerEfecto
     aspecto        el aspecto limpio del enlace (botonEnPdf)         L  la cara del boton en la hoja { x, y, w, h } (0 a 1)
     pw, ph         lo que mide la hoja en px (el lector sabe cuanto, antes de que la hoja se vea)
     clave          «hoja:enlace»: lo que identifica a ESTE boton en la visita      memoria  { tocados: Set }
     tl, conRaton, quieto   los textos, si hay raton, si se pidio menos movimiento
     controlResalte el reloj comun (resalteLector.ControlResalte), o null
   `colocar` mide y pone la instruccion: se llama cuando la hoja llega (la hoja escondida no se puede medir). */
export function armarEfecto(doc, { pg, control, ef, aspecto, L, pw, ph, clave, memoria, tl, conRaton, quieto, controlResalte = null, p = 0, destino = null } = {}) {
  if (!doc || !pg || !control || !objeto(ef) || !CON_PALABRAS.includes(ef.categoria) || !objeto(aspecto)) return null;
  const g = geometriaGemelo(L, aspecto);
  if (!g || !finito(pw) || !finito(ph) || !(pw > 0) || !(ph > 0)) return null;
  const tocados = memoria && memoria.tocados instanceof Set ? memoria.tocados : new Set();
  const categoria = ef.categoria;
  const dice_ = typeof tl === 'function' ? tl : (k) => k;
  const hayRaton = typeof conRaton === 'function' ? conRaton : () => true;
  const quietoAhora = typeof quieto === 'function' ? quieto : () => false;
  const oscuro = esOscuro(aspecto.pf);
  const fs = tamanoDeInstruccion({ pw, ph, fs: aspecto.fs });
  /* La cara del boton, ya acotada por geometriaGemelo (nada fuera de la hoja): de aqui sale todo lo que se coloca */
  const Lc = { x: g.caja.x, y: g.caja.y, w: g.caja.w, h: redondo(g.caja.h * g.cara, 5) };
  const c = HEX.test(aspecto.c || '') ? aspecto.c : colorDeTexto(aspecto.pf);

  /* La caja de la cara (y su escalon), sobre la imagen: lleva el pulso (en la cara, recortado a su forma) y los anillos */
  const caja = nodo(doc, 'div', 'flip__eb');
  caja.setAttribute('aria-hidden', 'true');
  caja.dataset.cat = categoria;
  if (oscuro) caja.dataset.oscuro = '1';
  if (esPapelMedio(aspecto.pf)) {
    caja.dataset.papelMedio = '1';
    if (luminancia(papel(aspecto.pf)) < 0.4) caja.style.setProperty('--eb-brillo', BRILLO_CLARO);
  }
  caja.style.left = pct(g.caja.x); caja.style.top = pct(g.caja.y); caja.style.width = pct(g.caja.w); caja.style.height = pct(g.caja.h);
  const geo = geometriaAnillos({ caja: g.caja, cara: g.cara, radio: g.radio, pw, ph, fs });
  const alto = g.caja.h * ph * g.cara;
  caja.style.setProperty('--eb-cara', String(g.cara));
  caja.style.setProperty('--eb-radio', `${redondo(g.radio === 'pildora' ? alto / 2 : Math.min(alto / 2, g.radio * g.caja.h * ph), 2)}px`);
  caja.style.setProperty('--eb-oro', colorDeOro(aspecto.pf));
  caja.style.setProperty('--eb-pulso', c);
  const cara = nodo(doc, 'span', 'eb-cara');
  const anillos = nodo(doc, 'span', 'eb-anillos');
  const { ondas, acento, caja: cajaDeTexto, segundos } = decodificarOndas(aspecto.ob);
  const separacion = cajaDeTexto ? 5 : 0;
  const marca = acento ? nodo(doc, 'span', 'eb-acento') : null;
  /* El BRILLO: un halo dorado quieto y muy suave con la forma de la cara, mientras la hoja esta a la vista (sin animacion: nada que parar).
     Va por debajo de todo y no depende de los anillos: con «menos movimiento» se queda. */
  if (ef.brillo === true) caja.append(nodo(doc, 'span', 'eb-halo'));
  if (marca) {
    marca.dataset.estilo = acento;
    marca.style.setProperty('--eb-cada', `${segundos}s`);
    marca.style.setProperty('--eb-acento', elegir(AZUL, aspecto.pf, 4.2));
    caja.append(marca);
  }
  caja.append(cara, anillos);

  /* La instruccion: un boton que ni se oye ni se llega a el con Tab (el de verdad es el otro), pero que el dedo y el raton alcanzan */
  const dice = nodo(doc, 'button', 'flip__eb-dice');
  if (cajaDeTexto) {
    dice.dataset.caja = '';
    dice.style.setProperty('--eb-caja-papel', papel(aspecto.pf));
  }
  dice.setAttribute('type', 'button');
  dice.setAttribute('aria-hidden', 'true');
  dice.setAttribute('tabindex', '-1');
  dice.dataset.cat = categoria;
  if (oscuro) dice.dataset.oscuro = '1';
  dice.style.setProperty('--eb-fs', `${fs}px`);
  dice.style.setProperty('--eb-dice', colorDeTexto(aspecto.pf));
  const ok = dibujo(doc, 'eb-ok', ['M5 12.5l4.5 4.5L19 7.5']);
  const texto = nodo(doc, 'span', 'eb-t');
  dice.append(ok, texto);
  if (categoria === 'web' || categoria === 'libro') dice.appendChild(dibujo(doc, 'eb-sale', ['M8 16L17 7', 'M9.5 7H17v7.5']));

  /* El boton de verdad: dice de que tipo es (para el CSS) y su zona de toque se agranda con estas variables (efecto-boton.css) */
  control.dataset.eb = '';
  control.dataset.ebCat = categoria;
  pg.appendChild(caja);
  pg.appendChild(dice);

  let colocado = false;
  const pulsos = new Set();
  const api = { caja, dice, categoria, clave, instruccion: ef.instruccion, sinSitio: false };

  api.colocar = () => {
    if (colocado || !dice.isConnected) return;
    colocado = true;
    texto.textContent = textoDeInstruccion(categoria, hayRaton(), dice_, destino);
    const medirDos = (mx) => {
      dice.dataset.envuelve = ''; dice.style.maxWidth = `${mx}px`;
      const h = dice.offsetHeight;
      delete dice.dataset.envuelve; dice.style.maxWidth = '';
      return h;
    };
    const s = lugarDeInstruccion({ pw, caja: Lc, fs, ancho: dice.scrollWidth + separacion, altoCara: alto, medirDos, separacion });
    /* Solo cabe debajo: ahi pisaria el texto de la hoja (la imagen no dice donde esta), salvo que el Taller haya dejado aire (`ai`). */
    const debajo = s.lado === 'abajo';
    if (debajo && ef.aire !== true) { api.sinSitio = true; dice.remove(); return; }
    dice.dataset.lado = s.lado;
    if (debajo) {
      /* En el aire que dejo el Taller: pegada al borde de abajo del boton (y de sus anillos), alineada como dijo lugarDeInstruccion */
      dice.dataset.alinea = s.alinea;
      dice.style.maxWidth = `${s.maxAncho}px`;
      const separa = Math.ceil((Math.max(fs * 0.3, (geo ? geo.Dy : 0) + 1) + separacion) * 10) / 10;
      dice.style.top = `calc(${pct(g.caja.y + g.caja.h)} + ${separa}px)`;
      if (s.alinea === 'centro') dice.style.left = pct(Lc.x + Lc.w / 2);
      else if (s.alinea === 'der') dice.style.right = pct(1 - (Lc.x + Lc.w));
      else dice.style.left = pct(Lc.x);
    } else {
      if (s.dos) { dice.dataset.envuelve = ''; dice.style.maxWidth = `${s.maxAncho}px`; }
      const hueco = redondo(fs * 0.75 + separacion, 1);
      if (s.lado === 'der') dice.style.left = `calc(${pct(Lc.x + Lc.w)} + ${hueco}px)`;
      else dice.style.right = `calc(${pct(1 - Lc.x)} + ${hueco}px)`;
      dice.style.top = pct(Lc.y + Lc.h / 2);
    }
    /* Un boton ya tocado (un reencuadernado por cambio de tamaño) conserva su respuesta; si no, la instruccion */
    if (tocados.has(clave)) { texto.textContent = textoDeRespuesta(categoria, dice_); dice.dataset.estado = 'hecho'; }
    else if (ef.instruccion) dice.dataset.listo = '';
  };

  /* El pulso: nace donde cae el dedo (o en el centro, con el teclado o al tocar la instruccion), dentro de la cara */
  api.tocar = (e) => {
    if (typeof doc.createElement !== 'function') return;
    const suave = aspecto.e === 'contorno' || aspecto.e === 'texto' ? 0.2 : 0.34;
    /* «Menos movimiento»: ni onda ni pulso, pero la cara se tine un instante (solo opacidad) para decir que el toque llego */
    if (quietoAhora()) {
      const tinte = nodo(doc, 'span', 'eb-tinte');
      tinte.setAttribute('aria-hidden', 'true');
      cara.appendChild(tinte);
      if (typeof tinte.animate !== 'function') { tinte.remove(); return; }
      const a = tinte.animate([{ opacity: suave }, { opacity: 0 }], { duration: TINTE_MS, easing: 'linear', fill: 'both' });
      const entrada = { pulso: tinte, crece: a, luz: a };
      pulsos.add(entrada);
      a.onfinish = () => { pulsos.delete(entrada); tinte.remove(); };
      return;
    }
    const w = caja.offsetWidth, h = caja.offsetHeight * g.cara;
    if (!(w > 0) || !(h > 0)) return;
    const r = caja.getBoundingClientRect(), k = r && r.width > 0 ? w / r.width : 1;
    let x = w / 2, y = h / 2;
    if (e && finito(e.clientX) && finito(e.clientY) && r) { x = entre((e.clientX - r.left) * k, 0, w); y = entre((e.clientY - r.top) * k, 0, h); }
    const R = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    const pulso = nodo(doc, 'span', 'eb-pulso');
    pulso.setAttribute('aria-hidden', 'true');
    pulso.style.left = `${redondo(x - R, 1)}px`; pulso.style.top = `${redondo(y - R, 1)}px`;
    pulso.style.width = `${redondo(2 * R, 1)}px`; pulso.style.height = `${redondo(2 * R, 1)}px`;
    cara.appendChild(pulso);
    if (typeof pulso.animate !== 'function') { pulso.remove(); return; }
    const crece = pulso.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: PULSO_MS, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'both' });
    const luz = pulso.animate([{ opacity: suave }, { opacity: suave, offset: 0.35 }, { opacity: 0 }], { duration: PULSO_MS + 80, easing: 'linear', fill: 'both' });
    const entrada = { pulso, crece, luz };
    pulsos.add(entrada);
    luz.onfinish = () => { pulsos.delete(entrada); pulso.remove(); };
  };

  /* La respuesta: la instruccion se va y la respuesta se queda en su lugar. Tocarla otra vez vuelve a copiar y a decirla (la marca se
     dibuja de nuevo). Sin sitio para la instruccion (solo cabia debajo) no hay nada que mostrar: la cara dice «Copiado» y se anuncia.
     Devuelve false (y no cambia nada) si no se pudo. */
  api.responder = (bien) => {
    if (!bien) return false;
    tocados.add(clave);
    api.colocar();
    clearTimeout(falla); falla = 0;
    if (api.sinSitio) return true;
    texto.textContent = textoDeRespuesta(categoria, dice_);
    if (dice.dataset.estado === 'hecho') { delete dice.dataset.estado; void dice.offsetWidth; }
    dice.dataset.estado = 'hecho';
    return true;
  };

  /* No se pudo copiar: la linea de la instruccion lo dice `ms` (3 s) y luego vuelve lo que habia (la instruccion, o la respuesta de una
     copia anterior). Devuelve false, sin tocar nada, si no hay linea donde decirlo (instruccion apagada o solo cabia debajo): quien llama
     usa entonces el aviso de siempre. Un exito antes de que acabe cancela el regreso. */
  let falla = 0;
  const volver = () => {
    clearTimeout(falla); falla = 0;
    if (dice.dataset.estado !== 'falla') return;
    if (tocados.has(clave)) { texto.textContent = textoDeRespuesta(categoria, dice_); dice.dataset.estado = 'hecho'; }
    else { texto.textContent = textoDeInstruccion(categoria, hayRaton(), dice_, destino); delete dice.dataset.estado; if (!ef.instruccion) delete dice.dataset.listo; }
  };
  api.fallar = (ms = FALLA_MS) => {
    api.colocar();
    if (api.sinSitio || !dice.isConnected || !(ef.instruccion || tocados.has(clave))) return false;
    clearTimeout(falla);
    texto.textContent = String(dice_('efFalla'));
    dice.dataset.estado = 'falla';
    dice.dataset.listo = '';
    falla = setTimeout(volver, ms);
    return true;
  };

  /* La zona de toque del boton de verdad: `otros` son las cajas de los demas enlaces de la hoja */
  api.ajustarToque = (otros) => {
    const propia = control.classList && control.classList.contains('flip__boton') ? g.caja : Lc;
    /* La caja del enlace del propio boton no es un vecino */
    const vecinos = (Array.isArray(otros) ? otros : []).filter((o) => !(objeto(o) && o.x === L.x && o.y === L.y && o.w === L.w && o.h === L.h));
    const z = zonaDeToque(propia, vecinos, { pw, ph });
    for (const [k, v] of [['--eb-t', z.t], ['--eb-r', z.r], ['--eb-b', z.b], ['--eb-l', z.l]]) control.style.setProperty(k, `${v}px`);
    return z;
  };

  api.parar = () => {
    if (marca) delete marca.dataset.activa;
    clearTimeout(falla); falla = 0;
    for (const x of pulsos) { try { x.crece.cancel(); x.luz.cancel(); } catch { /* ya no estaba */ } x.pulso.remove(); }
    pulsos.clear();
  };

  /* Los eventos: el pulso con el raton, el dedo o el teclado; la instruccion es otro modo de tocar el boton */
  control.addEventListener('pointerdown', (e) => { if (e.button === 0 || e.button === undefined) api.tocar(e); });
  control.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) api.tocar(null); });
  /* Con el raton, la instruccion subraya al pasar por el boton */
  control.addEventListener('mouseenter', () => { dice.dataset.sobre = ''; });
  control.addEventListener('mouseleave', () => { delete dice.dataset.sobre; });
  /* Tocar la instruccion no deja el foco en ella (esta oculta para quien no ve): pasa al boton de verdad, y este hace lo suyo */
  dice.addEventListener('mousedown', (e) => e.preventDefault());
  dice.addEventListener('click', () => { api.tocar(null); if (typeof control.focus === 'function') control.focus({ preventScroll: true }); control.click(); });

  /* El tren de los anillos y la llegada de la hoja los lleva el reloj comun */
  if (controlResalte) {
    /* Los anillos salen en CADA llegada de la hoja, se haya tocado el boton o no (decision de Juanjo: «siempre»): si salen o no, y si
       el equipo pide menos movimiento, lo decide el reloj comun al llegar la hoja (resalteLector.anillar), no quien arma el boton. */
    const conAnillos = ef.anillos && !!geo;
    controlResalte.agregarBoton({
      pg, lugar: { x: Lc.x, y: Lc.y }, p, clave,
      alLlegar: () => {
        api.colocar();
        if (marca) marca.dataset.activa = '';
      },
      alSalir: marca ? () => { delete marca.dataset.activa; } : null,
      duraciones: conAnillos ? ondas.map(({ ms }) => ms) : null,
      anillo: conAnillos ? (i = 0) => {
        const a = nodo(doc, 'span', 'eb-anillo');
        a.style.left = `${-geo.D}px`; a.style.top = `${-geo.Dy}px`;
        a.style.width = `${redondo(geo.w + 2 * geo.D, 1)}px`; a.style.height = `${redondo(geo.h + 2 * geo.Dy, 1)}px`;
        a.style.borderRadius = `${redondo(geo.r + geo.Dy, 1)}px`;
        if (ondas[i].color) a.style.borderColor = ondas[i].color;
        anillos.appendChild(a);
        return a;
      } : null,
      escala: conAnillos ? { sx: geo.sx, sy: geo.sy } : null
    });
  }
  return api;
}
