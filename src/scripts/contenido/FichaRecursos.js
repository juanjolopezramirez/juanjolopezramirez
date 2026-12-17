/* LA FICHA «SOBRE ESTE LIBRO» EN EL EDITOR DE RECURSOS (E4a). Las cuentas, sin pantalla.

   La ficha de un libro de Recursos es un mapa { idioma: ficha } (biblioteca.ficha, supabase/016). El editor de Developer-Mode
   enseña y cambia la del idioma original; la de los demas idiomas se queda como esta. Los topes y la limpieza son los de siempre
   (lector/ficha.js): lo que sale de aqui cabe en la base.

     camposDeFicha(mapa, idioma)        → { resumen, tema, claves: [5 textos], para_quien } para llenar el formulario (todo '' si no hay)
     fichaConIdioma(mapa, idioma, campos) → el mapa nuevo: la ficha de `idioma` cambiada (o quitada si quedo vacia), las demas igual */
import { TOPES, limpiarFicha, limpiarFichas } from '../lector/ficha.js';
import { idiomaValido } from './comun.js';

const propio = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

export function camposDeFicha(mapa, idioma) {
  const f = idiomaValido(idioma) && mapa && typeof mapa === 'object' && !Array.isArray(mapa) && propio(mapa, idioma) ? limpiarFicha(mapa[idioma]) : {};
  const claves = Array.from({ length: TOPES.claves }, (_, i) => (f.claves && f.claves[i]) || '');
  return { resumen: f.resumen || '', tema: f.tema || '', claves, para_quien: f.para_quien || '' };
}

export function fichaConIdioma(mapa, idioma, campos) {
  const otros = limpiarFichas(mapa);
  const salida = {};
  for (const l of Object.keys(otros)) salida[l] = JSON.parse(JSON.stringify(otros[l]));
  if (!idiomaValido(idioma)) return salida;
  const f = limpiarFicha(campos);
  if (Object.keys(f).length) salida[idioma] = JSON.parse(JSON.stringify(f));
  else delete salida[idioma];
  return salida;
}
