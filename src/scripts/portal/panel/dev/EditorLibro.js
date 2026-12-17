/* Developer-Mode → Recursos (components/portal/dev/EditorLibro.astro): el UNICO lugar para «como se ve un libro en Recursos» (E4a).
   Cinco pasos: Lo basico · Como se ve · Sobre este libro · El PDF · Revisar. El Taller solo cambia el PDF y aqui llega con
   «Editar como se ve en Recursos →» (AbrirLibro.js).

   Lo propio de un libro:
     · el PDF de su idioma original y, si hay, el de cada version (otra lengua);
     · el LOMO: al elegir (o soltar) el PNG se mide AQUI, antes de subirlo, contra la regla
       de su grosor (contenido/medidas.js), y se pinta de pie en un estante pequeño. Si no
       tiene la forma, se abre la ventana de recorte (RecorteImagen.js) con el marco del
       grosor elegido (o, en automatico, el de los tres que menos corta): sale un PNG de la
       medida del ejemplo (240, 300 o 375 × 1200) y queda en el mismo campo. Si se cancela,
       no se guarda, se dice que medida debe tener y «Recortar el lomo…» la vuelve a abrir.
       Arriba, la medida ideal del grosor elegido;
     · las rutas del almacen salen del id (Libro.rutaPdf / rutaLomo), con un trozo al azar:
       el lomo, porque el cajon de imagenes es publico y un borrador no se adivina; el PDF,
       para que el de un borrador no pise el del libro ya publicado. */
import { EditorContenido } from './EditorContenido.js';
import { Libro } from '../../../contenido/Libro.js';
import { LOMOS, GROSORES, RATIO_LOMO } from '../../../contenido/medidas.js';
import { encajeDeLomo, medidaDeLomoAceptable } from '../../../contenido/taller/LomoLibro.js';
import { encajeDeRecorte } from '../../../contenido/taller/Recorte.js';
import { TONOS, colorLomo } from '../../../biblioteca.js';
import { medidasDe } from '../../archivos.js';
import { recortarImagen } from './RecorteImagen.js';
import { ponerEnInput } from '../soltar.js';
import { ElegirTipo } from './ElegirTipo.js';
import { camposDeFicha, fichaConIdioma } from '../../../contenido/FichaRecursos.js';
import { encajeContener, encajeCubrir, formaDelLomo, formaDelTaller } from '../../../contenido/VistaLomo.js';
import { tomarPedido } from './AbrirLibro.js';
import { quitarLomoViejoDelTaller } from '../../../contenido/taller/Recursos.js';

/* El grosor (de los tres) cuya forma se parece mas a la de una imagen: el que menos corta */
export const grosorMasCercano = (m) => GROSORES.reduce((a, g) => (Math.abs(Math.log((m.w / m.h) / RATIO_LOMO[g])) < Math.abs(Math.log((m.w / m.h) / RATIO_LOMO[a])) ? g : a), GROSORES[0]);

/* El color promedio del borde de una imagen (para «Rellenar» cuando no se eligio un color del lomo) */
function colorDelBorde(fuente, w, h) {
  const c = document.createElement('canvas');
  c.width = 32; c.height = Math.max(1, Math.round(32 * (h / w)));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(fuente, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let r = 0, v = 0, b = 0, n = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (x > 0 && y > 0 && x < c.width - 1 && y < c.height - 1) continue;
    const i = (y * c.width + x) * 4;
    r += d[i]; v += d[i + 1]; b += d[i + 2]; n++;
  }
  c.width = 0; c.height = 0;
  const hex = (x) => Math.round(x / n).toString(16).padStart(2, '0');
  return n ? `#${hex(r)}${hex(v)}${hex(b)}` : '#2b3a43';
}

export class EditorLibro extends EditorContenido {
  static id = 'libros';
  static Tipo = Libro;
  static plantillaVersion = 'version-libro';

