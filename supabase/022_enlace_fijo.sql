-- THE ALEF CODE · 022 · El enlace FIJO de un libro del Taller (etapa E)
--
-- Lo pidio el fundador (2026-12-03/04): UN enlace privado por libro que no cambia y que siempre muestra lo ULTIMO que
-- subio. Sus decisiones:
--   · dura «hasta que lo quites» (se puede seguir eligiendo 7, 30 o 90 dias);
--   · «Cambiar el enlace» = apagar el de ahora y crear otro, en el mismo paso: el viejo deja de abrir en el acto;
--   · una nueva subida pasa sola al enlace fijo («Quien tenga el enlace verá esta versión»);
--   · el SECRETO del enlace fijo se guarda, y solo lo lee el admin con el codigo de su app (aal2): asi «Abrir en…»,
--     «Copiar» y «Compartir» sirven cualquier dia, no solo al crearlo;
--   · los enlaces de antes (cada uno atado a UNA edicion, 013) siguen abriendo igual, hasta que venzan o se apaguen.
--
-- QUE CAMBIA
--   taller_enlaces            un enlace apunta a UNA edicion (edicion_id, como siempre) O a un LIBRO (obra_id, nuevo):
--                             exactamente uno de los dos. El de libro puede no vencer (vence null = «hasta que lo
--                             quites»); el de edicion sigue obligado a vencer en 90 dias como mucho. De cada libro, UN
--                             solo enlace fijo vivo (indice unico parcial).
--   «la edicion del enlace»   NO se guarda en ninguna columna: es la ULTIMA edicion subida del libro (la mas nueva por
--                             `creado`). La fila de una edicion se escribe AL FINAL de subirla (taller/Publicar.js), asi
--                             que una subida a medias nunca se ve. Sin columna nueva en taller_obras, `rev` no se mueve y
--                             la pestaña abierta no recibe un «conflicto».
--   taller_enlace_secretos    NUEVA: el secreto (43 letras) del enlace fijo vivo. RLS: solo el admin con aal2. Ni anon,
--                             ni una cuenta sin codigo, ni la llave de servicio (la funcion `vista` NO puede leerla).
--                             Se borra sola cuando el enlace se apaga o se cambia, y al leerlo si ya vencio.
--   taller_enlace_fijo(…)     crea (o cambia) el enlace fijo de un libro en UN paso: apaga el vivo, crea el nuevo y
--                             guarda su secreto. SECURITY INVOKER: corre con los permisos de quien la llama (RLS).
--   taller_secreto_fijo(…)    lee el secreto del enlace fijo vivo (y antes borra los de enlaces fijos ya vencidos).
--   taller_quitar_edicion(…)  apaga los enlaces de una edicion y la borra, en UN paso.
--   ediciones protegidas      una edicion con un enlace de edicion ABIERTO no se borra suelta (antes se iba con sus
--                             enlaces): se quita con taller_quitar_edicion. Borrar el LIBRO entero si se lleva todo.
--
-- EL SECRETO SE GUARDA TAL CUAL (sin cifrar), a la espera de que el fundador decida si lo quiere cifrado. Quien puede
-- leerlo: el admin con aal2 desde el panel, y quien tenga acceso DIRECTO a la base (el SQL Editor de su cuenta de
-- Supabase, la clave de la base, una copia de respaldo). A ese mismo nivel ya se ve todo el libro (sus paginas y su PDF),
-- asi que guardarlo no abre nada que ese acceso no abriera ya. Nada de nuestro codigo escribe el secreto en un registro:
-- el panel lo manda a taller_enlace_fijo como parametro de una llamada (no va en la direccion) y no lo imprime.
--
-- La funcion de borde `vista` (v3) lee obra_id y busca la ultima edicion del libro con la llave de servicio. Desde aqui
-- la llave de servicio solo tiene sobre estas tablas lo que `vista` usa: leer taller_enlaces y taller_ediciones y contar
-- visitas (vistas, ultima_vista). Nada mas.
--
-- Requiere 001, 006, 012, 013 (y 016: nada de aqui la toca). Se puede volver a pegar sin romper nada. Va entero en UNA
-- transaccion: si algo falla, no queda nada a medias.
-- OJO CON EL ORDEN: si algun dia se vuelve a pegar 013, pega 022 DESPUES (013 vuelve a poner la funcion de «nace» que
-- exige `vence` y el enlace fijo no se podria crear; la 47 de 990 lo detecta).
-- Orden al estrenarlo: 1) este SQL  2) 990 (consultas 43 a 49)  3) publicar el sitio  4) desplegar `vista` v3 enseguida
-- (el lector nuevo renueva cada 4 minutos; el de ahora cada 7, y las firmas de la v3 valen 5: la funcion va DESPUES).
-- Para deshacer: 922_deshacer_enlace_fijo.sql (viene APAGADO).

