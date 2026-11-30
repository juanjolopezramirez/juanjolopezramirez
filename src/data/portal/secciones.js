/* Las secciones del panel de «The Alef Code» (/[lang]/portal/panel/).

   TRES PAPELES (estado.js → rolDe):
     · admin: el fundador. DOS CASAS (lo pidio el 2026-10-27):
         Self-Mode: su vida personal y profesional (Álef, Mi Día, Tablero). Es donde EL entra.
         Developer-Mode: lo que cambia la pagina publica (Proyectos, Trabajos, Recursos —libros hoy;
         videos y escritos luego, todo en una sola seccion—, Camino).
         Acceso: Compartir (quien entra) y Configuración (el codigo del celular).
     · lector: quien entro con Google (y tambien quien pidio ser miembro y espera). Ve «Mis libros»,
       «Perfil» y «Mis compras» (supabase/018_lectores.sql; la tienda llega despues).
     · miembro: aprobado sin ser admin. Ve «Inicio» (el primer paso y Cuadremos) y lo del lector.
   El admin NO ve «Inicio» (su primer paso no es el test) ni lo del lector.

   `grupo` dice donde va en el menu; `roles`, quien la ve (panel.js quita del DOM lo demas: todo
   `[data-roles]` que no diga el papel de quien entro). OJO: esto es comodidad, no seguridad. Lo que
   protege los datos son las reglas de la base (supabase/*.sql): un lector que se pusiera a mano la
   seccion «diario» solo veria filas suyas, y las del admin no le llegarian jamas.

   Cuando llegue la estructura definitiva de cada seccion, se añade aqui y en textos.js →
   panel.secciones (y, si necesita campos nuevos en la base, un archivo NUEVO supabase/0xx_….sql). */
export const ROLES = ['admin', 'miembro', 'lector'];
export const GRUPOS = ['miembros', 'lector', 'self', 'dev', 'acceso'];

/* LOS DOS MODOS, como un tema claro y uno oscuro: un boton cambia de uno a otro y con el
   cambian las secciones de la barra y el aspecto del panel. «acceso» esta en los dos
   (abajo); «miembros» y «lector» no son de ninguno (solo el admin tiene modos). */
export const MODOS = ['self', 'dev'];

const SOLO_ADMIN = ['admin'];
const CUENTA = ['miembro', 'lector'];

/* `icono`: el dibujo de la seccion (data/icons.js), o 'alef' = la א del logo (AlefIcono).
   Los nombres que se ven (textos.js) cambiaron el 2026-10-30 y los `id` se quedaron:
   «Álef» es `hoy`, «Recursos» es `libros`, «Compartir» es `accesos`, «Configuración» es
   `seguridad`. Asi no se rompen los enlaces (#libros) ni la base. `admin` (true si solo
   la ve el admin) se deriva de `roles`. */
export const SECCIONES = [
  { id: 'inicio', grupo: 'miembros', roles: ['miembro'], icono: 'casa' },
  { id: 'mislibros', grupo: 'lector', roles: CUENTA, icono: 'book' },
  { id: 'perfil', grupo: 'lector', roles: CUENTA, icono: 'persona' },
  { id: 'compras', grupo: 'lector', roles: CUENTA, icono: 'cart' },
  { id: 'hoy', grupo: 'self', roles: SOLO_ADMIN, icono: 'alef' },
  { id: 'diario', grupo: 'self', roles: SOLO_ADMIN, icono: 'sun' },
  { id: 'tablero', grupo: 'self', roles: SOLO_ADMIN, icono: 'tablero' },
  { id: 'proyectos', grupo: 'dev', roles: SOLO_ADMIN, icono: 'wrench' },
  { id: 'trabajos', grupo: 'dev', roles: SOLO_ADMIN, icono: 'maletin' },
  { id: 'libros', grupo: 'dev', roles: SOLO_ADMIN, icono: 'book' },
  { id: 'camino', grupo: 'dev', roles: SOLO_ADMIN, icono: 'route' },
  /* No va en la barra del telefono (esta llena a 4): sale en «Más» */
  { id: 'marca', grupo: 'dev', roles: SOLO_ADMIN, icono: 'palette' },
  { id: 'taller', grupo: 'dev', roles: SOLO_ADMIN, icono: 'pluma' },
  { id: 'accesos', grupo: 'acceso', roles: SOLO_ADMIN, icono: 'compartir' },
  { id: 'seguridad', grupo: 'acceso', roles: SOLO_ADMIN, icono: 'ajustes' }
].map((s) => ({ ...s, admin: s.roles.length === 1 && s.roles[0] === 'admin' }));

/* Quien ve un grupo: los papeles de sus secciones, juntos (Panel.astro → data-roles) */
export const rolesDeGrupo = (g) => ROLES.filter((r) => SECCIONES.some((s) => s.grupo === g && s.roles.includes(r)));

/* LA BARRA DE ABAJO DEL TELEFONO (como la de una app). El admin: las secciones de cada modo que van
   como boton propio (4 o menos) y el quinto boton es «Más», que abre el resto (Compartir y
   Configuración). El lector y el miembro: TODAS sus secciones son botones (3 y 4) y no hay «Más».
   Asi la barra nunca pasa de 5. */
export const BARRA = {
  self: ['hoy', 'diario', 'tablero'],
  dev: ['proyectos', 'trabajos', 'libros', 'camino']
};
/* La barra de la cuenta (lector y miembro), en este orden; cada uno ve las que le tocan */
export const BARRA_CUENTA = ['inicio', 'mislibros', 'perfil', 'compras'];
export const BARRA_MAX = 4;
export const enBarra = (id) => Object.values(BARRA).some((ids) => ids.includes(id)) || BARRA_CUENTA.includes(id);

/* Las que tienen su pantalla hecha; el resto enseña «Pronto». */
export const HECHAS = ['inicio', 'mislibros', 'perfil', 'compras', 'accesos', 'seguridad', 'libros', 'camino', 'trabajos', 'proyectos', 'marca', 'tablero', 'taller'];

export const IDS = SECCIONES.map((s) => s.id);
/* Las secciones de un papel; un papel que no es de la lista no ve ninguna. */
export const idsPara = (rol) => (ROLES.includes(rol) ? SECCIONES.filter((s) => s.roles.includes(rol)).map((s) => s.id) : []);

/* Donde abre el panel si la direccion no dice otra cosa. */
const INICIOS = { admin: 'hoy', miembro: 'inicio', lector: 'mislibros' };
export const inicioPara = (rol) => (ROLES.includes(rol) ? INICIOS[rol] : null);

/* El modo de una seccion ('self' | 'dev'), o null si es de los dos (acceso) o de ninguno. */
export const modoDe = (id) => {
  const s = SECCIONES.find((x) => x.id === id);
  return s && MODOS.includes(s.grupo) ? s.grupo : null;
};
/* La primera seccion de un modo (a donde va el boton la primera vez). */
export const inicioDeModo = (modo) => (SECCIONES.find((s) => s.grupo === modo) || {}).id || 'hoy';

/* El modo en que queda el panel al llegar a `id`: el de la seccion; si es de los dos
   (acceso), el que ya tenia; si no tenia, Self-Mode. */
export const modoPara = (id, previo) => modoDe(id) || (MODOS.includes(previo) ? previo : 'self');
