/* 你讲我听：用户先讲，AI 只找缺口与追问 */
import { $, apiReady, el, goPage, show, state } from './shared.js';
import { callModelJSON } from './api.js';
import { FEYNMAN_SYSTEM } from './prompts.js';
import { startDynamic } from './dynamic.js';
import { composeGapQuestion, sanitizeTeachback } from './teachback-text.js';

export function openTeachback(topic) {
  topic = String(topic == null ? "" : topic).replace(/\s+/g, " ").trim().slice(0, 120);
  if (!topic) {
    $("#question").focus();
    return;
  }
  if (!apiReady()) {
    goPage("settings", true);
    $("#start-note").textContent = "你讲我听需要接口——先把 Key（兼容接口还要 Base URL）填好。";
    return;
  }
  state.teachback = { topic: topic, text: "", result: null, busy: false, error: "" };
  show("teachback");
  renderTeachback();
}

export function leaveTeachback() {
  state.teachback = null;
  show("start");
}

function renderTeachback() {
  const s = state.teachback;
  const body = $("#tb-body");
  const actions = $("#tb-actions");
  if (!s || !body || !actions) return;
  body.textContent = "";
  actions.textContent = "";

  const title = $("#tb-title");
  const sub = $("#tb-sub");
  if (title) title.textContent = "讲给我听：" + s.topic;
  if (sub) sub.textContent = "用完全不懂的人也能听懂的话讲一遍；卡住、绕开、没说清楚的地方，就是缺口。";

  if (s.result) {
    renderResult(s);
    return;
  }

  if (s.error) body.appendChild(el("p", "note tb-error", "上次检查没走通：" + s.error));
  const ta = el("textarea", "tb-input");
  ta.rows = 6;
  ta.placeholder = "比如：这个算法其实就是……";
  ta.value = s.text || "";
  body.appendChild(ta);

  const send = el("button", "btn primary", s.busy ? "正在检查……" : "让教练找缺口");
  send.type = "button";
  send.disabled = !!s.busy;
  send.addEventListener("click", () => submit(s, ta));
  actions.appendChild(send);
}

async function submit(s, ta) {
  const text = String(ta.value || "").trim();
  if (text.length < 20) {
    ta.classList.remove("shake");
    void ta.offsetWidth;
    ta.classList.add("shake");
    ta.focus();
    return;
  }
  s.text = text;
  s.error = "";
  s.busy = true;
  renderTeachback();
  try {
    const { data } = await callModelJSON(FEYNMAN_SYSTEM, JSON.stringify({ theme: s.topic, text: text }), 1500);
    if (state.teachback !== s) return;
    s.result = sanitizeTeachback(data);
    s.busy = false;
    renderTeachback();
  } catch (err) {
    if (state.teachback !== s) return;
    s.busy = false;
    s.error = String((err && err.message) || "接口错误");
    renderTeachback();
  }
}

function renderResult(s) {
  const body = $("#tb-body");
  const actions = $("#tb-actions");
  body.textContent = "";
  actions.textContent = "";
  const r = s.result;

  if (r.clarity) body.appendChild(el("p", "tb-clarity", r.clarity));
  if (r.gaps.length) {
    body.appendChild(el("p", "tb-k", "缺口"));
    const ul = el("ul", "tb-gaps");
    r.gaps.forEach((g) => ul.appendChild(el("li", null, g)));
    body.appendChild(ul);
  } else {
    body.appendChild(el("p", "note", "没找到明显缺口——讲得挺干净。"));
  }
  if (r.rewrite) {
    body.appendChild(el("p", "tb-k", "更简单的讲法"));
    body.appendChild(el("blockquote", "tb-rewrite", r.rewrite));
  }

  const go = el("button", "btn primary", r.gaps.length ? "把缺口拿去讲透" : "还是讲一遍吧");
  go.type = "button";
  go.addEventListener("click", () => {
    const q = composeGapQuestion(s.topic, r.gaps);
    state.teachback = null;
    startDynamic(q);
  });
  actions.appendChild(go);

  const again = el("button", "btn ghost", "改一改再讲");
  again.type = "button";
  again.addEventListener("click", () => {
    s.result = null;
    renderTeachback();
  });
  actions.appendChild(again);

  const home = el("button", "linkbtn", "回首页");
  home.type = "button";
  home.addEventListener("click", leaveTeachback);
  actions.appendChild(home);
}
