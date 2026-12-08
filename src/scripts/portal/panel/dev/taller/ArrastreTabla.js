/* ARRASTRAR EL BORDE DE UNA COLUMNA O DE UNA FILA en la mesa, como en Google Docs. Un plugin del editor:

   · Con el puntero a 6 px (de pantalla, a cualquier zoom) de un borde de celda el cursor cambia a «col-resize» o «row-resize». Cerca de una
     esquina manda el borde mas cercano. Las tiras visibles que se agarran con mas comodidad (TiradoresTabla.js) piden el mismo arrastre.
   · Al apretar y arrastrar se ve la medida nueva en el momento (solo la vista: el documento no se toca), y al soltar se escribe UNA transaccion
     (un solo Ctrl+Z) por las mismas ordenes del panel (OperacionesTabla.js): lo que se arrastra y lo que se escribe en un numero dan lo mismo.
     Se dice en voz alta al soltar («Columna 2: 46,6 mm.»).
   · EL BORDE DE ADENTRO de una columna reparte con la vecina (lo que gana una lo pierde la otra: la tabla no cambia de ancho); EL BORDE DE
     AFUERA (el derecho de la ultima columna) cambia solo la ultima y agranda o achica la tabla, hasta la caja del texto; la ESQUINA de abajo a la
     derecha agranda o achica toda la tabla, con todas las columnas en proporcion. Lo guardado suma siempre lo que cabe: lo que dice el panel
     es lo que se dibuja (tipos/tabla.js: anchosQueCaben, moverBorde).
   · La mesa se acerca y se aleja con `transform: scale`: los pixeles de la pantalla se pasan a los de la hoja con la escala de la propia celda.
   · Una columna va de 4 a 400 mm y una fila de 0 a 400 mm. El alto de una fila es un minimo: nunca corta el texto, y cuando se arrastra mas
     abajo de lo que pide su texto se dice («Más bajo no: lo pide el texto.») y la fila queda del alto de su texto (Auto).

   Con el teclado: los mismos numeros en el panel de la derecha. */
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { LIMITES, anchosDeNodo, cajaEnMm, escalarAnchos, moverBorde } from '../../../../contenido/taller/tipos/tabla.js';
import { anchosDibujados, fijarAltoFila, fijarAnchos, tablaEn } from './OperacionesTabla.js';
import { pintarTabla } from './VistaTabla.js';

/* Los px de pantalla que se aceptan alrededor de un borde: fijos, sin importar el zoom (antes se achicaban con el) */
export const TOLERANCIA_PX = 6;
const MM_POR_PX = 25.4 / 96;
const CELDA = 'td, th';
const comas = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

/* La celda del editor que contiene a `el`: { tabla (como OperacionesTabla.tablaEn), rect } */
export function celdaDeDom(view, el) {
  const celda = el && el.closest ? el.closest(CELDA) : null;
  if (!celda || !view.dom.contains(celda)) return null;
  let pos;
  try { pos = view.posAtDOM(celda, 0); } catch (e) { return null; }
  const $p = view.state.doc.resolve(pos);
  let celdaProfundidad = -1;
  for (let d = $p.depth; d > 0; d--) {
    const n = $p.node(d).type.name;
    if (n === 'tableCell' || n === 'tableHeader') { celdaProfundidad = d; break; }
  }
  if (celdaProfundidad < 0) return null;
  const t = tablaEn({ selection: { $from: $p } });
  if (!t) return null;
  return { dom: celda, t, rect: t.mapa.findCell($p.before(celdaProfundidad) - t.inicio) };
}

/* La escala de la mesa en la que vive `el` (1 = tamaño de la hoja) */
export const escalaDe = (el) => (el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1);

/* ¿Cerca de que borde esta el puntero? { tipo: 'col' | 'fila', indice } (la columna o la fila que se mide) o null.
   `tol` son px de PANTALLA: la zona no se achica cuando la mesa se aleja. */
export function bordeCerca(c, x, y, tol = TOLERANCIA_PX) {
  const r = c.dom.getBoundingClientRect(), t = tol;
  const cand = [];
  const dDer = Math.abs(x - r.right), dIzq = Math.abs(x - r.left), dAba = Math.abs(y - r.bottom), dArr = Math.abs(y - r.top);
  if (dDer <= t) cand.push({ tipo: 'col', indice: c.rect.right - 1, d: dDer });
  if (dIzq <= t && c.rect.left > 0) cand.push({ tipo: 'col', indice: c.rect.left - 1, d: dIzq });
  if (dAba <= t) cand.push({ tipo: 'fila', indice: c.rect.bottom - 1, d: dAba });
  if (dArr <= t && c.rect.top > 0) cand.push({ tipo: 'fila', indice: c.rect.top - 1, d: dArr });
  cand.sort((a, b) => a.d - b.d);
  return cand[0] || null;
}

let activo = null;
export const hayArrastre = () => !!activo;
/* La caja del texto del editor, en mm (la de la hoja: el ancho del editor no cambia con el zoom) */
export const cajaDe = (view) => cajaEnMm(view.dom.offsetWidth);

