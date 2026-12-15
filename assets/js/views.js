/* Verba views — 首页 / 词库 / 闪卡 / 听说读写 / 统计 */
(function () {
  'use strict';
  const V = window.__VERBA__;
  const { $, $$, esc, icon, state, save, setWord, wordState, stageRows, fieldData, lessonData,
    stageMeta, fieldMeta, stageColor, pick, fmt, toast, tts, progressOf, route, go } = V;

  const STAGE_LIST = () => V.index.stages;
  const FIELD_LIST = () => V.index.fields;
  const POS_LABEL = { n: '名词', v: '动词', vt: '及物动词', vi: '不及物动词', adj: '形容词', adv: '副词', prep: '介词', conj: '连词', pron: '代词', int: '感叹词', num: '数词', art: '冠词' };

  /* ================= 首页 ================= */
  route('home', async () => {
    const rows = await stageRows(state.stage);
    const p = progressOf(rows);
    const st = stageMeta(state.stage);
    const goal = state.dailyGoal;
    const done = V.todayCount();
    const total = V.index.meta.words;
    const masteredAll = Object.values(state.words).filter((w) => w.s === 2).length;
    const lessonsDone = Object.keys(state.lessons).length;

    const stageCards = STAGE_LIST().map((s) => `
      <div class="card interactive stage-card col-4" data-go="words/${s.id}">
        <div class="top">
          <div class="stage-tag ${s.id === 'c2' ? 'c2' : ''}" style="background:${stageColor(s.id)}">${s.cefr}</div>
          <div>
            <h3>${esc(s.name)}</h3>
            <div class="en">${esc(s.en)}</div>
          </div>
        </div>
        <div class="desc">${esc(s.desc)}</div>
        <div class="progress"><i style="width:${s.id === state.stage ? p.pct : 0}%;background:${stageColor(s.id)}"></i></div>
        <div class="meta"><span class="num">${fmt(s.count)} 词</span><span>${s.id === state.stage ? '当前阶段' : '进入'}</span></div>
      </div>`).join('');

    const fieldCards = FIELD_LIST().map((f) => `
      <div class="card interactive field-card col-3" data-go="words/field:${f.id}">
        <div class="field-icon">${icon(f.icon)}</div>
        <div style="min-width:0">
          <h3>${esc(f.name)}</h3>
          <div class="meta num">${f.count} 词 · ${(f.collocations || []).length} 搭配 · ${(f.patterns || []).length} 句型</div>
          <div class="desc">${esc(f.desc)}</div>
        </div>
      </div>`).join('');

    return `
      <div class="hero">
        <div class="hero-grid">
          <div>
            <div class="eyebrow" style="color:rgba(255,255,255,.75)">Verba · 分级英语训练</div>
            <h1>把 ${fmt(total)} 个高频词，<br>变成你真能用的英语。</h1>
            <p>六个 CEFR 阶段、八大领域词包，听、说、读、写四类训练全部对齐你的当前水平。</p>
            <div class="hero-actions">
              <button class="btn primary lg" data-go="cards">${icon('cards')}开始今日复习</button>
              <button class="btn ghost lg" data-go="dictation/${state.stage}">${icon('volume')}听写</button>
              <button class="btn ghost lg" data-go="practice">${icon('target')}去训练</button>
            </div>
          </div>
          <div class="hero-stats">
            <div class="hstat"><b class="num">${V.streak()}</b><span>连续学习天数</span></div>
            <div class="hstat"><b class="num">${done}/${goal}</b><span>今日目标</span></div>
            <div class="hstat"><b class="num">${fmt(masteredAll)}</b><span>已掌握词</span></div>
            <div class="hstat"><b class="num">${lessonsDone}</b><span>完成训练</span></div>
          </div>
        </div>
      </div>

      <div class="bento">
        <div class="card pad col-8">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
            <div class="stage-tag ${st.id === 'c2' ? 'c2' : ''}" style="background:${stageColor(st.id)};width:52px;height:52px;font-size:17px">${st.cefr}</div>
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
            <span class="chip">待学 ${p.total - p.learning - p.mastered}</span>
          </div>
        </div>
        <div class="card pad col-4" style="display:grid;gap:12px;align-content:space-between">
          <div>
            <div class="eyebrow">今日目标</div>
            <div class="num" style="font-family:var(--font-display);font-size:38px;font-weight:800;line-height:1.1">${Math.min(done, goal)}<span style="font-size:18px;color:var(--ink-3)"> / ${goal} 词</span></div>
          </div>
          <div class="progress"><i style="width:${Math.min(100, Math.round((done / goal) * 100))}%"></i></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn primary sm" data-go="cards">${icon('cards')}闪卡</button>
            <button class="btn ghost sm" data-go="dictation/${st.id}">${icon('volume')}听写</button>
            <button class="btn ghost sm" data-go="words/${st.id}">${icon('book')}词表</button>
          </div>
        </div>
      </div>

      <div class="section-head"><h2>学习阶段</h2><span style="color:var(--ink-3);font-size:13px">按 CEFR 分级，点进去就是这个词表的全部词</span></div>
      <div class="bento">${stageCards}</div>

      <div class="section-head"><h2>领域高频词</h2><span style="color:var(--ink-3);font-size:13px">每个词包附搭配与句型</span><a class="more" href="#/words">全部词库 →</a></div>
      <div class="bento">${fieldCards}</div>

      <div class="section-head"><h2>听说读写</h2><a class="more" href="#/practice">全部训练 →</a></div>
      <div class="skill-grid">
        ${[['head', '听力', '对话精听，可调速、可隐藏原文'], ['mic', '口语', '跟读模仿、替换练习、开口挑战'], ['book', '阅读', '分级短文，点词即查，读完答题'], ['pen', '写作', '任务驱动，自查清单，范文对照']].map(([ic, t, d]) => `
          <div class="card interactive skill-card" data-go="practice">
            ${icon(ic)}<h3>${t}</h3><p>${d}</p>
          </div>`).join('')}
      </div>`;
  });

  /* ================= 词库 ================= */
  let listView = { src: state.stage, q: '', filter: 'all', page: 0, pageSize: 40, rows: [] };

  async function resolveSource(src) {
    if (src.startsWith('field:')) {
      const id = src.slice(6);
      const d = await fieldData(id);
      return { rows: d.words, meta: d.meta, title: d.meta.name, isField: true, back: null };
    }
    const s = stageMeta(src) || STAGE_LIST()[0];
    const rows = await stageRows(s.id);
    return { rows, meta: s, title: s.name, isField: false, back: null };
  }

  function matchRow(r, q) {
    if (!q) return true;
    const w = r[0].toLowerCase();
    if (w.startsWith(q)) return true;
    if (w.includes(q)) return true;
    return r[3] && r[3].includes(q);
  }

  function filtered() {
    const q = listView.q.trim().toLowerCase();
    return listView.rows.filter((r) => {
      if (!matchRow(r, q)) return false;
      const s = wordState(r[0]);
      if (listView.filter === 'new') return s === 0;
      if (listView.filter === 'learning') return s === 1;
      if (listView.filter === 'mastered') return s === 2;
      return true;
    });
  }

  function listHTML() {
    const rows = filtered();
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / listView.pageSize));
    listView.page = V.clamp(listView.page, 0, pages - 1);
    const slice = rows.slice(listView.page * listView.pageSize, (listView.page + 1) * listView.pageSize);
    if (!slice.length) return `<div class="empty">${icon('search')}没有匹配的词</div>`;
    const body = slice.map((r) => {
      const s = wordState(r[0]);
      const pos = (r[2] || '').split('/')[0];
      return `<div class="word-row" data-word="${esc(r[0])}">
        <span class="state ${s === 1 ? 'learning' : s === 2 ? 'mastered' : ''}"></span>
        <span><span class="w">${esc(r[0])}</span><span class="ipa">${esc(r[1] || '')}</span></span>
        <span class="zh"><span class="pos">${esc(POS_LABEL[pos] || pos || '词')}</span>${esc(r[3])}</span>
        <span class="freq">${r[10] ? 'COCA ' + r[10] : ''}</span>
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
    const src = arg || listView.src;
    if (src !== listView.src) { listView.q = ''; listView.page = 0; listView.filter = 'all'; }   // 换词表时清掉搜索和筛选，避免「没有匹配的词」误导
    listView.src = src;
    const src2 = await resolveSource(src);
    listView.rows = src2.rows;
    const p = progressOf(src2.rows);

    const stageChips = STAGE_LIST().map((s) => `<button class="chip ${src === s.id ? 'on' : ''}" data-src="${s.id}"><i class="dot" style="color:${stageColor(s.id)}"></i>${s.cefr}</button>`).join('');
    const fieldChips = FIELD_LIST().map((f) => `<button class="chip ${src === 'field:' + f.id ? 'on' : ''}" data-src="field:${f.id}">${icon(f.icon)}${esc(f.name)}</button>`).join('');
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
        <button class="btn primary" data-go="cards/${src}">${icon('cards')}用这组词练闪卡</button>
      </div>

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
    if (q) q.addEventListener('input', () => { listView.q = q.value; listView.page = 0; rerender(); });
    $$('[data-src]').forEach((b) => b.addEventListener('click', () => { listView.q = ''; listView.page = 0; listView.filter = 'all'; go('words/' + b.dataset.src); }));
    $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      listView.filter = b.dataset.filter; listView.page = 0;
      $$('[data-filter]').forEach((x) => x.classList.toggle('on', x === b));
      rerender();
    }));
    if (box) box.addEventListener('click', (e) => {
      const pg = e.target.closest('[data-page]');
      if (pg) { listView.page += Number(pg.dataset.page); rerender(); window.scrollTo({ top: 200, behavior: 'smooth' }); return; }
      const row = e.target.closest('.word-row');
      if (row) openWord(row.dataset.word);
    });
  };

  /* ---------- 单词详情 ---------- */
  async function openWord(word, hint) {
    const row = listView.rows.find((r) => r[0] === word) || (await findAnywhere(word));
    if (!row) { return openUnknown(word, hint); }
    const s = wordState(row[0]);
    const host = document.createElement('div');
    host.className = 'sheet-backdrop';
    host.innerHTML = `
      <div class="sheet" role="dialog" aria-label="${esc(row[0])}">
        <div class="sheet-head">
          <div>
            <div class="w">${esc(row[0])}</div>
            <div class="ipa">${esc(row[1] || '')}</div>
          </div>
          <div class="spacer"></div>
          <button class="icon-btn" data-act="say" title="朗读">${icon('volume')}</button>
          <button class="icon-btn" data-act="close" title="关闭">${icon('close')}</button>
        </div>

        <div class="def-list">
          <div class="def">
            <div class="pos">${esc(row[2] || '')}</div>
            <div class="zh">${esc(row[3])}</div>
            ${row[4] ? `<div class="en">${esc(row[4])}</div>` : ''}
          </div>
        </div>

        ${row[10] ? `<div class="sub-title">词频</div><div style="font-size:13.5px;color:var(--ink-2)">COCA 词频排名 <b class="num">${row[10]}</b>${row[10] < 2000 ? ' · 极高频' : row[10] < 5000 ? ' · 高频' : ''}</div>` : ''}

        ${row[5] && row[5].length ? `<div class="sub-title">短语与搭配</div><div class="kv">${row[5].map(([en, zh]) => `<div class="kv-row"><span class="k">${esc(en)}</span><span class="v">${esc(zh)}</span></div>`).join('')}</div>` : ''}

        ${row[6] && row[6].length ? `<div class="sub-title">例句</div><div style="display:grid;gap:8px">${row[6].map(([en, zh]) => `<div class="ex"><div class="en">${esc(en)}</div><div class="zh">${esc(zh)}</div><div class="act"><button class="btn sm ghost" data-say="${esc(en)}">${icon('volume')}朗读</button></div></div>`).join('')}</div>` : ''}

        ${row[9] && row[9].length ? `<div class="sub-title">真题语境</div><div style="display:grid;gap:8px">${row[9].map((en) => `<div class="ex"><div class="en">${esc(en)}</div><div class="act"><button class="btn sm ghost" data-say="${esc(en)}">${icon('volume')}朗读</button></div></div>`).join('')}</div>` : ''}

        ${row[7] && row[7].length ? `<div class="sub-title">近义词</div><div style="display:flex;flex-wrap:wrap;gap:6px">${row[7].map((w) => `<button class="chip" data-jump="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : ''}

        ${row[8] ? `<div class="sub-title">词源 / 记忆</div><div class="etym">${esc(row[8])}</div>` : ''}

        <div class="state-actions">
          <button class="btn ${s === 0 ? 'primary' : 'ghost'}" data-set="0">未学</button>
          <button class="btn ${s === 1 ? 'primary' : 'ghost'}" data-set="1">学习中</button>
          <button class="btn ${s === 2 ? 'primary' : 'ghost'}" data-set="2">已掌握</button>
        </div>
      </div>`;
    const close = () => host.remove();
    host.addEventListener('click', (e) => {
      if (e.target === host) return close();
      const act = e.target.closest('[data-act]');
      if (act) { if (act.dataset.act === 'close') close(); else tts.speak(row[0]); return; }
      const say = e.target.closest('[data-say]');
      if (say) { tts.speak(say.dataset.say); return; }
      const jump = e.target.closest('[data-jump]');
      if (jump) { close(); openWord(jump.dataset.jump); return; }
      const set = e.target.closest('[data-set]');
      if (set) {
        const v = Number(set.dataset.set);
        if (v === 0) { delete state.words[row[0]]; save(); } else setWord(row[0], v);
        $$('[data-set]', host).forEach((b) => b.classList.toggle('primary', b === set));
        $$('[data-set]', host).forEach((b) => b.classList.toggle('ghost', b !== set));
        const dot = $(`.word-row[data-word="${CSS.escape(row[0])}"] .state`);
        if (dot) dot.className = 'state ' + (v === 1 ? 'learning' : v === 2 ? 'mastered' : '');
        toast(v === 2 ? '已标记为掌握' : v === 1 ? '已加入学习中' : '已重置');
      }
    });
    document.body.appendChild(host);
  }
  V.openWord = openWord;

  /* 词库之外的词（课文里的注释词、生词）：给出发音 + 释义提示，可一键收进生词本 */
  function openUnknown(word, hint) {
    const host = document.createElement('div');
    host.className = 'sheet-backdrop';
    host.innerHTML = `
      <div class="sheet" role="dialog" aria-label="${esc(word)}">
        <div class="sheet-head">
          <div>
            <div class="w">${esc(word)}</div>
            <div class="ipa">${hint && hint.ipa ? esc(hint.ipa) : '词库中暂无此词'}</div>
          </div>
          <div class="spacer"></div>
          <button class="icon-btn" data-act="say" title="朗读">${icon('volume')}</button>
          <button class="icon-btn" data-act="close" title="关闭">${icon('close')}</button>
        </div>
        ${hint && hint.zh ? `<div class="def-list"><div class="def"><div class="pos">课文注释</div><div class="zh">${esc(hint.zh)}</div></div></div>` : ''}
        <div class="state-actions">
          <button class="btn ghost" data-set="0">未学</button>
          <button class="btn ${wordState(word) === 1 ? 'primary' : 'ghost'}" data-set="1">加入生词本</button>
        </div>
        <p style="font-size:13px;color:var(--ink-3);margin:0">收进生词本后，会出现在闪卡的「学习中」里。</p>
      </div>`;
    const close = () => host.remove();
    host.addEventListener('click', (e) => {
      if (e.target === host) return close();
      const act = e.target.closest('[data-act]');
      if (act) { if (act.dataset.act === 'close') close(); else tts.speak(word); return; }
      const set = e.target.closest('[data-set]');
      if (set) {
        const v = Number(set.dataset.set);
        if (v === 0) { delete state.words[word]; save(); } else setWord(word, v);
        $$('[data-set]', host).forEach((b) => b.classList.toggle('primary', b === set));
        $$('[data-set]', host).forEach((b) => b.classList.toggle('ghost', b !== set));
        toast(v === 1 ? '已加入生词本' : '已重置');
      }
    });
    document.body.appendChild(host);
  }

  async function findAnywhere(word) {
    for (const s of STAGE_LIST()) {
      const rows = await stageRows(s.id);
      const hit = rows.find((r) => r[0] === word);
      if (hit) return hit;
    }
    return null;
  }

  /* ================= 闪卡 ================= */
  let deck = { rows: [], i: 0, src: '', mode: 'new' };

  route('cards', async (arg) => {
    const src = arg || state.stage;
    deck.src = src;
    const r = await resolveSource(src);
    const all = r.rows;
    const mode = deck.mode;
    let pool = mode === 'learning' ? all.filter((x) => wordState(x[0]) === 1)
      : mode === 'mastered' ? all.filter((x) => wordState(x[0]) === 2)
        : mode === 'due' ? all.filter((x) => wordState(x[0]) !== 2)
          : all.filter((x) => wordState(x[0]) === 0);
    if (!pool.length) pool = all;
    deck.rows = pick(pool, Math.min(pool.length, 30));
    deck.i = 0;
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">闪卡</div>
          <h1 class="page-title">${esc(r.title)}</h1>
          <p class="page-sub">先想一想，再翻开看释义。空格翻面，← 不认识，→ 认识。</p>
        </div>
        <div class="spacer"></div>
        <div class="seg" id="deckMode">
          ${[['new', '未学'], ['due', '待复习'], ['learning', '学习中'], ['mastered', '已掌握']].map(([k, t]) => `<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${t}</button>`).join('')}
        </div>
      </div>
      <div class="deck-wrap">
        <div id="deckHost" style="width:100%;display:grid;place-items:center"></div>
      </div>`;
  });

  route('cards').after = () => {
    $$('[data-mode]').forEach((b) => b.addEventListener('click', () => { deck.mode = b.dataset.mode; go('cards/' + deck.src); }));
    drawCard();
    document.onkeydown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === ' ') { e.preventDefault(); flip(); }
      else if (e.key === 'ArrowRight') mark(2);
      else if (e.key === 'ArrowLeft') mark(1);
      else if (e.key === 'Enter') mark(2);
    };
  };

  function drawCard() {
    const host = $('#deckHost');
    if (!host) return;
    if (!deck.rows.length) { host.innerHTML = `<div class="empty">${icon('check')}这组词已经全部过完</div>`; return; }
    if (deck.i >= deck.rows.length) {
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px;max-width:520px">
        ${icon('spark')}<h2 style="margin:8px 0">这一轮完成了</h2>
        <p style="color:var(--ink-2)">共 ${deck.rows.length} 词，今天累计 ${V.todayCount()} 词。</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px">
          <button class="btn primary" id="again">再来一轮</button>
          <button class="btn ghost" data-go="home">回到首页</button>
        </div></div>`;
      const ag = $('#again');
      if (ag) ag.addEventListener('click', () => go('cards/' + deck.src));
      return;
    }
    const r = deck.rows[deck.i];
    const ex = r[6] && r[6][0];
    host.innerHTML = `
      <div class="deck" id="deck">
        <div class="front">
          <span class="chip pos-chip">${esc(r[2] || '')}</span>
          <div class="w">${esc(r[0])}</div>
          <div class="ipa">${esc(r[1] || '')}</div>
          <div style="display:grid;place-items:center;margin-top:6px"><button class="btn sm ghost" data-say="${esc(r[0])}">${icon('volume')}听发音</button></div>
          <div class="hint">点击卡片或按空格翻面 · ${deck.i + 1} / ${deck.rows.length}</div>
        </div>
        <div class="back">
          <div class="zh">${esc(r[3])}</div>
          ${r[4] ? `<div class="en">${esc(r[4])}</div>` : ''}
          ${ex ? `<div class="ex"><div class="en">${esc(ex[0])}</div><div class="zh">${esc(ex[1] || '')}</div></div>` : ''}
          ${r[5] && r[5].length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:4px">${r[5].slice(0, 4).map(([en, zh]) => `<span class="chip"><b>${esc(en)}</b><span style="color:var(--ink-3)">${esc(zh)}</span></span>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="deck-actions">
        <button class="btn ghost" data-mark="1">${icon('close')}不认识 <span class="kbd">←</span></button>
        <button class="btn ghost" data-mark="0">重置</button>
        <button class="btn primary" data-mark="2">${icon('check')}认识 <span class="kbd">→</span></button>
      </div>
      <div style="text-align:center;margin-top:14px"><button class="btn sm ghost" id="detail">${icon('eye')}看完整词条</button></div>`;

    const d = $('#deck');
    d.addEventListener('click', (e) => { if (e.target.closest('[data-say]')) return; flip(); });
    $$('[data-say]', host).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); tts.speak(b.dataset.say); }));
    $$('[data-mark]', host).forEach((b) => b.addEventListener('click', () => mark(Number(b.dataset.mark))));
    const dt = $('#detail');
    if (dt) dt.addEventListener('click', () => { listView.rows = deck.rows; openWord(r[0]); });
  }
  function flip() { const d = $('#deck'); if (d) d.classList.toggle('flipped'); }
  function mark(v) {
    const r = deck.rows[deck.i];
    if (!r) return;
    if (v === 0) { delete state.words[r[0]]; save(); } else setWord(r[0], v);
    deck.i++;
    drawCard();
  }

  /* ================= 听写 ================= */
  let dict = { rows: [], i: 0, src: '', right: 0 };

  route('dictation', async (arg) => {
    const src = arg || state.stage;
    dict.src = src;
    const r = await resolveSource(src);
    const pool = r.rows.filter((x) => wordState(x[0]) !== 2);
    dict.rows = pick(pool.length ? pool : r.rows, Math.min(20, (pool.length || r.rows.length)));
    dict.i = 0; dict.right = 0;
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">听写</div>
          <h1 class="page-title">${esc(r.title)}</h1>
          <p class="page-sub">听发音拼出单词，可以看释义提示。回车提交，答错会给出正确拼写。</p>
        </div>
        <div class="spacer"></div>
        <button class="btn ghost" data-go="cards/${src}">${icon('cards')}改用闪卡</button>
      </div>
      <div class="deck-wrap"><div id="dictHost" style="width:min(520px,100%)"></div></div>`;
  });
  route('dictation').after = () => {
    drawDict();
    document.onkeydown = (e) => {
      const inp = $('#dictIn');
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); $('#dictSubmit') ? $('#dictSubmit').click() : $('#dictNext').click(); }
      if (e.key === 'Tab') { e.preventDefault(); tts.speak(dict.rows[dict.i][0]); }
    };
  };

  function drawDict() {
    const host = $('#dictHost');
    if (!host) return;
    if (dict.i >= dict.rows.length) {
      const pct = Math.round((dict.right / dict.rows.length) * 100);
      host.innerHTML = `<div class="card pad" style="text-align:center;padding:40px">
        ${icon('spark')}<h2 style="margin:8px 0">听写完成</h2>
        <p style="color:var(--ink-2)">${dict.rows.length} 词里拼对 ${dict.right} 个，正确率 ${pct}%</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:18px">
          <button class="btn primary" id="dictAgain">再来一轮</button>
          <button class="btn ghost" data-go="practice/${dict.src}">去训练</button>
        </div></div>`;
      const ag = $('#dictAgain');
      if (ag) ag.addEventListener('click', () => go('dictation/' + dict.src));
      return;
    }
    const r = dict.rows[dict.i];
    host.innerHTML = `
      <div class="card pad" style="display:grid;gap:14px;padding:30px">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="btn primary" id="dictSay">${icon('volume')}播放</button>
          <span class="chip">${esc(r[2] || '')}</span>
          <span style="flex:1"></span>
          <span class="num" style="color:var(--ink-3);font-size:13px">${dict.i + 1} / ${dict.rows.length}</span>
        </div>
        <div style="font-size:15px;color:var(--ink-2)">${esc(r[3])}</div>
        <input class="field" id="dictIn" placeholder="拼出这个单词…" autocomplete="off" autocapitalize="off" spellcheck="false" style="font-size:20px;text-align:center;letter-spacing:.04em">
        <div id="dictMsg" style="min-height:22px;font-size:14px"></div>
        <div style="display:flex;gap:10px">
          <button class="btn ghost" id="dictSkip">不会，看答案</button>
          <span style="flex:1"></span>
          <button class="btn primary" id="dictSubmit">提交</button>
          <button class="btn primary" id="dictNext" hidden>下一个</button>
        </div>
      </div>`;
    const inp = $('#dictIn');
    inp.focus();
    tts.speak(r[0]);
    $('#dictSay').addEventListener('click', () => tts.speak(r[0]));
    const lock = (ok) => {
      const msg = $('#dictMsg');
      msg.innerHTML = ok
        ? `<span style="color:var(--good)">✓ 正确</span>`
        : `<span style="color:var(--bad)">✗ 正确拼写：<b>${esc(r[0])}</b></span>`;
      inp.disabled = true;
      $('#dictSubmit').hidden = true;
      $('#dictNext').hidden = false;
      $('#dictNext').focus();
      if (ok) dict.right++;
      setWord(r[0], ok ? 2 : 1);
    };
    $('#dictSubmit').addEventListener('click', () => lock(inp.value.trim().toLowerCase() === r[0].toLowerCase()));
    $('#dictSkip').addEventListener('click', () => { inp.value = ''; lock(false); });
    $('#dictNext').addEventListener('click', () => { dict.i++; drawDict(); });
  }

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
              <button class="mic-btn" id="mic">${icon('mic')}</button>
              <div style="font-size:13px;color:var(--ink-3)" id="micHint">点击麦克风开口说，浏览器会识别你说的英文</div>
              <div id="heard" style="font-size:14px;text-align:center;color:var(--ink-2)"></div>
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
    const lessonId = (location.hash.match(/#\/lesson\/(.+)$/) || [])[1];
    if (!lessonId) return;
    const stageId = lessonId.split('-')[0];
    const kind = lessonId.split('-')[1];

    $$('[data-say]').forEach((b) => b.addEventListener('click', () => tts.speak(b.dataset.say)));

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

    // 口语
    const mic = $('#mic'), heard = $('#heard'), hint = $('#micHint');
    if (mic) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      let rec = null, on = false;
      mic.addEventListener('click', () => {
        if (!SR) { hint.textContent = '当前浏览器不支持语音识别，请大声跟读后自行判断。'; toast('浏览器不支持语音识别'); return; }
        if (on) { rec && rec.stop(); return; }
        rec = new SR();
        rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
        rec.onstart = () => { on = true; mic.classList.add('rec'); hint.textContent = '正在听…说完点一下停止'; };
        rec.onresult = (ev) => { heard.textContent = '识别到：' + ev.results[0][0].transcript; };
        rec.onerror = () => { hint.textContent = '没听清，再试一次。'; };
        rec.onend = () => { on = false; mic.classList.remove('rec'); };
        rec.start();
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

    const bars = [];
    for (const s of STAGE_LIST()) {
      const rows = await stageRows(s.id);
      const p = progressOf(rows);
      bars.push(`<div class="bar-row">
        <span><b>${s.cefr}</b> <span style="color:var(--ink-3)">${fmt(s.count)}</span></span>
        <span class="track"><i style="width:${p.pct}%;background:${stageColor(s.id)}"></i></span>
        <span class="num" style="text-align:right">${p.mastered} 词</span>
      </div>`);
    }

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
        <button class="btn ghost sm" id="resetAll">${icon('refresh')}重置进度</button>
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
          </div>
          <div style="margin-top:16px">
            <div class="sub-title">每日目标</div>
            <div class="seg" id="goalSeg">
              ${[10, 20, 40, 80].map((g) => `<button data-goal="${g}" class="${state.dailyGoal === g ? 'on' : ''}">${g}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="card pad col-12">
          <div class="sub-title" style="margin-top:0">各阶段掌握进度</div>
          <div class="bar-chart">${bars.join('')}</div>
        </div>
      </div>`;
  });
  route('stats').after = () => {
    $$('[data-goal]').forEach((b) => b.addEventListener('click', () => { state.dailyGoal = Number(b.dataset.goal); save(); V.render(); }));
    const rs = $('#resetAll');
    if (rs) rs.addEventListener('click', () => {
      if (!confirm('确定要清空全部学习记录吗？此操作不可撤销。')) return;
      state.words = {}; state.logs = {}; state.lessons = {}; state.writing = {}; state.checks = {}; state.xp = 0;
      save(); toast('已重置'); V.render();
    });
  };

  /* ---------- 全局点击代理 ---------- */
  document.addEventListener('click', (e) => {
    const goEl = e.target.closest('[data-go]');
    if (goEl) { e.preventDefault(); go(goEl.dataset.go); }
  });
})();
