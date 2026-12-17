/* COMPARTIR UN LIBRO CON UN ENLACE PRIVADO (etapa A3a). La ventana «Compartir» del Taller.

   Dos cosas, en este orden:
     1. LA EDICION: el autor saca su PDF con «Hacer el PDF», lo guarda y lo sube aqui. Se revisa (RevisarPdf.js: paginas,
        proporcion, titulo, que no traiga la direccion del Taller impresa, que el contenido salte a donde dice), se pinta
        cada pagina a 1600 px en WebP (y la de 900 sale de reducir esa), se sube todo a `taller/<libro>/ediciones/<id>/` y, AL FINAL, se escribe la fila:
        una edicion a medias no existe. De cada libro quedan las 5 ultimas.
     2. EL ENLACE FIJO del libro (etapa E, supabase/022_enlace_fijo.sql): UNO por libro, un secreto de 32 bytes al azar
        (crypto.getRandomValues) en una direccion https://<sitio>/<idioma>/vista/#k=<secreto>, que siempre abre la ULTIMA
        edicion subida. Dura «hasta que lo quites» (o 7, 30, 90 dias). «Cambiar el enlace» (dos pasos) apaga el de ahora y
        crea otro en el mismo paso; «Apagar» (dos pasos) lo quita. La base guarda su huella (SHA-256) y, aparte, el secreto,
        que solo lee el admin con el codigo de su app: asi «Copiar», «Compartir» y «Abrir en…» sirven cualquier dia.
        Los enlaces de antes (uno por edicion, 013) siguen en la lista de su edicion, abren hasta que venzan y se pueden apagar.

   El secreto se pide a la base SOLO al abrir esta ventana y vive en una variable de esta pagina (nunca en el almacen del
   navegador) hasta que se cierra la ventana.
   Todo texto de la pagina se escribe con textContent. Lo que sube y baja pasa por be.taller (real.js / demo.js). */
import { crearToken, direccion, estadoDe, huella, idiomaDelEnlace, leerToken, venceDelFijo, DURA_FIJO, DURA_FIJO_POR_DEFECTO, EDICIONES_MAX } from '../../../../contenido/taller/Enlaces.js';
import { IDIOMAS_ACTIVOS } from '../../../../../i18n/activos.js';
import { conDestino, destinoDeHoja, parametrosDe, leerDestino } from '../../../../lector/destino.js';
import { datosParaCompartir, enlacesParaCompartir, textoParaCompartir } from '../../../../lector/compartir.js';
import { hojasDeEdicion, foliosDeEdicion, foliosDeHojas, hojasSeguras, ponerApertura, ponerLomo, ponerRecursos, ponerTapas } from '../../../../contenido/taller/PaginasEdicion.js';
import { numeracion } from '../../../../lector/pliegos.js';
import { edicionDeMesa } from '../../../../contenido/taller/Numeracion.js';
import { lomoDeEdicion } from './LomoSubido.js';
import { notasDelPdf, revisarPdf } from '../../../../contenido/taller/RevisarPdf.js';
import { revisarArchivo } from '../../../archivos.js';
import { mirar, pintar } from './LeerEdicion.js';
import { PublicarRecursos } from './PublicarRecursos.js';
import { limpiarFicha } from '../../../../lector/ficha.js';
import { ElegirTipo } from '../ElegirTipo.js';
import { tipoDeEdicion } from '../../../../contenido/taller/Recursos.js';
import { actualizarRecursos, datosDeRecursos, resumenDeActualizar, textoDeActualizar } from '../../../../contenido/taller/ActualizarRecursos.js';

const poner = (t, datos) => Object.entries(datos || {}).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t || '');
const SUBIDAS_A_LA_VEZ = 4;
const ANCHOS = [900, 1600];
const AZAR_ID = () => crypto.randomUUID();
const pad = (n) => String(n).padStart(3, '0');

export const rutasDeEdicion = (obraId, id, paginas) => {
  const base = `taller/${obraId}/ediciones/${id}/`;
  const rutas = [`${base}original.pdf`];
  for (let n = 1; n <= paginas; n++) for (const w of ANCHOS) rutas.push(`${base}p${pad(n)}-${w}.webp`);
  return rutas;
};

