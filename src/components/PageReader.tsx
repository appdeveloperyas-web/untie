// When a shop's page is empty until its own scripts run, open it out of sight like Safari would and read the result.
import { useEffect, useRef } from 'react'; import { View } from 'react-native'; import { Web } from './Web';
import { COLLECT, parsePage } from '@/lib/readLink'; import type { Found } from '@/lib/types';
export function PageReader({ url, onDone }: { url: string; onDone(f: Found | null): void }) {
  const done = useRef(false), end = (f: Found | null) => { if (!done.current) { done.current = true; onDone(f); } };
  useEffect(() => { const t = setTimeout(() => end(null), 14000); return () => clearTimeout(t); }, []);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', width: 390, height: 780, left: 0, top: 0, opacity: 0.01, zIndex: -1 }}><Web source={{ uri: url }} injectedJavaScript={COLLECT} javaScriptEnabled domStorageEnabled sharedCookiesEnabled={false} incognito allowsInlineMediaPlayback mediaPlaybackRequiresUserAction setSupportMultipleWindows={false} onShouldStartLoadWithRequest={r => /^(https?|about):/.test(r.url)} onError={() => end(null)} onMessage={e => { try { const m = JSON.parse(e.nativeEvent.data); end(m.page ? parsePage(m.page, m.url || url) : null); } catch { end(null); } }} /></View>;
}
