/* LAS PESTAÑAS DEL «ÍNDICE» (puro: sin pagina, sin red). Una pestaña vacia no se enseña: «Definiciones» sin ninguna definicion
   en el libro, «Referencias bíblicas» sin ninguna cita. «Marcadores» sale solo si hay donde guardar (ya era asi), y «Buscar»
   siempre (el boton «Índice» se queda para ella). Mientras no se haya contado (`notas: null`) no se esconde nada. */
export const ORDEN_PESTANAS = Object.freeze(['palabras', 'citas', 'marcadores', 'buscar']);

/* Las pestañas que se ven, en su orden. `notas`: { d, c } (lo que cuenta notaEnPdf.contarNotas) o null; `marcas`: ¿hay marcadores? */
export function pestanasQueHay({ notas = null, marcas = false } = {}) {
  const contado = !!notas && typeof notas === 'object';
  return ORDEN_PESTANAS.filter((id) => {
    if (id === 'palabras') return !contado || notas.d > 0;
    if (id === 'citas') return !contado || notas.c > 0;
    if (id === 'marcadores') return !!marcas;
    return true;
  });
}

/* La pestaña que se abre: la pedida si se ve; si no, la primera que se ve (y «buscar» si no hubiera ninguna) */
export function pestanaElegida(pedida, visibles) {
  const lista = Array.isArray(visibles) ? visibles : [];
  return lista.includes(pedida) ? pedida : (lista[0] || 'buscar');
}
