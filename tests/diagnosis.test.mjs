import test from 'node:test';
import assert from 'node:assert/strict';
import { composeDiagnosisQuestion } from '../js/diagnosis-text.js';

test('有漏洞时按漏洞排课，并列出已稳的点', () => {
  const q = composeDiagnosisQuestion('树状数组', [' lowbit 的含义 ', '边界：n=0'], ['区间查询']);
  assert.match(q, /树状数组/);
  assert.match(q, /lowbit 的含义/);
  assert.match(q, /2–4 块/);
  assert.match(q, /已经稳的点：区间查询/);
});

test('没有漏洞时改为挑边界讲', () => {
  const q = composeDiagnosisQuestion('二分', [], ['单调性']);
  assert.match(q, /所有诊断点都答对了/);
  assert.match(q, /2–3 块/);
  assert.doesNotMatch(q, /薄弱点/);
  assert.match(q, /已经稳的点：单调性/);
});

test('去重、限长并给出缺省主题', () => {
  const q = composeDiagnosisQuestion('', ['A', 'A', 'B'], []);
  assert.match(q, /这个主题/);
  assert.match(q, /A；B/);
  assert.match(q, /每块都要落到能用自己的话复述/);
});
