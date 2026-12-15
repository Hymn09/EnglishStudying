// 把 9MB 的整阶段词表拆成「轻量目录 + 100 词一包详解 + 全词索引」，
// 让词库/闪卡/听写/查词只加载真正用到的几十 KB。
// 用法：node tools/split-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'data');
const CHUNK = 100;

function load(rel, sandbox) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
}
const sandbox = { window: { __VERBA__: {} } };
vm.createContext(sandbox);
load('data/index.js', sandbox);
const V = sandbox.window.__VERBA__;
const stages = V.index.stages;

// 每阶段一个确定性的随机顺序：这样随机取一包 = 从整个阶段里均匀抽样，而不是总抽到字母表开头
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, seed) {
  const a = arr.slice(); const r = rng(seed);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const STAGE_CODE = {};
stages.forEach((s, i) => { STAGE_CODE[s.id] = 'abcdef'[i]; });
const dirs = [path.join(DATA, 'cat'), path.join(DATA, 'det')];
for (const d of dirs) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}

const lookup = {};
let totalRows = 0;
let catBytes = 0, detBytes = 0, detFiles = 0;

for (const st of stages) {
  load(`data/stages/${st.id}.js`, sandbox);
  const rows = V[`stage:${st.id}`];
  if (!rows || rows.length !== st.count) throw new Error(`阶段 ${st.id} 数量不符`);
  totalRows += rows.length;

  // 1) 轻量目录：[word, ipa, pos, zh, freq]
  const cat = rows.map((r) => [r[0], r[1] || '', r[2] || '', r[3] || '', r[10] || 0]);
  const catCode = `window.__VERBA__.reg("cat:${st.id}", ${JSON.stringify(cat)});\n`;
  fs.writeFileSync(path.join(DATA, 'cat', `${st.id}.js`), catCode);
  catBytes += Buffer.byteLength(catCode);

  // 2) 随机顺序切 100 词一包：[完整 11 列行]
  const shuffled = shuffle(rows, 0x9e3779b9 ^ (st.id.charCodeAt(0) * 131 + st.id.charCodeAt(1)));
  fs.mkdirSync(path.join(DATA, 'det', st.id), { recursive: true });
  for (let i = 0; i < shuffled.length; i += CHUNK) {
    const pack = shuffled.slice(i, i + CHUNK);
    const code = `window.__VERBA__.reg("det:${st.id}:${Math.floor(i / CHUNK)}", ${JSON.stringify(pack)});\n`;
    fs.writeFileSync(path.join(DATA, 'det', st.id, `${Math.floor(i / CHUNK)}.js`), code);
    detBytes += Buffer.byteLength(code); detFiles++;
  }
  shuffled.forEach((r, idx) => {
    const k = String(r[0]).toLowerCase();
    if (!(k in lookup)) {
      const code = STAGE_CODE[st.id] + Math.floor(idx / CHUNK).toString(36);
      lookup[k] = code;
    }
  });
  console.log(`${st.id}: ${rows.length} 词 → 目录 ${(Buffer.byteLength(catCode) / 1024).toFixed(0)}KB，详解 ${Math.ceil(rows.length / CHUNK)} 包`);
}

// 3) 全词索引：单字符串 "word=code,word=code"，运行时解析成对象
const lookupStr = Object.entries(lookup).map(([w, c]) => `${w}=${c}`).join(',');
const lookupCode = `window.__VERBA__.reg("lookup", ${JSON.stringify(lookupStr)});\n`;
fs.writeFileSync(path.join(DATA, 'lookup.js'), lookupCode);

// 运行时需要的少量常量
fs.writeFileSync(path.join(DATA, 'meta.js'), `window.__VERBA__.reg("dataMeta", ${JSON.stringify({ chunk: CHUNK, codes: STAGE_CODE })});\n`);

console.log(`合计 ${totalRows} 词，索引 ${Object.keys(lookup).length} 词`);
console.log(`目录 ${(catBytes / 1024).toFixed(0)}KB · 详解 ${detFiles} 包 ${(detBytes / 1024 / 1024).toFixed(1)}MB · 索引 ${(Buffer.byteLength(lookupCode) / 1024).toFixed(0)}KB`);
