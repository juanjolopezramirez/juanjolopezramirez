/* CUANTO SE VE LA PORTADA al abrir un enlace privado a una pagina («abre en la 5»). Una sola pregunta en «Ajustes del libro»:
   de 0 (directo, sin portada) a 3 segundos, de medio en medio. Este archivo pone ahi su rotulo y su lista (no hace falta tocar el
   marcado del Taller), como la ficha (Ficha.js). Todo lo que se muestra entra como texto, nunca como HTML.

   Se guarda con el libro (pagina.apertura = { tapaMs }, ConfigPagina.js) por el camino de siempre (`alCambiar`). Se escribe en
   la edicion AL SUBIR el PDF (Publicar.js): cambiarlo no toca los enlaces que ya estan hechos; se aplica al volver a subir. */
import { limpiarTapaMs, TAPA_MS_MAX } from '../../../../lector/apertura.js';

const PASO = 500;
let cuenta = 0;
const poner = (t, datos) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (datos && datos[k] !== undefined ? String(datos[k]) : m));
function h(tag, attrs = {}, hijos = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texto') e.textContent = v;
    else if (k === 'clase') e.className = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(hijos)) if (c) e.append(c);
  return e;
}

/* «Directo» o «1,5 s»: la coma de los decimales, como se escribe en español */
export function rotuloDeTapa(ms, tx) {
  const v = limpiarTapaMs(ms);
  if (!v) return tx.aperturaDirecto;
  return poner(tx.aperturaSegundos, { n: String(v / 1000).replace('.', ',') });
}

export class Apertura {
  /* `ajustes`: el <dialog> «Ajustes del libro». `leer()`: los ms del libro abierto (o null si no hay libro).
     `alCambiar(ms)`: lo pone en el libro y lo guarda; devuelve (o promete) true solo si la base ya lo tiene. `alDecir(t)`: lo dice la mesa. */
  constructor(ajustes, { tx, leer, alCambiar, alDecir = () => {} }) {
    Object.assign(this, { ajustes, tx, leer, alCambiar, alDecir });
    const id = `tal-apertura-${++cuenta}`;
    this.lista = h('select', { clase: 'tal-ctl', 'aria-describedby': `${id}-a` });
    const caja = h('div', { clase: 'tal-apertura' }, [
      h('p', { clase: 'tal-rotulo', texto: tx.aperturaRotulo }),
      h('label', { clase: 'tal-ajustes__uno' }, [h('span', { texto: tx.aperturaPregunta }), this.lista]),
      h('p', { clase: 'tal-ayuda', id: `${id}-a`, texto: tx.aperturaAyuda })
    ]);
    const fin = [...ajustes.children].reverse().find((x) => x.classList.contains('tal-fila'));
    if (fin) ajustes.insertBefore(caja, fin); else ajustes.append(caja);
    this.caja = caja;
    /* Lo que se elige aqui es de este libro: el formulario de la hoja no tiene por que enterarse */
    this.lista.addEventListener('input', (e) => e.stopPropagation());
    this.lista.addEventListener('change', async (e) => {
      e.stopPropagation();
      const ms = limpiarTapaMs(Number(this.lista.value));
      if (ms === null) return;
      /* «Guardado» solo cuando la base ya lo tiene (como la ficha); si falla, el Taller ya dijo por que */
      let bien = false;
      try { bien = (await this.alCambiar(ms)) === true; } catch (err) { bien = false; }
      if (bien) this.alDecir(this.tx.aperturaAviso);
      else this.pintar();
    });
    /* Cada vez que se abre «Ajustes del libro», dice lo que vale en el libro de ahora */
    new MutationObserver(() => { if (ajustes.open) this.pintar(); }).observe(ajustes, { attributes: true, attributeFilter: ['open'] });
    this.pintar();
  }

  pintar() {
    const ms = limpiarTapaMs(this.leer());
    this.lista.disabled = ms === null;
    const opciones = [];
    for (let v = 0; v <= TAPA_MS_MAX; v += PASO) opciones.push(v);
    /* Un valor que no cae en un paso (de otro lado) se muestra tal cual, y no se pierde al abrir */
    if (ms !== null && !opciones.includes(ms)) { opciones.push(ms); opciones.sort((a, b) => a - b); }
    this.lista.replaceChildren(...opciones.map((v) => h('option', { value: v, texto: rotuloDeTapa(v, this.tx) })));
    this.lista.value = String(ms === null ? 0 : ms);
  }
}
