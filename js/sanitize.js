/* 解析、清洗与协议边界（纯函数，可单测） */
import { LIMITS } from './constants.js';

export function extractFirstJson(text) {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
  }
  return null; // 不完整（可能被截断）
}

export function parseJSONLoose(text) {
  let t = (text || "").trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();

  try { return JSON.parse(t); } catch (e) { /* 继续尝试 */ }

  // 扫描第一个「括号配对完整」的对象，忽略后面多出来的说明文字
  const first = extractFirstJson(t);
  if (first) {
    try { return JSON.parse(first); } catch (e) { /* 继续尝试 */ }
  }

  // 老策略兜底
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s >= 0 && e > s) {
    try { return JSON.parse(t.slice(s, e + 1)); } catch (err) { /* 放弃 */ }
  }

  throw new Error("接口返回的内容不是有效 JSON（模型可能加了额外文字，或输出被截断）");
}

function optionText(o) {
  if (o && typeof o === "object") {
    return String(o.text ?? o.label ?? o.value ?? o.option ?? "");
  }
  return String(o == null ? "" : o);
}

function normalizeOptions(raw) {
  let arr = raw;
  if (arr && !Array.isArray(arr) && typeof arr === "object") arr = Object.values(arr);
  if (!Array.isArray(arr)) return null;
  const out = arr.map(optionText).map((s) => s.trim()).filter(Boolean);
  return out.length ? out : null;
}

function normalizeCorrect(raw, options) {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.trunc(raw);
  if (typeof raw === "string") {
    const s = raw.trim();
    if (/^-?\d+$/.test(s)) return Number(s);
    const m = s.match(/^([A-Za-z])/);
    if (m && options.length <= 26) {
      const idx = m[1].toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < options.length) return idx;
    }
    const idx = options.findIndex((o) => o === s);
    if (idx >= 0) return idx;
  }
  return -1;
}

export function sanitizeProbe(p) {
  if (!p || typeof p !== "object") throw new Error("敲一敲的格式不对");
  const q = p.question ?? p.q ?? p.stem ?? p.prompt;
  const options = normalizeOptions(p.options ?? p.choices ?? p.answers);
  const correct = normalizeCorrect(
    p.correct ?? p.answer ?? p.correctIndex ?? p.correct_index ?? p.answer_index,
    options || []
  );
  if (typeof q !== "string" || !q.trim() || !options || options.length < 2 ||
      correct < 0 || correct >= options.length) {
    throw new Error("敲一敲的格式不对");
  }
  return {
    question: String(q).trim(),
    options: options,
    correct: correct,
    note: String(p.note || ""),
    explain: String(p.explain || "")
  };
}

export function sanitizeInteractive(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = String(raw.type || "");
  const p = raw.params && typeof raw.params === "object" ? raw.params : {};
  if (type === "binary-line") {
    const n = Math.round(Number(p.n) || 16);
    const boundary = Math.round(Number(p.boundary));
    if (!(n >= 4 && n <= 32)) return null;
    if (!(boundary >= 1 && boundary < n)) return null;
    return { type: type, params: { n: n, boundary: boundary } };
  }
  if (type === "gacha-sim") {
    const hard = Math.round(Number(p.hard) || 90);
    const base = Number(p.p) || 0.006;
    const softFrom = Math.round(Number(p.softFrom) || Math.max(10, hard - 16));
    const softStep = Number(p.softStep) || 0.06;
    const trials = Math.round(Number(p.trials) || 2000);
    if (!(hard >= 30 && hard <= 200)) return null;
    if (!(base > 0 && base <= 0.2)) return null;
    if (!(softFrom >= 10 && softFrom < hard)) return null;
    if (!(softStep > 0 && softStep <= 0.2)) return null;
    if (!(trials >= 500 && trials <= 5000)) return null;
    return { type: type, params: { hard: hard, p: base, softFrom: softFrom, softStep: softStep, trials: trials } };
  }
  if (type === "prism") {
    const medium = p.medium === "water" ? "water" : "glass";
    const angle = (p.angle == null || p.angle === "") ? 49 : Number(p.angle);
    if (!(angle >= 42 && angle <= 62)) return null;
    return { type: type, params: { medium: medium, angle: Math.round(angle) } };
  }
  if (type === "pendulum") {
    const length = (p.length == null || p.length === "") ? 1 : Number(p.length);
    const gravity = (p.gravity == null || p.gravity === "") ? 9.8 : Number(p.gravity);
    const mass = (p.mass == null || p.mass === "") ? 0.5 : Number(p.mass);
    const amplitude = (p.amplitude == null || p.amplitude === "") ? 20 : Number(p.amplitude);
    if (!(length >= 0.4 && length <= 2)) return null;
    if (!(gravity >= 1.6 && gravity <= 24.8)) return null;
    if (!(mass >= 0.5 && mass <= 2)) return null;
    if (!(amplitude >= 10 && amplitude <= 30)) return null;
    return { type: type, params: {
      length: Math.round(length * 100) / 100,
      gravity: Math.round(gravity * 10) / 10,
      mass: Math.round(mass * 10) / 10,
      amplitude: Math.round(amplitude)
    } };
  }
  return null;
}

