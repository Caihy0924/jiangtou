/* 模型调用与教练/出题系统提示拼装 */
import { DEFAULT_QUIZ_RULES, flagsNote, state } from './shared.js';
import { QUIZ_SYSTEM } from './prompts.js';
import { parseJSONLoose } from './sanitize.js';

export function coachSystem(base) {
  const persona = (state.cfg.persona || "").trim();
  const rules = (state.cfg.answerRules || "").trim();
  let out = base;
  if (persona) out += "\n\n【教练人设】\n" + persona;
  if (rules) out += "\n\n【回答规则（优先遵守）】\n" + rules;
  return out;
}

export function quizSystem(base) {
  const rules = (state.cfg.quizRules || "").trim() || DEFAULT_QUIZ_RULES;
  return (base || QUIZ_SYSTEM) + "\n\n【出题规则（优先遵守）】\n" + rules;
}

export async function callModel(system, userText, cfg, maxTokens) {
  system = String(system || "") + flagsNote();
  const mt = maxTokens || 4000;
  const model = (cfg.model || "").trim();

  if (cfg.provider === "compat") {
    const base = (cfg.baseUrl || "").trim().replace(/\/+$/, "");
    if (!base) throw new Error("还没填 Base URL");
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": "Bearer " + cfg.apiKey
      },
      body: JSON.stringify({
        model: model || "deepseek-chat",
        messages: [
          { role: "system", content: system },
          { role: "user", content: userText }
        ],
        max_tokens: mt
      })
    });
    if (!res.ok) {
      let msg = "HTTP " + res.status;
      try {
        const j = await res.json();
        if (j && j.error && (j.error.message || j.error.code)) {
          msg = j.error.message || j.error.code;
        }
      } catch (e) { /* 保持默认信息 */ }
      throw new Error(msg);
    }
    const data = await res.json();
    const choice = data && data.choices && data.choices[0];
    let content = choice && choice.message ? choice.message.content : "";
    if (Array.isArray(content)) {
      content = content.map((p) => (typeof p === "string" ? p : (p && p.text) || "")).join("");
    }
    const text = String(content || "").trim();
    if (!text) {
      const fin = choice && choice.finish_reason ? "（finish_reason=" + choice.finish_reason + "）" : "";
      const reasoning = choice && choice.message
        ? (choice.message.reasoning_content || choice.message.reasoning || "")
        : "";
      const hint = reasoning ? "；模型似乎把 token 花在推理内容上" : "";
      throw new Error("接口返回了空内容" + fin + "，可能输出被截断或模型拒答" + hint);
    }
    const u = data.usage || {};
    return {
      text: text,
      usage: { input_tokens: u.prompt_tokens || 0, output_tokens: u.completion_tokens || 0 }
    };
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-beta": "server-side-fallback-2026-07-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({
      model: model || "claude-opus-5-5",
      max_tokens: mt,
      fallbacks: "default",
      system: system,
      messages: [{ role: "user", content: userText }]
    })
  });
  if (!res.ok) {
    let msg = "HTTP " + res.status;
    try {
      const j = await res.json();
      if (j && j.error && j.error.message) msg = j.error.message;
    } catch (e) { /* 保持默认信息 */ }
    throw new Error(msg);
  }
  const data = await res.json();
  if (data.stop_reason === "refusal") {
    throw new Error("这个请求被安全策略拦下了，换个问法试试。");
  }
  const text = (data.content || [])
    .filter((blk) => blk.type === "text")
    .map((blk) => blk.text)
    .join("")
    .trim();
  if (!text) {
    throw new Error("接口返回了空内容，可能被安全策略拦截或输出被截断");
  }
  return { text: text, usage: data.usage || {} };
}

export async function callModelJSON(system, payload, maxTokens) {
  const usage = { input_tokens: 0, output_tokens: 0 };

  async function attempt(userText) {
    const resp = await callModel(system, userText, state.cfg, maxTokens);
    usage.input_tokens += resp.usage.input_tokens || 0;
    usage.output_tokens += resp.usage.output_tokens || 0;
    return resp.text;
  }

  const nudged = payload + "\n\n重要：只输出一个 JSON 对象，不要输出任何解释、前后缀或代码块标记。";

  try {
    return { data: parseJSONLoose(await attempt(payload)), usage: usage };
  } catch (e1) {
    try {
      return { data: parseJSONLoose(await attempt(nudged)), usage: usage };
    } catch (e2) {
      const reason = e2 && e2.message ? e2.message : "未知原因";
      throw new Error("这一步接口没有给出可用的结果（" + reason + "）。点「再试一次」；如果反复这样，换一个模型试试。");
    }
  }
}

