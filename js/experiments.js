/* 受控实验与模型生成实验渲染 */
import { $, LIMITS, el, state, upsertExperiment } from './shared.js';
import { loadLab, saveLabExperiment } from './lab.js';
import { wrapGeneratedHtml, formLabelFor } from './sanitize.js';
import { renderRecipe } from './recipes.js';
import { mountPredictGate, defaultPredict } from './exp-gate.js';
import { bumpStat } from './exp-stats.js';

export function renderBlockExtra(block) {
  const box = $("#block-figure");
  if (!box) return;
  box.classList.remove("is-experiment");
  box.hidden = false;
  const meta = { blockKey: block._key, blockTitle: block.title, block: block };
  if (block.interactive && renderInteractive(block.interactive, box, meta)) return;
  if (block.figure) { box.innerHTML = block.figure; return; }
  box.innerHTML = "";
  box.hidden = true;
}

export function renderInteractive(spec, box, meta) {
  if (!spec) return false;
  if (spec.type === "binary-line") return renderBinaryLine(spec, box);
  if (spec.type === "gacha-sim") return renderGachaSim(spec, box);
  if (spec.type === "prism") return renderPrism(spec, box);
  if (spec.type === "pendulum") return renderPendulum(spec, box);
  if (spec.type === "recipe") return renderRecipe(spec, box, meta);
  if (spec.type === "generated") return renderGeneratedExperiment(spec, box, meta);
  return false;
}

export function renderBinaryLine(spec, box) {
  const n = Math.max(4, Math.min(32, Math.round(Number(spec.params && spec.params.n) || 16)));
  const boundary = Math.max(1, Math.min(n - 1, Math.round(Number(spec.params && spec.params.boundary) || Math.floor(n * 0.625))));
  box.classList.add("is-experiment");
  box.innerHTML =
    '<div class="experiment" data-type="binary-line">' +
      '<div class="exp-head"><span class="exp-label">实验</span><span class="exp-note">先猜，再动手；读数会记进报告</span></div>' +
      '<div class="exp-predict">' +
        '<label for="exp-guess">n = ' + n + '，最少要 check 几次？</label>' +
        '<input id="exp-guess" type="number" min="1" max="10" inputmode="numeric" placeholder="?">' +
        '<button class="exp-start" type="button">记下并开始</button>' +
        '<span class="exp-hint">边界未知；每一步你来决定砍哪半。</span>' +
      '</div>' +
      '<div class="exp-stage" hidden>' +
        '<div class="exp-readout" aria-live="polite"><span class="exp-interval"></span><span class="exp-steps"></span><span class="exp-mistakes"></span></div>' +
        '<div class="exp-line" aria-hidden="true"></div>' +
        '<div class="exp-actions">' +
          '<button class="exp-btn primary exp-check" type="button"></button>' +
          '<button class="exp-btn exp-left" type="button" hidden>答案在左半（r = mid）</button>' +
          '<button class="exp-btn exp-right" type="button" hidden>答案在右半（l = mid）</button>' +
        '</div>' +
        '<p class="exp-feedback" hidden aria-live="polite"></p>' +
      '</div>' +
      '<div class="exp-finish" hidden>' +
        '<div class="exp-compare"></div>' +
        '<label class="exp-explain">用一句话解释：为什么砍掉的那一半不可能含答案？' +
          '<textarea rows="2" placeholder="比如：mid 可行，说明边界只会出现在它右边……"></textarea>' +
        '</label>' +
        '<button class="exp-btn primary exp-record" type="button">记进报告</button>' +
        '<span class="exp-recorded" hidden></span>' +
        '<button class="exp-btn exp-reset" type="button">再试一次</button>' +
      '</div>' +
    '</div>';

  const q = (sel) => box.querySelector(sel);
  const guessInput = q(".exp-predict input");
  const startBtn = q(".exp-start");
  const hint = q(".exp-hint");
  const predictRow = q(".exp-predict");
  const stage = q(".exp-stage");
  const readInterval = q(".exp-interval");
  const readSteps = q(".exp-steps");
  const readMistakes = q(".exp-mistakes");
  const lineBox = q(".exp-line");
  const checkBtn = q(".exp-check");
  const leftBtn = q(".exp-left");
  const rightBtn = q(".exp-right");
  const feedback = q(".exp-feedback");
  const finish = q(".exp-finish");
  const compare = q(".exp-compare");
  const textarea = q(".exp-explain textarea");
  const recordBtn = q(".exp-record");
  const recorded = q(".exp-recorded");
  const resetBtn = q(".exp-reset");

  let l = 0, r = n, steps = 0, mistakes = 0, guess = 0, mid = 0, outcome = null;

  function lineSvg(reveal) {
    const pad = 24, W = 420, H = 100, y = 56;
    const step = (W - pad * 2) / n;
    const x = (v) => pad + v * step;
    const m = Math.floor((l + r) / 2);
    const parts = ['<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" font-family="Bahnschrift, DengXian, Microsoft YaHei, sans-serif" aria-label="区间 ' + l + ' 到 ' + r + '">'];
    parts.push('<rect x="' + x(0) + '" y="' + (y - 16) + '" width="' + Math.max(0, x(l) - x(0)) + '" height="32" fill="rgba(20,20,19,.05)" class="dim dim-left"/>');
    parts.push('<rect x="' + x(r) + '" y="' + (y - 16) + '" width="' + Math.max(0, x(n) - x(r)) + '" height="32" fill="rgba(20,20,19,.05)" class="dim dim-right"/>');
    parts.push('<rect x="' + x(l) + '" y="' + (y - 16) + '" width="' + (x(r) - x(l)) + '" height="32" fill="rgba(217,119,87,.12)" class="band"/>');
    parts.push('<line x1="' + x(0) + '" y1="' + y + '" x2="' + x(n) + '" y2="' + y + '" stroke="#141413" stroke-width="1.5" class="axis"/>');
    for (let i = 0; i <= n; i++) {
      parts.push('<line x1="' + x(i) + '" y1="' + (y - 5) + '" x2="' + x(i) + '" y2="' + (y + 5) + '" stroke="#141413" stroke-width="1"/>');
    }
    [0, Math.round(n / 2), n].forEach((v) => {
      parts.push('<text x="' + x(v) + '" y="' + (y + 24) + '" text-anchor="middle" font-size="14" fill="#6b675c">' + v + '</text>');
    });
    if (reveal) {
      const bx = (x(l) + x(r)) / 2;
      parts.push('<line x1="' + bx + '" y1="' + (y - 26) + '" x2="' + bx + '" y2="' + (y + 26) + '" stroke="#a94f32" stroke-width="2.5" stroke-dasharray="5 4" class="boundary"/>');
      parts.push('<text x="' + bx + '" y="' + (y - 32) + '" text-anchor="middle" font-size="14" fill="#a94f32">边界 ' + l + '/' + r + '</text>');
    } else {
      parts.push('<text x="' + x(l) + '" y="' + (y - 22) + '" text-anchor="middle" font-size="14" fill="#141413">l=' + l + '</text>');
      parts.push('<text x="' + x(r) + '" y="' + (y - 22) + '" text-anchor="middle" font-size="14" fill="#141413">r=' + r + '</text>');
      if (l + 1 < r) {
        parts.push('<line x1="' + x(m) + '" y1="' + (y - 20) + '" x2="' + x(m) + '" y2="' + (y + 20) + '" stroke="#d97757" stroke-width="2.5" class="mid"/>');
        parts.push('<text x="' + x(m) + '" y="' + (y + 42) + '" text-anchor="middle" font-size="13" fill="#a94f32">mid=' + m + '</text>');
      }
    }
    parts.push("</svg>");
    return parts.join("");
  }

  function draw(reveal) {
    lineBox.innerHTML = lineSvg(!!reveal);
  }

  function canAnim() {
    return !!window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function flashReadout() {
    [readInterval, readSteps, readMistakes].forEach((el) => {
      if (!el) return;
      el.classList.remove("exp-flash");
      void el.offsetWidth;
      el.classList.add("exp-flash");
    });
  }

  function animateCut(prev, side) {
    if (!canAnim() || !prev) return;
    const svg = lineBox.querySelector("svg");
    if (!svg) return;
    const g = window.gsap;
    const pad = 24, W = 420;
    const step = (W - pad * 2) / n;
    const x = (v) => pad + v * step;
    const band = svg.querySelector(".band");
    if (band) {
      g.fromTo(band,
        { attr: { x: x(prev.l), width: x(prev.r) - x(prev.l) } },
        { attr: { x: x(l), width: x(r) - x(l) }, duration: 0.42, ease: "power3.out" });
    }
    const midEl = svg.querySelector(".mid");
    if (midEl) {
      const om = x(prev.mid), nm = x(mid);
      g.fromTo(midEl, { attr: { x1: om, x2: om } }, { attr: { x1: nm, x2: nm }, duration: 0.42, ease: "power3.out" });
    }
    const cutEl = svg.querySelector(side === "right" ? ".dim-left" : ".dim-right");
    if (cutEl) {
      if (side === "right") {
        g.fromTo(cutEl, { attr: { x: x(l), width: 0 } }, { attr: { x: x(0), width: x(l) - x(0) }, duration: 0.42, ease: "power3.out" });
      } else {
        g.fromTo(cutEl, { attr: { x: x(r), width: 0 } }, { attr: { x: x(r), width: x(n) - x(r) }, duration: 0.42, ease: "power3.out" });
      }
    }
    flashReadout();
  }

  function animateIntro() {
    if (!canAnim()) return;
    const svg = lineBox.querySelector("svg");
    if (!svg) return;
    const g = window.gsap;
    const axis = svg.querySelector(".axis");
    if (axis && axis.getTotalLength) {
      const len = axis.getTotalLength();
      g.fromTo(axis,
        { attr: { "stroke-dasharray": len, "stroke-dashoffset": len } },
        { attr: { "stroke-dashoffset": 0 }, duration: 0.6, ease: "power2.out" });
    }
    const band = svg.querySelector(".band");
    if (band) g.fromTo(band, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.15 });
    const midEl = svg.querySelector(".mid");
    if (midEl) {
      g.fromTo(midEl, { opacity: 0, scaleY: 0.2 },
        { opacity: 1, scaleY: 1, transformOrigin: "50% 50%", duration: 0.35, delay: 0.45 });
    }
  }

  function render(animOpts) {
    const prev = animOpts && animOpts.prev;
    mid = Math.floor((l + r) / 2);
    readInterval.textContent = "区间 [" + l + ", " + r + "]";
    readSteps.textContent = "步数 " + steps;
    readMistakes.textContent = "错刀 " + mistakes;
    checkBtn.textContent = "check(" + mid + ")";
    checkBtn.hidden = false;
    leftBtn.hidden = true;
    rightBtn.hidden = true;
    feedback.hidden = true;
    feedback.classList.remove("ok");
    draw(false);
    if (prev) animateCut(prev, animOpts.side);
    if (animOpts && animOpts.intro) animateIntro();
  }

  function start() {
    const g = Math.round(Number(guessInput.value));
    if (!Number.isFinite(g) || g < 1 || g > 10) {
      hint.textContent = "先填一个 1–10 的整数，作为你的预测。";
      hint.style.color = "var(--accent-deep)";
      guessInput.focus();
      return;
    }
    guess = g;
    l = 0; r = n; steps = 0; mistakes = 0; outcome = null;
    predictRow.hidden = true;
    stage.hidden = false;
    finish.hidden = true;
    render({ intro: true });
  }

  function check() {
    outcome = mid <= boundary ? "feasible" : "infeasible";
    checkBtn.hidden = true;
    leftBtn.hidden = false;
    rightBtn.hidden = false;
    feedback.hidden = false;
    feedback.classList.add("ok");
    feedback.textContent = "mid = " + mid + (outcome === "feasible" ? " 可行。" : " 不可行。") + " 现在你来决定：答案在哪一半？";
    if (canAnim()) {
      const g = window.gsap;
      const midEl = lineBox.querySelector(".mid");
      if (midEl) g.fromTo(midEl, { opacity: 0.25 }, { opacity: 1, duration: 0.28, yoyo: true, repeat: 1 });
      g.fromTo(feedback, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: 0.25 });
      [leftBtn, rightBtn].forEach((b) => g.fromTo(b, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: 0.22 }));
    }
  }

  function choose(side) {
    if (!outcome) return;
    const correct = outcome === "feasible" ? "right" : "left";
    if (side !== correct) {
      mistakes += 1;
      readMistakes.textContent = "错刀 " + mistakes;
      feedback.hidden = false;
      feedback.classList.remove("ok");
      feedback.textContent = "砍错了：" + (outcome === "feasible"
        ? "mid 可行，边界在它右边；砍掉右半，答案就一起没了。"
        : "mid 不可行，边界在它左边；砍掉左半，答案就一起没了。") + " 记住不变量：l 可行、r 不可行。";
      flashReadout();
      if (canAnim()) {
        window.gsap.fromTo(feedback, { x: -4 }, { x: 0, duration: 0.32, ease: "elastic.out(1, 0.4)" });
      }
      return;
    }
    const prev = { l: l, r: r, mid: mid };
    steps += 1;
    if (side === "right") l = mid; else r = mid;
    outcome = null;
    if (l + 1 >= r) finishRound(prev, side); else render({ prev: prev, side: side });
  }

  function finishRound(prev, side) {
    state.experiment = { label: "二分数轴", guess: guess, steps: steps, mistakes: mistakes, summary: "预测 " + guess + " 步 / 实际 " + steps + " 步 / 错刀 " + mistakes, explain: "" };
    checkBtn.hidden = true;
    leftBtn.hidden = true;
    rightBtn.hidden = true;
    feedback.hidden = true;
    finish.hidden = false;
    const verdictText = guess === steps && mistakes === 0
      ? "猜中了，而且一刀没砍错。"
      : mistakes === 0
        ? "路径没歪；步数的直觉可以再练。"
        : "砍错过 " + mistakes + " 刀——回头看不变量：l 可行、r 不可行。";
    compare.textContent = "预测 " + guess + " 步 · 实际 " + steps + " 步 · 错刀 " + mistakes + " 次　" + verdictText;
    readSteps.textContent = "步数 " + steps;
    readMistakes.textContent = "错刀 " + mistakes;
    readInterval.textContent = "区间 [" + l + ", " + r + "]";
    draw(true);
    if (prev) animateCut(prev, side);
    if (canAnim()) {
      const g = window.gsap;
      const svg = lineBox.querySelector("svg");
      const b = svg && svg.querySelector(".boundary");
      if (b) {
        g.fromTo(b, { opacity: 0, scaleY: 0 },
          { opacity: 1, scaleY: 1, transformOrigin: "50% 0%", duration: 0.45, ease: "power3.out" });
      }
      g.fromTo(finish, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3 });
      flashReadout();
    }
  }

  startBtn.addEventListener("click", start);
  guessInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); start(); }
  });
  checkBtn.addEventListener("click", check);
  leftBtn.addEventListener("click", () => choose("left"));
  rightBtn.addEventListener("click", () => choose("right"));
  recordBtn.addEventListener("click", () => {
    const text = textarea.value.trim();
    if (text.length < 6) {
      recorded.hidden = false;
      recorded.textContent = "再写完整一点（至少 6 个字）";
      textarea.focus();
      return;
    }
    if (state.experiment) state.experiment.explain = text;
    recorded.hidden = false;
    recorded.textContent = "已记下，收口报告会带上这条读数。";
  });
  resetBtn.addEventListener("click", () => renderInteractive(spec, box));
  return true;
}

