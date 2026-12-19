# Verba · 分级英语训练

纯静态网站，双击 `index.html` 即可在浏览器里打开（不需要联网、不需要服务器、不上传任何数据）。`verba-单文件.html` 是同样内容的单文件打包版。

## 打开方式
- 手机：用浏览器打开 `index.html`；或把整个文件夹放到任意静态服务器上访问。
- 电脑：双击 `verba-单文件.html`（完整体验，含神经语音）；`index.html` 也可双击，但浏览器限制 file:// 下读取二进制资源，神经语音会回退到系统语音或轻量备用。

## 线上部署（启用云端人声）
把整个文件夹放到服务器，用自带的 `server.py` 启动即可（静态站点 + 云端语音代理，一个进程）：
```bash
pip install -r requirements.txt
python3 server.py --host 0.0.0.0 --port 8080
```
- 打开 `http://服务器IP:8080/`：设置 → 语音引擎保持「自动」即可。页面检测到 `api/tts/ping` 可用就用云端人声，否则自动回退本地 Piper 神经语音；也可手动锁定「云端」或「本地神经」。
- 云端语音为微软 Edge 神经网络语音（`edge-tts`，免 API Key、免注册），6 个音色可选：美音 Aria / Guy / Jenny / Andrew，英音 Hollie / Oliver。
- 接口：`GET /api/tts/ping` 返回 `{ok, engine, voices}`；`POST /api/tts`（JSON `{text, voice, rate}`）或 `GET /api/tts?text=&voice=&rate=` 返回 `audio/mpeg`。文本上限 3000 字，语速 -40..40（百分数），同一文本 + 音色结果缓存在内存与 `.tts-cache/`，二次播放即时。
- 可选 Docker：`docker build -t verba . && docker run -p 8080:8080 verba`。
- 放在 Nginx / Caddy 后面时把 `/api/` 反代到本服务，并放宽代理读超时（首次合成约 1–3 秒）。
- 只用纯静态托管（GitHub Pages / OSS / Nginx 静态）也能运行：没有云端人声时，自动改用免费在线人声（有道词典 + 百度翻译），断网或接口不可用时再回退到打包的本地神经语音。
- `server.py` 自身不对外暴露（`/server.py`、点文件、缓存目录都返回 404），且默认每 IP 每分钟 90 次合成限流。

## GitHub Pages 部署（免费、无需服务器）
本站是纯静态页面，可直接托管在 GitHub Pages：
1. 新建 GitHub 仓库，把本项目（`index.html`、`assets/`、`data/`、`.github/`、`.nojekyll` 等）推上去；
2. 仓库 Settings → Pages → Build and deployment，Source 选 **GitHub Actions**；
3. 推送到 `main` 分支后 `.github/workflows/pages.yml` 会自动把 `index.html` + `assets/` + `data/` 发布成 `_site`，在 Actions 里能看到部署地址：`https://<用户名>.github.io/<仓库名>/`（默认分支若是 `master`，把工作流里的 `branches: [main]` 改掉）。
- 页面全部使用相对路径，子路径部署可直接工作，无需改任何配置。
- 语音：没有 `server.py`，语音引擎保持「自动」时先探测云端（404 即关闭），随后自动用**免费在线人声**——单词 / 短词组走有道词典发音（自然、秒开），整句走百度翻译语音（自动按句子切成 ≤180 字符分段播放）。在线接口被拦截或断网时，自动回退到页面里打包的 Piper 本地神经语音（约 17MB，首次朗读时加载）→ 系统语音 → 轻量引擎。也可在「设置 → 语音引擎」手动锁定（自动 / 云端 / 在线 / 本地 / 系统 / 轻量），「口音与音色」选英音会用英音发音。
- 在线人声用的是有道 / 百度的公开免费发音接口（请求不带 Referer，index.html 里有 `<meta name="referrer" content="no-referrer">`），不需要密钥；属于第三方服务，量大时可能限流，想更稳就用上面「线上部署」自建 `server.py`。
- 工作流只发布 `index.html`、`assets/`、`data/`，`server.py`、`verba.zip`、`verba-单文件.html`、`tools/` 不必上传（上传也不影响运行）。

## 内容
- 六个 CEFR 阶段词表：A1 811 / A2 1411 / B1 1886 / B2 3942 / C1 7641 / C2 5928，共 21619 词。
- 高中词书：人教版（2019）必修英语（必修一 / 二 / 三）与选择性必修英语（选择性必修一 / 二 / 三 / 四）七册，共 2521 词，按单元整理，可直接选书学词、刷闪卡、听写和测验。
- 八个领域词包：商务金融、科技互联网、医学健康、法律合规、学术科研、旅行交通、媒体传播、环境能源，各 118–130 词，附高频搭配与实用句型。
- 每个词条：音标、词性、中英释义、短语搭配、例句、真题语境、近义词、词源、COCA 词频排名。
- 听说读写：6 个阶段 × 4 类技能 × 3 篇 = 72 篇分级训练材料，全部中英对照。

