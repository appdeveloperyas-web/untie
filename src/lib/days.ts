const day = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
export const daysTo = (s: string) => Math.round((day(s).getTime() - today().getTime()) / 864e5);
export const nice = (s: string) => { const n = daysTo(s); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : Math.abs(n) < 7 ? day(s).toLocaleDateString('en-CA', { weekday: 'long' }) : day(s).toLocaleDateString('en-CA', { day: 'numeric', month: 'long' }); };
export const past = (s: string) => daysTo(s) > 0 ? 'Today' : nice(s);
export const soon = (s: string) => { const n = daysTo(s); return n === 1 ? 'tomorrow' : nice(s); };
export const arrival = (s: string | null) => { if (!s) return 'Somebody bought you something'; const n = daysTo(s); return n < 0 ? 'It should be here' : n === 0 ? 'Arrives today' : n === 1 ? 'Arrives tomorrow' : 'Arrives ' + nice(s); };
export const travelled = (bought: string, due: string | null) => { if (!due) return 0.5; const a = day(bought).getTime(), b = day(due).getTime(), t = today().getTime(); return b <= t ? 1 : Math.min(0.9, Math.max(0.2, 0.2 + 0.8 * (t - a) / Math.max(864e5, b - a))); };
// what the list says about a gift that is on its way, without giving anything away
export const headline = (way?: string | null) => way === 'card' ? 'A gift is waiting' : way === 'self' ? 'A gift is coming' : 'On its way';
// the same, when she can see what it is
export const known = (way: string | null | undefined, s: string | null) => way === 'card' ? 'A gift card, ready to use' : !s ? (way === 'self' ? 'You get it by hand' : 'On its way') : promise(way, s);
export const promise = (way: string | null | undefined, s: string | null) => way === 'card' ? 'Open it whenever you like' : way !== 'self' ? arrival(s) : !s ? 'Somebody will hand it to you' : daysTo(s) < 0 ? 'You should have it by now' : daysTo(s) === 0 ? 'You get it today' : 'You get it ' + (daysTo(s) < 7 ? soon(s) : 'on ' + nice(s));
