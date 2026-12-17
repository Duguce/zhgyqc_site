import test from 'node:test';
import assert from 'node:assert/strict';
import { renderFrame } from '../../../assets/xiaoman/runtime/frame.mjs';

test('Homepage and Studio render the same frame in rig, wheel, prop order', () => {
  const calls = [];
  const state = { action: 'feed' };
  const layer = name => ({ render(frame, still) {
    assert.equal(frame, state);
    calls.push([name, still]);
  } });
  const wheel = layer('wheel'), life = layer('life');
  const pose = (frame, overlay) => {
    assert.equal(frame, state);
    calls.push(['pose', overlay]);
  };
  renderFrame(state, pose, wheel, life);
  assert.deepEqual(calls, [['pose', life], ['wheel', false], ['life', false]]);
  calls.length = 0;
  renderFrame(state, pose, wheel, life, true);
  assert.deepEqual(calls, [['pose', null], ['wheel', true], ['life', true]]);
});

test('The base rig paints while optional modules are still loading', () => {
  let drawn = false;
  renderFrame({}, (_, overlay) => {
    assert.equal(overlay, undefined);
    drawn = true;
  });
  assert.ok(drawn);
});
