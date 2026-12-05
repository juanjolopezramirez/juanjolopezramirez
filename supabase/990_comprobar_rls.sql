-- ÁLEF · 990 · Comprobar que las reglas están puestas
--
-- Solo LEE: no cambia nada. Pégalo en Supabase → SQL Editor → Run después de
-- 001..008 (y de la semilla). El editor enseña el resultado de la ÚLTIMA
-- consulta; si quieres ver las otras, córrelas una a una (selecciona y Run).
--
-- Cómo leerlo:
--   1. «Tablas sin RLS»            DEBE salir vacía.
--   2. «Tablas con RLS y sin reglas» DEBE salir vacía.
--   3. «Lo que puede hacer anon»   solo SELECT en entradas, libros, tarjetas, videos y,
--                                  tras 007, biblioteca, casas y etapas.
--   4. «Funciones que anon puede ejecutar» DEBE salir vacía (las de disparador no cuentan;
--                                  tampoco rutas_validas, claves_de_idioma ni pdf_de_libro de 007).
--   5. «Funciones sin search_path»  DEBE salir vacía.
--   6. «authenticated»             coincide con lo que da cada archivo (001..003 y 007).
--   7. «Cajones»                   portadas público, videos privado y, tras 007, libros
--                                  PRIVADO (application/pdf, 50 MB).
--   8. «storage.objects»           deben estar las cuatro reglas alef_admin_* y, tras 007,
--                                  las cinco alef_libros_* (cuatro del admin y la de leer
--                                  los PDF de libros publicados).
--  14. «Tablas de Developer-Mode»  tras 007: las tres, con sus dos reglas cada una.
--   9. «puede_cambiarse_el_estado» DEBE decir false.
--  10. «Admins»                    DEBE decir 1 (tú) una vez hecha la semilla.
--  11. «es_admin_pide_codigo»      true una vez aplicado 006 (antes, false).
--  12. «Admins sin dispositivo»    DEBE salir vacía una vez aplicado 006.
--  13. «Reglas que leen admins»    DEBE salir vacía: todo pasa por es_admin().
--  Tras 008 (borradores):
--  15. «Borradores»                rls true, anon_lee false, una regla del admin (ALL).
--  16. «Regla del PDF»             solo biblioteca_pdf_check.
--  17. «pdf_de_libro»              true, true, false, false.
--  18. «entiende_el_azar»          true.
--  19. «casas_clase_fija»          una fila.
--  Tras 009 (tablero):
--  20. «Tablero»                   dos filas (lecturas y piedras): rls true, anon_lee false, una regla
--                                  tablero_*_solo_lo_mio:ALL cada una.
--  Tras 013 (compartir con un enlace privado):
--  24. «Compartir»                 dos filas (ediciones y enlaces): rls true, anon_lee false, una regla
--                                  *_todo_el_admin:ALL cada una.
--  24. tambien anon_escribe false.
--  25. «Lo que el admin cambia»    true SOLO en taller_enlaces · revocado y, tras 016, en taller_ediciones · ficha.
--  26. «Disparadores y funciones»  2 disparadores; las tres funciones: security_definer false, anon y authenticated
--                                  false, service_role true solo en taller_contar_vista.
--  27. «vista y actividad»         UNA regla sobre casas.id (reglas_sobre_casas_id = 1), true, y la columna libro_id.
--  Tras 014 (publicar en Recursos):
--  28. «Índice de libro_id»        UNA fila con es_unico_parcial = true; y ninguna llave foránea de taller_obras (sale vacía).
--  29. «Disparadores y funciones»  3 disparadores en taller_obras (tgenabled O); las dos funciones: false, false, false; y true.
--  30. «rev e libro_id»            true y true (si no, pega 014 después de 012).
--  Tras 016 (la ficha del libro):
--  31. «Ficha»                     tres filas (taller_obras, taller_ediciones, biblioteca): jsonb, not null, '{}'::jsonb.
--  32. «Sus reglas»                tres filas: *_ficha_check con ficha_valida (obras, ediciones) y fichas_validas (biblioteca).
--  33. «Quién escribe la ficha»    anon_cambia_ficha false en las tres; el admin true en las tres.
--  34. «Funciones de la ficha»     las dos: security_definer false, anon false, authenticated true.
--  35. «ficha_valida»              true, true, false, false, false, false, false (en ese orden); y fichas_validas true, false.
--  Tras 018 (lectores):
--  27. (otra vez)                  reserva_vista_y_actividad true y, tras 018, reserva_privacidad_y_terminos true.
--  36. «018 sigue puesto»          UNA fila, todo true. Si algo sale false, pegaste 001 (o 013) despues de 018: pega
--                                  018 otra vez. (NUNCA pegues 001 despues de 018.)
--  37. «Estados»                   cuantas cuentas hay en cada estado (lector, pendiente, aprobado, rechazado). Solo mira.
--  38. «Perfiles de invitados»     DEBE salir vacia: ningun invitado anonimo del juego tiene perfil.
--  39. «Funciones de 018»          tres filas (es_lector, guardar_consentimiento, pedir_ser_miembro): security_definer
--                                  true, con_search_path true, anon_ejecuta false, authenticated_ejecuta true.
--  40. «Lo que nadie se cambia»    false en las seis: ni el estado, ni el consentimiento, ni pedido_en se cambian a mano;
--                                  y anon_lee false (quien no ha entrado no lee perfiles).
--  41. «Invitados fuera»           UNA fila: perfiles_sin_invitados, RESTRICTIVE.
--  42. «Tablas sin dueño»          DEBE salir vacia: ninguna tabla con RLS se queda sin el bloqueo de invitados Y sin una
--                                  regla que mire quien eres (es_admin() o auth.uid()).
--  Los Advisors de Supabase (Security) avisarán, y está bien, de las 4 funciones
--  «security definer» que un usuario con sesión puede ejecutar (es_admin,
--  esta_aprobado, decidir_acceso, reclamar_invitacion): es a propósito y cada una
--  se comprueba por dentro.
--   (Si alguna vez creaste en este proyecto una tabla «solicitudes» de una versión
--   vieja del sitio, la consulta 1 o la 3 la enseñarán: bórrala con
--   «drop table public.solicitudes; drop function public.estado_solicitud(text);».)
-- Además, en el panel de Supabase → Advisors (Security y Performance): no debe
-- avisar de tablas sin RLS.

