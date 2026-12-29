// Shows the 3D paper and ribbon (shared/stage.js, packed into the app). Works without a network.
import * as Haptics from 'expo-haptics';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WebViewMessageEvent } from 'react-native-webview';
import { Web, type WebRef } from './Web';
import html from '@/generated/stageHtml';
import type { StageEvent, StageHandle, StageProps } from './GiftStage.types';
const js = (x: unknown) => `window.stageSet && window.stageSet(${JSON.stringify(x).replace(/\u2028|\u2029/g, ' ')});true;`;
export const GiftStage = forwardRef<StageHandle, StageProps>(function GiftStage({ scene, onEvent }, ref) {
  const web = useRef<WebRef>(null), ready = useRef(false), now = useRef(scene); now.current = scene; const key = JSON.stringify(scene).length + scene.mode + ('ribbon' in scene ? scene.ribbon : '') + ('progress' in scene ? scene.progress : '');
  const send = useCallback((x: unknown) => { if (ready.current) web.current?.injectJavaScript(js(x)); }, []);
  useEffect(() => { send(now.current); }, [key, send]); useImperativeHandle(ref, () => ({ send }), [send]);
  const hear = (e: WebViewMessageEvent) => { let m: StageEvent; try { m = JSON.parse(e.nativeEvent.data); } catch { return; } if (m.type === 'ready') { ready.current = true; send(now.current); } if (m.type === 'tap') { m.kind === 'light' ? Haptics.selectionAsync() : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } if (m.type === 'untied') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onEvent?.(m); };
  return <View style={s.web} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Web ref={web} source={{ html, baseUrl: 'about:blank' }} originWhitelist={['*']} onMessage={hear} style={s.web} containerStyle={s.web} scrollEnabled={false} bounces={false} javaScriptEnabled setSupportMultipleWindows={false} allowsLinkPreview={false} automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" onContentProcessDidTerminate={() => { ready.current = false; web.current?.reload(); }} /></View>;
});
const s = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } });
