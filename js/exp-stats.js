/* 生成实验的本地健康指标：只存本机，没有埋点、不上传 */
const KEY = "jiangtou_exp_stats";
const FIELDS = ["cases", "mounted", "readout", "reloads", "regens", "failed", "recipes", "recipeReadouts"];

export function normalizeStats(raw) {
  const out = {};
  FIELDS.forEach((k) => {
    const n = Math.round(Number(raw && raw[k]) || 0);
    out[k] = Math.max(0, Math.min(1e9, n));
  });
  return out;
}

export function formatStats(raw) {
  const s = normalizeStats(raw);
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
  return Object.assign(s, {
    mountedRate: pct(s.mounted, s.cases),
    readoutRate: pct(s.readout, s.cases),
    recipeReadoutRate: pct(s.recipeReadouts, s.recipes),
    retryCount: s.reloads + s.regens
  });
}

export function loadStats() {
  try {
    return normalizeStats(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch (e) {
    return normalizeStats(null);
  }
}

export function bumpStat(name) {
  if (FIELDS.indexOf(name) === -1) return loadStats();
  const s = loadStats();
  s[name] += 1;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  return s;
}

export function resetStats() {
  try { localStorage.removeItem(KEY); } catch (e) {}
}
