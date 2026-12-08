/* AJUSTAR UNA TABLA A LO QUE ESTA ESCRITO O PUESTO, como en Excel («Ajustar al contenido» del panel y el doble clic en el borde de una columna).

   COMO SE MIDE. Se copia la tabla (su DOM, tal como se ve en la mesa) a un clon FUERA DE PANTALLA, dentro de una copia vacia del propio editor
   (asi hereda la misma letra, el mismo tamaño y el mismo CSS del libro), y se deja a su aire: `table-layout: auto`, sin anchos. El navegador
   dice lo que pide cada columna con dos anchos: el mas angosto (`min-content`: su palabra mas larga) y el mas ancho (`max-content`: todo en una
   linea). Se mide cuando las letras ya cargaron (`document.fonts.ready`): con una letra de reserva las medidas saldrian distintas de las del PDF.
   El clon nunca toca el documento ni la tabla de verdad, y se quita al terminar.
   COMO SE REPARTE. tipos/tabla.js (`repartoAuto`, `ajustarUna`): la regla de las tablas de HTML y de Word, hasta la caja del texto.
   LAS IMAGENES conservan el tamaño con que se dibujan ahora: la columna se mide con la imagen a ese tamaño y, si la columna cambia, el % de la
   imagen (que es de la celda) se corrige para que siga midiendo lo mismo. Todo en UNA transaccion: un solo Ctrl+Z. */
import { closeHistory } from '@tiptap/pm/history';
import { LIMITES, ajustarUna, anchosDeNodo, cajaEnMm, repartoAuto } from '../../../../contenido/taller/tipos/tabla.js';
import { escalaDe } from './ArrastreTabla.js';
import { anchosDibujados, celdasDe, fijarAnchos, tablaEn } from './OperacionesTabla.js';
import { tablaDeDom } from './TiradoresTabla.js';

const MM_POR_PX = 25.4 / 96;
const comas = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const decir = (mesa, t) => { if (t && mesa && mesa.decir) mesa.decir(t); };

/* Lo que tiene escrito o puesto una celda del modelo (texto, imagen o boton) */
const tieneAlgo = (nodo) => {
  let hay = false;
  nodo.descendants((n) => { if (n.isText ? n.text.trim() : (n.type.name === 'imagen' || n.type.name === 'boton')) hay = true; return !hay; });
  return hay;
};

/* Las columnas sin nada escrito ni puesto (en ninguna celda que las cubra) */
export function columnasVacias(t) {
  const vacias = new Array(t.mapa.width).fill(true);
  for (const c of celdasDe(t)) if (tieneAlgo(c.nodo)) for (let k = c.left; k < c.right; k++) vacias[k] = false;
  return vacias;
}

/* Espera a que las letras carguen. Es lo UNICO que se espera: despues de esto todo (la tabla, las imagenes, las columnas vacias, el clon y la
   transaccion) se hace en el mismo instante, con la tabla de ahora: lo que se escriba mientras se esperaba cuenta. */
export async function letrasListas() {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* sin lista de letras: se mide con las que hay */ } }
}

/* Mide el ancho que pide cada columna: { min, max } en mm (de la hoja, sin el zoom de la mesa). Sin esperas: va despues de `letrasListas`. */
export function medirColumnas(view, t, tablaDom) {
  const celdas = celdasDe(t), z = escalaDe(tablaDom) || 1, n = t.mapa.width;
  const sonda = view.dom.cloneNode(false), anfitrion = view.dom.parentElement;
  sonda.removeAttribute('id'); sonda.removeAttribute('contenteditable');
  sonda.setAttribute('aria-hidden', 'true'); sonda.inert = true;
  for (const [k, v] of [['position', 'absolute'], ['left', '-100000px'], ['top', '0'], ['visibility', 'hidden'], ['pointer-events', 'none'], ['width', '50000px'], ['height', 'auto'], ['columns', 'auto'], ['column-height', 'auto'], ['overflow', 'visible'], ['transform', 'none']]) sonda.style.setProperty(k, v);
  const clon = tablaDom.cloneNode(true);
  const colgroup = clon.querySelector(':scope > colgroup');
  if (colgroup) colgroup.remove();
  clon.removeAttribute('style');
  clon.querySelectorAll('[contenteditable]').forEach((e) => e.removeAttribute('contenteditable'));
  /* Una imagen mide lo que se dibuja ahora (su % es de la celda, que aqui no tiene ancho): se pone en px, a ese tamaño */
  const dibujadas = tablaDom.querySelectorAll('figure.imagen'), copias = clon.querySelectorAll('figure.imagen');
  if (dibujadas.length === copias.length) dibujadas.forEach((f, i) => { copias[i].style.width = `${f.getBoundingClientRect().width / z}px`; copias[i].style.maxWidth = 'none'; });
  sonda.append(clon);
  anfitrion.append(sonda);
  try {
    const leer = (ancho) => {
      clon.style.setProperty('table-layout', 'auto'); clon.style.setProperty('width', ancho);
      const caja = clon.getBoundingClientRect(), tds = clon.querySelectorAll('tr > td, tr > th'), borde = new Array(n + 1).fill(null);
      if (tds.length !== celdas.length) throw new Error('la tabla copiada no es la de antes');
      celdas.forEach((c, k) => {
        const r = tds[k].getBoundingClientRect();
        if (borde[c.left] === null) borde[c.left] = r.left - caja.left;
        if (borde[c.right] === null) borde[c.right] = r.right - caja.left;
      });
      borde[0] = 0; borde[n] = borde[n] === null ? caja.width : borde[n];
      /* Un borde que ninguna celda empieza ni termina (una columna cubierta por uniones) se reparte entre los vecinos */
      for (let i = 1; i < n; i++) {
        if (borde[i] !== null) continue;
        let j = i + 1;
        while (borde[j] === null) j++;
        const desde = borde[i - 1], paso = (borde[j] - desde) / (j - i + 1);
        for (let k = i; k < j; k++) borde[k] = desde + paso * (k - i + 1);
      }
      return Array.from({ length: n }, (_, i) => ((borde[i + 1] - borde[i]) / z) * MM_POR_PX);
    };
    return { min: leer('min-content'), max: leer('max-content') };
  } finally {
    sonda.remove();
  }
}

/* Lo que mide cada imagen de la tabla ahora, en px de la hoja, junto a donde esta en el documento: [{ pos, attrs, celda, px }] */
function imagenesDe(view, t, tablaDom) {
  const z = escalaDe(tablaDom) || 1, lista = [];
  for (const c of celdasDe(t)) {
    c.nodo.descendants((nodo, pos) => {
      if (nodo.type.name !== 'imagen') return true;
      const abs = t.inicio + c.rel + 1 + pos, dom = view.nodeDOM(abs);
      if (dom && dom.nodeType === 1) lista.push({ pos: abs, attrs: nodo.attrs, celda: c, px: dom.getBoundingClientRect().width / z });
      return false;
    });
  }
  return lista;
}

/* Las imagenes siguen midiendo lo mismo con las columnas nuevas: su % es de la celda (ancho de la columna menos el aire de los dos lados) */
function conservarImagenes(tr, t, anchos, imagenes) {
  const padTabla = t.nodo.attrs.pad ?? LIMITES.padDefectoMm;
  for (const im of imagenes) {
    const mm = anchos.slice(im.celda.left, im.celda.right).reduce((s, x) => s + x, 0), pad = im.celda.nodo.attrs.pad ?? padTabla, dentro = (mm - 2 * pad) / MM_POR_PX;
    if (!(dentro > 0)) continue;
    const pct = Math.min(100, Math.max(5, Math.round((im.px / dentro) * 100)));
    if (pct !== im.attrs.anchoPct) tr.setNodeMarkup(tr.mapping.map(im.pos), null, { ...im.attrs, anchoPct: pct });
  }
}

const sumaDe = (a) => Math.round(a.reduce((s, x) => s + x, 0) * 10) / 10;

