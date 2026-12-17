/* LOS AJUSTES DEL SITIO: lo que cambiaria si esta web se entregara a otra persona (el producto futuro).
   Un solo lugar, para no buscar por todo el codigo.

     armadoUrl    la pagina de GitHub donde se pulsa «Run workflow» para armar la web ya, sin esperar la madrugada
                  (Developer-Mode → «Actualizar la web»).
     hora         a que hora se arma sola cada madrugada. Debe ir con el cron de .github/workflows/astro.yml
                  (hoy 10:00 UTC = 5:00 en Bogota).
     zona         de que hora se habla.
     rutaHuella   donde la web publicada deja la huella de lo que lleva dentro (la escribe tools/traer-contenido.mjs).

   Sin importaciones: lo leen el panel, los textos y las pruebas. */
const hora = 'hacia las 5:00';
const zona = '(hora de Colombia)';

export const AJUSTES = Object.freeze({
  armadoUrl: 'https://github.com/juanjolopezramirez/juanjolopezramirez/actions/workflows/astro.yml',
  hora,
  zona,
  madrugada: `${hora} ${zona}`,
  rutaHuella: '/contenido.huella'
});
