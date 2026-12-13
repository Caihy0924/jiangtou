/* 自由模式：动态拆解、生成实验、追问与收口 */
import { $, LIMITS, apiReady, clearActions, el, fillBody, flagQuestion, goPage, hideTyping, loadRecentForms, markOptions, pingProbe, rememberForm, renderConclusion, renderFuzzyList, renderProbe, renderWithTransition, saveArchiveEntry, setAssessment, setIndexText, show, showProbeNote, sleepMs, state } from './shared.js';
import { LESSONS } from './data.js';
import { callModel, callModelJSON, coachSystem } from './api.js';
import { renderBlockExtra } from './experiments.js';
import { startLesson } from './lesson.js';
import { EXPERIMENT_SYSTEM, INIT_SYSTEM, STEP_SYSTEM } from './prompts.js';
import { fallbackConclusion, parseExperimentResponse, sanitizeBlock, sanitizeStep } from './sanitize.js';
import { renderReport, setupFeynman, setupQuiz } from './report.js';
import { loadLab, selectLabExamples } from './lab.js';
import { clearResume, loadResume, saveResume } from './resume.js';

export function pickBuiltin(q) {
  if (/单摆|摆钟|钟摆|秋千|摆长|挂钟|摆杆|摆幅|摆锤/.test(q)) return LESSONS.pendulum;
  if (/彩虹|棱镜|色散|光的分解|白光/.test(q)) return LESSONS.prism;
  if (/抽卡|保底|卡池|出货|十连/.test(q)) return LESSONS.gacha;
  if (/二分|binary|猜答案/i.test(q)) return LESSONS.binary;
  return null;
}

// 模型没挂实验、或参数不合法时，按题目主题补一个对应的受控实验（客户端兜底）
export function defaultInteractiveFor(q) {
  q = String(q || "");
  if (/单摆|摆钟|钟摆|秋千|摆长|挂钟|摆杆|摆幅|摆锤|摆动/.test(q)) {
    return { type: "pendulum", params: { length: 1, gravity: 9.8, mass: 0.5, amplitude: 20 } };
  }
  if (/棱镜|色散|彩虹|白光|七色|七种颜色|雨滴|水珠|光的分解/.test(q)) {
    return { type: "prism", params: { medium: /雨滴|水珠/.test(q) ? "water" : "glass", angle: 49 } };
  }
  if (/二分|单调|check/i.test(q)) {
    return { type: "binary-line", params: { n: 16, boundary: 10 } };
  }
  if (/抽卡|保底|卡池|十连|出货|概率.*抽|期望.*抽/.test(q)) {
    return { type: "gacha-sim", params: { hard: 90, p: 0.006, softFrom: 74, softStep: 0.06, trials: 2000 } };
  }
  return null;
}

/* ============================================================
   一、共享渲染小件
   ============================================================ */

export function startWithQuestion(q) {
  q = (q || "").trim();
  if (!q) {
    $("#question").focus();
    return;
  }
  const builtin = pickBuiltin(q);
  if (builtin) {
    startLesson(builtin);
    return;
  }
  if (apiReady()) {
    startDynamic(q);
    return;
  }
  show("start");
  goPage("settings", true);
  $("#start-note").textContent = "自由模式需要先接入模型接口——在「设定」页填一个。";
  const apiStatus = document.getElementById("api-status");
  if (apiStatus) apiStatus.textContent = "自由模式需要先接上接口：填好 Key（兼容接口还要 Base URL）后点「保存接口」。";
}

export function newDynState(question) {
  return {
    question: question,
    title: "",
    plan: [],        // 块标题序列（大纲 + 已插入的拓展）
    history: [],     // 已完成块的评估 {title, verdict, note}
    current: null,   // 当前展示的块
    calls: 0,
    tokens: 0,
    deepens: 0,
    alts: 0,
    reexplained: false,  // 当前块是否已经换过讲法
    lastAnswer: null,    // {chosen, correct}
    lastAttempt: null,   // 出错重试用
    experiments: [],     // 每块的实验记录 {key,blockTitle,title,readout,explain}
    genTried: {},        // 已经尝试过生成实验的块
    genFails: {},        // 每块连续失败次数（>=2 自动跳过）
    genCount: 0,         // 本次会话已尝试生成的实验数
    usedForms: loadRecentForms(), // 最近用过的实验形式（跨会话），生成时避开
    diagnosis: null, // {topic, weak[], firm[]}：由诊断模式带进来
    busy: false,
    active: true
  };
}

