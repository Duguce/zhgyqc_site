import assert from 'node:assert/strict';
import test from 'node:test';
import { cityDay, festival, meet, bond } from '../../../assets/xiaoman/core/memory.mjs';
import { createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';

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

test('Existing local records retain their totals, learn mixed habits once a day and adapt', () => {
  const original = { first: 1, last: 8, active: 8, visits: 5, days: 4,
    pats: 11, feeds: 12, snack: 'apple', discoveries: 3 };
  const data = store(JSON.stringify(original));
  const m = meet(data, 9);
  assert.equal(m.snack, 'apple');
  assert.equal(m.level, 2);
  assert.deepEqual(m.scores, [0, 0, 0, 0, 0]);
  m.note('pet', 9);
  const first = m.scores[0];
  for (let i = 0; i < 50; i++) m.note('pet', 9);
  assert.equal(m.scores[0], first);
  m.note('feed', 9, 'chestnut');
  m.note('swat', 9);
  m.observe(9, 'night');
  m.note('tail', 9);
  assert.ok(m.scores.every(n => n > 0));
  assert.equal(data.read().pats, 62);
  assert.equal(data.read().days, 5);
  for (let i = 10; i <= 20; i++) m.note('feed', i, 'apple');
  assert.ok(m.scores[1] > .75 && m.scores[0] < first);
  const after = meet(data, 100);
  assert.ok(after.scores.every(n => n < .01));
  assert.equal(after.level, 4);
  assert.equal(data.read().discoveries & 3, 3);
});

test('Continuous visits, leap days and one anniversary per calendar year', () => {
  const d = date => cityDay(Date.parse(date + 'T00:00:00Z'), 0);
  const start = d('2024-02-29');
  const data = store();
  assert.equal(meet(data, start).welcome, '');
  assert.equal(meet(data, start + 1).welcome, 'wag');
  assert.equal(meet(data, start + 2).welcome, 'close');
  assert.equal(meet(data, start + 2).welcome, 'wave');
  assert.equal(meet(data, start + 5).welcome, 'wag');
  assert.equal(meet(data, d('2025-02-28')).welcome, 'anniversary');
  assert.equal(meet(data, d('2025-02-28')).welcome, 'wave');
  assert.equal(meet(data, d('2026-02-28')).welcome, 'anniversary');
  assert.equal(meet(data, d('2028-02-28')).welcome, 'reunion');
  assert.equal(meet(data, d('2028-02-29')).welcome, 'anniversary');
  assert.equal(data.read().dates.anniversary, d('2025-02-28'));
});

test('Shared memories record first occurrences and count distinct visits, not interactions', () => {
  const data = store();
  const m = meet(data, 100);
  m.observe(100, 'snow');
  m.observe(101, 'snow');
  m.note('circle', 103);
  m.note('shy', 103);
  m.observe(105, 'blossom');
  for (let i = 106; i <= 200; i++) meet(data, i);
  assert.equal(data.read().visits, 99);
  assert.equal(data.read().days, 1);
  assert.equal(data.read().dates.hundred, undefined);
  meet(data, 202);
  assert.deepEqual(data.read().dates, { snow: 100, discovery: 103, blossom: 105, hundred: 202 });
  const january = cityDay(Date.parse('2027-01-01T00:00:00Z'), 0);
  m.observe(january - 1);
  assert.equal(data.read().dates.newYear, undefined);
  m.observe(january);
  assert.equal(data.read().dates.newYear, january);
});
