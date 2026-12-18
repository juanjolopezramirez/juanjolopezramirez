/* EL PANEL DE LOS CREDITOS (contenido/taller/Creditos.js): lo que se ve a la derecha al elegir el bloque de creditos de una pagina.
   `p`: Propiedades (sus piezas: par, lista, segmento, pliegue…), `o`: el bloque elegido, `v`: su hoja (HojaLibre).

   Cada frase trae de fondo la que el Taller escribe sola: vacia, sale esa; escrita, manda la del autor. El autor del libro es uno
   solo (Diseño → Encabezado): cambiarlo aqui lo cambia en todo el libro. */
import { ANIO_MAX, ANIO_MIN, AVISO_MAX, avisoDeBiblia, BIBLIAS, BIBLIAS_MAX, conEstiloDeParte, DATOS, estiloPuesto, FRASES, fraseDe, LICENCIAS, partesDeCreditos, revisarIsbn, sinColorPropio, topeDe } from '../../../../contenido/taller/Creditos.js';
import { AUTOR_MAX } from '../../../../contenido/taller/CabezaLibro.js';

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };

function area(nombre, clave, valor, fondo, tope, filas, alCambiar) {
  const t = crear('textarea');
  t.value = valor;
  t.rows = filas;
  t.maxLength = tope;
  t.placeholder = fondo;
  t.dataset.clave = clave;
  t.setAttribute('aria-label', nombre);
  t.addEventListener('change', () => alCambiar(t.value));
  return t;
}

/* Los renglones que hoy salen, cada uno una vez y en su orden; «todo», siempre el primero */
const partesQueSalen = (o, ctx) => ['todo', ...new Set(partesDeCreditos(o, ctx))];

/* LA LETRA DE CADA RENGLON: se elige uno (aqui, o tocandolo en la hoja) y una sola barra le cambia la fuente, el tamaño, la negrita,
   la cursiva y el color. El panel conserva sus campos entre un cambio y otro, asi que el renglon se lee al usarlos, no al pintarlos. */
function letraDeCreditos(p, o, v, ctx, hoy) {
  const tx = p.tx, partes = partesQueSalen(o, ctx);
  /* Otro bloque, u otra cantidad de Biblias (una quitada corre las demas de lugar): se vuelve a «Todos» */
  const de = `${o.id}:${o.biblias.length}`;
  if (!partes.includes(p.parteCreditos) || p.creditosDe !== de) p.parteCreditos = 'todo';
  p.creditosDe = de;
  const parte = p.parteCreditos, e = estiloPuesto(o, parte) || {}, todo = (parte !== 'todo' && estiloPuesto(o, 'todo')) || {};
  const nombre = (k) => (k.startsWith('biblia:') ? BIBLIAS[o.biblias[k.slice(7)].v].nombre || tx.credOtra : tx.credPartes[k] || tx.credNombres[k]);
  const cambiar = (cambio) => v.cambiar(conEstiloDeParte(hoy(), p.parteCreditos, cambio));
  /* El renglon del titulo ya nace en negrita y un poco mas grande */
  const suelto = { negrita: parte === 'titulo' || todo.negrita === true, cursiva: todo.cursiva === true };
  const vale = (k) => (e[k] === undefined ? suelto[k] : e[k]);

  const cual = p.lista(tx.credRenglon, partes.map((k) => [k, (estiloPuesto(o, k) ? '• ' : '') + nombre(k)]), parte, (k) => { p.parteCreditos = k; p.deHoja(v); }, 'credito:renglon');
  /* Con otros renglones, u otros con su punto, la lista cambia de opciones: el panel se rehace en vez de igualarse */
  cual.dataset.clave = partes.map((k) => k + (estiloPuesto(o, k) ? '*' : '')).join();
  const fuentes = [...new Set([...p.mesa.obra().fuentes, ...(e.fuente ? [e.fuente] : [])])];
  const fuente = p.lista(tx.fuente, [['', parte === 'todo' ? tx.fuenteDelLibro : tx.credComoTodo], ...fuentes.map((f) => [f, f])], e.fuente || '', (f) => cambiar({ fuente: f || undefined }), 'credito:fuente');
  fuente.dataset.clave = `${parte === 'todo'}:${fuentes.join('|')}`;

  const barra = crear('div', 'tal-cred__letra'), grupo = crear('div', 'tal-seg');
  const base = parseFloat(o.tam), tam = parte === 'todo' ? base : parseFloat(e.tam) || Math.round(base * (parte === 'titulo' ? 1.2 : 1) * 10) / 10;
  barra.append(p.medida('pt', tx.letraPt, tam, (n) => (p.parteCreditos === 'todo' ? v.cambiar({ tam: `${n}pt` }) : cambiar({ tam: n ? `${n}pt` : undefined })), .5));
  grupo.setAttribute('role', 'group');
  grupo.setAttribute('aria-label', tx.credEstilo);
  for (const [k, letra] of [['negrita', 'N'], ['cursiva', 'C']]) {
    const b = crear('button', `tal-seg__op tal-seg__op--${k}`, letra);
    b.type = 'button';
    b.title = tx[k];
    b.setAttribute('aria-label', tx[k]);
    b.setAttribute('aria-pressed', String(vale(k)));
    b.addEventListener('click', () => cambiar({ [k]: b.getAttribute('aria-pressed') !== 'true' }));
    grupo.append(b);
  }
  barra.append(grupo);

  const hijos = [crear('p', 'tal-ayuda', tx.credLetraAyuda), cual, fuente, barra];
  if (sinColorPropio(parte)) hijos.push(crear('p', 'tal-ayuda', tx.credLetraVoz));
  else hijos.push(p.color(tx.colorLetra, e.color || '', (c) => cambiar({ color: c || undefined })));
  if (Object.keys(e).length) hijos.push(p.accion(tx.credQuitarLetra, () => v.cambiar(conEstiloDeParte(hoy(), p.parteCreditos, null))));
  return p.pliegue(tx.credLetra, hijos);
}

