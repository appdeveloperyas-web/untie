// Reads a shop's page: name, price, photo, colour and size. Pure text in, plain object out, so it can be tested.
import type { Found } from './types';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', trade: '™', reg: '®' };
export const decode = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();

export function price(v: unknown): number | undefined {
  if (typeof v === 'number') return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : undefined;
  let s = String(v ?? '').replace(/[^\d.,]/g, ''); if (!/\d/.test(s)) return undefined;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c > d) s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else s = s.replace(/,/g, '');
  const n = parseFloat(s); return isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : undefined;
}
const code = (v: unknown) => { const s = String(v ?? '').trim().toUpperCase(); return /^[A-Z]{3}$/.test(s) ? s : undefined; };
const symbol = (s: string) => /CA\$|C\$|CAD/i.test(s) ? 'CAD' : /US\$|USD/i.test(s) ? 'USD' : /€|EUR/i.test(s) ? 'EUR' : /£|GBP/i.test(s) ? 'GBP' : undefined;

function metas(html: string) {
  const m: Record<string, string | undefined> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a: Record<string, string> = {}; for (const x of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s">]+))/g)) a[x[1].toLowerCase()] = x[2] ?? x[3] ?? x[4] ?? '';
    const k = (a.property || a.name || a.itemprop || '').toLowerCase(); if (k && a.content && !(k in m)) m[k] = decode(a.content);
  }
  return m;
}
type J = Record<string, any>;
function products(html: string): J[] {
  const out: J[] = []; const walk = (x: any, depth = 0) => { if (!x || typeof x !== 'object' || depth > 7) return; if (Array.isArray(x)) return x.forEach(y => walk(y, depth + 1)); const t = ([] as string[]).concat(x['@type'] ?? []).map(String); if (t.some(y => /(^|\/)(Product|ProductGroup|IndividualProduct|ProductModel)$/i.test(y))) out.push(x); for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item', 'hasVariant']) walk(x[k], depth + 1); };
  for (const s of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) { const t = s[1].replace(/^\s*(<!--|\/\*<!\[CDATA\[\*\/|\/\/<!\[CDATA\[)/, '').replace(/(-->|\/\*\]\]>\*\/|\/\/\]\]>)\s*$/, '').trim(); try { walk(JSON.parse(t)); } catch { try { walk(JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' '))); } catch { } } }
  return out;
}
const str = (v: any): string | undefined => typeof v === 'string' ? decode(v) || undefined : Array.isArray(v) ? str(v[0]) : v && typeof v === 'object' ? str(v.name ?? v['@value']) : undefined;
const image = (v: any): string | undefined => typeof v === 'string' ? v : Array.isArray(v) ? image(v[0]) : v && typeof v === 'object' ? image(v.url ?? v.contentUrl) : undefined;
function offer(o: any): { price?: number; currency?: string } {
  if (!o) return {}; if (Array.isArray(o)) { for (const x of o) { const r = offer(x); if (r.price) return r; } return {}; }
  const spec = Array.isArray(o.priceSpecification) ? o.priceSpecification[0] : o.priceSpecification;
  return { price: price(o.price ?? o.lowPrice ?? spec?.price) ?? offer(o.offers).price, currency: code(o.priceCurrency ?? spec?.priceCurrency) ?? offer(o.offers).currency };
}
const WALL = /robot or human|are you a (human|robot)|just a moment|access denied|attention required|verify (you are|you're) (a )?human|pardon our interruption|captcha|security check|bot verification|request unsuccessful/i;

export function shopName(url: string, site?: string) {
  let h = ''; try { h = new URL(url).hostname.replace(/^(www|m|shop|store|en|ca|us|fr)\./, ''); } catch { return site || ''; }
  const known: Record<string, string> = { amazon: 'Amazon', temu: 'Temu', shein: 'Shein', aliexpress: 'AliExpress', etsy: 'Etsy', walmart: 'Walmart', ikea: 'IKEA', hm: 'H&M', ebay: 'eBay', bestbuy: 'Best Buy', sephora: 'Sephora', zara: 'Zara', target: 'Target', indigo: 'Indigo', simons: 'Simons', uniqlo: 'Uniqlo', nike: 'Nike', adidas: 'adidas', apple: 'Apple' };
  const p = h.split('.'), base = p.length > 2 && /^(co|com)$/.test(p[p.length - 2]) ? p[p.length - 3] : p[Math.max(0, p.length - 2)]; if (h === 'a.co' || h === 'amzn.to' || h === 'amzn.asia') return 'Amazon';
  if (known[base]) return known[base]; if (site && site.length <= 40 && !/[|:]/.test(site)) return site; return base ? base[0].toUpperCase() + base.slice(1) : '';
}
function cleanTitle(t: string | undefined, shop: string, site?: string) {
  if (!t) return undefined; let s = t.replace(/^Amazon\.[a-z.]+\s*:\s*/i, '');
  for (const n of [site, shop].filter(Boolean) as string[]) { const e = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); s = s.replace(new RegExp(`\\s*[|:–—-]\\s*${e}(\\.\\w+)*\\s*(Canada|CA|US|USA)?\\s*$`, 'i'), ''); }
  s = s.trim(); return s ? (s.length > 120 ? s.slice(0, 117).replace(/\s+\S*$/, '') + '…' : s) : undefined;
}

