/* UN CAPITULO ABIERTO EN LA MESA: su editor, su guardado y sus hojas.

   LAS HOJAS LAS CORTA EL NAVEGADOR. El texto vive en columnas de la altura exacta de la caja de texto
   (`column-wrap`), una debajo de otra, y el papel blanco se dibuja detras. Una pagina libre es un
   bloque que llena su columna, con la hoja entera por encima. Asi cada corte de pantalla es el mismo
   del PDF, porque el motor es el mismo (la prueba de la Etapa 1 lo comprobo pagina por pagina). */
import { coloresDeVoces, variablesDe, variablesVacias } from '../../../../contenido/taller/colores.js';
import { Autoguardado } from './Autoguardado.js';
import { crearEditor } from './Editor.js';
import { limpiarContenido, cabeEnElCapitulo, propiosDe } from '../../../../contenido/taller/TextoLibro.js';
import { tituloDe } from '../../../../contenido/taller/Migrar.js';
import { conAnclas } from '../../../../contenido/taller/IndiceLibro.js';
import { colorDeLetra, ladoDelNumero } from '../../../../contenido/taller/ConfigPagina.js';
import { tintaDeMarcas, VARIABLE_MARCAS } from '../../../../contenido/taller/TintaMarcas.js';
import { franjaDeLibre, franjaEfectiva, ladoDeFranja, limpiarFranja } from '../../../../contenido/taller/Franja.js';
import { paginaDeNumero, repartirCabeza } from '../../../../contenido/taller/CabezaLibro.js';
import { arbolDeMarcas, marcasDeLibre } from '../../../../contenido/taller/MarcasLibre.js';
import { armar } from '../../../../contenido/taller/armar.js';
import { el } from '../../../../contenido/taller/tipos/ayuda.js';
import { enBlanco } from '../../../../contenido/taller/tipos/paginaLibre.js';

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto !== undefined) e.textContent = texto; return e; };

/* El numero de la hoja donde lo pone el PDF: entre los margenes, a media altura del margen de abajo, del lado
   que dice la tabla del libro. Tambien lo usan las hojas del contenido. `n`: su lugar en el libro (de el sale el lado);
   `folio`: el numero que se ve (Numeracion.js), si no es el mismo. */
export function piePagina(n, top, p, lugar, folio = n) {
  const e = crear('div', `pie pie--${ladoDelNumero(lugar, n)}`, String(folio));
  Object.assign(e.style, { left: `${p.ml}px`, right: `${p.mr}px`, top: `${top + p.H - p.mb / 2}px` });
  return e;
}

/* Un lugar del encabezado de la hoja donde lo pone el PDF: una linea entre los margenes, pegada a su borde (o al
   centro), a `distancia` px del borde de arriba de la hoja. `lugar`: { lugar, texto, numero, negrita } de
   CabezaLibro.lugaresDeCabeza; `n`: el numero que se ve, para el lugar «numero de pagina». Su letra y su tinta salen
   de las variables de la mesa (--pie-letra, --pie-pt, --cabeza-letra, --pie-tinta, --cabeza-pt). */
export function cabezaPagina(lugar, n, top, p, distancia) {
  const e = crear('div', `cabeza cabeza--${lugar.lugar}${lugar.negrita ? ' cabeza--negrita' : ''}`, lugar.numero ? String(n) : lugar.texto);
  /* `x` y `ancho` salen de CabezaLibro.repartirCabeza: el mismo reparto de la hoja de impresion */
  Object.assign(e.style, { left: `${p.ml + lugar.x}px`, width: `${lugar.ancho}px`, top: `${top + distancia}px` });
  return e;
}

/* La franja de una hoja de texto en la mesa: una pieza en el borde de afuera de la hoja (dentro del papel), de arriba a abajo. `franja`: { franja, config } (Mesa.franjas);
   `n`: su lugar en el libro (de el sale el lado); `top`: donde empieza su hoja dentro del capitulo. */
export function franjaDeHoja({ franja, ancho }, n, top, p) {
  const lado = ladoDeFranja(n), w = ancho(lado);
  if (!(w > 0)) return null;
  const e = crear('div', 'franja');
  Object.assign(e.style, { top: `${top}px`, height: `${p.H}px`, width: `${w}px`, background: franja.color, [lado === 'izq' ? 'left' : 'right']: '0' });
  return e;
}

