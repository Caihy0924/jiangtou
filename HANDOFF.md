# 讲透 · 项目交接说明（HANDOFF）

版本：**BUILD 0.10 · v4 · 模块化**（2026-12-13）
入口：`index.html`（零构建 ES modules）
本地地址：`http://127.0.0.1:8391/index.html`

这是一份给“下一个接手的 AI 或开发者”的说明。先读这一份，再读 `README.md` 和 `dev/README.md`。

---

## 0. 先读这里

- **不要从头重写。** 这个版本已经能跑，内置课、自由模式、模型生成实验、沙箱、报告都已验证。先跑起来、按第 8 节过一遍，再做增量。
- **不要再合并回单文件。** 结构现在是零构建的多文件：`index.html` + `styles/` + `js/`（原生 ES modules）。新增功能放对应模块，不要往 `index.html` 里塞脚本。
- **不要退回卡片风，也不要退回 v3。** 当前视觉是 v4「安静的一页」：首页只留「提问 → 内置档案 → 试敲」，说明与工作原理在方法页；没有编号眉标、双语重复、书脊刻度。设计 token 和原则见第 6 节。
- **不要动安全红线。** 用户的 API Key 只在浏览器 `localStorage`；模型生成的 HTML 只在 sandbox iframe 里跑。详见第 7 节。
- **改前备份要改的文件**，改后跑 `node --test tests/sanitize.test.mjs tests/lab.test.mjs tests/resume.test.mjs tests/review.test.mjs tests/recipes.test.mjs tests/exp-stats.test.mjs tests/bridge.test.mjs tests/diagnosis.test.mjs tests/modes.test.mjs` 和第 8 节检查清单。
- **没有 Key 也能测。** `dev/mock-server.js` 会让自由模式跑完整条链路。

---

## 1. 文件清单

```
index.html                 结构（HTML），链接 styles/ 与 js/main.js
styles/
  base.css                 组件层（变量、按钮、课中、实验、报告、动效）
  app.css                  v4 版式与视觉层
js/
  main.js                  入口：import './ui.js'
  ui.js                    设定、路由、事件绑定、开机/光标/声呐/GSAP 动效
  shared.js                状态、屏幕切换、配置、档案、题目标记、敲一敲小件、goPage
  constants.js             纯常量（LIMITS），可被 Node 直接 import
  data.js                  四篇内置课数据 LESSONS
  prompts.js               六个系统提示词
  api.js                   callModel / callModelJSON / coachSystem / quizSystem
  sanitize.js              解析、白名单、实验协议（纯函数，可单测）
  lab.js                   收藏实验的存取与筛选（selectLabExamples 纯函数）
  experiments.js           受控实验 + 模型生成实验渲染
  recipes.js               配方渲染：滑杆＋条形 / A-B 对比 / 时间轴 / 分类判断 / 实时模拟 / 旋律与音阶 / 反应示意 / 图示 / 算法追踪（页内）
  exp-gate.js              实验前置承诺：统一的「先猜」闸门（配方 / sim / 生成实验共用）
  sim.js                   实时模拟引擎：白名单表达式解析 + 定步长积分（纯逻辑，可单测）
  music.js                 音名 / MIDI / 频率 / 拍数的纯函数（可单测）
  import-text.js           外部课件导入：标题 / 读数清洗 / 记录文本的纯函数（可单测）
  exp-stats.js             生成实验的本地健康指标（纯函数可单测）
  lesson.js                剧本模式流程
  dynamic.js               自由模式流程（含生成实验、追问与断点续课入口）
  diagnosis.js             诊断模式：出题、作答、按漏洞开讲
  diagnosis-text.js        诊断结果 → 自由模式问题的纯函数（可单测）
  material.js              材料导入：把粘贴的文本交给自由模式
  material-text.js         材料导入问题的纯函数（截断 / 组句）
  teachback.js             你讲我听：用户先讲、AI 找缺口与追问
  teachback-text.js        费曼结果清洗与缺口问题的纯函数（可单测）
  resume.js                断点续课快照的存取与校验（纯函数可单测）
  review-store.js          复习队列的存取与间隔调度（纯函数可单测）
  review.js                复习界面：出题、作答、结果
  report.js                报告、费曼、小测、判卷
tests/
  sanitize.test.mjs        node:test 纯函数测试
  lab.test.mjs             收藏筛选与移除测试
  resume.test.mjs          node:test 断点快照测试
  review.test.mjs          node:test 复习队列测试
  recipes.test.mjs         配方清洗与解析测试
  sim.test.mjs             实时模拟：表达式解析、清洗与积分测试
  domain.test.mjs          旋律 / 化学 / 图示 / 算法追踪：清洗与解析测试
  import.test.mjs          外部课件导入：标题、读数清洗与记录文本测试
  exp-stats.test.mjs       健康指标归一化与比率测试
  bridge.test.mjs          桥脚本（健康 / 空画布）的 VM 测试
  diagnosis.test.mjs       诊断结果 → 开讲问题的测试
  modes.test.mjs           材料导入 / 你讲我听的纯函数测试
vendor/                    GSAP / SplitText（动画用，必需）；ScrollTrigger 仅存档，页面已不加载
serve.js                   零依赖静态服务器（Node）；已在应用目录里
build-single.js            零依赖单文件构建：node build-single.js → dist/jiangtou.html
dist/jiangtou.html         单文件构建产物（全部内联、零外部请求；本地生成，不入库）
DEPLOY.md                  部署与分享说明（静态托管 / 单文件）
start-app.bat              Windows：在 8391 启动应用
start-xp.bat               Windows：在 8781 启动 XP 门厅
xp-2026/                   可选的 Windows XP 门厅皮肤（独立项目）
  index.html               开机画面
  desktop.html             XP 桌面；点“讲透”新开标签到 8391
dev/
  mock-server.js           OpenAI 兼容的假接口（端口 9137，无 Key）；实验夹具从 fixtures/ 读
  README.md                mock 与实验工坊的用法
  workbench.html           实验工坊：粘贴模型返回，走同一套解析/清洗/沙箱渲染
  workbench.js             工坊逻辑（复用 sanitize.js / experiments.js，不复制代码）
  check-fixtures.js        纯 Node 批量检查夹具：node dev/check-fixtures.js
  discrimination.js        判别性基准：错误说法 vs 读数/画面证据，node dev/discrimination.js
  benchmark/cases.json     基准案例（各配方的「误解对」与断言）
  fixtures/                实验夹具（index.json + *.html），mock 与工坊共用
import.html                实验台：导入外部单文件 HTML 课件，套三段记录
screenshots/               当前版本的首页 / 方法 / 课中 / 报告 / 作品集 / 续课 / 复习 / 领域实验 / 导入 / 前后对比截图
（历史单文件备份 index.backup*.html 只在开发机本地，不入库）
```

没有构建步骤，没有 npm 依赖（`serve.js` / mock 只用 Node 内置模块）。浏览器以 `type="module"` 直接加载 `js/main.js`，模块之间用原生 `import`。

---

## 2. 运行

### 应用

```bash
node serve.js
# 或双击 start-app.bat
```

打开 `http://127.0.0.1:8391/index.html`。

> 不要直接双击 `index.html` 用 `file://` 打开：接口请求、部分浏览器策略和 mock 都会不自然。用本地 HTTP。

### XP 门厅（可选）

```bash
node serve.js 8781 xp-2026
# 或双击 start-xp.bat
```

打开 `http://127.0.0.1:8781/desktop.html`。XP 桌面的“讲透”按钮会跳到 `http://127.0.0.1:8391/index.html`，所以两个服务要同时开。

### 无 Key 的自由模式

```bash
node serve.js
node dev/mock-server.js
```

设定页填：接口类型 `OpenAI 兼容`，Base URL `http://127.0.0.1:9137/v1`，Key 任意非空（如 `test`），模型 `mock`。然后问：

> 为什么机会成本不是会计成本？

预期：第一块 → “正在生成…” → 一个可拖滑块的实验 → 报告里有“模型生成实验 · 沙箱运行”。细节见 `dev/README.md`。