begin;

-- ------------------------------------------------------------------ (a) el enlace puede ser del libro
alter table public.taller_enlaces add column if not exists obra_id uuid references public.taller_obras (id) on delete cascade;
alter table public.taller_enlaces alter column edicion_id drop not null;
alter table public.taller_enlaces alter column vence drop not null;

do $$
declare r record;
begin
  -- Exactamente uno: o la edicion o el libro
  if not exists (select 1 from pg_constraint where conrelid = 'public.taller_enlaces'::regclass and conname = 'taller_enlaces_un_destino') then
    alter table public.taller_enlaces add constraint taller_enlaces_un_destino check (num_nonnulls(edicion_id, obra_id) = 1);
  end if;
  -- La regla de `vence` de 013 (vence > creado y ≤ 90 dias, siempre) se cambia por esta: sin `vence` SOLO el enlace
  -- fijo; un enlace de edicion SIEMPRE con `vence`, como siempre. Se quitan las reglas de `vence` que haya (la de 013,
  -- que Postgres nombro solo, o una de 022 de antes) y se pone esta: asi volver a pegar deja siempre la misma.
  for r in
    select conname from pg_constraint
     where conrelid = 'public.taller_enlaces'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%vence%'
  loop
    execute format('alter table public.taller_enlaces drop constraint %I', r.conname);
  end loop;
  alter table public.taller_enlaces add constraint taller_enlaces_vence_check
    check ((vence is null and obra_id is not null)
           or (vence is not null and vence > creado and vence <= creado + interval '90 days'));
end;
$$;

-- Un solo enlace fijo VIVO por libro (los apagados quedan, con sus visitas, para la lista).
create unique index if not exists taller_enlaces_fijo_vivo on public.taller_enlaces (obra_id) where obra_id is not null and not revocado;
-- Todos los enlaces de un libro, vivos o apagados: el indice de la llave foranea (borrar un libro se lleva sus enlaces) y
-- el de «el enlace fijo de este libro» (el panel).
create index if not exists taller_enlaces_obra on public.taller_enlaces (obra_id, creado desc) where obra_id is not null;

-- Al nacer (cambia la de 013): sin `vence` solo un enlace fijo; con `vence`, a lo mas 90 dias, como siempre.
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
    if new.obra_id is null then
      raise exception 'vence es obligatorio' using errcode = '23502';
    end if;
  else
    new.vence := least(new.vence, new.creado + interval '90 days');
  end if;
  return new;
end;
$$;

-- Al cambiar (cambia la de 013): un enlace apagado no se enciende, y nadie (tampoco la llave de servicio) le cambia el
-- libro, la edicion ni la huella. Los permisos de columna ya lo impiden; esto es la segunda cerradura.
create or replace function public.taller_enlace_cambia()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revocado and not new.revocado then
    raise exception 'un enlace apagado no se enciende' using errcode = '42501';
  end if;
  if new.obra_id is distinct from old.obra_id or new.edicion_id is distinct from old.edicion_id or new.hash <> old.hash then
    raise exception 'un enlace no cambia de libro, de edicion ni de secreto' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.taller_enlace_nuevo() from public, anon, authenticated;
revoke execute on function public.taller_enlace_cambia() from public, anon, authenticated;

