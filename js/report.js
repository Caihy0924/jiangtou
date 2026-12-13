/* 收口报告、费曼复述、小测与判卷 */
import { $, LIMITS, apiReady, el, flagQuestion, renderFuzzyList, state, updateArchiveEntry } from './shared.js';
import { callModelJSON, quizSystem } from './api.js';
import { GRADER_SYSTEM } from './prompts.js';
import { sanitizeQuizQuestions, formLabelFor } from './sanitize.js';

function observedPrefix(e) {
  return /音乐|旋律|音阶|声音|听觉/.test(String((e && (e.form || "")) + " " + (e && e.title))) ? "听到：" : "看到：";
}

function renderCompare(report) {
  const box = document.getElementById("report-compare");
  if (!box) return;
  box.textContent = "";
  const diag = report.diagnosis;
  const weak = diag && Array.isArray(diag.weak) ? diag.weak.filter(Boolean) : [];
  const firm = diag && Array.isArray(diag.firm) ? diag.firm.filter(Boolean) : [];
  if (!diag || (!weak.length && !firm.length)) {
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");

  const before = el("div", "compare-col");
  before.appendChild(el("span", "compare-k", "开讲前 · 诊断"));
  before.appendChild(el("p", "compare-v", weak.length ? "薄弱：" + weak.join("；") : "诊断点都站住了"));
  if (firm.length) before.appendChild(el("p", "compare-note", "已稳：" + firm.join("；")));

  const after = el("div", "compare-col");
  after.appendChild(el("span", "compare-k", "收口后 · 这份课"));
  const parts = ["站稳 " + (report.firm == null ? 0 : report.firm) + " 块",
    "敲晃 " + (report.shaky == null ? 0 : report.shaky) + " 块"];
  if (report.quiz) parts.push("小测 " + report.quiz);
  after.appendChild(el("p", "compare-v", parts.join(" · ")));
  const shaky = (Array.isArray(report.route) ? report.route : [])
    .filter((r) => r && r.verdict === "shaky").map((r) => r.title).filter(Boolean).slice(0, 4);
  if (shaky.length) after.appendChild(el("p", "compare-note", "还晃：" + shaky.join("；")));

  box.appendChild(before);
  box.appendChild(el("div", "compare-arrow", "→"));
  box.appendChild(after);
}

export function renderReport(report) {
  state.report = report;
  const set = (id, v) => {
    const node = document.getElementById(id);
    if (node) node.textContent = v;
  };
  set("stat-blocks", report.blocks);
  set("stat-probes", report.probes);
  set("stat-firm", report.firm);
  set("stat-shaky", report.shaky);
  set("stat-quiz", report.quiz || "—");
  set("stat-alt", report.alt);
  set("stat-deepen", report.deepen);
  renderCompare(report);

  const verdict = document.getElementById("report-verdict");
  const verdictText = document.getElementById("report-verdict-text");
  const stamp = document.getElementById("report-stamp");
  if (verdict || verdictText) {
    let v;
    let label;
    if (report.quiz) {
      const parts = String(report.quiz).split("/").map((s) => parseInt(s, 10));
      const pass = parts[0] || 0, total = parts[1] || 0;
      const rate = total ? pass / total : 0;
      if (rate >= 0.8 && report.shaky <= 1) { v = "结论：主脉站稳了——现在可以试着把它讲给别人听。"; label = "主脉稳住"; }
      else if (rate >= 0.6) { v = "结论：能讲个大概，但还有会卡的地方；先重测敲晃清单里的块。"; label = "还差一块"; }
      else { v = "结论：还差一块——不是记不住，是没通；从第一处敲晃开始。"; label = "重新来过"; }
    } else {
      v = "还没做收口小测——做完小测，这份报告才算收口。";
      label = "待小测";
    }
    if (verdictText) verdictText.textContent = v;
    else if (verdict) verdict.textContent = v;
    if (stamp) stamp.textContent = label;
  }

  const foot = document.getElementById("stat-foot");
  if (foot) {
    const parts = ["模式：" + report.mode];
    if (report.calls != null) parts.push("调用 " + report.calls + " 次");
    if (report.tokens != null) {
      parts.push("token ≈ " + Math.round(report.tokens / 1000) + "k / 预算 " + Math.round(LIMITS.tokenBudget / 1000) + "k");
    }
    if (report.experiments && report.experiments.length) {
      parts.push("实验 " + report.experiments.length + " 个");
    } else if (report.experiment) {
      parts.push("实验：" + report.experiment.label + " · " +
        (report.experiment.summary || ("预测 " + report.experiment.guess +
          " / 实际 " + report.experiment.steps + " / 错刀 " + report.experiment.mistakes)));
    }
    foot.textContent = parts.join(" · ");
  }

  const expList = document.getElementById("experiment-list");
  if (expList) {
    expList.textContent = "";
    const exps = [];
    if (Array.isArray(report.experiments)) exps.push(...report.experiments);
    if (report.experiment) {
      exps.push({
        blockTitle: "",
        title: report.experiment.label,
        summary: report.experiment.summary || ("预测 " + report.experiment.guess +
          " / 实际 " + report.experiment.steps + " / 错刀 " + report.experiment.mistakes),
        explain: report.experiment.explain || ""
      });
    }
    const usable = exps.filter((e) => e && (e.summary || e.explain || e.title));
    if (usable.length) {
      expList.classList.remove("hidden");
      usable.forEach((e) => {
        const row = el("p", "rexp");
        const formLabel = formLabelFor(e.form, e.title);
        row.appendChild(el("span", "rexp-title",
          (e.blockTitle ? e.blockTitle + " · " : "") + (e.title || "互动实验") +
          (formLabel ? "（" + formLabel + "）" : "")));
        if (e.prediction) row.appendChild(el("span", "rexp-guess", "你猜：" + e.prediction));
        if (e.summary) row.appendChild(el("span", "rexp-sum", observedPrefix(e) + e.summary));
        if (e.experimentNote) row.appendChild(el("span", "rexp-note", "实验说明：" + e.experimentNote));
        if (e.explain) row.appendChild(el("span", "rexp-explain", "你的解释：" + e.explain));
        expList.appendChild(row);
      });
    } else {
      expList.classList.add("hidden");
    }
  }

  const list = document.getElementById("route-list");
  if (list) {
    list.textContent = "";
    report.route.forEach((item) => {
      const li = el("li");
      li.appendChild(el("span", "route-title", item.title));
      const cls = item.verdict === "firm" ? "firm" : (item.verdict === "shaky" ? "shaky" : "");
      li.appendChild(el("span", "route-tag " + cls, item.label));
      list.appendChild(li);
    });
  }
}

export function setupFeynman() {
  const input = $("#feynman-input");
  const btn = $("#btn-feynman");
  const result = $("#feynman-result");
  const prompt = $("#feynman-prompt");
  if (!input || !btn || !result) return;

  const title = state.mode === "dynamic" && state.dyn
    ? state.dyn.title
    : (state.lesson ? state.lesson.title : "");
  if (prompt) {
    prompt.textContent = title
      ? "用三句话，把「" + title + "」讲给一个完全不懂的人听——中途卡住的地方，就是缺口。"
      : "用三句话把这件事讲给完全不懂的人听——卡住的地方，就是缺口。";
  }

  input.value = "";
  input.disabled = false;
  result.classList.add("hidden");
  result.textContent = "";
  btn.disabled = false;
  const canAsk = state.mode === "dynamic" && apiReady();
  btn.textContent = canAsk ? "帮我找缺口" : "记进报告";
  state.feynman = null;
}

export function renderFeynmanResult(fb) {
  const result = $("#feynman-result");
  result.textContent = "";
  result.classList.remove("hidden");
  if (fb.clarity) {
    const p = el("p", "fr-line");
    p.appendChild(el("span", "fr-label", "评价"));
    p.appendChild(document.createTextNode(fb.clarity));
    result.appendChild(p);
  }
  if (fb.gaps && fb.gaps.length) {
    result.appendChild(el("span", "fr-label", "缺口"));
    const ul = el("ul", "fr-gaps");
    fb.gaps.forEach((g) => ul.appendChild(el("li", null, g)));
    result.appendChild(ul);
  }
  if (fb.rewrite) {
    const box = el("p", "fr-rewrite");
    box.appendChild(el("span", "fr-label", "更简单的讲法"));
    box.appendChild(document.createTextNode(fb.rewrite));
    result.appendChild(box);
  }
}

export function renderLocalFeynman() {
  const result = $("#feynman-result");
  result.textContent = "";
  result.classList.remove("hidden");
  const p = el("p", "fr-line");
  p.appendChild(el("span", "fr-label", "已记进报告"));
  p.appendChild(document.createTextNode("剧本模式没有接口来判分，留三个自检问题给你："));
  result.appendChild(p);
  const ul = el("ul", "fr-gaps");
  [
    "有没有一句话说清「它是什么」？",
    "有没有一个不用术语的例子？",
    "有没有说清「它为什么成立」？"
  ].forEach((q) => ul.appendChild(el("li", null, q)));
  result.appendChild(ul);
}

/* ---------- 收口小测 ---------- */

export function setupQuiz() {
  const btn = $("#btn-quiz");
  const body = $("#quiz-body");
  const result = $("#quiz-result");
  const prompt = $("#quiz-prompt");
  if (!btn || !body || !result) return;

  body.textContent = "";
  body.classList.add("hidden");
  result.textContent = "";
  result.classList.add("hidden");
  btn.disabled = false;
  state.quiz = null;
  if (prompt) prompt.classList.remove("hidden");

  const L = state.lesson;
  const hasStatic = state.mode === "static" && L && Array.isArray(L.quiz) && L.quiz.length > 0;
  const canAsk = state.mode === "dynamic" && apiReady() && state.dyn &&
    state.dyn.tokens <= LIMITS.tokenBudget * 0.95;

  if (hasStatic) {
    btn.textContent = "开始小测";
  } else if (canAsk) {
    btn.textContent = "出 3 道小测";
  } else {
    btn.disabled = true;
    btn.textContent = "小测不可用";
    if (prompt) {
      prompt.textContent = state.mode === "dynamic"
        ? "这次 token 预算见底，小测跳过也没关系。"
        : "这套示例没有自带题库。";
    }
  }

  const timedBtn = $("#btn-quiz-timed");
  if (timedBtn) {
    timedBtn.classList.toggle("hidden", btn.disabled);
    timedBtn.disabled = btn.disabled;
    timedBtn.textContent = "限时 8 分钟";
  }
}

function fmtClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ":" + String(s).padStart(2, "0");
}

