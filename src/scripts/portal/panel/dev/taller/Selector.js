/* LOS SELECTORES DEL TALLER. Reemplazan a la lista de Windows por una propia, con el aire de la terminal.

   `Selector` envuelve un <select> que se queda escondido y sigue mandando: su valor, sus opciones y su
   evento `change` son los de siempre, asi el resto del Taller no cambia. `Campo` le pone a un campo de
   numero una lista de valores listos sin quitarle lo que se escribe. Los dos usan la misma `Lista`: flota
   sobre todo, se recorre con flechas, salta con la primera letra, Enter elige y Escape cierra. El foco
   nunca entra a la lista: con el raton, el texto elegido en el editor no se pierde.

   Un clic abre y otro cierra, sin reloj (posicionLista.js: Alternador). Si la pagina o un menu rueda mientras
   la lista esta abierta, la lista sigue a su boton y solo se cierra si el boton sale de la vista. */
import { Alternador, afectaA, colocarLista, quedaVisible } from './posicionLista.js';

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
const BORDE = 8, SEPARA = 4;
const SOLO_MODIFICADOR = ['Control', 'Alt', 'Meta', 'Shift', 'AltGraph'];
let cuenta = 0;

class Lista {
  /* `dueno`: el elemento con el foco (boton o campo). `opciones()`: [{ valor, texto, fuente }].
     `escribe`: el dueno es un campo donde se escribe; las letras y Inicio/Fin son del campo, no de la lista. */
  constructor(dueno, ancla, { opciones, actual, elegir, etiqueta, escribe = false }) {
    Object.assign(this, { dueno, ancla, opciones, actual, elegir, escribe });
    this.id = `tal-sel-${++cuenta}`;
    this.caja = crear('div', 'tal-sel__lista');
    this.caja.id = this.id;
    this.caja.popover = 'auto';
    this.caja.setAttribute('role', 'listbox');
    this.caja.setAttribute('aria-label', etiqueta);
    this.activa = -1;
    this.buscado = '';
    this.cuadro = 0;
    this.alternador = new Alternador();
    dueno.setAttribute('aria-controls', this.id);
    /* Un campo de numero no puede decir «abierto»: solo el boton lo anuncia */
    if (!escribe) dueno.setAttribute('aria-expanded', 'false');
    this.oyentes = null;
    /* «beforetoggle» llega en el acto; «toggle» llega despues del clic que la cerro y no serviria para medirlo */
    this.caja.addEventListener('beforetoggle', (e) => {
      const abierta = e.newState === 'open';
      if (!escribe) dueno.setAttribute('aria-expanded', String(abierta));
      if (abierta) this.oir();
      else { dueno.removeAttribute('aria-activedescendant'); this.dejarDeOir(); }
    });
    dueno.addEventListener('focusout', (e) => {
      const va = e.relatedTarget;
      if (!va || !(this.ancla.contains(va) || this.caja.contains(va))) this.cerrar();
    });
    this.caja.addEventListener('mousedown', (e) => e.preventDefault());
    this.caja.addEventListener('click', (e) => {
      const o = e.target.closest('[role="option"]');
      if (o) this.tomar(Number(o.dataset.i));
    });
  }

  get abierta() { return this.caja.matches(':popover-open'); }