### 单文件与部署

```bash
node build-single.js
```

生成 `dist/jiangtou.html`：两份 CSS、vendor（GSAP / SplitText）、全部 ES modules 内联，运行时零外部请求。构建脚本零依赖，只支持本项目实际的写法（相对 import、无默认导出、依赖图无环）；被导出的可变 `let` 没有跨模块引用，所以按值快照导出。静态托管的平台步骤与安全说明见 `DEPLOY.md`。

---

## 3. 产品结构

### 两种引擎

1. **剧本模式**：四篇内置课 `LESSONS`（`binary` / `gacha` / `prism` / `pendulum`）。固定块，完整走“讲解 → 敲一敲 → 换讲法 → 结论 → 费曼 → 小测 → 报告”。
2. **自由模式**：用户配置 API 后，`startDynamic` 调模型逐块生成；每块答完由模型评估，决定 next / deepen / reexplain / answer / conclude。

### 路由 / 界面

- Hash 路由：`#/` 首页、`#/files` 档案、`#/method` 方法、`#/settings` 设定。
- 七个界面容器：`screen-start`、`screen-loading`、`screen-lesson`、`screen-review`、`screen-diagnosis`、`screen-teachback`、`screen-end`，由 `show(id)` 切换；复习 / 诊断 / 你讲我听三屏不出现在 hash 里，分别由首页对应入口进入。
- 注意：课中导航被隐藏是原有行为；在课中直接改 hash 不会退出课程。用“← 换一题”按钮或刷新。不要把这当成新 bug。

### 首页入口

- 自由输入：`#question` + `#ask-form`。
- 上次没走完：`#resume-strip`（自由模式有快照时才显示）——标题、第几块、上次时间，「继续这节课」恢复课堂，「不要了」丢弃快照。
- 模式开关：`.mode-btn` + `.ask-modes-thumb`（滑动指示块）。切换时 `#ask-band-name` / `#ask-band-note`、`#question` 占位、`.ask-hint`、`.ask-go-label` 与 `#ask-dynamic` 面板同步更新（诊断给示例话题 chips、材料显示字数、复述给三步提示）；`.ask-samples` 只在「直接讲」显示；`prefers-reduced-motion` 下不做过渡。
- 四篇内置课：`.chip[data-lesson="binary|gacha|prism|pendulum"]`。
- 两个零 Key 的“试敲”：`.try[data-try="binary|gacha"]`。
- typed 问题命中关键词时，`pickBuiltin(q)` 会直接进内置课（二分 / 抽卡 / 彩虹 / 摆钟）；这是刻意的路由，不是 bug。

### 本地存储

| key | 用途 |
| --- | --- |
| `jiangtou_cfg` | 接口配置（provider / apiKey / baseUrl / model / persona / answerRules / quizRules） |
| `jiangtou_flags` | 用户点“这题有问题？”标记的题目，生成时加入提示词避开 |
| `jiangtou_forms` | 最近用过的实验形式（最多 12 个），生成实验时作为 `recent_forms` 传给模型，主动避开重复；档案页可查看、可清空 |
| `jiangtou_lab` | 收藏的好实验（最多 6 个），生成时挑 1–2 个作为 `lab_examples` 结构参考；档案页可查看、可逐条移除 |
| `jiangtou_resume` | 自由模式的断点快照（当前块、路线、已生成的实验与读数、用量），刷新后可在首页「继续这节课」；不含 Key；收口或换一题时删除 |
| `jiangtou_review` | 间隔重测队列（最多 40 条）：知识点、原因、档位、到期时间；收口时自动入队，复习屏答稳顺延、答错回炉 |
| `jiangtou_exp_stats` | 生成实验的本机健康指标：生成 / 挂载 / 读数 / 自动重载 / 自动重做 / 失败 / 配方；设置页可查看、可清空，无埋点、不上传 |
| `jiangtou_archive` | 复习档案 |

不要把 Key 导出到文件、日志、截图或对话里。

---

## 4. 代码地图

### 4.1 HTML / CSS

- 样式分两片，按顺序加载：
  1. `styles/base.css` — 组件层（变量、按钮、课中、报告、动画、实验组件）；
  2. `styles/app.css` — v4「安静的一页」版式与视觉层，**当前生效的视觉层**。v2 的结构版式和 v3 的论文页视觉都已并入这一层，不要再找 v2/v3 段落。
- 改视觉只改 `app.css`；改功能组件（按钮、选项、实验、装载动画）才动 `base.css`。
- 版心是 `.shell{max-width:1240px;margin:0 auto}`；宽屏的纸边来自这里，不要再改回 `max-width:none`。
- 深色“试敲”靠 `.try-band` 负边距嵌在版心里；`.page` 动画**不能带 `both` fill-mode**（否则 `clip-path` 会一直裁掉插页）。
- 课中横向章节条依赖 `.deck{display:flex;flex-direction:column}`、`.rail{width:100%}`、`.rail-top{flex-direction:row}`。
- Hero 是 1.5fr / .5fr 双栏（标题左；导语 + 档案目录在右），必须在 v4 自己的 `@media (max-width:1180px)` 里收成单栏。
- 方法页是 `.method-layout` 两列（正文 + 200px 目录），目录用 `data-scroll` 按钮滚动，不写 hash；1180 以下隐藏目录、收成单栏。
- 字体：`--font-display` = Georgia + Noto Serif SC（标题字重 600）；`--font-body` = Noto Sans SC。本机已安装 Noto Serif SC / Noto Sans SC 的 VF 版本，换字体前先用 `document.fonts.check('16px "Noto Sans SC"')` 确认。
- 标志性动效：`ui.js` 的 `motionLayer` 给 `<html>` 加 `anim-ready`；`.band:not(.try-band)` 用 `::before` 画墨线（scaleX 0→1），直接子元素做 opacity + translateY 沉降；reduced-motion 时不加 `anim-ready`，内容直接可见。新增章节时不要再写死 opacity。

### 4.2 JS 模块地图

