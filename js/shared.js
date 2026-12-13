/* 共享：状态、路由外壳、配置、档案、题目标记、敲一敲小件 */

"use strict";

/* ============================================================
   讲透 · 演示版
   两种引擎：
   1) 剧本模式（内置四篇）：固定块，完整走一遍「讲解 → 敲 → 晃了换讲法 → 结论」。
   2) 自由模式（需要 API Key）：动态引擎——一块一块现场生成，
      每答完一块由模型评估、决定继续 / 加深 / 换讲法 / 收口，
      客户端用硬边界（块数、加深次数、调用次数、token 预算）关住开销。
   ============================================================ */

export const $ = (s) => document.querySelector(s);

export const SCREEN_IDS = ["start", "loading", "lesson", "review", "diagnosis", "teachback", "end"];
export let wipeToken = 0;

export function show(id) {
  const ids = SCREEN_IDS;
  const target = document.getElementById("screen-" + id);
  if (!target) return;

  const current = ids.find(
    (k) => !document.getElementById("screen-" + k).classList.contains("hidden")
  );
  if (current === id) {
    // 已经在目标界面：作废排队中的转场，防止它稍后把界面切走
    wipeToken += 1;
    const pendingWipe = document.getElementById("wipe");
    pendingWipe.classList.remove("on", "off");
    window.scrollTo({ top: 0 });
    return;
  }

  const swap = () => {
    ids.forEach((k) => {
      document.getElementById("screen-" + k).classList.toggle("hidden", k !== id);
    });
    window.scrollTo({ top: 0 });
  };

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    swap();
    return;
  }

  const wipe = document.getElementById("wipe");
  const token = ++wipeToken;
  wipe.classList.remove("off");
  wipe.classList.add("on");
  window.setTimeout(() => {
    if (token !== wipeToken) return;
    swap();
    wipe.classList.remove("on");
    wipe.classList.add("off");
    window.setTimeout(() => {
      if (token === wipeToken) wipe.classList.remove("off");
    }, 440);
  }, 360);
}

/* ================= 块间转场与小动效件 ================= */

export let vtPending = false;

export function renderWithTransition(fn) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduce || vtPending) {
    fn();
    return;
  }
  vtPending = true;
  const root = document.documentElement;
  let ran = false;
  const run = () => {
    if (ran) return;
    ran = true;
    fn();
  };
  const done = () => {
    vtPending = false;
    root.classList.remove("vt-running");
  };
  root.classList.add("vt-running");
  window.setTimeout(run, 350); // 渲染被节流时兜底，保证内容照常更新
  const t = document.startViewTransition(run);
  t.ready.catch(() => {});
  t.updateCallbackDone.catch(() => {});
  t.finished.catch(() => {}).finally(done);
  window.setTimeout(done, 900);
}

export function setIndexText(node, text) {
  if (!node || node.textContent === text) return;
  node.textContent = text;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && node.animate) {
    node.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
      { duration: 320, easing: "cubic-bezier(.2,.7,.2,1)" }
    );
  }
}

/* ================= 边界（自由模式） ================= */

export { LIMITS } from './constants.js';
import { saveResume } from './resume.js';
import { addShakyPoints } from './review-store.js';

/* ================= 内置示例（剧本模式） ================= */

export const state = {
  mode: null,        // 'static' | 'dynamic'
  lesson: null,      // 剧本模式的数据
  idx: 0,
  phase: "read",     // read | alt（剧本模式）
  statuses: [],      // 剧本模式每块状态
  dyn: null,         // 自由模式的状态
  cfg: loadApiConfig(),
  feynman: null,     // 收口后的费曼复述 {text, clarity, gaps, rewrite}
  report: null,      // 收口报告数据
  quiz: null,        // 收口小测 {mode, questions, resolved, graded}
  endFuzzy: [],      // 收口页已展示的敲晃项（供小测追加）
  experiment: null,  // 受控互动实验的读数（预测/实际/错刀/解释）
  archiveEntry: null, // 本次写入复习档案的条目
  review: null,      // 复习队列会话
  diagnosis: null,   // 诊断模式会话
  lastDiagnosis: null, // 最近一次诊断结果，带进动态课报告做前后对比
  teachback: null    // 你讲我听会话
};

