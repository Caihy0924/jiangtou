/* 设定、路由、事件绑定与页面动效 */
import { $, LIMITS, apiReady, clearRecentForms, el, flagQuestion, goPage, loadArchive, loadRecentForms, pageFromHash, refreshArchiveCard, saveApiConfig, show, state } from './shared.js';
import { LESSONS } from './data.js';
import { callModel, callModelJSON } from './api.js';
import { dynAsk, dynContinue, dynSpeak, resumeDyn, saveDynNow, startWithQuestion } from './dynamic.js';
import { startLesson } from './lesson.js';
import { FEYNMAN_SYSTEM } from './prompts.js';
import { buildReportMarkdown, buildReportText, renderFeynmanResult, renderLocalFeynman, renderReport, startQuiz } from './report.js';
import { loadLab, removeLabExperiment } from './lab.js';
import { formLabelFor } from './sanitize.js';
import { clearResume, loadResume } from './resume.js';
import { dueReview, postponeReview } from './review-store.js';
import { leaveReview, startReview } from './review.js';
import { formatStats, loadStats, resetStats } from './exp-stats.js';
import { leaveDiagnosis, startDiagnosis } from './diagnosis.js';
import { startMaterial } from './material.js';
import { leaveTeachback, openTeachback } from './teachback.js';

/* ============================================================
   五、事件绑定
   ============================================================ */

let askMode = "teach";
let askDynamicToken = 0;
const modeBtns = [...document.querySelectorAll(".mode-btn")];
const modeGroup = $(".ask-modes");
const modeThumb = $(".ask-modes-thumb");

function positionModeThumb() {
  if (!modeGroup || !modeThumb) return;
  const active = modeBtns.find((b) => b.classList.contains("is-on"));
  if (!active) return;
  const gr = modeGroup.getBoundingClientRect();
  const ar = active.getBoundingClientRect();
  modeThumb.style.width = Math.max(0, ar.width - 2) + "px";
  modeThumb.style.transform = "translateX(" + Math.max(0, ar.left - gr.left - 1) + "px)";
  modeGroup.classList.add("is-ready");
}

function renderAskDynamic(mode) {
  const box = $("#ask-dynamic");
  const samples = $("#ask-samples");
  const q = $("#question");
  if (samples) samples.classList.toggle("is-off", mode !== "teach");
  if (q) q.classList.toggle("mode-material", mode === "material");
  if (!box) return;
  box.classList.add("is-out");
  const token = ++askDynamicToken;
  window.setTimeout(() => {
    if (token !== askDynamicToken) return;
    box.textContent = "";
    if (mode === "diag") {
      box.appendChild(el("p", "ask-dyn-note", "5–7 道诊断题 · 按漏洞排课。试试："));
      const chips = el("div", "mode-chips");
      ["树状数组", "二分边界", "DP 状态设计"].forEach((t) => {
        const b = el("button", "mode-chip", t);
        b.type = "button";
        b.addEventListener("click", () => {
          const qq = $("#question");
          qq.value = t;
          qq.focus();
        });
        chips.appendChild(b);
      });
      box.appendChild(chips);
    } else if (mode === "material") {
      box.appendChild(el("p", "ask-dyn-note", "材料只会发给你配置的模型；超过 12000 字会截断。"));
      const count = el("p", "ask-dyn-count", "已粘贴 " + (q ? q.value.trim().length : 0) + " 字");
      count.id = "mat-count";
      box.appendChild(count);
    } else if (mode === "teachback") {
      box.appendChild(el("p", "ask-dyn-note", "① 写一段复述 → ② 检查缺口 → ③ 按缺口开讲"));
    }
    box.classList.remove("is-out");
  }, 130);
}

