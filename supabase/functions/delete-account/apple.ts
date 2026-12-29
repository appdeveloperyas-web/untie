type Keys = { team: string; key: string; pem: string; client: string };
const b64 = (x: string | ArrayBuffer | Uint8Array) => btoa(typeof x === 'string' ? x : String.fromCharCode(...new Uint8Array(x as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function clientSecret(k: Keys, now = Math.floor(Date.now() / 1000)) {
  const der = Uint8Array.from(atob(k.pem.replace(/-----[^-]+-----|\\n|\s/g, '')), c => c.charCodeAt(0)), key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const body = b64(JSON.stringify({ alg: 'ES256', kid: k.key })) + '.' + b64(JSON.stringify({ iss: k.team, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: k.client }));
  return body + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body)));
}
export async function revokeApple(code: string, k: Keys, get: typeof fetch = fetch) {
  const secret = await clientSecret(k), post = (path: string, f: Record<string, string>) => get('https://appleid.apple.com/auth/' + path, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: k.client, client_secret: secret, ...f }) });
  const t = await post('token', { grant_type: 'authorization_code', code }); if (!t.ok) throw Error('token ' + t.status); const { refresh_token, access_token } = await t.json();
  const r = await post('revoke', { token: refresh_token ?? access_token, token_type_hint: refresh_token ? 'refresh_token' : 'access_token' }); if (!r.ok) throw Error('revoke ' + r.status);
}
