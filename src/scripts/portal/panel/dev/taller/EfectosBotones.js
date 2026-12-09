/* «EFECTOS…» DE LOS BOTONES: como avisa cada botón del libro que se puede tocar y qué hace (etapa E3 de
   pendientes/efectos-botones/plan-2026-12-08.md). Una sola ventana, para todo el libro, con dos interruptores por clase de botón
   (copiar un texto, copiar un prompt, abrir una página web):
     - «Instrucción»: la frase que dice qué hace («Haz clic para copiar»). Si el botón es muy ancho, el PDF le deja un renglón de aire debajo.
     - «Ondas y brillo»: dos anillos de oro que salen CADA vez que llega la página, y un brillo dorado quieto y suave alrededor del botón (un solo
       interruptor para las dos cosas).
   Los dos nacen encendidos. Por categoría se puede elegir cómo se ven las dos ondas, una señal en bucle y una caja para la instrucción.
   Se guarda en `ConfigPagina.notas`: dos interruptores y los ajustes de animación por cada una de las cuatro clases.

   LA MUESTRA ES LA DEL LECTOR: sobre un papel claro y uno oscuro se arma un botón dibujado y, encima, lo que arma el lector de verdad
   (efectoBotonLector.armarEfecto) con su mismo reloj (resalteLector.ControlResalte), sus mismas reglas de colocación y sus mismos textos.
   Con «menos movimiento» no salen anillos. Tocar el botón de muestra enseña la respuesta.

   VistaLibro.js la abre desde un botón «Efectos…» que pone por código junto a «Aviso…», le da lo que el libro tiene (`leer`) y guarda por
   el camino de siempre (`alGuardar`). Todo se arma nodo por nodo; lo escrito entra como texto, nunca como HTML. */
import { ACENTOS_BOTON, BUCLE_SEGUNDOS, ONDA_MS, cadenaDeInterruptores, codificarOndas, decodificarOndas, deLibro, interruptores, limpiarOndasDeLibro } from '../../../../lector/efectoBoton.js';
import { armarEfecto } from '../../../../lector/efectoBotonLector.js';
import { ControlResalte } from '../../../../lector/resalteLector.js';

const h = (tag, attrs = {}, hijos = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texto') e.textContent = v;
    else if (k === 'clase') e.className = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(hijos)) if (c) e.append(c);
  return e;
};
let cuenta = 0;
const CATEGORIAS_VENTANA = ['texto', 'prompt', 'web', 'pagina'];
const TEMAS = ['claro', 'oscuro'];
/* El papel y el boton dibujado de cada tema: los mismos colores del lector (papel claro de siempre, y el verde oscuro de las pruebas) */
const PAPEL = { claro: '#fbf8f1', oscuro: '#1d2e1f' };
const BOTON = { claro: { f: '#263b28', c: '#f1efe9' }, oscuro: { f: '#e8e4d8', c: '#1b261e' } };
const quieto = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const conRaton = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

export class EfectosBotones {
  /* `leer()`: lo que el libro abierto tiene en `notas.botones` (string) o null si no hay libro. `puede()`: si se puede cambiar (no en el telefono).
     `leerOndas()`: ajustes actuales. `alGuardar(cadena, ondasBoton)`: devuelve o promete true al guardar.
     `alDecir(t)`: lo dice el visor. `alCerrar()`: después de cerrar. */
  constructor({ tx, padre = document.body, leer, leerOndas = () => null, puede = () => true, alGuardar, alDecir = () => {}, alCerrar = () => {} }) {
    Object.assign(this, { tx, leer, leerOndas, puede, alGuardar, alDecir, alCerrar });
    this.n = ++cuenta;
    this.estado = {};
    this.base = '';
    this.fichas = {};
    this.controles = {};
    this.armar(padre);
  }

  id(s) { return `tal-eb-${s}-${this.n}`; }

