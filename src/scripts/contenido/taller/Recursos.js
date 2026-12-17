/* PUBLICAR UN LIBRO DEL TALLER EN RECURSOS (etapa A3b). Las cuentas, sin pantalla ni red:

     proponerId(titulo)        la direccion que se propone (/es/recursos/#id): minusculas, sin acentos, sin espacios ni
                               guiones, empieza por letra, 40 como mucho, y pasa Libro.idValido
     recortarTitulo(titulo)    el titulo de un libro de Recursos mide 120 como mucho (el de una edicion admite 200)
     tipoDeEdicion(blando)     pasta blanda → «revista»; tapa dura → «tapa-dura»
     TEMAS                     los temas de Recursos (data/biblioteca.js → SECCIONES)
     veredictoDeId(...)        ¿puede ESTE libro usar ESTE id? (nunca uno protegido ni el de otro libro)
     planDeCopia(...)          de donde a donde se copia el PDF: el origen es EXACTAMENTE el `pdf` de una edicion de
                               ese libro, y el destino es un PDF de ese id en `libros` (Libro.esPdfDe). Nunca una
                               ruta libre.
     planDeCopiaLomo(...)      lo mismo para la imagen del lomo (E4a): el origen es una imagen PNG de la carpeta img/ DE
                               ESTE libro del Taller (esRutaDelLomo) y el destino, `lomos/<id>-t<huella>.png` en «portadas»
     publicarLibro({ be, … })  todo junto: vincula, copia el PDF (y el lomo), publica la fila y quita nada mas

   EL TALLER SOLO CAMBIA EL PDF (E4a, decision 6). La PRIMERA vez, el titulo y la ficha salen de la edicion. Despues,
   «como se ve en Recursos» (titulo, subtitulo, tema, ficha, etiquetas, lomo) es de Developer-Mode → Recursos y una edicion
   nueva no lo pisa. Un idioma que Recursos aun no tiene si toma su titulo y su ficha del Taller.

   La fila se publica con las reglas de siempre (Libro.validar). Publicar NO crea ni apaga enlaces privados, y el
   enlace privado no aparece en Recursos. Todo devuelve `{ ok }` o `{ error: '<clave>' }`; nada lanza. */
import { Libro, TITULO_MAX } from '../Libro.js';
import { esRutaDelLomo } from './LomoLibro.js';
import { SECCIONES } from '../../../data/biblioteca.js';
import { idiomaValido } from '../comun.js';
import { ubicacion } from '../Almacen.js';
import { ES_ID_OBRA } from './ArchivosObra.js';
import { fichaVacia, limpiarFicha } from '../../lector/ficha.js';
import { TIPOS_ELEGIBLES } from './TipoLibro.js';

export const TEMAS = SECCIONES.map((s) => ({ id: s.id, nombre: s.nombre.es }));
const ES_UUID = ES_ID_OBRA;

export function proponerId(titulo) {
  let id = String(titulo == null ? '' : titulo).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  id = id.replace(/^[0-9]+/, '').slice(0, 40);
  if (!id) id = 'libro';
  if (!Libro.idValido(id)) id = `${id.slice(0, 35)}libro`;
  return Libro.idValido(id) ? id : '';
}

export function recortarTitulo(titulo) {
  const limpio = String(titulo == null ? '' : titulo).replace(/\s+/g, ' ').trim();
  /* Por caracteres ENTEROS (Array.from): un emoji, que ocupa dos unidades, nunca se parte por la mitad. Y como el modelo del
     libro (Libro.js → limpiar) corta por unidades, se para antes de pasar de TITULO_MAX unidades: asi tampoco lo corta el. */
  if (limpio.length <= TITULO_MAX) return { texto: limpio, recortado: false };
  let salida = '';
  for (const c of Array.from(limpio)) {
    if (salida.length + c.length > TITULO_MAX) break;
    salida += c;
  }
  return { texto: salida.trim(), recortado: true };
}

export const tipoDeEdicion = (blando) => (blando === false ? 'tapa-dura' : 'revista');

/* El tipo con que queda el libro en Recursos (E3). Una edicion nueva NO lo pisa:
     1. si piden uno (`tipo`) y es de las dos tarjetas (TIPOS_ELEGIBLES) o es el mismo que el libro ya tiene (asi un «comic» que
        ya existe puede volver a pedirse sin tocarlo), ese. Cualquier otra cosa se ignora: pedir «comic» para un libro nuevo no lo crea;
     2. si no piden y el libro ya esta en Recursos, el que ya tiene (incluido «comic», que ninguna tarjeta ofrece);
     3. si no piden y es la primera vez, el de la edicion (pasta blanda → revista, dura → tapa dura). */
