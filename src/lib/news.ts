// "A gift was bought for you." Offered once, after she shares her list, and changed any time in Settings.
import AsyncStorage from '@react-native-async-storage/async-storage'; import Constants from 'expo-constants'; import * as N from 'expo-notifications'; import { router } from 'expo-router'; import { useEffect } from 'react'; import { AppState } from 'react-native';
import { supabase } from './supabase';
const WISH = 'untie.news', TOKEN = 'untie.news.token', project = (): string | undefined => Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
export const canNews = () => !!supabase && !!project();
const allowed = async () => (await N.getPermissionsAsync()).granted;
export const newsOn = async () => await AsyncStorage.getItem(WISH) === 'on' && await allowed();
export const shouldAsk = async () => { try { return canNews() && await AsyncStorage.getItem(WISH) === null; } catch { return false; } };
export const asked = () => AsyncStorage.setItem(WISH, 'off').catch(() => { });
async function register() { const { data } = await N.getExpoPushTokenAsync({ projectId: project() }), r = await supabase!.rpc('remember_device', { p_token: data }); if (r.error) throw r.error; await AsyncStorage.setItem(TOKEN, data); }
export async function turnOn(): Promise<'on' | 'blocked'> {
  let p = await N.getPermissionsAsync(); if (!p.granted && p.canAskAgain) p = await N.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  await AsyncStorage.setItem(WISH, 'on'); if (!p.granted) return 'blocked'; try { await register(); } catch (e) { await asked(); throw e; } return 'on';
}
async function forget() { const t = await AsyncStorage.getItem(TOKEN); await N.unregisterForNotificationsAsync().catch(() => { }); if (t) { const r = await supabase!.rpc('forget_device', { p_token: t }); if (r.error) throw r.error; await AsyncStorage.removeItem(TOKEN); } }
export async function turnOff() { await AsyncStorage.setItem(WISH, 'off'); await forget(); }
// on sign out this phone stops hearing about that list, and the next person is asked afresh
export async function leave() { try { await forget(); } catch { } await AsyncStorage.multiRemove([WISH, TOKEN]).catch(() => { }); }
export function useNews(on: boolean, sync: () => Promise<boolean>) {
  useEffect(() => {
    if (!on || !canNews()) return; let last = '';
    const fresh = async () => { try { if (await newsOn()) await register(); } catch { } }, look = () => { fresh(); N.dismissAllNotificationsAsync().catch(() => { }); };
    const open = async (r: N.NotificationResponse) => { const q = r.notification.request, id = q.content.data?.gift; N.clearLastNotificationResponse(); if (q.identifier === last || typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return; last = q.identifier; const ok = await sync(); router.dismissTo('/'); if (ok) router.push(`/gift/${id}`); };
    const first = N.getLastNotificationResponse(); if (first) open(first); look();
    const subs = [N.addNotificationReceivedListener(() => { sync(); }), N.addNotificationResponseReceivedListener(open), AppState.addEventListener('change', a => { if (a === 'active') look(); })];
    return () => subs.forEach(s => s.remove());
  }, [on, sync]);
}
