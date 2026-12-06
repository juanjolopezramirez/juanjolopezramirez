/* EL RESALTADO DE LAS NOTAS EN EL LECTOR (etapa 7 del plan del Taller de 2026-12-05) y en la muestra del Taller.

   La regla (que estilos hay, que sella cada enlace, las capas de cada uno) es de resalteNota.js, pura. Aqui esta lo que se
   mueve: `armarResalte` pone a cada nota de una pagina su estilo (las capas van en una caja APARTE, despues del boton, sobre
   la imagen de la pagina: no tocan su zona de toque ni su foco) y `ControlResalte` hace las animaciones:

     tinta, pincel   una vez, la primera vez que su pagina se ve
     luz             cada N segundos (4-30), solo en las hojas que se ven, de arriba abajo, a lo mas 20 marcas a la vez
     resaltador, margen, lineas, brillo   no se mueven (el brillo es de CSS: al pasar, tocar o llegar con Tab)

   Reglas: solo `opacity` y `transform` (la caja de la palabra nunca cambia de medida ni de lugar); las hojas que se ven las dice
   un IntersectionObserver; con la pestaña escondida no hay luz y se reanuda al volver; con «menos movimiento» (el sistema) nada
   se mueve: la luz es un calor fijo, la tinta ya esta puesta y el pincel ya esta dibujado (resalte.css). Lo que se anima se
   detiene al cerrar el libro (`parar`). Sin HTML escrito: todo se arma nodo por nodo. */
import {
  LUZ_BAJA_MS, LUZ_SUBE_MS, asegurarDefs, crearResalte, planDeLuz, resalteDeNota
} from './resalteNota.js';

export { resalteDeNota, crearResalte, asegurarDefs };

/* A lo mas tantas notas con estilo por libro: mas de ahi se quedan con el punteado de siempre (el DOM no crece sin tope) */
export const RESALTE_MAX = 500;