export function tipoParaLibro({ tipo, previo, blando }) {
  if (typeof tipo === 'string' && (TIPOS_ELEGIBLES.includes(tipo) || (previo && previo.tipo === tipo))) return tipo;
  if (previo && previo.tipo) return previo.tipo;
  return tipoDeEdicion(blando);
}

/* ¿Puede un libro del Taller usar este id?
     propio           el libro_id que YA tiene este libro (o '')
     hayOtraObra      otro libro del Taller ya lo tiene
     hayEnBiblioteca  ya hay algo con ese id en Recursos (publicado, quitado o en borrador)
   Un id protegido (los del codigo, sus alias, las anclas de la pagina) nunca vale. */
export function veredictoDeId(libroId, { propio = '', hayOtraObra = false, hayEnBiblioteca = false } = {}) {
  if (!Libro.idValido(libroId)) return { error: 'idNoValido' };
  if (propio && propio === libroId) return { ok: true, propio: true };
  if (propio) return { error: 'idCambia' };
  if (hayOtraObra || hayEnBiblioteca) return { error: 'idOcupado' };
  return { ok: true, propio: false };
}

/* El nombre DENTRO del cajon «libros» de un PDF de ESTE libro (libros/<id>/<idioma>[-<azar>].pdf), o null. Es lo unico que
   se puede quitar de Recursos desde aqui: nunca una ruta libre. */
export function nombrePdfDeRecursos(libroId, ruta) {
  if (!Libro.idValido(libroId) || typeof ruta !== 'string') return null;
  const m = ruta.match(/^libros\/([a-z][a-z0-9]*)\/([a-z]{2})(?:-[a-z0-9]{6,16})?\.pdf$/);
  if (!m || !Libro.esPdfDe(ruta, libroId, m[2])) return null;
  const u = ubicacion(ruta);
  return u && u.cajon === 'libros' && u.nombre.startsWith(`${libroId}/`) ? u.nombre : null;
}

const AZAR = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');

/* → { origen, destino, nombreOrigen, nombreDestino } | { error } */
export function planDeCopia({ obraId, edicionId, edicionPdf, libroId, lang, azar = AZAR }) {
  if (!ES_UUID.test(String(obraId)) || !ES_UUID.test(String(edicionId))) return { error: 'archivoRuta' };
  if (!Libro.idValido(libroId)) return { error: 'idNoValido' };
  if (!idiomaValido(lang)) return { error: 'archivoRuta' };
  const origen = `taller/${obraId}/ediciones/${edicionId}/original.pdf`;
  if (edicionPdf !== origen) return { error: 'archivoRuta' };
  const destino = Libro.rutaPdf(libroId, lang, azar());
  if (!destino || !Libro.esPdfDe(destino, libroId, lang)) return { error: 'archivoRuta' };
  const de = ubicacion(origen), a = ubicacion(destino);
  if (!de || !a || de.cajon !== 'taller' || a.cajon !== 'libros') return { error: 'archivoRuta' };
  return { origen, destino, nombreOrigen: de.nombre, nombreDestino: a.nombre };
}

/* LA IMAGEN DEL LOMO que tiene la obra (`pagina.lomo.imagen.ruta`), ya mirada: { ok, ruta } con la ruta buena, { ok, ruta: '' } si
   no hay, o { ok, ruta: '', rechazada: true } si hay algo pero no vale (de otro libro, con «..», que no es un PNG…). */
export function imagenDeLomoDe(pagina, obraId) {
  const lomo = pagina && typeof pagina === 'object' ? pagina.lomo : null;
  const imagen = lomo && typeof lomo === 'object' ? lomo.imagen : null;
  const ruta = imagen && typeof imagen === 'object' ? imagen.ruta : undefined;
  if (typeof ruta !== 'string' || !ruta) return { ok: true, ruta: '' };
  return esRutaDelLomo(ruta, obraId) && ruta.endsWith('.png') ? { ok: true, ruta } : { ok: true, ruta: '', rechazada: true };
}

