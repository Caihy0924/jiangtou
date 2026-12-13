import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStats, formatStats } from '../js/exp-stats.js';

test('normalizeStats 补齐字段并收敛非法值', () => {
  const s = normalizeStats({ cases: '12', mounted: -3, readout: 1e12, reloads: 1.6 });
  assert.equal(s.cases, 12);
  assert.equal(s.mounted, 0);
  assert.equal(s.readout, 1e9);
  assert.equal(s.reloads, 2);
  assert.equal(s.failed, 0);
  assert.equal(s.recipes, 0);
  assert.equal(normalizeStats(null).cases, 0);
});

test('formatStats 计算挂载率与读数率', () => {
  const f = formatStats({ cases: 4, mounted: 3, readout: 2, reloads: 1, regens: 1, recipes: 5, recipeReadouts: 5 });
  assert.equal(f.mountedRate, 75);
  assert.equal(f.readoutRate, 50);
  assert.equal(f.recipeReadoutRate, 100);
  assert.equal(f.retryCount, 2);
});

test('formatStats 零样本不产生 NaN', () => {
  const f = formatStats(null);
  assert.equal(f.mountedRate, 0);
  assert.equal(f.readoutRate, 0);
  assert.equal(f.recipeReadoutRate, 0);
  assert.equal(f.retryCount, 0);
});
