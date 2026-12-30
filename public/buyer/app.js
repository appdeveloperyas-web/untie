// The buyer's page: see the list, buy at the shop, tie a ribbon. No account.
import * as THREE from 'three';
import config from './config.js';
import { Stage, Parcel, PAPERS, clamp, lerp, smooth } from './gift.js';
import { to, set, tick, clock, calm, E } from './motion.js';
import { loadPhoto } from './cutout.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], app = $('#app');
const money = w => { if (w.price == null) return ''; try { return new Intl.NumberFormat('en-CA', { style: 'currency', currency: w.currency || 'CAD', minimumFractionDigits: w.price % 1 ? 2 : 0 }).format(w.price); } catch { return w.price + ' ' + w.currency; } };
const details = w => [w.colour, w.size].filter(Boolean).join(', '), shop = w => w.shop || 'the shop';

/* the link is  gift.html#mina-x7k2  (tag)  or  gift.html#mina-x7k2.key  (friends). What follows # never reaches a server log. */
const app_ = window.ReactNativeWebView, say = m => app_?.postMessage(JSON.stringify(m));   // set only when this page is open inside the iPhone app
let slug = '', key = null, list = null, wish = null, hold = null, away = false;
function readLink() { const [a, b] = decodeURIComponent(location.hash.slice(1)).split('.'); slug = (a || '').toLowerCase(); key = b || null; }
async function rpc(fn, body) { const r = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: config.supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw Error(fn + ' ' + r.status); return r.json(); }
const store = { get all() { try { return JSON.parse(localStorage.getItem('untie.gifts') || '[]'); } catch { return []; } }, save(l) { try { localStorage.setItem('untie.gifts', JSON.stringify(l.slice(-40))); } catch { } }, put(g) { this.save([...this.all.filter(x => x.gift !== g.gift), g]); }, drop(id) { this.save(this.all.filter(x => x.gift !== id)); } };
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));

/* ---------- 3D ---------- */
let stage = null, parcel = null, W = 390, H = 800; const blank = new THREE.Texture();
try { stage = new Stage($('#gl')); parcel = new Parcel(stage, { paper: 'red', tex: blank, shade: blank, size: 100 }); parcel.s.alpha = 0; } catch { $('#gl').remove(); }
const P = () => parcel?.s ?? {}, rib = { on: false, target: 0, cur: 0, at: Infinity, finished: false }; let tilt = [0, 0];
function size() { W = app.clientWidth; H = app.clientHeight; stage?.size(W, H); }
const M = () => Math.min(W, H * .56);
if (stage) {
  stage.ticks.add((dt, t) => {
    tick(dt); const s = parcel.s;
    if (rib.on && clock.t > rib.at) { rib.cur += (rib.target - rib.cur) * (1 - Math.exp(-dt * (rib.finished ? 5.5 : 13))); const p = rib.cur > .999 ? 1 : rib.cur, f = clamp(p / .56); s.fold = f; s.wide = 1 - smooth(0, .3, f); s.band = clamp((p - .54) / .26); s.bow = clamp((p - .76) / .24); s.pscale = lerp(.98, .9, f); s.lift = lerp(.15, 0, smooth(0, .2, f)); if (!rib.finished) s.size = M() * lerp(.42, .58, smooth(.1, 1, f)); }
    if (!calm) { const k = 1 - Math.exp(-dt * 5); s.tx += (tilt[0] * .3 + Math.sin(t * .8) * .03 - s.tx) * k; s.ty += (tilt[1] * .34 + Math.cos(t * .65) * .035 - s.ty) * k; }
  });
  let raf; const loop = n => { stage.frame(n); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) { stage.last = performance.now(); raf = requestAnimationFrame(loop); } });
  app.addEventListener('pointermove', e => { const b = app.getBoundingClientRect(); tilt = [(e.clientY - b.top) / b.height - .5, (e.clientX - b.left) / b.width - .5]; });
}
const flat = { fold: 0, band: 0, bow: 0, wide: 1, lift: 0, pull: 0, slip: 0, rot: 0, prot: 0, sheet: 1, alpha: 1, drop: 0, wind: 1 };