/* → { origen, destino, nombreOrigen, nombreDestino } | { error }. El origen sale de la obra y es de SU carpeta de imagenes; el
   destino sale de la ruta de origen (misma imagen, mismo nombre) y es un lomo del Taller de ESE libro en «portadas». */
export function planDeCopiaLomo({ obraId, ruta, libroId }) {
  if (!ES_UUID.test(String(obraId))) return { error: 'archivoRuta' };
  if (!Libro.idValido(libroId)) return { error: 'idNoValido' };
  if (!esRutaDelLomo(ruta, obraId) || !ruta.endsWith('.png')) return { error: 'archivoRuta' };
  const destino = Libro.rutaLomoDelTaller(libroId, ruta);
  if (!destino || !Libro.esLomoDelTaller(destino, libroId) || !Libro.esLomoDe(destino, libroId, 'todos')) return { error: 'archivoRuta' };
  const de = ubicacion(ruta), a = ubicacion(destino);
  if (!de || !a || de.cajon !== 'taller' || a.cajon !== 'portadas') return { error: 'archivoRuta' };
  return { origen: ruta, destino, nombreOrigen: de.nombre, nombreDestino: a.nombre };
}

/* El nombre DENTRO de «portadas» de la copia del Taller de ESTE libro (lomos/<id>-t<huella>.png), o null. Es lo unico que se
   quita de «portadas» desde aqui: nunca un lomo de Developer-Mode ni uno de otro libro. */
export function nombreLomoDeRecursos(libroId, ruta) {
  if (!Libro.idValido(libroId) || !Libro.esLomoDelTaller(ruta, libroId)) return null;
  const u = ubicacion(ruta);
  return u && u.cajon === 'portadas' ? u.nombre : null;
}

/* Que se hace con el lomo en ESTA publicacion. `actual` es el `lomo` que ya tiene el libro en Recursos ({} si es nuevo).
     'sin'        la obra no tiene imagen de lomo (o este backend no sabe de lomos): se queda como esta
     'rechazado'  tiene algo, pero no vale (ruta de otro libro, rara, que no es PNG): no se copia
     'propio'     el libro ya tiene un lomo de Developer-Mode: manda ese (decision 6)
     'igual'      la copia que hay es de esta misma imagen: no se copia otra vez
     'copiar'     hay que copiarla (`destino`; `viejo`, la copia anterior del Taller, se quita despues)
     'fallo'      no se pudo ni mirar */
export async function pensarLomo({ be, obraId, libroId, actual }) {
  const t = be.taller;
  if (!t || typeof t.lomoDeObra !== 'function') return { estado: 'sin' };
  let l;
  try { l = await t.lomoDeObra(obraId); } catch (e) { return { estado: 'fallo' }; }
  if (!l || l.error) return { estado: 'fallo' };
  if (l.rechazada) return { estado: 'rechazado' };
  if (!l.ruta) return { estado: 'sin' };
  const plan = planDeCopiaLomo({ obraId, ruta: l.ruta, libroId });
  if (plan.error) return { estado: 'rechazado' };
  const hoy = actual && typeof actual === 'object' ? actual : {};
  if (Object.keys(hoy).some((k) => !(k === 'todos' && Libro.esLomoDelTaller(hoy.todos, libroId)))) return { estado: 'propio' };
  if (hoy.todos === plan.destino) return { estado: 'igual' };
  return { estado: 'copiar', destino: plan.destino, viejo: hoy.todos || '' };
}

/* LO QUE PASA AL PUBLICAR, en orden:
     1. la edicion pedida es la ULTIMA de este libro (si hay una mas nueva, se avisa)
     2. el libro de Recursos es el de ESTE libro del Taller (id nuevo y libre, o el que ya tiene), y no hay un borrador
        pendiente de el en Developer-Mode: eso NO se pisa en silencio, se pide resolverlo alli primero
     3. el libro se valida entero con una ruta provisional, ANTES de vincular ni copiar nada
     4. se vincula el id (si es la primera vez)
     5. se copia el PDF a `libros/<id>/<idioma>-<azar>.pdf`, y la imagen del lomo del Taller (si la hay) a «portadas»:
        si no se puede copiar, el libro se publica igual y se dice (`lomo: 'fallo'`)
     (el tipo: el que piden, o el que ya tiene en Recursos, o el de la edicion si es la primera vez: tipoParaLibro)
     6. se publica la fila de `biblioteca`: la PRIMERA vez se inserta (si alguien llego con ese id entre medias, no se
        pisa: «idOcupado»); si el libro ya estaba, se REEMPLAZA (mismo id), con su lomo, tono, subtitulo y etiquetas
     7. si algo falla despues de copiar, se quita el PDF copiado (y el vinculo, si era nuevo); si sale bien y habia un PDF
        anterior de ese idioma, se quita tambien
   `be` es el backend del portal (be.taller, be.contenido). */
