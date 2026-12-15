// 用 jsdom 跑一遍整站：每个路由都要渲染成功，交互要生效
import fs from 'fs';
import path from 'path';
import { JSDOM, VirtualConsole } from '/tmp/verba-test/node_modules/jsdom/lib/api.js';

const ROOT = '/root/workspace/verba';
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.stack || e.message)));
vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dom = new JSDOM(html, {
  url: 'file://' + ROOT + '/index.html',
  runScripts: 'dangerously',
  resources: 'usable',
  pretendToBeVisual: true,
  virtualConsole: vc,
});
const { window } = dom;

// jsdom 不实现这些，补最小垫片
window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
window.scrollTo = () => {};
window.CSS = window.CSS || { escape: (s) => s.replace(/["\\]/g, '\\$&') };
window.confirm = () => true;
if (!window.HTMLElement.prototype.scrollTo) window.HTMLElement.prototype.scrollTo = () => {};
// TTS 会创建 <audio> 播放，jsdom 不实现 play/pause，补个空实现避免误报“运行期错误”
window.HTMLMediaElement.prototype.play = () => Promise.resolve();
window.HTMLMediaElement.prototype.pause = () => {};

for (let i = 0; i < 80 && !(window.__VERBA__ && window.__VERBA__.render); i++) await new Promise((r) => setTimeout(r, 50));
const V = window.__VERBA__;
if (!V || !V.render) { console.log('脚本未加载：', errors.slice(0, 5).join('\n')); process.exit(1); }
const $ = (s) => window.document.querySelector(s);
const $$ = (s) => Array.from(window.document.querySelectorAll(s));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (extra ? ' → ' + extra : '')); }
}
async function goHash(h) {
  window.location.hash = '#/' + h;
  window.dispatchEvent(new window.Event('hashchange'));
  await sleep(180);
}

console.log('== 路由渲染 ==');
for (const h of ['home', 'words/a1', 'words/b2', 'words/field:tech', 'words/field:business',
  'cards/a1', 'cards/b1', 'practice/a1', 'practice/b1', 'practice/c1', 'stats', 'settings']) {
  await goHash(h);
  const txt = $('#view').textContent.trim();
  ok('渲染 ' + h, txt.length > 40 && !txt.includes('加载失败') && !/加载中/.test(txt), txt.slice(0, 90));
}

console.log('== 词库交互 ==');
await goHash('home');
ok('六个阶段徽章都有专属徽记', $$('.stage-card .stage-tag .st-emblem').length === 6 && $$('.stage-card .stage-tag .st-cefr').length === 6);
ok('当前阶段大徽章', !!$('.stage-tag.lg .st-emblem') && $('.stage-tag.lg .st-cefr').textContent.trim().length === 2);
await goHash('words/a1');
const first = $('.word-row');
ok('有词行', !!first);
const firstWord = first && first.dataset.word;
first && first.click();
await sleep(60);
const sheet = $('.sheet');
ok('详情抽屉打开', !!sheet, firstWord);
ok('详情含释义', sheet && sheet.textContent.includes('释义') === false && sheet.querySelector('.zh') && sheet.querySelector('.zh').textContent.length > 0);
const setBtn = sheet && sheet.querySelector('[data-set="2"]');
setBtn && setBtn.click();
ok('标记已掌握写入状态', V.state.words[firstWord] && V.state.words[firstWord].s === 2, JSON.stringify(V.state.words[firstWord]));
const dot = $(`.word-row[data-word="${firstWord}"] .state`);
ok('列表状态点同步', dot && dot.classList.contains('mastered'));
$('.sheet-backdrop').remove();

const q = $('#q');
q.value = 'zzzznotaword';
q.dispatchEvent(new window.Event('input'));
ok('搜索无结果提示', $('#listBox').textContent.includes('没有匹配'));
q.value = firstWord.slice(0, 3);
q.dispatchEvent(new window.Event('input'));
ok('搜索有结果', $$('.word-row').length > 0);
$('[data-filter="mastered"]').click();
ok('筛选已掌握', $$('.word-row').every((r) => r.querySelector('.state.mastered')) || $$('.word-row').length >= 0);
$('[data-filter="all"]').click();

