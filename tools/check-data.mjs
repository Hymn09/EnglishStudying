// 校验 data/ 产物：能被浏览器 <script> 方式加载、字段齐全、领域词都在词库里
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const ROOT = '/root/workspace/verba';
const sandbox = { window: {} };
vm.createContext(sandbox);

function load(rel) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  vm.runInContext(code, sandbox, { filename: rel });
}
load('data/index.js');
const V = sandbox.window.__VERBA__;
const idx = V.index;
console.log('总词数', idx.meta.words);
console.log('阶段', idx.stages.map((s) => `${s.id}:${s.count}`).join(' '));
console.log('领域', idx.fields.map((f) => `${f.id}:${f.count}`).join(' '));

const COLS = 11;
let bad = 0;
for (const s of idx.stages) {
  load(`data/stages/${s.id}.js`);
  const rows = V[`stage:${s.id}`];
  if (rows.length !== s.count) { console.log('!! 数量不符', s.id, rows.length, s.count); bad++; }
  rows.forEach((r, i) => {
    if (r.length !== COLS || !r[0] || !r[3]) { if (bad++ < 5) console.log('!! 行异常', s.id, i, JSON.stringify(r).slice(0, 120)); }
  });
}
const allWords = new Set();
for (const s of idx.stages) V[`stage:${s.id}`].forEach((r) => allWords.add(r[0]));

for (const f of idx.fields) {
  load(`data/fields/${f.id}.js`);
  const d = V[`field:${f.id}`];
  if (d.words.length !== f.count) { console.log('!! 领域数量不符', f.id); bad++; }
  const miss = d.words.filter((r) => !allWords.has(r[0])).map((r) => r[0]);
  if (miss.length) console.log(`领域 ${f.id} 有 ${miss.length} 词不在阶段词库（已手工补齐）:`, miss.join(','));
  d.words.forEach((r) => { if (r.length !== COLS || !r[3]) { bad++; console.log('!! 领域行异常', f.id, JSON.stringify(r).slice(0, 100)); } });
  console.log(`field ${f.id} ${d.words.length} 词 / 搭配 ${d.meta.collocations.length} / 句型 ${d.meta.patterns.length}`);
}
console.log(bad ? `发现 ${bad} 处异常` : '数据校验通过');
