/* LOS LECTORES (supabase/018_lectores.sql) contra un Postgres de prueba en memoria (PGlite), sin red:
     1. se pegan 001…016 como en el proyecto de verdad, el bloqueo de invitados del juego
        (un-mismo-sentir/supabase/aislar-invitados-alef.sql, ya aplicado en produccion) y 018 DOS veces;
     2. una cuenta nueva de Google nace lectora; un invitado anonimo no tiene perfil y, al convertirse, si;
     3. una invitacion aprueba sola (tambien desde lector); «Quiero ser miembro» solo desde lector;
        «ahora no» devuelve a lector; el consentimiento solo en la fila propia y con una version de la lista;
     4. anon y los invitados no leen perfiles ajenos; «privacidad» y «terminos» no pueden ser una casa;
     5. las consultas 36–41 de 990 dicen lo que prometen, y 918 (apagado) no hace nada; encendido, deshace.
     node tools/test-lectores.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');

let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e.message).split('\n')[0]); if (process.env.DEBUG_SQL) console.log(e.stack); }
}

/* Lo que Supabase trae y aqui no hay: los roles, auth (usuarios, identidades, auth.uid() y auth.jwt() leidos de
   `request.jwt.claims`, como hace PostgREST) y storage, en su forma minima. */
const STUBS = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
    raw_user_meta_data jsonb not null default '{}', is_anonymous boolean not null default false);
  create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete cascade,
    provider text not null, identity_data jsonb not null default '{}');
  create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.jwt(), auth.uid() to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.buckets enable row level security;
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  create function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
  grant usage on schema storage to anon, authenticated;
  grant execute on function storage.foldername(text), storage.filename(text) to anon, authenticated;
`;

/* Copia de un-mismo-sentir/supabase/aislar-invitados-alef.sql (aplicado en produccion), tal cual */
const AISLAR_INVITADOS = `-- Apply to alef-code only, before enabling anonymous sign-ins.
begin;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row when (new.is_anonymous is not true)
  execute function public.crear_perfil();

create or replace trigger ums_profile_on_guest_conversion
  after update of is_anonymous on auth.users
  for each row when (old.is_anonymous is true and new.is_anonymous is false)
  execute function public.crear_perfil();

-- A Supabase Auth guest uses the authenticated role. The restrictive policy
-- keeps existing portal policies and adds a requirement for that one role.
do $$
declare
  protected record;
begin
  for protected in
    select n.nspname as schema_name, c.relname as table_name
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and c.relrowsecurity
      and (n.nspname = 'public' or (n.nspname = 'storage' and c.relname in ('objects', 'buckets')))
  loop
    execute format(
      'create policy ums_excluir_invitados_portal on %I.%I as restrictive for all to authenticated
        using ((select auth.jwt()->>''is_anonymous'') is distinct from ''true'')
        with check ((select auth.jwt()->>''is_anonymous'') is distinct from ''true'')',
      protected.schema_name, protected.table_name
    );
  end loop;
end;
$$;

commit;
`;

const db = new PGlite();
await db.exec(STUBS);
const ARCHIVOS = fs.readdirSync(path.join(raiz, 'supabase')).filter((f) => /^0(0[0-9]|1[0-7])_.*\.sql$/.test(f)).sort();

/* Personas: el admin (con codigo), una que ya era aprobada y otra pendiente ANTES de 018 */
const ADMIN = '00000000-0000-4000-8000-00000000000a';
const VIEJA_OK = '00000000-0000-4000-8000-0000000000b1';
const VIEJA_ESPERA = '00000000-0000-4000-8000-0000000000b2';
const nuevo = () => crypto.randomUUID();
async function usuario(id, correo, { anonimo = false, google = true, nombre = '', confirmado = true } = {}) {
  await db.query(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, is_anonymous) values ($1, $2, $3, $4, $5)`,
    [id, anonimo ? null : correo, anonimo || !confirmado ? null : new Date().toISOString(), JSON.stringify(nombre ? { full_name: nombre } : {}), anonimo]);
  if (!anonimo && google) await db.query(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'google', $2)`, [id, JSON.stringify({ email: correo, email_verified: 'true' })]);
}
/* Corre `sql` como esa persona (rol authenticated o anon, con su JWT) y vuelve a ser postgres al terminar */
async function como(quien, sql, params = [], { anonimo = false, aal = 'aal1' } = {}) {
  const claims = quien ? JSON.stringify({ sub: quien, role: 'authenticated', aal, is_anonymous: anonimo }) : JSON.stringify({ role: 'anon' });
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  await db.exec(`set role ${quien ? 'authenticated' : 'anon'}`);
  /* Dentro de una transaccion que el error tumbo, volver atras no se puede aqui: lo hace el «rollback to savepoint» de la
     prueba (que tambien deshace el rol). Asi el error de verdad no queda tapado por el de la vuelta. */
  try { return await db.query(sql, params); } finally {
    try { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claims', '', false)`); } catch (e) { /* ver arriba */ }
  }
}
const estadoDe = async (id) => ((await db.query('select estado from public.perfiles where id = $1', [id])).rows[0] || {}).estado;

