/* 诊断模式：先测后讲——一组诊断题找出漏洞，再按漏洞开讲 */
import { $, apiReady, el, goPage, show, state } from './shared.js';
import { callModelJSON, quizSystem } from './api.js';
import { DIAGNOSIS_SYSTEM } from './prompts.js';
import { sanitizeQuizQuestions } from './sanitize.js';
import { startDynamic, startWithQuestion } from './dynamic.js';
import { composeDiagnosisQuestion } from './diagnosis-text.js';

const MAX_QUESTIONS = 7;
const SUB = "几道题过一遍，找出真正糊的点，再按漏洞排课。";

export async function startDiagnosis(topic) {
  topic = String(topic == null ? "" : topic).replace(/\s+/g, " ").trim().slice(0, 300);
  if (!topic) {
    $("#question").focus();
    return;
  }
  if (!apiReady()) {
    goPage("settings", true);
    $("#start-note").textContent = "诊断模式需要接口——先把 Key（兼容接口还要 Base URL）填好。";
    return;
  }
  const session = { topic: topic, questions: null, idx: 0, answered: false, results: [], graded: false };
  state.diagnosis = session;
  const loadingText = $("#loading-text");
  if (loadingText) loadingText.textContent = "正在出一组诊断题……";
  show("loading");
  try {
    const { data } = await callModelJSON(quizSystem(DIAGNOSIS_SYSTEM), JSON.stringify({ topic: topic }), 2600);
    const qs = sanitizeQuizQuestions(data).filter((q) => q.type === "choice").slice(0, MAX_QUESTIONS);
    if (!qs.length) throw new Error("模型没给出可用的诊断题");
    if (state.diagnosis !== session) return;
    session.questions = qs;
    show("diagnosis");
    renderDiagnosis();
  } catch (err) {
    if (state.diagnosis !== session) return;
    state.diagnosis = null;
    show("start");
    $("#start-note").textContent = "诊断没能开始：" + ((err && err.message) || "出题失败");
  }
}

export function leaveDiagnosis() {
  state.diagnosis = null;
  show("start");
}

function renderDiagnosis() {
  const d = state.diagnosis;
  const body = $("#diag-body");
  const actions = $("#diag-actions");
  if (!d || !body || !actions) return;
  body.textContent = "";
  actions.textContent = "";

  if (!d.questions) return;
  if (d.graded) {
    renderResult(d);
    return;
  }

  const q = d.questions[d.idx];
  const title = $("#diag-title");
  const sub = $("#diag-sub");
  if (title) title.textContent = "诊断：" + d.topic;
  if (sub) sub.textContent = SUB;

  body.appendChild(el("p", "review-progress",
    "第 " + (d.idx + 1) + " / " + d.questions.length + " 题" + (q.point ? " · " + q.point : "")));
  body.appendChild(el("p", "review-q", q.question));
  const opts = el("div", "review-opts");
  q.options.forEach((text, i) => {
    const b = el("button", "review-opt");
    b.type = "button";
    b.appendChild(el("span", "k", String.fromCharCode(65 + i)));
    b.appendChild(el("span", "t", text));
    b.addEventListener("click", () => answer(d, i));
    opts.appendChild(b);
  });
  body.appendChild(opts);
}

function answer(d, i) {
  if (d.answered || d.graded) return;
  d.answered = true;
  const q = d.questions[d.idx];
  const ok = i === q.correct;
  d.results.push({ point: q.point || ("第 " + (d.idx + 1) + " 题"), ok: ok });

  const buttons = [...document.querySelectorAll("#diag-body .review-opt")];
  buttons.forEach((b, j) => {
    b.disabled = true;
    if (j === q.correct) b.classList.add("correct");
    else if (j === i) b.classList.add("wrong");
  });
  if (q.explain) {
    const body = $("#diag-body");
    if (body) body.appendChild(el("p", "review-note", (ok ? "对。" : "还差一点：") + q.explain));
  }

  const actions = $("#diag-actions");
  if (!actions) return;
  actions.textContent = "";
  const next = el("button", "btn primary", d.idx + 1 < d.questions.length ? "下一题" : "看诊断结果");
  next.type = "button";
  next.addEventListener("click", () => {
    if (d.idx + 1 < d.questions.length) {
      d.idx += 1;
      d.answered = false;
      renderDiagnosis();
    } else {
      d.graded = true;
      renderDiagnosis();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  actions.appendChild(next);
}

function renderResult(d) {
  const weak = Array.from(new Set(d.results.filter((r) => !r.ok).map((r) => r.point)));
  const firm = Array.from(new Set(d.results.filter((r) => r.ok).map((r) => r.point)));
  const title = $("#diag-title");
  const sub = $("#diag-sub");
  if (title) title.textContent = weak.length ? "诊断完了：找到 " + weak.length + " 个漏洞" : "诊断完了：都站得住";
  if (sub) sub.textContent = weak.length
    ? "先讲这些没站稳的点；收口时还会再测一遍。"
    : "可以按正常节奏开讲，或者换一个更难的主题再诊断。";

  const body = $("#diag-body");
  const actions = $("#diag-actions");
  body.textContent = "";
  actions.textContent = "";
  const list = el("ul", "review-result-list");
  d.results.forEach((r) => {
    const li = el("li", "review-result-item");
    li.appendChild(el("span", "review-mark " + (r.ok ? "ok" : "miss"), r.ok ? "站稳" : "还晃"));
    li.appendChild(el("span", "review-result-point", r.point));
    list.appendChild(li);
  });
  body.appendChild(list);

  const go = el("button", "btn primary", weak.length ? "按漏洞开讲" : "直接开讲");
  go.type = "button";
  go.addEventListener("click", () => {
    const q = composeDiagnosisQuestion(d.topic, weak, firm);
    state.lastDiagnosis = { topic: d.topic, weak: weak.slice(0, 6), firm: firm.slice(0, 6) };
    state.diagnosis = null;
    startDynamic(q);
  });
  actions.appendChild(go);

  const retry = el("button", "btn ghost", "重新诊断");
  retry.type = "button";
  retry.addEventListener("click", () => startDiagnosis(d.topic));
  actions.appendChild(retry);

  const plain = el("button", "linkbtn", "不改了，直接讲原来的问题");
  plain.type = "button";
  plain.addEventListener("click", () => {
    const t = d.topic;
    state.diagnosis = null;
    startWithQuestion(t);
  });
  actions.appendChild(plain);
}
