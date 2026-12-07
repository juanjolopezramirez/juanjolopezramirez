/* «TABLA ▾» EN INSERTAR. Un menu como el de «Pagina ▾»: una rejilla de 8 × 8 donde se pasa el puntero y se elige cuantas columnas y filas (el
   rotulo dice «3 × 2»), o dos numeros para llegar a 40 × 40, y si lleva fila de encabezado. Se arma aqui y no en Taller.astro: la cinta lo
   pone despues de «Columnas» y lo trata como a los demas menus (un solo menu abierto, se cierra al elegir, Escape).

   Con el teclado: las flechas mueven la rejilla y Enter inserta. Nunca dentro de columnas ni de otra tabla (se avisa). La tabla nueva reparte
   la caja del texto entre sus columnas (entre 4 y 400 mm cada una). */
import { LIMITES } from '../../../../contenido/taller/tipos/tabla.js';
import { enTabla } from './OperacionesTabla.js';

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
const MM_POR_PX = 25.4 / 96;
export const REJILLA = 8;
const FLECHA = 'M4.5 6.5 8 10l3.5-3.5';

export class MenuTabla {
  /* `despues`: el menu de la cinta tras el cual va este. `editor()`: el editor del capitulo con el cursor. */
  constructor(despues, { tx, editor, alError, alDecir }) {
    Object.assign(this, { tx, editor, alError, alDecir });
    this.nodo = crear('details', 'tal-b-mas');
    this.nodo.setAttribute('name', 'tal-cinta');
    const resumen = crear('summary', 'tal-btn', tx.tablaMenu);
    resumen.dataset.bTabla = '';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), flechaPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('class', 'tal-svg'); svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true'); flechaPath.setAttribute('d', FLECHA);
    svg.append(flechaPath);
    resumen.append(svg);
    const panel = crear('div', 'tal-b-panel tal-tabla-menu');
    this.rotulo = crear('p', 'tal-tabla-menu__rotulo', tx.tablaRejilla);
    this.rejilla = crear('div', 'tal-rejilla');
    this.rejilla.setAttribute('role', 'group');
    this.rejilla.setAttribute('aria-label', tx.tablaRejilla);
    this.celdas = [];
    for (let f = 1; f <= REJILLA; f++) {
      for (let c = 1; c <= REJILLA; c++) {
        const b = crear('button', 'tal-rejilla__celda');
        b.type = 'button';
        b.dataset.c = String(c); b.dataset.f = String(f);
        b.tabIndex = -1;
        /* `focoInicial` (mostrar() lo pone en la celda del titulo): al abrir el menu con el teclado el foco cae ahi, no en la casilla del encabezado (Cinta.prepararPlegables lo busca) */
        b.setAttribute('aria-label', tx.tablaTamanoVoz.replace('{c}', String(c)).replace('{f}', String(f)));
        b.addEventListener('pointerenter', () => this.elegir(c, f));
        b.addEventListener('click', () => { this.elegir(c, f); this.insertar(c, f, this.encabezado.checked); });
        this.celdas.push(b);
        this.rejilla.append(b);
      }
    }
    /* Al salir el puntero, queda resaltada la celda que tiene el foco (si hay una): el teclado no pierde su marca */
    this.rejilla.addEventListener('pointerleave', () => this.mostrar());
    this.rejilla.addEventListener('keydown', (e) => this.teclas(e));
    const forma = crear('form', 'tal-tabla-menu__forma');
    forma.noValidate = true;
    const numero = (nombre, texto, valor) => {
      const l = crear('label', 'tal-par'), i = crear('input');
      i.type = 'number'; i.name = nombre; i.min = '1'; i.max = String(nombre === 'filas' ? LIMITES.filas : LIMITES.columnas); i.step = '1'; i.value = String(valor);
      i.setAttribute('aria-label', texto);
      /* Lo que se escribe se ve en la rejilla (hasta 8) y en el titulo: lo que dice el titulo es lo que se inserta */
      i.addEventListener('input', () => { i.removeAttribute('aria-invalid'); this.mostrar(); });
      l.append(crear('span', '', texto), i);
      return l;
    };
    this.encabezado = crear('input');
    this.encabezado.type = 'checkbox'; this.encabezado.checked = true; this.encabezado.name = 'encabezado';
    /* El mismo «tal-marca» de las demas casillas del Taller (la casilla va junto a su texto) */
    const marca = crear('label', 'tal-marca');
    marca.append(this.encabezado, crear('span', '', tx.tablaEncabezadoNueva));
    const boton = crear('button', 'tal-btn tal-btn--fuerte', tx.tablaInsertar);
    boton.type = 'submit';
    forma.append(numero('columnas', tx.tablaColumnas, 3), numero('filas', tx.tablaFilas, 3), marca, boton);
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      this.insertar(Number(forma.elements.columnas.value), Number(forma.elements.filas.value), this.encabezado.checked);
    });
    this.forma = forma;
    panel.append(this.rotulo, this.rejilla, forma);
    this.nodo.append(resumen, panel);
    despues.after(this.nodo);
    this.mostrar();
  }

  /* Pasar por una celda de la rejilla (o ir a ella con el teclado) pone su tamaño en los dos campos: lo que se ve es lo que se inserta */
  elegir(c, f) {
    this.forma.elements.columnas.value = String(c);
    this.forma.elements.filas.value = String(f);
    this.forma.elements.columnas.removeAttribute('aria-invalid'); this.forma.elements.filas.removeAttribute('aria-invalid');
    this.mostrar();
  }

  /* La rejilla y el titulo dicen lo que dicen los campos (la rejilla llega a 8; los campos, a 40). Un campo que no sirve deja el titulo en su pista. */
  mostrar() {
    const c = Number(this.forma.elements.columnas.value), f = Number(this.forma.elements.filas.value);
    const bien = Number.isInteger(c) && Number.isInteger(f) && c >= 1 && f >= 1 && c <= LIMITES.columnas && f <= LIMITES.filas;
    for (const b of this.celdas) b.classList.toggle('tal-rejilla__celda--en', bien && Number(b.dataset.c) <= c && Number(b.dataset.f) <= f);
    /* El foco entra a la rejilla por la celda que dice el titulo (hasta 8): asi un Enter inserta lo que se ve */
    if (bien) {
      const dest = this.celdas[(Math.min(REJILLA, f) - 1) * REJILLA + Math.min(REJILLA, c) - 1];
      for (const b of this.celdas) { b.tabIndex = b === dest ? 0 : -1; if (b === dest) b.dataset.focoInicial = ''; else delete b.dataset.focoInicial; }
    }
    this.rotulo.textContent = bien ? this.tx.tablaTamano.replace('{c}', String(c)).replace('{f}', String(f)) : this.tx.tablaRejilla;
  }

  /* Flechas por la rejilla (una sola parada de Tab) y Enter, que inserta lo resaltado */
  teclas(e) {
    const b = e.target.closest('.tal-rejilla__celda');
    if (!b) return;
    let c = Number(b.dataset.c), f = Number(b.dataset.f);
    const mueve = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!mueve) return;
    e.preventDefault();
    e.stopPropagation();
    c = Math.min(REJILLA, Math.max(1, c + mueve[0])); f = Math.min(REJILLA, Math.max(1, f + mueve[1]));
    const sig = this.celdas[(f - 1) * REJILLA + (c - 1)];
    for (const x of this.celdas) x.tabIndex = x === sig ? 0 : -1;
    sig.focus();
    /* Con las flechas, la celda del foco es la que se elige (con el Tab o al abrir el menu, el foco cae en la que ya dice el titulo) */
    this.elegir(c, f);
  }

  cerrar() { this.nodo.open = false; }

  /* `columnas` por `filas`. Si el cursor no esta en un lugar donde cabe una tabla, se avisa y no se hace nada. */
  insertar(columnas, filas, encabezado) {
    const e = this.editor();
    if (!e || !e.isEditable) return;
    if (!Number.isInteger(columnas) || !Number.isInteger(filas) || columnas < 1 || filas < 1 || columnas > LIMITES.columnas || filas > LIMITES.filas) {
      /* El campo que no sirve se marca y recibe el foco, con el aviso */
      const malo = !Number.isInteger(columnas) || columnas < 1 || columnas > LIMITES.columnas ? this.forma.elements.columnas : this.forma.elements.filas;
      this.forma.elements.columnas.removeAttribute('aria-invalid'); this.forma.elements.filas.removeAttribute('aria-invalid');
      malo.setAttribute('aria-invalid', 'true');
      malo.focus();
      this.alError('tablaMedidaMala');
      return;
    }
    this.forma.elements.columnas.removeAttribute('aria-invalid'); this.forma.elements.filas.removeAttribute('aria-invalid');
    if (e.isActive('columna')) { this.alError('tablaEnColumnas'); return; }
    if (enTabla(e.state)) { this.alError('tablaYaDentro'); return; }
    const anchoMm = e.view.dom.offsetWidth * MM_POR_PX;
    if (e.chain().focus().insertarTabla({ filas, columnas, anchoMm, encabezado }).run()) {
      this.alDecir(this.tx.tablaInsertada.replace('{f}', String(filas)).replace('{c}', String(columnas)));
      this.cerrar();
    }
  }
}