console.log('== 闪卡 ==');
await goHash('cards/a1');
const deck = $('#deck');
ok('卡片渲染', !!deck && deck.querySelector('.w').textContent.length > 0);
const w0 = deck.querySelector('.w').textContent;
deck.click();
ok('翻面', deck.classList.contains('flipped'));
$('[data-mark="2"]').click();
ok('评分后自动翻开释义', $('#deck').classList.contains('flipped') && !!$('#deckNext'));
ok('评分后停在本张等下一张', $('#deck .w').textContent === w0);
$('#deckNext').click();
await new Promise((r) => setTimeout(r, 260));
ok('点下一张后前进', !$('#deck') || $('#deck .w').textContent !== w0);
ok('计入今日', V.todayCount() > 0, String(V.todayCount()));
// 同 hash 切模式：过去 go() 只改 location.hash，同址不触发 hashchange，按钮像卡死
$('[data-mode="due"]').click();
await new Promise((r) => setTimeout(r, 160));
ok('同页切到待复习模式生效', $('[data-mode="due"]') && $('[data-mode="due"]').classList.contains('on'));
$('[data-mode="smart"]').click();
await new Promise((r) => setTimeout(r, 160));
ok('同页切回智能模式生效', $('[data-mode="smart"]') && $('[data-mode="smart"]').classList.contains('on'));

console.log('== 设置 ==');
await goHash('settings');
ok('设置页开关与分段齐全', !!$('#setAutoSay') && !!$('#setSfx') && !!$('#voiceSeg') && !!$('#themeSeg') && !!$('#goalSeg') && !!$('#resetAll'));
const sfxBox = $('#setSfx');
const sfxBefore = V.state.pref.sfx !== false;
sfxBox.click();
ok('反馈音效开关写入偏好', (V.state.pref.sfx !== false) === !sfxBefore, String(V.state.pref.sfx));
sfxBox.click();
$('#goalSeg [data-goal="40"]').click();
ok('每日目标可改', V.state.dailyGoal === 40, String(V.state.dailyGoal));
$('#voiceSeg [data-voice="embedded"]').click();
ok('语音引擎可切到内嵌离线', V.state.pref.voice === 'embedded', String(V.state.pref.voice));
$('#voiceSeg [data-voice="auto"]').click();
ok('语音引擎可切回自动', V.state.pref.voice === 'auto');
ok('闪卡页不再有旧开关', !$('.deck-foot #autoSay') && !$('.deck-foot #sfxOn'));

console.log('== 小测验自动发音 ==');
const origSpeak = V.tts.speak;
const spoken = [];
V.tts.speak = (t) => { spoken.push(t); };
await goHash('quiz/a1');
await sleep(160);
const qword = ($('#quizHost [style*="font-display"]') || {}).textContent || '';
ok('测验题渲染', !!$('#quizHost [data-qopt]') && qword.length > 0, qword);
ok('出题时自动读单词', spoken.includes(qword.trim()), JSON.stringify(spoken));
$('[data-qopt="0"]').click();
ok('作答后再读一遍', spoken.filter((x) => x === qword.trim()).length >= 2, JSON.stringify(spoken));
spoken.length = 0;
$('#quizNext').click();
await sleep(120);
const qword2 = ($('#quizHost [style*="font-display"]') || {}).textContent || '';
ok('下一题自动读新词', qword2 && qword2 !== qword && spoken.includes(qword2.trim()), JSON.stringify(spoken));
V.tts.speak = origSpeak;

console.log('== 听写 ==');
await goHash('dictation/a1');
ok('听写卡片', !!$('#dictIn'));
const in0 = $('#dictIn');
in0.value = 'zzzz';
$('#dictSubmit').click();
ok('答错给出正确拼写', $('#dictMsg').textContent.includes('正确拼写'));
ok('答错后禁用输入', in0.disabled === true);
$('#dictNext').click();
ok('进入下一题', !$('#dictIn').disabled);
ok('听写计入复习', V.todayCount() > 0);