function blockKey(block) {
  if (!block._key) {
    block._key = "b:" + String(block.title || "").trim().slice(0, 80);
  }
  return block._key;
}

function autoGenerateExperiment(block) {
  const d = state.dyn;
  if (!d || !d.active || state.mode !== "dynamic") return;
  if (block.interactive) return;
  const key = blockKey(block);
  if (d.genTried[key]) return;
  if ((d.genCount || 0) >= (LIMITS.maxGeneratedExperiments || 3)) return;
  if (d.calls >= LIMITS.maxCalls - 1) return;
  d.genTried[key] = true;
  d.genCount = (d.genCount || 0) + 1;
  maybeGenerateExperiment(d.question, block);
}

/* ---------- API ---------- */

/* ---------- 题目标记（只存本机，生成时避开） ---------- */
export function showGenPending(block) {
  const d = state.dyn;
  if (!d || !d.active || state.dyn !== d || state.mode !== "dynamic" || d.current !== block) return;
  const fig = $("#block-figure");
  if (!fig) return;
  fig.hidden = false;
  fig.classList.add("is-experiment");
  fig.innerHTML = '<div class="gen-pending gen-quiet">' +
    '<span class="gen-status">实验生成中…</span>' +
    '<span class="gen-why">正在按这块内容做一个小实验；不想等可以直接往下。</span>' +
  '</div>';
}

export function hideGenPending(block) {
  const d = state.dyn;
  if (!d || state.dyn !== d || state.mode !== "dynamic" || d.current !== block) return;
  const fig = $("#block-figure");
  if (!fig || !fig.querySelector(".gen-pending")) return;
  fig.hidden = true;
  fig.innerHTML = "";
}

export function showGenFailed(block, question, reason) {
  const d = state.dyn;
  if (!d || state.dyn !== d || state.mode !== "dynamic" || d.current !== block) return;
  if (block.interactive) return; // 已经有实验就别清掉
  const fig = $("#block-figure");
  if (!fig) return;
  const key = block._key || block.title || "";
  d.genFails[key] = (d.genFails[key] || 0) + 1;
  const skipped = d.genFails[key] >= 2;
  fig.hidden = false;
  fig.classList.add("is-experiment");
  fig.innerHTML = '<div class="gen-failed-note">' +
    '<span class="gen-status">' + (skipped ? "这块的实验已跳过" : "这块的实验没生成成功") + '</span>' +
    '<span class="gen-why"></span>' +
    '<button class="linkbtn exp-gen-retry" type="button">再试一次</button>' +
  '</div>';
  const why = String(reason || "").trim().slice(0, 140);
  const note = fig.querySelector(".gen-why");
  if (note) {
    note.textContent = skipped
      ? "连续两次没成功，先继续这一块；想试可以再点一次。"
      : "模型返回的实验不可用" + (why ? "（" + why + "）" : "") + "。可以直接继续，也可以再试一次。";
  }
  const btn = fig.querySelector(".exp-gen-retry");
  if (btn) btn.addEventListener("click", () => maybeGenerateExperiment(question, block));
}

