/* GUARDAR LA PAGINA DEL LIBRO (colores, renglones, notas, ficha…), un guardado a la vez.

   El problema de antes: cada cambio guardaba al instante y los guardados se pisaban. Cada uno lleva la `rev` que leyo, y la base solo
   acepta el que trae la ultima; si la fila la escribio esta misma pestaña (un guardado anterior que llego antes) contesta `{ reintentar: true, rev }`
   sin error. Con tres o mas encimados, el segundo reintento volvia con `{ reintentar }` otra vez y se avisaba con una clave vacia, que cae
   al texto generico («Algo no salió bien»). Ese guardado tampoco dejaba el libro «sin guardar»: el ultimo valor podia perderse callado.

   Ahora:
   - `serializar`: un guardado en vuelo y, a lo mas, UNO en espera. El que espera lee el libro cuando le toca: siempre lleva lo ultimo.
     `ocupado` dice si hay algo en vuelo o esperando, y `fin()` espera a que no quede nada (cerrar el libro, sacar el PDF).
   - `escribirObra`: sigue con la revision que da la base (hasta tres veces); si aun asi pide reintentar, es «mas tarde», no un error.
   - Un fallo que se puede reintentar (red, base, «mas tarde») deja el libro sin guardar, se dice UNA vez por tanda y se vuelve a intentar con una espera
     que crece (5, 10, 20, 40 y 60 s como tope), parada mientras la ventana esta oculta. Un fallo permanente (permiso, no existe, lleno) se dice
     con su razon pero no deja el libro «sin guardar»: no frena el PDF ni se reintenta solo.
   - Cada libro tiene su cola (la crea el Taller con `para`): un guardado pedido para un libro nunca escribe otro.
   Sin DOM ni red propia: lo que hace falta de afuera llega en el constructor (se prueba en Node: tools/test-guardar-obra.mjs). */

/* Cuantas veces se sigue con la revision nueva dentro de un mismo guardado antes de dejarlo para mas tarde */
export const REINTENTOS_PROPIOS = 3;
/* Cuantos «mas tarde» seguidos se callan antes de avisar que algo no anda */
export const TARDES_MAX = 5;
/* La espera mas larga entre dos intentos solos */
export const REINTENTO_MAX_MS = 60000;
/* Lo que no se arregla reintentando: se dice y se deja */
export const PERMANENTES = new Set(['permiso', 'noExiste', 'lleno']);

/* La razon que se le dice a quien guarda: la que trae el fallo, o una frase propia. Nunca vacia (una clave vacia cae en «Algo no salió bien»). */
export const claveDeFalla = (error) => (typeof error === 'string' && error ? error : 'guardarLibro');

/* La espera del intento numero `n` (0 es el primero de la tanda): base por 2 a la n, sin pasar del tope */
export const esperaDeReintento = (base, n) => Math.min(REINTENTO_MAX_MS, base * 2 ** n);

/* Un guardado a la vez. `tarea` da una promesa (si lanza, quien pidio recibe false y la cola sigue viva). Pedir mientras uno viaja deja UNO en espera,
   y todos los que piden en ese rato reciben el resultado del que espera: ese corre despues, con lo ultimo.
   Todo el cambio de turno pasa en UN solo paso (al terminar uno se lanza el que espera en el mismo momento): quien pide justo al terminar no se cuela. */
export function serializar(tarea) {
  let corriendo = false, actual = null, espera = null;
  const correr = async () => { try { return await tarea(); } catch (e) { return false; } };
  function lanzar() {
    corriendo = true;
    const p = correr().then((r) => {
      corriendo = false;
      actual = null;
      if (espera) { const e = espera; espera = null; e.resolver(lanzar()); }
      return r;
    });
    actual = p;
    return p;
  }
  const pedir = () => {
    if (!corriendo) return lanzar();
    if (!espera) { let resolver; const promesa = new Promise((r) => { resolver = r; }); espera = { promesa, resolver }; }
    return espera.promesa;
  };
  Object.defineProperty(pedir, 'ocupado', { get: () => corriendo || espera !== null });
  /* Termina cuando no queda nada en vuelo ni esperando */
  pedir.fin = async () => { while (corriendo || espera) await (espera ? espera.promesa : actual); };
  return pedir;
}

/* Un guardado: `escribir(datos)` va a la base y contesta `{ ok, rev }`, `{ error }` o `{ reintentar, rev }`. Cada vuelta lee `obra.aDatos()` de nuevo
   (lo que cambio mientras tanto viaja). Devuelve `{ ok, rev }`, `{ tarde: true }` o `{ error }` (siempre con una clave: claveDeFalla). */
