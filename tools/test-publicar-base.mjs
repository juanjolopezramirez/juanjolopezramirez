/* PUBLICAR Y GUARDAR BORRADORES CONTRA LA BASE DE VERDAD. Las pruebas de contenido usan RepositorioMemoria, que nunca
   pregunta nada a Postgres: asi se colo (2026-12) un `select('id,clase')` sobre `biblioteca` y `etapas`, que no tienen
   `clase`. La base contesto 400 «column biblioteca.clase does not exist» y «Publicar en Recursos», los borradores de
   Libros y los de Sobre el camino fallaban con el aviso generico.

   Esta prueba corre RepositorioSupabase (y la pregunta de Recursos en el repositorio del Taller) de verdad contra los
   SQL de verdad (007, 008, 012, 013, 014, 016) en un Postgres de prueba que vive en memoria (PGlite). Un cliente minimo
   traduce las llamadas de supabase-js a SQL con su misma conducta: los errores vuelven en { error }, no se lanzan.
   Una columna que no existe es 42703, como en PostgREST.
     node tools/test-publicar-base.mjs

   ALCANCE: prueba que las COLUMNAS y las tablas que el panel pide existen y que las reglas de forma (CHECK, unicos) lo dejan
   pasar. NO prueba permisos: aqui `es_admin()` es de mentira, quien consulta es superusuario y no hay RLS ni grants. Un
   permiso roto lo ve el 990_comprobar_rls.sql, no esto. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { RepositorioSupabase, claveDeErrorBase } from '../src/scripts/contenido/Repositorio.js';
import { RepositorioTallerSupabase } from '../src/scripts/contenido/taller/Repositorio.js';
import { Obra } from '../src/scripts/contenido/taller/Obra.js';
import { ConfigPagina } from '../src/scripts/contenido/taller/ConfigPagina.js';
import { Libro } from '../src/scripts/contenido/Libro.js';
import { Trabajo, Proyecto } from '../src/scripts/contenido/Casa.js';
import { Etapa } from '../src/scripts/contenido/Etapa.js';
import { Autoguardado } from '../src/scripts/portal/panel/dev/taller/Autoguardado.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => readFileSync(join(raiz, 'supabase', f), 'utf8');

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as 'select string_to_array(name, ''/'')';
  create function storage.filename(name text) returns text language sql immutable as 'select (string_to_array(name, ''/''))[array_length(string_to_array(name, ''/''), 1)]';
  create table public.interruptor (admin boolean);
  insert into public.interruptor values (true);
  grant select on public.interruptor to anon, authenticated;
  create function public.es_admin() returns boolean language sql stable as 'select admin from public.interruptor';
  create function public.tocar_editado() returns trigger language plpgsql as 'begin new.editado := now(); return new; end';
`);
/* El orden del repositorio: 007 y 008 (contenido y borradores), 012 a 014 (taller) y 016 (la ficha). Dos veces: se pueden volver a pegar */
for (const f of ['007_desarrollo.sql', '008_borradores.sql', '012_taller.sql', '013_publicar.sql', '014_recursos.sql', '016_ficha.sql']) {
  const sql = leer(f);
  await db.exec(sql);
  await db.exec(sql);
}

/* Los tipos de cada columna: jsonb se manda como texto JSON; el resto, tal cual */
const tipos = new Map();
for (const c of (await db.query(`select table_name t, column_name c, data_type d from information_schema.columns where table_schema = 'public'`)).rows) {
  tipos.set(`${c.t}.${c.c}`, c.d);
}
const ident = (x) => `"${String(x).replace(/"/g, '')}"`;