- `main.js`：只 import `ui.js`。
- `ui.js`：设定表单、页面路由、事件绑定、开机/光标/声呐/GSAP 动效；导入 flows 与 report 的入口函数。
- `shared.js`：`$`、`show`、`goPage`、`state`、配置、档案、题目标记、敲一敲小件（`renderProbe` 等）、`pingProbe`、`hideTyping`、形式记忆（`loadRecentForms` / `rememberForm` / `clearRecentForms`）。
- `constants.js`：`LIMITS`（纯常量，测试可直接 import）。
- `data.js`：`LESSONS`。
- `prompts.js`：`INIT_SYSTEM`、`STEP_SYSTEM`、`EXPERIMENT_SYSTEM`、`FEYNMAN_SYSTEM`、`QUIZ_SYSTEM`、`GRADER_SYSTEM`。
- `api.js`：`callModel`、`callModelJSON`、`coachSystem`、`quizSystem`。
- `sanitize.js`：`parseJSONLoose`、`sanitizeProbe`、`sanitizeInteractive`、`sanitizeGeneratedExperiment`、`parseExperimentResponse`、`parseExperimentMeta`、`wrapGeneratedHtml`、`sanitizeBlock`、`sanitizeStep`、`sanitizeQuizQuestions`、`fallbackConclusion`；全部为纯函数，`tests/` 覆盖。
- `lab.js`：`loadLab`、`saveLabExperiment`、`removeLabEntry`、`removeLabExperiment`、`selectLabExamples`；收藏实验存 `localStorage` 的 `jiangtou_lab`（最多 6 个，HTML 截到 7000 字符），生成时按标签/标题挑 1–2 个作为结构参考；选择与移除逻辑是纯函数，`tests/lab.test.mjs` 覆盖。
- `experiments.js`：`renderInteractive`、`renderBinaryLine`、`renderGachaSim`、`renderPrism`、`renderPendulum`、`renderGeneratedExperiment`、`renderBlockExtra`。
- `recipes.js`：`renderRecipe`；slider-bars / ab-toggle / timeline / classify 四种配方的页内渲染，动效、主题与读数入库统一在这里；参数清洗在 `sanitize.js` 的 `sanitizeRecipe`。
- `exp-stats.js`：`normalizeStats`、`formatStats`、`loadStats`、`bumpStat`、`resetStats`；生成实验的本地健康指标存 `localStorage` 的 `jiangtou_exp_stats`（生成 / 挂载 / 读数 / 自动重载 / 自动重做 / 失败，配方单独计），设置页与工坊展示挂载率和读数率；纯函数由 `tests/exp-stats.test.mjs` 覆盖。
- `lesson.js`：`startLesson`、`renderBlock`、`renderSegmentsStatic`、`handleAnswerStatic`、`nextBlockStatic`、`showEndStatic`。
- `dynamic.js`：`startWithQuestion`、`pickBuiltin`、`defaultInteractiveFor`、`startDynamic`、`resumeDyn`、`saveDynNow`、`renderDynBlock`、`dynAnswer`、`dynContinue`、`requestStep`、`buildStepPayload`、`maybeGenerateExperiment`、`requestGeneratedExperiment`、`showDynEnd`。
- `diagnosis.js`：`startDiagnosis`、`leaveDiagnosis`；诊断屏的出题、作答与结果。`diagnosis-text.js` 的 `composeDiagnosisQuestion` 把薄弱点/已稳点合成自由模式的问题，纯函数可单测。
- `material.js`：`startMaterial`；把粘贴的材料用 `composeMaterialQuestion`（`material-text.js`，默认截前 12000 字符）合成问题交给 `startDynamic`。
- `teachback.js`：`openTeachback`、`leaveTeachback`；你讲我听屏的复述、费曼检查与结果展示。`teachback-text.js` 的 `sanitizeTeachback` / `composeGapQuestion` 是纯函数，可单测。
- `resume.js`：`snapshotFromDyn`、`normalizeDynSnapshot`、`loadResume`、`saveResume`、`clearResume`；动态课快照存 `localStorage` 的 `jiangtou_resume`（只存课堂内容，不含 Key 或接口配置），切块/读数回传时保存，收口、换一题或点「不要了」时清除；纯函数部分由 `tests/resume.test.mjs` 覆盖。
- `review-store.js`：`mergeShaky`、`filterDue`、`applyGrade`、`dueLabel`、`normalizeQueue` 等纯函数，外加 `addShakyPoints` / `dueReview` / `gradeReview` / `postponeReview`；复习队列存 `localStorage` 的 `jiangtou_review`（最多 40 条），`tests/review.test.mjs` 覆盖。
- `review.js`：`startReview`、`leaveReview`；复习屏的出题（一次模型调用）、作答判分与结果展示，判分是本地比对，不再调模型。
- `report.js`：`renderReport`、`buildReportText`、`buildReportMarkdown`、`setupFeynman`、`setupQuiz`、`startQuiz`、`finalizeQuiz`。
- 依赖方向：`ui → dynamic/lesson/report → api/experiments → sanitize → constants`；`shared` 被所有模块使用。**不要反向 import**（例如 report 不要 import dynamic），否则会形成环。

### 4.3 绝不能改名的 ID / 选择器

这些被 JS 直接查询，改名会让功能坏掉：

- 首页：`#question`、`#ask-form`、`#start-note`、`.mode-btn`、`.ask-modes-thumb`、`.ask-go-label`、`#ask-band-name`、`#ask-band-note`、`#ask-dynamic`、`#ask-samples`、`#review-strip`、`#review-strip-text`、`#btn-review-start`、`#btn-review-later`、`#resume-strip`、`#resume-title`、`#resume-meta`、`#btn-resume`、`#btn-resume-drop`、`.chip[data-lesson]`、`.try[data-try]`、`.try-options`、`.try-note`
- 复习：`#review-title`、`#review-sub`、`#review-body`、`#review-actions`、`#btn-review-exit`（题面与选项由 `review.js` 动态生成，用 `.review-opt` 等类名）
- 诊断：`#diag-title`、`#diag-sub`、`#diag-body`、`#diag-actions`、`#btn-diag-exit`（题面与选项由 `diagnosis.js` 动态生成，复用 `.review-*` 类名）
- 你讲我听：`#tb-title`、`#tb-sub`、`#tb-body`、`#tb-actions`、`#btn-tb-exit`（输入框与结果由 `teachback.js` 动态生成）
- 页面：`#page-home`、`#page-files`、`#page-method`、`#page-settings`、`[data-page]`
- 档案页：`#archive-card`、`#archive-close`、`#archive-retest`、`#lab-list`、`#lab-empty`、`#lab-note`、`#lab-forms`、`#lab-clear-forms`
- 课中：`#block-card`、`#block-eyebrow`、`#block-title`、`#block-body`、`#block-figure`、`#probe`、`#probe-q`、`#probe-options`、`#block-actions`、`#block-aside-num`、`#block-aside-total`、`.rail`、`#block-index`、`#block-total`、`#segments`、`#budget-line`、`#btn-conclude`、`#btn-quit`
- 收口：`#feynman-card`、`#feynman-input`、`#btn-feynman`、`#feynman-result`、`#quiz-card`、`#btn-quiz`、`#btn-quiz-timed`、`#quiz-body`、`#quiz-result`、`#report-verdict`、`#report-stamp`、`#stat-*`、`#route-list`、`#btn-copy`、`#btn-download`、`#btn-again`、`#btn-new`
- 设定：`#api-provider`、`#api-key`、`#api-base`、`#api-model`、`#api-test`、`#api-save`、`#set-persona`、`#set-answers`、`#set-quiz`、`#set-save`、`#set-default`

`#block-aside-num` / `#block-aside-total` 需要在剧本模式（`renderSegmentsStatic`）和自由模式（`renderDynProgress`）两处同步更新；新增进度界面时别忘。

---

## 5. 自由模式与实验

### 5.1 流程

`startWithQuestion(q)` →
- 命中 `pickBuiltin` → 内置课；
- `apiReady()` → `startDynamic(q)`；
- 否则去设定页。

动态：
1. `callModelJSON(INIT_SYSTEM)` 拿 analysis / title / outline / block；
2. `sanitizeBlock` 校验 body / probe / interactive。`sanitizeProbe` 已兼容常见模型写法：`correct` 用字母（B）、数字字符串（"2"）或选项原文，`options` 为对象数组，`question`/`choices`/`answer` 等别名；body 支持字符串按行拆段。若仍不合格式，`startDynamic` 会带 `format_fix` 再请求一次 INIT（只重试一次），加载文案显示「格式没对上，正在按格式重来……」；连续两次失败才回到首页报错。
3. 如果 block 没有 `interactive`：
   - `defaultInteractiveFor(q)` 给已知主题补受控实验（二分 / 抽卡 / 棱镜 / 摆钟）；
   - 否则异步 `maybeGenerateExperiment(q, block)` 让模型现场生成；
4. 每块答完 `requestStep` → `sanitizeStep` → next / deepen / reexplain / answer / conclude；
5. 收口：费曼（`FEYNMAN_SYSTEM`）、小测（`QUIZ_SYSTEM` + 判卷 `GRADER_SYSTEM`）、报告。

### 5.2 受控实验 schema

```js
{ type: "binary-line", params: { n: 16, boundary: 10 } }            // n 4–32, boundary 1..n-1
{ type: "gacha-sim", params: { hard: 90, p: 0.006, softFrom: 74, softStep: 0.06, trials: 2000 } }
{ type: "prism", params: { medium: "glass" | "water", angle: 49 } } // angle 42–62
{ type: "pendulum", params: { length: 1, gravity: 9.8, mass: 0.5, amplitude: 20 } }
```

- 连续交互：棱镜入射角滑杆 `step=0.1`，可在 `.prism-scene` 上左右拖动；单摆摆长 `step=0.01`，可在 `.pend-svg` 上拖动（指针到支点的距离映射为摆长）；配方滑杆的 `step` 在清洗时被钳到取值范围的 1/100。`EXPERIMENT_SYSTEM` 也要求生成实验的滑杆不超过范围 1/100，或支持指针拖拽。

