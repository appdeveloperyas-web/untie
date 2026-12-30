// Buying for someone else, inside the app. The list is the same page that opens in a browser. The shop opens on top of it, so the app can see
// the shop's "your order is confirmed" page and mark the gift by itself. In a plain browser no website can do that, so there the buyer is asked.
import { router, useLocalSearchParams } from 'expo-router'; import * as WebBrowser from 'expo-web-browser'; import { useRef, useState } from 'react'; import { ActivityIndicator, Pressable, View } from 'react-native'; import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Web, type WebRef } from '@/components/Web'; import { Button, Round, Text } from '@/components/ui'; import { fillIn, isBought, leaves, watch, type Look, type To } from '@/lib/bought'; import { config } from '@/lib/config'; import { C, GUT } from '@/lib/theme';
type Shop = { url: string; name: string; to: To | null; card: boolean };
const LINK = /^[a-z0-9-]{4,40}(\.[a-z0-9]{8,40})?$/i, hostOf = (u: string) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
export default function Buy() {
  const { l = '' } = useLocalSearchParams<{ l: string }>(), { top, bottom } = useSafeAreaInsets(), page = useRef<WebRef>(null), view = useRef<WebRef>(null), saw = useRef(false), on = useRef('');
  const [shop, setShop] = useState<Shop | null>(null), [host, setHost] = useState(''), [load, setLoad] = useState(false), [found, setFound] = useState(false), [told, setTold] = useState<string | null>(null), [filled, setFilled] = useState<number | null>(null);
  const say = (js: string) => page.current?.injectJavaScript(`window.__buyer&&window.__buyer.${js};true;`);
  const leave = () => router.canGoBack() ? router.back() : router.replace('/');
  // from the list
  const hear = (data: string) => { try { const m = JSON.parse(data); if (m.shop && /^https?:\/\//.test(m.shop.url)) { saw.current = false; setFound(false); setTold(null); setFilled(null); setHost(hostOf(m.shop.url)); setShop(m.shop); } if (typeof m.told === 'string') setTold(m.told); } catch { } };
  // from the shop
  const look = (data: string) => { try { const m = JSON.parse(data); if (typeof m.filled === 'number') setFilled(m.filled); const now = m.look as Look | undefined; if (!now) return; if (now === 'checkout') saw.current = true; if (!found && isBought(now, saw.current)) { setFound(true); say('bought()'); } } catch { } };
  const close = () => { setShop(null); say(`back(${found})`); };
  if (!LINK.test(l)) return <View style={{ flex: 1, justifyContent: 'center', padding: 40, backgroundColor: C.bg }}><Text soft center>This link is not complete. Ask for a new one.</Text><Button kind="plain" title="Back" onPress={leave} /></View>;
  return <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: top }}>
    <View style={{ height: 60, paddingHorizontal: GUT, justifyContent: 'center', alignItems: 'flex-end' }}><Round icon="close" label="Close" onPress={leave} /></View>
    <Web ref={page} source={{ uri: `${config.site}/gift.html#${l}` }} style={{ flex: 1, backgroundColor: C.bg }} javaScriptEnabled domStorageEnabled bounces={false} onMessage={e => hear(e.nativeEvent.data)} onShouldStartLoadWithRequest={r => { if (r.url.startsWith(config.site + '/gift.html')) return true; if (/^https?:/.test(r.url)) WebBrowser.openBrowserAsync(r.url); return r.url === 'about:blank'; }} />
    {shop && <View style={{ position: 'absolute', inset: 0, paddingTop: top, backgroundColor: '#fff' }}>
      <View style={{ height: 60, paddingHorizontal: GUT, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Round icon="close" label={`Close ${shop.name}`} onPress={close} /><Text v="strong" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{host}</Text><View style={{ width: 48, alignItems: 'center' }}>{load && <ActivityIndicator color={C.soft} />}</View></View>
      <Web ref={view} source={{ uri: shop.url }} style={{ flex: 1 }} javaScriptEnabled domStorageEnabled sharedCookiesEnabled allowsBackForwardNavigationGestures setSupportMultipleWindows={false} originWhitelist={['*']} injectedJavaScript={watch(shop.url)} onMessage={e => look(e.nativeEvent.data)} onLoadStart={() => setLoad(true)} onLoadEnd={() => setLoad(false)} onNavigationStateChange={n => { on.current = n.url; setHost(hostOf(n.url)); if (/checkout|\/buy\//i.test(n.url)) saw.current = true; }} onShouldStartLoadWithRequest={r => { if (!/^(https?|about|blob|data):/.test(r.url)) return false; if (r.isTopFrame && leaves(r.url, on.current, r.navigationType === 'click', saw.current)) { WebBrowser.openBrowserAsync(r.url); return false; } return true; }} />
      <View style={{ paddingHorizontal: GUT, paddingTop: 12, paddingBottom: bottom + 10, gap: 8, borderTopWidth: 1, borderTopColor: C.line }}>{found ? <><Text v="head" center>{shop.card ? 'You bought the card' : 'Bought'}</Text><Text v="small" soft center>{shop.card ? 'Add its code when the email arrives.' : told ?? 'Marking it on the list.'}</Text><Button title={shop.card ? 'Add the code' : 'Add a ribbon'} onPress={close} /></>
        : shop.to ? <><Pressable accessibilityRole="button" onPress={() => view.current?.injectJavaScript(fillIn(shop.to!))} style={({ pressed }) => ({ minHeight: 50, borderRadius: 25, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}><Text v="strong">Fill in the address</Text></Pressable><Text v="small" soft center>{filled === null ? 'Tap it when the shop asks where to send it.' : filled ? 'Done. Check it before you pay.' : 'There is no address form on this page yet.'}</Text></>
        : <Text v="small" soft center>{shop.card ? 'Send the card to your own email.' : 'Use your own address. You hand over the gift yourself.'}</Text>}</View>
    </View>}
  </View>;
}
