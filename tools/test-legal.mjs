/* LAS PAGINAS LEGALES (/privacidad/ y /terminos/, src/data/legal.js), paso B0 del plan freemium.

     node tools/test-legal.mjs                     avisa de lo que falta, y falla solo si algo esta roto
     LEGAL_ESTRICTO=1 node tools/test-legal.mjs    ademas FALLA si queda un dato entre corchetes
                                                   («[NOMBRE COMPLETO]»…) o una clave del navegador
                                                   que la politica no cuenta

   DONDE CORRE
     · En tu computador, sola antes de cada `npm run build` (`prebuild` en package.json).
     · En GitHub NO por `prebuild`: la publicacion pone NPM_CONFIG_IGNORE_SCRIPTS=true, y npm entonces se salta los
       pre/post. Para que corra alli hay que AÑADIR `node tools/test-legal.mjs` al paso «Portal checks» de
       .github/workflows/astro.yml en el repositorio publicado (ver pendientes/freemium/ronda-B0-publicar.md).
   Mientras el fundador no llene los datos, las dos paginas dicen «Borrador», salen de los buscadores y del mapa del
   sitio, y aqui solo se avisa. El dia que quiera que NADA se publique con corchetes, pone LEGAL_ESTRICTO=1 en el
   `env:` de ese paso. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const cargar = (r) => import(pathToFileURL(path.join(raiz, r)).href);
const ESTRICTO = process.env.LEGAL_ESTRICTO === '1';

const L = await cargar('src/data/legal.js');
const { PORTAL_TEXTOS } = await cargar('src/data/portal/textos.js');
const { UI, LANGS } = await cargar('src/i18n/ui.js');

let bien = 0, mal = 0;
const avisos = [];
function ok(nombre, fn) {
  try { fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const todo = (doc) => L.textosDe(L.LEGAL.es[doc]).join('\n');

console.log('las paginas legales');

ok('los dos documentos tienen titulo, lead, version, fecha y secciones con id unico', () => {
  for (const doc of L.DOCUMENTOS) {
    const d = L.LEGAL.es[doc];
    assert.ok(d.titulo && d.lead && d.fecha, doc);
    assert.ok(Number.isInteger(d.version) && d.version >= 1, `${doc}: version`);
    const ids = d.secciones.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, `${doc}: ids repetidos`);
    for (const s of d.secciones) {
      assert.match(s.id, /^[a-z]+$/, `${doc}: ${s.id}`);
      assert.ok(s.titulo && s.bloques.length, `${doc}: ${s.id}`);
    }
  }
});

ok('privacidad: lo que piden la Ley 1581 y el Decreto 1377', () => {
  const p = todo('privacidad');
  for (const x of ['Ley 1581 de 2012', 'Decreto 1377 de 2013', '10 días hábiles', '15 días hábiles', 'Superintendencia de Industria y Comercio',
    '90 días', 'Estados Unidos', 'Supabase', 'Google', 'GitHub Pages', 'Soy yo, ', 'Correo: ', 'Teléfono: ', 'Dirección: ']) {
    assert.ok(p.includes(x), x);
  }
  const ids = L.LEGAL.es.privacidad.secciones.map((s) => s.id);
  for (const id of ['quien', 'que', 'para', 'permiso', 'donde', 'cuanto', 'derechos', 'como', 'navegador', 'cambios']) assert.ok(ids.includes(id), id);
  assert.match(p, /Nunca guardo datos de tu banco, de tu tarjeta ni capturas/);
});

ok('terminos: quien vende (Ley 1480, art. 50), que, precio en COP, pago a mano y retracto SIN inventar', () => {
  const t = todo('terminos');
  for (const x of ['Ley 1480 de 2011', 'COP', 'Nequi', 'Bre-B', '«Ya pagué»', 'Colombia', 'Correo: ', 'Teléfono: ', 'Dirección: ', 'en español y en inglés']) assert.ok(t.includes(x), x);
  /* quien vende se identifica con su cédula o su NIT (o, mientras falta, el dato entre corchetes) */
  assert.ok(/Cédula de ciudadanía: \d{6,10}|NIT: \d|\[NIT O CÉDULA\]/.test(t), 'cédula o NIT de quien vende');
  const retracto = L.LEGAL.es.terminos.secciones.find((s) => s.id === 'retracto');
  assert.ok(retracto, 'la seccion de retracto existe');
  /* El retracto: o espera al abogado (dato entre corchetes) o dice lo que decidió el fundador (2026-11-28): sin devolución una vez
     desbloqueado, con la casilla de aceptación ANTES de pagar, y la garantía si el libro no funciona (esa no se quita). */
  const r = L.textosDe({ titulo: '', lead: '', fecha: '', secciones: [retracto] }).join(' ');
  assert.ok(r.includes('[POR REVISAR CON ABOGADO]') || (r.includes('art. 47') && r.includes('casilla') && r.includes('garantía')),
    'el retracto espera al abogado, o cita el art. 47, pide la casilla antes de pagar y mantiene la garantía');
});