function setAskMode(mode) {
  askMode = ["diag", "material", "teachback"].includes(mode) ? mode : "teach";
  modeBtns.forEach((b) => {
    const on = b.dataset.mode === askMode;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  positionModeThumb();
  const band = $("#ask-band-name");
  if (band) band.textContent = { teach: "输入", diag: "诊断", material: "材料", teachback: "复述" }[askMode];
  const bandNote = $("#ask-band-note");
  if (bandNote) {
    bandNote.textContent = {
      teach: "丢一个问题，或直接从档案开始",
      diag: "先查漏，再排课",
      material: "手里有材料，就让它拆开讲",
      teachback: "你来讲，它来挑刺"
    }[askMode];
  }
  const q = $("#question");
  const hint = $(".ask-hint");
  const label = $(".ask-go-label");
  if (q) {
    q.placeholder = askMode === "diag"
      ? "输入要诊断的主题，比如：树状数组"
      : askMode === "material"
        ? "把讲义、笔记或一段文章粘进来……"
        : askMode === "teachback"
          ? "你想讲哪个主题？比如：二分答案为什么对"
          : "把问题，或一个你想验证的结论丢进来……";
  }
  if (hint) {
    hint.textContent = {
      teach: "内置档案不用接口；自由模式需要先在「设定」里接入模型。",
      diag: "先出一组诊断题，找出漏洞再按漏洞开讲。",
      material: "材料会发给你配置的模型（最多前 12KB）。",
      teachback: "下一页用自己的话讲一遍，AI 只挑刺、不讲课。"
    }[askMode];
  }
  if (label) {
    label.textContent = { teach: "开始拆解", diag: "开始诊断", material: "开始拆解材料", teachback: "开始讲" }[askMode];
  }
  renderAskDynamic(askMode);
}

modeBtns.forEach((b) => b.addEventListener("click", () => setAskMode(b.dataset.mode)));

const questionBox = $("#question");
if (questionBox) {
  questionBox.addEventListener("input", () => {
    if (askMode !== "material") return;
    const c = $("#mat-count");
    if (c) c.textContent = "已粘贴 " + questionBox.value.trim().length + " 字";
  });
}
window.addEventListener("resize", positionModeThumb);
window.addEventListener("load", positionModeThumb);
positionModeThumb();

$("#ask-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#question").value;
  if (askMode === "diag") startDiagnosis(q);
  else if (askMode === "material") startMaterial(q);
  else if (askMode === "teachback") openTeachback(q);
  else startWithQuestion(q);
});

$("#btn-diag-exit").addEventListener("click", leaveDiagnosis);
$("#btn-tb-exit").addEventListener("click", leaveTeachback);
$("#btn-quiz-timed").addEventListener("click", () => {
  if (state.quiz) return;
  startQuiz({ timed: 8 });
});

document.querySelectorAll(".sample-q").forEach((btn) => {
  btn.addEventListener("click", () => {
    const q = $("#question");
    q.value = btn.textContent.trim();
    q.dispatchEvent(new Event("input", { bubbles: true }));
    q.focus();
  });
});

document.querySelectorAll(".toc-link[data-scroll]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.scroll);
    if (!target) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  });
});

$("#question").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    startWithQuestion($("#question").value);
  }
});

$("#btn-speak").addEventListener("click", dynSpeak);
$("#btn-ask").addEventListener("click", dynAsk);

document.querySelectorAll("[data-lesson]").forEach((chip) => {
  chip.addEventListener("click", () => startLesson(LESSONS[chip.dataset.lesson]));
});

$("#btn-quit").addEventListener("click", () => {
  const wasDynamic = state.mode === "dynamic";
  if (state.dyn) state.dyn.active = false;
  if (wasDynamic) clearResume();
  show("start");
  refreshResumeStrip();
  refreshReviewStrip();
});
$("#btn-new").addEventListener("click", () => {
  show("start");
  refreshResumeStrip();
  refreshReviewStrip();
});
$("#btn-again").addEventListener("click", () => {
  if (state.mode === "static" && state.lesson) startLesson(state.lesson);
});

$("#btn-conclude").addEventListener("click", () => {
  if (state.mode !== "dynamic" || !state.dyn || state.dyn.busy) return;
  state.dyn.lastAnswer = null;
  state.dyn.plan.push("收口"); // 不影响逻辑，只是让进度条提前显示终点
  dynContinue("conclude");
});