export function sanitizeGeneratedExperiment(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.needed === false) return null;
  let html = String(raw.html || "").trim();
  if (!html) return null;
  const fence = html.match(/^```(?:html)?\s*([\s\S]*?)```$/i);
  if (fence) html = fence[1].trim();
  if (!html || html.length > 64000) return null;
  const height = Math.max(260, Math.min(480, Math.round(Number(raw.height) || 360)));
  const clean = (v, n) => String(v == null ? "" : v).replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
  const title = clean(raw.title, 80) || "互动实验";
  const form = clean(raw.form, 40);
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => clean(t, 12)).filter(Boolean).slice(0, 4)
    : [];
  return { type: "generated", params: { html: html, height: height, title: title, form: form, tags: tags } };
}

export function isNeededFalseValue(v) {
  return v === false || v === 0 ||
    /^(false|no|0|不需要|否)$/i.test(String(v == null ? "" : v).trim());
}

// 去掉 form 里与标题重复的部分，留下能给人看的形式名
// 例：「视角切换*张角滑块」+ 标题「视角切换：…」→「张角滑块」
export function formLabelFor(form, title) {
  const parts = String(form == null ? "" : form)
    .split(/[×*·、,，\/／+＋]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const t = String(title == null ? "" : title).toLowerCase();
  const seen = new Set();
  const keep = [];
  parts.forEach((p) => {
    const k = p.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    if (p.length >= 2 && t && t.indexOf(k) !== -1) return;
    keep.push(p);
  });
  return keep.join(" · ").slice(0, 60);
}

export function parseExperimentMeta(head) {
  if (!head) return { needed: true };
  try {
    const obj = parseJSONLoose(head);
    if (obj && typeof obj === "object") return obj;
  } catch (e) { /* 继续按行解析 */ }
  const meta = {};
  head.split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*(needed|title|height|reason|form|tags)\s*[:：]\s*(.+?)\s*$/i);
    if (!m) return;
    const key = m[1].toLowerCase();
    const val = m[2].replace(/^["'“”]|["'“”]$/g, "").trim();
    if (key === "tags") meta.tags = val.split(/[,，、\s]+/).filter(Boolean).slice(0, 4);
    else meta[key] = val;
  });
  if (typeof meta.needed === "string") {
    meta.needed = !isNeededFalseValue(meta.needed);
  }
  if (!("needed" in meta)) meta.needed = true;
  return meta;
}

