/* Pruebas de la Biblia del lector. Sin dependencias:

     node tools/test-biblia.mjs

   Prueban src/scripts/biblia/ (libros.js, referencias.js, cargar.js) y los datos de public/biblia/ que escribe
   tools/biblia.mjs: el lector de citas en espanol y en ingles (rangos, listas, choques de abreviaturas, tildes,
   ordinales, rechazos y el modo «auto»), la ida y vuelta de la forma canonica, el enlace a Bible Gateway, el cargador
   con un fetch de mentira (tamano, forma, version, memoria LRU) y versiculos de verdad en las dos versiones.
   Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import fs from 'node:fs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);

const { LIBROS, libroDe, versosDe, buscarLibro, plano, TRONCOS } = await cargar('src/scripts/biblia/libros.js');
const { VERSOS } = await cargar('src/scripts/biblia/versos.js');
const { leerReferencias, canonica, deCanonica, rotulo, enlaceGateway, idiomaDeVersion } = await cargar('src/scripts/biblia/referencias.js');
const { cargarPasaje, rutaLibro, libroValido, vaciarMemoria, enMemoria, MAX_BYTES, VERSIONES, baseSegura, existeEn, cobertura, esParcial, motivoSinTexto, limitarVersos, MAX_VERSOS_MOSTRAR } = await cargar('src/scripts/biblia/cargar.js');
const { textoParaLeer } = await cargar('src/scripts/biblia/mostrar.js');
const { versosEn, COMUNES } = await cargar('src/scripts/biblia/libros.js');
const textos = await cargar('src/i18n/ui.js');
const { vozEnRef } = await cargar('src/scripts/biblia/vozEnCita.js');
const jesusEnRef = (r) => vozEnRef(r, 'j');

let n = 0;
let mal = 0;
const pendientes = [];
const ok = (nombre, fn) => {
  const fallo = (e) => { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); };
  try {
    const r = fn();
    if (r && typeof r.then === 'function') { pendientes.push(r.then(() => { n++; console.log('  ok  ' + nombre); }, fallo)); return; }
    n++; console.log('  ok  ' + nombre);
  } catch (e) { fallo(e); }
};
const enOrden = async (nombre, fn) => { try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); } };

const C = (texto, op = {}) => leerReferencias(texto, op).map(canonica);
const igual = (texto, esperado, op) => assert.deepEqual(C(texto, op), esperado, texto);

/* ------------------------------------------------------------------ */
console.log('los libros');
ok('66 libros, numerados 1-66, codigos USFM unicos, 1189 capitulos', () => {
  assert.equal(LIBROS.length, 66);
  assert.deepEqual(LIBROS.map((l) => l.n), Array.from({ length: 66 }, (_, i) => i + 1));
  assert.equal(new Set(LIBROS.map((l) => l.usfm)).size, 66);
  assert.equal(LIBROS.reduce((s, l) => s + l.caps, 0), 1189);
});
ok('versos.js tiene un capitulo por capitulo de libros.js y nada vacio', () => {
  assert.equal(Object.keys(VERSOS).length, 66);
  for (const l of LIBROS) {
    assert.equal(VERSOS[l.usfm].length, l.caps, l.usfm);
    assert.ok(VERSOS[l.usfm].every((x) => Number.isInteger(x) && x > 0 && x <= 176), l.usfm);
  }
  assert.equal(versosDe('PSA', 119), 176);
  assert.equal(versosDe('JHN', 3), 36);
  assert.equal(versosDe('JHN', 22), 0);
  assert.equal(versosDe('XXX', 1), 0);
});
ok('ningun tronco lleva tildes ni mayusculas (se compara contra el texto aplanado)', () => {
  for (const t of TRONCOS) assert.equal(plano(t), t, t);
});
ok('plano() mide lo mismo que la entrada (los desplazamientos valen en el original)', () => {
  for (const s of ['Éxodo 3:14', 'Génesis', 'ÑANDÚ ü ß İ', 'emoji 😀 Juan', '1.ª Corintios']) assert.equal(plano(s).length, s.length, s);
  assert.equal(plano('Éxodo JEREMÍAS'), 'exodo jeremias');
});
ok('buscarLibro: el idioma pedido primero, el otro despues', () => {
  assert.equal(buscarLibro(null, 'jn', 'es').usfm, 'JHN');
  assert.equal(buscarLibro(1, 'jn', 'es').usfm, '1JN');
  assert.equal(buscarLibro(null, 'John', 'es').usfm, 'JHN');
  assert.equal(buscarLibro(null, 'Jeremías', 'en').usfm, 'JER');
  assert.equal(buscarLibro(4, 'juan', 'es'), null);
  assert.equal(buscarLibro(null, 'corintios', 'es'), null);
});

/* ------------------------------------------------------------------ */
console.log('\ncitas en espanol');
ok('solo capitulo, versiculo, entre parentesis', () => {
  igual('Salmo 139', ['PSA.139']);
  igual('Juan 13:3', ['JHN.13.3']);
  igual('(Juan 13:3)', ['JHN.13.3']);
});
ok('desde/hasta/texto apuntan al original', () => {
  const [r] = leerReferencias('Lee (Juan 13:3) hoy.');
  assert.equal(r.desde, 5); assert.equal(r.hasta, 14); assert.equal(r.texto, 'Juan 13:3');
  const t = 'Jeremías 1:4-5 y el Salmo 139';
  const [a, b] = leerReferencias(t);
  assert.deepEqual([a.desde, a.hasta, a.texto], [0, 14, 'Jeremías 1:4-5']);
  assert.deepEqual([b.desde, b.hasta, b.texto], [20, 29, 'Salmo 139']);
  assert.equal(t.slice(b.desde, b.hasta), b.texto);
});
ok('rangos: guion, raya, entre capitulos, de capitulos', () => {
  igual('Lucas 15:11-32', ['LUK.15.11-32']);
  igual('Lucas 15:11–32', ['LUK.15.11-32']);
  igual('Lucas 15:11 — 32', ['LUK.15.11-32']);
  igual('Juan 3:16–4:2', ['JHN.3.16-4.2']);
  igual('Mateo 5–7', ['MAT.5-7']);
  igual('Mateo 5-7', ['MAT.5-7']);
  const [r] = leerReferencias('Juan 3:16–4:2');
  assert.deepEqual({ ...r, desde: 0, hasta: 0, texto: '' }, { libro: 'JHN', cap: 3, v1: 16, cap2: 4, v2: 2, desde: 0, hasta: 0, texto: '' });
  const [s] = leerReferencias('Salmo 139');
  assert.equal(s.v1, null); assert.equal(s.v2, null); assert.equal('cap2' in s, false);
  const [j] = leerReferencias('Jeremías 1:4-5');
  assert.deepEqual([j.libro, j.cap, j.v1, j.v2], ['JER', 1, 4, 5]);
});
ok('listas: «y», «;» sigue el mismo libro, «,» tras versiculo es versiculo', () => {
  igual('Jeremías 1:4-5 y el Salmo 139', ['JER.1.4-5', 'PSA.139']);
  igual('Sal 23; 24:1-3', ['PSA.23', 'PSA.24.1-3']);
  igual('Mateo 3:17 y 4:3', ['MAT.3.17', 'MAT.4.3']);
  igual('Juan 3:16, 18', ['JHN.3.16', 'JHN.3.18']);
  igual('Juan 3:16, 18-20', ['JHN.3.16', 'JHN.3.18-20']);
  igual('Juan 3:16; 5', ['JHN.3.16', 'JHN.5']);
  igual('Salmos 23, 24', ['PSA.23', 'PSA.24']);
  igual('Juan 3:16; 1 Juan 4:8', ['JHN.3.16', '1JN.4.8']);
  igual('Romanos 8:28, 1 Corintios 13:4', ['ROM.8.28', '1CO.13.4']);
  igual('Juan 3:16 y Romanos 5:8', ['JHN.3.16', 'ROM.5.8']);
});
ok('separador «:» (con espacios), «.» pegado y «,» pegado si el versiculo existe', () => {
  igual('Juan 3.16', ['JHN.3.16']);
  igual('Juan 3:16', ['JHN.3.16']);
  igual('Juan 3: 16', ['JHN.3.16']);
  igual('Juan 3 : 16', ['JHN.3.16']);
  igual('Jn 3,16', ['JHN.3.16']);
  igual('Juan 3,16', ['JHN.3.16']);
  igual('Mt 5,3-12', ['MAT.5.3-12']);
  igual('Salmos 23,24', ['PSA.23', 'PSA.24']);          // Salmo 23 no tiene versiculo 24: la coma es lista
  igual('Salmos 53, 54', ['PSA.53', 'PSA.54']);         // con espacio, siempre lista
  igual('Juan 3, 16', ['JHN.3', 'JHN.16']);
  igual('Lee Juan 3. Luego reza.', ['JHN.3']);
  const [r] = leerReferencias('Lee Jn 3,16.');
  assert.deepEqual([r.desde, r.hasta, r.texto], [4, 11, 'Jn 3,16']);
});
ok('sufijos de versiculo y signo menos (−) como rango', () => {
  igual('Juan 3:16b-18', ['JHN.3.16-18']);
  igual('Juan 3:16a', ['JHN.3.16']);
  igual('Efesios 2:8−9', ['EPH.2.8-9']);
});
ok('NFC/NFD: «Jeremías» con la tilde suelta se lee y las posiciones son las del original', () => {
  const nfd = 'Ver Jeremías 1:5 hoy'.normalize('NFD');
  assert.notEqual(nfd, nfd.normalize('NFC'));
  const [r] = leerReferencias(nfd);
  assert.equal(canonica(r), 'JER.1.5');
  assert.equal(nfd.slice(r.desde, r.hasta), r.texto);
  assert.equal(r.texto.normalize('NFC'), 'Jeremías 1:5');
  const [s] = leerReferencias(nfd + ' y Éxodo 3:14'.normalize('NFD'));
  assert.equal(canonica(s), 'JER.1.5');
  const t = leerReferencias(('Éxodo 3:14 y Jeremías 1:5').normalize('NFD'));
  assert.deepEqual(t.map((x) => x.texto.normalize('NFC')), ['Éxodo 3:14', 'Jeremías 1:5']);
});
ok('el ordinal que no cuadra se descarta: «Capítulo 3 de Juan 3:16», «Versículo 2 Juan 3:16»', () => {
  igual('Capítulo 3 de Juan 3:16', ['JHN.3.16']);
  igual('Versículo 2 Juan 3:16', ['JHN.3.16']);
  const [r] = leerReferencias('Capítulo 3 de Juan 3:16');
  assert.equal(r.texto, 'Juan 3:16');
  igual('2 Juan 6', ['2JN.1.6']);                      // el que si cuadra se queda
});
ok('«Primera Epístola de Juan», «Primera carta a los Corintios», «First Epistle of John»', () => {
  igual('Primera Epístola de Juan 4:8', ['1JN.4.8']);
  igual('Primera epistola de San Juan 4:8', ['1JN.4.8']);
  igual('Primera carta de Juan 1:9', ['1JN.1.9']);
  igual('Primera carta a los Corintios 13:4', ['1CO.13.4']);
  igual('Segunda carta a Timoteo 3:16', ['2TI.3.16']);
  igual('First Epistle of John 4:8', ['1JN.4.8'], { idioma: 'en' });
  igual('Second Letter to the Corinthians 5:17', ['2CO.5.17'], { idioma: 'en' });
});
ok('tildes opcionales y mayusculas indiferentes (fuera de auto)', () => {
  igual('Jeremias 1:5', ['JER.1.5']);
  igual('JEREMÍAS 1:5', ['JER.1.5']);
  igual('Exodo 3:14', ['EXO.3.14']);
  igual('Éxodo 3:14', ['EXO.3.14']);
  igual('genesis 1:1', ['GEN.1.1']);
  igual('Gálatas 2:20 y Galatas 5:22', ['GAL.2.20', 'GAL.5.22']);
  igual('Nahum 1:7', ['NAM.1.7']);
});
ok('ordinales: 1, I, 1ra, 1a, 1.ª, Primera, Primero, 1 de, II, Segunda, 2do, 3ra, Tercera', () => {
  for (const t of ['1 Juan 4:8', 'I Juan 4:8', '1ra Juan 4:8', '1ra. Juan 4:8', '1a Juan 4:8', '1.ª Juan 4:8', '1ª Juan 4:8', 'Primera Juan 4:8', 'Primera de Juan 4:8', '1 de Juan 4:8', '1Jn 4:8', '1 Jn 4:8']) igual(t, ['1JN.4.8']);
  igual('Primero de Samuel 3:10', ['1SA.3.10']);
  igual('1 S 3:10', ['1SA.3.10']);
  igual('II Reyes 5:14', ['2KI.5.14']);
  igual('2do Reyes 5', ['2KI.5']);
  igual('Segunda de Pedro 3:9', ['2PE.3.9']);
  igual('2 Ti 3:16', ['2TI.3.16']);
  igual('3ra Juan 2', ['3JN.1.2']);
  igual('Tercera de Juan 1:4', ['3JN.1.4']);
  igual('1 Co 13:4', ['1CO.13.4']);
  igual('1Co13:4', ['1CO.13.4']);
  igual('1 Cr 16:34', ['1CH.16.34']);
  igual('1 Tes 5:17', ['1TH.5.17']);
});
ok('choques: Jn / 1 Jn, Fil / Flm, Jue / Jud, Ez / Esd', () => {
  igual('Jn 3:16', ['JHN.3.16']);
  igual('1 Jn 3:16', ['1JN.3.16']);
  igual('Fil 4:13', ['PHP.4.13']);
  igual('Flm 6', ['PHM.1.6']);
  igual('Filemón 1:6', ['PHM.1.6']);
  igual('Jue 6:12', ['JDG.6.12']);
  igual('Jud 3', ['JUD.1.3']);
  igual('Judas 24-25', ['JUD.1.24-25']);
  igual('Ez 37:1', ['EZK.37.1']);
  igual('Esd 7:10', ['EZR.7.10']);
  igual('Ezequiel 36:26', ['EZK.36.26']);
});
ok('Salmo / Salmos / Sal, Cantares / Cantar de los Cantares, Apocalipsis', () => {
  igual('Salmo 23', ['PSA.23']);
  igual('Salmos 23:1', ['PSA.23.1']);
  igual('Sal 23:1', ['PSA.23.1']);
  igual('Cantares 2:4', ['SNG.2.4']);
  igual('Cantar de los Cantares 2:4', ['SNG.2.4']);
  igual('Cant 8:6', ['SNG.8.6']);
  igual('Apocalipsis 21:4', ['REV.21.4']);
  igual('Ap 3:20', ['REV.3.20']);
  igual('Hechos 2:38', ['ACT.2.38']);
  igual('Hch 2:38', ['ACT.2.38']);
});
ok('libros de un capitulo: el numero solo es versiculo', () => {
  igual('Abdías 15', ['OBA.1.15']);
  igual('2 Juan 6', ['2JN.1.6']);
  igual('Judas 1:3', ['JUD.1.3']);
  igual('Judas 3, 5', ['JUD.1.3', 'JUD.1.5']);
});
ok('rechazos: fuera de rango, «1 de mayo», numeros sueltos, rangos al reves', () => {
  igual('Juan 99:1', []);
  igual('Juan 3:99', []);
  igual('Juan 22', []);
  igual('1 de mayo', []);
  igual('El 1 de mayo de 2024', []);
  igual('Juan 1 de mayo', []);
  igual('3:16', []);
  igual('En 1990 vinieron 3 personas, 16:30 h', []);
  igual('Juan 3:16-10', []);
  igual('Mateo 7–5', []);
  igual('Abdías 22', []);
  igual('3 Juan 3:16', ['JHN.3.16']);       // 3 Juan no tiene capitulo 3: se lee sin el ordinal (como «Capítulo 3 de Juan 3:16»)
  igual('3 Juan 22:1', []);                 // ni 3 Juan ni Juan tienen capitulo 22
  igual('Juan 3:16:20', []);
  igual('Juanito 3:16', []);
  igual('Juan3', ['JHN.3']);                 // pegado vale fuera de auto
  igual('Juan 0:1', []);
  igual('Juan 3:0', []);
  igual('', []);
  assert.deepEqual(leerReferencias(null), []);
});
ok('texto largo (300 KB): se lee por trozos sin perder ni repetir citas, con posiciones exactas', () => {
  const largo = 'Juan 3:16 '.repeat(30000);
  const r = leerReferencias(largo);
  assert.equal(r.length, 30000);
  assert.ok(r.every((x, i) => x.desde === 10 * i && x.hasta === 10 * i + 9 && x.texto === 'Juan 3:16'));
  /* una lista que cruza el corte de un trozo sigue con su libro */
  const relleno = 'palabra '.repeat(12499);                       // 99.992 letras
  const t = relleno + 'Sal 23; 24:1-3; 25 y fin';
  assert.deepEqual(leerReferencias(t).map((x) => [canonica(x), t.slice(x.desde, x.hasta)]), [['PSA.23', 'Sal 23'], ['PSA.24.1-3', '24:1-3'], ['PSA.25', '25']]);
  /* sin espacios donde cortar */
  const pegado = 'x'.repeat(150000) + ' Juan 3:16';
  assert.deepEqual(C(pegado), ['JHN.3.16']);
  assert.deepEqual(leerReferencias('a'.repeat(5000001)), []);    // por encima del tope: nada
});
ok('una lista se corta en lo invalido sin perder lo bueno', () => {
  igual('Juan 3:16, 99', ['JHN.3.16']);
  igual('Sal 23; 151', ['PSA.23']);
});

