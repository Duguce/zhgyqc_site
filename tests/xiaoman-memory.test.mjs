import assert from 'node:assert/strict';
import test from 'node:test';
import { cityDay, festival, meet, bond } from '../assets/xiaoman/memory.mjs';
import { createBehavior } from '../assets/xiaoman/behavior.mjs';

function store(value = null) {
  return {
    getItem() { return value; },
    setItem(key, data) { assert.equal(key, 'xiaoman.memory.v1'); value = data; },
    read() { return JSON.parse(value); }
  };
}

test('Holiday artwork follows city midnight, including the turn of the year', () => {
  const at = (iso, hours = 8) => festival(cityDay(Date.parse(iso + 'Z'), hours * 3600));
  assert.equal(at('2026-12-23T15:59:59'), '');
  assert.equal(at('2026-12-23T16:00:00'), 'christmas');
  assert.equal(at('2026-12-23T16:00:00', -5), '');
  assert.equal(at('2026-12-26T15:59:59'), 'christmas');
  assert.equal(at('2026-12-26T16:00:00'), '');
  assert.equal(at('2026-12-30T16:00:00'), 'newyear');
  assert.equal(at('2027-01-01T15:59:59'), 'newyear');
  assert.equal(at('2027-01-01T16:00:00'), '');
});

test('Visits and active days are separate, repeated interactions do not fast-track trust', () => {
  const data = store();
  const a = meet(data, 100);
  assert.equal(a.welcome, '');
  const b = meet(data, 100);
  assert.equal(b.welcome, 'wave');
  for (let i = 0; i < 50; i++) a.note('pet', 100);
  b.note('feed', 100, 'apple');
  assert.equal(b.level, 0);
  assert.equal(data.read().days, 1);
  assert.equal(data.read().pats, 50);
  assert.equal(data.read().feeds, 1);
  const tomorrow = meet(data, 101);
  assert.equal(tomorrow.snack, 'apple');
  assert.equal(tomorrow.welcome, 'wag');
  assert.equal(tomorrow.level, 0);
  tomorrow.note('play', 101);
  assert.equal(tomorrow.level, 1);
  assert.equal(meet(data, 108).welcome, 'bound');
  assert.equal(meet(data, 138).welcome, 'reunion');
  assert.equal(data.read().first, 100);
  assert.equal(data.read().visits, 4);
  assert.equal(data.read().days, 2);
  assert.deepEqual([1, 2, 4, 8, 15, 500].map(bond), [0, 1, 2, 3, 4, 4]);
});

test('An open page can cross midnight and a clock correction never reduces trust', () => {
  const data = store();
  const m = meet(data, 10);
  m.note('shy', 10);
  m.note('tumble', 11);
  m.note('play', 11);
  assert.equal(data.read().discoveries, 7);
  assert.equal(data.read().visits, 2);
  assert.equal(data.read().pats, 1);
  assert.equal(meet(data, 9).level, 1);
  assert.equal(data.read().last, 11);
});

test('Missing, blocked or malformed local storage falls back to a fresh record', () => {
  const fail = () => { throw Error('storage disabled'); };
  for (const storage of [null, { getItem: fail, setItem: fail }, store('{'), store('{"days":1000}')]) {
    const m = meet(storage, 100);
    assert.equal(m.welcome, '');
    m.note('pet', 100);
    m.note('feed', 101, 'cookie');
    assert.equal(m.level, 1);
  }
});

test('Every new idle gesture finishes and yields immediately to the wheel or drag', () => {
  for (const action of ['groom', 'scarf', 'inspect', 'tail', 'scan', 'stretch', 'dream', 'sneeze']) {
    const pet = createBehavior(() => 0);
    pet.state.days = { sample: action };
    pet.tick(4);
    assert.equal(pet.state.action, action);
    pet.tick(4);
    assert.equal(pet.state.action, '');
    pet.act(action);
    pet.interact('menu');
    assert.equal(pet.state.action, 'menu');
    pet.interact('drag', 900, 10);
    assert.equal(pet.state.action, 'drag');
  }
});
