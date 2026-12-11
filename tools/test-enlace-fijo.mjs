/* EL ENLACE FIJO (supabase/022_enlace_fijo.sql) contra un Postgres de prueba en memoria (PGlite), sin red:
     1. se pegan 001…021 en orden como en el proyecto de verdad (006 con el admin ya con dispositivo) y 022 DOS veces;
     2. el SECRETO: solo el admin con codigo (aal2) lo lee; anon, una cuenta sin ser admin, el admin sin codigo (aal1) y la
        llave de servicio (la funcion `vista`) no;
     3. crear y CAMBIAR el enlace fijo en un paso: el viejo deja de abrir en el acto y su secreto se borra; apagar borra el
        secreto; un enlace apagado no se enciende; uno por libro;
     4. el enlace fijo abre la ULTIMA edicion subida (la cuenta de la funcion `vista` v3, nucleo.buscarLibro, contra esta base);
        los enlaces de antes (de una edicion) siguen igual; una edicion con enlaces abiertos no se borra; el libro entero si;
     5. el RepositorioTallerSupabase de verdad (lo que llama el Taller), como el admin con y sin codigo;
     6. las consultas 43–49 de 990 dicen lo que prometen; 922 viene APAGADO y, encendido, deja la tabla como en 013;
        pegar 013 despues de 022 lo detecta la 47.
     node tools/test-enlace-fijo.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { crearToken, huella, venceDelFijo, estadoDe, DURA_FIJO } from '../src/scripts/contenido/taller/Enlaces.js';
import { RepositorioTallerSupabase, RepositorioTallerMemoria } from '../src/scripts/contenido/taller/Repositorio.js';
import { buscarLibro, vigente } from '../supabase/functions/vista/nucleo.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');

let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e.message).split('\n')[0]); if (process.env.DEBUG_SQL) console.log(e.stack); }
}

/* Lo que Supabase trae y aqui no hay (como en test-lectores.mjs): roles, auth con auth.jwt() leido de
   `request.jwt.claims` (como PostgREST) y storage, en su forma minima. */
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
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.buckets enable row level security;
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  create function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
  grant usage on schema storage to anon, authenticated;
  grant execute on function storage.foldername(text), storage.filename(text) to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
`;

const db = new PGlite();
await db.exec(STUBS);
const ADMIN = '00000000-0000-4000-8000-00000000000a';
const OTRA = '00000000-0000-4000-8000-0000000000c1';

/* Corre `sql` como esa persona y vuelve a ser postgres. quien: null = anon, 'servicio' = la llave de servicio */
async function como(quien, sql, params = [], { aal = 'aal2' } = {}) {
  const claims = quien === 'servicio' ? { role: 'service_role' } : quien ? { sub: quien, role: 'authenticated', aal, is_anonymous: false } : { role: 'anon' };
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
  await db.exec(`set role ${quien === 'servicio' ? 'service_role' : quien ? 'authenticated' : 'anon'}`);
  try { return await db.query(sql, params); } finally {
    try { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claims', '', false)`); } catch (e) { /* lo deshace el savepoint de la prueba */ }
  }
}
/* Probar algo y deshacerlo: dentro de una transaccion abierta, con un savepoint; fuera, con begin/rollback */
let enTx = 0, nSp = 0;
async function aparte(fn) {
  const sp = enTx ? `sp${++nSp}` : '';
  await db.exec(sp ? `savepoint ${sp}` : 'begin');
  enTx++;
  try { return await fn(); } finally { enTx--; await db.exec(sp ? `rollback to savepoint ${sp}` : 'rollback'); }
}
/* Un error esperado la tumbaria: cada intento va aparte */
const falla = (promesa, re, msg) => aparte(() => assert.rejects(promesa(), re, msg));
const uno = async (sql, p = []) => (await db.query(sql, p)).rows[0];
/* 022 va entero en begin/commit; dentro de una prueba que ya abrio su transaccion se pega sin ellos */
const sinTransaccion = (sql) => sql.replace(/^begin;\s*$/m, '').replace(/^commit;\s*$/m, '');

/* ---- 1. Los archivos en orden ---- */
console.log('el enlace fijo (022)');
await ok('001…021 se pegan en orden (006 con el admin ya con dispositivo) y 022 DOS veces sin errores', async () => {
  const todos = fs.readdirSync(path.join(raiz, 'supabase')).filter((f) => /^0\d\d_.*\.sql$/.test(f)).sort();
  assert.ok(todos.includes('022_enlace_fijo.sql'));
  for (const f of todos.filter((x) => x < '022')) {
    if (f.startsWith('006')) {
      await db.query(`insert into auth.users (id, email, email_confirmed_at) values ($1, 'admin@ejemplo.com', now()), ($2, 'otra@ejemplo.com', now())`, [ADMIN, OTRA]);
      await db.exec(`insert into public.admins (user_id) values ('${ADMIN}'); update public.perfiles set estado = 'aprobado' where id in ('${ADMIN}', '${OTRA}');
                     insert into auth.mfa_factors (user_id, status) values ('${ADMIN}', 'verified');`);
    }
    await db.exec(leer('supabase/' + f));
  }
  const sql = leer('supabase/022_enlace_fijo.sql');
  await db.exec(sql);
  await db.exec(sql);
  assert.equal((await uno(`select public.es_admin() as v`)).v, false, 'postgres no es admin');
});

/* Un libro con dos ediciones (como las deja el Taller: la fila al final) */
const OBRA = crypto.randomUUID();
async function edicion(obra, cuando) {
  const id = crypto.randomUUID();
  const carpeta = `taller/${obra}/ediciones/${id}/`;
  await db.query(`insert into public.taller_ediciones (id, obra_id, titulo, idioma, paginas, ratio, carpeta, pdf, hojas, creado)
                  values ($1, $2, 'Jesús es la razón', 'es', 2, 0.7, $3, $4, '[{"text":"a"},{"text":"b"}]', $5)`, [id, obra, carpeta, carpeta + 'original.pdf', cuando]);
  return id;
}
await db.query(`insert into public.taller_obras (id, titulo) values ($1, 'Jesús es la razón')`, [OBRA]);
const ED1 = await edicion(OBRA, '2026-12-01T10:00:00Z');

const fijo = async (quien, aal = 'aal2', vence = null) => {
  const token = crearToken();
  const h = await huella(token);
  const r = await como(quien, `select public.taller_enlace_fijo($1, $2::text::bytea, $3, $4) as r`, [OBRA, h.bytea, token, vence], { aal });
  return { token, hash: h.bytea, ...r.rows[0].r };
};

