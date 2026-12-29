// The paper and ribbon. One Parcel is a square sheet with four petals:
// open = still a wish, folded and tied = bought, untied = arrived.
import * as THREE from 'three';

const RAD = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// The paper is always white. The ribbon is the only colour in the app.
const R = (ribbon, name) => ({ in: '#ffffff', out: '#ffffff', print: '#ffffff', kind: 0, ribbon, name });
export const PAPERS = {
  red: R('#dd1026', 'Red'), blue: R('#2f63d8', 'Blue'), pink: R('#f49ab8', 'Pink'), green: R('#1d7a55', 'Green'), gold: R('#d9a13f', 'Gold'), black: R('#26262a', 'Black'),
};

const DEPTH = 0.17, TIP = 0.575, LEN = DEPTH + TIP;   // petal: side wall, then triangle
const NJ = 34, NI = 12;                               // petal mesh
const rowT = j => LEN * (1 - Math.pow(1 - j / NJ, 1.5));   // rows get closer towards the tip

/* ---------- materials ---------- */
function paperMaterial(p) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0 });
  m.shadowSide = THREE.DoubleSide;
  m.userData.u = {
    uIn: { value: new THREE.Color(p.in) }, uOut: { value: new THREE.Color(p.out) },
    uPrint: { value: new THREE.Color(p.print) }, uKind: { value: p.kind }, uFade: { value: 1 },
  };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ao; attribute vec2 sheet; varying float vAo; varying vec2 vSheet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao; vSheet=sheet;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vAo; varying vec2 vSheet; uniform vec3 uIn,uOut,uPrint; uniform int uKind;
        float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float band(float x,float w){float f=fwidth(x)*.75;float d=abs(fract(x)-.5);return 1.-smoothstep(w-f,w+f,d);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 base = uOut;
        if(uKind==1){ base=mix(uOut,uPrint,band(vSheet.y*13.,.07)*.92); }
        if(uKind==2){ float a=band(vSheet.x*8.+.25,.25),b=band(vSheet.y*8.+.25,.25); base=mix(uOut,uPrint,(a+b)*.42); }
        if(uKind==3){ vec2 g=vSheet*11.; g.x+=.5*floor(g.y); vec2 q=fract(g)-.5; float r=length(q),f=fwidth(r)*.8; base=mix(uOut,uPrint,1.-smoothstep(.16-f,.16+f,r)); }
        vec3 pc = gl_FrontFacing ? uIn : base;
        pc *= .975+.05*h21(floor(vSheet*340.));
        diffuseColor.rgb = pc*vAo;`);
  };
  return m;
}
function satin(color, env) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.55), envMap: env, envMapIntensity: 0.42, specularIntensity: 0.8 });
}

/* ---------- ribbon strips ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
class Strips {               // a pool of ribbon strips in one geometry
  constructor(n, seg, across = 6) {
    this.n = n; this.seg = seg; this.ac = across;
    const row = across + 1, count = n * (seg + 1) * row;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let s = 0; s < n; s++) for (let i = 0; i < seg; i++) for (let k = 0; k < across; k++) {
      const a = s * (seg + 1) * row + i * row + k, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    g.setIndex(idx);
  }
  // f(t) -> {p:Vector3, w:Vector3 (unit), h:half width, puff, notch}
  put(s, f) {
    const row = this.ac + 1, base = s * (this.seg + 1) * row; let prev = null;
    for (let i = 0; i <= this.seg; i++) {
      const t = i / this.seg, a = f(t), b = f(Math.min(1, t + 0.004)), c = f(Math.max(0, t - 0.004));
      const T = b.p.clone().sub(c.p); if (T.lengthSq() < 1e-12) T.copy(prev || V(1, 0, 0)); T.normalize(); prev = T;
      const N = T.clone().cross(a.w).normalize();
      for (let k = 0; k <= this.ac; k++) {
        const u = k / this.ac * 2 - 1, o = (base + i * row + k) * 3;
        const puff = (a.puff || 0) * Math.cos(u * 4.4), cut = (a.notch || 0) * (1 - Math.abs(u));
        this.pos[o] = a.p.x + a.w.x * a.h * u + N.x * puff - T.x * cut;
        this.pos[o + 1] = a.p.y + a.w.y * a.h * u + N.y * puff - T.y * cut;
        this.pos[o + 2] = a.p.z + a.w.z * a.h * u + N.z * puff - T.z * cut;
      }
    }
  }
  hide(s) { const row = this.ac + 1, n = (this.seg + 1) * row, o = s * n * 3; this.pos.fill(0, o, o + n * 3); }
  done() { this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); }
}

/* ---------- soft shadow sprite ---------- */
let blobTex;
function blob() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.filter = 'blur(13px)'; x.fillStyle = '#000'; x.beginPath(); x.roundRect(30, 30, 68, 68, 6); x.fill();
  if (!('filter' in x)) { const g = x.createRadialGradient(64, 64, 10, 64, 64, 60); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.clearRect(0, 0, 128, 128); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return blobTex = new THREE.CanvasTexture(c);
}

export class Parcel {
  constructor(stage, { paper = 'red', tex, shade, size = 150 }) {
    this.stage = stage; this.g = new THREE.Group(); this.inner = new THREE.Group(); this.g.add(this.inner);
    // everything the app animates
    this.s = { x: 0, y: 0, z: 0, size, rot: 0, tx: 0, ty: 0, fold: 0, wide: 0, band: 0, bow: 0, lift: 0, pscale: 1, pop: 0, alpha: 1, pull: 0, px: 0, py: 0, drop: 0, wind: 1, ground: 1, prot: 0, sheet: 1, slip: 0, sc: 0, tuck: 0 };
    this.seed = Math.random() * 10;
    this.setPaperNow(paper);
    // base
    const bs = new THREE.PlaneGeometry(1, 1, 1, 1);
    bs.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
    bs.setAttribute('sheet', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
    this.base = new THREE.Mesh(bs, this.mat); this.base.receiveShadow = true; this.base.castShadow = true; this.inner.add(this.base);
    // petals
    this.petals = [];
    for (let i = 0; i < 4; i++) {
      const n = (NJ + 1) * (NI + 1), g = new THREE.BufferGeometry(), idx = [], sh = new Float32Array(n * 2);
      for (const [k, z] of [['position', 3], ['normal', 3], ['ao', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * z), z).setUsage(THREE.DynamicDrawUsage));
      for (let j = 0; j <= NJ; j++) for (let k = 0; k <= NI; k++) { const o = (j * (NI + 1) + k) * 2; sh[o] = (k / NI - .5) * 2 * this.half(rowT(j)); sh[o + 1] = rowT(j); }
      g.setAttribute('sheet', new THREE.BufferAttribute(sh, 2));
      for (let j = 0; j < NJ; j++) for (let k = 0; k < NI; k++) { const a = j * (NI + 1) + k, b = a + NI + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      g.setIndex(idx);
      const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      m.rotation.z = [Math.PI / 2, -Math.PI / 2, Math.PI, 0][i];   // left, right, bottom, top
      this.petals.push(m); this.inner.add(m);
    }
    // a block in the outside colour, so closed corners never show the light inside
    this.blockM = new THREE.MeshStandardMaterial({ color: PAPERS[paper].out, roughness: .95, envMapIntensity: 0 });
    this.block = new THREE.Mesh(new THREE.BoxGeometry(.985, .985, DEPTH * .93), this.blockM); this.block.position.z = DEPTH * .465; this.block.receiveShadow = true; this.inner.add(this.block);
    // product and its shadow
    this.pm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, toneMapped: false, depthWrite: false });
    this.sm = new THREE.MeshBasicMaterial({ map: shade, color: 0x24242c, transparent: true, opacity: .3, depthWrite: false, toneMapped: false });
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.sm); this.prod = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.pm);
    this.shade.renderOrder = 2; this.prod.renderOrder = 3; this.inner.add(this.shade, this.prod);
    // ribbon
    this.rm = satin(PAPERS[paper].ribbon, stage.env);
    this.bandS = new Strips(4, 44, 3); this.bowS = new Strips(5, 46, 8);
    this.bandM = new THREE.Mesh(this.bandS.geo, this.rm); this.bowM = new THREE.Mesh(this.bowS.geo, this.rm);
    for (const m of [this.bandM, this.bowM]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.inner.add(m); }
    // resting shadow on the table
    this.gm = new THREE.MeshBasicMaterial({ map: blob(), color: 0x1d1d28, transparent: true, opacity: .3, depthWrite: false, toneMapped: false });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.gm); this.ground.renderOrder = -2; this.g.add(this.ground);
    stage.scene.add(this.g); stage.parcels.add(this);
  }
  half(t) { if (t <= DEPTH) return .5; const s = clamp((t - DEPTH) / TIP); return Math.min(.506, .5 * (1 - s) + .03 * smooth(0, .06, s) * (1 - s) + .1 * Math.sqrt(1 - s) * smooth(.2, 1, s)); }
  setPaperNow(name) {
    this.paper = name; const p = PAPERS[name];
    if (!this.mat) { this.mat = paperMaterial(p); return; }
    const u = this.mat.userData.u; u.uIn.value.set(p.in); u.uOut.value.set(p.out); u.uPrint.value.set(p.print); u.uKind.value = p.kind;
    this.blockM.color.set(p.out); this.rm.color.set(p.ribbon); this.rm.sheenColor.set(p.ribbon).lerp(new THREE.Color('#fff'), .55);
  }
  setProduct(tex, shade) { this.pm.map = tex; this.sm.map = shade; this.pm.needsUpdate = this.sm.needsUpdate = true; }
  dispose() { this.stage.scene.remove(this.g); this.stage.parcels.delete(this); this.g.traverse(o => o.geometry?.dispose()); }

  update(time) {
    const s = this.s; this.g.visible = s.alpha > .003 && s.size > 1; if (!this.g.visible) return;
    { const m = s.size * 1.5, y = s.y + this.stage.scroll * s.sc; if (Math.abs(s.x) > this.stage.w / 2 + m || Math.abs(y) > this.stage.h / 2 + m) { this.g.visible = false; return; } }
    this.g.position.set(s.x, s.y + this.stage.scroll * s.sc, s.z); this.g.scale.setScalar(s.size); this.g.rotation.z = s.rot;
    this.inner.rotation.set(s.tx, s.ty, 0);
    /* petals */
    const st = .42, F = s.fold;
    for (let i = 0; i < 4; i++) {
      const raw = F * (1 + 3 * st) - i * st, f = F < 0 ? F : clamp(raw);
      const breathe = (Math.sin(time * 1.1 + this.seed + i * 1.7) * 1.6 + this.stage.gust * (i < 2 ? 5 : 11) * (i % 2 ? 1 : -1)) * (1 - smooth(0, .5, f)) * s.wind;
      const A1o = lerp(74, 17, s.wide), Co = lerp(-40, 16, s.wide), up = smooth(0, .6, f), over = smooth(.3, 1, f);
      const tk = clamp(s.tuck), A1 = lerp((F < 0 ? A1o + F * 40 : lerp(A1o, 90, up)) + breathe, -178, tk), C = (lerp(Co, 0, smooth(.2, 1, f)) + breathe * .8 + Math.sin(f * Math.PI) * 26) * (1 - tk) - Math.sin(tk * Math.PI) * 30, A2 = 89.2 * over;
      const g = this.petals[i].geometry, P = g.attributes.position.array, N = g.attributes.normal.array, O = g.attributes.ao.array;
      let y = .5, z = 0, pt = 0; const layer = over * .0045 * (i + 1) - tk * (.006 + .003 * i);
      const phi = t => (A1 * smooth(-.012, .06, t) + A2 * smooth(DEPTH - .05, DEPTH + .05, t) + C * smooth(DEPTH * .5, LEN, t)) * RAD;
      for (let j = 0; j <= NJ; j++) {
        const t = rowT(j), dt = t - pt, a = phi(t); pt = t;
        if (j) { const m = phi(t - dt / 2); y += Math.cos(m) * dt; z += Math.sin(m) * dt; }
        const h = this.half(t), cup = .07 * h * (1 - over) * smooth(DEPTH, LEN * .8, t);
        const ao = 1 - .20 * Math.exp(-t * 9) * Math.sin(Math.min(90, Math.abs(A1)) * RAD) * (1 - over * .7);
        for (let k = 0; k <= NI; k++) {
          const q = (j * (NI + 1) + k), u = k / NI * 2 - 1, o = q * 3, x = u * h, c = cup * (u * u);
          P[o] = x; P[o + 1] = y - Math.sin(a) * c; P[o + 2] = z + Math.cos(a) * c + layer + .001;
          N[o] = -.07 * (1 - over) * smooth(DEPTH, LEN * .8, t) * u * 2; N[o + 1] = -Math.sin(a); N[o + 2] = Math.cos(a); O[q] = ao;
        }
      }
      for (const k of ['position', 'normal', 'ao']) g.attributes[k].needsUpdate = true;
    }
    const cl = smooth(.25, .95, F), ba = this.base.geometry.attributes.ao; ba.array.fill(lerp(lerp(.97, 1, s.wide), .6, cl)); ba.needsUpdate = true;
    this.block.visible = F > .985; this.base.scale.setScalar(Math.max(.001, s.sheet)); for (const m of this.petals) { m.scale.setScalar(Math.max(.001, s.sheet)); m.visible = s.sheet > .01 && s.tuck < .995; } this.base.visible = s.sheet > .01;
    /* product */
    const sc = s.pscale * lerp(1.0, .8, smooth(0, .6, F)); const zf = .05 + s.lift * .9;
    this.prod.visible = this.shade.visible = F < .995;
    this.prod.scale.setScalar(sc * (1 + s.pop)); this.prod.position.set(0, .015 + s.lift * .12, zf); this.prod.rotation.z = s.prot;
    this.pm.color.setScalar(lerp(1, .62, cl)); this.pm.opacity = s.alpha;
    this.shade.scale.setScalar(sc * 1.43 * (1 + s.lift * .2)); this.shade.position.set(.03 + s.lift * .1, -.035 - s.lift * .13, .012); this.shade.rotation.z = s.prot;
    this.sm.opacity = lerp(.3, .24, clamp(s.lift)) * s.alpha * lerp(.45, 1, s.sheet); this.sm.depthTest = F > .03;
    /* ribbon */
    this.bandM.visible = s.band > .002; this.bowM.visible = s.bow > .002 || s.pull > 0;
    if (this.bandM.visible) this.drawBand(s, time); if (this.bowM.visible) this.drawBow(s, time);
    /* table shadow */
    const span = lerp(lerp(lerp(1.62, 2.2, s.wide), 1.72, smooth(0, .6, F)), 1.8, clamp(s.tuck)); this.ground.scale.setScalar(span); this.ground.position.set(.045 + s.drop * .1, -.075 - s.drop * .3, -.02 - s.z / s.size);
    this.gm.opacity = lerp(lerp(.2, .16, s.wide) * (1 - .45 * clamp(s.tuck)), .34, smooth(0, .7, F)) * s.ground * s.alpha * s.sheet;
  }
  /* the cross of ribbon: grows from one side to the other */
  drawBand(s, time) {
    const top = DEPTH + .03, e = .512, total = 2 * top + 2 * e, hw = .052;
    const at = q => { const l = q * total; let x, z; if (l < top) { x = -e; z = l; } else if (l < top + 2 * e) { x = -e + l - top; z = top; } else { x = e; z = top - (l - top - 2 * e); }
      const r = .035, c = Math.min(Math.abs(l - top), Math.abs(l - top - 2 * e)); if (c < r) { const k = (1 - c / r) * r * .3; z -= k * .8; x -= Math.sign(x) * k * .8; } return [x, z]; };
    const b = s.band, un = s.pull > 1 ? clamp(s.pull - 1) : 0;
    for (let d = 0; d < 2; d++) {
      const grow = clamp(b * 1.7 - d * .7), W = d ? V(1, 0, 0) : V(0, 1, 0);
      for (let half = 0; half < 2; half++) {
        const id = d * 2 + half, a = half ? .5 + .5 * un : 0, c = half ? 1 : .5 - .5 * un, a1 = Math.min(a, grow), c1 = Math.min(c, grow);
        if (c1 - a1 < .002) { this.bandS.hide(id); continue; }
        this.bandS.put(id, t => { const q = lerp(a1, c1, t), [x, z] = at(q), tip = grow < 1 ? smooth(.16, 0, grow - q) * .1 * Math.min(1, grow * 5) : 0;
          const fly = un * smooth(.25, 1, half ? 1 - t : t) * .12, zz = z + tip + fly + (d ? .004 : 0); return { p: d ? V(0, -x, zz) : V(x, 0, zz), w: W, h: hw * (1 - .08 * tip), puff: 0 }; });
      }
    }
    this.bandS.done();
  }
  /* the bow. s.bow grows it, s.pull (0-1) drags one tail to (px,py) and eats the loops */
  drawBow(s, time) {
    const S = this.bowS, z0 = DEPTH + .035, B = s.bow, q = s.pull, w = .062, live = clamp(q);
    const lens = [clamp(B * 1.5 - .3) * (1 - smooth(0, .62, live)), clamp(B * 1.5 - .5) * (1 - smooth(.3, .95, live))];
    for (let i = 0; i < 2; i++) {
      const L = .37 * lens[i], H = .1 * lens[i], dir = i ? -1 : 1, al = (i ? 180 - 17 : 17) * RAD + Math.sin(time * .9 + i) * .012, tau = .62, ca = Math.cos(al), sa = Math.sin(al);
      if (L < .012) { S.hide(i); continue; }
      S.put(i, t => { const sn = Math.sin(Math.PI * t), x = L * Math.pow(sn, .72), pl = -H * Math.sin(2 * Math.PI * t) * .95, up = H * .95 * sn;
        const yy = -pl * Math.sin(tau) * 1.25, zz = z0 + .018 + up + pl * Math.cos(tau);
        const wx = 0, wy = Math.cos(tau) * .96, wz = Math.sin(tau) * .55, hw = w * (.38 + .74 * Math.pow(sn, .8));
        return { p: V(x * ca - yy * sa * 1, x * sa * 1 + yy * Math.abs(ca), Math.max(zz, z0 + .006)), w: V(-wy * sa * dir, wy * Math.abs(ca), wz).normalize(), h: hw, puff: .011 * Math.pow(1 - sn, 2) }; });
    }
    for (let i = 0; i < 2; i++) {   // tails
      const g = clamp(B * 1.6 - .6 * (i ? 1 : .8)); const side = i ? -1 : 1; if (g < .02) { S.hide(2 + i); continue; }
      let E = V(side * .235, -.43, z0 + .004), M = V(side * .035, -.2, z0 + .05), slack = 1;
      if (i === 0 && q > 0) { E = V(s.px, s.py, z0 + .16 + .1 * live); M = V(lerp(.05, s.px * .45, .8), lerp(-.18, s.py * .42, .8), z0 + .09); slack = clamp(1 - live * 1.5); }
      if (i === 1 && q > 0) E.multiplyScalar(1 - .45 * live), E.z = z0 + .004;
      const P0 = V(side * .012, -.02, z0 + .035), sway = Math.sin(time * 1.05 + i * 2) * .012;
      S.put(2 + i, t0 => { const t = t0 * g, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
        const p = V(P0.x * a + M.x * b + (E.x + sway) * c, P0.y * a + M.y * b + E.y * c, P0.z * a + M.z * b + E.z * c); p.z += .02 * Math.sin(t * 7 + i) * slack * t; p.x += .022 * Math.sin(t * 5.2 + i * 1.3) * slack * side;
        if (s.slip > 0) { const d = i ? V(-.5, -.8, 0) : V(s.px, s.py, 0); d.normalize(); p.x += d.x * s.slip * 3.4; p.y += d.y * s.slip * 3.4 + Math.sin(t * 4 + s.slip * 5) * .06 * s.slip; p.z += .25 * s.slip; }
        const T = V((M.x - P0.x) * (1 - t) + (E.x - M.x) * t, (M.y - P0.y) * (1 - t) + (E.y - M.y) * t, 0).normalize(), tw = (.42 * Math.sin(t * 5.5 + i * 2 + time * .5) * slack + (i === 0 ? live * .5 * Math.sin(t * 9) : 0)) * smooth(0, .3, t);
        const W = V(-T.y * Math.cos(tw), T.x * Math.cos(tw), Math.sin(tw)); return { p, w: W, h: w * (.5 + .5 * smooth(0, .35, t)), puff: .006 * (1 - smooth(0, .4, t)), notch: smooth(.93, 1, t0) * .055 }; });
    }
    const k = smooth(0, .35, B) * (1 - smooth(.86, 1, live)); if (k < .02) S.hide(4); else S.put(4, t => { const a = lerp(-112, 112, t) * RAD; return { p: V(0, .058 * Math.sin(a) * k, z0 + .012 + .072 * Math.cos(a) * k), w: V(1, .1, 0).normalize(), h: .043 * k * (1 + .12 * Math.cos(a)), puff: .005 }; });
    S.done();
  }
  /* centre of the loose tail end, in screen px relative to the parcel centre */
  tailEnd() { return { x: .235 * this.s.size, y: .43 * this.s.size }; }
}

export class Stage {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
    r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0);
    this.scene = new THREE.Scene(); this.parcels = new Set(); this.gust = 0; this.scroll = 0; this.ticks = new Set();
    this.env = this.makeEnv();
    this.cam = new THREE.PerspectiveCamera(20, 1, 10, 8000);
    this.key = new THREE.DirectionalLight('#ffffff', 1.95); this.key.castShadow = true;
    const S = this.key.shadow; S.mapSize.set(1536, 1536); S.radius = 9; S.blurSamples = 18; S.bias = -.0006; S.normalBias = .6;
    this.scene.add(this.key, this.key.target, new THREE.HemisphereLight('#ffffff', '#f1f1f6', 1.5));
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x20202c, opacity: .11 })); this.floor.receiveShadow = true; this.floor.renderOrder = -3; this.scene.add(this.floor);
    this.t0 = performance.now(); this.last = this.t0;
  }
  makeEnv() {   // a white studio with two soft boxes, for the satin
    const s = new THREE.Scene(); s.background = new THREE.Color('#86868c');
    const box = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    box(5, 5, -5, 5, 6, '#fff', 5); box(3, 7, 7, 1, 3, '#fff', 1.6); box(8, 2, 0, -7, 4, '#ffffff', 1.2);
    const p = new THREE.PMREMGenerator(this.r), t = p.fromScene(s, .03).texture; p.dispose(); return t;
  }
  size(w, h) {
    this.w = w; this.h = h; this.r.setSize(w, h, false); const c = this.cam; c.aspect = w / h; c.position.z = h / 2 / Math.tan(c.fov / 2 * RAD); c.near = c.position.z * .4; c.far = c.position.z * 1.4; c.updateProjectionMatrix();
    this.key.position.set(-300, 340, 900); const m = Math.max(w, h) * .62, k = this.key.shadow.camera; k.left = -m; k.right = m; k.top = m; k.bottom = -m; k.near = 60; k.far = 1500; k.updateProjectionMatrix();
    this.floor.scale.set(w * 1.4, h * 1.4, 1); this.floor.position.z = -4;
  }
  frame(now) {
    const dt = Math.min(this.cap || .08, (now - this.last) / 1000); this.last = now; const t = (now - this.t0) / 1000;
    for (const f of [...this.ticks]) f(dt, t); this.gust *= Math.pow(.02, dt);
    for (const p of this.parcels) p.update(t); this.r.render(this.scene, this.cam);
  }
}


/* The road a gift travels: a ribbon laid across the screen. */
export class Road {
  constructor(stage, color, rest, seg = 150) {
    this.stage = stage; this.g = new THREE.Group(); this.a = new Strips(1, seg, 4); this.b = new Strips(1, seg, 4);
    this.m = satin(color, stage.env); this.rm = new THREE.MeshStandardMaterial({ color: rest, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0 });
    for (const [s, m] of [[this.b, this.rm], [this.a, this.m]]) { const k = new THREE.Mesh(s.geo, m); k.castShadow = s === this.a; k.receiveShadow = true; k.frustumCulled = false; this.g.add(k); }
    this.s = { t: 0, grow: 0 }; stage.scene.add(this.g); this.g.visible = false;
  }
  colors(c, rest) { this.m.color.set(c); this.m.sheenColor.set(c).lerp(new THREE.Color('#fff'), .55); this.rm.color.set(rest); }
  path(pts) { this.curve = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'); this.curve.arcLengthDivisions = 300; this.curve.updateArcLengths(); }
  at(t) { return this.curve.getPointAt(clamp(t)); }
  update(time) {
    if (!this.g.visible) return; const W = 11;
    const put = (S, a, b, z, live) => S.put(0, u => { const t = lerp(a, b, u), p = this.curve.getPointAt(clamp(t)), T = this.curve.getTangentAt(clamp(t));
      const tw = live ? Math.sin(t * 26 + time * .5) * .55 : 0; p.z = z + (live ? 5 + Math.sin(t * 17) * 4 : 0); return { p, w: V(-T.y * Math.cos(tw), T.x * Math.cos(tw), Math.sin(tw)), h: live ? W : W * .82, puff: 0, notch: smooth(.985, 1, u) * 10 }; });
    if (this.s.grow > .01) { put(this.b, 0, this.s.grow, -2, false); this.b.done(); } else { this.b.hide(0); this.b.done(); }
    const e = Math.min(this.s.t, this.s.grow); if (e > .01) { put(this.a, 0, e, 1, true); this.a.done(); } else { this.a.hide(0); this.a.done(); }
  }
}

/* The hang tag people scan. It swings on a ribbon from the top of the screen. */
export class Tag {
  constructor(stage, ribbon) {
    this.stage = stage; this.g = new THREE.Group(); this.s = { x: 0, y: 0, size: 200, drop: 0 }; this.a = 0; this.v = 0; this.tw = 0; this.push = 0;
    const h = 1.46, c = .2, sh = new THREE.Shape(); sh.moveTo(-.5 + .06, -h / 2); sh.lineTo(.5 - .06, -h / 2); sh.quadraticCurveTo(.5, -h / 2, .5, -h / 2 + .06); sh.lineTo(.5, h / 2 - c); sh.quadraticCurveTo(.5, h / 2 - c + .05, .46, h / 2 - c + .09); sh.lineTo(.5 - c - .03, h / 2 - .02); sh.quadraticCurveTo(.5 - c - .06, h / 2, .5 - c - .12, h / 2); sh.lineTo(-.5 + c + .12, h / 2); sh.quadraticCurveTo(-.5 + c + .06, h / 2, -.5 + c + .03, h / 2 - .02); sh.lineTo(-.46, h / 2 - c + .09); sh.quadraticCurveTo(-.5, h / 2 - c + .05, -.5, h / 2 - c); sh.lineTo(-.5, -h / 2 + .06); sh.quadraticCurveTo(-.5, -h / 2, -.5 + .06, -h / 2);
    const hole = new THREE.Path(); hole.absarc(0, h / 2 - .13, .042, 0, 7, true); sh.holes.push(hole); this.h = h;
    const geo = new THREE.ShapeGeometry(sh, 20), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + .5, p.getY(i) / h + .5);
    this.fm = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .9, side: THREE.DoubleSide, envMapIntensity: 0 }); this.card = new THREE.Mesh(geo, this.fm); this.card.castShadow = this.card.receiveShadow = true;
    this.edge = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#d5d5da', side: THREE.DoubleSide })); this.edge.position.z = -.012;
    this.body = new THREE.Group(); this.body.add(this.card, this.edge); this.g.add(this.body);
    this.st = new Strips(2, 60, 4); this.rib = new THREE.Mesh(this.st.geo, satin(ribbon, stage.env)); this.rib.castShadow = true; this.rib.frustumCulled = false; this.g.add(this.rib); stage.scene.add(this.g); this.g.visible = false;
  }
  face(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.fm.map = t; this.fm.needsUpdate = true; }
  update(dt, time) {
    if (!this.g.visible) return; const s = this.s, R = this.stage.h / 2 - s.y + 40 - (this.h / 2 - .13) * s.size;   // pivot sits above the screen
    for (let left = Math.min(dt, 1); left > 0; left -= .016) { const d = Math.min(.016, left); this.v = clamp(this.v + (-this.a * 15 - this.v * 1.1 + this.push) * d, -4, 4); this.push *= Math.pow(.001, d); this.a += this.v * d; } this.tw += (this.a * 1.5 + Math.sin(time * .9) * .05 - this.tw) * Math.min(1, dt * 4);
    this.g.position.set(s.x, this.stage.h / 2 + 40 + s.drop, 70); this.g.rotation.z = this.a;
    const y = -R - (this.h / 2 - .13) * s.size; this.body.position.set(0, y, 0); this.body.scale.setScalar(s.size); this.body.rotation.set(0, this.tw, 0);
    const top = -R, w = s.size * .036;
    for (let i = 0; i < 2; i++) this.st.put(i, t => { const e = i ? 1 : -1, q = t * t, tw = e * (.35 + Math.sin(t * 5 + i + time * .6) * .5), b = Math.sin(t * Math.PI) * s.size * .06 * e; return { p: V(b + e * w * .5 * (1 - t) , top * t + (t > .97 ? 0 : 0), (i ? 7 : 2) + Math.sin(t * 6 + i) * 3 - (t > .985 ? 8 * (i ? 0 : 1) : 0)), w: V(Math.cos(tw), 0, Math.sin(tw)), h: w * lerp(1, .62, smooth(.8, 1, t)), puff: 0 }; });
    this.st.done();
  }
}