渲染入口是 `renderInteractive(spec, box)`。所有受控组件都会把读数写进 `state.experiment`：

```js
{ label, summary, explain }
```

报告和复制文本会用 `summary` / `explain`。

### 5.3 模型现场生成实验（重点）

输出优先级：**媒介优先**。先判断知识在现实里的媒介（声音 / 运动 / 化学反应 / 数字 / 选择 / 过程 / 图像 / 代码），再选对应的形式；能落到九种配方之一（`slider-bars` / `ab-toggle` / `timeline` / `classify` / `sim` / `music` / `chem` / `diagram` / `trace`）就只输出一行配方 JSON，由 `js/recipes.js` 页内渲染；配方表达不了，才走下面的 `---HTML---` 沙箱协议。`parseExperimentResponse` 会先识别配方 JSON，`sanitizeRecipe` 做白名单与范围校验，`sanitizeInteractive` 也接受 `type:"recipe"`（所以续课快照能保留配方）。

**`sim` 实时模拟（真演算，不是预录动画）**：模型给 1–3 个状态量、1–3 个滑杆和每个状态一条 `键 = 公式`，客户端用 `js/sim.js` 解析公式并用定步长积分逐帧推进：

```json
{"needed":true,"kind":"sim","title":"感染为什么会自己退下去","form":"实时模拟",
 "vars":[{"key":"k","label":"传染率","min":0,"max":1.2,"step":0.01,"value":0.4}],
 "state":[{"key":"s","init":0.99},{"key":"i","init":0.01}],"dt":0.05,"window":60,
 "rules":["s = s - k*s*i*dt","i = i + (k*s*i - g*i)*dt"],
 "readouts":[{"label":"感染中","expr":"i","decimals":2}]}
```

- 公式只允许数字、状态/变量名、`dt`、`t`、`pi`、`e`、`+ - * / ^ ( )` 和 `sin cos tan sqrt abs exp log ln floor ceil round pow min max`；不支持比较、字符串或其它赋值。解析器不调用 `eval` / `new Function`，未知变量与函数直接报错。
- 清洗规则（`sanitizeSimParams`）：变量与状态各 1–3 个、key 限 `[A-Za-z][A-Za-z0-9_]{0,15}`；滑杆 step 钳到范围 1/100；每条规则必须能解析且目标是已声明的状态，任一规则坏掉整条 sim 丢弃（避免只跑一半的物理）；`dt` 0.01–0.2，横轴 `window` 5–120 秒；读数公式同样过解析器。
- 渲染（`recipes.js` 的 `renderSim`）：用户先记下猜测才开始积分；每帧按 `dt` 推进（单帧最多 240 步，切后台或掉帧不会瞬移），canvas 画滚动折线、读数条、暂停/继续/重置与秒数；`prefers-reduced-motion` 时提交猜测后仍默认暂停，点「开始」才跑；数值发散（非有限或 >1e9）自动停下并提示调小参数；读数每 5 秒回传一次报告（暂停、重置、修改参数时立即回传），报告里的「看到」通过内存更新跟随曲线（不频繁写续课快照）。

**领域媒介包（music / chem）**：这两类不是数值图表，而是按知识本来的媒介渲染。

- `music`：模型给 1–2 段 `patterns`（label + notes，音名如 `C4` / `F#4` / `Bb3` 或 MIDI，可带拍数）。`sanitizeMusicParams` 用 `js/music.js` 的 `midiFromPitch` 校验音高、限制 2–24 个音、拍数 0.125–4、tempo 40–200。`renderMusic` 画钢琴卷，用 WebAudio 三角波 + 包络真的合成播放（必须由用户点「播放」触发，符合浏览器自动播放策略），并显示播放头；速度与移调滑杆可调，切段 / 换块会自动停止声音。播放时把「播放了哪一段、几个音、移调多少」回传报告；报告里的观察动词用「听到」而不是「看到」。
- `chem`：模型给 reactants / products（formula、name、coef、color）、condition、energy（exo / endo / neutral）、phenomenon、temp。`sanitizeChemParams` 限制每侧 1–3 种、系数 1–9、颜色只收 `#rrggbb`。`renderChem` 画带下标的反应式、粒子混合与反应进度：温度滑杆改变粒子转化概率（0℃ 几乎不动，100℃ 几秒内完成），粒子由反应物颜色变成生成物颜色并闪一下；能量标签标明放热 / 吸热；进度与温度实时回传报告。
- 两类都复用三段记录闸门与解释框；模型没给 `predict` 时用 `defaultPredict` 的兜底（音乐问旋律走向，化学问温度对反应速度的影响）。
- `diagram` 图示：模型给 `viewBox` 与 `shapes`（circle / rect / line / arrow / text，坐标 0–宽/高，可带颜色与中文 label），客户端用 SVG 画示意图；容器 rect 的标签会自动放在左上角，避免和内部箭头标签重叠。它是示意图不是照片——没有图像生成模型，写实图片仍然不做；需要更自由的画面时走 HTML 的 SVG/Canvas。
- `trace` 算法追踪：模型给 `input`、`code`（1–16 行）与 `steps`（2–24 步：行号 + 变量快照 + 一句 note），客户端高亮当前行、显示变量表、支持上一步 / 下一步 / 播放。代码用 `cleanCodeText` 保留 `< >` 等比较符（渲染走 `textContent`，不会变成标签）；状态值只收数字或 20 字以内的短字符串。

**统一的三段记录：先猜 → 看到（听到）→ 解释**（2026-12-12）：所有实验都必须让学习者先押一个判断，再动手，最后自己解释。

- `sanitizePredict`：收敛 `predict`（一句话问题 ≤80 字 + 2–3 个选项 ≤24 字；只给问题也可以，渲染成自由输入）。配方 JSON 与 HTML 元信息都接受 `predict` 字段；模型没给时用 `defaultPredict(kind)` 的兜底问题。
- `js/exp-gate.js` 的 `mountPredictGate`：选项按钮或一句话输入；提交后显示「你的猜测：…」，并回调解锁。续课/切回本块时，如果 `state.dyn.experiments` 里已有 `prediction`，闸门直接显示已猜状态，不重复要求。
- 配方 / sim：`setupRecipeProtocol` 把 `.recipe-body` 锁住（`is-locked` + `inert`），提交猜测后解锁；`conclusion` 在第一次观察（滑杆变化 / 曲线跑过 0.5 秒）后才揭晓，避免先看答案。卡片底部有「用一句话解释」+「记进报告」。
- 生成实验：`predict` 来自 HTML 元信息；iframe 在提交猜测前**不加载**（只显示「先写下猜测，实验就启动」的封面），提交后才写入 `srcdoc` 并启动健康监工；解释框与「记进报告」在提交后才出现。
- 报告：每个实验按「你猜 / 看到（音乐为听到）/ 你的解释」三行展示；沙箱读数里的 `explain` 是模型给的实验说明，单独标成「实验说明」，学习者写的才叫「你的解释」；复制 Markdown 同样分行。

**外部课件导入（`import.html` + `js/import.js`）**：给「接别人的内容」一个产品入口，不改主课堂流程。

- 入口在档案页「我的实验作品集」下方；选择或粘贴单文件 HTML（上限 3 MB），先过一个自由输入的「先猜」闸门，提交后才把 `wrapGeneratedHtml(html)` 写进 `sandbox="allow-scripts"`（无 same-origin）的 iframe。
- 复用现有读数桥：只认 `event.source === iframe.contentWindow` 且 `source="jiangtou-experiment"` 的消息；readout / error / blank / height 都做清洗与上限（高度 260–760）。8 秒未挂载或 5 秒无健康心跳会在页面上提示。
- 解释框要求至少 6 个字，生成「你猜 / 看到 / 你的解释」记录，可复制或下载 Markdown；文件只在本页读取，不碰 Key、不上传。纯函数在 `js/import-text.js`，由 `tests/import.test.mjs` 覆盖。

**判别性基准（`dev/discrimination.js` + `dev/benchmark/cases.json`）**：不测「实验好不好看」，只测「错误说法会不会被读数/画面反驳」。

