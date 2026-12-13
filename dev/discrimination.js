/* 判别性基准：每个实验能否让「错误说法」和读数/画面产生矛盾
 * 用法：node dev/discrimination.js [--json]
 */
import fs from "node:fs";
import { sanitizeRecipe } from "../js/sanitize.js";
import { createSimEngine } from "../js/sim.js";
import { freqOfMidi } from "../js/music.js";

const data = JSON.parse(fs.readFileSync(new URL("./benchmark/cases.json", import.meta.url), "utf8"));
const cases = Array.isArray(data.cases) ? data.cases : [];
const asJson = process.argv.includes("--json");

const round = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
const pct = (v) => Math.round(v * 100) + "%";

function fail(evidence) {
  return { ok: false, evidence: evidence };
}

function runCase(c) {
  const spec = sanitizeRecipe(c.spec);
  if (!spec) return fail("清洗失败：配方不合法");
  const p = spec.params;
  const a = c.assert || {};

  if (a.type === "bar-direction") {
    const bar = (p.bars || []).find((b) => b.label === a.bar);
    if (!bar) return fail("找不到条形：" + a.bar);
    const lo = bar.base + bar.per * p.slider.min;
    const hi = bar.base + bar.per * p.slider.max;
    const ok = a.direction === "down" ? hi < lo : hi > lo;
    return { ok: ok, evidence: a.bar + "：" + round(lo) + " → " + round(hi) };
  }

  if (a.type === "sim-direction") {
    const engine = createSimEngine(p);
    const before = engine.state()[a.state];
    let ok = true;
    for (let i = 0; i < (a.steps || 200); i++) {
      if (!engine.step()) { ok = false; break; }
    }
    const after = engine.state()[a.state];
    const dir = after < before ? "down" : after > before ? "up" : "flat";
    return { ok: ok && dir === a.direction, evidence: a.state + "：" + round(before) + " → " + round(after) };
  }

  if (a.type === "chem-rate") {
    const cold = a.temps[0];
    const hot = a.temps[1];
    const seconds = a.seconds || 10;
    const conv = (t) => 1 - Math.exp(-(0.01 + (t / 100) * 0.2) * seconds);
    const c = conv(cold);
    const h = conv(hot);
    return {
      ok: h > c,
      evidence: cold + "℃ 转化 " + pct(c) + " ／ " + hot + "℃ 转化 " + pct(h) + "（" + seconds + " 秒）"
    };
  }

  if (a.type === "music-ratio") {
    const pat = p.patterns[a.pattern];
    const cmp = p.patterns[a.comparePattern];
    if (!pat || !cmp) return fail("旋律段缺失");
    const ratioOf = (notes) => (notes && notes.length >= 2
      ? freqOfMidi(notes[1].midi) / freqOfMidi(notes[0].midi)
      : NaN);
    const r = ratioOf(pat.notes);
    const rc = ratioOf(cmp.notes);
    const target = a.ratio.split(":").map(Number);
    const tr = target[0] / target[1];
    const dev = Math.abs(r - tr);
    const devC = Math.abs(rc - tr);
    return {
      ok: dev < devC,
      evidence: pat.label + " 比值 " + r.toFixed(3) + "（偏差 " + dev.toFixed(3) + "）／ " +
        cmp.label + " 比值 " + rc.toFixed(3) + "（偏差 " + devC.toFixed(3) + "）"
    };
  }

  if (a.type === "diagram-label") {
    const labels = (p.shapes || []).map((s) => s.label).filter(Boolean);
    const has = labels.some((l) => l.includes(a.label));
    const missingWrong = !a.notLabel || !labels.some((l) => l.includes(a.notLabel));
    return { ok: has && missingWrong, evidence: "图中标注：" + labels.join(" / ") };
  }

  if (a.type === "trace-steps") {
    const n = p.steps.length;
    return {
      ok: n <= a.max,
      evidence: "共 " + n + " 步（阈值 ≤ " + a.max + "），行号 " + p.steps.map((s) => s.line).join("→")
    };
  }

  if (a.type === "ab-sign") {
    const pos = p[a.positive];
    const neg = p[a.negative];
    if (!pos || !neg) return fail("A/B 缺失");
    return {
      ok: pos.value > 0 && neg.value < 0,
      evidence: pos.label + " " + pos.value + " ／ " + neg.label + " " + neg.value
    };
  }

  return fail("未知断言类型：" + a.type);
}

const results = cases.map((c) => {
  const r = runCase(c);
  return { id: c.id, topic: c.topic, kind: c.kind, wrong: c.wrong, ok: r.ok, evidence: r.evidence };
});

if (asJson) {
  console.log(JSON.stringify({ total: results.length, passed: results.filter((r) => r.ok).length, results }, null, 2));
} else {
  console.log("判别性基准 · " + results.length + " 个案例\n");
  results.forEach((r) => {
    console.log((r.ok ? "[通过] " : "[未过] ") + r.topic + "（" + r.kind + "）");
    console.log("       错误说法：" + r.wrong);
    console.log("       证据：" + r.evidence + "\n");
  });
  const passed = results.filter((r) => r.ok).length;
  console.log(passed + " / " + results.length + " 通过");
}

if (results.some((r) => !r.ok)) process.exitCode = 1;
