/* 剧本模式：内置课的讲解 → 敲一敲 → 收口 */
import { $, FUZZY_LABEL, clearActions, el, fillBody, flagQuestion, hideDynamicUI, hideTyping, markOptions, pingProbe, renderConclusion, renderFuzzyList, renderProbe, renderWithTransition, saveArchiveEntry, setAssessment, setIndexText, show, showProbeNote, state } from './shared.js';
import { renderBlockExtra } from './experiments.js';
import { renderReport, setupFeynman, setupQuiz } from './report.js';

export function startLesson(lesson) {
  state.mode = "static";
  state.lesson = lesson;
  state.idx = 0;
  state.phase = "read";
  state.statuses = lesson.blocks.map(() => null);
  hideDynamicUI();
  const thread = $("#thread");
  if (thread) {
    thread.textContent = "";
    thread.classList.add("hidden");
  }
  hideTyping();
  state.feynman = null;
  state.report = null;
  state.quiz = null;
  state.endFuzzy = [];
  state.experiment = null;
  state.archiveEntry = null;
  staticAdvancing = false;
  staticAltLock = false;
  $("#lesson-title-mini").textContent = lesson.title;
  $("#start-note").textContent = "";
  renderBlock();
  show("lesson");
}

export function renderSegmentsStatic() {
  const wrap = $("#segments");
  wrap.textContent = "";
  state.statuses.forEach((s, i) => {
    const d = el("span", "seg");
    if (i === state.idx) d.classList.add("seg-current");
    if (s === "solid") d.classList.add("seg-solid");
    if (s === "miss" || s === "alt") d.classList.add("seg-shaky");
    if (s === "stuck") d.classList.add("seg-stuck");
    wrap.appendChild(d);
  });
  setIndexText($("#block-index"), String(state.idx + 1).padStart(2, "0"));
  setIndexText($("#block-total"), "/ " + String(state.statuses.length).padStart(2, "0"));
  const asideNum = $("#block-aside-num");
  if (asideNum) asideNum.textContent = String(state.idx + 1).padStart(2, "0");
  const asideTotal = $("#block-aside-total");
  if (asideTotal) asideTotal.textContent = "/ " + String(state.statuses.length).padStart(2, "0");
}

export function renderBlock() {
  const L = state.lesson;
  if (!L || !L.blocks[state.idx]) {
    if (L) showEndStatic();
    return;
  }
  const b = L.blocks[state.idx];
  state.phase = "read";

  setAssessment("");
  $("#block-eyebrow").textContent = "第 " + (state.idx + 1) + " 块";
  $("#block-title").textContent = b.title;
  fillBody(b.body);
  renderBlockExtra(b);
  renderProbe(b.probe, handleAnswerStatic);
  renderSegmentsStatic();
  clearActions();
}

export function handleAnswerStatic(i, probe, clickedBtn) {
  const isAlt = state.phase === "alt";
  const right = i === probe.correct;

  lockAndNote(probe, i, clickedBtn, right);
  pingProbe();

  if (isAlt) state.statuses[state.idx] = right ? "alt" : "stuck";
  else state.statuses[state.idx] = right ? "solid" : "miss";
  renderSegmentsStatic();

  const actions = $("#block-actions");
  actions.textContent = "";
  const b = state.lesson.blocks[state.idx];
  const last = state.idx === state.lesson.blocks.length - 1;

  if (!isAlt) {
    const next = el("button", "btn primary", last ? "收口，看结论" : "懂了，下一块");
    next.type = "button";
    next.addEventListener("click", nextBlockStatic);
    actions.appendChild(next);

    if (b.alt) {
      const shake = el("button", "linkbtn", "还是有点糊，换种讲法");
      shake.type = "button";
      shake.addEventListener("click", showAltStatic);
      actions.appendChild(shake);
    }
  } else {
    const next = el("button", "btn primary", last ? "这下通了，看结论" : "这下通了，继续");
    next.type = "button";
    next.addEventListener("click", nextBlockStatic);
    actions.appendChild(next);

    const stuck = el("button", "linkbtn", "还是糊——先记下，带着问号往下走");
    stuck.type = "button";
    stuck.addEventListener("click", () => {
      state.statuses[state.idx] = "stuck";
      renderSegmentsStatic();
      nextBlockStatic();
    });
    actions.appendChild(stuck);
  }

  const flag = el("button", "linkbtn flag-link", "这题有问题？");
  flag.type = "button";
  flag.addEventListener("click", () => flagQuestion("敲一敲", $("#probe-q").textContent));
  actions.appendChild(flag);
}