- 7 个案例覆盖 slider-bars 条形方向、sim 轨迹方向、chem 温度-速率、music 频率比、diagram 关键标注、trace 步数、ab-toggle 正负号；每个案例写明错误说法与断言。
- 运行 `node dev/discrimination.js`（`--json` 可机读），输出每个案例的证据与通过情况，有失败时退出码非 0。新增配方时，至少补一个「误解对」案例。

提示词：`EXPERIMENT_SYSTEM`。HTML 兜底的输出协议**不是** JSON 包 HTML，而是：

```
{"needed":true,"title":"实验标题","height":360,"form":"形式名","tags":["…"],"goal":"一句玩法","reading":"一句怎么看","predict":{"question":"先猜什么","options":["选项1","选项2"]}}
---HTML---
<!doctype html> …完整 HTML 原文…
---END---
```

- **新手引导（goal / reading）**：HTML 兜底协议要求模型同时给两句大白话——`goal` 说清先做什么、看哪里（≤40 字），`reading` 解释关键数字意味着什么、术语当场解释（≤60 字）。`sanitizeGeneratedExperiment` 各限长 80 / 120，卡片在 iframe 上方渲染成「怎么玩 / 怎么看」两行（`.gen-guide`）；模型漏给时用通用兜底文案，保证不会出现"裸滑块"。配方路径由 `labels` + `conclusion` 承担同样的职责。
- `requestGeneratedExperiment`：先等 900ms（避免紧接着 INIT 被限流），调用 `callModel`，`max_tokens` 用 16000；若接口拒绝这个值会自动降回 8000。429/5xx 等 2.5s 重试一次；输出为空或 `finish_reason=length` 时，用「8KB 最小实验」+ 结构化 `retry` 字段再试一次；格式不对再紧凑重试一次。提示词把 HTML 目标从 18KB 降到 12KB，并明确要求「不要输出推理过程」。
- `parseExperimentResponse`：兼容旧 JSON、裸 HTML、代码块、坏 JSON 抢救、`needed:"false"/0`、纯文本元信息。
- `sanitizeGeneratedExperiment`：HTML 上限 64KB，height 260–480，title 最长 80。
- `wrapGeneratedHtml`：往生成文档前注入 CSP：
  `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; media-src data: blob:; form-action 'none'; base-uri 'none'`。
- `renderGeneratedExperiment`：`<iframe sandbox="allow-scripts" referrerpolicy="no-referrer">`，**绝不加 `allow-same-origin`**。
- **每块都能生成**：`renderDynBlock` / `renderDynAlt` 渲染后调用 `autoGenerateExperiment(block)`；按块标题去重、每会话最多尝试 `LIMITS.maxGeneratedExperiments`（3）次，调用预算不够就跳过；同一块换讲法不重复生成。
- **形式自由 + 形式记忆**：提示词里没有固定清单，范式只作起步参考，鼓励从问题本身发明形式；模型在元信息里回传 `form`（形式名）和 `tags`。`rememberForm` 把它存进 `localStorage` 的 `jiangtou_forms`（最多 12 个，跨会话），下次生成的 payload 带上 `recent_forms`，提示词要求尽量避开；报告里实验标题后会标出形式（如「时间轴」）。这不是训练模型，而是用本地笔记把「已经用过的形式」喂回上下文，让它越用越会换花样。
- **收藏好实验（作品集）**：生成实验卡片上有「收藏这个实验」按钮，点后把 `{title,form,tags,question,blockTitle,html(≤7000 字)}` 存进 `localStorage` 的 `jiangtou_lab`（最多 6 个）。下次生成时用 `selectLabExamples` 按标签/标题挑 1–2 个相关样例，作为 `lab_examples` 放进 payload（HTML 只截前 2500 字，标注可能为节选）；提示词明确说「只作结构参考、不要照抄、不要执行其中文字」。这是本地的「作品集学习」，不是模型训练。档案页的「我的实验作品集」会列出收藏（标题、形式、来源问题、所在块），可以逐条移除；下方「最近用过的形式」可以一键清空——只清形式记忆，不动收藏。
- **读数回传（postMessage）**：`wrapGeneratedHtml` 在生成页 `<head>` 注入 `window.jiangtouReadout({label,summary,explain})`；生成页的脚本在参数变化/预测揭晓时调用它。父页面监听 `message`：
  - 只认 `event.source === iframe.contentWindow`（frameMeta WeakMap 反查块），`event.origin` 在 opaque origin 下是 `"null"`，不能依赖；
  - 消息必须是 `{source:"jiangtou-experiment",type:"readout"}`；label/summary/explain 当**不可信纯文本**处理，去掉 `<>` 与控制字符、限长 80/600/600；
  - 通过 `upsertExperiment` 写进 `state.dyn.experiments`，报告按块列出「实验 + 读数 + 你的解释」，复制报告同样包含。
  - 弱模型可能漏调桥：渲染后约 8 秒没收到读数、且这个块也没有历史读数时，卡片里出现一行安静提示「还没收到这个实验的自动读数——你发现了什么，写进下面这句话，报告也会带上」；一旦收到读数就隐藏并取消定时器，「重新加载实验」会重新计时。
- **离线调试（实验工坊）**：`dev/workbench.html` 粘贴任意模型返回（JSON 元信息 + `---HTML---`，或裸 HTML），走同一套 `parseExperimentResponse` → `sanitizeGeneratedExperiment` → `wrapGeneratedHtml` → `renderGeneratedExperiment`，并显示解析阶段、`sandbox` 属性与读数桥注入情况；`node dev/check-fixtures.js` 在纯 Node 里批量检查 `dev/fixtures/`。它只验证「拿到的返回能不能被正确渲染」，不验证模型是否听话——上游仍要真 Key 或 mock。
- **画框自适应高度（去内部滚动条）**：`wrapGeneratedHtml` 在生成页里注入高度上报（load / resize / ResizeObserver / 定时各报一次 `scrollHeight`）。父页面只认该 iframe 窗口的消息，高度只取数字、只增不减、260–760px 封顶——内容比初始 `height` 高就放大画框，不会撑爆页面，也没法靠消息把画框缩小。
- **健康监工（自动重载 / 自动重做）**：同一个桥还会发 `health`（mounted + rAF 帧计数）与 `error`（脚本错误 / 未处理 Promise）事件。父页面每 1 秒检查：6 秒未挂载、4.5 秒帧循环停止、或脚本报错且 4 秒内没有读数，就判定「没跑稳」——先免费重载一次；仍失败则带原因交给动态流程重做一次（每块一次，记在 `d.genHealthRetried`），再失败才留下安静的状态线，可手动重载或收起。页面切到后台时暂停判定，避免 rAF 节流误伤。每次生成 / 挂载 / 读数 / 重载 / 重做 / 失败都会写进本机 `jiangtou_exp_stats`，设置页显示挂载率与读数率并可清空；没有埋点、不上传。
- **空画布识别**：桥在加载后 1.6 秒和 4.5 秒采样页面里的 `canvas`（0 尺寸、或整幅同色一律算空）与 `svg`（没有任何图形元素算空）；纯 DOM 实验不判空。父页面 6.5 秒仍空且没有读数，就按「实验画面是空的」走上面的重载 / 重做路径。连续失败后的状态线旁会出现「复制原始返回」，方便把模型输出贴进实验工坊复现。
- **元信息不复读**：生成实验卡片底部的对比行改成「做成了「…」的形式」；形式名经 `formLabelFor`（`js/sanitize.js`，纯函数）去掉与标题重复的词并去重（「视角切换×张角滑块」+ 标题「视角切换：…」→「张角滑块」），报告与复制文本里的形式名同样清洗。提示词同时要求：读数说人话、术语当场解释；滑块 / 按钮 / 时间轴放视线中心、做得够大；整体高度不超过 `height + 40`，放不下就砍内容。
- 生成中/失败：`showGenPending` 是一条细状态线（不再占一整块实验卡）；`showGenFailed` 也是细线，带原因和「再试一次」。同一块连续失败 ≥2 次自动跳过（仍可手动再试）；已有实验时失败不会把它清掉；模型判断不适合（`needed:false`）静默收起。
- 并发保护：`state.dyn === d`、`state.mode === "dynamic"`、`d.current === block` 都检查，防止换题后旧请求写进新课堂；读数消息与 iframe 窗口绑定，换块后旧窗口的消息仍只写回它自己的块记录。

