/* Las piezas pequeñas del portal «The Alef Code», sin DOM ni `window` ni Supabase, para
   poder probarlas en Node (tools/test-portal.mjs). Las usan entrar.js, panel.js
   y guardia.js.

   REGLA DE TODO LO QUE RECIBE ALGO DE FUERA —un parametro de la direccion, un
   error de la red, lo que escribe quien entra—: nunca se usa tal cual. Se
   compara con listas que ya existen (`includes` sobre un array, `Set.has`), nunca
   con un objeto cualquiera: en un objeto, «constructor» o «__proto__» parecen
   claves validas. */

export const IDIOMAS = ['es', 'en', 'pt', 'fr', 'it'];
export const CLAVE_MIN = 10;
export const CLAVE_MAX = 72;       // bcrypt corta en 72 bytes: una mas larga no suma
export const CORREO_MAX = 254;

const tiene = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/* ---- Que pantalla enseñar ----------------------------------------------------

   Segun el modo del portal y quien sea la persona. Las pantallas son las de
   components/portal/Tarjeta.astro (`data-pantalla`).

     modo     'real' | 'demo' | 'apagado' (config.js)
     sesion   null (no ha entrado) | { id, correo }
     perfil   undefined (aun no se sabe) | null (no hay perfil) | { estado }
     conexion false si no se pudo hablar con el servidor

   Quien no ha entrado ve «entrar» (o la que haya elegido: pedir, recuperar…;
   eso lo lleva entrar.js). Quien ha entrado y aun no sabe en que estado esta,
   «cargando». Un perfil que no es uno de los cuatro estados no abre nada.

   LOS CUATRO ESTADOS (supabase/018_lectores.sql): una cuenta nueva nace «lector»
   (entra a su panel: Mis libros, Perfil, Mis compras); si pide ser miembro queda
   «pendiente» (sigue entrando como lector) hasta que el fundador la apruebe
   («aprobado», miembro) o la rechace («rechazado», no entra). «lector» y
   «pendiente» dan la pantalla «lector»: de camino al panel. */
export const ESTADOS = ['lector', 'pendiente', 'aprobado', 'rechazado'];
export const esEstado = (e) => typeof e === 'string' && ESTADOS.includes(e);

export function pantallaPara({ modo, sesion, perfil, conexion = true }) {
  if (modo !== 'real' && modo !== 'demo') return 'apagado';
  if (!conexion) return 'problema';
  if (!sesion) return 'entrar';
  if (perfil === undefined) return 'cargando';
  const estado = perfil && perfil.estado;
  if (estado === 'aprobado') return 'aprobado';
  if (estado === 'lector' || estado === 'pendiente') return 'lector';
  if (estado === 'rechazado') return 'rechazado';
  return 'pendiente';              // sin perfil o con un estado raro: no se abre nada (la pantalla de espera, con «Salir»)
}

/* EL PAPEL en el panel (data/portal/secciones.js → idsPara): 'admin' (aprobado y en la tabla de admins),
   'miembro' (aprobado), 'lector' (lector o pendiente) o null (no entra: rechazado, sin perfil o un estado raro).
   Es comodidad: lo que protege los datos son las reglas de la base. */
export function rolDe(perfil) {
  const estado = perfil && perfil.estado;
  if (estado === 'aprobado') return perfil.esAdmin === true ? 'admin' : 'miembro';
  if (estado === 'lector' || estado === 'pendiente') return 'lector';
  return null;
}

/* La version de la Politica de privacidad y los Terminos que se acepta hoy (la fecha de las paginas
   legales, data/legal.js). La base solo acepta las de su lista (018 → guardar_consentimiento): si
   cambia aqui, cambia alli en un archivo nuevo. */
export const CONSENTIMIENTO = '2026-11-28';
export const NOMBRE_MAX = 80;
export const MOTIVO_MAX = 300;

/* Un trozo de correo para buscar lectores (Compartir → «Ver lectores»): minusculas y solo letras de correo
   (a-z, 0-9, @ . + -), 60 como mucho. Lo demas se quita: asi no entran comodines (% _ *) ni comas que cambien la consulta. */
export const busquedaCorreo = (t) => (typeof t === 'string' ? t.trim().toLowerCase().replace(/[^a-z0-9@.+-]/g, '').slice(0, 60) : '');