/* ------------------------------------------------------------------ */
console.log('\ncitas en ingles');
ok('nombres, rangos y listas en ingles', () => {
  const en = { idioma: 'en' };
  igual('John 3:16', ['JHN.3.16'], en);
  igual('Jeremiah 1:4-5 and Psalm 139', ['JER.1.4-5', 'PSA.139'], en);
  igual('Psalms 23; 24:1-3', ['PSA.23', 'PSA.24.1-3'], en);
  igual('Matthew 5–7', ['MAT.5-7'], en);
  igual('Luke 15:11-32', ['LUK.15.11-32'], en);
  igual('Matthew 3:17 and 4:3', ['MAT.3.17', 'MAT.4.3'], en);
  igual('Song of Songs 2:4', ['SNG.2.4'], en);
  igual('Song of Solomon 2:4', ['SNG.2.4'], en);
  igual('Revelation 21:4', ['REV.21.4'], en);
  igual('Revelations 21:4', ['REV.21.4'], en);
  igual('Phil 4:13', ['PHP.4.13'], en);
  igual('Phlm 6', ['PHM.1.6'], en);
  igual('Jude 3', ['JUD.1.3'], en);
  igual('Judg 6:12', ['JDG.6.12'], en);
  igual('Ezek 37:1', ['EZK.37.1'], en);
  igual('Ezra 7:10', ['EZR.7.10'], en);
  igual('Job 38:4', ['JOB.38.4'], en);
  igual('Acts 2:38', ['ACT.2.38'], en);
  igual('Numbers 6:24-26', ['NUM.6.24-26'], en);
});
ok('ordinales en ingles: 1, I, 1st, First, II, 2nd, Second, III, 3rd, Third', () => {
  const en = { idioma: 'en' };
  for (const t of ['1 John 1:9', 'I John 1:9', '1st John 1:9', 'First John 1:9', '1 Jn 1:9', '1Jn 1:9']) igual(t, ['1JN.1.9'], en);
  igual('II Corinthians 5:17', ['2CO.5.17'], en);
  igual('2nd Corinthians 5:17', ['2CO.5.17'], en);
  igual('Second Corinthians 5:17', ['2CO.5.17'], en);
  igual('III John 4', ['3JN.1.4'], en);
  igual('3rd John 4', ['3JN.1.4'], en);
  igual('Third John 4', ['3JN.1.4'], en);
  igual('1 Kings 19:12', ['1KI.19.12'], en);
  igual('2 Chronicles 7:14', ['2CH.7.14'], en);
});
ok('un texto en espanol puede citar en ingles y al reves', () => {
  igual('John 3:16', ['JHN.3.16'], { idioma: 'es' });
  igual('Juan 3:16', ['JHN.3.16'], { idioma: 'en' });
});

/* ------------------------------------------------------------------ */
console.log('\nmodo auto (texto corrido)');
ok('minusculas no cuentan: job, acts, numbers, juan', () => {
  const en = { idioma: 'en', auto: true };
  igual('I got a job 3 days ago', [], en);
  igual('the acts 2 and 3 were long', [], en);
  igual('numbers 3 and 4 are odd', [], en);
  igual('read john 3:16', [], en);
  igual('juan 3:16 dice', [], { idioma: 'es', auto: true });
  igual('read John 3:16', ['JHN.3.16'], en);
  igual('Acts 2:38 says', ['ACT.2.38'], en);
});
ok('abreviaturas que son palabras: solo con capitulo:versiculo', () => {
  const es = { idioma: 'es', auto: true };
  const en = { idioma: 'en', auto: true };
  igual('Sal 2 cucharadas', [], es);
  igual('Sal 23:1', ['PSA.23.1'], es);
  igual('Is 5 enough?', [], en);
  igual('Is 53:5', ['ISA.53.5'], en);
  igual('Job 38', [], en);
  igual('Job 38', ['JOB.38'], es);
  igual('Job 38:4', ['JOB.38.4'], en);
  igual('Mi 6:8', ['MIC.6.8'], es);
  igual('Mi 6 hermanos', [], es);
});
ok('auto exige numero tras el libro y no confunde nombres ni fechas', () => {
  const es = { idioma: 'es', auto: true };
  igual('Juan y Lucas vinieron', [], es);
  igual('Juan 1 de mayo', [], es);
  igual('Lucas tiene 15 años', [], es);
  igual('Como dice Jeremías 1:4-5 y el Salmo 139, Dios nos conoce.', ['JER.1.4-5', 'PSA.139'], es);
  igual('Mateo 3:17 y 4:3', ['MAT.3.17', 'MAT.4.3'], es);
});
ok('auto: «y» + numero suelto no sigue la lista; «,» y «;» si', () => {
  const es = { idioma: 'es', auto: true };
  igual('Juan 3:16 y 18 personas', ['JHN.3.16'], es);
  igual('Juan 3:16 y 18 personas', ['JHN.3.16', 'JHN.3.18']);
  igual('Juan 3:16, 18', ['JHN.3.16', 'JHN.3.18'], es);
});
ok('auto: abreviatura comun sin versiculo vale con punto o entre parentesis', () => {
  const es = { idioma: 'es', auto: true };
  const en = { idioma: 'en', auto: true };
  igual('Lee (Sal 23) hoy', ['PSA.23'], es);
  igual('Sal. 23', ['PSA.23'], es);
  igual('Is. 53', ['ISA.53'], en);
  igual('(Ap 21)', ['REV.21'], es);
  igual('Ap 21', [], es);
  igual('Ex. 20', ['EXO.20'], es);
  igual('Ex 20', [], es);
  igual('( Ex 20 )', ['EXO.20'], es);
  igual('(Sal 23; 24:1-3)', ['PSA.23', 'PSA.24.1-3'], es);
  igual('sal. 2 cucharadas', [], es);                   // minuscula: sigue sin contar
  igual('Is 5 enough?', [], en);
  igual('(Job 38)', ['JOB.38'], en);
});
ok('auto: el romano en minuscula no es ordinal', () => {
  igual('I John 1:9', ['1JN.1.9'], { idioma: 'en', auto: true });
  igual('i John 1:9', ['JHN.1.9'], { idioma: 'en', auto: true });
});

