/* LAS DOS PAGINAS LEGALES: /es/privacidad/ y /es/terminos/ (registradas en Google Cloud Branding: no cambian) y, en
   ingles, /en/privacy/ y /en/terms/ (i18n/rutas.js) (paso B0 del plan freemium, 2026-11-28).

   SOLO EN ESPAÑOL, como el portal: los otros cuatro idiomas muestran el español (legalDe() cae al español y la pagina
   lleva `lang="es"` en el texto y `noindex`, para no competir con la de verdad). Cuando el fundador apruebe una
   traduccion, se añade aqui su bloque (`en: { privacidad, terminos }`) y su idioma en TRADUCIDAS; nada mas.

   LOS DATOS QUE FALTAN van entre corchetes: «[NOMBRE COMPLETO]», «[CORREO DE CONTACTO]»… Los llena el fundador, nunca
   se inventan. Mientras quede uno, la pagina dice «Borrador» y los marca, y tools/test-legal.mjs lo avisa en cada
   compilacion (con LEGAL_ESTRICTO=1 la para). «[POR REVISAR CON ABOGADO]» tambien es un dato que falta.

   LA VOZ es la de la casa: primera persona, frases cortas, palabras de todos los dias, ninguna pregunta.

   FUERA DE BUSCADORES mientras sea borrador (indexable()): ni `noindex` se quita ni entra al mapa del sitio hasta que no
   quede ningun corchete.

   FORMA. Cada documento: { titulo, lead, version, fecha, tienda?, secciones: [{ id, titulo, tienda?, bloques }] }.
   `tienda`: 'toda' (el documento entero, nota arriba) o 'parte' (la seccion, nota bajo su titulo) habla de la tienda
   de libros, que aun no existe (ver rotulos.tiendaParte / tiendaToda). Un bloque es un parrafo
   (texto, o una lista de trozos de texto y enlaces { a: 'privacidad' | 'terminos', t }) o { lista: [parrafos] }. */

export const TRADUCIDAS = ['es'];
export const DOCUMENTOS = ['privacidad', 'terminos'];

/* Lo que se busca para decir «Borrador»: cualquier corchete que abre. */
export const FALTA = /\[[^\]]*\]/g;

const CORREO = 'juanjo7opezramirez@gmail.com';

