// Opens the web build with sample data and photographs every screen at iPhone size.
// node tests/screens.mjs <web build> <photo folder> <output folder> [width height scale] [only]
import { chromium } from 'playwright-core'; import { createServer } from 'node:http'; import { readFileSync, existsSync, mkdirSync } from 'node:fs'; import { extname, join } from 'node:path';
const [, , web, pics, out, w = '402', h = '874', s = '2', only = ''] = process.argv; mkdirSync(out, { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf' };
const srv = createServer((q, r) => { let f = join(web, decodeURIComponent(q.url.split(/[?#]/)[0])); if (!existsSync(f) || !extname(f)) f = join(web, 'index.html'); r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream' }); r.end(f.endsWith('index.html') ? readFileSync(f, 'utf8').replace('shrink-to-fit=no', 'viewport-fit=cover') : readFileSync(f)); }).listen(0); const at = `http://localhost:${srv.address().port}`;
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }), pic = n => 'data:image/jpeg;base64,' + readFileSync(join(pics, n + '.jpg')).toString('base64');
const W = [['vase', 'Swirl vase', 48, 'Nordhem', 'Cobalt', '28 cm', 'The blue one, please.'], ['phones', 'Cloud headphones', 129, 'Auralo', 'Lilac', '', ''], ['lamp', 'Mushroom lamp', 64, 'Nordhem', 'Coral', '', ''], ['bag', 'Top-handle bag', 58.5, 'Maison Vero', 'Cherry', '', ''], ['camera', 'Film camera', 85, 'Halide', 'Green', '', ''], ['perfume', 'Rose perfume', 72, 'Fleuve', '', '50 ml', '']];
const wishes = W.map(([id, title, price, shop, colour, size, note], i) => ({ id, title, price, currency: 'CAD', shop, url: 'https://example.com/' + id, size, colour, note, position: i, hasPhoto: true, photoUrl: null, removed: false, dirty: false, photoDirty: false }));
const list = { firstName: 'Mina', occasion: 'Birthday, 9 January', slug: 'mina-7kq2md', friendKey: '5f0c2b7e9d1a4c6f8b3e2a7d9c0f1e4b', openToAnyone: true, codes: [{ kind: 'counter', name: 'Mina Rossi', code: 'PUDO 1234567', street: '146 Sumach St', city: 'Toronto', province: 'ON', postal: 'M5A 0P7' }], home: { name: 'Mina Rossi', street: '18 Alder Street', unit: '', city: 'Toronto', province: 'ON', postal: 'M4K 1A1' }, rules: { friend: { home: true, card: true, news: true, surprise: false }, stranger: { home: false, card: true, news: true, surprise: false } }, dirty: false };
const secret = { id: 'g1', state: 'bought', ribbon: 'red', bought_at: day(-2), arrives_on: day(3), thanked: false }, gift = { ...secret, wish_id: 'phones', title: 'Cloud headphones', from: 'Sara', note: null, stranger: false }, base = { list, userId: 'sample', gifts: [gift], wishes }, photos = Object.fromEntries(W.map(x => [x[0], pic(x[0])]));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking'] });
async function shot(name, path, data = {}, act) {
  if (only && !only.split(',').includes(name)) return;
  const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +s, isMobile: true, hasTouch: true, locale: 'en-CA', timezoneId: 'America/Toronto' }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  await c.route(u => !u.href.startsWith(at) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), r => r.abort());
  
  await p.addInitScript(x => { globalThis.__UNTIE_SEED__ = x; }, { data: { ...base, ...data }, photos, insets: { top: path.startsWith('/add') || path.startsWith('/address') || path.startsWith('/code') || path.startsWith('/settings') || path.startsWith('/news') || path.startsWith('/choices') ? 0 : 59, bottom: 34, left: 0, right: 0 }, news: !!data.news }); await p.goto(at + path); await p.waitForTimeout(1500); if (act) await act(p); await p.screenshot({ path: join(out, name + '.png'), timeout: 120000 }); console.log(name, errs.length ? errs : 'ok'); await c.close();
}
const settle = t => p => p.waitForTimeout(t);
const opened = { ...gift, state: 'untied', ribbon: 'red', wish_id: 'phones', title: 'Cloud headphones', note: 'For the long train rides.', from: 'Sara', untied_at: day(0) };
await shot('wishes', '/'); await shot('empty', '/', { wishes: [], gifts: [], userId: null, list: { ...list, slug: '', friendKey: '', firstName: '' } });
await shot('wish', '/wish/vase', {}, settle(7000)); await shot('way', '/gift/g1', {}, settle(9000)); await shot('arrived', '/gift/g1', { gifts: [{ ...gift, arrives_on: day(0) }] }, async p => { await p.getByText('It has arrived').click(); await p.waitForTimeout(6000); });
await shot('opened', '/gift/g1', { gifts: [opened] }, settle(7000));
const other = async p => { await p.getByRole('tab', { name: 'Everyone else' }).click(); await p.waitForTimeout(6000); };
await shot('tag', '/tag', {}, other); await shot('tag-off', '/tag', { list: { ...list, openToAnyone: false } }, other); await shot('tag-friends', '/tag', {}, settle(6000));
await shot('card', '/gift/g1', { gifts: [{ ...opened, way: 'card', shop: 'Auralo', url: 'https://example.com/phones', arrives_on: null }] }, settle(7000));
await shot('signin', '/tag', { userId: null });
await shot('add', '/add'); await shot('edit', '/add?id=vase'); await shot('address', '/address'); await shot('address-new', '/address', { list: { ...list, home: null } }); await shot('code', '/code'); await shot('code-new', '/code', { list: { ...list, codes: [] } });
await shot('settings', '/settings'); await shot('choices-friends', '/choices?for=friend', { news: true }); await shot('choices-others', '/choices?for=stranger', { news: true }); await shot('surprise', '/', { gifts: [secret] }); await shot('surprise-way', '/gift/g1', { gifts: [secret] }, settle(9000)); await shot('news', '/news');
await b.close(); srv.close();