export function lockAndNote(probe, chosenIndex, clickedBtn, right) {
  markOptions(probe, chosenIndex, clickedBtn);
  showProbeNote(right, probe);
}

export let staticAltLock = false;

export function showAltStatic() {
  const b = state.lesson.blocks[state.idx];
  if (!b.alt || staticAltLock) return;
  staticAltLock = true;
  clearActions(); // 防双击重复触发
  renderWithTransition(() => {
    state.phase = "alt";
    state.statuses[state.idx] = "alt";
    renderSegmentsStatic();

    $("#block-eyebrow").textContent =
      "第 " + (state.idx + 1) + " 块 · 换一种讲法";
    $("#block-title").textContent = b.title;
    fillBody(b.alt.body);
    renderProbe(b.alt.probe, handleAnswerStatic);
    staticAltLock = false;
  });
}

export let staticAdvancing = false;

export function nextBlockStatic() {
  if (staticAdvancing) return; // 转场/重渲染期间挡住连点
  staticAdvancing = true;
  clearActions();
  state.idx += 1;
  if (state.idx >= state.lesson.blocks.length) {
    staticAdvancing = false;
    showEndStatic();
  } else {
    renderWithTransition(() => {
      staticAdvancing = false;
      if (state.mode === "static" && state.lesson) renderBlock();
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

export function showEndStatic() {
  const L = state.lesson;
  $("#end-sub").textContent =
    "「" + L.title + "」拆成了 " + L.blocks.length + " 块。下面是拼起来的结论，和这次敲晃过的位置。";

  renderConclusion(L.conclusion.title, L.conclusion.points);

  const items = [];
  L.blocks.forEach((b, i) => {
    const s = state.statuses[i];
    if (!s || s === "solid") return;
    const meta = FUZZY_LABEL[s];
    if (!meta) return;
    items.push({
      cls: meta.cls,
      tag: meta.tag,
      title: "第 " + (i + 1) + " 块 · " + b.title,
      why: meta.why
    });
  });
  renderFuzzyList(items);

  const statuses = state.statuses;
  const count = (pred) => statuses.filter(pred).length;
  const staticLabel = { solid: "站稳", miss: "解释后过", alt: "换讲法通", stuck: "带着问号" };
  renderReport({
    mode: "剧本模式",
    title: L.title,
    blocks: L.blocks.length,
    probes: statuses.filter(Boolean).length,
    firm: count((s) => s === "solid"),
    shaky: count((s) => s === "miss" || s === "alt" || s === "stuck"),
    alt: count((s) => s === "alt"),
    deepen: 0,
    calls: null,
    tokens: null,
    experiment: state.experiment,
    route: L.blocks.map((b, i) => ({
      title: b.title,
      verdict: statuses[i] === "solid" ? "firm" : (statuses[i] ? "shaky" : ""),
      label: staticLabel[statuses[i]] || "未作答"
    }))
  });
  setupFeynman();
  setupQuiz();
  state.endFuzzy = items;
  const entry = {
    id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    date: new Date().toISOString(),
    title: L.title,
    shaky: items.map((it) => it.title + "：" + (it.why || ""))
  };
  state.archiveEntry = entry;
  saveArchiveEntry(entry);

  $("#btn-again").classList.remove("hidden");
  show("end");
}

/* ============================================================
   三、自由模式（动态引擎）
   ============================================================ */

