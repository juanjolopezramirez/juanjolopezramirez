/* PRUEBA: quien habla, marcado a mano dentro de un «Pasaje bíblico» (contenido/taller/vocesPasaje.js, tipos/pasaje.js), y el aviso de
   version nueva del Taller (panel/dev/taller/VersionNueva.js).   node tools/test-voces-pasaje.mjs */
import assert from 'node:assert/strict';
import { alternarEnPasaje, letrasDePasaje, limpiarPasaje, moverVoces, ponerVoces, posicionLimpia, tramosPegados, trozosDePasaje, vocesDePasaje, vozDeTramo, VOCES_MAX } from '../src/scripts/contenido/taller/vocesPasaje.js';
import { datos, jesusDePasaje, piezaDePasaje } from '../src/scripts/contenido/taller/tipos/pasaje.js';
import { contextoDeCreditos, usoBiblico } from '../src/scripts/contenido/taller/Creditos.js';
import { hrefsDeNotas } from '../src/scripts/contenido/taller/notasLibro.js';
import { esOtraVersion, guionesDe } from '../src/scripts/portal/panel/dev/taller/VersionNueva.js';

let bien = 0, mal = 0;
const ok = async (n, f) => { try { await f(); bien++; console.log('  ok', n); } catch (e) { mal++; console.log('  MAL', n, '\n     ', e.message); } };
const T = 'Y respondió Dios á Moisés: YO SOY EL QUE SOY.';
const de = (t, x) => [t.indexOf(x), t.indexOf(x) + x.length];
const clases = (p) => p.hijos[0].hijos.map((h) => [h.clase || '', h.hijos ? h.hijos[0].texto : h.texto]);

