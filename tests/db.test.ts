import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const MINA = '11111111-1111-4111-8111-111111111111', EVE = '22222222-2222-4222-8222-222222222222';
const VASE = 'aaaaaaaa-0000-4000-8000-000000000001', LAMP = 'aaaaaaaa-0000-4000-8000-000000000002', CUPS = 'aaaaaaaa-0000-4000-8000-000000000003';
const S1 = 'bbbbbbbb-0000-4000-8000-000000000001', S2 = 'bbbbbbbb-0000-4000-8000-000000000002';

const COUNTER = { kind: 'counter', name: 'Mina Rossi', code: 'PUDO 1234567', street: '146 Sumach St', city: 'Toronto', province: 'ON', postal: 'M5A 0P7' }, POST = { kind: 'post', name: 'Mina Rossi', code: 'PO BOX 99900 MJ 123 456', street: 'RPO CANADA POST PL', city: 'Ottawa', province: 'ON', postal: 'K1V 2R3' };

const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key); grant usage on schema auth to anon, authenticated;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  insert into auth.users values ('${MINA}'), ('${EVE}');`);
for (const f of ['1_schema', '3_counts', '4_codes']) await db.exec(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8'));

async function as(who: string | null, sql: string, p: unknown[] = []) {
  await db.exec(`reset role; set app.uid = '${who ?? ''}'; set role ${who ? 'authenticated' : 'anon'};`);
  try { return (await db.query<any>(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const rpc = async (who: string | null, fn: string, args: Record<string, unknown> = {}) => {
  const k = Object.keys(args); return (await as(who, `select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) r`, Object.values(args)))[0].r;
};
let key = '';

test('Mina makes a list', async () => {
  await as(MINA, `insert into public.lists(owner, slug, first_name, occasion) values ($1, 'mina-x7k2', 'Mina', 'Birthday, 9 January')`, [MINA]);
  key = (await as(MINA, 'select friend_key from public.lists'))[0].friend_key;
  const list = (await as(MINA, 'select id from public.lists'))[0].id;
  for (const [id, t, n] of [[VASE, 'Swirl vase', 1], [LAMP, 'Mushroom lamp', 2], [CUPS, 'Stacking cups', 3]])
    await as(MINA, `insert into public.wishes(id, list_id, title, price, shop, url, position) values ($1, $2, $3, 48, 'Nordhem', 'https://nordhem.example/x', $4)`, [id, list, t, n]);
  assert.equal(key.length, 32);
});
test('nobody else can read or change her tables', async () => {
  assert.equal((await as(EVE, 'select * from public.lists')).length, 0);
  assert.equal((await as(EVE, 'select * from public.wishes')).length, 0);
  await assert.rejects(as(null, 'select * from public.lists')); await assert.rejects(as(null, 'select * from public.gifts'));
  await assert.rejects(as(MINA, 'select * from public.gifts'), 'the owner has no direct way to see gifts');
  const list = (await as(MINA, 'select id from public.lists'))[0].id;
  await assert.rejects(as(EVE, `insert into public.wishes(id, list_id, title) values (gen_random_uuid(), $1, 'x')`, [list]));
});
test('a closed list opens only with the friends\' key', async () => {
  assert.equal(await rpc(null, 'open_list', { p_slug: 'mina-x7k2' }), null);
  assert.equal(await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: 'wrong' }), null);
  const l = await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: key });
  assert.equal(l.as, 'friend'); assert.equal(l.wishes.length, 3); assert.equal(l.can_deliver, false);
  assert.ok(!JSON.stringify(l).includes(key));
});
test('there is nowhere to store a home address, and an ordinary address is refused as a code', async () => {
  const cols = (await db.query<{ c: string }>(`select column_name c from information_schema.columns where table_schema = 'public' and table_name = 'lists'`)).rows.map(r => r.c); assert.ok(!cols.some(c => /address/.test(c)), cols.join());
  const save = (codes: unknown) => as(MINA, 'update public.lists set codes = $1::jsonb', [JSON.stringify(codes)]);
  for (const bad of [[{ ...COUNTER, code: '5 Home Street' }], [{ ...COUNTER, code: 'Unit 1234567' }], [{ ...POST, code: 'Flat 2' }], [{ ...COUNTER, home: '5 Home Street' }], [{ ...COUNTER, kind: 'home' }], [COUNTER, COUNTER], [COUNTER, POST, POST], { ...COUNTER }, [{ ...COUNTER, postal: '' }], [null], ['5 Home Street']]) await assert.rejects(save(bad), /only_codes/, JSON.stringify(bad));
});
test('nobody can start buying, and the tag stays closed, until there is a code', async () => {
  assert.equal((await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S1 })).error, 'no_code');
  await assert.rejects(as(MINA, 'update public.lists set open_to_anyone = true'), /tag_needs_code/);
  await as(MINA, 'update public.lists set open_to_anyone = true, codes = $1::jsonb', [JSON.stringify([COUNTER, POST])]);
});
test('looking at the list shows no code; a friend and a stranger who buy get the same code and nothing else', async () => {
  for (const k of [null, key]) { const l = JSON.stringify(await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: k })); for (const x of ['Rossi', 'PUDO', 'PO BOX', 'Sumach', MINA]) assert.ok(!l.includes(x), 'leaked ' + x); }
  const a = await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: null, p_wish: VASE, p_secret: S1 });
  const b = await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: LAMP, p_secret: S2 });
  for (const r of [a, b]) { assert.deepEqual(r.codes, [COUNTER, POST]); assert.deepEqual(Object.keys(r).sort(), ['codes', 'gift', 'held_until', 'url']); }
  await rpc(null, 'cancel_gift', { p_gift: b.gift, p_secret: S2 });
});
test('two people cannot buy the same wish, and a hold ends by itself', async () => {
  assert.equal((await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S2 })).error, 'taken');
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes[0].state, 'busy');
  await db.exec(`update public.gifts set held_until = now() - interval '1 minute'`);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes[0].state, 'open');
  assert.ok((await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S2 })).gift);
});
test('the ribbon marks it bought, and Mina learns nothing about which one', async () => {
  const h = await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S2 });
  assert.equal((await rpc(null, 'tie_ribbon', { p_gift: h.gift, p_secret: S1, p_ribbon: 'red' })).error, 'gone', 'only the buyer can tie it');
  assert.ok((await rpc(null, 'tie_ribbon', { p_gift: h.gift, p_secret: S2, p_ribbon: 'blue', p_note: 'Happy birthday', p_from: 'Sara', p_arrives: '2027-01-07' })).ok);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes[0].state, 'taken');
  const seen = JSON.stringify(await rpc(MINA, 'my_gifts'));
  for (const leak of ['Swirl', VASE, 'Sara', 'Happy', S2]) assert.ok(!seen.includes(leak), 'leaked ' + leak);
  assert.match(seen, /blue/);
});
test('untying reveals it, only to her, and thanks reach the buyer', async () => {
  const g = (await rpc(MINA, 'my_gifts'))[0].id;
  assert.equal(await rpc(EVE, 'untie_gift', { p_gift: g }), null);
  const u = await rpc(MINA, 'untie_gift', { p_gift: g });
  assert.equal(u.title, 'Swirl vase'); assert.equal(u.note, 'Happy birthday'); assert.equal(u.from, 'Sara');
  assert.equal((await rpc(null, 'gift_status', { p_gift: g, p_secret: S2 })).thanked, false);
  await rpc(MINA, 'thank', { p_gift: g });
  assert.equal((await rpc(null, 'gift_status', { p_gift: g, p_secret: S2 })).thanked, true);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes.length, 2, 'an untied wish leaves the list');
  assert.equal((await rpc(null, 'cancel_gift', { p_gift: g, p_secret: S2 })).ok, false, 'too late to cancel');
});
test('unkind notes and links are hidden, and a report hides the rest', async () => {
  const h = await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: null, p_wish: LAMP, p_secret: S1 });
  await rpc(null, 'tie_ribbon', { p_gift: h.gift, p_secret: S1, p_ribbon: 'red', p_note: 'visit www.bad.example', p_from: 'x' });
  const u = await rpc(MINA, 'untie_gift', { p_gift: h.gift }); assert.equal(u.note, null); assert.equal(u.stranger, true);
  const h2 = await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: null, p_wish: CUPS, p_secret: S1 });
  await rpc(null, 'tie_ribbon', { p_gift: h2.gift, p_secret: S1, p_ribbon: 'red', p_note: 'creepy', p_from: 'x' });
  assert.equal((await rpc(MINA, 'untie_gift', { p_gift: h2.gift })).note, 'creepy');
  await rpc(MINA, 'report_note', { p_gift: h2.gift });
  assert.equal((await rpc(MINA, 'my_gifts')).find((x: any) => x.id === h2.gift).note, null);
});
test('a new link cuts off the old one', async () => {
  await rpc(MINA, 'new_link', { p_slug: 'mina-new1' });
  assert.equal(await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: key }), null);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-new1', p_key: key })).as, 'stranger', 'the old key no longer counts as a friend');
});
test('deleting the account removes everything', async () => {
  await db.exec(`delete from auth.users where id = '${MINA}'`);
  for (const t of ['lists', 'wishes', 'gifts']) assert.equal((await db.query<any>(`select count(*)::int n from public.${t}`)).rows[0].n, 0);
});

test('daily totals are counted without naming anyone', async () => {
  const total = async (e: string) => Number((await db.query<{ n: number }>('select coalesce(sum(n), 0) n from public.daily_counts where event = $1', [e])).rows[0].n);
  const before = await total('open_stranger'); await rpc(null, 'count_open', { p_slug: 'no-such-list' }); assert.equal(await total('open_stranger'), before);
  assert.ok(await total('hold') > 0); assert.ok(await total('ribbon_stranger') + await total('ribbon_friend') > 0); assert.ok(await total('untie') > 0);
  await db.exec('set role anon'); await assert.rejects(db.query('select * from public.daily_counts'), /permission denied/); await assert.rejects(db.query("select public.count_event('hold')"), /permission denied/); await db.exec('reset role');
});