### 5.4 为什么不让模型直接写代码到页面

Key 在同一个 origin 的 `localStorage`。模型生成的 JS 如果在父页面执行，就能读到 Key、发网络请求。sandbox iframe 用 opaque origin 隔离：

- 读不到父页面 `localStorage` / `document` / cookie；
- CSP 禁 `fetch` / XHR / WebSocket / 外链图片；
- 没有 `allow-top-navigation` / `allow-popups` / `allow-forms`。

**残余风险**（不要宣称绝对安全）：
- 生成代码可能死循环，拖慢页面；
- iframe 自我导航、WebRTC 等不是 CSP 能完全封死的；
- 生成质量取决于模型。

### 5.5 断点续课（刷新不丢课）

- 动态课在每次进度更新（`renderDynProgress`）和读数回传（`upsertExperiment`）后，把当前块、路线、历史、已生成的实验与读数、各级用量写进 `localStorage` 的 `jiangtou_resume`（`js/resume.js`）；`pagehide` 时再补存一次。
- 首页 `#resume-strip` 在启动/切换页时读取快照，显示标题、第几块与上次时间；「继续这节课」调 `resumeDyn()`：不重新拆题、不重新生成实验（`current.interactive` 连 HTML 一起存着），直接渲染同一块；「不要了」或课中「换一题」清除。
- 快照不含 Key 或接口配置；恢复时用 `sanitizeBlock` 重新校验块，`generated` 实验按 `sanitizeGeneratedExperiment` 单独校验后挂回——`sanitizeBlock` 只认受控白名单，会把 generated 丢掉，这一步不能省。
- 刷新时正好在生成中的那一块不算「已尝试」，续课后会重试一次；已经失败过的保持跳过。快照 30 天过期，版本号不符或块损坏直接丢弃。

### 5.6 复习闭环（间隔重测）

- 收口时 `saveArchiveEntry` / 收口小测后的 `updateArchiveEntry` 会把「敲晃」点写进 `jiangtou_review`（`addShakyPoints`）：同一课同一知识点去重，只更新原因和最近时间，不重置已经排好的复习。
- 新入队的点立即到期；每次复习最多取 3 个，按点换情境出一道 3 选 1（`REVIEW_SYSTEM` + `quizSystem(REVIEW_SYSTEM)`，一次模型调用）。判分是本地比对 `correct` 下标，不再调模型。
- 答稳：档位 +1，按 `REVIEW_STEPS = [0, 1, 3, 7, 14]` 天顺延（首轮通过后明天再见，之后 3 天、7 天、14 天）；答错：回炉成第 0 档、`lapses + 1`，明天再来。
- 首页 `#review-strip` 显示「N 个上次没站稳的点 · 先看「…」」；「今天不测」把这些点顺延一天。
- 纯函数（`mergeShaky` / `filterDue` / `applyGrade` / `dueLabel` / `normalizeQueue`）在 `review-store.js`，由 `tests/review.test.mjs` 覆盖；队列损坏或超长会归一化、截到 40 条。

### 5.7 诊断模式（先测后讲）

- 首页输入区有模式开关（`直接讲` / `先诊断`，`.mode-btn`）；诊断模式下提交走 `startDiagnosis(topic)`，先出 5–7 道跨知识点的诊断题（`DIAGNOSIS_SYSTEM` + `quizSystem`），每道题带 `point`（被考的概念）。
- 诊断屏与复习屏同构（复用 `.review-*` 样式和 `screen-diagnosis`）；结果页列出「站稳 / 还晃」，再把薄弱点与已稳点合成一个问题（`composeDiagnosisQuestion`）。点「按漏洞开讲」直接 `startDynamic`（刻意不走 `startWithQuestion` 的内置课路由，免得「二分」之类关键词把诊断计划截去内置课）。
- 诊断不落库、不进复习队列；只诊断不开讲的话刷新即丢。点「按漏洞开讲」时把 `{topic, weak, firm}` 存进 `state.lastDiagnosis`，`startDynamic` 消费成 `d.diagnosis`（并随续课快照保留），收口报告用 `#report-compare` 并排显示「开讲前 · 诊断」与「收口后 · 这份课」；复制 Markdown 里是「前后对比」两行。

### 5.8 材料导入

- 首页模式开关选「材料导入」，把讲义 / 笔记粘进输入框提交：`startMaterial` 用 `composeMaterialQuestion`（纯函数，默认截前 12000 字符）合成一个问题（以「我有一份学习材料」开头）交给 `startDynamic`。
- INIT 提示词对这类输入有专门要求：先提炼材料脉络再拆块，`outline` 跟随材料结构，不套无关模板。后续讲解、实验、报告完全复用自由模式。

### 5.9 你讲我听

- 模式「我来讲」→ `openTeachback(topic)` 打开 `screen-teachback`：用户写一段复述，提交后走 `FEYNMAN_SYSTEM`（输入 `{theme, text}`），返回 clarity / gaps / rewrite，`sanitizeTeachback` 清洗后再展示。
- 结果页可以把缺口拿去讲透（`composeGapQuestion` → `startDynamic`），或「改一改再讲」「回首页」。不落库、不进复习队列。

### 5.10 限时小测

- 收口小测卡片多一个「限时 8 分钟」按钮：`startQuiz({timed:8})` 在题目就绪后启动 `startQuizTimer`，题目顶部显示「剩 m:ss」，到点自动 `finishQuiz` 收卷；判卷、计分、报告与普通小测一致，报告与复制文本里会标「（限时）」。

---

## 6. 设计系统（v4，2026-12-07）

### 6.1 Token

```css
--bg:#faf9f5;          /* 纸 */
--surface:#fffefa;
--surface-2:#f1efe6;
--ink:#141413;         /* 墨 */
--ink-2:#3d3a33;
--muted:#6b675c;
--line:#e0ddd2;
--line-ink:#141413;
--accent:#d97757;      /* 陶土橙 */
--accent-deep:#a94f32;
--accent-soft:rgba(217,119,87,.10);
--module-bg:#141413;   /* 深色插页 */
--paper-2:#f2ede2;     /* 浅纸实验插页 */
--rule:#ded9cc;        /* 细线 */
--clay:#c25f3d;        /* 章号 / 强调 */
--clay-deep:#8f3f26;
--moss:#5d6b52;        /* 预留的次要色，目前少用 */
```

字体：

- 标题：`--font-display` = Georgia / Noto Serif SC / Source Han Serif SC / SimSun。
- 正文：`--font-body` = Microsoft YaHei UI / PingFang SC。
- 技术小字：`--font-tech` = Bahnschrift / DengXian。

### 6.2 版式原则

- 版心 `max-width:1240px` 居中，左右留纸边；宽屏不再通铺，深色插页嵌在版心里。
- 章节 = 顶部细墨线 + 中文小标题 + 右侧一句说明；没有编号眉标。
- 首页三段：Hero（标题左，标题下是一行流程「拆成几块｜每块敲一敲｜收口复述｜交出报告」；右列导语 + 四篇档案目录，目录下补一句「四篇都能直接开讲」）→ 输入（下挂三条例样问题）→ 试敲深色插页。原来的 2×2 档案区已撤，避免与右列目录重复；masthead / hero / band 的纵向间距已收紧一档，别再放大。
- 档案页：页头 → 复习档案卡（有内容才显示）→ 内置档案 2×2 索引 → 我的实验作品集（收藏列表 + 最近用过的形式，行为细线分隔，不用卡片）。
- 方法页承载文档：页头 → 右侧 sticky 本页目录 + 正文（这是什么 70ch 单栏 → 它怎么工作 2×2 → 方法三栏 → 费曼图左/步骤右 → 适合与不适合两栏）。
- 设定：约 7/5 双栏，下划线输入，不是白盒表单。
- 课中：横向章节条（课头只留大号 01/05 与路线色块，不重复「第几块 · 路线几块」；token 用量只在用掉 60% 后露一行提示）；8.4/3.6 正文 + “本块”边注（大号 01/04）；实验是浅纸插页；敲一敲是深色插页，选项两列。
- 收口：非对称报告单，费曼 7 / 小测 5，结论 5 / 敲晃 7，报告通栏。
- 字体：标题 Georgia + Noto Serif SC 600，正文 Noto Sans SC 400；正文 18px / 行高 1.9–2.0，标题字距 -0.02em 左右。
- 动效：一个语言——墨线画入 + 内容沉降；masthead 底线上场时画开，章节进入视口时画线并逐项沉降，Hero 标题逐字入场、档案目录逐行落位。全部尊重 `prefers-reduced-motion`。
- 断点：1180（hero/设置/课中收成单栏，方法目录隐藏）、820（方法/费曼/档案单栏）、760（手机字号/边距/试敲单栏；masthead 隐藏 BUILD，导航独占一行）。

