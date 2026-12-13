import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotFromDyn, normalizeDynSnapshot } from '../js/resume.js';

function makeDyn() {
  return {
    question: '为什么天空是蓝色的？',
    title: '瑞利散射',
    plan: ['先看光', '再看散射'],
    history: [{ title: '先看光', verdict: 'firm', note: '答得干脆' }],
    current: {
      _key: 'b:再看散射',
      title: '再看散射',
      body: ['短波更容易被散射。'],
      probe: { question: '为什么偏蓝？', options: ['红波长更短', '蓝波长更短'], correct: 1, note: '对', explain: '错在波长' },
      interactive: { type: 'binary-line', params: { n: 8, boundary: 3 } }
    },
    calls: 4,
    tokens: 2300,
    deepens: 1,
    alts: 0,
    reexplained: false,
    experiments: [{
      key: 'b:先看光',
      blockTitle: '先看光',
      title: '光谱条',
      form: '滑块',
      readout: { label: '波长', summary: '蓝光散射更强', explain: '' },
      explain: '我拖了滑块'
    }],
    genTried: { 'b:先看光': true },
    genFails: {},
    genCount: 1
  };
}

const NOW = 1790000000000;

test('snapshotFromDyn → normalizeDynSnapshot 往返保留课堂内容', () => {
  const snap = snapshotFromDyn(makeDyn(), NOW);
  assert.equal(snap.v, 1);
  const back = normalizeDynSnapshot(snap, NOW);
  assert.equal(back.dyn.title, '瑞利散射');
  assert.equal(back.dyn.plan.length, 2);
  assert.equal(back.dyn.history[0].verdict, 'firm');
  assert.equal(back.dyn.current.probe.correct, 1);
  assert.equal(back.dyn.current.interactive.type, 'binary-line');
  assert.equal(back.dyn.experiments[0].readout.summary, '蓝光散射更强');
  assert.equal(back.dyn.tokens, 2300);
  assert.equal(back.dyn.genTried['b:先看光'], true);
});

test('诊断结果随续课快照保留', () => {
  const d = makeDyn();
  d.diagnosis = { topic: '概率', weak: ['条件概率', '独立'], firm: ['样本空间'] };
  const back = normalizeDynSnapshot(snapshotFromDyn(d, NOW), NOW);
  assert.equal(back.dyn.diagnosis.topic, '概率');
  assert.deepEqual(back.dyn.diagnosis.weak, ['条件概率', '独立']);
  assert.deepEqual(back.dyn.diagnosis.firm, ['样本空间']);
});

test('normalizeDynSnapshot 丢弃过期、版本不符与坏块', () => {
  const snap = snapshotFromDyn(makeDyn(), NOW);
  assert.equal(normalizeDynSnapshot({ ...snap, v: 2 }, NOW), null);
  assert.equal(normalizeDynSnapshot({ ...snap, at: NOW - 31 * 24 * 3600 * 1000 }, NOW), null);
  const bad = JSON.parse(JSON.stringify(snap));
  bad.dyn.current.probe.options = ['只有一个'];
  assert.equal(normalizeDynSnapshot(bad, NOW), null);
});

test('generated 实验在续课时被保留', () => {
  const dyn = makeDyn();
  dyn.current.interactive = {
    type: 'generated',
    params: { html: '<p>x</p>', height: 320, title: '小实验', form: '视角切换×滑块', tags: ['光'] }
  };
  const back = normalizeDynSnapshot(snapshotFromDyn(dyn, NOW), NOW);
  assert.equal(back.dyn.current.interactive.type, 'generated');
  assert.match(back.dyn.current.interactive.params.html, /<p>x<\/p>/);
});

test('recipe 实验在续课时被保留', () => {
  const dyn = makeDyn();
  dyn.current.interactive = {
    type: 'recipe',
    params: {
      kind: 'slider-bars', title: '工资与机会成本', form: '滑杆＋条形',
      slider: { label: '月薪', min: 0, max: 10000, step: 500, value: 5000, unit: '元' },
      bars: [{ label: 'A', base: 0, per: 1 }, { label: 'B', base: 10000, per: -1 }],
      conclusion: ''
    }
  };
  const back = normalizeDynSnapshot(snapshotFromDyn(dyn, NOW), NOW);
  assert.equal(back.dyn.current.interactive.type, 'recipe');
  assert.equal(back.dyn.current.interactive.params.kind, 'slider-bars');
});

test('刷新时生成中的块不记为已尝试，失败过的保留', () => {
  const dyn = makeDyn();
  dyn.current._key = 'b:再看散射';
  dyn.genTried = { 'b:再看散射': true, 'b:先看光': true };
  dyn.genFails = {};
  const snap = snapshotFromDyn(dyn, NOW);
  assert.equal(snap.dyn.genTried['b:再看散射'], undefined);
  assert.equal(snap.dyn.genTried['b:先看光'], true);

  dyn.genFails = { 'b:再看散射': 2 };
  const snap2 = snapshotFromDyn(dyn, NOW);
  assert.equal(snap2.dyn.genTried['b:再看散射'], true);
});
