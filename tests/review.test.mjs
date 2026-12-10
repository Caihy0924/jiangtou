import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitShaky,
  mergeShaky,
  filterDue,
  applyGrade,
  dueLabel,
  normalizeQueue,
  REVIEW_STEPS
} from '../js/review-store.js';

const NOW = 1790000000000;
const DAY = 24 * 3600 * 1000;

test('splitShaky 拆出知识点与原因', () => {
  assert.deepEqual(splitShaky('先看光：当时把波长说反了'), { point: '先看光', why: '当时把波长说反了' });
  assert.deepEqual(splitShaky('只有知识点'), { point: '只有知识点', why: '' });
});

test('mergeShaky 新点现在到期，重复点只更新原因', () => {
  let list = mergeShaky([], '瑞利散射', ['先看光：把波长说反了'], NOW);
  assert.equal(list.length, 1);
  assert.equal(list[0].point, '先看光');
  assert.equal(list[0].due, NOW);
  assert.equal(list[0].step, 0);

  list = mergeShaky(list, '瑞利散射', ['先看光：这次说对了但慢'], NOW + 1000);
  assert.equal(list.length, 1);
  assert.equal(list[0].why, '这次说对了但慢');
  assert.equal(list[0].due, NOW);
  assert.equal(list[0].last, NOW + 1000);

  list = mergeShaky(list, '另一课', ['先看光'], NOW);
  assert.equal(list.length, 2);
});

test('filterDue 只挑到期并按到期时间排', () => {
  const list = [
    { id: 'a', point: 'A', due: NOW + DAY, at: 1 },
    { id: 'b', point: 'B', due: NOW - 10, at: 2 },
    { id: 'c', point: 'C', due: NOW - 5, at: 3 }
  ];
  const due = filterDue(list, NOW);
  assert.deepEqual(due.map((x) => x.id), ['b', 'c']);
});

test('applyGrade 答稳顺延、答错回炉', () => {
  const base = [
    { id: 'a', point: 'A', topic: 'T', step: 0, due: NOW, lapses: 0, at: NOW, last: 0 },
    { id: 'b', point: 'B', topic: 'T', step: 2, due: NOW, lapses: 0, at: NOW, last: 0 }
  ];
  const { list, summary } = applyGrade(base, [{ id: 'a', ok: true }, { id: 'b', ok: false }], NOW);
  assert.equal(list[0].step, 1);
  assert.equal(list[0].due, NOW + DAY);
  assert.equal(list[1].step, 0);
  assert.equal(list[1].lapses, 1);
  assert.equal(list[1].due, NOW + DAY);
  assert.equal(summary.length, 2);
});

test('dueLabel 说人话', () => {
  assert.equal(dueLabel(NOW, NOW), '现在');
  assert.equal(dueLabel(NOW + DAY, NOW), '明天');
  assert.equal(dueLabel(NOW + 3 * DAY, NOW), '3 天后');
});

test('normalizeQueue 丢弃坏条目并按 id 去重', () => {
  const list = normalizeQueue([
    { id: 'a', point: '甲' },
    { id: 'a', point: '重复' },
    { point: '' },
    null,
    { point: '乙', step: 99, due: -5 }
  ], NOW);
  assert.equal(list.length, 2);
  assert.equal(list[0].point, '甲');
  assert.equal(list[1].step, REVIEW_STEPS.length - 1);
});