console.log('los lectores (018)');
await ok('001…016 se pegan; antes de 018 las cuentas nacen pendientes (como hoy en produccion)', async () => {
  for (const f of ARCHIVOS.filter((x) => x < '018')) await db.exec(leer('supabase/' + f));
  await usuario(ADMIN, 'admin@ejemplo.com');
  await db.exec(`insert into public.admins (user_id) values ('${ADMIN}'); update public.perfiles set estado = 'aprobado' where id = '${ADMIN}';
                 insert into auth.mfa_factors (user_id, status) values ('${ADMIN}', 'verified');`);
  await db.exec(leer('supabase/006_admin_aal2.sql'));                   // con el admin ya con dispositivo, como en produccion
  await usuario(VIEJA_OK, 'marta@ejemplo.com');
  await usuario(VIEJA_ESPERA, 'pedro@ejemplo.com');
  await db.exec(`update public.perfiles set estado = 'aprobado' where id = '${VIEJA_OK}'`);
  assert.equal(await estadoDe(VIEJA_ESPERA), 'pendiente');
});
await ok('el bloqueo de invitados del juego se pega (como en produccion) y luego 018 DOS veces sin errores', async () => {
  /* Ese archivo vive FUERA del repositorio (Personal Brand/un-mismo-sentir): en GitHub no esta. Aqui va su copia, y
     donde si esta (la copia de trabajo) se comprueba que sigue siendo igual. */
  const fuera = path.join(raiz, '..', 'un-mismo-sentir', 'supabase', 'aislar-invitados-alef.sql');
  if (fs.existsSync(fuera)) assert.equal(fs.readFileSync(fuera, 'utf8').replace(/\r\n/g, '\n').trim(), AISLAR_INVITADOS.trim(), 'el archivo del juego cambio: actualiza la copia de esta prueba');
  await db.exec(AISLAR_INVITADOS);
  const sql = leer('supabase/018_lectores.sql');
  await db.exec(sql);
  await db.exec(sql);
});
await ok('lo que ya existia no cambia: aprobado sigue aprobado, pendiente sigue pendiente, el admin igual', async () => {
  assert.equal(await estadoDe(VIEJA_OK), 'aprobado');
  assert.equal(await estadoDe(VIEJA_ESPERA), 'pendiente');
  assert.equal(await estadoDe(ADMIN), 'aprobado');
});
const SOFIA = nuevo();
await ok('una cuenta nueva de Google nace LECTORA, con su nombre de Google limpio', async () => {
  await usuario(SOFIA, 'sofia@ejemplo.com', { nombre: 'Sofía <b>' });
  assert.equal(await estadoDe(SOFIA), 'lector');
  assert.equal((await db.query('select nombre from public.perfiles where id = $1', [SOFIA])).rows[0].nombre, 'Sofía b');
});
const INVITADO = nuevo();
await ok('un invitado anonimo del juego NO tiene perfil; al convertirse en cuenta, nace lector', async () => {
  await usuario(INVITADO, null, { anonimo: true });
  assert.equal(await estadoDe(INVITADO), undefined);
  await db.query(`update auth.users set is_anonymous = false, email = 'ex-invitado@ejemplo.com', email_confirmed_at = now() where id = $1`, [INVITADO]);
  assert.equal(await estadoDe(INVITADO), 'lector');
  await db.query(`update auth.users set email = 'otra@ejemplo.com' where id = $1`, [INVITADO]);    // otro cambio no crea nada mas
  assert.equal((await db.query('select count(*)::int as n from public.perfiles where id = $1', [INVITADO])).rows[0].n, 1);
});
await ok('un invitado anonimo (rol authenticated) no lee ningun perfil, ni pide nada, ni acepta nada', async () => {
  const OTRO = nuevo();
  await usuario(OTRO, null, { anonimo: true });
  const r = await como(OTRO, 'select id from public.perfiles', [], { anonimo: true });
  assert.equal(r.rows.length, 0);
  await assert.rejects(como(OTRO, `select public.pedir_ser_miembro('hola')`, [], { anonimo: true }), /invitado/);
  await assert.rejects(como(OTRO, `select public.guardar_consentimiento('2026-11-28')`, [], { anonimo: true }), /invitado/);
  assert.equal((await como(OTRO, 'select public.es_lector() as v', [], { anonimo: true })).rows[0].v, false);
  await assert.rejects(como(OTRO, 'select public.reclamar_invitacion()', [], { anonimo: true }), /invitado/);
  await assert.rejects(como(OTRO, `select public.decidir_acceso($1, 'aprobado')`, [SOFIA], { anonimo: true, aal: 'aal2' }), /invitado/);
});
await ok('un correo SIN confirmar no es lector, no pide ser miembro y no acepta nada', async () => {
  const SIN = nuevo();
  await usuario(SIN, 'sin-confirmar@ejemplo.com', { google: false, confirmado: false });
  assert.equal(await estadoDe(SIN), 'lector', 'el perfil nace (el estado no abre nada por si solo)');
  assert.equal((await como(SIN, 'select public.es_lector() as v')).rows[0].v, false);
  await assert.rejects(como(SIN, `select public.pedir_ser_miembro('hola')`), /confirmado/);
  await assert.rejects(como(SIN, `select public.guardar_consentimiento('2026-11-28')`), /confirmado/);
  assert.equal(await estadoDe(SIN), 'lector');
});
await ok('anon (sin entrar) no lee perfiles ni ejecuta las funciones nuevas', async () => {
  await assert.rejects(como(null, 'select id from public.perfiles'), /permission denied/);
  for (const f of [`public.es_lector()`, `public.pedir_ser_miembro('x')`, `public.guardar_consentimiento('2026-11-28')`]) {
    await assert.rejects(como(null, `select ${f}`), /permission denied/, f);
  }
});
await ok('un lector ve SOLO su perfil; es_lector() dice true', async () => {
  const r = await como(SOFIA, 'select id from public.perfiles');
  assert.deepEqual(r.rows.map((x) => x.id), [SOFIA]);
  assert.equal((await como(SOFIA, 'select public.es_lector() as v')).rows[0].v, true);
});
await ok('un lector cambia su nombre, pero no su estado ni su consentimiento a mano', async () => {
  await como(SOFIA, `update public.perfiles set nombre = 'Sofía Pérez' where id = $1`, [SOFIA]);
  assert.equal((await db.query('select nombre from public.perfiles where id = $1', [SOFIA])).rows[0].nombre, 'Sofía Pérez');
  await assert.rejects(como(SOFIA, `update public.perfiles set estado = 'aprobado' where id = $1`, [SOFIA]), /permission denied/);
  await assert.rejects(como(SOFIA, `update public.perfiles set consentimiento_version = '2026-11-28', consentimiento_en = now() where id = $1`, [SOFIA]), /permission denied/);
  await assert.rejects(como(SOFIA, `update public.perfiles set nombre = 'a<b' where id = $1`, [SOFIA]));      // la regla de 001 sigue
});
await ok('«Quiero ser miembro»: de lector a pendiente, con el motivo limpio y corto; desde otro estado no cambia nada', async () => {
  const CP = (...c) => String.fromCodePoint(...c);
  /* las marcas que no se ven o dan la vuelta al texto, tambien las nuevas (2028/2029, 2060–2064, 061C, 00AD, 180E, 115F,
     3164, FFF9–FFFB y las «etiquetas» E0000–E007F) */
  const raras = CP(0x202E, 7, 0x2028, 0x2029, 0x2060, 0x2064, 0x061C, 0x00AD, 0x180E, 0x115F, 0x3164, 0xFFF9, 0xFFFB, 0xE0001, 0xE0041, 0xE007F);
  const motivo = `  Quiero <leer> ${raras}más ` + 'x'.repeat(400);
  const r = await como(SOFIA, 'select public.pedir_ser_miembro($1) as v', [motivo]);
  assert.equal(r.rows[0].v, 'pendiente');
  const fila = (await db.query('select motivo, pedido_en from public.perfiles where id = $1', [SOFIA])).rows[0];
  const m = fila.motivo;
  assert.ok(m.startsWith('Quiero leer más x'), JSON.stringify(m.slice(0, 30)));
  assert.ok(Array.from(m).length <= 300 && !/[<>]/.test(m));
  assert.ok(fila.pedido_en instanceof Date, 'se guarda cuando lo pidio');
  await assert.rejects(como(SOFIA, `update public.perfiles set pedido_en = null where id = $1`, [SOFIA]), /permission denied/, 'pedido_en no se cambia a mano');
  assert.equal((await como(SOFIA, 'select public.pedir_ser_miembro($1) as v', ['otra vez'])).rows[0].v, 'pendiente', 'ya pendiente: igual');
  assert.equal((await como(VIEJA_OK, 'select public.pedir_ser_miembro($1) as v', ['x'])).rows[0].v, 'aprobado', 'un aprobado no baja a pendiente');
  await assert.rejects(como(SOFIA, 'select public.pedir_ser_miembro($1)', ['x'.repeat(2001)]), /largo/);
  assert.equal(await estadoDe(VIEJA_OK), 'aprobado');
});
await ok('decidir_acceso (admin con codigo): «ahora no» devuelve a lector; sin codigo o sin ser admin, no', async () => {
  await assert.rejects(como(SOFIA, `select public.decidir_acceso($1, 'aprobado')`, [SOFIA]), /no autorizado/);
  await assert.rejects(como(ADMIN, `select public.decidir_acceso($1, 'lector')`, [SOFIA]), /no autorizado/, 'sin aal2 (006) no es admin');
  await como(ADMIN, `select public.decidir_acceso($1, 'lector')`, [SOFIA], { aal: 'aal2' });
  assert.equal(await estadoDe(SOFIA), 'lector');
  await assert.rejects(como(ADMIN, `select public.decidir_acceso($1, 'raro')`, [SOFIA], { aal: 'aal2' }), /estado no valido/);
  await como(ADMIN, `select public.decidir_acceso($1, 'aprobado')`, [SOFIA], { aal: 'aal2' });
  assert.equal(await estadoDe(SOFIA), 'aprobado');
  await como(ADMIN, `select public.decidir_acceso($1, 'lector')`, [SOFIA], { aal: 'aal2' });
});
await ok('tras «ahora no», 7 dias antes de volver a pedir (dice cuantos faltan); pasados, se puede', async () => {
  assert.equal((await como(SOFIA, `select public.pedir_ser_miembro('otra vez') as v`)).rows[0].v, 'espera:7');
  assert.equal(await estadoDe(SOFIA), 'lector', 'no cambio nada');
  await db.query(`update public.perfiles set decidido_en = now() - interval '5 days 1 hour' where id = $1`, [SOFIA]);
  assert.equal((await como(SOFIA, `select public.pedir_ser_miembro('otra vez') as v`)).rows[0].v, 'espera:2');
  await db.query(`update public.perfiles set decidido_en = now() - interval '6 days 23 hours' where id = $1`, [SOFIA]);
  assert.equal((await como(SOFIA, `select public.pedir_ser_miembro('otra vez') as v`)).rows[0].v, 'espera:1', 'nunca «0 dias»');
  await db.query(`update public.perfiles set decidido_en = now() - interval '8 days' where id = $1`, [SOFIA]);
  assert.equal((await como(SOFIA, `select public.pedir_ser_miembro('otra vez') as v`)).rows[0].v, 'pendiente');
  /* un lector nuevo (sin decision) no espera */
  const NUEVA = nuevo();
  await usuario(NUEVA, 'nueva-lectora@ejemplo.com');
  assert.equal((await como(NUEVA, `select public.pedir_ser_miembro('') as v`)).rows[0].v, 'pendiente');
  await como(ADMIN, `select public.decidir_acceso($1, 'lector')`, [SOFIA], { aal: 'aal2' });
});
await ok('una invitacion aprueba sola a quien entra con Google, aunque ya fuera lector', async () => {
  await como(ADMIN, `insert into public.invitaciones (correo) values ('camila@ejemplo.com'), ('luis@ejemplo.com')`, [], { aal: 'aal2' });
  const CAMILA = nuevo();
  await usuario(CAMILA, 'camila@ejemplo.com');
  assert.equal(await estadoDe(CAMILA), 'lector');
  assert.equal((await como(CAMILA, 'select public.reclamar_invitacion() as v')).rows[0].v, 'aprobado');
  /* pendiente tambien */
  const LUIS = nuevo();
  await usuario(LUIS, 'luis@ejemplo.com');
  await como(LUIS, `select public.pedir_ser_miembro('')`);
  assert.equal((await como(LUIS, 'select public.reclamar_invitacion() as v')).rows[0].v, 'aprobado');
  /* sin invitacion, o con correo y contraseña, se queda como estaba (y lo dice) */
  assert.equal((await como(SOFIA, 'select public.reclamar_invitacion() as v')).rows[0].v, 'lector');
  const CLAVE = nuevo();
  await usuario(CLAVE, 'camila2@ejemplo.com', { google: false });
  await db.query(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'email', '{}')`, [CLAVE]);
  await como(ADMIN, `insert into public.invitaciones (correo) values ('camila2@ejemplo.com')`, [], { aal: 'aal2' });
  assert.equal((await como(CLAVE, 'select public.reclamar_invitacion() as v')).rows[0].v, 'lector');
  /* una rechazada no se toca */
  await como(ADMIN, `select public.decidir_acceso($1, 'rechazado')`, [CLAVE], { aal: 'aal2' });
  assert.equal((await como(CLAVE, 'select public.reclamar_invitacion() as v')).rows[0].v, 'rechazado');
  assert.equal((await como(CLAVE, 'select public.es_lector() as v')).rows[0].v, false, 'rechazado no es lector');
  assert.equal((await como(CLAVE, `select public.pedir_ser_miembro('x') as v`)).rows[0].v, 'rechazado', 'rechazado no pide');
});
await ok('consentimiento: solo la fila propia, solo una version de la lista, y la fecha de la primera vez se queda', async () => {
  await assert.rejects(como(SOFIA, `select public.guardar_consentimiento('2099-01-01')`), /version no valida/);
  await assert.rejects(como(SOFIA, `select public.guardar_consentimiento(null)`), /version no valida/);
  const a = (await como(SOFIA, `select public.guardar_consentimiento('2026-11-28') as v`)).rows[0].v;
  assert.ok(a instanceof Date);
  const b = (await como(SOFIA, `select public.guardar_consentimiento('2026-11-28') as v`)).rows[0].v;
  assert.equal(+b, +a, 'la misma version no cambia la fecha');
  const filas = (await db.query('select id, consentimiento_version from public.perfiles where consentimiento_version is not null')).rows;
  assert.deepEqual(filas.map((f) => f.id), [SOFIA], 'nadie mas quedo marcado');
  await assert.rejects(db.query(`update public.perfiles set consentimiento_version = '2026-11-28' where id = $1`, [VIEJA_OK]), /consentimiento/, 'las dos juntas o ninguna');
  /* el admin tampoco puede marcar a otra persona: la funcion no recibe a quien */
  assert.equal((await db.query(`select count(*)::int as n from pg_proc where proname = 'guardar_consentimiento' and pronargs = 1`)).rows[0].n, 1);
});
await ok('el admin (con codigo) ve todos los perfiles; un miembro aprobado solo el suyo', async () => {
  const todos = (await como(ADMIN, 'select count(*)::int as n from public.perfiles', [], { aal: 'aal2' })).rows[0].n;
  assert.equal(todos, (await db.query('select count(*)::int as n from public.perfiles')).rows[0].n);
  assert.equal((await como(VIEJA_OK, 'select count(*)::int as n from public.perfiles')).rows[0].n, 1);
});
await ok('«privacidad» y «terminos» no pueden ser una casa (y lo de antes sigue reservado)', async () => {
  for (const id of ['privacidad', 'terminos', 'vista', 'actividad', 'portal']) {
    await assert.rejects(db.query(`insert into public.casas (id, clase, name, idioma_original) values ($1, 'trabajo', 'X', 'es')`, [id]), /casas_id_check/, id);
  }
  await db.query(`insert into public.casas (id, clase, name, idioma_original) values ('mi-casa', 'trabajo', 'X', 'es')`);   // un nombre normal si entra
  await db.query(`delete from public.casas where id = 'mi-casa'`);
});
await ok('990: las consultas 36–42 dicen lo que prometen', async () => {
  const t = leer('supabase/990_comprobar_rls.sql');
  const trozo = t.slice(t.indexOf('-- 36.'), t.indexOf('-- 35.'));
  const q = trozo.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);
  assert.equal(q.length, 7);
  assert.deepEqual(Object.values((await db.query(q[0])).rows[0]), Array(8).fill(true), '36');
  assert.ok((await db.query(q[1])).rows.some((r) => r.estado === 'lector'), '37');
  assert.equal((await db.query(q[2])).rows.length, 0, '38');
  const f = (await db.query(q[3])).rows;
  assert.deepEqual(f.map((r) => r.proname), ['es_lector', 'guardar_consentimiento', 'pedir_ser_miembro']);
  for (const r of f) assert.deepEqual([r.security_definer, r.con_search_path, r.anon_ejecuta, r.authenticated_ejecuta], [true, true, false, true], r.proname);
  assert.deepEqual(Object.values((await db.query(q[4])).rows[0]), Array(6).fill(false), '40');
  assert.deepEqual((await db.query(q[5])).rows, [{ policyname: 'perfiles_sin_invitados', permissive: 'RESTRICTIVE' }], '41');
  assert.deepEqual((await db.query(q[6])).rows, [], '42: toda tabla con RLS tiene dueño');
  /* y la 42 tiene dientes: una tabla con RLS y una regla que deja pasar a todos sale en la lista */
  await db.exec('begin');
  try {
    await db.exec(`create table public.sin_dueno (id int); alter table public.sin_dueno enable row level security;
      create policy todos on public.sin_dueno for select to authenticated using (true);`);
    assert.deepEqual((await db.query(q[6])).rows.map((r) => r.tabla_sin_dueno), ['sin_dueno']);
  } finally { await db.exec('rollback'); }
  /* la 27, con las dos reservas nuevas */
  const r27 = (await db.query(`select pg_get_constraintdef(oid) like '%''privacidad''%' and pg_get_constraintdef(oid) like '%''terminos''%' as v
    from pg_constraint where conrelid = 'public.casas'::regclass and conname = 'casas_id_check'`)).rows[0].v;
  assert.equal(r27, true);
});
await ok('pegar 001 despues de 018: ya no da perfil a los invitados, y 990 (36) avisa de las funciones viejas', async () => {
  const t = leer('supabase/990_comprobar_rls.sql');
  const q36 = t.slice(t.indexOf('-- 36.'), t.indexOf('-- 37.')).split('\n').filter((l) => !l.startsWith('--')).join('\n').replace(/;\s*$/, '');
  await db.exec('begin');
  try {
    await db.exec(leer('supabase/001_perfiles_y_acceso.sql'));
    const r = Object.values((await db.query(q36)).rows[0]);
    assert.ok(r.includes(false), 'tendria que avisar: ' + JSON.stringify(r));
    assert.equal((await db.query(q36)).rows[0].decide_ahora_no, false, 'decidir_acceso volvio a la de 001');
    assert.equal((await db.query(q36)).rows[0].salta_invitados, true, 'el disparador de 001 ya se salta a los invitados');
    /* lo que importaba: un invitado nuevo NO tiene perfil, y la carga de 001 tampoco se lo da a los de antes */
    const G = nuevo();
    await usuario(G, null, { anonimo: true });
    assert.equal(await estadoDe(G), undefined);
    await db.exec(leer('supabase/001_perfiles_y_acceso.sql'));
    assert.equal((await db.query(`select count(*)::int as n from public.perfiles p join auth.users u on u.id = p.id where u.is_anonymous`)).rows[0].n, 0);
  } finally { await db.exec('rollback'); }
  assert.deepEqual(Object.values((await db.query(q36)).rows[0]), Array(8).fill(true));
});
await ok('918 viene APAGADO (no cambia nada); encendido, lector → pendiente y todo vuelve a como era', async () => {
  const sql918 = leer('supabase/918_deshacer_lectores.sql');
  await assert.rejects(db.exec(sql918), /apagado/);
  assert.equal(await estadoDe(SOFIA), 'lector');
  await db.exec('begin');
  try {
    await db.exec(sql918.replace("confirmo constant text := 'NO';", "confirmo constant text := 'SI';"));
    assert.equal(await estadoDe(SOFIA), 'pendiente');
    assert.equal((await db.query(`select count(*)::int as n from public.perfiles where estado = 'lector'`)).rows[0].n, 0);
    const N = nuevo();
    await usuario(N, 'nueva@ejemplo.com');
    assert.equal(await estadoDe(N), 'pendiente', 'vuelve a nacer pendiente');
    await db.exec('savepoint antes');           // un error dentro de la transaccion la tumba: se vuelve a este punto
    await assert.rejects(db.query(`update public.perfiles set estado = 'lector' where id = $1`, [N]), /perfiles_estado_check/);
    await db.exec('rollback to savepoint antes');
    assert.equal((await db.query(`select to_regprocedure('public.es_lector()') as f`)).rows[0].f, null);
    /* los invitados siguen sin perfil: el bloqueo del juego no se deshace */
    const G = nuevo();
    await usuario(G, null, { anonimo: true });
    assert.equal(await estadoDe(G), undefined);
    /* y la invitacion vuelve a ser solo desde pendiente, como en 001 */
    assert.ok(!(await db.query(`select pg_get_functiondef('public.reclamar_invitacion()'::regprocedure) as d`)).rows[0].d.includes("'lector'"));
    /* lo que se queda: un invitado sigue sin poder decidir ni reclamar, y pedido_en sigue ahi */
    await db.exec('savepoint antes2');
    await assert.rejects(como(G, 'select public.reclamar_invitacion()', [], { anonimo: true }), /invitado/);
    await db.exec('rollback to savepoint antes2');
    assert.ok((await db.query(`select 1 from information_schema.columns where table_name = 'perfiles' and column_name = 'pedido_en'`)).rows.length);
  } finally { await db.exec('rollback'); }
  assert.equal(await estadoDe(SOFIA), 'lector');
});
/* Los caracteres que no se ven, armados con sus numeros (el archivo no lleva ninguno) */
const INVISIBLES = new RegExp('[' + [[0, 8], [11, 12], [14, 31], [127, 127], [0x200B, 0x200F], [0x202A, 0x202E], [0x2066, 0x2069], [0xFEFF, 0xFEFF]].map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b)).join('') + ']');
await ok('los archivos: 018 sin caracteres invisibles ni escapes de cuatro cifras, todo «security definer» con search_path, nada para anon', async () => {
  for (const f of ['supabase/018_lectores.sql', 'supabase/918_deshacer_lectores.sql']) {
    const t = leer(f);
    assert.ok(!INVISIBLES.test(t), f + ': un caracter invisible');
    assert.ok(!/\\u[0-9a-fA-F]{4}/.test(t), f + ': un escape \\u de cuatro cifras');
    const vivo = t.replace(/^\s*--.*$/gm, '');
    assert.ok(!/\bto\s+anon\b/i.test(vivo) && !/grant[^;]*\banon\b/i.test(vivo), f + ': algo para anon');
    assert.equal((vivo.match(/security definer/g) || []).length, (vivo.match(/set search_path = ''/g) || []).length, f);
    assert.ok(!/drop table|truncate|delete from/i.test(vivo), f + ': nada se borra');
  }
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