/* PostgREST pide columnas con nombre: «id,clase». Una que no existe es 42703 (y 400 en HTTP) */
class Consulta {
  constructor(tabla) { Object.assign(this, { tabla, accion: 'select', columnas: '*', filtros: [], orden: [], tope: 0, una: '', valores: null, vuelve: '', conflicto: '' }); }
  select(c = '*') { if (this.accion === 'select') this.columnas = c; else this.vuelve = c; return this; }
  insert(v) { this.accion = 'insert'; this.valores = v; return this; }
  upsert(v, o = {}) { this.accion = 'upsert'; this.valores = v; this.conflicto = o.onConflict || ''; return this; }
  update(v) { this.accion = 'update'; this.valores = v; return this; }
  delete() { this.accion = 'delete'; return this; }
  eq(k, v) { this.filtros.push([k, v]); return this; }
  order(k, o = {}) { this.orden.push(`${ident(k)} ${o.ascending === false ? 'desc' : 'asc'}`); return this; }
  limit(n) { this.tope = n; return this; }
  single() { this.una = 'una'; return this; }
  maybeSingle() { this.una = 'quiza'; return this; }
  then(ok, mal) { return this.correr().then(ok, mal); }
  valor(k) {
    const v = this.valores[k];
    return tipos.get(`${this.tabla}.${k}`) === 'jsonb' && v !== null && v !== undefined ? JSON.stringify(v) : v;
  }
  async correr() {
    const p = [];
    const donde = () => (this.filtros.length ? ' where ' + this.filtros.map(([k, v]) => { p.push(v); return `${ident(k)} = $${p.length}`; }).join(' and ') : '');
    const t = `public.${ident(this.tabla)}`;
    const cols = (c) => c.split(',').map((x) => ident(x.trim())).join(',');
    const vuelta = this.vuelve ? ` returning ${cols(this.vuelve)}` : '';
    let q;
    if (this.accion === 'select') q = `select ${this.columnas === '*' ? '*' : cols(this.columnas)} from ${t}${donde()}${this.orden.length ? ` order by ${this.orden.join(',')}` : ''}${this.tope ? ` limit ${this.tope}` : ''}`;
    if (this.accion === 'insert' || this.accion === 'upsert') {
      const k = Object.keys(this.valores);
      q = `insert into ${t} (${k.map(ident).join(',')}) values (${k.map((x) => { p.push(this.valor(x)); return `$${p.length}`; }).join(',')})`;
      if (this.accion === 'upsert') {
        const c = (this.conflicto || 'id').split(',').map((x) => x.trim());
        const resto = k.filter((x) => !c.includes(x));
        q += ` on conflict (${c.map(ident).join(',')}) ${resto.length ? `do update set ${resto.map((x) => `${ident(x)} = excluded.${ident(x)}`).join(',')}` : 'do nothing'}`;
      }
      q += vuelta;
    }
    if (this.accion === 'update') { const k = Object.keys(this.valores); q = `update ${t} set ${k.map((x) => { p.push(this.valor(x)); return `${ident(x)} = $${p.length}`; }).join(',')}${donde()}${vuelta}`; }
    if (this.accion === 'delete') q = `delete from ${t}${donde()}${vuelta}`;
    try {
      const r = await db.query(q, p);
      let data = r.rows;
      if (this.una) { if (data.length > 1 || (this.una === 'una' && !data.length)) return { data: null, error: { code: 'PGRST116' } }; data = data[0] || null; }
      return { data, error: null };
    } catch (e) { if (process.env.DEBUG_SQL) console.log("SQL:", e.message); return { data: null, error: { code: e.code || "XX", message: e.message } }; }
  }
}
const sb = { from: (t) => new Consulta(t) };

let bien = 0, mal = 0;
async function ok(nombre, fn) {
  try { await fn(); bien++; console.log('  ok  ' + nombre); } catch (e) { mal++; console.log(' MAL  ' + nombre + '\n      ' + String(e.message).split('\n')[0]); }
}

const libroBueno = (id = 'libertad') => ({
  id, seccion: 'contrabando', tipo: 'tapa-dura', idiomaOriginal: 'es',
  titulo: { es: 'Libertad' }, subtitulo: {}, pdf: { es: `libros/${id}/es.pdf` }, lomo: {}, etiquetas: ['fe']
});
const casaBuena = (id = 'nueva-casa') => ({
  id, name: 'Nueva Casa', idiomaOriginal: 'es', role: { es: 'Una casa' }, blurb: { es: 'Lo que hace.' }, tags: ['comunidad'],
  logo: { src: `casas/${id}/logo.png`, w: 400, h: 200, scale: 1 }, works: []
});
const etapaBuena = (id = 'nueva-etapa') => ({ id, cuando: '2026', idiomaOriginal: 'es', titulo: { es: 'Algo' }, texto: { es: 'Paso algo.' } });

