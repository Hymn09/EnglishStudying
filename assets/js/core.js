/* Verba core — 状态、SRS、图标、分块数据加载、朗读、路由 */
(function () {
  'use strict';

  const V = (window.__VERBA__ = window.__VERBA__ || {});
  V.reg = function (key, data) { V[key] = data; };
  // 登录后 auth.js 会给出本账号专属的存储键，每人的进度互不串扰
  const STORE_KEY = (window.__VERBA_USER__ && window.__VERBA_USER__.storeKey) || 'verba.state.v1';
  const DAY = 86400000;

  /* ---------- 小工具 ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return n != null ? a.slice(0, n) : a; };
  const fmt = (n) => (n >= 10000 ? (n / 10000).toFixed(1).replace(/\.0$/, '') + '万' : String(n));

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    cards: '<rect x="3" y="6" width="13" height="14" rx="2.5"/><path d="M8 3h9a2.5 2.5 0 0 1 2.5 2.5V16"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
    chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>',
    mic: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/><path d="M8 22h8"/>',
    head: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2" y="14" width="4" height="6" rx="1.5"/><rect x="18" y="14" width="4" height="6" rx="1.5"/>',
    pen: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 6.5 17.5 9.5"/>',
    check: '<path d="m4 12.5 5 5L20 6.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    back: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.8 1 2.6 2 3 .3-3-1-5.5 1-9z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="m19 7-3 7h6z"/><path d="M8 21h8"/>',
    plane: '<path d="M21 15.5 13 11V4.5a1.5 1.5 0 0 0-3 0V11L2 15.5V18l8-2.5V19l-2 1.5V22l4-1 4 1v-1.5L14 19v-3.5l7 2.5z"/>',
    mic2: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/>',
    leaf: '<path d="M20 4C10 4 4 9 4 17c0 1 .2 2 .5 3C13 20 20 14 20 4z"/><path d="M4 20c4-6 8-9 12-11"/>',
    sprout: '<path d="M12 21v-8"/><path d="M12 12c0-3.3 2.7-6 6-6 0 3.3-2.7 6-6 6z"/><path d="M12 15.5c0-2.8-2.2-5-5-5 0 2.8 2.2 5 5 5z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    crown: '<path d="M4 18h16"/><path d="M4 18 3 7l5 4 4-6 4 6 5-4-1 11"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    star: '<path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.4 6.5 20.4l1-6.3L3 9.7l6.2-.9z"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  };
  const icon = (name, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  /* ---------- 状态 ---------- */
  const DEFAULT = {
    stage: 'b1',
    dailyGoal: 20,
    field: 'business',
    theme: null,
    seenIntro: false,
    words: {},          // word -> { s:0|1|2, t, r, due, iv, ef, lapses, st }
    logs: {},           // date -> 复习条数
    lessons: {},        // lessonId -> { done:true, score, t }
    writing: {},        // lessonId -> text
    checks: {},         // lessonId -> [bool]
    wrong: {},          // word -> { n, t, from }
    cnt: {},            // stageId -> { l: 学习中, m: 已掌握 }
    answers: { n: 0, ok: 0 },   // 听写 / 测验作答统计
    pref: { autoSay: false, sfx: true, voice: 'auto', cloudVoice: 'en-US-AriaNeural' },
    xp: 0,
    sessions: 0,
  };

  function loadState() {
    let s;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      s = raw ? Object.assign({}, DEFAULT, JSON.parse(raw)) : Object.assign({}, DEFAULT);
    } catch (e) { s = Object.assign({}, DEFAULT); }
    s.words = s.words || {}; s.logs = s.logs || {}; s.lessons = s.lessons || {};
    s.writing = s.writing || {}; s.checks = s.checks || {}; s.wrong = s.wrong || {};
    s.cnt = s.cnt || {}; s.answers = s.answers || { n: 0, ok: 0 };
    s.pref = Object.assign({ autoSay: false, sfx: true, voice: 'auto', cloudVoice: 'en-US-AriaNeural' }, s.pref || {});
    return s;
  }

  const state = loadState();
  let saveTimer = null;
  function flush() {
    clearTimeout(saveTimer); saveTimer = null;
    const json = JSON.stringify(state);
    try { localStorage.setItem(STORE_KEY, json); } catch (e) { /* 忽略配额错误 */ }
    // 登录状态下同步到服务器账号，换设备登录同一账号可继续进度
    if (window.__VERBA_SYNC_STATE__) {
      try { window.__VERBA_SYNC_STATE__(json); } catch (e) { /* 同步失败不影响本地使用 */ }
    }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 160);
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  /* ---------- 间隔重复（简化版 SM-2） ---------- */
  function srsNext(prev, s, now) {
    const p = prev || {};
    let ef = p.ef || 2.5, iv = p.iv || 0, lapses = p.lapses || 0;
    let due;
    if (s === 0) {
      iv = 0; lapses++; ef = Math.max(1.3, ef - 0.2); due = now;
    } else if (s === 1) {
      ef = Math.max(1.3, ef - 0.05);
      iv = iv >= 1 ? Math.max(1, Math.round(iv * 0.55)) : 0;
      due = now + (iv >= 1 ? iv * DAY : 10 * 60000);
    } else {
      iv = iv >= 1 ? Math.max(iv + 1, Math.round(iv * ef)) : 1;
      ef = Math.min(2.8, ef + 0.03);
      due = now + iv * DAY;
    }
    return { ef: Math.round(ef * 100) / 100, iv, due, lapses };
  }
  function intervalLabel(prev, s) {
    const n = srsNext(prev, s, Date.now());
    if (s === 0) return '本轮再来';
    if (n.iv >= 1) return n.iv === 1 ? '1 天后' : n.iv + ' 天后';
    return '10 分钟后';
  }

  function bumpCounts(st, from, to) {
    if (!st) return;
    const c = state.cnt[st] || (state.cnt[st] = { l: 0, m: 0 });
    if (from === 1) c.l = Math.max(0, (c.l || 0) - 1);
    if (from === 2) c.m = Math.max(0, (c.m || 0) - 1);
    if (to === 1) c.l = (c.l || 0) + 1;
    if (to === 2) c.m = (c.m || 0) + 1;
  }

  function setWord(word, s, ctx) {
    const prev = state.words[word];
    const from = prev ? (prev.s || 0) : -1;
    const now = Date.now();
    const sch = srsNext(prev, s, now);
    const entry = Object.assign({}, prev || {}, {
      s, t: now, r: ((prev && prev.r) || 0) + 1,
      ef: sch.ef, iv: sch.iv, due: sch.due, lapses: sch.lapses,
    });
    const st = (ctx && ctx.st) || (prev && prev.st) || '';
    if (st) entry.st = st;
    state.words[word] = entry;
    if (st) {
      if (prev && prev.st && prev.st !== st) bumpCounts(prev.st, from, -1);
      bumpCounts(st, prev && prev.st === st ? from : -1, s);
    }
    const d = today();
    state.logs[d] = (state.logs[d] || 0) + 1;
    state.xp += s === 2 ? 6 : 3;
    save();
    return entry;
  }
  function resetWord(word) {
    const prev = state.words[word];
    if (!prev) return;
    if (prev.st) bumpCounts(prev.st, prev.s, -1);
    delete state.words[word];
    save();
  }
  function wordState(w) { return (state.words[w] && state.words[w].s) || 0; }
  function isDue(w) {
    const e = state.words[w];
    if (!e) return false;
    if (e.s !== 2) return true;
    return !!(e.due && e.due <= Date.now());
  }
  function reviewCount() {
    let n = 0; const now = Date.now();
    for (const k in state.words) { const e = state.words[k]; if (e.s !== 2 || (e.due && e.due <= now)) n++; }
    return n;
  }
  function wrongAdd(word, from) {
    const w = state.wrong[word] || { n: 0, t: 0 };
    w.n++; w.t = Date.now(); if (from) w.from = from;
    state.wrong[word] = w;
    save();
  }
  function wrongDel(word) {
    if (state.wrong[word]) { delete state.wrong[word]; save(); }
  }
  function addAnswer(ok) {
    state.answers.n++; if (ok) state.answers.ok++;
    save();
  }

  function streak() {
    let n = 0; const d = new Date();
    for (;;) {
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      if (state.logs[k]) { n++; d.setDate(d.getDate() - 1); } else break;
    }
    return n;
  }
  const todayCount = () => state.logs[today()] || 0;

  function progressOf(rows) {
    let learning = 0, mastered = 0;
    for (const r of rows) { const s = wordState(r[0]); if (s === 1) learning++; else if (s === 2) mastered++; }
    return { total: rows.length, learning, mastered, pct: rows.length ? Math.round((mastered / rows.length) * 100) : 0 };
  }
  function stageProgress(id) {
    const meta = (V.index.stages.find((s) => s.id === id)) || { count: 0 };
    const c = state.cnt[id] || { l: 0, m: 0 };
    const total = meta.count || 0;
    return { total, learning: c.l || 0, mastered: c.m || 0, pct: total ? Math.min(100, Math.round(((c.m || 0) / total) * 100)) : 0 };
  }

  /* ---------- 数据加载（file:// 下也能用 script 标签） ---------- */
  const pending = {};
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => { s.remove(); res(); };
      s.onerror = () => { s.remove(); rej(new Error('加载失败：' + src)); };
      document.head.appendChild(s);
    });
  }
  async function load(rel, key) {
    if (V[key]) return V[key];
    if (pending[key]) return pending[key];
    const src = 'data/' + rel;
    const inline = window.__VERBA_DATA__;
    const task = (async () => {
      try {
        if (inline && inline.has(src)) await inline.load(src);
        else await loadScript(src);
        if (!V[key]) throw new Error('数据异常：' + rel);
        return V[key];
      } catch (e) { delete pending[key]; throw e; }
    })();
    pending[key] = task;
    return task;
  }
  const CHUNK = 100;
  const CODE_STAGE = { a: 'a1', b: 'a2', c: 'b1', d: 'b2', e: 'c1', f: 'c2' };
  const catData = (id) => load(`cat/${id}.js`, `cat:${id}`);
  const detData = (id, n) => load(`det/${id}/${n}.js`, `det:${id}:${n}`);
  const fieldData = (id) => load(`fields/${id}.js`, `field:${id}`);
  const lessonData = (id) => load(`lessons/${id}.js`, `lesson:${id}`);
  const bookData = (id) => load(`books/${id}.js`, `book:${id}`);

  const lookup = () => {
    if (V._lookup) return Promise.resolve(V._lookup);
    if (!V._lookupTask) {
      V._lookupTask = load('lookup.js', '_lookupRaw').then((raw) => {
        const o = Object.create(null);
        if (typeof raw === 'string') {
          let i = 0;
          const n = raw.length;
          while (i < n) {
            let j = raw.indexOf(',', i); if (j < 0) j = n;
            const eq = raw.indexOf('=', i);
            if (eq > 0 && eq < j) o[raw.slice(i, eq)] = raw.slice(eq + 1, j);
            i = j + 1;
          }
        }
        V._lookup = o;
        return o;
      }).catch((e) => { V._lookupTask = null; throw e; });
    }
    return V._lookupTask;
  };
  async function refOf(word) {
    const L = await lookup();
    const code = L[String(word).toLowerCase()];
    if (!code) return null;
    const stage = CODE_STAGE[code[0]];
    if (!stage) return null;
    return { stage, chunk: parseInt(code.slice(1), 36) || 0 };
  }
  const rowCache = V._rowCache = {};
  async function wordRow(word) {
    const key = String(word).toLowerCase();
    if (rowCache[key]) return rowCache[key];
    const ref = await refOf(word);
    if (!ref) return null;
    const rows = await detData(ref.stage, ref.chunk);
    const hit = rows.find((r) => r[0].toLowerCase() === key) || rows.find((r) => r[0] === word);
    if (hit) { try { hit._ref = ref; } catch (e) { /* 冻结数组忽略 */ } rowCache[key] = hit; }
    return hit || null;
  }

  /* 用全词索引校准各阶段计数（后台执行一次；也顺带补全旧数据缺的阶段字段） */
  async function reconcileCounts() {
    let L;
    try { L = await lookup(); } catch (e) { return false; }
    const cnt = {};
    for (const s of V.index.stages) cnt[s.id] = { l: 0, m: 0 };
    for (const w in state.words) {
      const e = state.words[w];
      const code = L[w.toLowerCase()];
      const st = code ? CODE_STAGE[code[0]] : '';
      if (st && e.st !== st) e.st = st;
      if (!st) continue;
      if (e.s === 1) cnt[st].l++;
      else if (e.s === 2) cnt[st].m++;
    }
    const changed = JSON.stringify(cnt) !== JSON.stringify(state.cnt);
    state.cnt = cnt;
    if (changed) save();
    return changed;
  }

  const stageMeta = (id) => V.index.stages.find((s) => s.id === id);
  const fieldMeta = (id) => V.index.fields.find((f) => f.id === id);
  const bookMeta = (id) => (V.index.books || []).find((b) => b.id === id);
  const stageColor = (id) => `var(--s-${id})`;

  /* ---------- 朗读 ----------
     引擎优先级（auto）：云端人声（线上部署 server.py，微软 Edge 神经网络语音，标准播音腔）
     > 本地神经语音 Piper（离线） > 系统语音 > 轻量备用 eSpeak。
     neural / system / embedded / remote 可在设置里手选。 */
  const CLOUD_VOICES = [
    ['en-US-AriaNeural', '美音女声 · Aria'],
    ['en-US-GuyNeural', '美音男声 · Guy'],
    ['en-US-JennyNeural', '美音女声 · Jenny'],
    ['en-US-AndrewNeural', '美音男声 · Andrew'],
    ['en-GB-HollieNeural', '英音女声 · Hollie'],
    ['en-GB-OliverNeural', '英音男声 · Oliver'],
  ];
  const remote = { status: 'unknown', promise: null, voices: CLOUD_VOICES };
  let speakSeq = 0;
  let embPromise = null;
  let ttsCtx = null;
  let ttsSource = null;
  let neuralLastToast = 0;
  let neuralFailToast = false;
  let remoteFailToast = false;
  const piperBase = 'assets/tts/piper/';
  const neural = { status: 'idle', promise: null, session: null, ort: null, phonemize: null, error: null, phonChain: Promise.resolve(), wasmUrl: null };
  function notifyTts() {
    try { if (typeof tts !== 'undefined' && typeof tts.onstatus === 'function') tts.onstatus(); } catch (e) { /* 忽略 */ }
  }
  /* 探测云端语音服务（线上部署 server.py 时存在 /api/tts/ping）；静态托管/本地文件打开会快速失败 */
  function probeRemote(force) {
    if (remote.status === 'ready' && !force) return Promise.resolve(true);
    if (remote.promise) return remote.promise;
    remote.status = 'checking';
    notifyTts();
    const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 2500);
    remote.promise = fetch('api/tts/ping', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('off'))))
      .then((j) => {
        if (!j || !j.ok) throw new Error('off');
        remote.status = 'ready';
        if (Array.isArray(j.voices) && j.voices.length) {
          const ok = j.voices.filter((v) => Array.isArray(v) && v.length >= 2 && /^en-[A-Z]{2}-[A-Za-z]+Neural$/.test(v[0]));
          if (ok.length) remote.voices = ok.map((v) => [v[0], String(v[1])]);
        }
        return true;
      })
      .catch(() => { remote.status = 'off'; return false; })
      .then((ok) => { clearTimeout(timer); remote.promise = null; notifyTts(); return ok; });
    return remote.promise;
  }
  /* 在线人声（无需后端、无需密钥）：
     单词 / 不超过 3 个词的短语走有道词典发音，整句走百度翻译语音，用 <audio> 直接播放。
     适合 GitHub Pages 这类纯静态托管；任一接口不通会自动回退到本地神经语音。 */
  const online = { status: 'idle' };
  let onlineEl = null;
  let onlineFailToast = false;
  function stopOnline() {
    if (!onlineEl) return;
    const el = onlineEl;
    onlineEl = null;
    try { el.onplaying = null; el.onended = null; el.onerror = null; el.pause(); el.removeAttribute('src'); } catch (e) { /* 忽略 */ }
  }
  const PHRASE_RE = /^[A-Za-z][A-Za-z'’\-]*(?: [A-Za-z][A-Za-z'’\-]*){0,2}$/;
  /* 把长文本切成 ≤180 字符的句子块，逐块播放（百度接口单次请求太长会变慢或被截断） */
  function onlineChunks(text) {
    const clean = String(text).replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (PHRASE_RE.test(clean)) return [clean];
    const sents = clean.match(/[^.!?。！？]+[.!?。！？]*\s*/g) || [clean];
    const out = [];
    let cur = '';
    const push = () => { if (cur) out.push(cur); cur = ''; };
    const add = (s) => {
      const t = s.trim();
      if (!t) return;
      if ((cur ? cur + ' ' + t : t).length <= 180) { cur = cur ? cur + ' ' + t : t; return; }
      push();
      if (t.length <= 180) { cur = t; return; }
      let rest = t;
      while (rest.length > 180) {
        let cut = rest.lastIndexOf(' ', 180);
        if (cut < 60) cut = 180;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      cur = rest;
    };
    sents.forEach(add);
    push();
    return out;
  }
  function speakOnline(text, opts, seq) {
    const chunks = onlineChunks(text);
    if (!chunks.length) { if (opts && opts.onend) { try { opts.onend(); } catch (e) { /* 忽略 */ } } return; }
    const uk = /^en-GB/.test((state.pref && state.pref.cloudVoice) || 'en-US');
    const single = chunks.length === 1 && PHRASE_RE.test(chunks[0]);
    const rate = Math.max(0.6, Math.min(1.4, (opts && opts.rate) || 0.95));
    let idx = 0;
    let started = false;
    let failed = false;
    let timer = null;
    let chunkStarted = false;
    let el = null;
    const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const fail = () => {
      if (failed || seq !== speakSeq) return;
      failed = true;
      clear();
      online.status = 'failed';
      stopOnline();
      if (!onlineFailToast) { onlineFailToast = true; toast('在线人声不可用，已切换本地语音'); }
      tts.speakLocal(String(text), opts, seq);
    };
    const urlFor = (i) => (single
      ? 'https://dict.youdao.com/dictvoice?type=' + (uk ? 1 : 2) + '&audio=' + encodeURIComponent(chunks[0])
      : 'https://fanyi.baidu.com/gettts?lan=' + (uk ? 'uk' : 'en') + '&spd=3&source=web&text=' + encodeURIComponent(chunks[i]));
    const playChunk = () => {
      if (seq !== speakSeq || !el) return;
      chunkStarted = false;
      clear();
      try { el.src = urlFor(idx); } catch (e) { fail(); return; }
      timer = setTimeout(() => { if (!chunkStarted && seq === speakSeq) fail(); }, 7000);
      let p = null;
      try { p = el.play(); } catch (e) { fail(); return; }
      if (p && p.catch) p.catch((err) => {
        if (seq !== speakSeq) return;
        // 浏览器拦截自动播放不算接口故障：不标记 online 失败，直接走本地语音
        if (err && err.name === 'NotAllowedError') {
          failed = true;
          clear();
          stopOnline();
          tts.speakLocal(String(text), opts, seq);
          return;
        }
        fail();
      });
    };
    // 整段复用同一个 <audio> 元素：iOS 上首次被用户手势“解锁”后，后续换 src 才能连续播放
    stopOnline();
    try { el = new Audio(); } catch (e) { fail(); return; }
    onlineEl = el;
    el.preload = 'auto';
    try { el.referrerPolicy = 'no-referrer'; } catch (e) { /* 忽略 */ }
    el.playbackRate = Math.max(0.5, Math.min(2, rate));
    el.onplaying = () => {
      if (seq !== speakSeq) return;
      chunkStarted = true;
      clear();
      if (!started) {
        started = true;
        online.status = 'ok';
        if (opts && opts.onstart) { try { opts.onstart(); } catch (e) { /* 忽略 */ } }
      }
    };
    el.onended = () => {
      if (seq !== speakSeq || el !== onlineEl) return;
      clear();
      idx++;
      if (idx < chunks.length) { timer = setTimeout(playChunk, 90); return; }
      onlineEl = null;
      if (opts && opts.onend) { try { opts.onend(); } catch (e) { /* 忽略 */ } }
    };
    el.onerror = fail;
    playChunk();
  }
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function gunzipBytes(bytes) {
    if (typeof DecompressionStream !== 'function' || typeof Response !== 'function') return Promise.reject(new Error('浏览器不支持解压'));
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).arrayBuffer().then((ab) => new Uint8Array(ab));
    } catch (e) { return Promise.reject(e); }
  }
  /* 取神经语音资源：单文件版（#piper-a-<name> 内联块）或 assets/tts/piper/<name>.gz */
  function piperAsset(name) {
    const el = document.getElementById('piper-a-' + name);
    if (el) {
      const b64 = (el.textContent || '').replace(/\s+/g, '');
      try { el.parentNode.removeChild(el); } catch (e) { /* 忽略 */ }
      return gunzipBytes(b64ToBytes(b64));
    }
    return fetch(piperBase + name + '.gz').then((r) => {
      if (!r.ok) throw new Error('缺少语音资源 ' + name);
      return r.arrayBuffer();
    }).then((ab) => {
      const bytes = new Uint8Array(ab);
      // 服务器开了 gzip_static 时可能已经把 .gz 解压并带上 Content-Encoding，这里按魔数判断
      if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) return gunzipBytes(bytes);
      return bytes;
    });
  }
  function loadOrt() {
    if (window.ort && window.ort.InferenceSession) return Promise.resolve(window.ort);
    const inline = document.getElementById('piper-ort');
    if (inline) {
      try { (0, eval)((inline.textContent || '') + '\n;window.ort=ort;'); } catch (e) { return Promise.reject(e); }
      return (window.ort && window.ort.InferenceSession) ? Promise.resolve(window.ort) : Promise.reject(new Error('语音运行时未就绪'));
    }
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = piperBase + 'ort.js';
      s.onload = () => { if (window.ort && window.ort.InferenceSession) res(window.ort); else rej(new Error('语音运行时未就绪')); };
      s.onerror = () => rej(new Error('语音运行时缺失'));
      document.head.appendChild(s);
    });
  }
  function initNeural() {
    if (neural.status === 'ready' && neural.session) return Promise.resolve(neural);
    if (neural.promise) return neural.promise;
    neural.status = 'loading';
    neural.error = null;
    notifyTts();
    neural.promise = (async () => {
      if (typeof BigInt === 'undefined' || typeof WebAssembly === 'undefined' || typeof DecompressionStream === 'undefined') throw new Error('浏览器版本过旧');
      const ort = await loadOrt();
      const [ortWasmBytes, phonCodeBytes, phonWasmBytes, phonDataBytes] = await Promise.all([
        piperAsset('ort-wasm-simd.wasm'),
        piperAsset('phonemize.js'),
        piperAsset('phonemize.wasm'),
        piperAsset('phonemize.data'),
      ]);
      const wasmUrl = URL.createObjectURL(new Blob([ortWasmBytes], { type: 'application/wasm' }));
      neural.wasmUrl = wasmUrl;
      if (ort.env && ort.env.wasm) {
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;
        ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': wasmUrl, 'ort-wasm.wasm': wasmUrl };
      }
      // 音素引擎（Piper 自带 piper_phonemize = 裁剪版 espeak-ng）
      let createPhon = window.createPiperPhonemize;
      if (typeof createPhon !== 'function') {
        (0, eval)(new TextDecoder().decode(phonCodeBytes));
        createPhon = window.createPiperPhonemize;
      }
      if (typeof createPhon !== 'function') throw new Error('音素引擎未就绪');
      let resolvePhon = null;
      const mod = await createPhon({
        wasmBinary: phonWasmBytes,
        getPreloadedPackage: () => phonDataBytes.buffer.slice(phonDataBytes.byteOffset, phonDataBytes.byteOffset + phonDataBytes.byteLength),
        print: (line) => {
          if (!resolvePhon) return;
          try {
            const j = JSON.parse(line);
            if (j && j.phoneme_ids) { const r = resolvePhon; resolvePhon = null; r(j.phoneme_ids); }
          } catch (e) { /* 非 JSON 调试行忽略 */ }
        },
        printErr: () => {},
        locateFile: (f) => f,
      });
      const phonOnce = (txt) => new Promise((res, rej) => {
        let done = false;
        const timer = setTimeout(() => { if (!done) { done = true; resolvePhon = null; rej(new Error('音素转换超时')); } }, 8000);
        resolvePhon = (ids) => { if (done) return; done = true; clearTimeout(timer); res(ids); };
        try {
          mod.callMain(['-l', 'en-us', '--input', JSON.stringify([{ text: txt }]), '--espeak_data', '/espeak-ng-data']);
        } catch (e) { if (!done) { done = true; clearTimeout(timer); resolvePhon = null; rej(e); } }
      });
      neural.phonemize = (txt) => {
        const p = neural.phonChain.then(() => phonOnce(String(txt)));
        neural.phonChain = p.catch(() => {});
        return p;
      };
      const modelBytes = await piperAsset('voice.onnx');
      neural.session = await ort.InferenceSession.create(modelBytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      neural.ort = ort;
      neural.status = 'ready';
      notifyTts();
      return neural;
    })().catch((err) => {
      neural.status = 'failed';
      neural.promise = null;
      neural.error = err;
      notifyTts();
      throw err;
    });
    neural.promise.catch(() => { /* 错误已记录在 neural.error，由 speak 回退处理 */ });
    return neural.promise;
  }
  /* 神经语音合成（22050Hz 单声道，归一化 + 首尾淡入淡出防爆音） */
  function speakNeural(text, opts, seq) {
    const rate = Math.max(0.6, Math.min(1.4, (opts && opts.rate) || 0.95));
    return initNeural().then((n) => {
      if (seq !== speakSeq) return;
      return n.phonemize(text).then((ids) => {
        if (seq !== speakSeq) return;
        const bn = ids.length;
        const ort = n.ort;
        const feeds = {
          input: new ort.Tensor('int64', BigInt64Array.from(ids, (v) => BigInt(v)), [1, bn]),
          input_lengths: new ort.Tensor('int64', BigInt64Array.from([bn], (v) => BigInt(v)), [1]),
          scales: new ort.Tensor('float32', Float32Array.from([0.667, 1 / rate, 0.8]), [3]),
        };
        return n.session.run(feeds).then((out) => {
          if (seq !== speakSeq) return;
          const data = out.output.data;
          const ctx = tts.audioCtx();
          if (!ctx) throw new Error('音频不可用');
          let peak = 0;
          for (let i = 0; i < data.length; i++) { const a = data[i] < 0 ? -data[i] : data[i]; if (a > peak) peak = a; }
          const gain = peak > 0.0001 ? Math.min(2.4, 0.9 / peak) : 0;
          const buf = ctx.createBuffer(1, data.length, 22050);
          const ch = buf.getChannelData(0);
          const fade = Math.min(96, data.length >> 1);
          for (let i = 0; i < data.length; i++) {
            let g = gain;
            if (i < fade) g *= i / fade;
            if (i >= data.length - fade) g *= (data.length - i) / fade;
            ch[i] = data[i] * g;
          }
          tts.playBuffer(buf, opts, seq);
        });
      });
    });
  }
  /* 云端语音：向 server.py 的 /api/tts 要 mp3，解码后播放；同文本缓存，重复点词不再走网络 */
  function speakRemote(text, opts, seq) {
    const ratePct = Math.max(-40, Math.min(40, Math.round((((opts && opts.rate) || 0.95) - 1) * 100)));
    const voice = (state.pref && state.pref.cloudVoice) || CLOUD_VOICES[0][0];
    const key = voice + '|' + ratePct + '|' + text;
    const cache = tts.remoteCache;
    let p = cache.get(key);
    if (p) { cache.delete(key); cache.set(key, p); }
    else {
      p = fetch('api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: String(text), voice, rate: ratePct }),
      }).then((r) => {
        if (!r.ok) throw new Error('云端语音错误 ' + r.status);
        return r.arrayBuffer();
      }).then((ab) => {
        const ctx = tts.audioCtx();
        if (!ctx) throw new Error('音频不可用');
        return new Promise((res, rej) => {
          try { ctx.decodeAudioData(ab.slice(0), res, rej); } catch (e) { rej(e); }
        });
      }).catch((err) => { cache.delete(key); throw err; });
      cache.set(key, p);
      if (cache.size > 64) cache.delete(cache.keys().next().value);
    }
    p.then((buf) => {
      if (seq !== speakSeq) return;
      tts.playBuffer(buf, opts, seq);
    }).catch(() => {
      if (seq !== speakSeq) return;
      if (!remoteFailToast) { remoteFailToast = true; toast('云端语音暂时不可用，已切换本地语音'); }
      tts.speakLocal(text, opts, seq);
    });
  }

  const tts = {
    voices: [],
    ready: false,
    onstatus: null,
    remoteCache: new Map(),
    init() {
      if ('speechSynthesis' in window) {
        const grab = () => { try { this.voices = speechSynthesis.getVoices() || []; } catch (e) { this.voices = []; } this.ready = this.voices.length > 0; };
        grab();
        try { speechSynthesis.addEventListener('voiceschanged', grab); } catch (e) { /* 忽略 */ }
      }
      try {
        if (typeof fetch === 'function' && location.protocol !== 'file:') probeRemote();
      } catch (e) { /* 忽略 */ }
      this.warm();
    },
    voice() {
      const en = this.voices.filter((v) => /^en(-|_)/i.test(v.lang));
      return en.find((v) => /Natural|Neural|Premium|Enhanced/i.test(v.name)) || en.find((v) => /^en[-_]US/i.test(v.lang)) || en[0] || null;
    },
    systemVoice() {
      if (!('speechSynthesis' in window)) return null;
      if (!this.voices.length) { try { this.voices = speechSynthesis.getVoices() || []; } catch (e) { /* 忽略 */ } }
      return this.voice();
    },
    remoteStatus() { return remote.status; },
    remoteVoices() { return remote.voices; },
    probeRemote(force) {
      if (typeof fetch !== 'function') return Promise.resolve(false);
      return probeRemote(force);
    },
    cloudVoice() {
      const cur = (state.pref && state.pref.cloudVoice) || CLOUD_VOICES[0][0];
      const list = remote.voices.length ? remote.voices : CLOUD_VOICES;
      return list.some((v) => v[0] === cur) ? cur : list[0][0];
    },
    neuralStatus() { return neural.status; },
    neuralError() { return neural.error; },
    onlineStatus() { return online.status; },
    /* 重新允许在线人声（用户改回自动 / 在线档时调用） */
    resetOnline() {
      if (online.status === 'failed') { online.status = 'idle'; onlineFailToast = false; }
    },
    /* 当前设置对应的引擎（显示用）：remote | online | neural | system | embedded */
    mode() {
      const p = (state.pref && state.pref.voice) || 'auto';
      const localMode = () => {
        if (neural.status === 'failed') return this.systemVoice() ? 'system' : 'embedded';
        return 'neural';
      };
      if (p === 'embedded') return 'embedded';
      if (p === 'system') return this.systemVoice() ? 'system' : 'embedded';
      if (p === 'neural') return localMode();
      if (p === 'online') return online.status === 'failed' ? localMode() : 'online';
      // auto / remote：云端就绪用云端；检测中显示云端；auto 再试在线人声，最后才是本地
      if (remote.status === 'ready') return 'remote';
      if (remote.status === 'checking' || (p === 'remote' && remote.status === 'unknown')) return 'remote';
      if (p === 'auto' && online.status !== 'failed') return 'online';
      return localMode();
    },
    /* 预热本地神经语音；只在明确选择「本地神经」时提前下载模型，自动模式等在线人声失败后再按需加载 */
    warm(force) {
      const p = (state.pref && state.pref.voice) || 'auto';
      if (p !== 'neural') return;
      if (neural.status === 'failed' && force) {
        neural.status = 'idle'; neural.error = null; neural.session = null; neural.promise = null; neural.phonChain = Promise.resolve();
      }
      if (neural.status !== 'idle') return;
      if (typeof DecompressionStream !== 'function' || typeof WebAssembly === 'undefined' || typeof BigInt === 'undefined') return;
      const start = () => { initNeural().catch(() => { /* 失败在 speak 时回退 */ }); };
      if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 2500 });
      else setTimeout(start, 1200);
    },
    /* 按需加载内嵌引擎：单文件版读内联的 text/plain 块，多文件版动态加载 assets/tts/mespeak.js */
    loadEmbedded() {
      if (window.__MeSpeak && window.__MeSpeak.init) {
        try { window.__MeSpeak.init(); } catch (e) { /* 忽略 */ }
        return Promise.resolve(window.__MeSpeak);
      }
      if (embPromise) return embPromise;
      embPromise = new Promise((res, rej) => {
        const ready = () => {
          try {
            if (!window.__MeSpeak) { embPromise = null; rej(new Error('内嵌语音未就绪')); return; }
            window.__MeSpeak.init();
            res(window.__MeSpeak);
          } catch (e) { embPromise = null; rej(e); }
        };
        const inline = document.getElementById('tts-engine');
        if (inline) {
          try { (0, eval)(inline.textContent); } catch (e) { embPromise = null; rej(e); return; }
          ready();
          return;
        }
        const s = document.createElement('script');
        s.src = 'assets/tts/mespeak.js';
        s.onload = ready;
        s.onerror = () => { embPromise = null; rej(new Error('内嵌语音文件缺失')); };
        document.head.appendChild(s);
      });
      return embPromise;
    },
    audioCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        if (!ttsCtx) ttsCtx = new AC();
        if (ttsCtx.state === 'suspended') { const p = ttsCtx.resume(); if (p && p.catch) p.catch(() => {}); }
        return ttsCtx;
      } catch (e) { return null; }
    },
    stopSource() {
      if (ttsSource) { try { ttsSource.onended = null; ttsSource.stop(); } catch (e) { /* 忽略 */ } ttsSource = null; }
    },
    playBuffer(buf, opts, seq) {
      const ctx = this.audioCtx();
      if (!ctx) return;
      this.stopSource();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.onended = () => {
        if (seq !== speakSeq) return;
        ttsSource = null;
        if (opts && opts.onend) { try { opts.onend(); } catch (e) { /* 忽略 */ } }
      };
      ttsSource = src;
      if (opts && opts.onstart) { try { opts.onstart(); } catch (e) { /* 忽略 */ } }
      try { src.start(0); } catch (e) { /* 忽略 */ }
    },
    playWav(wav, opts, seq) {
      const ctx = this.audioCtx();
      if (!ctx || !ctx.decodeAudioData) { if (opts && opts.onerror) { try { opts.onerror(); } catch (e) { /* 忽略 */ } } return; }
      try {
        ctx.decodeAudioData(wav, (buf) => {
          if (seq !== speakSeq) return;
          this.playBuffer(buf, opts, seq);
        }, () => { if (seq === speakSeq && opts && opts.onerror) { try { opts.onerror(); } catch (e) { /* 忽略 */ } } });
      } catch (e) { if (opts && opts.onerror) { try { opts.onerror(); } catch (e2) { /* 忽略 */ } } }
    },
    speakEmbedded(text, opts, seq) {
      this.loadEmbedded().then((M) => {
        if (seq !== speakSeq) return;
        const rate = (opts && opts.rate) || 0.95;
        let wav = null;
        try { wav = M.speak(text, { rawdata: true, speed: Math.max(90, Math.round(175 * rate)) }); } catch (e) { wav = null; }
        if (!wav) {
          toast('内嵌语音合成失败');
          if (opts && opts.onerror) { try { opts.onerror(); } catch (e) { /* 忽略 */ } }
          return;
        }
        if (opts && opts.onstart) { try { opts.onstart(); } catch (e) { /* 忽略 */ } }
        this.playWav(wav, opts, seq);
      }).catch(() => {
        toast('内嵌语音加载失败');
        if (opts && opts.onerror) { try { opts.onerror(); } catch (e) { /* 忽略 */ } }
      });
    },
    speakSystem(text, opts, seq) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = (opts && opts.rate) || 0.95;
      const v = this.voice();
      if (v) u.voice = v;
      if (opts && opts.onend) u.onend = opts.onend;
      if (opts && opts.onstart) u.onstart = opts.onstart;
      u.onerror = (ev) => {
        if (opts && opts.onerror) { try { opts.onerror(ev); } catch (e) { /* 忽略 */ } }
        // 系统语音真的失败了（没装 TTS 引擎等），用内嵌语音再试一次
        const err = (ev && ev.error) || '';
        if (((state.pref && state.pref.voice) || 'auto') === 'auto' && seq === speakSeq && !/cancel|interrupt/i.test(err)) {
          this.speakEmbedded(text, opts, seq);
        }
      };
      const go2 = () => {
        if (seq !== speakSeq) return;
        try { speechSynthesis.speak(u); } catch (e) { /* 忽略 */ }
      };
      let busy = false;
      try { busy = speechSynthesis.speaking || speechSynthesis.pending; } catch (e) { /* 忽略 */ }
      if (busy) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } setTimeout(go2, 30); }
      else go2();
      return u;
    },
    /* 本地优先级：神经语音 → 系统语音 → 内嵌语音 */
    speakLocal(text, opts, seq) {
      const sysOk = 'speechSynthesis' in window && !!this.systemVoice();
      const hasAC = !!(window.AudioContext || window.webkitAudioContext);
      if (hasAC && neural.status !== 'failed' && typeof DecompressionStream === 'function' && typeof BigInt !== 'undefined') {
        if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
        this.stopSource();
        const now = Date.now();
        if (neural.status !== 'ready' && now - neuralLastToast > 8000) {
          neuralLastToast = now;
          toast('正在加载本地神经语音（首次约几秒）…');
        }
        speakNeural(String(text), opts, seq).catch(() => {
          if (seq !== speakSeq) return;
          if (!neuralFailToast) { neuralFailToast = true; toast('神经语音不可用，已切换备用语音'); }
          if (sysOk) { this.speakSystem(String(text), opts, seq); return; }
          if (hasAC) this.speakEmbedded(String(text), opts, seq);
        });
        return;
      }
      if (sysOk) {
        if (hasAC) this.stopSource();
        this.speakSystem(String(text), opts, seq);
        return;
      }
      if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
      this.stopSource();
      if (hasAC) this.speakEmbedded(String(text), opts, seq);
    },
    speak(text, opts) {
      if (!text) return null;
      const seq = ++speakSeq;
      stopOnline();
      const txt = String(text);
      const p = (state.pref && state.pref.voice) || 'auto';
      const sysOk = 'speechSynthesis' in window && !!this.systemVoice();
      const hasAC = !!(window.AudioContext || window.webkitAudioContext);
      if (p === 'embedded') {
        if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
        this.stopSource();
        if (!hasAC) return null;
        this.speakEmbedded(txt, opts, seq);
        return null;
      }
      if (p === 'system') {
        if (sysOk) {
          if (hasAC) this.stopSource();
          return this.speakSystem(txt, opts, seq);
        }
        if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
        this.stopSource();
        if (!hasAC) return null;
        this.speakEmbedded(txt, opts, seq);
        return null;
      }
      if (p === 'neural') {
        this.speakLocal(txt, opts, seq);
        return null;
      }
      if (p === 'online') {
        if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
        this.stopSource();
        speakOnline(txt, opts, seq);
        return null;
      }
      // auto / remote：云端优先；auto 再试在线人声；都不可用时本地神经 → 系统 → 内嵌
      const goRemote = (ok) => {
        if (seq !== speakSeq) return;
        if (ok && hasAC) {
          if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
          this.stopSource();
          speakRemote(txt, opts, seq);
        } else if (p === 'auto' && online.status !== 'failed' && typeof Audio !== 'undefined') {
          if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
          this.stopSource();
          speakOnline(txt, opts, seq);
        } else {
          this.speakLocal(txt, opts, seq);
        }
      };
      if (remote.status === 'ready') goRemote(true);
      else if (remote.status === 'checking' && remote.promise) remote.promise.then(goRemote);
      else if (p === 'remote' && hasAC && typeof fetch === 'function') probeRemote().then(goRemote);
      else goRemote(false);
      return null;
    },
    stop() {
      speakSeq++;
      stopOnline();
      this.stopSource();
      if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
    },
  };

  /* ---------- 音效（Web Audio 现场合成，不依赖音频文件） ---------- */
  const sfx = {
    ctx: null,
    master: null,
    ac() {
      if (!state.pref || state.pref.sfx === false) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        if (!this.ctx) {
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.9;
          this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
        return this.ctx;
      } catch (e) { return null; }
    },
    tone(ctx, freq, at, dur, type, vol, slideTo) {
      const t0 = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.075, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master || ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.04);
    },
    /* v: 0 不认识 / 1 模糊 / 2 认识 */
    mark(v) {
      const ctx = this.ac(); if (!ctx) return;
      if (v === 2) {        // 认识：清亮上行纯五度
        this.tone(ctx, 659.25, 0, 0.09, 'sine', 0.08);
        this.tone(ctx, 987.77, 0.07, 0.2, 'sine', 0.08);
      } else if (v === 1) { // 模糊：柔和的中性单音
        this.tone(ctx, 587.33, 0, 0.15, 'triangle', 0.075);
      } else {              // 不认识：温柔下行小三度
        this.tone(ctx, 392.0, 0, 0.11, 'sine', 0.075);
        this.tone(ctx, 311.13, 0.08, 0.2, 'sine', 0.075);
      }
    },
  };

  /* ---------- 提示 ---------- */
  function toast(msg) {
    const host = $('#toastHost');
    if (!host) return;
    while (host.children.length >= 2) host.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  /* ---------- 路由 ---------- */
  const routes = {};
  let current = null;
  let renderSeq = 0;
  function route(name, fn) { if (fn) { routes[name] = fn; return fn; } return routes[name]; }
  function go(hash) {
    const h = '#/' + hash;
    // 目标就是当前页（如已在 #/cards/b1 时点「待复习」）不会触发 hashchange，直接重渲染
    if (location.hash === h) { render(); return; }
    location.hash = h;
  }
  let busyTimer = null;
  function setBusy(on) {
    const bar = $('#busy');
    if (!bar) return;
    clearTimeout(busyTimer);
    if (on) busyTimer = setTimeout(() => bar.classList.add('on'), 140);
    else bar.classList.remove('on');
  }
  function render() {
    const raw = (location.hash || '#/home').replace(/^#\//, '');
    const parts = raw.split('/');
    const name = parts[0] || 'home';
    const arg = parts.slice(1).join('/');
    const view = routes[name] || routes.home;
    const seq = ++renderSeq;
    current = { name, arg, seq };
    tts.stop();
    document.onkeydown = null;
    const main = $('#view');
    if (!main.innerHTML.trim()) main.innerHTML = '<div class="page"><div class="empty">加载中…</div></div>';
    setBusy(true);
    Promise.resolve().then(() => view(arg)).then((html) => {
      if (seq !== renderSeq) return;
      setBusy(false);
      main.innerHTML = '<div class="page view-enter">' + html + '</div>';
      if (view.after) view.after(arg);
      updateNav(name);
      window.scrollTo(0, 0);
    }).catch((err) => {
      if (seq !== renderSeq) return;
      setBusy(false);
      main.innerHTML = `<div class="page view-enter"><div class="empty">${icon('close')}<div>${esc(err.message || err)}</div></div></div>`;
      console.error(err);
    });
  }
  function updateNav(name) {
    const navName = name === 'lesson' ? 'practice' : name;
    $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === navName));
    const arg = (location.hash.match(/^#\/(\w+)(?:\/(.+))?$/) || [])[2] || '';
    $$('#stageNav a').forEach((a) => a.classList.toggle('active', name === 'words' && a.getAttribute('href') === '#/words/' + arg));
    const ss = $('#sideStreak'); if (ss) ss.textContent = streak();
    const wc = $('#wrongCount');
    if (wc) { const n = Object.keys(state.wrong).length; wc.textContent = n ? n : ''; wc.style.display = n ? '' : 'none'; }
  }

  /* 悬停 / 按下链接时预取目标数据，点下去时已经在路上 */
  function prefetch(hash) {
    try {
      const raw = String(hash || '').replace(/^#\//, '');
      const i = raw.indexOf('/');
      const name = i < 0 ? raw : raw.slice(0, i);
      const arg = i < 0 ? '' : raw.slice(i + 1);
      if (name === 'words') {
        if (arg.startsWith('field:')) fieldData(arg.slice(6));
        else catData(stageMeta(arg) ? arg : state.stage);
      } else if (name === 'practice') {
        lessonData(stageMeta(arg) ? arg : state.stage);
      } else if (name === 'lesson' && arg) {
        lessonData(arg.split('-')[0]);
      }
    } catch (e) { /* 预取失败不影响正常导航 */ }
  }
  document.addEventListener('pointerdown', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('a[href^="#/"], [data-go]') : null;
    if (!el) return;
    prefetch(el.getAttribute('href') || ('#/' + el.dataset.go));
  }, { passive: true, capture: true });

  /* ---------- 主题 ---------- */
  function applyTheme() {
    const dark = state.theme ? state.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0e0e12' : '#5b5bf0');
  }
  function toggleTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    state.theme = dark ? 'light' : 'dark';
    save(); applyTheme();
    toast(state.theme === 'dark' ? '已切换到深色' : '已切换到浅色');
  }

  Object.assign(V, {
    $, $$, esc, today, clamp, pick, fmt, icon, ICONS,
    state, save, flush, setWord, resetWord, wordState, isDue, reviewCount, intervalLabel,
    wrongAdd, wrongDel, addAnswer, streak, todayCount, progressOf, stageProgress, reconcileCounts,
    load, catData, detData, fieldData, lessonData, bookData, lookup, refOf, wordRow,
    stageMeta, fieldMeta, bookMeta, stageColor,
    tts, sfx, toast, route, go, render, updateNav, applyTheme, toggleTheme, prefetch, CODE_STAGE, CHUNK,
    routes,
  });
})();