export async function requestGeneratedExperiment(question, block) {
  const d = state.dyn;
  const labExamples = selectLabExamples(
    loadLab(),
    [question, block.title, (block.body || []).join(" ")].join(" ")
  ).map((e) => ({
    title: e.title,
    form: e.form,
    tags: e.tags,
    html: String(e.html || "").slice(0, 2500),
    excerpt: !!(e.excerpt || String(e.html || "").length > 2500)
  }));
  const basePayload = {
    question: question,
    block: { title: block.title, body: block.body, probe: block.probe },
    recent_forms: (d && d.usedForms ? d.usedForms : []).slice(0, 8),
    lab_examples: labExamples
  };
  const payload = JSON.stringify(basePayload);
  const usage = { input_tokens: 0, output_tokens: 0 };
  const EXP_TOKENS = 16000;

  async function attempt(userText, maxTokens) {
    const resp = await callModel(EXPERIMENT_SYSTEM, userText, state.cfg, maxTokens || EXP_TOKENS);
    usage.input_tokens += resp.usage.input_tokens || 0;
    usage.output_tokens += resp.usage.output_tokens || 0;
    return resp.text;
  }

  async function attemptWithBackoff(userText, maxTokens) {
    try {
      return await attempt(userText, maxTokens);
    } catch (e) {
      const msg = String((e && e.message) || "");
      if (/429|rate limit|too many|频繁|限流|5\d\d/i.test(msg)) {
        await sleepMs(2500);
        return await attempt(userText, maxTokens);
      }
      if (/max_tokens|maximum.*token|token.*limit|超出.*token/i.test(msg) && maxTokens !== 8000) {
        return await attempt(userText, 8000);
      }
      throw e;
    }
  }

  const compactRetry = JSON.stringify({
    ...basePayload,
    retry: "上一次输出被截断或为空。请只做一个最小实验：HTML 不超过 8KB，一个滑块 + 一张小图 + 一个实时读数，并在参数变化时调用 window.jiangtouReadout。先输出一行 JSON 元信息，再单独一行 ---HTML---，只写完整 HTML，不要解释或推理过程。"
  });

  // 先给接口一点喘息，避免紧接着 INIT 的第二次调用被限流
  await sleepMs(900);
  let parsed;
  try {
    parsed = parseExperimentResponse(await attemptWithBackoff(payload, EXP_TOKENS));
  } catch (e) {
    if (!/空内容|finish_reason=length|截断|length/i.test(String((e && e.message) || ""))) throw e;
    await sleepMs(700);
    parsed = parseExperimentResponse(await attemptWithBackoff(compactRetry, EXP_TOKENS));
  }
  if (parsed.spec || parsed.needed === false) return { parsed: parsed, usage: usage };

  // 格式不对/被截断：用更紧的格式和更小的体积再试一次
  await sleepMs(700);
  const nudge = JSON.stringify({
    ...basePayload,
    retry: "上一次输出不可用（" + (parsed.error || "格式不对") + "）。请严格按格式重来：只做一个最小实验，HTML 不超过 8KB，先输出一行 JSON 元信息，再单独一行 ---HTML---，只写完整 HTML，不要解释或推理过程。"
  });
  parsed = parseExperimentResponse(await attemptWithBackoff(nudge, EXP_TOKENS));
  return { parsed: parsed, usage: usage };
}

export async function maybeGenerateExperiment(question, block) {
  const d = state.dyn;
  if (!d || !d.active) return;
  if (d.calls >= LIMITS.maxCalls - 2) return;
  blockKey(block);
  showGenPending(block);
  try {
    const { parsed, usage } = await requestGeneratedExperiment(question, block);
    if (!d.active) return;
    if (state.dyn !== d || state.mode !== "dynamic") return;
    d.calls += 1;
    d.tokens += (usage.input_tokens || 0) + (usage.output_tokens || 0);
    if (parsed.needed === false) {
      hideGenPending(block);
      renderDynProgress();
      return;
    }
    if (!parsed.spec) {
      showGenFailed(block, question, parsed.error);
      renderDynProgress();
      return;
    }
    if (d.current !== block) return;
    block.interactive = parsed.spec;
    const form = parsed.spec.params && parsed.spec.params.form;
    if (form) {
      d.usedForms = [form].concat((d.usedForms || []).filter((x) => x !== form)).slice(0, 12);
      rememberForm(form);
    }
    renderBlockExtra(block);
    renderDynProgress();
  } catch (err) {
    showGenFailed(block, question, err && err.message);
  }
}

