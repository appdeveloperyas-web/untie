// Draws assets/icon.png, splash.png and favicon.png.  node scripts/build-icon.mjs [output folder]
import { build } from 'esbuild'; import { chromium } from 'playwright-core'; import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'assets'; mkdirSync(out, { recursive: true });
const js = (await build({ entryPoints: ['scripts/icon.js'], bundle: true, minify: true, format: 'iife', write: false })).outputFiles[0].text;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function draw(name, box, query, bg) {
  const p = await (await b.newContext({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 4 })).newPage(); p.on('pageerror', e => console.log(String(e)));
  await p.route('http://icon.test/**', r => r.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:${bg ?? 'transparent'}"><canvas style="width:512px;height:512px;display:block"></canvas><script>${js.replace(/<\/script/g, '<\\/script')}</script></body></html>` }));
  await p.goto('http://icon.test/?' + query); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 }); await p.screenshot({ path: `${out}/${name}.png`, omitBackground: !bg, timeout: 90000 }); await p.close();
}
await draw('icon', 1024, process.env.ICON ?? 'size=500&edge=1&y=10', '#ffffff'); await draw('splash', 1024, 'size=330&y=8'); await draw('favicon', 128, 'size=400&edge=1&y=8');
await b.close();
