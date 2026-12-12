/* EL EDITOR DE UN CAPITULO. Es el unico archivo que trae Tiptap: va en el trozo del Taller, nunca llega a
   quien no lo abre. Cada capitulo tiene el suyo.

   Lo propio del libro va como atributos de parrafo y de titulo (`capital`, `alinear`) y lo que se
   guarda pasa siempre por TextoLibro.js: el editor propone, la lista de permitidos decide. */
import { Editor, Extension } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Llaves } from './Llaves.js';
import { limpiarPegado } from './pegado.js';
import { Imagen } from './nodos/imagen.js';
import { Columna, Columnas } from './nodos/columnas.js';
import { PaginasPdf } from './nodos/paginasPdf.js';
import { PaginaLibre } from './nodos/paginaLibre.js';
import { Formula } from './nodos/formula.js';
import { Boton } from './nodos/boton.js';
import { Pasaje } from './nodos/pasaje.js';
import { Subetapa } from './nodos/subetapa.js';
import { CitaBiblica, Definicion } from './nodos/notas.js';
import { MarcasDeVoz } from './nodos/voces.js';
import { tablas } from './nodos/tabla.js';
import { META_PAGINA } from './Varias.js';
import { POR_NODO } from '../../../../contenido/taller/tipos/indice.js';
import { anclaNueva, esAncla, RE_ANCLA_PAGINA, RE_ANCLA_TITULO } from '../../../../contenido/taller/IndiceLibro.js';
import { atributosDeEspacio } from '../../../../contenido/taller/Renglones.js';

const MARGEN_BARRA_PX = 80;
const CSS_ALINEAR = { izquierda: 'left', centro: 'center', derecha: 'right', justificado: 'justify' };
const DE_CSS = Object.fromEntries(Object.entries(CSS_ALINEAR).map(([k, v]) => [v, k]));

const Formato = Extension.create({
  name: 'formatoLibro',
  addGlobalAttributes() {
    return [
      { types: ['paragraph', 'heading'], attributes: { alinear: {
        default: '',
        parseHTML: (e) => DE_CSS[e.style.textAlign] || '',
        renderHTML: (a) => (a.alinear ? { style: `text-align:${CSS_ALINEAR[a.alinear]}` } : {})
      } } },
      /* El espacio propio del parrafo o del titulo (Renglones.js): renglones y pt. Solo se escribe lo que el autor pidio; lo demas lo
         manda el libro. Al pegar dentro del libro se lee del mismo estilo. */
      { types: ['paragraph', 'heading'], attributes: atributosDeEspacio() },
      /* El ancla fija del titulo (t-xxxxxxxx): el contenido del libro lleva hasta aqui. Al partirlo, la mitad nueva
         recibe otra (la pone `Anclas`). En el HTML va como data-: el editor nunca repite un id de la pagina. */
      { types: ['heading'], attributes: { id: {
        default: '',
        keepOnSplit: false,
        parseHTML: (e) => (RE_ANCLA_TITULO.test(e.getAttribute('data-ancla') || '') ? e.getAttribute('data-ancla') : ''),
        renderHTML: (a) => (a.id ? { 'data-ancla': a.id } : {})
      } } },
      { types: ['paragraph'], attributes: { capital: {
        default: false,
        keepOnSplit: false,
        parseHTML: (e) => e.classList.contains('capital'),
        renderHTML: (a) => (a.capital ? { class: 'capital' } : {})
      } } }
    ];
  }
});

/* Lo pegado trae los datos que quiera, y un dibujo que falla deja el editor roto hasta recargar. Por eso
   las piezas sin texto adentro pasan por su lista de permitidos antes de dibujarse. */
