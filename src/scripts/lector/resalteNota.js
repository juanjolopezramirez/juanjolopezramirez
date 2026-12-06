/* EL RESALTADO DE LAS NOTAS (etapa 7 del plan del Taller de 2026-12-05): como se MARCA en la pagina una palabra con su
   definicion o una cita. Un estilo por clase de nota (citas, definiciones) y por libro, elegido en «Estilo de las notas».
   Puro: sin pagina, sin red. Lo usan el Taller (la cadena del libro, el CSS del PDF y la muestra), el lector (la caja de capas
   de cada nota) y la regla del enlace (notaEnPdf.js). El prototipo aprobado: pendientes/resaltado-notas/prototipo.html.

   LOS ESTILOS
     lineas      un punteado de oro debajo (el de siempre)            l
     resaltador  un marcador de color, con los bordes un poco torcidos r   (6 tonos)
     luz         un calor suave y, cada N s (4-30), una luz que pasa    z   (segundos)
     margen      una estrella de cuatro puntas en el margen de fuera    m
     tinta       un lavado de oro que se empapa una vez, al llegar      t
     pincel      un trazo a mano en oro bajo la palabra, que se dibuja   p
     brillo      un hilo de oro que se enciende al tocar o pasar        b

   POR OMISION (decision de Juanjo, 2026-12-06): las citas, «Resaltador» amarillo; las definiciones, «Líneas».

   EL LIBRO lo guarda en `ConfigPagina.notas.resalte`: ocho letras, cuatro por clase (citas y luego definiciones): el estilo, el
   tono y dos cifras de segundos. «ra08la08» es lo de siempre y no se guarda (queda ''). Un estilo que no existe vuelve al de esa
   clase; los segundos se acotan a 4-30.

   LA NOTA lo lleva sellado en su enlace, igual que los colores, asi sirve en un enlace privado y en un libro de Recursos sin
   pedir nada a la base: h (la letra del estilo), hc (la del tono, solo con el resaltador), hz (los segundos, solo con la luz),
   hn (1 si el papel del libro es oscuro: el lector mezcla distinto) y hb (1 si el PDF ya trae el marcador impreso en la
   pagina, para no pintarlo dos veces). Un enlace sin `h` es de antes: el lector lo ve como siempre. Todo lo que llega se trata
   como hostil: una letra que no es de la lista, o un numero fuera de tope, se tira. */

import { contraste, esOscuro, leerColor } from './colorNota.js';

export const ESTILOS_RESALTE = Object.freeze(['lineas', 'resaltador', 'luz', 'margen', 'tinta', 'pincel', 'brillo']);
export const TONOS_RESALTE = Object.freeze(['amarillo', 'naranja', 'oro', 'salvia', 'rosa', 'celeste']);
export const LETRA_ESTILO = Object.freeze({ lineas: 'l', resaltador: 'r', luz: 'z', margen: 'm', tinta: 't', pincel: 'p', brillo: 'b' });
export const LETRA_TONO = Object.freeze({ amarillo: 'a', naranja: 'n', oro: 'o', salvia: 's', rosa: 'r', celeste: 'c' });
const ESTILO_DE_LETRA = Object.freeze(Object.fromEntries(Object.entries(LETRA_ESTILO).map(([k, v]) => [v, k])));
const TONO_DE_LETRA = Object.freeze(Object.fromEntries(Object.entries(LETRA_TONO).map(([k, v]) => [v, k])));

export const LUZ_MIN = 4;
export const LUZ_MAX = 30;
export const LUZ_DEFECTO = 8;
/* La luz sube en 1,2 s y baja en 1,6 s, y cada marca la recibe una vez cada N >= 4 s: nada parpadea (el tope seguro es tres por
   segundo). Entre una marca y la siguiente del mismo barrido pasan 420 ms; a lo mas 20 marcas se mueven a la vez. */
export const LUZ_SUBE_MS = 1200;
export const LUZ_BAJA_MS = 1600;
export const LUZ_RETRASO_MS = 420;
export const LUZ_MAX_MARCAS = 20;

const congelar = (o) => Object.freeze({ estilo: o.estilo, tono: o.tono, segundos: o.segundos });
export const RESALTE_DEFECTO = Object.freeze({
  c: congelar({ estilo: 'resaltador', tono: 'amarillo', segundos: LUZ_DEFECTO }),
  d: congelar({ estilo: 'lineas', tono: 'amarillo', segundos: LUZ_DEFECTO })
});

