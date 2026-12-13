/* 实验统一的前置承诺：先猜，再动手。配方 / sim / 生成实验共用。 */
import { el } from "./shared.js";

const LIMIT = 120;

export function defaultPredict(kind, p) {
  if (kind === "ab-toggle" && p && p.a && p.b) {
    return { question: "哪一边更划算、更可能？", options: [p.a.label, p.b.label] };
  }
  if (kind === "sim") {
    return { question: "曲线接下来会怎么走？", options: ["上升", "下降", "来回振荡", "基本不变"] };
  }
  if (kind === "music") {
    return { question: "这段旋律会朝哪个方向走？", options: ["往上", "往下", "原地来回", "听不出方向"] };
  }
  if (kind === "chem") {
    return { question: "温度升高，这个反应会…", options: ["变快", "变慢", "不变"] };
  }
  if (kind === "diagram") {
    return { question: "这幅图里最关键的结构是哪一部分？", options: [] };
  }
  if (kind === "trace") {
    return { question: "先猜：这段算法最后会得到什么结果，或者会走几步？", options: [] };
  }
  if (kind === "slider-bars") {
    return { question: "把滑杆往大调，哪个量会先变？朝哪个方向？", options: [] };
  }
  if (kind === "timeline") {
    return { question: "最关键的转折会在哪一步？", options: [] };
  }
  if (kind === "classify") {
    return { question: "这些说法里，站得住的有几条？", options: [] };
  }
  return { question: "动一动之后，最重要的量会怎么变？", options: [] };
}

function cleanQuestion(q) {
  return String(q == null ? "" : q)
    .replace(/[<>\u0000-\u001f]/g, " ")
    .replace(/^先猜(一下)?\s*[:：，,]?\s*/, "")
    .trim()
    .slice(0, 80);
}

/* spec: {question, options}; opts.value 表示课前已经猜过（续课/切回本块） */
export function mountPredictGate(host, spec, opts) {
  if (!host) return;
  const predict = spec && spec.question ? spec : defaultPredict("", null);
  const options = Array.isArray(predict.options) ? predict.options.slice(0, 3) : [];
  const existing = opts && opts.value ? String(opts.value).trim().slice(0, LIMIT) : "";
  let committed = false;

  host.classList.add("exp-gate");
  host.textContent = "";

  const question = el("p", "exp-gate-q");
  question.textContent = "先猜一下：" + (cleanQuestion(predict.question) || "动一动之后，结果会怎么变？");
  host.appendChild(question);

  function commit(value) {
    if (committed) return;
    const text = String(value == null ? "" : value).trim().slice(0, LIMIT);
    if (!text) return;
    committed = true;
    host.classList.add("is-done");
    host.textContent = "";
    host.appendChild(el("p", "exp-gate-done", "你的猜测：" + text));
    if (opts && typeof opts.onCommit === "function") opts.onCommit(text);
  }

  if (existing) {
    commit(existing);
    return;
  }

  if (options.length >= 2) {
    const wrap = el("div", "exp-gate-opts");
    options.forEach((opt) => {
      const btn = el("button", "exp-gate-opt", opt);
      btn.type = "button";
      btn.addEventListener("click", () => commit(opt));
      wrap.appendChild(btn);
    });
    host.appendChild(wrap);
    return;
  }

  const row = el("div", "exp-gate-row");
  const input = document.createElement("input");
  input.className = "exp-gate-input";
  input.type = "text";
  input.maxLength = LIMIT;
  input.placeholder = "用一句话写下你的猜测";
  input.setAttribute("aria-label", "写下你的猜测");
  const save = el("button", "exp-btn exp-gate-save", "记下猜测");
  save.type = "button";
  save.addEventListener("click", () => commit(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit(input.value);
    }
  });
  row.appendChild(input);
  row.appendChild(save);
  host.appendChild(row);
}
