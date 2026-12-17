/* LAS PALABRAS DE JESUS EN ROJO, como datos quietos del sitio. Se corre UNA vez y lo que escribe se guarda en el repo:

     node tools/biblia-jesus.mjs <carpeta-de-descargas> [--bajar]

   Baja de eBible.org el formato USFM de la World English Bible (eng-web_usfm.zip, dominio publico; su formato VPL, el que ya usa
   el sitio, no trae las marcas) y lee en el lo que eBible marca como palabras de Jesus (\wj). Del texto NO se guarda nada: solo
   que versiculos y, en los que Jesus habla a medias, que palabras (por su numero). Antes de aceptar un versiculo a medias, su
   texto tiene que ser IGUAL al de public/biblia/web: si no, las palabras no caerian en su lugar, y se detiene todo.

   Las descargas son datos NO confiables: van a su propia carpeta (fuera del proyecto), se comprueba su huella, se leen en memoria
   con un lector de zip propio (nunca se descomprime a disco ni se ejecuta nada de ahi), y de ellas solo salen numeros.

   Escribe src/scripts/biblia/jesus.js:
     JESUS          por libro (USFM) y capitulo, los versiculos donde habla Jesus: '3-12,17'
     PALABRAS_WEB   solo los versiculos donde habla a medias: sus palabras en la WEB ('4-' = de la 4 al final)
     FRASES_WEB     en esos, cuantas frases dicen otros antes y despues, y si otro lo cita (para el rojo de la Reina-Valera, y de la BES)
     PALABRAS_ONBV  lo mismo para la Nueva Biblia Viva, que trae sus PROPIAS marcas (spaonbv_usfm.zip, CC BY-SA 4.0, © Biblica):
                    solo los versiculos que la lista de Jesus del sitio (la de la WEB) tambien da por suyos; '0' = la ONBV no marca
                    ahi a Jesus (nada en rojo), un tramo ('4-', '3-5,9') = habla a medias; sin entrada = todo el versiculo.
                    Se clava en el numero del PRIMER versiculo de los unidos («11-12»).
   La Biblia en Espanol Sencillo (spabes_usfm.zip) NO trae \wj: aqui solo se comprueba que siga sin traerlos (si algun dia los trae, hay
   que generar PALABRAS_BES: se detiene). Su rojo sale de las frases de la WEB, como el de la Reina-Valera.
   Ademas, a mano: Lucas 17:36, que la WEB omite y la Reina-Valera 1909 trae (palabras de Jesus). */
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { frasesDeVerso, tramos, versosDeUsfm } from './jesus-usfm.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUENTE = {
  url: 'https://ebible.org/Scriptures/eng-web_usfm.zip',
  detalles: 'https://ebible.org/find/details.php?id=eng-web',
  sha256: '984d0b408d89bad316f591e10f333b6f8184462fba6e57cd9de557970c7c5fc1'      // eng-web_usfm.zip, revisado 2026-12-11
};
const FUENTE_ONBV = {
  url: 'https://ebible.org/Scriptures/spaonbv_usfm.zip',
  detalles: 'https://ebible.org/find/details.php?id=spaonbv',
  sha256: 'ac52a521654a81bc6932eb1d484cc062e55e32bab95d4b2bc15f754661210197'      // spaonbv_usfm.zip, revisado 2026-12-16
};
const FUENTE_BES = {
  url: 'https://ebible.org/Scriptures/spabes_usfm.zip',
  detalles: 'https://ebible.org/find/details.php?id=spabes',
  sha256: 'f1a1cc59a68d5cbb81b1eacc1512edcaacc3ad081c44cb4e463e02c2ef0d88c8'      // spabes_usfm.zip, revisado 2026-12-16 (sin \wj)
};
/* Lo que la WEB omite y la Reina-Valera trae (palabras de Jesus) */
const EXTRA = [['LUK', 17, 36]];
const ZIP_MAX = 30 * 1024 * 1024, ARCHIVO_MAX = 4 * 1024 * 1024;

