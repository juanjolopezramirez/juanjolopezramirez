/* LA VENTANA DE UNA NOTA: «Definición» o «Referencia bíblica» sobre las letras elegidas (marcas de nodos/notas.js).

   Se abre con los dos botones de «Insertar» (`data-b-nota`), con Ctrl+Mayús+D / Ctrl+Mayús+E, o tocando una nota que ya
   esta (entonces cambia o se quita). Se arma aqui, nodo por nodo: lo escrito entra siempre como texto (textContent), nunca
   como HTML. Lo que se guarda pasa por la misma regla que el lector (notasLibro.js → limpiarNota).

   - Definicion: la palabra (sale de lo elegido), lo que significa, de donde viene (APA por partes, con su vista en vivo, o
     escrita a mano) y la letra de la palabra y la de la explicacion (solo las de FUENTES_NOTA, cada una vista en su letra).
   - Cita: se lee de lo elegido (biblia/referencias.js); se puede corregir. Muestra el texto (RV1909 en un libro en español,
     WEB en uno en ingles) y deja elegir «Mi versión recomendada para leer», que el libro recuerda (la que mas usan sus citas).
     Si lo elegido trae varias («Jeremías 1:4-5 y el Salmo 139»), ofrece «Marcar 2 referencias»: una nota sobre cada una (cada
     una se llama con su referencia entera: «Mateo 4:3», aunque en el texto diga «y 4:3»).
     «Letra de los versículos (todo el libro)»: UNA para todas las citas del libro (ConfigPagina.notas.letraVersos), elegida
     aqui mismo; cada opcion se ve en su letra y el texto de muestra la usa. Se guarda al cambiarla, como los otros ajustes
     del libro; sin elegir, el PDF lleva la de los libros nuevos (notasLibro.letraDeVersos).
   - «Estilo de las notas…» (EstiloNotas.js): colores por tema y efectos de todas las notas del libro, con la letra de los
     versiculos. Su boton va en «Nota ▾» y aqui abajo; necesita `notasLibro()` y `alNotasLibro(parche)`.
   - MODO «AREA» (abrirArea): la misma ventana para una nota sobre una pagina de PDF o de diseño (NotaArea.js, AreaNota.js).
     No hay letras elegidas: arriba se elige que es (Definición o Referencia bíblica) y se llenan los mismos campos. Al poner,
     el area nace en el centro de la hoja (o se cambia la que ya estaba), en un solo Ctrl+Z, y queda elegida para llevarla
     encima del versiculo o la palabra. Se abre con «Nota ▾» si hay una pagina libre elegida (`hojaLibre()`), con doble clic o
     Enter sobre el area, o con «Editar la nota» del panel (evento EVENTO_AREA). */
import { Selector } from './Selector.js';
import { cargarFuente } from './Fuentes.js';
import { EVENTO_AVISO, EVENTO_NOTA, notaEnCursor } from './nodos/notas.js';
import { citaEscrita, citasDeSeleccion, hrefsDeNotas, letraDeVersos, marcaDeNota, notaDeMarca, SELECCION_MAX, textoConMapa, versionDelLibro } from '../../../../contenido/taller/notasLibro.js';
import { enlaceDeNota, FUENTES_NOTA, limpiarNota, TOPES } from '../../../../lector/notaEnPdf.js';
import { referenciaAPA, NOMBRE_VERSION, versionDeIdioma } from '../../../../lector/notaTexto.js';
import { deCanonica, rotulo } from '../../../../biblia/referencias.js';
import { cargarPasaje, limitarVersos } from '../../../../biblia/cargar.js';
import { textoParaLeer } from '../../../../biblia/mostrar.js';
import { familiaCss } from '../../../../contenido/taller/fuentes.js';
import { estiloDeNotas, pesosDeLibro } from '../../../../contenido/taller/notasLibro.js';
import { pesoMasCercano } from '../../../../lector/notaEnPdf.js';
import { EstiloNotas, pedirConPesos } from './EstiloNotas.js';
import { EVENTO_AREA } from './AreaNota.js';
import { cajaNuevaNota } from '../../../../contenido/taller/NotaArea.js';
import { claveDe, datosDe, entradasDe, firmaDe, libresDe, marcarLibres, sincronizar } from '../../../../contenido/taller/boveda.js';
import { Boveda } from './Boveda.js';

/* Las versiones que se ofrecen (Bible Gateway las conoce por estas siglas) */
export const VERSIONES_RECOMENDADAS = Object.freeze({
  es: [['NVI', 'Nueva Versión Internacional'], ['RVR1960', 'Reina-Valera 1960'], ['LBLA', 'La Biblia de las Américas'], ['NBLA', 'Nueva Biblia de las Américas'],
    ['NTV', 'Nueva Traducción Viviente'], ['DHH', 'Dios Habla Hoy'], ['RVA-2015', 'Reina Valera Actualizada'], ['TLA', 'Traducción en Lenguaje Actual']],
  en: [['NIV', 'New International Version'], ['ESV', 'English Standard Version'], ['KJV', 'King James Version'], ['NLT', 'New Living Translation'],
    ['NASB', 'New American Standard Bible'], ['CSB', 'Christian Standard Bible'], ['NKJV', 'New King James Version']]
});
const VERSOS_VISTA = 8;
/* Letras de ojo chico: en la muestra, mas cuerpo (como en la hoja del lector, base.css) */
const LETRAS_GRANDES = new Set(['estonia', 'petemoss']);
const ESPERA_MS = 220;

const poner = (t, datos) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (datos && datos[k] !== undefined ? String(datos[k]) : m));
function h(tag, attrs = {}, hijos = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texto') e.textContent = v;
    else if (k === 'clase') e.className = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(hijos)) if (c) e.append(c);
  return e;
}
let cuenta = 0;
const id = (s) => `tal-nota-${s}-${cuenta}`;
/* Lo que dice una definicion escrita o de la Bóveda, para compararlas: la referencia por partes vacia cuenta como ninguna */
const firmaEscrita = (n, t) => {
  const r = n.r && typeof n.r === 'object' && Object.values(n.r).some((v) => String(v || '').trim()) ? n.r : null;
  return firmaDe({ t, d: String(n.d || '').trim(), r, rf: r ? '' : String(n.rf || '').trim() });
};
const recortar = (s, tope) => { const l = Array.from(String(s || '').replace(/\s+/g, ' ').trim()); return l.length > tope ? l.slice(0, tope).join('').trim() : l.join(''); };

