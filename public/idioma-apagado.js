/* LA PAGINA DE UN IDIOMA APAGADO (/pt/…, /fr/…, /it/…) O DE UNA DIRECCION QUE CAMBIO (/es/writing/ →
   /es/recursos/; i18n/rutas.js). tools/idiomas-apagados.mjs la escribe al compilar.

   Lleva a la pagina que dice su <link rel="canonical"> (la misma en español, o la nueva), y conserva lo que trae la
   direccion: la ?busqueda y el #ancla. Por eso es un archivo y no un <meta refresh>: el meta pierde el #ancla,
   y ahi viajan el regreso de Google al portal (#access_token=…), el enlace a un libro (/pt/writing/#ahava) y
   el del libro privado (/vista/#k=…). Va en archivo aparte porque la politica de contenido no deja guiones
   escritos en la pagina sin su huella (tools/politica-contenido.mjs).

   Solo se toma la RUTA del canonical (nunca su dominio): se queda siempre en este mismo sitio. Sin JavaScript,
   el <noscript> de la pagina hace lo mismo sin el #ancla, y queda el enlace visible. */
(function () {
  var ruta = '/es/';
  try {
    var c = document.querySelector('link[rel="canonical"]');
    if (c) ruta = new URL(c.href).pathname;
  } catch (e) { /* sin canonical legible: a la portada en español */ }
  if (!/^\/[a-z]{2}\/([a-z0-9-]+\/)*$/.test(ruta)) ruta = '/es/';
  location.replace(ruta + location.search + location.hash);
})();