function tickQuizTimer() {
  const q = state.quiz;
  if (!q || !q.timer) return;
  const left = Math.max(0, q.timer.endsAt - Date.now());
  const label = document.getElementById("quiz-timer");
  if (label) label.textContent = "剩 " + fmtClock(left);
  if (left <= 0 && !q.graded) {
    if (q.timer.id) clearInterval(q.timer.id);
    q.timer.id = 0;
    finishQuiz();
  }
}

function startQuizTimer(minutes) {
  const q = state.quiz;
  if (!q || !(minutes > 0)) return;
  q.timer = { endsAt: Date.now() + minutes * 60 * 1000, id: 0 };
  tickQuizTimer();
  q.timer.id = window.setInterval(tickQuizTimer, 500);
}

export async function startQuiz(options) {
  const btn = $("#btn-quiz");
  if (!btn || state.quiz) return;
  const timed = options && Number(options.timed) > 0 ? Math.round(Number(options.timed)) : 0;

  if (state.mode === "static") {
    const L = state.lesson;
    if (!L || !Array.isArray(L.quiz) || !L.quiz.length) return;
    state.quiz = { mode: "static", questions: L.quiz.slice(), idx: 0, resolved: [], answers: [], graded: false, timed: timed };
    renderQuiz();
    if (timed) startQuizTimer(timed);
    return;
  }

  if (!(state.mode === "dynamic" && apiReady() && state.dyn)) return;
  const d = state.dyn;
  btn.disabled = true;
  btn.textContent = "正在出题……";
  const result = $("#quiz-result");
  result.classList.add("hidden");
  result.textContent = "";

  try {
    const { data, usage } = await callModelJSON(
      quizSystem(),
      JSON.stringify({
        title: d.title,
        question: d.question,
        route: d.history.map((h) => ({ title: h.title, verdict: h.verdict })),
        shaky: d.history.filter((h) => h.verdict === "shaky")
          .map((h) => h.title + "：" + (h.note || ""))
      }),
      2600
    );
    d.calls += 1;
    d.tokens += usage.input_tokens + usage.output_tokens;
    if (state.report) {
      state.report.calls = d.calls;
      state.report.tokens = d.tokens;
      renderReport(state.report);
    }
    const questions = sanitizeQuizQuestions(data);
    if (!questions.length) throw new Error("题目格式不对");
    state.quiz = { mode: "ai", questions: questions, idx: 0, resolved: [], answers: [], graded: false, timed: timed };
    renderQuiz();
    if (timed) startQuizTimer(timed);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "再试一次";
    result.classList.remove("hidden");
    result.textContent = "出题没走通：" + err.message;
  }
}

