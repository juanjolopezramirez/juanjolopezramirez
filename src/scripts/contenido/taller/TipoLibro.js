/* «¿COMO ES TU LIBRO?» (etapa E3): las cuentas del selector Revista / Libro de tapa dura, sin pantalla ni red.
   La pantalla es components/portal/dev/ElegirTipo.astro y panel/dev/ElegirTipo.js.

     TIPOS_ELEGIBLES     lo que se puede elegir: dos tarjetas. «comic» NO es una tarjeta (decision 8), pero sigue siendo un tipo valido
                         del codigo (data/biblioteca.js → TIPOS): un libro que ya lo tiene no se rompe.
     tipoVisible(t)      la tarjeta que se ve marcada para un tipo guardado. «comic» es de pasta blanda: se ve como «Revista».
                         Un valor raro no se inventa: '' (ninguna tarjeta marcada).
     conservable(t)      lo que hay que recordar para no perderlo al editar: solo lo que las tarjetas no pueden decir («comic»).
     tipoReal(vis, c)    el valor que se guarda: lo que eligio la persona; y si NO toco nada y el libro era «comic», sigue «comic».
     VISTA               como se dibuja el lomo de la vista previa, a la medida del estante real: la revista, mas baja (88 %), mas
                         fina (--w-revista frente al grosor medio, ~69 %), con grapas, y al FINAL de la fila; el de tapa dura, de pie
                         y PRIMERO. */
import { TIPOS } from '../../../data/biblioteca.js';

export const TIPOS_ELEGIBLES = Object.freeze(['revista', 'tapa-dura']);

const esTipoDelCodigo = (t) => typeof t === 'string' && Object.prototype.hasOwnProperty.call(TIPOS, t);

export function tipoVisible(t) {
  if (!esTipoDelCodigo(t)) return '';
  if (TIPOS_ELEGIBLES.includes(t)) return t;
  return TIPOS[t].blando ? 'revista' : 'tapa-dura';
}

export const conservable = (t) => (esTipoDelCodigo(t) && !TIPOS_ELEGIBLES.includes(t) ? t : '');

export function tipoReal(visible, conservado) {
  if (!TIPOS_ELEGIBLES.includes(visible)) return '';
  const c = conservable(conservado);
  return c && tipoVisible(c) === visible ? c : visible;
}

export const VISTA = Object.freeze({
  revista: Object.freeze({ alto: 88, ancho: 69, grapas: true, lugar: 'final' }),
  'tapa-dura': Object.freeze({ alto: 100, ancho: 100, grapas: false, lugar: 'primero' })
});