export class Publicar {
  /* `contexto()` → { obraId, titulo, idioma, ratioLibro, numeros, paginasMesa, notas?, tapas?, lomo?, ficha? } (guardado y medido al momento;
     `apertura`: { tapaMs } (los ms que se ve la portada), o nada; `tapas`: [delante, detras], los colores que eligio el autor para las tapas, o nada; `lomo`: taller/LomoSubido.js → contextoDeLomo);
     `obraId()` el id del libro abierto (barato: para repintar la lista sin guardar ni medir); `be()` el backend de ahora; `lang` el idioma de la pagina para la direccion */
  constructor(dialogo, { tx, be, contexto, obraId, textoDe, fecha, lang }) {
    Object.assign(this, { dialogo, tx, be, contexto, obraId, textoDe, fecha, lang });
    const q = (s) => dialogo.querySelector(s);
    this.q = q;
    this.actual = q('[data-cp-actual]');
    /* «¿Como es tu libro?» (E3): revista o tapa dura. Sale marcado como la ultima edicion mientras nadie lo toque en esta ventana */
    this.tipo = new ElegirTipo(q('[data-elegir-tipo="cp"]'));
    this.tipoTocado = false;
    this.tipo.alCambiar(() => { this.tipoTocado = true; });
    this.archivo = q('[data-cp-archivo]');
    this.subir = q('[data-cp-subir]');
    this.parar = q('[data-cp-parar]');
    this.estado = q('[data-cp-estado]');
    this.avance = q('[data-cp-avance]');
    this.titulo = q('[data-cp-enlaces-titulo]');
    this.fallas = q('[data-cp-fallas]');
    this.lista = q('[data-cp-lista]');
    this.dias = q('[data-cp-dias]');
    this.crear = q('[data-cp-crear]');
    /* «Actualizar también Recursos» (R2): la casilla (solo si el libro ya está en Recursos) y «Reintentar» (solo si Recursos falló) */
    this.rcCaja = q('[data-cp-rc-caja]');
    this.rcCasilla = q('[data-cp-rc-casilla]');
    this.rcReintentar = q('[data-cp-rc-reintentar]');
    this.pendienteRc = null;      // lo que «Reintentar» vuelve a mandar a Recursos: la MISMA edicion ya subida
    /* El enlace fijo (022): su estado y «Apagar» */
    this.fijoEstado = q('[data-cp-fijo]');
    this.quitarFijo = q('[data-cp-fijo-quitar]');
    this.fijo = null;             // { id, creado, vence, revocado, vistas, ultimaVista } del enlace fijo vivo, o null
    this.secreto = '';            // su secreto: solo en memoria y solo con la ventana abierta
    this.secretoDe = '';          // de que enlace es ese secreto (si el enlace cambia, se pide otra vez)
    this.fijoDesconocido = false; // no se pudo leer si hay enlace fijo: no se ofrece «Crear» hasta poder leerlo
    this.turnoPintar = 0;         // cada pintar() lleva su turno: uno viejo que llega tarde no pisa al nuevo
    this.nuevo = q('[data-cp-nuevo]');
    this.direccion = q('[data-cp-direccion]');
    this.copiar = q('[data-cp-copiar]');
    this.dicho = q('[data-cp-dicho]');
    this.cerrarBoton = q('[data-cp-cerrar]');
    /* «Abrir en…» y «Compartir» (S2–S3): pueden faltar si la ventana es de antes; todo lo que los usa lo mira */
    this.abrirEn = q('[data-cp-abrir]');
    this.compartirBoton = q('[data-cp-compartir]');
    this.menu = q('[data-cp-menu]');
    this.base = '';               // la direccion del enlace nuevo, sin pagina (vive solo mientras se ve)
    this.opciones = [];           // las de «Abrir en…»: { valor, texto, destino, rotulo }
    /* La segunda mitad de la ventana: publicar la ultima edicion en Recursos (PublicarRecursos.js) */
    this.recursos = new PublicarRecursos(q('[data-rc]'), { tx, be, obraId, textoDe, fecha, lang });
    this.ocupado = false;
    this.turno = 0;
    this.vida = 0;
    this.ultima = null;
    for (const d of DURA_FIJO) {
      const o = document.createElement('option');
      o.value = String(d);
      o.textContent = d ? poner(tx.cpDias, { n: d }) : tx.cpHastaQueLoQuites || 'Hasta que lo quites';
      if (d === DURA_FIJO_POR_DEFECTO) o.selected = true;
      this.dias.append(o);
    }
    this.subir.addEventListener('click', () => { if (this.ocupado) this.espera(); else this.archivo.click(); });
    this.archivo.addEventListener('change', () => {
      const f = this.archivo.files && this.archivo.files[0];
      this.archivo.value = '';
      if (f) this.leer(f);
    });
    if (this.rcReintentar) this.rcReintentar.addEventListener('click', () => this.reintentarRecursos());
    this.parar.addEventListener('click', () => { this.turno++; this.avance.textContent = ''; this.estado.textContent = this.tx.cpParando; });
    /* «Crear enlace»; si ya hay uno, «Cambiar el enlace» en dos pasos (el de ahora deja de abrir) */
    this.crearArmado = false;
    this.crear.addEventListener('click', () => {
      if (this.ocupado) { this.espera(); return; }
      if (this.fijo && !this.crearArmado) { this.crearArmado = true; this.crear.dataset.armado = '1'; this.crear.textContent = tx.cpCambiarSeguro; return; }
      this.desarmarCrear();
      this.nuevoEnlace();
    });
    this.crear.addEventListener('blur', () => this.desarmarCrear());
    if (this.quitarFijo) {
      let armado = false;
      const desarmar = () => { armado = false; this.quitarFijo.dataset.armado = ''; this.quitarFijo.textContent = tx.cpApagar; };
      this.quitarFijo.addEventListener('click', () => {
        if (this.ocupado) { this.espera(); return; }
        if (!armado) { armado = true; this.quitarFijo.dataset.armado = '1'; this.quitarFijo.textContent = tx.cpApagarSeguro; return; }
        desarmar();
        this.apagarFijo();
      });
      this.quitarFijo.addEventListener('blur', desarmar);
    }
    this.copiar.addEventListener('click', () => this.copiarEnlace());
    if (this.abrirEn) this.abrirEn.addEventListener('change', () => this.ponerDestino());
    if (this.compartirBoton) this.compartirBoton.addEventListener('click', () => this.compartir());
    if (this.menu) {
      this.menu.addEventListener('click', (e) => {
        const op = e.target.closest('[data-cp-op]');
        if (!op) return;
        if (op.dataset.cpOp === 'copiar') this.copiarEnlace();
        this.menu.hidden = true;
      });
    }
    this.direccion.addEventListener('focus', () => this.direccion.select());
    this.cerrarBoton.addEventListener('click', () => this.cerrar());
    /* Mientras sube no se cierra con Escape: se para con «Parar» y se limpia lo subido */
    dialogo.addEventListener('cancel', (e) => { if (this.ocupado) e.preventDefault(); });
    dialogo.addEventListener('close', () => this.olvidarSecreto());
  }

  /* Al salir del libro o de la sesion: se cierra, se para lo que corria y no queda ningun secreto a la vista */
  cerrarYa() {
    this.vida++;
    this.turno++;
    this.olvidarSecreto();
    this.olvidarRecursos();
    this.recursos.cerrarYa();
    if (this.dialogo.open) this.dialogo.close();
  }

  cerrar() { if (!this.ocupado && this.dialogo.open) this.dialogo.close(); }

  /* «Reintentar» y la casilla no se llevan de un libro a otro ni de una sesion a otra */
  olvidarRecursos() {
    this.pendienteRc = null;
    if (this.rcReintentar) this.rcReintentar.hidden = true;
    if (this.rcCaja) { this.rcCaja.hidden = true; if (this.rcCasilla) this.rcCasilla.checked = true; }
  }

  /* Un toque mientras algo corre: se dice, en vez de no hacer nada */
  espera() { this.estado.textContent = this.tx.cpEspera || 'Espera un momento…'; }

  olvidarSecreto() {
    this.direccion.value = '';
    this.base = '';
    this.opciones = [];
    this.secreto = '';
    this.secretoDe = '';
    if (this.abrirEn) this.abrirEn.replaceChildren();
    if (this.menu) {
      this.menu.hidden = true;
      /* los enlaces del menu de repuesto llevaban la direccion con el secreto */
      for (const a of this.menu.querySelectorAll('a[data-cp-op]')) a.href = '#';
    }
    this.nuevo.hidden = true;
    this.dicho.textContent = '';
  }

