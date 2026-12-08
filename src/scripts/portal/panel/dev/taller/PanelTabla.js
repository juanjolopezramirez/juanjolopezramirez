/* EL PANEL DE UNA TABLA (el de la derecha, Propiedades.js lo pide con `deTabla`). Aparece cuando el cursor esta en una celda o hay celdas
   elegidas, y reune lo que se le puede hacer a la tabla, como en Google Docs pero con el estilo del Taller:

     · Filas y columnas: agregar y quitar, unir y dividir celdas, fila de encabezado, borrar la tabla (dos pasos).
     · Medidas: el ancho de la columna y el alto minimo de la fila, escritos en mm (y se arrastran los bordes en la mesa:
       ArrastreTabla.js), y el aire dentro de las celdas.
     · Celda: alineacion, alineacion vertical y color de fondo, de las celdas elegidas.
     · Lineas: de toda la tabla o de las celdas elegidas; contorno, horizontales de adentro, verticales de adentro, todas, o un lado;
       grosor, estilo y color. Cada cambio es un solo Ctrl+Z.
     · Imagen y boton dentro de la celda (los mismos de «Insertar»).
   Todo lo que escribe lo hace por OperacionesTabla.js: lo mismo que el arrastre y las pruebas. Aqui no se decide nada de la tabla.

   ACCESIBILIDAD. Un boton del panel NO le quita el foco al panel (no llama al editor con `focus()`): quien va con el teclado sigue donde estaba.
   Cada accion se dice en voz alta (`mesa.decir`): «Fila agregada. Ahora 4 filas.», «Celdas unidas.»…; si la orden no se pudo, «No se pudo: …» con la
   razon, y un ancho que se acoto («Ajustado a 4 mm (mínimo)»). Lo que no se puede hacer no esta apagado (`disabled` se salta con el Tab): lleva
   `aria-disabled`, y al tocarlo dice por que. */
import { closeHistory } from '@tiptap/pm/history';
import { CellSelection, mergeCells, splitCell } from '@tiptap/pm/tables';
import { LIMITES, anchoColValido, anchosDeNodo, cajaEnMm, escribirLado, hayEncabezado, leerLado } from '../../../../contenido/taller/tipos/tabla.js';
import { contraste } from '../../../../contenido/taller/colores.js';
import { icono } from './iconos.js';
import { ajustarColumna, ajustarTabla } from './AjusteTabla.js';
import { aplicarLinea, alAnchoDeLaHoja, anchoDeTabla, celdasEnRect, columnasIguales, fijarAltoFila, fijarAnchoColumnas, leerLinea, ponerEnCeldas, ponerEnTabla, rectDeTabla, rectElegido, tablaEn } from './OperacionesTabla.js';

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
/* Los ocho tipos de linea, en el orden de los iconos (como los bordes de Word) */
export const TIPOS_LINEA = ['contorno', 'h', 'v', 'todas', 't', 'b', 'l', 'r'];
const BASE = { fuera: 'M2.5 2.5h11v11h-11z', h: 'M2.5 8h11', v: 'M8 2.5v11', t: 'M2.5 2.5h11', b: 'M2.5 13.5h11', l: 'M2.5 2.5v11', r: 'M13.5 2.5v11' };
const VIVAS = { contorno: ['fuera'], h: ['h'], v: ['v'], todas: ['fuera', 'h', 'v'], t: ['t'], b: ['b'], l: ['l'], r: ['r'] };
/* Un icono de linea: la cuadricula tenue (punteada) y, fuerte, la linea que se elige. Dibujado a mano en una caja de 16, color del texto. */
function iconoLinea(tipo) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', 'tal-svg tal-svg--linea'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true');
  const camino = (d, clase) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', clase); s.append(p); };
  camino(`${BASE.fuera}${BASE.h}${BASE.v}`, 'tal-linea__tenue');
  for (const k of VIVAS[tipo]) camino(BASE[k], 'tal-linea__viva');
  return s;
}
const MM_POR_PX = 25.4 / 96;
const comas = (n) => String(n).replace('.', ',');

/* Lo que el panel sabe de la tabla ahora mismo. null si el cursor no esta en una tabla. */
export function estadoDeTabla(estado) {
  const t = tablaEn(estado);
  if (!t) return null;
  const rect = rectElegido(estado, t);
  if (!rect) return null;
  const celdas = estado.selection instanceof CellSelection ? (rect.right - rect.left) * (rect.bottom - rect.top) : 1;
  const celdasN = estado.selection instanceof CellSelection ? celdasEnRect(t, rect).length : 1;
  const primera = t.nodo.child(0), arriba = Array.from({ length: primera.childCount }, (_, i) => ({ type: primera.child(i).type.name, attrs: primera.child(i).attrs }));
  const encabezado = hayEncabezado([{ content: arriba }]);
  /* El encabezado se repite arriba de cada hoja: una celda suya no se une con la de abajo (nodos/tabla.js lo rechaza) */
  const unirEnEncabezado = encabezado && rect.top === 0 && rect.bottom > 1;
  return {
    t, rect, celdas, celdasN, encabezado, unirEnEncabezado,
    puedeUnir: !unirEnEncabezado && mergeCells(estado), puedeDividir: splitCell(estado),
    filas: t.mapa.height, columnas: t.mapa.width
  };
}