-- 1. Tablas sin RLS
select c.relname as tabla_sin_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
 order by 1;

-- 2. Tablas con RLS y sin ninguna regla (nadie podría ni leerlas: casi seguro un olvido)
select c.relname as tabla_sin_reglas
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
   and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
 order by 1;

-- 3. Lo que puede hacer alguien que NO ha entrado (anon)
-- (se pregunta directamente a Postgres con has_table_privilege: así cuenta
-- también lo que se heredó de PUBLIC, que information_schema no enseña)
select c.relname as tabla, p as permiso
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
 where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
   and has_table_privilege('anon', c.oid, p)
 order by 1, 2;

-- 4. Funciones de public que alguien sin entrar puede ejecutar
select p.proname as funcion_que_anon_puede_ejecutar
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.prorettype <> 'trigger'::regtype
   and has_function_privilege('anon', p.oid, 'execute')
 order by 1;

-- 5. Funciones «security definer» sin search_path fijo (DEBE salir vacía)
select p.proname as funcion_sin_search_path
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.prosecdef and (p.proconfig is null or not exists (
         select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
 order by 1;

-- 6. Lo que puede hacer alguien que SÍ entró (authenticated) en public
select c.relname as tabla, string_agg(p, ', ' order by p) as permisos
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
 where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
   and has_table_privilege('authenticated', c.oid, p)
 group by 1 order by 1;

-- 7. Los cajones de archivos: «portadas» público, «videos» privado
select id, public as publico, file_size_limit, allowed_mime_types from storage.buckets order by 1;

-- 8. Las reglas de storage.objects (deben estar las cuatro alef_admin_*)
select policyname, cmd, roles from pg_policies where schemaname = 'storage' and tablename = 'objects' order by 1;

-- 9. ¿Puede alguien con sesión cambiarse su propio «estado»? (DEBE decir false)
select has_column_privilege('authenticated', 'public.perfiles', 'estado', 'update') as puede_cambiarse_el_estado;

-- 10. Admins (debe ser 1 tras la semilla)
select count(*) as admins from public.admins;

-- 11. ¿Ser admin pide el código de la app? (true tras 006)
select pg_get_functiondef('public.es_admin()'::regprocedure) like '%aal2%' as es_admin_pide_codigo;

-- 12. Admins sin un dispositivo confirmado (DEBE salir vacía tras 006: si no, ese admin no entra)
select a.user_id as admin_sin_dispositivo
  from public.admins a
 where not exists (select 1 from auth.mfa_factors f where f.user_id = a.user_id and f.status = 'verified');

-- 14. Developer-Mode (007): biblioteca, casas y etapas, cada una con «_todo_el_admin» y
--     «_leer_publicado» (DEBE salir: 3 filas, 2 reglas cada una)
select tablename as tabla_de_developer_mode, count(*) as reglas, string_agg(policyname, ', ' order by policyname) as cuales
  from pg_policies
 where schemaname = 'public' and tablename in ('biblioteca', 'casas', 'etapas')
 group by 1 order by 1;

-- 13. Reglas que leen la tabla admins por su cuenta (DEBE salir vacía: todas pasan por es_admin())
select schemaname, tablename, policyname
  from pg_policies
 where coalesce(qual, '') || coalesce(with_check, '') ~ 'admins'
   and not (schemaname = 'public' and tablename = 'admins');

-- 15. Borradores (008): rls true, anon_lee false, 1 regla borradores_todo_el_admin:ALL
select c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'SELECT') as anon_lee,
       (select string_agg(policyname || ':' || cmd, ', ') from pg_policies
         where schemaname = 'public' and tablename = 'borradores') as reglas
  from pg_class c where c.oid = 'public.borradores'::regclass;

-- 16. La regla del PDF de biblioteca (DEBE salir solo biblioteca_pdf_check)
select conname from pg_constraint
 where conrelid = 'public.biblioteca'::regclass and contype = 'c'
   and pg_get_constraintdef(oid) like '%pdf_de_libro%';

-- 17. pdf_de_libro con trozo al azar (DEBE: true, true, false, false)
select public.pdf_de_libro('libro', '{"es":"libros/libro/es.pdf"}'),
       public.pdf_de_libro('libro', '{"es":"libros/libro/es-abc123.pdf"}'),
       public.pdf_de_libro('libro', '{"es":"libros/otro/es-abc123.pdf"}'),
       public.pdf_de_libro('libro', '{"es":"libros/libro/en-abc123.pdf"}');

-- 18. La regla de leer PDF entiende el trozo al azar (DEBE decir true)
select qual like '%split_part(split_part%' as entiende_el_azar
  from pg_policies where schemaname = 'storage' and policyname = 'alef_libros_leer_publicados';

-- 19. Una casa no cambia de clase (DEBE salir 1 fila: casas_clase_fija)
select tgname from pg_trigger where tgrelid = 'public.casas'::regclass and tgname = 'casas_clase_fija';

-- 20. El tablero (009): 2 filas, rls true, anon_lee false, 1 regla «_solo_lo_mio:ALL» cada una
select c.relname as tabla, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'SELECT') as anon_lee,
       (select string_agg(policyname || ':' || cmd, ', ') from pg_policies
         where schemaname = 'public' and tablename = c.relname) as reglas
  from pg_class c where c.oid in ('public.tablero_lecturas'::regclass, 'public.tablero_piedras'::regclass)
 order by 1;

