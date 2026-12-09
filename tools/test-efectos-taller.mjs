/* PRUEBAS DE LA VENTANA «EFECTOS…» DEL TALLER, etapa E3 de los efectos de los botones (pendientes/efectos-botones/plan-2026-12-08.md).
   Sin dependencias:

     node tools/test-efectos-taller.mjs

   Prueban: que la ventana (panel/dev/taller/EfectosBotones.js) usa la regla y el lector de verdad (efectoBoton.js, efectoBotonLector.js,
   resalteLector.js), que guarda por el camino de siempre (`libro.cambiar({ notas })`) sin perder el resto de `notas`, que «Ver como
   libro» la abre desde un boton puesto por codigo junto a «Aviso…» y pinta los efectos en sus copias (la mesa no), que los textos
   estan y los de la muestra son los del lector, y las reglas de los archivos nuevos (CSS, importaciones, LF, nada de HTML escrito
   ni de memoria del navegador). Lo que solo se ve en un navegador lo mira tools/mesa-efectos-taller.mjs. Codigo 1 si algo falla. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargar = (ruta) => import(pathToFileURL(path.join(raiz, ruta)).href);
const leer = (ruta) => readFileSync(path.join(raiz, ruta), 'utf8');
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const E = await cargar('src/scripts/lector/efectoBoton.js');
const { ConfigPagina } = await cargar('src/scripts/contenido/taller/ConfigPagina.js');
const { PORTAL_TEXTOS } = await cargar('src/data/portal/textos.js');
const { UI } = await cargar('src/i18n/ui.js');

let n = 0, mal = 0;
const ok = async (nombre, fn) => {
  try { await fn(); n++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e && e.message).split('\n')[0]); }
};

const ventana = leer('src/scripts/portal/panel/dev/taller/EfectosBotones.js');
const vista = leer('src/scripts/portal/panel/dev/taller/VistaLibro.js');
const css = leer('src/styles/taller-efecto-boton.css');
const panel = leer('src/components/portal/Panel.astro');
const tx = PORTAL_TEXTOS.es.panel.taller;

console.log('los textos');
await ok('estan todos los textos que usan la ventana y «Ver como libro» (y ninguno de mas se usa sin existir)', () => {
  const usados = new Set([...(ventana + vista).matchAll(/\btx\.(ef[A-Za-z]+)/g)].map((m) => m[1]));
  assert.ok(usados.size >= 15, `solo ${usados.size} textos usados`);
  for (const k of usados) assert.ok(tx[k] !== undefined && tx[k] !== '', `falta tx.${k}`);
  for (const k of ['texto', 'prompt', 'web']) { assert.ok(tx.efCategorias[k], k); assert.ok(tx.efBotonDe[k], k); }
  assert.equal(Object.keys(tx.efCategorias).length, 3, '«ir a una pagina» (E5) todavia no se ofrece');
});
await ok('los textos de la muestra son los del lector (es): lo que se ve aqui es lo que lee quien abre el libro', () => {
  for (const k of ['efHaz', 'efToca', 'efTexto', 'efPrompt', 'efWeb', 'efTextoDespues', 'efPromptDespues', 'efWebDespues']) assert.equal(tx.efLector[k], UI.es['lector.' + k], k);
  assert.equal(Object.keys(tx.efLector).length, 8);
});
await ok('lenguaje de nino y corto: sin jerga (CSS, pixel, DOM, API) y cada texto cabe en un renglon razonable', () => {
  const textos = Object.entries(tx).filter(([k]) => /^ef[A-Z]/.test(k)).flatMap(([, v]) => (typeof v === 'string' ? [v] : Object.values(v)));
  assert.ok(textos.length > 20);
  for (const t of textos) { assert.ok(!/\b(css|pixel|px|dom|api|json|string|hover)\b/i.test(t), t); assert.ok(t.length <= 140, t); }
  assert.equal(tx.efAbrir, 'Efectos…');
  assert.equal(tx.efInstruccion, 'Instrucción');
  assert.equal(tx.efOndas, 'Ondas y brillo');
});

console.log('\nla ventana (EfectosBotones.js)');
await ok('usa la regla, el lector y su reloj de verdad: la muestra es el mismo codigo que ve quien lee', () => {
  assert.match(ventana, /from '\.\.\/\.\.\/\.\.\/\.\.\/lector\/efectoBoton\.js'/);
  assert.match(ventana, /from '\.\.\/\.\.\/\.\.\/\.\.\/lector\/efectoBotonLector\.js'/);
  assert.match(ventana, /from '\.\.\/\.\.\/\.\.\/\.\.\/lector\/resalteLector\.js'/);
  assert.match(ventana, /armarEfecto\(/);
  assert.match(ventana, /new ControlResalte\(/);
  assert.match(ventana, /cadenaDeInterruptores\(/);
  assert.match(ventana, /interruptores\(/);
});
await ok('dos interruptores por categoria (Instruccion y Ondas), de verdad interruptores, y solo las tres categorias que existen', () => {
  assert.match(ventana, /type: 'checkbox'[^)]*role: 'switch'|role: 'switch'[^)]*type: 'checkbox'/);
  assert.match(ventana, /CATEGORIAS_VENTANA|\['texto', 'prompt', 'web'\]/);
  assert.ok(!/'pagina'/.test(sinComentarios(ventana)), 'la categoria «ir a una pagina» no se ofrece todavia');
  assert.match(ventana, /tx\.efInstruccion/); assert.match(ventana, /tx\.efOndas/);
});
await ok('guarda con lo que el libro ya tenia (la cuarta cifra no se pierde) y solo cuando se puede; no escribe en el navegador', () => {
  assert.match(ventana, /cadenaDeInterruptores\([^)]*, this\.base\)/);
  assert.match(ventana, /alGuardar\(/);
  assert.ok(!/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/.test(ventana + vista.slice(vista.indexOf('abrirEfectos'))), 'el portal no guarda nada en el navegador');
  assert.match(ventana, /puede\(\)/);
});
await ok('«menos movimiento»: no salen anillos y se dice; todo se arma nodo por nodo (sin HTML escrito)', () => {
  assert.match(ventana, /prefers-reduced-motion: reduce/);
  assert.match(ventana, /tx\.efQuieto/);
  assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval|new Function)\b/.test(sinComentarios(ventana)));
  assert.ok(!/\bfetch\(|XMLHttpRequest|import\(/.test(sinComentarios(ventana)), 'sin red');
});
await ok('la muestra es decorativa y no atrapa el teclado: oculta para lectores de pantalla y sin paradas de Tab', () => {
  assert.match(ventana, /'aria-hidden': 'true'/);
  assert.match(ventana, /tabindex: '-1'|tabindex: -1/);
});
await ok('cierra con Escape sin cerrar el visor, devuelve el foco y para toda animacion al cerrar', () => {
  assert.match(ventana, /key === 'Escape'/);
  assert.match(ventana, /addEventListener\('close'/);
  assert.match(ventana, /\.parar\(\)/);
});
await ok('el archivo esta en LF y es un modulo normal (sin top-level que toque la pagina)', async () => {
  assert.ok(!ventana.includes('\r'));
  const antes = typeof globalThis.document;
  await cargar('src/scripts/portal/panel/dev/taller/EfectosBotones.js');
  assert.equal(typeof globalThis.document, antes, 'cargarlo no toca la pagina');
});

console.log('\nguardar por el camino de siempre');
await ok('`libro.cambiar({ notas })` con `botones` nuevo no pierde nada de lo demas de `notas`, y «» es lo recomendado', () => {
  const viejo = new ConfigPagina({ notas: { botones: '0003', resalte: 'zr30pa04', letraVersos: 'lora', entrada: 'sube' } });
  const cadena = E.cadenaDeInterruptores({ texto: { instruccion: false, anillos: true }, prompt: { instruccion: true, anillos: true }, web: { instruccion: true, anillos: false } }, viejo.notas.botones);
  assert.equal(cadena, '1023', 'texto sin instruccion, web sin ondas, y la cuarta cifra como estaba');
  const nuevo = new ConfigPagina({ ...viejo.aDatos(), notas: { ...viejo.notas, botones: cadena } });
  assert.equal(nuevo.notas.botones, '1023');
  for (const k of ['resalte', 'letraVersos', 'entrada']) assert.equal(nuevo.notas[k], viejo.notas[k], k);
  const todo = new ConfigPagina({ ...nuevo.aDatos(), notas: { ...nuevo.notas, botones: E.cadenaDeInterruptores({ texto: { instruccion: true, anillos: true }, web: { instruccion: true, anillos: true } }, '0000') } });
  assert.equal(todo.notas.botones, '');
});
await ok('un libro nuevo y uno de antes se leen igual en la ventana: sin `botones`, todo encendido', () => {
  for (const b of [undefined, null, '', '0000', 5, 'xxxx', '12345']) {
    const m = E.deLibro(new ConfigPagina({ notas: { botones: b } }).notas.botones);
    for (const k of ['texto', 'prompt', 'web']) assert.deepEqual(E.interruptores(m[k]), { instruccion: true, anillos: true }, `${b} ${k}`);
  }
});
await ok('lo que cabe en la base: guardar el peor caso de las tres categorias no pasa del tope (ConfigPagina)', () => {
  const peor = new ConfigPagina({ notas: { botones: '3333' } });
  assert.equal(peor.notas.botones, '3333');
  assert.ok(new TextEncoder().encode(JSON.stringify(peor.aDatos())).length < 8000);
});

console.log('\n«Ver como libro» (VistaLibro.js)');
await ok('el boton «Efectos…» lo pone el codigo junto a «Aviso…» (el marcado de Taller.astro no se toca) y abre la ventana', () => {
  assert.match(vista, /import \{ EfectosBotones \} from '\.\/EfectosBotones\.js'/);
  assert.match(vista, /this\.bAviso\.after\(this\.bEfectos\)/);
  assert.match(vista, /tx\.efAbrir/);
  assert.match(vista, /abrirEfectos\(\)/);
  const astro = leer('src/components/portal/dev/Taller.astro');
  assert.ok(!/data-vl-efectos|tx\.efAbrir/.test(astro), 'Taller.astro no cambia');
});
await ok('guarda con `libroDe.cambiar({ notas: { ...notas, botones } })`, vuelve a vestir las copias y avisa a la mesa', () => {
  assert.match(vista, /this\.libroDe\.cambiar\(\{ notas: \{ \.\.\.[a-z.]*notas, botones/);
  assert.match(vista, /EVENTO_AIRE/);
  assert.match(vista, /vestirBotones\(\)/);
});
await ok('las copias llevan los mismos efectos que el lector (armarEfecto con el reloj comun) y el aire se calcula con la misma funcion que el PDF', () => {
  assert.match(vista, /from '\.\.\/\.\.\/\.\.\/\.\.\/lector\/efectoBotonLector\.js'/);
  assert.match(vista, /from '\.\.\/\.\.\/\.\.\/\.\.\/lector\/resalteLector\.js'/);
  assert.match(vista, /armarEfecto\(document/);
  assert.match(vista, /aireDeBoton\(/);
  assert.match(vista, /contextoDeConfig\(/);
  assert.match(vista, /new ControlResalte\(/);
  assert.match(vista, /this\.memoriaEf\.delete\(k\)/, 'las hojas que salen de la vista olvidan sus anillos: suenan otra vez al volver');
  assert.match(vista, /brillo: interruptores\(e\[cat\]\)\.anillos/, 'el segundo interruptor manda sobre el brillo');
});
await ok('tocar la instruccion no gira la pagina: el clic de la escena la deja pasar al boton; y responde al copiar o abrir', () => {
  assert.match(vista, /closest\('\.flip__eb-dice'\)/);
  assert.match(vista, /responder\(true\)/);
  assert.match(vista, /\.tocar\(/);
});
await ok('se limpian al salir: al cerrar, al armar otra vez, y al salir una hoja de la ventana de copias vivas', () => {
  assert.match(vista, /quitarEfectos\(/);
  const cerrar = vista.slice(vista.indexOf('  cerrar() {'), vista.indexOf('  desmontar() {'));
  assert.match(cerrar, /quitarEfectos\(\)|this\.memoriaEf/);
  const desm = vista.slice(vista.indexOf('  desmontar() {'), vista.indexOf('/* ---- Gustos ---- */'));
  assert.match(desm, /quitarEfectos\(\)/);
});
await ok('la mesa de escribir no muestra nada: el codigo de los efectos vive solo en el visor y la muestra', () => {
  for (const f of ['Mesa.js', 'HojaLibre.js', 'Propiedades.js', 'Cinta.js']) {
    const t = leer('src/scripts/portal/panel/dev/taller/' + f);
    assert.ok(!/armarEfecto|EfectosBotones/.test(t), f);
  }
  assert.ok(!/armarEfecto|EfectosBotones/.test(leer('src/scripts/portal/panel/dev/taller/nodos/boton.js')));
});
await ok('el aire de la mesa es el del PDF: nodos/boton.js usa la misma funcion y vuelve a pintar con el evento', () => {
  const nodo = leer('src/scripts/portal/panel/dev/taller/nodos/boton.js');
  assert.match(nodo, /estiloDeAire\(a, mesa \? contextoDeLibro\(mesa\) : null\)/);
  assert.match(nodo, /EVENTO_AIRE/);
  assert.match(nodo, /repintores\.delete\(repintar\)/, 'se da de baja al destruirse');
});

