#!/usr/bin/env node
/*
 * 零依赖单文件构建：把 styles / vendor / ES modules 内联进一个 HTML。
 * 用法：node build-single.js   →  dist/jiangtou.html
 *
 * 打包规则（对应本项目实际的写法，不追求通用）：
 * - 每个模块包进 __define(id, factory)，import 变 __require，export 在模块末尾挂到 __exports；
 * - 只支持相对路径 import / export-from；本项目的依赖图无环；
 * - 被导出的可变 let 没有跨模块引用，所以按值快照导出是安全的。
 */
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const OUT = path.join(ROOT, "dist", "jiangtou.html");
const ENTRY = "js/main.js";

const readRaw = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const escapeInline = (s) => String(s).replace(/<\/script/gi, "<\\/script");

function rewriteSpec(spec, currentId) {
  if (!spec.startsWith(".")) {
    throw new Error("只支持相对 import：" + spec + "（在 " + currentId + "）");
  }
  return path.posix.normalize(path.posix.join(path.posix.dirname(currentId), spec));
}

function transformModule(id, src) {
  const out = [];
  const exportNames = [];
  const deps = new Set();
  let reCount = 0;

  src.split(/\r?\n/).forEach((line) => {
    let m = line.match(/^import\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["'];?\s*$/);
    if (m) {
      const dep = rewriteSpec(m[2], id);
      const bindings = m[1].split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
        const mm = s.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
        if (!mm) throw new Error("看不懂的 import 绑定：「" + s + "」（在 " + id + "）");
        return mm[2] ? mm[1] + ": " + mm[2] : mm[1];
      });
      out.push("var { " + bindings.join(", ") + " } = __require(\"" + dep + "\");");
      deps.add(dep);
      return;
    }

    m = line.match(/^import\s+["']([^"']+)["'];?\s*$/);
    if (m) {
      const dep = rewriteSpec(m[1], id);
      out.push("__require(\"" + dep + "\");");
      deps.add(dep);
      return;
    }

    m = line.match(/^export\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["'];?\s*$/);
    if (m) {
      const dep = rewriteSpec(m[2], id);
      const tmp = "__re" + (reCount++);
      out.push("var " + tmp + " = __require(\"" + dep + "\");");
      m[1].split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => {
        const mm = s.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
        if (!mm) throw new Error("看不懂的 re-export 绑定：「" + s + "」（在 " + id + "）");
        out.push("__exports[\"" + (mm[2] || mm[1]) + "\"] = " + tmp + "[\"" + mm[1] + "\"];");
      });
      deps.add(dep);
      return;
    }

    m = line.match(/^export\s+\{([\s\S]*?)\};?\s*$/);
    if (m) {
      m[1].split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => {
        const mm = s.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
        if (!mm) throw new Error("看不懂的 export 列表：「" + s + "」（在 " + id + "）");
        out.push("__exports[\"" + (mm[2] || mm[1]) + "\"] = " + mm[1] + ";");
      });
      return;
    }

    m = line.match(/^export\s+(async\s+function|function|const|let|var)\s+([\w$]+)/);
    if (m) {
      out.push(line.replace(/^export\s+/, ""));
      exportNames.push(m[2]);
      return;
    }

    out.push(line);
  });

  const tail = exportNames.map((n) => "__exports[\"" + n + "\"] = " + n + ";");
  return {
    code: "\"use strict\";\n" + out.join("\n") + (tail.length ? "\n" + tail.join("\n") : ""),
    deps: deps
  };
}

function collectModules(entryId) {
  const done = new Map();
  const order = [];
  function visit(id) {
    if (done.has(id)) return;
    done.set(id, true);
    const { code, deps } = transformModule(id, readRaw(id));
    Array.from(deps).forEach(visit);
    order.push({ id: id, code: code });
  }
  visit(entryId);
  return order;
}

function buildBundle() {
  const header = [
    "var __registry = {}, __cache = {};",
    "function __define(id, factory) { __registry[id] = factory; }",
    "function __require(id) {",
    "  if (__cache[id]) return __cache[id].exports;",
    "  var mod = __cache[id] = { exports: {} };",
    "  if (!__registry[id]) throw new Error(\"missing module: \" + id);",
    "  __registry[id](mod.exports, __require);",
    "  return mod.exports;",
    "}"
  ].join("\n");

  const body = collectModules(ENTRY).map((m) =>
    "__define(\"" + m.id + "\", function (__exports, __require) {\n" + m.code + "\n});"
  ).join("\n\n");

  return header + "\n\n" + body + "\n\n__require(\"" + ENTRY + "\");\n";
}

function main() {
  let html = readRaw("index.html");

  ["styles/base.css", "styles/app.css"].forEach((p) => {
    const tag = "<link rel=\"stylesheet\" href=\"" + p + "\">";
    if (!html.includes(tag)) throw new Error("找不到样式引用：" + p);
    html = html.replace(tag, () => "<style>\n" + readRaw(p) + "\n</style>");
  });

  ["vendor/gsap.min.js", "vendor/SplitText.min.js"].forEach((p) => {
    const tag = "<script src=\"" + p + "\"></script>";
    if (!html.includes(tag)) throw new Error("找不到脚本引用：" + p);
    html = html.replace(tag, () => "<script>\n" + escapeInline(readRaw(p)) + "\n</script>");
  });

  const modTag = "<script type=\"module\" src=\"js/main.js\"></script>";
  if (!html.includes(modTag)) throw new Error("找不到模块入口");
  const bundle = buildBundle();
  html = html.replace(modTag, () => "<script>\n" + escapeInline(bundle) + "\n</script>");

  if (/<link rel="stylesheet"|<script[^>]+src=/.test(html)) {
    throw new Error("打包后仍存在外部资源引用");
  }

  html = html.replace("<head>", "<head>\n<!-- 讲透 单文件版 · 由 build-single.js 生成 -->");

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html, "utf8");
  const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
  console.log("已生成 dist/jiangtou.html（" + kb + " KB）");
}

main();