// 页面离开前顺手存一份（在课上刷新/关标签时不至于全丢）
export function saveDynNow() {
  if (state.mode === "dynamic" && state.dyn && state.dyn.active && state.dyn.current) {
    saveResume(state.dyn);
  }
}

// 从本机快照继续上次的课：不重新拆题、不重新生成已生成的实验
export function resumeDyn() {
  const snap = loadResume();
  if (!snap) return false;
  const src = snap.dyn;

  const d = newDynState(src.question);
  d.title = src.title || src.question;
  d.plan = src.plan;
  d.history = src.history;
  d.current = src.current;
  d.baseTitle = src.current.title;
  d.calls = src.calls;
  d.tokens = src.tokens;
  d.deepens = src.deepens;
  d.alts = src.alts;
  d.reexplained = src.reexplained;
  d.experiments = src.experiments;
  d.genTried = src.genTried;
  d.genFails = src.genFails;
  d.genCount = src.genCount;
  d.diagnosis = src.diagnosis || null;

  state.mode = "dynamic";
  state.dyn = d;
  state.feynman = null;
  state.report = null;
  state.quiz = null;
  state.endFuzzy = [];
  state.experiment = null;
  state.archiveEntry = null;

  const thread = $("#thread");
  if (thread) {
    thread.textContent = "";
    thread.classList.add("hidden");
  }
  hideTyping();
  $("#lesson-title-mini").textContent = d.title;
  $("#start-note").textContent = "";
  renderDynBlock(d.current, "");
  show("lesson");
  saveResume(d);
  window.scrollTo({ top: 0, behavior: "smooth" });
  return true;
}

/* 生成实验连续失败后的自动重做（由 experiments.js 的健康监工触发） */
document.addEventListener("jiangtou:regen", (event) => {
  const block = event && event.detail && event.detail.block;
  const d = state.dyn;
  if (!block || !d || !d.active || state.mode !== "dynamic") return;
  if (d.current !== block) return;
  maybeGenerateExperiment(d.question, block);
});

export async function startDynamic(question) {  state.mode = "dynamic";
  state.dyn = newDynState(question);
  state.dyn.diagnosis = state.lastDiagnosis || null;
  state.lastDiagnosis = null;
  const d = state.dyn;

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

  $("#loading-text").textContent = "正在分析问题……";
  show("loading");

  try {
    const requestInit = async (formatFix) => {
      const payload = { question: question, limits: { min_blocks: 2, max_blocks: LIMITS.maxBlocks } };
      if (formatFix) payload.format_fix = formatFix;
      const res = await callModelJSON(coachSystem(INIT_SYSTEM), JSON.stringify(payload), 4000);
      if (!d.active) return { data: null };
      d.calls += 1;
      d.tokens += res.usage.input_tokens + res.usage.output_tokens;
      return res;
    };

    let { data } = await requestInit("");
    if (!d.active || !data) return;
    let block;
    try {
      block = sanitizeBlock(data.block);
    } catch (e1) {
      if (!/格式|敲一敲|讲解块|JSON/i.test(String(e1 && e1.message))) throw e1;
      $("#loading-text").textContent = "格式没对上，正在按格式重来……";
      ({ data } = await requestInit(
        "上一次返回的 block 不合格式。请严格返回：block:{title,body:[字符串段落…],probe:{question,options:[至少 2 个字符串],correct:正确选项的数字下标,note,explain}}；不要用 HTML 或代码块包裹 JSON。"
      ));
      if (!d.active || !data) return;
      block = sanitizeBlock(data.block);
    }
    if (!block.interactive) {
      const auto = defaultInteractiveFor(question);
      if (auto) block.interactive = auto;
    }
    const title = String(data.title || question);
    const analysis = typeof data.analysis === "string" ? data.analysis.trim() : "";
    let outline = Array.isArray(data.outline) ? data.outline.map(String) : [];
    outline = outline.slice(0, LIMITS.maxBlocks);
    if (outline.length < 2) outline = [block.title];
    else outline[0] = block.title;

    d.title = title;
    d.plan = outline;
    d.history = [];
    d.current = block;
    d.deepens = 0;
    d.reexplained = false;
    d.lastAnswer = null;

    if (analysis) addThread("tutor", analysis);

    $("#lesson-title-mini").textContent = title;
    renderDynBlock(block, "");
    show("lesson");
  } catch (err) {
    if (!d.active) return;
    show("start");
    $("#start-note").textContent = "自由模式没能拆成功：" + err.message;
  }
}