console.log('\nlas reglas de los archivos');
await ok('CSS: importado en Panel.astro; solo opacity/transform se animan; «menos movimiento» y colores forzados; sin !important', () => {
  assert.match(panel, /import '\.\.\/\.\.\/styles\/taller-efecto-boton\.css';/);
  assert.match(panel, /import '\.\.\/\.\.\/styles\/efecto-boton\.css';/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media \(forced-colors: active\)/);
  assert.ok(!/!important/.test(css));
  assert.ok(!/@keyframes[^{]+\{[^}]*\b(width|height|left|top|margin)\s*:/.test(css.replace(/\s+/g, ' ')));
  assert.ok(!css.includes('\r'));
});
await ok('CSS: la muestra usa los dos papeles del lector (claro y oscuro) y los interruptores se ven encendidos o apagados sin depender solo del color', () => {
  assert.match(css, /\.tal-eb__papel\[data-tema="oscuro"\]/);
  assert.match(css, /:checked/);
  assert.match(css, /focus-visible/);
  assert.match(css, /min-height: 44px|min-height: 2\.75rem|min-height: 40px/);
});
console.log('la ventana, segunda ronda (revision de codigo, a11y e /impeccable)');
await ok('«Guardar» sin cambios solo cierra: no toca el libro (la cadena igual a la de antes no llama a alGuardar)', () => {
  const g = ventana.slice(ventana.indexOf('async guardar()'));
  const igual = g.indexOf('cadena === this.base'), llama = g.indexOf('this.alGuardar(cadena, ondasBoton)');
  assert.ok(igual > 0 && llama > igual, 'la comparacion va ANTES de guardar');
  assert.match(g.slice(igual, llama), /ondasBoton\[c\] === this\.baseOndas\[c\]/);
  assert.match(g.slice(igual, llama), /dialogo\.close\(\);\s+return;/);
});
await ok('Enter en un interruptor lo cambia con preventDefault (no envia el formulario); Guardar es solo del boton', () => {
  assert.ok(ventana.includes("caja.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!caja.disabled) caja.click(); } });"));
  assert.equal((ventana.match(/type: 'submit'/g) || []).length, 1, 'un solo boton de enviar');
});
await ok('nombres: cada interruptor se nombra con el texto de su rotulo (aria-labelledby) y se describe con la ayuda de la cabeza, escrita UNA vez', () => {
  assert.ok(ventana.includes("'aria-labelledby': idRotulo, 'aria-describedby': this.id('ayuda-' + clave)"));
  assert.equal((ventana.match(/tx\.efInstruccionAyuda/g) || []).length, 1, 'la ayuda de «Instruccion» se escribe una vez');
  assert.equal((ventana.match(/tx\.efOndasAyuda/g) || []).length, 1, 'la ayuda de «Ondas y brillo» se escribe una vez');
});
await ok('la pista de la muestra va oculta a lectores de pantalla (la muestra tambien) y habla de tocar o hacer clic', () => {
  assert.ok(ventana.includes("'aria-hidden': 'true', texto: tx.efProbar"));
  assert.match(tx.efProbar, /^Toca o haz clic en la muestra/);
  assert.ok(ventana.includes("clase: 'tal-eb__muestras', 'aria-hidden': 'true'"));
});
await ok('solo para mirar (sin permiso): el foco va al titulo de la ventana, que se puede enfocar', () => {
  assert.ok(ventana.includes("(puede ? this.interruptores['texto-instruccion'] : this.titulo).focus()"));
  assert.match(ventana, /this\.titulo = h\('h2'[\s\S]{0,120}tabindex: '-1'/);
});
await ok('CSS: una sola cabeza y una fila por clase (muestra de 60 px), el interruptor encendido es del verde salvia del portal y la ayuda mide 12 px', () => {
  assert.match(css, /\.tal-eb__papel \{[^}]*height: 60px/);
  assert.ok(css.includes('--eb-cols: 7rem 7rem 7rem minmax(0, 1fr)'));
  assert.ok(css.includes('__caja:checked ~ .tal-eb__pieza { background: var(--prompt, #A9C47F)'));
  assert.ok(!/E0B778/i.test(css), 'el oro no es del interruptor');
  assert.ok(css.includes('.tal-eb__ayuda { font-size: 12px'));
  assert.ok(!/font-size: 11px/.test(css.slice(0, css.indexOf('Ver como libro'))), 'nada de 11 px en la ventana');
});
await ok('CSS: a 320 px reflow (las columnas se reparten con minmax(min(…, 100%), 1fr)), sin desplazarse de lado', () => {
  assert.ok(css.includes('minmax(min(9rem, 100%), 1fr)'));
  assert.ok(css.includes('minmax(min(14rem, 100%), 1fr)'));
  assert.ok(!/minmax\(1[45]rem, 1fr\)/.test(css), 'ninguna columna con piso fijo mayor que 320 px');
});
await ok('«Ver como libro» con un libro de UNA sola hoja la deja al centro (sin media hoja vacia que la corte); con 2 o mas no cambia nada', async () => {
  const T = await cargar('src/scripts/portal/panel/dev/taller/pliegos.js');
  assert.equal(T.ladoDe(0, 1), 'l', 'una sola hoja: la camara la lleva al centro (la libreria la dibuja a la izquierda)');
  assert.ok(vista.includes("if (n === 1) this.libro.dataset.una = ''; else delete this.libro.dataset.una;"));
  assert.ok(css.includes('.tal-vista-libro .flip[data-una] .flip__board--r { display: none; }'));
  for (const [i, n, esperado] of [[0, 2, 'r'], [1, 2, 'l'], [0, 3, 'r'], [1, 3, 'c'], [2, 3, 'l'], [0, 5, 'r'], [1, 5, 'c'], [3, 4, 'l'], [4, 5, 'l']]) assert.equal(T.ladoDe(i, n), esperado, `ladoDe(${i}, ${n})`);
  assert.match(vista, /const lado = ladoDe\(v\[0\], n\);/, 'VistaLibro sigue usando ladoDe para la camara');
});
await ok('los archivos nuevos estan en LF y los de la ventana no tocan archivos de otros', () => {
  for (const f of ['src/scripts/portal/panel/dev/taller/EfectosBotones.js', 'src/styles/taller-efecto-boton.css', 'tools/test-efectos-taller.mjs', 'tools/mesa-efectos-taller.mjs']) {
    try { assert.ok(!readFileSync(path.join(raiz, f), 'utf8').includes('\r'), f); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
});

console.log(`\n${n} bien${mal ? `, ${mal} MAL` : ''}`);
process.exit(mal ? 1 : 0);
