/* /vista/ · EL LIBRO PRIVADO DEL TALLER.

   1. Lee el secreto de la direccion (#k=<43 letras>) y LO QUITA de la barra en el acto (replaceState): la barra y el
      historial de ESTA pestaña dejan de llevarlo, y no se copia sin querer ni sale en una captura. No borra lo que ya se
      copio ni el sitio donde se pego el enlace: por eso se comparte por un canal privado. Vive solo en esta variable.
   2. Le pregunta a la funcion de borde `vista` (supabase/functions/vista). Nunca habla con la base ni con el cajon directo.
   3. Si contesta, le da el libro al lector de Recursos (site.js, evento `lector:abrir`): el mismo giro, enlaces,
      sonido y lupa. Las imagenes llegan por direcciones firmadas que valen 5 minutos: se piden nuevas cada 4.
   4. Si la funcion dice 404 —mal escrito, vencido, apagado, desconocido—, se dice una sola cosa: «Este enlace ya no abre».
      Si NO contesta (sin red, tiempo agotado, un fallo del servidor, Supabase en pausa: un 5xx, un 540 o el CORS que
      no llega), se dice otra: «No pudimos conectar. Intenta de nuevo en un rato.», que no acusa al enlace, con un boton
      para intentarlo otra vez (plan freemium, F8). El secreto ya no esta en la barra: para reintentar se guarda en esta
      variable, y solo mientras el fallo sea de conexion (con un 404 se olvida). Si el aparato estaba sin red, al volver
      la red se intenta solo.

   Lo que llega de la funcion es dato ajeno: se revisa antes de dar nada al lector (medidas, direcciones, enlaces). */
import { leerConfig } from '../portal/config.js';
import { leerToken } from '../contenido/taller/Enlaces.js';
import { hojasSeguras, aperturaDeHojas, foliosDeHojas, lomoDeHojas, recursosDeHojas, tapasDeHojas, PAGINAS_MAX } from '../contenido/taller/PaginasEdicion.js';
import { recursosVisible, rutaDeRecursos } from './avisoRecursos.js';
import { preguntar } from './preguntar.js';
import { claveDeEnlace } from './marcadores.js';
import { limpiarFicha } from './ficha.js';
import { hashDeVista } from './destino.js';

/* Las direcciones firmadas valen 5 minutos (vista v3, nucleo.js → SEGUNDOS_URL): se piden nuevas cada 4 */
const RENOVAR_MS = 4 * 60 * 1000;

const caja = document.querySelector('[data-vista]');
const q = (s) => caja && caja.querySelector(s);

/* El mensaje va DENTRO de la region «status» (el lector de pantalla lo anuncia). Una sola cosa para todo 404;
   `red` es otra cosa distinta: no se pudo preguntar, no es culpa del enlace. */
function noAbre(red = false) {
  if (!caja) return;
  const texto = (red ? caja.dataset.red : caja.dataset.malo) || '';
  const estado = q('[data-vista-estado]');
  q('[data-vista-titulo]').hidden = true;
  q('[data-vista-rosa]').hidden = true;
  estado.hidden = false;
  estado.classList.remove('sr-only');
  estado.textContent = texto;
  q('[data-vista-abrir]').hidden = true;
  q('[data-vista-ayuda]').hidden = red;
  const otra = q('[data-vista-reintentar]');
  if (otra) { otra.hidden = !red; otra.removeAttribute('aria-busy'); }
  caja.setAttribute('data-malo-visto', '');
  caja.toggleAttribute('data-sin-red', red);
  document.title = texto || document.title;
}

/* Otra vez «Abriendo el libro…», mientras se reintenta. El boton se queda (sin `disabled`, que le quitaria el foco):
   mientras pregunta nadie lo escucha, asi que pulsarlo de nuevo no hace nada. */
function esperando() {
  const estado = q('[data-vista-estado]');
  estado.textContent = caja.dataset.cargando || '';
  const otra = q('[data-vista-reintentar]');
  if (otra) otra.setAttribute('aria-busy', 'true');
}