/* ================= 接口配置 ================= */

export const apiProvider = $("#api-provider");
export const apiKeyInput = $("#api-key");
export const apiBaseInput = $("#api-base");
export const apiModelInput = $("#api-model");
export const apiStatus = $("#api-status");
export const fieldBase = $("#field-base");

apiProvider.value = state.cfg.provider || "anthropic";
apiKeyInput.value = state.cfg.apiKey || "";
apiBaseInput.value = state.cfg.baseUrl || "";
apiModelInput.value = state.cfg.model || "";

export function refreshApiSummary() {
  const summary = $("#api-summary");
  if (!summary) return;
  if (!apiReady()) {
    summary.textContent = "尚未配置接口。支持 Anthropic 官方 API，也支持任意 OpenAI 兼容接口（DeepSeek、Moonshot、本地网关等）。";
    return;
  }
  const name = state.cfg.provider === "compat" ? "OpenAI 兼容接口" : "Anthropic 官方接口";
  const model = state.cfg.model || (state.cfg.provider === "compat" ? "默认模型" : "claude-opus-5-5");
  summary.textContent = name + " · " + model + " · Key 已保存在本机浏览器。";
}

export function syncProviderField() {
  const compat = apiProvider.value === "compat";
  fieldBase.classList.toggle("hidden", !compat);
  apiModelInput.placeholder = compat ? "deepseek-chat / moonshot-v1-8k …" : "claude-opus-5-5";
}

export function openApiModal() {
  goPage("settings");
}

export function closeApiModal() {
  goPage("home");
}

export function readApiForm() {
  return {
    provider: apiProvider.value,
    apiKey: apiKeyInput.value.trim(),
    baseUrl: apiBaseInput.value.trim(),
    model: apiModelInput.value.trim()
  };
}

apiProvider.addEventListener("change", syncProviderField);
syncProviderField();

$("#api-save").addEventListener("click", () => {
  state.cfg = Object.assign({}, state.cfg, readApiForm());
  saveApiConfig();
  apiStatus.textContent = apiReady()
    ? "接口已保存。回首页输入问题，或去档案里选一篇。"
    : "还没有填 Key。";
});

$("#api-test").addEventListener("click", async () => {
  const cfg = readApiForm();
  if (!cfg.apiKey) {
    apiStatus.textContent = "先填 API Key。";
    return;
  }
  if (cfg.provider === "compat" && !cfg.baseUrl) {
    apiStatus.textContent = "OpenAI 兼容接口还需要 Base URL。";
    return;
  }
  apiStatus.textContent = "正在测试连接……";
  const t0 = performance.now();
  try {
    const r = await callModel("你是连接测试助手。", "只回复两个字：可用", cfg, 16);
    const ms = Math.round(performance.now() - t0);
    apiStatus.textContent = "连接成功 · " + ms + " ms · 返回：" + String(r.text).trim().slice(0, 24);
  } catch (err) {
    apiStatus.textContent = "连接失败：" + err.message;
  }
});

refreshApiSummary();

/* ================= 教练设定（人设与规则） ================= */

export const setPersona = $("#set-persona");
export const setAnswers = $("#set-answers");
export const setQuizRules = $("#set-quiz");

if (setPersona) {
  setPersona.value = state.cfg.persona || "";
  setAnswers.value = state.cfg.answerRules || "";
  setQuizRules.value = state.cfg.quizRules || "";
}

$("#set-save").addEventListener("click", () => {
  state.cfg.persona = setPersona.value.trim();
  state.cfg.answerRules = setAnswers.value.trim();
  state.cfg.quizRules = setQuizRules.value.trim();
  saveApiConfig();
  $("#set-status").textContent = "已保存。之后开始的会话会按这套设定来。";
});

$("#set-default").addEventListener("click", () => {
  setPersona.value = "";
  setAnswers.value = "";
  setQuizRules.value = "";
  state.cfg.persona = "";
  state.cfg.answerRules = "";
  state.cfg.quizRules = "";
  saveApiConfig();
  $("#set-status").textContent = "已恢复默认设定。";
});

