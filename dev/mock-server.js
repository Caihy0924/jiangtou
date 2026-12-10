// 无 Key 的自由模式测试服务：OpenAI 兼容 /v1/chat/completions
// 用法：node dev/mock-server.js  -> http://127.0.0.1:9137/v1
// 在讲透「设定」里：接口类型 = OpenAI 兼容，Base URL = http://127.0.0.1:9137/v1，
// API Key 随便填一个非空值，模型填 mock。
const http = require("http");

const PORT = 9137;

const EXPERIMENT_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html,body{margin:0;height:100%;background:#141413;color:#faf9f5;font-family:Bahnschrift,"Microsoft YaHei",sans-serif}
  .wrap{padding:16px 18px;box-sizing:border-box;height:100%;display:flex;flex-direction:column;gap:10px}
  .k{font-size:10px;letter-spacing:.18em;color:rgba(250,249,245,.5)}
  .row{display:flex;align-items:center;gap:10px;font-size:12.5px;color:rgba(250,249,245,.8)}
  input[type=range]{flex:1;accent-color:#d97757;height:2px}
  output{min-width:70px;text-align:right;color:#d97757;font-weight:700}
  .bars{display:grid;gap:8px;margin-top:2px}
  .bar{display:grid;grid-template-columns:86px 1fr 86px;align-items:center;gap:8px;font-size:11.5px;color:rgba(250,249,245,.7)}
  .track{height:14px;background:rgba(250,249,245,.07);position:relative;overflow:hidden}
  .fill{position:absolute;inset:0 auto 0 0;width:0;background:#d97757;transition:width .18s ease}
  .fill.cool{background:rgba(250,249,245,.35)}
  .val{text-align:right;font-variant-numeric:tabular-nums;color:#faf9f5}
  .readout{display:flex;justify-content:space-between;gap:10px;border-top:1px solid rgba(250,249,245,.12);border-bottom:1px solid rgba(250,249,245,.12);padding:8px 0;font-size:11.5px;color:rgba(250,249,245,.65)}
  .readout b{color:#faf9f5;font-weight:700}
  .concl{margin:0;font-size:12.5px;line-height:1.6;color:rgba(250,249,245,.8);border-left:2px solid #d97757;padding-left:9px}
</style>
</head>
<body>
<div class="wrap">
  <div class="k">机会成本 · OPPORTUNITY COST</div>
  <div class="row">
    <span>去上班的月薪</span>
    <input id="salary" type="range" min="3000" max="15000" step="500" value="8000">
    <output id="sv">8000 元</output>
  </div>
  <div class="bars">
    <div class="bar"><span>会计利润</span><div class="track"><div class="fill cool" id="accBar"></div></div><span class="val">10000 元</span></div>
    <div class="bar"><span>机会成本</span><div class="track"><div class="fill" id="oppBar"></div></div><span class="val" id="oppVal">8000 元</span></div>
    <div class="bar"><span>经济利润</span><div class="track"><div class="fill" id="ecoBar"></div></div><span class="val" id="ecoVal">2000 元</span></div>
  </div>
  <div class="readout"><span>账面赚 <b>10000</b> 元</span><span>放弃的工资 <b id="rOpp">8000</b> 元</span><span>真实多赚 <b id="rEco">2000</b> 元</span></div>
  <p class="concl" id="concl"></p>
</div>
<script>
  var salary = document.getElementById('salary');
  var sv = document.getElementById('sv');
  var oppBar = document.getElementById('oppBar');
  var ecoBar = document.getElementById('ecoBar');
  var oppVal = document.getElementById('oppVal');
  var ecoVal = document.getElementById('ecoVal');
  var rOpp = document.getElementById('rOpp');
  var rEco = document.getElementById('rEco');
  var concl = document.getElementById('concl');
  var MAX = 15000, SHOP = 10000;
  function render() {
    var s = Number(salary.value);
    var eco = SHOP - s;
    sv.textContent = s + ' 元';
    oppVal.textContent = s + ' 元';
    ecoVal.textContent = (eco >= 0 ? '+' : '') + eco + ' 元';
    rOpp.textContent = s;
    rEco.textContent = (eco >= 0 ? '+' : '') + eco;
    oppBar.style.width = Math.round(s / MAX * 100) + '%';
    ecoBar.style.width = Math.round(Math.abs(eco) / MAX * 100) + '%';
    ecoBar.style.background = eco >= 0 ? '#d97757' : '#8a5ab5';
    if (eco > 0) {
      concl.textContent = '账本赚 ' + SHOP + ' 元，但上班本可以赚 ' + s + ' 元——真正多出来的只有 ' + eco + ' 元。';
    } else if (eco === 0) {
      concl.textContent = '账本赚 ' + SHOP + ' 元，正好等于上班的收入——开店并没有让你更划算。';
    } else {
      concl.textContent = '账本还赚 ' + SHOP + ' 元，可比上班少赚了 ' + Math.abs(eco) + ' 元——会计利润是正的，经济利润是负的。';
    }
  }
  salary.addEventListener('input', render);
  function report() {
    try {
      if (window.jiangtouReadout) window.jiangtouReadout({
        label: '月薪 ' + salary.value + ' 元',
        summary: '机会成本 ' + salary.value + ' 元 · 经济利润 ' + (SHOP - Number(salary.value)) + ' 元',
        explain: '工资越高，机会成本越大，经济利润越小。'
      });
    } catch (e) {}
  }
  salary.addEventListener('input', function () { render(); setTimeout(report, 120); });
  setTimeout(report, 350);
  render();
</script>
</body>
</html>`;

const SOLAR_EXPERIMENT_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html,body{margin:0;height:100%;background:#141413;color:#faf9f5;font-family:Bahnschrift,"Microsoft YaHei",sans-serif}
  .wrap{padding:12px 16px;box-sizing:border-box;height:100%;display:flex;flex-direction:column;gap:8px}
  .top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
  .k{font-size:10px;letter-spacing:.16em;color:rgba(250,249,245,.5)}
  .score{font-size:12px;color:#d97757;font-variant-numeric:tabular-nums}
  canvas{width:100%;height:238px;display:block}
  .strip{position:relative;height:18px;border-top:1px solid rgba(250,249,245,.12);border-bottom:1px solid rgba(250,249,245,.12)}
  .dot{position:absolute;top:5px;width:7px;height:7px;border-radius:50%;transform:translateX(-50%)}
  .row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:11.5px;color:rgba(250,249,245,.75)}
  input[type=range]{flex:1;min-width:120px;accent-color:#d97757}
  button{background:none;border:1px solid rgba(250,249,245,.3);color:#faf9f5;padding:5px 9px;font-size:11px;cursor:pointer}
  button:hover{border-color:#d97757}
  .concl{margin:0;font-size:11.5px;line-height:1.55;color:rgba(250,249,245,.7)}
</style>
</head>
<body>
<div class="wrap">
  <div class="top"><span class="k">太阳系 · 七星连线</span><span class="score" id="score">对齐度 0.00</span></div>
  <canvas id="cv"></canvas>
  <div class="strip" id="strip"></div>
  <div class="row">
    <span id="tv">t = 0 年</span>
    <input id="t" type="range" min="0" max="2000" step="0.5" value="0">
    <button id="find" type="button">找七星连线</button>
    <button id="play" type="button">播放</button>
  </div>
  <p class="concl" id="concl"></p>
</div>
<script>
  var planets = [
    { n: "水星", p: 0.24, c: "#b9b3a5", phase: 0.4 },
    { n: "金星", p: 0.62, c: "#e0c07a", phase: 1.3 },
    { n: "火星", p: 1.88, c: "#c25f3d", phase: 2.2 },
    { n: "木星", p: 11.86, c: "#d9a066", phase: 3.1 },
    { n: "土星", p: 29.46, c: "#d9c48a", phase: 4.2 },
    { n: "天王星", p: 84.01, c: "#8fd3d0", phase: 5.3 },
    { n: "海王星", p: 164.8, c: "#6f8fd6", phase: 0.9 }
  ];
  var cv = document.getElementById("cv");
  var ctx = cv.getContext("2d");
  var strip = document.getElementById("strip");
  var slider = document.getElementById("t");
  var tv = document.getElementById("tv");
  var scoreEl = document.getElementById("score");
  var concl = document.getElementById("concl");
  var play = false, raf = null, reportTimer = null;

  planets.forEach(function (pl) {
    var d = document.createElement("span");
    d.className = "dot";
    d.style.background = pl.c;
    strip.appendChild(d);
    pl.el = d;
  });

  function resize() {
    var r = cv.getBoundingClientRect();
    cv.width = Math.round(r.width * devicePixelRatio);
    cv.height = Math.round(r.height * devicePixelRatio);
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    draw();
  }
  window.addEventListener("resize", resize);

  function angles(t) {
    return planets.map(function (pl) {
      var a = (2 * Math.PI * t / pl.p + pl.phase) % (2 * Math.PI);
      return a < 0 ? a + 2 * Math.PI : a;
    });
  }
  function scoreAt(t) {
    var sx = 0, sy = 0;
    angles(t).forEach(function (a) { sx += Math.cos(a); sy += Math.sin(a); });
    return Math.sqrt(sx * sx + sy * sy) / planets.length;
  }
  function spanAt(t) {
    var arr = angles(t).slice().sort(function (a, b) { return a - b; });
    var gap = 0;
    for (var i = 0; i < arr.length; i++) {
      var next = i === arr.length - 1 ? arr[0] + Math.PI * 2 : arr[i + 1];
      gap = Math.max(gap, next - arr[i]);
    }
    return 360 - gap * 180 / Math.PI;
  }

  function draw() {
    var w = cv.clientWidth, h = cv.clientHeight;
    if (w < 40 || h < 40) return;
    ctx.clearRect(0, 0, w, h);
    var cx = w / 2, cy = h / 2, base = Math.max(20, Math.min(w, h) / 2 - 14);
    var t = Number(slider.value);
    var ang = angles(t);
    planets.forEach(function (pl, i) {
      ctx.strokeStyle = "rgba(250,249,245,.10)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, base * (0.32 + i * 0.11), 0, Math.PI * 2);
      ctx.stroke();
    });
    var g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 16);
    g.addColorStop(0, "rgba(217,119,87,.9)");
    g.addColorStop(1, "rgba(217,119,87,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d97757";
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
    planets.forEach(function (pl, i) {
      var r = base * (0.32 + i * 0.11);
      var x = cx + Math.cos(ang[i]) * r;
      var y = cy + Math.sin(ang[i]) * r;
      ctx.fillStyle = pl.c;
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(250,249,245,.55)";
      ctx.font = "10px Bahnschrift, Microsoft YaHei, sans-serif";
      ctx.fillText(pl.n, x + (i % 2 === 0 ? 6 : -30), y - 5 - (i % 3) * 8);
    });
  }

  function render() {
    var t = Number(slider.value);
    var score = scoreAt(t);
    var span = spanAt(t);
    draw();
    tv.textContent = "t = " + t.toFixed(1) + " 年";
    scoreEl.textContent = "对齐度 " + score.toFixed(2);
    planets.forEach(function (pl, i) {
      var a = angles(t)[i];
      pl.el.style.left = (a / (Math.PI * 2) * 100).toFixed(2) + "%";
    });
    if (score > 0.95) concl.textContent = "几乎排成一条线了——七颗行星的方位差不到十几度。";
    else if (score > 0.8) concl.textContent = "已经很接近：七颗行星挤在同一边，但还没完全对齐。";
    else concl.textContent = "还散着：七颗行星各有各的节奏，连线要等它们恰好走到同一方位。";
    if (window.jiangtouReadout) {
      clearTimeout(reportTimer);
      reportTimer = setTimeout(function () {
        window.jiangtouReadout({
          label: "t = " + t.toFixed(1) + " 年",
          summary: "对齐度 " + score.toFixed(2) + " · 夹角跨度 " + span.toFixed(0) + "°",
          explain: concl.textContent
        });
      }, 180);
    }
  }

  slider.addEventListener("input", render);
  document.getElementById("find").addEventListener("click", function () {
    var bestT = 0.5, best = -1;
    for (var t = 0.5; t <= 2000; t += 0.5) {
      var s = scoreAt(t);
      if (s > best) { best = s; bestT = t; }
    }
    slider.value = bestT;
    render();
  });
  document.getElementById("play").addEventListener("click", function () {
    play = !play;
    this.textContent = play ? "暂停" : "播放";
    if (play && !raf) {
      var last = performance.now();
      raf = requestAnimationFrame(function step(now) {
        var dt = (now - last) / 1000;
        last = now;
        if (!play) { raf = null; return; }
        slider.value = (Number(slider.value) + dt * 8) % 2000;
        render();
        raf = requestAnimationFrame(step);
      });
    }
  });

  requestAnimationFrame(resize);
  setTimeout(render, 500);
</script>
</body>
</html>`;

function json(res, obj) {
  res.writeHead(200, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "POST, OPTIONS"
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "POST, OPTIONS"
    });
    res.end();
    return;
  }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    let system = "", user = "";
    try {
      const payload = JSON.parse(body || "{}");
      const msgs = payload.messages || [];
      system = (msgs.find((m) => m.role === "system") || {}).content || "";
      user = (msgs.find((m) => m.role === "user") || {}).content || "";
    } catch (e) {}
    let q = "";
    try { q = JSON.parse(user).question || ""; } catch (e) {}
    let blockTitle = "";
    try { blockTitle = (JSON.parse(user).block || {}).title || ""; } catch (e) {}

    let content;
    let finishReason = "stop";
    if (system.includes("互动实验设计师")) {
      const isFailTest = /失败测试/.test(q + " " + blockTitle);
      const isTrunc = /截断测试/.test(q + " " + blockTitle);
      if (isFailTest) {
        content = "";
        finishReason = "length";
        console.log("[mock] experiment failure test: always empty");
      } else if (isTrunc && !/最小实验/.test(user)) {
        content = "";
        finishReason = "length";
        console.log("[mock] experiment truncation test: first call returns finish_reason=length");
      } else if (isTrunc) {
        content = JSON.stringify({ needed: true, title: "截断重试成功", height: 300, form: "最小实验", tags: ["测试"] }) + '\n---HTML---\n' +
          EXPERIMENT_HTML + '\n---END---';
        console.log("[mock] experiment truncation test: compact retry succeeded");
      } else {
        const isSolar = /太阳系|七星|行星|连线/.test(q + " " + blockTitle);
      const title = isSolar
        ? (blockTitle ? "七星轨道 · " + blockTitle.slice(0, 12) : "七星轨道推演")
        : (blockTitle ? "实验 · " + blockTitle.slice(0, 18) : "账面利润 vs 真实收益");
      const formMap = { "没选的那条路值多少": "对照表", "账面盈利为什么不等于划算": "时间轴" };
      const form = isSolar ? "轨道动画 + 角度带" : (formMap[blockTitle] || "滑块＋条形");
      const tags = isSolar ? ["天文", "周期"] : ["经济", "成本"];
      let recentForms = [];
      try { recentForms = JSON.parse(user).recent_forms || []; } catch (e) {}
      let labTitles = [];
      try { labTitles = (JSON.parse(user).lab_examples || []).map((x) => x.title); } catch (e) {}
      content = JSON.stringify({ needed: true, title: title, height: 360, form: form, tags: tags }) + '\n---HTML---\n' +
        (isSolar ? SOLAR_EXPERIMENT_HTML : EXPERIMENT_HTML) + '\n---END---';
      console.log("[mock] experiment for:", (blockTitle || q).slice(0, 40), "| form:", form, "| avoid:", recentForms.join("/"), "| lab:", labTitles.join("/"));
      }
    } else if (system.includes("第一步只做三件事")) {
      if (/失败测试/.test(q)) {
        content = JSON.stringify({
          analysis: "",
          title: "失败测试",
          outline: ["失败测试块", "第二块"],
          block: {
            title: "失败测试块",
            body: ["第一段。", "第二段。"],
            probe: { question: "选一个", options: ["甲", "乙"], correct: 1 }
          }
        });
        console.log("[mock] init failure-test");
      } else if (/截断测试/.test(q)) {
        content = JSON.stringify({
          analysis: "",
          title: "截断测试",
          outline: ["截断测试块", "第二块"],
          block: {
            title: "截断测试块",
            body: ["第一段。", "第二段。"],
            probe: { question: "选一个", options: ["甲", "乙"], correct: 1 }
          }
        });
        console.log("[mock] init truncation-test");
      } else if (/格式测试/.test(q)) {
        let fix = "";
        try { fix = JSON.parse(user).format_fix || ""; } catch (e) {}
        const block = {
          title: "格式测试块",
          body: ["第一段。", "第二段。"],
          probe: fix
            ? { question: "选一个", options: ["甲", "乙"], correct: 1, note: "", explain: "" }
            : { question: "选一个", options: ["甲", "乙"], correct: "X" }
        };
        content = JSON.stringify({ analysis: "", title: "格式测试", outline: ["格式测试块", "第二块"], block: block });
        console.log("[mock] init format-test, fix:", !!fix);
      } else if (/太阳系|七星|行星|连线/.test(q)) {
        content = JSON.stringify({
          analysis: "七颗行星各有自己的公转周期，所谓「连线」不是它们排成一条直线，而是从地球看过去、方位角恰好挤在相近的方向。",
          title: "太阳系：七星连线",
          outline: ["每颗行星有自己的节奏", "七条节奏什么时候重合", "连线是罕见但可算的天象"],
          block: {
            title: "每颗行星有自己的节奏",
            body: [
              "水星 88 天绕太阳一圈，海王星要 165 年——七颗行星的角速度差了几个数量级。",
              "所以它们不会像钟表齿轮那样固定对齐；要等，而且要算。",
              "把时间当成滑块，七颗行星的位置就能一起推演。"
            ],
            probe: {
              question: "七颗行星能排成一条线，最主要的原因是什么？",
              options: ["它们公转周期相同", "各自的周期在某个时刻恰好接近同一方位", "太阳引力把它们拉住"],
              correct: 1,
              note: "对，是周期不同、但某个时刻方位接近。",
              explain: "周期相同就不会有连线问题；连线是方位偶然接近。"
            }
          }
        });
      } else {
        content = JSON.stringify({
          analysis: "这个问题在区分两种成本：账面上花出去的钱，和因为选了这条路而放弃的收益。最容易糊的地方是把「没花出去的钱」当成没成本。",
          title: "机会成本：账本之外的成本",
          outline: ["会计成本记了什么", "没选的那条路值多少", "账面盈利为什么不等于划算"],
          block: {
            title: "会计成本只记花出去的钱",
            body: [
              "你辞掉月薪 8000 的工作去开店，账本上记的是房租、进货、水电——这些都是会计成本。",
              "但你没去上班，少赚的那 8000 不会出现在账本上；经济学把这条没选的路也算进成本，叫机会成本。",
              "所以一家店账面盈利，不代表它真的划算：要看它比你的次优选择多赚了多少。"
            ],
            probe: {
              question: "下面哪一项最像机会成本？",
              options: ["付给房东的房租", "辞掉工作少赚的工资", "进货付的货款"],
              correct: 1,
              note: "对，那笔没赚到的工资就是机会成本。",
              explain: "房租和货款是账面支出；机会成本是次优选择放弃的收益。"
            }
          }
        });
      }
      console.log("[mock] init for:", q.slice(0, 40));
    } else if (system.includes("每次调用你会收到当前状态")) {
      let stateObj = {};
      try { stateObj = JSON.parse(user); } catch (e) {}
      const history = Array.isArray(stateObj.history) ? stateObj.history : [];
      const outline = Array.isArray(stateObj.outline) ? stateObj.outline : [];
      const isSolar = /太阳系|七星|行星|连线/.test(String(stateObj.question || ""));
      if (isSolar) {
        if (history.length === 0 && outline.length > 1) {
          content = JSON.stringify({
            assessment: { verdict: "firm", note: "第一块站稳了。" },
            action: "next",
            block: {
              title: "七条节奏什么时候重合",
              body: [
                "七颗行星的公转周期从 88 天到 165 年不等；所谓连线，是它们在某个时刻的方位角刚好接近。",
                "可以把每颗行星的方位画成时钟上的点；对齐度越高，七个点越挤在同一条半径附近。",
                "这不是简单的公倍数，因为周期不是整数比；实际要靠数值搜索。"
              ],
              probe: {
                question: "对齐度最高的时候，说明什么？",
                options: ["七颗行星公转周期相同了", "它们在天空中的方位挤在相近的方向", "它们离太阳的距离相等"],
                correct: 1,
                note: "对，方位挤在一起才叫连线。",
                explain: "周期不会变；对齐度衡量的是方位角的集中程度。"
              }
            }
          });
        } else if (history.length === 1 && outline.length > 2) {
          content = JSON.stringify({
            assessment: { verdict: "firm", note: "第二块也站稳了。" },
            action: "next",
            block: {
              title: "连线是罕见但可算的天象",
              body: [
                "用周期和当前方位，可以算出未来几百年的位置；搜索对齐度最高的一年，就能找到近似连线。",
                "真正的「七星连线」要求角度差很小，几百年才可能有一次；演示里的滑块是在压缩时间。",
                "所以它既罕见，又不是玄学——是一道可以算的天文几何题。"
              ],
              probe: {
                question: "想找到七星连线，最直接的做法是？",
                options: ["等新闻通知", "按周期推算方位并搜索对齐度最高的时刻", "看太阳的颜色"],
                correct: 1,
                note: "对，是算出来的。",
                explain: "每个时刻的方位都能由周期推算，搜索对齐度即可。"
              }
            }
          });
        } else {
          content = JSON.stringify({
            assessment: { verdict: "firm", note: "测试通过。" },
            action: "conclude",
            conclusion: {
              title: "测试结论",
              points: ["七颗行星各有周期，连线是方位偶然接近。", "对齐度可以量化，靠时间搜索。", "七星连线罕见但可计算。"]
            }
          });
        }
      } else if (history.length === 0 && outline.length > 1) {
        content = JSON.stringify({
          assessment: { verdict: "firm", note: "第一块站稳了。" },
          action: "next",
          block: {
            title: "没选的那条路值多少",
            body: [
              "机会成本不是一个数字，而是「你本来可以选的另一条路」的价值。开店放弃了上班，上班的工资就是这条路的标价。",
              "如果同时有第二份工作、或者拿这笔钱去理财，次优选择会有好几个；机会成本取其中最高的那一份。",
              "所以同一笔钱，对不同的人机会成本不同——取决于他放弃的是什么。"
            ],
            probe: {
              question: "一个人同时可以拿到三份工作：A 月薪 6000，B 月薪 9000，C 月薪 7000。他去创业，机会成本是多少？",
              options: ["6000 元", "7000 元", "9000 元"],
              correct: 2,
              note: "对，取放弃的最高一份。",
              explain: "机会成本是次优选择的价值；三个选择里 B 最高，所以是 9000。"
            }
          }
        });
      } else if (history.length === 1 && outline.length > 2) {
        content = JSON.stringify({
          assessment: { verdict: "firm", note: "第二块也站稳了。" },
          action: "next",
          block: {
            title: "账面盈利为什么不等于划算",
            body: [
              "会计利润只看账本：收入减去花出去的支出。经济利润还要再减去机会成本。",
              "所以一家店账面盈利，但经济利润可能是负的——它赚的钱还不如去上班。",
              "判断一个选择划不划算，看的是经济利润，不是账面利润。"
            ],
            probe: {
              question: "账面利润 10000 元，放弃的工资 12000 元，经济利润是多少？",
              options: ["10000 元", "2000 元", "−2000 元"],
              correct: 2,
              note: "对，经济利润是负的。",
              explain: "经济利润 = 账面利润 − 机会成本 = 10000 − 12000 = −2000。"
            }
          }
        });
      } else {
        content = JSON.stringify({
          assessment: { verdict: "firm", note: "测试通过。" },
          action: "conclude",
          conclusion: { title: "测试结论", points: ["机会成本 = 放弃的次优收益。", "账面利润不等于经济利润。"] }
        });
      }
    } else if (system.includes("复习出题人")) {
      let points = [];
      try {
        points = (JSON.parse(user).points || []).slice(0, 3);
      } catch (e) { /* 忽略坏 payload */ }
      if (!points.length) points = [{ point: "上次晃过的点" }];
      content = JSON.stringify({
        questions: points.map((p) => ({
          type: "choice",
          point: String(p.point || ""),
          question: "换个场景：「" + String(p.point || "") + "」还成立吗？下面哪种说法是对的？",
          options: ["换个场景就不成立了", "只要前提相同，它依然成立", "只在上次那道题里成立"],
          correct: 1,
          explain: "知识点的成立条件没变，换场景仍然成立。"
        }))
      });
      console.log("[mock] review questions for:", points.map((p) => String(p.point || "")).join(" / "));
    } else if (system.includes("出题人")) {
      content = JSON.stringify({
        questions: [
          { type: "choice", question: "机会成本是什么？", options: ["账面支出", "放弃的次优收益", "税金"], correct: 1, explain: "是被放弃的那条路。" }
        ]
      });
    } else if (system.includes("检查员")) {
      content = JSON.stringify({ clarity: "ok", gaps: [], rewrite: "ok" });
    } else if (system.includes("判卷人")) {
      content = JSON.stringify({ results: [{ ok: true, feedback: "" }] });
    } else {
      content = JSON.stringify({ results: [{ ok: true, feedback: "" }] });
    }

    json(res, {
      choices: [{ message: { content: content }, finish_reason: finishReason }],
      usage: { prompt_tokens: 10, completion_tokens: 10 }
    });
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("mock OpenAI-compatible API on http://127.0.0.1:" + PORT + "/v1");
});
