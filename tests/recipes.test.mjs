import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRecipe, sanitizeInteractive, parseExperimentResponse } from '../js/sanitize.js';

const SLIDER = {
  needed: true,
  kind: 'slider-bars',
  title: '工资越高真的越划算吗',
  slider: { label: '去上班的月薪', min: 3000, max: 15000, step: 500, value: 8000, unit: '元' },
  bars: [
    { label: '账面利润', base: 10000, per: 0 },
    { label: '机会成本', base: 0, per: 1 },
    { label: '经济利润', base: 10000, per: -1 }
  ],
  conclusion: '工资越高，机会成本越大。'
};

test('sanitizeRecipe 接受四种配方并补默认形式名', () => {
  const s = sanitizeRecipe(SLIDER);
  assert.equal(s.type, 'recipe');
  assert.equal(s.params.kind, 'slider-bars');
  assert.equal(s.params.form, '滑杆＋条形');
  assert.equal(s.params.bars.length, 3);
  assert.equal(s.params.slider.value, 8000);

  const ab = sanitizeRecipe({ kind: 'ab-toggle', a: { label: '甲', value: 1 }, b: { value: -2 } });
  assert.equal(ab.params.form, 'A/B 对比');
  assert.equal(ab.params.b.label, 'B');

  const tl = sanitizeRecipe({
    kind: 'timeline',
    events: [{ at: '1', label: '一', text: 'x' }, { at: '2', label: '二', text: 'y' }]
  });
  assert.equal(tl.params.form, '时间轴');
  assert.equal(tl.params.events.length, 2);

  const cl = sanitizeRecipe({
    kind: 'classify',
    buckets: ['站得住', '站不住'],
    items: [{ text: '甲', bucket: 0 }, { text: '乙', bucket: 5 }]
  });
  assert.equal(cl.params.form, '分类判断');
  assert.equal(cl.params.items[1].bucket, 1);
});

test('sanitizeRecipe 收敛数字与长度', () => {
  const s = sanitizeRecipe({
    kind: 'slider-bars',
    title: 'T'.repeat(100),
    slider: { min: 10, max: 5, step: 0, value: 99999, unit: '<b>元</b>' },
    bars: [{ label: 'A', base: 1e9, per: 0 }, { label: 'B', base: 0, per: -1e9 }]
  });
  assert.equal(s.params.title.length, 80);
  assert.ok(s.params.slider.max > s.params.slider.min);
  assert.ok(s.params.slider.step > 0);
  assert.ok(s.params.slider.value <= s.params.slider.max);
  assert.equal(s.params.bars[0].base, 1e6);
  assert.equal(s.params.bars[1].per, -1e6);
  assert.equal(s.params.slider.unit.includes('<'), false);
});

test('sanitizeRecipe 拒绝不合格的配方', () => {
  assert.equal(sanitizeRecipe({ kind: 'nope' }), null);
  assert.equal(sanitizeRecipe({ kind: 'slider-bars', bars: [{ label: 'A', base: 1, per: 0 }] }), null);
  assert.equal(sanitizeRecipe({ kind: 'timeline', events: [{ label: '只有一条' }] }), null);
  assert.equal(sanitizeRecipe({ kind: 'classify', buckets: ['只有一个'], items: [{ text: '甲' }, { text: '乙' }] }), null);
  assert.equal(sanitizeRecipe({ kind: 'classify', buckets: ['A', 'B'], items: [{ text: '' }, { text: '' }] }), null);
});

test('sanitizeInteractive 接受 recipe 类型', () => {
  const spec = sanitizeInteractive({ type: 'recipe', params: SLIDER });
  assert.equal(spec.type, 'recipe');
  assert.equal(spec.params.kind, 'slider-bars');
});

test('sanitizeRecipe 把粗滑杆细化到范围的 1/100', () => {
  const coarse = sanitizeRecipe({
    kind: 'slider-bars',
    slider: { min: 0, max: 100, step: 25, value: 50 },
    bars: [{ label: 'A', base: 0, per: 1 }, { label: 'B', base: 100, per: -1 }]
  });
  assert.ok(coarse.params.slider.step <= 1);
  assert.ok(coarse.params.slider.step > 0);
});

test('parseExperimentResponse 识别配方 JSON（含代码块）', () => {
  const out = parseExperimentResponse(JSON.stringify(SLIDER));
  assert.equal(out.needed, true);
  assert.equal(out.spec.type, 'recipe');
  assert.equal(out.spec.params.kind, 'slider-bars');

  const fenced = parseExperimentResponse('```json\n' + JSON.stringify(SLIDER) + '\n```');
  assert.equal(fenced.spec.type, 'recipe');

  const bad = parseExperimentResponse('{"needed":true,"kind":"nope","title":"x"}');
  assert.ok(bad.error);
  assert.equal(bad.spec, undefined);
});