const propia = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const estiloValido = (id) => typeof id === 'string' && propia(LETRA_ESTILO, id);
export const tonoValido = (id) => typeof id === 'string' && propia(LETRA_TONO, id);
/* Segundos de la luz en un enlace: un entero de LUZ_MIN a LUZ_MAX; lo demas no lo es */
export const segundosValidos = (s) => Number.isInteger(s) && s >= LUZ_MIN && s <= LUZ_MAX;
/* Segundos de la luz en el libro: lo que no es un numero es el de siempre; un numero fuera de tope se queda en el tope */
export const acotarSegundos = (s) => (typeof s === 'number' && Number.isFinite(s) ? Math.min(LUZ_MAX, Math.max(LUZ_MIN, Math.round(s))) : LUZ_DEFECTO);

/* ---- La cadena del libro ---- */
const PARTE = /^([lrzmtpb])([anosrc])(\d\d)$/;
function leerParte(t, defecto) {
  const m = typeof t === 'string' ? PARTE.exec(t) : null;
  if (!m) return { ...defecto };
  return { estilo: ESTILO_DE_LETRA[m[1]], tono: TONO_DE_LETRA[m[2]], segundos: acotarSegundos(Number(m[3])) };
}
const escribirParte = (o) => `${LETRA_ESTILO[o.estilo]}${LETRA_TONO[o.tono]}${String(acotarSegundos(o.segundos)).padStart(2, '0')}`;
const normal = (o, defecto) => {
  const x = o && typeof o === 'object' ? o : {};
  return { estilo: estiloValido(x.estilo) ? x.estilo : defecto.estilo, tono: tonoValido(x.tono) ? x.tono : defecto.tono, segundos: acotarSegundos(x.segundos) };
};
const iguales = (a, b) => a.estilo === b.estilo && a.tono === b.tono && a.segundos === b.segundos;

/* De la cadena del libro a { c, d }, cada una { estilo, tono, segundos }. Lo que no se entiende es lo de siempre. */
export function resalteDeLibro(cadena) {
  const s = typeof cadena === 'string' && cadena.length === 8 ? cadena : '';
  return { c: leerParte(s.slice(0, 4), RESALTE_DEFECTO.c), d: leerParte(s.slice(4), RESALTE_DEFECTO.d) };
}
/* De { c, d } a la cadena; '' si es lo de siempre (un libro que no pidio nada no gasta ni un byte) */
export function cadenaDeResalte(r) {
  const x = r && typeof r === 'object' ? r : {};
  const c = normal(x.c, RESALTE_DEFECTO.c), d = normal(x.d, RESALTE_DEFECTO.d);
  return iguales(c, RESALTE_DEFECTO.c) && iguales(d, RESALTE_DEFECTO.d) ? '' : escribirParte(c) + escribirParte(d);
}
export const limpiarResalte = (cadena) => cadenaDeResalte(resalteDeLibro(cadena));

/* ---- Lo que se sella en cada enlace ---- */
/* Por clase de nota: { h, hc?, hz?, hn? }. `oscuro`: el papel del libro es oscuro. */
export function sellosDeResalte(resalte, { oscuro = false } = {}) {
  const r = resalte && typeof resalte === 'object' ? resalte : RESALTE_DEFECTO;
  const uno = (k) => {
    const x = normal(r[k], RESALTE_DEFECTO[k]);
    const s = { h: LETRA_ESTILO[x.estilo] };
    if (x.estilo === 'resaltador') s.hc = LETRA_TONO[x.tono];
    if (x.estilo === 'luz') s.hz = x.segundos;
    if (oscuro === true) s.hn = 1;
    return s;
  };
  return { c: uno('c'), d: uno('d') };
}

/* Lo que de verdad vale de lo que trae un enlace (notaEnPdf.limpiarNota): { h, hc?, hz?, hn?, hb? }, o {} si no hay un estilo
   que valga. El tono solo con el resaltador; los segundos solo con la luz; lo impreso solo con el resaltador. */
export function limpiarSello(x) {
  const salida = {};
  if (!x || typeof x !== 'object' || typeof x.h !== 'string' || !propia(ESTILO_DE_LETRA, x.h)) return salida;
  salida.h = x.h;
  if (x.h === 'r') {
    if (typeof x.hc === 'string' && propia(TONO_DE_LETRA, x.hc)) salida.hc = x.hc;
    if (x.hb === 1) salida.hb = 1;
  }
  if (x.h === 'z' && segundosValidos(x.hz)) salida.hz = x.hz;
  if (x.hn === 1) salida.hn = 1;
  return salida;
}

