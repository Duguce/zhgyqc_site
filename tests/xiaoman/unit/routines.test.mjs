import test from 'node:test';
import assert from 'node:assert/strict';
import { createBehavior, conditions } from '../../../assets/xiaoman/core/behavior.mjs';
import { duration } from '../../../assets/xiaoman/core/actions.mjs';
import { createFeeling } from '../../../assets/xiaoman/core/feeling.mjs';
import { episodes } from '../../../assets/xiaoman/core/episodes.mjs';

function instance(random = () => 0) {
  const pet = createBehavior(random);
  pet.state.stage = { episodes, react() {} };
  return pet;
}

test('Only completed gestures get a follow-up and each routine cools down independently', () => {
  for (const [first, second] of [['wake','tidy'], ['feed','sated'], ['pet','cuddle']]) {
    const { state, tick, interact } = instance();
    interact(first);
    tick(duration[first]);
    assert.equal(state.action, second);
    assert.equal(state.source, 'idle');
    interact('menu');
    tick(8);
    assert.equal(state.action, 'menu');
    interact(first);
    tick(duration[first] + .01);
    assert.notEqual(state.action, second);
    interact(first);
    tick(.1);
    interact('drag');
    tick(24);
    assert.equal(state.action, 'drag');
    interact('drop');
    tick(.7);
    assert.equal(state.action, '');
  }
});

test('Weather and visible quiet time select a bedtime sequence that can be interrupted', () => {
  for (const [period, sky, name] of [['day','clear','windDown'], ['night','clear','moonlit'], ['night','rain','windDown']]) {
    const pet = instance();
    pet.state.weather = conditions({ period, sky });
    pet.tick(period === 'night' ? 45 : 85);
    assert.equal(pet.state.action, name);
    pet.tick(duration[name]);
    assert.equal(pet.state.action, 'yawn');
    pet.tick(duration.yawn);
    assert.equal(pet.state.action, 'sleep');
    pet.state.stage.cue = () => 'study';
    pet.tick(1);
    assert.equal(pet.state.action, 'sleep');
    const other = instance();
    other.tick(85);
    other.interact('pet');
    other.tick(1);
    assert.equal(other.state.action, 'pet');
  }
});

test('Page cues yield to direct interaction, pointer intent and dragging', () => {
  const pet = instance();
  let cue = 'study';
  pet.state.stage.cue = () => cue;
  pet.tick(.1);
  assert.equal(pet.state.action, 'study');
  pet.interact('menu');
  pet.tick(.1);
  assert.equal(pet.state.action, 'menu');
  pet.interact('close');
  pet.state.stage.react = () => 'nuzzle';
  pet.tick(.1);
  assert.equal(pet.state.action, 'nuzzle');
  pet.interact('drag');
  cue = 'dim';
  pet.tick(.25);
  assert.equal(pet.state.action, 'drag');
});

test('A missing scene asset never blocks the wheel or leaves a half-played follow-up', () => {
  const pet = instance(() => .77);
  pet.state.stage.prepare = () => false;
  pet.state.weather = conditions({ sky: 'snow' });
  pet.tick(7);
  pet.tick(.5);
  assert.equal(pet.state.action, 'tilt');
  pet.interact('feed');
  pet.tick(3);
  assert.equal(pet.state.action, '');
  pet.interact('menu');
  assert.equal(pet.state.action, 'menu');
});

test('Attention, reunion, favorite snacks, reassurance and fatigue fade on the visible clock', () => {
  const pet = instance(), s = pet.state, update = createFeeling();
  s.days = { reunion: true };
  assert.equal(update(s).excitement, 1);
  pet.interact('feed');
  s.favorite = true;
  pet.tick(.23);
  assert.equal(update(s).excitement, 1);
  pet.interact('tumble');
  assert.equal(update(s).wary, 1);
  pet.interact('pet');
  const p = update(s);
  assert.ok(p.trust > 0 && p.wary === 0);
  assert.equal(update(s).trust, p.trust);
  pet.act('');
  pet.act('study', 'page');
  pet.tick(.2);
  assert.ok(update(s).focus > .5);
  for (let i = 0; i < 180; ++i) {
    pet.tick(.25);
    update(s);
  }
  assert.ok(update(s).trust < .1);
  assert.ok(update(s).tired > .6);
  assert.ok(update(s).fed < .1);
});

test('Stress rapid gestures and weather changes without invalid state or stale clips', () => {
  const pet = instance();
  const update = createFeeling();
  const inputs = ['drag','menu','drop','tap','pet','feed','menu','close','near','move'];
  for (let i = 0; i < 3500; i++) {
    const s = pet.state;
    s.weather = conditions({ sky: ['rain','snow','clear'][i % 3], temperature: (i % 50) - 10, flow: Math.sin(i) });
    pet.interact(inputs[i % inputs.length], 1500, -300);
    pet.tick(i % 2 ? .032 : .2);
    if (i % 10 < 2) assert.equal(s.action, 'drag');
    assert.ok(s.action === '' || Object.hasOwn(duration, s.action));
    assert.ok(Object.values(update(s)).every(Number.isFinite));
    assert.ok([s.rain,s.snow,s.rest,s.curl,s.held].every(x => x >= 0 && x <= 1));
  }
});

test('Quiet gestures remember the last two even after cooldowns expire', () => {
  const pet = createBehavior(() => 0);
  pet.tick(5);
  assert.equal(pet.state.action, 'wag');
  pet.tick(26);
  assert.equal(pet.state.action, 'tilt');
  pet.tick(26);
  assert.equal(pet.state.action, 'breath');
  pet.tick(26);
  assert.equal(pet.state.action, 'wag');
});

test('Temperature posture is continuous, bounded and neutral offline', () => {
  assert.equal(conditions().warmth, 0);
  assert.equal(conditions({temperature:'16'}).warmth, 0);
  assert.equal(conditions({temperature:'-25'}).warmth, -1);
  assert.equal(conditions({temperature:'55'}).warmth, 1);
  assert.ok(conditions({temperature:26}).warmth > conditions({temperature:22}).warmth);
});
