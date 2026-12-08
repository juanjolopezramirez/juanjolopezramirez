/* LO QUE DIBUJA LA VISTA DE UNA TABLA en la mesa: sus columnas (en % de la suma, asi nunca pasan de la caja del texto), su ancho, el relleno
   y la linea de siempre. Lo usa la vista de la tabla (nodos/tabla.js) y el arrastre de un borde (ArrastreTabla.js), que la repinta con el
   ancho que va tomando la columna sin tocar el documento. `dom`: el <table> con su <colgroup>. */
import { datos, estiloDeTabla } from '../../../../contenido/taller/tipos/tabla.js';
import { ponerEstilo } from '../../../../contenido/taller/armar.js';

export function pintarTabla(dom, anchos, attrs) {
  const colgroup = dom.querySelector(':scope > colgroup'), total = anchos.reduce((s, x) => s + x, 0);
  while (colgroup.children.length > anchos.length) colgroup.lastElementChild.remove();
  while (colgroup.children.length < anchos.length) colgroup.append(document.createElement('col'));
  anchos.forEach((w, i) => { colgroup.children[i].style.width = `${Math.round((w / total) * 1e6) / 1e4}%`; });
  dom.removeAttribute('style');
  ponerEstilo(dom, estiloDeTabla(attrs, anchos));
  /* Una tabla mas angosta que la hoja: a la izquierda, o al centro si se pidio (la misma clase del PDF) */
  dom.classList.toggle('tabla--centro', datos('table', attrs).alinear === 'centro');
  /* Su nombre para quien no la ve va en un <caption> (escondido a la vista), como en el PDF (tipos/tabla.js) */
  const d = datos('table', attrs).descripcion;
  let nombre = dom.querySelector(':scope > caption');
  if (d && !nombre) { nombre = document.createElement('caption'); nombre.className = 'tabla__nombre'; dom.prepend(nombre); }
  if (nombre) { if (d) { if (nombre.textContent !== d) nombre.textContent = d; } else nombre.remove(); }
}