/* ---- Lo que lee el lector ---- */
/* De una nota limpia: null si es de antes (sin `h`), o { letra, estilo, tono, segundos, oscuro, impreso } */
export function resalteDeNota(nota) {
  if (!nota || typeof nota !== 'object' || typeof nota.h !== 'string' || !propia(ESTILO_DE_LETRA, nota.h)) return null;
  const tono = typeof nota.hc === 'string' && propia(TONO_DE_LETRA, nota.hc) ? TONO_DE_LETRA[nota.hc] : 'amarillo';
  return {
    letra: nota.h, estilo: ESTILO_DE_LETRA[nota.h], tono,
    segundos: nota.h === 'z' && segundosValidos(nota.hz) ? nota.hz : LUZ_DEFECTO,
    oscuro: nota.hn === 1, impreso: nota.h === 'r' && nota.hb === 1
  };
}

/* Las capas que arma el lector para cada estilo (el lector las pone en una caja aparte, sobre la imagen de la pagina):
     marcador (el resaltador, solo si el PDF no lo trae impreso) · calor y luz (la luz) · lavado (la tinta) · pincel · brillo
   y la estrella del margen, que va en la pagina y no en la caja. «Lineas» no lleva capas: su punteado es del propio boton. */
export function capasDe(datos) {
  const vacio = { capas: [], estrella: false };
  if (!datos) return vacio;
  switch (datos.estilo) {
    case 'resaltador': return { capas: datos.impreso ? [] : ['marcador'], estrella: false };
    case 'luz': return { capas: ['calor', 'luz'], estrella: false };
    case 'margen': return { capas: [], estrella: true };
    case 'tinta': return { capas: ['lavado'], estrella: false };
    case 'pincel': return { capas: ['pincel'], estrella: false };
    case 'brillo': return { capas: ['brillo'], estrella: false };
    default: return vacio;
  }
}

/* ---- Los tonos del resaltador ----
   De dia, sobre papel claro, el color se MULTIPLICA (la tinta se sigue leyendo debajo); de noche, sobre papel oscuro, se pone un
   tono bajo que se SUMA (screen). Los mismos tonos para lo que imprime el PDF y para lo que pinta el lector. */
export const TONOS_CLAROS = Object.freeze({ amarillo: '#FFE36E', naranja: '#FFC58A', oro: '#F0CF8C', salvia: '#CFE3B8', rosa: '#F8CBD3', celeste: '#C3E3F2' });
export const TONOS_OSCUROS = Object.freeze({ amarillo: '#4C4000', naranja: '#5A2C04', oro: '#4C3B0C', salvia: '#1C4026', rosa: '#56223D', celeste: '#0A3F58' });
export const tonoDe = (tono, oscuro) => (oscuro ? TONOS_OSCUROS : TONOS_CLAROS)[tonoValido(tono) ? tono : 'amarillo'];
/* El nombre del tono de una letra del enlace ('a' -> 'amarillo'); 'amarillo' si no es una */
export const nombreDeTono = (letra) => (typeof letra === 'string' && propia(TONO_DE_LETRA, letra) ? TONO_DE_LETRA[letra] : 'amarillo');

/* EL TONO SOBRE UN PAPEL CONCRETO (el del capitulo): el claro sobre papel claro, el bajo sobre papel oscuro; y si el papel es
   casi del mismo color que el tono (un amarillo #FFE36E con el amarillo, un #4C4000 con el amarillo de noche) el marcador no se
   veria: se acerca al negro (papel claro) o al blanco (papel oscuro) hasta que se distinga, sin salirse de lo que deja leer la
   tinta. Devuelve '#rrggbb'. */
const DISTINTO = 1.1;
const hex2 = (n) => n.toString(16).padStart(2, '0');
export function tonoSobrePapel(tono, papel) {
  const p = leerColor(papel);
  const oscuro = !!p && esOscuro(p);
  const base = tonoDe(tono, oscuro);
  const c = leerColor(base);
  if (!p || !c || contraste(c, p) >= DISTINTO) return base;
  const a = oscuro ? 255 : 0;
  for (const f of [0.12, 0.2, 0.28, 0.36]) {
    const m = c.map((v) => Math.round(v * (1 - f) + a * f));
    if (contraste(m, p) >= DISTINTO || f === 0.36) return `#${m.map(hex2).join('')}`;
  }
  return base;
}