-- ------------------------------------------------------------------ (b) el secreto, solo para el admin con codigo
create table if not exists public.taller_enlace_secretos (
  enlace_id uuid primary key references public.taller_enlaces (id) on delete cascade,
  -- El token tal como va en la direccion (#k=…): 32 bytes en base64url, 43 letras
  secreto   text not null check (secreto ~ '^[A-Za-z0-9_-]{43}$'),
  creado    timestamptz not null default now()
);

alter table public.taller_enlace_secretos enable row level security;
-- Nada por defecto para nadie: tampoco para la llave de servicio (la funcion `vista` no lo necesita y no lo ve)
revoke all on table public.taller_enlace_secretos from public, anon, authenticated, service_role;
grant select, insert, delete on table public.taller_enlace_secretos to authenticated;
drop policy if exists taller_enlace_secretos_admin_con_codigo on public.taller_enlace_secretos;
-- es_admin() ya pide aal2 desde 006; aqui se pide OTRA VEZ, por si algun dia se deshace 006 (910): el secreto sigue
-- pidiendo el codigo de la app.
create policy taller_enlace_secretos_admin_con_codigo on public.taller_enlace_secretos
  for all to authenticated
  using ((select public.es_admin()) and coalesce((select auth.jwt() ->> 'aal'), 'aal1') in ('aal2', 'aal3'))
  with check ((select public.es_admin()) and coalesce((select auth.jwt() ->> 'aal'), 'aal1') in ('aal2', 'aal3'));

-- Al guardarlo: solo el del enlace FIJO y VIVO, y solo si es de verdad su secreto (su SHA-256 es la huella del enlace).
-- Asi en esta tabla no puede quedar un secreto que no abre nada, ni el de un enlace de edicion.
create or replace function public.taller_secreto_nuevo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hash bytea;
  v_obra uuid;
begin
  -- La forma primero (este disparador corre ANTES que la regla de la columna): 43 letras de base64url
  if new.secreto is null or new.secreto !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'ese secreto no tiene la forma de un enlace' using errcode = '23514';
  end if;
  select e.hash, e.obra_id into v_hash, v_obra
    from public.taller_enlaces e
   where e.id = new.enlace_id and not e.revocado;
  if v_hash is null or v_obra is null then
    raise exception 'solo el enlace fijo vivo guarda su secreto' using errcode = '42501';
  end if;
  if sha256(decode(translate(new.secreto, '-_', '+/') || '=', 'base64')) <> v_hash then
    raise exception 'ese secreto no es el de este enlace' using errcode = '22023';
  end if;
  new.creado := now();
  return new;
end;
$$;
revoke execute on function public.taller_secreto_nuevo() from public, anon, authenticated;
drop trigger if exists taller_enlace_secretos_nuevo on public.taller_enlace_secretos;
create trigger taller_enlace_secretos_nuevo before insert on public.taller_enlace_secretos
  for each row execute function public.taller_secreto_nuevo();

-- Un secreto no se edita (no hay permiso de UPDATE): se borra con su enlace y se crea otro.

-- Al APAGAR un enlace, su secreto se borra en el mismo paso. SECURITY DEFINER a proposito: se borra aunque quien apaga
-- no pueda ver la tabla (por ejemplo, un admin sin codigo si algun dia se deshace 006). Solo borra la fila del enlace
-- que se acaba de apagar; nadie la puede llamar a mano (es de disparador y no se le da a nadie).
create or replace function public.taller_enlace_olvidar_secreto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.taller_enlace_secretos s where s.enlace_id = new.id;
  return null;
end;
$$;
revoke execute on function public.taller_enlace_olvidar_secreto() from public, anon, authenticated, service_role;
drop trigger if exists taller_enlaces_olvidar_secreto on public.taller_enlaces;
create trigger taller_enlaces_olvidar_secreto after update of revocado on public.taller_enlaces
  for each row when (new.revocado and not old.revocado) execute function public.taller_enlace_olvidar_secreto();

-- ------------------------------------------------------------------ (c) crear o cambiar el enlace fijo, en un paso
-- Apaga el enlace fijo vivo del libro (si hay), crea el nuevo con su huella y guarda su secreto. Si algo falla, no
-- cambia nada: el de antes sigue abriendo. `p_vence` null = «hasta que lo quites».
-- SECURITY INVOKER: no salta ninguna regla; las de las tablas (admin con codigo) deciden. La pregunta de arriba solo da
-- un error claro en vez de «0 filas».
create or replace function public.taller_enlace_fijo(p_obra uuid, p_hash bytea, p_secreto text, p_vence timestamptz default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_vence timestamptz;
begin
  if not coalesce((select public.es_admin()), false)
     or coalesce((select auth.jwt() ->> 'aal'), 'aal1') not in ('aal2', 'aal3') then
    raise exception 'solo el admin, con el codigo de su app' using errcode = '42501';
  end if;
  if not exists (select 1 from public.taller_obras o where o.id = p_obra) then
    raise exception 'ese libro no existe' using errcode = 'P0002';
  end if;
  update public.taller_enlaces e set revocado = true where e.obra_id = p_obra and not e.revocado;
  insert into public.taller_enlaces (id, obra_id, hash, vence)
    values (v_id, p_obra, p_hash, p_vence)
    returning taller_enlaces.vence into v_vence;
  insert into public.taller_enlace_secretos (enlace_id, secreto) values (v_id, p_secreto);
  return jsonb_build_object('id', v_id, 'vence', v_vence);
end;
$$;
revoke execute on function public.taller_enlace_fijo(uuid, bytea, text, timestamptz) from public, anon, service_role;
grant execute on function public.taller_enlace_fijo(uuid, bytea, text, timestamptz) to authenticated;

-- ------------------------------------------------------------------ (c2) leer el secreto
-- El secreto del enlace fijo VIVO (ni apagado ni vencido), o null. Antes de leer, borra los secretos que ya no abren
-- nada (enlaces apagados o fijos vencidos): asi no quedan guardados de mas. SECURITY INVOKER: la regla de la tabla
-- (admin con codigo) decide; la pregunta de arriba da un error claro.
create or replace function public.taller_secreto_fijo(p_enlace uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not coalesce((select public.es_admin()), false)
     or coalesce((select auth.jwt() ->> 'aal'), 'aal1') not in ('aal2', 'aal3') then
    raise exception 'solo el admin, con el codigo de su app' using errcode = '42501';
  end if;
  delete from public.taller_enlace_secretos s
   using public.taller_enlaces e
   where e.id = s.enlace_id and (e.revocado or (e.vence is not null and e.vence <= now()));
  return (select s.secreto
            from public.taller_enlace_secretos s
            join public.taller_enlaces e on e.id = s.enlace_id
           where s.enlace_id = p_enlace and not e.revocado and e.obra_id is not null
             and (e.vence is null or e.vence > now()));
end;
$$;
revoke execute on function public.taller_secreto_fijo(uuid) from public, anon, service_role;
grant execute on function public.taller_secreto_fijo(uuid) to authenticated;

-- ------------------------------------------------------------------ (d) una edicion con enlaces abiertos no se borra
-- Antes, quitar una edicion se llevaba sus enlaces (013, on delete cascade). Ahora la base se niega mientras alguno
-- este ABIERTO (ni apagado ni vencido). Para quitarla con sus enlaces, el panel usa taller_quitar_edicion (abajo), que
-- los apaga y la borra en un paso. Los apagados y vencidos se siguen yendo con ella. Si lo que se borra es el LIBRO
-- entero, todo se va (el libro ya no esta cuando llega aqui).
-- El enlace fijo no se ata a una edicion: si se quita la ultima, muestra la anterior.
create or replace function public.taller_edicion_protegida()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.taller_obras o where o.id = old.obra_id) then
    return old;
  end if;
  if exists (select 1 from public.taller_enlaces e
              where e.edicion_id = old.id and not e.revocado and (e.vence is null or e.vence > now())) then
    raise exception 'esta edicion tiene enlaces abiertos' using errcode = 'TA022';
  end if;
  return old;
end;
$$;
revoke execute on function public.taller_edicion_protegida() from public, anon, authenticated;
drop trigger if exists taller_ediciones_protegida on public.taller_ediciones;
create trigger taller_ediciones_protegida before delete on public.taller_ediciones
  for each row execute function public.taller_edicion_protegida();

-- Quitar una edicion CON sus enlaces, en un paso: los apaga (dejan de abrir) y la borra (los apagados se van con ella).
-- SECURITY INVOKER: las reglas de las tablas (admin con codigo) deciden.
create or replace function public.taller_quitar_edicion(p_edicion uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not coalesce((select public.es_admin()), false)
     or coalesce((select auth.jwt() ->> 'aal'), 'aal1') not in ('aal2', 'aal3') then
    raise exception 'solo el admin, con el codigo de su app' using errcode = '42501';
  end if;
  update public.taller_enlaces e set revocado = true where e.edicion_id = p_edicion and not e.revocado;
  delete from public.taller_ediciones d where d.id = p_edicion;
  if not found then
    raise exception 'esa edicion no existe' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.taller_quitar_edicion(uuid) from public, anon, service_role;
grant execute on function public.taller_quitar_edicion(uuid) to authenticated;

-- ------------------------------------------------------------------ (e) la llave de servicio: solo lo que usa `vista`
-- Supabase le da a la llave de servicio todo sobre cada tabla nueva. Sobre estas dos se deja SOLO lo que la funcion
-- `vista` usa: leer los enlaces y las ediciones, y contar visitas (taller_contar_vista, de 013, que es security invoker:
-- cambia `vistas` y `ultima_vista`). La ultima edicion de un libro la busca por (obra_id, creado desc): el indice
-- taller_ediciones_obra de 013.
revoke all on table public.taller_enlaces, public.taller_ediciones from service_role;
grant select on table public.taller_enlaces, public.taller_ediciones to service_role;
grant update (vistas, ultima_vista) on table public.taller_enlaces to service_role;

comment on column public.taller_enlaces.obra_id is 'Enlace FIJO (022): abre la ultima edicion subida de este libro. Null = enlace de una edicion (013).';
comment on table public.taller_enlace_secretos is 'Secreto del enlace fijo vivo (022), sin cifrar. Solo el admin con aal2 lo lee; se borra al apagar, cambiar o vencer el enlace.';

commit;