/* Pone `anchos` (y las imagenes) en la tabla donde esta ahora. false si la tabla ya no esta o cambio de forma mientras se media. */
function escribir(view, tablaDom, anchos, imagenes) {
  const t = tablaDom.isConnected && tablaDeDom(view, tablaDom);
  if (!t || t.mapa.width !== anchos.length) return null;
  const tr = fijarAnchos(view.state, t, anchos);
  if (tr) { conservarImagenes(tr, t, anchos, imagenes); view.dispatch(closeHistory(tr)); }
  return { t: tablaEn({ selection: { $from: view.state.doc.resolve(Math.min(t.pos + 1, view.state.doc.content.size)) } }) || t, cambio: !!tr };
}

/* Un ajuste a la vez por editor: un segundo toque mientras se mide no empieza otro */
const ocupadas = new WeakSet();

/* Corre `hacer(t)` con la tabla de AHORA (despues de esperar las letras), con el estado «ocupado» a la vista (`ocupado(true|false)`), un aviso
   «Midiendo…» solo si tarda mas de 400 ms, y cualquier fallo dicho en voz alta. */
async function conTabla(view, tablaDom, mesa, ocupado, hacer) {
  const tx = (mesa && mesa.tx) || {};
  if (!tablaDom || !view.editable || ocupadas.has(view)) return false;
  ocupadas.add(view);
  if (ocupado) ocupado(true);
  const reloj = setTimeout(() => decir(mesa, tx.tablaMidiendo), 400);
  try {
    await letrasListas();
    const t = tablaDom.isConnected && tablaDeDom(view, tablaDom);
    if (!t) { decir(mesa, tx.tablaAjusteCambio); return false; }
    return hacer(t, tx);
  } catch (e) {
    decir(mesa, tx.tablaAjusteFallo);
    return false;
  } finally {
    clearTimeout(reloj);
    ocupadas.delete(view);
    if (ocupado) ocupado(false);
  }
}

/* «Al contenido»: toda la tabla */
export function ajustarTabla(view, tablaDom, mesa, { ocupado = null } = {}) {
  return conTabla(view, tablaDom, mesa, ocupado, (t, tx) => {
    const medidas = medirColumnas(view, t, tablaDom), caja = cajaEnMm(view.dom.offsetWidth), imagenes = imagenesDe(view, t, tablaDom);
    const anchos = repartoAuto(medidas.min, medidas.max, caja, columnasVacias(t));
    if (!anchos.length) { decir(mesa, tx.tablaAjusteFallo); return false; }
    const r = escribir(view, tablaDom, anchos, imagenes);
    if (!r) { decir(mesa, tx.tablaAjusteCambio); return false; }
    decir(mesa, r.cambio ? (tx.tablaAjustarDicho || '').replace('{mm}', comas(sumaDe(anchos))) : tx.tablaAjusteNada);
    return r.cambio;
  });
}

/* El doble clic en el borde de la columna `indice` (o «Ajustar esta columna» del panel): solo esa columna */
export function ajustarColumna(view, { tablaDom, indice }, mesa, { ocupado = null } = {}) {
  return conTabla(view, tablaDom, mesa, ocupado, (t, tx) => {
    if (!(indice >= 0 && indice < t.mapa.width)) { decir(mesa, tx.tablaAjusteCambio); return false; }
    const medidas = medirColumnas(view, t, tablaDom), caja = cajaEnMm(view.dom.offsetWidth), imagenes = imagenesDe(view, t, tablaDom);
    const anchos = ajustarUna(anchosDibujados(t, caja), medidas.min, medidas.max, indice, caja, columnasVacias(t));
    const r = escribir(view, tablaDom, anchos, imagenes);
    if (!r) { decir(mesa, tx.tablaAjusteCambio); return false; }
    decir(mesa, r.cambio ? (tx.tablaColAjustada || '').replace('{n}', String(indice + 1)).replace('{mm}', comas(anchosDeNodo(r.t.nodo)[indice])) : tx.tablaAjusteNada);
    return r.cambio;
  });
}
