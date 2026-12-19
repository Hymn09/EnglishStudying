/* Verba views — 首页 / 词库 / 闪卡 / 听说读写 / 统计 */
(function () {
  'use strict';
  const V = window.__VERBA__;
  const { $, $$, esc, icon, state, save, setWord, resetWord, wordState, isDue, reviewCount, intervalLabel,
    wrongAdd, wrongDel, addAnswer, catData, detData, fieldData, lessonData, bookData, wordRow, refOf,
    stageMeta, fieldMeta, bookMeta, stageColor, pick, fmt, toast, tts, sfx, progressOf, stageProgress, route, go, applyTheme } = V;

  const STAGE_LIST = () => V.index.stages;
  const FIELD_LIST = () => V.index.fields;
  const BOOK_LIST = () => (V.index.books || []);
  const BOOK_GROUPS = [['必修', '必修英语'], ['选择性必修', '选择性必修英语']];
  const FIELD_COLORS = ['#5b5bf0', '#00b8a0', '#ee4f8a', '#f08a24', '#7b61ff', '#2d9bf0', '#e2564a', '#17a673'];
  const STAGE_EMBLEM = { a1: 'sprout', a2: 'leaf', b1: 'book', b2: 'compass', c1: 'star', c2: 'crown' };
  // 阶段徽章：渐变底 + 高光 + 阶段专属小徽记（入门嫩芽 / 基础叶片 / 进阶书本 / 独立罗盘 / 熟练星标 / 精通王冠）
  const stageBadge = (id, cefr, cls) => `<div class="stage-tag${id === 'c2' ? ' c2' : ''}${cls ? ' ' + cls : ''}" style="--c:${stageColor(id)}">${icon(STAGE_EMBLEM[id] || 'star', 'st-emblem')}<span class="st-cefr">${esc(cefr || '')}</span></div>`;
  // 过滤词库里的脏搭配（超长、换行、释义串行等），只留下能读的短语
  function safeColls(r, max) {
    const arr = (r[5] || []).filter((p) => Array.isArray(p) && p[0] && p[1]).filter(([en, zh]) => {
      const e = String(en), z = String(zh);
      const zhN = (z.match(/[\u4e00-\u9fff]/g) || []).length;
      if (!z || e.length > 34 || z.length > 26 || zhN > 16) return false;
      if (/[\n\r]/.test(e + z) || /[\[\]【】]/.test(e + z)) return false;
      if (/[\u4e00-\u9fff]/.test(e)) return false;                 // 英文搭配里混进中文
      if (/[a-zA-Z]{3,}[,.;:!?]\s*[a-zA-Z]{3,}/.test(z)) return false;  // 中文里混进整句英文
      return true;
    }).slice(0, max || 4);
    return arr;
  }
  let voiceStop = null;   // 当前口语课里的识别实例清理函数；离开页面时自动停掉
  window.addEventListener('hashchange', () => {
    if (voiceStop) { const f = voiceStop; voiceStop = null; try { f(); } catch (e) { /* 忽略 */ } }
  });
  const POS_LABEL = { n: '名词', v: '动词', vt: '及物动词', vi: '不及物动词', adj: '形容词', adv: '副词', prep: '介词', conj: '连词', pron: '代词', int: '感叹词', num: '数词', art: '冠词' };
  const posLabel = (pos) => POS_LABEL[pos] || pos || '词';
  const freqOf = (r) => (r.length > 10 ? (r[10] || 0) : (r[4] || 0));
  const isFullRow = (r) => r.length > 10;
  const srcIsStage = (src) => !!(src && !String(src).startsWith('field:') && stageMeta(src));

  /* ================= 首页 ================= */
  route('home', async () => {
    const st = stageMeta(state.stage) || STAGE_LIST()[0];
    const p = stageProgress(st.id);
    const goal = state.dailyGoal;
    const done = V.todayCount();
    const goalPct = Math.min(100, Math.round((done / goal) * 100));
    const total = V.index.meta.words;
    const masteredAll = Object.values(state.words).filter((w) => w.s === 2).length;
    const lessonsDone = Object.keys(state.lessons).length;
    const due = reviewCount();
    const wrongN = Object.keys(state.wrong).length;

    const stageCards = STAGE_LIST().map((s) => {
      const sp = stageProgress(s.id);
      return `
      <div class="card interactive stage-card col-4" data-go="words/${s.id}" style="--c:${stageColor(s.id)}">
        <div class="top">
          ${stageBadge(s.id, s.cefr)}
          <div>
            <h3>${esc(s.name)}</h3>
            <div class="en">${esc(s.en)}</div>
          </div>
          <div class="stage-ring${sp.pct ? '' : ' zero'}" style="--p:${sp.pct}"><span class="num">${sp.pct}%</span></div>
        </div>
        <div class="desc">${esc(s.desc)}</div>
        <div class="progress"><i style="width:${sp.pct}%;background:${stageColor(s.id)}"></i></div>
        <div class="meta"><span class="num">${fmt(s.count)} 词${sp.mastered ? ' · 掌握 ' + fmt(sp.mastered) : ''}</span><span class="stage-go">${s.id === state.stage ? '当前阶段' : '进入 →'}</span></div>
      </div>`;
    }).join('');

    const fieldCards = FIELD_LIST().map((f, fi) => `
      <div class="card interactive field-card col-3" data-go="words/field:${f.id}" style="--c:${FIELD_COLORS[fi % FIELD_COLORS.length]}">
        <div class="field-icon">${icon(f.icon)}</div>
        <div style="min-width:0">
          <h3>${esc(f.name)}</h3>
          <div class="meta num">${f.count} 词 · ${(f.collocations || []).length} 搭配 · ${(f.patterns || []).length} 句型</div>
          <div class="desc">${esc(f.desc)}</div>
        </div>
      </div>`).join('');

    const bookGroups = BOOK_GROUPS.map(([g, label]) => {
      const bs = BOOK_LIST().filter((b) => b.group === g);
      if (!bs.length) return '';
      return `
      <div class="book-group-head"><span class="book-group-tag">${label}</span><span class="book-group-sub">人教版（2019）高中英语 · 按教材单元背词</span></div>
      <div class="bento book-bento">${bs.map((b) => `
        <div class="card interactive book-card col-4" data-go="words/book:${b.id}" style="--c:${b.color || '#5b5bf0'}">
          <span class="book-spine"></span>
          <div class="book-ico">${icon('book')}</div>
          <div style="min-width:0;flex:1">
            <h3>${esc(b.short)}</h3>
            <div class="book-en">${esc(b.en)} · ${b.unitCount} 个单元</div>
            <div class="book-meta num">${b.count} 词</div>
          </div>
          <span class="book-go">${icon('arrow')}</span>
        </div>`).join('')}</div>`;
    }).join('');

    return `
      <div class="hero">
        <div class="hero-grid">
          <div>
            <div class="eyebrow" style="color:rgba(255,255,255,.75)">Verba · 分级英语训练</div>
            <h1>把 ${fmt(total)} 个高频词，<br>变成你<span class="grad-text">真能用</span>的英语。</h1>
            <p>六个 CEFR 阶段、八大领域词包，听、说、读、写四类训练全部对齐你的当前水平。</p>
            <div class="hero-actions">
              <button class="btn primary lg" data-go="cards/${st.id}">${icon('cards')}${due ? '复习 ' + due + ' 个到期词' : '开始今日闪卡'}</button>
              <button class="btn ghost lg" data-go="dictation/${st.id}">${icon('volume')}听写</button>
              <button class="btn ghost lg" data-go="practice">${icon('target')}去训练</button>
            </div>
          </div>
          <div class="hero-stats">
            <div class="hstat"><b class="num">${V.streak()}</b><span>连续学习天数</span></div>
            <div class="hstat"><b class="num">${done}/${goal}</b><span>今日目标</span></div>
            <div class="hstat"><b class="num">${fmt(masteredAll)}</b><span>已掌握词</span></div>
            <div class="hstat"><b class="num">${due}</b><span>待复习词</span></div>
          </div>
        </div>
      </div>

      <div class="bento">
        <div class="card pad col-8">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
            ${stageBadge(st.id, st.cefr, 'lg')}
            <div style="flex:1;min-width:160px">
              <div class="eyebrow">当前阶段</div>
              <h2 style="font-size:22px">${esc(st.name)} · ${esc(st.en)}</h2>
              <p style="color:var(--ink-2);font-size:13.5px;margin-top:2px">${esc(st.desc)}</p>
            </div>
            <div style="text-align:right">
              <div class="num" style="font-family:var(--font-display);font-size:28px;font-weight:800">${p.pct}%</div>
              <div style="font-size:12px;color:var(--ink-3)">已掌握 ${p.mastered} / ${p.total}</div>
            </div>
          </div>
          <div class="progress" style="margin-top:16px"><i style="width:${p.pct}%;background:${stageColor(st.id)}"></i></div>
          <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
            <span class="chip"><i class="dot" style="color:var(--warn)"></i>学习中 ${p.learning}</span>
            <span class="chip"><i class="dot" style="color:var(--good)"></i>已掌握 ${p.mastered}</span>
            <span class="chip">待学 ${Math.max(0, p.total - p.learning - p.mastered)}</span>
          </div>
        </div>
        <div class="card pad col-4 goal-card">
          <div class="goal-top">
            <div class="goal-ring" style="--p:${goalPct}"><span class="num">${done}</span></div>
            <div>
              <div class="eyebrow">今日目标</div>
              <div class="goal-num">${goal} <span>词 / 天</span></div>
              <div class="goal-sub">${done >= goal ? '今日已达成，保持节奏' : '还差 ' + Math.max(0, goal - done) + ' 词'}</div>
            </div>
          </div>
          <div class="progress"><i style="width:${goalPct}%"></i></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn primary sm" data-go="cards/${st.id}">${icon('cards')}闪卡</button>
            <button class="btn ghost sm" data-go="quiz/${st.id}">${icon('list')}测验</button>
            <button class="btn ghost sm" data-go="words/${st.id}">${icon('book')}词表</button>
            ${wrongN ? `<button class="btn ghost sm" data-go="mistakes">${icon('trash')}错题 ${wrongN}</button>` : ''}
          </div>
        </div>
      </div>

      <div class="section-head"><h2>学习阶段</h2><span style="color:var(--ink-3);font-size:13px">按 CEFR 分级，点进去就是这个词表的全部词</span></div>
      <div class="bento">${stageCards}</div>

      <div class="section-head"><h2>高中词书</h2><span style="color:var(--ink-3);font-size:13px">要考哪册，就选哪册</span><a class="more" href="#/words">词库 →</a></div>
      ${bookGroups}

      <div class="section-head"><h2>领域高频词</h2><span style="color:var(--ink-3);font-size:13px">每个词包附搭配与句型</span><a class="more" href="#/words">全部词库 →</a></div>
      <div class="bento">${fieldCards}</div>

      <div class="section-head"><h2>听说读写</h2><a class="more" href="#/practice">全部训练 →</a></div>
      <div class="skill-grid">
        ${[['head', '听力', '对话精听，可调速、可隐藏原文'], ['mic', '口语', '跟读模仿、替换练习、开口挑战'], ['book', '阅读', '分级短文，点词即查，读完答题'], ['pen', '写作', '任务驱动，自查清单，范文对照']].map(([ic, t, d]) => `
          <div class="card interactive skill-card" data-go="practice">
            <div class="skill-ico">${icon(ic)}</div><h3>${t}</h3><p>${d}</p>
          </div>`).join('')}
      </div>`;
  });

  /* ================= 词库 ================= */
  let listView = { src: state.stage, q: '', filter: 'all', page: 0, pageSize: 40, rows: [], res: null, resKey: '', unit: '', unitWords: null, book: null };

  async function resolveSource(src) {
    if (String(src || '').startsWith('book:')) {
      const id = String(src).slice(5);
      const d = await bookData(id);
      return { rows: d.rows, meta: d.meta, title: d.meta.name, isBook: true, book: d, id: 'book:' + id };
    }
    if (src.startsWith('field:')) {
      const id = src.slice(6);
      const d = await fieldData(id);
      return { rows: d.words, meta: d.meta, title: d.meta.name, isField: true, id: 'field:' + id };
    }
    const s = stageMeta(src) || STAGE_LIST()[0];
    const rows = await catData(s.id);
    return { rows, meta: s, title: s.name, isField: false, id: s.id };
  }

  function matchRow(r, q) {
    if (!q) return true;
    const w = r[0].toLowerCase();
    if (w.startsWith(q)) return true;
    if (w.includes(q)) return true;
    return !!(r[3] && r[3].includes(q));
  }

  function filteredRows() {
    const q = listView.q.trim().toLowerCase();
    const key = listView.src + '|' + q + '|' + listView.filter + '|' + listView.unit + '|' + listView.rows.length;
    if (listView.res && listView.resKey === key) return listView.res;
    const out = [];
    for (const r of listView.rows) {
      if (listView.unitWords && !listView.unitWords.has(r[0].toLowerCase())) continue;
      if (q && !matchRow(r, q)) continue;
      const s = wordState(r[0]);
      if (listView.filter === 'new' && s !== 0) continue;
      if (listView.filter === 'learning' && s !== 1) continue;
      if (listView.filter === 'mastered' && s !== 2) continue;
      out.push(r);
    }
    listView.res = out; listView.resKey = key;
    return out;
  }

  function listHTML() {
    const rows = filteredRows();
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / listView.pageSize));
    listView.page = V.clamp(listView.page, 0, pages - 1);
    const slice = rows.slice(listView.page * listView.pageSize, (listView.page + 1) * listView.pageSize);
    if (!slice.length) return `<div class="empty">${icon('search')}没有匹配的词</div>`;
    const body = slice.map((r) => {
      const s = wordState(r[0]);
      const pos = (r[2] || '').split('/')[0];
      const freq = freqOf(r);
      return `<div class="word-row" data-word="${esc(r[0])}">
        <span class="state ${s === 1 ? 'learning' : s === 2 ? 'mastered' : ''}"></span>
        <span><span class="w">${esc(r[0])}</span><span class="ipa">${esc(r[1] || '')}</span></span>
        <span class="zh"><span class="pos">${esc(posLabel(pos))}</span>${esc(r[3])}</span>
        <span class="freq">${freq ? 'COCA ' + freq : ''}</span>
      </div>`;
    }).join('');
    const pager = pages > 1 ? `<div class="pager">
        <button class="btn ghost sm" data-page="-1" ${listView.page === 0 ? 'disabled' : ''}>上一页</button>
        <span class="btn sm" style="background:transparent;pointer-events:none">${listView.page + 1} / ${pages} · 共 ${total} 词</span>
        <button class="btn ghost sm" data-page="1" ${listView.page >= pages - 1 ? 'disabled' : ''}>下一页</button>
      </div>` : '';
    return `<div class="word-list">${body}</div>${pager}`;
  }

  route('words', async (arg) => {
    let src = arg || listView.src;
    if (src !== listView.src) { listView.q = ''; listView.page = 0; listView.filter = 'all'; listView.unit = ''; listView.unitWords = null; }   // 换词表时清掉搜索和筛选，避免「没有匹配的词」误导
    const src2 = await resolveSource(src);
    src = src2.id;
    listView.src = src;
    listView.rows = src2.rows;
    listView.res = null;
    listView.book = src2.book || null;
    if (!src2.isBook) { listView.unit = ''; listView.unitWords = null; }
    else if (listView.unit !== '' && src2.book.units[+listView.unit]) listView.unitWords = new Set(src2.book.units[+listView.unit].words);
    else { listView.unit = ''; listView.unitWords = null; }
    const p = progressOf(src2.rows);

    const bookRows = BOOK_GROUPS.map(([g, label]) => {
      const bs = BOOK_LIST().filter((b) => b.group === g);
      if (!bs.length) return '';
      return `<div class="pick-row"><span class="pick-label">${label}</span><div class="tabs">${bs.map((b) => `<button class="chip ${src === 'book:' + b.id ? 'on' : ''}" data-src="book:${b.id}" style="--c:${b.color || '#5b5bf0'}"><i class="dot" style="color:${b.color || '#5b5bf0'}"></i>${esc(b.short)}<span class="num" style="opacity:.5;font-weight:600">${b.count}</span></button>`).join('')}</div></div>`;
    }).join('');
    const bookPicker = BOOK_LIST().length ? `<div class="card pad book-picker">
        <div class="sub-title" style="margin-top:0">高中词书 · 人教版（2019）</div>
        ${bookRows}
      </div>` : '';

    const stageChips = STAGE_LIST().map((s) => `<button class="chip ${src === s.id ? 'on' : ''}" data-src="${s.id}"><i class="dot" style="color:${stageColor(s.id)}"></i>${s.cefr}</button>`).join('');
    const fieldChips = FIELD_LIST().map((f) => `<button class="chip ${src === 'field:' + f.id ? 'on' : ''}" data-src="field:${f.id}">${icon(f.icon)}${esc(f.name)}</button>`).join('');
    const unitBar = src2.isBook ? `<div class="unit-bar">
        <span class="pick-label">单元</span>
        <div class="tabs">
          <button class="chip ${listView.unit === '' ? 'on' : ''}" data-unit="">全部单元</button>
          ${src2.book.units.map((u, i) => `<button class="chip ${listView.unit === String(i) ? 'on' : ''}" data-unit="${i}" title="${esc(u.title || u.name)}">${esc(u.name)}${u.title ? ' · ' + esc(u.title) : ''}</button>`).join('')}
        </div>
      </div>` : '';
    const extra = src2.isField ? `
      <div class="card pad" style="margin-bottom:16px;display:grid;gap:16px">
        <div>
          <div class="sub-title" style="margin-top:0">高频搭配</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            ${src2.meta.collocations.map(([en, zh]) => `<button class="chip" data-say="${esc(en)}">${icon('volume')}<b>${esc(en)}</b><span style="color:var(--ink-3)">${esc(zh)}</span></button>`).join('')}
          </div>
        </div>
        <div>
          <div class="sub-title">实用句型</div>
          <div class="kv">
            ${src2.meta.patterns.map(([pat, zh, eg]) => `<div class="kv-row" style="grid-template-columns:1.2fr 1fr"><span class="k">${esc(pat)}</span><span class="v">${esc(zh)}</span></div>
              <div class="ex" style="margin-top:-2px"><div class="en">${esc(eg)}</div><div class="act"><button class="btn sm ghost" data-say="${esc(eg)}">${icon('volume')}朗读</button></div></div>`).join('')}
          </div>
        </div>
      </div>` : '';

    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">词库</div>
          <h1 class="page-title">${esc(src2.title)}</h1>
          <p class="page-sub">${esc(src2.meta.desc)}</p>
        </div>
        <div class="spacer"></div>
        <button class="btn ghost" data-go="quiz/${src}">${icon('list')}小测验</button>
        <button class="btn primary" data-go="cards/${src}">${icon('cards')}练闪卡</button>
      </div>

      ${bookPicker}
      ${unitBar}
      <div class="tabs" style="margin-bottom:8px">${stageChips}</div>
      <div class="tabs" style="margin-bottom:16px">${fieldChips}</div>
      ${extra}

      <div class="toolbar">
        <div class="search">${icon('search')}<input class="field" id="q" placeholder="搜索单词或中文释义…" value="${esc(listView.q)}" autocomplete="off"></div>
        <div class="seg" id="filterSeg">
          ${[['all', '全部'], ['new', '未学'], ['learning', '学习中'], ['mastered', '已掌握']].map(([k, t]) => `<button data-filter="${k}" class="${listView.filter === k ? 'on' : ''}">${t}</button>`).join('')}
        </div>
        <span class="num" style="font-size:13px;color:var(--ink-3)">${p.mastered}/${p.total} 已掌握</span>
      </div>
      <div id="listBox">${listHTML()}</div>`;
  });

  route('words').after = () => {
    const box = $('#listBox');
    const rerender = () => { if (box) box.innerHTML = listHTML(); };
    const q = $('#q');
    if (q) q.addEventListener('input', () => { listView.q = q.value; listView.page = 0; listView.res = null; rerender(); });
    $$('[data-src]').forEach((b) => b.addEventListener('click', () => { listView.q = ''; listView.page = 0; listView.filter = 'all'; listView.res = null; listView.unit = ''; listView.unitWords = null; go('words/' + b.dataset.src); }));
    $$('[data-unit]').forEach((b) => b.addEventListener('click', () => {
      listView.unit = b.dataset.unit; listView.page = 0; listView.res = null;
      const d = listView.book;
      listView.unitWords = (listView.unit !== '' && d && d.units[+listView.unit]) ? new Set(d.units[+listView.unit].words) : null;
      $$('[data-unit]').forEach((x) => x.classList.toggle('on', x === b));
      rerender();
    }));
    $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      listView.filter = b.dataset.filter; listView.page = 0; listView.res = null;
      $$('[data-filter]').forEach((x) => x.classList.toggle('on', x === b));
      rerender();
    }));
    if (box) box.addEventListener('click', (e) => {
      const pg = e.target.closest('[data-page]');
      if (pg) {
        listView.page += Number(pg.dataset.page);
        rerender();
        const top = box.getBoundingClientRect().top + window.scrollY - 96;
        window.scrollTo(0, Math.max(0, top));
        return;
      }
      const row = e.target.closest('.word-row');
      if (row) openWord(row.dataset.word);
    });
  };

  /* ---------- 单词详情 ---------- */
  function sheetBody(row, opts) {
    opts = opts || {};
    const word = row[0];
    const s = wordState(word);
    const full = isFullRow(row);
    const pos = row[2] || '';
    const zh = row[3] || '';
    const en = full ? row[4] : '';
    const freq = freqOf(row);
    const loading = !!opts.loading;
    const missing = !!opts.missing;
    return `
        <div class="sheet-head">
          <div>
            <div class="w">${esc(word)}</div>
            <div class="ipa">${esc(row[1] || '')}</div>
          </div>
          <div class="spacer"></div>
          <button class="icon-btn" data-act="say" title="朗读">${icon('volume')}</button>
          <button class="icon-btn" data-act="close" title="关闭">${icon('close')}</button>
        </div>

        <div class="def-list">
          <div class="def">
            ${pos ? `<div class="pos">${esc(pos)}</div>` : ''}
            <div class="zh">${esc(zh || (loading ? '正在加载词条…' : '暂无中文'))}</div>
            ${en ? `<div class="en">${esc(en)}</div>` : ''}
          </div>
        </div>

        ${loading ? `<div class="sub-title">详解</div><p style="font-size:13px;color:var(--ink-3)">正在加载搭配、例句与词频…</p>` : ''}
        ${full ? `
          ${freq ? `<div class="sub-title">词频</div><div style="font-size:13.5px;color:var(--ink-2)">COCA 词频排名 <b class="num">${freq}</b>${freq < 2000 ? ' · 极高频' : freq < 5000 ? ' · 高频' : ''}</div>` : ''}
          ${safeColls(row, 8).length ? `<div class="sub-title">短语与搭配</div><div class="kv">${safeColls(row, 8).map(([a, b]) => `<div class="kv-row"><span class="k">${esc(a)}</span><span class="v">${esc(b)}</span></div>`).join('')}</div>` : ''}
          ${row[6] && row[6].length ? `<div class="sub-title">例句</div><div style="display:grid;gap:8px">${row[6].map(([a, b]) => `<div class="ex"><div class="en">${esc(a)}</div><div class="zh">${esc(b)}</div><div class="act"><button class="btn sm ghost" data-say="${esc(a)}">${icon('volume')}朗读</button></div></div>`).join('')}</div>` : ''}
          ${row[9] && row[9].length ? `<div class="sub-title">真题语境</div><div style="display:grid;gap:8px">${row[9].map((a) => `<div class="ex"><div class="en">${esc(a)}</div><div class="act"><button class="btn sm ghost" data-say="${esc(a)}">${icon('volume')}朗读</button></div></div>`).join('')}</div>` : ''}
          ${row[7] && row[7].length ? `<div class="sub-title">近义词</div><div style="display:flex;flex-wrap:wrap;gap:6px">${row[7].map((w) => `<button class="chip" data-jump="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : ''}
          ${row[8] ? `<div class="sub-title">词源 / 记忆</div><div class="etym">${esc(row[8])}</div>` : ''}
        ` : ''}
        ${missing ? `<p style="font-size:13px;color:var(--ink-3);margin:18px 0 0">词库中暂无完整词条，已显示可用的中文提示。</p>` : ''}

        <div class="state-actions">
          <button class="btn ${s === 0 ? 'primary' : 'ghost'}" data-set="0">未学</button>
          <button class="btn ${s === 1 ? 'primary' : 'ghost'}" data-set="1">学习中</button>
          <button class="btn ${s === 2 ? 'primary' : 'ghost'}" data-set="2">已掌握</button>
        </div>`;
  }

  /* 先渲染已有的轻量信息，详解（搭配/例句）到了再补上，点击零等待 */
  function openSheet(row, opts) {
    opts = opts || {};
    $$('.sheet-backdrop').forEach((x) => x.remove());
    const word = row[0];
    const host = document.createElement('div');
    host.className = 'sheet-backdrop';
    host.innerHTML = '<div class="sheet" role="dialog"></div>';
    const sheetEl = host.firstChild;
    let cur = row;
    let curStage = opts.stage || (row._ref && row._ref.stage) || null;
    let loading = !isFullRow(cur) && !opts.noHydrate;
    let missing = false;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); host.remove(); };
    const paint = () => { sheetEl.innerHTML = sheetBody(cur, { loading, missing }); };
    paint();
    host.addEventListener('click', (e) => {
      if (e.target === host) return close();
      const act = e.target.closest('[data-act]');
      if (act) { if (act.dataset.act === 'close') close(); else tts.speak(cur[0]); return; }
      const say = e.target.closest('[data-say]');
      if (say) { tts.speak(say.dataset.say); return; }
      const jump = e.target.closest('[data-jump]');
      if (jump) { close(); openWord(jump.dataset.jump); return; }
      const set = e.target.closest('[data-set]');
      if (set) {
        const v = Number(set.dataset.set);
        const st = curStage || (cur._ref && cur._ref.stage) || '';
        if (v === 0) resetWord(cur[0]); else setWord(cur[0], v, { st });
        $$('[data-set]', host).forEach((b) => { b.classList.toggle('primary', b === set); b.classList.toggle('ghost', b !== set); });
        const dot = $(`.word-row[data-word="${CSS.escape(cur[0])}"] .state`);
        if (dot) dot.className = 'state ' + (v === 1 ? 'learning' : v === 2 ? 'mastered' : '');
        listView.res = null;
        toast(v === 2 ? '已标记为掌握' : v === 1 ? '已加入学习中' : '已重置');
      }
    });
    document.body.appendChild(host);
    document.addEventListener('keydown', onKey);
    if (!isFullRow(cur) && !opts.noHydrate) {
      wordRow(word).then((hit) => {
        if (!host.isConnected) return;
        if (hit) { cur = hit; curStage = (hit._ref && hit._ref.stage) || curStage; }
        else missing = true;
        loading = false;
        paint();
      }).catch(() => {
        if (!host.isConnected) return;
        loading = false; missing = true; paint();
      });
    }
  }

  function openWord(word, hint) {
    hint = hint || {};
    if (hint.row && isFullRow(hint.row)) { openSheet(hint.row, { stage: hint.row._ref && hint.row._ref.stage }); return; }
    let row = null;
    if (listView.rows && listView.rows.length) row = listView.rows.find((r) => r[0] === word) || null;
    if (row && isFullRow(row)) { openSheet(row, {}); return; }
    if (!row) {
      row = [word, (hint && hint.ipa) || '', hint && hint.zh ? '课文注释' : '', (hint && hint.zh) || '', 0];
      openSheet(row, { noHydrate: false });
      return;
    }
    openSheet(row, { stage: srcIsStage(listView.src) ? listView.src : null });
  }
  V.openWord = openWord;

  /* ================= 闪卡 ================= */
  const DECK_MODES = [['smart', '智能'], ['due', '待复习'], ['new', '新词'], ['wrong', '错题']];
  let deck = { rows: [], i: 0, src: '', mode: 'smart', stage: null, title: '', history: [], counts: { 0: 0, 1: 0, 2: 0 }, isField: false, rated: false, rating: null };
  let deckLock = 0;
  let deckAnimating = false;

  function deckEligible(r, mode) {
    const s = wordState(r[0]);
    if (mode === 'new') return s === 0;
    if (mode === 'due') return isDue(r[0]);
    if (mode === 'wrong') return !!state.wrong[r[0]];
    return true;
  }
  const rankOf = (r) => {
    if (state.wrong[r[0]]) return 3;
    if (isDue(r[0])) return 2;
    if (wordState(r[0]) === 1) return 1;
    return 0;
  };

  async function collectStageRows(stageId, mode, need, maxChunks) {
    const meta = stageMeta(stageId) || STAGE_LIST()[0];
    const nChunks = Math.max(1, Math.ceil(meta.count / 100));
    if (mode === 'wrong') {
      const L = await V.lookup();
      const want = new Set();
      const chunks = new Set();
      for (const w in state.wrong) {
        const code = L[w.toLowerCase()];
        if (!code || V.CODE_STAGE[code[0]] !== meta.id) continue;
        want.add(w.toLowerCase());
        chunks.add(parseInt(code.slice(1), 36) || 0);
      }
      const picked = [];
      let n = 0;
      for (const ci of chunks) {
        if (n >= 6) break;
        const rows = await detData(meta.id, ci);
        rows.forEach((r) => { r._ref = { stage: meta.id, chunk: ci }; });
        picked.push(...rows.filter((r) => want.has(r[0].toLowerCase())));
        n++;
      }
      return picked;
    }
    const picked = [];
    const used = new Set();
    for (let t = 0; t < (maxChunks || 6) && picked.length < need; t++) {
      let ci = Math.floor(Math.random() * nChunks);
      let guard = 0;
      while (used.has(ci) && guard++ < 20) ci = Math.floor(Math.random() * nChunks);
      if (used.has(ci)) break;
      used.add(ci);
      const rows = await detData(meta.id, ci);
      if (mode === 'smart') { picked.push(...rows); break; }
      for (const r of rows) if (deckEligible(r, mode)) picked.push(r);
    }
    return picked;
  }

  async function collectDeck(src, mode) {
    if (src === 'wrong') {
      const L = await V.lookup();
      const chunks = new Map();
      for (const w in state.wrong) {
        const code = L[w.toLowerCase()]; if (!code) continue;
        const st = V.CODE_STAGE[code[0]]; const ci = parseInt(code.slice(1), 36) || 0;
        const key = st + ':' + ci;
        if (!chunks.has(key)) chunks.set(key, new Set());
        chunks.get(key).add(w.toLowerCase());
      }
      const picked = [];
      let n = 0;
      for (const [key, want] of chunks) {
        if (n >= 6) break;
        const parts = key.split(':');
        const st = parts[0], ci = Number(parts[1]);
        const rows = await detData(st, ci);
        rows.forEach((r) => { r._ref = { stage: st, chunk: ci }; });
        picked.push(...rows.filter((r) => want.has(r[0].toLowerCase())));
        n++;
      }
      return { rows: pick(picked, Math.min(picked.length, 30)), title: '错题本', stage: null, isField: false };
    }
    if (src.startsWith('book:')) {
      const d = await bookData(src.slice(5));
      let pool = d.rows.filter((r) => deckEligible(r, mode));
      if (!pool.length) pool = d.rows;
      return { rows: pick(pool, Math.min(pool.length, 30)), title: d.meta.name, stage: null, isField: false };
    }
    if (src.startsWith('field:')) {
      const d = await fieldData(src.slice(6));
      let pool = d.words.filter((r) => deckEligible(r, mode));
      if (!pool.length) pool = d.words;
      return { rows: pick(pool, Math.min(pool.length, 30)), title: d.meta.name, stage: null, isField: true };
    }
    const meta = stageMeta(src) || STAGE_LIST()[0];
    let picked = await collectStageRows(meta.id, mode, 30, 6);
    if (!picked.length && mode !== 'wrong') {
      // 这个模式暂时没有词：换成随机一包，保证点下去总有内容
      const nChunks = Math.max(1, Math.ceil(meta.count / 100));
      picked = await detData(meta.id, Math.floor(Math.random() * nChunks));
      if (mode !== 'smart') setTimeout(() => toast('这个模式暂时没有词，已换成混合练习'), 0);
    }
    if (mode === 'smart') picked.sort((a, b) => rankOf(b) - rankOf(a));
    picked = pick(picked, Math.min(picked.length, 30));
    return { rows: picked, title: meta.name, stage: meta.id, isField: false };
  }

  route('cards', async (arg) => {
    const src = arg || state.stage;
    deck.src = src; deck.history = []; deck.counts = { 0: 0, 1: 0, 2: 0 }; deckLock = 0; deckAnimating = false; deck.rated = false; deck.rating = null;
    const r = await collectDeck(src, deck.mode);
    deck.rows = r.rows; deck.i = 0; deck.stage = r.stage; deck.title = r.title; deck.isField = r.isField;
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">闪卡</div>
          <h1 class="page-title">${esc(r.title)}</h1>
          <p class="page-sub">点卡片翻开释义；也可直接评分（← 不认识 · ↓ 模糊 · → 认识），评分后自动翻开释义，再点「下一张」。</p>
        </div>
        <div class="spacer"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <select class="field deck-src" id="deckSrc" aria-label="选择词表">
            <optgroup label="学习阶段">${STAGE_LIST().map((s) => `<option value="${s.id}" ${src === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>
            <optgroup label="领域高频词">${FIELD_LIST().map((f) => `<option value="field:${f.id}" ${src === 'field:' + f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup>
            ${BOOK_GROUPS.map(([g, label]) => {
              const bs = BOOK_LIST().filter((b) => b.group === g);
              return bs.length ? `<optgroup label="${label}">${bs.map((b) => `<option value="book:${b.id}" ${src === 'book:' + b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</optgroup>` : '';
            }).join('')}
          </select>
          <div class="seg" id="deckMode">
            ${DECK_MODES.map(([k, t]) => `<button data-mode="${k}" class="${deck.mode === k ? 'on' : ''}">${t}</button>`).join('')}
          </div>
          <button class="btn ghost sm" data-go="quiz/${esc(src)}">测验</button>
        </div>
      </div>
      <div class="deck-wrap"><div id="deckHost" style="width:100%;display:grid;place-items:center"></div></div>`;
  });

  route('cards').after = () => {
    $$('[data-mode]').forEach((b) => b.addEventListener('click', () => { deck.mode = b.dataset.mode; go('cards/' + deck.src); }));
    const ds = $('#deckSrc');
    if (ds) ds.addEventListener('change', () => { if (ds.value) go('cards/' + ds.value); });
    drawCard(true);
    document.onkeydown = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
      if (e.key === 'u' || e.key === 'U') { undoMark(); return; }
      if (deck.rated) {
        // 已评分并在看释义：空格 / 回车 / → 翻到下一张
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); nextCard(); }
        return;
      }
      if (e.key === ' ') { e.preventDefault(); flip(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); mark(2); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); mark(0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); mark(1); }
    };
  };

  function drawCard(animate = false) {
    const host = $('#deckHost');
    if (!host) return;
    deck.rated = false; deck.rating = null;
    if (!deck.rows.length) {
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px;max-width:520px">
        ${icon('check')}<h2 style="margin:8px 0">${deck.mode === 'wrong' ? '还没有错题' : '这组词已经全部过完'}</h2>
        <p style="color:var(--ink-2)">${deck.mode === 'wrong' ? '听写和测验里答错的词会出现在这里。' : ''}</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px">
          <button class="btn primary" data-go="${deck.mode === 'wrong' ? 'mistakes' : 'words/' + esc(deck.src)}">${deck.mode === 'wrong' ? '回错题本' : '去词库'}</button>
          <button class="btn ghost" data-go="cards/${esc(deck.src)}">换一组</button>
        </div></div>`;
      return;
    }
    const total = deck.rows.length;
    if (deck.i >= total) {
      const nexts = deck.src === 'wrong'
        ? '<button class="btn ghost" data-go="mistakes">回错题本</button>'
        : `<button class="btn ghost" data-go="dictation/${esc(deck.src)}">去听写</button>`;
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px;max-width:520px">
        ${icon('spark')}<h2 style="margin:8px 0">这一轮完成了</h2>
        <p style="color:var(--ink-2)">认识 ${deck.counts[2]} · 模糊 ${deck.counts[1]} · 不认识 ${deck.counts[0]}，今天累计 ${V.todayCount()} 词。</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap">
          <button class="btn primary" id="again">再来一轮</button>
          ${nexts}
          ${deck.history.length ? '<button class="btn ghost" id="deckUndoEnd">撤销上一张</button>' : ''}
        </div></div>`;
      const ag = $('#again');
      if (ag) ag.addEventListener('click', () => go('cards/' + deck.src));
      const ue = $('#deckUndoEnd');
      if (ue) ue.addEventListener('click', undoMark);
      return;
    }
    const r = deck.rows[deck.i];
    const ex = r[6] && r[6][0];
    const prev = state.words[r[0]];
    const colls = safeColls(r, 4);
    host.innerHTML = `
      <div class="deck-shell">
      <div class="deck-topbar">
        <div class="progress" style="flex:1"><i style="width:${Math.round((deck.i / total) * 100)}%"></i></div>
        <span class="num" style="font-size:12.5px;color:var(--ink-3)">${deck.i + 1} / ${total}</span>
        <button type="button" class="btn sm ghost" id="deckUndo" ${deck.history.length ? '' : 'disabled'}>${icon('back')}撤销</button>
      </div>
      <div class="deck${animate ? ' enter' : ''}" id="deck">
        <div class="deck-inner">
          <div class="face front">
            <span class="chip pos-chip">${esc(r[2] || '')}</span>
            <div class="w">${esc(r[0])}</div>
            <div class="ipa">${esc(r[1] || '')}</div>
            <div style="display:grid;place-items:center;margin-top:6px"><button type="button" class="btn sm ghost" data-say="${esc(r[0])}">${icon('volume')}听发音</button></div>
            <div class="hint">点击卡片或按空格翻面</div>
          </div>
          <div class="face back">
            <div class="back-scroll">
              <div class="deck-word"><b>${esc(r[0])}</b><span>${esc(r[1] || '')}</span></div>
              <div class="zh">${esc(r[3])}</div>
              ${r[4] ? `<div class="en">${esc(r[4])}</div>` : ''}
              ${ex ? `<div class="ex"><div class="en">${esc(ex[0])}</div><div class="zh">${esc(ex[1] || '')}</div></div>` : ''}
              ${colls.length ? `<div class="deck-colls">${colls.map(([en, zh]) => `<span class="chip"><b>${esc(en)}</b><span style="color:var(--ink-3)">${esc(zh)}</span></span>`).join('')}</div>` : ''}
            </div>
          </div>
        </div>
      </div>
      <div class="deck-actions" id="deckActions">
        <button type="button" class="btn ghost" data-mark="0">${icon('close')}不认识<span class="sub">本轮再来</span></button>
        <button type="button" class="btn ghost" data-mark="1">${icon('refresh')}模糊<span class="sub">${intervalLabel(prev, 1)}</span></button>
        <button type="button" class="btn primary" data-mark="2">${icon('check')}认识<span class="sub">${intervalLabel(prev, 2)}</span></button>
      </div>
      <div class="deck-foot">
        <button type="button" class="btn sm ghost" id="detail">${icon('eye')}看完整词条</button>
      </div>
      </div>`;

    const d = $('#deck');
    if (d) d.addEventListener('click', (e) => {
      if (e.target.closest('[data-say]')) return;
      if (deck.rated) { nextCard(); return; }   // 已评分：点卡片看下一张
      flip();
    });
    $$('[data-mark]', host).forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!b.isConnected) return;
      mark(Number(b.dataset.mark));
    }));
    const ud = $('#deckUndo');
    if (ud) ud.addEventListener('click', undoMark);
    const dt = $('#detail');
    if (dt) dt.addEventListener('click', () => openWord(r[0], { row: r }));
    if (state.pref.autoSay) tts.speak(r[0]);
  }

  function flip(force) {
    if (deckAnimating) return;
    const d = $('#deck'); if (!d) return;
    if (deck.rated && force !== true) return;   // 已评分看到释义后，下一步是「下一张」
    const on = force == null ? !d.classList.contains('flipped') : !!force;
    d.classList.toggle('flipped', on);
    if (on) { const sc = d.querySelector('.back-scroll'); if (sc) sc.scrollTop = 0; }
  }

  /* 评分后：在释义面下方给出「下一张」，同时显示刚才的评分 */
  function showNextAction(v) {
    const acts = $('#deckActions');
    if (!acts) return;
    const label = v === 2 ? '认识' : v === 1 ? '模糊' : '不认识';
    acts.innerHTML = `<span class="deck-mark-done">已记为「${label}」</span><button type="button" class="btn primary" id="deckNext">下一张${icon('arrow')}</button>`;
    const nx = $('#deckNext');
    if (nx) nx.addEventListener('click', (e) => { e.stopPropagation(); nextCard(); });
  }

  /* 把当前卡向右翻走，下一张从右侧滑入 */
  function nextCard() {
    if (deckAnimating) return;
    const d = $('#deck');
    if (!d) { deck.i++; drawCard(true); return; }
    deckAnimating = true;
    d.classList.remove('enter');
    d.classList.add('leaving');
    $$('button', d.parentElement).forEach((b) => { b.disabled = true; });
    setTimeout(() => {
      deckAnimating = false;
      deck.i++;
      deck.rated = false; deck.rating = null;
      drawCard(true);
    }, 170);
  }

  function mark(v) {
    const r = deck.rows[deck.i];
    if (!r || deckAnimating || deck.rated) return;
    const now = Date.now();
    if (now - deckLock < 150) return;      // 防止一次点击触发两次评分
    deckLock = now;
    const word = r[0];
    const st = deck.stage || (r._ref && r._ref.stage) || r[11] || '';
    deck.history.push({
      word, v,
      prev: state.words[word] ? JSON.parse(JSON.stringify(state.words[word])) : null,
      log: state.logs[V.today()] || 0, xp: state.xp, cnt: JSON.parse(JSON.stringify(state.cnt)),
      i: deck.i, len: deck.rows.length,
    });
    setWord(word, v, { st });
    if (v === 0 && !r._again) deck.rows.push(Object.assign({}, r, { _again: true }));
    deck.counts[v] = (deck.counts[v] || 0) + 1;
    sfx.mark(v);
    // 不立刻换卡：自动翻开释义面，让用户看完再点「下一张」
    flip(true);
    deck.rated = true; deck.rating = v;
    showNextAction(v);
  }

  function undoMark() {
    if (deckAnimating) return;
    const h = deck.history.pop();
    if (!h) { toast('没有可撤销的操作'); return; }
    if (h.prev) state.words[h.word] = h.prev; else delete state.words[h.word];
    state.logs[V.today()] = h.log;
    state.xp = h.xp;
    state.cnt = h.cnt;
    deck.counts[h.v] = Math.max(0, (deck.counts[h.v] || 0) - 1);
    deck.i = h.i;
    deck.rows.length = h.len;
    save();
    drawCard();
    toast('已撤销');
  }

  /* ================= 听写 ================= */
  let dict = { rows: [], i: 0, src: '', stage: null, right: 0, wrong: [], hinted: false };

  async function sampleWords(src, count) {
    if (src === 'wrong') {
      const L = await V.lookup();
      const chunks = new Map();
      for (const w in state.wrong) {
        const code = L[w.toLowerCase()]; if (!code) continue;
        const st = V.CODE_STAGE[code[0]]; const ci = parseInt(code.slice(1), 36) || 0;
        const key = st + ':' + ci;
        if (!chunks.has(key)) chunks.set(key, new Set());
        chunks.get(key).add(w.toLowerCase());
      }
      const picked = [];
      let n = 0;
      for (const [key, want] of chunks) {
        if (n >= 6) break;
        const parts = key.split(':');
        const rows = await detData(parts[0], Number(parts[1]));
        rows.forEach((r) => { r._ref = { stage: parts[0] }; });
        picked.push(...rows.filter((r) => want.has(r[0].toLowerCase())));
        n++;
      }
      return { rows: pick(picked, Math.min(count, picked.length)), title: '错题本', stage: null };
    }
    if (src.startsWith('book:')) {
      const d = await bookData(src.slice(5));
      const pool = d.rows.filter((r) => wordState(r[0]) !== 2);
      const rows = pick(pool.length ? pool : d.rows, Math.min(count, pool.length || d.rows.length));
      return { rows, title: d.meta.name, stage: null };
    }
    if (src.startsWith('field:')) {
      const d = await fieldData(src.slice(6));
      const pool = d.words.filter((r) => wordState(r[0]) !== 2);
      const rows = pick(pool.length ? pool : d.words, Math.min(count, pool.length || d.words.length));
      return { rows, title: d.meta.name, stage: null };
    }
    const meta = stageMeta(src) || STAGE_LIST()[0];
    const nChunks = Math.max(1, Math.ceil(meta.count / 100));
    const rows = await detData(meta.id, Math.floor(Math.random() * nChunks));
    rows.forEach((r) => { r._ref = { stage: meta.id }; });
    const pool = rows.filter((r) => wordState(r[0]) !== 2);
    const mixed = pool.length >= Math.min(count, 10) ? pool : pool.concat(rows.filter((r) => wordState(r[0]) === 2));
    const chosen = pick(mixed, Math.min(count, mixed.length));
    return { rows: chosen, title: meta.name, stage: meta.id };
  }

  route('dictation', async (arg) => {
    const src = arg || state.stage;
    dict.src = src;
    const r = await sampleWords(src, 20);
    dict.rows = r.rows; dict.i = 0; dict.right = 0; dict.wrong = []; dict.stage = r.stage;
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">听写</div>
          <h1 class="page-title">${esc(r.title)}</h1>
          <p class="page-sub">听发音拼出单词，可以看释义或要首字母。回车提交，答错会给出正确拼写。</p>
        </div>
        <div class="spacer"></div>
        <button class="btn ghost" data-go="cards/${esc(src)}">${icon('cards')}改用闪卡</button>
      </div>
      <div class="deck-wrap"><div id="dictHost" style="width:min(520px,100%)"></div></div>`;
  });
  route('dictation').after = () => {
    drawDict();
    document.onkeydown = (e) => {
      const inp = $('#dictIn');
      if (!inp) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!$('#dictSubmit') || !$('#dictSubmit').hidden) { const b = $('#dictSubmit'); if (b) b.click(); }
        else if ($('#dictNext')) $('#dictNext').click();
      }
      if (e.key === 'Tab') { e.preventDefault(); tts.speak(dict.rows[dict.i][0]); }
    };
  };

  function drawDict() {
    const host = $('#dictHost');
    if (!host) return;
    if (!dict.rows.length) {
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px"><div class="empty">${icon('check')}没有可听写的词</div><button class="btn primary" data-go="words/${esc(dict.src)}">去词库看看</button></div>`;
      return;
    }
    if (dict.i >= dict.rows.length) {
      const pct = Math.round((dict.right / dict.rows.length) * 100);
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px">
        ${icon('spark')}<h2 style="margin:8px 0">听写完成</h2>
        <p style="color:var(--ink-2)">${dict.rows.length} 词里拼对 ${dict.right} 个，正确率 ${pct}%</p>
        ${dict.wrong.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:12px 0">${dict.wrong.map((w) => `<span class="chip">${esc(w)}</span>`).join('')}</div>` : ''}
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap">
          <button class="btn primary" id="dictAgain">再来一轮</button>
          <button class="btn ghost" data-go="cards/${esc(dict.src)}">去闪卡</button>
          ${dict.wrong.length ? '<button class="btn ghost" data-go="mistakes">看错题本</button>' : ''}
        </div></div>`;
      const ag = $('#dictAgain');
      if (ag) ag.addEventListener('click', () => go('dictation/' + dict.src));
      return;
    }
    const r = dict.rows[dict.i];
    const pos = (r[2] || '').split('/')[0];
    host.innerHTML = `
      <div class="card pad" style="display:grid;gap:14px;padding:26px">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="btn primary" id="dictSay">${icon('volume')}播放</button>
          ${pos ? `<span class="chip">${esc(posLabel(pos))}</span>` : ''}
          <span style="flex:1"></span>
          <span class="num" style="color:var(--ink-3);font-size:13px">${dict.i + 1} / ${dict.rows.length}</span>
        </div>
        <div class="progress"><i style="width:${Math.round((dict.i / dict.rows.length) * 100)}%"></i></div>
        <div style="font-size:15px;color:var(--ink-2)">${esc(r[3])}</div>
        <input class="field" id="dictIn" placeholder="拼出这个单词…" autocomplete="off" autocapitalize="off" spellcheck="false" style="font-size:20px;text-align:center;letter-spacing:.04em">
        <div id="dictMsg" style="min-height:22px;font-size:14px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn ghost" id="dictHint">${icon('eye')}提示</button>
          <button class="btn ghost" id="dictSkip">不会，看答案</button>
          <span style="flex:1"></span>
          <button class="btn primary" id="dictSubmit">提交</button>
          <button class="btn primary" id="dictNext" hidden>下一个</button>
        </div>
      </div>`;
    const inp = $('#dictIn');
    inp.focus();
    dict.hinted = false;
    tts.speak(r[0]);
    $('#dictSay').addEventListener('click', () => tts.speak(r[0]));
    $('#dictHint').addEventListener('click', () => {
      if (dict.hinted || inp.disabled) return;
      dict.hinted = true;
      const mask = r[0].replace(/[A-Za-z]/g, '_').split('').join(' ');
      $('#dictMsg').innerHTML = `<span style="color:var(--ink-2)">首字母 <b>${esc(r[0][0])}</b> · 共 ${r[0].length} 个字母 · <span style="font-family:var(--font-mono)">${esc(mask)}</span></span>`;
      tts.speak(r[0].slice(0, 1));
    });
    const lock = (ok) => {
      if (inp.disabled) return;
      const msg = $('#dictMsg');
      const ex = r[6] && r[6][0];
      msg.innerHTML = ok
        ? `<span style="color:var(--good)">✓ 正确</span>`
        : `<span style="color:var(--bad)">✗ 正确拼写：<b>${esc(r[0])}</b></span>${ex ? `<div style="margin-top:6px;color:var(--ink-3);font-size:13px">${esc(ex[0])}</div>` : ''}`;
      inp.disabled = true;
      $('#dictSubmit').hidden = true;
      $('#dictNext').hidden = false;
      $('#dictNext').focus();
      addAnswer(ok);
      const st = (r._ref && r._ref.stage) || dict.stage || '';
      if (ok) {
        dict.right++;
        setWord(r[0], 2, { st });
        if (state.wrong[r[0]]) wrongDel(r[0]);
      } else {
        dict.wrong.push(r[0]);
        setWord(r[0], 1, { st });
        wrongAdd(r[0], st || dict.src);
      }
    };
    $('#dictSubmit').addEventListener('click', () => lock(inp.value.trim().toLowerCase() === r[0].toLowerCase()));
    $('#dictSkip').addEventListener('click', () => { inp.value = ''; lock(false); });
    $('#dictNext').addEventListener('click', () => { dict.i++; drawDict(); });
  }

  /* ================= 小测验 ================= */
  let quiz = { qs: [], i: 0, right: 0, src: '', wrong: [], locked: false, title: '', stage: null };

  route('quiz', async (arg) => {
    const src = arg || state.stage;
    const r = await sampleWords(src, 40);
    const pool = r.rows;
    const words = pick(pool, Math.min(10, pool.length));
    quiz.qs = words.map((w) => {
      const opts = [w[3]];
      const cand = pick(pool.filter((x) => x[0] !== w[0] && x[3] && x[3] !== w[3]), 16);
      for (const c of cand) { if (opts.length >= 4) break; if (!opts.includes(c[3])) opts.push(c[3]); }
      const shuffled = pick(opts, opts.length);
      return { row: w, options: shuffled, answer: shuffled.indexOf(w[3]) };
    });
    quiz.i = 0; quiz.right = 0; quiz.src = src; quiz.wrong = []; quiz.title = r.title; quiz.stage = r.stage; quiz.locked = false;
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">小测验</div>
          <h1 class="page-title">${esc(r.title)}</h1>
          <p class="page-sub">看单词选释义，10 题一组。答错自动记入错题本，键盘 1–4 也能作答。</p>
        </div>
        <div class="spacer"></div>
        <button class="btn ghost" data-go="cards/${esc(src)}">${icon('cards')}去闪卡</button>
      </div>
      <div class="deck-wrap"><div id="quizHost" style="width:min(560px,100%)"></div></div>`;
  });

  route('quiz').after = () => {
    drawQuiz();
    document.onkeydown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      if (quiz.locked) { if (e.key === 'Enter') { e.preventDefault(); quizNext(); } return; }
      const k = e.key.toLowerCase();
      if (k in map) { e.preventDefault(); answerQuiz(map[k]); }
    };
  };

  function drawQuiz() {
    const host = $('#quizHost');
    if (!host) return;
    if (!quiz.qs.length) {
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:36px"><div class="empty">${icon('check')}这组词暂时不够出题</div><button class="btn primary" data-go="words/${esc(quiz.src)}">去词库</button></div>`;
      return;
    }
    if (quiz.i >= quiz.qs.length) {
      const pct = Math.round((quiz.right / quiz.qs.length) * 100);
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px">
        ${icon('spark')}<h2 style="margin:8px 0">测验完成</h2>
        <p style="color:var(--ink-2)">${quiz.qs.length} 题答对 ${quiz.right} 题，得分 ${pct}%</p>
        ${quiz.wrong.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:12px 0">${quiz.wrong.map((w) => `<span class="chip">${esc(w)}</span>`).join('')}</div>` : ''}
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap">
          <button class="btn primary" id="quizAgain">再来一组</button>
          <button class="btn ghost" data-go="cards/${esc(quiz.src)}">去闪卡</button>
          ${quiz.wrong.length || Object.keys(state.wrong).length ? '<button class="btn ghost" data-go="mistakes">错题本</button>' : ''}
        </div></div>`;
      const ag = $('#quizAgain');
      if (ag) ag.addEventListener('click', () => go('quiz/' + quiz.src));
      return;
    }
    const q = quiz.qs[quiz.i];
    const r = q.row;
    quiz.locked = false;
    host.innerHTML = `
      <div class="card pad" style="display:grid;gap:14px;padding:26px">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="chip">${esc(posLabel((r[2] || '').split('/')[0]))}</span>
          <span style="flex:1"></span>
          <span class="num" style="color:var(--ink-3);font-size:13px">${quiz.i + 1} / ${quiz.qs.length}</span>
        </div>
        <div class="progress"><i style="width:${Math.round((quiz.i / quiz.qs.length) * 100)}%"></i></div>
        <div style="text-align:center;padding:6px 0">
          <div style="font-family:var(--font-display);font-size:34px;font-weight:800;letter-spacing:-.02em">${esc(r[0])}</div>
          <div style="color:var(--ink-3);font-family:var(--font-mono);font-size:14px">${esc(r[1] || '')}</div>
          <button class="btn sm ghost" data-say="${esc(r[0])}" style="margin-top:6px">${icon('volume')}听发音</button>
        </div>
        <div class="opts" style="display:grid;gap:8px">
          ${q.options.map((o, j) => `<button class="opt" data-qopt="${j}"><span class="letter">${'ABCD'[j]}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div id="quizMsg" style="min-height:22px;font-size:14px"></div>
        <div style="display:flex;justify-content:flex-end"><button class="btn primary" id="quizNext" hidden>下一题 ← Enter</button></div>
      </div>`;
    $$('[data-qopt]', host).forEach((b) => b.addEventListener('click', () => answerQuiz(Number(b.dataset.qopt))));
    const nx = $('#quizNext');
    if (nx) nx.addEventListener('click', quizNext);
    // 每题出现时自动读一遍单词（与听写一致，不依赖闪卡的自动发音开关）
    tts.speak(r[0]);
  }

  function answerQuiz(j) {
    if (quiz.locked) return;
    const q = quiz.qs[quiz.i];
    if (!q) return;
    quiz.locked = true;
    const host = $('#quizHost');
    const ok = j === q.answer;
    $$('[data-qopt]', host).forEach((b) => {
      const k = Number(b.dataset.qopt);
      if (k === q.answer) b.classList.add('correct');
      else if (k === j) b.classList.add('wrong');
      b.disabled = true;
    });
    addAnswer(ok);
    const st = (q.row._ref && q.row._ref.stage) || quiz.stage || '';
    if (ok) {
      quiz.right++;
      if (state.wrong[q.row[0]]) wrongDel(q.row[0]);
    } else {
      quiz.wrong.push(q.row[0]);
      wrongAdd(q.row[0], st || quiz.src);
    }
    const msg = $('#quizMsg');
    const ex = q.row[6] && q.row[6][0];
    if (msg) {
      msg.innerHTML = (ok ? '<span style="color:var(--good)">✓ 正确</span>' : `<span style="color:var(--bad)">✗ 正确答案：<b>${esc(q.options[q.answer])}</b></span>`)
        + (q.row[4] ? ` <span style="color:var(--ink-3)">${esc(q.row[4])}</span>` : '')
        + (ex ? `<div style="margin-top:6px;color:var(--ink-3);font-size:13px">${esc(ex[0])}</div>` : '');
    }
    const nx = $('#quizNext');
    if (nx) { nx.hidden = false; nx.focus(); }
    // 作答后再读一遍，听清发音和释义对应
    tts.speak(q.row[0]);
  }

  function quizNext() {
    quiz.i++;
    drawQuiz();
  }

  /* ================= 错题本 ================= */
  route('mistakes', async () => {
    const words = Object.keys(state.wrong).sort((a, b) => state.wrong[b].n - state.wrong[a].n);
    const list = words.map((w) => {
      const it = state.wrong[w];
      const from = it.from && it.from.startsWith('field:')
        ? ((fieldMeta(it.from.slice(6)) || {}).name || '领域词')
        : (it.from && it.from.startsWith('book:')
          ? ((bookMeta(it.from.slice(5)) || {}).name || '词书')
          : ((stageMeta(it.from) || {}).cefr || ''));
      return `<div class="mistake-row" data-mword="${esc(w)}">
        <span class="w">${esc(w)}</span>
        <span class="tag">${esc(from || '生词')} · 错 ${it.n} 次</span>
        <button class="icon-btn" data-mdel="${esc(w)}" title="移除">${icon('close')}</button>
      </div>`;
    }).join('');
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">错题本</div>
          <h1 class="page-title">需要再见的词</h1>
          <p class="page-sub">听写和测验里答错的词会自动收进来；再次答对会自动移出。点单词看释义。</p>
        </div>
        <div class="spacer"></div>
        ${words.length ? `<button class="btn primary" data-go="cards/wrong">${icon('cards')}练错题（${words.length}）</button>` : ''}
      </div>
      ${words.length ? `<div class="card pad" style="display:grid;gap:8px">${list}</div>
        <div style="display:flex;justify-content:center;margin-top:18px"><button class="btn ghost sm" id="clearWrong">${icon('trash')}清空错题本</button></div>`
        : `<div class="card pad"><div class="empty">${icon('check')}还没有错题，去听写或测验里试试手。</div></div>`}`;
  });

  /* ================= 听说读写 ================= */
  const SKILLS = [['reading', '阅读', 'book'], ['listening', '听力', 'head'], ['speaking', '口语', 'mic'], ['writing', '写作', 'pen']];

  route('practice', async (arg) => {
    const stageId = arg && STAGE_LIST().some((s) => s.id === arg) ? arg : state.stage;
    let data;
    try { data = await lessonData(stageId); } catch (e) { data = {}; }
    const st = stageMeta(stageId);
    const stageChips = STAGE_LIST().map((s) => `<button class="chip ${s.id === stageId ? 'on' : ''}" data-stage="${s.id}"><i class="dot" style="color:${stageColor(s.id)}"></i>${s.cefr}</button>`).join('');
    const blocks = SKILLS.map(([key, label, ic]) => {
      const items = data[key] || [];
      const rows = items.map((it, n) => {
        const done = state.lessons[it.id];
        const sub = key === 'reading' ? `${it.minutes} 分钟 · ${it.questions.length} 题`
          : key === 'listening' ? `${it.lines.length} 句对话 · ${it.questions.length} 题`
            : key === 'speaking' ? `${it.drills.length} 组替换练习`
              : '写作任务 · 自查清单';
        return `<div class="card interactive lesson-row ${done ? 'done' : ''}" data-lesson="${esc(it.id)}">
          <div class="n">${done ? '✓' : n + 1}</div>
          <div style="min-width:0;flex:1">
            <h4>${esc(it.title)}</h4>
            <div class="m">${esc(it.titleZh || '')} · ${sub}${done && done.score != null ? ` · 得分 ${done.score}%` : ''}</div>
          </div>
          ${icon('arrow')}
        </div>`;
      }).join('');
      return `<div class="section-head"><h2>${icon(ic)} ${label}</h2><span style="color:var(--ink-3);font-size:13px">${items.length} 篇</span></div>
        <div class="lesson-list">${rows || `<div class="card pad" style="color:var(--ink-3);font-size:14px">这个阶段的${label}材料还没上线，先去词库和闪卡过一遍词。</div>`}</div>`;
    }).join('');
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">训练</div>
          <h1 class="page-title">${esc(st.name)} · 听说读写</h1>
          <p class="page-sub">${esc(st.desc)}</p>
        </div>
      </div>
      <div class="tabs" style="margin-bottom:6px">${stageChips}</div>
      ${blocks}`;
  });
  route('practice').after = () => {
    $$('[data-stage]').forEach((b) => b.addEventListener('click', () => go('practice/' + b.dataset.stage)));
    $$('[data-lesson]').forEach((b) => b.addEventListener('click', () => go('lesson/' + b.dataset.lesson)));
  };

  /* ---------- 单篇训练 ---------- */
  let currentLesson = null;
  route('lesson', async (id) => {
    if (!id) { go('practice'); return ''; }
    const stageId = id.split('-')[0];
    const data = await lessonData(stageId);
    for (const [key] of SKILLS) {
      const it = (data[key] || []).find((x) => x.id === id);
      if (it) { currentLesson = { kind: key, it, stageId }; return renderLesson(key, it, stageId); }
    }
    throw new Error('找不到这篇训练：' + id);
  });
  route('lesson').after = () => bindLesson();

  function quizHTML(questions, prefix) {
    window.__lessonQuestions = questions;
    return `<div class="q-list" data-quiz="${prefix}">${questions.map((q, i) => `
      <div class="q" data-qi="${i}">
        <div class="qt">${i + 1}. ${esc(q.q)}</div>
        <div class="opts">${q.options.map((o, j) => `<button class="opt" data-opt="${j}"><span class="letter">${'ABCD'[j]}</span><span>${esc(o)}</span></button>`).join('')}</div>
        <div class="explain" hidden></div>
      </div>`).join('')}</div>`;
  }

  function renderLesson(kind, it, stageId) {
    const head = `
      <div class="page-head">
        <div>
          <div class="eyebrow">${esc(stageMeta(stageId).cefr)} · ${SKILLS.find((s) => s[0] === kind)[1]}</div>
          <h1 class="page-title">${esc(it.title)}</h1>
          <p class="page-sub">${esc(it.titleZh || '')}</p>
        </div>
        <div class="spacer"></div>
        <button class="btn ghost" data-go="practice/${stageId}">${icon('back')}返回列表</button>
      </div>`;

    if (kind === 'reading') {
      const paras = it.body.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('');
      const zh = it.bodyZh.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('');
      return head + `
        <div class="bento">
          <div class="card pad col-8">
            <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">
              <button class="btn sm ghost" id="toggleZh">${icon('eye')}显示 / 隐藏译文</button>
              <button class="btn sm ghost" id="readAll">${icon('volume')}朗读全文</button>
              <span class="chip">${icon('clock')}${it.minutes} 分钟</span>
            </div>
            <div class="passage" id="passage">${paras}</div>
            <div class="passage" id="passageZh" hidden style="color:var(--ink-2);font-size:16px;border-top:1px solid var(--line);padding-top:16px">${zh}</div>
          </div>
          <div class="card pad col-4">
            <div class="sub-title" style="margin-top:0">词汇注释</div>
            <div class="gloss-box">${it.gloss.map(([en, zh2]) => `<div class="gloss-item"><button class="chip" data-say="${esc(en)}">${icon('volume')}${esc(en)}</button><span style="color:var(--ink-2)">${esc(zh2)}</span></div>`).join('')}</div>
            <div class="sub-title">读后练习</div>
            ${quizHTML(it.questions, 'r')}
          </div>
        </div>`;
    }

    if (kind === 'listening') {
      const turns = it.lines.map((l, i) => `
        <div class="turn ${l.spk === 'B' ? 'b' : ''}" data-line="${i}">
          <div class="who">${esc(l.spk)}</div>
          <div class="bubble">
            <div class="row"><div class="en">${esc(l.en)}</div><button class="icon-btn" data-play="${i}" title="播放这一句">${icon('volume')}</button></div>
            <div class="zh" data-zh>${esc(l.zh)}</div>
          </div>
        </div>`).join('');
      return head + `
        <div class="bento">
          <div class="card pad col-8">
            <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;align-items:center">
              <button class="btn primary" id="playAll">${icon('volume')}播放对话</button>
              <div class="seg" id="speed">
                ${[['0.75', '0.75×'], ['0.95', '正常'], ['1.15', '1.15×']].map(([v, t], i) => `<button data-rate="${v}" class="${i === 1 ? 'on' : ''}">${t}</button>`).join('')}
              </div>
              <button class="btn sm ghost" id="toggleText">${icon('eye')}隐藏原文</button>
            </div>
            <div class="dialogue" id="dlg">${turns}</div>
          </div>
          <div class="card pad col-4">
            <div class="sub-title" style="margin-top:0">场景</div>
            <p style="color:var(--ink-2);font-size:14px">${esc(it.scene || '')}</p>
            <div class="sub-title">关键表达</div>
            <div class="kv">${it.keyPhrases.map(([en, zh]) => `<div class="kv-row"><span class="k">${esc(en)}</span><span class="v">${esc(zh)}</span></div>`).join('')}</div>
            <div class="sub-title">听力理解</div>
            ${quizHTML(it.questions, 'l')}
          </div>
        </div>`;
    }

    if (kind === 'speaking') {
      const model = it.model.map((m) => `
        <div class="turn ${m.en === it.model[0].en ? '' : 'b'}">
          <div class="who">${m.en === it.model[0].en ? 'A' : 'B'}</div>
          <div class="bubble"><div class="row"><div class="en">${esc(m.en)}</div><button class="icon-btn" data-say="${esc(m.en)}">${icon('volume')}</button></div><div class="zh">${esc(m.zh)}</div></div>
        </div>`).join('');
      const drills = it.drills.map((d) => `
        <div class="drill">
          <div class="pat">${esc(d.pattern)}</div>
          <div class="zh" style="font-size:13px;color:var(--ink-3)">${esc(d.zh)}</div>
          ${d.examples.map((e) => `<div class="eg" style="display:flex;gap:8px;align-items:center"><button class="icon-btn" data-say="${esc(e)}" style="width:28px;height:28px">${icon('volume')}</button><span>${esc(e)}</span></div>`).join('')}
        </div>`).join('');
      return head + `
        <div class="bento">
          <div class="card pad col-8">
            <div class="sub-title" style="margin-top:0">示范对话 · ${esc(it.scene || '')}</div>
            <div class="dialogue">${model}</div>
            <div class="sub-title">替换练习</div>
            <div style="display:grid;gap:10px">${drills}</div>
          </div>
          <div class="card pad col-4">
            <div class="sub-title" style="margin-top:0">要领</div>
            <div style="display:grid;gap:8px">${it.tips.map((t) => `<div class="check" style="cursor:default">${icon('spark')}<span>${esc(t)}</span></div>`).join('')}</div>
            <div class="sub-title">开口说</div>
            <p style="font-size:14px;color:var(--ink-2);margin-bottom:12px">${esc(it.challenge)}</p>
            <div class="mic-zone">
              <div class="mic-target">
                <div class="eyebrow">跟读这一句</div>
                <div class="mic-sentence" id="micSentence">${esc((it.model[0] && it.model[0].en) || '')}</div>
                <div class="mic-sentence-actions">
                  <button type="button" class="btn sm ghost" id="micSay">${icon('volume')}听示范</button>
                  <button type="button" class="btn sm ghost" id="micNext">换一句</button>
                </div>
              </div>
              <button type="button" class="mic-btn" id="mic" aria-label="开始或停止语音识别">${icon('mic')}</button>
              <div class="mic-hint" id="micHint">点麦克风，照着上面的句子读一遍</div>
              <div class="mic-heard" id="heard" hidden></div>
              <div class="mic-score" id="micScore" hidden></div>
            </div>
            <button class="btn primary block" style="margin-top:16px" id="doneSpeak">${icon('check')}我已练完</button>
          </div>
        </div>`;
    }

    // writing
    const saved = state.writing[it.id] || '';
    const checks = state.checks[it.id] || [];
    return head + `
      <div class="bento">
        <div class="card pad col-8">
          <div class="sub-title" style="margin-top:0">任务</div>
          <p style="font-size:16px;font-weight:600">${esc(it.task)}</p>
          <div class="sub-title">写作提纲</div>
          <div style="display:grid;gap:6px">${it.outline.map((o, i) => `<div class="kv-row" style="grid-template-columns:26px 1fr"><span class="num" style="color:var(--accent);font-weight:700">${i + 1}</span><span>${esc(o)}</span></div>`).join('')}</div>
          <div class="sub-title">可用表达</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">${it.phrases.map(([en, zh]) => `<button class="chip" data-say="${esc(en)}">${icon('volume')}<b>${esc(en)}</b><span style="color:var(--ink-3)">${esc(zh)}</span></button>`).join('')}</div>
          <div class="sub-title">你的作文</div>
          <div class="writer">
            <textarea class="field" id="essay" placeholder="在这里用英语写…">${esc(saved)}</textarea>
            <div class="bar"><span id="wc" class="num">0 词</span><span id="wcHint"></span><span style="flex:1"></span>
              <button class="btn sm ghost" id="clearEssay">清空</button>
              <button class="btn primary sm" id="saveEssay">${icon('check')}保存草稿</button>
            </div>
          </div>
          <div class="sub-title">对照范文</div>
          <button class="btn sm ghost" id="toggleSample">${icon('eye')}显示 / 隐藏范文</button>
          <div id="sampleBox" hidden style="display:grid;gap:10px;margin-top:12px">
            <div class="sample">${esc(it.sample)}</div>
            <div class="sample" style="background:transparent;border:1px solid var(--line);font-family:var(--font);font-size:14.5px">${esc(it.sampleZh)}</div>
          </div>
        </div>
        <div class="card pad col-4">
          <div class="sub-title" style="margin-top:0">自查清单</div>
          <div style="display:grid;gap:8px" id="checks">
            ${it.checklist.map((c, i) => `<label class="check"><input type="checkbox" data-ci="${i}" ${checks[i] ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}
          </div>
          <button class="btn primary block" style="margin-top:18px" id="doneWrite">${icon('check')}提交并标记完成</button>
          <p style="font-size:12.5px;color:var(--ink-3);margin-top:10px">提交后草稿会保存在本机，下次回来可以继续改。</p>
        </div>
      </div>`;
  }

  function bindLesson() {
    if (voiceStop) { const f = voiceStop; voiceStop = null; try { f(); } catch (e) { /* 忽略 */ } }
    const lessonId = (location.hash.match(/#\/lesson\/(.+)$/) || [])[1];
    if (!lessonId) return;
    const stageId = lessonId.split('-')[0];
    const kind = lessonId.split('-')[1];

    // 选择题
    const quiz = $('[data-quiz]');
    if (quiz) {
      quiz.addEventListener('click', (e) => {
        const opt = e.target.closest('.opt');
        if (!opt) return;
        const q = opt.closest('.q');
        const qi = Number(q.dataset.qi);
        const questions = (window.__lessonQuestions || []);
        const data = questions[qi];
        if (!data || q.dataset.done) return;
        q.dataset.done = '1';
        const pick = Number(opt.dataset.opt);
        const ok = pick === data.answer;
        $$('.opt', q).forEach((o) => {
          const j = Number(o.dataset.opt);
          if (j === data.answer) o.classList.add('correct');
          else if (j === pick) o.classList.add('wrong');
          o.disabled = true;
        });
        const ex = $('.explain', q);
        if (ex) { ex.hidden = false; ex.textContent = (ok ? '✓ 正确。' : '✗ 再看一下。') + data.explain; }
        scoreQuiz();
      });
    }

    // 阅读
    const tz = $('#toggleZh'), pz = $('#passageZh');
    if (tz && pz) tz.addEventListener('click', () => { pz.hidden = !pz.hidden; });
    const passage = $('#passage');
    const lessonIt = currentLesson && currentLesson.it;
    if (passage && lessonIt) {
      // 注释词在正文里高亮（支持多词短语与单复数/时态变形），点击查词条；选中任意单词也能查
      const glossMap = new Map((lessonIt.gloss || []).map(([en, zh]) => [en.toLowerCase(), zh]));
      const keys = [...glossMap.keys()].sort((a, b) => b.length - a.length);
      const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const toRe = (k) => k.split(/\s+/).map(escRe).join('\\s+') + '(?:es|s|ed|ing)?';
      const pattern = keys.length ? new RegExp('\\b(' + keys.map(toRe).join('|') + ')\\b', 'gi') : null;
      const baseOf = (m) => {
        const low = m.toLowerCase().replace(/\s+/g, ' ');
        if (glossMap.has(low)) return low;
        const stem = low.replace(/(?:es|s|ed|ing)$/, '');
        for (const k of keys) {
          if (k === low || k.replace(/\s+/g, ' ') === stem || k.startsWith(stem)) return k;
        }
        return low;
      };
      if (pattern) {
        $$('p', passage).forEach((p) => {
          p.innerHTML = esc(p.textContent).replace(pattern, (m) => {
            const key = baseOf(m);
            return `<span class="hl" data-word="${esc(key)}">${m}</span>`;
          });
        });
      }
      passage.addEventListener('click', (e) => {
        const hl = e.target.closest('.hl');
        if (hl) { openWord(hl.dataset.word, { zh: glossMap.get(hl.dataset.word) }); return; }
        const sel = window.getSelection ? String(window.getSelection()).trim() : '';
        const m = sel.match(/^[A-Za-z][A-Za-z'-]*$/);
        if (m) openWord(m[0].toLowerCase());
      });
    }
    const ra = $('#readAll');
    if (ra) ra.addEventListener('click', () => {
      const text = $$('#passage p').map((p) => p.textContent).join(' ');
      ra.classList.toggle('primary');
      if (ra.classList.contains('primary')) { tts.speak(text, { onend: () => ra.classList.remove('primary') }); } else tts.stop();
    });

    // 听力
    const playAll = $('#playAll');
    let rate = 0.95, playing = false, idx = 0;
    const lines = $$('#dlg .turn');
    const playLine = (i) => {
      if (i >= lines.length) { playing = false; playAll.classList.remove('primary'); playAll.innerHTML = icon('volume') + '播放对话'; lines.forEach((l) => l.style.opacity = ''); return; }
      const t = lines[i];
      lines.forEach((l) => { l.style.opacity = l === t ? '1' : '.45'; });
      tts.speak(t.querySelector('.en').textContent, { rate, onend: () => { if (playing) playLine(i + 1); }, onerror: () => { playing = false; } });
    };
    if (playAll) playAll.addEventListener('click', () => {
      if (playing) { playing = false; tts.stop(); playAll.classList.remove('primary'); playAll.innerHTML = icon('volume') + '播放对话'; lines.forEach((l) => { l.style.opacity = ''; }); return; }
      playing = true; idx = 0;
      playAll.classList.add('primary'); playAll.innerHTML = icon('close') + '停止';
      playLine(0);
    });
    $$('[data-play]').forEach((b) => b.addEventListener('click', () => {
      playing = false; if (playAll) { playAll.classList.remove('primary'); playAll.innerHTML = icon('volume') + '播放对话'; }
      const t = lines[Number(b.dataset.play)];
      lines.forEach((l) => { l.style.opacity = l === t ? '1' : '.45'; });
      tts.speak(t.querySelector('.en').textContent, { rate, onend: () => lines.forEach((l) => { l.style.opacity = ''; }) });
    }));
    $$('#speed button').forEach((b) => b.addEventListener('click', () => {
      rate = Number(b.dataset.rate);
      $$('#speed button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    const tt = $('#toggleText');
    if (tt) tt.addEventListener('click', () => {
      const hidden = tt.dataset.hid === '1';
      tt.dataset.hid = hidden ? '' : '1';
      tt.innerHTML = icon('eye') + (hidden ? '隐藏原文' : '显示原文');
      $$('#dlg .en').forEach((e) => { e.style.filter = hidden ? '' : 'blur(6px)'; });
      $$('#dlg [data-zh]').forEach((e) => { e.hidden = !hidden; });
    });

    // 口语 · 跟读识别（每次启动用全新的实例，onend/onerror 一定复位状态）
    const mic = $('#mic'), heard = $('#heard'), hint = $('#micHint'), scoreEl = $('#micScore');
    const micSentence = $('#micSentence');
    if (mic) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      const lines = ((lessonIt && lessonIt.model) || []).map((m) => m.en).filter(Boolean);
      let lineIdx = 0;
      let rec = null, listening = false, disposed = false;

      const sayLine = () => { if (lines[lineIdx]) tts.speak(lines[lineIdx]); };
      const paintLine = () => {
        if (micSentence) micSentence.textContent = lines[lineIdx] || '';
        if (heard) { heard.hidden = true; heard.textContent = ''; }
        if (scoreEl) { scoreEl.hidden = true; scoreEl.textContent = ''; }
        if (hint) hint.textContent = '点麦克风，照着上面的句子读一遍';
      };
      const fail = (msg) => {
        if (hint) hint.textContent = msg;
        mic.classList.remove('rec');
        mic.setAttribute('aria-pressed', 'false');
        listening = false;
      };
      const showScore = (heardText) => {
        if (!scoreEl || !lines[lineIdx]) return;
        const norm = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
        const target = norm(lines[lineIdx]);
        const pool = norm(heardText);
        let hit = 0;
        target.forEach((w) => { const k = pool.indexOf(w); if (k >= 0) { hit++; pool.splice(k, 1); } });
        const pct = target.length ? Math.round((hit / target.length) * 100) : 0;
        scoreEl.hidden = false;
        scoreEl.className = 'mic-score ' + (pct >= 80 ? 'good' : pct >= 55 ? 'mid' : 'low');
        scoreEl.textContent = pct >= 80 ? `很接近！读到了 ${pct}% 的词`
          : pct >= 55 ? `还行，读到 ${pct}% 的词，再读一遍试试`
          : `只读到 ${pct}% 的词，放慢语速再试一次`;
      };
      const cleanup = () => {
        disposed = true;
        try { if (rec) rec.abort(); } catch (e) { /* 忽略 */ }
        rec = null; listening = false;
        mic.classList.remove('rec');
      };
      voiceStop = cleanup;   // 离开页面时由 hashchange 统一停掉

      if (!SR) {
        fail('当前浏览器不支持语音识别，可以点“听示范”后大声跟读。');
        mic.addEventListener('click', () => toast('浏览器不支持语音识别'));
      } else {
        mic.addEventListener('click', () => {
          if (disposed) return;
          if (listening) { try { rec && rec.stop(); } catch (e) { /* 忽略 */ } return; }
          if (rec) { try { rec.abort(); } catch (e) { /* 忽略 */ } rec = null; }
          const r = new SR();
          rec = r;
          r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
          let gotResult = false;
          r.onstart = () => {
            if (r !== rec) return;
            listening = true;
            mic.classList.add('rec');
            mic.setAttribute('aria-pressed', 'true');
            if (hint) hint.textContent = '正在听…读完会自动停止';
          };
          r.onresult = (ev) => {
            if (r !== rec) return;
            const text = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
            if (!text) return;
            gotResult = true;
            if (heard) { heard.hidden = false; heard.textContent = '识别到：' + text; }
            showScore(text);
          };
          r.onerror = (ev) => {
            if (r !== rec) return;
            const code = ev && ev.error;
            if (code === 'not-allowed' || code === 'service-not-allowed') fail('麦克风权限被拒绝。请在浏览器地址栏允许麦克风后重试。');
            else if (code === 'audio-capture') fail('没找到可用的麦克风，请检查设备。');
            else if (code === 'no-speech') fail('没有听到声音，再点麦克风试一次。');
            else if (code === 'network') fail('语音识别需要联网，网络异常。');
            else fail('没听清，再试一次。');
          };
          r.onend = () => {
            if (r !== rec) return;
            rec = null;
            listening = false;
            mic.classList.remove('rec');
            mic.setAttribute('aria-pressed', 'false');
            if (gotResult) { if (hint) hint.textContent = '读完了，可以再点麦克风读一遍，或换一句'; }
            else if (hint && hint.textContent === '正在听…读完会自动停止') hint.textContent = '没听到，再点麦克风试一次。';
          };
          try {
            if (hint) hint.textContent = '正在启动麦克风…';
            r.start();
          } catch (e) {
            rec = null; listening = false;
            fail('麦克风启动失败，请再点一次。');
          }
        });
      }
      const sayBtn = $('#micSay');
      if (sayBtn) sayBtn.addEventListener('click', sayLine);
      const nextBtn = $('#micNext');
      if (nextBtn) nextBtn.addEventListener('click', () => {
        if (!lines.length) return;
        lineIdx = (lineIdx + 1) % lines.length;
        paintLine();
        sayLine();
      });
    }
    const ds = $('#doneSpeak');
    if (ds) ds.addEventListener('click', () => finishLesson(lessonId, null));

    // 写作
    const essay = $('#essay'), wc = $('#wc'), wcHint = $('#wcHint');
    const countWords = () => {
      const n = essay.value.trim() ? essay.value.trim().split(/\s+/).length : 0;
      if (wc) wc.textContent = n + ' 词';
      if (wcHint) wcHint.textContent = n < 40 ? '再多写一点' : n < 80 ? '可以了' : '很充分';
    };
    if (essay) { essay.addEventListener('input', () => { countWords(); state.writing[lessonId] = essay.value; save(); }); countWords(); }
    const se = $('#saveEssay');
    if (se) se.addEventListener('click', () => { state.writing[lessonId] = essay.value; save(); toast('草稿已保存'); });
    const ce = $('#clearEssay');
    if (ce) ce.addEventListener('click', () => { essay.value = ''; state.writing[lessonId] = ''; save(); countWords(); });
    const ts = $('#toggleSample'), sb = $('#sampleBox');
    if (ts && sb) ts.addEventListener('click', () => { sb.hidden = !sb.hidden; });
    $$('#checks input').forEach((cb) => cb.addEventListener('change', () => {
      state.checks[lessonId] = $$('#checks input').map((x) => x.checked);
      save();
    }));
    const dw = $('#doneWrite');
    if (dw) dw.addEventListener('click', () => finishLesson(lessonId, null));
  }

  function scoreQuiz() {
    const quiz = $('[data-quiz]');
    if (!quiz) return;
    const qs = $$('.q', quiz);
    const done = qs.filter((q) => q.dataset.done).length;
    if (done < qs.length) return;
    const right = qs.filter((q) => q.querySelectorAll('.opt.wrong').length === 0).length;
    const score = Math.round((right / qs.length) * 100);
    const lessonId = (location.hash.match(/#\/lesson\/(.+)$/) || [])[1];
    finishLesson(lessonId, score);
  }

  function finishLesson(id, score) {
    state.lessons[id] = { done: true, score, t: Date.now() };
    state.xp += score == null ? 10 : 5 + Math.round(score / 10);
    save();
    toast(score == null ? '已标记完成' : `完成 · 得分 ${score}%`);
    go('practice/' + id.split('-')[0]);
  }

  /* ================= 统计 ================= */
  route('stats', async () => {
    const all = Object.values(state.words);
    const mastered = all.filter((w) => w.s === 2).length;
    const learning = all.filter((w) => w.s === 1).length;
    const lessons = Object.keys(state.lessons).length;
    const days = Object.keys(state.logs).length;
    const ans = state.answers || { n: 0, ok: 0 };
    const acc = ans.n ? Math.round((ans.ok / ans.n) * 100) + '%' : '—';
    const due = V.reviewCount();
    const wrongN = Object.keys(state.wrong).length;

    // 热力图：最近 12 周，按列排（每列一周，周一在上）
    const cells = [];
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const todayDow = (d.getDay() + 6) % 7;           // 周一 = 0
    d.setDate(d.getDate() - todayDow - 11 * 7);      // 12 周前的那个周一
    for (let i = 0; i < 84; i++) {
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const n = state.logs[k] || 0;
      const future = d.getTime() > Date.now();
      cells.push(`<i data-l="${n === 0 ? 0 : n < 10 ? 1 : n < 25 ? 2 : n < 50 ? 3 : 4}"${future ? ' data-future="1"' : ''} title="${k} · ${n} 词"></i>`);
      d.setDate(d.getDate() + 1);
    }

    const bars = STAGE_LIST().map((s) => {
      const p = stageProgress(s.id);
      return `<div class="bar-row">
        <span><b>${s.cefr}</b> <span style="color:var(--ink-3)">${fmt(s.count)}</span></span>
        <span class="track"><i style="width:${p.pct}%;background:${stageColor(s.id)}"></i></span>
        <span class="num" style="text-align:right">${p.mastered} 词</span>
      </div>`;
    }).join('');

    const skillCount = { reading: 0, listening: 0, speaking: 0, writing: 0 };
    Object.keys(state.lessons).forEach((id) => { const k = id.split('-')[1]; const map = { r: 'reading', l: 'listening', s: 'speaking', w: 'writing' }; if (map[k]) skillCount[map[k]]++; });

    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">统计</div>
          <h1 class="page-title">学习记录</h1>
          <p class="page-sub">所有数据保存在这台设备的浏览器里，不上传任何服务器。</p>
        </div>
        <div class="spacer"></div>
        <button class="btn ghost sm" data-go="settings">${icon('gear')}设置</button>
      </div>

      <div class="bento">
        <div class="card stat col-3"><b class="num">${fmt(mastered)}</b><span>已掌握</span></div>
        <div class="card stat col-3"><b class="num">${fmt(learning)}</b><span>学习中</span></div>
        <div class="card stat col-3"><b class="num">${V.streak()}</b><span>连续天数</span></div>
        <div class="card stat col-3"><b class="num">${lessons}</b><span>完成训练</span></div>

        <div class="card pad col-8">
          <div class="sub-title" style="margin-top:0">最近 12 周</div>
          <div style="display:flex;gap:12px;align-items:flex-start">
            <div class="heat-weekdays"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div>
            <div class="heat">${cells.join('')}</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:12.5px;color:var(--ink-3)">
            <span>累计 ${days} 天学习 · 今日 ${V.todayCount()} 词</span>
            <span style="display:inline-flex;align-items:center;gap:6px">少 <span class="heat-legend">${[0, 1, 2, 3, 4].map((l) => `<i data-l="${l}"></i>`).join('')}</span> 多</span>
          </div>
        </div>
        <div class="card pad col-4">
          <div class="sub-title" style="margin-top:0">训练完成度</div>
          <div class="kv">
            ${[['阅读', skillCount.reading, 18], ['听力', skillCount.listening, 18], ['口语', skillCount.speaking, 18], ['写作', skillCount.writing, 18]].map(([n, v, t]) => `<div class="kv-row"><span class="k">${n}</span><span class="v num">${v} / ${t}</span></div>`).join('')}
            <div class="kv-row"><span class="k">听写 / 测验正确率</span><span class="v num">${acc}</span></div>
            <div class="kv-row"><span class="k">今日待复习</span><span class="v num">${due} 词</span></div>
          </div>
          <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
            <button class="btn ghost sm" data-go="mistakes">${icon('trash')}错题本${wrongN ? ' · ' + wrongN : ''}</button>
            <button class="btn ghost sm" data-go="cards/${esc(state.stage)}">${icon('cards')}去复习</button>
          </div>
        </div>

        <div class="card pad col-12">
          <div class="sub-title" style="margin-top:0">各阶段掌握进度</div>
          <div class="bar-chart">${bars}</div>
          <p style="font-size:12.5px;color:var(--ink-3);margin-top:14px">记忆节奏：认识 → 1 天后再见 → 3 天 → 逐步拉长；模糊 → 10 分钟后再见；不认识 → 本轮末尾重来。</p>
        </div>
      </div>`;
  });
  /* ================= 设置 ================= */
  const voiceEngineText = () => {
    const p = (state.pref && state.pref.voice) || 'auto';
    const rs = tts.remoteStatus ? tts.remoteStatus() : 'unknown';
    const os = tts.onlineStatus ? tts.onlineStatus() : 'idle';
    const ns = tts.neuralStatus ? tts.neuralStatus() : 'idle';
    const sys = !!(tts.systemVoice && tts.systemVoice());
    const cid = (state.pref && state.pref.cloudVoice) || '';
    const accent = /^en-GB/.test(cid) ? '英音' : '美音';
    const cv = (tts.remoteVoices ? tts.remoteVoices() : []).find((v) => v[0] === cid);
    const localText = () => {
      if (ns === 'ready') return '本地神经语音（Piper，离线）';
      if (ns === 'loading') return '本地神经语音加载中…';
      if (ns === 'failed') return (sys ? '系统语音' : '轻量备用语音（eSpeak）') + ' · 本地神经语音不可用';
      return '本地神经语音 · 首次朗读时加载';
    };
    const onlineText = () => '在线人声（' + accent + ' · 有道词典 / 百度翻译）';
    if (p === 'auto' || p === 'remote') {
      if (rs === 'ready') return '云端人声（' + (cv ? cv[1] : '标准播报音色') + '）';
      if (rs === 'checking' || (rs === 'unknown' && (p === 'remote' || location.protocol === 'http:' || location.protocol === 'https:'))) return '正在检测云端人声…';
      if (p === 'auto' && os !== 'failed') return onlineText();
      return localText() + (p === 'auto' ? ' · 在线人声不可用' : ' · 云端未连接');
    }
    if (p === 'online') return os === 'failed' ? localText() + ' · 在线人声不可用' : onlineText();
    if (p === 'neural') return localText();
    if (p === 'system') return sys ? '系统语音' : '轻量备用语音（eSpeak） · 本机没有英文系统语音';
    return '轻量备用语音（eSpeak）';
  };
  const CLOUD_FALLBACK = [['en-US-AriaNeural', '美音女声 · Aria'], ['en-US-GuyNeural', '美音男声 · Guy'], ['en-US-JennyNeural', '美音女声 · Jenny'], ['en-US-AndrewNeural', '美音男声 · Andrew'], ['en-GB-HollieNeural', '英音女声 · Hollie'], ['en-GB-OliverNeural', '英音男声 · Oliver']];
  const cloudList = () => ((tts.remoteVoices && tts.remoteVoices().length) ? tts.remoteVoices() : CLOUD_FALLBACK);
  route('settings', () => {
    const prefVoice = (state.pref && state.pref.voice) || 'auto';
    const appearance = state.theme || 'system';
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">设置</div>
          <h1 class="page-title">偏好设置</h1>
          <p class="page-sub">声音、外观和学习目标都收在这里，网页上不再堆开关；设置只保存在这台设备上。</p>
        </div>
      </div>
      <div class="bento">
        <div class="card pad col-6">
          <div class="sub-title" style="margin-top:0">声音</div>
          <div class="set-row">
            <div><b>自动发音</b><div class="set-desc">闪卡出现新词时自动朗读；小测验和听写始终自动读词。</div></div>
            <label class="switch"><input type="checkbox" id="setAutoSay" ${state.pref.autoSay ? 'checked' : ''}><span></span></label>
          </div>
          <div class="set-row">
            <div><b>反馈音效</b><div class="set-desc">给闪卡评分时播放一声轻提示。</div></div>
            <label class="switch"><input type="checkbox" id="setSfx" ${state.pref.sfx === false ? '' : 'checked'}><span></span></label>
          </div>
          <div class="set-row" style="display:block">
            <b>语音引擎</b>
            <div class="set-desc">云端人声需要部署 server.py，走微软神经网络语音，标准播音腔，最接近高考听力；纯静态托管（如 GitHub Pages）自动改用免费在线人声：单词走有道词典发音、整句走百度翻译语音，无需密钥；离线时用打包在网页里的本地神经语音（Piper）；系统语音取决于手机自带的 TTS；轻量备用偏机械。当前会用：<b id="ttsNow">${voiceEngineText()}</b></div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">
              <div class="seg" id="voiceSeg" style="flex-wrap:wrap">
                ${[['auto', '自动'], ['remote', '云端'], ['online', '在线'], ['neural', '本地'], ['system', '系统'], ['embedded', '轻量']].map(([k, t]) => `<button type="button" data-voice="${k}" class="${prefVoice === k ? 'on' : ''}">${t}</button>`).join('')}
              </div>
              <button type="button" class="btn ghost sm" id="voiceTry">${icon('volume')}试听</button>
            </div>
          </div>
          <div class="set-row" style="border-bottom:0;padding-bottom:0;display:block">
            <b>口音与音色</b>
            <div class="set-desc">这里决定朗读用美音还是英音：云端人声按所选音色合成（需部署 server.py）；在线人声会按你选的口音挑对应发音。在线人声没法细调音色。</div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">
              <select id="cloudVoice" aria-label="口音与音色" style="max-width:100%">
                ${cloudList().map((v) => `<option value="${v[0]}" ${v[0] === ((state.pref && state.pref.cloudVoice) || 'en-US-AriaNeural') ? 'selected' : ''}>${v[1]}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div class="card pad col-6">
          <div class="sub-title" style="margin-top:0">外观与目标</div>
          <div class="set-row" style="display:block">
            <b>界面主题</b>
            <div class="set-desc">深色、浅色，或者跟着手机走。</div>
            <div class="seg seg-fill" id="themeSeg" style="margin-top:12px">
              ${[['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(([k, t]) => `<button type="button" data-theme="${k}" class="${appearance === k ? 'on' : ''}">${t}</button>`).join('')}
            </div>
          </div>
          <div class="set-row" style="border-bottom:0;padding-bottom:0;display:block">
            <b>每日目标</b>
            <div class="set-desc">每天打算学多少词，首页会按这个数显示进度。</div>
            <div class="seg seg-fill" id="goalSeg" style="margin-top:12px">
              ${[10, 20, 40, 80].map((g) => `<button type="button" data-goal="${g}" class="${state.dailyGoal === g ? 'on' : ''}">${g}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="card pad col-12" data-auth-card>
          <div class="sub-title" style="margin-top:0">账号</div>
          <div class="set-row" style="border-bottom:0;padding-bottom:0">
            <div><b>${esc((window.__VERBA_USER__ && window.__VERBA_USER__.username) || '')}</b><div class="set-desc">当前登录账号。学习进度会同步到服务器，换设备登录同一账号即可继续。</div></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn ghost sm" data-auth-action="change-password">修改密码</button>
              <button type="button" class="btn ghost sm" data-auth-action="logout">退出登录</button>
            </div>
          </div>
        </div>

        <div class="card pad col-12">
          <div class="sub-title" style="margin-top:0">学习记录</div>
          <div class="set-row" style="border-bottom:0;padding-bottom:0">
            <div><b>重置全部进度</b><div class="set-desc">清空已学单词、错题、训练记录和统计数据；偏好设置会保留。</div></div>
            <button type="button" class="btn ghost sm" id="resetAll">${icon('refresh')}重置进度</button>
          </div>
          <div class="set-note">进度保存在你的账号下并同步到服务器；同一浏览器切换账号时，每人的记录互不影响。</div>
        </div>
      </div>`;
  });
  route('settings').after = () => {
    const as = $('#setAutoSay');
    if (as) as.addEventListener('change', () => { state.pref.autoSay = as.checked; save(); if (as.checked) tts.speak('Hello'); });
    const so = $('#setSfx');
    if (so) so.addEventListener('change', () => { state.pref.sfx = so.checked; save(); if (so.checked) sfx.mark(2); });
    const refreshNow = () => { const n = $('#ttsNow'); if (n) n.textContent = voiceEngineText(); };
    const cvSel = $('#cloudVoice');
    let cloudShown = '';
    const fillCloud = () => {
      if (!cvSel) return;
      const list = cloudList();
      const key = JSON.stringify(list);
      if (key === cloudShown) return;
      cloudShown = key;
      const cur = (state.pref && state.pref.cloudVoice) || 'en-US-AriaNeural';
      cvSel.innerHTML = list.map((v) => `<option value="${v[0]}" ${v[0] === cur ? 'selected' : ''}>${v[1]}</option>`).join('');
    };
    fillCloud();
    tts.onstatus = () => { if ($('#ttsNow')) { refreshNow(); fillCloud(); } };
    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    const syncCloud = (force) => {
      if (!isHttp || !tts.probeRemote) return Promise.resolve(false);
      return tts.probeRemote(force).then((ok) => {
        refreshNow(); fillCloud(); tts.warm(true);
        return ok;
      });
    };
    $$('#voiceSeg [data-voice]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.voice;
      state.pref.voice = k; save();
      $$('#voiceSeg [data-voice]').forEach((x) => x.classList.toggle('on', x === b));
      if ((k === 'auto' || k === 'online') && tts.resetOnline) tts.resetOnline();
      if (k === 'auto' || k === 'remote') { if (isHttp) syncCloud(true); else refreshNow(); }
      else if (k === 'neural') tts.warm(true);
      refreshNow();
      const names = { auto: '自动（云端 → 在线 → 本地）', remote: '云端人声', online: '在线人声（有道 / 百度）', neural: '本地神经语音（Piper）', system: '系统语音', embedded: '轻量备用语音' };
      toast('语音引擎：' + names[k]);
    }));
    if (cvSel) cvSel.addEventListener('change', () => {
      state.pref.cloudVoice = cvSel.value; save();
      const v = cloudList().find((x) => x[0] === cvSel.value);
      toast('云端音色：' + (v ? v[1] : cvSel.value));
      refreshNow();
    });
    const pv = (state.pref && state.pref.voice) || 'auto';
    if ((pv === 'auto' || pv === 'remote') && isHttp) syncCloud(false);
    const vt = $('#voiceTry');
    if (vt) vt.addEventListener('click', () => {
      refreshNow();
      tts.speak('Hello! Welcome to Verba. Let us learn English together.');
      setTimeout(refreshNow, 1500);
    });
    $$('#themeSeg [data-theme]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.theme;
      state.theme = k === 'system' ? null : k; save(); applyTheme();
      $$('#themeSeg [data-theme]').forEach((x) => x.classList.toggle('on', x === b));
      toast(k === 'system' ? '外观：跟随系统' : k === 'dark' ? '已切换到深色' : '已切换到浅色');
    }));
    $$('#goalSeg [data-goal]').forEach((b) => b.addEventListener('click', () => {
      state.dailyGoal = Number(b.dataset.goal); save();
      $$('#goalSeg [data-goal]').forEach((x) => x.classList.toggle('on', x === b));
      toast('每日目标 ' + state.dailyGoal + ' 词');
    }));
    const rs = $('#resetAll');
    if (rs) rs.addEventListener('click', () => {
      if (!confirm('确定要清空全部学习记录吗？此操作不可撤销。')) return;
      state.words = {}; state.logs = {}; state.lessons = {}; state.writing = {}; state.checks = {};
      state.wrong = {}; state.cnt = {}; state.answers = { n: 0, ok: 0 }; state.xp = 0;
      save(); toast('已重置'); V.render();
    });
  };

  /* ---------- 全局点击代理 ---------- */
  document.addEventListener('click', (e) => {
    const goEl = e.target.closest('[data-go]');
    if (goEl) { e.preventDefault(); go(goEl.dataset.go); return; }
    const say = e.target.closest('[data-say]');
    if (say && !e.target.closest('.sheet')) { tts.speak(say.dataset.say); return; }
    const mdel = e.target.closest('[data-mdel]');
    if (mdel) {
      wrongDel(mdel.dataset.mdel);
      const row = mdel.closest('.mistake-row'); if (row) row.remove();
      V.updateNav('mistakes');
      return;
    }
    const mword = e.target.closest('[data-mword]');
    if (mword) { openWord(mword.dataset.mword); return; }
    const cw = e.target.closest('#clearWrong');
    if (cw) {
      if (!confirm('清空全部错题？')) return;
      state.wrong = {}; save(); toast('错题本已清空'); V.render();
    }
  });
})();