/* Lo pegado nunca trae el ancla de otro lado: un titulo o una pagina copiada de otro capitulo repetiria la suya */
/* `ctx`: { enTabla, info } — `info.recortes` cuenta las filas y celdas que se quedaron fuera de una tabla pegada que pasaba de 40 filas o columnas */
function nodoLimpio(n, ctx = {}) {
  const fila = POR_NODO.get(n.type.name);
  if (n.type.name === 'paginaLibre') {
    const a = fila.datos('paginaLibre', n.attrs);
    /* Como al duplicar: la copia no sale en el contenido hasta que se le ponga nombre (sin filas gemelas) */
    return n.type.create({ ...a, titulo: '', ancla: '' }, null, n.marks);
  }
  if (n.type.name === 'heading') return n.type.create({ ...n.attrs, id: '' }, fragmentoLimpio(n.content, ctx), n.marks);
  if (fila && fila.contiene === 'nada' && fila.datos) {
    const a = fila.datos(n.type.name, n.attrs);
    /* Un boton de una celda va en su linea: uno suelto no ocupa renglon (como al guardar, TextoLibro) */
    if (ctx.enTabla && n.type.name === 'boton') a.suelto = null;
    return n.type.create(a, null, n.marks);
  }
  if (n.type.name === 'columnas') return n.type.create(fila.datos('columnas', n.attrs), fragmentoLimpio(n.content, ctx), n.marks);
  /* Una tabla pegada: sus atributos por la misma regla de siempre (tipos/tabla.js), celda por celda */
  if (fila && fila.tipo === 'tabla') {
    let contenido = n.content;
    if (n.type.name === 'table') {
      /* Mas de 40 filas o columnas, una union que se sale, un hueco, un encabezado unido hacia abajo: se corta y se cuenta, como al guardar (tipos/tabla.js → arreglar) */
      const cuenta = { descartados: 0 }, arreglada = fila.arreglar('table', {}, n.toJSON().content || [], cuenta);
      contenido = n.type.schema.nodeFromJSON({ type: 'table', attrs: n.attrs, content: arreglada }).content;
      if (ctx.info) ctx.info.recortes += cuenta.recortes || 0;
    }
    return n.type.create(fila.datos(n.type.name, n.attrs), fragmentoLimpio(contenido, { ...ctx, enTabla: true }), n.marks);
  }
  return n.isText || !n.content.size ? n : n.copy(fragmentoLimpio(n.content, ctx));
}
function fragmentoLimpio(f, ctx = {}) {
  const hijos = [];
  f.forEach((n) => hijos.push(nodoLimpio(n, ctx)));
  return Fragment.fromArray(hijos);
}

/* LA GUARDA DE LAS PAGINAS. Una pagina libre no cabe en una seleccion de texto: Ctrl+A y borrar, o escribir
   encima, se llevarian paginas enteras sin que nadie lo pidiera. Solo las borra quien dice que borra una
   pagina (`META_PAGINA`). Deshacer si puede, porque Ctrl+Y la trae de vuelta, pero se avisa. */
export { META_PAGINA };
/* Se cuentan, no se siguen una por una: guardar una pagina libre la reemplaza entera, y seguirla la bloquearia.
   Solo se entra a las columnas, que pueden llevarlas: asi no se recorre todo el texto en cada tecla. */
const paginasLibres = (doc) => {
  let n = 0;
  doc.descendants((x) => { if (x.type.name === 'paginaLibre') n++; return x.type.name === 'columnas' || x.type.name === 'columna'; });
  return n;
};

const GuardaPaginas = (o) => Extension.create({
  name: 'guardaPaginas',
  addProseMirrorPlugins() {
    return [new Plugin({
      filterTransaction(tr, state) {
        if (!tr.docChanged || tr.getMeta(META_PAGINA) || tr.getMeta('addToHistory') === false) return true;
        if (paginasLibres(tr.doc) >= paginasLibres(state.doc)) return true;
        if (tr.getMeta('history$')) { o.alDeshacerPagina(); return true; }
        o.alProtegerPagina();
        return false;
      }
    })];
  }
});

/* LAS ANCLAS. Todo titulo tiene la suya, y toda pagina libre con nombre tambien. Despues de cada cambio se
   revisa: un titulo nuevo, o la mitad nueva de uno partido, recibe la suya; si dos se repiten, la segunda cambia
   (la copia queda despues del original). Es solo un nombre: no hace un paso propio de «deshacer» (si va pegado a
   un deshacer o rehacer, queda dentro de ese mismo paso). */
export function anclasQueFaltan(doc) {
  const vistas = new Set(), cambios = [];
  doc.descendants((n, pos) => {
    const t = n.type.name;
    if (t === 'heading') {
      if (!esAncla(RE_ANCLA_TITULO, n.attrs.id) || vistas.has(n.attrs.id)) cambios.push({ pos, k: 'id', v: anclaNueva('t') });
      else vistas.add(n.attrs.id);
      return false;
    }
    if (t === 'paginaLibre') {
      const a = n.attrs;
      if (a.titulo && (!esAncla(RE_ANCLA_PAGINA, a.ancla) || vistas.has(a.ancla))) cambios.push({ pos, k: 'ancla', v: anclaNueva('p') });
      else if (a.titulo) vistas.add(a.ancla);
      return false;
    }
    return t === 'columnas' || t === 'columna';
  });
  return cambios;
}

