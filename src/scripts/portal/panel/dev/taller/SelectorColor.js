/* EL SELECTOR DE COLOR DEL TALLER. Reemplaza al de Windows: muestras, los ultimos usados en este libro y un
   campo para escribir el codigo. Flota sobre todo (popover), asi no empuja el panel ni lo recorta nada. Se
   usa solo con teclado: flechas por las muestras, Enter elige, Escape cierra. `valor` vacio es «Automatico»:
   la letra o el papel que salgan del libro. */
import { MUESTRAS } from '../../../../contenido/taller/colores.js';
import { colorValido } from '../../../../contenido/taller/marcas.js';
import { afectaA, colocarLista, quedaVisible } from './posicionLista.js';

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
const POR_FILA = 8;
const BORDE = 8, SEPARA = 6;

/* Lo que dice el boton y la muestra que lleva. Lo MOSTRADO y el boton de volver son cosas distintas: sin color elegido el boton puede decir
   «El del capitulo», «Varios colores» o «Automatico» con el color que de verdad saldra (`vacio`: { dice, muestra }); el boton de dentro del
   panel que quita lo elegido sigue diciendo siempre `tx.colorAuto`. */
export function vistaDeColor({ valor = '', tx, vacio = null }) {
  const c = colorValido(valor);
  if (c) return { dice: c.toUpperCase(), muestra: c, sinColor: false };
  const muestra = vacio ? colorValido(vacio.muestra) : '';
  return { dice: (vacio && vacio.dice) || tx.colorAuto, muestra, sinColor: !muestra };
}

export class SelectorColor {
  /* `muestras`: las del papel si no se dicen (quien habla trae las suyas, contenido/taller/voces.js) */
  constructor({ tx, etiqueta, valor = '', recientes = () => [], alCambiar, automatico = true, muestras = MUESTRAS, vacio = null }) {
    Object.assign(this, { tx, etiqueta, valor, recientes, alCambiar, automatico, muestras, vacio });
    this.cuadro = 0;
    this.oyentes = null;
    this.nodo = crear('div', 'tal-color');
    this.nodo.selector = this;
    this.boton = crear('button', 'tal-color__boton');
    this.boton.type = 'button';
    this.boton.dataset.clave = `color:${etiqueta}`;
    this.boton.setAttribute('aria-haspopup', 'dialog');
    this.boton.setAttribute('aria-expanded', 'false');
    this.muestra = crear('span', 'tal-color__muestra');
    this.dice = crear('span', 'tal-color__dice');
    this.boton.append(this.muestra, this.dice);
    this.caja = crear('div', 'tal-color__panel');
    this.caja.popover = 'auto';
    this.caja.setAttribute('role', 'dialog');
    this.caja.setAttribute('aria-label', etiqueta);
    this.boton.popoverTargetElement = this.caja;
    this.nodo.append(this.boton, this.caja);
    this.caja.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') this.llenar(); });
    this.caja.addEventListener('toggle', (e) => {
      const abierto = e.newState === 'open';
      this.boton.setAttribute('aria-expanded', String(abierto));
      if (abierto) this.abierto();
      else this.dejarDeSeguir();
    });
    /* Salir del panel con Tab lo cierra: un panel abierto sin el foco quedaria tapando la pagina */
    this.caja.addEventListener('focusout', (e) => {
      const va = e.relatedTarget;
      if (va && !this.caja.contains(va) && this.caja.matches(':popover-open')) this.caja.hidePopover();
    });
    this.nodo.addEventListener('keydown', (e) => this.alTeclear(e));
    this.poner(valor);
  }

  /* `vacio` (opcional): lo que dice y muestra mientras no hay color elegido (ver vistaDeColor) */
  poner(c, vacio = this.vacio) {
    this.valor = c;
    this.vacio = vacio;
    const v = vistaDeColor({ valor: c, tx: this.tx, vacio });
    this.muestra.style.background = v.muestra;
    this.muestra.classList.toggle('tal-color__muestra--auto', v.sinColor);
    this.dice.textContent = v.dice;
    this.nombrar(this.etiqueta);
  }

  /* El nombre dice tambien lo elegido; sin etiqueta no empieza con dos puntos */
  nombrar(etiqueta) {
    this.etiqueta = etiqueta;
    this.caja.setAttribute('aria-label', etiqueta || this.dice.textContent);
    this.boton.setAttribute('aria-label', etiqueta ? `${etiqueta}: ${this.dice.textContent}` : this.dice.textContent);
  }

  cerrar() {
    if (this.caja.matches(':popover-open')) this.caja.hidePopover();
    this.boton.focus({ preventScroll: true });
  }

  elegir(c) {
    this.poner(c);
    this.cerrar();
    this.alCambiar(c);
  }

  rejilla(lista) {
    const g = crear('div', 'tal-color__rejilla');
    for (const c of lista) {
      const b = crear('button', 'tal-color__m');
      b.type = 'button';
      b.style.background = c;
      b.title = c.toUpperCase();
      b.setAttribute('aria-label', c.toUpperCase());
      b.setAttribute('aria-pressed', String(c === this.valor));
      b.addEventListener('click', () => this.elegir(c));
      g.append(b);
    }
    return g;
  }

