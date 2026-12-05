-- THE ALEF CODE · 922 · DESHACER el 022 (el enlace fijo)
--
-- NO es parte de la instalacion. Viene APAGADO: tal cual, no hace nada y se para con un aviso. Asi no se ejecuta por
-- error si algun dia se pegan los archivos en orden.
--
-- Usalo solo si quieres volver a como era antes de 022: cada enlace atado a una edicion y que vence en 90 dias como
-- mucho. Cambia abajo 'NO' por 'SI' y pegalo ENTERO en Supabase → SQL Editor → Run.
--
-- ANTES: vuelve a publicar la web de antes de la etapa E (la de ahora ofrece «Crear enlace fijo») y, si quieres, la
-- funcion `vista` v2. La v3 sigue funcionando sin 022 (si la base no tiene obra_id, pregunta como la v2), asi que no
-- es obligatorio, pero deja todo como estaba.
--
-- Que hace:
--   1. Los ENLACES FIJOS se borran: dejan de abrir en el acto (el mismo «Este enlace ya no abre»). Sus secretos se
--      borran con ellos (la tabla taller_enlace_secretos se quita entera).
--   2. Quita taller_enlace_fijo, taller_secreto_fijo, taller_quitar_edicion, la proteccion de ediciones y la columna
--      obra_id.
--   3. `vence` vuelve a ser obligatorio y de 90 dias como mucho, y las funciones de «nace» y «cambia» vuelven a ser las
--      de 013. Una edicion vuelve a irse con sus enlaces al quitarla.
-- Que NO toca: los enlaces de edicion (los de antes de 022 y los que haya), sus visitas, las ediciones. Tampoco devuelve
-- a la llave de servicio los permisos de mas que 022 le quito (sigue con lo que `vista` usa, que es lo que 013 le da).
-- Despues: corre 990_comprobar_rls.sql (24 a 26 como antes de 022; la 43 debe decir false en todo; de la 44 a la 49 ya no aplican).

do $deshacer$
declare
  confirmo constant text := 'NO';   -- cambia 'NO' por 'SI' para deshacer de verdad
  r record;
begin
  if confirmo <> 'SI' then
    raise exception 'El 922 esta apagado. Si de verdad quieres quitar el enlace fijo, cambia NO por SI y vuelve a correrlo.';
  end if;

  -- 2 (lo que usa las tablas primero)
  drop trigger if exists taller_ediciones_protegida on public.taller_ediciones;
  drop function if exists public.taller_edicion_protegida();
  drop function if exists public.taller_enlace_fijo(uuid, bytea, text, timestamptz);
  drop function if exists public.taller_secreto_fijo(uuid);
  drop function if exists public.taller_quitar_edicion(uuid);
  drop trigger if exists taller_enlaces_olvidar_secreto on public.taller_enlaces;
  drop function if exists public.taller_enlace_olvidar_secreto();

  -- 1
  drop table if exists public.taller_enlace_secretos;
  drop function if exists public.taller_secreto_nuevo();
  delete from public.taller_enlaces e where e.obra_id is not null;

  -- 2 y 3: la tabla vuelve a la forma de 013
  alter table public.taller_enlaces drop constraint if exists taller_enlaces_un_destino;
  for r in
    select conname from pg_constraint
     where conrelid = 'public.taller_enlaces'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%vence%'
  loop
    execute format('alter table public.taller_enlaces drop constraint %I', r.conname);
  end loop;
  drop index if exists public.taller_enlaces_fijo_vivo;
  drop index if exists public.taller_enlaces_obra;
  alter table public.taller_enlaces drop column if exists obra_id;
  alter table public.taller_enlaces alter column edicion_id set not null;
  alter table public.taller_enlaces alter column vence set not null;
  alter table public.taller_enlaces add constraint taller_enlaces_vence_check
    check (vence > creado and vence <= creado + interval '90 days');

  execute $f$
    create or replace function public.taller_enlace_nuevo()
    returns trigger
    language plpgsql
    set search_path = ''
    as $$
    begin
      new.creado := now();
      new.vistas := 0;
      new.ultima_vista := null;
      new.revocado := false;
      if new.vence is null then
        raise exception 'vence es obligatorio' using errcode = '23502';
      end if;
      new.vence := least(new.vence, new.creado + interval '90 days');
      return new;
    end;
    $$
  $f$;
  execute $f$
    create or replace function public.taller_enlace_cambia()
    returns trigger
    language plpgsql
    set search_path = ''
    as $$
    begin
      if old.revocado and not new.revocado then
        raise exception 'un enlace apagado no se enciende' using errcode = '42501';
      end if;
      return new;
    end;
    $$
  $f$;
  revoke execute on function public.taller_enlace_nuevo() from public, anon, authenticated;
  revoke execute on function public.taller_enlace_cambia() from public, anon, authenticated;
end;
$deshacer$;