/* ---- Lo que imprime el PDF ----
   El PDF solo lleva lo que se ve igual en CUALQUIER visor: «Líneas» el punteado (la regla de siempre de hoja.js, no se toca) y
   el «Resaltador» su color plano; los demas estilos no imprimen nada y la pagina queda limpia (el lector pinta encima). La
   «Marca al margen» tampoco imprime la estrella: el texto corre en columnas dentro de una sola hoja larga y a esa altura no se
   sabe de que lado del libro cae cada renglon; el lector, que si lo sabe, la pone en el margen de fuera. El marcador no mueve
   ni una letra: es solo el fondo de la palabra.
   Se escribe para las dos clases que usa la hoja: `nota--cita` y `nota--def`. */
const ESQUINAS = '.2em .42em .26em .5em / .34em .3em .4em .26em';
export function cssImpreso(resalte, { oscuro = false } = {}) {
  const r = resalte && typeof resalte === 'object' ? resalte : RESALTE_DEFECTO;
  const clases = { c: 'nota--cita', d: 'nota--def' };
  let css = '';
  for (const k of ['c', 'd']) {
    const x = normal(r[k], RESALTE_DEFECTO[k]);
    if (x.estilo === 'lineas') continue;
    const marcador = x.estilo === 'resaltador'
      ? ` background-color: ${tonoDe(x.tono, oscuro === true)}; border-radius: ${ESQUINAS}; -webkit-box-decoration-break: clone; box-decoration-break: clone;`
      : '';
    css += `\n.libro .${clases[k]} { text-decoration: none;${marcador} }`;
  }
  return css;
}

/* ---- El pincel: un trazo a mano ----
   Un camino cerrado de 100 x 10: el borde de arriba y el de abajo; aprieta al empezar y se levanta al final. La misma semilla da
   el mismo trazo. Los numeros salen de aqui, nunca de la nota. */