export class CapituloVivo {
  constructor(cap, mesa) {
    this.cap = cap;
    this.mesa = mesa;
    this.filas = [];                  // { fila, vista } vista = la hoja libre de esa fila, o null
    this.caja = crear('section', 'corrida');
    this.caja.dataset.c = cap.id;
    /* Pulsar en cualquier parte de su hoja (el margen, la franja, el encabezado, el numero, una pagina libre) lo vuelve el capitulo activo: los paneles
       hablan de el. En captura, antes que nadie; no toca el foco ni la seleccion del texto. */
    this.caja.addEventListener('pointerdown', () => mesa.ponerActivo(this), true);
    const c = crear('div', 'corrida__texto');
    this.caja.append(c);
    /* Un capitulo de antes de las anclas recibe las suyas al abrirse, siempre las mismas (salen del id del
       capitulo): asi la mesa y el PDF las nombran igual, y se guardan con el primer cambio */
    const abierto = limpiarContenido(cap.contenido), leido = abierto.contenido;
    /* Una tabla de mas de 40 filas o columnas (de antes, o de otro lado) se muestra recortada: se avisa ya, antes de que se pueda guardar asi */
    if (abierto.recortes) mesa.alFalla('tablaRecortada');
    leido.doc = conAnclas(leido.doc, cap.id);
    cap.contenido = leido;
    this.papel = leido.papel || '';
    /* El nombre puesto a mano ('' = el primer titulo del texto), si sale en el contenido, si lleva numero, su papel y su palabra */
    this.ponerPropios(propiosDe(leido));
    this.pintarPapel();
    this.guardado = new Autoguardado({ guardar: () => this.guardar(), alEstado: (e) => mesa.alEstado(this, e) });
    this.editor = crearEditor(c, {
      contenido: leido.doc, tx: mesa.tx, etiqueta: `${mesa.tx.etiquetaEditor}: ${cap.titulo || mesa.tx.capitulo}`, idioma: mesa.idioma(), mesa, editable: mesa.editable,
      alCambiar: () => { this.guardado.marcar(); mesa.alEscribir(this); },
      alMover: () => mesa.alMoverCursor(this),
      alEnfocar: () => mesa.alEnfocarEditor(this),
      alBarra: () => mesa.entrarACinta(),
      alProtegerPagina: () => mesa.decir(mesa.tx.paginaProtegida),
      alDeshacerPagina: () => mesa.decir(mesa.tx.deshacerPagina)
    });
  }

  get doc() { return this.editor.getJSON(); }

  /* Lo propio del capitulo (TextoLibro.propiosDe): todas las copias pasan por aqui */
  propios() { return { titulo: this.tituloPropio, enIndice: this.enIndice, numerar: this.numerar, rol: this.rol, rolTexto: this.rolTexto, palabra: this.palabra, tintaMarcas: this.tintaMarcas, ...(this.franja ? { franja: this.franja } : {}) }; }
  ponerPropios(p) {
    this.tituloPropio = p.titulo || ''; this.enIndice = p.enIndice !== false; this.numerar = p.numerar !== false;
    this.rol = p.rol || ''; this.rolTexto = p.rolTexto || ''; this.palabra = p.palabra || '';
    this.tintaMarcas = p.tintaMarcas || '';
    /* La franja de su seccion (Franja.js): { color, anchoMm }, o null */
    this.franja = limpiarFranja(p.franja);
  }

  /* El color de este capitulo. Sin el suyo, cada hoja hereda el del libro. */
  pintarPapel() {
    /* Con su papel, tambien los colores de quien habla que se leen sobre el (los del libro, ajustados) */
    const v = this.papel ? variablesDe(this.papel, coloresDeVoces(this.mesa.config())) : variablesVacias();
    /* El color de su numero y su cabeza (TintaMarcas.js): el elegido para el capitulo o el que se lee sobre su papel. Sin papel ni color, el del libro. */
    const c = this.mesa.config();
    v[VARIABLE_MARCAS] = this.papel || this.tintaMarcas ? tintaDeMarcas({ papel: this.papel, base: c.papel, seccion: this.tintaMarcas, letra: colorDeLetra(c, c.cuerpo.fuente) }) : '';
    for (const [k, x] of Object.entries(v)) this.caja.style.setProperty(k, x);
  }