export function renderGachaSim(spec, box) {
  const p = spec.params || {};
  const hard = Math.max(30, Math.min(200, Math.round(Number(p.hard) || 90)));
  const base = Math.max(0.0001, Math.min(0.2, Number(p.p) || 0.006));
  const softFrom = Math.max(10, Math.min(hard - 1, Math.round(Number(p.softFrom) || Math.max(10, hard - 16))));
  const softStep = Math.max(0.001, Math.min(0.2, Number(p.softStep) || 0.06));
  const trials = Math.max(200, Math.min(10000, Math.round(Number(p.trials) || 2000)));
  const pct = (v) => (v * 100).toFixed(v * 100 >= 10 ? 1 : 2) + "%";
  const fmt = (v) => (Math.round(v * 10) / 10).toFixed(1);

  box.classList.add("is-experiment");
  box.innerHTML = `
    <div class="experiment" data-type="gacha-sim">
      <div class="exp-head"><span class="exp-label">实验</span><span class="exp-note">先猜，再跑；读数会记进报告</span></div>
      <div class="exp-predict">
        <label for="gacha-guess">硬保底 ${hard} 抽、单抽 ${pct(base)}，平均多少抽出货？</label>
        <input id="gacha-guess" type="number" min="1" max="200" inputmode="numeric" placeholder="?">
        <button class="exp-start" type="button">记下并跑 ${trials} 人</button>
        <span class="exp-hint">「平均」不是「保底」；先凭感觉猜一个。</span>
      </div>
      <div class="exp-stage" hidden>
        <div class="exp-readout" aria-live="polite"><span class="gacha-mode"></span><span class="gacha-mean"></span><span class="gacha-median"></span><span class="gacha-p90"></span></div>
        <div class="gacha-tabs">
          <button class="exp-btn primary gacha-tab" data-mode="hard" type="button">硬保底</button>
          <button class="exp-btn gacha-tab" data-mode="soft" type="button">软保底（${softFrom} 抽起爬升）</button>
        </div>
        <div class="exp-line gacha-chart" aria-hidden="true"></div>
        <p class="gacha-caption"></p>
        <p class="gacha-prob"></p>
        <div class="exp-actions"><button class="exp-btn gacha-rerun" type="button">再跑 ${trials} 人</button></div>
      </div>
      <div class="exp-finish" hidden>
        <div class="exp-compare"></div>
        <label class="exp-explain">用一句话解释：为什么「已经抽了 ${Math.max(1, hard - 10)} 抽」不会让第 ${Math.max(1, hard - 9)} 抽更容易？
          <textarea rows="2" placeholder="比如：硬保底之前，每一抽都是同一枚硬币……"></textarea>
        </label>
        <button class="exp-btn primary exp-record" type="button">记进报告</button>
        <span class="exp-recorded" hidden></span>
        <button class="exp-btn exp-reset" type="button">再试一次</button>
      </div>
    </div>`;

  const q = (sel) => box.querySelector(sel);
  const guessInput = q(".exp-predict input");
  const startBtn = q(".exp-start");
  const hint = q(".exp-hint");
  const predictRow = q(".exp-predict");
  const stage = q(".exp-stage");
  const modeEl = q(".gacha-mode");
  const meanEl = q(".gacha-mean");
  const medianEl = q(".gacha-median");
  const p90El = q(".gacha-p90");
  const tabs = [...box.querySelectorAll(".gacha-tab")];
  const chartBox = q(".gacha-chart");
  const caption = q(".gacha-caption");
  const probLine = q(".gacha-prob");
  const rerunBtn = q(".gacha-rerun");
  const finish = q(".exp-finish");
  const compare = q(".exp-compare");
  const textarea = q(".exp-explain textarea");
  const recordBtn = q(".exp-record");
  const recorded = q(".exp-recorded");
  const resetBtn = q(".exp-reset");

  let guess = 0;
  let mode = "hard";
  const results = { hard: null, soft: null };

  function canAnim() {
    return !!window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function simulate(m) {
    const bins = new Array(hard + 1).fill(0);
    let sum = 0, atPity = 0;
    const draws = [];
    for (let t = 0; t < trials; t++) {
      let d = hard;
      for (let i = 1; i <= hard; i++) {
        if (i === hard) { d = hard; break; }
        let pi = base;
        if (m === "soft" && i >= softFrom) pi = Math.min(1, base + softStep * (i - softFrom + 1));
        if (Math.random() < pi) { d = i; break; }
      }
      draws.push(d);
      sum += d;
      bins[d] += 1;
      if (d === hard) atPity += 1;
    }
    draws.sort((a, b) => a - b);
    return {
      mode: m,
      trials: trials,
      mean: sum / trials,
      median: draws[Math.floor(trials * 0.5)],
      p90: draws[Math.min(trials - 1, Math.floor(trials * 0.9))],
      atPity: atPity / trials,
      bins: bins
    };
  }

  function chartSvg(res) {
    const W = 420, H = 150, pad = 24, y0 = 118;
    const max = Math.max.apply(null, res.bins.slice(1));
    const bw = (W - pad * 2) / hard;
    const parts = ['<svg viewBox="0 0 420 150" role="img" font-family="Bahnschrift, DengXian, Microsoft YaHei, sans-serif" aria-label="出货抽数分布">'];
    parts.push('<line x1="' + pad + '" y1="' + y0 + '" x2="' + (W - pad) + '" y2="' + y0 + '" stroke="#141413" stroke-width="1.5"/>');
    for (let i = 1; i <= hard; i++) {
      const h = max ? (res.bins[i] / max) * (y0 - 22) : 0;
      if (h <= 0) continue;
      const x = pad + (i - 1) * bw;
      const accent = i === hard ? "#d97757" : (res.mode === "soft" && i >= softFrom ? "rgba(217,119,87,.5)" : "#141413");
      parts.push('<rect class="gacha-bar" x="' + (x + 0.6) + '" y="' + (y0 - h) + '" width="' + Math.max(1, bw - 1.2) + '" height="' + h + '" fill="' + accent + '"/>');
    }
    [1, Math.round(hard / 2), hard].forEach((v) => {
      const x = pad + (v - 1) * bw + bw / 2;
      parts.push('<text x="' + x + '" y="' + (y0 + 20) + '" text-anchor="middle" font-size="12" fill="#6b675c">' + v + '</text>');
    });
    parts.push('<text x="' + (W - pad) + '" y="' + (y0 - 104) + '" text-anchor="end" font-size="12" fill="#a94f32">第 ' + hard + ' 抽 · 保底</text>');
    parts.push("</svg>");
    return parts.join("");
  }

  function updateCompare() {
    const h = results.hard, s = results.soft;
    if (!h) return;
    let text = "你猜 " + guess + " 抽 · 硬保底实测均值 " + fmt(h.mean) + "（中位 " + h.median + "）";
    if (s) text += " · 软保底均值 " + fmt(s.mean) + "（中位 " + s.median + "）";
    compare.textContent = text;
    if (state.experiment) {
      state.experiment.summary = "预测 " + guess + " / 硬保底均值 " + fmt(h.mean) + "（中位 " + h.median + "）" +
        (s ? " / 软保底均值 " + fmt(s.mean) : "");
    }
  }

  function renderResult(animateBars) {
    const res = results[mode];
    if (!res) return;
    modeEl.textContent = (mode === "hard" ? "硬保底" : "软保底") + " · " + trials + " 人";
    meanEl.textContent = "均值 " + fmt(res.mean);
    medianEl.textContent = "中位 " + res.median;
    p90El.textContent = "90% 分位 " + res.p90;
    chartBox.innerHTML = chartSvg(res);
    caption.textContent = "每根柱 = 在第 k 抽出货的人数；" + Math.round(res.atPity * 100) + "% 的人吃满第 " + hard + " 抽保底。";
    const probeDraw = Math.max(1, hard - 9);
    const pProbe = mode === "hard" ? base : Math.min(1, base + softStep * (probeDraw - softFrom + 1));
    probLine.textContent = mode === "hard"
      ? "第 " + probeDraw + " 抽的单抽概率 " + pct(base) + "——和第一抽相同。"
      : "第 " + probeDraw + " 抽的单抽概率 " + pct(pProbe) + "——软保底在往上爬。";
    tabs.forEach((b) => b.classList.toggle("primary", b.dataset.mode === mode));
    updateCompare();
    if (animateBars && canAnim()) {
      const g = window.gsap;
      const bars = [...chartBox.querySelectorAll(".gacha-bar")];
      const finals = bars.map((el) => ({ y: Number(el.getAttribute("y")), h: Number(el.getAttribute("height")) }));
      g.fromTo(bars, { attr: { y: 118, height: 0 } },
        { attr: { y: (i) => finals[i].y, height: (i) => finals[i].h }, duration: 0.5, ease: "power3.out", stagger: 0.002 });
      [meanEl, medianEl, p90El].forEach((el) => {
        el.classList.remove("exp-flash");
        void el.offsetWidth;
        el.classList.add("exp-flash");
      });
    }
  }

  function start() {
    const g = Math.round(Number(guessInput.value));
    if (!Number.isFinite(g) || g < 1 || g > 200) {
      hint.textContent = "先填一个 1–200 的整数，作为你的预测。";
      hint.style.color = "var(--accent-deep)";
      guessInput.focus();
      return;
    }
    guess = g;
    mode = "hard";
    results.hard = simulate("hard");
    results.soft = null;
    state.experiment = { label: "抽卡保底", summary: "", explain: "" };
    predictRow.hidden = true;
    stage.hidden = false;
    finish.hidden = false;
    renderResult(true);
    if (canAnim()) window.gsap.fromTo(stage, { opacity: 0 }, { opacity: 1, duration: 0.25 });
  }

  startBtn.addEventListener("click", start);
  guessInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); start(); }
  });
  tabs.forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.mode;
    if (!results[mode]) results[mode] = simulate(mode);
    renderResult(true);
  }));
  rerunBtn.addEventListener("click", () => {
    results[mode] = simulate(mode);
    renderResult(true);
  });
  recordBtn.addEventListener("click", () => {
    const text = textarea.value.trim();
    if (text.length < 6) {
      recorded.hidden = false;
      recorded.textContent = "再写完整一点（至少 6 个字）";
      textarea.focus();
      return;
    }
    if (state.experiment) state.experiment.explain = text;
    recorded.hidden = false;
    recorded.textContent = "已记下，收口报告会带上这条读数。";
  });
  resetBtn.addEventListener("click", () => renderGachaSim(spec, box));
  return true;
}