-- 21. El taller (012): 4 filas, rls true, anon_lee false, 1 regla «_todo_el_admin:ALL» cada una
select c.relname as tabla, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'SELECT') as anon_lee,
       (select string_agg(policyname || ':' || cmd, ', ') from pg_policies
         where schemaname = 'public' and tablename = c.relname) as reglas
  from pg_class c
 where c.oid in (to_regclass('public.taller_obras'), to_regclass('public.taller_capitulos'),
                 to_regclass('public.taller_piezas'), to_regclass('public.taller_versiones'))
 order by 1;

-- 22. El cajon del taller: privado (public false), 50 MB, sus tipos; y 4 reglas
select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'taller';
select count(*) as reglas from pg_policies where schemaname = 'storage' and policyname like 'alef_taller_admin_%';

-- 23. Sus disparadores (DEBEN salir 6 filas) y las versiones no se editan (DEBE decir false)
select tgname from pg_trigger where not tgisinternal and tgname ~ '^taller_.*_(editado|rev)$' order by 1;
select has_table_privilege('authenticated', 'public.taller_versiones', 'UPDATE') as se_editan;

-- 24. Compartir con un enlace privado (013): 2 filas, rls true, anon_lee false, anon_escribe false (insert, update y
--     delete), 1 regla «_todo_el_admin:ALL» cada una
select c.relname as tabla, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'SELECT') as anon_lee,
       (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE')
        or has_table_privilege('anon', c.oid, 'DELETE')) as anon_escribe,
       (select string_agg(policyname || ':' || cmd, ', ') from pg_policies
         where schemaname = 'public' and tablename = c.relname) as reglas
  from pg_class c
 where c.oid in (to_regclass('public.taller_ediciones'), to_regclass('public.taller_enlaces'))
 order by 1;