  /* Mientras esta abierta oye al documento. Todo cuelga de un solo AbortController: al cerrarse se sueltan juntos. Si la lista se
     quita del documento abierta (el navegador la esconde sin avisar), el primer evento que llega la da de baja: ningun Escape
     queda atrapado por una lista que ya no existe. */
  oir() {
    this.dejarDeOir();
    const control = new AbortController();
    this.oyentes = control;
    const o = { capture: true, signal: control.signal };
    const viva = () => { if (this.caja.isConnected) return true; this.dejarDeOir(); return false; };
    /* Si rueda la pagina o un menu que sostiene al boton, la lista lo sigue; solo se cierra si el boton sale de la vista.
       Cerrarla con cualquier scroll la cerraba recien abierta cuando la rueda o el trackpad seguian rodando despues del
       clic, y hacia falta un segundo clic. */
    addEventListener('scroll', (e) => { if (viva() && afectaA(e.target, this.ancla, document, this.caja)) this.seguir(); }, o);
    /* Cambia el ancho de la ventana: se cierra. Solo el alto (la barra del navegador en un telefono): se reacomoda */
    addEventListener('resize', () => { if (!viva()) return; if (innerWidth !== this.anchoVentana) this.cerrar(); else this.seguir(); }, { signal: control.signal });
    /* Si el menu o la ventana que la contienen se cierran, el boton desaparece y la lista no se queda abierta sin verse */
    const alCerrarContenedor = (e) => {
      if (!viva()) return;
      const t = e.target;
      if (t !== this.caja && t.contains && t.contains(this.ancla) && (e.type === 'close' || e.newState === 'closed')) this.cerrar();
    };
    addEventListener('toggle', alCerrarContenedor, o);
    addEventListener('close', alCerrarContenedor, o);
    /* Abierta con el raton, el foco puede seguir en el editor: Escape no llegaria al boton. Se oye en todo el documento. */
    addEventListener('keydown', (e) => {
      if (!viva() || e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      this.cerrar();
    }, o);
  }

  dejarDeOir() {
    if (this.oyentes) this.oyentes.abort();
    this.oyentes = null;
    cancelAnimationFrame(this.cuadro);
    this.cuadro = 0;
  }

  /* El raton se pulso sobre quien abre la lista (el boton, su nombre o su flechita): se anota si ya estaba abierta, porque el
     navegador la cierra al soltar y el clic que sigue no debe volver a abrirla. Sin reloj. Se suelta al soltar o al cancelarse. */
  pulsar() {
    this.alternador.pulsar(this.abierta);
    const fin = () => {
      removeEventListener('pointerup', fin, true);
      removeEventListener('pointercancel', fin, true);
      setTimeout(() => this.alternador.soltar(), 0);
    };
    addEventListener('pointerup', fin, true);
    addEventListener('pointercancel', fin, true);
  }

  alternar() {
    const que = this.alternador.clic(this.abierta);
    if (que === 'abrir') this.abrir();
    else if (que === 'cerrar') this.cerrar();
  }

  /* Quienes se mueven fuera de ella la dejan donde esta el boton, o la cierran si el boton ya no se ve */
  recortes() {
    const l = [];
    for (let n = this.ancla.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const c = getComputedStyle(n);
      if (c.overflowX !== 'visible' || c.overflowY !== 'visible') l.push(n);
    }
    return l;
  }

  /* Una vez por cuadro: el scroll manda muchos eventos y con uno por cuadro la lista no se atrasa */
  seguir() {
    if (this.cuadro) return;
    this.cuadro = requestAnimationFrame(() => { this.cuadro = 0; this.reubicar(); });
  }

  reubicar() {
    if (!this.abierta) return;
    const ventana = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const cajas = [ventana, ...this.recortes().map((n) => n.getBoundingClientRect())];
    if (!quedaVisible(this.ancla.getBoundingClientRect(), cajas)) { this.cerrar(); return; }
    this.colocar();
  }

  /* Del lado con mas sitio y sin tapar nunca a su boton: si no cabe entera, se acorta y rueda por dentro */
  colocar() {
    const rodado = this.caja.scrollTop;   // al quitar el tope la lista se estira y su scroll interior se pierde: se guarda y se devuelve
    this.caja.style.maxHeight = '';
    const r = this.ancla.getBoundingClientRect();
    this.caja.style.minWidth = `${r.width}px`;
    const { top, left, maxAlto } = colocarLista({ ancla: r, ancho: this.caja.offsetWidth, alto: this.caja.offsetHeight, ventana: { ancho: innerWidth, alto: innerHeight }, borde: BORDE, separa: SEPARA });
    if (maxAlto !== null) this.caja.style.maxHeight = `${maxAlto}px`;
    this.caja.scrollTop = rodado;
    this.caja.style.top = `${top}px`;
    this.caja.style.left = `${left}px`;
  }

  abrir() {
    const l = this.opciones(), hoy = this.actual();
    this.caja.replaceChildren(...l.map((o, i) => {
      const e = crear('div', 'tal-sel__op', o.texto);
      e.id = `${this.id}-${i}`;
      e.dataset.i = String(i);
      e.setAttribute('role', 'option');
      e.setAttribute('aria-selected', String(o.valor === hoy));
      if (o.fuente) e.style.fontFamily = o.fuente;
      if (o.peso) e.style.fontWeight = o.peso;
      return e;
    }));
    this.lista = l;
    this.anchoVentana = innerWidth;
    if (!this.abierta) this.caja.showPopover();
    this.colocar();
    this.marcar(Math.max(0, l.findIndex((o) => o.valor === hoy)));
  }

  cerrar() {
    if (!this.abierta) return;
    this.caja.hidePopover();
  }

  marcar(i) {
    if (!this.lista || !this.lista.length) return;
    this.activa = Math.max(0, Math.min(this.lista.length - 1, i));
    this.caja.querySelectorAll('.tal-sel__op').forEach((o, k) => o.classList.toggle('tal-sel__op--activa', k === this.activa));
    const o = this.caja.children[this.activa];
    this.dueno.setAttribute('aria-activedescendant', o.id);
    /* Solo se mueve la lista: «scrollIntoView» podria mover tambien la pagina */
    const c = this.caja;
    if (o.offsetTop < c.scrollTop) c.scrollTop = o.offsetTop;
    else if (o.offsetTop + o.offsetHeight > c.scrollTop + c.clientHeight) c.scrollTop = o.offsetTop + o.offsetHeight - c.clientHeight;
  }

  tomar(i) {
    const o = this.lista && this.lista[i];
    this.cerrar();
    if (o) this.elegir(o.valor);
  }

  /* Devuelve true si la tecla era suya */
  tecla(e) {
    if (!this.abierta || SOLO_MODIFICADOR.includes(e.key)) return false;
    if (e.altKey && e.key === 'ArrowUp') { this.cerrar(); return true; }
    if (e.altKey && e.key === 'ArrowDown') return true;      // ya esta abierta: no se cierra y reabre
    /* Un atajo (Ctrl+algo) puede cambiar la pantalla: la lista no se queda colgando */
    if (e.ctrlKey || e.metaKey || e.altKey) { this.cerrar(); return false; }
    const pasos = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 };
    if (pasos[e.key]) { this.marcar(this.activa + pasos[e.key]); return true; }
    if (e.key === 'Enter') { this.tomar(this.activa); return true; }
    if (e.key === 'Escape') { this.cerrar(); return true; }
    if (e.key === 'Tab') { this.cerrar(); return false; }
    if (this.escribe) {
      /* Quien escribe su propio numero ya no esta eligiendo de la lista: Enter le da lo escrito */
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') this.cerrar();
      return false;
    }
    /* La barra espaciadora elige la opcion marcada, salvo que vaya a mitad de una busqueda («Young S…») */
    if (e.key === ' ' && !this.buscado) { this.tomar(this.activa); return true; }
    if (e.key === 'Home') { this.marcar(0); return true; }
    if (e.key === 'End') { this.marcar(this.lista.length - 1); return true; }
    if (e.key.length === 1) {
      clearTimeout(this.reloj);
      this.buscado += e.key.toLowerCase();
      this.reloj = setTimeout(() => { this.buscado = ''; }, 700);
      const i = this.lista.findIndex((o) => o.texto.toLowerCase().startsWith(this.buscado));
      if (i >= 0) this.marcar(i);
      return true;
    }
    return false;
  }
}

