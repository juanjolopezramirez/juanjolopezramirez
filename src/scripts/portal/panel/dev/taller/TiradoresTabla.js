/* LOS TIRADORES DE UNA TABLA: lo que se ve y se agarra para cambiar sus medidas en la mesa (el arrastre mismo es de ArrastreTabla.js).

   Una CAPA FIJA dentro de `.tal-mesa`, fuera de ProseMirror (el editor no la ve, no se guarda y no se imprime: la hoja de impresion y el
   PDF salen del documento, no de la mesa). Con la mesa acercada o alejada, con la hoja desplazada y con la tabla partida en dos paginas, la
   capa se vuelve a poner con las medidas de la pantalla: nada de esto vive en los milimetros del documento.
     · TIRAS de 10 px con el mouse y de 20 px con el dedo (sobre cada borde de columna, cada borde de fila y el borde derecho), partidas por
       fragmento de pagina: la tabla de dos paginas tiene su tira en cada una. La ESQUINA de abajo a la derecha cambia toda la tabla.
     · Solo hay tiradores en la tabla que el puntero toca o donde esta el cursor: en el resto de la hoja no hay nada.
     · Una GUIA EN VIVO con los mm mientras se arrastra («46,6 mm»), con los colores del panel de la derecha (de noche y de dia).
     · El panel de la derecha tapaba el borde derecho: lo que cae bajo el panel no se dibuja encima; al pasar el puntero por ahi el panel se
       desvanece (y deja pasar el puntero) y la tira se alcanza. Y la hoja se puede desplazar hacia la izquierda, fuera de debajo del panel.
     · Un clic sin arrastrar pone el cursor en la celda de al lado. Un doble clic en una tira de columna ajusta esa columna a lo escrito.
   Todo es para el puntero: quien va con el teclado cambia las mismas medidas en el panel (PanelTabla.js, campos en mm y botones). */
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';
import { anchosDeNodo } from '../../../../contenido/taller/tipos/tabla.js';
import { empezarArrastre, hayArrastre } from './ArrastreTabla.js';
import { tablaEn } from './OperacionesTabla.js';

/* Lo que se puede agarrar es mas grande que lo que se dibuja (la linea y el agarre): el borde se acierta sin puntería */
export const TIRA_MOUSE = 10, TIRA_TACTO = 24, ESQUINA_MOUSE = 24, ESQUINA_TACTO = 32;
/* Una tira nunca mide mas del 40 % de la celda mas angosta que toca (el 50 % con el dedo, que necesita mas) ni menos de 4 px: en una tabla de 40
   columnas las tiras no tapan las celdas */
const TIRA_MINIMA = 4;
const tiraEn = (ancho, celda) => Math.min(ancho, Math.max(TIRA_MINIMA, celda * (ancho > TIRA_MOUSE ? 0.5 : 0.4)));
const comas = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const crear = (tag, clase) => { const e = document.createElement(tag); if (clase) e.className = clase; return e; };

