/* La parte de EDITOR de las tablas (el modelo y la salida estan en contenido/taller/tipos/tabla.js).

   Se usa `@tiptap/extension-table` (MIT, solo se carga en el Taller): sus ordenes (agregar y quitar filas y columnas, unir y dividir
   celdas, encabezado, Tab entre celdas) y la seleccion de celdas de prosemirror-tables. Lo demas es de aqui:
     · los atributos (tipos/tabla.js: `datos` los revisa al pegar y al guardar),
     · la vista de la tabla (sus columnas salen de las celdas y se vuelven a dibujar con cada cambio),
     · las lineas de afuera (que celdas son de la primera fila y de la primera columna),
     · los topes (40 filas y columnas, uniones de hasta 10) y el ancho de las columnas que nadie dijo.
   Las lineas, el ancho y el relleno NO son `border` ni `width` de cada celda: ver el comentario de tipos/tabla.js. */
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { TableMap } from '@tiptap/pm/tables';
import { LIMITES, anchosDeColumnas, anchosDeNodo, atributosDeFilas, claseDeCelda, datos, estiloDeCelda, rejilla } from '../../../../../contenido/taller/tipos/tabla.js';
import { estiloSeguro } from '../../../../../contenido/taller/armar.js';
import { arrastreDeTabla } from '../ArrastreTabla.js';
import { tiradoresDeTabla } from '../TiradoresTabla.js';
import { ajustarColumna } from '../AjusteTabla.js';
import { pintarTabla } from '../VistaTabla.js';
import { heredarLineas, rectElegido, tablaEn } from '../OperacionesTabla.js';

/* Lo de cada celda que se guarda; el resto lo pone la regla de siempre (tipos/tabla.js → datos) */
const CLAVES_CELDA = ['colwidth', 'alinear', 'valign', 'fondo', 'pad', 'bt', 'br', 'bb', 'bl'];
const SIN_VALOR = { colwidth: null, alinear: '', valign: 'arriba', fondo: '', pad: null, bt: '', br: '', bb: '', bl: '' };

/* Los atributos en el HTML (copiar y pegar dentro del libro). `data-t` lleva lo que `datos` dejaria pasar; lo de fuera (Word, Docs) llega sin el. */
const leerT = (e) => {
  try { return JSON.parse(e.getAttribute('data-t') || '{}'); } catch (x) { return {}; }
};
const escribirT = (a) => JSON.stringify(a);
const estiloEnTexto = (e) => Object.entries(e).filter(([k, v]) => estiloSeguro(k, v)).map(([k, v]) => `${k}:${v}`).join(';');
const entero = (e, k) => { const n = Number(e.getAttribute(k)); return Number.isInteger(n) && n > 0 ? n : 1; };
const vaciaEl = (e) => !e.children.length && !(e.textContent || '').replace(/[ \t\r\n\f]+/g, '');

export { anchosDeNodo, atributosDeFilas };

function celda(Base, { name: nombre, etiqueta }) {
  return Base.extend({
    name: nombre,
    content: '(paragraph | bulletList | orderedList | imagen | boton)+',
    addAttributes() {
      const a = {
        colspan: { default: 1, parseHTML: (e) => datos('tableCell', { colspan: entero(e, 'colspan') }).colspan || 1, rendered: false },
        rowspan: { default: 1, parseHTML: (e) => datos('tableCell', { rowspan: entero(e, 'rowspan') }).rowspan || 1, rendered: false }
      };
      for (const k of CLAVES_CELDA) a[k] = { default: SIN_VALOR[k], parseHTML: (e) => datos('tableCell', { ...leerT(e), colspan: entero(e, 'colspan') })[k] ?? SIN_VALOR[k], rendered: false };
      return a;
    },
    parseHTML() {
      return [
        { tag: etiqueta, getAttrs: (e) => (vaciaEl(e) ? {} : false), getContent: (_e, esquema) => esquema.nodes[nombre].createAndFill().content },
        { tag: etiqueta }
      ];
    },
    renderHTML({ node }) {
      const a = node.attrs, d = datos('tableCell', a), at = { style: estiloEnTexto(estiloDeCelda(a)) };
      /* La celda centrada o a la derecha lleva su clase: sus botones sin lugar propio la siguen (el css del libro, tipos/tabla.js) */
      const clase = claseDeCelda(a);
      if (clase) at.class = clase;
      if (d.colspan) at.colspan = String(d.colspan);
      if (d.rowspan) at.rowspan = String(d.rowspan);
      if (Object.keys(d).length) at['data-t'] = escribirT(d);
      return [etiqueta, at, 0];
    }
  });
}