## 功能
- 首页：今日目标、连续打卡、到期复习入口、六个阶段进度和卡组。
- 词库：可按阶段 / 领域 / 高中词书切换，选书后按单元筛选；搜索、按学习状态筛选、分页、点词看详情（轻量释义秒开，详解随后补全）、标记未学/学习中/已掌握。
- 闪卡：来源可在下拉框里切换阶段 / 领域 / 七册高中词书；智能 / 待复习 / 新词 / 错题 四种取词模式；正面回想，点卡片或按空格翻开释义（背面可上下滑动）；也可直接点 不认识 / 模糊 / 认识 评分，评分后自动翻开释义并记下结果，点「下一张」/ 点卡片 / 空格继续（键盘 ← ↓ → 评分，U 撤销上一张）；每次评分带 Web Audio 合成的反馈音（认识上行五度、模糊单音、不认识下行小三度，可在「设置」里关闭）；答完可看本轮小结。
- 听写：听发音拼单词，可看首字母提示，答错给出正确拼写并自动收入错题本，答对移出。
- 测验：每轮 10 题四选一，键盘 1–4 / A–D 作答，Enter 下一题，错题自动记录。
- 错题本：听写与测验里的错题汇总，按错次排序，可点开读词条、移除或一键去闪卡专项复习。
- 阅读：注释词在正文高亮，点词即查，可切换译文、朗读全文，读完答题。
- 听力：整段或单句播放，三档语速，可隐藏原文。
- 口语：示范对话、替换练习、跟读卡（选句 / 听示范 / 换一句）；点麦克风识别跟读，读到多少词给出匹配度评分，权限被拒、没听清、网络异常都有提示，可随时再点重来（需浏览器支持）。
- 写作：提纲、可用表达、实时字数、草稿自动保存、自查清单、范文对照。
- 统计：连续天数、12 周热力图、各阶段进度、各技能完成数。
- 设置：自动发音、反馈音效、语音引擎（自动 / 云端 / 在线人声 / 本地神经 / 系统 / 轻量备用）、口音与音色（6 个美音 / 英音人声）、主题（跟随系统 / 浅色 / 深色）、每日目标、重置进度，集中在侧栏 / 底部导航的「设置」页。
- 外观：浅色 / 深色主题，桌面与手机自适应，触屏无悬停抖动。

## 性能设计
- 词表按「轻量目录 + 100 词一包详解 + 全词索引」拆片：词库只取目录，查词 / 闪卡 / 听写 / 测验按需取一包，不再加载整阶段几百 KB 的脚本。
- 首页不加载任何词表数据；各阶段、各技能进度来自本机状态快照，打开即出，后台再校准一次。
- 语音优先级（自动档）：线上部署 `server.py` 时用云端微软神经网络语音（标准播音腔，接近高考听力，最先尝试）；没有云端服务（GitHub Pages 等静态托管）时用免费在线人声——单词 / ≤3 词短语走有道词典发音，整句走百度翻译语音（按句切块、顺序播放，都是 `<audio>` 直放，不走 CORS 也不需要密钥）；在线不可用或离线时用打包在页面里的 Piper 神经语音（约 16.9MB gzip，不再在自动档预加载，首次朗读失败回退时才按需解码，单文件版同样内联）；再不可用回退系统语音；最后用约 1.9MB 的 eSpeak 轻量引擎兜底。
- 神经语音资源在 `assets/tts/piper/`：`ort-wasm-simd.wasm.gz`（onnxruntime-web 1.18 运行时）、`phonemize.js/.wasm/.data.gz`（Piper 自带 piper_phonemize，espeak-ng 词典裁剪到英文，18MB→0.9MB）、`voice.onnx.gz`（en_US-lessac-medium int8，18.6MB）、`ort.js`、`voice.onnx.json`。单文件构建时转 base64 内联为 `#piper-a-<文件名>` 块，由 core.js 按需解码；多文件版直接 fetch 同名 `.gz`。
- 路由切换带 0.28 秒轻微淡入上浮过渡（只作用于整页切换，页内筛选 / 搜索不重放动画），不阻塞等待；数据加载与渲染有 140ms 延迟加载条和竞态保护。
- 去除高开销 backdrop-filter / 大范围模糊，触屏悬停不再触发位移变换；页面切换动画只用 transform + opacity。
- 统计、闪卡翻面、段落等关键交互在 4× CPU 降速下实测均低于 100ms（统计约 230ms）。