/* ---- 2 y 3. Crear, cambiar, apagar; quien ve el secreto ---- */
let A;
await ok('el admin con codigo crea el enlace fijo: sin fecha («hasta que lo quites») y con su secreto guardado', async () => {
  A = await fijo(ADMIN);
  assert.match(A.id, /^[0-9a-f-]{36}$/);
  assert.equal(A.vence, null);
  const f = await uno(`select obra_id, edicion_id, vence, revocado from public.taller_enlaces where id = $1`, [A.id]);
  assert.deepEqual([f.obra_id, f.edicion_id, f.vence, f.revocado], [OBRA, null, null, false]);
  assert.equal((await uno(`select secreto from public.taller_enlace_secretos where enlace_id = $1`, [A.id])).secreto, A.token);
});
await ok('el secreto: solo el admin con codigo lo lee (anon, otra cuenta, el admin sin codigo y la llave de servicio no)', async () => {
  const q = 'select secreto from public.taller_enlace_secretos';
  assert.deepEqual((await como(ADMIN, q)).rows.map((r) => r.secreto), [A.token], 'admin aal2');
  assert.equal((await como(ADMIN, q, [], { aal: 'aal1' })).rows.length, 0, 'admin aal1: 0 filas');
  assert.equal((await como(OTRA, q)).rows.length, 0, 'otra cuenta (aal2, sin ser admin): 0 filas');
  await falla(() => como(null, q), /permission denied/, 'anon');
  await falla(() => como('servicio', q), /permission denied/, 'la funcion vista');
  /* ni escribirlo ni cambiarlo: nadie lo edita, y una cuenta sin codigo no lo pone */
  await falla(() => como(ADMIN, `update public.taller_enlace_secretos set secreto = $1`, ['B'.repeat(43)]), /permission denied/);
  await falla(() => como(ADMIN, `insert into public.taller_enlace_secretos (enlace_id, secreto) values ($1, $2)`, [A.id, A.token], { aal: 'aal1' }), /row-level security|solo el enlace fijo/);
});
await ok('crear o cambiar pide al admin con codigo: aal1, otra cuenta y anon no pueden', async () => {
  await falla(() => fijo(ADMIN, 'aal1'), /solo el admin/);
  await falla(() => fijo(OTRA), /solo el admin/);
  await falla(() => fijo(null), /permission denied/);
  await falla(() => fijo('servicio'), /permission denied/);
  assert.equal((await uno(`select count(*)::int as n from public.taller_enlaces where obra_id = $1 and not revocado`, [OBRA])).n, 1);
});
await ok('el secreto tiene que ser el del enlace (su SHA-256 = la huella) y solo del enlace fijo vivo', async () => {
  await aparte(async () => {
    await db.query(`delete from public.taller_enlace_secretos where enlace_id = $1`, [A.id]);
    await falla(() => como(ADMIN, `insert into public.taller_enlace_secretos (enlace_id, secreto) values ($1, $2)`, [A.id, crearToken()]), /no es el de este enlace/);
    await falla(() => como(ADMIN, `insert into public.taller_enlace_secretos (enlace_id, secreto) values ($1, 'corto')`, [A.id]), /no tiene la forma/);
    await como(ADMIN, `insert into public.taller_enlace_secretos (enlace_id, secreto) values ($1, $2)`, [A.id, A.token]);
    /* el de un enlace de edicion (013) no se guarda */
    const t = crearToken(), h = await huella(t), id = crypto.randomUUID();
    await como(ADMIN, `insert into public.taller_enlaces (id, edicion_id, hash, vence) values ($1, $2, $3::text::bytea, now() + interval '7 days')`, [id, ED1, h.bytea]);
    await falla(() => como(ADMIN, `insert into public.taller_enlace_secretos (enlace_id, secreto) values ($1, $2)`, [id, t]), /solo el enlace fijo/);
  });
});
let B;
await ok('«Cambiar el enlace»: el viejo se apaga en el mismo paso, su secreto se borra y queda uno solo vivo', async () => {
  B = await fijo(ADMIN, 'aal2', new Date(Date.now() + 30 * 864e5).toISOString());
  assert.ok(B.vence, 'con 30 dias');
  const viejo = await uno(`select revocado from public.taller_enlaces where id = $1`, [A.id]);
  assert.equal(viejo.revocado, true);
  assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos where enlace_id = $1`, [A.id])).n, 0);
  assert.equal((await uno(`select secreto from public.taller_enlace_secretos where enlace_id = $1`, [B.id])).secreto, B.token);
  assert.equal((await uno(`select count(*)::int as n from public.taller_enlaces where obra_id = $1 and not revocado`, [OBRA])).n, 1);
  /* uno por libro: ni la base deja dos vivos */
  const t = crearToken(), h = await huella(t);
  await falla(() => db.query(`insert into public.taller_enlaces (obra_id, hash) values ($1, $2::text::bytea)`, [OBRA, h.bytea]), /taller_enlaces_fijo_vivo/);
  /* y un enlace apagado no se enciende */
  await falla(() => como(ADMIN, `update public.taller_enlaces set revocado = false where id = $1`, [A.id]), /no se enciende/);
});
await ok('el vencimiento del fijo: a lo mas 90 dias; un enlace de edicion sigue obligado a tener fecha; uno de los dos destinos', async () => {
  await aparte(async () => {
    const C = await fijo(ADMIN, 'aal2', new Date(Date.now() + 400 * 864e5).toISOString());
    const dias = (Date.parse(C.vence) - Date.now()) / 864e5;
    assert.ok(dias > 89 && dias <= 90.01, String(dias));
    const t = crearToken(), h = await huella(t);
    await falla(() => como(ADMIN, `insert into public.taller_enlaces (edicion_id, hash) values ($1, $2::text::bytea)`, [ED1, h.bytea]), /vence es obligatorio/);
    await falla(() => db.query(`insert into public.taller_enlaces (edicion_id, obra_id, hash, vence) values ($1, $2, $3::text::bytea, now() + interval '1 day')`, [ED1, OBRA, h.bytea]), /un_destino/);
    await falla(() => db.query(`insert into public.taller_enlaces (hash, vence) values ($1::text::bytea, now() + interval '1 day')`, [h.bytea]), /un_destino/);
    /* nadie (tampoco postgres) le cambia el destino ni la huella a un enlace */
    await falla(() => db.query(`update public.taller_enlaces set obra_id = null, edicion_id = $2 where id = $1`, [B.id, ED1]), /no cambia de libro/);
    await falla(() => db.query(`update public.taller_enlaces set hash = $2::text::bytea where id = $1`, [B.id, h.bytea]), /no cambia de libro/);
  });
});
await ok('apagar el enlace fijo borra su secreto (tambien si apaga el admin sin poder ver la tabla de secretos)', async () => {
  await aparte(async () => {
    await como(ADMIN, `update public.taller_enlaces set revocado = true where id = $1`, [B.id]);
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos`)).n, 0);
  });
  /* sin 006 (si se deshiciera con 910, el admin sin codigo aun es admin) la tabla de secretos sigue pidiendo aal2, y aun asi
     apagar borra el secreto: la funcion del disparador es security definer */
  await aparte(async () => {
    await db.exec(`create or replace function public.es_admin() returns boolean language sql stable security definer set search_path = ''
                   as $$ select exists (select 1 from public.admins a where a.user_id = (select auth.uid())) $$`);
    assert.equal((await como(ADMIN, 'select secreto from public.taller_enlace_secretos', [], { aal: 'aal1' })).rows.length, 0, 'sin 006: el secreto sigue pidiendo el codigo');
    await como(ADMIN, `update public.taller_enlaces set revocado = true where id = $1`, [B.id], { aal: 'aal1' });
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos`)).n, 0);
  });
  assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos`)).n, 1, 'todo volvio');
});

