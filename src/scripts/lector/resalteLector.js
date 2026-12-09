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
   detiene al cerrar el libro (`parar`). Sin HTML escrito: todo se arma nodo por nodo.

   LOS BOTONES (etapa E2 de los efectos de los botones, lector/efectoBotonLector.js) comparten este mismo reloj: una entrada por
   boton en `agregarBoton`. Cuando llega su hoja se le dice que se coloque (`alLlegar`, tambien con «menos movimiento»: la instruccion
   se queda) y salen sus dos anillos CADA vez que la hoja llega a la vista (tambien al volver a leerla; decision de Juanjo, 2026-12-08). `memoria`
   (las claves que ya salieron) pasa de un reencuadernado al siguiente mientras la hoja sigue a la vista, para no repetirlos; salir de la
   vista los olvida. En orden de lectura, hasta 420 ms entre un boton y otro, despues de la tinta y el pincel de las notas
   de esa misma hoja (un solo tren). Con «menos movimiento» o con la pestaña escondida no salen (al volver, si).
   El tren de un pliego entero dura como mucho unos 4,7 s del primer arranque al fin del ultimo anillo (WCAG 2.2.2), contando el retraso de
   las notas y las dos hojas: a lo mas 10 botones suenan (los demas quedan apuntados, no salen), el paso baja de 420 ms si hace falta y
   ningun anillo arranca despues del tope. Al salir una hoja de la vista se cancelan sus anillos en camino. Se callan al tocar la hoja, al pulsar una tecla o al llegar el foco a un boton
   (`pararAnillos`); lo que se callo asi queda apuntado (ya se invito), pero lo que se corta porque la pestaña se esconde, porque
   se pidio quieto o porque se cierra el libro NO: esos botones aun no sonaron y sonaran cuando vuelva a verse la hoja. */
import {
  LUZ_BAJA_MS, LUZ_SUBE_MS, asegurarDefs, crearResalte, planDeLuz, resalteDeNota
} from './resalteNota.js';

export { resalteDeNota, crearResalte, asegurarDefs };

/* A lo mas tantas notas con estilo por libro: mas de ahi se quedan con el punteado de siempre (el DOM no crece sin tope) */
export const RESALTE_MAX = 500;

const SALE = 'cubic-bezier(.16, 1, .3, 1)';
const LUZ_TOTAL_MS = LUZ_SUBE_MS + LUZ_BAJA_MS;
/* El tren de los anillos: 420 ms entre un boton y otro, y el segundo anillo de cada uno 210 ms despues del primero */
export const ANILLOS_PASO_MS = 420;
export const ANILLOS_POR_PLIEGO = 10;
const ANILLOS_TREN_MS = 2300;        // lo que ocupa, como mucho, el espacio entre el primer boton y el ultimo de un tren
const ANILLO_MS = 1150;
const ANILLOS_PLIEGO_MS = 4700;      // del primer arranque al fin del ultimo anillo de un pliego (WCAG 2.2.2: unos 5 s), contando las notas y las dos hojas
const ANILLOS_ESPERA_MS = 800;       // lo que tarda en posarse una hoja que acaba de girar (850 ms): los anillos no salen sobre la hoja en el aire
const reducido = (v) => !!v && typeof v.matchMedia === 'function' && v.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class ControlResalte {
  /* `ventana`: de donde salen matchMedia, IntersectionObserver y el documento (por omision, la de la pagina).
     `memoria`: las claves de los botones cuyos anillos ya salieron en esta visita (un Set que guarda quien arma el libro) */
  constructor({ ventana = typeof window !== 'undefined' ? window : null, memoria = new Set() } = {}) {
    this.ventana = ventana;
    this.doc = ventana && ventana.document;
    this.memoria = memoria;
    this.botones = [];
    this.anillosVivos = new Set();
    this.entradas = [];
    this.visibles = new Set();
    this.vistas = new WeakSet();         // hojas cuyas notas ya entraron (tinta y pincel: UNA vez por hoja)
    this.botonesEn = new WeakSet();      // hojas a la vista cuyos botones ya recibieron su llegada (se olvida al salir de la vista)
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

  /* Un boton del libro (efectoBotonLector.armarEfecto): `pg` la hoja que lo lleva, `lugar` {x, y} su caja (el orden de lectura), `p`
     el numero de la pagina, `clave` lo que lo identifica en la visita, `alLlegar()` (coloca su instruccion), `anillo()` (un anillo
     nuevo, ya en la pagina; null si el boton no tiene anillos) y `escala` {sx, sy} de donde nace cada anillo */
  agregarBoton({ pg, lugar, p = 0, clave = '', alLlegar = null, alSalir = null, anillo = null, escala = null, duraciones = null }) {
    if (this.parado || !pg) return;
    this.botones.push({ pg, lugar: { x: Number(lugar && lugar.x) || 0, y: Number(lugar && lugar.y) || 0 }, p: Number.isFinite(p) ? p : 0, clave: String(clave), alLlegar, alSalir, anillo, escala, duraciones });
    if (this.observador) this.observador.observe(pg);
    /* Sin observador nadie dice cuando llega la hoja: la instruccion se coloca ya (la hoja puede no estar a la vista) */
    else if (typeof alLlegar === 'function') alLlegar();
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
    /* Las hojas que llegan juntas (un pliego) entran en orden de lectura: la de la izquierda primero, y el tren de los anillos sigue */
    const llegan = [];
    for (const x of lista) {
      if (x.isIntersecting) { this.visibles.add(x.target); llegan.push(x.target); } else this.salio(x.target);
    }
    llegan.sort((a, b) => this.paginaDe(a) - this.paginaDe(b));
    const lote = this.nuevoLote(llegan);
    for (const pg of llegan) this.entrar(pg, lote);
  }

  /* El tren de lo que llega junto (un pliego): cuantos botones suenan (`max`, 10) y cuanto tarda uno en seguir al otro (`paso`: 420 ms, o
     menos si son muchos, para que el tren entero no pase de unos 4,5 s) */
  nuevoLote(hojas) {
    const suenan = this.botones.filter((b) => hojas.includes(b.pg) && b.anillo && b.escala && !this.memoria.has(b.clave));
    const n = Math.min(ANILLOS_POR_PLIEGO, suenan.length);
    /* `base`: el primer arranque del pliego (la hoja que antes empieza, segun sus notas): de ahi se cuenta el presupuesto */
    const base = suenan.length ? Math.min(...suenan.map((b) => this.inicioDe(b.pg))) : ANILLOS_ESPERA_MS;
    return { k: 0, max: ANILLOS_POR_PLIEGO, base, paso: n > 1 ? Math.min(ANILLOS_PASO_MS, ANILLOS_TREN_MS / (n - 1)) : ANILLOS_PASO_MS };
  }

  /* Las notas con tinta o pincel de una hoja, y cuando pueden empezar sus botones (despues de que acaben de entrar) */
  notasDe(pg) { return this.entradas.filter((e) => e.pg === pg && e.caja && (e.datos.estilo === 'tinta' || e.datos.estilo === 'pincel')).length; }
  inicioDe(pg) { const n = this.notasDe(pg); return ANILLOS_ESPERA_MS + (n ? n * 190 + 300 : 0); }

  /* Una hoja sale de la vista: sus botones quedan sin apuntar, y la proxima vez que llegue (volver a leerla) sus anillos suenan otra vez.
     Las notas no: su tinta y su pincel son de una vez por hoja. */
  salio(pg) {
    this.visibles.delete(pg);
    this.botonesEn.delete(pg);
    for (const b of this.botones) if (b.pg === pg) {
      this.memoria.delete(b.clave);
      b.alSalir?.();
    }
    /* Los anillos de esa hoja que iban en camino se cancelan y se retiran (los de la otra hoja del pliego siguen) */
    for (const v of [...this.anillosVivos]) {
      if (v.pg !== pg) continue;
      for (const a of v.anims) { try { a.cancel(); } catch { /* ya no esta */ } }
      if (typeof v.el.remove === 'function') v.el.remove();
      this.anillosVivos.delete(v);
    }
  }

  /* El numero de pagina de una hoja (el orden de lectura), por lo que tiene registrado */
  paginaDe(pg) {
    const e = this.botones.find((b) => b.pg === pg) || this.entradas.find((b) => b.pg === pg);
    return e ? e.p : 0;
  }

  /* La entrada de la tinta y del pincel: una vez por hoja, en orden de lectura */
  entrar(pg, lote = this.nuevoLote([pg])) {
    const notasNuevas = !this.vistas.has(pg), botonesNuevos = !this.botonesEn.has(pg);
    if (!notasNuevas && !botonesNuevos) return;
    this.vistas.add(pg);
    this.botonesEn.add(pg);
    /* Hasta aqui la tinta y el pincel estan escondidos (resalte.css): asi no se ven enteros un cuadro antes de empezar a entrar */
    if (notasNuevas) for (const e of this.entradas) if (e.pg === pg && e.caja && e.caja.dataset) e.caja.dataset.listo = '1';
    /* Los botones de la hoja colocan su instruccion (tambien con «menos movimiento») y sacan sus anillos: CADA vez que la hoja llega */
    if (botonesNuevos) {
      for (const b of this.botones) if (b.pg === pg && typeof b.alLlegar === 'function') b.alLlegar();
      this.anillar(pg, lote);
    }
    if (!notasNuevas || this.quieto()) return;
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

  /* ---- Los anillos de los botones ----
     Los de una hoja, en orden de lectura (de arriba abajo, y de izquierda a derecha en el mismo renglon). `lote` cuenta los botones de
     lo que llego junto (un pliego): 420 ms entre uno y otro. Las notas con tinta o pincel de esta hoja (`inicioDe`): los anillos
     esperan a que acaben de entrar, sin pasar del presupuesto del pliego. Cada boton suena CADA vez que su hoja llega a la vista (tambien al volver a leerla); `memoria` solo
     dice cuales ya sonaron mientras su hoja sigue a la vista, para que un reencuadernado (cambio de tamaño) no los repita. */
  anillar(pg, lote) {
    if (this.parado || this.quieto() || (this.doc && this.doc.hidden)) return;
    const mios = this.botones.filter((b) => b.pg === pg && b.anillo && b.escala && !this.memoria.has(b.clave))
      .sort((a, b) => (a.lugar.y - b.lugar.y) || (a.lugar.x - b.lugar.x));
    const inicio = this.inicioDe(pg);
    /* Ningun anillo arranca despues de `tope`: el ultimo acaba a mas tardar `ANILLOS_PLIEGO_MS` despues del primer arranque del pliego */
    const fin = (typeof lote.base === 'number' ? lote.base : inicio) + ANILLOS_PLIEGO_MS;
    for (const b of mios) {
      this.memoria.add(b.clave);
      /* Los que no caben en el tren quedan apuntados (ya no se invita en esta visita) pero no suenan */
      if (lote.k >= lote.max) continue;
      const arranque = inicio + lote.k++ * lote.paso;
      const personalizada = b.duraciones?.some((ms) => ms !== ANILLO_MS);
      if (personalizada && arranque + Math.max(b.duraciones[0], 210 + b.duraciones[1]) > fin) continue;
      for (let i = 0; i < 2; i++) {
        const duration = b.duraciones?.[i] ?? ANILLO_MS;
        const retraso = personalizada ? arranque + i * 210 : Math.min(arranque + i * 210, fin - duration);
        const el = b.anillo(i);
        if (!el || typeof el.animate !== 'function') continue;
        const t = { duration, delay: retraso, fill: 'both' };
        const crece = el.animate([{ transform: `scale(${b.escala.sx}, ${b.escala.sy})` }, { transform: 'scale(1, 1)' }], { ...t, easing: SALE });
        /* Sube enseguida y se apaga pronto: en lo mas alto el anillo no se queda sobre la instruccion de al lado */
        const luz = el.animate([{ opacity: 0 }, { opacity: i ? 0.55 : 0.9, offset: 0.08 }, { opacity: i ? 0.15 : 0.3, offset: 0.4 }, { opacity: 0 }], { ...t, easing: 'ease-out' });
        const vivo = { el, anims: [crece, luz], clave: b.clave, pg };
        this.anillosVivos.add(vivo);
        luz.onfinish = () => { this.anillosVivos.delete(vivo); if (typeof el.remove === 'function') el.remove(); };
      }
    }
  }

  /* Callar los anillos que estan saliendo (y solo ellos). `olvidar`: los botones cuyos anillos no habian acabado vuelven a quedar
     sin invitar (la pestaña se escondio, se pidio quieto o se cerro el libro: no es que el lector los haya visto). Un toque, una
     tecla o el foco SI cuentan como visto: no se vuelven a invitar. */
  pararAnillos(olvidar = false) {
    for (const v of this.anillosVivos) {
      for (const a of v.anims) { try { a.cancel(); } catch { /* ya no esta */ } }
      if (typeof v.el.remove === 'function') v.el.remove();
      if (olvidar) this.memoria.delete(v.clave);
    }
    this.anillosVivos.clear();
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
    if (this.doc && this.doc.hidden) { this.pararRelojes(); this.pararAnillos(true); return; }
    this.arrancar(1500);
    /* Los anillos que no salieron porque la pestaña estaba escondida salen ahora, en las hojas que se ven */
    const hojas = [...this.visibles].sort((a, b) => this.paginaDe(a) - this.paginaDe(b));
    const lote = this.nuevoLote(hojas);
    for (const pg of hojas) this.anillar(pg, lote);
  }

  pararRelojes() {
    for (const r of this.relojes.values()) clearTimeout(r);
    this.relojes.clear();
  }

  pararMovimiento() {
    this.pararRelojes();
    this.pararAnillos(true);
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
    this.botones = [];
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