/* ---- La geometria (sin pantalla: tools/test-tablas.mjs la prueba) ---------------------------------------------------------------- */
const choca = (a, b) => !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
/* Un rectangulo menos el del panel: lo de adentro (bajoPanel) y lo de afuera, en hasta cinco pedazos */
export function partirPorPanel(r, panel) {
  if (!choca(r, panel)) return [{ ...r, bajoPanel: false }];
  const x0 = Math.max(r.x, panel.x), x1 = Math.min(r.x + r.w, panel.x + panel.w), y0 = Math.max(r.y, panel.y), y1 = Math.min(r.y + r.h, panel.y + panel.h);
  const trozos = [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0, bajoPanel: true }];
  if (y0 > r.y) trozos.push({ x: r.x, y: r.y, w: r.w, h: y0 - r.y, bajoPanel: false });
  if (y1 < r.y + r.h) trozos.push({ x: r.x, y: y1, w: r.w, h: r.y + r.h - y1, bajoPanel: false });
  if (x0 > r.x) trozos.push({ x: r.x, y: y0, w: x0 - r.x, h: y1 - y0, bajoPanel: false });
  if (x1 < r.x + r.w) trozos.push({ x: x1, y: y0, w: r.x + r.w - x1, h: y1 - y0, bajoPanel: false });
  return trozos.filter((t) => t.w > 0.5 && t.h > 0.5);
}
/* Las tiras de una tabla, en pixeles de pantalla.
     fragmentos: [{x, y, w, h}], uno por pagina donde esta la tabla (el rect de cada pedazo);
     filas: [{ indice, x, y, w, h }], los rects de cada fila (la de encabezado se repite en cada pagina: tiene un rect por pagina);
     columnas: lo que acumulan las columnas del ancho de la tabla, de 0 a 1: [0.3, 0.6, 1];
     ancho: lo que mide una tira; esquina: lo que mide la esquina; panel: el rect del panel de la derecha (o null).
   → [{ tipo: 'col' | 'fila' | 'esquina', indice, x, y, w, h, bajoPanel, pastilla }] en el orden en que se apilan (la esquina, arriba de todo). */
export function calcularTiras({ fragmentos = [], filas = [], columnas = [], ancho = TIRA_MOUSE, esquina = ESQUINA_MOUSE, panel = null } = {}) {
  const salida = [];
  const poner = (r, base, centro) => {
    const trozos = partirPorPanel(r, panel);
    /* La pastilla (el agarre que se ve) va en el trozo del centro, y solo si ese trozo no esta bajo el panel */
    const dueno = trozos.find((t) => !t.bajoPanel && centro.x >= t.x - 0.5 && centro.x <= t.x + t.w + 0.5 && centro.y >= t.y - 0.5 && centro.y <= t.y + t.h + 0.5);
    for (const t of trozos) salida.push({ ...base, ...t, pastilla: t === dueno });
  };
  fragmentos.forEach((f) => {
    const celdas = columnas.map((fr, i) => (fr - (i ? columnas[i - 1] : 0)) * f.w);
    columnas.forEach((fr, i) => {
      const x = f.x + fr * f.w, w = tiraEn(ancho, i < celdas.length - 1 ? Math.min(celdas[i], celdas[i + 1]) : celdas[i]);
      poner({ x: x - w / 2, y: f.y, w, h: f.h }, { tipo: 'col', indice: i }, { x, y: f.y + f.h / 2 });
    });
  });
  for (const r of filas) {
    const f = fragmentos.find((q) => r.y + r.h / 2 >= q.y - 1 && r.y + r.h / 2 <= q.y + q.h + 1) || fragmentos[0];
    if (!f) continue;
    const y = r.y + r.h, h = tiraEn(ancho, r.h);
    poner({ x: f.x, y: y - h / 2, w: f.w, h }, { tipo: 'fila', indice: r.indice }, { x: f.x + f.w / 2, y });
  }
  const ultimo = fragmentos[fragmentos.length - 1];
  if (ultimo) {
    const x = ultimo.x + ultimo.w, y = ultimo.y + ultimo.h, r = { x: x - esquina / 2, y: y - esquina / 2, w: esquina, h: esquina };
    salida.push({ tipo: 'esquina', indice: 0, ...r, bajoPanel: choca(r, panel), pastilla: !choca(r, panel) });
  }
  return salida;
}

/* La tabla (del modelo) que dibuja el <table> `dom`: { pos, nodo, inicio, mapa } como OperacionesTabla.tablaEn */
export function tablaDeDom(view, dom) {
  /* El <table> es la vista del nodo: una posicion que cae adentro la da cualquiera de sus celdas */
  const celda = dom.querySelector('td, th');
  if (!celda) return null;
  let pos;
  try { pos = view.posAtDOM(celda, 0); } catch (e) { return null; }
  const $p = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
  for (let d = $p.depth; d > 0; d--) {
    const nodo = $p.node(d);
    if (nodo.type.name === 'table') return { pos: $p.before(d), nodo, inicio: $p.start(d), mapa: TableMap.get(nodo) };
  }
  return null;
}