## 开发命令
- `node tools/split-data.mjs`：从原始阶段数据重建 `data/cat`、`data/det`、`data/lookup.js`。
- `node tools/build-books.mjs`：从 `tools/pep-vocab.json` 生成 `data/books/*.js` 七册高中词书。
- `node tools/check-data.mjs`：数据完整性校验。
- `node tools/smoke.mjs`：jsdom 全站冒烟测试（72 项）。
- `node tools/bundle.mjs`：生成单文件版 `verba-单文件.html`（约 36MB，含神经语音资源）。

## 说明
- 朗读（自动档）优先云端 → 在线人声（有道 / 百度公开接口）→ 打包在网页里的 Piper 本地神经语音（en_US-lessac-medium int8，22050Hz，模型与音素引擎均为本地推理，不联网）；浏览器不支持 WebAssembly / DecompressionStream 或加载失败时自动回退系统语音（Web Speech API），再不行用 meSpeak / eSpeak 轻量引擎（音色偏机械，GPL-3.0，`assets/tts/mespeak.js`）。系统语音与轻量引擎可在设置页手动选择。口语识别仍用浏览器的语音识别；在部分浏览器上可能不可用，此时对应按钮会提示。
- 许可证：Piper 模型（rhasspy/piper-voices，MIT）、piper_phonemize / espeak-ng（GPL-3.0）、onnxruntime-web（MIT）；这些组件以独立文件形式随站点分发，未修改其源码（仅裁剪了 espeak-ng 数据文件）。
- 纯静态部署时学习记录保存在本机浏览器的 localStorage 里；用 `server.py` 部署并登录后，进度会同步到服务器账号（见下）。

## 账号系统（多用户注册登录）

用 `server.py` 部署时自动启用账号系统；纯静态托管（GitHub Pages / 本地文件）没有后端，保持无账号模式。

- 每位用户用自己的用户名（3–32 位，中英文、数字、`_ . -`）和密码（至少 8 位）注册登录，学习进度按账号保存在服务器 SQLite 数据库，换设备登录同一账号即可继续；同一浏览器切换账号时进度互不串扰。旧版本无账号的本地进度会被第一个登录的账号认领。
- 密码只以 PBKDF2-HMAC-SHA256 加盐哈希存储，会话 Cookie 为 HttpOnly，数据库里不保存明文密码；登录/注册有频率限制。设置页或侧栏可修改密码（改密后其他设备登录失效）和退出登录。
- 数据库默认在 `./.verba.db`，可用环境变量 `VERBA_DB` 指定路径。**部署时务必把数据库放在持久卷上**（Docker 镜像已设 `VERBA_DB=/data/verba.db` 并声明 `/data` 卷，运行时挂载即可），否则重建容器/实例会丢失全部账号与进度。
- 开放注册默认开启。自己和家人朋友建好账号后，建议设置 `VERBA_ALLOW_REGISTER=0` 关闭注册，避免陌生人注册占用资源。
- 对外提供服务时请放在 HTTPS 反向代理（Nginx / Caddy 等）后面，并设置 `VERBA_COOKIE_SECURE=1`；不要把明文 HTTP 的登录页直接暴露到公网。
- 接口：`POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`POST /api/auth/change-password`、`GET/PUT /api/state`（当前用户学习进度），未登录访问页面会跳转 `/login`，API 返回 401。`GET /healthz` 可作健康检查。
- 测试：`.venv/bin/python -m unittest discover -s tests -v`。

### 免费云部署（Render + Neon，0 元）

适合个人使用：Render 免费 Web 服务 + Neon 免费 Postgres，账号与进度不随服务休眠丢失。

1. 在 [Neon](https://neon.tech) 用 GitHub 登录，建一个免费项目，复制 **pooled** 连接串（形如 `postgresql://…-pooler.…/…?sslmode=require`）。Neon 免费档 1 GB 存储、不用绑卡，闲置自动休眠、查询时自动唤醒。
2. 把本仓库推到 GitHub，在 [Render](https://render.com) 用 GitHub 登录，选择 New → Blueprint，选中仓库，Render 会读取根目录的 `render.yaml`；部署时把上一步的连接串填到 `DATABASE_URL`。
3. 部署完成后打开 Render 给的 `https://verba-xxxx.onrender.com` 地址，注册自己的账号。
4. 注册好后回到 Render 控制台，把环境变量 `VERBA_ALLOW_REGISTER` 改成 `0` 并重新部署，关闭开放注册。
5. 注意：Render 免费服务闲置约 15 分钟会休眠，下次打开需等约 1 分钟唤醒；语音缓存也会随休眠清空，首次朗读稍慢。免费档政策可能变化，重要进度建议定期在设置页导出/备份数据库。