export const LEGAL = {
  es: {
    /* Lo que la pagina pone alrededor del texto (components/Legal.astro) */
    rotulos: {
      version: 'Versión',
      indice: 'En esta página',
      borrador: 'Borrador.',
      borradorTexto: 'Lo que está marcado entre corchetes todavía falta.',
      /* LA TIENDA AUN NO EXISTE (pagos, ordenes, lecturas, el nombre en las paginas: pasos C1–D1 del plan). Lo que
         habla de ella va marcado, para que nada publicado prometa algo que todavia no se hace. Cuando abra la tienda,
         se quitan `tienda` de las secciones y del documento. */
      tiendaParte: 'Lo que habla de comprar libros aplica cuando abra la tienda de libros.',
      tiendaToda: 'Esto aplica cuando abra la tienda de libros. Todavía no vendo ningún libro.'
    },
    privacidad: {
      titulo: 'Política de privacidad',
      lead: 'Qué guardo de ti, para qué, y cómo pedirme que lo corrija o lo borre.',
      version: 1,
      fecha: '28 de noviembre de 2026',
      secciones: [
        {
          id: 'quien',
          titulo: 'Quién cuida tus datos',
          bloques: [
            'Soy yo, Juan José López Ramírez, de Cajicá, Colombia. Yo soy el responsable de tus datos y quien atiende lo que me pidas sobre ellos.',
            { lista: [`Correo: ${CORREO}`, 'Teléfono: +57 314 269 4375', 'Dirección: Carrera 14B #11-467 Sur, Cajicá, Cundinamarca'] },
            'Esta política sigue la Ley 1581 de 2012 y el Decreto 1377 de 2013.'
          ]
        },
        {
          id: 'que',
          titulo: 'Qué datos guardo',
          tienda: 'parte',
          bloques: [
            { lista: [
              'Al entrar con Google: tu nombre y tu correo. Google también manda tu foto de perfil; no la uso.',
              'Si me cuentas para qué quieres entrar: ese mensaje.',
              'Al comprar un libro: qué libro, el monto, el código de la orden, la fecha y si ya pagaste. Si quieres, también el número de la transacción y el nombre de quien pagó.',
              'Mientras lees un libro comprado: qué libro abriste y cuándo. Se borra a los 90 días.',
              'Al entrar, el servicio que guarda las cuentas anota datos técnicos, como tu dirección IP y tu navegador. Es por seguridad.',
              'Si juegas en el sitio, entras como invitado: sin nombre y sin correo.'
            ] },
            'Nunca guardo datos de tu banco, de tu tarjeta ni capturas de pantalla del pago. El pago lo haces en tu propia app; yo solo miro que llegó.'
          ]
        },
        {
          id: 'para',
          titulo: 'Para qué los uso',
          tienda: 'parte',
          bloques: [
            { lista: [
              'Para dejarte entrar y saber que eres tú.',
              'Para decidir quién entra al portal.',
              'Para darte los libros que compraste y llevar la cuenta de los pagos.',
              'Para poner tu nombre en las páginas de los libros que compraste, y que no se copien.',
              'Para cuidar que nadie comparta su acceso ni abuse del sitio.',
              'Para responderte cuando me escribas.'
            ] },
            'No vendo tus datos. No los uso para publicidad.'
          ]
        },
        {
          id: 'permiso',
          titulo: 'Tu permiso',
          bloques: [
            'Uso tus datos porque tú me das permiso: cuando entras y aceptas esta política, y cuando aceptas los términos al comprar.',
            'Puedes quitarme ese permiso cuando quieras. Sin él, ya no puedo darte acceso a tu cuenta.',
            'Si tienes menos de 18 años, lee esto con tu mamá, tu papá o quien te cuida, y entra solo con su permiso.'
          ]
        },
        {
          id: 'donde',
          titulo: 'Dónde viven tus datos',
          bloques: [
            'Uso servicios de otras empresas. Sus servidores están fuera de Colombia, sobre todo en Estados Unidos:',
            { lista: [
              'Supabase guarda las cuentas y los libros (y, cuando abra la tienda, las órdenes). La función que abre los enlaces privados de un libro ve tu dirección IP, para frenar abusos.',
              'Google te deja entrar con tu cuenta y sirve las letras del sitio.',
              'GitHub Pages publica el sitio. Como todo servidor, ve tu dirección IP cuando lo visitas.',
              'YouTube, sin cookies, solo cuando le das play a un video.'
            ] },
            'Al aceptar esta política, autorizas que tus datos viajen a esos servicios. Cada uno tiene su propia política.'
          ]
        },
        {
          id: 'cuanto',
          titulo: 'Cuánto tiempo los guardo',
          tienda: 'parte',
          bloques: [
            { lista: [
              'Tu cuenta: mientras exista. Si me pides borrarla, la borro.',
              'Lo que leíste: 90 días.',
              'Las órdenes y los pagos: 10 años, porque son soporte de mis cuentas (Ley 962 de 2005, art. 28, y Código de Comercio, art. 60). Si borras tu cuenta, la orden se queda sin tu nombre ni tu correo.'
            ] },
            'Estas bases de datos existen mientras exista este sitio.'
          ]
        },
        {
          id: 'derechos',
          titulo: 'Tus derechos',
          bloques: [
            'Sobre tus datos, puedes:',
            { lista: [
              'Saber qué datos tengo de ti y cómo los uso.',
              'Corregirlos o ponerlos al día.',
              'Pedirme que los borre.',
              'Quitarme el permiso que me diste.',
              'Pedir una copia de ese permiso.',
              'Quejarte ante la Superintendencia de Industria y Comercio (SIC), después de escribirme a mí.'
            ] },
            'Todo esto es gratis.'
          ]
        },
        {
          id: 'como',
          titulo: 'Cómo pedirlo',
          bloques: [
            `Escríbeme a ${CORREO} con tu nombre, el correo con el que entras y lo que quieres.`,
            { lista: [
              'Si es una consulta, te respondo en máximo 10 días hábiles. Si necesito más tiempo, te aviso, y no pasa de 5 días hábiles más.',
              'Si es un reclamo (corregir, borrar o quitar el permiso), te respondo en máximo 15 días hábiles. Si necesito más tiempo, te aviso, y no pasa de 8 días hábiles más.'
            ] }
          ]
        },
        {
          id: 'navegador',
          titulo: 'Lo que se guarda en tu navegador',
          bloques: [
            'El sitio no usa cookies de publicidad ni de analítica. Sí guarda algunas cosas en tu propio navegador, para funcionar mejor:',
            { lista: [
              'Si elegiste claro, oscuro o según el sol. Para «según el sol», un lugar aproximado que sale de tu zona horaria, no de tu GPS.',
              'Si el sonido de los libros está encendido.',
              'El último libro que leíste y tus marcadores.',
              'Tus respuestas del primer paso. No se envían a ningún lado.',
              'Tu sesión del portal, para no pedirte entrar cada vez. Se borra al salir.',
              'Si juegas: tu número de invitado y la sala.',
              'Mientras la pestaña está abierta: notas pequeñas para recargar bien la página o volver a abrir un libro.'
            ] },
            'El idioma va en la dirección de la página: no se guarda. Puedes borrar todo esto desde la configuración de tu navegador.'
          ]
        },
        {
          id: 'cambios',
          titulo: 'Si esto cambia',
          bloques: [
            'Si cambio esta política, subo el número de versión y la fecha de arriba. Si el cambio es importante, te aviso dentro del sitio antes de que empiece a valer.',
            ['Lee también los ', { a: 'terminos', t: 'Términos' }, '.']
          ]
        }
      ]
    },

    terminos: {
      titulo: 'Términos',
      lead: 'Lo que compras cuando compras un libro aquí, cómo se paga y cómo se puede usar.',
      tienda: 'toda',
      version: 1,
      fecha: '28 de noviembre de 2026',
      secciones: [
        {
          id: 'quien',
          titulo: 'Quién vende',
          bloques: [
            'Los libros los vendo yo:',
            { lista: [
              'Juan José López Ramírez',
              'Cédula de ciudadanía: 1007529911',
              'Dirección: Carrera 14B #11-467 Sur, Cajicá, Cundinamarca, Colombia',
              'Teléfono: +57 314 269 4375',
              `Correo: ${CORREO}`
            ] }
          ]
        },
        {
          id: 'que',
          titulo: 'Qué compras',
          bloques: [
            { lista: [
              'Acceso a un libro para leerlo aquí, en el lector del sitio. No es un archivo para descargar.',
              'Es para tu cuenta: la de Google con la que entraste. No se comparte.',
              'Incluye el libro en español y en inglés, si tiene las dos ediciones.',
              'No vence y no se paga otra vez.',
              'Antes de comprar, puedes leer gratis las primeras páginas.'
            ] }
          ]
        },
        {
          id: 'precio',
          titulo: 'Precio',
          bloques: [
            'El precio sale en pesos colombianos (COP), junto al libro, antes de pagar.',
            'Para reconocer tu pago, a ese precio le sumo entre 1 y 99 pesos. El monto exacto sale en tu orden.'
          ]
        },
        {
          id: 'pago',
          titulo: 'Cómo se paga y cuándo se abre',
          bloques: [
            { lista: [
              'Pagas desde tu propia app, con Nequi (un código QR) o con Bre-B (una llave).',
              'Cada orden tiene un código, como JLR-4821, y un monto exacto. Así sé que el pago es tuyo.',
              'Cuando pagues, toca «Ya pagué». Eso no abre el libro: solo me avisa.',
              'Yo reviso en mi app que el pago llegó. Cuando lo confirmo, el libro se abre en tu cuenta y te aviso aquí mismo.',
              'Lo reviso a mano, así que puede tardar un poco.',
              'Si el pago no llega a tiempo, la orden vence. El plazo sale en la orden.'
            ] }
          ]
        },
        {
          id: 'retracto',
          titulo: 'Devoluciones y derecho de retracto',
          bloques: [
            'Un libro de aquí es contenido digital: se desbloquea en tu cuenta apenas confirmo tu pago, y desde ese momento ya lo estás usando. Por eso, una vez desbloqueado, no hay devolución del dinero ni derecho de retracto (Ley 1480 de 2011, art. 47).',
            'Antes de pagar te lo pregunto con una casilla: «Acepto que el libro se desbloquea apenas se confirme mi pago y que, desde ese momento, no hay devolución». Sin esa casilla no se crea la orden.',
            'Si pagaste y yo todavía no desbloqueo el libro, puedes cancelar la orden y te devuelvo el dinero por el mismo medio.',
            'Si el libro no abre, se ve mal o le faltan páginas, escríbeme: lo arreglo o te devuelvo el dinero. Esa garantía no se pierde.'
          ]
        },
        {
          id: 'uso',
          titulo: 'Cómo puedes usarlo',
          bloques: [
            { lista: [
              'Léelo cuanto quieras, en cualquier aparato donde entres con tu cuenta.',
              'No lo copies, no lo compartas, no lo revendas y no subas sus páginas a otro lado.',
              'Tu nombre puede aparecer en las páginas del libro que compraste. Sirve para que nadie lo copie.',
              'El libro sigue siendo de quien lo escribió: lo que compras es el acceso para leerlo.'
            ] }
          ]
        },
        {
          id: 'abuso',
          titulo: 'Si alguien abusa',
          bloques: [
            'Si una cuenta comparte su acceso, intenta saltarse el pago o daña el sitio, puedo pausarla o cerrarla. Si pasa, te escribo para contarte por qué.'
          ]
        },
        {
          id: 'pausa',
          titulo: 'Si el sitio se detiene',
          bloques: [
            'El sitio y el lector pueden pausarse un rato, por arreglos o por fallas de los servicios que uso. Hago lo posible para que vuelvan pronto, pero no puedo prometer que nunca se detengan.',
            'Un libro que compraste es tuyo de por vida en tu cuenta: lo lees dentro de este sitio, cuando quieras y en los dos idiomas. No se descarga ni se puede sacar del sitio.',
            'Si algún día dejo de vender libros, los que ya compraste siguen en tu cuenta. Si tuviera que cerrar el sitio, te aviso con tiempo.'
          ]
        },
        {
          id: 'datos',
          titulo: 'Tus datos',
          bloques: [
            ['Lo que guardo de ti y para qué está en la ', { a: 'privacidad', t: 'Política de privacidad' }, '.']
          ]
        },
        {
          id: 'contacto',
          titulo: 'Escríbeme',
          bloques: [
            `Para preguntas, pagos o reclamos: ${CORREO}.`,
            'Si no logramos entendernos, puedes acudir a la Superintendencia de Industria y Comercio (SIC).'
          ]
        },
        {
          id: 'ley',
          titulo: 'Leyes de Colombia',
          bloques: [
            'Estos términos siguen las leyes de Colombia, entre ellas la Ley 1480 de 2011, el Estatuto del Consumidor.'
          ]
        },
        {
          id: 'cambios',
          titulo: 'Si esto cambia',
          bloques: [
            'Si cambio estos términos, subo el número de versión y la fecha de arriba. Si el cambio es importante, te aviso dentro del sitio.'
          ]
        }
      ]
    }
  }
};

