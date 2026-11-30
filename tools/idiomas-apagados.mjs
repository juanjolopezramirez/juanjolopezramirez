/* LOS IDIOMAS APAGADOS (2026-11-30): sus direcciones viejas no se rompen.

   El portugues, el frances y el italiano siguen traducidos en el codigo, pero ya no salen en vivo
   (src/i18n/activos.js → IDIOMAS_ACTIVOS). Ninguna pagina se arma para ellos. Pero /pt/about/, /fr/writing/#ahava
   o /it/portal/ pueden estar guardados en un buscador, en un mensaje o en un marcador. Asi que, al terminar de
   compilar, aqui se deja en CADA direccion que tenia un idioma apagado una pagina minima que lleva a la MISMA en
   español:

     · <link rel="canonical"> a la de español y `noindex`: el buscador se queda con la buena;
     · un guion de archivo (/idioma-apagado.js, en public/) que lleva conservando la ?busqueda y el #ancla
       (el regreso de Google al portal, el libro de /writing/#ahava, el libro privado de /vista/#k=…);
     · sin JavaScript, un <meta refresh> dentro de <noscript> (sin el #ancla) y un enlace visible;
     · ningun guion escrito en la pagina: la politica de contenido (politica-contenido.mjs, que corre DESPUES de
       esta) le pone su regla igual que a las demas.

   Que direcciones: las que hay en TODOS los idiomas en vivo (las de src/pages/[lang]/; la del juego, que solo
   existe en /es/, no cuenta). Si un idioma apagado ya tiene una pagina de verdad, la compilacion se PARA: el
   interruptor se salto en algun getStaticPaths. */
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GUION = '/idioma-apagado.js';

const escapar = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* «about/index.html» → «/es/about/»; «index.html» → «/es/» */
export function destinoDe(relativa, respaldo = 'es') {
  const dir = relativa.replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '');
  if (dir && !/^[a-z0-9-]+(\/[a-z0-9-]+)*\/?$/.test(dir)) throw new Error(`direccion rara: ${relativa}`);
  return `/${respaldo}/${dir ? dir.replace(/\/?$/, '/') : ''}`;
}

/* La pagina de redireccion de UNA direccion. `destino` es la ruta en español («/es/about/»); `sitio` el dominio. */
export function paginaDeRedireccion(destino, sitio = '') {
  if (!/^\/[a-z]{2}\/([a-z0-9-]+\/)*$/.test(destino)) throw new Error(`destino raro: ${destino}`);
  const absoluta = `${String(sitio).replace(/\/+$/, '')}${destino}`;
  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="theme-color" content="#263B28">',
    '<title>Juan José López Ramírez</title>',
    `<link rel="canonical" href="${escapar(absoluta)}">`,
    '<link rel="icon" href="/assets/logos/mark-icon.svg" type="image/svg+xml">',
    `<script src="${GUION}"></script>`,
    `<noscript><meta http-equiv="refresh" content="0; url=${escapar(destino)}"></noscript>`,
    '<style>html,body{margin:0;background:#263B28;color:#F1EFE9}body{min-height:100vh;display:grid;place-items:center;padding:1.5rem;box-sizing:border-box;font:400 1rem/1.5 system-ui,sans-serif;text-align:center}p{margin:0 0 .8rem}a{color:#F1EFE9;text-underline-offset:.2em}</style>',
    '</head>',
    '<body>',
    `<main><p>Esta página ahora está en español.</p><p><a href="${escapar(destino)}">Ir a la página</a></p></main>`,
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

async function paginas(dir, base = dir) {
  const salida = [];
  let entradas = [];
  try { entradas = await readdir(dir, { withFileTypes: true }); } catch (e) { return salida; }
  for (const e of entradas) {
    const r = path.join(dir, e.name);
    if (e.isDirectory()) salida.push(...await paginas(r, base));
    else if (e.name === 'index.html') salida.push(path.relative(base, r).split(path.sep).join('/'));
  }
  return salida;
}

const existe = async (f) => { try { await stat(f); return true; } catch (e) { return false; } };

/* La integracion de Astro. Va ANTES de politicaDeContenido en astro.config.mjs. */
export function idiomasApagados({ activos, apagados, respaldo = 'es' }) {
  let sitio = '';
  return {
    name: 'idiomas-apagados',
    hooks: {
      'astro:config:done': ({ config }) => { sitio = String(config.site || ''); },
      'astro:build:done': async ({ dir, logger }) => {
        if (!apagados.length) return;
        const raiz = fileURLToPath(dir);
        if (!await existe(path.join(raiz, GUION.slice(1)))) throw new Error(`\n\n  IDIOMAS APAGADOS: falta public${GUION}\n`);
        /* Las direcciones que tienen todos los idiomas en vivo */
        const listas = await Promise.all(activos.map((l) => paginas(path.join(raiz, l))));
        const comunes = listas.length ? listas[0].filter((p) => listas.every((ls) => ls.includes(p))) : [];
        if (!comunes.length) throw new Error('\n\n  IDIOMAS APAGADOS: no encontre paginas en los idiomas en vivo\n');
        let n = 0;
        for (const l of apagados) {
          const reales = await paginas(path.join(raiz, l));
          if (reales.length) throw new Error(`\n\n  IDIOMAS APAGADOS: «${l}» esta apagado (src/i18n/activos.js) pero tiene paginas de verdad (${reales[0]}). Algun getStaticPaths usa LANGS en vez de IDIOMAS_ACTIVOS.\n`);
          for (const rel of comunes) {
            const f = path.join(raiz, l, rel);
            await mkdir(path.dirname(f), { recursive: true });
            await writeFile(f, paginaDeRedireccion(destinoDe(rel, respaldo), sitio));
            n++;
          }
        }
        logger.info(`${n} paginas de redireccion para ${apagados.join(', ')} (llevan al español)`);
      }
    }
  };
}