await ok('la regla de `vence` sola (sin el disparador) exige fecha a un enlace de edicion y permite el fijo sin fecha', async () => {
  await aparte(async () => {
    await db.exec('alter table public.taller_enlaces disable trigger taller_enlaces_nuevo');
    const h = await huella(crearToken());
    await falla(() => db.query(`insert into public.taller_enlaces (edicion_id, hash, creado) values ($1, $2::text::bytea, now())`, [ED1, h.bytea]), /taller_enlaces_vence_check/);
    const t = crearToken(), h2 = await huella(t), OTRA_OBRA = crypto.randomUUID();
    await db.query(`insert into public.taller_obras (id, titulo) values ($1, 'X')`, [OTRA_OBRA]);
    await db.query(`insert into public.taller_enlaces (obra_id, hash, creado) values ($1, $2::text::bytea, now())`, [OTRA_OBRA, h2.bytea]);
  });
});
await ok('taller_secreto_fijo: el admin con codigo lee el secreto vivo; antes borra los de fijos vencidos; sin codigo, no', async () => {
  assert.equal((await como(ADMIN, 'select public.taller_secreto_fijo($1) as s', [B.id])).rows[0].s, B.token);
  assert.equal((await como(ADMIN, 'select public.taller_secreto_fijo($1) as s', [A.id])).rows[0].s, null, 'el cambiado: nada');
  await falla(() => como(ADMIN, 'select public.taller_secreto_fijo($1) as s', [B.id], { aal: 'aal1' }), /solo el admin/);
  await falla(() => como(OTRA, 'select public.taller_secreto_fijo($1) as s', [B.id]), /solo el admin/);
  await falla(() => como(null, 'select public.taller_secreto_fijo($1) as s', [B.id]), /permission denied/);
  await falla(() => como('servicio', 'select public.taller_secreto_fijo($1) as s', [B.id]), /permission denied/);
  await aparte(async () => {
    /* el fijo vence: al leer, su secreto se borra y no se entrega */
    await db.query(`update public.taller_enlaces set creado = now() - interval '10 days', vence = now() - interval '1 second' where id = $1`, [B.id]);
    assert.equal((await como(ADMIN, 'select public.taller_secreto_fijo($1) as s', [B.id])).rows[0].s, null);
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos where enlace_id = $1`, [B.id])).n, 0, 'borrado');
  });
});
await ok('taller_quitar_edicion: apaga los enlaces de la edicion y la borra en un paso; sin codigo, no', async () => {
  await aparte(async () => {
    const OB = crypto.randomUUID();
    await db.query(`insert into public.taller_obras (id, titulo) values ($1, 'Y')`, [OB]);
    const ed = await edicion(OB, '2026-12-02T10:00:00Z');
    const h = await huella(crearToken());
    const l = (await como(ADMIN, `insert into public.taller_enlaces (edicion_id, hash, vence) values ($1, $2::text::bytea, now() + interval '7 days') returning id`, [ed, h.bytea])).rows[0].id;
    await falla(() => como(ADMIN, 'select public.taller_quitar_edicion($1)', [ed], { aal: 'aal1' }), /solo el admin/);
    await falla(() => como(null, 'select public.taller_quitar_edicion($1)', [ed]), /permission denied/);
    await falla(() => como(ADMIN, 'select public.taller_quitar_edicion($1)', [crypto.randomUUID()]), /no existe/);
    await como(ADMIN, 'select public.taller_quitar_edicion($1)', [ed]);
    assert.equal((await uno('select count(*)::int as n from public.taller_ediciones where id = $1', [ed])).n, 0);
    assert.equal((await uno('select count(*)::int as n from public.taller_enlaces where id = $1', [l])).n, 0, 'el enlace (ya apagado) se fue con ella');
  });
});
await ok('la llave de servicio: solo lee enlaces y ediciones y cuenta visitas; nada mas (D4)', async () => {
  assert.equal((await como('servicio', 'select count(*)::int as n from public.taller_enlaces')).rows[0].n > 0, true);
  assert.ok((await como('servicio', 'select count(*)::int as n from public.taller_ediciones')).rows[0].n > 0);
  await aparte(async () => {
    await como('servicio', 'select public.taller_contar_vista($1)', [B.id]);
    assert.equal((await uno('select vistas from public.taller_enlaces where id = $1', [B.id])).vistas, 1, 'cuenta la visita');
  });
  await falla(() => como('servicio', 'update public.taller_enlaces set revocado = true where id = $1', [B.id]), /permission denied/);
  await falla(() => como('servicio', 'delete from public.taller_ediciones where id = $1', [ED1]), /permission denied/);
  await falla(() => como('servicio', `insert into public.taller_enlaces (obra_id, hash) values ($1, '\\x00'::bytea)`, [OBRA]), /permission denied/);
  await falla(() => como('servicio', 'update public.taller_ediciones set titulo = $2 where id = $1', [ED1, 'x']), /permission denied/);
});

/* ---- 4. Que edicion abre: la cuenta de la funcion `vista` v3 contra esta base, como la llave de servicio ---- */
/* Un cliente minimo de supabase-js para las consultas de nucleo.buscarLibro: select con la edicion incrustada, eq, order,
   limit y maybeSingle. Corre como service_role. Una columna que no existe es 42703, como en PostgREST. */
function clienteServicio() {
  return {
    from(tabla) {
      const q = { tabla, cols: '*', filtros: [], orden: [], tope: 0 };
      const api = {
        select(c) { q.cols = c; return api; },
        eq(k, v) { q.filtros.push([k, v, '=']); return api; },
        gt(k, v) { q.filtros.push([k, v, '>']); return api; },
        order(k, o = {}) { q.orden.push(`${k} ${o.ascending === false ? 'desc' : 'asc'}`); return api; },
        limit(n) { q.tope = n; return api; },
        async maybeSingle() {
          const incrustada = /taller_ediciones\(([^)]*)\)/.exec(q.cols);
          const propias = q.cols.replace(/,?\s*taller_ediciones\([^)]*\)/, '').split(',').map((s) => s.trim()).filter(Boolean);
          const p = q.filtros.map(([, v]) => v);
          const donde = q.filtros.map(([k, v, op], i) => `t.${k} ${op} $${i + 1}${comoBytea(v)}`).join(' and ');
          const sql = `select ${propias.map((c) => `t.${c}`).join(', ')}${incrustada ? `, (select to_jsonb(x) from (select ${incrustada[1]} from public.taller_ediciones d where d.id = t.edicion_id) x) as taller_ediciones` : ''}
                       from public.${tabla} t ${donde ? 'where ' + donde : ''} ${q.orden.length ? 'order by ' + q.orden.map((o) => 't.' + o).join(', ') : ''} ${q.tope ? 'limit ' + q.tope : ''}`;
          const r = await pedido('servicio', 'aal1', sql, p);
          if (r.error) return r;
          if (r.data.length > 1) return { data: null, error: { code: 'PGRST116' } };
          return { data: r.data[0] || null, error: null };
        }
      };
      return api;
    }
  };
}
const sbServicio = clienteServicio();
/* Cada pedido es su propia transaccion en PostgREST: un error no deja nada a medias. Aqui, dentro de una prueba abierta,
   cada pedido va en su savepoint (si falla, se vuelve a el; si no, se suelta). Los errores vuelven en { error }, como supabase-js. */
async function pedido(quien, aal, sql, p) {
  const sp = enTx ? `pedido${++nSp}` : '';
  if (sp) await db.exec(`savepoint ${sp}`);
  try {
    const data = (await como(quien, sql, p, { aal })).rows;
    if (sp) await db.exec(`release savepoint ${sp}`);
    return { data, error: null };
  } catch (e) {
    if (sp) await db.exec(`rollback to savepoint ${sp}`);
    return { data: null, error: { code: e.code || 'XX', message: e.message } };
  }
}
/* PostgREST recibe la huella como texto «\x…»; aqui el parametro va como texto y la base lo lee como bytea */
function comoBytea(v) { return typeof v === 'string' && /^\\x[0-9a-f]*$/.test(v) ? '::text::bytea' : ''; }
await ok('el enlace fijo abre la ULTIMA edicion subida; una subida nueva pasa sola; renovar puede seguir en la que se lee', async () => {
  let r = await buscarLibro(sbServicio, B.hash, {});
  assert.equal(r.edicion.id, ED1);
  assert.equal(r.enlace.id, B.id);
  const ED2 = await edicion(OBRA, '2026-12-04T10:00:00Z');
  r = await buscarLibro(sbServicio, B.hash, {});
  assert.equal(r.edicion.id, ED2, 'la nueva');
  /* quien ya leia la anterior puede renovar sus imagenes de esa misma (mientras exista y sea de este libro) */
  /* …durante la gracia (la nueva llego hace menos de 30 minutos); pasada, la ultima */
  const ahoraEn = (iso) => ({ edicion: ED1, ahora: Date.parse(iso) });
  assert.equal((await buscarLibro(sbServicio, B.hash, ahoraEn('2026-12-04T10:10:00Z'))).edicion.id, ED1, 'a los 10 minutos');
  assert.equal((await buscarLibro(sbServicio, B.hash, ahoraEn('2026-12-04T10:29:00Z'))).edicion.id, ED1, 'a los 29 minutos');
  assert.equal((await buscarLibro(sbServicio, B.hash, ahoraEn('2026-12-04T10:31:00Z'))).edicion.id, ED2, 'a los 31 minutos');
  assert.equal((await buscarLibro(sbServicio, B.hash, { edicion: ED1 })).edicion.id, ED2, 'hoy');
  const OTRA_OBRA = crypto.randomUUID();
  await db.query(`insert into public.taller_obras (id, titulo) values ($1, 'Otro')`, [OTRA_OBRA]);
  const AJENA = await edicion(OTRA_OBRA, '2026-12-04T11:00:00Z');
  assert.equal((await buscarLibro(sbServicio, B.hash, { edicion: AJENA })).edicion.id, ED2, 'una edicion de OTRO libro no se puede pedir');
  assert.equal((await buscarLibro(sbServicio, B.hash, { edicion: 'nada' })).edicion.id, ED2);
  /* el viejo (cambiado) ya no abre */
  assert.equal(await buscarLibro(sbServicio, A.hash, {}), null);
  /* quitar la ultima: el enlace muestra la anterior */
  await como(ADMIN, `delete from public.taller_ediciones where id = $1`, [ED2]);
  assert.equal((await buscarLibro(sbServicio, B.hash, {})).edicion.id, ED1);
  /* la funcion no puede leer secretos, pero si lo que necesita */
  assert.equal(vigente({ revocado: false, vence: null, obra_id: OBRA }), true);
  assert.equal(vigente({ revocado: false, vence: null, obra_id: null }), false, 'un enlace de edicion sin fecha no abre');
});
let VIEJO;
await ok('los enlaces de antes (de una edicion) abren igual, y la edicion con un enlace abierto no se borra', async () => {
  const t = crearToken(), h = await huella(t);
  VIEJO = (await como(ADMIN, `insert into public.taller_enlaces (edicion_id, hash, nombre, vence) values ($1, $2::text::bytea, 'Ana', now() + interval '30 days') returning id`, [ED1, h.bytea])).rows[0].id;
  const r = await buscarLibro(sbServicio, h.bytea, {});
  assert.equal(r.edicion.id, ED1);
  assert.equal(r.enlace.id, VIEJO);
  /* pedir otra edicion con un enlace de edicion: se ignora */
  assert.equal((await buscarLibro(sbServicio, h.bytea, { edicion: crypto.randomUUID() })).edicion.id, ED1);
  await falla(() => como(ADMIN, `delete from public.taller_ediciones where id = $1`, [ED1]), /enlaces abiertos/);
  /* apagado, ya se puede (y el enlace muerto se va con ella) */
  await aparte(async () => {
    await como(ADMIN, `update public.taller_enlaces set revocado = true where id = $1`, [VIEJO]);
    await como(ADMIN, `delete from public.taller_ediciones where id = $1`, [ED1]);
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlaces where id = $1`, [VIEJO])).n, 0);
  });
});
await ok('borrar el LIBRO entero se lleva todo: ediciones (aunque tengan enlaces abiertos), enlaces y secretos', async () => {
  await aparte(async () => {
    await como(ADMIN, `delete from public.taller_obras where id = $1`, [OBRA]);
    for (const t of ['taller_ediciones', 'taller_enlaces']) assert.equal((await uno(`select count(*)::int as n from public.${t} where obra_id = $1`, [OBRA])).n, 0, t);
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlaces where id = $1`, [VIEJO])).n, 0, 'el enlace de edicion se fue con su edicion');
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos`)).n, 0);
  });
});

