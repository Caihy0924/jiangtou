import test from 'node:test';
import assert from 'node:assert/strict';
import { composeMaterialQuestion } from '../js/material-text.js';
import { composeGapQuestion, sanitizeTeachback } from '../js/teachback-text.js';

test('composeMaterialQuestion 生成带材料的开讲问题', () => {
  const q = composeMaterialQuestion('第一章：递归。\n递归就是自己调用自己。');
  assert.match(q, /我有一份学习材料/);
  assert.match(q, /第一章：递归/);
  assert.match(q, /不要复述全文/);
  assert.equal(composeMaterialQuestion('   '), '');
});

test('composeMaterialQuestion 截断超长材料', () => {
  const q = composeMaterialQuestion('x'.repeat(500), 200);
  assert.match(q, /只发前 200 个字符/);
  assert.ok(q.endsWith('x'.repeat(200)));
});

test('sanitizeTeachback 收敛字段', () => {
  const r = sanitizeTeachback({
    clarity: '<b>清楚</b>',
    gaps: ['a', '', 'b', 1, 2, 3, 4, 5],
    rewrite: 'x'.repeat(999)
  });
  assert.equal(r.clarity.includes('<'), false);
  assert.equal(r.gaps.length, 6);
  assert.equal(r.rewrite.length, 400);
});

test('composeGapQuestion 去重并围绕缺口排课', () => {
  const q = composeGapQuestion('二分', ['边界没交代', '边界没交代', '不变量只是背了']);
  assert.match(q, /缺口/);
  assert.match(q, /边界没交代；不变量只是背了/);
  assert.match(q, /2–3 块/);
});

test('composeGapQuestion 无缺口时改为挑边界讲', () => {
  const q = composeGapQuestion('二分', []);
  assert.match(q, /没有发现明显缺口/);
  assert.match(q, /2 块/);
});