  /* Cambiar el texto sin dejar rastro en «deshacer»: un Ctrl+Z de mas no debe traer otro texto */
  ponerTexto(doc) { this.editor.chain().setMeta('addToHistory', false).setContent(doc, { emitUpdate: false }).run(); }

  async guardar() {
    const c = this.cap, limpio = limpiarContenido({ doc: this.doc, papel: this.papel, ...this.propios() });
    if (!cabeEnElCapitulo(limpio)) return { error: 'lleno' };
    c.contenido = limpio.contenido;
    c.letras = limpio.letras;
    c.titulo = limpio.contenido.titulo || tituloDe(limpio.contenido.doc);
    let r = await this.mesa.be.taller.guardarCapitulo(c.aDatos(), this.mesa.pestana);
    if (r.reintentar) { c.rev = r.rev; r = await this.mesa.be.taller.guardarCapitulo(c.aDatos(), this.mesa.pestana); }
    if (r.ok) { c.rev = r.rev; return { ok: true }; }
    return r;
  }

  /* Cuantas hojas ocupa, cuales son libres, y sus numeros */
  /* `pie`: { lugar, ver } como el libro; `portada`: sus hojas de texto no llevan numero (en el PDF tampoco); `folio(hoja)`: el
     numero que se ve en esa hoja (Numeracion.js; 0 = ninguno). Sin `folio`, el lugar de la hoja.
     `cabeza`: null, o { distancia (px), inicial (la subetapa con que empieza), texto(subetapa) → lo que dice arriba }.
     `libres`: null, o lo que cada pagina libre necesita para llevar encima su encabezado y su numero (MarcasLibre:
     { config, ctx, datos, papelCapitulo, tapa }); la hoja de impresion dibuja lo mismo con el numero que aqui se cuenta. */
  medir(numeroInicial, p, z, segura, pie = {}, cabeza = null, libres = null, franja = null) {
    const f = this.editor.view.dom, paso = p.H + p.gap;
    const n = Math.max(1, Math.round((f.offsetHeight + (paso - p.alto)) / paso));
    this.caja.style.height = `${n * p.H + (n - 1) * p.gap}px`;
    const arriba = f.getBoundingClientRect().top;
    const filasLibres = new Map();
    for (const v of this.mesa.vistas) {
      if (v.editor !== this.editor) continue;
      const fila = Math.round((v.dom.getBoundingClientRect().top - arriba) / z / paso);
      filasLibres.set(fila, v);
    }
    this.caja.querySelectorAll('.pie, .cabeza, .seg--texto, .franja').forEach((x) => x.remove());
    const subetapas = cabeza || libres ? this.subetapasPorFila(arriba, z, paso) : [];
    const folio = typeof pie.folio === 'function' ? pie.folio : (h) => h;
    this.filas = [];
    for (let i = 0; i < n; i++) {
      const vista = filasLibres.get(i) || null;
      this.filas.push({ fila: i, vista });
      if (vista) { this.marcarLibre(vista, numeroInicial + i, libres, subetapas.filter((s) => s.fila <= i).pop(), folio(numeroInicial + i), franja); continue; }
      const top = i * paso, visto = folio(numeroInicial + i);
      /* La franja de su seccion: por fuera, de arriba a abajo de la hoja (Franja.js) */
      const fr = franja && franja.franja ? franjaDeHoja(franja, numeroInicial + i, top, p) : null;
      if (fr) this.caja.append(fr);
      if (pie.ver && !pie.portada && visto) this.caja.append(piePagina(numeroInicial + i, top, p, pie.lugar, visto));
      if (cabeza) {
        /* La subetapa que le toca: la ultima que empezo en esta hoja o antes */
        const sub = subetapas.filter((s) => s.fila <= i).pop();
        /* Izquierda o derecha, por el numero de la hoja (la 1 es la derecha), y un nodo por lugar */
        const num = numeroInicial + i;
        for (const lugar of repartirCabeza(cabeza.lugares(sub ? sub.texto : cabeza.inicial, paginaDeNumero(num)), p.ancho)) {
          if (!(lugar.numero && !visto)) this.caja.append(cabezaPagina(lugar, visto, top, p, cabeza.distancia));
        }
      }
      if (segura) {
        const s = crear('div', 'seg seg--texto');
        Object.assign(s.style, { left: `${p.ml}px`, right: `${p.mr}px`, top: `${top + p.mt}px`, height: `${p.alto}px` });
        s.append(crear('span', '', this.mesa.tx.zonaSegura));
        this.caja.append(s);
      }
    }
    return n;
  }

