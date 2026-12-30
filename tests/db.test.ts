import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const MINA = '11111111-1111-4111-8111-111111111111', EVE = '22222222-2222-4222-8222-222222222222';
const VASE = 'aaaaaaaa-0000-4000-8000-000000000001', LAMP = 'aaaaaaaa-0000-4000-8000-000000000002', CUPS = 'aaaaaaaa-0000-4000-8000-000000000003';
const S1 = 'bbbbbbbb-0000-4000-8000-000000000001', S2 = 'bbbbbbbb-0000-4000-8000-000000000002';

const COUNTER = { kind: 'counter', name: 'Mina Rossi', code: 'PUDO 1234567', street: '146 Sumach St', city: 'Toronto', province: 'ON', postal: 'M5A 0P7' }, POST = { kind: 'post', name: 'Mina Rossi', code: 'PO BOX 99900 MJ 123 456', street: 'RPO CANADA POST PL', city: 'Ottawa', province: 'ON', postal: 'K1V 2R3' };

const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users(id uuid primary key); grant usage on schema auth to anon, authenticated;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  insert into auth.users values ('${MINA}'), ('${EVE}');`);
for (const f of ['vault', 'net']) await db.exec(readFileSync(new URL(`./${f}.sql`, import.meta.url), 'utf8'));
for (const f of ['1_schema', '3_counts', '4_codes', '5_two_tags', '6_rules', '7_news']) await db.exec(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8').replace(/create extension[^;]+;/, ''));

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
  assert.equal(l.as, 'friend'); assert.equal(l.wishes.length, 3); assert.deepEqual(l.ways, ['self', 'card']);
  assert.ok(!JSON.stringify(l).includes(key));
});
const HOME = { name: 'Mina Rossi', street: '5 Home Street', unit: '12', city: 'Toronto', province: 'ON', postal: 'M5V 1A1' };
const hold = (k: string | null, wish: string, secret: string) => rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: k, p_wish: wish, p_secret: secret });
test('a code must be a code, and a home must be whole', async () => {
  const save = (codes: unknown) => as(MINA, 'update public.lists set codes = $1::jsonb', [JSON.stringify(codes)]);
  for (const bad of [[{ ...COUNTER, code: '5 Home Street' }], [{ ...COUNTER, code: 'Unit 1234567' }], [{ ...POST, code: 'Flat 2' }], [{ ...COUNTER, home: '5 Home Street' }], [{ ...COUNTER, kind: 'home' }], [COUNTER, COUNTER], [COUNTER, POST, POST], { ...COUNTER }, [{ ...COUNTER, postal: '' }], [null], ['5 Home Street']]) await assert.rejects(save(bad), /only_codes/, JSON.stringify(bad));
  for (const bad of [{ ...HOME, street: '' }, { ...HOME, postal: 'x' }, { name: 'x' }, '5 Home Street']) await assert.rejects(as(MINA, 'update public.lists set home = $1::jsonb', [JSON.stringify(bad)]), /good_home/);
});
test('with nothing set up, friends can bring it and anyone can give a card', async () => {
  await as(MINA, 'update public.lists set open_to_anyone = true');
  assert.deepEqual((await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: key })).ways, ['self', 'card']); assert.deepEqual((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).ways, ['card']);
});
const RULES = { friend: { home: true, card: true, news: true, surprise: false }, stranger: { home: false, card: true, news: true, surprise: false } };
const rules = (friend = {}, stranger = {}) => as(MINA, 'update public.lists set rules = $1::jsonb', [JSON.stringify({ friend: { ...RULES.friend, ...friend }, stranger: { ...RULES.stranger, ...stranger } })]);
test('to begin with, friends get the home address and strangers get the code', async () => {
  await as(MINA, 'update public.lists set home = $1::jsonb, codes = $2::jsonb', [JSON.stringify(HOME), JSON.stringify([COUNTER, POST])]);
  for (const k of [null, key]) { const l = await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: k }), t = JSON.stringify(l); assert.deepEqual(l.ways, k ? ['home', 'self', 'card'] : ['code', 'card']); assert.equal(l.wishes[0].url, 'https://nordhem.example/x'); for (const x of ['Rossi', 'PUDO', 'PO BOX', 'Home Street', 'M5V', MINA, key]) assert.ok(!t.includes(x), 'leaked ' + x); }
  const s = await hold(null, VASE, S1), f = await hold(key, LAMP, S2), w = await hold('a-wrong-key', CUPS, S1);
  for (const r of [s, w]) { assert.deepEqual(r.codes, [COUNTER, POST]); assert.deepEqual(Object.keys(r).sort(), ['codes', 'gift', 'held_until', 'url', 'ways']); assert.ok(!/Home Street|M5V 1A1/.test(JSON.stringify(r))); }
  assert.deepEqual(f.home, HOME); assert.equal(f.codes, undefined);
  for (const way of ['self', 'x', null]) assert.equal((await rpc(null, 'tie_ribbon', { p_gift: s.gift, p_secret: S1, p_ribbon: 'red', p_way: way })).error, 'way', 'a stranger cannot claim ' + way);
  await rpc(null, 'cancel_gift', { p_gift: f.gift, p_secret: S2 }); await rpc(null, 'cancel_gift', { p_gift: w.gift, p_secret: S1 });
});
test('each path has its own switches, and she decides for both', async () => {
  const get = async (k: string | null) => { const l = await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: k }), r = await hold(k, LAMP, S2); await rpc(null, 'cancel_gift', { p_gift: r.gift, p_secret: S2 }); return { ways: l.ways, surprise: l.surprise, home: !!r.home, codes: !!r.codes, saw: /Home Street/.test(JSON.stringify([l, r])) }; };
  await rules({ home: false, surprise: true }, { home: true, card: false });
  assert.deepEqual(await get(key), { ways: ['code', 'self', 'card'], surprise: true, home: false, codes: true, saw: false }, 'hidden from friends'); assert.deepEqual(await get(null), { ways: ['home'], surprise: false, home: true, codes: false, saw: true }, 'shown to strangers, because she said so');
  assert.ok(!/Home Street/.test(JSON.stringify(await rpc(null, 'open_list', { p_slug: 'mina-x7k2' }))), 'even then, only to someone who is buying');
  await rules({ home: false, card: false }, { card: false }); assert.deepEqual((await get(key)).ways, ['code', 'self']); assert.deepEqual((await get(null)).ways, ['code']); await rules();
  for (const bad of [null, {}, { friend: RULES.friend }, { ...RULES, x: {} }, { ...RULES, stranger: { ...RULES.stranger, home: 'yes' } }, { ...RULES, friend: { ...RULES.friend, extra: true } }, []]) await assert.rejects(as(MINA, 'update public.lists set rules = $1::jsonb', [JSON.stringify(bad)]), /good_rules|null value/, JSON.stringify(bad));
});
test('a new friends link hides the home from the old one and leaves the other tag alone', async () => {
  const old = key; await rpc(MINA, 'new_friend_key'); key = (await as(MINA, 'select friend_key from public.lists'))[0].friend_key; assert.notEqual(key, old);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: old })).as, 'stranger'); const r = await hold(old, LAMP, S2); assert.equal(r.home, undefined); await rpc(null, 'cancel_gift', { p_gift: r.gift, p_secret: S2 });
});
test('two people cannot buy the same wish, and a hold ends by itself', async () => {
  assert.equal((await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S2 })).error, 'taken');
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes[0].state, 'busy');
  await db.exec(`update public.gifts set held_until = now() - interval '1 minute'`);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes[0].state, 'open');
  assert.ok((await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S2 })).gift);
});
test('the ribbon marks it bought, and Mina sees which one unless she asked for a surprise', async () => {
  const h = await rpc(null, 'hold_wish', { p_slug: 'mina-x7k2', p_key: key, p_wish: VASE, p_secret: S2 });
  assert.equal((await rpc(null, 'tie_ribbon', { p_gift: h.gift, p_secret: S1, p_ribbon: 'red' })).error, 'gone', 'only the buyer can tie it');
  assert.ok((await rpc(null, 'tie_ribbon', { p_gift: h.gift, p_secret: S2, p_ribbon: 'blue', p_note: 'Happy birthday', p_from: 'Sara', p_arrives: '2027-01-07' })).ok);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes[0].state, 'taken');
  const open = (await rpc(MINA, 'my_gifts'))[0]; assert.equal(open.title, 'Swirl vase'); assert.equal(open.from, 'Sara'); assert.equal(open.note, 'Happy birthday'); assert.equal(open.wish_id, VASE); assert.ok(!JSON.stringify(open).includes(S2)); assert.deepEqual(await rpc(EVE, 'my_gifts'), []);
  await rules({ surprise: true }); const seen = JSON.stringify(await rpc(MINA, 'my_gifts')); await rules();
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
test('a gift card code is locked away until the ribbon is pulled, and only she can read it', async () => {
  const id = 'aaaaaaaa-0000-4000-8000-000000000004', l = (await as(MINA, 'select id from public.lists'))[0].id, secrets = async () => (await db.query<{ n: number }>('select count(*)::int n from vault.secrets')).rows[0].n;
  await as(MINA, `insert into public.wishes(id, list_id, title, price, shop, url, position) values ($1, $2, 'Film camera', 85, 'Halide', 'https://halide.example/c', 4)`, [id, l]);
  const h = await hold(null, id, S1), tie = (card: string | null, pin: string | null = null) => rpc(null, 'tie_ribbon', { p_gift: h.gift, p_secret: S1, p_ribbon: 'gold', p_way: 'card', p_card: card, p_pin: pin });
  for (const bad of [null, '', '12', 'https://bad.example/card', 'call me now!!']) assert.equal((await tie(bad)).error, 'card', String(bad)); assert.equal(await secrets(), 0);
  assert.ok((await tie('WRONG-CODE-1')).ok); assert.ok((await tie('AQ2B-9XK4TT-7PLM', '4821')).ok); assert.equal(await secrets(), 1, 'a corrected code replaces the first');
  const before = (await rpc(MINA, 'my_gifts')).find((x: any) => x.id === h.gift); assert.equal(before.way, 'card'); assert.equal(before.title, 'Film camera'); assert.ok(!/AQ2B|4821/.test(JSON.stringify(before)));
  assert.equal(await rpc(MINA, 'gift_card', { p_gift: h.gift }), null, 'not before untying'); await assert.rejects(rpc(null, 'gift_card', { p_gift: h.gift }), /permission denied/);
  await assert.rejects(as(MINA, 'select * from vault.decrypted_secrets'));
  const u = await rpc(MINA, 'untie_gift', { p_gift: h.gift }); assert.equal(u.shop, 'Halide'); assert.equal(u.url, 'https://halide.example/c'); assert.ok(!JSON.stringify(u).includes('AQ2B'), 'the code is not part of the list of gifts');
  assert.deepEqual(await rpc(MINA, 'gift_card', { p_gift: h.gift }), { code: 'AQ2B-9XK4TT-7PLM', pin: '4821' }); assert.equal(await rpc(EVE, 'gift_card', { p_gift: h.gift }), null); assert.equal((await rpc(EVE, 'put_back', { p_gift: h.gift })).ok, false);
  assert.ok((await rpc(MINA, 'put_back', { p_gift: h.gift })).ok); assert.equal(await secrets(), 0); assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-x7k2' })).wishes.find((x: any) => x.id === id).state, 'open');
  const again = await hold(null, id, S1); await rpc(null, 'tie_ribbon', { p_gift: again.gift, p_secret: S1, p_ribbon: 'red', p_way: 'card', p_card: 'LAST-ONE-0001' }); assert.equal(await secrets(), 1);
});
test('a new link cuts off the old one', async () => {
  await rpc(MINA, 'new_link', { p_slug: 'mina-new1' });
  assert.equal(await rpc(null, 'open_list', { p_slug: 'mina-x7k2', p_key: key }), null);
  assert.equal((await rpc(null, 'open_list', { p_slug: 'mina-new1', p_key: key })).as, 'stranger', 'the old key no longer counts as a friend');
});
test('deleting the account removes everything', async () => {
  await db.exec(`delete from auth.users where id = '${MINA}'`); assert.equal((await db.query<{ n: number }>('select count(*)::int n from vault.secrets')).rows[0].n, 0, 'card codes too');
  for (const t of ['lists', 'wishes', 'gifts']) assert.equal((await db.query<any>(`select count(*)::int n from public.${t}`)).rows[0].n, 0);
});

test('daily totals are counted without naming anyone', async () => {
  const total = async (e: string) => Number((await db.query<{ n: number }>('select coalesce(sum(n), 0) n from public.daily_counts where event = $1', [e])).rows[0].n);
  const before = await total('open_stranger'); await rpc(null, 'count_open', { p_slug: 'no-such-list' }); assert.equal(await total('open_stranger'), before);
  assert.ok(await total('hold') > 0); assert.ok(await total('ribbon_stranger') + await total('ribbon_friend') > 0); assert.ok(await total('untie') > 0); assert.ok(await total('way_card') > 0); assert.ok(await total('way_code') > 0);
  await db.exec('set role anon'); await assert.rejects(db.query('select * from public.daily_counts'), /permission denied/); await assert.rejects(db.query("select public.count_event('hold')"), /permission denied/); await db.exec('reset role');
});
