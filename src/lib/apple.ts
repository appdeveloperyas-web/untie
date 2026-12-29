import * as Apple from 'expo-apple-authentication'; import * as Crypto from 'expo-crypto'; import { Platform } from 'react-native'; import { supabase } from './supabase';
export const canApple = async () => Platform.OS === 'ios' && !!supabase && await Apple.isAvailableAsync().catch(() => false);
export async function appleSignIn(): Promise<{ userId: string; name: string | null } | null> {
  if (!supabase) return null; const nonce = Crypto.randomUUID() + Crypto.randomUUID(), hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try { const c = await Apple.signInAsync({ requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME], nonce: hashed }); if (!c.identityToken) throw Error('no token'); const r = await supabase.auth.signInWithIdToken({ provider: 'apple', token: c.identityToken, nonce }); if (r.error || !r.data.user) throw r.error ?? Error('no user'); return { userId: r.data.user.id, name: c.fullName?.givenName ?? null }; }
  catch (e: any) { if (e?.code === 'ERR_REQUEST_CANCELED') return null; throw e; }
}
// Apple asks apps to revoke the Sign in with Apple token when an account is deleted, so we need a fresh code from Apple first.
export async function deleteAccount(): Promise<'done' | 'cancelled'> {
  if (!supabase) return 'cancelled'; let code: string | null = null; try { code = (await Apple.signInAsync({ requestedScopes: [] })).authorizationCode; } catch (e: any) { if (e?.code === 'ERR_REQUEST_CANCELED') return 'cancelled'; throw e; }
  const r = await supabase.functions.invoke('delete-account', { body: { code } }); if (r.error) throw r.error; return 'done';
}