/* ---- 5. Lo que llama el Taller: el repositorio de verdad, como el admin ---- */
/* Un cliente de supabase-js minimo que corre como una persona (con RLS): from/select/eq/order/limit/maybeSingle/update y rpc */
function clienteDe(quien, aal) {
  const correr = (sql, p) => pedido(quien, aal, sql, p);
  return {
    from(tabla) {
      const q = { cols: '*', filtros: [], orden: [], tope: 0, cambio: null };
      const api = {
        select(c) { if (q.cambio) q.vuelve = c; else q.cols = c; return api; },
        update(v) { q.cambio = v; return api; },
        eq(k, v) { q.filtros.push([k, v]); return api; },
        order(k, o = {}) { q.orden.push(`${k} ${o.ascending === false ? 'desc' : 'asc'}`); return api; },
        limit(n) { q.tope = n; return api; },
        async maybeSingle() { const r = await api.correr(); return r.error ? r : { data: r.data[0] || null, error: null }; },
        then(a, b) { return api.correr().then(a, b); },
        async correr() {
          const p = [];
          const donde = q.filtros.length ? ' where ' + q.filtros.map(([k, v]) => { p.push(v); return `${k} = $${p.length}${comoBytea(v)}`; }).join(' and ') : '';
          if (q.cambio) {
            const sets = Object.entries(q.cambio).map(([k, v]) => { p.push(v); return `${k} = $${p.length}`; });
            return correr(`update public.${tabla} set ${sets.join(', ')}${donde}${q.vuelve ? ' returning ' + q.vuelve : ''}`, p);
          }
          return correr(`select ${q.cols} from public.${tabla}${donde}${q.orden.length ? ' order by ' + q.orden.join(', ') : ''}${q.tope ? ' limit ' + q.tope : ''}`, p);
        }
      };
      return api;
    },
    async rpc(nombre, args) {
      const k = Object.keys(args);
      const r = await correr(`select public.${nombre}(${k.map((x, i) => `${x} => $${i + 1}${x === 'p_hash' ? '::text::bytea' : ''}`).join(', ')}) as r`, k.map((x) => args[x]));
      return r.error ? r : { data: r.data[0].r, error: null };
    }
  };
}
await ok('el Taller (RepositorioTallerSupabase): ver, crear, cambiar, leer el secreto y apagar; sin codigo no ve el secreto', async () => {
  await aparte(async () => {
    const repo = new RepositorioTallerSupabase(clienteDe(ADMIN, 'aal2'));
    let f = await repo.enlaceFijo(OBRA);
    assert.ok(f.ok && f.fila && f.fila.id === B.id, JSON.stringify(f));
    assert.equal(f.fila.obraId, OBRA);
    assert.ok(!('hash' in f.fila), 'la huella nunca vuelve');
    assert.equal(estadoDe(f.fila), 'activo');
    assert.deepEqual(await repo.secretoFijo(B.id), { ok: true, secreto: B.token });
    const token = crearToken(), h = await huella(token);
    const c = await repo.crearEnlaceFijo({ obraId: OBRA, hash: h.bytea, secreto: token, vence: venceDelFijo(0) });
    assert.ok(c.ok, JSON.stringify(c));
    assert.equal(c.vence, null);
    assert.equal((await repo.enlaceFijo(OBRA)).fila.id, c.id);
    assert.equal((await repo.secretoFijo(B.id)).error, 'noExiste', 'el cambiado ya no tiene secreto');
    assert.deepEqual(await repo.secretoFijo(c.id), { ok: true, secreto: token });
    /* un secreto que no es el de la huella: la base lo rechaza y no cambia nada */
    const otro = crearToken();
    const mala = await repo.crearEnlaceFijo({ obraId: OBRA, hash: h.bytea.replace(/.$/, (x) => (x === '0' ? '1' : '0')), secreto: otro, vence: null });
    assert.ok(mala.error, 'rechazado');
    assert.equal((await repo.enlaceFijo(OBRA)).fila.id, c.id, 'el de antes sigue');
    /* sin codigo: ni ve el secreto ni puede cambiar el enlace */
    const sinCodigo = new RepositorioTallerSupabase(clienteDe(ADMIN, 'aal1'));
    assert.equal((await sinCodigo.secretoFijo(c.id)).error, 'permiso');
    assert.equal((await sinCodigo.crearEnlaceFijo({ obraId: OBRA, hash: (await huella(otro)).bytea, secreto: otro, vence: null })).error, 'permiso');
    /* una edicion con enlace abierto: el error tiene nombre */
    const t2 = crearToken(), h2 = await huella(t2);
    await como(ADMIN, `insert into public.taller_enlaces (edicion_id, hash, vence) values ($1, $2::text::bytea, now() + interval '7 days')`, [ED1, h2.bytea]);
    await falla(() => como(ADMIN, `delete from public.taller_ediciones where id = $1`, [ED1]), (e) => e.code === 'TA022');
    /* apagar */
    assert.ok((await repo.apagarEnlace(c.id)).ok);
    assert.equal((await repo.enlaceFijo(OBRA)).fila, null);
    assert.equal((await repo.secretoFijo(c.id)).error, 'noExiste');
  });
});
await ok('el repositorio en memoria (la demo) sigue las mismas reglas que la base', async () => {
  const m = new RepositorioTallerMemoria();
  const o = await m.crearObra({ titulo: 'Libro', idioma: 'es', pagina: {}, fuentes: [] });
  const e = await m.crearEdicion({ obraId: o.id, titulo: 'Libro', paginas: 1, ratio: 0.7, hojas: [{ text: '' }] });
  assert.deepEqual(await m.enlaceFijo(o.id), { ok: true, fila: null });
  const t1 = crearToken(), h1 = await huella(t1);
  assert.equal((await m.crearEnlaceFijo({ obraId: o.id, hash: h1.bytea, secreto: crearToken(), vence: null })).error, 'lleno', 'secreto ajeno');
  const a = await m.crearEnlaceFijo({ obraId: o.id, hash: h1.bytea, secreto: t1, vence: null });
  assert.ok(a.ok && a.vence === null);
  assert.deepEqual(await m.secretoFijo(a.id), { ok: true, secreto: t1 });
  const t2 = crearToken(), h2 = await huella(t2);
  const b = await m.crearEnlaceFijo({ obraId: o.id, hash: h2.bytea, secreto: t2, vence: venceDelFijo(400) });
  assert.equal(b.vence, null, '400 no es una duracion: «hasta que lo quites»');
  assert.equal((await m.secretoFijo(a.id)).error, 'noExiste');
  assert.equal((await m.enlaceFijo(o.id)).fila.id, b.id);
  assert.equal(m.enlacesM.get(a.id).revocado, true);
  /* los enlaces de edicion no incluyen el fijo */
  assert.deepEqual((await m.enlaces(e.id)).filas, []);
  const l = await m.crearEnlace({ edicionId: e.id, hash: (await huella(crearToken())).bytea, vence: new Date(Date.now() + 864e5).toISOString() });
  assert.equal((await m.borrarEdicion(e.id)).error, 'enlaceAbierto');
  await m.apagarEnlace(l.id);
  assert.ok((await m.borrarEdicion(e.id)).ok);
  assert.ok((await m.apagarEnlace(b.id)).ok);
  assert.equal((await m.secretoFijo(b.id)).error, 'noExiste');
  assert.deepEqual(DURA_FIJO, [0, 7, 30, 90]);
  assert.equal(venceDelFijo(0), null);
  assert.ok(Date.parse(venceDelFijo(7, 0)) === 7 * 864e5);
});

