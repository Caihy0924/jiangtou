/* 实验台：导入外部单文件 HTML 课件，套上先猜 / 观察 / 解释与三段记录 */
import { wrapGeneratedHtml } from "./sanitize.js";
import { mountPredictGate } from "./exp-gate.js";
import { importTitle, cleanIncoming, buildImportMarkdown } from "./import-text.js";

const MAX_BYTES = 3 * 1024 * 1024;
const $ = (s) => document.querySelector(s);

const fileInput = $("#import-file");
const fileName = $("#import-file-name");
const paste = $("#import-paste");
const noteEl = $("#import-note");
const stage = $("#import-stage");
const titleEl = $("#import-title");
const gateHost = $("#import-gate");
const frameWrap = $("#import-frame-wrap");
const frameEl = $("#import-frame");
const readoutEl = $("#import-readout");
const explainWrap = $("#import-explain");
const explainInput = $("#import-explain-text");
const saveNote = $("#import-save-note");
const reportEl = $("#import-report");
const recordPrediction = $("#record-prediction");
const recordReadout = $("#record-readout");
const recordExplain = $("#record-explain");

let currentHtml = "";
let currentTitle = "";
let prediction = "";
let readout = "";
let record = null;
let mounted = false;
let startedAt = 0;
let lastHealthAt = 0;
let watchdog = 0;

function setNote(text) {
  noteEl.textContent = text || "";
}

function htmlTitle(html, filename) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const t = m ? cleanIncoming(m[1], 80) : "";
  return t || importTitle(filename);
}

function looksLikeHtml(html) {
  return /^\s*</.test(html) || /<html[\s>]|<body[\s>]|<!doctype\s+html/i.test(html);
}

function showReadout(text) {
  readout = cleanIncoming(text, 600);
  readoutEl.hidden = false;
  readoutEl.textContent = "读数：" + readout;
}

function startFrame() {
  if (!currentHtml) return;
  frameWrap.classList.remove("hidden");
  frameEl.style.height = "420px";
  mounted = false;
  startedAt = Date.now();
  lastHealthAt = Date.now();
  frameEl.srcdoc = wrapGeneratedHtml(currentHtml);
  clearInterval(watchdog);
  watchdog = window.setInterval(() => {
    if (!currentHtml || !frameEl.isConnected) return;
    const now = Date.now();
    if (!mounted && now - startedAt > 8000) {
      setNote("课件没有启动：可能不是完整 HTML，或者脚本被沙箱拦住了。换一个文件试试。");
    } else if (mounted && now - lastHealthAt > 5000) {
      setNote("课件画面停止响应：可以换一个文件，或让生成它的工具重新导出。");
    }
  }, 1000);
}

function start(html) {
  currentHtml = html;
  currentTitle = htmlTitle(html, fileInput.files && fileInput.files[0] ? fileInput.files[0].name : "");
  prediction = "";
  readout = "";
  record = null;
  mounted = false;
  clearInterval(watchdog);
  setNote("");
  stage.classList.remove("hidden");
  titleEl.textContent = currentTitle;
  frameWrap.classList.add("hidden");
  frameEl.srcdoc = "about:blank";
  readoutEl.hidden = true;
  readoutEl.textContent = "";
  explainWrap.classList.add("hidden");
  explainInput.value = "";
  saveNote.hidden = true;
  reportEl.classList.add("hidden");
  gateHost.textContent = "";

  mountPredictGate(gateHost, {
    question: "这个课件里改变一个量，会发生什么？",
    options: []
  }, {
    onCommit(value) {
      prediction = value;
      explainWrap.classList.remove("hidden");
      startFrame();
    }
  });
  stage.scrollIntoView({ behavior: "smooth", block: "start" });
}

window.addEventListener("message", (event) => {
  if (!frameEl || event.source !== frameEl.contentWindow) return;
  const data = event.data || {};
  if (data.source !== "jiangtou-experiment") return;

  if (data.type === "readout") {
    const label = cleanIncoming(data.label, 80);
    const summary = cleanIncoming(data.summary, 600);
    const explain = cleanIncoming(data.explain, 600);
    showReadout([label, summary].filter(Boolean).join(" · ") || explain || "课件回传了一条空读数");
  } else if (data.type === "health") {
    mounted = true;
    lastHealthAt = Date.now();
  } else if (data.type === "error") {
    setNote("课件脚本报错：" + cleanIncoming(data.message, 120));
  } else if (data.type === "blank") {
    setNote("课件画面是空的：换一个文件，或让生成它的工具重新导出。");
  } else if (data.type === "height") {
    const h = Math.max(260, Math.min(760, Math.round(Number(data.height) || 420)));
    frameEl.style.height = h + "px";
  }
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files && fileInput.files[0];
  if (!file) return;
  fileName.textContent = file.name;
  if (file.size > MAX_BYTES) {
    setNote("文件超过 3 MB，先删掉一些内嵌资源再试。");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    paste.value = String(reader.result || "");
    setNote("文件已读入，点「载入课件」。");
  };
  reader.onerror = () => setNote("文件读取失败。");
  reader.readAsText(file);
});

$("#btn-import").addEventListener("click", () => {
  const html = paste.value.trim();
  if (!html) {
    setNote("先选一个 HTML 文件，或把单文件 HTML 粘贴到上面。");
    return;
  }
  if (html.length > MAX_BYTES) {
    setNote("内容超过 3 MB，先删掉一些内嵌资源再试。");
    return;
  }
  if (!looksLikeHtml(html)) {
    setNote("这看起来不是 HTML：请选择或粘贴一份完整的单文件 HTML。");
    return;
  }
  start(html);
});

$("#btn-import-reset").addEventListener("click", () => {
  currentHtml = "";
  currentTitle = "";
  prediction = "";
  readout = "";
  record = null;
  clearInterval(watchdog);
  frameEl.srcdoc = "about:blank";
  stage.classList.add("hidden");
  reportEl.classList.add("hidden");
  setNote("");
  paste.value = "";
  fileInput.value = "";
  fileName.textContent = "没有选择文件";
});

$("#btn-import-record").addEventListener("click", () => {
  const text = explainInput.value.trim();
  if (text.length < 6) {
    saveNote.hidden = false;
    saveNote.textContent = "再写完整一点（至少 6 个字）";
    explainInput.focus();
    return;
  }
  record = {
    title: currentTitle,
    date: new Date().toLocaleDateString("zh-CN"),
    prediction: prediction,
    readout: readout,
    explain: text
  };
  recordPrediction.textContent = prediction || "（没有记下猜测）";
  recordReadout.textContent = readout || "（课件没有回传自动读数；观察写在解释里）";
  recordExplain.textContent = text;
  reportEl.classList.remove("hidden");
  saveNote.hidden = false;
  saveNote.textContent = "已生成，可复制或下载。";
  reportEl.scrollIntoView({ behavior: "smooth", block: "start" });
});

$("#btn-import-copy").addEventListener("click", async () => {
  if (!record) return;
  const text = buildImportMarkdown(record);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    saveNote.hidden = false;
    saveNote.textContent = "记录已复制。";
  } catch (e) {
    saveNote.hidden = false;
    saveNote.textContent = "复制失败，可以手动选中记录。";
  }
});

$("#btn-import-download").addEventListener("click", () => {
  if (!record) return;
  const text = buildImportMarkdown(record);
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "讲透-导入实验-" + record.date.replace(/\//g, "-") + ".md";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
