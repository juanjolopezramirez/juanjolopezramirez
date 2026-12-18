/* DEVELOPER-MODE → TALLER (components/portal/dev/Taller.astro): donde se escriben los libros.

   La lista de libros vive en el panel. Al abrir uno, la mesa ocupa toda la ventana (Mesa.js): se pasa a
   <body>, porque el marco del panel tiene un filtro y atraparia a lo que quiera cubrir la pantalla.

   Esta clase hace lo que no es de la mesa: abrir y cerrar, la migracion, los conflictos entre pestañas,
   las copias y el PDF. Lo que se guarda pasa por TextoLibro.js y un libro nunca se corta: si no cabe, se
   dice. Si otra pestaña cambio lo mismo, el guardado se detiene y pregunta (Repositorio.decidir).

   El celular es para leer y revisar: lo decide el dedo (`TELEFONO`), no el ancho, porque ampliar la
   pantalla en un computador tambien la hace angosta y ahi se sigue escribiendo. */
import { Seccion } from '../Seccion.js';
import { Obra, Capitulo } from '../../../contenido/taller/Obra.js';
import { colorDeLetra, ConfigPagina, IMAGEN_INDICE_ALTOS, tamanoDeNumero, LADO_MAX, LADO_MIN, mmAPx, pxAMm, TAMANOS } from '../../../contenido/taller/ConfigPagina.js';
import { limpiarContenido, llavesDe, propiosAGuardar, propiosDe } from '../../../contenido/taller/TextoLibro.js';
import { rutasDelLibro } from '../../../contenido/taller/RutasLibro.js';
import { aVersion2, necesitaMigrar } from '../../../contenido/taller/Migrar.js';
import { aHoja, capitulosParaIndice } from '../../../contenido/taller/hoja.js';
import { avisoDeLibres } from '../../../contenido/taller/MarcasLibre.js';
import { colorValido } from '../../../contenido/taller/marcas.js';
import { IDIOMAS } from '../../../contenido/comun.js';
import { Cinta } from './taller/Cinta.js';
import { NotaEditor } from './taller/NotaEditor.js';
import { Burbuja } from './taller/Burbuja.js';
import { Mesa } from './taller/Mesa.js';
import { VistaLibro } from './taller/VistaLibro.js';
import { Imagenes } from './taller/Imagenes.js';
import { esSvg, svgAPng } from './taller/SvgAImagen.js';
import { Vista } from './taller/Vista.js';
import { cargarFuente, esperarLetras } from './taller/Fuentes.js';
import { importarPdf, subirPdf } from './taller/Importar.js';
import { Formulas } from './taller/Formulas.js';
import { VersionNueva } from './taller/VersionNueva.js';
import { ConsultaVoz } from './taller/ConsultaVoz.js';
import { bajarLibro, entregar, nombreDeArchivo } from './taller/Descarga.js';
import { SelectorColor } from './taller/SelectorColor.js';
import { Selector } from './taller/Selector.js';
import { BorrarLibro } from './taller/BorrarLibro.js';
import { Publicar } from './taller/Publicar.js';
import { Ficha } from './taller/Ficha.js';
import { Apertura } from './taller/Apertura.js';
import { contextoDeLomo, LomoSubido } from './taller/LomoSubido.js';
import { PanelRenglones } from './taller/PanelRenglones.js';
import { GuardadoDeObra } from './taller/GuardarObra.js';
import { ratioDeHoja } from '../../../contenido/taller/RevisarPdf.js';
import { icono } from './taller/iconos.js';
import { familiaCss } from '../../../contenido/taller/fuentes.js';
import { VOCES_A_MANO } from '../../../contenido/taller/voces.js';
import { RECIENTES_MAX, casiComoLaTinta, colorDeVoz, coloresDeVoces, marcasPocoVisibles, seAclaraEn, textosPocoVisibles, variablesDe } from '../../../contenido/taller/colores.js';
import { tintaDeMarcas } from '../../../contenido/taller/TintaMarcas.js';
import { ATAJOS, FRANJA_COLOR, FRANJA_MAX_MM, FRANJA_MIN_MM, FRANJA_PASO_MM, anchoReal, atajoDe, limpiarFranja } from '../../../contenido/taller/Franja.js';
import { AL_FINAL, hojasDeIndice } from '../../../contenido/taller/IndiceLibro.js';
import { armar } from '../../../contenido/taller/armar.js';
import { estiloDeLomo } from '../../../contenido/taller/LomoLibro.js';
import { COMBINACIONES, combinacionDe, LUGARES_CABEZA, lugaresDeCombinacion, PAGINAS_CABEZA } from '../../../contenido/taller/CabezaLibro.js';
import { rellenar } from './taller/rellenar.js';

const COPIA_MS = 10 * 60 * 1000;
const ARMADO_MS = 5000;
const TELEFONO = '(hover: none) and (pointer: coarse)';
const FALLAS = ['red', 'conflicto', 'permiso', 'lleno'];
const azar = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
const enTelefono = () => window.matchMedia(TELEFONO).matches;
const DICHO_MS = 7000;
const GUARDAR_COLORES_MS = 800;
const REINTENTO_OBRA_MS = 5000;
/* Cuando la base pide reintentar (un guardado nuestro llego antes), el siguiente intento va casi enseguida */
const TARDE_OBRA_MS = 400;
const IMAGENES_MS = 15 * 60 * 1000;
const CAMPOS_CAPITAL = new Set(['capitalEstilo', 'capitalFuente', 'capitalLineas', 'capitalSepara']);
/* Los margenes listos, en mm. «Normal» es el de un libro nuevo: sale de ConfigPagina, no se repite aqui. */
const MARGENES_LISTOS = {
  normal: new ConfigPagina({}).margenes,
  estrecho: { sup: 12, inf: 14, izq: 12, der: 12 },
  amplio: { sup: 25, inf: 28, izq: 25, der: 25 }
};

function recorrer(n, fn) { fn(n); (n.content || []).forEach((h) => recorrer(h, fn)); }
function sinAlt(doc) {
  let n = 0;
  recorrer(doc, (x) => {
    const a = x.attrs || {};
    if (x.type === 'imagen' && !a.alt && !a.decorativa) n++;
    if (x.type === 'paginaLibre') {
      if (a.fondo && !a.alt && (a.texto || '').length < 20) n++;
      (a.objetos || []).forEach((o) => { if (o.tipo === 'imagen' && !o.alt && !o.decorativa) n++; });
    }
  });
  return n;
}