/* ---- Validar lo que se escribe (el servidor vuelve a comprobarlo todo) ------ */
/* Lo que limpiar() quita: los controles (menos el tabulador, el salto de linea y el retorno) y lo que no se ve o da la
   vuelta al texto, que sirve para que un nombre parezca otro cuando lo lee el admin. Son LAS MISMAS que quita la base
   (018 → pedir_ser_miembro). Van como numeros, no como caracteres: asi este archivo no lleva ninguno invisible.
     00AD guion suave · 061C marca arabe · 115F y 3164 rellenos de Hangul · 180E separador mongol
     200B–200F espacios de ancho cero y marcas de direccion · 2028–202E separadores de linea y parrafo, incrustaciones
     2060–2064 y 2066–2069 unidores y aislamientos · FEFF · FFF9–FFFB anotaciones · E0000–E007F etiquetas */
export const INVISIBLES = [
  [0x0, 0x8], [0xB, 0xC], [0xE, 0x1F], [0x7F, 0x7F], [0xAD, 0xAD], [0x61C, 0x61C], [0x115F, 0x115F], [0x180E, 0x180E],
  [0x200B, 0x200F], [0x2028, 0x202E], [0x2060, 0x2064], [0x2066, 0x2069], [0x3164, 0x3164], [0xFEFF, 0xFEFF],
  [0xFFF9, 0xFFFB], [0xE0000, 0xE007F]
];
const hex = (n) => '\\u{' + n.toString(16) + '}';
const RE_INVISIBLES = new RegExp('[' + INVISIBLES.map(([a, b]) => (a === b ? hex(a) : hex(a) + '-' + hex(b))).join('') + ']', 'gu');

/* Corta por letras de verdad (puntos de codigo), no por mitades de un emoji. */
export function limpiar(texto, max) {
  if (typeof texto !== 'string') return '';
  return Array.from(texto.replace(RE_INVISIBLES, '').trim()).slice(0, max).join('');
}

export function correoValido(texto) {
  if (typeof texto !== 'string') return false;
  const c = texto.trim();
  if (c.length < 5 || c.length > CORREO_MAX) return false;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c);
}

/* null si la contraseña vale; si no, la clave del texto de error */
export function errorDeClave(clave) {
  if (typeof clave !== 'string' || clave.length < CLAVE_MIN) return 'claveCorta';
  if (clave.length > CLAVE_MAX) return 'claveLarga';
  return null;
}

/* ---- La configuracion -------------------------------------------------------

   modoDe(): 'real' si hay una URL de Supabase y una clave que NO es secreta;
   'demo' solo en desarrollo (`npm run dev`) y sin esas variables, o con
   `?demo=` en desarrollo; 'apagado' en cualquier otro caso (la publicacion sin
   variables enseña «Pronto» y nada se rompe). */
/* Lo que se pega en una variable suele traer un espacio o una «/» de mas: se quitan. */
export function limpiarUrl(url) {
  return typeof url === 'string' ? url.trim().replace(/\/+$/, '') : url;
}

export function urlSupabaseValida(url) {
  if (typeof url !== 'string' || url.length > 120) return false;
  return /^https:\/\/[a-z0-9]{8,40}\.supabase\.(co|in)$/.test(url);
}

/* La clave que se pone en la web es la PUBLICA (anon o publishable). La secreta
   (`sb_secret_…`, o un JWT cuyo rol es service_role) se salta todas las reglas:
   si alguien la pusiera por error en las variables, se rechaza y no se usa. */
export function esClaveSecreta(clave) {
  if (typeof clave !== 'string') return false;
  if (clave.startsWith('sb_secret_')) return true;
  const partes = clave.split('.');
  if (partes.length === 3) {
    try {
      const b64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('utf8');
      const carga = JSON.parse(json);
      return !!carga && carga.role === 'service_role';
    } catch (e) {
      return false;
    }
  }
  return false;
}

export function claveVale(clave) {
  return typeof clave === 'string' && clave.length >= 20 && clave.length <= 400 && !/\s/.test(clave) && !esClaveSecreta(clave);
}

/* LA REVISION DE LAS DOS VARIABLES, para el momento de COMPILAR (astro.config.mjs).

   Vite mete en el JS que se publica todo lo que empieza por PUBLIC_. Si por error alguien
   pone la clave SECRETA ahi, en el navegador se ignora (modoDe), pero ya viajo dentro del
   archivo y cualquiera la puede leer. Por eso la compilacion se PARA antes. Tampoco se
   publica en silencio con una URL mal escrita (que dejaria el portal «apagado» sin avisar).

   Devuelve { ok: true, vacio: true } si no hay ninguna (el portal sale «apagado», que es
   lo normal antes de conectar Supabase), { ok: true } si las dos valen, o
   { ok: false, motivo } con una frase para ti. NUNCA repite el valor de la clave. */
