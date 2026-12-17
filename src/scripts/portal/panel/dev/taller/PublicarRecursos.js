/* PUBLICAR EN RECURSOS, dentro de la ventana «Compartir» del Taller (etapa A3b). Aqui solo esta la pantalla; las cuentas
   y el orden de los pasos viven en contenido/taller/Recursos.js (con pruebas en Node).

   Lo que ve el autor:
     · la edicion que se publica es SIEMPRE la ultima (se dice su fecha y sus paginas; si hay una mas nueva, se avisa);
     · la direccion del libro (/es/recursos/#id) se propone desde el titulo y NO cambia despues de publicar;
     · SOLO CAMBIA EL PDF (E4a): despues de la primera vez, el titulo, el tema, el subtitulo y «Sobre este libro» son de Developer-Mode →
       Recursos y esta ventana no los pisa. «Editar como se ve en Recursos →» abre ESE libro alli. Si el libro tiene cambios sin publicar
       alli, se dice desde el principio y no se publica (el PDF nuevo se perderia al publicarlos);
     · la primera vez, el tema lo elige el; el tipo («¿Como es tu libro?», revista o tapa dura) sale ya marcado con el que el libro tiene hoy en
       Recursos, o con el de la edicion si es la primera vez, y se puede cambiar aqui (E3). Cambiarlo es publicar el mismo libro con
       otro tipo: el estante cambia en la proxima madrugada y no hace falta subir el PDF otra vez;
     · antes de confirmar se dice que Recursos es publico (con la direccion), y hace falta un segundo clic, que no vale si
       llega pegado al primero (doble clic) ni si entre medias se cambia algo;
     · con el libro publicado se ve su enlace corto para compartir (juanjolopezramirez.com/<id>, con el dominio de `site`) y un
       boton «Copiar enlace»; el privado no se toca;
     · publicar otra edicion REEMPLAZA el mismo libro; borrar el libro del Taller o una edicion NO lo quita de Recursos;
     · «Quitar de Recursos» corta la descarga del PDF al instante; el libro sale de la web en la proxima madrugada (la web se arma sola hacia las 5:00 de Colombia) o antes, con «Actualizar la web».
   Publicar no crea ni apaga enlaces privados. Todo texto se escribe con textContent. */
import { Libro } from '../../../../contenido/Libro.js';
import { TEMAS, proponerId, publicarLibro, quitarDeRecursos, recortarTitulo, tipoDeEdicion } from '../../../../contenido/taller/Recursos.js';
import { enlaceCorto, enlaceVisible } from '../../../../biblioteca.js';
import { ElegirTipo } from '../ElegirTipo.js';
import { irAlEditor, pedirLibro } from '../AbrirLibro.js';

/* El dominio REAL del sitio (`site` en astro.config.mjs), no el de donde se abre el Taller (localhost, una copia de prueba).
   Fuera del navegador compilado (las pruebas en Node) no existe `import.meta.env`: queda vacio y no hay enlace. */
const sitio = () => { try { return String(import.meta.env.SITE || ''); } catch (e) { return ''; } };
const poner = (t, datos) => Object.entries(datos || {}).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t || '');
const CLAVES = {
  idNoValido: 'rcIdNoValido', idCambia: 'rcIdCambia', idOcupado: 'rcIdOcupado', temaNoExiste: 'rcTemaFalta', tituloFalta: 'rcTituloFalta',
  idNoVinculado: 'rcFalla', archivoRuta: 'rcFalla', noExiste: 'rcFalla', hayBorrador: 'rcHayBorrador', edicionNueva: 'rcEdicionNueva'
};
/* El segundo clic de una confirmacion no vale si llega antes de esto (un doble clic no confirma por accidente) */
export const ESPERA_CONFIRMAR_MS = 800;

