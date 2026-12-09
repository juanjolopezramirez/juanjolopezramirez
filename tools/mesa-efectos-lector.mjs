/* PRUEBA EN NAVEGADOR: los efectos de los botones del libro en el lector (etapa E2, pendientes/efectos-botones/plan-2026-12-08.md).
     npm run dev                      (en otra terminal, en el puerto 4321)
     node tools/mesa-efectos-lector.mjs
   Variables: BASE (http://127.0.0.1:4321), NAVEGADOR (por omision el chromium de Playwright; "msedge" usa Edge), PLAYWRIGHT_CORE (ruta de
   playwright-core si no esta instalado aqui), SHOTS (carpeta de las capturas; sin ella no se guardan), SOLO (letras de las partes a correr,
   p. ej. "AB"). Sale con codigo 1 si algo falla.

   Arma DOS libros de prueba dibujados aqui mismo (paginas con papel claro, oscuro y de color; botones de copiar un texto, copiar un
   prompt y abrir una pagina web, de varios aspectos, con los enlaces que escribe el Taller de verdad: lector/botonEnPdf.js):
     «efectos»  con `ef` en cada boton (los de ahora), mas una pagina de botones de antes y una con 45 botones de enlace
     «viejo»    sin `ef` en ninguno (un libro de antes)
   y los abre en el lector del enlace privado (/es/vista/?demo, en memoria) y en el de Recursos (/es/recursos/#ahava, con las
   imagenes y el pages.json de ese libro cambiados en la red por los de prueba).

   A. Reposo: la instruccion al lado de cada boton (letra, sitio, sin pisar el texto de la hoja ni salirse de ella), anillos que salen
      una vez, el nombre de cada boton para quien no ve; en el telefono dice «Toca»; capturas de dia y de noche (tema del lector) con
      papel claro, oscuro y de color, a 1280 y 390 px.
   B. Anillos: CADA vez que llega la hoja (volver a leerla los repite; reencuadernar la misma hoja no), en orden de lectura, se callan al tocar la hoja; el brillo quieto.
   C. Zona de toque: 24 x 24 px como minimo y ninguna zona pisa a otra.
   D. Respuestas: copiar un texto, copiar un prompt y abrir una pagina web (la instruccion se va, queda la respuesta 3 s y una sola
      voz para quien no ve); si no se puede copiar, la instruccion se queda.
   E. Menos movimiento, colores forzados y el teclado (Tab, foco visible, Enter).
   F. Un libro de antes no cambia: ni una capa, ni un nombre distinto, ni el modulo nuevo en la red.
   G. Decision 3 de E1: un boton de enlace de un libro nuevo (ahora por /ir/) abre en otra pestaña en los dos lectores, su gemelo cae
      donde debe y el tope de 40 gemelos por hoja no deja sin enlace a los demas. */
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';

