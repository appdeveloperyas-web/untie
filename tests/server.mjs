// Test server: serves the buyer page and answers the same calls Supabase would, using the real SQL in a real Postgres.
import http from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { PGlite } from '@electric-sql/pglite';
export async function start(root) {
  const db = new PGlite(); const MINA = '11111111-1111-4111-8111-111111111111';
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); grant usage on schema auth to anon, authenticated; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; insert into auth.users values ('${MINA}');`);
  for (const f of ['vault', 'net']) await db.exec(readFileSync(new URL(`./${f}.sql`, import.meta.url), 'utf8'));
  for (const f of ['1_schema', '3_counts', '4_codes', '5_two_tags', '6_rules', '7_news']) await db.exec(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8').replace(/create extension[^;]+;/, ''));
  const call = async (role, uid, fn, a) => { await db.exec(`reset role; set app.uid='${uid}'; set role ${role}`); try { const k = Object.keys(a); return (await db.query(`select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(',')}) r`, Object.values(a))).rows[0].r; } finally { await db.exec('reset role'); } };
  const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', woff2: 'font/woff2', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon' };
  const s = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'); const m = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m) { let b = ''; for await (const c of q) b += c; try { const out = await call('anon', '', m[1], JSON.parse(b || '{}')); r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(out ?? null)); } catch (e) { r.writeHead(400); r.end(String(e)); } return; }
    if (u.pathname === '/buyer/config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(`export default ${JSON.stringify({ supabaseUrl: '', supabaseKey: 'k', site: '', appStoreUrl: '', supportEmail: '' }).replace('"supabaseUrl":""', '"supabaseUrl":location.origin')}`); }
    const f = root + (u.pathname === '/' ? '/index.html' : u.pathname); if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream', 'access-control-allow-origin': '*' }); r.end(readFileSync(f));
  });
  await new Promise(f => s.listen(0, '127.0.0.1', f)); return { db, call, MINA, port: s.address().port, close: () => s.close() };
}