export async function publicarLibro({ be, obraId, edicionId, libroId, lang, tema, titulo, blando, tipo }) {
  if (!be || !be.taller || !be.contenido) return { error: 'generico' };
  if (!TEMAS.some((t) => t.id === tema)) return { error: 'temaNoExiste' };
  if (!idiomaValido(lang)) return { error: 'generico' };
  const t = recortarTitulo(titulo);
  if (!t.texto) return { error: 'tituloFalta' };

  const eds = await be.taller.ediciones(obraId);
  if (eds.error) return eds;
  const edicion = eds.filas.find((e) => e.id === edicionId);
  if (!edicion) return { error: 'noExiste' };
  if (eds.filas[0].id !== edicionId) return { error: 'edicionNueva' };

  const repo = be.contenido.repositorio(Libro);
  const propio = await be.taller.libroDe(obraId);
  if (propio.error) return propio;
  const lista = await repo.listar();
  if (lista.error) return lista;
  const entrada = lista.entradas.find((x) => x.id === libroId) || null;
  const v = veredictoDeId(libroId, { propio: propio.libroId || '', hayOtraObra: false, hayEnBiblioteca: !!entrada });
  if (v.error) return v;
  if (entrada && entrada.borrador) return { error: 'hayBorrador' };

  /* Si ya estaba, se parte de lo que hay y SOLO cambia el PDF (E4a): el titulo, el subtitulo, el tema, la ficha, las etiquetas y el
     lomo son de Developer-Mode. Lo del Taller entra la primera vez, y en un idioma que Recursos aun no tiene. */
  const previo = entrada && entrada.enBase ? entrada.enBase : null;
  const base = previo ? previo.datos() : {};
  const tituloDePanel = previo && previo.titulo[lang] ? previo.titulo[lang] : '';
  const fichaDePanel = previo && base.ficha ? limpiarFicha(base.ficha[lang]) : {};
  const fichaDeEdicion = fichaVacia(edicion.ficha) ? null : limpiarFicha(edicion.ficha);
  /* Si el libro ya tiene titulo en este idioma, es de Developer-Mode y su ficha tambien: una ficha que alguien dejo vacia a proposito se respeta */
  const fichaDeAqui = tituloDePanel ? fichaDePanel : fichaDeEdicion;
  const plan = await pensarLomo({ be, obraId, libroId, actual: base.lomo });
  const armar = (ruta, lomoNuevo = '') => new Libro({
    ...base, id: libroId, idiomaOriginal: previo ? previo.idiomaOriginal : lang, publicado: true,
    seccion: previo ? previo.seccion : tema, tipo: tipoParaLibro({ tipo, previo, blando }),
    titulo: { ...(base.titulo || {}), [lang]: tituloDePanel || t.texto },
    pdf: { ...(base.pdf || {}), [lang]: ruta },
    ficha: fichaDeAqui ? { ...(base.ficha || {}), [lang]: fichaDeAqui } : { ...(base.ficha || {}) },
    lomo: lomoNuevo ? { ...(base.lomo || {}), todos: lomoNuevo } : { ...(base.lomo || {}) }
  });
  const prueba = armar(Libro.rutaPdf(libroId, lang, 'aaaaaa'), plan.estado === 'copiar' ? plan.destino : '').validar();
  if (!prueba.ok) return { error: 'invalido', errores: prueba.errores };

  /* Vincular primero: el indice unico impide que dos libros del Taller se queden con el mismo id */
  const vinculoNuevo = !v.propio;
  if (vinculoNuevo) {
    const l = await be.taller.vincularLibro(obraId, libroId);
    if (l.error) return l.error === 'repetido' ? { error: 'idOcupado' } : l;
  }
  const c = await be.taller.copiarARecursos(obraId, edicionId, libroId, lang);
  if (c.error) {
    if (vinculoNuevo) await be.taller.desvincularLibro(obraId);
    return c;
  }
  /* El lomo: una copia mala o que falla NO frena el libro (sale con el lomo de antes, y se dice) */
  let lomoEstado = plan.estado, lomoCopiado = '';
  if (plan.estado === 'copiar') {
    let lc;
    try { lc = await be.taller.copiarLomoARecursos(obraId, libroId); } catch (e) { lc = { error: 'red' }; }
    if (lc && lc.ok && lc.ruta === plan.destino) { lomoCopiado = lc.ruta; lomoEstado = 'copiado'; } else lomoEstado = 'fallo';
  }
  const p = await repo.publicar(armar(c.ruta, lomoCopiado), { nuevo: !previo });
  if (p.error) {
    /* No quedo nada a medias: ni el PDF ni el lomo copiados, ni el vinculo nuevo */
    await be.taller.quitarPdfDeRecursos(obraId, libroId, c.ruta);
    if (lomoCopiado) await be.taller.quitarLomoDeRecursos(obraId, libroId, lomoCopiado);
    if (vinculoNuevo) await be.taller.desvincularLibro(obraId);
    return p.error === 'repetido' ? { error: 'idOcupado' } : p;
  }
  /* Reemplazado con exito: el PDF anterior de ese idioma ya no lo usa nadie */
  const viejo = previo && previo.pdf[lang];
  let sueltos = 0;
  if (viejo && viejo !== c.ruta) {
    const q = await be.taller.quitarPdfDeRecursos(obraId, libroId, viejo);
    if (q.error) sueltos = 1;
  }
  /* Y la copia anterior del lomo del Taller, si la imagen cambio */
  if (lomoCopiado && plan.viejo && plan.viejo !== lomoCopiado) {
    const q = await be.taller.quitarLomoDeRecursos(obraId, libroId, plan.viejo);
    if (q.error) sueltos += 1;
  }
  return { ok: true, id: libroId, ruta: c.ruta, reemplaza: !!previo, avisos: p.avisos || [], recortado: t.recortado, sueltos, lomo: lomoEstado };
}

