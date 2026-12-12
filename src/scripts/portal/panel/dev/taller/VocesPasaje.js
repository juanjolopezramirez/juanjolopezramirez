/* «¿QUIÉN HABLA?» EN EL PANEL DE UN PASAJE BIBLICO: la zarza, la cruz y la paloma bajo el campo de su texto. Se eligen unas palabras ahi
   mismo y se toca quien las dice; otro toque las quita. Es lo mismo de la burbuja del texto (Burbuja.js), que a un pasaje no llega: su
   texto es una sola pieza. Las cuentas son de contenido/taller/vocesPasaje.js; la hoja se repinta sola al cambiar el dato. */
import { VOCES_A_MANO } from '../../../../contenido/taller/voces.js';
import { alternarEnPasaje, limpiarPasaje, moverVoces, ponerVoces, posicionLimpia, tramosPegados, trozosDePasaje, vozDeTramo } from '../../../../contenido/taller/vocesPasaje.js';
import { datos, esHebreo, jesusDePasaje } from '../../../../contenido/taller/tipos/pasaje.js';
import { iconoDeVoz } from './Burbuja.js';

const guardables = (voces) => (voces.length ? voces : null);

/* Un texto copiado de la hoja o de otro pasaje trae sus voces (<span class="dios | jesus | espiritu">): sus pedazos en orden, o null si nadie
   habla. El HTML se lee en un documento aparte, sin correr ni cargar nada, y de el solo salen letras. */
const CLASES = VOCES_A_MANO.map((q) => `.${q.marca}`).join();
function vocesDelHtml(html) {
  if (!html || html.length > 400000) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html'), paseo = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), trozos = [];
  while (paseo.nextNode()) {
    const t = limpio(paseo.currentNode.data), quien = paseo.currentNode.parentElement.closest(CLASES);
    if (t.trim()) trozos.push({ t, letra: quien ? VOCES_A_MANO.find((q) => quien.classList.contains(q.marca)).letra : '' });
  }
  return trozos.some((x) => x.letra) ? trozos : null;
}
const limpio = (t) => t.replace(/\r\n?/g, '\n');

/* Lo elegido en el campo, como HTML con sus voces: pegado en la hoja o en otro pasaje conserva quien habla */
function htmlDe(trozos) {
  const caja = document.createElement('div');
  let p = caja.appendChild(document.createElement('p'));
  /* El sello de lo copiado en el propio editor: sin el, pegado.js lo trataria como algo de afuera y le quitaria las clases */
  p.setAttribute('data-pm-slice', '1 1 []');
  for (const { t, voz } of trozos) {
    t.split('\n').forEach((renglon, i) => {
      if (i) p = caja.appendChild(document.createElement('p'));
      if (!renglon) return;
      const s = voz ? document.createElement('span') : null;
      if (s) { s.className = VOCES_A_MANO.find((q) => q.letra === voz).marca; s.textContent = renglon; }
      p.append(s || renglon);
    });
  }
  return new XMLSerializer().serializeToString(caja);
}

/* `v`: la vista del pasaje; `campo`: el textarea de su texto; `idioma()`: el del libro; `alCambiar`: el panel se repasa.
   Da { caja, escrito }: `escrito()` es lo que hay en el campo con sus voces, para guardarlo. */
