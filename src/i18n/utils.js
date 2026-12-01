import { UI, META, LANGS, IDIOMAS_ACTIVOS, IDIOMAS_APAGADOS, DEFAULT_LANG } from './ui.js';
import { rutaDe } from './rutas.js';

/** Devuelve una función t() atada a un idioma. */
export function useT(lang) {
  const pack = UI[lang] || UI[DEFAULT_LANG];
  return function t(key) {
    return pack[key] ?? UI.en[key] ?? key;
  };
}

/** /es/projects/ → /en/projects/. El primer tramo es la CLAVE de la seccion y sale con su slug de ese
    idioma (i18n/rutas.js): localePath('en', 'writing') → /en/resources/. */
export function localePath(lang, path = '') {
  return rutaDe(lang, path);
}

/* Los idiomas a los que se puede cambiar: solo los que estan en vivo (i18n/activos.js). */
export function otherLangs(current) {
  return IDIOMAS_ACTIVOS.filter((l) => l !== current);
}

export { UI, META, LANGS, IDIOMAS_ACTIVOS, IDIOMAS_APAGADOS, DEFAULT_LANG };
