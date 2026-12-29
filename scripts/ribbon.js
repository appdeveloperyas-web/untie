// One long ribbon that runs behind all five App Store pictures.  Rendered by scripts/build-store.mjs
import { Stage, Road } from '../shared/gift.js'; import { set } from '../shared/motion.js';
const W = innerWidth, H = innerHeight, stage = new Stage(document.querySelector('canvas')); stage.r.setPixelRatio(devicePixelRatio); stage.size(W, H); stage.key.shadow.mapSize.set(4096, 2048);
const road = new Road(stage, '#dd1026', '#e2e2e7', 700), P = [[-.03, .50], [.055, .40], [.2, .72], [.31, .33], [.4, .58], [.5, .86], [.6, .40], [.7, .62], [.8, .80], [.9, .36], [1.03, .56]];
road.path(P.map(([x, y]) => [x * W - W / 2, H / 2 - y * H])); road.g.visible = true; road.g.children[0].visible = false; set(road.s, { t: 1, grow: 1 });
let n = 0; stage.ticks.add(() => road.update(3)); const loop = t => { stage.frame(t); if (++n < 5) requestAnimationFrame(loop); else document.title = 'ready'; }; requestAnimationFrame(loop);