/* ================= 费曼复述与报告复制 ================= */

$("#btn-feynman").addEventListener("click", async () => {
  const input = $("#feynman-input");
  const btn = $("#btn-feynman");
  const text = (input.value || "").trim();
  if (!text) {
    input.focus();
    return;
  }
  const title = state.mode === "dynamic" && state.dyn
    ? state.dyn.title
    : (state.lesson ? state.lesson.title : "");
  const canAsk = state.mode === "dynamic" && apiReady() &&
    state.dyn && state.dyn.tokens <= LIMITS.tokenBudget * 0.95;

  if (canAsk) {
    btn.disabled = true;
    btn.textContent = "正在看……";
    try {
      const { data, usage } = await callModelJSON(
        FEYNMAN_SYSTEM,
        JSON.stringify({ topic: title, explanation: text }),
        900
      );
      state.dyn.calls += 1;
      state.dyn.tokens += usage.input_tokens + usage.output_tokens;
      if (state.report) {
        state.report.calls = state.dyn.calls;
        state.report.tokens = state.dyn.tokens;
        renderReport(state.report);
      }
      const fb = {
        clarity: String(data.clarity || ""),
        gaps: Array.isArray(data.gaps) ? data.gaps.map(String) : [],
        rewrite: String(data.rewrite || "")
      };
      renderFeynmanResult(fb);
      state.feynman = { text: text, clarity: fb.clarity, gaps: fb.gaps, rewrite: fb.rewrite };
      btn.textContent = "已评过";
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "再试一次";
      const result = $("#feynman-result");
      result.classList.remove("hidden");
      result.textContent = "这一步没走通：" + err.message;
    }
  } else {
    state.feynman = { text: text };
    renderLocalFeynman();
    btn.disabled = true;
    btn.textContent = "已记下";
  }
});

$("#btn-copy").addEventListener("click", async () => {
  const btn = $("#btn-copy");
  const text = buildReportText();
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    btn.textContent = "已复制";
    window.setTimeout(() => { btn.textContent = "复制报告"; }, 1200);
  } catch (err) {
    btn.textContent = "复制失败";
    window.setTimeout(() => { btn.textContent = "复制报告"; }, 1200);
  }
});

$("#btn-download").addEventListener("click", () => {
  const btn = $("#btn-download");
  try {
    const md = buildReportMarkdown();
    const title = (state.report && state.report.title) || "讲透";
    const safe = String(title).replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "报告";
    const d = new Date();
    const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") +
      String(d.getDate()).padStart(2, "0");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "讲透-" + safe + "-" + stamp + ".md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    btn.textContent = "已下载";
    window.setTimeout(() => { btn.textContent = "下载 Markdown"; }, 1200);
  } catch (err) {
    btn.textContent = "下载失败";
    window.setTimeout(() => { btn.textContent = "下载 Markdown"; }, 1200);
  }
});

$("#btn-quiz").addEventListener("click", () => {
  if (state.quiz) return; // 进行中或已测过
  startQuiz();
});

/* ================= 复习档案（首页提醒） ================= */

$("#archive-close").addEventListener("click", () => {
  document.getElementById("archive-card").classList.add("hidden");
});

$("#archive-retest").addEventListener("click", () => {
  if (!apiReady()) {
    openApiModal();
    return;
  }
  const latest = loadArchive().find((it) => it && it.shaky && it.shaky.length);
  if (!latest) return;
  const points = latest.shaky.slice(0, 5).map((s) => String(s).replace(/[。]+$/, "")).join("；");
  $("#question").value = "复习模式：上次在《" + (latest.title || "") +
    "》里，这些地方我没站稳：" + points + "。请针对这几点先出几道敲一敲，检验我现在还糊不糊。";
  $("#start-note").textContent = "已把复习点填进输入框——按「开始拆解」开测。";
  window.scrollTo({ top: 0, behavior: "smooth" });
});

refreshArchiveCard();

/* ================= 我的实验作品集（档案页） ================= */

