/* 材料导入：把粘贴的材料交给自由模式（复用现有拆块流程） */
import { $, apiReady, goPage } from './shared.js';
import { startDynamic } from './dynamic.js';
import { composeMaterialQuestion } from './material-text.js';

export function startMaterial(text) {
  const rawText = String(text == null ? "" : text).trim();
  if (!rawText) {
    $("#question").focus();
    return;
  }
  if (!apiReady()) {
    goPage("settings", true);
    $("#start-note").textContent = "材料导入需要接口——先把 Key（兼容接口还要 Base URL）填好。";
    return;
  }
  startDynamic(composeMaterialQuestion(rawText));
}
