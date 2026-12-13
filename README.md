# 讲透 · 交接包

一个中文「理解测定」Web 应用：你带着一个问题来，它把问题拆成几块，一块一块讲到你能用自己的话复述；每块用“敲一敲”测理解，收口时做费曼复述、小测和报告。

- 版本：**BUILD 0.10 · v4 · 模块化**（2026-12-13）
- 入口：`index.html`
- 零构建、零 npm 依赖：HTML + 外部 CSS/ES modules；需要 Node 18+ 来跑本地服务器、mock 和测试。

## 快速开始

```bash
node serve.js
```

打开 `http://127.0.0.1:8391/index.html`。

> 不要用 `file://` 直接双击 `index.html`；用本地 HTTP。

## 部署与分享

见 `DEPLOY.md`。两种方式：

- **静态托管**（推荐）：把 `index.html` + `styles/` + `js/` + `vendor/` 原样放上 GitHub Pages / Netlify / Vercel / 任意静态服务器即可，无构建、无后端、无埋点；建议 HTTPS。
- **单文件**：`node build-single.js` 生成 `dist/jiangtou.html`（约 450 KB，CSS / GSAP / 全部模块都内联，零外部请求），可以直接发给朋友或离线打开；`file://` 下各浏览器对 localStorage / 剪贴板 / CORS 的限制不同，稳定使用建议走静态托管。

## 两种模式

- **内置档案**：首页点 F-01～F-04，不需要接口。四篇分别是二分、抽卡保底、光的分解、单摆摆钟；实验里的输入是连续的（棱镜 0.1°、单摆 0.01 m），也可以直接在实验画面上拖拽。
- **诊断模式**：首页切到「先诊断」，先出一组跨知识点的小题，找出真正糊的点，再按漏洞生成一条路线开讲；薄弱点和已稳的点会写进开讲的问题里，避免重复讲已经会的东西。收口报告的「报告概览」会把开讲前的薄弱点与收口后的站稳 / 敲晃情况并排对比。
- **材料导入**：切到「材料导入」，把讲义、笔记或一段文章粘进来（默认截前 12KB），它先提炼脉络，再按材料结构拆块开讲，适合"手里有材料、想被讲透"的场景。
- **你讲我听**：切到「我来讲」，你先用自己的话讲一遍，AI 只找缺口和追问，给出更简单的讲法；点「把缺口拿去讲透」就进入针对缺口的课程。
- **限时小测**：收口小测可以切「限时 8 分钟」，到点自动收卷，报告里标注「（限时）」。
- **自由模式**：在「设定」里填自己的 API Key / Base URL / 模型；支持 Anthropic 官方和 OpenAI 兼容接口。自由模式里每一块只要没有内置实验，都会先按知识的媒介选形式：九种「配方」（滑杆＋条形 / A·B 对比 / 时间轴 / 分类判断 / 实时模拟 / 旋律与音阶 / 反应示意 / 图示 / 算法追踪）由客户端统一渲染——动效、主题和手机适配都稳定；声音用 WebAudio 真合成播放，化学反应用粒子混合与进度表示，物理与增长过程用 sim 逐帧积分，地图 / 生物结构 / 几何图形用带标注的 SVG 图示，算法与代码用逐行高亮 + 变量表单步，不再一律画成折线图。配方表达不了才现场生成 HTML 实验，在 sandbox iframe 里运行，并在卡片上方给出「怎么玩 / 怎么看」两句大白话，不让新手面对一个裸滑块。所有实验都走同一套「先猜 → 动手 → 解释」：猜测前控件锁住（生成实验在猜测前不加载），结论在第一次观察后才揭晓，收口报告按「你猜 / 看到（音乐为听到）/ 你的解释」三行记下，模型给的说明另标为「实验说明」。实验里的关键读数会通过沙箱消息（或配方的页内读数）回到收口报告。用过的实验形式会记在本机（`jiangtou_forms`），下次生成时作为 `recent_forms` 交给模型，让它主动换一种形式；实验没跑起来（脚本报错、帧循环停止、画布是空的）会自动重载一次，仍失败会带原因重做一次，连续失败还可以「复制原始返回」去工坊复现；设置页能看到本机实验统计（生成 / 挂载率 / 读数率 / 重载 / 重做 / 失败），可清空、无埋点。收藏的实验在档案页「我的实验作品集」里可以查看和移除。报告可以复制，也可以在收口页「下载 Markdown」。
- **断点续课**：自由模式走到一半刷新或关了标签，回首页会看到「上次没走完」那一条；点「继续这节课」接着上，已生成的实验和读数都还在，不会重新拆题、重新生成。点「不要了」或课中的「换一题」就丢弃快照。
- **导入外部课件**：档案页点「导入外部互动课件」，把 OpenMAIC 等工具导出的单文件 HTML 放进沙箱运行；先在页面上记下猜测，再看课件、写一句解释，得到「你猜 / 看到 / 你的解释」三段记录，可复制或下载 Markdown。文件只在本页读取、不上传；沙箱没有 `allow-same-origin`，外部网络请求被 CSP 拦住。
- **复习闭环**：收口时没站稳的点会自动进复习队列；首页出现「该复习了」条，点「重测」换情境再敲一轮——答稳的按 1、3、7、14 天顺延，答错的明天再来。不需要额外建号或云同步，队列就在本机。

