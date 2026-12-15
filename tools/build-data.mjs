// 输入：/tmp/verba-raw/*.txt（KyleBing/english-vocabulary 的 full_line_tsv 全字段词表 + COCA_20000 词频）
// 输出：data/stages/*.js、data/fields/*.js、data/index.js（全部是 window.__VERBA__ 赋值，file:// 也能直接打开）
import fs from 'fs';
import path from 'path';

const RAW = '/tmp/verba-raw';
const OUT = '/root/workspace/verba';
const SRC = 'https://github.com/KyleBing/english-vocabulary (full_line_tsv/full) + https://github.com/mahavivo/english-wordlists (COCA_20000)';

// 阶段顺序：词首次出现即归入该阶段（小学三~六年级合并为 A1）
const STAGE_SOURCES = [
  { id: 'a1', label: 'A1 入门', files: ['人教小学三年级', '人教小学四年级', '人教小学五年级', '人教小学六年级'] },
  { id: 'a2', label: 'A2 基础', files: ['初中'] },
  { id: 'b1', label: 'B1 进阶', files: ['高中'] },
  { id: 'b2', label: 'B2 独立', files: ['四级', '六级'] },
  { id: 'c1', label: 'C1 流利', files: ['考研', '托福', '雅思', 'SAT'] },
  { id: 'c2', label: 'C2 精通', files: ['GRE', '专四', '专八'] },
  { id: 'b2', label: 'B2 独立', files: ['商务英语'], bizOnly: true },
];

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const splitList = (s) => (s || '').split('¦').map(clean).filter(Boolean);