// 兼容三种返回：---HTML--- 分隔、旧 JSON 包 HTML、直接一段 HTML
export function parseExperimentResponse(text) {
  let raw = String(text || "").trim();
  if (!raw) return { needed: true, error: "接口返回空内容" };
  raw = raw.replace(/^```[^\n]*\n/, "").replace(/\n```\s*$/, "").trim();

  let meta = null;
  let html = "";

  // 旧格式：整个响应是一个 JSON 对象（必须带非空 html，或是拒绝/纯元信息）
  if (/^\s*\{/.test(raw)) {
    try {
      const obj = parseJSONLoose(raw);
      if (obj && typeof obj === "object") {
        if (typeof obj.html === "string" && obj.html.trim()) {
          meta = obj;
          html = obj.html;
        } else if (isNeededFalseValue(obj.needed)) {
          meta = obj;
        } else if (!/(?:^|\n)\s*-{2,}\s*HTML\s*-{2,}/i.test(raw)) {
          meta = obj;
        }
      }
    } catch (e) { /* 继续 */ }
  }

  if (!meta) {
    const marker = raw.match(/(?:^|\n)\s*-{2,}\s*HTML\s*-{2,}\s*(?:\r?\n|$)/i);
    if (marker) {
      const head = raw.slice(0, marker.index).trim();
      html = raw.slice(marker.index + marker[0].length).trim();
      html = html.replace(/(?:^|\n)\s*-{2,}\s*END\s*-{2,}[\s\S]*$/i, "").trim();
      meta = parseExperimentMeta(head);
    }
  }

  // 只有元信息、没有 HTML 的纯文本（如 needed: false / reason: ...）
  if (!meta && /(?:^|\n)\s*(needed|title|height)\s*[:：]/i.test(raw)) {
    meta = parseExperimentMeta(raw);
  }

  if (!meta && /^\s*</.test(raw)) {
    meta = { needed: true };
    html = raw;
  }

  // 抢救：模型把 HTML 放进代码块
  if (!meta) {
    const fence = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (fence && /^\s*</.test(fence[1])) {
      meta = { needed: true };
      html = fence[1].trim();
    }
  }

  // 抢救：JSON 转义坏了，但文档本身还在，从 <!doctype/<html 捞到最后 </html>
  if (!meta) {
    const start = raw.search(/<!doctype\s+html|<html[\s>]/i);
    if (start >= 0) {
      let candidate = raw.slice(start);
      const end = candidate.search(/<\/html>/i);
      if (end >= 0) candidate = candidate.slice(0, end + 7);
      candidate = candidate.replace(/(?:^|\n)\s*-{2,}\s*END\s*-{2,}[\s\S]*$/i, "").trim();
      meta = { needed: true };
      html = candidate;
    }
  }

  if (!meta) return { needed: true, error: "没有找到实验元信息（输出格式不对）" };
  if (isNeededFalseValue(meta.needed)) {
    return { needed: false, reason: String(meta.reason || "") };
  }
  if (!html && meta.html) html = String(meta.html);
  html = html.replace(/^```(?:html)?\s*/i, "").replace(/```\s*$/i, "").trim();
  if (!html) return { needed: true, error: "模型没有给出 HTML" };
  const spec = sanitizeGeneratedExperiment({ needed: true, title: meta.title, height: meta.height, html: html, form: meta.form, tags: meta.tags });
  if (!spec) return { needed: true, error: html.length > 64000 ? "HTML 太长（超过 64KB）" : "HTML 不可用" };
  return { needed: true, spec: spec };
}

// 把模型生成的文档包进固定 CSP：禁网络、禁外部资源、禁表单；它将在 opaque-origin 沙箱里运行
export function wrapGeneratedHtml(html) {
  const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; media-src data: blob:; form-action \'none\'; base-uri \'none\'">';
  const base = '<style>html,body{margin:0;min-height:100%;background:#141413;color:#faf9f5;color-scheme:dark;font-family:Bahnschrift,DengXian,"Microsoft YaHei",sans-serif}*{box-sizing:border-box}</style>';
  const bridge = '<script>' +
    'window.jiangtouReadout=function(d){try{var o=d||{};parent.postMessage({source:"jiangtou-experiment",type:"readout",label:String(o.label||""),summary:String(o.summary||""),explain:String(o.explain||"")},"*")}catch(e){}};' +
    '(function(){function r(){try{var h=Math.ceil((document.documentElement&&document.documentElement.scrollHeight)||(document.body&&document.body.scrollHeight)||0);if(h>0)parent.postMessage({source:"jiangtou-experiment",type:"height",height:h},"*")}catch(e){}}window.addEventListener("load",r);window.addEventListener("resize",r);if(window.ResizeObserver){try{new ResizeObserver(r).observe(document.documentElement)}catch(e){}}setTimeout(r,80);setTimeout(r,400);setTimeout(r,1200)})();' +
    '</script>';
  return '<!doctype html><html><head><meta charset="utf-8">' + csp + base + bridge +
    '</head><body>' + html + '</body></html>';
}

export function sanitizeBlock(b) {
  if (!b || typeof b !== "object") throw new Error("讲解块的格式不对");
  const title = b.title ?? b.heading ?? b.name;
  let body = b.body ?? b.paragraphs ?? b.content;
  if (typeof body === "string") body = body.split(/\n+/);
  if (Array.isArray(body)) {
    body = body
      .map((x) => (x && typeof x === "object" ? String(x.text ?? x.p ?? x.paragraph ?? "") : String(x)))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof title !== "string" || !title.trim() || !Array.isArray(body) || !body.length) {
    throw new Error("讲解块的格式不对");
  }
  const probeRaw = b.probe ?? b.check ?? b.probe_data;
  return {
    title: String(title).trim(),
    body: body,
    probe: sanitizeProbe(probeRaw),
    interactive: sanitizeInteractive(b.interactive)
  };
}

export function fallbackConclusion(d) {
  const points = d.history.map((h) =>
    h.title + (h.verdict === "shaky" ? "（当时还晃着）" : "")
  );
  points.push("把这条线用自己的话复述一遍——复述得出来，才是真的站稳了。");
  return { title: "结论（按这次走的路线收口）", points: points };
}

/* ---------- 动态流程 ---------- */

export function sanitizeStep(o) {
  if (!o || typeof o !== "object") throw new Error("返回结构不对");
  const a = o.assessment || {};
  const assessment = {
    verdict: a.verdict === "shaky" ? "shaky" : "firm",
    note: String(a.note || "")
  };
  const action = ["next", "deepen", "reexplain", "conclude", "answer"].includes(o.action)
    ? o.action
    : "next";

  let block = null;
  if (action === "next" || action === "deepen" || action === "reexplain") {
    block = sanitizeBlock(o.block);
  }

  let conclusion = null;
  if (action === "conclude") {
    const c = o.conclusion || {};
    conclusion = {
      title: String(c.title || "结论"),
      points: Array.isArray(c.points) ? c.points.map(String) : []
    };
    if (!conclusion.points.length) conclusion = null; // 交给 fallback
  }

  const reply = String(o.reply || "");
  let outline = null;
  if (Array.isArray(o.outline) && o.outline.length) {
    outline = o.outline.map(String).slice(0, LIMITS.maxBlocks);
  }
  return { assessment: assessment, action: action, block: block, conclusion: conclusion, reply: reply, outline: outline };
}

export function sanitizeQuizQuestions(o) {
  const arr = o && Array.isArray(o.questions) ? o.questions : [];
  const out = [];
  arr.forEach((q) => {
    if (!q || typeof q.question !== "string") return;
    if (q.type === "short") {
      out.push({
        type: "short",
        question: String(q.question),
        rubric: Array.isArray(q.rubric) ? q.rubric.map(String) : [],
        explain: ""
      });
    } else if (Array.isArray(q.options) && q.options.length >= 2 &&
               typeof q.correct === "number" && q.correct >= 0 && q.correct < q.options.length) {
      out.push({
        type: "choice",
        question: String(q.question),
        options: q.options.map(String),
        correct: q.correct,
        explain: String(q.explain || "")
      });
    }
  });
  return out.slice(0, 4);
}

