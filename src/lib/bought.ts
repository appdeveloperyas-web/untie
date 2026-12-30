// Runs inside the shop's page when it is open in the app. It answers one question: is this the page that says the order went through?
// It works on the phone. Only the answer leaves the page: no text, no address, nothing that was typed.
// Kept as text, because the app's engine does not keep the source of its functions.
export const LOOK = String.raw`function look(href, text, start) {
  var u, s; try { u = new URL(href); s = new URL(start); } catch (e) { return 'shop'; }
  if (u.host === s.host && u.pathname === s.pathname) return 'shop';
  var path = u.pathname.toLowerCase(), t = String(text || '').replace(/\s+/g, ' ').toLowerCase().slice(0, 12000);
  if (/(your-?orders|order-?history|order-?list|\/orders?\/?$|\/account|\/help|\/returns?\b|track)/.test(path) && !/thank/.test(path)) return 'shop';
  var url = /(thank[-_]?you|thanks\b|order[-_\/]?(received|confirm(ed|ation)|success(ful)?|completed?|placed)|(pay(ment)?|checkout|purchase)[-_\/]?(success(ful)?|succeed(ed)?|completed?|confirm(ed|ation)|result))/.test(path);
  var said = /(thank(s| you)[^.!?]{0,24} for (your|the) (order|purchase)|your (order|purchase) (has been|is|was) (placed|confirmed|received|complete|successful)|order (placed|confirmed|received),? (thanks|thank you)|(thanks|thank you)[^.?]{0,40}your order (is|has been) |(order|payment) (was |is )?successful|we('ve| have)? received your (order|payment)|merci (pour|de) votre (commande|achat)|votre commande (a été|est) (passée|confirmée|reçue|enregistrée)|commande passée,? merci)/.test(t);
  var number = /(order|confirmation|commande)( number| no\.?| id| is|:|\s?#|\s?n[o°]\.?)+[: #]*[a-z0-9-]*\d[a-z0-9-]{3,}/.test(t) || /numéro de (la )?commande/.test(t);
  var asking = /(place (your |my |the )?order|pay now|complete (my |your )?(order|purchase)|submit order|passer la commande|payer maintenant)/.test(t);
  if (url && said) return 'bought';
  if ((url || said) && number && !asking) return 'likely';
  if (/checkout|\/buy\/|\/spc\b|\/pay(ment)?\b|shipping|\/(cart|bag|basket)\b/.test(path)) return 'checkout';
  return url && !asking ? 'maybe' : 'shop';
}`;
// 'likely' counts only after a checkout page was seen, so an old order that is opened again is not taken for a new one
export type Look = 'shop' | 'checkout' | 'maybe' | 'likely' | 'bought';
export const isBought = (now: Look, sawCheckout: boolean) => now === 'bought' || (now === 'likely' && sawCheckout);
// The shop view is not a web browser: before the checkout, a tapped link to another website opens outside the app. During the checkout a bank or a payment service may take over.
export const base = (u: string) => { try { const p = new URL(u).hostname.toLowerCase().split('.'); return p.slice(p.length > 2 && /^(co|com|net|org|gov|ac)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? -3 : -2).join('.'); } catch { return ''; } };
export const leaves = (to: string, from: string, tapped: boolean, sawCheckout: boolean) => tapped && !sawCheckout && !!base(from) && base(to) !== base(from) && !/checkout|pay/i.test(to);
export const watch = (start: string) => `(function(){if(window.__untie)return;window.__untie=1;${LOOK};var last='';function go(){try{var r=look(location.href,document.body?document.body.innerText:'',${JSON.stringify(start)});if(r!==last){last=r;window.ReactNativeWebView.postMessage(JSON.stringify({look:r}));}}catch(e){}}go();setInterval(go,1000);})();true;`;

// Puts the address into the shop's form when the buyer taps "Fill in the address". It never presses a button.
export type To = { name: string; street: string; unit: string; city: string; province: string; postal: string };
const FILL = String.raw`function fill(a) {
  var P = { ON: 'Ontario', QC: 'Quebec', BC: 'British Columbia', AB: 'Alberta', MB: 'Manitoba', SK: 'Saskatchewan', NS: 'Nova Scotia', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', PE: 'Prince Edward Island', YT: 'Yukon', NU: 'Nunavut', NT: 'Northwest Territories' };
  var parts = a.name.trim().split(/\s+/), last = parts.length > 1 ? parts.pop() : '', first = parts.join(' '), done = {}, n = 0;
  var want = [['address-line2', /address.?(line)?.?2|\bapt|apartment|\bunit\b|suite/, a.unit], ['address-line1', /address.?(line)?.?1|street|^address$|\baddress\b/, a.street], ['given-name', /first.?name|given.?name/, first], ['family-name', /last.?name|family.?name|surname/, last], ['address-level2', /\bcity\b|town|locality/, a.city], ['address-level1', /province|\bstate\b|region|\bzone\b/, a.province], ['postal-code', /postal|\bzip|post.?code/, a.postal], ['name', /full.?name|recipient|^name$/, a.name]];
  function set(el, v) {
    if (el.tagName === 'SELECT') { var o = [].slice.call(el.options).filter(function (o) { var x = o.value.toUpperCase(), y = o.text.trim().toUpperCase(); return x === v || x.slice(-3) === '-' + v || y === v || y === (P[v] || '').toUpperCase(); })[0]; if (!o) return false; v = o.value; }
    Object.getOwnPropertyDescriptor((el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement).prototype, 'value').set.call(el, v);
    ['input', 'change', 'blur'].forEach(function (k) { el.dispatchEvent(new Event(k, { bubbles: true })); }); return true;
  }
  [].slice.call(document.querySelectorAll('input,select')).forEach(function (el) {
    if (!el.offsetParent || el.disabled || el.readOnly || /^(hidden|email|tel|password|checkbox|radio|submit|button|search|number)$/.test(el.type)) return;
    var ac = (el.getAttribute('autocomplete') || '').toLowerCase(), key = ac.split(/\s+/).pop(), l = el.labels && el.labels[0] ? el.labels[0].innerText : '';
    if (/billing|^cc-|\bcc-/.test(ac)) return; if (key === 'street-address') key = 'address-line1';
    var hint = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), l].filter(Boolean).map(function (x) { return x.toLowerCase().trim(); }), hit = want.filter(function (w) { return w[0] === key; })[0];
    if (!hit && (!key || key === 'on' || key === 'off' || /[^a-z0-9-]/.test(key))) { if (hint.some(function (h) { return /billing|card|coupon|promo|search|e-?mail|phone/.test(h); })) return; hit = want.filter(function (w) { return hint.some(function (h) { return w[1].test(h); }); })[0]; }
    if (hit && hit[2] && !done[hit[0]] && set(el, hit[2])) { done[hit[0]] = 1; n++; }
  });
  return n;
}`;
export const fillIn = (to: To) => `(function(){try{${FILL};window.ReactNativeWebView.postMessage(JSON.stringify({filled:fill(${JSON.stringify(to)})}));}catch(e){window.ReactNativeWebView.postMessage('{"filled":0}');}})();true;`;