export function renderQuiz() {
  const q = state.quiz;
  const body = $("#quiz-body");
  const result = $("#quiz-result");
  const btn = $("#btn-quiz");
  const prompt = $("#quiz-prompt");
  if (!q || !body) return;

  body.textContent = "";
  body.classList.remove("hidden");
  if (result) {
    result.textContent = "";
    result.classList.add("hidden");
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = "小测进行中";
  }
  const timedBtn = $("#btn-quiz-timed");
  if (timedBtn) {
    timedBtn.disabled = true;
    timedBtn.classList.add("hidden");
  }
  if (prompt) prompt.classList.add("hidden");
  renderQuizQuestion();
}

export function renderQuizQuestion() {
  const q = state.quiz;
  const body = $("#quiz-body");
  if (!q || !body) return;

  body.textContent = "";
  const total = q.questions.length;
  const i = q.idx;
  const item = q.questions[i];

  const top = el("div", "quiz-top");
  top.appendChild(el("span", "quiz-count", "第 " + (i + 1) + " / " + total + " 题"));
  const segs = el("div", "segments quiz-segs");
  q.questions.forEach((it, k) => {
    const seg = el("span", "seg");
    const r = q.resolved[k];
    if (r) seg.classList.add(r.ok ? "seg-solid" : "seg-shaky");
    if (k === i) seg.classList.add("seg-current");
    segs.appendChild(seg);
  });
  top.appendChild(segs);
  if (q.timer) {
    const timer = el("span", "quiz-timer");
    timer.id = "quiz-timer";
    top.appendChild(timer);
    tickQuizTimer();
  }
  body.appendChild(top);

  const stage = el("div", "quiz-stage");
  stage.appendChild(el("p", "qq-text", (i + 1) + ". " + item.question));

  if (item.type === "choice") {
    const opts = el("div", "qq-options");
    const letters = ["A", "B", "C", "D"];
    item.options.forEach((text, j) => {
      const b = el("button", "qq-opt");
      b.type = "button";
      b.appendChild(el("span", "letter", letters[j] || "?"));
      b.appendChild(el("span", null, text));
      b.addEventListener("click", () => {
        if (q.resolved[i]) return;
        answerChoice(i, j, b);
      });
      opts.appendChild(b);
    });
    stage.appendChild(opts);
  } else {
    const ta = el("textarea", "qq-short");
    ta.id = "qq-short-" + i;
    ta.placeholder = "用两三句话回答，按评分点给分。";
    if (q.answers[i]) ta.value = q.answers[i];
    stage.appendChild(ta);
    if (item.rubric && item.rubric.length) {
      stage.appendChild(el("p", "qq-rubric", "评分点：" + item.rubric.join("；")));
    }
    const actions = el("div", "actions");
    const nx = el("button", "btn primary", "记下，下一题");
    nx.type = "button";
    nx.addEventListener("click", () => {
      const text = ta.value.trim();
      if (!text) {
        ta.focus();
        return;
      }
      q.answers[i] = text;
      quizNext();
    });
    actions.appendChild(nx);
    stage.appendChild(actions);
  }
  body.appendChild(stage);
}