/* ---------- moving between screens ---------- */
function show(v) { $$('.v').forEach(e => { const on = e.dataset.v === v; e.classList.toggle('on', on); e.inert = !on; }); closeSheets(); if (v === 'list' || v === 'closed') { rib.on = false; if (parcel) to(parcel.s, { alpha: 0, sheet: 0, pscale: 0 }, .25); } }
let lastFocus; const sheet = id => { lastFocus = document.activeElement; closeSheets(); $(id).classList.add('on'); $('#scrim').classList.add('on'); $(id).querySelector('button,a[href]')?.focus({ preventScroll: true }); };
function closeSheets() { $$('.sheet').forEach(e => e.classList.remove('on')); $('#scrim').classList.remove('on'); }
function oops(t, s) { $('#ot').textContent = t; $('#os').textContent = s; sheet('#oops'); }
const BOW = c => `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="${c}" stroke="rgba(0,0,0,.22)" stroke-width="1"><path d="M50 46C36 20 10 26 15 42C19 54 38 53 50 46ZM50 46C64 20 90 26 85 42C81 54 62 53 50 46Z"/><path d="M46 48L26 84L36 82L41 90L53 50ZM54 48L74 84L64 82L59 90L47 50Z"/><circle cx="50" cy="47" r="7"/></g></svg>`;

async function openList(quiet) {
  readLink(); if (!slug || !config.supabaseUrl) return show('closed'); if (!quiet) show('load');
  try { list = await rpc('open_list', { p_slug: slug, p_key: key }); } catch { show(list ? 'list' : 'closed'); return oops('No connection', 'The list could not be loaded. Check your connection and try again.'); }
  if (!list) return show('closed'); drawList(); show('list');
  try { const k = 'counted.' + slug + (key || ''); if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); rpc('count_open', { p_slug: slug, p_key: key }).catch(() => { }); } } catch { }
}
function drawList() {
  document.title = list.name + '\'s wishes'; $('#name').textContent = list.name; $('#occasion').textContent = list.occasion || ''; $('#empty').hidden = list.wishes.length > 0;
  const mine = store.all.filter(g => g.slug === slug), grid = $('#grid'); grid.replaceChildren(...list.wishes.map(w => {
    const li = document.createElement('li'), b = document.createElement('button'), tile = document.createElement('span'), t = document.createElement('b'), p = document.createElement('span'), own = mine.find(g => g.wish === w.id && g.tied), taken = w.state === 'taken';
    tile.className = 'tile' + (taken ? ' taken' : ''); p.className = 'p'; if (taken) { const c = PAPERS[w.ribbon]?.ribbon || '#dd1026'; tile.style.setProperty('--r', c); tile.innerHTML = BOW(c); } else if (w.photo) { const i = new Image(); i.src = w.photo; i.alt = ''; i.loading = 'lazy'; i.onerror = () => i.remove(); tile.append(i); }
    t.textContent = taken ? (own ? 'From you' : 'Taken') : w.title; p.textContent = taken ? w.title : w.state === 'busy' ? 'Someone is buying this' : money(w); b.disabled = taken; b.append(tile, t, p); b.onclick = () => openWish(w); li.append(b); return li; }));
  const box = $('#mine'); box.replaceChildren(); for (const g of mine) { const d = document.createElement('div'), x = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'), a = document.createElement('button'); b.textContent = g.title; s.className = 'soft'; x.append(b, s); d.append(x, a); box.append(d);
    if (!g.tied) { s.textContent = 'Did you buy it?'; a.textContent = 'Add a ribbon'; a.onclick = () => resume(g); } else { s.textContent = 'Your ribbon is on it.'; a.textContent = 'Undo'; a.onclick = () => undo(g); }
    rpc('gift_status', { p_gift: g.gift, p_secret: g.secret }).then(r => { if (!r) { store.drop(g.gift); d.remove(); } else if (r.state === 'untied') { a.remove(); s.textContent = r.thanked ? list.name + ' opened it and says thank you.' : list.name + ' has opened it.'; } }).catch(() => { }); }
  $('#getapp').hidden = !config.appStoreUrl; $('#getapp').href = config.appStoreUrl || '#';
}
async function undo(g) { $('#at').textContent = 'Undo this gift?'; $('#as').textContent = 'Use this if the order was cancelled. The wish opens for others again.'; $('#yes').textContent = 'Yes, undo it'; $('#again').hidden = true; $('#no').textContent = 'Keep the ribbon'; $('#yes').onclick = async () => { try { await rpc('cancel_gift', { p_gift: g.gift, p_secret: g.secret }); store.drop(g.gift); } catch { } closeSheets(); openList(true); }; $('#no').onclick = closeSheets; sheet('#ask'); }