-- 25. De un enlace, el admin solo puede cambiar «revocado» (DEBE salir true SOLO en la fila de revocado), y de una
--     edicion, solo la ficha (016: DEBE salir true SOLO en taller_ediciones · ficha; antes de 016, en ninguna). La tabla
--     entera se mira: has_column_privilege cuenta tambien un permiso de tabla
select t.tabla, a.attname as columna, has_column_privilege('authenticated', t.tabla::regclass, a.attname, 'UPDATE') as el_admin_puede_cambiarla
  from (values ('public.taller_ediciones'), ('public.taller_enlaces')) t(tabla)
  join pg_attribute a on a.attrelid = t.tabla::regclass and a.attnum > 0 and not a.attisdropped
 order by 1, 2;

-- 26. Sus dos disparadores (DEBEN salir 2 filas), y ninguna funcion «taller_enlace*» / «taller_contar_vista» es
--     security definer ni la ejecuta anon ni authenticated (DEBE salir: false, false, false en las tres)
select tgname from pg_trigger where not tgisinternal and tgname in ('taller_enlaces_nuevo', 'taller_enlaces_cambia') order by 1;
select p.proname, p.prosecdef as security_definer, has_function_privilege('anon', p.oid, 'execute') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_ejecuta,
       has_function_privilege('service_role', p.oid, 'execute') as service_role_ejecuta
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and (p.proname like 'taller_enlace%' or p.proname = 'taller_contar_vista')
 order by 1;

-- 27. «vista» y «actividad» no pueden ser una casa. DEBE salir UNA sola regla sobre casas.id con char_length (la que
--     pone 013) y decir true; si salen dos, la de 007 quedo viva con otro nombre: borrala.
select conname, pg_get_constraintdef(oid) like '%''vista''%' and pg_get_constraintdef(oid) like '%''actividad''%' as reserva_vista_y_actividad,
       pg_get_constraintdef(oid) like '%''privacidad''%' and pg_get_constraintdef(oid) like '%''terminos''%' as reserva_privacidad_y_terminos,
       (select count(*) from pg_constraint c2 where c2.conrelid = 'public.casas'::regclass and c2.contype = 'c'
           and pg_get_constraintdef(c2.oid) like '%char_length(id)%') as reglas_sobre_casas_id
  from pg_constraint where conrelid = 'public.casas'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%char_length(id)%';
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'taller_obras' and column_name = 'libro_id';