export function renderPrism(spec, box) {
  const p = spec.params || {};
  const MEDIA = {
    glass: { name: "玻璃", A: 1.5046, B: 0.0042 },
    water: { name: "水", A: 1.324, B: 0.0032 }
  };
  const COLORS = [
    { nm: 660, hex: "#e2603f", label: "红" },
    { nm: 610, hex: "#e08a34", label: "橙" },
    { nm: 580, hex: "#d9b52f", label: "黄" },
    { nm: 545, hex: "#68a95c", label: "绿" },
    { nm: 490, hex: "#4794c6", label: "青" },
    { nm: 455, hex: "#4b63b8", label: "蓝" },
    { nm: 420, hex: "#8a5ab5", label: "紫" }
  ];
  const EXAG = 7;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const DEG = 180 / Math.PI;

  let medium = p.medium === "water" ? "water" : "glass";
  let angle = clamp(Math.round((Number(p.angle) || 49) * 10) / 10, 42, 62);

  // 三棱镜几何（SVG 坐标，y 向下）：顶角约 60°，左脸进光、右脸出光
  const compact = window.matchMedia("(max-width: 720px)").matches;
  const T = compact ? { x: 210, y: 96 } : { x: 330, y: 96 };
  const BL = compact ? { x: 138, y: 220 } : { x: 258, y: 220 };
  const BR = compact ? { x: 282, y: 220 } : { x: 402, y: 220 };
  const HIT = { x: T.x + 0.5 * (BL.x - T.x), y: T.y + 0.5 * (BL.y - T.y) };
  const SCREEN = { x: compact ? 432 : 632, y0: 118, y1: 366 };
  const VIEW_W = compact ? 500 : 720;
  const NL = { x: -0.8647, y: -0.5021 };   // 左脸外法线
  const NR_IN = { x: -0.8647, y: 0.5021 }; // 右脸内法线（反向）
  const FACE_ANGLE = Math.atan2(0.5021, 0.8647);

  const cross = (a, b) => a.x * b.y - a.y * b.x;

  function refract(v, n, eta) {
    const cosi = -(v.x * n.x + v.y * n.y);
    const k = 1 - eta * eta * (1 - cosi * cosi);
    if (k < 0) return null;
    const c = eta * cosi - Math.sqrt(k);
    return { x: eta * v.x + c * n.x, y: eta * v.y + c * n.y };
  }

  function raySeg(o, d, a, b) {
    const e = { x: b.x - a.x, y: b.y - a.y };
    const den = cross(d, e);
    if (Math.abs(den) < 1e-9) return null;
    const r = { x: a.x - o.x, y: a.y - o.y };
    return { t: cross(r, e) / den, u: cross(r, d) / den };
  }

  function trace(nm) {
    const M = MEDIA[medium];
    const n = M.A + M.B / Math.pow(nm / 1000, 2);
    const alpha = FACE_ANGLE - (angle / DEG);
    const v0 = { x: Math.cos(alpha), y: Math.sin(alpha) };
    const v1 = refract(v0, NL, 1 / n);
    if (!v1) return null;
    const hit = raySeg(HIT, v1, T, BR);
    if (!hit || hit.t <= 0 || hit.u < 0 || hit.u > 1) return null;
    const E = { x: HIT.x + v1.x * hit.t, y: HIT.y + v1.y * hit.t };
    const v2 = refract(v1, NR_IN, n);
    if (!v2) return null;
    return { E, ang: Math.atan2(v2.y, v2.x) };
  }

  box.classList.add("is-experiment");
  box.innerHTML =
    '<div class="experiment" data-type="prism">' +
      '<div class="exp-head"><span class="exp-label">实验</span><span class="exp-note">先猜，再动手；读数会记进报告</span></div>' +
      '<div class="exp-predict prism-predict">' +
        '<span>白光穿过三棱镜，落到屏上会是什么？</span>' +
        '<div class="exp-picks">' +
          '<button class="exp-pick" data-i="0" type="button">仍然是一条白光</button>' +
          '<button class="exp-pick" data-i="1" type="button">一条从红到紫的彩带</button>' +
          '<button class="exp-pick" data-i="2" type="button">整块屏均匀地变亮</button>' +
        '</div>' +
        '<span class="exp-hint">先凭直觉选一个；选完就能亲手转棱镜。</span>' +
      '</div>' +
      '<div class="exp-feedback" hidden></div>' +
      '<div class="exp-stage" hidden>' +
        '<div class="exp-readout" aria-live="polite"><span class="prism-io"></span><span class="prism-sep"></span><span class="prism-med"></span></div>' +
        '<div class="prism-scene"><div class="prism-svg"></div></div>' +
        '<div class="prism-controls">' +
          '<span class="prism-angle-wrap"><label for="prism-angle">转动棱镜 · 入射角 <output class="prism-angleval">' + fmt1(angle) + '°</output></label>' +
          '<input id="prism-angle" class="prism-angle" type="range" min="42" max="62" step="0.1" value="' + angle + '"></span>' +
          '<span class="prism-media" role="group" aria-label="棱镜材质">' +
            '<button type="button" data-medium="glass" class="is-on">玻璃</button>' +
            '<button type="button" data-medium="water">水</button>' +
          '</span>' +
        '</div>' +
        '<p class="prism-caption">读数是真实折射算出来的；图上的彩色扇形放大到 7 倍，不然只差 1° 多一点，屏幕上几乎看不清。彩虹就是同一套过程在雨滴里上演。也可以直接在画面上左右拖动来转动它。</p>' +
        '<div class="exp-finish">' +
          '<div class="exp-compare"></div>' +
          '<label class="exp-explain">用一句话解释：为什么白光进去、出来就分开了？' +
            '<textarea rows="2" placeholder="比如：不同颜色的折射率不一样，拐弯的角度就错开了……"></textarea>' +
          '</label>' +
          '<button class="exp-btn primary exp-record" type="button">记进报告</button>' +
          '<span class="exp-recorded" hidden></span>' +
          '<button class="exp-btn exp-reset" type="button">再试一次</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  const q = (sel) => box.querySelector(sel);
  const predictRow = q(".exp-predict");
  const picks = [...box.querySelectorAll(".exp-pick")];
  const feedback = q(".exp-feedback");
  const stage = q(".exp-stage");
  const sceneBox = q(".prism-svg");
  const ioEl = q(".prism-io");
  const sepEl = q(".prism-sep");
  const medEl = q(".prism-med");
  const slider = q(".prism-angle");
  const angleVal = q(".prism-angleval");
  const mediaBtns = [...box.querySelectorAll(".prism-media button")];
  mediaBtns.forEach((b) => b.classList.toggle("is-on", b.dataset.medium === medium));
  const compare = q(".exp-compare");
  const textarea = q(".exp-explain textarea");
  const recordBtn = q(".exp-record");
  const recorded = q(".exp-recorded");
  const resetBtn = q(".exp-reset");

  let pred = null;

  function canAnim() {
    return !!window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function draw(animate) {
    const alpha = FACE_ANGLE - (angle / DEG);
    const base = trace(589);
    if (!base) {
      sceneBox.innerHTML = '<p style="color:#f3ead6;font-size:13px;padding:24px">这个角度下光在棱镜里发生了全反射，屏上没有光。试试别的角度。</p>';
      return null;
    }
    const cosA = Math.cos(alpha), sinA = Math.sin(alpha);
    const L = (HIT.x - 16) / cosA;
    const S = { x: HIT.x - L * cosA, y: HIT.y - L * sinA };

    const pts = [];
    COLORS.forEach((c) => {
      const tr = trace(c.nm);
      if (!tr) return;
      const drawn = base.ang + (tr.ang - base.ang) * EXAG;
      const y = clamp(tr.E.y + (SCREEN.x - tr.E.x) * Math.tan(drawn), SCREEN.y0 + 4, SCREEN.y1 - 4);
      pts.push({ nm: c.nm, hex: c.hex, label: c.label, E: tr.E, ang: tr.ang, y: y });
    });
    if (pts.length < 3) return null;
    const violet = pts[pts.length - 1], red = pts[0];
    const violetDev = (violet.ang - alpha) * DEG;
    const redDev = (red.ang - alpha) * DEG;

    const top = Math.min(...pts.map((o) => o.y));
    const bottom = Math.max(...pts.map((o) => o.y));
    const bandH = Math.max(8, bottom - top);
    const midY = (top + bottom) / 2;

    let svg = '<svg viewBox="0 0 ' + VIEW_W + ' 400" role="img" font-family="Bahnschrift, DengXian, Microsoft YaHei, sans-serif" aria-label="白光经过三棱镜分成七色光带">';
    svg += '<defs><linearGradient id="prism-grad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#e2603f"/><stop offset=".167" stop-color="#e08a34"/>' +
      '<stop offset=".333" stop-color="#d9b52f"/><stop offset=".5" stop-color="#68a95c"/>' +
      '<stop offset=".667" stop-color="#4794c6"/><stop offset=".833" stop-color="#4b63b8"/>' +
      '<stop offset="1" stop-color="#8a5ab5"/></linearGradient></defs>';

    // 屏
    svg += '<rect x="' + SCREEN.x + '" y="' + SCREEN.y0 + '" width="18" height="' + (SCREEN.y1 - SCREEN.y0) + '" fill="#0b0b0a" stroke="rgba(250,249,245,.22)" stroke-width="1"/>';
    for (let y = SCREEN.y0; y <= SCREEN.y1; y += 30) {
      svg += '<line x1="' + (SCREEN.x - 4) + '" y1="' + y + '" x2="' + SCREEN.x + '" y2="' + y + '" stroke="rgba(250,249,245,.18)" stroke-width="1"/>';
    }
    svg += '<text x="' + (SCREEN.x + 9) + '" y="' + (SCREEN.y0 - 8) + '" text-anchor="middle" font-size="12" letter-spacing="2" fill="rgba(250,249,245,.55)">屏</text>';

    // 出射扇形
    pts.forEach((o) => {
      svg += '<line x1="' + fmt1(o.E.x) + '" y1="' + fmt1(o.E.y) + '" x2="' + SCREEN.x + '" y2="' + fmt1(o.y) + '" stroke="' + o.hex + '" stroke-width="7" stroke-linecap="round" opacity=".07"/>';
      svg += '<line class="prism-ray" x1="' + fmt1(o.E.x) + '" y1="' + fmt1(o.E.y) + '" x2="' + SCREEN.x + '" y2="' + fmt1(o.y) + '" stroke="' + o.hex + '" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>';
    });

    // 入射白光
    svg += '<line x1="' + fmt1(S.x) + '" y1="' + fmt1(S.y) + '" x2="' + HIT.x + '" y2="' + HIT.y + '" stroke="rgba(250,249,245,.14)" stroke-width="9" stroke-linecap="round"/>';
    svg += '<line class="prism-beam" x1="' + fmt1(S.x) + '" y1="' + fmt1(S.y) + '" x2="' + HIT.x + '" y2="' + HIT.y + '" stroke="#fff6df" stroke-width="2.2" stroke-linecap="round"/>';
    // 棱镜内的光（用钠黄光示意）
    svg += '<line x1="' + HIT.x + '" y1="' + HIT.y + '" x2="' + fmt1(base.E.x) + '" y2="' + fmt1(base.E.y) + '" stroke="rgba(250,249,245,.32)" stroke-width="1.2"/>';

    // 棱镜
    svg += '<path class="prism-shell" d="M' + T.x + ' ' + T.y + ' L' + BL.x + ' ' + BL.y + ' L' + BR.x + ' ' + BR.y + ' Z" fill="rgba(250,249,245,.05)" stroke="#efe9d8" stroke-width="1.8" stroke-linejoin="round"/>';
    svg += '<circle cx="' + HIT.x + '" cy="' + HIT.y + '" r="3.2" fill="#fff6df"/>';

    // 屏上的光带
    svg += '<rect class="prism-band" x="' + (SCREEN.x + 1) + '" y="' + fmt1(top) + '" width="16" height="' + fmt1(bandH) + '" fill="url(#prism-grad)"/>';
    if (!compact) {
      svg += '<text x="' + (SCREEN.x + 24) + '" y="' + fmt1(top + 4) + '" font-size="11.5" fill="#e2a08c">红 660</text>';
      svg += '<text x="' + (SCREEN.x + 24) + '" y="' + fmt1(top + bandH + 4) + '" font-size="11.5" fill="#b39ad6">紫 420</text>';
      svg += '<text x="' + (SCREEN.x + 24) + '" y="' + fmt1(midY + 4) + '" font-size="11" fill="rgba(250,249,245,.4)">nm</text>';
    }

    // 白光标注
    svg += '<text x="18" y="' + fmt1(S.y - 12) + '" font-size="12.5" fill="rgba(250,249,245,.7)" letter-spacing="1">白光</text>';

    // 光束里的浮尘（进场时再动）
    for (let i = 0; i < 6; i++) {
      const t = 0.12 + i * 0.13;
      svg += '<circle class="prism-mote" cx="' + fmt1(S.x + (HIT.x - S.x) * t) + '" cy="' + fmt1(S.y + (HIT.y - S.y) * t) + '" r="1.7" fill="#fff3d6" opacity=".5"/>';
    }

    svg += "</svg>";
    sceneBox.innerHTML = svg;

    const stats = {
      S: S,
      top: top,
      bandH: bandH,
      violet: violetDev,
      red: redDev,
      sep: violetDev - redDev
    };

    if (animate) {
      if (canAnim()) {
        const g = window.gsap;
        const svgEl = sceneBox.querySelector("svg");
        const beam = svgEl.querySelector(".prism-beam");
        if (beam && beam.getTotalLength) {
          const len = beam.getTotalLength();
          g.fromTo(beam, { attr: { "stroke-dasharray": len, "stroke-dashoffset": len } },
            { attr: { "stroke-dashoffset": 0 }, duration: 0.7, ease: "power2.out" });
        }
        const shell = svgEl.querySelector(".prism-shell");
        if (shell && shell.getTotalLength) {
          const len = shell.getTotalLength();
          g.fromTo(shell, { attr: { "stroke-dasharray": len, "stroke-dashoffset": len } },
            { attr: { "stroke-dashoffset": 0 }, duration: 0.55, delay: 0.28, ease: "power2.out" });
        }
        const rays = svgEl.querySelectorAll(".prism-ray");
        g.fromTo(rays, { opacity: 0 }, { opacity: 0.85, duration: 0.4, stagger: 0.05, delay: 0.55, ease: "power2.out" });
        const bandEl = svgEl.querySelector(".prism-band");
        if (bandEl) {
          g.fromTo(bandEl, { attr: { height: 0 } },
            { attr: { height: bandH }, duration: 0.5, delay: 0.8, ease: "power3.out" });
        }
        const motes = svgEl.querySelectorAll(".prism-mote");
        motes.forEach((m, i) => {
          const t0 = 0.12 + i * 0.13;
          const x0 = S.x + (HIT.x - S.x) * t0, y0 = S.y + (HIT.y - S.y) * t0;
          const x1 = S.x + (HIT.x - S.x) * (t0 + 0.08), y1 = S.y + (HIT.y - S.y) * (t0 + 0.08);
          g.fromTo(m, { attr: { cx: x0, cy: y0 }, opacity: 0 },
            { attr: { cx: x1, cy: y1 }, opacity: 0.65, duration: 1.4 + i * 0.15, repeat: -1, delay: i * 0.22, ease: "none" });
        });
      }
    }
    return stats;
  }

  function update(st) {
    const M = MEDIA[medium];
    ioEl.textContent = "白光 → 七色";
    sepEl.textContent = "紫 " + fmt1(st.violet) + "° · 红 " + fmt1(st.red) + "°";
    medEl.textContent = M.name + " · 分离 " + fmt1(st.sep) + "°";
    compare.textContent = "入射 " + fmt1(angle) + "° · " + M.name + " · 紫光偏折 " + fmt1(st.violet) +
      "° / 红光 " + fmt1(st.red) + "° · 分离 " + fmt1(st.sep) + "°（图中放大 " + EXAG + "×）";
    if (state.experiment) {
      state.experiment.summary = (pred ? "预测「" + pred.text + "」" + (pred.ok ? "✓" : "✗") + " · " : "") +
        M.name + "棱镜 · 入射 " + fmt1(angle) + "° · 紫 " + fmt1(st.violet) + "° / 红 " + fmt1(st.red) +
        "° · 分离 " + fmt1(st.sep) + "°";
    }
  }

  function start() {
    predictRow.hidden = true;
    stage.hidden = false;
    state.experiment = { label: "光的分解", summary: "", explain: "" };
    const st = draw(true);
    if (!st) return;
    update(st);
    if (canAnim()) window.gsap.fromTo(stage, { opacity: 0 }, { opacity: 1, duration: 0.25 });
  }

  picks.forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.i);
      const ok = i === 1;
      pred = { text: btn.textContent, ok: ok };
      picks.forEach((b, j) => {
        b.disabled = true;
        if (j === 1) b.classList.add("correct");
        else if (b === btn) b.classList.add("wrong");
        else b.classList.add("dim");
      });
      feedback.hidden = false;
      feedback.classList.toggle("ok", ok);
      feedback.textContent = ok
        ? "对。颜色原来就在光里，棱镜只是让它们拐弯的角度不一样。"
        : "看起来是白的，其实白光里混着所有颜色。下面自己转一转棱镜，看看屏上到底出现什么。";
      setTimeout(start, ok ? 420 : 760);
    });
  });

  let lastStats = null;
  function applyAngle(v) {
    angle = clamp(Math.round(v * 10) / 10, 42, 62);
    slider.value = String(angle);
    angleVal.textContent = fmt1(angle) + "°";
    lastStats = draw(false);
    if (lastStats) update(lastStats);
  }
  slider.addEventListener("input", () => applyAngle(Number(slider.value) || 49));

  const sceneEl = q(".prism-scene");
  if (sceneEl) {
    let drag = null;
    sceneEl.addEventListener("pointerdown", (e) => {
      if (e.button != null && e.button !== 0) return;
      drag = { x: e.clientX, a: angle };
      try { sceneEl.setPointerCapture(e.pointerId); } catch (err) {}
      sceneEl.classList.add("is-dragging");
      e.preventDefault();
    });
    sceneEl.addEventListener("pointermove", (e) => {
      if (!drag) return;
      applyAngle(drag.a - (e.clientX - drag.x) * 0.12);
    });
    const endDrag = () => {
      drag = null;
      sceneEl.classList.remove("is-dragging");
    };
    sceneEl.addEventListener("pointerup", endDrag);
    sceneEl.addEventListener("pointercancel", endDrag);
  }

  mediaBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      medium = btn.dataset.medium === "water" ? "water" : "glass";
      mediaBtns.forEach((b) => b.classList.toggle("is-on", b === btn));
      lastStats = draw(false);
      if (lastStats) update(lastStats);
    });
  });

  recordBtn.addEventListener("click", () => {
    const text = textarea.value.trim();
    if (text.length < 6) {
      recorded.hidden = false;
      recorded.textContent = "再写完整一点（至少 6 个字）";
      textarea.focus();
      return;
    }
    if (state.experiment) state.experiment.explain = text;
    recorded.hidden = false;
    recorded.textContent = "已记下，收口报告会带上这条读数。";
  });

  resetBtn.addEventListener("click", () => renderPrism(spec, box));
  return true;
}

