/* ARRASTRAR EL BORDE DE UNA COLUMNA O DE UNA FILA en la mesa, como en Google Docs. Un plugin del editor:

   · Con el puntero cerca de un borde de celda (4 px) el cursor cambia a «col-resize» o «row-resize». Cerca de una esquina manda el borde mas cercano.
   · Al apretar y arrastrar se ve la medida nueva en el momento (solo la vista: el documento no se toca), y al soltar se escribe UNA transaccion
     (un solo Ctrl+Z) por las mismas ordenes del panel (OperacionesTabla.js): lo que se arrastra y lo que se escribe en un numero dan lo mismo.
   · La mesa se acerca y se aleja con `transform: scale`: los pixeles de la pantalla se pasan a los de la hoja con la escala de la propia celda.
   · Una columna va de 4 a 400 mm y una fila de 0 a 400 mm (el alto de una fila es un minimo: nunca corta el texto).

   Con el teclado: los mismos numeros en el panel de la derecha. */
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { TableMap } from '@tiptap/pm/tables';
import { LIMITES, anchosDeNodo } from '../../../../contenido/taller/tipos/tabla.js';
import { fijarAltoFila, fijarAnchoColumnas, tablaEn } from './OperacionesTabla.js';
import { pintarTabla } from './VistaTabla.js';

export const TOLERANCIA_PX = 4;
const MM_POR_PX = 25.4 / 96;
const CELDA = 'td, th';

/* La celda del editor que contiene a `el`: { tabla (como OperacionesTabla.tablaEn), rect } */
function celdaDeDom(view, el) {
  const celda = el && el.closest ? el.closest(CELDA) : null;
  if (!celda || !view.dom.contains(celda)) return null;
  let pos;
  try { pos = view.posAtDOM(celda, 0); } catch (e) { return null; }
  const $p = view.state.doc.resolve(pos);
  let celdaProfundidad = -1;
  for (let d = $p.depth; d > 0; d--) {
    const n = $p.node(d).type.name;
    if (n === 'tableCell' || n === 'tableHeader') { celdaProfundidad = d; break; }
  }
  if (celdaProfundidad < 0) return null;
  const t = tablaEn({ selection: { $from: $p } });
  if (!t) return null;
  return { dom: celda, t, rect: t.mapa.findCell($p.before(celdaProfundidad) - t.inicio) };
}

/* ¿Cerca de que borde esta el puntero? { tipo: 'col' | 'fila', indice } (la columna o la fila que se mide) o null */
export function bordeCerca(c, x, y, tol = TOLERANCIA_PX) {
  const r = c.dom.getBoundingClientRect(), z = c.dom.offsetWidth ? r.width / c.dom.offsetWidth : 1, t = tol * z;
  const cand = [];
  const dDer = Math.abs(x - r.right), dIzq = Math.abs(x - r.left), dAba = Math.abs(y - r.bottom), dArr = Math.abs(y - r.top);
  if (dDer <= t) cand.push({ tipo: 'col', indice: c.rect.right - 1, d: dDer });
  if (dIzq <= t && c.rect.left > 0) cand.push({ tipo: 'col', indice: c.rect.left - 1, d: dIzq });
  if (dAba <= t) cand.push({ tipo: 'fila', indice: c.rect.bottom - 1, d: dAba });
  if (dArr <= t && c.rect.top > 0) cand.push({ tipo: 'fila', indice: c.rect.top - 1, d: dArr });
  cand.sort((a, b) => a.d - b.d);
  return cand[0] || null;
}

