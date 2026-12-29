import { router } from 'expo-router'; import { useState } from 'react'; import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Button, Field, Note, Round, Text } from '@/components/ui'; import { readHome } from '@/lib/code'; import { useStore } from '@/lib/store'; import { C, GUT } from '@/lib/theme'; import type { Home } from '@/lib/types';
const BLANK: Home = { name: '', street: '', unit: '', city: '', province: '', postal: '' };
export default function HomeAddress() {
  const { list, setList, sync } = useStore(), [h, setH] = useState<Home>(list.home ?? BLANK), [tried, setTried] = useState(false), read = readHome(h), set = (k: keyof Home) => (v: string) => setH(x => ({ ...x, [k]: v }));
  const save = () => { if (!read.home) return setTried(true); setList({ home: read.home }); sync(); router.back(); };
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}><View style={{ padding: GUT, paddingBottom: 0 }}><Round icon="close" label="Close" onPress={() => router.back()} /></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: GUT, paddingBottom: 40, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    <Text v="big">Your home address</Text><Text soft style={{ marginBottom: 8 }}>For friends only. They see it when they buy you a gift, and it goes straight to your door. People who scan your other tag never see it.</Text>
    <Field label="Name" value={h.name} onChangeText={set('name')} maxLength={60} autoComplete="name" textContentType="name" />
    <Field label="Street" value={h.street} onChangeText={set('street')} maxLength={80} autoComplete="address-line1" textContentType="streetAddressLine1" />
    <View style={{ flexDirection: 'row', gap: 10 }}><Field label="Unit" value={h.unit} onChangeText={set('unit')} placeholder="If any" maxLength={20} autoComplete="address-line2" textContentType="streetAddressLine2" /><Field label="City" value={h.city} onChangeText={set('city')} maxLength={60} autoComplete="postal-address-locality" textContentType="addressCity" /></View>
    <View style={{ flexDirection: 'row', gap: 10 }}><Field label="Province" value={h.province} onChangeText={set('province')} placeholder="ON" maxLength={26} autoComplete="postal-address-region" textContentType="addressState" /><Field label="Postal" value={h.postal} onChangeText={set('postal')} maxLength={10} autoCapitalize="characters" autoComplete="postal-code" textContentType="postalCode" /></View>
    {tried && !!read.why && <Text v="small" style={{ color: '#b3261e', paddingHorizontal: 18 }}>{read.why}</Text>}
    <View style={{ height: 6 }} /><Button title="Save" onPress={save} />
    {list.home ? <Button kind="danger" title="Remove my address" onPress={() => { setList({ home: null }); sync(); router.back(); }} /> : <Note>You can skip this. Friends can still bring the gift themselves.</Note>}
  </ScrollView></KeyboardAvoidingView>;
}
