/* «EFECTOS…» DE LOS BOTONES: como avisa cada botón del libro que se puede tocar y qué hace (etapa E3 de
   pendientes/efectos-botones/plan-2026-12-08.md). Una sola ventana, para todo el libro, con dos interruptores por clase de botón
   (copiar un texto, copiar un prompt, abrir una página web):
     - «Instrucción»: la frase que dice qué hace («Haz clic para copiar»). Si el botón es muy ancho, el PDF le deja un renglón de aire debajo.
     - «Ondas y brillo»: dos anillos de oro que salen CADA vez que llega la página, y un brillo dorado quieto y suave alrededor del botón (un solo
       interruptor para las dos cosas).
   Los dos nacen encendidos. Por categoría se puede elegir cómo se ven las dos ondas, una señal en bucle y una caja para la instrucción.
   Se guarda como `ConfigPagina.notas.botones`: cuatro cifras 0-3, una por clase (lector/efectoBoton.js). «Ir a una página» (etapa E5) todavía no se ofrece.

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
const CATEGORIAS_VENTANA = ['texto', 'prompt', 'web'];
const TEMAS = ['claro', 'oscuro'];
/* El papel y el boton dibujado de cada tema: los mismos colores del lector (papel claro de siempre, y el verde oscuro de las pruebas) */
const PAPEL = { claro: '#fbf8f1', oscuro: '#1d2e1f' };
const BOTON = { claro: { f: '#263b28', c: '#f1efe9' }, oscuro: { f: '#e8e4d8', c: '#1b261e' } };
const MUESTRA_ALTO = 76;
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
    /* Una sola cabeza para toda la tabla: el titulo de cada interruptor y su ayuda, escritos UNA vez (los dos interruptores de cada clase la
       citan con aria-describedby). Cada fila es una clase: su nombre, los dos interruptores y la muestra sobre los dos papeles. */
    const columna = (clave, rotulo, ayuda) => h('div', { clase: 'tal-eb__col' }, [h('span', { clase: 'tal-eb__titulo', texto: rotulo }), h('span', { clase: 'tal-eb__ayuda', id: this.id('ayuda-' + clave), texto: ayuda })]);
    const cabeza = h('div', { clase: 'tal-eb__cabeza' }, [
      h('span', { clase: 'tal-eb__esquina', 'aria-hidden': 'true' }),
      columna('instruccion', tx.efInstruccion, tx.efInstruccionAyuda),
      columna('anillos', tx.efOndas, tx.efOndasAyuda),
      h('div', { clase: 'tal-eb__col tal-eb__col--muestra', 'aria-hidden': 'true' }, [h('span', { clase: 'tal-eb__titulo', texto: tx.efMuestra }), h('span', { clase: 'tal-eb__ayuda tal-eb__temas' }, [h('span', { texto: tx.efClaro }), h('span', { texto: tx.efOscuro })])])
    ]);
    const filas = CATEGORIAS_VENTANA.map((c) => {
      const sw = (clave, rotulo) => {
        const idRotulo = this.id(`${c}-${clave}-r`);
        const caja = h('input', { type: 'checkbox', role: 'switch', clase: 'tal-eb__caja', 'aria-labelledby': idRotulo, 'aria-describedby': this.id('ayuda-' + clave) });
        caja.addEventListener('change', () => { this.estado[c][clave] = caja.checked; this.pintar(c); });
        /* Enter en un interruptor lo cambia (como Espacio) y NO envia el formulario: Guardar es solo del boton */
        caja.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!caja.disabled) caja.click(); } });
        this.interruptores[`${c}-${clave}`] = caja;
        return h('label', { clase: 'tal-eb__sw' }, [caja, h('span', { clase: 'tal-eb__pieza', 'aria-hidden': 'true' }), h('span', { clase: 'tal-eb__rotulo', id: idRotulo, texto: rotulo })]);
      };
      const muestras = h('div', { clase: 'tal-eb__muestras', 'aria-hidden': 'true' });
      for (const t of TEMAS) {
        const papel = h('div', { clase: 'tal-eb__papel', 'data-tema': t });
        this.papeles[`${c}-${t}`] = papel;
        muestras.append(papel);
      }
      return h('div', { clase: 'tal-eb__cat', role: 'group', 'aria-labelledby': this.id(`n-${c}`), 'data-cat': c }, [
        h('span', { clase: 'tal-eb__nombre', id: this.id(`n-${c}`), texto: tx.efCategorias[c] }),
        sw('instruccion', tx.efInstruccion), sw('anillos', tx.efOndas),
        muestras, this.armarAjustes(c)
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
      this.soloLeer, cabeza, ...filas,
      h('p', { clase: 'tal-ayuda', 'aria-hidden': 'true', texto: tx.efProbar }), this.quieto, this.error,
      h('div', { clase: 'tal-nota__botones' }, [otraVez, pausa, cancelar, this.botonGuardar])
    );
    d.append(f);
    padre.append(d);
    f.addEventListener('submit', (e) => { e.preventDefault(); this.guardar(); });
    /* Escape cierra solo esta ventana: el visor de abajo no se entera */
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); });
    d.addEventListener('close', () => { this.parar(); for (const papel of Object.values(this.papeles)) papel.replaceChildren(); this.alCerrar(); });
  }

  armarAjustes(c) {
    const tx = this.tx;
    const rotulo = (texto, campo) => h('label', {}, [h('span', { texto }), campo]);
    const detalles = h('details', { clase: 'tal-eb__ajustes' }, [
      h('summary', { texto: tx.efPersonalizar, 'aria-label': `${tx.efPersonalizar} · ${tx.efCategorias[c]}` }),
      h('p', { clase: 'tal-ayuda', texto: tx.efPersonalizarAyuda })
    ]);
    const ondas = [1, 2].map((numero) => {
      const ms = h('input', { type: 'number', min: ONDA_MS.min / 1000, max: ONDA_MS.max / 1000, step: .001, required: true });
      const auto = h('input', { type: 'checkbox' });
      const color = h('input', { type: 'color' });
      detalles.append(h('fieldset', {}, [
        h('legend', { texto: `${tx.efOnda} ${numero}` }),
        rotulo(tx.efDuracion, ms), rotulo(tx.efColorAuto, auto), rotulo(tx.efColor, color)
      ]));
      auto.addEventListener('change', () => { color.disabled = auto.checked; });
      ms.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ms.blur(); } });
      return { ms, auto, color };
    });
    const ayuda = h('span', { id: this.id(`acento-${c}`), clase: 'tal-eb__acento-ayuda', 'aria-live': 'polite' });
    const acento = h('select', { 'aria-describedby': ayuda.id }, ACENTOS_BOTON.map((v) => h('option', { value: v, texto: tx.efAcentos[v][0] })));
    const intervalo = h('input', { type: 'number', min: BUCLE_SEGUNDOS.min, max: BUCLE_SEGUNDOS.max, step: 1, required: true, 'aria-describedby': this.id(`intervalo-${c}`) });
    intervalo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); intervalo.blur(); } });
    const caja = h('input', { type: 'checkbox', 'aria-describedby': this.id(`caja-${c}`) });
    detalles.append(
      h('div', { clase: 'tal-eb__extras' }, [rotulo(tx.efAcento, acento), ayuda]),
      h('div', { clase: 'tal-eb__extras' }, [rotulo(tx.efIntervalo, intervalo), h('span', { id: this.id(`intervalo-${c}`), texto: tx.efIntervaloAyuda })]),
      h('div', { clase: 'tal-eb__extras' }, [rotulo(tx.efCaja, caja), h('span', { id: this.id(`caja-${c}`), texto: tx.efCajaAyuda })])
    );
    acento.addEventListener('change', () => {
      ayuda.textContent = tx.efAcentos[acento.value][1];
      intervalo.disabled = !acento.value;
    });
    detalles.addEventListener('change', () => this.pintar(c));
    this.ajustes[c] = { ondas, acento, intervalo, caja, ayuda, detalles };
    return detalles;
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
    this.pintarTodo();
    /* Solo para mirar los interruptores no se pueden enfocar: el foco va al titulo de la ventana */
    (puede ? this.interruptores['texto-instruccion'] : this.titulo).focus();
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

  pintarTodo() { for (const c of CATEGORIAS_VENTANA) this.pintar(c); }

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
      const ef = { categoria: c, instruccion: this.estado[c].instruccion, anillos: this.estado[c].anillos && !reposo, brillo: this.estado[c].anillos };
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
          tl: (k) => this.tx.efLector[k] || '', conRaton, quieto, controlResalte: control, p: i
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
      const { ondas, intervalo, detalles } = this.ajustes[c];
      const invalido = [...ondas.map(({ ms }) => ms), intervalo].find((campo) => !campo.validity.valid);
      if (invalido) {
        detalles.open = true;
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