-- 28. Publicar en Recursos (014): el índice de libro_id (DEBE salir UNA fila, con UNIQUE y «WHERE (libro_id IS NOT NULL)» en
--     su definición) y que NO hay llave foránea de taller_obras hacia biblioteca (DEBE salir vacía)
select indexname, indexdef, indexdef like '%UNIQUE%' and indexdef like '%WHERE (libro_id IS NOT NULL)%' as es_unico_parcial
  from pg_indexes where schemaname = 'public' and tablename = 'taller_obras' and indexname = 'taller_obras_libro_id_unico';
select conname from pg_constraint where conrelid = 'public.taller_obras'::regclass and contype = 'f';

-- 29. Sus disparadores en taller_obras: libro_fijo, rev y editado (DEBEN salir 3 filas, las tres con tgenabled = 'O', es decir
--     encendidas), y las dos funciones no son security definer ni las ejecuta anon ni authenticated (DEBE salir: false, false,
--     false); el admin puede cambiar libro_id (DEBE decir true)
select tgname, tgenabled from pg_trigger where tgrelid = 'public.taller_obras'::regclass and not tgisinternal order by 1;
select p.proname, p.prosecdef as security_definer, has_function_privilege('anon', p.oid, 'execute') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_ejecuta
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('taller_libro_fijo', 'taller_subir_rev')
 order by 1;
select has_column_privilege('authenticated', 'public.taller_obras', 'libro_id', 'UPDATE') as el_admin_puede_poner_libro_id;

-- 30. `rev` no sube cuando solo cambia libro_id (DEBE decir true en las dos: la función tiene la comparación de toda la fila y
--     NO es la de 012). Si dice false, pegaste 012 DESPUÉS de 014: pega 014 otra vez.
select pg_get_functiondef('public.taller_subir_rev()'::regprocedure) like '%taller_obras%libro_id%' as rev_ignora_libro_id,
       pg_get_functiondef('public.taller_subir_rev()'::regprocedure) like '%to_jsonb(new)%' as compara_toda_la_fila;

-- 31. La ficha del libro (016): la columna en las tres tablas (DEBEN salir 3 filas: jsonb, NO, '{}'::jsonb)
select table_name, data_type, is_nullable, column_default
  from information_schema.columns
 where table_schema = 'public' and column_name = 'ficha' and table_name in ('taller_obras', 'taller_ediciones', 'biblioteca')
 order by 1;

-- 32. Sus reglas (DEBEN salir 3 filas, cada una con su funcion: ficha_valida o fichas_validas)
select conrelid::regclass as tabla, conname, pg_get_constraintdef(oid) as regla
  from pg_constraint
 where conname in ('taller_obras_ficha_check', 'taller_ediciones_ficha_check', 'biblioteca_ficha_check')
 order by 1;

-- 33. Quien puede cambiar la ficha: anon en NINGUNA (anon_cambia_ficha false en las tres, tambien en biblioteca, que anon si
--     lee); el admin en las tres (taller_ediciones: solo esta columna, ver 25)
select t.tabla, has_column_privilege('anon', t.tabla::regclass, 'ficha', 'UPDATE') as anon_cambia_ficha,
       has_column_privilege('anon', t.tabla::regclass, 'ficha', 'INSERT') as anon_la_pone,
       has_column_privilege('authenticated', t.tabla::regclass, 'ficha', 'UPDATE') as el_admin_la_cambia
  from (values ('public.taller_obras'), ('public.taller_ediciones'), ('public.biblioteca')) t(tabla)
 order by 1;

