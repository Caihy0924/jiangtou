/* 材料导入：把粘贴的材料合成自由模式的问题（纯函数，可单测） */
const DEFAULT_MAX = 12000;

export function composeMaterialQuestion(text, maxChars) {
  const max = Number(maxChars) > 0 ? Math.round(Number(maxChars)) : DEFAULT_MAX;
  const rawText = String(text == null ? "" : text).trim();
  if (!rawText) return "";
  const cut = rawText.length > max;
  return "我有一份学习材料" + (cut ? "（太长，只发前 " + max + " 个字符）" : "") +
    "。请以这份材料为基础：先用两三句话点出它的核心脉络，再把它拆成 2–4 块讲透；每块配一道敲一敲，合适时现场生成实验。不要复述全文。材料如下：\n\n" +
    rawText.slice(0, max);
}