console.log('la base tiene lo que el panel pregunta');
await ok('la prueba es honesta: pedir `clase` a biblioteca o etapas es 42703, y a casas no', async () => {
  for (const t of ['biblioteca', 'etapas']) {
    const r = await sb.from(t).select('id,clase').eq('id', 'x').maybeSingle();
    assert.equal(r.error && r.error.code, '42703', t);
  }
  assert.equal((await sb.from('casas').select('id,clase').eq('id', 'x').maybeSingle()).error, null);
  assert.equal((await sb.from('borradores').select('id,clase').eq('id', 'x').maybeSingle()).error, null);
});
await ok('claveDeErrorBase: una columna o tabla que no existe es «base», no «generico»', () => {
  for (const code of ['42703', '42P01', 'PGRST204', 'PGRST200', 'PGRST205']) assert.equal(claveDeErrorBase({ code }), 'base', code);
  assert.equal(claveDeErrorBase({ code: '42501' }), 'permiso');
  assert.equal(claveDeErrorBase({ code: '23505' }), 'repetido');
  assert.equal(claveDeErrorBase({ code: 'XX999' }), 'generico');
});

const CLASES = [
  ['Libro (biblioteca)', Libro, libroBueno],
  ['Etapa (etapas)', Etapa, etapaBuena],
  ['Trabajo (casas)', Trabajo, casaBuena],
  ['Proyecto (casas)', Proyecto, (id) => casaBuena(id || 'otra-casa')]
];
for (const [nombre, Tipo, datos] of CLASES) {
  await ok(`${nombre}: borrador, publicar, editar, quitar y borrar contra la base`, async () => {
    const repo = new RepositorioSupabase(sb, Tipo);
    const id = Tipo.tabla === 'biblioteca' ? 'probando' : 'prueba-' + Tipo.name.toLowerCase();
    const nuevo = () => new Tipo(datos(id));
    let r = await repo.guardarBorrador(nuevo(), { nuevo: true });
    assert.ok(r.ok, 'borrador nuevo: ' + JSON.stringify(r));
    assert.equal((await repo.guardarBorrador(nuevo(), { nuevo: true })).error, 'repetido', 'un borrador nuevo no pisa a otro');
    assert.ok((await repo.guardarBorrador(nuevo())).ok, 'guardar de nuevo el borrador');
    let l = await repo.listar();
    assert.ok(!l.error, JSON.stringify(l));
    assert.equal(l.entradas.find((e) => e.id === id).estado, 'borrador');
    assert.equal((await repo.publicar(nuevo(), { nuevo: true })).error, 'repetido', 'lo «nuevo» no pisa el borrador que ya hay');
    r = await repo.publicar(nuevo());
    assert.ok(r.ok, 'publicar el borrador: ' + JSON.stringify(r));
    l = await repo.listar();
    assert.equal(l.entradas.find((e) => e.id === id).estado, 'publicado', 'al publicar, el borrador se va');
    assert.equal((await repo.publicar(nuevo(), { nuevo: true })).error, 'repetido', 'la primera vez no pisa lo que ya hay');
    assert.ok((await repo.publicar(nuevo())).ok, 'editar lo ya publicado');
    assert.ok((await repo.guardarBorrador(nuevo())).ok, 'cambios pendientes de algo publicado');
    assert.equal((await repo.listar()).entradas.find((e) => e.id === id).estado, 'cambios');
    assert.ok((await repo.descartar(id)).ok);
    assert.ok((await repo.quitarDeLaWeb(id)).ok);
    assert.equal((await repo.listar()).entradas.find((e) => e.id === id).estado, 'fuera');
    assert.ok((await repo.borrar(id)).ok);
    assert.equal((await repo.listar()).entradas.some((e) => e.id === id), false);
    /* Publicar de golpe, sin borrador (como «Publicar en Recursos»): la primera vez inserta */
    r = await repo.publicar(nuevo(), { nuevo: true });
    assert.ok(r.ok, 'publicar nuevo: ' + JSON.stringify(r));
    assert.equal((await repo.publicar(nuevo(), { nuevo: true })).error, 'repetido');
    assert.ok((await repo.borrar(id)).ok);
  });
}
await ok('casas: un Trabajo no pisa a un Proyecto con el mismo id (ocupado sabe la clase)', async () => {
  const proy = new RepositorioSupabase(sb, Proyecto);
  const trab = new RepositorioSupabase(sb, Trabajo);
  assert.ok((await proy.publicar(new Proyecto(casaBuena('compartida')), { nuevo: true })).ok);
  assert.equal((await trab.guardarBorrador(new Trabajo(casaBuena('compartida')))).error, 'repetido');
  assert.equal((await trab.publicar(new Trabajo(casaBuena('compartida')))).error, 'repetido');
  assert.ok((await proy.borrar('compartida')).ok);
});