Key 只保存在本机浏览器 `localStorage`，请求从浏览器直接发往你填的接口。不要把 Key 写进文件或发给别人。

## 无 Key 测试

```bash
node serve.js
node dev/mock-server.js
```

设定页填：OpenAI 兼容、`http://127.0.0.1:9137/v1`、任意非空 Key、模型 `mock`。然后问：

> 为什么机会成本不是会计成本？

详见 `dev/README.md`。

## XP 门厅（可选）

```bash
node serve.js 8781 xp-2026
```

打开 `http://127.0.0.1:8781/desktop.html`。XP 桌面里的“讲透”会跳到 8391 的应用，所以两个服务同时开。

## 文件

- `index.html` — 结构（HTML），链接 `styles/` 与 `js/`
- `import.html` — 实验台：导入外部单文件 HTML 课件，套三段记录
- `styles/base.css` — 组件层（按钮、课中、实验、报告、动效）
- `styles/app.css` — v4 版式与视觉层
- `js/main.js` — 入口，加载 `ui.js`
- `js/` — shared / data / prompts / api / sanitize / lab / resume / review / review-store / experiments / recipes / exp-gate / sim / music / import / import-text / exp-stats / diagnosis / diagnosis-text / material / material-text / teachback / teachback-text / lesson / dynamic / report / ui
- `tests/` — `node:test` 单元测试（sanitize 协议、收藏、断点快照、复习队列、配方、实时模拟、健康指标、桥脚本、诊断、材料、你讲我听）
- `vendor/` — GSAP / SplitText（ScrollTrigger 仅存档）
- `serve.js` — 本地静态服务器（只监听 127.0.0.1）
- `build-single.js` — 零依赖单文件构建：`node build-single.js` → `dist/jiangtou.html`
- `dist/` — 单文件构建产物（随包附带一份）
- `DEPLOY.md` — 静态托管与单文件分享说明
- `start-app.bat` / `start-xp.bat` — Windows 启动
- `xp-2026/` — 可选的 XP 门厅皮肤
- `dev/` — 无 Key mock 接口、实验工坊、判别性基准（`node dev/discrimination.js`）
- `screenshots/` — 当前版本的首页 / 方法 / 课中 / 报告 / 作品集 / 续课 / 复习 / 配方 / 实时模拟 / 算法追踪 / 导入 / 前后对比截图
- `HANDOFF.md` — **给下一个开发者/AI 的完整交接说明，先读它**
- `THIRD_PARTY.md` — GSAP 等第三方代码的许可说明；保留 vendor 文件头

## 设计

当前是 v4「安静的一页」：纸色、墨色、陶土橙，标题 Georgia + Noto Serif SC 600、正文 Noto Sans SC，细墨线分组，大留白；版心 1240px 居中，宽屏留纸边；首页是「标题 + 右列档案目录 → 提问（附例样）→ 试敲」，说明与工作原理并入方法页，方法页带右侧本页目录；动效只有一个语言——墨线画入 + 内容沉降：换屏是墨色擦除，换块走 View Transition，实验卡片、章节与收口卡片淡入沉降，全部尊重 reduced-motion。没有编号眉标、双语重复和书脊刻度，深色只留给「试敲 / 敲一敲」插页。详细 token、版式原则和 CSS 坑见 `HANDOFF.md` 第 6 节。

## 安全

- 不要读取或导出用户的 API Key。
- 模型生成的实验只在 `sandbox="allow-scripts"`（无 `allow-same-origin`）的 iframe 里运行，并带 CSP 禁网络；不要移到父页面。
- 沙箱降低风险，但不是绝对隔离；具体残余风险见 `HANDOFF.md` 第 5.4 / 7 节。

## 测试

```bash
node --test tests/sanitize.test.mjs tests/lab.test.mjs tests/resume.test.mjs tests/review.test.mjs tests/recipes.test.mjs tests/sim.test.mjs tests/domain.test.mjs tests/import.test.mjs tests/exp-stats.test.mjs tests/bridge.test.mjs tests/diagnosis.test.mjs tests/modes.test.mjs
node dev/discrimination.js
```

不依赖浏览器：解析、白名单、实验元信息、收口协议，以及收藏实验的筛选逻辑。

## 继续开发

先读 `HANDOFF.md` 第 4 节的模块地图与第 8 节检查清单；改前备份 `index.html`，改后跑测试与完整回归。
