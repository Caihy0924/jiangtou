// 无 Key 的自由模式测试服务：OpenAI 兼容 /v1/chat/completions
// 用法：node dev/mock-server.js  -> http://127.0.0.1:9137/v1
// 在讲透「设定」里：接口类型 = OpenAI 兼容，Base URL = http://127.0.0.1:9137/v1，
// API Key 随便填一个非空值，模型填 mock。
const http = require("http");
const fs = require("fs");
const path = require("path");

const readFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

const PORT = 9137;
let healthRetryHits = 0;
let blankTestHits = 0;

const EXPERIMENT_HTML = readFixture("opportunity-cost-experiment.html");

const SOLAR_EXPERIMENT_HTML = readFixture("solar-experiment.html");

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
      } else if (/模拟测试/.test(q + " " + blockTitle)) {
        content = JSON.stringify({
          needed: true,
          kind: "sim",
          title: "模拟测试：热水怎么变凉",
          form: "实时模拟",
          vars: [
            { key: "k", label: "散热系数", min: 0.01, max: 0.2, step: 0.001, value: 0.06, unit: "/秒" },
            { key: "room", label: "室温", min: 10, max: 30, step: 0.5, value: 22, unit: "℃" }
          ],
          state: [{ key: "T", label: "水温", init: 90 }],
          dt: 0.05,
          window: 60,
          rules: ["T = T - k*(T - room)*dt"],
          readouts: [
            { label: "水温", expr: "T", unit: "℃", decimals: 1 },
            { label: "和室温差", expr: "T - room", unit: "℃", decimals: 1 }
          ],
          predict: { question: "把散热系数调大，水温会…", options: ["降得更快", "降得更慢", "不变"] },
          conclusion: "温差越大散热越快，所以水温先掉得猛，越接近室温越慢。"
        });
        console.log("[mock] sim recipe for:", (blockTitle || q).slice(0, 40));
      } else if (/音乐测试/.test(q + " " + blockTitle)) {
        content = JSON.stringify({
          needed: true,
          kind: "music",
          title: "音乐测试：大三度与小三度",
          form: "旋律与音阶",
          tempo: 120,
          patterns: [
            { label: "大三度", notes: ["C4", "E4"] },
            { label: "小三度", notes: ["C4", "Eb4"] }
          ],
          predict: { question: "哪一段听起来更亮？", options: ["大三度", "小三度"] },
          conclusion: "大三度的频率比更接近简单的整数比，听起来更协和、更亮。"
        });
        console.log("[mock] music recipe for:", (blockTitle || q).slice(0, 40));
      } else if (/化学测试/.test(q + " " + blockTitle)) {
        content = JSON.stringify({
          needed: true,
          kind: "chem",
          title: "化学测试：铁生锈",
          form: "反应示意",
          reactants: [
            { formula: "Fe", name: "铁", coef: 4, color: "#8a8f98" },
            { formula: "O2", name: "氧气", coef: 3, color: "#7fa6b8" }
          ],
          products: [{ formula: "Fe2O3", name: "氧化铁", coef: 2, color: "#b4552d" }],
          condition: "潮湿空气",
          type: "oxidation",
          energy: "exo",
          phenomenon: "表面变成红褐色",
          temp: 25,
          predict: { question: "温度升高，生锈会…", options: ["更快", "更慢", "不变"] },
          conclusion: "铁和氧气在潮湿环境里慢慢变成氧化铁；温度升高，反应更快。"
        });
        console.log("[mock] chem recipe for:", (blockTitle || q).slice(0, 40));
      } else if (/图示测试/.test(q + " " + blockTitle)) {
        content = JSON.stringify({
          needed: true,
          kind: "diagram",
          title: "图示测试：细胞的能量",
          form: "图示",
          viewBox: [100, 60],
          shapes: [
            { type: "rect", x: 6, y: 6, w: 88, h: 48, fill: "#20201e", stroke: "#d97757", label: "细胞" },
            { type: "circle", cx: 32, cy: 30, r: 9, fill: "#7fa6b8", label: "线粒体" },
            { type: "arrow", x1: 45, y1: 30, x2: 70, y2: 30, label: "供能" },
            { type: "text", x: 82, y: 30, text: "ATP" }
          ],
          predict: { question: "哪个结构负责供能？", options: ["细胞核", "线粒体", "细胞膜"] },
          conclusion: "线粒体把营养里的能量转成 ATP。"
        });
        console.log("[mock] diagram recipe for:", (blockTitle || q).slice(0, 40));
      } else if (/算法测试/.test(q + " " + blockTitle)) {
        content = JSON.stringify({
          needed: true,
          kind: "trace",
          title: "算法测试：二分查找",
          form: "算法追踪",
          input: "a=[1,3,5,7,9,11,13,15]，target=11",
          code: ["l = 0; r = 7", "while (l <= r) {", "  mid = (l + r) / 2", "  if (a[mid] < target) l = mid + 1;", "  else if (a[mid] > target) r = mid - 1;", "  else return mid", "}"],
          steps: [
            { line: 1, state: { l: 0, r: 7 }, note: "区间是整个数组" },
            { line: 3, state: { l: 0, r: 7, mid: 3 }, note: "先看中间 7" },
            { line: 4, state: { l: 4, r: 7 }, note: "7 比 11 小，砍掉左半" },
            { line: 3, state: { l: 4, r: 7, mid: 5 }, note: "新中间是 11" },
            { line: 6, state: { l: 4, r: 7, mid: 5 }, note: "找到了" }
          ],
          predict: { question: "最多几步能找到 11？", options: ["1 步", "2–3 步", "7 步"] },
          conclusion: "每次把区间砍一半，8 个元素最多 3 步。"
        });
        console.log("[mock] trace recipe for:", (blockTitle || q).slice(0, 40));
      } else if (/配方测试/.test(q + " " + blockTitle)) {
        content = JSON.stringify({
          needed: true,
          kind: "slider-bars",
          title: "配方测试：工资与机会成本",
          form: "滑杆＋条形",
          slider: { label: "去上班的月薪", min: 3000, max: 15000, step: 500, value: 8000, unit: "元" },
          bars: [
            { label: "账面利润", base: 10000, per: 0 },
            { label: "机会成本", base: 0, per: 1 },
            { label: "经济利润", base: 10000, per: -1 }
          ],
          predict: { question: "把月薪调高，经济利润会…", options: ["变高", "变低", "不变"] },
          conclusion: "工资越高，机会成本越大，经济利润越小。"
        });
        console.log("[mock] recipe for:", (blockTitle || q).slice(0, 40));
      } else if (/健康重试/.test(q + " " + blockTitle)) {
        healthRetryHits += 1;
        if (healthRetryHits === 1) {
          content = JSON.stringify({ needed: true, title: "健康重试：坏实验", height: 300, form: "错误测试", tags: ["测试"] }) + '\n---HTML---\n' +
            '<!doctype html><html><body><script>throw new Error("boom")</script><p>坏实验</p></body></html>' + '\n---END---';
          console.log("[mock] health-retry first call: erroring experiment");
        } else {
          content = JSON.stringify({ needed: true, title: "健康重试：重做成功", height: 360, form: "滑块＋条形", tags: ["测试"] }) + '\n---HTML---\n' +
            EXPERIMENT_HTML + '\n---END---';
          console.log("[mock] health-retry regen call: good experiment");
        }
      } else if (/空白测试/.test(q + " " + blockTitle)) {
        blankTestHits += 1;
        if (blankTestHits === 1) {
          content = JSON.stringify({ needed: true, title: "空白测试：没画出来的黄道盘", height: 300, form: "容差滑杆", tags: ["测试"], goal: "拖动滑杆看看", reading: "看画面里的黄道盘是否变化" }) + '\n---HTML---\n' +
            '<!doctype html><html><head><style>body{margin:0;background:#141413;color:#faf9f5;font-family:sans-serif}canvas{width:100%;height:200px;display:block}</style></head><body><div style="height:100px"></div><canvas id="c"></canvas><input type="range" min="0" max="10" value="5"><script>/* 故意不画：画布保持全透明 */</script></body></html>' + '\n---END---';
          console.log("[mock] blank-test first call: empty canvas");
        } else {
          content = JSON.stringify({ needed: true, title: "空白测试：重做成功", height: 360, form: "滑块＋条形", tags: ["测试"], goal: "拖动月薪滑杆", reading: "经济利润小于 0 说明不如去上班" }) + '\n---HTML---\n' +
            EXPERIMENT_HTML + '\n---END---';
          console.log("[mock] blank-test regen call: good experiment");
        }
      } else {
        const isSolar = /太阳系|七星|行星|连线/.test(q + " " + blockTitle);
      const title = isSolar
        ? (blockTitle ? "七星轨道 · " + blockTitle.slice(0, 12) : "七星轨道推演")
        : (blockTitle ? "实验 · " + blockTitle.slice(0, 18) : "账面利润 vs 真实收益");
      const formMap = { "没选的那条路值多少": "对照表", "账面盈利为什么不等于划算": "时间轴" };
      const form = isSolar ? "轨道动画 + 角度带" : (formMap[blockTitle] || "滑块＋条形");
      const tags = isSolar ? ["天文", "周期"] : ["经济", "成本"];
      const goal = isSolar
        ? "先把时间滑块拖到 600 年，再点「找七星连线」，看七颗行星会不会挤到一起。"
        : "拖动「去上班的月薪」，看三条条形谁先翻负。";
      const reading = isSolar
        ? "对齐度越接近 1、夹角跨度越小，说明它们在天空里越挤成一条线；t 是发生时的年份。"
        : "机会成本 = 你放弃的工资；经济利润 = 账面利润 − 机会成本，小于 0 就不如去上班。";
      let recentForms = [];
      try { recentForms = JSON.parse(user).recent_forms || []; } catch (e) {}
      let labTitles = [];
      try { labTitles = (JSON.parse(user).lab_examples || []).map((x) => x.title); } catch (e) {}
      const predict = isSolar
        ? { question: "把时间拖到 600 年，七星会…", options: ["连成一条线", "散得更开", "没什么变化"] }
        : { question: "把月薪调高，经济利润会…", options: ["变高", "变低", "不变"] };
      content = JSON.stringify({ needed: true, title: title, height: 360, form: form, tags: tags, goal: goal, reading: reading, predict: predict }) + '\n---HTML---\n' +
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
    } else if (system.includes("诊断出题人")) {
      let topic = "测试主题";
      try { topic = JSON.parse(user).topic || topic; } catch (e) { /* 忽略坏 payload */ }
      content = JSON.stringify({
        topic: topic,
        questions: [
          { point: "边界条件", question: "二分答案里，判定函数必须满足什么？", options: ["对所有答案都返回真", "单调：真之后全真（或全假）", "与答案无关"], correct: 1, explain: "二分的命门是判定单调。" },
          { point: "区间不变量", question: "二分过程中 l 和 r 的含义要保持什么？", options: ["l 一直可行、r 一直不可行", "两者都可变", "两者都不可行"], correct: 0, explain: "不变量保证收敛。" },
          { point: "复杂度", question: "答案范围翻倍，二分要多判几次？", options: ["多一倍", "多一次", "不变"], correct: 1, explain: "对数级。" },
          { point: "相邻概念", question: "什么情况不能直接上二分？", options: ["判定不单调", "数据很小", "答案唯一"], correct: 0, explain: "不单调就没有边界可言。" }
        ]
      });
      console.log("[mock] diagnosis questions for:", String(topic).slice(0, 30));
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
      content = JSON.stringify({
        clarity: "主线是清楚的，但有两处一步跳过去了。",
        gaps: [
          "把「不变量」当定义背了下来，没有解释它为什么能保证收敛。",
          "边界情况（n = 1 或没有可行解）没有交代。"
        ],
        rewrite: "把它想成在一条数轴上不断丢掉不可能的一半：每次丢掉之后，答案一定还在剩下的那一段里。"
      });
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
