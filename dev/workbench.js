/* 实验工坊：粘贴模型返回 → 同一套解析 / 清洗 / 沙箱渲染 / 读数桥 */
import { parseExperimentResponse } from "../js/sanitize.js";
import { renderGeneratedExperiment } from "../js/experiments.js";
import { renderRecipe } from "../js/recipes.js";
import { formatStats, loadStats } from "../js/exp-stats.js";

const $ = (s) => document.querySelector(s);
const rawInput = $("#raw");
const report = $("#report");
const box = $("#render-box");

let fixtureIndex = [];

async function loadIndex() {
  try {
    const res = await fetch("fixtures/index.json");
    const data = await res.json();
    fixtureIndex = Array.isArray(data.fixtures) ? data.fixtures : [];
  } catch (e) {
    fixtureIndex = [];
  }
}

async function loadFixture(id) {
  const f = fixtureIndex.find((x) => x.id === id);
  if (!f) return;
  const res = await fetch("fixtures/" + f.file);
  const html = (await res.text()).trim();
  rawInput.value = JSON.stringify(f.meta) + "\n---HTML---\n" + html + "\n---END---";
  render();
}

const BAD = "这不是一份实验，只是一段普通文本。";

const RECIPE_SAMPLE = JSON.stringify({
  needed: true,
  kind: "slider-bars",
  title: "工资与机会成本",
  form: "滑杆＋条形",
  slider: { label: "去上班的月薪", min: 3000, max: 15000, step: 500, value: 8000, unit: "元" },
  bars: [
    { label: "账面利润", base: 10000, per: 0 },
    { label: "机会成本", base: 0, per: 1 },
    { label: "经济利润", base: 10000, per: -1 }
  ],
  predict: { question: "把月薪调高，经济利润会…", options: ["变高", "变低", "不变"] },
  conclusion: "工资越高，机会成本越大，经济利润越小。"
}, null, 0);

const SIM_SAMPLE = JSON.stringify({
  needed: true,
  kind: "sim",
  title: "热水为什么先快后慢地变凉",
  form: "实时模拟",
  vars: [
    { key: "k", label: "散热系数", min: 0.01, max: 0.2, step: 0.001, value: 0.06, unit: "/秒" },
    { key: "room", label: "室温", min: 10, max: 30, step: 0.5, value: 22, unit: "℃" }
  ],
  state: [{ key: "T", label: "水温", init: 90 }],
  dt: 0.05,
  window: 60,
  rules: ["T = T - k*(T - room)*dt"],
  readouts: [
    { label: "水温", expr: "T", unit: "℃", decimals: 1 },
    { label: "和室温差", expr: "T - room", unit: "℃", decimals: 1 }
  ],
  predict: { question: "把散热系数调大，水温会…", options: ["降得更快", "降得更慢", "不变"] },
  conclusion: "温差越大散热越快，所以水温先掉得猛，越接近室温越慢。"
}, null, 0);

const MUSIC_SAMPLE = JSON.stringify({
  needed: true,
  kind: "music",
  title: "大三度为什么听起来更亮",
  form: "旋律与音阶",
  tempo: 120,
  patterns: [
    { label: "大三度", notes: ["C4", "E4"] },
    { label: "小三度", notes: ["C4", "Eb4"] }
  ],
  predict: { question: "哪一段听起来更亮？", options: ["大三度", "小三度"] },
  conclusion: "大三度的频率比更接近简单的整数比，听起来更协和、更亮。"
}, null, 0);

const CHEM_SAMPLE = JSON.stringify({
  needed: true,
  kind: "chem",
  title: "铁为什么会生锈",
  form: "反应示意",
  reactants: [
    { formula: "Fe", name: "铁", coef: 4, color: "#8a8f98" },
    { formula: "O2", name: "氧气", coef: 3, color: "#7fa6b8" }
  ],
  products: [{ formula: "Fe2O3", name: "氧化铁", coef: 2, color: "#b4552d" }],
  condition: "潮湿空气",
  type: "oxidation",
  energy: "exo",
  phenomenon: "表面变成红褐色",
  temp: 25,
  predict: { question: "温度升高，生锈会…", options: ["更快", "更慢", "不变"] },
  conclusion: "铁和氧气在潮湿环境里慢慢变成氧化铁；温度升高，反应更快。"
}, null, 0);

const DIAGRAM_SAMPLE = JSON.stringify({
  needed: true,
  kind: "diagram",
  title: "细胞的能量从哪来",
  form: "图示",
  viewBox: [100, 60],
  shapes: [
    { type: "rect", x: 6, y: 6, w: 88, h: 48, fill: "#20201e", stroke: "#d97757", label: "细胞" },
    { type: "circle", cx: 32, cy: 30, r: 9, fill: "#7fa6b8", label: "线粒体" },
    { type: "arrow", x1: 45, y1: 30, x2: 70, y2: 30, label: "供能" },
    { type: "text", x: 82, y: 30, text: "ATP" }
  ],
  predict: { question: "哪个结构负责供能？", options: ["细胞核", "线粒体", "细胞膜"] },
  conclusion: "线粒体把营养里的能量转成 ATP。"
}, null, 0);

