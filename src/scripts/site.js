/* =============================================================
   site.js — todo el comportamiento del cliente, en un solo sitio.

   Ojo: el TEXTO ya no se cambia aqui. Astro lo escribe en el
   servidor, un idioma por URL. Este archivo solo se ocupa de:
     · abrir y cerrar menu, hoja de plataformas y glosario
     · el selector de idioma (que ahora navega, no traduce)
     · las animaciones de entrada
   ============================================================= */
import { TERMS } from '../i18n/terms.js';
import { CARDS, GLOSS } from '../i18n/term-cards.js';
import { DEEP } from '../i18n/term-book.js';
import { BOOKS } from '../data/books.js';
import { VIDEOS } from '../data/videos.js';
import { UI, META } from '../i18n/ui.js';
import { idDeHash, leerUltimo, guardarUltimo, variante, ola, coincide, normalizar, enlaceCorto, enlaceVisible, colorLomo, TONOS } from './biblioteca.js';
import { estiloLomoLector, limpiarLomoEdicion } from './lector/lomo.js';
import { LIBROS, TIPOS, SECCIONES } from '../data/biblioteca.js';
/* Las ayudas para recorrer un libro largo (Volver, la barra, Contenido, RePag/AvPag): una sola cuenta, en scripts/lector/ */
import { barraDePliego, etiquetaDeHoja, hojaDelContenido, idiomaDelLector, leerPagina, numeracion, otraEdicion, paginasDe, pliegoALaVuelta, pliegoDe, rotuloDeVuelta } from './lector/pliegos.js';
import { crearRecorrido } from './lector/recorrido.js';
import { pestanaElegida, pestanasQueHay } from './lector/pestanasIndice.js';
/* La estanteria de «Libros» que se pasa de lado (Recursos): lo que se le puede pedir. El
   carrusel (scripts/estanteria.js) se baja con import() solo donde hay estanteria. */
import { estanteria } from './estanteria-puente.js';
import { armarGemelo, botonDeEnlace, caraDibujable, crearPulsador, fuenteDeBoton, GEMELOS_MAX, pareceBoton, rotuloCopiado } from './lector/gemeloBoton.js';
import { nombreDeBoton } from './lector/efectoBoton.js';
import { almacenDisponible, claveRecursos, claveValida, crearMarcadores, decirHoja, nombreDeHoja, opcionesDeMarca, rotuloDeCinta } from './lector/marcadores.js';
import { datosParaCompartir, enlacesParaCompartir, textoParaCompartir } from './lector/compartir.js';
import { tapaMsDe, limpiarApertura } from './lector/apertura.js';
import { abrirEnDestino, anclaDeLibro, conDestino, destinoDeHoja, indiceDeDestino, leerDestino, parametrosDe } from './lector/destino.js';
/* Las notas (lector/notaEnPdf.js), el indice (lector/indiceLector.js) y la hoja de la nota (lector/hojaNota.js) NO van aqui:
   traen la tabla de la Biblia y solo hacen falta en un libro que las use. Se piden con import() la primera vez. */
/* El salto al hiperespacio va DENTRO (1.3 KB): traerlo al pulsar lo hacia arrancar tarde
   en el telefono, y el salto se veia a trompicones. */
import { saltar as lanzarSalto, calentar as calentarSalto } from './portal/salto.js';

const d = document;
const lang = d.documentElement.lang || 'es';
const t = (k) => (UI[lang] && UI[lang][k]) || UI.en[k] || k;

/* Bloquear el scroll deja un style="" vacio; se retira al soltar.

   Se cuenta en vez de encenderse y apagarse porque las hojas se apilan:
   la de las cuentas se abre desde la de las plataformas, y al cerrar la
   de encima el scroll tiene que seguir bloqueado por la de debajo. */
let locks = 0;
function lockScroll(on) {
  locks = Math.max(0, locks + (on ? 1 : -1));
  if (locks > 0) { d.body.style.overflow = 'hidden'; return; }
  d.body.style.removeProperty('overflow');
  if (!d.body.getAttribute('style')) d.body.removeAttribute('style');
}

/* ---------- Cabecera ----------------------------------------
   En escritorio la cabecera flota transparente sobre el hero. En
   cuanto la pagina se mueve, vuelve a ponerse el pinar detras para
   que la pastilla no quede suelta sobre la seccion de hueso.      */
function initHeader() {
  const header = d.querySelector('.site-header');
  if (!header) return;
  const hero = d.querySelector('.hero');
  let ticking = false;

  const sync = () => {
    const moved = scrollY > 24;
    header.classList.toggle('is-scrolled', moved);
    /* Tambien en la raiz: hay cosas fuera de la cabecera —el boton de
       movil— que quieren saber si la pagina ya se movio. */
    d.documentElement.classList.toggle('is-scrolled', moved);

    /* La firma espera a que el nombre grande salga de pantalla. Sin hero
       —las paginas interiores— no hay nada que esperar. */
    header.classList.toggle('is-past-hero', !hero || scrollY > hero.offsetHeight * 0.6);

    ticking = false;
  };
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(sync);
  }, { passive: true });
  sync();
}

/* ---------- El campo verde ----------------------------------
   La UNICA logica que mueve el fondo. No anima elementos: mueve el
   degradado, escribiendo tres variables que el CSS usa para colocar y
   dimensionar la masa de luz.

   Va con senos y no con fotogramas a proposito. Un seno frena solo al
   llegar a los extremos y cambia de sentido sin canto — es el easing,
   no algo aplicado encima. Y como los tres van a periodos que no encajan
   entre si, el conjunto no vuelve nunca a repetirse igual.

   Los margenes de movimiento no estan aqui: los declara el CSS, que es
   quien sabe si estamos en movil o en escritorio. Este bucle solo los
   lee y se mueve dentro de ellos.                                     */
function initFieldGlow() {
  const field = d.querySelector('.hero__field, .phero__field, .cpage__field');
  if (!field) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const TAU = Math.PI * 2;
  let cfg, raf = 0, last = 0, onScreen = true;
  let mx = 0, my = 0, tmx = 0, tmy = 0;

  /* El CSS manda: aqui solo se leen los limites que haya puesto para
     este ancho de pantalla. Se relee al cambiar de tamano. */
  const readCfg = () => {
    const cs = getComputedStyle(field);
    const n = (k, f) => { const v = parseFloat(cs.getPropertyValue(k)); return isNaN(v) ? f : v; };
    cfg = {
      cycle: n('--iris-cycle', 11) * 1000,
      xMid:  n('--iris-x-mid', 69), xAmp: n('--iris-x-amp', 9),
      yMid:  n('--iris-y-mid', 61), yAmp: n('--iris-y-amp', 8),
      breath: n('--iris-breath-amp', .17),
      pull:  n('--iris-pull', 2)
    };
  };

  const tick = (now) => {
    /* A ~30 por segundo basta: lo que se mueve tarda once segundos en dar
       la vuelta, y repintar la mitad de veces cuesta la mitad. */
    if (now - last > 32) {
      last = now;
      const t = (now / cfg.cycle) * TAU;
      mx += (tmx - mx) * 0.03;            // el raton llega tarde, a proposito
      my += (tmy - my) * 0.03;
      const x = cfg.xMid + cfg.xAmp * Math.sin(t)              + mx * cfg.pull;
      const y = cfg.yMid + cfg.yAmp * Math.sin(t * 0.73 + 1.1) + my * cfg.pull;
      const b = 1 + cfg.breath * Math.sin(t * 0.61 + 2.3);
      field.style.setProperty('--iris-x', x.toFixed(2) + '%');
      field.style.setProperty('--iris-y', y.toFixed(2) + '%');
      field.style.setProperty('--iris-breath', b.toFixed(4));
    }
    raf = requestAnimationFrame(tick);
  };

  const start = () => { if (!raf && onScreen && !d.hidden) raf = requestAnimationFrame(tick); };
  const stop  = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

  readCfg();
  addEventListener('resize', readCfg, { passive: true });

  /* Nada se pinta si el hero no esta a la vista, ni si la pestana lo esta. */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? start() : stop(); })
      .observe(field);
  }
  d.addEventListener('visibilitychange', () => (d.hidden ? stop() : start()));

  if (!matchMedia('(hover: none)').matches) {
    addEventListener('pointermove', (e) => {
      tmx = (e.clientX / innerWidth  - 0.5) * 2;
      tmy = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  start();
}

/* ---------- Menu ------------------------------------------- */
function initNav() {
  const btn = d.querySelector('.nav-toggle');
  const nav = d.getElementById('site-nav');
  if (!btn || !nav) return;

  const setOpen = (open) => {
    btn.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    btn.setAttribute('aria-label', t(open ? 'a11y.menuClose' : 'a11y.menu'));
  };
  btn.addEventListener('click', () => setOpen(btn.getAttribute('aria-expanded') !== 'true'));
  /* Elegir una fila cierra el menu, sea la que sea. */
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setOpen(false);
  });
  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { setOpen(false); btn.focus(); }
  });
}

/* ---------- Hoja generica ----------------------------------
   Las hojas se pueden apilar —la de las cuentas se abre desde la de las
   plataformas—, asi que hay una pila. Sirve para dos cosas: que Escape
   cierre solo la de encima, y que el scroll no se suelte antes de
   tiempo. */
const openSheets = [];

function sheet(panelId, closeAttr, onClose) {
  const panel = d.getElementById(panelId);
  if (!panel) return null;
  const closeBtn = panel.querySelector('button[' + closeAttr + ']');
  let lastFocus = null;

  /* Una hoja que es ella misma el dialogo modal (`aria-modal` en el propio
     panel, hoy solo el libro, cuya × queda fuera del marco) deja el resto de
     la pagina inerte mientras esta abierta: sin foco, sin clic y fuera de lo
     que lee un lector de pantalla. Si no, Tab se salia del libro y recorria
     la pagina de detras, y Enter sobre una portada oculta abria otro libro.
     Se apunta solo lo que se apago aqui, para devolver lo demas como estaba;
     y se enciende ANTES de devolver el foco, que si no no vuelve. */
  const apagados = [];
  const fondo = (on) => {
    if (panel.getAttribute('aria-modal') !== 'true') return;
    if (on) {
      [...d.body.children].forEach((hijo) => {
        if (hijo === panel || hijo.inert || /^(SCRIPT|STYLE|LINK)$/.test(hijo.tagName)) return;
        hijo.inert = true;
        apagados.push(hijo);
      });
    } else {
      apagados.splice(0).forEach((hijo) => { hijo.inert = false; });
    }
  };

  const open = () => {
    if (openSheets.includes(panel)) return;
    lastFocus = d.activeElement;
    panel.hidden = false;
    void panel.offsetHeight;              // punto de partida para la transicion
    panel.classList.add('is-open');
    openSheets.push(panel);
    lockScroll(true);
    fondo(true);
    if (closeBtn) closeBtn.focus();
  };
  const close = () => {
    const i = openSheets.indexOf(panel);
    if (i === -1) return;                 // ya estaba cerrada: no contar de menos
    openSheets.splice(i, 1);
    panel.classList.remove('is-open');
    lockScroll(false);
    fondo(false);
    setTimeout(() => { if (!panel.classList.contains('is-open')) panel.hidden = true; }, 420);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    if (onClose) onClose();               // quien quiera enterarse de que se cerro (hoy, el libro)
  };

  panel.querySelectorAll('[' + closeAttr + ']').forEach((el) => el.addEventListener('click', close));
  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openSheets[openSheets.length - 1] === panel) close();
  });
  return { panel, open, close };
}

function initSocial() {
  const s = sheet('social-panel', 'data-close-social');
  const opener = d.querySelector('[data-open-social]');
  if (s && opener) opener.addEventListener('click', s.open);
}

/* ---------- Por que tengo un dominio ------------------------
   El aviso que sale al tocar mi foto del hero. Es la misma hoja que las
   demas; aqui solo se le cablea el boton que la abre. */
function initEnlace() {
  const s = sheet('enlace-panel', 'data-close-enlace');
  if (!s) return;
  d.querySelectorAll('[data-open-enlace]').forEach((b) => b.addEventListener('click', s.open));
}

/* ---------- Las redes, por tandas ---------------------------
   En la fila del hero estan las nueve, pero solo se ven tres a la vez: las
   mismas tres en el telefono y en el escritorio, porque las tandas las
   eligio el fundador (social.js) y no pueden cambiar con el ancho. Cada
   siete segundos entra la siguiente y el «+» gira un cuarto de vuelta: la
   fila no crece y, aun asi, con el tiempo se ven todas.

   SE PARA SOLA cuando no puede aportar nada: fuera de la ventana, con la
   pestaña escondida, o con el raton o el foco encima de la fila. Esto
   ultimo no es un lujo: un contenido que cambia solo tiene que poder
   detenerse, y quien esta a punto de pulsar una red no puede quedarse sin
   ella a medio camino.

   CON MENOS MOVIMIENTO PEDIDO no rota: se queda la primera tanda, que es la
   misma que se ve sin guion.

   El corte sale del orden de `SOCIAL` (social.js), de tres en tres. */
function initRedes() {
  const lista = d.querySelector('[data-redes]');
  if (!lista) return;
  const todas = [...lista.querySelectorAll('.links__item')];
  const mas = lista.querySelector('.link-chip--more');
  if (todas.length < 2) return;

  /* CUANTAS SE VEN DE UNA VEZ depende del ancho, y con ellas cuantas hay.
     Hasta 1200px son nueve en tandas de tres —las que eligio el fundador—;
     de ahi en adelante la fila es ancha, caben cinco, y entra WhatsApp como
     decima (`data-ancho`): dos tandas de cinco. Se vuelve a repartir al
     cruzar el ancho, no solo al cargar, o quien gira la tableta se queda
     con la cuenta vieja y una tanda sale coja. */
  const ancho = matchMedia('(min-width: 1200px)');
  let items = [];
  let porTanda = 3;
  let tanda = 0;
  let giro = 0;

  const repartir = () => {
    porTanda = ancho.matches ? 5 : 3;
    items = todas.filter((li) => ancho.matches || !li.hasAttribute('data-ancho'));
    tanda = 0;
  };

  const pintar = () => {
    /* Se apagan TODAS y no solo las repartidas: la que se queda fuera al
       estrechar tiene que soltar su `is-on`, o se quedaria encendida. */
    todas.forEach((li) => li.classList.remove('is-on'));
    items.forEach((li, i) => li.classList.toggle('is-on', Math.floor(i / porTanda) === tanda));
  };
  repartir();
  lista.classList.add('is-rota');
  pintar();
  ancho.addEventListener('change', () => { repartir(); pintar(); });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const ESPERA = 7000;    /* lo que se queda cada tanda */
  const CAMBIO = 260;     /* lo que tarda en irse una y llegar la otra */
  let reloj = 0;
  let quieta = false;
  let aLaVista = true;

  const pasar = () => {
    const tandas = Math.ceil(items.length / porTanda);
    if (tandas < 2) return;
    lista.classList.add('is-cambiando');
    setTimeout(() => {
      tanda = (tanda + 1) % tandas;
      pintar();
      giro += 90;
      if (mas) mas.style.setProperty('--giro', giro + 'deg');
      /* Las que llegan empiezan apagadas: se les da un cuadro antes de
         soltar el cambio, o entrarian de golpe y solo se veria la salida. */
      requestAnimationFrame(() => lista.classList.remove('is-cambiando'));
    }, CAMBIO);
  };

  const andar = () => {
    if (reloj || quieta || !aLaVista || d.hidden) return;
    reloj = setInterval(pasar, ESPERA);
  };
  const parar = () => { clearInterval(reloj); reloj = 0; };
  const mirar = () => (quieta || !aLaVista || d.hidden ? parar() : andar());

  lista.addEventListener('pointerenter', () => { quieta = true; mirar(); });
  lista.addEventListener('pointerleave', () => { quieta = false; mirar(); });
  lista.addEventListener('focusin', () => { quieta = true; mirar(); });
  /* El foco sale antes de llegar a donde va: se mira en la vuelta
     siguiente, cuando ya se sabe si se quedo dentro de la fila. */
  lista.addEventListener('focusout', () => setTimeout(() => {
    quieta = lista.contains(d.activeElement);
    mirar();
  }, 0));
  d.addEventListener('visibilitychange', mirar);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; mirar(); }).observe(lista);
  } else {
    andar();
  }
}
/* ---------- Dos cuentas, una por idioma ----------------------
   Instagram y TikTok tienen casa en español y casa en ingles. La ficha
   sigue siendo un enlace de verdad: sin JavaScript lleva a la de casa,
   que es la de español. Aqui se le pone la hoja delante.

   Solo se intercepta el clic limpio. Con Ctrl, con Cmd, con Mayus o con
   el boton de en medio se abre el enlace tal cual: quien pide una
   pestana nueva esta pidiendo el destino, no una pregunta. */
function initAccounts() {
  const s = sheet('account-panel', 'data-close-account');
  if (!s) return;
  const title = d.getElementById('account-panel-title');
  const groups = d.querySelectorAll('[data-account-group]');

  d.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const chip = e.target.closest('[data-accounts]');
    if (!chip) return;
    e.preventDefault();
    const id = chip.getAttribute('data-accounts');
    groups.forEach((g) => { g.hidden = g.getAttribute('data-account-group') !== id; });
    title.textContent = chip.getAttribute('data-account-name') || '';
    s.open();
  });
}

/* ---------- La altura, quieta --------------------------------
   `--vh0` se escribe en la cabecera, antes de pintar. Aqui solo se
   vigila si hace falta volver a medirla.

   La condicion es el ANCHO, no el alto. Esconder la barra del navegador
   cambia el alto y nada mas; girar el telefono cambia los dos. Mirando
   solo el ancho se distingue una cosa de la otra sin tener que adivinar:
   si el ancho no se mueve, no ha pasado nada que justifique recolocar la
   pagina. Eso deja fuera tambien al teclado, que sube y baja el alto. */
function initViewportLock() {
  let w = innerWidth;
  addEventListener('resize', () => {
    if (Math.abs(innerWidth - w) < 40) return;
    w = innerWidth;
    d.documentElement.style.setProperty('--vh0', innerHeight + 'px');
  }, { passive: true });
}

/* ---------- Lo que sale de la foto --------------------------
   Con raton los objetos salen al pasar por encima y se recogen al
   salir; de eso se encarga `:hover` y aqui no hace falta nada.

   En una pantalla tactil no hay `hover`: el primer toque los saca y el
   segundo los recoge. Es la copia entera la que escucha, no un boton
   —no hay nada que pulsar, solo una foto que se abre. */
function initOrbit() {
  const fig = d.querySelector('[data-orbit]');
  if (!fig) return;

  /* La salida no puede existir antes del primer contacto: hasta que no
     han salido una vez, no hay nada de lo que despedirse. */
  const played = () => fig.classList.add('has-played');
  fig.addEventListener('pointerenter', played, { once: true });

  if (matchMedia('(hover: hover)').matches) return;   // con raton manda el CSS
  fig.addEventListener('click', () => { played(); fig.classList.toggle('is-open'); });
}

/* ---------- Selector de idioma ------------------------------
   Ya no traduce: cada bandera es un enlace a la misma pagina en
   otro idioma. Solo abre y cierra.                              */
function initLang() {
  /* El selector vive en la cabecera; las paginas sin ella (el portal) no lo tienen. */
  const root = d.querySelector('[data-lang]');
  if (!root) return;
  const btn  = root.querySelector('[data-lang-toggle]');
  const list = root.querySelector('.lang__list');
  const info = root.querySelector('[data-lang-info]');
  if (!btn || !list) return;
  let hideTimer = null;

  const setNote = (open) => {
    root.classList.toggle('is-note-open', open);
    if (info) info.setAttribute('aria-expanded', String(open));
  };

  const setOpen = (open) => {
    clearTimeout(hideTimer);
    btn.setAttribute('aria-expanded', String(open));

    if (open) {
      list.hidden = false;
      void list.offsetHeight;              // punto de partida para la entrada
      root.classList.add('is-open', 'has-used');
    } else {
      root.classList.remove('is-open');
      setNote(false);                      // la nota no sobrevive al cierre
      // Se esconde al terminar la salida, no antes: si no, no hay salida.
      hideTimer = setTimeout(() => {
        if (!root.classList.contains('is-open')) list.hidden = true;
      }, 440);
    }
  };

  btn.addEventListener('click', () => setOpen(!root.classList.contains('is-open')));

  if (info) {
    info.addEventListener('click', () =>
      setNote(!root.classList.contains('is-note-open')));
  }

  root.querySelectorAll('[data-lang-close]').forEach((el) =>
    el.addEventListener('click', () => setOpen(false)));

  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !root.classList.contains('is-open')) return;
    // Escape cierra primero la nota; el segundo cierra la hoja.
    if (root.classList.contains('is-note-open')) { setNote(false); return; }
    setOpen(false); btn.focus();
  });

  d.addEventListener('click', (e) => {
    if (!root.contains(e.target) && root.classList.contains('is-open')) setOpen(false);
  });
}

/* ---------- Apariencia: el interruptor y los cuatro modos -----
   EL INTERRUPTOR cambia al momento a la contraria de la que se ve, y la
   deja fija. La hoja con los cuatro modos no tiene boton propio: sale al
   dejar el raton encima, manteniendo pulsado con el dedo o con la flecha
   abajo. Elegir cambia la pagina —con los colores fundiendose— y la hoja se cierra un
   instante despues, para que se vea el visto moverse a la elegida.

   Se guarda en este navegador: `claro`, `oscuro` o `sol`. Automatico no
   se guarda — se borra lo guardado y manda el dispositivo. La cabecera lo
   pone antes de pintar en la pagina siguiente (Base.astro), y si hay otra
   pestaña abierta, cambia con esta.

   SEGUN EL SOL: `data-tema` lleva la que toca AHORA, claro u oscuro, y
   se vuelve a mirar cada minuto y al volver a la pestaña. El lugar se saca
   una sola vez de la zona horaria (data/zonas.js, que se baja solo
   entonces) y se guarda; la cuenta del sol vive en la cabecera (jlrSol). */
let temaSitio = null;       // { elegir(modo) }: lo deja initTema para que el lector cambie el MISMO tema (initBook)
/* Los modos que el sitio guarda en `jlr:tema` (sin nada guardado: «Automático», como el dispositivo). Los usan initTema y el
   lector de /vista/, que no tiene el selector: una sola regla de que vale. */
const TEMA_CLAVE = 'jlr:tema';
const TEMA_MODOS = ['claro', 'oscuro', 'sol'];
const temaValido = (m) => (TEMA_MODOS.includes(m) ? m : 'sistema');
function initTema() {
  const html = d.documentElement;
  const root = d.querySelector('[data-tema-picker]');
  if (!root) return;
  const interruptor = root.querySelector('[data-tema-switch]');
  const list = root.querySelector('.lang__list');
  const opciones = [...root.querySelectorAll('[data-tema-set]')];
  const oscuroSistema = matchMedia('(prefers-color-scheme: dark)');
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MODOS = TEMA_MODOS;
  let hideTimer = null;
  let fundido = null;
  let cierre = null;
  let reloj = null;
  let abrirTimer = null;
  let soltarTimer = null;
  let zonaLuego = () => {};                // la monta SOLO DONDE SE NOTA, mas abajo
  let pulsado = null;
  let largo = false;

  const leer = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const escribir = (k, v) => {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    catch (e) { /* sin almacenamiento: vale para esta pagina */ }
  };
  const valido = temaValido;
  let elegido = valido(leer(TEMA_CLAVE));

  const oscuroAhora = () => {
    const t = html.getAttribute('data-tema');
    return t ? t === 'oscuro' : oscuroSistema.matches;
  };

  const pintar = () => {
    const toca = elegido === 'sol' ? (window.jlrSol ? window.jlrSol() : null) : elegido;
    const nuevo = toca === 'claro' || toca === 'oscuro' ? toca : null;
    if (nuevo !== html.getAttribute('data-tema')) {
      if (!reducido) {
        html.classList.add('tema-cambia');
        clearTimeout(fundido);
        fundido = setTimeout(() => { html.classList.remove('tema-cambia'); zonaLuego(0); }, 480);
      }
      if (nuevo) html.setAttribute('data-tema', nuevo);
      else html.removeAttribute('data-tema');
    }
    interruptor.setAttribute('aria-checked', String(oscuroAhora()));
    opciones.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.getAttribute('data-tema-set') === elegido)));
    clearInterval(reloj);
    if (elegido === 'sol') reloj = setInterval(pintar, 60000);
  };

  const elegir = (modo) => {
    elegido = modo;
    escribir(TEMA_CLAVE, modo === 'sistema' ? null : modo);
    pintar();
    if (modo === 'sol' && !leer('jlr:sol')) {
      import('../data/zonas.js').then(({ lugar }) => {
        const c = lugar();
        if (!c) return;                   // se queda con la estimacion
        escribir('jlr:sol', c);
        pintar();
      }).catch(() => {});
    }
  };

  temaSitio = { elegir };

  const enfocar = () =>
    (opciones.find((b) => b.getAttribute('aria-pressed') === 'true') || opciones[0]).focus();

  const setOpen = (open, foco = false) => {
    clearTimeout(hideTimer);
    clearTimeout(abrirTimer);
    clearTimeout(soltarTimer);
    if (open) {
      if (!root.classList.contains('is-open')) {
        list.hidden = false;
        void list.offsetHeight;            // punto de partida para la entrada
        root.classList.add('is-open', 'has-used');
      }
      if (foco) enfocar();
    } else {
      root.classList.remove('is-open');
      hideTimer = setTimeout(() => {
        if (!root.classList.contains('is-open')) list.hidden = true;
        zonaLuego(0);
      }, 440);
    }
  };

  interruptor.addEventListener('click', () => {
    clearTimeout(abrirTimer);              // quien pulsa quiere cambiar, no la hoja
    if (largo) { largo = false; return; }  // venia de mantener pulsado
    elegir(oscuroAhora() ? 'claro' : 'oscuro');
  });

  /* Mantener pulsado (dedo o lapiz) abre la hoja en vez de cambiar. */
  interruptor.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    largo = false;
    clearTimeout(pulsado);
    pulsado = setTimeout(() => { largo = true; setOpen(true); }, 480);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) =>
    interruptor.addEventListener(ev, () => clearTimeout(pulsado)));
  interruptor.addEventListener('contextmenu', (e) => e.preventDefault());

  interruptor.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    setOpen(true, true);
  });

  /* Con raton: encima un momento abre la hoja; al salir se cierra. Los
     retrasos dejan cruzar el hueco entre el boton y la hoja. Cuenta el
     RATON de verdad, no si la pantalla dice tener uno: un portatil tactil
     con raton se lo cree a medias. Y solo en escritorio: en movil el boton
     aparece y se va segun la zona, y si asoma bajo un cursor quieto —una
     tablet con trackpad— la hoja se abria sola. */
  const porRaton = (e) => e.pointerType === 'mouse' && matchMedia('(min-width: 1024px)').matches;
  root.addEventListener('pointerenter', (e) => {
    if (!porRaton(e)) return;
    clearTimeout(soltarTimer);
    if (!root.classList.contains('is-open')) abrirTimer = setTimeout(() => setOpen(true), 450);
  });
  root.addEventListener('pointerleave', (e) => {
    if (!porRaton(e)) return;
    clearTimeout(abrirTimer);
    if (root.classList.contains('is-open')) soltarTimer = setTimeout(() => setOpen(false), 320);
  });

  opciones.forEach((b) => b.addEventListener('click', () => {
    elegir(b.getAttribute('data-tema-set'));
    clearTimeout(cierre);
    cierre = setTimeout(() => setOpen(false), reducido ? 0 : 560);
  }));

  root.querySelectorAll('[data-tema-close]').forEach((el) => el.addEventListener('click', () => setOpen(false)));
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !root.classList.contains('is-open')) return;
    const volver = root.contains(d.activeElement);
    setOpen(false);
    if (volver) interruptor.focus();
  });
  d.addEventListener('click', (e) => {
    if (!root.contains(e.target) && root.classList.contains('is-open')) setOpen(false);
  });

  /* SOLO DONDE SE NOTA (movil y tablet, donde el boton cuelga del canto).

     El tema solo cambia el papel: las paginas de Caminemos, el cielo del
     planeta y la cinta de aliados son de noche siempre (y, desde 1200px, la
     columna verde del hero; bajo 1200px el hero ya es papel y el boton asoma
     tambien ahi). Pulsar el boton sobre lo que no cambia no hacia nada que se
     viera, y un boton que no hace nada parece roto. Asi que asoma solo cuando
     lo que hay en pantalla es papel, y se hunde en el canto cuando no.

     Como se sabe si es papel: se miran tres puntos de la pantalla y, en cada
     uno, la primera superficie GRANDE que pinta algo (una foto o una ficha
     pequeña no cuentan). Si su color es uno de los papeles del tema puesto
     —`--papel`, `--papel-2`, `--papel-alto`—, ahi se nota. Un campo o un
     cielo pintan con degradado: eso ya dice que no. Basta con dos de tres.

     No se mira durante el salto entre pantallas ni mientras los colores se
     funden: a mitad de camino el color no es ni uno ni otro. */
  const colgado = matchMedia('(max-width: 1023px)');
  const muestra = d.createElement('i');
  muestra.hidden = true;
  d.body.appendChild(muestra);
  const aRgb = (v) => { muestra.style.color = ''; muestra.style.color = v; return getComputedStyle(muestra).color; };
  const transparente = (c) => c === 'transparent' || /^rgba\([^)]*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);

  /* EL GRANO DEL PAPEL NO ES UN CAMPO. paper.css pinta el grano y la fibra de
     cada hoja como `background-image` (un SVG en data-URI). Sin esta salvedad,
     «hay imagen de fondo» se leia como «es un campo o un cielo» y en el papel
     el boton nunca asomaba. Un degradado o una foto siguen diciendo que no:
     solo cuenta como papel lo que es SVG embebido y nada mas.

     Se quitan primero las capas de grano enteras (`url("data:image/svg+xml…")`)
     y se pide que no quede nada: ni un degradado ni otra imagen. No vale
     buscar `url(` suelto, porque el propio SVG lleva dentro un `url(#filtro)`. */
  const soloGrano = (bi) => bi.replace(/url\("data:image\/svg\+xml[^"]*"\)/g, '').replace(/[\s,]/g, '') === '';

  /* UNA SALA QUE SIGUE EL TEMA cuenta como papel aunque su color no sea el del
     papel (la biblioteca: pared de oro pastel de dia, carbon calido de noche; y
     Destacados, con su cartelera y las paredes de sus filas: todo lo que hay dentro
     de una seccion con `data-sigue-tema`). Se mira ANTES que el fondo: esas capas
     llevan degradados de luz y sin esto se leerian como «un campo». */
  const SIGUE = 'sigue-tema';
  const fondoEn = (x, y) => {
    for (const el of d.elementsFromPoint(x, y)) {
      if (el === root || el.closest('.site-header, .lang__list, .lang__scrim, [aria-modal="true"]')) continue;
      if (el.getBoundingClientRect().width < innerWidth * 0.6) continue;
      if (el.closest('[data-sigue-tema]')) return SIGUE;
      const s = getComputedStyle(el);
      if (s.backgroundImage !== 'none' && !soloGrano(s.backgroundImage)) return null;
      if (!transparente(s.backgroundColor)) return s.backgroundColor;
    }
    return null;
  };
  const hayPapel = () => {
    const cs = getComputedStyle(html);
    const papeles = new Set(['--papel', '--papel-2', '--papel-alto'].map((v) => aRgb(cs.getPropertyValue(v).trim())));
    const x = innerWidth / 2;
    return [0.38, 0.62, 0.86].filter((f) => { const c = fondoEn(x, innerHeight * f); return c === SIGUE || papeles.has(c); }).length >= 2;
  };

  let dentro = null;
  const zona = () => {
    if (!colgado.matches) {
      root.classList.remove('is-fuera', 'is-dentro', 'is-quieta');
      root.inert = false;
      dentro = null;
      return;
    }
    if (root.classList.contains('is-open') || html.classList.contains('tema-cambia')) return;
    const toca = hayPapel();
    if (toca === dentro) return;
    /* La primera vez que no toca, se esconde sin despedirse: al abrir la
       pagina no hay nada de lo que irse. */
    const primera = dentro === null;
    dentro = toca;
    root.classList.toggle('is-quieta', primera && !toca);
    root.classList.toggle('is-dentro', toca);
    root.classList.toggle('is-fuera', !toca);
    root.inert = !toca;
  };
  let relojZona = 0;
  zonaLuego = (ms = 160) => { clearTimeout(relojZona); relojZona = setTimeout(zona, ms); };
  addEventListener('scroll', () => zonaLuego(), { passive: true });
  addEventListener('scrollend', () => zonaLuego(40));
  addEventListener('resize', () => zonaLuego(200));
  colgado.addEventListener('change', () => zonaLuego(0));
  addEventListener('load', () => zonaLuego(0));
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => zonaLuego(0));
  zona();

  // Otra pestaña, el dispositivo o volver a esta: se repinta lo que toque.
  addEventListener('storage', (e) => {
    if (e.key === TEMA_CLAVE) elegido = valido(e.newValue);
    if (e.key === TEMA_CLAVE || e.key === 'jlr:sol') pintar();
  });
  oscuroSistema.addEventListener('change', pintar);
  d.addEventListener('visibilitychange', () => { if (!d.hidden && elegido === 'sol') pintar(); });

  pintar();
}

/* ---------- Lo que aun no esta -------------------------------
   Un boton marcado con data-soon dice por que no lleva a ningun sitio.
   El aviso se anuncia solo (role=status) y se retira a los seis segundos. */
function initSoon() {
  const box = d.getElementById('toast');
  const text = d.getElementById('toast-text');
  if (!box || !text) return;
  let timer;

  const hide = () => {
    clearTimeout(timer);
    box.classList.remove('is-open');
    setTimeout(() => { if (!box.classList.contains('is-open')) box.hidden = true; }, 320);
  };
  const show = (key) => {
    text.textContent = t(key);
    box.hidden = false;
    void box.offsetHeight;                 // punto de partida para la transicion
    box.classList.add('is-open');
    clearTimeout(timer);
    timer = setTimeout(hide, 6000);
  };

  d.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-soon]');
    if (btn) { show(btn.getAttribute('data-soon')); return; }
    if (e.target.closest('[data-close-toast]')) hide();
  });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) hide(); });
}

/* ---------- Glosario ---------------------------------------- */
const LETTER = /[0-9A-Za-zÀ-ÖØ-öø-ÿ]/;

function linkTerms() {
  const forms = [];
  Object.keys(TERMS).forEach((id) => TERMS[id].forms.forEach((f) => forms.push({ id, f })));
  forms.sort((a, b) => b.f.length - a.f.length);
  const re = new RegExp('(' + forms.map((x) => x.f).join('|') + ')', 'gi');
  const lookup = forms.reduce((a, x) => (a[x.f.toLowerCase()] = x.id, a), {});

  d.querySelectorAll('[data-glossary]').forEach((scope) => {
    const walker = d.createTreeWalker(scope, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.parentElement && n.parentElement.closest('.term')) continue;
      re.lastIndex = 0;
      if (re.test(n.nodeValue)) nodes.push(n);
    }
    nodes.forEach((node) => {
      const text = node.nodeValue;
      const frag = d.createDocumentFragment();
      let last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(text)) !== null) {
        const start = m.index, end = start + m[0].length;
        if (LETTER.test(text.charAt(start - 1) || '') || LETTER.test(text.charAt(end) || '')) continue;
        /* Un <button> es una caja atomica para el navegador, y eso abre un
           punto de corte a su lado donde las reglas normales no lo
           permitirian: "la Verdad (Emet)" partia justo detras del
           parentesis y lo dejaba solo al final del renglon. No se arregla
           desde CSS —un boton ignora `display: inline`—, asi que la
           puntuacion que abre antes y la que cierra despues se meten con el
           termino en una misma caja que no se puede partir. */
        let pre = text.slice(last, start);
        const open = (pre.match(/[([«¿¡"'\u2018\u201C]+$/) || [''])[0];
        if (open) pre = pre.slice(0, -open.length);
        const close = (text.slice(end).match(/^[)\]»"'.,;:!?\u2019\u201D]+/) || [''])[0];

        if (pre) frag.appendChild(d.createTextNode(pre));

        const b = d.createElement('button');
        b.type = 'button';
        b.className = 'term';
        b.setAttribute('data-term', lookup[m[0].toLowerCase()]);
        b.textContent = m[0];

        const wrap = d.createElement('span');
        wrap.className = 'term-wrap';
        if (open) wrap.appendChild(d.createTextNode(open));
        wrap.appendChild(b);
        if (close) wrap.appendChild(d.createTextNode(close));
        frag.appendChild(wrap);

        last = end + close.length;
      }
      if (!last) return;
      if (last < text.length) frag.appendChild(d.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  });
}

/* Los libros de la biblioteca (data/biblioteca.js): los de una palabra y los
   demas. Un Map y un Set de ids y no el objeto: «constructor» no es un libro.
   LEIBLES es lo que se puede recordar como «ultimo leido» y reabrir. */
const LIBRO = new Map(LIBROS.map((l) => [l.id, l]));
const LEIBLES = new Set(LIBRO.keys());

/* ---------- El libro de una palabra -------------------------
   Doce paginas: tapa, indice, las tres lecturas, PaRDeS en cuatro (la
   entrada, lo comprobable, la PARE con Derash, y Sod sola), fuentes, fin
   y contratapa.

   COMO SE PASA UNA HOJA. Cada hoja tiene dos caras y gira sobre el lomo
   con `rotateY`. El angulo vive en `--a` (0 = sin pasar, -180 = pasada),
   registrado con @property en base.css: asi se puede animar, el dedo lo
   puede arrastrar a medias, y la sombra de la hoja se calcula con el
   mismo numero.

   A doble pagina, la cara de delante de la hoja k es la derecha y su
   espalda queda a la izquierda al pasarla. En movil cada hoja lleva una
   sola pagina y al pasarla se desvanece hacia la izquierda: no hay sitio
   para ver su espalda, y no hace falta. Al cruzar los 900px se vuelve a
   encuadernar sin perder la pagina en la que ibas. */
function initBook() {
  let abiertoId = null;     // el libro que esta a la vista
  let alCerrar = null;      // lo que quiera enterarse de que se cerro (la biblioteca, initBiblioteca)
  const privado = new Map(); // libros que no estan en la biblioteca: el de /vista/ (scripts/lector/vista.js)
  const s = sheet('book-panel', 'data-close-book', () => {
    abiertoId = null;
    if (alCerrar) alCerrar();
  });
  if (!s) return null;
  const el = (id) => d.getElementById(id);
  const book = el('book');
  const block = el('book-block');
  const folio = el('book-folio');
  const markTpl = el('book-mark');
  /* Las flechas: las de la fila del libro escrito, las de los lados del lector (pantalla ancha) y las del muelle (telefono).
     Se encienden y se apagan todas a la vez; solo se ven las que tocan. */
  const prevBtns = [...s.panel.querySelectorAll('[data-book-prev]')];
  const nextBtns = [...s.panel.querySelectorAll('[data-book-next]')];
  const flechas = (sinAntes, sinDespues) => {
    prevBtns.forEach((b) => { b.disabled = sinAntes; });
    nextBtns.forEach((b) => { b.disabled = sinDespues; });
  };
  const seVe = (x) => !!x && x.getClientRects().length > 0;
  /* Recorrer el libro: «Volver», «Contenido» y la barra de 1 a la ultima pagina (solo en los libros en PDF) */
  const ruta = s.panel.querySelector('[data-book-ruta]');
  const backBtn = s.panel.querySelector('[data-book-volver]');
  const contBtn = s.panel.querySelector('[data-book-contenido]');
  const bar = s.panel.querySelector('[data-book-barra]');
  /* EL LECTOR (libros en PDF): la banda de arriba, el muelle de abajo, el asa y la hoja de «Más» (components/Panels.astro,
     styles/base.css «El lector»). Sus rotulos hablan el idioma del LIBRO (`tl`), no el de la pagina: ui.js, «lector.*». */
  const lz = (sel) => s.panel.querySelector(sel);
  const marco = lz('.book-panel__frame');
  const banda = lz('[data-lector-banda]');
  const lados = [...s.panel.querySelectorAll('[data-lector-lado]')];
  const cerrarBtn = lz('.book-panel__close');
  const sitioLink = lz('[data-lector-sitio]');
  const idiomaBtn = lz('[data-lector-idioma-btn]');
  const idiomaFija = lz('[data-lector-idioma-fija]');
  const idiomaLista = lz('#lector-idioma-lista');
  const idiomaOp = lz('[data-lector-idioma-op]');
  const temaBtn = lz('[data-lector-tema]');
  const asa = lz('[data-lector-asa]');
  const asaFolio = lz('[data-lector-asa-folio]');
  const volverTexto = lz('[data-lector-volver-texto]');
  const campoCaja = lz('[data-lector-campo]');
  const campoNombre = lz('[data-lector-campo-nombre]');
  const campo = lz('[data-lector-pagina]');
  const masBtn = lz('[data-lector-mas]');
  const hojaMas = lz('[data-lector-hoja]');
  const hojaFondo = lz('[data-lector-fondo]');
  const masLista = lz('[data-lector-mas-lista]');
  const copiarMuelle = lz('[data-lector-compartir]');
  /* «VER EL LOMO» (solo tapa dura): el libro se ladea en 3D y se ve su lomo (hojeo.css, `.book-panel[data-lomo="si"]`).
     Ladeado no se arrastra ni se toca (la libreria mide el dedo en un plano plano): las flechas y las teclas siguen pasando
     las hojas, y Escape o el mismo boton lo enderezan. No se guarda: cada libro se abre de frente. */
  const lomoBtn = lz('[data-lector-lomo]');
  let verLomo = false;
  /* LOS MARCADORES (lector/marcadores.js): «Marcar», «¿Cuál marcar?», la cinta de cada pagina y su pestaña en el «Índice».
     Viven solo en este navegador. */
  const marcarBtn = lz('[data-lector-marcar]');
  const elige = lz('[data-lector-elige]');
  let marcas = null;          // los del libro abierto, o null (sin almacen, o un libro sin clave)
  /* EL ÍNDICE (lector/indiceLector.js): Definiciones, Referencias bíblicas, Marcadores y Buscar en una hoja con pestañas */
  const indiceBtn = lz('[data-lector-indice]');
  const hojaIndice = lz('[data-lector-indice-hoja]');
  const tabpanel = lz('[data-lector-tabpanel]');
  const pestanas = [...s.panel.querySelectorAll('[data-pestana]')];
  const filasIndice = lz('[data-lector-filas]');
  const filtroIndice = lz('[data-lector-filtro]');
  const filtrarBtn = lz('[data-lector-filtrar]');
  const filtrarQuita = lz('[data-lector-filtrar-quita]');
  const cielo = lz('[data-lector-cielo]');
  const vacioIndice = lz('[data-lector-vacio]');
  const cajaBusca = lz('[data-lector-buscar]');
  const campoBusca = lz('[data-lector-busca]');
  const estadoBusca = lz('[data-lector-busca-estado]');
  let indiceVuelve = null;    // a donde vuelve el foco al cerrar el indice
  let pestana = 'palabras';
  let hojasLibro = [];        // el texto y los enlaces de cada pagina del libro abierto (pages.json o el enlace privado)
  let datosIndice = null;     // { palabras, citas }, armado la primera vez que se abre el indice de este libro
  const SIN_FILTRO = Object.freeze({ t: null, s: null, l: null, q: '' });
  let filtroCitas = SIN_FILTRO;    // «Referencias bíblicas»: t 'at' | 'nt', s una etapa (biblia/secciones.js), l un libro (USFM), q quien habla ('d' Dios, 'j' Jesus, 'e' el Espiritu, o varias; se suma a lo demas). Cada libro vuelve a «Todo».
  let cieloElegido = SIN_FILTRO;   // lo que se va escogiendo en el cielo; pasa a filtroCitas solo con «Ver N referencias»
  let notasDelLibro = null;   // { d, c }: cuantas definiciones y citas trae el libro abierto (null: aun sin contar). Esconde las pestañas vacias.
  let modIndice = null;       // lector/indiceLector.js, cuando ya llego
  /* LAS NOTAS (lector/notaEnPdf.js): una palabra con definicion o una cita, dentro de un enlace del PDF. Se aceptan las del
     sitio de verdad y las de esta copia (npm run dev, o el sitio en una subcarpeta). */
  const ORIGENES_NOTA = [location.origin + import.meta.env.BASE_URL];
  const notas = new WeakMap();   // boton de una nota en la hoja → la nota (ya limpia)
  let hojaNota = null;           // lector/hojaNota.js armada, la primera vez que se abre una nota
  const notaAbierta = () => !!(hojaNota && hojaNota.abierta());
  /* «SOBRE ESTE LIBRO» (el «ⓘ» de la banda): lector/hojaFicha.js, tambien con import() la primera vez */
  let hojaInfo = null;
  const infoAbierta = () => !!(hojaInfo && hojaInfo.abierta());
  let libroN = 0;                // sube con cada libro que se abre: lo que llega tarde (el indice, la nota) mira si sigue siendo el suyo
  /* Un enlace de fuera, al pintarlo: solo https y mailto, sin espacios, comillas ni controles, y de un largo razonable */
  // eslint-disable-next-line no-control-regex
  const enlaceDeFueraBueno = (href) => typeof href === 'string' && href.length <= 2000 && /^(https:\/\/|mailto:)/i.test(href) && !/[\u0000-\u0020\u007f-\u009f<>"\\`]/.test(href);
  let almacenMarcas;          // el almacen del navegador, si deja guardar (se mira una vez, al abrir el primer libro)
  const almacen = () => {
    if (almacenMarcas === undefined) {
      try { almacenMarcas = almacenDisponible(window.localStorage) ? window.localStorage : null; } catch (err) { almacenMarcas = null; }
    }
    return almacenMarcas;
  };
  let lectorLang = idiomaDelLector(null, lang);
  const tl = (k) => (UI[lectorLang] && UI[lectorLang]['lector.' + k]) || UI.en['lector.' + k] || k;
  /* Cualquier texto de ui.js en el idioma del LIBRO (la carga: «Preparando…», «Va más lento…»), no en el de la pagina */
  const tb = (k) => (UI[lectorLang] && UI[lectorLang][k]) || UI.en[k] || k;
  let otroIdioma = null;      // la otra edicion del libro abierto ('es' | 'en'), o null
  let solo = false;           // el asa: la banda y el muelle estan escondidos (dura lo que dura la pagina; no se guarda)
  let hojaVuelve = null;      // a donde vuelve el foco al cerrar «Más»
  /* «Compartir» (arriba en el libro escrito, en el muelle y en «Más» del lector): el enlace CORTO del libro
     (juanjolopezramirez.com/ahava), el que se manda por WhatsApp. Solo en los
     libros de la biblioteca: el privado de /vista/ (`privado`) no se copia ni se acorta, y ahi el boton no sale. El dominio
     es el de `site` (astro.config.mjs), tambien en una copia de prueba. */
  const copiarBtn = s.panel.querySelector('[data-book-copiar]');
  const copiarRotulo = s.panel.querySelector('[data-book-copiar-texto]');
  const copiarEstado = s.panel.querySelector('[data-book-copiar-estado]');
  let copiarTimer = 0;
  let copiado = false;        // el muelle (y la fila de «Más») dicen «Copiado» un momento
  const copiarReponer = () => {
    clearTimeout(copiarTimer);
    copiado = false;
    if (copiarRotulo) copiarRotulo.textContent = t('book.share');
    if (copiarEstado) copiarEstado.textContent = '';
    if (copiarBtn) copiarBtn.removeAttribute('data-hecho');
    if (copiarMuelle) copiarMuelle.removeAttribute('data-hecho');
    if (hojaMas && hojaMas.classList.contains('is-abierta')) pintarMas();
  };
  const copiarAlPortapapeles = async (texto, vuelve) => {
    try { await navigator.clipboard.writeText(texto); return true; } catch (err) { /* sin permiso o sin https: el metodo viejo */ }
    const caja = d.createElement('textarea');
    try {
      caja.value = texto;
      caja.setAttribute('readonly', '');
      caja.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      s.panel.appendChild(caja);
      caja.select();
      return d.execCommand('copy');
    } catch (err) {
      return false;
    } finally {
      /* Pase lo que pase: la caja se va y el foco vuelve al boton */
      caja.remove();
      if (vuelve && vuelve.isConnected) vuelve.focus({ preventScroll: true });
    }
  };
  /* `enLector`: lo pide el muelle o la hoja de «Más» (libro en PDF); si no, el boton de arriba del libro escrito */
  const copiarEnlace = async (desde, enLector, conPagina = null) => {
    const id = abiertoId;
    /* Solo un libro de la biblioteca (lista positiva), y nunca el privado */
    if (!id || privado.has(id) || !LIBRO.has(id)) return;
    const corto = enlaceCorto(import.meta.env.SITE, id);
    if (!corto) return;
    /* Desde el menu de repuesto: la direccion con la pagina elegida en «Abrir en…» (siempre la del mismo libro) */
    const largo = typeof conPagina === 'string' && conPagina.startsWith(corto) ? conPagina : corto;
    const bien = await copiarAlPortapapeles(largo, desde);
    clearTimeout(copiarTimer);
    if (enLector) {
      /* El propio boton pasa de «Compartir» a «Enlace copiado»; un lector de pantalla lo oye por el estado */
      if (bien) {
        copiado = true;
        lz('[data-lector-compartir-hecho]').textContent = tl('enlaceCopiado');
        copiarMuelle.setAttribute('data-hecho', '');
        copiarEstado.textContent = tl('enlaceCopiado');
        if (hojaMas.classList.contains('is-abierta')) pintarMas();
        /* En el telefono el boton del muelle no se ve (vive en «Más»): lo dice el aviso breve */
        else if (!seVe(copiarMuelle)) decir(tl('enlaceCopiado'));
      } else {
        /* No se pudo copiar: se ve la direccion para escribirla a mano */
        decir(tl('enlaceNo') + enlaceVisible(import.meta.env.SITE, id), 7000);
        copiarEstado.textContent = tl('enlaceNo') + largo;
      }
      copiarTimer = setTimeout(copiarReponer, bien ? 2200 : 7000);
      return;
    }
    /* El aviso breve: el rotulo del boton lo dice (y un lector de pantalla lo oye por el estado) */
    if (bien) {
      copiarRotulo.textContent = t('book.copied');
      copiarEstado.textContent = t('book.copied');
      copiarBtn.setAttribute('data-hecho', '');
    } else {
      /* No se pudo copiar: se ve la direccion para escribirla a mano */
      copiarRotulo.textContent = enlaceVisible(import.meta.env.SITE, id);
      copiarEstado.textContent = t('book.copyFail') + largo;
    }
    copiarTimer = setTimeout(copiarReponer, bien ? 2600 : 7000);
  };
  /* «COMPARTIR»: la hoja de compartir del aparato (WhatsApp, correo, Drive… lo que el aparato ofrezca) con el titulo del
     libro y su enlace corto. Se pide en el mismo toque (el navegador solo la abre en respuesta a uno, antes de cualquier
     espera). La hay en los telefonos y en muchos ordenadores (Chrome y Edge en Windows, Safari en Mac): ahi se abre la del
     sistema, tambien en el ordenador (decision del dueño). Solo viaja { title, url } (lector/compartir.js): nunca el PDF ni
     un archivo. Donde no la hay (Firefox, por ejemplo), o si falla, sale el MENU DE REPUESTO: WhatsApp, Correo, Telegram y
     «Copiar enlace». Cerrarla sin elegir (AbortError) es decir que no: no se dice nada. Nada de esto pide un origen en la
     politica de contenido: los enlaces del menu son navegaciones, no peticiones de la pagina. */
  let compartiendo = false;   // la hoja del aparato esta abierta: otro toque no abre otra
  const puedeCompartir = (datos) => {
    if (typeof navigator.share !== 'function') return false;
    if (typeof navigator.canShare !== 'function') return true;
    try { return navigator.canShare(datos) !== false; } catch (err) { return false; }
  };
  /* `enLector`: lo pide el lector de PDF (rotulos del libro, es/en); si no, el boton de arriba del libro escrito (rotulos de
     la pagina, en sus cinco idiomas) */
  /* «ABRIR EN…» (lector/destino.js): el enlace que se comparte puede abrir el libro en una pagina. Lo de siempre es «Esta
     página» (la que se mira; en la tapa, el libro entero). El mensaje la nombra: «Título · Pág. 12» (compartir.js). */
  const destinoAqui = () => {
    if (!fb || !lastVis.length) return null;
    const conNumero = lastVis.find((x) => folioNum(x) != null);
    return destinoDeHoja(conNumero != null ? conNumero : lastVis[0], num, count());
  };
  const paqueteCompartir = (id, f, destino, enLector) => {
    const pagina = destino ? destino.p : null;
    const texto = textoParaCompartir({ titulo: f && f.titulo, pagina, idioma: enLector ? lectorLang : lang });
    return datosParaCompartir(texto, conDestino(enlaceCorto(import.meta.env.SITE, id), destino, 'corto'));
  };
  const compartir = (desde, enLector) => {
    const id = abiertoId;
    if (!id || privado.has(id) || !LIBRO.has(id) || compartiendo) return;
    const f = cur && cur.id === id && cur.f ? cur.f : ficha(id);
    const destino = enLector ? destinoAqui() : null;
    const datos = paqueteCompartir(id, f, destino, enLector);
    /* Un enlace que no es https (una copia de prueba con otro `site`): no se ofrece a nadie, pero el boton no se queda mudo:
       se copia (y si tampoco, se ve la direccion) */
    if (!datos) { copiarEnlace(desde, enLector); return; }
    const repuesto = () => abrirMenuCompartir(desde, enLector, datos, enLector ? { id, f, destino } : null);
    if (!puedeCompartir(datos)) { repuesto(); return; }
    let pedido;
    try { pedido = navigator.share(datos); } catch (err) { repuesto(); return; }
    compartiendo = true;
    /* Si la hoja falla cuando ya se cerro este libro (o se abrio otro), no sale nada: seria el enlace de otro libro */
    Promise.resolve(pedido)
      .catch((err) => { if ((!err || err.name !== 'AbortError') && abiertoId === id) repuesto(); })
      .finally(() => { compartiendo = false; });
  };

  /* EL MENU DE REPUESTO (components/Panels.astro, base.css «.compartir»). De 820 px para arriba, una pastilla junto al boton
     que lo abrio (encima si el boton esta abajo, debajo si esta arriba); en el telefono sube desde abajo con un velo. Flechas,
     Inicio y Fin van de una opcion a otra; Escape, el velo o salir con Tab lo cierran, y el foco vuelve a quien lo abrio.
     WhatsApp y Telegram abren en otra pestaña (noopener noreferrer); el correo, en la misma (mailto no deja la pagina). */
  const menuCompartir = s.panel.querySelector('[data-compartir]');
  const menuFondo = s.panel.querySelector('[data-compartir-fondo]');
  let menuVuelve = null;
  let menuEnLector = false;
  const menuAbierto = () => !!menuCompartir && !menuCompartir.hidden;
  const opcionesMenu = () => (menuCompartir ? [...menuCompartir.querySelectorAll('[data-compartir-op]')] : []);
  function colocarMenu() {
    const m = menuCompartir;
    m.style.left = ''; m.style.top = ''; m.style.bottom = '';
    const a = menuVuelve;
    /* El telefono: hoja de abajo (lo pone base.css) */
    if (innerWidth < 820 || !a || !a.isConnected || !seVe(a)) return;
    const r = a.getBoundingClientRect(), w = m.offsetWidth;
    m.style.left = Math.round(Math.max(16, Math.min(innerWidth - w - 16, r.left + r.width / 2 - w / 2))) + 'px';
    if (r.top + r.height / 2 > innerHeight / 2) m.style.bottom = Math.round(innerHeight - r.top + 8) + 'px';
    else m.style.top = Math.round(r.bottom + 8) + 'px';
  }
  /* «Abrir en…» del menu de repuesto (solo en el lector de PDF): «Esta página», el libro entero (la portada) o cualquier pagina
     por su numero o por el nombre de su tapa. Al cambiarlo se rehacen el mensaje y las direcciones. */
  const abrirEnSel = menuCompartir ? menuCompartir.querySelector('[data-compartir-abrir]') : null;
  const abrirEnCaja = menuCompartir ? menuCompartir.querySelector('[data-compartir-abrir-caja]') : null;
  let menuLibro = null;       // { id, f, destino } del libro que se comparte desde el lector
  let menuUrl = '';           // la direccion que copia «Copiar enlace»
  function llenarAbrirEn(aqui) {
    const n = count(), op = (valor, texto) => { const o = d.createElement('option'); o.value = valor; o.textContent = texto; return o; };
    const nombreDe = (dd) => (dd && typeof dd.p === 'number' ? tl('pagN').replace('{n}', dd.p) : dd ? tl(({ portada: 'portada', 'respaldo-portada': 'respaldoPortada', 'respaldo-contraportada': 'respaldoContra', contraportada: 'contratapa' })[dd.p]) : '');
    const lista = [op('aqui', aqui ? tl('estaPagina').replace('{n}', nombreDe(aqui)) : tl('libroEntero')), op('p=portada', tl('libroEntero'))];
    const vistos = new Set(['p=portada']);
    for (let i = 0; i < n && lista.length < 2 + 2000; i++) {
      const dd = destinoDeHoja(i, num, n), v = parametrosDe(dd);
      if (!v || vistos.has(v)) continue;
      vistos.add(v);
      lista.push(op(v, nombreDe(dd)));
    }
    abrirEnSel.replaceChildren(...lista);
    abrirEnSel.value = 'aqui';
  }
  function pintarLigas(datos) {
    let ligas = null;
    try { ligas = enlacesParaCompartir(datos.title, datos.url); } catch (err) { ligas = null; }
    if (!ligas) return false;
    menuUrl = datos.url;
    opcionesMenu().forEach((op) => { const k = op.dataset.compartirOp; if (k !== 'copiar') op.href = ligas[k]; });
    return true;
  }
  if (abrirEnSel) {
    abrirEnSel.addEventListener('change', () => {
      if (!menuLibro) return;
      const dd = abrirEnSel.value === 'aqui' ? menuLibro.destino : leerDestino(abrirEnSel.value);
      const datos = paqueteCompartir(menuLibro.id, menuLibro.f, dd, true);
      if (datos) pintarLigas(datos);
    });
  }
  function abrirMenuCompartir(desde, enLector, datos, libro = null) {
    /* Un titulo raro nunca deja el boton sin hacer nada: si las direcciones no se pueden armar, se copia */
    let ligas = null;
    try { ligas = enlacesParaCompartir(datos.title, datos.url); } catch (err) { ligas = null; }
    if (!menuCompartir || !ligas) { copiarEnlace(desde, enLector); return; }
    menuUrl = datos.url;
    menuLibro = libro;
    if (abrirEnCaja) {
      abrirEnCaja.hidden = !(libro && abrirEnSel && fb);
      if (!abrirEnCaja.hidden) { abrirEnCaja.querySelector('[data-compartir-abrir-rotulo]').textContent = tl('abrirEn'); llenarAbrirEn(libro.destino); }
    }
    /* Desde «Más» (telefono): «Más» se cierra y el menu ocupa su sitio; el foco volvera a «Más» */
    let vuelve = desde;
    if (enLector && hojaMas.classList.contains('is-abierta')) { vuelve = hojaVuelve && hojaVuelve !== d.body ? hojaVuelve : masBtn; cerrarHoja(true); }
    menuVuelve = vuelve;
    menuEnLector = !!enLector;
    const p = enLector
      ? { titulo: tl('compartir'), correo: tl('correo'), copiar: tl('copiarEnlace'), nueva: tl('otraPestana'), idioma: lectorLang }
      : { titulo: t('book.share'), correo: t('book.shareMail'), copiar: t('book.copy'), nueva: t('book.shareNewTab'), idioma: lang };
    if (p.idioma !== lang) menuCompartir.setAttribute('lang', p.idioma); else menuCompartir.removeAttribute('lang');
    menuCompartir.querySelector('[data-compartir-titulo]').textContent = p.titulo;
    menuCompartir.querySelector('[data-compartir-correo]').textContent = p.correo;
    menuCompartir.querySelector('[data-compartir-copiar]').textContent = p.copiar;
    opcionesMenu().forEach((op) => {
      const k = op.dataset.compartirOp;
      if (k === 'copiar') return;
      op.href = ligas[k];
      /* Las que abren otra pestaña lo dicen en su nombre */
      if (op.target === '_blank') op.setAttribute('aria-label', p.nueva.replace('{n}', () => op.textContent.trim()));
    });
    menuFondo.hidden = false;
    menuCompartir.hidden = false;
    colocarMenu();
    opcionesMenu()[0].focus({ preventScroll: true });
  }
  function cerrarMenuCompartir(foco) {
    if (!menuAbierto()) return;
    menuCompartir.hidden = true;
    menuFondo.hidden = true;
    const a = menuVuelve;
    menuVuelve = null;
    if (!foco) return;
    const donde = [a, masBtn, copiarMuelle, copiarBtn, cerrarBtn].find((b) => b && b.isConnected && seVe(b) && !b.disabled);
    if (donde) donde.focus({ preventScroll: true });
  }
  if (menuCompartir) {
    menuCompartir.addEventListener('click', (e) => {
      const op = e.target.closest('[data-compartir-op]');
      if (!op) return;
      const a = menuVuelve, enLector = menuEnLector;
      /* Un enlace sigue su camino (otra pestaña o el correo); el menu se cierra igual */
      cerrarMenuCompartir(true);
      if (op.dataset.compartirOp === 'copiar') copiarEnlace(a && a.isConnected && seVe(a) ? a : null, enLector, menuUrl);
    });
    menuCompartir.addEventListener('keydown', (e) => {
      if (!/^(ArrowDown|ArrowUp|Home|End)$/.test(e.key)) return;
      /* En «Abrir en…» las flechas son del selector */
      if (e.target === abrirEnSel) { e.stopPropagation(); return; }
      e.preventDefault();
      e.stopPropagation();
      const ops = opcionesMenu();
      const i = ops.indexOf(d.activeElement);
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? ops.length - 1 : (i + (e.key === 'ArrowUp' ? -1 : 1) + ops.length) % ops.length;
      ops[j].focus({ preventScroll: true });
    });
    /* Las flechas de lado no pasan las hojas del libro mientras el menu esta abierto */
    menuCompartir.addEventListener('keydown', (e) => { if (/^(ArrowLeft|ArrowRight|PageUp|PageDown|b|B|m|M)$/.test(e.key)) e.stopPropagation(); });
    /* El foco sale del menu (Tab, o se fue a ninguna parte): se cierra. Mientras el dedo o el raton estan APRETANDO dentro del
       menu no: Safari no da el foco a un enlace al tocarlo, y cerrarlo ahi se tragaria el toque. */
    let pulsandoMenu = false;
    menuCompartir.addEventListener('pointerdown', () => { pulsandoMenu = true; });
    ['pointerup', 'pointercancel'].forEach((ev) => addEventListener(ev, () => { setTimeout(() => { pulsandoMenu = false; }, 0); }, true));
    menuCompartir.addEventListener('focusout', (e) => {
      const a = e.relatedTarget;
      if (!menuAbierto() || (a && menuCompartir.contains(a))) return;
      if (!a && pulsandoMenu) return;
      cerrarMenuCompartir(false);
    });
    menuFondo.addEventListener('click', () => cerrarMenuCompartir(true));
    /* Escape cierra el menu y nada mas (ni el libro): va en la captura de la ventana, antes que nadie */
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !menuAbierto()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      cerrarMenuCompartir(true);
    }, true);
    addEventListener('resize', () => { if (menuAbierto()) colocarMenu(); });
  }
  /* Una hoja del aparato que nunca contesto (el navegador la dejo colgada) no deja «Compartir» muerto para siempre: al volver a
     la pagina, o al abrir otro libro (open), se puede pedir otra vez */
  d.addEventListener('visibilitychange', () => { if (d.visibilityState === 'visible') compartiendo = false; });
  if (copiarBtn) {
    /* El nombre del boton no cambia con el rotulo: «Enlace copiado» lo anuncia solo el estado (role=status), no dos veces */
    copiarBtn.setAttribute('aria-label', t('book.share'));
    copiarBtn.addEventListener('click', () => compartir(copiarBtn, false));
  }
  if (copiarMuelle) copiarMuelle.addEventListener('click', () => compartir(copiarMuelle, true));
  const wide = matchMedia('(min-width: 900px)');
  const dedo = matchMedia('(pointer: coarse)');   // se lee con el dedo: soltar el campo «Pág.» cierra el teclado
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const TURN = 900;       // lo mismo que dura la transicion de --a en base.css
  const STAGGER = 110;    // saltar desde el indice pasa las hojas en cascada
  const LEVELS = { peshat: 'Peshat', remez: 'Rémez', derash: 'Derash', sod: 'Sod' };

  const say = (o) => (o ? (o[lang] || o.en || o.es) : '');
  const h = (tag, cls, text) => {
    const x = d.createElement(tag);
    if (cls) x.className = cls;
    if (text != null) x.textContent = text;
    return x;
  };
  const seal = (cls) => {
    const x = h('span', cls);
    x.setAttribute('aria-hidden', 'true');
    x.append(h('span', cls + '-ghost'), h('span', cls + '-ink'));
    x.children[0].appendChild(markTpl.content.firstElementChild.cloneNode(true));
    x.children[1].appendChild(markTpl.content.firstElementChild.cloneNode(true));
    return x;
  };

  let pages = [];
  let leaves = [];
  let k = 0;              // hojas ya pasadas
  let spread = false;
  let timer = 0;
  let autoOpen = 0;
  let drag = null;
  let suppress = false;

  /* ---- Las paginas ---- */
  function makePages(id) {
    const term = TERMS[id], cards = CARDS[id], deep = DEEP[id];
    const title = say(term.title);
    const list = [];
    const page = (kind) => { const p = h('div', 'page page--' + kind); list.push(p); return p; };
    const script = (cls) => {
      const x = h('p', cls, term.script);
      x.dir = term.dir;
      x.lang = term.dir === 'rtl' ? 'he' : 'el';
      return x;
    };
    const run = (p, n, name) => {
      p.append(h('p', 'page__run', title), h('p', 'page__kicker', n), h('h3', 'page__title', name));
    };
    const level = (p, key) => {
      const L = deep[key];
      const sec = h('section', 'lvl');
      const head = h('header', 'lvl__head');
      head.append(h('span', 'lvl__name', LEVELS[key]),
                  h('span', 'lvl__sub', t('book.level.' + key)),
                  h('span', 'lvl__tag lvl__tag--' + L.tag, t('book.tag.' + L.tag)));
      sec.append(head, h('p', 'lvl__text', say(L)));
      p.appendChild(sec);
    };

    /* 0 · la tapa */
    const cover = page('cover');
    const turn = h('p', 'cover__turn', t('book.turn'));
    turn.appendChild(h('span', 'cover__arrow', '→')).setAttribute('aria-hidden', 'true');
    cover.append(script('cover__script'), h('h3', 'cover__title', title),
                 h('p', 'cover__gloss', say(GLOSS[id])), h('p', 'cover__lang', say(term.language)), turn);

    /* 1 · el indice — se rellena al final, cuando ya se sabe donde cae cada cosa */
    const toc = page('toc');
    toc.appendChild(h('h3', 'page__title', t('book.contents')));
    const ol = h('ol', 'toc');
    toc.appendChild(ol);
    const entries = [];

    /* 2-4 · las tres lecturas */
    [['now', 'term.tab.now'], ['history', 'term.tab.history'], ['theology', 'term.tab.theology']].forEach(([key, label], i) => {
      const p = page(key);
      run(p, '0' + (i + 1), t(label));
      p.appendChild(h('p', 'page__text', say(cards[key])));
      if (key === 'theology') {
        p.appendChild(seal('page__seal'));
        p.dataset.ink = '';
      }
      entries.push([t(label), list.length - 1, key === 'theology']);
    });

    /* 5 · la entrada a PaRDeS */
    const intro = page('deep');
    run(intro, '04', t('book.deep'));
    intro.append(h('p', 'page__sub', t('book.deepSub')), h('p', 'page__text', t('book.deepIntro')));
    if (deep.greek) intro.appendChild(h('p', 'page__note', t('book.greek')));
    entries.push([t('book.deep'), list.length - 1]);

    /* 6 · lo que se puede comprobar */
    const above = page('levels');
    above.appendChild(h('p', 'page__run', title));
    level(above, 'peshat');
    level(above, 'remez');

    /* 7 · la PARE, y lo que se ofrece. Sod va sola en la siguiente: es la
       mas especulativa y la que mas se lee despacio. */
    const below = page('levels');
    below.appendChild(h('p', 'page__run', title));
    const pare = h('div', 'pare');
    pare.append(h('p', 'pare__mark', '⛩ ' + t('book.pare')), h('p', 'pare__text', t('book.pareText')));
    below.appendChild(pare);
    level(below, 'derash');

    /* 8 · sod */
    const sod = page('levels');
    sod.appendChild(h('p', 'page__run', title));
    level(sod, 'sod');

    /* 9 · fuentes */
    const src = page('sources');
    run(src, '05', t('book.sources'));
    const refs = h('ul', 'refs');
    deep.sources.forEach((r) => refs.appendChild(h('li', null, r)));
    src.appendChild(refs);
    if (deep.checked) src.appendChild(h('p', 'page__note', t('book.checked')));
    entries.push([t('book.sources'), list.length - 1]);

    /* 10 · fin — a doble pagina queda frente a las fuentes */
    page('end').appendChild(h('p', 'page__end', t('book.end')));

    /* 11 · contratapa */
    const back = page('back');
    back.append(seal('back__seal'), script('back__script'));

    entries.forEach(([name, at, fish]) => {
      const li = h('li');
      const b = h('button', 'toc__item');
      b.type = 'button';
      b.dataset.goto = String(at);
      if (fish) b.appendChild(seal('toc__fish'));
      b.append(h('span', 'toc__name', name), h('span', 'toc__dots'), h('span', 'toc__num', String(at)));
      li.appendChild(b);
      ol.appendChild(li);
    });
    return list;
  }

  /* ---- Encuadernar ---- */
  const hard = (p) => p.classList.contains('page--cover') || p.classList.contains('page--back');
  const maxK = () => (spread ? leaves.length : leaves.length - 1);
  const toK = (p) => (spread ? Math.ceil(p / 2) : p);
  const shown = () => (spread ? [2 * k - 1, 2 * k] : [k]).filter((i) => i >= 0 && i < pages.length);

  function face(side, p, i) {
    const f = h('div', 'face face--' + side);
    if (p) {
      f.appendChild(p);
      if (hard(p)) f.classList.add('face--hard');
      if (i > 0 && i < pages.length - 1) f.appendChild(h('span', 'face__folio', String(i))).setAttribute('aria-hidden', 'true');
    }
    return f;
  }

  function layout(at) {
    spread = wide.matches;
    book.dataset.mode = spread ? 'spread' : 'single';
    block.textContent = '';
    const per = spread ? 2 : 1;
    leaves = [];
    for (let i = 0; i < Math.ceil(pages.length / per); i++) {
      const leaf = h('div', 'leaf');
      leaf.append(face('front', pages[i * per], i * per),
                  face('back', spread ? pages[i * 2 + 1] : null, i * 2 + 1));
      block.appendChild(leaf);
      leaves.push(leaf);
    }
    k = 0;
    set(toK(at), true);
    /* Si una pagina no cabe se desliza por dentro, y el borde de abajo se
       difumina para decirlo. Al llegar al final el borde vuelve a estar
       nitido. */
    if (!s.panel.hidden) measure();
  }

  function measure() {
    pages.forEach((pg) => {
      const long = () => pg.classList.toggle('is-long', pg.scrollHeight - pg.clientHeight - pg.scrollTop > 4);
      long();
      pg.onscroll = long;
    });
  }

  /* La hoja que gira va por encima de todo; al posarse, cada una a su
     monton: las pasadas crecen hacia la izquierda y las que faltan,
     hacia la derecha. */
  function settle() {
    const n = leaves.length;
    leaves.forEach((leaf, i) => {
      leaf.style.zIndex = String(i < k ? i + 1 : 2 * n - i);
      leaf.style.transitionDelay = '';
      leaf.style.transitionDuration = '';
    });
  }

  function set(nk, instant) {
    nk = Math.max(0, Math.min(maxK(), nk));
    const from = k;
    k = nk;
    const lo = Math.min(from, nk), hi = Math.max(from, nk);
    const n = leaves.length;
    clearTimeout(timer);
    if (instant) block.classList.add('is-instant');
    leaves.forEach((leaf, i) => {
      leaf.classList.remove('is-peek');
      leaf.classList.toggle('is-flipped', i < nk);
      if (!instant && i >= lo && i < hi) {
        const order = nk > from ? i - lo : hi - 1 - i;
        leaf.style.transitionDelay = order * STAGGER + 'ms';
        leaf.style.zIndex = String(3 * n + order);
      }
    });
    /* La tapa de un libro de tapa dura suena a carton; la de una revista, a
       papel como cualquier otra hoja. */
    if (!instant && nk !== from) rustle(!blandoAhora && (from === 0 || nk === 0 || (spread && (from === n || nk === n))), TURN / 1000);
    if (instant) {
      settle();
      void block.offsetWidth;
      requestAnimationFrame(() => requestAnimationFrame(() => block.classList.remove('is-instant')));
    } else {
      timer = setTimeout(settle, TURN + (hi - lo) * STAGGER);
    }

    book.dataset.state = k === 0 ? 'front' : (spread && k === n ? 'back' : 'open');
    flechas(k === 0, k === maxK());

    /* Solo se puede tocar lo que se ve: las caras tapadas no entran en el
       orden del tabulador ni las lee un lector de pantalla. */
    block.querySelectorAll('.face').forEach((f) => { f.inert = true; f.setAttribute('aria-hidden', 'true'); });
    const vis = shown();
    vis.forEach((i) => {
      const f = pages[i].parentElement;
      f.inert = false;
      f.removeAttribute('aria-hidden');
      if (pages[i].dataset.ink != null) setTimeout(() => pages[i].classList.add('is-seen'), instant ? 0 : TURN * 0.6);
    });

    const nums = vis.filter((i) => i > 0 && i < pages.length - 1);
    const total = pages.length - 2;
    folio.textContent = nums.length ? nums.join('–') + ' / ' + total : '';
    folio.setAttribute('aria-label', nums.length
      ? t('book.pageOf').replace('{n}', nums.join('–')).replace('{t}', total)
      : el('book-title').textContent);
  }

  /* ---- El libro en PDF ----------------------------------------
     Si la palabra tiene su PDF convertido (tools/books.py → BOOKS), se
     abre ese en lugar del de HTML. Lo pasa StPageFlip (page-flip), que
     dobla la hoja desde la esquina que agarras, con su curva y su sombra,
     como papel y no como una tarjeta que gira. Se carga solo al abrir el
     primer libro: quien no abre ninguno no lo descarga.

     Las paginas son <img> y no un <canvas> porque el canvas de la
     libreria no tiene en cuenta la densidad de la pantalla y en un movil
     se veria borroso. La tapa y la contratapa son de carton: giran
     rigidas; las de dentro se doblan. */
  /* ---- El sonido de la hoja ----------------------------------
     Como en un flipbook: cada hoja suena al pasar. Es una grabacion
     (public/sounds/page-flip.mp3, 1,2 s): el roce empieza enseguida y
     la hoja CAE a los 0,70 s. Ese golpe se hace coincidir con el momento
     en que la hoja animada se posa: si la hoja tarda mas, el sonido
     espera un poco; si ya venia a medio camino (el dedo la solto), se
     entra en la grabacion mas adelante.

     Las tapas —abrir el libro y cerrarlo— tienen su propia grabacion
     (public/sounds/cover.mp3, 0,55 s, cae a los 0,27 s), y suena tal
     cual: sin cambiarle tono, filtro ni volumen. Solo se espera lo justo
     para que caiga con el carton. Las hojas de dentro salen cada una un
     poco distinta para que no suenen a bucle.

     Mientras la grabacion carga (o si fallara) suena un papel hecho aqui
     con ruido. El boton del altavoz lo apaga todo; se recuerda. */
  const soundBtns = [...s.panel.querySelectorAll('[data-book-sound]')];
  let soundOn = true;
  try { soundOn = localStorage.getItem('book-sound') !== 'off'; } catch (err) { /* sin almacenamiento */ }
  let ac = null;
  /* Un libro que se abre SIN un toque —la direccion con #libro, atras,
     adelante— no puede hacer sonar nada: sin un toque el navegador deja el
     audio dormido, y lo que se programara esperaria y sonaria encima de otro
     toque, segundos despues. Mientras el audio no exista, hasta el primer
     toque o tecla no se crea (audio() devuelve null) y los sonidos se saltan
     solos; si ya existia porque se toco antes, sigue sonando lo de siempre
     salvo el golpe (openFlip). Va antes que los demas escuchadores de
     pointerdown para que el primer toque ya cuente. */
  let sinToque = false;
  ['pointerdown', 'keydown'].forEach((ev) => d.addEventListener(ev, () => { sinToque = false; }, true));
  let grain = null;
  let master = null;
  let sample = null;
  let cover = null;
  let thump = null;       // el libro contra la mesa
  let thumpReady = null;
  let blandoAhora = false; // el libro que se abre es de pasta blanda: su golpe contra la mesa es mas flojo
  const SLAM_HIT = 0.775; // en sounds/slam.mp3: el golpe (antes, casi silencio)
  const IMPACT = 396;     // cuando toca la mesa en book-throw (base.css: 55% de 720 ms)
  const ARRIVE = 120;     // el libro en PDF que llega tras la carga: se asienta a los 120 ms de empezar flip-llega
  const HIT = 0.70;       // en la grabacion: cuando cae la hoja
  const CUT = 0.95;       // y donde se corta: despues queda un clic suelto
  const COVER_HIT = 0.27; // en la de las tapas: cuando cae el carton

  const paintSound = () => soundBtns.forEach((b) => b.setAttribute('aria-pressed', String(soundOn)));
  paintSound();
  const cambiarSonido = () => {
    soundOn = !soundOn;
    paintSound();
    try { localStorage.setItem('book-sound', soundOn ? 'on' : 'off'); } catch (err) { /* nada */ }
    if (soundOn) rustle(false, 0.7);
    else callarVoz();
  };
  soundBtns.forEach((b) => b.addEventListener('click', cambiarSonido));

  function audio() {
    if (ac) return ac;
    if (sinToque) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    /* Bajito: acompaña la lectura, no la interrumpe (un 25% de lo que
       sonaba al principio). */
    master.gain.value = 0.25;
    master.connect(ac.destination);
    /* Dos segundos de papel: ruido cuya fuerza cambia a saltos cortos
       (6-26 ms) y, muy de vez en cuando, un chasquido. */
    const sr = ac.sampleRate, n = sr * 2;
    const a = new Float32Array(n);
    let amp = 0.6, target = 0.6, next = 0;
    for (let i = 0; i < n; i++) {
      if (i >= next) { target = 0.2 + Math.random() * 0.8; next = i + sr * (0.006 + Math.random() * 0.02); }
      amp += (target - amp) * 0.004;
      a[i] = (Math.random() * 2 - 1) * amp + (Math.random() < 0.0006 ? (Math.random() * 2 - 1) * 0.9 : 0);
    }
    grain = ac.createBuffer(1, n, sr);
    grain.copyToChannel(a, 0);
    const load = (file, keep) => fetch(import.meta.env.BASE_URL + 'sounds/' + file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((buf) => ac.decodeAudioData(buf))
      .then(keep)
      .catch(() => { /* se queda el papel hecho con ruido */ });
    load('page-flip.mp3', (dec) => { sample = dec; });
    load('cover.mp3', (dec) => { cover = dec; });
    thumpReady = load('slam.mp3', (dec) => { thump = dec; });
    return ac;
  }

  const filterOf = (c, type, f, q, gain) => {
    const x = c.createBiquadFilter();
    x.type = type;
    x.frequency.value = f;
    if (q) x.Q.value = q;
    if (gain) x.gain.value = gain;
    return x;
  };

  /* El carton retumba un poco al caer */
  function boom(c, tl) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(105, tl);
    o.frequency.exponentialRampToValueAtTime(48, tl + 0.16);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, tl);
    og.gain.exponentialRampToValueAtTime(0.45, tl + 0.008);
    og.gain.exponentialRampToValueAtTime(0.0001, tl + 0.26);
    o.connect(og).connect(master);
    o.start(tl);
    o.stop(tl + 0.3);
  }

  function playSample(c, heavy, land) {
    const rate = heavy ? 0.72 : 0.96 + Math.random() * 0.08;
    const t0 = c.currentTime + 0.01;
    const lead = land - HIT / rate;            // cuanto esperar para caer a la vez
    const at = t0 + Math.max(0, lead);
    const from = Math.min(HIT - 0.05, Math.max(0, -lead * rate));   // o cuanto saltarse
    const src = c.createBufferSource();
    src.buffer = sample;
    src.playbackRate.value = rate;
    const g = c.createGain();
    const vol = heavy ? 1.2 : 1;
    g.gain.setValueAtTime(from > 0 ? 0.0001 : vol, at);
    if (from > 0) g.gain.exponentialRampToValueAtTime(vol, at + 0.03);
    let chain = src;
    if (heavy) chain = chain.connect(filterOf(c, 'lowshelf', 220, 0, 6)).connect(filterOf(c, 'lowpass', 2300, 0.7));
    chain.connect(g).connect(master);
    src.start(at, from, CUT - from);
    if (heavy) boom(c, at + (HIT - from) / rate);
  }

  /* EL LIBRO CAE SOBRE LA MESA. El golpe de la grabacion se hace caer
     justo cuando el libro toca la mesa en la animacion: se entra en ella
     saltandose parte del silencio de antes. Si la grabacion aun no habia
     llegado (el primer libro que se abre), suena en cuanto llega, si
     todavia esta a tiempo; si ya es tarde, mejor callar que sonar
     despues del golpe.

     El golpe suena cuando el libro SE VE, no cuando se toca. En el libro
     de texto es lo mismo: aparece al instante. En el de PDF no: mientras
     llega solo se ve la carga, y un golpe ahi sonaba a un libro que aun no
     estaba (openFlip lo llama al revelarse). `from`: el momento del toque,
     para que caiga con el carton si el libro llego antes de verse la
     carga. `soft`: el libro se ve con la carga ya vista, tras un
     reintento o sin movimiento; se asienta con la entrada suave de
     flip-llega y mas bajo.
     En ambos casos el golpe llega sin un toque al lado: si el audio aun
     esta dormido, se espera a que despierte y play() lo descarta si ya es
     tarde (asi no suena sobre otro toque, segundos despues). */
  function slam(from, soft) {
    if (!soundOn) return;
    const c = audio();
    if (!c) return;
    const later = soft || from != null;
    const opened = from == null ? performance.now() : from;
    const hit = quiet.matches ? 0 : (soft ? ARRIVE : IMPACT) / 1000;
    const play = () => {
      const late = (performance.now() - opened) / 1000;
      const lead = hit - late;                  // lo que falta para el golpe
      if (!thump || lead < -0.08) return;
      const src = c.createBufferSource();
      src.buffer = thump;
      const g = c.createGain();
      g.gain.value = (soft ? 0.38 : 0.6) * (blandoAhora ? 0.6 : 1);   // es mucho mas fuerte que las hojas; el de una revista, menos
      src.connect(g).connect(master);
      src.start(c.currentTime + 0.01, Math.max(0, SLAM_HIT - Math.max(0, lead)));
    };
    const go = () => { if (thump) play(); else if (thumpReady) thumpReady.then(play); };
    if (c.state === 'running') go();
    else if (later) c.resume().then(go, () => { /* no se pudo despertar: sin golpe */ });
    else { c.resume(); go(); }
  }

  /* Despierta el audio con el toque, que es lo unico que los navegadores
     aceptan, sin hacer sonar nada: el golpe del libro en PDF suena
     segundos despues, cuando ya no hay un toque. (Safari de iPhone, ademas
     de «suspended», usa «interrupted»: por eso «no running».) */
  function wake() {
    if (!soundOn) return;
    const c = audio();
    if (c && c.state !== 'running') c.resume().catch(() => { /* sin toque: se queda dormido */ });
  }

  /* Cargar los sonidos al tocar una palabra: el libro se abre un momento
     despues y el golpe ya esta listo. */
  d.addEventListener('pointerdown', (e) => {
    if (soundOn && !ac && e.target.closest && e.target.closest('.term')) audio();
  }, true);

  /* La de las tapas, entera y sin tocar: solo cuando empieza */
  function playCover(c, land) {
    const src = c.createBufferSource();
    src.buffer = cover;
    src.connect(master);
    src.start(c.currentTime + 0.01 + Math.max(0, land - COVER_HIT));
  }

  /* «¿QUIÉN HABLA?»: la voz de quien se acaba de elegir (lector/sonidosVoces.js; se trae al abrir las tres personas). Suena con el toque o no
     suena: si el modulo o el audio tardan, se deja pasar, para que no llegue tarde. Una calla a la otra. */
  let sonidosVoces = null, vozSonando = null, turnoVoz = 0;
  const traerVoces = () => (sonidosVoces ||= import('./lector/sonidosVoces.js').catch(() => { sonidosVoces = null; return null; }));
  function callarVoz() {
    turnoVoz++;
    if (vozSonando) { vozSonando(); vozSonando = null; }
  }
  function tocarVoz(cual) {
    callarVoz();
    if (!soundOn) return;
    const c = audio();
    if (!c) return;
    const turno = turnoVoz, desde = performance.now();
    const despierto = c.state === 'running' ? null : c.resume();      // dentro del toque: iPhone no lo acepta despues
    Promise.all([traerVoces(), despierto]).then(([m]) => {
      if (m && turno === turnoVoz && performance.now() - desde < 400) vozSonando = m.sonar(c, master, cual);
    }).catch(() => { /* sin sonido, el boton hace lo suyo igual */ });
  }
  d.addEventListener('visibilitychange', () => { if (d.hidden) callarVoz(); });

  /* `heavy`: es carton. `land`: en cuantos segundos se posa la hoja. */
  function rustle(heavy, land) {
    if (!soundOn) return;
    const c = audio();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    if (heavy && cover) { playCover(c, land); return; }
    if (sample) { playSample(c, heavy, land); return; }
    const t0 = c.currentTime + 0.01;
    const d = Math.max(0.25, land);
    const noise = (at, len) => {
      const src = c.createBufferSource();
      src.buffer = grain;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      src.start(at, Math.random() * 1.2, len);
      return src;
    };
    const filter = (type, f, q) => filterOf(c, type, f, q);

    /* El barrido: sube mientras la hoja se levanta y baja al caer */
    const lo = heavy ? 380 : 1100, hi = (heavy ? 1300 : 3400) * (0.9 + Math.random() * 0.2);
    const bp = filter('bandpass', lo, 0.8);
    bp.frequency.setValueAtTime(lo, t0);
    bp.frequency.exponentialRampToValueAtTime(hi, t0 + d * 0.4);
    bp.frequency.exponentialRampToValueAtTime(lo * 0.8, t0 + d);
    const g = c.createGain();
    const peak = heavy ? 0.28 : 0.42;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.07);
    g.gain.exponentialRampToValueAtTime(peak * 0.45, t0 + d * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.08);
    noise(t0, d + 0.12).connect(filter('highpass', heavy ? 180 : 500)).connect(bp).connect(g).connect(master);

    /* El golpe al posarse */
    const tl = t0 + d * 0.92;
    const fg = c.createGain();
    const fl = heavy ? 0.18 : 0.09;
    fg.gain.setValueAtTime(0.0001, tl);
    fg.gain.exponentialRampToValueAtTime(heavy ? 0.55 : 0.3, tl + 0.006);
    fg.gain.exponentialRampToValueAtTime(0.0001, tl + fl);
    noise(tl, fl + 0.02).connect(filter('lowpass', heavy ? 650 : 1700)).connect(fg).connect(master);

    if (heavy) boom(c, tl);
  }

  const flipBox = el('flip');
  const pausaEfectosBtn = lz('[data-lector-pausa-efectos]');
  const pintarPausaEfectos = () => {
    pausaEfectosBtn.hidden = !flipBox.querySelector('.eb-acento') || quiet.matches;
    const pausa = flipBox.hasAttribute('data-eb-pausa');
    pausaEfectosBtn.setAttribute('aria-pressed', String(pausa));
    pausaEfectosBtn.setAttribute('aria-label', tl('efPausa'));
    pausaEfectosBtn.title = tl('efPausa');
  };
  const alternarPausaEfectos = () => {
    flipBox.toggleAttribute('data-eb-pausa');
    pintarPausaEfectos();
  };
  pausaEfectosBtn.addEventListener('click', alternarPausaEfectos);
  quiet.addEventListener('change', pintarPausaEfectos);
  const copias = new WeakMap();   // boton de copiar de una hoja → el texto que copia (lector/copiaEnPdf.js)
  const gemelos = new WeakMap();  // gemelo de una hoja → su boton ({ tipo, texto | url, aspecto })
  const efectos = new WeakMap();  // boton de una hoja (gemelo o enlace de siempre) con efectos → su mano (lector/efectoBotonLector.js)
  /* LOS GEMELOS DE LOS BOTONES (lector/gemeloBoton.js). Su nombre para quien no ve: el de copiar dice lo que dice el boton
     (o «Copiar mensaje»); el de ir, ademas, a que dominio lleva y que se abre en otra pestaña. Los huecos se llenan con una
     funcion, y primero el del dominio: un «{u}» o un «$&» escrito en el boton se queda como texto. */
  const etiquetaDeBoton = (b) => nombreDeBoton(b, tl);
  /* Un boton de ahora (su enlace trae `ef`, lector/efectoBoton.js) dice lo que hace aunque su texto no lo diga («Copiar: …»,
     «Copiar prompt: …»); uno de antes se llama como siempre. */
  const conEfecto = (b) => !!b && !!b.aspecto && b.aspecto.ef !== undefined;
  /* El gemelo de un boton con aspecto, con la cara recortada de la MISMA imagen de su pagina. null si su caja no sirve:
     entonces queda el boton de siempre. La letra de «Copiado» se apunta en `letras` solo si el gemelo salio: sale de la
     lista fija de las notas (FUENTES_NOTA) y la pide hojaNota.ponerFuente, la misma que usan las notas (una hoja por letra). */
  const gemeloDe = (boton, L, img, leerNota, letras) => {
    const g = armarGemelo(d, { tipo: boton.tipo, url: boton.url, aspecto: boton.aspecto, L, etiqueta: etiquetaDeBoton(boton) });
    if (!g) return null;
    const foto = g.querySelector('.flip__boton-foto');
    const igualar = () => { const src = img.currentSrc || img.src; if (src && foto.src !== src) foto.src = src; };
    if (!img.complete || !img.currentSrc) img.addEventListener('load', igualar, { once: true });
    igualar();
    gemelos.set(g, boton);
    const id = leerNota && boton.aspecto.fu ? fuenteDeBoton(boton.aspecto.fu, leerNota.FUENTES_NOTA) : null;
    if (id) letras.push([g.querySelector('.flip__boton-rotulo'), id]);
    return g;
  };
  let fb = null;
  let fbInfo = null;
  let fbGen = 0;
  /* El resaltado de las notas de este libro (lector/resalteLector.js): las animaciones de sus paginas. Se para al cerrar y al armar de nuevo. */
  let controlResalte = null;
  /* Los efectos de los botones de ESTE libro (lector/efectoBotonLector.js): sus manos, el modulo y lo que paso en esta visita
     (los anillos que ya salieron y los botones ya tocados no se repiten al reencuadernar; un libro nuevo empieza de cero) */
  const efectosVivos = new Set();
  let moduloEfecto = null;
  let memoriaEfectos = { anillos: new Set(), tocados: new Set() };
  const soltarEfectos = () => {
    for (const a of efectosVivos) a.parar();
    efectosVivos.clear();
    pausaEfectosBtn.hidden = true;
  };
  let heavy = false;     // la hoja que gira ahora es de carton
  /* Cuanto tarda en girar: la hoja, casi lo que tarda en caer la
     grabacion; el carton, lo que tarda la grabacion lenta de las tapas. */
  const LIGHT = quiet.matches ? 300 : 850;
  const HEAVY = quiet.matches ? 300 : 1300;

  /* ---- La carga ----------------------------------------------
     Un libro en PDF son diez imagenes y una libreria. Antes se abria el
     panel con una caja vacia y se confiaba en que todo llegara: si la
     libreria o una imagen se quedaban a medias, el libro no salia o salia
     roto, y a nadie se le decia nada. Ahora el libro no se ve hasta estar
     ENTERO —libreria, texto y las paginas descargadas y decodificadas— y
     mientras tanto la rosa de styles/carga.css dice que esta pasando:
     una marca por pagina que se enciende cuando esa pagina llega.

     Si pasan SLOW ms sin terminar, ofrece abrir lo que ya haya (si la tapa
     y el primer pliego estan) o leerlo en texto. Si algo falla de verdad,
     reintentar o leerlo en texto. Cada paso comprueba `fbGen`: cerrar el
     panel o abrir otro libro lo deja todo sin efecto. */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SHOW = 300;          // lo que tarda en aparecer la carga (animation-delay en carga.css)
  const MIN_SHOW = 900;      // si llego a verse, que se vea lo bastante para leerse
  const SLOW = 7000;         // desde aqui «va lento»
  const STALL = 12000;       // una imagen sin respuesta en tanto tiempo se pide de nuevo
  const DECODE_CAP = 1500;   // lo maximo que se espera a que una imagen termine de decodificarse
  const RETRIES = 2;         // ...hasta dos veces
  const AT_ONCE = 4;         // paginas que se piden a la vez
  const FIRST_VIEW = 3;      // la tapa y el primer pliego: con eso ya se puede abrir
  const ABORT = new Error('abort');
  const REOPEN = 'jl-libro';  // sessionStorage: el libro a reabrir tras recargar
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));

  const ld = {
    root: el('book-load'),
    marks: el('book-load-ticks'),
    title: el('book-load-title'),
    step: el('book-load-step'),
    count: el('book-load-count'),
    see: el('book-load-see'),
    note: el('book-load-note'),
    acts: el('book-load-actions'),
    now: s.panel.querySelector('[data-book-now]'),
    retry: s.panel.querySelector('[data-book-retry]'),
    text: s.panel.querySelector('[data-book-text]'),
    n: 0, ok: new Set(), t0: 0, timer: 0, late: false, skip: null,
  };
  let cur = null;            // el libro en PDF que se esta abriendo (para reintentar)
  let booting = false;       // mientras llega: las flechas del teclado no pasan nada

  /* Que botones y que aviso toca: «lento» o «fallo», segun el momento */
  function ldSync() {
    const err = ld.root.classList.contains('is-falla');
    let first = true;
    for (let i = 0; i < Math.min(FIRST_VIEW, ld.n); i++) if (!ld.ok.has(i)) first = false;
    ld.now.hidden = !(ld.late && first && !err && ld.skip);
    ld.retry.hidden = !err;
    ld.text.hidden = !((ld.late || err) && cur && cur.f.v.texto);   // un libro solo en PDF no tiene texto que ofrecer
    ld.acts.hidden = ld.now.hidden && ld.retry.hidden && ld.text.hidden;
    ld.note.hidden = !(ld.late || err);
    put(ld.note, ld.note.hidden ? '' : tb(err ? 'book.load.fail' : 'book.load.slow'));
  }
  /* Solo se escribe si cambia: la region es `role="status"`, y reescribir el
     mismo texto en cada pagina que llega haria que el lector de pantalla lo
     repitiera una y otra vez. */
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function ldStep(key) {
    put(ld.step, tb('book.load.s.' + key));
    ld.count.textContent = '';
  }
  function ldPage(i) {
    ld.ok.add(i);
    const m = ld.marks.children[i];
    if (m) m.classList.add('is-lista');
    ld.count.textContent = tb('book.load.count').replace('{n}', ld.ok.size).replace('{t}', ld.n);
    ld.root.style.setProperty('--p', String(ld.ok.size / ld.n));
    ldSync();
  }
  function ldBegin(id, n) {
    clearTimeout(ld.timer);
    ld.n = n; ld.ok = new Set(); ld.late = false; ld.skip = null;
    ld.t0 = performance.now();
    ld.title.textContent = tb('book.load.title').replace('{w}', fbInfo.titulo);
    ld.see.textContent = tb('book.load.see').replace('{t}', n);
    /* Sus botones, tambien en el idioma del libro (Panels.astro los trae en el de la pagina) */
    ld.now.textContent = tb('book.load.now');
    ld.retry.textContent = tb('book.load.retry');
    ld.text.textContent = tb('book.load.text');
    if (lectorLang !== lang) ld.root.setAttribute('lang', lectorLang); else ld.root.removeAttribute('lang');
    /* Una marca por pagina, repartidas en el aro desde arriba, hacia la
       derecha. Cada una es una raya corta y un poco distinta de su vecina
       —el angulo, donde empieza, lo larga que es y cuanto se curva—, como
       las pone una mano. El «pulso» sale de un numero fijo por posicion, no
       del azar: el mismo libro dibuja siempre la misma rosa. */
    ld.marks.textContent = '';
    for (let i = 0; i < n; i++) {
      const jit = (k) => { const x = Math.sin((i + 1) * 91.17 + k * 17.31) * 10000; return x - Math.floor(x) - 0.5; };
      const y0 = 54 + jit(2) * 2.6;
      const len = 10.5 + jit(3) * 3.2;
      const m = d.createElementNS(SVG_NS, 'path');
      m.setAttribute('class', 'carga__marca');
      m.setAttribute('pathLength', '1');
      m.setAttribute('d', 'M' + (jit(5) * 0.8).toFixed(1) + ',' + y0.toFixed(1)
        + ' Q' + (jit(4) * 2.2).toFixed(1) + ',' + (y0 + len / 2).toFixed(1)
        + ' ' + (jit(6) * 0.9).toFixed(1) + ',' + (y0 + len).toFixed(1));
      m.setAttribute('transform', 'rotate(' + (180 + (360 * i) / n + jit(1) * 5).toFixed(1) + ')');
      m.style.setProperty('--i', String(i));
      m.style.setProperty('--n', String(n));
      ld.marks.appendChild(m);
    }
    ld.root.style.setProperty('--p', '0');
    ld.root.className = 'carga';
    ld.root.hidden = false;
    s.panel.setAttribute('data-carga', '');
    flipBox.setAttribute('data-carga', '');
    ldStep('lib');
    ld.timer = setTimeout(() => { ld.late = true; ldSync(); }, SLOW);
    ldSync();
  }
  function ldFail() {
    clearTimeout(ld.timer);
    ld.skip = null;
    ld.root.classList.add('is-falla');
    put(ld.step, '');
    ld.count.textContent = '';
    ldSync();
    if (s.panel.contains(d.activeElement) || d.activeElement === d.body) {
      ld.retry.focus({ preventScroll: true });
    }
  }
  function ldStop() {
    clearTimeout(ld.timer);
    ld.skip = null;
    ld.root.hidden = true;
    s.panel.removeAttribute('data-carga');
    flipBox.removeAttribute('data-carga');
  }

  /* El libro esta listo. Si la carga llego a verse, se queda lo justo para
     leerse, dice «Listo» y se va; si el libro estaba en cache y llego antes
     de que ella apareciera, no se llega a ver nada.
     Devuelve false si ya no toca (se cerro o se abrio otro), y si no, si la
     carga llego a verse ('visto') o no ('enseguida'): de eso depende cuando
     suena el golpe del libro (openFlip). */
  async function reveal(book, gen) {
    const alive = () => gen === fbGen && fb === book;
    clearTimeout(ld.timer);
    const seen = performance.now() - ld.t0 - SHOW;
    if (seen > 0 && !quiet.matches) {
      put(ld.step, tb('book.load.s.done'));
      ld.count.textContent = '';
      ld.root.classList.add('is-listo');
      await nap(Math.max(0, MIN_SHOW - seen) + 520);
      if (!alive()) return false;
      ld.root.classList.add('is-sale');
      await nap(240);
      if (!alive()) return false;
    }
    s.panel.setAttribute('data-llego', '');
    ldStop();
    if (!quiet.matches) {
      flipBox.classList.add('is-llega');
      setTimeout(() => flipBox.classList.remove('is-llega'), 600);
    }
    return seen > 0 ? 'visto' : 'enseguida';
  }

  /* La libreria, con tres intentos: un hipo de red no debe dejar el libro
     sin abrir (y un `import()` que fallaba no avisaba a nadie). */
  let pageFlipLib = null;
  let libDead = false;       // la libreria no llego: reintentar aqui no sirve, hay que recargar
  async function getLib() {
    if (pageFlipLib) return pageFlipLib;
    let err;
    for (let i = 0; i < 3; i++) {
      try { return (pageFlipLib = await import('page-flip')); }
      catch (e) { err = e; await nap(500 * (i + 1)); }
    }
    libDead = true;
    throw err;
  }

  /* Lo que el PDF tiene escrito: ayuda a quien no ve la imagen, no es lo
     que se espera, asi que no puede retener el libro. */
  function getTexts(info) {
    /* Un libro privado (/vista/) ya trae sus textos y enlaces: no hay pages.json que pedir */
    if (info.textos) return Promise.resolve(info.textos);
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 8000);
    return fetch(info.base + 'pages.json?v=' + info.v, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .finally(() => clearTimeout(to));
  }

  /* `info.src(i, w, retry)`: un libro privado (/vista/) da la direccion de cada pagina por su cuenta */
  const pageSrc = (info, i, w, retry) => (info.src
    ? info.src(i, w, retry)
    : info.base + String(i + 1).padStart(2, '0') + '-' + w + '.jpg?v=' + info.v + (retry ? '&r=' + retry : ''));
  /* Con ahorro de datos o red de 3G para abajo, solo la imagen de 900 */
  const frugal = () => {
    const c = navigator.connection;
    return !!c && (c.saveData || ['slow-2g', '2g', '3g'].includes(c.effectiveType));
  };

  /* Trae UNA pagina: resuelve cuando esta descargada Y decodificada (sin lo
     segundo, el primer giro la pintaba a medias). Si falla, o no contesta
     en STALL ms, la pide de nuevo con otra URL, para saltarse una respuesta
     rota o una conexion colgada; a la tercera se rinde. */
  function bring(info, img, i, gen, slim) {
    return new Promise((resolve, reject) => {
      let tries = 0;
      let dog = 0;
      const again = () => {
        clearTimeout(dog);
        img.onload = img.onerror = null;
        if (gen !== fbGen) { reject(ABORT); return; }
        if (++tries > RETRIES) { reject(new Error('page ' + (i + 1))); return; }
        setTimeout(go, 350 * tries);
      };
      const go = () => {
        if (gen !== fbGen) { reject(ABORT); return; }
        img.onload = () => {
          clearTimeout(dog);
          img.onload = img.onerror = null;
          /* Decodificada, pero sin esperarla de mas: con la pestaña oculta el
             navegador no decodifica y `decode()` no se resuelve hasta que se
             vuelve (probado), y el libro se quedaria esperando para siempre.
             Si la imagen esta rota, `decode()` la rechaza y se pide de nuevo. */
          const decoded = img.decode && !d.hidden
            ? Promise.race([img.decode(), nap(DECODE_CAP)])
            : Promise.resolve();
          decoded.then(resolve, again);
        };
        img.onerror = again;
        dog = setTimeout(again, STALL);
        if (!slim) img.srcset = pageSrc(info, i, 900, tries) + ' 900w, ' + pageSrc(info, i, 1600, tries) + ' 1600w';
        img.src = pageSrc(info, i, 900, tries);
      };
      go();
    });
  }

  /* Todas, de AT_ONCE en AT_ONCE y por orden (la tapa primero): asi cada
     una tiene el ancho de banda para si y las marcas se encienden en fila. */
  function bringAll(info, imgs, gen, got) {
    const slim = frugal();
    return new Promise((resolve, reject) => {
      let next = 0;
      let live = 0;
      let left = imgs.length;
      let dead = false;
      const pump = () => {
        while (!dead && live < AT_ONCE && next < imgs.length) {
          const i = next++;
          live++;
          bring(info, imgs[i], i, gen, slim).then(() => {
            live--; left--;
            got(i);
            if (left) pump(); else resolve();
          }, (e) => { dead = true; reject(e); });
        }
      };
      pump();
    });
  }

  /* DOS MANERAS DE MIRAR EL MISMO LIBRO. En pantalla ancha se ve el
     pliego entero. En el movil el libro es el mismo —dos paginas, el
     mismo papel, la misma curva— y cada pagina ocupa la pantalla, asi
     que la pantalla solo abarca una: una «camara» va de una a otra.
     Pasar de la izquierda a la derecha es deslizar la mirada; pasar de
     la derecha a la siguiente es girar la hoja de verdad, y la camara la
     acompaña hasta que se posa. Asi el movil ve el mismo pliego, el mismo
     lomo y la misma hoja que se dobla que el ordenador.

     `side` es hacia donde mira: 'l', 'r' o 'c' (el pliego entero). En
     pantalla ancha tambien se usa: cerrado, el libro se centra sobre la
     tapa ('r') o la contratapa ('l'). */
  let cam = false;
  let side = 'c';
  let pw = 0;
  let lastVis = [];      // las paginas que se ven ahora (para la lupa)
  let g = null;          // el dedo, mientras esta sobre el libro

  /* CUANTO CABE. El libro ocupa lo que la banda y el muelle le dejan: se MIDEN (no son un numero fijo), asi el libro nunca
     los pisa y crece cuando el asa los esconde. En pantalla ancha se le quita tambien el ancho de las dos columnas de las
     flechas; en el telefono, el hueco del asa y de «Volver» bajo el libro (el margen del marco, base.css `--l-hueco`).
     Una banda que flota (un telefono de lado: solo queda la ×) no le quita alto. */
  function flipSize(ratio) {
    const two = wide.matches;
    const rem = parseFloat(getComputedStyle(d.documentElement).fontSize) || 16;
    const baja = innerHeight <= 460;
    const arriba = seVe(banda) && getComputedStyle(banda).position !== 'absolute' ? banda.getBoundingClientRect().bottom : 0;
    const abajo = seVe(ruta) ? innerHeight - ruta.getBoundingClientRect().top : 0;
    /* El aviso breve se posa encima del muelle (base.css, .book__toast): sabe cuanto mide por aqui */
    s.panel.style.setProperty('--l-suelo', Math.max(0, Math.round(abajo)) + 'px');
    /* Y la hoja «Sobre este libro» cae justo debajo de la banda (de 820 px para arriba) */
    s.panel.style.setProperty('--l-techo', Math.max(0, Math.round(arriba)) + 'px');
    const hueco = parseFloat(getComputedStyle(marco).marginBottom) || 0;
    const aLosLados = lados.reduce((a, l) => a + (seVe(l) ? l.getBoundingClientRect().width : 0), 0);
    /* El aire del libro: los cartones asoman por arriba y por abajo, y la sombra pide un poco mas */
    const room = Math.max(baja ? 120 : 240, innerHeight - arriba - abajo - hueco - 1.5 * rem);
    const w = Math.floor(Math.min(two ? (innerWidth - aLosLados - 40) / 2 : innerWidth - aLosLados - 28, room * ratio, 640));
    return { cam: !two, pw: w, ph: Math.round(w / ratio) };
  }

  /* Pliegos con tapa: [0] · [1,2] · [3,4] … y, si hay numero par de
     paginas, la contratapa sola al final. Un pliego se nombra por su
     primera pagina, igual que lo hace la libreria. */
  const count = () => fb.getPageCount();
  const pagesOf = (i) => paginasDe(i, count());
  const spreadOf = (p) => pliegoDe(p, count());

  function aim(ms) {
    flipBox.style.setProperty('--cam-ms', Math.round(ms || 0) + 'ms');
    flipBox.style.translate = (side === 'r' ? -pw / 2 : side === 'l' ? pw / 2 : 0) + 'px 0';
  }

  /* Pone el libro en el pliego `i`: camara, cartones, canto, flechas y
     contador. Se llama cuando la hoja EMPIEZA a girar, con lo que va a
     pasar, y no cuando termina: asi el libro se centra y el carton se
     aparta a la vez que cae la tapa, no un segundo despues. */
  function show(i, ms) {
    if (!fb) return;
    const n = count();
    const v = pagesOf(i);
    if (v.length === 1) side = i === 0 ? 'r' : 'l';
    else if (!cam) side = 'c';
    else if (side === 'c') side = 'l';
    aim(ms);

    const vis = cam ? [side === 'l' ? v[0] : v[v.length - 1]] : v;
    lastVis = vis;
    /* Un boton apagado con el foco lo suelta, y el teclado deja de llegar: se cuida aqui (rescatarFoco) */
    const tenia = d.activeElement;
    flechas(vis[0] === 0, vis[vis.length - 1] >= n - 1);
    rescatarFoco(tenia);

    /* Cerrado solo hay tapa; al final, contratapa. El canto de cada lado
       crece con las hojas que tiene encima. */
    flipBox.dataset.at = i === 0 ? 'front' : (v.length === 1 ? 'back' : 'open');
    const deep = pw * 0.016;
    const thick = (c) => (c > 0 ? (2 + deep * c / n).toFixed(1) + 'px' : '0px');
    flipBox.style.setProperty('--stack-l', thick(i === 0 ? 0 : v[0]));
    flipBox.style.setProperty('--stack-r', thick(n - 1 - v[v.length - 1]));

    /* El contador sigue la numeracion impresa del PDF (tools/books.py la
       lee del pie de las paginas). Tapas y guardas no llevan numero. */
    const total = folioTotal();
    const nums = vis.map(folioNum).filter((x) => x != null);
    folio.textContent = nums.length ? nums.join('–') + ' / ' + total : '';
    folio.setAttribute('aria-label', nums.length
      ? tl('paginaDe').replace('{n}', nums.join('–')).replace('{t}', total)
      : el('book-title').textContent);
    /* El campo «Pág.» y la pastilla del asa dicen lo mismo que el folio. Lo que se esta escribiendo no se pisa. */
    if (d.activeElement !== campo && !dragBar) ponerCampo(rotuloDe(vis));
    /* Sin numero: la tapa, la contratapa o una hoja de antes del «1» impreso (pliegos.js → etiquetaDeHoja). Nunca se cuentan
       imagenes: una sola numeracion en el campo, la barra y el asa. */
    asaFolio.textContent = nums.length ? nums.join('–') + ' / ' + total
      : tl(etiquetaDeHoja(num, vis[0] === 0 ? 0 : vis[vis.length - 1], n).clave);

    flipBox.querySelectorAll('.flip__page').forEach((p, x) => {
      const on = vis.includes(x);
      p.inert = !on;
      p.toggleAttribute('aria-hidden', !on);
    });
    pintarMarcar();
    /* La barra y «Volver» siguen al libro (con un viaje en marcha, al lugar adonde va) */
    const dest = rec.destino();
    syncRuta(dest == null ? v[0] : dest);
  }

  /* La numeracion que se ve: la impresa del PDF si la tiene (tools/books.py la lee del pie de las paginas); tapas y guardas no
     llevan numero (null) */
  let num = numeracion(0);    // pliegos.js: la cuenta de este libro (se hace al encuadernar)
  const folioNum = (x) => num.folioDe(x);
  const folioTotal = () => num.total;
  /* Lo que se lee en el campo para unas paginas: «6–7», «4», o, si no llevan numero, su nombre («Portada», «Respaldo de
     portada», «Respaldo de contraportada», «Contraportada»; pliegos.js → etiquetaDeHoja). Nunca una raya. */
  const rotuloDe = (pags) => pags.map(folioNum).filter((x) => x != null).join('–')
    || (pags.length ? tl(etiquetaDeHoja(num, pags[pags.length - 1] === count() - 1 ? pags[pags.length - 1] : pags[0], count()).clave) : '');
  /* El campo con un numero dice «Pág. 12 de 120»; con un nombre («Portada»), solo el nombre, escrito aparte (hasta dos renglones) con el
     campo transparente encima: crecia con el nombre y tapaba las flechas del telefono */
  const ponerCampo = (texto) => {
    const nombre = !!texto && !/\d/.test(texto);
    campo.value = texto;
    campoNombre.textContent = nombre ? texto : '';
    campo.style.setProperty('--letras', String(nombre ? 4 : Math.min(13, texto.length)));   // «1233–1234» se lee entero
    campoCaja.toggleAttribute('data-nombre', nombre);
  };
  /* ...y para un valor de la barra: en el telefono, esa pagina; en pantalla ancha, su pliego */
  const rotuloDeBarra = (valor) => {
    const x = Math.max(0, Math.min(count() - 1, Math.round(Number(valor)) - 1));
    return rotuloDe(cam ? [x] : pagesOf(spreadOf(x)));
  };

  /* Un boton que se apaga con el foco encima lo suelta; el foco pasa a otro control que sirva (o al libro) para que el teclado
     (flechas, Inicio, Fin, B) siga llegando */
  function rescatarFoco(tenia) {
    if (!tenia || !s.panel.contains(tenia) || !(tenia.disabled || tenia.hidden)) return;
    const sirve = (b) => b && b !== tenia && !b.disabled && seVe(b);
    const antes = prevBtns.find(sirve), despues = nextBtns.find(sirve);
    const orden = prevBtns.includes(tenia) ? [despues, bar, backBtn] : nextBtns.includes(tenia) ? [antes, bar, backBtn]
      : tenia === backBtn ? [contBtn, bar, antes, despues] : [antes, despues, bar];
    const donde = orden.find(sirve) || [antes, despues, bar, contBtn, asa].find(sirve);
    if (donde) donde.focus({ preventScroll: true });
    else if (seVe(cerrarBtn)) cerrarBtn.focus({ preventScroll: true });
  }

  /* ---- Recorrer el libro: Volver, Contenido y la barra ---- */
  let contenidoAt = -1;       // la primera hoja del contenido (desde 0), o -1 si el libro no se reconoce uno
  let dragBar = false;        // el dedo (o el raton) esta sobre la barra
  const textoBarra = (valor) => {
    const x = Math.max(0, Math.min(count() - 1, Math.round(Number(valor)) - 1));
    const e = etiquetaDeHoja(num, x, count());
    return e.folio != null ? tl('paginaDe').replace('{n}', e.folio).replace('{t}', folioTotal()) : tl(e.clave);
  };
  function pintarBarra() {
    if (!ruta || !fb) return;
    bar.setAttribute('aria-valuetext', textoBarra(bar.value));
    /* Lo recorrido se pinta lleno (base.css: --lleno) */
    const max = Number(bar.max) || 1;
    bar.style.setProperty('--lleno', (max > 1 ? ((Number(bar.value) - 1) / (max - 1)) * 100 : 0) + '%');
  }
  /* «Volver» solo sale si hay a donde volver, y dice a donde: «Volver a la pág. 7» (la numeracion impresa) */
  function pintarVolver(en) {
    const n = count();
    const destino = rec.proxima(pliegoDe(en, n));
    backBtn.hidden = destino == null;
    if (destino == null) return;
    /* pliegos.js → rotuloDeVuelta: el numero impreso, o la tapa, la contratapa, o solo «Volver» para unas guardas */
    const r = rotuloDeVuelta(destino, n, folioNum, { cam });
    const txt = !r ? tl('volverSolo') : r.folios ? tl('volver').replace('{n}', r.folios) : tl(r.clave);
    if (volverTexto.textContent !== txt) volverTexto.textContent = txt;
  }
  /* La barra sigue al libro mientras no se este arrastrando. El valor se deja si ya cae en el pliego que se ve: con el teclado la
     pagina 3 y la 2 son el mismo pliego, y devolverla a la 2 la atascaria. */
  function syncRuta(en) {
    if (!ruta || !fb) return;
    const n = count();
    const tenia = d.activeElement;
    if (!dragBar && pliegoDe(Number(bar.value) - 1, n) !== pliegoDe(en, n)) bar.value = String(barraDePliego(en, n));
    pintarBarra();
    pintarVolver(en);
    rescatarFoco(tenia);
  }
  function abrirRuta() {
    if (!ruta || !fb) return;
    const n = count();
    bar.min = '1';
    bar.max = String(n);
    bar.value = '1';
    bar.disabled = n < 2;
    contBtn.hidden = contenidoAt < 0;
    ruta.hidden = false;
    lz('[data-lector-campo-de]').textContent = tl('de').replace('{t}', folioTotal());
    /* Un libro sin ningun numero impreso no tiene a que pagina ir por numero («del 1 al 0»): el campo no sale; la barra basta */
    campoCaja.hidden = num.primero == null;
    /* Un reencuadernado a mitad de un viaje deja la region muda (empieza() la apago): se vuelve a encender */
    folio.setAttribute('aria-live', 'polite');
    syncRuta(fb.getCurrentPageIndex());
  }
  function cerrarRuta() {
    if (!ruta) return;
    ruta.hidden = true;
    contBtn.hidden = true;
    backBtn.hidden = true;
    dragBar = false;
    contenidoAt = -1;
    folio.setAttribute('aria-live', 'polite');
  }

  function closeFlip() {
    fbGen++;
    callarVoz();
    if (controlResalte) { controlResalte.parar(); controlResalte = null; }
    soltarEfectos();
    moduloEfecto = null;
    /* Un viaje de «Abrir en…» que esperaba en la tapa no sigue con el libro cerrado */
    if (destinoEnCurso) { const x = destinoEnCurso; destinoEnCurso = null; x.cancelar(); }
    /* Al cerrar el libro se olvida de donde se salto, y lo que giraba se corta */
    rec.reiniciar();
    cerrarRuta();
    salirDelLector();
    marcas = null;
    lastVis = [];
    if (fb) { try { fb.destroy(); } catch (err) { /* ya no estaba */ } }
    fb = null;
    g = null;
    booting = false;
    ldStop();
    s.panel.removeAttribute('data-llego');
    dropZoom();
    zoomBtn.hidden = true;
    /* Cada libro se abre de frente */
    ponerLomo(false);
    lomoBtn.hidden = true;
    flipBox.textContent = '';
    flipBox.removeAttribute('style');
    flipBox.removeAttribute('lang');
    flipBox.removeAttribute('data-tipo');
    flipBox.removeAttribute('data-cam');
    flipBox.hidden = true;
    el('book').hidden = false;
  }

  /* Las tapas pesan: la hoja de carton tarda mas en girar y, al caer, el
     libro se asienta un poco. Hay que saber ANTES de girar que hoja se
     mueve: hacia delante la de la derecha, hacia atras la de la izquierda. */
  function weigh(dir) {
    if (!fb) return;
    const i = fb.getCurrentPageIndex();
    const p = dir > 0 ? (i > 0 ? i + 1 : i) : i;
    const all = flipBox.querySelectorAll('.flip__page');
    heavy = [p, dir > 0 ? p + 1 : p - 1].some((x) => all[x] && all[x].dataset.density === 'hard');
    fb.getSettings().flippingTime = heavy ? HEAVY : LIGHT;
  }

  function thud() {
    /* Ladeado («Ver el lomo») el golpe moveria el libro a su sitio de frente un instante: no se da */
    if (!heavy || quiet.matches || verLomo) return;
    heavy = false;
    flipBox.classList.remove('is-thud');
    void flipBox.offsetWidth;
    flipBox.classList.add('is-thud');
  }

  /* `boot` es la primera vez (con la carga a la vista); sin el, es un
     reencuadernado por cambio de tamaño: las imagenes ya estan en cache y
     no hay nada que enseñar. */
  async function buildFlip(id, at, boot) {
    const gen = ++fbGen;
    const info = fbInfo;
    const n = info.pages;
    if (boot) ldStep('lib');
    const [lib, texts] = await Promise.all([getLib(), getTexts(info)]);
    /* Si alguna pagina trae una nota (/nota/#n=…), se pide su lector antes de armar las hojas: un libro sin notas no lo baja */
    const conNotas = Array.isArray(texts) && texts.some((x) => x && Array.isArray(x.links) && x.links.some((L) => L && typeof L.href === 'string' && L.href.includes('/nota/')));
    /* Un boton con su aspecto (`&b=`) dice «Copiado» con la letra del libro si esta en la lista de las notas: tambien la pide */
    const conAspecto = Array.isArray(texts) && texts.some((x) => x && Array.isArray(x.links) && x.links.some((L) => L && typeof L.href === 'string' && L.href.includes('&b=') && pareceBoton(L.href, { origenes: ORIGENES_NOTA })));
    const leerNota = conNotas || conAspecto ? await import('./lector/notaEnPdf.js').catch(() => null) : null;
    /* Como se MARCA cada nota en la pagina (etapa 7): solo si el libro trae notas; sin ello se ven como siempre */
    /* Los EFECTOS de los botones (etapa E2, lector/efectoBotonLector.js): solo si algun boton lleva `ef`; un libro de antes no baja nada */
    const efectoDe = (href) => {
      if (!href.includes('&b=') || !pareceBoton(href, { origenes: ORIGENES_NOTA })) return false;
      const b = botonDeEnlace(href, { origenes: ORIGENES_NOTA });
      return conEfecto(b);
    };
    const conEfectos = Array.isArray(texts) && texts.some((x) => x && Array.isArray(x.links) && x.links.some((L) => L && typeof L.href === 'string' && efectoDe(L.href)));
    const leerEfecto = conEfectos ? await import('./lector/efectoBotonLector.js').catch(() => null) : null;
    const leerResalte = (conNotas && leerNota) || leerEfecto ? await import('./lector/resalteLector.js').catch(() => null) : null;
    if (gen !== fbGen) return;
    if (controlResalte) { controlResalte.parar(); controlResalte = null; }
    soltarEfectos();
    moduloEfecto = leerResalte ? leerEfecto : null;
    if (boot) memoriaEfectos = { anillos: new Set(), tocados: new Set() };
    if (leerResalte) controlResalte = new leerResalte.ControlResalte({ memoria: memoriaEfectos.anillos });
    const altoPag = flipSize(info.ratio).ph;
    if (boot) {
      hojasLibro = Array.isArray(texts) ? texts : [];
      datosIndice = null;
      filtroCitas = SIN_FILTRO;
      /* Sin lector de notas (ningun enlace /nota/) no hay notas que contar; con el, se cuentan aqui y el «Índice» esconde lo vacio */
      notasDelLibro = leerNota ? leerNota.contarNotas(hojasLibro, { origenes: ORIGENES_NOTA }) : conNotas ? null : { d: 0, c: 0 };
      pintarPestanasQueHay();
    }
    if (gen !== fbGen) return;          // se cerro o se abrio otra mientras cargaba
    const { PageFlip } = lib;
    rec.cortar();                       // un reencuadernado a medio viaje: lo que giraba se corta (de donde se salto, no)

    /* LAS PAGINAS, aun sueltas: se descargan antes de tocar nada, y sin
       `loading="lazy"`. Las que la libreria no muestra estan en
       `display:none`, y una imagen perezosa ahi no se pide jamas: la hoja
       se giraba en blanco y la imagen llegaba despues, o no llegaba. Tapa
       dura: se marcan la tapa y la contratapa; la libreria pone rigida la
       hoja entera si una de sus caras lo es, asi que la pagina 2 y la
       penultima giran pegadas a su carton. */
    const hint = flipSize(info.ratio).pw;
    /* TAPA DURA o PASTA BLANDA. La dura tiene la tapa y la contratapa rigidas,
       con cartones detras. La blanda (revista, comic) no: todas las hojas son
       de papel y se doblan, tapa incluida, y no hay cartones. */
    const blando = !!info.blando;
    const hardAt = blando ? [] : [0, n - 1];
    const imgs = [];
    const els = [];
    const letras = [];                  // [rotulo de un gemelo, id de su letra]: se piden al final, sin esperar
    for (let i = 0; i < n; i++) {
      const pg = h('div', 'flip__page');
      if (hardAt.includes(i)) pg.dataset.density = 'hard';
      const img = h('img');
      img.sizes = hint + 'px';
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      pg.appendChild(img);
      /* La cinta de un marcador: un boton que cuelga del borde de arriba, junto al lomo, y marca o desmarca ESTA pagina
         (base.css, .flip__cinta). Sin nada dentro: la libreria deja pasar el toque solo si cae en el boton mismo (un hijo
         empezaria a doblar la hoja). Su nombre y si se ve los pone pintarCintas. */
      const cinta = h('button', 'flip__cinta');
      cinta.type = 'button';
      cinta.dataset.flipMarca = String(i);
      cinta.hidden = true;
      pg.appendChild(cinta);

      /* Lo que el PDF tiene escrito, para quien no ve la imagen */
      const txt = texts[i] && texts[i].text;
      if (txt) pg.appendChild(h('p', 'sr-only', txt));

      /* Los enlaces del PDF siguen siendo enlaces: los del indice pasan a
         su pagina, los de fuera abren en otra pestaña. */
      let gemelosAqui = 0;              // tope por pagina (GEMELOS_MAX): los demas quedan como los de siempre
      const efectosAqui = [];           // los botones de esta pagina con efectos: al final se afina su zona de toque
      ((texts[i] && texts[i].links) || []).forEach((L, j) => {
        /* Una NOTA (lector/notaEnPdf.js): una palabra con su definicion o una cita. Abre su hoja encima del libro. Lo que dice
           ser una nota y no se deja leer como una no se pinta (ni como enlace). */
        const pareceNota = !!L.href && L.href.includes('/nota/') && (!leerNota || leerNota.pareceEnlaceNota(L.href, { origenes: ORIGENES_NOTA }));
        const nota = pareceNota && leerNota ? leerNota.notaDeEnlace(L.href, { origenes: ORIGENES_NOTA }) : null;
        if (pareceNota && !nota) return;
        /* Los efectos de un boton con `ef` (lector/efectoBotonLector.js): instruccion al lado, anillos, pulso y respuesta, sobre el
           boton de verdad (el gemelo o el enlace de siempre). Un boton de antes no los recibe. */
        const conEfectosEn = (control, boton) => {
          if (!moduloEfecto || !controlResalte || !conEfecto(boton) || efectosVivos.size >= moduloEfecto.EFECTOS_MAX) return;
          const ef = moduloEfecto.leerEfecto(boton);
          const mano = ef ? moduloEfecto.armarEfecto(d, {
            pg, control, ef, aspecto: boton.aspecto, L, pw: hint, ph: altoPag, clave: i + ':' + j, memoria: memoriaEfectos, tl, p: i, controlResalte,
            conRaton: () => matchMedia('(hover: hover) and (pointer: fine)').matches, quieto: () => quiet.matches, destino: boton.pagina
          }) : null;
          if (!mano) return;
          efectosVivos.add(mano); efectos.set(control, mano); efectosAqui.push(mano);
        };
        /* Un BOTON del PDF (lector/gemeloBoton.js): copiar (con su aspecto `&b=` o el de siempre) o ir a una direccion por
           /ir/. Lo que dice ser un boton y no lo es no se pinta (ni como enlace): queda la imagen, quieta. */
        const dice = !!L.href && !nota && pareceBoton(L.href, { origenes: ORIGENES_NOTA });
        const boton = dice ? botonDeEnlace(L.href, { origenes: ORIGENES_NOTA }) : null;
        if (dice && !boton) return;
        if (boton?.tipo === 'pagina') {
          if (boton.pagina > n) return;
          const a = boton.aspecto && gemelosAqui < GEMELOS_MAX ? gemeloDe(boton, L, img, leerNota, letras) : null;
          const control = a || h('button', 'flip__link');
          if (a) gemelosAqui++;
          else {
            control.type = 'button';
            control.setAttribute('aria-label', etiquetaDeBoton(boton));
            Object.assign(control.style, { left: L.x * 100 + '%', top: L.y * 100 + '%', width: L.w * 100 + '%', height: L.h * 100 + '%' });
          }
          control.dataset.flipTo = String(boton.pagina - 1);
          pg.appendChild(control);
          conEfectosEn(control, boton);
          return;
        }
        /* Con aspecto, un GEMELO encima del boton impreso: se hunde al pulsarlo y, el de copiar, dice «Copiado». Un /ir/ sin
           aspecto es un enlace directo a su direccion (la pagina /ir/ es para los otros visores de PDF). */
        const gemelo = boton && boton.aspecto && gemelosAqui < GEMELOS_MAX ? gemeloDe(boton, L, img, leerNota, letras) : null;
        if (gemelo) {
          gemelosAqui++;
          if (boton.tipo === 'copia') { gemelo.dataset.flipCopia = '1'; copias.set(gemelo, boton.texto); }
          pg.appendChild(gemelo);
          conEfectosEn(gemelo, boton);
          return;
        }
        if (boton && boton.tipo === 'ir') {
          const a = h('a', 'flip__link');
          a.href = boton.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer';
          a.setAttribute('aria-label', etiquetaDeBoton(boton));
          Object.assign(a.style, { left: L.x * 100 + '%', top: L.y * 100 + '%', width: L.w * 100 + '%', height: L.h * 100 + '%' });
          pg.appendChild(a);
          conEfectosEn(a, boton);
          return;
        }
        /* Un boton de COPIAR de siempre (lector/copiaEnPdf.js): copia su texto, no abre nada */
        const copia = boton ? boton.texto : null;
        /* Lo demas es un enlace de fuera: se vuelve a mirar aqui, al pintarlo (solo https y mailto, sin espacios ni comillas),
           aunque pages.json y el enlace privado ya lo hayan filtrado */
        if (L.href && !nota && !copia && !enlaceDeFueraBueno(L.href)) return;
        const a = h(L.href && !copia && !nota ? 'a' : 'button', nota ? 'flip__link flip__nota' : 'flip__link');
        if (nota) { a.type = 'button'; a.dataset.flipNota = nota.k; a.setAttribute('aria-haspopup', 'dialog'); notas.set(a, nota); }
        else if (copia) { a.type = 'button'; a.dataset.flipCopia = '1'; copias.set(a, copia); }
        else if (L.href) { a.href = L.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        else { a.type = 'button'; a.dataset.flipTo = String(L.page); }
        a.setAttribute('aria-label', nota ? tl(nota.k === 'd' ? 'definicion' : 'cita').replace('{t}', () => leerNota.tituloDeNota(nota, lectorLang))
          : copia ? (conEfecto(boton) ? etiquetaDeBoton(boton) : tl('copiarMsg')) : L.href || tl('paginaDe').replace('{n}', L.page + 1).replace('{t}', n));
        Object.assign(a.style, { left: L.x * 100 + '%', top: L.y * 100 + '%', width: L.w * 100 + '%', height: L.h * 100 + '%' });
        pg.appendChild(a);
        if (copia) conEfectosEn(a, boton);
        /* El estilo de la nota (resaltado): el sello en el boton y sus capas, sobre la imagen y despues del boton. Una nota de antes
           (sin sello) se queda con el punteado de siempre. */
        if (nota && leerResalte) leerResalte.armarResalte(controlResalte, { doc: d, a, nota, pg, lugar: L, altoPagina: altoPag, p: i, indice: i * 31 + pg.childElementCount });
      });
      /* La zona de toque de cada boton con efectos llega a 24 x 24 px, sin chocar con los demas enlaces de la pagina */
      if (efectosAqui.length) {
        const cajas = ((texts[i] && texts[i].links) || []).filter((x) => x && typeof x === 'object').map((x) => ({ x: x.x, y: x.y, w: x.w, h: x.h }));
        for (const mano of efectosAqui) mano.ajustarToque(cajas);
      }
      imgs.push(img);
      els.push(pg);
    }
    /* La letra de «Copiado» de los gemelos: la pide la misma pieza que pide las de las notas (hojaNota.ponerFuente: una hoja
       por letra, de la lista fija). No se espera: hasta que llega, «Copiado» sale con la letra del sitio. */
    if (letras.length) import('./lector/hojaNota.js').then((m) => { if (gen === fbGen) letras.forEach(([r, id]) => m.ponerFuente(r, id)); }).catch(() => {});

    if (boot) {
      ldStep('pages');
      /* «Abrirlo ya»: abre con lo que haya (el resto sigue bajando). Solo se
         ofrece cuando la tapa y el primer pliego ya estan. */
      const skip = new Promise((r) => { ld.skip = r; });
      ldSync();
      const all = bringAll(info, imgs, gen, (i) => { if (gen === fbGen) ldPage(i); });
      all.catch(() => { /* abierto antes de tiempo: lo que falle despues ya no importa */ });
      await Promise.race([all, skip]);
      ld.skip = null;
      if (gen !== fbGen) return;
      ldStep('bind');
      ldSync();
    } else {
      imgs.forEach((img, i) => {
        img.srcset = pageSrc(info, i, 900) + ' 900w, ' + pageSrc(info, i, 1600) + ' 1600w';
        img.src = pageSrc(info, i, 900);
      });
    }

    if (fb) { try { fb.destroy(); } catch (err) { /* nada */ } }
    flipBox.textContent = '';
    num = numeracion(n, { offset: info.offset, folios: info.folios });
    const size = flipSize(info.ratio);
    cam = size.cam;
    pw = size.pw;
    const ph = size.ph;
    /* El ancho va en la caja de fuera: la libreria le pone width:100% al
       escenario. En el movil el pliego mide dos pantallas y los margenes
       negativos lo dejan ocupar una, centrado en el lomo: la camara se
       mueve con `translate`. (El alto que se le dio mientras cargaba, para
       que la carga quedara centrada sobre el libro, se suelta: ahora lo
       pone el escenario.) */
    const stage = h('div', 'flip__stage');
    flipBox.style.width = pw * 2 + 'px';
    flipBox.style.height = '';
    flipBox.style.marginInline = cam ? -pw / 2 + 'px' : '';
    flipBox.toggleAttribute('data-cam', cam);

    /* Los cartones de detras: asoman un poco por fuera de las hojas, del
       color de la tapa (lo mide tools/books.py), con el canto de las
       hojas apiladas encima. */
    const shelf = h('div', 'flip__boards');
    shelf.setAttribute('aria-hidden', 'true');
    ['l', 'r'].forEach((at2) => {
      const b = h('div', 'flip__board flip__board--' + at2);
      b.appendChild(h('span', 'flip__edges'));
      shelf.appendChild(b);
    });
    /* Sin color propio, el de la hoja de estilo: nunca el del libro que se abrio antes */
    const [front, back] = info.board || [];
    if (front) flipBox.style.setProperty('--board-front', front); else flipBox.style.removeProperty('--board-front');
    if (back) flipBox.style.setProperty('--board-back', back); else flipBox.style.removeProperty('--board-back');
    flipBox.style.setProperty('--over', Math.max(5, Math.round(pw * 0.018)) + 'px');
    /* EL LOMO (hojeo.css, .flip__lomo): la cara de lado del libro, que solo se ve con «Ver el lomo». Su ancho sale de las hojas
       (o del grueso que eligio el autor), su color del libro (lector/lomo.js) y lleva el titulo o, si la trae, su imagen. Una
       revista no tiene lomo. */
    for (const k of ['--lomo', '--lomo-color', '--lomo-tinta']) flipBox.style.removeProperty(k);
    let lomoEl = null;
    if (!blando) {
      const e = estiloLomoLector(info.lomo, { titulo: info.titulo, n, pw, color: info.lomoColor, tinta: info.lomoTinta });
      flipBox.style.setProperty('--lomo', e.px + 'px');
      if (e.color) flipBox.style.setProperty('--lomo-color', e.color);
      if (e.tinta) flipBox.style.setProperty('--lomo-tinta', e.tinta);
      lomoEl = h('div', 'flip__lomo');
      lomoEl.setAttribute('aria-hidden', 'true');
      if (e.img) {
        const im = h('img', 'flip__lomo-img');
        im.alt = '';
        im.draggable = false;
        im.decoding = 'async';
        im.src = e.img;
        lomoEl.classList.add('flip__lomo--imagen');
        lomoEl.appendChild(im);
      } else lomoEl.appendChild(h('span', 'flip__lomo-titulo', e.texto));
    }
    if (blando) flipBox.append(stage); else flipBox.append(shelf, stage, lomoEl);
    /* Sin lomo no hay nada que ver: el boton se va (y si estaba ladeado, el libro se endereza) */
    lomoBtn.hidden = blando;
    if (blando && verLomo) ponerLomo(false);
    flipBox.dataset.tipo = blando ? 'blando' : 'duro';
    els.forEach((pg) => stage.appendChild(pg));
    pintarCintas();

    fb = new PageFlip(stage, {
      width: pw, height: ph,
      size: 'stretch',
      minWidth: pw - 1, maxWidth: pw,
      minHeight: 100, maxHeight: ph,
      startPage: Math.max(0, Math.min(n - 1, at)),
      showCover: true,
      usePortrait: false,             // siempre el pliego entero, tambien en el movil
      useMouseEvents: !cam,           // en el movil el dedo lo lleva la camara (abajo)
      drawShadow: true,
      maxShadowOpacity: 0.55,
      flippingTime: LIGHT,
      showPageCorners: !cam && !quiet.matches && !verLomo,
      mobileScrollSupport: false,
      swipeDistance: 24,
      startZIndex: 1,
    });
    fb.loadFromHTML(els);
    pintarPausaEfectos();
    /* Con `showCover` la libreria pone rigida la primera pagina (y la ultima si
       son pares) aunque no lo pidamos: en una revista se le devuelve el papel.
       Si no se pudiera, la revista gira con la tapa rigida y sin cartones. */
    if (blando) [0, n - 1].forEach((i) => { try { fb.getPage(i).setDensity('soft'); } catch (err) { /* se queda como esta */ } });
    fb.on('init', () => show(fb.getCurrentPageIndex(), 0));
    fb.on('flip', () => { if (!fb) return; show(fb.getCurrentPageIndex(), 250); thud(); });

    /* Al girar solo (flecha, toque, indice) la libreria avisa con
       «flipping»; al soltar un arrastre no avisa, asi que eso se atiende
       al levantar el dedo (land(true), abajo). Al volver a «read», todo se
       pone como de verdad quedo: tambien si la hoja volvio a su sitio. */
    let was = 'read';
    fb.on('changeState', (e) => {
      if (!fb) return;                  // cerrado en pleno giro: la libreria avisa una vez mas, ya sin libro
      if (e.data === 'flipping') land(false);
      if (e.data === 'read' && was !== 'read' && was !== 'fold_corner') {
        show(fb.getCurrentPageIndex(), 250);
        rec.alCaer();                   // en un viaje, sale la hoja que sigue; si se pidio algo con una girando, se hace ahora
      }
      was = e.data;
    });

    /* Recorrer el libro: el contenido se reconoce por sus enlaces (pliegos.js → hojaDelContenido) y la barra va de 1 a la ultima */
    contenidoAt = hojaDelContenido(texts, n);
    rec.recortar(n);
    abrirRuta();
    return fb;
  }

  /* Cuando la hoja echa a volar: suena, y el libro se prepara para donde
     va a caer. Si venia del dedo ya lleva medio camino hecho, se posa
     antes, y solo pasa si el pliegue cruzo el lomo. */
  function land(dragged) {
    if (!fb) return;
    const full = fb.getSettings().flippingTime;
    const left = dragged ? full * 0.5 : full;
    const c = fb.getFlipController().calc;
    let target = null;
    if (c && (!dragged || c.getPosition().x <= 0)) {
      const fwd = c.getDirection() === 0;
      const i = fb.getCurrentPageIndex();
      target = fwd ? spreadOf(i === 0 ? 1 : i + 2) : spreadOf(i - 1);
      if (cam) side = fwd ? 'l' : 'r';
    }
    if (target != null) show(target, left * 0.95);
    /* En un viaje, una hoja de cada tres suena (las de carton, siempre): un frufru, no una rafaga */
    if (rec.suena(heavy)) rustle(heavy, left / 1000);
  }

  /* Con raton, el arrastre lo lleva la libreria: se suelta en `window`,
     y este aviso llega antes que el suyo, con el pliegue aun donde quedo. */
  addEventListener('pointerup', () => {
    if (fb && !cam && fb.getState() === 'user_fold') land(true);
  });

  /* ---- Pasar ---- */
  function step(dir) {
    if (!fb) return;
    clearTimeout(autoOpen);
    if (cam && fb.getState() !== 'read') return;
    const i = fb.getCurrentPageIndex();
    const v = pagesOf(i);
    if (cam && v.length === 2 && (dir > 0 ? side === 'l' : side === 'r')) {
      side = dir > 0 ? 'r' : 'l';
      show(i, 420);
      return;
    }
    if (dir > 0 ? v[v.length - 1] >= count() - 1 : i === 0) return;
    weigh(dir);
    if (dir > 0) fb.flipNext('bottom'); else fb.flipPrev('bottom');
  }

  /* ---- Ir lejos: el viaje de varias hojas, «Volver», la barra ----
     Las cuentas (a donde van las hojas, la pila de «Volver», la barra) viven en scripts/lector/ (pliegos.js, recorrido.js);
     aqui solo se le dice al recorrido como se mueve ESTE libro. */
  const RAPIDA = 95;          // ms de una hoja cuando pasan muchas seguidas
  const RAPIDA_DURA = 150;    // y si es de carton
  const rec = crearRecorrido({
    n: () => (fb ? count() : 0),
    estado: () => (fb ? fb.getState() : null),
    aqui: () => (fb ? pliegoDe(fb.getCurrentPageIndex(), count()) : 0),
    /* De golpe, sin girar: el libro se pone en el pliego `i` (en silencio: el viaje ya esta en marcha) */
    saltar(i) {
      heavy = false;
      try { fb.turnToPage(i); } catch (err) { /* ya estaba ahi */ }
      show(i, 0);
    },
    /* Una hoja del viaje. Si son varias, rapido; la ultima de un viaje corto, como cualquier hoja. */
    girar(dir, rapida) {
      weigh(dir);
      if (rapida) fb.getSettings().flippingTime = quiet.matches ? LIGHT : heavy ? RAPIDA_DURA : RAPIDA;
      if (dir > 0) fb.flipNext('bottom'); else fb.flipPrev('bottom');
    },
    paso: step,
    /* Ya estaba donde se pedia (o el viaje no tuvo hojas): se posa mirando hacia donde toca */
    llego(i, mira) {
      if (!fb) return;
      if (cam && mira) side = mira;
      show(i, 420);
    },
    /* Un lector de pantalla no tiene que leer cada hoja que pasa: se dice una sola vez, al llegar */
    empieza() {
      clearTimeout(autoOpen);
      folio.setAttribute('aria-live', 'off');
    },
    acaba(fin, mira, forzar) {
      if (!fb) return;
      if (forzar) {
        /* Algo no llego: si una hoja sigue girando (la pestaña estuvo oculta y el reloj de la libreria no corrio), primero se
           termina; saltar con la hoja en el aire la deja a medias */
        try { fb.getRender().finishAnimation(); } catch (err) { /* no habia nada girando */ }
        try { fb.turnToPage(fin); } catch (err) { /* queda donde esta */ }
      }
      fb.getSettings().flippingTime = LIGHT;
      const en = pliegoDe(fb.getCurrentPageIndex(), count());
      if (cam && mira && en === fin) side = mira;
      show(en, 380);
      /* Al llegar se dice la pagina: la region vuelve a hablar y el texto cambia (un espacio de ancho cero, que no se ve) */
      folio.setAttribute('aria-live', 'polite');
      if (folio.textContent) folio.textContent += '​';
    },
    cambio: () => { if (fb) syncRuta(rec.destino() == null ? fb.getCurrentPageIndex() : rec.destino()); },
    tope: () => (quiet.matches ? 1 : 10),
  });

  /* Un salto lejos: una fila del contenido, un enlace de pagina, Inicio, Fin, RePag, AvPag, la barra. Apila de donde se sale. */
  function goTo(p) {
    if (!fb) return;
    clearTimeout(autoOpen);
    rec.irA(Math.max(0, Math.min(count() - 1, p)));
  }
  const goBack = () => { if (fb) { clearTimeout(autoOpen); rec.volver(); } };
  const goContents = () => { if (fb && contenidoAt >= 0) goTo(contenidoAt); };
  /* Diez pliegos adelante (d > 0) o atras (d < 0), contados desde donde va el libro (varios se suman) */
  const goTen = (d) => { if (fb) goTo(pliegoALaVuelta(rec.enViaje() ? rec.lugar() : fb.getCurrentPageIndex(), count(), d)); };

  /* EL AVISO BREVE: una pastilla sobre el muelle («Mensaje copiado», «El libro llega hasta la 11»). La anuncia un lector de
     pantalla (role=status) y se va sola. */
  let aviso = null, avisoTimer = 0;
  function decir(texto, ms = 2200) {
    if (!aviso) { aviso = d.createElement('p'); aviso.className = 'book__toast'; aviso.setAttribute('role', 'status'); s.panel.appendChild(aviso); }
    aviso.textContent = texto;
    aviso.setAttribute('data-visible', '');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => { if (aviso) { aviso.removeAttribute('data-visible'); aviso.textContent = ''; } }, ms);
  }
  /* Copiado: el propio boton de la hoja dice «Copiado» un momento (una pastilla pequeña encima de el; el estado de arriba lo
     anuncia a quien no ve). Si no se pudo, el aviso de abajo lo dice. Un boton con su propio dibujo de «Copiado» es de la
     etapa 5b: este es el de siempre. */
  let copiadoTimer = 0;
  /* El pulsador de los gemelos (lector/gemeloBoton.js): se hunden, dicen «Copiado» y vuelven. Con «menos movimiento» no bajan. */
  const pulsador = crearPulsador({ quieto: () => quiet.matches });
  /* Lo que oye quien no ve, UNA vez por accion. Si es la misma frase otra vez (volver a tocar), se borra primero y se pone un momento
     despues: si no, la zona de estado no la repite. */
  let anunciarTimer = 0;
  const anunciar = (texto) => {
    clearTimeout(anunciarTimer);
    copiarEstado.textContent = '';
    anunciarTimer = setTimeout(() => { copiarEstado.textContent = texto; }, 50);
  };
  const avisarCopia = (bien, boton) => {
    /* Un boton con efectos: la instruccion de al lado se va y queda su respuesta; y quien no ve oye lo que paso, UNA vez
       («Texto copiado», «Prompt copiado»), por la zona de estado de siempre. Uno de antes dice «Mensaje copiado». */
    const mano = boton ? efectos.get(boton) : null;
    if (mano) mano.responder(bien);
    const dicho = mano && moduloEfecto ? moduloEfecto.anuncioDe(mano.categoria, tl) : tl('msgCopiado');
    /* Un boton de antes lo pone de golpe, como siempre; uno con efectos, con el borrado previo de `anunciar` */
    const estado = (t) => { if (mano) anunciar(t); else copiarEstado.textContent = t; };
    /* Una copia fallida con efectos: la linea de la instruccion lo dice 3 s y se anuncia UNA vez (la zona de estado); si no hay linea donde
       decirlo (instruccion apagada o solo cabia debajo) queda el aviso de siempre, tambien una sola vez */
    if (!bien && mano && mano.fallar()) {
      anunciar(tl('efFalla'));
      clearTimeout(irTimer);
      irTimer = setTimeout(() => { clearTimeout(anunciarTimer); copiarEstado.textContent = ''; }, 3000);
      return;
    }
    if (!bien || !boton || !boton.isConnected) { if (bien) decir(dicho, 1900); else decir(tl('msgNo'), 4200); return; }
    /* Un gemelo con sitio para la palabra: su propia cara dice «Copiado» (o lo que escribio el autor) y vuelve sola */
    const gb = gemelos.get(boton);
    if (gb && caraDibujable(gb.aspecto)) {
      flipBox.querySelectorAll('.flip__copiado').forEach((x) => x.remove());
      clearTimeout(copiadoTimer);
      estado(dicho);
      pulsador.copiado(boton, rotuloCopiado(gb.aspecto, lectorLang), gb.aspecto.x, () => { clearTimeout(anunciarTimer); copiarEstado.textContent = ''; });
      return;
    }
    pulsador.reponer();
    flipBox.querySelectorAll('.flip__copiado').forEach((x) => x.remove());
    const sello = h('span', 'flip__copiado', mano && mano.categoria === 'prompt' ? tl('copiadoPrompt') : tl('copiado'));
    sello.setAttribute('aria-hidden', 'true');
    sello.style.left = parseFloat(boton.style.left) + parseFloat(boton.style.width) / 2 + '%';
    sello.style.top = boton.style.top;
    boton.after(sello);
    /* La hoja recorta lo que se sale (overflow hidden): la pastilla se queda DENTRO de la pagina. Pegada a un borde se corre
       hacia dentro; sin sitio encima del boton, va debajo. */
    const caja = boton.parentElement.getBoundingClientRect(), b = boton.getBoundingClientRect(), r = sello.getBoundingClientRect();
    if (caja.width > 0 && caja.height > 0) {
      const medio = r.width / 2 + 6;
      const x = Math.max(medio, Math.min(caja.width - medio, b.left + b.width / 2 - caja.left));
      sello.style.left = (x / caja.width) * 100 + '%';
      if (b.top - caja.top < r.height + 10) { sello.style.top = ((b.bottom - caja.top) / caja.height) * 100 + '%'; sello.dataset.abajo = ''; }
    }
    estado(dicho);
    clearTimeout(copiadoTimer);
    copiadoTimer = setTimeout(() => { sello.remove(); clearTimeout(anunciarTimer); copiarEstado.textContent = ''; }, 1600);
  };
  /* Abrir una pagina web con efectos: la respuesta junto al boton, y UN aviso para quien no ve («Se abrió en otra pestaña») */
  let irTimer = 0;
  const responderIr = (mano) => {
    if (!mano.responder(true) || !moduloEfecto) return;
    anunciar(moduloEfecto.anuncioDe(mano.categoria, tl));
    clearTimeout(irTimer);
    irTimer = setTimeout(() => { clearTimeout(anunciarTimer); copiarEstado.textContent = ''; }, 3000);
  };
  const copiarMensaje = async (texto, boton) => {
    let bien = false;
    try { await navigator.clipboard.writeText(texto); bien = true; } catch (err) { /* sin permiso o sin https: el metodo viejo */ }
    if (!bien) {
      const caja = d.createElement('textarea');
      try {
        caja.value = texto;
        caja.setAttribute('readonly', '');
        caja.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
        s.panel.appendChild(caja);
        caja.select();
        bien = d.execCommand('copy');
      } catch (err) { bien = false; } finally { caja.remove(); }
    }
    avisarCopia(bien, boton);
  };
  /* ---- LOS MARCADORES ----
     Cada pagina se marca SOLA (lector/marcadores.js, opcionesDeMarca). Con una pagina a la vista (el telefono, la tapa, la
     contratapa) «Marcar» y la tecla M la marcan o la desmarcan de un toque. Con un pliego abierto (dos paginas) abren
     «¿Cuál marcar?»: las dos, la de la izquierda primero, cada una diciendo si esta marcada (flechas y Enter). Y cada pagina
     lleva su cinta arriba, junto al lomo: un boton que la marca o la desmarca. Marcada se ve siempre; sin marca asoma al
     pasar el raton por la pagina. Va junto al lomo y no en la esquina de fuera: las esquinas de fuera son de la libreria
     (acercarse dobla la hoja). La lista «Marcadores» salta por el recorrido (asi «Volver» sabe de donde se vino). */
  const hayMarcas = () => !!(marcas && fb);
  const opcionesAhora = () => opcionesDeMarca(lastVis, { n: fb ? count() : 0, folioDe: folioNum, tiene: (p) => !!(marcas && marcas.tiene(p)) });
  /* Como se nombra una pagina en la lista y en el aviso: «Pág. 12», «Portada», «Contratapa», o «Hoja 3» si no lleva numero */
  const nombreDePagina = (p) => decirHoja(nombreDeHoja(p, folioNum(p), count()), tl);
  /* Las cintas de las paginas: llenas si la pagina esta marcada; su nombre dice lo que hara. Se llama tambien al reencuadernar
     (antes de que exista el libro nuevo: por eso cuenta las paginas, no le pregunta a la libreria). */
  function pintarCintas() {
    const paginas = flipBox.querySelectorAll('.flip__page');
    paginas.forEach((pg, x) => {
      const puesta = !!(marcas && marcas.tiene(x));
      pg.toggleAttribute('data-marca', puesta);
      const cinta = pg.querySelector(':scope > .flip__cinta');
      if (!cinta) return;
      cinta.hidden = !marcas;
      if (!marcas) return;
      const r = rotuloDeCinta({ marcada: puesta, nombre: nombreDeHoja(x, folioNum(x), paginas.length) }, tl);
      cinta.setAttribute('aria-label', r);
      cinta.title = r;
    });
  }
  /* Las pestañas del «Índice» que se ven: Definiciones y Referencias bíblicas solo si el libro trae de esas notas, Marcadores
     si hay donde guardar, Buscar siempre (lector/pestanasIndice.js) */
  function pintarPestanasQueHay() {
    const vis = pestanasQueHay({ notas: notasDelLibro, marcas: !!marcas });
    pestanas.forEach((b) => { b.hidden = !vis.includes(b.dataset.pestana); });
  }
  function pintarMarcar() {
    const hay = !!marcas;
    marcarBtn.hidden = !hay;
    /* Sin donde guardar no hay marcadores: su pestaña del indice tampoco sale */
    pintarPestanasQueHay();
    if (!hay) { cerrarElige(); return; }
    const o = opcionesAhora();
    const dos = o.modo === 'elegir';
    /* La cinta del boton se llena si algo de lo que se ve esta marcado. Con una pagina, el boton es un interruptor; con dos,
       abre el selector (y deja de ser interruptor: las dos cosas a la vez no se entienden). */
    marcarBtn.toggleAttribute('data-lleno', o.ops.some((x) => x.marcada));
    if (dos) {
      marcarBtn.removeAttribute('aria-pressed');
      marcarBtn.setAttribute('aria-expanded', String(eligeAbierto()));
      marcarBtn.setAttribute('aria-controls', 'lector-elige');
    } else {
      marcarBtn.setAttribute('aria-pressed', String(o.ops.some((x) => x.marcada)));
      marcarBtn.removeAttribute('aria-expanded');
      marcarBtn.removeAttribute('aria-controls');
    }
    marcarBtn.setAttribute('aria-label', tl(dos ? 'marcarCual' : 'marcarPagina'));
    marcarBtn.title = tl(dos ? 'marcarCualAyuda' : 'marcarAyuda');
    /* Abierto mientras cambia lo que se ve: se rehace con las paginas de ahora, o se cierra si ya no hay dos */
    if (eligeAbierto()) { if (dos) pintarElige(); else cerrarElige(); }
  }
  /* Marca o desmarca UNA pagina, y lo dice. Si el almacen falla, se dice que no se pudo (y la pagina queda como estaba). */
  function alternarPagina(p) {
    if (!hayMarcas() || booting || !Number.isInteger(p) || p < 0 || p >= count()) return;
    if (marcas.tiene(p)) {
      const r = marcas.quitar(p);
      if (r === 'falla') decir(tl('marcaNoQuita'), 4200);
      else decir(tl('marcaQuitada'));
    } else {
      const r = marcas.poner(p, folioNum(p));
      if (r === 'ok' || r === 'ya') decir(tl('marcada').replace('{n}', nombreDePagina(p)));
      else if (r === 'lleno') decir(tl('marcasLlenas'), 4200);
      else decir(tl('marcaNo'), 4200);
    }
    pintarCintas();
    pintarMarcar();
    if (indiceAbierto() && pestana === 'marcadores') pintarIndice();
  }
  /* «Marcar» y la tecla M: una pagina, de un toque; dos, el selector (y si ya estaba abierto, se cierra) */
  function alternarMarca() {
    if (!hayMarcas() || booting) return;
    if (eligeAbierto()) { cerrarElige(true); return; }
    const o = opcionesAhora();
    if (o.modo === 'una') alternarPagina(o.ops[0].p);
    else if (o.modo === 'elegir') {
      /* Con los botones escondidos (el asa) el selector no tiene donde salir: vuelven, como con el asa, y se abre */
      if (solo) ponerSolo(false);
      abrirElige();
    }
  }

  /* «¿CUÁL MARCAR?»: dos botones, uno por pagina, en el orden del libro. Cada uno es un interruptor (aria-pressed) con la
     cinta llena si esa pagina esta marcada. Elegir uno lo cambia y cierra; Escape, tocar fuera o salir con Tab cierran. */
  const eligeAbierto = () => !!elige && !elige.hidden;
  function pintarElige() {
    const o = opcionesAhora();
    const cinta = marcarBtn.querySelector('svg');
    const enFoco = [...elige.querySelectorAll('button')].indexOf(d.activeElement);
    const botones = o.ops.map((op) => {
      const b = h('button', 'lector__elige-op');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(op.marcada));
      if (cinta) { const c = cinta.cloneNode(true); c.removeAttribute('class'); b.appendChild(c); }
      b.appendChild(h('span', '', decirHoja(op.nombre, tl)));
      b.addEventListener('click', () => { cerrarElige(true); alternarPagina(op.p); });
      return b;
    });
    elige.replaceChildren(...botones);
    if (enFoco >= 0 && botones[enFoco]) botones[enFoco].focus({ preventScroll: true });
  }
  /* Sale encima de «Marcar», centrado en el, sin salirse del muelle */
  function ponerElige() {
    const r = ruta.getBoundingClientRect(), b = marcarBtn.getBoundingClientRect();
    const w = elige.offsetWidth;
    const x = Math.max(8, Math.min(r.width - w - 8, b.left + b.width / 2 - r.left - w / 2));
    elige.style.left = Math.round(x) + 'px';
  }
  function abrirElige() {
    if (!elige || eligeAbierto() || !seVe(marcarBtn)) return;
    listaIdioma(false);
    elige.hidden = false;
    pintarElige();
    ponerElige();
    marcarBtn.setAttribute('aria-expanded', 'true');
    const primero = elige.querySelector('button');
    if (primero) primero.focus({ preventScroll: true });
  }
  function cerrarElige(foco) {
    if (!eligeAbierto()) return;
    /* Primero se esconde: al irse el boton con el foco, el «focusout» de abajo ya lo encuentra cerrado */
    elige.hidden = true;
    elige.replaceChildren();
    if (marcarBtn.hasAttribute('aria-expanded')) marcarBtn.setAttribute('aria-expanded', 'false');
    if (foco && seVe(marcarBtn)) marcarBtn.focus({ preventScroll: true });
  }
  /* Las flechas (y Inicio, Fin) van de una pagina a la otra sin pasar las hojas del libro; M lo cierra */
  elige.addEventListener('keydown', (e) => {
    const k = e.key;
    const cierra = (k === 'm' || k === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!cierra && !/^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Home|End)$/.test(k)) return;
    e.preventDefault();
    e.stopPropagation();
    if (cierra) { if (!e.repeat) cerrarElige(true); return; }
    const bs = [...elige.querySelectorAll('button')];
    const i = Math.max(0, bs.indexOf(d.activeElement));
    const j = k === 'Home' ? 0 : k === 'End' ? bs.length - 1 : (i + (k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1) + bs.length) % bs.length;
    if (bs[j]) bs[j].focus({ preventScroll: true });
  });
  /* Con Tab hacia otro control se cierra. Sin a donde (un toque en algo que no toma el foco, o Safari, que no da el foco a un
     boton al tocarlo) no: de eso se encarga el toque de abajo, y asi tocar «Marcar» otra vez lo cierra en vez de reabrirlo. */
  elige.addEventListener('focusout', (e) => {
    const a = e.relatedTarget;
    if (eligeAbierto() && a && !elige.contains(a) && a !== marcarBtn) cerrarElige();
  });
  d.addEventListener('click', (e) => {
    if (eligeAbierto() && !elige.contains(e.target) && !marcarBtn.contains(e.target)) cerrarElige();
  });
  const volverFoco = (a) => {
    const donde = [a, indiceBtn, masBtn, asa, cerrarBtn].find((b) => b && b.isConnected && seVe(b) && !b.disabled);
    if (donde) donde.focus({ preventScroll: true });
  };
  marcarBtn.addEventListener('click', alternarMarca);

  /* ---- EL ÍNDICE ----
     Cuatro pestañas en una hoja (role=tablist; las flechas, Inicio y Fin pasan de una a otra). Palabras y Citas salen de los
     enlaces de nota del libro (lector/indiceLector.js, que llega con import() la primera vez); una fila lleva a su pagina y abre
     su nota. Marcadores: las paginas marcadas, cada una con su × para quitarla. Buscar: en el texto del libro, sin tildes. Todo
     salto pasa por el recorrido (goTo), asi «Volver» sabe de donde se vino. */
  const indiceAbierto = () => hojaIndice.classList.contains('is-abierta');
  const pestanasVisibles = () => pestanas.filter((b) => !b.hidden);
  const tabActiva = () => pestanas.find((b) => b.dataset.pestana === pestana) || pestanas[0];
  /* «pág. 12», «págs. 4, 9, 15…» (el numero impreso; sin el, la hoja contada desde 1) */
  function rotuloPaginas(lista) {
    const orden = [...lista].sort((a, b) => a - b);
    if (orden.length === 1) {
      const f = folioNum(orden[0]);
      return f != null ? tl('pagCorta').replace('{n}', f) : nombreDePagina(orden[0]);
    }
    return tl('pagsCorta').replace('{n}', orden.slice(0, 3).map((p) => folioNum(p) ?? p + 1).join(', ') + (orden.length > 3 ? '…' : ''));
  }
  function filaIndice(titulo, paginas, resto, fn) {
    const li = d.createElement('li');
    const b = h('button', 'lector__fila');
    b.type = 'button';
    b.appendChild(h('strong', '', titulo));
    if (paginas) b.appendChild(h('em', '', paginas));
    if (resto) b.appendChild(resto);
    b.addEventListener('click', fn);
    li.appendChild(b);
    return li;
  }
  function vacioDeIndice(texto) {
    filasIndice.replaceChildren();
    vacioIndice.textContent = texto || '';
    vacioIndice.hidden = !texto;
  }
  /* Ir a la pagina de una nota y abrirla: el indice se cierra, la nota vuelve el foco a quien abrio el indice. Si quien lo
     abrio era una palabra de la pagina (desde una nota), esa pagina se va con el salto: el foco vuelve a «Índice». */
  const vueltaDelIndice = () => (indiceVuelve && flipBox.contains(indiceVuelve) ? indiceBtn : indiceVuelve);
  function irANota(nota, p) {
    const a = vueltaDelIndice();
    cerrarIndice(true);
    goTo(p);
    abrirNota(nota, a);
  }
  function irAPagina(p) {
    const a = vueltaDelIndice();
    cerrarIndice(true);
    goTo(p);
    volverFoco(a);
  }
  /* La pestaña de los marcadores. Al quitar una marca, el foco pasa a la fila que queda en su sitio. */
  function pintarMarcadores(foco) {
    const lista = marcas ? marcas.lista() : [];
    const cinta = marcarBtn.querySelector('svg');
    const filas = lista.map(({ p }) => {
      const li = d.createElement('li');
      li.className = 'lector__marca';
      const ir = h('button', 'lector__marca-ir');
      ir.type = 'button';
      if (cinta) { const c = cinta.cloneNode(true); c.removeAttribute('class'); ir.appendChild(c); }
      const nombre = nombreDePagina(p);
      ir.appendChild(h('span', '', nombre));
      ir.addEventListener('click', () => irAPagina(p));
      const quita = h('button', 'lector__redondo lector__marca-quita');
      quita.type = 'button';
      quita.setAttribute('aria-label', tl('quitarMarca').replace('{n}', nombre));
      quita.title = tl('quitarMarca').replace('{n}', nombre);
      const x = lz('[data-lector-hoja-cierra] svg');
      if (x) quita.appendChild(x.cloneNode(true));
      quita.addEventListener('click', () => {
        const i = marcas ? marcas.lista().findIndex((m) => m.p === p) : -1;
        const r = marcas ? marcas.quitar(p) : 'falla';
        decir(tl(r === 'falla' ? 'marcaNoQuita' : 'marcaQuitada'), r === 'falla' ? 4200 : 2200);
        pintarCintas();
        pintarMarcar();
        pintarMarcadores(i);
      });
      li.append(ir, quita);
      return li;
    });
    filasIndice.replaceChildren(...filas);
    vacioIndice.textContent = tl('sinMarcadores');
    vacioIndice.hidden = filas.length > 0;
    if (Number.isInteger(foco)) {
      const botones = filasIndice.querySelectorAll('.lector__marca-ir');
      const b = botones[Math.min(foco, botones.length - 1)];
      (b || tabActiva()).focus({ preventScroll: true });
    }
  }
  /* La pestaña de buscar: una fila por pagina, con lo hallado resaltado en su trozo de texto */
  let buscaTimer = 0;
  function pintarBusqueda() {
    if (!modIndice || !datosIndice) return;
    if (!datosIndice.texto) { cajaBusca.hidden = true; vacioDeIndice(tl('sinTexto')); estadoBusca.textContent = ''; return; }
    cajaBusca.hidden = false;
    const q = campoBusca.value.trim();
    const r = modIndice.buscar(hojasLibro, q);
    if (r.corto) { vacioDeIndice(q ? tl('buscaYa') : ''); estadoBusca.textContent = ''; return; }
    if (!r.filas.length) { const no = tl('sinNada').replace('{q}', () => q); vacioDeIndice(no); estadoBusca.textContent = no; return; }
    vacioIndice.hidden = true;
    const filas = r.filas.map(({ p, antes, hallado, despues }) => {
      const trozo = h('span', '');
      trozo.append(d.createTextNode(antes), h('mark', '', hallado), d.createTextNode(despues));
      return filaIndice(nombreDePagina(p), '', trozo, () => irAPagina(p));
    });
    if (r.tope) filas.push(h('li', 'lector__fila-nota', tl('primeras').replace('{n}', r.filas.length)));
    filasIndice.replaceChildren(...filas);
    estadoBusca.textContent = r.filas.length === 1 ? tl('hallado1') : tl('hallados').replace('{n}', r.filas.length);
  }
  function pintarPestanas() {
    /* Si la pedida no se ve (vacia, o sin donde guardar), se abre la primera que si */
    pestana = pestanaElegida(pestana, pestanasVisibles().map((b) => b.dataset.pestana));
    pestanas.forEach((b) => {
      const si = b.dataset.pestana === pestana;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
    });
    tabpanel.setAttribute('aria-labelledby', 'lector-tab-' + pestana);
    /* En el telefono las cuatro no caben («Referencias bíblicas» es larga): la tira se corre hasta la elegida, sin mover la pagina */
    const b = tabActiva(), tira = b && b.parentNode;
    if (tira && tira.scrollWidth > tira.clientWidth) {
      const r = b.getBoundingClientRect(), t = tira.getBoundingClientRect();
      if (r.left < t.left) tira.scrollLeft -= t.left - r.left + 12;
      else if (r.right > t.right) tira.scrollLeft += r.right - t.right + 12;
    }
  }
  function pintarIndice(foco) {
    pintarPestanas();
    filtroIndice.hidden = true;     // solo lo muestra «Referencias bíblicas» (pintarCitas), y solo si hay de donde escoger
    filasIndice.removeAttribute('data-citas');
    cajaBusca.hidden = pestana !== 'buscar';
    if (pestana !== 'buscar') estadoBusca.textContent = '';
    tabpanel.toggleAttribute('data-buscar', pestana === 'buscar');
    if (pestana === 'marcadores') { pintarMarcadores(foco); return; }
    const datos = datosIndice;
    /* El indice aun no llego (la primera vez): la hoja se ve ya, y se llena al llegar */
    if (!datos) { vacioDeIndice(''); cajaBusca.hidden = true; return; }
    if (pestana === 'buscar') { pintarBusqueda(); return; }
    const lista = pestana === 'palabras' ? datos.palabras : datos.citas;
    if (!lista.length) { vacioDeIndice(tl(pestana === 'palabras' ? 'sinPalabras' : 'sinCitas')); return; }
    vacioIndice.hidden = true;
    if (pestana === 'citas') { pintarCitas(lista); return; }
    const filas = lista.map((c) => [filaDeNota(c), c.nota]);
    filasIndice.replaceChildren(...filas.map(([li]) => li));
    ponerLetras(filas);
  }
  function filaDeNota(c) {
    const { nota, paginas } = c;
    let resto = nota.k === 'd' && nota.d ? h('span', '', nota.d) : null;
    /* con «¿Quién habla?» puesto, una cita que es suya solo en parte lo dice: «3 de 11 versículos» */
    if (nota.k === 'c' && filtroCitas.q) {
      const { n, de } = modIndice.vozDeCita(c, filtroCitas.q);
      if (n && n < de) resto = h('span', '', tl('versosVoz').replace('{n}', n).replace('{de}', de));
    }
    return filaIndice(modIndice.tituloDeNota(nota, lectorLang), rotuloPaginas(paginas), resto, () => irANota(nota, Math.min(...paginas)));
  }
  /* Cada nombre en la letra de su titulo (la que eligio el libro o la nota): la pide la misma pieza que la hoja de la nota
     (hojaNota.ponerFuente: solo la lista fija), que llega con import(). filas: [[li, nota]] */
  function ponerLetras(filas) {
    const conLetra = filas.map(([li, nota]) => [li, nota.ft, nota.wt]).filter(([li, f]) => li && f);
    if (conLetra.length) import('./lector/hojaNota.js').then((m) => conLetra.forEach(([li, f, w]) => { const s = li.querySelector('strong'); if (s && s.isConnected) m.ponerFuente(s, f, w); })).catch(() => {});
  }
  /* «REFERENCIAS BÍBLICAS»: en el orden de la Biblia, con un titulo por testamento (en la serif), los pasajes en Bricolage y,
     arriba, el boton «Filtrar» (lector/indiceLector.js → biblia/secciones.js). Un filtro que este libro ya no tiene vuelve a
     «Todo». */
  function pintarCitas(citas) {
    const f = modIndice.filtrosDeCitas(citas);
    const citados = modIndice.librosCitados(citas);
    const quedan = [...filtroCitas.q].filter((v) => f.voces[v]).join('');
    if (quedan !== filtroCitas.q) filtroCitas = { ...filtroCitas, q: quedan };
    if (filtroCitas.t && !f.testamentos.some((x) => x.t === filtroCitas.t)) filtroCitas = { ...SIN_FILTRO, q: filtroCitas.q };
    if (filtroCitas.s && !f.secciones.some((x) => x.id === filtroCitas.s)) filtroCitas = { ...filtroCitas, s: null };
    if (filtroCitas.l && !citados.has(filtroCitas.l)) filtroCitas = { ...filtroCitas, l: null };
    const vistas = modIndice.filtrarCitas(citas, filtroCitas);
    /* de donde escoger: dos libros de la Biblia o mas, o unas citas donde alguien de los tres habla y otras no */
    if (citados.size > 1 || Object.values(f.voces).some((x) => x && x < citas.length)) pintarFiltro(vistas.length);
    filasIndice.toggleAttribute('data-citas', true);
    const filas = [];
    for (const g of modIndice.gruposDeCitas(vistas)) {
      if (g.t) {
        const li = h('li', 'lector__testamento');
        li.setAttribute('role', 'none');      // el titulo no cuenta como una fila de la lista
        const t = h('h4', '', tl(g.t));
        t.appendChild(h('span', '', String(g.filas.length))).setAttribute('aria-hidden', 'true');
        li.appendChild(t);
        filas.push(li);
      }
      for (const c of g.filas) filas.push(filaDeNota(c));
    }
    /* Todos los pasajes en Bricolage, iguales (lo pidio el): aqui no va la letra propia de cada nota (ponerLetras) */
    filasIndice.replaceChildren(...filas);
  }
  /* EL BOTON «FILTRAR» (un embudo): se ve solo si hay de donde escoger (pintarCitas). Con un
     filtro puesto dice cual, con su testamento entre parentesis («Cartas generales (NT)», «Romanos (NT)»), y trae su × para
     quitarlo; con «¿Quién habla?», de quien son las palabras arriba y el lugar debajo, y su dibujo en vez del embudo. A la derecha, cuantas referencias se ven. Su letra (Montserrat en negrita) se pide la primera vez que hace falta. */
  function pintarFiltro(n) {
    pedirLetraFiltro();
    const { t, s, l, q } = filtroCitas;
    const lugar = !!(t || s || l), puesto = lugar || !!q;
    const texto = lz('[data-lector-filtrar-texto]');
    if (!puesto) texto.replaceChildren(tl('filtrarBoton'));
    else {
      const donde = h('span', 'lector__filtrar-lugar', l ? modIndice.nombreLibro(l, lectorLang) : s ? tl('s.' + s) : t ? tl(q ? t : t + 'Corto') : '');
      if (s || l) donde.append(' ', h('small', '', '(' + tl(modIndice.zoomDe(filtroCitas) + 'Corto') + ')'));
      texto.replaceChildren(h('span', 'sr-only', tl('filtrarBoton') + ': '), ...(q ? [h('b', '', tl('voz.' + q))] : []), ...(q && lugar ? [h('span', 'sr-only', ', ')] : []), ...(lugar ? [donde] : []));
    }
    filtrarBtn.toggleAttribute('data-puesto', puesto);
    filtrarBtn.dataset.q = q;
    filtrarQuita.hidden = !puesto;
    filtrarQuita.setAttribute('aria-label', tl('quitarFiltro'));
    lz('[data-lector-filtrar-n]').textContent = n === 1 ? tl('citasUna') : tl('citasN').replace('{n}', n);
    filtroIndice.hidden = false;
  }
  let letraFiltro = false;
  function pedirLetraFiltro() {
    if (letraFiltro) return;
    letraFiltro = true;
    const l = d.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800&display=swap';
    l.referrerPolicy = 'no-referrer';
    l.onerror = () => { l.remove(); letraFiltro = false; };   // si no llego, se pide otra vez la proxima
    d.head.appendChild(l);
  }
  /* Poner un filtro (o quitarlo): la lista se pinta de nuevo desde arriba, el foco vuelve a «Filtrar» y se dice cuantas
     referencias quedaron (en otra vuelta: pintarIndice vacio el aviso, y asi se anuncia aunque diga lo mismo que antes) */
  /* Lo recien elegido se enciende UNA vez (base.css → [data-enciende]): pintar de nuevo la lista o el cielo no lo repite */
  const encendidos = new WeakMap();
  function encender(b, si = true, marca = 'data-enciende') {
    clearTimeout(encendidos.get(b));
    b.removeAttribute(marca);
    if (!si) return;
    void b.offsetWidth;      // si aun se estaba moviendo, empieza de nuevo
    b.setAttribute(marca, '');
    encendidos.set(b, setTimeout(() => b.removeAttribute(marca), 1600));
  }
  function ponerFiltro(f) {
    const antes = filtroCitas.q;
    filtroCitas = { t: f.t || null, s: f.s || null, l: f.l || null, q: modIndice.vocesLimpias(f.q) };
    const nueva = !!filtroCitas.q && filtroCitas.q !== antes;
    if (!filtroCitas.q) callarVoz();
    cerrarCielo(true);
    pintarIndice();
    if (nueva) setTimeout(() => encender(filtrarBtn), 260);      // cuando el cielo ya se quito de encima
    tabpanel.scrollTop = 0;
    if (!filtroIndice.hidden) filtrarBtn.focus({ preventScroll: true });
    const n = filasIndice.querySelectorAll('.lector__fila').length;
    const dicho = n === 1 ? tl('citasUna') : tl('citasN').replace('{n}', n);
    setTimeout(() => { if (indiceAbierto() && pestana === 'citas') estadoBusca.textContent = dicho; }, 60);
  }

  /* EL CIELO DEL FILTRO: sube dentro de la hoja del Índice. Lo de detras queda quieto (inert) mientras esta abierto; Escape,
     la × o «Ver …» lo cierran. Lo que se escoge aqui (cieloElegido) no toca la lista hasta «Ver N referencias». */
  const cieloAbierto = () => cielo.classList.contains('is-abierta');
  const detrasDelCielo = () => [hojaIndice.querySelector('.lector__hoja-cab'), lz('[data-lector-pestanas]'), tabpanel];
  function abrirCielo() {
    if (!modIndice || !datosIndice || cieloAbierto()) return;
    cieloElegido = { ...filtroCitas };
    abrirVoces(!!cieloElegido.q);      // con alguien ya elegido, las tres a la vista para cambiarlo
    pintarPolvo();
    pintarCielo(false);
    cielo.querySelector('.lector__cielo-cuerpo').scrollTop = 0;     // cada vez desde arriba
    cielo.classList.add('is-abierta');
    filtrarBtn.setAttribute('aria-expanded', 'true');
    detrasDelCielo().forEach((x) => { if (x) x.inert = true; });
    lz('[data-lector-cielo-cierra]').focus({ preventScroll: true });
  }
  function cerrarCielo(sinFoco) {
    if (!cieloAbierto()) return;
    soltarDedo();
    cielo.classList.remove('is-abierta');
    filtrarBtn.setAttribute('aria-expanded', 'false');
    detrasDelCielo().forEach((x) => { if (x) x.inert = false; });
    if (!sinFoco && !filtroIndice.hidden) filtrarBtn.focus({ preventScroll: true });
  }
  /* Polvo de estrellas: puntitos que titilan despacio, siempre en los mismos sitios (decorado, detras de todo) */
  function pintarPolvo() {
    const polvo = lz('[data-lector-cielo-polvo]');
    if (polvo.firstChild) return;
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 9301 + 49297) % 233280) / 233280);
    for (let k = 0; k < 40; k++) {
      const p = h('i');
      p.style.left = (azar() * 100).toFixed(1) + '%';
      p.style.top = (azar() * 62).toFixed(1) + '%';
      p.style.animationDelay = (azar() * 4.5).toFixed(2) + 's';
      if (azar() > 0.8) p.dataset.grande = '';
      polvo.appendChild(p);
    }
  }
  /* LA LINEA DE LOS 66 LIBROS: se arma una vez (por idioma) y despues solo cambian sus marcas, para que el zoom y el
     encendido corran (un elemento nuevo no tiene de donde animarse). Un trozo por cada tramo seguido de una etapa
     (biblia/secciones.js → corridas: 14, Filemon va aparte), con su corchete y su nombre corto; debajo, los corchetes grandes
     de las familias (Profetas, Cartas). Cada vez que un trozo cambia de ancho (el zoom) se mide otra vez: que nombre cabe y
     donde van los corchetes grandes. */
  const mapaPista = lz('[data-lector-mapa-pista]');
  const mapaGlobo = lz('[data-lector-mapa-globo]');
  let mapaMira = null;
  function rioDelMapa() {
    const rio = lz('[data-lector-mapa-rio]');
    if (rio.firstChild && rio.dataset.lang === lectorLang) return rio;
    rio.dataset.lang = lectorLang;
    const C = modIndice.corridas();
    rio.replaceChildren(...C.map((c, i) => {
      const g = h('div', 'lector__mapa-g');
      g.dataset.t = c.t;
      g.dataset.id = c.id;
      g.style.setProperty('--n', c.libros.length);
      if (i && c.t !== C[i - 1].t) g.dataset.otro = '';     // el hueco grande entre el Antiguo y el Nuevo
      if (c.segundo) g.dataset.segundo = '';                 // Filemon: su nombre ya esta en el primer tramo de prision
      const fila = h('div', 'lector__mapa-fila');
      for (const u of c.libros) {
        const e = h('i', 'lector__estrella');
        e.dataset.u = u;
        fila.appendChild(e);
      }
      const corchete = h('div', 'lector__mapa-corchete');
      corchete.appendChild(h('span', 'lector__mapa-nombre', tl('c.' + c.id)));
      g.append(fila, corchete);
      return g;
    }));
    lz('[data-lector-mapa-familias]').replaceChildren(...modIndice.FAMILIAS.map((f) => {
      const x = h('div', 'lector__mapa-fam');
      x.dataset.id = f.id;
      x.append(h('div', 'lector__mapa-fam-c'), h('span', 'lector__mapa-fam-n', tl('f.' + f.id)));
      return x;
    }));
    if (!mapaMira && typeof ResizeObserver === 'function') mapaMira = new ResizeObserver(pedirMedidas);
    if (mapaMira) { mapaMira.disconnect(); for (const g of rio.children) mapaMira.observe(g); }
    pedirMedidas();
    return rio;
  }
  let medidasPedidas = false;
  function pedirMedidas() {
    if (medidasPedidas) return;
    medidasPedidas = true;
    requestAnimationFrame(() => { medidasPedidas = false; medirMapa(); });
  }
  const nombreDeTrozo = (g) => g.lastChild.firstChild;
  function medirMapa() {
    const rio = lz('[data-lector-mapa-rio]'), pr = mapaPista.getBoundingClientRect();
    const trozos = [...rio.children];
    for (const g of trozos) g.toggleAttribute('data-cabe', !g.hasAttribute('data-segundo') && nombreDeTrozo(g).offsetWidth <= g.clientWidth);
    for (const x of lz('[data-lector-mapa-familias]').children) {
      const f = modIndice.FAMILIAS.find((y) => y.id === x.dataset.id);
      const rs = trozos.filter((g) => f && f.partes.includes(g.dataset.id)).map((g) => g.getBoundingClientRect());
      if (!rs.length) continue;
      const a = Math.min(...rs.map((r) => r.left)) - pr.left, w = Math.max(0, Math.max(...rs.map((r) => r.right)) - pr.left - a);
      x.style.left = a.toFixed(1) + 'px';
      x.style.width = w.toFixed(1) + 'px';
      x.toggleAttribute('data-nada', w < 6);
      x.toggleAttribute('data-cabe', x.lastChild.offsetWidth <= w);
    }
    ajustarNombre(trozos, pr);
  }
  /* El nombre encendido siempre se lee: no se sale por los lados, y el vecino que choca con el se apaga (6px de aire) */
  function ajustarNombre(trozos, pr) {
    for (const x of trozos) { x.removeAttribute('data-tapado'); nombreDeTrozo(x).style.translate = ''; }   // ningun nombre queda corrido de antes
    const g = trozos.find((x) => x.hasAttribute('data-activo') && !x.hasAttribute('data-segundo'));
    if (!g) return;
    const nom = nombreDeTrozo(g);
    const r = nom.getBoundingClientRect();
    const dx = r.left < pr.left ? pr.left - r.left : r.right > pr.right ? pr.right - r.right : 0;
    if (dx) nom.style.translate = `calc(-50% + ${dx.toFixed(1)}px) 0`;
    const a = r.left + dx - 6, z = r.right + dx + 6;
    for (const x of trozos) {
      if (x === g || !x.hasAttribute('data-cabe')) continue;
      const q = nombreDeTrozo(x).getBoundingClientRect();
      if (q.right > a && q.left < z) x.setAttribute('data-tapado', '');
    }
  }
  /* La etapa encendida (y su familia): la que toca el dedo, o la del libro o la etapa elegida */
  function marcarEtapa(id) {
    const rio = lz('[data-lector-mapa-rio]');
    for (const g of rio.children) g.toggleAttribute('data-activo', !!id && g.dataset.id === id);
    const fam = id ? modIndice.familiaDe(id) : null;
    for (const x of lz('[data-lector-mapa-familias]').children) x.toggleAttribute('data-activo', !!fam && x.dataset.id === fam);
    ajustarNombre([...rio.children], mapaPista.getBoundingClientRect());
  }
  /* «Ley (AT)», «Cartas de prisión (NT)»: la etapa de un libro, con su testamento */
  const etapaDeLibro = (u) => tl('s.' + modIndice.seccionDe(u)) + ' (' + tl(modIndice.testamentoDe(u) + 'Corto') + ')';
  const referenciasCorto = (n) => (n === 1 ? tl('citaCorta') : n ? tl('citasCortoN').replace('{n}', n) : tl('sinCitasCorto'));
  function pintarCielo(barrido) {
    const M = modIndice, citas = datosIndice.citas, el = cieloElegido;
    /* «¿Quién habla?» se suma a todo: con alguien puesto, cada cuenta es solo de lo suyo, y escoger un lugar no lo quita */
    const con = (f) => ({ ...SIN_FILTRO, q: el.q, ...f });
    const cuantas = (f) => M.filtrarCitas(citas, con(f)).length;
    const nombre = (u) => M.nombreLibro(u, lectorLang);
    const deA = (libros) => M.tramos(libros).map(([a, b]) => (a === b ? nombre(a) : nombre(a) + ' → ' + nombre(b))).join(' ' + tl('y') + ' ');
    const libros = (n) => (n === 1 ? tl('libroUno') : tl('librosN').replace('{n}', n));
    lz('[data-lector-cielo-t]').textContent = tl('cielo');
    /* AT y NT: dos tarjetas. Las letras grandes en Montserrat; el nombre entero, en la serif */
    lz('[data-lector-cielo-tes]').replaceChildren(...['at', 'nt'].map((t) => {
      const n = cuantas({ t }), ls = M.librosDe({ t });
      const b = h('button', 'lector__cielo-t');
      b.type = 'button';
      b.dataset.f = 't:' + t;
      b.setAttribute('aria-pressed', String(el.t === t));
      b.disabled = !n;
      b.append(h('b', '', tl(t + 'Corto')), h('span', '', tl(t)), h('small', '', deA(ls) + ' · ' + libros(ls.length) + ' · ' + referenciasCorto(n)));
      b.addEventListener('click', () => elegirEnCielo(con(el.t === t && !el.s && !el.l ? {} : { t }), b.dataset.f));
      return b;
    }));
    /* La linea: se acerca al testamento elegido (o al de la etapa o el libro elegido); lo elegido se enciende de su primer
       libro al ultimo, uno tras otro; los libros que este libro cita brillan mas */
    const algo = !!(el.t || el.s || el.l);
    const citados = M.librosCitados(M.filtrarCitas(citas, con({})));
    /* solo «¿Quién habla?»: se encienden los libros que traen esas palabras y, si todos son de un testamento, la linea se acerca a el */
    const zoom = M.zoomDe(el) || (!el.q ? null : !cuantas({ t: 'at' }) ? 'nt' : !cuantas({ t: 'nt' }) ? 'at' : null);
    const luz = new Set(algo ? M.librosDe(el) : el.q ? citados : []);
    let k = 0;
    for (const g of rioDelMapa().children) for (const x of g.firstChild.children) {
      const si = luz.has(x.dataset.u);
      x.toggleAttribute('data-citado', citados.has(x.dataset.u));
      x.style.setProperty('--d', si && barrido ? (k++ * 16) + 'ms' : '0ms');
      x.toggleAttribute('data-luz', si);
    }
    const mapa = lz('[data-lector-mapa]');
    if (zoom) mapa.dataset.zoom = zoom; else mapa.removeAttribute('data-zoom');
    marcarEtapa(el.l ? M.seccionDe(el.l) : el.s);
    pedirMedidas();
    /* Arriba de la linea, lo elegido: «Romanos · Grandes cartas (NT) · 1 referencia»; sin nada, «Toda la Biblia · 66 libros
       · desliza para verlos». Es tambien lo que dice el control (aria-valuetext) cuando no se esta deslizando */
    const n = cuantas(el);
    const titulo = el.l ? nombre(el.l) : el.s ? tl('s.' + el.s) : el.t ? tl(el.t) : el.q ? tl('voz.' + el.q) : tl('toda');
    const detalle = el.l ? etapaDeLibro(el.l) + ' · ' + referenciasCorto(n)
      : algo || el.q ? libros(luz.size) + ' · ' + referenciasCorto(n) : tl('desliza').replace('{n}', M.ORDEN.length);
    const lectura = lz('[data-lector-mapa-lectura]');
    lectura.firstChild.textContent = titulo;
    lectura.lastChild.textContent = detalle;
    /* el control dice lo que de verdad alcanzan las flechas: con la linea acercada, solo los libros de ese testamento */
    const visibles = zoom ? M.librosDe({ t: zoom }) : M.ORDEN;
    const desde = M.ORDEN.indexOf(visibles[0]) + 1, hasta = M.ORDEN.indexOf(visibles.at(-1)) + 1;
    mapaValor = { now: String(el.l ? M.ORDEN.indexOf(el.l) + 1 : desde), text: titulo + ', ' + detalle };
    mapaPista.setAttribute('aria-label', tl('mapa'));
    mapaPista.setAttribute('aria-valuemin', String(desde));
    mapaPista.setAttribute('aria-valuemax', String(hasta));
    lz('[data-lector-mapa-ayuda]').textContent = tl('mapaAyuda');
    ponerValorMapa();
    /* Las etapas (las del testamento al que se acerco la linea; sin nada, las 13): nombre (testamento), de que libro a que
       libro, cuantas citas y una barrita de donde quedan en su testamento. La del libro elegido se marca (data-contiene) */
    const filaParte = (p) => {
      const c0 = cuantas({ s: p.id });
      const b = h('button', 'lector__parte');
      b.type = 'button';
      b.dataset.f = 's:' + p.id;
      b.setAttribute('aria-pressed', String(el.s === p.id));
      b.disabled = !c0;
      if (el.l && M.seccionDe(el.l) === p.id) b.dataset.contiene = '';
      const nom = h('span', 'lector__parte-n', tl('s.' + p.id));
      nom.append(' ', h('small', '', '(' + tl(p.t + 'Corto') + ')'));
      const c = h('span', 'lector__parte-c', c0 ? String(c0) : '–');
      c.setAttribute('aria-hidden', 'true');
      const barra = h('span', 'lector__parte-barra');
      barra.setAttribute('aria-hidden', 'true');
      const suyo = M.librosDe({ t: p.t });
      for (const [a, z] of M.tramos(p.libros)) {
        const i0 = suyo.indexOf(a), i1 = suyo.indexOf(z);
        const raya = h('i');
        raya.style.left = (i0 / suyo.length * 100).toFixed(2) + '%';
        raya.style.width = Math.max(2.5, (i1 - i0 + 1) / suyo.length * 100).toFixed(2) + '%';
        barra.appendChild(raya);
      }
      b.append(nom, h('span', 'lector__parte-de', deA(p.libros)), c, h('span', 'sr-only', ', ' + referenciasCorto(c0)), barra);
      b.addEventListener('click', () => elegirEnCielo(con(el.s === p.id ? { t: el.t } : { t: el.t, s: p.id }), b.dataset.f));
      const li = h('li');
      li.appendChild(b);
      return li;
    };
    /* con «¿Quién habla?», solo las etapas donde hay alguna (y la elegida): las demas serian una fila apagada tras otra */
    const seVe = (p) => (!zoom || p.t === zoom) && (!el.q || el.s === p.id || cuantas({ s: p.id }) > 0);
    lz('[data-lector-partes]').replaceChildren(...M.SECCIONES.filter(seVe).map(filaParte));
    pintarVoces();
    const ver = lz('[data-lector-cielo-ver]');
    ver.textContent = n === 1 ? tl('verUna') : n ? tl('verN').replace('{n}', n) : tl(el.q && algo ? 'noTieneVoz' : 'noTiene').replace('{libro}', titulo);
    ver.disabled = !n;
    lz('[data-lector-cielo-todo]').textContent = tl('verTodo');
    return ver.textContent;
  }
  /* «¿QUIÉN HABLA?»: un boton que abre las tres personas. Cada una dice cuantas citas suyas quedarian en lo escogido (si ahi no hay
     ninguna, todas las suyas); quien no habla en este libro se ve apagado, y si no habla ninguno no hay boton. */
  const hablaBtn = lz('[data-lector-habla-b]'), cajaVoces = lz('[data-lector-voces]'), personas = [...cajaVoces.querySelectorAll('[data-v]')];
  function pintarVoces() {
    const M = modIndice, citas = datosIndice.citas, el = cieloElegido;
    let alguna = false;
    for (const b of personas) {
      const v = b.dataset.v, suyas = M.filtrarCitas(citas, { ...SIN_FILTRO, q: v }).length, n = M.filtrarCitas(citas, { ...el, q: v }).length || suyas;
      alguna = alguna || suyas > 0;
      b.disabled = !suyas;
      b.setAttribute('aria-pressed', String(el.q.includes(v)));
      b.querySelector('[data-lector-voz-t]').textContent = tl('persona.' + v);
      b.querySelector('[data-lector-voz-n]').textContent = suyas ? String(n) : '–';
      b.querySelector('[data-lector-voz-n2]').textContent = ', ' + referenciasCorto(suyas ? n : 0);
    }
    lz('[data-lector-habla]').hidden = !alguna;
    hablaBtn.dataset.q = el.q;
    cajaVoces.toggleAttribute('data-trino', el.q === 'dje');      // las tres: la Trinidad, en oro
    lz('[data-lector-habla-t]').textContent = el.q ? tl('voz.' + el.q) : tl('habla');
    cajaVoces.setAttribute('aria-label', tl('habla'));
  }
  function abrirVoces(si) {
    hablaBtn.setAttribute('aria-expanded', String(si));
    cajaVoces.inert = !si;
    if (si && soundOn) traerVoces();
  }
  hablaBtn.addEventListener('click', () => abrirVoces(hablaBtn.getAttribute('aria-expanded') !== 'true'));
  /* Alguien se pone o se quita sin tocar lo demas; si en lo escogido no dijo nada, eso se suelta */
  personas.forEach((b) => b.addEventListener('click', () => {
    if (!mapaListo()) return;
    const v = b.dataset.v, si = !cieloElegido.q.includes(v), M = modIndice;
    const f = { ...cieloElegido, q: M.vocesLimpias(si ? cieloElegido.q + v : cieloElegido.q.replace(v, '')) };
    /* Al juntarse las tres, se encienden todas y el brillo pasa una vez por el oro */
    const trino = si && f.q === 'dje';
    for (const x of trino ? personas : [b]) encender(x, si);
    encender(lz('[data-lector-habla]'), trino, 'data-brilla');
    elegirEnCielo(f.q && !M.filtrarCitas(datosIndice.citas, si ? { ...f, q: v } : f).length ? { ...SIN_FILTRO, q: f.q } : f, b.dataset.f);
    /* Al final, aun dentro del toque: pintar la lista en un telefono lento no le gasta su tiempo */
    if (si) tocarVoz(trino ? 'dje' : v); else callarVoz();
  }));
  /* DESLIZAR LA LINEA: el dedo (o el cursor, o las flechas) va libro por libro; el globo dice cual y en que etapa, y sus
     corchetes se encienden. Soltar (o hacer clic, o Enter) elige ese libro; tocarlo otra vez lo quita. Si el dedo se va a
     desplazar la hoja (pointercancel: la linea solo se queda con lo horizontal), no se elige nada. */
  let dedoMapa = null, arrastreMapa = false, etapaDedo = null;
  let mapaValor = { now: '1', text: '' };     // lo que dice el control cuando nadie lo esta deslizando (lo pone pintarCielo)
  function ponerValorMapa() {
    mapaPista.setAttribute('aria-valuenow', mapaValor.now);
    mapaPista.setAttribute('aria-valuetext', mapaValor.text);
  }
  const estrellasVisibles = () => [...lz('[data-lector-mapa-rio]').querySelectorAll('.lector__estrella')].filter((x) => x.getBoundingClientRect().width > 0.5);
  function cercana(cx) {
    let mejor = null, d = Infinity;
    for (const x of estrellasVisibles()) {
      const r = x.getBoundingClientRect(), e = Math.abs(r.left + r.width / 2 - cx);
      if (e < d) { d = e; mejor = x; }
    }
    return mejor;
  }
  function tocarLibro(x) {
    if (!x || x === dedoMapa) return;
    if (dedoMapa) dedoMapa.removeAttribute('data-dedo');
    dedoMapa = x;
    x.setAttribute('data-dedo', '');
    lz('[data-lector-mapa]').setAttribute('data-arrastre', '');
    const M = modIndice, u = x.dataset.u, id = M.seccionDe(u);
    const quien = M.nombreLibro(u, lectorLang), donde = etapaDeLibro(u) + ' · ' + referenciasCorto(M.filtrarCitas(datosIndice.citas, { l: u, q: cieloElegido.q }).length);
    mapaGlobo.firstChild.textContent = quien;
    mapaGlobo.lastChild.textContent = donde;
    /* el globo sobre el libro, sin salirse de la linea; el pico siempre apunta al libro */
    const pr = mapaPista.getBoundingClientRect(), r = x.getBoundingClientRect(), cx = r.left + r.width / 2 - pr.left;
    const w = mapaGlobo.offsetWidth, sitio = Math.min(Math.max(cx, w / 2), pr.width - w / 2);
    mapaGlobo.style.left = sitio.toFixed(1) + 'px';
    mapaGlobo.style.setProperty('--pico', (50 + (cx - sitio) / Math.max(w, 1) * 100).toFixed(1) + '%');
    marcarEtapa(id);
    /* un toquecito al pasar a otra etapa (en los telefonos que lo tienen) */
    if (etapaDedo !== null && id !== etapaDedo && typeof navigator.vibrate === 'function') navigator.vibrate(6);
    etapaDedo = id;
    mapaPista.setAttribute('aria-valuenow', String(M.ORDEN.indexOf(u) + 1));
    mapaPista.setAttribute('aria-valuetext', quien + ', ' + donde);
  }
  function soltarDedo() {
    if (dedoMapa) dedoMapa.removeAttribute('data-dedo');
    dedoMapa = null;
    arrastreMapa = false;
    etapaDedo = null;
    lz('[data-lector-mapa]').removeAttribute('data-arrastre');
  }
  /* El dedo se fue sin elegir: la linea (solo ella) vuelve a mostrar lo elegido. No se pinta de nuevo la lista de etapas:
     al salir con Tab o con un clic, el boton que iba a recibir el foco (o el clic) tiene que seguir ahi */
  function volverAlElegido() {
    soltarDedo();
    if (!cieloAbierto() || !modIndice) return;
    const el = cieloElegido;
    marcarEtapa(el.l ? modIndice.seccionDe(el.l) : el.s);
    ponerValorMapa();
  }
  /* Con el dedo o el raton, tocar el libro ya elegido lo quita; con el teclado (alternar = false), Enter siempre elige */
  function elegirLibro(x, alternar = true) {
    const u = x.dataset.u, el = cieloElegido;
    soltarDedo();
    elegirEnCielo({ ...SIN_FILTRO, q: el.q, ...(alternar && el.l === u ? { t: modIndice.testamentoDe(u) } : { l: u }) }, 'pista');
  }
  const mapaListo = () => !!(modIndice && datosIndice && cieloAbierto());
  mapaPista.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !mapaListo()) return;
    arrastreMapa = true;
    try { mapaPista.setPointerCapture(e.pointerId); } catch { /* el puntero ya no esta */ }
    tocarLibro(cercana(e.clientX));
  });
  mapaPista.addEventListener('pointermove', (e) => {
    if (e.isPrimary && (arrastreMapa || e.pointerType === 'mouse') && mapaListo()) tocarLibro(cercana(e.clientX));
  });
  mapaPista.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !arrastreMapa) return;
    arrastreMapa = false;
    if (dedoMapa) elegirLibro(dedoMapa);
  });
  mapaPista.addEventListener('pointercancel', () => { if (dedoMapa || arrastreMapa) volverAlElegido(); });
  /* la linea perdio el dedo sin soltarlo encima (otra ventana, el sistema): nada queda a medias */
  mapaPista.addEventListener('lostpointercapture', () => { if (arrastreMapa) volverAlElegido(); });
  mapaPista.addEventListener('pointerleave', (e) => { if (!arrastreMapa && e.pointerType === 'mouse' && dedoMapa) volverAlElegido(); });
  mapaPista.addEventListener('blur', () => { if (dedoMapa) volverAlElegido(); });
  /* Con el teclado: flechas libro por libro, Inicio y Fin, Enter o Espacio elige */
  mapaPista.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !mapaListo()) return;
    const v = estrellasVisibles();
    if (!v.length) return;
    let j = dedoMapa ? v.indexOf(dedoMapa) : v.findIndex((x) => x.dataset.u === cieloElegido.l);
    /* con una etapa elegida, la primera flecha va a su primer libro */
    if (j < 0 && cieloElegido.s && /^Arrow/.test(e.key)) {
      const b = v.findIndex((x) => modIndice.seccionDe(x.dataset.u) === cieloElegido.s);
      if (b >= 0) { e.preventDefault(); tocarLibro(v[b]); return; }
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') j = Math.min(v.length - 1, j + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') j = j < 0 ? 0 : Math.max(0, j - 1);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = v.length - 1;
    else if ((e.key === 'Enter' || e.key === ' ') && dedoMapa) { e.preventDefault(); elegirLibro(dedoMapa, false); return; }
    else return;
    e.preventDefault();
    tocarLibro(v[Math.max(0, j)]);
  });
  /* Escoger dentro del cielo: se pinta de nuevo, el foco se queda en lo tocado (que es otro boton) y se dice cuantas
     referencias se verian */
  function elegirEnCielo(f, clave) {
    cieloElegido = f;
    const dicho = pintarCielo(true);
    const b = clave === 'pista' ? mapaPista : [...cielo.querySelectorAll('[data-f]')].find((x) => x.dataset.f === clave && !x.disabled);
    (b || lz('[data-lector-cielo-cierra]')).focus({ preventScroll: true });
    const estado = lz('[data-lector-cielo-estado]');
    estado.textContent = '';
    /* desde la linea, el control ya dice lo elegido (aria-valuetext): no se repite */
    if (clave !== 'pista') setTimeout(() => { if (cieloAbierto()) estado.textContent = dicho; }, 60);
  }
  filtrarBtn.addEventListener('click', abrirCielo);
  filtrarQuita.addEventListener('click', () => ponerFiltro({}));
  lz('[data-lector-cielo-cierra]').addEventListener('click', () => cerrarCielo());
  lz('[data-lector-cielo-ver]').addEventListener('click', () => ponerFiltro(cieloElegido));
  lz('[data-lector-cielo-todo]').addEventListener('click', () => ponerFiltro({}));
  async function cargarIndice() {
    if (!modIndice) modIndice = await import('./lector/indiceLector.js');
    if (!datosIndice) {
      const o = { origenes: ORIGENES_NOTA, idioma: lectorLang };
      datosIndice = { palabras: modIndice.palabrasDe(hojasLibro, o), citas: modIndice.citasDe(hojasLibro, o), texto: modIndice.hayTexto(hojasLibro) };
    }
  }
  function abrirIndice(tab, desde) {
    if (!fb) return;
    if (tab) pestana = tab;
    if (!indiceAbierto()) {
      indiceVuelve = desde || d.activeElement;
      listaIdioma(false);
      hojaIndice.classList.add('is-abierta');
      hojaFondo.classList.add('is-abierta', 'is-indice');
      indiceBtn.setAttribute('aria-expanded', 'true');
      detras().forEach((x) => { x.inert = true; });
    }
    pintarIndice();
    tabActiva().focus({ preventScroll: true });
    const mio = libroN;
    cargarIndice()
      .then(() => { if (indiceAbierto() && libroN === mio) pintarIndice(); })
      .catch(() => { if (indiceAbierto() && libroN === mio) { cajaBusca.hidden = true; vacioDeIndice(tl('indiceNo')); } });
  }
  function cerrarIndice(sinFoco) {
    if (!indiceAbierto()) return;
    clearTimeout(buscaTimer);
    cerrarCielo(true);
    hojaIndice.classList.remove('is-abierta');
    hojaFondo.classList.remove('is-abierta', 'is-indice');
    indiceBtn.setAttribute('aria-expanded', 'false');
    detras().forEach((x) => { x.inert = false; });
    const a = indiceVuelve;
    indiceVuelve = null;
    if (!sinFoco) volverFoco(a);
  }
  indiceBtn.addEventListener('click', () => abrirIndice(null, indiceBtn));
  lz('[data-lector-indice-cierra]').addEventListener('click', () => cerrarIndice());
  pestanas.forEach((b) => b.addEventListener('click', (e) => {
    pestana = b.dataset.pestana;
    pintarIndice();
    /* Con el dedo o el raton (e.detail > 0), «Buscar» deja escribiendo; con el teclado (Enter, Espacio) el foco se queda en
       la pestaña */
    if (pestana === 'buscar' && !cajaBusca.hidden && e.detail > 0) campoBusca.focus({ preventScroll: true });
  }));
  lz('[data-lector-pestanas]').addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const vis = pestanasVisibles();
    const i = vis.indexOf(e.target);
    if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % vis.length : e.key === 'ArrowLeft' ? (i - 1 + vis.length) % vis.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? vis.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    pestana = vis[j].dataset.pestana;
    pintarIndice();
    vis[j].focus({ preventScroll: true });
  });
  campoBusca.addEventListener('input', () => { clearTimeout(buscaTimer); buscaTimer = setTimeout(pintarBusqueda, 140); });
  campoBusca.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    clearTimeout(buscaTimer);
    pintarBusqueda();
    const primera = filasIndice.querySelector('button');
    if (primera) primera.focus({ preventScroll: true });
  });

  /* ---- LA NOTA: lector/hojaNota.js llega con import() la primera vez que se toca una ---- */
  async function abrirNota(nota, desde) {
    if (!nota || !fb) return;
    /* La primera vez hay que esperar la hoja: si mientras tanto se cerro el libro o se abrio otro, no se abre nada */
    const mio = libroN;
    if (!hojaNota) {
      try {
        const m = await import('./lector/hojaNota.js');
        hojaNota = hojaNota || m.crearHojaNota({
          panel: s.panel, tl, idioma: () => lectorLang, base: import.meta.env.BASE_URL, fondo: hojaFondo,
          detras: () => detras(), verIndice: (tab, a) => abrirIndice(tab, a),
          alCerrar: (a, sinFoco) => { if (!sinFoco) volverFoco(a); },
        });
      } catch (err) {
        if (libroN !== mio) return;
        decir(tl('citaNo'), 4200);
        volverFoco(desde);
        return;
      }
    }
    if (!fb || libroN !== mio) return;
    cerrarHoja(true);
    cerrarIndice(true);
    hojaNota.abrir(nota, desde);
  }

  /* ---- «SOBRE ESTE LIBRO»: lo que se sabe del libro abierto (su ficha, si la tiene, y sus datos) ---- */
  const infoBtn = lz('[data-lector-info]');
  function datosDelLibro() {
    if (!cur || !cur.f || !cur.f.v || !cur.f.v.pdf) return null;
    const f = cur.f, libro = f.libro, edicion = f.v.lang;
    const nombreIdioma = (l) => (UI[lectorLang] && UI[lectorLang]['lector.idioma_' + l]) || (META[l] ? META[l].name : String(l || '').toUpperCase());
    const estante = libro ? SECCIONES.find((x) => x.id === libro.seccion) : null;
    const blando = libro ? !!(TIPOS[libro.tipo] && TIPOS[libro.tipo].blando) : !!f.blando;
    const autor = libro && libro.autor ? (typeof libro.autor === 'string' ? libro.autor : libro.autor[edicion] || libro.autor.es || '') : '';
    const otro = !privado.has(cur.id) && otroIdioma && META[otroIdioma] ? otroIdioma : null;
    return {
      lang: lectorLang, titulo: f.titulo, subtitulo: f.glosa || '', autor: String(autor || '').slice(0, 120),
      tema: estante ? (estante.nombre[lectorLang] || estante.nombre.es) : '',
      /* El privado trae su ficha (vista.js); los de Recursos, una por idioma: la de la edicion que se lee, la de la pagina, la
         del idioma original, la española o la que haya */
      ficha: libro ? null : f.ficha, fichas: libro ? libro.ficha || null : null,
      orden: [edicion, lang, libro && libro.idiomaOriginal, 'es'].filter(Boolean),
      paginas: f.v.pdf.pages, idioma: nombreIdioma(edicion),
      tipo: tl(blando ? (libro && libro.tipo === 'comic' ? 'infoComic' : 'infoRevista') : 'infoDura'),
      tambien: otro ? { nombre: META[otro].name, lang: otro, abrir: () => { if (!idiomaBtn.hidden) idiomaOp.click(); } } : null
    };
  }
  async function abrirInfo() {
    const mio = libroN;
    if (!hojaInfo) {
      try {
        const m = await import('./lector/hojaFicha.js');
        hojaInfo = hojaInfo || m.crearHojaFicha({
          panel: s.panel, tl, fondo: hojaFondo, detras: () => detras(),
          alCerrar: (a, sinFoco) => { infoBtn.setAttribute('aria-expanded', 'false'); if (!sinFoco) volverFoco(a); },
        });
      } catch (err) {
        if (libroN === mio) decir(tl('infoNo'), 4200);
        return;
      }
    }
    if (libroN !== mio) return;
    const datos = datosDelLibro();
    if (!datos) return;
    cerrarHoja(true);
    cerrarIndice(true);
    if (hojaNota) hojaNota.cerrar(true);
    hojaInfo.abrir(datos, infoBtn);
    infoBtn.setAttribute('aria-expanded', 'true');
  }
  if (infoBtn) infoBtn.addEventListener('click', abrirInfo);

  flipBox.addEventListener('click', (e) => {
    const go = e.target.closest('[data-flip-to]');
    if (go) {
      efectos.get(go)?.responder(true);
      goTo(Number(go.dataset.flipTo));
    }
    const nt = e.target.closest('[data-flip-nota]');
    if (nt && notas.has(nt)) abrirNota(notas.get(nt), nt);
    const cp = e.target.closest('[data-flip-copia]');
    if (cp && copias.has(cp)) copiarMensaje(copias.get(cp), cp);
    /* Un boton de pagina web con efectos: se abrio en otra pestaña, y la flecha sale y vuelve */
    const ir = e.target.closest('[data-eb-cat="web"], [data-eb-cat="libro"]');
    if (ir && efectos.has(ir)) responderIr(efectos.get(ir));
    const cm = e.target.closest('[data-flip-marca]');
    if (cm && !toqueACiegas(e, cm)) alternarPagina(Number(cm.dataset.flipMarca));
  });
  /* Un DEDO sobre la cinta de una pagina sin marca no marca: esa cinta no se ve (solo asoma al pasar el raton), y un toque a
     ciegas no debe guardar nada. Vale tambien en un portatil tactil, donde el raton si la ve (base.css solo lo cubre en
     pantallas sin raton). El teclado (detail 0) y el raton siguen marcando; la cinta marcada, que se ve, se quita con el dedo. */
  let tipoDeToque = '';
  flipBox.addEventListener('pointerdown', (e) => { tipoDeToque = e.pointerType || ''; }, true);
  /* Tocar la hoja, pulsar una tecla o llegar con el foco a un boton calla los anillos de los botones que estan saliendo (solo ellos) */
  const callarAnillos = () => { if (controlResalte) controlResalte.pararAnillos(); };
  flipBox.addEventListener('pointerdown', callarAnillos, true);
  flipBox.addEventListener('keydown', callarAnillos, true);
  flipBox.addEventListener('focusin', (e) => { if (e.target && e.target.closest && e.target.closest('a, button')) callarAnillos(); });

  /* EL GEMELO SE HUNDE (lector/gemeloBoton.js): al bajar el dedo o el raton, o con Enter o Espacio, la cara baja lo que mide
     su escalon (el papel tapa el escalon impreso); al soltar, vuelve. Con «menos movimiento» no baja: solo cambia lo que dice.
     El toque cae en el gemelo mismo (sus hijos no reciben toques): la libreria de las hojas no empieza a doblar. */
  const gemeloDeEvento = (e) => (e.target && e.target.closest ? e.target.closest('.flip__boton') : null);
  flipBox.addEventListener('pointerdown', (e) => { const g = gemeloDeEvento(e); if (g && e.button === 0) pulsador.hundir(g); });
  addEventListener('pointerup', pulsador.soltar);
  addEventListener('pointercancel', pulsador.soltar);
  /* Un pulsado no se queda abajo: si la ventana pierde el foco o el dedo suelta su captura, vuelve */
  addEventListener('blur', pulsador.soltar);
  flipBox.addEventListener('lostpointercapture', (e) => { if (e.target === pulsador.abajo()) pulsador.soltar(); });
  flipBox.addEventListener('pointerout', (e) => { if (e.target === pulsador.abajo()) pulsador.soltar(); });
  flipBox.addEventListener('focusout', (e) => { if (e.target === pulsador.abajo()) pulsador.soltar(); });
  /* Espacio sobre un enlace no baja la pagina: lo abre al soltar, como un boton (solo si el Espacio empezo en el) */
  flipBox.addEventListener('keydown', (e) => { if (pulsador.teclaAbajo(gemeloDeEvento(e), e)) e.preventDefault(); });
  flipBox.addEventListener('keyup', (e) => pulsador.teclaArriba(gemeloDeEvento(e), e));
  const toqueACiegas = (e, cinta) => e.detail > 0 && (e.pointerType || tipoDeToque) === 'touch' && !cinta.parentElement.hasAttribute('data-marca');

  backBtn.addEventListener('click', goBack);
  contBtn.addEventListener('click', goContents);
  /* Arrastrar la barra dice la pagina; al soltar (`change`) el libro viaja hasta ahi */
  bar.addEventListener('input', () => { dragBar = true; pintarBarra(); if (fb) ponerCampo(rotuloDeBarra(bar.value)); });
  bar.addEventListener('change', () => {
    dragBar = false;
    if (!fb) return;
    clearTimeout(autoOpen);
    if (!rec.desdeBarra(bar.value)) syncRuta(rec.destino() == null ? fb.getCurrentPageIndex() : rec.destino());
  });
  /* A un `input` siempre le sigue un `change` al soltar: no se suelta en `pointerup` (con el dedo `change` puede llegar en otra
     tarea y la barra volveria al valor viejo antes de viajar). Solo si el dedo se levanta donde empezo (no habra `change`) o se cancela. */
  let barAlBajar = null;
  const barSuelta = () => setTimeout(() => {
    dragBar = false;
    if (!fb) return;
    syncRuta(rec.destino() == null ? fb.getCurrentPageIndex() : rec.destino());
    if (d.activeElement !== campo && !rec.enViaje()) ponerCampo(rotuloDe(lastVis));
  }, 0);
  bar.addEventListener('pointerdown', () => { barAlBajar = bar.value; });
  bar.addEventListener('pointerup', () => { if (bar.value === barAlBajar) barSuelta(); });
  bar.addEventListener('pointercancel', barSuelta);
  bar.addEventListener('blur', barSuelta);

  /* ---- El dedo en el movil ----
     Se decide con el primer movimiento claro: hacia la pagina que no se
     ve, la camara se desliza con el dedo; hacia fuera del libro, la hoja
     se dobla con el dedo (se le pasa a la libreria como si fuera suyo, un
     poco amplificado, porque el lomo queda en el borde de la pantalla).
     Un toque pasa: a la derecha adelante, a la izquierda atras. */
  const local = (e) => {
    const r = flipBox.querySelector('.stf__block').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  flipBox.addEventListener('pointerdown', (e) => {
    if (!fb || e.button > 0 || e.target.closest('a, button')) return;
    clearTimeout(autoOpen);
    if (!cam) {
      /* Con raton: la libreria decide el sentido por el lado donde se
         agarra, y aqui se pesa la hoja con la misma regla. */
      const r = flipBox.getBoundingClientRect();
      weigh(e.clientX - r.left < r.width / 2 ? -1 : 1);
      return;
    }
    if (fb.getState() !== 'read') return;
    g = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, mode: null, p0: local(e) };
    try { flipBox.setPointerCapture(e.pointerId); } catch (err) { /* ya soltado */ }
  });

  flipBox.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { g.mode = 'none'; return; }
      const dir = dx < 0 ? 1 : -1;
      const i = fb.getCurrentPageIndex();
      const v = pagesOf(i);
      g.base = side === 'r' ? -pw / 2 : side === 'l' ? pw / 2 : 0;
      if (v.length === 2 && (dir > 0 ? side === 'l' : side === 'r')) g.mode = 'pan';
      else if (dir > 0 ? v[v.length - 1] < count() - 1 : i > 0) {
        g.mode = 'flip';
        g.dir = dir;
        weigh(dir);
        fb.startUserTouch(g.p0);
      } else g.mode = 'none';
    }
    if (g.mode === 'pan') {
      flipBox.style.setProperty('--cam-ms', '0ms');
      flipBox.style.translate = Math.max(-pw / 2, Math.min(pw / 2, g.base + dx)) + 'px 0';
    } else if (g.mode === 'flip') {
      fb.userMove({ x: g.p0.x + dx * 1.6, y: local(e).y }, true);
    }
  });

  const lift = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const G = g;
    g = null;
    const dx = e.clientX - G.x;
    const fast = Math.abs(dx) / Math.max(1, performance.now() - G.t) > 0.45 && Math.abs(dx) > 30;
    if (!G.mode) {
      if (e.type === 'pointerup') rec.paso(e.clientX > innerWidth * 0.4 ? 1 : -1, true);
    } else if (G.mode === 'pan') {
      if (fast || Math.abs(dx) > pw * 0.22) side = dx < 0 ? 'r' : 'l';
      show(fb.getCurrentPageIndex(), 380);
    } else if (G.mode === 'flip') {
      /* En el movil el lomo queda en el borde de la pantalla: pasa la hoja
         un golpe rapido o llevarla mas de un cuarto, aunque el pliegue no
         haya llegado al lomo. */
      const c = fb.getFlipController().calc;
      if ((fast || Math.abs(dx) > pw * 0.25) && c && c.getPosition().x > 0) fb.userMove({ x: pw * (G.dir > 0 ? 0.85 : 1.15), y: local(e).y }, true);
      land(true);
      fb.userStop(local(e));
    }
  };
  flipBox.addEventListener('pointerup', lift);
  flipBox.addEventListener('pointercancel', lift);

  /* Al cambiar de tamaño se vuelve a encuadernar en la misma pagina:
     cruzar los 900px cambia de pliego a camara, y la altura cambia con
     la barra del navegador del movil. */
  let fbResize = 0;
  let medidaPendiente = false;
  /* Con el campo «Pág.» en la mano NO se reencuaderna: en el telefono, el teclado cambia el alto de la ventana y el libro
     saltaria debajo de lo que se escribe. Se apunta, y se hace al soltar el campo. `ms`: cuanto esperar (el asa, casi nada). */
  function reajustar(ms = 180) {
    if (!fb || s.panel.hidden) return;
    if (d.activeElement === campo) { medidaPendiente = true; return; }
    medidaPendiente = false;
    dropZoom();
    clearTimeout(fbResize);
    fbResize = setTimeout(() => {
      if (!fb) return;
      if (d.activeElement === campo) { medidaPendiente = true; return; }
      /* Con hojas girando (un viaje de varias, o una sola en el aire) no se desarma el libro: quedaria a medias hasta el reloj de
         seguridad. Se espera a que se pose y se vuelve a mirar. */
      if (rec.enViaje() || fb.getState() !== 'read') { reajustar(150); return; }
      const fit = flipSize(fbInfo.ratio);
      if (fit.cam === cam && Math.abs(fit.pw - pw) < 2) return;
      buildFlip(fbInfo.id, fb.getCurrentPageIndex()).catch(() => { /* se queda el que habia */ });
    }, ms);
  }
  addEventListener('resize', () => {
    if (!s.panel.hasAttribute('data-lector')) return;
    /* «Más» es del telefono: si la ventana crece, las herramientas ya estan a la vista (el foco va a una que se vea) */
    if (innerWidth >= 820) cerrarHoja();
    /* «¿Cuál marcar?» va pegado a «Marcar», que pudo moverse o esconderse: se cierra (el foco vuelve a «Marcar» si estaba dentro) */
    cerrarElige(elige.contains(d.activeElement));
    /* Lo que tenia el foco pudo quedar escondido por el cambio de ancho (la flecha del muelle del telefono): pasa a su gemelo */
    focoVisible();
    reajustar();
  });

  /* Cerrar el panel suelta el libro: sin eso seguiria escuchando el raton */
  new MutationObserver(() => { if (s.panel.hidden) cerrarMenuCompartir(); if (s.panel.hidden && (fb || booting)) closeFlip(); })
    .observe(s.panel, { attributes: true, attributeFilter: ['hidden'] });

  /* ---- La lupa -----------------------------------------------
     El navegador no agranda nada dentro del libro: ni pellizco ni doble
     toque (touch-action en base.css, y aqui lo que Safari no respeta).
     Para mirar un detalle esta este boton: las paginas que se ven se
     agrandan desde donde estan, primero con la imagen que ya habia y
     enseguida con la de 2400 px. Dentro, el dedo es de quien mira:
     arrastrar mueve, pellizcar (o la rueda) acerca y aleja. Se sale con
     el boton de abajo, con la lupa o con Escape. */
  const zoomBtn = s.panel.querySelector('[data-book-zoom]');
  let zoom = null;
  const ZOOM_OUT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/><path d="M8 10.5h5"/></svg>';

  /* Donde queda el lienzo: escala `k` y esquina en (x, y). Mientras se
     mira no se puede perder de vista: si cabe se centra, si no, sus
     bordes no pasan del borde de la pantalla. */
  function zoomSet(k, x, y, ms, free) {
    const Z = zoom;
    if (!free) {
      const fit = (p, size, view) => (size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, p)));
      x = fit(x, Z.w * k, innerWidth);
      y = fit(y, Z.h * k, innerHeight);
    }
    Z.k = k; Z.x = x; Z.y = y;
    Z.canvas.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.3, .7, .2, 1)' : 'none';
    Z.canvas.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + k + ')';
  }
  /* Acercar o alejar dejando quieto el punto (cx, cy) de la pantalla */
  function zoomAt(k, cx, cy, ms) {
    const Z = zoom;
    k = Math.max(1, Math.min(5, k));
    const u = (cx - Z.x) / Z.k, v = (cy - Z.y) / Z.k;
    zoomSet(k, cx - k * u, cy - k * v, ms);
  }

  function zoomIn() {
    if (!fb || zoom || fb.getState() !== 'read') return;
    clearTimeout(autoOpen);
    /* Ladeado, las paginas no se miden de frente: la lupa endereza el libro y mira enseguida (sin esperar la vuelta) */
    if (verLomo) { ponerLomo(false); s.panel.setAttribute('data-lomo-sin-giro', ''); void flipBox.offsetWidth; s.panel.removeAttribute('data-lomo-sin-giro'); }
    const all = flipBox.querySelectorAll('.flip__page');
    const pages = lastVis.map((i) => all[i]).filter(Boolean);
    if (!pages.length) return;
    const rects = pages.map((p) => p.getBoundingClientRect());
    const x0 = Math.min(...rects.map((r) => r.left));
    const y0 = Math.min(...rects.map((r) => r.top));
    const w = Math.max(...rects.map((r) => r.right)) - x0;
    const hh = rects[0].height;

    const layer = h('div', 'zoom');
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-label', tl('lupa'));
    const canvas = h('div', 'zoom__canvas');
    canvas.style.width = w + 'px';
    canvas.style.height = hh + 'px';
    pages.forEach((p, j) => {
      const was = p.querySelector('img');
      const im = h('img');
      im.src = was.currentSrc || was.src;
      im.alt = '';
      im.draggable = false;
      Object.assign(im.style, { left: rects[j].left - x0 + 'px', width: rects[j].width + 'px', height: hh + 'px' });
      const big = new Image();
      big.onload = () => { im.src = big.src; };
      big.src = (was.currentSrc || was.src).replace(/-(900|1600)\.jpg/, '-2400.jpg');
      canvas.appendChild(im);
    });
    const out = h('button', 'zoom__out');
    out.type = 'button';
    out.setAttribute('aria-label', tl('lupa'));
    out.setAttribute('aria-pressed', 'true');
    out.innerHTML = ZOOM_OUT_SVG;
    out.addEventListener('click', zoomOut);
    layer.append(canvas, out);
    s.panel.appendChild(layer);

    zoom = { layer, canvas, w, h: hh, k: 1, x: x0, y: y0, home: [x0, y0], ptrs: new Map(), last: null };
    zoomSet(1, x0, y0, 0, true);
    void layer.offsetWidth;
    layer.classList.add('is-on');
    zoomAt(cam ? 2.5 : 2, x0 + w / 2, y0 + hh / 2, 420);
    zoomBtn.setAttribute('aria-pressed', 'true');
    out.focus();

    /* Arrastrar con un dedo; pellizcar con dos (el punto medio de los
       dedos se queda bajo los dedos). */
    const pair = () => {
      const [a, b] = [...zoom.ptrs.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };
    layer.addEventListener('pointerdown', (e) => {
      if (!zoom || e.target.closest('button')) return;
      zoom.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { layer.setPointerCapture(e.pointerId); } catch (err) { /* nada */ }
      zoom.last = zoom.ptrs.size > 1 ? pair() : { x: e.clientX, y: e.clientY };
    });
    layer.addEventListener('pointermove', (e) => {
      if (!zoom || !zoom.ptrs.has(e.pointerId)) return;
      zoom.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const L = zoom.last;
      if (zoom.ptrs.size > 1) {
        const P = pair();
        if (L && L.d) {
          zoomAt(zoom.k * P.d / L.d, L.mx, L.my, 0);
          zoomSet(zoom.k, zoom.x + P.mx - L.mx, zoom.y + P.my - L.my, 0);
        }
        zoom.last = P;
      } else if (L && L.x != null) {
        zoomSet(zoom.k, zoom.x + e.clientX - L.x, zoom.y + e.clientY - L.y, 0);
        zoom.last = { x: e.clientX, y: e.clientY };
      }
    });
    const lift2 = (e) => {
      if (!zoom) return;
      zoom.ptrs.delete(e.pointerId);
      const rest = [...zoom.ptrs.values()][0];
      zoom.last = rest ? { x: rest.x, y: rest.y } : null;
    };
    layer.addEventListener('pointerup', lift2);
    layer.addEventListener('pointercancel', lift2);
    layer.addEventListener('wheel', (e) => {
      if (!zoom) return;
      e.preventDefault();
      zoomAt(zoom.k * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY, 0);
    }, { passive: false });
  }

  function zoomOut() {
    if (!zoom) return;
    const Z = zoom;
    zoomSet(1, Z.home[0], Z.home[1], 320, true);
    Z.layer.classList.remove('is-on');
    zoom = null;
    setTimeout(() => Z.layer.remove(), 340);
    zoomBtn.setAttribute('aria-pressed', 'false');
    /* En el telefono la lupa vive en «Más»: el foco vuelve a ese boton */
    (seVe(zoomBtn) ? zoomBtn : seVe(masBtn) ? masBtn : asa).focus({ preventScroll: true });
  }

  /* Sin animacion: al cerrar el libro o si cambia el tamaño */
  function dropZoom() {
    if (!zoom) return;
    zoom.layer.remove();
    zoom = null;
    zoomBtn.setAttribute('aria-pressed', 'false');
  }

  zoomBtn.addEventListener('click', () => (zoom ? zoomOut() : zoomIn()));

  /* Con la lupa abierta el teclado mueve la vista y no el libro: Escape
     cierra la lupa (no el libro), las flechas desplazan, + y - acercan. */
  addEventListener('keydown', (e) => {
    if (!zoom) return;
    const pan = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (e.key === 'Escape') zoomOut();
    else if (pan) zoomSet(zoom.k, zoom.x + pan[0], zoom.y + pan[1], 160);
    else if (e.key === '+' || e.key === '=') zoomAt(zoom.k * 1.3, innerWidth / 2, innerHeight / 2, 200);
    else if (e.key === '-') zoomAt(zoom.k / 1.3, innerWidth / 2, innerHeight / 2, 200);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  /* Lo que Safari hace aunque touch-action diga que no: pellizcar la
     pagina entera. Mientras el libro esta abierto, fuera de la lupa, dos
     dedos no agrandan nada. */
  d.addEventListener('gesturestart', (e) => { if (!s.panel.hidden) e.preventDefault(); });
  d.addEventListener('touchmove', (e) => {
    if (!s.panel.hidden && !zoom && e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  /* ---- EL LECTOR: la banda, el muelle, el asa y «Más» ----------
     Todo esto es solo de los libros en PDF. El panel lleva `data-lector` mientras hay uno abierto (base.css pinta la banda
     y el muelle con eso); el libro escrito no lo lleva y se queda con su fila de siempre. */

  /* Los rotulos, en el idioma del LIBRO. Se ponen al abrir (y al cambiar de edicion). */
  function rotular(enVista) {
    const pon = (nodo, texto, conTitulo = true) => { if (!nodo) return; nodo.setAttribute('aria-label', texto); if (conTitulo) nodo.title = texto; };
    [banda, ruta, hojaMas, hojaIndice, ...lados].forEach((x) => x.setAttribute('lang', lectorLang));
    pon(sitioLink, tl(enVista ? 'sitioNueva' : 'sitio'));
    pon(lz('[data-lector-ajustes]'), tl('ajustes'), false);
    pon(temaBtn, tl('tema'));
    if (infoBtn) pon(infoBtn, tl('info'));
    pon(cerrarBtn, tl('cerrar'));
    prevBtns.filter((b) => !b.classList.contains('book__arrow')).forEach((b) => { b.setAttribute('aria-label', tl('atras')); b.title = tl('atrasAyuda'); });
    nextBtns.filter((b) => !b.classList.contains('book__arrow')).forEach((b) => { b.setAttribute('aria-label', tl('adel')); b.title = tl('adelAyuda'); });
    backBtn.title = tl('volverAyuda');
    lz('[data-lector-cont-texto]').textContent = tl('contenido');
    contBtn.setAttribute('aria-label', tl('contenido'));
    contBtn.title = tl('contenidoAyuda');
    lz('[data-lector-barra-rotulo]').textContent = tl('barra');
    pon(lz('[data-lector-lejos]'), tl('barra'), false);
    pon(lz('[data-lector-herr]'), tl('mas'), false);
    lz('[data-lector-campo-rotulo]').textContent = tl('pag');
    lz('[data-lector-campo-de]').textContent = '';
    campo.setAttribute('aria-label', tl('irA'));
    pon(masBtn, tl('mas'));
    lz('#lector-mas-t').textContent = tl('mas');
    pon(lz('[data-lector-hoja-cierra]'), tl('cerrarHoja'));
    pon(zoomBtn, tl('lupa'));
    pon(lomoBtn, tl('lomo'));
    soundBtns.filter((b) => !b.classList.contains('book__arrow')).forEach((b) => pon(b, tl('sonido')));
    copiarMuelle.setAttribute('aria-label', tl('compartir'));
    copiarMuelle.title = tl('compartirAyuda');
    pon(asa, tl(solo ? 'mostrar' : 'esconder'));
    /* «Marcar» se rotula en pintarMarcar: su nombre depende de cuantas paginas se ven */
    pon(elige, tl('elegirMarca'), false);
    /* «Índice» lleva su nombre escrito; el titulo dice lo que trae */
    lz('[data-lector-indice-texto]').textContent = tl('indice');
    indiceBtn.setAttribute('aria-label', tl('indice'));
    indiceBtn.title = tl('indiceAyuda');
    lz('#lector-indice-t').textContent = tl('indice');
    pon(lz('[data-lector-indice-cierra]'), tl('cerrarHoja'));
    pon(lz('[data-lector-cielo-cierra]'), tl('cerrarHoja'));     // la × del cielo del filtro
    pestanas.forEach((b) => { b.textContent = tl(b.dataset.pestana); });
    tabpanel.setAttribute('aria-label', tl('indice'));
    campoBusca.placeholder = tl('buscarCampo');
    campoBusca.setAttribute('aria-label', tl('buscarCampo'));
  }

  /* EL IDIOMA DEL LIBRO. La bandera del que esta puesto; si el libro tiene otra edicion (el mismo libro en el otro idioma),
     la bandera es un boton que la ofrece con su nombre en su propio idioma. Si no, es solo una bandera con su nombre. */
  function pintarIdioma() {
    const bandera = META[lectorLang].flag;
    s.panel.querySelectorAll('[data-lector-bandera]').forEach((img) => { img.src = bandera; });
    idiomaLista.hidden = true;
    idiomaBtn.setAttribute('aria-expanded', 'false');
    idiomaBtn.hidden = !otroIdioma;
    idiomaFija.hidden = !!otroIdioma;
    if (otroIdioma) {
      idiomaBtn.setAttribute('aria-label', tl('idioma'));
      idiomaBtn.title = tl('idioma');
      lz('[data-lector-idioma-titulo]').textContent = tl('idiomaEn');
      idiomaOp.querySelector('img').src = META[otroIdioma].flag;
      idiomaOp.querySelector('span').textContent = META[otroIdioma].name;
      idiomaOp.setAttribute('lang', otroIdioma);
    } else {
      idiomaFija.setAttribute('aria-label', tl('idiomaSolo'));
      idiomaFija.title = tl('idiomaSolo');
    }
  }
  const listaIdioma = (ver, foco) => {
    if (idiomaLista.hidden === !ver) return;
    idiomaLista.hidden = !ver;
    idiomaBtn.setAttribute('aria-expanded', String(ver));
    if (ver) idiomaOp.focus({ preventScroll: true });
    else if (foco) idiomaBtn.focus({ preventScroll: true });
  };
  idiomaBtn.addEventListener('click', (e) => { e.stopPropagation(); listaIdioma(idiomaLista.hidden); });
  d.addEventListener('click', (e) => { if (!idiomaLista.hidden && !e.target.closest('[data-lector-idioma]')) listaIdioma(false); });
  /* La otra edicion: el mismo libro, en el otro idioma, desde la tapa (la numeracion puede no ser la misma) */
  idiomaOp.addEventListener('click', () => {
    const id = abiertoId, otro = otroIdioma;
    listaIdioma(false);
    /* Un libro privado no tiene otra edicion (y no se busca una con su id) */
    if (!id || !otro || privado.has(id)) return;
    const f = ficha(id, otro);
    if (!f || !f.v.pdf) return;
    ponerTitulo(f);
    openFlip(id, f, null, true);
    (seVe(idiomaBtn) ? idiomaBtn : cerrarBtn).focus({ preventScroll: true });
  });

  /* EL TEMA: el mismo del sitio (initTema lo guarda y lo aplica). Tocarlo es lo mismo que tocar el interruptor del sitio: una
     eleccion clara u oscura. En una pagina sin su selector (/vista/) se hace aqui con las MISMAS reglas (TEMA_MODOS, temaValido):
     solo se escribe un valor que el sitio acepta, y solo cuando se toca; abrir el libro no cambia nada de lo guardado (ni
     «Automático» ni «Según el sol»). Apretado = claro. */
  const html = d.documentElement;
  const oscuroDelAparato = matchMedia('(prefers-color-scheme: dark)');
  const temaClaro = () => { const a = html.getAttribute('data-tema'); return a ? a === 'claro' : !oscuroDelAparato.matches; };
  const pintarTema = () => temaBtn.setAttribute('aria-pressed', String(temaClaro()));
  temaBtn.addEventListener('click', () => {
    const modo = temaValido(temaClaro() ? 'oscuro' : 'claro');
    if (temaSitio) temaSitio.elegir(modo);
    else if (modo === 'claro' || modo === 'oscuro') {
      try { localStorage.setItem(TEMA_CLAVE, modo); } catch (err) { /* sin almacenamiento: vale para esta pagina */ }
      html.setAttribute('data-tema', modo);
    }
    pintarTema();
  });
  new MutationObserver(pintarTema).observe(html, { attributes: true, attributeFilter: ['data-tema'] });
  oscuroDelAparato.addEventListener('change', pintarTema);
  pintarTema();

  /* EL ASA: esconde la banda y el muelle para ver solo el libro (queda una pastilla con el folio), y los devuelve. El libro se
     vuelve a medir: crece con lo que se le deja. */
  /* El asa dice lo que HARA («Esconder los botones» / «Mostrar los botones»): su nombre cambia y no lleva aria-pressed (las
     dos cosas a la vez se anunciaban dos veces). */
  function ponerSolo(si) {
    solo = !!si;
    const dentro = d.activeElement;
    s.panel.toggleAttribute('data-solo', solo);
    cerrarElige();
    const r = tl(solo ? 'mostrar' : 'esconder');
    asa.setAttribute('aria-label', r);
    asa.title = r;
    listaIdioma(false);
    /* Lo que tenia el foco se escondio: el foco pasa al asa, que es lo que queda */
    if (solo && dentro && dentro !== asa && s.panel.contains(dentro) && !seVe(dentro)) asa.focus({ preventScroll: true });
    reajustar(30);
  }
  asa.addEventListener('click', () => ponerSolo(!solo));

  /* «VER EL LOMO»: ladea el libro (o lo endereza). Ladeado, la esquina no se levanta y el libro no se toca; la lupa lo endereza
     antes de mirar (mide las paginas de frente). */
  function ponerLomo(si) {
    verLomo = !!si && !!fb && !lomoBtn.hidden;
    if (verLomo) s.panel.dataset.lomo = 'si'; else s.panel.removeAttribute('data-lomo');
    lomoBtn.setAttribute('aria-pressed', String(verLomo));
    if (fb) { try { fb.getSettings().showPageCorners = !verLomo && !cam && !quiet.matches; } catch (err) { /* sin ajuste */ } }
  }
  lomoBtn.addEventListener('click', () => ponerLomo(!verLomo));

  /* Un cambio de ancho puede esconder lo que tiene el foco (la flecha del muelle del telefono, «Más»): el foco pasa a su gemelo
     que si se ve (la flecha del lado, la primera herramienta) o, si no hay, al asa o a la ×. Nunca se queda en el vacio. */
  function focoVisible() {
    const a = d.activeElement;
    if (!a || !s.panel.contains(a) || seVe(a)) return;
    const libre = (b) => b && b !== a && seVe(b) && !b.disabled;
    const gemelo = prevBtns.includes(a) ? prevBtns.find(libre)
      : nextBtns.includes(a) ? nextBtns.find(libre)
      : a === masBtn ? [marcarBtn, zoomBtn, lomoBtn, ...soundBtns, copiarMuelle].find(libre)
      : a === marcarBtn || a === indiceBtn ? masBtn : null;
    const donde = gemelo || [asa, cerrarBtn].find(libre);
    if (donde) donde.focus({ preventScroll: true });
  }

  /* EL CAMPO «PÁG.»: se escribe el numero impreso. Enter salta (y «Volver» lo recuerda), Escape lo deja como estaba, y al
     salir del campo vuelve a decir donde esta el libro. */
  campo.addEventListener('focus', () => campo.select());
  campo.addEventListener('blur', () => {
    if (fb) ponerCampo(rotuloDe(lastVis));
    campoCaja.classList.remove('is-mal');
    if (medidaPendiente) reajustar();
  });
  let malTimer = 0;
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      /* Solo suelta el campo: no cierra el libro */
      e.preventDefault();
      e.stopPropagation();
      campo.blur();
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!fb || booting) return;
    const r = leerPagina(campo.value, num, count());
    if (r.error) {
      campoCaja.classList.remove('is-mal');
      void campoCaja.offsetWidth;
      campoCaja.classList.add('is-mal');
      clearTimeout(malTimer);
      malTimer = setTimeout(() => campoCaja.classList.remove('is-mal'), 900);
      decir(tl('numero').replace('{a}', num.primero == null ? 1 : num.primero).replace('{n}', num.total));
      campo.select();
      return;
    }
    if (r.ajustado) decir(tl(r.ajustado === 'alto' ? 'llega' : 'empieza').replace('{n}', r.ajustado === 'alto' ? num.ultimo : num.primero));
    /* Con el dedo, soltar el campo cierra el teclado del telefono. Con teclado, el foco no se pierde en la pagina: pasa a la
       barra, que es lo de al lado y sigue moviendo el libro (y Tab sigue donde estaba). */
    if (dedo.matches || bar.disabled || !seVe(bar)) campo.blur();
    else bar.focus({ preventScroll: true });
    goTo(r.indice);
  });

  /* «MÁS» (telefono): las herramientas con su nombre, en una hoja que sube dentro del lector. Mientras esta abierta, lo
     demas del lector queda inerte (el resto de la pagina ya lo estaba). */
  /* Lo que queda inerte detras de «Más»: el lector entero (banda, libro, muelle, lados), el velo y el «Copiar enlace» viejo */
  const detras = () => [banda, marco, ruta, ...lados, lz('.book-panel__scrim'), copiarBtn].filter(Boolean);
  /* Las filas se vuelven a escribir (el sonido cambia, «Copiar» pasa a «Copiado» y vuelve): el foco se queda en la misma fila */
  function pintarMas() {
    const filasAntes = [...masLista.querySelectorAll('button')];
    const enFila = filasAntes.indexOf(d.activeElement);
    pintarFilasMas();
    if (enFila >= 0) {
      const b = masLista.querySelectorAll('button')[enFila];
      if (b) b.focus({ preventScroll: true });
    }
  }
  function pintarFilasMas() {
    const fila = (icono, texto, fn, estado) => {
      const li = d.createElement('li');
      const b = d.createElement('button');
      b.type = 'button';
      if (estado != null) b.setAttribute('aria-pressed', String(estado));
      if (icono) { const svg = icono.cloneNode(true); svg.removeAttribute('class'); b.appendChild(svg); }
      b.appendChild(h('span', '', texto));
      if (estado != null) b.appendChild(h('em', '', tl(estado ? 'si' : 'no')));
      b.addEventListener('click', fn);
      li.appendChild(b);
      return li;
    };
    const son = soundBtns.find((b) => !b.classList.contains('book__arrow'));
    const filas = [];
    /* Marcar (dice lo que hara: marcar esta pagina o quitar su marca) y la lista, con cuantas hay */
    if (marcas) {
      const puesta = lastVis.some((x) => marcas.tiene(x));
      const fm = fila(marcarBtn.querySelector('svg'), tl(puesta ? 'desmarcar' : 'marcarPagina'), () => { alternarMarca(); pintarMas(); });
      fm.firstChild.toggleAttribute('data-marcada', puesta);
      filas.push(fm);
    }
    /* «Índice» abre en la pestaña de antes; «Marcadores» lo abre directo en la suya, con cuantas hay */
    const fi = fila(indiceBtn.querySelector('svg'), tl('indice'), () => { const a = hojaVuelve; cerrarHoja(true); abrirIndice(null, a || masBtn); });
    fi.firstChild.setAttribute('aria-haspopup', 'dialog');
    filas.push(fi);
    if (marcas) {
      const cuantas = marcas.lista().length;
      const dibujo = d.getElementById('lector-icono-marcas');
      const fl = fila(dibujo && dibujo.content.querySelector('svg'), tl('marcadores'), () => { const a = hojaVuelve; cerrarHoja(true); abrirIndice('marcadores', a || masBtn); });
      if (cuantas) fl.firstChild.appendChild(h('em', '', String(cuantas)));
      fl.firstChild.setAttribute('aria-haspopup', 'dialog');
      filas.push(fl);
    }
    filas.push(fila(zoomBtn.querySelector('svg'), tl('lupa'), () => { cerrarHoja(true); zoomIn(); }));
    /* «Ver el lomo» (solo tapa dura): la hoja se cierra para que se vea el libro ladearse; el foco vuelve a «Más» */
    if (!lomoBtn.hidden) filas.push(fila(lomoBtn.querySelector('svg'), tl('lomo'), () => { cerrarHoja(); ponerLomo(!verLomo); }, verLomo));
    filas.push(fila(son && son.querySelector('svg'), tl('sonido'), () => { cambiarSonido(); pintarMas(); }, soundOn));
    if (!pausaEfectosBtn.hidden) filas.push(fila(pausaEfectosBtn.querySelector('svg'), tl('efPausa'), () => { alternarPausaEfectos(); pintarMas(); }, flipBox.hasAttribute('data-eb-pausa')));
    if (!copiarMuelle.hidden) {
      const dibujo = copiarMuelle.querySelector(copiado ? '.lector__compartir-hecho svg' : '.lector__compartir-sin');
      /* `desde`: la fila, para que el metodo viejo de copiar (una caja de texto) le devuelva el foco a ella */
      filas.push(fila(dibujo, tl(copiado ? 'enlaceCopiado' : 'compartir'), (e) => compartir(e.currentTarget, true)));
    }
    masLista.replaceChildren(...filas);
  }
  function abrirHoja() {
    if (hojaMas.classList.contains('is-abierta') || !fb) return;
    hojaVuelve = d.activeElement;
    listaIdioma(false);
    pintarMas();
    hojaMas.classList.add('is-abierta');
    hojaFondo.classList.add('is-abierta');
    masBtn.setAttribute('aria-expanded', 'true');
    detras().forEach((x) => { x.inert = true; });
    lz('[data-lector-hoja-cierra]').focus({ preventScroll: true });
  }
  function cerrarHoja(sinFoco) {
    if (!hojaMas.classList.contains('is-abierta')) return;
    hojaMas.classList.remove('is-abierta');
    hojaFondo.classList.remove('is-abierta');
    masBtn.setAttribute('aria-expanded', 'false');
    detras().forEach((x) => { x.inert = false; });
    const a = hojaVuelve;
    hojaVuelve = null;
    if (sinFoco) return;
    /* Al boton que la abrio; si ya no se ve (la ventana crecio de 820 px), a la primera herramienta, que ahora esta a la vista */
    const donde = [a, masBtn, zoomBtn, ...soundBtns, asa, cerrarBtn].find((b) => b && b.isConnected && seVe(b) && !b.disabled);
    if (donde) donde.focus({ preventScroll: true });
  }
  masBtn.addEventListener('click', abrirHoja);
  hojaFondo.addEventListener('click', () => { cerrarHoja(); cerrarIndice(); if (hojaNota) hojaNota.cerrar(); if (hojaInfo) hojaInfo.cerrar(); });
  lz('[data-lector-hoja-cierra]').addEventListener('click', () => cerrarHoja());

  /* ESCAPE, POR ORDEN: primero lo que este abierto encima (la lista del idioma, «Más»); luego, si los botones estan
     escondidos, vuelven; luego la lupa (que tiene su propio oido, arriba); y solo al final se cierra el libro (sheet()).
     Va en la captura para llegar antes que quien cierra el libro. */
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !s.panel.hasAttribute('data-lector') || openSheets[openSheets.length - 1] !== s.panel) return;
    if (!idiomaLista.hidden) listaIdioma(false, true);
    else if (eligeAbierto()) cerrarElige(true);
    else if (notaAbierta()) hojaNota.cerrar();
    else if (infoAbierta()) hojaInfo.cerrar();
    else if (cieloAbierto()) cerrarCielo();
    else if (indiceAbierto()) {
      /* En el campo de buscar, el primer Escape borra lo escrito; el siguiente cierra el indice */
      if (d.activeElement === campoBusca && campoBusca.value) { campoBusca.value = ''; pintarBusqueda(); }
      else cerrarIndice();
    }
    else if (hojaMas.classList.contains('is-abierta')) cerrarHoja();
    else if (zoom) return;
    else if (verLomo) ponerLomo(false);
    else if (solo) ponerSolo(false);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  /* LA FIRMA DE LA MARCA, de 820 px para arriba. No va escrita dos veces en cada pagina (son 14 KB): se copia la de la
     cabecera la primera vez que se abre un libro. La copia lleva sus ids (mascaras, recortes) renombrados, y sus `url(#…)`
     apuntan a los nuevos: dos ids iguales en una pagina no valen. Donde no hay cabecera (/vista/), la marca es el pez. */
  function ponerFirma() {
    const hueco = lz('[data-lector-firma]');
    if (!hueco || hueco.firstElementChild) return;
    const original = d.querySelector('.site-header .brand__lockup');
    sitioLink.toggleAttribute('data-sin-firma', !original);
    if (!original) return;
    const copia = original.cloneNode(true);
    const nuevos = new Map();
    copia.querySelectorAll('[id]').forEach((x) => { const id = x.id + '-lector'; nuevos.set(x.id, id); x.id = id; });
    const cambiar = (v) => v.replace(/url\(#([^)]+)\)/g, (m, id) => (nuevos.has(id) ? 'url(#' + nuevos.get(id) + ')' : m));
    [copia, ...copia.querySelectorAll('*')].forEach((x) => {
      for (const at of [...x.attributes]) {
        if (at.value.includes('url(#')) x.setAttribute(at.name, cambiar(at.value));
        else if ((at.name === 'href' || at.name === 'xlink:href') && at.value.startsWith('#') && nuevos.has(at.value.slice(1))) x.setAttribute(at.name, '#' + nuevos.get(at.value.slice(1)));
      }
    });
    /* Sin la clase de la cabecera (pinta la firma en hueso fijo): aqui toma el color de la pastilla, tambien sobre el papel */
    copia.removeAttribute('class');
    copia.setAttribute('aria-hidden', 'true');
    copia.setAttribute('focusable', 'false');
    hueco.appendChild(copia);
  }

  /* Entra un libro en PDF: el panel pasa a ser el lector, en el idioma del libro */
  function entrarAlLector(id, f) {
    ponerFirma();
    const esPrivado = privado.has(id);
    /* El privado trae su idioma de la edicion (vista.js); si no lo trae, f.v.lang es el de la pagina */
    lectorLang = idiomaDelLector(f.v.cual === 'all' ? null : f.v.lang, lang);
    const hechos = !esPrivado && Object.prototype.hasOwnProperty.call(BOOKS, id) ? BOOKS[id] : null;
    otroIdioma = f.libro ? otraEdicion(f.v.cual, hechos, f.libro.glosario ? null : f.libro.idiomas) : null;
    s.panel.setAttribute('data-lector', '');
    /* Cada libro empieza con los botones a la vista (el asa no se arrastra de un libro al siguiente) */
    solo = false;
    s.panel.removeAttribute('data-solo');
    /* Salir de un libro privado lo pierde (el secreto ya no esta en la direccion): el sitio se abre en otra pestaña, sin decirle
       al sitio de donde se viene */
    if (esPrivado) { sitioLink.target = '_blank'; sitioLink.rel = 'noopener noreferrer'; }
    else { sitioLink.removeAttribute('target'); sitioLink.removeAttribute('rel'); }
    rotular(esPrivado);
    pintarIdioma();
    pintarTema();
    ponerCampo('');
    asaFolio.textContent = '';
    /* El indice empieza de cero con cada libro (sus palabras, su busqueda) */
    libroN++;
    indiceBtn.hidden = false;
    pestana = 'palabras';
    campoBusca.value = '';
    hojasLibro = [];
    datosIndice = null;
    filtroCitas = SIN_FILTRO;
    notasDelLibro = null;
    pintarPestanasQueHay();
    /* El muelle ya ocupa su sitio (carga.css lo deja sin verse mientras el libro llega): asi se puede medir */
    ruta.hidden = false;
  }
  function salirDelLector() {
    if (!s.panel.hasAttribute('data-lector')) return;
    libroN++;
    cerrarHoja(true);
    cerrarIndice(true);
    if (hojaNota) hojaNota.cerrar(true);
    if (hojaInfo) hojaInfo.cerrar(true);
    listaIdioma(false);
    cerrarElige();
    clearTimeout(fbResize);
    medidaPendiente = false;
    s.panel.removeAttribute('data-lector');
    s.panel.removeAttribute('data-solo');
    if (aviso) { clearTimeout(avisoTimer); aviso.removeAttribute('data-visible'); aviso.textContent = ''; }
    /* «Copiado» (el del gemelo y la pastilla) no se queda contando con el lector cerrado */
    pulsador.limpiar();
    clearTimeout(copiadoTimer);
    copiarEstado.textContent = '';
    cerrarBtn.setAttribute('aria-label', t('a11y.termClose'));
    cerrarBtn.removeAttribute('title');
    /* El idioma del libro se va con el: el libro escrito que se abra despues habla el de la pagina, como antes */
    [banda, ruta, hojaMas, hojaIndice, ...lados].forEach((x) => x.removeAttribute('lang'));
    otroIdioma = null;
  }

  /* EL LOMO de un libro: el privado trae el suyo (vista.js, ya limpio: color, letra, texto, grueso, imagen); uno de Recursos se
     pinta como en su estante (scripts/biblioteca.js): el color de su tono o el del carton de su PDF, con su letra legible. Sin
     imagen en Recursos: eso pide la base (SQL 017). */
  function colorDelLomo(id, pdf) {
    if (privado.has(id)) return { lomo: pdf.lomo || null, lomoColor: '', lomoTinta: '' };
    const libro = LIBRO.get(id);
    const tono = libro && libro.tono && Object.prototype.hasOwnProperty.call(TONOS, libro.tono) ? TONOS[libro.tono] : '';
    const carton = Array.isArray(pdf.board) ? pdf.board[0] : '';
    if (!tono && !carton) return { lomo: null, lomoColor: '', lomoTinta: '' };
    const c = colorLomo(tono || carton);
    return { lomo: null, lomoColor: c.fondo, lomoTinta: c.tinta };
  }

  /* Abre el libro en PDF con su carga: el libro se arma en su sitio pero
     no se ve hasta estar entero (ver «La carga», arriba). La caja ya tiene
     el tamaño que tendra, para que la carga quede centrada justo encima y,
     al llegar, el cambio no mueva nada. */
  function openFlip(id, f, tapped, silent) {
    if (soundOn) audio();              // que la grabacion ya este cargada al primer giro
    closeFlip();                       // un libro anterior, o una carga a medias, fuera
    const pdf = f.v.pdf;
    cur = { id, f };
    /* `titulo` y `blando` son de la ficha; lo demas, de tools/books.py. Si el
       libro esta en otro idioma que la pagina, la caja entera lo declara
       (`lang`), para que un lector de pantalla no lea un libro en ingles con
       la voz del español. */
    fbInfo = { id, ...pdf, base: import.meta.env.BASE_URL + 'books/' + id + '/' + f.v.cual + '/',
               titulo: f.titulo, blando: f.blando, ...colorDelLomo(id, pdf) };
    if (f.v.lang !== lang) flipBox.setAttribute('lang', f.v.lang); else flipBox.removeAttribute('lang');
    el('book').hidden = true;
    flipBox.hidden = false;
    /* Los marcadores de ESTE libro: de Recursos, por su id y la edicion que se lee; el privado trae su clave (una huella del
       enlace, hecha en vista.js). Sin almacen o sin clave, no hay «Marcar». */
    const claveMarcas = privado.has(id) ? pdf.marcas : claveRecursos(id, f.v.cual);
    marcas = claveValida(claveMarcas) && almacen() ? crearMarcadores(almacen(), claveMarcas, pdf.pages) : null;
    /* La banda y el muelle se ponen ANTES de medir: el libro ocupa lo que le dejan */
    entrarAlLector(id, f);
    pintarMarcar();
    const fit = flipSize(pdf.ratio);
    flipBox.style.width = fit.pw * 2 + 'px';
    flipBox.style.height = fit.ph + 'px';
    flipBox.style.marginInline = fit.cam ? -fit.pw / 2 + 'px' : '';
    zoomBtn.hidden = false;
    folio.textContent = '';
    flechas(true, true);
    side = 'r';
    booting = true;
    ldBegin(id, pdf.pages);
    const building = buildFlip(id, 0, true);
    const gen = fbGen;                 // buildFlip la acaba de subir: es la de esta apertura
    building.then(async (book) => {
      if (!book || gen !== fbGen) return;
      const arrived = await reveal(book, gen);
      if (!arrived) return;
      booting = false;
      /* El golpe del libro suena cuando el libro SE VE. Si llego antes de
         que se viera la carga, cae con el carton de book-throw, como el de
         texto (`tapped`: el toque que lo abrio). Si la carga llego a verse
         —o es un reintento, que no vuelve a lanzar el libro, o no hay
         movimiento—, suena al llegar, bajito. Si la carga fallo, nunca
         llega un libro y no suena nada. Abierto sin toque (`silent`: la
         direccion, atras), no se golpea la mesa. */
      /* Cerrando el panel hay 420 ms en que este libro aun esta «vivo»
         pero ya se esta yendo: ahi tampoco. */
      if (!silent && openSheets.includes(s.panel)) {
        if (arrived === 'enseguida' && tapped != null && !quiet.matches) slam(tapped);
        else slam(null, true);
      }
      /* Como el de HTML: se ve la tapa y al momento se abre solo */
      const abrirSolo = () => { if (quiet.matches) return; autoOpen = setTimeout(() => { if (fb === book && fb.getCurrentPageIndex() === 0) step(1); }, 1500); };
      /* «Abrir en…» (el enlace trae una pagina): la tapa se ve un momento y el libro viaja hasta alli. Se usa UNA vez: cerrar y
         volver a abrir el libro en la misma visita no vuelve a viajar. Si no hay esa pagina, se dice y se abre como siempre. */
      if (destinoPendiente) { const dd = destinoPendiente; destinoPendiente = null; irAlDestino(book, dd, false, abrirSolo); return; }
      abrirSolo();
    }).catch(() => {
      if (gen === fbGen) ldFail();     // si ya no es esta apertura, no hay nadie a quien avisar
    });
  }

  /* «ABRIR EN…» (lector/destino.js): el enlace dice en que pagina abrir. La tapa se ve un segundo (el libro ya llego: la tapa
     y el primer pliego estan dibujados) y el libro viaja hasta alli con las hojas que giran rapido (el mismo viaje del
     contenido, recorrido.js); con movimiento reducido, salta. La tapa queda en «Volver». Tocar el libro (o una tecla) antes de
     que empiece lo cancela: se queda donde la persona quiso. Al llegar se dice donde («Abierto en la pág. 12»); un numero que
     se sale del libro va a la ultima (o primera) con numero y se dice. `ya`: el libro ya estaba abierto (sin la espera). */
  let destinoPendiente = null;
  let destinoEnCurso = null;  // el que espera en la tapa (se cancela con un toque, o al cerrar el libro)
  /* `normal`: lo que hace el libro si no hay a donde ir (la tapa y, a su rato, se abre solo). El paso a paso es puro
     (lector/destino.js → abrirEnDestino, probado con un reloj de mentira): aqui solo se le dan el reloj, el viaje y los avisos. */
  function irAlDestino(book, dd, ya, normal = () => {}) {
    const hojas = cur && cur.f && cur.f.v.pdf && Array.isArray(cur.f.v.pdf.textos) ? cur.f.v.pdf.textos : [];
    const r = indiceDeDestino(dd, { num, n: count(), hojas });
    if (destinoEnCurso) destinoEnCurso.cancelar();
    const soltar = () => { s.panel.removeEventListener('pointerdown', cancelar, true); s.panel.removeEventListener('keydown', cancelar, true); destinoEnCurso = null; };
    function cancelar() { if (destinoEnCurso) destinoEnCurso.cancelar(); soltar(); }
    const avisar = (aviso, x) => {
      if (fb !== book) return;
      if (aviso === 'noEncontrada') decir(tl('noEncontrada'), 3600);
      else if (aviso === 'alto' || aviso === 'bajo') decir(tl(aviso === 'alto' ? 'llega' : 'empieza').replace('{n}', aviso === 'alto' ? num.ultimo : num.primero), 3200);
      else if (aviso === 'abierto') decir(tl('abiertoEn').replace('{n}', () => decirHoja(nombreDeHoja(x.indice, num.folioDe(x.indice), count()), tl, 'frase')), 3200);
    };
    /* El viaje (recorrido.js); el aviso, cuando el libro se posa (o a lo sumo en 15 s) */
    const viajar = (indice, alLlegar) => {
      soltar();
      if (fb !== book) return;
      clearTimeout(autoOpen);
      if (indice !== fb.getCurrentPageIndex()) goTo(indice);
      const t0 = performance.now();
      const mirar = () => { if (fb !== book) return; if (rec.enViaje() && performance.now() - t0 < 15000) setTimeout(mirar, 120); else alLlegar(); };
      setTimeout(mirar, 120);
    };
    /* Cuanto se ve la portada: el del libro privado (la edicion lo trae, vista.js) o, en Recursos, el valor del sitio (lector/apertura.js) */
    const ms = tapaMsDe(cur && cur.f && cur.f.v.pdf ? cur.f.v.pdf.apertura : null);
    destinoEnCurso = abrirEnDestino(r, { ya, ms, esperar: (ms, fn) => setTimeout(fn, ms), quitar: (id) => clearTimeout(id), viajar, avisar, normal });
    if (destinoEnCurso.plan.accion === 'esperar') {
      clearTimeout(autoOpen);
      s.panel.addEventListener('pointerdown', cancelar, true);
      s.panel.addEventListener('keydown', cancelar, true);
    } else destinoEnCurso = null;
  }

  /* El libro escrito (el de HTML): lo que se abre cuando no hay PDF y,
     desde la carga, lo que se ofrece si el PDF no llega. */
  function readText(id, fresh) {
    closeFlip();
    book.dataset.tipo = blandoDe(LIBRO.get(id)) ? 'blando' : 'duro';
    pages = makePages(id);
    layout(0);
    if (fresh) s.open();
    measure();
    if (quiet.matches) { set(1, true); return; }
    autoOpen = setTimeout(() => { if (k === 0 && openSheets.includes(s.panel)) set(1); }, 900);
  }
  ld.now.addEventListener('click', () => { if (ld.skip) ld.skip(); });
  /* Si lo que no llego fue la libreria, el navegador se acuerda del fallo y
     un `import()` nuevo falla igual (y si fue un despliegue nuevo mientras
     la pagina estaba abierta, el archivo ya ni existe con ese nombre): lo
     que lo arregla es recargar. Se deja anotado que libro era, y al volver
     se abre solo (initGlossary). */
  ld.retry.addEventListener('click', () => {
    if (!cur) return;
    if (libDead) {
      try { sessionStorage.setItem(REOPEN, cur.id); } catch (err) { /* sin almacenamiento: se recarga igual */ }
      location.reload();
      return;
    }
    openFlip(cur.id, cur.f);
  });
  ld.text.addEventListener('click', () => { if (cur && cur.f.v.texto) readText(cur.id, false); });

  /* Mientras el PDF llega no hay libro al que pasar hojas (ni el escrito, que esta oculto) */
  const next = () => (fb ? rec.paso(1, true) : booting ? null : set(k + 1));
  const prev = () => (fb ? rec.paso(-1, true) : booting ? null : set(k - 1));

  /* ---- Arrastrar la esquina ---- */
  const pageWidth = () => block.getBoundingClientRect().width / (spread ? 2 : 1);

  block.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, a')) return;
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, dir: 0, p: 0 };
  });

  block.addEventListener('pointermove', (e) => {
    if (!drag) { peek(e); return; }
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.dir) {
      /* Hasta que el gesto no es claramente de lado, es scroll del texto */
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) {
        if (Math.abs(dy) > 12) drag = null;
        return;
      }
      drag.dir = dx < 0 ? 1 : -1;
      const i = drag.dir > 0 ? k : k - 1;
      if (i < 0 || (drag.dir > 0 && k >= maxK())) { drag = null; return; }
      clearTimeout(timer);
      clearTimeout(autoOpen);
      settle();
      drag.leaf = leaves[i];
      drag.leaf.classList.remove('is-peek');
      drag.leaf.classList.add('is-dragging');
      drag.leaf.style.zIndex = String(4 * leaves.length);
      try { block.setPointerCapture(e.pointerId); } catch (err) { /* ya soltado */ }
    }
    drag.p = Math.max(0, Math.min(1, (-dx * drag.dir) / pageWidth()));
    drag.leaf.style.setProperty('--a', String(drag.dir > 0 ? -180 * drag.p : -180 * (1 - drag.p)));
  });

  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const g = drag;
    drag = null;
    if (!g.dir) return;                   // fue un toque: lo resuelve el click
    suppress = true;
    setTimeout(() => { suppress = false; }, 350);
    const speed = ((g.x - e.clientX) * g.dir) / Math.max(1, performance.now() - g.t);
    const go = g.p > 0.4 || (speed > 0.45 && g.p > 0.05);
    /* Lo que le falta por girar tarda lo que le falta, no una vuelta entera */
    const rest = go ? 1 - g.p : g.p;
    g.leaf.style.transitionDuration = Math.max(220, rest * TURN) + 'ms';
    g.leaf.classList.remove('is-dragging');
    g.leaf.style.removeProperty('--a');
    if (go) {
      set(k + g.dir);
    } else {
      clearTimeout(timer);
      timer = setTimeout(settle, Math.max(220, rest * TURN));
    }
  };
  block.addEventListener('pointerup', release);
  block.addEventListener('pointercancel', release);

  /* Con raton, acercarse al borde levanta un poco la esquina: dice que
     ahi se pasa la hoja sin tener que explicarlo. */
  function peek(e) {
    if (e.pointerType !== 'mouse' || quiet.matches) return;
    const r = block.getBoundingClientRect();
    const x = e.clientX - r.left;
    const edge = Math.min(96, r.width * 0.12);
    leaves.forEach((leaf, i) => {
      const on = (i === k && k < maxK() && x > r.width - edge) ||
                 (spread && i === k - 1 && x < edge);
      leaf.classList.toggle('is-peek', on);
    });
  }
  block.addEventListener('pointerleave', () => leaves.forEach((l) => l.classList.remove('is-peek')));

  /* Tocar la mitad derecha pasa hacia delante y la izquierda hacia atras,
     como en cualquier lector. Si hay texto seleccionado, se estaba
     leyendo, no pasando. */
  block.addEventListener('click', (e) => {
    if (suppress) { suppress = false; return; }
    const go = e.target.closest('[data-goto]');
    if (go) { clearTimeout(autoOpen); set(toK(Number(go.dataset.goto))); return; }
    if (e.target.closest('button, a')) return;
    if (String(d.getSelection ? d.getSelection() : '').length) return;
    clearTimeout(autoOpen);
    const r = block.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x < (spread ? 0.5 : 0.3)) prev(); else next();
  });

  prevBtns.forEach((b) => b.addEventListener('click', () => { clearTimeout(autoOpen); prev(); }));
  nextBtns.forEach((b) => b.addEventListener('click', () => { clearTimeout(autoOpen); next(); }));

  d.addEventListener('keydown', (e) => {
    if (openSheets[openSheets.length - 1] !== s.panel || booting) return;
    /* Quien escribe (el campo «Pág.») no pasa hojas: ni las flechas ni la B son del libro mientras tanto. Y con «Más» abierta, tampoco. */
    if (e.target && e.target.matches && e.target.matches('input[type="text"], input[type="search"], textarea')) return;
    if (hojaMas.classList.contains('is-abierta') || indiceAbierto() || notaAbierta() || infoAbierta()) return;
    /* M: marcar (o desmarcar) la pagina que se ve. Es una tecla de letra en un lector sin otra M; con la lupa, tambien vale. */
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && hayMarcas()) {
      e.preventDefault();
      /* Dejar la tecla apretada no marca y desmarca sin parar */
      if (e.repeat) return;
      alternarMarca();
      return;
    }
    /* Con la lupa abierta el libro de fondo no se mueve: ni B ni RePag ni AvPag */
    if (zoom && fb && /^(b|B|PageUp|PageDown)$/.test(e.key)) return;
    /* La barra de recorrer tiene sus propias teclas (flechas, Inicio, Fin, RePag, AvPag): se mueve sola y, al soltar, el libro viaja */
    if (fb && e.target === bar && /^(Arrow|Home$|End$|Page)/.test(e.key)) return;
    /* B: volver al lugar de donde se salto (solo en los libros en PDF) */
    if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey && fb) {
      e.preventDefault();
      goBack();
      return;
    }
    /* RePag y AvPag pasan diez hojas en el libro en PDF (el de texto sigue pasando una) */
    const keys = { ArrowRight: next, PageDown: () => (fb ? goTen(1) : next()), ArrowLeft: prev, PageUp: () => (fb ? goTen(-1) : prev()),
                   Home: () => (fb ? goTo(0) : set(0)),
                   End: () => (fb ? goTo(fb.getPageCount() - 1) : set(maxK())) };
    if (!keys[e.key]) return;
    e.preventDefault();
    clearTimeout(autoOpen);
    keys[e.key]();
  });

  wide.addEventListener('change', () => {
    if (fb || !pages.length) return;       // el de PDF se reencuaderna solo, en su resize
    const at = shown()[0] || 0;
    layout(at);
  });

  /* Pasta blanda (revista, comic) o tapa dura, segun el tipo del libro */
  const blandoDe = (libro) => !!(libro && TIPOS[libro.tipo] && TIPOS[libro.tipo].blando);

  /* Lo que hace falta saber de un libro para abrirlo: su registro, la version
     que le toca a ESTA pagina (idioma, PDF, texto), su titulo y si es de pasta
     blanda. null si no hay con que abrirlo. Un libro de una palabra saca su
     titulo del glosario, en el idioma de la pagina; los demas, de su registro,
     en el idioma del libro. */
  function ficha(id, edicion) {
    if (privado.has(id)) return edicion ? null : privado.get(id);
    const libro = LIBRO.get(id);
    if (!libro) return null;
    const blando = blandoDe(libro);
    /* `edicion`: la OTRA edicion del mismo libro ('es' | 'en'), pedida desde la bandera del lector. Solo si existe su PDF. */
    if (edicion) {
      const hechos = Object.prototype.hasOwnProperty.call(BOOKS, id) ? BOOKS[id] : null;
      const otra = edicion === 'es' ? 'en' : 'es';
      if (otraEdicion(otra, hechos, libro.glosario ? null : libro.idiomas) !== edicion) return null;
      const en = (o) => (o ? (o[edicion] || o.en || o.es || '') : '');
      const ve = { lang: edicion, pdf: hechos[edicion], cual: edicion, texto: !!libro.glosario, marca: edicion !== lang ? edicion.toUpperCase() : null };
      if (libro.glosario) return { libro, v: ve, blando, titulo: en(TERMS[id].title), glosa: en(GLOSS[id]) };
      return { libro, v: ve, blando, titulo: en(libro.titulo), glosa: en(libro.subtitulo) };
    }
    const v = variante(libro, lang, BOOKS);
    if (!v) return null;
    if (libro.glosario) return { libro, v, blando, titulo: say(TERMS[id].title), glosa: say(GLOSS[id]) };
    return { libro, v, blando, titulo: libro.titulo[v.lang], glosa: libro.subtitulo ? libro.subtitulo[v.lang] || '' : '' };
  }

  /* El titulo del panel: el nombre accesible del dialogo y, en el lector, lo que se lee en la banda. Ahi se ve solo el
     titulo; la glosa («· amor») queda para quien escucha. */
  function ponerTitulo(f) {
    const titulo = el('book-title');
    titulo.replaceChildren(h('span', '', f.titulo));
    if (f.glosa) titulo.appendChild(h('span', 'sr-only', ' · ' + f.glosa));
    if (f.v.lang !== lang) titulo.setAttribute('lang', f.v.lang); else titulo.removeAttribute('lang');
  }

  /* Se abre cerrado, con la tapa delante, y a los pocos instantes se
     abre solo por el indice: la tapa se ve, pero no hace falta un toque
     de mas para empezar a leer.

     `opts.silent`: se abre sin un toque (la direccion #libro, atras o
     adelante de la biblioteca): ni golpe ni audio hasta el primer toque. */
  function open(id, opts) {
    const silent = !!(opts && opts.silent);
    const f = ficha(id);
    if (!f) return;
    /* Donde abrir (lector/destino.js), revisado otra vez: lo que no es un destino se olvida */
    const destino = opts && opts.destino ? leerDestino(parametrosDe(opts.destino)) : null;
    /* Ya esta a la vista (recargar en #libro tras «Intentar otra vez» lo
       abre dos veces): no se vuelve a armar. Si la direccion trae una pagina, va alli sin esperar. */
    if (abiertoId === id && openSheets.includes(s.panel)) {
      /* Mientras llega, el destino espera su turno (lo toma openFlip al llegar); ya abierto, va sin esperar la tapa */
      if (destino && fb && !booting) irAlDestino(fb, destino, true);
      else if (destino) destinoPendiente = destino;
      return;
    }
    destinoPendiente = destino;
    cerrarMenuCompartir();
    compartiendo = false;
    /* «Copiar enlace»: solo los libros de la biblioteca; el privado (/vista/) no lo trae */
    if (copiarBtn) {
      copiarReponer();
      copiarBtn.hidden = privado.has(id) || !LIBRO.has(id) || !enlaceCorto(import.meta.env.SITE, id);
      copiarMuelle.hidden = copiarBtn.hidden;
    }
    clearTimeout(autoOpen);
    const tapped = performance.now();
    const pdf = f.v.pdf;
    blandoAhora = f.blando;
    if (silent) sinToque = true;
    /* El de texto aparece al instante y suena ya. El de PDF tiene que
       llegar: el golpe espera a que se vea (openFlip) y aqui solo se
       despierta el audio, que es lo que necesita el toque. */
    if (pdf) wake(); else if (!silent) slam();
    abiertoId = id;
    /* El ultimo libro que se abre, de donde sea, es el que la biblioteca
       ofrece seguir leyendo. Sin almacenamiento, no pasa nada. */
    try { guardarUltimo(localStorage, id, LEIBLES); } catch (err) { /* bloqueado */ }
    ponerTitulo(f);
    if (pdf) { s.open(); openFlip(id, f, tapped, silent); return; }
    readText(id, true);
  }
  open.close = s.close;
  open.alCerrar = (fn) => { alCerrar = fn; };
  /* EL LIBRO PRIVADO. /vista/ trae el suyo ya armado (titulo, paginas, textos, direccion de cada imagen) y lo
     entrega por aqui: se abre con el mismo lector, y lo que sigue (carga, giro, enlaces, sonido, lupa) es lo mismo.
     detail = { titulo, paginas, ratio, blando, board, lomo, textos, src(i, w, retry), alCerrar }. */
  d.addEventListener('lector:abrir', (e) => {
    const x = e.detail || {};
    if (!(x.paginas >= 1) || typeof x.src !== 'function') return;
    /* `folios`: un numero impreso (o null) por imagen; numeracion() los vuelve a revisar. Sin ellos se cuentan las imagenes.
       `marcas`: la clave de sus marcadores (una huella del enlace, nunca el enlace). `idioma`: el del libro, si es uno del sitio. */
    const folios = Array.isArray(x.folios) && x.folios.length === x.paginas ? x.folios : null;
    const idioma = typeof x.idioma === 'string' && Object.prototype.hasOwnProperty.call(META, x.idioma) ? x.idioma : lang;
    /* `lomo`: el de «Ver el lomo» (lector/lomo.js), solo en tapa dura; se vuelve a limpiar aqui */
    const pdf = { pages: x.paginas, ratio: x.ratio > 0 ? x.ratio : 5 / 7, v: 'privado', board: x.board || null, textos: Array.isArray(x.textos) ? x.textos : [], src: x.src,
                  folios, marcas: claveValida(x.marcas) && x.marcas.startsWith('v:') ? x.marcas : null, lomo: x.blando ? null : limpiarLomoEdicion(x.lomo),
                  apertura: limpiarApertura(x.apertura) };
    /* `ficha`: la del «ⓘ» (016), ya limpia en vista.js; la hoja la vuelve a limpiar */
    privado.set('privado', { libro: null, v: { lang: idioma, pdf, cual: 'privado', texto: false, marca: null }, blando: !!x.blando, titulo: String(x.titulo || ''), glosa: '',
                             ficha: x.ficha && typeof x.ficha === 'object' ? x.ficha : null });
    alCerrar = typeof x.alCerrar === 'function' ? x.alCerrar : null;
    open('privado', { destino: x.destino });
  });
  d.documentElement.dataset.lector = 'listo';
  d.dispatchEvent(new Event('lector:listo'));
  return open;
}

/* ---------- La biblioteca de Recursos -----------------------
   La estanteria (components/Biblioteca.astro) ya llega pintada; aqui solo se
   le da lo que necesita JavaScript (la ola, mas abajo, tiene su propio
   comentario):

   · ABRIR EL LIBRO. Cada portada es un enlace a su ancla (#ahava). Un clic
     normal abre el libro encima, con la caida sobre la mesa de siempre, y
     deja la ancla en la direccion: /es/recursos/#ahava se puede compartir y,
     al abrirla, abre el libro. Ctrl/Cmd-clic y «abrir en otra pestaña» se
     quedan como estan: llevan a la direccion y esa lo abre.
   · LA DIRECCION MANDA. Se usa pushState al abrir, asi «atras» cierra el
     libro en vez de sacar de la pagina; y al cerrar con la ×, el fondo o
     Escape se vuelve atras en el historial (o, si el libro se abrio al
     cargar la pagina, se quita la ancla). Una ancla que no es un libro de la
     lista se ignora: solo se compara con ids que ya existen, nunca se usa
     como selector ni como texto.
   · SEGUIR LEYENDO. El ultimo libro abierto —desde donde sea— se guarda en
     el aparato (scripts/biblioteca.js), aqui se ofrece y su lomo lleva un
     marcapaginas. Si no hay almacenamiento, simplemente no se ofrece.
   · LA BAHIA DEL LIBRO. La estanteria se pasa de lado (scripts/estanteria.js):
     un libro que se abre por la direccion o desde fuera de ella (la cartelera,
     las portadas de la cabecera, «Seguir leyendo») trae su bahia al centro, de
     golpe, mientras el libro la tapa; y al cerrar, el foco vuelve al lomo (o a
     lo que lo abrio), y el lomo enfocado trae su bahia.

   Lo que se abre por la direccion se abre «en silencio» (ver open() en
   initBook): sin un toque no hay golpe ni sonido. */
function initBiblioteca(openBook) {
  const caja = d.querySelector('[data-biblioteca]');
  if (!caja || !openBook) return;
  const enlaces = new Map([...caja.querySelectorAll('.estante a[data-libro]')].map((a) => [a.getAttribute('data-libro'), a]));
  const validos = new Set(enlaces.keys());
  if (!validos.size) return;
  const seguir = caja.querySelector('[data-seguir]');
  let abierto = null;      // el libro que la biblioteca abrio y sigue a la vista
  let origen = null;       // el enlace que lo abrio (una portada de la cabecera o de Destacados, el lomo, «seguir leyendo»)
  /* Cada documento se marca en SUS entradas del historial. Si se recarga con
     el libro abierto, la entrada que dejo el clic sigue ahi pero ya es de un
     documento que no existe, y «atras» desde ella recargaria la pagina entera. */
  const DOC = Math.random().toString(36).slice(2);

  const pintarSeguir = () => {
    let id = null;
    try { id = leerUltimo(localStorage, validos); } catch (err) { /* sin almacenamiento */ }
    /* El lomo del ultimo libro leido lleva un marcapaginas */
    enlaces.forEach((lomo, k) => lomo.closest('.libro-item').classList.toggle('is-ultimo', k === id));
    if (!seguir) return;
    const a = id && enlaces.get(id);
    const estaba = seguir.hidden;
    seguir.hidden = !a;
    /* La ficha mide ~84px: al aparecer (o irse) la biblioteca cambia de alto y los
       saltos entre pantallas (initDiapositivas) tienen que volver a medir. */
    if (estaba !== seguir.hidden) dispatchEvent(new Event('jl:medir'));
    if (!a) return;
    seguir.setAttribute('href', '#' + id);
    seguir.setAttribute('data-libro', id);
    seguir.setAttribute('aria-haspopup', 'dialog');
    seguir.querySelector('[data-seguir-titulo]').textContent = a.getAttribute('data-titulo');
  };

  /* Los enlaces de libro son los de la estanteria y tambien los de Destacados (la
     cartelera y las filas): se atiende toda la pagina. */
  (d.querySelector('main') || caja).addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[data-libro]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = idDeHash('#' + a.getAttribute('data-libro'), validos);
    if (!id) return;
    e.preventDefault();
    history.pushState({ libro: id, doc: DOC }, '', location.pathname + location.search + '#' + id);
    abierto = id;
    origen = a;
    /* Abierto desde fuera de la estanteria: su bahia queda al centro detras del libro */
    if (!a.closest('[data-estanteria]')) estanteria.irALibro(id, { instante: true });
    openBook(id);
  });

  /* Atras, adelante o escribir la ancla: la direccion dice que libro toca. */
  /* Abierto por la direccion no habia un toque que recordar: el foco se
     quedaba en la × (que se esconde enseguida) o volvia a <body>, y se perdia
     la posicion en la estanteria. */
  const devolverFoco = (id) => {
    /* El foco vuelve al enlace que lo abrio; si no lo hubo (se abrio por la direccion), al lomo. */
    const portada = origen && origen.isConnected && !origen.hidden && origen.getAttribute('data-libro') === id ? origen : enlaces.get(id);
    origen = null;
    const ahora = d.activeElement;
    if (portada && (!ahora || ahora === d.body || ahora.closest('#book-panel'))) portada.focus({ preventScroll: true });
  };

  const alHash = () => {
    /* «#ahava» o «#ahava&p=12» (lector/destino.js): la pagina se usa una vez y sale de la barra (una recarga no vuelve a viajar) */
    const leido = anclaDeLibro(location.hash, validos);
    const id = leido ? leido.id : null;
    if (id) {
      if (leido.destino || location.hash !== '#' + id) { try { history.replaceState(history.state, '', location.pathname + location.search + '#' + id); } catch (err) { /* sin historial */ } }
      if (abierto !== id) { abierto = id; estanteria.irALibro(id, { instante: true }); openBook(id, { silent: true, destino: leido.destino }); }
      else if (leido.destino) openBook(id, { silent: true, destino: leido.destino });
      return;
    }
    if (abierto) {
      const cerrado = abierto;
      abierto = null;
      openBook.close();
      devolverFoco(cerrado);
    }
  };
  addEventListener('hashchange', alHash);

  /* Se cerro el libro (×, fondo o Escape): la direccion vuelve a la de la
     biblioteca. Si el libro lo abrio un clic DE ESTE DOCUMENTO, ese clic dejo
     una entrada en el historial y se deshace con «atras»; si lo abrio la
     direccion al cargar (o una recarga), no hay entrada que deshacer y solo
     se quita la ancla. */
  openBook.alCerrar(() => {
    const id = abierto;
    if (id) {
      abierto = null;
      if (history.state && history.state.doc === DOC) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
      devolverFoco(id);
    }
    pintarSeguir();
  });

  /* LA OLA. Con el raton, cada lomo de la fila donde esta el puntero sube segun
     lo cerca que este de el (scripts/biblioteca.js → ola()): el de debajo
     sube del todo, y los vecinos le siguen, cada vez menos, y se inclinan un
     poco hacia fuera, como un abanico. Sin JavaScript, el CSS (biblioteca.css)
     hace una ola de tres lomos con :hover; con el, esto la hace de verdad y
     .con-ola apaga la del CSS: las dos juntas se pelean (la del CSS cruzaba
     de fila y volvia a encenderse tras apagar la de aqui al desplazar).

     Un solo escuchador (pointermove, pasivo) que solo apunta donde esta el
     puntero; en cada fotograma se hace UNA lectura (donde esta la fila) y despues solo se escribe --ola y --giro, y solo si cambian: sin
     leer y escribir mezclados no hay recolocaciones. El movimiento es
     `translate` y `rotate`, que no recolocan nada. La transicion de 180 ms del
     CSS suaviza los saltos de un fotograma al siguiente (y sostiene el efecto
     si el navegador va lento).

     Solo con raton: el dedo no tiene «pasar por encima» (alli, un toque abre
     el libro) y con movimiento reducido no hay ola (el CSS sube un poco el
     lomo que se toca). Se apaga al salir, al desplazarse la pagina (el
     puntero se queda quieto pero los libros ya no estan donde estaba) y al
     perder la ventana. Y al detenerse el raton sobre un lomo se pide la portada
     del PDF, para que el libro la encuentre ya en cache al abrirse.
     La de 900 px o la de 1600, la que el lector pediria (su srcset elige la
     de 1600 desde ~1.4 puntos por pixel); y con prioridad baja, y no de pasada:
     un barrido rapido del raton por doce lomos no pide doce imagenes. */
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  caja.classList.add('con-ola');
  const pedidas = new Set();
  let espera = 0;
  const adelantar = (lomo) => {
    let url = lomo.getAttribute('data-portada');
    if (!url || pedidas.has(url)) return;
    if (navigator.connection && navigator.connection.saveData) return;   // con ahorro de datos, no se adelanta nada
    if (devicePixelRatio > 1.4) url = url.replace('-900.jpg', '-1600.jpg');
    pedidas.add(url);
    const img = new Image();
    img.fetchPriority = 'low';
    img.src = url;
  };

  /* UN SOLO ESCUCHADOR PARA TODA LA ESTANTERIA: las bahias se reparten de nuevo al
     cambiar el tamaño (scripts/estanteria.js mueve los lomos a una bahia de
     continuacion), asi que la fila activa se busca en cada movimiento. La ola
     solo corre con la estanteria QUIETA: mientras se arrastra o se mueve, los
     libros no estan donde se midieron (y el CSS la apaga al arrastrar). */
  let mueble = null;          // la fila (las dos tablas de una bahia) donde esta el puntero
  let items = [];
  let medidas = null;         // [{ li, cx, fila, ola, giro }] respecto a la fila; se rehace al cambiar algo
  let alto = 0, ancho = 0;    // el alto de una tabla y el ancho medio de un lomo
  let raton = null;           // donde esta el puntero, o null
  let cuadro = 0;

  const medir = () => {
    const base = mueble.getBoundingClientRect();
    alto = parseFloat(getComputedStyle(mueble).getPropertyValue('--fila')) || (items[0] ? items[0].getBoundingClientRect().height : 1) || 1;
    medidas = items.map((li) => {
      const r = li.getBoundingClientRect();
      return { li, cx: r.left - base.left + r.width / 2, fila: Math.floor((r.bottom - base.top - 1) / alto), w: r.width, ola: 0, giro: 0 };
    });
    ancho = medidas.reduce((a, m) => a + m.w, 0) / (medidas.length || 1);
  };
  const escribir = (m, o, g) => {
    if (Math.abs(m.ola - o) > 0.002) { m.ola = o; m.li.style.setProperty('--ola', o.toFixed(3)); }
    if (Math.abs(m.giro - g) > 0.002) { m.giro = g; m.li.style.setProperty('--giro', g.toFixed(2) + 'deg'); }
  };
  /* Todo a cero. Se recorren los <li> y no `medidas`: al cambiar el tamaño
     `medidas` se tira, y lo que ya se habia escrito en linea se quedaria
     puesto (los lomos subidos) hasta salir de la fila. */
  const apagar = () => {
    raton = null;
    if (cuadro) { cancelAnimationFrame(cuadro); cuadro = 0; }
    items.forEach((li) => { li.style.removeProperty('--ola'); li.style.removeProperty('--giro'); });
    if (medidas) medidas.forEach((m) => { m.ola = 0; m.giro = 0; });
  };
  const pintar = () => {
    cuadro = 0;
    if (!raton || !mueble) return;
    if (!estanteria.quieta()) { const r = raton; apagar(); raton = r; medidas = null; return; }
    if (!medidas) medir();
    const base = mueble.getBoundingClientRect();        // la unica lectura del fotograma
    const x = raton.x - base.left;
    const fila = Math.floor((raton.y - base.top) / alto);
    const alcance = ancho * 2.4;
    medidas.forEach((m) => {
      if (m.fila !== fila) { escribir(m, 0, 0); return; }
      const w = ola(x, m.cx, alcance);
      escribir(m, w.ola, w.giro);
    });
  };

  caja.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calma.matches) return;
    const f = e.target.closest && e.target.closest('.estante__libros');
    if (f !== mueble) {
      if (mueble) apagar();
      mueble = f;
      items = f ? [...f.querySelectorAll('.libro-item')] : [];
      medidas = null;
    }
    if (!mueble) return;
    raton = { x: e.clientX, y: e.clientY };
    if (!cuadro) cuadro = requestAnimationFrame(pintar);
  }, { passive: true });
  caja.addEventListener('pointerleave', () => { apagar(); mueble = null; items = []; medidas = null; });
  caja.addEventListener('estanteria:quieta', () => { medidas = null; if (raton && !cuadro) cuadro = requestAnimationFrame(pintar); });
  caja.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const lomo = e.target.closest && e.target.closest('a[data-libro]');
    clearTimeout(espera);
    if (lomo) espera = setTimeout(() => adelantar(lomo), 150);
  });
  caja.addEventListener('pointerout', () => clearTimeout(espera));
  caja.addEventListener('focusin', (e) => {
    const lomo = e.target.closest && e.target.closest('a[data-libro]');
    if (lomo) adelantar(lomo);
  });
  addEventListener('resize', () => { apagar(); medidas = null; });
  addEventListener('scroll', () => { if (raton) apagar(); }, { passive: true });
  addEventListener('blur', apagar);
  d.addEventListener('visibilitychange', () => { if (d.hidden) apagar(); });

  pintarSeguir();
  alHash();
}

/* ---------- Destacados: las flechas ------------------------------------------
   La seccion tipo Netflix bajo la biblioteca (components/Destacados.astro): la
   cartelera y la fila «Pronto». (Las filas por tema y su buscador se fueron el
   2026-11-30: los temas viven en la estanteria, y la busqueda de la cabecera lleva
   al libro en su bahia, initBuscarHero.)

   LAS FLECHAS de cada fila mueven su riel de lado (un 80% de lo que se ve) y
   solo se enseñan si la fila no cabe. Nunca se esconden con el foco encima: al
   llegar al final se quedan quietas (`aria-disabled`). El dedo no las necesita
   (el CSS las quita en tactil) y con movimiento reducido el riel salta sin
   deslizarse. */
function initDestacados() {
  const caja = d.querySelector('[data-destacados]');
  if (!caja) return;
  const filas = [...caja.querySelectorAll('[data-fila]')];

  /* LAS FLECHAS */
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  const rieles = filas.map((fila) => {
    const riel = fila.querySelector('[data-riel]');
    const ant = fila.querySelector('[data-flecha="-1"]');
    const sig = fila.querySelector('[data-flecha="1"]');
    if (!riel || !ant || !sig) return null;
    const medir = () => {
      const max = riel.scrollWidth - riel.clientWidth;
      const cabe = max <= 4 || fila.hidden;
      /* Una flecha con el foco encima no se esconde (el foco caeria a <body>): se queda quieta */
      const foco = d.activeElement === ant || d.activeElement === sig;
      if (!(cabe && foco)) { ant.hidden = cabe; sig.hidden = cabe; }
      if (cabe) { ant.setAttribute('aria-disabled', 'true'); sig.setAttribute('aria-disabled', 'true'); return; }
      ant.setAttribute('aria-disabled', String(riel.scrollLeft <= 2));
      sig.setAttribute('aria-disabled', String(riel.scrollLeft >= max - 2));
    };
    const mover = (dir) => () => {
      if ((dir < 0 ? ant : sig).getAttribute('aria-disabled') === 'true') return;
      riel.scrollBy({ left: dir * riel.clientWidth * 0.8, behavior: calma.matches ? 'auto' : 'smooth' });
    };
    ant.addEventListener('click', mover(-1));
    sig.addEventListener('click', mover(1));
    riel.addEventListener('scroll', medir, { passive: true });
    return medir;
  }).filter(Boolean);
  const medirTodos = () => rieles.forEach((m) => m());
  medirTodos();
  addEventListener('resize', medirTodos);
  addEventListener('load', medirTodos);
}

function initGlossary() {
  const s = sheet('term-panel', 'data-close-term');
  if (!s) return;
  const el = (id) => d.getElementById(id);
  linkTerms();
  const openBook = initBook();
  /* Tras recargar desde «Intentar otra vez» (initBook, la carga): el libro
     que se estaba abriendo vuelve a abrirse solo. */
  try {
    const again = sessionStorage.getItem('jl-libro');
    if (again) {
      sessionStorage.removeItem('jl-libro');
      /* Sin un toque (es una recarga): en silencio, como la direccion. */
      if (openBook && LEIBLES.has(again)) openBook(again, { silent: true });
    }
  } catch (err) { /* sin almacenamiento: no hay nada que reabrir */ }
  /* Despues de lo de arriba: si el libro ya se reabrio, la biblioteca lo
     encuentra a la vista y no lo abre otra vez. Aparte, para que un fallo
     aqui no tumbe el resto de la pagina. */
  try { initBiblioteca(openBook); } catch (err) { /* la estanteria se queda como enlaces */ }

  d.addEventListener('click', (e) => {
    const btn = e.target.closest('.term');
    if (!btn) return;
    const id = btn.getAttribute('data-term');
    const term = TERMS[id];
    if (!term) return;
    /* Las palabras con sus cuatro lecturas se abren como libro. Las
       demas —Timoteo— siguen en su hoja de siempre. */
    if (openBook && LEIBLES.has(id)) { openBook(id); return; }
    d.querySelector('.term-panel__sheet').setAttribute('data-term', id);
    el('term-panel-script').textContent = term.script;
    el('term-panel-script').setAttribute('dir', term.dir);
    el('term-panel-script').setAttribute('lang', term.dir === 'rtl' ? 'he' : 'el');
    el('term-panel-title').textContent = term.title[lang] || term.title.en;
    /* «Verdad · Hebreo biblico»: la palabra en una palabra, y despues de
       donde viene. Es el mismo orden del mini-logo. */
    const gloss = GLOSS[btn.getAttribute('data-term')];
    const idioma = term.language[lang] || term.language.en;
    el('term-panel-meta').textContent = gloss ? (gloss[lang] || gloss.es) + ' · ' + idioma : idioma;
    el('term-panel-def').textContent = term.def[lang] || term.def.en;

    /* Lo que solo tiene Timoteo. Cada hueco se vacia primero: la hoja es
       una sola y la reutilizan las cinco palabras, asi que lo que dejo la
       anterior tiene que irse antes de pintar la siguiente. */
    const pick = (o) => (o ? (o[lang] || o.en || o.es) : '');

    const dt = el('term-panel-deftitle');
    dt.textContent = pick(term.defTitle);
    dt.hidden = !term.defTitle;

    const secs = el('term-panel-sections');
    secs.textContent = '';
    secs.hidden = !term.sections;
    (term.sections || []).forEach((sec) => {
      const h = d.createElement('h3');
      h.className = 'term-panel__deftitle';
      h.textContent = pick(sec.title);
      const b = d.createElement('p');
      b.className = 'term-panel__def';
      b.textContent = pick(sec.body);
      secs.append(h, b);
    });

    const pil = el('term-panel-pillars');
    pil.textContent = '';
    pil.hidden = !term.pillars;
    if (term.pillars) {
      const h = d.createElement('h3');
      h.className = 'term-panel__deftitle';
      h.textContent = pick(term.pillars.title);
      pil.appendChild(h);
      term.pillars.items.forEach((it) => {
        const det = d.createElement('details');
        det.className = 'pillar';
        const sum = d.createElement('summary');
        sum.className = 'pillar__head';
        sum.innerHTML = '<span class="pillar__n" aria-hidden="true"></span>' +
                        '<span class="pillar__name"></span>' +
                        '<span class="pillar__mark" aria-hidden="true"></span>';
        sum.querySelector('.pillar__n').textContent = it.n;
        sum.querySelector('.pillar__name').textContent = pick(it.label);
        const body = d.createElement('p');
        body.className = 'pillar__text';
        body.textContent = pick(it.body);
        det.append(sum, body);
        pil.appendChild(det);
      });
    }

    /* No todas las palabras llevan fuente. La de Timoteo se explica sola
       y la ficha se queda mas limpia sin el aparato bibliografico. */
    const cite = d.querySelector('.term-panel__cite');
    el('term-panel-source').textContent = term.source || '';
    if (cite) cite.hidden = !term.source;
    s.open();
  });
}

/* La ficha de las piezas: el icono la despliega y la pliega. Misma idea
   que la nota del selector de idioma — la aclaracion esta ahi para quien
   la busca y no estorba a quien no. */
/* Dos pasos: el abanico abre la galeria, y de la galeria se entra en la
   ficha de una pieza. La hoja es una sola y cambia de cara — volver es
   ensenar otra vez la galeria, no cerrar y reabrir nada. */
function initCovers() {
  const fan = d.querySelector('[data-covers-open]');
  if (!fan) return;
  const sheetV = sheet('video-panel', 'data-close-video');
  if (!sheetV) return;
  const el = (id) => d.getElementById(id);
  const gallery = el('video-gallery');
  const detail = el('video-detail');

  const showGallery = () => { detail.hidden = true; gallery.hidden = false; };

  fan.addEventListener('click', () => { showGallery(); sheetV.open(); });

  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-video-back]')) { showGallery(); return; }

    const pickBtn = e.target.closest('[data-video]');
    if (!pickBtn) return;
    const v = VIDEOS.find((x) => x.id === pickBtn.getAttribute('data-video'));
    if (!v) return;

    const pick = (o) => (o ? (o[lang] || o.es) : '');
    el('video-detail-webp').srcset = v.webp || '';
    el('video-detail-img').src = v.src;
    el('video-detail-img').alt = v.title.es;
    el('video-detail-title').textContent = pick(v.title);

    /* El titulo original solo cuando se esta leyendo en otro idioma: es lo
       que se ve escrito en la portada, y en español no hay nada que aclarar. */
    const orig = el('video-detail-orig');
    orig.textContent = v.title.es;
    orig.hidden = lang === 'es';

    el('video-detail-blurb').textContent = pick(v.blurb);

    /* Para quien se hizo. Las fichas de todas las marcas ya estan escritas:
       aqui solo se ensena la de esta pieza y se esconden las demas. Si la
       pieza no declara marca, el apartado entero se va — un rotulo que
       dice "Realizado para" y debajo nada es peor que no decir nada. */
    let conMarca = false;
    d.querySelectorAll('[data-brand]').forEach((p) => {
      const mia = p.getAttribute('data-brand') === v.for;
      p.hidden = !mia;
      if (mia) conMarca = true;
    });
    el('video-detail-for').hidden = !conMarca;

    const link = el('video-detail-link');
    link.href = v.href || '';
    link.hidden = !v.href;

    gallery.hidden = true;
    detail.hidden = false;
    detail.scrollTop = 0;
  });
}

/* ---------- Donde estas -------------------------------------
   Pulsar la pagina en la que ya estas recargaba la misma pantalla: se
   ve como si el sitio no respondiera. Ahora no navega — solo cierra el
   menu. Vale para la barra ancha igual que para el desplegable, porque
   el enlace muerto estaba en las dos.                                */
function initCurrent() {
  const here = sheet('here-panel', 'data-close-here');
  d.addEventListener('click', (e) => {
    const a = e.target.closest('a[aria-current="page"]');
    if (!a) return;
    e.preventDefault();
    if (here) here.open();
  });
}
/* ---------- El telon ------------------------------------------
   Al entrar: el telon esta puesto desde el primer pixel y se levanta.
   Al salir: baja, la firma se escribe, y solo entonces se navega.

   No hay enrutador: cada pagina se carga entera, como siempre. Es a
   proposito — todo lo que arranca aqui abajo (el glosario, las hojas,
   la luz del campo, las entradas) se inicializa una vez al cargar, y
   con un enrutador habria que rehacerlo en cada salto.               */
/* EL PORTAL (The Alef Code) no tiene telon verde: se entra y se sale con el SALTO
   al hiperespacio (scripts/portal/salto.js). Al ir del sitio al portal la pagina
   se cubre de noche y las letras aceleran hacia ti; al salir del portal se recogen
   al centro y la ventana se apaga, y el sitio te recibe con el telon de noche
   (Base.astro, `curtain-noche`). Se navega a los mismos 420 ms de siempre. Al
   primer gesto hacia un enlace del portal se calientan las letras y se trae la
   pagina del portal por adelantado, asi que al pulsar todo esta listo. */
const PORTAL = /^\/[a-z]{2}\/portal(\/|$)/;
function initCurtain() {
  const el = d.getElementById('curtain');
  const noche = d.body.classList.contains('pagina--noche');
  if (!el && !noche) return;

  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Levantarlo. Si se ha pedido quietud se va sin ceremonia. */
  const lift = () => {
    el.classList.add('is-written');
    requestAnimationFrame(() => el.classList.add('is-lifted'));
  };
  if (el) {
    if (quiet) { el.classList.add('is-lifted', 'is-written'); }
    else if (d.readyState === 'complete') lift();
    else addEventListener('load', lift, { once: true });
  }

  /* Volver con el boton de atras devuelve la pagina tal cual estaba, con
     el telon a medio bajar (o el salto a medias). Hay que quitarlo a mano, y
     soltar `leaving`: si no, ningun enlace volvia a responder. */
  let leaving = false;
  let salto = null;
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    leaving = false;
    if (salto) { salto.then((s) => s && s.parar && s.parar()); salto = null; }
    d.querySelectorAll('.salto').forEach((n) => n.remove());
    d.documentElement.classList.remove('is-saliendo');
    const main = d.getElementById('main');
    if (main) main.style.visibility = '';
    if (el) { el.classList.remove('is-falling'); el.classList.add('is-written', 'is-lifted'); }
  });

  if (quiet) return;

  const SAME = (a) => a.origin === location.origin;
  let calentado = false;
  const cargarSalto = () => { if (!calentado) { calentado = true; calentarSalto(); } };
  const traidas = new Set();
  const urlDe = (a) => { try { return new URL(a.href); } catch (_) { return null; } };

  /* Al primer gesto hacia un enlace del portal: su guion y su pagina, por adelantado. */
  if (!noche) {
    const antes = (e) => {
      const a = e.target.closest ? e.target.closest('a[href]') : null;
      const url = a && urlDe(a);
      if (!url || !SAME(url) || !PORTAL.test(url.pathname)) return;
      cargarSalto();
      /* Con el ahorro de datos puesto, la pagina no se trae por adelantado. */
      if (traidas.has(url.pathname) || (navigator.connection && navigator.connection.saveData)) return;
      traidas.add(url.pathname);
      const l = d.createElement('link');
      l.rel = 'prefetch'; l.href = url.pathname;
      d.head.appendChild(l);
    };
    d.addEventListener('pointerover', antes, { passive: true });
    d.addEventListener('touchstart', antes, { passive: true });
    d.addEventListener('focusin', antes);
  }

  /* La capa del salto (la noche, por CSS) y sus letras arrancan en el mismo cuadro. */
  const saltar = (sentido) => {
    const capa = d.createElement('div');
    capa.className = `salto salto--${sentido}`;
    capa.setAttribute('aria-hidden', 'true');
    d.body.appendChild(capa);
    /* Ya tapada la pagina (la noche del lienzo tarda 200 ms), que deje de pintarse
       debajo: el salto va mas suelto. */
    if (sentido === 'entrar') setTimeout(() => { const m = d.getElementById('main'); if (m && leaving) m.style.visibility = 'hidden'; }, 220);
    cargarSalto();
    salto = Promise.resolve(lanzarSalto(sentido, capa));
  };

  d.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // abrir en otra pestana
    const a = e.target.closest('a');
    if (!a || !a.href) return;
    if (a.target && a.target !== '_self') return;                   // _blank y compania
    if (a.hasAttribute('download')) return;

    let url;
    try { url = new URL(a.href); } catch (_) { return; }
    if (!SAME(url)) return;                                         // fuera de casa
    if (url.pathname === location.pathname && url.hash) return;     // un ancla de la misma pagina
    if (url.href === location.href) return;

    const alPortal = PORTAL.test(url.pathname);
    /* De noche, con el fondo en pausa, no hay salto: se va al instante. */
    if (noche && d.documentElement.classList.contains('fondo-quieto')) return;
    if (noche && alPortal) return;          // dentro del portal no hay telon (lo mueve su guion)

    e.preventDefault();
    if (leaving) return;
    leaving = true;

    if (!noche && alPortal) {
      saltar('entrar');
    } else if (noche) {
      d.documentElement.classList.add('is-saliendo');   // la ventana se apaga (terminal.css)
      saltar('salir');
    } else {
      el.classList.remove('is-lifted', 'is-written');
      void el.offsetHeight;                    // punto de partida para la transicion
      el.classList.add('is-falling');
    }

    /* Sin firma que escribir, el telon solo tiene que cerrarse: 180ms de
       fundido y la marca asentandose. 420ms y a la siguiente (el salto dura lo mismo). */
    setTimeout(() => { location.href = url.href; }, 420);
  });
}
/* ---------- Filtrar las casas -------------------------------
   Cuatro ejes: por lo que hice, por el sector, por el ano y por como
   esta. Los botones los pinta Astro con las etiquetas que de verdad
   llevan las casas de esta pagina; aqui solo se decide quien pasa.

   DENTRO de un eje las etiquetas suman, ENTRE ejes se cruzan. Un eje sin
   nada marcado no filtra: por eso no hace falta un boton de "todas" en
   cada uno, que es lo que convertiria cuatro filas en un muro.

   Se esconde el <li> y no la tarjeta: lo que ocupa el hueco en la rejilla
   es la fila, asi que apagando la tarjeta quedaba el agujero.

   `aria-pressed` y no una clase a secas: quien escucha tiene que saber
   cuales estan puestos, y eso no lo dice un color. */
function initFilter() {
  /* Puede haber mas de un filtro en la pagina —las casas y sus videos—, asi
     que cada barra busca su fila y su «no hay nada» dentro de su propia caja
     (`data-filtrable`), no en toda la pagina. */
  d.querySelectorAll('[data-filter-bar]').forEach((bar) => {
  const caja = bar.closest('[data-filtrable]');
  const grid = caja && caja.querySelector('[data-filtrable-lista]');
  if (!grid) return;
  const clear = bar.querySelector('[data-filter-clear]');
  const none = caja.querySelector('[data-filter-none]');
  const rows = [...grid.querySelectorAll(':scope > li')];

  /* Lo puesto, por eje. Un Set por eje y no una lista suelta: asi
     preguntar "hay algo marcado en este eje" es mirar su tamano. */
  const on = new Map();
  bar.querySelectorAll('[data-axis]').forEach((ax) => on.set(ax.getAttribute('data-axis'), new Set()));

  const apply = () => {
    let vistas = 0;
    rows.forEach((li) => {
      const tags = (li.getAttribute('data-tags') || '').split(' ').filter(Boolean);
      /* Pasa si, para CADA eje con algo marcado, lleva al menos una suya. */
      let pasa = true;
      for (const [, marcadas] of on) {
        if (!marcadas.size) continue;
        if (!tags.some((t) => marcadas.has(t))) { pasa = false; break; }
      }
      li.hidden = !pasa;
      if (pasa) vistas++;
    });

    let algo = false;
    for (const [, marcadas] of on) if (marcadas.size) { algo = true; break; }
    if (clear) clear.hidden = !algo;
    if (none) none.hidden = vistas > 0;

    /* Al filtrar, la fila deslizante de movil se queda donde estaba y
       parece vacia: se vuelve al principio, que es donde estan las que
       acaban de quedar. */
    grid.scrollTo({ left: 0, behavior: 'smooth' });
  };

  bar.addEventListener('click', (e) => {
    if (e.target.closest('[data-filter-clear]')) {
      for (const [, marcadas] of on) marcadas.clear();
      bar.querySelectorAll('[data-filter]').forEach((b) => {
        b.classList.remove('is-on');
        b.setAttribute('aria-pressed', 'false');
      });
      apply();
      return;
    }

    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    const axis = btn.closest('[data-axis]').getAttribute('data-axis');
    const tag = btn.getAttribute('data-filter');
    const marcadas = on.get(axis);

    const ahora = !marcadas.has(tag);
    ahora ? marcadas.add(tag) : marcadas.delete(tag);
    btn.classList.toggle('is-on', ahora);
    btn.setAttribute('aria-pressed', String(ahora));
    apply();
  });
  });
}

/* ---------- Los carriles: filas que se deslizan de lado ---------

   En movil, las casas y las piezas van en una fila que se desliza con el
   pulgar. Solo con el pulgar se quedaba corta: el gesto no siempre se
   entiende, y hasta ahora el scroll que pesa de las diapositivas se lo
   comia (ver `initDiapositivas`). Asi que cada fila lleva dos flechas a los
   costados, que la mueven de una en una, y debajo un indicador de en cual
   vas.

   SOLO CUANDO HACEN FALTA. Si todo cabe —en tablet y escritorio la fila de
   casas vuelve a ser rejilla, y las tres piezas caben en la hoja— no hay
   nada que recorrer, y flechas e indicador se esconden. Se mira al cambiar
   de tamaño y cuando el filtro esconde casas.

   EN LOS EXTREMOS LA FLECHA SE APAGA, pero no se quita: si tenia el foco,
   quitarla lo tiraria al principio de la pagina. Se decide por la posicion
   y no por el numero de la tarjeta, porque con el encuadre al centro la
   primera y la ultima no llegan a centrarse.

   LA PRIMERA ARRANCA AL CENTRO. Con el relleno de siempre la primera
   tarjeta quedaba pegada a la izquierda y la fila se veia torcida. Se le da
   a la fila un relleno de medio hueco a cada lado —lo que falta para que una
   tarjeta quede centrada—, asi la primera y la ultima se centran igual que
   las de en medio. En ese mismo hueco la fila se desvanece hacia el canto
   (mascara en el CSS): la tarjeta de al lado no se ve hasta que llega.

   Se decide si sobra por lo que miden las tarjetas, no por el scroll: el
   relleno de centrar ya hace que la fila desborde, y medirlo por ahi la
   dejaria trabada en modo carril al pasar a una pantalla donde todo cabe.

   DE UNA EN UNA (`data-carril="uno"`, los videos). Se ve una sola pieza, en
   el centro, en todas las pantallas, y todo gesto pasa exactamente a la de
   al lado. Tres cosas cambian para eso:

     1. El relleno de cada lado se mide aparte: el izquierdo con la primera
        y el derecho con la ultima. Con uno solo, medido con la mas ancha,
        una tumbada dejaba el relleno en cero y ninguna de pie quedaba al
        centro.
     2. El iman obliga y no deja saltarse ninguna (CSS). La rueda ya no
        empuja pixel a pixel —el iman lo desharia—: un gesto, una pieza.
     3. Las de al lado no se tapan con una mascara fija, que solo sirve si
        todas miden lo mismo: cada una se funde segun lo lejos que esta del
        centro. A medio camino las dos van a la mitad.

   SIN GUION no hay flechas ni indicador, y la fila se sigue deslizando con
   el dedo. El indicador no se lee: es un dibujo de donde vas. Las flechas
   si, con su nombre en el idioma de la pagina. */
function initCarriles() {
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  d.querySelectorAll('[data-carril]').forEach((pista) => {
    const uno = pista.getAttribute('data-carril') === 'uno';
    const caja = d.createElement('div');
    caja.className = uno ? 'carril carril--uno' : 'carril';
    pista.parentNode.insertBefore(caja, pista);
    caja.appendChild(pista);

    const flecha = (lado, nombre) => {
      const b = d.createElement('button');
      b.type = 'button';
      b.className = 'carril__flecha carril__flecha--' + lado;
      b.setAttribute('aria-label', nombre);
      b.hidden = true;
      return b;
    };
    const antes = flecha('antes', pista.getAttribute('data-antes') || 'Anterior');
    const despues = flecha('despues', pista.getAttribute('data-despues') || 'Siguiente');
    const puntos = d.createElement('div');
    puntos.className = 'carril__puntos';
    puntos.setAttribute('aria-hidden', 'true');
    puntos.hidden = true;
    caja.append(antes, despues, puntos);

    const visibles = () => [...pista.children].filter((el) => !el.hidden);
    const centro = (r) => r.left + r.width / 2;
    const tope = () => pista.scrollWidth - pista.clientWidth;

    /* La de turno: la mas cercana al centro, salvo en los extremos. */
    const actual = () => {
      const items = visibles();
      if (pista.scrollLeft <= 2) return 0;
      if (pista.scrollLeft >= tope() - 2) return items.length - 1;
      const c = centro(pista.getBoundingClientRect());
      let mejor = 0;
      let corta = Infinity;
      items.forEach((el, i) => {
        const dist = Math.abs(centro(el.getBoundingClientRect()) - c);
        if (dist < corta) { corta = dist; mejor = i; }
      });
      return mejor;
    };

    /* LA FLECHA LLEVA LA TARJETA DONDE LA DEJARIA EL IMAN, y eso no es
       siempre el centro. Con una sola tarjeta a la vista —un movil— la
       siguiente se centra. En una fila ancha, donde caben cuatro, las
       tarjetas se cuadran por la izquierda (`scroll-snap-align: start`), y
       centrar la siguiente podia pedir un salto HACIA ATRAS: la flecha de
       «siguiente» no hacia nada, porque el carril ya estaba en el tope de
       ese lado. Se mira cuanto cabe y se alinea como toque.

       De una en una siempre se centra. Y se recuerda a cual se va
       (`destino`): dos toques seguidos a la flecha, con la fila todavia en
       camino, tienen que pasar dos piezas y no volver a pedir la misma. */
    let destino = -1;
    const ir = (i) => {
      const items = visibles();
      const k = Math.max(0, Math.min(i, items.length - 1));
      const it = items[k];
      if (!it) return;
      const caja = pista.getBoundingClientRect();
      const r = it.getBoundingClientRect();
      const relleno = parseFloat(getComputedStyle(pista).scrollPaddingLeft) || 0;
      const delta = !uno && caja.width > r.width * 1.5
        ? r.left - caja.left - relleno
        : centro(r) - centro(caja);
      if (uno) destino = k;
      pista.scrollBy({ left: delta, behavior: reducido ? 'instant' : 'smooth' });
    };
    const turno = () => (destino >= 0 ? destino : actual());

    /* Cada numero se escribe solo si cambia: esto corre en cada cuadro del
       scroll, y reescribir un valor igual obliga a recalcular estilos. */
    const puesto = {};
    const poner = (nombre, valor) => {
      if (puesto[nombre] === valor) return;
      puesto[nombre] = valor;
      caja.style.setProperty(nombre, valor);
    };

    let marcado = -1;
    const pintar = () => {
      const items = visibles();
      const primera = items[0] && items[0].getBoundingClientRect();
      const ultima = items.length && items[items.length - 1].getBoundingClientRect();
      if (uno && items.length) {
        poner('--carril-ini', Math.max(0, (pista.clientWidth - primera.width) / 2).toFixed(1) + 'px');
        poner('--carril-fin', Math.max(0, (pista.clientWidth - ultima.width) / 2).toFixed(1) + 'px');
      }
      const sobra = uno
        ? items.length > 1
        : items.length > 1 && ultima.right - primera.left > pista.clientWidth + 2;
      caja.classList.toggle('is-desborda', sobra);
      antes.hidden = despues.hidden = puntos.hidden = !sobra;
      if (!sobra) {
        if (uno) items.forEach((el) => { el.style.opacity = ''; });
        return;
      }
      if (!uno) {
        const masAncha = items.reduce((m, el) => Math.max(m, el.getBoundingClientRect().width), 0);
        caja.style.setProperty('--carril-centro', Math.max(0, (pista.clientWidth - masAncha) / 2).toFixed(1) + 'px');
      }
      if (puntos.children.length !== items.length) {
        puntos.replaceChildren(...items.map(() => d.createElement('span')));
        marcado = -1;
      }
      antes.setAttribute('aria-disabled', String(pista.scrollLeft <= 2));
      despues.setAttribute('aria-disabled', String(pista.scrollLeft >= tope() - 2));
      const i = actual();
      /* Solo se toca la de turno. Las vecinas siguen ahi, a los costados,
         aunque el velo las haga invisibles: un dedo que apuntaba a la flecha
         y caia un poco al lado —o que el navegador acercaba al enlace mas
         grande— abria la tarjeta que no se ve. */
      items.forEach((el, k) => el.classList.toggle('is-actual', k === i));
      if (i !== marcado) {
        [...puntos.children].forEach((p, k) => p.classList.toggle('is-on', k === i));
        marcado = i;
      }
      if (!uno) return;

      /* LAS DE AL LADO SE FUNDEN. Cada pieza mira hacia que lado del centro
         esta y cuanto le falta a su vecina de ese lado para llegar: a la
         vecina en el centro, ella en cero; ella en el centro, entera. Primero
         se mide todo y despues se escribe, para no medir y pintar a saltos.
         Los medios pixeles del iman dejaban un 0.001: en los extremos se
         redondea a cero o a entera. */
      const c = centro(pista.getBoundingClientRect());
      const centros = items.map((el) => centro(el.getBoundingClientRect()));
      items.forEach((el, k) => {
        const lejos = centros[k] - c;
        const vecina = lejos < 0 ? centros[k + 1] : centros[k - 1];
        const paso = vecina === undefined ? Infinity : Math.abs(vecina - centros[k]);
        const o = Math.max(0, 1 - Math.abs(lejos) / paso);
        el.style.opacity = o < .02 ? '0' : o > .98 ? '1' : o.toFixed(3);
      });
      /* Las flechas se arriman a la pieza de turno (CSS): en una pantalla
         ancha, pegadas a los cantos, quedaban a media pantalla del video. */
      poner('--carril-actual', items[i].getBoundingClientRect().width.toFixed(1) + 'px');
    };

    /* Los extremos se miran en el momento, no en el atributo: si el ultimo
       repintado no llego, la flecha se quedaria apagada con sitio para ir.
       De una en una se cuenta por piezas, desde la que ya va de camino. */
    antes.addEventListener('click', () => {
      if (uno) { const i = turno(); if (i > 0) ir(i - 1); return; }
      if (pista.scrollLeft > 2) ir(actual() - 1);
    });
    despues.addEventListener('click', () => {
      if (uno) { const i = turno(); if (i < visibles().length - 1) ir(i + 1); return; }
      if (pista.scrollLeft < tope() - 2) ir(actual() + 1);
    });

    /* ARRASTRAR DESDE LA FLECHA. Un boton no es la fila: el dedo que empieza
       encima de una flecha no desliza nada, y en un movil las dos ocupan un
       tercio del ancho de la pantalla. Aqui el arrastre se recoge y se le
       pasa a la fila, para que el gesto valga desde cualquier punto.

       Se decide en los primeros pixeles: menos de seis es un toque —y
       entonces la flecha hace lo suyo, saltar de tarjeta—; mas es un
       arrastre, y el clic que llega despues de soltar se tira, o el carril
       saltaria ademas una tarjeta.

       De una en una el iman se suelta mientras dura el arrastre —si no,
       cada pixel que se mueve a mano lo devolveria a su sitio— y al soltar
       se decide como el dedo en la fila: pasados 40px, la de al lado; si no,
       la misma. El iman vuelve cuando la pieza ya llego. */
    const soltarIman = () => {
      const listo = () => caja.classList.remove('is-arrastre');
      pista.addEventListener('scrollend', listo, { once: true });
      setTimeout(listo, 700);
    };
    [antes, despues].forEach((flecha) => {
      let x0 = null;
      let desde = 0;
      let desdeI = 0;
      let arrastro = false;
      flecha.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        x0 = e.clientX; desde = pista.scrollLeft; arrastro = false;
      });
      flecha.addEventListener('pointermove', (e) => {
        if (x0 === null) return;
        const dx = e.clientX - x0;
        if (!arrastro) {
          if (Math.abs(dx) < 6) return;
          arrastro = true;
          try { flecha.setPointerCapture(e.pointerId); } catch {}
          if (uno) { desdeI = turno(); caja.classList.add('is-arrastre'); }
        }
        pista.scrollLeft = desde - dx;
      });
      const soltar = (e) => {
        if (uno && arrastro && x0 !== null) {
          const dx = e.clientX - x0;
          ir(Math.abs(dx) > 40 ? desdeI - Math.sign(dx) : desdeI);
          soltarIman();
        }
        x0 = null;
      };
      flecha.addEventListener('pointerup', soltar);
      flecha.addEventListener('pointercancel', () => {
        if (uno && arrastro) { ir(desdeI); soltarIman(); }
        x0 = null; arrastro = false;
      });
      flecha.addEventListener('click', (e) => {
        if (!arrastro) return;
        arrastro = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }, true);
    });

    /* LA RUEDA, VENGA COMO VENGA. Un raton de rueda no tiene lado: sin esto
       la fila quedaba muerta en escritorio, porque la rueda vertical se la
       quedaba el salto entre pantallas. Y el gesto lateral del trackpad
       tampoco valia: el navegador lo desplazaba y el iman lo devolvia al
       sitio en el mismo suspiro, asi que la fila temblaba y se quedaba donde
       estaba. Los dos empujones se recogen aqui y se aplican igual —tal cual,
       pixel por pixel—, y asi la fila responde lo mismo en las tres pantallas
       y con cualquier cacharro.

       Mientras al carril le quede recorrido, el empujon es suyo y no sale de
       aqui (`stopPropagation`, o las diapositivas contarian el mismo gesto).
       Al llegar al extremo se suelta: la pagina sigue a lo suyo.

       DE UNA EN UNA, UN GESTO ES UNA PIEZA. Un trackpad manda decenas de
       empujones por gesto, y la inercia sigue mandando despues de levantar
       los dedos: pasados 40px se salta a la de al lado y el resto del gesto
       se traga, hasta un cuarto de segundo de calma. Si no, un solo deslizar
       recorria media fila. */
    let enGesto = false;
    let suma = 0;
    let calma = 0;
    pista.addEventListener('wheel', (e) => {
      const lateral = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const bruto = lateral ? e.deltaX : e.deltaY;
      const dx = e.deltaMode === 1 ? bruto * 16
               : e.deltaMode === 2 ? bruto * pista.clientWidth
               : bruto;
      if (uno) {
        clearTimeout(calma);
        calma = setTimeout(() => { enGesto = false; suma = 0; }, 250);
        if (enGesto) { e.preventDefault(); e.stopPropagation(); return; }
        const i = turno();
        const puede = (dx > 0 && i < visibles().length - 1) || (dx < 0 && i > 0);
        if (!puede) { suma = 0; return; }
        e.preventDefault();
        e.stopPropagation();
        suma += dx;
        if (Math.abs(suma) >= 40) {
          enGesto = true;
          ir(i + Math.sign(suma));
        }
        return;
      }
      const max = tope();
      const puede = (dx > 0 && pista.scrollLeft < max - 2) || (dx < 0 && pista.scrollLeft > 2);
      if (!puede) return;
      e.preventDefault();
      e.stopPropagation();
      pista.scrollBy({ left: dx, behavior: 'auto' });
    }, { passive: false });

    /* Un cuadro por tanda de scroll, y un reloj de respaldo por si los cuadros
       no llegan (una pestaña en segundo plano los frena). */
    let cuadro = 0;
    let reloj = 0;
    const pronto = () => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(pintar);
      clearTimeout(reloj);
      reloj = setTimeout(pintar, 120);
    };
    pista.addEventListener('scroll', pronto, { passive: true });
    /* El scroll suave se detiene sin avisar; al terminar, se repinta por si
       el ultimo cuadro quedo a medias. Y la pieza a la que se iba ya llego:
       desde aqui se cuenta otra vez por lo que se ve. El reloj es para los
       navegadores sin `scrollend`. */
    let quieta = 0;
    const llego = () => { destino = -1; };
    pista.addEventListener('scroll', () => { clearTimeout(quieta); quieta = setTimeout(llego, 200); }, { passive: true });
    pista.addEventListener('scrollend', () => { llego(); pintar(); });
    if ('ResizeObserver' in window) new ResizeObserver(pronto).observe(pista);
    /* El filtro esconde casas: cambia cuantas hay y cuanto mide la fila. */
    new MutationObserver(pronto).observe(pista, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    addEventListener('load', pintar);
    pintar();
  });
}

/* ---------- Diapositivas: el scroll que pesa -----------------

   ESTO NO ES `scroll-snap`. Snap es gradual y con iman: sigues arrastrando
   la pagina pixel a pixel y al soltar te acerca al borde mas cercano. Aqui
   el scroll CUESTA —hay que empujar hasta pasar un umbral, y mientras tanto
   la pagina cede un poco y vuelve— y cuando por fin cede, cambia la seccion
   ENTERA de una, con sus entradas escribiendose otra vez.

   POR QUE ESTA LLENO DE PUERTAS. Quedarse con la rueda del raton es de las
   cosas que mas facil rompen una pagina: deja contenido inalcanzable si una
   seccion no cabe, pelea con el dedo en un movil, y se lleva por delante el
   teclado y el buscar-en-pagina. Asi que solo entra donde no puede hacer
   daño, y en cuanto una condicion falla la pagina vuelve a ser normal:

     - raton de verdad y pantalla ancha. En tactil no se activa nunca.
     - TODAS las secciones caben enteras en la ventana. Si una no cabe se
       apaga entero: no se puede saltar por encima de lo que no se ve.
     - hacen falta al menos dos paradas, o no hay nada que saltar.
     - quien pide menos movimiento no lo tiene.
     - el teclado sigue mandando, con las teclas de siempre.
     - el gesto lateral se deja pasar: hay carruseles que lo usan.
     - una pantalla puede pedir que aqui no se salte (`data-libre`): dentro
       de ella el scroll es el de siempre. Es para las que miden mas de una
       ventana a proposito, porque el recorrido ES la animacion —el paramo
       de «caminar ligero»—. Deja dos paradas, su principio y su final, y
       entre las dos manda el dedo.

   LAS SECCIONES CORTAS SE JUNTAN CON LA SIGUIENTE. En proyectos hay una
   cinta de 122px; convertirla en diapositiva propia dejaria al visitante
   mirando una tira con setecientos pixeles de vacio debajo. Mientras la
   suma quepa en la ventana, viajan juntas.

   LAS ENTRADAS NO SE REPROGRAMAN. `[data-lift]` ya usa un observador que se
   rearma al salir y al entrar, asi que al aterrizar en una seccion sus
   piezas vuelven a escribirse solas. Aqui no hay que tocar nada. */
function initDiapositivas() {
  const main = d.querySelector('main');
  if (!main) return;
  /* La puerta del puntero ya no esta. Antes se pedia raton porque en movil
     las secciones eran mas altas que la ventana y quedarse con el dedo era
     dejar contenido inalcanzable. Ahora TODAS miden una ventana exacta, asi
     que no hay nada debajo que rescatar y el gesto vale igual en las tres
     pantallas. La red de seguridad de abajo —si algo no cabe, esto se
     apaga— sigue siendo la que manda. */
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const RESISTENCIA = 180;   /* cuanto hay que empujar para que ceda */
  const CEDE = 18;           /* cuanto se mueve mientras la empujas */
  const VIAJE = 520;         /* lo que tarda el salto, en ms */
  const CALMA = 170;         /* sin rueda tanto rato, el esfuerzo se relaja */

  let paradas = [];
  /* Los tramos donde el salto se aparta: [principio, final] de cada pantalla
     libre, en coordenadas de pagina. */
  let libres = [];
  let indice = 0;
  let volando = false;
  let esfuerzo = 0;
  let relojCalma = 0;

  /* Donde puede pararse la pagina. Se recalcula al cambiar de tamaño porque
     el texto refluye y una seccion que cabia deja de caber. */
  function armar() {
    paradas = [];
    const max = d.documentElement.scrollHeight - innerHeight;
    if (max < 40) return;

    /* EL HERO CUENTA DOBLE, O NO. En movil y tablet son dos pantallas —lo que
       cabe en la ventana y la hoja de hueso— y en escritorio una sola, porque
       alli la hoja va al lado del nombre. Preguntarselo al DOM y no al ancho:
       en escritorio el envoltorio de la primera lleva `display: contents` y no
       genera caja, asi que mide cero. Si las dos mitades miden, son dos
       pantallas; si no, el hero entero es una.

       Sin esto el hero entraba como UN hijo de dos ventanas de alto, pasaba de
       largo la comprobacion de «todo cabe» y apagaba el modulo en movil. */
    const pantallas = [];
    [...main.children].forEach((el) => {
      const mitades = [...el.querySelectorAll(':scope > .hero__first, :scope > .hero__panel')]
        .filter((p) => p.getBoundingClientRect().height > 8);
      if (mitades.length >= 2) { mitades.forEach((p) => pantallas.push(p)); return; }
      pantallas.push(el);
    });

    const grupos = [];
    libres = [];
    pantallas.forEach((el) => {
      const c = el.getBoundingClientRect();
      if (c.height < 8) return;                      /* lo que no se ve no cuenta */
      const arriba = c.top + scrollY;
      /* LA PANTALLA LIBRE no se junta con nadie ni se mide contra la ventana:
         es alta a proposito. Pone parada en su principio y en su final —el
         punto donde deja de estar pegada— y entre los dos el salto no entra. */
      if (el.hasAttribute('data-libre')) {
        const final = arriba + c.height - innerHeight;
        grupos.push({ arriba: arriba, alto: innerHeight });
        if (final > arriba + 40) {
          grupos.push({ arriba: final, alto: innerHeight });
          libres.push([arriba, final]);
        }
        return;
      }
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.alto + c.height <= innerHeight) { ultimo.alto += c.height; return; }
      grupos.push({ arriba: arriba, alto: c.height });
    });

    /* La regla dura: si algo no cabe, aqui no se salta nada. */
    if (grupos.some((g) => g.alto > innerHeight + 8)) return;

    const crudas = grupos.map((g) => Math.max(0, Math.min(Math.round(g.arriba), max)));
    /* El recorte contra el final repite paradas; dos a menos de 40px son la
       misma parada. */
    paradas = crudas.filter((p, i) => i === 0 || p - crudas[i - 1] > 40);
    if (paradas.length < 2) paradas = [];
  }

  /* Dentro de un tramo libre el scroll es del navegador. Se mira con la
     direccion: parados en el canto de arriba y bajando, el tramo es nuestro;
     parados en el de abajo y bajando, ya no —ahi vuelve a saltar—. */
  function libre(dir) {
    return libres.some(([a, b]) => (dir > 0
      ? scrollY >= a - 2 && scrollY < b - 2
      : scrollY > a + 2 && scrollY <= b + 2));
  }

  function cede(px) {
    main.style.translate = px ? '0 ' + px.toFixed(1) + 'px' : '';
  }

  /* SEGURO CONTRA UN RELOJ PARADO. `requestAnimationFrame` no corre en una
     pestaña de fondo, asi que un salto empezado justo antes de cambiar de
     pestaña se queda a medias y `volando` no se apaga nunca: al volver, la
     rueda estaria muerta. Esto lo desatasca pase lo que pase. */
  let relojSeguro = 0;
  /* Cada vuelo lleva numero. Si empieza otro, el anterior se calla al mirar
     el suyo: sin esto, dos bucles de fotogramas se pelean por la barra de
     scroll y la pagina tiembla entre dos destinos. */
  let vuelo = 0;

  function volar(destino) {
    const mio = ++vuelo;
    volando = true;
    cede(0);
    clearTimeout(relojSeguro);
    /* Generoso a proposito. Antes eran 520+600 y en una pantalla lenta el
       seguro saltaba A MITAD del vuelo: desbloqueaba la rueda con el viaje sin
       terminar y un solo empujon se comia dos secciones. El seguro es para un
       reloj PARADO, no para uno lento. */
    relojSeguro = setTimeout(() => {
      if (mio !== vuelo) return;
      volando = false; esfuerzo = 0;
    }, VIAJE + 4000);
    const desde = scrollY;
    const tramo = destino - desde;
    const t0 = performance.now();
    /* Sale rapido y aterriza suave: es lo que hace que se lea como un cambio
       de diapositiva y no como un scroll con prisa. */
    const suave = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const paso = (ahora) => {
      if (mio !== vuelo) return;               /* otro tomo el relevo */
      const p = Math.min(1, (ahora - t0) / VIAJE);
      scrollTo({ top: desde + tramo * suave(p), behavior: 'instant' });
      if (p < 1) { requestAnimationFrame(paso); return; }
      esfuerzo = 0;
      clearTimeout(relojSeguro);
      /* Un respiro antes de aceptar el siguiente empujon: sin esto, la
         inercia de un trackpad encadena tres secciones de un gesto. */
      setTimeout(() => { volando = false; }, 140);
    };
    requestAnimationFrame(paso);
  }

  function saltar(dir) {
    const siguiente = indice + dir;
    if (siguiente < 0 || siguiente >= paradas.length) return false;
    indice = siguiente;
    volar(paradas[indice]);
    return true;
  }

  addEventListener('wheel', (e) => {
    if (paradas.length < 2) return;                       /* pagina normal */
    if (d.querySelector('dialog[open]') || openSheets.length) return;   /* un visor o una hoja abierta mandan */
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;  /* gesto lateral, suyo es */
    if (libre(e.deltaY)) return;                          /* tramo libre: scroll normal */
    /* En la ultima parada hacia abajo —o en la primera hacia arriba— no hay
       adonde saltar: se suelta la rueda, y asi la pagina puede llegar al pie
       en vez de quedarse trabada contra el final. */
    const haciaDonde = e.deltaY > 0 ? 1 : -1;
    if (indice + haciaDonde < 0 || indice + haciaDonde >= paradas.length) return;
    e.preventDefault();
    if (volando) return;

    /* La rueda mide en lineas o en paginas segun el raton; sin normalizar,
       el umbral significa una cosa distinta en cada maquina. */
    const dy = e.deltaMode === 1 ? e.deltaY * 16
             : e.deltaMode === 2 ? e.deltaY * innerHeight
             : e.deltaY;
    esfuerzo += dy;
    clearTimeout(relojCalma);
    relojCalma = setTimeout(() => { esfuerzo = 0; cede(0); }, CALMA);

    const dir = esfuerzo > 0 ? 1 : -1;
    if (indice + dir < 0 || indice + dir >= paradas.length) { cede(0); return; }

    if (Math.abs(esfuerzo) >= RESISTENCIA) { saltar(dir); return; }
    cede(-dir * CEDE * (Math.abs(esfuerzo) / RESISTENCIA));
  }, { passive: false });

  /* El teclado no se toca por gusto: si la rueda salta secciones y las
     flechas siguen desplazando pixel a pixel, la pagina tiene dos verdades. */
  addEventListener('keydown', (e) => {
    if (paradas.length < 2 || volando) return;
    if (d.querySelector('dialog[open]') || openSheets.length) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    /* Espacio sobre un boton lo pulsa («Ver todos», las fichas): no se roba para saltar de pantalla */
    if (e.key === ' ' && t && /^(BUTTON|SUMMARY)$/.test(t.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    let hecho = false;
    const abajo = e.key === 'PageDown' || e.key === 'ArrowDown' || e.key === ' ';
    const arriba = e.key === 'PageUp' || e.key === 'ArrowUp';
    if ((abajo || arriba) && libre(abajo ? 1 : -1)) return;
    if (abajo) hecho = saltar(1);
    else if (arriba) hecho = saltar(-1);
    else if (e.key === 'Home') { indice = 0; volar(paradas[0]); hecho = true; }
    else if (e.key === 'End') { indice = paradas.length - 1; volar(paradas[indice]); hecho = true; }
    if (hecho) e.preventDefault();
  });

  /* Si la pagina se mueve por su cuenta —un ancla, el buscar-en-pagina, la
     barra lateral— hay que volver a saber en que parada estamos, o el
     siguiente empujon salta desde el sitio equivocado. */
  addEventListener('scroll', () => {
    if (volando || paradas.length < 2) return;
    let mejor = 0;
    let corta = Infinity;
    paradas.forEach((p, i) => {
      const dist = Math.abs(p - scrollY);
      if (dist < corta) { corta = dist; mejor = i; }
    });
    indice = mejor;
  }, { passive: true });

  /* EL DEDO. Mismo modelo que la rueda: se acumula el arrastre, la pagina
     cede mientras empujas y salta al pasar el umbral.

     El umbral se mide contra el ALTO DE LA VENTANA y no en pixeles fijos:
     un pulgar recorre una fraccion parecida de la pantalla en un movil y en
     una tablet, pero no la misma distancia. Con un numero fijo, en tablet
     costaria la mitad.

     `preventDefault` en `touchmove` es lo que apaga el scroll nativo, y por
     eso el oyente no puede ser pasivo. Si no hay paradas se sale ANTES de
     llamarlo: con la pagina normal, el dedo es del navegador.

     EL GESTO LATERAL NO ES SUYO. Aqui se cancelaba cualquier arrastre, tambien
     el de lado, y en movil las filas que se deslizan —las casas, las piezas—
     no respondian al pulgar: el scroll horizontal nunca llegaba a empezar. Se
     decide en el primer movimiento: si va mas de lado que de arriba abajo, el
     dedo se suelta y el navegador desliza la fila. Sobre una fila deslizable
     basta con que vaya casi igual de lado. Y dentro de una hoja abierta —la
     de las piezas— el dedo es de la hoja. */
  let dedoY = 0;
  let dedoX = 0;
  let dedoActivo = false;
  let decidido = false;

  addEventListener('touchstart', (e) => {
    if (paradas.length < 2 || volando || e.touches.length !== 1) { dedoActivo = false; return; }
    if (openSheets.length || (e.target.closest && e.target.closest('[aria-modal="true"], .video-panel'))) { dedoActivo = false; return; }
    dedoActivo = true;
    decidido = false;
    dedoY = e.touches[0].clientY;
    dedoX = e.touches[0].clientX;
    esfuerzo = 0;
  }, { passive: true });

  addEventListener('touchmove', (e) => {
    if (!dedoActivo || paradas.length < 2) return;
    if (!decidido) {
      const dx = Math.abs(e.touches[0].clientX - dedoX);
      const dy = Math.abs(e.touches[0].clientY - dedoY);
      const enFila = e.target.closest && e.target.closest('[data-carril], [data-riel], .faxis__chips, [data-estanteria-ventana]');
      if (dx > dy || (enFila && dx * 1.5 >= dy && dx > 0)) { dedoActivo = false; return; }
      /* El dedo baja cuando la pagina sube: el signo se mira al reves. */
      if (libre(dedoY - e.touches[0].clientY)) { dedoActivo = false; return; }
      decidido = true;
    }
    e.preventDefault();
    if (volando) return;
    esfuerzo = dedoY - e.touches[0].clientY;
    const umbral = Math.max(70, innerHeight * 0.12);
    const dir = esfuerzo > 0 ? 1 : -1;
    if (indice + dir < 0 || indice + dir >= paradas.length) { cede(0); return; }
    if (Math.abs(esfuerzo) >= umbral) { dedoActivo = false; saltar(dir); return; }
    cede(-dir * CEDE * (Math.abs(esfuerzo) / umbral));
  }, { passive: false });

  addEventListener('touchend', () => {
    dedoActivo = false;
    if (!volando) { esfuerzo = 0; cede(0); }
  }, { passive: true });

  let relojMedida = 0;
  /* Al cambiar el tamaño, o cuando una pantalla avisa de que cambio de alto
     (`jl:medir`: la ficha «Seguir leyendo» de la biblioteca al aparecer o irse). */
  const remedir = () => {
    clearTimeout(relojMedida);
    relojMedida = setTimeout(() => { cede(0); armar(); }, 200);
  };
  addEventListener('resize', remedir);
  addEventListener('jl:medir', remedir);

  /* Se mide despues de que las entradas hayan colocado todo: medir antes es
     medir una pagina que todavia no existe. */
  setTimeout(armar, 400);
  addEventListener('load', () => setTimeout(armar, 200));
}

/* ---------- Los videos: el visor ----------------------------
   Una tarjeta con `data-pieza` abre el <dialog> del visor con su video. Las
   que dicen «pronto» no llevan `data-pieza`: su `data-soon` lo explica.

   EL VIDEO SE PONE AL ABRIR Y SE QUITA AL CERRAR. En la tarjeta solo hay
   una portada; el <video> no existe hasta que alguien lo pide, asi que una
   pagina con quince piezas no descarga ninguna. Y al cerrar se borra: un
   video pausado sigue ocupando la conexion, y uno que se queda sonando
   detras de la pagina es lo peor que puede pasar aqui.

   Las flechas —y las del teclado— pasan a la pieza de al lado dentro de la
   misma pagina. Con una sola pieza no se enseñan. */
function initPiezas() {
  const visor = d.getElementById('visor');
  if (!visor || typeof visor.showModal !== 'function') return;
  const tarjetas = [...d.querySelectorAll('[data-pieza]')];
  if (!tarjetas.length) return;

  const pantalla = visor.querySelector('[data-visor-pantalla]');
  const titulo = visor.querySelector('[data-visor-titulo]');
  const forma = visor.querySelector('[data-visor-forma]');
  const dura = visor.querySelector('[data-visor-duracion]');
  const antes = visor.querySelector('[data-visor-antes]');
  const despues = visor.querySelector('[data-visor-despues]');
  const icono = (o) => visor.querySelector(`[data-icono="${o}"]`)?.innerHTML || '';
  let actual = -1;
  let origen = null;
  let lista = tarjetas;                    /* las que el filtro deja a la vista */

  const poner = (i) => {
    actual = (i + lista.length) % lista.length;
    const c = lista[actual].dataset;
    visor.classList.toggle('visor--vertical', c.orientacion === 'vertical');
    visor.classList.toggle('visor--horizontal', c.orientacion !== 'vertical');
    /* La marca, si el carril mezcla casas y el titulo no la dice ya. */
    titulo.textContent = c.marca && !c.titulo.includes(c.marca) ? `${c.titulo} · ${c.marca}` : c.titulo;
    forma.innerHTML = icono(c.orientacion) + '<span></span>';
    forma.lastChild.textContent = c.forma;
    dura.textContent = c.duracion;

    pantalla.replaceChildren();
    if (c.youtube) {
      const f = d.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.youtube)}?autoplay=1&rel=0&playsinline=1`;
      f.title = c.titulo;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      pantalla.appendChild(f);
    } else {
      const v = d.createElement('video');
      v.src = c.video;
      v.poster = c.poster;
      v.controls = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.setAttribute('aria-label', c.titulo);
      pantalla.appendChild(v);
      /* Con sonido si el navegador lo deja —vino de un toque—; si no,
         arranca en silencio y los controles estan ahi para subirlo. */
      v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    }
  };

  const abrir = (i) => {
    origen = d.activeElement;
    poner(i);
    const varias = lista.length > 1;
    antes.hidden = despues.hidden = !varias;
    visor.showModal();
    lockScroll(true);
  };

  tarjetas.forEach((t) => t.addEventListener('click', () => {
    lista = tarjetas.filter((x) => !x.closest('[hidden]'));
    abrir(Math.max(0, lista.indexOf(t)));
  }));
  /* Las portadas de la cabecera de Trabajos (AbanicoTrabajos.astro) abren la pieza
     cuyo id dicen en `data-abre-pieza`. Se compara con el `data-pieza-id` de cada
     tarjeta (texto contra texto: nunca como selector). Si el filtro la
     esconde, se abre sobre la lista entera. No son tarjetas del carril, asi que no
     cuentan para siguiente / anterior. */
  d.querySelectorAll('[data-abre-pieza]').forEach((b) => b.addEventListener('click', () => {
    const t = tarjetas.find((x) => x.dataset.piezaId === b.getAttribute('data-abre-pieza'));
    if (!t) return;
    lista = tarjetas.filter((x) => !x.closest('[hidden]'));
    if (!lista.includes(t)) lista = tarjetas;
    abrir(lista.indexOf(t));
  }));
  visor.querySelector('[data-visor-cerrar]').addEventListener('click', () => visor.close());
  antes.addEventListener('click', () => poner(actual - 1));
  despues.addEventListener('click', () => poner(actual + 1));
  /* Pulsar fuera del video —en el velo— cierra. El <dialog> ocupa la
     pantalla entera, asi que «fuera» es el propio dialogo o su marco. */
  visor.addEventListener('click', (e) => {
    if (e.target === visor || e.target.classList.contains('visor__marco')) visor.close();
  });
  visor.addEventListener('keydown', (e) => {
    if (lista.length < 2) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); poner(actual - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); poner(actual + 1); }
  });
  visor.addEventListener('close', () => {
    pantalla.replaceChildren();
    lockScroll(false);
    if (origen && origen.focus) origen.focus();
  });
}

/* LA BUSQUEDA DEL HERO DE RECURSOS (components/BuscarLibros.astro). Busca lo escrito en
   los lomos de la estanteria de «Libros»: cada uno lleva su indice (`data-buscar`,
   armado al compilar, sin acentos ni mayusculas) y aqui solo se compara
   (scripts/biblioteca.js → coincide). Baja hasta la estanteria, trae la bahia del
   primero que encaja y le da el foco: el lector de pantalla dice su nombre, y se ve
   con su aro y subido; la region `role="status"` (que ya esta en la pagina, vacia)
   dice cual es de cuantos («1 de 3»). Enviarla otra vez con lo mismo pasa al siguiente.
   Si ninguno encaja, lo dice debajo del cuadro y en esa misma region, sin repetir lo
   escrito; al volver a escribir, se borra. Vacio, solo baja a la estanteria.

   LO ESCRITO ES TEXTO Y NADA MAS: se compara con `includes` y se tira; no va a
   ningun selector, ni a la direccion, ni se guarda. Sin estanteria, el formulario
   hace lo de siempre: lleva a #biblioteca. */
function initBuscarHero() {
  const form = d.querySelector('[data-hero-buscar]');
  if (!form) return;
  const nada = d.querySelector('[data-hero-nada]');
  const estado = d.querySelector('[data-hero-estado]');
  const decir = (texto) => { if (estado) estado.textContent = texto; };
  let ultima = null, vez = -1;
  const campoHero = form.querySelector('input');
  if (campoHero) campoHero.addEventListener('input', () => { if (nada) nada.hidden = true; decir(''); });
  form.addEventListener('submit', (e) => {
    const seccion = d.querySelector('[data-biblioteca]');
    if (!seccion) return;
    e.preventDefault();
    const campo = form.querySelector('input');
    const q = campo ? campo.value : '';
    const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lomos = [...seccion.querySelectorAll('.libro-item[data-buscar]')];
    const quedan = normalizar(q) ? lomos.filter((li) => coincide(q, li.getAttribute('data-buscar'))) : [];
    const sinNada = !!normalizar(q) && !quedan.length;
    if (nada) nada.hidden = !sinNada;
    decir(sinNada ? t('lib.search.none') : '');
    if (sinNada) return;
    seccion.scrollIntoView({ behavior: calma ? 'auto' : 'smooth', block: 'start' });
    if (!quedan.length) { ultima = null; return; }
    const clave = normalizar(q);
    vez = clave === ultima ? (vez + 1) % quedan.length : 0;
    ultima = clave;
    const enlace = quedan[vez].querySelector('a[data-libro]');
    if (!enlace) return;
    estanteria.irALibro(enlace.getAttribute('data-libro'));
    enlace.focus({ preventScroll: true });
    if (quedan.length > 1) decir(t('lib.search.pos').replace('{i}', String(vez + 1)).replace('{n}', String(quedan.length)));
  });
}

/* ---------- Las respuestas de siempre, tachadas en bucle ----

   Cuando la correccion de una pregunta trae varias respuestas de siempre,
   van pasando en el mismo sitio, una detras de otra y siempre tachadas,
   mientras la buena se queda al lado: caen todas las de siempre, y la que
   falta no cambia.

   LA CAJA SIGUE A LA PALABRA DE TURNO. Apiladas en una celda, la caja medía
   lo que la mas larga, y con una corta quedaba un hueco antes de la nota.
   Ahora se le da el ancho de la que se ve, y la nota se desliza. Si la mas
   larga no cabe junto a la nota, la nota se va a su propio renglon para
   siempre (`corrige--apilada`): con unas cabria y con otras no, y la ficha
   saltaria en cada vuelta. Se mide al cargar, al cambiar de tamaño —tambien
   cuando una pestaña escondida se abre— y cuando llegan las letras.

   SOLO SE MUEVE LO QUE SE VE. Fuera de la ventana, o en una pestaña
   escondida, se para; al volver, sigue por donde iba.

   SE PARA SI TE DETIENES EN ELLA. Un texto que cambia solo y no termina es
   lo que las pautas de accesibilidad piden poder detener: con el raton o el
   foco encima de la ficha se queda quieto. Con el movimiento reducido no se
   mueve nunca: se ve la primera, la elegida a proposito. */
function initTachones() {
  const preguntas = [...d.querySelectorAll('.pregunta--ciclo')];
  if (!preguntas.length) return;

  const opciones = (p) => [...p.querySelectorAll('.corrige__tacha')];
  const ancho = (el) => el.getBoundingClientRect().width;

  const ajustar = (p) => {
    const fila = p.querySelector('.corrige');
    const caja = p.querySelector('.corrige__palabra');
    const nota = p.querySelector('.corrige__nota');
    if (!fila || !caja || !nota || !fila.clientWidth) return;   // escondida: se mide al abrirse
    const ws = opciones(p);
    const texto = d.createRange();
    texto.selectNodeContents(nota);
    const hueco = parseFloat(getComputedStyle(fila).columnGap) || 0;
    const mayor = Math.max(...ws.map(ancho));
    fila.classList.toggle('corrige--apilada', mayor + hueco + texto.getBoundingClientRect().width > fila.clientWidth);
    const deTurno = ws.find((w) => w.classList.contains('is-on')) || ws[0];
    caja.style.width = Math.ceil(ancho(deTurno)) + 'px';
  };

  preguntas.forEach(ajustar);
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver((entries) => entries.forEach((e) => ajustar(e.target.closest('.pregunta'))));
    preguntas.forEach((p) => ro.observe(p.querySelector('.corrige')));
  }
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => preguntas.forEach(ajustar));

  if (!('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const PASO = 1800;     // lo que se queda cada respuesta tachada
  const relojes = new Map();
  const quietas = new Set();

  const avanzar = (p) => {
    if (quietas.has(p)) return;
    const ws = opciones(p);
    const j = (ws.findIndex((w) => w.classList.contains('is-on')) + 1) % ws.length;
    ws.forEach((w, k) => w.classList.toggle('is-on', k === j));
    ajustar(p);
  };
  const andar = (p) => {
    ajustar(p);
    if (!relojes.has(p)) relojes.set(p, setInterval(() => avanzar(p), PASO));
  };
  const parar = (p) => { clearInterval(relojes.get(p)); relojes.delete(p); };

  preguntas.forEach((p) => {
    const zona = p.closest('.hcard, .proposito') || p;
    const quieta = () => quietas.add(p);
    const suelta = () => {
      if (!zona.matches(':hover') && !zona.contains(d.activeElement)) quietas.delete(p);
    };
    zona.addEventListener('pointerenter', quieta);
    zona.addEventListener('pointerleave', suelta);
    zona.addEventListener('focusin', quieta);
    /* El foco sale antes de llegar a donde va: se mira en la vuelta
       siguiente, cuando ya se sabe si se quedo dentro de la ficha. */
    zona.addEventListener('focusout', () => setTimeout(suelta, 0));
  });

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? andar(e.target) : parar(e.target)));
  }, { threshold: 0.05 });
  preguntas.forEach((p) => io.observe(p));
}

/* ---------- El camino: los años en la niebla ----------------

   En la linea de tiempo de la portada (Camino.astro) los años se ven
   borrosos y se aclaran al tocar el punto de la etapa o el propio año; otro
   toque los vuelve a velar. La niebla la pone este guion (`is-velado`) y no
   el HTML: sin guion no hay forma de aclararla, asi que no se pone. */
function initCamino() {
  d.querySelectorAll('.camino').forEach((camino) => {
    camino.classList.add('is-velado');
    /* La transicion entra despues de la niebla: si no, al cargar se veria a
       los años nublarse solos. Leer el ancho obliga a aplicar la niebla ya. */
    void camino.offsetWidth;
    camino.classList.add('is-listo');
    camino.addEventListener('click', (e) => {
      const toque = e.target.closest('.etapa__nodo, .etapa__cuando');
      const etapa = toque && toque.closest('.etapa');
      const nodo = etapa && etapa.querySelector('button.etapa__nodo');
      if (!nodo) return;                 /* «Hoy» no se vela */
      const abierta = etapa.classList.toggle('is-abierta');
      nodo.setAttribute('aria-expanded', String(abierta));
    });
  });
}

/* ---------- Entradas ----------------------------------------
   Dos comportamientos, no uno:

   .reveal     — las imagenes. Entran una vez y ahi se quedan.
   [data-lift] — los textos. Se levantan cada vez que vuelven a pasar
                 por la ventana, escalonados dentro de su propio bloque,
                 asi que cada scroll los vuelve a escribir.            */
function initReveal() {
  const settle = d.querySelectorAll('.reveal');
  const lift = d.querySelectorAll('[data-lift]');
  if (!settle.length && !lift.length) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;   // el CSS ya los muestra

  /* A partir de aqui el CSS esconde lo que va a entrar. Se pone aqui y no
     antes: si no hay observador que las descubra, no puede esconderlas.  */
  d.documentElement.classList.add('js-reveal');

  /* El escalonado se calcula una vez, por bloque padre: lo que va junto
     entra junto, en orden, y no de golpe. */
  const groups = new Map();
  lift.forEach((el) => {
    const key = el.closest('.hero__identity, .hero__panel, .about, .oferta--hueso, .page') || d.body;
    const i = groups.get(key) || 0;
    groups.set(key, i + 1);
    el.style.setProperty('--d', i * 90 + 'ms');
  });

  const once = new IntersectionObserver((entries, obs) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-visible');
      obs.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px 10% 0px', threshold: 0.01 });
  settle.forEach((el) => once.observe(el));

  /* Sin unobserve: al salir se rearman, y al volver se escriben otra vez. */
  const again = new IntersectionObserver((entries) => {
    entries.forEach((e) => e.target.classList.toggle('is-in', e.isIntersecting));
  }, { rootMargin: '0px 0px -2% 0px', threshold: 0.05 });
  lift.forEach((el) => again.observe(el));

  // Red de seguridad: nada puede quedarse invisible, pase lo que pase.
  setTimeout(() => {
    d.querySelectorAll('.reveal:not(.is-visible)').forEach((el) => {
      if (el.getBoundingClientRect().top < innerHeight * 1.5) el.classList.add('is-visible');
    });
    d.querySelectorAll('[data-lift]:not(.is-in)').forEach((el) => {
      const b = el.getBoundingClientRect();
      if (b.top < innerHeight && b.bottom > 0) el.classList.add('is-in');
    });
  }, 3000);
}

/* LA ALTURA DEL PIE, para que se deslice sobre el paramo.

   Cuando el paramo es lo ultimo de la pagina, la escena fija se suelta al
   llegar al final y SUBE lo que mide el pie: en una pantalla ancha eso dejaba
   al sujeto cortado contra la cabecera y «a la deriva», justo al terminar.
   La solucion es que el pie NO la empuje sino que se deslice por encima: se
   le da un margen negativo de su propia altura (base.css, «EL PIE SE DESLIZA
   SOBRE EL PARAMO») y la escena se queda quieta hasta el final. CSS no puede
   saber cuanto mide el pie —depende del ancho y del renglon que parta—, asi
   que se mide aqui y se deja en `--pie-h`. Sin JS, la variable no existe, el
   margen vale 0 y todo queda como estaba. */
function initPie() {
  const pie = d.querySelector('.site-footer');
  if (!pie || !d.querySelector('main > section.ligero:last-of-type')) return;
  const put = () => d.documentElement.style.setProperty('--pie-h', pie.offsetHeight + 'px');
  put();
  if ('ResizeObserver' in window) new ResizeObserver(put).observe(pie);
  else addEventListener('resize', put);
}
initPie();
initHeader();
initFieldGlow();
initNav();
initViewportLock();
initSocial();
initEnlace();
initRedes();
initAccounts();
initOrbit();
initLang();
initTema();
initSoon();
/* La estanteria de Recursos: el carrusel se baja solo en la pagina que lo tiene. Si no
   llega, la fila de bahias se desliza con su barra (`sin-carrusel` quita el aspecto de antes del script). */
{
  const caja = d.querySelector('[data-estanteria]');
  if (caja) {
    import('./estanteria.js')
      .then((m) => m.initEstanteria())
      .catch(() => {
        caja.classList.remove('is-js');
        caja.classList.add('sin-carrusel');
      });
  }
}
initGlossary();
initCovers();
initCurrent();
initCurtain();
initFilter();
initCarriles();
initPiezas();
initTachones();
initBuscarHero();
initCamino();
initReveal();
try { initDestacados(); } catch (err) { /* sin flechas, la fila se desliza con el dedo */ }
initDiapositivas();
/* Safari en iOS no aplica `:active` a nada si la pagina no escucha el
   tacto en ningun sitio: sin esto, la ficha se enciende al pulsarla en
   Android y no hace nada en un iPhone. Un oyente vacio y pasivo basta
   para que el sistema lo de por bueno; no corre codigo ni estorba al
   desplazamiento. */
d.addEventListener('touchstart', function () {}, { passive: true });

d.documentElement.classList.add('js-ready');