  llenar() {
    const { tx } = this, hijos = [];
    if (this.automatico) {
      const a = crear('button', 'tal-btn', tx.colorAuto);
      a.type = 'button';
      a.setAttribute('aria-pressed', String(!this.valor));
      a.addEventListener('click', () => this.elegir(''));
      hijos.push(a);
    }
    hijos.push(this.rejilla(this.muestras));
    const usados = this.recientes();
    if (usados.length) hijos.push(crear('p', 'tal-color__nota', tx.colorRecientes), this.rejilla(usados));
    const fila = crear('div', 'tal-color__codigo'), l = crear('label', ''), i = crear('input');
    i.value = this.valor;
    i.placeholder = '#000000';
    i.maxLength = 7;
    i.autocomplete = 'off';
    i.spellcheck = false;
    i.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      this.escrito(i);
    });
    const usar = crear('button', 'tal-btn', tx.colorUsar);
    usar.type = 'button';
    usar.addEventListener('click', () => this.escrito(i));
    l.append(crear('span', '', tx.colorCodigo), i);
    fila.append(l, usar);
    hijos.push(fila);
    this.caja.replaceChildren(...hijos);
  }

  /* Si cambia el ancho de la ventana, se cierra. Si ruedan la pagina o el panel que la sostienen, sigue a su boton y solo se cierra si
     el boton sale de la vista: cerrarla con cualquier scroll la cerraba recien abierta cuando la rueda seguia rodando (el segundo
     clic). Todo cuelga de un AbortController; si el panel se quita del documento abierto, el primer evento lo da de baja. */
  seguir() {
    this.dejarDeSeguir();
    const control = new AbortController();
    this.oyentes = control;
    this.anchoVentana = innerWidth;
    const viva = () => { if (this.caja.isConnected) return true; this.dejarDeSeguir(); return false; };
    addEventListener('resize', () => {
      if (!viva()) return;
      if (innerWidth !== this.anchoVentana) this.cerrar(); else this.alMoverse();
    }, { signal: control.signal });
    addEventListener('scroll', (e) => { if (viva() && afectaA(e.target, this.boton, document, this.caja)) this.alMoverse(); }, { capture: true, signal: control.signal });
  }

  alMoverse() {
    if (this.cuadro) return;
    this.cuadro = requestAnimationFrame(() => {
      this.cuadro = 0;
      if (!this.caja.matches(':popover-open')) return;
      const cajas = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
      for (let n = this.boton.parentElement; n && n !== document.documentElement; n = n.parentElement) {
        const c = getComputedStyle(n);
        if (c.overflowX !== 'visible' || c.overflowY !== 'visible') cajas.push(n.getBoundingClientRect());
      }
      if (quedaVisible(this.boton.getBoundingClientRect(), cajas)) this.colocar(); else this.cerrar();
    });
  }

  dejarDeSeguir() {
    if (this.oyentes) this.oyentes.abort();
    this.oyentes = null;
    cancelAnimationFrame(this.cuadro);
    this.cuadro = 0;
  }

  /* Junto a su boton, sin salirse de la ventana ni tapar al boton: del lado con mas sitio; si no cabe entero, se acorta y rueda */
  colocar() {
    const rodado = this.caja.scrollTop;   // al quitar el tope el panel se estira y su scroll interior se pierde: se guarda y se devuelve
    this.caja.style.maxHeight = '';
    const r = this.boton.getBoundingClientRect(), w = this.caja.offsetWidth;
    const { top, maxAlto } = colocarLista({ ancla: r, ancho: w, alto: this.caja.offsetHeight, ventana: { ancho: innerWidth, alto: innerHeight }, borde: BORDE, separa: SEPARA });
    if (maxAlto !== null) this.caja.style.maxHeight = `${maxAlto}px`;
    this.caja.scrollTop = rodado;
    this.caja.style.left = `${Math.max(BORDE, Math.min(innerWidth - w - BORDE, r.right - w))}px`;
    this.caja.style.top = `${top}px`;
  }

  abierto() {
    this.seguir();
    this.colocar();
    const hoy = this.caja.querySelector('.tal-color__m[aria-pressed="true"]') || this.caja.querySelector('.tal-color__m');
    if (hoy) hoy.focus();
  }

  escrito(i) {
    const t = i.value.trim(), c = colorValido(t.startsWith('#') ? t : `#${t}`);
    i.setAttribute('aria-invalid', c ? 'false' : 'true');
    if (c) this.elegir(c);
  }

  alTeclear(e) {
    if (e.key === 'Escape' && this.caja.matches(':popover-open')) { e.preventDefault(); e.stopPropagation(); this.cerrar(); return; }
    const b = e.target.closest('.tal-color__m');
    if (!b) return;
    const l = [...b.parentNode.children], i = l.indexOf(b);
    const d = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + POR_FILA, ArrowUp: i - POR_FILA, Home: 0, End: l.length - 1 }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    if (l[d]) l[d].focus();
  }
}