/* Espera a que se pulse «Intentar otra vez» o a que vuelva la red, lo que llegue primero. */
function otraVez() {
  return new Promise((listo) => {
    const otra = q('[data-vista-reintentar]');
    const fin = () => {
      if (otra) otra.removeEventListener('click', fin);
      window.removeEventListener('online', fin);
      listo();
    };
    if (otra) otra.addEventListener('click', fin);
    window.addEventListener('online', fin);
  });
}

/* → { ok, datos } | null (404: el enlace ya no abre) | { red: true } (no se pudo preguntar).
   En `npm run dev` sin variables, la demo contesta desde la memoria. */
async function pedir(cfg, token, renovar) {
  if (import.meta.env.DEV && cfg.modo === 'demo') {
    const { pedirDemo } = await import('./vistaDemo.js');
    return pedirDemo(token, renovar);
  }
  if (cfg.modo !== 'real' || !cfg.url) return { red: true };      // el sitio sin su conexion: no es culpa del enlace
  return preguntar({ url: cfg.url, clave: cfg.clave }, token, renovar);
}

/* Lo que llega se comprueba entero. Devuelve { titulo, idioma, n, ratio, blando, hojas, folios, tapas, lomo, apertura, recursos, ficha, w900, w1600 } o null.
   `recursos`: el id del libro en Recursos si la obra ya esta ahi (PaginasEdicion.recursosDeHojas: un id valido de Libro, o null).
   `lomo`: el de «Ver el lomo» (lector/lomo.js: color, letra, texto, grueso, imagen pequeña), o null; solo en tapa dura.
   `ficha`: la del «ⓘ» (016), otra vez limpia (lector/ficha.js); {} si la edicion no trae.
   `tapas`: [delante, detras], los colores del carton que trae la edicion (PaginasEdicion.tapasDeHojas), o null: el lector usa
   el de su hoja de estilo.
   `folios`: el numero de cada pagina (PaginasEdicion.foliosDeHojas): TODA hoja entre las tapas lleva el suyo, tambien en un enlace
   viejo que solo traia los de la primera a la ultima hoja con numero impreso; la tapa y la contratapa, ninguno. `idioma`: el del libro, si tiene la forma de un idioma; si no, null (el lector usa el de la pagina). */
function revisar(d, cfg) {
  if (!d || typeof d !== 'object') return null;
  const n = d.paginas;
  if (!Number.isInteger(n) || n < 1 || n > PAGINAS_MAX) return null;
  const ratio = Number(d.ratio);
  if (!(ratio > 0.2 && ratio < 5)) return null;
  const urls = d.urls || {};
  const demo = import.meta.env.DEV && cfg.modo === 'demo';
  const buena = (u) => typeof u === 'string'
    && (demo ? u.length < 8e6 && u.startsWith('data:image/') : u.length < 2000 && u.startsWith(`${cfg.url}/storage/v1/`));
  const lista = (a) => (Array.isArray(a) && a.length === n && a.every(buena) ? a : null);
  const w900 = lista(urls.w900), w1600 = lista(urls.w1600);
  if (!w900 || !w1600) return null;
  const hojas = hojasSeguras(d.hojas, n);
  const idioma = typeof d.idioma === 'string' && /^[a-z]{2}$/.test(d.idioma) ? d.idioma : null;
  const blando = d.blando === true;
  /* v3: el id de la edicion que llego (enlace fijo: al renovar se pide la misma, aunque se haya subido otra) */
  const edicion = typeof d.edicion === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(d.edicion) ? d.edicion : '';
  return { titulo: String(d.titulo || '').slice(0, 200), edicion, idioma, n, ratio, blando, hojas, folios: foliosDeHojas(hojas), tapas: blando ? null : tapasDeHojas(hojas), lomo: blando ? null : lomoDeHojas(hojas), apertura: aperturaDeHojas(hojas), recursos: recursosDeHojas(hojas), ficha: limpiarFicha(d.ficha), w900, w1600 };
}