export class Taller extends Seccion {
  constructor(raiz, ctx) {
    super(raiz.querySelector('[data-taller]'), ctx);
    this.tx = (ctx.p && ctx.p.taller) || {};
    this.pestana = crypto.randomUUID();
    this.obra = null;
    this.mesa = null;
    this.ultimaCopia = 0;
    this.imprimirId = 0;
    this.enFalla = false;
    this.estados = new Map();
    this.conflictos = [];
    this.turnoError = 0;
    this.turnoObra = 0;
    this.sesion = 0;
    if (!this.caja) return;
    const q = (s) => this.caja.querySelector(s);
    this.q = q;
    this.lista = q('[data-tal-obras]');
    this.nodoMesa = q('[data-tal-mesa]');
    this.casaMesa = this.nodoMesa.parentElement;
    const m = (s) => this.nodoMesa.querySelector(s);
    this.m = m;
    this.estado = m('[data-tal-estado]');
    this.anuncio = m('[data-tal-anuncio]');
    this.dicho = m('[data-tal-dicho]');
    this.nodoMesa.addEventListener('keydown', (e) => {
      if (e.key === 'F6' && this.mesa) { e.preventDefault(); this.mesa.saltar(e.shiftKey ? -1 : 1); }
    });
    this.conflicto = m('[data-tal-conflicto]');
    this.avance = m('[data-tal-avance]');
    this.errorEl = m('[data-tal-error]');
    this.imagenes = new Imagenes((r) => ctx.be.taller.bajar(r));
    if (import.meta.env.DEV) { window.__imagenesTaller = this.imagenes; window.__taller = this; }
    q('[data-tal-crear]').addEventListener('submit', (e) => { e.preventDefault(); this.crear(e.currentTarget); });
    this.borrador = new BorrarLibro(q('[data-tal-borrar]'), {
      tx: this.tx,
      be: () => this.be,
      textoDe: (c) => this.ctx.textoDe(c),
      copia: (id) => this.copiaDe(id),
      /* El libro ya se borro: aunque la lista no se pueda volver a pedir, el aviso se ve */
      alBorrar: async (aviso) => { try { await this.cargarLista(); } catch (e) { /* la lista vieja se queda */ } finally { this.avisar(aviso); } }
    });
    m('[data-tal-volver]').addEventListener('click', () => this.volver());
    m('[data-tal-titulo]').addEventListener('change', (e) => { this.obra.titulo = e.target.value.trim() || this.obra.titulo; e.target.value = this.obra.titulo; this.guardarObra(); if (this.mesa && this.obra.pagina.cabeza.ver) { this.mesa.repintarHojas(); if (this.mesa.hojaActiva) this.mesa.alElegir(this.mesa.hojaActiva); } else if (this.mesa) this.mesa.refrescarCreditos(); /* el encabezado puede decir el titulo */ });
    m('[data-tal-deshacer]').addEventListener('click', () => this.historia('undo'));
    m('[data-tal-rehacer]').addEventListener('click', () => this.historia('redo'));
    m('[data-tal-libro]').addEventListener('click', (e) => this.vistaLibro.abrir(e.currentTarget));
    m('[data-tal-imprimir]').addEventListener('click', () => this.sacarPdf());
    m('[data-tal-bajar]').addEventListener('click', () => this.bajar());
    /* Compartir con un enlace privado: sube el PDF que se saco y crea los enlaces (taller/Publicar.js) */
    this.publicar = new Publicar(m('[data-tal-compartir-dialogo]'), {
      tx: this.tx, be: () => this.be, textoDe: (c) => ctx.textoDe(c), fecha: (d) => ctx.fecha(d), lang: ctx.lang,
      contexto: () => this.contextoDeCompartir(), obraId: () => (this.obra ? this.obra.id : '')
    });
    m('[data-tal-compartir]').addEventListener('click', () => this.publicar.abrir());
    /* La ficha del libro (016): se escribe desde «Ajustes del libro» (taller/Ficha.js) y se guarda con el libro */
    this.ficha = new Ficha(m('[data-tal-ajustes]'), { tx: this.tx, leer: () => (this.obra ? this.obra.ficha : null), alDecir: (t) => this.decir(t),
      alGuardar: async (f) => { if (!this.obra) return false; this.obra.ficha = f; this.obraSucia = true; return (await this.guardarObra()) === true; } });
    /* Cuanto se ve la portada al abrir un enlace privado a una pagina (taller/Apertura.js): se elige en «Ajustes del libro», vive en pagina.apertura y se escribe en la edicion al subir el PDF */
    this.apertura = new Apertura(m('[data-tal-ajustes]'), { tx: this.tx, leer: () => (this.obra ? this.obra.pagina.apertura.tapaMs : null), alDecir: (t) => this.decir(t),
      alCambiar: (ms) => { if (!this.obra) return false; this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), apertura: { tapaMs: ms } }); return this.guardarObra(); } });
    m('[data-tal-version]').addEventListener('click', () => this.guardarVersion());
    m('[data-tal-quedarme]').addEventListener('click', () => this.resolver(true));
    m('[data-tal-traer]').addEventListener('click', () => this.resolver(false));
    this.version = new VersionNueva(m('[data-tal-version-nueva]'), {
      abierto: () => !!this.mesa, alGuardar: () => this.vaciarTodo(), alFallar: () => this.error('noGuardado'), alAvisar: () => this.decir(this.tx.versionNueva),
      alRecargar: () => location.reload()      // vuelve a la lista de libros: el portal no guarda nada en el navegador
    });
    this.consulta = new ConsultaVoz(this.nodoMesa, { tx: this.tx, mesa: () => this.mesa, idioma: () => (this.obra && this.obra.idioma === 'en' ? 'en' : 'es'), alDecir: (t) => this.decir(t) });
    this.formulas = new Formulas(m('[data-tal-formula]'), { tx: this.tx, alError: (c) => this.error(c) });
    this.prepararPagina();
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.vaciarTodo(); });
    window.addEventListener('beforeunload', (e) => { if (this.haySinGuardar()) e.preventDefault(); });
  }

  get be() { return this.ctx.be; }

  alEntrar() {
    this.limpiar();
    if (!this.be || !this.be.taller) { this.avisar(this.tx.sinBase); return; }
    if (!this.obra) this.cargarLista();
  }

  /* Lo que se anuncia tambien se lee en el pie: quien no usa lector de pantalla necesita saberlo igual */
  decir(t) {
    this.anuncio.textContent = '';
    this.dicho.textContent = t || '';
    this.dicho.title = t || '';
    clearTimeout(this.relojDicho);
    this.relojDicho = setTimeout(() => { this.dicho.textContent = ''; this.dicho.title = ''; }, DICHO_MS);
    clearTimeout(this.relojAnuncio);
    this.relojAnuncio = setTimeout(() => { this.anuncio.textContent = t || ''; }, 30);
  }

  /* El error se queda a la vista en la mesa; en la lista, donde siempre */
  error(clave) {
    const c = clave === 'lleno' ? 'tallerLleno' : clave;
    if (!this.obra) { super.error(c); return; }
    this.errorEl.textContent = '';
    this.errorEl.hidden = false;
    clearTimeout(this.relojTexto);
    this.relojTexto = setTimeout(() => { this.errorEl.textContent = this.ctx.textoDe(c); }, 30);
    clearTimeout(this.relojError);
    /* No se va solo: tras un rato, con lo proximo que se haga. Si se va mientras se mira a otro lado, no se supo */
    const turno = ++this.turnoError;
    this.relojError = setTimeout(() => {
      const quitar = () => { if (turno === this.turnoError) this.errorEl.hidden = true; };
      this.nodoMesa.addEventListener('pointerdown', quitar, { once: true });
      this.nodoMesa.addEventListener('keydown', quitar, { once: true });
    }, 7000);
  }

  /* ---- Las obras ---- */
  async cargarLista(enfocar = '') {
    const r = await this.ctx.aTiempo(this.be.taller.obras());
    if (r.error) { this.error(r.error); return; }
    this.lista.replaceChildren();
    for (const o of r.filas) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tal-obra';
      b.textContent = o.titulo;
      b.addEventListener('click', () => this.abrirObra(o.id));
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'tal-accion tal-accion--aviso tal-obra__borrar';
      const nombre = (this.tx.borrarLibro || '').split('{titulo}').join(o.titulo);
      x.setAttribute('aria-label', nombre);
      x.title = nombre;
      x.append(icono('eliminar'));
      /* Mientras ese libro se abre no se borra: la mesa quedaria sobre un libro que ya no existe */
      x.addEventListener('click', () => { if (!this.abriendo && !this.obra) this.borrador.abrir({ id: o.id, titulo: o.titulo, libroId: o.libroId || '' }); });
      li.className = 'tal-obra-fila';
      li.append(b, x);
      this.lista.append(li);
      if (o.id === enfocar) b.focus();
    }
    this.q('[data-tal-sin-obras]').hidden = r.filas.length > 0;
  }

  async crear(f) {
    const titulo = f.elements.titulo.value.trim();
    if (!titulo) { this.error('invalido'); return; }
    if (!this.be || !this.be.taller) { this.avisar(this.tx.sinBase); return; }
    /* Un libro nuevo cuenta como un libro de papel: la portada y su respaldo no llevan numero (Numeracion.js) */
    const obra = new Obra({ titulo, pagina: new ConfigPagina({ numeracion: { modo: 'libro' } }).aDatos() });
    const r = await this.be.taller.crearObra(obra.aDatos());
    if (r.error) { this.error(r.error); return; }
    f.reset();
    await this.abrirObra(r.id);
  }

  /* Un doble clic no abre dos veces: la segunda dejaria editores huerfanos que aun guardan */
  async abrirObra(id) {
    if (this.abriendo) return;
    this.abriendo = true;
    try { await this.abrirYa(id); } finally { this.abriendo = false; }
  }

  async abrirYa(id) {
    clearTimeout(this.relojImagenes);
    this.limpiar();
    const sesion = this.sesion;
    const r = await this.ctx.aTiempo(this.be.taller.abrir(id));
    if (r.error) { this.error(r.error); return; }
    let capitulos = r.capitulos.map((c) => new Capitulo(c));
    if (!capitulos.length) {
      const c = await this.be.taller.crearCapitulo(id);
      if (c.error) { this.error(c.error); return; }
      capitulos = [new Capitulo(c.fila)];
    }
    /* Lo que venga de la version anterior: una copia, y se convierte */
    let faltaPdf = false;
    if (capitulos.some((c) => necesitaMigrar(c.contenido))) {
      const copia = await this.be.taller.copia(id, 'manual');
      if (copia.error) { this.error(copia.error === 'lleno' ? 'copiaGrande' : 'copiaFallo'); return; }
      capitulos.forEach((c) => { if (necesitaMigrar(c.contenido)) { c.contenido = aVersion2(c, r.piezas); c.pendiente = true; } });
      faltaPdf = capitulos.some((c) => c.pendiente && c.contenido.doc.content.some((n) => n.type === 'paginasPdf'));
    }
    if (sesion !== this.sesion) return;
    this.obra = new Obra(r.obra);
    this.obra.fuentes.forEach(cargarFuente);
    /* A pantalla completa: fuera del panel, que atraparia lo que quiere cubrir la ventana */
    document.body.append(this.nodoMesa);
    this.nodoMesa.hidden = false;
    this.aislar(true);
    this.tituloPanel = document.title;
    document.title = `${this.obra.titulo} · ${this.tx.tituloVentana}`;
    this.m('[data-tal-titulo]').value = this.obra.titulo;
    this.ponerPagina();
    /* Una sola mesa y una sola cinta: escuchan sobre los mismos nodos, y una segunda duplicaria cada accion */
    this.mesa = this.mesaUnica = this.mesaUnica || new Mesa(this.nodoMesa, {
      tx: this.tx, ctx: this.ctx, pestana: this.pestana, imagenes: this.imagenes, editable: !enTelefono(),
      obra: () => this.obra.aDatos(),
      alEstadoGlobal: (v, e) => this.alEstado(v, e),
      alFalla: (c) => this.error(c),
      alDecir: (t) => this.decir(t),
      alImagen: () => this.m('[data-b-imagen-archivo]').click()
    });
    this.mesa.recordarColor = (c) => this.recordarColor(c);
    this.version.pintar();
    /* Si el panel ya habla de este capitulo no se repinta (un selector de color abierto seguiria abierto): solo se pone al dia su cabecera */
    this.mesa.alActivo = (v) => { if (v === this.capDelPanel && this.cabeceraCap && this.cabeceraCap.isConnected) this.verCabeceraCapitulo(); else this.ponerColoresCapitulo(v); };
    /* La cabecera del panel dice las paginas de ahora, y «Cambiar el color del capitulo» (Propiedades de una pagina de PDF) abre Colores */
    this.mesa.alMedido = () => this.verCabeceraCapitulo();
    this.mesa.alAbrirColores = (v) => this.abrirColoresCapitulo(v);
    this.mesa.alCapital = (cambios) => this.cambiarCapital(cambios);
    /* Antes de partir o unir capitulos, una copia de todo el libro */
    this.mesa.alCopiaSegura = () => this.copiaSegura('auto');
    /* Un capitulo que sale de la mesa (unido, o uno nuevo que no se pudo guardar) no se queda en la barra de estado */
    this.mesa.alQuitarVivo = (v) => { this.estados.delete(v); this.conflictos = this.conflictos.filter((c) => c !== v); };
    this.mesa.capitalDelLibro = () => ({ ...this.obra.pagina.capital, fuentes: this.obra.fuentes });
    /* «Es la portada» / «No es la portada» desde el menu del primer capitulo: es un ajuste del libro */
    this.mesa.alPortada = (valor, callado) => this.ponerPortada(valor, callado);
    this.mesa.alFranja = (franja, v) => this.ponerFranjaCapitulo(franja, v);
    this.mesa.alPaginaUno = (n) => this.ponerPaginaUno(n);
    /* El autor del libro, escrito desde el panel de los creditos: es el mismo del encabezado */
    this.mesa.alAutor = (t) => {
      this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), autor: t });
      this.ponerCabeza(this.obra.pagina);
      this.guardarObra();
      this.mesa.repintarHojas();
      /* Las frases de fondo del panel tambien dicen el autor nuevo */
      if (this.mesa.hojaActiva) this.mesa.alElegir(this.mesa.hojaActiva);
    };
    this.mesa.alPedirPortada = () => this.cinta.pedirPdf('portada');
    /* «Cambiar el PDF…»: el selector de archivos; lo que pasa despues lo hace `traerPdf` con { cambiar } */
    this.mesa.alPedirCambioPdf = () => this.cinta.pedirPdf('cambiar');
    /* «Poner el contenido después de esta hoja» (menu de una hoja): delante de este capitulo, o al final */
    this.mesa.alIndiceAntes = (id) => this.ponerIndiceAntes(id);
    this.cinta = this.cinta || new Cinta(this.m('[data-tal-cinta]'), {
      tx: this.tx, fuentes: this.obra.fuentes, editor: () => (this.mesa && this.mesa.enfocado ? this.mesa.enfocado.editor : null),
      alError: (c) => this.error(c),
      alDecir: (t) => this.decir(t),
      alImagen: (a) => this.subirImagen(a),
      alPdf: (a, o) => this.traerPdf(a, o),
      alNuevaFuente: (n) => this.agregarFuente(n),
      alInsertar: (q) => this.mesa.insertar(q),
      alVolver: () => this.mesa.aLaHoja(),
      alColor: (c) => this.recordarColor(c),
      recientes: () => (this.obra ? this.obra.pagina.colores : []),
      alFormula: () => this.mesa.nuevaFormula()
    });
    this.cinta.ponerFuentes(this.obra.fuentes);
    /* «Interlineado ▾» lee del libro lo que valen los parrafos que no piden el suyo (taller/Interlineado.js) */
    this.cinta.interlineado.libro = () => (this.obra ? this.obra.pagina : null);
    /* Un boton elegido en la mesa: los botones de alinear de la cinta le hablan a el, y su panel se pone al dia (taller/AlinearBoton.js) */
    this.cinta.boton = { elegido: () => (this.mesa ? this.mesa.imagenElegida : null), alCambiar: (v) => { if (this.mesa) this.mesa.alCambiarBoton(v); } };
    /* Definicion y cita biblica sobre lo elegido (una sola ventana, como la cinta) */
    this.notas = this.notas || new NotaEditor(this.m('[data-tal-cinta]'), { tx: this.tx, editor: () => (this.mesa && this.mesa.enfocado ? this.mesa.enfocado.editor : null), idioma: () => (this.obra && this.obra.idioma === 'en' ? 'en' : 'es'), fuenteLibro: () => (this.obra ? this.obra.pagina.cuerpo.fuente : ''), contenidos: () => (this.mesa ? this.mesa.vivos.map((v) => v.editor.getJSON()) : []), alDecir: (t) => this.decir(t),
      /* La pagina libre elegida: con una, «Nota ▾» pone una nota invisible sobre ella (AreaNota.js) */
      hojaLibre: () => (this.mesa ? this.mesa.hojaActiva : null),
      /* Los editores de todos los capitulos, en el orden del libro: la Bóveda de palabras los lee y los mantiene iguales */
      editores: () => (this.mesa ? this.mesa.vivos.map((v) => v.editor).filter((e) => e && !e.isDestroyed) : []),
      /* La letra de los versiculos: una para todo el libro, guardada por el camino de siempre */
      letraVersos: () => (this.obra ? this.obra.pagina.notas.letraVersos : ''),
      alLetraVersos: (id) => {
        if (!this.obra) return;
        this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), notas: { ...this.obra.pagina.notas, letraVersos: id } });
        this.guardarObra();
      },
      /* «Estilo de las notas»: colores y efectos de todas las notas, por el mismo camino (EstiloNotas.js) */
      notasLibro: () => (this.obra ? this.obra.pagina.notas : null),
      alNotasLibro: async (parche) => {
        if (!this.obra) return false;
        this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), notas: { ...this.obra.pagina.notas, ...parche } });
        this.obraSucia = true;
        return (await this.guardarObra()) === true;
      } });
    this.burbuja = this.burbuja || new Burbuja(this.nodoMesa, { tx: this.tx, notas: this.notas, editor: () => (this.mesa && this.mesa.editable && this.mesa.enfocado ? this.mesa.enfocado.editor : null), idioma: () => (this.obra && this.obra.idioma === 'en' ? 'en' : 'es'), alDecir: (t) => this.decir(t) });
    this.mesa.editable = !enTelefono();
    this.mesa.cinta = this.cinta;
    this.mesa.formulas = this.formulas;
    /* El visor lee del libro su lomo y su aviso, y guarda el aviso por el camino de siempre (`guardarObra`) */
    const libro = {
      config: () => (this.obra ? this.obra.pagina : null),
      obraId: () => (this.obra ? this.obra.id : ''),
      imagenLomo: (ruta) => (this.imagenes ? this.imagenes.dame(ruta) : ''),
      puedeCambiar: () => !!(this.obra && this.mesa && this.mesa.editable),
      cambiar: (parche) => {
        if (!this.obra || !this.mesa || !this.mesa.editable) return false;
        this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), ...parche });
        this.guardarObra();
        return true;
      }
    };
    this.vistaLibro = this.vistaLibro || new VistaLibro(this.m('[data-tal-vista-libro]'), { mesa: this.mesa, tx: this.tx, titulo: () => (this.obra ? this.obra.titulo : ''), libro, recientes: () => (this.obra ? this.obra.pagina.colores : []), alColor: (c) => this.recordarColor(c) });
    this.vistaLibro.mesa = this.mesa;
    this.mesa.vistaLibro = this.vistaLibro;
    /* Se espera de verdad a la letra del libro (su hoja y los trazos que usa), no solo a lo que ya estaba cargando: si no,
       la mesa se mide con la letra de reserva y sus hojas no coinciden con el PDF. Con tope: sin red se abre igual. */
    const letrasListas = await esperarLetras(this.obra.fuentes, this.obra.pagina.cuerpo.fuente);
    if (sesion !== this.sesion) return;
    if (!letrasListas) this.error('letraTarda');
    await document.fonts.ready;
    this.mesa.abrir(capitulos);
    this.pintarColores();
    if (faltaPdf) this.error('pdfViejoFalta');
    for (const v of this.mesa.vivos) if (v.cap.pendiente) v.guardado.marcar();
    this.pintarVersiones();
    this.m('[data-tal-titulo]').focus();
  }

  async volver() {
    if (!(await this.vaciarTodo())) { this.error('noGuardado'); return; }
    const id = this.obra.id;
    this.cerrarObra();
    await this.cargarLista(id);
  }

  /* Con la mesa abierta, lo de atras no existe para el teclado ni para un lector de pantalla. MathLive
     cuelga su lista de sugerencias del <body>: esa sigue viva. */
  aislar(si) {
    if (si) {
      this.apartados = [...document.body.children].filter((n) => n !== this.nodoMesa && !n.inert && !n.id.startsWith('mathlive'));
      this.apartados.forEach((n) => { n.inert = true; });
    } else {
      (this.apartados || []).forEach((n) => { n.inert = false; });
      this.apartados = [];
    }
  }

  cerrarObra() {
    if (this.publicar) this.publicar.cerrarYa();
    this.aislar(false);
    if (this.tituloPanel) { document.title = this.tituloPanel; this.tituloPanel = ''; }
    this.formulas.cerrar(false);
    this.consulta.cerrar(false);
    this.consulta.campo.value = '';
    if (this.vistaLibro) { this.vistaLibro.origen = null; this.vistaLibro.cerrar(); this.vistaLibro.mesa = null; }
    if (this.mesa) { this.mesa.cerrar(); this.mesa = null; }
    if (this.vista) { this.vista.soltar(); this.vista = null; }
    const marco = this.m('[data-tal-marco]'), nuevo = marco.cloneNode(false);
    nuevo.removeAttribute('src');
    marco.replaceWith(nuevo);
    /* Las imagenes esperan un rato por si se vuelve, sin depender de un aviso que podria no llegar */
    this.relojImagenes = setTimeout(() => this.imagenes.olvidar(), IMAGENES_MS);
    for (const r of [this.relojAnuncio, this.relojTexto, this.relojDicho, this.relojError, this.relojColores, this.relojObra]) clearTimeout(r);
    this.obraSucia = false;
    /* La cola de guardado y lo que esperaba en los campos de Renglones se van con el libro */
    this.guardado = null;
    if (this.renglones) this.renglones.descartar();
    this.colorCapitulo = null;
    this.colorMarcas = null;
    this.filaMarcas = null;
    this.franjaUI = null;
    this.capDelPanel = null;
    this.cabeceraCap = null;
    if (this.responder) this.responder('no');
    this.m('[data-tal-colores]').replaceChildren();
    this.turnoObra++;
    this.turnoError++;
    this.errorEl.hidden = true;
    this.anuncio.textContent = '';
    this.dicho.textContent = '';
    this.obra = null;
    this.imprimirId = 0;
    this.estados.clear();
    this.conflictos = [];
    this.m('[data-tal-cinta]').inert = false;
    for (const n of [this.avance, this.estado, this.errorEl]) n.textContent = '';
    this.m('[data-tal-versiones]').replaceChildren();
    this.m('[data-tal-titulo]').value = '';
    this.conflicto.hidden = true;
    this.nodoMesa.hidden = true;
    this.casaMesa.append(this.nodoMesa);
  }

  /* ---- Guardar ---- */
  async vaciarTodo() {
    if (!this.mesa) return true;
    /* Lo que esperaba en los campos de Renglones (400 ms) se pide ya; y un guardado de la pagina en vuelo (o en espera) se espera hasta el final */
    if (this.renglones) this.renglones.vaciar();
    this.mesa.confirmarEdicion();
    const r = await Promise.all(this.mesa.vivos.map((v) => v.guardado.vaciar()));
    const libro = this.obraSucia ? await this.guardarObra() : this.guardado && this.guardado.ocupado ? (await this.guardado.fin(), !this.obraSucia) : true;
    return libro && r.every(Boolean);
  }

  haySinGuardar() { return !!this.mesa && (this.obraSucia || (this.renglones && this.renglones.pendiente) || (this.guardado && this.guardado.ocupado) || this.mesa.hayEdicion() || this.mesa.vivos.some((v) => v.guardado.sucio || v.guardado.corriendo)); }

  alEstado(v, e) {
    this.estados.set(v, e);
    const lista = [...this.estados.values()], textos = this.tx.estados || {};
    const peor = FALLAS.find((x) => lista.includes(x)) || (lista.includes('guardando') ? 'guardando' : lista.includes('sucio') ? 'sucio' : 'guardado');
    this.estado.textContent = textos[peor] || '';
    this.estado.dataset.estado = peor;
    if (FALLAS.includes(e)) { this.enFalla = true; this.decir(textos[e]); }
    if (e === 'guardado' && this.enFalla && !FALLAS.some((x) => lista.includes(x))) { this.enFalla = false; this.decir(textos.guardado); }
    if (e === 'sucio' && Date.now() - this.ultimaCopia > COPIA_MS) {
      this.ultimaCopia = Date.now();
      this.be.taller.copia(this.obra.id, 'auto').then((r) => { if (r.error) this.error(r.error === 'lleno' ? 'copiaGrande' : 'copiaFallo'); });
    }
    if (e === 'conflicto') {
      /* Puede estar escribiendo: el foco va al aviso y no a un boton, que un espacio pulsaria */
      /* Lo escrito en un cuadro abierto entra primero al capitulo: con el capitulo bloqueado se perderia */
      this.mesa.confirmarEdicion();
      if (!this.conflictos.includes(v)) this.conflictos.push(v);
      v.editor.setEditable(false, false);
      this.m('[data-tal-cinta]').inert = true;
      this.conflicto.hidden = false;
      this.conflicto.focus();
    }
    if (e === 'lleno') this.error('tallerLleno');
    if (e === 'permiso') this.error('permiso');
  }

  async copiaSegura(motivo) {
    const r = await this.be.taller.copia(this.obra.id, motivo);
    if (!r.error) return true;
    this.error(r.error === 'lleno' ? 'copiaGrande' : 'copiaFallo');
    return false;
  }

  /* Dos pestañas: quien decide es el fundador. La copia guarda lo de la otra pestaña; lo de aqui, si se
     va a descartar, sale en un archivo antes de cambiarlo. Si hay varios capitulos en conflicto se
     resuelven uno por uno: el aviso no se va hasta el ultimo. */
  async resolver(quedarme) {
    if (this.resolviendo) return;
    this.resolviendo = true;
    try { await this.resolverYa(quedarme); } finally { this.resolviendo = false; }
  }

  async resolverYa(quedarme) {
    const v = this.conflictos[0];
    if (!v || !(await this.copiaSegura('conflicto'))) return;
    const r = await this.be.taller.abrir(this.obra.id);
    if (r.error) { this.error(r.error); return; }
    const fila = r.capitulos.find((x) => x.id === v.cap.id);
    if (!fila) { this.error('noExiste'); return; }
    if (!quedarme) this.bajarCapitulo(v);
    v.cap.rev = fila.rev;
    this.conflictos.shift();
    if (!this.conflictos.length) {
      this.conflicto.hidden = true;
      this.m('[data-tal-cinta]').inert = false;
    }
    v.guardado.seguir();
    v.editor.setEditable(!enTelefono(), false);
    this.pintarVersiones();
    if (quedarme) {
      v.guardado.sucio = false;
      v.guardado.marcar();
      await v.guardado.vaciar();
    } else {
      const contenido = necesitaMigrar(fila.contenido) ? aVersion2(fila, r.piezas) : fila.contenido;
      v.cap.contenido = contenido;
      v.cap.titulo = fila.titulo;
      const leido = limpiarContenido(contenido).contenido;
      v.papel = leido.papel || '';
      v.ponerPropios(propiosDe(leido));
      v.pintarPapel();
      if (v === this.mesa.activo || v === this.capDelPanel) this.ponerColoresCapitulo(v);
      v.guardado.soltar();
      v.ponerTexto(limpiarContenido(contenido).contenido.doc);
      this.alEstado(v, 'guardado');
      this.mesa.medir();
    }
    if (this.conflictos.length) this.conflicto.focus(); else v.editor.view.dom.focus();
  }

  historia(cmd) { this.mesa.historia(cmd); }

  /* ---- La pagina del libro ---- */
  prepararPagina() {
    const f = this.m('[data-tal-pagina]');
    const tam = f.elements.tamano;
    /* Solo el nombre: los px para Figma estan en «Más ajustes», y la lista ya no se corta */
    TAMANOS.forEach((t) => { const o = document.createElement('option'); o.value = t.id; o.textContent = t.nombre; tam.append(o); });
    IDIOMAS.forEach((l) => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.nombre; f.elements.idioma.append(o); });
    for (const k of ['tamano', 'idioma', 'lugar', 'capitalLineas', 'indiceAntes', 'rotuloPalabra', 'rotuloCifras', 'cabezaCombinacion']) new Selector(f.elements[k]);
    if (f.elements.numeracionModo) new Selector(f.elements.numeracionModo);
    for (const p of PAGINAS_CABEZA) for (const l of LUGARES_CABEZA) new Selector(f.elements[`cabezaQue-${p}-${l}`]);
    this.prepararIndice(f);
    /* El espacio entre renglones de cada tipo de texto (taller/PanelRenglones.js) */
    this.renglones = new PanelRenglones(this.m('[data-tal-renglones]'), { libro: () => (this.obra ? this.obra.pagina : null), alCambiar: (cadena) => this.cambiarRenglones(cadena) });
    for (const k of ['fuente', 'capitalFuente', 'citaFuente', 'numerosFuente', 'cabezaFuente']) new Selector(f.elements[k], { fuenteDe: (v) => (v ? familiaCss(v) : '') });
    const ajustes = this.m('[data-tal-ajustes]');
    tam.addEventListener('change', () => {
      const t = TAMANOS.find((x) => x.id === tam.value);
      if (t) { f.elements.anchoMm.value = t.anchoMm; f.elements.altoMm.value = t.altoMm; }
      this.ponerPx();
      this.leerPagina();
      /* «A mi medida» lleva a donde se escribe la medida */
      if (!t && !ajustes.open) ajustes.showModal();
    });
    this.m('[data-tal-mas-ajustes]').addEventListener('click', () => ajustes.showModal());
    this.m('[data-tal-ajustes-cerrar]').addEventListener('click', () => ajustes.close());
    /* Los margenes listos: un clic los pone, y los campos dicen como quedaron */
    this.m('.tal-margenes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-margenes]');
      if (!b) return;
      const m = MARGENES_LISTOS[b.dataset.margenes];
      for (const k of ['sup', 'inf', 'izq', 'der']) f.elements[k].value = m[k];
      this.leerPagina();
    });
    this.prepararMenusDelTope();
    /* Los campos del libro viven en varios sitios (cinta, flechitas, ajustes, opciones del PDF), todos del mismo
       formulario: el cambio se escucha en la mesa y se lee por un solo camino */
    this.nodoMesa.addEventListener('change', (e) => {
      if (e.target.form !== f || e.target === tam || !e.target.name) return;
      /* La tabla numerada lleva el numero delante: al elegirla se enciende (se puede apagar) */
      if (e.target.name === 'indicePlantilla' && e.target.value === 'tabla') f.elements.indiceOrden.checked = true;
      /* Una combinacion de partida pone los seis lugares; despues cada uno se cambia a mano («Personalizado») */
      if (e.target.name === 'cabezaCombinacion' && COMBINACIONES.includes(e.target.value)) this.ponerLugaresCabeza(lugaresDeCombinacion(e.target.value));
      if (e.target.name === 'anchoPx') f.elements.anchoMm.value = pxAMm(Number(e.target.value));
      if (e.target.name === 'altoPx') f.elements.altoMm.value = pxAMm(Number(e.target.value));
      const t = /Px$/.test(e.target.name) && this.formatoDe(Number(f.elements.anchoPx.value), Number(f.elements.altoPx.value));
      if (t) { f.elements.anchoMm.value = t.anchoMm; f.elements.altoMm.value = t.altoMm; }
      this.leerPagina();
    });
    f.elements.imprenta.title = this.tx.imprentaAyuda;
    this.m('[data-tal-proporcion]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pr]');
      if (b && this.responder) this.responder(b.dataset.pr);
    });
    this.m('[data-tal-proporcion]').addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.responder) { e.preventDefault(); this.responder('no'); } });
    f.addEventListener('submit', (e) => e.preventDefault());
  }

  /* Las copias y las opciones del PDF cuelgan del tope: se cierran al tocar fuera, con Escape vuelve el foco */
  prepararMenusDelTope() {
    const menus = () => this.nodoMesa.querySelectorAll('.tal-tope-mas[open]');
    document.addEventListener('pointerdown', (e) => { menus().forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });
    this.m('.tal-tope').addEventListener('keydown', (e) => {
      const d = e.target.closest('.tal-tope-mas[open]');
      if (e.key !== 'Escape' || !d) return;
      e.preventDefault();
      d.open = false;
      d.querySelector('summary').focus();
    });
  }

  /* Desde el panel de la derecha: los mismos campos del libro, y por el mismo camino de siempre */
  cambiarCapital(cambios) {
    const f = this.m('[data-tal-pagina]');
    for (const [k, v] of Object.entries(cambios)) {
      if (!CAMPOS_CAPITAL.has(k)) continue;           // solo los de la capital, nunca otro campo del libro
      const c = f.elements[k];
      if (!c) continue;
      if (c.type === 'checkbox') c.checked = !!v; else c.value = v;
    }
    this.leerPagina();
  }

  ponerPagina() {
    const f = this.m('[data-tal-pagina]'), c = this.obra.pagina;
    f.elements.idioma.value = this.obra.idioma;
    f.elements.anchoMm.value = c.anchoMm; f.elements.altoMm.value = c.altoMm;
    for (const m of ['sup', 'inf', 'izq', 'der']) f.elements[m].value = c.margenes[m];
    f.elements.tamanoPt.value = c.cuerpo.tamanoPt; f.elements.interlinea.value = c.cuerpo.interlinea;
    this.renglones.pintar();
    f.elements.numerosVer.checked = c.numeros.ver; f.elements.imprenta.checked = c.imprenta;
    if (f.elements.enLibres) f.elements.enLibres.checked = c.enLibres;
    if (f.elements.numeracionModo) { f.elements.numeracionModo.value = c.numeracion.modo; f.elements.numeracionHoja.value = c.numeracion.hoja; this.mostrarHojaUno(c.numeracion.modo); }
    f.elements.indice.checked = c.indice.ver; f.elements.indiceTitulo.value = c.indice.titulo;
    f.elements.indiceSubtemas.checked = c.indice.subtemas; f.elements.indicePuntos.checked = c.indice.puntos; f.elements.indiceVerRol.checked = c.indice.verRol;
    this.ponerCabeza(c);
    this.ponerLomo(c);
    this.ponerPlantilla(c.indice);
    this.ponerColoresIndice();
    this.ponerRotulo(c.rotulo);
    this.llenarAntesDe();
    this.m('[data-tal-indice-opciones]').hidden = !c.indice.ver;
    f.elements.lugar.value = c.numeros.lugar;
    this.ponerPx();
    const opcion = (valor, texto) => { const o = document.createElement('option'); o.value = valor; o.textContent = texto; return o; };
    const fu = f.elements.fuente;
    fu.replaceChildren(...this.obra.fuentes.map((n) => opcion(n, n)));
    fu.value = c.cuerpo.fuente;
    /* La capital y las citas: «la del libro» o una de las del libro */
    for (const [k, valor] of [['capitalFuente', c.capital.fuente], ['citaFuente', c.cita.fuente]]) {
      f.elements[k].replaceChildren(opcion('', this.tx.fuenteDelLibro), ...this.obra.fuentes.map((n) => opcion(n, n)));
      f.elements[k].value = this.obra.fuentes.includes(valor) ? valor : '';
    }
    /* La letra del numero y la del encabezado: «la del libro» o una de las del libro */
    for (const [k, valor] of [['numerosFuente', c.numeros.fuente || ''], ['cabezaFuente', c.cabeza.fuente || '']]) {
      f.elements[k].replaceChildren(opcion('', this.tx.fuenteLaDelLibro), ...this.obra.fuentes.map((n) => opcion(n, n)));
      f.elements[k].value = this.obra.fuentes.includes(valor) ? valor : '';
    }
    f.elements.numerosTamano.value = tamanoDeNumero(c);
    /* 5 renglones ya no se ofrece, pero un libro que lo tenia lo conserva */
    const lineas = f.elements.capitalLineas, cinco = lineas.querySelector('option[value="5"]');
    if (c.capital.lineas === 5 && !cinco) lineas.append(opcion('5', '5'));
    if (c.capital.lineas !== 5 && cinco) cinco.remove();
    lineas.value = String(c.capital.lineas);
    f.elements.capitalEstilo.value = c.capital.estilo;
    this.mostrarLineas(c.capital.estilo);
    f.elements.capitalSepara.value = c.capital.separaMm === 'auto' ? '' : c.capital.separaMm;
    f.elements.citaTamano.value = c.cita.tamanoPct;
    f.elements.citaSangria.value = c.cita.sangriaMm;
    f.elements.citaCursiva.checked = c.cita.cursiva;
  }

  /* Delante de que capitulo va el contenido. Antes del primero es «al comienzo»; con portada, «después de la
     portada» (nunca antes de ella). */
  llenarAntesDe() {
    const f = this.m('[data-tal-pagina]'), s = f.elements.indiceAntes, id = this.obra.pagina.indice.antesDe;
    const vivos = this.mesa ? this.mesa.vivos : [], portada = !!this.mesa && vivos.length > 0 && this.mesa.conPortada();
    const opcion = (valor, texto) => { const o = document.createElement('option'); o.value = valor; o.textContent = texto; return o; };
    /* El mismo nombre que en las miniaturas (con su rotulo, o «Capítulo N» contando como el contenido) */
    const nombres = this.mesa ? this.mesa.nombresDeCapitulos() : [];
    const nombre = (v, k) => (nombres[k] || '').slice(0, 60);
    const desde = portada ? 2 : 1;
    s.replaceChildren(opcion('', portada ? this.tx.despuesDePortada : this.tx.indiceAlComienzo), ...vivos.slice(desde).map((v, i) => opcion(v.cap.id, nombre(v, i + desde))), opcion(AL_FINAL, this.tx.indiceAlFinal));
    s.value = id === AL_FINAL || vivos.slice(desde).some((v) => v.cap.id === id) ? id : '';
    /* Sin capitulos abiertos aun, la lista no sabe nada: leerPagina conserva lo guardado */
    s.dataset.lleno = vivos.length ? '1' : '';
    /* La casilla muestra lo que hoy vale (tambien cuando la reconoce sola); leerPagina solo guarda si se cambio */
    const p = f.elements.portada, vale = this.obra.pagina.portada === 'si' || (this.obra.pagina.portada === 'auto' && portada);
    p.checked = vale;
    p.dataset.mostrado = vale ? '1' : '';
  }

  /* Lo elegido en «Va antes de». Lo guardado se conserva si la lista aun no sabe de capitulos, o si la lista no lo
     muestra (con portada, «antes del segundo» es «después de la portada»: si la portada se quita, vuelve a valer). */
  antesDeElegido(s) {
    const guardado = this.obra.pagina.indice.antesDe;
    if (!s.dataset.lleno) return guardado;
    if (s.value === '' && guardado && ![...s.options].some((o) => o.value === guardado)) return guardado;
    return s.value;
  }

  /* El contenido va delante del capitulo `id` (o al final del libro): se guarda, se enciende si estaba apagado y se mide */
  ponerIndiceAntes(id) {
    const d = this.obra.pagina.aDatos();
    this.obra.pagina = new ConfigPagina({ ...d, indice: { ...(d.indice && typeof d.indice === 'object' ? d.indice : {}), ver: true, antesDe: id } });
    this.guardarObra();
    this.mesa.medir();
    this.llenarAntesDe();
    const f = this.m('[data-tal-pagina]');
    if (f.elements.indice) f.elements.indice.checked = true;
    const opciones = this.m('[data-tal-indice-opciones]');
    if (opciones) opciones.hidden = false;
  }

  /* «Que la cuenta empiece aquí» (menu de una hoja de la mesa): la hoja `n` es la pagina 1 */
  ponerPaginaUno(n) {
    if (!Number.isInteger(n) || n < 1) return;
    this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), numeracion: { modo: 'hoja', hoja: n } });
    this.guardarObra();
    const f = this.m('[data-tal-pagina]');
    if (f.elements.numeracionModo) { f.elements.numeracionModo.value = 'hoja'; f.elements.numeracionHoja.value = n; this.mostrarHojaUno('hoja'); }
    this.mesa.medir();
    this.decir((this.tx.paginaUnoAqui || 'Esta hoja es ahora la página 1.'));
  }
  /* El numero de la hoja solo hace falta con «Otra hoja» */
  mostrarHojaUno(modo) { const c = this.m('[data-tal-hoja-uno]'); if (c) c.hidden = modo !== 'hoja'; }

  /* La portada, desde el menu del capitulo o la casilla: se guarda con el libro y la mesa se vuelve a medir */
  /* `callado`: la fija la mesa sola (al renombrar la portada o unirle un capitulo); no hay nada nuevo que decir */
  ponerPortada(valor, callado = false) {
    this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), portada: valor });
    this.guardarObra();
    if (callado) return;
    this.mesa.medir();
    this.llenarAntesDe();
    this.decir(valor === 'si' ? this.tx.portadaSi : this.tx.portadaNo);
  }

  /* La sencilla tiene un solo alto: el campo de renglones no aplica */
  mostrarLineas(estilo) { this.m('[data-capital-lineas]').hidden = estilo === 'sencilla'; }

  formatoDe(ancho, alto) { return TAMANOS.find((x) => mmAPx(x.anchoMm) === ancho && mmAPx(x.altoMm) === alto); }

  /* Los px que pide Figma, al lado de los milimetros: los dos campos dicen lo mismo */
  ponerPx() {
    const f = this.m('[data-tal-pagina]');
    f.elements.anchoPx.value = mmAPx(Number(f.elements.anchoMm.value));
    f.elements.altoPx.value = mmAPx(Number(f.elements.altoMm.value));
    const t = this.formatoDe(Number(f.elements.anchoPx.value), Number(f.elements.altoPx.value));
    f.elements.tamano.value = t ? t.id : '';
  }

  /* La ventana «Índice»: la lista de «Va antes de» se arma al abrirla (los capitulos cambian de nombre y de orden), y
     cada plantilla se dibuja con el estilo real del libro */
  prepararIndice(f) {
    const d = this.m('[data-tal-indice-dialogo]'), archivo = this.m('[data-tal-indice-archivo]');
    this.m('[data-tal-indice-abrir]').addEventListener('click', () => {
      /* El menu de «Numeros e indice» se cierra: el dialogo es lo que sigue */
      const menu = this.m('[data-tal-indice-abrir]').closest('details');
      if (menu) menu.open = false;
      this.llenarAntesDe(); this.pintarMuestras(); d.showModal();
    });
    this.m('[data-tal-indice-cerrar]').addEventListener('click', () => d.close());
    this.m('[data-tal-indice-imagen]').addEventListener('click', () => archivo.click());
    archivo.addEventListener('change', () => { const a = archivo.files[0]; archivo.value = ''; if (a) this.subirImagenIndice(a); });
    this.m('[data-tal-indice-sin-imagen]').addEventListener('click', () => { f.elements.indiceImagen.value = ''; this.leerPagina(); });
  }

  /* Las seis muestras: las mismas filas en cada plantilla, con la letra, el papel y el numero delante del libro */
  pintarMuestras() {
    const c = this.obra.pagina, f = this.m('[data-tal-pagina]'), tx = this.tx;
    const ejemplo = [
      { nivel: 1, titulo: tx.muestraUno, ancla: 'cap-1', rotulo: c.rotulo.ver ? `${tx.capitulo} 1` : '', orden: '1' },
      { nivel: 2, titulo: tx.muestraSub, ancla: 'cap-2' },
      { nivel: 1, titulo: tx.muestraDos, ancla: 'cap-3', rotulo: c.rotulo.ver ? `${tx.capitulo} 2` : '', orden: '2' }
    ];
    const papel = variablesDe(c.papel, coloresDeVoces(c));
    for (const m of this.nodoMesa.querySelectorAll('[data-muestra]')) {
      const v = m.dataset.muestra, hoja = document.createElement('div');
      hoja.className = 'libro tal-plantilla__hoja';
      for (const [k, x] of Object.entries(papel)) hoja.style.setProperty(k, x);
      const orden = f.elements.indiceOrden.checked || v === 'tabla';
      const negrita = { n1: f.elements.indiceNegritaCap.checked, n2: f.elements.indiceNegritaSub.checked };
      hoja.append(armar(hojasDeIndice(ejemplo, { 'cap-1': 3, 'cap-2': 5, 'cap-3': 9 }, [3], { titulo: c.indice.titulo || tx.indiceTitulo, puntos: c.indice.puntos, plantilla: v, orden, negrita })[0]));
      m.replaceChildren(hoja);
      /* Una muestra no se toca: sus filas son enlaces de verdad, y no deben recibir el foco ni cambiar la pagina */
      m.inert = true;
    }
  }

  /* La imagen de arriba del contenido: se sube como las del libro y se guarda en el libro */
  async subirImagenIndice(archivo) {
    if (esSvg(archivo)) { archivo = await svgAPng(archivo); if (!archivo) { this.error('svgNoLee'); return; } }
    const ext ={ 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[archivo.type];
    if (!ext) { this.error('archivoTipo'); return; }
    const turno = this.turnoObra, ruta = `taller/${this.obra.id}/img/${azar()}.${ext}`;
    const r = await this.be.taller.subir(ruta, archivo);
    if (turno !== this.turnoObra) return;
    if (r.error) { this.error(r.error); return; }
    await this.imagenes.poner(ruta, archivo);
    if (turno !== this.turnoObra) return;
    this.m('[data-tal-pagina]').elements.indiceImagen.value = ruta;
    this.leerPagina();
    this.decir(this.tx.indiceImagenPuesta);
  }

  /* El rotulo en el menu: la palabra de la lista, u «Otra…» con la suya escrita */
  ponerRotulo(r) {
    const f = this.m('[data-tal-pagina]'), lista = [...f.elements.rotuloPalabra.options].map((o) => o.value);
    f.elements.rotuloVer.checked = r.ver;
    f.elements.rotuloPalabra.value = lista.includes(r.palabra) && r.palabra !== '*' ? r.palabra : '*';
    f.elements.rotuloOtro.value = f.elements.rotuloPalabra.value === '*' ? r.palabra : '';
    f.elements.rotuloCifras.value = r.cifras;
    this.mostrarRotulo();
  }

  ponerPlantilla(ind) {
    const f = this.m('[data-tal-pagina]');
    f.elements.indicePlantilla.value = ind.plantilla;
    f.elements.indiceOrden.checked = ind.orden;
    f.elements.indicePortadas.checked = ind.portadas;
    f.elements.indiceImagen.value = ind.imagen.ruta;
    f.elements.indiceImagenAlto.value = String(IMAGEN_INDICE_ALTOS.reduce((a, b) => (Math.abs(b - ind.imagen.altoPct) < Math.abs(a - ind.imagen.altoPct) ? b : a)));
    f.elements.indiceImagenAjuste.value = ind.imagen.ajuste;
    f.elements.indiceNegritaCap.checked = ind.negrita.n1; f.elements.indiceNegritaSub.checked = ind.negrita.n2;
    this.m('[data-tal-indice-portadas]').hidden = ind.plantilla !== 'tarjetas';
    this.m('[data-tal-indice-sin-imagen]').disabled = !ind.imagen.ruta;
  }

  /* El encabezado: sus casillas y numeros como estan guardados. Mientras se escribe un numero se deja en paz (el campo
     que tiene el foco no se pisa); el aviso dice si el margen de arriba no alcanza. */
  ponerCabeza(c, escribiendo = false) {
    const f = this.m('[data-tal-pagina]'), cb = c.cabeza;
    f.elements.cabezaVer.checked = cb.ver;
    f.elements.cabezaRotulo.checked = cb.partes.rotulo; f.elements.cabezaNombre.checked = cb.partes.nombre;
    f.elements.cabezaRol.checked = cb.partes.rol; f.elements.cabezaSubetapa.checked = cb.partes.subetapa;
    if (!escribiendo || document.activeElement !== f.elements.cabezaDistancia) f.elements.cabezaDistancia.value = cb.distanciaMm;
    if (!escribiendo || document.activeElement !== f.elements.cabezaTamano) f.elements.cabezaTamano.value = cb.tamanoPt;
    this.m('[data-tal-cabeza-opciones]').hidden = !cb.ver;
    this.m('[data-tal-cabeza-aviso]').hidden = !c.cabezaApretada();
    this.ponerLugaresCabeza(cb.lados, escribiendo);
    /* Rotulo, nombre, papel y subetapa solo sirven si algun lugar dice «Titulo del capitulo» */
    const dicenCapitulo = PAGINAS_CABEZA.some((p) => LUGARES_CABEZA.some((l) => cb.lados[p][l].que === 'capitulo'));
    for (const k of ['cabezaRotulo', 'cabezaNombre', 'cabezaRol', 'cabezaSubetapa']) f.elements[k].disabled = !dicenCapitulo;
    f.elements.cabezaCombinacion.value = combinacionDe(cb.lados);
    if (!escribiendo || document.activeElement !== f.elements.autor) f.elements.autor.value = c.autor;
  }

  /* Los seis lugares del encabezado en sus controles. «Texto» solo se ve si el lugar dice «Texto propio»; «Negrita» se
     apaga si no dice nada. El texto que se esta escribiendo no se pisa. */
  ponerLugaresCabeza(lados, escribiendo = false) {
    const f = this.m('[data-tal-pagina]');
    for (const p of PAGINAS_CABEZA) {
      for (const l of LUGARES_CABEZA) {
        const s = lados[p][l], texto = f.elements[`cabezaTexto-${p}-${l}`], negrita = f.elements[`cabezaNegrita-${p}-${l}`];
        f.elements[`cabezaQue-${p}-${l}`].value = s.que;
        negrita.checked = s.negrita; negrita.disabled = s.que === 'nada';
        if (!escribiendo || document.activeElement !== texto) texto.value = s.texto;
        texto.closest('label').hidden = s.que !== 'texto';
      }
    }
  }

  /* Los seis lugares como estan en los controles */
  leerLugaresCabeza() {
    const f = this.m('[data-tal-pagina]');
    return Object.fromEntries(PAGINAS_CABEZA.map((p) => [p, Object.fromEntries(LUGARES_CABEZA.map((l) => [l, {
      que: f.elements[`cabezaQue-${p}-${l}`].value, negrita: f.elements[`cabezaNegrita-${p}-${l}`].checked, texto: f.elements[`cabezaTexto-${p}-${l}`].value
    }]))]));
  }

  mostrarRotulo() {
    const f = this.m('[data-tal-pagina]');
    this.m('[data-tal-rotulo-opciones]').hidden = !f.elements.rotuloVer.checked;
    this.m('[data-tal-rotulo-otro]').hidden = f.elements.rotuloPalabra.value !== '*';
  }

  leerPagina() {
    const f = this.m('[data-tal-pagina]'), n = (k) => Number(f.elements[k].value);
    this.mostrarLineas(f.elements.capitalEstilo.value);
    if (f.elements.numeracionModo) this.mostrarHojaUno(f.elements.numeracionModo.value);
    /* El espacio de la capital puede quedar vacio: es «automatico» */
    const campos = ['anchoMm', 'altoMm', 'sup', 'inf', 'izq', 'der', 'tamanoPt', 'interlinea', 'citaTamano', 'citaSangria'];
    const vacio = campos.find((k) => f.elements[k].value === '');
    if (vacio) { f.elements[vacio].setAttribute('aria-invalid', 'true'); this.error('campoVacio'); return; }
    campos.forEach((k) => f.elements[k].setAttribute('aria-invalid', 'false'));
    /* Fuera de rango no se adivina: una hoja que no cabe no se vuelve A5 en silencio */
    if ([n('anchoMm'), n('altoMm')].some((v) => v < LADO_MIN || v > LADO_MAX)) { this.error('tamanoFuera'); this.ponerPagina(); return; }
    const nueva = new ConfigPagina({
      ...this.obra.pagina.aDatos(), imprenta: f.elements.imprenta.checked,
      anchoMm: n('anchoMm'), altoMm: n('altoMm'),
      margenes: { sup: n('sup'), inf: n('inf'), izq: n('izq'), der: n('der') },
      numeros: { ver: f.elements.numerosVer.checked, lugar: f.elements.lugar.value, tamanoPt: f.elements.numerosTamano.value === '' ? undefined : n('numerosTamano'), fuente: f.elements.numerosFuente.value },
      ...(f.elements.enLibres ? { enLibres: f.elements.enLibres.checked } : {}),
      /* La pagina 1: como un libro, como siempre, o desde la hoja que se escriba (un numero vacio es la 1) */
      ...(f.elements.numeracionModo ? { numeracion: { modo: f.elements.numeracionModo.value, hoja: Math.trunc(Number(f.elements.numeracionHoja.value)) || 1 } } : {}),
      /* La casilla de la portada solo manda si se toco: si no, sigue 'auto' (la reconoce sola) */
      portada: f.elements.portada.checked === !!f.elements.portada.dataset.mostrado ? this.obra.pagina.portada : f.elements.portada.checked ? 'si' : 'no',
      rotulo: {
        ver: f.elements.rotuloVer.checked, cifras: f.elements.rotuloCifras.value,
        palabra: f.elements.rotuloPalabra.value === '*' ? f.elements.rotuloOtro.value : f.elements.rotuloPalabra.value
      },
      indice: {
        ver: f.elements.indice.checked, titulo: f.elements.indiceTitulo.value, subtemas: f.elements.indiceSubtemas.checked,
        puntos: f.elements.indicePuntos.checked, verRol: f.elements.indiceVerRol.checked,
        negrita: { n1: f.elements.indiceNegritaCap.checked, n2: f.elements.indiceNegritaSub.checked },
        antesDe: this.antesDeElegido(f.elements.indiceAntes),
        plantilla: f.elements.indicePlantilla.value, orden: f.elements.indiceOrden.checked, portadas: f.elements.indicePortadas.checked,
        /* El papel y la letra del contenido vienen de sus selectores (ya estan en `pagina.indice`) */
        papel: this.obra.pagina.indice.papel, tinta: this.obra.pagina.indice.tinta,
        /* Solo una imagen de este libro */
        imagen: { ruta: f.elements.indiceImagen.value.startsWith(`taller/${this.obra.id}/img/`) ? f.elements.indiceImagen.value : '', altoPct: n('indiceImagenAlto'), ajuste: f.elements.indiceImagenAjuste.value }
      },
      /* Un campo vacio es «el de siempre»: la configuracion lo vuelve a poner */
      cabeza: {
        ver: f.elements.cabezaVer.checked,
        partes: { rotulo: f.elements.cabezaRotulo.checked, nombre: f.elements.cabezaNombre.checked, rol: f.elements.cabezaRol.checked, subetapa: f.elements.cabezaSubetapa.checked },
        distanciaMm: f.elements.cabezaDistancia.value === '' ? undefined : n('cabezaDistancia'),
        tamanoPt: f.elements.cabezaTamano.value === '' ? undefined : n('cabezaTamano'),
        fuente: f.elements.cabezaFuente.value,
        lados: this.leerLugaresCabeza()
      },
      autor: f.elements.autor.value,
      /* El texto y el grueso del lomo vienen de aqui; sus colores, de los selectores (ya estan en `pagina.lomo`) */
      lomo: { ...this.obra.pagina.lomo, texto: f.elements.lomoTexto.value, grosor: f.elements.lomoGrosor.value === '' ? 'auto' : n('lomoGrosor') },
      cuerpo: { fuente: f.elements.fuente.value, tamanoPt: n('tamanoPt'), interlinea: n('interlinea') },
      capital: {
        estilo: f.elements.capitalEstilo.value, fuente: f.elements.capitalFuente.value, lineas: n('capitalLineas'),
        separaMm: f.elements.capitalSepara.value === '' ? 'auto' : n('capitalSepara')
      },
      cita: { fuente: f.elements.citaFuente.value, tamanoPct: n('citaTamano'), sangriaMm: n('citaSangria'), cursiva: f.elements.citaCursiva.checked }
    });
    if (nueva.errores().length) { this.error('margenes'); return; }
    this.obra.pagina = nueva;
    this.obra.idioma = f.elements.idioma.value;
    this.ponerPx();
    /* Lo que se paso del borde se ve como quedo */
    f.elements.capitalSepara.value = nueva.capital.separaMm === 'auto' ? '' : nueva.capital.separaMm;
    this.mostrarLineas(nueva.capital.estilo);
    f.elements.citaTamano.value = nueva.cita.tamanoPct;
    if (document.activeElement !== f.elements.numerosTamano) f.elements.numerosTamano.value = tamanoDeNumero(nueva);
    f.elements.citaSangria.value = nueva.cita.sangriaMm;
    f.elements.indiceTitulo.value = nueva.indice.titulo;
    this.m('[data-tal-indice-opciones]').hidden = !nueva.indice.ver;
    this.ponerPlantilla(nueva.indice);
    this.ponerCabeza(nueva, true);
    this.ponerLomo(nueva, true);
    if (this.m('[data-tal-indice-dialogo]').open) this.pintarMuestras();
    /* «Otra…» sin escribir aun: se queda elegida mientras se escribe la palabra */
    if (f.elements.rotuloPalabra.value !== '*') this.ponerRotulo(nueva.rotulo); else { f.elements.rotuloOtro.value = nueva.rotulo.palabra; this.mostrarRotulo(); }
    this.mesa.vivos.forEach((v) => v.editor.view.dom.setAttribute('lang', this.obra.idioma));
    this.mesa.repintarPasajes();
    this.guardarObra();
    this.mesa.repintarHojas();
    /* La portada y la lista de «Va antes de» como quedaron */
    this.llenarAntesDe();
    if (this.mesa.hojaActiva) this.mesa.alElegir(this.mesa.hojaActiva);
    /* Si el panel habla de la capital, dice como quedo */
    this.mesa.refrescarCapital();
  }

  /* El papel y la letra de las hojas del contenido (ConfigPagina.indice.papel e .indice.tinta): dos selectores dentro del dialogo. Sin elegir, el papel
     del libro y la letra que se lee solo. Se guardan por el camino de siempre y se repintan la mesa, las miniaturas y «Ver como libro». */
  ponerColoresIndice() {
    const sitio = this.m('[data-tal-indice-colores]');
    if (!sitio) return;
    const tx = this.tx, c = this.obra.pagina.indice;
    const cambiar = (clave) => (color) => {
      const d = this.obra.pagina.aDatos();
      this.obra.pagina = new ConfigPagina({ ...d, indice: { ...d.indice, [clave]: color || '' } });
      this.guardarObra();
      this.mesa.repintarHojas();
      this.verColoresIndice();
    };
    const [papel, sPapel] = this.selectorDeColor(tx.indicePapel, c.papel, cambiar('papel'), undefined, tx.colorDelLibro);
    const [tinta, sTinta] = this.selectorDeColor(tx.indiceTinta, c.tinta, cambiar('tinta'), undefined, tx.colorMarcasAuto);
    this.coloresIndice = { papel: sPapel, tinta: sTinta };
    sitio.replaceChildren(papel, tinta);
    this.verColoresIndice();
  }

  /* Lo que dicen los dos selectores del contenido sin color elegido: el papel del libro, y la tinta que saldra sobre el papel del contenido */
  verColoresIndice() {
    if (!this.coloresIndice || !this.obra) return;
    const tx = this.tx, c = new ConfigPagina(this.obra.pagina.aDatos()), { papel, tinta } = c.indice;
    this.coloresIndice.papel.poner(papel, { dice: tx.colorDelLibro, muestra: c.papel || '#ffffff' });
    this.coloresIndice.tinta.poner(tinta, { dice: tx.colorMarcasAuto, muestra: tintaDeMarcas({ papel, base: c.papel, letra: colorDeLetra(c, c.cuerpo.fuente) }) });
  }

  /* El papel y el color del numero y el encabezado del capitulo donde va el cursor, con lo que dicen mientras no hay color elegido */
  /* DE QUE CAPITULO HABLA EL PANEL: el que se fijo al pintarlo (`capDelPanel`), no el activo del momento del clic. Las acciones del panel (papel, color del
     numero, franja) toman este: si el activo cambia mientras tanto, el cambio no se va a otro capitulo. Un clic en cualquier parte de una hoja o de su
     miniatura lo cambia (Mesa.ponerActivo). */
  ponerColoresCapitulo(v = (this.capDelPanel && this.mesa && this.mesa.vivos.includes(this.capDelPanel) ? this.capDelPanel : null) || (this.mesa && this.mesa.activo)) {
    if (!v || !this.obra) return;
    const tx = this.tx;
    this.capDelPanel = v;
    this.verCabeceraCapitulo();
    /* La portada y la contraportada no llevan numero ni encabezado: sin ese selector (ni franja, luego) */
    const sinMarcas = this.mesa.esPortada(v) || v.rol === 'contraportada';
    if (this.filaMarcas) this.filaMarcas.hidden = sinMarcas;
    if (this.franjaUI) { this.franjaUI.bloque.hidden = sinMarcas; this.verFranja(v); }
    if (this.colorCapitulo) this.colorCapitulo.poner(v.papel, { dice: tx.colorDelLibro, muestra: this.obra.pagina.papel || '#ffffff' });
    if (this.colorMarcas) this.colorMarcas.poner(v.tintaMarcas, { dice: tx.colorMarcasAuto, muestra: this.mesa.vacioDeMarcas(v).muestra });
  }

  /* La cabecera del panel: «Capítulo: «Nombre» · págs. 5–16». El nombre es el de las miniaturas (un capitulo sin titulo sale «Capítulo N»). */
  verCabeceraCapitulo() {
    const u = this.cabeceraCap, v = this.capDelPanel;
    if (!u || !v || !this.mesa || !this.mesa.vivos.includes(v)) return;
    const tx = this.tx, r = this.mesa.rangoDeCapitulo(v);
    const paginas = !r ? '' : r.primera === r.ultima ? tx.capPagina.replace('{a}', String(r.primera)) : tx.capPaginas.replace('{a}', String(r.primera)).replace('{b}', String(r.ultima));
    const dice = rellenar(paginas ? tx.capituloDelPanel : tx.capituloDelPanel.replace(' · {paginas}', ''), { nombre: this.mesa.nombreDeCapitulo(v).slice(0, 60), paginas });
    if (u.textContent !== dice) u.textContent = dice;
  }

  /* El capitulo al que le toca un cambio del panel, o null y SE DICE POR QUE (nunca en silencio): ya no esta, solo se mira, se esta moviendo algo,
     o es la portada o la contraportada. `que`: 'papel' (la portada si lleva papel), 'marcas' o 'franja' (esas no). */
  capituloParaCambiar(v, que) {
    const tx = this.tx, m = this.mesa;
    if (!v || !m.vivos.includes(v)) {
      const ahora = m.activo;
      if (ahora) { this.ponerColoresCapitulo(ahora); this.decir(rellenar(tx.capituloYaNoEsta, { nombre: m.nombreDeCapitulo(ahora).slice(0, 60) })); }
      return null;
    }
    if (!v.editor.isEditable) { this.decir(tx.variasQuietas); return null; }
    if (m.moviendo) { this.decir(tx.moverEspera); return null; }
    if (que !== 'papel' && m.esPortada(v)) { this.decir(tx.capituloPortadaNo); return null; }
    if (que !== 'papel' && v.rol === 'contraportada') { this.decir(tx.capituloContraNo); return null; }
    return v;
  }

  /* «Cambiar el color del capitulo» desde una pagina de PDF: Diseño → Colores, hablando de ESE capitulo */
  abrirColoresCapitulo(v) {
    if (!v || !this.mesa || !this.mesa.vivos.includes(v)) return;
    this.mesa.ponerActivo(v);
    const pestana = this.m('[data-pestana="diseno"]'), menu = this.m('[data-tal-colores-menu]');
    if (pestana) pestana.click();
    if (menu) { menu.open = true; const r = menu.querySelector('summary'); if (r) r.focus({ preventScroll: true }); }
  }

  /* Los renglones por tipo de texto (taller/PanelRenglones.js): se guardan en la pagina del libro por el camino de siempre */
  cambiarRenglones(cadena) {
    if (!this.obra) return;
    this.obra.pagina = new ConfigPagina({ ...this.obra.pagina.aDatos(), renglones: cadena });
    this.guardarObra();
    this.mesa.repintarHojas();
    this.renglones.pintar();
  }

  /* ---- Los colores del libro ---- */
  /* El papel de todo el libro, el del capitulo donde va el cursor, y el color de cada titulo y cada letra */
  pintarColores() {
    const tx = this.tx, p = () => this.obra.pagina, selector = (etiqueta, valor, alCambiar, muestras, auto, vacio) => this.selectorDeColor(etiqueta, valor, alCambiar, muestras, auto, vacio);
    const libro = (cambiar) => (c) => { cambiar(c); this.guardarObra(); this.mesa.repintarHojas(); this.ponerColoresCapitulo(); this.verColoresIndice(); if (this.verNotasVoz) this.verNotasVoz(); };
    const [cap, sCap] = selector(tx.colorCapitulo, this.mesa.activo ? this.mesa.activo.papel : '', (c) => this.ponerPapelCapitulo(c));
    this.colorCapitulo = sCap;
    /* El color del numero y la cabeza de este capitulo (TintaMarcas.js): sin elegir, el que se lee solo sobre su papel */
    const [marcas, sMarcas] = selector(tx.colorMarcas, this.mesa.activo ? this.mesa.activo.tintaMarcas : '', (c) => this.ponerTintaCapitulo(c), undefined, tx.colorMarcasAuto);
    this.colorMarcas = sMarcas;
    this.filaMarcas = marcas;
    const franja = this.construirFranja();
    const cabeceraCap = Object.assign(document.createElement('p'), { className: 'tal-colores__cap' });
    cabeceraCap.dataset.talCapActivo = '';
    cabeceraCap.setAttribute('aria-live', 'polite');
    this.cabeceraCap = cabeceraCap;
    const filas = [
      cabeceraCap, selector(tx.colorLibro, p().papel, libro((c) => { p().papel = c; }))[0], cap, marcas, franja,
      ...[1, 2, 3].map((n) => selector(tx.niveles[`t${n}`], p().titulos[`t${n}`], libro((c) => { p().titulos[`t${n}`] = c; }))[0]),
      ...this.obra.fuentes.map((f) => selector(f, colorDeLetra(p(), f), libro((c) => { if (c) p().letras[f] = c; else delete p().letras[f]; }))[0])
    ];
    /* LAS PALABRAS DE DIOS, DE JESUS Y DEL ESPIRITU (voces.js): su color en todo el libro (lo marcado a mano y, en Jesus, tambien los
       pasajes). «Automático» = el de siempre. Pasa por ConfigPagina: el color se valida otra vez, y sin color no se guarda nada. */
    const notas = VOCES_A_MANO.map(({ marca, muestras }) => {
      const nota = Object.assign(document.createElement('p'), { className: 'tal-colores__nota', textContent: tx.vozSeAclara });
      const [fila] = selector(tx.palabrasDe[marca], colorDeVoz(p(), marca), (c) => {
        this.obra.pagina = new ConfigPagina({ ...p().aDatos(), [marca]: { color: c || '' } });
        this.guardarObra();
        this.mesa.repintarHojas();
        this.verNotasVoz();
      }, muestras);
      fila.append(nota);
      filas.push(fila);
      return [marca, nota];
    });
    /* Tambien al cambiar un papel (el del libro, el de un capitulo): cada nota dice si ALGUNO obliga a aclarar */
    this.verNotasVoz = () => { const papeles = this.papelesDelLibro(); for (const [marca, nota] of notas) nota.hidden = !seAclaraEn(colorDeVoz(p(), marca), papeles); };
    this.verNotasVoz();
    this.m('[data-tal-colores]').replaceChildren(...filas);
    this.ponerColoresCapitulo();
    this.pintarLomo();
  }

  /* Un selector de color con su rotulo, los ultimos colores usados en el libro y, si se dice, otro nombre para «Automatico» */
  selectorDeColor(etiqueta, valor, alCambiar, muestras, auto, vacio = null, automatico = true) {
    const tx = auto ? { ...this.tx, colorAuto: auto } : this.tx;
    const s = new SelectorColor({ tx, vacio, automatico, etiqueta, valor, ...(muestras ? { muestras } : {}), recientes: () => this.obra.pagina.colores, alCambiar: (c) => { this.recordarColor(c); alCambiar(c); } });
    const l = document.createElement('div');
    l.className = 'tal-colores__uno';
    l.append(Object.assign(document.createElement('span'), { textContent: etiqueta }), s.nodo);
    return [l, s];
  }

  /* Todos los papeles que usa el libro: el suyo, el de cada capitulo y el de cada pagina de diseño (para saber si el color de
     quien habla se aclara en alguno) */
  papelesDelLibro() {
    const p = [this.obra.pagina.papel || '#ffffff'];
    for (const v of this.mesa ? this.mesa.vivos : []) {
      if (v.papel) p.push(v.papel);
      v.editor.state.doc.descendants((n) => { if (n.type.name === 'paginaLibre' && !n.attrs.fondo && n.attrs.papel) p.push(n.attrs.papel); return n.type.name !== 'paginaLibre'; });
    }
    return [...new Set(p)];
  }

  /* EL LOMO: sus cuatro colores (lomo, letra y las dos tapas) son selectores; el texto y el grueso son campos del
     formulario (leerPagina). Cada color se guarda por el camino de siempre y la muestra se dibuja de nuevo. */
  pintarLomo() {
    const tx = this.tx, p = () => this.obra.pagina;
    const cambiar = (parche) => {
      const l = p().lomo;
      this.obra.pagina = new ConfigPagina({ ...p().aDatos(), lomo: { ...l, ...parche, tapas: { ...l.tapas, ...(parche.tapas || {}) } } });
      this.guardarObra();
      this.pintarMuestraLomo();
    };
    const fila = (etiqueta, valor, alCambiar) => {
      const s = new SelectorColor({ tx, etiqueta, valor, recientes: () => p().colores, alCambiar: (c) => { this.recordarColor(c); alCambiar(c); } });
      const l = document.createElement('div');
      l.className = 'tal-colores__uno';
      l.append(Object.assign(document.createElement('span'), { textContent: etiqueta }), s.nodo);
      return l;
    };
    const lomo = p().lomo;
    this.m('[data-tal-lomo-colores]').replaceChildren(
      fila(tx.lomoColor, lomo.color, (c) => cambiar({ color: c })),
      fila(tx.lomoTinta, lomo.tinta, (c) => cambiar({ tinta: c })),
      fila(tx.lomoTapaDelante, lomo.tapas.delante, (c) => cambiar({ tapas: { delante: c } })),
      fila(tx.lomoTapaDetras, lomo.tapas.detras, (c) => cambiar({ tapas: { detras: c } }))
    );
    /* La imagen del lomo (taller/LomoSubido.js): se sube como las del libro y queda en pagina.lomo.imagen */
    this.lomoSubido = this.lomoSubido || new LomoSubido(this.m('[data-tal-lomo-imagen]'), { tx,
      libro: () => (this.obra ? { id: this.obra.id, pagina: this.obra.pagina, hojas: this.mesa ? this.mesa.paginas.length : 0, editable: !!(this.mesa && this.mesa.editable) } : null),
      subir: (ruta, archivo) => this.be.taller.subir(ruta, archivo), imagenes: () => this.imagenes, turno: () => this.turnoObra,
      alCambiar: (imagen) => { cambiar({ imagen }); this.lomoSubido.pintar(); }, alDecir: (t) => this.decir(t), alError: (k) => this.error(k) });
    this.lomoSubido.pintar();
    this.pintarMuestraLomo();
  }

  /* El texto y el grueso como estan guardados (el campo que tiene el foco no se pisa), y la muestra del lomo */
  ponerLomo(c, escribiendo = false) {
    const f = this.m('[data-tal-pagina]');
    if (!escribiendo || document.activeElement !== f.elements.lomoTexto) f.elements.lomoTexto.value = c.lomo.texto;
    if (!escribiendo || document.activeElement !== f.elements.lomoGrosor) f.elements.lomoGrosor.value = c.lomo.grosor === 'auto' ? '' : c.lomo.grosor;
    f.elements.lomoTexto.placeholder = this.obra && this.obra.titulo ? this.obra.titulo : this.tx.lomoTextoAuto;
    this.pintarMuestraLomo();
  }

  /* El lomo en pequeño, con lo elegido: el color, la letra, el grueso y las tapas a los lados */
  pintarMuestraLomo() {
    const m = this.m('[data-tal-lomo-muestra]');
    if (!m || !this.obra) return;
    const c = this.obra.pagina, e = estiloDeLomo(c.lomo, this.obra.titulo, {});
    const poner = (k, v) => { if (v) m.style.setProperty(k, v); else m.style.removeProperty(k); };
    poner('--lomo-color', e.color); poner('--lomo-tinta', e.tinta);
    poner('--tapa-delante', e.delante); poner('--tapa-detras', e.detras);
    poner('--lomo-w', c.lomo.grosor === 'auto' ? '' : `${Math.round(14 + c.lomo.grosor * 1.6)}px`);
    m.querySelector('span').textContent = e.texto;
  }

  /* LA FRANJA DE SECCION (Franja.js): un interruptor, su color, tres anchos de un clic y los milimetros a mano. Guarda en el capitulo donde
     esta el cursor; la portada y la contraportada no la llevan. */
  construirFranja() {
    const tx = this.tx, c = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };
    const bloque = c('div', 'tal-franja');
    const interruptor = c('input'); interruptor.type = 'checkbox';
    const marca = c('label', 'tal-marca'); marca.append(interruptor, c('span', '', tx.franjaVer));
    const cambiar = (parche) => { const v = this.capDelPanel, f = v && v.franja; if (f) this.ponerFranjaCapitulo({ ...f, ...parche }, v); else this.verFranja(v); };
    interruptor.addEventListener('change', () => this.ponerFranjaCapitulo(interruptor.checked ? { color: FRANJA_COLOR, anchoMm: 0 } : null, this.capDelPanel));
    const [fila, selector] = this.selectorDeColor(tx.franjaColor, FRANJA_COLOR, (col) => { if (col) cambiar({ color: col }); }, undefined, undefined, undefined, false);
    const dice = c('p', 'tal-rotulo', tx.franjaAncho);
    const grupo = c('div', 'tal-seg'); grupo.setAttribute('role', 'group'); grupo.setAttribute('aria-label', tx.franjaAncho);
    const textos = { fina: tx.franjaFina, media: tx.franjaMedia, casi: tx.franjaCasi };
    const botones = ATAJOS.map((a) => { const b = c('button', 'tal-seg__op', textos[a.id]); b.type = 'button'; b.addEventListener('click', () => cambiar({ anchoMm: a.mm })); grupo.append(b); return [a.id, b]; });
    const mm = c('input', 'tal-ctl'); mm.type = 'number'; mm.min = String(FRANJA_MIN_MM); mm.max = String(FRANJA_MAX_MM); mm.step = String(FRANJA_PASO_MM); mm.inputMode = 'decimal';
    mm.addEventListener('change', () => { const n = Number(mm.value); cambiar({ anchoMm: mm.value.trim() === '' || !Number.isFinite(n) ? 0 : n }); });
    const margen = c('p', 'tal-colores__nota');
    const lmm = c('label', 'tal-colores__uno'); lmm.append(c('span', '', tx.franjaMm), mm, margen);
    const nota = c('p', 'tal-colores__nota'); nota.hidden = true; nota.setAttribute('role', 'status');
    const detalle = c('div', 'tal-franja__detalle'); detalle.append(fila, dice, grupo, lmm, nota);
    bloque.append(c('p', 'tal-rotulo', tx.franja), c('p', 'tal-colores__nota', tx.franjaAyuda), marca, detalle);
    this.franjaUI = { bloque, interruptor, selector, botones, mm, nota, detalle, margen };
    return bloque;
  }

  /* Lo que dicen los controles de la franja del capitulo `v` (el activo) */
  verFranja(v = this.capDelPanel || (this.mesa && this.mesa.activo)) {
    const u = this.franjaUI;
    if (!u || !v || !this.obra) return;
    const f = limpiarFranja(v.franja), config = new ConfigPagina(this.obra.pagina.aDatos());
    u.interruptor.checked = !!f;
    u.detalle.hidden = !f;
    if (!f) return;
    u.selector.poner(f.color);
    const atajo = atajoDe(f);
    for (const [id, b] of u.botones) b.setAttribute('aria-pressed', String(atajo === id));
    if (document.activeElement !== u.mm) u.mm.value = f.anchoMm || '';
    const lados = ['der', 'izq'].map((l) => anchoReal(f, config, l)).filter(Boolean);
    u.mm.placeholder = String((lados[0] || lados[1] || { mm: '' }).mm);
    /* Cuanto mide su margen de afuera: el mismo en las dos caras, o los dos si no son iguales */
    const { izq, der } = config.margenes;
    u.margen.textContent = this.tx.franjaMargen.replace('{mm}', izq === der ? String(der) : `${Math.min(izq, der)} y ${Math.max(izq, der)}`);
    const ajustada = lados.filter((x) => x.ajustada);
    u.nota.hidden = !ajustada.length;
    u.nota.textContent = ajustada.length ? this.tx.franjaAjustada.replace('{mm}', String(Math.min(...ajustada.map((x) => x.mm)))) : '';
  }

  /* Las tres acciones del panel (franja, color del numero, papel) toman el capitulo FIJADO al pintarlo, y si no pueden dicen por que (capituloParaCambiar) */
  ponerFranjaCapitulo(franja, v = this.capDelPanel || (this.mesa && this.mesa.activo)) {
    const tx = this.tx, c = this.capituloParaCambiar(v, 'franja');
    if (!c) { this.verFranja(); return; }
    const nueva = limpiarFranja(franja), antes = c.franja;
    if (JSON.stringify(nueva) === JSON.stringify(antes)) { this.decir(tx.franjaIgual); this.verFranja(c); return; }
    c.franja = nueva;
    c.guardado.marcar();
    this.mesa.medir();
    if (c === this.capDelPanel) this.verFranja(c);
    this.decir(!antes ? tx.franjaPuesta : !nueva ? tx.franjaQuitada : tx.franjaCambiada);
  }

  ponerTintaCapitulo(c, v = this.capDelPanel || (this.mesa && this.mesa.activo)) {
    const cap = this.capituloParaCambiar(v, 'marcas');
    if (!cap) { this.ponerColoresCapitulo(); return; }
    cap.tintaMarcas = colorValido(c);
    cap.pintarPapel();
    cap.guardado.marcar();
    this.mesa.medir();
    this.ponerColoresCapitulo(cap);
  }

  ponerPapelCapitulo(c, v = this.capDelPanel || (this.mesa && this.mesa.activo)) {
    const cap = this.capituloParaCambiar(v, 'papel');
    if (!cap) { this.ponerColoresCapitulo(); return; }
    cap.papel = c;
    cap.pintarPapel();
    cap.guardado.marcar();
    this.mesa.medir();
    this.ponerColoresCapitulo(cap);
    if (this.verNotasVoz) this.verNotasVoz();
  }

  /* Los ultimos colores usados viajan con el libro. Se guardan juntos: escoger seguido no gasta una escritura por color. */
  recordarColor(c) {
    if (!c) return;
    const p = this.obra.pagina;
    p.colores = [c, ...p.colores.filter((x) => x !== c)].slice(0, RECIENTES_MAX);
    clearTimeout(this.relojColores);
    this.relojColores = setTimeout(() => { if (this.obra) this.guardarObra(); }, GUARDAR_COLORES_MS);
  }

  agregarFuente(nombre) {
    if (!this.obra.fuentes.includes(nombre)) this.obra.fuentes.push(nombre);
    this.cinta.ponerFuentes(this.obra.fuentes);
    this.ponerPagina();
    this.pintarColores();
    this.guardarObra();
  }

  /* Un guardado a la vez y UNO en espera con lo ultimo (taller/GuardarObra.js): los cambios seguidos de la pagina del libro ya no se pisan. Cada libro tiene
     su cola: un guardado pedido para un libro nunca escribe otro. Un fallo que se puede reintentar deja el libro sin guardar y se reintenta solo, cada vez
     mas despacio y no con la ventana oculta; uno permanente se dice y se deja. */
  guardarObra() {
    const para = this.obra;
    if (!para) return Promise.resolve(false);
    if (!this.vigilaVista) {
      this.vigilaVista = true;
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.guardado) this.guardado.visible(); });
    }
    if (!this.guardado || this.guardado.para !== para) {
      this.guardado = new GuardadoDeObra({
        para,
        obra: () => (this.obra === para ? para : null),
        escribir: (datos) => this.be.taller.guardarObra(datos, this.pestana),
        sucia: (v) => { this.obraSucia = v; },
        error: (clave) => this.error(clave),
        conflicto: (obra) => this.recargarObra(obra),
        programar: (ms, accion) => { clearTimeout(this.relojObra); this.relojObra = setTimeout(accion, ms); },
        cancelar: () => clearTimeout(this.relojObra),
        oculto: () => document.hidden,
        reintentoMs: REINTENTO_OBRA_MS,
        tardeMs: TARDE_OBRA_MS
      });
    }
    return this.guardado.pedir();
  }

  /* Otra pestaña cambio el libro: se trae como esta en la base (y lo que esperaba en los campos de Renglones ya no vale) */
  async recargarObra(obra) {
    const id = obra.id;
    const a = await this.be.taller.abrir(id);
    if (a.error || !this.obra || this.obra.id !== id) return;
    this.obra = new Obra(a.obra);
    if (this.renglones) this.renglones.descartar();
    this.m('[data-tal-titulo]').value = this.obra.titulo;
    this.ponerPagina();
    this.cinta.ponerFuentes(this.obra.fuentes);
    this.pintarColores();
    this.mesa.repintarHojas();
  }

  /* ---- Lo que entra de fuera ---- */
  async subirImagen(archivo) {
    /* Un SVG no se guarda como SVG (puede traer codigo): sube como PNG, dibujado nitido */
    if (esSvg(archivo)) { archivo = await svgAPng(archivo); if (!archivo) { this.error('svgNoLee'); return; } }
    const ext ={ 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[archivo.type];
    if (!ext) { this.error('archivoTipo'); return; }
    const ruta = `taller/${this.obra.id}/img/${azar()}.${ext}`;
    const r = await this.be.taller.subir(ruta, archivo);
    if (r.error) { this.error(r.error); return; }
    const dir = await this.imagenes.poner(ruta, archivo);
    const img = new Image();
    const turno = this.turnoObra;
    img.onload = () => { if (turno === this.turnoObra) this.mesa.ponerImagen(ruta, img.width / img.height); };
    img.src = dir;
  }

  /* Si el libro se cierra a medio camino, lo que falta no entra en el siguiente */
  /* `portada`: el PDF es la portada del libro y va siempre al comienzo, se mire la pagina que se mire */
  async traerPdf(archivo, { portada = false, cambiar = false } = {}) {
    /* Uno a la vez: dos portadas a la vez crearian dos capitulos */
    if (this.importando) { this.decir(this.tx.pdfEspera); return; }
    this.importando = true;
    try { await (cambiar ? this.cambiarPdfYa(archivo) : this.traerPdfYa(archivo, portada)); } finally { this.importando = false; }
  }

  /* CAMBIAR EL PDF de unas paginas que ya estan: primero se lee y se sube todo (si algo falla, ninguna pagina del libro se
     toco); recien despues la mesa las cambia en su lugar, con una copia de seguridad antes. */
  async cambiarPdfYa(archivo) {
    const mesa = this.mesa, pedido = mesa.cambioPedido, tx = this.tx;
    mesa.cambioPedido = null;
    const g = pedido && mesa.grupoPedido(pedido);
    if (!g) { this.decir(tx.cambioSinGrupo); return; }
    if (mesa.hayQuietas(g)) { this.decir(tx.variasQuietas); return; }
    if (mesa.moviendo) { this.decir(tx.moverEspera); return; }
    const turno = this.turnoObra, sigue = () => turno === this.turnoObra, nuevas = [];
    this.decir(tx.cambiandoPdf);
    const r = await subirPdf(archivo, {
      be: this.be, obra: this.obra.aDatos(), tx, imagenes: this.imagenes, sigue,
      /* El tamaño del libro no cambia hasta que la mesa cambie las hojas (y ya haya copia): si algo falla, queda como estaba */
      alProporcion: (m) => this.preguntarProporcion(m, sigue, true),
      alPagina: (a) => { nuevas.push(a); },
      alAviso: (t) => { if (sigue()) this.avance.textContent = t; },
      alDecir: (t) => this.decir(t),
      alError: (c) => this.error(c)
    });
    if (!r || !sigue()) return;
    await mesa.cambiarPdf(pedido, nuevas, r, r.pagina ? () => this.ajustarLibro(r.pagina) : null);
  }

  /* El libro toma la proporcion del PDF (la que se eligio al preguntar) */
  ajustarLibro(pagina) {
    this.obra.pagina = new ConfigPagina(pagina);
    this.ponerPagina();
    this.guardarObra();
    this.mesa.repintarHojas();
  }

  async traerPdfYa(archivo, portada) {
    let anterior = null, primera = null, cuantas = 0, deLaPortada = null, empezada = false;
    const turno = this.turnoObra, sigue = () => turno === this.turnoObra;
    await importarPdf(archivo, {
      be: this.be, obra: this.obra.aDatos(), tx: this.tx, imagenes: this.imagenes, sigue,
      alProporcion: (m) => this.preguntarProporcion(m, sigue),
      /* `false` detiene la lectura: sin capitulo para la portada no se suben las paginas que faltan */
      alPagina: async (a) => {
        if (portada && !empezada) {
          empezada = true;
          deLaPortada = await this.mesa.primeraDePortada(a, sigue);
          if (!deLaPortada) return false;
          anterior = deLaPortada.h;
        } else anterior = this.mesa.ponerPaginaDePdf(a, anterior);
        primera = primera || anterior;
        cuantas++;
      },
      alAviso: (t) => { if (sigue()) this.avance.textContent = t; },
      alDecir: (t) => this.decir(t),
      alError: (c) => this.error(c)
    });
    if (!sigue()) return;
    this.mesa.medir();
    /* Se ve donde quedo y se dice: si no, una pagina puede parecer perdida */
    const n = this.mesa.paginas.findIndex((p) => p.vista === primera) + 1;
    if (n < 1) return;
    if (!document.activeElement.closest('.flujo, .hoja')) this.mesa.irA(n);
    if (!portada) { this.decir(this.tx.pdfQuedo.replace('{n}', String(n))); return; }
    this.llenarAntesDe();
    /* La portada vieja no se borra sola: sus paginas quedan elegidas para que el autor decida */
    const viejas = deLaPortada && deLaPortada.viejas.length ? this.mesa.elegirNodos(deLaPortada.vivo, deLaPortada.viejas) : 0;
    const subida = cuantas === 1 ? this.tx.portadaSubidaUna : this.tx.portadaSubida.replace('{n}', String(cuantas));
    this.decir([subida, viejas === 1 ? this.tx.portadaViejaUna : viejas ? this.tx.portadaVieja : ''].filter(Boolean).join(' '));
  }

  /* El PDF tiene otra proporcion que el libro: decide el fundador. Ajustar el libro cambia todas sus hojas. */
  async preguntarProporcion(m, sigue, diferir = false) {
    const caja = this.m('[data-tal-proporcion]'), imagenes = this.mesa.imagenesPuestas();
    if (this.responder) this.responder('no');
    this.m('[data-pr-nota]').textContent = imagenes ? this.tx.pdfEstiraImagenes.replace('{n}', String(imagenes)) : '';
    caja.hidden = false;
    /* Puede estar escribiendo: el foco va al aviso y no a un boton, que un espacio pulsaria */
    caja.focus();
    const q = await new Promise((ok) => {
      const r = (x) => { if (this.responder === r) { this.responder = null; caja.hidden = true; } ok(x); };
      this.responder = r;
    });
    if (this.mesa && !this.responder) this.mesa.aLaHoja();
    if (q === 'no' || !sigue()) return null;
    if (q !== 'libro') return { ajuste: q };
    const p = this.obra.pagina, ancho = Math.round((p.altoMm * m.anchoMm * 100) / m.altoMm) / 100;
    const nueva = new ConfigPagina({ ...p.aDatos(), anchoMm: ancho });
    if (ancho < LADO_MIN || ancho > LADO_MAX) { this.error('tamanoFuera'); return null; }
    if (nueva.errores().length) { this.error('margenes'); return null; }
    /* `diferir`: solo se dice cual es el tamaño; quien llama lo pone cuando ya subio todo */
    if (!diferir) this.ajustarLibro(nueva.aDatos());
    return { ajuste: 'contener', pagina: nueva.aDatos() };
  }

  /* ---- Sacar el PDF ---- */
  asegurarVista() {
    if (this.vista) return;
    this.vista = new Vista(this.m('[data-tal-marco]'), {
      alPintar: (letras) => { this.avance.textContent = ''; if (!letras) this.error('letraTarda'); this.vista.imprimir(); },
      alFallar: () => { this.avance.textContent = ''; this.error('vistaFallo'); }
    });
  }

  async sacarPdf() {
    if (!(await this.vaciarTodo())) { this.error('noGuardado'); return; }
    this.mesa.medir();
    /* Los numeros del contenido, recien medidos: la hoja de impresion los usa tal cual */
    const indice = this.mesa.datosDeIndice;
    this.avance.textContent = this.tx.preparandoPdf;
    const caps = this.mesa.vivos.map((v) => v.cap);
    /* Tambien la imagen de arriba del contenido, que es del libro y no de un capitulo */
    const { mapa, faltan } = await this.imagenes.todas([...rutasDelLibro(this.obra.aDatos(), caps, { impreso: true })]);
    if (faltan.length) { this.avance.textContent = ''; this.error('imagenFalta'); return; }
    const llaves = [...new Set(caps.flatMap((c) => llavesDe(c.contenido)))];
    const alts = caps.reduce((s, c) => s + sinAlt(c.contenido.doc || {}), 0);
    const tenues = caps.reduce((s, c) => s + textosPocoVisibles(c.contenido, this.obra.pagina.papel) + marcasPocoVisibles(c.contenido, this.obra.pagina.papel), 0) + marcasPocoVisibles({}, this.obra.pagina.papel, this.obra.pagina.indice);
    const sangran = this.obra.pagina.imprenta && caps.some((c) => (c.contenido.doc.content || []).some((n) => n.type === 'paginaLibre' && n.attrs.sangre));
    /* Las hojas que quedaron de un PDF anterior se imprimen y se numeran: se avisa antes de sacarlas */
    const sobran = caps.reduce((s, c) => s + (c.contenido.doc.content || []).filter((n) => n.type === 'paginaLibre' && n.attrs && n.attrs.sobra === true).length, 0);
    /* Las paginas de PDF y de diseño llevan encima el numero que la mesa les cuenta. La primera vez que un libro las lleva se
       dice (una vez por libro mientras la pestaña siga abierta); si la mesa no pudo contar alguna, sale sin marcas y se dice. */
    const libres = this.mesa.numerosDeLibres(), datos = this.obra.aDatos();
    const cred = this.mesa.avisosDeCreditos();
    const marcas = avisoDeLibres(datos.pagina, capitulosParaIndice(caps.map((c) => c.aDatos())), libres);
    this.avisadosLibres = this.avisadosLibres || new Set();
    const avisarLibres = marcas.lleva > 0 && !this.avisadosLibres.has(this.obra.id);
    if (avisarLibres) this.avisadosLibres.add(this.obra.id);
    const dice = [
      sobran ? (sobran === 1 ? this.tx.sobraEnLibro : this.tx.sobranEnLibro.replace('{n}', String(sobran))) : '',
      avisarLibres ? this.tx.avisoLibres || 'Las páginas PDF llevarán encabezado y número. Si tu PDF ya trae números, apágalo en Números e índice.' : '',
      marcas.faltan === 1 ? this.tx.libreSinMarcas || '1 página de PDF o de diseño saldrá sin encabezado ni número: cierra el libro, ábrelo de nuevo y saca el PDF otra vez.' : '',
      marcas.faltan > 1 ? (this.tx.libresSinMarcas || '{n} páginas de PDF o de diseño saldrán sin encabezado ni número: cierra el libro, ábrelo de nuevo y saca el PDF otra vez.').replace('{n}', String(marcas.faltan)) : '',
      sangran ? this.tx.imprentaSangre : '',
      cred.noCaben ? this.tx.credNoCabe : '',
      cred.sinAviso.length ? this.tx.credSinAviso.replace('{n}', cred.sinAviso.join(', ')) : '',
      cred.sinRojo ? this.tx.credSinRojo : '',
      tenues ? this.tx.colorPocoVisible.replace('{n}', String(tenues)) : '',
      /* El color elegido para quien habla casi no se distingue de la letra */
      ...VOCES_A_MANO.map(({ marca }) => { const c = colorDeVoz(this.obra.pagina, marca); return c && this.papelesDelLibro().some((x) => casiComoLaTinta(c, x)) ? this.tx.vozComoTinta.replace('{voz}', this.tx.palabrasDe[marca]) : ''; }),
      llaves.length ? this.tx.llavesEnPdf.replace('{llaves}', llaves.map((x) => `{${x}}`).join(', ')) : '',
      alts ? this.tx.imagenesSinAlt.replace('{n}', String(alts)) : ''
    ].filter(Boolean).join(' ');
    if (dice) this.decir(dice);
    this.asegurarVista();
    /* Donde empieza la cuenta, como la midio la mesa (null = la de siempre) */
    this.vista.pintar(aHoja(datos, caps.map((c) => c.aDatos()), { imagenes: mapa, indice, libres, cuenta: this.mesa.cuentaParaHoja() }));
  }

  /* Lo que la ventana de Compartir necesita saber del libro, guardado y medido al momento (como al sacar el PDF) */
  async contextoDeCompartir() {
    if (!this.obra || !this.mesa) return null;
    if (!(await this.vaciarTodo())) { this.error('noGuardado'); return null; }
    this.mesa.medir();
    const indice = this.mesa.datosDeIndice;
    const p = this.obra.pagina;
    return {
      obraId: this.obra.id, titulo: this.obra.titulo, idioma: this.obra.idioma, ratioLibro: ratioDeHoja(p),
      numeros: indice ? indice.numeros : {}, paginasMesa: this.mesa.paginas.length, folios: this.mesa.foliosDeMesa(), ficha: { ...this.obra.ficha },
      notas: this.notas ? this.notas.cuantas() : undefined,
      /* Las tapas que eligio el autor («Lomo ▾»: su color, o el del lomo); vacias si no eligio nada: gana el color medido */
      tapas: ((e) => [e.delante, e.detras])(estiloDeLomo(p.lomo, this.obra.titulo, {})),
      /* El lomo para el enlace privado (Publicar.js le pone una copia pequeña de su imagen: taller/LomoSubido.js) */
      lomo: contextoDeLomo(p, (r) => this.imagenes.dame(r), this.obra.id),
      /* Cuanto se ve la portada al abrir un enlace a una pagina (Publicar.js lo escribe en la primera hoja) */
      apertura: { ...p.apertura },
      /* Cada hoja de la mesa: su numero (o el nombre de su tapa), el capitulo o dia donde esta («Día 5») y, en la primera hoja de
         cada capitulo, su ancla: para el mensaje de compartir y «Abrir en…» (Publicar.js); y la hoja que se mira ahora */
      hojasMesa: this.hojasParaCompartir(),
      actual: this.mesa.paginaActual()
    };
  }

  hojasParaCompartir() {
    const m = this.mesa, nombres = m.nombresDeCapitulos(), portada = m.conPortada();
    return m.paginas.map((q, k) => {
      const n = m.nombreDePagina(k + 1), i = q.vivo ? m.vivos.indexOf(q.vivo) : -1;
      const tapa = i < 0 || (portada && i === 0) || q.vivo.rol === 'contraportada';
      return { folio: n.folio || 0, clave: n.clave || '', cap: tapa || nombres[i] === this.tx.capituloSinNombre ? '' : nombres[i] || '', ancla: !tapa && q.vivo.primera === k + 1 ? `cap-${i + 1}` : '' };
    });
  }

  /* ---- Copias ---- */
  /* La copia completa de un libro desde la lista (antes de borrarlo): con imagenes y PDF dentro */
  async copiaDe(id) {
    const r = await this.be.taller.abrir(id);
    if (r.error) return r;
    const faltan = await bajarLibro({ obra: r.obra, capitulos: r.capitulos, piezas: r.piezas, conArchivos: true, bajar: (x) => this.be.taller.bajar(x) });
    return { ok: true, faltan };
  }

  async bajar() {
    const quedo = await this.vaciarTodo();
    const r = await this.be.taller.abrir(this.obra.id);
    if (r.error) { this.error(r.error); return; }
    const faltan = await bajarLibro({ obra: r.obra, capitulos: r.capitulos, piezas: r.piezas, conArchivos: this.m('[data-tal-con-archivos]').checked, bajar: (x) => this.be.taller.bajar(x) });
    if (!quedo) this.mesa.vivos.filter((v) => v.guardado.sucio).forEach((v) => this.bajarCapitulo(v));
    if (faltan) this.error('copiaIncompleta');
  }

  async guardarVersion() {
    await this.vaciarTodo();
    if (!(await this.copiaSegura('manual'))) return;
    this.decir(this.tx.versionHecha);
    this.pintarVersiones();
  }

  async pintarVersiones() {
    const r = await this.be.taller.versiones(this.obra.id);
    if (r.error) return;
    const ul = this.m('[data-tal-versiones]');
    ul.replaceChildren(...r.filas.map((v) => {
      const li = document.createElement('li');
      const s = document.createElement('span');
      const nombre = `${this.ctx.fecha(v.creado)} · ${(this.tx.motivos || {})[v.motivo] || v.motivo}`;
      s.textContent = nombre;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tal-btn';
      b.textContent = this.tx.restaurar;
      b.setAttribute('aria-label', `${this.tx.restaurar}: ${nombre}`);
      b.addEventListener('click', () => this.restaurar(v.id, b));
      b.addEventListener('blur', () => this.desarmar(b));
      li.append(s, b);
      return li;
    }));
  }

  desarmar(b) {
    clearTimeout(this.armado);
    if (b.dataset.armado !== '1') return;
    b.dataset.armado = '';
    b.textContent = this.tx.restaurar;
  }

  async restaurar(id, b) {
    if (b.dataset.armado !== '1') {
      b.dataset.armado = '1';
      b.textContent = this.tx.confirmarRestaurar;
      this.decir(this.tx.confirmarRestaurar);
      this.armado = setTimeout(() => this.desarmar(b), ARMADO_MS);
      return;
    }
    const obra = this.obra.id;
    const quedo = await this.vaciarTodo();
    if (!quedo) this.mesa.vivos.filter((v) => v.guardado.sucio).forEach((v) => this.bajarCapitulo(v));
    const parados = this.mesa.vivos.map((v) => [v, v.guardado.parado, v.guardado.sucio]);
    this.mesa.vivos.forEach((v) => { v.guardado.soltar(); v.editor.setEditable(false, false); });
    this.m('[data-tal-cinta]').inert = true;
    const r = await this.be.taller.restaurar(id);
    if (r.error) {
      /* No se pudo: todo queda como estaba, con lo escrito otra vez pendiente de guardar */
      this.m('[data-tal-cinta]').inert = false;
      for (const [v, parado, sucio] of parados) {
        v.editor.setEditable(!enTelefono() && !parado, false);
        if (sucio) { v.guardado.parado = parado; v.guardado.marcar(); }
      }
      this.error(r.error === 'lleno' ? 'copiaGrande' : r.error);
      this.m('[data-tal-cinta]').inert = this.conflictos.length > 0;
      return;
    }
    this.m('[data-tal-cinta]').inert = false;
    this.cerrarObra();
    await this.abrirObra(obra);
    this.decir(this.tx.restaurado);
  }

  /* El panel lo llama antes de cerrar la sesion. El texto se toma antes de esperar: si el guardado tarda
     mas que la salida, el editor ya no estaria. */
  async antesDeSalir() {
    if (!this.mesa) return;
    this.mesa.confirmarEdicion();
    const titulo = this.obra.titulo, fotos = this.mesa.vivos.map((v) => [v, v.doc, v.papel]);
    await this.vaciarTodo();
    for (const [v, doc, papel] of fotos) if (v.guardado.sucio) this.entregarCapitulo(titulo, v, doc, papel);
  }

  bajarCapitulo(v) { this.entregarCapitulo(this.obra.titulo, v, v.doc, v.papel); }

  /* La copia de un capitulo lleva tambien su nombre puesto a mano y si sale en el contenido */
  entregarCapitulo(titulo, v, doc, papel) {
    const c = v.cap, extra = propiosAGuardar(v.propios());
    entregar(JSON.stringify({ formato: 'taller-capitulo', titulo: c.titulo, contenido: { version: 2, ...(papel ? { papel } : {}), ...extra, doc } }), nombreDeArchivo(`${titulo} ${c.titulo}`));
  }

  /* `sesion` detiene un libro que se estaba abriendo: tras salir, no se pinta */
  olvidar() {
    this.sesion++;
    if (this.borrador) this.borrador.cerrarYa();
    if (this.obra) this.cerrarObra();
    clearTimeout(this.relojImagenes);
    this.imagenes.olvidar();
    this.lista.replaceChildren();
  }
}