/* ------------------------------------------------------------------ */
console.log('\nforma canonica, rotulo, Bible Gateway');
ok('canonica: JER.1.4-5, PSA.139, JHN.3.16-4.2, MAT.5-7, JHN.3.16', () => {
  assert.equal(canonica({ libro: 'JER', cap: 1, v1: 4, v2: 5 }), 'JER.1.4-5');
  assert.equal(canonica({ libro: 'PSA', cap: 139, v1: null, v2: null }), 'PSA.139');
  assert.equal(canonica({ libro: 'JHN', cap: 3, v1: 16, cap2: 4, v2: 2 }), 'JHN.3.16-4.2');
  assert.equal(canonica({ libro: 'MAT', cap: 5, cap2: 7, v1: null, v2: null }), 'MAT.5-7');
  assert.equal(canonica({ libro: 'JHN', cap: 3, v1: 16, v2: 16 }), 'JHN.3.16');
  assert.equal(canonica({ libro: 'JHN', cap: 30, v1: null, v2: null }), null);
  assert.equal(canonica(null), null);
});
ok('ida y vuelta: todo lo leido vuelve igual desde su forma canonica', () => {
  const textos = ['Jeremías 1:4-5 y el Salmo 139', 'Juan 3:16–4:2', 'Mateo 5–7', 'Sal 23; 24:1-3', 'Judas 3-5', '1 Juan 4:8', 'Lucas 15:11-32', 'Mateo 5:1-7:29', 'Mateo 5–7:3', 'Apocalipsis 22'];
  for (const t of textos) {
    for (const r of leerReferencias(t)) {
      const { desde, hasta, texto, ...pura } = r;
      assert.deepEqual(deCanonica(canonica(r)), pura, t);
    }
  }
  for (const l of LIBROS) {
    const ultimo = { libro: l.usfm, cap: l.caps, v1: 1, v2: versosDe(l.usfm, l.caps) };
    assert.deepEqual(deCanonica(canonica(ultimo)), ultimo, l.usfm);
  }
});
ok('deCanonica es estricta: basura → null', () => {
  for (const s of ['JHN.3.16-16', 'JHN.03.16', 'XXX.1', 'JHN.22', 'JHN.3.16-2', 'JHN.3-4.2', 'jhn.3.16', '', 'JHN.3.16 ', ' JHN.3.16', '<script>', 'JHN.3.16-4.99', 'JHN.3.16.1', 'JHN..3', 'PSA.139-139', 'JUD.3', 'JHN.3.0', 'JHN.3.16-3.18', 'A'.repeat(40)]) {
    assert.equal(deCanonica(s), null, s);
  }
  for (const x of [null, undefined, 42, {}, ['JHN.3.16']]) assert.equal(deCanonica(x), null);
  assert.deepEqual(deCanonica('JUD.1.3'), { libro: 'JUD', cap: 1, v1: 3, v2: 3 });
});
ok('rotulo en espanol y en ingles', () => {
  const r = (s, i) => rotulo(deCanonica(s), i);
  assert.equal(r('JER.1.4-5', 'es'), 'Jeremías 1:4-5');
  assert.equal(r('JER.1.4-5', 'en'), 'Jeremiah 1:4-5');
  assert.equal(r('PSA.139', 'es'), 'Salmo 139');
  assert.equal(r('PSA.139', 'en'), 'Psalm 139');
  assert.equal(r('PSA.23-24', 'es'), 'Salmos 23-24');
  assert.equal(r('PSA.23-24', 'en'), 'Psalms 23-24');
  assert.equal(r('JHN.3.16-4.2', 'es'), 'Juan 3:16-4:2');
  assert.equal(r('1JN.4.8', 'en'), '1 John 4:8');
  assert.equal(r('SNG.2.4', 'en'), 'Song of Songs 2:4');
  assert.equal(r('REV.21.4', 'es'), 'Apocalipsis 21:4');
  assert.equal(r('MAT.5-7', 'pt'), 'Mateo 5-7');      // cualquier otro idioma: espanol
  assert.equal(rotulo({ libro: 'JHN', cap: 99, v1: null, v2: null }), null);
});
ok('enlaceGateway arma la direccion y valida la version', () => {
  const jer = deCanonica('JER.1.4-5');
  assert.equal(enlaceGateway(jer, 'NVI', 'es'), 'https://www.biblegateway.com/passage/?search=Jerem%C3%ADas%201%3A4-5&version=NVI');
  assert.equal(enlaceGateway('JHN.3.16', 'NIV', 'en'), 'https://www.biblegateway.com/passage/?search=John%203%3A16&version=NIV');
  for (const v of ['NVI', 'RVR1960', 'NIV', 'ESV', 'RVR1909', 'WEB', 'NBLA', 'NTV']) assert.ok(enlaceGateway(jer, v, 'es').endsWith('&version=' + v), v);
  assert.ok(enlaceGateway(jer, 'rvr1960', 'es').endsWith('&version=RVR1960'));
  for (const v of ['N', 'NVI;x', 'NVI&a=1', 'A'.repeat(13), '', 'NV I', '<b>', null, undefined, 7]) assert.equal(enlaceGateway(jer, v, 'es'), null, String(v));
  assert.equal(enlaceGateway({ libro: 'JHN', cap: 99, v1: null, v2: null }, 'NVI', 'es'), null);
  assert.equal(enlaceGateway('basura', 'NVI', 'es'), null);
});
ok('enlaceGateway: el nombre del libro va en el idioma de la version, no de la pagina', () => {
  const s = (u) => decodeURIComponent(/search=([^&]*)/.exec(u)[1]);
  assert.equal(s(enlaceGateway('JHN.3.16', 'NVI', 'en')), 'Juan 3:16');
  assert.equal(s(enlaceGateway('JHN.3.16', 'NIV', 'es')), 'John 3:16');
  assert.equal(s(enlaceGateway('PSA.23', 'RVA-2015', 'en')), 'Salmo 23');
  assert.equal(s(enlaceGateway('PSA.23', 'ESV')), 'Psalm 23');
  for (const v of ['RVR1960', 'RVR1909', 'NVI', 'LBLA', 'NBLA', 'NTV', 'DHH', 'RVC', 'RVA', 'TLA', 'PDT', 'BLP', 'NBV', 'RVA-2015', 'JBS', 'CST', 'BLPH']) {
    assert.equal(idiomaDeVersion(v), 'es', v);
  }
  for (const v of ['NIV', 'ESV', 'KJV', 'WEB', 'NKJV', 'XYZ']) assert.equal(idiomaDeVersion(v), 'en', v);
});

/* ------------------------------------------------------------------ */
console.log('\nel cargador (fetch de mentira)');
const dirBiblia = path.join(raiz, 'public', 'biblia');
const desdeDisco = () => {
  const llamadas = [];
  const traer = async (url, op) => {
    llamadas.push(url);
    llamadas.opciones = op;
    const m = /\/biblia\/(rv1909|web|bes|onbv)\/(\d\d-[0-9A-Z]{3}\.json)$/.exec(url);
    if (!m) return { ok: false, status: 404, headers: new Map(), text: async () => '' };
    const cuerpo = fs.readFileSync(path.join(dirBiblia, m[1], m[2]), 'utf8');
    return { ok: true, status: 200, headers: new Map([['content-length', String(Buffer.byteLength(cuerpo))]]), text: async () => cuerpo };
  };
  return { traer, llamadas };
};
const responder = (cuerpo, cabeceras = {}) => async () => ({ ok: true, status: 200, headers: new Map(Object.entries(cabeceras)), text: async () => cuerpo });
const JHN = deCanonica('JHN.3.16');

