/* UNA PAGINA EN BLANCO: una pagina libre sin fondo y sin objetos. No es un dato guardado sino lo que la pagina tiene: en cuanto
   lleva algo (un cuadro, una imagen, una zona…), deja de serlo, sin que nadie lo apague. Solo la mesa lo dice («En blanco»); el
   PDF la saca como lo que es, una hoja del color de su papel. Un dato roto no se declara blanco.
   Vive aqui, aparte, porque lo usan tipos/paginaLibre.js (la mesa) y IndiceLibro.js (la portada automatica) y los dos se importan
   entre si por otras cosas: asi no hay un ciclo. */
export const enBlanco = (a) => !!a && typeof a === 'object' && !a.fondo && Array.isArray(a.objetos) && a.objetos.length === 0;