/* Las columnas que el panel mide: las elegidas, o, de una sola celda (tambien unida), la ULTIMA que abarca: la de su borde de la derecha, la misma que
   arrastra el raton (ArrastreTabla). La fila, igual: la ultima de la celda. */
export const columnasDe = (t, rect) => (celdasEnRect(t, rect).length === 1 ? [rect.right - 1] : Array.from({ length: rect.right - rect.left }, (_, i) => rect.left + i));
export const filaDe = (rect) => rect.bottom - 1;

export class PanelTabla {
  constructor(prop) {
    this.prop = prop;
    /* Lo que el panel recuerda mientras dure el libro: de que lineas habla */
    this.ui = { region: 'tabla', tipo: 'todas' };
  }

  /* Las lineas se piden de la TABLA con el cursor en una celda y de las CELDAS ELEGIDAS cuando hay varias: se elige solo al pasar de una a otra, y se puede cambiar */
  ajustar(s) {
    const varias = s.celdasN > 1;
    if (this.ui.varias !== varias) { this.ui.varias = varias; this.ui.region = varias ? 'celdas' : 'tabla'; }
  }

  /* La tabla ya llena la hoja: «A la izquierda / Al centro» no tienen a donde mover nada (cambia la forma del panel: lleva `aria-disabled`) */
  llena(t) { const caja = this.caja(); return caja > 0 && anchosDeNodo(t.nodo).reduce((a, x) => a + x, 0) >= caja - 0.5; }

  clave(s) { this.ajustar(s); return `tabla:${s.celdas > 1 ? 'celdas' : 'celda'}:${+s.puedeUnir}${+s.puedeDividir}${+s.encabezado}${+s.unirEnEncabezado}${+this.llena(s.t)}:${this.ui.region}:${this.ui.tipo}`; }

  decir(t) { if (t) this.prop.mesa.decir(t); }

  /* Una orden del editor: un paso de Ctrl+Z, sin llevar el foco al texto, y dicha en voz alta */
  orden(nombre, fn) {
    const e = this.vivo.editor, tx = this.prop.tx, antes = e.state.doc;
    const ok = fn(e.chain().command(({ tr }) => { closeHistory(tr); return true; })).run();
    if (!ok) { this.decir(tx.tablaNoPudo.replace('{razon}', { unir: tx.tablaSinUnir, dividir: tx.tablaSinDividir }[nombre] || tx.tablaNoPudoGeneral)); return; }
    /* Si no cambio nada, quien la frenó (el tope, el encabezado…) ya dijo por que */
    if (e.state.doc.eq(antes)) return;
    const t = tablaEn(e.state), n = (clave, v) => tx[clave].replace('{n}', String(v));
    const mensaje = {
      filaArriba: () => n('tablaFilaAgregada', t.mapa.height), filaAbajo: () => n('tablaFilaAgregada', t.mapa.height),
      colIzq: () => n('tablaColumnaAgregada', t.mapa.width), colDer: () => n('tablaColumnaAgregada', t.mapa.width),
      quitarFila: () => (t ? n('tablaFilaQuitada', t.mapa.height) : tx.tablaBorrada), quitarColumna: () => (t ? n('tablaColumnaQuitada', t.mapa.width) : tx.tablaBorrada),
      unir: () => tx.tablaUnidas, dividir: () => tx.tablaDividida,
      encabezado: () => (t && hayEncabezado([{ content: Array.from({ length: t.nodo.child(0).childCount }, (_, i) => ({ type: t.nodo.child(0).child(i).type.name, attrs: t.nodo.child(0).child(i).attrs })) }]) ? tx.tablaEncabezadoSi : tx.tablaEncabezadoNo),
      borrar: () => tx.tablaBorrada
    }[nombre];
    if (mensaje) this.decir(mensaje());
  }

  /* Una transaccion hecha por OperacionesTabla (o nada) */
  aplicarTr(vivo, tr) { if (tr) vivo.editor.view.dispatch(closeHistory(tr)); }

