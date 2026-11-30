/* «Perfil» del lector (y del miembro): su nombre, su correo (solo se ve), cuando acepto la Politica de
   privacidad y los Terminos, y «Quiero ser miembro».

   LA ACEPTACION, UNA SOLA VEZ (2026-11-30, el fundador: «al crear cuenta ya automaticamente las acepta; no
   tiene por que crear cuenta y luego volver a aceptarla»). Se acepta al pulsar «Continuar con Google» (la linea
   va justo encima del boton, Tarjeta.astro) y entrar.js la guarda al volver. Si falta, la pregunta la tarjeta
   de arriba del panel (Aceptacion.js). Aqui no hay boton: solo se dice cuando fue, o que falta.

   Lo guarda la base (supabase/018_lectores.sql): el nombre por la regla de 001 (cada quien cambia SOLO
   su nombre y su motivo), el consentimiento y la peticion por sus funciones, que leen quien eres de
   la sesion y no de lo que manda esta pagina. Que aqui se valide es cortesia, no seguridad.
   Todo texto entra con `textContent`. */
import { Seccion } from './Seccion.js';
import { NOMBRE_MAX, limpiar, queHacerConConsentimiento } from '../estado.js';
import { errorEnForm, limpiarForm, quitarMarcaCampo } from './formulario.js';

export class Perfil extends Seccion {
  constructor(raiz, ctx) {
    super(raiz.querySelector('[data-perfil]'), ctx);
    this.t = (ctx.p && ctx.p.perfil) || {};
    if (!this.caja) return;
    this.formNombre = this.caja.querySelector('[data-form="nombre"]');
    this.formMiembro = this.caja.querySelector('[data-form="miembro"]');
    this.lineaConsentimiento = this.caja.querySelector('[data-consentimiento]');
    this.lineaMiembro = this.caja.querySelector('[data-miembro-linea]');
    if (this.formNombre) this.armarNombre(this.formNombre);
    if (this.formMiembro) this.armarMiembro(this.formMiembro);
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
    this.mostrarConsentimiento();
  }

  /* El bloque «Privacidad»: cuando aceptaste; si aun no (o aceptaste una version vieja), que falta: la tarjeta
     de arriba del panel lo pregunta (Aceptacion.js). Si no se pudo leer, «No pude traer esto»; al volver a
     abrir Perfil se lee otra vez (un fallo no se guarda). */
  async mostrarConsentimiento() {
    const acep = this.ctx.aceptacion;
    if (!this.lineaConsentimiento || !acep) return;
    const c = await acep.leer();
    if (!this.existe) return;
    const que = queHacerConConsentimiento(c);
    const t = this.t;
    this.lineaConsentimiento.textContent = que === 'listo'
      ? String(t.aceptada || '').replace('{fecha}', this.ctx.fecha(c.en))
      : que === 'tarjeta' ? (t.pendiente || '') : (t.noCarga || '');
  }

  pintarMiembro(estado) {
    const t = this.t;
    if (!this.lineaMiembro) return;
    const lector = estado === 'lector';
    this.lineaMiembro.textContent = lector ? (t.miembroLinea || '') : estado === 'pendiente' ? (t.esperando || '') : (t.yaMiembro || '');
    if (this.formMiembro) this.formMiembro.hidden = !lector;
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
    this.limpiar();
    this.caja.querySelectorAll('input, textarea').forEach((c) => { c.value = ''; delete c.dataset.puesto; });
    this.ctx.poner(this.caja, 'correo', '');
    if (this.lineaConsentimiento) this.lineaConsentimiento.textContent = '';
  }
}