/* Un <select> con cara propia. `fuenteDe(valor)` dibuja cada opcion en su propia letra; `pesoDe(valor)`, en su grosor. */
export class Selector {
  constructor(select, { fuenteDe = null, pesoDe = null } = {}) {
    this.select = select;
    this.etiqueta = select.getAttribute('aria-label') || (select.closest('label') ? ((select.closest('label').querySelector('span') || {}).textContent || '') : '');
    this.boton = crear('button', 'tal-sel');
    this.boton.type = 'button';
    this.boton.setAttribute('role', 'combobox');
    this.boton.setAttribute('aria-haspopup', 'listbox');
    this.texto = crear('span', 'tal-sel__texto');
    this.boton.append(this.texto, crear('span', 'tal-sel__flecha'));
    this.lista = new Lista(this.boton, this.boton, {
      etiqueta: this.etiqueta,
      opciones: () => [...select.options].map((o) => ({ valor: o.value, texto: o.textContent, fuente: fuenteDe ? fuenteDe(o.value) : '', peso: pesoDe ? pesoDe(o.value) : '' })),
      actual: () => select.value,
      elegir: (v) => {
        if (v !== select.value) { select.value = v; select.dispatchEvent(new Event('change', { bubbles: true })); }
        this.pintar();
      }
    });
    select.classList.add('tal-sel__nativo');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.after(this.boton, this.lista.caja);
    /* Un clic en la etiqueta enfocaria el escondido */
    select.addEventListener('focus', () => this.boton.focus());
    select.addEventListener('change', () => this.pintar());
    this.boton.addEventListener('pointerdown', () => this.lista.pulsar());
    this.boton.addEventListener('click', () => { this.enfocar(); this.lista.alternar(); });
    /* Un clic en el nombre del campo abre la lista, como si fuera el boton (antes solo le daba el foco) */
    for (const l of [...select.labels]) {
      l.addEventListener('pointerdown', (e) => { if (!this.suyo(e.target)) this.lista.pulsar(); }, true);
      l.addEventListener('click', (e) => {
        if (this.suyo(e.target) || e.target.closest('button, input, textarea, a, [tabindex]')) return;
        e.preventDefault();
        this.enfocar();
        this.lista.alternar();
      });
    }
    this.boton.addEventListener('keydown', (e) => {
      if (this.lista.tecla(e)) { e.preventDefault(); e.stopPropagation(); return; }
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); this.lista.abrir(); }
    });
    /* Firefox hace el clic del espacio al soltar la tecla: la cerraria recien abierta */
    this.boton.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });
    /* Quien ponga el valor o cambie las opciones por codigo, cambia tambien lo que se ve */
    const propio = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    const yo = this;
    Object.defineProperty(select, 'value', { configurable: true, get() { return propio.get.call(this); }, set(v) { propio.set.call(this, v); yo.pintar(); } });
    new MutationObserver(() => this.pintar()).observe(select, { childList: true, subtree: true, characterData: true });
    this.pintar();
  }

  get abierto() { return this.lista.abierta; }

  /* Safari y Firefox no le dan el foco a un boton al hacer clic: sin el, las flechas y Escape no llegarian. Si el foco esta en el
     editor se deja ahi (con el raton, el texto elegido no se pierde: Escape se oye en todo el documento). */
  enfocar() {
    const a = document.activeElement;
    if (a && a.closest && a.closest('[contenteditable="true"]')) return;
    this.boton.focus({ preventScroll: true });
  }

  /* Lo que esta dentro de su boton, de su lista o es el <select> escondido: ahi el clic ya tiene dueno */
  suyo(n) { return n === this.select || this.boton.contains(n) || this.lista.caja.contains(n); }

  /* El nombre dice tambien lo elegido («Letra: Estonia»): la etiqueta sola tapa el valor al lector de pantalla */
  pintar() {
    const o = this.select.selectedOptions[0];
    const texto = o ? o.textContent : '';
    this.texto.textContent = texto;
    this.boton.setAttribute('aria-label', texto ? `${this.etiqueta}: ${texto}` : this.etiqueta);
  }
}