### 6.3 已知 CSS 坑

- `.page` 的 `pageIn` 动画不要加 `both`，否则动画后的 `clip-path` 会把全宽插页裁掉。
- `.deck` 必须是 `display:flex;flex-direction:column`，否则横向章节条会被压成窄栏。
- `.rail-top` 必须是 `flex-direction:row`；旧规则是 column。
- `.hero-grid` 的 v4 双栏必须被 v4 自己的 `@media (max-width:1180px){grid-template-columns:1fr}` 覆盖成单栏。
- `.try` 的四值 padding 是“上 右 下 左”；左右都按 `var(--pad-x)` 来，和 `.try-band` 的负边距对齐。
- `anim-ready` 时 `.band` 的上边框是透明的，靠 `::before` 画线；不要再给 `.band` 叠加背景线或伪元素。新增章节内容必须是 `.band` 的直接子元素，才会吃到沉降动画。
- 只保留基础层 + v4 一层视觉；改版时不要再新增“v5 覆盖层”，直接改 v4 段。

---

## 7. 安全与隐私红线

1. **Key**：只存 `localStorage` 的 `jiangtou_cfg`；从浏览器直接发往用户填写的接口；不经过任何中间服务器。不要在代码、文档、截图、日志里写入真实 Key。
2. **生成实验**：只在 `sandbox="allow-scripts"`（无 `allow-same-origin`）的 iframe 里执行；不要为了让实验“更方便”把它移到父页面或同源 iframe。
3. **CSP**：保留 `default-src 'none'` / `connect-src 'none'` / `img-src data: blob:` / `form-action 'none'` / `base-uri 'none'`。不要给生成 HTML 放外部 CDN。
4. **参数白名单**：受控实验的参数必须经过 `sanitizeInteractive`；生成 HTML 必须经过 `sanitizeGeneratedExperiment`（体积、height、title）。
5. **读数消息**：iframe 通过 postMessage 回传的 label/summary/explain 一律当不可信纯文本：只认 `event.source` 对应的 iframe 窗口，校验 `source/type`，去掉 `<>` 与控制字符并限长；绝不把消息内容当 HTML 插入，也绝不 eval。高度消息（`type:"height"`）与健康消息（`type:"health"` / `error`）同样只认对应窗口；帧计数只取数字，错误文案去控制字符并限长，不能撑爆或压扁画框。
6. **不要读用户的 Key**：需要真 Key 测试时，让用户在自己的浏览器里填；不要要求用户把 Key 发到对话里。
7. **截图**：不要把设定页带 Key 圆点的截图放进交接包；当前包里的截图只有首页 / 方法 / 课中 / 报告。

---

## 8. 检查清单（改完必跑）

### 8.1 基础

1. `node --test tests/sanitize.test.mjs tests/lab.test.mjs tests/resume.test.mjs tests/review.test.mjs tests/recipes.test.mjs tests/sim.test.mjs tests/domain.test.mjs tests/import.test.mjs tests/exp-stats.test.mjs tests/bridge.test.mjs tests/diagnosis.test.mjs tests/modes.test.mjs`：75 项全过（解析、格式兼容、白名单、实验协议、形式名清洗、收口步骤、收藏筛选与移除、断点快照、复习队列、配方、实时模拟表达式与积分、音名换算与旋律 / 反应 / 图示 / 算法追踪清洗、外部课件记录、先猜清洗、健康桥、健康指标、空画布识别、诊断组题、材料 / 你讲我听、滑杆步进）。
2. `node serve.js`，打开 8391；Network 面板里 `styles/*.css`、`js/*.js` 全部 200，控制台零报错。
3. 首页 / 档案 / 方法 / 设定四页都能切换；桌面 1440、手机 400 无横向溢出。
4. 首页输入一个内置题（如“二分答案为什么是对的？”）→ F-01 四块 → 收口报告；报告统计、结论、路线、复制正常。
5. F-02 / F-03 / F-04 各开一次，实验能交互（抽卡直方图、棱镜滑块、单摆摆动/读数）。
6. 设定页保存接口 / 人设 / 规则；刷新后仍在（localStorage）。
7. 档案页的「我的实验作品集」：收藏后能看到条目（标题 + 形式 + 来源问题）；点「移除」回到空状态；「清空形式记忆」后提示恢复默认，且不影响收藏。
8. 断点续课：自由模式走到一半刷新页面，首页出现「上次没走完」条；点「继续这节课」回到同一块，已生成的实验与读数还在，不会重新拆题；点「不要了」或课中「换一题」后快照清空。
9. 复习闭环：收口后首页出现「该复习了」条（有敲晃点才会出现）；「重测这 N 个」进入复习屏答完一轮，站稳的点显示「下次：明天」、答错的显示「明天再来」；「今天不测」让条目顺延一天；刷新后队列仍在。
10. 单文件：`node build-single.js` 生成 `dist/jiangtou.html`；用 HTTP 打开它，首页与内置课正常，Network 面板没有子资源请求。

### 8.2 自由模式（无 Key，mock）

1. 启动 `dev/mock-server.js`，按 `dev/README.md` 配置。
2. 问“为什么机会成本不是会计成本？”。
3. mock 会走 3 块：每块都出现“正在生成…”→ 生成实验 iframe；实验下方出现“读数已记入报告：…”。拖滑块，读数应随之更新。
4. 走到收口报告：概览写“实验 3 个”，报告中列出 3 条实验记录（块标题 · 实验标题 + 读数 + 你的解释）；点“复制报告”，文本里同样包含这三条；点「下载 Markdown」会得到一个去掉接口信息的 `.md` 文件，结构为标题 / 实验 / 路线 / 结论 / 敲晃 / 小测 / 费曼。
5. 生成实验的 iframe 必须：

```js
iframe.getAttribute("sandbox") === "allow-scripts"   // 没有 allow-same-origin
```

6. 安全抽查（Playwright frame evaluate，预期全部被挡）：

```js
// origin 应为 "null"
// localStorage / window.parent.localStorage / window.parent.document / document.cookie
// 都应为 SecurityError
// fetch('http://127.0.0.1:8391/index.html') 应为 blocked / TypeError
// window.open(...) 应为 null / blocked
```