const SALE = 'cubic-bezier(.16, 1, .3, 1)';
const LUZ_TOTAL_MS = LUZ_SUBE_MS + LUZ_BAJA_MS;
const reducido = (v) => !!v && typeof v.matchMedia === 'function' && v.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class ControlResalte {
  /* `ventana`: de donde salen matchMedia, IntersectionObserver y el documento (por omision, la de la pagina) */
  constructor({ ventana = typeof window !== 'undefined' ? window : null } = {}) {
    this.ventana = ventana;
    this.doc = ventana && ventana.document;
    this.entradas = [];
    this.visibles = new Set();
    this.vistas = new WeakSet();
    this.animaciones = new Set();
    this.cuenta = 0;
    this.relojes = new Map();
    this.parado = false;
    this.pendiente = false;
    this.movimiento = ventana && typeof ventana.matchMedia === 'function' ? ventana.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.observador = ventana && typeof ventana.IntersectionObserver === 'function'
      ? new ventana.IntersectionObserver((lista) => this.alVer(lista), { threshold: 0.35 }) : null;
    this.alCambiarVisibilidad = () => this.visibilidad();
    this.alCambiarMovimiento = () => { if (this.quieto()) this.pararMovimiento(); else this.arrancar(); };
    if (this.doc) this.doc.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    if (this.movimiento && this.movimiento.addEventListener) this.movimiento.addEventListener('change', this.alCambiarMovimiento);
  }

  quieto() { return reducido(this.ventana); }

  /* Una nota con su estilo: `pg` la hoja que la lleva, `caja` sus capas (o null), `datos` (resalteDeNota), `lugar` {x, y, w, h}
     y `p` el numero de la pagina (el orden de lectura) */
  agregar({ pg, caja, datos, lugar, p = 0 }) {
    /* Lo que no se mueve (lineas, resaltador, margen, brillo) no necesita que nadie lo vigile */
    if (this.parado || !datos || !pg || !['luz', 'tinta', 'pincel'].includes(datos.estilo)) return;
    if (!this.entradas.some((e) => e.pg === pg) && this.observador) this.observador.observe(pg);
    /* Sin observador no hay quien diga cuando entra la hoja: la tinta y el pincel se quedan puestos */
    if (!this.observador && caja && caja.dataset) caja.dataset.listo = '1';
    this.entradas.push({ pg, caja: caja || null, datos, lugar: { x: Number(lugar && lugar.x) || 0, y: Number(lugar && lugar.y) || 0 }, p: Number.isFinite(p) ? p : 0 });
    if (datos.estilo === 'luz') this.pedirArranque();
  }

  /* Dar por vista una hoja sin esperar al observador (la muestra del Taller, que esta a la vista y no se pasa) */
  mostrar(pg) {
    if (this.parado || !pg) return;
    this.visibles.add(pg);
    this.entrar(pg);
    this.pedirArranque();
  }

  alVer(lista) {
    if (this.parado) return;
    for (const x of lista) {
      if (x.isIntersecting) { this.visibles.add(x.target); this.entrar(x.target); } else this.visibles.delete(x.target);
    }
  }

  /* La entrada de la tinta y del pincel: una vez por hoja, en orden de lectura */
  entrar(pg) {
    if (this.vistas.has(pg)) return;
    this.vistas.add(pg);
    /* Hasta aqui la tinta y el pincel estan escondidos (resalte.css): asi no se ven enteros un cuadro antes de empezar a entrar */
    for (const e of this.entradas) if (e.pg === pg && e.caja && e.caja.dataset) e.caja.dataset.listo = '1';
    if (this.quieto()) return;
    const mias = this.entradas.filter((e) => e.pg === pg && e.caja && e.caja.isConnected).sort((a, b) => (a.lugar.y - b.lugar.y) || (a.lugar.x - b.lugar.x));
    let i = 0;
    for (const e of mias) {
      if (e.datos.estilo === 'tinta') {
        const capa = e.caja.querySelector('.rs-lavado');
        if (capa) this.animar(capa.animate([
          { opacity: 0, transform: 'scale(.45, .6)' },
          { opacity: 0.7, transform: 'scale(.92, .95)', offset: 0.55 },
          { opacity: 1, transform: 'none' }
        ], { duration: 1500, delay: 350 + i * 170, easing: SALE, fill: 'backwards' }));
        i++;
      } else if (e.datos.estilo === 'pincel') {
        const trazo = e.caja.querySelector('.rs-pincel');
        if (trazo) this.animar(trazo.animate([
          { transform: 'scaleX(.02)' },
          { transform: 'scaleX(1)' }
        ], { duration: 720, delay: 300 + i * 190, easing: 'cubic-bezier(.33, .1, .15, 1)', fill: 'backwards' }));
        i++;
      }
    }
  }

  animar(a) {
    if (!a) return;
    this.animaciones.add(a);
    const fuera = () => this.animaciones.delete(a);
    if (a.finished && typeof a.finished.then === 'function') a.finished.then(fuera, fuera); else fuera();
  }

  /* ---- La luz ---- */
  pedirArranque() {
    if (this.pendiente || this.parado) return;
    this.pendiente = true;
    Promise.resolve().then(() => { this.pendiente = false; this.arrancar(); });
  }

  arrancar(primero = 1200) {
    if (this.parado || this.quieto() || (this.doc && this.doc.hidden)) return;
    const segundos = new Set(this.entradas.filter((e) => e.datos.estilo === 'luz').map((e) => e.datos.segundos));
    for (const s of segundos) {
      if (this.relojes.has(s)) continue;
      this.programar(s, primero + (this.relojes.size ? 2600 : 0));
    }
  }

  programar(s, espera) {
    const reloj = setTimeout(() => {
      this.relojes.delete(s);
      if (this.parado) return;
      const vivas = this.entradas.filter((e) => e.datos.estilo === 'luz' && e.datos.segundos === s && e.caja && e.caja.isConnected);
      if (!vivas.length) {
        /* Todavia no esta en la pagina (el libro espera a sus imagenes antes de armarse): se vuelve a mirar pronto. Si el libro
           se cerro, `parar` ya lo detuvo. */
        if (this.entradas.length && !this.parado) this.programar(s, Math.min(s * 1000, 1500));
        return;
      }
      this.destello(vivas);
      if (!this.quieto() && !(this.doc && this.doc.hidden)) this.programar(s, s * 1000);
    }, espera);
    this.relojes.set(s, reloj);
  }

  /* Sube en 1,2 s y baja en 1,6 s en cada marca, una tras otra: ninguna parpadea */
  destello(entradas) {
    const marcas = entradas.map((e) => ({ hoja: e.pg, p: e.p, y: e.lugar.y, x: e.lugar.x, vivo: e.caja.isConnected, e }));
    const pasos = planDeLuz(marcas, this.visibles, { escondida: !!(this.doc && this.doc.hidden), quieto: this.quieto() });
    for (const { marca, retraso } of pasos) {
      const caja = marca.e.caja;
      const calor = caja.querySelector('.rs-calor'), haz = caja.querySelector('.rs-haz');
      if (calor) this.animar(calor.animate([
        { opacity: 0.3 }, { opacity: 1, offset: LUZ_SUBE_MS / LUZ_TOTAL_MS }, { opacity: 0.3 }
      ], { duration: LUZ_TOTAL_MS, delay: retraso, easing: 'cubic-bezier(.45, 0, .25, 1)' }));
      if (haz) this.animar(haz.animate([
        { opacity: 0, transform: 'translateX(-120%)' },
        { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.7 },
        { opacity: 0, transform: 'translateX(120%)' }
      ], { duration: 1800, delay: retraso + 450, easing: 'cubic-bezier(.45, 0, .3, 1)' }));
    }
  }

  /* Pestaña escondida: la luz espera; al volver, sigue */
  visibilidad() {
    if (this.parado) return;
    if (this.doc && this.doc.hidden) this.pararRelojes(); else this.arrancar(1500);
  }

  pararRelojes() {
    for (const r of this.relojes.values()) clearTimeout(r);
    this.relojes.clear();
  }

  pararMovimiento() {
    this.pararRelojes();
    for (const a of this.animaciones) { try { a.cancel(); } catch { /* ya no esta */ } }
    this.animaciones.clear();
  }

  parar() {
    if (this.parado) return;
    this.parado = true;
    this.pararMovimiento();
    if (this.observador) this.observador.disconnect();
    if (this.doc) this.doc.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    if (this.movimiento && this.movimiento.removeEventListener) this.movimiento.removeEventListener('change', this.alCambiarMovimiento);
    this.entradas = [];
    this.visibles.clear();
  }
}