  /* «ABRIR EN…» (lector/destino.js): solo mientras se ve el enlace nuevo (el Taller no guarda el secreto: despues no hay con
     que armarlo). Las opciones salen de la mesa (Taller.contextoDeCompartir → hojasMesa, actual): «Esta página» (la que se
     mira en la mesa), el libro entero (la portada), cada capitulo o dia por su nombre, y cada pagina por su numero (o el nombre
     de su tapa). La direccion lleva «&p=12» (o «&c=cap-5» si el comienzo del capitulo no tiene numero). */
  llenarAbrirEn(c, hojasEd = null) {
    if (!this.abrirEn) return;
    const tx = this.tx, n = this.ultima && Number.isInteger(this.ultima.paginas) ? this.ultima.paginas : 0;
    const mesa = Array.isArray(c && c.hojasMesa) ? c.hojasMesa : [];
    /* El enlace abre la ULTIMA EDICION SUBIDA, no la mesa de ahora: los numeros, capitulos y anclas salen de sus hojas. Una
       edicion de antes (sin capitulos guardados) usa la mesa solo si tiene las mismas hojas; si no, solo el libro entero. */
    let hs = null;
    if (Array.isArray(hojasEd) && n > 0 && hojasEd.length === n) hs = hojasSeguras(hojasEd, n);
    else if (n > 0 && mesa.length === n) hs = mesa.map((h) => ({ ...(h.folio > 0 ? { folio: h.folio } : { sinFolio: true }), cap: h.cap || '', ancla: h.ancla || '' }));
    const num = hs ? numeracion(n, { folios: foliosDeHojas(hs) }) : null;
    const nombreTapa = { 'respaldo-portada': tx.cpRespaldoPortada || 'Respaldo de portada', 'respaldo-contraportada': tx.cpRespaldoContra || 'Respaldo de contraportada', contraportada: tx.cpContraportada || 'Contraportada' };
    const nombreDe = (d) => (typeof d.p === 'number' ? poner(tx.cpPagN || 'Pág. {n}', { n: d.p }) : nombreTapa[d.p] || '');
    const lista = [], vistos = new Set();
    const agregar = (o) => { if (!vistos.has(o.valor)) { vistos.add(o.valor); lista.push(o); } };
    agregar({ valor: 'todo', texto: tx.cpLibroEntero || 'El libro entero (portada)', destino: null, rotulo: '' });
    if (hs) {
      /* «Esta página» (la que se mira en la mesa): solo si la mesa tiene las mismas hojas que la edicion */
      const actual = (Number(c && c.actual) || 0) - 1;
      const aqui = mesa.length === n && actual >= 0 && actual < n ? destinoDeHoja(actual, num, n) : null;
      if (aqui && aqui.p !== 'portada') lista.unshift({ valor: 'aqui', texto: poner(tx.cpEstaPagina || 'Esta página ({n})', { n: nombreDe(aqui) }), destino: aqui, rotulo: '' });
      /* Los capitulos o dias, por su nombre: van a su primera hoja (por su numero; sin el, por su ancla) */
      hs.forEach((h, k) => {
        if (!h.ancla || !h.cap) return;
        const d = destinoDeHoja(k, num, n);
        const destino = d && typeof d.p === 'number' ? d : leerDestino(`c=${h.ancla}`);
        if (destino) agregar({ valor: `cap:${k}`, texto: h.cap, destino, rotulo: h.cap, grupo: 'cap' });
      });
      /* Cada pagina, por su numero o por el nombre de su tapa */
      for (let k = 0; k < n; k++) {
        const d = destinoDeHoja(k, num, n);
        if (d && d.p !== 'portada') agregar({ valor: parametrosDe(d), texto: nombreDe(d), destino: d, rotulo: '', grupo: 'pag' });
      }
    }
    this.opciones = lista;
    const op = (o) => { const e = document.createElement('option'); e.value = o.valor; e.textContent = o.texto; return e; };
    const grupo = (k, etiqueta) => { const g = document.createElement('optgroup'); g.label = etiqueta; g.append(...lista.filter((o) => o.grupo === k).map(op)); return g.children.length ? [g] : []; };
    this.abrirEn.replaceChildren(...lista.filter((o) => !o.grupo).map(op), ...grupo('cap', tx.cpCapitulos || 'Capítulos o días'), ...grupo('pag', tx.cpPaginas || 'Páginas'));
    /* Al repintar (otra subida, la ventana de nuevo) se queda lo que ya estaba elegido, si sigue existiendo */
    const antes = this.abrirEn.dataset.elegido || '';
    this.abrirEn.value = lista.some((o) => o.valor === antes) ? antes : lista[0] ? lista[0].valor : '';
    /* Sin hojas con que elegir: se dice por que solo queda el libro entero */
    this.sinPaginas = !hs;
  }

  /* La opcion elegida: { url, texto } (el mensaje «Título · Día 5», compartir.js) */
  elegido() {
    const o = this.opciones.find((x) => this.abrirEn && x.valor === this.abrirEn.value) || null;
    const destino = o ? o.destino : null;
    return {
      url: conDestino(this.base, destino, 'ancla') || this.base,
      texto: textoParaCompartir({ titulo: this.tituloLibro, rotulo: o ? o.rotulo : '', pagina: destino ? destino.p : null, idioma: this.idiomaLibro })
    };
  }

  ponerDestino() {
    if (!this.base) return;
    if (this.abrirEn) this.abrirEn.dataset.elegido = this.abrirEn.value;
    this.direccion.value = this.elegido().url;
    if (this.menu) this.menu.hidden = true;
    this.dicho.textContent = '';
  }

  /* «COMPARTIR»: la hoja del aparato con el mensaje y el enlace; donde no la hay (o falla), el menu de repuesto (WhatsApp,
     correo, copiar). Se pide en el mismo toque: nada se espera antes de navigator.share. */
  compartir() {
    if (!this.base) return;
    const e = this.elegido(), datos = datosParaCompartir(e.texto, e.url);
    const repuesto = () => this.menuDeRepuesto(e);
    let puede = !!datos && typeof navigator.share === 'function';
    if (puede && typeof navigator.canShare === 'function') { try { puede = navigator.canShare(datos) !== false; } catch (err) { puede = false; } }
    if (!puede) { repuesto(); return; }
    let pedido;
    try { pedido = navigator.share(datos); } catch (err) { repuesto(); return; }
    Promise.resolve(pedido).catch((err) => { if (!err || err.name !== 'AbortError') repuesto(); });
  }

