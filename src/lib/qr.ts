import qrcode from 'qrcode-generator';
export const qrRows = (text: string) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c) ? '1' : '0').join('')); };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
// Four tags on one Letter page, with a hole to punch and a line to cut.
export function tagSheet(name: string, rows: string[]) {
  const n = rows.length, q = rows.map((r, y) => [...r].map((c, x) => c === '1' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('');
  const tag = `<div class="t"><i></i><b>${esc(name)}</b><svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><path d="${q}"/></svg><span>Scan for my wishes</span></div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:Letter;margin:14mm}body{margin:0;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1d1d1f;display:flex;flex-wrap:wrap;gap:10mm;justify-content:center}.t{width:66mm;height:98mm;border:.3mm dashed #b9b9be;border-radius:7mm;box-sizing:border-box;padding:6mm;text-align:center;page-break-inside:avoid}i{display:block;width:5mm;height:5mm;border:.3mm solid #b9b9be;border-radius:50%;margin:0 auto 4mm}b{display:block;font-size:20pt;letter-spacing:-.02em;margin-bottom:3mm}svg{width:48mm;height:48mm;fill:#1d1d1f}span{display:block;margin-top:3mm;font-size:10pt;color:#6e6e73}</style></head><body>${tag.repeat(4)}</body></html>`;
}