/* Empieza el arrastre de `o` = { tipo: 'col' | 'fila' | 'esquina', indice, tablaDom, t } desde el evento `e` (de un pointerdown).
   `ganchos`: { alMover(info), alSoltar() } para la guia en vivo; `mesa`: para decir lo que quedo. Devuelve si empezo. */
export function empezarArrastre(view, o, e, { mesa = null, ganchos = null } = {}) {
  if (activo || !view.editable) return false;
  const { tablaDom, t } = o, z = escalaDe(tablaDom), tx = (mesa && mesa.tx) || {}, caja = cajaDe(view);
  const decir = (texto) => { if (texto && mesa && mesa.decir) mesa.decir(texto); };
  const a = { tipo: o.tipo, indice: o.indice, x0: e.clientX, y0: e.clientY, z, tablaDom, t, valor: null, movido: false, avisado: false, pid: e.pointerId };
  if (a.tipo === 'fila') {
    const tr = tablaDom.querySelectorAll('tr')[a.indice];
    if (!tr) return false;
    a.tr = tr; a.estiloAntes = tr.style.height;
    a.inicio = tr.getBoundingClientRect().height / z * MM_POR_PX;
    /* Lo que pide su texto: el alto de la fila sin su minimo */
    tr.style.height = '';
    a.natural = tr.getBoundingClientRect().height / z * MM_POR_PX;
    tr.style.height = a.estiloAntes;
  } else {
    /* La tabla puede estar achicada para caber en la hoja (una vieja): se parte de lo que se VE, que es lo que se guarda al soltar */
    a.anchos0 = anchosDibujados(t, caja);
    const total = a.total0 = a.anchos0.reduce((s, x) => s + x, 0), ancho = tablaDom.getBoundingClientRect().width / z;
    a.k = ancho > 0 && total > 0 ? total / ancho : MM_POR_PX;
    /* Una tabla CENTRADA mas angosta que la hoja crece por los dos lados: su borde derecho avanzaria la mitad de lo que avanza el mouse */
    if ((a.tipo === 'esquina' || (a.tipo === 'col' && a.indice === a.anchos0.length - 1)) && tablaDom.classList.contains('tabla--centro')) a.k *= 2;
    a.anchos = a.anchos0;
  }
  activo = a;
  tablaDom.style.touchAction = 'none';
  document.body.classList.add('tal-arrastrando-tabla');
  document.body.dataset.tablaBorde = a.tipo === 'fila' ? 'fila' : a.tipo === 'esquina' ? 'esquina' : 'col';
  const info = () => ({ tipo: a.tipo, indice: a.indice, valor: a.valor, anchos: a.anchos, minimo: !!a.pideMenos, natural: a.natural, movido: a.movido });
  const mover = (ev) => {
    if (activo !== a || (a.pid !== undefined && ev.pointerId !== undefined && ev.pointerId !== a.pid)) return;
    if (Math.abs(ev.clientX - a.x0) + Math.abs(ev.clientY - a.y0) > 2) a.movido = true;
    if (a.tipo === 'fila') {
      const pide = a.inicio + ((ev.clientY - a.y0) / a.z) * MM_POR_PX, mm = Math.min(LIMITES.altoMaxMm, Math.max(0, pide));
      /* Mas abajo de lo que pide el texto no se puede: se dice una vez y la fila queda en «Auto» */
      a.pideMenos = pide < a.natural - 0.05;
      /* Se dice una sola vez por arrastre (cruzar la linea de un lado a otro no lo repite) */
      if (a.pideMenos && !a.avisado) { a.avisado = true; decir(tx.tablaMasBajoNo); }
      a.valor = a.pideMenos ? 0 : Math.round(mm * 10) / 10;
      a.tr.style.height = a.valor ? `${a.valor}mm` : '';
    } else {
      const delta = ((ev.clientX - a.x0) / a.z) * a.k;
      a.anchos = a.tipo === 'col' ? moverBorde(a.anchos0, a.indice, delta, caja) : escalarAnchos(a.anchos0, a.total0 + delta, caja);
      a.valor = a.tipo === 'col' ? a.anchos[a.indice] : Math.round(a.anchos.reduce((s, x) => s + x, 0) * 10) / 10;
      pintarTabla(a.tablaDom, a.anchos, a.t.nodo.attrs);
    }
    if (ganchos && ganchos.alMover) ganchos.alMover(info());
  };
  /* Escape cancela: la tabla vuelve a lo que era */
  const tecla = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); decir(tx.cancelado); terminar({ type: 'pointercancel' }); } };
  const terminar = (ev) => {
    /* Otro dedo u otro puntero que suelta no termina este arrastre */
    if (ev.pointerId !== undefined && a.pid !== undefined && ev.pointerId !== a.pid) return;
    window.removeEventListener('keydown', tecla, true);
    window.removeEventListener('pointermove', mover);
    window.removeEventListener('pointerup', terminar);
    window.removeEventListener('pointercancel', terminar);
    document.body.classList.remove('tal-arrastrando-tabla');
    delete document.body.dataset.tablaBorde;
    const hecho = activo === a ? a : null;
    activo = null;
    delete view.dom.dataset.tablaBorde;
    if (!hecho) return;
    /* Lo que se vio durante el arrastre se deshace: lo que queda lo dibuja el documento */
    hecho.tablaDom.style.touchAction = '';
    pintarTabla(hecho.tablaDom, anchosDeNodo(hecho.t.nodo), hecho.t.nodo.attrs);
    if (hecho.tr) hecho.tr.style.height = hecho.estiloAntes;
    const cancelado = ev.type === 'pointercancel';
    if (ganchos && ganchos.alSoltar) ganchos.alSoltar({ cancelado, ...info() });
    if (cancelado || hecho.valor === null || !hecho.movido) return;
    /* La tabla puede haber cambiado entre tanto (otro usuario no: pero si un guardado): se vuelve a buscar donde esta */
    const estado = view.state, t2 = tablaEn({ selection: { $from: estado.doc.resolve(Math.min(hecho.t.inicio + 1, estado.doc.content.size)) } });
    if (!t2) return;
    /* Una fila que ya estaba en «Auto» y vuelve a «Auto» no es un cambio: no hay paso de Ctrl+Z que gastar */
    if (hecho.tipo === 'fila' && (t2.nodo.child(hecho.indice).attrs.alto || 0) === hecho.valor) { if (!hecho.valor) decir((tx.tablaMideFilaAuto || '').replace('{n}', String(hecho.indice + 1))); return; }
    const tr = hecho.tipo === 'fila' ? fijarAltoFila(estado, t2, hecho.indice, hecho.valor) : fijarAnchos(estado, t2, hecho.anchos);
    if (tr) view.dispatch(closeHistory(tr));
    if (hecho.tipo === 'fila') decir(hecho.valor ? (tx.tablaMideFila || '').replace('{n}', String(hecho.indice + 1)).replace('{mm}', comas(hecho.valor)) : (tx.tablaMideFilaAuto || '').replace('{n}', String(hecho.indice + 1)));
    else if (hecho.tipo === 'col') decir((tx.tablaMideCol || '').replace('{n}', String(hecho.indice + 1)).replace('{mm}', comas(hecho.valor)));
    else decir((tx.tablaAnchoTotal || '').replace('{mm}', comas(hecho.valor)));
  };
  window.addEventListener('keydown', tecla, true);
  window.addEventListener('pointermove', mover);
  window.addEventListener('pointerup', terminar);
  window.addEventListener('pointercancel', terminar);
  return true;
}
export const arrastreDeTabla = (opciones = {}) => {
  const mesa = opciones.mesa || null;
  const limpiarPuntero = (view) => { delete view.dom.dataset.tablaBorde; };

  const alMover = (view, e) => {
    if (activo || !view.editable) return false;
    const c = celdaDeDom(view, e.target);
    const b = c ? bordeCerca(c, e.clientX, e.clientY) : null;
    if (b) view.dom.dataset.tablaBorde = b.tipo; else limpiarPuntero(view);
    return false;
  };

  const empezar = (view, e) => {
    /* Con un dedo se arrastra la tira visible (20 px, TiradoresTabla.js): aqui un dedo sobre un borde solo desplaza la hoja */
    if (e.button !== 0 || !view.editable || activo || e.pointerType === 'touch') return false;
    const c = celdaDeDom(view, e.target);
    const b = c ? bordeCerca(c, e.clientX, e.clientY) : null;
    if (!b) return false;
    e.preventDefault();
    return empezarArrastre(view, { tipo: b.tipo, indice: b.indice, tablaDom: c.dom.closest('table'), t: c.t }, e, { mesa });
  };

  return new Plugin({
    key: new PluginKey('tablaArrastre'),
    props: {
      handleDOMEvents: {
        pointermove: alMover,
        pointerleave: (view) => { if (!activo) limpiarPuntero(view); return false; },
        pointerdown: empezar,
        /* Doble clic en el borde de una columna: se ajusta a lo escrito (AjusteTabla.js) */
        dblclick: (view, e) => {
          if (!opciones.alDobleClic || !view.editable) return false;
          const c = celdaDeDom(view, e.target), b = c ? bordeCerca(c, e.clientX, e.clientY) : null;
          if (!b || b.tipo !== 'col') return false;
          e.preventDefault();
          opciones.alDobleClic(view, { tablaDom: c.dom.closest('table'), t: c.t, indice: b.indice });
          return true;
        },
        /* Que el borde no empiece una seleccion de celdas ni mueva el cursor: lo pide el propio pointerdown */
        mousedown: (view, e) => { const c = celdaDeDom(view, e.target); return !!(c && e.pointerType !== 'touch' && bordeCerca(c, e.clientX, e.clientY)); }
      }
    }
  });
};