  armar() {
    super.armar();
    this.lomoRevision = null;                  // { ok, texto } del ultimo PNG elegido
    const f = this.form;
    /* «¿Como es tu libro?» (E3): las dos tarjetas; un libro con otro tipo de los de antes se ve como revista y se guarda igual si nadie lo cambia */
    this.tipo = new ElegirTipo(this.$('[data-elegir-tipo="lb"]'));
    /* Un PNG nuevo puede pedir recorte; cambiar el grosor solo vuelve a medir */
    f.elements.lomo.addEventListener('change', () => this.revisarLomo(!this.poniendoRecorte));
    f.querySelectorAll('input[name="grosor"]').forEach((r) => r.addEventListener('change', () => { this.pintarIdeal(); this.revisarLomo(false); }));
    this.$('[data-lomo-recortar]').addEventListener('click', () => this.recortarLomo());
    /* Su libro en el estante, vivo: cualquier cambio de forma, grosor, color o imagen lo vuelve a pintar */
    const repintar = () => this.pintarVista();
    this.tipo.alCambiar(repintar);
    f.querySelectorAll('input[name="grosor"]').forEach((r) => r.addEventListener('change', repintar));
    f.elements.tono.addEventListener('change', repintar);
    f.elements.titulo.addEventListener('input', repintar);
    f.elements.lomo.addEventListener('change', repintar);
    this.pintarIdeal();
  }

  /* «Tamaño ideal: 300 × 1200 px (lomo medio).» o, en automatico, las tres medidas */
  pintarIdeal() {
    const lx = this.lx, g = (this.form.querySelector('input[name="grosor"]:checked') || {}).value || '';
    const e = g && LOMOS[g] ? LOMOS[g].ejemplo : null;
    this.$('[data-lomo-ideal]').textContent = e
      ? String(lx.lomoIdeal || '').replace('{w}', e.w).replace('{h}', e.h).replace('{grosor}', ((lx.grosores && lx.grosores[g]) || g).toLowerCase())
      : lx.lomoIdealAuto || '';
  }

  /* LA VENTANA DE RECORTE para el PNG elegido: el marco con la forma del grosor (el elegido o el mas cercano). Lo que
     sale es un PNG de la medida del ejemplo, que vuelve al mismo campo (y se mide otra vez: ya encaja). */
  async recortarLomo() {
    const f = this.form, input = f.elements.lomo, archivo = input.files && input.files[0];
    if (!archivo || this.recortando) return;
    /* Ocupado desde ya (antes de cualquier espera): dos clics o dos cambios seguidos no abren dos ventanas */
    this.recortando = true;
    let imagen = null;
    try {
      const m = await medidasDe(archivo, 'png');
      /* Sus medidas, de la cabecera: una imagen enorme no se abre (colgaria la pestaña) */
      if (!m || !medidaDeLomoAceptable(m)) return;
      const elegido = (f.querySelector('input[name="grosor"]:checked') || {}).value || '';
      const g = elegido && LOMOS[elegido] ? elegido : grosorMasCercano(m);
      const salida = { ancho: LOMOS[g].ejemplo.w, alto: LOMOS[g].ejemplo.h };
      imagen = await createImageBitmap(archivo);
      const r = await recortarImagen({ fuente: imagen, w: imagen.width, h: imagen.height, aspecto: salida.ancho / salida.alto, salida, estilo: 'panel' });
      if (!r) return;
      const img = { w: imagen.width, h: imagen.height };
      const e = r.modo === 'recortar' ? encajeDeRecorte(r.recorte, img, salida) : encajeDeLomo({ ancho: salida.ancho, alto: salida.alto, cabe: false }, 'rellenar', img);
      if (!e) return;
      const c = document.createElement('canvas');
      c.width = salida.ancho; c.height = salida.alto;
      const x = c.getContext('2d');
      x.fillStyle = TONOS[f.elements.tono.value] || colorDelBorde(imagen, img.w, img.h);
      x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high';
      x.drawImage(imagen, e.s.x, e.s.y, e.s.w, e.s.h, e.d.x, e.d.y, e.d.w, e.d.h);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      c.width = 0; c.height = 0;
      if (!blob) return;
      const nombre = String(archivo.name || 'lomo').replace(/\.png$/i, '') + '-recortado.png';
      this.poniendoRecorte = true;
      try { ponerEnInput(input, new File([blob], nombre, { type: 'image/png' })); } finally { this.poniendoRecorte = false; }
    } catch (e) { /* se queda el aviso de la medida */ } finally {
      if (imagen && imagen.close) imagen.close();
      this.recortando = false;
      input.focus({ preventScroll: true });
    }
  }