export function loadApiConfig() {
  const cfg = { provider: "anthropic", apiKey: "", baseUrl: "", model: "", persona: "", answerRules: "", quizRules: "" };
  try {
    const raw = localStorage.getItem("jiangtou_cfg");
    if (raw) Object.assign(cfg, JSON.parse(raw));
  } catch (e) { /* 旧数据坏了就忽略 */ }
  if (!cfg.apiKey) {
    const legacy = localStorage.getItem("jiangtou_key");
    if (legacy) cfg.apiKey = legacy;
  }
  return cfg;
}

export function saveApiConfig() {
  try { localStorage.setItem("jiangtou_cfg", JSON.stringify(state.cfg)); } catch (e) {}
}

export function apiReady() {
  return !!(state.cfg && state.cfg.apiKey);
}

export const DEFAULT_PERSONA = "语气沉稳，像一位耐心的教练；先结论后解释，不列条目，不说教。";
export const DEFAULT_ANSWER_RULES = "用中文口语；先说结论，再给解释；不列条目；每次回答克制、简短。";
export const DEFAULT_QUIZ_RULES = "所有选项长度尽量相近，避免正确答案明显最长；正确选项的位置随机分布，不要固定在某个字母；错误选项要对应真实误区、看起来同样可信；题干不泄露答案。";

export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

export function fillBody(paragraphs) {
  const bodyEl = $("#block-body");
  bodyEl.textContent = "";
  paragraphs.forEach((p) => bodyEl.appendChild(el("p", null, p)));
}

export function renderProbe(probe, onChoose) {
  $("#probe-q").textContent = probe.question;

  const note = $("#probe-note");
  note.className = "probe-note hidden";
  note.textContent = "";

  const box = $("#probe-options");
  box.textContent = "";
  const letters = ["A", "B", "C", "D"];
  probe.options.forEach((text, i) => {
    const btn = el("button", "option");
    btn.type = "button";
    btn.appendChild(el("span", "letter", letters[i] || "?"));
    btn.appendChild(el("span", null, text));
    btn.addEventListener("click", () => onChoose(i, probe, btn));
    box.appendChild(btn);
  });

  // 新的一块出现时，「敲一敲」面板扫一道光（同一次渲染只跑一遍）
  const probeEl = $("#probe");
  probeEl.classList.remove("scan");
  void probeEl.offsetWidth;
  probeEl.classList.add("scan");

  // 档案卡也跟着重放一次进场
  const card = $("#block-card");
  if (card) {
    card.classList.remove("pop");
    void card.offsetWidth;
    card.classList.add("pop");
  }

  $("#block-actions").textContent = "";
}

export function markOptions(probe, chosenIndex, clickedBtn) {
  document.querySelectorAll("#probe-options .option").forEach((btn, j) => {
    btn.disabled = true;
    if (j === probe.correct) btn.classList.add("correct");
    else if (btn === clickedBtn) btn.classList.add("wrong");
    else btn.classList.add("dim");
  });
}

export function showProbeNote(right, probe) {
  const note = $("#probe-note");
  note.classList.remove("hidden");
  note.classList.add(right ? "good" : "bad");
  note.textContent = right
    ? "站稳了。" + (probe.note || "")
    : "这块有点晃。" + (probe.explain || probe.note || "");
}

export function clearActions() {
  $("#block-actions").textContent = "";
}

export function setAssessment(text) {
  const box = $("#assessment");
  if (!text) {
    box.classList.add("hidden");
    $("#assessment-text").textContent = "";
    return;
  }
  box.classList.remove("hidden");
  $("#assessment-text").textContent = text;
}