-- 34. Las dos funciones: ni security definer ni de anon (DEBE salir false, false, true en las dos)
select p.proname, p.prosecdef as security_definer, has_function_privilege('anon', p.oid, 'execute') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_ejecuta
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('ficha_valida', 'fichas_validas')
 order by 1;

-- (Las de 022 van aqui, antes de la 36 y de la 35: las pruebas de 018 y de la ficha leen esos trozos tal cual.)
-- 43. El enlace fijo (022) esta puesto (DEBE salir UNA fila, todo true; tras 922, todo false)
select exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'taller_enlaces' and column_name = 'obra_id') as enlace_del_libro,
       exists (select 1 from pg_constraint where conrelid = 'public.taller_enlaces'::regclass
                and conname = 'taller_enlaces_un_destino') as edicion_o_libro,
       exists (select 1 from pg_constraint where conrelid = 'public.taller_enlaces'::regclass
                and conname = 'taller_enlaces_vence_check' and pg_get_constraintdef(oid) like '%vence IS NULL%obra_id IS NOT NULL%'
                and pg_get_constraintdef(oid) like '%vence IS NOT NULL%') as sin_vence_solo_el_fijo,
       exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'taller_enlaces_fijo_vivo'
                and indexdef like '%UNIQUE%' and indexdef like '%NOT revocado%') as un_fijo_vivo_por_libro,
       to_regclass('public.taller_enlace_secretos') is not null as hay_secretos;

