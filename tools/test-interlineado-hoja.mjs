/* EL INTERLINEADO EN LA HOJA (etapas 5 y 6 del plan del Taller de 2026-12-05), sin navegador:
     node tools/test-interlineado-hoja.mjs
   Lo que pide cambios en hoja.js y tipos/objetos.js (interlineado-hunks.md): el CSS del libro (cssLibro) con los renglones por tipo, el estilo
   de cada parrafo, titulo y cuadro de texto en la hoja de impresion, y las listas de lo permitido. Lo demas esta en tools/test-interlineado.mjs.
   La regla de oro: un libro sin renglones pedidos produce el MISMO css de siempre, letra por letra. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aHoja, cssLibro, ESTILOS_HOJA } from '../src/scripts/contenido/taller/hoja.js';
import { cadenaDeRenglones, cssRenglones, RENGLON_BASE, TIPOS_RENGLON } from '../src/scripts/contenido/taller/Renglones.js';
import { estiloSeguro } from '../src/scripts/contenido/taller/armar.js';
import { OBJETOS, limpiarObjetos } from '../src/scripts/contenido/taller/tipos/objetos.js';
import { Obra } from '../src/scripts/contenido/taller/Obra.js';
import { ConfigPagina } from '../src/scripts/contenido/taller/ConfigPagina.js';
import { cssResalteDeLibro } from '../src/scripts/contenido/taller/notasLibro.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; } catch (e) { mal++; console.log(`  FALLA  ${nombre}\n         ${e.message}`); }
}
const todos = (n, f, l = []) => { if (n && typeof n === 'object') { if (f(n)) l.push(n); (n.hijos || []).forEach((h) => todos(h, f, l)); } return l; };
const capi = (id, titulo, ...bloques) => ({ id, titulo, contenido: { doc: { type: 'doc', content: bloques } } });
const parrafo = (t, attrs) => ({ type: 'paragraph', ...(attrs ? { attrs } : {}), content: [{ type: 'text', text: t }] });

console.log('el CSS del libro: igual que siempre si no se pidio nada');
/* LO QUE DABA origin/main 4e55f72 (3395758 MAS EL RESALTADO DE LAS NOTAS, etapa 7, 2026-12-06) MAS LAS TABLAS (etapas 8 y 9, 2026-12-07): el SHA1 del css del libro, el de la hoja de impresion y el del arbol
   de la hoja, para las cinco configuraciones de abajo y este capitulo. Un libro de antes tiene que seguir dando EXACTAMENTE esto. Lo unico que cambio
   respecto a 1e5c5ab, a proposito, es el bloque que agrega el resaltado al final del css y, nuevo, el de las tablas (`.libro .tabla…`, antes de las letras) y, nuevo, el de las tablas (`.libro .tabla…`, antes de las letras) (las citas por omision van en «Resaltador» amarillo; el arbol,
   que no trae ninguna nota, no cambio). ARRASTRAR Y AJUSTAR LAS TABLAS (etapa 5, 2026-12-07): se agrego una regla al css de las tablas (`.libro .tabla--centro`, una tabla angosta
   al centro) y por eso cambian el css de la mesa y el de la hoja de impresion; el arbol de la hoja no cambia. Los SHA1 son de origin/main 8503a63 con esos cambios.
   EL BOTON DE UNA CELDA VA A DONDE SE LE MANDA (2026-12-08): la regla `.libro .tabla .boton` pasa de `margin: .3em 0` a margin-top y margin-bottom; cambian el css de la mesa y el de la hoja de impresion, el arbol no. Los SHA1 son de origin/main 1fcd418 con ese cambio.
   EL BOTON SIGUE A SU CELDA (2026-12-08): la celda centrada o a la derecha lleva una clase (`tb-al-centro`, `tb-al-derecha`) y seis reglas nuevas al final del css de las tablas mueven al boton SIN lugar propio; cambian el css de la mesa y el de la hoja de impresion, el arbol no (ningun libro de aqui tiene una tabla).
   Si otra etapa cambia el css a proposito, se vuelven a sacar de origin/main con el cambio y se actualiza aqui. */
