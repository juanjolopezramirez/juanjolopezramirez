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
     FRASES_WEB     en esos, cuantas frases dicen otros antes y despues, y si otro lo cita (para el rojo de la Reina-Valera)
   Ademas, a mano: Lucas 17:36, que la WEB omite y la Reina-Valera 1909 trae (palabras de Jesus). */
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { frasesDeVerso, tramos, versosDeUsfm } from './jesus-usfm.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUENTE = {
  url: 'https://ebible.org/Scriptures/eng-web_usfm.zip',
  detalles: 'https://ebible.org/find/details.php?id=eng-web',
  sha256: '984d0b408d89bad316f591e10f333b6f8184462fba6e57cd9de557970c7c5fc1'      // eng-web_usfm.zip, revisado 2026-12-11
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

async function bajar(destino, forzar) {
  if (!forzar && fs.existsSync(destino)) {
    const guardado = fs.readFileSync(destino);
    if (huellaDe(guardado) === FUENTE.sha256) return guardado;
  }
  const r = await fetch(FUENTE.url, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${FUENTE.url} → HTTP ${r.status}`);
  const final = new URL(r.url || FUENTE.url);
  if (final.protocol !== 'https:' || final.hostname !== 'ebible.org') throw new Error(`termino en ${final.host}, no en ebible.org`);
  if (Number(r.headers.get('content-length') || 0) > ZIP_MAX) throw new Error('demasiado grande');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > ZIP_MAX) throw new Error('demasiado grande');
  const h = huellaDe(buf);
  if (h !== FUENTE.sha256) throw new Error(`la huella cambio (${h}). eBible publico otra edicion: revisala y fija la nueva en FUENTE.sha256.`);
  fs.writeFileSync(destino, buf);
  return buf;
}

const args = process.argv.slice(2);
const carpeta = args.find((a) => !a.startsWith('--'));
if (!carpeta) fallar('falta la carpeta de descargas: node tools/biblia-jesus.mjs <carpeta> [--bajar]');
const fuentes = path.resolve(carpeta);
fs.mkdirSync(fuentes, { recursive: true });
/* Dentro del proyecto no (en Windows da igual mayuscula o minuscula, y un enlace se sigue hasta su destino) */
const dentro = (() => {
  const rel = path.relative(fs.realpathSync(raiz), fs.realpathSync(fuentes));
  const r = process.platform === 'win32' ? rel.toLowerCase() : rel;
  return !path.isAbsolute(r) && !r.startsWith('..');
})();
if (dentro) fallar('la carpeta de descargas no puede estar dentro del proyecto');

let zip;
try { zip = await bajar(path.join(fuentes, 'eng-web_usfm.zip'), args.includes('--bajar')); } catch (e) { fallar(e.message); }
const entradas = entradasDeZip(zip);
const indice = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'web', 'indice.json'), 'utf8'));

const jesus = {}, palabras = {}, frases = {}, distintos = [];
let versos = 0, medias = 0;
for (const lib of indice.libros) {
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
for (const [l, c, v] of EXTRA) { ((jesus[l] ||= {})[c] ||= []).push(v); versos++; }

const linea = (o, f) => Object.entries(o).map(([k, x]) => `${k}: ${f(x)}`).join(', ');
const js = `/* GENERADO por tools/biblia-jesus.mjs — no se edita a mano. Las palabras de Jesus segun la World English Bible de eBible.org
   (sus marcas \\wj, ${FUENTE.url}, sha256 ${FUENTE.sha256}, revisado 2026-12-11), mas Lucas 17:36 (la WEB lo omite).
   JESUS: por libro y capitulo, los versiculos donde habla Jesus. PALABRAS_WEB: solo donde habla a medias, sus palabras en la
   WEB, contadas desde 1 y separadas por un espacio ('4-' = de la 4 al final). Lo usa biblia/rojo.js. */
export const JESUS = {
${Object.entries(jesus).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `'${tramos(vs)}'`)} }`).join(',\n')}
};

export const PALABRAS_WEB = {
${Object.entries(palabras).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `{ ${linea(vs, (t) => `'${t}'`)} }`)} }`).join(',\n')}
};

/* FRASES_WEB: como esta puesto lo que dice Jesus en un versiculo a medias, [antes, rojas, despues, cita] (tools/jesus-usfm.mjs,
   frasesDeVerso); sin entrada = [0, 0, -1, 0]. Sirve para poner el rojo en la Reina-Valera, que no trae marcas. */
export const FRASES_WEB = {
${Object.entries(frases).map(([l, caps]) => `  '${l}': { ${linea(caps, (vs) => `{ ${linea(vs, (t) => `[${t.map((x) => String(Math.trunc(Number(x)))).join(', ')}]`)} }`)} }`).join(',\n')}
};
`;
fs.writeFileSync(path.join(raiz, 'src', 'scripts', 'biblia', 'jesus.js'), js);
console.log(`jesus.js: ${versos} versiculos con palabras de Jesus (${medias} a medias), ${(Buffer.byteLength(js) / 1024).toFixed(1)} KB`);