  /* LO QUE EL PANEL ESCRIBE LO LEE EN EL MOMENTO. Si la forma del panel no cambia, Propiedades solo le pone los valores nuevos a los campos de
     antes (`igualar`): sus oyentes son los de la primera vez, y lo que hayan guardado de entonces (la columna, el color de la linea, el
     capitulo) ya no es cierto. Por eso cada oyente pide aqui el estado de ahora, y nunca lo trae de cuando se pinto. */
  fresco() {
    const e = this.vivo.editor, t = tablaEn(e.state), rect = t && rectElegido(e.state, t);
    return t && rect ? { e, t, rect } : null;
  }
  /* Lo que valen en comun las celdas elegidas (null si no es lo mismo en todas) */
  enComun(clave) {
    const f = this.fresco();
    if (!f) return null;
    const v = celdasEnRect(f.t, f.rect).map((c) => c.nodo.attrs[clave]);
    return v.length && v.every((x) => x === v[0]) ? v[0] : null;
  }
  /* La linea de ahora de lo que el panel esta mirando: { g, e, c } */
  lineaActual() {
    const f = this.fresco();
    return leerLado(f ? leerLinea(f.t, this.ui.region === 'celdas' ? f.rect : rectDeTabla(f.t), this.ui.tipo) : '');
  }
  /* Algo hecho sobre la tabla de ahora: `fn(f)` devuelve la transaccion */
  sobre(fn) {
    const f = this.fresco();
    if (f) this.aplicarTr(this.vivo, fn(f));
  }
  aplicarLinea(x) {
    this.sobre((f) => aplicarLinea(f.e.state, f.t, this.ui.region === 'celdas' ? f.rect : rectDeTabla(f.t), this.ui.tipo, x));
  }

