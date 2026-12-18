/* RELLENAR UN TEXTO: cambia cada {hueco} por su dato en UNA sola pasada.
   Los nombres de capitulo los escribe el usuario y pueden llevar «$&», «$1» o hasta «{paginas}». Con `replace('{nombre}', nombre)` el «$&» se
   volvia el hueco otra vez, y con dos `replace` seguidos un nombre que dijera «{paginas}» se rellenaba como si fuera un hueco. Aqui el dato se
   pone tal cual y nunca se vuelve a mirar. Un hueco sin dato se queda como esta. Sin navegador: se prueba en tools/test-franja.mjs. */
export function rellenar(texto, datos = {}) {
  return String(texto).replace(/\{(\w+)\}/g, (hueco, k) => (Object.hasOwn(datos, k) && datos[k] != null ? String(datos[k]) : hueco));
}