/* Quitar de Recursos: corta la descarga del PDF al instante; el libro sale de la web en la proxima madrugada (se arma sola hacia las 5:00 de Colombia) o con «Actualizar la web» */
export async function quitarDeRecursos({ be, obraId }) {
  if (!be || !be.taller || !be.contenido) return { error: 'generico' };
  const l = await be.taller.libroDe(obraId);
  if (l.error) return l;
  if (!l.libroId) return { error: 'noExiste' };
  return be.contenido.repositorio(Libro).quitarDeLaWeb(l.libroId);
}

/* ---- Developer-Mode pone su propio lomo (E4a) ---------------------------------------------- */
/* La copia del Taller que el libro tenia y que su lomo nuevo ya no usa: su ruta, o '' si no hay nada que quitar. Un lomo de Developer-Mode
   no se quita nunca por aqui (solo uno con la forma lomos/<id>-t<huella>.png). `antes` y `ahora` son Libros (o null). */
export function lomoViejoDelTaller(antes, ahora) {
  if (!antes || !ahora || typeof antes.id !== 'string' || antes.id !== ahora.id) return '';
  const vieja = antes.lomo && antes.lomo.todos;
  if (!Libro.esLomoDelTaller(vieja, antes.id)) return '';
  return ahora.lomo && ahora.lomo.todos === vieja ? '' : vieja;
}
/* La quita de «portadas» con la ayuda de la obra del Taller enlazada a ese libro. Nunca tumba nada: si no hay obra o algo falla, el archivo
   viejo se queda suelto (la web arma sin el, y un lomo opcional que falta no frena el libro). → { quitado } */
export async function quitarLomoViejoDelTaller({ be, publicadoAntes, nuevo }) {
  const ruta = lomoViejoDelTaller(publicadoAntes, nuevo);
  if (!ruta || !be || !be.taller || typeof be.taller.obras !== 'function' || typeof be.taller.quitarLomoDeRecursos !== 'function') return { quitado: false };
  try {
    const lista = await be.taller.obras();
    const obra = lista && lista.ok && Array.isArray(lista.filas) ? lista.filas.find((o) => o && o.libroId === publicadoAntes.id) : null;
    if (!obra) return { quitado: false };
    const r = await be.taller.quitarLomoDeRecursos(obra.id, publicadoAntes.id, ruta);
    return { quitado: !!(r && r.ok) };
  } catch (e) { return { quitado: false }; }
}
