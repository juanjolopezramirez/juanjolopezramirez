/* LAS DIRECCIONES DE LAS SECCIONES, POR IDIOMA. Un solo sitio.

   Dentro del codigo cada seccion tiene una CLAVE que no cambia (`writing`: la usan `NAV`, `active`, las
   claves de texto `page.writing.*` y `nav.writing`). Lo que se ve en la barra del navegador es su SLUG, que
   puede ser distinto en cada idioma:

     writing  → /es/recursos/   ·  /en/resources/     (2026-12, el fundador: «prefiero recursos o resources»)
     work     → /es/trabajos/   ·  /en/work/          (2026-12: todas las de español, en español y cortas)
     projects → /es/proyectos/  ·  /en/projects/
     about    → /es/camino/     ·  /en/about/          («Sobre el camino»)
     contact  → /es/contacto/   ·  /en/contact/        (el primer paso; detras del portal)
     meet     → /es/agendar/    ·  /en/meet/           («Cuadremos un rato»; detras del portal)
     privacidad → /es/privacidad/ · /en/privacy/       (las legales: la de español NO cambia, Google Cloud
     terminos   → /es/terminos/   · /en/terms/          Branding la tiene registrada)

   Una seccion que no esta aqui se llama igual que su clave en todos los idiomas (/es/portal/, /en/portal/: el
   portal NO cambia, Supabase y Google tienen su direccion apuntada; /xx/vista/ tampoco, por los enlaces privados).

   LAS DIRECCIONES VIEJAS NO SE ROMPEN. Cada clave que cambio de slug deja, al compilar, una pagina minima en
   su direccion vieja de CADA idioma (/es/writing/, /en/writing/ y las de los idiomas apagados: /pt/writing/…)
   que lleva a la nueva conservando la ?busqueda y el #ancla (/es/writing/#ahava → /es/recursos/#ahava).
   La escribe tools/idiomas-apagados.mjs con la lista de rutasMovidas(), la misma pagina de redireccion que ya
   usaban los idiomas apagados. Un idioma apagado va a la de español.

   Sin dependencias: lo leen astro.config.mjs, tools/ y las piezas puras sin cargar los diccionarios. */

export const SLUGS = {
  work: { es: 'trabajos', en: 'work' },
  projects: { es: 'proyectos', en: 'projects' },
  writing: { es: 'recursos', en: 'resources' },
  about: { es: 'camino', en: 'about' },
  contact: { es: 'contacto', en: 'contact' },
  meet: { es: 'agendar', en: 'meet' },
  privacidad: { es: 'privacidad', en: 'privacy' },
  terminos: { es: 'terminos', en: 'terms' }
};

const limpio = (p) => String(p ?? '').replace(/^\/+|\/+$/g, '');

/* El slug de una clave en un idioma: el suyo, o el de español, o la propia clave */
export function slugDe(lang, clave) {
  const s = Object.prototype.hasOwnProperty.call(SLUGS, clave) ? SLUGS[clave] : null;
  if (!s) return clave;
  return Object.prototype.hasOwnProperty.call(s, lang) ? s[lang] : s.es;
}

/* La direccion de una pagina en un idioma: rutaDe('en', 'writing') → '/en/resources/'. Solo se traduce el
   primer tramo (la seccion); lo demas va tal cual. '' es la portada del idioma. */
export function rutaDe(lang, path = '') {
  const c = limpio(path);
  if (!c) return `/${lang}/`;
  const [primero, ...resto] = c.split('/');
  return `/${lang}/${[slugDe(lang, primero), ...resto].join('/')}/`;
}

/* Las direcciones viejas que llevan a otra: [{ desde: 'es/writing', hacia: '/es/recursos/' }, …]. `todos` son
   TODOS los idiomas del codigo (tambien los apagados); `activos`, los que salen en vivo. Un idioma apagado
   lleva a la pagina en `respaldo`. Solo las claves cuyo slug cambio en ese idioma. */
export function rutasMovidas(todos, activos, respaldo = 'es') {
  const salida = [];
  for (const clave of Object.keys(SLUGS)) {
    for (const l of todos) {
      const vivo = activos.includes(l);
      const hacia = vivo ? rutaDe(l, clave) : rutaDe(respaldo, clave);
      if (vivo && slugDe(l, clave) === clave) continue;      // en este idioma no cambio
      salida.push({ desde: `${l}/${clave}`, hacia });
    }
  }
  return salida;
}
