import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseJSONLoose,
  sanitizeProbe,
  sanitizeInteractive,
  sanitizeGeneratedExperiment,
  isNeededFalseValue,
  parseExperimentMeta,
  parseExperimentResponse,
  wrapGeneratedHtml,
  formLabelFor,
  sanitizeBlock,
  sanitizeStep,
  sanitizeQuizQuestions,
  fallbackConclusion
} from '../js/sanitize.js';

test('parseJSONLoose 兼容代码块与前后废话', () => {
  assert.deepEqual(parseJSONLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSONLoose('好的，结果如下：{"a":{"b":2}} 希望有帮助'), { a: { b: 2 } });
  assert.throws(() => parseJSONLoose('这里没有 JSON'));
});

test('sanitizeProbe 校验题干、选项与正确下标', () => {
  const p = sanitizeProbe({ question: 'q', options: ['a', 'b'], correct: 1 });
  assert.equal(p.correct, 1);
  assert.equal(p.note, '');
  assert.throws(() => sanitizeProbe({ question: 'q', options: ['a'], correct: 0 }));
  assert.throws(() => sanitizeProbe({ question: 'q', options: ['a', 'b'], correct: 2 }));
});

test('sanitizeProbe 兼容常见模型写法', () => {
  const byLetter = sanitizeProbe({
    stem: '选一个',
    choices: [{ text: '甲' }, { text: '乙' }, { text: '丙' }],
    answer: 'B'
  });
  assert.equal(byLetter.question, '选一个');
  assert.deepEqual(byLetter.options, ['甲', '乙', '丙']);
  assert.equal(byLetter.correct, 1);

  const byText = sanitizeProbe({ question: 'q', options: ['甲', '乙'], answer: '乙' });
  assert.equal(byText.correct, 1);

  const byIndexString = sanitizeProbe({ question: 'q', choices: ['a', 'b', 'c'], correct: '2' });
  assert.equal(byIndexString.correct, 2);
});

test('sanitizeBlock 兼容字符串正文与 check 键', () => {
  const b = sanitizeBlock({
    heading: '块',
    content: '第一段\n第二段',
    check: { question: 'q', options: ['a', 'b'], correct: 'A' }
  });
  assert.equal(b.title, '块');
  assert.deepEqual(b.body, ['第一段', '第二段']);
  assert.equal(b.probe.correct, 0);
});

test('sanitizeInteractive 按白名单与范围校验', () => {
  assert.deepEqual(sanitizeInteractive({ type: 'binary-line', params: { n: 16, boundary: 10 } }),
    { type: 'binary-line', params: { n: 16, boundary: 10 } });
  assert.equal(sanitizeInteractive({ type: 'binary-line', params: { n: 40, boundary: 10 } }), null);
  assert.equal(sanitizeInteractive({ type: 'binary-line', params: { n: 16, boundary: 0 } }), null);

  const gacha = sanitizeInteractive({ type: 'gacha-sim', params: {} });
  assert.equal(gacha.params.hard, 90);
  assert.equal(sanitizeInteractive({ type: 'gacha-sim', params: { trials: 100 } }), null);

  assert.deepEqual(sanitizeInteractive({ type: 'prism', params: { medium: 'water', angle: 50 } }),
    { type: 'prism', params: { medium: 'water', angle: 50 } });
  assert.equal(sanitizeInteractive({ type: 'prism', params: { angle: 100 } }), null);

  const pend = sanitizeInteractive({ type: 'pendulum', params: {} });
  assert.equal(pend.params.length, 1);
  assert.equal(sanitizeInteractive({ type: 'pendulum', params: { amplitude: 100 } }), null);
  assert.equal(sanitizeInteractive({ type: 'html', params: {} }), null);
});

test('sanitizeGeneratedExperiment 限制体积、高度与标题', () => {
  assert.equal(sanitizeGeneratedExperiment({ needed: false }), null);
  const big = sanitizeGeneratedExperiment({ html: 'x'.repeat(64001) });
  assert.equal(big, null);
  const spec = sanitizeGeneratedExperiment({
    title: 'T'.repeat(100),
    height: 999,
    html: '```html\n<p>hi</p>\n```',
    form: '角色对话',
    tags: ['经济', '取舍'],
    goal: '<b>先拖动</b>滑块',
    reading: '读数越大说明差距越大'
  });
  assert.equal(spec.type, 'generated');
  assert.equal(spec.params.html, '<p>hi</p>');
  assert.equal(spec.params.height, 480);
  assert.equal(spec.params.title.length, 80);
  assert.equal(spec.params.form, '角色对话');
  assert.equal(spec.params.goal.includes('<'), false);
  assert.equal(spec.params.reading, '读数越大说明差距越大');
  assert.deepEqual(spec.params.tags, ['经济', '取舍']);
  const dirty = sanitizeGeneratedExperiment({ html: '<p>x</p>', form: '<b>形式</b>', tags: ['<i>标签</i>'] });
  assert.equal(dirty.params.form.includes('<'), false);
  assert.equal(dirty.params.tags[0].includes('<'), false);
  assert.equal(dirty.params.goal, '');
});

test('isNeededFalseValue 识别常见拒绝写法', () => {
  for (const v of [false, 0, 'false', 'no', '不需要', '否']) assert.equal(isNeededFalseValue(v), true);
  for (const v of [true, 1, 'true', 'yes', '需要']) assert.equal(isNeededFalseValue(v), false);
});