await enOrden('rutaLibro: base con y sin barra, solo versiones permitidas', async () => {
  assert.equal(rutaLibro('JHN', 'rv1909', '/'), '/biblia/rv1909/43-JHN.json');
  assert.equal(rutaLibro('GEN', 'web', '/sitio'), '/sitio/biblia/web/01-GEN.json');
  assert.equal(rutaLibro('REV', 'web', '/sitio/'), '/sitio/biblia/web/66-REV.json');
  assert.equal(rutaLibro('JHN', 'kjv', '/'), null);
  assert.equal(rutaLibro('XXX', 'web', '/'), null);
  assert.deepEqual(VERSIONES, ['rv1909', 'web', 'bes', 'onbv']);
  assert.equal(rutaLibro('JHN', 'bes', '/'), '/biblia/bes/43-JHN.json');
  assert.equal(rutaLibro('JHN', 'onbv', '/x'), '/x/biblia/onbv/43-JHN.json');
});
await enOrden('base insegura → «/»; se pide sin seguir redirecciones', async () => {
  for (const b of ['//evil.com/', 'https://evil.com/', '/a/../', '..', '', null, 42, '/a b/', '/a?x=1', '\\\\evil', 'javascript:alert(1)']) {
    assert.equal(baseSegura(b), '/', String(b));
  }
  assert.equal(baseSegura('/repo'), '/repo/');
  assert.equal(baseSegura('/repo/sub/'), '/repo/sub/');
  assert.equal(rutaLibro('JHN', 'web', '//evil.com/'), '/biblia/web/43-JHN.json');
  vaciarMemoria();
  const { traer, llamadas } = desdeDisco();
  await cargarPasaje(JHN, 'web', { base: 'https://evil.com/', fetch: traer });
  assert.equal(llamadas[0], '/biblia/web/43-JHN.json');
  assert.equal(llamadas.opciones.redirect, 'error');
  assert.equal(llamadas.opciones.credentials, 'same-origin');
});
await enOrden('numeracion distinta: RV1909 Jonás 1:17 y WEB Romanos 16:25-27 → «numeracion»; rangos cortados → «parcial»', async () => {
  const jon = leerReferencias('Jonás 1:17')[0];
  assert.equal(canonica(jon), 'JON.1.17');
  assert.equal(existeEn(jon, 'rv1909'), false);
  assert.equal(existeEn(jon, 'web'), true);
  assert.equal(motivoSinTexto(jon, 'rv1909'), 'numeracion');
  assert.equal(motivoSinTexto(jon, 'web'), null);
  const rom = leerReferencias('Romanos 16:25-27')[0];
  assert.equal(motivoSinTexto(rom, 'web'), 'numeracion');
  assert.equal(motivoSinTexto(rom, 'rv1909'), null);
  assert.equal(cobertura(rom, 'rv1909'), 'completa');
  const corto = deCanonica('JON.1.15-17');
  assert.equal(cobertura(corto, 'rv1909'), 'parcial');
  assert.equal(esParcial(corto, 'rv1909'), true);
  assert.equal(esParcial(corto, 'web'), false);
  assert.equal(cobertura(deCanonica('PSA.23'), 'web'), 'completa');
  assert.equal(motivoSinTexto(deCanonica('PSA.23'), 'kjv'), 'invalida');
  assert.equal(motivoSinTexto({ libro: 'JHN', cap: 99, v1: null, v2: null }, 'web'), 'invalida');
  assert.equal(versosEn('JON', 1, 'rv1909'), 16);
  assert.equal(versosEn('JON', 1, 'web'), 17);
  assert.equal(versosEn('JON', 1, 'kjv'), 0);
  vaciarMemoria();
  const { traer } = desdeDisco();
  assert.equal(await cargarPasaje(jon, 'rv1909', { fetch: traer }), null);
  assert.match((await cargarPasaje(jon, 'web', { fetch: traer }))[0].t, /huge fish/);
  assert.equal(await cargarPasaje(rom, 'web', { fetch: traer }), null);
  const parte = await cargarPasaje(corto, 'rv1909', { fetch: traer });
  assert.deepEqual(parte.map((x) => x.v), [15, 16]);
});
ok('limitarVersos: tope de lectura en pantalla', () => {
  assert.equal(MAX_VERSOS_MOSTRAR, 40);
  const muchos = Array.from({ length: 176 }, (_, i) => ({ cap: 119, v: i + 1, t: 'x' }));
  const r = limitarVersos(muchos);
  assert.deepEqual([r.versos.length, r.recortado, r.total], [40, true, 176]);
  assert.deepEqual(limitarVersos(muchos.slice(0, 6)).recortado, false);
  assert.equal(limitarVersos(muchos, 10).versos.length, 10);
  assert.deepEqual(limitarVersos(null), { versos: [], recortado: false, total: 0 });
  assert.equal(limitarVersos(muchos, -3).versos.length, 40);
});
await enOrden('version desconocida o cita invalida: null y sin pedir nada', async () => {
  vaciarMemoria();
  const { traer, llamadas } = desdeDisco();
  assert.equal(await cargarPasaje(JHN, 'kjv', { fetch: traer }), null);
  assert.equal(await cargarPasaje(JHN, '../web', { fetch: traer }), null);
  assert.equal(await cargarPasaje({ libro: 'JHN', cap: 99, v1: null, v2: null }, 'web', { fetch: traer }), null);
  assert.equal(await cargarPasaje(null, 'web', { fetch: traer }), null);
  assert.equal(llamadas.length, 0);
});
await enOrden('trae el versiculo, el rango entre capitulos y el capitulo entero', async () => {
  vaciarMemoria();
  const { traer, llamadas } = desdeDisco();
  const uno = await cargarPasaje(JHN, 'rv1909', { base: '/', fetch: traer });
  assert.equal(uno.length, 1);
  assert.deepEqual([uno[0].cap, uno[0].v], [3, 16]);
  assert.match(uno[0].t, /unigénito/);
  const cruzado = await cargarPasaje(deCanonica('JHN.3.16-4.2'), 'rv1909', { fetch: traer });
  assert.equal(cruzado.length, 36 - 16 + 1 + 2);
  assert.deepEqual([cruzado.at(-1).cap, cruzado.at(-1).v], [4, 2]);
  const sal = await cargarPasaje(deCanonica('PSA.23'), 'web', { fetch: traer });
  assert.equal(sal.length, 6);
  assert.equal(llamadas.length, 2, 'Juan se pidio una vez; Salmos otra');
  assert.ok(llamadas.every((u) => u.startsWith('/biblia/')));
});
await enOrden('mas de 600 KB (por cabecera o por cuerpo): null', async () => {
  vaciarMemoria();
  const bueno = fs.readFileSync(path.join(dirBiblia, 'web', '43-JHN.json'), 'utf8');
  assert.equal(await cargarPasaje(JHN, 'web', { fetch: responder(bueno, { 'content-length': String(MAX_BYTES + 1) }) }), null);
  const gordo = JSON.stringify({ c: 'JHN', caps: JSON.parse(bueno).caps.map((c, i) => (i === 0 ? c.concat(['x'.repeat(MAX_BYTES)]) : c)) });
  assert.equal(await cargarPasaje(JHN, 'web', { fetch: responder(gordo) }), null);
  const tildes = JSON.stringify({ c: 'JHN', caps: JSON.parse(bueno).caps.map((c, i) => (i === 0 ? c.concat(['é'.repeat(Math.ceil(MAX_BYTES / 2) - 1000)]) : c)) });
  assert.ok(tildes.length < MAX_BYTES && Buffer.byteLength(tildes) > MAX_BYTES);
  assert.equal(await cargarPasaje(JHN, 'web', { fetch: responder(tildes) }), null, 'se mide en bytes, no en letras');
  assert.equal(enMemoria().length, 0, 'lo rechazado no se guarda');
});
await enOrden('forma mala, libro equivocado, JSON roto, error de red: null', async () => {
  vaciarMemoria();
  const caps21 = Array.from({ length: 21 }, () => ['a']);
  for (const cuerpo of [
    '{', 'null', '[]', '"texto"',
    JSON.stringify({ c: 'JHN', caps: [] }),
    JSON.stringify({ c: 'MAT', caps: caps21 }),
    JSON.stringify({ c: 'JHN', caps: caps21.map((c, i) => (i === 3 ? [1] : c)) }),
    JSON.stringify({ c: 'JHN', caps: caps21.map((c, i) => (i === 3 ? [] : c)) }),
    JSON.stringify({ c: 'JHN', caps: caps21.map((c, i) => (i === 3 ? 'abc' : c)) }),
    JSON.stringify({ c: 'JHN', caps: caps21.slice(1) })
  ]) {
    assert.equal(await cargarPasaje(JHN, 'web', { fetch: responder(cuerpo) }), null, cuerpo.slice(0, 40));
  }
  assert.equal(await cargarPasaje(JHN, 'web', { fetch: async () => ({ ok: false, status: 404, headers: new Map(), text: async () => '' }) }), null);
  assert.equal(await cargarPasaje(JHN, 'web', { fetch: async () => { throw new Error('sin red'); } }), null);
  assert.ok(libroValido({ c: 'JHN', caps: caps21 }, 'JHN'));
  assert.equal(libroValido({ c: 'JHN', caps: caps21 }, 'MAT'), false);
});
await enOrden('memoria LRU de 6 libros: el menos usado sale, el usado sube', async () => {
  vaciarMemoria();
  const { traer, llamadas } = desdeDisco();
  const libros = ['GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS'];
  for (const u of libros) assert.ok(await cargarPasaje({ libro: u, cap: 1, v1: 1, v2: 1 }, 'web', { fetch: traer }));
  assert.equal(llamadas.length, 6);
  await cargarPasaje({ libro: 'GEN', cap: 1, v1: 2, v2: 2 }, 'web', { fetch: traer });   // GEN sube
  assert.equal(llamadas.length, 6, 'GEN salio de la memoria');
  await cargarPasaje({ libro: 'JDG', cap: 1, v1: 1, v2: 1 }, 'web', { fetch: traer });   // sale EXO
  assert.equal(enMemoria().length, 6);
  assert.ok(!enMemoria().includes('web/EXO'));
  assert.ok(enMemoria().includes('web/GEN'));
  await cargarPasaje({ libro: 'EXO', cap: 1, v1: 1, v2: 1 }, 'web', { fetch: traer });
  assert.equal(llamadas.length, 8);
  await cargarPasaje({ libro: 'GEN', cap: 1, v1: 1, v2: 1 }, 'rv1909', { fetch: traer });
  assert.equal(llamadas.length, 9, 'cada version tiene su propio libro');
});
await enOrden('dos pedidos a la vez del mismo libro: una sola descarga', async () => {
  vaciarMemoria();
  const { traer, llamadas } = desdeDisco();
  const [a, b] = await Promise.all([cargarPasaje(JHN, 'web', { fetch: traer }), cargarPasaje(deCanonica('JHN.1.1'), 'web', { fetch: traer })]);
  assert.ok(a && b);
  assert.equal(llamadas.length, 1);
});

