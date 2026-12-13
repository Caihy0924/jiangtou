/* 诊断结果 → 自由模式的问题（纯函数，可单测） */
export function composeDiagnosisQuestion(topic, weak, firm) {
  const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 40);
  const uniq = (arr) => Array.from(new Set((Array.isArray(arr) ? arr : []).map(clean).filter(Boolean))).slice(0, 6);
  const w = uniq(weak);
  const f = uniq(firm);
  const t = clean(topic) || "这个主题";
  let q = "我刚做了一组关于「" + t + "」的诊断。";
  if (w.length) {
    q += "这些点没站稳：" + w.join("；") + "。请只围绕这些薄弱点，把「" + t + "」拆成 2–4 块讲透，每块配一道敲一敲；";
  } else {
    q += "所有诊断点都答对了。请把「" + t + "」拆成 2–3 块，挑最容易糊的边界讲透；";
  }
  q += f.length
    ? "已经稳的点：" + f.join("；") + "，不要重复讲。"
    : "每块都要落到能用自己的话复述。";
  return q;
}
