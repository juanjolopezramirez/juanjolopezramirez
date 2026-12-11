/* LA VENTANA «BÓVEDA DE PALABRAS»: las palabras del libro con su definicion (contenido/taller/boveda.js), una por fila.
   Se abre desde «Nota ▾». Cada fila dice cuantas veces esta la palabra, cuantas veces aparece SIN marcar (lo que el sistema
   halla y recomienda) y si el libro le da mas de una definicion. Desde ahi:
     - «Cambiar»: abre la nota de la primera vez (NotaEditor): lo que se cambie, cambia en todo el libro.
     - «Poner aquí»: con palabras elegidas en el texto, abre la nota sobre ellas ya llena con esa definicion.
     - «Marcar las N»: marca de una vez todas las veces sin marcar (cada capitulo en un paso de Ctrl+Z).
     - «Una por una»: va a cada una y la deja poner o saltar.
   Nada se marca sin que el autor lo pida. Se arma nodo por nodo: lo escrito entra siempre como texto. */
import { claveDe, datosDe, entradasDe, libresDe, marcarLibres, textoBuscable } from '../../../../contenido/taller/boveda.js';
import { marcaLimpia } from '../../../../contenido/taller/notasLibro.js';
import { notaEnCursor } from './nodos/notas.js';

const poner = (t, datos) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (datos && datos[k] !== undefined ? String(datos[k]) : m));
function h(tag, attrs = {}, hijos = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texto') e.textContent = v;
    else if (k === 'clase') e.className = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(hijos)) if (c) e.append(c);
  return e;
}
const linea = (s, tope = 140) => { const l = Array.from(String(s || '').split('\n')[0].trim()); return l.length > tope ? l.slice(0, tope).join('').trim() + '…' : l.join(''); };
let cuenta = 0;

export class Boveda {
  /* `notas`: el NotaEditor (sus editores, su ventana y su recorrido). `menu`: tras que boton va el suyo en «Nota ▾». */
  constructor({ tx, notas, menu = null, padre = document.body }) {
    Object.assign(this, { tx, notas });
    this.n = ++cuenta;
    this.entradas = new Map();
    this.libres = new Map();
    this.eds = [];
    this.armar(padre);
    if (menu) {
      this.boton = h('button', { clase: 'tal-btn', type: 'button', texto: tx.bvAbrir, title: tx.bvAyuda });
      menu.after(this.boton);
      this.boton.addEventListener('click', () => { const d = this.boton.closest('details'); if (d) d.open = false; this.abrir(); });
    }
  }

  id(s) { return `tal-boveda-${s}-${this.n}`; }

  armar(padre) {
    const tx = this.tx;
    const d = this.dialogo = h('dialog', { clase: 'tal-ajustes tal-nota tal-boveda', 'aria-labelledby': this.id('t'), 'aria-describedby': this.id('sobre') });
    const f = h('form', { clase: 'tal-nota__caja', novalidate: true });
    this.buscar = h('input', { clase: 'tal-nota__entrada', type: 'search', maxlength: 80, autocomplete: 'off', spellcheck: 'false', 'aria-label': tx.bvBuscar, placeholder: tx.bvBuscar });
    this.buscar.addEventListener('input', () => this.pintar());
    this.lista = h('ul', { clase: 'tal-boveda__lista', role: 'list', 'aria-labelledby': this.id('t') });
    this.vacio = h('p', { clase: 'tal-ayuda tal-boveda__vacio', 'aria-live': 'polite' });
    const cerrar = h('button', { clase: 'tal-btn tal-btn--fuerte', type: 'button', texto: tx.bvCerrar });
    cerrar.addEventListener('click', () => d.close());
    f.append(
      h('div', { clase: 'tal-nota__cabeza' }, [h('h2', { clase: 'tal-ajustes__titulo', id: this.id('t'), texto: tx.bvTitulo }), h('p', { clase: 'tal-nota__sobre', id: this.id('sobre'), texto: tx.bvSobre })]),
      this.buscar, this.lista, this.vacio,
      h('div', { clase: 'tal-nota__botones' }, [cerrar])
    );
    f.addEventListener('submit', (e) => e.preventDefault());
    d.append(f);
    padre.append(d);
  }

  editores() {
    try { return this.notas.editores ? this.notas.editores() : []; } catch { return []; }
  }

  /* Lee el libro como esta ahora: la Bóveda y las veces sin marcar de cada palabra (una sola pasada por capitulo) */
  leer() {
    this.eds = this.editores();
    const docs = this.eds.map((e) => e.state.doc);
    this.entradas = entradasDe(docs);
    for (const e of this.entradas.values()) e.planoDef = textoBuscable(`${e.base.d} ${e.base.rf}`);
    this.libres = new Map();
    docs.forEach((doc, cap) => {
      for (const x of libresDe(doc, this.entradas)) {
        const l = this.libres.get(x.clave) || [];
        l.push({ cap, ...x });
        this.libres.set(x.clave, l);
      }
    });
  }

  abrir() {
    this.leer();
    /* Lo elegido en el texto al abrir: ahi se puede «Poner aquí» una palabra */
    const ed = this.notas.editor ? this.notas.editor() : null, s = ed && !ed.isDestroyed ? ed.state.selection : null;
    this.eleccion = ed && ed.isEditable && s && !s.empty ? { editor: ed, desde: s.from, hasta: s.to } : null;
    this.buscar.value = '';
    this.pintar();
    this.dialogo.showModal();
    this.buscar.focus();
  }

