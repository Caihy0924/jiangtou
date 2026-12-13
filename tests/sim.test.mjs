import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSimExpr, evalSimExpr, createSimEngine } from '../js/sim.js';
import { sanitizeRecipe, sanitizeInteractive, parseExperimentResponse, sanitizePredict } from '../js/sanitize.js';

const NAMES = new Set(['x', 'k']);

test('parseSimExpr 处理优先级、负号与函数', () => {
  const ev = (src, scope) => {
    const p = parseSimExpr(src, NAMES);
    assert.equal(p.ok, true, src + ' → ' + (p.error || ''));
    return evalSimExpr(p.ast, scope || {});
  };
  assert.equal(ev('2 + 3 * 4'), 14);
  assert.equal(ev('(2 + 3) * 4'), 20);
  assert.equal(ev('-2^2'), -4);
  assert.equal(ev('2^3^2'), 512);
  assert.equal(ev('sqrt(9) + sin(pi/2)'), 4);
  assert.equal(ev('x * 2', { x: 3 }), 6);
  assert.equal(ev('max(x, 5)', { x: 2 }), 5);
});

test('parseSimExpr 拒绝未知变量、函数与注入', () => {
  assert.equal(parseSimExpr('y + 1', NAMES).ok, false);
  assert.equal(parseSimExpr('fetch(1)', NAMES).ok, false);
  assert.equal(parseSimExpr('window.alert(1)', NAMES).ok, false);
  assert.equal(parseSimExpr('x = 1', NAMES).ok, false);
  assert.equal(parseSimExpr('x +', NAMES).ok, false);
  assert.equal(parseSimExpr('', NAMES).ok, false);
});

const SIR = {
  needed: true,
  kind: 'sim',
  title: '感染为什么会自己退下去',
  vars: [
    { key: 'k', label: '传染率', min: 0, max: 1.2, step: 0.0001, value: 0.4, unit: '/天' },
    { key: 'g', label: '康复率', min: 0, max: 0.8, step: 0.01, value: 0.15, unit: '/天' }
  ],
  state: [
    { key: 's', label: '未感染', init: 0.99 },
    { key: 'i', label: '感染中', init: 0.01 },
    { key: 'r', label: '康复', init: 0 }
  ],
  dt: 0.05,
  window: 60,
  rules: ['s = s - k*s*i*dt', 'i = i + (k*s*i - g*i)*dt', 'r = r + g*i*dt'],
  readouts: [{ label: '感染中', expr: 'i', decimals: 2 }],
  predict: { question: '感染中的人会一直涨吗？', options: ['一直涨', '先涨后落'] },
  conclusion: '感染中的人先涨后落。'
};

test('sanitizeRecipe 接受 sim 并收敛参数', () => {
  const spec = sanitizeRecipe(SIR);
  assert.equal(spec.type, 'recipe');
  assert.equal(spec.params.kind, 'sim');
  assert.equal(spec.params.form, '实时模拟');
  assert.equal(spec.params.state.length, 3);
  assert.equal(spec.params.rules.length, 3);
  assert.ok(spec.params.vars[0].step <= (1.2 - 0) / 100 + 1e-9);
  assert.equal(spec.params.dt, 0.05);
  assert.equal(spec.params.readouts[0].decimals, 2);
  assert.deepEqual(spec.params.predict, { question: '感染中的人会一直涨吗？', options: ['一直涨', '先涨后落'] });
});

test('sanitizeRecipe 丢弃坏公式与越界模拟', () => {
  const badTarget = sanitizeRecipe({ ...SIR, rules: ['zzz = 1', 'i = i + dt'] });
  assert.equal(badTarget, null);

  const badExpr = sanitizeRecipe({ ...SIR, rules: ['s = window.alert(1)'] });
  assert.equal(badExpr, null);

  assert.equal(sanitizeRecipe({ ...SIR, vars: [], rules: [] }), null);
  assert.equal(sanitizeRecipe({ ...SIR, state: [] }), null);
  assert.equal(sanitizeRecipe({ ...SIR, vars: [{ key: 'dt', min: 0, max: 1, value: 0.5 }] }), null);

  const keep = sanitizeRecipe({
    ...SIR,
    readouts: [{ label: '坏', expr: 'fetch(1)' }, { label: '好', expr: 'i' }]
  });
  assert.equal(keep.params.readouts.length, 1);
  assert.equal(keep.params.readouts[0].label, '好');
});

test('sanitizePredict 收敛先猜问题与选项', () => {
  assert.deepEqual(sanitizePredict({ question: '把滑杆调大，结果会？', options: ['变大', '变小', '不变', '多出来的'] }), {
    question: '把滑杆调大，结果会？',
    options: ['变大', '变小', '不变']
  });
  assert.deepEqual(sanitizePredict('先猜：哪边更划算？'), { question: '先猜：哪边更划算？', options: [] });
  assert.deepEqual(sanitizePredict({ options: ['甲', '乙'] }), { question: '动一动之后，结果会怎么变？', options: ['甲', '乙'] });
  assert.equal(sanitizePredict(null), null);
  assert.equal(sanitizePredict({ options: ['只有一个'] }), null);
});

test('sim 接入配方解析与续课快照', () => {
  const parsed = parseExperimentResponse(JSON.stringify(SIR));
  assert.equal(parsed.needed, true);
  assert.equal(parsed.spec.type, 'recipe');
  assert.equal(parsed.spec.params.kind, 'sim');
  const snap = sanitizeInteractive({ type: 'recipe', params: SIR });
  assert.equal(snap.type, 'recipe');
  assert.equal(snap.params.kind, 'sim');
});

test('生成实验解析保留先猜问题', () => {
  const out = parseExperimentResponse(
    '{"needed":true,"title":"先猜测试","height":300,"predict":{"question":"拖到 600 年，七星会…","options":["连成一条线","散开"]}}\n' +
    '---HTML---\n<!doctype html><html><body><p>实验</p></body></html>\n---END---'
  );
  assert.equal(out.spec.type, 'generated');
  assert.equal(out.spec.params.predict.question, '拖到 600 年，七星会…');
  assert.equal(out.spec.params.predict.options.length, 2);
});

test('sim 引擎真的在积分：指数衰减约等于 1/e', () => {
  const spec = sanitizeRecipe({
    kind: 'sim',
    vars: [{ key: 'k', min: 0, max: 2, step: 0.001, value: 1 }],
    state: [{ key: 'x', init: 1 }],
    dt: 0.01,
    rules: ['x = x - k*x*dt']
  });
  const engine = createSimEngine(spec.params);
  for (let i = 0; i < 100; i++) assert.equal(engine.step(), true);
  assert.ok(Math.abs(engine.state().x - Math.exp(-1)) < 0.01);
  assert.ok(Math.abs(engine.time() - 1) < 1e-9);
});

test('sim 引擎在发散时停下并报告', () => {
  const spec = sanitizeRecipe({
    kind: 'sim',
    vars: [{ key: 'k', min: 0, max: 10, step: 0.01, value: 2 }],
    state: [{ key: 'x', init: 1 }],
    dt: 0.05,
    rules: ['x = x * k']
  });
  const engine = createSimEngine(spec.params);
  let ok = true;
  let steps = 0;
  for (; steps < 100 && ok; steps++) ok = engine.step();
  assert.equal(ok, false);
  assert.ok(steps < 100);
});