/* ---- 5b. La ventana «Compartir» del Taller (Publicar.js), con un DOM de mentira y el repositorio en memoria ---- */
class El {
  constructor(tag = 'div') {
    Object.assign(this, { tagName: tag.toUpperCase(), textContent: '', value: '', hidden: false, disabled: false, checked: false, open: false, title: '', className: '',
      dataset: {}, children: [], escuchas: {}, hijos: new Map(), atributos: {}, files: null, style: {} });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  querySelector(s) { if (!this.hijos.has(s)) this.hijos.set(s, new El(/select|abrir\]|dias\]|tema\]/.test(s) ? 'select' : 'div')); return this.hijos.get(s); }
  querySelectorAll(s) { return (this.listas && this.listas[s]) || []; }
  addEventListener(t, f) { (this.escuchas[t] = this.escuchas[t] || []).push(f); }
  removeEventListener() {}
  dispatch(t, e = {}) { for (const f of this.escuchas[t] || []) f({ preventDefault() {}, target: this, ...e }); }
  click() { if (!this.disabled) this.dispatch('click'); }
  append(...h) { this.children.push(...h); }
  after() {}
  before() {}
  remove() {}
  replaceChildren(...h) { this.children = h; }
  focus() { this.enfocado = true; }
  blur() { this.dispatch('blur'); }
  select() {}
  setAttribute(k, v) { this.atributos[k] = String(v); }
  removeAttribute(k) { delete this.atributos[k]; }
  getAttribute(k) { return this.atributos[k] ?? null; }
  toggleAttribute(k, si) { if (si) this.atributos[k] = ''; else delete this.atributos[k]; }
  closest() { return null; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch('close'); }
}
await ok('la ventana «Compartir»: crear, ver el enlace otro dia, cambiarlo en dos pasos, apagarlo; el secreto solo en memoria', async () => {
  const guardado = { document: globalThis.document, window: globalThis.window, localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage };
  globalThis.document = { createElement: (t) => new El(t) };
  globalThis.window = { location: { origin: 'https://juanjolopezramirez.com' } };
  /* si algo intentara guardar el secreto en el navegador, la prueba se cae */
  for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, k, { configurable: true, get() { throw new Error(k + ' no se usa'); } });
  let calma = async () => {};
  try {
    const { Publicar } = await import('../src/scripts/portal/panel/dev/taller/Publicar.js');
    const { PORTAL_TEXTOS } = await import('../src/data/portal/textos.js');
    const tx = PORTAL_TEXTOS.es.panel.taller;
    const repo = new RepositorioTallerMemoria();
    const o = await repo.crearObra({ titulo: 'Jesús es la razón', idioma: 'es', pagina: {}, fuentes: [] });
    const hojas = [{ text: '' }, { text: '', folio: 1, cap: 'Día 1', ancla: 'cap-1' }, { text: '', folio: 2, cap: 'Día 2', ancla: 'cap-2' }];
    const e = await repo.crearEdicion({ obraId: o.id, titulo: 'Jesús es la razón', idioma: 'es', paginas: 3, ratio: 0.7, hojas });
    const dlg = new El('dialog');
    const p = new Publicar(dlg, { tx, be: () => ({ taller: repo, contenido: { repositorio: () => ({ listar: async () => ({ ok: true, entradas: [] }) }) } }), contexto: async () => ({ hojasMesa: [], actual: 1 }), obraId: () => o.id, textoDe: (c) => 'error:' + c, fecha: (d) => String(d).slice(0, 10), lang: 'es' });
    const $ = (s) => dlg.querySelector(s);
    /* calma: espera A QUE LA VENTANA TERMINE (ni «ocupado» ni lista con aria-busy), no un numero fijo de turnos: la base en memoria
       y el crypto no tardan siempre lo mismo. `hasta` (opcional) cambia esa espera por otra condicion; tope de 3 s, y si se
       acaba el tiempo las aserciones de despues fallan con su mensaje de siempre. */
    const turnos = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
    const reposo = () => !p.ocupado && $('[data-cp-lista]').getAttribute('aria-busy') === null;
    calma = async (hasta = reposo) => {
      const limite = Date.now() + 3000;
      await turnos(2);
      while (!hasta() && Date.now() < limite) await turnos(1);
      await turnos(60);
    };
    const secretoDeLaDireccion = () => (/#k=([A-Za-z0-9_-]{43})/.exec($('[data-cp-direccion]').value) || [])[1];
    /* la duracion: «Hasta que lo quites» primero y elegida */
    assert.deepEqual($('[data-cp-dias]').children.map((x) => x.textContent), ['Hasta que lo quites', '7 días', '30 días', '90 días']);
    assert.equal($('[data-cp-dias]').children.find((x) => x.selected).value, '0');
    await p.abrir();
    await calma();
    assert.equal($('[data-cp-fijo]').textContent, tx.cpFijoNinguno);
    assert.equal($('[data-cp-crear]').textContent, tx.cpCrearFijo);
    assert.equal($('[data-cp-fijo-quitar]').hidden, true);
    assert.equal($('[data-cp-nuevo]').hidden, true);
    /* crear: un clic, sin confirmar (no hay otro que apagar) */
    $('[data-cp-dias]').value = '0';
    $('[data-cp-crear]').click();
    await calma();
    const k1 = secretoDeLaDireccion();
    assert.ok(k1, 'la direccion: ' + $('[data-cp-direccion]').value);
    assert.match($('[data-cp-direccion]').value, /^https:\/\/juanjolopezramirez\.com\/es\/vista\/#k=/);
    assert.equal($('[data-cp-nuevo]').hidden, false);
    assert.equal($('[data-cp-estado]').textContent, tx.cpFijoCreado);
    assert.match($('[data-cp-fijo]').textContent, /^Abre hasta que lo quites · 0 visitas/);
    assert.equal($('[data-cp-crear]').textContent, tx.cpCambiarFijo);
    assert.equal($('[data-cp-fijo-quitar]').hidden, false);
    const f1 = (await repo.enlaceFijo(o.id)).fila;
    assert.equal(f1.vence, null);
    assert.equal((await repo.secretoFijo(f1.id)).secreto, k1, 'el secreto de la direccion es el guardado');
    /* «Abrir en…»: los dias de la edicion subida, y la direccion los lleva */
    const abrir = $('[data-cp-abrir]');
    assert.ok(abrir.children.some((g) => g.label === tx.cpCapitulos), 'el grupo de capitulos o dias');
    const dia2 = p.opciones.find((x) => x.texto === 'Día 2');
    abrir.value = dia2.valor;
    abrir.dispatch('change');
    assert.match($('[data-cp-direccion]').value, /#k=[A-Za-z0-9_-]{43}&p=2$/);
    /* sin hoja de compartir del aparato: el menu de repuesto lleva la direccion con el secreto en sus enlaces… */
    const ligas = [new El('a'), new El('a')];
    ligas[0].dataset.cpOp = 'whatsapp'; ligas[1].dataset.cpOp = 'correo';
    $('[data-cp-menu]').listas = { 'a[data-cp-op]': ligas };
    $('[data-cp-compartir]').click();
    assert.ok(ligas.every((a) => a.href && a.href.includes(encodeURIComponent(k1)) || a.href.includes(k1)), 'el menu lleva el enlace');
    /* la ventana se cierra: el secreto se olvida (direccion vacia, nada en la instancia, y el menu ya no lo lleva) */
    dlg.close();
    assert.ok(ligas.every((a) => a.href === '#'), 'el menu suelta la direccion');
    assert.equal($('[data-cp-direccion]').value, '');
    assert.equal(p.secreto, '');
    assert.ok(!JSON.stringify(Object.values(p).filter((v) => typeof v === 'string')).includes(k1));
    /* OTRO DIA: al abrir la ventana se pide el secreto y el enlace se puede copiar y compartir otra vez */
    await p.abrir();
    await calma();
    assert.equal(secretoDeLaDireccion(), k1, 'el mismo enlace, cualquier dia');
    /* «Cambiar el enlace»: el primer clic pide confirmar; si se va el foco, se desarma */
    $('[data-cp-crear]').click();
    assert.equal($('[data-cp-crear]').textContent, tx.cpCambiarSeguro);
    $('[data-cp-crear]').blur();
    assert.equal($('[data-cp-crear]').textContent, tx.cpCambiarFijo);
    $('[data-cp-crear]').click();
    $('[data-cp-crear]').click();
    await calma();
    const k2 = secretoDeLaDireccion();
    assert.ok(k2 && k2 !== k1, 'otro secreto');
    assert.equal($('[data-cp-estado]').textContent, tx.cpFijoCambiado);
    assert.equal(repo.enlacesM.get(f1.id).revocado, true, 'el viejo deja de abrir en el acto');
    assert.equal((await repo.secretoFijo(f1.id)).error, 'noExiste');
    /* la edicion nueva es «la que abre el enlace»; quitarla avisa que el enlace no abrira hasta otra subida (es la unica) */
    const cab = dlg.querySelector('[data-cp-lista]').children[0].children[0];
    assert.match(cab.children[0].textContent, new RegExp(tx.cpLaDelEnlace));
    cab.children[2].click();
    assert.equal(cab.children[2].textContent, tx.cpQuitarUnicaFijo);
    cab.children[2].blur();
    /* al terminar una subida con el enlace abierto: «Quien tenga el enlace verá esta versión» */
    assert.equal(p.avisoDeSubida(), tx.cpListoFijo);
    /* mientras se cambia el enlace: Cambiar, Apagar y Subir quedan apagados; lo que no se apaga (otra llamada, «Quitar» de
       una edicion) dice «Espera un momento…» y no hace nada; al final, un solo enlace nuevo */
    const antes = repo.enlacesM.size;
    $('[data-cp-crear]').click();
    $('[data-cp-crear]').click();          // confirma: empieza a cambiar
    assert.deepEqual([$('[data-cp-crear]').disabled, $('[data-cp-fijo-quitar]').disabled, $('[data-cp-subir]').disabled], [true, true, true]);
    await p.nuevoEnlace();                 // un segundo toque que llegara igual
    assert.equal($('[data-cp-estado]').textContent, tx.cpEspera);
    await p.quitarEdicion({ id: e.id, paginas: 3 }, o.id);
    assert.equal($('[data-cp-estado]').textContent, tx.cpEspera);
    assert.equal(repo.edicionesM.has(e.id), true, 'no se quito nada mientras tanto');
    await calma();
    assert.equal(repo.enlacesM.size, antes + 1, 'un solo enlace nuevo');
    assert.deepEqual([$('[data-cp-crear]').disabled, $('[data-cp-fijo-quitar]').disabled, $('[data-cp-subir]').disabled], [false, false, false]);
    /* «Apagar» en dos pasos */
    $('[data-cp-fijo-quitar]').click();
    assert.equal($('[data-cp-fijo-quitar]').textContent, tx.cpApagarSeguro);
    $('[data-cp-fijo-quitar]').click();
    await calma();
    assert.equal($('[data-cp-estado]').textContent, tx.cpYaApagado);
    assert.equal($('[data-cp-fijo]').textContent, tx.cpFijoNinguno);
    assert.equal($('[data-cp-nuevo]').hidden, true);
    assert.equal($('[data-cp-direccion]').value, '');
    assert.equal((await repo.enlaceFijo(o.id)).fila, null);
    assert.equal(p.avisoDeSubida(), tx.cpListo, 'sin enlace fijo, el aviso de siempre');

    /* --- los caminos que fallan (C1, C3, C4) --- */
    /* no se pudo leer si hay enlace fijo: «Crear» queda apagado con su aviso, hasta que se pueda leer */
    const leerFijo = repo.enlaceFijo.bind(repo);
    repo.enlaceFijo = async () => ({ error: 'red' });
    await p.pintar();
    assert.equal($('[data-cp-crear]').disabled, true, 'no se ofrece crear (podria apagar uno que si existe)');
    assert.equal($('[data-cp-fijo]').textContent, tx.cpFijoNoReviso);
    assert.equal($('[data-cp-fijo-quitar]').hidden, true);
    $('[data-cp-crear]').disabled = false;           // aunque llegara un toque…
    const n0 = repo.enlacesM.size;
    await p.nuevoEnlace();
    assert.equal(repo.enlacesM.size, n0, '…no crea nada');
    repo.enlaceFijo = leerFijo;
    await p.pintar();
    assert.equal($('[data-cp-crear]').disabled, false, 'leido de nuevo: se puede crear');
    assert.equal($('[data-cp-fijo]').textContent, tx.cpFijoNinguno);
    /* crear uno nuevo, y que el secreto no se pueda traer: sin red, «Intenta otra vez»; si no esta, «Cámbialo» */
    $('[data-cp-crear]').click();
    await calma();
    const k3 = secretoDeLaDireccion();
    assert.ok(k3);
    dlg.close();
    const leerSecreto = repo.secretoFijo.bind(repo);
    repo.secretoFijo = async () => ({ error: 'red' });
    await p.abrir();
    await calma();
    assert.match($('[data-cp-fijo]').textContent, new RegExp(tx.cpFijoSinRed + '$'));
    assert.equal($('[data-cp-nuevo]').hidden, true);
    repo.secretoFijo = async () => ({ error: 'noExiste' });
    await p.pintar();
    assert.match($('[data-cp-fijo]').textContent, new RegExp(tx.cpFijoSinSecreto + '$'));
    /* el secreto en memoria es de OTRO enlace (se cambio en otra pestaña): se pide otra vez, nunca se muestra el viejo */
    repo.secretoFijo = leerSecreto;
    await p.pintar();
    assert.equal(secretoDeLaDireccion(), k3);
    const t4 = crearToken(), h4 = await huella(t4);
    const otraPestana = await repo.crearEnlaceFijo({ obraId: o.id, hash: h4.bytea, secreto: t4, vence: null });
    let pedidos = 0;
    repo.secretoFijo = async (id) => { pedidos++; return leerSecreto(id); };
    await p.pintar();
    assert.equal(pedidos, 1, 'se pidio el del enlace nuevo');
    assert.equal(secretoDeLaDireccion(), t4);
    assert.equal(p.secretoDe, otraPestana.id);
    repo.secretoFijo = leerSecreto;
    /* dos pintar() a la vez: el viejo, que llega tarde, no pisa al nuevo */
    let soltar;
    repo.enlaceFijo = async (id) => { await new Promise((r) => { soltar = r; }); return { ok: true, fila: null }; };
    const viejoPintar = p.pintar();
    await calma(() => soltar);             // el pintar() viejo ya esta esperando (no se calma hasta soltarlo)
    repo.enlaceFijo = leerFijo;
    await p.pintar();
    soltar();
    await viejoPintar;
    assert.equal(secretoDeLaDireccion(), t4, 'el pintar() viejo (que decia «sin enlace») no borro lo nuevo');

    /* una edicion con un enlace de antes ABIERTO: «Quitar» (ya confirmado) los apaga y la quita en un paso (C2) */
    const viejo = await repo.crearEnlace({ edicionId: e.id, hash: (await huella(crearToken())).bytea, vence: new Date(Date.now() + 864e5).toISOString() });
    repo.borrarArchivos = async () => ({ ok: true, faltan: 0 });
    let unPaso = 0;
    const quitar = repo.quitarEdicion.bind(repo);
    repo.quitarEdicion = async (id) => { unPaso++; return quitar(id); };
    await p.quitarEdicion({ id: e.id, paginas: 3 }, o.id);
    assert.equal(unPaso, 1);
    assert.equal(repo.edicionesM.has(e.id), false);
    assert.equal(repo.enlacesM.has(viejo.id), false);
    /* sin ediciones y con el enlace abierto: lo dice */
    await p.pintar();
    assert.match($('[data-cp-fijo]').textContent, new RegExp(tx.cpFijoSinEdicion));
    assert.equal($('[data-cp-nuevo]').hidden, true);
  } finally {
    await calma();                         // que no quede trabajo a medias cuando se devuelven el document y el window
    for (const [k, v] of Object.entries(guardado)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
  }
});

/* ---- 6. 990, 922 y el orden de los archivos ---- */
const t990 = leer('supabase/990_comprobar_rls.sql');
const consultas = (de, a) => t990.slice(t990.indexOf(de), t990.indexOf(a)).replace(/\r\n/g, '\n').split('\n').filter((l) => !l.startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);
await ok('990: las consultas 43–49 dicen lo que prometen (y estan antes de la 36 y la 35, que otras pruebas leen tal cual)', async () => {
  assert.ok(t990.indexOf('-- 43.') < t990.indexOf('-- 36.') && t990.indexOf('-- 49.') < t990.indexOf('-- 36.'));
  const q = consultas('-- 43.', '-- (Las de 018');
  assert.equal(q.length, 8);
  assert.deepEqual(Object.values((await db.query(q[0])).rows[0]), Array(5).fill(true), '43');
  assert.deepEqual(Object.values((await db.query(q[1])).rows[0]).map((v) => (typeof v === 'bigint' ? Number(v) : v)), [true, false, false, false, 1, true], '44');
  assert.deepEqual((await db.query(q[2])).rows.map((r) => [r.proname, r.security_definer, r.con_search_path, r.anon_ejecuta, r.authenticated_ejecuta]), [
    ['taller_edicion_protegida', false, true, false, false],
    ['taller_enlace_fijo', false, true, false, true],
    ['taller_enlace_olvidar_secreto', true, true, false, false],
    ['taller_quitar_edicion', false, true, false, true],
    ['taller_secreto_fijo', false, true, false, true],
    ['taller_secreto_nuevo', false, true, false, false]
  ], '45');
  assert.deepEqual((await db.query(q[3])).rows.map((r) => r.tgenabled), ['O', 'O', 'O'], '46');
  assert.deepEqual(Object.values((await db.query(q[4])).rows[0]), [true, true], '47');
  assert.deepEqual(Object.values((await db.query(q[5])).rows[0]), [true, true, false, false], '48');
  const r49 = (await db.query(q[6])).rows[0];
  assert.equal(Number(r49.secretos_sobrantes), 0, '49');
  assert.equal(Number(r49.secretos_de_fijos_vencidos), 0, '49: vencidos');
  /* la 44 tiene dientes: un permiso de UNA columna para anon sale (has_any_column_privilege) */
  await aparte(async () => {
    await db.exec('grant select (enlace_id) on public.taller_enlace_secretos to anon');
    assert.equal((await db.query(q[1])).rows[0].anon_lee, true, '44 ve un permiso de columna');
  });
  /* y la 49 cuenta el secreto de un fijo vencido */
  await aparte(async () => {
    await db.exec(`alter table public.taller_enlaces disable trigger taller_enlaces_nuevo`);
    await db.query(`update public.taller_enlaces set creado = now() - interval '10 days', vence = now() - interval '1 day' where id = $1`, [B.id]);
    assert.equal(Number((await db.query(q[6])).rows[0].secretos_de_fijos_vencidos), 1, '49 vencidos');
  });
  /* y la 43 ve la regla de `vence` de antes (sin «vence is not null») */
  await aparte(async () => {
    await db.exec(`alter table public.taller_enlaces drop constraint taller_enlaces_vence_check;
      alter table public.taller_enlaces add constraint taller_enlaces_vence_check check ((vence is null and obra_id is not null) or (vence > creado and vence <= creado + interval '90 days'))`);
    assert.equal((await db.query(q[0])).rows[0].sin_vence_solo_el_fijo, false, '43 ve la regla floja');
  });
  const vivos = (await db.query(q[7])).rows[0];
  assert.equal(Number(vivos.enlaces_fijos_vivos), Number(vivos.libros_con_enlace_fijo), '49: uno por libro');
  /* la 24 y la 25 siguen diciendo lo de siempre: el admin solo cambia «revocado»; obra_id tampoco */
  const q25 = consultas('-- 25.', '-- 26.');
  const filas = (await db.query(q25[0])).rows.filter((r) => r.el_admin_puede_cambiarla).map((r) => `${r.tabla}·${r.columna}`);
  assert.deepEqual(filas.sort(), ['public.taller_ediciones·ficha', 'public.taller_enlaces·revocado']);
  /* y las de toda la base: nada nuevo para anon, ningun security definer sin search_path, toda tabla con RLS tiene dueño */
  const q42 = consultas('-- 42.', '-- 35.');
  assert.deepEqual((await db.query(q42[0])).rows, [], '42');
  const q4 = consultas('-- 4.', '-- 5.');
  assert.ok(!(await db.query(q4[0])).rows.some((r) => /taller_enlace|taller_secreto|taller_edicion/.test(JSON.stringify(r))), '4: nada de 022 para anon');
  const q5 = consultas('-- 5.', '-- 6.');
  assert.deepEqual((await db.query(q5[0])).rows, [], '5');
});
await ok('pegar 013 despues de 022 lo detecta la 47 (y pegar 022 otra vez lo arregla); el enlace fijo sigue en su sitio', async () => {
  const q = consultas('-- 43.', '-- (Las de 018');
  await db.exec(leer('supabase/013_publicar.sql'));
  assert.deepEqual(Object.values((await db.query(q[4])).rows[0]), [false, false]);
  await db.exec(leer('supabase/022_enlace_fijo.sql'));
  assert.deepEqual(Object.values((await db.query(q[4])).rows[0]), [true, true]);
  assert.equal((await uno(`select secreto from public.taller_enlace_secretos where enlace_id = $1`, [B.id])).secreto, B.token, '013 no borra secretos');
  /* 013 vuelve a dar sus permisos (revoke all + grant): el secreto sigue cerrado */
  assert.equal((await como(ADMIN, 'select secreto from public.taller_enlace_secretos', [], { aal: 'aal1' })).rows.length, 0);
});
await ok('922 viene APAGADO (no cambia nada); encendido, la tabla vuelve a la de 013 y los enlaces de edicion siguen', async () => {
  const sql922 = leer('supabase/922_deshacer_enlace_fijo.sql');
  await assert.rejects(db.exec(sql922), /apagado/);
  assert.ok(await uno(`select to_regclass('public.taller_enlace_secretos') as t`));
  await aparte(async () => {
    await db.exec(sql922.replace("confirmo constant text := 'NO';", "confirmo constant text := 'SI';"));
    assert.equal((await uno(`select to_regclass('public.taller_enlace_secretos') as t`)).t, null);
    assert.equal((await uno(`select count(*)::int as n from information_schema.columns where table_name = 'taller_enlaces' and column_name = 'obra_id'`)).n, 0);
    assert.equal((await uno(`select count(*)::int as n from public.taller_enlaces where id = $1`, [VIEJO])).n, 1, 'el enlace de edicion sigue');
    const q = consultas('-- 43.', '-- (Las de 018');
    assert.deepEqual(Object.values((await db.query(q[0])).rows[0]), Array(5).fill(false), '43 tras 922');
    const t = crearToken(), h = await huella(t);
    await falla(() => db.query(`insert into public.taller_enlaces (edicion_id, hash) values ($1, $2::text::bytea)`, [ED1, h.bytea]), /vence es obligatorio/);
    await falla(() => db.query(`insert into public.taller_enlaces (hash, vence) values ($1::text::bytea, now() + interval '1 day')`, [h.bytea]), /edicion_id/);
    /* la funcion v3 sin 022 pregunta como la v2 y el enlace de edicion abre */
    const { data } = await db.query('select hash from public.taller_enlaces where id = $1', [VIEJO]).then((r) => ({ data: r.rows[0] }));
    const hex = '\\x' + Buffer.from(data.hash).toString('hex');
    const r = await buscarLibro(sbServicio, hex, {});
    assert.ok(r && r.enlace.id === VIEJO && r.edicion.titulo, 'v3 sin 022: ' + JSON.stringify(r));
    /* y se puede volver a pegar 022 encima */
    await db.exec(sinTransaccion(leer('supabase/022_enlace_fijo.sql')));
    assert.deepEqual(Object.values((await db.query(q[0])).rows[0]), Array(5).fill(true));
  });
  assert.equal((await uno(`select count(*)::int as n from public.taller_enlace_secretos`)).n, 1, 'todo volvio');
});
/* Los caracteres que no se ven, armados con sus numeros (el archivo no lleva ninguno) */
const INVISIBLES = new RegExp('[' + [[0, 8], [11, 12], [14, 31], [127, 127], [0x200B, 0x200F], [0x202A, 0x202E], [0x2066, 0x2069], [0xFEFF, 0xFEFF]].map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b)).join('') + ']');
await ok('los archivos: sin invisibles ni escapes de cuatro cifras; todo «security definer» con search_path; nada para anon', async () => {
  for (const f of ['supabase/022_enlace_fijo.sql', 'supabase/922_deshacer_enlace_fijo.sql', 'supabase/functions/vista/nucleo.js', 'supabase/functions/vista/index.ts']) {
    const t = leer(f);
    assert.ok(!INVISIBLES.test(t.replace(/\r/g, '')), f + ': un caracter invisible');
    assert.ok(!/\\u[0-9a-fA-F]{4}/.test(t), f + ': un escape \\u de cuatro cifras');
  }
  for (const f of ['supabase/022_enlace_fijo.sql', 'supabase/922_deshacer_enlace_fijo.sql']) {
    const vivo = leer(f).replace(/^\s*--.*$/gm, '');
    assert.ok(!/\bto\s+anon\b/i.test(vivo) && !/grant[^;]*\banon\b/i.test(vivo), f + ': algo para anon');
    const fns = vivo.split(/create or replace function/i).slice(1);
    for (const fn of fns) assert.match(fn.split(/\$\$;/)[0], /set search_path = ''/, f);
  }
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
