/* 外部课件导入：标题、读数清洗与记录文本（纯函数，可单测） */

export function importTitle(filename) {
  const name = String(filename == null ? "" : filename)
    .split(/[\\/]/).pop()
    .replace(/\.html?$/i, "")
    .replace(/[\s\u0000-\u001f]+/g, " ")
    .trim();
  return name.slice(0, 80) || "外部互动课件";
}

export function cleanIncoming(value, limit) {
  return String(value == null ? "" : value)
    .replace(/[<>\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit || 600);
}

export function buildImportMarkdown(record) {
  const r = record || {};
  const lines = [];
  lines.push("「" + (r.title || "外部互动课件") + "」 · " + (r.date || new Date().toLocaleDateString("zh-CN")));
  lines.push("模式：导入外部互动课件（沙箱运行）");
  if (r.prediction) lines.push("你猜：" + r.prediction);
  if (r.readout) lines.push("看到：" + r.readout);
  if (r.explain) lines.push("你的解释：" + r.explain);
  return lines.join("\n");
}
