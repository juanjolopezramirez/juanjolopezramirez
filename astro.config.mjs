import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import { esClaveSecreta, limpiarUrl, revisarVariables } from './src/scripts/portal/estado.js';
import { politicaDeContenido } from './tools/politica-contenido.mjs';
import { idiomasApagados } from './tools/idiomas-apagados.mjs';
import { IDIOMAS_ACTIVOS, IDIOMA_RESPALDO } from './src/i18n/activos.js';
import { rutasMovidas } from './src/i18n/rutas.js';
import { LANGS } from './src/i18n/ui.js';
import { revisarTiposTaller } from './tools/revisar-tipos-taller.mjs';

// Cada bloque del libro trae sus cinco partes (datos, web, PDF, editor y pruebas), o nada compila.
await revisarTiposTaller();

// ---------------------------------------------------------------
// EL PORTAL «ÁLEF»: las dos variables se revisan ANTES de compilar.
// Todo lo que empieza por PUBLIC_ viaja dentro del JS publicado: una clave
// secreta puesta ahi por error se leeria desde el navegador aunque el codigo la
// ignore. Si hay algo mal, la compilacion se PARA con una frase clara (y sin
// repetir el valor). Sin ninguna de las dos, todo sigue: el portal sale «apagado».
// Detalle en PORTAL.md y en src/scripts/portal/estado.js → revisarVariables.
// ---------------------------------------------------------------
let supabaseUrl = '';
let gameSupabaseUrl = '';
{
  const env = loadEnv(process.env.NODE_ENV || 'production', process.cwd(), 'PUBLIC_');
  const r = revisarVariables(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_ANON_KEY);
  if (!r.ok) throw new Error('\n\n  PORTAL ÁLEF: ' + r.motivo + '\n  Corrige el archivo .env (o los Secrets de GitHub) y vuelve a compilar.\n');
  // Y CUALQUIER otra PUBLIC_ con una clave secreta tambien para todo (se dice el nombre, nunca el valor).
  const secretas = Object.keys(env).filter((k) => esClaveSecreta(String(env[k]).trim()));
  if (secretas.length) throw new Error('\n\n  PORTAL: ' + secretas.join(', ') + ' tiene una clave SECRETA de Supabase. Nada que empiece por PUBLIC_ puede llevarla: se publicaria. Quitala y, como ya se vio, generala de nuevo en Supabase.\n');
  if (r.ok && !r.vacio) supabaseUrl = limpiarUrl(env.PUBLIC_SUPABASE_URL);   // para la politica de contenido (connect-src)
  const gameUrl = env.PUBLIC_UMS_SUPABASE_URL?.trim();
  const gameKey = env.PUBLIC_UMS_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (gameUrl || gameKey) {
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(gameUrl ?? '') || !/^sb_publishable_[\w-]+$/.test(gameKey ?? '')) {
      throw new Error('Un mismo sentir requiere la URL HTTPS y la clave publicable del Supabase del juego.');
    }
    gameSupabaseUrl = new URL(gameUrl).origin;
    if (gameSupabaseUrl === supabaseUrl && env.PUBLIC_UMS_SHARED_PROJECT !== 'true') {
      throw new Error('Activa el modo compartido de Un mismo sentir después de aplicar el aislamiento de invitados del portal.');
    }
  }
}

// ---------------------------------------------------------------
// Una URL por idioma EN VIVO: /es/, /en/ (src/i18n/activos.js). pt, fr e it estan
// traducidos pero apagados: sus direcciones viejas solo llevan al español
// (tools/idiomas-apagados.mjs).
//
// GITHUB PAGES — lee esto antes de publicar:
//
//   A) Dominio propio (juanjolopezramirez.com)  → deja `base` como está.
//   B) Repo llamado <usuario>.github.io          → deja `base` como está.
//   C) Cualquier otro nombre de repo             → el sitio vive en
//      https://<usuario>.github.io/<repo>/ y HAY QUE poner:
//
//        base: '/<nombre-del-repo>/',
//
//      Sin eso, las imágenes y los enlaces apuntan a la raíz y no cargan.
// ---------------------------------------------------------------
export default defineConfig({
  site: 'https://juanjolopezramirez.com',
  base: '/',
  // Primero las paginas de los idiomas apagados (tools/idiomas-apagados.mjs); DESPUES la politica de
  // contenido (CSP) de cada pagina, tambien de esas (tools/politica-contenido.mjs). El orden importa.
  // Y las direcciones viejas de las secciones que cambiaron de slug (i18n/rutas.js): /es/writing/ → /es/recursos/.
  integrations: [
    idiomasApagados({ activos: IDIOMAS_ACTIVOS, apagados: LANGS.filter((l) => !IDIOMAS_ACTIVOS.includes(l)), respaldo: IDIOMA_RESPALDO, movidas: rutasMovidas(LANGS, IDIOMAS_ACTIVOS, IDIOMA_RESPALDO) }),
    politicaDeContenido({ supabase: supabaseUrl, juego: gameSupabaseUrl })
  ],
  i18n: {
    defaultLocale: 'es',
    locales: [...IDIOMAS_ACTIVOS],
    routing: { prefixDefaultLocale: true }
  },
  build: {
    format: 'directory',
    // La hoja de estilos va DENTRO de cada pagina y no en /_astro/. GitHub
    // Pages guarda el HTML diez minutos y cada publicacion cambia el nombre
    // del CSS: un HTML guardado pedia una hoja que ya no existia y la pagina
    // salia sin estilos. Dentro, HTML y estilos llegan siempre juntos.
    inlineStylesheets: 'always'
  },
  // Las letras van siempre como archivo: la politica de contenido no deja letras escritas en «data:»
  vite: { build: { assetsInlineLimit: (archivo) => (/\.woff2?$/.test(archivo) ? false : undefined) } }
});
