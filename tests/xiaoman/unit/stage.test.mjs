import assert from 'node:assert/strict';
import test from 'node:test';
import { pointerGestures } from '../../../assets/xiaoman/input/pointer.mjs';
import { durations, episodes } from '../../../assets/xiaoman/core/episodes.mjs';
import { conditions, createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';
import { createTraits } from '../../../assets/xiaoman/core/traits.mjs';

test('Weather stories fit actual conditions and leave room for existing actions', () => {
  const scenes = options => episodes(conditions(options));
  assert.deepEqual(scenes({}), []);
  assert.deepEqual(scenes({ sky: 'clear', season: 'spring', temperature: 16 }), ['sunbathe', 'blossoms']);
  assert.deepEqual(scenes({ sky: 'clear', season: 'autumn', temperature: 3 }), ['maple']);
  assert.deepEqual(scenes({ sky: 'clear', period: 'night', season: 'spring' }), ['stargaze']);
  assert.deepEqual(scenes({ sky: 'rain', flow: -.95, season: 'spring' }), ['probe', 'gust']);
  assert.deepEqual(scenes({ sky: 'snow', temperature: -10, season: 'autumn' }), ['snowball', 'melt', 'bundle']);
  const pet = createBehavior(() => .999);
  pet.state.stage = { ...pointerGestures(), episodes, durations };
  pet.state.weather = conditions({ sky: 'snow', temperature: -12 });
  pet.tick(7);
  assert.equal(pet.state.action, 'bundle');
  for (const [name, length] of Object.entries(durations)) {
    pet.act(name);
    pet.tick(length + .01);
    assert.notEqual(pet.state.action, name);
    pet.act(name);
    pet.interact('menu');
    assert.equal(pet.state.action, 'menu');
    pet.act(name);
    pet.interact('drag');
    assert.equal(pet.state.action, 'drag');
    pet.interact('menu');
    assert.equal(pet.state.action, 'drag');
    pet.interact('drop');
  }
});

test('Nose and forehead dwell are distinct, interruptible and rate limited', () => {
  const p = pointerGestures();
  p.point(.02, -.28, 0);
  assert.equal(p.react({ time: 1 }), undefined);
  assert.equal(p.react({ time: 1.9 }), 'nuzzle');
  p.point(0, -.3, 6000);
  p.react({ time: 6 });
  assert.equal(p.react({ time: 7 }), undefined);
  p.point(0, 0, 9000);
  p.react({ time: 9 });
  p.point(.02, 0, 9800);
  assert.equal(p.react({ time: 10.4 }), undefined);
  assert.equal(p.react({ time: 10.7 }), 'sneeze');
  for (const action of ['menu', 'sleep', 'feed', 'fly', 'drag', 'wake']) {
    p.point(0, -.3, 15000);
    p.react({ time: 15 });
    p.react({ action, time: 16 });
    assert.equal(p.react({ time: 18 }), undefined);
  }
});

test('An orbit, deliberate zigzag and sudden approach use different signals', () => {
  for (const sign of [-1, 1]) {
    const p = pointerGestures();
    for (let i = 0; i <= 28; i++) {
      const a = sign * i * Math.PI / 14;
      p.point(.58 * Math.cos(a), .58 * Math.sin(a), i * 65);
    }
    assert.equal(p.react({ time: 2 }), 'circle');
    assert.equal(p.direction, sign);
  }
  const p = pointerGestures(() => 0);
  for (let i = 0; i < 6; i++) p.point((i % 2 ? .1 : -.1), .22, 60 * i);
  assert.equal(p.react({ time: 1 }), undefined);
  for (let i = 0; i < 4; i++) p.point(i % 2 ? .74 : -.74, .1, 1000 + 136 * i);
  assert.equal(p.react({ action: 'curious', time: 2 }), 'swat');
  p.point(1.5, .1, 8000);
  p.point(.2, 0, 8024);
  assert.equal(p.react({ time: 8 }), undefined);
  assert.equal(p.react({ time: 8.2 }), 'startle');
  p.point(.01, 0, 14000);
  p.react({ time: 14 });
  p.clear();
  assert.equal(p.react({ time: 16 }), undefined);
});

test('Restarting the animation clock drops stale dwell and cooldown timers', () => {
  const p = pointerGestures();
  for (const time of [240, 2]) {
    p.react({ time });
    p.point(.01, -.27, 1000);
    p.react({ time: time + .1 });
    assert.equal(p.react({ time: time + 1.1 }), 'nuzzle');
  }
});

test('After a dizzy landing, caution fades or a gentle pet reassures immediately', () => {
  const { input, mood } = createTraits();
  const pet = createBehavior();
  const s = pet.state;
  for (const sign of [1, -1, 1, -1]) {
    input(s, 'drag', sign * 910, 0, [sign * 50, 0]);
    pet.interact('drag', sign * 910);
    pet.tick(.08);
  }
  pet.interact(input(s, 'drop'));
  assert.equal(mood(s), 'dizzy');
  pet.tick(3);
  assert.equal(mood(s), 'wary');
  assert.equal(mood({ ...s, time: s.time + 12 }), 'calm');
  input(s, 'pet');
  assert.equal(mood(s), 'happy');
});