function refreshLabBand() {
  const listBox = $("#lab-list");
  const note = $("#lab-note");
  const empty = $("#lab-empty");
  const formsLine = $("#lab-forms");
  const clearBtn = $("#lab-clear-forms");
  if (!listBox) return;

  const items = loadLab();
  listBox.textContent = "";
  if (note) {
    note.textContent = items.length
      ? "已收藏 " + items.length + " / 6 个；之后生成实验会参考它们的结构"
      : "收藏过的实验会成为之后生成的参考";
  }
  if (empty) empty.classList.toggle("hidden", items.length > 0);

  items.forEach((item) => {
    const row = el("article", "lab-item");
    const head = el("div", "lab-item-head");
    head.appendChild(el("span", "lab-item-title", item.title));
    const form = formLabelFor(item.form, item.title);
    if (form) head.appendChild(el("span", "lab-item-form", form));
    row.appendChild(head);

    const bits = [];
    if (item.question) bits.push("来自「" + item.question + "」");
    if (item.blockTitle) bits.push("在「" + item.blockTitle + "」这一块");
    if (bits.length) row.appendChild(el("p", "lab-item-meta", bits.join(" · ")));

    const del = el("button", "linkbtn lab-item-del", "移除");
    del.type = "button";
    del.setAttribute("aria-label", "移除收藏：" + item.title);
    del.addEventListener("click", () => {
      removeLabExperiment(item.id);
      refreshLabBand();
    });
    row.appendChild(del);
    listBox.appendChild(row);
  });

  const forms = loadRecentForms();
  if (formsLine) {
    formsLine.textContent = forms.length
      ? "最近用过的形式：" + forms.slice(0, 6).join(" · ") +
        (forms.length > 6 ? " 等 " + forms.length + " 种" : "")
      : "还没有形式记忆——生成实验后，这里会记住用过的手法，下次自动换花样。";
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", forms.length === 0);
}

$("#lab-clear-forms").addEventListener("click", () => {
  clearRecentForms();
  refreshLabBand();
});

refreshLabBand();

/* ================= 断点续课 ================= */

function refreshResumeStrip() {
  const strip = $("#resume-strip");
  if (!strip) return;
  const snap = loadResume();
  if (!snap) {
    strip.classList.add("hidden");
    return;
  }
  const d = snap.dyn;
  $("#resume-title").textContent = d.title || d.question;
  const cur = Math.min(d.history.length + 1, d.plan.length);
  const day = new Date(snap.at);
  const when = (day.getMonth() + 1) + "月" + day.getDate() + "日 " +
    String(day.getHours()).padStart(2, "0") + ":" + String(day.getMinutes()).padStart(2, "0");
  $("#resume-meta").textContent = "第 " + cur + " / " + d.plan.length + " 块 · 上次 " + when;
  strip.classList.remove("hidden");
}

$("#btn-resume").addEventListener("click", () => {
  if (!apiReady()) {
    goPage("settings", true);
    $("#start-note").textContent = "继续上次的课需要接口——先把 Key（兼容接口还要 Base URL）填好。";
    return;
  }
  if (!resumeDyn()) refreshResumeStrip();
});

$("#btn-resume-drop").addEventListener("click", () => {
  clearResume();
  refreshResumeStrip();
});

window.addEventListener("pagehide", saveDynNow);

refreshResumeStrip();

/* ================= 复习队列 ================= */

function refreshReviewStrip() {
  const strip = $("#review-strip");
  if (!strip) return;
  const due = dueReview(Date.now());
  if (!due.length) {
    strip.classList.add("hidden");
    return;
  }
  const first = due[0];
  $("#review-strip-text").textContent = due.length + " 个上次没站稳的点" +
    (first && first.point ? " · 先看「" + first.point + "」" : "");
  $("#btn-review-start").textContent = "重测这 " + Math.min(3, due.length) + " 个";
  strip.classList.remove("hidden");
}

$("#btn-review-start").addEventListener("click", () => {
  if (!startReview()) refreshReviewStrip();
});
$("#btn-review-later").addEventListener("click", () => {
  postponeReview(dueReview(Date.now()).map((it) => it.id), Date.now());
  refreshReviewStrip();
});
$("#btn-review-exit").addEventListener("click", () => {
  leaveReview();
  refreshReviewStrip();
});
window.addEventListener("jiangtou:refresh-home", () => {
  refreshResumeStrip();
  refreshReviewStrip();
});

refreshReviewStrip();

/* ================= 实验健康指标（设置页） ================= */

function refreshExpStats() {
  const line = $("#exp-stats-line");
  const reset = $("#exp-stats-reset");
  if (!line) return;
  const s = loadStats();
  const has = s.cases > 0 || s.recipes > 0;
  if (!has) {
    line.textContent = "本机实验统计：还没有生成过实验。";
  } else {
    const f = formatStats(s);
    line.textContent = "本机实验统计（只存本机）：生成 " + s.cases + " 次 · 挂载 " + f.mountedRate +
      "% · 读数 " + f.readoutRate + "% · 自动重载 " + s.reloads + " · 自动重做 " + s.regens +
      " · 失败 " + s.failed +
      (s.recipes > 0 ? " ｜ 配方 " + s.recipes + " 次 · 读数 " + f.recipeReadoutRate + "%" : "");
  }
  if (reset) reset.classList.toggle("hidden", !has);
}

const statsResetBtn = $("#exp-stats-reset");
if (statsResetBtn) {
  statsResetBtn.addEventListener("click", () => {
    resetStats();
    refreshExpStats();
  });
}

refreshExpStats();

/* ================= 页面路由 ================= */

window.addEventListener("hashchange", () => {
  goPage(pageFromHash());
  refreshLabBand();
  refreshResumeStrip();
  refreshReviewStrip();
  refreshExpStats();
});

goPage(pageFromHash(), true);

/* ================= 试敲（方法页 + 首页） ================= */

(function tryProbe() {
  const DECKS = {
    binary: [
      { text: "答案范围不能超过 1e9", correct: false, why: "范围大不是问题——对数级别，1e18 也只要约 60 次。" },
      { text: "check 的判定必须随 x 单调", correct: true, why: "对。分界线只有一条，砍掉的半边才不会含答案。" },
      { text: "题目必须要求输出方案", correct: false, why: "输出方案通常能从答案反推；二分的命门是单调。" }
    ],
    gacha: [
      { text: "单抽的中奖概率变了", correct: false, why: "通常不改。保底是在第 90 抽强制触发，不是每抽都提高概率。" },
      { text: "出货所需抽数的分布", correct: true, why: "对。保底砍掉了长尾：一直不出的概率被压到 0，变的是分布形状。" },
      { text: "每次抽卡是否独立", correct: false, why: "保底本身就是跨抽的依赖——它反而打破了独立性。" }
    ]
  };
  const letters = ["A", "B", "C", "D"];

  document.querySelectorAll(".try[data-try]").forEach((block) => {
    const opts = DECKS[block.dataset.try];
    const wrap = block.querySelector(".try-options");
    const note = block.querySelector(".try-note");
    if (!opts || !wrap || !note) return;

    function reset() {
      wrap.textContent = "";
      note.classList.add("hidden");
      note.textContent = "";
      opts.forEach((o, i) => {
        const btn = el("button", "option try-option");
        btn.type = "button";
        btn.appendChild(el("span", "letter", letters[i]));
        btn.appendChild(el("span", null, o.text));
        btn.addEventListener("click", () => answer(i, btn));
        wrap.appendChild(btn);
      });
    }

    function answer(i, clicked) {
      wrap.querySelectorAll(".option").forEach((b, j) => {
        b.disabled = true;
        if (opts[j].correct) b.classList.add("correct");
        else if (b === clicked) b.classList.add("wrong");
        else b.classList.add("dim");
      });
      const ok = opts[i].correct;
      note.textContent = (ok ? "站稳了。" : "这块有点晃。") + opts[i].why;
      note.className = "try-note" + (ok ? " good" : "");
      const retry = el("button", "linkbtn", "再敲一次");
      retry.type = "button";
      retry.addEventListener("click", reset);
      note.appendChild(retry);

      const flag = el("button", "linkbtn flag-link", "这题有问题？");
      flag.type = "button";
      flag.addEventListener("click", () => flagQuestion("试敲", block.querySelector(".try-q").textContent));
      note.appendChild(flag);
      const r = wrap.getBoundingClientRect();
      if (window.__ping) window.__ping(r.left + r.width / 2, r.top + r.height / 2, 1);
    }

    reset();
  });
})();


/* ================= 滚动揭示 ================= */

document.documentElement.classList.add("js-anim");

export function revealVisible() {
  document.querySelectorAll(".reveal:not(.in)").forEach((node) => {
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
      node.classList.add("in");
    }
  });
}