await ok('se lee con desconfianza: lo malo se tira, lo que se pisa se resuelve, y hay un tope', () => {
  for (const v of [null, undefined, 'x', {}, 5, [], [[0, 3]], [['0', 3, 'd']], [[0, 3, 'x']], [[3, 3, 'd']], [[5, 2, 'd']], [[0, 3, '__proto__']], [[0.5, 3, 'd']], [[900, 950, 'd']]]) assert.deepEqual(vocesDePasaje(v, T), [], JSON.stringify(v));
  assert.deepEqual(vocesDePasaje([[0, 5, 'd'], [3, 8, 'e']], T), [[0, 3, 'd'], [3, 8, 'e']]);
  assert.deepEqual(vocesDePasaje([[4, 8, 'd'], [0, 4, 'd']], T), [[0, 8, 'd']], 'los vecinos iguales, juntos');
  assert.deepEqual(vocesDePasaje([[-5, 9999, 'j']], T), [[0, T.length, 'j']]);
  assert.ok(vocesDePasaje(Array.from({ length: 5000 }, (_, i) => [i * 2, i * 2 + 1, 'd']), 'a'.repeat(1200)).length <= VOCES_MAX);
  assert.deepEqual(vocesDePasaje([[0, 1, 'd']], '😀a'), [[0, 2, 'd']], 'un emoji no se parte');
});
await ok('un pasaje sin marcas no cambia ni una clave; con marcas, cada voz lleva su clase', () => {
  assert.equal('voces' in datos(null, { texto: T, voces: [] }), false);
  const [a, b] = de(T, 'YO SOY EL QUE SOY.');
  assert.deepEqual(clases(piezaDePasaje({ texto: T, voces: [[a, b, 'd']] })), [['', 'Y respondió Dios á Moisés: '], ['dios', 'YO SOY EL QUE SOY.']]);
  assert.equal(clases(piezaDePasaje({ texto: T, voces: [[a, b, 'e']] }))[1][0], 'espiritu');
  assert.equal(clases(piezaDePasaje({ texto: T, voces: [[a, b, 'j']] }))[1][0], 'pasaje__jesus');
  assert.equal(clases(piezaDePasaje({ texto: 'בְּרֵאשִׁית בָּרָא', voces: [[0, 5, 'd']] }))[0][0], 'dios', 'en hebreo tambien');
});
await ok('lo puesto a mano manda sobre el rojo automatico, y «nadie» lo quita', () => {
  const t = 'Porque de tal manera amó Dios al mundo', p = { texto: t, referencia: 'Juan 3:16' }, rojo = jesusDePasaje(p, 'es');
  assert.deepEqual(clases(piezaDePasaje(p)), [['pasaje__jesus', t]]);
  const quitado = alternarEnPasaje(t, [], rojo, 0, 6, 'j');
  assert.deepEqual(quitado, [[0, 6, 'n']]);
  assert.deepEqual(clases(piezaDePasaje({ ...p, voces: quitado })), [['', 'Porque'], ['pasaje__jesus', t.slice(6)]]);
  assert.deepEqual(alternarEnPasaje(t, quitado, rojo, 0, 6, 'd'), [[0, 6, 'd']]);
  assert.equal(trozosDePasaje(t, [[0, 6, 'd']], rojo).map((x) => x.t).join(''), t);
});
await ok('un toque pone, otro quita, y una voz toma el lugar de otra', () => {
  const [a, b] = de(T, 'YO SOY');
  const v = alternarEnPasaje(T, [], null, a, b, 'd');
  assert.deepEqual(v, [[a, b, 'd']]);
  assert.equal(vozDeTramo(T, v, null, a, b), 'd');
  assert.equal(vozDeTramo(T, v, null, a - 4, b), '', 'a medias no cuenta');
  assert.deepEqual(alternarEnPasaje(T, v, null, a, b, 'd'), []);
  assert.deepEqual(alternarEnPasaje(T, v, null, a, b, 'e'), [[a, b, 'e']]);
  assert.deepEqual(alternarEnPasaje(T, v, null, 3, 3, 'd'), v, 'sin nada elegido, nada');
});
await ok('al corregir el texto, cada voz sigue en sus palabras', () => {
  const que = (t, v) => v.map(([a, b]) => t.slice(a, b)), [a, b] = de(T, 'YO SOY EL QUE SOY'), v = [[a, b, 'd']];
  for (const [n, espera] of [['Entonces ' + T, 'YO SOY EL QUE SOY'], [T + ' Amén', 'YO SOY EL QUE SOY'], [T.replace('EL QUE', 'AQUEL QUE'), 'YO SOY AQUEL QUE SOY'], [T.replace('Moisés', 'él'), 'YO SOY EL QUE SOY']]) assert.deepEqual(que(n, moverVoces(v, T, n)), [espera], n);
  assert.deepEqual(moverVoces(v, T, 'Y respondió Dios'), [], 'borrado: se va');
  for (const n of ['Otra version: YO SOY EL QUE SOY, dijo', '— YO SOY EL QUE SOY —']) assert.deepEqual(que(n, moverVoces(v, T, n)), ['YO SOY EL QUE SOY'], 'texto cambiado entero, mismas palabras');
  const w = [de(T, 'YO SOY EL QUE SOY.').concat('d')], n2 = 'Dijo: YO SOY EL QUE SOY. Y fue.';
  assert.deepEqual(que(n2, moverVoces(w, T, n2)), ['YO SOY EL QUE SOY.'], 'sin puntos sueltos en color');
  const r = 'Sea la luz. Y fue la luz.', r2 = 'La luz es vida. Y fue la luz.', ult = r.lastIndexOf('luz');
  assert.deepEqual(moverVoces([[ult, ult + 3, 'd']], r, r2), [[r2.lastIndexOf('luz'), r2.lastIndexOf('luz') + 3, 'd']], 'repetida: la que tiene lo mismo alrededor');
  assert.deepEqual(que('xx Sea la luz yy', moverVoces([[0, 10, 'd']], 'Sea la luz', 'xx Sea la luz yy')), ['Sea la luz']);
  assert.deepEqual(que('Sea xx Sea la luz yy luz', moverVoces([[0, 10, 'd']], 'Sea la luz', 'Sea xx Sea la luz yy luz')), ['Sea la luz'], 'lo nuevo alrededor no');
  assert.deepEqual(moverVoces(w, T, 'Otra cosa del todo.'), [], 'nada suyo queda: ni el punto');
  assert.deepEqual(moverVoces([[0, 3, 'd']], 'luz y pan', 'aluz luzbel'), [], 'un pedazo de otra palabra no');
  assert.deepEqual(moverVoces([[4, 7, 'd']], 'pan luz y mas luz', 'pan y mas luz'), [], 'borrada la marcada, la otra igual no se pinta');
  assert.deepEqual(moverVoces(v, T, ''), []);
});
await ok('lo pegado trae sus voces: cada pedazo en su sitio, aunque la palabra se repita', () => {
  const plano = 'luz: Sea la luz\n\ny fue la luz';
  assert.deepEqual(tramosPegados(plano, [{ t: 'luz: Sea la ', letra: '' }, { t: 'luz', letra: 'd' }, { t: 'y fue la ', letra: '' }, { t: 'luz', letra: 'e' }]), [[12, 15, 'd'], [26, 29, 'e']]);
  assert.deepEqual(tramosPegados('corto', [{ t: 'no cupo', letra: 'd' }, { t: 'corto', letra: 'x' }]), []);
  assert.deepEqual(ponerVoces([[0, 6, 'd']], [[2, 4, 'e'], [8, 99, 'j']], 'abcdefghij'), [[0, 2, 'd'], [2, 4, 'e'], [4, 6, 'd'], [8, 10, 'j']]);
});
await ok('la posicion del campo, con espacios y signos que se limpian', () => {
  assert.equal(limpiarPasaje('  \n hola '), 'hola');
  assert.equal(posicionLimpia('  \n hola ', 4), 0);
  assert.equal(posicionLimpia('  \n hola ', 6), 2);
  assert.equal(posicionLimpia('  hola  ', 8), 4);
  assert.equal(posicionLimpia('a‮bc', 3), 2);
});
await ok('cuentan en los creditos y en el filtro del lector, con el mismo enlace del PDF', () => {
  const [a, b] = de(T, 'YO SOY EL QUE SOY.');
  const attrs = { texto: T, referencia: 'Éxodo 3:14', voces: [[a, b, 'd']] }, libro = [{ type: 'doc', content: [{ type: 'pasaje', attrs }] }];
  const uso = usoBiblico(libro, 'es');
  assert.deepEqual([uso.dios, uso.jesus, uso.espiritu], [true, false, false]);
  assert.equal(contextoDeCreditos({}, uso).dios, true);
  assert.equal(letrasDePasaje({ ...attrs, voces: [[0, 2, 'e'], [a, b, 'd'], [3, 5, 'n']] }), 'de');
  const deLaHoja = piezaDePasaje(attrs, { idioma: 'es' }).hijos[1].hijos[0].attrs.href;
  assert.deepEqual([...hrefsDeNotas(libro, 'es')], [deLaHoja]);
  const sin = piezaDePasaje({ ...attrs, voces: null }, { idioma: 'es' }).hijos[1].hijos[0].attrs.href;
  assert.notEqual(sin, deLaHoja);
});
await ok('un pasaje de Jesus todo quitado a mano ya no pide su color en los creditos', () => {
  const t = 'Porque de tal manera amó Dios al mundo', libro = (voces) => [{ type: 'doc', content: [{ type: 'pasaje', attrs: { texto: t, referencia: 'Juan 3:16', voces } }] }];
  assert.equal(usoBiblico(libro(null), 'es').jesus, true);
  assert.equal(usoBiblico(libro([[0, t.length, 'n']]), 'es').jesus, false);
});
await ok('un pasaje en hebreo no sale en rojo solo, y los creditos tampoco lo dicen', () => {
  const libro = (voces) => [{ type: 'doc', content: [{ type: 'pasaje', attrs: { texto: 'אַשְׁרֵי עֲנִיֵּי הָרוּחַ', referencia: 'Mateo 5:3', voces } }] }];
  assert.equal(usoBiblico(libro(null), 'es').jesus, false);
  assert.equal(usoBiblico(libro([[0, 4, 'j']]), 'es').jesus, true, 'a mano si');
});
await ok('version nueva: solo si un guion de aqui ya no sale, y nunca por una pagina rota', () => {
  const html = (...x) => x.map((s) => `<script type="module" src="/_astro/${s}"></script>`).join('\n');
  assert.deepEqual(guionesDe(html('a.1.js', 'b.2.js', 'a.1.js') + '<script>var x="/_astro/c.js"</script><link href="/_astro/z.js">'), ['/_astro/a.1.js', '/_astro/b.2.js']);
  const aqui = guionesDe(html('a.1.js', 'b.2.js'));
  assert.equal(esOtraVersion(aqui, html('a.1.js', 'b.2.js')), false);
  assert.equal(esOtraVersion(aqui, html('a.1.js', 'b.3.js')), true);
  for (const malo of ['', '<html>502</html>', null, undefined]) assert.equal(esOtraVersion(aqui, malo), false);
  assert.equal(esOtraVersion([], html('a.9.js')), false, 'en desarrollo no avisa');
});
console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
