/* 配方渲染：模型只给内容与参数，交互、动效与读数由这里统一负责 */
import { el, state, upsertExperiment } from "./shared.js";
import { bumpStat } from "./exp-stats.js";
import { createSimEngine, parseSimExpr } from "./sim.js";
import { freqOfMidi, patternBeats } from "./music.js";
import { mountPredictGate, defaultPredict } from "./exp-gate.js";

const NUM = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const fmtNum = (v) => NUM.format(Math.round(Number(v) * 100) / 100);

function canAnim() {
  return typeof window !== "undefined" && window.gsap &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function shell(box, p, note) {
  box.classList.add("is-experiment");
  box.innerHTML =
    '<div class="experiment recipe" data-kind="' + p.kind + '">' +
      '<div class="exp-head"><span class="exp-label">实验</span><span class="exp-note">' + note + "</span></div>" +
      '<h4 class="recipe-title"></h4>' +
      '<div class="recipe-body"></div>' +
      '<p class="recipe-readout" hidden></p>' +
    "</div>";
  const title = box.querySelector(".recipe-title");
  if (title) title.textContent = p.title;
  return { body: box.querySelector(".recipe-body"), status: box.querySelector(".recipe-readout") };
}

function announce(meta, status, p, readout) {
  if (!meta._recipeCounted) {
    meta._recipeCounted = true;
    bumpStat("recipeReadouts");
  }
  if (typeof meta._onObserved === "function") meta._onObserved();
  // 结论并入读数摘要；explain 留空，避免报告把它误标成「你的解释」
  const stored = [readout.summary, p.conclusion].filter(Boolean).join("｜");
  const recorded = upsertExperiment(meta.blockKey || ("recipe:" + p.kind), {
    blockTitle: meta.blockTitle || "",
    title: p.title,
    form: p.form,
    readout: { label: readout.label, summary: stored, explain: "" }
  });
  if (!status) return;
  status.hidden = false;
  status.textContent = (recorded ? "读数已记入报告：" : "读数：") +
    [readout.label, readout.summary].filter(Boolean).join(" · ");
}

function renderSliderBars(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 滑杆＋条形");
  const s = p.slider;
  const unit = s.unit || "";
  const wrap = el("div", "recipe-slider");

  const row = el("div", "recipe-slider-row");
  row.appendChild(el("span", "recipe-k", s.label));
  const out = el("output", "recipe-val");
  row.appendChild(out);
  wrap.appendChild(row);

  const range = document.createElement("input");
  range.type = "range";
  range.className = "recipe-range";
  range.min = String(s.min);
  range.max = String(s.max);
  range.step = String(s.step);
  range.value = String(s.value);
  wrap.appendChild(range);

  const bars = el("div", "recipe-bars");
  const rows = p.bars.map((b) => {
    const bar = el("div", "recipe-bar");
    bar.appendChild(el("span", "recipe-bar-label", b.label));
    const track = el("div", "recipe-track");
    const fill = el("div", "recipe-fill");
    track.appendChild(fill);
    bar.appendChild(track);
    const val = el("span", "recipe-bar-val");
    bar.appendChild(val);
    bars.appendChild(bar);
    return { b: b, fill: fill, val: val };
  });
  wrap.appendChild(bars);
  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  const fmtV = (v) => fmtNum(v) + unit;

  function update() {
    const v = Number(range.value) || 0;
    out.textContent = fmtV(v);
    const values = rows.map((r) => r.b.base + r.b.per * v);
    const maxAbs = Math.max(1e-6, ...values.map((x) => Math.abs(x)));
    rows.forEach((r, i) => {
      r.val.textContent = fmtV(values[i]);
      r.fill.style.width = Math.max(0, Math.min(100, Math.abs(values[i]) / maxAbs * 100)) + "%";
      r.fill.classList.toggle("neg", values[i] < 0);
    });
    announce(meta, status, p, {
      label: s.label + " " + fmtV(v),
      summary: rows.map((r, i) => r.b.label + " " + fmtV(values[i])).join(" · "),
      explain: p.conclusion
    });
  }

  range.addEventListener("input", update);
  update();
  if (canAnim()) {
    window.gsap.fromTo(wrap, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

function renderAB(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · A/B 对比");
  const unit = p.unit || "";
  const fmtV = (v) => fmtNum(v) + unit;

  if (p.question) body.appendChild(el("p", "recipe-q", p.question));

  const grid = el("div", "recipe-ab");
  const maxAbs = Math.max(1e-6, Math.abs(p.a.value), Math.abs(p.b.value));
  const cards = [["a", p.a], ["b", p.b]].map(([key, opt]) => {
    const card = el("button", "recipe-ab-card");
    card.type = "button";
    card.appendChild(el("span", "recipe-ab-k", opt.label));
    card.appendChild(el("span", "recipe-ab-v", fmtV(opt.value)));
    const track = el("div", "recipe-track");
    const fill = el("div", "recipe-fill");
    fill.style.width = Math.max(0, Math.min(100, Math.abs(opt.value) / maxAbs * 100)) + "%";
    if (opt.value < 0) fill.classList.add("neg");
    track.appendChild(fill);
    card.appendChild(track);
    if (opt.note) card.appendChild(el("span", "recipe-ab-note", opt.note));
    card.addEventListener("click", () => select(key));
    grid.appendChild(card);
    return { key: key, card: card, opt: opt };
  });
  body.appendChild(grid);
  if (p.conclusion) body.appendChild(el("p", "recipe-conclusion", p.conclusion));

  function select(key) {
    const opt = key === "a" ? p.a : p.b;
    cards.forEach((c) => c.card.classList.toggle("is-on", c.key === key));
    announce(meta, status, p, {
      label: opt.label + " " + fmtV(opt.value),
      summary: p.a.label + " " + fmtV(p.a.value) + " ／ " + p.b.label + " " + fmtV(p.b.value),
      explain: opt.note || p.conclusion
    });
  }
  select("a");
  if (canAnim()) {
    window.gsap.fromTo(grid, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

function renderTimeline(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 时间轴");
  const events = p.events;
  const wrap = el("div", "recipe-timeline");

  const axis = el("div", "recipe-axis");
  const dots = events.map(() => {
    const d = el("span", "recipe-dot");
    axis.appendChild(d);
    return d;
  });
  wrap.appendChild(axis);

  const row = el("div", "recipe-slider-row");
  const atEl = el("span", "recipe-tl-at");
  row.appendChild(atEl);
  const range = document.createElement("input");
  range.type = "range";
  range.className = "recipe-range";
  range.min = "0";
  range.max = String(events.length - 1);
  range.step = "1";
  range.value = "0";
  row.appendChild(range);
  wrap.appendChild(row);

  const panel = el("div", "recipe-tl-panel");
  const labelEl = el("p", "recipe-tl-label");
  const textEl = el("p", "recipe-tl-text");
  panel.appendChild(labelEl);
  panel.appendChild(textEl);
  wrap.appendChild(panel);
  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  function show(i) {
    const idx = Math.max(0, Math.min(events.length - 1, Math.round(Number(range.value) || 0)));
    dots.forEach((d, j) => d.classList.toggle("is-on", j <= idx));
    const e = events[idx];
    atEl.textContent = e.at || "第 " + (idx + 1) + " 步";
    labelEl.textContent = e.label;
    textEl.textContent = e.text || "";
    if (canAnim()) {
      window.gsap.fromTo(panel, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" });
    }
    announce(meta, status, p, {
      label: (e.at ? e.at + " · " : "") + e.label,
      summary: e.text || e.label,
      explain: p.conclusion
    });
  }

  range.addEventListener("input", () => show(Number(range.value)));
  show(0);
}

function renderClassify(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 分类判断");
  const wrap = el("div", "recipe-classify");
  const list = el("div", "recipe-items");
  let correct = 0;
  let answered = 0;

  p.items.forEach((item) => {
    const row = el("div", "recipe-item");
    row.appendChild(el("span", "recipe-item-text", item.text));
    const groups = el("span", "recipe-buckets");
    const btns = p.buckets.map((label, bi) => {
      const btn = el("button", "recipe-bucket", label);
      btn.type = "button";
      btn.addEventListener("click", () => answer(row, btns, bi, item));
      groups.appendChild(btn);
      return btn;
    });
    row.appendChild(groups);
    list.appendChild(row);
  });
  wrap.appendChild(list);
  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  function answer(row, btns, bi, item) {
    if (row.dataset.done) return;
    row.dataset.done = "1";
    const ok = bi === item.bucket;
    if (ok) correct += 1;
    answered += 1;
    btns.forEach((b, j) => {
      b.disabled = true;
      if (j === item.bucket) b.classList.add("correct");
      else if (j === bi) b.classList.add("wrong");
    });
    row.classList.toggle("is-ok", ok);
    row.appendChild(el("span", "recipe-item-mark " + (ok ? "ok" : "miss"), ok ? "对" : "错"));
    const summary = "答对 " + correct + " / " + answered +
      (answered === p.items.length ? "（共 " + p.items.length + " 条）" : "（已答 " + answered + " 条）");
    announce(meta, status, p, { label: "分类判断", summary: summary, explain: p.conclusion });
  }
}

const SIM_COLORS = ["#d97757", "#7fa6b8", "#c9b37e"];

function fmtSim(v, d) {
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  const dec = d == null ? (abs >= 100 ? 0 : abs >= 10 ? 1 : 2) : d;
  return v.toFixed(dec);
}

function fmtAxis(v) {
  const abs = Math.abs(v);
  if (abs >= 10000) return (v / 1000).toFixed(0) + "k";
  if (abs >= 100) return v.toFixed(0);
  if (abs >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

function fmtSigned(n) {
  return (n > 0 ? "+" : "") + n;
}

function renderMusic(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 旋律与音阶");
  let selected = 0;
  let tempo = p.tempo;
  let transpose = 0;
  let playing = false;
  let audioCtx = null;
  let sources = [];
  let rafId = 0;

  const wrap = el("div", "recipe-music");
  const tabs = el("div", "music-tabs");
  const chart = el("div", "music-chart");
  const canvas = document.createElement("canvas");
  canvas.className = "music-canvas";
  chart.appendChild(canvas);
  wrap.appendChild(tabs);
  wrap.appendChild(chart);

  const controls = el("div", "music-controls");
  const playBtn = el("button", "exp-btn music-play", "播放");
  playBtn.type = "button";
  controls.appendChild(playBtn);
  wrap.appendChild(controls);

  const tempoRow = el("div", "recipe-slider-row");
  tempoRow.appendChild(el("span", "recipe-k", "速度"));
  const tempoVal = el("output", "recipe-val");
  tempoRow.appendChild(tempoVal);
  const tempoRange = document.createElement("input");
  tempoRange.type = "range";
  tempoRange.className = "recipe-range music-tempo";
  tempoRange.min = "40";
  tempoRange.max = "200";
  tempoRange.step = "1";
  tempoRange.value = String(tempo);
  wrap.appendChild(tempoRow);
  wrap.appendChild(tempoRange);

  const trRow = el("div", "recipe-slider-row");
  trRow.appendChild(el("span", "recipe-k", "移调"));
  const trVal = el("output", "recipe-val");
  trRow.appendChild(trVal);
  const trRange = document.createElement("input");
  trRange.type = "range";
  trRange.className = "recipe-range music-transpose";
  trRange.min = "-12";
  trRange.max = "12";
  trRange.step = "1";
  trRange.value = "0";
  wrap.appendChild(trRow);
  wrap.appendChild(trRange);

  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  const patterns = p.patterns;
  patterns.forEach((pat, i) => {
    const b = el("button", "music-tab", pat.label);
    b.type = "button";
    b.addEventListener("click", () => {
      if (selected === i) return;
      selected = i;
      stop();
      updateTabs();
      draw(-1);
    });
    tabs.appendChild(b);
  });

  function updateTabs() {
    Array.prototype.forEach.call(tabs.children, (b, i) => b.classList.toggle("is-on", i === selected));
  }
  updateTabs();

  const notes = () => patterns[selected].notes;
  const midiOf = (n) => n.midi + transpose;
  const ctx2d = canvas.getContext("2d");

  function draw(playheadBeats) {
    if (!canvas.isConnected || !ctx2d) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, canvas.clientWidth || chart.clientWidth || 480);
    const cssH = 190;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssW, cssH);
    ctx2d.fillStyle = "#141413";
    ctx2d.fillRect(0, 0, cssW, cssH);

    const padL = 34, padR = 10, padT = 14, padB = 24;
    const plotW = Math.max(40, cssW - padL - padR);
    const plotH = Math.max(40, cssH - padT - padB);
    const ns = notes();
    const total = Math.max(0.001, patternBeats(ns));
    let lo = Infinity, hi = -Infinity;
    ns.forEach((n) => {
      const m = midiOf(n);
      if (m < lo) lo = m;
      if (m > hi) hi = m;
    });
    if (!Number.isFinite(lo)) { lo = 60; hi = 72; }
    lo -= 1;
    hi += 1;
    const yOf = (m) => padT + (1 - (m - lo) / Math.max(1, hi - lo)) * plotH;

    ctx2d.strokeStyle = "rgba(250,249,245,.09)";
    ctx2d.lineWidth = 1;
    for (let m = Math.ceil(lo); m <= hi; m++) {
      if (m % 12 !== 0) continue;
      const y = yOf(m);
      ctx2d.beginPath();
      ctx2d.moveTo(padL, y);
      ctx2d.lineTo(cssW - padR, y);
      ctx2d.stroke();
      ctx2d.fillStyle = "rgba(250,249,245,.42)";
      ctx2d.font = '9px "Bahnschrift", sans-serif';
      ctx2d.textAlign = "right";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText("C" + (Math.floor(m / 12) - 1), padL - 4, y);
    }

    let beat = 0;
    ns.forEach((n) => {
      const x = padL + (beat / total) * plotW;
      const w = Math.max(3, (n.beats / total) * plotW - 2);
      const y = yOf(midiOf(n));
      ctx2d.fillStyle = "#d97757";
      ctx2d.fillRect(x, y - 5, w, 10);
      beat += n.beats;
    });

    if (playheadBeats >= 0) {
      const x = padL + Math.min(1, playheadBeats / total) * plotW;
      ctx2d.strokeStyle = "rgba(250,249,245,.7)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x, padT);
      ctx2d.lineTo(x, padT + plotH);
      ctx2d.stroke();
    }

    ctx2d.fillStyle = "rgba(250,249,245,.5)";
    ctx2d.font = '9px "Bahnschrift", sans-serif';
    ctx2d.textAlign = "left";
    ctx2d.textBaseline = "alphabetic";
    ctx2d.fillText("0 拍", padL, cssH - 6);
    ctx2d.textAlign = "right";
    ctx2d.fillText(total.toFixed(1) + " 拍", cssW - padR, cssH - 6);
  }

  function stopAudio() {
    sources.forEach((s) => { try { s.stop(); } catch (e) { /* 已结束 */ } });
    sources = [];
  }

  function stop() {
    playing = false;
    stopAudio();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    playBtn.textContent = "播放";
    draw(-1);
  }

  function ensureCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function play() {
    stop();
    const ctx = ensureCtx();
    if (!ctx) {
      playBtn.textContent = "浏览器不支持声音";
      return;
    }
    const spb = 60 / tempo;
    const ns = notes();
    const total = patternBeats(ns);
    if (!total) return;
    let t = ctx.currentTime + 0.08;
    ns.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = t;
      const end = t + n.beats * spb;
      osc.type = "triangle";
      osc.frequency.value = freqOfMidi(midiOf(n));
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.2, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, Math.max(start + 0.03, end - 0.01));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
      sources.push(osc);
      t = end;
    });
    playing = true;
    playBtn.textContent = "停止";
    const totalSec = total * spb;
    const startReal = performance.now();
    function tick() {
      if (!playing) return;
      if (!canvas.isConnected) { stop(); return; }
      const elapsed = Math.max(0, (performance.now() - startReal) / 1000);
      draw(elapsed / spb);
      if (elapsed < totalSec) rafId = requestAnimationFrame(tick);
      else stop();
    }
    tick();
    announce(meta, status, p, {
      label: "播放：" + patterns[selected].label,
      summary: ns.length + " 个音 · 移调 " + fmtSigned(transpose) + " 半音 · 约 " + totalSec.toFixed(1) + " 秒",
      explain: p.conclusion
    });
  }

  playBtn.addEventListener("click", () => (playing ? stop() : play()));
  tempoRange.addEventListener("input", () => {
    tempo = Math.round(Number(tempoRange.value) || 120);
    tempoVal.textContent = tempo + " BPM";
    if (playing) stop();
  });
  trRange.addEventListener("input", () => {
    transpose = Math.round(Number(trRange.value) || 0);
    trVal.textContent = fmtSigned(transpose) + " 半音";
    if (playing) stop();
    draw(-1);
  });
  tempoVal.textContent = tempo + " BPM";
  trVal.textContent = "0 半音";
  draw(-1);

  if (canAnim()) {
    window.gsap.fromTo(wrap, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

const CHEM_COLORS = ["#7fa6b8", "#c9b37e", "#9a8c62"];
const ENERGY_LABEL = { exo: "放热 · 能量下降", endo: "吸热 · 能量上升", neutral: "能量变化很小" };

function formulaFragment(text) {
  const frag = document.createDocumentFragment();
  String(text == null ? "" : text).split("").forEach((ch) => {
    if (/[0-9]/.test(ch)) {
      const sub = document.createElement("sub");
      sub.textContent = ch;
      frag.appendChild(sub);
    } else {
      frag.appendChild(document.createTextNode(ch));
    }
  });
  return frag;
}

function chemTerm(s, i) {
  const term = el("span", "chem-term");
  if (s.coef > 1) term.appendChild(el("span", "chem-coef", String(s.coef)));
  const f = el("span", "chem-formula");
  f.appendChild(formulaFragment(s.formula));
  term.appendChild(f);
  if (s.name) term.appendChild(el("span", "chem-name", s.name));
  return term;
}

function renderChem(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 反应示意");

  const wrap = el("div", "recipe-chem");
  const eq = el("div", "chem-eq");
  p.reactants.forEach((s, i) => {
    if (i) eq.appendChild(el("span", "chem-plus", "+"));
    eq.appendChild(chemTerm(s, i));
  });
  const arrow = el("span", "chem-arrow", "→");
  if (p.condition) {
    const cond = el("small", "chem-cond", p.condition);
    arrow.appendChild(cond);
  }
  eq.appendChild(arrow);
  p.products.forEach((s, i) => {
    if (i) eq.appendChild(el("span", "chem-plus", "+"));
    eq.appendChild(chemTerm(s, i));
  });
  wrap.appendChild(eq);

  const badges = el("div", "chem-badges");
  badges.appendChild(el("span", "chem-badge", ENERGY_LABEL[p.energy] || ENERGY_LABEL.neutral));
  if (p.phenomenon) badges.appendChild(el("span", "chem-badge", p.phenomenon));
  wrap.appendChild(badges);

  const chart = el("div", "chem-chart");
  const canvas = document.createElement("canvas");
  canvas.className = "chem-canvas";
  chart.appendChild(canvas);
  wrap.appendChild(chart);

  const progRow = el("div", "chem-progress-row");
  const prog = el("div", "chem-progress");
  const fill = el("div", "chem-progress-fill");
  prog.appendChild(fill);
  progRow.appendChild(prog);
  const progVal = el("span", "chem-progress-val", "已反应 0%");
  progRow.appendChild(progVal);
  wrap.appendChild(progRow);

  const tempRow = el("div", "recipe-slider-row");
  tempRow.appendChild(el("span", "recipe-k", "温度"));
  const tempVal = el("output", "recipe-val");
  tempRow.appendChild(tempVal);
  const tempRange = document.createElement("input");
  tempRange.type = "range";
  tempRange.className = "recipe-range chem-temp";
  tempRange.min = "0";
  tempRange.max = "100";
  tempRange.step = "1";
  tempRange.value = String(p.temp);
  wrap.appendChild(tempRow);
  wrap.appendChild(tempRange);

  const controls = el("div", "sim-controls");
  const runBtn = el("button", "exp-btn chem-run", "开始");
  runBtn.type = "button";
  const resetBtn = el("button", "exp-btn chem-reset", "重置");
  resetBtn.type = "button";
  const clock = el("span", "sim-clock", "反应进度 0%");
  controls.appendChild(runBtn);
  controls.appendChild(resetBtn);
  controls.appendChild(clock);
  wrap.appendChild(controls);

  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  let temp = p.temp;
  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let progress = 0;
  let lastSync = 0;
  let lastAnnounce = 0;
  const reactedColor = p.products[0].color || "#d97757";
  const particles = [];
  const N = 42;

  function resetParticles() {
    particles.length = 0;
    for (let i = 0; i < N; i++) {
      const species = i % p.reactants.length;
      particles.push({
        x: 0.08 + Math.random() * 0.84,
        y: 0.08 + Math.random() * 0.84,
        vx: (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.08),
        vy: (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.08),
        color: p.reactants[species].color || CHEM_COLORS[species % CHEM_COLORS.length],
        reacted: false,
        flash: 0
      });
    }
    progress = 0;
  }

  const ctx2d = canvas.getContext("2d");

  function draw() {
    if (!canvas.isConnected || !ctx2d) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, canvas.clientWidth || 480);
    const cssH = 210;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssW, cssH);
    ctx2d.fillStyle = "#141413";
    ctx2d.fillRect(0, 0, cssW, cssH);

    const m = 16;
    const bx = m, by = m, bw = cssW - m * 2, bh = cssH - m * 2 - 10;
    ctx2d.strokeStyle = "rgba(250,249,245,.28)";
    ctx2d.lineWidth = 1.5;
    ctx2d.beginPath();
    ctx2d.moveTo(bx, by);
    ctx2d.lineTo(bx, by + bh);
    ctx2d.lineTo(bx + bw, by + bh);
    ctx2d.lineTo(bx + bw, by);
    ctx2d.stroke();
    ctx2d.strokeStyle = "rgba(250,249,245,.08)";
    ctx2d.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = by + (bh * i) / 4;
      ctx2d.beginPath();
      ctx2d.moveTo(bx, y);
      ctx2d.lineTo(bx + bw, y);
      ctx2d.stroke();
    }

    const innerW = bw - 24;
    const innerH = bh - 20;
    particles.forEach((pt) => {
      const x = bx + 12 + pt.x * innerW;
      const y = by + 10 + pt.y * innerH;
      if (pt.flash > 0) {
        ctx2d.strokeStyle = "rgba(217,119,87," + pt.flash.toFixed(2) + ")";
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.arc(x, y, 9 + (1 - pt.flash) * 8, 0, Math.PI * 2);
        ctx2d.stroke();
      }
      ctx2d.fillStyle = pt.color;
      ctx2d.beginPath();
      ctx2d.arc(x, y, 5, 0, Math.PI * 2);
      ctx2d.fill();
    });

    ctx2d.fillStyle = "rgba(250,249,245,.42)";
    ctx2d.font = '9px "Bahnschrift", sans-serif';
    ctx2d.textAlign = "left";
    ctx2d.fillText("颜色 = " + p.reactants.map((s) => s.name || s.formula).join(" / ") + " → " + (p.products[0].name || p.products[0].formula), bx + 4, cssH - 4);
  }

  function step(dt) {
    const rate = 0.01 + (temp / 100) * 0.2;
    let reacted = 0;
    particles.forEach((pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.x < 0.02) { pt.x = 0.02; pt.vx = Math.abs(pt.vx); }
      if (pt.x > 0.98) { pt.x = 0.98; pt.vx = -Math.abs(pt.vx); }
      if (pt.y < 0.02) { pt.y = 0.02; pt.vy = Math.abs(pt.vy); }
      if (pt.y > 0.98) { pt.y = 0.98; pt.vy = -Math.abs(pt.vy); }
      if (pt.flash > 0) pt.flash = Math.max(0, pt.flash - dt * 1.8);
      if (!pt.reacted && Math.random() < rate * dt) {
        pt.reacted = true;
        pt.color = reactedColor;
        pt.flash = 0.9;
      }
      if (pt.reacted) reacted += 1;
    });
    progress = reacted / particles.length;
  }

  function updateProgress() {
    const pct = Math.round(progress * 100);
    fill.style.width = pct + "%";
    progVal.textContent = "已反应 " + pct + "%";
    clock.textContent = "反应进度 " + pct + "%";
    tempVal.textContent = temp + "℃";
  }

  function announceNow(force) {
    const now = Date.now();
    if (!force && now - lastAnnounce < 2500) return;
    lastAnnounce = now;
    announce(meta, status, p, {
      label: "反应进度",
      summary: Math.round(progress * 100) + "% · 温度 " + temp + "℃ · " + (ENERGY_LABEL[p.energy] || ENERGY_LABEL.neutral),
      explain: p.conclusion
    });
  }

  function syncReadout() {
    const now = Date.now();
    if (now - lastSync < 800) return;
    lastSync = now;
    upsertExperiment(meta.blockKey || ("recipe:" + p.kind), {
      readout: {
        label: "反应进度",
        summary: Math.round(progress * 100) + "% · 温度 " + temp + "℃ · " + (ENERGY_LABEL[p.energy] || ENERGY_LABEL.neutral),
        explain: ""
      }
    }, { persist: false });
  }

  function frame(ts) {
    if (!running || !canvas.isConnected) { rafId = 0; return; }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    step(dt);
    updateProgress();
    syncReadout();
    draw();
    if (progress > 0.03 && !meta._observed) {
      meta._observed = true;
      if (typeof meta._onObserved === "function") meta._onObserved();
    }
    announceNow(false);
    rafId = running ? requestAnimationFrame(frame) : 0;
  }

  function start() {
    if (rafId) cancelAnimationFrame(rafId);
    running = true;
    lastTs = 0;
    runBtn.textContent = "暂停";
    rafId = requestAnimationFrame(frame);
  }

  function stopRun() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    runBtn.textContent = progress > 0 ? "继续" : "开始";
    updateProgress();
    draw();
    announceNow(true);
  }

  runBtn.addEventListener("click", () => (running ? stopRun() : start()));
  resetBtn.addEventListener("click", () => {
    resetParticles();
    updateProgress();
    draw();
    announceNow(true);
    if (!running) runBtn.textContent = "开始";
  });
  tempRange.addEventListener("input", () => {
    temp = Math.round(Number(tempRange.value) || 0);
    updateProgress();
    draw();
    if (!running) announceNow(true);
  });

  box._unlockExperiment = () => {
    if (!("matchMedia" in window) || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) start();
  };

  resetParticles();
  updateProgress();
  draw();
  if (canAnim()) {
    window.gsap.fromTo(wrap, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

function renderSim(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 实时模拟");

  const wrap = el("div", "recipe-sim");
  const chart = el("div", "sim-chart");
  const canvas = document.createElement("canvas");
  canvas.className = "sim-canvas";
  chart.appendChild(canvas);

  const legend = el("div", "sim-legend");
  p.state.forEach((s, i) => {
    const item = el("span", "sim-legend-item");
    const dot = el("span", "sim-dot");
    dot.style.background = SIM_COLORS[i % SIM_COLORS.length];
    item.appendChild(dot);
    item.appendChild(document.createTextNode(s.label));
    legend.appendChild(item);
  });
  chart.appendChild(legend);
  wrap.appendChild(chart);

  const values = el("div", "sim-values");
  wrap.appendChild(values);

  const varsWrap = el("div", "sim-vars");
  wrap.appendChild(varsWrap);

  const controls = el("div", "sim-controls");
  const runBtn = el("button", "exp-btn sim-run", "暂停");
  runBtn.type = "button";
  const resetBtn = el("button", "exp-btn sim-reset", "重置");
  resetBtn.type = "button";
  const clock = el("span", "sim-clock", "t = 0.0 s");
  controls.appendChild(runBtn);
  controls.appendChild(resetBtn);
  controls.appendChild(clock);
  wrap.appendChild(controls);
  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  let engine;
  try {
    engine = createSimEngine(p);
  } catch (e) {
    body.textContent = "这个模拟的公式没法运行：" + ((e && e.message) || "未知错误");
    return;
  }

  const reduced = typeof window !== "undefined" && window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let acc = 0;
  let lastSample = -1e9;
  let lastAnnounce = 0;
  let lastSync = 0;
  const history = [];

  const readouts = (p.readouts && p.readouts.length
    ? p.readouts
    : p.state.map((s) => ({ label: s.label, expr: s.key, unit: "", decimals: 2 }))
  ).map((r) => {
    const parsed = parseSimExpr(r.expr, engine.names);
    return Object.assign({}, r, { ast: parsed.ok ? parsed.ast : null });
  });

  const chips = readouts.map((r) => {
    const chip = el("div", "sim-value");
    chip.appendChild(el("span", "sim-v-key", r.label));
    const numEl = el("span", "sim-v-num");
    chip.appendChild(numEl);
    values.appendChild(chip);
    return { r: r, numEl: numEl };
  });

  const ctx = canvas.getContext("2d");

  function draw() {
    if (!canvas.isConnected || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, canvas.clientWidth || chart.clientWidth || 480);
    const cssH = 180;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = "#141413";
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 36, padR = 10, padT = 12, padB = 20;
    const plotW = Math.max(40, cssW - padL - padR);
    const plotH = Math.max(40, cssH - padT - padB);
    const now = engine.time();
    const win = p.window || 30;
    const x0 = Math.max(0, now - win);
    const x1 = Math.max(win, now);

    const st = engine.state();
    let min = Infinity, max = -Infinity;
    history.forEach((h) => h.v.forEach((v) => {
      if (!Number.isFinite(v)) return;
      if (v < min) min = v;
      if (v > max) max = v;
    }));
    p.state.forEach((s) => {
      const v = st[s.key];
      if (!Number.isFinite(v)) return;
      if (v < min) min = v;
      if (v > max) max = v;
    });
    if (!Number.isFinite(min) || !Number.isFinite(max)) { min = 0; max = 1; }
    if (max - min < 1e-9) {
      const pad = Math.max(1, Math.abs(max) * 0.1);
      min -= pad;
      max += pad;
    }
    const yPad = (max - min) * 0.12;
    min -= yPad;
    max += yPad;

    const xOf = (t) => padL + ((t - x0) / Math.max(1e-9, x1 - x0)) * plotW;
    const yOf = (v) => padT + (1 - (v - min) / Math.max(1e-9, max - min)) * plotH;

    ctx.strokeStyle = "rgba(250,249,245,.09)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(cssW - padR, y);
      ctx.stroke();
    }
    if (min < 0 && max > 0) {
      ctx.strokeStyle = "rgba(250,249,245,.22)";
      ctx.beginPath();
      ctx.moveTo(padL, yOf(0));
      ctx.lineTo(cssW - padR, yOf(0));
      ctx.stroke();
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();
    p.state.forEach((s, si) => {
      ctx.strokeStyle = SIM_COLORS[si % SIM_COLORS.length];
      ctx.lineWidth = 1.8;
      ctx.lineJoin = "round";
      ctx.beginPath();
      let started = false;
      history.forEach((h) => {
        const v = h.v[si];
        if (!Number.isFinite(v)) return;
        const x = xOf(h.t);
        const y = yOf(v);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      });
      if (started) ctx.stroke();
    });
    ctx.restore();

    ctx.fillStyle = "rgba(250,249,245,.55)";
    ctx.font = '10px "Bahnschrift", "DengXian", sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(fmtAxis(max), padL - 6, padT);
    ctx.fillText(fmtAxis(min), padL - 6, padT + plotH);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillText("0 s", padL, cssH - 5);
    ctx.textAlign = "right";
    ctx.fillText(x1.toFixed(0) + " s", cssW - padR, cssH - 5);
  }

  function sample(force) {
    const t = engine.time();
    if (!force && t - lastSample < 0.08) return;
    lastSample = t;
    const st = engine.state();
    history.push({ t: t, v: p.state.map((s) => st[s.key]) });
    const win = p.window || 30;
    while (history.length > 2 && history[0].t < Math.max(0, t - win - 2)) history.shift();
    if (history.length > 4000) history.splice(0, history.length - 4000);
  }

  function updateReadouts() {
    chips.forEach(({ r, numEl }) => {
      const v = r.ast ? engine.evalExpr(r.ast) : engine.state()[r.expr];
      numEl.textContent = fmtSim(v, r.decimals) + (r.unit || "");
    });
    clock.textContent = "t = " + engine.time().toFixed(1) + " s";
  }

  function announceNow(force) {
    const now = Date.now();
    if (!force && now - lastAnnounce < 5000) return;
    lastAnnounce = now;
    const st = engine.state();
    const parts = readouts.map((r) => {
      const v = r.ast ? engine.evalExpr(r.ast) : st[r.expr];
      return r.label + " " + fmtSim(v, r.decimals) + (r.unit || "");
    });
    announce(meta, status, p, {
      label: "实时模拟",
      summary: parts.join(" · ") + "（t = " + engine.time().toFixed(1) + " s）",
      explain: p.conclusion
    });
  }

  // 报告里的「看到」要跟着曲线走；这里只改内存，不每次都写续课快照
  function syncReadout() {
    const now = Date.now();
    if (now - lastSync < 800) return;
    lastSync = now;
    const st = engine.state();
    const parts = readouts.map((r) => {
      const v = r.ast ? engine.evalExpr(r.ast) : st[r.expr];
      return r.label + " " + fmtSim(v, r.decimals) + (r.unit || "");
    });
    upsertExperiment(meta.blockKey || ("recipe:" + p.kind), {
      readout: {
        label: "实时模拟",
        summary: [parts.join(" · ") + "（t = " + engine.time().toFixed(1) + " s）", p.conclusion].filter(Boolean).join("｜"),
        explain: ""
      }
    }, { persist: false });
  }

  function setRunLabel() {
    runBtn.textContent = running ? "暂停" : (engine.time() > 0 ? "继续" : "开始");
  }

  function frame(ts) {
    if (!running || !canvas.isConnected) { rafId = 0; return; }
    if (!lastTs) lastTs = ts;
    const elapsed = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    acc += elapsed;
    let steps = 0;
    while (acc >= p.dt && steps < 240) {
      if (!engine.step()) {
        running = false;
        acc = 0;
        setRunLabel();
        if (status) {
          status.hidden = false;
          status.textContent = "数值发散了：把参数调小，或者点「重置」再试。";
        }
        break;
      }
      acc -= p.dt;
      steps += 1;
    }
    sample(false);
    updateReadouts();
    syncReadout();
    draw();
    if (!meta._observed && engine.time() > 0.5) {
      meta._observed = true;
      if (typeof meta._onObserved === "function") meta._onObserved();
    }
    announceNow(false);
    rafId = running ? requestAnimationFrame(frame) : 0;
  }

  function start() {
    if (rafId) cancelAnimationFrame(rafId);
    running = true;
    lastTs = 0;
    acc = 0;
    setRunLabel();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    setRunLabel();
    updateReadouts();
    draw();
    announceNow(true);
  }

  // 先猜之后才真正开始跑；reduced-motion 下仍等用户点「开始」
  box._unlockExperiment = () => {
    if (!reduced) start();
  };

  runBtn.addEventListener("click", () => (running ? stop() : start()));

  resetBtn.addEventListener("click", () => {
    engine.reset();
    history.length = 0;
    acc = 0;
    lastSample = -1e9;
    sample(true);
    updateReadouts();
    draw();
    announceNow(true);
    if (!running) setRunLabel();
  });

  p.vars.forEach((v) => {
    const row = el("div", "recipe-slider-row");
    row.appendChild(el("span", "recipe-k", v.label));
    const out = el("output", "recipe-val");
    row.appendChild(out);
    const range = document.createElement("input");
    range.type = "range";
    range.className = "recipe-range sim-range";
    range.min = String(v.min);
    range.max = String(v.max);
    range.step = String(v.step);
    range.value = String(v.value);
    const dec = Math.max(0, Math.min(3, Math.ceil(-Math.log10(v.step || 0.1))));
    const set = () => {
      const val = Number(range.value) || 0;
      out.textContent = fmtSim(val, dec) + (v.unit || "");
      engine.setVar(v.key, val);
      if (!running) {
        updateReadouts();
        draw();
        announceNow(true);
      }
    };
    range.addEventListener("input", set);
    set();
    varsWrap.appendChild(row);
    varsWrap.appendChild(range);
  });

  document.addEventListener("visibilitychange", function onVis() {
    if (!canvas.isConnected) {
      document.removeEventListener("visibilitychange", onVis);
      return;
    }
    lastTs = 0;
  });

  history.length = 0;
  sample(true);
  updateReadouts();
  draw();
  setRunLabel();
  announceNow(true);
  if (running) rafId = requestAnimationFrame(frame);

  if (canAnim()) {
    window.gsap.fromTo(wrap, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

function findPrediction(key) {
  const list = state.dyn && Array.isArray(state.dyn.experiments) ? state.dyn.experiments : [];
  const hit = list.find((e) => e && e.key === key);
  return hit && hit.prediction ? String(hit.prediction) : "";
}

/* 统一的三段记录：先猜 → 动手看 → 写解释。结论在第一次观察后才揭晓。 */
function setupRecipeProtocol(box, p, meta) {
  const exp = box.querySelector(".experiment.recipe");
  const body = box.querySelector(".recipe-body");
  const status = box.querySelector(".recipe-readout");
  const conclusion = box.querySelector(".recipe-conclusion");
  if (!exp || !body) return;
  if (conclusion) conclusion.hidden = true;

  const gateHost = el("div", "recipe-gate");
  exp.insertBefore(gateHost, body);

  const explain = el("div", "recipe-explain");
  explain.hidden = true;
  explain.innerHTML =
    '<label class="recipe-explain-label">用一句话解释：为什么会这样？' +
      '<textarea rows="2" placeholder="因为……所以……"></textarea>' +
    "</label>" +
    '<div class="recipe-explain-actions">' +
      '<button class="exp-btn recipe-explain-save" type="button">记进报告</button>' +
      '<span class="recipe-explain-ok" hidden></span>' +
    "</div>";
  exp.appendChild(explain);
  const textarea = explain.querySelector("textarea");
  const ok = explain.querySelector(".recipe-explain-ok");
  explain.querySelector(".recipe-explain-save").addEventListener("click", () => {
    const text = textarea.value.trim();
    if (text.length < 6) {
      ok.hidden = false;
      ok.textContent = "再写完整一点（至少 6 个字）";
      textarea.focus();
      return;
    }
    upsertExperiment(meta.blockKey || ("recipe:" + p.kind), { explain: text });
    ok.hidden = false;
    ok.textContent = "已记下，收口报告会带上这条。";
  });

  const key = meta.blockKey || ("recipe:" + p.kind);
  const existing = findPrediction(key);
  body.classList.add("is-locked");
  body.setAttribute("inert", "");
  mountPredictGate(gateHost, p.predict || defaultPredict(p.kind, p), {
    value: existing,
    onCommit(value) {
      body.classList.remove("is-locked");
      body.removeAttribute("inert");
      explain.hidden = false;
      upsertExperiment(key, { prediction: value });
      if (status) {
        status.hidden = false;
        status.textContent = "猜测已记下：" + value + "。动手看看实际结果。";
      }
      if (typeof box._unlockExperiment === "function") box._unlockExperiment();
    }
  });

  if (!meta._onObserved) {
    meta._onObserved = () => {
      if (conclusion) conclusion.hidden = false;
    };
  }
}

function renderDiagram(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 图示");
  const NS = "http://www.w3.org/2000/svg";
  const [vw, vh] = p.viewBox;
  const wrap = el("div", "recipe-diagram");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "diagram-svg");
  svg.setAttribute("viewBox", "0 0 " + vw + " " + vh);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", p.title || "图示");

  function add(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach((k) => node.setAttribute(k, attrs[k]));
    svg.appendChild(node);
    return node;
  }

  function label(x, y, text, anchor, size) {
    if (!text) return;
    const t = add("text", {
      x: x,
      y: y,
      fill: "rgba(250,249,245,.9)",
      "font-family": "Bahnschrift, DengXian, Microsoft YaHei, sans-serif",
      "font-size": size || 3.4,
      "text-anchor": anchor || "middle"
    });
    t.textContent = text;
  }

  add("rect", { x: 0, y: 0, width: vw, height: vh, fill: "#141413" });
  p.shapes.forEach((s) => {
    const stroke = s.stroke || "#d97757";
    const fill = s.fill || "rgba(250,249,245,.08)";
    if (s.type === "circle") {
      add("circle", { cx: s.cx, cy: s.cy, r: s.r, fill: fill, stroke: stroke, "stroke-width": 0.7 });
      label(s.cx, s.cy + 1.2, s.label, "middle", Math.min(3.4, s.r * 0.8));
    } else if (s.type === "rect") {
      add("rect", { x: s.x, y: s.y, width: s.w, height: s.h, fill: fill, stroke: stroke, "stroke-width": 0.7 });
      label(s.x + 2.5, s.y + 4, s.label, "start", 3.2);
    } else if (s.type === "line") {
      add("line", { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: stroke, "stroke-width": 0.8 });
      label((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2 - 1.2, s.label, "middle", 3.2);
    } else if (s.type === "arrow") {
      add("line", { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: stroke, "stroke-width": 0.8 });
      const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const size = 2.4;
      const p1 = [s.x2, s.y2];
      const p2 = [s.x2 - size * Math.cos(ang - 0.42), s.y2 - size * Math.sin(ang - 0.42)];
      const p3 = [s.x2 - size * Math.cos(ang + 0.42), s.y2 - size * Math.sin(ang + 0.42)];
      add("polygon", {
        points: [p1, p2, p3].map((pt) => pt[0].toFixed(2) + "," + pt[1].toFixed(2)).join(" "),
        fill: stroke
      });
      label((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2 - 1.5, s.label, "middle", 3.2);
    } else if (s.type === "text") {
      label(s.x, s.y, s.label, "middle", 3.6);
    }
  });

  wrap.appendChild(svg);
  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  box._unlockExperiment = () => {
    announce(meta, status, p, {
      label: "图示",
      summary: p.shapes.length + " 个结构 · " + p.title,
      explain: p.conclusion
    });
  };

  if (canAnim()) {
    window.gsap.fromTo(wrap, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

function renderTrace(p, box, meta) {
  const { body, status } = shell(box, p, "配方 · 算法追踪");
  const wrap = el("div", "recipe-trace");
  if (p.input) wrap.appendChild(el("p", "trace-input", "输入：" + p.input));

  const codeEl = el("div", "trace-code");
  const lineEls = p.code.map((text, i) => {
    const row = el("div", "trace-line");
    row.appendChild(el("span", "trace-no", String(i + 1)));
    row.appendChild(el("span", "trace-text", text));
    codeEl.appendChild(row);
    return row;
  });
  wrap.appendChild(codeEl);

  const stateEl = el("div", "trace-state");
  wrap.appendChild(stateEl);
  const noteEl = el("p", "trace-note");
  wrap.appendChild(noteEl);

  const controls = el("div", "sim-controls");
  const prev = el("button", "exp-btn trace-prev", "上一步");
  prev.type = "button";
  const next = el("button", "exp-btn trace-next", "下一步");
  next.type = "button";
  const play = el("button", "exp-btn trace-play", "播放");
  play.type = "button";
  const counter = el("span", "sim-clock", "第 1 / " + p.steps.length + " 步");
  controls.appendChild(prev);
  controls.appendChild(next);
  controls.appendChild(play);
  controls.appendChild(counter);
  wrap.appendChild(controls);
  if (p.conclusion) wrap.appendChild(el("p", "recipe-conclusion", p.conclusion));
  body.appendChild(wrap);

  let idx = 0;
  let playing = false;
  let timer = 0;

  function stateText(step) {
    const keys = Object.keys(step.state);
    return keys.length ? keys.map((k) => k + " = " + step.state[k]).join(" · ") : "（这一步没有变量变化）";
  }

  function show(i, opts) {
    idx = Math.max(0, Math.min(p.steps.length - 1, i));
    const step = p.steps[idx];
    lineEls.forEach((row, j) => row.classList.toggle("is-on", j + 1 === step.line));
    stateEl.textContent = stateText(step);
    noteEl.textContent = step.note || "";
    noteEl.hidden = !step.note;
    counter.textContent = "第 " + (idx + 1) + " / " + p.steps.length + " 步";
    prev.disabled = idx <= 0;
    next.disabled = idx >= p.steps.length - 1;
    if (opts && opts.announce) {
      announce(meta, status, p, {
        label: "第 " + (idx + 1) + " 步 · 第 " + step.line + " 行",
        summary: stateText(step) + (step.note ? "｜" + step.note : ""),
        explain: p.conclusion
      });
    }
  }

  function stopPlay() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = 0;
    }
    play.textContent = "播放";
  }

  function startPlay() {
    if (playing) return;
    if (idx >= p.steps.length - 1) idx = 0;
    playing = true;
    play.textContent = "暂停";
    timer = setInterval(() => {
      if (!codeEl.isConnected) { stopPlay(); return; }
      if (idx >= p.steps.length - 1) { stopPlay(); return; }
      show(idx + 1, { announce: true });
    }, 900);
  }

  prev.addEventListener("click", () => { stopPlay(); show(idx - 1, { announce: true }); });
  next.addEventListener("click", () => { stopPlay(); show(idx + 1, { announce: true }); });
  play.addEventListener("click", () => (playing ? stopPlay() : startPlay()));

  box._unlockExperiment = () => show(0, { announce: true });
  show(0);

  if (canAnim()) {
    window.gsap.fromTo(wrap, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }
}

const RENDERERS = {
  "slider-bars": renderSliderBars,
  "ab-toggle": renderAB,
  timeline: renderTimeline,
  classify: renderClassify,
  sim: renderSim,
  music: renderMusic,
  chem: renderChem,
  diagram: renderDiagram,
  trace: renderTrace
};

export function renderRecipe(spec, box, meta) {
  const p = spec && spec.params;
  const renderer = p && RENDERERS[p.kind];
  if (!renderer) return false;
  bumpStat("recipes");
  meta = meta || {};
  renderer(p, box, meta);
  setupRecipeProtocol(box, p, meta);
  return true;
}