async function openWish(w) {
  wish = w; $('#wname').textContent = w.title; $('#wopt').textContent = [w.shop, details(w)].filter(Boolean).join(', '); $('#wprice').textContent = money(w); $('#wnote').textContent = w.note || ''; const b = $('#buy'), u = $('#wunder'); b.disabled = false;
  if (w.state === 'busy' && !store.all.some(g => g.wish === w.id)) { b.disabled = true; b.textContent = 'Someone is buying this'; u.textContent = 'If they change their mind it opens again within 30 minutes.'; }
  else if (!waysFor(w).length) { b.disabled = true; b.textContent = 'Not ready yet'; u.textContent = `${shop(w)} has no gift cards, and ${list.name} has not added a delivery code.`; }
  else { b.textContent = 'Buy at ' + shop(w); u.textContent = 'You pay the shop, never Untie.' + ((list.ways || []).includes('home') || list.as === 'friend' ? '' : ` ${list.name}'s home address stays hidden.`); }
  const look = $('#look'), web = /^https?:\/\//.test(w.url || ''); look.hidden = !web; look.textContent = 'See it at ' + shop(w); if (web) look.href = w.url;
  show('wish'); rib.on = false; if (parcel) { const s = parcel.s; set(s, { ...flat, tuck: 1, sheet: 1, size: M() * .4, x: 0, y: H * .15, z: 55, pscale: .74 }); parcel.setPaperNow('red'); await photo(w); to(s, { size: M() * .46, lift: .55, pscale: 1.18 }, 1.05, 'out', .05); to(s, { tuck: 0 }, 1.15, 'inout', .15); }
}
let shown = null; async function photo(w) { if (!parcel || shown === w.id) return; parcel.setProduct(blank, blank); if (!w.photo) return; try { const t = await loadPhoto(w.photo); if (wish?.id === w.id) { parcel.setProduct(t.tex, t.shade); shown = w.id; } } catch { } }

