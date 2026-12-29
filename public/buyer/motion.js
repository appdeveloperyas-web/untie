// Small tween engine shared by the app's gift stage and the buyer page.
export const calm = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false;
export const E = {
  out: t => 1 - Math.pow(1 - t, 4), inout: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, in: t => t * t * t, line: t => t,
  back: t => 1 + 2.3 * Math.pow(t - 1, 3) + 1.3 * Math.pow(t - 1, 2),
  spring: t => t === 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 9.5),
};
const live = new Map(); export const clock = { t: 0 };
export function to(o, props, dur = .8, ease = 'out', delay = 0) {
  if (calm) { dur = .001; delay = Math.min(delay, .05); }
  let m = live.get(o); if (!m) live.set(o, m = {});
  for (const k in props) m[k] = { a: null, b: props[k], t0: clock.t + delay, d: dur, e: E[ease] };
}
export function set(o, props) { const m = live.get(o); for (const k in props) { if (m) delete m[k]; o[k] = props[k]; } }
export function stop(o, ...keys) { const m = live.get(o); if (m) for (const k of keys) delete m[k]; }
export function tick(dt) {
  clock.t += dt;
  for (const [o, m] of live) {
    let n = 0;
    for (const k in m) {
      n++; const w = m[k]; if (clock.t < w.t0) continue; if (w.a === null) w.a = o[k];
      const t = Math.min(1, (clock.t - w.t0) / w.d); o[k] = w.a + (w.b - w.a) * w.e(t); if (t >= 1) { o[k] = w.b; delete m[k]; }
    }
    if (!n) live.delete(o);
  }
}
