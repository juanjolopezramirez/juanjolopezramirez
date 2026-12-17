/* =============================================================
   LA ESTANTERIA DE «LIBROS» QUE SE PASA DE LADO (components/Biblioteca.astro)
   Aprobada el 2026-11-30 (pendientes/recursos-estanteria/, prototipo v2): la misma
   fisica del prototipo, puesta en el sitio. Las cuentas son puras y tienen prueba
   (scripts/biblioteca.js: repartirBahias, filaPara, goma, cercano, proyectar,
   velocidad, decidirGesto, ruedaSeSuelta, pasoMuelle); aqui solo se mide y se pinta.
   Lo baja site.js con import() solo en la pagina que lo tiene.

   UNA BAHIA POR TEMA (todos los de SECCIONES; el que aun no tiene libros lleva su
   letrero «Pronto»). La del centro se ve de frente; las de los lados giran un poco y
   quedan en penumbra (la placa no: su texto se sigue leyendo). Se pasa:
     · con el dedo o el raton (arrastrar, con inercia) y un MUELLE que la deja en su
       sitio; un salto largo llega casi sin rebote;
     · con las flechas de abajo, con ← → Inicio y Fin (con el foco en la estanteria),
       con el panel de los temas (el boton «Temas»), y con el Tab: el libro que recibe el foco DEL
       TECLADO trae su bahia (un clic no la mueve: el libro de una bahia de lado se
       abre donde esta);
     · con la rueda o el trackpad DE LADO (o Mayus + rueda). La rueda de arriba abajo
       NUNCA se queda: es de la pagina (y de sus saltos de pantalla).

   UNA O DOS TABLAS. Una bahia cuyos libros caben en una tabla es un mueble de UNA
   tabla (mas bajo); dos solo cuando hacen falta; y lo que no cabe en dos sigue en la
   bahia de al lado («Más libros de este tema.»). Todas se apoyan en la misma linea
   del suelo. La lampara cuelga sobre la del centro, a su altura.

   CABE EN UNA PANTALLA si se puede: el alto de las tablas sale del alto que queda
   (primero para una tabla; si algun tema necesita dos, para dos). Si no cabe ni con
   las tablas mas bajas (zoom, telefono tumbado, ventana baja), la seccion crece y la
   pagina se desplaza: nada se recorta (la ventana pide su alto minimo en el CSS).

   SOLO SE MUEVE CUANDO HACE FALTA: el bucle de fotogramas se apaga al asentarse; con
   la pestaña escondida salta al final; las bahias lejanas no se repintan; la lampara
   respira dos veces y se para (y no respira mientras se mueve o fuera de la vista).
   Con movimiento reducido todo llega de golpe y sin giros.

   PARA QUIEN NO VE: cada bahia es un grupo con nombre («2 de 9: Teología») y, al
   asentarse en otra por las flechas, el teclado o el panel de los temas, una region
   `role="status"` lo dice (no al cargar, ni cuando la trae el foco: eso ya lo dice
   el propio libro). */
import { repartirBahias, filaPara, goma, cercano, proyectar, velocidad, decidirGesto, ruedaSeSuelta, pasoMuelle, asentada } from './biblioteca.js';
import { estanteria } from './estanteria-puente.js';
import { DURACION_ADORNO } from '../data/adornos.js';

const d = document;

