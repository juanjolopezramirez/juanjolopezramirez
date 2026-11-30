/* «Perfil» del lector (y del miembro): su nombre, su correo (solo se ve), si ya acepto la Politica de
   privacidad y los Terminos, y «Quiero ser miembro».

   Lo guarda la base (supabase/018_lectores.sql): el nombre por la regla de 001 (cada quien cambia SOLO
   su nombre y su motivo), el consentimiento y la peticion por sus funciones, que leen quien eres de
   la sesion y no de lo que manda esta pagina. Que aqui se valide es cortesia, no seguridad.
   Todo texto entra con `textContent`. */
import { Seccion } from './Seccion.js';
import { NOMBRE_MAX, limpiar } from '../estado.js';
import { errorEnForm, limpiarForm, quitarMarcaCampo } from './formulario.js';

export class Perfil extends Seccion {
  constructor(raiz, ctx) {
    super(raiz.querySelector('[data-perfil]'), ctx);
    this.t = (ctx.p && ctx.p.perfil) || {};
    this.consentimiento = null;          // { version, en } una vez leido
    this.cargandoConsentimiento = false;
    if (!this.caja) return;
    this.formNombre = this.caja.querySelector('[data-form="nombre"]');
    this.formMiembro = this.caja.querySelector('[data-form="miembro"]');
    this.botonAceptar = this.caja.querySelector('[data-aceptar]');
    this.lineaConsentimiento = this.caja.querySelector('[data-consentimiento]');
    this.lineaMiembro = this.caja.querySelector('[data-miembro-linea]');
    if (this.formNombre) this.armarNombre(this.formNombre);
    if (this.formMiembro) this.armarMiembro(this.formMiembro);
    if (this.botonAceptar) this.botonAceptar.addEventListener('click', () => this.aceptar());
    this.caja.addEventListener('input', (e) => { if (e.target && e.target.removeAttribute) quitarMarcaCampo(e.target); });
  }

  alEntrar() {
    if (!this.existe || !this.ctx.perfil) return;
    const yo = this.ctx.perfil;
    const campo = this.formNombre && this.formNombre.elements.nombre;
    /* El nombre se pone una vez: si ya lo estabas cambiando, no se pisa al volver a la seccion */
    if (campo && !campo.dataset.puesto) { campo.value = typeof yo.nombre === 'string' ? yo.nombre : ''; campo.dataset.puesto = '1'; }
    this.ctx.poner(this.caja, 'correo', yo.correo || '');
    this.pintarMiembro(yo.estado);
    if (!this.consentimiento && !this.cargandoConsentimiento) this.leerConsentimiento();
  }

  async leerConsentimiento() {
    const be = this.ctx.be;
    if (!be || !be.cuenta) return;
    this.cargandoConsentimiento = true;
    const r = await this.ctx.aTiempo(be.cuenta.consentimiento(this.ctx.yo));
    this.cargandoConsentimiento = false;
    if (!this.existe) return;
    if (!r || r.error) { this.pintarConsentimiento(null); return; }
    this.consentimiento = r;
    this.pintarConsentimiento(r);
  }

  /* null = no se pudo saber; { version, en } = lo que hay (los dos null: aun no acepto) */
  pintarConsentimiento(c) {
    const t = this.t;
    if (!this.lineaConsentimiento) return;
    if (!c) {
      this.lineaConsentimiento.textContent = t.noCarga || '';
      if (this.botonAceptar) this.botonAceptar.hidden = true;
      return;
    }
    const aceptada = !!c.version && !!c.en;
    this.lineaConsentimiento.textContent = aceptada
      ? String(t.aceptada || '').replace('{fecha}', this.ctx.fecha(c.en))
      : (t.sinAceptar || '');
    if (this.botonAceptar) this.botonAceptar.hidden = aceptada;
  }

  pintarMiembro(estado) {
    const t = this.t;
    if (!this.lineaMiembro) return;
    const lector = estado === 'lector';
    this.lineaMiembro.textContent = lector ? (t.miembroLinea || '') : estado === 'pendiente' ? (t.esperando || '') : (t.yaMiembro || '');
    if (this.formMiembro) this.formMiembro.hidden = !lector;
  }

  aceptar() {
    const boton = this.botonAceptar;
    return this.ctx.conOcupado(boton, async () => {
      this.limpiar();
      const r = await this.ctx.aTiempo(this.ctx.be.cuenta.aceptar());
      if (r.error) { this.error(r.error); return; }
      this.consentimiento = { version: r.version, en: r.en };
      this.pintarConsentimiento(this.consentimiento);
      this.avisar(this.t.aceptado);
    }, () => this.error('generico'));
  }

  armarNombre(form) {
    const { textoDe } = this.ctx;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.ctx.be || !this.ctx.be.cuenta) return;
      const campo = form.elements.nombre;
      limpiarForm(form);
      this.limpiar();                  // el aviso de antes («Listo…») no se queda junto a un error nuevo
      const n = limpiar(campo.value, NOMBRE_MAX);
      if (!n) { errorEnForm(form, campo, 'nombreVacio', textoDe); return; }
      this.ctx.conOcupado(form.querySelector('button[type="submit"]'), async () => {
        this.limpiar();
        const r = await this.ctx.aTiempo(this.ctx.be.cuenta.guardarNombre(this.ctx.yo, n));
        if (r.error) { errorEnForm(form, campo, r.error, textoDe); return; }
        campo.value = r.nombre;
        this.ctx.alCambiarPerfil({ nombre: r.nombre });
        this.avisar(this.t.guardado);
      }, () => errorEnForm(form, campo, 'generico', textoDe));
    });
  }

  armarMiembro(form) {
    const { textoDe } = this.ctx;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.ctx.be || !this.ctx.be.cuenta) return;
      const campo = form.elements.motivo;
      limpiarForm(form);
      this.limpiar();
      this.ctx.conOcupado(form.querySelector('button[type="submit"]'), async () => {
        this.limpiar();
        const r = await this.ctx.aTiempo(this.ctx.be.cuenta.pedirSerMiembro(campo.value));
        /* Tras un «ahora no» hay que esperar: no es un error de lo escrito, es cuanto falta */
        if (r.error === 'esperaMiembro') { this.avisar(this.esperaTexto(r.dias)); return; }
        if (r.error) { errorEnForm(form, campo, r.error, textoDe); return; }
        this.ctx.alCambiarPerfil({ estado: r.estado });
        this.pintarMiembro(r.estado);
        campo.value = '';
        if (r.estado === 'pendiente') this.avisar(this.t.pedido);
      }, () => errorEnForm(form, campo, 'generico', textoDe));
    });
  }

  /* «Podrás volver a pedirlo en N días» (1 a 7) */
  esperaTexto(dias) {
    const n = Number.isInteger(dias) && dias >= 1 && dias <= 7 ? dias : 7;
    return n === 1 ? (this.t.esperaUnDia || '') : String(this.t.esperaDias || '').replace('{n}', String(n));
  }

  olvidar() {
    if (!this.caja) return;
    this.consentimiento = null;
    this.limpiar();
    this.caja.querySelectorAll('input, textarea').forEach((c) => { c.value = ''; delete c.dataset.puesto; });
    this.ctx.poner(this.caja, 'correo', '');
    if (this.lineaConsentimiento) this.lineaConsentimiento.textContent = '';
  }
}
