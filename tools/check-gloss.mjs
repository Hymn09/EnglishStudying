// 检查每篇阅读的注释词是否都能在正文里被高亮到（与 views.js 里的正则同一套规则）
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} }; ctx.window.__VERBA__ = {}; vm.createContext(ctx);
for (const f of fs.readdirSync(path.join(ROOT, 'data/lessons'))) vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/lessons', f), 'utf8'), ctx);
const V = ctx.window.__VERBA__;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toRe = (k) => k.split(/\s+/).map(escRe).join('\\s+') + '(?:es|s|ed|ing)?';
let bad = 0, total = 0;
for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
  for (const r of V['lesson:' + lv].reading) {
    const keys = r.gloss.map(([en]) => en.toLowerCase()).sort((a, b) => b.length - a.length);
    const re = new RegExp('\\b(' + keys.map(toRe).join('|') + ')\\b', 'gi');
    const found = new Set((r.body.match(re) || []).map((m) => m.toLowerCase()));
    const miss = keys.filter((k) => !found.has(k) && ![...found].some((f) => f.startsWith(k.slice(0, k.length - 1)) && k.length > 3));
    total += keys.length; bad += miss.length;
    if (miss.length) console.log('✗', r.id, miss.join(', '));
  }
}
console.log(`注释词高亮覆盖：${total - bad}/${total}`);
process.exit(bad ? 1 : 0);