export const arrastreDeTabla = () => {
  let arrastre = null;
  const limpiarPuntero = (view) => { delete view.dom.dataset.tablaBorde; };

  const alMover = (view, e) => {
    if (arrastre || !view.editable) return false;
    const c = celdaDeDom(view, e.target);
    const b = c ? bordeCerca(c, e.clientX, e.clientY) : null;
    if (b) view.dom.dataset.tablaBorde = b.tipo; else limpiarPuntero(view);
    return false;
  };

  const empezar = (view, e) => {
    if (e.button !== 0 || !view.editable || arrastre) return false;
    const c = celdaDeDom(view, e.target);
    const b = c ? bordeCerca(c, e.clientX, e.clientY) : null;
    if (!b) return false;
    e.preventDefault();
    const tablaDom = c.dom.closest('table'), t = c.t, z = c.dom.offsetWidth ? c.dom.getBoundingClientRect().width / c.dom.offsetWidth : 1;
    const a = { tipo: b.tipo, indice: b.indice, x0: e.clientX, y0: e.clientY, z, tablaDom, t, valor: null };
    if (b.tipo === 'col') {
      const anchos = anchosDeNodo(t.nodo), total = anchos.reduce((s, x) => s + x, 0);
      /* La tabla puede estar achicada para caber en la hoja: un milimetro de la tabla no es un milimetro de la pantalla */
      const ancho = tablaDom.getBoundingClientRect().width / z;
      a.k = ancho > 0 ? total / ancho : MM_POR_PX;
      a.inicio = anchos[b.indice]; a.anchos = anchos;
    } else {
      const tr = tablaDom.querySelectorAll('tr')[b.indice];
      a.tr = tr; a.inicio = tr.getBoundingClientRect().height / z * MM_POR_PX; a.estiloAntes = tr.style.height;
    }
    arrastre = a;
    tablaDom.style.touchAction = 'none';
    document.body.classList.add('tal-arrastrando-tabla');
    document.body.dataset.tablaBorde = b.tipo;
    const mover = (ev) => {
      if (!arrastre) return;
      if (a.tipo === 'col') {
        const mm = Math.min(LIMITES.anchoMaxMm, Math.max(LIMITES.anchoMinMm, a.inicio + ((ev.clientX - a.x0) / a.z) * a.k));
        a.valor = Math.round(mm * 10) / 10;
        const anchos = a.anchos.slice();
        anchos[a.indice] = a.valor;
        pintarTabla(a.tablaDom, anchos, a.t.nodo.attrs);
      } else {
        const mm = Math.min(LIMITES.altoMaxMm, Math.max(0, a.inicio + ((ev.clientY - a.y0) / a.z) * MM_POR_PX));
        a.valor = Math.round(mm * 10) / 10;
        a.tr.style.height = `${a.valor}mm`;
      }
    };
    /* Escape cancela: la tabla vuelve a lo que era */
    const tecla = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); terminar({ type: 'pointercancel' }); } };
    const terminar = (ev) => {
      window.removeEventListener('keydown', tecla, true);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', terminar);
      window.removeEventListener('pointercancel', terminar);
      document.body.classList.remove('tal-arrastrando-tabla');
      delete document.body.dataset.tablaBorde;
      const hecho = arrastre;
      arrastre = null;
      limpiarPuntero(view);
      if (!hecho) return;
      /* Lo que se vio durante el arrastre se deshace: lo que queda lo dibuja el documento */
      const revertir = () => {
        hecho.tablaDom.style.touchAction = '';
        pintarTabla(hecho.tablaDom, anchosDeNodo(hecho.t.nodo), hecho.t.nodo.attrs);
        if (hecho.tr) hecho.tr.style.height = hecho.estiloAntes;
      };
      revertir();
      if (ev.type === 'pointercancel' || hecho.valor === null) return;
      /* La tabla puede haber cambiado entre tanto (otro usuario no: pero si un guardado): se vuelve a buscar donde esta */
      const estado = view.state, t = tablaEn({ selection: { $from: estado.doc.resolve(Math.min(hecho.t.inicio + 1, estado.doc.content.size)) } });
      if (!t) return;
      const tr = hecho.tipo === 'col' ? fijarAnchoColumnas(estado, t, [hecho.indice], hecho.valor) : fijarAltoFila(estado, t, hecho.indice, hecho.valor);
      if (tr) view.dispatch(closeHistory(tr));
    };
    window.addEventListener('keydown', tecla, true);
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', terminar);
    window.addEventListener('pointercancel', terminar);
    return true;
  };

  return new Plugin({
    key: new PluginKey('tablaArrastre'),
    props: {
      handleDOMEvents: {
        pointermove: alMover,
        pointerleave: (view) => { if (!arrastre) limpiarPuntero(view); return false; },
        pointerdown: empezar,
        /* Que el borde no empiece una seleccion de celdas ni mueva el cursor: lo pide el propio pointerdown */
        mousedown: (view, e) => { const c = celdaDeDom(view, e.target); return !!(c && bordeCerca(c, e.clientX, e.clientY)); }
      }
    }
  });
};
