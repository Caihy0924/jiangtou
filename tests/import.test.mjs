import test from 'node:test';
import assert from 'node:assert/strict';
import { importTitle, cleanIncoming, buildImportMarkdown } from '../js/import-text.js';

test('importTitle 从文件名取标题', () => {
  assert.equal(importTitle('C:\\Users\\me\\cell-energy.html'), 'cell-energy');
  assert.equal(importTitle('openmaic-课程.HTML'), 'openmaic-课程');
  assert.equal(importTitle('  '), '外部互动课件');
  assert.equal(importTitle('x'.repeat(200) + '.html').length, 80);
});

test('cleanIncoming 去掉标签与控制字符并限长', () => {
  assert.equal(cleanIncoming('<b>水温</b>\u0000 50℃'), 'b 水温 /b 50℃');
  assert.equal(cleanIncoming('  多个   空格  '), '多个 空格');
  assert.equal(cleanIncoming('x'.repeat(700)).length, 600);
});

test('buildImportMarkdown 生成三段记录', () => {
  const text = buildImportMarkdown({
    title: '细胞能量',
    date: '2026-12-13',
    prediction: '拖温度会更快',
    readout: '转化 62% · 温度 80℃',
    explain: '温度越高反应越快'
  });
  assert.match(text, /细胞能量/);
  assert.match(text, /你猜：拖温度会更快/);
  assert.match(text, /看到：转化 62% · 温度 80℃/);
  assert.match(text, /你的解释：温度越高反应越快/);

  const empty = buildImportMarkdown({ title: '空' });
  assert.doesNotMatch(empty, /你猜/);
});