const rectDe = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
/* Un control del panel (boton, campo, resumen…): lo que se toca ahi es del panel, nunca de una tira que quede debajo */
const enControlDelPanel = (el) => !!(el && el.closest && el.closest('.tal-panel') && el.closest('button, input, select, summary, label, textarea, a, [role="button"]'));
/* El editor (capitulo) donde se escribio o se toco por ultima vez: los demas no muestran tiradores por tener un cursor guardado en una tabla */
let enFoco = null;

class Tiradores {
  constructor(view, opciones) {
    this.view = view; this.o = opciones || {};
    this.puntero = null; this.enTira = false; this.arrastrando = null; this.activa = null; this.piezas = []; this.elementos = []; this.quitar = []; this.observadores = [];
    this.tacto = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.en(view.dom, 'pointermove', (e) => this.alPuntero(e));
    this.en(view.dom, 'pointerdown', (e) => { this.tacto = e.pointerType === 'touch'; enFoco = this; });
    this.en(view.dom, 'focusin', () => { enFoco = this; });
    this.en(view.dom, 'pointerleave', () => this.soltarPuntero());
    /* Bajo el panel no hay tira que se alcance con el puntero: se mira a mano donde esta el puntero (y el dedo) */
    this.en(window, 'pointermove', (e) => this.alVentana(e), true);
    this.en(window, 'pointerdown', (e) => this.alVentanaApretar(e), true);
    this.en(window, 'resize', () => this.pedir());
    /* El panel no se queda desvanecido: escribir, salir de la ventana o perder el foco lo devuelve */
    this.en(window, 'keydown', () => this.ponerTira(''), true);
    this.en(window, 'blur', () => this.ponerTira(''));
    this.en(document.documentElement, 'pointerleave', () => this.ponerTira(''));
  }
  en(obj, tipo, fn, op) { obj.addEventListener(tipo, fn, op); this.quitar.push(() => obj.removeEventListener(tipo, fn, op)); }

  /* El editor se arma antes de entrar a la mesa: la capa se pone la primera vez que ya esta adentro. false si no hay mesa (no hay tiradores). */
  montar() {
    if (this.capa) return true;
    const view = this.view, raiz = view.dom.closest('.tal-mesa');
    if (!raiz) return false;
    this.raiz = raiz; this.fondo = view.dom.closest('.tal-fondo'); this.panel = raiz.querySelector('.tal-panel');
    this.capa = crear('div', 'tal-tiradores');
    this.capa.setAttribute('aria-hidden', 'true');
    this.guia = crear('div', 'tal-guia');
    this.guia.hidden = true;
    this.capa.append(this.guia);
    raiz.append(this.capa);
    this.en(this.capa, 'pointerdown', (e) => this.alApretar(e));
    this.en(this.capa, 'pointerover', (e) => { this.tacto = e.pointerType === 'touch'; if (e.target.closest('.tal-tira')) { this.enTira = true; clearTimeout(this.reloj); } });
    this.en(this.capa, 'pointerout', (e) => { if (e.target.closest('.tal-tira')) { this.enTira = false; this.soltarPuntero(); } });
    this.en(this.capa, 'dblclick', (e) => this.alDobleClic(e));
    /* Las tiras no se tragan la rueda: se la pasan a la hoja */
    this.en(this.capa, 'wheel', (e) => this.alRueda(e), { passive: false });
    if (this.fondo) this.en(this.fondo, 'scroll', () => this.pedir(), { passive: true });
    const lienzo = this.fondo && this.fondo.querySelector('.tal-lienzo');
    /* El zoom de la mesa es el `transform` del lienzo: no avisa de otra forma. Con el cursor en una tabla, acercar la hoja tambien la despeja de debajo del panel. */
    if (lienzo && typeof MutationObserver === 'function') { const m = new MutationObserver(() => { if (this.conMargen) this.despejar = 6; this.pedir(); }); m.observe(lienzo, { attributes: true, attributeFilter: ['style'] }); this.observadores.push(m); }
    if (this.panel && typeof MutationObserver === 'function') { const m = new MutationObserver(() => this.pedir()); m.observe(this.panel, { attributes: true, attributeFilter: ['hidden'], childList: true }); this.observadores.push(m); }
    if (typeof ResizeObserver === 'function') {
      this.medidor = new ResizeObserver(() => this.pedir());
      this.medidor.observe(view.dom);
      /* La hoja cambia de lugar cuando la cinta cambia de alto (otro tema, otra fila de botones): su caja cambia de tamaño */
      if (this.fondo) this.medidor.observe(this.fondo);
      if (this.panel) this.medidor.observe(this.panel);
      this.observadores.push(this.medidor);
    }
    return true;
  }

