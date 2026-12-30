// What friends, or everyone else, can see and do. The same switches for both, set apart.
import { router, useLocalSearchParams } from 'expo-router'; import { useEffect, useState } from 'react'; import { Alert, AppState, Linking, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { Round, Text } from '@/components/ui'; import { canNews, newsOn, turnOff, turnOn } from '@/lib/news'; import { useStore } from '@/lib/store'; import { C, GUT } from '@/lib/theme'; import type { Rules } from '@/lib/types';
const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 18 } as const, line = { borderTopWidth: 1, borderTopColor: C.line } as const;
const Toggle = ({ title, on, set, first }: { title: string; on: boolean; set(v: boolean): void; first?: boolean }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 }, !first && line]}><Text style={{ flex: 1 }}>{title}</Text><Switch accessibilityLabel={title} value={on} onValueChange={set} trackColor={{ true: C.ink, false: '#d1d1d6' }} {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : null)} /></View>;
const Row = ({ title, value, go }: { title: string; value?: string; go(): void }) => <Pressable accessibilityRole="button" onPress={go} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 }, line]}><Text soft>{title}</Text><Text numberOfLines={1} style={{ flex: 1, textAlign: 'right', color: value ? C.ink : C.blue }}>{value || 'Add'}</Text></Pressable>;
const Under = ({ children }: { children: string }) => <Text v="small" soft style={{ paddingHorizontal: 18, marginTop: 8, marginBottom: 22 }}>{children}</Text>;
export default function Choices() {
  const { list, setList, sync } = useStore(), { for: who } = useLocalSearchParams<{ for: string }>(), p = who === 'stranger' ? 'stranger' : 'friend', r = list.rules[p], [here, setHere] = useState(false);
  useEffect(() => { if (!canNews()) return; const see = () => { newsOn().then(setHere).catch(() => { }); }; see(); const s = AppState.addEventListener('change', a => { if (a === 'active') see(); }); return () => s.remove(); }, []);
  const save = (x: Partial<Rules>, y: Partial<Rules> = {}) => { const o = p === 'friend' ? 'stranger' : 'friend'; setList({ rules: { ...list.rules, [p]: { ...r, ...x }, [o]: { ...list.rules[o], ...y } } }); sync(); };
  const home = (on: boolean) => { const go = () => { save({ home: on }); if (on && !list.home) router.push('/address'); }; if (!on || p === 'friend') return go(); Alert.alert('Show your home to people you don\'t know?', 'Anyone who scans this tag can see where you live once they tap Buy. You can hide it again, but not from someone who has already seen it.', [{ text: 'Keep it hidden', style: 'cancel' }, { text: 'Show it', style: 'destructive', onPress: go }]); };
  async function news(on: boolean) {
    if (!on) { save({ news: false }); if (!list.rules[p === 'friend' ? 'stranger' : 'friend'].news) { setHere(false); turnOff().catch(() => { }); } return; }
    if (here) return save({ news: true });
    try { if (await turnOn() === 'blocked') return Alert.alert('Allow notifications first', 'They are turned off for Untie in your iPhone\'s Settings.', [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => Linking.openSettings() }]); setHere(true); save({ news: true }, { news: false }); } catch { Alert.alert('Not turned on', 'Check your connection and try again.'); }
  }
  const them = p === 'friend' ? 'Friends' : 'They';
  return <View style={{ flex: 1, backgroundColor: C.bg }}><View style={{ padding: GUT, paddingBottom: 0 }}><Round icon="close" label="Close" onPress={() => router.back()} /></View><ScrollView contentContainerStyle={{ padding: GUT, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    <Text v="big" accessibilityRole="header" style={{ marginBottom: 16 }}>{p === 'friend' ? 'Friends' : 'Everyone else'}</Text>
    <View style={card}><Toggle first title="Show my home address" on={r.home} set={home} />{r.home ? <Row title="Home" value={list.home ? `${list.home.street}, ${list.home.city}` : ''} go={() => router.push('/address')} /> : <Row title="Delivery code" value={list.codes.map(c => c.code).join(', ')} go={() => router.push('/code')} />}</View>
    <Under>{r.home ? `${them} see it only after they tap Buy.` : `${them} write the code as the address, so nobody learns where you live. You can leave it empty.`}</Under>
    <View style={card}><Toggle first title="Accept shop gift cards" on={r.card} set={v => save({ card: v })} /></View><Under>The shop emails them a code. You order the gift with it, and only the shop learns your address.</Under>
    <View style={card}>{canNews() && <Toggle first title="Tell me when they buy" on={here && r.news} set={news} />}<Toggle first={!canNews()} title="Keep it a surprise" on={r.surprise} set={v => save({ surprise: v })} /></View><Under>{r.surprise ? 'You see that something was bought. You find out what when you pull the ribbon.' : 'You see what they bought and who it is from.'}</Under>
  </ScrollView></View>;
}
