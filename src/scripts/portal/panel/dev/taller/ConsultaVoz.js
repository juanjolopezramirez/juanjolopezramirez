/* «¿QUIÉN HABLA?»: el comprobador del Taller, abajo a la derecha. Se escribe un versiculo y dice si ahi habla Dios, Jesus o el Espiritu Santo, o
   ninguno; y, diga lo que diga, se puede poner en el libro. No marca nada por su cuenta ni quita nada: marcar a mano sigue igual
   (Burbuja.js, VocesPasaje.js).

   - Quien habla sale al momento (biblia/consultaVoz.js, sin red); el texto llega despues (lector/pasajeNota.js).
   - De Jesus se sabe que palabras dice en muchos versiculos, y van en su color. De Dios y del Espiritu, solo el versiculo: se dice asi.
   - Alt+Mayús+V la abre y la cierra; Escape la cierra y el foco vuelve a donde estaba. No tapa el panel ni mueve la hoja. */
import { consultar } from '../../../../biblia/consultaVoz.js';
import { deCanonica, rotulo } from '../../../../biblia/referencias.js';
import { pasajeDeNota } from '../../../../lector/pasajeNota.js';
import { VOCES_A_MANO } from '../../../../contenido/taller/voces.js';
import { TEXTO_MAX, letrasDePasaje } from '../../../../contenido/taller/vocesPasaje.js';
import { iconoDeVoz } from './Burbuja.js';