export function renderDynProgress() {
  const d = state.dyn;
  const wrap = $("#segments");
  wrap.textContent = "";
  d.plan.forEach((t, i) => {
    const seg = el("span", "seg");
    const h = i < d.history.length ? d.history[i] : null;
    if (h) seg.classList.add(h.verdict === "firm" ? "seg-solid" : "seg-shaky");
    if (i === d.history.length) seg.classList.add("seg-current");
    wrap.appendChild(seg);
  });
  setIndexText($("#block-index"),
    String(Math.min(d.history.length + 1, d.plan.length)).padStart(2, "0"));
  setIndexText($("#block-total"), "/ " + String(d.plan.length).padStart(2, "0"));
  const asideNum = $("#block-aside-num");
  if (asideNum) asideNum.textContent = String(Math.min(d.history.length + 1, d.plan.length)).padStart(2, "0");
  const asideTotal = $("#block-aside-total");
  if (asideTotal) asideTotal.textContent = "/ " + String(d.plan.length).padStart(2, "0");

  // 用量只在快用完时露一次面：平时不摆仪表盘
  const bl = $("#budget-line");
  const usedRatio = d.tokens / LIMITS.tokenBudget;
  if (usedRatio >= 0.6) {
    bl.textContent = "Token 预算已用 " + Math.round(usedRatio * 100) + "%，随时可以收口。";
    bl.classList.remove("hidden");
    if (bl.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      bl.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 320 });
    }
  } else {
    bl.textContent = "";
    bl.classList.add("hidden");
  }
  // 每次进度更新都留一份快照，刷新后可以接着上
  if (state.mode === "dynamic" && d.active) saveResume(d);
}

export function renderDynBlock(block, assessmentNote) {
  const d = state.dyn;
  d.current = block;
  d.baseTitle = block.title;
  d.phase = "read";
  d.lastAnswer = null;
  d.reexplained = false;

  setAssessment(assessmentNote);
  $("#block-eyebrow").textContent = "第 " + (d.history.length + 1) + " 块";
  $("#block-title").textContent = block.title;
  fillBody(block.body);
  renderBlockExtra(block);
  autoGenerateExperiment(block);
  renderProbe(block.probe, dynAnswer);

  $("#self-note").classList.remove("hidden");
  const self = $("#self-input");
  self.value = "";
  self.disabled = false;

  $("#btn-conclude").classList.remove("hidden");
  renderDynProgress();
  clearActions();
}

export function renderDynAlt(block, assessmentNote) {
  const d = state.dyn;
  d.current = block;
  d.phase = "alt";
  d.lastAnswer = null;

  setAssessment(assessmentNote);
  $("#block-eyebrow").textContent = "第 " + (d.history.length + 1) + " 块 · 换一种讲法";
  $("#block-title").textContent = block.title;
  fillBody(block.body);
  renderBlockExtra(block);
  autoGenerateExperiment(block);
  renderProbe(block.probe, dynAnswer);

  $("#self-note").classList.remove("hidden");
  $("#self-input").value = "";

  renderDynProgress();
  clearActions();
}

export function dynAnswer(i, probe, clickedBtn) {
  const d = state.dyn;
  if (!d || d.busy) return;
  const right = i === probe.correct;

  markOptions(probe, i, clickedBtn);
  showProbeNote(right, probe);
  d.lastAnswer = { chosen: probe.options[i], correct: right };
  pingProbe();
  buildDynAnswerActions();
}

