/* 复习队列：间隔重测的存取与调度（纯函数可单测，storage 调用都有兜底） */
const KEY = "jiangtou_review";
export const REVIEW_STEPS = [0, 1, 3, 7, 14]; // 天：新点现在到期；答稳一档，就按下一档顺延
const MAX_ITEMS = 40;
const DAY = 24 * 60 * 60 * 1000;

const clean = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);

function loadRaw() {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; }
}

function saveQueue(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ITEMS))); } catch (e) {}
}

export function reviewKey(topic, point) {
  return clean(topic, 80) + "｜" + clean(point, 80);
}

export function normalizeQueue(raw, now) {
  const t = Number(now) || Date.now();
  const out = [];
  const seen = new Set();
  (Array.isArray(raw) ? raw : []).forEach((r) => {
    if (!r || typeof r !== "object") return;
    const point = clean(r.point, 120);
    if (!point) return;
    const topic = clean(r.topic, 80);
    const id = clean(r.id, 160) || reviewKey(topic, point);
    if (seen.has(id)) return;
    seen.add(id);
    out.push({
      id: id,
      topic: topic,
      point: point,
      why: clean(r.why, 200),
      step: Math.max(0, Math.min(REVIEW_STEPS.length - 1, Math.round(Number(r.step) || 0))),
      due: Math.max(0, Number(r.due) || 0) || t,
      lapses: Math.max(0, Math.min(99, Math.round(Number(r.lapses) || 0))),
      at: Number(r.at) || t,
      last: Number(r.last) || 0
    });
  });
  return out.slice(0, MAX_ITEMS);
}

export function splitShaky(s) {
  const text = clean(s, 220);
  const i = text.indexOf("：");
  if (i < 0) return { point: text.slice(0, 120), why: "" };
  return { point: clean(text.slice(0, i), 120), why: clean(text.slice(i + 1), 200) };
}

export function mergeShaky(list, topic, shaky, now) {
  const t = Number(now) || Date.now();
  const out = (Array.isArray(list) ? list : []).map((it) => Object.assign({}, it));
  (Array.isArray(shaky) ? shaky : []).forEach((s) => {
    const { point, why } = splitShaky(s);
    if (!point) return;
    const id = reviewKey(topic, point);
    const found = out.find((it) => it.id === id);
    if (found) {
      found.last = t;
      if (why) found.why = why;
      return;
    }
    out.unshift({
      id: id,
      topic: clean(topic, 80),
      point: point,
      why: why,
      step: 0,
      due: t,
      lapses: 0,
      at: t,
      last: t
    });
  });
  return out.slice(0, MAX_ITEMS);
}

export function filterDue(list, now) {
  const t = Number(now) || Date.now();
  return (Array.isArray(list) ? list : [])
    .filter((it) => it && it.due <= t)
    .sort((a, b) => a.due - b.due || b.at - a.at);
}

export function applyGrade(list, results, now) {
  const t = Number(now) || Date.now();
  const out = (Array.isArray(list) ? list : []).map((it) => Object.assign({}, it));
  const summary = [];
  (Array.isArray(results) ? results : []).forEach((r) => {
    if (!r || !r.id) return;
    const it = out.find((x) => x.id === r.id);
    if (!it) return;
    it.last = t;
    if (r.ok) {
      it.step = Math.min(REVIEW_STEPS.length - 1, (it.step || 0) + 1);
      it.due = t + REVIEW_STEPS[it.step] * DAY;
    } else {
      it.lapses = (it.lapses || 0) + 1;
      it.step = 0;
      it.due = t + DAY;
    }
    summary.push({ id: it.id, ok: !!r.ok, point: it.point, topic: it.topic, step: it.step, due: it.due });
  });
  return { list: out, summary: summary };
}

export function dueLabel(due, now) {
  const t = Number(now) || Date.now();
  const diff = Number(due) - t;
  if (diff <= 0) return "现在";
  const days = Math.max(1, Math.round(diff / DAY));
  return days === 1 ? "明天" : days + " 天后";
}

/* ---------- 带存储的薄封装 ---------- */

export function loadQueue(now) {
  return normalizeQueue(loadRaw(), now);
}

export function addShakyPoints(topic, shaky, now) {
  const t = Number(now) || Date.now();
  const next = mergeShaky(normalizeQueue(loadRaw(), t), topic, shaky, t);
  saveQueue(next);
  return next;
}

export function dueReview(now) {
  const t = Number(now) || Date.now();
  return filterDue(normalizeQueue(loadRaw(), t), t);
}

export function gradeReview(results, now) {
  const t = Number(now) || Date.now();
  const { list, summary } = applyGrade(normalizeQueue(loadRaw(), t), results, t);
  saveQueue(list);
  return summary;
}

export function postponeReview(ids, now) {
  const t = Number(now) || Date.now();
  const set = new Set((Array.isArray(ids) ? ids : []).map(String));
  const list = normalizeQueue(loadRaw(), t);
  list.forEach((it) => { if (set.has(it.id)) it.due = t + DAY; });
  saveQueue(list);
  return list;
}