export function trazoPincel(semilla) {
  let s = (Number.isFinite(semilla) ? Math.abs(Math.trunc(semilla)) % 100000 : 1) * 9301 + 49297;
  const azar = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const n = 22, fase = azar() * 6, arriba = [], abajo = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = t * 100;
    const grueso = t < 0.07 ? 2.2 + 3.6 * (t / 0.07) : 5.8 * Math.pow(1 - (t - 0.07) / 0.93, 0.55) + 0.5;
    const centro = 5.6 - 1.6 * t + 0.7 * Math.sin(t * 5.2 + fase) + (azar() - 0.5) * 0.35;
    arriba.push([x, centro - grueso / 2]);
    abajo.push([x, centro + grueso / 2 + (azar() - 0.5) * 0.3]);
  }
  const p = (a) => a.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(2)}`).join(' L');
  return `M${p(arriba)} L${p(abajo.reverse())} Z`;
}

/* ---- Las capas, en el DOM (sin tocar la pagina: `doc` es el documento) ----
   `lugar`: la caja de la palabra en la pagina, en partes de 0 a 1 ({ x, y, w, h }, la misma del enlace del PDF).
   `altoPagina`: lo que mide la pagina en pixeles (de ahi sale el tamaño de la letra: 0,8 del alto de la caja).
   `indice`: la semilla del trazo del pincel.
   Devuelve { caja, estrella }: `caja` (o null si el estilo no lleva capas) va DESPUES del boton de la nota, y `estrella` (o null)
   en la pagina. null si no hay nada que armar. */
const SVG = 'http://www.w3.org/2000/svg';
const ESTRELLA = 'M12 1.5c.7 5.6 3.3 8.6 9.8 10.5-6.5 1.9-9.1 4.9-9.8 10.5-.7-5.6-3.3-8.6-9.8-10.5C8.7 10.1 11.3 7.1 12 1.5Z';
const pct = (v) => `${+(v * 100).toFixed(3)}%`;
const medida = (v) => typeof v === 'number' && Number.isFinite(v);
function lugarSano(l) {
  if (!l || typeof l !== 'object' || ![l.x, l.y, l.w, l.h].every(medida) || !(l.w > 0) || !(l.h > 0)) return null;
  const x = Math.min(1, Math.max(-0.5, l.x)), y = Math.min(1, Math.max(-0.5, l.y));
  return { x, y, w: Math.min(1.5, l.w), h: Math.min(1, l.h) };
}

export function asegurarDefs(doc) {
  if (!doc || typeof doc.getElementById !== 'function' || doc.getElementById('rs-defs') || !doc.body) return;
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('id', 'rs-defs');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.position = 'absolute';
  /* El borde seco del pincel */
  const f = doc.createElementNS(SVG, 'filter');
  f.setAttribute('id', 'rs-seco');
  f.setAttribute('x', '-5%'); f.setAttribute('y', '-40%'); f.setAttribute('width', '110%'); f.setAttribute('height', '180%');
  const t = doc.createElementNS(SVG, 'feTurbulence');
  t.setAttribute('type', 'fractalNoise'); t.setAttribute('baseFrequency', '.9 .35'); t.setAttribute('numOctaves', '2'); t.setAttribute('seed', '7'); t.setAttribute('result', 'r');
  const d = doc.createElementNS(SVG, 'feDisplacementMap');
  d.setAttribute('in', 'SourceGraphic'); d.setAttribute('in2', 'r'); d.setAttribute('scale', '1.4'); d.setAttribute('xChannelSelector', 'R'); d.setAttribute('yChannelSelector', 'G');
  f.append(t, d);
  svg.append(f);
  doc.body.append(svg);
}

export function crearResalte(doc, datos, { lugar, altoPagina, indice } = {}) {
  const l = lugarSano(lugar);
  if (!datos || !l) return null;
  const { capas, estrella } = capasDe(datos);
  const salida = { caja: null, estrella: null };
  if (capas.length) {
    const caja = doc.createElement('span');
    caja.className = 'flip__rs';
    caja.setAttribute('aria-hidden', 'true');
    caja.dataset.rs = datos.letra;
    if (datos.estilo === 'resaltador') caja.dataset.tono = datos.tono;
    if (datos.oscuro) caja.dataset.oscuro = '1';
    Object.assign(caja.style, { left: pct(l.x), top: pct(l.y), width: pct(l.w), height: pct(l.h) });
    if (medida(altoPagina) && altoPagina > 0) caja.style.fontSize = `${Math.round(0.8 * l.h * altoPagina * 10) / 10}px`;
    for (const c of capas) {
      if (c === 'pincel') {
        const svg = doc.createElementNS(SVG, 'svg');
        svg.classList.add('rs-pincel');
        svg.setAttribute('viewBox', '0 0 100 10');
        svg.setAttribute('preserveAspectRatio', 'none');
        const p = doc.createElementNS(SVG, 'path');
        p.setAttribute('d', trazoPincel(indice));
        p.setAttribute('fill', 'currentColor');
        p.setAttribute('filter', 'url(#rs-seco)');
        svg.append(p);
        caja.append(svg);
      } else if (c === 'luz') {
        const luz = doc.createElement('span');
        luz.className = 'rs-luz';
        const haz = doc.createElement('span');
        haz.className = 'rs-haz';
        luz.append(haz);
        caja.append(luz);
      } else {
        const x = doc.createElement('span');
        x.className = `rs-${c}`;
        caja.append(x);
      }
    }
    salida.caja = caja;
  }
  if (estrella) {
    const e = doc.createElement('span');
    e.className = 'flip__estrella';
    e.setAttribute('aria-hidden', 'true');
    if (datos.oscuro) e.dataset.oscuro = '1';
    e.style.top = pct(l.y + l.h / 2);
    const svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = doc.createElementNS(SVG, 'path');
    p.setAttribute('d', ESTRELLA);
    p.setAttribute('fill', 'currentColor');
    svg.append(p);
    e.append(svg);
    salida.estrella = e;
  }
  return salida;
}

/* La luz de este momento: de las marcas ({ hoja, p (el numero de la pagina), y, x, vivo }), las que estan en una hoja que se ve y siguen en la pagina, de
   arriba abajo (y de izquierda a derecha), a lo mas LUZ_MAX_MARCAS; cada una con su retraso. Pestaña escondida o «menos movimiento»:
   ninguna. */
export function planDeLuz(marcas, hojasVisibles, { escondida = false, quieto = false } = {}) {
  if (escondida || quieto || !Array.isArray(marcas) || !hojasVisibles || typeof hojasVisibles.has !== 'function') return [];
  return marcas
    .filter((m) => m && m.vivo && hojasVisibles.has(m.hoja))
    .sort((a, b) => ((a.p || 0) - (b.p || 0)) || (a.y - b.y) || (a.x - b.x))
    .slice(0, LUZ_MAX_MARCAS)
    .map((marca, i) => ({ marca, retraso: i * LUZ_RETRASO_MS }));
}