function fallar(msj) { console.error('\n  JESUS: ' + msj + '\n'); process.exit(1); }
const huellaDe = (buf) => createHash('sha256').update(buf).digest('hex');

/* ---- un lector de zip pequeno (el mismo de tools/biblia.mjs): directorio central, «stored» o «deflate» ---- */
function entradasDeZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip sin directorio central');
  const total = buf.readUInt16LE(eocd + 10), lista = [];
  let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < total; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('entrada de zip rota');
    const ln = buf.readUInt16LE(p + 28), le = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32);
    lista.push({ nombre: buf.subarray(p + 46, p + 46 + ln).toString('utf8'), metodo: buf.readUInt16LE(p + 10), comp: buf.readUInt32LE(p + 20), tam: buf.readUInt32LE(p + 24), local: buf.readUInt32LE(p + 42) });
    p += 46 + ln + le + lc;
  }
  return lista;
}
function leerEntrada(buf, e) {
  if (e.tam > ARCHIVO_MAX) throw new Error(`${e.nombre} es demasiado grande (${e.tam})`);
  if (buf.readUInt32LE(e.local) !== 0x04034b50) throw new Error('cabecera local rota');
  const ini = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
  const datos = buf.subarray(ini, ini + e.comp);
  const salida = e.metodo === 0 ? Buffer.from(datos) : e.metodo === 8 ? inflateRawSync(datos, { maxOutputLength: ARCHIVO_MAX }) : null;
  if (!salida) throw new Error(`metodo de compresion ${e.metodo} no soportado`);
  if (salida.length !== e.tam) throw new Error(`${e.nombre}: tamano distinto al declarado`);
  return salida.toString('utf8');
}

/* El cuerpo se lee en trozos con tope: un servidor que no deja de mandar no llena la memoria */
async function leerConTope(r, url) {
  const trozos = [];
  let total = 0;
  const lector = r.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > ZIP_MAX) { await lector.cancel().catch(() => {}); throw new Error(`${url} es demasiado grande`); }
    trozos.push(value);
  }
  return Buffer.concat(trozos);
}