/* LA FRANJA «Este libro ya está en Recursos · Ábrelo allí» (R4). Vive DENTRO del lector (#book-panel): al abrirse el libro, todo lo
   demas de la pagina queda inerte y un enlace de fuera no se podria tocar. Se pone solo si la pagina del libro ya existe en el sitio
   (avisoRecursos.js: HEAD al mismo dominio): antes de que la web se arme, llevaria a un 404. Se arma con createElement y textContent, y
   su enlace sale solo del id ya validado. Cae justo bajo la banda del lector (`--l-techo`, que mide site.js), se cierra con ×, y si algo
   falla no se entera nadie. Su texto va en el idioma del libro (los textos de cada idioma en vivo vienen en data-recursos). */
function textosDeRecursos(idioma) {
  try {
    const todos = JSON.parse(caja.dataset.recursos || '{}');
    const t = todos[idioma] || todos[document.documentElement.lang] || todos.es;
    return t && [t.aviso, t.abrir, t.cerrar].every((x) => typeof x === 'string' && x) ? t : null;
  } catch (e) { return null; }
}
async function franjaDeRecursos(id, idioma) {
  const panel = document.getElementById('book-panel');
  const ruta = rutaDeRecursos(id);
  if (!ruta || !panel || panel.querySelector('[data-vista-recursos]')) return;
  const t = textosDeRecursos(idioma);
  if (!t || !(await recursosVisible(id))) return;
  const franja = document.createElement('aside');
  franja.className = 'vista__recursos';
  franja.setAttribute('data-vista-recursos', '');
  franja.setAttribute('aria-label', t.aviso);
  if (idioma && /^[a-z]{2}$/.test(idioma)) franja.setAttribute('lang', idioma);
  const texto = document.createElement('span');
  texto.className = 'vista__recursos-texto';
  texto.textContent = t.aviso;
  const enlace = document.createElement('a');
  enlace.className = 'vista__recursos-enlace';
  enlace.setAttribute('data-vista-recursos-enlace', '');
  enlace.href = ruta;
  enlace.target = '_blank';
  enlace.rel = 'noopener noreferrer';
  enlace.textContent = t.abrir;
  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.className = 'vista__recursos-cerrar';
  cerrar.setAttribute('data-vista-recursos-cerrar', '');
  cerrar.setAttribute('aria-label', t.cerrar);
  cerrar.textContent = '×';
  cerrar.addEventListener('click', () => {
    /* Si el foco estaba aqui, no se pierde: pasa a la × del lector */
    if (franja.contains(document.activeElement)) {
      const salir = panel.querySelector('.book-panel__close');
      if (salir) salir.focus({ preventScroll: true });
    }
    franja.remove();
  });
  franja.append(texto, enlace, cerrar);
  panel.append(franja);
}

function cuandoListo(fn) {
  if (document.documentElement.dataset.lector === 'listo') fn();
  else document.addEventListener('lector:listo', fn, { once: true });
}

