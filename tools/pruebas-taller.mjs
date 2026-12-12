/* LOS CASOS DE CADA TIPO DE BLOQUE: uno bueno y uno hostil. Todo tipo tiene que tener los dos, o
   tools/revisar-tipos-taller.mjs para la compilacion. Un caso `hostil` tiene que salir limpio. */
export const CASOS = {
  parrafo: {
    bueno: [{ type: 'paragraph', attrs: { capital: true, alinear: 'centro' }, content: [{ type: 'text', text: 'Hola' }] }],
    hostil: [{ type: 'paragraph', attrs: { onclick: 'x', alinear: 'url(x)' }, content: [{ type: 'text', text: '<script>', marks: [{ type: 'link', attrs: { href: 'javascript:x' } }] }] }]
  },
  titulo: {
    bueno: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'T' }] }, { type: 'heading', attrs: { level: 2, id: 't-0a1b2c3d' }, content: [{ type: 'text', text: 'Con ancla' }] }],
    hostil: [{ type: 'heading', attrs: { level: 99 }, content: [{ type: 'text', text: 'T' }] }, { type: 'heading', attrs: { level: 1, id: '"><script>' }, content: [{ type: 'text', text: 'T' }] }]
  },
  lista: {
    bueno: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }] }],
    hostil: [{ type: 'orderedList', attrs: { start: 'x' }, content: [{ type: 'listItem' }] }]
  },
  cita: {
    bueno: [{ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }],
    hostil: [{ type: 'blockquote', attrs: { cite: 'javascript:x' } }]
  },
  separador: { bueno: [{ type: 'horizontalRule' }], hostil: [{ type: 'horizontalRule', attrs: { style: 'x' } }] },
  imagen: {
    bueno: [{ type: 'imagen', attrs: { ruta: 'taller/o/img/a.webp', alt: 'A', anchoPct: 50 } }],
    hostil: [{ type: 'imagen', attrs: { ruta: 'https://malo.com/x.png', alt: '"><script>', anchoPct: 9999 } }]
  },
  columnas: {
    bueno: [{ type: 'columnas', attrs: { anchos: [1, 2] }, content: [{ type: 'columna', content: [{ type: 'paragraph' }] }, { type: 'columna', content: [{ type: 'paragraph' }] }] }],
    hostil: [{ type: 'columnas', attrs: { anchos: ['1fr;background:url(x)', 1e9] }, content: [] }]
  },
  paginaLibre: {
    bueno: [{ type: 'paginaLibre', attrs: { fondo: 'taller/o/p/2.webp', titulo: 'Portada del capítulo', ancla: 'p-00ff00aa', objetos: [] } },
      { type: 'paginaLibre', attrs: { fondo: 'taller/o/pdf/p0003-aa.webp', pdf: 'taller/o/pdf/original-aa.pdf', pdfPagina: 3, sobra: true, objetos: [] } },
      { type: 'paginaLibre', attrs: { fondo: 'taller/o/p/1.webp', objetos: [
      { id: 'o-abcd1234', tipo: 'imagen', ruta: 'taller/o/i.webp', x: 10, y: 10, w: 40, h: 30, rot: 12, crop: { l: .1, t: 0, r: .2, b: 0 } },
      { id: 'o-abcd1235', tipo: 'texto', texto: 'Hola', x: 5, y: 5, w: 50, h: 10, tam: '14pt', color: '#123456' },
      { id: 'o-abcd1236', tipo: 'zona', nombre: 'Quiz', x: 5, y: 60, w: 50, h: 20 },
      { id: 'o-abcd1237', tipo: 'boton', texto: 'Copiar', accion: 'copiar', copia: 'Hola', x: 5, y: 80, w: 40, h: 7, fondo: '#123456', aspecto: { estilo: 'contorno', borde: 3, sombra: { tipo: 'suave' } } },
      { id: 'o-abcd1238', tipo: 'figura', forma: 'triangulo', variante: 'rectangulo', relleno: '#c9a227', borde: '#123456', grosor: 1.2, radio: 4, opacidad: 60, x: 10, y: 20, w: 30, h: 20, rot: 15 },
      { id: 'o-abcd123c', tipo: 'nota', x: 10, y: 5, w: 40, h: 8, marca: { type: 'citaBiblica', attrs: { r: 'JHN.13.3', x: 'Juan 13:3', rv: 'NVI' } } },
      { id: 'o-abcd123d', tipo: 'nota', x: 50, y: 5, w: 30, h: 8, marca: { type: 'definicion', attrs: { t: 'Ahavá', d: 'Amor que decide.' } } },
      { id: 'o-abcd123e', tipo: 'creditos', x: 12, y: 10, w: 76, h: 80, tam: '9pt', lugar: 'abajo', alinear: 'izquierda', anio: 2026, licencia: 'by-nc', lineas: ['titulo', 'derechos'], textos: { isbn: '978-0-306-40615-7', otras: 'uno\ndos' }, biblias: [{ v: 'rvr1960' }, { v: 'otra', texto: 'Su aviso', estilo: { cursiva: true, color: '#1a4f8a' } }], estilos: { todo: { fuente: 'Montserrat' }, titulo: { fuente: 'Young Serif', tam: '14pt', negrita: false } } },
      { id: 'o-abcd1239', tipo: 'figura', forma: 'plano', variante: 'cuadrante', borde: '#111111', grosor: .6, celdas: 8, cuadricula: true, x: 10, y: 50, w: 50, h: 30 }
    ] } }],
    hostil: [{ type: 'paginaLibre', attrs: { titulo: { x: 1 }, ancla: 'p-x" onload="y', objetos: [] } },
      { type: 'paginaLibre', attrs: { pdfPagina: { x: 1 }, sobra: '<script>', pdf: 'https://malo.com/x.pdf', objetos: [] } },
      { type: 'paginaLibre', attrs: { titulo: '<script>'.repeat(40), ancla: 'javascript:x' } },
      { type: 'paginaLibre', attrs: { fondo: 'https://malo.com/x.png', objetos: [
      { tipo: 'imagen', ruta: 'javascript:x', x: 'a', crop: { l: 9 } }, { tipo: 'script', texto: '<x>' },
      { tipo: 'texto', texto: '<script>', tam: '1pt;x', color: 'red;x:url(y)', fuente: 'x");}' },
      { tipo: 'boton', texto: '<b>', accion: 'x', enlace: 'javascript:alert(1)', copia: 5, fondo: 'url(x)' },
      { tipo: 'figura', forma: '<script>', variante: 'url(x)', relleno: 'url(#x)', borde: 'red;x:url(y)', grosor: 'Infinity', radio: -9, opacidad: 1e999, celdas: NaN, x: 'a', w: -5 },
      { tipo: 'figura', forma: 'plano', variante: '"><svg onload=x>', relleno: 'javascript:x', borde: '#12345g', grosor: 1e999, radio: 1e9, opacidad: -5, celdas: 1e9, cuadricula: 'url(x)', onclick: 'x', texto: '<script>', d: 'M0 0 url(x)', points: '0,0"><x>', w: 1e999, h: -1e999 },
      { tipo: 'creditos', x: 'a', w: 1e999, rot: 45, tam: '9pt;x', lugar: '"><x', alinear: 'url(x)', anio: 1e999, licencia: '__proto__', lineas: ['__proto__', 7], textos: { titulo: '<script>', web: 'javascript:alert(1)', isbn: { x: 1 } }, biblias: [{ v: 'constructor' }, { v: 'otra', texto: '<img onerror=x>', estilo: { color: 'url(x)' } }, 5], estilos: { titulo: { fuente: 'x");}', tam: '9px', negrita: 'si', color: 'red;x' }, constructor: { negrita: true } }, onclick: 'x' },
      { tipo: 'creditos', textos: JSON.parse('{"__proto__":{"isbn":"x"}}'), biblias: 'x', lineas: {} },
      { tipo: 'nota', x: -50, w: 1e999, h: 1e999, rot: 45, onclick: 'x', href: 'javascript:alert(1)', marca: { type: 'link', attrs: { href: 'javascript:alert(1)' } } },
      { tipo: 'nota', marca: { type: 'citaBiblica', attrs: { r: '"><script>', x: '<img onerror=x>' } } },
      { tipo: 'nota', marca: JSON.parse('{"type":"definicion","__proto__":{"t":"x"},"attrs":{"t":"<script>","d":"y","r":{"u":"javascript:x"}}}') },
      { tipo: 'figura', forma: 'triangulo', variante: { x: 1 }, relleno: ['#ffffff'], grosor: '5', radio: '1e9', opacidad: '50', rot: Infinity }
    ] } }]
  },
  boton: {
    bueno: [{ type: 'boton', attrs: { texto: 'Abrir', accion: 'enlace', enlace: 'https://fraterni.co/x', alinear: 'centro', fondo: '#123456', icono: { nombre: 'enlace' }, lado: 'der' } }, { type: 'boton', attrs: { texto: 'Copiar', accion: 'copiar', copia: 'Un prompt', icono: { nombre: 'copiar' }, lado: 'solo' } },
      { type: 'boton', attrs: { texto: 'Empezar', accion: 'enlace', enlace: 'https://fraterni.co/z', fondo: '#58cc02', color: '#ffffff', aspecto: { estilo: 'duolingo', borde: 2, bordeColor: '#112233', linea: 'punteado', radio: 8, negrita: true, opacidad: 80, sombra: { tipo: 'dura', auto: false, color: '#46a302' } }, suelto: { dx: 12.3, dy: -4, rot: 15 } } },
      { type: 'boton', attrs: { texto: 'Mio', accion: 'enlace', enlace: 'https://fraterni.co/y', icono: { propio: { caja: [0, 0, 24, 24], formas: [{ t: 'circle', cx: 12, cy: 12, r: 8, relleno: true }, { t: 'path', d: 'M4 4l16 16', trazo: 2, punta: 'round', union: 'round', transform: 'rotate(45 12 12)' }] } } } }],
    hostil: [{ type: 'boton', attrs: { texto: 'x', fondo: '#58cc02', aspecto: { estilo: 'url(x)', borde: 99999, bordeColor: 'red;x:url(y)', linea: '"><x', radio: '1e9;x', negrita: 'si', opacidad: -5, sombra: { tipo: 'url(x)', auto: 'x', color: 'expression(1)' }, onclick: 'x' }, suelto: { dx: 1e9, dy: '</style>', rot: Infinity } } },
      { type: 'boton', attrs: JSON.parse('{"texto":"x","aspecto":{"__proto__":{"estilo":"duolingo"},"sombra":{"__proto__":{"tipo":"dura"},"tipo":"dura","color":"#zzzzzz"}},"suelto":{"__proto__":{"dx":9},"rot":"9"}}') },
      { type: 'boton', attrs: { texto: 'x', aspecto: 'url(x)', suelto: [1, 2] } },
      { type: 'paginaLibre', attrs: { objetos: [{ tipo: 'boton', texto: 'x', aspecto: { estilo: 'duolingo', borde: 1e9, radio: -3, sombra: { tipo: 'dura', color: 'url(x)' } } }] } },
      { type: 'boton', attrs: { texto: 5, accion: 'borrar', enlace: 'javascript:alert(1)', copia: {}, fondo: 'red;x:url(y)', color: 7, alinear: 'url(x)', onclick: 'x', lado: 'url(x)', icono: { nombre: '__proto__' } } },
      { type: 'boton', attrs: { texto: 'x', icono: { propio: { caja: [0, 0, 'a', 24], formas: [{ t: 'circle', r: 1, relleno: true }] } } } },
      { type: 'boton', attrs: { texto: 'x', icono: { propio: { caja: [0, 0, 24, 24], formas: [
        { t: 'script', d: 'alert(1)' }, { t: 'image', href: 'javascript:alert(1)' }, { t: 'path', d: 'M0 0 url(javascript:x)', relleno: true },
        { t: 'path', d: 'M0 0L9 9', relleno: true, onload: 'alert(1)', transform: 'translate(0) url(x)', fill: 'url(#x)' }, { t: 'use', href: '#a' },
        { t: 'polygon', points: '0,0 1,1"><script>', relleno: true }, { t: 'rect', x: 'Infinity', y: 0, width: 1, height: 1, relleno: true }
      ] } } } }]
  },
  pasaje: {
    bueno: [{ type: 'pasaje', attrs: { texto: 'Porque de tal manera amó Dios al mundo,\nque ha dado a su Hijo unigénito', referencia: 'Juan 3:16' } }, { type: 'pasaje', attrs: { texto: 'שְׁמַע יִשְׂרָאֵל', referencia: 'Deuteronomio 6:4' } }],
    hostil: [{ type: 'pasaje', attrs: { texto: '<script>alert(1)</script>‮abc', referencia: { x: 1 }, onclick: 'x', dir: 'url(x)' } }]
  },
  subetapa: {
    bueno: [{ type: 'subetapa', attrs: { texto: 'Actividades' } }, { type: 'subetapa', attrs: { texto: 'Quiz' } }],
    hostil: [{ type: 'subetapa', attrs: { texto: '<script>alert(1)</script>'.repeat(5) + 'x'.repeat(100), onclick: 'x', dir: 'url(x)' } },
      { type: 'subetapa', attrs: { texto: { x: 1 } } },
      { type: 'columnas', attrs: { anchos: [1, 1] }, content: [{ type: 'columna', content: [{ type: 'subetapa', attrs: { texto: 'Dentro' } }] }, { type: 'columna', content: [{ type: 'paragraph' }] }] }]
  },
  formula: {
    bueno: [{ type: 'paragraph', content: [{ type: 'formula', attrs: { tex: '\\frac{a}{b}^2' } }] }, { type: 'formula', attrs: { tex: 'x^2' } }],
    hostil: [{ type: 'paragraph', content: [{ type: 'formula', attrs: { tex: '\\href{javascript:alert(1)}{x}\u0007', onclick: 'x' } }] }]
  },
  paginasPdf: {
    bueno: [{ type: 'paginasPdf', attrs: { pieza: 'p-1' } }],
    hostil: [{ type: 'paginasPdf', attrs: { pieza: '../../x' } }]
  },
  tabla: {
    bueno: [{ type: 'table', attrs: { pad: 2, borde: '1.5s#112233', descripcion: 'Horarios' }, content: [
      { type: 'tableRow', attrs: { alto: 12 }, content: [
        { type: 'tableHeader', attrs: { colwidth: [30], alinear: 'centro', fondo: '#eeeeee' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Día' }] }] },
        { type: 'tableHeader', attrs: { colspan: 2, colwidth: [40, 50], bb: '3s#c9a227' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lectura' }] }] }] },
      { type: 'tableRow', content: [
        { type: 'tableCell', attrs: { rowspan: 2, valign: 'centro', bt: 'n', br: '2d', bl: '0.75p#ff0000' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }] },
        { type: 'tableCell', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }] }] },
        { type: 'tableCell', content: [{ type: 'imagen', attrs: { ruta: 'taller/o/img/a.webp', alt: 'Icono', anchoPct: 40 } }, { type: 'boton', attrs: { texto: 'Abrir', accion: 'enlace', enlace: 'https://fraterni.co/x' } }] }] },
      { type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }] }
    ] }],
    hostil: [{ type: 'table', attrs: { pad: 'url(x)', borde: '9999s;x:url(y)', descripcion: '<script>alert(1)</script>'.repeat(30), onclick: 'x' }, content: [
      { type: 'tableRow', attrs: { alto: 1e9 }, content: [
        { type: 'tableCell', attrs: { colspan: 1e9, rowspan: -5, colwidth: ['1e999', NaN, 'url(x)'], alinear: 'url(x)', valign: '"><x', fondo: 'url(javascript:x)', pad: 1e9, bt: 'expression(1)', br: '5q#zzzzzz', bb: { x: 1 }, bl: ['1s'] }, content: [{ type: 'table', content: [{ type: 'tableRow' }] }, { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Titulo en celda' }] }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'suelto en la fila' }] },
        { type: 'tableCell', content: [{ type: 'boton', attrs: { texto: 'x', suelto: { dx: 5, dy: 5, rot: 0 } } }, { type: 'paginaLibre', attrs: { objetos: [] } }] }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'suelto en la tabla' }] },
      { type: 'tableRow', content: Array.from({ length: 60 }, () => ({ type: 'tableCell', attrs: { colspan: 9 } })) },
      ...Array.from({ length: 60 }, () => ({ type: 'tableRow' }))
    ] }, { type: 'tableRow', content: [{ type: 'tableCell' }] }, { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'celda suelta' }] }] }]
  }
};
