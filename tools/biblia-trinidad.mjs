/* DONDE HABLAN DIOS Y EL ESPIRITU SANTO, como datos quietos del sitio. Se corre UNA vez y lo que escribe se guarda en el repo:

     node tools/biblia-trinidad.mjs <carpeta-de-descargas> [--bajar]

   Baja de Glyssen (SIL y Faith Comes By Hearing, licencia MIT: public/biblia/licencia-glyssen.txt) la lista de quien habla en cada
   versiculo, hecha para grabar Biblias en audio. De ella solo salen numeros de versiculo, nunca texto. Despues suma y quita lo
   que el autor del sitio reviso a mano (tools/trinidad-listas.mjs). La descarga es un dato NO confiable: va fuera del proyecto, se
   comprueba su huella y se lee como texto.

   Escribe src/scripts/biblia/trinidad.js: DIOS y ESPIRITU, por libro y capitulo, los versiculos: '3,6-7'. (Jesus va en jesus.js.)
   Y src/scripts/biblia/trinidadNotas.js, que solo usa el comprobador del Taller: CITADO (donde otro repite a Dios, y de donde lo toma) y
   DUDOSO (donde unos oyen a Dios, a Jesus o al Espiritu y otros no). */
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { DUDOSOS, numerosDe, tramosDe, versosDePersonaje } from './glyssen.mjs';
import { DIOS_CITADO, DIOS_QUITAR, DIOS_SUMAR, ESPIRITU_LISTA } from './trinidad-listas.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMIT = '504e1435280db14474e63fb43cae862fe94b1ccb';
const FUENTE = {
  url: `https://raw.githubusercontent.com/sillsdev/Glyssen/${COMMIT}/GlyssenCharacters/Resources/CharacterVerse.txt`,
  sha256: '3007fb35bf9239e9633295f9c4966c1c125d86cd520d874aab3372ba9baa03f7'      // version 171, revisado 2026-12-12
};
const TOPE = 4 * 1024 * 1024;
function fallar(msj) { console.error('\n  TRINIDAD: ' + msj + '\n'); process.exit(1); }
const huellaDe = (buf) => createHash('sha256').update(buf).digest('hex');

const args = process.argv.slice(2), carpeta = args.find((a) => !a.startsWith('--'));
if (!carpeta) fallar('falta la carpeta de descargas: node tools/biblia-trinidad.mjs <carpeta> [--bajar]');
const fuentes = path.resolve(carpeta);
fs.mkdirSync(fuentes, { recursive: true });
const rel = path.relative(fs.realpathSync(raiz), fs.realpathSync(fuentes));
if (!path.isAbsolute(rel) && !rel.startsWith('..')) fallar('la carpeta de descargas no puede estar dentro del proyecto');

