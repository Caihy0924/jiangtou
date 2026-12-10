import test from 'node:test';
import assert from 'node:assert/strict';
import { selectLabExamples, removeLabEntry } from '../js/lab.js';

const list = [
  { title: '旧实验', form: '滑块＋条形', tags: ['物理'], at: 1 },
  { title: '时间轴样例', form: '时间轴', tags: ['历史', '过程'], at: 2 },
  { title: '经济对照', form: '对照表', tags: ['经济', '取舍'], at: 3 }
];

test('selectLabExamples 按标签命中优先', () => {
  const picked = selectLabExamples(list, '为什么经济选择要看机会成本？', 2);
  assert.equal(picked[0].title, '经济对照');
  assert.equal(picked.length, 2);
});

test('selectLabExamples 标签相同时取较新', () => {
  const picked = selectLabExamples([
    { title: '甲', tags: ['经济'], at: 1 },
    { title: '乙', tags: ['经济'], at: 5 }
  ], '经济');
  assert.equal(picked[0].title, '乙');
});

test('selectLabExamples 无命中时按新近兜底', () => {
  const picked = selectLabExamples(list, '完全无关的问题', 1);
  assert.equal(picked[0].title, '经济对照');
  assert.equal(picked.length, 1);
});

test('selectLabExamples 标题命中加分', () => {
  const picked = selectLabExamples(list, '时间轴样例讲的是什么？', 1);
  assert.equal(picked[0].title, '时间轴样例');
});

test('removeLabEntry 按 id 移除且不动其他条目', () => {
  const items = [
    { id: 'a', title: '甲' },
    { id: 'b', title: '乙' },
    { id: 'c', title: '丙' }
  ];
  const left = removeLabEntry(items, 'b');
  assert.deepEqual(left.map((x) => x.id), ['a', 'c']);
  assert.equal(removeLabEntry(items, '不存在').length, 3);
  assert.equal(removeLabEntry(items, '').length, 3);
  assert.deepEqual(removeLabEntry(null, 'a'), []);
});