export function initEstanteria() {
  const caja = d.querySelector('[data-estanteria]');
  if (!caja) return;
  const seccion = caja.closest('[data-biblioteca]') || caja.parentElement;
  const ventana = caja.querySelector('[data-estanteria-ventana]');
  const carril = caja.querySelector('.estanteria__carril');
  const anuncio = caja.querySelector('[data-anuncio]');
  const mandos = caja.querySelector('[data-estanteria-mandos]');
  const posEl = caja.querySelector('[data-pos]');
  const totalEl = caja.querySelector('[data-total]');
  const plantilla = caja.querySelector('template[data-sigue-plantilla]');
  const flechas = [...caja.querySelectorAll('[data-ir]')];
  const temasCaja = seccion.querySelector('[data-estanteria-temas]');
  const temasBoton = temasCaja ? temasCaja.querySelector('[data-temas-boton]') : null;
  const temasPanel = temasCaja ? temasCaja.querySelector('[data-temas-panel]') : null;
  const chips = temasPanel ? [...temasPanel.querySelectorAll('[data-tema-id]')] : [];
  const cabeza = seccion.querySelector('.biblio__cabeza');
  if (!ventana || !carril || !plantilla || flechas.length !== 2) {
    caja.classList.add('sin-carrusel');
    return;
  }
  const reducido = matchMedia('(prefers-reduced-motion: reduce)');
  const textoDe = caja.getAttribute('data-etiqueta') || '{i} / {n}: {tema}';
  const textoMas = caja.getAttribute('data-etiqueta-mas') || '';

  /* Cada tema con todo lo suyo (cabecera, lomos, separador de revistas o letrero), para volver a repartir */
  const temas = [...carril.children].map((b) => ({ bahia: b, items: [...b.querySelector('.bahia__fila').children] }));
  if (!temas.length) return;
  /* El separador de las revistas va siempre pegado a la primera revista: nunca queda solo al final de una tabla */
  const pegados = temas.map(({ items }) => items.flatMap((it, i) => (it.classList.contains('bahia__separador') ? [i] : [])));
  const placas = temas.map((t) => t.bahia.querySelector('.placa')).filter(Boolean);
  let bahias = temas.map((t) => t.bahia);
  let posiciones = [], centro = 0, paso = 1;
  let idx = 0, x = 0, v = 0, objetivo = 0;
  let cuadro = 0, cuadroPinta = 0, antes = 0, anunciado = -1, marcado = -1;
  let arrastre = null, recienArrastrado = false;
  let ultimaClave = '';
  const anchosGuardados = new Map();   // los anchos de cada pieza, por alto de tabla

  /* Con JavaScript se ve el boton de los temas y, con dos bahias o mas, las flechas */
  if (temasCaja && temasBoton && temasPanel && chips.length >= 2) temasCaja.hidden = false;
  if (mandos) mandos.hidden = temas.length < 2;

  const px = (prop) => parseFloat(getComputedStyle(caja).getPropertyValue(prop)) || 0;
  const ancho = (el) => { const s = getComputedStyle(el); return parseFloat(s.width) + parseFloat(s.marginLeft) + parseFloat(s.marginRight); };

  /* Reparte las piezas de cada tema en sus bahias. Primero escribe (todo vuelve a su
     bahia), despues lee todos los anchos de una vez y al final escribe las bahias.
     Devuelve si alguna necesita dos tablas. */
  function repartir() {
    carril.querySelectorAll('.bahia--sigue').forEach((b) => b.remove());
    temas.forEach(({ bahia, items }) => {
      const f = bahia.querySelector('.bahia__fila');
      items.forEach((it) => f.appendChild(it));
      bahia.dataset.tablas = '2';
    });
    const sigueW = px('--cabecera-sigue-w');
    const fila0 = temas[0].bahia.querySelector('.bahia__fila');
    const fs = getComputedStyle(fila0);
    const util = fila0.clientWidth - parseFloat(fs.paddingLeft) - parseFloat(fs.paddingRight) + 0.5;
    const clave = getComputedStyle(caja).getPropertyValue('--fila').trim() + '|' + sigueW;
    let anchos = anchosGuardados.get(clave);
    if (!anchos) {
      /* El letrero «Pronto» lleva margen automatico (se va al medio de la tabla): su margen no cuenta */
      anchos = temas.map(({ items }) => items.map((it) => (it.classList.contains('bahia__pronto') ? parseFloat(getComputedStyle(it).width) + 10 : ancho(it))));
      /* El letrero «Revistas» corre bajo las revistas. Si hay pocas (o es una sola) puede ser mas
         largo que el separador y su primera revista juntos: ese sobrante se le suma al separador,
         para que al repartir nunca se salga de la tabla ni pise el marco del mueble. */
      temas.forEach(({ items }, k) => pegados[k].forEach((i) => {
        const rotulo = items[i].querySelector('.bahia__separador-rotulo');
        if (!rotulo) return;
        const necesita = rotulo.offsetLeft + rotulo.offsetWidth;
        const cabe = anchos[k][i] + (anchos[k][i + 1] || 0);
        if (necesita > cabe) anchos[k][i] += Math.ceil(necesita - cabe);
      }));
      anchosGuardados.set(clave, anchos);
    }
    const planes = temas.map((_, k) => repartirBahias(anchos[k], util, sigueW, pegados[k]));
    const nuevas = [];
    temas.forEach(({ bahia, items }, k) => {
      planes[k].forEach((p, j) => {
        let b = bahia;
        if (j > 0) {
          b = plantilla.content.firstElementChild.cloneNode(true);
          b.dataset.tema = bahia.dataset.tema;
          b.dataset.nombre = bahia.dataset.nombre;
          b.querySelector('[data-sigue-nombre]').textContent = bahia.dataset.nombre;
          const f = b.querySelector('.bahia__fila');
          p.indices.forEach((i) => f.appendChild(items[i]));
        }
        b.dataset.tablas = String(p.tablas);
        nuevas.push(b);
      });
    });
    nuevas.forEach((b) => carril.appendChild(b));
    bahias = nuevas;
    const n = bahias.length;
    bahias.forEach((b, i) => {
      const mas = b.classList.contains('bahia--sigue') && textoMas ? ', ' + textoMas : '';
      b.setAttribute('aria-label', textoDe.replace('{i}', String(i + 1)).replace('{n}', String(n)).replace('{tema}', b.dataset.nombre || '') + mas);
      b._velo = b.querySelector('.bahia__velo');
      b._op = null; b._lejos = null; b._incl = null; b._will = null;
    });
    if (totalEl) totalEl.textContent = String(n);
    if (mandos) mandos.hidden = n < 2;
    return planes.some((pl) => pl.some((p) => p.tablas === 2));
  }

  /* Lo que mide el mueble sin sus tablas */
  const fijo = () => px('--lampara-h') + px('--rotulo-h') + px('--cornisa') + px('--marco-top') + px('--zocalo-h') + px('--aire-bajo');
  /* El alto que le queda a la ventana si la seccion mide una pantalla */
  function disponible() {
    const s = getComputedStyle(seccion);
    let total = parseFloat(s.minHeight);
    if (!Number.isFinite(total) || total <= 0) total = Math.max(520, innerHeight);
    const usado = (parseFloat(s.paddingTop) || 0) + (parseFloat(s.paddingBottom) || 0)
      + (cabeza ? cabeza.getBoundingClientRect().height : 0)
      + (mandos && !mandos.hidden ? mandos.getBoundingClientRect().height : 0);
    return total - usado;
  }

  /* Mide y reparte. Devuelve false si nada cambio (no hace falta repintar). */
  function medir(forzar = false) {
    /* La placa cuelga sobre cada bahia: su sitio se mide (texto grande, otra letra, una linea mas) */
    caja.style.removeProperty('--rotulo-h');
    let cabezaH = px('--rotulo-h');
    const alto = Math.max(0, ...placas.map((p) => p.offsetHeight));
    if (alto > 0) { cabezaH = Math.ceil(alto + px('--cuerda-h') + 13); caja.style.setProperty('--rotulo-h', cabezaH + 'px'); }
    const libre = disponible();
    const clave = [Math.round(libre), ventana.clientWidth, cabezaH].join('|');
    if (!forzar && clave === ultimaClave) return false;
    ultimaClave = clave;
    let fila = filaPara(libre, fijo(), 1);
    caja.style.setProperty('--fila', fila + 'px');
    let dos = repartir();
    if (dos) {
      fila = filaPara(libre, fijo(), 2);
      caja.style.setProperty('--fila', fila + 'px');
      dos = repartir();
    }
    caja.style.setProperty('--tablas-max', dos ? '2' : '1');
    centro = ventana.clientWidth / 2;
    posiciones = bahias.map((b) => b.offsetLeft + b.offsetWidth / 2);
    paso = bahias.length > 1 ? posiciones[1] - posiciones[0] : 1;
    marcado = -1;
    return true;
  }

  const destino = (i) => centro - posiciones[i];
  const masCercana = (xx) => cercano(posiciones, centro, xx);
  const estirar = (xx) => goma(xx, destino(0), destino(bahias.length - 1));

  const moviendo = (si) => { if (caja.classList.contains('is-moviendo') !== si) caja.classList.toggle('is-moviendo', si); };

  /* Pinta: el carril se corre; cada bahia cercana gira un poco segun lo lejos que esta
     del centro. Solo se escribe lo que cambia, y las lejanas una vez. */
  function pinta() {
    cuadroPinta = 0;
    carril.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    const tres = !reducido.matches;
    const vaiven = tres ? Math.max(-2.5, Math.min(2.5, -v * 0.0016)) : 0;
    /* los libros se mecen un poco cuando la estanteria se mueve: solo en las bahias de cerca */
    const inclina = tres ? Math.round(Math.max(-3, Math.min(3, -v * 0.0022)) * 10) / 10 : 0;
    /* en el telefono la bahia de al lado casi no se hunde: asi asoma su canto */
    const hondo = centro < 350 ? 0.25 : 1;
    const giro = (dd, ad, extra) => `perspective(1400px) rotateY(${(Math.max(-15, Math.min(15, -dd * 11)) + extra).toFixed(2)}deg) translateZ(${(-ad * 60 * hondo).toFixed(1)}px) scale(${(1 - Math.min(ad, 1) * 0.05 * hondo).toFixed(3)})`;
    for (let i = 0; i < bahias.length; i++) {
      const b = bahias[i];
      const dd = (posiciones[i] + x - centro) / paso;
      const a = Math.abs(dd);
      if (a > 2.5) {
        if (b._lejos !== tres) {
          b._lejos = tres;
          b.style.transform = tres ? giro(Math.sign(dd) * 2.5, 2.2, 0) : '';
          velo(b, 0.6); quieto(b, ''); mecer(b, null);
        }
        continue;
      }
      b._lejos = null;
      const ad = Math.min(a, 2.2);
      b.style.transform = tres ? giro(dd, ad, vaiven) : '';
      velo(b, Math.round(Math.min(ad, 1.2) * 50) / 100);
      quieto(b, tres ? 'transform' : '');
      mecer(b, a < 1.3 ? inclina : null);
    }
  }
  const velo = (b, o) => { if (b._velo && b._op !== o) { b._op = o; b._velo.style.opacity = String(o); } };
  const quieto = (b, w) => { if (b._will !== w) { b._will = w; b.style.willChange = w; } };
  const mecer = (b, g) => {
    if (b._incl === g) return;
    b._incl = g;
    if (g === null) b.style.removeProperty('--inclina'); else b.style.setProperty('--inclina', g + 'deg');
  };
  const pintaLuego = () => { if (!cuadroPinta) cuadroPinta = requestAnimationFrame(pinta); };

  /* El muelle: lleva la estanteria a su sitio, con un poco de rebote */
  const RIGIDEZ = 190;
  let ROCE = 2 * Math.sqrt(RIGIDEZ) * 0.66;
  function fotograma(t) {
    cuadro = 0;
    [x, v] = pasoMuelle(x, v, objetivo, (t - antes) / 1000, RIGIDEZ, ROCE);
    antes = t;
    pinta();
    if (asentada(x, v, objetivo)) { x = objetivo; v = 0; pinta(); asentado(); return; }
    cuadro = requestAnimationFrame(fotograma);
  }
  const anima = () => { moviendo(true); if (!cuadro) { antes = performance.now(); cuadro = requestAnimationFrame(fotograma); } };
  const para = () => { if (cuadro) cancelAnimationFrame(cuadro); cuadro = 0; };

  function marca() {
    if (idx === marcado) return;
    marcado = idx;
    if (posEl) posEl.textContent = String(idx + 1);
    const tema = bahias[idx].dataset.tema;
    chips.forEach((c) => c.setAttribute('aria-current', String(c.getAttribute('data-tema-id') === tema)));
    flechas[0].setAttribute('aria-disabled', String(idx === 0));
    flechas[1].setAttribute('aria-disabled', String(idx === bahias.length - 1));
    /* la lampara cuelga sobre la bahia del centro, a su altura (su sitio en la ventana, sin el giro) */
    const b = bahias[idx];
    /* el carril (con su transform) es el offsetParent de las bahias en unos navegadores y no en otros */
    /* donde empieza el mueble (debajo de su placa colgada) */
    const rotulo = px('--rotulo-h');
    caja.style.setProperty('--tope-centro', (b.offsetTop + (b.offsetParent === carril ? carril.offsetTop : 0) + rotulo) + 'px');
    caja.style.setProperty('--alto-centro', (b.offsetHeight - rotulo) + 'px');
  }
  let silencioso = false;
  function asentado() {
    moviendo(false);
    caja.dispatchEvent(new CustomEvent('estanteria:quieta', { bubbles: true }));
    if (anunciado === idx) return;
    anunciado = idx;
    if (!silencioso && anuncio) anuncio.textContent = bahias[idx].getAttribute('aria-label') || '';
  }
  function ir(i, { instante = false, silencio = false } = {}) {
    idx = Math.max(0, Math.min(bahias.length - 1, i));
    objetivo = destino(idx);
    silencioso = silencio;
    ROCE = 2 * Math.sqrt(RIGIDEZ) * (Math.abs(objetivo - x) > paso * 1.6 ? 0.9 : 0.66);
    marca();
    if (instante || reducido.matches || d.hidden) { para(); x = objetivo; v = 0; pinta(); asentado(); }
    else anima();
  }
  const bahiaDe = (el) => (el && el.closest ? el.closest('.bahia') : null);

  /* ---- arrastrar (raton y dedo), con inercia. Un solo puntero: el segundo dedo no cuenta ---- */
  ventana.addEventListener('pointerdown', (e) => {
    if (arrastre || !e.isPrimary || e.button !== 0 || bahias.length < 2) return;
    arrastre = { id: e.pointerId, x0: e.clientX, y0: e.clientY, base: 0, activo: false, muestras: [] };
  });
  const suelta = (e) => {
    const a = arrastre;
    if (!a || e.pointerId !== a.id) return;
    arrastre = null;
    if (!a.activo) return;
    caja.classList.remove('is-arrastrando');
    recienArrastrado = true;
    setTimeout(() => { recienArrastrado = false; }, 80);
    if (cuadroPinta) { cancelAnimationFrame(cuadroPinta); cuadroPinta = 0; }
    if (reducido.matches) { v = 0; ir(masCercana(x)); return; }
    /* La inercia decide hasta donde llega: se proyecta el impulso y se busca la bahia mas cercana */
    ir(masCercana(proyectar(x, v)));
  };
  ventana.addEventListener('pointermove', (e) => {
    const a = arrastre;
    if (!a || e.pointerId !== a.id) return;
    /* el boton se solto fuera de la ventana sin avisar */
    if (e.pointerType === 'mouse' && e.buttons === 0) { suelta(e); return; }
    const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
    if (!a.activo) {
      const gesto = decidirGesto(dx, dy);
      if (gesto === 'nada') return;
      if (gesto === 'pagina') { arrastre = null; return; }   // va de arriba abajo: es la pagina
      a.activo = true;
      try { ventana.setPointerCapture(e.pointerId); } catch (err) { /* el puntero ya no esta */ }
      caja.classList.add('is-arrastrando');
      cerrarTemas(false);                                  // la estanteria se mueve: el panel de temas se cierra
      moviendo(true);
      para();
      a.base = x - dx;
    }
    x = estirar(a.base + dx);
    a.muestras.push([e.timeStamp, e.clientX]);
    if (a.muestras.length > 8) a.muestras.shift();
    v = velocidad(a.muestras);
    const k = masCercana(x);
    if (k !== idx) { idx = k; marca(); }
    pintaLuego();
  });
  ventana.addEventListener('pointerup', suelta);
  ventana.addEventListener('pointercancel', suelta);
  ventana.addEventListener('dragstart', (e) => e.preventDefault());
  /* El clic que cierra un arrastre no abre el libro que quedo debajo */
  ventana.addEventListener('click', (e) => {
    if (recienArrastrado) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  /* ---- LOS ADORNOS SON JUGUETES (ronda 4): al tocar uno —o con Enter o Espacio— hace lo suyo una vez
     (biblioteca.css: «Los adornos se mueven»). Solo el de la bahia del centro: el de una bahia de lado
     primero la trae. Un arrastre que empieza en un adorno mueve la estanteria y su clic ya se tiro arriba
     (`recienArrastrado`). Mientras se mueve no se vuelve a empezar; al terminar no queda nada corriendo. ---- */
  const jugar = (boton) => {
    if (boton.classList.contains('is-jugando')) return;
    boton.classList.add('is-jugando');
    clearTimeout(boton._fin);
    boton._fin = setTimeout(() => boton.classList.remove('is-jugando'), DURACION_ADORNO);
  };
  carril.addEventListener('click', (e) => {
    const boton = e.target.closest && e.target.closest('.adorno');
    if (!boton || !carril.contains(boton)) return;
    const i = bahias.indexOf(bahiaDe(boton));
    if (i < 0) return;
    if (i !== idx) { cerrarTemas(false); ir(i); return; }
    jugar(boton);
  });

  /* ---- la rueda y el trackpad: SOLO de lado (o Mayus + rueda). De arriba abajo, la pagina. ---- */
  let ruedaFin = 0, ruedaBloqueo = 0;
  ventana.addEventListener('wheel', (e) => {
    if (bahias.length < 2 || e.ctrlKey) return;
    const deLado = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!deLado && !e.shiftKey) return;                    // la rueda de siempre baja la pagina
    let dd = deLado ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) dd *= 32;
    else if (e.deltaMode === 2) dd *= ventana.clientWidth;
    if (ruedaSeSuelta(dd, idx, bahias.length, x, destino(0), destino(bahias.length - 1))) return;
    e.preventDefault();
    e.stopPropagation();                                   // los saltos de pantalla (initDiapositivas) no lo ven
    const muesca = e.deltaMode !== 0 || (e.shiftKey && !deLado && Math.abs(dd) >= 40);
    if (muesca) {
      if (e.timeStamp < ruedaBloqueo) return;
      ruedaBloqueo = e.timeStamp + 320;
      cerrarTemas(false);
      ir(idx + Math.sign(dd));
      return;
    }
    para();
    moviendo(true);
    cerrarTemas(false);
    x = estirar(x - dd);
    v = -dd * 40;
    const k = masCercana(x);
    if (k !== idx) { idx = k; marca(); }
    pintaLuego();
    clearTimeout(ruedaFin);
    ruedaFin = setTimeout(() => { v *= 0.3; ir(masCercana(proyectar(x, v, 0.08))); }, 140);
  }, { passive: false });

  /* ---- flechas, teclado, temas y foco ---- */
  /* Al llegar al final la flecha no se apaga (`disabled` tiraria el foco): dice que no hay mas */
  flechas.forEach((f) => f.addEventListener('click', () => {
    if (f.getAttribute('aria-disabled') === 'true') return;
    cerrarTemas(false);                                    // el foco esta en la flecha: se queda ahi
    ir(idx + Number(f.getAttribute('data-ir')));
  }));
  ventana.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || bahias.length < 2) return;
    const salto = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    let destinoI = null;
    if (salto) destinoI = idx + salto;
    else if (e.key === 'Home') destinoI = 0;
    else if (e.key === 'End') destinoI = bahias.length - 1;
    if (destinoI === null) return;
    e.preventDefault();
    e.stopPropagation();                                   // Inicio y Fin no saltan la pagina entera
    const llega = Math.max(0, Math.min(bahias.length - 1, destinoI));
    cerrarTemas(false);                                    // el foco esta en la estanteria: se queda ahi
    /* si el foco estaba en un libro de la bahia que se va, vuelve a la ventana */
    if (d.activeElement !== ventana && bahiaDe(d.activeElement) !== bahias[llega]) ventana.focus({ preventScroll: true });
    ir(llega);
  });
  const irATema = (tema, opciones) => {
    const i = bahias.findIndex((b) => b.dataset.tema === tema);
    if (i >= 0) ir(i, opciones);
  };
  /* ---- EL PANEL DE LOS TEMAS (un boton que se abre y se cierra: aria-expanded) ----
     Al abrir, el foco entra en el tema actual; Escape, o tocar fuera, lo cierra y el foco vuelve al
     boton; tocar un tema lleva a su bahia con el muelle y cierra el panel. */
  const abierto = () => !!temasPanel && !temasPanel.hidden;
  const cerrarTemas = (devolver = true) => {
    if (!abierto()) return;
    temasPanel.hidden = true;
    temasBoton.setAttribute('aria-expanded', 'false');
    if (devolver) temasBoton.focus({ preventScroll: true });
  };
  const abrirTemas = () => {
    temasPanel.hidden = false;
    temasBoton.setAttribute('aria-expanded', 'true');
    const actual = chips.find((c) => c.getAttribute('aria-current') === 'true') || chips[0];
    if (actual) actual.focus({ preventScroll: true });
  };
  if (temasBoton && temasPanel) {
    temasBoton.addEventListener('click', () => (abierto() ? cerrarTemas() : abrirTemas()));
    temasCaja.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && abierto()) { e.preventDefault(); e.stopPropagation(); cerrarTemas(); }
    });
    d.addEventListener('pointerdown', (e) => { if (abierto() && !temasCaja.contains(e.target)) cerrarTemas(false); });
    /* el foco sale del panel (Tab despues del ultimo tema): se cierra sin robarle el foco a nadie */
    temasCaja.addEventListener('focusout', (e) => { if (abierto() && e.relatedTarget && !temasCaja.contains(e.relatedTarget)) cerrarTemas(false); });
  }
  chips.forEach((c) => c.addEventListener('click', () => {
    irATema(c.getAttribute('data-tema-id'));
    cerrarTemas();
  }));
  /* Con Tab (el foco DEL TECLADO), el libro que lo recibe trae su bahia, sin anunciarlo:
     el lector de pantalla ya dice el libro. Un clic no la mueve. */
  ventana.addEventListener('focusin', (e) => {
    ventana.scrollLeft = 0;
    const b = bahiaDe(e.target);
    if (!b) return;
    let teclado = true;
    try { teclado = e.target.matches(':focus-visible'); } catch (err) { /* navegador sin :focus-visible */ }
    if (!teclado) return;
    const i = bahias.indexOf(b);
    if (i >= 0 && i !== idx) ir(i, { silencio: true });
  });

  /* ---- arranque, tamaño y pestaña escondida ---- */
  const libroDeHash = () => {
    let h = '';
    try { h = decodeURIComponent(location.hash.slice(1)).toLowerCase(); } catch (err) { return null; }
    return /^[a-z][a-z0-9]*$/.test(h) ? h : null;
  };
  const enlaceDe = (id) => (id ? carril.querySelector(`a[data-libro="${id}"]`) : null);   // id validado: una palabra
  const bahiaDeLibro = (id) => { const a = enlaceDe(id); return a ? bahias.indexOf(bahiaDe(a)) : -1; };

  caja.classList.add('is-js');
  /* Los adornos nacen apagados (sin foco ni nombre: sin el carrusel no harian nada); aqui se encienden */
  carril.querySelectorAll('.adorno[data-adorno-apagado]').forEach((a) => {
    a.removeAttribute('tabindex');
    a.removeAttribute('aria-hidden');
    a.removeAttribute('data-adorno-apagado');
  });
  medir(true);
  const inicio = Math.max(0, bahiaDeLibro(libroDeHash()));
  anunciado = inicio;                                      // al cargar no se anuncia nada
  ir(inicio, { instante: true });

  /* Se vuelve a medir quedandose en la misma bahia: la del libro con el foco, o la del
     libro de la direccion, o la del mismo tema */
  const remedir = (forzar = false) => {
    const tema = bahias[idx] && bahias[idx].dataset.tema;
    const enfocado = d.activeElement && d.activeElement.closest ? d.activeElement.closest('a[data-libro]') : null;
    if (!medir(forzar)) return;
    let i = enfocado ? bahias.indexOf(bahiaDe(enfocado)) : -1;
    if (i < 0) i = bahiaDeLibro(libroDeHash());
    if (i < 0) i = bahias.findIndex((b) => b.dataset.tema === tema);
    anunciado = Math.max(0, i);
    ir(Math.max(0, i), { instante: true, silencio: true });
    if (enfocado && d.activeElement !== enfocado && enfocado.isConnected) enfocado.focus({ preventScroll: true });
  };
  let reajuste = 0;
  const luego = () => { clearTimeout(reajuste); reajuste = setTimeout(() => remedir(), 120); };
  addEventListener('resize', luego);
  if (typeof ResizeObserver === 'function' && cabeza) new ResizeObserver(luego).observe(cabeza);
  d.addEventListener('visibilitychange', () => {
    if (d.hidden) { para(); x = objetivo; v = 0; pinta(); moviendo(false); }
  });
  reducido.addEventListener('change', () => { ultimaClave = ''; remedir(true); });
  /* Las letras de la casa cambian lo que mide la placa (en el telefono): solo si aun no habian llegado */
  if (d.fonts && d.fonts.status !== 'loaded') d.fonts.ready.then(() => { anchosGuardados.clear(); remedir(true); });
  /* Fuera de la vista, la lampara no respira */
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver((es) => es.forEach((en) => caja.classList.toggle('is-fuera', !en.isIntersecting))).observe(caja);
  }

  estanteria.hay = true;
  estanteria.irALibro = (id, { instante = false } = {}) => {
    const limpio = typeof id === 'string' && /^[a-z][a-z0-9]*$/.test(id) ? id : null;
    const i = bahiaDeLibro(limpio);
    if (i < 0) return null;
    ir(i, { instante });
    return enlaceDe(limpio);
  };
  estanteria.irATema = irATema;
  estanteria.quieta = () => !arrastre && !cuadro && !cuadroPinta;
}