export class PublicarRecursos {
  /* `seccion` es el nodo de la ventana; `be()` el backend; `obraId()` el libro abierto. El idioma y el titulo salen de la
     ultima edicion (`pintar(ed)`). */
  constructor(seccion, { tx, be, obraId, textoDe, fecha, lang }) {
    Object.assign(this, { seccion, tx, be, obraId, textoDe, fecha, lang });
    const q = (s) => seccion.querySelector(s);
    this.q = q;
    this.edicionTxt = q('[data-rc-edicion]');
    this.yaTxt = q('[data-rc-ya]');
    this.soloPdf = q('[data-rc-solo-pdf]');
    this.borradorTxt = q('[data-rc-borrador]');
    this.editar = q('[data-rc-editar]');
    this.id = q('[data-rc-id]');
    this.idAyuda = q('[data-rc-id-ayuda]');
    this.tit = q('[data-rc-titulo]');
    this.corte = q('[data-rc-corte]');
    this.tema = q('[data-rc-tema]');
    /* «¿Como es tu libro?» (E3): se marca solo (pintar) mientras nadie lo toque; si se toca, se respeta */
    this.tipo = new ElegirTipo(q('[data-elegir-tipo="rc"]'));
    this.tipoTocado = false;
    this.tipoAntes = '';        // el tipo que tiene hoy en Recursos ('' si aun no esta)
    this.tipo.alCambiar(() => { this.tipoTocado = true; this.desarmar(); });
    this.publicar = q('[data-rc-publicar]');
    this.quitar = q('[data-rc-quitar]');
    this.aviso = q('[data-rc-aviso]');
    this.estado = q('[data-rc-estado]');
    /* El enlace corto para compartir (juanjolopezramirez.com/<id>): se arma aqui, debajo de «Ya esta en Recursos», y solo se ve con
       el libro publicado. Todo con textContent. */
    this.enlaceCaja = document.createElement('div');
    this.enlaceCaja.hidden = true;
    this.enlaceTxt = document.createElement('p');
    this.enlaceTxt.className = 'tal-comp__actual';
    const fila = document.createElement('div');
    fila.className = 'tal-fila';
    this.enlaceBtn = document.createElement('button');
    this.enlaceBtn.type = 'button';
    this.enlaceBtn.className = 'tal-btn';
    this.enlaceBtn.textContent = tx.rcEnlaceCopiar;
    fila.append(this.enlaceBtn);
    this.enlaceEstado = document.createElement('p');
    this.enlaceEstado.className = 'tal-ayuda';
    this.enlaceEstado.setAttribute('role', 'status');
    this.enlaceCaja.append(this.enlaceTxt, fila, this.enlaceEstado);
    this.yaTxt.after(this.enlaceCaja);
    this.enlaceBtn.addEventListener('click', () => this.copiarEnlace());
    this.enlaceId = '';
    this.recien = false;  // se acaba de publicar en esta ventana: la web aun no lo tiene hasta la proxima madrugada (hacia las 5:00 de Colombia) o hasta «Actualizar la web»
    this.ed = null;
    this.libroId = '';
    this.ocupado = false;
    this.vida = 0;       // cambia al salir del libro: lo que llegue despues de eso ya no se pinta
    this.turno = 0;      // cada pintar() lo sube: solo vale el ultimo
    this.sucioId = false;
    this.armado = false;
    this.armadoEn = 0;
    this.armadoQuitar = false;
    this.armadoQuitarEn = 0;
    const op = document.createElement('option');
    op.value = '';
    op.textContent = tx.rcElige;
    this.tema.append(op);
    for (const t of TEMAS) { const o = document.createElement('option'); o.value = t.id; o.textContent = t.nombre; this.tema.append(o); }
    this.id.addEventListener('input', () => { this.desarmar(); this.sucioId = true; this.id.value = this.id.value.toLowerCase().replace(/[^a-z0-9]/g, ''); this.pintarAyudaId(); });
    this.tit.addEventListener('input', () => {
      this.desarmar();
      this.tit.dataset.tocado = '1';
      this.corte.hidden = true;
      if (!this.sucioId && !this.libroId) { this.id.value = proponerId(this.tit.value); this.pintarAyudaId(); }
    });
    this.tema.addEventListener('change', () => this.desarmar());
    this.publicar.addEventListener('click', () => this.alPublicar());
    this.publicar.addEventListener('blur', () => this.desarmar());
    this.editar.addEventListener('click', () => { if (this.libroId && pedirLibro(this.libroId)) irAlEditor(window); });
    this.quitar.addEventListener('click', () => this.alQuitar());
    this.quitar.addEventListener('blur', () => this.desarmarQuitar());
  }

  idiomaDe() { return (this.ed && this.ed.idioma) || 'es'; }

  /* Al salir del libro o de la sesion: nada de lo escrito se lleva al libro siguiente */
  cerrarYa() {
    this.vida++;
    this.turno++;
    this.desarmar();
    this.desarmarQuitar();
    this.sucioId = false;
    delete this.tit.dataset.tocado;
    this.id.value = '';
    this.id.readOnly = false;
    this.tit.value = '';
    this.tema.value = '';
    this.tipo.poner('');
    this.tipo.bloquear(false);
    this.tipoTocado = false;
    this.tipoAntes = '';
    this.corte.hidden = true;
    this.corte.textContent = '';
    this.idAyuda.textContent = '';
    this.estado.textContent = '';
    this.yaTxt.hidden = true;
    this.pintarEnlace('', false);
    this.recien = false;
    this.quitar.hidden = true;
    this.soloPdf.hidden = true;
    this.borradorTxt.hidden = true;
    this.editar.hidden = true;
    this.ed = null;
    this.libroId = '';
    this.ocupado = false;
  }

