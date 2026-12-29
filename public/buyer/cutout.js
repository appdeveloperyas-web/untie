// Lifts a product off its plain white shop background. Photos with a real background stay whole.
import * as THREE from 'three';
const S = 640;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export async function loadPhoto(src) {
  const img = await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
  return photoTextures(img);
}
export function photoTextures(img) {
  const c = canvas(S, S), x = c.getContext('2d', { willReadFrequently: true }), k = Math.min(S / img.width, S / img.height), w = img.width * k, h = img.height * k, ox = (S - w) / 2, oy = (S - h) / 2;
  x.drawImage(img, ox, oy, w, h);
  let px; try { px = x.getImageData(0, 0, S, S); } catch { px = null; }
  if (px && lift(px.data, Math.round(ox), Math.round(oy), Math.round(w), Math.round(h))) { x.putImageData(px, 0, 0); fit(c, x, px); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const s = canvas(200, 200), y = s.getContext('2d'); y.filter = 'blur(7px)'; y.drawImage(c, 30, 30, 140, 140);
  if (!('filter' in y)) { y.globalAlpha = .09; for (let i = 0; i < 24; i++) y.drawImage(c, 30 + Math.cos(i) * (i % 9), 30 + Math.sin(i) * (i % 9), 140, 140); y.globalAlpha = 1; }
  y.filter = 'none'; y.globalCompositeOperation = 'source-in'; y.fillStyle = '#000'; y.fillRect(0, 0, 200, 200);
  return { tex: t, shade: new THREE.CanvasTexture(s) };
}
function lift(d, ox, oy, w, h) {
  const at = (i, j) => (j * S + i) * 4, white = p => d[p + 3] < 20 || Math.min(d[p], d[p + 1], d[p + 2]) > 232, x1 = Math.min(S, ox + w) - 1, y1 = Math.min(S, oy + h) - 1;
  let edge = 0, n = 0; for (let i = ox; i <= x1; i += 4) { edge += white(at(i, oy + 1)) + white(at(i, y1 - 1)); n += 2; } for (let j = oy; j <= y1; j += 4) { edge += white(at(ox + 1, j)) + white(at(x1 - 1, j)); n += 2; }
  if (edge / n < .82) return false;                               // a real background: leave the photo as it is
  const seen = new Uint8Array(S * S), q = []; const push = (i, j) => { if (i < ox || j < oy || i > x1 || j > y1) return; const s = j * S + i; if (seen[s] || !white(s * 4)) return; seen[s] = 1; q.push(s); };
  for (let i = ox; i <= x1; i++) { push(i, oy); push(i, y1); } for (let j = oy; j <= y1; j++) { push(ox, j); push(x1, j); }
  while (q.length) { const s = q.pop(), i = s % S, j = (s / S) | 0; push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); }
  let cut = 0; for (let s = 0; s < seen.length; s++) if (seen[s]) { d[s * 4 + 3] = 0; cut++; }
  if (cut > w * h * .97) return false;                            // nothing left: it was almost all white
  for (let j = oy + 1; j < y1; j++) for (let i = ox + 1; i < x1; i++) { const s = j * S + i; if (seen[s]) continue; const k = seen[s + 1] + seen[s - 1] + seen[s + S] + seen[s - S]; if (k) { const p = s * 4, m = Math.min(d[p], d[p + 1], d[p + 2]); d[p + 3] = Math.round(255 * Math.min(1, Math.max(0, (255 - m) / 60)) * (1 - k * .12)); } }
  return true;
}
function fit(c, x, px) {                                            // use the whole square after the background is gone
  let a = S, b = S, r = 0, t = 0; const d = px.data; for (let j = 0; j < S; j += 2) for (let i = 0; i < S; i += 2) if (d[(j * S + i) * 4 + 3] > 24) { if (i < a) a = i; if (i > r) r = i; if (j < b) b = j; if (j > t) t = j; }
  const w = r - a, h = t - b; if (w < 20 || h < 20) return; const k = Math.min(S * .94 / w, S * .94 / h), o = canvas(S, S); o.getContext('2d').drawImage(c, a, b, w, h, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k); x.clearRect(0, 0, S, S); x.drawImage(o, 0, 0);
}
