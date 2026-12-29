import test from 'node:test'; import assert from 'node:assert/strict';
import { readCode, readHome } from '../src/lib/code.ts';
test('the address a pickup counter gives you', () => {
  const want = { kind: 'counter', name: 'Mina Rossi', code: 'PUDO 1234567', street: '146 Sumach St', city: 'Toronto', province: 'ON', postal: 'M5A 0P7' };
  for (const t of ['Mina Rossi\nPUDO 1234567\n146 Sumach St\nToronto ON M5A 0P7', 'Mina Rossi, PUDO #1234567, 146 Sumach St, Toronto, Ontario, M5A0P7, Canada', 'Mina Rossi\n146 Sumach St\nPUDO 1234567\nToronto, ON\nm5a 0p7', '  Mina Rossi  \n\nPUDO 1234567 146 Sumach St\nToronto  ON  M5A 0P7\nCanada'])
    assert.deepEqual(readCode(t).code, want, t);
});
test('the address Canada Post gives you', () => {
  assert.deepEqual(readCode('JOHN DOE\nPO BOX 99900 MJ 123 456\nRPO CANADA POST PL\nOTTAWA ON K1V 2R3').code, { kind: 'post', name: 'JOHN DOE', code: 'PO BOX 99900 MJ 123 456', street: 'RPO CANADA POST PL', city: 'OTTAWA', province: 'ON', postal: 'K1V 2R3' });
  assert.equal(readCode('Mina Rossi\nP.O. Box 104\nToronto ON M5V 2B2').code?.code, 'PO BOX 104');
  assert.equal(readCode('Mina Rossi\nPO Box 1435\nBuffalo NY 14201').code?.postal, '14201');
});
test('an ordinary address is refused, and so is half a code', () => {
  for (const t of ['Mina Rossi\n5 Home Street\nToronto ON M5V 1A1', '5 Home Street, Toronto ON M5V 1A1', 'Mina Rossi\nUnit 1234567\n5 Home Street\nToronto ON M5V 1A1']) assert.match(readCode(t).why!, /never a home address/, t);
  assert.match(readCode('PUDO 1234567\n146 Sumach St\nToronto ON M5A 0P7').why!, /photo ID/); assert.match(readCode('Mina Rossi\nPUDO 1234567\n146 Sumach St\nToronto ON').why!, /postal code/);
  assert.match(readCode('Mina Rossi\nPUDO 1234567\nToronto ON M5A 0P7').why!, /street/); assert.match(readCode('Mina Rossi\nPUDO 1234567\n146 Sumach St\nToronto M5A 0P7').why!, /province/); assert.equal(readCode('').why, '');
});
test('a home address is tidied, or says what is missing', () => {
  const h = { name: ' Mina Rossi ', street: '5 Home Street', unit: '12', city: 'Toronto', province: 'ontario', postal: 'm5v1a1' };
  assert.deepEqual(readHome(h).home, { name: 'Mina Rossi', street: '5 Home Street', unit: '12', city: 'Toronto', province: 'ON', postal: 'M5V 1A1' });
  for (const [k, re] of [['name', /name/], ['street', /street/], ['city', /city/], ['province', /province/], ['postal', /postal/]] as const) assert.match(readHome({ ...h, [k]: '' }).why!, re);
});