-- 44. El secreto: RLS true, anon_lee false, la_funcion_vista_lee false (la llave de servicio), se_edita false, 1 regla,
--     y la regla pide el codigo (aal2) ademas de es_admin() (DEBE: true, false, false, false, 1, true). Se mira por
--     columna: un permiso de una sola columna tambien cuenta.
select c.relrowsecurity as rls, has_any_column_privilege('anon', c.oid, 'SELECT') as anon_lee,
       has_any_column_privilege('service_role', c.oid, 'SELECT') as la_funcion_vista_lee,
       has_any_column_privilege('authenticated', c.oid, 'UPDATE') as se_edita,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as reglas,
       (select bool_and(coalesce(p.qual, '') like '%es_admin()%' and coalesce(p.qual, '') like '%aal2%'
                        and coalesce(p.with_check, '') like '%aal2%')
          from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as pide_el_codigo
  from pg_class c where c.oid = to_regclass('public.taller_enlace_secretos');

-- 45. Las funciones de 022 (DEBEN salir 6 filas, en orden: security_definer, con_search_path, anon_ejecuta, authenticated_ejecuta)
--     taller_edicion_protegida f t f f · taller_enlace_fijo f t f t · taller_enlace_olvidar_secreto t t f f ·
--     taller_quitar_edicion f t f t · taller_secreto_fijo f t f t · taller_secreto_nuevo f t f f
select p.proname, p.prosecdef as security_definer,
       exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') as con_search_path,
       has_function_privilege('anon', p.oid, 'execute') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_ejecuta
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('taller_edicion_protegida', 'taller_enlace_fijo', 'taller_enlace_olvidar_secreto', 'taller_quitar_edicion',
                     'taller_secreto_fijo', 'taller_secreto_nuevo')
 order by 1;

-- 46. Sus tres disparadores, encendidos (DEBEN salir 3 filas, las tres con tgenabled = 'O')
select tgname, tgenabled from pg_trigger
 where not tgisinternal and tgname in ('taller_ediciones_protegida', 'taller_enlace_secretos_nuevo', 'taller_enlaces_olvidar_secreto')
 order by 1;

-- 47. «Nace» y «cambia» son las de 022 (DEBE decir true, true). false = se pego 013 despues de 022: pega 022 otra vez.
select pg_get_functiondef('public.taller_enlace_nuevo()'::regprocedure) like '%obra_id%' as nace_sabe_del_fijo,
       pg_get_functiondef('public.taller_enlace_cambia()'::regprocedure) like '%obra_id%' as cambia_cuida_el_destino;

-- 48. La funcion `vista` (llave de servicio): lee obra_id, cuenta visitas, y NADA mas; anon nada
--     (DEBE: true, true, false, false)
select has_column_privilege('service_role', 'public.taller_enlaces', 'obra_id', 'SELECT') as la_funcion_vista_lee_obra_id,
       has_column_privilege('service_role', 'public.taller_enlaces', 'vistas', 'UPDATE') as cuenta_visitas,
       (has_table_privilege('service_role', 'public.taller_enlaces', 'INSERT') or has_table_privilege('service_role', 'public.taller_enlaces', 'DELETE')
        or has_column_privilege('service_role', 'public.taller_enlaces', 'revocado', 'UPDATE')
        or has_column_privilege('service_role', 'public.taller_enlaces', 'hash', 'UPDATE')
        or has_table_privilege('service_role', 'public.taller_ediciones', 'INSERT') or has_any_column_privilege('service_role', 'public.taller_ediciones', 'UPDATE')
        or has_table_privilege('service_role', 'public.taller_ediciones', 'DELETE')) as la_funcion_vista_escribe_otra_cosa,
       has_any_column_privilege('anon', 'public.taller_enlaces', 'SELECT') as anon_lee_enlaces;

-- 49. Secretos que no deberian estar: de un enlace apagado o de un enlace de edicion (DEBE decir 0 en la primera); los de
--     enlaces fijos ya vencidos se borran solos la proxima vez que se abre «Compartir» (la segunda: 0 o pocos). Y cuantos
--     enlaces fijos vivos hay (solo mira: uno por libro como mucho)
select count(*) filter (where e.revocado or e.obra_id is null) as secretos_sobrantes,
       count(*) filter (where not e.revocado and e.vence is not null and e.vence <= now()) as secretos_de_fijos_vencidos
  from public.taller_enlace_secretos s join public.taller_enlaces e on e.id = s.enlace_id;
select count(*) as enlaces_fijos_vivos, count(distinct obra_id) as libros_con_enlace_fijo
  from public.taller_enlaces where obra_id is not null and not revocado;

-- (Las de 018 van aqui, antes de la 35, porque la prueba de la ficha lee la 35 hasta el final del archivo.)
-- 36. 018 sigue puesto (DEBE salir UNA fila, todo true). false = se pego 001 (o 013) despues de 018: pega 018 otra vez.
select (select pg_get_triggerdef(t.oid) ilike '%is_anonymous IS NOT TRUE%' and t.tgenabled = 'O' from pg_trigger t
         where t.tgrelid = 'auth.users'::regclass and t.tgname = 'on_auth_user_created') as salta_invitados,
       coalesce((select pg_get_triggerdef(t.oid) ilike '%is_anonymous%' and t.tgenabled = 'O' from pg_trigger t
         where t.tgrelid = 'auth.users'::regclass and t.tgname = 'ums_profile_on_guest_conversion'), false) as perfil_al_convertirse,
       (select column_default like '%lector%' from information_schema.columns
         where table_schema = 'public' and table_name = 'perfiles' and column_name = 'estado') as nace_lector,
       pg_get_functiondef('public.decidir_acceso(uuid, text)'::regprocedure) like '%''lector''%' as decide_ahora_no,
       pg_get_functiondef('public.reclamar_invitacion()'::regprocedure) like '%''lector''%' as invitacion_desde_lector,
       exists (select 1 from pg_constraint where conrelid = 'public.perfiles'::regclass and conname = 'perfiles_estado_check'
                and pg_get_constraintdef(oid) like '%''lector''%') as regla_de_cuatro_estados,
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'perfiles'
                and policyname = 'perfiles_sin_invitados' and permissive = 'RESTRICTIVE') as invitados_fuera,
       coalesce((select pg_get_constraintdef(c.oid) like '%''privacidad''%' and pg_get_constraintdef(c.oid) like '%''terminos''%'
                  from pg_constraint c where c.conrelid = to_regclass('public.casas') and c.conname = 'casas_id_check'), false) as casas_reservadas;

