/* LA ACEPTACION de la Politica de privacidad y los Terminos, en el panel (2026-11-30).

   Lo normal: se acepto al pulsar «Continuar con Google» (la linea va encima del boton) y entrar.js ya la guardo
   al volver (estado.js → volvioAceptando). Aqui llegan los demas casos, que NUNCA se guardan solos:
     · una cuenta de antes, o una sesion que ya estaba abierta, sin aceptacion guardada;
     · una version vieja guardada (el dia que cambie CONSENTIMIENTO): lo nuevo se enseña antes.
   Para ellos, arriba del panel, una tarjeta corta (Panel.astro → [data-aceptacion]): la misma linea, sus dos
   enlaces y un solo «Continuar», que la guarda (018 → guardar_consentimiento, solo la fila propia). Una vez
   guardada no vuelve a salir.

   Tambien le dice a «Perfil» que hay (leer()). Si no se pudo leer, no se pregunta ni se guarda nada, y la
   proxima vez que alguien pregunte se vuelve a intentar. Todo texto entra con `textContent`. */
import { Seccion } from './Seccion.js';
import { CONSENTIMIENTO, queHacerConConsentimiento } from '../estado.js';

export class Aceptacion extends Seccion {
  /** @param {{ alGuardar?: () => void }} [opciones] */
  constructor(raiz, ctx, { alGuardar = () => {} } = {}) {
    super(raiz.querySelector('[data-aceptacion]'), ctx);
    this.alGuardar = alGuardar;
    this.leido = null;            // { version, en } una vez leido o guardado
    this.leyendo = null;          // la lectura en curso: una a la vez
    this.boton = this.caja && this.caja.querySelector('[data-aceptacion-continuar]');
    if (this.boton) this.boton.addEventListener('click', () => this.continuar());
  }

  /* { version, en } o null (no se pudo leer). Un fallo no se queda: la siguiente llamada lee otra vez. */
  leer() {
    if (this.leido) return Promise.resolve(this.leido);
    if (!this.leyendo) {
      const yo = this.ctx.yo;
      this.leyendo = (async () => {
        const be = this.ctx.be;
        if (!be || !be.cuenta || !yo) return null;
        const r = await this.ctx.aTiempo(be.cuenta.consentimiento(yo));
        if (this.ctx.yo !== yo || queHacerConConsentimiento(r) === 'nose') return null;
        this.leido = { version: r.version ?? null, en: r.en ?? null };
        return this.leido;
      })().catch(() => null).finally(() => { this.leyendo = null; });
    }
    return this.leyendo;
  }

  get aceptada() { return queHacerConConsentimiento(this.leido) === 'listo'; }

  /* Al abrir el panel: la tarjeta, solo si hace falta preguntar. */
  async alAbrir() {
    const r = await this.leer();
    if (this.caja) this.caja.hidden = queHacerConConsentimiento(r) !== 'tarjeta';
  }

  continuar() {
    return this.ctx.conOcupado(this.boton, async () => {
      this.limpiar();
      const r = await this.ctx.aTiempo(this.ctx.be.cuenta.aceptar());
      if (!r || r.error || r.version !== CONSENTIMIENTO) { this.error((r && r.error) || 'generico'); return; }
      this.leido = { version: r.version, en: r.en };
      if (this.caja) {
        /* El boton desaparece con su tarjeta: el foco pasa al titulo de la seccion que se ve (WCAG 2.4.3) */
        const doc = this.caja.ownerDocument;
        const teniaFoco = !!doc && this.caja.contains(doc.activeElement);
        this.caja.hidden = true;
        const hoja = this.caja.parentElement;
        const titulo = teniaFoco && hoja && hoja.querySelector('.panel__seccion:not([hidden]) [data-titulo]');
        if (titulo) titulo.focus();
      }
      this.alGuardar();
    }, () => this.error('generico'));
  }

  olvidar() {
    this.leido = null;
    this.leyendo = null;
    if (this.caja) { this.caja.hidden = true; this.limpiar(); }
  }
}
