// 生成「高中词书」数据：人教版（2019）高中英语 必修第一~三册 + 选择性必修第一~四册
// 输入：tools/pep-vocab.json（七册词汇，来自 https://github.com/lfcypo/pep-senior-eng-vocab-json）
//       现有 data/det/** 详解词条、data/lookup.js 全词索引
// 输出：data/books/{id}.js + data/index.js 里的 index.books 元数据
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(DATA, 'books');

const BOOKS = [
  { key: '必修第一册', id: 'bx1', short: '必修一', group: '必修', groupName: '必修英语', en: 'Compulsory 1', color: '#5b5bf0',
    titles: { 'Welcome Unit': 'Getting to know each other', 'Unit 1': 'Teenage Life', 'Unit 2': 'Travelling Around', 'Unit 3': 'Sports and Fitness', 'Unit 4': 'Natural Disasters', 'Unit 5': 'Languages' } },
  { key: '必修第二册', id: 'bx2', short: '必修二', group: '必修', groupName: '必修英语', en: 'Compulsory 2', color: '#2d9bf0',
    titles: { 'Unit 1': 'Cultural Heritage', 'Unit 2': 'Wildlife Protection', 'Unit 3': 'The Internet', 'Unit 4': 'History and Traditions', 'Unit 5': 'Music' } },
  { key: '必修第三册', id: 'bx3', short: '必修三', group: '必修', groupName: '必修英语', en: 'Compulsory 3', color: '#00b8a0',
    titles: { 'Unit 1': 'Festivals and Celebrations', 'Unit 2': 'Morals and Virtues', 'Unit 3': 'Diverse Cultures', 'Unit 4': 'Space Exploration', 'Unit 5': 'The Value of Money' } },
  { key: '选必修第一册', name: '选择性必修第一册', id: 'xx1', short: '选择性必修一', group: '选择性必修', groupName: '选择性必修英语', en: 'Selective Compulsory 1', color: '#ee4f8a',
    titles: { 'Unit 1': 'People of Achievement', 'Unit 2': 'Looking into the Future', 'Unit 3': 'Fascinating Parks', 'Unit 4': 'Body Language', 'Unit 5': 'Working the Land' } },
  { key: '选必修第二册', name: '选择性必修第二册', id: 'xx2', short: '选择性必修二', group: '选择性必修', groupName: '选择性必修英语', en: 'Selective Compulsory 2', color: '#f08a24',
    titles: { 'Unit 1': 'Science and Scientists', 'Unit 2': 'Bridging Cultures', 'Unit 3': 'Food and Culture', 'Unit 4': 'Journey Across a Vast Land', 'Unit 5': 'First Aid' } },
  { key: '选必修第三册', name: '选择性必修第三册', id: 'xx3', short: '选择性必修三', group: '选择性必修', groupName: '选择性必修英语', en: 'Selective Compulsory 3', color: '#7b61ff',
    titles: { 'Unit 1': 'Art', 'Unit 2': 'Healthy Lifestyle', 'Unit 3': 'Environmental Protection', 'Unit 4': 'Adversity and Courage', 'Unit 5': 'Poems' } },
  { key: '选必修第四册', name: '选择性必修第四册', id: 'xx4', short: '选择性必修四', group: '选择性必修', groupName: '选择性必修英语', en: 'Selective Compulsory 4', color: '#e2564a',
    titles: { 'Unit 1': 'Science Fiction', 'Unit 2': 'Iconic Attractions', 'Unit 3': 'Sea Exploration', 'Unit 4': 'Sharing', 'Unit 5': 'Launching Your Career' } },
];

/* ---------- 1) 加载现有详解行与 lookup ---------- */
const detMap = new Map();
const noop = () => {};
const sandbox = { window: { __VERBA__: { reg(k, d) {
  if (String(k).startsWith('det:')) { for (const r of d) detMap.set(String(r[0]).toLowerCase(), r); }
  if (k === '_lookupRaw' || k === 'lookup') sandbox.lookupRaw = d;
} } } };
for (const st of fs.readdirSync(path.join(DATA, 'det'))) {
  const dir = path.join(DATA, 'det', st);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { timeout: 5000 });
  }
}
vm.runInNewContext(fs.readFileSync(path.join(DATA, 'lookup.js'), 'utf8'), sandbox, { timeout: 5000 });
const CODE_STAGE = { a: 'a1', b: 'a2', c: 'b1', d: 'b2', e: 'c1', f: 'c2' };
const stageOfWord = (w) => {
  const raw = sandbox.lookupRaw || '';
  const i = raw.indexOf(w + '=');
  if (i < 0) return '';
  let j = raw.indexOf(',', i);
  const code = raw.slice(i + w.length + 1, j < 0 ? raw.length : j);
  return CODE_STAGE[code[0]] || '';
};

