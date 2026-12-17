/* COMO SE VE UN LOMO EN EL ESTANTE: las cuentas del paso «Revisar» del editor de Recursos, sin pantalla.

   La estanteria (styles/biblioteca.css) da a cada lomo un hueco: de ancho, una parte del alto de la fila (--w-fino .2, --w-medio
   .245, --w-grueso .3; --w-revista .17) y, la revista, solo el 88 % del alto. Aqui estan esos mismos numeros para dibujar el
   mismo hueco en la vista previa. Si alguien cambia la hoja de estilo, estos numeros se cambian con ella (lo vigila
   tools/test-biblioteca.mjs). */
const ANCHO = { fino: 0.2, medio: 0.245, grueso: 0.3 };
const REVISTA = { ancho: 0.17, alto: 0.88 };

/* → { ratio, alto }: `ratio` es ancho / alto del hueco; `alto`, la parte del alto de la fila que ocupa (1 = entero).
   El comic es de pasta blanda, como la revista. Sin grosor (o uno raro), el medio. */
export function formaDelLomo(tipo, grosor) {
  if (tipo === 'revista' || tipo === 'comic') return { ratio: REVISTA.ancho / REVISTA.alto, alto: REVISTA.alto };
  const a = typeof grosor === 'string' && Object.prototype.hasOwnProperty.call(ANCHO, grosor) ? ANCHO[grosor] : ANCHO.medio;
  return { ratio: a, alto: 1 };
}

/* El lomo que viene del Taller (E4a) es la tapa del libro de verdad: no pide la forma de ningun grosor. El estante le da su ANCHO por
   proporcion (el de la imagen, entre .10 y .30 del alto del lomo) y la imagen se ve ENTERA, sin recortar. → { ratio, alto } como
   formaDelLomo, o null si la proporcion no es un numero. Biblioteca.astro hace la misma cuenta en linea (y la vigila tools/test-biblioteca.mjs). */
export const TALLER_ANCHO = { min: 0.1, max: 0.3 };
export function formaDelTaller(proporcion, tipo) {
  if (typeof proporcion !== 'number' || !Number.isFinite(proporcion) || proporcion <= 0) return null;
  return { ratio: Math.min(TALLER_ANCHO.max, Math.max(TALLER_ANCHO.min, proporcion)), alto: tipo === 'revista' || tipo === 'comic' ? REVISTA.alto : 1 };
}

const medidaBuena = (m) => !!m && Number.isFinite(m.w) && Number.isFinite(m.h) && m.w > 0 && m.h > 0;

/* «object-fit: cover» en cuentas: de una imagen `img` ({ w, h }) se toma el rectangulo `s` que tiene la forma de `caja` y llena la
   caja, cortando lo que sobra por igual a cada lado. Nunca se estira. → { s: { x, y, w, h } } o null si una medida no es una medida */
export function encajeCubrir(img, caja) {
  if (!medidaBuena(img) || !medidaBuena(caja)) return null;
  const k = Math.max(caja.w / img.w, caja.h / img.h);
  const w = caja.w / k, h = caja.h / k;
  return { s: { x: (img.w - w) / 2, y: (img.h - h) / 2, w, h } };
}

/* «object-fit: contain» en cuentas: la imagen `img` entera, centrada y sin estirarse, dentro de `caja`. → { d: { x, y, w, h } } o null */
export function encajeContener(img, caja) {
  if (!medidaBuena(img) || !medidaBuena(caja)) return null;
  const k = Math.min(caja.w / img.w, caja.h / img.h);
  const w = img.w * k, h = img.h * k;
  return { d: { x: (caja.w - w) / 2, y: (caja.h - h) / 2, w, h } };
}
