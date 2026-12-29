// The app icon is the parcel itself, seen from right above.  Rendered by scripts/build-icon.mjs
import * as THREE from 'three'; import { Stage, Parcel } from '../shared/gift.js'; import { set } from '../shared/motion.js';
const q = new URLSearchParams(location.search), size = +q.get('size'), N = innerWidth, cv = document.querySelector('canvas'); let stage = new Stage(cv); const blank = new THREE.Texture();
stage.r.setPixelRatio(devicePixelRatio); const p = new Parcel(stage, { paper: q.get('ribbon') ?? 'red', tex: blank, shade: blank, size: 100 }); stage.size(N, N);
if (q.get('edge')) stage.floor.visible = false;
set(p.s, { fold: 1, band: 1, bow: 1, wide: 0, lift: 0, pscale: .86, pull: 0, slip: 0, tuck: 0, sheet: 1, alpha: 1, rot: +(q.get('rot') ?? 0), size, x: 0, y: +(q.get('y') ?? 0), z: 20, wind: 1 });
let n = 0; const loop = t => { stage.frame(t); if (++n < 12) requestAnimationFrame(loop); else document.title = 'ready'; }; requestAnimationFrame(loop);