/* ---------- 2) 清洗 ---------- */
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
function normWord(raw) {
  let s = clean(raw).replace(/[‘’`]/g, "'").replace(/[“”"]/g, '').replace(/\u00a0/g, ' ');
  if (!s) return '';
  s = s.replace(/from\s*（then）\s*on/i, 'from then on');
  s = s.replace(/\s*[（(][^（()）]*(?:[）)]|$)/g, ' ');
  s = s.replace(/\s*abbr\.?\s*$/i, '');
  s = s.replace(/\.{2,}|…+/g, ' ');
  s = s.replace(/\s*\/\s*/g, '/');
  s = s.replace(/\s*,\s*/g, ', ');
  s = s.replace(/\s+/g, ' ').replace(/^[\s\-.,/]+|[\s\-.,/]+$/g, '');
  s = s.toLowerCase();
  if (s.length > 48) return '';
  if (/[^a-z][^a-z' ,/.-]/.test(s)) return '';
  if (!/^[a-z]/.test(s)) return '';
  return s;
}
function normPos(p) {
  return clean(p).replace(/\./g, '').replace(/\s*&\s*/g, '/').replace(/\s+/g, '').replace(/\/+/g, '/');
}
function cleanZh(s) {
  return clean(s).replace(/^[；;，,\s]+/, '').replace(/[；;，,\s]+$/, '').replace(/[；;]/g, '；');
}
function meaningOf(meanings) {
  const posSet = [];
  const zhList = [];
  for (const m of meanings || []) {
    const p = normPos(m.pos);
    const z = cleanZh(m.chinese);
    if (!z) continue;
    if (p && !posSet.includes(p)) posSet.push(p);
    if (!zhList.includes(z)) zhList.push(z);
  }
  return { pos: posSet.join('/'), zh: zhList.join('；') };
}
function cleanColls(list) {
  return (list || []).filter((p) => {
    if (!Array.isArray(p) || !p[0] || !p[1]) return false;
    const e = String(p[0]), z = String(p[1]);
    if (/[\n\r]/.test(e + z)) return false;
    if (e.length > 32 || z.length > 26) return false;
    if (/[\[\]【】]|成语/.test(z)) return false;
    if (/[\u4e00-\u9fff]/.test(e)) return false;
    const cjk = (z.match(/[\u4e00-\u9fff]/g) || []).length;
    if (cjk > 16) return false;
    if (/[A-Za-z]{4,}\s+[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(z)) return false;
    return true;
  }).slice(0, 6).map(([a, b]) => [clean(a), clean(b)]);
}
function cleanExamples(list) {
  return (list || []).filter((e) => Array.isArray(e) && e[0] && e[1] && String(e[0]).length < 200 && !/[\n\r]/.test(e[0] + e[1])).slice(0, 2);
}

/* ---------- 3) 生成每册 ---------- */
const pep = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'pep-vocab.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const indexBooks = [];

for (const B of BOOKS) {
  const src = pep.filter((x) => x.book === B.key);
  const seen = new Map(); // word -> { unit, meanings[] }
  const unitOrder = [];
  for (const x of src) {
    const w = normWord(x.english);
    if (!w) continue;
    if (!unitOrder.includes(x.unit)) unitOrder.push(x.unit);
    if (!seen.has(w)) seen.set(w, { word: w, unit: x.unit, meanings: [] });
    const rec = seen.get(w);
    if (!rec.unitSeen) rec.unitSeen = x.unit;
    // 同词在不同单元出现：以首次单元为准，释义合并
    if (x.meanings) rec.meanings.push(...x.meanings);
    // 统一单元归属按首次
  }

  const units = unitOrder.map((u) => ({ name: u, title: (B.titles || {})[u] || '', words: [] }));
  const rows = [];
  let missing = 0;
  for (const [w, rec] of seen) {
    if (rec.unitSeen && unitOrder.includes(rec.unitSeen)) {
      // 使用首次出现单元
    }
    const unitIdx = unitOrder.indexOf(rec.unit);
    if (unitIdx >= 0) units[unitIdx].words.push(w);
    const { pos, zh } = meaningOf(rec.meanings);
    const full = detMap.get(w);
    let row;
    if (full) {
      row = full.slice(0, 11);
      row[2] = pos || row[2];
      row[3] = zh || row[3];
      row[5] = cleanColls(row[5]);
      row[6] = cleanExamples(row[6]);
    } else {
      missing++;
      row = [w, '', pos, zh, '', [], [], [], '', [], 0];
    }
    row[11] = stageOfWord(w) || (row._ref && row._ref.stage) || '';
    rows.push(row);
  }
  for (const u of units) u.count = u.words.length;
  const meta = {
    id: B.id, name: B.name || B.key, short: B.short, group: B.group, groupName: B.groupName, en: B.en,
    color: B.color, count: rows.length, unitCount: units.length,
    desc: `人教版（2019）高中英语 · ${B.name || B.key} · ${units.length} 个单元 · ${rows.length} 词`,
  };
  const payload = { meta, units, rows };
  fs.writeFileSync(path.join(OUT, B.id + '.js'),
    `window.__VERBA__.reg(${JSON.stringify('book:' + B.id)}, ${JSON.stringify(payload)});\n`);
  indexBooks.push({ id: B.id, name: meta.name, short: B.short, group: B.group, groupName: B.groupName, en: B.en, color: B.color, count: meta.count, unitCount: meta.unitCount, desc: meta.desc });
  console.log(`${B.short}（${B.id}）: ${rows.length} 词 / ${units.length} 单元，缺详解 ${missing}，${(fs.statSync(path.join(OUT, B.id + '.js')).size / 1024).toFixed(0)} KB`);
}

/* ---------- 4) 写入 index.js 的 index.books（带标记，可重复执行） ---------- */
const idxPath = path.join(DATA, 'index.js');
let idx = fs.readFileSync(idxPath, 'utf8');
idx = idx.replace(/\n\/\* books-meta \*\/[\s\S]*?\/\* \/books-meta \*\//g, '');
idx += `\n/* books-meta */\nwindow.__VERBA__.index.books=${JSON.stringify(indexBooks)};\n/* /books-meta */\n`;
fs.writeFileSync(idxPath, idx);
console.log('已更新 data/index.js 的 index.books，共', indexBooks.length, '册，总计', indexBooks.reduce((a, b) => a + b.count, 0), '词');