test('parseExperimentMeta 支持 JSON 与逐行键值', () => {
  assert.deepEqual(parseExperimentMeta('{"needed":true,"title":"实验"}'), { needed: true, title: '实验' });
  const meta = parseExperimentMeta('needed: false\nreason: 不适合');
  assert.equal(meta.needed, false);
  assert.equal(meta.reason, '不适合');
});

test('parseExperimentResponse 走通 ---HTML--- 协议', () => {
  const raw = '{"needed":true,"title":"滑一滑","height":320}\n---HTML---\n<!doctype html><html><body><p>x</p></body></html>\n---END---';
  const out = parseExperimentResponse(raw);
  assert.equal(out.needed, true);
  assert.equal(out.spec.type, 'generated');
  assert.equal(out.spec.params.height, 320);
  assert.match(out.spec.params.html, /<!doctype html>/);

  const refused = parseExperimentResponse('{"needed":false,"reason":"不适合"}');
  assert.equal(refused.needed, false);
  assert.equal(refused.reason, '不适合');
});

test('parseExperimentResponse 抢救裸 HTML 与代码块', () => {
  const bare = parseExperimentResponse('<!doctype html><html><body>裸的</body></html>');
  assert.equal(bare.needed, true);
  assert.match(bare.spec.params.html, /裸的/);

  const fenced = parseExperimentResponse('```html\n<!doctype html><html><body>块里的</body></html>\n```');
  assert.equal(fenced.needed, true);
  assert.match(fenced.spec.params.html, /块里的/);

  assert.equal(parseExperimentResponse('完全不是实验').needed, true);
  assert.ok(parseExperimentResponse('完全不是实验').error);
});

test('wrapGeneratedHtml 注入固定 CSP 且禁止联网', () => {
  const out = wrapGeneratedHtml('<p>x</p>');
  assert.match(out, /Content-Security-Policy/);
  assert.match(out, /connect-src 'none'/);
  assert.match(out, /default-src 'none'/);
  assert.match(out, /form-action 'none'/);
  assert.match(out, /jiangtouReadout/);
  assert.match(out, /postMessage/);
  assert.match(out, /<p>x<\/p>/);
});

test('wrapGeneratedHtml 注入高度上报（去内部滚动条）', () => {
  const out = wrapGeneratedHtml('<p>x</p>');
  assert.match(out, /type:"height"/);
  assert.match(out, /scrollHeight/);
});

test('wrapGeneratedHtml 注入健康上报（mounted / error / 帧循环）', () => {
  const out = wrapGeneratedHtml('<p>x</p>');
  assert.match(out, /type:"health"/);
  assert.match(out, /unhandledrejection/);
  assert.match(out, /requestAnimationFrame/);
  assert.match(out, /mounted:true/);
  assert.match(out, /type:"blank"/);
  assert.match(out, /getImageData/);
});

test('formLabelFor 去掉与标题重复的形式词并去重', () => {
  assert.equal(formLabelFor('视角切换*张角滑块', '视角切换：空间直线 vs 天空张角'), '张角滑块');
  assert.equal(formLabelFor('视角切换', '视角切换：空间直线 vs 天空张角'), '');
  assert.equal(formLabelFor('角色对话', '谈判为什么不是零和'), '角色对话');
  assert.equal(formLabelFor(' 拖拽分类 × 拖拽分类 × 时间轴 ', '按年代排一排'), '拖拽分类 · 时间轴');
  assert.equal(formLabelFor('', '标题'), '');
});

test('sanitizeBlock 要求标题、正文与合法敲一敲', () => {
  const b = sanitizeBlock({
    title: '块',
    body: ['第一段'],
    probe: { question: 'q', options: ['a', 'b'], correct: 0 }
  });
  assert.deepEqual(b.body, ['第一段']);
  assert.equal(b.probe.correct, 0);
  assert.throws(() => sanitizeBlock({ title: '块', body: [] }));
});

test('sanitizeStep 归一化动作与评估', () => {
  const step = sanitizeStep({
    assessment: { verdict: 'shaky', note: '还行' },
    action: 'conclude',
    conclusion: { title: '结论', points: ['一'] },
    reply: '收口'
  });
  assert.equal(step.assessment.verdict, 'shaky');
  assert.equal(step.action, 'conclude');
  assert.deepEqual(step.conclusion.points, ['一']);

  assert.throws(() => sanitizeStep({ action: '乱写' }));
  const next = sanitizeStep({
    action: 'next',
    block: { title: '下一块', body: ['文'], probe: { question: 'q', options: ['a', 'b'], correct: 0 } }
  });
  assert.equal(next.action, 'next');
  assert.equal(next.block.title, '下一块');
});

test('sanitizeQuizQuestions 过滤坏题并限 4 道', () => {
  const qs = sanitizeQuizQuestions({
    questions: [
      { type: 'choice', question: 'q1', point: '边界', options: ['a', 'b', 'c'], correct: 1 },
      { type: 'short', question: 'q2', rubric: ['点'] },
      { type: 'choice', question: 'bad', options: ['a'], correct: 5 },
      { question: 'no-type', options: ['a', 'b'], correct: 0 }
    ]
  });
  assert.equal(qs.length, 3);
  assert.equal(qs[0].type, 'choice');
  assert.equal(qs[0].point, '边界');
  assert.equal(qs[1].type, 'short');
});

test('fallbackConclusion 用历史生成兜底结论', () => {
  const c = fallbackConclusion({ history: [{ title: '块一', verdict: 'shaky' }, { title: '块二', verdict: 'firm' }] });
  assert.equal(c.points.length, 3);
  assert.match(c.points[0], /当时还晃着/);
});
