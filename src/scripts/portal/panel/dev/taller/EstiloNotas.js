/* «ESTILO DE LAS NOTAS»: como se ven TODAS las notas del libro en el lector. Una sola ventana, para todo el libro:
     - la letra de los versiculos (la misma de la ventana de la referencia biblica: ConfigPagina.notas.letraVersos);
     - la letra del TITULO: de las referencias (tituloRef) y de las definiciones que no eligieron una propia (tituloDef);
     - el GROSOR de cada parte (pesos), debajo de su letra y solo si esa letra tiene mas de uno;
     - los colores: de las referencias biblicas (titulo y versiculos) y de las definiciones (palabra y descripcion), cada uno
       para el tema claro y para el oscuro del lector ('' = el de siempre);
     - el efecto al abrir y el movimiento suave mientras esta abierta (la lista fija del lector: notaEnPdf.js);
     - COMO SE MARCA cada clase de nota en la pagina (etapa 7: lector/resalteNota.js): un estilo por clase (Lineas, Resaltador, Luz,
       Marca al margen, Tinta, Pincel, Brillo al pasar), el color del resaltador y cada cuantos segundos pasa la luz, con una
       muestra viva sobre el papel del libro (ConfigPagina.notas.resalte).
   Se ve en vivo sobre los dos papeles del lector (colorNota.js), con los mismos efectos que el lector (efectosNota.js). Un
   color que se lee poco (menos de 4.5 a 1) se avisa, no se prohibe; el lector, con menos de 3 a 1, usa el de siempre.

   Se abre desde «Nota ▾» (este archivo pone alli su boton: no hace falta tocar el marcado del Taller) y desde la ventana de
   una nota. Al guardar entrega un parche de `pagina.notas` con `alGuardar(parche)`; se guarda por el camino de siempre.
   Todo se arma nodo por nodo; lo escrito entra como texto, nunca como HTML. */