  get lx() { return (this.tx && this.tx.libros) || {}; }

  /* ---- «Sobre este libro»: la ficha del idioma original ---- */
  camposDeFicha() {
    const f = this.form;
    return {
      resumen: f.elements['ficha-resumen'].value, tema: f.elements['ficha-tema'].value, para_quien: f.elements['ficha-para'].value,
      claves: [...f.querySelectorAll('input[name="ficha-clave"]')].map((x) => x.value)
    };
  }
  ponerFicha(c) {
    const f = this.form;
    f.elements['ficha-resumen'].value = c.resumen;
    f.elements['ficha-tema'].value = c.tema;
    f.elements['ficha-para'].value = c.para_quien;
    f.querySelectorAll('input[name="ficha-clave"]').forEach((x, i) => { x.value = c.claves[i] || ''; });
  }

  tituloDe(l) { return l.textoEn('titulo', l.idiomaOriginal) || l.id; }
  detalleDe(l) {
    const idiomas = Object.keys(l.pdf).map((x) => x.toUpperCase()).join(' · ');
    return `#${l.id}${idiomas ? ' · ' + idiomas : ''}`;
  }

  /* ---- Del formulario a los datos de un Libro -------------------------------------------- */
  leer(f) {
    const orig = f.elements.idiomaOriginal.value;
    const titulo = { [orig]: f.elements.titulo.value };
    const subtitulo = f.elements.subtitulo.value ? { [orig]: f.elements.subtitulo.value } : {};
    for (const v of this.versiones()) {
      const l = v.querySelector('[name="v-idioma"]').value;
      const t = v.querySelector('[name="v-titulo"]').value;
      if (l && t) titulo[l] = t;
    }
    const a = this.actual;
    return {
      id: f.elements.id.value.trim(),
      idiomaOriginal: orig,
      titulo,
      subtitulo,
      seccion: f.elements.seccion.value,
      tipo: this.tipo.valor,
      grosor: (f.querySelector('input[name="grosor"]:checked') || {}).value || '',
      tono: f.elements.tono.value,
      etiquetas: f.elements.etiquetas.value.split(','),
      /* Lo ya subido se queda (solo los idiomas que siguen); lo nuevo lo pone preparar() */
      pdf: a ? Object.fromEntries(Object.entries(a.pdf).filter(([l]) => titulo[l])) : {},
      lomo: a ? { ...a.lomo } : {},
      /* La ficha del «ⓘ» (016): la del idioma original se escribe en el paso «Sobre este libro»; la de los otros idiomas se queda como
         esta (la del Taller de ese idioma, o la que ya habia) */
      ficha: fichaConIdioma(a && a.ficha ? a.ficha : {}, orig, this.camposDeFicha()),
      orden: a ? a.orden : 0
    };
  }

  /* Las subidas pendientes y sus rutas (salen del id y del idioma, con un trozo al azar:
     el PDF nuevo de un borrador no pisa el del libro publicado, que la web sigue usando) */
  preparar(datos) {
    const f = this.form;
    const subidas = [];
    const pdf = (lang, input) => {
      const archivo = input && input.files && input.files[0];
      const ruta = Libro.rutaPdf(datos.id, lang, this.sufijo());
      if (!archivo || !ruta) return;
      datos.pdf[lang] = ruta;
      subidas.push({ ruta, archivo });
    };
    pdf(datos.idiomaOriginal, f.elements.pdf);
    for (const v of this.versiones()) pdf(v.querySelector('[name="v-idioma"]').value, v.querySelector('[name="v-pdf"]'));
    const lomo = f.elements.lomo.files && f.elements.lomo.files[0];
    if (lomo) {
      const ruta = Libro.rutaLomo(datos.id, 'todos', 'png', this.sufijo());
      if (ruta) { datos.lomo = { todos: ruta }; subidas.push({ ruta, archivo: lomo }); }
    }
    return subidas;
  }