export function answerChoice(i, j, clickedBtn) {
  const q = state.quiz;
  if (!q) return;
  const item = q.questions[i];
  const stage = clickedBtn.closest(".quiz-stage");
  const ok = j === item.correct;

  stage.querySelectorAll(".qq-opt").forEach((b, k) => {
    b.disabled = true;
    b.classList.remove("correct", "wrong", "dim");
    if (k === item.correct) b.classList.add("correct");
    else if (b === clickedBtn) b.classList.add("wrong");
    else b.classList.add("dim");
  });
  const fb = el("p", "qq-feedback" + (ok ? " good" : ""));
  fb.textContent = (ok ? "对。" : "不对。") + item.explain;
  stage.appendChild(fb);

  q.resolved[i] = { ok: ok, feedback: item.explain || "" };
  const seg = document.querySelectorAll("#quiz-body .quiz-segs .seg")[i];
  if (seg) {
    seg.classList.remove("seg-current");
    seg.classList.add(ok ? "seg-solid" : "seg-shaky");
  }
  if (window.__ping) {
    const r = stage.getBoundingClientRect();
    window.__ping(r.left + r.width / 2, Math.max(80, r.top + 120), 1);
  }
  window.setTimeout(quizNext, ok ? 800 : 1350);
}

export function quizNext() {
  const q = state.quiz;
  if (!q || q.graded) return;
  q.idx += 1;
  if (q.idx >= q.questions.length) {
    finishQuiz();
  } else {
    renderQuizQuestion();
  }
}