export function buildDynAnswerActions() {
  const d = state.dyn;
  const actions = $("#block-actions");
  actions.textContent = "";
  if (!d || !d.lastAnswer) return;

  const isAlt = d.phase === "alt";
  if (!isAlt) {
    const go = el("button", "btn primary", "继续——它来判断这块站没站稳");
    go.type = "button";
    go.addEventListener("click", () => dynContinue("continue"));
    actions.appendChild(go);

    if (!d.reexplained) {
      const shake = el("button", "linkbtn", "还是有点糊，换种讲法");
      shake.type = "button";
      shake.addEventListener("click", () => dynContinue("reexplain"));
      actions.appendChild(shake);
    }
  } else {
    const go = el("button", "btn primary", "这下通了，继续");
    go.type = "button";
    go.addEventListener("click", () => dynContinue("continue"));
    actions.appendChild(go);

    const stuck = el("button", "linkbtn", "还是糊——先记下，带着问号走");
    stuck.type = "button";
    stuck.addEventListener("click", () => dynContinue("stuck"));
    actions.appendChild(stuck);
  }

  const flag = el("button", "linkbtn flag-link", "这题有问题？");
  flag.type = "button";
  flag.addEventListener("click", () => flagQuestion("敲一敲", $("#probe-q").textContent));
  actions.appendChild(flag);
}

export function restoreDynActions() {
  const d = state.dyn;
  if (!d) return;
  if (d.lastAnswer) buildDynAnswerActions();
  else clearActions();
}

export function addThread(role, text) {
  const thread = $("#thread");
  if (!thread || !text) return;
  thread.classList.remove("hidden");
  const msg = el("div", "msg " + role);
  msg.appendChild(el("span", "who", role === "you" ? "YOU / 你" : "讲透"));
  msg.appendChild(el("span", null, text));
  thread.appendChild(msg);
  thread.scrollTop = thread.scrollHeight;
}

export function showTyping() {
  const thread = $("#thread");
  if (!thread) return;
  hideTyping();
  const msg = el("div", "msg tutor typing");
  msg.id = "thread-typing";
  msg.appendChild(el("span", "who", "讲透"));
  msg.appendChild(el("span", "dots", "正在想"));
  thread.classList.remove("hidden");
  thread.appendChild(msg);
  thread.scrollTop = thread.scrollHeight;
}

export function dynSpeak() {
  const d = state.dyn;
  if (!d || d.busy) return;
  const text = ($("#self-input").value || "").trim();
  if (!text) {
    $("#self-input").focus();
    return;
  }
  addThread("you", text);
  dynContinue("speak");
}

export function dynAsk() {
  const d = state.dyn;
  if (!d || d.busy) return;
  const text = ($("#self-input").value || "").trim();
  if (!text) {
    $("#self-input").focus();
    return;
  }
  addThread("you", text);
  dynContinue("ask");
}

export function setActionsBusy(text) {
  const actions = $("#block-actions");
  actions.textContent = "";
  actions.appendChild(el("span", "note busy", String(text).replace(/…+$/, "")));
}

export function buildStepPayload(intent, answer, selfText) {
  const d = state.dyn;
  const blocksLeft = Math.max(0, LIMITS.maxBlocks - d.plan.length);
  const deepensLeft = Math.max(0, LIMITS.maxDeepens - d.deepens);
  const callsLeft = Math.max(0, LIMITS.maxCalls - d.calls - 1);
  const mustConclude =
    blocksLeft <= 0 ||
    callsLeft <= 0 ||
    d.tokens > LIMITS.tokenBudget * 0.85 ||
    intent === "conclude";

  return {
    payload: {
      question: d.question,
      outline: d.plan,
      history: d.history.map((h) => ({ title: h.title, verdict: h.verdict, note: h.note })),
      current_block: d.current,
      answer: answer
        ? { chosen: answer.chosen, correct: answer.correct, self_note: intent === "ask" ? null : ((selfText || "").trim() || null) }
        : ((selfText || "").trim() && intent !== "ask"
          ? { chosen: null, correct: null, self_note: selfText.trim() }
          : null),
      ask: intent === "ask" ? ((selfText || "").trim() || null) : null,
      intent: intent,
      experiments: (d.experiments || []).map((e) => ({
        block: e.blockTitle || "",
        title: e.title || "",
        prediction: e.prediction || null,
        readout: e.readout ? { label: e.readout.label, summary: e.readout.summary } : null,
        note: e.explain || null
      })).slice(0, 6),
      limits: {
        blocks_left: blocksLeft,
        deepens_left: deepensLeft,
        calls_left: callsLeft,
        must_conclude: mustConclude
      }
    },
    mustConclude: mustConclude
  };
}