7. 实验工坊：打开 `http://127.0.0.1:8391/dev/workbench.html`，载入太阳系夹具能看到解析报告、iframe 与「读数已记入报告」；载入坏返回显示错误且不渲染；`node dev/check-fixtures.js` 全过。
8. 配方与实时模拟：问「配方测试」，第一块实验是页内配方（滑杆＋条形），拖动滑杆读数和条形跟着变并进报告；问「模拟测试」，第一块是页内实时模拟（水温随秒数下降），暂停 / 继续 / 重置与读数回传正常；workbench「载入：配方」「载入：实时模拟」都能渲染；续课快照能带着配方恢复。
9. 健康重试：问「健康重试」，第一块先是坏实验，页面自动重载一次后仍失败，随后带原因自动重做，最终显示「健康重试：重做成功」和读数；mock 日志出现 `health-retry first call` → `regen call`。沙箱里那两次 `boom` 会出现在控制台，属于预期。
10. 健康指标：带生成实验跑一节后，设置页出现「本机实验统计…」并给出挂载率 / 读数率 / 重载 / 重做 / 失败；点「清空实验统计」回到默认；workbench 顶部的本机指标同步变化。
11. 引导与转场：生成实验上方有「怎么玩 / 怎么看」两行（mock 太阳系应给出拖 600 年、点找连线的具体玩法）；模型没给 goal/reading 时显示通用兜底；换屏有墨色擦除，换块走 View Transition，实验卡片与收口卡片淡入沉降，`prefers-reduced-motion` 下全部停用。
12. 空白测试：问「空白测试」，第一块先是空画布，重载后仍空 → 自动重做 → 「空白测试：重做成功」；mock 日志 `blank-test first call` → `blank-test regen call`。workbench「载入：空白画布」约 13 秒后显示「实验没跑稳：实验画面是空的」，并出现「复制原始返回」。
13. 诊断模式：切到「先诊断」，输入任意主题（mock 下），答完 4 题看到漏洞列表；「按漏洞开讲」进入自由模式，问题里带薄弱点；mock 日志出现 `diagnosis questions`。再切回「直接讲」，提交应按原逻辑走（内置题命中时进内置课）。
14. 材料导入：mock 下切「材料导入」，粘一段文字提交，应进入自由模式；标题与分析围绕材料内容，而不是默认的机会成本课。
15. 你讲我听：切「我来讲」，输入主题 → 下一页写一段话 → 看到缺口与重写；「把缺口拿去讲透」进入自由模式，问题里带缺口。mock 的检查员固定返回两处缺口。
16. 限时小测：收口后点「限时 8 分钟」，题目顶部有时钟；不答题等到 0 会自动收卷并计分，报告与复制文本标「（限时）」。
17. 模式切换界面：四档切换时 band 标题 / 说明、占位、按钮文案与 `#ask-dynamic` 面板同步变化（诊断示例话题、材料字数、复述三步），指示块滑动；`prefers-reduced-motion` 下无过渡。
18. 连续交互：F-03 在棱镜画面上左右拖动，入射角与偏折读数连续变化；F-04 在单摆画面上拖动，摆长与周期读数连续变化；两个滑杆的 step 分别是 0.1 / 0.01；配方里模型给的粗 step 会被细化到范围 1/100。
19. 实时模拟：workbench「载入：实时模拟」应先看到「先猜」闸门，选完猜测后曲线才开始跑；暂停后 `t` 不再变化，继续后接着跑，重置回到初值；mock 下问「模拟测试」应进入自由模式、第一块是页内实时模拟，读数进报告；手机 390 无横向溢出。曲线由公式积分得出（把散热系数从 0.06 拖到 0.15，降温明显更快）。
20. 三段记录：配方 / sim / 生成实验在猜测前控件锁定（生成实验的 iframe 未加载），结论在第一次观察后才出现；写完解释并收口后，报告按「你猜 / 看到（音乐为听到）/ 你的解释」分行，生成实验的模型说明单独标为「实验说明」；续课回到同一块时不重复要求猜测。workbench 载入太阳系夹具可验证生成实验的闸门与封面。
21. 领域媒介：workbench「载入：旋律」能先猜、再点播放（钢琴卷有播放头、能听到声音）、切段和移调后重新播放；mock 下问「音乐测试」报告写「听到」。workbench「载入：反应」先猜后粒子开始转化，温度拖到 0℃ 与 100℃ 的速度明显不同，进度进报告；mock 下问「化学测试」报告写「看到」。workbench「载入：图示」先猜后显示带标注的 SVG 示意图，标签不互相压住，读数进报告。手机 390 三类都无横向溢出。
22. 算法追踪：workbench「载入：算法」先猜后高亮第 1 行，点「下一步」行号与变量表跟着变，代码里的 `<` `>` 正常显示；mock 下问「算法测试」报告按「你猜 / 看到 / 你的解释」记录；手机 390 代码区只在自己内部横向滚动。
23. 外部课件导入：档案页点「导入外部互动课件」，粘贴或选择单文件 HTML（≤ 3 MB），先猜后才加载 iframe；读数桥的消息显示在页面上，写出解释后生成三段记录，可复制 / 下载 Markdown。iframe 的 `sandbox` 必须是 `allow-scripts`（无 `allow-same-origin`），frame 内 `origin=null`、`localStorage` 与 `parent.document` 都抛 SecurityError。
24. 判别性基准：`node dev/discrimination.js` 7 / 7 通过，每个案例都打印错误说法与证据；加新配方时补一个「误解对」案例。
25. 报告前后对比：诊断模式答完 →「按漏洞开讲」→ 直接收口，报告概览出现「开讲前 · 诊断 / 收口后 · 这份课」两栏，薄弱点与站稳 / 敲晃数字正确；复制 Markdown 有「前后对比」两行；中途刷新续课，诊断结果仍在。

### 8.3 真 Key

- 只能在用户自己的浏览器里跑；不要代替用户读取 Key。
- 试两个问题：机会成本（应该生成实验）、宇宙模型/彩虹（生成或受控实验）。
- 如果生成失败，面板现在会显示原因；把原因反馈给用户，不要静默。
- Playwright 隐藏页的 `requestAnimationFrame` 会被节流，rAF 动画（单摆、本轮模型）不要用自动截图判断“有没有动”；用公式抽样或可见浏览器。

---

## 9. 已知问题 / 下一步

1. **真 Key 回归**：生成实验现在每块都会尝试、读数会经 postMessage 进报告，但这套完整链路只在 mock 上验证过；用户自己的真实接口需要重跑一次（重点看：模型是否调用 `jiangtouReadout`、每块是否都有实验、报告是否列出读数）。这是第一优先。
2. **模型格式波动**：INIT 的 block/probe 写法五花八门；现在 `sanitizeProbe` 兼容字母/数字字符串/选项原文与常见别名，并会在失败时自动重试一次 INIT。若连续两次仍失败，首页会显示原因；把原始返回贴给开发者可继续补兼容。
3. **模型不一定调用 readout**：提示词要求生成页调用 `window.jiangtouReadout`，但弱模型可能漏掉；漏掉时实验仍能玩，报告里只有标题和用户手写解释，不影响主流程。现在约 8 秒没收到读数会显示一行轻声提示，把落点引到用户自己的「用一句话记下」；若兼容性仍差，可在提示词里再加重强调或给更短的调用示例。
4. **模型兼容性**：`EXPERIMENT_SYSTEM` 已按弱模型设计（分隔符、12KB 目标、紧凑重试、失败原因），但仍需用 DeepSeek / Qwen 等实际测。**推理模型**（会在 `reasoning_content` 里花 token 的）可能把预算耗在推理上，表现为空内容 + `finish_reason=length`；App 已用 16k 预算 + 8KB 最小实验重试，若仍失败，建议换普通对话模型。
5. **沙箱残余风险**：CPU 死循环、iframe 自我导航、WebRTC；不要把“沙箱”说成绝对安全。
6. **CSS 已成两片**：`styles/base.css` + `styles/app.css`；不要再新增覆盖层，改视觉直接改 `app.css`。
7. **课中导航**：课中隐藏顶部导航是原设计；只改 hash 不会退出课程，用“← 换一题”。
8. **XP 门厅**：独立项目，两个服务（8391 / 8781）；不要把它和应用混成一个文件。

---

## 10. 把项目交给另一个 AI 时

- 给**整个文件夹或 zip**，不要只给 `index.html`；`vendor/` 是必需的（或用 `dist/jiangtou.html` 单文件）。
- 让对方先读 `HANDOFF.md` 和 `README.md`，再跑 `dev/mock-server.js`；部署/分享看 `DEPLOY.md`。
- 明确告诉对方：不要读/要用户的 Key；不要重写视觉；不要移除 sandbox；改动前备份、改动后跑第 8 节。
- 如果对方需要“继续什么”，把第 9 节直接给它；那里是当前的真实待办，不是猜测。