export function renderPendulum(spec, box) {
  const p = spec.params || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const fmt2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
  let length = clamp(Math.round((Number(p.length) || 1) * 100) / 100, 0.4, 2);
  let gravity = clamp(Number(p.gravity) || 9.8, 1.6, 24.8);
  let mass = clamp(Number(p.mass) || 0.5, 0.5, 2);
  const ampDeg = clamp(Number(p.amplitude) || 20, 10, 30);
  const AMP = ampDeg * Math.PI / 180;
  const PIVOT = { x: 320, y: 34 };

  box.classList.add("is-experiment");
  box.innerHTML =
    '<div class="experiment" data-type="pendulum">' +
      '<div class="exp-head"><span class="exp-label">实验</span><span class="exp-note">先猜，再动手；读数会记进报告</span></div>' +
      '<div class="exp-predict prism-predict">' +
        '<span>把摆长从 0.5 m 拉到 2 m（4 倍），来回一次的周期会变成几倍？</span>' +
        '<div class="exp-picks">' +
          '<button class="exp-pick" data-i="0" type="button">4 倍</button>' +
          '<button class="exp-pick" data-i="1" type="button">2 倍</button>' +
          '<button class="exp-pick" data-i="2" type="button">不变</button>' +
        '</div>' +
        '<span class="exp-hint">先凭直觉选一个；选完就能自己拉摆长。</span>' +
      '</div>' +
      '<div class="exp-feedback" hidden></div>' +
      '<div class="exp-stage" hidden>' +
        '<div class="exp-readout" aria-live="polite"><span class="pend-angle">摆角 0°</span><span class="pend-period">实测 计时中…</span><span class="pend-formula"></span></div>' +
        '<div class="prism-scene"><div class="prism-svg pend-svg"></div></div>' +
        '<div class="prism-controls">' +
          '<span class="prism-angle-wrap"><label for="pend-length">摆长 <output class="pend-lengthval">' + fmt2(length) + ' m</output></label>' +
            '<input id="pend-length" class="prism-angle pend-length" type="range" min="0.4" max="2" step="0.01" value="' + length + '"></span>' +
          '<span class="prism-media pend-gravity" role="group" aria-label="重力">' +
            '<button type="button" data-g="1.6">月球</button>' +
            '<button type="button" data-g="9.8">地球</button>' +
            '<button type="button" data-g="24.8">木星</button>' +
          '</span>' +
          '<span class="prism-media pend-mass" role="group" aria-label="摆球质量">' +
            '<button type="button" data-m="0.5">轻球</button>' +
            '<button type="button" data-m="2">重球</button>' +
          '</span>' +
        '</div>' +
        '<p class="prism-caption">周期由摆长和重力决定，跟摆球多重几乎无关。动画按真实单摆方程积分；旁边给的是小角度公式 2π√(L/g)。也可以直接在画面上上下拖动来改摆长。</p>' +
        '<div class="exp-finish">' +
          '<div class="exp-compare"></div>' +
          '<label class="exp-explain">用一句话解释：为什么摆球换重了，周期几乎不变？' +
            '<textarea rows="2" placeholder="比如：重力和惯性都跟着质量一起变大，正好抵消……"></textarea>' +
          '</label>' +
          '<button class="exp-btn primary exp-record" type="button">记进报告</button>' +
          '<span class="exp-recorded" hidden></span>' +
          '<button class="exp-btn exp-reset" type="button">再试一次</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  const q = (sel) => box.querySelector(sel);
  const predictRow = q(".exp-predict");
  const picks = [...box.querySelectorAll(".exp-pick")];
  const feedback = q(".exp-feedback");
  const stage = q(".exp-stage");
  const sceneBox = q(".prism-svg");
  const angleEl = q(".pend-angle");
  const periodEl = q(".pend-period");
  const formulaEl = q(".pend-formula");
  const slider = q(".pend-length");
  const lengthVal = q(".pend-lengthval");
  const gBtns = [...box.querySelectorAll(".pend-gravity button")];
  const mBtns = [...box.querySelectorAll(".pend-mass button")];
  const compare = q(".exp-compare");
  const textarea = q(".exp-explain textarea");
  const recordBtn = q(".exp-record");
  const recorded = q(".exp-recorded");
  const resetBtn = q(".exp-reset");

  let pred = null;
  let theta = 0, omega = 0, simTime = 0, lastTs = 0;
  let intervals = [], measured = 0, prevTheta = -1e-6, haveCross = false, crossT = 0;
  let raf = 0, running = false, lastMeasured = -1;

  const T0 = () => 2 * Math.PI * Math.sqrt(length / gravity);
  const radiusPx = () => 60 + (length - 0.4) / 1.6 * 190;
  const bobR = () => 9 + mass * 2.5;

  function canAnim() {
    return !!window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function drawScene() {
    const r = radiusPx();
    const br = bobR();
    const pt = (deg) => {
      const a = deg * Math.PI / 180;
      return { x: PIVOT.x + r * Math.sin(a), y: PIVOT.y + r * Math.cos(a) };
    };
    let d = "";
    for (let dg = -ampDeg; dg <= ampDeg; dg += 2) {
      const o = pt(dg);
      d += (d ? " L" : "M") + fmt1(o.x) + " " + fmt1(o.y);
    }
    let svg = '<svg viewBox="0 0 640 320" role="img" font-family="Bahnschrift, DengXian, Microsoft YaHei, sans-serif" aria-label="单摆：摆长 ' + fmt2(length) + ' 米，摆角 ' + ampDeg + ' 度">';
    svg += '<line x1="' + PIVOT.x + '" y1="' + (PIVOT.y + 12) + '" x2="' + PIVOT.x + '" y2="306" stroke="rgba(250,249,245,.13)" stroke-width="1" stroke-dasharray="4 6"/>';
    svg += '<path d="' + d + '" fill="none" stroke="rgba(250,249,245,.18)" stroke-width="1.2"/>';
    for (let dg = -ampDeg; dg <= ampDeg; dg += 5) {
      const a = dg * Math.PI / 180;
      const r1 = r - (dg === 0 ? 8 : 4), r2 = r + (dg === 0 ? 8 : 4);
      svg += '<line x1="' + fmt1(PIVOT.x + r1 * Math.sin(a)) + '" y1="' + fmt1(PIVOT.y + r1 * Math.cos(a)) +
        '" x2="' + fmt1(PIVOT.x + r2 * Math.sin(a)) + '" y2="' + fmt1(PIVOT.y + r2 * Math.cos(a)) +
        '" stroke="rgba(250,249,245,' + (dg === 0 ? ".45" : ".22") + ')" stroke-width="1"/>';
    }
    [-ampDeg, ampDeg].forEach((dg) => {
      const o = pt(dg);
      svg += '<circle cx="' + fmt1(o.x) + '" cy="' + fmt1(o.y) + '" r="' + fmt1(br) + '" fill="rgba(217,119,87,.08)" stroke="rgba(250,249,245,.18)" stroke-width="1"/>';
    });
    svg += '<line x1="270" y1="34" x2="370" y2="34" stroke="rgba(250,249,245,.55)" stroke-width="3" stroke-linecap="round"/>';
    svg += '<g class="pend-arm" transform="rotate(0 320 34)">' +
      '<line x1="320" y1="34" x2="320" y2="' + fmt1(34 + r) + '" stroke="rgba(250,249,245,.78)" stroke-width="1.6"/>' +
      '<circle cx="320" cy="' + fmt1(34 + r) + '" r="' + fmt1(br) + '" fill="#d97757" stroke="#faf9f5" stroke-width="1.6"/>' +
    '</g>';
    svg += '<circle cx="320" cy="34" r="5" fill="#faf9f5"/><circle cx="320" cy="34" r="2" fill="#141413"/>';
    svg += "</svg>";
    sceneBox.innerHTML = svg;
  }

  function updateArm() {
    const arm = sceneBox.querySelector(".pend-arm");
    if (arm) arm.setAttribute("transform", "rotate(" + (theta * 180 / Math.PI).toFixed(2) + " 320 34)");
    angleEl.textContent = "摆角 " + Math.round(Math.abs(theta * 180 / Math.PI)) + "°";
  }

  function updateReadout(force) {
    if (!force && measured === lastMeasured) return;
    lastMeasured = measured;
    periodEl.textContent = measured ? "实测 " + fmt2(measured) + " s" : "实测 计时中…";
    formulaEl.textContent = "公式 " + fmt2(T0()) + " s";
    compare.textContent = "L " + fmt2(length) + " m · g " + gravity + " · 质量 " + mass + " kg · 实测 " +
      (measured ? fmt2(measured) : "—") + " s / 公式 " + fmt2(T0()) + " s";
    if (state.experiment) {
      state.experiment.summary = (pred ? "预测「" + pred.text + "」" + (pred.ok ? "✓" : "✗") + " · " : "") +
        "L=" + fmt2(length) + "m · g=" + gravity + " · 实测 T=" + (measured ? fmt2(measured) : "—") + "s / 公式 " + fmt2(T0()) + "s";
    }
  }

  function resetMotion() {
    theta = 0;
    omega = Math.sqrt(Math.max(0, 2 * gravity / length * (1 - Math.cos(AMP))));
    simTime = 0;
    lastTs = 0;
    intervals = [];
    measured = 0;
    lastMeasured = -1;
    prevTheta = -1e-6;
    haveCross = false;
    crossT = 0;
    updateArm();
    updateReadout(true);
  }

  function frame(now) {
    if (!running || !box.isConnected) { running = false; return; }
    if (!lastTs) lastTs = now;
    const dtReal = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const steps = 4, dt = dtReal / steps;
    for (let i = 0; i < steps; i++) {
      omega -= (gravity / length) * Math.sin(theta) * dt;
      theta += omega * dt;
    }
    simTime += dtReal;
    if (prevTheta < 0 && theta >= 0) {
      if (haveCross) {
        const T = simTime - crossT;
        if (T > 0.2 && T < 20) {
          intervals.push(T);
          if (intervals.length > 3) intervals.shift();
          measured = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        }
      }
      haveCross = true;
      crossT = simTime;
    }
    prevTheta = theta;
    updateArm();
    updateReadout(false);
    raf = requestAnimationFrame(frame);
  }

  function restart() {
    cancelAnimationFrame(raf);
    drawScene();
    resetMotion();
    if (!stage.hidden) {
      running = true;
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function start() {
    predictRow.hidden = true;
    stage.hidden = false;
    state.experiment = { label: "单摆周期", summary: "", explain: "" };
    restart();
    if (canAnim()) window.gsap.fromTo(stage, { opacity: 0 }, { opacity: 1, duration: 0.25 });
  }

  gBtns.forEach((b) => b.classList.toggle("is-on", Math.abs(Number(b.dataset.g) - gravity) < 0.01));
  mBtns.forEach((b) => b.classList.toggle("is-on", Math.abs(Number(b.dataset.m) - mass) < 0.01));

  picks.forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.i);
      const ok = i === 1;
      pred = { text: btn.textContent, ok: ok };
      picks.forEach((b, j) => {
        b.disabled = true;
        if (j === 1) b.classList.add("correct");
        else if (b === btn) b.classList.add("wrong");
        else b.classList.add("dim");
      });
      feedback.hidden = false;
      feedback.classList.toggle("ok", ok);
      feedback.textContent = ok
        ? "对。周期按摆长的平方根变：4 倍摆长 → 2 倍周期。"
        : "先试试看：把摆长拉到 4 倍，数一数它慢了几倍。";
      setTimeout(start, ok ? 420 : 760);
    });
  });

  slider.addEventListener("input", () => {
    length = clamp(Math.round(Number(slider.value) * 100) / 100, 0.4, 2);
    lengthVal.textContent = fmt2(length) + " m";
    restart();
  });

  const pendScene = q(".pend-svg");
  if (pendScene) {
    let drag = false;
    const applyDrag = (e) => {
      const rect = pendScene.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (e.clientX - rect.left) * 640 / rect.width;
      const y = (e.clientY - rect.top) * 320 / rect.height;
      const r = Math.hypot(x - PIVOT.x, y - PIVOT.y);
      const next = clamp(0.4 + ((r - 60) / 190) * 1.6, 0.4, 2);
      length = Math.round(next * 100) / 100;
      slider.value = String(length);
      lengthVal.textContent = fmt2(length) + " m";
      restart();
    };
    pendScene.addEventListener("pointerdown", (e) => {
      if (e.button != null && e.button !== 0) return;
      drag = true;
      try { pendScene.setPointerCapture(e.pointerId); } catch (err) {}
      pendScene.classList.add("is-dragging");
      e.preventDefault();
      applyDrag(e);
    });
    pendScene.addEventListener("pointermove", (e) => {
      if (drag) applyDrag(e);
    });
    const endDrag = () => {
      drag = false;
      pendScene.classList.remove("is-dragging");
    };
    pendScene.addEventListener("pointerup", endDrag);
    pendScene.addEventListener("pointercancel", endDrag);
  }

  gBtns.forEach((b) => b.addEventListener("click", () => {
    gravity = clamp(Number(b.dataset.g) || 9.8, 1.6, 24.8);
    gBtns.forEach((x) => x.classList.toggle("is-on", x === b));
    restart();
  }));

  mBtns.forEach((b) => b.addEventListener("click", () => {
    mass = clamp(Number(b.dataset.m) || 0.5, 0.5, 2);
    mBtns.forEach((x) => x.classList.toggle("is-on", x === b));
    restart();
  }));

  recordBtn.addEventListener("click", () => {
    const text = textarea.value.trim();
    if (text.length < 6) {
      recorded.hidden = false;
      recorded.textContent = "再写完整一点（至少 6 个字）";
      textarea.focus();
      return;
    }
    if (state.experiment) state.experiment.explain = text;
    recorded.hidden = false;
    recorded.textContent = "已记下，收口报告会带上这条读数。";
  });

  resetBtn.addEventListener("click", () => {
    running = false;
    cancelAnimationFrame(raf);
    renderPendulum(spec, box);
  });
  return true;
}

