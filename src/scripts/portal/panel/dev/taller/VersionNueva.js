/* «HAY UNA VERSIÓN NUEVA»: el Taller se queda abierto horas y el sitio se publica mientras tanto. Una pestaña vieja no tiene lo nuevo y,
   al guardar, puede borrar datos que no conoce. Esto lo nota y ofrece guardar y recargar; nunca recarga solo.

   Como lo nota: cada publicacion cambia el nombre de los archivos que la pagina carga (/_astro/…). Se vuelve a pedir esta misma pagina y
   se miran los suyos: si alguno de los que estan corriendo aqui ya no sale, hay otra version. Sin red, o con una respuesta rara, no dice
   nada. En desarrollo no hay /_astro/: nunca avisa.
   Cuando: al volver a la pestaña y cada CADA_MS con ella a la vista, y nunca dos veces en MINIMO_MS. */
export const CADA_MS = 10 * 60 * 1000;
export const MINIMO_MS = 60 * 1000;
export const DESPUES_MS = 30 * 60 * 1000;

const GUION = /<script\b[^>]*\bsrc\s*=\s*["']?(\/_astro\/[^"'\s>?]+)/gi;
export const guionesDe = (html) => (typeof html === 'string' ? [...new Set([...html.matchAll(GUION)].map((m) => m[1]))] : []);
/* ¿La pagina publicada ya no trae alguno de los guiones que corren aqui? Una pagina sin ninguno (un error, un corte) no cuenta. */
export const esOtraVersion = (propios, html) => {
  const suyos = new Set(guionesDe(html));
  return propios.length > 0 && suyos.size > 0 && propios.some((x) => !suyos.has(x));
};

export class VersionNueva {
  /* `caja`: la tarjeta del aviso; `abierto()`: ¿hay un libro en la mesa?; `alGuardar()`: guarda todo y dice si quedo; `alRecargar()` */
  constructor(caja, { abierto, alGuardar, alFallar, alRecargar, alAvisar = () => {}, pedir = (u) => fetch(u, { cache: 'no-store', credentials: 'omit' }) }) {
    Object.assign(this, { caja, abierto, alGuardar, alFallar, alRecargar, alAvisar, pedir });
    this.propios = guionesDe([...document.querySelectorAll('script[src]')].map((s) => `<script src="${s.getAttribute('src')}">`).join(''));
    this.ultima = Date.now();
    this.callada = 0;
    this.hay = false;
    this.si = caja.querySelector('[data-tal-version-si]');
    this.si.addEventListener('click', () => this.recargar());
    caja.querySelector('[data-tal-version-luego]').addEventListener('click', () => { this.callada = Date.now() + DESPUES_MS; this.pintar(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.mirar(); });
    window.addEventListener('focus', () => this.mirar());
    setInterval(() => this.mirar(), CADA_MS);
  }

  async mirar() {
    if (this.hay) { this.pintar(); return; }
    if (document.hidden || !this.propios.length || Date.now() - this.ultima < MINIMO_MS) return;
    this.ultima = Date.now();
    try {
      const r = await this.pedir(`${location.pathname}?v=${this.ultima}`);
      if (!r.ok) return;
      this.hay = esOtraVersion(this.propios, await r.text());
    } catch (e) { return; /* sin red: otra vez sera */ }
    this.pintar();
  }

  pintar() {
    const estaba = !this.caja.hidden, ver = this.hay && this.abierto() && Date.now() >= this.callada;
    this.caja.hidden = !ver;
    if (ver && !estaba) this.alAvisar();      // tambien para quien no lo ve: lo lee el anuncio del Taller
  }

  async recargar() {
    if (this.si.disabled) return;
    this.si.disabled = true;
    try {
      if (await this.alGuardar()) this.alRecargar(); else this.alFallar();
    } catch (e) { this.alFallar(); } finally { this.si.disabled = false; }
  }
}