export const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("in");
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });

export const revealSelector = ".foot";

document.querySelectorAll(revealSelector).forEach((node) => {
  node.classList.add("reveal");
  revealObserver.observe(node);
});

window.addEventListener("scroll", revealVisible, { passive: true });
window.addEventListener("resize", revealVisible);
revealVisible();

/* ================= 滚动进度线 ================= */

export function updateScrollline() {
  const line = document.getElementById("scrollline");
  if (!line) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
  line.style.width = (p * 100) + "%";
}
window.addEventListener("scroll", updateScrollline, { passive: true });
window.addEventListener("resize", updateScrollline);
updateScrollline();

/* ================= 开机入场 ================= */

(function bootIntro() {
  const boot = document.getElementById("boot");
  if (!boot) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    boot.remove();
    document.dispatchEvent(new Event("jiangtou:boot-done"));
    return;
  }

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.dispatchEvent(new Event("jiangtou:boot-done"));
    boot.classList.add("done");
    window.setTimeout(() => boot.remove(), 800);
  };
  const timer = window.setTimeout(close, 1400);
  const skip = () => {
    window.clearTimeout(timer);
    close();
  };
  boot.addEventListener("click", skip);
  window.addEventListener("keydown", skip, { once: true });
})();

/* ================= 光标微光 ================= */