const Anclas = Extension.create({
  name: 'anclas',
  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction(trs, _, state) {
        if (!trs.some((t) => t.docChanged)) return null;
        const cambios = anclasQueFaltan(state.doc);
        if (!cambios.length) return null;
        const tr = state.tr;
        for (const c of cambios) tr.setNodeAttribute(c.pos, c.k, c.v);
        return tr.setMeta('addToHistory', false);
      }
    })];
  }
});

/* UNA IMAGEN SOLTADA desde fuera (un archivo) sobre el texto: el cursor va al punto donde cayo y la mesa la sube y la pone
   ahi por el mismo camino del boton «Imagen» (taller/SoltarMesa.js escucha `tal-soltar-imagen`). Un PDF, varias cosas, lo
   que cae sobre una pagina libre o lo que se mueve dentro del libro siguen su camino de siempre (false). */
const IMAGEN_SOLTADA = /\.(png|jpe?g|webp|svg)$/i;
function soltarImagen(vista, e, movido) {
  const dt = e.dataTransfer;
  if (movido || !vista.editable || !dt || !dt.files || dt.files.length !== 1) return false;
  const archivo = dt.files[0];
  if (!IMAGEN_SOLTADA.test(String(archivo.name || ''))) return false;
  if (e.target && e.target.closest && e.target.closest('.hoja')) return false;
  const punto = vista.posAtCoords({ left: e.clientX, top: e.clientY });
  if (punto) vista.dispatch(vista.state.tr.setSelection(TextSelection.near(vista.state.doc.resolve(punto.pos))));
  vista.focus();
  vista.dom.dispatchEvent(new CustomEvent('tal-soltar-imagen', { bubbles: true, detail: { archivo } }));
  return true;
}

export function crearEditor(elemento, o) {
  return new Editor({
    element: elemento,
    content: o.contenido,
    editable: o.editable,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false, trailingNode: false, link: { openOnClick: false, autolink: false, linkOnPaste: false } }),
      TextStyle, FontSize, FontFamily, Color, Superscript, Subscript, Formato, Llaves,
      Imagen.configure({ mesa: o.mesa }),
      Columna, Columnas, PaginasPdf,
      PaginaLibre.configure({ mesa: o.mesa }),
      Formula.configure({ mesa: o.mesa }),
      Boton.configure({ mesa: o.mesa }),
      Pasaje.configure({ mesa: o.mesa }),
      Subetapa.configure({ mesa: o.mesa }),
      ...tablas(o.mesa),
      /* Definicion y cita biblica sobre cualquier trozo de texto (nodos/notas.js, la ventana en NotaEditor.js) */
      Definicion, CitaBiblica,
      /* Las palabras de Dios, de Jesus y del Espiritu en su color, marcadas a mano (nodos/voces.js) */
      ...MarcasDeVoz,
      GuardaPaginas(o), Anclas
    ],
    editorProps: {
      transformPastedHTML: limpiarPegado,
      handleDrop: (vista, e, trozo, movido) => soltarImagen(vista, e, movido),
      transformPasted: (s) => {
        const info = { recortes: 0 }, limpio = new Slice(fragmentoLimpio(s.content, { info }), s.openStart, s.openEnd);
        /* Una tabla pegada que pasaba del tope entra recortada, y se dice cuanto quedo fuera */
        if (info.recortes && o.mesa && o.mesa.decir) o.mesa.decir(o.mesa.tx.tablaPegadoRecortado.replace('{n}', String(info.recortes)));
        return limpio;
      },
      attributes: { class: 'libro flujo', 'aria-label': o.etiqueta, 'aria-multiline': 'true', spellcheck: 'true', lang: o.idioma },
      /* Que el cursor nunca quede pegado al borde de la mesa */
      scrollMargin: { top: MARGEN_BARRA_PX, bottom: 60, left: 0, right: 0 },
      scrollThreshold: { top: MARGEN_BARRA_PX, bottom: 60, left: 0, right: 0 },
      handleKeyDown: (vista, e) => {
        if (e.altKey && e.key === 'F10') { e.preventDefault(); o.alBarra(); return true; }
        /* Enter sobre una imagen, una formula, un boton, un pasaje o una subetapa hace lo mismo que el clic */
        const sel = vista.state.selection;
        if (e.key === 'Enter' && sel.node && ['imagen', 'formula', 'boton', 'pasaje', 'subetapa'].includes(sel.node.type.name)) { e.preventDefault(); vista.nodeDOM(sel.from).click(); return true; }
        return false;
      }
    },
    onUpdate: () => o.alCambiar(),
    onSelectionUpdate: () => o.alMover(),
    onFocus: () => o.alEnfocar()
  });
}