async function iniciar() {
  if (!caja) return;
  /* El secreto sale de la barra ANTES de hacer nada mas, tenga o no sentido; con el, donde abrir («&p=12», lector/destino.js) */
  const leido = hashDeVista(location.hash);
  let token = leido.token;
  let destino = leido.destino;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* sin historial: sigue */ }
  if (!leerToken(token)) { noAbre(); return; }

  const cfg = leerConfig();
  let libro = null;
  /* Sin conexion: el boton «Intentar otra vez» (y la red que vuelve) preguntan de nuevo con el mismo secreto */
  for (;;) {
    const primera = await pedir(cfg, token, false);
    if (primera && primera.red) {
      noAbre(true);
      await otraVez();
      esperando();
      continue;
    }
    libro = primera && primera.ok ? revisar(primera.datos, cfg) : null;
    break;
  }
  if (!libro) { token = ''; noAbre(); return; }
  caja.removeAttribute('data-malo-visto');
  caja.removeAttribute('data-sin-red');
  const otra = q('[data-vista-reintentar]');
  if (otra) {
    /* Si el foco estaba en «Intentar otra vez», no se pierde al esconderlo: pasa al titulo del libro (WCAG 2.4.3).
       Luego el lector, al abrirse, se lo lleva como siempre. */
    if (document.activeElement === otra) {
      const titulo = q('[data-vista-titulo]');
      titulo.textContent = libro.titulo;
      titulo.hidden = false;
      titulo.setAttribute('tabindex', '-1');
      titulo.focus({ preventScroll: true });
    }
    otra.hidden = true;
  }

  /* Las direcciones de ahora: cambian cuando se renuevan */
  let w900 = libro.w900, w1600 = libro.w1600;
  let ultima = Date.now();
  const src = (i, w) => (w > 1000 ? w1600 : w900)[i] || '';
  async function renovar() {
    ultima = Date.now();
    /* Con el enlace fijo se pide la MISMA edicion que se lee: las paginas no cambian a mitad de camino si se sube otra */
    const r = await pedir(cfg, token, libro.edicion || true);
    const nuevo = r && r.ok ? revisar(r.datos, cfg) : null;
    if (nuevo && nuevo.n === libro.n && nuevo.edicion === libro.edicion) { w900 = nuevo.w900; w1600 = nuevo.w1600; }
  }
  setInterval(() => { if (!document.hidden) renovar(); }, RENOVAR_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > RENOVAR_MS - 60000) renovar(); });

  q('[data-vista-rosa]').hidden = true;
  q('[data-vista-titulo]').textContent = libro.titulo;
  q('[data-vista-titulo]').hidden = false;
  /* Ya se sabe el idioma del libro: la pagina lo dice (titulo y lectores de pantalla) */
  if (libro.idioma) q('[data-vista-titulo]').setAttribute('lang', libro.idioma);
  /* Los botones de la pagina, tambien en el idioma del libro (vista.astro trae los de cada idioma en vivo) */
  for (const b of [q('[data-vista-abrir]'), q('[data-vista-reintentar]')]) {
    const texto = b && libro.idioma ? b.getAttribute(`data-${libro.idioma}`) : '';
    if (texto) { b.textContent = texto; b.setAttribute('lang', libro.idioma); }
  }
  document.title = libro.titulo;
  const estado = q('[data-vista-estado]');
  estado.textContent = '';
  estado.hidden = true;
  const boton = q('[data-vista-abrir]');
  /* Los marcadores de este libro (lector/marcadores.js) se guardan con una HUELLA del secreto, nunca con el: el secreto no
     sale de este archivo. Sin la cuenta (un navegador viejo), el libro se abre igual, sin «Marcar». */
  const marcas = await claveDeEnlace(token);
  const abrir = () => {
    boton.hidden = true;
    document.dispatchEvent(new CustomEvent('lector:abrir', {
      detail: {
        titulo: libro.titulo, idioma: libro.idioma, paginas: libro.n, ratio: libro.ratio, blando: libro.blando,
        board: libro.blando ? null : libro.tapas, lomo: libro.lomo, apertura: libro.apertura, textos: libro.hojas, folios: libro.folios, marcas, src, ficha: libro.ficha, destino,
        alCerrar: () => { boton.hidden = false; boton.focus(); }
      }
    }));
    /* La pagina del enlace se usa una vez: cerrar el libro y volver a abrirlo empieza en la tapa, como siempre */
    destino = null;
  };
  boton.addEventListener('click', abrir);
  /* Sin esperar a nadie: el libro no depende de esto */
  franjaDeRecursos(libro.recursos, libro.idioma).catch(() => {});
  /* Si el lector no esta listo en unos segundos (site.js no cargo), el boton queda para intentarlo */
  const espera = setTimeout(() => { boton.hidden = false; }, 8000);
  cuandoListo(() => { clearTimeout(espera); abrir(); });
}

iniciar();