export function revisarVariables(url, clave) {
  const hayUrl = typeof url === 'string' && url.trim() !== '';
  const hayClave = typeof clave === 'string' && clave.trim() !== '';
  if (!hayUrl && !hayClave) return { ok: true, vacio: true };
  if (hayUrl !== hayClave) {
    return { ok: false, motivo: 'Solo esta puesta una de las dos variables (PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY). Faltan las dos juntas o ninguna.' };
  }
  if (!urlSupabaseValida(limpiarUrl(url))) {
    return { ok: false, motivo: 'PUBLIC_SUPABASE_URL no tiene la forma https://<tu-proyecto>.supabase.co (sin nada despues).' };
  }
  const k = clave.trim();
  if (esClaveSecreta(k)) {
    return { ok: false, motivo: 'PUBLIC_SUPABASE_ANON_KEY tiene una clave SECRETA (service_role / sb_secret_). Esa clave NUNCA va en el sitio: abre toda la base. Pon la clave PUBLICA (anon / publishable) y, como la secreta ya se vio, generala de nuevo en Supabase.' };
  }
  if (!claveVale(k)) {
    return { ok: false, motivo: 'PUBLIC_SUPABASE_ANON_KEY no parece una clave publica de Supabase (vacia por dentro, con espacios, o de largo raro).' };
  }
  return { ok: true };
}

export function modoDe({ url, clave, dev = false, demo = false }) {
  if (dev && demo) return 'demo';         // `?demo=` en desarrollo: nunca toca la base real
  if (urlSupabaseValida(url) && claveVale(clave)) return 'real';
  if (dev) return 'demo';
  return 'apagado';
}

/* ---- Los errores: un mensaje por familia, nunca el del servidor --------------

   Branchamos por `error.code` (lo recomienda la documentacion de Supabase, que
   no promete el texto ni el numero HTTP). Lo desconocido es «generico». Sobre
   todo: NADA aqui deja adivinar si un correo existe. «Correo o contraseña no
   coinciden» sirve igual para un correo que no existe y para uno con otra clave. */
const CODIGOS = {
  invalid_credentials: 'credenciales',
  user_not_found: 'credenciales',
  email_not_confirmed: 'sinConfirmar',
  weak_password: 'claveDebil',
  same_password: 'claveIgual',
  over_request_rate_limit: 'demasiados',
  over_email_send_rate_limit: 'demasiados',
  request_timeout: 'red',
  provider_disabled: 'google',
  oauth_provider_not_supported: 'google',
  bad_oauth_callback: 'google',
  bad_oauth_state: 'google',
  provider_email_needs_verification: 'google',
  /* El codigo de 6 numeros de la app (solo el admin; panel → «Seguridad») */
  mfa_verification_failed: 'codigoMalo',
  mfa_challenge_expired: 'codigoCaducado',
  mfa_ip_address_mismatch: 'redCambio',
  mfa_factor_name_conflict: 'generico',
  insufficient_aal: 'faltaCodigo'
};

/* Un codigo de la app: exactamente seis numeros (al pegarlo se aceptan espacios y guiones). */
export const soloNumeros = (c) => String(c).replace(/\D+/g, '');
export const codigoValido = (c) => typeof c === 'string' && /^[\d\s-]+$/.test(c) && /^\d{6}$/.test(soloNumeros(c));
export function claveDeError(error) {
  if (!error || typeof error !== 'object') return 'generico';
  const codigo = typeof error.code === 'string' ? error.code : '';
  if (tiene(CODIGOS, codigo)) return CODIGOS[codigo];
  if (error.status === 429) return 'demasiados';
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return 'red';
  return 'generico';
}

/* ---- Direcciones propias ----------------------------------------------------

   A donde vuelve Google, el enlace del correo y «Salir»: SIEMPRE una direccion
   del propio sitio construida aqui con un idioma de la lista; jamas lo que
   venga en la URL. (Supabase ademas tiene su lista de direcciones permitidas.) */
export const idiomaDe = (lang) => (IDIOMAS.includes(lang) ? lang : 'es');
export const rutaPortal = (lang) => `/${idiomaDe(lang)}/portal/`;
export const rutaPanel = (lang) => `/${idiomaDe(lang)}/portal/panel/`;
export const urlPortal = (origen, lang) => `${String(origen).replace(/\/$/, '')}${rutaPortal(lang)}`;

/* «#escribir» → «escribir», si es una de las secciones; si no, null. */
export function anclaValida(hash, ids) {
  if (typeof hash !== 'string' || hash.length < 2 || hash.charAt(0) !== '#') return null;
  let id;
  try { id = decodeURIComponent(hash.slice(1)); } catch (e) { return null; }
  id = id.toLowerCase();
  return Array.isArray(ids) && ids.includes(id) ? id : null;
}
