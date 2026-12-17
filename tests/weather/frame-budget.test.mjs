import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameBudget } from '../../themes/qinglan/assets/js/weather/frame-budget.mjs';

test('occasional spikes are ignored, sustained pressure backs off and sustained recovery restores cadence', () => {
  const budget = frameBudget(false);
  const frames = (n, cost, gap) => {
    for (let i = 0; i < n; i++) budget.record(cost, gap);
  };
  frames(1, 20, 90);
  frames(29, 1, 33);
  assert.equal(budget.interval, 32);
  frames(30, 11, 34);
  assert.equal(budget.interval, 49);
  frames(60, 2, 50);
  assert.equal(budget.interval, 49);
  frames(30, 2, 50);
  assert.equal(budget.interval, 32);
  frames(30, 2, 67);
  assert.equal(budget.interval, 49);
});

test('economical devices keep their existing cap', () => {
  const budget = frameBudget(true);
  for (let i = 0; i < 120; i++) budget.record(1, 50);
  assert.equal(budget.interval, 49);
});
