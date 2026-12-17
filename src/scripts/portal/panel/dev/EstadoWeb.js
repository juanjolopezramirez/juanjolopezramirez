/* «¿Ya esta en la web?» (E2): la linea que acompaña a «Actualizar la web» en Developer-Mode
   (components/portal/dev/Actualizar.astro → [data-estado-web]).

   Pide a la base «id, editado» de lo publicado (be.contenido.filasPublicadas, panel/real.js) y a la web su huella
   (/contenido.huella, del MISMO sitio: la politica de contenido ya deja connect-src 'self'), y las compara con
   src/scripts/contenido/estadoWeb.js. La logica esta alli, probada; aqui solo se pide y se pinta.

   Nada alarma: si no se puede saber, dice «No pude comprobarlo ahora.» Lo que se pinta es siempre un texto fijo
   de textos.js (textContent), nunca algo que venga de la red. Una comprobacion nueva anula a la anterior
   (la mas reciente manda), y salir del panel la deja en «mirando». */
import { comprobarWeb, ESTADOS_WEB } from '../../../contenido/estadoWeb.js';
import { AJUSTES } from '../../../../data/ajustes.js';

const ESPERA_MS = 15000;           // igual que el armado de la madrugada (tools/revisar-cambios.mjs)

export class EstadoWeb {
  /** @param {Element|null} el  donde se escribe  @param {object} ctx  el del panel  @param {object} tx  dev.actualizar */
  constructor(el, ctx, tx) {
    this.el = el;
    this.ctx = ctx;
    this.tx = (tx && tx.estado) || {};
    this.vuelta = 0;
  }

  /* Pide a la web su huella: { estado, texto }; lanza si no hubo red o tardo demasiado */
  async pedirHuella() {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ESPERA_MS);
    try {
      /* `r=` salta cualquier copia vieja que tenga el navegador o la red */
      const r = await fetch(`${AJUSTES.rutaHuella}?r=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' }, signal: control.signal });
      return { estado: r.status, texto: r.status === 200 ? await r.text() : '' };
    } finally {
      clearTimeout(reloj);
    }
  }

  async pedirFilas() {
    const be = this.ctx && this.ctx.be;
    if (!be || !be.contenido || typeof be.contenido.filasPublicadas !== 'function') return { error: 'sin' };
    return this.ctx.aTiempo ? this.ctx.aTiempo(be.contenido.filasPublicadas(), ESPERA_MS) : be.contenido.filasPublicadas();
  }

  poner(estado) {
    if (!this.el) return;
    const clave = ESTADOS_WEB.includes(estado) ? estado : 'cargando';
    this.el.dataset.estado = clave;
    this.el.textContent = this.tx[clave] || '';
  }

  /* Comprueba y pinta. Nunca lanza. Devuelve el estado ('ya' | 'madrugada' | 'nose'). */
  async revisar() {
    if (!this.el) return 'nose';
    const mia = ++this.vuelta;
    this.poner('cargando');   // mientras pregunta, no se queda a la vista lo que dijo antes (podria ser falso justo despues de publicar)
    let estado = 'nose';
    try {
      estado = await comprobarWeb({
        pedirFilas: () => this.pedirFilas(),
        pedirHuella: () => this.pedirHuella(),
        subtle: globalThis.crypto && globalThis.crypto.subtle
      });
    } catch (e) { estado = 'nose'; }
    if (mia === this.vuelta) this.poner(estado);
    return estado;
  }

  /* Salir del panel: se olvida lo que se vio y no queda una respuesta en camino */
  olvidar() {
    this.vuelta++;
    this.poner('cargando');
  }
}