export async function finishQuiz() {
  const q = state.quiz;
  const body = $("#quiz-body");
  if (!q || q.graded || !body) return;

  const pending = [];
  q.questions.forEach((it, i) => {
    if (it.type === "short" && !q.resolved[i]) {
      const answer = (q.answers[i] || "").trim();
      if (answer) pending.push({ i: i, question: it.question, rubric: it.rubric, answer: answer });
      else q.resolved[i] = { ok: false, feedback: "空着没答。" };
    }
  });

  if (pending.length) {
    body.textContent = "";
    const stage = el("div", "quiz-stage");
    stage.appendChild(el("p", "qq-text", "正在判卷……"));
    body.appendChild(stage);

    try {
      if (state.mode === "dynamic" && apiReady() && state.dyn) {
        const { data, usage } = await callModelJSON(
          GRADER_SYSTEM,
          JSON.stringify({
            items: pending.map((p) => ({ question: p.question, rubric: p.rubric, answer: p.answer }))
          }),
          1200
        );
        state.dyn.calls += 1;
        state.dyn.tokens += usage.input_tokens + usage.output_tokens;
        if (state.report) {
          state.report.calls = state.dyn.calls;
          state.report.tokens = state.dyn.tokens;
          renderReport(state.report);
        }
        const results = Array.isArray(data.results) ? data.results : [];
        pending.forEach((p, k) => {
          const r = results[k] || {};
          q.resolved[p.i] = { ok: !!r.ok, feedback: String(r.feedback || "") };
        });
      } else {
        pending.forEach((p) => {
          q.resolved[p.i] = { ok: true, feedback: "" };
        });
      }
    } catch (err) {
      pending.forEach((p) => {
        q.resolved[p.i] = { ok: false, feedback: "判卷没走通：" + err.message };
      });
    }
  }

  finalizeQuiz();
}

export function finalizeQuiz() {
  const q = state.quiz;
  if (!q || q.graded) return;
  q.graded = true;
  if (q.timer && q.timer.id) {
    clearInterval(q.timer.id);
    q.timer.id = 0;
  }

  const total = q.questions.length;
  const pass = q.questions.filter((it, i) => q.resolved[i] && q.resolved[i].ok).length;
  const fails = [];
  q.questions.forEach((it, i) => {
    const r = q.resolved[i];
    if (r && !r.ok) {
      fails.push({
        cls: "amber",
        tag: "小测没答对",
        title: "小测 · " + it.question,
        why: r.feedback || it.explain || ""
      });
    }
  });

  const body = $("#quiz-body");
  const result = $("#quiz-result");
  if (body) body.classList.add("hidden");
  if (result) {
    result.textContent = "";
    result.classList.remove("hidden");

    const score = el("div", "quiz-score");
    score.appendChild(el("span", "qs-num", String(pass)));
    score.appendChild(el("span", "qs-of", "/ " + total));
    score.appendChild(el("span", "qs-label", "答对"));
    result.appendChild(score);

    result.appendChild(el("p", "qs-line",
      fails.length ? "没答对的已经并进复习档案；统计里单列为「小测」。" : "全对了——这段可以放心用。"));

    if (fails.length) {
      const ul = el("ul", "qr-fail");
      fails.forEach((f) => {
        const li = el("li");
        li.appendChild(el("span", "qr-tag", "没答对"));
        li.appendChild(document.createTextNode(f.title.replace("小测 · ", "")));
        ul.appendChild(li);
      });
      result.appendChild(ul);

      const flag = el("button", "linkbtn flag-link", "对判分有疑问？记一下");
      flag.type = "button";
      flag.addEventListener("click", () =>
        flagQuestion("小测", fails.map((f) => f.title.replace("小测 · ", "")).join("；")));
      result.appendChild(flag);
    }
  }

  const btn = $("#btn-quiz");
  if (btn) {
    btn.disabled = true;
    btn.classList.add("quiz-done");
    btn.textContent = "小测已完成 · " + pass + "/" + total;
  }

  if (fails.length) {
    state.endFuzzy = (state.endFuzzy || []).concat(fails);
    renderFuzzyList(state.endFuzzy);
  }
  if (state.report) {
    state.report.quiz = pass + " / " + total + (q.timed ? " · 限时" : "");
    state.report.quizPass = pass;
    state.report.quizTotal = total;
    renderReport(state.report);
  }

  updateArchiveEntry({
    shaky: (state.endFuzzy || []).map((f) => f.title + "：" + (f.why || "")).slice(0, 6)
  });
}

