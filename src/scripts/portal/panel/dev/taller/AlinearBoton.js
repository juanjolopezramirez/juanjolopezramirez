/* DONDE VA UN BOTON, visto desde la cinta y desde su panel («Dónde va»).

   Un boton va a la izquierda, al centro o a la derecha de su linea (`alinear`), o suelto (`suelto`). Sin lugar propio (`''`, los botones
   de antes) va donde lo lleve su celda: una celda centrada o a la derecha lo lleva con ella (tipos/tabla.js: la celda lleva su alineacion
   en una clase, `tb-al-centro` o `tb-al-derecha`). Fuera de una tabla, sin lugar es la izquierda, como siempre.

   LA CINTA, como en Word: con un boton elegido (un clic en el, que abre su panel; o una seleccion de nodo con el teclado) los botones de
   izquierda, centro y derecha le hablan a EL, igual que «Dónde va» (`{ alinear, suelto: null }`: un boton suelto vuelve a su linea), en
   un solo paso de Ctrl+Z. «Justificar» no hace nada a un boton: no es texto; se dice con palabras sencillas y NO pasa al parrafo de al
   lado. Sin boton elegido, la cinta alinea el texto como siempre. */

const LUGARES = ['izquierda', 'centro', 'derecha'];

/* Lo que dice la celda donde esta el boton: 'centro', 'derecha' o '' (izquierda, justificada o sin alinear: el boton no cambia) */
export function alinearDeCelda(dom) {
  const celda = dom && typeof dom.closest === 'function' ? dom.closest('td, th') : null;
  if (!celda || !celda.classList) return '';
  return celda.classList.contains('tb-al-centro') ? 'centro' : celda.classList.contains('tb-al-derecha') ? 'derecha' : '';
}

/* El lugar de verdad: el propio, si no el de su celda, si no la izquierda. Un «justificado» viejo es una linea a la izquierda. */
export function lugarDeBoton(attrs, celda = '') {
  const a = attrs || {};
  if (a.suelto) return 'suelto';
  if (LUGARES.includes(a.alinear)) return a.alinear;
  if (a.alinear) return 'izquierda';
  return celda === 'centro' || celda === 'derecha' ? celda : 'izquierda';
}
export const lugarVisible = (vista) => lugarDeBoton(vista && vista.node && vista.node.attrs, alinearDeCelda(vista && vista.dom));

/* Un boton que ya no esta en la hoja (Ctrl+Z, o la tabla se rehizo) no cuenta: su getPos ya no da un numero, y la cinta vuelve a alinear el texto. */
const sigueEnLaHoja = (v) => { if (typeof v.getPos !== 'function') return true; try { return typeof v.getPos() === 'number'; } catch { return false; } };
const esBoton = (v) => !!v && !!v.node && !!v.node.type && v.node.type.name === 'boton' && typeof v.updateAttributes === 'function' && sigueEnLaHoja(v);

/* El boton al que le habla la cinta: el elegido en la mesa (su panel esta abierto) o, si no, el de una seleccion de nodo del editor. */
export function botonDeCinta(editor, elegido) {
  if (editor && editor.isEditable === false) return null;
  if (elegido) return esBoton(elegido) ? elegido : null;
  const s = editor && editor.state && editor.state.selection;
  if (!s || !s.node || !s.node.type || s.node.type.name !== 'boton') return null;
  const dom = editor.view && editor.view.nodeDOM ? editor.view.nodeDOM(s.from) : null;
  return dom && esBoton(dom.vistaBoton) ? dom.vistaBoton : null;
}

/* Devuelve true si la orden era para un boton (aunque no cambie nada): entonces la cinta no toca el texto. */
export function alinearBotonDeCinta(editor, elegido, valor, { decir, tx, alCambiar } = {}) {
  const v = botonDeCinta(editor, elegido);
  if (!v) return false;
  if (valor === 'justificado') { if (decir && tx && tx.botonNoJustifica) decir(tx.botonNoJustifica); return true; }
  if (!LUGARES.includes(valor)) return true;
  const a = v.node.attrs || {};
  /* Ya es su lugar propio: no se hace un paso de Ctrl+Z que no cambia nada. En una celda centrada un boton sin lugar si cambia: pide SU lugar. */
  if (a.alinear === valor && !a.suelto) return true;
  v.updateAttributes({ alinear: valor, suelto: null }, true);
  if (alCambiar) alCambiar(v);
  return true;
}
