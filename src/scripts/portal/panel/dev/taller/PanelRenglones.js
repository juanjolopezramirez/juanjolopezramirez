/* EL PANEL «RENGLONES ▾» DE DISEÑO (etapa 5 del plan del Taller de 2026-12-05).

   El espacio entre renglones de cada tipo de texto del libro (titulos, citas, pasaje, listas, cuadros de texto y contenido) y el espacio
   antes y despues de los parrafos. Su HTML esta en Taller.astro; aqui solo se lee y se escribe. Un campo vacio es «el de siempre»: dice
   en gris cuanto vale hoy, y asi un libro de antes se ve igual. El del texto del libro (`interlinea`) sigue siendo un campo del
   formulario de la pagina (Taller.leerPagina), no de aqui.
   Todo se guarda en `ConfigPagina.renglones` (Renglones.js) por el camino de siempre (`alCambiar`). */
import { RENGLON_BASE, TIPOS_RENGLON, cadenaDeRenglones, formatoLineas, leerRenglones } from '../../../../contenido/taller/Renglones.js';

const UNO_Y_MEDIO = 1.5;

export class PanelRenglones {
  /* `libro()` da la ConfigPagina de hoy (o null); `alCambiar(cadena)` guarda la cadena nueva */
  constructor(panel, { libro, alCambiar }) {
    Object.assign(this, { panel, libro, alCambiar });
    if (!panel) return;
    this.campos = [...panel.querySelectorAll('[data-rg]')];
    panel.addEventListener('change', (e) => {
      if (e.target.closest('[data-rg]')) this.leer();
      /* El del texto del libro lo guarda Taller.leerPagina; los que siguen a el cambian su letra gris */
      else if (e.target.name === 'interlinea') setTimeout(() => this.pintar(), 0);
    });
    const volver = panel.querySelector('[data-rg-volver]');
    if (volver) volver.addEventListener('click', () => this.alCambiar(''));
  }

  /* Lo escrito en los campos, a la cadena del libro */
  leer() {
    const v = {};
    for (const c of this.campos) v[c.dataset.rg] = c.value.trim() === '' ? null : Number(c.value);
    this.alCambiar(cadenaDeRenglones(v));
  }

  /* Los campos dicen como quedo el libro (un numero fuera del tope vuelve al tope) y, en gris, lo de siempre */
  pintar() {
    const p = this.libro();
    if (!this.panel || !p) return;
    const v = leerRenglones(p.renglones), cuerpo = p.cuerpo.interlinea || UNO_Y_MEDIO;
    for (const c of this.campos) {
      const k = c.dataset.rg;
      c.value = v[k] === null ? '' : String(v[k]);
      c.placeholder = TIPOS_RENGLON.includes(k) ? formatoLineas(RENGLON_BASE[k] ?? cuerpo) : k === 'despues' ? String(Math.round(p.cuerpo.tamanoPt * 7) / 10).replace('.', ',') : '0';
    }
  }
}
