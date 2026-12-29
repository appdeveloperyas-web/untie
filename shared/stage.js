// The gift stage inside the iPhone app: one white paper parcel, four moments.
import * as THREE from 'three';
import { Stage, Parcel, Road, Tag, PAPERS, clamp, lerp } from './gift.js';
import { to, set, stop, tick, clock, calm, E } from './motion.js';
import { loadPhoto } from './cutout.js';
const say = (type, data) => { const m = JSON.stringify({ type, ...data }); window.ReactNativeWebView ? window.ReactNativeWebView.postMessage(m) : parent.postMessage(m, '*'); };
const cv = document.getElementById('gl'), hint = document.getElementById('hint');
let stage; try { stage = new Stage(cv); } catch { say('nogl'); throw 0; }
const blank = new THREE.Texture(), p = new Parcel(stage, { paper: 'red', tex: blank, shade: blank, size: 100 }), road = new Road(stage, PAPERS.red.ribbon, '#e2e2e7'), tag = new Tag(stage, PAPERS.red.ribbon);
let W = innerWidth, H = innerHeight, mode = '', last = {}, opened = false, pulling = false, run = 0, tilt = [0, 0], ride = null, haveSize = false;
const closed = { fold: 1, band: 1, bow: 1, wide: 0, lift: 0, pscale: .86, pull: 0, slip: 0, tuck: 0, sheet: 1, alpha: 1, rot: 0, tx: 0, ty: 0, prot: 0, drop: 0, wind: 1 };
const wait = ms => { const r = run; return new Promise(ok => setTimeout(() => r === run && ok(), calm ? Math.min(ms, 120) : ms)); };
function size() { W = innerWidth; H = innerHeight; haveSize = W > 20 && H > 20; if (haveSize) stage.size(W, H); }
const M = () => Math.min(W, H * .92);

async function photo(src) { if (!src) { p.setProduct(blank, blank); p.pm.opacity = 0; return; } if (src === last.photo) return; last.photo = src; try { const t = await loadPhoto(src); p.setProduct(t.tex, t.shade); } catch { say('nophoto'); } }
function hideAll() { road.g.visible = false; tag.g.visible = false; hint.className = ''; set(p.s, { alpha: 0 }); ride = null; }
const show = {
  async wish(o) { hideAll(); opened = false; await photo(o.photo); set(p.s, { ...closed, fold: 0, band: 0, bow: 0, wide: 1, tuck: 1, alpha: 1, size: M() * .4, x: 0, y: H * .02, z: 55, pscale: .74 }); to(p.s, { size: M() * .46, lift: .55, pscale: 1.18 }, 1.05, 'out', .05); to(p.s, { tuck: 0 }, 1.15, 'inout', .15); },
  way(o) {
    hideAll(); opened = false; p.setPaperNow(o.ribbon); road.colors(PAPERS[o.ribbon].ribbon, '#e2e2e7'); const X = [.70, .27, .73, .30], a = Math.max(H * .13, M() * .125 + 26), b = H * .86, pt = i => [X[i] * W - W / 2, H / 2 - lerp(a, b, i / 3)];
    road.path([[W * .65, H / 2 - a + 6], pt(0), pt(1), pt(2), pt(3)]); road.g.visible = true; const T = [0, 1, 2, 3].map(i => { const q = pt(i); let bi = 0, bd = 1e9; for (let k = 0; k <= 300; k++) { const r = road.at(k / 300), d = Math.hypot(r.x - q[0], r.y - q[1]); if (d < bd) { bd = d; bi = k / 300; } } return bi; });
    set(road.s, { t: 0, grow: 0 }); to(road.s, { grow: 1 }, 1.1, 'inout', .1); const at = clamp(o.progress ?? .66), i = Math.min(2, Math.floor(at * 3)); to(road.s, { t: at >= 1 ? 1 : lerp(T[i], T[i + 1], at * 3 - i) }, 1.7, 'inout', .35);
    set(p.s, { ...closed, size: M() * .25, x: W * .7, y: H / 2, z: 26 }); ride = clock.t + .3; say('stops', { stops: [0, 1, 2, 3].map(i => ({ x: X[i], y: lerp(a, b, i / 3) / H })) });
  },
  async untie(o) { hideAll(); opened = false; pulling = false; p.setPaperNow(o.ribbon); set(p.s, { ...closed, size: M() * .5, x: 0, y: 30, z: 40 }); to(p.s, { size: M() * .66, y: 0 }, 1, 'out'); p.pm.opacity = 1; const r = run; setTimeout(() => { if (r === run && !pulling && !opened && mode === 'untie') place(); }, 1000); },
  tag(o) { hideAll(); const size = Math.min(W * .54, H * .5 / 1.0), y = -H * .06; Object.assign(tag.s, { x: 0, y, size }); face(o); tag.g.visible = true; tag.a = calm ? 0 : .32; tag.v = 0; set(tag.s, { drop: H }); to(tag.s, { drop: 0 }, 1.05, 'back', .05); },
  open(o) { opened = true; hideAll(); photo(o.photo).then(() => set(p.s, { ...closed, fold: 0, band: 0, bow: 0, wide: 1, alpha: 1, size: M() * .46, x: 0, y: H * .02, z: 40, lift: 1, pscale: 1.3 })); },
};
function place() { const s = p.s; hint.style.left = W / 2 + s.size * .235 + 'px'; hint.style.top = H / 2 - s.y + s.size * .4 + 'px'; hint.className = 'on'; }
function face(o) {
  const c = document.createElement('canvas'), w = 820, h = Math.round(w * 1.46), x = c.getContext('2d'); c.width = w; c.height = h; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d1d1f'; x.textAlign = 'center'; const F = '-apple-system,Inter,sans-serif';
  let f = 104; do x.font = `700 ${f}px ${F}`; while (x.measureText(o.name).width > 640 && (f -= 6) > 40); x.fillText(o.name, w / 2, 335);
  const Q = o.qr, n = Q.length, S = 560, u = S / n, ox = (w - S) / 2, oy = 425; for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) if (Q[r][i] === '1') x.fillRect(Math.floor(ox + i * u), Math.floor(oy + r * u), Math.ceil(u), Math.ceil(u));
  x.fillStyle = '#6e6e73'; x.font = `500 40px ${F}`; x.fillText('Scan for my wishes', w / 2, 1088); tag.face(c);
}
// The app sends the reveal (photo) only after the server says the gift is untied.
async function reveal(o) {
  const g = p.s; await photo(o.photo); p.pm.opacity = 1; to(g, { band: 0 }, .01, 'line', .25); to(g, { bow: 0 }, .01, 'line', .27); g.wind = 0; to(g, { size: M() * .46, y: H * .02 }, 1.2, 'inout'); to(g, { fold: 0 }, 1.5, 'inout', .1); to(g, { wide: 1 }, 1.2, 'inout', .55); to(g, { wind: 1 }, .6, 'out', 1.3);
  to(g, { lift: 1, pscale: 1.3 }, 1.25, 'spring', .95); to(g, { prot: -.09 }, .45, 'out', .9); to(g, { prot: 0 }, 1, 'spring', 1.35); await wait(900); stage.gust = 1.2; say('tap', { kind: 'success' }); await wait(1000); set(g, { band: 0, bow: 0, pull: 0, slip: 0 }); say('revealed');
}
function gone() { if (opened) return; opened = true; hint.className = ''; const g = p.s; if (Math.hypot(g.px, g.py) < .1) set(g, { px: .5, py: -.9 }); to(g, { pull: 2 }, .8, 'out'); to(g, { slip: 1 }, .95, 'in'); say('untied'); }
function back() { opened = false; pulling = false; to(p.s, { ...closed, size: M() * .66, y: 0 }, .7, 'spring'); }
function autoPull() { if (opened || mode !== 'untie') return; pulling = true; hint.className = ''; set(p.s, { px: .235, py: -.43 }); to(p.s, { px: .42, py: -1 }, .75, 'inout'); to(p.s, { pull: 1 }, .75, 'inout'); wait(740).then(gone); }