  /* Un lomo que no encaja no se guarda (la regla de medidas.js, medida aqui antes de subir) */
  avisosPropios() {
    const r = this.lomoRevision;
    return r && !r.ok ? [{ campo: 'lomo', clave: 'proporcionLomo', bloquea: true }] : [];
  }
  mostrarErrores(errores, avisos) {
    /* El texto del lomo ya esta escrito debajo (con sus medidas): aqui solo se marca */
    const sinLomo = errores.filter((e) => e.clave !== 'proporcionLomo');
    super.mostrarErrores(sinLomo.length === errores.length ? errores : [...sinLomo, { campo: 'lomo', clave: 'ruta' }], avisos);
    if (sinLomo.length !== errores.length && this.lomoRevision) this.marcar(this.campoDe('lomo'), this.lomoRevision.texto);
  }

  /* ---- De un Libro guardado al formulario --------------------------------------------------- */
  poner(l) {
    const f = this.form;
    f.elements.idiomaOriginal.value = l.idiomaOriginal;
    f.elements.titulo.value = l.titulo[l.idiomaOriginal] || '';
    f.elements.subtitulo.value = l.subtitulo[l.idiomaOriginal] || '';
    f.elements.id.value = l.id;
    f.elements.seccion.value = l.seccion;
    const marcar = (nombre, valor) => f.querySelectorAll(`input[name="${nombre}"]`).forEach((r) => { r.checked = r.value === valor; });
    this.tipo.poner(l.tipo);
    marcar('grosor', l.grosor || '');
    f.elements.tono.value = l.tono || '';
    f.elements.etiquetas.value = l.etiquetas.join(', ');
    this.ponerFicha(camposDeFicha(l.ficha, l.idiomaOriginal));
    for (const lang of Object.keys(l.titulo)) {
      if (lang !== l.idiomaOriginal) this.agregarVersion({ lang, titulo: l.titulo[lang], ia: l.ia.traducidoConIA(lang), pdf: !!l.pdf[lang] });
    }
    this.ponerIA(l.ia);
    this.pintarYaSubidos(l);
  }
  ponerVersion(v, d) {
    v.querySelector('[name="v-idioma"]').value = d.lang;
    v.querySelector('[name="v-titulo"]').value = d.titulo || '';
    v.querySelector('[name="v-ia"]').checked = !!d.ia;
    const ya = v.querySelector('[data-pdf-ya]');
    if (ya) ya.hidden = !d.pdf;
  }
  pintarYaSubidos(l) {
    this.$('[data-pdf-ya]').hidden = !l.pdf[l.idiomaOriginal];
    this.$('[data-lomo-ya]').hidden = !Object.keys(l.lomo).length;
    this.lomoRevision = null;
    this.$('[data-lomo-medida]').textContent = '';
    this.$('[data-estante]').hidden = true;
    this.$('[data-lomo-recortar]').hidden = true;
    this.pintarIdeal();
  }
  abrir(entrada) {
    super.abrir(entrada);
    if (!entrada) {
      this.tipo.poner('tapa-dura');           // el de siempre para un libro nuevo (el formulario ya se vacio)
      this.$('[data-pdf-ya]').hidden = true;
      this.$('[data-lomo-ya]').hidden = true;
      this.lomoRevision = null;
      this.$('[data-lomo-medida]').textContent = '';
      this.$('[data-estante]').hidden = true;
      this.$('[data-lomo-recortar]').hidden = true;
      this.pintarIdeal();
    }
  }

  /* Cambiar el tipo de un libro YA publicado no pide subir el PDF otra vez: se guarda la fila, y el estante cambia en la proxima
     madrugada (el disparador `tocar_editado` cambia la huella y la web se arma). Aqui solo se DICE. */
  async guardar(op = {}) {
    const antes = this.entrada && this.entrada.enBase ? this.entrada.enBase.tipo : '';
    /* Si en este mismo guardado se sube un PDF nuevo, «no hace falta subir el PDF» seria falso: se queda el aviso de siempre */
    const subePdf = [...this.form.querySelectorAll('input[type="file"][name="pdf"], input[type="file"][name="v-pdf"]')].some((i) => i.files && i.files.length);
    const bien = await super.guardar(op);
    if (bien && op.publicar && !subePdf && antes && this.actual && this.actual.tipo !== antes && this.lx.tipoListo) this.avisar(this.lx.tipoListo);
    return bien;
  }

  /* ---- Abrir un libro que pide el Taller («Editar como se ve en Recursos →») ---------------------- */
  alEntrar() {
    super.alEntrar();
    const id = tomarPedido();
    if (id) this.abrirPedido(id);
  }
  async abrirPedido(id) {
    if (!this.existe || !this.repo) return;
    /* «Recursos» empieza con las tarjetas de «¿Qué vas a subir?» (panel/Recursos.js): el editor se ensena, para que el enlace del Taller
       no deje a quien lo pulsa frente a las tarjetas */
    const raiz = this.caja.closest('[data-recursos]');
    if (raiz) {
      const elegir = raiz.querySelector('[data-recursos-elegir]'), libro = raiz.querySelector('[data-recursos-libro]');
      if (elegir) elegir.hidden = true;
      if (libro) libro.hidden = false;
    }
    const abierto = !this.form.hidden;
    if (abierto && this.entrada && this.entrada.id === id) { this.pasos.ir('aspecto', { foco: false }); return; }
    /* Con cambios sin guardar en otro libro no se abre este encima: se dice por que */
    if (abierto && this.sucio) { this.avisar(this.lx.abrirOcupado); return; }
    if (!(await this.recargar())) return;            // la lista de ahora: el Taller acaba de publicar
    const e = this.lista.find((x) => x.id === id);
    if (!e) return;
    this.abrir(e);
    this.pasos.ir('aspecto', { foco: false });
  }

