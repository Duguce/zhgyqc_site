import assert from 'node:assert/strict';
import test from 'node:test';
import { conditions, createBehavior } from '../assets/xiaoman/behavior.mjs';

function companion(data, random = () => 0) {
  const pet = createBehavior(random);
  pet.state.weather = conditions(data);
  return pet;
}

test('Xiaoman uses the landscape season unless temperature or precipitation takes priority', () => {
  for (const [season, expected] of Object.entries({ spring: 'petal', summer: 'fan', autumn: 'leaf', winter: 'hug' })) {
    const pet = companion({ season, sky: 'clear', temperature: '18' });
    pet.tick(5);
    assert.equal(pet.state.action, expected);
  }
  for (const [sky, temperature, expected] of [
    ['rain', '2', 'shake'], ['snow', '0', 'flake'], ['fog', '6', 'tilt'],
    ['clear', '6', 'hug'], ['clouds', '30', 'fan'], ['clear', '15', 'petal']
  ]) {
    const pet = companion({ sky, season: 'spring', temperature, tone: 'cool' });
    pet.tick(5);
    assert.equal(pet.state.action, expected);
  }
  const hot = companion({ temperature: '34' }, () => .9);
  hot.tick(7);
  assert.equal(hot.state.action, 'wipe');
  assert.equal(conditions().cold, false);
  assert.equal(conditions().hot, false);
});

test('Idle actions respect cooldowns, changes of weather and available wing space', () => {
  const pet = companion({ season: 'autumn' });
  pet.tick(4);
  assert.equal(pet.state.action, 'leaf');
  pet.tick(8);
  assert.equal(pet.state.action, 'wag');
  pet.tick(8);
  assert.notEqual(pet.state.action, 'leaf');
  pet.state.weather = conditions({ sky: 'snow', period: 'night' });
  pet.tick(8);
  assert.equal(pet.state.action, 'flake');
  for (const edge of [true, false]) {
    const offline = companion({}, () => .99);
    offline.tick(7, edge);
    assert.equal(offline.state.action === 'spread', !edge);
  }
});

test('Approach, tap and drag override idle gestures without restarting on repeated taps', () => {
  const pet = companion();
  pet.interact('near');
  assert.equal(pet.state.action, 'curious');
  pet.tick(2);
  pet.interact('near');
  assert.equal(pet.state.action, '');
  pet.interact('tap');
  pet.tick(.8);
  pet.interact('tap');
  assert.equal(pet.state.action, 'happy');
  assert.equal(pet.state.start, 2);
  pet.interact('drag', 2700);
  pet.tick(.06);
  assert.ok(0 < pet.state.trail && pet.state.trail < pet.state.sway && pet.state.sway < 1);
  pet.tick(100);
  assert.equal(pet.state.action, 'drag');
  pet.interact('drop');
  assert.equal(pet.state.action, 'land');
  pet.tick(.7);
  assert.equal(pet.state.action, '');
  assert.ok(pet.state.held < .001);
});

test('Xiaoman rests, yawns, sleeps earlier at night and only wakes on direct input', () => {
  for (const period of ['night', 'day']) {
    const pet = companion({ period });
    pet.tick(30);
    assert.ok(pet.state.rest > .95);
    pet.tick(20);
    if (period === 'day') {
      assert.notEqual(pet.state.action, 'yawn');
      pet.tick(40);
    }
    assert.equal(pet.state.action, 'yawn');
    pet.tick(4);
    pet.tick(10);
    pet.interact('near');
    assert.equal(pet.state.action, 'sleep');
    assert.ok(pet.state.curl > .99);
    pet.interact('tap');
    assert.equal(pet.state.action, 'wake');
    pet.tick(1.6);
    assert.equal(pet.state.action, '');
    assert.ok(pet.state.curl < .001);
  }
});