  /* El panel se desvanece mientras el puntero esta sobre una tira que cae bajo el: la marca la pone y la quita quien la puso (hay un editor por capitulo) */
  ponerTira(tipo) {
    if (!this.raiz) return;
    if (tipo) { if (this.raiz.dataset.tablaTira !== tipo) this.raiz.dataset.tablaTira = tipo; this.poneTira = true; } else if (this.poneTira) { this.poneTira = false; delete this.raiz.dataset.tablaTira; }
  }

  /* ---- Quien esta activo ---- */
  /* La tabla que tiene tiradores: la que se arrastra, la que toca el puntero, o la del cursor */
  tablaActiva() {
    const v = this.view;
    if (!v.editable) return null;
    if (this.arrastrando && this.arrastrando.tablaDom.isConnected) return this.arrastrando.tablaDom;
    if (this.puntero && this.puntero.isConnected && v.dom.contains(this.puntero)) return this.puntero;
    if (enFoco && enFoco !== this) return null;
    const t = tablaEn(v.state);
    if (!t) return null;
    const dom = v.nodeDOM(t.pos);
    return dom && dom.nodeType === 1 && dom.tagName === 'TABLE' ? dom : null;
  }
  /* El panel (el de la tabla) esta puesto cuando el cursor esta en una tabla: se deja sitio para sacar la hoja de debajo de el */
  ponerMargen() {
    if (!this.montar() || !this.fondo) return;
    const dentro = !!this.view.editable && !!tablaEn(this.view.state);
    /* Solo se toca el atributo si cambia (escribirlo igual le haria revisar el estilo de toda la hoja con cada tecla), y cada editor del libro quita solo lo que el mismo puso */
    if (dentro) { if (!this.conMargen || !this.fondo.hasAttribute('data-tabla-panel')) this.fondo.setAttribute('data-tabla-panel', ''); if (!this.conMargen) this.despejar = 6; this.conMargen = true; } else if (this.conMargen) { this.conMargen = false; this.fondo.removeAttribute('data-tabla-panel'); }
  }

