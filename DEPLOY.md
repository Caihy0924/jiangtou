# 部署与分享

讲透是纯静态应用：没有构建步骤、没有后端、没有数据库、没有埋点。整个文件夹就是一个网站，访问者的 Key、档案、作品集、复习队列都只存在其浏览器 `localStorage` 里。

## 一、静态托管（推荐，链接分享）

需要上传的文件：`index.html`、`import.html`、`styles/`、`js/`、`vendor/`。`serve.js`、`dev/`、`tests/`、`legacy/`、`screenshots/`、`xp-2026/` 不必上传（传了也不影响，但注意不要上传带任何 Key 的截图）。`import.html` 是外部课件导入实验台，和 `index.html` 同目录即可。

要求：

- 入口是 `index.html`，目录结构保持原样（`styles/`、`js/`、`vendor/` 与入口同级）；
- 静态托管能正确返回 `.js`（`text/javascript`）和 `.css`（`text/css`）即可，主流平台默认正确；
- 建议 HTTPS：复制报告用到剪贴板 API，需要安全上下文；部分模型接口也要求 HTTPS。

常见平台：

- **GitHub Pages**：新建仓库 → 把上述文件放到仓库根目录 → Settings → Pages → Deploy from a branch → 选 `main` 和 `/(root)`。几分钟后访问 `https://<用户名>.github.io/<仓库名>/`。
- **Netlify Drop**：把文件夹拖进 `app.netlify.com/drop`，立刻得到临时链接；需要固定域名再绑定。
- **Vercel / Cloudflare Pages**：New Project → 选仓库；Framework 选 Other，Build Command 留空，Output Directory 填 `/`。
- **任何静态服务器 / 对象存储**：把文件夹原样放上去即可；不需要改写路径，所有引用都是相对路径。

本地预览：`node serve.js`，打开 `http://127.0.0.1:8391/index.html`。注意 `serve.js` 只监听 `127.0.0.1`，手机在同一 Wi-Fi 下访问不到；局域网预览请换用其他静态服务器或自行改监听地址。

## 二、单文件（发给朋友、离线打开）

> 单文件只打包主应用 `dist/jiangtou.html`；外部课件导入实验台 `import.html` 需要多文件站点，不包含在单文件里。

```bash
node build-single.js
```

生成 `dist/jiangtou.html`（约 450 KB）：两份 CSS、GSAP / SplitText、全部 ES modules 都内联进一个 HTML，运行时零外部请求。构建脚本是零依赖的，读的是当前源码，不需要 npm。

用法与限制：

- 直接把 `dist/jiangtou.html` 发给朋友，对方双击打开即可使用；内置课、档案、作品集、复习都不需要接口。
- `file://` 下各浏览器对 `localStorage`、剪贴板、跨域请求的限制不同：大多数桌面浏览器可用，但接口调用能否成功取决于服务商的 CORS；要稳定使用，建议放到任意静态托管或本地 HTTP 服务里。
- Key 只在打开者的浏览器里填写和保存，不会写进这个 HTML 文件。

## 三、更新流程

1. 改源码（`index.html`、`styles/`、`js/`）；
2. 跑测试：`node --test tests/sanitize.test.mjs tests/lab.test.mjs tests/resume.test.mjs tests/review.test.mjs`（32 项）；
3. 需要单文件时重新 `node build-single.js`；
4. 托管平台重新上传或推送即可，没有缓存版本号要改（CSS/JS 带 `cache-control` 由平台决定时，必要时刷新 CDN）。

## 四、安全与隐私

- 纯静态、无账号、无服务端；不收集任何数据，也不需要备案以外的额外合规设施。
- 不要把任何人的 API Key 写进仓库、文档、截图或提交记录。
- 模型生成的实验在 `sandbox="allow-scripts"` 的 iframe 里运行，CSP 禁止联网；安全红线与残余风险见 `HANDOFF.md` 第 5 / 7 节。