  /* La caja del texto, de la configuracion del libro (mm, hacia abajo): leer el ancho del editor obligaria al navegador a medir toda la tabla con cada tecla */
  caja() { return cajaEnMm(this.prop.mesa.px.ancho); }
  /* Algo que cambia la tabla de ahora y se dice: `fn(f)` da la transaccion (o null: ya estaba asi) y `dicho(tabla)` lo que se anuncia */
  accionar(fn, dicho) {
    const f = this.fresco(), tx = this.prop.tx;
    if (!f) return;
    const tr = fn(f);
    if (!tr) { this.decir(tx.tablaYaAsi); return; }
    this.aplicarTr(this.vivo, tr);
    const t = tablaEn(this.vivo.editor.state);
    if (t) this.decir(dicho(t));
  }
  /* Los nombres de los campos «Columna» y «Fila» dicen de cual hablan; se piden con el estado de AHORA (el oyente del campo es el de la primera vez) */
  etiquetaAncho(t, rect) {
    const tx = this.prop.tx, cols = columnasDe(t, rect);
    return cols.length > 1 ? tx.tablaAnchoColsN.replace('{a}', String(cols[0] + 1)).replace('{b}', String(cols[cols.length - 1] + 1)) : tx.tablaAnchoColN.replace('{n}', String(cols[0] + 1));
  }
  etiquetaAlto(rect) { return this.prop.tx.tablaAltoFilaN.replace('{n}', String(filaDe(rect) + 1)); }
  /* El ancho escrito de las columnas elegidas: se queda tal cual y las demas ceden para que la tabla quepa en la hoja; solo se acota si ni asi cabe.
     Devuelve 'igual' si no cambio nada (el campo vuelve a lo guardado y se dice). */
  escribirAncho(n) {
    const tx = this.prop.tx, f = this.fresco();
    if (!f || this.ajuste(n, LIMITES.anchoMinMm, LIMITES.anchoMaxMm, this.etiquetaAncho(f.t, f.rect))) return undefined;
    const cols = columnasDe(f.t, f.rect), antes = anchosDeNodo(f.t.nodo), pidio = anchoColValido(n), tr = fijarAnchoColumnas(f.e.state, f.t, cols, n, this.caja());
    if (!tr) return 'igual';
    this.aplicarTr(this.vivo, tr);
    const ahora = anchosDeNodo(tablaEn(this.vivo.editor.state).nodo), partes = [];
    if (cols.length === 1 && ahora[cols[0]] < pidio - 0.05) partes.push(tx.tablaAjustadoMax.replace('{v}', comas(ahora[cols[0]])));
    if (ahora.some((w, i) => !cols.includes(i) && Math.abs(w - antes[i]) > 0.05)) partes.push(tx.tablaOtrasCeden);
    /* Lo acotado y lo que cedieron las demas, en UN solo aviso */
    this.decir(partes.join(' '));
    return undefined;
  }
  /* «Tabla»: lo que mide toda la tabla, escrito; las columnas se escalan en proporcion */
  escribirAnchoTabla(n) {
    const tx = this.prop.tx, f = this.fresco(), etiqueta = tx.tablaAnchoTabla;
    if (!f) return undefined;
    const cols = f.t.mapa.width, tope = Math.min(LIMITES.anchoMaxMm * cols, this.caja() || Infinity), acotado = n < LIMITES.anchoMinMm * cols || n > tope;
    if (this.ajuste(n, LIMITES.anchoMinMm * cols, tope, etiqueta)) return undefined;
    const tr = anchoDeTabla(f.e.state, f.t, n, this.caja());
    if (!tr) return 'igual';
    this.aplicarTr(this.vivo, tr);
    /* Si se acoto, ya se dijo a cuanto («Ajustado a … mm»): no se tapa con otro aviso */
    if (!acotado) this.decir(tx.tablaAnchoTotal.replace('{mm}', comas(Math.round(anchosDeNodo(tablaEn(this.vivo.editor.state).nodo).reduce((a, x) => a + x, 0) * 10) / 10)));
    return undefined;
  }
  /* Lo que pide el texto de una fila (mm): su alto sin el minimo que lleva puesto */
  naturalDeFila(f, fila) {
    const dom = f.e.view.nodeDOM(f.t.pos), tr = dom && dom.querySelectorAll ? dom.querySelectorAll('tr')[fila] : null;
    if (!tr) return 0;
    const z = dom.offsetWidth ? dom.getBoundingClientRect().width / dom.offsetWidth : 1, antes = tr.style.height;
    tr.style.height = '';
    const h = (tr.getBoundingClientRect().height / z) * MM_POR_PX;
    tr.style.height = antes;
    return h;
  }
  /* «Fila»: el alto minimo escrito. Mas bajo de lo que pide el texto no se puede: se dice (como al arrastrar) y la fila queda en «Auto». */
  escribirAlto(n) {
    const tx = this.prop.tx, f = this.fresco();
    if (!f || this.ajuste(n, 0, LIMITES.altoMaxMm, this.etiquetaAlto(f.rect))) return undefined;
    const fila = filaDe(f.rect), actual = f.t.nodo.child(fila).attrs.alto || 0, natural = this.naturalDeFila(f, fila), bajo = n > 0 && n < natural - 0.05;
    const quiero = bajo ? 0 : n > 0 ? Math.min(LIMITES.altoMaxMm, Math.round(n * 10) / 10) : 0;
    if (quiero === actual) { if (bajo) this.decir(tx.tablaMasBajoNo); return bajo ? undefined : 'igual'; }
    this.aplicarTr(this.vivo, fijarAltoFila(f.e.state, f.t, fila, quiero));
    this.decir(bajo ? tx.tablaMasBajoNo : '');
    return undefined;
  }
  /* El ajuste a lo escrito tiene su estado «ocupado» a la vista, y dos a la vez no */
  marcarOcupado(b) {
    const tx = this.prop.tx, span = b.querySelector('span');
    if (this.ajustando) { b.setAttribute('aria-busy', 'true'); b.setAttribute('aria-disabled', 'true'); if (span) span.textContent = tx.tablaMidiendo; } else { b.removeAttribute('aria-busy'); b.removeAttribute('aria-disabled'); if (span) span.textContent = b.dataset.corto || span.textContent; }
  }
  ocupado(si) {
    this.ajustando = si;
    /* `igualar` (Propiedades) no copia aria-busy ni aria-disabled: se ponen a mano en los botones que hay ahora */
    this.prop.caja.querySelectorAll('[data-ajuste]').forEach((b) => this.marcarOcupado(b));
  }
  ajustarAhora(columna) {
    if (this.ajustando) return;
    const e = this.vivo.editor, f = this.fresco(), tb = tablaEn(e.state), dom = tb && e.view.nodeDOM(tb.pos);
    if (!dom || !f) return;
    const mesa = this.prop.mesa, ganchos = { ocupado: (si) => this.ocupado(si) };
    const hecho = columna ? ajustarColumna(e.view, { tablaDom: dom, indice: columnasDe(f.t, f.rect).slice(-1)[0] }, mesa, ganchos) : ajustarTabla(e.view, dom, mesa, ganchos);
    hecho.catch(() => this.decir(this.prop.tx.tablaAjusteFallo));
  }

  /* Un numero que no es numero: el campo se marca y el foco vuelve a el, con el aviso */
  numeroMalo(etiqueta) {
    const i = this.prop.caja.querySelector(`input[aria-label="${etiqueta}"]`);
    if (i) { i.setAttribute('aria-invalid', 'true'); i.focus(); }
    this.decir(this.prop.tx.tablaNumeroMalo);
    return true;
  }
  /* Un numero que se acoto: se dice a cuanto quedo */
  ajuste(n, min, max, etiqueta) {
    const tx = this.prop.tx;
    if (!Number.isFinite(n)) return this.numeroMalo(etiqueta);
    if (n < min) this.decir(tx.tablaAjustadoMin.replace('{v}', comas(min)));
    else if (n > max) this.decir(tx.tablaAjustadoMax.replace('{v}', comas(max)));
    return false;
  }

