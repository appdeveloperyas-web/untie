import { Stack, router } from 'expo-router'; import { useShareIntent } from 'expo-share-intent'; import * as SplashScreen from 'expo-splash-screen'; import { StatusBar } from 'expo-status-bar'; import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useEffect } from 'react'; import { Platform } from 'react-native';
import { Landing } from '@/components/Landing'; import { drop } from '@/lib/intent'; import { useNews } from '@/lib/news'; import { firstUrl } from '@/lib/readLink'; import { StoreProvider, useStore } from '@/lib/store'; import { C } from '@/lib/theme';
SplashScreen.preventAutoHideAsync().catch(() => { });
const seed = Platform.OS === 'web' ? (globalThis as any).__UNTIE_SEED__ : undefined;
function Inside() {
  const { ready, userId, sync } = useStore(), { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({ disabled: Platform.OS === 'web', resetOnBackground: true });
  useNews(ready && !!userId, sync);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => { }); }, [ready]);
  useEffect(() => { if (!ready || !hasShareIntent) return; const m = (shareIntent.meta ?? {}) as Record<string, string | undefined>, file = shareIntent.files?.find(f => f.mimeType?.startsWith('image/')); drop({ url: shareIntent.webUrl || firstUrl(shareIntent.text), title: m.title, photo: file?.path, meta: m }); resetShareIntent(); router.dismissTo('/'); router.push('/add'); }, [ready, hasShareIntent]);
  if (!ready) return null;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}><Stack.Screen name="index" /><Stack.Screen name="wish/[id]" options={{ animation: 'fade_from_bottom' }} /><Stack.Screen name="gift/[id]" options={{ animation: 'fade' }} /><Stack.Screen name="tag" options={{ animation: 'fade' }} /><Stack.Screen name="add" options={{ presentation: 'modal' }} /><Stack.Screen name="address" options={{ presentation: 'modal' }} /><Stack.Screen name="code" options={{ presentation: 'modal' }} /><Stack.Screen name="settings" options={{ presentation: 'modal' }} /><Stack.Screen name="news" options={{ presentation: 'modal' }} /><Stack.Screen name="choices" options={{ presentation: 'modal' }} /><Stack.Screen name="buy" options={{ animation: 'fade' }} /></Stack>;
}
export default function Layout() { if (Platform.OS === 'web' && !seed) return <Landing />; return <StoreProvider seed={seed}><StatusBar style="dark" />{seed ? <SafeAreaInsetsContext.Provider value={seed.insets ?? { top: 0, bottom: 0, left: 0, right: 0 }}><Inside /></SafeAreaInsetsContext.Provider> : <Inside />}</StoreProvider>; }