  menuDeRepuesto(e) {
    const ligas = enlacesParaCompartir(e.texto, e.url);
    if (!this.menu || !ligas) { this.copiarEnlace(); return; }
    for (const a of this.menu.querySelectorAll('a[data-cp-op]')) a.href = ligas[a.dataset.cpOp] || '#';
    this.menu.hidden = false;
    const primera = this.menu.querySelector('[data-cp-op]');
    if (primera) primera.focus();
  }

  async abrir() {
    const be = this.be();
    if (!be || !be.taller || this.dialogo.open) return;
    this.fallas.replaceChildren();
    this.estado.textContent = '';
    this.tipoTocado = false;
    this.olvidarSecreto();
    this.olvidarRecursos();
    this.dialogo.showModal();
    this.subir.focus();
    await this.pintar();
  }

  /* ---- La lista: ediciones, y de cada una sus enlaces ---- */
  async pintar(enfocar = false) {
    const be = this.be(), vida = this.vida, obraId = this.obraId(), turno = ++this.turnoPintar;
    /* sigue: la ventana es la misma y no empezo otro pintar() despues de este */
    const sigue = () => vida === this.vida && turno === this.turnoPintar;
    if (!be || !obraId) { this.estado.textContent = this.tx.cpNoLibro; return; }
    this.lista.setAttribute('aria-busy', 'true');
    try {
      const r = await be.taller.ediciones(obraId);
      if (!sigue()) return;
      if (r.error) { this.estado.textContent = this.textoDe(r.error); return; }
      const filas = r.filas;
      const [enlaces, fijo] = await Promise.all([
        Promise.all(filas.map((e) => be.taller.enlaces(e.id))),
        typeof be.taller.enlaceFijo === 'function' ? be.taller.enlaceFijo(obraId) : null
      ]);
      if (!sigue()) return;
      this.ultima = filas[0] || null;
      if (!this.tipoTocado && !this.ocupado) this.tipo.poner(tipoDeEdicion(filas[0] ? filas[0].blando : true));
      /* Sin poder leer el enlace fijo no se sabe si hay uno: «Crear» queda apagado (crear otro apagaria el que hubiera) */
      this.fijoDesconocido = !fijo || !fijo.ok;
      this.fijo = fijo && fijo.ok ? fijo.fila : null;
      this.actual.textContent = filas[0] ? poner(this.tx.cpActual, { fecha: this.fecha(filas[0].creado), n: filas[0].paginas }) : this.tx.cpNinguna;
      this.crear.disabled = !filas[0] || this.ocupado || this.fijoDesconocido;
      this.lista.replaceChildren(...filas.map((e, i) => this.edicion(e, enlaces[i].ok ? enlaces[i].filas : null, i === 0, obraId, filas.length)));
      await this.pintarFijo(sigue);
      if (!sigue()) return;
      await this.recursos.pintar(filas[0] || null);
      if (!sigue()) return;
      await this.leerRecursos(filas[0] || null, sigue);
      if (!sigue()) return;
      if (enfocar && !this.ocupado) this.titulo.focus();
    } finally { if (!this.ocupado) this.lista.removeAttribute('aria-busy'); }
  }

  /* La casilla «Actualizar también Recursos»: solo con el libro ya en Recursos. Marcada de fábrica cuando aparece; si ya estaba a la
     vista, se queda como el autor la dejó. */
  async leerRecursos(ed, sigue) {
    if (!this.rcCaja) return;
    const d = await datosDeRecursos({ be: this.be(), obraId: this.obraId(), lang: (ed && ed.idioma) || 'es', tituloEdicion: ed ? ed.titulo : '' });
    if (!sigue()) return;
    if (d.casilla && this.rcCaja.hidden && this.rcCasilla) this.rcCasilla.checked = true;
    this.rcCaja.hidden = !d.casilla;
  }

  /* Pone al día Recursos con una edicion YA subida y dice que paso. Si falla por algo pasajero, se ofrece «Reintentar», que
     manda SOLO Recursos con esa misma edicion (nunca vuelve a subir el PDF). → la frase para `estado`, o '' si se cerró el libro. */
  async ponerAlDiaRecursos(pedido) {
    const vida = this.vida;
    this.pendienteRc = null;
    if (this.rcReintentar) this.rcReintentar.hidden = true;
    this.estado.textContent = this.tx.cpRecursosActualizando;
    let r;
    try { r = await actualizarRecursos({ be: this.be(), ...pedido }); } catch (e) { r = { error: 'generico' }; }
    if (vida !== this.vida) return '';
    const res = resumenDeActualizar(r);
    if (res.ok) this.recursos.recien = true;
    else if (res.reintentar && this.rcReintentar) { this.pendienteRc = pedido; this.rcReintentar.hidden = false; }
    return textoDeActualizar(res, r, this.tx, (k) => this.textoDe(k));
  }

  async reintentarRecursos() {
    if (this.ocupado) { this.espera(); return; }
    const pedido = this.pendienteRc, vida = this.vida;
    if (!pedido) return;
    this.ocuparEnlace(true);
    let texto = '';
    /* Siempre se suelta, aunque el libro se haya cerrado entre medias: si no, el dialogo quedaria «ocupado» para siempre */
    try { texto = await this.ponerAlDiaRecursos(pedido); } finally { this.ocuparEnlace(false); }
    if (vida !== this.vida) return;
    this.estado.textContent = texto;
    await this.pintar();
  }

  edicion(e, enlaces, esLaUltima, obraId, total = 1) {
    const li = document.createElement('li');
    li.className = 'tal-comp__edicion';
    const cab = document.createElement('div');
    cab.className = 'tal-comp__cab';
    const t = document.createElement('span');
    /* La nueva es la que abre el enlace fijo (si hay uno abierto) */
    const delFijo = esLaUltima && this.fijo && estadoDe(this.fijo) === 'activo';
    t.textContent = poner(this.tx.cpEdicionDe, { fecha: this.fecha(e.creado), n: e.paginas }) + (esLaUltima ? ` · ${delFijo ? this.tx.cpLaDelEnlace : this.tx.cpLaUltima}` : '');
    const activos = enlaces ? enlaces.filter((l) => estadoDe(l) === 'activo').length : 0;
    /* La que abre el enlace fijo: se dice que pasa con el enlace (muestra la anterior, o no abre hasta otra subida) */
    const seguro = delFijo ? (total > 1 ? this.tx.cpQuitarUltimaFijo : this.tx.cpQuitarUnicaFijo)
      : activos ? poner(activos === 1 ? this.tx.cpQuitarSeguro1 : this.tx.cpQuitarSeguroN, { n: activos }) : this.tx.cpQuitarSeguro;
    const quitar = this.boton(this.tx.cpQuitarEdicion, seguro, () => this.quitarEdicion(e, obraId));
    /* La ficha (016) es lo unico que cambia de una edicion ya hecha: se pone la de ahora, sin subir otro PDF */
    const ficha = this.boton(this.tx.cpFicha, this.tx.cpFichaSeguro, () => this.ponerFicha(e));
    ficha.title = this.tx.cpFichaAyuda;
    ficha.classList.add('tal-ficha__actualizar');
    cab.append(t, ficha, quitar);
    const ul = document.createElement('ul');
    ul.className = 'tal-comp__enlaces';
    ul.setAttribute('role', 'list');
    if (!enlaces) {
      const x = document.createElement('li');
      x.textContent = this.tx.cpNoLeo;
      ul.append(x);
    } else for (const l of enlaces) ul.append(this.enlace(l));
    li.append(cab, ul);
    return li;
  }

