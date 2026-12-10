/* 收藏的好实验：本机 localStorage，最多 6 个；生成时按标签/主题挑 1-2 个当结构参考 */
const LAB_KEY = "jiangtou_lab";
const MAX_ENTRIES = 6;
const MAX_HTML = 7000;

export function loadLab() {
  try {
    const list = JSON.parse(localStorage.getItem(LAB_KEY) || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((e) => e && e.title).slice(0, MAX_ENTRIES);
  } catch (e) {
    return [];
  }
}

export function saveLabExperiment(entry) {
  const src = entry || {};
  const title = String(src.title || "").trim().slice(0, 80);
  if (!title) return null;
  const html = String(src.html || "");
  const item = {
    id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    at: Date.now(),
    title: title,
    form: String(src.form || "").slice(0, 40),
    tags: Array.isArray(src.tags) ? src.tags.map(String).slice(0, 4) : [],
    question: String(src.question || "").slice(0, 200),
    blockTitle: String(src.blockTitle || "").slice(0, 80),
    html: html.slice(0, MAX_HTML),
    excerpt: html.length > MAX_HTML
  };
  const list = loadLab().filter((x) => !(x.title === item.title && x.form === item.form));
  list.unshift(item);
  try {
    localStorage.setItem(LAB_KEY, JSON.stringify(list.slice(0, MAX_ENTRIES)));
  } catch (e) {
    return null;
  }
  return item;
}

export function removeLabEntry(list, id) {
  const key = String(id || "");
  return (Array.isArray(list) ? list : []).filter((e) => e && e.id !== key);
}

export function removeLabExperiment(id) {
  const key = String(id || "");
  if (!key) return false;
  const list = removeLabEntry(loadLab(), key);
  try {
    localStorage.setItem(LAB_KEY, JSON.stringify(list));
  } catch (e) {
    return false;
  }
  return true;
}

export function selectLabExamples(list, text, max) {
  const q = String(text || "").toLowerCase();
  return (Array.isArray(list) ? list : [])
    .map((e) => {
      let score = 0;
      (e.tags || []).forEach((t) => {
        const tag = String(t || "").toLowerCase();
        if (tag && q.includes(tag)) score += 3;
      });
      if (e.title && q.includes(String(e.title).toLowerCase())) score += 2;
      return { e: e, score: score };
    })
    .sort((a, b) => b.score - a.score || (b.e.at || 0) - (a.e.at || 0))
    .slice(0, max || 2)
    .map((x) => x.e);
}