export const Celda = celda(TableCell, { name: 'tableCell', etiqueta: 'td' });
export const Encabezado = celda(TableHeader, { name: 'tableHeader', etiqueta: 'th' });

export const Fila = TableRow.extend({
  name: 'tableRow',
  /* Su alto minimo se dibuja aqui, y el arrastre de un borde de fila lo cambia en el momento sin que el editor lo tome por un cambio del texto */
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('tr');
      const pintar = (n) => { const alto = datos('tableRow', n.attrs).alto; dom.style.height = alto ? `${alto}mm` : ''; };
      pintar(node);
      return {
        dom, contentDOM: dom,
        ignoreMutation: (m) => m.type === 'attributes' && m.target === dom,
        update(n) { if (n.type !== node.type) return false; node = n; pintar(n); return true; }
      };
    };
  },
  addAttributes() {
    return { alto: { default: null, parseHTML: (e) => datos('tableRow', leerT(e)).alto ?? null, rendered: false } };
  },
  renderHTML({ node }) {
    const d = datos('tableRow', node.attrs), at = {};
    if (d.alto) { at.style = `height:${d.alto}mm`; at['data-t'] = escribirT(d); }
    return ['tr', at, 0];
  }
});

/* Las lineas de afuera: la celda de la primera fila dibuja su linea de arriba y la de la primera columna la de la izquierda */
const claveDecoracion = new PluginKey('tablaDecoraciones');
function decoraciones(doc) {
  const lista = [];
  doc.descendants((nodo, pos) => {
    if (nodo.type.name !== 'table') return !nodo.isTextblock;
    const mapa = TableMap.get(nodo), clases = new Map();
    const marca = (rel, c) => clases.set(rel, `${clases.get(rel) || ''} ${c}`.trim());
    for (let c = 0; c < mapa.width; c++) marca(mapa.map[c], 'tb-r0');
    for (let r = 0; r < mapa.height; r++) marca(mapa.map[r * mapa.width], 'tb-c0');
    for (const [rel, clase] of clases) {
      const abs = pos + 1 + rel, n = nodo.nodeAt(rel);
      if (n) lista.push(Decoration.node(abs, abs + n.nodeSize, { class: [...new Set(clase.split(' '))].join(' ') }));
    }
    return false;
  });
  return DecorationSet.create(doc, lista);
}
const Lineas = () => new Plugin({
  key: claveDecoracion,
  state: {
    init: (_, { doc }) => decoraciones(doc),
    apply: (tr, previo) => (tr.docChanged ? decoraciones(tr.doc) : previo)
  },
  props: { decorations(estado) { return claveDecoracion.getState(estado); } }
});

/* Los topes: una orden que dejaria una tabla de mas de 40 filas o columnas, o una union de mas de 10, no se hace (y se avisa).
   Y las columnas que nadie midio (una columna nueva) reciben el ancho de siempre en las celdas, para que cada celda diga lo suyo. */
export function tablaExcede(tabla) {
  if (tabla.childCount > LIMITES.filas) return true;
  const mapa = TableMap.get(tabla);
  if (mapa.width > LIMITES.columnas) return true;
  let malo = false;
  tabla.descendants((n) => {
    if (n.attrs && (n.attrs.colspan > LIMITES.span || n.attrs.rowspan > LIMITES.span)) malo = true;
    return !malo && (n.type.name === 'tableRow');
  });
  return malo;
}

