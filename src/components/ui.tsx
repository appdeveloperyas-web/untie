import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text as T, TextInput, View, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from '@/lib/theme';

const V = { title: { fontSize: 36, fontWeight: '700', letterSpacing: -0.9, lineHeight: 41 }, big: { fontSize: 30, fontWeight: '700', letterSpacing: -0.75, lineHeight: 35 }, head: { fontSize: 20, fontWeight: '600', letterSpacing: -0.4 }, body: { fontSize: 17, letterSpacing: -0.35, lineHeight: 23 }, strong: { fontSize: 17, fontWeight: '600', letterSpacing: -0.35 }, small: { fontSize: 15, letterSpacing: -0.2, lineHeight: 20 }, smallStrong: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2, lineHeight: 19 } } as const;
export const Text = ({ v = 'body', soft, center, style, ...p }: TextProps & { v?: keyof typeof V; soft?: boolean; center?: boolean }) => <T maxFontSizeMultiplier={1.35} {...p} style={[V[v], { color: soft ? C.soft : C.ink, textAlign: center ? 'center' : undefined }, Platform.OS === 'web' && { fontFamily: '-apple-system, Inter, system-ui, sans-serif' }, style]} />;

const ICONS = { plus: 'M12 5v14M5 12h14', tag: 'M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v9h14v-9h-1', back: 'm15 5-7 7 7 7', close: 'M6 6l12 12M18 6 6 18', more: 'M5.500 12h.01M12 12h.01M18.500 12h.01', person: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.8-3.8 3.8-6 7.5-6s6.700 2.200 7.5 6', edit: 'M4.500 19.500l1-4.500L16 4.500l3.500 3.500L9 18.500Z' } as const;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, color = C.ink, size = 22 }: { name: IconName; color?: string; size?: number }) => <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d={ICONS[name]} stroke={color} strokeWidth={name === 'more' ? 3 : 1.9} strokeLinecap="round" strokeLinejoin="round" /></Svg>;

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable();
export const Glass = ({ children, style }: { children: ReactNode; style?: ViewStyle | ViewStyle[] }) => liquid ? <GlassView glassEffectStyle="regular" isInteractive style={style as ViewStyle}>{children}</GlassView> : <View style={[s.glass, style]}>{children}</View>;
export const Round = ({ icon, label, onPress }: { icon: IconName; label: string; onPress(): void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => pressed && s.down}><Glass style={s.round}><Icon name={icon} /></Glass></Pressable>;
export function Button({ title, onPress, kind = 'ink', busy, disabled, icon }: { title: string; onPress(): void; kind?: 'ink' | 'white' | 'plain' | 'danger'; busy?: boolean; disabled?: boolean; icon?: IconName }) {
  const off = disabled || busy, fg = kind === 'ink' ? '#fff' : kind === 'plain' ? C.blue : kind === 'danger' ? '#d70015' : C.ink;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress} style={({ pressed }) => [s.btn, kind === 'ink' && { backgroundColor: disabled ? '#c7c7cc' : C.ink }, kind === 'white' && { backgroundColor: '#fff' }, (kind === 'plain' || kind === 'danger') && { minHeight: 46 }, pressed && s.down]}>
    {busy ? <ActivityIndicator color={fg} /> : <>{icon && <Icon name={icon} color={fg} size={20} />}<Text v="strong" center style={{ color: fg }}>{title}</Text></>}</Pressable>;
}
export const Field = ({ label, hint, style, ...p }: TextInputProps & { label: string; hint?: string }) => <View style={{ flex: p.multiline ? undefined : 1 }}><View style={[s.field, p.multiline && { alignItems: 'flex-start', paddingTop: 13 }]}><Text v="small" soft style={p.multiline && { lineHeight: 22 }}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={C.faint} maxFontSizeMultiplier={1.3} {...p} style={[s.input, p.multiline && { minHeight: 72, textAlignVertical: 'top', paddingTop: 0 }, style]} /></View>{hint && <Text v="small" soft style={{ paddingHorizontal: 18, paddingTop: 6 }}>{hint}</Text>}</View>;
export const Note = ({ children }: { children: ReactNode }) => <Text v="small" soft center style={{ paddingHorizontal: 12 }}>{children}</Text>;
const s = StyleSheet.create({
  glass: { backgroundColor: 'rgba(255,255,255,0.88)', shadowColor: '#000', shadowOpacity: 0.09, shadowRadius: 11, shadowOffset: { width: 0, height: 4 } }, round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, down: { transform: [{ scale: 0.96 }], opacity: 0.9 },
  btn: { minHeight: 54, borderRadius: 27, paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 18 }, input: { flex: 1, minHeight: 50, fontSize: 17, letterSpacing: -0.35, color: C.ink, paddingVertical: 0, ...(Platform.OS === 'web' ? { outlineStyle: 'none', minWidth: 0, fontFamily: '-apple-system, Inter, system-ui, sans-serif' } as object : null) },
});