export class NotaEditor {
  /* `raiz`: la cinta (tiene los botones). `editor()`: el editor del capitulo activo. `idioma()`: el del libro. `fuenteLibro()`:
     la letra del cuerpo. `contenidos()`: el JSON de cada capitulo abierto. `alDecir(t)`: lo dice la mesa.
     `letraVersos()`: la letra de los versiculos del libro ('' sin elegir). `alLetraVersos(id)`: la guarda en el libro.
     `notasLibro()`: ConfigPagina.notas del libro (o null). `alNotasLibro(parche)`: pone el parche en `pagina.notas` y guarda.
     `hojaLibre()`: la pagina libre elegida en la mesa (HojaLibre), o null: con una, «Nota ▾» pone un area en ella. */
  /* `editores()`: los editores de todos los capitulos, en el orden del libro (la Bóveda de palabras, boveda.js). Sin el, cada
     definicion es suya, como antes. */
  constructor(raiz, { tx, editor, idioma, fuenteLibro, contenidos, alDecir, letraVersos = null, alLetraVersos = null, notasLibro = null, alNotasLibro = null, hojaLibre = null, editores = null }) {
    Object.assign(this, { raiz, tx, editor, idioma, fuenteLibro, contenidos, alDecir, letraVersos, alLetraVersos, notasLibro, alNotasLibro, hojaLibre, editores });
    this.recorrido = null;
    this.siguiente = null;
    cuenta++;
    this.turno = 0;
    this.armar();
    /* «Estilo de las notas…»: solo si el Taller sabe leer y guardar `pagina.notas` */
    if (notasLibro && alNotasLibro) {
      this.estilo = new EstiloNotas({
        tx, menu: raiz.querySelector('[data-b-nota="citaBiblica"]'), padre: this.dialogo.parentNode,
        leer: () => this.notasLibro(), alGuardar: (p) => this.alNotasLibro(p), alDecir: (t) => this.alDecir(t),
        /* Si se cambio la letra de los versiculos con la ventana de una referencia abierta, esta la muestra */
        alCerrar: () => {
          if (!this.dialogo.open || !this.objetivo) return;
          if (this.objetivo.tipo === 'citaBiblica') { this.fv.value = this.letraDelLibro(); this.pintarLetraVersos(); } else this.pintarLetras();
        }
      });
      this.bEstilo.hidden = false;
      this.ayudaLetras.hidden = false;
      this.quitar.style.marginRight = '0';
    }
    /* «Bóveda de palabras…» en «Nota ▾», despues de «Estilo de las notas…» */
    if (editores) {
      const tras = (this.estilo && this.estilo.botonMenu) || raiz.querySelector('[data-b-nota="citaBiblica"]');
      this.boveda = new Boveda({ tx, notas: this, menu: tras, padre: this.dialogo.parentNode });
    }
    raiz.querySelectorAll('[data-b-nota]').forEach((b) => b.addEventListener('click', () => this.desdeBoton(b.dataset.bNota)));
    /* La marca avisa (clic o teclas) desde el texto del capitulo */
    document.addEventListener(EVENTO_NOTA, (e) => { if (e.detail && e.detail.editor) this.abrir(e.detail.editor, e.detail.tipo, e.detail); });
    /* Un area de una pagina libre pide su ventana (doble clic, Enter o el panel) */
    document.addEventListener(EVENTO_AREA, (e) => { if (e.detail && e.detail.hoja) this.abrirArea(e.detail); });
    /* Lo ultimo que tuvo el foco en la mesa: una pagina libre o el texto de un capitulo. «Nota ▾» pone un area SOLO si fue una
       pagina libre: con palabras elegidas en el texto, la nota es siempre del texto, aunque la mesa recuerde una pagina. */
    this.ultimoFoco = '';
    document.addEventListener('focusin', (e) => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      if (t.closest('.pag-libre-ed')) this.ultimoFoco = 'hoja';
      else if (t.closest('.ProseMirror')) this.ultimoFoco = 'texto';
    });
    /* Un enlace que no se pudo poner porque alli hay una nota: se dice, no se calla */
    document.addEventListener(EVENTO_AVISO, (e) => { if (e.detail && this.tx[e.detail.clave]) this.alDecir(this.tx[e.detail.clave]); });
  }

  /* ---- La ventana, una sola vez ---- */
  armar() {
    const tx = this.tx;
    const d = this.dialogo = h('dialog', { clase: 'tal-ajustes tal-nota', 'aria-labelledby': id('titulo'), 'aria-describedby': id('sobre') });
    const f = this.form = h('form', { clase: 'tal-nota__caja', novalidate: true });
    this.titulo = h('h2', { clase: 'tal-ajustes__titulo', id: id('titulo') });
    this.sobre = h('p', { clase: 'tal-nota__sobre', id: id('sobre') });
    /* Solo en el modo «area»: que clase de nota es */
    this.bClaseD = h('button', { clase: 'tal-seg__op', type: 'button', 'aria-pressed': 'true', texto: tx.notaDef });
    this.bClaseC = h('button', { clase: 'tal-seg__op', type: 'button', 'aria-pressed': 'false', texto: tx.notaCita });
    this.bClaseD.addEventListener('click', () => this.cambiarClase('definicion'));
    this.bClaseC.addEventListener('click', () => this.cambiarClase('citaBiblica'));
    this.cajaClase = h('div', { clase: 'tal-seg tal-nota__seg tal-nota__clase', role: 'group', 'aria-label': tx.notaAreaClase || tx.notaMenu, hidden: true }, [this.bClaseD, this.bClaseC]);

    /* Definicion */
    const campo = (etiqueta, control, clase = '') => h('label', { clase: `tal-nota__campo ${clase}`.trim() }, [h('span', { texto: etiqueta }), control]);
    this.palabra = h('input', { clase: 'tal-nota__entrada tal-nota__palabra', maxlength: TOPES.t, autocomplete: 'off', spellcheck: 'true' });
    this.texto = h('textarea', { clase: 'tal-nota__entrada tal-nota__area', maxlength: TOPES.d, rows: 4, spellcheck: 'true' });
    this.modo = 'partes';
    this.bPartes = h('button', { clase: 'tal-seg__op', type: 'button', 'aria-pressed': 'true', texto: tx.ndPorPartes });
    this.bMano = h('button', { clase: 'tal-seg__op', type: 'button', 'aria-pressed': 'false', texto: tx.ndAMano });
    this.bPartes.addEventListener('click', () => this.ponerModo('partes'));
    this.bMano.addEventListener('click', () => this.ponerModo('mano'));
    const P = this.partes = {
      a: h('input', { clase: 'tal-nota__entrada', maxlength: TOPES.parte, autocomplete: 'off' }),
      y: h('input', { clase: 'tal-nota__entrada', maxlength: 20, autocomplete: 'off', inputmode: 'numeric' }),
      ti: h('input', { clase: 'tal-nota__entrada', maxlength: TOPES.parte, autocomplete: 'off' }),
      f: h('input', { clase: 'tal-nota__entrada', maxlength: TOPES.parte, autocomplete: 'off' }),
      u: h('input', { clase: 'tal-nota__entrada', maxlength: TOPES.u, autocomplete: 'off', spellcheck: 'false', type: 'url', placeholder: tx.ndUrlAyuda })
    };
    this.cajaPartes = h('div', { clase: 'tal-nota__partes' }, [
      campo(tx.ndAutor, P.a), campo(tx.ndAnio, P.y), campo(tx.ndObra, P.ti, 'tal-nota__ancho'), campo(tx.ndFuente, P.f, 'tal-nota__ancho'), campo(tx.ndUrl, P.u, 'tal-nota__ancho')
    ]);
    this.escrita = h('textarea', { clase: 'tal-nota__entrada tal-nota__area tal-nota__area--corta', maxlength: TOPES.rf, rows: 2 });
    this.cajaMano = campo(tx.ndEscrita, this.escrita);
    this.cajaMano.hidden = true;
    this.vista = h('p', { clase: 'tal-nota__vista', 'aria-live': 'polite' });
    const ref = h('fieldset', { clase: 'tal-nota__grupo' }, [
      h('legend', { texto: tx.ndReferencia }),
      h('div', { clase: 'tal-seg tal-nota__seg', role: 'group', 'aria-label': tx.ndReferencia }, [this.bPartes, this.bMano]),
      this.cajaPartes, this.cajaMano,
      h('div', { clase: 'tal-nota__vista-caja' }, [h('span', { clase: 'tal-nota__rotulo', texto: tx.ndVista }), this.vista])
    ]);
    const opcionesFuente = (etiqueta) => {
      const s = h('select', { clase: 'tal-ctl', 'aria-label': etiqueta });
      s.append(h('option', { value: '', texto: tx.ndLaDelLibro }), ...Object.entries(FUENTES_NOTA).map(([k, v]) => h('option', { value: k, texto: v.familia })));
      return s;
    };
    this.ft = opcionesFuente(tx.ndLetraPalabra);
    this.fd = opcionesFuente(tx.ndLetraTexto);
    /* La letra de la palabra sin elegir es la que el libro puso para todas sus definiciones («Estilo de las notas») */
    if (this.ft.options[0]) this.ft.options[0].textContent = tx.ndLetraTodas;
    const letras = h('div', { clase: 'tal-nota__letras' }, [campo(tx.ndLetraPalabra, this.ft), campo(tx.ndLetraTexto, this.fd)]);
    this.ayudaLetras = h('p', { clase: 'tal-ayuda', texto: tx.ndLetraLibroAyuda, hidden: true });
    /* La Bóveda de palabras: lo que ya sabe de esta palabra (se llenó sola, cuantas veces esta, cuantas sin marcar) */
    this.avisoTexto = h('p', { clase: 'tal-ayuda tal-nota__boveda-texto' });
    this.bUsarBoveda = h('button', { clase: 'tal-btn', type: 'button', texto: tx.ndUsarBoveda, hidden: true });
    this.bUsarBoveda.addEventListener('click', () => { const e = this.entradaDe(); if (e) { this.llenar(e.base); this.prellenada = true; this.clavePrellenada = e.clave; this.mirarBoveda(); this.texto.focus(); } });
    this.avisoBoveda = h('div', { clase: 'tal-nota__boveda', 'aria-live': 'polite', hidden: true }, [this.avisoTexto, this.bUsarBoveda]);
    const marcable = (etiqueta) => { const c = h('input', { type: 'checkbox' }), t = h('span', { texto: etiqueta }); return [c, t, h('label', { clase: 'tal-nota__marca' }, [c, t])]; };
    let cajaSolo;
    [this.soloAqui, , cajaSolo] = marcable(tx.ndSoloAqui);
    [this.marcarTambien, this.marcarTambienTexto, this.cajaTambien] = marcable('');
    this.cajaSolo = cajaSolo;
    this.soloAqui.addEventListener('change', () => this.mirarBoveda());
    this.palabra.addEventListener('input', () => { clearTimeout(this.relojBoveda); this.relojBoveda = setTimeout(() => this.mirarBoveda(), ESPERA_MS); });
    this.parteD = h('div', { clase: 'tal-nota__parte' }, [campo(tx.ndPalabra, this.palabra), this.avisoBoveda, h('div', { clase: 'tal-nota__marcas' }, [this.cajaTambien, this.cajaSolo]), campo(tx.ndTexto, this.texto), ref, h('div', {}, [letras, this.ayudaLetras])]);

    /* Cita */
    this.cita = h('input', { clase: 'tal-nota__entrada', maxlength: 120, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': id('cita-ayuda') });
    this.citaAyuda = h('p', { clase: 'tal-ayuda', id: id('cita-ayuda'), texto: tx.ncCitaAyuda });
    this.cajaCita = h('div', { clase: 'tal-nota__campo-solo' }, [campo(tx.ncCita, this.cita), this.citaAyuda]);
    this.varias = h('div', { clase: 'tal-nota__varias', hidden: true });
    this.pasaje = h('blockquote', { clase: 'tal-nota__versos' });
    this.pie = h('figcaption', { clase: 'tal-nota__pie' });
    this.figura = h('figure', { clase: 'tal-nota__pasaje', 'aria-live': 'polite' }, [this.pasaje, this.pie]);
    this.version = h('select', { clase: 'tal-ctl', 'aria-label': tx.ncVersion });
    /* La letra de los versiculos: solo la lista fija, sin «la del libro» (el PDF siempre dice cual) */
    this.fv = h('select', { clase: 'tal-ctl', 'aria-label': tx.ncLetraVersos });
    this.fv.append(...Object.entries(FUENTES_NOTA).map(([k, v]) => h('option', { value: k, texto: v.familia })));
    this.parteC = h('div', { clase: 'tal-nota__parte' }, [this.cajaCita, this.varias, this.figura, campo(tx.ncVersion, this.version), campo(tx.ncLetraVersos, this.fv)]);

    /* Abajo */
    this.error = h('p', { clase: 'tal-nota__error', role: 'alert' });
    this.quitar = h('button', { clase: 'tal-btn tal-nota__quitar', type: 'button', texto: tx.notaQuitar });
    this.bEstilo = h('button', { clase: 'tal-btn', type: 'button', texto: tx.enAbrir, title: tx.enAyuda, hidden: true });
    /* A la izquierda, despues de «Quitar la nota» (que deja de empujar): lo destructivo y lo del libro, lejos de «Poner» */
    this.bEstilo.style.marginRight = 'auto';
    this.bEstilo.addEventListener('click', () => { if (this.estilo) this.estilo.abrir(); });
    this.cancelar = h('button', { clase: 'tal-btn', type: 'button', texto: tx.cancelar });
    /* «Una por una» (la Bóveda): saltar esta vez y pasar a la siguiente sin marcar */
    this.saltar = h('button', { clase: 'tal-btn', type: 'button', texto: tx.bvSaltar, hidden: true });
    this.saltar.addEventListener('click', () => { this.siguiente = () => this.pasoRecorrido(); d.close(); });
    this.listo = h('button', { clase: 'tal-btn tal-btn--fuerte', type: 'submit' });
    f.append(h('div', { clase: 'tal-nota__cabeza' }, [this.titulo, this.sobre]), this.cajaClase, this.parteD, this.parteC, this.error, h('div', { clase: 'tal-nota__botones' }, [this.quitar, this.bEstilo, this.cancelar, this.saltar, this.listo]));
    d.append(f);
    (this.raiz.closest('[data-tal-mesa]') || document.body).append(d);

    /* Los selectores del Taller, cada letra vista en su letra */
    this.selFt = new Selector(this.ft, { fuenteDe: (v) => this.cssDe(v, { titulo: true }) });
    this.selFd = new Selector(this.fd, { fuenteDe: (v) => this.cssDe(v) });
    this.selFv = new Selector(this.fv, { fuenteDe: (v) => this.cssDe(v) });
    this.selVersion = null;

    f.addEventListener('submit', (e) => { e.preventDefault(); this.aceptar(); });
    this.cancelar.addEventListener('click', () => d.close());
    this.quitar.addEventListener('click', () => this.quitarNota());
    /* Despues de cerrar: en «Una por una», la siguiente (si se puso o se salto); si no, el recorrido termina */
    d.addEventListener('close', () => {
      this.alCerrar();
      const sig = this.siguiente;
      this.siguiente = null;
      if (sig) sig(); else this.recorrido = null;
    });
    /* Ctrl+Enter en un cuadro de varias lineas tambien guarda */
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.aceptar(); } });
    for (const c of [this.palabra, this.texto, ...Object.values(P), this.escrita]) c.addEventListener('input', () => { c.removeAttribute('aria-invalid'); this.pintarVista(); });
    this.ft.addEventListener('change', () => this.pintarLetras());
    this.fd.addEventListener('change', () => this.pintarLetras());
    this.fv.addEventListener('change', () => this.cambiarLetraVersos());
    this.cita.addEventListener('input', () => { this.citaEditada = true; this.cita.removeAttribute('aria-invalid'); this.leerCita(); });
  }

  cssDe(v, { titulo = false } = {}) {
    if (v && FUENTES_NOTA[v]) return FUENTES_NOTA[v].css;
    /* La palabra sin letra propia: la de todas las definiciones del libro, o la de siempre */
    if (titulo) {
      let n = null;
      try { n = this.notasLibro ? this.notasLibro() : null; } catch { n = null; }
      const t = n && n.tituloDef;
      return t && FUENTES_NOTA[t] ? FUENTES_NOTA[t].css : '"Young Serif", Georgia, serif';
    }
    const l = this.fuenteLibro && this.fuenteLibro();
    return l ? familiaCss(l) : '';
  }

  ponerModo(m) {
    this.modo = m;
    this.bPartes.setAttribute('aria-pressed', String(m === 'partes'));
    this.bMano.setAttribute('aria-pressed', String(m === 'mano'));
    this.cajaPartes.hidden = m !== 'partes';
    this.cajaMano.hidden = m !== 'mano';
    this.pintarVista();
  }

  /* Las letras que no trae el sitio se piden al usarse (y al abrir, para verlas en la lista) */
  cargarLetras() {
    for (const v of Object.values(FUENTES_NOTA)) if (!v.sitio) cargarFuente(v.familia);
    for (const id of Object.keys(FUENTES_NOTA)) pedirConPesos(id);
  }
  pintarLetras() {
    this.palabra.style.fontFamily = this.cssDe(this.ft.value, { titulo: true });
    this.texto.style.fontFamily = this.cssDe(this.fd.value);
    /* El grosor del libro («Estilo de las notas») sobre la letra que de verdad usa ESTA definicion: el mas cercano que ella
       tenga; con una letra de un solo grosor, ninguno (como en el lector) */
    const n = this.libroNotas(), p = pesosDeLibro(n && n.pesos);
    const ft = this.ft.value || (n && n.tituloDef) || 'young-serif';
    this.palabra.style.fontWeight = String(pesoMasCercano(ft, p[2]) || '');
    this.texto.style.fontWeight = String(pesoMasCercano(this.fd.value, p[3]) || '');
  }
  libroNotas() {
    try { return this.notasLibro ? this.notasLibro() : null; } catch { return null; }
  }

  /* ---- Abrir ---- */
  desdeBoton(tipo) {
    /* Con una pagina libre elegida, la nota es un area sobre ella (la elegida, si es un area; si no, una nueva) */
    const hoja = this.hojaLibre ? this.hojaLibre() : null;
    if (hoja && this.ultimoFoco === 'hoja' && !hoja.bloqueada && hoja.hoja && hoja.hoja.isConnected) {
      const o = hoja.objeto();
      this.abrirArea({ hoja, id: o && o.tipo === 'nota' ? o.id : '', tipo });
      return;
    }
    const ed = this.editor();
    if (!ed || !ed.isEditable) { this.alDecir(this.tx.notaNoAqui); return; }
    const s = ed.state.selection;
    const ya = notaEnCursor(ed.state, tipo);
    if (ya) { this.abrir(ed, tipo, ya); return; }
    if (s.empty) { this.alDecir(this.tx.notaSinSeleccion); return; }
    this.abrir(ed, tipo, { desde: s.from, hasta: s.to });
  }

  /* El texto elegido, letra por letra con su lugar: lo que no es texto (una formula) o un salto de bloque corta */
  textoDe(doc, desde, hasta) {
    const trozos = [];
    let bloques = 0;
    doc.nodesBetween(desde, hasta, (n, pos) => {
      if (n.isTextblock) { if (bloques++) trozos.push({ corte: true }); return true; }
      if (n.isText) { const a = Math.max(desde, pos), b = Math.min(hasta, pos + n.nodeSize); if (b > a) trozos.push({ texto: n.text.slice(a - pos, b - pos), pos: a }); return false; }
      if (n.isInline) { trozos.push({ corte: true }); return false; }
      return true;
    });
    return textoConMapa(trozos);
  }

  /* `entrada`: la base de una palabra de la Bóveda que se pone aqui («Poner aquí», «Una por una»): llena la ventana con ella */
  abrir(editor, tipo, { desde, hasta, attrs, entrada = null } = {}) {
    if (!editor || !editor.isEditable || (tipo !== 'definicion' && tipo !== 'citaBiblica')) return;
    const doc = editor.state.doc;
    if (!Number.isInteger(desde) || !Number.isInteger(hasta) || hasta <= desde || hasta > doc.content.size) { this.alDecir(this.tx.notaSinSeleccion); return; }
    const $d = doc.resolve(desde);
    if (!$d.parent.inlineContent && !doc.resolve(Math.min(desde + 1, doc.content.size)).parent.inlineContent) { this.alDecir(this.tx.notaNoAqui); return; }
    if (this.dialogo.open) this.dialogo.close();
    /* Una seleccion enorme (mas de SELECCION_MAX letras) no se recorre letra por letra: sin citas halladas, sin palabra */
    const sel = hasta - desde > SELECCION_MAX ? { texto: '', mapa: [] } : this.textoDe(doc, desde, hasta);
    const corto = doc.textBetween(desde, Math.min(hasta, desde + 200), ' ', ' ');
    const leido = attrs ? notaDeMarca({ type: tipo, attrs }) : null;
    /* Como era la nota (su palabra y si era «Solo aquí»): al guardar, su palabra vieja tambien se pone al dia en todo el libro.
       Con una `entrada` de la Bóveda puesta a proposito, no: la palabra de antes no se toca. */
    const soloVieja = !!(attrs && attrs.s === 1);
    const claveVieja = leido && !entrada && !soloVieja ? claveDe(leido.t) : '';
    this.objetivo = { editor, tipo, desde, hasta, existe: !!leido, sel, soloVieja, claveVieja, entrada };
    this.cajaClase.hidden = true;
    this.error.textContent = '';
    this.titulo.textContent = tipo === 'definicion' ? this.tx.notaDef : this.tx.notaCita;
    const r = this.recorrido;
    this.sobre.textContent = r && tipo === 'definicion' ? poner(this.tx.bvDeTotal, { i: r.i, n: r.n }) : poner(this.tx.notaSobre, { t: recortar(corto, 60) + (hasta - desde > 200 ? '…' : '') });
    this.parteD.hidden = tipo !== 'definicion';
    this.parteC.hidden = tipo !== 'citaBiblica';
    this.quitar.hidden = !leido;
    this.listo.textContent = leido ? this.tx.notaGuardar : this.tx.notaPoner;
    this.saltar.hidden = !(r && tipo === 'definicion');
    if (r && tipo === 'definicion') this.listo.textContent = this.tx.bvPonerSeguir;
    this.cajaSolo.hidden = false;
    this.entradas = tipo === 'definicion' ? this.bovedaAhora() : null;
    if (tipo === 'definicion') this.prepararDefinicion(leido, sel.texto); else this.prepararCita(leido, sel);
    this.dialogo.showModal();
    (tipo === 'definicion' ? (leido ? this.texto : this.palabra) : (this.varias.hidden ? this.cita : this.listo)).focus();
  }

  /* ---- El modo «area»: una nota sobre una pagina de PDF o de diseño ---- */
  /* `hoja`: la HojaLibre; `id`: el area ('' = una nueva); `tipo`: con que clase empieza una nueva */
  abrirArea({ hoja, id = '', tipo = 'definicion' } = {}) {
    if (!hoja || hoja.bloqueada || typeof hoja.objeto !== 'function') return;
    const o = id ? hoja.objeto(id) : null;
    if (id && (!o || o.tipo !== 'nota')) return;
    if (this.dialogo.open) this.dialogo.close();
    const leido = o && o.marca ? notaDeMarca(o.marca) : null;
    const clase = leido ? (leido.k === 'd' ? 'definicion' : 'citaBiblica') : tipo === 'citaBiblica' ? 'citaBiblica' : 'definicion';
    this.objetivo = { area: { hoja, id: o ? o.id : '' }, tipo: clase, existe: !!o, leido, sel: { texto: '', mapa: [] }, claveVieja: leido && leido.k === 'd' ? claveDe(leido.t) : '' };
    this.recorrido = null;
    this.saltar.hidden = true;
    /* Un area no es «Solo aquí»: su definicion es la de la Bóveda (o la da) */
    this.cajaSolo.hidden = true;
    this.soloAqui.checked = false;
    this.entradas = this.bovedaAhora();
    this.error.textContent = '';
    this.titulo.textContent = this.tx.notaAreaTitulo || this.tx.notaMenu;
    this.sobre.textContent = this.tx.notaAreaSobre || '';
    this.cajaClase.hidden = false;
    this.quitar.hidden = !o;
    this.listo.textContent = o ? this.tx.notaGuardar : this.tx.notaPoner;
    this.ponerClase(clase);
    this.dialogo.showModal();
    (clase === 'definicion' ? (leido ? this.texto : this.palabra) : this.cita).focus();
  }

  /* Muestra los campos de una clase. Lo que ya decia el area se conserva si es de la misma clase. */
  ponerClase(clase) {
    const o = this.objetivo;
    o.tipo = clase;
    this.bClaseD.setAttribute('aria-pressed', String(clase === 'definicion'));
    this.bClaseC.setAttribute('aria-pressed', String(clase === 'citaBiblica'));
    this.parteD.hidden = clase !== 'definicion';
    this.parteC.hidden = clase !== 'citaBiblica';
    const suya = o.leido && (o.leido.k === 'd') === (clase === 'definicion') ? o.leido : null;
    if (clase === 'definicion') this.prepararDefinicion(suya, ''); else this.prepararCita(suya, o.sel);
    this.error.textContent = '';
  }
  cambiarClase(clase) {
    const o = this.objetivo;
    if (!o || !o.area || o.tipo === clase) return;
    this.ponerClase(clase);
    (clase === 'definicion' ? this.palabra : this.cita).focus();
  }

  /* La nota del area ya escrita (la misma regla que en el texto), o null si falta algo (y se dice en la ventana) */
  marcaDelArea(o) {
    if (o.tipo === 'definicion') {
      const escrita = this.notaEscrita();
      if (!escrita.t.trim()) { this.fallar(this.tx.notaSinPalabra, this.palabra); return null; }
      const n = limpiarNota(escrita);
      if (!n) { this.fallar(this.tx.notaSinPalabra, this.palabra); return null; }
      if (escrita.r && escrita.r.u && !(n.r && n.r.u)) { this.fallar(this.tx.notaUrlMala, this.partes.u); return null; }
      if (!enlaceDeNota({ ...n, l: this.idioma() === 'en' ? 'en' : 'es' })) { this.fallar(this.tx.notaMuyLarga, this.texto); return null; }
      return marcaDeNota(n);
    }
    const rv = this.version.value || undefined;
    this.ultimaVersion = rv || '';
    const c = this.citaActual();
    if (!c) { this.figura.hidden = false; this.pie.textContent = this.tx.ncNoEntiendo; this.fallar('', this.cita); return null; }
    /* Sin letras elegidas, la nota se llama con su referencia entera («Juan 13:3») */
    const marca = marcaDeNota({ v: 1, k: 'c', r: c.r, x: c.nombre || recortar(this.cita.value, TOPES.x), rv });
    if (!marca) this.fallar(this.tx.ncNoEntiendo, this.cita);
    return marca;
  }

  /* Pone o cambia el area: un solo paso de Ctrl+Z, y queda elegida */
  aceptarArea(o) {
    const { hoja, id } = o.area;
    if (!hoja.hoja.isConnected || hoja.bloqueada) { this.dialogo.close(); return; }
    const marca = this.marcaDelArea(o);
    if (!marca) return;
    /* Una definicion en un area tambien es la de la Bóveda: las notas del texto con esa palabra dicen lo mismo */
    const b = o.tipo === 'definicion' && this.editores ? { claves: [claveDe(marca.attrs.t)], datos: datosDe(marca.attrs), attrs: marca.attrs, libres: '' } : null;
    const conBoveda = (dicho) => { if (!b) return dicho; const r = this.propagar(b); return r.cambiadas ? this.dichoBoveda(o, r, b) : dicho; };
    if (id && hoja.objeto(id)) {
      hoja.elegir(id);
      hoja.cambiar({ marca });
      this.cerrarCon(conBoveda(this.tx.notaGuardada));
      return;
    }
    const p = hoja.mesa && typeof hoja.mesa.config === 'function' ? hoja.mesa.config() : {};
    const antes = hoja.objetos.length;
    hoja.agregar({ tipo: 'nota', ...cajaNuevaNota(p.anchoMm, p.altoMm), marca });
    /* Si no cupo (200 objetos), la hoja ya lo dijo */
    if (hoja.objetos.length > antes) this.cerrarCon(conBoveda(this.tx.notaAreaPuesta || this.tx.notaPuesta)); else this.dialogo.close();
  }

  quitarArea(o) {
    const { hoja, id } = o.area;
    if (!id || !hoja.hoja.isConnected || hoja.bloqueada || !hoja.objeto(id)) { this.dialogo.close(); return; }
    hoja.elegir(id);
    hoja.eliminar();
    this.cerrarCon(this.tx.notaQuitada);
  }

  prepararDefinicion(n, elegido) {
    this.cargarLetras();
    this.llenar(n || { t: recortar(elegido, TOPES.t) });
    const o = this.objetivo || {};
    this.soloAqui.checked = !!o.soloVieja;
    this.marcarTambien.checked = false;
    /* LA BÓVEDA: una palabra nueva que ya tiene definicion en el libro se llena sola (o la que se pidio poner aqui) */
    this.prellenada = false;
    const e = o.entrada ? { base: o.entrada } : !n ? this.entradaDe() : null;
    if (e) {
      this.llenar(n ? { ...e.base, ft: n.ft, fd: n.fd } : e.base);
      this.prellenada = true;
      this.clavePrellenada = claveDe(this.palabra.value);
    }
    this.mirarBoveda();
  }

  /* Pone una definicion en los campos (sin limpiar: la regla va al guardar) */
  llenar(n) {
    this.palabra.value = n.t || '';
    this.texto.value = n.d || '';
    const r = n.r || {};
    for (const k of ['a', 'y', 'ti', 'f', 'u']) { this.partes[k].value = r[k] || ''; this.partes[k].removeAttribute('aria-invalid'); }
    this.escrita.value = n.rf || '';
    this.ponerModo(n.rf && !n.r ? 'mano' : 'partes');
    this.ft.value = n.ft || '';
    this.fd.value = n.fd || '';
    this.pintarLetras();
    this.pintarVista();
  }

  /* ---- La Bóveda de palabras (boveda.js) ---- */
  documentos() {
    try { return this.editores ? this.editores().map((e) => e.state.doc) : []; } catch { return []; }
  }
  bovedaAhora() { return this.editores ? entradasDe(this.documentos()) : null; }
  /* La entrada de la palabra escrita en la ventana, o null */
  entradaDe() {
    const c = claveDe(this.palabra.value);
    return c && this.entradas ? this.entradas.get(c) || null : null;
  }
  /* Las veces que esa palabra esta SIN marcar en el libro, menos lo elegido ahora (que se va a marcar) */
  libresAhora(clave) {
    if (!clave || !this.editores) return [];
    const o = this.objetivo, salida = [];
    let eds = [];
    try { eds = this.editores(); } catch { eds = []; }
    for (const ed of eds) {
      for (const x of libresDe(ed.state.doc, new Set([clave]))) {
        if (o && ed === o.editor && x.desde < o.hasta && x.hasta > o.desde) continue;
        salida.push({ editor: ed, ...x });
      }
    }
    return salida;
  }

  /* Lo que la ventana dice de la Bóveda, y lo que ofrece: «Usar la de la Bóveda», «Marcar también las N» */
  mirarBoveda() {
    clearTimeout(this.relojBoveda);
    const o = this.objetivo, tx = this.tx;
    if (!o || o.tipo !== 'definicion' || !this.entradas) { this.avisoBoveda.hidden = true; this.cajaTambien.hidden = true; return; }
    const clave = claveDe(this.palabra.value), solo = this.soloAqui.checked && !o.area;
    const e = clave ? this.entradas.get(clave) : null;
    if (this.prellenada && clave !== this.clavePrellenada) this.prellenada = false;
    const lineas = [];
    let usar = false;
    if (e && !solo) {
      if (this.prellenada) lineas.push(tx.ndLlena);
      else if (clave !== o.claveVieja && firmaEscrita(this.notaEscrita(), e.base.t) !== firmaEscrita(e.base, e.base.t)) { lineas.push(tx.ndYaEnBoveda); usar = true; }
      /* Las notas de la palabra en el texto despues de guardar (esta incluida) */
      const propia = o.existe && !o.area && !o.soloVieja && o.claveVieja === clave ? 1 : 0;
      const total = e.lugares.length - propia + (o.area ? 0 : 1);
      if (total > 1) lineas.push(poner(tx.ndVeces, { n: total }));
      if (e.versiones > 1) lineas.push(poner(tx.ndVersiones, { n: e.versiones }));
    }
    this.avisoTexto.textContent = lineas.join(' ');
    this.bUsarBoveda.hidden = !usar;
    /* Una palabra que ya dice otra cosa en el libro: guardar la cambia en todas, y el boton lo dice (o «Solo aquí» la separa) */
    this.listo.textContent = this.recorrido && !o.area ? tx.bvPonerSeguir : usar ? tx.ndReemplazar : o.existe ? tx.notaGuardar : tx.notaPoner;
    this.avisoBoveda.hidden = !lineas.length;
    /* Lo que se recomienda: las veces que aparece sin marcar (en «Una por una» ya se van recorriendo) */
    const libres = !solo && !o.area && !this.recorrido ? this.libresAhora(clave) : [];
    this.libres = libres;
    this.cajaTambien.hidden = !libres.length;
    if (!libres.length) this.marcarTambien.checked = false;
    this.marcarTambienTexto.textContent = libres.length === 1 ? tx.ndMarcarTambienUna : poner(tx.ndMarcarTambien, { n: libres.length });
  }

  /* La nota que dice la ventana ahora (sin limpiar), para ver y para guardar */
  notaEscrita() {
    const n = { v: 1, k: 'd', t: this.palabra.value, d: this.texto.value, ft: this.ft.value || undefined, fd: this.fd.value || undefined };
    if (this.modo === 'partes') { n.r = {}; for (const k of ['a', 'y', 'ti', 'f', 'u']) if (this.partes[k].value.trim()) n.r[k] = this.partes[k].value.trim(); }
    else n.rf = this.escrita.value;
    return n;
  }

  /* La referencia tal como saldra (APA), en vivo. Trozos de texto: la cursiva va en <i>, el enlace como texto. */
  pintarVista() {
    if (!this.objetivo || this.objetivo.tipo !== 'definicion') return;
    const n = limpiarNota({ ...this.notaEscrita(), t: this.palabra.value.trim() || '·' });
    const trozos = referenciaAPA(n, this.idioma());
    this.vista.replaceChildren(...(trozos.length ? trozos.map((x) => (x.cursiva ? h('i', { texto: x.t }) : document.createTextNode(x.t))) : [h('span', { clase: 'tal-nota__nada', texto: this.tx.ndSinReferencia })]));
  }

  /* ---- Cita ---- */
  /* La del libro ahora (o la de los libros nuevos, que es la que llevara el PDF) */
  letraDelLibro() {
    let v = '';
    try { v = this.letraVersos ? this.letraVersos() : ''; } catch { v = ''; }
    return letraDeVersos(v);
  }
  pintarLetraVersos() {
    const id = letraDeVersos(this.fv.value), grande = LETRAS_GRANDES.has(id);
    this.pasaje.style.fontFamily = FUENTES_NOTA[id].css;
    this.pasaje.style.fontSize = grande ? '20px' : '';
    this.pasaje.style.lineHeight = grande ? '1.4' : '';
    const n = this.libroNotas();
    this.pasaje.style.fontWeight = String(pesoMasCercano(id, pesosDeLibro(n && n.pesos)[1]) || '');
  }
  /* Cambia para TODO el libro: se guarda en el acto y se dice */
  cambiarLetraVersos() {
    const id = letraDeVersos(this.fv.value);
    this.pintarLetraVersos();
    if (id === this.letraDelLibro() && this.letraVersos && this.letraVersos()) return;
    if (this.alLetraVersos) this.alLetraVersos(id);
    this.alDecir(poner(this.tx.ncLetraCambiada, { f: FUENTES_NOTA[id].familia }));
  }

  prepararCita(n, sel) {
    const idioma = this.idioma();
    this.cargarLetras();
    this.fv.value = this.letraDelLibro();
    this.pintarLetraVersos();
    this.citaEditada = false;
    this.halladas = n ? [] : citasDeSeleccion(sel.texto, sel.mapa, idioma);
    this.pintarVersiones(n && n.rv !== undefined ? n.rv : this.recordada());
    if (n) this.cita.value = rotulo(deCanonica(n.r), idioma) || n.x || '';
    else this.cita.value = this.halladas.length === 1 ? this.halladas[0].x : this.halladas.length ? '' : recortar(sel.texto, 120);
    this.cita.removeAttribute('aria-invalid');
    const varias = this.halladas.length > 1;
    this.varias.hidden = !varias;
    this.cajaCita.hidden = varias;
    if (varias) {
      const lista = this.halladas.map((c) => rotulo(deCanonica(c.r), idioma) || c.x);
      this.varias.replaceChildren(
        h('p', { clase: 'tal-nota__varias-texto', texto: poner(this.tx.ncVarias, { n: lista.length, lista: lista.join(', ') }) }),
        h('ul', { clase: 'tal-nota__lista', role: 'list' }, lista.map((t) => h('li', { texto: t })))
      );
      this.listo.textContent = poner(this.tx.ncMarcarVarias, { n: lista.length });
    }
    this.leerCita();
  }

  /* La version que el libro ya usa en sus citas (o la ultima elegida aqui) */
  recordada() {
    let v = '';
    try { v = versionDelLibro(this.contenidos ? this.contenidos() : []); } catch { v = ''; }
    return v || this.ultimaVersion || '';
  }

  pintarVersiones(actual) {
    const tx = this.tx, idioma = this.idioma();
    const grupos = idioma === 'en' ? ['en', 'es'] : ['es', 'en'];
    const opciones = [h('option', { value: '', texto: tx.ncNinguna })];
    for (const g of grupos) for (const [sigla, nombre] of VERSIONES_RECOMENDADAS[g]) opciones.push(h('option', { value: sigla, texto: `${sigla} · ${nombre}` }));
    /* Una que el libro ya tenia y no esta en la lista, se respeta */
    if (actual && !opciones.some((o) => o.value === actual)) opciones.push(h('option', { value: actual, texto: actual }));
    this.version.replaceChildren(...opciones);
    if (!this.selVersion) this.selVersion = new Selector(this.version);
    this.version.value = actual || '';
  }

  /* Lo que dice la cita ahora: la que se escribio, o la hallada; null si no se entiende */
  citaActual() {
    if (this.halladas && this.halladas.length > 1 && !this.citaEditada) return { r: this.halladas[0].r };
    if (!this.citaEditada && this.halladas && this.halladas.length === 1) return { r: this.halladas[0].r };
    return citaEscrita(this.cita.value, this.idioma());
  }

  leerCita() {
    clearTimeout(this.reloj);
    const turno = ++this.turno;
    const c = this.citaActual();
    if (!c) {
      this.pasaje.replaceChildren();
      this.pie.textContent = this.cita.value.trim() ? this.tx.ncNoEntiendo : '';
      this.figura.hidden = !this.cita.value.trim();
      return;
    }
    this.figura.hidden = false;
    this.pie.textContent = this.tx.ncBuscando;
    this.reloj = setTimeout(() => this.traerVersos(c.r, turno), ESPERA_MS);
  }

  async traerVersos(r, turno) {
    const ref = deCanonica(r), version = versionDeIdioma(this.idioma());
    let versos = null;
    try { versos = await cargarPasaje(ref, version, { base: import.meta.env.BASE_URL }); } catch { versos = null; }
    if (turno !== this.turno || !this.dialogo.open) return;
    if (!versos) { this.pasaje.replaceChildren(); this.pie.textContent = this.tx.ncSinTexto; return; }
    const { versos: vista, recortado } = limitarVersos(versos, VERSOS_VISTA);
    this.pasaje.replaceChildren(...vista.map((v) => h('span', { clase: 'tal-nota__verso' }, [h('sup', { texto: String(v.v) }), document.createTextNode(textoParaLeer(v.t, { version, libro: ref.libro, cap: v.cap, v: v.v }) + ' ')])));
    const nombre = `${rotulo(ref, this.idioma()) || r} · ${NOMBRE_VERSION[version]}`;
    this.pie.textContent = recortado ? `${nombre} · ${poner(this.tx.ncRecortado, { n: VERSOS_VISTA })}` : nombre;
  }

  /* ---- Guardar ---- */
  fallar(texto, campo) {
    this.error.textContent = texto;
    if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
  }

  aceptar() {
    const o = this.objetivo;
    if (!o || !this.dialogo.open) return;
    if (o.area) { this.aceptarArea(o); return; }
    if (o.editor.isDestroyed) { this.dialogo.close(); return; }
    if (o.tipo === 'definicion') this.aceptarDefinicion(o); else this.aceptarCita(o);
  }

  aceptarDefinicion(o) {
    const escrita = this.notaEscrita();
    if (!escrita.t.trim()) { this.fallar(this.tx.notaSinPalabra, this.palabra); return; }
    const n = limpiarNota(escrita);
    if (!n) { this.fallar(this.tx.notaSinPalabra, this.palabra); return; }
    if (escrita.r && escrita.r.u && !(n.r && n.r.u)) { this.fallar(this.tx.notaUrlMala, this.partes.u); return; }
    if (!enlaceDeNota({ ...n, l: this.idioma() === 'en' ? 'en' : 'es' })) { this.fallar(this.tx.notaMuyLarga, this.texto); return; }
    const marca = marcaDeNota(n);
    if (this.recorrido) this.siguiente = () => this.pasoRecorrido();
    /* «Solo aquí»: esta nota es suya y no toca la Bóveda. Si no, la palabra (y la que tenia antes) dice esto en todo el libro. */
    if (this.soloAqui.checked) { marca.attrs.s = 1; this.poner(o, [{ desde: o.desde, hasta: o.hasta, marca }]); return; }
    const clave = claveDe(n.t);
    const boveda = this.editores ? {
      /* Solo la palabra que queda: si se le cambio el nombre, esta nota se separa y las de la palabra vieja no se tocan */
      claves: [clave], datos: datosDe(marca.attrs), attrs: marca.attrs,
      libres: !this.cajaTambien.hidden && this.marcarTambien.checked ? clave : ''
    } : null;
    this.poner(o,[{ desde: o.desde, hasta: o.hasta, marca }], undefined, boveda);
  }

  /* Pone la definicion de la Bóveda en los demas capitulos (y, si se pidio, en las veces sin marcar). `salvo`: el editor ya
     cambiado. Un capitulo que no se puede cambiar ahora (solo lectura) no se toca y se dice. */
  propagar(b, salvo = null) {
    const r = { cambiadas: 0, marcadas: 0, sinCambiar: false };
    let eds = [];
    try { eds = this.editores ? this.editores() : []; } catch { eds = []; }
    for (const ed of eds) {
      if (!ed || ed === salvo || ed.isDestroyed) continue;
      const tr = ed.state.tr;
      const c = sincronizar(tr, b.claves, b.datos);
      const m = b.libres ? marcarLibres(tr, libresDe(tr.doc, new Set([b.libres])), b.attrs) : 0;
      if (!tr.docChanged) continue;
      if (!ed.isEditable) { r.sinCambiar = true; continue; }
      ed.view.dispatch(tr);
      r.cambiadas += c;
      r.marcadas += m;
    }
    return r;
  }

  /* Lo que se dice al guardar una definicion de la Bóveda */
  dichoBoveda(o, r, b) {
    const tx = this.tx;
    let t = r.marcadas ? poner(tx.notaYMarcadas, { n: r.marcadas }) : r.cambiadas ? poner(tx.notaEnLugares, { n: r.cambiadas + 1 }) : (o.existe ? tx.notaGuardada : tx.notaPuesta);
    const e = this.entradas && this.entradas.get(b.claves[0]);
    if (r.cambiadas && e && e.areas) t += ' ' + poner(tx.notaAreasSin, { n: e.areas });
    if (r.sinCambiar) t += ' ' + tx.notaSinCambiar;
    return t;
  }

  /* ---- «Una por una» (la Bóveda): cada vez que la palabra esta sin marcar, en el orden del libro ---- */
  recorrer(clave, base, total) {
    if (!clave || !base || !this.editores) return;
    this.recorrido = { clave, base, i: 0, n: total, ed: 0, pos: 0 };
    this.pasoRecorrido();
  }
  pasoRecorrido() {
    const r = this.recorrido;
    if (!r) return;
    let eds = [];
    try { eds = this.editores(); } catch { eds = []; }
    for (let k = r.ed; k < eds.length; k++) {
      const ed = eds[k];
      if (!ed || ed.isDestroyed || !ed.isEditable) continue;
      const x = libresDe(ed.state.doc, new Set([r.clave])).find((l) => k > r.ed || l.desde >= r.pos);
      if (!x) continue;
      r.ed = k;
      r.pos = x.hasta;
      r.i = Math.min(r.i + 1, r.n);
      ed.chain().setTextSelection({ from: x.desde, to: x.hasta }).scrollIntoView().run();
      this.abrir(ed, 'definicion', { desde: x.desde, hasta: x.hasta, entrada: r.base });
      /* Si la ventana no se pudo abrir ahi, el recorrido termina (no queda a medias) */
      if (!this.dialogo.open) this.recorrido = null;
      return;
    }
    this.recorrido = null;
    this.alDecir(this.tx.bvTerminado);
  }

  aceptarCita(o) {
    const rv = this.version.value || undefined;
    this.ultimaVersion = rv || '';
    const x = recortar(o.sel.texto, TOPES.x);
    if (this.halladas && this.halladas.length > 1) {
      const tramos = this.halladas.map((c) => ({ desde: c.desde, hasta: c.hasta, marca: marcaDeNota({ v: 1, k: 'c', r: c.r, x: c.x, rv }) })).filter((t) => t.marca);
      this.poner(o, tramos, poner(this.tx.notaCitasPuestas, { n: tramos.length }));
      return;
    }
    const c = this.citaActual();
    /* El cuadro del texto ya lo dice (y lo anuncia): aqui solo se marca el campo y se vuelve a el */
    if (!c) { this.figura.hidden = false; this.pie.textContent = this.tx.ncNoEntiendo; this.fallar('', this.cita); return; }
    /* Si lo elegido trae UNA cita y no se cambio, la nota va solo sobre ella (no sobre el parentesis o la frase de al lado) */
    const una = !this.citaEditada && this.halladas && this.halladas.length === 1 && !o.existe ? this.halladas[0] : null;
    const marca = marcaDeNota({ v: 1, k: 'c', r: c.r, x: una ? una.x : x, rv });
    if (!marca) { this.fallar(this.tx.ncNoEntiendo, this.cita); return; }
    this.poner(o, [{ desde: una ? una.desde : o.desde, hasta: una ? una.hasta : o.hasta, marca }]);
  }

  /* Todo en un solo paso de Ctrl+Z. Si la nota ya estaba, se quita primero (en su tramo) y se pone la nueva. */
  /* `boveda` (una definicion): { claves, datos, attrs, libres }: en este capitulo, en el MISMO paso de Ctrl+Z, las demas notas de
     la palabra dicen lo mismo (y se marcan las veces sin marcar, si se pidio); luego los demas capitulos (propagar), cada uno en
     su propio Ctrl+Z (cada capitulo tiene su historia). Lo que quede distinto lo muestra la Bóveda («2 definiciones distintas»). */
  poner(o, tramos, dicho, boveda = null) {
    const ed = o.editor, tipo = ed.schema.marks[o.tipo];
    if (!tipo || !tramos.length) { this.siguiente = null; return; }
    const tr = ed.state.tr;
    if (o.existe) tr.removeMark(o.desde, o.hasta, tipo);
    for (const t of tramos) tr.addMark(t.desde, t.hasta, tipo.create(t.marca.attrs));
    const r = { cambiadas: 0, marcadas: 0, sinCambiar: false };
    if (boveda) {
      r.cambiadas = sincronizar(tr, boveda.claves, boveda.datos, { excepto: tramos[0] });
      if (boveda.libres) r.marcadas = marcarLibres(tr, libresDe(tr.doc, new Set([boveda.libres])), boveda.attrs);
    }
    ed.view.dispatch(tr);
    if (boveda) {
      const otras = this.propagar(boveda, ed);
      r.cambiadas += otras.cambiadas; r.marcadas += otras.marcadas; r.sinCambiar = otras.sinCambiar;
      dicho = this.dichoBoveda(o, r, boveda);
    }
    this.cerrarCon(dicho || (o.existe ? this.tx.notaGuardada : this.tx.notaPuesta), tramos[tramos.length - 1].hasta);
  }

  quitarNota() {
    const o = this.objetivo;
    if (o && o.area) { this.quitarArea(o); return; }
    if (!o || !o.existe || o.editor.isDestroyed) return;
    const tipo = o.editor.schema.marks[o.tipo];
    o.editor.view.dispatch(o.editor.state.tr.removeMark(o.desde, o.hasta, tipo));
    this.cerrarCon(this.tx.notaQuitada, o.hasta);
  }

  cerrarCon(dicho, fin) {
    this.volverA = fin;
    this.dialogo.close();
    this.alDecir(dicho);
  }

  /* Al cerrar el foco vuelve al texto: despues de guardar, con el cursor tras la nota */
  alCerrar() {
    clearTimeout(this.reloj);
    this.turno++;
    const o = this.objetivo;
    this.objetivo = null;
    /* Un area: el foco vuelve a su hoja (con el area elegida, si se puso) */
    if (o && o.area) { this.volverA = null; if (o.area.hoja.hoja.isConnected) o.area.hoja.hoja.focus({ preventScroll: true }); return; }
    if (!o || o.editor.isDestroyed) return;
    const tope = o.editor.state.doc.content.size;
    /* Sin guardar (Escape, Cancelar), vuelve lo que estaba elegido */
    const sel = Number.isInteger(this.volverA) ? Math.min(this.volverA, tope) : { from: Math.min(o.desde, tope), to: Math.min(o.hasta, tope) };
    this.volverA = null;
    o.editor.chain().focus().setTextSelection(sel).run();
  }

  /* Cuantas notas distintas lleva el libro (para «Compartir»: el PDF que vuelve debe traerlas todas) */
  cuantas() {
    try { return hrefsDeNotas(this.contenidos ? this.contenidos() : [], this.idioma(), { fv: this.letraDelLibro(), estilo: this.notasLibro ? estiloDeNotas(this.notasLibro()) : undefined }).size; } catch { return undefined; }
  }
}
