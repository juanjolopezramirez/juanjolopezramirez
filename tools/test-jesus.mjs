/* Pruebas de las palabras de Jesus en rojo. Sin dependencias:

     node tools/test-jesus.mjs

   Prueban el lector de USFM (tools/jesus-usfm.mjs) con un trozo como el de eBible, los datos generados
   (src/scripts/biblia/jesus.js) contra el texto del sitio, y los trozos que pinta el lector (src/scripts/biblia/rojo.js) en
   las dos versiones. Se para con codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const { versosDeUsfm, tramos, frasesDeVerso } = await cargar('tools/jesus-usfm.mjs');
const { JESUS, PALABRAS_WEB, FRASES_WEB, PALABRAS_ONBV } = await cargar('src/scripts/biblia/jesus.js');
const jesusJs = await cargar('src/scripts/biblia/jesus.js');
const { tramosDeJesus, esDeJesus, palabrasWeb, palabrasOnbv, tramosDeTexto } = await cargar('src/scripts/biblia/rojo.js');
const { LIBROS, versosEn } = await cargar('src/scripts/biblia/libros.js');
const { pasajeDeNota } = await cargar('src/scripts/lector/pasajeNota.js');
const { textoParaLeer } = await cargar('src/scripts/biblia/mostrar.js');

let bien = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); bien++; console.log('  ok   ' + nombre); } catch (e) { mal++; console.log('  MAL  ' + nombre + '\n       ' + String(e && e.message).split('\n').slice(0, 6).join('\n       ')); }
};
const sitio = (version, archivo) => JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', version, archivo), 'utf8')).caps;
const juntar = (t) => t.map((x) => x.t).join('');
const rojos = (t) => t.filter((x) => x.rojo).map((x) => x.t.trim());

console.log('el lector de USFM');
const MUESTRA = `\\id JHN
\\c 3
\\p
\\v 9 \\w Nicodemus|strong="G3530"\\w* \\w answered|strong="G3004"\\w* \\w him|strong="G2532"\\w*, “\\w How|strong="G4459"\\w* \\w can|strong="G1410"\\w* \\w these|strong="G3778"\\w* \\w things|strong="G3778"\\w* \\w be|strong="G1096"\\w*?”
\\p
\\v 10 \\w Jesus|strong="G2424"\\w* \\w answered|strong="G3004"\\w* \\w him|strong="G3588"\\w*, \\wj “\\+w Are|strong="G1510"\\+w* \\+w you|strong="G4771"\\+w* don’\\+w t|strong="G3588"\\+w* \\+w know|strong="G1097"\\+w*? \\wj*
\\v 11 \\wj \\+w The|strong="G2532"\\+w* \\+w wind|strong="G4154"\\+w*\\wj*\\f + \\fr 3:8 \\ft The same Greek word (πνεῦμα) means wind.\\f* \\wj \\+w blows|strong="G4154"\\+w*.\\wj*
`;
await ok('el texto sale como el del sitio: sin notas, sin Strong, un espacio entre palabras', () => {
  const v = versosDeUsfm(MUESTRA);
  assert.equal(v.get('3.9').plano, 'Nicodemus answered him, “How can these things be?”');
  assert.equal(v.get('3.10').plano, 'Jesus answered him, “Are you don’t know?');
  assert.equal(v.get('3.11').plano, 'The wind blows.', 'la nota a media frase no deja rastro');
});
await ok('las palabras de Jesus: la comilla que abre va en rojo; lo que dice el narrador no', () => {
  const v = versosDeUsfm(MUESTRA);
  assert.deepEqual(v.get('3.9').rojas, []);
  assert.deepEqual(v.get('3.10').rojas, [4, 5, 6, 7]);
  assert.equal(v.get('3.10').n, 7);
  assert.deepEqual(v.get('3.11').rojas, [1, 2, 3]);
});
await ok('un numero raro o repetido detiene la lectura', () => {
  assert.throws(() => versosDeUsfm('\\c 3\n\\v 1 a\n\\v 1 b'), /repetido/);
  assert.throws(() => versosDeUsfm('\\c 999\n\\v 1 a'), /fuera de rango/);
  assert.throws(() => versosDeUsfm('\\v 1 a'), /fuera de rango/);
  assert.throws(() => versosDeUsfm('\\c x'), /sin numero/);
});
await ok('los tramos: seguidos juntos, y abiertos si llegan al final', () => {
  assert.equal(tramos([3, 4, 5, 9]), '3-5,9');
  assert.equal(tramos([4, 5, 6, 7], 7), '4-');
  assert.equal(tramos([7], 7), '7');
  assert.equal(tramos([]), '');
});

console.log('los datos generados');
await ok('Mateo 5:3 entero; Juan 3:10 desde la palabra 4; Juan 3:16 entero; Lucas 17:36 (lo omite la WEB)', () => {
  assert.ok(esDeJesus('MAT', 5, 3) && !palabrasWeb('MAT', 5, 3));
  assert.equal(palabrasWeb('JHN', 3, 10), '4-');
  assert.ok(esDeJesus('JHN', 3, 16) && !palabrasWeb('JHN', 3, 16));
  assert.ok(esDeJesus('LUK', 17, 36));
  assert.ok(!esDeJesus('JHN', 3, 9), 'Nicodemo');
  assert.ok(!esDeJesus('GEN', 1, 3));
});
await ok('solo libros del canon, solo numeros, y un tamano razonable', () => {
  const libros = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'web', 'indice.json'), 'utf8')).libros;
  const caps = Object.fromEntries(libros.map((l) => [l.usfm, l.caps]));
  let versos = 0;
  for (const [l, porCap] of Object.entries(JESUS)) {
    assert.ok(caps[l], l);
    for (const [c, lista] of Object.entries(porCap)) {
      assert.match(lista, /^\d+(-\d+)?(,\d+(-\d+)?)*$/, `${l} ${c}`);
      for (const t of lista.split(',')) { const [a, b = a] = t.split('-').map(Number); assert.ok(a >= 1 && b >= a && b <= caps[l][c - 1], `${l} ${c}:${t}`); versos += b - a + 1; }
    }
  }
  assert.ok(versos > 2000 && versos < 2200, String(versos));
  for (const [l, porCap] of Object.entries(PALABRAS_WEB)) for (const [c, vs] of Object.entries(porCap)) for (const [v, t] of Object.entries(vs)) {
    assert.match(t, /^\d+(-\d*)?(,\d+(-\d*)?)*$/, `${l} ${c}:${v}`);
    assert.ok(esDeJesus(l, Number(c), Number(v)), `${l} ${c}:${v} esta en JESUS`);
  }
  assert.ok(fs.statSync(path.join(raiz, 'src', 'scripts', 'biblia', 'jesus.js')).size < 40000);
});
await ok('cada versiculo a medias cae en palabras que existen en el texto del sitio', () => {
  const libros = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'web', 'indice.json'), 'utf8')).libros;
  for (const [l, porCap] of Object.entries(PALABRAS_WEB)) {
    const lib = libros.find((x) => x.usfm === l);
    const caps = sitio('web', `${String(lib.n).padStart(2, '0')}-${l}.json`);
    for (const [c, vs] of Object.entries(porCap)) for (const [v, t] of Object.entries(vs)) {
      const n = caps[c - 1][v - 1].split(' ').length;
      for (const x of t.split(',')) { const [a, b] = x.split('-'); assert.ok(Number(a) <= n && (b === undefined || b === '' || Number(b) <= n), `${l} ${c}:${v} ${t} (${n} palabras)`); }
    }
  }
});

console.log('lo que pinta el lector');
const web = sitio('web', '43-JHN.json'), rv = sitio('rv1909', '43-JHN.json');
await ok('WEB: Juan 3:10 en rojo desde la comilla; el texto queda intacto', () => {
  const t = tramosDeJesus(web[2][9], { version: 'web', libro: 'JHN', cap: 3, v: 10 });
  assert.equal(juntar(t), web[2][9]);
  assert.deepEqual(t.map((x) => x.rojo), [false, true]);
  assert.equal(t[0].t, 'Jesus answered him,');
  assert.ok(t[1].t.startsWith(' “Are you'));
});
await ok('WEB: Juan 3:16 entero; Juan 3:9 (Nicodemo) nada', () => {
  assert.deepEqual(tramosDeJesus(web[2][15], { version: 'web', libro: 'JHN', cap: 3, v: 16 }), [{ t: web[2][15], rojo: true }]);
  assert.equal(tramosDeJesus(web[2][8], { version: 'web', libro: 'JHN', cap: 3, v: 9 }), null);
});
await ok('RV1909: Juan 3:10 desde despues de «díjole:»; Juan 3:16 entero', () => {
  const t = tramosDeJesus(rv[2][9], { version: 'rv1909', libro: 'JHN', cap: 3, v: 10 });
  assert.equal(juntar(t), rv[2][9]);
  assert.equal(t[0].t, 'Respondió Jesús, y díjole:');
  assert.deepEqual(rojos(t), ['¿Tú eres el maestro de Israel, y no sabes esto?']);
  assert.deepEqual(tramosDeJesus(rv[2][15], { version: 'rv1909', libro: 'JHN', cap: 3, v: 16 }), [{ t: rv[2][15], rojo: true }]);
});
/* Como lo recibe el lector: limpio para leer (sin los corchetes del traductor) */
const rvDe = (archivo, l, c, v) => {
  const tx = textoParaLeer(sitio('rv1909', archivo)[c - 1][v - 1], { version: 'rv1909', libro: l, cap: c, v });
  return { tx, t: tramosDeJesus(tx, { version: 'rv1909', libro: l, cap: c, v }) };
};
await ok('RV1909: cuando Jesus calla y vuelve el narrador, el rojo termina ahi', () => {
  let x = rvDe('40-MAT.json', 'MAT', 8, 3);
  assert.equal(juntar(x.t), x.tx);
  assert.deepEqual(rojos(x.t), ['Quiero; sé limpio.'], 'no «Y luego su lepra fué limpiada.»');
  x = rvDe('40-MAT.json', 'MAT', 3, 15);
  assert.deepEqual(rojos(x.t), ['Deja ahora; porque así nos conviene cumplir toda justicia.']);
  x = rvDe('42-LUK.json', 'LUK', 17, 14);
  assert.deepEqual(rojos(x.t), ['Id, mostraos á los sacerdotes.']);
  x = rvDe('40-MAT.json', 'MAT', 28, 20);
  assert.ok(!rojos(x.t).join(' ').includes('Amén'), 'el «Amén» no es de Jesus');
  x = rvDe('66-REV.json', 'REV', 22, 20);
  assert.deepEqual(rojos(x.t), ['Ciertamente, vengo en breve.'], 'no «Amén, sea así. Ven, Señor Jesús.»');
});
await ok('RV1909: Jesus empieza el versiculo y luego habla otro (Juan 12:28: la voz del Padre no va en rojo)', () => {
  const x = rvDe('43-JHN.json', 'JHN', 12, 28);
  assert.equal(juntar(x.t), x.tx);
  assert.deepEqual(rojos(x.t), ['Padre, glorifica tu nombre.']);
});
await ok('RV1909: si no se sabe donde empieza, nada (Juan 18:6, Marcos 7:20)', () => {
  assert.equal(rvDe('43-JHN.json', 'JHN', 18, 6).t, null);
  assert.equal(rvDe('41-MRK.json', 'MRK', 7, 20).t, null);
});
await ok('RV1909: en un dialogo, el rojo empieza en los dos puntos de Jesus, no en los del que hablo antes', () => {
  assert.deepEqual(rojos(rvDe('40-MAT.json', 'MAT', 26, 25).t), ['Tú lo has dicho.'], 'no «¿Soy yo, Maestro?» (Judas)');
  assert.deepEqual(rojos(rvDe('40-MAT.json', 'MAT', 17, 26).t), ['Luego los hijos son francos.'], 'no «De los extraños.» (Pedro)');
  assert.deepEqual(rojos(rvDe('44-ACT.json', 'ACT', 22, 8).t), ['Yo soy Jesús de Nazaret, á quien tú persigues.']);
});
await ok('RV1909: cuando otro cita a Jesus, solo la cita (Juan 5:12, 8:22)', () => {
  assert.deepEqual(rojos(rvDe('43-JHN.json', 'JHN', 5, 12).t), ['Toma tu lecho y anda?']);
  assert.deepEqual(rojos(rvDe('43-JHN.json', 'JHN', 8, 22).t), ['A donde yo voy, vosotros no podéis venir?']);
});
await ok('RV1909: si la parte de Jesus tiene mas frases que en la WEB, el corte cayo mal: nada (Lucas 8:30, «Legión»)', () => {
  assert.equal(rvDe('42-LUK.json', 'LUK', 8, 30).t, null);
});
await ok('como esta puesto lo que dice Jesus: frases antes, suyas, despues, y si otro lo cita', () => {
  const v = versosDeUsfm('\\c 1\n\\v 1 He said, \\wj “Go. Be clean.”\\wj* They went. It was so.\n\\v 2 \\wj “Come.”\\wj*\n\\v 3 Peter said, “No.” \\wj “Wait,”\\wj* he said.\n\\v 4 They said, “Who said, \\wj ‘Rise’\\wj*?”\n\\v 5 Then he said, \\wj “Come.”\\wj*');
  assert.deepEqual(frasesDeVerso(v.get('1.1')), [0, 2, 2, 0]);
  assert.equal(frasesDeVerso(v.get('1.2')), null, 'habla todo el versiculo');
  assert.deepEqual(frasesDeVerso(v.get('1.3')), [1, 0, 1, 0]);
  assert.deepEqual(frasesDeVerso(v.get('1.4')), [0, 1, -1, 1], 'otro lo cita');
  assert.deepEqual(frasesDeVerso(v.get('1.5')), [0, 1, -1, 0]);
  for (const caps of Object.values(FRASES_WEB)) for (const vs of Object.values(caps)) for (const f of Object.values(vs)) {
    assert.ok(Array.isArray(f) && f.length === 4 && f.every(Number.isInteger) && f[0] >= 0 && f[1] >= 0 && f[2] >= -1 && (f[3] === 0 || f[3] === 1), JSON.stringify(f));
  }
});
await ok('RV1909: en ningun versiculo cambia el texto, solo se parte', () => {
  const libros = JSON.parse(fs.readFileSync(path.join(raiz, 'public', 'biblia', 'rv1909', 'indice.json'), 'utf8')).libros;
  for (const [l, porCap] of Object.entries(JESUS)) {
    const lib = libros.find((x) => x.usfm === l);
    const caps = sitio('rv1909', `${String(lib.n).padStart(2, '0')}-${l}.json`);
    for (const [c, lista] of Object.entries(porCap)) for (const t of lista.split(',')) {
      const [a, b = a] = t.split('-').map(Number);
      for (let v = a; v <= b; v++) {
        const tx = caps[c - 1] && caps[c - 1][v - 1];
        if (!tx) continue;
        const r = tramosDeJesus(tx, { version: 'rv1909', libro: l, cap: Number(c), v });
        if (r) assert.equal(juntar(r), tx, `${l} ${c}:${v}`);
      }
    }
  }
});
await ok('RV1909: Lucas 17:36 en rojo; un capitulo que las versiones numeran distinto, nada; sin texto, nada', () => {
  const lc = sitio('rv1909', '42-LUK.json');
  assert.ok(lc[16][35], 'la RV trae Lucas 17:36');
  assert.deepEqual(rojos(tramosDeJesus(lc[16][35], { version: 'rv1909', libro: 'LUK', cap: 17, v: 36 })), [lc[16][35]]);
  assert.equal(tramosDeJesus('Texto', { version: 'rv1909', libro: 'ACT', cap: 19, v: 1 }), null);
  assert.equal(tramosDeJesus('', { version: 'web', libro: 'JHN', cap: 3, v: 16 }), null);
  assert.equal(tramosDeJesus('Texto', { version: 'otra', libro: 'JHN', cap: 3, v: 16 }), null);
  assert.equal(tramosDeJesus('Texto', { version: 'web', libro: '__proto__', cap: 3, v: 16 }), null);
});
await ok('el pasaje de una nota trae sus trozos en rojo (la hoja del lector y /nota/ los pintan)', async () => {
  const fetch = async (url) => {
    const m = /biblia\/(rv1909|web)\/(.+\.json)$/.exec(String(url));
    const cuerpo = fs.readFileSync(path.join(raiz, 'public', 'biblia', m[1], m[2]), 'utf8');
    return new Response(cuerpo, { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const p = await pasajeDeNota({ k: 'c', r: 'JHN.3.9-10' }, 'es', { base: '/', fetch });
  assert.equal(p.estado, 'ok');
  assert.equal(p.versos[0].jesus, null);
  assert.deepEqual(rojos(p.versos[1].jesus), ['¿Tú eres el maestro de Israel, y no sabes esto?']);
});

console.log('BES y ONBV: las palabras de Jesus');
const bes = sitio('bes', '43-JHN.json'), onbv = sitio('onbv', '43-JHN.json');
const de = (version, libro, cap, v, hasta) => {
  const l = LIBROS.find((x) => x.usfm === libro);
  const tx = sitio(version, String(l.n).padStart(2, '0') + '-' + libro + '.json')[cap - 1][v - 1];
  return { tx, t: tramosDeJesus(tx, { version, libro, cap, v, ...(hasta ? { hasta } : {}) }) };
};
await ok('BES (sin marcas \\wj): Juan 3:16 entero; Juan 3:10 desde despues de «le respondió:»; Juan 3:9 (Nicodemo) nada', () => {
  assert.deepEqual(tramosDeJesus(bes[2][15], { version: 'bes', libro: 'JHN', cap: 3, v: 16 }), [{ t: bes[2][15], rojo: true }]);
  const t = tramosDeJesus(bes[2][9], { version: 'bes', libro: 'JHN', cap: 3, v: 10 });
  assert.equal(juntar(t), bes[2][9]);
  assert.equal(t[0].t, 'Jesús le respondió:');
  assert.deepEqual(rojos(t), ['¿Tú eres maestro de Israel, y no sabes estas cosas?']);
  assert.equal(tramosDeJesus(bes[2][8], { version: 'bes', libro: 'JHN', cap: 3, v: 9 }), null);
});
await ok('ONBV (con \\wj propio): Juan 3:16 entero con su «»»; Juan 3:10 desde la raya del dialogo; Juan 3:9 nada', () => {
  assert.deepEqual(tramosDeJesus(onbv[2][15], { version: 'onbv', libro: 'JHN', cap: 3, v: 16 }), [{ t: onbv[2][15], rojo: true }]);
  assert.ok(onbv[2][15].startsWith('»Dios amó tanto'));
  const t = tramosDeJesus(onbv[2][9], { version: 'onbv', libro: 'JHN', cap: 3, v: 10 });
  assert.equal(juntar(t), onbv[2][9]);
  assert.equal(t[0].t, 'Jesús le respondió una vez más:');
  assert.deepEqual(rojos(t), ['―Tú eres maestro de Israel, ¿y no sabes estas cosas?']);
  assert.equal(tramosDeJesus(onbv[2][8], { version: 'onbv', libro: 'JHN', cap: 3, v: 9 }), null);
});
await ok('ONBV: PALABRAS_ONBV solo trae versiculos de la lista de Jesus, con tramos que caen dentro del texto', () => {
  let n = 0;
  for (const [l, porCap] of Object.entries(PALABRAS_ONBV)) {
    const lib = LIBROS.find((x) => x.usfm === l);
    assert.ok(lib, l);
    const caps = sitio('onbv', String(lib.n).padStart(2, '0') + '-' + l + '.json');
    for (const [c, vs] of Object.entries(porCap)) for (const [v, t] of Object.entries(vs)) {
      n++;
      assert.match(t, /^(0|\d+(-\d*)?(,\d+(-\d*)?)*)$/, l + ' ' + c + ':' + v);
      const texto = caps[c - 1][v - 1], palabras = texto.split(' ').length;
      assert.ok(texto, l + ' ' + c + ':' + v + ' tiene texto');
      if (t !== '0') for (const x of t.split(',')) { const [a, b] = x.split('-'); assert.ok(Number(a) <= palabras && (b === undefined || b === '' || Number(b) <= palabras), l + ' ' + c + ':' + v + ' ' + t); }
    }
  }
  assert.ok(n > 500 && n < 800, String(n));
});
await ok('ONBV: donde la ONBV no marca a Jesus, aunque la lista del sitio si (Mateo 9:30, Juan 6:42), nada; donde solo ella marca (Hebreos 10:5), nada', () => {
  assert.ok(esDeJesus('MAT', 9, 30));
  assert.equal(de('onbv', 'MAT', 9, 30).t, null);
  assert.equal(de('onbv', 'JHN', 6, 42).t, null);
  assert.ok(!esDeJesus('HEB', 10, 5));
  assert.equal(de('onbv', 'HEB', 10, 5).t, null);
});
await ok('ONBV y BES: un capitulo que numeran distinto de la WEB (Romanos 14, 3 Juan 1), nada', () => {
  for (const v of ['bes', 'onbv']) {
    assert.equal(tramosDeJesus('Texto', { version: v, libro: 'ROM', cap: 14, v: 1 }), null);
    assert.equal(tramosDeJesus('Texto', { version: v, libro: 'JHN', cap: 3, v: 99 }), null);
  }
});
await ok('ONBV: un versiculo unido (hasta) mira todos sus numeros; sin hasta, solo el primero (Mateo 26:20-21, Juan 4:7-8)', () => {
  const mt = de('onbv', 'MAT', 26, 20);
  assert.ok(!esDeJesus('MAT', 26, 20) && esDeJesus('MAT', 26, 21));
  assert.equal(tramosDeJesus(mt.tx, { version: 'onbv', libro: 'MAT', cap: 26, v: 20 }), null, 'sin hasta, el 20 no es de Jesus');
  const con = tramosDeJesus(mt.tx, { version: 'onbv', libro: 'MAT', cap: 26, v: 20, hasta: 21 });
  assert.equal(juntar(con), mt.tx);
  assert.ok(con.some((x) => x.rojo) && !con[0].rojo, 'habla a medias: el narrador va sin rojo');
  assert.equal(palabrasOnbv('MAT', 26, 20), '9-');
  const jn = de('onbv', 'JHN', 4, 7);
  assert.ok(esDeJesus('JHN', 4, 7) && !esDeJesus('JHN', 4, 8));
  const x = tramosDeJesus(jn.tx, { version: 'onbv', libro: 'JHN', cap: 4, v: 7 });
  assert.equal(juntar(x), jn.tx);
  assert.deepEqual(tramosDeJesus(jn.tx, { version: 'onbv', libro: 'JHN', cap: 4, v: 7, hasta: 8 }), x, 'con hasta, igual: ya era suyo');
  /* un hasta raro no se sigue */
  assert.equal(tramosDeJesus(mt.tx, { version: 'onbv', libro: 'MAT', cap: 26, v: 20, hasta: 9999 }), null);
  assert.equal(tramosDeJesus(mt.tx, { version: 'onbv', libro: 'MAT', cap: 26, v: 20, hasta: 'x' }), null);
});
await ok('BES: Juan 16:18 (la cita va dentro de la pregunta de los discipulos) no se pinta; la RV1909 si, porque trae su dos puntos', () => {
  assert.equal(de('bes', 'JHN', 16, 18).t, null);
  assert.deepEqual(rojos(de('rv1909', 'JHN', 16, 18).t), ['Un poquito?']);
  assert.deepEqual(rojos(de('bes', 'JHN', 9, 11).t), ['Ve al estanque de Siloé y lávate.']);
});
await ok('porFrases reconoce «:—», «: ―», «: «» y «: “»; el cierre de la comilla va en rojo', () => {
  const o = { idioma: 'es', libro: 'MAT', cap: 8, v: 3 };
  const pinta = (t) => rojos(tramosDeTexto(t, o));
  assert.deepEqual(pinta('Jesús extendió la mano y lo tocó, diciendo:—Quiero. Sé limpio. Al instante su lepra desapareció.'), ['—Quiero. Sé limpio.']);
  assert.deepEqual(pinta('Jesús extendió la mano y lo tocó, diciendo: ―Quiero. Sé limpio. Al instante su lepra desapareció.'), ['―Quiero. Sé limpio.']);
  assert.deepEqual(pinta('Jesús extendió la mano y lo tocó, diciendo: «Quiero. Sé limpio». Al instante su lepra desapareció.'), ['«Quiero. Sé limpio».']);
  assert.deepEqual(pinta('Jesús extendió la mano y lo tocó, diciendo: “Quiero. Sé limpio”. Al instante su lepra desapareció.'), ['“Quiero. Sé limpio”.']);
  /* sin nada que lo anuncie, nada */
  assert.equal(tramosDeTexto('Jesús extendió la mano y lo tocó, diciendo quiero. Sé limpio. Al instante su lepra desapareció.', o), null);
});
await ok('el lector de USFM con titulos: quita titulos de seccion y \\d, junta los parrafos, y acepta versiculos unidos (\\v 3-5)', () => {
  const v = versosDeUsfm('\\c 3\n\\s1 Un titulo\n\\p\n\\v 1 Hola.\n\\p\n\\wj ―Dice Jesus.\\wj*\n\\v 2-3 \\wj Todo suyo.\\wj*\n\\r (Mt 1:1)\n\\v 4 Fin. \\f + \\fr 3:4 \\ft nota\\f*\n', { titulos: true });
  assert.equal(v.get('3.1').plano, 'Hola. ―Dice Jesus.');
  assert.deepEqual(v.get('3.1').rojas, [2, 3]);
  assert.equal(v.get('3.2').plano, 'Todo suyo.');
  assert.equal(v.get('3.2').hasta, 3);
  assert.equal(v.get('3.2').rojas.length, v.get('3.2').n);
  assert.equal(v.get('3.4').plano, 'Fin.');
  assert.equal(v.get('3.4').hasta, undefined);
  assert.equal(v.size, 3);
  /* sin la opcion, el lector de la WEB sigue igual: un «3-5» no es un numero */
  assert.throws(() => versosDeUsfm('\\c 3\n\\v 2-3 a'), /sin numero/);
  assert.throws(() => versosDeUsfm('\\c 3\n\\v 5-3 a', { titulos: true }), /raros/);
  assert.throws(() => versosDeUsfm('\\c 3\n\\v 5-999 a', { titulos: true }), /raros/);
});
await ok('BES y ONBV: en ningun versiculo cambia el texto, solo se parte; y lo rojo nunca es una palabra a medias', () => {
  for (const version of ['bes', 'onbv']) {
    let pintados = 0;
    for (const [l, porCap] of Object.entries(JESUS)) {
      const lib = LIBROS.find((x) => x.usfm === l);
      const caps = sitio(version, String(lib.n).padStart(2, '0') + '-' + l + '.json');
      for (const [c, lista] of Object.entries(porCap)) for (const t of lista.split(',')) {
        const [a, b = a] = t.split('-').map(Number);
        for (let v = a; v <= b; v++) {
          const tx = caps[c - 1] && caps[c - 1][v - 1];
          if (!tx) continue;
          const r = tramosDeJesus(tx, { version, libro: l, cap: Number(c), v });
          if (!r) continue;
          assert.equal(juntar(r), tx, version + ' ' + l + ' ' + c + ':' + v);
          if (r.some((x) => x.rojo)) pintados++;
          let pos = 0;
          for (const x of r) { pos += x.t.length; if (x.rojo && pos < tx.length) assert.match(tx[pos], /[\s]|[^\p{L}\p{N}]/u, version + ' ' + l + ' ' + c + ':' + v + ' corta una palabra'); }
        }
      }
    }
    assert.ok(pintados > 1700, version + ': ' + pintados);
  }
});

console.log('el «Pasaje bíblico» del Taller');
const { rojoDePasaje } = await cargar('src/scripts/biblia/rojo.js');
const { deCanonica } = await cargar('src/scripts/biblia/referencias.js');
const { piezaDePasaje } = await cargar('src/scripts/contenido/taller/tipos/pasaje.js');
const { tonosDe, contraste, VARIABLES_HOJA } = await cargar('src/scripts/contenido/taller/colores.js');
const rvJn = (v) => textoParaLeer(rv[2][v - 1], { version: 'rv1909', libro: 'JHN', cap: 3, v });
await ok('un versiculo: el texto entero es ese versiculo', () => {
  assert.deepEqual(rojoDePasaje('Porque de tal manera amó Dios al mundo…', deCanonica('JHN.3.16'), 'es'), [{ t: 'Porque de tal manera amó Dios al mundo…', rojo: true }]);
  assert.deepEqual(rojos(rojoDePasaje(rvJn(10), deCanonica('JHN.3.10'), 'es')), ['¿Tú eres el maestro de Israel, y no sabes esto?']);
  assert.equal(rojoDePasaje('Respondió Nicodemo…', deCanonica('JHN.3.9'), 'es'), null);
});
await ok('en ingles empieza en la comilla (va en rojo) y la de cierre va con el', () => {
  const t = rojoDePasaje(web[2][9], deCanonica('JHN.3.10'), 'en');
  assert.equal(juntar(t), web[2][9]);
  assert.equal(t[0].t, 'Jesus answered him, ');
  assert.ok(t[1].rojo && t[1].t.startsWith('“Are you'));
  const lc = sitio('web', '42-LUK.json')[16][13];
  assert.deepEqual(rojos(rojoDePasaje(lc, deCanonica('LUK.17.14'), 'en')), ['“Go and show yourselves to the priests.”']);
});
await ok('en ingles con comillas rectas, la que cierra lo que dijo otro no abre lo de Jesus (Mateo 17:25)', () => {
  const curvas = sitio('web', '40-MAT.json')[16][24], rectas = curvas.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  const c = rojos(rojoDePasaje(curvas, deCanonica('MAT.17.25'), 'en'));
  const r = rojoDePasaje(rectas, deCanonica('MAT.17.25'), 'en');
  assert.equal(c.length, 1);
  assert.ok(c[0].startsWith('“What do you think'), c[0]);
  assert.ok(r === null || (rojos(r).length === 1 && rojos(r)[0].startsWith('"What do you think')), JSON.stringify(r));
  assert.ok(!(r ? rojos(r).join('') : '').includes('When he came into the house'), 'el narrador no va en rojo');
});
await ok('tantos renglones como versiculos: el renglon i es el versiculo i', () => {
  const texto = `${rvJn(9)}\n${rvJn(10)}`;
  const t = rojoDePasaje(texto, deCanonica('JHN.3.9-10'), 'es');
  assert.equal(juntar(t), texto);
  assert.deepEqual(rojos(t), ['¿Tú eres el maestro de Israel, y no sabes esto?']);
  assert.ok(!rojos(t).join('').includes('Nicodemo'));
});
await ok('si los renglones no cuadran: rojo solo si Jesus dice entero cada versiculo', () => {
  assert.deepEqual(rojoDePasaje('Bienaventurados los pobres… Bienaventurados los que lloran…', deCanonica('MAT.5.3-4'), 'es'), [{ t: 'Bienaventurados los pobres… Bienaventurados los que lloran…', rojo: true }]);
  assert.equal(rojoDePasaje('Respondió Nicodemo… Respondió Jesús…', deCanonica('JHN.3.9-10'), 'es'), null);
  assert.equal(rojoDePasaje('', deCanonica('JHN.3.16'), 'es'), null);
  assert.equal(rojoDePasaje('Texto', null, 'es'), null);
  assert.equal(rojoDePasaje('Texto', deCanonica('PSA.119'), 'es'), null, 'un salmo entero: nada de Jesus');
});
await ok('el bloque: el rojo va en su trozo, la referencia sigue igual, el hebreo nunca, y sin cita nada cambia', () => {
  const p = piezaDePasaje({ texto: rvJn(10), referencia: 'Juan 3:10' }, null, 'es');
  const q = p.hijos[0];
  assert.equal(q.tag, 'blockquote');
  assert.deepEqual(q.hijos.map((h) => h.tag || 'texto'), ['texto', 'span']);
  assert.equal(q.hijos[1].clase, 'pasaje__jesus');
  assert.equal(q.hijos[1].hijos[0].texto, ' ¿Tú eres el maestro de Israel, y no sabes esto?');
  assert.equal(p.hijos[1].hijos[0].texto, 'Juan 3:10');
  assert.deepEqual(piezaDePasaje({ texto: 'En el principio', referencia: 'Génesis 1:1' }).hijos[0].hijos, [{ texto: 'En el principio' }]);
  const heb = piezaDePasaje({ texto: 'בְּרֵאשִׁית בָּרָא', referencia: 'Juan 3:16' });
  assert.deepEqual(heb.hijos[0].hijos, [{ texto: 'בְּרֵאשִׁית בָּרָא' }]);
  /* Al sacar el libro manda el idioma de la hoja */
  const en = piezaDePasaje({ texto: web[2][15], referencia: 'John 3:16' }, { idioma: 'en' });
  assert.equal(en.hijos[0].hijos[0].clase, 'pasaje__jesus');
});
await ok('el rojo de cada papel se lee, y si ninguno se lee, la tinta', () => {
  for (const papel of ['#ffffff', '#fbf6e9', '#111111', '#1f2a44', '#1e3a34', '#7a1f2b', '#2f7bff', '#b8860b']) {
    const t = tonosDe(papel);
    assert.ok(contraste(t.jesus, t.papel) >= 4.5 || t.jesus === t.tinta, papel);
  }
  assert.equal(tonosDe('#ffffff').jesus, '#a82a1e');
  assert.equal(tonosDe('#111111').jesus, '#ff9c8f');
  assert.ok(VARIABLES_HOJA.includes('--hoja-rojo') && Object.isFrozen(VARIABLES_HOJA));
});

console.log('marcadas a mano en el Taller (nodos/voces.js)');
const { limpiarMarcas } = await cargar('src/scripts/contenido/taller/marcas.js');
const { aNodos } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
const { capturarEstilo, marcasPintadas } = await cargar('src/scripts/contenido/taller/estiloCopiado.js');
const { cssLibro: cssDelLibro } = await cargar('src/scripts/contenido/taller/hoja.js');
await ok('se guarda solo { type: jesus }, sin atributos', () => {
  assert.deepEqual(limpiarMarcas([{ type: 'jesus', attrs: { color: 'red', onclick: 'x' } }]), [{ type: 'jesus' }]);
});
await ok('en el libro: un <span class="jesus"> por DENTRO de un color puesto a mano y de la negrita', () => {
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'Dijo: ' },
    { type: 'text', text: 'Yo soy', marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#2f7bff' } }, { type: 'jesus' }] }
  ] }] };
  const p = aNodos(doc, 'pdf')[0];
  assert.deepEqual(p.hijos[0], { texto: 'Dijo: ' });
  let n = p.hijos[1];
  while (n.clase !== 'jesus') { assert.equal(n.hijos.length, 1); n = n.hijos[0]; }
  assert.equal(n.tag, 'span');
  assert.deepEqual(n.hijos, [{ texto: 'Yo soy' }], 'el rojo va pegado a las letras');
});
await ok('un libro sin la marca no lleva ningun rojo', () => {
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hola', marks: [{ type: 'bold' }] }] }] };
  assert.ok(!JSON.stringify(aNodos(doc, 'pdf')).includes('jesus'));
});
await ok('«Copiar estilo» ni copia ni borra el rojo', () => {
  const estilo = capturarEstilo([{ type: 'jesus' }, { type: 'italic' }], { type: 'paragraph' });
  assert.deepEqual(estilo.marcas, [{ type: 'italic' }]);
  assert.deepEqual(marcasPintadas([{ type: 'jesus' }, { type: 'bold' }], estilo), [{ type: 'jesus' }, { type: 'italic' }]);
});
await ok('la mesa y la hoja que se imprime pintan .jesus con el rojo del papel', () => {
  assert.ok(cssDelLibro().includes('.libro .jesus { color: var(--hoja-rojo'));
});
console.log('el color de las palabras de Jesus, por libro');
const C = await cargar('src/scripts/contenido/taller/colores.js');
const { VOCES_A_MANO } = await cargar('src/scripts/contenido/taller/voces.js');
const { ConfigPagina } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { Obra } = await cargar('src/scripts/contenido/taller/Obra.js');
const { aHoja } = await cargar('src/scripts/contenido/taller/hoja.js');
await ok('sin color elegido, todo da exactamente lo de antes', () => {
  for (const papel of C.MUESTRAS) assert.deepEqual(C.tonosDe(papel), C.tonosDe(papel, {}), papel);
  assert.equal(C.tonosDe('#ffffff').jesus, '#a82a1e');
  assert.equal(C.tonosDe('#111111').jesus, '#ff9c8f');
  assert.equal(C.tonosDe('#ffffff', { jesus: 'no es un color' }).jesus, '#a82a1e', 'un color raro no cuenta');
});
await ok('cualquier color: se lee en cada papel (o queda la tinta) y conserva su tono', () => {
  const tono = (hex) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, M = Math.max(r, g, b), m = Math.min(r, g, b); if (M === m) return null; const h = M === r ? ((g - b) / (M - m)) % 6 : M === g ? (b - r) / (M - m) + 2 : (r - g) / (M - m) + 4; return (h * 60 + 360) % 360; };
  for (const elegido of [...VOCES_A_MANO.find((v) => v.marca === 'jesus').muestras, '#2f7bff', '#1e8a3c', '#b8860b', '#000000', '#ffffff']) {
    for (const papel of C.MUESTRAS) {
      const r = C.tonosDe(papel, { jesus: elegido });
      assert.ok(C.contraste(r.jesus, r.papel) >= 4.5 || r.jesus === r.tinta, `${elegido} sobre ${papel}: ${r.jesus}`);
      const a = tono(elegido), b = tono(r.jesus);
      if (a !== null && b !== null && r.jesus !== r.tinta) assert.ok(Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < 8, `${elegido} → ${r.jesus} cambio de tono`);
    }
  }
  assert.equal(C.legibleSobre('#c0392b', '#ffffff'), '#c0392b', 'si ya se lee, no se toca');
  assert.ok(C.seAclaraEn('#c0392b', ['#ffffff', '#111111']) && !C.seAclaraEn('#c0392b', ['#ffffff']) && !C.seAclaraEn('', ['#111111']));
  assert.ok(C.casiComoLaTinta('#1a1a1a', '#ffffff') && !C.casiComoLaTinta('#c0392b', '#ffffff'));
});
await ok('se guarda solo si se elige, y limpio', () => {
  assert.ok(!('jesus' in new ConfigPagina({}).aDatos()), 'sin color no se escribe nada');
  assert.deepEqual(new ConfigPagina({ jesus: { color: '#2F7BFF', otra: 1 } }).aDatos().jesus, { color: '#2f7bff' });
  assert.ok(!('jesus' in new ConfigPagina({ jesus: { color: 'red;}' } }).aDatos()));
  const ida = new ConfigPagina({ jesus: { color: '#8b1e3f' } });
  assert.equal(new ConfigPagina(ida.aDatos()).jesus.color, '#8b1e3f', 'ida y vuelta');
  assert.equal(new ConfigPagina(ida).jesus.color, '#8b1e3f', 'desde otra configuracion');
});
await ok('la hoja que se imprime lleva el color ajustado al libro, a cada capitulo y a cada pagina de diseño', () => {
  const cap = (id, papel, bloques) => ({ id, titulo: id, contenido: { ...(papel ? { papel } : {}), doc: { type: 'doc', content: bloques } } });
  const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t, marks: [{ type: 'jesus' }] }] });
  const libre = { type: 'paginaLibre', attrs: { papel: '#1f2a44', objetos: [] } };
  const caps = [cap('a', '', [p('Uno')]), cap('b', '#111111', [p('Dos'), libre])];
  const antes = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), caps, { libres: [[1]] }).css;
  const h = aHoja(new Obra({ titulo: 'L', pagina: { jesus: { color: '#1a4f8a' } } }).aDatos(), caps, { libres: [[1]] }).css;
  const rojos = (css) => [...css.matchAll(/--hoja-rojo: (#[0-9a-f]{6});/g)].map((m) => m[1]);
  assert.ok(rojos(antes).every((x) => x === '#a82a1e' || x === '#ff9c8f'), rojos(antes).join());
  assert.ok(rojos(h).length >= 3, rojos(h).join());
  assert.ok(rojos(h).includes('#1a4f8a'), 'sobre el papel blanco va tal cual');
  const negro = C.legibleSobre('#1a4f8a', '#111111'), azul = C.legibleSobre('#1a4f8a', '#1f2a44');
  assert.ok(negro !== '#1a4f8a' && azul !== '#1a4f8a' && rojos(h).includes(negro) && rojos(h).includes(azul), 'en los oscuros, aclarado');
  assert.notEqual(C.legibleSobre('#2f7bff', '#ffffff'), '#2f7bff', 'un azul que no se lee en blanco se oscurece');
  assert.equal(antes.replace(/--hoja-rojo: #[0-9a-f]{6};/g, ''), h.replace(/--hoja-rojo: #[0-9a-f]{6};/g, ''), 'lo demas no cambia');
});
await ok('lo marcado a mano: la cita encima, o la mas cercana del parrafo, lo dice en su enlace (`j`); el libro y el PDF, igual', async () => {
  const NL = await cargar('src/scripts/contenido/taller/notasLibro.js'), N = await cargar('src/scripts/lector/notaEnPdf.js'), IL = await cargar('src/scripts/lector/indiceLector.js');
  const { aNodos } = await cargar('src/scripts/contenido/taller/TextoLibro.js');
  const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks } : {}) });
  const J = { type: 'jesus' }, B = { type: 'bold' }, c = (r) => ({ type: 'citaBiblica', attrs: { r } });
  const p = (...content) => ({ type: 'paragraph', content });
  const enlaces = (n, s = []) => { if (Array.isArray(n)) n.forEach((x) => enlaces(x, s)); else if (n && typeof n === 'object') { if (n.attrs && n.attrs.href) s.push(n.attrs.href); enlaces(n.hijos, s); } return s; };
  const de = (...content) => {
    const doc = { type: 'doc', content }, hrefs = enlaces(aNodos({ doc }, 'pdf', { idioma: 'es' }));
    assert.deepEqual([...NL.hrefsDeNotas([{ doc }], 'es')].sort(), [...new Set(hrefs)].sort(), 'la cuenta del libro y el PDF, el mismo enlace');
    return hrefs.map((h) => { const n = N.notaDeEnlace(h); return n.r + (n.j ? '+' : ''); });
  };
  assert.deepEqual(de(p(t('«El Espíritu está sobre mí»', J), t(' ('), t('Isaías 61:1', c('ISA.61.1')), t(')'))), ['ISA.61.1+'], 'la que sigue');
  assert.deepEqual(de(p(t('Isaías 61:1', c('ISA.61.1')), t(': '), t('El Espíritu está sobre mí', J))), ['ISA.61.1+'], 'la de antes');
  assert.deepEqual(de(p(t('Salmo 1:1', c('PSA.1.1')), t(' y '), t('Escrito está', J), t(' '), t('Isaías 61:1', c('ISA.61.1')))), ['PSA.1.1', 'ISA.61.1+'], 'solo la mas cercana');
  assert.deepEqual(de(p(t('Isaías ', c('ISA.61.1'), J), t('61:1', c('ISA.61.1'), B), t(' y '), t('Salmo 1:1', c('PSA.1.1')))), ['ISA.61.1+', 'ISA.61.1+', 'PSA.1.1'], 'encima: solo esa, y entera aunque este partida');
  assert.deepEqual(de(p(t('Escrito está', J)), p(t('Isaías 61:1', c('ISA.61.1')))), ['ISA.61.1'], 'otro parrafo no cuenta');
  assert.deepEqual(de(p(t('Escrito está', J), t('x'.repeat(NL.VOZ_CERCA + 1)), t('Isaías 61:1', c('ISA.61.1')))), ['ISA.61.1'], 'lejos no cuenta');
  assert.deepEqual(de(p(t('Isaías 61:1', c('ISA.61.1')), t(' sin rojo'))), ['ISA.61.1']);
  assert.deepEqual(de(p(t('Escrito está', J), t(' mala ', c('ZZZ.1.1')), t('Isaías 61:1', c('ISA.61.1')))), ['ISA.61.1+'], 'una cita mala no le quita el sitio a la buena');
  /* El lector: basta con que una de sus veces lo diga; un valor raro no pasa; una nota sin `j` da el enlace de siempre */
  const nota = (j) => N.enlaceDeNota({ v: 1, k: 'c', r: 'ISA.61.1', ...(j === undefined ? {} : { j }) });
  const citas = IL.citasDe([{ links: [{ href: nota() }] }, { links: [{ href: nota(1) }] }]);
  assert.deepEqual([citas.length, citas[0].mano, IL.filtrarCitas(citas, { q: 'j' }).length, IL.filtrosDeCitas(citas).voces.j], [1, 'j', 1, 1]);
  for (const x of [0, '1', true, {}]) assert.equal(nota(x), nota());
  assert.ok(!('j' in N.limpiarNota({ v: 1, k: 'd', t: 'Ahavá', j: 1 })), 'una definicion no lo lleva');
});
await ok('en el editor la marca va de ultima: por dentro de las demas (prioridad 90 en nodos/voces.js)', async () => {
  const sk = await import('@tiptap/starter-kit'), ts = await import('@tiptap/extension-text-style');
  const sub = await import('@tiptap/extension-subscript'), sup = await import('@tiptap/extension-superscript');
  const { getSchema } = await import('@tiptap/core');
  const { MarcasDeVoz } = await cargar('src/scripts/portal/panel/dev/taller/nodos/voces.js');
  const { Definicion, CitaBiblica } = await cargar('src/scripts/portal/panel/dev/taller/nodos/notas.js').catch(() => ({}));
  const otras = [Definicion, CitaBiblica].filter(Boolean);
  const s = getSchema([(sk.StarterKit || sk.default).configure({ code: false, codeBlock: false }), ts.TextStyle, ts.Color,
    sup.Superscript || sup.default, sub.Subscript || sub.default, ...otras, ...MarcasDeVoz]);
  const marcas = Object.keys(s.marks);
  assert.deepEqual(marcas.slice(-3), ['dios', 'jesus', 'espiritu'], marcas.join(', '));
  const [d, j, e] = marcas.slice(-3).map((k) => s.marks[k]);
  assert.ok(d.excludes(j) && j.excludes(e) && e.excludes(d) && !d.excludes(s.marks.bold) && !s.marks.bold.excludes(d), 'un trozo lo dice uno solo; la negrita no estorba');
});

console.log(`\n${bien} bien, ${mal} mal`);
if (mal) process.exit(1);
