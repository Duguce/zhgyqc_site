import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { optional } from '../../../assets/xiaoman/runtime/load.mjs';

test('Optional imports coalesce, recover once and have a bounded retry budget', async () => {
  const calls = [], mounted = [];
  const load = optional(new AbortController().signal, async url => {
    calls.push(url);
    if (url === 'stage?retry=1') return 42;
    throw Error('offline');
  }, 1);
  const stage = load('stage', m => mounted.push(m));
  stage(); stage();
  const lost = load('lost', assert.fail);
  lost();
  await wait(50);
  lost(); stage();
  assert.deepEqual(mounted,[42]);
  assert.deepEqual(calls.sort(),['lost','lost?retry=1','lost?retry=2','stage','stage?retry=1']);
});

test('Disposal cancels retry timers and late module initialization', async () => {
  const owner = new AbortController();
  let finish, calls = 0;
  const load = optional(owner.signal, url => {
    calls++;
    return url === 'slow' ? new Promise(resolve => { finish = resolve; }) : Promise.reject();
  }, 1);
  load('slow',assert.fail)();
  load('lost',assert.fail)();
  await Promise.resolve();
  owner.abort();
  finish({});
  load('ignored',assert.fail)();
  await wait(10);
  assert.equal(calls,2);
});

import { createController } from '../../../assets/xiaoman/core/controller.mjs';
import { schedule } from '../../../assets/xiaoman/core/behavior.mjs';

test('The optional clock adopts a flight or drag already in progress', () => {
  const c = createController();
  c.act('fly');
  c.tick(.85);
  c.enable(schedule);
  c.tick(.66);
  assert.equal(c.state.action, '');
  const d = createController();
  d.interact('drag', 200, 300);
  d.enable(schedule);
  d.tick(.03);
  assert.equal(d.state.action, 'drag');
  d.interact('drop');
  assert.ok(d.state.impact > 0);
  d.tick(1);
  assert.equal(d.state.action, '');
});
