/* «INTERLINEADO ▾» DE LA CINTA (etapa 6 del plan del Taller de 2026-12-05), como el de Word.

   Cambia el espacio de los PARRAFOS, TITULOS Y PASAJES BIBLICOS elegidos (uno, varios o todo el capitulo): el espacio entre renglones, y el que va antes
   y despues. Cada uno va en el nodo (`interlinea`, `antes`, `despues`, como `alinear`: Editor.js) y se escribe en el estilo del
   bloque, asi que la mesa, «Ver como libro» y el PDF lo miden igual. Una sola transaccion: un Ctrl+Z lo deshace de una vez.
   Lo que el parrafo no pide lo manda el libro (Diseño → Renglones), y la cinta muestra ese valor; en blanco si lo elegido se mezcla.

   La parte pura (`trEspacio`, `espacioDeSeleccion`, `hayEspacio`) no toca la pagina: se prueba en Node (tools/test-interlineado.mjs). */
import { closeHistory } from '@tiptap/pm/history';
import { objeto, tiene } from '../../../../contenido/comun.js';
import { HEBREO_EXTRA } from '../../../../contenido/taller/tipos/pasaje.js';
import { ESPACIO_PT, INTERLINEAS, LINEA_MAX, LINEA_MIN, PUNTOS_MAX, formatoLineas, lineaValida, puntosValidos } from '../../../../contenido/taller/Renglones.js';
import { icono } from './iconos.js';

const CLAVES = ['interlinea', 'antes', 'despues'];
const BLOQUES = new Set(['paragraph', 'heading', 'pasaje']);
const nulo = (v) => (v === undefined ? null : v);

/* Los bloques de texto (parrafo, titulo o pasaje biblico) que toca la seleccion, cada uno UNA vez y en orden. Un pasaje elegido (su clic lo selecciona) cuenta.
   Una imagen o una pagina libre en medio no cuentan: no tienen renglones de libro. */
function bloquesDe(state) {
  const lista = [], vistos = new Set();
  for (const r of state.selection.ranges) {
    state.doc.nodesBetween(r.$from.pos, r.$to.pos, (n, pos, padre, indice) => {
      if (!BLOQUES.has(n.type.name)) return true;
      /* El primero de una columna no lleva margen de arriba (taller.css): vale distinto, y la memoria no lo mezcla con los demas */
      if (!vistos.has(pos)) { vistos.add(pos); lista.push({ n, pos, padre: padre ? padre.type.name : '', primero: !!padre && padre.type.name === 'columna' && indice === 0 }); }
      return false;
    });
  }
  return lista;
}

/* El cambio, en UNA transaccion y un solo paso de «deshacer»: `parche` lleva `interlinea`, `antes` y/o `despues`; un numero lo
   pone (en su tope), `null` lo quita (vuelve al del libro) y lo demas se ignora. Sin nada que cambiar, null. */
export function trEspacio(state, parche) {
  const p = objeto(parche), cambios = {};
  for (const k of CLAVES) {
    if (!tiene(p, k)) continue;
    if (p[k] === null) { cambios[k] = null; continue; }
    const v = k === 'interlinea' ? lineaValida(p[k]) : puntosValidos(p[k]);
    if (v !== null) cambios[k] = v;
  }
  if (!Object.keys(cambios).length) return null;
  const tr = state.tr;
  let hubo = false;
  for (const { n, pos } of bloquesDe(state)) {
    if (Object.entries(cambios).every(([k, v]) => nulo(n.attrs[k]) === v)) continue;
    tr.setNodeMarkup(pos, undefined, { ...n.attrs, ...cambios });
    hubo = true;
  }
  return hubo ? closeHistory(tr) : null;
}

/* Lo que vale lo elegido: { bloques, interlinea, antes, despues }. Cada valor es el de TODOS los bloques o null si se mezclan (o si no
   se sabe). Lo que un bloque no pidio lo dice `efectivo(nodo, pos, clave, padre, primero)` (el del libro); sin esa funcion, queda sin valor. */
export function espacioDeSeleccion(state, efectivo) {
  const lista = bloquesDe(state), valor = { interlinea: undefined, antes: undefined, despues: undefined }, mezcla = new Set();
  for (const { n, pos, padre, primero } of lista) {
    for (const k of CLAVES) {
      let v = nulo(n.attrs[k]);
      if (v === null && typeof efectivo === 'function') v = nulo(efectivo(n, pos, k, padre, primero));
      if (valor[k] === undefined) valor[k] = v; else if (valor[k] !== v) mezcla.add(k);
    }
  }
  const fin = (k) => (mezcla.has(k) || valor[k] === undefined ? null : valor[k]);
  return { bloques: lista.length, interlinea: fin('interlinea'), antes: fin('antes'), despues: fin('despues') };
}

/* «Agregar» o «Quitar»: quitar solo si TODO lo elegido ya tiene espacio. Con mezcla o sin valor se ofrece agregar. */
export const hayEspacio = (pt) => typeof pt === 'number' && pt > 0;

