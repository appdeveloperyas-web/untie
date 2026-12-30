// Everything Mina owns lives on her phone first. Syncing comes second and can fail without losing anything.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { Draft, Gift, MyList, Wish } from './types';
import { price } from './readLink';
import { leave } from './news';
import { supabase } from './supabase';

type Data = { list: MyList; wishes: Wish[]; gifts: Gift[]; userId: string | null };
type Store = Data & {
  ready: boolean; photos: Record<string, string>; syncing: boolean; problem: string | null;
  saveWish(d: Draft, id?: string): string; removeWish(id: string): void; setList(p: Partial<MyList>): void;
  signedIn(userId: string, name?: string | null): Promise<void>; signOut(): Promise<void>; wipe(): Promise<void>;
  sync(): Promise<boolean>; untie(id: string): Promise<Gift | null>; thank(id: string): Promise<void>; report(id: string): Promise<void>; newLink(): Promise<boolean>; card(id: string): Promise<{ code: string; pin: string } | null>; putBack(id: string): Promise<void>;
};
const KEY = 'untie.v1', PHOTO = 'untie.photo.';
const RULES: MyList['rules'] = { friend: { home: true, card: true, news: true, surprise: false }, stranger: { home: false, card: true, news: true, surprise: false } };
const EMPTY: Data = { list: { firstName: '', occasion: '', slug: '', friendKey: '', openToAnyone: false, codes: [], home: null, rules: RULES, dirty: false }, wishes: [], gifts: [], userId: null };
const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw Error('no store'); return s; };
export const makeSlug = (name: string) => `${name.normalize('NFD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 16) || 'gift'}-${[...Crypto.getRandomBytes(6)].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('')}`;
const nul = (s: string) => s.trim() || null;
const bytes = (uri: string) => { const b = atob(uri.slice(uri.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };

export function StoreProvider({ children, seed }: { children: ReactNode; seed?: { data: Partial<Data>; photos: Record<string, string> } }) {
  const [data, setData] = useState<Data>(EMPTY), [photos, setPhotos] = useState<Record<string, string>>({}), [ready, setReady] = useState(false), [syncing, setSyncing] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const now = useRef(data), pics = useRef(photos), busy = useRef<Promise<boolean> | null>(null), again = useRef(false);
  const put = useCallback((f: (d: Data) => Data) => { const d = f(now.current); now.current = d; setData(d); AsyncStorage.setItem(KEY, JSON.stringify(d)).catch(() => setProblem('This iPhone is out of space, so the last change is not saved.')); }, []);
  const putPhoto = useCallback((id: string, uri: string | null) => { const p = { ...pics.current }; if (uri) { p[id] = uri; AsyncStorage.setItem(PHOTO + id, uri).catch(() => { }); } else { delete p[id]; AsyncStorage.removeItem(PHOTO + id).catch(() => { }); } pics.current = p; setPhotos(p); }, []);

  useEffect(() => { (async () => {
    if (seed) { const d = { ...EMPTY, ...seed.data }; now.current = d; pics.current = seed.photos; setData(d); setPhotos(seed.photos); return setReady(true); }
    try {
      const raw = await AsyncStorage.getItem(KEY); if (raw) { const d: Data = { ...EMPTY, ...JSON.parse(raw) }; d.list = { ...EMPTY.list, ...d.list }; now.current = d; setData(d); const p: Record<string, string> = {}; for (const w of d.wishes) if (w.hasPhoto) { const v = await AsyncStorage.getItem(PHOTO + w.id); if (v) p[w.id] = v; } pics.current = p; setPhotos(p); }
    } catch { setProblem('Your list could not be read from this iPhone.'); }
    setReady(true);
  })(); }, []);

  const run = useCallback(async (): Promise<boolean> => {
    const uid = now.current.userId; if (seed) return true; if (!supabase || !uid) return false;
    try {
      let { data: row, error } = await supabase.from('lists').select('*').eq('owner', uid).maybeSingle(); if (error) throw error;
      const l = now.current.list;
      if (!row || l.dirty) {
        const slug = l.slug || row?.slug || makeSlug(l.firstName);
        const r = await supabase.from('lists').upsert({ owner: uid, slug, first_name: l.firstName.trim() || row?.first_name || 'Me', occasion: nul(l.occasion), codes: l.codes, home: l.home, rules: l.rules, open_to_anyone: l.openToAnyone, updated_at: new Date().toISOString() }, { onConflict: 'owner' }).select().single();
        if (r.error) throw r.error; row = r.data;
      }
      if (now.current.list === l) put(d => ({ ...d, list: { firstName: row.first_name, occasion: row.occasion ?? '', slug: row.slug, friendKey: row.friend_key, openToAnyone: row.open_to_anyone, codes: row.codes ?? [], home: row.home ?? null, rules: row.rules ?? RULES, dirty: false } }));
      for (const w of now.current.wishes.filter(x => x.dirty)) {
        let url = w.photoUrl; const pic = pics.current[w.id];
        if (w.photoDirty && pic) { const path = `${uid}/${w.id}-${Date.now().toString(36)}.jpg`, up = await supabase.storage.from('photos').upload(path, bytes(pic), { contentType: 'image/jpeg' }); if (up.error) throw up.error; url = supabase.storage.from('photos').getPublicUrl(path).data.publicUrl; }
        const r = await supabase.from('wishes').upsert({ id: w.id, list_id: row.id, title: w.title.slice(0, 160), price: w.price, currency: w.currency, shop: nul(w.shop.slice(0, 80)), url: nul(w.url), photo_url: url, size: nul(w.size.slice(0, 60)), colour: nul(w.colour.slice(0, 60)), note: nul(w.note.slice(0, 200)), position: w.position, removed: w.removed, updated_at: new Date().toISOString() });
        if (r.error) throw r.error; put(d => ({ ...d, wishes: d.wishes.map(x => x === w ? { ...x, dirty: false, photoDirty: false, photoUrl: url } : x) }));
      }
      const far = await supabase.from('wishes').select('*').eq('list_id', row.id).eq('removed', false); if (far.error) throw far.error;
      const have = new Set(now.current.wishes.map(w => w.id)), add: Wish[] = far.data.filter(r => !have.has(r.id)).map(r => ({ id: r.id, title: r.title, price: r.price === null ? null : Number(r.price), currency: r.currency, shop: r.shop ?? '', url: r.url ?? '', size: r.size ?? '', colour: r.colour ?? '', note: r.note ?? '', position: r.position, hasPhoto: false, photoUrl: r.photo_url, removed: false, dirty: false, photoDirty: false }));
      const g = await supabase.rpc('my_gifts'); if (g.error) throw g.error; const gifts = g.data as Gift[], out = new Set(gifts.filter(x => x.state === 'untied').map(x => x.wish_id));
      put(d => ({ ...d, gifts, wishes: [...d.wishes, ...add].filter(w => !out.has(w.id) && !(w.removed && !w.dirty)) })); setProblem(null); return true;
    } catch (e: any) { setProblem(/fetch|network/i.test(String(e?.message)) ? 'No connection. Your list is safe on this iPhone and will sync later.' : 'Syncing did not work. Your list is safe on this iPhone.'); return false; }
  }, [put]);
  const sync = useCallback(async () => {
    if (busy.current) { again.current = true; return busy.current; }
    setSyncing(true); const p = (async () => { let ok = await run(); while (again.current) { again.current = false; ok = await run(); } return ok; })(); busy.current = p; try { return await p; } finally { busy.current = null; setSyncing(false); }
  }, [run]);
  useEffect(() => { if (!ready || !data.userId) return; sync(); const s = AppState.addEventListener('change', a => { if (a === 'active') sync(); }); return () => s.remove(); }, [ready, data.userId, sync]);

  const api = useMemo(() => ({
    saveWish(d: Draft, id?: string) {
      const old = id ? now.current.wishes.find(w => w.id === id) : undefined, key = old?.id ?? Crypto.randomUUID(), first = Math.min(0, ...now.current.wishes.map(w => w.position)), pic = d.photo && d.photo !== pics.current[key];
      const w: Wish = { id: key, title: d.title.trim(), price: price(d.price) ?? null, currency: d.currency, shop: d.shop.trim(), url: d.url.trim(), size: d.size.trim(), colour: d.colour.trim(), note: d.note.trim(), position: old?.position ?? first - 1, hasPhoto: !!d.photo, photoUrl: d.photo ? old?.photoUrl ?? null : null, removed: false, dirty: true, photoDirty: !!pic || !!old?.photoDirty };
      if (pic) putPhoto(key, d.photo); if (!d.photo) putPhoto(key, null); put(s => ({ ...s, wishes: old ? s.wishes.map(x => x.id === key ? w : x) : [w, ...s.wishes] })); sync(); return key;
    },
    removeWish(id: string) { put(s => ({ ...s, wishes: s.userId ? s.wishes.map(w => w.id === id ? { ...w, removed: true, dirty: true } : w) : s.wishes.filter(w => w.id !== id) })); putPhoto(id, null); sync(); },
    setList(p: Partial<MyList>) { put(s => ({ ...s, list: { ...s.list, ...p, dirty: true } })); },
    async signedIn(userId: string, name?: string | null) {
      let far = false; if (supabase) { const r = await supabase.from('lists').select('id').eq('owner', userId).maybeSingle(); far = !!r.data; }
      put(s => ({ ...s, userId, list: { ...s.list, firstName: s.list.firstName || name || '', dirty: !far || s.list.dirty }, wishes: s.wishes.map(w => ({ ...w, dirty: true, photoDirty: w.hasPhoto })) })); await sync();
    },
    async signOut() { await leave(); await supabase?.auth.signOut().catch(() => { }); put(s => ({ ...s, userId: null, gifts: [], list: { ...s.list, slug: '', friendKey: '', codes: [], home: null, rules: RULES, openToAnyone: false } })); },
    async wipe() { await leave(); await supabase?.auth.signOut({ scope: 'local' }).catch(() => { }); for (const id of Object.keys(pics.current)) await AsyncStorage.removeItem(PHOTO + id); pics.current = {}; setPhotos({}); put(() => EMPTY); },
    sync,
    async untie(id: string) { if (!supabase) { const g = now.current.gifts.find(x => x.id === id); return g?.title ? { ...g, state: 'untied' as const } : null; } const r = await supabase.rpc('untie_gift', { p_gift: id }); if (r.error || !r.data) return null; const g = r.data as Gift; put(s => ({ ...s, gifts: s.gifts.map(x => x.id === id ? g : x), wishes: s.wishes.filter(w => w.id !== g.wish_id) })); return g; },
    async thank(id: string) { if (supabase) { const r = await supabase.rpc('thank', { p_gift: id }); if (r.error) throw r.error; } put(s => ({ ...s, gifts: s.gifts.map(x => x.id === id ? { ...x, thanked: true } : x) })); },
    async report(id: string) { if (supabase) { const r = await supabase.rpc('report_note', { p_gift: id }); if (r.error) throw r.error; } put(s => ({ ...s, gifts: s.gifts.map(x => x.id === id ? { ...x, note: null, from: null } : x) })); },
    async newLink() { if (!supabase) return false; const r = await supabase.rpc('new_friend_key'); if (r.error) return false; put(s => ({ ...s, list: { ...s.list, friendKey: '', dirty: false } })); return sync(); },
    // the code is read when she looks at it and is never kept on the phone
    async card(id: string) { if (!supabase || seed) return seed ? { code: 'AQ2B-9XK4TT-7PLM', pin: '' } : null; const r = await supabase.rpc('gift_card', { p_gift: id }); if (r.error) throw r.error; return r.data; },
    async putBack(id: string) { if (!supabase) return; const r = await supabase.rpc('put_back', { p_gift: id }); if (r.error) throw r.error; put(s => ({ ...s, gifts: s.gifts.filter(x => x.id !== id) })); await sync(); },
  }), [put, putPhoto, sync]);
  const value = useMemo<Store>(() => ({ ...data, ready, photos, syncing, problem, ...api }), [data, ready, photos, syncing, problem, api]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const visible = (w: Wish[]) => w.filter(x => !x.removed).sort((a, b) => a.position - b.position);
export const money = (p: number | null, c: string) => { if (p == null) return ''; try { return new Intl.NumberFormat('en-CA', { style: 'currency', currency: c, minimumFractionDigits: p % 1 ? 2 : 0 }).format(p); } catch { return `${p} ${c}`; } };