ok('la voz de la casa: ninguna pregunta, nunca «CEO»', () => {
  for (const doc of L.DOCUMENTOS) {
    assert.ok(!todo(doc).includes('?'), `${doc}: una pregunta`);
    assert.ok(!/\bCEO\b/.test(todo(doc)), doc);
  }
});

ok('los idiomas sin traduccion caen al español (y la pagina se marca lang="es" y noindex)', () => {
  assert.deepEqual(L.TRADUCIDAS, ['es']);
  for (const l of LANGS) {
    const r = L.legalDe(l, 'privacidad');
    assert.equal(r.idioma, L.TRADUCIDAS.includes(l) ? l : 'es', l);
    assert.equal(r.traducida, L.TRADUCIDAS.includes(l), l);
    assert.ok(r.rotulos && r.rotulos.version, l);
  }
  for (const doc of L.DOCUMENTOS) {
    const pag = leer(`src/pages/[lang]/[${doc}].astro`);
    /* Los idiomas EN VIVO (src/i18n/activos.js, 2026-11-30: es y en); pt, fr e it solo redirigen al español */
    assert.match(pag, new RegExp(`IDIOMAS_ACTIVOS\\.map\\(\\(lang\\) => \\(\\{ params: \\{ lang, ${doc}: slugDe\\(lang, '${doc}'\\) \\} \\}\\)\\)`), `${doc}: los idiomas en vivo, con su direccion de cada idioma`);
    assert.match(pag, /const sale = indexable\(lang, '[a-z]+'\);/, `${doc}: fuera de buscadores si no esta traducida (o es borrador)`);
  }
  assert.match(leer('src/components/Legal.astro'), /lang=\{idioma !== lang \? idioma : undefined\}/);
});

ok('enlazadas desde el pie del sitio y desde la tarjeta del portal', () => {
  const pie = leer('src/components/Footer.astro');
  assert.match(pie, /href=\{localePath\(lang, 'privacidad'\)\}/);
  assert.match(pie, /href=\{localePath\(lang, 'terminos'\)\}/);
  assert.match(leer('src/layouts/Base.astro'), /<Footer t=\{t\} lang=\{lang\} \/>/);
  for (const l of LANGS) for (const k of ['footer.privacidad', 'footer.terminos']) assert.ok(UI[l][k], `${l} ${k}`);
  const tarjeta = leer('src/components/portal/Tarjeta.astro');
  assert.equal((tarjeta.match(/data-legal>/g) || []).length, 2, 'en «Entrar» y en «Pedir acceso»');
  assert.match(tarjeta, /const aPrivacidad = rutaDe\(lang, 'privacidad'\);/);
  assert.match(tarjeta, /const aTerminos = rutaDe\(lang, 'terminos'\);/);
  const lg = PORTAL_TEXTOS.es.legal;
  /* 2026-11-30: encima del boton de Google, para leerla antes de pulsar (test-portal mira el orden) */
  assert.equal(lg.antes + lg.privacidad + lg.y + lg.terminos + lg.despues, 'Al continuar con Google aceptas la Política de privacidad y los Términos.');
});

