/* «Quién entra» (solo admin): pendientes, con acceso, sin acceso, lectores e invitaciones.

   LOS LECTORES (supabase/018) no piden nada: entraron con Google y pueden leer. Por eso no se
   mezclan con «Esperando» (ahi solo esta quien pidio ser miembro) y solo se CUENTAN; la lista sale
   con «Ver lectores». A quien espera se le puede decir «Ahora no»: vuelve a lector.

   Las lee y las cambia la base (RLS + decidir_acceso): si quien llama no es admin, el
   servidor contesta vacio o con error, tenga la pagina el aspecto que tenga.
   Todo texto de otra persona (nombre, correo, motivo) entra con `textContent`. */
import { Seccion } from './Seccion.js';
import { busquedaCorreo, correoValido } from '../estado.js';
import { errorEnForm, limpiarForm, quitarMarcaCampo } from './formulario.js';

export class Accesos extends Seccion {
  constructor(raiz, ctx) {
    super(raiz.querySelector('.panel__accesos'), ctx);
    this.pintada = false;
    this.lectoresAbiertos = false;          // la lista de lectores se pidio («Ver lectores»)
    const ver = this.caja && this.caja.querySelector('[data-ver-lectores]');
    if (ver) ver.addEventListener('click', () => this.verLectores(ver));
    this.busqueda = '';
    const buscar = this.caja && this.caja.querySelector('[data-form="buscar-lectores"]');
    if (buscar) {
      buscar.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!this.ctx.be || !this.ctx.esAdmin || !this.lectoresAbiertos) return;
        this.busqueda = busquedaCorreo(buscar.elements.busqueda.value);
        this.ctx.conOcupado(buscar.querySelector('button[type="submit"]'), async () => { this.limpiar(); await this.pintarLectores(); }, () => this.error('generico'));
      });
    }
    this.a = (ctx.p && ctx.p.accesos) || {};
    const form = this.caja && this.caja.querySelector('[data-form="invitar"]');
    if (form) this.armarInvitar(form);
  }

  alEntrar() {
    if (!this.existe || !this.ctx.esAdmin || this.pintada) return;
    this.pintada = true;                                                  // no lanzarla dos veces a la vez
    this.recargar().then((bien) => { if (!bien) this.pintada = false; });   // si falla, se reintenta al volver a la seccion
  }

  fila(f) {
    const { plantilla, poner, fecha, yo } = this.ctx;
    const a = this.a;
    const base = plantilla('persona');
    if (!base) return null;
    const li = base.cloneNode(true).firstElementChild;
    const nombre = typeof f.nombre === 'string' && f.nombre.trim() ? f.nombre.trim() : (a.sinNombre || '');
    poner(li, 'nombre', nombre);
    poner(li, 'correo', f.correo);
    poner(li, 'motivo', f.id === yo ? (a.tu || '') : (f.motivo || (f.estado === 'pendiente' ? (a.sinMotivo || '') : '')));
    poner(li, 'fecha', `${(f.estado === 'lector' ? a.entro : a.pedido) || ''} ${fecha(f.creado)}`.trim());
    const quien = f.nombre || f.correo;
    li.querySelectorAll('[data-accion]').forEach((b) => {
      const en = String(b.dataset.en || '').split(' ');
      if (f.id === yo || !en.includes(f.estado)) { b.remove(); return; }
      b.setAttribute('aria-label', `${b.textContent} (${quien})`);
      /* «Bloquear» no actua al primer toque: abre la confirmacion de la fila */
      if (b.hasAttribute('data-confirmar')) b.addEventListener('click', () => this.pedirConfirmacion(li, b));
      else b.addEventListener('click', () => this.decidir(f, b.dataset.accion, b));
    });
    const caja = li.querySelector('[data-confirmacion]');
    if (caja) {
      const si = caja.querySelector('[data-confirmar-si]');
      const no = caja.querySelector('[data-confirmar-no]');
      if (f.id === yo) caja.remove();
      else {
        if (si) { si.setAttribute('aria-label', `${si.textContent} (${quien})`); si.addEventListener('click', () => this.decidir(f, 'rechazado', si)); }
        if (no) no.addEventListener('click', () => this.cancelarConfirmacion(li));
      }
    }
    return li;
  }

  /* Paso 1 de «Bloquear»: las acciones de la fila se esconden y sale la frase («No podrá entrar a nada, ni a sus libros»)
     con «Sí, bloquear» y «Cancelar». El foco va a la frase (no al «Sí»: un Enter de mas no bloquea a nadie). */
  pedirConfirmacion(li, boton) {
    const caja = li.querySelector('[data-confirmacion]');
    const acciones = li.querySelector(':scope > .panel__acciones');
    if (!caja) return;
    this.limpiar();
    if (acciones) acciones.hidden = true;
    caja.hidden = false;
    li.dataset.desde = boton.dataset.accion;
    const texto = caja.querySelector('[data-confirmacion-texto]');
    if (texto) texto.focus();
  }

  cancelarConfirmacion(li) {
    const caja = li.querySelector('[data-confirmacion]');
    const acciones = li.querySelector(':scope > .panel__acciones');
    if (caja) caja.hidden = true;
    if (acciones) acciones.hidden = false;
    const bloquear = li.querySelector('[data-confirmar]');
    if (bloquear) bloquear.focus();
  }

  filaInvitacion(i) {
    const { plantilla, poner, fecha } = this.ctx;
    const a = this.a;
    const base = plantilla('invitacion');
    if (!base) return null;
    const li = base.cloneNode(true).firstElementChild;
    poner(li, 'correo', i.correo);
    let estado;
    if (i.usada_en) estado = a.usada || '';
    else if (new Date(i.caduca).getTime() < Date.now()) estado = a.caducada || '';
    else estado = `${a.esperando || ''} · ${a.hasta || ''} ${fecha(i.caduca)}`.trim();
    poner(li, 'estado', estado);
    const b = li.querySelector('[data-borrar]');
    if (b) {
      b.setAttribute('aria-label', `${b.textContent} (${i.correo})`);
      b.addEventListener('click', () => this.borrarInvitacion(i.correo, b));
    }
    return li;
  }

  llenar(nombre, filas, hacer, total = filas.length) {
    const lista = this.caja.querySelector(`[data-lista="${nombre}"]`);
    const vacio = this.caja.querySelector(`[data-vacio="${nombre}"]`);
    const cuenta = this.caja.querySelector(`[data-cuenta="${nombre}"]`);
    const mas = this.caja.querySelector(`[data-mas="${nombre}"]`);
    if (!lista) return;
    lista.replaceChildren();
    filas.forEach((f) => { const li = hacer(f); if (li) lista.appendChild(li); });
    if (vacio) vacio.hidden = filas.length > 0;
    if (cuenta) cuenta.textContent = total ? `(${total})` : '';
    if (mas) mas.hidden = total <= filas.length;
  }

  /* Devuelve si pudo pintar: «Listo» solo se dice si la lista de verdad se puso al dia. */
  async recargar() {
    const be = this.ctx.be;
    const [per, inv] = await Promise.all([be.accesos.listarPerfiles(), be.accesos.listarInvitaciones()]);
    if (per.error || inv.error) { this.error(per.error || inv.error); return false; }
    /* Cada lista, SOLO su estado: un lector (o un estado que esta pagina no conoce) no entra en «Esperando» */
    const de = (estado) => per.filas.filter((f) => f.estado === estado);
    const t = per.totales || {};
    const persona = (f) => this.fila(f);
    this.llenar('pendientes', de('pendiente'), persona, t.pendiente);
    this.llenar('aprobados', de('aprobado'), persona, t.aprobado);
    this.llenar('rechazados', de('rechazado'), persona, t.rechazado);
    this.llenar('invitaciones', inv.filas, (i) => this.filaInvitacion(i));
    this.totalLectores = t.lector || 0;
    const cuenta = this.caja.querySelector('[data-cuenta="lectores"]');
    if (cuenta) cuenta.textContent = `(${this.totalLectores})`;
    if (this.lectoresAbiertos) return this.pintarLectores();
    return true;
  }

  /* La lista de lectores (los 100 mas recientes), solo al pedirla */
  async pintarLectores() {
    const r = await this.ctx.be.accesos.listarLectores(this.busqueda);
    if (r.error) { this.error(r.error); return false; }
    /* Buscando, la cuenta es la de lo encontrado; sin buscar, la de todos los lectores */
    this.llenar('lectores', r.filas, (f) => this.fila(f), this.busqueda ? r.filas.length : Math.max(this.totalLectores || 0, r.filas.length));
    if (this.busqueda) { const c = this.caja.querySelector('[data-cuenta="lectores"]'); if (c) c.textContent = `(${this.totalLectores || 0})`; }
    return true;
  }

  verLectores(boton) {
    if (!this.ctx.be || !this.ctx.esAdmin) return;
    return this.ctx.conOcupado(boton, async () => {
      this.limpiar();
      if (!(await this.pintarLectores())) return;
      this.lectoresAbiertos = true;
      boton.hidden = true;
      const buscar = this.caja.querySelector('[data-form="buscar-lectores"]');
      if (buscar) buscar.hidden = false;
      const titulo = this.caja.querySelector('[data-subtitulo="lectores"]');
      if (titulo) titulo.focus();                  // el boton desaparece: el foco va al titulo de la lista
    }, () => this.error('generico'));
  }

  decidir(f, estado, boton) {
    return this.ctx.conOcupado(boton, async () => {
      this.limpiar();
      const r = await this.ctx.be.accesos.decidir(f.id, estado);
      if (r.error) { this.error(r.error); return; }
      const antes = f.estado;
      const aviso = estado === 'aprobado' ? this.a.listoAprobado
        : estado === 'rechazado' ? this.a.listoBloqueado
        : antes === 'rechazado' ? this.a.listoDesbloqueado : this.a.listoLector;
      if (await this.recargar()) this.avisar(aviso);
    }, () => this.error('generico'));
  }

  borrarInvitacion(correo, boton) {
    return this.ctx.conOcupado(boton, async () => {
      this.limpiar();
      const r = await this.ctx.be.accesos.borrarInvitacion(correo);
      if (r.error) { this.error(r.error); return; }
      if (await this.recargar()) this.avisar(this.a.listoQuitado);
    }, () => this.error('generico'));
  }

  armarInvitar(form) {
    const { textoDe } = this.ctx;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.ctx.be || !this.ctx.esAdmin) return;
      const campo = form.elements.email;
      limpiarForm(form);
      const correo = campo.value.trim();
      if (!correoValido(correo)) { errorEnForm(form, campo, 'correoInvalido', textoDe); return; }
      this.ctx.conOcupado(form.querySelector('button[type="submit"]'), async () => {
        this.limpiar();
        const r = await this.ctx.be.accesos.invitar(correo);
        if (r.error) { errorEnForm(form, campo, r.error, textoDe); return; }
        campo.value = '';
        if (await this.recargar()) this.avisar(this.a.listoInvitado);
      }, () => this.error('generico'));
    });
    form.addEventListener('input', (e) => {
      if (e.target && e.target.removeAttribute) quitarMarcaCampo(e.target);
    });
  }

  olvidar() {
    if (!this.caja) return;
    this.caja.querySelectorAll('[data-lista]').forEach((l) => l.replaceChildren());
    this.caja.querySelectorAll('[data-cuenta]').forEach((c) => { c.textContent = ''; });
    this.lectoresAbiertos = false;
    this.busqueda = '';
    const ver = this.caja.querySelector('[data-ver-lectores]');
    if (ver) ver.hidden = false;
    const buscar = this.caja.querySelector('[data-form="buscar-lectores"]');
    if (buscar) { buscar.hidden = true; buscar.elements.busqueda.value = ''; }
    const vacio = this.caja.querySelector('[data-vacio="lectores"]');
    if (vacio) vacio.hidden = true;
  }
}