-- 37. Cuantas cuentas hay en cada estado (solo mira)
select estado, count(*) as cuentas from public.perfiles group by 1 order by 1;

-- 38. Perfiles de invitados anonimos (DEBE salir vacia)
select p.id as perfil_de_invitado from public.perfiles p join auth.users u on u.id = p.id where u.is_anonymous is true;

-- 39. Las funciones de 018 (DEBEN salir 3 filas: true, true, false, true)
select p.proname, p.prosecdef as security_definer,
       exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') as con_search_path,
       has_function_privilege('anon', p.oid, 'execute') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_ejecuta
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('es_lector', 'pedir_ser_miembro', 'guardar_consentimiento')
 order by 1;

-- 40. Nadie se cambia a mano el estado, el consentimiento ni pedido_en, y quien no ha entrado no lee perfiles (DEBE: false x6)
select has_column_privilege('authenticated', 'public.perfiles', 'estado', 'update') as cambia_estado,
       has_column_privilege('authenticated', 'public.perfiles', 'consentimiento_version', 'update') as cambia_version,
       has_column_privilege('authenticated', 'public.perfiles', 'consentimiento_en', 'update') as cambia_fecha,
       has_column_privilege('authenticated', 'public.perfiles', 'consentimiento_version', 'insert') as la_pone,
       has_column_privilege('authenticated', 'public.perfiles', 'pedido_en', 'update') as cambia_pedido,
       has_table_privilege('anon', 'public.perfiles', 'select') as anon_lee;

-- 41. Los invitados del juego no ven perfiles (DEBE salir UNA fila: perfiles_sin_invitados, RESTRICTIVE)
select policyname, permissive from pg_policies
 where schemaname = 'public' and tablename = 'perfiles' and policyname = 'perfiles_sin_invitados';

-- 42. Tablas con RLS que no tienen NI el bloqueo de invitados NI una regla que mire quien eres (DEBE salir vacia)
select c.relname as tabla_sin_dueno
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
   and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                    and p.permissive = 'RESTRICTIVE' and coalesce(p.qual, '') like '%is_anonymous%')
   and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                    and coalesce(p.qual, '') || coalesce(p.with_check, '') ~ '(es_admin\(\)|auth\.uid\(\))')
 order by 1;

-- 35. Lo que deja pasar y lo que no. DEBE salir: true, true, false, false, false, false, false; y true, false.
--     (vacia; buena; una clave de mas; un tema de 61 letras; un salto de linea en el tema; 6 claves; una clave vacia)
select public.ficha_valida('{}'::jsonb) as vacia,
       public.ficha_valida(jsonb_build_object('resumen', E'Uno.\nDos.', 'tema', 'Amor', 'claves', jsonb_build_array('a', 'b'), 'para_quien', 'Todos')) as buena,
       public.ficha_valida('{"otra": "x"}'::jsonb) as clave_de_mas,
       public.ficha_valida(jsonb_build_object('tema', repeat('x', 61))) as tema_largo,
       public.ficha_valida(jsonb_build_object('tema', E'a\nb')) as salto_en_el_tema,
       public.ficha_valida(jsonb_build_object('claves', jsonb_build_array('1', '2', '3', '4', '5', '6'))) as seis_claves,
       public.ficha_valida(jsonb_build_object('claves', jsonb_build_array(''))) as clave_vacia;
select public.fichas_validas(jsonb_build_object('es', jsonb_build_object('tema', 'Amor'), 'en', '{}'::jsonb)) as por_idioma,
       public.fichas_validas(jsonb_build_object('español', jsonb_build_object('tema', 'Amor'))) as idioma_raro;