(function cursorLight() {
  const light = document.getElementById("cursorlight");
  if (!light) return;
  if (!window.matchMedia("(pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let px = 0, py = 0, raf = 0;
  window.addEventListener("pointermove", (e) => {
    px = e.clientX;
    py = e.clientY;
    if (!raf) {
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        light.style.setProperty("--mx", px + "px");
        light.style.setProperty("--my", py + "px");
      });
    }
  }, { passive: true });
})();

/* ================= 声呐背景（Canvas） ================= */

(function sonarBackdrop() {
  const canvas = document.getElementById("backdrop");
  if (!canvas) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  document.body.classList.add("canvas-bg");

  const SPACING = 13;
  let W = 0;
  let H = 0;
  let DPR = 1;
  let dotColor = "rgba(20,20,19,.07)";
  let accent = "#d97757";
  const rings = [];
  let last = performance.now();
  let ambientNext = performance.now() + 3200;

  function readColors() {
    const cs = getComputedStyle(document.body);
    const d = cs.getPropertyValue("--dot").trim();
    const a = cs.getPropertyValue("--accent").trim();
    if (d) dotColor = d;
    if (a) accent = a;
  }

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    readColors();
  }

  window.__ping = function (x, y, strength) {
    rings.push({ x: x, y: y, r: 8, age: 0, life: 1.5, power: strength == null ? 1 : strength });
    if (rings.length > 7) rings.shift();
  };

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);

    // 缓慢漂移的网点
    const ox = (now * 0.0012) % SPACING;
    const oy = (now * 0.0007) % SPACING;
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    for (let x = -SPACING + ox; x < W + SPACING; x += SPACING) {
      for (let y = -SPACING + oy; y < H + SPACING; y += SPACING) {
        ctx.rect(x, y, 1.3, 1.3);
      }
    }
    ctx.fill();

    // 环境声呐：安静几秒后自己荡一圈
    if (now > ambientNext) {
      ambientNext = now + 4200 + Math.random() * 4200;
      rings.push({
        x: W * (0.15 + Math.random() * 0.7),
        y: H * (0.12 + Math.random() * 0.66),
        r: 6, age: 0, life: 2.4, power: 0.4
      });
      if (rings.length > 7) rings.shift();
    }

    // 声呐环：细线 + 环带亮点
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.age += dt;
      ring.r += dt * (ring.r * 0.75 + 70);
      const t = ring.age / ring.life;
      if (t >= 1) { rings.splice(i, 1); continue; }
      const fade = (1 - t) * ring.power;

      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.18 * fade;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();

      const steps = Math.max(28, Math.floor((Math.PI * 2 * ring.r) / 15));
      ctx.globalAlpha = 0.55 * fade;
      ctx.fillStyle = accent;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const px = ring.x + Math.cos(ang) * ring.r;
        const py = ring.y + Math.sin(ang) * ring.r;
        if (px < -2 || py < -2 || px > W + 2 || py > H + 2) continue;
        ctx.fillRect(px, py, 1.7, 1.7);
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);
  new MutationObserver(readColors).observe(document.body, {
    attributes: true,
    attributeFilter: ["data-theme"]
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) last = performance.now();
  });
  requestAnimationFrame(frame);
})();

