// Deletes the signed-in person: Apple's token, photos, list, wishes, gifts, account.
// Secrets to set in Supabase: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the .p8 text), APPLE_CLIENT_ID (the bundle ID).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { revokeApple } from './apple.ts';
Deno.serve(async req => {
  const say = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  if (req.method !== 'POST') return say(405, { error: 'method' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, '')); if (error || !data.user) return say(401, { error: 'signed out' });
  const id = data.user.id, { code } = await req.json().catch(() => ({ code: null }));
  if (code) { try { await revokeApple(code, { team: Deno.env.get('APPLE_TEAM_ID')!, key: Deno.env.get('APPLE_KEY_ID')!, pem: Deno.env.get('APPLE_PRIVATE_KEY')!, client: Deno.env.get('APPLE_CLIENT_ID')! }); } catch (e) { console.error('apple revoke', String(e)); } }
  for (;;) { const { data: files } = await admin.storage.from('photos').list(id, { limit: 100 }); if (!files?.length) break; const r = await admin.storage.from('photos').remove(files.map(f => `${id}/${f.name}`)); if (r.error) break; }
  const gone = await admin.auth.admin.deleteUser(id); return gone.error ? say(500, { error: 'not deleted' }) : say(200, { ok: true });
});
