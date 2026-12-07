/* LO QUE SE PEGA DESDE WORD O DOCS. El HTML del portapapeles viene de fuera: se abre en un
   documento inerte (ahi nada corre ni carga), se le quita lo que no es texto ni forma y se
   devuelve limpio. Se conservan titulos, listas, negrita y cursiva; los colores y tamaños de
   Word no: el libro manda.

   Docs marca la negrita con un estilo en un <span>, por eso de `style` solo sobreviven
   font-weight y font-style. */
const FUERA = 'script,style,iframe,object,embed,link,meta,base,form,input,button,textarea,select,svg,math,img,video,audio,canvas,template';
const ATRIBUTOS = new Set(['style', 'href']);

function estiloUtil(valor) {
  return String(valor).split(';').map((d) => d.trim()).filter((d) => /^font-(weight|style)\s*:/i.test(d)).join(';');
}

/* UNA CELDA solo lleva parrafos, listas, imagenes y botones (tipos/tabla.js). Si no, el editor sacaria de la tabla lo que no cabe: un titulo
   pegado en una celda saldria de ella y quedaria debajo. Aqui un titulo o una cita de una celda se vuelve parrafo, y una tabla dentro de una
   celda se vuelve sus textos, un parrafo por fila (las celdas separadas por « | »). Ningun texto se pierde. */
function aplanarCeldas(doc) {
  for (const t of [...doc.querySelectorAll('td table, th table')].reverse()) {
    const trozo = doc.createDocumentFragment();
    for (const tr of t.querySelectorAll('tr')) {
      const texto = [...tr.children].map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
      if (texto) { const p = doc.createElement('p'); p.textContent = texto; trozo.append(p); }
    }
    t.replaceWith(trozo);
  }
  for (const h of [...doc.querySelectorAll('td h1, td h2, td h3, td h4, td h5, td h6, td blockquote, td pre, th h1, th h2, th h3, th h4, th h5, th h6, th blockquote, th pre')]) {
    const p = doc.createElement('p');
    p.append(...h.childNodes);
    h.replaceWith(p);
  }
}

const ESTILO_INTERNO = new Set(['text-align', 'line-height', 'margin-top', 'margin-bottom', 'color', 'font-size', 'font-family', 'font-weight', 'font-style', 'vertical-align', 'background-color', 'height', 'width']);
export function estiloInterno(valor) {
  return String(valor).split(';').map((d) => d.trim()).filter((d) => {
    const i = d.indexOf(':');
    return i > 0 && ESTILO_INTERNO.has(d.slice(0, i).trim().toLowerCase()) && !/url\s*\(|expression|@|[<>{}\\]|!important/i.test(d);
  }).join(';');
}

/* Lo que se corta y se pega DENTRO del editor trae su forma (imagenes, diseños, alineacion): esa se
   conserva. El sello lo puede imitar cualquiera, asi que igual se quita lo peligroso, y al guardar
   manda TextoLibro.js. */
function internoSeguro(doc) {
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form,svg,math,template').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((n) => {
    for (const a of [...n.attributes]) {
      const nombre = a.name.toLowerCase();
      if (nombre.startsWith('on') || nombre === 'src' || nombre === 'srcset' || (nombre === 'href' && !/^(https:|mailto:|\/[^/])/i.test(a.value.trim()))) n.removeAttribute(a.name);
      /* El estilo de dentro del libro es de lo que el editor mismo escribe (alineacion, espacio del parrafo, letra, color, medidas): nada mas */
      else if (nombre === 'style') { const e = estiloInterno(a.value); if (e) n.setAttribute('style', e); else n.removeAttribute('style'); }
    }
  });
  aplanarCeldas(doc);
  return new XMLSerializer().serializeToString(doc.body);
}

export function limpiarPegado(html) {
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  if (doc.querySelector('[data-pm-slice]')) return internoSeguro(doc);
  doc.querySelectorAll(FUERA).forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((n) => {
    for (const a of [...n.attributes]) {
      /* Las uniones de una tabla de Word o Docs se quedan (td y th); el editor las acota a 10 */
      if (/^(td|th)$/i.test(n.tagName) && /^(colspan|rowspan)$/i.test(a.name) && /^\d{1,2}$/.test(a.value)) continue;
      if (!ATRIBUTOS.has(a.name.toLowerCase())) n.removeAttribute(a.name);
      else if (a.name.toLowerCase() === 'style') {
        const s = estiloUtil(a.value);
        if (s) n.setAttribute('style', s); else n.removeAttribute('style');
      } else if (!/^(https:|mailto:|\/[^/])/i.test(a.value.trim())) n.removeAttribute(a.name);
    }
  });
  aplanarCeldas(doc);
  return new XMLSerializer().serializeToString(doc.body);
}