export function parsePage(html: string, url: string): Found {
  const m = metas(html), title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ''), P = products(html), site = m['og:site_name'], shop = shopName(url, site);
  if ((WALL.test(title) || (html.length < 9000 && WALL.test(html))) && !P.length) return { shop, blocked: true };
  const pick = <T,>(f: (p: J) => T | undefined) => { for (const p of P) { const v = f(p); if (v !== undefined) return v; } return undefined; };
  const off = pick(p => { const o = offer(p.offers); return o.price ? o : undefined; }) ?? {};
  const azText = (re: RegExp) => { const x = html.match(re)?.[1]; return x ? decode(x.replace(/<[^>]+>/g, ' ')) : undefined; }, amazon = shop === 'Amazon';
  const azPrice = amazon ? azText(/class="[^"]*(?:priceToPay|apexPriceToPay)[\s\S]{0,300}?class="a-offscreen">([^<]+)</i) ?? azText(/class="a-offscreen">([^<]*\d[^<]*)</i) : undefined;
  const visible = m['x-untie-price'];
  let img = image(pick(p => image(p.image))) ?? (amazon ? html.match(/data-old-hires="(https:[^"]+)"/i)?.[1] ?? html.match(/id="landingImage"[^>]*\ssrc="(https:[^"]+)"/i)?.[1] : undefined) ?? m['og:image:secure_url'] ?? m['og:image'] ?? m['twitter:image'] ?? m['twitter:image:src'] ?? m['x-untie-image'];
  if (img) { try { img = new URL(decode(img), url).href.replace(/^http:/, 'https:'); } catch { img = undefined; } }
  const name = cleanTitle((amazon ? azText(/id="productTitle"[^>]*>([\s\S]*?)</i) : undefined) ?? pick(p => str(p.name)) ?? m['og:title'] ?? m['twitter:title'] ?? m['x-untie-title'] ?? title, shop, site);
  const found: Found = {
    shop, title: name, image: img,
    price: off.price ?? price(azPrice) ?? price(m['product:price:amount'] ?? m['og:price:amount'] ?? m['product:sale_price:amount'] ?? m['price'] ?? m['twitter:data1']?.match(/^[^a-z]*[\d.,]+/i)?.[0]) ?? price(visible),
    currency: off.currency ?? code(m['product:price:currency'] ?? m['og:price:currency'] ?? m['pricecurrency']) ?? (azPrice ? symbol(azPrice) ?? (/\.ca(\/|$)/.test(url) ? 'CAD' : /\.com(\/|$)/.test(url) ? 'USD' : undefined) : undefined) ?? (visible ? symbol(visible) : undefined),
    colour: pick(p => str(p.color)), size: pick(p => str(p.size)),
  };
  if (!found.title && !found.image && !found.price) found.blocked = true;
  return found;
}
export const firstUrl = (t?: string | null) => t?.match(/https?:\/\/[^\s"'<>]+/i)?.[0].replace(/[).,!?]+$/, '') ?? '';
export const complete = (f: Found) => !!(f.title && f.price && f.image);
export const merge = (a: Found, b: Found): Found => ({ ...b, ...Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== '')), blocked: !!(a.blocked && b.blocked) });

// Runs inside a real page (hidden web view) after the shop's own scripts have drawn it, and hands back a small copy.
export const COLLECT = `(function(){function go(){try{var o='<title>'+document.title.replace(/</g,'')+'</title>';document.querySelectorAll('meta[property],meta[name],meta[itemprop]').forEach(function(m){if(/og:|product:|twitter:|price|image/i.test((m.getAttribute('property')||m.getAttribute('name')||m.getAttribute('itemprop')||'')))o+=m.outerHTML});document.querySelectorAll('script[type="application/ld+json"]').forEach(function(s){if(s.textContent.length<300000)o+=s.outerHTML});
var e=function(k,v){if(v)o+='<meta name="x-untie-'+k+'" content="'+String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'">'};var h=document.querySelector('h1');e('title',h&&h.innerText);
var best=null,area=0;document.querySelectorAll('img').forEach(function(i){var r=i.getBoundingClientRect(),a=Math.min(r.width,600)*Math.min(r.height,600);if(r.top<1200&&a>area&&/^https/.test(i.currentSrc||i.src)){area=a;best=i}});if(area>20000)e('image',best.currentSrc||best.src);
var c=null,s=0;document.querySelectorAll('span,div,p,strong,b,ins').forEach(function(n){if(n.children.length>4)return;var t=(n.innerText||'').trim();if(t.length>22||!/^(CA|US|C|A)?\\s?[$€£]\\s?\\d[\\d.,]*|\\d[\\d.,]*\\s?[$€£]$/.test(t))return;var r=n.getBoundingClientRect(),st=getComputedStyle(n);if(r.width<1||r.top<0||r.top>1400||/line-through/.test(st.textDecorationLine))return;var f=parseFloat(st.fontSize)-r.top/400;if(f>s){s=f;c=t}});e('price',c);
window.ReactNativeWebView.postMessage(JSON.stringify({page:o,url:location.href}))}catch(x){window.ReactNativeWebView.postMessage(JSON.stringify({page:'',url:location.href}))}}setTimeout(go,1800)})();true;`;