const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(PW ? (PW.startsWith('file:') ? PW : pathToFileURL(PW).href) : 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:4321', SHOTS = process.env.SHOTS || '', SOLO = (process.env.SOLO || 'ABCDEFGH').toUpperCase();
const NAVEGADOR = process.env.NAVEGADOR === undefined ? 'chromium' : process.env.NAVEGADOR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const raiz = new URL('../', import.meta.url);
const B = await import(new URL('src/scripts/lector/botonEnPdf.js', raiz).href);

const nav = await chromium.launch({ headless: true, ...(NAVEGADOR && NAVEGADOR !== 'chromium' ? { channel: NAVEGADOR } : {}) });
const fallos = []; let bien = 0;
const verifica = (c, m, d) => { if (c) bien++; else fallos.push(d === undefined ? m : `${m} :: ${JSON.stringify(d)}`); console.log(c ? '  ok ' : '  MAL', m, c ? '' : JSON.stringify(d)); };
const errores = [];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/* ============================== LOS LIBROS DE PRUEBA ============================== */
const W = 900, RATIO = 0.7069, H = Math.round(W / RATIO), M = 117;      // la hoja (como las del Taller: 148 x 210 mm a 900 px de ancho)
const PAPELES = { claro: '#f6f3ea', oscuro: '#1d2e1f', crema: '#f7e9a8', salmon: '#f3c6b4', pizarra: '#7d93b8' };
const TINTA = { claro: '#23302a', oscuro: '#e8e4d8', crema: '#2a2412', salmon: '#3a1a10', pizarra: '#0e1a2e' };
const COPIA_TEXTO = 'Antes de nacer ya eras conocido.';
const COPIA_PROMPT = 'Actúa como un tutor paciente y explícame Juan 15 con palabras sencillas.';
const PARRAFO = 'Jesús habló de la vid y las ramas. Una rama no hace fuerza para dar fruto. Solo se queda pegada a la vid, y el fruto llega.';
const PARRAFO2 = 'No hace falta saber orar bonito. Dios no corrige la ortografía de tus oraciones. Escucha el corazón que hay detrás.';

/* El boton de un estilo sobre un papel: sus colores (los que pondria el Taller) */
function colores(estilo, papel) {
  const osc = papel === 'oscuro' || papel === 'pizarra';
  if (estilo === 'duolingo') return { f: '#58cc02', c: '#10240a', s: '#46a302' };
  if (estilo === 'contorno') return { f: '', c: TINTA[papel] };
  if (estilo === 'pildora') return { f: osc ? '#8fc9a6' : '#2f6b4e', c: osc ? '#10241a' : '#ffffff' };
  return { f: osc ? '#e8e4d8' : '#263b28', c: osc ? '#1b261e' : '#f1efe9' };
}
const B_ALTO = 54, B_FS = 23, B_LH = 6;
/* Las paginas del libro «efectos». Cada boton: id, cat (texto | prompt | web), estilo, texto, align, ef, y lo que cambie del normal. */
const REAL_TEXTO = 'Christmas with The Chosen: Holy Night';
/* El aspecto del boton real, tal como esta en el libro del dueño; `ai` lo agrega el Taller al volver a sacar el PDF (etapa E3) */
const ASPECTO_REAL = { e: 'duolingo', f: '#131732', c: '#ffffff', s: '#272f66', lh: 0.0063, rr: 0.01008, n: 1, x: REAL_TEXTO, i: 'video', l: 'izq', fu: 'Young Serif', fs: 0.01755, pf: '#fbfdff', ef: 0, ai: 1 };
const btn = (id, cat, estilo, texto, o = {}) => ({ t: 'b', id, cat, estilo, texto, align: 'izq', ef: 0, ...o });
const para = (s) => ({ t: 'p', s });
const PAGINAS = [
  { tapa: '#6b2d3a', items: [{ t: 'h', s: 'Efectos' }, para('Libro de prueba')] },
  { papel: 'claro', items: [{ t: 'h', s: 'Hablar con Dios' }, para(PARRAFO2), btn('c1', 'texto', 'relleno', 'Copiar la oración'), para('Guárdala y léela en la mañana. Es tuya. Si quieres estudiar más, una IA puede ayudarte.'), btn('c2', 'prompt', 'duolingo', 'Estudiar Juan 15', { n: 1 }), para(PARRAFO), btn('c3', 'web', 'contorno', 'Ver el mapa de Galilea'), btn('c4', 'texto', 'pildora', 'La oración de la noche', { align: 'centro' })] },
  { papel: 'oscuro', items: [{ t: 'h', s: 'La noche' }, para(PARRAFO2), btn('d1', 'texto', 'relleno', 'Copiar la oración'), para('Guárdala y léela en la mañana. Es tuya. Si quieres estudiar más, una IA puede ayudarte.'), btn('d2', 'prompt', 'duolingo', 'Estudiar Juan 15', { n: 1 }), para(PARRAFO), btn('d3', 'web', 'contorno', 'Ver el mapa de Galilea'), btn('d4', 'texto', 'pildora', 'La oración de la noche', { align: 'centro' })] },
  { papel: 'crema', items: [{ t: 'h', s: 'Papel crema' }, para(PARRAFO2), btn('e1', 'texto', 'relleno', 'Copiar la oración'), para(PARRAFO), btn('e2', 'prompt', 'pildora', 'Estudiar Juan 15'), para(PARRAFO2), btn('e3', 'web', 'contorno', 'Ver el mapa de Galilea')] },
  { papel: 'salmon', items: [{ t: 'h', s: 'Papel salmón' }, para(PARRAFO2), btn('f1', 'texto', 'relleno', 'Copiar la oración'), para(PARRAFO), btn('f2', 'prompt', 'duolingo', 'Estudiar Juan 15', { n: 1 }), para(PARRAFO2), btn('f3', 'web', 'contorno', 'Ver el mapa de Galilea')] },
  { papel: 'pizarra', items: [{ t: 'h', s: 'Papel pizarra' }, para(PARRAFO2), btn('g1', 'texto', 'relleno', 'Copiar la oración'), para(PARRAFO), btn('g2', 'prompt', 'duolingo', 'Estudiar Juan 15', { n: 1 }), para(PARRAFO2), btn('g3', 'web', 'contorno', 'Ver el mapa de Galilea')] },
  { papel: 'claro', items: [{ t: 'h', s: 'Apretado' }, para(PARRAFO2), btn('h1', 'texto', 'relleno', 'Copiar uno', { sep: 10 }), btn('h2', 'texto', 'relleno', 'Copiar dos'), para(PARRAFO), btn('h3', 'texto', 'relleno', 'A la derecha', { align: 'der' }), para(PARRAFO2), btn('h4', 'prompt', 'relleno', 'Un boton que ocupa casi todo el ancho de la columna de texto', { ancho: 0.97 }), para(PARRAFO), btn('h5', 'web', 'relleno', 'Chico', { alto: 30, fs: 14, ancho: 0.2 })] },
  { papel: 'claro', items: [{ t: 'h', s: 'De antes' }, para(PARRAFO2), btn('v1', 'texto', 'duolingo', 'Copiar la frase', { n: 1, ef: null }), para(PARRAFO), btn('v2', 'web', 'duolingo', 'Abrir un enlace', { n: 1, ef: null }), para(PARRAFO2), btn('v3', 'texto', 'relleno', 'Copiar (sin escalón)', { ef: null })] },
  { papel: 'claro', items: [{ t: 'h', s: 'Apagados' }, para(PARRAFO2), btn('k1', 'texto', 'relleno', 'Sin instrucción', { ef: 1 }), para(PARRAFO), btn('k2', 'texto', 'relleno', 'Sin anillos', { ef: 2 }), para(PARRAFO2), btn('k3', 'prompt', 'relleno', 'Ninguno de los dos', { ef: 3 })] },
  { papel: 'claro', items: [{ t: 'h', s: 'Muchos' }, { t: 'rejilla', n: 45 }] },
  { papel: 'claro', items: [{ t: 'h', s: 'Una hoja de relleno' }, para(PARRAFO)] },
  /* El caso real del dueño («Jesús es la Razón», pagina 13): UN boton Duolingo de abrir una pagina con el icono video que llena toda la columna (rect del enlace en la hoja) */
  { papel: 'claro', items: [{ t: 'h', s: 'Un boton muy ancho' }, para(PARRAFO2), { t: 'b', id: 'real', cat: 'web', estilo: 'duolingo', texto: REAL_TEXTO, n: 1, rect: { x: 0.2, y: 0.8156, w: 0.5982, h: 0.0403 }, ef: 0 }] },
  { papel: 'claro', items: [{ t: 'h', s: 'Hoja de al lado' }, para(PARRAFO)] },
  { tapa: '#4a2a4f', items: [{ t: 'h', s: 'Fin' }] }
];
const N = PAGINAS.length;

/* La hoja de una pagina en el navegador: la dibuja y devuelve su imagen, las cajas de los botones (0 a 1) y el texto (donde NO debe caer la instruccion) */
function dibujarEnNavegador(spec) {
  const out = [];
  for (const pg of spec.paginas) {
    const c = document.createElement('canvas'); c.width = spec.W; c.height = spec.H;
    const g = c.getContext('2d');
    g.fillStyle = pg.tapa || spec.papeles[pg.papel]; g.fillRect(0, 0, spec.W, spec.H);
    const tinta = pg.tapa ? '#f1efe9' : spec.tintas[pg.papel];
    const links = [], texto = [];
    let y = pg.tapa ? 560 : 170;
    const ancho = spec.W - 2 * spec.M;
    for (const it of pg.items) {
      if (it.t === 'h') { g.font = '400 64px Georgia, serif'; g.fillStyle = tinta; g.fillText(it.s, spec.M, y); texto.push({ x: spec.M / spec.W, y: (y - 52) / spec.H, w: g.measureText(it.s).width / spec.W, h: 64 / spec.H }); y += 92; continue; }
      if (it.t === 'p') {
        g.font = '400 23px Georgia, serif'; g.fillStyle = tinta;
        let linea = '';
        const volcar = () => { if (!linea) return; g.fillText(linea, spec.M, y); texto.push({ x: spec.M / spec.W, y: (y - 21) / spec.H, w: g.measureText(linea).width / spec.W, h: 28 / spec.H }); y += 38; linea = ''; };
        for (const w of it.s.split(' ')) { const t = linea ? linea + ' ' + w : w; if (g.measureText(t).width > ancho) { volcar(); linea = w; } else linea = t; }
        volcar(); y += 14; continue;
      }
      const caja = (id, x0, y0, w, alto, fs, n, estilo, texto2, col, lh, r) => {
        if (lh) { g.fillStyle = col.s; g.beginPath(); g.roundRect(x0, y0 + lh, w, alto, r); g.fill(); }
        if (estilo === 'contorno') { g.strokeStyle = col.c; g.lineWidth = 2; g.beginPath(); g.roundRect(x0 + 1, y0 + 1, w - 2, alto - 2, r); g.stroke(); }
        else { g.fillStyle = col.f; g.beginPath(); g.roundRect(x0, y0, w, alto, r); g.fill(); }
        g.fillStyle = col.c; g.font = `${n ? 700 : 400} ${fs}px Georgia, serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
        g.fillText(texto2, x0 + w / 2, y0 + alto / 2 + 1); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
        links.push({ id, x: x0 / spec.W, y: y0 / spec.H, w: w / spec.W, h: alto / spec.H });
      };
      if (it.t === 'b') {
        const alto = it.alto || spec.alto, fs = it.fs || spec.fs, col = spec.col[it.id], lh = it.estilo === 'duolingo' ? spec.lh : 0;
        g.font = `${it.n ? 700 : 400} ${fs}px Georgia, serif`;
        if (it.rect) {
          const r = it.rect, y0 = Math.round(r.y * spec.H), alto0 = Math.round(r.h * spec.H), w0 = Math.round(r.w * spec.W), x1 = Math.round(r.x * spec.W);
          caja(it.id, x1, y0, w0, alto0, Math.round(0.01755 * spec.H), 1, 'duolingo', it.texto, spec.col[it.id], Math.round(0.0063 * spec.H), 8);
          continue;
        }
        const w = it.ancho ? Math.round(ancho * it.ancho) : Math.min(ancho, Math.round(g.measureText(it.texto).width + 2.4 * fs + (it.cat === 'texto' || it.cat === 'prompt' ? 0 : 0)));
        const x0 = it.align === 'centro' ? Math.round((spec.W - w) / 2) : it.align === 'der' ? spec.W - spec.M - w : spec.M;
        const r = it.estilo === 'pildora' ? alto / 2 : it.estilo === 'duolingo' ? 18 : Math.round(0.45 * fs);
        y += it.sep === undefined ? 12 : it.sep;
        caja(it.id, x0, y, w, alto, fs, it.n, it.estilo, it.texto, col, lh, r);
        y += alto + lh + 44;
        continue;
      }
      if (it.t === 'rejilla') {
        for (let k = 0; k < it.n; k++) {
          const col = k % 3, fila = Math.floor(k / 3), w = 200, x0 = spec.M + col * 233, y0 = y + fila * 38;
          caja('r' + k, x0, y0, w, 30, 14, 0, 'relleno', 'Enlace ' + (k + 1), spec.col.r, 0, 6);
        }
        y += Math.ceil(it.n / 3) * 38 + 20;
      }
    }
    out.push({ url: c.toDataURL('image/jpeg', 0.9), links, texto });
  }
  return out;
}

/* La pagina que dibuja (un about:blank) y lo que construye Node con eso: los enlaces de verdad */
const ctxBase = await nav.newContext({ viewport: { width: 1280, height: 800 } });
const dibujo = await ctxBase.newPage();
await dibujo.goto('about:blank');
const col = {};
for (const pg of PAGINAS) for (const it of pg.items || []) if (it.t === 'b') col[it.id] = it.id === 'real' ? { f: '#131732', c: '#ffffff', s: '#272f66' } : colores(it.estilo, pg.papel);
col.r = colores('relleno', 'claro');
const hechas = await dibujo.evaluate(`(${dibujarEnNavegador.toString()})(${JSON.stringify({ paginas: PAGINAS, papeles: PAPELES, tintas: TINTA, W, H, M, alto: B_ALTO, fs: B_FS, lh: B_LH, col })})`);

/* Los enlaces como los escribe el Taller. `viejo`: sin `ef` en ninguno. */
function hojasDe(viejo) {
  return hechas.map((h, i) => {
    const pg = PAGINAS[i], papel = pg.papel ? PAPELES[pg.papel] : null, items = (pg.items || []).filter((x) => x.t === 'b');
    const links = h.links.map((L) => {
      const it = items.find((x) => x.id === L.id) || { id: L.id, cat: 'web', estilo: 'relleno', texto: 'Enlace', ef: 0, alto: 30, fs: 14 };
      const cc = col[L.id] || col.r, alto = it.alto || B_ALTO, fs = it.fs || B_FS;
      const a = { e: it.estilo === 'pildora' ? 'pildora' : it.estilo, ...(cc.f ? { f: cc.f } : {}), c: cc.c, ...(it.estilo === 'duolingo' ? { s: cc.s, lh: B_LH / H } : {}), rr: it.estilo === 'pildora' ? 1 : (it.estilo === 'duolingo' ? 18 : Math.round(0.45 * fs)) / H, ...(it.n ? { n: 1 } : {}), x: it.texto, fu: 'Lora', fs: fs / H, ...(papel ? { pf: papel } : {}) };
      if (it.cat !== 'web') a.k = it.cat === 'prompt' ? 'Prompt copiado' : 'Copiado';
      if (it.cat === 'prompt') a.q = 'p';
      if (!viejo && it.ef !== null) a.ef = it.ef;
      if (it.id === 'real') Object.assign(a, ASPECTO_REAL, viejo ? { ef: undefined, ai: undefined } : {});
      const href = it.cat === 'web' ? B.enlaceDeIr('https://example.com/' + L.id, a) : B.enlaceDeCopiaConAspecto(it.cat === 'prompt' ? COPIA_PROMPT : COPIA_TEXTO, a);
      return { x: L.x, y: L.y, w: L.w, h: L.h, href };
    });
    const hoja = { text: [...(pg.items || []).filter((x) => x.t === 'h' || x.t === 'p').map((x) => x.s)].join(' ') };
    if (links.length) hoja.links = links;
    if (i > 0 && i < N - 1) hoja.folio = i;
    if (pg.tapa) hoja.tapa = pg.tapa;
    return hoja;
  });
}
const urls = hechas.map((h) => h.url);
const textoDe = hechas.map((h) => h.texto);
const HOJAS = { nuevo: hojasDe(false), viejo: hojasDe(true) };

/* Las dos formas de abrir un libro: el enlace privado (en memoria, sin base) y Recursos (la red cambiada) */
const TOKENS = { nuevo: 'Q'.repeat(43), viejo: 'U'.repeat(43) };
const bytea = (t) => { const bin = Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/') + '=', 'base64'); return '\\x' + createHash('sha256').update(bin).digest('hex'); };
const archivos = {};
urls.forEach((u, i) => { archivos[`ed/p${String(i + 1).padStart(3, '0')}-900.webp`] = u; archivos[`ed/p${String(i + 1).padStart(3, '0')}-1600.webp`] = u; });
const copiaDemo = () => JSON.stringify({
  ediciones: ['nuevo', 'viejo'].map((k) => ({ id: 'ed-' + k, obraId: null, titulo: 'Efectos ' + k, idioma: 'es', paginas: N, ratio: RATIO, blando: false, hojas: HOJAS[k], ficha: {}, carpeta: 'ed/' })),
  enlaces: ['nuevo', 'viejo'].map((k) => ({ hash: bytea(TOKENS[k]), vence: new Date(Date.now() + 864e5).toISOString(), revocado: false, edicionId: 'ed-' + k, vistas: 0 })),
  archivos
});

/* ============================== EL NAVEGADOR ============================== */
const contextos = [];
async function contexto({ ancho = 1280, alto = 800, tema = 'claro', quieto = false, forzado = false, tactil = false, dsf = 1, pausar = false } = {}) {
  const ctx = await nav.newContext({
    viewport: { width: ancho, height: alto }, deviceScaleFactor: dsf, hasTouch: tactil, isMobile: tactil,
    reducedMotion: quieto ? 'reduce' : 'no-preference', ...(forzado ? { forcedColors: 'active' } : {}), serviceWorkers: 'block',
    permissions: ['clipboard-read', 'clipboard-write']
  });
  await ctx.addInitScript(`try { localStorage.setItem('jlr:tema', ${JSON.stringify(tema)}); } catch (e) {}
    window.__vistaDemo = ${copiaDemo()};
    window.__anillos = { creados: 0, porHoja: {} }; window.__tintes = 0; window.__pausarAnillos = ${pausar};
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('eb-tinte')) window.__tintes++; else if (n.classList && n.classList.contains('eb-anillo')) { if (window.__pausarAnillos) n.getAnimations().forEach((a) => a.pause()); window.__anillos.creados++; const pg = n.closest('.flip__page'); const k = pg ? Array.from(pg.parentElement.children).indexOf(pg) + ':' + (pg.dataset.i || '') : '?'; window.__anillos.porHoja[k] = (window.__anillos.porHoja[k] || 0) + 1; } }).observe(document, { childList: true, subtree: true });`);
  await ctx.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>ok</title>ok' }));
  /* Recursos: las imagenes y el pages.json de «ahava» son los de prueba (las hojas de arriba; Recursos solo lee las 11 primeras: «Muchos» y su relleno van antes del caso del dueño) */
  await ctx.route(/\/books\/ahava\/es\/.*/, (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('pages.json')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(HOJAS.nuevo) });
    const m = /\/(\d\d)-(\d+)\.jpg$/.exec(u.pathname);
    if (m) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: Buffer.from(urls[Number(m[1]) - 1].split(',')[1], 'base64') });
    return r.continue();
  });
  contextos.push(ctx);
  return ctx;
}
const peticiones = [];
async function abrirLibro(ctx, { libro = 'nuevo', pagina = 1, via = 'privado', espera = 2600 } = {}) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message.slice(0, 300)));
  p.on('request', (r) => peticiones.push(r.url()));
  if (via === 'privado') await p.goto(`${BASE}/es/vista/?demo#k=${TOKENS[libro]}&p=${pagina}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  else await p.goto(`${BASE}/es/recursos/#ahava&p=${pagina}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('.flip__page img', { state: 'attached', timeout: 120000 });
  await p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await p.waitForTimeout(espera);
  /* El libro puede estar aun deslizandose (la camara del telefono): se espera a que sus botones dejen de moverse */
  await p.evaluate(() => new Promise((ok) => {
    const tomar = () => Array.from(document.querySelectorAll('[data-eb]')).map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0 && b.right > 0 && b.left < innerWidth).slice(0, 3).map((b) => Math.round(b.left * 10) + ':' + Math.round(b.top * 10)).join('|');
    let antes = tomar(), quietas = 0;
    const t = setInterval(() => { const ahora = tomar(); quietas = ahora === antes ? quietas + 1 : 0; antes = ahora; if (quietas >= 3) { clearInterval(t); ok(); } }, 150);
    setTimeout(() => { clearInterval(t); ok(); }, 6000);
  }));
  return p;
}
const quitarBarra = (p) => p.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());