export function vocesDelPasaje(v, campo, { tx, idioma, alDecir, alCambiar }) {
  const caja = document.createElement('div'), fila = document.createElement('div'), rotulo = document.createElement('p'), ayuda = document.createElement('p');
  caja.className = 'tal-voces';
  rotulo.className = 'tal-rotulo';
  rotulo.textContent = tx.bbVoces;
  fila.className = 'tal-voces__fila';
  fila.setAttribute('role', 'group');
  fila.setAttribute('aria-label', tx.bbVoces);
  ayuda.className = 'tal-ayuda';
  ayuda.textContent = tx.pasajeVocesAyuda;

  /* Las voces siguen al texto TECLA A TECLA (`vivo`): comparar solo al salir del campo perdia lo que queda entre dos correcciones. Vale mientras
     lo guardado sea lo mismo: con otro dato en la hoja (marcar, Ctrl+Z) se vuelve a partir de ahi. */
  let vivo = null;
  const alDia = () => {
    const attrs = v.node.attrs, a = datos(null, attrs), texto = limpiarPasaje(campo.value);
    if (!vivo || vivo.attrs !== attrs) vivo = { attrs, texto: a.texto, vistos: new Map([[a.texto, a.voces || []]]) };
    /* Un texto por el que ya se paso (Ctrl+Z en el campo) trae las voces que tenia */
    let voces = vivo.vistos.get(texto) || moverVoces(vivo.vistos.get(vivo.texto), vivo.texto, texto);
    /* Se borro todo y se volvio a escribir o a pegar: las mismas palabras, con su color */
    if (!voces.length && a.voces) voces = moverVoces(a.voces, a.texto, texto);
    vivo.texto = texto;
    vivo.vistos.set(texto, voces);
    return { a, texto, voces };
  };
  campo.addEventListener('input', alDia);
  const leer = () => {
    const { a, texto, voces } = alDia();
    return {
      texto, voces, rojo: esHebreo(texto) ? null : jesusDePasaje({ ...a, texto }, idioma()),
      desde: posicionLimpia(campo.value, campo.selectionStart), hasta: posicionLimpia(campo.value, campo.selectionEnd)
    };
  };
  const pintar = () => {
    const x = leer(), voz = x.desde < x.hasta ? vozDeTramo(x.texto, x.voces, x.rojo, x.desde, x.hasta) : '';
    for (const b of botones) b.setAttribute('aria-pressed', String(b.dataset.letra === voz));
  };
  const alternar = ({ marca, letra }) => {
    const x = leer();
    if (x.desde >= x.hasta || !/\S/.test(x.texto.slice(x.desde, x.hasta))) { alDecir(tx.pasajeVocesElige); campo.focus(); return; }
    const estaba = vozDeTramo(x.texto, x.voces, x.rojo, x.desde, x.hasta) === letra;
    delete campo.dataset.escribiendo;
    /* Su propio paso de Ctrl+Z */
    v.updateAttributes({ texto: x.texto, voces: guardables(alternarEnPasaje(x.texto, x.voces, x.rojo, x.desde, x.hasta, letra)) }, true);
    alCambiar();
    /* Lo elegido sigue elegido: se puede volver a tocar para quitarlo */
    if (campo.value !== x.texto) campo.value = x.texto;
    campo.setSelectionRange(x.desde, x.hasta);
    pintar();
    setTimeout(pintar, 0);      // con el raton, el panel se repasa al soltar el boton (Propiedades.rehacer)
    alDecir((estaba ? tx.bbVozQuitada : tx.bbVozPuesta).replace('{voz}', tx.palabrasDe[marca]));
  };
  const botones = VOCES_A_MANO.map((q) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tal-burbuja__b tal-burbuja__voz';
    b.dataset.voz = q.marca;
    b.dataset.letra = q.letra;
    b.append(iconoDeVoz(q.letra));
    b.setAttribute('aria-label', tx.palabrasDe[q.marca]);
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-keyshortcuts', `Alt+Shift+${q.letra.toUpperCase()}`);
    b.title = `${tx.palabrasDe[q.marca]} (Alt+Mayús+${q.letra.toUpperCase()})`;
    /* El clic no le quita al campo lo elegido */
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => alternar(q));
    return b;
  });
  campo.addEventListener('paste', (e) => {
    const trozos = e.clipboardData && vocesDelHtml(e.clipboardData.getData('text/html')), plano = trozos && limpio(e.clipboardData.getData('text/plain'));
    if (!plano) return;
    e.preventDefault();
    const desde = campo.selectionStart;
    /* Como una tecla: respeta el tope del campo y su propio Ctrl+Z */
    document.execCommand('insertText', false, plano);
    const entro = campo.value.slice(desde, campo.selectionEnd), { texto, voces } = alDia();
    const tramos = tramosPegados(entro, trozos).map(([a, b, l]) => [posicionLimpia(campo.value, desde + a), posicionLimpia(campo.value, desde + b), l]);
    delete campo.dataset.escribiendo;
    v.updateAttributes({ texto: campo.value, voces: guardables(ponerVoces(voces, tramos, texto)) }, true);
    alCambiar();
  });
  for (const t of ['copy', 'cut']) campo.addEventListener(t, (e) => {
    const x = leer(), crudo = campo.value.slice(campo.selectionStart, campo.selectionEnd);
    if (!e.clipboardData || x.desde >= x.hasta) return;
    let i = 0;
    const trozos = trozosDePasaje(x.texto, x.voces, x.rojo).map((q) => { const a = Math.max(0, x.desde - i), b = x.hasta - i; i += q.t.length; return { voz: q.voz, t: b > 0 ? q.t.slice(a, b) : '' }; }).filter((q) => q.t);
    if (!trozos.some((q) => q.voz)) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', crudo);
    e.clipboardData.setData('text/html', htmlDe(trozos));
    if (t === 'cut') document.execCommand('delete');
  });
  for (const t of ['select', 'keyup', 'pointerup', 'focus']) campo.addEventListener(t, () => setTimeout(pintar, 0));
  campo.addEventListener('keydown', (e) => {
    const q = e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && VOCES_A_MANO.find((x) => e.code === `Key${x.letra.toUpperCase()}`);
    if (q) { e.preventDefault(); alternar(q); }
  });
  fila.append(...botones);
  caja.append(rotulo, fila, ayuda);
  return { caja, escrito: () => ({ texto: campo.value, voces: guardables(alDia().voces) }) };
}
