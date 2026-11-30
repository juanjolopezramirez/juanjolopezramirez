-- ÁLEF · 018 · Lectores: cuentas abiertas (paso B1 del plan freemium, 2026-11-28)
--
-- Qué hace este archivo, en palabras sencillas:
--   · Quien entra con Google por primera vez ya no espera tu «sí»: queda como LECTOR. Puede entrar a su
--     panel (Mis libros, Perfil, Mis compras) y, cuando abra la tienda, comprar libros.
--   · Ser MIEMBRO (el primer paso y «Cuadremos un rato») sigue siendo decisión tuya. El lector lo pide con
--     «Quiero ser miembro» y queda «pendiente». Tú apruebas, rechazas o dices «ahora no» (vuelve a lector).
--         lector ──(él pide)──> pendiente ──(tú)──> aprobado · rechazado · lector («ahora no»)
--     Tras un «ahora no», puede volver a pedirlo pasados 7 días.
--   · Si lo invitaste (Compartir → Invitar) y entra con Google con ese correo, queda aprobado solo,
--     también si ya era lector.
--   · Los invitados del juego «Un mismo sentir» (anónimos) NO tienen perfil, ni ven ningún perfil, ni
--     pueden usar ninguna de estas funciones. Si un invitado se convierte en cuenta de verdad, en ese
--     momento nace su perfil (lector).
--   · Solo una cuenta con el correo CONFIRMADO (Google ya lo confirma) es lectora, pide ser miembro o
--     acepta la Política de privacidad y los Términos.
--   · Guarda qué versión de la Política de privacidad y los Términos aceptó cada persona, y cuándo; y cuándo
--     pidió ser miembro.
--   · «privacidad» y «terminos» quedan reservados: ninguna casa puede llamarse así (ya son páginas).
--
-- Lo que NO toca: las filas que ya existen (pendiente, aprobado, rechazado) se quedan como están. No
-- crea tablas. No da nada a quien no ha entrado (anon).
--
-- ANTES DE PEGARLO: en Supabase → Authentication → Sign In / Providers, APAGA el proveedor «Email»
-- (esconder el botón no cierra la puerta: con él encendido, cualquiera se registra por la API).
--
-- Cómo se usa: pégalo ENTERO en Supabase → SQL Editor → Run. Se puede volver a pegar sin romper nada.
-- Requiere 001 (perfiles) y, para la regla de las casas, 007 y 013. Para deshacerlo:
-- 918_deshacer_lectores.sql. Después, corre 990_comprobar_rls.sql (consultas 9, 11, 12 y 36 a 42).
--
-- NO vuelvas a pegar 001 después de este archivo. Desde 2026-11-29 001 ya no da perfil a los invitados,
-- pero sí devolvería decidir_acceso y reclamar_invitacion a como eran (sin lectores). La consulta 36 de
-- 990 lo detecta; si pasa, pega este archivo otra vez.

begin;

-- ------------------------------------------------------------ lo que hace falta
do $$
begin
  if to_regclass('public.perfiles') is null then
    raise exception 'Falta 001: pega primero 001_perfiles_y_acceso.sql.';
  end if;
end;
$$;

-- --------------------------------------------------- los cuatro estados de una cuenta
-- La regla vieja (de 001) se busca por lo que dice, no por su nombre, y se cambia por una con nombre fijo.
do $$
declare
  r record;
begin
  for r in
    select conname from pg_constraint
     where conrelid = 'public.perfiles'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%estado%'
  loop
    execute format('alter table public.perfiles drop constraint %I', r.conname);
  end loop;
end;
$$;
alter table public.perfiles add constraint perfiles_estado_check
  check (estado in ('lector', 'pendiente', 'aprobado', 'rechazado'));

-- Una cuenta nueva nace lectora (el disparador crear_perfil de 001 no dice estado: usa este).
alter table public.perfiles alter column estado set default 'lector';