ok('la tarjeta solo ofrece Google (el camino del correo sigue en el codigo)', () => {
  const tarjeta = leer('src/components/portal/Tarjeta.astro');
  assert.match(tarjeta, /^const SOLO_GOOGLE = true;$/m);
  assert.match(tarjeta, /\{!SOLO_GOOGLE && \(<>\s*<p class="portal__o"/, 'el formulario de entrar solo sin SOLO_GOOGLE');
  /* «Olvidé mi contraseña» y «Pedir acceso» solo vuelven con el correo (B1: entrar con Google ya da la cuenta) */
  assert.match(tarjeta, /\{!SOLO_GOOGLE && \(\s*<p class="portal__enlaces">\s*<button class="portal__enlace" type="button" data-ir="recuperar">/);
  assert.match(leer('src/scripts/portal/entrar.js'), /async entrar\(f\)/, 'el codigo del correo no se borro');
});

ok('lo de la tienda (que aun no existe) va marcado: terminos entero, y en privacidad lo que habla de comprar', () => {
  const R = L.LEGAL.es.rotulos;
  assert.match(R.tiendaToda, /cuando abra la tienda de libros/);
  assert.match(R.tiendaParte, /cuando abra la tienda de libros/);
  assert.equal(L.LEGAL.es.terminos.tienda, 'toda');
  const p = L.LEGAL.es.privacidad.secciones;
  for (const s of p) {
    const txt = L.textosDe({ titulo: '', lead: '', fecha: '', secciones: [s] }).join(' ');
    if (/comprar|compraste|órdenes|pagos|pagaste|90 días|tu nombre en las páginas/.test(txt) && s.id !== 'donde' && s.id !== 'permiso') assert.equal(s.tienda, 'parte', s.id);
  }
  const donde = L.textosDe({ titulo: '', lead: '', fecha: '', secciones: [p.find((s) => s.id === 'donde')] }).join(' ');
  assert.match(donde, /cuando abra la tienda, las órdenes/);
  assert.match(donde, /enlaces privados[^.]*ve tu dirección IP/, 'la funcion de los enlaces privados ve la IP');
  const comp = leer('src/components/Legal.astro');
  assert.match(comp, /d\.tienda === 'toda' && <p class="legal__tienda"/);
  assert.match(comp, /s\.tienda === 'parte' && <p class="legal__tienda"/);
  assert.match(leer('src/scripts/ruta.js'), /PROMETE que las respuestas del\s+primer paso «no se envían a ningún lado»[\s\S]{0,300}const RECOLECTOR = ''/);
});

ok('borrador = fuera de buscadores: noindex, sin hreflang y fuera del mapa mientras quede un corchete', () => {
  for (const doc of L.DOCUMENTOS) {
    const hay = L.pendientesDe(L.LEGAL.es[doc]).length > 0;
    assert.equal(L.indexable('es', doc), !hay, doc);
    assert.equal(L.indexable('en', doc), false, `${doc}: sin traducir`);
    const pag = leer(`src/pages/[lang]/[${doc}].astro`);
    assert.match(pag, /noindex=\{!sale\}/);
    assert.match(pag, /const idiomas = sale \? TRADUCIDAS\.filter\(\(l\) => indexable\(l, '[a-z]+'\)\) : \[\];/);
  }
  assert.match(leer('src/pages/sitemap.xml.js'), /TRADUCIDAS\.filter\(\(lang\) => LANGS\.includes\(lang\) && indexable\(lang, doc\)\)/, 'y solo idiomas en vivo');
  assert.match(leer('src/pages/sitemap.xml.js'), /^import \{ IDIOMAS_ACTIVOS as LANGS \} from '\.\.\/i18n\/ui\.js';$/m);
  assert.match(leer('src/layouts/Base.astro'), /\{idiomas\.map\(\(l\) => <link rel="alternate" hreflang=\{l\}/);
});

ok('solo Google: el enlace viejo del correo manda a entrar con Google', () => {
  assert.match(PORTAL_TEXTOS.es.errores.enlaceCaducado, /Google/);
  assert.ok(!/Pide uno nuevo/.test(PORTAL_TEXTOS.es.errores.enlaceCaducado));
});

ok('ninguna casa ni pagina puede tapar /privacidad/ ni /terminos/', () => {
  assert.match(leer('src/scripts/contenido/Casa.js'), /'privacidad', 'terminos'\]/);
  assert.match(leer('src/data/entities.js'), /'privacidad', 'terminos'\]\)/);
});

/* ---- Lo que el fundador tiene que llenar ---- */
const faltan = [...new Set(L.DOCUMENTOS.flatMap((doc) => L.pendientesDe(L.LEGAL.es[doc])))];
if (faltan.length) avisos.push(`faltan ${faltan.length} datos entre corchetes (las paginas dicen «Borrador»):\n           ${faltan.join('\n           ')}`);

/* ---- Lo que se guarda en el navegador: si aparece una clave nueva, la politica tiene que contarla ----
   Las que hoy cuenta la seccion «Lo que se guarda en tu navegador», y de donde salen. */
const CONTADAS = {
  'jlr:tema': 'la apariencia', 'jlr:sol': 'el lugar aproximado de «según el sol»', 'book-sound': 'el sonido de los libros',
  'jlr:libro': 'el ultimo libro', 'jlr:marcas:v1': 'los marcadores', 'jlr:marcas:v1:': 'los marcadores',
  'jlr:ruta:cola': 'las respuestas del primer paso', 'jlr:ruta:estado': 'el primer paso (pestaña)',
  'jlr:reintento': 'recargar bien (pestaña)', 'jlr:boot': 'la entrada de la portada (pestaña)', 'jl-libro': 'volver a abrir un libro (pestaña)',
  'ums-live-auth': 'el invitado del juego', 'ums-live-room': 'la sala del juego'
};
function archivos(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })) {
    const r = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...archivos(r));
    else if (/\.(js|jsx|mjs|astro|ts)$/.test(e.name)) out.push(r);
  }
  return out;
}
/* Las claves de verdad: lo que se pasa a localStorage/sessionStorage, y las constantes con nombre de clave
   (TEMA_CLAVE = 'jlr:tema', roomKey = 'ums-live-room', storageKey: 'ums-live-auth'…). Las clases de CSS no cuentan. */