const SNAPSHOT = [["15731bf16e65661b253ac8e0cf65e92f76124bd0","f9971adf2ffd5e887f3039a630ea1427e4ab1ae4","db2263a9319d54b1c33c758d4dc73bdad8ead589"],["19d89aeea8f8a7f96959c7c45706184dfb38dc16","38097fea94e435bfc337bc6d5c2d2e680b621f92","db2263a9319d54b1c33c758d4dc73bdad8ead589"],["ad997d8e6a81353147cb00778507ec714c5eb268","da6df3cfce44caac8b8d20b357739e6bbb8b20d5","db2263a9319d54b1c33c758d4dc73bdad8ead589"],["15731bf16e65661b253ac8e0cf65e92f76124bd0","73775a14ec1705812ea265f6bb070efd621a9bef","a3bd05f5e5ed52aba073958ba6f2d74aad8a7c6e"],["15731bf16e65661b253ac8e0cf65e92f76124bd0","84969e4a5b78ad8d3633fdd5dababaf635cbccdf","a4ae69c4588c86ac973334cea739f76a9aa0ad56"]];
const CAPITULO = [{ id: 'a', titulo: 'Uno', contenido: { doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'T' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'Hola mundo' }] }, { type: 'paginaLibre', attrs: { objetos: [{ id: 'o-aaaaaaaa', tipo: 'texto', texto: 'x', x: 10, y: 10, w: 50, h: 10 }] } }] } } }];
const sha = (t) => createHash('sha1').update(t).digest('hex');
const MUESTRAS = [{}, { cuerpo: { interlinea: 2, tamanoPt: 12 } }, { capital: { estilo: 'sencilla' }, cita: { tamanoPct: 90 } }, { indice: { plantilla: 'linea', ver: true }, papel: '#fdf6e3', imprenta: true }, { cabeza: { ver: true }, notas: { pesos: '7030' } }];
await ok('un libro de antes da lo MISMO que origin/main 3395758 + resaltado: css de la mesa, css de la hoja de impresion y arbol, por SHA1', () => {
  assert.equal(MUESTRAS.length, SNAPSHOT.length);
  MUESTRAS.forEach((m, i) => {
    const h = aHoja(new Obra({ titulo: 'L', pagina: m }).aDatos(), CAPITULO, { libres: [[1, 2]] });
    /* Desde 2026-12-11 la hoja trae el rojo de lo que dice Jesus (su variable --hoja-rojo y la regla .pasaje__jesus, hoja.js).
       Sin esas dos cosas, el CSS tiene que seguir dando EXACTAMENTE lo de antes. */
    const sinRojo = (css) => {
      const x = css.replace(/\n\/\* Lo que dice Jesus \(tipos\/pasaje\.js\)[^\n]*\n\.libro \.pasaje__jesus \{[^}\n]*\}/g, '')
        .replace(/\n\/\* Y las que el autor marca a mano en su texto \(nodos\/voces\.js\)[^\n]*\n\.libro \.jesus \{[^}\n]*\}/g, '')
        /* Desde 2026-12-12, tambien Dios y el Espiritu Santo */
        .replace(/\n\/\* Dios y el Espiritu Santo, tambien a mano[^\n]*(\n\.libro \.(dios|espiritu) \{[^}\n]*\}){2}/g, '')
        .replace(/ --hoja-(rojo|dios|espiritu): #[0-9a-f]{6};/g, '');
      assert.ok(!/hoja-(rojo|dios|espiritu)|jesus/.test(x), 'el rojo se quito entero');
      return x;
    };
    assert.ok(cssLibro(m).includes('.libro .pasaje__jesus { color: var(--hoja-rojo'), 'la regla del rojo esta');
    assert.deepEqual([sha(sinRojo(cssLibro(m))), sha(sinRojo(h.css)), sha(JSON.stringify(h.nodos))], SNAPSHOT[i], `configuracion ${i + 1}`);
  });
});
await ok('sin renglones, cssLibro es el de siempre; con ellos, lo unico que cambia es un bloque al final', () => {
  for (const base of MUESTRAS) {
    const css = cssLibro(base);
    assert.ok(!/--rg-|var\(--rg/.test(css), 'ninguna variable');
    assert.equal(cssLibro({ ...base, renglones: '' }), css);
    assert.equal(cssLibro({ ...base, renglones: '0'.repeat(30) }), css, 'todo en cero tambien');
    assert.equal(cssLibro({ ...base, renglones: 'basura' }), css, 'una cadena mala tampoco');
    const cadena = cadenaDeRenglones({ t1: 1.4, t2: 1.1, cita: 2, pasaje: 1.6, listas: 1.3, cuadros: 2, indice: 1.2, antes: 4, despues: 10 });
    const con = cssLibro({ ...base, renglones: cadena }), extra = cssRenglones(cadena);
    assert.ok(extra.length > 100);
    /* el resaltado de las notas (etapa 7) va al final de todo: los renglones quedan justo antes */
    const fin = cssResalteDeLibro(new ConfigPagina(base).notas);
    assert.ok(con.endsWith(extra + fin), 'el bloque va al final (antes del resaltado)');
    assert.equal(con.slice(0, con.length - extra.length - fin.length) + fin, css, 'lo de antes, intacto');
  }
});
await ok('lo de siempre sigue donde estaba: los renglones de cada tipo, ahora los del libro', () => {
  const css = cssLibro({});
  assert.match(css, /\.libro h1 \{ font-size: 1\.9em; line-height: 1\.2;/);
  assert.match(css, /\.libro h2 \{ font-size: 1\.45em; line-height: 1\.25;/);
  assert.match(css, /\.libro h3 \{ font-size: 1\.2em; line-height: 1\.3;/);
  assert.match(css, /\.libro p \{ margin: 0 0 \.7em;/);
  assert.match(css, /\.libro \.pasaje blockquote \{ margin: 0; font: 2em\/1\.3 /);
  assert.match(css, /\.libro \.pasaje--hebreo blockquote \{ font: 1\.25em\/1\.55 /);
  const h = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), [capi('a', 'Uno', parrafo('Hola'))], { libres: [[1]] });
  assert.match(h.css, /\.obj--texto \{[^}]*line-height: 1\.3; \}/, 'los cuadros de texto: 1,3');
  assert.deepEqual(RENGLON_BASE, { t1: 1.2, t2: 1.25, t3: 1.3, pasaje: 1.3, cuadros: 1.3 });
});
await ok('con renglones pedidos: cada tipo con su regla despues de la de siempre (gana la ultima)', () => {
  const css = cssLibro({ renglones: cadenaDeRenglones({ t1: 1.5, pasaje: 1.5, antes: 6 }) });
  assert.ok(css.indexOf('.libro h1 { line-height: var(--rg-t1); }') > css.indexOf('.libro h1 { font-size: 1.9em;'));
  assert.ok(css.indexOf('.libro .pasaje blockquote { line-height: var(--rg-pasaje); }') > css.indexOf('.libro .pasaje blockquote { margin: 0; font: 2em/1.3'));
  assert.ok(css.indexOf('.libro .pasaje--hebreo blockquote { line-height: calc(var(--rg-pasaje) + .25); }') > css.indexOf('.libro .pasaje--hebreo blockquote { font: 1.25em/1.55'));
  assert.ok(css.indexOf('.libro p { margin-top: 6pt; }') > css.indexOf('.libro p { margin: 0 0 .7em;'));
  assert.match(css, /:root \{ --rg-t1: 1\.5; --rg-pasaje: 1\.5; \}/);
  assert.ok(!/--rg-t2|--rg-cita|--rg-listas|--rg-cuadros|--rg-indice/.test(css), 'solo lo pedido');
});
await ok('la hoja de impresion lleva el mismo bloque (la mesa, «Ver como libro» y el PDF comparten cssLibro)', () => {
  const pagina = { renglones: cadenaDeRenglones({ t1: 1.5, despues: 9, cuadros: 1.8 }) };
  const h = aHoja(new Obra({ titulo: 'L', pagina }).aDatos(), [capi('a', 'Uno', parrafo('Hola'))], { libres: [[1]] });
  assert.ok(h.css.includes(cssLibro(pagina)), 'el css de la hoja contiene el del libro entero');
  assert.match(h.css, /\.libro h1 \{ line-height: var\(--rg-t1\); \}/);
  assert.match(h.css, /\.libro p \{ margin-bottom: 9pt; \}/);
  /* Sin pedir nada, el css de la hoja no lleva ni una variable */
  const sin = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), [capi('a', 'Uno', parrafo('Hola'))], { libres: [[1]] });
  assert.ok(!/--rg-/.test(sin.css));
});

console.log('cada parrafo, titulo y cuadro de texto: su estilo llega a la hoja');
await ok('ESTILOS_HOJA deja pasar line-height, margin-top y margin-bottom, y armar.estiloSeguro los revisa', () => {
  for (const k of ['line-height', 'margin-top', 'margin-bottom']) assert.ok(ESTILOS_HOJA.has(k), k);
  for (const k of ['margin', 'margin-left', 'padding', 'position', 'display']) assert.ok(!ESTILOS_HOJA.has(k), `${k} no entra`);
  assert.equal(estiloSeguro('line-height', '1.5'), true);
  assert.equal(estiloSeguro('margin-top', '12pt'), true);
});
await ok('el arbol de la hoja lleva el estilo de cada bloque, y solo el que se pidio', () => {
  const doc = [parrafo('Uno', { interlinea: 2, antes: 12, despues: 0 }), { type: 'heading', attrs: { level: 2, interlinea: 1.15, despues: 6 }, content: [{ type: 'text', text: 'Dos' }] }, parrafo('Tres')];
  const h = aHoja(new Obra({ titulo: 'L', pagina: {} }).aDatos(), [capi('a', 'Uno', ...doc)], { libres: [[1]] });
  const p = todos(h.nodos[0], (n) => n.tag === 'p'), t = todos(h.nodos[0], (n) => n.tag === 'h2');
  assert.deepEqual(p[0].estilo, { 'line-height': '2', 'margin-top': '12pt', 'margin-bottom': '0pt' });
  assert.deepEqual(t[0].estilo, { 'line-height': '1.15', 'margin-bottom': '6pt' });
  assert.deepEqual(p[p.length - 1].estilo, {}, 'el que no pidio nada, sin estilo');
  /* Todo lo que lleva pasa por la puerta de siempre */
  for (const n of [...p, ...t]) for (const [k, v] of Object.entries(n.estilo)) assert.ok(ESTILOS_HOJA.has(k) && estiloSeguro(k, v), `${k}: ${v}`);
});
await ok('el cuadro de texto: su interlinea se guarda (con tope), va a la hoja, y sin ella no cambia nada', () => {
  const base = { id: 'o-aaaaaaaa', tipo: 'texto', x: 10, y: 10, w: 50, h: 20, texto: 'Hola', tam: '14pt' };
  assert.equal('interlinea' in OBJETOS.texto.limpiar(base), false, 'un cuadro de siempre no cambia ni una clave');
  assert.equal(OBJETOS.texto.limpiar({ ...base, interlinea: 1.8 }).interlinea, 1.8);
  assert.equal(OBJETOS.texto.limpiar({ ...base, interlinea: 9 }).interlinea, 4);
  assert.equal(OBJETOS.texto.limpiar({ ...base, interlinea: .1 }).interlinea, .8);
  for (const raro of ['2', null, NaN, {}, 'calc(1)', true]) assert.equal('interlinea' in OBJETOS.texto.limpiar({ ...base, interlinea: raro }), false, String(raro));
  const con = OBJETOS.texto.pdf(OBJETOS.texto.limpiar({ ...base, interlinea: 1.8 }));
  assert.equal(con.estilo['line-height'], '1.8');
  assert.equal('line-height' in OBJETOS.texto.pdf(OBJETOS.texto.limpiar(base)).estilo, false);
  assert.equal(limpiarObjetos([{ ...base, interlinea: 2.5 }])[0].interlinea, 2.5);
  for (const [k, v] of Object.entries(con.estilo)) assert.ok(ESTILOS_HOJA.has(k) && estiloSeguro(k, v), `${k}: ${v}`);
});

console.log('el cableado: la cinta, el panel de Diseño y el panel de la derecha estan conectados de verdad');
await ok('Taller.astro, Cinta.js, Taller.js, Propiedades.js y HojaLibre.js llevan lo que el menu y el panel necesitan', () => {
  const astro = leer('src/components/portal/dev/Taller.astro'), cinta = leer('src/scripts/portal/panel/dev/taller/Cinta.js'), taller = leer('src/scripts/portal/panel/dev/Taller.js');
  /* El lugar del menu esta en el Inicio (antes de la lista) y la cinta lo crea con ese lugar y lo mantiene al dia */
  const inicio = astro.slice(astro.indexOf('data-grupo="inicio"'), astro.indexOf('data-grupo="insertar"'));
  assert.ok(inicio.includes('<span data-b-interlineado></span>'), 'el lugar del menu esta en Inicio');
  assert.ok(inicio.indexOf('data-b-alinear') < inicio.indexOf('data-b-interlineado') && inicio.indexOf('data-b-interlineado') < inicio.indexOf('data-b-marca="bulletList"'), 'entre las alineaciones y las listas');
  assert.match(cinta, /import \{ Interlineado \} from '\.\/Interlineado\.js';/);
  assert.match(cinta, /this\.interlineado = new Interlineado\(this\.q\('\[data-b-interlineado\]'\), \{ tx, editor: \(\) => this\.ed\(\), alError \}\);/);
  assert.ok(cinta.indexOf('new Interlineado(') < cinta.indexOf('this.prepararPlegables();'), 'antes de preparar los menus');
  const actualizar = cinta.slice(cinta.indexOf('  actualizar() {'));
  assert.ok(actualizar.includes('this.interlineado.actualizar();'), 'Cinta.actualizar lo mantiene al dia');
  /* El panel de Diseño: el campo del texto del libro sigue siendo del formulario; los demas, uno por lugar, sin nombre */
  const panel = astro.slice(astro.indexOf('data-tal-renglones'), astro.indexOf('</details>', astro.indexOf('data-tal-renglones')));
  assert.match(panel, /name="interlinea"/);
  assert.match(panel, /TIPOS_RENGLON\.map/);
  for (const k of ['antes', 'despues']) assert.ok(panel.includes(`data-rg="${k}"`), k);
  assert.ok(panel.includes('data-rg-volver') && panel.includes('{tx.espacioJuntan}'), 'el boton y el aviso de «el mayor»');
  assert.ok(!/<input[^>]*data-rg[^>]*name=/.test(panel), 'los de aqui no llevan nombre: no pasan por leerPagina');
  assert.ok(TIPOS_RENGLON.length === 8);
  assert.match(astro, /import \{ TIPOS_RENGLON \} from '[^']*Renglones\.js';/);
  assert.ok(!/<label class="tal-corto"><span>\{tx\.renglones\}<\/span><input[^>]*name="interlinea"/.test(astro), 'el campo suelto de antes ya no esta');
  /* Taller.js: crea el panel, lo pinta con la pagina, guarda por el camino de siempre y le da su libro al menu */
  assert.match(taller, /import \{ PanelRenglones \} from '\.\/taller\/PanelRenglones\.js';/);
  assert.match(taller, /this\.renglones = new PanelRenglones\(this\.m\('\[data-tal-renglones\]'\)/);
  assert.match(taller, /this\.renglones\.pintar\(\);/);
  assert.match(taller, /cambiarRenglones\(cadena\) \{[\s\S]*?new ConfigPagina\(\{ \.\.\.this\.obra\.pagina\.aDatos\(\), renglones: cadena \}\);[\s\S]*?this\.guardarObra\(\);[\s\S]*?this\.mesa\.repintarHojas\(\);/);
  assert.match(taller, /this\.cinta\.interlineado\.libro = \(\) => \(this\.obra \? this\.obra\.pagina : null\);/);
  /* El cuadro de texto: su campo en el panel de la derecha y su estilo en la mesa */
  assert.match(leer('src/scripts/portal/panel/dev/taller/Propiedades.js'), /o\.tipo === 'texto'\) g\.append\(this\.medida\(tx\.interlineadoCuadroCorto, tx\.interlineadoCuadro,/);
  assert.match(leer('src/scripts/portal/panel/dev/taller/HojaLibre.js'), /lineHeight: o\.interlinea \? String\(o\.interlinea\) : ''/);
});

console.log(`\n${bien} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
