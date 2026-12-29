import assert from 'node:assert/strict';
import test from 'node:test';
import { conditions, createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';
import { chooseSnack, createTraits } from '../../../assets/xiaoman/core/traits.mjs';

function companion(data, random = () => 0) {
  const pet = createBehavior(random);
  pet.state.weather = conditions(data);
  return pet;
}

test('The wheel pauses idle actions while the weather continues, then yields to a gesture', () => {
  const pet = companion({ sky: 'snow', temperature: '-6' });
  pet.interact('menu');
  pet.tick(120);
  assert.equal(pet.state.action, 'menu');
  assert.ok(pet.state.snow > .5);
  pet.interact('feed');
  pet.tick(.4);
  pet.interact('near');
  assert.equal(pet.state.action, 'feed');
  pet.tick(2.3);
  assert.equal(pet.state.action, '');
  pet.interact('pet');
  pet.tick(.5);
  assert.equal(pet.state.action, 'pet');
  pet.interact('drag');
  assert.equal(pet.state.action, 'drag');
});

test('The wheel can be dismissed without waking Xiaoman', () => {
  const pet = companion();
  pet.interact('yawn');
  pet.tick(4);
  pet.interact('menu');
  pet.interact('close');
  assert.equal(pet.state.action, 'sleep');
  pet.interact('wake');
  pet.tick(1.6);
  assert.equal(pet.state.action, '');
});

test('Xiaoman uses the landscape season unless temperature or precipitation takes priority', () => {
  for (const [sky, expected] of [['clear', 'twirl'], ['rain', 'shake'], ['snow', 'flake']]) {
    const pet = companion({ sky, term: 'xiaoman', temperature: '21' });
    pet.tick(5);
    assert.equal(pet.state.action, expected);
  }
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

test('Wind and sun follow the landscape direction and ease back to calm offline', () => {
  const pet = companion({ flow: '-1', sun: '0' });
  pet.tick(.5);
  assert.ok(pet.state.wind < 0);
  assert.equal(pet.state.weather.light, -1);
  pet.state.weather = conditions({ flow: '1', sun: '1' });
  pet.tick(.04);
  assert.ok(pet.state.wind < 0);
  pet.tick(1);
  assert.ok(pet.state.wind > 0);
  assert.equal(pet.state.weather.light, 1);
  pet.state.weather = conditions();
  pet.tick(4);
  assert.ok(Math.abs(pet.state.wind) < .001);
  assert.equal(pet.state.weather.light, 0);
});

test('Dry snow builds a deeper cap, melts slowly and sheds on contact', () => {
  const dry = companion({ sky: 'snow', temperature: '-8', intensity: '.8' });
  const wet = companion({ sky: 'snow', temperature: '2', intensity: '.8' });
  dry.tick(3);
  wet.tick(3);
  assert.ok(dry.state.snow > wet.state.snow && wet.state.snow > 0);
  const depth = dry.state.snow;
  dry.interact('tap');
  dry.tick(.2);
  assert.ok(dry.state.snow < depth * .1);
  wet.state.weather = conditions({ sky: 'rain', temperature: '5', intensity: '.75' });
  wet.tick(3);
  assert.ok(wet.state.snow < .01 && wet.state.rain > .8);
});

test('Vertical drag distinguishes lifting, fast drops and a stationary release', () => {
  const pet = companion();
  pet.interact('drag', 0, -900);
  pet.tick(.06);
  assert.ok(pet.state.vertical < 0);
  pet.interact('drag', 0, 1600);
  pet.tick(.06);
  assert.ok(pet.state.vertical > 0);
  pet.interact('drop');
  assert.equal(pet.state.impact, 1);
  pet.interact('drag', 0, 1600);
  pet.tick(.4);
  pet.interact('drop');
  assert.equal(pet.state.impact, 0);
});

test('Rapid taps, repeated pets and affection use only visible time', () => {
  const pet = companion({ temperature: -8 });
  const { input, mood } = createTraits();
  const s = pet.state;
  assert.equal(mood(s), 'cozy');
  assert.equal(input(s, 'tap'), 'tap');
  pet.tick(.25);
  assert.equal(input(s, 'tap'), 'tap');
  pet.tick(.25);
  assert.equal(input(s, 'tap'), 'play');
  pet.interact('play');
  assert.equal(mood(s), 'playful');
  pet.tick(2);
  for (const expected of ['pet', 'pet', 'shy']) {
    input(s, 'tap');
    pet.interact('menu');
    assert.equal(input(s, 'pet'), expected);
    pet.interact(expected);
    pet.tick(1);
  }
  assert.equal(mood(s), 'shy');
  pet.tick(2);
  assert.equal(mood(s), 'happy');
  pet.tick(6);
  assert.equal(mood(s), 'content');
  pet.tick(20);
  assert.equal(mood(s), 'cozy');
  pet.act('sleep');
  for (let i = 0; i < 3; i++) assert.equal(input(s, 'tap'), 'tap');
  assert.equal(mood(s), 'sleepy');
});

test('A dizzy landing needs three fast, substantial reversals in one drag and has a cooldown', () => {
  const pet = companion();
  const { input } = createTraits();
  function drag(distance, speed, pause = 0) {
    for (const sign of [1, -1, 1, -1]) {
      const vx = speed * sign;
      input(pet.state, 'drag', vx, 0, [distance * sign, 0]);
      pet.interact('drag', vx, 0);
      pet.tick(.08);
    }
    pet.tick(pause);
    const event = input(pet.state, 'drop');
    pet.interact(event);
    return pet.state.action;
  }
  assert.equal(drag(7, 900), 'land');
  assert.equal(drag(50, 120), 'land');
  assert.equal(drag(50, 900, .7), 'land');
  assert.equal(drag(50, 900), 'tumble');
  pet.tick(2.8);
  assert.equal(pet.state.action, '');
  assert.equal(drag(50, 900), 'land');
  pet.tick(6);
  assert.equal(drag(50, 900), 'tumble');
});

test('Snack choices follow local seasons, temperature and the previous serving', () => {
  const menus = {
    spring: ['strawberry', 'cherries', 'sakura'],
    summer: ['watermelon', 'iceCream', 'lemonade'],
    autumn: ['chestnut', 'apple', 'mooncake'],
    winter: ['sweetPotato', 'cookie', 'tanghulu']
  };
  for (const [season, expected] of Object.entries(menus)) {
    for (const [i, roll] of [.33, .89, .04].entries()) {
      assert.equal(chooseSnack({ season }, null, () => roll), expected[i]);
      assert.notEqual(chooseSnack({ season }, expected[i], () => roll), expected[i]);
    }
  }
  assert.equal(chooseSnack({ season: 'summer', hot: true }, null, () => .45), 'iceCream');
  assert.equal(chooseSnack({ season: 'winter', cold: true }, null, () => .69), 'sweetPotato');
  assert.equal(chooseSnack({}, null, () => 0), 'cookie');
});

test('Light precipitation, downpours, dawn and clear nights have distinct gestures', () => {
  for (const [data, expected] of [
    [{ sky: 'rain', intensity: .27 }, 'catch'],
    [{ sky: 'rain', intensity: .84 }, 'shelter'],
    [{ sky: 'snow', intensity: .24 }, 'catch'],
    [{ sky: 'snow', intensity: .8 }, 'flake'],
    [{ sky: 'clear', period: 'day', sun: 0 }, 'stretch'],
    [{ sky: 'clear', period: 'night' }, 'moon']
  ]) {
    const pet = companion(data);
    pet.tick(4);
    assert.equal(pet.state.action, expected);
    pet.interact('menu');
    pet.tick(5);
    assert.equal(pet.state.action, 'menu');
  }
});
