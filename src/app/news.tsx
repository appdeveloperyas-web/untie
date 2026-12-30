import { router } from 'expo-router'; import { useEffect, useState } from 'react'; import { Alert, View } from 'react-native'; import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Parcel } from '@/components/Parcel'; import { Button, Text } from '@/components/ui'; import { asked, turnOn } from '@/lib/news'; import { C } from '@/lib/theme';
export default function News() {
  const { bottom } = useSafeAreaInsets(), [busy, setBusy] = useState(false); useEffect(() => { asked(); }, []);
  const go = async () => { setBusy(true); try { await turnOn(); } catch { Alert.alert('Not turned on yet', 'Check your connection, then turn it on where you share your list.'); } router.back(); };
  return <View style={{ flex: 1, backgroundColor: C.bg, padding: 30, paddingBottom: bottom + 14 }}><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}><Parcel ribbon="red" size={132} /><Text v="big" center accessibilityRole="header" style={{ marginTop: 34, maxWidth: 250 }}>Know when a gift is bought</Text><Text soft center style={{ maxWidth: 320 }}>We send you a message as soon as somebody buys something from your list.</Text></View><Button title="Continue" busy={busy} onPress={go} /></View>;
}