  pintar() {
    const tx = this.tx, q = claveDe(this.buscar.value);
    /* Se busca en la palabra y en TODA la definicion (preparada una vez al abrir, no en cada letra) */
    const filas = [...this.entradas.values()]
      .filter((e) => !q || e.clave.includes(q) || (e.planoDef || '').includes(q))
      .sort((a, b) => a.clave.localeCompare(b.clave, 'es'));
    this.lista.replaceChildren(...filas.map((e) => this.fila(e)));
    this.vacio.textContent = !this.entradas.size ? tx.bvVacia : !filas.length ? tx.bvNada : '';
    this.vacio.hidden = !this.vacio.textContent;
  }

  fila(e) {
    const tx = this.tx, libres = this.libres.get(e.clave) || [];
    const datos = [e.veces === 1 ? tx.bvVez : poner(tx.bvVeces, { n: e.veces })];
    if (libres.length) datos.push(poner(tx.bvSinMarcar, { n: libres.length }));
    if (e.versiones > 1) datos.push(poner(tx.bvVersiones, { n: e.versiones }));
    const boton = (texto, fn, extra = {}) => { const b = h('button', { clase: 'tal-btn', type: 'button', texto, ...extra }); b.addEventListener('click', fn); return b; };
    const acciones = [];
    if (this.eleccion) acciones.push(boton(tx.bvPonerAqui, () => this.ponerAqui(e), { title: tx.bvPonerAquiAyuda }));
    if (e.lugares.length) acciones.push(boton(tx.bvCambiar, () => this.cambiar(e)));
    if (libres.length) acciones.push(boton(poner(tx.bvMarcarTodas, { n: libres.length }), () => this.marcarTodas(e)));
    if (libres.length > 1) acciones.push(boton(tx.bvUnaPorUna, () => this.unaPorUna(e, libres.length)));
    return h('li', { clase: 'tal-boveda__fila' }, [
      h('p', { clase: 'tal-boveda__cabeza' }, [h('b', { clase: 'tal-boveda__palabra', texto: e.base.t }), h('span', { clase: 'tal-boveda__datos', texto: datos.join(' · ') })]),
      h('p', { clase: 'tal-boveda__def', texto: linea(e.base.d || e.base.rf) }),
      acciones.length ? h('div', { clase: 'tal-boveda__acciones' }, acciones) : null
    ]);
  }

  /* La marca que lleva una palabra de la Bóveda (con las letras de su primera nota), limpia; null si no pasa la regla */
  attrsDe(e) {
    const m = marcaLimpia({ type: 'definicion', attrs: { ...datosDe(e.base), ...(e.base.ft ? { ft: e.base.ft } : {}), ...(e.base.fd ? { fd: e.base.fd } : {}) } });
    return m ? m.attrs : null;
  }

  /* Un capitulo que no se puede cambiar ahora: se dice, y la Bóveda sigue abierta */
  noSePuede(ed) {
    if (ed && !ed.isDestroyed && ed.isEditable) return false;
    this.vacio.textContent = this.tx.notaSinCambiar;
    this.vacio.hidden = false;
    return true;
  }

  cambiar(e) {
    const l = e.lugares[0], ed = l && this.eds[l.cap];
    if (!ed || this.noSePuede(ed)) return;
    const nodo = ed.state.doc.nodeAt(l.desde), m = nodo && nodo.marks.find((x) => x.type.name === 'definicion');
    if (!m) return;
    this.dialogo.close();
    ed.chain().setTextSelection({ from: l.desde, to: l.hasta }).scrollIntoView().run();
    this.notas.abrir(ed, 'definicion', { desde: l.desde, hasta: l.hasta, attrs: m.attrs });
  }

  ponerAqui(e) {
    const x = this.eleccion;
    if (!x || this.noSePuede(x.editor)) return;
    this.dialogo.close();
    /* Sobre una nota que ya esta, se cambia esa; si no, una nueva sobre lo elegido */
    const ya = notaEnCursor(x.editor.state, 'definicion');
    this.notas.abrir(x.editor, 'definicion', ya ? { ...ya, entrada: e.base } : { desde: x.desde, hasta: x.hasta, entrada: e.base });
  }

  marcarTodas(e) {
    const attrs = this.attrsDe(e);
    if (!attrs) return;
    let n = 0, sinCambiar = false;
    this.eds.forEach((ed) => {
      if (!ed || ed.isDestroyed) return;
      const lista = libresDe(ed.state.doc, new Set([e.clave]));
      if (!lista.length) return;
      if (!ed.isEditable) { sinCambiar = true; return; }
      const tr = ed.state.tr;
      n += marcarLibres(tr, lista, attrs);
      if (tr.docChanged) ed.view.dispatch(tr);
    });
    this.leer();
    this.pintar();
    const dicho = poner(this.tx.bvMarcadas, { n, t: e.base.t }) + (sinCambiar ? ' ' + this.tx.notaSinCambiar : '');
    this.vacio.textContent = dicho;
    this.vacio.hidden = false;
    if (this.notas.alDecir) this.notas.alDecir(dicho);
  }

  unaPorUna(e, total) {
    this.dialogo.close();
    this.notas.recorrer(e.clave, e.base, total);
  }
}
