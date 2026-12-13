import test from 'node:test';
import assert from 'node:assert/strict';
import { midiFromPitch, midiToName, freqOfMidi, patternBeats } from '../js/music.js';
import { sanitizeRecipe, parseExperimentResponse } from '../js/sanitize.js';

const MUSIC = {
  needed: true,
  kind: 'music',
  title: '大三度为什么听起来更亮',
  tempo: 120,
  patterns: [
    { label: '大三度', notes: ['C4', 'E4'] },
    { label: '小三度', notes: [{ pitch: 'C4', beats: 1.5 }, { pitch: 'Eb4', beats: 0.5 }] }
  ],
  predict: { question: '哪一段更亮？', options: ['大三度', '小三度'] }
};

const CHEM = {
  needed: true,
  kind: 'chem',
  title: '铁为什么会生锈',
  reactants: [
    { formula: 'Fe', name: '铁', coef: 4, color: '#8a8f98' },
    { formula: 'O2', name: '氧气', coef: 3, color: 'not-a-color' }
  ],
  products: [{ formula: 'Fe2O3', name: '氧化铁', coef: 2, color: '#b4552d' }],
  condition: '潮湿空气',
  type: 'oxidation',
  energy: 'exo',
  phenomenon: '表面变成红褐色',
  temp: 25,
  predict: { question: '温度升高，生锈会…', options: ['更快', '更慢', '不变'] }
};

test('音名 / MIDI / 频率换算', () => {
  assert.equal(midiFromPitch('C4'), 60);
  assert.equal(midiFromPitch('A4'), 69);
  assert.equal(midiFromPitch('F#4'), 66);
  assert.equal(midiFromPitch('Bb3'), 58);
  assert.equal(midiFromPitch('60'), 60);
  assert.equal(midiFromPitch('H4'), null);
  assert.equal(midiFromPitch('C10'), null);
  assert.equal(midiToName(60), 'C4');
  assert.equal(Math.round(freqOfMidi(69)), 440);
  assert.equal(patternBeats(MUSIC.patterns[1].notes), 2);
});

test('sanitizeRecipe 接受 music 并收敛', () => {
  const spec = sanitizeRecipe(MUSIC);
  assert.equal(spec.type, 'recipe');
  assert.equal(spec.params.kind, 'music');
  assert.equal(spec.params.form, '旋律与音阶');
  assert.equal(spec.params.patterns.length, 2);
  assert.equal(spec.params.patterns[0].notes[1].midi, 64);
  assert.equal(spec.params.patterns[1].notes[0].beats, 1.5);
  assert.equal(spec.params.tempo, 120);
  assert.deepEqual(spec.params.predict, { question: '哪一段更亮？', options: ['大三度', '小三度'] });

  const bad = sanitizeRecipe({ ...MUSIC, patterns: [{ label: '空', notes: ['H4', 'C4'] }] });
  assert.equal(bad, null);
});

test('sanitizeRecipe 接受 chem 并收敛', () => {
  const spec = sanitizeRecipe(CHEM);
  assert.equal(spec.params.kind, 'chem');
  assert.equal(spec.params.form, '反应示意');
  assert.equal(spec.params.reactants.length, 2);
  assert.equal(spec.params.reactants[0].coef, 4);
  assert.equal(spec.params.reactants[1].color, '');
  assert.equal(spec.params.products[0].formula, 'Fe2O3');
  assert.equal(spec.params.energy, 'exo');
  assert.equal(spec.params.temp, 25);

  const bad = sanitizeRecipe({ ...CHEM, energy: 'boom', reactants: [] });
  assert.equal(bad, null);

  const clamp = sanitizeRecipe({ ...CHEM, reactants: [{ formula: 'Fe', coef: 99, color: '#ABCDEF' }] });
  assert.equal(clamp.params.reactants[0].coef, 9);
  assert.equal(clamp.params.reactants[0].color, '#ABCDEF');

  const neutral = sanitizeRecipe({ ...CHEM, energy: 'boom' });
  assert.equal(neutral.params.energy, 'neutral');
});

