/* PRUEBA: el comprobador «¿Quién habla?» del Taller (biblia/consultaVoz.js), la numeracion de la Reina-Valera 1909 (biblia/numeracion.js)
   contra los textos del sitio, y que el filtro del lector use esos mismos numeros.   node tools/test-consulta-voz.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { consultar, VERSOS_MAX } from '../src/scripts/biblia/consultaVoz.js';
import { CAPITULOS_RV1909, deHoy } from '../src/scripts/biblia/numeracion.js';
import { CITADO, DUDOSO } from '../src/scripts/biblia/trinidadNotas.js';
import { LIBROS, libroDe, versosDe, versosEn } from '../src/scripts/biblia/libros.js';
import { MENOS } from '../src/scripts/biblia/versos.js';
import { vocesEn, vozEnRef } from '../src/scripts/biblia/vozEnCita.js';
import { deCanonica } from '../src/scripts/biblia/referencias.js';
import { citasDe, filtrarCitas } from '../src/scripts/lector/indiceLector.js';
import { enlaceDeNota } from '../src/scripts/lector/notaEnPdf.js';
import { DIOS_CITADO } from './trinidad-listas.mjs';

let bien = 0, mal = 0;
const ok = async (n, f) => { try { await f(); bien++; console.log('  ok', n); } catch (e) { mal++; console.log('  MAL', n, '\n     ', e.message.split('\n').slice(0, 12).join('\n      ')); } };
const texto = (version, u) => { const l = libroDe(u); return JSON.parse(fs.readFileSync(new URL(`../public/biblia/${version}/${String(l.n).padStart(2, '0')}-${u}.json`, import.meta.url), 'utf8')).caps; };
const quien = (t, i = 'es') => { const x = consultar(t, i); return x.estado === 'ok' ? ['d', 'j', 'e'].filter((k) => x.voces[k].n).join('') : x.estado; };

console.log('la numeracion');
await ok('cada capitulo de la tabla cubre todos sus versiculos de la 1909, seguidos, sin saltarse ninguno de hoy', () => {
  for (const [l, c] of CAPITULOS_RV1909) {
    const hoy = [];
    for (let v = 1; v <= versosEn(l, c, 'rv1909'); v++) for (const r of deHoy('rv1909', l, c, v)) for (let k = r.a; k <= r.b; k++) { assert.ok(k <= versosDe(l, r.cap), `${l} ${c}:${v}`); hoy.push([r.cap, k]); }
    hoy.forEach(([cap, v], i) => { if (!i) return; const [c0, v0] = hoy[i - 1]; assert.ok((cap === c0 && v === v0 + 1) || (cap === c0 + 1 && v === 1 && v0 === versosDe(l, c0)), `${l} ${c}: ${c0}:${v0} → ${cap}:${v}`); });
  }
});
await ok('y todo capitulo donde la 1909 tiene menos versiculos esta explicado', () => {
  const tabla = new Set(CAPITULOS_RV1909.map((x) => x.join()));
  for (const [l, caps] of Object.entries(MENOS.rv1909)) for (const c of Object.keys(caps).map(Number)) assert.ok(tabla.has(`${l},${c}`) || tabla.has(`${l},${c + 1}`) || l === 'ROM', `${l} ${c}`);
});
await ok('contra los dos textos: con la tabla, los largos de los versiculos se parecen mucho mas que sin ella', () => {
  const parecido = (xs, ys) => { const n = xs.length, m = (z) => z.reduce((s, q) => s + q, 0) / n, mx = m(xs), my = m(ys); let s = 0, p = 0, q = 0; xs.forEach((x, i) => { s += (x - mx) * (ys[i] - my); p += (x - mx) ** 2; q += (ys[i] - my) ** 2; }); return s / Math.sqrt(p * q); };
  for (const [l, c] of CAPITULOS_RV1909) {
    const es = texto('rv1909', l), en = texto('web', l), A = [], B = [], C = [];
    es[c - 1].forEach((t, i) => { A.push(t.length); B.push(deHoy('rv1909', l, c, i + 1).reduce((s, r) => { for (let k = r.a; k <= r.b; k++) s += (en[r.cap - 1][k - 1] || '').length; return s; }, 0)); C.push((en[c - 1][i] || '').length); });
    assert.ok(parecido(A, B) > .4 && parecido(A, B) >= parecido(A, C), `${l} ${c}: ${parecido(A, B).toFixed(2)} con, ${parecido(A, C).toFixed(2)} sin`);
  }
});
await ok('lo que no esta en la tabla es igual; un numero que la 1909 no tiene se lee como los de hoy', () => {
  assert.deepEqual(deHoy('rv1909', 'JHN', 3, 16), [{ cap: 3, a: 16, b: 16 }]);
  assert.deepEqual(deHoy('web', 'JOB', 40, 4), [{ cap: 40, a: 4, b: 4 }]);
  assert.deepEqual(deHoy('rv1909', 'JON', 1, 17), [{ cap: 1, a: 17, b: 17 }]);
  assert.deepEqual(deHoy('rv1909', 'JOB', 39, 30), [{ cap: 39, a: 27, b: 30 }, { cap: 40, a: 1, b: 5 }]);
  for (const x of ['__proto__', 'constructor', '']) assert.deepEqual(deHoy('rv1909', x, 1, 1), [{ cap: 1, a: 1, b: 1 }]);
});

console.log('quien habla');
await ok('lo claro', () => {
  for (const [t, q] of [['Éxodo 3:14', 'd'], ['Génesis 1:3', 'd'], ['Juan 14:6', 'j'], ['Hechos 13:2', 'e'], ['Apocalipsis 1:8', 'dj'], ['Apocalipsis 2:7', 'je'], ['Rut 1:1', ''], ['Salmo 23:1', ''], ['Lucas 4:8', 'j']]) assert.equal(quien(t), q, t);
});
await ok('en español manda el numero de la 1909, y dice como se llama en las otras', () => {
  assert.equal(quien('Job 40:4'), 'd'); assert.equal(quien('Job 40:4', 'en'), '');
  assert.deepEqual(consultar('Job 40:4', 'es').otra, { nombre: 'Job 40:9', voces: '' });
  assert.deepEqual(consultar('Oseas 12:10', 'es').otra, { nombre: 'Oseas 12:9', voces: 'd' });
  assert.deepEqual(consultar('Jonás 2:1', 'es').otra.nombre, 'Jonás 1:17');
  for (const t of ['Éxodo 3:14', 'Job 38:4', 'Job 39', 'Job 35:14', 'Jonás 1:17']) assert.equal(consultar(t, 'es').otra, null, t);
  assert.equal(consultar('Job 40:4', 'en').otra, null);
});
await ok('varios versiculos: cuantos de cada uno, y las partes de Jesus', () => {
  const x = consultar('Juan 4:9-11', 'es');
  assert.deepEqual([x.de, x.voces.j], [3, { n: 1, parte: 1 }]);
  assert.deepEqual(consultar('Éxodo 3:1-14', 'es').voces.d, { n: 9, parte: 0 });
  assert.equal(consultar('Mateo 5-7', 'es').de, 48 + 34 + 29);
});
await ok('uno que repite a otro, con su fuente', () => {
  const v = (t) => consultar(t, 'es').versos[0];
  assert.deepEqual([v('Romanos 9:15').citado, v('Romanos 9:15').fuentes], ['d', ['EXO.33.19']]);
  assert.deepEqual([v('Hebreos 1:5').citado, v('Hebreos 1:5').fuentes], ['d', []]);
  assert.equal(v('Hechos 20:35').citado, 'j');
  assert.equal(v('Éxodo 3:14').citado, '');
  let n = 0;
  for (const caps of Object.values(CITADO)) for (const filas of Object.values(caps)) for (const [, fuentes] of filas) { n++; for (const f of fuentes) assert.ok(deCanonica(f), f); }
  assert.equal(n, DIOS_CITADO.length);
});
await ok('lo dudoso se dice aparte, nunca como seguro, y no se repite en las listas seguras', () => {
  const x = consultar('Isaías 40:6', 'es');
  assert.deepEqual([x.voces.d.n, x.dudas], [0, 'd']);
  for (const [k, libros] of Object.entries(DUDOSO)) for (const [l, caps] of Object.entries(libros)) for (const [c, t] of Object.entries(caps)) for (const r of t.split(',')) { const [a, b = a] = r.split('-').map(Number); for (let v = a; v <= b; v++) { assert.ok(v <= versosDe(l, Number(c)), `${l} ${c}:${v}`); assert.ok(!vocesEn(l, Number(c), v, 'web').includes(k), `${l} ${c}:${v}`); } }
});
await ok('lo que no se entiende, no existe, son varias o es demasiado', () => {
  for (const t of ['', '   ', null, undefined, 7, {}]) assert.equal(consultar(t, 'es').estado, 'vacia', String(t));
  for (const t of ['hola', 'Juan 3:99', 'Juan 3:16; Mateo 5:3', '<b>', 'Juan']) assert.equal(consultar(t, 'es').estado, 'mala', t);
  assert.equal(consultar('Génesis 1-20', 'es').estado, 'larga');
  assert.ok(consultar('Salmo 119', 'es').versos.length <= VERSOS_MAX);
  assert.equal(quien('John 3:16', 'en'), 'j');
});
await ok('un rango donde solo cambia el final tambien avisa; y uno con numeros que la 1909 no tiene se lee entero con los de hoy', () => {
  assert.equal(consultar('2 Corintios 13:11-13', 'es').otra.nombre, '2 Corintios 13:11-14');
  assert.equal(consultar('Hechos 19:38-40', 'es').otra.nombre, 'Hechos 19:38-41');
  const x = consultar('Job 40:3-22', 'es');
  assert.deepEqual([x.otra, x.de, x.versos[0].voces], [null, 20, '']);
});
await ok('la consulta y el filtro cuentan lo mismo en toda la Biblia: por versiculos, por capitulos y en rangos raros', () => {
  for (const r of ['JOB.40.3-22', 'JOB.40', 'JOB.39-40', '2CO.13', 'HOS.12', 'NUM.13', 'JON.1.17', 'ACT.19.38-41']) { const ref = deCanonica(r), x = consultar(({ JOB: 'Job', '2CO': '2 Corintios', HOS: 'Oseas', NUM: 'Números', JON: 'Jonás', ACT: 'Hechos' })[ref.libro] + r.slice(3).replace('.', ' ').replace('.', ':'), 'es'); assert.deepEqual(vozEnRef(ref, 'd', 'rv1909'), { n: x.voces.d.n, de: x.de }, r); }
  for (const l of LIBROS) for (let c = 1; versosDe(l.usfm, c); c++) {
    const ref = { libro: l.usfm, cap: c, v1: 1, v2: versosEn(l.usfm, c, 'rv1909') };
    let n = 0;
    for (let v = 1; v <= ref.v2; v++) if (vocesEn(l.usfm, c, v, 'rv1909').includes('d')) n++;
    assert.equal(vozEnRef(ref, 'd', 'rv1909').n, n, `${l.usfm} ${c}`);
    assert.deepEqual(vozEnRef({ libro: l.usfm, cap: c }, 'd', 'rv1909'), { n, de: ref.v2 }, `${l.usfm} ${c} entero`);
  }
});

console.log('el filtro del lector');
await ok('un libro en español busca con los numeros del texto que muestra; uno en ingles, con los suyos', () => {
  const hojas = [{ links: ['JOB.40.4', 'JHN.3.16'].map((r) => ({ href: enlaceDeNota({ v: 1, k: 'c', r }) })) }];
  const cuantas = (idioma) => filtrarCitas(citasDe(hojas, { idioma }), { q: 'd' }).map((c) => c.nota.r);
  assert.deepEqual(cuantas('es'), ['JOB.40.4']);
  assert.deepEqual(cuantas('en'), []);
  assert.deepEqual(filtrarCitas(citasDe(hojas, { idioma: 'es' }), { q: 'j' }).map((c) => c.nota.r), ['JHN.3.16']);
});
console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
