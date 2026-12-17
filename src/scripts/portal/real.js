/* El portal hablando con Supabase de VERDAD. La forma de lo que devuelve esta
   descrita en backend.js; aqui se cumple.

   Tres reglas que se mantienen en cada funcion:
     1. NADA lanza hacia fuera: todo devuelve `{ ok }` o `{ error: '<clave>' }`,
        y la clave es una de las de textos.js → errores. Jamas se enseña el
        mensaje del servidor.
     2. NADA deja adivinar si un correo existe: pedir acceso y «olvide mi
        contraseña» responden igual exista o no el correo.
     3. Lo que se manda a las funciones SQL y a las tablas es lo minimo, y el
        servidor lo vuelve a comprobar todo (supabase/*.sql). Que esta pagina
        lo valide es cortesia, no seguridad. */
import { crearCliente } from './cliente.js';
import { CONSENTIMIENTO, ESTADOS, MOTIVO_MAX, NOMBRE_MAX, busquedaCorreo, claveDeError, codigoValido, correoValido, errorDeClave, esEstado, idiomaDe, limpiar, soloNumeros, urlPortal, urlVolverDeGoogle } from './estado.js';
import { RepositorioSupabase } from '../contenido/Repositorio.js';
import { TABLAS } from '../contenido/huella.js';
import { RepositorioTallerSupabase } from '../contenido/taller/Repositorio.js';
import { revisarArchivo } from './archivos.js';
import { ubicacion } from '../contenido/Almacen.js';
import { ES_ID_OBRA, POR_PAGINA, POR_TANDA, enTandas, listarObra, nombresDeObra } from '../contenido/taller/ArchivosObra.js';
import { SEMANAS_HISTORIA, validarLectura, validarPiedra } from './tablero.js';
import { IDS_DOMINIOS } from '../../data/portal/tablero.js';

const sinAngulos = (t) => t.replace(/[<>]/g, '');
const PERFIL_VISTO = 'estado,nombre,motivo,correo';