async function bajar(destino, forzar, fuente = FUENTE) {
  if (!forzar && fs.existsSync(destino)) {
    const guardado = fs.readFileSync(destino);
    if (huellaDe(guardado) === fuente.sha256) return guardado;
  }
  const r = await fetch(fuente.url, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${fuente.url} → HTTP ${r.status}`);
  const final = new URL(r.url || fuente.url);
  if (final.protocol !== 'https:' || final.hostname !== 'ebible.org') throw new Error(`termino en ${final.host}, no en ebible.org`);
  if (Number(r.headers.get('content-length') || 0) > ZIP_MAX) throw new Error('demasiado grande');
  const buf = await leerConTope(r, fuente.url);
  const h = huellaDe(buf);
  if (h !== fuente.sha256) throw new Error(`${fuente.url}: la huella cambio (${h}). eBible publico otra edicion: revisala y fija la nueva en su sha256.`);
  fs.writeFileSync(destino, buf);
  return buf;
}

const args = process.argv.slice(2);
const carpeta = args.find((a) => !a.startsWith('--'));
if (!carpeta) fallar('falta la carpeta de descargas: node tools/biblia-jesus.mjs <carpeta> [--bajar]');
const fuentes = path.resolve(carpeta);
/* Dentro del proyecto no, y se mira ANTES de crear nada (en Windows da igual mayuscula o minuscula, y un enlace se sigue hasta su destino).
   Si la carpeta aun no existe, se resuelve su ancestro mas cercano que si y se le suma lo que falta. */
const dentro = (() => {
  let existe = fuentes; const resto = [];
  while (!fs.existsSync(existe)) { resto.unshift(path.basename(existe)); const arriba = path.dirname(existe); if (arriba === existe) break; existe = arriba; }
  const real = path.join(fs.realpathSync(existe), ...resto);
  const rel = path.relative(fs.realpathSync(raiz), real);
  const r = process.platform === 'win32' ? rel.toLowerCase() : rel;
  return !path.isAbsolute(r) && !r.startsWith('..');
})();
if (dentro) fallar('la carpeta de descargas no puede estar dentro del proyecto');
fs.mkdirSync(fuentes, { recursive: true });

/* La WEB esta CONGELADA (tools/biblia.mjs): sus datos del sitio son de la edicion del 2026-11-20 y eBible ya publico otra. Si el zip de su
   huella no se puede bajar (ni esta en la carpeta de descargas), no se detiene todo: se AVISA y se reusan, tal cual, los datos de la WEB
   que ya tiene src/scripts/biblia/jesus.js (JESUS, PALABRAS_WEB, FRASES_WEB); solo se regenera lo de la ONBV. */
let zip = null, avisoWeb = '';
try { zip = await bajar(path.join(fuentes, 'eng-web_usfm.zip'), args.includes('--bajar')); } catch (e) { avisoWeb = e.message; }
const entradas = zip ? entradasDeZip(zip) : [];
const indice = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'web', 'indice.json'), 'utf8'));

const jesus = {}, palabras = {}, frases = {}, distintos = [];
let versos = 0, medias = 0;
for (const lib of (zip ? indice.libros : [])) {
  const e = entradas.find((x) => new RegExp(`^\\d{2,3}-${lib.usfm}eng-web\\.usfm$`).test(x.nombre));
  if (!e) fallar(`${lib.usfm} no esta en el zip`);
  let usfm;
  try { usfm = versosDeUsfm(leerEntrada(zip, e)); } catch (err) { fallar(`${lib.usfm}: ${err.message}`); }
  const sitio = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'web', `${String(lib.n).padStart(2, '0')}-${lib.usfm}.json`), 'utf8')).caps;
  for (const [clave, x] of usfm) {
    if (!x.rojas.length) continue;
    const [cap, v] = clave.split('.').map(Number);
    if (cap > lib.caps.length || v > lib.caps[cap - 1]) fallar(`${lib.usfm} ${cap}:${v} no existe en el sitio`);
    const todo = x.rojas.length === x.n;
    if (!todo) {
      const texto = sitio[cap - 1][v - 1];
      if (texto !== x.plano) { distintos.push(`${lib.usfm} ${cap}:${v}`); continue; }
      ((palabras[lib.usfm] ||= {})[cap] ||= {})[v] = tramos(x.rojas, x.n);
      const f = frasesDeVerso(x);
      /* [0, …, -1, 0] (empieza tras unos dos puntos, sin frases de otros, y habla hasta el final) es lo comun: no se escribe */
      if (f && (f[0] || f[2] !== -1 || f[3])) ((frases[lib.usfm] ||= {})[cap] ||= {})[v] = f;
      medias++;
    }
    ((jesus[lib.usfm] ||= {})[cap] ||= []).push(v);
    versos++;
  }
}
if (distintos.length) fallar(`el texto de estos versiculos no es el del sitio (otra edicion de la WEB): ${distintos.join(', ')}`);
if (zip) for (const [l, c, v] of EXTRA) { ((jesus[l] ||= {})[c] ||= []).push(v); versos++; }
else {
  console.warn(`\n  AVISO: no se pudo usar eng-web_usfm.zip (${avisoWeb}).\n  La WEB esta congelada: se reusan los datos de la WEB que ya tiene jesus.js; solo se regenera lo de la ONBV.\n`);
  const previo = await import(pathToFileURL(path.join(raiz, 'src', 'scripts', 'biblia', 'jesus.js')).href + '?previo=' + Date.now());
  const numeros = (lista) => lista.split(',').flatMap((t) => { const [a, b = a] = t.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
  for (const [l, caps] of Object.entries(previo.JESUS)) for (const [c, lista] of Object.entries(caps)) { ((jesus[l] ||= {})[c] ||= []).push(...numeros(lista)); versos += numeros(lista).length; }
  for (const [l, caps] of Object.entries(previo.PALABRAS_WEB)) for (const [c, vs] of Object.entries(caps)) for (const [v, t] of Object.entries(vs)) { ((palabras[l] ||= {})[c] ||= {})[v] = t; medias++; }
  for (const [l, caps] of Object.entries(previo.FRASES_WEB)) for (const [c, vs] of Object.entries(caps)) for (const [v, f] of Object.entries(vs)) ((frases[l] ||= {})[c] ||= {})[v] = f;
}

/* ---- La Biblia en Espanol Sencillo: ni una marca \wj (si las trae, hay que hacer PALABRAS_BES) ---- */
let zipBes, zipOnbv;
try { zipBes = await bajar(path.join(fuentes, 'spabes_usfm.zip'), args.includes('--bajar'), FUENTE_BES); zipOnbv = await bajar(path.join(fuentes, 'spaonbv_usfm.zip'), args.includes('--bajar'), FUENTE_ONBV); } catch (e) { fallar(e.message); }
let wjBes = 0;
for (const e of entradasDeZip(zipBes).filter((x) => /\.usfm$/.test(x.nombre))) wjBes += (leerEntrada(zipBes, e).match(/\\\+?wj\b/g) || []).length;
if (wjBes) fallar(`la BES trae ${wjBes} marcas \\wj: hay que generar PALABRAS_BES (ya no basta con las frases de la WEB)`);

/* ---- La Nueva Biblia Viva: sus marcas propias, solo donde la lista del sitio tambien da a Jesus ---- */
const entradasOnbv = entradasDeZip(zipOnbv);
const indiceOnbv = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'onbv', 'indice.json'), 'utf8'));
const palabrasOnbv = {}, soloOnbv = [], distintosOnbv = [];
let onbvMarcados = 0, onbvMedias = 0, onbvNinguno = 0;
const esJesus = (l, c, v) => ((jesus[l] || {})[c] || []).includes(v);
for (const lib of indiceOnbv.libros) {
  const e = entradasOnbv.find((x) => new RegExp(`^\\d{2,3}-${lib.usfm}spaonbv\\.usfm$`).test(x.nombre));
  if (!e) fallar(`${lib.usfm} no esta en el zip de la ONBV`);
  let usfm;
  try { usfm = versosDeUsfm(leerEntrada(zipOnbv, e), { titulos: true }); } catch (err) { fallar(`ONBV ${lib.usfm}: ${err.message}`); }
  const sitio = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'onbv', `${String(lib.n).padStart(2, '0')}-${lib.usfm}.json`), 'utf8')).caps;
  for (const [clave, x] of usfm) {
    const [cap, v] = clave.split('.').map(Number), h = x.hasta || v;
    if (cap > lib.caps.length || h > lib.caps[cap - 1]) fallar(`ONBV ${lib.usfm} ${cap}:${v} no existe en el sitio`);
    const rojo = x.rojas.length > 0;
    let delSitio = false;
    for (let k = v; k <= h; k++) if (esJesus(lib.usfm, cap, k)) delSitio = true;
    if (rojo) {
      onbvMarcados++;
      if (sitio[cap - 1][v - 1] !== x.plano) distintosOnbv.push(`${lib.usfm} ${cap}:${v}`);     // sin el mismo texto las palabras no caerian en su lugar
    }
    if (!delSitio) { if (rojo) soloOnbv.push(`${lib.usfm} ${cap}:${v}${x.hasta ? '-' + x.hasta : ''}`); continue; }
    if (!rojo) { ((palabrasOnbv[lib.usfm] ||= {})[cap] ||= {})[v] = '0'; onbvNinguno++; continue; }
    if (x.rojas.length === x.n) continue;                 // todo el versiculo: sin entrada
    ((palabrasOnbv[lib.usfm] ||= {})[cap] ||= {})[v] = tramos(x.rojas, x.n);
    onbvMedias++;
  }
}
if (distintosOnbv.length) fallar(`el texto de estos versiculos de la ONBV no es el del sitio (regenera con tools/biblia.mjs): ${distintosOnbv.join(', ')}`);

const linea = (o, f) => Object.entries(o).map(([k, x]) => `${k}: ${f(x)}`).join(', ');
const js = `/* GENERADO por tools/biblia-jesus.mjs — no se edita a mano. Las palabras de Jesus segun la World English Bible de eBible.org
   (sus marcas \\wj, ${FUENTE.url}, sha256 ${FUENTE.sha256}, revisado 2026-12-11), mas Lucas 17:36 (la WEB lo omite),
   y PALABRAS_ONBV de las marcas propias de la Biblica Open Nueva Biblia Viva (${FUENTE_ONBV.url}, sha256 ${FUENTE_ONBV.sha256}, revisado 2026-12-16;
   CC BY-SA 4.0, © 2006, 2008 Biblica, Inc.: aqui solo se guardan numeros de palabras, nunca su texto).
   JESUS: por libro y capitulo, los versiculos donde habla Jesus. PALABRAS_WEB: solo donde habla a medias, sus palabras en la
   WEB, contadas desde 1 y separadas por un espacio ('4-' = de la 4 al final). Lo usa biblia/rojo.js. */
export const JESUS = {
${Object.entries(jesus).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `'${tramos(vs)}'`)} }`).join(',\n')}
};

export const PALABRAS_WEB = {
${Object.entries(palabras).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `{ ${linea(vs, (t) => `'${t}'`)} }`)} }`).join(',\n')}
};

