/* LO QUE SE DECIDE SIN TOCAR LA PANTALLA en las listas desplegables del Taller (Selector.js, SelectorColor.js).
   Va aparte para poder probarlo en node (tools/test-selector.mjs): aqui no hay <document> ni <window>.

   Una lista abierta flota sobre todo y sigue a su boton. Si la pagina o un menu con scroll se mueven, la lista se
   reacomoda; solo se cierra si el boton sale de la vista. Antes se cerraba con cualquier scroll, y un scroll que
   seguia rodando (la rueda o el trackpad terminan despues del clic) la cerraba recien abierta: el segundo clic. */

/* Hay parte del boton a la vista? `recortes` son las cajas que lo recortan (la ventana y cada contenedor con scroll
   que lo contiene). Con tocar solo el borde no basta: el area comun tiene que ser mayor que cero. */
export function quedaVisible(rect, recortes) {
  if (!rect || !(rect.width > 0 && rect.height > 0)) return false;
  return recortes.every((c) => Math.min(rect.right, c.right) - Math.max(rect.left, c.left) > 0 && Math.min(rect.bottom, c.bottom) - Math.max(rect.top, c.top) > 0);
}

/* Un scroll mueve al boton si es del documento o de un contenedor suyo. El de la propia lista (que se recorre sola) no. */
export function afectaA(objetivo, ancla, documento, lista) {
  if (!objetivo || objetivo === lista) return false;
  return objetivo === documento || (typeof objetivo.contains === 'function' && objetivo.contains(ancla));
}

/* Donde cae la lista: debajo del boton si cabe, si no arriba, y siempre dentro de la ventana SIN tapar al boton. Si no cabe
   entera ni arriba ni abajo, va del lado con mas sitio y devuelve `maxAlto`: lo que mide como mucho (la lista rueda por dentro).
   Sin `maxAlto` cabe tal cual. Con una ventana baja o con zoom al 400 %, una lista pegada al borde taparia a su propio boton
   y quien usa teclado perderia de vista donde esta. */
export function colocarLista({ ancla, ancho, alto, ventana, borde = 8, separa = 4 }) {
  const abajo = ancla.bottom + separa;
  const sitioAbajo = Math.max(0, ventana.alto - abajo - borde);
  const sitioArriba = Math.max(0, ancla.top - separa - borde);
  const left = Math.max(borde, Math.min(ventana.ancho - ancho - borde, ancla.left));
  if (alto <= sitioAbajo) return { top: abajo, left, arriba: false, maxAlto: null };
  if (alto <= sitioArriba) return { top: ancla.top - alto - separa, left, arriba: true, maxAlto: null };
  if (sitioAbajo >= sitioArriba) return { top: abajo, left, arriba: false, maxAlto: sitioAbajo };
  return { top: ancla.top - separa - sitioArriba, left, arriba: true, maxAlto: sitioArriba };
}

/* Un clic sobre el boton, abre o cierra? Sin reloj: lo que cuenta es si el boton fue PULSADO con la lista ya abierta.
   El navegador cierra la lista al soltar (el clic cae fuera de ella) y el clic llega justo despues: ese clic ya cerro,
   no debe volver a abrir. Cualquier otro clic, sin importar cuando ocurra, alterna. */
export class Alternador {
  constructor() { this.estabaAbierta = false; }
  pulsar(abierta) { this.estabaAbierta = !!abierta; }
  /* Se solto el boton del raton: si el clic no llega al boton (se solto fuera), la marca no queda puesta */
  soltar() { this.estabaAbierta = false; }
  clic(abierta) {
    const pulsada = this.estabaAbierta;
    this.estabaAbierta = false;
    if (pulsada) return abierta ? 'cerrar' : 'nada';
    return abierta ? 'cerrar' : 'abrir';
  }
}