/* Un campo de numero con valores listos. Lo escrito sigue valiendo: la lista solo ayuda. Con teclado se
   abre con Alt+Flecha abajo; la flechita es solo para el raton. */
export class Campo {
  constructor(input, valores, { etiqueta = input.getAttribute('aria-label') || '', ayuda = 'Alt y flecha abajo abren una lista de valores' } = {}) {
    this.input = input;
    const caja = crear('span', 'tal-campo');
    input.before(caja);
    this.abrirBoton = crear('button', 'tal-sel__abrir');
    this.abrirBoton.type = 'button';
    this.abrirBoton.tabIndex = -1;
    this.abrirBoton.setAttribute('aria-hidden', 'true');
    this.abrirBoton.append(crear('span', 'tal-sel__flecha'));
    /* Un campo no avisa solo de su lista: se dice aqui y como abrirla con el teclado */
    input.setAttribute('aria-haspopup', 'listbox');
    input.setAttribute('aria-keyshortcuts', 'Alt+ArrowDown');
    if (!input.getAttribute('aria-description')) input.setAttribute('aria-description', ayuda);
    this.lista = new Lista(input, caja, {
      etiqueta,
      escribe: true,
      opciones: () => valores.map((v) => ({ valor: String(v), texto: String(v) })),
      actual: () => {
        const n = Number(input.value);
        if (!Number.isFinite(n) || input.value === '') return '';
        return String(valores.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)));
      },
      elegir: (v) => { input.value = v; input.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    caja.append(input, this.abrirBoton, this.lista.caja);
    /* Sin tomar el foco: lo elegido en el editor se queda elegido */
    this.abrirBoton.addEventListener('mousedown', (e) => e.preventDefault());
    this.abrirBoton.addEventListener('pointerdown', () => this.lista.pulsar());
    this.abrirBoton.addEventListener('click', () => this.lista.alternar());
    input.addEventListener('keydown', (e) => {
      if (this.lista.tecla(e)) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); e.stopPropagation(); this.lista.abrir(); }
    });
  }

  get abierto() { return this.lista.abierta; }
}
