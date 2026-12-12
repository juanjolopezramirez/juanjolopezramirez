/* LAS FUENTES DEL TALLER.

   Las de la marca, Estonia y Montserrat estan siempre; ademas, el fundador puede escribir el nombre de
   cualquier fuente de Google. Ese nombre termina dentro de una direccion y de una regla de
   estilo, asi que solo pasa si es lo que parece: letras y numeros separados por un espacio. */
export const FUENTES_MARCA = ['Young Serif', 'Bricolage Grotesque', 'Petemoss', 'Estonia', 'Montserrat'];
/* La base no acepta mas (supabase/012_taller.sql) */
export const FUENTES_MAX = 40;
/* Con su negrita y su cursiva de verdad; las demas piden solo la normal, y el navegador las imita */
const PESOS = { Montserrat: ':ital,wght@0,400;0,700;1,400;1,700' };

const NOMBRE = /^[A-Za-z0-9]+( [A-Za-z0-9]+){0,7}$/;
export const nombreDeFuente = (v) => typeof v === 'string' && v.length <= 60 && NOMBRE.test(v);

/* Una hoja por familia: si una sola no existe, Google rechaza la peticion entera y no cargaria ninguna */
export const urlGoogle = (nombre) => (nombreDeFuente(nombre)
  ? `https://fonts.googleapis.com/css2?family=${nombre.replace(/ /g, '+')}${Object.hasOwn(PESOS, nombre) ? PESOS[nombre] : ''}&display=swap` : '');

export const familiaCss = (nombre) => (nombreDeFuente(nombre) ? `"${nombre}", Georgia, serif` : 'Georgia, serif');

export function listaDeFuentes(lista) {
  const suyas = [...new Set(Array.isArray(lista) ? lista : [])].filter((n) => nombreDeFuente(n) && !FUENTES_MARCA.includes(n));
  /* Un libro con la lista llena no pierde ninguna de las suyas porque llegue una nueva de la casa: esa espera a que haya lugar */
  const casa = FUENTES_MARCA.filter((n) => n !== 'Montserrat' || (Array.isArray(lista) && lista.includes(n)) || FUENTES_MARCA.length + suyas.length <= FUENTES_MAX);
  return [...casa, ...suyas].slice(0, FUENTES_MAX);
}