  /* El enlace corto del libro: se ve solo si el libro esta publicado en Recursos y su id da un enlace valido.
     «Abre el libro en cuanto la web se actualice» solo justo despues de publicar (la web aun no lo tiene). */
  pintarEnlace(id, publicado) {
    const visible = publicado && id ? enlaceVisible(sitio(), id) : null;
    this.enlaceId = visible ? id : '';
    this.enlaceCaja.hidden = !visible;
    this.enlaceEstado.textContent = '';
    this.enlaceTxt.textContent = visible ? poner(this.tx.rcEnlace, { direccion: visible }) : '';
    if (visible && this.recien) this.enlaceEstado.textContent = this.tx.rcEnlaceReciente;
  }

  async copiarEnlace() {
    const url = this.enlaceId ? enlaceCorto(sitio(), this.enlaceId) : null;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.enlaceEstado.textContent = this.tx.rcEnlaceCopiado;
    } catch (e) {
      this.enlaceEstado.textContent = poner(this.tx.rcEnlaceNoCopio, { direccion: url });
    }
  }

  desarmar() {
    this.armado = false;
    this.aviso.hidden = true;
    this.publicar.textContent = this.tx.rcPublicar;
    this.publicar.removeAttribute('data-armado');
  }

  desarmarQuitar() {
    this.armadoQuitar = false;
    this.quitar.textContent = this.tx.rcQuitar;
  }

  pintarAyudaId() {
    this.idAyuda.textContent = this.id.value ? poner(this.tx.rcDireccionAyuda, { lang: this.lang, id: this.id.value }) : '';
  }

  /* Cada vez que la ventana se pinta: `ed` es la ultima edicion (o null). «Quitar de Recursos» se ve aunque no haya ediciones. */
  async pintar(ed) {
    const be = this.be(), turno = ++this.turno, obraId = this.obraId();
    this.ed = ed;
    this.quitar.hidden = true;
    this.yaTxt.hidden = true;
    this.soloPdf.hidden = true;
    this.borradorTxt.hidden = true;
    this.editar.hidden = true;
    const sinBase = !be || !obraId;
    for (const n of [this.id, this.tit, this.tema, this.publicar]) n.disabled = sinBase || !ed || this.ocupado;
    /* Y se dice por que: sin PDF todavia, o mientras publica */
    this.tipo.bloquear(sinBase || !ed || this.ocupado, this.ocupado ? this.tx.rcTipoEspera : this.tx.rcTipoSinPdf);
    this.pintarEnlace('', false);
    let entrada = null;
    if (!sinBase) {
      const [l, lista] = await Promise.all([be.taller.libroDe(obraId), be.contenido.repositorio(Libro).listar()]);
      if (turno !== this.turno) return;
      this.libroId = l.ok ? l.libroId : '';
      entrada = this.libroId && lista.entradas ? lista.entradas.find((x) => x.id === this.libroId) || null : null;
      if (this.libroId) {
        this.yaTxt.hidden = false;
        this.yaTxt.textContent = poner(this.tx.rcYa, { id: this.libroId, estado: entrada && entrada.publicado ? this.tx.rcEstadoPublicado : this.tx.rcEstadoFuera });
        this.quitar.hidden = !(entrada && entrada.publicado);
        this.pintarEnlace(this.libroId, !!(entrada && entrada.publicado));
      }
    }
    if (!ed || sinBase) { this.edicionTxt.textContent = this.tx.rcSinEdicion; return; }
    this.edicionTxt.textContent = poner(this.tx.rcEdicion, { fecha: this.fecha(ed.creado), n: ed.paginas });
    const previo = entrada && entrada.enBase ? entrada.enBase : null;
    /* El tipo: el que ya tiene en Recursos; si es la primera vez, el de la edicion */
    this.tipoAntes = previo && previo.tipo ? previo.tipo : '';
    if (!this.tipoTocado) this.tipo.poner(this.tipoAntes || tipoDeEdicion(ed.blando));
    /* Ya en Recursos: aqui solo cambia el PDF. El titulo (si ya lo tiene en este idioma) y el tema se leen, no se escriben. */
    const tituloPropio = !!(previo && previo.titulo[this.idiomaDe()]);
    this.soloPdf.hidden = !previo;
    this.editar.hidden = !(this.libroId && entrada);
    this.tema.disabled = this.tema.disabled || !!previo;
    this.tit.disabled = this.tit.disabled || tituloPropio;
    /* Un borrador pendiente alli bloquearia la publicacion (Recursos.js → hayBorrador): se dice antes de pulsar, no despues */
    const hayBorrador = !!(entrada && entrada.borrador);
    this.borradorTxt.hidden = !hayBorrador;
    if (hayBorrador) this.publicar.disabled = true;
    this.id.readOnly = !!this.libroId;
    /* La direccion sale del titulo de ESTA edicion, nunca de lo que hubiera de otro libro */
    if (this.libroId) this.id.value = this.libroId;
    else if (!this.sucioId) this.id.value = proponerId(this.tit.dataset.tocado ? this.tit.value : ed.titulo);
    if (!this.tit.dataset.tocado) {
      const t = recortarTitulo(tituloPropio ? previo.titulo[this.idiomaDe()] : ed.titulo);
      this.tit.value = t.texto;
      this.corte.hidden = !t.recortado;
      this.corte.textContent = t.recortado ? this.tx.rcCorte : '';
    }
    if (previo) this.tema.value = previo.seccion;
    this.pintarAyudaId();
  }

  mensaje(e) {
    if (e && e.error === 'invalido') return this.tx.rcLibroNoPasa;
    const k = e && CLAVES[e.error];
    return k ? this.tx[k] : this.textoDe((e && e.error) || 'generico');
  }

  /* El primer clic enseña el aviso; el segundo (pasados 800 ms) publica */
  async alPublicar() {
    if (this.ocupado || !this.ed) return;
    if (!this.armado) {
      this.armado = true;
      this.armadoEn = performance.now();
      this.estado.textContent = '';
      this.aviso.hidden = false;
      this.aviso.textContent = poner(this.tx.rcPublicoAviso, { id: this.id.value.trim() });
      this.publicar.textContent = this.tx.rcConfirmar;
      this.publicar.setAttribute('data-armado', '1');
      return;
    }
    if (performance.now() - this.armadoEn < ESPERA_CONFIRMAR_MS) return;
    this.desarmar();
    this.ocupado = true;
    this.publicar.disabled = true;
    this.tipo.bloquear(true, this.tx.rcTipoEspera);
    this.estado.textContent = this.tx.rcPublicando;
    const vida = this.vida;
    let texto = '';
    const tipoPedido = this.tipo.valor;       // '' si no hay ninguno marcado: publicarLibro conserva el de Recursos
    try {
      const r = await publicarLibro({
        be: this.be(), obraId: this.obraId(), edicionId: this.ed.id, libroId: this.id.value.trim(), lang: this.idiomaDe(),
        tema: this.tema.value, titulo: this.tit.value, blando: this.ed.blando, tipo: tipoPedido
      });
      this.recien = !r.error;
      /* Si el libro ya estaba y se cambio el tipo, se dice eso (sin repetir lo de la madrugada); si no, lo de siempre */
      const cambioTipo = !r.error && r.reemplaza && !!this.tipoAntes && !!tipoPedido && tipoPedido !== this.tipoAntes;
      if (!r.error) this.tipoTocado = false;
      texto = r.error ? this.mensaje(r) : (cambioTipo ? this.tx.rcTipoListo : r.reemplaza ? this.tx.rcReemplazado : this.tx.rcListo) + (r.sueltos ? ` ${poner(this.tx.cpSueltos, { n: r.sueltos })}` : '')
        + (r.lomo === 'copiado' ? ` ${this.tx.rcLomoCopiado}` : r.lomo === 'fallo' ? ` ${this.tx.rcLomoFallo}` : '');
    } catch (e) {
      texto = this.tx.rcFalla;
    } finally {
      /* Pase lo que pase, los botones vuelven; y si se cerro el libro, el resultado ya no se pinta */
      if (vida === this.vida) this.ocupado = false;
    }
    if (vida !== this.vida) return;
    await this.pintar(this.ed);
    if (vida === this.vida) this.estado.textContent = texto;
  }

  async alQuitar() {
    if (this.ocupado) return;
    if (!this.armadoQuitar) { this.armadoQuitar = true; this.armadoQuitarEn = performance.now(); this.quitar.textContent = this.tx.rcQuitarSeguro; return; }
    if (performance.now() - this.armadoQuitarEn < ESPERA_CONFIRMAR_MS) return;
    this.desarmarQuitar();
    this.ocupado = true;
    const vida = this.vida;
    let texto = '';
    try {
      this.recien = false;
      const r = await quitarDeRecursos({ be: this.be(), obraId: this.obraId() });
      texto = r.error ? this.mensaje(r) : this.tx.rcQuitado;
    } catch (e) {
      texto = this.tx.rcFalla;
    } finally {
      if (vida === this.vida) this.ocupado = false;
    }
    if (vida !== this.vida) return;
    await this.pintar(this.ed);
    if (vida === this.vida) this.estado.textContent = texto;
  }
}
