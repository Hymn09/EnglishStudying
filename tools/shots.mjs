// 真实浏览器截图巡检：桌面 + 手机，亮/暗，六个主要页面
import { chromium } from '/tmp/verba-test/node_modules/playwright-core/index.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.SHOT_DIR || '/tmp/shots';
fs.mkdirSync(OUT, { recursive: true });
const base = pathToFileURL(path.join(ROOT, 'index.html')).href;

const browser = await chromium.launch({
  executablePath: '/tmp/pw64/chrome-linux/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});
const errors = [];
async function shot(name, hash, { w = 1440, h = 900, dark = false, full = false, pre } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
  await page.goto(base + hash);
  await page.waitForFunction(() => window.__VERBA__ && window.__VERBA__.render, null, { timeout: 15000 });
  if (dark) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  if (pre) await pre(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full });
  await ctx.close();
  console.log('✓', name);
}

await shot('01-home', '#/home');
await shot('02-words', '#/words/b1');
await shot('03-words-field', '#/words/field:tech');
await shot('04-cards', '#/cards/a1');
await shot('05-dictation', '#/dictation/a1');
await shot('06-practice', '#/practice/b1');
await shot('07-reading', '#/lesson/b1-r1');
await shot('08-listening', '#/lesson/b1-l1');
await shot('09-speaking', '#/lesson/b1-s1');
await shot('10-writing', '#/lesson/b1-w1');
await shot('11-stats', '#/stats');
await shot('19-nav-check', '#/words/b1', { w: 1440, h: 900 });
await shot('12-home-dark', '#/home', { dark: true });
await shot('13-reading-dark', '#/lesson/c1-r1', { dark: true });
await shot('14-mobile-home', '#/home', { w: 390, h: 844 });
await shot('15-mobile-reading', '#/lesson/a1-r1', { w: 390, h: 844 });
await shot('17-mobile-practice', '#/practice/a1', { w: 390, h: 844 });
await shot('18-mobile-words', '#/words/a1', { w: 390, h: 844 });
await shot('16-word-sheet', '#/words/b1', { pre: async (p) => { await p.click('.word-row'); } });

await browser.close();
if (errors.length) { console.log('\n页面错误:'); errors.forEach((e) => console.log('  ' + e)); process.exit(1); }
console.log('\n无页面错误');