/* Lo que vale un bloque que no pidio nada: lo que la pagina ya dibuja para el (el estilo del libro). Se pregunta al navegador una vez por
   clase de bloque y por clave (el valor de una clave no depende de lo que el mismo bloque pidio en las otras) y se recuerda en `memoria`
   mientras el libro no cambie: preguntarlo en cada tecla obligaba al navegador a medir toda la pagina (0,25 s con 600 parrafos). */
function efectivoDeDom(vista, memoria) {
  return (n, pos, k, padre, primero) => {
    const clase = `${n.type.name}${n.attrs.level || ''}:${padre}${primero ? ':primero' : ''}:${k}`;
    if (memoria.has(clase)) return memoria.get(clase);
    const dom = vista.nodeDOM(pos);
    let v = null;
    if (dom && dom.nodeType === 1) {
      const c = getComputedStyle(dom);
      if (k === 'interlinea') {
        /* El renglon de un pasaje es el de su texto (no el de la figura); en hebreo se le quita el cuarto de mas que ya lleva de siempre */
        const texto = n.type.name === 'pasaje' ? dom.querySelector('blockquote') : dom, ct = texto ? getComputedStyle(texto) : c;
        let r = parseFloat(ct.lineHeight) / parseFloat(ct.fontSize);
        if (n.type.name === 'pasaje' && dom.classList.contains('pasaje--hebreo')) r -= HEBREO_EXTRA;
        v = Number.isFinite(r) ? Math.round(r * 100) / 100 : null;
      }
      else { const px = parseFloat(k === 'antes' ? c.marginTop : c.marginBottom); v = Number.isFinite(px) ? Math.round(px * 7.5) / 10 : null; }
    }
    memoria.set(clase, v);
    return v;
  };
}

const crear = (tag, clase = '', texto = '') => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto) e.textContent = texto; return e; };

export class Interlineado {
  constructor(montaje, { tx, editor, alError }) {
    Object.assign(this, { tx, editor, alError });
    this.actual = { bloques: 0, interlinea: null, antes: null, despues: null };
    /* Lo que ya se pregunto al navegador, y de que libro: `libro()` da su ConfigPagina (lo pone el Taller) */
    this.memoria = new Map();
    this.firma = '';
    this.libro = () => null;
    if (!montaje) return;
    const d = this.d = crear('details', 'tal-b-mas');
    d.setAttribute('name', 'tal-cinta');
    const resumen = crear('summary', 'tal-ic tal-interlineado__boton');
    /* Con su nombre a la vista (como «Nota ▾»): el icono solo no decia que era. El nombre largo va en el aviso y para quien no ve la cinta. */
    resumen.setAttribute('aria-label', tx.interlineadoDeParrafo);
    resumen.title = tx.interlineadoDeParrafo;
    this.valor = crear('span', 'tal-interlineado__valor');
    resumen.append(icono('interlineado'), crear('span', 'tal-interlineado__rotulo', tx.interlineadoMenu), this.valor, icono('flecha'));
    const panel = crear('div', 'tal-b-panel tal-interlineado');
    panel.append(crear('p', 'tal-rotulo', tx.interlineadoMenu));
    const rejilla = crear('div', 'tal-interlineado__rejilla');
    rejilla.setAttribute('role', 'group');
    rejilla.setAttribute('aria-label', tx.interlineadoMenu);
    this.botones = INTERLINEAS.map((v) => {
      const b = crear('button', 'tal-btn', formatoLineas(v));
      b.type = 'button';
      b.dataset.v = String(v);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', (e) => this.aplicar({ interlinea: v }, e));
      return b;
    });
    rejilla.append(...this.botones);
    this.otro = crear('button', 'tal-btn tal-interlineado__fila', tx.interlineadoOtro);
    this.otro.type = 'button';
    this.otro.setAttribute('aria-expanded', 'false');
    this.otro.addEventListener('click', () => this.abrirOtro(this.forma.hidden));
    this.forma = this.armarForma();
    this.antes = crear('button', 'tal-btn tal-interlineado__fila');
    this.despues = crear('button', 'tal-btn tal-interlineado__fila');
    for (const [b, k] of [[this.antes, 'antes'], [this.despues, 'despues']]) {
      b.type = 'button';
      b.addEventListener('click', (e) => this.aplicar({ [k]: hayEspacio(this.actual[k]) ? 0 : ESPACIO_PT }, e));
    }
    const volver = crear('button', 'tal-btn tal-interlineado__fila', tx.interlineadoVolver);
    volver.type = 'button';
    volver.title = tx.interlineadoAyuda;
    volver.addEventListener('click', (e) => this.aplicar({ interlinea: null, antes: null, despues: null }, e));
    panel.append(rejilla, this.otro, this.forma, crear('hr', 'tal-interlineado__raya'), this.antes, this.despues, crear('p', 'tal-ayuda', tx.espacioJuntan), volver);
    d.append(resumen, panel);
    montaje.replaceChildren(d);
    d.addEventListener('toggle', () => {
      if (d.open) { this.actualizar(); (this.botones.find((b) => b.getAttribute('aria-pressed') === 'true') || this.botones[0]).focus({ preventScroll: true }); } else this.abrirOtro(false);
    });
  }