const verificadas = new WeakSet();
export function ajustesDeAncho(doc) {
  const cambios = [];
  doc.descendants((nodo, pos) => {
    if (nodo.type.name !== 'table') return !nodo.isTextblock;
    if (verificadas.has(nodo)) return false;
    /* Una sola pasada por las filas y sus celdas (en el orden de la rejilla): una tabla de 40 × 40 se revisa en cada tecla */
    const filas = atributosDeFilas(nodo), rej = rejilla(filas), anchos = anchosDeColumnas(filas, rej), propios = [];
    let k = 0;
    nodo.forEach((fila, filaDesde) => {
      fila.forEach((celda, celdaDesde) => {
        const c = rej.celdas[k++], quiero = anchos.slice(c.col, c.col + c.cols), tiene = celda.attrs.colwidth;
        if (!Array.isArray(tiene) || tiene.length !== quiero.length || tiene.some((w, i) => w !== quiero[i])) propios.push({ pos: pos + 2 + filaDesde + celdaDesde, attrs: { ...celda.attrs, colwidth: quiero } });
      });
    });
    if (!propios.length) verificadas.add(nodo); else cambios.push(...propios);
    return false;
  });
  return cambios;
}

/* Lo que una transaccion no puede dejar: una tabla fuera de los topes, una tabla dentro de columnas, o una celda del encabezado unida hacia abajo
   (el encabezado se repite sola arriba de cada hoja; si una celda baja, la fila de abajo se correria). Se cuenta lo de ahora y lo de antes:
   una tabla que ya llegaba asi (de antes) no frena todo lo que se escribe despues, solo lo que lo empeora. */
const encabezadoUnido = (tabla) => {
  const f = tabla.child(0);
  let todas = f.childCount > 0, baja = false;
  f.forEach((c) => { if (c.type.name !== 'tableHeader') todas = false; if ((c.attrs.rowspan || 1) > 1) baja = true; });
  return todas && baja;
};
export function revisarTablas(doc) {
  const r = { excede: false, enColumna: 0, encabezado: 0 };
  doc.descendants((n, _, padre) => {
    if (n.type.name === 'table') {
      if (tablaExcede(n)) r.excede = true;
      if (padre && padre.type.name === 'columna') r.enColumna++;
      if (encabezadoUnido(n)) r.encabezado++;
      return false;
    }
    return !n.isTextblock;
  });
  return r;
}

export const Topes = (o) => new Plugin({
  key: new PluginKey('tablaTopes'),
  filterTransaction(tr, estado) {
    if (!tr.docChanged) return true;
    const ahora = revisarTablas(tr.doc);
    let razon = '';
    if (ahora.excede) razon = 'tablaTope';
    else if (ahora.enColumna || ahora.encabezado) {
      const antes = revisarTablas(estado.doc);
      if (ahora.enColumna > antes.enColumna) razon = 'tablaEnColumnasAviso';
      else if (ahora.encabezado > antes.encabezado) razon = 'tablaEncabezadoUnido';
    }
    if (!razon) return true;
    if (o.mesa && o.mesa.decir) o.mesa.decir(o.mesa.tx[razon]);
    return false;
  },
  appendTransaction(trs, _, estado) {
    if (!trs.some((t) => t.docChanged)) return null;
    const cambios = ajustesDeAncho(estado.doc);
    if (!cambios.length) return null;
    const tr = estado.tr;
    for (const c of cambios) tr.setNodeMarkup(c.pos, null, c.attrs);
    return tr.setMeta('addToHistory', false);
  }
});