  armar(padre) {
    const tx = this.tx;
    const d = this.dialogo = h('dialog', { clase: 'tal-ajustes tal-nota tal-eb', 'aria-labelledby': this.id('t'), 'aria-describedby': this.id('sobre') });
    const f = h('form', { clase: 'tal-nota__caja', novalidate: true });
    this.soloLeer = h('p', { clase: 'tal-ayuda', texto: tx.efSoloLeer, hidden: true });
    this.interruptores = {};
    this.ajustes = {};
    this.papeles = {};
    this.categoria = h('select', { 'aria-label': tx.efTipo }, CATEGORIAS_VENTANA.map((c) => h('option', { value: c, texto: tx.efCategorias[c] })));
    const tipo = h('label', { clase: 'tal-eb__tipo' }, [h('span', { texto: tx.efTipo }), this.categoria]);
    this.vistas = {};
    this.secciones = {};
    this.pestanas = {};
    const pestanas = h('div', { clase: 'tal-eb__pestanas', role: 'group', 'aria-label': tx.efVentana });
    for (const [clave, texto] of [['animacion', tx.efAnimacion], ['ondas', tx.efAjustarOndas], ['instruccion', tx.efInstruccion]]) {
      const b = h('button', { type: 'button', texto, 'aria-pressed': 'false' });
      b.addEventListener('click', () => this.mostrar(clave));
      this.pestanas[clave] = b;
      pestanas.append(b);
    }
    this.categoria.addEventListener('change', () => this.mostrar());
    const filas = CATEGORIAS_VENTANA.map((c) => {
      const sw = (clave, rotulo) => {
        const idRotulo = this.id(`${c}-${clave}-r`);
        const idAyuda = this.id(`ayuda-${c}-${clave}`);
        const caja = h('input', { type: 'checkbox', role: 'switch', clase: 'tal-eb__caja', 'aria-labelledby': idRotulo, 'aria-describedby': idAyuda });
        caja.addEventListener('change', () => { this.estado[c][clave] = caja.checked; this.pintar(c); });
        /* Enter en un interruptor lo cambia (como Espacio) y NO envia el formulario: Guardar es solo del boton */
        caja.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!caja.disabled) caja.click(); } });
        this.interruptores[`${c}-${clave}`] = caja;
        const ayuda = clave === 'instruccion' ? tx.efInstruccionAyuda : tx.efOndasAyuda;
        return h('div', { clase: 'tal-eb__control-grupo' }, [
          h('label', { clase: 'tal-eb__sw' }, [caja, h('span', { clase: 'tal-eb__pieza', 'aria-hidden': 'true' }), h('span', { clase: 'tal-eb__rotulo', id: idRotulo, texto: rotulo })]),
          h('p', { clase: 'tal-eb__ayuda', id: idAyuda, texto: ayuda })
        ]);
      };
      const muestras = h('div', { clase: 'tal-eb__muestras', 'aria-hidden': 'true' });
      for (const [i, t] of TEMAS.entries()) {
        const papel = h('div', { clase: 'tal-eb__papel', 'data-tema': t });
        this.papeles[`${c}-${t}`] = papel;
        muestras.append(h('div', { clase: 'tal-eb__muestra' }, [h('span', { texto: i ? tx.efOscuro : tx.efClaro }), papel]));
      }
      const secciones = this.armarAjustes(c);
      secciones.animacion.prepend(sw('anillos', tx.efOndas));
      secciones.instruccion.prepend(sw('instruccion', tx.efInstruccion));
      this.secciones[c] = secciones;
      return this.vistas[c] = h('div', { clase: 'tal-eb__cat', role: 'group', 'aria-label': tx.efCategorias[c], 'data-cat': c, hidden: true }, [
        muestras, ...Object.values(secciones)
      ]);
    });
    this.quieto = h('p', { clase: 'tal-ayuda', texto: tx.efQuieto, hidden: true });
    this.error = h('p', { clase: 'tal-nota__error', role: 'alert' });
    const otraVez = h('button', { clase: 'tal-btn', type: 'button', texto: tx.efOtraVez });
    otraVez.addEventListener('click', () => this.pintarTodo());
    const pausa = h('button', { clase: 'tal-btn', type: 'button', texto: tx.efPausa, 'aria-pressed': String(padre.hasAttribute('data-eb-pausa')) });
    pausa.addEventListener('click', () => pausa.setAttribute('aria-pressed', String(padre.toggleAttribute('data-eb-pausa'))));
    const cancelar = h('button', { clase: 'tal-btn', type: 'button', texto: tx.cancelar });
    cancelar.addEventListener('click', () => d.close());
    this.botonGuardar = h('button', { clase: 'tal-btn tal-btn--fuerte', type: 'submit', texto: tx.efGuardar });
    f.append(
      h('div', { clase: 'tal-nota__cabeza' }, [this.titulo = h('h2', { clase: 'tal-ajustes__titulo', id: this.id('t'), tabindex: '-1', texto: tx.efVentana }), h('p', { clase: 'tal-nota__sobre', id: this.id('sobre'), texto: tx.efSobre })]),
      this.soloLeer, h('div', { clase: 'tal-eb__barra' }, [tipo, pestanas]), ...filas,
      this.quieto, this.error,
      h('div', { clase: 'tal-nota__botones' }, [otraVez, pausa, cancelar, this.botonGuardar])
    );
    d.append(f);
    padre.append(d);
    f.addEventListener('submit', (e) => { e.preventDefault(); this.guardar(); });
    /* Escape cierra solo esta ventana: el visor de abajo no se entera */
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); });
    d.addEventListener('close', () => { this.parar(); for (const papel of Object.values(this.papeles)) papel.replaceChildren(); this.alCerrar(); });
  }

  mostrar(seccion = this.seccion || 'animacion') {
    this.seccion = seccion;
    const c = this.categoria.value;
    for (const k of CATEGORIAS_VENTANA) {
      this.vistas[k].hidden = k !== c;
      if (k !== c) this.parar(k);
    }
    for (const [k, b] of Object.entries(this.pestanas)) {
      b.setAttribute('aria-pressed', String(k === seccion));
      this.secciones[c][k].hidden = k !== seccion;
    }
    this.pintar(c);
  }

  armarAjustes(c) {
    const tx = this.tx;
    const rotulo = (texto, campo) => h('label', {}, [h('span', { texto }), campo]);
    const animacion = h('section', { clase: 'tal-eb__ajustes' });
    const instruccion = h('section', { clase: 'tal-eb__ajustes' });
    const panelOndas = h('section', { clase: 'tal-eb__ajustes tal-eb__ondas' });
    const ondas = [1, 2].map((numero) => {
      const ms = h('input', { type: 'number', min: ONDA_MS.min / 1000, max: ONDA_MS.max / 1000, step: .001, required: true });
      const auto = h('input', { type: 'checkbox' });
      const color = h('input', { type: 'color' });
      panelOndas.append(h('fieldset', {}, [
        h('legend', { texto: `${tx.efOnda} ${numero}` }),
        rotulo(tx.efDuracion, ms), rotulo(tx.efColorAuto, auto), rotulo(tx.efColor, color)
      ]));
      auto.addEventListener('change', () => { color.disabled = auto.checked; });
      ms.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ms.blur(); } });
      return { ms, auto, color };
    });
    const ayuda = h('span', { id: this.id(`acento-${c}`), clase: 'tal-eb__acento-ayuda', 'aria-live': 'polite' });
    const acento = h('select', { 'aria-label': tx.efAcento, 'aria-describedby': ayuda.id }, ACENTOS_BOTON.map((v) => h('option', { value: v, texto: tx.efAcentos[v][0] })));
    const intervalo = h('input', { type: 'number', min: BUCLE_SEGUNDOS.min, max: BUCLE_SEGUNDOS.max, step: 1, required: true, 'aria-describedby': this.id(`intervalo-${c}`) });
    intervalo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); intervalo.blur(); } });
    const caja = h('input', { type: 'checkbox', 'aria-describedby': this.id(`caja-${c}`) });
    animacion.append(
      h('div', { clase: 'tal-eb__extras' }, [rotulo(tx.efAcento, acento), ayuda]),
      h('div', { clase: 'tal-eb__extras' }, [rotulo(tx.efIntervalo, intervalo), h('span', { id: this.id(`intervalo-${c}`), texto: tx.efIntervaloAyuda })])
    );
    instruccion.append(
      h('div', { clase: 'tal-eb__extras' }, [rotulo(tx.efCaja, caja), h('span', { id: this.id(`caja-${c}`), texto: tx.efCajaAyuda })])
    );
    acento.addEventListener('change', () => {
      ayuda.textContent = tx.efAcentos[acento.value][1];
      intervalo.disabled = !acento.value;
    });
    for (const panel of [animacion, instruccion, panelOndas]) panel.addEventListener('change', () => this.pintar(c));
    this.ajustes[c] = { ondas, acento, intervalo, caja, ayuda };
    return { animacion, ondas: panelOndas, instruccion };
  }

  codigoDeAjustes(c) {
    const { ondas, acento, intervalo, caja } = this.ajustes[c];
    return codificarOndas(ondas.map(({ ms, auto, color }) => ({
      ms: Math.round(ms.valueAsNumber * 1000),
      color: auto.checked ? '' : color.value
    })), acento.value, caja.checked, intervalo.valueAsNumber);
  }

  /* ---- Abrir: lo que el libro tiene hoy ---- */
  abrir() {
    if (this.guardando) return;
    let botones = null;
    try { botones = this.leer(); } catch (e) { botones = null; }
    if (typeof botones !== 'string') { this.alDecir(this.tx.efSinLibro); return; }
    this.base = botones;
    this.baseOndas = limpiarOndasDeLibro(this.leerOndas());
    const e = deLibro(botones), puede = this.puede() === true;
    for (const c of CATEGORIAS_VENTANA) {
      this.estado[c] = interruptores(e[c]);
      const ajuste = this.ajustes[c], { ondas, acento, caja, segundos } = decodificarOndas(this.baseOndas[c]);
      ajuste.ondas.forEach(({ ms, auto, color }, i) => {
        ms.value = ondas[i].ms / 1000;
        auto.checked = !ondas[i].color;
        color.value = ondas[i].color || '#9a6a1f';
        ms.disabled = auto.disabled = !puede;
        color.disabled = !puede || auto.checked;
      });
      ajuste.acento.value = acento;
      ajuste.intervalo.value = segundos;
      ajuste.intervalo.disabled = !puede || !acento;
      ajuste.ayuda.textContent = this.tx.efAcentos[acento][1];
      ajuste.caja.checked = caja;
      ajuste.acento.disabled = ajuste.caja.disabled = !puede;
      for (const clave of ['instruccion', 'anillos']) {
        const caja = this.interruptores[`${c}-${clave}`];
        caja.checked = this.estado[c][clave];
        caja.disabled = !puede;
      }
    }
    this.soloLeer.hidden = puede;
    this.botonGuardar.disabled = !puede;
    this.quieto.hidden = !quieto();
    this.error.textContent = '';
    if (!this.dialogo.open) this.dialogo.showModal();
    this.mostrar();
    /* En modo lectura, el foco inicial va al título. */
    (puede ? this.categoria : this.titulo).focus();
  }

  /* ---- La muestra: el lector de verdad sobre un botón dibujado ---- */
  parar(c) {
    for (const k of c ? [c] : CATEGORIAS_VENTANA) {
      this.fichas[k] = (this.fichas[k] || 0) + 1;
      const v = this.controles[k];
      if (v) { v.control.parar(); for (const m of v.manos) m.parar(); }
      this.controles[k] = null;
    }
  }

  pintarTodo() { this.pintar(this.categoria.value); }

  /* El botón dibujado de cada papel, y encima las capas que arma el lector con lo que dicen los interruptores de la clase */
  pintar(c) {
    this.parar(c);
    if (!this.dialogo.open || !this.estado[c]) return;
    const ficha = this.fichas[c], texto = this.tx.efBotonDe[c], reposo = quieto();
    this.quieto.hidden = !reposo;
    for (const t of TEMAS) {
      const papel = this.papeles[`${c}-${t}`];
      papel.replaceChildren(h('span', { clase: 'tal-eb__boton', 'data-tema': t, texto }));
    }
    requestAnimationFrame(() => {
      if (ficha !== this.fichas[c] || !this.dialogo.open) return;
      const control = new ControlResalte({ memoria: new Set() }), manos = [], memoria = { tocados: new Set() };
      this.controles[c] = { control, manos };
      const ef = { categoria: c, instruccion: this.estado[c].instruccion, anillos: this.estado[c].anillos && !reposo, brillo: this.estado[c].anillos, aire: true };
      TEMAS.forEach((t, i) => {
        const papel = this.papeles[`${c}-${t}`], boton = papel.firstChild;
        const P = papel.getBoundingClientRect(), B = boton && boton.getBoundingClientRect();
        if (!B || !(P.width > 0) || !(P.height > 0) || !(B.width > 0)) return;
        const L = { x: (B.left - P.left) / P.width, y: (B.top - P.top) / P.height, w: B.width / P.width, h: B.height / P.height };
        /* El botón de verdad de la muestra: transparente, sobre el dibujado. Sin parada de Tab ni nombre: la muestra es solo para mirar. */
        const control_ = h('button', { clase: 'tal-eb__control', type: 'button', tabindex: '-1', 'aria-hidden': 'true' });
        Object.assign(control_.style, { left: `${L.x * 100}%`, top: `${L.y * 100}%`, width: `${L.w * 100}%`, height: `${L.h * 100}%` });
        papel.append(control_);
        const aspecto = { e: 'relleno', f: BOTON[t].f, c: BOTON[t].c, pf: PAPEL[t], fs: 10.5 / P.height, rr: 0.45 * 10.5 / P.height, ob: this.codigoDeAjustes(c) };
        const mano = armarEfecto(document, {
          pg: papel, control: control_, ef, aspecto, L, pw: P.width, ph: P.height, clave: `${c}:${t}`, memoria,
          tl: (k) => this.tx.efLector[k] || '', conRaton, quieto, controlResalte: control, p: i, destino: c === 'pagina' ? 7 : null
        });
        if (!mano) return;
        manos.push(mano);
        control_.addEventListener('click', () => mano.responder(true));
      });
      for (const t of TEMAS) control.mostrar(this.papeles[`${c}-${t}`]);
    });
  }

  /* ---- Guardar los interruptores y ajustes del libro juntos ---- */
  async guardar() {
    if (this.guardando || !this.puede()) return;
    const cadena = cadenaDeInterruptores(this.estado, this.base);
    const ondasBoton = { ...this.baseOndas };
    for (const c of CATEGORIAS_VENTANA) {
      const { ondas, intervalo } = this.ajustes[c];
      const invalido = [...ondas.map(({ ms }) => ms), intervalo].find((campo) => !campo.validity.valid);
      if (invalido) {
        this.categoria.value = c;
        this.mostrar(invalido === intervalo ? 'animacion' : 'ondas');
        invalido.reportValidity();
        return;
      }
      const codigo = this.codigoDeAjustes(c);
      if (codigo) ondasBoton[c] = codigo;
      else delete ondasBoton[c];
    }
    /* Sin cambios no hay nada que guardar: solo se cierra (no se toca el libro) */
    if (cadena === this.base && CATEGORIAS_VENTANA.every((c) => ondasBoton[c] === this.baseOndas[c])) {
      if (this.dialogo.open) this.dialogo.close();
      return;
    }
    let bien = false;
    this.guardando = true;
    this.botonGuardar.disabled = true;
    this.error.textContent = '';
    try { bien = (await this.alGuardar(cadena, ondasBoton)) === true; } catch (e) { bien = false; }
    this.guardando = false;
    this.botonGuardar.disabled = false;
    if (!bien) { this.error.textContent = this.tx.efNoGuardo; return; }
    if (this.dialogo.open) this.dialogo.close();
    this.alDecir(this.tx.efGuardado);
  }

  /* Cerrar el visor con la ventana abierta */
  cerrar() { if (this.dialogo.open) this.dialogo.close(); }
}