  enlace(l) {
    const li = document.createElement('li');
    li.className = 'tal-comp__enlace';
    const estado = estadoDe(l);
    li.dataset.estado = estado;
    const nombre = document.createElement('strong');
    nombre.textContent = l.nombre || this.tx.cpSinNombre;
    const det = document.createElement('span');
    const hasta = estado === 'activo' ? poner(this.tx.cpAbreHasta, { fecha: this.fecha(l.vence) })
      : estado === 'apagado' ? this.tx.cpApagado : poner(this.tx.cpVencio, { fecha: this.fecha(l.vence) });
    const vistas = l.vistas === 1 ? this.tx.cpUnaVista : poner(this.tx.cpVistas, { n: l.vistas || 0 });
    det.textContent = [hasta, vistas, l.ultimaVista ? poner(this.tx.cpUltima, { fecha: this.fecha(l.ultimaVista) }) : ''].filter(Boolean).join(' · ');
    li.append(nombre, det);
    if (estado === 'activo') li.append(this.boton(this.tx.cpApagar, this.tx.cpApagarSeguro, () => this.apagar(l)));
    return li;
  }

  /* Un boton de dos pasos: el primero pide confirmar con el mismo boton, y se desarma si se va el foco */
  boton(texto, seguro, accion) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tal-btn';
    b.textContent = texto;
    let armado = false;
    const desarmar = () => { armado = false; b.dataset.armado = ''; b.textContent = texto; };
    b.addEventListener('click', () => {
      if (!armado) { armado = true; b.dataset.armado = '1'; b.textContent = seguro; return; }
      desarmar();
      accion();
    });
    b.addEventListener('blur', desarmar);
    return b;
  }

  /* ---- La ficha de una edicion: la de ahora (guardada antes, por contexto()) ---- */
  async ponerFicha(e) {
    const be = this.be(), vida = this.vida;
    const c = await this.contexto();
    if (vida !== this.vida) return;
    if (!c) { this.estado.textContent = this.tx.cpNoLibro; return; }
    const r = await be.taller.actualizarFichaEdicion(e.id, limpiarFicha(c.ficha));
    if (vida !== this.vida) return;
    this.estado.textContent = r.error ? this.textoDe(r.error) : this.tx.cpFichaLista;
  }

  /* ---- Apagar, quitar ---- */
  async apagar(l) {
    const be = this.be();
    const r = await be.taller.apagarEnlace(l.id);
    if (r.error) { this.estado.textContent = this.textoDe(r.error); return; }
    this.estado.textContent = this.tx.cpYaApagado;
    await this.pintar(true);
  }

  /* Borra los archivos de una edicion y dice cuantos no se pudieron quitar (solo ocupan espacio) */
  async quitarArchivos(obraId, id, paginas) {
    const b = await this.be().taller.borrarArchivos(obraId, rutasDeEdicion(obraId, id, paginas));
    return b && b.ok ? Number(b.faltan) || 0 : paginas * 2 + 1;
  }

  async quitarEdicion(e, obraId) {
    const be = this.be();
    if (this.ocupado) { this.espera(); return; }
    /* Desde 022 la base no deja borrar suelta una edicion con enlaces ABIERTOS: el boton ya dijo que se van, asi que se
       quita con taller_quitar_edicion, que los apaga y la borra en un solo paso (los apagados se van con ella) */
    const r = typeof be.taller.quitarEdicion === 'function' ? await be.taller.quitarEdicion(e.id) : await be.taller.borrarEdicion(e.id);
    if (r.error) { this.estado.textContent = this.textoDe(r.error); return; }
    const faltan = await this.quitarArchivos(obraId, e.id, e.paginas);
    const rec = await be.taller.libroDe(obraId);
    const queda = rec.ok && rec.libroId ? ` ${this.tx.cpRecursosQuedo}` : '';
    this.estado.textContent = (faltan ? poner(this.tx.cpSueltos, { n: faltan }) : this.tx.cpEdicionQuitada) + queda;
    await this.pintar(true);
  }

  /* ---- El enlace fijo (022) ---- */
  desarmarCrear() {
    this.crearArmado = false;
    this.crear.dataset.armado = '';
    this.crear.textContent = this.fijo ? this.tx.cpCambiarFijo : this.tx.cpCrearFijo;
    /* Con el enlace ya hecho, lo principal es copiarlo o compartirlo: «Cambiar» pasa a ser un boton de segunda */
    this.crear.classList.toggle('tal-btn--fuerte', !this.fijo);
  }

  /* Lo que se ve del enlace fijo: su estado, el boton «Crear» o «Cambiar», «Apagar», y —si abre— su direccion con «Abrir en…»,
     «Copiar» y «Compartir». El secreto se pide aqui, con la ventana abierta, y se queda en memoria hasta que se cierra.
     `sigue()`: este pintar() sigue siendo el de ahora. */
  async pintarFijo(sigue) {
    const tx = this.tx, f = this.fijo, estado = f ? estadoDe(f) : '';
    if (!this.crearArmado) this.desarmarCrear();
    if (this.fijoDesconocido) {
      if (this.quitarFijo) this.quitarFijo.hidden = true;
      if (this.fijoEstado) this.fijoEstado.textContent = tx.cpFijoNoReviso;
      this.olvidarSecreto();
      return;
    }
    if (this.quitarFijo) this.quitarFijo.hidden = !f;
    if (this.fijoEstado) {
      const vistas = f ? (f.vistas === 1 ? tx.cpUnaVista : poner(tx.cpVistas, { n: f.vistas || 0 })) : '';
      const hasta = !f ? '' : estado === 'activo' ? (f.vence ? poner(tx.cpAbreHasta, { fecha: this.fecha(f.vence) }) : tx.cpAbreSiempre) : poner(tx.cpVencio, { fecha: this.fecha(f.vence) });
      /* Abierto pero sin ninguna edicion subida: no abre nada hasta la proxima subida */
      const sinLibro = f && estado === 'activo' && !this.ultima ? tx.cpFijoSinEdicion : '';
      this.fijoEstado.textContent = !f ? tx.cpFijoNinguno : [hasta, vistas, f.ultimaVista ? poner(tx.cpUltima, { fecha: this.fecha(f.ultimaVista) }) : '', sinLibro].filter(Boolean).join(' · ');
    }
    if (estado !== 'activo' || !this.dialogo.open || !this.ultima) { this.olvidarSecreto(); return; }
    const be = this.be();
    /* El secreto guardado en memoria es de ESTE enlace; si el enlace cambio (otra pestaña), se pide otra vez */
    if (this.secretoDe !== f.id) { this.secreto = ''; this.secretoDe = ''; }
    let falla = '';
    if (!this.secreto) {
      const s = typeof be.taller.secretoFijo === 'function' ? await be.taller.secretoFijo(f.id) : null;
      if (!sigue() || !this.dialogo.open) return;
      if (s && s.ok && leerToken(s.secreto)) { this.secreto = s.secreto; this.secretoDe = f.id; }
      /* sin red: intentar otra vez; no esta: cambiarlo; otra cosa (sin el codigo de la app…): su texto de siempre */
      else falla = !s || s.error === 'noExiste' ? tx.cpFijoSinSecreto : s.error === 'red' ? tx.cpFijoSinRed : this.textoDe(s.error);
    }
    if (!this.secreto) {
      /* Abre, pero el Taller no tiene su secreto: sin red se puede intentar otra vez; si no esta, se puede cambiar */
      this.nuevo.hidden = true;
      if (this.fijoEstado) this.fijoEstado.textContent += ` · ${falla}`;
      return;
    }
    await this.mostrarEnlace(this.secreto, sigue);
  }

  /* La direccion del enlace con «Abrir en…»: las paginas y capitulos de la ULTIMA edicion subida (la que abre el enlace) y,
     si la mesa tiene sus mismas hojas, «Esta página» (la que se mira). */
  async mostrarEnlace(token, sigue) {
    const be = this.be();
    if (!this.ultima) return;
    this.base = direccion(window.location.origin, idiomaDelEnlace(this.ultima.idioma, this.lang, IDIOMAS_ACTIVOS), token);
    this.tituloLibro = this.ultima.titulo || '';
    this.idiomaLibro = this.ultima.idioma;
    this.direccion.value = this.base;
    this.nuevo.hidden = false;
    const ctx = this.abrirEn ? await this.contexto().catch(() => null) : null;
    const ed = this.abrirEn && typeof be.taller.hojasDeEdicion === 'function' ? await be.taller.hojasDeEdicion(this.ultima.id).catch(() => null) : null;
    if (!sigue() || !this.base) return;
    this.llenarAbrirEn(ctx, ed && ed.ok ? ed.hojas : null);
    this.ponerDestino();
    this.dicho.textContent = this.sinPaginas ? this.tx.cpAbrirEnSubir || 'Sube el PDF de nuevo para elegir una página.' : '';
  }

  /* Mientras se crea, cambia o apaga el enlace: nada mas se puede tocar (y un toque dice «Espera un momento…») */
  ocuparEnlace(si) {
    this.ocupado = si;
    this.crear.disabled = si || !this.ultima || this.fijoDesconocido;
    if (this.quitarFijo) this.quitarFijo.disabled = si;
    this.subir.disabled = si;
  }

  /* Crear el enlace fijo, o CAMBIARLO (el boton ya pidio confirmar): apaga el de ahora y crea otro en el mismo paso */
  async nuevoEnlace() {
    const be = this.be(), obraId = this.obraId();
    if (this.ocupado) { this.espera(); return; }
    if (!be || !this.ultima || !obraId || this.fijoDesconocido) return;
    this.ocuparEnlace(true);
    const vida = this.vida, habia = !!this.fijo;
    try {
      const token = crearToken();
      const h = await huella(token);
      const r = await be.taller.crearEnlaceFijo({ obraId, hash: h.bytea, secreto: token, vence: venceDelFijo(this.dias.value) });
      if (vida !== this.vida) return;
      if (r.error) { this.estado.textContent = this.textoDe(r.error); return; }
      this.olvidarSecreto();
      this.secreto = token;
      this.secretoDe = r.id;
      this.estado.textContent = habia ? this.tx.cpFijoCambiado : this.tx.cpFijoCreado;
      this.ocuparEnlace(false);
      await this.pintar();
      if (vida !== this.vida || !this.base) return;
      this.direccion.focus();
      this.direccion.select();
    } finally {
      if (this.ocupado) this.ocuparEnlace(false);
    }
  }

  async apagarFijo() {
    const be = this.be(), f = this.fijo;
    if (this.ocupado) { this.espera(); return; }
    if (!be || !f) return;
    this.ocuparEnlace(true);
    let r;
    try { r = await be.taller.apagarEnlace(f.id); } finally { this.ocuparEnlace(false); }
    if (r.error) { this.estado.textContent = this.textoDe(r.error); return; }
    this.olvidarSecreto();
    this.estado.textContent = this.tx.cpYaApagado;
    await this.pintar(true);
  }

  async copiarEnlace() {
    const url = this.base ? this.elegido().url : this.direccion.value;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.dicho.textContent = this.tx.cpCopiado;
    } catch (e) {
      this.direccion.focus();
      this.direccion.select();
      this.dicho.textContent = this.tx.cpNoCopio;
    }
  }

  /* ---- Subir una edicion ---- */
  /* Lo que se dice al terminar de subir: con el enlace fijo abierto, la nueva pasa sola a el */
  avisoDeSubida() {
    return this.fijo && estadoDe(this.fijo) === 'activo' ? this.tx.cpListoFijo : this.tx.cpListo;
  }

  falla(clave, datos) {
    const li = document.createElement('li');
    li.textContent = poner(this.tx[clave] || this.textoDe('generico'), datos);
    this.fallas.append(li);
  }

  ocuparTodo(si) {
    this.ocupado = si;
    this.subir.disabled = si;
    this.tipo.bloquear(si, this.tx.cpTipoEspera);
    this.crear.disabled = si || !this.ultima || this.fijoDesconocido;
    if (this.quitarFijo) this.quitarFijo.disabled = si;
    this.cerrarBoton.disabled = si;
    this.parar.hidden = !si;
    if (si) this.lista.setAttribute('aria-busy', 'true'); else this.lista.removeAttribute('aria-busy');
  }

  /* El avance se ve en cada pagina, pero solo se ANUNCIA (region «status») en la primera, cada 10 y la ultima */
  progreso(texto, n, total) {
    this.avance.textContent = texto;
    if (n === 1 || n === total || n % 10 === 0) this.estado.textContent = texto;
  }

  async leer(archivo) {
    if (this.ocupado) return;
    const turno = ++this.turno, vida = this.vida;
    const be = this.be();
    this.fallas.replaceChildren();
    this.avance.textContent = '';
    this.estado.textContent = '';
    this.ocuparTodo(true);
    this.parar.focus();
    let leido = null, id = '', obraId = '';
    const subidas = [];
    let pendientes = [];
    const vigente = () => turno === this.turno && vida === this.vida;
    /* ¿Se pidió poner al día Recursos también? (la casilla solo está a la vista si el libro ya está en Recursos) */
    const aRecursos = !!(this.rcCaja && !this.rcCaja.hidden && this.rcCasilla && this.rcCasilla.checked);
    this.pendienteRc = null;
    if (this.rcReintentar) this.rcReintentar.hidden = true;
    try {
      const c = await this.contexto();
      if (!c) { this.estado.textContent = this.tx.cpNoLibro; return; }
      obraId = c.obraId;
      id = AZAR_ID();
      const carpeta = `taller/${obraId}/ediciones/${id}/`;
      /* ¿Es un PDF de verdad (sus primeros bytes), y no pasa del tope? */
      const mira = await revisarArchivo(`${carpeta}original.pdf`, archivo);
      if (mira.error) { id = ''; this.falla(mira.error === 'archivoTipo' ? 'edNoPdf' : mira.error === 'archivoGrande' ? 'edTope' : 'edArchivo'); return; }

      this.estado.textContent = this.tx.cpMirando;
      try {
        leido = await mirar(archivo, { sigue: vigente, alPagina: (n, t) => this.progreso(poner(this.tx.cpMirandoPagina, { n, total: t }), n, t) });
      } catch (e) { id = ''; this.falla('edNoAbre'); return; }
      if (!vigente()) { id = ''; this.estado.textContent = vida === this.vida ? this.tx.cpParado : ''; return; }
      const rev = revisarPdf({
        paginas: leido.paginas, ratioPdf: leido.ratio, ratioLibro: c.ratioLibro, titulo: c.titulo, tituloPdf: leido.titulo,
        textos: leido.textos, saltos: leido.saltos, numeros: c.numeros, paginasMesa: c.paginasMesa,
        /* Las definiciones y citas del libro contra las que trae el PDF (si el Taller sabe contarlas) */
        ...(Number.isInteger(c.notas) ? { notasLibro: c.notas, notasPdf: notasDelPdf(leido.datos) } : {})
      });
      if (rev.errores.length) {
        id = '';
        rev.errores.forEach((x) => this.falla(x.clave, x));
        this.estado.textContent = this.tx.cpNoSube;
        return;
      }
      /* Los numeros impresos de cada pagina (los folios): el lector los usa en «Pág.», la barra y «Volver» */
      /* Si el PDF tiene las mismas hojas que la mesa, la mesa manda: cada hoja lleva el numero que la mesa le cuenta, y las que
         no llevan ninguno (la portada y su respaldo, el respaldo de la contraportada, las de antes de la pagina 1) van marcadas
         para que el lector no les invente uno, aunque el PDF no traiga numeros que leer (escaneado, o «Sin número»). Si no,
         los numeros impresos, como siempre. */
      const mesa = edicionDeMesa(c.folios, leido.paginas);
      /* El capitulo o dia de cada hoja («Día 5») y el ancla del capitulo que empieza en ella: para el mensaje de compartir y
         «Abrir en…» (solo si el PDF tiene las mismas hojas que la mesa) */
      const capitulos = Array.isArray(c.hojasMesa) && c.hojasMesa.length === leido.paginas ? c.hojasMesa : null;
      const hojas = mesa ? hojasDeEdicion(leido.datos, leido.anchos, leido.altos, mesa.folios, mesa.sin, capitulos)
        : hojasDeEdicion(leido.datos, leido.anchos, leido.altos, foliosDeEdicion(leido.candidatos, leido.paginas));
      if (hojas.error) { id = ''; this.falla(hojas.error === 'grande' ? 'edGrande' : 'edLargo', { max: 300 }); return; }
      rev.avisos.forEach((x) => this.falla(x.clave, x));

      /* De cada libro quedan 5: si ya hay 5, sale la mas vieja SIN enlaces abiertos. Si todas los tienen, no se sube. */
      const previas = await be.taller.ediciones(obraId);
      if (previas.error) { id = ''; this.estado.textContent = this.textoDe(previas.error); return; }
      const sobran = previas.filas.length + 1 - EDICIONES_MAX;
      let aQuitar = [];
      if (sobran > 0) {
        const todos = await Promise.all(previas.filas.map((e) => be.taller.enlaces(e.id)));
        if (todos.some((x) => !x.ok)) { id = ''; this.falla('cpNoLeo'); return; }
        const libres = previas.filas.map((e, i) => ({ e, n: todos[i].filas.length, activos: todos[i].filas.filter((l) => estadoDe(l) === 'activo').length }))
          .filter((x) => !x.activos).reverse();
        if (libres.length < sobran) { id = ''; this.falla('cpTodasConEnlaces'); this.estado.textContent = this.tx.cpNoSube; return; }
        aQuitar = libres.slice(0, sobran);
      }

      /* El original primero; despues cada pagina a sus dos anchos. Se rinde a la primera que falla. */
      const guardar = async (ruta, blob, nombre) => {
        const r = await be.taller.subir(ruta, new File([blob], nombre, { type: blob.type || (ruta.endsWith('.pdf') ? 'application/pdf' : 'image/webp') }));
        if (r.error) throw Object.assign(new Error('subida'), { clave: r.error });
        subidas.push(ruta);
      };
      const esperar = async (limite) => { while (pendientes.length > limite) { await Promise.race(pendientes); pendientes = pendientes.filter((p) => !p.listo); } };
      const lanzar = (ruta, blob, nombre) => {
        const p = guardar(ruta, blob, nombre).then(() => { p.listo = true; }, (e) => { p.listo = true; throw e; });
        pendientes.push(p);
        /* un fallo se atiende aqui y se atiende de nuevo en Promise.all: que no quede «sin atender» */
        p.catch(() => {});
        return p;
      };
      this.estado.textContent = this.tx.cpGuardando;
      await guardar(`${carpeta}original.pdf`, archivo, 'original.pdf');
      /* La tapa de delante y la de detras: el color de su borde, por si el autor no eligio uno (como Recursos, tools/books.py) */
      const duro = this.tipo.valor === 'tapa-dura';
      const medidas = ['', ''];
      for (let n = 1; n <= leido.paginas; n++) {
        if (!vigente()) throw Object.assign(new Error('parado'), { clave: 'parado' });
        this.progreso(poner(this.tx.cpPagina, { n, total: leido.paginas }), n, leido.paginas);
        const p = await pintar(leido.doc, n, 1600, 900, { canto: duro && (n === 1 || n === leido.paginas) });
        if (p.error) throw Object.assign(new Error(p.error), { clave: p.error });
        if (n === 1 && p.canto) medidas[0] = p.canto;
        if (n === leido.paginas && p.canto) medidas[1] = p.canto;
        lanzar(`${carpeta}p${pad(n)}-1600.webp`, p.grande, `p${n}-1600.webp`);
        await esperar(SUBIDAS_A_LA_VEZ - 1);
        lanzar(`${carpeta}p${pad(n)}-900.webp`, p.chica, `p${n}-900.webp`);
        await esperar(SUBIDAS_A_LA_VEZ - 1);
      }
      await Promise.all(pendientes);
      if (!vigente()) throw Object.assign(new Error('parado'), { clave: 'parado' });
      /* El lomo de «Ver el lomo» (solo tapa dura): su color, su letra, su texto, su grueso y una copia pequeña de su imagen.
         Viaja en la primera hoja (PaginasEdicion.ponerLomo); si la imagen no llega, va sin ella. */
      const lomo = duro && c.lomo ? await lomoDeEdicion(c.lomo).catch(() => null) : null;
      if (!vigente()) throw Object.assign(new Error('parado'), { clave: 'parado' });
      /* Y cuanto se ve la portada al abrir un enlace a una pagina (el del libro en «Ajustes del libro»): tambien en la primera hoja,
         en las dos clases de libro. Cambiarlo en el Taller se aplica al volver a subir el PDF. */
      /* Y el libro de Recursos de esta obra, si ya esta ahi (R4): tambien en la primera hoja; el enlace privado avisa «Este libro ya
         esta en Recursos» (lector/avisoRecursos.js). Si no se puede leer, la edicion sube sin el. */
      const enRecursos = await be.taller.libroDe(obraId).catch(() => null);
      const filas = ponerRecursos(ponerApertura(duro ? ponerLomo(ponerTapas(hojas.hojas, c.tapas, medidas), lomo) : hojas.hojas, c.apertura), enRecursos && enRecursos.ok ? enRecursos.libroId : '');
      /* El autor puso una imagen en el lomo y no entro (no se pudo achicar, o no cabia): se le dice */
      const lomoFila = duro && filas[0] ? filas[0].lomo : null;
      if (duro && c.lomo && c.lomo.ruta && !(lomoFila && lomoFila.img)) this.falla('cpLomoSinImagen');

      /* LA FILA, al final: hasta aqui, de esta edicion solo hay archivos sueltos */
      const r = await be.taller.crearEdicion({
        id, obraId, titulo: c.titulo, idioma: c.idioma, paginas: leido.paginas, ratio: Math.round(leido.ratio * 10000) / 10000,
        blando: !duro, hojas: filas,
        /* La ficha del libro (016), tal como esta ahora: cada edicion se lleva su copia */
        ficha: limpiarFicha(c.ficha)
      });
      if (r.error) throw Object.assign(new Error('fila'), { clave: r.error });
      subidas.length = 0;
      const edicionId = id;
      id = '';

      /* Sale la mas vieja sin enlaces abiertos; se dice cuantos enlaces (apagados o vencidos) se van con ella */
      let muertos = 0, sueltos = 0;
      for (const { e, n } of aQuitar) {
        const b = await be.taller.borrarEdicion(e.id);
        if (b.ok) { muertos += n; sueltos += await this.quitarArchivos(obraId, e.id, e.paginas); }
      }
      const dichoSubida = sueltos ? poner(this.tx.cpSueltos, { n: sueltos }) : muertos ? poner(this.tx.cpQuitaron, { n: muertos }) : this.avisoDeSubida();
      this.estado.textContent = dichoSubida;
      /* La edicion ya existe: lo que pase con Recursos nunca la deshace ni se cuenta como «no se pudo subir» */
      if (aRecursos) {
        const dicho = await this.ponerAlDiaRecursos({ obraId, edicionId, lang: c.idioma, tituloEdicion: c.titulo, blando: !duro });
        if (dicho) this.estado.textContent = sueltos || muertos ? `${dichoSubida} ${dicho}` : dicho;
      }
    } catch (e) {
      /* Lo que se alcanzo a subir de una edicion que no llego a existir se quita: primero se espera a las que iban en
         camino, y se piden TODAS las rutas posibles (quitar una que no existe no falla). */
      await Promise.allSettled(pendientes);
      if (obraId && id) { try { await be.taller.borrarArchivos(obraId, rutasDeEdicion(obraId, id, leido ? leido.paginas : 300)); } catch (x) { /* quedan sueltos: solo ocupan espacio */ } }
      const clave = e && e.clave;
      this.estado.textContent = '';
      if (clave === 'parado') this.estado.textContent = this.tx.cpParado;
      else if (clave === 'edSinWebp') this.falla('edSinWebp');
      else { this.falla('cpFalla'); if (clave) this.estado.textContent = this.textoDe(clave); }
    } finally {
      this.avance.textContent = '';
      if (leido && leido.doc) { try { leido.doc.loadingTask.destroy(); } catch (x) { /* ya cerrado */ } }
      this.ocuparTodo(false);
      if (this.dialogo.open) this.subir.focus();
    }
    if (vida === this.vida && this.dialogo.open) await this.pintar();
  }
}
