/* «¿QUIÉN HABLA?» EN EL PANEL DE UN PASAJE BIBLICO: la zarza, la cruz y la paloma bajo el campo de su texto. Se eligen unas palabras ahi
   mismo y se toca quien las dice; otro toque las quita. Es lo mismo de la burbuja del texto (Burbuja.js), que a un pasaje no llega: su
   texto es una sola pieza. Las cuentas son de contenido/taller/vocesPasaje.js; la hoja se repinta sola al cambiar el dato. */
import { VOCES_A_MANO } from '../../../../contenido/taller/voces.js';
import { alternarEnPasaje, limpiarPasaje, moverVoces, posicionLimpia, vozDeTramo } from '../../../../contenido/taller/vocesPasaje.js';
import { datos, esHebreo, jesusDePasaje } from '../../../../contenido/taller/tipos/pasaje.js';
import { iconoDeVoz } from './Burbuja.js';

const guardables = (voces) => (voces.length ? voces : null);

/* Lo escrito en el campo y las voces que le tocan: si el texto cambio, cada voz sigue en sus palabras */
export function textoNuevo(attrs, escrito) {
  const a = datos(null, attrs);
  return { texto: escrito, voces: guardables(moverVoces(a.voces || [], a.texto, limpiarPasaje(escrito))) };
}

/* `v`: la vista del pasaje; `campo`: el textarea de su texto; `idioma()`: el del libro; `alCambiar`: el panel se repasa */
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

  const leer = () => {
    const a = datos(null, v.node.attrs), texto = limpiarPasaje(campo.value);
    return {
      texto, voces: moverVoces(a.voces || [], a.texto, texto), rojo: esHebreo(texto) ? null : jesusDePasaje({ ...a, texto }, idioma()),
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
  for (const t of ['select', 'keyup', 'pointerup', 'focus']) campo.addEventListener(t, () => setTimeout(pintar, 0));
  campo.addEventListener('keydown', (e) => {
    const q = e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && VOCES_A_MANO.find((x) => e.code === `Key${x.letra.toUpperCase()}`);
    if (q) { e.preventDefault(); alternar(q); }
  });
  fila.append(...botones);
  caja.append(rotulo, fila, ayuda);
  return caja;
}