window.stageSet = async raw => { const o = typeof raw === 'string' ? JSON.parse(raw) : raw; if (o.do === 'reveal') return reveal(o); if (o.do === 'back') return back(); if (o.do === 'pull') return autoPull(); run++; mode = o.mode; last.o = o; if (haveSize) show[mode]?.(o); };
addEventListener('message', e => { if (typeof e.data === 'string' && e.data.startsWith('{"stage"')) window.stageSet(JSON.parse(e.data).stage); });

{ let id = null, x0, y0, moved = 0, tx = null; const at = e => [(e.clientX - W / 2 - p.s.x) / p.s.size, (H / 2 - e.clientY - p.s.y) / p.s.size];
  cv.onpointerdown = e => { if (mode === 'tag') { tx = e.clientX; cv.setPointerCapture(e.pointerId); return; } if (mode !== 'untie' || opened) return; id = e.pointerId; cv.setPointerCapture(id); [x0, y0] = at(e); moved = 0; pulling = true; hint.className = ''; stop(p.s, 'pull', 'px', 'py'); };
  cv.onpointermove = e => {
    tilt = [e.clientY / H - .5, e.clientX / W - .5]; if (tx !== null) { tag.v += (e.clientX - tx) * .012; tx = e.clientX; return; } if (e.pointerId !== id || opened) return;
    const [x, y] = at(e), dx = x - x0, dy = y - y0; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved < .02) return; const s = p.s, was = s.pull; s.px = .235 + dx; s.py = -.43 + dy; s.pull = clamp(Math.hypot(dx, dy) / .62, .001, 1);
    if (Math.floor(was * 7) !== Math.floor(s.pull * 7)) say('tap', { kind: 'light' }); s.tx = -dy * .16; s.ty = dx * .16; if (s.pull >= 1) { id = null; to(s, { tx: 0, ty: 0 }, .8, 'spring'); gone(); }
  };
  cv.onpointerup = cv.onpointercancel = e => { tx = null; if (e.pointerId !== id || opened) return; id = null; const s = p.s; to(s, { tx: 0, ty: 0 }, .7, 'spring'); if (moved < .02) return autoPull(); pulling = false; to(s, { px: .235, py: -.43 }, .5, 'out'); to(s, { pull: 0 }, .55, 'out'); place(); }; }

stage.ticks.add((dt, t) => {
  tick(dt); road.update(t); tag.update(dt, t);
  if (mode === 'way' && ride !== null && clock.t > ride) { const q = road.at(road.s.t), s = p.s; s.x += (q.x - s.x) * Math.min(1, dt * 9); s.y += (q.y + 6 - s.y) * Math.min(1, dt * 9); s.rot = Math.sin(road.s.t * 22) * .1; }
  if (mode === 'wish' && !calm) { const s = p.s, k = 1 - Math.exp(-dt * 5); s.tx += (tilt[0] * .3 + Math.sin(t * .8) * .03 - s.tx) * k; s.ty += (tilt[1] * .34 + Math.cos(t * .65) * .035 - s.ty) * k; }
});
size(); addEventListener('resize', () => { const had = haveSize; size(); if (last.o && haveSize && (!had || !opened)) show[last.o.mode]?.(last.o); });
let raf; const loop = n => { if (haveSize) stage.frame(n); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) { stage.last = performance.now(); raf = requestAnimationFrame(loop); } });
window.__s = { p, stage, road, tag, set, to }; say('ready');