const DIAGRAM = {
  needed: true,
  kind: 'diagram',
  title: '细胞的能量从哪来',
  viewBox: [100, 60],
  shapes: [
    { type: 'rect', x: 6, y: 6, w: 88, h: 48, fill: '#20201e', stroke: '#d97757', label: '细胞' },
    { type: 'circle', cx: 32, cy: 30, r: 9, fill: '#7fa6b8', label: '线粒体' },
    { type: 'arrow', x1: 45, y1: 30, x2: 70, y2: 30, label: '供能' },
    { type: 'text', x: 82, y: 30, text: 'ATP' },
    { type: 'nope', label: '忽略' }
  ],
  predict: { question: '哪个结构负责供能？', options: ['细胞核', '线粒体', '细胞膜'] }
};

test('sanitizeRecipe 接受 diagram 并收敛坐标', () => {
  const spec = sanitizeRecipe(DIAGRAM);
  assert.equal(spec.params.kind, 'diagram');
  assert.equal(spec.params.form, '图示');
  assert.equal(spec.params.viewBox[0], 100);
  assert.equal(spec.params.shapes.length, 4);
  assert.equal(spec.params.shapes[1].cx, 32);
  assert.equal(spec.params.shapes[3].label, 'ATP');
  assert.ok(spec.params.shapes[0].x >= 0 && spec.params.shapes[0].x <= 100);

  const clamped = sanitizeRecipe({
    ...DIAGRAM,
    shapes: [{ type: 'circle', cx: 999, cy: -20, r: 999, label: '越界' }]
  });
  assert.ok(clamped.params.shapes[0].cx <= 100);
  assert.ok(clamped.params.shapes[0].cy >= 0);
  assert.ok(clamped.params.shapes[0].r <= 30);

  const empty = sanitizeRecipe({ ...DIAGRAM, shapes: [{ type: 'nope' }] });
  assert.equal(empty, null);
});

const TRACE = {
  needed: true,
  kind: 'trace',
  title: '二分查找为什么每次砍一半',
  input: 'a=[1,3,5,7,9,11,13,15]，target=11',
  code: ['l = 0; r = 7', 'while (l <= r) {', '  mid = (l + r) / 2', '  if (a[mid] < target) l = mid + 1;', '  else if (a[mid] > target) r = mid - 1;', '  else return mid', '}'],
  steps: [
    { line: 1, state: { l: 0, r: 7 }, note: '区间是整个数组' },
    { line: 3, state: { l: 0, r: 7, mid: 3 }, note: '先看中间 7' },
    { line: 4, state: { l: 4, r: 7 }, note: '砍掉左半' },
    { line: 6, state: { l: 4, r: 7, mid: 5, bad: { nested: true } }, note: '找到了' }
  ],
  predict: { question: '最多几步？', options: ['1 步', '2–3 步', '7 步'] }
};

test('sanitizeRecipe 接受 trace 并收敛行号与变量', () => {
  const spec = sanitizeRecipe(TRACE);
  assert.equal(spec.params.kind, 'trace');
  assert.equal(spec.params.form, '算法追踪');
  assert.equal(spec.params.code.length, 7);
  assert.ok(spec.params.code[3].includes('<'));
  assert.ok(spec.params.code[3].includes('target'));
  assert.equal(spec.params.steps.length, 4);
  assert.equal(spec.params.steps[3].line, 6);
  assert.equal(spec.params.steps[2].state.l, 4);
  assert.equal(typeof spec.params.steps[3].state.bad, 'string');
  assert.deepEqual(spec.params.predict, { question: '最多几步？', options: ['1 步', '2–3 步', '7 步'] });

  const clamped = sanitizeRecipe({
    ...TRACE,
    steps: [{ line: 99, state: { 'a-b': 1 }, note: '' }, { line: -3, state: { l: 0 }, note: '' }]
  });
  assert.equal(clamped.params.steps[0].line, 7);
  assert.equal(clamped.params.steps[0].state.ab, 1);
  assert.equal(clamped.params.steps[1].line, 1);

  assert.equal(sanitizeRecipe({ ...TRACE, steps: [{ line: 1, state: {} }] }), null);
  assert.equal(sanitizeRecipe({ ...TRACE, code: [] }), null);
});

test('music / chem 走配方 JSON 解析', () => {
  const music = parseExperimentResponse(JSON.stringify(MUSIC));
  assert.equal(music.spec.params.kind, 'music');
  const chem = parseExperimentResponse(JSON.stringify(CHEM));
  assert.equal(chem.spec.params.kind, 'chem');
});