const frameMeta = new WeakMap();

function cleanReadout(v, max) {
  return String(v == null ? "" : v)
    .replace(/[\u0000-\u001f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

// 沙箱里的读数通过 postMessage 回来：只认消息来源窗口，内容一律当纯文本
window.addEventListener("message", (event) => {
  const meta = frameMeta.get(event.source);
  if (!meta) return;
  const data = event.data;
  if (!data || data.source !== "jiangtou-experiment") return;
  if (data.type === "health" && meta.health) {
    meta.health.mounted = true;
    const n = Math.round(Number(data.frames));
    if (Number.isFinite(n) && n > meta.health.frames) meta.health.frames = n;
    if (meta.health.frames > 0) meta.health.lastTick = Date.now();
    if (!meta.health.countedMounted) {
      meta.health.countedMounted = true;
      bumpStat("mounted");
    }
    return;
  }
  if (data.type === "error" && meta.health) {
    const msg = cleanReadout(data.message, 120);
    if (msg && meta.health.errors.length < 5) meta.health.errors.push(msg);
    return;
  }
  if (data.type === "blank" && meta.health) {
    meta.health.blank = true;
    return;
  }
  if (data.type === "height") {
    // 内容比初始高度更高时放大画框，避免实验里出现内部滚动条；只增不减、封顶
    const n = Math.round(Number(data.height));
    if (!Number.isFinite(n) || !meta.frameEl) return;
    const next = Math.max(meta.height || 260, Math.min(760, n));
    if (next > (meta.height || 0)) {
      meta.height = next;
      meta.frameEl.style.height = next + "px";
    }
    return;
  }
  if (data.type !== "readout") return;
  const label = cleanReadout(data.label, 80);
  const summary = cleanReadout(data.summary, 600);
  const explain = cleanReadout(data.explain, 600);
  if (!label && !summary) return;
  if (meta.health && !meta.health.countedReadout) {
    meta.health.countedReadout = true;
    bumpStat("readout");
  }
  upsertExperiment(meta.blockKey, {
    blockTitle: meta.blockTitle || "",
    title: meta.title,
    readout: { label: label, summary: summary, explain: explain }
  });
  if (meta.statusEl) {
    meta.statusEl.hidden = false;
    meta.statusEl.textContent = "读数已记入报告" +
      (label || summary ? "：" + [label, summary].filter(Boolean).join(" · ") : "");
    meta.statusEl.classList.remove("exp-flash");
    void meta.statusEl.offsetWidth;
    meta.statusEl.classList.add("exp-flash");
  }
  if (meta.hintEl) meta.hintEl.hidden = true;
  if (meta.readoutTimer) {
    clearTimeout(meta.readoutTimer);
    meta.readoutTimer = 0;
  }
});

function existingPrediction(key) {
  const list = state.dyn && Array.isArray(state.dyn.experiments) ? state.dyn.experiments : [];
  const hit = list.find((e) => e && e.key === key);
  return hit && hit.prediction ? String(hit.prediction) : "";
}

export function renderGeneratedExperiment(spec, box, meta) {
  const p = spec.params || {};  const title = String(p.title || "互动实验").slice(0, 80);
  const formTag = String(p.form || "").slice(0, 40);
  const height = Math.max(260, Math.min(480, Math.round(Number(p.height) || 360)));
  const rawHtml = String(p.html || "");
  if (!rawHtml) return false;

  meta = meta || {};
  const blockKey = meta.blockKey || ("gen:" + title);
  const formLine = formLabelFor(formTag, title);

  box.classList.add("is-experiment");
  box.innerHTML =
    '<div class="experiment generated" data-type="generated">' +
      '<div class="exp-head"><span class="exp-label">实验</span><span class="exp-note">模型现场生成 · 沙箱运行</span></div>' +
      '<div class="gen-guide">' +
        '<p class="gen-guide-line"><span class="gen-guide-k">怎么玩</span><span class="gen-goal"></span></p>' +
        '<p class="gen-guide-line"><span class="gen-guide-k">怎么看</span><span class="gen-reading"></span></p>' +
      '</div>' +
      '<div class="gen-gate"></div>' +
      '<div class="gen-frame" style="height:' + height + 'px">' +
        '<div class="gen-cover">先写下猜测，实验就启动</div>' +
        '<iframe title="' + title.replace(/"/g, "&quot;") + '" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>' +
      '</div>' +
      '<p class="gen-note">这一块没有内置实验，模型按内容现做了一个。它在隔离沙箱里运行，读不到本页的 Key，也不能联网；画面不对可以重新加载或收起。</p>' +
      '<p class="gen-readout" hidden></p>' +
      '<p class="gen-hint" hidden>还没收到这个实验的自动读数——你发现了什么，写进下面这句话，报告也会带上。</p>' +
      '<div class="exp-finish" hidden>' +
        (formLine ? '<div class="exp-compare">做成了「' + formLine + '」的形式</div>' : '') +
        '<label class="exp-explain">用一句话记下：你改了什么，看到了什么？' +
          '<textarea rows="2" placeholder="比如：把某个参数调大之后，结果从……变成了……"></textarea>' +
        '</label>' +
        '<button class="exp-btn primary exp-record" type="button">记进报告</button>' +
        '<span class="exp-recorded" hidden></span>' +
        '<button class="exp-btn exp-save" type="button">收藏这个实验</button>' +
        '<button class="exp-btn exp-reload" type="button">重新加载实验</button>' +
        '<button class="exp-btn exp-hide" type="button">收起实验</button>' +
        '<button class="linkbtn exp-copy-raw hidden" type="button">复制原始返回</button>' +
      '</div>' +
    '</div>';

  const q = (sel) => box.querySelector(sel);
  const iframe = q("iframe");
  const frameEl = q(".gen-frame");
  const textarea = q(".exp-explain textarea");
  const recordBtn = q(".exp-record");
  const recorded = q(".exp-recorded");
  const saveBtn = q(".exp-save");
  const reloadBtn = q(".exp-reload");
  const hideBtn = q(".exp-hide");
  const statusEl = q(".gen-readout");
  const copyRawBtn = q(".exp-copy-raw");
  const goalEl = q(".gen-goal");
  const readingEl = q(".gen-reading");
  if (goalEl) {
    goalEl.textContent = p.goal || "动一动里面的控件（滑块 / 按钮 / 时间轴），每动一次就看看数字怎么变。";
  }
  if (readingEl) {
    readingEl.textContent = p.reading || "重点不是记住数字，而是它随哪个量变大、随哪个量变小；读数会自动记进报告。";
  }

  upsertExperiment(blockKey, { blockTitle: meta.blockTitle || "", title: title, form: String(p.form || "").slice(0, 40) });
  bumpStat("cases");

  const hintEl = q(".gen-hint");

  // 弱模型可能不调用 readout 桥：等一会儿没有读数就轻声提示，不打断
  const frameInfo = {
    blockKey: blockKey,
    blockTitle: meta.blockTitle || "",
    title: title,
    statusEl: statusEl,
    frameEl: frameEl,
    height: height,
    hintEl: hintEl,
    readoutTimer: 0
  };
  const hasReadout = () => {
    const list = state.dyn && Array.isArray(state.dyn.experiments) ? state.dyn.experiments : [];
    return list.some((e) => e && e.key === blockKey && e.readout && (e.readout.label || e.readout.summary));
  };
  const armHint = () => {
    if (!hintEl) return;
    clearTimeout(frameInfo.readoutTimer);
    hintEl.hidden = true;
    if (hasReadout()) return;
    frameInfo.readoutTimer = window.setTimeout(() => {
      if (!hintEl.isConnected || !box.isConnected) return;
      if (statusEl && !statusEl.hidden) return;
      hintEl.hidden = false;
    }, 8000);
  };

  // 健康监工：挂载 / 帧循环 / 脚本报错；先免费重载一次，再失败就带原因重做一次
  const health = {
    mounted: false,
    frames: 0,
    lastTick: 0,
    errors: [],
    started: Date.now(),
    pausedAt: 0,
    reloaded: 0,
    done: false
  };
  frameInfo.health = health;
  frameInfo.block = meta.block || null;

  let watchdogId = 0;
  const stopWatchdog = () => {
    if (watchdogId) {
      clearInterval(watchdogId);
      watchdogId = 0;
    }
  };
  const resetHealth = () => {
    health.mounted = false;
    health.frames = 0;
    health.lastTick = 0;
    health.errors = [];
    health.started = Date.now();
    health.pausedAt = 0;
    health.done = false;
  };
  const setStatus = (text) => {
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.textContent = text;
  };

  const failHealth = (reason) => {
    if (health.done) return;
    stopWatchdog();
    health.done = true;
    if (hintEl) hintEl.hidden = true;
    if (frameInfo.readoutTimer) {
      clearTimeout(frameInfo.readoutTimer);
      frameInfo.readoutTimer = 0;
    }
    if (health.reloaded < 1 && iframe) {
      health.reloaded += 1;
      bumpStat("reloads");
      resetHealth();
      setStatus("实验没跑稳（" + reason + "），正在重新加载一次…");
      iframe.srcdoc = wrapGeneratedHtml(rawHtml);
      armHint();
      startWatchdog();
      return;
    }
    const d = state.dyn;
    const block = frameInfo.block;
    const key = frameInfo.blockKey;
    if (d && d.active && state.mode === "dynamic" && block && d.current === block &&
        !(d.genHealthRetried && d.genHealthRetried[key]) && d.calls < LIMITS.maxCalls - 2) {
      d.genHealthRetried = d.genHealthRetried || {};
      d.genHealthRetried[key] = true;
      bumpStat("regens");
      setStatus("实验没跑稳（" + reason + "），正在按这块内容重做一次…");
      document.dispatchEvent(new CustomEvent("jiangtou:regen", { detail: { block: block } }));
      return;
    }
    bumpStat("failed");
    if (copyRawBtn) copyRawBtn.classList.remove("hidden");
    setStatus("实验没跑稳：" + reason + "。点「重新加载实验」或收起这一块。");
  };

  const checkHealth = () => {
    if (!box.isConnected) {
      stopWatchdog();
      return;
    }
    if (statusEl && !statusEl.isConnected) {
      stopWatchdog();
      return;
    }
    if (health.done) {
      stopWatchdog();
      return;
    }
    if (statusEl && !statusEl.hidden && /读数已记入报告/.test(statusEl.textContent)) {
      health.done = true;
      stopWatchdog();
      return;
    }
    if (document.hidden) {
      health.pausedAt = Date.now();
      return;
    }
    if (health.pausedAt) {
      const delta = Date.now() - health.pausedAt;
      health.started += delta;
      if (health.lastTick) health.lastTick += delta;
      health.pausedAt = 0;
    }
    const now = Date.now();
    if (!health.mounted && now - health.started > 6000) {
      failHealth("实验没有启动");
      return;
    }
    if (health.mounted && health.lastTick && now - health.lastTick > 4500) {
      failHealth("实验画面停止响应");
      return;
    }
    if (health.errors.length && now - health.started > 4000) {
      failHealth("脚本报错：" + health.errors[0]);
      return;
    }
    if (health.blank && now - health.started > 6500) {
      failHealth("实验画面是空的（画布没有内容）");
    }
  };
  const startWatchdog = () => {
    stopWatchdog();
    watchdogId = window.setInterval(checkHealth, 1000);
  };

  const cover = q(".gen-cover");
  const finish = q(".exp-finish");
  let frameStarted = false;
  const startFrame = () => {
    if (frameStarted || !iframe) return;
    frameStarted = true;
    if (cover) cover.remove();
    if (finish) finish.hidden = false;
    iframe.srcdoc = wrapGeneratedHtml(rawHtml);
    frameMeta.set(iframe.contentWindow, frameInfo);
    armHint();
    startWatchdog();
  };
  const gateHost = q(".gen-gate");
  if (gateHost) {
    mountPredictGate(gateHost, p.predict || defaultPredict("generated", p), {
      value: existingPrediction(blockKey),
      onCommit(value) {
        upsertExperiment(blockKey, { prediction: value });
        startFrame();
      }
    });
  } else {
    startFrame();
  }

  recordBtn.addEventListener("click", () => {
    const text = textarea.value.trim();
    if (text.length < 6) {
      recorded.hidden = false;
      recorded.textContent = "再写完整一点（至少 6 个字）";
      textarea.focus();
      return;
    }
    upsertExperiment(blockKey, { explain: text });
    recorded.hidden = false;
    recorded.textContent = "已记下，收口报告会带上这条。";
  });

  const collected = loadLab().some((x) => x.title === title && (x.form || "") === formTag);
  if (collected) {
    saveBtn.disabled = true;
    saveBtn.textContent = "已收藏 ✓";
  }
  saveBtn.addEventListener("click", () => {
    const entry = saveLabExperiment({
      title: title,
      form: formTag,
      tags: p.tags,
      question: (state.dyn && state.dyn.question) || "",
      blockTitle: meta.blockTitle || "",
      html: rawHtml
    });
    if (entry) {
      saveBtn.disabled = true;
      saveBtn.textContent = "已收藏 ✓";
      recorded.hidden = false;
      recorded.textContent = "已收藏：之后的生成会参考这个实验的结构。";
    } else {
      recorded.hidden = false;
      recorded.textContent = "收藏失败：本机存储可能已满。";
    }
  });

  reloadBtn.addEventListener("click", () => {
    if (iframe) {
      resetHealth();
      if (statusEl) statusEl.hidden = true;
      if (copyRawBtn) copyRawBtn.classList.add("hidden");
      iframe.srcdoc = wrapGeneratedHtml(rawHtml);
      armHint();
      startWatchdog();
    }
  });

  hideBtn.addEventListener("click", () => {
    stopWatchdog();
    box.hidden = true;
    box.innerHTML = "";
  });

  if (copyRawBtn) {
    copyRawBtn.addEventListener("click", async () => {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(rawHtml);
        } else {
          const ta = document.createElement("textarea");
          ta.value = rawHtml;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        copyRawBtn.textContent = "已复制原始返回";
      } catch (e) {
        copyRawBtn.textContent = "复制失败";
      }
    });
  }

  return true;
}