import { Selector } from './Selector.js';
import { SelectorColor } from './SelectorColor.js';
import { cargarFuente } from './Fuentes.js';
import { FUENTES_NOTA, ENTRADAS_NOTA, BUCLES_NOTA, colorNota, entradaValida, bucleValido, fuenteValida, hojaDeFuente, pesosDeFuente, pesoMasCercano } from '../../../../lector/notaEnPdf.js';
import { PAPEL_NOTA, TINTA_NOTA, ORO_NOTA, CONTRASTE_AVISO, CONTRASTE_LECTOR, contraste } from '../../../../lector/colorNota.js';
import { animarNota, reducido } from '../../../../lector/efectosNota.js';
import { letraDeVersos, pesosDeLibro, cadenaDePesos } from '../../../../contenido/taller/notasLibro.js';
import { ESTILOS_RESALTE, TONOS_RESALTE, LUZ_MIN, LUZ_MAX, RESALTE_DEFECTO, resalteDeLibro, cadenaDeResalte, sellosDeResalte, tonoDe, acotarSegundos } from '../../../../lector/resalteNota.js';
import { ControlResalte, armarResalte } from '../../../../lector/resalteLector.js';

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
const TEMAS = ['claro', 'oscuro'];
const TIPOS = ['cita', 'definicion'];
const LETRAS_GRANDES = new Set(['estonia', 'petemoss']);
const CLASE_DE_TIPO = { cita: 'c', definicion: 'd' };
/* Lo que imprime el PDF del resaltador (hoja.js / resalteNota.cssImpreso): el color plano con las esquinas un poco torcidas */
const ESQUINAS_MARCADOR = '.2em .42em .26em .5em / .34em .3em .4em .26em';
const TITULO_SIEMPRE = '"Young Serif", Georgia, serif';
/* La muestra: lo mismo que se ve en el lector (una referencia corta y una palabra de la casa) */
const MUESTRA = {
  cita: { t: 'Juan 3:16', x: 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito…' },
  definicion: { t: 'Ahavá', x: 'Amor. Una decisión que se toma: querer el bien del otro.' }
};
const vacios = () => Object.fromEntries(TIPOS.map((k) => [k, { claro: ['', ''], oscuro: ['', ''] }]));
/* EL GROSOR (A1): cuatro, en el orden de ConfigPagina.notas.pesos: titulo de las referencias, versiculos, titulo de las
   definiciones, descripcion. La descripcion no tiene letra para todo el libro (cada definicion elige la suya): ofrece todos
   los grosores que tiene alguna letra de la lista, y cada definicion usa el mas cercano que tenga la suya. */
const TIPO_DE_PESO = ['cita', 'cita', 'definicion', 'definicion'];
const TODOS_LOS_PESOS = [...new Set(Object.keys(FUENTES_NOTA).flatMap((id) => (pesosDeFuente(id).length > 1 ? pesosDeFuente(id) : [])))].sort((a, b) => a - b);
const cercano = (lista, w) => (lista.length > 1 && w > 0 ? lista.reduce((m, x) => (Math.abs(x - w) < Math.abs(m - w) ? x : m)) : 0);
/* Las letras de la lista con todos sus grosores, para la muestra (una hoja por letra, una vez; la misma direccion fija que
   el lector, hojaDeFuente). Las del sitio ya vienen con la pagina. */
const pedidas = new Set();
export function pedirConPesos(id) {
  if (!fuenteValida(id) || FUENTES_NOTA[id].sitio || pedidas.has(id) || pesosDeFuente(id).length < 2) return;
  pedidas.add(id);
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = hojaDeFuente(id);
  l.referrerPolicy = 'no-referrer';
  document.head.append(l);
}

export class EstiloNotas {
  /* `menu`: donde va su boton en «Nota ▾» (o null). `leer()`: ConfigPagina.notas del libro abierto (o null).
     `alGuardar(parche)`: lo pone en `pagina.notas` y lo guarda. `alDecir(t)`: lo dice la mesa. `alCerrar()`: despues de cerrar. */
  constructor({ tx, menu = null, padre = document.body, leer, alGuardar, alDecir = () => {}, alCerrar = () => {} }) {
    Object.assign(this, { tx, leer, alGuardar, alDecir, alCerrar });
    this.n = ++cuenta;
    this.tipo = 'cita';
    this.efectos = [];
    this.armar(padre);
    if (menu) {
      this.botonMenu = h('button', { clase: 'tal-btn', type: 'button', texto: tx.enAbrir, title: tx.enAyuda });
      menu.after(this.botonMenu);
      this.botonMenu.addEventListener('click', () => { const d = this.botonMenu.closest('details'); if (d) d.open = false; this.abrir(); });
    }
  }

  id(s) { return `tal-estilo-${s}-${this.n}`; }

  armar(padre) {
    const tx = this.tx;
    const d = this.dialogo = h('dialog', { clase: 'tal-ajustes tal-nota', 'aria-labelledby': this.id('t'), 'aria-describedby': this.id('sobre') });
    const f = h('form', { clase: 'tal-nota__caja', novalidate: true });
    const campo = (etiqueta, control) => h('label', { clase: 'tal-nota__campo' }, [h('span', { texto: etiqueta }), control]);

    /* Que notas se miran: las dos clases tienen sus propios colores */
    this.bCita = h('button', { clase: 'tal-seg__op', type: 'button', 'aria-pressed': 'true', texto: tx.enCitas });
    this.bDef = h('button', { clase: 'tal-seg__op', type: 'button', 'aria-pressed': 'false', texto: tx.enDefs });
    this.bCita.addEventListener('click', () => this.ponerTipo('cita'));
    this.bDef.addEventListener('click', () => this.ponerTipo('definicion'));
    const tipos = h('div', { clase: 'tal-seg tal-nota__seg', role: 'group', 'aria-label': tx.enTipo }, [this.bCita, this.bDef]);
    /* «Referencias bíblicas» en una sola linea */
    tipos.style.maxWidth = '22rem';
    for (const b of [this.bCita, this.bDef]) b.style.whiteSpace = 'nowrap';

    /* La muestra: un papel claro y uno oscuro, uno junto al otro */
    this.papeles = Object.fromEntries(TEMAS.map((tema) => {
      const t = h('p', { 'aria-hidden': 'true' }), x = h('p', { 'aria-hidden': 'true' });
      const caja = h('div', { 'data-tema': tema }, [h('span', { texto: tema === 'claro' ? tx.enClaro : tx.enOscuro }), t, x]);
      Object.assign(caja.style, { display: 'grid', alignContent: 'start', gap: '.35rem', minWidth: '0', padding: '.75rem .85rem .85rem', borderRadius: '10px', background: PAPEL_NOTA[tema], color: TINTA_NOTA[tema], boxShadow: tema === 'oscuro' ? 'inset 0 0 0 1px rgb(241 239 233 / .14)' : 'none' });
      Object.assign(caja.firstChild.style, { font: '600 10px/1.2 system-ui, sans-serif', letterSpacing: '.02em', color: tema === 'claro' ? '#55625a' : '#b9c2b6' });
      Object.assign(t.style, { margin: '0', font: '400 22px/1.15 "Young Serif", Georgia, serif', overflowWrap: 'anywhere', fontSynthesisWeight: 'none' });
      Object.assign(x.style, { margin: '0', font: '14px/1.55 Georgia, serif', overflowWrap: 'break-word', fontSynthesisWeight: 'none' });
      return [tema, { caja, t, x }];
    }));
    const papeles = h('div', {}, [this.papeles.claro.caja, this.papeles.oscuro.caja]);
    Object.assign(papeles.style, { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '.6rem' });
    this.quieto = h('p', { clase: 'tal-ayuda', texto: tx.enQuieto, hidden: true });
    const otraVez = h('button', { clase: 'tal-btn', type: 'button', texto: tx.enOtraVez });
    otraVez.addEventListener('click', () => this.pintarMuestra());
    const muestra = h('div', { clase: 'tal-nota__vista-caja' }, [h('span', { clase: 'tal-nota__rotulo', texto: tx.enMuestra }), papeles, this.quieto]);

    /* Los colores: dos filas (titulo, texto) por dos temas, de la clase elegida */
    this.selectores = {};
    const rejilla = h('div', { role: 'group', 'aria-labelledby': this.id('colores') });
    Object.assign(rejilla.style, { display: 'grid', gridTemplateColumns: 'minmax(5.5rem, auto) repeat(2, minmax(0, 1fr))', gap: '.4rem .6rem', alignItems: 'center' });
    const cabeza = (t) => { const s = h('span', { clase: 'tal-nota__rotulo', texto: t }); return s; };
    rejilla.append(h('span'), cabeza(tx.enClaro), cabeza(tx.enOscuro));
    this.nombresFila = [h('span', { clase: 'tal-nota__rotulo' }), h('span', { clase: 'tal-nota__rotulo' })];
    [0, 1].forEach((i) => {
      rejilla.append(this.nombresFila[i]);
      for (const tema of TEMAS) {
        /* Con un nombre de verdad desde el principio («Titulo de las citas, en claro»): ponerTipo lo reescribe segun la clase elegida */
        const sel = new SelectorColor({ tx, etiqueta: `${i === 0 ? tx.enTituloCita : tx.enTextoCita}, ${tema === 'claro' ? tx.enClaro : tx.enOscuro}`, valor: '', alCambiar: (c) => { this.colores[this.tipo][tema][i] = colorNota(c); this.pintarMuestra(); } });
        this.selectores[`${tema}${i}`] = sel;
        rejilla.append(sel.nodo);
      }
    });
    this.aviso = h('p', { clase: 'tal-ayuda', role: 'status' });
    const colores = h('fieldset', { clase: 'tal-nota__grupo' }, [h('legend', { id: this.id('colores'), texto: tx.enColores }), rejilla, this.aviso]);

    /* La letra de los versiculos (solo se ve con las referencias) */
    this.fv = h('select', { clase: 'tal-ctl', 'aria-label': tx.ncLetraVersos });
    this.fv.append(...Object.entries(FUENTES_NOTA).map(([k, v]) => h('option', { value: k, texto: v.familia })));
    this.campoFv = campo(tx.ncLetraVersos, this.fv);
    /* La letra del titulo, una por clase de nota: '' es la de siempre (Young Serif) */
    const letraTitulo = () => {
      const s = h('select', { clase: 'tal-ctl', 'aria-label': tx.enLetraTitulo });
      s.append(h('option', { value: '', texto: tx.enLetraSiempre }), ...Object.entries(FUENTES_NOTA).map(([k, v]) => h('option', { value: k, texto: v.familia })));
      return s;
    };
    this.ftCita = letraTitulo();
    this.ftDef = letraTitulo();
    this.campoFtCita = campo(tx.enLetraTitulo, this.ftCita);
    this.campoFtDef = campo(tx.enLetraTitulo, this.ftDef);
    this.ayudaFtDef = h('p', { clase: 'tal-ayuda', texto: `${tx.enLetraDefAyuda} ${tx.enGrosorDescAyuda}` });
    /* El grosor, debajo de su letra: solo se ve si esa letra tiene mas de uno */
    const rotulosPeso = [tx.enGrosorTitulo, tx.enGrosorVersos, tx.enGrosorTitulo, tx.enGrosorDesc];
    this.pesos = [0, 0, 0, 0];
    this.pw = rotulosPeso.map((r) => h('select', { clase: 'tal-ctl', 'aria-label': r }));
    this.campoPw = this.pw.map((s, i) => campo(rotulosPeso[i], s));
    const columna = (...hijos) => { const c = h('div', {}, hijos); Object.assign(c.style, { display: 'grid', gap: '.6rem', alignContent: 'start', minWidth: '0' }); return c; };
    const letras = h('fieldset', { clase: 'tal-nota__grupo' }, [
      h('legend', { texto: tx.enLetras }),
      h('div', { clase: 'tal-nota__letras' }, [
        columna(this.campoFtCita, this.campoFtDef, this.campoPw[0], this.campoPw[2]),
        columna(this.campoFv, this.campoPw[1], this.campoPw[3])
      ]),
      this.ayudaFtDef
    ]);

    /* Los efectos: para todas las notas del libro */
    this.ee = h('select', { clase: 'tal-ctl', 'aria-label': tx.enEntrada });
    this.ee.append(h('option', { value: '', texto: tx.enEfectos[''] }), ...ENTRADAS_NOTA.map((k) => h('option', { value: k, texto: tx.enEfectos[k] || k })));
    this.el = h('select', { clase: 'tal-ctl', 'aria-label': tx.enBucle });
    this.el.append(h('option', { value: '', texto: tx.enBucles[''] }), ...BUCLES_NOTA.map((k) => h('option', { value: k, texto: tx.enBucles[k] || k })));
    const efectos = h('fieldset', { clase: 'tal-nota__grupo' }, [
      h('legend', { texto: tx.enEfectosTitulo }),
      h('div', { clase: 'tal-nota__letras' }, [campo(tx.enEntrada, this.ee), campo(tx.enBucle, this.el)]),
      h('div', {}, [otraVez])
    ]);

    /* Como se marcan: el estilo de la clase elegida (citas o definiciones), con su color o sus segundos, y una muestra viva */
    this.rsPapel = h('div', { clase: 'tal-rs-papel', 'aria-hidden': 'true' });
    this.rsEstilo = h('select', { clase: 'tal-ctl', 'aria-label': tx.rsEstilo });
    this.rsEstilo.append(...ESTILOS_RESALTE.map((id) => h('option', { value: id, texto: tx.rsEstilos[id].nombre })));
    this.rsAyuda = h('p', { clase: 'tal-ayuda' });
    this.rsTonos = h('div', { clase: 'tal-rs-tonos', role: 'radiogroup', 'aria-label': tx.rsColor });
    this.rsTonos.append(...TONOS_RESALTE.map((id) => h('label', { clase: 'tal-rs-tono', 'data-t': id }, [h('input', { type: 'radio', name: `tal-rs-tono-${this.n}`, value: id, 'aria-label': tx.rsTonos[id] }), h('span')])));
    this.campoTonos = h('div', { clase: 'tal-nota__campo' }, [h('span', { texto: tx.rsColor }), this.rsTonos]);
    this.rsRango = h('input', { type: 'range', clase: 'tal-rs-rango', min: LUZ_MIN, max: LUZ_MAX, step: 1, 'aria-label': tx.rsCada });
    this.rsValor = h('span', { clase: 'tal-rs-valor', 'aria-hidden': 'true' });
    this.campoSeg = h('label', { clase: 'tal-nota__campo' }, [h('span', { texto: tx.rsCada }), h('span', { clase: 'tal-rs-fila' }, [this.rsRango, this.rsValor])]);
    this.rsPapelTxt = h('p', { clase: 'tal-ayuda' });
    this.rsQuieto = h('p', { clase: 'tal-ayuda', texto: tx.rsQuieto, hidden: true });
    const rsOtraVez = h('button', { clase: 'tal-btn', type: 'button', texto: tx.rsOtraVez });
    rsOtraVez.addEventListener('click', () => this.pintarResalte());
    const resaltado = h('fieldset', { clase: 'tal-nota__grupo tal-rs' }, [
      h('legend', { texto: tx.rsTitulo }),
      h('div', { clase: 'tal-nota__vista-caja' }, [h('span', { clase: 'tal-nota__rotulo', texto: tx.rsMuestra }), this.rsPapel, this.rsPapelTxt, this.rsQuieto]),
      campo(tx.rsEstilo, this.rsEstilo), this.rsAyuda, this.campoTonos, this.campoSeg,
      h('div', {}, [rsOtraVez])
    ]);

    this.error = h('p', { clase: 'tal-nota__error', role: 'alert' });
    const cancelar = h('button', { clase: 'tal-btn', type: 'button', texto: tx.cancelar });
    const guardar = this.botonGuardar = h('button', { clase: 'tal-btn tal-btn--fuerte', type: 'submit', texto: tx.enGuardar });
    f.append(
      h('div', { clase: 'tal-nota__cabeza' }, [h('h2', { clase: 'tal-ajustes__titulo', id: this.id('t'), texto: tx.enVentana }), h('p', { clase: 'tal-nota__sobre', id: this.id('sobre'), texto: tx.enSobre })]),
      tipos, muestra, colores, letras, efectos, resaltado, this.error,
      h('div', { clase: 'tal-nota__botones' }, [cancelar, guardar])
    );
    d.append(f);
    padre.append(d);

    const cssDe = (v) => (FUENTES_NOTA[v] ? FUENTES_NOTA[v].css : TITULO_SIEMPRE);
    this.selFv = new Selector(this.fv, { fuenteDe: cssDe });
    this.selFtCita = new Selector(this.ftCita, { fuenteDe: cssDe });
    this.selFtDef = new Selector(this.ftDef, { fuenteDe: cssDe });
    /* Cada grosor se ve en su letra y en su grosor; la descripcion (sin letra para todo el libro) en Bricolage Grotesque, que
       el sitio ya trae con todos sus grosores */
    this.selPw = this.pw.map((s, i) => new Selector(s, {
      fuenteDe: () => FUENTES_NOTA[this.letraDePeso(i) || 'bricolage-grotesque'].css,
      pesoDe: (v) => v || this.pesoDeSiempre(i)
    }));
    this.pw.forEach((s, i) => s.addEventListener('change', () => { this.pesos[i] = this.pedidos[i] = Number(s.value) || 0; this.pintarMuestra(); }));
    this.ftCita.addEventListener('change', () => { this.rehacerPeso(0); this.pintarMuestra(); });
    this.ftDef.addEventListener('change', () => { this.rehacerPeso(2); this.pintarMuestra(); });
    this.selRsEstilo = new Selector(this.rsEstilo);
    this.rsEstilo.addEventListener('change', () => { this.resalte[this.claseDe()].estilo = this.rsEstilo.value; this.verResalte(); this.pintarResalte(); });
    this.rsTonos.addEventListener('change', (e) => { if (e.target && e.target.name === `tal-rs-tono-${this.n}`) { this.resalte[this.claseDe()].tono = e.target.value; this.verResalte(); this.pintarResalte(); } });
    this.rsRango.addEventListener('input', () => {
      this.resalte[this.claseDe()].segundos = acotarSegundos(Number(this.rsRango.value));
      this.verResalte();
      clearTimeout(this.rsReloj);
      this.rsReloj = setTimeout(() => this.pintarResalte(), 250);
    });
    this.selEe = new Selector(this.ee);
    this.selEl = new Selector(this.el);
    this.fv.addEventListener('change', () => { this.rehacerPeso(1); this.pintarMuestra(); });
    this.ee.addEventListener('change', () => this.pintarMuestra());
    this.el.addEventListener('change', () => this.pintarMuestra());
    cancelar.addEventListener('click', () => d.close());
    f.addEventListener('submit', (e) => { e.preventDefault(); this.guardar(); });
    d.addEventListener('close', () => { this.pararMuestra(); this.pararResalte(); this.alCerrar(); });
  }

  /* ---- Abrir: lo que el libro tiene hoy ---- */
  abrir() {
    let n = null;
    try { n = this.leer(); } catch { n = null; }
    if (!n) { this.alDecir(this.tx.enSinLibro); return; }
    const c = n.colores && typeof n.colores === 'object' ? n.colores : {};
    this.colores = vacios();
    for (const k of TIPOS) for (const tema of TEMAS) {
      const par = c[k] && Array.isArray(c[k][tema]) ? c[k][tema] : [];
      this.colores[k][tema] = [colorNota(par[0]), colorNota(par[1])];
    }
    for (const v of Object.values(FUENTES_NOTA)) if (!v.sitio) cargarFuente(v.familia);
    for (const id of Object.keys(FUENTES_NOTA)) pedirConPesos(id);
    this.fv.value = letraDeVersos(n.letraVersos);
    this.ftCita.value = fuenteValida(n.tituloRef) ? n.tituloRef : '';
    this.ftDef.value = fuenteValida(n.tituloDef) ? n.tituloDef : '';
    this.pesos = pesosDeLibro(n.pesos);
    /* El ultimo grosor elegido en cada parte mientras la ventana esta abierta: si se pasa por una letra de un solo grosor y
       se vuelve a una de varios, vuelve (el mas cercano que ella tenga) */
    this.pedidos = [...this.pesos];
    for (const i of [0, 1, 2, 3]) this.rehacerPeso(i);
    this.ee.value = entradaValida(n.entrada) ? n.entrada : '';
    this.el.value = bucleValido(n.bucle) ? n.bucle : '';
    this.error.textContent = '';
    /* Como se marcan: lo del libro, y si su papel es oscuro (la muestra se pinta sobre el papel del libro) */
    this.resalte = resalteDeLibro(n.resalte);
    this.oscuro = n.oscuro === true;
    this.ponerTipo(this.tipo, true);
    if (!this.dialogo.open) this.dialogo.showModal();
    this.pintarMuestra();
    this.pintarResalte();
    (this.tipo === 'cita' ? this.bCita : this.bDef).focus();
  }

  ponerTipo(k, sinMuestra = false) {
    this.tipo = k === 'definicion' ? 'definicion' : 'cita';
    const tx = this.tx, cita = this.tipo === 'cita';
    this.bCita.setAttribute('aria-pressed', String(cita));
    this.bDef.setAttribute('aria-pressed', String(!cita));
    this.campoFv.hidden = !cita;
    this.campoFtCita.hidden = !cita;
    this.campoFtDef.hidden = cita;
    this.ayudaFtDef.hidden = cita;
    for (const i of [0, 1, 2, 3]) this.verPeso(i);
    const nombres = cita ? [tx.enTituloCita, tx.enTextoCita] : [tx.enTituloDef, tx.enTextoDef];
    this.nombresFila.forEach((s, i) => { s.textContent = nombres[i]; });
    this.verResalte();
    for (const tema of TEMAS) for (const i of [0, 1]) {
      const sel = this.selectores[`${tema}${i}`];
      sel.nombrar(`${nombres[i]}, ${tema === 'claro' ? tx.enClaro : tx.enOscuro}`.toLowerCase().replace(/^./, (l) => l.toUpperCase()));
      sel.poner(this.colores ? this.colores[this.tipo][tema][i] : '');
    }
    if (!sinMuestra) { this.pintarMuestra(); this.pintarResalte(); }
  }

  /* ---- El grosor ---- */
  /* La letra de la que depende cada grosor (sin elegir, la de siempre: Young Serif); null en la descripcion */
  letraDePeso(i) {
    if (i === 0) return this.ftCita.value || 'young-serif';
    if (i === 1) return letraDeVersos(this.fv.value);
    if (i === 2) return this.ftDef.value || 'young-serif';
    return null;
  }
  pesosOfrecidos(i) { const f = this.letraDePeso(i); return f ? pesosDeFuente(f) : TODOS_LOS_PESOS; }
  /* El de siempre, como lo pinta el lector (base.css): el titulo en Bricolage Grotesque va en 600 */
  pesoDeSiempre(i) { return (i === 0 || i === 2) && this.letraDePeso(i) === 'bricolage-grotesque' ? '600' : '400'; }
  /* El grosor que de verdad se usara: uno que la letra tiene, o 0 (el de siempre) */
  pesoEfectivo(i) { const lista = this.pesosOfrecidos(i); return lista.length > 1 && lista.includes(this.pesos[i]) ? this.pesos[i] : 0; }
  verPeso(i) { this.campoPw[i].hidden = TIPO_DE_PESO[i] !== this.tipo || this.pesosOfrecidos(i).length < 2; }
  /* Cambio la letra: el grosor pasa al mas cercano que ella tenga (o al de siempre si tiene uno solo), y la lista se rehace */
  rehacerPeso(i) {
    const lista = this.pesosOfrecidos(i), s = this.pw[i], letra = this.letraDePeso(i);
    const pedido = this.pedidos ? this.pedidos[i] : this.pesos[i];
    this.pesos[i] = (letra ? pesoMasCercano(letra, pedido) : cercano(lista, pedido)) || 0;
    s.replaceChildren(h('option', { value: '', texto: this.tx.enGrosorSiempre }), ...lista.map((w) => h('option', { value: String(w), texto: (this.tx.enPesos && this.tx.enPesos[w]) || String(w) })));
    s.value = this.pesos[i] ? String(this.pesos[i]) : '';
    this.verPeso(i);
  }

  /* ---- La muestra: los dos papeles, con los colores que de verdad usaria el lector y el efecto elegido ---- */
  pararMuestra() {
    for (const e of this.efectos) e.parar();
    this.efectos = [];
  }

  pintarMuestra() {
    if (!this.colores) return;
    this.pararMuestra();
    const cita = this.tipo === 'cita', m = MUESTRA[this.tipo], fv = letraDeVersos(this.fv.value);
    const avisos = [];
    for (const tema of TEMAS) {
      const { t, x } = this.papeles[tema];
      const par = this.colores[this.tipo][tema];
      t.textContent = m.t;
      /* El titulo en su letra: la elegida para esta clase de nota, o la de siempre; la letra a mano, mas grande */
      const ft = cita ? this.ftCita.value : this.ftDef.value, grandeT = LETRAS_GRANDES.has(ft);
      t.style.fontFamily = FUENTES_NOTA[ft] ? FUENTES_NOTA[ft].css : TITULO_SIEMPRE;
      t.style.fontSize = grandeT ? '34px' : '22px';
      t.style.lineHeight = grandeT ? '1.05' : '1.15';
      const pt = this.pesoEfectivo(cita ? 0 : 2), px = this.pesoEfectivo(cita ? 1 : 3);
      t.style.fontWeight = pt ? String(pt) : (ft === 'bricolage-grotesque' ? '600' : '400');
      x.style.fontWeight = px ? String(px) : '400';
      x.textContent = m.x;
      x.style.fontFamily = cita ? FUENTES_NOTA[fv].css : 'Georgia, serif';
      x.style.fontSize = cita && LETRAS_GRANDES.has(fv) ? '20px' : '14px';
      x.style.lineHeight = cita && LETRAS_GRANDES.has(fv) ? '1.35' : '1.55';
      [t, x].forEach((el, i) => {
        const c = par[i], k = c ? contraste(c, PAPEL_NOTA[tema]) : 21;
        /* Como el lector: un color que no llega a 3 a 1 no se usa */
        el.style.color = c && k >= CONTRASTE_LECTOR ? c : TINTA_NOTA[tema];
        if (c && k < CONTRASTE_AVISO) avisos.push({ i, tema, k });
      });
      this.efectos.push(animarNota({ titulo: t, textos: [x], entrada: this.ee.value, bucle: this.el.value, oro: () => ORO_NOTA[tema] }));
    }
    this.quieto.hidden = !reducido() || (!this.ee.value && !this.el.value);
    this.pintarAviso(avisos);
  }

  /* ---- Como se marcan: los campos de la clase elegida y la muestra ---- */
  claseDe() { return CLASE_DE_TIPO[this.tipo] || 'c'; }

  /* Los campos dicen lo de la clase elegida; el color solo con el resaltador y los segundos solo con la luz */
  verResalte() {
    if (!this.resalte) return;
    const tx = this.tx, k = this.claseDe(), r = this.resalte[k], e = tx.rsEstilos[r.estilo];
    this.rsEstilo.value = r.estilo;
    for (const i of this.rsTonos.querySelectorAll('input')) i.checked = i.value === r.tono;
    this.rsRango.value = String(r.segundos);
    this.rsRango.setAttribute('aria-valuetext', poner(tx.rsSegundos, { n: r.segundos }));
    this.rsValor.textContent = poner(tx.rsSegundos, { n: r.segundos });
    this.campoTonos.hidden = r.estilo !== 'resaltador';
    this.campoSeg.hidden = r.estilo !== 'luz';
    const impreso = r.estilo === 'resaltador' ? tx.rsImpresoColor : r.estilo === 'lineas' ? tx.rsImpresoLinea : tx.rsSoloLector;
    this.rsAyuda.textContent = [e.ayuda, r.estilo === RESALTE_DEFECTO[k].estilo ? tx.rsPorDefecto : '', impreso].filter(Boolean).join(' ');
    this.rsPapelTxt.textContent = poner(tx.rsPapel, { papel: this.oscuro ? tx.rsPapelOscuro : tx.rsPapelClaro });
    this.rsQuieto.hidden = !reducido() || !['luz', 'tinta', 'pincel'].includes(r.estilo);
  }

  pararResalte() {
    this.rsFicha = (this.rsFicha || 0) + 1;
    clearTimeout(this.rsReloj);
    if (this.rsFrame) cancelAnimationFrame(this.rsFrame);
    this.rsFrame = 0;
    if (this.rsControl) this.rsControl.parar();
    this.rsControl = null;
  }

  /* Un renglon del libro sobre su papel, con la palabra marcada como la marcara el lector (las mismas piezas: resalteLector.js).
     El resaltador ya sale impreso en la pagina (hoja.js): aqui tambien va en la palabra misma, y el lector no lo pinta encima. */
  pintarResalte() {
    this.pararResalte();
    if (!this.resalte || !this.dialogo.open) return;
    const tx = this.tx, k = this.claseDe(), r = this.resalte[k], ficha = this.rsFicha;
    const [antes, palabra, despues] = tx.rsTexto[this.tipo];
    const pal = h('span', { clase: 'tal-rs-pal', texto: palabra });
    if (r.estilo === 'resaltador') Object.assign(pal.style, { backgroundColor: tonoDe(r.tono, this.oscuro), borderRadius: ESQUINAS_MARCADOR });
    this.rsPapel.replaceChildren(h('p', {}, [antes, pal, despues]));
    if (this.oscuro) this.rsPapel.setAttribute('data-oscuro', '1'); else this.rsPapel.removeAttribute('data-oscuro');
    this.rsFrame = requestAnimationFrame(() => {
      this.rsFrame = 0;
      if (ficha !== this.rsFicha || !this.dialogo.open) return;
      const P = this.rsPapel.getBoundingClientRect(), W = pal.getBoundingClientRect();
      if (!(P.width > 0) || !(P.height > 0) || !(W.width > 0)) return;
      const lugar = { x: (W.left - P.left) / P.width, y: (W.top - P.top) / P.height, w: W.width / P.width, h: W.height / P.height };
      const nota = { k, ...sellosDeResalte(this.resalte, { oscuro: this.oscuro })[k], ...(r.estilo === 'resaltador' ? { hb: 1 } : {}) };
      const a = h('span', { clase: 'flip__nota', 'aria-hidden': 'true' });
      Object.assign(a.style, { left: `${lugar.x * 100}%`, top: `${lugar.y * 100}%`, width: `${lugar.w * 100}%`, height: `${lugar.h * 100}%` });
      this.rsPapel.append(a);
      this.rsControl = new ControlResalte();
      armarResalte(this.rsControl, { doc: document, a, nota, pg: this.rsPapel, lugar, altoPagina: P.height, p: 0, indice: 3 });
      this.rsControl.mostrar(this.rsPapel);
    });
  }

  pintarAviso(avisos) {
    const tx = this.tx, cita = this.tipo === 'cita';
    const nombre = (i) => (i === 0 ? (cita ? tx.enTituloCita : tx.enTituloDef) : (cita ? tx.enTextoCita : tx.enTextoDef));
    this.aviso.textContent = avisos.map(({ i, tema, k }) => poner(tx.enPoco, {
      p: nombre(i), tema: tema === 'claro' ? tx.enElClaro : tx.enElOscuro, hacia: tema === 'claro' ? tx.enMasOscuro : tx.enMasClaro
    }) + (k < CONTRASTE_LECTOR ? ' ' + tx.enNoSe : '')).join(' ');
  }

  /* ---- Guardar: un parche de `pagina.notas` ---- */
  /* «Estilo guardado» solo cuando la base ya lo tiene (`alGuardar` devuelve o promete true); mientras, el boton espera */
  async guardar() {
    if (!this.colores || this.guardando) return;
    const parche = {
      letraVersos: letraDeVersos(this.fv.value),
      colores: Object.fromEntries(TIPOS.map((k) => [k, { claro: [...this.colores[k].claro], oscuro: [...this.colores[k].oscuro] }])),
      entrada: entradaValida(this.ee.value) ? this.ee.value : '',
      bucle: bucleValido(this.el.value) ? this.el.value : '',
      tituloRef: fuenteValida(this.ftCita.value) ? this.ftCita.value : '',
      tituloDef: fuenteValida(this.ftDef.value) ? this.ftDef.value : '',
      pesos: cadenaDePesos([0, 1, 2, 3].map((i) => this.pesoEfectivo(i))),
      resalte: cadenaDeResalte(this.resalte)
    };
    let bien = false;
    this.guardando = true;
    this.botonGuardar.disabled = true;
    this.error.textContent = '';
    try { bien = (await this.alGuardar(parche)) === true; } catch { bien = false; }
    this.guardando = false;
    this.botonGuardar.disabled = false;
    if (!bien) { this.error.textContent = this.tx.enNoGuardo; return; }
    if (this.dialogo.open) this.dialogo.close();
    this.alDecir(this.tx.enGuardado);
  }
}