console.log('el Taller pregunta a Recursos');
await ok('enBiblioteca y vincularLibro funcionan contra la base (no hay `clase` en biblioteca)', async () => {
  const taller = new RepositorioTallerSupabase(sb);
  const repo = new RepositorioSupabase(sb, Libro);
  const o = await taller.crearObra(new Obra({ titulo: 'Mi libro', pagina: new ConfigPagina({}).aDatos() }).aDatos());
  assert.ok(o.ok, JSON.stringify(o));
  assert.deepEqual(await taller.enBiblioteca('horizonte'), { ok: true, hay: false });
  { const pr = await repo.publicar(new Libro(libroBueno('horizonte')), { nuevo: true }); assert.ok(pr.ok, 'publicar recursos: ' + JSON.stringify(pr)); }
  assert.deepEqual(await taller.enBiblioteca('horizonte'), { ok: true, hay: true });
  assert.equal((await taller.vincularLibro(o.id, 'horizonte')).error, 'idOcupado', 'ese id ya es de otro libro de Recursos');
  { const v = await taller.vincularLibro(o.id, 'libroenlazado'); assert.ok(v.ok, 'vincular: ' + JSON.stringify(v)); }
  assert.equal((await taller.libroDe(o.id)).libroId, 'libroenlazado');
  { const d = await taller.desvincularLibro(o.id); assert.ok(d.ok, 'desvincular: ' + JSON.stringify(d)); }
});

console.log('el aviso');
await ok('una columna que falta se dice «base» en el panel y en el Taller, con su texto propio (no el generico)', async () => {
  const { tp } = await import('../src/data/portal/textos.js');
  const e = tp('es').errores;
  assert.ok(typeof e.base === 'string' && e.base.length > 10 && e.base !== e.generico);
  const mala = { from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: { code: '42703', message: 'column biblioteca.clase does not exist' } }) }; return q; } };
  assert.equal((await new RepositorioTallerSupabase(mala).enBiblioteca('x')).error, 'base');
  assert.equal((await new RepositorioSupabase(mala, Libro).ocupado('x')).error, 'base');
});

console.log('el guardado automatico del Taller');
await ok('«base» detiene el reintento (no es la red) y el indicador dice «base»; el texto existe', async () => {
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const estados = []; let llamadas = 0;
  const g = new Autoguardado({ inactivoMs: 5, maximoMs: 30, reintentoMs: 5, alEstado: (e) => estados.push(e),
    guardar: async () => { llamadas++; return { error: 'base' }; } });
  g.marcar();
  await dormir(120);
  assert.equal(llamadas, 1, 'no reintenta solo');
  assert.equal(estados.at(-1), 'base');
  assert.ok(!estados.includes('red'));
  assert.equal(g.sucio, true, 'lo escrito sigue marcado como sin guardar');
  g.marcar();
  await dormir(40);
  assert.equal(llamadas, 2, 'el proximo cambio vuelve a probar');
  const { tp } = await import('../src/data/portal/textos.js');
  const t = tp('es').panel.taller.estados;
  assert.ok(t.base && t.base !== t.red);
});

console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