/* ------------------------------------------------------------------ */
console.log('\nlos datos (public/biblia)');
const indices = {};
for (const v of VERSIONES) indices[v] = JSON.parse(fs.readFileSync(path.join(dirBiblia, v, 'indice.json'), 'utf8'));
const leerLibro = (v, l) => JSON.parse(fs.readFileSync(path.join(dirBiblia, v, `${String(l.n).padStart(2, '0')}-${l.usfm}.json`), 'utf8'));
const OMITIDOS_WEB = ['LUK.17.36', 'ACT.8.37', 'ACT.15.34', 'ACT.24.7'];
const OMITIDOS = { rv1909: [], web: OMITIDOS_WEB, bes: ['1SA.13.1'], onbv: [] };      // BES 1 Samuel 13:1 trae «***» (sin traducir): no es texto
const NOMBRES = { rv1909: 'Santa Biblia — Reina-Valera 1909', web: 'World English Bible', bes: 'La Biblia en Español Sencillo 2026', onbv: 'Biblica® Open Nueva Biblia Viva™' };
let crudo = 0, comprimido = 0, mayor = { archivo: '', bytes: 0 };
for (const v of VERSIONES) {
  ok(`${v}: indice con nombre, licencia, fuente de eBible.org y sha256`, () => {
    const i = indices[v];
    assert.match(i.sha256, /^[0-9a-f]{64}$/);
    assert.match(i.fuente.url, /^https:\/\/ebible\.org\/Scriptures\/(spaRV1909|eng-web|spabes|spaonbv)_vpl\.zip$/);
    assert.match(i.licencia, v === 'onbv' ? /CC BY-SA 4\.0/ : /Public Domain|Dominio/);
    assert.equal(i.nombre, NOMBRES[v]);
    assert.equal(i.libros.length, 66);
  });
  ok(`${v}: 66 libros en orden, capitulos iguales a libros.js, versiculos dentro de versos.js`, () => {
    const archivos = fs.readdirSync(path.join(dirBiblia, v)).filter((f) => f !== 'indice.json' && f !== 'LICENCIA.txt').sort();
    assert.equal(archivos.length, 66);
    LIBROS.forEach((l, k) => {
      const e = indices[v].libros[k];
      assert.deepEqual([e.n, e.usfm, e.caps.length], [l.n, l.usfm, l.caps], l.usfm);
      assert.equal(archivos[k], `${String(l.n).padStart(2, '0')}-${l.usfm}.json`);
      e.caps.forEach((x, c) => assert.ok(x >= 1 && x <= VERSOS[l.usfm][c], `${l.usfm} ${c + 1}`));
    });
  });
  ok(`${v}: ~31.100 versiculos, sin vacios (salvo los que la version omite), sin marcas, archivos <= 600 KB`, () => {
    let total = 0;
    const vacios = [];
    for (const l of LIBROS) {
      const ruta = path.join(dirBiblia, v, `${String(l.n).padStart(2, '0')}-${l.usfm}.json`);
      const bytes = fs.statSync(ruta).size;
      assert.ok(bytes <= MAX_BYTES, `${l.usfm} pesa ${bytes}`);
      const cuerpo = fs.readFileSync(ruta);
      crudo += bytes; comprimido += gzipSync(cuerpo).length;
      if (bytes > mayor.bytes) mayor = { archivo: `${v}/${path.basename(ruta)}`, bytes };
      const d = JSON.parse(cuerpo);
      assert.ok(libroValido(d, l.usfm), l.usfm);
      assert.deepEqual(d.caps.map((c) => c.length), indices[v].libros[l.n - 1].caps, l.usfm);
      d.caps.forEach((c, i) => c.forEach((t, j) => {
        total++;
        if (t === '') vacios.push(`${l.usfm}.${i + 1}.${j + 1}`);
        assert.ok(!/[<>\\{}|*~^`]|&[a-z#0-9]+;|\\[a-z]/i.test(t), `${l.usfm} ${i + 1}:${j + 1} trae marcas`);
        assert.equal(t, t.trim(), `${l.usfm} ${i + 1}:${j + 1} con espacios sobrantes`);
      }));
      d.caps.forEach((c, i) => { if (!(d.p || []).some(([pc, , h]) => pc === i + 1 && h === c.length)) assert.notEqual(c.at(-1), '', `${l.usfm} ${i + 1} termina vacio`); });
    }
    assert.ok(Math.abs(total - 31100) <= 150, `${total} versiculos`);
    /* Los «»  que solo continuan un puente (ONBV) no son omitidos */
    const sinPuentes = vacios.filter((x) => { const [u, c, k] = x.split('.'); return !(leerLibro(v, libroDe(u)).p || []).some(([pc, a, b]) => pc === Number(c) && Number(k) > a && Number(k) <= b); });
    assert.deepEqual(sinPuentes, OMITIDOS[v]);
    assert.deepEqual(indices[v].omitidos, OMITIDOS[v]);
  });
}
ok('versos.js es el mayor de las cuatro versiones, capitulo a capitulo', () => {
  for (const l of LIBROS) {
    const todas = VERSIONES.map((v) => indices[v].libros[l.n - 1].caps);
    assert.deepEqual(VERSOS[l.usfm], todas[0].map((_, i) => Math.max(...todas.map((x) => x[i]))), l.usfm);
  }
});
ok('la numeracion propia de la RV1909 se respeta (el gran pez: RV1909 Jonas 2:1 = WEB Jonas 1:17; Malaquias 4)', () => {
  assert.equal(indices.rv1909.libros[31].caps[0], 16);
  assert.equal(indices.web.libros[31].caps[0], 17);
  const jonas = (v) => leerLibro(v, libroDe('JON')).caps;
  assert.match(jonas('rv1909')[1][0], /gran pez/);
  assert.match(jonas('web')[0][16], /huge fish/);
  assert.equal(indices.rv1909.libros[38].caps.length, 4);
  assert.equal(indices.web.libros[38].caps.length, 4);
});

console.log('\nversiculos de verdad (por el cargador, desde el disco)');
const ESPERA = {
  'JHN.3.16': ['unigénito', 'only born Son'],
  'JER.1.5': ['vientre', 'womb'],
  'PSA.139.1': ['examinado', 'searched me'],
  'LUK.15.11': ['dos hijos', 'two sons'],
  'MAT.3.17': ['Hijo amado', 'beloved Son'],
  'JHN.13.3': ['salido de Dios', 'came from God']
};
for (const [cita, [es, en]] of Object.entries(ESPERA)) {
  await enOrden(`${cita}: RV1909 «${es}», WEB «${en}»`, async () => {
    const { traer } = desdeDisco();
    const ref = deCanonica(cita);
    const a = await cargarPasaje(ref, 'rv1909', { fetch: traer });
    const b = await cargarPasaje(ref, 'web', { fetch: traer });
    assert.equal(a.length, 1); assert.equal(b.length, 1);
    assert.ok(a[0].t.includes(es), a[0].t);
    assert.ok(b[0].t.includes(en), b[0].t);
  });
}
await enOrden('de la cita escrita al texto: «Lee Juan 3:16 hoy»', async () => {
  const { traer } = desdeDisco();
  const [r] = leerReferencias('Lee Juan 3:16 hoy', { auto: true });
  const [v] = await cargarPasaje(r, 'rv1909', { fetch: traer });
  assert.match(v.t, /^Porque de tal manera amó Dios al mundo/);
});


console.log('\nBES, ONBV y los versiculos unidos (puentes)');
const BES = (cita) => { const r = deCanonica(cita); return leerLibro('bes', libroDe(r.libro)).caps[r.cap - 1][r.v1 - 1]; };
const ONBV = (cita) => { const r = deCanonica(cita); return leerLibro('onbv', libroDe(r.libro)).caps[r.cap - 1][r.v1 - 1]; };
ok('las herramientas miran que la carpeta de descargas este FUERA del proyecto ANTES de crear nada (tambien una que aun no existe)', async () => {
  const { spawnSync } = await import('node:child_process');
  const nueva = path.join(raiz, 'zz-prueba-descargas-' + process.pid, 'sub');
  try {
    for (const t of ['biblia.mjs', 'biblia-jesus.mjs']) {
      const r = spawnSync(process.execPath, [path.join(raiz, 'tools', t), nueva], { encoding: 'utf8' });
      assert.notEqual(r.status, 0, t);
      assert.match(r.stdout + r.stderr, /no puede estar dentro del proyecto/, t);
      assert.equal(fs.existsSync(path.dirname(nueva)), false, t + ' no crea la carpeta si esta dentro');
    }
  } finally { fs.rmSync(path.dirname(nueva), { recursive: true, force: true }); }
  const j = fs.readFileSync(path.join(raiz, 'tools', 'biblia-jesus.mjs'), 'utf8');
  assert.ok(j.indexOf("fallar('la carpeta de descargas no puede estar dentro del proyecto')") < j.indexOf('fs.mkdirSync(fuentes'));
  assert.match(j, /if \(!zip\) console\.log\(`AVISO: la WEB esta congelada/, 'el aviso tambien va en el resumen final');
});
ok('licencias en indice.json: BES dominio publico 2026; ONBV CC BY-SA con la atribucion exacta de Biblica y sus cambios', () => {
  assert.match(indices.bes.licencia, /Public Domain/);
  assert.match(indices.bes.licencia, /Sencillo 2026/);
  assert.equal(indices.bes.atribucion, undefined);
  assert.equal(indices.bes.fuente.revisado, '2026-12-16');
  assert.equal(indices.rv1909.fuente.revisado, '2026-12-16', 'su zip se vuelve a revisar el mismo dia que los nuevos');
  assert.match(fs.readFileSync(path.join(raiz, 'tools', 'biblia.mjs'), 'utf8'), /revisado: '2026-12-16',\n    \/\* eBible\.org rehizo este zip/);
  const o = indices.onbv;
  assert.ok(o.atribucion.includes('Copyright © 2006, 2008 by Biblica, Inc.'));
  assert.ok(o.atribucion.includes('“Biblica” es una marca registrada en la oficina de Patentes y Marcas de los Estados Unidos por Biblica, Inc. Usado con permiso.'));
  assert.ok(o.atribucion.includes('The original Work by its copyright holders is available for free at www.biblica.com and open.bible.'));
  assert.match(o.licencia, /creativecommons\.org\/licenses\/by-sa\/4\.0/);
  assert.match(o.cambios, /ninguno en las palabras/);
  for (const v of ['rv1909', 'web']) assert.equal(indices[v].atribucion, undefined, v);
});
ok('ONBV: public/biblia/onbv/LICENCIA.txt trae el aviso literal de Biblica, los enlaces y los cambios; la BES no lleva uno', () => {
  const t = fs.readFileSync(path.join(dirBiblia, 'onbv', 'LICENCIA.txt'), 'utf8');
  for (const frase of ['Biblica® Open Nueva Biblia Viva™', 'Copyright © 2006, 2008 by Biblica, Inc.',
    '“Biblica” es una marca registrada en la oficina de Patentes y Marcas de los Estados Unidos por Biblica, Inc. Usado con permiso.',
    '“Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.',
    'The original Work by its copyright holders is available for free at www.biblica.com and open.bible.',
    'https://creativecommons.org/licenses/by-sa/4.0', 'https://open.bible', 'https://www.biblica.com', indices.onbv.cambios]) assert.ok(t.includes(frase), frase);
  assert.ok(!fs.existsSync(path.join(dirBiblia, 'bes', 'LICENCIA.txt')));
  assert.ok(!fs.existsSync(path.join(dirBiblia, 'rv1909', 'LICENCIA.txt')));
});
ok('BES: Juan 3:16 y 3:10; 1 Samuel 13:1 («***» sin traducir) queda vacio', () => {
  assert.equal(BES('JHN.3.16'), 'Porque de tal manera amó Dios al mundo, que dio a su Hijo único, para que todo el que cree en él no se pierda, sino que tenga vida eterna.');
  assert.equal(BES('JHN.3.10'), 'Jesús le respondió: ¿Tú eres maestro de Israel, y no sabes estas cosas?');
  assert.equal(BES('1SA.13.1'), '');
  assert.deepEqual(indices.bes.marcadores, ['1SA.13.1']);
  assert.equal(indices.bes.puentes, undefined);
});
ok('ONBV: Juan 3:16 y 3:10 (rayas ― y comilla » del dialogo tal cual)', () => {
  assert.equal(ONBV('JHN.3.16'), '»Dios amó tanto al mundo, que dio a su único Hijo, para que todo el que cree en él no se pierda, sino tenga vida eterna.');
  assert.equal(ONBV('JHN.3.10'), 'Jesús le respondió una vez más: ―Tú eres maestro de Israel, ¿y no sabes estas cosas?');
});
ok('ONBV: 1147 puentes; el texto en el primero, los demas "" y anotados en p; los de indice.json suman lo mismo', () => {
  let total = 0;
  for (const l of LIBROS) {
    const d = leerLibro('onbv', l);
    for (const [c, a, b] of d.p || []) {
      total++;
      assert.ok(Number.isInteger(c) && a >= 1 && b > a && b <= d.caps[c - 1].length, `${l.usfm} ${c}:${a}-${b}`);
      assert.notEqual(d.caps[c - 1][a - 1], '', `${l.usfm} ${c}:${a}`);
      for (let k = a + 1; k <= b; k++) assert.equal(d.caps[c - 1][k - 1], '', `${l.usfm} ${c}:${k}`);
    }
  }
  assert.equal(total, 1147);
  assert.equal(indices.onbv.puentes, 1147);
  for (const v of ['rv1909', 'web', 'bes']) for (const l of LIBROS) assert.equal(leerLibro(v, l).p, undefined, `${v} ${l.usfm}`);
});
ok('ONBV: un puente puede acabar el capitulo y esos "" finales se conservan (Genesis 15:19-21)', () => {
  const g = leerLibro('onbv', libroDe('GEN'));
  assert.ok(g.p.some(([c, a, b]) => c === 15 && a === 19 && b === 21));
  assert.equal(g.caps[14].length, 21);
  assert.equal(g.caps[14][20], '');
  assert.equal(versosEn('GEN', 15, 'onbv'), 21);
});
ok('numeracion: BES y ONBV cuentan como las de hoy salvo Romanos 14 (23) y Romanos 16 (27); 3 Juan trae 15 en la ONBV', () => {
  assert.equal(versosEn('ROM', 14, 'bes'), 23);
  assert.equal(versosEn('ROM', 14, 'onbv'), 23);
  assert.equal(versosEn('ROM', 14, 'web'), 26);
  assert.equal(versosEn('ROM', 16, 'bes'), 27);
  assert.equal(versosEn('ROM', 16, 'web'), 24);
  assert.equal(versosEn('JON', 1, 'bes'), 17);
  assert.equal(versosEn('JON', 1, 'onbv'), 17);
  assert.equal(versosEn('JON', 1, 'rv1909'), 16);
  assert.equal(versosEn('3JN', 1, 'onbv'), 15);
  assert.equal(versosEn('3JN', 1, 'bes'), 14);
  assert.equal(versosEn('3JN', 1, 'web'), 14);
  assert.equal(versosEn('3JN', 1, 'kjv'), 0);
});
await enOrden('cargarPasaje en BES y ONBV (Juan 3:16)', async () => {
  const { traer } = desdeDisco();
  for (const v of ['bes', 'onbv']) {
    vaciarMemoria();
    const [x] = await cargarPasaje(JHN, v, { fetch: traer });
    assert.deepEqual([x.cap, x.v, x.hasta], [3, 16, undefined], v);
    assert.equal(x.t, v === 'bes' ? BES('JHN.3.16') : ONBV('JHN.3.16'));
  }
  assert.equal(await cargarPasaje(JHN, 'kjv', { fetch: traer }), null);
});
await enOrden('versiculos unidos: Genesis 1:11 trae hasta 12; pedir el 12 da el mismo (con v = 11); un rango no repite', async () => {
  const { traer } = desdeDisco();
  vaciarMemoria();
  const g = (c) => cargarPasaje(deCanonica(c), 'onbv', { fetch: traer });
  const uno = await g('GEN.1.11');
  assert.equal(uno.length, 1);
  assert.deepEqual([uno[0].cap, uno[0].v, uno[0].hasta], [1, 11, 12]);
  assert.equal(uno[0].t, ONBV('GEN.1.11'));
  const doce = await g('GEN.1.12');
  assert.deepEqual(doce.map((x) => [x.v, x.hasta]), [[11, 12]]);
  const rango = await g('GEN.1.10-13');
  assert.deepEqual(rango.map((x) => [x.v, x.hasta]), [[10, undefined], [11, 12], [13, undefined]]);
  const medio = await g('GEN.1.12-13');
  assert.deepEqual(medio.map((x) => [x.v, x.hasta]), [[11, 12], [13, undefined]]);
  const fin = await g('GEN.15.21');
  assert.deepEqual(fin.map((x) => [x.cap, x.v, x.hasta]), [[15, 19, 21]]);
  assert.ok(!(await g('GEN.1.10'))[0].hasta);
  /* en otra version no hay puentes */
  vaciarMemoria();
  const bes = await cargarPasaje(deCanonica('GEN.1.11'), 'bes', { fetch: traer });
  assert.equal(bes[0].hasta, undefined);
  assert.equal(bes[0].v, 11);
});
await enOrden('libroValido: p opcional, pero bien formado (puentes dentro del capitulo; nada raro)', async () => {
  const gen = leerLibro('onbv', libroDe('GEN'));
  assert.equal(libroValido(gen, 'GEN'), true);
  const con = (p) => ({ ...gen, p });
  for (const malo of ['x', {}, [[1, 2]], [[1, 5, 4]], [[99, 1, 2]], [[1, 1, 999]], [[1.5, 1, 2]], [['1', 1, 2]], [[1, 0, 2]]]) assert.equal(libroValido(con(malo), 'GEN'), false, JSON.stringify(malo));
  assert.equal(libroValido(con([]), 'GEN'), true);
  /* los puentes van en orden (capitulo y luego versiculo) y sin tocarse: desordenados, repetidos o encimados, el libro se rechaza */
  for (const malo of [[[1, 14, 15], [1, 11, 12]], [[2, 2, 3], [1, 11, 12]], [[1, 11, 12], [1, 11, 12]], [[1, 11, 13], [1, 12, 14]], [[1, 11, 12], [1, 12, 13]]]) assert.equal(libroValido(con(malo), 'GEN'), false, JSON.stringify(malo));
  assert.equal(libroValido(con([[1, 11, 12], [1, 14, 15], [2, 11, 12]]), 'GEN'), true);
  assert.equal(libroValido(con([[1, 11, 12], [1, 14, 15], [1, 17, 18]]), 'GEN'), true);
  /* un puente cuyos versiculos siguientes traen texto es inconsistente */
  const roto = JSON.parse(JSON.stringify(gen));
  roto.caps[0][11] = 'texto';
  assert.equal(libroValido(roto, 'GEN'), false);
});

console.log('\nel texto para leer (mostrar.js)');
const RV = (cita) => { const r = deCanonica(cita); return leerLibro('rv1909', libroDe(r.libro)).caps[r.cap - 1][r.v1 - 1]; };
const WEB = (cita) => { const r = deCanonica(cita); return leerLibro('web', libroDe(r.libro)).caps[r.cap - 1][r.v1 - 1]; };
const leer = (cita, version = 'rv1909') => { const r = deCanonica(cita); return textoParaLeer(version === 'rv1909' ? RV(cita) : WEB(cita), { version, libro: r.libro, cap: r.cap, v: r.v1 }); };
ok('RV1909: versalitas al empezar → minusculas, sin tocar nombres propios', () => {
  assert.match(leer('GEN.1.1'), /^En el principio crió Dios/);
  assert.match(leer('PSA.23.1'), /Salmo de David\. Jehová es mi pastor/);
  assert.match(leer('GEN.4.1'), /^Y conoció Adam á su mujer/);
  assert.match(leer('2CH.24.1'), /^De siete años era Joas/);
  assert.match(leer('PSA.3.1'), /¡Oh Jehová, cuánto/);
  assert.match(leer('PSA.39.1'), /Salmo de David\. Yo dije: Atenderé/);
  assert.match(leer('REV.5.1'), /^Y vi en la mano/);
  assert.equal(textoParaLeer('Y DIJO JEHOVÁ á Moisés', { version: 'rv1909' }), 'Y dijo Jehová á Moisés');
});
ok('RV1909: las inscripciones se quedan en mayusculas', () => {
  assert.match(leer('MAT.27.37'), /ESTE ES JESUS EL REY DE LOS JUDIOS/);
  assert.match(leer('EXO.3.14'), /YO SOY EL QUE SOY/);
  assert.match(leer('REV.19.16'), /REY DE REYES Y SEÑOR DE SEÑORES/);
  assert.match(leer('JER.23.6'), /JEHOVÁ, JUSTICIA NUESTRA/);
  assert.match(leer('DAN.5.27'), /^TEKEL:/);
  assert.match(leer('PSA.150.1'), /Alabad á Dios/);
});
ok('RV1909: corchetes de los traductores fuera, la palabra se queda', () => {
  assert.ok(RV('3JN.1.14').includes('[sea]'));
  assert.ok(leer('3JN.1.14').includes('Paz sea contigo'));
  assert.equal(textoParaLeer('a [b] [c d] e]', { version: 'rv1909' }), 'a b c d e');
});
ok('RV1909: rotulos del Salmo 119 fuera (ALEPH., BETH, HE., PE., TAU.)', () => {
  assert.match(leer('PSA.119.1'), /^Bienaventurados los perfectos/);
  assert.match(leer('PSA.119.9'), /^¿Con qué limpiará/);
  assert.match(leer('PSA.119.33'), /^Enséñame, oh Jehová/);
  assert.match(leer('PSA.119.129'), /^Maravillosos son/);
  assert.match(leer('PSA.119.169'), /^Acérquese/);
  assert.equal(textoParaLeer('HE. Enséñame', { version: 'rv1909', libro: 'PSA', cap: 119, v: 2 }), 'He. Enséñame');   // solo en 1, 9, 17...
});
ok('RV1909 entera: sin corchetes y ningun versiculo empieza en versalitas', () => {
  for (const l of LIBROS) {
    leerLibro('rv1909', l).caps.forEach((c, i) => c.forEach((t, k) => {
      const o = textoParaLeer(t, { version: 'rv1909', libro: l.usfm, cap: i + 1, v: k + 1 });
      assert.ok(!/[[\]]/.test(o), `${l.usfm} ${i + 1}:${k + 1}`);
      assert.ok(o.length > 0, `${l.usfm} ${i + 1}:${k + 1} vacio`);
      if (!(l.usfm === 'DAN' && i === 4)) assert.ok(!/^[¡¿“«(]*(?:\p{Lu}\s+)?\p{Lu}{2,}\P{Lu}/u.test(o) || /^\p{Lu}{2,}[,:]?\s*$/u.test(o), `${l.usfm} ${i + 1}:${k + 1}: ${o.slice(0, 40)}`);
    }));
  }
});
ok('BES y ONBV intactas: mostrar.js no toca ni un caracter', () => {
  for (const c of ['JHN.3.16', 'PSA.23.1', 'PSA.119.1', 'MAT.27.37', 'GEN.1.1', 'REV.19.16']) {
    const r = deCanonica(c);
    for (const v of ['bes', 'onbv']) {
      const t = leerLibro(v, libroDe(r.libro)).caps[r.cap - 1][r.v1 - 1];
      assert.equal(textoParaLeer(t, { version: v, libro: r.libro, cap: r.cap, v: r.v1 }), t, v + ' ' + c);
    }
  }
  assert.equal(textoParaLeer('[x] EN el', { version: 'bes' }), '[x] EN el');
  assert.equal(textoParaLeer('[x] EN el', { version: 'onbv' }), '[x] EN el');
});
ok('WEB intacta; vacio → «»', () => {
  assert.equal(leer('PSA.119.1', 'web'), WEB('PSA.119.1'));
  assert.equal(leer('MAT.27.37', 'web'), WEB('MAT.27.37'));
  assert.equal(textoParaLeer('[x] EN el', { version: 'web' }), '[x] EN el');
  assert.equal(textoParaLeer('', { version: 'rv1909' }), '');
  assert.equal(textoParaLeer(null, { version: 'web' }), '');
  assert.equal(textoParaLeer(undefined), '');
});

console.log('\nla herramienta (tools/biblia.mjs) y versos.js');
ok('las huellas de las fuentes estan fijadas y coinciden con los indices', () => {
  const herramienta = fs.readFileSync(path.join(raiz, 'tools', 'biblia.mjs'), 'utf8');
  assert.equal(VERSIONES.length, 4);
  for (const v of VERSIONES) assert.ok(herramienta.includes(`sha256: '${indices[v].sha256}'`), v);
  assert.match(herramienta, /hostname !== 'ebible\.org'/);
  assert.match(herramienta, /VERSO_MAX = 4000/);
  assert.match(herramienta, /VERSOS_CAP_MAX = 200/);
});
ok('versos.js: versosEn da los versiculos de cada version, capitulo a capitulo', () => {
  for (const v of VERSIONES) {
    for (const l of LIBROS) indices[v].libros[l.n - 1].caps.forEach((x, i) => assert.equal(versosEn(l.usfm, i + 1, v), x, `${v} ${l.usfm} ${i + 1}`));
  }
});
ok('COMUNES ya no lleva «san» (no es tronco de ningun libro)', () => {
  assert.equal(COMUNES.es.has('san'), false);
  for (const i of ['es', 'en']) for (const t of COMUNES[i]) assert.ok(TRONCOS.includes(t), `${i}: ${t}`);
});

console.log('\nel sitio');
ok('la politica de contenido deja pedir /biblia/ al mismo origen (connect-src \'self\')', () => {
  const csp = fs.readFileSync(path.join(raiz, 'tools', 'politica-contenido.mjs'), 'utf8');
  assert.match(csp, /const conexiones = \["'self'"\]/);
  assert.match(csp, /connect-src \$\{conexiones\.join/);
});
ok('la compilacion copia public/biblia a dist/ (si hay dist/)', () => {
  const d = path.join(raiz, 'dist', 'biblia');
  if (!fs.existsSync(path.join(raiz, 'dist'))) { console.log('      (sin dist/: se salta; corre despues de `astro build`)'); return; }
  for (const v of VERSIONES) {
    assert.ok(fs.existsSync(path.join(d, v, 'indice.json')), v);
    assert.equal(fs.readdirSync(path.join(d, v)).length, v === 'onbv' ? 68 : 67, v);       // la ONBV lleva ademas su LICENCIA.txt
  }
});

/* ---- LAS PARTES DE LA BIBLIA (biblia/secciones.js) y el filtro del «Índice › Referencias bíblicas» (lector/indiceLector.js) ---- */
console.log('las partes de la Biblia y el filtro de las referencias');
const S = await cargar('src/scripts/biblia/secciones.js');
const IL = await cargar('src/scripts/lector/indiceLector.js');
ok('las 13 etapas: cada uno de los 66 libros esta en una sola; 39 en el AT y 27 en el NT', () => {
  assert.deepEqual(S.SECCIONES.map((s) => s.id), ['ley', 'historia', 'poesia', 'mayores', 'menores', 'evangelios', 'hechos',
    'pablo-grandes', 'pablo-prision', 'pablo-tes', 'pablo-pastorales', 'generales', 'profecia']);
  const vistos = new Map();
  for (const s of S.SECCIONES) for (const u of s.libros) { assert.ok(!vistos.has(u), `${u} en dos etapas`); vistos.set(u, s); }
  assert.equal(vistos.size, 66);
  for (const l of LIBROS) {
    const s = vistos.get(l.usfm);
    assert.ok(s, `${l.usfm} sin etapa`);
    assert.equal(s.t, l.n <= 39 ? 'at' : 'nt', l.usfm);
    assert.equal(S.testamentoDe(l.usfm), s.t);
    assert.equal(S.seccionDe(l.usfm), s.id);
  }
  assert.equal(S.SECCIONES.filter((s) => s.t === 'at').reduce((a, s) => a + s.libros.length, 0), 39);
  /* en el orden de la Biblia: los libros de cada etapa van en orden, y cada etapa empieza despues de la anterior */
  const nums = S.SECCIONES.map((s) => s.libros.map((u) => libroDe(u).n));
  nums.forEach((ns, i) => { for (let j = 1; j < ns.length; j++) assert.ok(ns[j] > ns[j - 1]); if (i) assert.ok(ns[0] > nums[i - 1][0]); });
});
ok('las cartas de Pablo son cuatro etapas (prision = Efesios, Filipenses, Colosenses y Filemon); Hebreos va en las generales', () => {
  const pablo = S.SECCIONES.filter((s) => s.id.startsWith('pablo-'));
  assert.equal(pablo.flatMap((s) => s.libros).length, 13);
  assert.deepEqual(S.SECCIONES.find((x) => x.id === 'pablo-prision').libros, ['EPH', 'PHP', 'COL', 'PHM']);
  assert.equal(S.seccionDe('PHM'), 'pablo-prision');
  assert.equal(S.seccionDe('1TI'), 'pablo-pastorales');
  assert.equal(S.seccionDe('HEB'), 'generales');
  assert.equal(S.seccionDe('ACT'), 'hechos');
  assert.equal(S.testamentoDe('XYZ'), null);
  assert.equal(S.seccionDe(undefined), null);
  assert.equal(S.SUBSECCIONES, undefined, 'ya no hay grupos dentro de una etapa');
});
ok('las familias (los corchetes grandes): Profetas junta mayores y menores; Cartas, de las grandes a las generales', () => {
  assert.deepEqual(S.FAMILIAS.map((f) => [f.id, [...f.partes]]), [['profetas', ['mayores', 'menores']],
    ['cartas', ['pablo-grandes', 'pablo-prision', 'pablo-tes', 'pablo-pastorales', 'generales']]]);
  assert.equal(S.familiaDe('pablo-tes'), 'cartas');
  assert.equal(S.familiaDe('menores'), 'profetas');
  assert.equal(S.familiaDe('ley'), null);
  assert.equal(S.familiaDe(undefined), null);
  for (const f of S.FAMILIAS) for (const p of f.partes) assert.ok(S.SECCIONES.some((s) => s.id === p), p);
});
ok('corridas: la linea del mapa, un corchete por cada tramo seguido de una etapa (Filemon queda aparte, despues de Tito)', () => {
  const c = S.corridas();
  assert.equal(c.length, 14);
  assert.deepEqual(c.flatMap((x) => x.libros), S.ORDEN, 'de punta a punta, los 66 en orden');
  const prision = c.filter((x) => x.id === 'pablo-prision');
  assert.deepEqual(prision.map((x) => [x.libros, x.segundo]), [[['EPH', 'PHP', 'COL'], false], [['PHM'], true]]);
  assert.equal(c[c.findIndex((x) => x.id === 'pablo-pastorales') + 1].id, 'pablo-prision');
  assert.equal(c.find((x) => x.id === 'evangelios').t, 'nt');
});
const cita = (r, p = 0) => ({ nota: { k: 'c', r }, paginas: [p] });
const muestra = ['GEN.1.1', 'EXO.20.3', 'PSA.23', 'ISA.53.5', 'MAT.5.3', 'JHN.3.16', 'ROM.8.28', 'EPH.2.8-9', 'PHP.4.13', '1TI.3.16', 'HEB.11.1', 'REV.22.21'].map((r, i) => cita(r, i));
ok('gruposDeCitas: primero el Antiguo y despues el Nuevo, cada uno con sus filas en el mismo orden', () => {
  const g = IL.gruposDeCitas(muestra);
  assert.deepEqual(g.map((x) => x.t), ['at', 'nt']);
  assert.deepEqual(g[0].filas.map((x) => x.nota.r), ['GEN.1.1', 'EXO.20.3', 'PSA.23', 'ISA.53.5']);
  assert.equal(g[1].filas.length, 8);
  assert.deepEqual(IL.gruposDeCitas(muestra.slice(4)).map((x) => x.t), ['nt'], 'sin citas del AT no hay titulo del AT');
  assert.deepEqual(IL.gruposDeCitas([]), []);
  /* una referencia que no se entiende (no deberia pasar) va al final, sin titulo */
  assert.deepEqual(IL.gruposDeCitas([cita('XYZ.1.1'), cita('GEN.1.1')]).map((x) => x.t), ['at', null]);
});
ok('filtrosDeCitas: solo las etapas que el libro cita, en orden, con cuantas', () => {
  const f = IL.filtrosDeCitas(muestra);
  assert.deepEqual(f.testamentos, [{ t: 'at', n: 4 }, { t: 'nt', n: 8 }]);
  assert.deepEqual(f.secciones.map((s) => s.id), ['ley', 'poesia', 'mayores', 'evangelios', 'pablo-grandes', 'pablo-prision', 'pablo-pastorales', 'generales', 'profecia']);
  assert.equal(f.secciones.find((s) => s.id === 'pablo-prision').n, 2);
  assert.equal(f.voces.j, 2, 'Mateo 5:3 y Juan 3:16');
  assert.deepEqual(IL.filtrosDeCitas(null), { testamentos: [], secciones: [], voces: { d: 0, j: 0, e: 0 } });
});
ok('filtrarCitas: por testamento, por etapa y por un solo libro; sin filtro, todas', () => {
  const r = (f) => IL.filtrarCitas(muestra, f).map((x) => x.nota.r);
  assert.equal(r({}).length, 12);
  assert.equal(r(null).length, 12);
  assert.deepEqual(r({ t: 'at' }), ['GEN.1.1', 'EXO.20.3', 'PSA.23', 'ISA.53.5']);
  assert.deepEqual(r({ s: 'pablo-prision' }), ['EPH.2.8-9', 'PHP.4.13']);
  assert.deepEqual(r({ s: 'generales' }), ['HEB.11.1']);
  assert.deepEqual(r({ s: 'no-existe' }), []);
  assert.deepEqual(r({ l: 'EPH' }), ['EPH.2.8-9']);
  assert.deepEqual(r({ l: 'LEV' }), [], 'un libro sin citas: nada');
  assert.deepEqual(r({ l: 'XYZ' }), []);
  assert.deepEqual(r({ t: 'at', l: 'EPH' }), [], 'todo lo puesto tiene que cumplirse');
});
ok('filtrarCitas con «Palabras de Jesús»: si habla en un versiculo al menos, o si el autor lo marco a mano; se suma a lo demas', () => {
  const r = (l, f) => IL.filtrarCitas(l, f).map((x) => x.nota.r);
  assert.deepEqual(r(muestra, { q: 'j' }), ['MAT.5.3', 'JHN.3.16']);
  assert.deepEqual(r(muestra, { q: 'j', l: 'JHN' }), ['JHN.3.16']);
  assert.deepEqual(r(muestra, { q: 'j', t: 'at' }), []);
  assert.equal(r(muestra, { q: '' }).length, 12);
  const otras = ['ACT.20.35', '1CO.11.23-26', 'REV.3.20', 'MAT.1.1', 'JHN.3'].map((x) => cita(x));
  assert.deepEqual(r(otras, { q: 'j' }), ['ACT.20.35', '1CO.11.23-26', 'REV.3.20', 'JHN.3']);
  assert.deepEqual(r([{ ...cita('ISA.61.1'), mano: 'j' }, cita('ISA.53.5')], { q: 'j' }), ['ISA.61.1']);
  assert.deepEqual(IL.vozDeCita(cita('1CO.11.23-26'), 'j'), { n: 2, de: 4 });
  assert.deepEqual(IL.vozDeCita(cita('MAT.5.3'), 'j'), { n: 1, de: 1 });
});
ok('jesusEnRef: versiculos, capitulo entero, tramo de capitulos y una referencia rota', () => {
  assert.deepEqual(jesusEnRef({ libro: 'JHN', cap: 3, v1: 1, v2: 11 }), { n: 7, de: 11 });
  assert.deepEqual(jesusEnRef({ libro: 'JHN', cap: 15, v1: null, v2: null }), { n: 27, de: 27 });
  assert.deepEqual(jesusEnRef({ libro: 'MAT', cap: 5, v1: null, v2: null, cap2: 7 }), { n: 46 + 34 + 27, de: 48 + 34 + 29 });
  assert.deepEqual(jesusEnRef({ libro: 'MAT', cap: 4, v1: 25, cap2: 5, v2: 3 }), { n: 1, de: 4 }, 'de un capitulo a otro');
  assert.deepEqual(jesusEnRef({ libro: 'GEN', cap: 1, v1: 1, v2: 3 }), { n: 0, de: 3 });
  for (const x of [null, {}, { libro: 'XYZ', cap: 1 }, 'JHN.3.16']) assert.deepEqual(jesusEnRef(x), { n: 0, de: 0 });
});
ok('ORDEN y librosDe: los 66 en el orden de la Biblia; un filtro da sus libros (testamento, parte, grupo o los dos)', () => {
  assert.equal(S.ORDEN.length, 66);
  assert.deepEqual(S.ORDEN, LIBROS.map((l) => l.usfm));
  assert.equal(S.librosDe({}).length, 66);
  assert.equal(S.librosDe(null).length, 66);
  assert.equal(S.librosDe({ t: 'at' }).length, 39);
  assert.deepEqual(S.librosDe({ t: 'nt' }).slice(0, 2), ['MAT', 'MRK']);
  assert.deepEqual(S.librosDe({ s: 'ley' }), ['GEN', 'EXO', 'LEV', 'NUM', 'DEU']);
  assert.deepEqual(S.librosDe({ s: 'pablo-prision' }), ['EPH', 'PHP', 'COL', 'PHM']);
  assert.deepEqual(S.librosDe({ t: 'at', s: 'pablo-grandes' }), [], 'una etapa del NT con el AT elegido: nada');
  assert.deepEqual(S.librosDe({ s: 'no-existe' }), []);
  assert.deepEqual(S.librosDe({ l: 'ROM' }), ['ROM']);
  assert.deepEqual(S.librosDe({ l: 'XYZ' }), []);
});
ok('tramos: los libros seguidos se juntan (Efesios → Colosenses y Filemón)', () => {
  assert.deepEqual(S.tramos(['EPH', 'PHP', 'COL', 'PHM']), [['EPH', 'COL'], ['PHM', 'PHM']]);
  assert.deepEqual(S.tramos(['ACT']), [['ACT', 'ACT']]);
  assert.deepEqual(S.tramos(['MAL', 'MAT']), [['MAL', 'MAT']], 'de un testamento al otro sigue siendo seguido');
  assert.deepEqual(S.tramos([]), []);
});
ok('zoomDe: el testamento al que se acerca el mapa (el elegido, o el de la parte elegida)', () => {
  assert.equal(S.zoomDe({}), null);
  assert.equal(S.zoomDe({ t: 'at' }), 'at');
  assert.equal(S.zoomDe({ s: 'pablo-tes' }), 'nt');
  assert.equal(S.zoomDe({ s: 'menores' }), 'at');
  assert.equal(S.zoomDe({ s: 'no-existe' }), null);
  assert.equal(S.zoomDe({ l: 'GEN' }), 'at', 'un libro: al testamento de ese libro');
  assert.equal(S.zoomDe({ l: 'REV' }), 'nt');
  assert.equal(S.zoomDe({ l: 'XYZ' }), null);
});
ok('librosCitados: los libros que el libro cita, sin repetir', () => {
  assert.deepEqual([...IL.librosCitados(muestra)].slice(0, 3), ['GEN', 'EXO', 'PSA']);
  assert.equal(IL.librosCitados([cita('MAT.5.3'), cita('MAT.6.9')]).size, 1);
  assert.equal(IL.librosCitados(null).size, 0);
});
ok('los nombres del filtro estan en espanol y en ingles', async () => {
  const { UI } = await cargar('src/i18n/ui.js');
  const claves = ['filtrar', 'todo', 'at', 'nt', 'atCorto', 'ntCorto', 'citasN', 'citasUna', 'quitarFiltro', 'cielo', 'toda', 'librosN',
    'libroUno', 'citasCortoN', 'citaCorta', 'filtrarBoton', 'verTodo', 'verN', 'verUna', 'y', 'mapa', 'mapaAyuda', 'desliza', 'sinCitasCorto', 'noTiene',
    ...S.SECCIONES.flatMap((s) => ['s.' + s.id, 'c.' + s.id]), ...S.FAMILIAS.map((f) => 'f.' + f.id)];
  for (const idioma of ['es', 'en']) for (const k of claves) assert.ok(UI[idioma]['lector.' + k], `${idioma} lector.${k}`);
  assert.equal(UI.es['lector.at'], 'Antiguo Testamento');
  assert.equal(UI.es['lector.s.pablo-prision'], 'Cartas de prisión');
  /* los nombres que el aprobo (2026-12-11) */
  assert.deepEqual(['historia', 'poesia', 'hechos', 'pablo-pastorales', 'profecia'].map((id) => UI.es['lector.s.' + id]), ['Historia', 'Poesía', 'Historia', 'Cartas pastorales', 'Profecía']);
  assert.deepEqual(S.FAMILIAS.map((f) => UI.es['lector.f.' + f.id]), ['Profetas', 'Cartas']);
  assert.ok(UI.es['lector.noTiene'].includes('{libro}'));
  assert.equal(UI.es['lector.s.pablo'], undefined, '«Cartas de Pablo» ya no es una etapa');
});
ok('la hoja del Índice trae UN boton «Filtrar» antes de la lista y su «cielo» (un dialogo dentro de la hoja)', () => {
  const panels = fs.readFileSync(path.join(raiz, 'src/components/Panels.astro'), 'utf8');
  const panel = panels.slice(panels.indexOf('data-lector-tabpanel'), panels.indexOf('data-lector-filas'));
  assert.match(panel, /<div class="lector__filtro"[^>]*data-lector-filtro hidden/);
  const boton = (panel.match(/<button class="lector__filtrar"[^>]*>/) || [''])[0];
  assert.ok(/aria-haspopup="dialog"/.test(boton) && /aria-controls="lector-cielo"/.test(boton) && /data-lector-filtrar\b/.test(boton), boton);
  assert.match(panel, /<path d="M3\.5 5h17/, 'el embudo, no una estrella');
  const hoja = panels.slice(panels.indexOf('id="lector-indice"'), panels.indexOf('<template id="book-mark"'));
  assert.match(hoja, /class="lector__cielo" id="lector-cielo" role="dialog" aria-modal="true" aria-labelledby="lector-cielo-t"/);
  for (const d of ['data-lector-cielo-cierra', 'data-lector-cielo-tes', 'data-lector-mapa', 'data-lector-partes', 'data-lector-cielo-todo', 'data-lector-cielo-ver']) assert.ok(hoja.includes(d), d);
  const site = fs.readFileSync(path.join(raiz, 'src/scripts/site.js'), 'utf8');
  const { UI } = textos;
  /* «¿Quién habla?»: en la barra de abajo, lejos de la linea y de los testamentos; escondido hasta saber si hay */
  const pie = hoja.slice(hoja.indexOf('class="lector__cielo-pie"'));
  assert.match(pie, /<button class="lector__habla-b" type="button" aria-expanded="false" aria-controls="lector-voces"/);
  assert.match(pie, /id="lector-voces" role="group" data-lector-voces inert>[\s\S]*\['d', 'j', 'e'\]\.map[\s\S]*class="lector__voz" type="button" aria-pressed="false"/);
  assert.ok(!hoja.slice(hoja.indexOf('data-lector-cielo-tes'), hoja.indexOf('class="lector__cielo-pie"')).includes('data-lector-habla'));
  for (const idioma of ['es', 'en']) for (const k of ['habla', 'noTieneVoz', 'versosVoz', ...['d', 'j', 'e', 'dj', 'de', 'je', 'dje'].map((q) => 'voz.' + q), 'persona.d', 'persona.j', 'persona.e']) assert.ok(UI[idioma]['lector.' + k], idioma + ' ' + k);
  for (const f of ['filtrosDeCitas', 'filtrarCitas', 'gruposDeCitas', 'librosCitados']) assert.match(site, new RegExp(`modIndice\\.${f}\\(`));
  assert.match(site, /else if \(cieloAbierto\(\)\) cerrarCielo\(\);\s*else if \(indiceAbierto\(\)\)/, 'Escape cierra primero el cielo');
  assert.ok(!/lector__chip/.test(site), 'la tira de botones se fue');
  assert.match(site, /pon\(lz\('\[data-lector-cielo-cierra\]'\), tl\('cerrarHoja'\)\)/, 'la × del cielo tiene nombre');
});
ok('la linea se desliza: un control (slider) con su globo y sus corchetes, con el dedo, el raton y el teclado', () => {
  const panels = fs.readFileSync(path.join(raiz, 'src/components/Panels.astro'), 'utf8');
  const mapa = panels.slice(panels.indexOf('data-lector-mapa>'), panels.indexOf('data-lector-partes'));
  const pista = (mapa.match(/<div class="lector__mapa-pista"[^>]*>/) || [''])[0];
  for (const a of ['role="slider"', 'tabindex="0"', 'aria-valuemin="1"', 'data-lector-mapa-pista']) assert.ok(pista.includes(a), a + ' en ' + pista);
  for (const d of ['data-lector-mapa-rio', 'data-lector-mapa-familias', 'data-lector-mapa-globo', 'data-lector-mapa-lectura']) assert.ok(mapa.includes(d), d);
  assert.ok(!mapa.includes('lector__mapa-rotulo'), 'el rotulo de antes se fue');
  assert.ok(!/<div class="lector__mapa" aria-hidden/.test(panels), 'el mapa ya no esta escondido de los lectores de pantalla');
  const site = fs.readFileSync(path.join(raiz, 'src/scripts/site.js'), 'utf8');
  assert.ok(!/SUBSECCIONES/.test(site), 'sin grupos de Pablo');
  assert.match(site, /setPointerCapture\(/);
  assert.match(site, /'pointercancel'/, 'si el dedo se va a desplazar la hoja, no se elige nada');
  for (const k of ["'ArrowRight'", "'ArrowLeft'", "'Home'", "'End'"]) assert.ok(site.includes(k), k);
  assert.match(site, /aria-valuetext/);
  assert.match(site, /navigator\.vibrate &&|typeof navigator\.vibrate === 'function'/, 'el toquecito solo si el telefono lo tiene');
  assert.match(site, /modIndice\.corridas\(\)|M\.corridas\(\)/);
  assert.ok(pista.includes('aria-describedby="lector-mapa-ayuda"') && mapa.includes('id="lector-mapa-ayuda"'), 'dice como se usa con el teclado');
  assert.match(site, /'lostpointercapture'/);
  assert.match(site, /!e\.isPrimary/, 'un segundo dedo no elige');
  /* code-reviewer (2026-12-11): salir de la linea sin elegir NO pinta de nuevo la lista (se perdia el foco y el clic) */
  const volver = site.slice(site.indexOf('function volverAlElegido'), site.indexOf('function elegirLibro'));
  assert.ok(volver.length > 50 && !/pintarCielo\(/.test(volver), 'volverAlElegido solo toca la linea');
});
ok('las letras: Young Serif solo en los testamentos, Bricolage en los pasajes, Montserrat en negrita en el filtro; dorado solo en la Trinidad', () => {
  const css = fs.readFileSync(path.join(raiz, 'src/styles/base.css'), 'utf8');
  assert.match(css, /\.lector__testamento h4 \{[^}]*font-family: var\(--serif\)/);
  assert.match(css, /--l-filtro-letra: "Montserrat"/);
  assert.match(css, /\.lector__filas\[data-citas\] \.lector__fila strong \{[^}]*font-family: var\(--sans\)[^}]*font-weight: 300/, 'Bricolage fina en los pasajes');
  const filtro = css.slice(css.indexOf('/* «Referencias bíblicas»: el boton'), css.indexOf('.lector__testamento h4'));
  assert.ok(filtro.length > 500, 'el bloque del filtro esta');
  assert.ok(!/--l-oro/.test(filtro), 'sin el dorado de las correcciones en el filtro');
  /* El oro de la Trinidad es solo de las tres personas juntas: toda regla que lo pinta pide data-trino o data-q="dje" (o es la bandeja, apagada hasta entonces) */
  const deOro = [...css.matchAll(/([^{}]+)\{([^{}]*var\(--l-trino[^{}]*)\}/g)].map((m) => [m[1].replace(/\/\*[^]*?\*\//g, '').trim(), m[2]]);
  assert.ok(deOro.length >= 3, 'la Trinidad va en oro');
  for (const [sel, cuerpo] of deOro) assert.ok(/data-trino|data-q="dje"/.test(sel) || (sel === '.lector__voces-fila::before' && /opacity: 0;/.test(cuerpo)), 'oro fuera de la Trinidad: ' + sel);
  assert.ok(!/font-family: var\(--serif\)/.test(filtro.replace(/\.lector__cielo-t span \{[^}]*\}/, '')), 'la serif solo en el nombre del testamento');
  assert.match(css, /\.lector__mapa\[data-zoom="at"\] \.lector__mapa-g\[data-t="nt"\]/, 'el zoom del AT esconde el NT');
  assert.match(css, /\.lector__mapa\[data-zoom="nt"\] \.lector__mapa-g\[data-t="at"\]/, 'y el del NT esconde el AT');
  const site = fs.readFileSync(path.join(raiz, 'src/scripts/site.js'), 'utf8');
  assert.match(site, /fonts\.googleapis\.com\/css2\?family=Montserrat:wght@700;800&display=swap/);
});

await Promise.all(pendientes);
console.log(`\n  tamano: ${(crudo / 1048576).toFixed(2)} MB crudo, ${(comprimido / 1048576).toFixed(2)} MB con gzip; el mayor ${mayor.archivo} ${(mayor.bytes / 1024).toFixed(0)} KB`);
console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