export function coerceStep(step, d, mustConclude, intent) {
  // 边界优先：该收口就收口，模型给什么都拦下
  if (mustConclude && step.action !== "conclude") {
    return {
      assessment: step.assessment,
      action: "conclude",
      block: null,
      conclusion: fallbackConclusion(d)
    };
  }
  // 用户意图优先
  if (intent === "reexplain" && step.action !== "reexplain" && step.action !== "conclude" && step.block) {
    step.action = "reexplain";
  }
  if (intent === "stuck" && step.action === "reexplain" && step.block) {
    step.action = "next";
  }
  if (intent === "ask" && step.action !== "answer" && step.action !== "conclude") {
    return {
      assessment: step.assessment,
      action: "answer",
      block: null,
      conclusion: null,
      outline: step.outline,
      reply: step.reply || "这次回答没按追问的格式来，换个问法再试一次。"
    };
  }
  if (step.action === "answer" && !step.reply) {
    step.reply = "（接口没有给出回答内容，换个问法再试一次。）";
  }
  // 加深额度
  if (step.action === "deepen" && d.deepens >= LIMITS.maxDeepens && step.block) {
    step.action = "next";
  }
  // 需要内容却没有内容，就收口
  if (["next", "deepen", "reexplain"].includes(step.action) && !step.block) {
    return {
      assessment: step.assessment,
      action: "conclude",
      block: null,
      conclusion: fallbackConclusion(d)
    };
  }
  return step;
}

export async function requestStep(intent, answer, selfText) {
  const d = state.dyn;
  const built = buildStepPayload(intent, answer, selfText);

  const { data, usage } = await callModelJSON(coachSystem(STEP_SYSTEM), JSON.stringify(built.payload), 4000);
  d.calls += 1;
  d.tokens += usage.input_tokens + usage.output_tokens;

  let step = sanitizeStep(data);
  step = coerceStep(step, d, built.mustConclude, intent);
  if (step.action === "conclude" && !step.conclusion) {
    step.conclusion = fallbackConclusion(d);
  }
  return step;
}

export async function dynContinue(intent) {
  const d = state.dyn;
  if (!d || d.busy) return;

  const selfText = ($("#self-input") && $("#self-input").value) || "";
  d.lastAttempt = { intent: intent, answer: d.lastAnswer, selfText: selfText };
  d.busy = true;
  $("#btn-conclude").classList.add("hidden");
  $("#self-input").value = "";

  const busyText = intent === "conclude"
    ? "正在收口……"
    : intent === "reexplain"
      ? "正在换一种讲法……"
      : intent === "speak"
        ? "正在读你的理解……"
        : intent === "ask"
          ? "正在回答你的追问……"
          : "正在评估刚才的回答，决定下一步……";
  setActionsBusy(busyText);
  showTyping();

  try {
    const step = await requestStep(intent, d.lastAnswer, selfText);
    d.busy = false;
    hideTyping();
    if (!d.active) return;
    applyStep(step);
  } catch (err) {
    d.busy = false;
    hideTyping();
    if (!d.active) return;
    dynError(err);
  }
}

