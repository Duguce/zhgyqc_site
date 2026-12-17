import assert from 'node:assert/strict';
import test from 'node:test';
import { continuity } from '../../../assets/xiaoman/core/continuity.mjs';
import { createController } from '../../../assets/xiaoman/core/controller.mjs';
import { createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';
import { createFeeling } from '../../../assets/xiaoman/core/feeling.mjs';

function tab() {
  const items = new Map();
  let time = 100;
  const storage = {
    getItem: key => items.get(key), removeItem: key => items.delete(key),
    setItem: (key, value) => items.set(key,value)
  };
  return {
    visit: () => continuity(storage, () => time),
    pass: seconds => { time += seconds*1000; }, items
  };
}

test('Only the current tab inherits a nap; menu actions and revisits do not extend it', () => {
  const session = tab();
  session.visit().note('sleep');
  const site = createController();
  session.pass(350);
  assert.equal(session.visit().resume(site),true);
  assert.equal(site.state.action,'sleep');
  assert.equal(site.state.curl,1);
  session.visit().note('close','sleep');
  assert.equal(tab().visit().resume(createBehavior(),true),false);
  session.pass(1451);
  assert.equal(session.visit().resume(createBehavior(),true),false);
  session.visit().resume(site);
  assert.equal(site.state.action,'wake');
});

test('Waking in either direction clears the nap, including interrupted yawns', () => {
  const { visit } = tab();
  visit().note('yawn');
  const room = createBehavior();
  visit().resume(room,true);
  assert.equal(room.state.action,'sleep');
  visit().note('tap','wake');
  visit().resume(room,true);
  assert.equal(room.state.action,'wake');
  visit().note('sleep');
  visit().note('wake');
  assert.equal(visit().resume(createController()),false);
});

test('Satiety and trust decay across a reload and are not replayed as direct actions', () => {
  const { visit, pass, items } = tab();
  visit().note('feed');
  pass(45);
  const room = createBehavior();
  visit().resume(room,true);
  assert.equal(room.state.action,'sated');
  assert.equal(room.state.source,'idle');
  const feel = createFeeling();
  assert.equal(feel(room.state).fed,.5);
  room.tick(.2);
  assert.ok(feel(room.state).fed < .5);
  visit().note('pet');
  visit().resume(room,true);
  assert.equal(room.state.action,'cuddle');
  assert.equal(feel(room.state).trust,1);
  assert.equal(items.size,1);
  pass(61);
  assert.equal(visit().resume(createBehavior(),true),false);
});

test('Blocked storage, malformed records and future timestamps are ignored', () => {
  const broken = { getItem(){ throw Error(); }, setItem(){ throw Error(); } };
  for (const storage of [null, broken, {getItem:()=>'{bad'}, {getItem:()=>'{"sleep":1e24}'}]) {
    const memory = continuity(storage);
    memory.note('pet');
    assert.equal(memory.resume(createController()),false);
  }
});

test('Fatigue softens the next greeting, fades naturally and never overrides sleep', () => {
  const { visit, pass } = tab();
  visit().leave({rest:.9,curl:0});
  const site = createController(), feel = createFeeling();
  assert.equal(visit().resume(site),false);
  const before = feel(site.state).tired;
  assert.ok(before > .4);
  site.tick(.2);
  assert.ok(feel(site.state).tired < before);
  pass(121);
  visit().resume(site);
  assert.equal(feel(site.state).tired,0);
  visit().note('sleep');
  visit().leave({rest:.95,curl:.8});
  visit().resume(site);
  assert.equal(site.state.action,'sleep');
});