  /* ---- Eventos ---- */
  alPuntero(e) {
    this.tacto = e.pointerType === 'touch';
    if (hayArrastre() || !this.montar()) return;
    const t = e.target && e.target.closest ? e.target.closest('table.tal-tabla') : null;
    if (t && this.view.dom.contains(t)) { clearTimeout(this.reloj); if (this.puntero !== t) { this.puntero = t; this.pedir(true); } } else this.soltarPuntero();
  }
  /* El puntero salio: un momento de gracia para llegar a la tira (que esta fuera del editor) */
  soltarPuntero() {
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => { if (!this.enTira && !this.arrastrando) { this.puntero = null; this.pedir(true); } }, 180);
  }
  /* Con el puntero sobre una tira que cae bajo el panel: el panel se desvanece (queda transparente al puntero) y la tira se alcanza */
  alVentana(e) {
    if (!this.capa || hayArrastre()) return;
    this.tacto = e.pointerType === 'touch';
    /* Sobre un control del panel manda el panel: no se desvanece ni se le quita el clic */
    if (enControlDelPanel(e.target)) { this.ponerTira(''); return; }
    const p = this.bajoElPuntero(e.clientX, e.clientY);
    this.ponerTira(p ? p.tipo : '');
  }
  alVentanaApretar(e) {
    if (!this.capa || e.button > 0 || hayArrastre() || enControlDelPanel(e.target)) return;
    const p = this.bajoElPuntero(e.clientX, e.clientY);
    if (p && !e.target.closest('.tal-tira')) { e.preventDefault(); e.stopPropagation(); this.iniciar(e, p); }
  }
  bajoElPuntero(x, y) {
    if (!this.activa || !this.view.editable) return null;
    /* La esquina manda sobre las tiras, y la mas cercana al puntero sobre las demas */
    let mejor = null, d0 = Infinity;
    for (const p of this.piezas) {
      if (!p.bajoPanel || x < p.x || x > p.x + p.w || y < p.y || y > p.y + p.h) continue;
      const d = p.tipo === 'esquina' ? -1 : Math.abs(p.tipo === 'col' ? x - (p.x + p.w / 2) : y - (p.y + p.h / 2));
      if (d < d0) { d0 = d; mejor = p; }
    }
    return mejor;
  }
  alApretar(e) {
    const el = e.target.closest('.tal-tira');
    if (!el || e.button > 0) return;
    /* Con el dedo solo se arrastra desde el agarre; en el resto de la tira el dedo desplaza la hoja (a mano: la capa no es hija de la hoja) */
    if (e.pointerType === 'touch' && !e.target.closest('.tal-agarre')) { this.empezarPaneo(e, el); return; }
    this.iniciar(e, { tipo: el.dataset.tipo, indice: Number(el.dataset.indice) });
  }
  /* Un dedo que empieza en una tira, fuera del agarre: desplaza la hoja con el. Nunca arrastra una medida. Se sigue por pointerId; sin moverse es un toque
     (el cursor va a la celda de al lado). */
  empezarPaneo(e, el) {
    if (!this.fondo || this.paneo) return;
    e.preventDefault();
    const a = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, movido: false, tipo: el.dataset.tipo };
    this.paneo = a;
    const mover = (ev) => {
      if (ev.pointerId !== a.id) return;
      if (Math.abs(ev.clientX - a.x0) + Math.abs(ev.clientY - a.y0) > 6) a.movido = true;
      if (a.movido) this.fondo.scrollBy(-(ev.clientX - a.x), -(ev.clientY - a.y));
      a.x = ev.clientX; a.y = ev.clientY;
    };
    const fin = (ev) => {
      if (ev.pointerId !== a.id) return;
      window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin);
      this.paneo = null;
      if (!a.movido && ev.type === 'pointerup' && !this.destruido) this.ponerCursor(a.tipo, { x: a.x0, y: a.y0 });
    };
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', fin);
    this.quitar.push(() => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin); });
  }
  alRueda(e) {
    if (!this.fondo) return;
    e.preventDefault();
    /* Con Ctrl la rueda es el zoom de la mesa (lo escucha la hoja): se le pasa tal cual */
    if (e.ctrlKey) { this.fondo.dispatchEvent(new WheelEvent('wheel', { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: true, clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true })); return; }
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.fondo.clientHeight : 1;
    const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0), dy = e.deltaX || !e.shiftKey ? e.deltaY : 0;
    this.fondo.scrollBy(dx * k, dy * k);
  }
  alDobleClic(e) {
    const el = e.target.closest('.tal-tira');
    if (!el || el.dataset.tipo !== 'col' || !this.o.alDobleClic) return;
    e.preventDefault();
    const tablaDom = this.activa;
    const t = tablaDom && tablaDeDom(this.view, tablaDom);
    if (t) this.o.alDobleClic(this.view, { tablaDom, t, indice: Number(el.dataset.indice) });
  }

  /* ---- El arrastre ---- */
  iniciar(e, pieza) {
    const tablaDom = this.activa, t = tablaDom && tablaDeDom(this.view, tablaDom);
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    /* Apretar una tira saca el foco del panel: si no, el panel (con foco adentro) no se desvanece y la tira de abajo no se alcanza */
    const foco = document.activeElement;
    if (foco && this.panel && this.panel.contains(foco) && foco.blur) foco.blur();
    const desde = { x: e.clientX, y: e.clientY };
    const ok = empezarArrastre(this.view, { tipo: pieza.tipo, indice: pieza.indice, tablaDom, t }, e, {
      mesa: this.o.mesa,
      ganchos: {
        alMover: (info) => { this.arrastrando.info = info; this.refrescar(); this.mostrarGuia(info); },
        alSoltar: (info) => {
          this.arrastrando = null;
          this.guia.hidden = true;
          this.ponerTira('');
          this.refrescar();
          /* Un clic sin arrastrar no cambia nada: pone el cursor en la celda de al lado */
          if (!info.cancelado && !info.movido) this.ponerCursor(pieza.tipo, desde);
        }
      }
    });
    if (!ok) return;
    this.arrastrando = { tablaDom, tipo: pieza.tipo, indice: pieza.indice };
    /* El panel solo se desvanece si el arrastre empezo bajo el: en el resto de los arrastres se queda donde esta */
    this.ponerTira(pieza.bajoPanel ? pieza.tipo : '');
    this.refrescar();
  }
  /* Un clic en una tira: el cursor va a la celda que queda de ese lado (a la izquierda de un borde de columna, arriba de un borde de fila) */
  ponerCursor(tipo, { x, y }) {
    const v = this.view, d = 8, [px, py] = tipo === 'fila' ? [x, y - d] : tipo === 'esquina' ? [x - d, y - d] : [x - d, y];
    /* La celda que esta a ese lado, mirada por lo que hay en pantalla (con la mesa acercada o alejada las coordenadas del editor no sirven) */
    const celda = document.elementsFromPoint(px, py).map((el) => el.closest && el.closest('td, th')).find((c) => c && v.dom.contains(c));
    if (!celda) return;
    let pos;
    try { pos = v.posAtDOM(celda, 0); } catch (e) { return; }
    v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(pos))).scrollIntoView());
    v.focus();
  }
  /* La guia: lo que mide lo que se arrastra, junto a la tira */
  mostrarGuia(info) {
    const tx = (this.o.mesa && this.o.mesa.tx) || {};
    let texto;
    if (info.tipo === 'fila') texto = info.minimo ? `${comas(info.natural)} mm · ${tx.tablaGuiaTexto || 'lo pide el texto'}` : info.valor ? `${comas(info.valor)} mm` : (tx.tablaAuto || 'Auto');
    else if (info.tipo === 'esquina') texto = `${tx.tablaAnchoTablaCorto || 'Tabla'} ${comas(info.valor)} mm`;
    else texto = `${comas(info.valor)} mm`;
    if (this.guia.textContent !== texto) this.guia.textContent = texto;
    this.guia.hidden = false;
    const viva = this.elementos.find((el) => el.dataset.tipo === info.tipo && Number(el.dataset.indice) === (info.tipo === 'esquina' ? 0 : info.indice) && el.classList.contains('tal-tira--viva'));
    if (!viva) return;
    const r = viva.getBoundingClientRect(), g = this.guia.getBoundingClientRect(), v = this.fondo ? this.fondo.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let x, y;
    if (info.tipo === 'col') { x = r.left + r.width / 2 - g.width / 2; y = r.top - g.height - 6; if (y < v.top + 4) y = r.top + 8; } else if (info.tipo === 'fila') { x = r.right - g.width - 8; y = r.top + r.height / 2 - g.height - 8; } else { x = r.left - g.width - 6; y = r.top - g.height - 6; }
    x = Math.max(v.left + 4, Math.min(v.right - g.width - 4, x)); y = Math.max(v.top + 4, Math.min(v.bottom - g.height - 4, y));
    this.guia.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /* ---- Ponerlos ---- */
  update(antes) {
    this.ponerMargen();
    /* Mientras se escribe, las tiras se vuelven a poner cuando la mano se detiene un instante: una tabla de 40 × 40 no paga cada tecla */
    if (antes && antes.doc !== this.view.state.doc) { if (!this.montar()) return; clearTimeout(this.espera); this.espera = setTimeout(() => this.pedir(), 140); } else this.pedir();
  }
  /* Se vuelve a poner en el siguiente cuadro (varios avisos = una sola vez); `ya`: ahora mismo (un cambio de tabla activa) */
  pedir(ya = false) {
    if (this.destruido || !this.montar()) return;
    if (ya) { this.refrescar(); return; }
    if (this.cuadro) return;
    this.cuadro = requestAnimationFrame(() => { this.cuadro = 0; this.refrescar(); });
  }
  vaciar() {
    this.activa = null; this.piezas = [];
    for (const el of this.elementos) el.remove();
    this.elementos = [];
    delete this.capa.dataset.activa;
    this.ponerTira('');
    if (this.vigilada) { if (this.medidor) this.medidor.unobserve(this.vigilada); this.vigilada = null; }
  }
  refrescar() {
    if (!this.montar()) return;
    const dom = this.tablaActiva();
    if (!dom || !dom.isConnected) { this.vaciar(); return; }
    const t = tablaDeDom(this.view, dom);
    if (!t) { this.vaciar(); return; }
    if (this.vigilada !== dom && this.medidor) { if (this.vigilada) this.medidor.unobserve(this.vigilada); this.medidor.observe(dom); this.vigilada = dom; }
    const fragmentos = [...dom.getClientRects()].filter((r) => r.width > 1 && r.height > 1).map(rectDe);
    if (!fragmentos.length) { this.vaciar(); return; }
    const filas = [];
    dom.querySelectorAll('tr').forEach((tr, indice) => { for (const r of tr.getClientRects()) if (r.width > 1 && r.height > 0) filas.push({ indice, ...rectDe(r) }); });
    /* Mientras se arrastra una columna o la esquina, las columnas son las que se ven (las del arrastre), no las del documento */
    const vivas = this.arrastrando && this.arrastrando.info && this.arrastrando.tablaDom === dom && this.arrastrando.info.anchos;
    const anchos = vivas && vivas.length === t.mapa.width ? vivas : anchosDeNodo(t.nodo), total = anchos.reduce((s, x) => s + x, 0);
    let acc = 0;
    const columnas = anchos.map((w) => { acc += w; return acc / total; });
    columnas[columnas.length - 1] = 1;
    /* El panel: su caja de verdad (sin el movimiento con que entra), si esta puesto */
    let panel = null;
    if (this.panel && !this.panel.hidden && this.panel.offsetParent) {
      const op = this.panel.offsetParent.getBoundingClientRect();
      panel = { x: op.left + this.panel.offsetLeft, y: op.top + this.panel.offsetTop, w: this.panel.offsetWidth, h: this.panel.offsetHeight };
    }
    /* Al tocar una tabla cuyo borde derecho queda bajo el panel, la hoja se desplaza UNA vez hacia la izquierda: ese borde se alcanza sin esconder el panel */
    if (this.despejar && this.fondo) {
      if (!panel) { this.despejar--; clearTimeout(this.espera2); this.espera2 = setTimeout(() => this.pedir(), 120); } else {
        this.despejar = 0;
        const der = Math.max(...fragmentos.map((f) => f.x + f.w)) + TIRA_MOUSE, solapa = fragmentos.some((f) => f.y < panel.y + panel.h && f.y + f.h > panel.y), tapa = der - (panel.x - 8);
        if (solapa && tapa > 0) { this.fondo.scrollBy({ left: tapa + 16 }); this.pedir(); return; }
      }
    }
    const tacto = this.tacto;
    this.activa = dom;
    this.piezas = calcularTiras({ fragmentos, filas, columnas, ancho: tacto ? TIRA_TACTO : TIRA_MOUSE, esquina: tacto ? ESQUINA_TACTO : ESQUINA_MOUSE, panel });
    this.pintar();
  }
  pintar() {
    const capa = this.capa, a = this.arrastrando, poner = (el, k, v) => { if (el.dataset[k] !== v) el.dataset[k] = v; };
    poner(capa, 'activa', ''); poner(capa, 'tacto', this.tacto ? '1' : '0');
    if (this.fondo) {
      /* La capa no pasa de la hoja: ni sobre la cinta ni sobre la barra de al lado */
      const r = this.fondo.getBoundingClientRect(), recorte = `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px)`;
      if (this.recorte !== recorte) { this.recorte = recorte; capa.style.clipPath = recorte; }
    }
    while (this.elementos.length < this.piezas.length) { const el = crear('div', 'tal-tira'); capa.append(el); this.elementos.push(el); }
    while (this.elementos.length > this.piezas.length) this.elementos.pop().remove();
    /* Solo se escribe lo que cambio: cada escritura obliga al navegador a revisar el estilo de la tira */
    this.piezas.forEach((p, i) => {
      const el = this.elementos[i], clase = `tal-tira tal-tira--${p.tipo}${p.bajoPanel ? ' tal-tira--bajo' : ''}${p.pastilla ? ' tal-tira--pastilla' : ''}${a && a.tipo === p.tipo && (p.tipo === 'esquina' || a.indice === p.indice) ? ' tal-tira--viva' : ''}`;
      const sello = `${clase}|${p.indice}|${Math.round(p.x * 10)}|${Math.round(p.y * 10)}|${Math.round(p.w * 10)}|${Math.round(p.h * 10)}`;
      if (el.sello === sello) return;
      el.sello = sello;
      if (el.className !== clase) el.className = clase;
      el.dataset.tipo = p.tipo; el.dataset.indice = String(p.indice);
      /* El agarre que se toca con el dedo (la tira, con el dedo, desplaza la hoja) */
      const agarre = el.firstElementChild;
      if (p.pastilla && !agarre) { const g = crear('span', 'tal-agarre'); el.append(g); } else if (!p.pastilla && agarre) agarre.remove();
      el.style.transform = `translate(${Math.round(p.x * 10) / 10}px, ${Math.round(p.y * 10) / 10}px)`;
      el.style.width = `${Math.round(p.w * 10) / 10}px`; el.style.height = `${Math.round(p.h * 10) / 10}px`;
    });
    if (capa.lastElementChild !== this.guia) capa.append(this.guia);
  }

  destroy() {
    this.destruido = true;
    if (enFoco === this) enFoco = null;
    clearTimeout(this.reloj); clearTimeout(this.espera); clearTimeout(this.espera2);
    if (this.cuadro) cancelAnimationFrame(this.cuadro);
    for (const q of this.quitar) q();
    for (const o of this.observadores) o.disconnect();
    if (!this.capa) return;
    if (this.fondo && this.conMargen) this.fondo.removeAttribute('data-tabla-panel');
    this.ponerTira('');
    this.capa.remove();
  }
}

export const tiradoresDeTabla = (opciones = {}) => new Plugin({
  key: new PluginKey('tablaTiradores'),
  view: (view) => { const t = new Tiradores(view, opciones); return { update: (_v, antes) => t.update(antes), destroy: () => t.destroy() }; }
});