  /* Un campo de medida con su nombre corto adentro (como en los demas paneles) pero de texto: los decimales van con coma («0,75 pt») y la
     unidad se ve. Lo escrito se lee con coma o con punto, con o sin la unidad. `vacio`: lo que dice el campo cuando vale 0 («Auto»). */
  medidaTexto(corto, etiqueta, valor, alCambiar, { unidad = '', vacio = '', ahora = null } = {}) {
    const l = crear('label', 'tal-medida tal-tabla-campo'), i = crear('input');
    const texto = (v) => (v > 0 || !vacio ? `${comas(Math.round(v * 100) / 100)}${unidad}` : '');
    i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off';
    i.value = texto(valor);
    if (vacio) i.placeholder = vacio;
    i.title = etiqueta;
    i.setAttribute('aria-label', etiqueta);
    i.addEventListener('change', () => {
      i.removeAttribute('aria-invalid');
      const t = i.value.replace(/\s*(mm|pt)\s*$/i, '').replace(',', '.').trim();
      /* Un cambio que no cambia nada: el campo vuelve a lo guardado y se dice */
      if (alCambiar(t === '' && vacio ? 0 : Number(t === '' ? NaN : t)) === 'igual') { i.value = texto(ahora ? ahora() : valor); this.decir(this.prop.tx.tablaYaAsi); }
    });
    l.append(crear('span', '', corto), i);
    return l;
  }

  /* Un boton de «Filas y columnas»: su texto corto a la vista (con su flecha) y su nombre entero para quien no lo ve («Agregar fila arriba») */
  boton(nombre, visible, nombreEntero, fn, { razon = '', icono: ic = '', titulo = '' } = {}) {
    const b = crear('button', 'tal-btn tal-tabla-boton');
    b.type = 'button';
    b.dataset.corto = visible;
    if (titulo) b.title = titulo;
    b.dataset.clave = `tabla:${nombre}`;
    if (ic) b.append(ic);
    b.append(crear('span', '', visible));
    b.setAttribute('aria-label', razon ? `${nombreEntero}. ${razon}` : nombreEntero);
    /* Lo que no se puede hacer no se apaga con `disabled` (el Tab se lo salta y nadie sabe por que): lleva `aria-disabled` y, al tocarlo, dice la razon */
    if (razon) b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', razon ? () => this.decir(razon) : fn);
    return b;
  }