const ESPERA_MS = 220, LEIDO_MS = 700;
const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
const poner = (t, x) => Object.entries(x).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t);
const MARCA = Object.fromEntries(VOCES_A_MANO.map((v) => [v.letra, v.marca]));
const juntar = (lista, y) => (lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} ${y} ${lista[lista.length - 1]}`);

/* Lo que se dice de una consulta: [{ voz?, t }], lo principal primero. Puro. */
export function dichoDe(x, idioma, tx) {
  const c = tx.consulta;
  if (x.estado === 'vacia') return [{ t: c.vacia, suave: true }];
  if (x.estado === 'mala') return [{ t: c.mala }];
  if (x.estado === 'larga') return [{ t: c.larga }];
  const uno = x.de === 1, v = x.versos[0], salida = [], habla = [...'dje'].filter((k) => x.voces[k].n);
  const nombres = (letras) => juntar([...letras].map((k) => c.quien[k]), c.y);
  habla.forEach((k, i) => {
    const { n, parte } = x.voces[k], toda = !(k === 'j' && parte);
    if (uno) salida.push({ voz: k, t: poner(toda ? (i ? c.tambien : c.si) : i ? c.tambienParte : c.siParte, { quien: c.quien[k] }) });
    else salida.push({ voz: k, t: poner(n === x.de ? c.todos : n === 1 ? c.unoDe : c.algunos, { quien: c.quien[k], n, de: x.de }) });
  });
  /* Un versiculo dudoso no se da por «nadie»: se dice la duda */
  if (!habla.length && !(uno && x.dudas)) salida.push({ t: uno ? c.nadie : c.nadieEnVarios });
  if (x.dudas) {
    const cuales = x.versos.filter((y) => y.duda).map((y) => y.v);
    salida.push({ duda: true, t: poner(uno ? c.duda : c.dudaEn, { quien: nombres(x.dudas), n: cuales.length }) });
  }
  if (uno && v.citado.includes('d')) salida.push({ t: v.fuentes.length ? poner(c.repite, { donde: juntar(v.fuentes.map((r) => rotulo(deCanonica(r), idioma)), c.y) }) : c.repiteSin });
  if (uno && v.citado.includes('j')) salida.push({ t: c.repiteJesus });
  if (x.voces.d.n || x.voces.e.n) salida.push({ suave: true, t: c.soloVersiculo });
  if (x.otra) {
    const otras = x.otra.voces, hoy = habla.join('');
    salida.push({ t: poner(c.otraBiblia, { hoy: x.otra.nombre }) + (otras === hoy ? '' : ' ' + poner(otras ? c.otraHabla : c.otraNadie, { ref: x.nombre, quien: nombres(otras) })) });
  }
  return salida;
}

/* Bajo el panel de un pasaje: si una marca puesta a mano no coincide con la lista, se dice, y nada mas ('' = todo en orden o no se sabe) */
export function marcaQueNoCoincide(attrs, idioma, tx) {
  const letras = letrasDePasaje(attrs);
  if (!letras) return '';
  const x = consultar(attrs.referencia, idioma);
  if (x.estado !== 'ok') return '';
  const raras = [...letras].filter((k) => !x.voces[k].n && !x.dudas.includes(k) && !(x.otra && x.otra.voces.includes(k)));
  if (!raras.length) return '';
  const c = tx.consulta, estan = [...'dje'].filter((k) => x.voces[k].n), nombres = (l) => juntar(l.map((k) => c.quien[k]), c.y);
  return poner(estan.length ? c.noCoincide : c.noCoincideNadie, { marca: nombres(raras), lista: nombres(estan) });
}

export class ConsultaVoz {
  /* `mesa()`: la mesa abierta o null; `idioma()`: el del libro; `alDecir(t)`: el anuncio del pie */
  constructor(raiz, { tx, mesa, idioma, alDecir }) {
    Object.assign(this, { raiz, tx, mesa, idioma, alDecir });
    const q = (s) => raiz.querySelector(s);
    this.caja = q('[data-tal-voz]');
    this.boton = q('[data-tal-voz-abre]');
    this.campo = q('[data-tal-voz-ref]');
    this.dicho = q('[data-tal-voz-dicho]');
    this.leido = q('[data-tal-voz-leido]');
    this.lista = q('[data-tal-voz-versos]');
    this.pie = q('[data-tal-voz-pie]');
    this.bPasaje = q('[data-tal-voz-pasaje]');
    this.bRef = q('[data-tal-voz-solo]');
    this.turno = 0;
    this.texto = null;
    this.x = { estado: 'vacia' };
    /* Con el raton, el boton se queda el foco antes del clic: se apunta donde estaba, para devolverlo al cerrar */
    this.boton.addEventListener('pointerdown', () => { this.antes = document.activeElement; });
    this.boton.addEventListener('click', () => this.alternar());
    q('[data-tal-voz-cierra]').addEventListener('click', () => this.cerrar());
    this.campo.addEventListener('input', () => this.mirar());
    this.campo.form.addEventListener('submit', (e) => { e.preventDefault(); this.mirar(true); });
    this.bPasaje.addEventListener('click', () => this.meter(true));
    this.bRef.addEventListener('click', () => this.meter(false));
    this.caja.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.cerrar(); } });
    raiz.addEventListener('keydown', (e) => { if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyV') { e.preventDefault(); this.alternar(); } });
  }

  alternar() { if (this.caja.hidden) this.abrir(); else { this.antes = null; this.cerrar(); } }

  abrir() {
    const hallada = this.delLibro(), m = this.mesa();
    this.volverA = this.antes || document.activeElement;
    this.antes = null;
    if (hallada) this.campo.value = hallada;
    this.caja.hidden = false;
    this.boton.setAttribute('aria-expanded', 'true');
    /* En un telefono el libro solo se mira: se consulta, no se pone */
    this.pie.hidden = !m || !m.editable;
    this.mirar(true);
    this.campo.focus({ preventScroll: true });
    this.campo.select();
  }

  cerrar(volver = true) {
    if (this.caja.hidden) return;
    this.turno++;
    clearTimeout(this.reloj);
    clearTimeout(this.relojLeido);
    this.leido.textContent = '';
    this.caja.hidden = true;
    this.boton.setAttribute('aria-expanded', 'false');
    const a = this.volverA;
    this.volverA = null;
    if (volver) (a && a.isConnected && a !== document.body && a.getClientRects().length ? a : this.boton).focus({ preventScroll: true });
  }

  /* La referencia que ya se tiene a mano: las letras elegidas, la cita donde esta el cursor o el pasaje elegido */
  delLibro() {
    const m = this.mesa(), e = m && m.enfocado && m.enfocado.editor, sirve = (t) => (['ok', 'larga'].includes(consultar(t, this.idioma()).estado) ? t.trim() : '');
    if (!e) return '';
    const s = e.state.selection;
    if (s.node) return s.node.type.name === 'pasaje' ? sirve(s.node.attrs.referencia) : '';
    const elegido = s.empty || s.to - s.from > 200 ? '' : sirve(e.state.doc.textBetween(s.from, s.to, ' '));
    if (elegido) return elegido;
    const cita = s.$from.marks().find((k) => k.type.name === 'citaBiblica'), r = cita && deCanonica(cita.attrs.r);
    return (r && rotulo(r, this.idioma())) || '';
  }

  mirar(ya = false) {
    const idioma = this.idioma(), x = this.x = consultar(this.campo.value, idioma), turno = ++this.turno;
    clearTimeout(this.reloj);
    clearTimeout(this.relojLeido);
    this.texto = null;
    this.pintarDicho();
    this.lista.replaceChildren();
    this.lista.hidden = true;
    if (x.estado === 'ok') this.reloj = setTimeout(() => this.traer(x, idioma, turno), ya ? 0 : ESPERA_MS);
    this.pintarBotones();
  }

  pintarDicho() {
    const filas = dichoDe(this.x, this.idioma(), this.tx);
    if (this.x.estado === 'mala') this.campo.setAttribute('aria-invalid', 'true'); else this.campo.removeAttribute('aria-invalid');
    this.dicho.replaceChildren(...filas.map((f) => {
      const p = crear('p', f.voz ? 'tal-voz__si' : f.duda ? 'tal-voz__duda' : f.suave ? 'tal-voz__suave' : '');
      if (f.voz) { const i = crear('span', 'tal-persona'); i.dataset.voz = MARCA[f.voz]; i.append(iconoDeVoz(f.voz)); p.append(i); }
      p.append(crear('span', '', f.t));
      return p;
    }));
    /* A un lector de pantalla se le dice al dejar de escribir, no con cada letra */
    this.relojLeido = setTimeout(() => { this.leido.textContent = filas.map((f) => f.t).join(' '); }, LEIDO_MS);
  }

  async traer(x, idioma, turno) {
    const tx = this.tx.consulta;
    this.lista.hidden = false;
    this.lista.replaceChildren(crear('li', 'tal-voz__aviso', tx.buscando));
    const p = await pasajeDeNota({ k: 'c', r: x.r }, idioma, { base: import.meta.env.BASE_URL }).catch(() => ({ estado: 'error', versos: [] }));
    if (turno !== this.turno || this.caja.hidden) return;
    this.texto = p;
    /* A medias tampoco se muestra: en un capitulo que cuenta distinto, serian otros versiculos */
    if (p.estado !== 'ok' || p.parcial) {
      this.lista.replaceChildren(crear('li', 'tal-voz__aviso', p.estado === 'numeracion' || p.parcial ? poner(tx.sinNumero, { version: p.nombre }) : tx.sinTexto));
      if (p.estado === 'error') { const b = crear('button', 'tal-btn', tx.otraVez); b.type = 'button'; b.addEventListener('click', () => this.mirar(true)); this.lista.firstChild.append(b); }
    } else {
      const de = new Map(x.versos.map((v) => [`${v.cap}:${v.v}`, v]));
      this.lista.replaceChildren(...p.versos.map((v) => this.fila(v, de.get(`${v.cap}:${v.v}`), p.varios)));
      if (p.recortado) this.lista.append(crear('li', 'tal-voz__aviso', poner(tx.recortado, { n: p.versos.length })));
      if (p.versos.some((v) => !v.omitido && !v.jesus && (de.get(`${v.cap}:${v.v}`) || { voces: '' }).voces.includes('j'))) this.lista.append(crear('li', 'tal-voz__aviso', tx.sinColor));
      this.lista.append(crear('li', 'tal-voz__aviso', p.nombre));
    }
    this.pintarBotones();
  }

  fila(v, suyo, varios) {
    const tx = this.tx.consulta, li = crear('li', 'tal-voz__verso'), texto = crear('span', 'tal-voz__texto');
    li.append(crear('b', '', varios ? `${v.cap}:${v.v}` : String(v.v)));
    for (const x of v.jesus || [{ t: v.omitido ? tx.omitido : v.t }]) texto.append(x.rojo ? crear('span', 'tal-voz__jesus', x.t) : x.t);
    li.append(texto);
    const quien = suyo ? [...suyo.voces] : [];
    /* Con un solo versiculo ya lo dice la respuesta de arriba */
    if (this.x.de > 1 && (quien.length || (suyo && suyo.duda))) {
      const s = crear('span', 'tal-voz__quien');
      for (const k of quien) { const i = crear('span', 'tal-persona'); i.dataset.voz = MARCA[k]; i.title = this.tx.palabrasDe[MARCA[k]]; i.append(iconoDeVoz(k), crear('span', 'sr-only', this.tx.palabrasDe[MARCA[k]])); s.append(i); }
      if (suyo.duda) s.append(crear('span', 'tal-voz__dudoso', tx.dudoso));
      li.append(s);
    }
    return li;
  }

  /* El texto listo para la caja: un renglon por versiculo (asi el rojo de Jesus se alinea solo). null si todavia no se puede */
  paraLaCaja() {
    const p = this.texto;
    if (!p || p.estado !== 'ok' || p.recortado || p.parcial) return null;
    const t = p.versos.filter((v) => !v.omitido).map((v) => v.t).join('\n');
    return t && t.length <= TEXTO_MAX ? t : null;
  }

  pintarBotones() {
    const ok = this.x.estado === 'ok', p = this.texto, texto = this.paraLaCaja(), largo = ok && p && p.estado === 'ok' && !p.parcial && texto === null && p.versos.some((v) => !v.omitido);
    this.bRef.disabled = !ok;
    this.bPasaje.disabled = texto === null;
    this.pie.querySelector('[data-tal-voz-largo]').hidden = !largo;
  }

  meter(conTexto) {
    const m = this.mesa(), tx = this.tx.consulta, texto = conTexto ? this.paraLaCaja() : '';
    if (!m || this.x.estado !== 'ok' || texto === null) return;
    const x = this.x;
    if (!m.ponerPasaje({ texto, referencia: x.nombre })) return;
    this.volverA = null;
    const aMano = ['d', 'e'].filter((k) => x.voces[k].n).map((k) => tx.quien[k]);
    this.alDecir(poner(!conTexto ? tx.puestaRef : aMano.length ? tx.puestoMarca : tx.puesto, { ref: x.nombre, quien: juntar(aMano, tx.y) }));
    const campo = m.prop.caja.querySelector('textarea');
    if (campo) campo.focus({ preventScroll: true });
  }
}