export function hideDynamicUI() {
  $("#assessment").classList.add("hidden");
  $("#budget-line").classList.add("hidden");
  $("#btn-conclude").classList.add("hidden");
  $("#self-note").classList.add("hidden");
  $("#btn-again").classList.remove("hidden");
}

/* ============================================================
   二、剧本模式（内置示例，固定块）
   ============================================================ */

export const FUZZY_LABEL = {
  miss:  { cls: "amber", tag: "第一遍没站稳", why: "看到解释才过的——这处值得过两天再敲一次。" },
  alt:   { cls: "amber", tag: "换讲法才通", why: "原来的讲法没接上；下次从换过的那个角度想起来。" },
  stuck: { cls: "coral", tag: "带着问号走了", why: "这块还没通，回去时从这里开始。" }
};

export function renderFuzzyList(items) {
  const list = $("#fuzzy-list");
  list.textContent = "";
  items.forEach((it) => {
    const li = el("li");
    li.appendChild(el("span", "fz-tag " + it.cls, it.tag));
    li.appendChild(el("span", "fz-title", it.title));
    if (it.why) li.appendChild(el("span", "fz-why", it.why));
    list.appendChild(li);
  });
  $("#fuzzy-empty").classList.toggle("hidden", items.length > 0);
}

export function renderConclusion(title, points) {
  $("#conclusion-title").textContent = title;
  const ul = $("#conclusion-points");
  ul.textContent = "";
  points.forEach((p) => ul.appendChild(el("li", null, p)));
}