  pintar(vivo) {
    this.vivo = vivo;
    const p = this.prop, tx = p.tx, l = p.lienzo, e = vivo.editor, s = estadoDeTabla(e.state);
    if (!s) return;
    const { t, rect } = s, ui = this.ui, orden = (nombre, fn) => () => this.orden(nombre, fn);
    /* La caja del texto, de la configuracion del libro: leer el ancho del editor obligaria al navegador a medir toda la tabla con cada tecla */
    const cajaMm = this.caja();
    l.append(crear('h2', '', tx.tabla));

    /* ---- Filas y columnas ---- */
    const razonUnir = s.unirEnEncabezado ? tx.tablaSinUnirEnc : s.puedeUnir ? '' : tx.tablaSinUnir;
    const agregar = crear('div', 'tal-tabla-acciones'), quitar = crear('div', 'tal-tabla-acciones'), celdas = crear('div', 'tal-tabla-acciones');
    const flecha = (d) => { const x = icono('ir'); x.firstChild.setAttribute('d', d); return x; };
    agregar.append(
      this.boton('filaArriba', tx.tablaFila, tx.filaArriba, orden('filaArriba', (c) => c.addRowBefore()), { icono: icono('subir') }),
      this.boton('filaAbajo', tx.tablaFila, tx.filaAbajo, orden('filaAbajo', (c) => c.addRowAfter()), { icono: icono('bajar') }),
      this.boton('colIzq', tx.tablaColumna, tx.colIzq, orden('colIzq', (c) => c.addColumnBefore()), { icono: flecha('M13 8H3M7 4 3 8l4 4') }),
      this.boton('colDer', tx.tablaColumna, tx.colDer, orden('colDer', (c) => c.addColumnAfter()), { icono: icono('ir') })
    );
    quitar.append(
      this.boton('quitarFila', tx.tablaFila, tx.quitarFila, orden('quitarFila', (c) => c.deleteRow())),
      this.boton('quitarColumna', tx.tablaColumna, tx.quitarColumna, orden('quitarColumna', (c) => c.deleteColumn()))
    );
    celdas.append(
      this.boton('unir', tx.tablaUnir, tx.unirCeldas, orden('unir', (c) => c.mergeCells()), { razon: razonUnir }),
      this.boton('dividir', tx.tablaDividir, tx.dividirCelda, orden('dividir', (c) => c.splitCell()), { razon: s.puedeDividir ? '' : tx.tablaSinDividir })
    );
    /* «Filas y columnas» nace abierto: es lo que mas se toca */
    p.abiertos = p.abiertos || {};
    if (p.abiertos[tx.tablaEstructura] === undefined) p.abiertos[tx.tablaEstructura] = true;
    /* El tope solo se dice cuando ya esta cerca (a 5 de 40) */
    const cerca = s.filas >= LIMITES.filas - 5 || s.columnas >= LIMITES.columnas - 5;
    l.append(p.pliegue(tx.tablaEstructura, [
      crear('p', 'tal-rotulo tal-tabla-rotulo', tx.tablaAgregar), agregar, crear('p', 'tal-rotulo tal-tabla-rotulo', tx.tablaQuitar), quitar, celdas,
      p.par(tx.filaEncabezado, s.encabezado, orden('encabezado', (c) => c.toggleHeaderRow()), 'checkbox'),
      ...(cerca ? [crear('p', 'tal-ayuda', tx.tablaLimite)] : [])
    ]));

    /* ---- Medidas ---- */
    const anchos = anchosDeNodo(t.nodo), total = Math.round(anchos.reduce((a, x) => a + x, 0) * 10) / 10, cols = columnasDe(t, rect), varias = cols.length > 1;
    const alto = t.nodo.child(filaDe(rect)).attrs.alto || 0, medidas = crear('div', 'tal-medidas tal-medidas--cuatro');
    /* Cada campo dice de que columna y de que fila habla («Ancho de la columna 2 (mm)») */
    const etAncho = this.etiquetaAncho(t, rect), etAlto = this.etiquetaAlto(rect), fresco = () => this.fresco();
    medidas.append(
      this.medidaTexto(tx.tablaAncho, etAncho, anchos[cols[0]], (n) => this.escribirAncho(n), { unidad: ' mm', ahora: () => { const f = fresco(); return f ? anchosDeNodo(f.t.nodo)[columnasDe(f.t, f.rect)[0]] : anchos[cols[0]]; } }),
      this.medidaTexto(tx.tablaAlto, etAlto, alto, (n) => this.escribirAlto(n), { vacio: tx.tablaAuto, unidad: ' mm', ahora: () => { const f = fresco(); return f ? f.t.nodo.child(filaDe(f.rect)).attrs.alto || 0 : alto; } }),
      this.medidaTexto(tx.tablaAire, tx.tablaRelleno, t.nodo.attrs.pad ?? LIMITES.padDefectoMm, (n) => {
        if (this.ajuste(n, 0, LIMITES.padMaxMm, tx.tablaRelleno)) return undefined;
        const f = fresco(), nuevo = Math.min(LIMITES.padMaxMm, Math.max(0, Math.round(n * 10) / 10));
        if (!f || (f.t.nodo.attrs.pad ?? LIMITES.padDefectoMm) === nuevo) return 'igual';
        this.sobre((g) => ponerEnTabla(g.e.state, g.t, { pad: nuevo }));
        return undefined;
      }, { unidad: ' mm', ahora: () => { const f = fresco(); return f ? f.t.nodo.attrs.pad ?? LIMITES.padDefectoMm : LIMITES.padDefectoMm; } }),
      this.medidaTexto(tx.tablaAnchoTablaCorto, tx.tablaAnchoTabla, total, (n) => this.escribirAnchoTabla(n), { unidad: ' mm', ahora: () => { const f = fresco(); return f ? Math.round(anchosDeNodo(f.t.nodo).reduce((a, x) => a + x, 0) * 10) / 10 : total; } })
    );
    /* Toda la tabla de un toque, de a tres: a lo ancho de la hoja, columnas iguales, a lo escrito. La palabra corta se ve; el nombre entero es del boton. */
    const toda = crear('div', 'tal-tabla-acciones tal-tabla-acciones--tres'), suma = (tb) => Math.round(anchosDeNodo(tb.nodo).reduce((x, y) => x + y, 0) * 10) / 10;
    const alContenido = this.boton('ajustar', tx.tablaAjustarCorto, tx.tablaAjustar, () => this.ajustarAhora(false), { icono: flecha('M2 3v10M14 3v10M2 8h4M14 8h-4M4.5 6 6 8l-1.5 2M11.5 6 10 8l1.5 2'), titulo: tx.tablaAjustar });
    alContenido.dataset.ajuste = '';
    toda.append(
      this.boton('alAncho', tx.tablaAlAnchoCorto, tx.tablaAlAncho, () => this.accionar((f) => alAnchoDeLaHoja(f.e.state, f.t, this.caja()), (tb) => tx.tablaAlAnchoDicho.replace('{mm}', comas(suma(tb)))), { icono: flecha('M2 3v10M14 3v10M5 8h6M7 6 5 8l2 2M9 6l2 2-2 2'), titulo: tx.tablaAlAncho }),
      this.boton('iguales', tx.tablaIgualesCorto, tx.tablaIguales, () => this.accionar((f) => columnasIguales(f.e.state, f.t, this.caja()), (tb) => tx.tablaIgualesDicho.replace('{mm}', comas(anchosDeNodo(tb.nodo)[0]))), { icono: flecha('M2 3h12v10H2zM6 3v10M10 3v10'), titulo: tx.tablaIguales }),
      alContenido
    );
    /* Lo mismo que el doble clic en el borde de una columna, para quien va con el teclado o con el dedo */
    const estaCol = this.boton('estaColumna', tx.tablaEstaColumna, tx.tablaEstaColumnaNombre, () => this.ajustarAhora(true), { icono: flecha('M2 3v10M14 3v10M2 8h4M14 8h-4M4.5 6 6 8l-1.5 2M11.5 6 10 8l1.5 2') });
    estaCol.dataset.ajuste = '';
    estaCol.classList.add('tal-tabla-boton--ancho');
    if (this.ajustando) { this.marcarOcupado(alContenido); this.marcarOcupado(estaCol); }
    /* Una tabla mas angosta que la hoja: a la izquierda (como siempre) o al centro. Si ya llena la hoja no hay a donde moverla: se dice por que. */
    const llena = this.llena(t);
    const pos = (k, dicho) => () => this.accionar((f) => ((f.t.nodo.attrs.alinear || '') === k ? null : ponerEnTabla(f.e.state, f.t, { alinear: k })), () => tx[dicho]);
    const posicion = p.segmento([['', tx.tablaPosIzq], ['centro', tx.tablaPosCentro]], t.nodo.attrs.alinear || '', (k) => (llena ? this.decir(tx.tablaPosLlena) : pos(k, k ? 'tablaPosCentroDicho' : 'tablaPosIzqDicho')()), tx.tablaPosGrupo);
    if (llena) posicion.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-label', `${b.textContent}. ${tx.tablaPosLlena}`); });
    /* El ancho solo se avisa cuando la tabla pasa de la caja del texto y se achica (una tabla de antes: la primera medida que se cambia la deja como se ve); y se dice una vez */
    const notas = [];
    if (total > cajaMm + 0.5) {
      const mas = tx.tablaMasAncha.replace('{mm}', comas(cajaMm)), aviso = crear('p', 'tal-ayuda tal-ayuda--aviso tal-tabla-nota', mas);
      notas.push(aviso);
      if (this.avisadoPos !== t.pos) { this.avisadoPos = t.pos; this.decir(`${tx.tablaAnchoTotal.replace('{mm}', comas(total))} ${mas}`); }
    } else this.avisadoPos = null;
    l.append(p.pliegue(tx.tablaMedidas, [medidas, toda, estaCol, crear('p', 'tal-rotulo tal-tabla-rotulo', tx.tablaPosEn), posicion, crear('p', 'tal-ayuda tal-tabla-nota tal-tabla-nota--aparte', tx.tablaMedidasAyuda), ...notas]));

    /* ---- Celda ---- */
    const alinear = this.enComun('alinear') ?? '', valign = this.enComun('valign') ?? 'arriba', fondo = this.enComun('fondo') ?? '';
    const sobreCeldas = (attrs) => this.sobre((f) => ponerEnCeldas(f.e.state, f.t, f.rect, attrs));
    /* El fondo contra la letra de la celda (4,5:1, como el resto del Taller): si se distinguen poco, se dice (y se oye) */
    const contrasteAviso = crear('p', 'tal-ayuda tal-ayuda--aviso');
    contrasteAviso.setAttribute('role', 'status');
    if (/^#[0-9a-f]{6}$/.test(fondo)) {
      const primera = celdasEnRect(t, rect)[0], dom = primera && e.view.nodeDOM(t.inicio + primera.rel), m = dom && /^rgba?\((\d+), (\d+), (\d+)/.exec(getComputedStyle(dom).color);
      if (m) {
        const letra = `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')}`, c = contraste(fondo, letra);
        if (c < 4.5) contrasteAviso.textContent = tx.tablaContraste.replace('{v}', comas(Math.round(c * 10) / 10));
      }
    }
    l.append(p.pliegue(tx.tablaCelda, [
      crear('p', 'tal-ayuda tal-tabla-cuantas', s.celdasN > 1 ? tx.tablaCeldas.replace('{n}', String(s.celdasN)) : tx.tablaCeldaUna),
      p.segmento([['izquierda', tx.alinear.izquierda, 'izquierda'], ['centro', tx.alinear.centro, 'centro'], ['derecha', tx.alinear.derecha, 'derecha'], ['justificado', tx.alinear.justificado, 'justificado']], alinear, (k) => sobreCeldas({ alinear: (this.enComun('alinear') ?? '') === k ? '' : k }), tx.tablaGrupoAlinear),
      crear('p', 'tal-rotulo tal-tabla-rotulo', tx.tablaVertical),
      p.segmento([['arriba', tx.tablaArriba], ['centro', tx.tablaCentro], ['abajo', tx.tablaAbajo]], valign, (k) => sobreCeldas({ valign: k }), tx.tablaGrupoVertical),
      p.color(tx.tablaFondo, fondo, (c) => sobreCeldas({ fondo: c }), tx.tablaSinFondo),
      contrasteAviso
    ]));

    /* ---- Lineas ---- */
    const actual = this.lineaActual(), forma = { s: 'solid', d: 'dashed', p: 'dotted' };
    const cambiarUi = (k, v) => { this.ui[k] = v; p.deTabla(this.vivo); };
    const estilo = ['s', 'd', 'p', 'n'].find((k) => (k === 'n' ? actual.e === 'none' : actual.e === forma[k])) || 's';
    const cambiaEstilo = (k) => { const a = this.lineaActual(); this.aplicarLinea(k === 'n' ? 'n' : escribirLado({ g: a.g || 0.75, e: forma[k], c: a.c })); };
    const cambiaGrosor = (n) => {
      if (!Number.isFinite(n)) { this.numeroMalo(tx.tablaGrosor); return; }
      const a = this.lineaActual(), nuevo = escribirLado({ g: n, e: a.e === 'none' ? 'solid' : a.e, c: a.c });
      /* El grosor se redondea a pasos de 0,75 pt: se dice a cuanto quedo */
      const quedo = leerLado(nuevo).g;
      if (n > 0 && quedo !== n) this.decir(tx.tablaGrosorAjustado.replace('{v}', comas(quedo)));
      this.aplicarLinea(n > 0 ? nuevo : 'n');
    };
    /* Una sola eleccion de ocho iconos (como los bordes de Word); cada uno dice lo mismo que su nombre: «Contorno», «Líneas de adentro, horizontales»… */
    const iconos = crear('div', 'tal-seg tal-seg--lineas');
    iconos.setAttribute('role', 'group');
    iconos.setAttribute('aria-label', tx.tablaGrupoQueLineas);
    for (const k of TIPOS_LINEA) {
      const b = crear('button', 'tal-seg__op');
      b.type = 'button';
      b.title = tx.tablaLineaNombres[k];
      b.setAttribute('aria-label', tx.tablaLineaNombres[k]);
      b.setAttribute('aria-pressed', String(ui.tipo === k));
      b.dataset.clave = `tabla:linea:${k}`;
      b.append(iconoLinea(k));
      b.addEventListener('click', () => cambiarUi('tipo', k));
      iconos.append(b);
    }
    const donde = p.segmento([['tabla', tx.tablaAmbitos.tabla], ['celdas', tx.tablaAmbitos.celdas]], ui.region, (x) => cambiarUi('region', x), tx.tablaGrupoLineasDe);
    donde.classList.add('tal-tabla-region');
    l.append(p.pliegue(tx.tablaLineas, [
      crear('p', 'tal-rotulo tal-tabla-rotulo', tx.tablaAmbito), donde,
      crear('p', 'tal-rotulo tal-tabla-rotulo', tx.tablaGrupoQueLineas), iconos,
      this.medidaTexto(tx.tablaGrosorCorto, tx.tablaGrosor, actual.g || 0, cambiaGrosor, { unidad: ' pt' }),
      p.lista(tx.tablaEstilo, ['s', 'd', 'p', 'n'].map((k) => [k, tx.tablaEstilos[k]]), estilo, cambiaEstilo, 'tabla:estilo'),
      p.color(tx.tablaColorLinea, actual.c, (c) => this.aplicarLinea(escribirLado({ ...this.lineaActual(), c })), tx.tablaColorLineaAuto),
      crear('p', 'tal-ayuda', tx.tablaGrosorAyuda)
    ]));

    /* ---- Imagen y boton ---- */
    const insertar = crear('div', 'tal-tabla-acciones');
    insertar.append(this.boton('imagen', tx.tablaImagenCorto, tx.tablaImagen, () => p.mesa.pedirImagen()), this.boton('boton', tx.tablaBotonCorto, tx.tablaBoton, () => p.mesa.insertar('boton')));
    l.append(p.pliegue(tx.tablaImagenBoton, [insertar, crear('p', 'tal-ayuda', tx.tablaImagenAyuda)]));

    /* ---- Para quien no la ve, y al final, a la derecha, borrar la tabla (como en los paneles de la imagen, el boton y el pasaje) ---- */
    l.append(p.par(tx.tablaQueMuestra, t.nodo.attrs.descripcion || '', (v) => this.sobre((f) => ponerEnTabla(f.e.state, f.t, { descripcion: v })), 'text', LIMITES.descripcionMax));
    const fin = crear('div', 'tal-junto');
    fin.append(p.armado('eliminar', tx.borrarTabla, tx.borrarTablaSeguro, orden('borrar', (c) => c.deleteTable())));
    l.append(fin);
  }
}