/* Se toco un renglon del bloque en la hoja: la barra habla de el. Si el bloque ya estaba elegido, ademas se abre. */
export function tocarRenglon(p, v, o, n, abrir) {
  const parte = partesDeCreditos(o, p.mesa.creditos())[n];
  if (!parte) return;
  p.parteCreditos = parte;
  p.creditosDe = `${o.id}:${o.biblias.length}`;
  if (!abrir) return;
  p.abiertos = { ...p.abiertos, [p.tx.credLetra]: true };
  const d = [...p.caja.querySelectorAll('details')].find((x) => x.firstElementChild.dataset.clave === `pliegue:${p.tx.credLetra}`);
  if (d) d.open = true;
  p.deHoja(v);
}

export function camposDeCreditos(p, o, v) {
  const tx = p.tx, l = p.lienzo, ctx = p.mesa.creditos();
  /* Siempre sobre lo que hay AHORA: dos campos cambiados seguidos no se pisan */
  const hoy = () => v.objeto(o.id) || o;
  const ponerTexto = (k) => (t) => v.cambiar({ textos: { ...hoy().textos, [k]: t } });

  const pares = crear('div', 'tal-cred__anio');
  const anio = p.par(tx.credAnio, o.anio || '', (n) => v.cambiar({ anio: Number.isInteger(n) && n >= ANIO_MIN && n <= ANIO_MAX ? n : 0 }));
  pares.append(anio, p.lista(tx.credLicencia, Object.keys(LICENCIAS).map((k) => [k, tx.credLicencias[k]]), o.licencia, (k) => v.cambiar({ licencia: k })));
  const autor = p.par(tx.credAutor, ctx.autor, (t) => p.mesa.alAutor && p.mesa.alAutor(t), 'text', AUTOR_MAX);
  autor.querySelector('input').placeholder = tx.credAutorFalta;
  /* El papel de la pagina y el color de su letra y su numero (TintaMarcas.js): sin elegir la letra, se lee sola sobre el papel */
  const pagina = v.attrs, colores = [];
  if (!pagina.fondo) colores.push(p.color(tx.credPapelPagina, pagina.papel || '', (c) => v.cambiarHoja({ papel: c })));
  colores.push(p.color(tx.credTintaPagina, pagina.tinta || '', (c) => v.cambiarHoja({ tinta: c || '' }), tx.colorMarcasAuto, p.vacioMarcas(p.vivoDe(v), pagina.fondo ? '' : pagina.papel)));
  l.append(autor, pares, ...colores, letraDeCreditos(p, o, v, ctx, hoy));

  /* ---- Las Biblias: primero el limite, despues el aviso ---- */
  const bloques = o.biblias.map((b, i) => {
    const caja = crear('div', 'tal-cred__biblia'), cab = crear('div', 'tal-cred__cab'), nombre = BIBLIAS[b.v].nombre || tx.credOtra;
    const cambiar = (f) => v.cambiar({ biblias: f(hoy().biblias) });
    cab.append(crear('strong', '', nombre), p.conIcono('eliminar', tx.credQuitar.replace('{n}', nombre), () => cambiar((x) => x.filter((_, j) => j !== i))));
    /* La NVI sin confirmar lo dice hasta que el autor pega su aviso */
    const falta = !avisoDeBiblia(b, o, ctx.idioma), limite = tx.credLimites[b.v === 'nvi' && !falta ? 'otra' : b.v];
    caja.append(cab);
    if (b.v === 'rvr1960') caja.append(crear('p', 'tal-cred__ojo', tx.credVenta));
    caja.append(crear('p', falta ? 'tal-cred__ojo' : '', limite));
    caja.append(area(tx.credAvisoDe.replace('{n}', nombre), `credito:biblia:${b.v}:${i}`, b.texto, avisoDeBiblia({ ...b, texto: '' }, o, ctx.idioma) || tx.credPegar, AVISO_MAX, 4, (t) => cambiar((x) => x.map((y, j) => (j === i ? { ...y, texto: t } : y)))));
    return caja;
  });
  l.append(crear('p', 'tal-rotulo', tx.credBiblias), crear('p', '', tx.credBibliasAyuda), ...bloques);
  if (o.biblias.length < BIBLIAS_MAX) {
    const quedan = Object.keys(BIBLIAS).filter((k) => k === 'otra' || !o.biblias.some((b) => b.v === k));
    l.append(p.lista(tx.credAgregarBiblia, [['', tx.credElige], ...quedan.map((k) => [k, BIBLIAS[k].nombre || tx.credOtra])], '', (k) => { if (k) v.cambiar({ biblias: [...hoy().biblias, { v: k, texto: '' }] }); }));
  }

  /* ---- Las frases: encendida o no, y la suya si la quiere ---- */
  l.append(p.pliegue(tx.credFrases, [crear('p', 'tal-ayuda', tx.credFrasesAyuda), ...FRASES.map((k) => {
    const caja = crear('div', 'tal-cred__frase'), puesta = o.lineas.includes(k);
    /* la de Jesus enciende la aclaracion de los tres colores; su texto es solo el de Jesus */
    caja.append(p.par(k === 'jesus' ? tx.credColores : tx.credNombres[k], puesta, (s) => v.cambiar({ lineas: s ? [...hoy().lineas, k] : hoy().lineas.filter((x) => x !== k) }), 'checkbox'));
    if (puesta) caja.append(area(tx.credNombres[k], `credito:${k}`, o.textos[k] || '', fraseDe(k, o, ctx) || tx.credAunNo[k] || '', topeDe(k), k === 'edicion' ? 1 : k === 'titulo' ? 2 : 3, ponerTexto(k)));
    return caja;
  })]));

  /* ---- Lo que solo sabe el autor ---- */
  l.append(p.pliegue(tx.credDatos, DATOS.map((k) => {
    if (k === 'otras') {
      const c = crear('label', 'tal-par');
      c.append(crear('span', '', tx.credNombres.otras), area(tx.credNombres.otras, 'credito:otras', o.textos.otras || '', tx.credEjemplos.otras, topeDe(k), 3, ponerTexto(k)));
      return c;
    }
    const c = p.par(tx.credNombres[k], o.textos[k] || '', ponerTexto(k), 'text', topeDe(k)), i = c.querySelector('input');
    i.placeholder = tx.credEjemplos[k];
    if (k === 'isbn') {
      const mal = revisarIsbn(o.textos.isbn) === 'mal', aviso = crear('span', 'tal-cred__ojo', mal ? tx.credIsbnMal : '');
      if (mal) i.setAttribute('aria-invalid', 'true');
      aviso.setAttribute('role', 'status');
      c.append(aviso);
    }
    return c;
  })));

  l.append(
    p.segmento([['arriba', tx.credLugares.arriba], ['centro', tx.credLugares.centro], ['abajo', tx.credLugares.abajo]], o.lugar, (k) => v.cambiar({ lugar: k }), tx.credLugar),
    p.segmento([['izquierda', tx.credLados.izquierda, 'izquierda'], ['centro', tx.credLados.centro, 'centro'], ['derecha', tx.credLados.derecha, 'derecha']], o.alinear, (k) => v.cambiar({ alinear: k }), tx.credAlinear)
  );
}
