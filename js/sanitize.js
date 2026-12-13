/* 解析、清洗与协议边界（纯函数，可单测） */
import { LIMITS } from './constants.js';
import { parseSimExpr, SIM_KEY_RE } from './sim.js';
import { midiFromPitch } from './music.js';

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
  if (type === "recipe") {
    return sanitizeRecipe(p.kind ? p : raw);
  }
  return null;
}

/* ---------- 配方：模型只填内容与参数，渲染与动效由客户端负责 ---------- */

const RECIPE_KINDS = ["slider-bars", "ab-toggle", "timeline", "classify", "sim", "music", "chem", "diagram", "trace"];
const RECIPE_FORMS = {
  "slider-bars": "滑杆＋条形",
  "ab-toggle": "A/B 对比",
  "timeline": "时间轴",
  "classify": "分类判断",
  "sim": "实时模拟",
  "music": "旋律与音阶",
  "chem": "反应示意",
  "diagram": "图示",
  "trace": "算法追踪"
};

const cleanRecipeText = (v, n) => String(v == null ? "" : v)
  .replace(/[<>\u0000-\u001f]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .slice(0, n);

// 代码/公式用：保留 < >（渲染时走 textContent，不会变成标签），只去控制字符
const cleanCodeText = (v, n) => String(v == null ? "" : v)
  .replace(/[\u0000-\u001f]/g, " ")
  .replace(/\s+$/g, "")
  .slice(0, n);

function recipeNum(v, def, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}

/* 先猜：一句话问题 + 2–3 个短选项（没有合适选项时只留问题，让用户自己写） */
export function sanitizePredict(raw) {
  if (raw == null || raw === "") return null;
  if (typeof raw === "string") {
    const q = cleanRecipeText(raw, 80);
    return q ? { question: q, options: [] } : null;
  }
  if (typeof raw !== "object") return null;
  const question = cleanRecipeText(raw.question || raw.q || raw.prompt, 80);
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((o) => cleanRecipeText(o, 24)).filter(Boolean).slice(0, 3);
  if (!question && options.length < 2) return null;
  return {
    question: question || "动一动之后，结果会怎么变？",
    options: options.length >= 2 ? options : []
  };
}

/* 实时模拟：状态 + 滑杆 + 每步更新公式。公式先过白名单解析器，坏公式直接丢弃。 */
function sanitizeSimParams(raw) {
  const RESERVED = new Set(["dt", "t"]);
  const okKey = (key) => SIM_KEY_RE.test(key) && !RESERVED.has(key) &&
    !["pi", "e"].includes(key.toLowerCase());
  const seen = new Set();
  const vars = [];
  (Array.isArray(raw.vars) ? raw.vars : []).slice(0, 3).forEach((v) => {
    if (!v || typeof v !== "object") return;
    const key = String(v.key || "").trim();
    if (!okKey(key) || seen.has(key)) return;
    seen.add(key);
    const min = recipeNum(v.min, 0, -1e6, 1e6);
    const max = Math.max(min + 0.000001, recipeNum(v.max, min + 1, -1e6, 1e6));
    const range = max - min;
    const step = Math.min(recipeNum(v.step, range / 100, 0.000001, 1e6), range / 100);
    vars.push({
      key: key,
      label: cleanRecipeText(v.label, 40) || key,
      min: min,
      max: max,
      step: step,
      value: recipeNum(v.value, (min + max) / 2, min, max),
      unit: cleanRecipeText(v.unit, 8)
    });
  });
  if (!vars.length) return null;

  const state = [];
  (Array.isArray(raw.state) ? raw.state : []).slice(0, 3).forEach((s) => {
    if (!s || typeof s !== "object") return;
    const key = String(s.key || "").trim();
    if (!okKey(key) || seen.has(key)) return;
    seen.add(key);
    state.push({ key: key, label: cleanRecipeText(s.label, 40) || key, init: recipeNum(s.init, 0, -1e6, 1e6) });
  });
  if (!state.length) return null;

  const stateKeys = new Set(state.map((s) => s.key));
  const names = new Set([].concat(Array.from(stateKeys), vars.map((v) => v.key), ["dt", "t"]));
  const targets = new Set();
  const rules = [];
  const rawRules = (Array.isArray(raw.rules) ? raw.rules : []).slice(0, 4);
  for (let i = 0; i < rawRules.length; i++) {
    const r = rawRules[i];
    const text = typeof r === "string" ? r : (r && typeof r === "object" ? String(r.expr || r.rule || "") : "");
    const m = /^\s*([a-zA-Z][a-zA-Z0-9_]{0,15})\s*=\s*([\s\S]{1,200})$/.exec(text);
    if (!m) return null;
    const target = m[1];
    const expr = m[2].trim();
    if (!stateKeys.has(target) || targets.has(target)) return null;
    if (!parseSimExpr(expr, names).ok) return null;
    targets.add(target);
    rules.push({ target: target, expr: expr });
  }
  if (!rules.length) return null;

  const readouts = [];
  (Array.isArray(raw.readouts) ? raw.readouts : []).slice(0, 4).forEach((r) => {
    if (!r || typeof r !== "object") return;
    const expr = String(r.expr || "").trim();
    if (!expr || expr.length > 120 || !parseSimExpr(expr, names).ok) return;
    readouts.push({
      label: cleanRecipeText(r.label, 40) || expr,
      expr: expr,
      unit: cleanRecipeText(r.unit, 8),
      decimals: Math.round(recipeNum(r.decimals, 2, 0, 4))
    });
  });

  return {
    vars: vars,
    state: state,
    rules: rules,
    readouts: readouts,
    dt: recipeNum(raw.dt, 0.05, 0.01, 0.2),
    window: recipeNum(raw.window, 30, 5, 120)
  };
}

/* 旋律与音阶：音名 / MIDI、速度、最多两段旋律 */
function sanitizeMusicParams(raw) {
  const patterns = [];
  (Array.isArray(raw.patterns) ? raw.patterns : []).slice(0, 2).forEach((pat, i) => {
    if (!pat || typeof pat !== "object") return;
    const notes = [];
    (Array.isArray(pat.notes) ? pat.notes : []).slice(0, 24).forEach((n) => {
      if (n && typeof n === "object") {
        const midi = midiFromPitch(n.pitch != null ? n.pitch : n.p);
        if (midi == null) return;
        notes.push({ midi: midi, beats: recipeNum(n.beats != null ? n.beats : n.d, 1, 0.125, 4) });
      } else {
        const midi = midiFromPitch(n);
        if (midi == null) return;
        notes.push({ midi: midi, beats: 1 });
      }
    });
    if (notes.length >= 2) {
      patterns.push({ label: cleanRecipeText(pat.label, 40) || ("旋律 " + (i + 1)), notes: notes });
    }
  });
  if (!patterns.length) return null;
  return { tempo: recipeNum(raw.tempo, 120, 40, 200), patterns: patterns };
}

/* 化学反应：反应物 / 生成物 / 条件 / 能量；颜色只收 #rrggbb */
const CHEM_TYPES = ["combustion", "oxidation", "precipitation", "acid-base", "decomposition", "other"];

function sanitizeChemSpecies(list) {
  return (Array.isArray(list) ? list : []).slice(0, 3).map((s) => {
    if (!s || typeof s !== "object") return null;
    const formula = cleanRecipeText(s.formula, 24).replace(/[<>&]/g, "").replace(/\s+/g, "");
    const name = cleanRecipeText(s.name, 24);
    if (!formula && !name) return null;
    return {
      formula: formula || name,
      name: name,
      coef: Math.round(recipeNum(s.coef, 1, 1, 9)),
      color: /^#[0-9a-fA-F]{6}$/.test(String(s.color || "")) ? String(s.color) : ""
    };
  }).filter(Boolean);
}

function sanitizeChemParams(raw) {
  const reactants = sanitizeChemSpecies(raw.reactants);
  const products = sanitizeChemSpecies(raw.products);
  if (!reactants.length || !products.length) return null;
  return {
    reactants: reactants,
    products: products,
    condition: cleanRecipeText(raw.condition, 30),
    type: CHEM_TYPES.includes(raw.type) ? raw.type : "other",
    energy: ["exo", "endo", "neutral"].includes(raw.energy) ? raw.energy : "neutral",
    phenomenon: cleanRecipeText(raw.phenomenon, 80),
    temp: recipeNum(raw.temp, 25, 0, 100)
  };
}

/* 图示：示意图形，不是照片；坐标都落在 viewBox 内 */
function sanitizeDiagramParams(raw) {
  const vb = Array.isArray(raw.viewBox) ? raw.viewBox : [100, 60];
  const w = recipeNum(vb[0], 100, 40, 160);
  const h = recipeNum(vb[1], 60, 30, 120);
  const color = (v) => (/^#[0-9a-fA-F]{6}$/.test(String(v || "")) ? String(v) : "");
  const shapes = [];
  (Array.isArray(raw.shapes) ? raw.shapes : []).slice(0, 24).forEach((s) => {
    if (!s || typeof s !== "object") return;
    const type = String(s.type || "").toLowerCase();
    if (!["circle", "rect", "line", "arrow", "text"].includes(type)) return;
    const label = cleanRecipeText(s.label != null ? s.label : s.text, 40);
    if (type === "text" && !label) return;
    const shape = {
      type: type,
      label: label,
      fill: color(s.fill),
      stroke: color(s.stroke),
      x1: recipeNum(s.x1, 0, 0, w),
      y1: recipeNum(s.y1, 0, 0, h),
      x2: recipeNum(s.x2, 0, 0, w),
      y2: recipeNum(s.y2, 0, 0, h)
    };
    if (type === "circle") {
      shape.cx = recipeNum(s.cx, w / 2, 0, w);
      shape.cy = recipeNum(s.cy, h / 2, 0, h);
      shape.r = recipeNum(s.r, 8, 1, Math.min(w, h) / 2);
    }
    if (type === "rect") {
      shape.x = recipeNum(s.x, w / 4, 0, w);
      shape.y = recipeNum(s.y, h / 4, 0, h);
      shape.w = recipeNum(s.w, w / 2, 1, w);
      shape.h = recipeNum(s.h, h / 3, 1, h);
    }
    if (type === "line" || type === "arrow") {
      shape.x1 = recipeNum(s.x1, 0, 0, w);
      shape.y1 = recipeNum(s.y1, 0, 0, h);
      shape.x2 = recipeNum(s.x2, w, 0, w);
      shape.y2 = recipeNum(s.y2, h, 0, h);
    }
    if (type === "text") {
      shape.x = recipeNum(s.x, w / 2, 0, w);
      shape.y = recipeNum(s.y, h / 2, 0, h);
    }
    shapes.push(shape);
  });
  if (!shapes.length) return null;
  return { viewBox: [w, h], shapes: shapes };
}

/* 算法追踪：代码行 + 每一步的变量快照；模型只给数据，客户端负责高亮与单步 */
function sanitizeTraceParams(raw) {
  const code = (Array.isArray(raw.code) ? raw.code : []).slice(0, 16)
    .map((l) => cleanCodeText(typeof l === "string" ? l : (l && l.text), 100))
    .filter((l) => l.trim());
  if (!code.length) return null;

  const steps = [];
  (Array.isArray(raw.steps) ? raw.steps : []).slice(0, 24).forEach((s) => {
    if (!s || typeof s !== "object") return;
    const line = Math.round(recipeNum(s.line, 1, 1, code.length));
    const state = {};
    const src = s.state && typeof s.state === "object" ? s.state : {};
    Object.keys(src).slice(0, 6).forEach((k) => {
      const key = cleanRecipeText(k, 12).replace(/[^A-Za-z0-9_]/g, "");
      if (!key) return;
      const v = src[k];
      if (typeof v === "number") {
        if (!Number.isFinite(v)) return;
        state[key] = Math.round(v * 1000) / 1000;
      } else {
        state[key] = cleanCodeText(v, 20);
      }
    });
    steps.push({ line: line, state: state, note: cleanCodeText(s.note, 90) });
  });
  if (steps.length < 2) return null;

  return {
    input: cleanCodeText(raw.input, 100),
    code: code,
    steps: steps
  };
}

export function sanitizeRecipe(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kind = String(raw.kind || raw.recipe || "").trim();
  if (!RECIPE_KINDS.includes(kind)) return null;

  const params = {
    kind: kind,
    title: cleanRecipeText(raw.title, 80) || "互动实验",
    form: cleanRecipeText(raw.form, 40) || RECIPE_FORMS[kind],
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => cleanRecipeText(t, 12)).filter(Boolean).slice(0, 4) : [],
    conclusion: cleanRecipeText(raw.conclusion, 300),
    predict: sanitizePredict(raw.predict)
  };

  if (kind === "slider-bars") {
    const s = raw.slider && typeof raw.slider === "object" ? raw.slider : {};
    const min = recipeNum(s.min, 0, -1e9, 1e9);
    const max = Math.max(min + 0.000001, recipeNum(s.max, min + 100, -1e9, 1e9));
    const range = max - min;
    // 粗档位会让交互显得像切换预设：步进不超过范围的 1/100
    const step = Math.min(recipeNum(s.step, range / 100, 0.000001, 1e9), range / 100);
    const value = recipeNum(s.value, (min + max) / 2, min, max);
    const bars = (Array.isArray(raw.bars) ? raw.bars : []).slice(0, 4).map((b) => ({
      label: cleanRecipeText(b && b.label, 40),
      base: recipeNum(b && b.base, 0, -1e6, 1e6),
      per: recipeNum(b && b.per, 0, -1e6, 1e6)
    })).filter((b) => b.label);
    if (bars.length < 2) return null;
    params.slider = { label: cleanRecipeText(s.label, 40) || "参数", min: min, max: max, step: step, value: value, unit: cleanRecipeText(s.unit, 8) };
    params.bars = bars;
  }

  if (kind === "ab-toggle") {
    const a = raw.a && typeof raw.a === "object" ? raw.a : {};
    const b = raw.b && typeof raw.b === "object" ? raw.b : {};
    params.question = cleanRecipeText(raw.question, 80);
    params.unit = cleanRecipeText(raw.unit, 8);
    params.a = { label: cleanRecipeText(a.label, 40) || "A", value: recipeNum(a.value, 0, -1e6, 1e6), note: cleanRecipeText(a.note, 120) };
    params.b = { label: cleanRecipeText(b.label, 40) || "B", value: recipeNum(b.value, 0, -1e6, 1e6), note: cleanRecipeText(b.note, 120) };
  }

  if (kind === "timeline") {
    const events = (Array.isArray(raw.events) ? raw.events : []).slice(0, 8).map((e) => ({
      at: cleanRecipeText(e && e.at, 20),
      label: cleanRecipeText(e && e.label, 40),
      text: cleanRecipeText(e && e.text, 160)
    })).filter((e) => e.label);
    if (events.length < 2) return null;
    params.events = events;
  }

  if (kind === "classify") {
    const buckets = (Array.isArray(raw.buckets) ? raw.buckets : [])
      .map((b) => cleanRecipeText(b, 20)).filter(Boolean).slice(0, 4);
    if (buckets.length < 2) return null;
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 6).map((it) => ({
      text: cleanRecipeText(it && it.text, 80),
      bucket: Math.max(0, Math.min(buckets.length - 1, Math.round(Number(it && it.bucket) || 0)))
    })).filter((it) => it.text);
    if (items.length < 2) return null;
    params.buckets = buckets;
    params.items = items;
  }

  if (kind === "sim") {
    const sim = sanitizeSimParams(raw);
    if (!sim) return null;
    params.vars = sim.vars;
    params.state = sim.state;
    params.rules = sim.rules;
    params.readouts = sim.readouts;
    params.dt = sim.dt;
    params.window = sim.window;
  }

  if (kind === "music") {
    const music = sanitizeMusicParams(raw);
    if (!music) return null;
    params.tempo = music.tempo;
    params.patterns = music.patterns;
  }

  if (kind === "chem") {
    const chem = sanitizeChemParams(raw);
    if (!chem) return null;
    params.reactants = chem.reactants;
    params.products = chem.products;
    params.condition = chem.condition;
    params.type = chem.type;
    params.energy = chem.energy;
    params.phenomenon = chem.phenomenon;
    params.temp = chem.temp;
  }

  if (kind === "diagram") {
    const diagram = sanitizeDiagramParams(raw);
    if (!diagram) return null;
    params.viewBox = diagram.viewBox;
    params.shapes = diagram.shapes;
  }

  if (kind === "trace") {
    const trace = sanitizeTraceParams(raw);
    if (!trace) return null;
    params.input = trace.input;
    params.code = trace.code;
    params.steps = trace.steps;
  }

  return { type: "recipe", params: params };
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
  const goal = clean(raw.goal, 80);
  const reading = clean(raw.reading, 120);
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => clean(t, 12)).filter(Boolean).slice(0, 4)
    : [];
  return { type: "generated", params: { html: html, height: height, title: title, form: form, tags: tags, goal: goal, reading: reading, predict: sanitizePredict(raw.predict) } };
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
    const m = line.match(/^\s*(needed|title|height|reason|form|tags|goal|reading|predict)\s*[:：]\s*(.+?)\s*$/i);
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

  // 配方：一行 JSON，声明 kind，没有 HTML 标记
  if (/^\s*\{/.test(raw) && !/(?:^|\n)\s*-{2,}\s*HTML\s*-{2,}/i.test(raw)) {
    try {
      const obj = parseJSONLoose(raw);
      if (obj && typeof obj === "object" && !isNeededFalseValue(obj.needed) && (obj.kind || obj.recipe)) {
        const spec = sanitizeRecipe(obj);
        if (spec) return { needed: true, spec: spec };
        return { needed: true, error: "配方不可用（kind 或参数不合法）" };
      }
    } catch (e) { /* 不是 JSON，继续走 HTML 流程 */ }
  }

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
  const spec = sanitizeGeneratedExperiment({ needed: true, title: meta.title, height: meta.height, html: html, form: meta.form, tags: meta.tags, goal: meta.goal, reading: meta.reading, predict: meta.predict });
  if (!spec) return { needed: true, error: html.length > 64000 ? "HTML 太长（超过 64KB）" : "HTML 不可用" };
  return { needed: true, spec: spec };
}