export async function abrirReal(cfg, lang) {
  const sb = await crearCliente({ url: cfg.url, clave: cfg.clave });
  const L = idiomaDe(lang);
  /* A donde vuelve Google o el enlace del correo: SIEMPRE esta misma pagina. */
  const volver = () => urlPortal(window.location.origin, L);
  /* Un invitado anonimo (el juego «Un mismo sentir» usa el mismo proyecto) no es alguien que entro al portal:
     cuenta como «no has entrado». El juego guarda su sesion aparte (otra clave), asi que aqui no deberia llegar. */
  const quien = (s) => (s && s.user && s.user.is_anonymous !== true ? { id: s.user.id, correo: s.user.email || '' } : null);
  /* Un error que dejaria adivinar si el correo existe se trata como «todo bien». */
  const ya = (e) => !!e && (e.code === 'user_already_exists' || e.code === 'email_exists');

  return {
    modo: 'real',

    async sesion() {
      try {
        const { data, error } = await sb.auth.getSession();
        /* Con el token vencido y sin red, el refresco falla pero la sesion SIGUE guardada:
           eso es «no se pudo saber» (undefined), no «no has entrado» (null). */
        if (error) return error.name === 'AuthRetryableFetchError' ? undefined : null;
        return quien(data.session);
      } catch (e) {
        return null;
      }
    },

    /* undefined = no se pudo saber (red); null = no hay perfil; objeto = lo que hay.
       Es el SERVIDOR quien contesta aqui: la regla (RLS) solo deja ver el perfil
       propio, asi que una sesion inventada no obtiene nada. */
    async perfil(id) {
      try {
        const [p, a] = await Promise.all([
          sb.from('perfiles').select(PERFIL_VISTO).eq('id', id).maybeSingle(),
          sb.from('admins').select('user_id').eq('user_id', id).maybeSingle()
        ]);
        if (p.error) return undefined;
        if (!p.data) return null;
        /* Un estado que esta pagina no conoce NO se hace pasar por otro: no abre nada (estado.js → pantallaPara) */
        const estado = esEstado(p.data.estado) ? p.data.estado : 'desconocido';
        return { ...p.data, estado, esAdmin: !a.error && !!a.data };
      } catch (e) {
        return undefined;
      }
    },

    async reclamarInvitacion() {
      try {
        const { data, error } = await sb.rpc('reclamar_invitacion');
        return !error && esEstado(data) ? data : null;
      } catch (e) {
        return null;
      }
    },

    async entrar(correo, clave) {
      if (!correoValido(correo)) return { error: 'correoInvalido' };
      if (typeof clave !== 'string' || !clave) return { error: 'credenciales' };
      try {
        const { error } = await sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
        return error ? { error: claveDeError(error) } : { ok: true };
      } catch (e) {
        return { error: 'red' };
      }
    },

    async registrar({ nombre, correo, clave, motivo }) {
      const n = sinAngulos(limpiar(nombre, 80));
      if (!n) return { error: 'nombreVacio' };
      if (!correoValido(correo)) return { error: 'correoInvalido' };
      const malaClave = errorDeClave(clave);
      if (malaClave) return { error: malaClave };
      try {
        const { data, error } = await sb.auth.signUp({
          email: correo.trim(),
          password: clave,
          options: {
            emailRedirectTo: volver(),
            data: { nombre: n, motivo: sinAngulos(limpiar(motivo, 300)) }
          }
        });
        if (ya(error)) return { ok: true, necesitaCorreo: true };
        if (error) return { error: claveDeError(error) };
        return { ok: true, necesitaCorreo: !data.session };
      } catch (e) {
        return { error: 'red' };
      }
    },

    async google() {
      try {
        /* Solo la tarjeta llama aqui, y su boton lleva encima la linea legal: Google vuelve con la MARCA
           (?acepto=<version>) y entrar.js guarda la aceptacion una vez (estado.js → urlVolverDeGoogle). */
        const { error } = await sb.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: urlVolverDeGoogle(window.location.origin, L), queryParams: { prompt: 'select_account' } }
        });
        return error ? { error: claveDeError(error) === 'generico' ? 'google' : claveDeError(error) } : { ok: true };
      } catch (e) {
        return { error: 'google' };
      }
    },

    async recuperar(correo) {
      if (!correoValido(correo)) return { error: 'correoInvalido' };
      try {
        const { error } = await sb.auth.resetPasswordForEmail(correo.trim(), { redirectTo: volver() });
        const clave = error ? claveDeError(error) : null;
        return clave === 'demasiados' || clave === 'red' ? { error: clave } : { ok: true };
      } catch (e) {
        return { error: 'red' };
      }
    },

    async nuevaClave(clave) {
      const mala = errorDeClave(clave);
      if (mala) return { error: mala };
      try {
        const { error } = await sb.auth.updateUser({ password: clave });
        return error ? { error: claveDeError(error) } : { ok: true };
      } catch (e) {
        return { error: 'red' };
      }
    },

    async guardarMotivo(id, texto) {
      try {
        const { error } = await sb.from('perfiles').update({ motivo: sinAngulos(limpiar(texto, 300)) }).eq('id', id);
        return error ? { error: 'generico' } : { ok: true };
      } catch (e) {
        return { error: 'red' };
      }
    },

    async salir() {
      try { await sb.auth.signOut({ scope: 'local' }); } catch (e) { /* ya no hay sesion que cerrar */ }
      return { ok: true };
    },

    /* El cambio se avisa en el turno siguiente (setTimeout 0): lo pide la
       documentacion de Supabase, porque dentro de la funcion no se puede esperar a
       otras llamadas de auth sin trabar el cliente. */
    alCambiar(cb) {
      const { data } = sb.auth.onAuthStateChange((evento, sesion) => {
        setTimeout(() => cb(evento, quien(sesion)), 0);
      });
      return () => data.subscription.unsubscribe();
    },

    /* ---- El codigo de 6 numeros de una app (TOTP), para la cuenta del admin ----
       Lo pide el panel (panel.js): «Seguridad» para ponerlo y la pantalla del codigo
       para entrar. Con supabase/006_admin_aal2.sql aplicado, sin el codigo la base
       no abre nada de admin: es el SERVIDOR quien lo exige, no esta pagina. */
    mfa: {
      /* undefined = no se pudo saber. `siguiente` es 'aal2' si la cuenta tiene codigo. */
      async nivel() {
        try {
          const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
          if (error || !data) return undefined;
          return { actual: data.currentLevel || 'aal1', siguiente: data.nextLevel || 'aal1' };
        } catch (e) { return undefined; }
      },
      /* Los dispositivos ya confirmados (los que se quedaron a medias no cuentan). */
      async factores() {
        try {
          const { data, error } = await sb.auth.mfa.listFactors();
          if (error || !data) return { error: 'generico' };
          const lista = (data.totp || []).map((f) => ({ id: f.id, nombre: typeof f.friendly_name === 'string' ? f.friendly_name : '', creado: f.created_at }));
          return { ok: true, lista };
        } catch (e) { return { error: 'red' }; }
      },
      /* Empieza a añadir un dispositivo: devuelve el QR (una imagen SVG en `data:`) y la
         clave para escribirla a mano. Lo que quedo a medias de otra vez se borra antes. */
      async inscribir() {
        try {
          const previo = await sb.auth.mfa.listFactors();
          for (const f of (previo.data && previo.data.all) || []) {
            if (f.factor_type === 'totp' && f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
          }
          const nombre = `The Alef Code · ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`;
          const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: nombre });
          if (error || !data || !data.totp) return { error: error ? claveDeError(error) : 'generico' };
          const qr = data.totp.qr_code;
          if (typeof qr !== 'string' || !/^data:image\/svg\+xml[;,]/.test(qr)) return { error: 'generico' };
          return { ok: true, id: data.id, qr, secreto: typeof data.totp.secret === 'string' ? data.totp.secret : '' };
        } catch (e) { return { error: 'red' }; }
      },
      /* Confirma el dispositivo nuevo con su primer codigo. Al confirmarlo, la sesion
         pasa a nivel 2 y las demas sesiones de la cuenta se cierran (Supabase). */
      async confirmar(id, codigo) {
        if (!codigoValido(codigo)) return { error: 'codigoMalo' };
        try {
          const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: id, code: soloNumeros(codigo) });
          return error ? { error: claveDeError(error) } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      /* Entrar con el codigo: con el primer dispositivo confirmado (todos dan el mismo
         resultado; el codigo se comprueba contra el que lo genero). */
      async verificar(codigo) {
        if (!codigoValido(codigo)) return { error: 'codigoMalo' };
        try {
          const { data, error } = await sb.auth.mfa.listFactors();
          if (error || !data) return { error: 'generico' };
          const limpio = soloNumeros(codigo);
          let ultimo = 'codigoMalo';
          for (const f of data.totp || []) {
            const r = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: limpio });
            if (!r.error) return { ok: true };
            ultimo = claveDeError(r.error);
            if (ultimo !== 'codigoMalo') break;      // red, demasiados…: no se insiste con los demas
          }
          return { error: ultimo };
        } catch (e) { return { error: 'red' }; }
      },
      async quitar(id) {
        try {
          const { error } = await sb.auth.mfa.unenroll({ factorId: id });
          return error ? { error: claveDeError(error) } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      /* Saca la cuenta de cualquier OTRO navegador donde haya quedado abierta (esta sigue). */
      async cerrarOtras() {
        try {
          const { error } = await sb.auth.signOut({ scope: 'others' });
          return error ? { error: claveDeError(error) } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      }
    },

    /* ---- Para el panel del admin. Cada una la protege el SERVIDOR (RLS y
       decidir_acceso): si quien llama no es admin, vuelve vacio o con error. ---- */
    accesos: {
      /* Una consulta POR ESTADO, con su total: si alguien inunda la cola de pendientes, lo
         ya decidido no se sale de la lista, y el panel dice cuantas hay de mas. */
      async listarPerfiles() {
        try {
          /* Los que esperan, en orden de llegada (el primero que pidio, primero); lo ya
             decidido, lo mas reciente arriba. */
          const una = (estado) => sb.from('perfiles')
            .select('id,correo,nombre,motivo,estado,creado,decidido_en', { count: 'exact' })
            .eq('estado', estado)
            .order('creado', { ascending: estado === 'pendiente' }).limit(100);
          /* Los lectores solo se CUENTAN (pueden ser muchos y no piden nada): la lista sale con listarLectores() */
          const lectores = sb.from('perfiles').select('id', { count: 'exact', head: true }).eq('estado', 'lector');
          const [p, a, r, l] = await Promise.all([una('pendiente'), una('aprobado'), una('rechazado'), lectores]);
          if (p.error || a.error || r.error || l.error) return { error: 'generico' };
          return {
            ok: true,
            filas: [...(p.data || []), ...(a.data || []), ...(r.data || [])],
            totales: { pendiente: p.count || 0, aprobado: a.count || 0, rechazado: r.count || 0, lector: l.count || 0 }
          };
        } catch (e) { return { error: 'red' }; }
      },
      /* Los 100 lectores mas recientes, solo cuando el admin lo pide («Ver lectores»); con `busqueda`, los que tienen ese
         trozo en el correo (estado.js → busquedaCorreo deja solo letras de correo: nada de comodines ni comas) */
      async listarLectores(busqueda = '') {
        const b = busquedaCorreo(busqueda);
        try {
          let q = sb.from('perfiles').select('id,correo,nombre,motivo,estado,creado,decidido_en').eq('estado', 'lector');
          if (b) q = q.ilike('correo', `%${b}%`);
          const { data, error } = await q.order('creado', { ascending: false }).limit(100);
          return error ? { error: 'generico' } : { ok: true, filas: data || [] };
        } catch (e) { return { error: 'red' }; }
      },
      async decidir(id, estado) {
        if (!ESTADOS.includes(estado)) return { error: 'generico' };
        try {
          const { error } = await sb.rpc('decidir_acceso', { p_usuario: id, p_estado: estado });
          return error ? { error: 'generico' } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      async listarInvitaciones() {
        try {
          const { data, error } = await sb.from('invitaciones')
            .select('correo,creada,caduca,usada_en')
            .order('creada', { ascending: false }).limit(200);
          return error ? { error: 'generico' } : { ok: true, filas: data || [] };
        } catch (e) { return { error: 'red' }; }
      },
      /* Re-invitar a alguien: se borra la invitacion anterior (usada o caducada) y
         se crea una nueva; la tabla no deja «cambiar», solo crear y borrar. */
      async invitar(correo) {
        if (!correoValido(correo)) return { error: 'correoInvalido' };
        const c = correo.trim().toLowerCase();
        try {
          const borrar = await sb.from('invitaciones').delete().eq('correo', c);
          if (borrar.error) return { error: 'generico' };
          const { error } = await sb.from('invitaciones').insert({ correo: c });
          return error ? { error: 'generico' } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      async borrarInvitacion(correo) {
        try {
          const { error } = await sb.from('invitaciones').delete().eq('correo', String(correo).toLowerCase());
          return error ? { error: 'generico' } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      }
    },

    /* ---- La cuenta de cada persona (panel → Perfil; supabase/018). Solo la fila propia: lo dicen las
       reglas de la base (RLS) y las funciones, que leen quien eres de la sesion y no de lo que se manda. ---- */
    cuenta: {
      /* undefined = no se pudo saber; si no, { version, en } (los dos null si aun no acepto nada) */
      async consentimiento(id) {
        try {
          const { data, error } = await sb.from('perfiles').select('consentimiento_version,consentimiento_en').eq('id', id).maybeSingle();
          if (error || !data) return undefined;
          return { version: typeof data.consentimiento_version === 'string' ? data.consentimiento_version : null, en: data.consentimiento_en || null };
        } catch (e) { return undefined; }
      },
      async aceptar() {
        try {
          const { data, error } = await sb.rpc('guardar_consentimiento', { p_version: CONSENTIMIENTO });
          return error ? { error: claveDeError(error) } : { ok: true, version: CONSENTIMIENTO, en: data };
        } catch (e) { return { error: 'red' }; }
      },
      async guardarNombre(id, nombre) {
        const n = sinAngulos(limpiar(nombre, NOMBRE_MAX));
        if (!n) return { error: 'nombreVacio' };
        try {
          /* Se pide la fila de vuelta: si la regla no dejo cambiar ninguna (otra cuenta, sesion vencida), no fue «Guardado» */
          const { data, error } = await sb.from('perfiles').update({ nombre: n }).eq('id', id).select('nombre');
          if (error || !Array.isArray(data) || data.length !== 1) return { error: 'generico' };
          return { ok: true, nombre: typeof data[0].nombre === 'string' ? data[0].nombre : n };
        } catch (e) { return { error: 'red' }; }
      },
      /* «Quiero ser miembro»: devuelve el estado en que queda la cuenta (pendiente, si era lectora). Tras un «ahora no»
         la base contesta 'espera:N' (faltan N dias, de 1 a 7) y no cambia nada. */
      async pedirSerMiembro(motivo) {
        try {
          const { data, error } = await sb.rpc('pedir_ser_miembro', { p_motivo: sinAngulos(limpiar(motivo, MOTIVO_MAX)) });
          if (error) return { error: claveDeError(error) };
          const espera = typeof data === 'string' ? /^espera:([1-7])$/.exec(data) : null;
          if (espera) return { error: 'esperaMiembro', dias: Number(espera[1]) };
          return esEstado(data) ? { ok: true, estado: data } : { error: 'generico' };
        } catch (e) { return { error: 'red' }; }
      }
    },

    /* Developer-Mode → Taller (supabase/012): solo el admin. Sus archivos van al cajon privado «taller». */
    taller: Object.assign(Object.create(new RepositorioTallerSupabase(sb)), {
      async subir(ruta, archivo) {
        const r = await revisarArchivo(ruta, archivo);
        if (r.error) return r;
        if (r.donde.cajon !== 'taller') return { error: 'archivoRuta' };
        try {
          const { error } = await sb.storage.from('taller').upload(r.donde.nombre, archivo, { contentType: r.donde.mime, upsert: false, ...(r.donde.nombre.includes('/ediciones/') ? { cacheControl: '0' } : {}) });
          return error ? { error: 'subida' } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      async bajar(ruta) {
        const donde = ubicacion(ruta);
        if (!donde || donde.cajon !== 'taller') return { error: 'archivoRuta' };
        try {
          const { data, error } = await sb.storage.from('taller').download(donde.nombre);
          return error || !data ? { error: 'red' } : { ok: true, blob: data };
        } catch (e) { return { error: 'red' }; }
      },
      /* Todo lo que guarda un libro en el cajon, con su peso: para decir cuanto libera y para borrarlo */
      archivos(obraId) {
        return listarObra((carpeta, desde) => sb.storage.from('taller').list(carpeta, { limit: POR_PAGINA, offset: desde, sortBy: { column: 'name', order: 'asc' } }), obraId);
      },
      /* Borra solo dentro de `taller/<obraId>/`. Devuelve cuantos no se pudieron quitar. */
      async borrarArchivos(obraId, rutas) {
        if (!ES_ID_OBRA.test(String(obraId))) return { error: 'invalido' };
        const nombres = nombresDeObra(rutas, obraId);
        let quitados = 0;
        for (const tanda of enTandas(nombres, POR_TANDA)) {
          try {
            const { data, error } = await sb.storage.from('taller').remove(tanda);
            if (!error && Array.isArray(data)) quitados += data.length;
          } catch (e) { /* esa tanda queda contada como no quitada */ }
        }
        /* Lo que el filtro aparto (nombres raros) tambien queda: se cuenta, no se calla */
        return { ok: true, faltan: new Set(rutas).size - quitados };
      }
    }),

    /* ---- Self-Mode → Tablero (supabase/009): solo el admin, solo lo suyo (RLS: user_id y es_admin() con
       aal2). Todo devuelve `{ ok }` o `{ error }` y el texto del servidor no sale nunca. ---- */
    tablero: {
      async lecturas(semana) {
        const v = validarLectura({ semana, clave: IDS_DOMINIOS[0], cargue: true });
        if (v.error) return v;
        try {
          const { data, error } = await sb.from('tablero_lecturas').select('clave,cargue,nota').eq('semana', semana).limit(100);
          return error ? { error: claveDeError(error) } : { ok: true, filas: data || [] };
        } catch (e) { return { error: 'red' }; }
      },
      async historial(clave) {
        if (!IDS_DOMINIOS.includes(clave)) return { error: 'generico' };
        try {
          const { data, error } = await sb.from('tablero_lecturas').select('semana,cargue,nota').eq('clave', clave)
            .order('semana', { ascending: false }).limit(SEMANAS_HISTORIA);
          return error ? { error: claveDeError(error) } : { ok: true, filas: data || [] };
        } catch (e) { return { error: 'red' }; }
      },
      async marcar(lectura) {
        const v = validarLectura(lectura);
        if (v.error) return v;
        try {
          const { error } = await sb.from('tablero_lecturas').upsert(v.valor, { onConflict: 'user_id,semana,clave' });
          return error ? { error: claveDeError(error) } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      async quitar(semana, clave) {
        const v = validarLectura({ semana, clave, cargue: true });
        if (v.error) return v;
        try {
          const { error } = await sb.from('tablero_lecturas').delete().eq('semana', semana).eq('clave', clave);
          return error ? { error: claveDeError(error) } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      async piedras() {
        try {
          const { data, error } = await sb.from('tablero_piedras').select('eje,piedra,desde').order('desde', { ascending: false }).limit(200);
          return error ? { error: claveDeError(error) } : { ok: true, filas: data || [] };
        } catch (e) { return { error: 'red' }; }
      },
      async ponerPiedra(p) {
        const v = validarPiedra(p);
        if (v.error) return v;
        try {
          const { error } = await sb.from('tablero_piedras').upsert(v.valor, { onConflict: 'user_id,eje,desde' });
          return error ? { error: claveDeError(error) } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      }
    },

    /* ---- Developer-Mode: libros, casas y etapas (supabase/007). Escribe solo el admin
       con su codigo (RLS + es_admin() con aal2); el panel valida antes con las mismas
       reglas (src/scripts/contenido/). ---- */
    contenido: {
      repositorio: (Tipo) => new RepositorioSupabase(sb, Tipo),
      /* Solo «id, editado» de lo PUBLICADO en las tres tablas, con el mismo orden y tope que el armado de la madrugada
         (tools/revisar-cambios.mjs): «¿Ya esta en la web?» (panel/dev/EstadoWeb.js) los compara con la huella de la web.
         `editado` llega como texto, tal cual lo manda PostgREST (supabase-js no lo convierte a fecha): la huella lo usa asi. */
      async filasPublicadas() {
        try {
          const listas = await Promise.all(TABLAS.map((t) => sb.from(t).select('id,editado').eq('publicado', true).order('orden', { ascending: true }).limit(500)));
          const filas = {};
          for (let i = 0; i < TABLAS.length; i++) {
            const { data, error } = listas[i];
            if (error || !Array.isArray(data)) return { error: 'red' };
            filas[TABLAS[i]] = data;
          }
          return { ok: true, filas };
        } catch (e) { return { error: 'red' }; }
      },
      /* Sube `archivo` a la `ruta` del almacen (Almacen.js dice en que cajon y con que
         nombre). Antes, aqui mismo: que sea del tipo que dice ser (sus primeros bytes), que
         no pase su tope y que la ruta sea una de las conocidas. */
      async subir(ruta, archivo) {
        const r = await revisarArchivo(ruta, archivo);
        if (r.error) return r;
        try {
          const { error } = await sb.storage.from(r.donde.cajon).upload(r.donde.nombre, archivo, { contentType: r.donde.mime, upsert: true, cacheControl: '3600' });
          return error ? { error: 'subida' } : { ok: true };
        } catch (e) { return { error: 'red' }; }
      },
      /* Una imagen ya subida, para enseñarla en el panel (se pinta en un canvas: la politica
         de contenido no deja <img> de fuera, y no hace falta abrirla) */
      async descargar(ruta) {
        const donde = ubicacion(ruta);
        if (!donde || donde.cajon !== 'portadas') return { error: 'archivoRuta' };
        try {
          const { data, error } = await sb.storage.from(donde.cajon).download(donde.nombre);
          return error || !data ? { error: 'red' } : { ok: true, blob: data };
        } catch (e) { return { error: 'red' }; }
      }
    }
  };
}