-- ------------------------------------------------- el consentimiento y la petición
-- Qué versión de la Política de privacidad y los Términos aceptó, y cuándo. Van juntas: las dos o
-- ninguna. Y cuándo pidió ser miembro por última vez. Nadie las cambia a mano (la API no da permiso
-- de escribirlas): solo guardar_consentimiento y pedir_ser_miembro.
alter table public.perfiles add column if not exists consentimiento_version text;
alter table public.perfiles add column if not exists consentimiento_en timestamptz;
alter table public.perfiles add column if not exists pedido_en timestamptz;
alter table public.perfiles drop constraint if exists perfiles_consentimiento_check;
alter table public.perfiles add constraint perfiles_consentimiento_check check (
  (consentimiento_version is null) = (consentimiento_en is null)
  and (consentimiento_version is null or consentimiento_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);
-- (El permiso de cambiar sigue siendo SOLO «nombre» y «motivo», como en 001.)

-- --------------------------------------------- los invitados del juego no ven perfiles
-- Un invitado anónimo entra con el rol «authenticated». Esta regla RESTRICTIVA se suma a las de siempre:
-- sin ser invitado, todo sigue igual; siendo invitado, cero filas. (El juego ya puso una igual en
-- todas las tablas; esta es la propia de perfiles, para no depender de aquel archivo.)
drop policy if exists perfiles_sin_invitados on public.perfiles;
create policy perfiles_sin_invitados on public.perfiles
  as restrictive for all to authenticated
  using ((select auth.jwt()->>'is_anonymous') is distinct from 'true')
  with check ((select auth.jwt()->>'is_anonymous') is distinct from 'true');

-- ------------------------------------------------ el perfil nace solo con cuentas de verdad
-- Los mismos dos disparadores que puso el juego (aislar-invitados-alef.sql), con los mismos nombres:
-- volver a pegarlos no duplica nada.
--   1. Al nacer una cuenta, su perfil, SALVO que sea un invitado anónimo.
--   2. Cuando un invitado se vuelve cuenta de verdad (entra con Google), en ese momento nace su perfil.
create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row when (new.is_anonymous is not true)
  execute function public.crear_perfil();

create or replace trigger ums_profile_on_guest_conversion
  after update of is_anonymous on auth.users
  for each row when (old.is_anonymous is true and new.is_anonymous is false)
  execute function public.crear_perfil();

-- Las cuentas de verdad que aún no tengan perfil (por ejemplo, un invitado que se convirtió cuando no
-- estaba el disparador 2) lo reciben ahora, como lectores. Las que ya lo tienen no se tocan.
insert into public.perfiles (id, correo)
select u.id, lower(coalesce(u.email, ''))
  from auth.users u
 where u.is_anonymous is not true
on conflict (id) do nothing;

-- ------------------------------------------------------------------------ es_lector()
-- ¿Quien llama tiene una cuenta de verdad que puede leer? Lector, pendiente o aprobado, con el correo
-- confirmado. Un invitado, una cuenta rechazada o un correo sin confirmar, no. La usarán las tablas de
-- la tienda (020).
create or replace function public.es_lector()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
     and exists (
       select 1 from public.perfiles p
         join auth.users u on u.id = p.id
        where p.id = (select auth.uid())
          and p.estado in ('lector', 'pendiente', 'aprobado')
          and u.email_confirmed_at is not null
     );
$$;

revoke all on function public.es_lector() from public, anon;
grant execute on function public.es_lector() to authenticated;

-- --------------------------------------------------------- «Quiero ser miembro» (cada persona)
-- Solo de lector a pendiente, solo la propia cuenta y solo con el correo confirmado. Tras un «ahora no»
-- (decidir_acceso → lector) hay que esperar 7 días: entonces devuelve 'espera:N' (N = días que faltan) y
-- no cambia nada. El motivo se limpia: sin «<» ni «>», sin controles, sin marcas que no se ven o dan la
-- vuelta al texto (las mismas que quita la página: estado.js → limpiar); 300 letras como mucho.
-- (Las marcas se escriben con chr() a propósito: así el archivo no lleva caracteres invisibles.)
-- Devuelve el estado en que queda la cuenta: si no era lectora, no cambia nada y dice el que tiene.
create or replace function public.pedir_ser_miembro(p_motivo text default '')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_estado  text;
  v_motivo  text;
  v_decidido timestamptz;
  v_faltan  integer;
  v_raros   constant text := '[<>'
    || chr(1) || '-' || chr(8) || chr(11) || '-' || chr(12) || chr(14) || '-' || chr(31) || chr(127)
    || chr(173) || chr(1564) || chr(4447) || chr(6158)
    || chr(8203) || '-' || chr(8207) || chr(8232) || '-' || chr(8238)
    || chr(8288) || '-' || chr(8292) || chr(8294) || '-' || chr(8297)
    || chr(12644) || chr(65279) || chr(65529) || '-' || chr(65531)
    || chr(917504) || '-' || chr(917631) || ']';
begin
  if v_uid is null then
    raise exception 'sin sesion' using errcode = '28000';
  end if;
  if coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'true' then
    raise exception 'un invitado no puede pedir esto' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'su correo aun no esta confirmado' using errcode = '42501';
  end if;
  if p_motivo is not null and char_length(p_motivo) > 2000 then
    raise exception 'el motivo es demasiado largo' using errcode = '22001';
  end if;

  select p.estado, p.decidido_en into v_estado, v_decidido from public.perfiles p where p.id = v_uid;
  if v_estado is null then
    return 'sin_perfil';
  end if;
  if v_estado <> 'lector' then
    return v_estado;
  end if;
  -- Un lector con decisión es alguien a quien dijiste «ahora no»: 7 días antes de volver a pedir.
  if v_decidido is not null and v_decidido > now() - interval '7 days' then
    v_faltan := greatest(1, ceil(extract(epoch from (v_decidido + interval '7 days' - now())) / 86400)::integer);
    return 'espera:' || v_faltan;
  end if;

  v_motivo := btrim(left(btrim(regexp_replace(coalesce(p_motivo, ''), v_raros, '', 'g')), 300));

  update public.perfiles
     set estado = 'pendiente', motivo = v_motivo, pedido_en = now()
   where id = v_uid and estado = 'lector'
  returning estado into v_estado;

  if not found then
    select p.estado into v_estado from public.perfiles p where p.id = v_uid;
  end if;
  return coalesce(v_estado, 'sin_perfil');
end;
$$;

revoke all on function public.pedir_ser_miembro(text) from public, anon;
grant execute on function public.pedir_ser_miembro(text) to authenticated;

-- ---------------------------------------------------- decidir quién entra (admin), con «ahora no»
-- Igual que en 001, y además: acepta «lector» (devolver a alguien a lector: «ahora no») y un invitado
-- anónimo no llega ni a preguntar.
create or replace function public.decidir_acceso(p_usuario uuid, p_estado text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'true' then
    raise exception 'un invitado no puede decidir' using errcode = '42501';
  end if;
  if not public.es_admin() then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  if p_estado is null or p_estado not in ('lector', 'pendiente', 'aprobado', 'rechazado') then
    raise exception 'estado no valido' using errcode = '22023';
  end if;
  if p_usuario = (select auth.uid()) then
    raise exception 'no puedes decidir sobre tu propia cuenta' using errcode = '42501';
  end if;
  if p_estado = 'aprobado' and not exists (
       select 1 from auth.users u where u.id = p_usuario and u.email_confirmed_at is not null) then
    raise exception 'su correo aun no esta confirmado' using errcode = '22023';
  end if;
  update public.perfiles
     set estado = p_estado,
         decidido_en = now(),
         decidido_por = (select auth.uid())
   where id = p_usuario;
  if not found then
    raise exception 'esa cuenta no existe' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.decidir_acceso(uuid, text) from public, anon;
grant execute on function public.decidir_acceso(uuid, text) to authenticated;

-- --------------------------------------------- reclamar una invitación, también desde lector
-- Igual que en 001 (solo Google, con ESE correo verificado por Google, sin otro proveedor), pero sirve
-- a una cuenta lectora o pendiente, y un invitado anónimo no llega ni a preguntar. Una rechazada o
-- aprobada no se toca. Devuelve el estado REAL.
create or replace function public.reclamar_invitacion()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := (select auth.uid());
  v_correo     text;
  v_confirmado timestamptz;
  v_estado     text;
  v_invita     uuid;
begin
  if v_uid is null then
    raise exception 'sin sesion' using errcode = '28000';
  end if;
  if coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'true' then
    raise exception 'un invitado no puede reclamar' using errcode = '42501';
  end if;

  select p.estado into v_estado from public.perfiles p where p.id = v_uid;
  if v_estado is null then
    return 'sin_perfil';
  end if;
  if v_estado not in ('lector', 'pendiente') then
    return v_estado;
  end if;

  select lower(u.email), u.email_confirmed_at
    into v_correo, v_confirmado
    from auth.users u where u.id = v_uid;
  if v_correo is null or v_confirmado is null then
    return v_estado;
  end if;
  if not exists (select 1 from auth.identities i
                  where i.user_id = v_uid and i.provider = 'google'
                    and lower(i.identity_data->>'email') = v_correo
                    and i.identity_data->>'email_verified' = 'true')
     or exists (select 1 from auth.identities i
                 where i.user_id = v_uid and i.provider <> 'google') then
    return v_estado;
  end if;

  update public.invitaciones i
     set usada_en = now()
   where i.correo = v_correo and i.usada_en is null and i.caduca > now()
  returning i.invitada_por into v_invita;

  if found then
    update public.perfiles
       set estado = 'aprobado', decidido_en = now(), decidido_por = v_invita
     where id = v_uid and estado in ('lector', 'pendiente');
  end if;
  select p.estado into v_estado from public.perfiles p where p.id = v_uid;
  return coalesce(v_estado, 'sin_perfil');
end;
$$;

revoke all on function public.reclamar_invitacion() from public, anon;
grant execute on function public.reclamar_invitacion() to authenticated;

-- --------------------------------------------------- guardar el consentimiento (cada persona)
-- Solo la fila propia, con el correo confirmado, y solo una versión de esta lista (la fecha de las páginas
-- legales). Si ya había aceptado ESA versión, se queda la fecha de la primera vez. Devuelve cuándo la aceptó.
-- Cuando cambien las páginas legales, se AÑADE la versión nueva a la lista (en un archivo nuevo).
create or replace function public.guardar_consentimiento(p_version text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_en  timestamptz;
begin
  if v_uid is null then
    raise exception 'sin sesion' using errcode = '28000';
  end if;
  if coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'true' then
    raise exception 'un invitado no puede aceptar esto' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'su correo aun no esta confirmado' using errcode = '42501';
  end if;
  if p_version is null or p_version not in ('2026-11-28') then
    raise exception 'version no valida' using errcode = '22023';
  end if;

  update public.perfiles
     set consentimiento_version = p_version, consentimiento_en = now()
   where id = v_uid and consentimiento_version is distinct from p_version;

  select p.consentimiento_en into v_en
    from public.perfiles p where p.id = v_uid and p.consentimiento_version = p_version;
  if v_en is null then
    raise exception 'esa cuenta no existe' using errcode = 'P0002';
  end if;
  return v_en;
end;
$$;

revoke all on function public.guardar_consentimiento(text) from public, anon;
grant execute on function public.guardar_consentimiento(text) to authenticated;

-- ------------------------------------------- «privacidad» y «terminos» no pueden ser una casa
-- La misma regla de 013, con los dos nombres nuevos (el código ya los reserva: Casa.RESERVADOS).
do $$
begin
  if to_regclass('public.casas') is not null then
    alter table public.casas drop constraint if exists casas_id_check;
    alter table public.casas add constraint casas_id_check
      check (char_length(id) <= 40 and id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
             and id not in ('work', 'projects', 'writing', 'about', 'contact', 'direct', 'meet', 'portal', 'status',
                            'vista', 'actividad', 'privacidad', 'terminos'));
  end if;
end;
$$;

commit;
