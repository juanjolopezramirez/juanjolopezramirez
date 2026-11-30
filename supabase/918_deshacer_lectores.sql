-- ÁLEF · 918 · DESHACER el 018 (las cuentas lectoras)
--
-- NO es parte de la instalación. Viene APAGADO: tal cual, no hace nada y se para con un aviso. Así no
-- se ejecuta por error si algún día se pegan los archivos en orden.
--
-- Úsalo solo si quieres volver a como era antes de 018: cada cuenta nueva espera tu «sí». Cambia abajo
-- 'NO' por 'SI' y pégalo ENTERO en Supabase → SQL Editor → Run.
--
-- Qué hace:
--   1. Cada LECTOR pasa a PENDIENTE (aparecerá en «Esperando», en Compartir: decide tú).
--   2. La regla vuelve a los tres estados de 001, y una cuenta nueva vuelve a nacer pendiente.
--   3. decidir_acceso y reclamar_invitacion vuelven a ser las de 001 (sin lectores), con una sola cosa
--      de 018 que se queda: un invitado anónimo no llega ni a preguntar.
--   4. Quita es_lector, pedir_ser_miembro y guardar_consentimiento.
--      Si ya pegaste 020 (la tienda), deshaz primero 020: sus reglas usan es_lector y este archivo se
--      para con un error sin cambiar nada.
-- Qué NO deshace, a propósito:
--   · Los dos disparadores que saltan a los invitados del juego: ya estaban antes de 018 (los puso el
--     juego) y deben quedarse.
--   · La regla perfiles_sin_invitados: solo cierra perfiles a los invitados anónimos.
--   · Las columnas del consentimiento (consentimiento_version, consentimiento_en) y pedido_en: son el
--     registro de lo que cada persona aceptó y de cuándo pidió ser miembro. Nadie las escribe desde la web.
--   · «privacidad» y «terminos» reservados en casas: el código también los reserva.
-- Después: publica la web de antes de B1 (la de ahora sabe tratar «pendiente» pero ofrece el panel
-- de lector), y corre 990_comprobar_rls.sql.

do $deshacer$
declare
  confirmo constant text := 'NO';   -- cambia 'NO' por 'SI' para deshacer de verdad
  r record;
begin
  if confirmo <> 'SI' then
    raise exception 'El 918 está apagado. Si de verdad quieres quitar las cuentas lectoras, cambia NO por SI y vuelve a correrlo.';
  end if;

  -- 4 primero: si algo depende de estas funciones (020), se para aquí y no cambia nada.
  drop function if exists public.es_lector();
  drop function if exists public.pedir_ser_miembro(text);
  drop function if exists public.guardar_consentimiento(text);

  -- 1 y 2
  update public.perfiles set estado = 'pendiente' where estado = 'lector';
  for r in
    select conname from pg_constraint
     where conrelid = 'public.perfiles'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%estado%'
  loop
    execute format('alter table public.perfiles drop constraint %I', r.conname);
  end loop;
  alter table public.perfiles add constraint perfiles_estado_check
    check (estado in ('pendiente', 'aprobado', 'rechazado'));
  alter table public.perfiles alter column estado set default 'pendiente';

  -- 3: las de 001, tal cual
  execute $f$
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
      if p_estado is null or p_estado not in ('pendiente', 'aprobado', 'rechazado') then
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
    $$
  $f$;

  execute $f$
    create or replace function public.reclamar_invitacion()
    returns text
    language plpgsql
    security definer
    set search_path = ''
    as $$
    declare
      v_uid       uuid := (select auth.uid());
      v_correo    text;
      v_confirmado timestamptz;
      v_estado    text;
      v_invita    uuid;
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
      if v_estado <> 'pendiente' then
        return v_estado;
      end if;
      select lower(u.email), u.email_confirmed_at
        into v_correo, v_confirmado
        from auth.users u where u.id = v_uid;
      if v_correo is null or v_confirmado is null then
        return 'pendiente';
      end if;
      if not exists (select 1 from auth.identities i
                      where i.user_id = v_uid and i.provider = 'google'
                        and lower(i.identity_data->>'email') = v_correo
                        and i.identity_data->>'email_verified' = 'true')
         or exists (select 1 from auth.identities i
                     where i.user_id = v_uid and i.provider <> 'google') then
        return 'pendiente';
      end if;
      update public.invitaciones i
         set usada_en = now()
       where i.correo = v_correo and i.usada_en is null and i.caduca > now()
      returning i.invitada_por into v_invita;
      if found then
        update public.perfiles
           set estado = 'aprobado', decidido_en = now(), decidido_por = v_invita
         where id = v_uid and estado = 'pendiente';
      end if;
      select p.estado into v_estado from public.perfiles p where p.id = v_uid;
      return coalesce(v_estado, 'pendiente');
    end;
    $$
  $f$;

  revoke all on function public.decidir_acceso(uuid, text) from public, anon;
  grant execute on function public.decidir_acceso(uuid, text) to authenticated;
  revoke all on function public.reclamar_invitacion() from public, anon;
  grant execute on function public.reclamar_invitacion() to authenticated;
end;
$deshacer$;
