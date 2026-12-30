type What = { way: string | null; title?: string | null; from?: string | null }; type News = ({ to: string[] } & What) | null;
type Db = { news(gift: string): Promise<News>; drop(tokens: string[]): Promise<unknown> };
// What her phone says. There is a title only if she did not ask for a surprise.
export const words = ({ way, title, from }: What) => { const t = title && title.length > 60 ? title.slice(0, 57).trimEnd() + '...' : title, who = title && from ? `From ${from}. ` : ''; return { title: t ? `Bought for you: ${t}` : 'A gift was bought for you', body: who + (way === 'card' ? 'It came as a gift card. Open Untie to use it.' : way === 'self' ? 'You get it by hand.' : 'It\'s on its way.') }; };
export async function tell(gift: string, db: Db, get: typeof fetch = fetch, wait = (ms: number) => new Promise(f => setTimeout(f, ms))): Promise<number> {
  const n = await db.news(gift); if (!n?.to.length) return 0;
  const body = JSON.stringify(n.to.map(to => ({ to, sound: 'default', ...words(n), data: { gift } })));
  for (let i = 0; ; i++) {
    const r = await get('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body }).catch(() => null);
    if (r?.ok) { const { data } = await r.json(), dead = n.to.filter((_, k) => data?.[k]?.details?.error === 'DeviceNotRegistered'); if (dead.length) await db.drop(dead); return n.to.length - dead.length; }
    if (r && r.status < 500 && r.status !== 429) throw Error('push ' + r.status + ' ' + (await r.text()).slice(0, 300));
    if (i === 3) throw Error('push service not reachable'); await wait(1000 * 2 ** i);
  }
}
