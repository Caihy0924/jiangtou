/* 复习闭环：到期队列的出题、作答与排期 */
import { $, apiReady, el, goPage, show, state } from './shared.js';
import { callModelJSON, quizSystem } from './api.js';
import { REVIEW_SYSTEM } from './prompts.js';
import { sanitizeQuizQuestions } from './sanitize.js';
import { dueLabel, dueReview, gradeReview } from './review-store.js';

const MAX_PER_SESSION = 3;
const HEAD_SUB = "换个问法再敲一遍：答稳了，它会晚点再来；还晃，明天继续。";

function renderShell(title, sub) {
  const t = $("#review-title");
  const s = $("#review-sub");
  if (t) t.textContent = title;
  if (s) s.textContent = sub;
}

export function startReview() {
  const due = dueReview(Date.now());
  if (!due.length) return false;
  if (!apiReady()) {
    goPage("settings", true);
    $("#start-note").textContent = "复习出题需要接口——先把 Key（兼容接口还要 Base URL）填好。";
    return false;
  }
  const session = {
    items: due.slice(0, MAX_PER_SESSION),
    questions: null,
    idx: 0,
    answered: false,
    results: [],
    error: "",
    graded: null
  };
  state.review = session;
  show("review");
  renderShell("今天要重测的 " + session.items.length + " 个点", HEAD_SUB);
  renderSession();
  requestQuestions(session);
  return true;
}

export function leaveReview() {
  state.review = null;
  show("start");
  window.dispatchEvent(new Event("jiangtou:refresh-home"));
}

async function requestQuestions(session) {
  try {
    const { data } = await callModelJSON(
      quizSystem(REVIEW_SYSTEM),
      JSON.stringify({
        points: session.items.map((it) => ({ point: it.point, topic: it.topic, why: it.why })),
        ask: "每个点出一道换情境的三选一题，顺序与 points 一致"
      }),
      2000
    );
    if (state.review !== session) return;
    const qs = sanitizeQuizQuestions(data)
      .filter((q) => q.type === "choice")
      .slice(0, session.items.length);
    if (!qs.length) throw new Error("模型没给出可用的选择题");
    session.questions = qs;
    session.error = "";
    renderSession();
  } catch (err) {
    if (state.review !== session) return;
    session.error = String((err && err.message) || "出题失败");
    renderSession();
  }
}

function renderSession() {
  const s = state.review;
  if (!s) return;
  const body = $("#review-body");
  const actions = $("#review-actions");
  if (!body || !actions) return;
  body.textContent = "";
  actions.textContent = "";

  if (s.error) {
    renderShell("这轮没出成题", "可以再试一次；接口或模型偶尔会答非所问。");
    body.appendChild(el("p", "review-loading", "出题失败：" + s.error));
    const retry = el("button", "btn primary", "再试一次");
    retry.type = "button";
    retry.addEventListener("click", () => {
      s.error = "";
      s.questions = null;
      renderShell("今天要重测的 " + s.items.length + " 个点", HEAD_SUB);
      renderSession();
      requestQuestions(s);
    });
    actions.appendChild(retry);
    const home = el("button", "btn ghost", "回首页");
    home.type = "button";
    home.addEventListener("click", leaveReview);
    actions.appendChild(home);
    return;
  }

  if (!s.questions) {
    renderShell("今天要重测的 " + s.items.length + " 个点", "正在按这些点换情境出题……");
    body.appendChild(el("p", "review-loading", "正在出题，通常十几秒。"));
    return;
  }

  if (s.graded) {
    renderResult(s);
    return;
  }

  const q = s.questions[s.idx];
  const item = s.items[s.idx];
  renderShell("今天要重测的 " + s.items.length + " 个点", HEAD_SUB);
  body.appendChild(el("p", "review-progress",
    "第 " + (s.idx + 1) + " / " + s.questions.length + " 题 · 来自《" + (item.topic || "上次的课") + "》"));
  body.appendChild(el("p", "review-q", q.question));
  const opts = el("div", "review-opts");
  q.options.forEach((text, i) => {
    const b = el("button", "review-opt");
    b.type = "button";
    b.appendChild(el("span", "k", String.fromCharCode(65 + i)));
    b.appendChild(el("span", "t", text));
    b.addEventListener("click", () => answer(s, i));
    opts.appendChild(b);
  });
  body.appendChild(opts);
}

function answer(s, i) {
  if (s.answered || s.graded) return;
  s.answered = true;
  const q = s.questions[s.idx];
  const item = s.items[s.idx];
  const ok = i === q.correct;
  s.results.push({ id: item.id, ok: ok });

  const buttons = [...document.querySelectorAll("#review-body .review-opt")];
  buttons.forEach((b, j) => {
    b.disabled = true;
    if (j === q.correct) b.classList.add("correct");
    else if (j === i) b.classList.add("wrong");
  });
  if (q.explain) {
    const body = $("#review-body");
    if (body) body.appendChild(el("p", "review-note", (ok ? "对。" : "还差一点：") + q.explain));
  }

  const actions = $("#review-actions");
  if (!actions) return;
  actions.textContent = "";
  const next = el("button", "btn primary", s.idx + 1 < s.questions.length ? "下一题" : "看结果");
  next.type = "button";
  next.addEventListener("click", () => {
    if (s.idx + 1 < s.questions.length) {
      s.idx += 1;
      s.answered = false;
      renderSession();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    s.graded = gradeReview(s.results, Date.now());
    renderSession();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  actions.appendChild(next);
}

function renderResult(s) {
  renderShell("这轮复习完了", "答稳的点会晚点再来；还晃的点明天继续。");
  const body = $("#review-body");
  const actions = $("#review-actions");
  if (!body || !actions) return;
  body.textContent = "";
  actions.textContent = "";
  const now = Date.now();
  const list = el("ul", "review-result-list");
  (s.graded || []).forEach((x) => {
    const li = el("li", "review-result-item");
    li.appendChild(el("span", "review-mark " + (x.ok ? "ok" : "miss"), x.ok ? "站稳" : "还晃"));
    li.appendChild(el("span", "review-result-point", x.point + (x.topic ? "（" + x.topic + "）" : "")));
    li.appendChild(el("span", "review-result-when", x.ok ? "下次：" + dueLabel(x.due, now) : "明天再来"));
    list.appendChild(li);
  });
  body.appendChild(list);

  const home = el("button", "btn primary", "回首页");
  home.type = "button";
  home.addEventListener("click", leaveReview);
  actions.appendChild(home);
}