/* FRASES_WEB: como esta puesto lo que dice Jesus en un versiculo a medias, [antes, rojas, despues, cita] (tools/jesus-usfm.mjs,
   frasesDeVerso); sin entrada = [0, 0, -1, 0]. Sirve para poner el rojo en la Reina-Valera y en la Biblia en Espanol Sencillo, que no traen marcas. */
export const FRASES_WEB = {
${Object.entries(frases).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `{ ${linea(vs, (t) => `[${t.map((x) => String(Math.trunc(Number(x)))).join(', ')}]`)} }`)} }`).join(',\n')}
};

/* PALABRAS_ONBV: en la Nueva Biblia Viva, solo los versiculos de JESUS donde ella marca distinto: '0' = no marca a Jesus ahi (nada en rojo),
   un tramo ('4-', '3-5,9') = habla a medias (sus palabras, contadas desde 1 y separadas por un espacio); sin entrada = todo el versiculo.
   Lo que ella marca y la lista de JESUS no trae (se ignora): ${soloOnbv.join(', ') || 'nada'}. */
export const PALABRAS_ONBV = {
${Object.entries(palabrasOnbv).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `{ ${linea(vs, (t) => `'${t}'`)} }`)} }`).join(',\n')}
};
`;
fs.writeFileSync(path.join(raiz, 'src', 'scripts', 'biblia', 'jesus.js'), js);
console.log(`jesus.js: ${versos} versiculos con palabras de Jesus (${medias} a medias), ${(Buffer.byteLength(js) / 1024).toFixed(1)} KB`);
if (!zip) console.log(`AVISO: la WEB esta congelada (no se pudo usar eng-web_usfm.zip: ${avisoWeb}). Se reusaron sus datos de jesus.js; solo se regenero lo de la ONBV.`);
console.log(`ONBV: ${onbvMarcados} versiculos con \\wj propio; en la lista de Jesus: ${onbvMedias} a medias y ${onbvNinguno} sin marca ('0'); ${soloOnbv.length} marcados solo por ella (se ignoran): ${soloOnbv.join(', ')}. BES: ${wjBes} marcas \\wj.`);
