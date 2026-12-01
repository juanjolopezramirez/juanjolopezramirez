/* EL INTERRUPTOR DE LOS IDIOMAS. Un solo sitio para decir cuales salen en vivo.

   2026-11-30, el fundador: el portugues, el frances y el italiano, «desactivarlos, tenerlos en el codigo pero
   no en vivo, y tampoco los botones». Sus traducciones se quedan todas (i18n/ui.js → LANGS y UI, y cada
   archivo con textos por idioma); solo dejan de salir:

     · paginas: solo se arman /es/… y /en/… (cada getStaticPaths de src/pages/[lang]/ lee IDIOMAS_ACTIVOS);
     · botones: el selector de idioma ofrece solo estos (i18n/utils.js → otherLangs);
     · buscadores: hreflang (layouts/Base.astro) y el mapa del sitio (pages/sitemap.xml.js), solo estos;
     · el idioma del navegador (la raiz, el enlace corto de un libro, la 404): uno apagado lleva al español.

   Las direcciones viejas (/pt/…, /fr/…, /it/…) NO se rompen: al compilar, tools/idiomas-apagados.mjs deja en
   cada una una pagina minima que lleva a la MISMA en español, con su ?busqueda y su #ancla (el regreso de
   Google al portal y los enlaces /pt/writing/#ahava siguen sirviendo: llevan a /es/recursos/#ahava).

   PARA VOLVER A ENCENDER UNO: añadelo aqui (por ejemplo ['es', 'en', 'pt']). Nada mas: sus paginas vuelven a
   salir y su pagina de redireccion deja de hacerse. Sin dependencias: lo leen tambien astro.config.mjs y el
   portal (scripts/portal/estado.js) sin cargar los diccionarios. */

export const IDIOMAS_ACTIVOS = ['es', 'en'];

/* El idioma al que se va cuando el que se pide esta apagado (o no existe). */
export const IDIOMA_RESPALDO = 'es';
