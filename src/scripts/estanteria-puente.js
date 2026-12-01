/* LO QUE SE LE PUEDE PEDIR A LA ESTANTERIA DE «LIBROS», antes de que llegue.

   El carrusel (scripts/estanteria.js) solo se baja en la pagina que lo tiene (Recursos),
   con import() desde site.js. Mientras llega —o si no llega—, esto responde algo
   inofensivo; al arrancar, estanteria.js pone aqui sus funciones de verdad. Lo usan
   initBiblioteca (la bahia del libro que se abre, la ola solo con la estanteria quieta)
   e initBuscarHero (la busqueda de la cabecera). La bahia del libro que trae la
   direccion (#ahava) la elige el propio carrusel al arrancar. */
export const estanteria = {
  hay: false,
  /* trae la bahia donde esta el libro `id` (devuelve su enlace, o null) */
  irALibro: () => null,
  /* trae la primera bahia del tema `id` */
  irATema: () => {},
  /* si esta quieta (ni arrastrandose ni moviendose): la ola solo corre entonces */
  quieta: () => true
};