  /* ---- Revisar: el lomo como se vera en el estante ------------------------------------------- */
  /* ---- Revisar: lo que se puso en cada paso (en lugar de «Listo.») y Publicar cerrado mientras algo falta ---- */
  resumenDePaso(id) {
    const f = this.form, lx = this.lx;
    const lleno = (plantilla, datos) => Object.entries(datos).reduce((t, [k, v]) => t.split(`{${k}}`).join(v), plantilla || '');
    if (id === 'basico') {
      const sel = f.elements.seccion;
      const tema = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.trim() : '';
      return lleno(lx.resumenBasico, { titulo: f.elements.titulo.value.trim() || lx.resumenSinTitulo, tema, ruta: `/es/recursos/#${f.elements.id.value.trim()}` });
    }
    if (id === 'aspecto') {
      const g = (f.querySelector('input[name="grosor"]:checked') || {}).value || '';
      const hayLomo = !!(f.elements.lomo.files && f.elements.lomo.files[0]) || !!(this.actual && this.actual.lomo && Object.keys(this.actual.lomo).length);
      const nombresTipo = (this.ctx.p && this.ctx.p.elegirTipo) || {};
      const tipo = this.tipo.visible === 'revista' ? (nombresTipo.revista || {}).nombre : (nombresTipo.tapaDura || {}).nombre;
      return lleno(lx.resumenAspecto, {
        tipo: tipo || '',
        grosor: g ? lleno(lx.resumenGrosor, { g: String((lx.grosores && lx.grosores[g]) || g).toLowerCase() }) : lx.resumenAspectoAuto,
        lomo: hayLomo ? lx.resumenLomoImagen : lx.resumenLomoAuto
      });
    }
    if (id === 'ficha') {
      const linea = String(f.elements['ficha-resumen'].value || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '';
      return linea ? (linea.length > 110 ? `${linea.slice(0, 107).trimEnd()}…` : linea) : lx.resumenSinFicha;
    }
    if (id === 'pdf') {
      const a = f.elements.pdf.files && f.elements.pdf.files[0];
      const base = a ? lleno(lx.resumenPdfElegido, { archivo: a.name }) : lx.resumenPdfPuesto;
      const otros = [...f.querySelectorAll('[data-version] select[name="v-idioma"]')].map((s) => s.value).filter(Boolean);
      return otros.length ? `${base} · ${lleno(lx.resumenOtrosIdiomas, { idiomas: otros.join(', ') })}` : base;
    }
    return '';
  }
  /* Publicar queda cerrado y apagado mientras algo falta o esta mal, y la linea de arriba dice QUE (no solo «completa lo marcado») */
  alPintarRevisar(porPaso) {
    const lx = this.lx, pub = this.boton('publicar');
    const faltan = [], mal = [];
    for (const p of porPaso.values()) { p.falta.forEach((n) => faltan.push(n)); p.mal.forEach((n) => mal.push(n)); }
    const nombre = (n) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);
    const unir = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).map(nombre).join(', ')} y ${nombre(xs[xs.length - 1])}` : nombre(xs[0] || ''));
    const dice = [];
    if (faltan.length) dice.push(String(lx.faltaParaPublicar || '').replace('{campos}', unir(faltan)));
    if (mal.length) dice.push(String(lx.revisaParaPublicar || '').replace('{campos}', unir(mal)));
    pub.disabled = dice.length > 0;
    const estado = this.$('[data-revisar-estado]');
    if (dice.length && estado) estado.textContent = `${estado.textContent.replace(String(this.tx.revisar.faltaAlgo || ''), '').trim()} ${dice.join(' ')}`.trim();
  }
  /* Si ahora el libro lleva su propio lomo, la copia vieja que llego del Taller se quita de «portadas» (lo publicado antes ya no la usa) */
  despuesDePublicar(publicadoAntes, nuevo) { return quitarLomoViejoDelTaller({ be: this.ctx.be, publicadoAntes, nuevo }); }
  /* «Como se ve» muestra su libro en el estante desde que se entra al paso */
  alEntrarPaso(id) { if (id === 'aspecto') this.pintarVista(); }
  pintarRevisar() {
    super.pintarRevisar();
    this.pintarVista();
  }
  /* La imagen: la recien elegida (aun sin subir) o la que ya esta en «portadas» (lomo.<idioma> o lomo.todos); sin ninguna, el lomo
     se dibuja solo, con el color y el titulo. Siempre en un canvas: la politica de contenido no deja <img> de fuera. */
  async pintarVista() {
    const lienzos = [...this.caja.querySelectorAll('[data-vista-lomo]')], notas = [...this.caja.querySelectorAll('[data-vista-nota]')];
    if (!lienzos.length) return;
    const turno = (this.turnoVista = (this.turnoVista || 0) + 1);
    const lx = this.lx, f = this.form;
    const grosor = (f.querySelector('input[name="grosor"]:checked') || {}).value || '';
    let imagen = null, delTaller = false, texto = `${lx.vistaAuto} ${lx.vistaDelTaller}`;
    const archivo = f.elements.lomo.files && f.elements.lomo.files[0];
    try {
      if (archivo) { imagen = await createImageBitmap(archivo); texto = lx.vistaElegida; }
      else {
        const lomo = this.actual && this.actual.lomo ? this.actual.lomo : {};
        const ruta = lomo[f.elements.idiomaOriginal.value] || lomo.todos || '';
        const be = this.ctx.be;
        if (ruta && be && be.contenido && typeof be.contenido.descargar === 'function') {
          /* la imagen ya bajada se recuerda por su ruta: escribir el titulo repinta sin volver a pedirla */
          let r = this.vistaBajada && this.vistaBajada.ruta === ruta ? this.vistaBajada.r : null;
          if (!r) { r = await this.ctx.aTiempo(be.contenido.descargar(ruta)); if (r && r.ok && r.blob) this.vistaBajada = { ruta, r }; }
          if (r && r.ok && r.blob) {
            imagen = await createImageBitmap(r.blob);
            /* La que llego del Taller (lomos/<id>-t…) no tiene forma de ningun grosor: se ve entera y con su ancho */
            delTaller = !!this.actual && Libro.esLomoDelTaller(ruta, this.actual.id);
            texto = delTaller ? lx.vistaDelTallerPuesta : lx.vistaImagen;
          } else texto = lx.vistaNoCargo;
        }
      }
    } catch (e) { imagen = null; texto = lx.vistaNoCargo; }
    if (turno !== this.turnoVista) { if (imagen && imagen.close) imagen.close(); return; }
    for (const lienzo of lienzos) this.dibujarVista(lienzo, { tipo: this.tipo.valor || 'tapa-dura', grosor, tono: f.elements.tono.value, titulo: f.elements.titulo.value, imagen, delTaller });
    if (imagen && imagen.close) imagen.close();
    for (const nota of notas) nota.textContent = texto;
  }
  /* El hueco y el alto son los del estante (VistaLomo.js): la imagen lo CUBRE, de pie y recortada (object-fit: cover).
     La del Taller (`delTaller`) no se recorta: toma el ancho de su proporcion y se ve ENTERA (object-fit: contain), como en la estanteria. */
  dibujarVista(lienzo, { tipo, grosor, tono, titulo, imagen, delTaller = false }) {
    const c = lienzo.getContext('2d');
    const H = 200, margen = 14, tabla = 12;
    const propia = imagen && delTaller ? formaDelTaller(imagen.width / imagen.height, tipo) : null;
    const forma = propia || formaDelLomo(tipo, grosor);
    const alto = Math.round(H * forma.alto), ancho = Math.max(20, Math.round(alto * forma.ratio));
    lienzo.width = 160; lienzo.height = margen + H + tabla;
    const x0 = Math.round((lienzo.width - ancho) / 2), y0 = margen + H - alto;
    c.clearRect(0, 0, lienzo.width, lienzo.height);
    /* la tabla de nogal */
    const madera = c.createLinearGradient(0, margen + H, 0, margen + H + tabla);
    madera.addColorStop(0, '#6b4a33'); madera.addColorStop(1, '#3d281b');
    c.fillStyle = madera;
    c.fillRect(0, margen + H, lienzo.width, tabla);
    const entera = propia ? encajeContener({ w: imagen.width, h: imagen.height }, { w: ancho, h: alto }) : null;
    const e = imagen && !propia ? encajeCubrir({ w: imagen.width, h: imagen.height }, { w: ancho, h: alto }) : null;
    if (entera) {
      /* el color del libro rellena lo que sobra a los lados, igual que background-color en la estanteria */
      c.fillStyle = colorLomo(TONOS[tono] || null).fondo;
      c.fillRect(x0, y0, ancho, alto);
      c.imageSmoothingQuality = 'high';
      c.drawImage(imagen, x0 + entera.d.x, y0 + entera.d.y, entera.d.w, entera.d.h);
    } else if (e) {
      c.imageSmoothingQuality = 'high';
      c.drawImage(imagen, e.s.x, e.s.y, e.s.w, e.s.h, x0, y0, ancho, alto);
    } else {
      const color = colorLomo(TONOS[tono] || null);
      c.fillStyle = color.fondo;
      c.fillRect(x0, y0, ancho, alto);
      c.save();
      c.translate(x0 + ancho / 2, y0 + 10);
      c.rotate(Math.PI / 2);
      c.fillStyle = color.tinta;
      c.font = `600 ${Math.max(9, Math.min(15, Math.round(ancho * 0.45)))}px sans-serif`;
      c.textBaseline = 'middle';
      c.fillText(String(titulo || '').slice(0, 28), 0, 0, alto - 20);
      c.restore();
    }
    /* un hilo de luz arriba y la sombra del lado, como en el estante */
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(x0, y0, ancho, 1);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x0 + ancho - 2, y0, 2, alto);
  }

  /* ---- El lomo: medirlo y pintarlo antes de subirlo ---------------------------------------- */
  /* `conRecorte`: un PNG recien elegido sin la forma del lomo abre la ventana de recorte */
  async revisarLomo(conRecorte = false) {
    const f = this.form;
    const archivo = f.elements.lomo.files && f.elements.lomo.files[0];
    const salida = this.$('[data-lomo-medida]');
    const estante = this.$('[data-estante]');
    const recortar = this.$('[data-lomo-recortar]');
    const lx = this.lx;
    this.quitarError(f.elements.lomo);
    recortar.hidden = true;
    if (!archivo) { this.lomoRevision = null; salida.textContent = ''; estante.hidden = true; return; }
    const m = await medidasDe(archivo, 'png');
    /* Una imagen enorme (de su cabecera) no se dibuja ni se recorta: colgaria la pestaña */
    if (m && !medidaDeLomoAceptable(m)) {
      this.lomoRevision = { ok: false, texto: lx.lomoGrande };
      salida.textContent = lx.lomoGrande;
      salida.classList.add('dev__medida--mal');
      estante.hidden = true;
      return;
    }
    const grosor = (f.querySelector('input[name="grosor"]:checked') || {}).value || '';
    /* Con el grosor automatico vale cualquiera de los tres (aun no se sabe cuantas paginas tendra) */
    const reglas = grosor ? [grosor] : GROSORES;
    const resultados = reglas.map((g) => ({ g, r: LOMOS[g].revisar(m) }));
    const bueno = resultados.find((x) => x.r.ok);
    const llenar = (plantilla, g) => plantilla
      .replace('{w}', m ? m.w : '?').replace('{h}', m ? m.h : '?')
      .replace('{grosor}', (lx.grosores && lx.grosores[g] || g).toLowerCase())
      .replace('{ew}', LOMOS[g].ejemplo.w).replace('{eh}', LOMOS[g].ejemplo.h);
    let texto;
    if (bueno) texto = llenar(lx.lomoMide, bueno.g);
    else if (!m) texto = lx.lomoIlegible;
    else if (resultados.some((x) => x.r.clave === 'pequeno')) texto = llenar(lx.lomoPequeno, reglas[0]);
    else texto = grosor ? llenar(lx.lomoMal, grosor) : llenar(lx.lomoMalAuto, 'medio');
    this.lomoRevision = { ok: !!bueno, texto };
    salida.textContent = texto;
    salida.classList.toggle('dev__medida--mal', !bueno);
    if (m) await this.pintarLomo(archivo, m); else estante.hidden = true;
    /* Sin la forma (no solo chico): se recorta aqui mismo, en vez de quedar sin guardar */
    const sinForma = !bueno && m && resultados.some((x) => x.r.clave === 'proporcion');
    recortar.hidden = !sinForma;
    if (sinForma && conRecorte) await this.recortarLomo();
  }

  /* El lomo de pie, a su proporcion, en un canvas (sin pedir img-src a la politica de
     contenido: el archivo no sale del navegador hasta guardar) */
  async pintarLomo(archivo, m) {
    const lienzo = this.$('[data-lomo-vista]');
    const estante = this.$('[data-estante]');
    try {
      const imagen = await createImageBitmap(archivo);
      const alto = 240;
      const ancho = Math.max(8, Math.round(alto * (m.w / m.h)));
      lienzo.width = ancho;
      lienzo.height = alto;
      const c = lienzo.getContext('2d');
      c.clearRect(0, 0, ancho, alto);
      c.drawImage(imagen, 0, 0, ancho, alto);
      if (imagen.close) imagen.close();
      estante.hidden = false;
    } catch (e) {
      estante.hidden = true;
    }
  }
}
