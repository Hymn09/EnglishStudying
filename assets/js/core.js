/* Verba core — 状态、图标、数据加载、朗读、路由 */
(function () {
  'use strict';

  const V = (window.__VERBA__ = window.__VERBA__ || {});
  const STORE_KEY = 'verba.state.v1';

  /* ---------- 小工具 ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return n ? a.slice(0, n) : a; };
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
    refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    star: '<path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.4 6.5 20.4l1-6.3L3 9.7l6.2-.9z"/>',
  };
  const icon = (name, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  /* ---------- 状态 ---------- */
  const DEFAULT = {
    stage: 'b1',
    dailyGoal: 20,
    field: 'business',
    theme: null,
    seenIntro: false,
    words: {},          // word -> { s:0|1|2, t:ms, r:reviewCount }
    logs: {},           // date -> 复习条数
    lessons: {},        // lessonId -> { done:true, score, t }
    writing: {},        // lessonId -> text
    checks: {},         // lessonId -> [bool]
    xp: 0,
    sessions: 0,
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return Object.assign({}, DEFAULT, JSON.parse(raw));
    } catch (e) { /* 隐私模式下退化为内存态 */ }
    return Object.assign({}, DEFAULT);
  }

  const state = loadState();
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 忽略配额错误 */ }
    }, 120);
  }

  function setWord(word, s) {
    const prev = state.words[word] || { s: 0, r: 0 };
    state.words[word] = { s, t: Date.now(), r: (prev.r || 0) + 1 };
    const d = today();
    state.logs[d] = (state.logs[d] || 0) + 1;
    state.xp += s === 2 ? 6 : 3;
    save();
  }
  function wordState(w) { return (state.words[w] && state.words[w].s) || 0; }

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

  /* ---------- 数据加载（file:// 下也能用 script 标签） ---------- */
  const pending = {};
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => res();
      s.onerror = () => rej(new Error('加载失败：' + src));
      document.head.appendChild(s);
    });
  }
  async function load(rel, key) {
    if (V[key]) return V[key];
    if (!pending[key]) pending[key] = loadScript('data/' + rel).then(() => V[key]);
    return pending[key];
  }
  const stageRows = (id) => load(`stages/${id}.js`, `stage:${id}`);
  const fieldData = (id) => load(`fields/${id}.js`, `field:${id}`);
  const lessonData = (id) => load(`lessons/${id}.js`, `lesson:${id}`);

  const stageMeta = (id) => V.index.stages.find((s) => s.id === id);
  const fieldMeta = (id) => V.index.fields.find((f) => f.id === id);
  const stageColor = (id) => `var(--s-${id})`;

  /* ---------- 朗读 ---------- */
  const tts = {
    voices: [],
    ready: false,
    init() {
      if (!('speechSynthesis' in window)) return;
      const grab = () => { this.voices = speechSynthesis.getVoices() || []; this.ready = this.voices.length > 0; };
      grab();
      speechSynthesis.addEventListener('voiceschanged', grab);
    },
    voice() {
      const en = this.voices.filter((v) => /^en(-|_)/i.test(v.lang));
      return en.find((v) => /Natural|Neural|Premium|Enhanced/i.test(v.name)) || en.find((v) => /^en[-_]US/i.test(v.lang)) || en[0] || null;
    },
    speak(text, opts) {
      if (!('speechSynthesis' in window)) { toast('当前浏览器不支持朗读'); return null; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = (opts && opts.rate) || 0.95;
      const v = this.voice();
      if (v) u.voice = v;
      if (opts && opts.onend) u.onend = opts.onend;
      if (opts && opts.onstart) u.onstart = opts.onstart;
      if (opts && opts.onerror) u.onerror = opts.onerror;
      speechSynthesis.speak(u);
      return u;
    },
    stop() { if ('speechSynthesis' in window) speechSynthesis.cancel(); },
  };

  /* ---------- 提示 ---------- */
  function toast(msg) {
    const host = $('#toastHost');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  /* ---------- 路由 ---------- */
  const routes = {};
  let current = null;
  function route(name, fn) {
    if (fn) { routes[name] = fn; return fn; }
    return routes[name];
  }
  function go(hash) { location.hash = '#/' + hash; }
  function render() {
    const raw = (location.hash || '#/home').replace(/^#\//, '');
    const parts = raw.split('/');
    const name = parts[0] || 'home';
    const arg = parts.slice(1).join('/');
    tts.stop();
    document.onkeydown = null;
    const view = routes[name] || routes.home;
    current = { name, arg };
    const main = $('#view');
    main.innerHTML = '<div class="page"><div class="empty">加载中…</div></div>';
    view(arg).then((html) => {
      if (current.name !== name || current.arg !== arg) return;
      main.innerHTML = '<div class="page">' + html + '</div>';
      if (view.after) view.after(arg);
      updateNav(name);
      window.scrollTo({ top: 0, behavior: 'instant' });
    }).catch((err) => {
      main.innerHTML = `<div class="page"><div class="empty">${icon('close')}<div>${esc(err.message || err)}</div></div></div>`;
      console.error(err);
    });
  }
  function updateNav(name) {
    $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
    // 阶段导航：只有当前词表确实是这个阶段时才高亮（领域词表不高亮任何阶段）
    const arg = (location.hash.match(/^#\/(\w+)(?:\/(.+))?$/) || [])[2] || '';
    $$('#stageNav a').forEach((a) => a.classList.toggle('active', name === 'words' && a.getAttribute('href') === '#/words/' + arg));
  }

  /* ---------- 主题 ---------- */
  function applyTheme() {
    const dark = state.theme ? state.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }
  function toggleTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    state.theme = dark ? 'light' : 'dark';
    save(); applyTheme();
    toast(state.theme === 'dark' ? '已切换到深色' : '已切换到浅色');
  }

  Object.assign(V, {
    $, $$, esc, today, clamp, pick, fmt, icon, ICONS,
    state, save, setWord, wordState, streak, todayCount, progressOf,
    load, stageRows, fieldData, lessonData, stageMeta, fieldMeta, stageColor,
    tts, toast, route, go, render, updateNav, applyTheme, toggleTheme,
    routes,
  });
})();