// 把模型生成的文档包进固定 CSP：禁网络、禁外部资源、禁表单；它将在 opaque-origin 沙箱里运行
export function wrapGeneratedHtml(html) {
  const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; media-src data: blob:; form-action \'none\'; base-uri \'none\'">';
  const base = '<style>html,body{margin:0;min-height:100%;background:#141413;color:#faf9f5;color-scheme:dark;font-family:Bahnschrift,DengXian,"Microsoft YaHei",sans-serif}*{box-sizing:border-box}</style>';
  const bridge = '<script>' +
    'window.jiangtouReadout=function(d){try{var o=d||{};parent.postMessage({source:"jiangtou-experiment",type:"readout",label:String(o.label||""),summary:String(o.summary||""),explain:String(o.explain||"")},"*")}catch(e){}};' +
    '(function(){' +
    'function post(m){try{m.source="jiangtou-experiment";parent.postMessage(m,"*")}catch(e){}}' +
    'var mounted=false,frames=0,lastPost=0;' +
    'function mark(){if(mounted)return;mounted=true;post({type:"health",mounted:true,frames:frames})}' +
    'function loop(){frames+=1;if(!mounted)mark();var now=Date.now();if(now-lastPost>1000){lastPost=now;post({type:"health",mounted:true,frames:frames})}try{requestAnimationFrame(loop)}catch(e){}}' +
    'window.addEventListener("load",mark);' +
    'window.addEventListener("error",function(e){post({type:"error",message:String((e&&e.message)||"脚本错误")})});' +
    'window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;post({type:"error",message:String((r&&r.message)||r||"未处理的异步错误")})});' +
    'try{requestAnimationFrame(loop)}catch(e){}' +
    'setTimeout(mark,150);' +
    'function r(){try{var h=Math.ceil((document.documentElement&&document.documentElement.scrollHeight)||(document.body&&document.body.scrollHeight)||0);if(h>0)post({type:"height",height:h})}catch(e){}}' +
    'window.addEventListener("load",r);window.addEventListener("resize",r);if(window.ResizeObserver){try{new ResizeObserver(r).observe(document.documentElement)}catch(e){}}setTimeout(r,80);setTimeout(r,400);setTimeout(r,1200);' +
    'function blankNow(){' +
    'var cs=document.querySelectorAll("canvas"),svgs=document.querySelectorAll("svg"),i,j;' +
    'if(!cs.length&&!svgs.length)return false;' +
    'for(i=0;i<cs.length;i++){var c=cs[i],w=c.width||0,h=c.height||0;if(w<20||h<20)continue;var ctx=c.getContext&&c.getContext("2d");if(!ctx)continue;var d;' +
    'try{d=ctx.getImageData(0,0,Math.min(w,64),Math.min(h,64)).data}catch(e){return false}' +
    'for(j=4;j<d.length;j+=16){if(Math.abs(d[j]-d[0])>6||Math.abs(d[j+1]-d[1])>6||Math.abs(d[j+2]-d[2])>6)return false}}' +
    'for(i=0;i<svgs.length;i++){if(svgs[i].querySelector("path,rect,circle,line,text,polyline,polygon"))return false}' +
    'return true}' +
    'var blankPosted=false;' +
    'function scanBlank(){if(blankPosted)return;try{if(blankNow()){blankPosted=true;post({type:"blank"})}}catch(e){}}' +
    'setTimeout(scanBlank,1600);setTimeout(scanBlank,4500);' +
    '})();' +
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
        explain: String(q.explain || ""),
        point: String(q.point == null ? "" : q.point).replace(/\s+/g, " ").trim().slice(0, 40)
      });
    }
  });
  return out.slice(0, 4);
}

