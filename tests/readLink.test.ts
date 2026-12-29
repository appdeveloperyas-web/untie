import test from 'node:test'; import assert from 'node:assert/strict';
import { parsePage, price, shopName, firstUrl, merge, decode } from '../src/lib/readLink.ts';
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
test('prices in the ways shops write them', () => {
  for (const [a, b] of [['$1,299.00', 1299], ['1.299,00 €', 1299], ['48', 48], ['CA$ 48.50', 48.5], ['48,5', 48.5], ['1,299', 1299], [12.345, 12.35], ['free', undefined], [0, undefined]] as const) assert.equal(price(a), b, String(a));
});
test('a shop with product data (offers list, image list)', () => {
  const f = parsePage(`<title>Swirl Vase | Nordhem</title><meta property="og:site_name" content="Nordhem">${ld({ '@graph': [{ '@type': 'BreadcrumbList' }, { '@type': ['Product'], name: 'Swirl Vase &amp; Tray', image: ['//cdn.nordhem.test/v.jpg'], color: 'Cobalt', offers: [{ '@type': 'Offer', price: '48.00', priceCurrency: 'CAD' }] }] })}`, 'https://www.nordhem.test/p/1');
  assert.deepEqual(f, { shop: 'Nordhem', title: 'Swirl Vase & Tray', image: 'https://cdn.nordhem.test/v.jpg', price: 48, currency: 'CAD', colour: 'Cobalt', size: undefined });
});
test('a product group takes the price from a variant', () => {
  const f = parsePage(ld({ '@type': 'ProductGroup', name: 'Hoodie', hasVariant: [{ '@type': 'Product', size: 'M', color: 'Red', image: { url: 'https://a.test/i.jpg' }, offers: { price: 70, priceCurrency: 'USD' } }] }), 'https://shop.a.test/x');
  assert.equal(f.price, 70); assert.equal(f.size, 'M'); assert.equal(f.image, 'https://a.test/i.jpg');
});
test('a shop with only social tags', () => {
  const f = parsePage(`<meta content='Wool scarf - Simons' property='og:title'><meta property=og:image content=https://i.test/s.jpg><meta property="product:price:amount" content="150.00"><meta property="product:price:currency" content="CAD">`, 'https://www.simons.ca/en/scarf');
  assert.equal(f.title, 'Wool scarf'); assert.equal(f.price, 150); assert.equal(f.shop, 'Simons'); assert.equal(f.currency, 'CAD');
});
test('an Amazon page', () => {
  const f = parsePage(`<title>Amazon.ca : Lamp</title><span id="productTitle" class="a">  Mushroom Lamp, 34 cm </span><span class="a-price priceToPay"><span class="a-offscreen">$64.99</span></span><img id="landingImage" data-old-hires="https://m.media.test/l.jpg" src="https://m.media.test/s.jpg">`, 'https://www.amazon.ca/dp/B000');
  assert.deepEqual([f.title, f.price, f.currency, f.image, f.shop], ['Mushroom Lamp, 34 cm', 64.99, 'CAD', 'https://m.media.test/l.jpg', 'Amazon']);
});
test('a bot check or an empty shell is never saved as a product', () => {
  assert.equal(parsePage('<title>Robot or human?</title><p>Activate and hold the button</p>', 'https://www.walmart.ca/x').blocked, true);
  assert.equal(parsePage('<div id="app"></div>', 'https://ca.shein.com/x').blocked, true);
});
test('what the hidden page view hands back is understood', () => {
  const f = parsePage(`<title>x</title><meta name="x-untie-title" content="Red dress"><meta name="x-untie-price" content="CA$ 23.50"><meta name="x-untie-image" content="https://img.test/d.webp">`, 'https://ca.shein.com/x');
  assert.deepEqual([f.title, f.price, f.currency, f.shop], ['Red dress', 23.5, 'CAD', 'Shein']);
});
test('small helpers', () => {
  assert.equal(firstUrl('Look at this! https://a.co/d/abc123. Nice'), 'https://a.co/d/abc123'); assert.equal(shopName('https://a.co/d/x'), 'Amazon'); assert.equal(shopName('https://www.uniqlo.co.uk/x'), 'Uniqlo');
  assert.equal(decode('Caf&eacute; &#39;n&#x27; tea'), 'Café \'n\' tea'); assert.deepEqual(merge({ title: 'A' }, { title: 'B', price: 3, blocked: true }), { title: 'A', price: 3, blocked: false });
});
