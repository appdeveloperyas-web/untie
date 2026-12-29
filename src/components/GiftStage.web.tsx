// Same stage in a browser. Used to check the app's screens; the App Store build uses GiftStage.tsx.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import html from '@/generated/stageHtml';
import type { StageEvent, StageHandle, StageProps } from './GiftStage.types';
export const GiftStage = forwardRef<StageHandle, StageProps>(function GiftStage({ scene, onEvent }, ref) {
  const f = useRef<HTMLIFrameElement>(null), ready = useRef(false), now = useRef(scene), cb = useRef(onEvent); now.current = scene; cb.current = onEvent; const key = JSON.stringify(scene).length + scene.mode + ('ribbon' in scene ? scene.ribbon : '') + ('progress' in scene ? scene.progress : '');
  const send = useCallback((x: unknown) => { if (ready.current) f.current?.contentWindow?.postMessage('{"stage":' + JSON.stringify(x) + '}', '*'); }, []);
  useEffect(() => { const h = (e: MessageEvent) => { if (e.source !== f.current?.contentWindow || typeof e.data !== 'string') return; const m: StageEvent = JSON.parse(e.data); if (m.type === 'ready') { ready.current = true; send(now.current); } cb.current?.(m); }; addEventListener('message', h); return () => removeEventListener('message', h); }, [send]);
  useEffect(() => { send(now.current); }, [key, send]); useImperativeHandle(ref, () => ({ send }), [send]);
  return <iframe ref={f} srcDoc={html} title="" aria-hidden style={{ border: 0, width: '100%', height: '100%', display: 'block' }} />;
});