export async function escribirObra(obra, escribir) {
  const una = async () => { try { return await escribir(obra.aDatos()); } catch (e) { return { error: 'red' }; } };
  const reintento = (r) => !!r && typeof r === 'object' && r.reintentar === true;
  let r = await una();
  for (let i = 0; i < REINTENTOS_PROPIOS && reintento(r) && Number.isInteger(r.rev); i++) { obra.rev = r.rev; r = await una(); }
  if (reintento(r)) { if (Number.isInteger(r.rev)) obra.rev = r.rev; return { tarde: true }; }
  if (r && typeof r === 'object' && r.ok === true) return { ok: true, rev: r.rev };
  return { error: claveDeFalla(r && typeof r === 'object' ? r.error : undefined), rev: r && typeof r === 'object' ? r.rev : undefined };
}

export class GuardadoDeObra {
  /* para: el libro de esta cola (el Taller crea una por libro) · obra(): ese libro si sigue abierto, o null · escribir(datos): va a la base · sucia(v): el libro
     esta (o no) sin guardar · error(clave): se lo dice a quien escribe · conflicto(obra): otra pestaña lo cambio (el Taller recarga) · programar(ms, accion) y
     cancelar(): el siguiente intento · oculto(): la ventana no se ve · reintentoMs: la primera espera tras un fallo · tardeMs: tras un «mas tarde» */
  constructor({ para, obra, escribir, sucia, error, conflicto, programar, cancelar, oculto = () => false, reintentoMs, tardeMs }) {
    Object.assign(this, { para, obra, escribir, sucia, error, conflicto, programar, cancelar, oculto, reintentoMs, tardeMs });
    /* Cuantos guardados se pidieron: uno que termina bien solo deja el libro limpio si no se pidio otro desde que empezo */
    this.pedidos = 0;
    this.tardes = 0;
    /* La tanda de fallos de hoy: cuantos van (la espera crece) y si ya se dijo */
    this.fallos = 0;
    this.avisado = false;
    this.esperandoVista = false;
    this.cola = serializar(() => this.correr());
  }

  pedir() { this.pedidos++; return this.cola(); }
  /* Hay un guardado en vuelo o esperando */
  get ocupado() { return this.cola.ocupado; }
  /* Espera a que no quede ninguno */
  fin() { return this.cola.fin(); }

  /* El reloj vencio: con la ventana oculta se espera a que se vea (`visible`), sin gastar red a escondidas */
  reintentar() {
    if (this.oculto()) { this.esperandoVista = true; return; }
    this.pedir();
  }

  /* La ventana volvio a verse */
  visible() {
    if (!this.esperandoVista) return;
    this.esperandoVista = false;
    this.pedir();
  }

  siguiente(ms) { this.programar(ms, () => this.reintentar()); }

  /* Una espera mas larga cada vez, y el aviso una sola vez por tanda */
  fallar(clave) {
    this.siguiente(esperaDeReintento(this.reintentoMs, this.fallos++));
    if (!this.avisado) { this.avisado = true; this.error(clave); }
  }

  limpiarTanda() { this.tardes = 0; this.fallos = 0; this.avisado = false; }

  /* `obra` se toma al comenzar: la respuesta puede llegar con el libro ya cerrado u otro abierto */
  async correr() {
    const obra = this.obra();
    if (!obra) return false;
    this.cancelar();
    this.esperandoVista = false;
    const mios = this.pedidos;
    const r = await escribirObra(obra, this.escribir);
    const vigente = obra === this.obra();
    if (r.ok) {
      this.limpiarTanda();
      obra.rev = r.rev;
      if (vigente && mios === this.pedidos) this.sucia(false);
      return true;
    }
    if (!vigente) return false;
    if (r.error === 'conflicto') {
      this.limpiarTanda();
      this.sucia(false);
      this.error('conflicto');
      await this.conflicto(obra);
      return false;
    }
    /* Lo que no se arregla reintentando se dice con su razon cada vez, pero no frena el PDF ni se repite solo */
    if (PERMANENTES.has(r.error)) {
      this.tardes = 0;
      this.error(r.error);
      return false;
    }
    this.sucia(true);
    if (r.tarde) {
      /* Unas veces seguidas se calla (la base va a contestar bien en cuanto se asiente); si no se arregla, se avisa y la espera crece */
      if (++this.tardes <= TARDES_MAX) { this.siguiente(this.tardeMs); return false; }
      this.fallar(claveDeFalla());
      return false;
    }
    this.tardes = 0;
    this.fallar(r.error);
    return false;
  }
}
