/* LA NOTA SOBRE UNA PAGINA DE PDF O DE DISEÑO, EN LA MESA. El objeto y sus reglas viven en contenido/taller/NotaArea.js (puro);
   aqui solo lo que se ve y por donde se pide la ventana.

   - En la hoja: un rectangulo de rayas teñido, con su icono y su nombre («Ahavá», «Juan 13:3»). Morado una definicion, ambar
     una referencia, rojo un area sin nota (no sale en el PDF). Solo se ve en el Taller: el PDF lleva un enlace que no se ve.
   - Se edita con la MISMA ventana de las notas del texto (NotaEditor.js, en su modo «area»): doble clic o Enter sobre el area,
     «Editar la nota» en el panel, o «Nota ▾ → Definición / Referencia bíblica» con una pagina libre elegida.
   La hoja solo AVISA con el evento EVENTO_AREA (como nodos/notas.js con EVENTO_NOTA): la ventana vive aparte. */
import { icono } from './iconos.js';
import { marcaDePasaje, notaDeMarca } from '../../../../contenido/taller/notasLibro.js';
import { tituloDeNota } from '../../../../lector/notaEnPdf.js';

export const EVENTO_AREA = 'tal-nota-area';
const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
const poner = (t, datos) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (datos && datos[k] !== undefined ? String(datos[k]) : m));

/* El idioma del libro, como lo dice la mesa (Mesa.idioma); sin el, español */
export const idiomaDe = (mesa) => (mesa && typeof mesa.idioma === 'function' && mesa.idioma() === 'en' ? 'en' : 'es');

/* La hoja libre pide la ventana: `id` del area ('' = una nueva) y `tipo` con que empieza una nueva */
export function pedirNotaArea(hoja, id = '', tipo = 'definicion') {
  if (!hoja || hoja.bloqueada) return;
  hoja.hoja.dispatchEvent(new CustomEvent(EVENTO_AREA, { bubbles: true, detail: { hoja, id, tipo } }));
}

/* { tipo: 'definicion' | 'citaBiblica' | '', titulo } de un area */
export function queDice(o, idioma) {
  const n = o && o.marca ? notaDeMarca(o.marca) : null;
  if (!n) return { tipo: '', titulo: '' };
  return { tipo: n.k === 'd' ? 'definicion' : 'citaBiblica', titulo: tituloDeNota(n, idioma) };
}

/* Lo que dice al lector de pantalla y al elegirla: «Nota invisible · Referencia bíblica: Juan 13:3» */
export function nombreAreaNota(o, tx, idioma) {
  const { tipo, titulo } = queDice(o, idioma);
  if (!tipo) return tx.notaAreaSinNota || 'Nota sin escribir';
  return poner(tx.notaAreaNombre || 'Nota invisible · {tipo}: {t}', { tipo: tipo === 'definicion' ? tx.notaDef : tx.notaCita, t: titulo });
}

/* El area en la hoja: el elemento `e` (ya con su caja) recibe su aspecto, su rotulo y su nombre */
export function pintarAreaNota(e, o, tx, idioma) {
  const { tipo, titulo } = queDice(o, idioma);
  e.classList.add(tipo === 'definicion' ? 'obj--nota-def' : tipo ? 'obj--nota-cita' : 'obj--nota-falta');
  /* Pegada arriba de la hoja, la pestaña del rotulo no cabria encima: va por dentro */
  if (o.y < 4) e.classList.add('obj--nota-dentro');
  const rotulo = crear('span', 'nota-area__rotulo');
  rotulo.append(icono(tipo === 'definicion' ? 'definicion' : tipo ? 'cita' : 'nota'), crear('span', 'nota-area__texto', titulo || tx.notaAreaSinNota || 'Nota sin escribir'));
  e.replaceChildren(rotulo);
  e.setAttribute('role', 'img');
  /* El nombre una vez (aria-label) y la pista aparte: sin `title`, que se leeria dos veces */
  e.setAttribute('aria-label', nombreAreaNota(o, tx, idioma));
  e.setAttribute('aria-description', tx.notaAreaPista || 'Doble clic o Enter para cambiarla');
}

/* El panel de un area (Propiedades.deObjeto): que dice, que solo se ve aqui, y la ventana para cambiarla */
export function camposDeAreaNota(p, o, v) {
  const tx = p.tx, l = p.lienzo, { tipo, titulo } = queDice(o, idiomaDe(p.mesa));
  l.append(crear('p', 'tal-nota-area__que', tipo ? `${tipo === 'definicion' ? tx.notaDef : tx.notaCita}: ${titulo}` : (tx.notaAreaSinNota || 'Nota sin escribir')));
  l.append(crear('p', 'tal-ayuda', tx.notaAreaAyuda || ''));
  l.append(p.accion(tx.notaAreaEditar || 'Editar la nota', () => pedirNotaArea(v, o.id), 'tal-btn--fuerte'));
}

/* El panel de un «Pasaje bíblico»: si su referencia saldra en el «Índice» del lector, o por que no */
export function avisoDePasaje(referencia, idioma, tx) {
  const r = typeof referencia === 'string' ? referencia.trim() : '';
  if (!r) return crear('p', 'tal-ayuda', tx.pasajeIndiceSin || '');
  const m = marcaDePasaje({ referencia: r }, idioma);
  const n = m ? notaDeMarca(m) : null;
  return n
    ? crear('p', 'tal-ayuda', poner(tx.pasajeIndiceSi || '', { t: tituloDeNota(n, idioma) }))
    : crear('p', 'tal-ayuda tal-ayuda--aviso', tx.pasajeIndiceNo || '');
}
