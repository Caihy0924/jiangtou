/* 你讲我听：清洗费曼检查结果、把缺口合成开讲问题（纯函数，可单测） */
const clean = (v, n) => String(v == null ? "" : v)
  .replace(/[<>\u0000-\u001f]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .slice(0, n);

export function sanitizeTeachback(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    clarity: clean(o.clarity, 200),
    gaps: Array.isArray(o.gaps) ? o.gaps.map((g) => clean(g, 160)).filter(Boolean).slice(0, 6) : [],
    rewrite: clean(o.rewrite, 400)
  };
}

export function composeGapQuestion(topic, gaps) {
  const t = clean(topic, 60) || "这个主题";
  const list = Array.from(new Set(
    (Array.isArray(gaps) ? gaps : []).map((g) => clean(g, 100)).filter(Boolean)
  )).slice(0, 5);
  let q = "我用自己的话讲了「" + t + "」。";
  if (list.length) {
    q += "检查发现这些缺口：" + list.join("；") + "。请只围绕这些缺口拆成 2–3 块讲透，每块配一道敲一敲；";
  } else {
    q += "没有发现明显缺口。请挑最容易糊的边界，用 2 块把它讲透；";
  }
  q += "不要重复讲我已经讲清楚的部分。";
  return q;
}