async function bajar(destino, forzar) {
  if (!forzar && fs.existsSync(destino)) { const b = fs.readFileSync(destino); if (huellaDe(b) === FUENTE.sha256) return b; }
  const r = await fetch(FUENTE.url, { redirect: 'error', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${FUENTE.url} → HTTP ${r.status}`);
  if (Number(r.headers.get('content-length') || 0) > TOPE) throw new Error('demasiado grande');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > TOPE) throw new Error('demasiado grande');
  if (huellaDe(buf) !== FUENTE.sha256) throw new Error(`la huella no es la esperada (${huellaDe(buf)})`);
  fs.writeFileSync(destino, buf);
  return buf;
}

const { LIBROS, versosDe } = await import(pathToFileURL(path.join(raiz, 'src/scripts/biblia/libros.js')).href);
const { canonica, leerReferencias } = await import(pathToFileURL(path.join(raiz, 'src/scripts/biblia/referencias.js')).href);
const { esDeJesus } = await import(pathToFileURL(path.join(raiz, 'src/scripts/biblia/rojo.js')).href);
let dios, dudas;
try {
  const texto = (await bajar(path.join(fuentes, 'CharacterVerse.txt'), args.includes('--bajar'))).toString('utf8');
  dios = versosDePersonaje(texto, 'God', versosDe);
  dudas = Object.fromEntries([['d', 'God'], ['j', 'Jesus'], ['e', 'Holy Spirit, the']].map(([k, quien]) => [k, versosDePersonaje(texto, quien, versosDe, DUDOSOS)]));
} catch (e) { fallar(e.message); }

const abrir = (lista) => lista.flatMap(([l, c, vs]) => numerosDe(vs).map((v) => { if (v > versosDe(l, c)) fallar(`${l} ${c}:${v} no existe`); return [l, c, v]; }));
const clave = (x) => x.join('.');
const fuera = new Set(abrir(DIOS_QUITAR).map(clave));
const todoDios = [...dios, ...abrir(DIOS_SUMAR), ...abrir(DIOS_CITADO)].filter((x) => !fuera.has(clave(x)));

function tabla(lista) {
  const t = {};
  for (const [l, c, v] of lista) ((t[l] ||= {})[c] ||= []).push(v);
  const filas = LIBROS.map((x) => x.usfm).filter((l) => t[l]).map((l) => `  '${l}': { ${Object.keys(t[l]).map(Number).sort((a, b) => a - b).map((c) => `${c}: '${tramosDe(t[l][c])}'`).join(', ')} }`);
  return `{\n${filas.join(',\n')}\n}`;
}
const js = `/* GENERADO por tools/biblia-trinidad.mjs — no se edita a mano. Donde habla Dios y donde habla el Espiritu Santo: por libro y capitulo, los
   versiculos. DIOS sale de Glyssen (Copyright (c) 2014-2020 SIL LSDev and Faith Comes By Hearing, licencia MIT, entera en
   public/biblia/licencia-glyssen.txt; CharacterVerse.txt, commit ${COMMIT}), con lo revisado a mano en tools/trinidad-listas.mjs; ESPIRITU
   es entera de esa lista. Solo dice en que versiculos: no que palabras. Lo de Jesus va en biblia/jesus.js. */
export const DIOS = ${tabla(todoDios)};

export const ESPIRITU = ${tabla(abrir(ESPIRITU_LISTA))};
`;
fs.writeFileSync(path.join(raiz, 'src', 'scripts', 'biblia', 'trinidad.js'), js);

/* Lo dudoso que ninguna lista segura dice ya, y que no se quito a mano */
const seguro = { d: new Set(todoDios.map(clave)), e: new Set(abrir(ESPIRITU_LISTA).map(clave)), j: { has: (k) => { const [l, c, v] = k.split('.'); return esDeJesus(l, Number(c), Number(v)); } } };
const dudoso = Object.fromEntries(Object.entries(dudas).map(([k, lista]) => [k, lista.filter((x) => !seguro[k].has(clave(x)) && !fuera.has(clave(x)))]));
/* «Oseas 2:23 y 1:10» → ['HOS.2.23', 'HOS.1.10']; un motivo sin referencia (Hebreos 1) queda sin fuente */
const citado = {};
for (const [l, c, vs, motivo] of DIOS_CITADO) ((citado[l] ||= {})[c] ||= []).push([tramosDe(numerosDe(vs)), leerReferencias(motivo, { idioma: 'es' }).map(canonica).filter(Boolean)]);
const notas = `/* GENERADO por tools/biblia-trinidad.mjs — no se edita a mano. Solo lo carga el comprobador del Taller (biblia/consultaVoz.js).
   CITADO: donde un apostol o un evangelista repite lo que Dios dijo: [versiculos, de donde lo toma]. Revisado a mano (tools/trinidad-listas.mjs).
   DUDOSO: donde las listas no se ponen de acuerdo en si habla Dios (d), Jesus (j) o el Espiritu (e). Sale de Glyssen, como trinidad.js (licencia
   MIT, public/biblia/licencia-glyssen.txt): sus filas «Potential» y «Alternate». */
export const CITADO = {\n${Object.entries(citado).map(([l, caps]) => `  '${l}': ${JSON.stringify(caps)}`).join(',\n')}\n};\n\nexport const DUDOSO = {\n${Object.entries(dudoso).map(([k, lista]) => `  ${k}: ${tabla(lista).replace(/\n/g, '\n  ')}`).join(',\n')}\n};\n`;
fs.writeFileSync(path.join(raiz, 'src', 'scripts', 'biblia', 'trinidadNotas.js'), notas);
console.log(`trinidadNotas.js: ${Object.entries(dudoso).map(([k, x]) => `${k} ${new Set(x.map(clave)).size}`).join(', ')} dudosos, ${(Buffer.byteLength(notas) / 1024).toFixed(1)} KB`);
console.log(`trinidad.js: Dios en ${new Set(todoDios.map(clave)).size} versiculos, el Espiritu en ${abrir(ESPIRITU_LISTA).length}, ${(Buffer.byteLength(js) / 1024).toFixed(1)} KB`);