const vistas = new Set();
const USOS = [
  /(?:local|session)Storage\.(?:get|set|remove)Item\(\s*['"`]([^'"`]+)['"`]/g,
  /\b(?:storageKey|roomKey|[A-Z_]*(?:CLAVE|KEY|PREFIJO|INDICE|COLA|SESION|REOPEN)[A-Z_]*)\s*[:=]\s*['"`]([^'"`\s]+)['"`]/g
];
for (const f of archivos('src')) {
  const s = leer(f);
  if (!/localStorage|sessionStorage|storageKey|almacen/.test(s)) continue;
  for (const re of USOS) for (const m of s.matchAll(re)) if (/^(?:jlr?|ums|book)[:-]/.test(m[1])) vistas.add(m[1]);
}
ok('la busqueda de claves del navegador sigue encontrando las del sitio', () => {
  for (const k of ['jlr:tema', 'jlr:marcas:v1', 'book-sound']) assert.ok(vistas.has(k), k);
});
/* Las del juego son de otra sesion de trabajo: si cambian de nombre, solo se avisa (no para ninguna compilacion) */
const juegoPerdido = ['ums-live-auth', 'ums-live-room'].filter((k) => !vistas.has(k));
if (juegoPerdido.length) avisos.push(`el juego ya no usa ${juegoPerdido.join(', ')}: revisa «Lo que se guarda en tu navegador» y CONTADAS`);
const nuevas = [...vistas].filter((k) => !Object.prototype.hasOwnProperty.call(CONTADAS, k));
if (nuevas.length) avisos.push(`claves del navegador que la politica no cuenta (revisa «Lo que se guarda en tu navegador» y CONTADAS):\n           ${nuevas.join(', ')}`);
ok('la politica cuenta la sesion del portal y del juego, el tema, el sonido y los marcadores', () => {
  const nav = L.textosDe({ titulo: '', lead: '', fecha: '', secciones: [L.LEGAL.es.privacidad.secciones.find((s) => s.id === 'navegador')] }).join(' ');
  for (const x of ['sesión del portal', 'según el sol', 'zona horaria', 'sonido', 'marcadores', 'primer paso', 'invitado', 'idioma', 'cookies']) assert.ok(nav.includes(x), x);
});

for (const a of avisos) console.log(`  ${ESTRICTO ? 'FALLA' : 'AVISO'}  ${a}`);
if (ESTRICTO) mal += avisos.length;
else if (avisos.length) console.log('         (solo aviso: con LEGAL_ESTRICTO=1 esto para la compilacion)');

console.log(`\n${bien} bien, ${mal} mal${avisos.length && !ESTRICTO ? `, ${avisos.length} aviso(s)` : ''}`);
process.exit(mal ? 1 : 0);