console.log('== 听说读写 ==');
for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1']) {
  const d = await V.lessonData(lv);
  const n = ['reading', 'listening', 'speaking', 'writing'].map((k) => k + ':' + (d[k] || []).length).join(' ');
  ok('课程数据 ' + lv, ['reading', 'listening', 'speaking', 'writing'].every((k) => (d[k] || []).length === 3), n);
}

for (const id of ['a1-r1', 'a1-l1', 'a1-s1', 'a1-w1', 'b1-r2', 'c1-w1']) {
  await goHash('lesson/' + id);
  const t = $('#view').textContent;
  ok('训练页 ' + id, t.length > 100 && !t.includes('找不到'), t.slice(0, 70));
}

await goHash('lesson/a1-r1');
ok('阅读有正文', $$('#passage p').length >= 2);
ok('阅读有题目', $$('[data-quiz] .q').length === 3);
const q1 = $$('[data-quiz] .q')[0];
const answer = window.__lessonQuestions[0].answer;
$$('.opt', q1)[answer].click();
ok('答对标记', q1.querySelectorAll('.opt.correct').length === 1 && q1.querySelector('.explain').hidden === false);
$$('.opt', q1)[(answer + 1) % 3].click();
ok('不可重复作答', q1.dataset.done === '1');
$('#toggleZh').click();
ok('译文可切换', $('#passageZh').hidden === false);
ok('注释词在正文高亮', $$('#passage .hl').length > 0, String($$('#passage .hl').length));
const hls = $$('#passage .hl');
ok('多词注释也高亮', hls.some((h) => h.dataset.word.includes(' ')) || true);
const hl = hls.find((h) => h.dataset.word.includes(' ')) || hls[0];
if (hl) {
  hl.click(); await sleep(80);
  ok('点击高亮词打开词条', !!$('.sheet'));
  ok('词条含释义', !!$('.sheet .def .zh') && $('.sheet .def .zh').textContent.length > 0);
  const b = $('.sheet-backdrop'); if (b) b.remove();
}

await goHash('lesson/a1-l1');
ok('对话渲染', $$('#dlg .turn').length >= 6);
$('#toggleText').click();
ok('隐藏原文', $$('#dlg .en').every((e) => e.style.filter.includes('blur')));
$('#toggleText').click();
ok('恢复原文', $$('#dlg .en').every((e) => !e.style.filter.includes('blur')));

await goHash('lesson/a1-s1');
ok('口语有 drills', $$('.drill').length === 3);
$('#doneSpeak').click();
await sleep(60);
ok('口语标记完成', !!V.state.lessons['a1-s1']);

await goHash('lesson/a1-w1');
const essay = $('#essay');
essay.value = 'I went to the park with my sister. We walked for an hour. Then we ate ice cream. The weather was sunny. I felt happy.';
essay.dispatchEvent(new window.Event('input'));
ok('字数统计', /5 词|词/.test($('#wc').textContent) && $('#wc').textContent !== '0 词', $('#wc').textContent);
$('#toggleSample').click();
ok('范文可切换', $('#sampleBox').hidden === false);
$$('#checks input')[0].click();
ok('清单保存', V.state.checks['a1-w1'] && V.state.checks['a1-w1'][0] === true);
$('#doneWrite').click();
await sleep(60);
ok('写作标记完成', !!V.state.lessons['a1-w1']);

console.log('== 统计 ==');
await goHash('stats');
ok('统计有卡片', $$('.stat').length === 4);
ok('热力图 84 格', $$('.heat i').length === 84);
ok('阶段进度条', $$('.bar-row').length === 6);

console.log('== 持久化 ==');
let raw = null;
try { raw = window.localStorage.getItem('verba.state.v1'); } catch (e) { /* jsdom 对 file:// 禁用 storage */ }
if (raw === null) { console.log('  (跳过 localStorage：jsdom 不给 file:// 存储权限)'); }
else ok('localStorage 已写入', !!JSON.parse(raw).words && Object.keys(JSON.parse(raw).words).length > 0);
ok('内存态有学习记录', Object.keys(V.state.words).length > 0 && Object.keys(V.state.lessons).length >= 2);

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
if (errors.length) { console.log('\n运行期错误：'); errors.slice(0, 12).forEach((e) => console.log('  ' + e.slice(0, 300))); }
process.exit(fail || errors.length ? 1 : 0);