/* ---------- 复习档案 ---------- */

export function buildReportText() {
  const r = state.report;
  const fey = state.feynman;
  const lines = [];
  lines.push("讲透 · 收口报告");
  if (r) {
    lines.push("「" + r.title + "」 · " + new Date().toLocaleDateString("zh-CN"));
    lines.push("模式：" + r.mode + "　走过 " + r.blocks + " 块　站稳 " + r.firm + "　敲晃 " + r.shaky + (r.quiz ? "　小测 " + r.quiz : ""));
    if (r.experiment) {
      lines.push("实验：" + r.experiment.label + " · " +
        (r.experiment.summary || ("预测 " + r.experiment.guess + " 步 / 实际 " + r.experiment.steps + " 步 / 错刀 " + r.experiment.mistakes)));
      if (r.experiment.explain) lines.push("你的解释：" + r.experiment.explain);
    }
    if (Array.isArray(r.experiments)) {
      r.experiments.forEach((e) => {
        if (!e) return;
        const formLabel = formLabelFor(e.form, e.title);
        const head = (e.blockTitle ? e.blockTitle + " · " : "") + (e.title || "互动实验") +
          (formLabel ? "（" + formLabel + "）" : "");
        lines.push("实验：" + head + (e.prediction ? " · 你猜：" + e.prediction : ""));
        if (e.summary) lines.push(observedPrefix(e) + e.summary);
        if (e.experimentNote) lines.push("实验说明：" + e.experimentNote);
        if (e.explain) lines.push("你的解释：" + e.explain);
      });
    }
    if (r.diagnosis) {
      const weak = Array.isArray(r.diagnosis.weak) ? r.diagnosis.weak.filter(Boolean) : [];
      const firm = Array.isArray(r.diagnosis.firm) ? r.diagnosis.firm.filter(Boolean) : [];
      lines.push("");
      lines.push("前后对比：");
      lines.push("开讲前：" + (weak.length ? "薄弱 " + weak.join("；") : "诊断点都站住") +
        (firm.length ? "；已稳 " + firm.join("；") : ""));
      lines.push("收口后：站稳 " + (r.firm == null ? 0 : r.firm) + " 块 · 敲晃 " +
        (r.shaky == null ? 0 : r.shaky) + " 块" + (r.quiz ? " · 小测 " + r.quiz : ""));
    }
    if (r.route && r.route.length) {
      lines.push("");
      lines.push("路线：");
      r.route.forEach((it, i) => lines.push((i + 1) + ". " + it.title + "（" + it.label + "）"));
    }
  }
  const pts = Array.from(document.querySelectorAll("#conclusion-points li"))
    .map((li) => li.textContent.trim());
  if (pts.length) {
    lines.push("");
    lines.push("结论：");
    pts.forEach((p) => lines.push("- " + p));
  }
  const fz = Array.from(document.querySelectorAll("#fuzzy-list li"))
    .map((li) => li.textContent.trim().replace(/\s+/g, " "));
  if (fz.length) {
    lines.push("");
    lines.push("敲晃的地方：");
    fz.forEach((x) => lines.push("- " + x));
  }
  if (state.quiz && state.quiz.graded) {
    const total = state.quiz.questions.length;
    const pass = state.quiz.questions.filter((it, i) => state.quiz.resolved[i] && state.quiz.resolved[i].ok).length;
    lines.push("");
    lines.push("收口小测" + (state.quiz.timed ? "（限时）" : "") + "：答对 " + pass + " / " + total);
  }
  if (fey && fey.text) {
    lines.push("");
    lines.push("费曼复述：");
    lines.push(fey.text);
    if (fey.clarity) lines.push("评价：" + fey.clarity);
    if (fey.gaps && fey.gaps.length) {
      lines.push("缺口：");
      fey.gaps.forEach((g) => lines.push("- " + g));
    }
    if (fey.rewrite) lines.push("更简单的讲法：" + fey.rewrite);
  }
  return lines.join("\n");
}

