/* «EDITAR CÓMO SE VE EN RECURSOS →» (E4a): del Taller al editor de Developer-Mode → Recursos, abierto en ESE libro.

   El editor se baja la primera vez que se entra a su seccion (panel.js → perezosas), asi que el Taller no puede hablarle: deja un
   pedido aqui y el editor lo recoge al entrar. Un pedido vale una vez y solo si es el nombre corto de un libro (Libro.idValido):
   nada de lo que llegue se usa como ruta, selector ni HTML. Sin almacenamiento del navegador: vive en la pagina y se va con ella. */
import { Libro } from '../../../contenido/Libro.js';

let pedido = null;

/* → true si quedo pedido (el id es de un libro de verdad) */
export function pedirLibro(id) {
  if (!Libro.idValido(id)) { pedido = null; return false; }
  pedido = id;
  return true;
}

/* El libro pedido, o '' si no hay; se gasta al leerlo */
export function tomarPedido() {
  const id = pedido || '';
  pedido = null;
  return id;
}

/* El panel cambia de seccion con la direccion (#libros): asi «atras» vuelve al Taller. */
export function irAlEditor(destino) {
  if (destino && destino.location) destino.location.hash = '#libros';
}