const TRACE_SAMPLE = JSON.stringify({
  needed: true,
  kind: "trace",
  title: "二分查找为什么每次砍一半",
  form: "算法追踪",
  input: "a=[1,3,5,7,9,11,13,15]，target=11",
  code: ["l = 0; r = 7", "while (l <= r) {", "  mid = (l + r) / 2", "  if (a[mid] < target) l = mid + 1;", "  else if (a[mid] > target) r = mid - 1;", "  else return mid", "}"],
  steps: [
    { line: 1, state: { l: 0, r: 7 }, note: "区间是整个数组" },
    { line: 3, state: { l: 0, r: 7, mid: 3 }, note: "先看中间 7" },
    { line: 4, state: { l: 4, r: 7 }, note: "7 比 11 小，砍掉左半" },
    { line: 3, state: { l: 4, r: 7, mid: 5 }, note: "新中间是 11" },
    { line: 6, state: { l: 4, r: 7, mid: 5 }, note: "找到了" }
  ],
  predict: { question: "最多几步能找到 11？", options: ["1 步", "2–3 步", "7 步"] },
  conclusion: "每次把区间砍一半，8 个元素最多 3 步。"
}, null, 0);

function render() {
  box.textContent = "";
  const started = performance.now();
  const parsed = parseExperimentResponse(rawInput.value);
  const ms = (performance.now() - started).toFixed(1);

  const lines = [];
  lines.push("needed = " + parsed.needed + (parsed.reason ? " ｜ reason = " + parsed.reason : ""));
  if (parsed.error) lines.push("error = " + parsed.error);

  if (parsed.spec) {
    const p = parsed.spec.params;
    lines.push("type = " + parsed.spec.type);
    lines.push("title = " + p.title);
    lines.push("form = " + (p.form || "(空)") + (p.kind ? "    kind = " + p.kind : ""));
    lines.push("tags = " + (p.tags && p.tags.length ? p.tags.join(" / ") : "(空)"));
    if (p.goal) lines.push("goal = " + p.goal);
    if (p.reading) lines.push("reading = " + p.reading);
    if (parsed.spec.type === "generated") {
      lines.push("height = " + p.height + "    html = " + p.html.length + " 字符");
    }
  }
  lines.push("parse = " + ms + " ms");

  report.hidden = false;
  report.textContent = lines.join("\n");
  if (!parsed.spec) return;

  const meta = { blockKey: "workbench", blockTitle: "工坊" };
  if (parsed.spec.type === "recipe") {
    renderRecipe(parsed.spec, box, meta);
    report.textContent += "\n渲染 = 配方组件（页内，无沙箱）";
    return;
  }

  renderGeneratedExperiment(parsed.spec, box, meta);

  const iframe = box.querySelector("iframe");
  report.textContent += "\nsandbox = " + (iframe ? iframe.getAttribute("sandbox") : "(缺少 iframe)");
  report.textContent += "\n读数桥 = " + (iframe && /jiangtouReadout/.test(iframe.srcdoc || "") ? "已注入" : "未注入");
}

$("#btn-render").addEventListener("click", render);
$("#btn-cost").addEventListener("click", () => loadFixture("cost"));
$("#btn-solar").addEventListener("click", () => loadFixture("solar"));
$("#btn-recipe").addEventListener("click", () => {
  rawInput.value = RECIPE_SAMPLE;
  render();
});
$("#btn-sim").addEventListener("click", () => {
  rawInput.value = SIM_SAMPLE;
  render();
});
$("#btn-music").addEventListener("click", () => {
  rawInput.value = MUSIC_SAMPLE;
  render();
});
$("#btn-chem").addEventListener("click", () => {
  rawInput.value = CHEM_SAMPLE;
  render();
});
$("#btn-diagram").addEventListener("click", () => {
  rawInput.value = DIAGRAM_SAMPLE;
  render();
});
$("#btn-trace").addEventListener("click", () => {
  rawInput.value = TRACE_SAMPLE;
  render();
});
$("#btn-blank").addEventListener("click", () => {
  rawInput.value = '<div style="height:100px"></div><canvas id="c" style="width:100%;height:200px"></canvas><input type="range" min="0" max="10" value="5">';
  render();
});
$("#btn-bad").addEventListener("click", () => {
  rawInput.value = BAD;
  render();
});

function refreshStats() {
  const el = document.getElementById("wb-stats");
  if (!el) return;
  const s = loadStats();
  const f = formatStats(s);
  el.textContent = "本机指标：生成 " + s.cases + " 次 · 挂载 " + f.mountedRate + "% · 读数 " +
    f.readoutRate + "% · 自动重载 " + s.reloads + " · 自动重做 " + s.regens + " · 失败 " + s.failed +
    " ｜ 配方 " + s.recipes + " 次 · 读数 " + f.recipeReadoutRate + "%";
}

setInterval(refreshStats, 2000);
refreshStats();

loadIndex().then(() => loadFixture("solar"));
