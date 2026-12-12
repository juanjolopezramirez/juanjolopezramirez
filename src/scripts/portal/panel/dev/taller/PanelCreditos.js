/* EL PANEL DE LOS CREDITOS (contenido/taller/Creditos.js): lo que se ve a la derecha al elegir el bloque de creditos de una pagina.
   `p`: Propiedades (sus piezas: par, lista, segmento, pliegue…), `o`: el bloque elegido, `v`: su hoja (HojaLibre).

   Cada frase trae de fondo la que el Taller escribe sola: vacia, sale esa; escrita, manda la del autor. El autor del libro es uno
   solo (Diseño → Encabezado): cambiarlo aqui lo cambia en todo el libro. */
import { ANIO_MAX, ANIO_MIN, AVISO_MAX, avisoDeBiblia, BIBLIAS, BIBLIAS_MAX, DATOS, FRASES, fraseDe, LICENCIAS, revisarIsbn, topeDe } from '../../../../contenido/taller/Creditos.js';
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
  l.append(autor, pares);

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
    caja.append(p.par(tx.credNombres[k], puesta, (s) => v.cambiar({ lineas: s ? [...hoy().lineas, k] : hoy().lineas.filter((x) => x !== k) }), 'checkbox'));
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
