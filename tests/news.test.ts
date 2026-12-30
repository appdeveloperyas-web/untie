import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { PGlite } from '@electric-sql/pglite'; import { tell, words } from '../supabase/functions/gift-news/news.ts';
const MINA = '11111111-1111-4111-8111-111111111111', EVE = '22222222-2222-4222-8222-222222222222', PHONE = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', PAD = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]', wishes = Array.from({ length: 14 }, (_, i) => `aaaaaaaa-0000-4000-8000-0000000000${10 + i}`), secret = (i: number) => `bbbbbbbb-0000-4000-8000-0000000000${10 + i}`;
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); grant usage on schema auth to anon, authenticated;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; insert into auth.users values ('${MINA}'), ('${EVE}');`);
for (const f of ['tests/vault', 'tests/net', 'supabase/1_schema', 'supabase/3_counts', 'supabase/4_codes', 'supabase/5_two_tags', 'supabase/6_rules', 'supabase/7_news']) await db.exec(readFileSync(new URL(`../${f}.sql`, import.meta.url), 'utf8').replace(/create extension[^;]+;/, ''));
async function as(role: string, uid: string, fn: string, args: Record<string, unknown> = {}) { const k = Object.keys(args); await db.exec(`reset role; set app.uid = '${uid}'; set role ${role}`); try { return (await db.query<any>(`select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) r`, Object.values(args))).rows[0].r; } finally { await db.exec('reset role'); } }
const rows = async (q: string) => (await db.query<any>(q)).rows, sent = () => rows('select * from net.sent order by id');
let key = '';
async function buy(i: number, way = 'self') { const h = await as('anon', '', 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: wishes[i], p_secret: secret(i) }); const t = () => as('anon', '', 'tie_ribbon', { p_gift: h.gift, p_secret: secret(i), p_ribbon: 'red', p_note: 'For the train', p_from: 'Sara', p_way: way, ...(way === 'card' ? { p_card: 'ABCD-1234' } : {}) }); assert.deepEqual(await t(), { ok: true }); return { id: h.gift as string, again: t }; }

test('a phone is remembered for its owner only', async () => {
  await db.exec(`insert into public.lists(owner, slug, first_name) values ('${MINA}', 'mina-x7k2', 'Mina')`); const l = (await rows('select * from public.lists'))[0]; key = l.friend_key;
  for (const [i, id] of wishes.entries()) await db.query('insert into public.wishes(id, list_id, title, url) values ($1, $2, $3, $4)', [id, l.id, 'Secret thing ' + i, 'https://shop.example/x']);
  const quiet = await buy(0); assert.equal((await sent()).length, 0, 'nothing is sent while the news is off'); assert.ok(quiet.id);
  await as('authenticated', MINA, 'remember_device', { p_token: PHONE }); await as('authenticated', MINA, 'remember_device', { p_token: PHONE }); assert.equal((await rows('select * from public.devices')).length, 1);
  await assert.rejects(as('authenticated', MINA, 'remember_device', { p_token: 'https://evil.example' })); await assert.rejects(as('anon', '', 'remember_device', { p_token: PAD }));
  await as('authenticated', EVE, 'forget_device', { p_token: PHONE }); assert.equal((await rows('select * from public.devices')).length, 1, 'Eve cannot switch off Mina\'s phone');
  for (const role of ['anon', 'authenticated']) for (const [fn, a] of [['news_for', { p_gift: quiet.id }], ['drop_devices', { p_tokens: [PHONE] }]] as const) await assert.rejects(as(role, EVE, fn, a));
});
test('tying a ribbon rings once, and changing it does not ring again', async () => {
  const g = await buy(1); assert.equal((await sent()).length, 1); assert.deepEqual((await sent())[0].body, { gift: g.id }); await g.again(); assert.equal((await sent()).length, 1);
  assert.deepEqual(await as('service_role', '', 'news_for', { p_gift: g.id }), { to: [PHONE], way: 'self', title: 'Secret thing 1', from: 'Sara' }); assert.equal(await as('service_role', '', 'news_for', { p_gift: g.id }), null, 'told once');
  await db.exec(`update public.lists set rules = jsonb_set(rules, '{friend,surprise}', 'true')`); const s = await buy(2); assert.deepEqual(await as('service_role', '', 'news_for', { p_gift: s.id }), { to: [PHONE], way: 'self' }, 'a surprise stays one');
  await db.exec(`update public.lists set rules = jsonb_set(rules, '{friend,news}', 'false')`); const n = (await sent()).length, q = await buy(3); assert.equal((await sent()).length, n, 'switched off for friends'); assert.equal(await as('service_role', '', 'news_for', { p_gift: q.id }), null); await db.exec(`update public.lists set rules = jsonb_set(rules, '{friend}', '{"home":true,"card":true,"news":true,"surprise":false}')`);
});
test('at most ten messages a day', async () => { let n = 0; for (let i = 4; i < 14; i++) { const g = await buy(i, i % 2 ? 'self' : 'card'); n += (await as('service_role', '', 'news_for', { p_gift: g.id })).to.length; } assert.equal(n, 8); });
test('a phone follows the person who signs in on it, and goes when the account goes', async () => {
  await as('authenticated', EVE, 'remember_device', { p_token: PHONE }); assert.equal((await rows('select owner from public.devices'))[0].owner, EVE); await as('authenticated', MINA, 'remember_device', { p_token: PAD });
  await db.exec(`delete from auth.users where id = '${MINA}'`); assert.deepEqual((await rows('select token from public.devices')).map(x => x.token), [PHONE]);
});
test('a broken message service never stops a gift', async () => {
  await db.exec(`insert into public.lists(owner, slug, first_name) values ('${EVE}', 'mina-x7k2', 'Eve')`); const l = (await rows('select * from public.lists'))[0]; key = l.friend_key; await db.query('insert into public.wishes(id, list_id, title, url) values ($1, $2, $3, $4)', [wishes[0], l.id, 'Vase', 'https://shop.example/x']);
  await db.exec('drop function net.http_post(text, jsonb)'); const g = await buy(0); assert.equal((await rows(`select state from public.gifts where id = '${g.id}'`))[0].state, 'bought');
});
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status }), nap = async () => { };
test('the message says what was bought, or keeps the secret', async () => {
  let body: any; const n = await tell('G1', { news: async () => ({ to: [PHONE], way: 'home', title: 'Swirl vase', from: 'Sara' }), drop: async () => { } }, (async (_: string, o: any) => { body = JSON.parse(o.body); return reply({ data: [{ status: 'ok' }] }); }) as any, nap);
  assert.equal(n, 1); assert.deepEqual(body, [{ to: PHONE, sound: 'default', title: 'Bought for you: Swirl vase', body: 'From Sara. It\'s on its way.', data: { gift: 'G1' } }]);
  assert.deepEqual(words({ way: 'home' }), { title: 'A gift was bought for you', body: 'It\'s on its way.' }); assert.deepEqual(words({ way: 'self', from: 'Sara' }), { title: 'A gift was bought for you', body: 'You get it by hand.' }, 'no name without a title'); assert.ok(words({ way: 'card', title: 'x'.repeat(160), from: 'y'.repeat(40) }).title.length < 80);
});
test('it tries again when the service is down, and forgets phones that are gone', async () => {
  let calls = 0; const gone: string[] = [], n = await tell('G1', { news: async () => ({ to: [PHONE, PAD], way: 'card' }), drop: async t => gone.push(...t) }, (async () => { calls++; if (calls === 1) throw Error('no network'); return calls === 2 ? reply({}, 503) : reply({ data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] }); }) as any, nap);
  assert.equal(calls, 3); assert.equal(n, 1); assert.deepEqual(gone, [PAD]); await assert.rejects(tell('G1', { news: async () => ({ to: [PHONE], way: 'home' }), drop: async () => { } }, (async () => reply({ errors: ['bad'] }, 400)) as any, nap)); assert.equal(await tell('G1', { news: async () => null, drop: async () => { } }, (async () => { throw Error('must not be called'); }) as any, nap), 0);
});
