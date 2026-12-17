import assert from 'node:assert/strict';
import test from 'node:test';
import { conditions, createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';
import { episodes } from '../../../assets/xiaoman/core/episodes.mjs';
import { choose } from '../../../assets/xiaoman/core/traits.mjs';
import { createSecrets } from '../../../assets/xiaoman/core/secrets.mjs';

// Replay the same visitors under each forecast. Count a gesture once per
// visit, regardless of its duration or how often it repeats.
function visits(sky, temperature, count = 128, fps = 4) {
  const counts = {};
  for (let seed = 1; seed <= count; seed++) {
    let n = seed;
    const random = () => ((n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296);
    const pet = createBehavior(random);
    const {state} = pet;
    const events = createSecrets(random, () => false);
    state.stage = { episodes, prepare: () => true, react: () => null };
    state.days = { events, pick: (pool, rng, feeling, w) => choose(pool, rng, [0,0,0,0,0], feeling, w) };
    state.weather = conditions({sky, temperature, intensity:.75, flow:.1, sun:.75,
      season:sky === 'snow' ? 'winter' : 'summer', period:'day'});
    const seen = new Set();
    for (let i = 0; i < 30 * fps; i++) {
      events.weather(state);
      pet.tick(1 / fps);
      if (state.action) seen.add(state.action);
    }
    for (const name of seen) counts[name] = (counts[name] || 0) + 1;
  }
  return counts;
}

test('Cold showers favour shelter and warm rain encourages reaching out', () => {
  const cold = visits('rain', 7), warm = visits('rain', 28);
  assert.ok(warm.probe > cold.probe && cold.probe > 0);
  assert.ok(cold.shelter > warm.shelter && cold.bundle > 0);
  assert.equal(warm.bundle, undefined);
});

test('The same snowfall yields more huddling in frost and more melting in a thaw', () => {
  const frost = visits('snow', -10), thaw = visits('snow', 2);
  assert.ok(frost.bundle > thaw.bundle);
  assert.ok(frost.melt < thaw.melt);
});

test('Evening breeze requires daylight near sunset, gentle wind and a dry sky', () => {
  const breeze = overrides => episodes(conditions({
    sky:'clear', period:'day', sun:.95, flow:-.32, ...overrides
  })).includes('evening');
  assert.ok(breeze({}));
  for (const conditions of [{sky:'fog'}, {sky:'rain'}, {sky:'snow'}, {period:'night'},
    {sun:.5}, {flow:.04}, {flow:-.62}]) assert.equal(breeze(conditions), false);
});

test('Heat slows idle pacing while an explicit request still takes priority', () => {
  function delay(temperature) {
    const pet = createBehavior(() => .35);
    pet.state.weather = conditions({sky:'clear', temperature, season:'summer'});
    pet.tick(6);
    assert.equal(pet.state.action,'fan');
    for (let i = 1; i <= 200; i++) {
      pet.tick(.1);
      if (pet.state.turn > 2) {
        pet.interact('tap');
        assert.equal(pet.state.action,'happy');
        return i;
      }
    }
    assert.fail('No second gesture');
  }
  assert.ok(delay(35) > delay(25));
});