/* Lo que hay en la pagina: cada hoja visible con sus botones, sus capas y sus medidas en px de la pantalla */
const medir = (p) => p.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
  const visible = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
  const hojas = Array.from(document.querySelectorAll('.flip__page')).filter((pg) => pg.offsetParent !== null || getComputedStyle(pg).display !== 'none').filter((pg) => { const b = pg.getBoundingClientRect(); return b.width > 50 && Math.min(b.right, innerWidth) - Math.max(b.left, 0) >= b.width * 0.5; });
  return hojas.map((pg) => {
    const todos = Array.from(pg.parentElement.children), idx = todos.indexOf(pg);
    const controles = Array.from(pg.querySelectorAll('[data-eb]')).map((c) => {
      const cs = getComputedStyle(c), sx = c.getBoundingClientRect().width / (c.offsetWidth || 1);
      const ext = ['t', 'r', 'b', 'l'].map((k) => (parseFloat(cs.getPropertyValue('--eb-' + k)) || 0) * sx);
      const b = r(c);
      return { cat: c.dataset.ebCat, etiqueta: c.getAttribute('aria-label'), tag: c.tagName, gemelo: c.classList.contains('flip__boton'), href: c.getAttribute('href'), rect: b, zona: { x: b.x - ext[3], y: b.y - ext[0], r: b.r + ext[1], b: b.b + ext[2] }, ext };
    });
    const dices = Array.from(pg.querySelectorAll('.flip__eb-dice')).map((d) => { const cs = getComputedStyle(d); return { cat: d.dataset.cat, lado: d.dataset.lado, alinea: d.dataset.alinea, dos: d.hasAttribute('data-envuelve'), texto: d.textContent, rect: r(d), visible: visible(d), listo: d.hasAttribute('data-listo'), estado: d.dataset.estado || '', color: cs.color, fs: cs.fontSize, tabindex: d.getAttribute('tabindex'), aria: d.getAttribute('aria-hidden') }; });
    return { idx, rect: r(pg), controles, dices, anillos: pg.querySelectorAll('.eb-anillo').length, enlaces: Array.from(pg.querySelectorAll('.flip__link')).map((a) => ({ tag: a.tagName, gemelo: a.classList.contains('flip__boton'), href: a.getAttribute('href'), target: a.getAttribute('target'), rect: r(a), rel: a.getAttribute('rel'), eb: a.hasAttribute('data-eb') })) };
  });
});
const sol = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
const foto = async (p, nombre, clip) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${nombre}.png`, ...(clip ? { clip } : {}) }); };
/* Congela los anillos a `ms` despues de empezar (todos a la vez), para las capturas */
const congelar = (p, ms) => p.evaluate((t) => { for (const a of document.getAnimations()) { const el = a.effect && a.effect.target; if (el && el.classList && el.classList.contains('eb-anillo')) { a.pause(); a.currentTime = (a.effect.getTiming().delay || 0) + t; } } }, ms);
const cuantosAnillos = (p) => p.evaluate(() => document.querySelectorAll('.eb-anillo').length);
const sinCapas = (p) => p.evaluate(() => ({ eb: document.querySelectorAll('.flip__eb').length, dice: document.querySelectorAll('.flip__eb-dice').length, datos: document.querySelectorAll('[data-eb]').length }));

/* ============================== A. REPOSO ============================== */
if (SOLO.includes('A')) {
  console.log('A. Reposo: la instruccion, su sitio, el nombre de cada boton');
  const ctx = await contexto();
  const p = await abrirLibro(ctx, { pagina: 1 });
  const hojas = await medir(p);
  verifica(hojas.length === 2, 'un pliego: dos hojas a la vista', hojas.length);
  const todos = hojas.flatMap((h) => h.controles.map((c) => ({ ...c, hoja: h })));
  verifica(todos.length === 8, 'ocho botones con efectos en el pliego (4 + 4)', todos.length);
  const esperadas = { texto: 'Haz clic para copiar', prompt: 'Haz clic para copiar el prompt', web: 'Haz clic para abrir la página web' };
  const dichas = hojas.flatMap((h) => h.dices);
  verifica(dichas.length === 8 && dichas.every((d) => d.visible && d.listo), 'las ocho instrucciones se ven (al llegar la hoja)', dichas.map((d) => [d.cat, d.visible, d.listo]));
  verifica(dichas.every((d) => d.texto === esperadas[d.cat]), 'dicen «Haz clic para copiar», «…copiar el prompt», «…abrir la página web»', dichas.map((d) => d.texto));
  verifica(dichas.every((d) => d.tabindex === '-1' && d.aria === 'true'), 'la instruccion no es parada de Tab ni se oye (aria-hidden, tabindex -1)');
  verifica(dichas.every((d) => parseFloat(d.fs) >= 10 && parseFloat(d.fs) <= 13.5), 'su letra mide de 10 a 13,5 px (1,1 veces la del cuerpo)', dichas.map((d) => d.fs));
  const nombres = todos.map((c) => c.etiqueta);
  verifica(nombres.includes('Copiar la oración') && nombres.includes('Estudiar Juan 15. Copia el prompt') && nombres.includes('La oración de la noche. Copia el texto') && nombres.some((n) => /^Ver el mapa de Galilea\. Abre example\.com en otra pestaña$/.test(n)), 'nombres: «Copiar la oración», «Estudiar Juan 15. Copia el prompt», «…Copia el texto», «Ver el mapa… Abre example.com en otra pestaña»', nombres);
  /* Ninguna instruccion pisa el texto de su hoja ni se sale de ella */
  for (const h of hojas) {
    const i = Math.round(h.idx), nHoja = [1, 2][hojas.indexOf(h)];
    const texto = textoDe[nHoja].map((t) => ({ x: h.rect.x + t.x * h.rect.w, y: h.rect.y + t.y * h.rect.h, r: h.rect.x + (t.x + t.w) * h.rect.w, b: h.rect.y + (t.y + t.h) * h.rect.h }));
    for (const d of h.dices) {
      const dentro = d.rect.x >= h.rect.x - 1 && d.rect.r <= h.rect.r + 1 && d.rect.y >= h.rect.y - 1 && d.rect.b <= h.rect.b + 1;
      verifica(dentro, `la instruccion «${d.cat}» (${d.lado}${d.dos ? ', dos renglones' : ''}) queda dentro de la hoja ${nHoja}`, { d: d.rect, h: h.rect });
      const pisa = texto.filter((t) => sol(d.rect, t) > 4);
      verifica(pisa.length === 0, `la instruccion «${d.cat}» (${d.lado}) de la hoja ${nHoja} no pisa el texto de la hoja`, pisa.length);
    }
  }
  await quitarBarra(p);
  await foto(p, '1280-dia-reposo-papel-claro-y-oscuro');
  /* Los anillos, a medio camino */
  await p.close();
  /* los anillos nacen en pausa y se sueltan a los 420 ms cuando la pagina ya se asento (el libro se abre girando) */
  const ctxP = await contexto({ pausar: true });
  const q = await abrirLibro(ctxP, { pagina: 1, espera: 300 });
  await q.waitForFunction(() => document.querySelectorAll('.eb-anillo').length >= 8, null, { timeout: 8000 }).catch(() => {});
  await q.waitForTimeout(3000);
  await congelar(q, 420);
  verifica((await cuantosAnillos(q)) >= 8, 'los anillos salen cuando llega la hoja', await cuantosAnillos(q));
  await quitarBarra(q);
  await foto(q, '1280-dia-anillos-420ms');
  const zonas = await medir(q);
  const cuadro = zonas[0].controles[0].rect;
  await foto(q, '1280-dia-anillos-zoom', { x: Math.max(0, cuadro.x - 40), y: Math.max(0, cuadro.y - 40), width: 420, height: 140 });
  await q.close();
  await ctx.close();
}

/* ============================== capturas de dia y de noche, 1280 y 390 ============================== */
async function capturas() {
  console.log('A. Capturas: tema del lector (dia y noche) x papel (claro, oscuro, de color) x 1280 y 390');
  for (const tema of ['claro', 'oscuro']) {
    const etq = tema === 'claro' ? 'dia' : 'noche';
    for (const [ancho, alto, tactil] of [[1280, 800, false], [390, 780, true]]) {
      const ctx = await contexto({ ancho, alto, tema, tactil, dsf: 2 });
      const paginas = ancho > 600 ? [[1, 'papel-claro-y-oscuro'], [3, 'papel-crema-y-salmon'], [5, 'papel-pizarra-y-apretado'], [7, 'de-antes-y-apagados']] : [[1, 'p1-claro'], [2, 'p2-oscuro'], [3, 'p3-crema'], [4, 'p4-salmon'], [5, 'p5-pizarra'], [6, 'p6-apretado'], [7, 'p7-de-antes'], [8, 'p8-apagados']];
      for (const [n, nombre] of paginas) {
        const p = await abrirLibro(ctx, { pagina: n, espera: 2600 });
        await quitarBarra(p);
        await p.waitForFunction(() => document.querySelectorAll('.eb-anillo').length > 0 || document.querySelectorAll('.flip__eb-dice[data-listo]').length > 0, null, { timeout: 6000 }).catch(() => {});
        /* La captura es AL REPOSO: los anillos ya acabaron y solo queda el brillo quieto y la instruccion */
        await p.waitForFunction(() => document.querySelectorAll('.eb-anillo').length === 0, null, { timeout: 12000 }).catch(() => {});
        await p.waitForTimeout(400);
        await foto(p, `${ancho}-${etq}-${nombre}`);
        if (ancho > 600 && n === 1) await foto(p, `${ancho}-${etq}-reposo-zoom`, { x: 220, y: 240, width: 860, height: 330 });
        if (ancho < 600) {
          const hojas = await medir(p);
          const h = hojas[0];
          if (h && h.dices.length) {
            const d = h.dices;
            verifica(d.every((x) => x.texto.startsWith(x.estado ? '' : 'Toca')), `390 ${etq} ${nombre}: dice «Toca para…» (tacto)`, d.map((x) => x.texto));
          }
        }
        await p.close();
      }
      await ctx.close();
    }
  }
}
if (SOLO.includes('A') && SHOTS) await capturas();

/* ============================== B. ANILLOS ============================== */
if (SOLO.includes('B')) {
  console.log('B. Anillos: CADA vez que llega la hoja (tambien al volver a leerla), en orden, no al reencuadernar, se callan al tocar; el brillo quieto');
  const ctx = await contexto();
  const p = await abrirLibro(ctx, { pagina: 1, espera: 200 });
  await p.waitForFunction(() => window.__anillos.creados >= 8, null, { timeout: 10000 }).catch(() => {});
  /* en orden: el retraso de cada anillo crece con la lectura (de arriba abajo; la hoja de la izquierda primero) */
  const orden = await p.evaluate(() => Array.from(document.querySelectorAll('.eb-anillo')).map((a) => { const an = document.getAnimations().find((x) => x.effect && x.effect.target === a); const pg = a.closest('.flip__page'); const ctrl = a.closest('.flip__eb'); return { y: ctrl.getBoundingClientRect().top, x: ctrl.getBoundingClientRect().left, delay: an ? an.effect.getTiming().delay : -1, izq: pg.classList.contains('--left') }; }));
  const porBoton = orden.reduce((m, o) => { const k = o.izq + ':' + Math.round(o.y); (m[k] = m[k] || []).push(o.delay); return m; }, {});
  const botones = Object.entries(porBoton).map(([k, v]) => ({ k, ini: Math.min(...v), v })).sort((a, b) => a.ini - b.ini);
  verifica(botones.length === 8 && botones.every((b) => b.v.length === 2), 'dos anillos por boton, ocho botones', botones.length);
  const secuencia = botones.map((b) => b.k.split(':')).map(([izq, y]) => [izq === 'true' ? 0 : 1, Number(y)]);
  const esperada = [...secuencia].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  verifica(JSON.stringify(secuencia) === JSON.stringify(esperada), 'salen en orden de lectura: la hoja de la izquierda, y de arriba abajo', secuencia);
  const paso = Math.min(420, 2300 / (botones.length - 1));
  verifica(botones.slice(1).every((b, i) => Math.abs(b.ini - botones[i].ini - paso) < 2), `el mismo paso entre un boton y otro (${Math.round(paso)} ms: el tren de un pliego no pasa de ~4,5 s)`, botones.map((b) => b.ini));
  verifica(Math.max(...orden.map((o) => o.delay)) + 1360 <= 4700, 'el ultimo anillo acaba antes de ~4,7 s', Math.max(...orden.map((o) => o.delay)));
  await p.waitForTimeout(8500);
  const total1 = await p.evaluate(() => window.__anillos.creados);
  verifica(total1 === 16, 'en la primera llegada, 16 anillos (2 por boton), y los que acabaron se retiran', total1);
  verifica((await cuantosAnillos(p)) === 0, 'al acabar no queda ningun anillo en la pagina');
  /* el BRILLO: un halo quieto en cada boton con efectos, sin ninguna animacion corriendo en las capas cuando acaban los anillos */
  const halos = await p.evaluate(() => ({ n: [...document.querySelectorAll('.flip__page > .flip__eb > .eb-halo')].filter((h) => { const b = h.closest('.flip__page').getBoundingClientRect(); return b.width > 50 && b.right > 0 && b.left < innerWidth && getComputedStyle(h.closest('.flip__page')).display !== 'none'; }).length, anim: document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.flip__eb, .flip__eb-dice, .eb-halo')).length, op: [...document.querySelectorAll('.eb-halo')].map((h) => getComputedStyle(h).opacity), pe: [...document.querySelectorAll('.eb-halo')].map((h) => getComputedStyle(h).pointerEvents) }));
  verifica(halos.n === 8, 'el brillo: un halo por boton con ondas (los de la hoja «Apagados» no lo llevan)', halos);
  verifica(halos.anim === 0, 'con los anillos acabados no corre NINGUNA animacion en las capas (el brillo es quieto)', halos);
  verifica(halos.op.every((o) => Number(o) > 0 && Number(o) <= 0.65) && halos.pe.every((e) => e === 'none'), 'tenue (opacidad de .1 a .65: .42 en papel claro u oscuro, .62 en papel de color) y sin recibir toques', halos);
  const medios = await p.evaluate(() => [...document.querySelectorAll('.flip__eb[data-papel-medio] > .eb-halo')].map((h) => ({ op: getComputedStyle(h).opacity, sombras: getComputedStyle(h).boxShadow.split('rgb').length - 1, pe: getComputedStyle(h).pointerEvents })));
  verifica(medios.length >= 8 && medios.every((m) => Number(m.op) <= 0.65 && Number(m.op) > 0.42 && m.sombras === 2 && m.pe === 'none'), 'sobre un papel de color (crema, salmon, pizarra) el brillo es de dos capas (un resplandor, no un borde) y mas marcado, sin pasar de .65', medios.slice(0, 3));
  /* volver a la hoja: SUENAN OTRA VEZ (decision de Juanjo: «que siempre aparezca ese movimiento, no cada que paso la pagina»... y si releo, que sepa que sucede) */
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1800);
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(6000);
  const total2 = await p.evaluate(() => window.__anillos.porHoja);
  const delPliego1 = Object.entries(total2).filter(([k]) => /^(1|2):/.test(k)).reduce((s, [, v]) => s + v, 0);
  verifica(delPliego1 === 32, 'volver a la hoja repite los anillos del pliego 1-2 (16 + 16)', total2);
  verifica(await cuantosAnillos(p) === 0 && (await p.evaluate(() => [...document.querySelectorAll('.flip__page > .flip__eb > .eb-halo')].filter((h) => { const b = h.closest('.flip__page').getBoundingClientRect(); return b.width > 50 && b.right > 0 && b.left < innerWidth; }).length)) >= 8, 'y despues el brillo sigue ahi, sin anillos');
  /* reencuadernar (cambio de tamaño) la misma hoja a la vista: NO los repite */
  await p.setViewportSize({ width: 1100, height: 760 }); await p.waitForTimeout(2600);
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(2600);
  const total3 = await p.evaluate(() => window.__anillos.porHoja);
  const delPliego1b = Object.entries(total3).filter(([k]) => /^(1|2):/.test(k)).reduce((s, [, v]) => s + v, 0);
  verifica(delPliego1b === 32, 'reencuadernar por cambio de tamaño no repite los anillos', total3);
  verifica((await medir(p)).flatMap((h) => h.dices).filter((d) => d.visible).length === 8, 'y las instrucciones siguen ahi despues de reencuadernar');
  await p.close();
  /* una visita nueva (recargar): salen de nuevo */
  const q = await abrirLibro(ctx, { pagina: 1, espera: 200 });
  await q.waitForFunction(() => window.__anillos.creados >= 16, null, { timeout: 10000 }).catch(() => {});
  /* tocar la hoja los calla */
  await q.mouse.move(380, 560); await q.mouse.down(); await q.mouse.up();
  await q.waitForTimeout(150);
  verifica((await cuantosAnillos(q)) === 0, 'tocar la hoja calla los anillos que estaban saliendo', await cuantosAnillos(q));
  await q.close();
  /* una tecla tambien los calla, y llegar con el foco a un boton */
  const k = await abrirLibro(ctx, { pagina: 1, espera: 200 });
  await k.waitForFunction(() => window.__anillos.creados >= 16, null, { timeout: 10000 }).catch(() => {});
  await k.keyboard.press('Tab'); await k.waitForTimeout(150);
  verifica((await cuantosAnillos(k)) === 0, 'pulsar una tecla (Tab) calla los anillos', await cuantosAnillos(k));
  await k.close();
  await ctx.close();
}

/* ============================== C. ZONA DE TOQUE ============================== */
if (SOLO.includes('C')) {
  console.log('C. Zona de toque: 24 x 24 px y ninguna pisa a otra');
  for (const [ancho, alto, tactil] of [[1280, 800, false], [390, 780, true]]) {
    const ctx = await contexto({ ancho, alto, tactil });
    for (const n of [1, 3, 5, 6]) {
      const p = await abrirLibro(ctx, { pagina: n, espera: 2200 });
      const hojas = await medir(p);
      for (const h of hojas) {
        const cs = h.controles;
        for (const c of cs) {
          const w = c.zona.r - c.zona.x, hh = c.zona.b - c.zona.y;
          const vecinoCerca = cs.some((o) => o !== c && Math.abs(o.rect.y - c.rect.y) < 40);
          verifica(w >= 23.5 && (hh >= 23.5 || vecinoCerca), `${ancho}px hoja ${n}: «${(c.etiqueta || '').slice(0, 24)}» alcanza ${Math.round(w)} x ${Math.round(hh)} px${hh < 23.5 ? ' (tiene un vecino pegado: se reparte)' : ''}`, { w, hh, vecinoCerca });
        }
        let pisa = 0;
        const todos = h.enlaces.map((e) => ({ x: e.rect.x, y: e.rect.y, r: e.rect.r, b: e.rect.b }));
        for (let a = 0; a < cs.length; a++) {
          for (let b = a + 1; b < cs.length; b++) if (sol(cs[a].zona, cs[b].zona) > 1) pisa++;
          for (const o of todos) { const mismo = Math.abs(o.x - cs[a].rect.x) < 1 && Math.abs(o.y - cs[a].rect.y) < 1; if (!mismo && sol(cs[a].zona, o) > 1) pisa++; }
        }
        verifica(pisa === 0, `${ancho}px hoja ${n}: ninguna zona de toque pisa a otro boton o enlace`, pisa);
      }
      /* de verdad: un toque 11 px arriba del centro de cada boton cae en el boton (si no hay vecino) */
      for (const h of hojas) for (const c of h.controles) {
        const cx = c.rect.x + c.rect.w / 2, cy = c.rect.y + c.rect.h / 2;
        const golpe = await p.evaluate(([x, y, etq]) => { const e = document.elementFromPoint(x, y); const c = e && e.closest && e.closest('[data-eb]'); return { toca: !!c && c.getAttribute('aria-label') === etq, es: e ? (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) + '/' + e.tagName : null }; }, [cx, cy - 11.5, c.etiqueta]);
        const vecino = h.controles.some((o) => o !== c && Math.abs(o.rect.y - c.rect.y) < 40);
        verifica(golpe.toca || vecino || c.rect.h >= 23, `${ancho}px hoja ${n}: un dedo 11 px arriba del centro de «${(c.etiqueta || '').slice(0, 20)}» lo toca`, { golpe, vecino, rect: c.rect, zona: c.zona });
      }
      await p.close();
    }
    await ctx.close();
  }
}

/* ============================== D. RESPUESTAS ============================== */
if (SOLO.includes('D')) {
  console.log('D. Respuestas: copiar un texto, un prompt, abrir una pagina web');
  const ctx = await contexto({ dsf: 2 });
  const p = await abrirLibro(ctx, { pagina: 1 });
  const estado = () => p.evaluate(() => (document.querySelector('[data-book-copiar-estado]') || {}).textContent);
  const hojas = await medir(p);
  const por = (cat) => hojas.flatMap((h) => h.controles).filter((c) => c.cat === cat && c.gemelo);
  /* copiar un texto */
  let c = por('texto')[0];
  await p.mouse.click(c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2);
  await p.waitForTimeout(250);
  let m = (await medir(p)).flatMap((h) => h.dices);
  let d = m.find((x) => x.cat === 'texto' && x.estado === 'hecho');
  verifica(!!d && d.texto === 'Ya puedes pegarlo', 'copiar un texto: queda «Ya puedes pegarlo» (la instruccion se fue)', m.map((x) => [x.cat, x.estado, x.texto]));
  verifica((await estado()) === 'Texto copiado. Ya puedes pegarlo', 'y quien no ve oye UNA frase: «Texto copiado. Ya puedes pegarlo»', await estado());
  verifica((await p.evaluate(() => navigator.clipboard.readText())) === COPIA_TEXTO, 'el portapapeles trae el texto del boton');
  const cara = await p.evaluate(() => (document.querySelector('.flip__boton[data-copiado] .flip__boton-rotulo') || {}).textContent);
  verifica(cara === 'Copiado', 'la cara del boton dice «Copiado»', cara);
  await foto(p, '1280-dia-responde-texto');
  const rc = (await medir(p)).flatMap((h) => h.controles).find((x) => x.cat === 'texto');
  await foto(p, '1280-dia-responde-texto-zoom', { x: Math.max(0, rc.rect.x - 30), y: Math.max(0, rc.rect.y - 30), width: 440, height: 120 });
  /* el nombre sigue diciendo lo que hace */
  verifica((await medir(p)).flatMap((h) => h.controles).some((x) => x.etiqueta === 'Copiar la oración'), 'el nombre del boton sigue siendo «Copiar la oración» despues del toque');
  await p.waitForTimeout(4500);
  m = (await medir(p)).flatMap((h) => h.dices);
  const quedo = m.find((x) => x.cat === 'texto' && Math.abs(x.rect.y - d.rect.y) < 1);
  verifica(quedo.estado === 'hecho' && quedo.visible && quedo.texto === 'Ya puedes pegarlo', 'la respuesta SE QUEDA en su lugar (pasados 4,5 s sigue ahi)', m.map((x) => [x.cat, x.estado, x.visible]));
  await foto(p, '1280-dia-respuesta-se-queda');
  verifica((await estado()) === '', 'la zona de estado se limpia', await estado());
  /* tocar la respuesta vuelve a copiar y a decirlo */
  await p.evaluate(() => navigator.clipboard.writeText('otra cosa'));
  await p.mouse.click(quedo.rect.x + quedo.rect.w / 2, quedo.rect.y + quedo.rect.h / 2);
  await p.waitForTimeout(300);
  verifica((await p.evaluate(() => navigator.clipboard.readText())) === COPIA_TEXTO, 'tocar la respuesta vuelve a copiar');
  verifica((await estado()) === 'Texto copiado. Ya puedes pegarlo', 'y se vuelve a anunciar (el aviso se borra y se pone otra vez)', await estado());
  verifica(await p.evaluate(() => { const b = document.activeElement; return !!b && b.hasAttribute('data-eb'); }), 'y el foco quedo en el boton de verdad, no en la instruccion oculta');
  /* la instruccion llega a 24 px de alto (un dedo 11 px arriba y abajo del centro la toca) */
  const qd = (await medir(p)).flatMap((h) => h.dices).find((x) => x.cat === 'texto' && Math.abs(x.rect.y - d.rect.y) < 1);
  const toca = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && e.classList.contains('flip__eb-dice'); }, [qd.rect.x + qd.rect.w / 2, qd.rect.y + qd.rect.h / 2 - 11]);
  verifica(toca, 'la zona de toque de la respuesta llega a 24 px de alto');
  /* copiar un prompt (Duolingo) */
  c = por('prompt')[0];
  await p.mouse.click(c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2);
  await p.waitForTimeout(250);
  m = (await medir(p)).flatMap((h) => h.dices);
  d = m.find((x) => x.cat === 'prompt' && x.estado === 'hecho');
  verifica(!!d && d.texto === 'Pégalo en tu chat', 'copiar un prompt: queda «Pégalo en tu chat»', m.map((x) => [x.cat, x.estado, x.texto]));
  verifica((await estado()) === 'Prompt copiado. Pégalo en tu chat', 'y se oye UNA frase: «Prompt copiado. Pégalo en tu chat»', await estado());
  verifica((await p.evaluate(() => navigator.clipboard.readText())) === COPIA_PROMPT, 'el portapapeles trae el prompt');
  const cara2 = await p.evaluate(() => (document.querySelector('.flip__boton[data-copiado] .flip__boton-rotulo') || {}).textContent);
  verifica(cara2 === 'Prompt copiado', 'la cara dice «Prompt copiado»', cara2);
  await foto(p, '1280-dia-responde-prompt');
  await p.waitForTimeout(3300);
  /* abrir una pagina web: otra pestaña, y la respuesta */
  c = por('web')[0];
  const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.mouse.click(c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2)]);
  await p.waitForTimeout(300);
  verifica(!!pop && /^https:\/\/example\.com\/c3$/.test(pop.url()), 'abrir una pagina web: se abre en OTRA pestaña, a su direccion', pop && pop.url());
  if (pop) await pop.close();
  m = (await medir(p)).flatMap((h) => h.dices);
  d = m.find((x) => x.cat === 'web' && x.estado === 'hecho');
  verifica(!!d && d.texto === 'Se abrió en otra pestaña', 'queda «Se abrió en otra pestaña»', m.map((x) => [x.cat, x.estado, x.texto]));
  verifica((await estado()) === 'Se abrió en otra pestaña', 'y se oye UNA vez lo mismo', await estado());
  await foto(p, '1280-dia-responde-web');
  await p.waitForTimeout(3300);
  /* tocar la instruccion hace lo mismo que tocar el boton */
  const tocados = (await medir(p)).flatMap((h) => h.dices).filter((x) => x.rect.x < 640 && (x.cat === 'prompt' || x.cat === 'web'));
  verifica(tocados.length === 2 && tocados.every((x) => x.estado === 'hecho' && x.visible), 'el prompt y la web ya tocados conservan su respuesta, no vuelven a pedir el toque', tocados.map((x) => [x.cat, x.estado, x.texto]));
  await p.close();
  /* la instruccion misma: un toque en ella copia (otro libro nuevo, otra visita) */
  const q = await abrirLibro(ctx, { pagina: 1 });
  const dd = (await medir(q)).flatMap((h) => h.dices).find((x) => x.cat === 'texto');
  await q.mouse.click(dd.rect.x + dd.rect.w / 2, dd.rect.y + dd.rect.h / 2);
  await q.waitForTimeout(300);
  verifica((await q.evaluate(() => navigator.clipboard.readText())) === COPIA_TEXTO, 'tocar la instruccion copia igual que tocar el boton');
  verifica((await medir(q)).flatMap((h) => h.dices).some((x) => x.cat === 'texto' && x.estado === 'hecho'), 'y no gira la hoja ni nada raro: la respuesta aparece');
  verifica(await q.evaluate(() => { const b = document.activeElement; return !!b && b.hasAttribute('data-eb') && !b.classList.contains('flip__eb-dice'); }), 'el foco pasa al boton de verdad');
  const nPag = await q.evaluate(() => document.querySelector('[data-book-folio]') ? document.querySelector('[data-book-folio]').textContent : '');
  await q.close();
  /* si no se puede copiar: la instruccion se queda (sin portapapeles ni copia vieja) */
  const r = await abrirLibro(ctx, { pagina: 1 });
  await r.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); document.execCommand = () => false; });
  const cc = (await medir(r)).flatMap((h) => h.controles).find((x) => x.cat === 'texto' && x.gemelo);
  await r.mouse.click(cc.rect.x + cc.rect.w / 2, cc.rect.y + cc.rect.h / 2);
  await r.waitForTimeout(400);
  const mm = (await medir(r)).flatMap((h) => h.dices);
  verifica(mm.filter((x) => x.cat === 'texto').every((x) => x.estado !== 'hecho' && x.visible), 'si no se pudo copiar, no hay respuesta falsa («Ya puedes pegarlo»): la linea sigue ahi, ahora diciendo que fallo', mm.map((x) => [x.cat, x.estado]));
  /* un boton CON efectos que falla: la linea de la instruccion lo dice 3 s y vuelve la instruccion; el aviso de abajo no se repite */
  const fallo = (await medir(r)).flatMap((h) => h.dices).filter((x) => x.cat === 'texto');
  const lineaDijo = await r.evaluate(() => [...document.querySelectorAll('.flip__eb-dice')].map((d) => d.textContent));
  verifica(lineaDijo.some((t) => /No se pudo copiar. Toca otra vez/.test(t)) || fallo.some((x) => x.estado === 'falla'), 'una copia fallida se dice en la linea de la instruccion («No se pudo copiar. Toca otra vez»)', lineaDijo);
  const avisoAbajo = await r.evaluate(() => { const t = document.querySelector('.book__toast'); return t ? { texto: t.textContent, visible: t.classList.contains('is-on') || getComputedStyle(t).opacity !== '0' } : null; });
  verifica(!avisoAbajo || !/No se pudo copiar/.test(avisoAbajo.texto), 'y el aviso de abajo no lo repite (se dice una vez, en la linea y en la zona de estado)', avisoAbajo);
  await r.waitForTimeout(3400);
  verifica((await medir(r)).flatMap((h) => h.dices).filter((x) => x.cat === 'texto').every((x) => !x.estado && x.texto === 'Haz clic para copiar'), 'a los 3 s la linea vuelve a la instruccion');
  await r.close();
  await ctx.close();
  void nPag;
}

/* ============================== E. MENOS MOVIMIENTO, COLORES FORZADOS, TECLADO ============================== */
if (SOLO.includes('E')) {
  console.log('E. Menos movimiento, colores forzados y teclado');
  for (const tema of ['claro', 'oscuro']) {
    const etq = tema === 'claro' ? 'dia' : 'noche';
    const ctx = await contexto({ quieto: true, tema });
    const p = await abrirLibro(ctx, { pagina: 1, espera: 2400 });
    await p.waitForTimeout(2500);
    const hojas = await medir(p);
    verifica(hojas.flatMap((h) => h.dices).length === 8 && hojas.flatMap((h) => h.dices).every((d) => d.visible), `${etq}, menos movimiento: la instruccion se queda en los 8 botones`);
    verifica((await p.evaluate(() => window.__anillos.creados)) === 0, `${etq}, menos movimiento: ningun anillo`);
    await quitarBarra(p);
    await foto(p, `1280-${etq}-menos-movimiento`);
    const c = hojas[0].controles.find((x) => x.cat === 'texto' && x.gemelo);
    await p.mouse.click(c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2);
    await p.waitForTimeout(200);
    const r = await p.evaluate(() => ({ pulsos: document.querySelectorAll('.eb-pulso').length, tintes: window.__tintes, ok: (() => { const e = document.querySelector('.flip__eb-dice[data-estado="hecho"] .eb-ok path'); return e ? getComputedStyle(e).animationName : 'sin'; })() }));
    verifica(r.pulsos === 0, `${etq}, menos movimiento: ningun pulso al tocar`, r);
    verifica(r.tintes === 1, `${etq}, menos movimiento: la cara se tine un instante al tocar`, r);
    verifica(r.ok === 'none', `${etq}, menos movimiento: la marca de la respuesta aparece sin dibujarse`, r);
    await foto(p, `1280-${etq}-menos-movimiento-responde`);
    await p.close();
    await ctx.close();
  }
  {
    const ctx = await contexto({ forzado: true });
    const p = await abrirLibro(ctx, { pagina: 1, espera: 2400 });
    await p.waitForTimeout(2200);
    const bg = await p.evaluate(() => { const probe = document.createElement('span'); probe.style.background = 'Canvas'; document.body.appendChild(probe); const v = getComputedStyle(probe).backgroundColor; probe.remove(); return v; });
    const placa = await p.evaluate(() => { const d = document.querySelector('.flip__eb-dice[data-listo]'); const cs = getComputedStyle(d); return { fondo: cs.backgroundColor, ajuste: cs.forcedColorAdjust }; });
    verifica(placa.fondo === bg && placa.ajuste === 'none', 'colores forzados: la instruccion va sobre una placa Canvas (la flecha y la marca en su mismo color)', { placa, bg });
    const f = await p.evaluate(() => { const d = document.querySelector('.flip__eb-dice[data-listo]'); const cs = getComputedStyle(d); const probe = document.createElement('span'); probe.style.color = 'CanvasText'; document.body.appendChild(probe); const canvasText = getComputedStyle(probe).color; probe.remove(); return { color: cs.color, canvasText, anillos: Array.from(document.querySelectorAll('.eb-anillo')).filter((a) => getComputedStyle(a).display !== 'none').length, contorno: getComputedStyle(document.querySelector('[data-eb]')).outlineStyle, forzado: matchMedia('(forced-colors: active)').matches }; });
    verifica(f.forzado, 'colores forzados activos en el navegador de prueba');
    verifica(f.color === f.canvasText, 'colores forzados: la instruccion es texto del sistema (CanvasText)', f);
    verifica(f.anillos === 0, 'colores forzados: sin anillos de color', f);
    verifica(f.contorno === 'none', 'colores forzados: el boton no lleva un contorno en reposo (el dibujo ya lo tiene)', f);
    await quitarBarra(p);
    await foto(p, '1280-colores-forzados');
    /* el foco: grueso y en Highlight */
    let nm = '';
    for (let i = 0; i < 40 && nm !== 'Copiar la oración'; i++) { await p.keyboard.press('Tab'); nm = await p.evaluate(() => (document.activeElement && document.activeElement.getAttribute('aria-label')) || ''); }
    const hl = await p.evaluate(() => { const probe = document.createElement('span'); probe.style.color = 'Highlight'; document.body.appendChild(probe); const v = getComputedStyle(probe).color; probe.remove(); const a = getComputedStyle(document.activeElement, '::after'); return { outline: a.outlineStyle + ' ' + a.outlineWidth, color: a.outlineColor, highlight: v }; });
    verifica(/solid 3px/.test(hl.outline) && hl.color === hl.highlight, 'colores forzados: el foco del boton es grueso y en Highlight', hl);
    await foto(p, '1280-colores-forzados-foco');
    await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    await foto(p, '1280-colores-forzados-respuesta');
    await p.close();
    await ctx.close();
  }
  {
    const ctx = await contexto({ dsf: 2 });
    for (const [n, etq, papelCaso] of [[1, 'claro', 'p1'], [2, 'oscuro', 'p2']]) {
      const p = await abrirLibro(ctx, { pagina: n, espera: 2400 });
      await p.waitForTimeout(2600);
      /* Tab hasta el primer boton con efectos de la hoja */
      let nombre = '';
      /* ...y en el papel que toca: el claro es la hoja de la izquierda y el oscuro la de la derecha del pliego */
      for (let i = 0; i < 60; i++) {
        await p.keyboard.press('Tab');
        const sit = await p.evaluate(() => { const e = document.activeElement; return { n: (e && e.getAttribute('aria-label')) || '', x: e ? e.getBoundingClientRect().left : 0 }; });
        nombre = sit.n;
        if (nombre === 'Copiar la oración' && (etq === 'claro') === (sit.x < 640)) break;
      }
      verifica(nombre === 'Copiar la oración', `Tab llega al boton (${papelCaso}): el boton, no la instruccion`, nombre);
      const foco = await p.evaluate(() => { const e = document.activeElement; const a = getComputedStyle(e, '::after'); return { visible: e.matches(':focus-visible'), outline: a.outlineStyle + ' ' + a.outlineWidth + ' ' + a.outlineColor, sombra: a.boxShadow }; });
      verifica(foco.visible && /solid 2px/.test(foco.outline) && foco.sombra !== 'none', `el anillo de foco se ve sobre el papel ${etq}`, foco);
      const rr = await p.evaluate(() => { const b = document.activeElement.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
      await foto(p, `1280-foco-papel-${etq}`, { x: Math.max(0, rr.x - 40), y: Math.max(0, rr.y - 40), width: Math.min(460, 1280 - rr.x), height: 130 });
      /* Enter copia, y queda la respuesta */
      await p.keyboard.press('Enter');
      await p.waitForTimeout(350);
      verifica((await medir(p)).flatMap((h) => h.dices).some((x) => x.cat === 'texto' && x.estado === 'hecho'), `Enter en el boton (${papelCaso}) copia y deja la respuesta`);
      verifica((await p.evaluate(() => (document.querySelector('[data-book-copiar-estado]') || {}).textContent)) === 'Texto copiado. Ya puedes pegarlo', 'una sola voz: «Texto copiado. Ya puedes pegarlo»');
      await p.close();
    }
    await ctx.close();
  }
}

/* ============================== F. UN LIBRO DE ANTES NO CAMBIA ============================== */
if (SOLO.includes('F')) {
  console.log('F. Un libro de antes (sin ef) se ve y se comporta como siempre');
  const ctx = await contexto();
  peticiones.length = 0;
  const p = await abrirLibro(ctx, { libro: 'viejo', pagina: 1, espera: 3000 });
  const hojas = await medir(p);
  const caps = await sinCapas(p);
  verifica(caps.eb === 0 && caps.dice === 0 && caps.datos === 0, 'ni una capa nueva, ni una marca en los botones', caps);
  verifica(!peticiones.some((u) => /efectoBotonLector/.test(u)), 'ni siquiera se pide el modulo nuevo (efectoBotonLector.js)', peticiones.filter((u) => /efecto/.test(u)));
  verifica((await cuantosAnillos(p)) === 0 && (await p.evaluate(() => window.__anillos.creados)) === 0, 'ningun anillo');
  const nombres = hojas.flatMap((h) => h.enlaces).map((e) => e.href || '');
  void nombres;
  const etiquetas = await p.evaluate(() => Array.from(document.querySelectorAll('.flip__boton')).map((c) => c.getAttribute('aria-label')));
  verifica(etiquetas.includes('Copiar la oración') && etiquetas.includes('Copiar prompt: Estudiar Juan 15') === false && etiquetas.includes('Estudiar Juan 15'), 'los nombres son los de siempre: el texto del boton (sin «Copiar: …»)', etiquetas);
  const ir = etiquetas.find((e) => /Abre example\.com/.test(e));
  verifica(ir === 'Ver el mapa de Galilea. Abre example.com en otra pestaña', 'el de ir dice a donde lleva, como siempre', ir);
  await quitarBarra(p);
  await foto(p, '1280-dia-libro-viejo');
  /* copiar sigue copiando, con «Mensaje copiado» y sin respuesta al lado */
  const c = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('.flip__boton')).find((x) => x.getAttribute('aria-label') === 'Copiar la oración'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.click(c.x, c.y);
  await p.waitForTimeout(300);
  verifica((await p.evaluate(() => (document.querySelector('[data-book-copiar-estado]') || {}).textContent)) === 'Mensaje copiado', 'copiar dice «Mensaje copiado», como siempre');
  await p.close();
  /* la hoja «de antes» dentro de un libro nuevo: sin ef, nada */
  const q = await abrirLibro(ctx, { libro: 'nuevo', pagina: 7, espera: 2800 });
  const h7 = (await medir(q)).filter((h) => h.controles.length === 0 || true);
  const gem = await q.evaluate(() => Array.from(document.querySelectorAll('.flip__boton')).filter((b) => ['Copiar la frase', 'Copiar (sin escalón)'].includes(b.getAttribute('aria-label'))).map((b) => b.hasAttribute('data-eb')));
  verifica(gem.length >= 2 && gem.every((x) => x === false), 'los botones de antes de un libro nuevo no reciben nada', gem);
  void h7;
  await q.close();
  await ctx.close();
}

/* ============================== G. DECISION 3 ============================== */
if (SOLO.includes('G')) {
  console.log('G. Decision 3: un boton de enlace pasa por /ir/, abre en otra pestaña y su gemelo cae donde debe');
  for (const via of ['privado', 'recursos']) {
    const ctx = await contexto();
    const p = await abrirLibro(ctx, { via, pagina: 1, espera: 2800 });
    const hojas = await medir(p);
    const ve = hojas.flatMap((h) => h.controles).find((c) => c.cat === 'web');
    verifica(!!ve && ve.tag === 'A' && ve.gemelo && /^https:\/\/example\.com\/c3$/.test(ve.href || ''), `${via}: el boton de enlace es un gemelo que va a su direccion`, ve && { tag: ve.tag, href: ve.href });
    /* su gemelo cae donde esta el boton impreso: lo comparamos con la caja del enlace en la hoja */
    const hoja = hojas.find((h) => h.controles.includes(ve));
    const L = HOJAS.nuevo[1].links.filter((x) => x.href.includes('#u=')).find((x) => decodeURIComponent(x.href.split('#u=')[1].split('&b=')[0]).endsWith('/c3'));
    const esp = { x: hoja.rect.x + L.x * hoja.rect.w, y: hoja.rect.y + L.y * hoja.rect.h, w: L.w * hoja.rect.w, h: L.h * hoja.rect.h };
    verifica(Math.abs(ve.rect.x - esp.x) < 1.5 && Math.abs(ve.rect.y - esp.y) < 1.5 && Math.abs(ve.rect.w - esp.w) < 1.5 && Math.abs(ve.rect.h - esp.h) < 1.5, `${via}: el gemelo mide y queda donde el boton impreso`, { ve: ve.rect, esp });
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.mouse.click(ve.rect.x + ve.rect.w / 2, ve.rect.y + ve.rect.h / 2)]);
    verifica(!!pop && pop.url().startsWith('https://example.com/c3'), `${via}: se abre en una pestaña nueva`, pop && pop.url());
    if (pop) { verifica(await pop.evaluate(() => window.opener === null), `${via}: la pestaña nueva no conoce a la anterior (noopener)`); await pop.close(); }
    await p.close();
    /* la hoja con 45 botones: 40 gemelos y 5 enlaces de siempre, todos abren */
    const q = await abrirLibro(ctx, { via, pagina: 9, espera: 2800 });
    const mm = await medir(q);
    const hojaMuchos = mm.find((h) => h.enlaces.length >= 40);
    const enl = hojaMuchos ? hojaMuchos.enlaces : [];
    const gemelos = enl.filter((e) => e.gemelo), planos = enl.filter((e) => !e.gemelo);
    verifica(enl.length === 45 && gemelos.length === 40 && planos.length === 5, `${via}: 45 botones de enlace = 40 gemelos + 5 enlaces de siempre (ninguno se pierde)`, { enl: enl.length, gemelos: gemelos.length, planos: planos.length });
    verifica(enl.every((e) => e.tag === 'A' && e.target === '_blank' && /noopener/.test(e.rel || '') && /^https:\/\/example\.com\/r\d+$/.test(e.href || '')), `${via}: los 45 abren su direccion en otra pestaña con noopener`, enl.filter((e) => !(e.tag === 'A' && e.target === '_blank')).slice(0, 2));
    /* cada gemelo cae sobre su boton impreso */
    let mal = 0;
    for (const e of enl) {
      const k = Number(/r(\d+)$/.exec(e.href)[1]);
      const Lr = HOJAS.nuevo[9].links[k];
      const x = hojaMuchos.rect.x + Lr.x * hojaMuchos.rect.w, y = hojaMuchos.rect.y + Lr.y * hojaMuchos.rect.h;
      if (Math.abs(e.rect.x - x) > 1.5 || Math.abs(e.rect.y - y) > 1.5) mal++;
    }
    verifica(mal === 0, `${via}: los 45 estan sobre su boton impreso`, mal);
    /* uno de los cinco de siempre abre de verdad */
    const plano = planos[planos.length - 1];
    const [pop2] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), q.mouse.click(plano.rect.x + plano.rect.w / 2, plano.rect.y + plano.rect.h / 2)]);
    verifica(!!pop2 && pop2.url() === plano.href, `${via}: un enlace de los que pasaron el tope tambien abre`, pop2 && pop2.url());
    if (pop2) await pop2.close();
    await quitarBarra(q);
    await foto(q, `1280-dia-45-enlaces-${via}`);
    await q.close();
    await ctx.close();
  }
}

for (const c of contextos) { try { await c.close(); } catch { /* ya */ } }
await ctxBase.close();
/* ============================== H. EL BOTON MUY ANCHO DEL DUEÑO (con aire) y el brillo quieto ============================== */
if (SOLO.includes('H')) {
  console.log('H. El caso real: «Christmas with The Chosen: Holy Night» (Duolingo, video, llena la columna)');
  /* la hoja de al lado queda en 1280 y 390: dia y noche (tema del lector) */
  for (const tema of ['claro', 'oscuro']) {
    const etq = tema === 'claro' ? 'dia' : 'noche';
    for (const [ancho, alto, tactil] of [[1280, 800, false], [390, 780, true]]) {
      const ctx = await contexto({ ancho, alto, tema, tactil });
      const p = await abrirLibro(ctx, { pagina: 11, espera: 2800 });
      await quitarBarra(p);
      const hojas = await medir(p);
      const h = hojas.find((x) => x.controles.some((c) => c.etiqueta && /Christmas/.test(c.etiqueta)));
      verifica(!!h, `${ancho} ${etq}: la hoja del boton ancho esta a la vista`, hojas.length);
      if (!h) { await p.close(); await ctx.close(); continue; }
      const c = h.controles.find((x) => /Christmas/.test(x.etiqueta));
      const d = h.dices.find((x) => x.cat === 'web');
      verifica(!!d && d.visible && d.listo, `${ancho} ${etq}: SU INSTRUCCION SE DIBUJA`, d);
      verifica(!!d && d.lado === 'abajo' && /abrir la página web/.test(d.texto), `${ancho} ${etq}: cae DEBAJO del boton (el lado izquierdo y el derecho no la dejan en dos renglones legibles)`, d && [d.lado, d.dos, d.texto]);
      if (d) {
        verifica(d.rect.y >= c.rect.b - 1 && d.rect.x >= h.rect.x - 1 && d.rect.r <= h.rect.r + 1 && d.rect.b <= h.rect.b + 1, `${ancho} ${etq}: debajo del boton y dentro de la hoja`, { d: d.rect, c: c.rect, h: h.rect });
        verifica(d.rect.y - c.rect.b <= 14, `${ancho} ${etq}: pegada al boton (a menos de 14 px)`, d.rect.y - c.rect.b);
        const lado = { izq: (c.rect.x - h.rect.x) / h.rect.w, der: (h.rect.r - c.rect.r) / h.rect.w };
        console.log(`   ${ancho} ${etq}: hoja ${Math.round(h.rect.w)} px; margen izquierdo ${(lado.izq * 100).toFixed(1)} % (${Math.round(lado.izq * h.rect.w)} px) y derecho ${(lado.der * 100).toFixed(1)} % (${Math.round(lado.der * h.rect.w)} px); la instruccion mide ${Math.round(d.rect.w)} x ${Math.round(d.rect.h)} px en un renglon`);
      }
      const halo = await p.evaluate(() => [...document.querySelectorAll('.flip__eb')].filter((e) => e.closest('.flip__page').querySelector('[data-eb-cat="web"][aria-label*="Christmas"]')).map((e) => ({ halo: !!e.querySelector('.eb-halo'), color: e.style.getPropertyValue('--eb-oro') })));
      verifica(halo.length === 1 && halo[0].halo, `${ancho} ${etq}: lleva su brillo quieto`, halo);
      await p.waitForTimeout(5200);
      verifica((await p.evaluate(() => window.__anillos.creados)) >= 2, `${ancho} ${etq}: los anillos de oro SI salieron al llegar la hoja 13`, await p.evaluate(() => window.__anillos));
      await foto(p, `${ancho}-${etq}-boton-ancho-con-aire`);
      const m = await medir(p);
      const cc = m.find((x) => x.controles.some((z) => /Christmas/.test(z.etiqueta))).controles.find((z) => /Christmas/.test(z.etiqueta)).rect;
      await foto(p, `${ancho}-${etq}-boton-ancho-zoom`, { x: Math.max(0, cc.x - 24), y: Math.max(0, cc.y - 24), width: Math.min(ancho - Math.max(0, cc.x - 24), cc.w + 48), height: cc.h + 90 });
      await p.close();
      /* los anillos en pleno movimiento (llegada): se congelan a mitad de camino y se toma la foto */
      if (ancho > 600 && tema === 'claro') {
        const ctxP = await contexto({ ancho, alto, tema, tactil, pausar: true });
        const q = await abrirLibro(ctxP, { pagina: 11, espera: 300 });
        await q.waitForFunction(() => document.querySelectorAll('.eb-anillo').length >= 2, null, { timeout: 8000 }).catch(() => {});
        await q.waitForTimeout(2500);
        await congelar(q, 420);
        verifica((await cuantosAnillos(q)) >= 2, 'los anillos de oro del boton ancho, a medio camino', await cuantosAnillos(q));
        await quitarBarra(q);
        await foto(q, `${ancho}-${etq}-boton-ancho-anillos`);
        await q.close();
        await ctxP.close();
      }
      await ctx.close();
    }
  }
  /* un libro de antes (sin ef ni ai): el mismo boton ancho NO lleva instruccion ni halo */
  const ctxV = await contexto();
  const v = await abrirLibro(ctxV, { libro: 'viejo', pagina: 11, espera: 2800 });
  const hv = await v.evaluate(() => ({ dices: document.querySelectorAll('.flip__eb-dice').length, halos: document.querySelectorAll('.eb-halo').length, cajas: document.querySelectorAll('.flip__eb').length }));
  verifica(hv.dices === 0 && hv.halos === 0 && hv.cajas === 0, 'el mismo boton en un libro de antes: ni instruccion, ni brillo, ni capas', hv);
  await ctxV.close();
  /* «menos movimiento»: sin anillos, con el brillo y la instruccion */
  const ctxQ = await contexto({ quieto: true });
  const qq = await abrirLibro(ctxQ, { pagina: 11, espera: 2800 });
  const hq = await qq.evaluate(() => ({ anillos: document.querySelectorAll('.eb-anillo').length, halos: document.querySelectorAll('.flip__page > .flip__eb > .eb-halo').length, dice: !!document.querySelector('.flip__eb-dice[data-lado="abajo"][data-listo]'), anim: document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.flip__eb')).length }));
  verifica(hq.anillos === 0 && hq.halos >= 1 && hq.dice && hq.anim === 0, 'con «menos movimiento»: sin anillos, y la instruccion y el brillo se quedan quietos', hq);
  await foto(qq, '1280-dia-boton-ancho-menos-movimiento');
  await ctxQ.close();
}

await nav.close();
verifica(errores.length === 0, 'ningun error de la pagina durante toda la prueba', errores.slice(0, 5));
console.log(`\n${bien} bien${fallos.length ? `, ${fallos.length} MAL` : ''}`);
if (fallos.length) console.log('MAL:\n  ' + fallos.join('\n  '));
process.exit(fallos.length ? 1 : 0);