function parseLine(line) {
  const c = line.split('\t');
  const w = clean(c[0]).toLowerCase();
  if (!/^[a-z][a-z' -]{0,28}$/.test(w)) return null;
  const ipa = clean(c[2]) || clean(c[1]) || '';

  // col3: pos::zh::enDef¦...（小学词表里 pos 可能为空）
  const col6 = splitList(c[6]);
  const fallbackPos = (col6[0] || '').split('::')[0].trim() || '';
  const senses = splitList(c[3]).map((s) => {
    const p = s.split('::');
    const pos = clean(p[0]) || fallbackPos;
    const zh = clean(p[1]).replace(/^[；;，,\s]+/, '');
    const en = clean(p[2] || '');
    return { pos, zh, en };
  }).filter((s) => s.zh && s.zh !== '::').slice(0, 4);

  // col6: pos::zh::synonyms¦...（同反义/英文释义补充）
  const syns = [];
  splitList(c[6]).forEach((s) => {
    const p = s.split('::');
    if (p[2]) p[2].split(/[,，]/).map(clean).filter(Boolean).forEach((x) => syns.push(x));
  });

  const phrases = splitList(c[4]).map((s) => {
    const i = s.indexOf('::');
    return i > 0 ? [clean(s.slice(0, i)), clean(s.slice(i + 2))] : null;
  }).filter(Boolean).filter((p) => p[0] && p[1] && p[0].length < 40).slice(0, 6);

  const examples = splitList(c[5]).map((s) => {
    const i = s.indexOf('::');
    return i > 0 ? [clean(s.slice(0, i)), clean(s.slice(i + 2))] : null;
  }).filter(Boolean).filter((e) => e[0].length > 12 && e[0].length < 180 && e[1]).slice(0, 2);

  const etym = clean(c[9]).slice(0, 90);
  const exam = splitList(c[10]).map((s) => {
    const i = s.indexOf('::');
    return i > 0 ? clean(s.slice(0, i)) : null;
  }).filter(Boolean).filter((e) => e.length > 14 && e.length < 170).slice(0, 1);

  return { w, ipa, senses, syns: [...new Set(syns)].slice(0, 5), phrases, examples, etym, exam };
}

function loadCoca() {
  const map = new Map();
  fs.readFileSync(path.join(RAW, 'COCA_20000.txt'), 'utf8').split('\n').map(clean).filter(Boolean)
    .forEach((w, i) => { if (!map.has(w.toLowerCase())) map.set(w.toLowerCase(), i + 1); });
  return map;
}

const coca = loadCoca();
const dict = new Map(); // word -> record（跨表合并，取信息更全的一条）
const stageOf = new Map();

function absorb(rec, stageId) {
  const prev = dict.get(rec.w);
  if (!prev) {
    dict.set(rec.w, rec);
  } else {
    if (!prev.ipa && rec.ipa) prev.ipa = rec.ipa;
    if (rec.senses.length > prev.senses.length) prev.senses = rec.senses;
    if (prev.examples.length < 1 && rec.examples.length) prev.examples = rec.examples;
    if (prev.phrases.length < 2 && rec.phrases.length) prev.phrases = rec.phrases;
    if (prev.syns.length < 2 && rec.syns.length) prev.syns = rec.syns;
    if (!prev.etym && rec.etym) prev.etym = rec.etym;
    if (!prev.exam && rec.exam) prev.exam = rec.exam;
  }
  if (!stageOf.has(rec.w)) stageOf.set(rec.w, stageId);
}

const stats = {};
for (const st of STAGE_SOURCES) {
  for (const f of st.files) {
    const lines = fs.readFileSync(path.join(RAW, f + '.txt'), 'utf8').split('\n').filter(Boolean);
    let n = 0;
    for (const line of lines) {
      const rec = parseLine(line);
      if (!rec || !rec.senses.length) continue;
      if (st.bizOnly && stageOf.has(rec.w)) continue;
      absorb(rec, st.id);
      n++;
    }
    stats[f] = n;
  }
}

function pack(rec) {
  const pos = [...new Set(rec.senses.map((s) => s.pos))].join('/');
  const zh = rec.senses.map((s) => s.zh).join('；').slice(0, 110);
  const en = (rec.senses.find((s) => s.en) || {}).en || '';
  return [
    rec.w, rec.ipa, pos, zh, en.slice(0, 150),
    rec.phrases, rec.examples, rec.syns, rec.etym, rec.exam,
    coca.get(rec.w) || 0,
  ];
}

fs.mkdirSync(path.join(OUT, 'data/stages'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'data/fields'), { recursive: true });

const index = { stages: [], fields: [], meta: { words: dict.size, source: SRC } };
const perStage = {};
for (const [w, s] of stageOf) (perStage[s] ||= []).push(w);

const STAGE_META = {
  a1: { name: 'A1 入门', en: 'Breakthrough', cefr: 'A1', desc: '日常最基础的 800 词，能拼出简单句' },
  a2: { name: 'A2 基础', en: 'Waystage', cefr: 'A2', desc: '能应付熟悉的日常话题，简短交流' },
  b1: { name: 'B1 进阶', en: 'Threshold', cefr: 'B1', desc: '能读懂一般性文章，叙述经历与计划' },
  b2: { name: 'B2 独立', en: 'Vantage', cefr: 'B2', desc: '能就专业话题辩论，四六级核心词汇' },
  c1: { name: 'C1 流利', en: 'Effective Operational Proficiency', cefr: 'C1', desc: '学术与职场长文本，隐含意义理解' },
  c2: { name: 'C2 精通', en: 'Mastery', cefr: 'C2', desc: '接近母语者，GRE/专八级别的精确表达' },
};

for (const st of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
  const words = (perStage[st] || [])
    .map((w) => dict.get(w))
    .sort((a, b) => (coca.get(a.w) || 99999) - (coca.get(b.w) || 99999));
  const rows = words.map(pack);
  fs.writeFileSync(path.join(OUT, `data/stages/${st}.js`), `window.__VERBA__=window.__VERBA__||{};window.__VERBA__["stage:${st}"]=${JSON.stringify(rows)};`);
  const withEx = rows.filter((r) => r[6].length).length;
  index.stages.push({ id: st, ...STAGE_META[st], count: rows.length, withAudio: rows.filter((r) => r[1]).length, withExample: withEx });
}

// ---------- 领域词包 ----------
const { FIELDS } = await import('./fields.mjs');
const { SUPPLEMENT } = await import('./supplement.mjs');
const report = [];
for (const f of FIELDS) {
  const seen = new Set();
  const rows = [];
  const missing = [];
  for (const item of f.words) {
    const w = item.trim().toLowerCase();
    if (seen.has(w)) continue;
    seen.add(w);
    const rec = dict.get(w);
    if (rec) {
      rows.push(pack(rec));
    } else if (SUPPLEMENT[w]) {
      const s = SUPPLEMENT[w];
      rows.push([w, s.ipa || '', s.pos || '', s.zh || '', s.en || '', s.phrases || [], s.example ? [s.example] : [], [], '', [], coca.get(w) || 0]);
    } else {
      missing.push(w);
    }
  }
  rows.sort((a, b) => (a[10] || 99999) - (b[10] || 99999));
  const extra = {
    id: f.id, name: f.name, en: f.en, icon: f.icon, desc: f.desc,
    collocations: f.collocations || [],
    patterns: f.patterns || [],
    stages: f.stages || [],
  };
  fs.writeFileSync(path.join(OUT, `data/fields/${f.id}.js`), `window.__VERBA__=window.__VERBA__||{};window.__VERBA__["field:${f.id}"]=${JSON.stringify({ meta: extra, words: rows })};`);
  index.fields.push({ ...extra, count: rows.length });
  report.push(`${f.id} ${rows.length} 词，字典缺失补写 ${missing.length}${missing.length ? '：' + missing.slice(0, 12).join(',') : ''}`);
}

fs.writeFileSync(path.join(OUT, 'data/index.js'), `window.__VERBA__=window.__VERBA__||{};window.__VERBA__.index=${JSON.stringify(index)};`);
console.log('总词数', dict.size);
console.log(index.stages.map((s) => `${s.id} ${s.count} (例句 ${s.withExample})`).join(' | '));
report.forEach((r) => console.log('field', r));