export function dynError(err) {
  const d = state.dyn;
  const actions = $("#block-actions");
  actions.textContent = "";
  actions.appendChild(el("span", "note", "这一步没走通：" + err.message + "　"));

  const retry = el("button", "linkbtn", "重试这一步");
  retry.type = "button";
  retry.addEventListener("click", () => {
    const last = d.lastAttempt;
    if (!last) return;
    d.lastAnswer = last.answer;
    if (last.selfText) $("#self-input").value = last.selfText;
    dynContinue(last.intent);
  });
  actions.appendChild(retry);

  $("#btn-conclude").classList.remove("hidden");
}

export function completeBlock(assessment) {
  const d = state.dyn;
  d.history.push({
    title: d.baseTitle || d.current.title,
    verdict: assessment.verdict,
    note: assessment.note
  });
}

export function applyStep(step) {
  const d = state.dyn;
  const a = step.assessment;

  if (step.outline && step.outline.length) {
    const merged = step.outline.slice();
    while (merged.length < d.history.length) {
      merged.push(d.plan[merged.length] || "步骤");
    }
    d.plan = merged;
  }

  if (step.action === "answer") {
    if (step.reply) addThread("tutor", step.reply);
    hideTyping();
    renderDynProgress();
    restoreDynActions();
    return;
  }

  if (step.action === "conclude") {
    completeBlock(a);
    showDynEnd(step.conclusion || fallbackConclusion(d), a.note);
    return;
  }

  if (step.action === "reexplain") {
    d.reexplained = true;
    d.alts = (d.alts || 0) + 1;
    renderWithTransition(() => renderDynAlt(step.block, a.note));
    return;
  }

  // next / deepen
  completeBlock(a);
  const nextSlot = d.history.length; // completeBlock 之后的下一格
  if (step.action === "deepen") {
    d.deepens += 1;
    d.plan.splice(nextSlot, 0, step.block.title);
  } else {
    if (nextSlot < d.plan.length) d.plan[nextSlot] = step.block.title;
    else d.plan.push(step.block.title);
  }
  renderWithTransition(() => renderDynBlock(step.block, a.note));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function showDynEnd(conclusion, finalNote) {
  const d = state.dyn;
  clearResume();
  const stats = "「" + d.title + "」收口了，一共敲了 " + d.history.length + " 块。";
  $("#end-sub").textContent = finalNote ? finalNote + "　" + stats : stats;

  renderConclusion(conclusion.title, conclusion.points);

  const items = d.history
    .filter((h) => h.verdict === "shaky")
    .map((h) => ({
      cls: "amber",
      tag: "当时没站稳",
      title: h.title,
      why: h.note || ""
    }));
  renderFuzzyList(items);

  renderReport({
    mode: "自由模式 · " + (state.cfg.provider === "compat" ? "兼容接口" : "Anthropic"),
    title: d.title,
    blocks: d.history.length,
    probes: d.history.length,
    firm: d.history.filter((h) => h.verdict === "firm").length,
    shaky: d.history.filter((h) => h.verdict === "shaky").length,
    alt: d.alts || 0,
    deepen: d.deepens,
    calls: d.calls,
    tokens: d.tokens,
    experiment: state.experiment,
    experiments: (d.experiments || []).map((e) => ({
      blockTitle: e.blockTitle || "",
      title: e.title || "互动实验",
      form: e.form || "",
      prediction: e.prediction || "",
      summary: (e.readout && e.readout.summary) || "",
      experimentNote: (e.readout && e.readout.explain) || "",
      explain: e.explain || ""
    })),
    diagnosis: d.diagnosis || null,
    route: d.history.map((h) => ({
      title: h.title,
      verdict: h.verdict,
      label: h.verdict === "firm" ? "站稳" : "当时晃"
    }))
  });
  setupFeynman();
  setupQuiz();
  state.endFuzzy = items;
  const entry = {
    id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    date: new Date().toISOString(),
    title: d.title,
    shaky: items.map((it) => it.title + "：" + (it.why || ""))
  };
  state.archiveEntry = entry;
  saveArchiveEntry(entry);

  $("#btn-again").classList.add("hidden"); // 动态模式重放会再花 token，不给这个按钮
  show("end");
}

/* ============================================================
   四、收口报告与费曼复述
   ============================================================ */

