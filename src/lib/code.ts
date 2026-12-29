// Turns the address a pickup service gives you into a delivery code, and refuses an ordinary address.
// Pure text in, plain object out, so it can be tested. The database checks the same rules again.
import type { Code, Home } from './types';

const PLACES: Record<string, string> = { ONTARIO: 'ON', QUEBEC: 'QC', 'QUÉBEC': 'QC', 'BRITISH COLUMBIA': 'BC', ALBERTA: 'AB', MANITOBA: 'MB', SASKATCHEWAN: 'SK', 'NOVA SCOTIA': 'NS', 'NEW BRUNSWICK': 'NB', 'NEWFOUNDLAND AND LABRADOR': 'NL', 'PRINCE EDWARD ISLAND': 'PE', YUKON: 'YT', NUNAVUT: 'NU', 'NORTHWEST TERRITORIES': 'NT' };
const STATE = /^(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|P[AR]|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])$/;
const PUDO = /\bPUDO\s*(?:POINT)?\s*(?:#|NO\.?|:)?\s*(\d{4,10})\b/i, BOX = /\bP\.?\s*O\.?\s*BOX\s*#?\s*(\d{1,6})((?:\s+[A-Z0-9]{1,8}){0,4})\s*$/i;
const CANADA = /\b([A-Z]\d[A-Z])\s?-?(\d[A-Z]\d)\b/i, STATES = /\b(\d{5}(?:-\d{4})?)\s*$/;
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');

export type Read = { code: Code; why?: undefined } | { code?: undefined; why: string };
export function readCode(text: string): Read {
  const lines = text.split(/[\n,]+/).map(tidy).filter(l => l && !/^(canada|usa|united states)$/i.test(l)); if (!lines.length) return { why: '' };
  let at = lines.findIndex(l => PUDO.test(l)), kind: Code['kind'] = 'counter'; if (at < 0) { at = lines.findIndex(l => BOX.test(l)); kind = 'post'; }
  if (at < 0) return { why: 'This has no pickup number in it. Untie takes a PUDO number or a PO Box, never a home address.' };
  const hit = lines[at].match(kind === 'counter' ? PUDO : BOX)!, code = kind === 'counter' ? `PUDO ${hit[1]}` : tidy(`PO BOX ${hit[1]} ${hit[2] ?? ''}`).toUpperCase();
  const front = tidy(lines[at].slice(0, hit.index)), back = kind === 'counter' ? tidy(lines[at].slice(hit.index! + hit[0].length)) : '';
  const before = [...lines.slice(0, at), front].filter(Boolean), after = [back, ...lines.slice(at + 1)].filter(Boolean);
  const name = before.find(l => !/\d/.test(l) && !/^flex\s?delivery$/i.test(l)); if (!name) return { why: 'Start with the name on your photo ID. The counter checks it.' };
  let postal = '', province = '', p = -1; for (let i = after.length - 1; i >= 0 && !postal; i--) { const m = after[i].match(CANADA) ?? after[i].match(STATES); if (m) { postal = m[2] ? `${m[1]} ${m[2]}`.toUpperCase() : m[1]; after[i] = tidy(after[i].replace(m[0], '')); p = i; } }
  if (!postal) return { why: 'The postal code is missing.' };
  for (let i = Math.min(p, after.length - 1); i >= 0 && !province; i--) { const up = after[i].toUpperCase(), full = Object.keys(PLACES).find(n => up.endsWith(n)), two = up.match(/(?:^|\s)([A-Z]{2})$/)?.[1], short = two && (/^\d/.test(postal) ? STATE.test(two) : Object.values(PLACES).includes(two)) ? two : ''; if (full) { province = PLACES[full]; after[i] = tidy(after[i].slice(0, up.length - full.length)); } else if (short) { province = short; after[i] = tidy(after[i].slice(0, -2)); } }
  if (!province) return { why: 'The province is missing. Two letters are enough, like ON.' };
  const rest = after.filter(Boolean), city = rest.pop(); if (!city || /\d/.test(city)) return { why: 'The city is missing.' };
  const street = [...before.filter(l => l !== name && !/^flex\s?delivery$/i.test(l)), ...rest].join(', ').slice(0, 80);
  if (kind === 'counter' && street.length < 3) return { why: 'The street of the pickup counter is missing.' };
  return { code: { kind, name: name.slice(0, 60), code, street, city: city.slice(0, 60), province, postal } };
}
// The home address, for friends only. Fields come one by one, so the phone can fill them in.
export function readHome(h: Home): { home: Home; why?: undefined } | { home?: undefined; why: string } {
  const t = (s: string) => tidy(s), up = t(h.province).toUpperCase(), postal = h.postal.match(CANADA) ?? h.postal.match(STATES), province = PLACES[up] ?? (/^[A-Z]{2}$/.test(up) ? up : '');
  if (t(h.name).length < 2) return { why: 'Whose name goes on the parcel?' }; if (t(h.street).length < 3) return { why: 'The street is missing.' }; if (t(h.city).length < 2) return { why: 'The city is missing.' };
  if (!province) return { why: 'Two letters for the province, like ON.' }; if (!postal) return { why: 'The postal code is missing.' };
  return { home: { name: t(h.name).slice(0, 60), street: t(h.street).slice(0, 80), unit: t(h.unit).slice(0, 20), city: t(h.city).slice(0, 60), province, postal: postal[2] ? `${postal[1]} ${postal[2]}`.toUpperCase() : postal[1] } };
}
export const KIND: Record<Code['kind'], string> = { counter: 'Pickup counter', post: 'Post office' };
export const inOrder = (c: Code[]) => [...c].sort((a, b) => a.kind.localeCompare(b.kind));   // counter first: it takes parcels from any courier