  armarForma() {
    const tx = this.tx, f = crear('form', 'tal-interlineado__otro');
    f.hidden = true;
    f.noValidate = true;
    const campo = (nombre, texto, min, max, paso) => {
      const l = crear('label'), i = crear('input', 'tal-ctl tal-ctl--num');
      i.name = nombre;
      Object.assign(i, { type: 'number', min: String(min), max: String(max), step: String(paso) });
      l.append(crear('span', '', texto), i);
      return l;
    };
    f.append(campo('interlinea', tx.interlineadoLineas, LINEA_MIN, LINEA_MAX, .05), campo('antes', tx.espacioAntesPt, 0, PUNTOS_MAX, 1), campo('despues', tx.espacioDespuesPt, 0, PUNTOS_MAX, 1));
    const ok = crear('button', 'tal-btn tal-btn--fuerte', tx.interlineadoAplicar);
    ok.type = 'submit';
    f.append(ok);
    f.addEventListener('submit', (e) => { e.preventDefault(); this.aplicarForma(); });
    return f;
  }

  abrirOtro(abrir) {
    this.forma.hidden = !abrir;
    this.otro.setAttribute('aria-expanded', String(abrir));
    if (!abrir) return;
    /* Los campos dicen lo que vale lo elegido; en blanco si se mezcla (en blanco = no cambiar) */
    for (const k of CLAVES) { const c = this.forma.elements[k]; c.value = this.actual[k] === null ? '' : String(this.actual[k]); c.setAttribute('aria-invalid', 'false'); }
    this.forma.elements.interlinea.focus({ preventScroll: true });
  }

  /* «Aplicar»: lo que se escribio y esta dentro del tope; lo demas se avisa y no se aplica */
  aplicarForma() {
    const parche = {};
    let mal = '';
    for (const [k, min, max, clave] of [['interlinea', LINEA_MIN, LINEA_MAX, 'interlineadoMalo'], ['antes', 0, PUNTOS_MAX, 'espacioMalo'], ['despues', 0, PUNTOS_MAX, 'espacioMalo']]) {
      const c = this.forma.elements[k], t = c.value.trim();
      c.setAttribute('aria-invalid', 'false');
      if (t === '') continue;
      const n = Number(t);
      if (!Number.isFinite(n) || n < min || n > max) { c.setAttribute('aria-invalid', 'true'); mal = mal || clave; continue; }
      parche[k] = n;
    }
    if (mal) { this.alError(mal); return; }
    this.aplicar(parche, null);
  }

  /* Un clic con el raton devuelve el cursor al texto; con el teclado el foco se queda en la cinta */
  aplicar(parche, ev) {
    const e = this.editor();
    if (!e) return;
    const tr = trEspacio(e.state, parche);
    if (tr) e.view.dispatch(tr);
    this.d.open = false;
    if (!ev || ev.detail > 0) e.view.focus(); else this.d.querySelector('summary').focus();
  }

  /* Lo que muestra la cinta segun lo elegido: el valor (en blanco si se mezcla) y los botones de arriba */
  actualizar() {
    const e = this.editor();
    if (!this.d || !e) return;
    /* Lo que cambia lo que vale un parrafo que no pidio nada: los renglones por tipo, los del texto, su tamaño y el de las citas (sus margenes van en em) */
    const pagina = this.libro(), firma = pagina ? `${pagina.renglones}|${pagina.cuerpo.interlinea}|${pagina.cuerpo.tamanoPt}|${pagina.cita ? pagina.cita.tamanoPct : ''}` : '';
    if (firma !== this.firma) { this.memoria.clear(); this.firma = firma; }
    this.actual = espacioDeSeleccion(e.state, efectivoDeDom(e.view, this.memoria));
    const v = this.actual.interlinea;
    this.valor.textContent = formatoLineas(v);
    /* «de este pasaje» si solo hay pasajes elegidos; «de este párrafo» en lo demas (uno, varios o mezcla) */
    const lista = bloquesDe(e.state), deQue = lista.length && lista.every((b) => b.n.type.name === 'pasaje') ? this.tx.interlineadoDePasaje : this.tx.interlineadoDeParrafo;
    const resumen = this.d.querySelector('summary'), nombre = v === null ? deQue : `${deQue}: ${formatoLineas(v)}`;
    resumen.title = nombre;
    resumen.setAttribute('aria-label', nombre);
    for (const b of this.botones) b.setAttribute('aria-pressed', String(v !== null && Math.abs(v - Number(b.dataset.v)) < .005));
    const tx = this.tx;
    this.antes.textContent = hayEspacio(this.actual.antes) ? tx.espacioQuitarAntes : tx.espacioAgregarAntes;
    this.despues.textContent = hayEspacio(this.actual.despues) ? tx.espacioQuitarDespues : tx.espacioAgregarDespues;
  }
}
