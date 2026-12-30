// Says what still stands between this folder and the App Store.
import { readFileSync, existsSync } from 'node:fs';
const c = JSON.parse(readFileSync('config.json', 'utf8')), a = JSON.parse(readFileSync('app.json', 'utf8')).expo, todo = [];
const png = f => { const b = readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4 }; };
if (!c.supportEmail) todo.push('config.json: supportEmail (Apple needs a contact people can write to)');
if (!c.supabaseUrl || !c.supabaseKey) todo.push('config.json: Supabase address and key'); if (/secret|service_role/.test(c.supabaseKey)) todo.push('config.json holds a SECRET key. Use the publishable key.');
if (!/^[A-Z0-9]{10}$/.test(c.teamId ?? '')) todo.push('config.json: teamId (the Apple Team ID, so that a scanned tag opens the app)');
if (!a.extra?.eas?.projectId) todo.push('app.json: the Expo project ID (Expo adds it when the project is created)');
const i = png(a.icon); if (i.w !== 1024 || i.h !== 1024 || i.alpha) todo.push('assets/icon.png must be 1024 x 1024 with no transparency');
for (const [d, w, h] of [['6.9', 1320, 2868], ['6.3', 1206, 2622]]) for (let n = 1; n <= 5; n++) { const f = `store/screenshots/${d}/${n}.png`; if (!existsSync(f)) { todo.push('missing ' + f); continue; } const p = png(f); if (p.w !== w || p.h !== h || p.alpha) todo.push(`${f} must be ${w} x ${h} with no transparency`); }
console.log(todo.length ? 'Still to do:\n- ' + todo.join('\n- ') : 'Nothing missing in this folder.'); process.exitCode = todo.length ? 1 : 0;