/* El documento de un idioma: el suyo si ya esta traducido, si no el español. `idioma` es el del TEXTO (para `lang`). */
export function legalDe(lang, doc) {
  const traducida = TRADUCIDAS.includes(lang) && LEGAL[lang] && LEGAL[lang][doc];
  const idioma = traducida ? lang : 'es';
  return { texto: traducida || LEGAL.es[doc], rotulos: LEGAL[idioma].rotulos, idioma, traducida: !!traducida };
}

/* Todos los textos de un documento, en orden (para buscar lo que falta). */
export function textosDe(d) {
  const out = [d.titulo, d.lead, d.fecha];
  const trozo = (p) => (typeof p === 'string' ? [p] : Array.isArray(p) ? p.map((x) => (typeof x === 'string' ? x : x.t)) : []);
  for (const s of d.secciones) {
    out.push(s.titulo);
    for (const b of s.bloques) {
      if (b && b.lista) b.lista.forEach((p) => out.push(...trozo(p)));
      else out.push(...trozo(b));
    }
  }
  return out;
}

/* Los datos que faltan, sin repetir: ['[NOMBRE COMPLETO]', …] */
export function pendientesDe(d) {
  return [...new Set(textosDe(d).flatMap((t) => String(t).match(FALTA) || []))];
}

/* ¿Sale en buscadores y en el mapa del sitio? Solo traducida Y sin ningun dato entre corchetes: un borrador con
   «[NOMBRE COMPLETO]» no se indexa. */
export function indexable(lang, doc) {
  const r = legalDe(lang, doc);
  return r.traducida && pendientesDe(r.texto).length === 0;
}

/* Un texto partido en trozos: { t, falta } (falta = es un dato entre corchetes). */
export function partir(texto) {
  return String(texto).split(/(\[[^\]]*\])/).filter(Boolean).map((t) => ({ t, falta: /^\[[^\]]*\]$/.test(t) }));
}
