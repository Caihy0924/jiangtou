// 批量检查实验夹具：node dev/check-fixtures.js
// 只走纯函数（解析 / 清洗 / CSP 与读数桥注入），不需要接口和浏览器。
const fs = require("fs");
const path = require("path");

(async () => {
  const { parseExperimentResponse, wrapGeneratedHtml } = await import("../js/sanitize.js");
  const index = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "index.json"), "utf8"));
  const fixtures = Array.isArray(index.fixtures) ? index.fixtures : [];

  let failed = 0;

  for (const f of fixtures) {
    const html = fs.readFileSync(path.join(__dirname, "fixtures", f.file), "utf8").trim();
    const raw = JSON.stringify(f.meta) + "\n---HTML---\n" + html + "\n---END---";
    const parsed = parseExperimentResponse(raw);
    const p = parsed.spec && parsed.spec.params;
    if (!p) {
      console.log("[FAIL] " + f.file + "  " + (parsed.error || "没有解析出实验"));
      failed += 1;
      continue;
    }
    const wrapped = wrapGeneratedHtml(p.html);
    const hasBridge = /jiangtouReadout/.test(wrapped);
    const hasCsp = /Content-Security-Policy/.test(wrapped);
    const ok = hasBridge && hasCsp;
    console.log(
      "[" + (ok ? "ok" : "FAIL") + "] " + f.file +
      "  title=" + p.title +
      "  form=" + (p.form || "-") +
      "  height=" + p.height +
      "  bytes=" + p.html.length +
      (ok ? "" : "  (读数桥=" + hasBridge + "，CSP=" + hasCsp + ")")
    );
    if (!ok) failed += 1;
  }

  // 坏返回必须给出 error，而不是悄悄渲染
  const bad = parseExperimentResponse("这不是一份实验，只是一段普通文本。");
  if (bad.error && !bad.spec) {
    console.log("[ok] 坏返回被拒绝：" + bad.error);
  } else {
    console.log("[FAIL] 坏返回没有被拒绝");
    failed += 1;
  }

  // 配方 JSON 必须被识别为 recipe
  const recipe = parseExperimentResponse(JSON.stringify({
    needed: true,
    kind: "slider-bars",
    title: "配方检查",
    slider: { label: "月薪", min: 0, max: 10, step: 1, value: 5, unit: "元" },
    bars: [{ label: "A", base: 0, per: 1 }, { label: "B", base: 10, per: -1 }],
    conclusion: "…"
  }));
  if (recipe.spec && recipe.spec.type === "recipe" && recipe.spec.params.kind === "slider-bars") {
    console.log("[ok] 配方解析：slider-bars");
  } else {
    console.log("[FAIL] 配方没有被识别");
    failed += 1;
  }

  console.log(failed ? "有 " + failed + " 项失败" : "全部夹具通过");
  process.exit(failed ? 1 : 0);
})();