/* ---------- buying ---------- */
// home: a friend sends it to her door. code: a stranger writes her pickup code. self: a friend brings it. card: the shop's own gift card, so she orders it herself.
const host = u => { try { return new URL(u).hostname; } catch { return ''; } }, NO_CARD = /(^|\.)temu\.com$/, waysFor = w => (list.ways || []).filter(x => x !== 'card' || !NO_CARD.test(host(w.url)));
const cardPage = u => { const h = host(u); return /(^|\.)amazon\.ca$/.test(h) || h === 'a.co' ? 'https://www.amazon.ca/dp/B004M5HIQI' : h ? 'https://' + h : '#'; };
const an = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
const WAYS = { home: () => [`Send it to ${list.name}'s home`, 'You see the address next.'], code: () => [`Send it to ${list.name}'s pickup point`, 'You write a code as the address.'], self: () => ['Bring it yourself', 'Order it to your place, then hand it over.'], card: () => [`Send ${an(shop(wish))} gift card`, `${list.name} orders it with the card.`] };
let offer = null, to_ = null;
$('#buy').onclick = () => buy(uuid());
async function buy(secret) {
  const b = $('#buy'); b.disabled = true; let r; try { r = await rpc('hold_wish', { p_slug: slug, p_key: key, p_wish: wish.id, p_secret: secret }); } catch { b.disabled = false; return oops('No connection', 'We could not hold this wish for you. Try again in a moment.'); } b.disabled = false;
  if (r.error) { const m = { taken: ['Someone was faster', 'Another person is buying this one. Pick something else, or check again in 30 minutes.'], gone: ['It left the list', list.name + ' has just removed this wish.'], no_link: ['No shop link', 'This wish has no link to a shop. Ask ' + list.name + ' where it can be bought.'], too_many: ['Three at a time', 'You are already holding three wishes. Finish or let go of one first.'], closed: ['This list is closed', 'Ask for a new link.'] }[r.error] || ['Something went wrong', 'Try again in a moment.']; oops(...m); return openListLater(); }
  store.all.filter(g => g.secret === secret).forEach(g => store.drop(g.gift)); offer = r; hold = { gift: r.gift, secret, wish: wish.id, title: wish.title, slug, url: r.url }; store.put(hold); list.ways = r.ways; const ways = waysFor({ ...wish, url: r.url }); if (ways.length === 1) go(ways[0], true); else how(ways);
}
function how(ways) {
  $('#ht').textContent = `How will it reach ${list.name}?`; $('#hs').textContent = 'It is held for you for 30 minutes.';
  $('#ways').replaceChildren(...ways.map(w => { const [t, d] = WAYS[w](), b = document.createElement('button'), x = document.createElement('span'), h = document.createElement('b'), p = document.createElement('span'); b.type = 'button'; b.dataset.way = w; h.textContent = t; p.className = 'soft'; p.textContent = d; x.append(h, p); b.append(x); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'); b.onclick = () => go(w); return b; })); sheet('#how');
}
$('#other').onclick = () => how(waysFor({ ...wish, url: offer.url }));
function go(way, only) {
  hold.way = way; store.put(hold); to_ = way === 'home' ? offer.home : null; const S = shop(wish), pick = details(wish) ? `Choose ${details(wish).replace(/(\d) (?=\w)/g, '$1\u00a0')}. ` : '', o = $('#open'), safe = /^https?:\/\//.test(offer.url) ? offer.url : '#';
  $('#other').hidden = !!only; $('#kinds').hidden = true; $('#lines').replaceChildren(); $('#hint').textContent = ''; o.textContent = 'Open ' + S; o.href = hold.open = way === 'card' ? cardPage(offer.url) : safe; $('#holdline').textContent = 'Come back here after you pay.';
  if (way === 'home') { $('#st').textContent = 'It\'s yours to buy'; $('#ss').textContent = `${pick}At ${S}, use this as the delivery address.`; const h = offer.home; lines([['Name', h.name], ['Street', h.street], ['Unit', h.unit], ['City', h.city], ['Province', h.province], ['Postal code', h.postal]]); $('#hint').textContent = `This is ${list.name}'s home. Use it only for this gift. For phone and email, use your own.`; }
  if (way === 'code') { $('#st').textContent = 'It\'s yours to buy'; $('#ss').textContent = `${pick}At ${S}, use this as the delivery address.`; deliver(offer.codes); }
  if (way === 'self') { $('#st').textContent = 'Bring it yourself'; $('#ss').textContent = `${pick}At ${S}, use your own address. Then hand the gift to ${list.name}.`; }
  if (way === 'card') { $('#st').textContent = `Get ${an(S)} gift card`; $('#ss').textContent = `${wish.price == null ? 'Choose the amount' : `Make it ${money(wish)}, plus a little for tax and delivery`}. Have it sent to your own email, then come back with the code.`; $('#hint').textContent = `Buy it only on ${S}'s own site. Untie never takes a payment.`; }
  sheet('#ship');
}
const openListLater = () => rpc('open_list', { p_slug: slug, p_key: key }).then(l => { if (l) { list = l; drawList(); } }).catch(() => { });
// An address line by line, in the order a shop's form asks for it. A tap copies one line.
function lines(all) {
  const rows = all.filter(r => r[1]); $('#lines').replaceChildren(...rows.map(([k, v]) => { const b = document.createElement('button'), a = document.createElement('span'), t = document.createElement('b'), i = document.createElement('i'); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-label', `Copy ${k.toLowerCase()}, ${v}`); a.textContent = k; t.textContent = v; i.textContent = 'Copy'; b.append(a, t, i); b.onclick = async () => { $$('#lines i').forEach(x => x.textContent = 'Copy'); try { await navigator.clipboard.writeText(v); i.textContent = 'Copied'; } catch { getSelection().selectAllChildren(t); i.textContent = 'Selected'; } }; return b; }));
}
const KIND = { counter: 'Pickup counter', post: 'Post office' };
function deliver(codes) {
  const kinds = $('#kinds'), draw = c => {
    to_ = c.kind === 'counter' ? { ...c, unit: c.code } : { ...c, street: c.code, unit: c.street };
    lines([['Name', c.name], ...(c.kind === 'counter' ? [['Street', c.street], ['Unit', c.code]] : [['Address', c.code], ['Line 2', c.street]]), ['City', c.city], ['Province', c.province], ['Postal code', c.postal]]);
    kinds.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === c.kind));
    $('#hint').textContent = codes.length > 1 ? 'If the shop refuses one, use the other. For phone and email, use your own.' : 'This is a pickup point, not a home. For phone and email, use your own.';
  };
  kinds.hidden = codes.length < 2; kinds.replaceChildren(...codes.map(c => { const b = document.createElement('button'); b.type = 'button'; b.dataset.kind = c.kind; b.textContent = KIND[c.kind]; b.onclick = () => draw(c); return b; })); draw(codes[0]);
}
$('#open').addEventListener('click', e => { if (app_) { e.preventDefault(); const t = to_ && { name: to_.name, street: to_.street, unit: to_.unit, city: to_.city, province: to_.province, postal: to_.postal }; return say({ shop: { url: hold.open, name: shop(wish), to: t, card: hold.way === 'card' } }); } away = true; setTimeout(() => { if (away && !document.hidden) askBought(); }, 1500); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && away) askBought(); });
function askBought() { if (!hold) return; away = false; const card = hold.way === 'card'; $('#at').textContent = card ? 'Do you have the card?' : 'Did you buy it?'; $('#as').textContent = card ? 'The shop emails you a code. It can take a few minutes.' : hold.title; $('#yes').textContent = card ? 'Yes, add the code' : 'Yes, add a ribbon'; $('#again').hidden = false; $('#no').textContent = 'No, let someone else have it'; $('#yes').onclick = card ? addCard : ribbon; $('#again').onclick = () => { if (app_) { closeSheets(); return $('#open').click(); } away = true; window.open(hold.open || hold.url, '_blank', 'noopener'); }; $('#no').onclick = async () => { const h = hold; hold = null; store.drop(h.gift); try { await rpc('cancel_gift', { p_gift: h.gift, p_secret: h.secret }); } catch { } openList(true); }; sheet('#ask'); }
async function resume(g) { hold = g; wish = list.wishes.find(w => w.id === g.wish) || { id: g.wish, title: g.title }; if (!g.way) { const w = wish; await openWish(w); return buy(g.secret); } if (g.way === 'card') return addCard(); ribbon(); }
// the code stays in this page's memory until the ribbon is tied, never in the browser's storage
let giftCard = null; function addCard() { $('#cs').textContent = `Only ${list.name} can see it, and only after pulling the ribbon.`; $('#cbad').textContent = ''; $('#code').value = giftCard?.code || ''; $('#pin').value = giftCard?.pin || ''; sheet('#card'); $('#code').focus({ preventScroll: true }); }
$('#cform').oninput = () => $('#cbad').textContent = ''; $('#cform').addEventListener('focusout', () => { app.scrollTop = 0; scrollTo(0, 0); });
$('#cform').onsubmit = e => { e.preventDefault(); const code = $('#code').value.trim(), pin = $('#pin').value.trim(); if (!/^[a-z0-9][a-z0-9 -]{5,39}$/i.test(code)) return $('#cbad').textContent = /[:/.]/.test(code) ? 'That looks like a link. Open it and copy the code inside.' : 'That doesn\'t look like a gift card code.'; if (!/^[a-z0-9]{0,12}$/i.test(pin)) return $('#cbad').textContent = 'Check the PIN. It has only letters and numbers.'; giftCard = { code, pin }; ribbon(); };

// inside the app: bought() when the shop's own page says the order went through, back() when the shop is closed
const sees = () => list.surprise ? `${list.name} knows that something is coming.` : `${list.name} knows you bought it.`;
async function bought() { if (!hold || hold.auto || hold.way === 'card') return; try { const r = await rpc('tie_ribbon', { p_gift: hold.gift, p_secret: hold.secret, p_ribbon: 'red', p_way: hold.way || 'code' }); if (r?.ok) { hold.auto = true; store.put({ ...hold, tied: true }); say({ told: sees() }); } } catch { say({ told: 'Add a ribbon to mark it on the list.' }); } }
function back(found) { if (!hold) return; away = false; if (hold.auto || (found && hold.way !== 'card')) return ribbon(); if (found) return addCard(); askBought(); }

/* ---------- the ribbon ---------- */
function ribbon() {
  show('ribbon'); $('#rt').textContent = 'Add a ribbon'; $('#rs').textContent = hold?.auto ? sees() : list.surprise ? `This tells ${list.name}'s list it's taken.` : `${list.name} sees what you bought, your name and your note.`; $('#skip').hidden = !hold?.auto; $('#rs').style.opacity = 1; $('#ctl').classList.remove('off'); $('#done').classList.add('off'); $('#slide').value = 0; $('.slide span').style.opacity = 1; const d = new Date(), iso = n => { const x = new Date(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }; $('#arrives').min = iso(0); $('#arrives').max = iso(120); $('.date').hidden = hold?.way === 'card'; $('.pair').classList.toggle('one', hold?.way === 'card'); $('.date span').textContent = hold?.way === 'self' ? 'You give it' : 'Arrives';
  Object.assign(rib, { on: true, target: 0, cur: 0, finished: false, at: clock.t + .7 }); pick('red'); if (parcel) { photo(wish); to(parcel.s, { ...flat, tuck: 0, x: 0, y: H * .15, z: 50, size: M() * .42, lift: .15, pscale: .98 }, .9); }
}
$('#papers').innerHTML = Object.entries(PAPERS).map(([k, p]) => `<button data-p="${k}" aria-label="${p.name} ribbon"><i style="background:${p.ribbon}"></i></button>`).join(''); let colour = 'red';
function pick(n) { colour = n; parcel?.setPaperNow(n); $$('#papers button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === n)); app.style.setProperty('--rib', PAPERS[n].ribbon); } $('#papers').onclick = e => { const n = e.target.closest('button')?.dataset.p; if (n) pick(n); };
$('#slide').oninput = e => { rib.target = e.target.value / 1000; $('.slide span').style.opacity = 1 - rib.target * 3; if (rib.target > .985) tied(); };
$('#slide').onchange = e => { if (rib.finished) return; if (rib.target > .6) { e.target.value = 1000; return tied(); } rib.target = 0; const v = +e.target.value, t0 = performance.now(), b = () => { const k = clamp((performance.now() - t0) / 350); e.target.value = v * (1 - E.out(k)); if (k < 1 && !rib.finished && !rib.target) requestAnimationFrame(b); }; b(); $('.slide span').style.opacity = 1; };
async function tied() {
  if (rib.finished) return; rib.finished = true; rib.target = 1; $('#ctl').classList.add('off'); navigator.vibrate?.([12, 40, 18]); let r = null;
  try { r = await rpc('tie_ribbon', { p_gift: hold.gift, p_secret: hold.secret, p_ribbon: colour, p_note: $('#note').value, p_from: $('#from').value, p_arrives: hold.way === 'card' ? null : $('#arrives').value || null, p_way: hold.way || 'code', p_card: hold.way === 'card' ? giftCard?.code ?? null : null, p_pin: hold.way === 'card' ? giftCard?.pin || null : null }); } catch { }
  if (!r?.ok) { rib.finished = false; rib.target = 0; $('#slide').value = 0; $('.slide span').style.opacity = 1; $('#ctl').classList.remove('off'); return r?.error === 'card' ? addCard() : r?.error ? oops('The hold ran out', `Someone else took this wish while you were away. If you have already paid, tell ${list.name}'s friends so it isn't bought twice.`) : oops('No connection', 'The ribbon is not tied yet. Try again in a moment.'); }
  const viaCard = hold.way === 'card'; store.put({ ...hold, tied: true }); hold = null; giftCard = null; await new Promise(f => setTimeout(f, calm ? 0 : 700)); if (parcel) to(parcel.s, { size: M() * .64, y: H * .1 }, .9, 'spring'); $('#rt').textContent = ''; $('#rs').style.opacity = 0; $('#dt').textContent = 'Beautiful'; $('#ds').textContent = viaCard ? `${list.name} gets the card by pulling the ribbon.` : list.surprise ? `${list.name} will see that a gift is coming, not which one.` : `${list.name} can see it now.`; await new Promise(f => setTimeout(f, calm ? 0 : 450)); $('#done').classList.remove('off');
}
$$('[data-back]').forEach(b => b.onclick = () => openList(true)); $('#ok').onclick = closeSheets; $('#scrim').onclick = () => { if (!$('#ask').classList.contains('on')) closeSheets(); };
addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheets(); lastFocus?.focus?.(); } });
addEventListener('hashchange', () => openList()); new ResizeObserver(size).observe(app); size(); openList();
window.__buyer = { stage, rib, bought, back };
