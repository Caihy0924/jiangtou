import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { wrapGeneratedHtml } from "../js/sanitize.js";

function scriptOf() {
  const html = wrapGeneratedHtml("<p>x</p>");
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m, "bridge script missing");
  return m[1];
}

function uniform(w, h) {
  return {
    width: w == null ? 300 : w,
    height: h == null ? 150 : h,
    getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(64 * 64 * 4) }) })
  };
}

function drawn() {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = (i / 4) % 255;
  return { width: 300, height: 150, getContext: () => ({ getImageData: () => ({ data }) }) };
}

function run(env) {
  const messages = [];
  const timers = [];
  const rafs = [];
  const ctx = {
    window: { addEventListener() {} },
    document: {
      documentElement: { scrollHeight: 360 },
      body: { scrollHeight: 360 },
      querySelectorAll(sel) {
        if (sel === "canvas") return env.canvases || [];
        if (sel === "svg") return env.svgs || [];
        return [];
      }
    },
    parent: { postMessage: (m) => messages.push(m) },
    requestAnimationFrame: (cb) => { rafs.push(cb); return rafs.length; },
    setTimeout: (cb, ms) => { timers.push({ cb, ms }); return timers.length; },
    Date, Math, String, Number, Object
  };
  vm.runInNewContext(scriptOf(), ctx, { timeout: 1000 });
  if (rafs[0]) rafs[0]();
  timers.filter((t) => t.ms === 1600 || t.ms === 4500).forEach((t) => t.cb());
  return messages;
}

test("桥：空白 canvas 会报 blank", () => {
  const msgs = run({ canvases: [uniform()] });
  assert.ok(msgs.some((m) => m.type === "blank"));
  assert.ok(msgs.some((m) => m.type === "health"));
});

test("桥：画了内容的 canvas 不报 blank", () => {
  const msgs = run({ canvases: [drawn()] });
  assert.equal(msgs.some((m) => m.type === "blank"), false);
});

test("桥：0 尺寸的 canvas 视为空白", () => {
  const msgs = run({ canvases: [uniform(0, 0)] });
  assert.ok(msgs.some((m) => m.type === "blank"));
});

test("桥：纯 DOM 实验不判空", () => {
  const msgs = run({ canvases: [], svgs: [] });
  assert.equal(msgs.some((m) => m.type === "blank"), false);
});

test("桥：有图形的 SVG 不判空", () => {
  const msgs = run({ svgs: [{ querySelector: () => ({}) }] });
  assert.equal(msgs.some((m) => m.type === "blank"), false);
});
