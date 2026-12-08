/* EL PANEL «RENGLONES ▾» DE DISEÑO (etapa 5 del plan del Taller de 2026-12-05).

   El espacio entre renglones de cada tipo de texto del libro (titulos, citas, pasaje, listas, cuadros de texto y contenido) y el espacio
   antes y despues de los parrafos. Su HTML esta en Taller.astro; aqui solo se lee y se escribe. Un campo vacio es «el de siempre»: dice
   en gris cuanto vale hoy, y asi un libro de antes se ve igual. El del texto del libro (`interlinea`) sigue siendo un campo del
   formulario de la pagina (Taller.leerPagina), no de aqui.
   Todo se guarda en `ConfigPagina.renglones` (Renglones.js) por el camino de siempre (`alCambiar`). */
import { RENGLON_BASE, TIPOS_RENGLON, cadenaDeRenglones, formatoLineas, leerRenglones } from '../../../../contenido/taller/Renglones.js';

const UNO_Y_MEDIO = 1.5;
/* Cuanto se espera tras el ultimo cambio antes de guardar: los clics seguidos de una flechita son UN guardado, no uno por clic */
export const ESPERA_MS = 400;

export class PanelRenglones {
  /* `libro()` da la ConfigPagina de hoy (o null); `alCambiar(cadena)` guarda la cadena nueva; `programar` y `cancelar` son el reloj (se cambian en las pruebas). */
  constructor(panel, { libro, alCambiar, esperaMs = ESPERA_MS, programar = (f, ms) => setTimeout(f, ms), cancelar = (r) => clearTimeout(r) }) {
    Object.assign(this, { panel, libro, alCambiar, esperaMs, programar, cancelar });
    this.reloj = null;
    if (!panel) return;
    this.campos = [...panel.querySelectorAll('[data-rg]')];
    panel.addEventListener('change', (e) => {
      if (e.target.closest('[data-rg]')) this.esperar();
      /* El del texto del libro lo guarda Taller.leerPagina; los que siguen a el cambian su letra gris */
      else if (e.target.name === 'interlinea') setTimeout(() => this.pintar(), 0);
    });
    /* Al salir del panel se guarda ya lo que esperaba: cerrar el libro o cambiar de pestaña no lo pierde */
    panel.addEventListener('focusout', (e) => { if (!e.relatedTarget || !panel.contains(e.relatedTarget)) this.vaciar(); });
    const volver = panel.querySelector('[data-rg-volver]');
    if (volver) volver.addEventListener('click', () => { this.descartar(); this.alCambiar(''); });
  }

  /* Cada cambio reinicia la espera */
  esperar() {
    if (this.reloj !== null) this.cancelar(this.reloj);
    this.reloj = this.programar(() => { this.reloj = null; this.leer(); }, this.esperaMs);
  }

  /* Algo espera guardarse: cerrar el libro o ocultar la pestaña tiene que guardarlo antes (Taller.vaciarTodo, haySinGuardar) */
  get pendiente() { return this.reloj !== null; }

  /* Guardar ya lo que esperaba (si esperaba algo) */
  vaciar() {
    if (this.reloj === null) return;
    this.descartar();
    this.leer();
  }

  descartar() {
    if (this.reloj !== null) this.cancelar(this.reloj);
    this.reloj = null;
  }

  /* Lo escrito en los campos, a la cadena del libro */
  leer() {
    const v = {};
    for (const c of this.campos) v[c.dataset.rg] = c.value.trim() === '' ? null : Number(c.value);
    this.alCambiar(cadenaDeRenglones(v));
  }

  /* Los campos dicen como quedo el libro (un numero fuera del tope vuelve al tope) y, en gris, lo de siempre. Mientras algo espera guardarse,
     lo escrito se queda: repintar lo pisaria con lo de antes. */
  pintar() {
    const p = this.libro();
    if (!this.panel || !p) return;
    const v = leerRenglones(p.renglones), cuerpo = p.cuerpo.interlinea || UNO_Y_MEDIO, esperando = this.reloj !== null;
    for (const c of this.campos) {
      const k = c.dataset.rg;
      if (!esperando) c.value = v[k] === null ? '' : String(v[k]);
      c.placeholder = TIPOS_RENGLON.includes(k) ? formatoLineas(RENGLON_BASE[k] ?? cuerpo) : k === 'despues' ? String(Math.round(p.cuerpo.tamanoPt * 7) / 10).replace('.', ',') : '0';
    }
  }
}