  /* El encabezado y el numero encima de una pagina libre, como saldran en el PDF (MarcasLibre). `sub`: la ultima subetapa
     que empezo en esta hoja o antes. La hoja los guarda y los vuelve a poner cada vez que se repinta. */
  marcarLibre(vista, numero, libres, sub, folio = numero, franja = null) {
    this.rotularBlanca(vista);
    if (typeof vista.ponerMarcas !== 'function') return;
    const m = libres && vista.node && vista.node.type.name === 'paginaLibre'
      ? marcasDeLibre({ ...libres, attrs: vista.node.attrs, numero, folio, sub: sub ? sub.texto : (libres.ctx ? libres.ctx.inicial : '') })
      : null;
    /* Lo de encima de la hoja: su franja (debajo) y el numero y el encabezado */
    /* La franja PROPIA de la pagina manda sobre la del capitulo; { off: true } la quita (Franja.franjaEfectiva). Sin `franja` (portada, contraportada): ninguna. */
    const efectiva = franja && vista.node && vista.node.type.name === 'paginaLibre' ? franjaEfectiva(vista.node.attrs.franja, franja.franja) : null;
    const f = efectiva ? franjaDeLibre({ franja: efectiva, config: franja.config, numero }) : null;
    const partes = [f, m ? arbolDeMarcas(m, libres.config) : null].filter(Boolean);
    vista.ponerMarcas(partes.length ? armar(partes.length === 1 ? partes[0] : el('div', 'marcas-juntas', partes)) : null);
  }

  /* «En blanco»: la etiqueta tenue de una pagina libre que no lleva nada (styles/taller-blanco.css). Es de la mesa y de nadie mas: el
     PDF se arma con los datos, y las miniaturas y «Ver como libro» la dejan fuera. Se pone y se quita sola, cada vez que se mide. */
  rotularBlanca(vista) {
    const hoja = vista.hoja, nodo = vista.node;
    if (!hoja || !nodo || nodo.type.name !== 'paginaLibre') return;
    const tx = this.mesa.tx, blanca = enBlanco(nodo.attrs);
    hoja.classList.toggle('hoja--en-blanco', blanca);
    if (blanca) hoja.dataset.enBlanco = tx.enBlanco; else delete hoja.dataset.enBlanco;
    hoja.setAttribute('aria-label', blanca ? `${tx.paginaLibre}, ${tx.enBlanco}` : tx.paginaLibre);
  }

  /* Las subetapas de arriba y la hoja en que cae cada una (siempre empieza la suya: el estilo corta la columna antes) */
  subetapasPorFila(arriba, z, paso) {
    const lista = [];
    for (const b of this.editor.view.dom.children) {
      if (!b.classList.contains('subetapa')) continue;
      lista.push({ fila: Math.max(0, Math.floor((b.getBoundingClientRect().top - arriba) / z / paso + 0.001)), texto: b.dataset.texto || '' });
    }
    return lista;
  }

  /* El primer bloque que cae en una fila: ahi se suelta una pagina libre. Nunca parte un parrafo. */
  posicionDeFila(fila, p, z) {
    const v = this.editor.view, arriba = v.dom.getBoundingClientRect().top, paso = p.H + p.gap;
    let pos = 0, hallada = null;
    v.state.doc.forEach((n, inicio) => {
      if (hallada !== null) return;
      const c = v.coordsAtPos(Math.min(inicio + 1, v.state.doc.content.size));
      const f = Math.round((c.top - arriba) / z / paso - .3);
      if (f >= fila) hallada = inicio;
      pos = inicio + n.nodeSize;
    });
    return hallada === null ? pos : hallada;
  }

  soltar() { this.guardado.soltar(); this.editor.destroy(); }
}