export function buildReportMarkdown() {
  const r = state.report;
  const fey = state.feynman;
  const out = [];
  out.push("# 讲透 · 收口报告");
  out.push("");
  if (r) {
    out.push("**「" + r.title + "」** · " + new Date().toLocaleDateString("zh-CN"));
    out.push("");
    out.push("模式：" + r.mode + "｜走过 " + r.blocks + " 块｜站稳 " + r.firm + "｜敲晃 " + r.shaky +
      (r.quiz ? "｜小测 " + r.quiz : ""));

    const exps = [];
    if (r.experiment) {
      exps.push({
        blockTitle: "",
        title: r.experiment.label,
        form: "",
        summary: r.experiment.summary || ("预测 " + r.experiment.guess + " 步 / 实际 " + r.experiment.steps + " 步 / 错刀 " + r.experiment.mistakes),
        explain: r.experiment.explain || ""
      });
    }
    if (Array.isArray(r.experiments)) exps.push(...r.experiments);
    const usable = exps.filter((e) => e && (e.summary || e.explain || e.title));
    if (usable.length) {
      out.push("");
      out.push("## 实验");
      usable.forEach((e) => {
        const formLabel = formLabelFor(e.form, e.title);
        const head = (e.blockTitle ? e.blockTitle + " · " : "") + (e.title || "互动实验") +
          (formLabel ? "（" + formLabel + "）" : "");
        out.push("");
        out.push("- **" + head + "**" + (e.summary ? " —— " + e.summary : ""));
        if (e.explain) out.push("  - 你的解释：" + e.explain);
      });
    }

    if (r.route && r.route.length) {
      out.push("");
      out.push("## 路线");
      out.push("");
      r.route.forEach((it, i) => out.push((i + 1) + ". " + it.title + "（" + it.label + "）"));
    }
  }

  const pts = Array.from(document.querySelectorAll("#conclusion-points li"))
    .map((li) => li.textContent.trim()).filter(Boolean);
  if (pts.length) {
    out.push("");
    out.push("## 结论");
    out.push("");
    pts.forEach((p) => out.push("- " + p));
  }

  const fz = Array.from(document.querySelectorAll("#fuzzy-list li"))
    .map((li) => li.textContent.trim().replace(/\s+/g, " ")).filter(Boolean);
  if (fz.length) {
    out.push("");
    out.push("## 这次敲晃的地方");
    out.push("");
    fz.forEach((x) => out.push("- " + x));
  }

  if (state.quiz && state.quiz.graded) {
    const total = state.quiz.questions.length;
    const pass = state.quiz.questions.filter((it, i) => state.quiz.resolved[i] && state.quiz.resolved[i].ok).length;
    out.push("");
    out.push("## 收口小测");
    out.push("");
    out.push("答对 " + pass + " / " + total);
  }

  if (fey && fey.text) {
    out.push("");
    out.push("## 费曼复述");
    out.push("");
    out.push(fey.text.split(/\n+/).filter(Boolean).map((x) => "> " + x).join("\n"));
    if (fey.clarity) {
      out.push("");
      out.push("评价：" + fey.clarity);
    }
    if (fey.gaps && fey.gaps.length) {
      out.push("");
      out.push("缺口：");
      fey.gaps.forEach((g) => out.push("- " + g));
    }
    if (fey.rewrite) {
      out.push("");
      out.push("更简单的讲法：" + fey.rewrite);
    }
  }

  out.push("");
  out.push("---");
  out.push("");
  out.push("由「讲透」生成 · " + new Date().toLocaleString("zh-CN"));
  return out.join("\n");
}