/* ================= GSAP 编排 ================= */

(function motionLayer() {
  if (!window.gsap) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const gsap = window.gsap;
  document.documentElement.classList.add("gsap-mode");
  document.documentElement.classList.add("anim-ready");

  let played = false;
  function playHero() {
    if (played) return;
    played = true;
    let split = null;
    try {
      const hero = document.querySelector(".hero");
      if (window.SplitText && hero) {
        split = new SplitText(hero, { type: "chars", charsClass: "hero-char" });
        heroChars = split.chars;
        gsap.set(split.chars, { display: "inline-block" });
        gsap.fromTo(split.chars,
          { yPercent: 70, opacity: 0, rotate: 3 },
          {
            yPercent: 0, opacity: 1, rotate: 0,
            duration: 0.72, ease: "power3.out",
            stagger: 0.035, delay: 0.05
          }
        );
      }
      gsap.fromTo(".tagline",
        { opacity: 0, y: 12 },
        {
          opacity: 1, y: 0, duration: 0.55, ease: "power2.out",
          stagger: 0.08, delay: 0.3, clearProps: "transform"
        }
      );
      gsap.fromTo(".masthead", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "none" });
      window.setTimeout(() => {
        const mast = document.querySelector(".masthead");
        if (mast) { void mast.offsetWidth; mast.classList.add("rule-in"); }
        const files = document.querySelector(".hero-files");
        if (files) files.classList.add("hero-in");
      }, 220);
      window.__heroReady = true;
    } catch (err) {
      if (split) { try { split.revert(); } catch (e2) { /* 忽略 */ } }
      document.documentElement.classList.remove("gsap-mode");
      document.documentElement.classList.remove("anim-ready");
    }
  }

  let heroChars = null;
  window.__heroReplay = function () {
    if (!heroChars) return;
    window.__heroReplays = (window.__heroReplays || 0) + 1;
    gsap.fromTo(heroChars,
      { yPercent: 60, opacity: 0, rotate: 2 },
      { yPercent: 0, opacity: 1, rotate: 0, duration: 0.6, ease: "power3.out", stagger: 0.028 }
    );
  };

  if (document.getElementById("boot")) {
    document.addEventListener("jiangtou:boot-done", playHero, { once: true });
    window.setTimeout(playHero, 2600);
  } else {
    playHero();
  }

  // 标志性动效：章节墨线画入 + 内容沉降（只播一次，进入视口时触发）
  function armBands() {
    const bands = [...document.querySelectorAll(".band:not(.try-band)")];
    if (!("IntersectionObserver" in window)) {
      bands.forEach((b) => b.classList.add("rule-in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("rule-in");
        io.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    bands.forEach((b) => io.observe(b));
  }

  if (document.getElementById("boot")) {
    document.addEventListener("jiangtou:boot-done", armBands, { once: true });
  } else {
    armBands();
  }

})();

