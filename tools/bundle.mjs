// 把整个站点打成单个 HTML：数据全部内联，双击即可打开，不受浏览器「本地文件加载脚本」限制。
// 用法：node tools/bundle.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const DATA = path.join(ROOT, 'data');

let html = read('index.html');

// 1) 样式内联
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/,
  (_, href) => `<style>\n${read(href)}\n</style>`);

// 2) 三个主脚本内联
html = html.replace(/<script src="([^"]+)"><\/script>/g,
  (_, src) => `<script>\n/* ${src} */\n${read(src).replace(/<\/script/gi, '<\\/script')}\n</script>`);

// 3) 把拆分后的数据文件以 text/plain 块内联（保留原 JS 文本，避免 base64 的 33% 膨胀）
const only = process.env.ONLY; // 调试用：只内联指定数据文件
const payloads = [];
const seen = new Set();
const addData = (rel) => {
  if (seen.has(rel)) return;
  if (only && !rel.includes(only)) return;
  seen.add(rel);
  const code = fs.readFileSync(path.join(DATA, rel), 'utf8');
  payloads.push(`<script type="text/plain" data-verba-file="data/${rel}">${code.replace(/<\/script/gi, '<\\/script')}</script>`);
};
addData('index.js');
addData('lookup.js');
for (const dir of ['fields', 'lessons', 'books']) {
  for (const f of fs.readdirSync(path.join(DATA, dir)).filter((x) => x.endsWith('.js')).sort()) addData(`${dir}/${f}`);
}
for (const sub of ['cat', 'det']) {
  const base = path.join(DATA, sub);
  if (fs.existsSync(base)) {
    for (const st of fs.readdirSync(base).sort()) {
      const p = path.join(base, st);
      if (fs.statSync(p).isDirectory()) {
        for (const f of fs.readdirSync(p).filter((x) => x.endsWith('.js')).sort()) addData(`${sub}/${st}/${f}`);
      } else if (st.endsWith('.js')) addData(`${sub}/${st}`);
    }
  }
}

// 4) 数据按需解码执行：每个块只执行一次
const shim = `<script>
(function () {
  var nodes = document.querySelectorAll('script[data-verba-file]');
  var map = {};
  for (var i = 0; i < nodes.length; i++) map[nodes[i].getAttribute('data-verba-file')] = nodes[i].textContent;
  window.__VERBA_DATA__ = {
    has: function (rel) { return Object.prototype.hasOwnProperty.call(map, rel); },
    load: function (rel) {
      return new Promise(function (res, rej) {
        var code = map[rel];
        if (code == null) { rej(new Error('数据缺失：' + rel)); return; }
        try { (0, eval)(code); delete map[rel]; res(); } catch (e) { rej(e); }
      });
    }
  };
})();
</script>`;

// 5) 把数据块和 shim 插到启动脚本之前：启动时的 V.render() 必须在 window.__VERBA_DATA__ 就绪后执行，
//    否则首屏会回退去加载 data/*.js，脱离 data 目录单独打开单文件时就会报「加载失败」。
//    内嵌离线语音引擎（espeak）体积约 1.9MB，用 text/plain 挂起，由 core.js 在需要朗读时才 eval，首屏不解析。
const ttsPath = path.join(ROOT, 'assets/tts/mespeak.js');
let ttsBlock = '';
if (fs.existsSync(ttsPath)) {
  const tts = fs.readFileSync(ttsPath, 'utf8');
  if (/<\/script/i.test(tts)) throw new Error('bundle: mespeak.js 含有 </script，需要先转义');
  ttsBlock = `<script type="text/plain" id="tts-engine">${tts}</script>`;
}

// 5b) 神经语音（Piper）资源：已 gzip 的文件转 base64 用 text/plain 挂起，ort.js 原样内联；
//     core.js 在首次朗读或空闲时按需解码，不进首屏解析路径。
const PIPER_DIR = path.join(ROOT, 'assets/tts/piper');
const piperFiles = [
  ['ort-wasm-simd.wasm', 'ort-wasm-simd.wasm.gz'],
  ['phonemize.js', 'phonemize.js.gz'],
  ['phonemize.wasm', 'phonemize.wasm.gz'],
  ['phonemize.data', 'phonemize.data.gz'],
  ['voice.onnx', 'voice.onnx.gz'],
];
let piperBlocks = '';
for (const [name, file] of piperFiles) {
  const p = path.join(PIPER_DIR, file);
  if (!fs.existsSync(p)) {
    console.warn('bundle: 跳过神经语音（缺少 ' + file + '），语音会回退到系统语音/轻量备用');
    piperBlocks = '';
    break;
  }
  const b64 = fs.readFileSync(p).toString('base64');
  piperBlocks += `<script type="text/plain" id="piper-a-${name}">${b64}</script>\n`;
}
if (piperBlocks) {
  const ortPath = path.join(PIPER_DIR, 'ort.js');
  if (!fs.existsSync(ortPath)) throw new Error('bundle: 缺少 assets/tts/piper/ort.js');
  const ortSrc = fs.readFileSync(ortPath, 'utf8');
  if (/<\/script/i.test(ortSrc)) throw new Error('bundle: ort.js 含有 </script，需要先转义');
  piperBlocks += `<script type="text/plain" id="piper-ort">${ortSrc}</script>\n`;
}

const BOOT = '\n<script>\n(function () {\n  var V = window.__VERBA__;';
if (!html.includes(BOOT)) throw new Error('bundle: 找不到启动脚本，index.html 结构变了？');
// 用函数替换：内联的引擎/数据里含 `$&` 等序列，字符串替换会被当成 $ 占位符吞掉
html = html.replace(BOOT, () => `\n${payloads.join('\n')}\n${ttsBlock}\n${piperBlocks}\n${shim}\n${BOOT.slice(1)}`);

const out = path.join(ROOT, 'verba-单文件.html');
fs.writeFileSync(out, html);
console.log(`已生成 ${path.relative(ROOT, out)}：${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB，内联数据 ${payloads.length} 个文件${ttsBlock ? '，内嵌语音引擎已打包' : ''}${piperBlocks ? '，神经语音资源已打包' : ''}`);