/* Pone a una nota (el boton `a`, ya en su hoja `pg`) su estilo: el sello en el boton, las capas despues de el y la estrella en
   la hoja. `nota`: la nota limpia del enlace (notaDeEnlace). `lugar`: la caja del enlace en la pagina (de 0 a 1). `altoPagina`:
   lo que mide la pagina en pixeles. `indice`: un numero distinto por nota (la semilla del trazo). Una nota de antes (sin
   sello) no cambia: se ve como siempre. Devuelve true si le puso estilo. */
export function armarResalte(control, { doc = document, a, nota, pg, lugar, altoPagina, p = 0, indice = 0 }) {
  const datos = resalteDeNota(nota);
  if (!datos || !a || !pg || (control && control.cuenta >= RESALTE_MAX)) return false;
  if (control) control.cuenta++;
  a.dataset.rs = datos.letra;
  if (datos.oscuro) a.dataset.oscuro = '1';
  if (datos.estilo === 'pincel') asegurarDefs(doc);
  const r = crearResalte(doc, datos, { lugar, altoPagina, indice });
  if (r && r.caja) pg.appendChild(r.caja);
  if (r && r.estrella) pg.appendChild(r.estrella);
  if (control) control.agregar({ pg, caja: r ? r.caja : null, datos, lugar, p });
  return true;
}