export function loadFlags() {
  try { return JSON.parse(localStorage.getItem("jiangtou_flags") || "[]"); } catch (e) { return []; }
}
export function flagsNote() {
  const list = loadFlags().slice(0, 5)
    .map((f) => String((f && f.q) || "").trim())
    .filter(Boolean);
  if (!list.length) return "";
  return "\n\n【用户标记过的问题】以下题目被用户标记过有问题，不要再原样复用，必要时改写或换题：\n" +
    list.map((q) => "- " + q.slice(0, 160)).join("\n");
}
export function showFlagToast(text) {
  let t = document.getElementById("flag-toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "flag-toast";
    t.className = "flag-toast";
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(showFlagToast._t);
  showFlagToast._t = setTimeout(() => t.classList.remove("show"), 4200);
}
export function flagQuestion(where, question) {
  const q = String(question || "").trim();
  if (!q) return;
  const list = loadFlags();
  if (!list.some((f) => String((f && f.q) || "") === q)) {
    list.unshift({ t: Date.now(), where: where || "题目", q: q.slice(0, 200) });
    try { localStorage.setItem("jiangtou_flags", JSON.stringify(list.slice(0, 20))); } catch (e) {}
  }
  showFlagToast("已在「" + (where || "题目") + "」记下这题；之后的生成会避开它（只存在本机）。");
}

export function sleepMs(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function loadArchive() {
  try { return JSON.parse(localStorage.getItem("jiangtou_archive") || "[]"); } catch (e) { return []; }
}

export function saveArchiveEntry(entry) {
  const list = loadArchive();
  list.unshift(entry);
  try { localStorage.setItem("jiangtou_archive", JSON.stringify(list.slice(0, 8))); } catch (e) {}
  refreshArchiveCard();
  if (entry && entry.title && Array.isArray(entry.shaky)) {
    addShakyPoints(entry.title, entry.shaky);
  }
}

export function updateArchiveEntry(patch) {
  const e = state.archiveEntry;
  if (!e) return;
  Object.assign(e, patch);
  const list = loadArchive();
  const i = list.findIndex((x) => x && x.id === e.id);
  if (i >= 0) {
    list[i] = e;
    try { localStorage.setItem("jiangtou_archive", JSON.stringify(list.slice(0, 8))); } catch (e2) {}
  }
  refreshArchiveCard();
  if (patch && Array.isArray(patch.shaky) && e.title) {
    addShakyPoints(e.title, patch.shaky);
  }
}

export function refreshArchiveCard() {
  const card = $("#archive-card");
  const text = $("#archive-text");
  const retest = $("#archive-retest");
  if (!card || !text) return;
  const latest = loadArchive().find((it) => it && it.shaky && it.shaky.length);
  if (!latest) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");
  const names = latest.shaky.slice(0, 3)
    .map((s) => String(s).split("：")[0].replace(/[。？!！]+$/, ""))
    .join("；");
  text.textContent = "上次《" + (latest.title || "未命名") + "》有 " + latest.shaky.length +
    " 处要回头：" + names + (latest.shaky.length > 3 ? " 等" : "") + "。";
  if (retest) {
    retest.disabled = !apiReady();
    retest.textContent = apiReady() ? "重测这些点" : "填好接口后可重测";
  }
}

/* ---------- 页面路由（自由模式的兜底跳转也会调用） ---------- */

export const PAGE_IDS = ["home", "files", "method", "settings"];

export function pageFromHash() {
  const h = location.hash.replace(/^#\/?/, "");
  return PAGE_IDS.includes(h) ? h : "home";
}

export function goPage(id, quiet) {
  if (!PAGE_IDS.includes(id)) id = "home";
  PAGE_IDS.forEach((p) => {
    const node = document.getElementById("page-" + p);
    if (node) node.classList.toggle("hidden", p !== id);
  });
  document.querySelectorAll(".nav-link").forEach((a) => {
    a.classList.toggle("active", a.dataset.page === id);
  });
  const wantHash = id === "home" ? "#/" : "#/" + id;
  if (history.replaceState && location.hash !== wantHash) {
    history.replaceState(null, "", wantHash);
  }
  if (!quiet) window.scrollTo({ top: 0 });
  if (id === "home" && window.__heroReady && window.__heroReplay) {
    window.__heroReplay();
  }
}

/* ---------- 小动效件（课中会调用） ---------- */

export function pingProbe() {
  if (!window.__ping) return;
  const probeEl = document.getElementById("probe");
  if (!probeEl) return;
  const r = probeEl.getBoundingClientRect();
  if (!r.width) return;
  const x = r.left + r.width / 2;
  const y = Math.max(60, Math.min(window.innerHeight - 60, r.top + r.height / 2));
  window.__ping(x, y, 1);
}

export function hideTyping() {
  const n = document.getElementById("thread-typing");
  if (n) n.remove();
}

/* ---------- 实验记录（生成实验的读数 / 用户解释） ---------- */

const FORMS_KEY = "jiangtou_forms";

export function loadRecentForms() {
  try {
    const list = JSON.parse(localStorage.getItem(FORMS_KEY) || "[]");
    return Array.isArray(list) ? list.map(String).filter(Boolean).slice(0, 12) : [];
  } catch (e) {
    return [];
  }
}

export function rememberForm(form) {
  const f = String(form || "").trim().slice(0, 40);
  if (!f) return;
  const list = loadRecentForms().filter((x) => x !== f);
  list.unshift(f);
  try { localStorage.setItem(FORMS_KEY, JSON.stringify(list.slice(0, 12))); } catch (e) {}
}

export function clearRecentForms() {
  try { localStorage.removeItem(FORMS_KEY); } catch (e) {}
}

export function upsertExperiment(blockKey, patch, options) {
  const d = state.dyn;
  if (!d) return null;
  const key = String(blockKey || "experiment");
  if (!Array.isArray(d.experiments)) d.experiments = [];
  let entry = d.experiments.find((e) => e.key === key);
  if (!entry) {
    entry = { key: key, blockTitle: "", title: "互动实验", prediction: "", readout: null, explain: "" };
    d.experiments.push(entry);
  }
  if (patch) Object.assign(entry, patch);
  if ((!options || options.persist !== false) && state.mode === "dynamic" && d.active) saveResume(d);
  return entry;
}



