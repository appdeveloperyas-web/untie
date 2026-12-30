// Called by the database when a ribbon is tied. Open to anyone, and harmless: a gift is told once, only to its owner, and the answer says nothing.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { tell } from './news.ts';
Deno.serve(async req => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const { gift } = await req.json().catch(() => ({ gift: null })); if (typeof gift !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(gift)) return new Response(null, { status: 400 });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const rpc = async (fn: string, args: object) => { const r = await admin.rpc(fn, args); if (r.error) throw r.error; return r.data; };
  // @ts-ignore: provided by Supabase
  EdgeRuntime.waitUntil(tell(gift, { news: g => rpc('news_for', { p_gift: g }), drop: t => rpc('drop_devices', { p_tokens: t }) }).catch(e => console.error('gift-news', String(e?.message ?? e))));
  return new Response(null, { status: 202 });
});