export const Tabla = Table.extend({
  name: 'table',
  addOptions() { return { ...this.parent?.(), resizable: false, View: null, mesa: null }; },
  addAttributes() {
    return {
      pad: { default: null, parseHTML: (e) => datos('table', leerT(e)).pad ?? null, rendered: false },
      borde: { default: '', parseHTML: (e) => datos('table', leerT(e)).borde || '', rendered: false },
      alinear: { default: '', parseHTML: (e) => datos('table', leerT(e)).alinear || '', rendered: false },
      descripcion: { default: '', parseHTML: (e) => datos('table', leerT(e)).descripcion || '', rendered: false }
    };
  },
  parseHTML() { return [{ tag: 'table' }]; },
  renderHTML({ node }) {
    const d = datos('table', node.attrs), at = { class: 'tabla' };
    if (Object.keys(d).length) at['data-t'] = escribirT(d);
    return ['table', at, ['tbody', 0]];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('table'), colgroup = document.createElement('colgroup'), cuerpo = document.createElement('tbody');
      dom.className = 'tabla tal-tabla';
      cuerpo.className = 'tal-tabla__cuerpo';
      dom.append(colgroup, cuerpo);
      const pintar = (n) => pintarTabla(dom, anchosDeNodo(n), n.attrs);
      pintar(node);
      return {
        dom, contentDOM: cuerpo,
        /* Las columnas y el ancho los pinta esta vista (y el arrastre de un borde, mientras dura): el editor no los toma por un cambio del texto */
        ignoreMutation: (m) => m.type !== 'selection' && !cuerpo.contains(m.target),
        update(n) {
          if (n.type !== node.type) return false;
          node = n;
          pintar(n);
          return true;
        }
      };
    };
  },
  addProseMirrorPlugins() {
    /* El doble clic en el borde de una columna la ajusta a lo escrito (AjusteTabla.js): lo piden el borde de la celda y la tira visible */
    const o = { ...this.options, alDobleClic: (view, info) => ajustarColumna(view, info, this.options.mesa) };
    return [...(this.parent?.() || []), Lineas(), Topes(this.options), arrastreDeTabla(o), tiradoresDeTabla(o)];
  },
  addCommands() {
    const padre = this.parent?.() || {};
    /* Una fila o columna que se agrega junto a una linea propia copia la linea que comparte con la de al lado: si no, la de siempre taparia
       la que se puso a proposito. El mismo paso de Ctrl+Z (todo va en la transaccion de la orden). */
    const conLineas = (nombre, eje, despues) => () => (props) => {
      const t = tablaEn(props.state), rect = t && rectElegido(props.state, t);
      const ok = padre[nombre]()(props);
      if (ok && rect) {
        const [desde, hasta] = eje === 'fila' ? [rect.top, rect.bottom] : [rect.left, rect.right];
        heredarLineas(props.tr, t.pos, eje, despues ? hasta : desde, despues ? hasta - 1 : desde + 1);
      }
      return ok;
    };
    return {
      ...padre,
      addRowAfter: conLineas('addRowAfter', 'fila', true), addRowBefore: conLineas('addRowBefore', 'fila', false),
      addColumnAfter: conLineas('addColumnAfter', 'columna', true), addColumnBefore: conLineas('addColumnBefore', 'columna', false),
      /* Una tabla nueva de `filas` por `columnas`, con las columnas repartidas en `anchoMm` (el ancho de la caja del texto) */
      insertarTabla: ({ filas = 3, columnas = 3, anchoMm = 120, encabezado = true } = {}) => ({ state, tr, dispatch }) => {
        const f = Math.min(LIMITES.filas, Math.max(1, Math.round(filas))), c = Math.min(LIMITES.columnas, Math.max(1, Math.round(columnas)));
        const w = Math.max(LIMITES.anchoMinMm, Math.min(LIMITES.anchoMaxMm, Math.floor((anchoMm / c) * 10) / 10));
        const parrafo = () => ({ type: 'paragraph' });
        const fila = (r) => ({ type: 'tableRow', content: Array.from({ length: c }, () => ({ type: encabezado && r === 0 ? 'tableHeader' : 'tableCell', attrs: { colwidth: [w] }, content: [parrafo()] })) });
        if (!dispatch) return true;
        const nodo = state.schema.nodeFromJSON({ type: 'table', content: Array.from({ length: f }, (_, r) => fila(r)) }), $f = tr.selection.$from;
        /* En un renglon vacio, la tabla ocupa su lugar; si no, entra DESPUES del bloque donde esta el cursor (partir un parrafo en dos dejaria
           su capital y su espacio en las dos mitades). */
        let donde;
        if ($f.depth === 1 && $f.parent.type.name === 'paragraph' && !$f.parent.content.size) { donde = $f.before(1); tr.replaceWith(donde, $f.after(1), nodo); } else { donde = $f.depth ? $f.after(1) : tr.selection.to; tr.insert(donde, nodo); }
        /* Una tabla al final del capitulo deja un renglon debajo: sin el no hay donde seguir escribiendo */
        if (donde >= 0 && donde + tr.doc.nodeAt(donde).nodeSize >= tr.doc.content.size) tr.insert(tr.doc.content.size, state.schema.nodeFromJSON(parrafo()));
        if (donde >= 0) tr.setSelection(TextSelection.near(tr.doc.resolve(donde + 1)));
        dispatch(tr.scrollIntoView());
        return true;
      }
    };
  }
});

/* Las cuatro partes, para el editor */
export const tablas = (mesa) => [Tabla.configure({ resizable: false, mesa }), Fila, Celda, Encabezado];
