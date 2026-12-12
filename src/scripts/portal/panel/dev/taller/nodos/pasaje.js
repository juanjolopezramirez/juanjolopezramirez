/* La parte de EDITOR de un pasaje biblico. Se dibuja con el mismo arbol del PDF (tipos/pasaje.js), asi
   ocupa lo mismo en la mesa y en el papel. Se elige con un clic y se escribe en el panel. Si va en hebreo,
   su letra se trae la primera vez que aparece. Su espacio propio (`interlinea`, `antes`, `despues`) va en el estilo de la figura, por la misma puerta
   de armar.js que el PDF: la mesa, «Ver como libro» y el papel miden igual. */
import { Node } from '@tiptap/core';
import { NodeSelection, Plugin } from '@tiptap/pm/state';
import { cambiador } from './cambiar.js';
import { datos, esHebreo, FUENTE_HEBREO, piezaDePasaje } from '../../../../../contenido/taller/tipos/pasaje.js';
import { armar } from '../../../../../contenido/taller/armar.js';
import { cargarFuente } from '../Fuentes.js';

/* Sin espacio propio (null) manda el del libro. `voces`: quien dice que, marcado a mano en su panel (contenido/taller/vocesPasaje.js) */
const ATRIBUTOS = { texto: '', referencia: '', interlinea: null, antes: null, despues: null, voces: null };

/* De la figura de la mesa a su vista (la mesa la pide al seleccionar un pasaje con el teclado o desde la cinta) */
export const vistaDePasaje = new WeakMap();

export const Pasaje = Node.create({
  name: 'pasaje',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions() { return { mesa: null }; },
  addAttributes() { return Object.fromEntries(Object.entries(ATRIBUTOS).map(([k, v]) => [k, { default: v }])); },
  parseHTML() {
    return [{ tag: 'div[data-pasaje]', getAttrs: (e) => {
      /* Lo pegado entra por la misma puerta que lo guardado (datos): solo sus claves, con su limpieza y sus topes; lo que no es un objeto, no es un pasaje */
      try {
        const o = JSON.parse(e.getAttribute('data-pasaje'));
        return o && typeof o === 'object' && !Array.isArray(o) ? { ...ATRIBUTOS, ...datos(null, o) } : false;
      } catch (x) { return false; }
    } }];
  },
  renderHTML({ node }) { return ['div', { 'data-pasaje': JSON.stringify(node.attrs) }]; },
  /* Un clic lo elige (para que la cinta hable de el): escribir con el elegido no lo reemplaza por la letra. Borrarlo con Suprimir sigue siendo un Ctrl+Z. */
  addProseMirrorPlugins() {
    return [new Plugin({ props: { handleTextInput: (vista) => { const s = vista.state.selection; return s instanceof NodeSelection && s.node.type.name === 'pasaje'; } } })];
  },
  addNodeView() {
    const { mesa } = this.options;
    return ({ node, getPos, editor }) => {
      const updateAttributes = cambiador(editor, getPos);
      /* La figura misma, sin caja alrededor: el mismo arbol que el PDF */
      const dom = document.createElement('figure');
      dom.contentEditable = 'false';
      const poner = (n) => {
        /* La lengua del libro: con ella se alinea lo que dice Jesus en rojo (tipos/pasaje.js) */
        const idioma = mesa && typeof mesa.idioma === 'function' ? mesa.idioma() : 'es';
        const a = datos(null, n.attrs), pieza = armar(piezaDePasaje(a, null, idioma));
        /* Rehacer la clase no puede quitar la que ProseMirror pone al elegirlo */
        const elegido = dom.classList.contains('ProseMirror-selectednode');
        dom.className = `${pieza.className} pasaje-ed${a.texto ? '' : ' pasaje--falta'}${elegido ? ' ProseMirror-selectednode' : ''}`;
        dom.replaceChildren(...pieza.childNodes);
        /* El espacio de la figura: ya pasó por la puerta de armar.js */
        const estilo = pieza.getAttribute('style');
        if (estilo) dom.setAttribute('style', estilo); else dom.removeAttribute('style');
        if (esHebreo(a.texto)) cargarFuente(FUENTE_HEBREO);
      };
      let actual = node;
      poner(node);
      /* `repintar`: lo pide la mesa cuando cambia la lengua del libro (el rojo de Jesus se alinea en esa lengua) */
      const vista = { getPos, updateAttributes, get node() { return actual; }, dom, repintar: () => poner(actual) };
      vistaDePasaje.set(dom, vista);
      dom.addEventListener('click', () => mesa.elegirPasaje(vista));
      return {
        dom,
        update(n) {
          if (n.type.name !== 'pasaje') return false;
          actual = n;
          poner(n);
          /* Un cambio hecho desde la cinta o con Ctrl+Z: el panel del pasaje dice lo de ahora */
          if (mesa && mesa.alCambiarPasaje) mesa.alCambiarPasaje(vista);
          return true;
        },
        stopEvent: (e) => e.type === 'click' || e.type === 'mousedown',
        ignoreMutation: () => true
      };
    };
  }
});
