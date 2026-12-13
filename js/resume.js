/* 断点续课：动态课快照的存取。只存课堂内容，不含接口配置或 Key */
import { sanitizeBlock, sanitizeGeneratedExperiment } from './sanitize.js';

const KEY = "jiangtou_resume";
const VERSION = 1;
const MAX_AGE = 30 * 24 * 3600 * 1000;

const clean = (v, n) => String(v == null ? "" : v).slice(0, n);
const clampInt = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

function cloneInteractive(spec) {
  if (!spec || typeof spec !== "object") return null;
  try { return JSON.parse(JSON.stringify(spec)); } catch (e) { return null; }
}

function snapshotBlock(b) {
  if (!b || !b.probe) return null;
  return {
    title: clean(b.title, 160),
    body: (Array.isArray(b.body) ? b.body : []).map((p) => clean(p, 4000)).slice(0, 12),
    probe: {
      question: clean(b.probe.question, 400),
      options: (Array.isArray(b.probe.options) ? b.probe.options : []).map((o) => clean(o, 400)).slice(0, 6),
      correct: clampInt(b.probe.correct, 5),
      note: clean(b.probe.note, 600),
      explain: clean(b.probe.explain, 900)
    },
    interactive: cloneInteractive(b.interactive)
  };
}

function snapshotHistory(list) {
  return (Array.isArray(list) ? list : []).slice(0, 16).map((h) => ({
    title: clean(h && h.title, 120),
    verdict: h && h.verdict === "firm" ? "firm" : "shaky",
    note: clean(h && h.note, 300)
  }));
}

function snapshotPlan(list, history, blockTitle) {
  const plan = (Array.isArray(list) ? list : []).map((t) => clean(t, 120)).filter(Boolean).slice(0, 16);
  while (plan.length < history.length) plan.push(clean(blockTitle, 120));
  if (!plan.length) plan.push(clean(blockTitle, 120));
  return plan;
}

function snapshotExperiments(list) {
  return (Array.isArray(list) ? list : []).slice(0, 8).map((e) => ({
    key: clean(e && e.key, 160),
    blockTitle: clean(e && e.blockTitle, 120),
    title: clean(e && e.title, 80),
    form: clean(e && e.form, 40),
    readout: e && e.readout ? {
      label: clean(e.readout.label, 80),
      summary: clean(e.readout.summary, 600),
      explain: clean(e.readout.explain, 600)
    } : null,
    explain: clean(e && e.explain, 600)
  }));
}

function snapshotDiagnosis(diag) {
  if (!diag || typeof diag !== "object") return null;
  const list = (arr) => (Array.isArray(arr) ? arr : []).map((x) => clean(x, 40)).filter(Boolean).slice(0, 6);
  const topic = clean(diag.topic, 80);
  const weak = list(diag.weak);
  const firm = list(diag.firm);
  if (!topic && !weak.length && !firm.length) return null;
  return { topic: topic, weak: weak, firm: firm };
}

export function snapshotFromDyn(d, now) {
  if (!d || !d.current || !d.question) return null;
  const block = snapshotBlock(d.current);
  if (!block || !block.title) return null;

  const history = snapshotHistory(d.history);
  const plan = snapshotPlan(d.plan, history, block.title);

  const genTried = {};
  const genFails = {};
  Object.keys(d.genTried || {}).slice(0, 16).forEach((k) => {
    if (d.genTried[k]) genTried[clean(k, 160)] = true;
  });
  Object.keys(d.genFails || {}).slice(0, 16).forEach((k) => {
    const n = clampInt(d.genFails[k], 9);
    if (n) genFails[clean(k, 160)] = n;
  });
  // 刷新时正在生成、还没有结果的块：允许续课时重试，别把“生成中”当成“试过了”
  const curKey = typeof d.current._key === "string" ? d.current._key : "";
  if (curKey && genTried[curKey] && !genFails[curKey]) delete genTried[curKey];

  return {
    v: VERSION,
    at: Number(now) || Date.now(),
    dyn: {
      question: clean(d.question, 500),
      title: clean(d.title, 200),
      plan: plan,
      history: history,
      current: block,
      calls: clampInt(d.calls, 99),
      tokens: clampInt(d.tokens, 10000000),
      deepens: clampInt(d.deepens, 8),
      alts: clampInt(d.alts, 99),
      reexplained: !!d.reexplained,
      experiments: snapshotExperiments(d.experiments),
      diagnosis: snapshotDiagnosis(d.diagnosis),
      genTried: genTried,
      genFails: genFails,
      genCount: clampInt(d.genCount, 99)
    }
  };
}

export function normalizeDynSnapshot(raw, now) {
  now = Number(now) || Date.now();
  if (!raw || raw.v !== VERSION) return null;
  const at = Number(raw.at) || 0;
  if (!at || now - at > MAX_AGE || at - now > 3600 * 1000) return null;
  const src = raw.dyn;
  if (!src || typeof src.question !== "string" || !src.question.trim()) return null;

  let block;
  try { block = sanitizeBlock(src.current); } catch (e) { return null; }
  // sanitizeBlock 会丢掉 generated 实验（它不在受控白名单里），单独按生成协议校验后挂回
  const ri = src.current && src.current.interactive;
  if (ri && ri.type === "generated") {
    const spec = sanitizeGeneratedExperiment(ri.params);
    if (spec) block.interactive = spec;
  }
  block._key = "b:" + String(block.title || "").trim().slice(0, 80);

  const history = snapshotHistory(src.history);
  const plan = snapshotPlan(src.plan, history, block.title);

  const genTried = {};
  const genFails = {};
  Object.keys(src.genTried || {}).slice(0, 16).forEach((k) => {
    if (src.genTried[k]) genTried[clean(k, 160)] = true;
  });
  Object.keys(src.genFails || {}).slice(0, 16).forEach((k) => {
    const n = clampInt(src.genFails[k], 9);
    if (n) genFails[clean(k, 160)] = n;
  });

  return {
    at: at,
    dyn: {
      question: clean(src.question, 500),
      title: clean(src.title, 200) || clean(src.question, 200),
      plan: plan,
      history: history,
      current: block,
      calls: clampInt(src.calls, 99),
      tokens: clampInt(src.tokens, 10000000),
      deepens: clampInt(src.deepens, 8),
      alts: clampInt(src.alts, 99),
      reexplained: !!src.reexplained,
      experiments: snapshotExperiments(src.experiments),
      diagnosis: snapshotDiagnosis(src.diagnosis),
      genTried: genTried,
      genFails: genFails,
      genCount: clampInt(src.genCount, 99)
    }
  };
}

export function loadResume() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    const snap = normalizeDynSnapshot(raw, Date.now());
    if (!snap && raw) localStorage.removeItem(KEY);
    return snap;
  } catch (e) {
    try { localStorage.removeItem(KEY); } catch (e2) {}
    return null;
  }
}

export function saveResume(d) {
  const snap = snapshotFromDyn(d);
  if (!snap) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(snap));
    return true;
  } catch (e) {
    return false;
  }
}

export function clearResume() {
  try { localStorage.removeItem(KEY); } catch (e) {}
}
