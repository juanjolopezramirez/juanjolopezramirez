/* «¿Como es tu libro?» en la pantalla (etapa E3): el comportamiento de components/portal/dev/ElegirTipo.astro. Las cuentas (que tarjeta se
   ve para un tipo guardado, y que valor se guarda) estan en contenido/taller/TipoLibro.js, con pruebas en Node.

     const elegir = new ElegirTipo(raiz);     // raiz: el <fieldset data-elegir-tipo>
     elegir.valor                              // 'revista' | 'tapa-dura' | lo que ya tenia el libro (si nadie lo toco) | '' (ninguno)
     elegir.poner('comic')                     // marca lo que toca y RECUERDA el valor para no perderlo
     elegir.alCambiar((valor) => …)            // solo cuando la PERSONA elige; poner() no avisa
     elegir.bloquear(true, 'Espera, se está subiendo.')   // mientras algo se hace: el motivo se dice con palabras llanas

   Las tarjetas son radios de verdad: el teclado y el lector de pantalla funcionan solos. Aqui solo se mantiene `data-tipo` (que dibuja el
   mini-estante) y el valor recordado. */
import { tipoVisible, tipoReal, conservable, TIPOS_ELEGIBLES } from '../../../contenido/taller/TipoLibro.js';

export class ElegirTipo {
  constructor(raiz) {
    this.raiz = raiz;
    this.radios = [...raiz.querySelectorAll('input[type="radio"]')].filter((r) => TIPOS_ELEGIBLES.includes(r.value));
    this.conservado = '';
    this.oyentes = [];
    for (const r of this.radios) {
      r.addEventListener('change', () => {
        if (!r.checked) return;
        this.conservado = '';                   // la persona eligio: ya no se recuerda lo de antes
        this.raiz.dataset.tipo = r.value;
        for (const f of this.oyentes) f(this.valor);
      });
    }
  }

  get visible() {
    const r = this.radios.find((x) => x.checked);
    return r ? r.value : '';
  }

  get valor() { return tipoReal(this.visible, this.conservado); }

  /* Marca la tarjeta que toca para `valor` (un tipo guardado, o '' para ninguna) y recuerda lo que las tarjetas no pueden decir */
  poner(valor) {
    const vis = tipoVisible(valor);
    this.conservado = conservable(valor);
    for (const r of this.radios) r.checked = r.value === vis;
    this.raiz.dataset.tipo = vis;
  }

  alCambiar(fn) { if (typeof fn === 'function') this.oyentes.push(fn); }

  /* `motivo`: por que no se puede cambiar ahora («Espera, se esta subiendo.»). Sin motivo, queda bloqueado sin decir nada (no se hace asi). */
  bloquear(si, motivo) {
    for (const r of this.radios) r.disabled = !!si;
    const dice = this.raiz.querySelector('.et__bloqueo');
    if (si) this.raiz.setAttribute('data-bloqueado', ''); else this.raiz.removeAttribute('data-bloqueado');
    if (dice) dice.textContent = si && motivo ? String(motivo) : '';
  }
}
