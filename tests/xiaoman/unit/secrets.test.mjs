import assert from 'node:assert/strict';
import test from 'node:test';
import { duration, episodes, priority, scenes, secrets, transition } from '../../../assets/xiaoman/core/actions.mjs';
import { conditions, createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';
import { pointerGestures } from '../../../assets/xiaoman/input/pointer.mjs';
import { createSecrets } from '../../../assets/xiaoman/core/secrets.mjs';
import { springs } from '../../../assets/xiaoman/animation/springs.mjs';

test('Clip registry, finite durations and every pair of competing sources', () => {
  const ids = [episodes,scenes,secrets].flatMap(Object.keys);
  assert.equal(ids.length,new Set(ids).size);
  for (const [name, seconds] of Object.entries(duration)) {
    assert.ok(seconds > 0);
    assert.equal(Number.isFinite(seconds), !['menu','drag','sleep'].includes(name));
    const { state } = createBehavior();
    assert.equal(transition(state,name,'unknown'),false);
    assert.equal(transition(state,name,'idle'),true);
    if (name !== 'drag') {
      assert.ok(transition(state,'menu'));
      assert.ok(transition(state,'drag','drag'));
    }
    assert.equal(transition(state,'feed'),false);
    assert.ok(transition(state,'land'));
  }
  for (const [a,rank] of Object.entries(priority)) {
    for (const [b,other] of Object.entries(priority)) {
      const { state } = createBehavior();
      transition(state,'wish',a);
      assert.equal(transition(state,'heart',b),rank <= other);
      assert.equal(state.turn,rank <= other ? 2 : 1);
    }
  }
});

test('Discoveries use the city sky, season, wind and late hours', () => {
  const select = opts => createSecrets(() => .94, () => false).idle({ time:1,weather:conditions(opts) });
  for (const [expected,sky,period,season,flow] of [
    ['wish','clear','night','winter'], ['butterfly','clear','day','spring'],
    ['fireflies','clear','night','summer'], ['leafCrown','clouds','day','autumn',-.28],
    ['snowPal','snow','day','winter'], ['windCatch','overcast','day','summer',-.91],
    [undefined,'rain','day','autumn',.12], [undefined,'fog','night','summer'],
    [undefined,'snow','day','spring'], [undefined,'overcast','day','spring']
  ]) assert.equal(select({sky,period,season,flow}),expected);
  const night = {time:5, weather:conditions({sky:'clear', period:'night'})};
  assert.equal(createSecrets(()=>.99,()=>true).idle(night),'reading');
  assert.equal(createSecrets(()=>.99,()=>false).idle(night),'wish');
});

test('Rain to sunny is a single, expiring opportunity, never replayed after reset', () => {
  const events = createSecrets(() => 0);
  function sky(time,sky,period='day') {
    const s = { time,weather:conditions({sky,period}) };
    events.weather(s);
    return s;
  }
  assert.equal(events.idle(sky(1,'clear')),undefined);
  sky(5,'rain');
  assert.equal(events.idle(sky(9,'clear')),'rainbow');
  assert.equal(events.idle(sky(40,'clear')),undefined);
  sky(145,'rain');
  sky(155,'clear');
  assert.equal(events.idle(sky(205,'clear')),undefined);
  sky(250,'rain');
  assert.equal(events.idle(sky(251,'clear','night')),undefined);
  sky(300,'rain');
  assert.equal(events.idle(sky(0,'clear')),undefined);
});

test('Independent cooldowns, upper-tail probability boundaries and completed treats', () => {
  for (const [base,clip,odds] of [['preen','gold',.02],['sneeze','vault',.04],
      ['sleep','snackDream',.05],['wave','heart',.03]]) {
    assert.equal(createSecrets(()=>1-odds-.0001).accent(base,0),undefined);
    const events = createSecrets(()=>1-odds);
    assert.equal(events.accent(base,0),clip);
    assert.equal(events.accent(base,27),undefined);
    assert.equal(events.accent(base,121),clip);
  }
  const events = createSecrets(()=>.99);
  assert.equal(events.accent('wave',0),'heart');
  assert.equal(events.accent('sleep',25),undefined);
  assert.equal(events.accent('sleep',27),'snackDream');
  for (const interrupt of [false,true]) {
    const pet = createBehavior(()=>.99);
    pet.state.days = { events:createSecrets(()=>.93) };
    pet.state.stage = { react() {}, episodes:()=>[] };
    pet.interact('feed');
    pet.state.favorite = true;
    if (interrupt) pet.interact('menu');
    pet.tick(2.61);
    assert.equal(pet.state.action,interrupt?'menu':'twirl');
  }
});

test('A heart has two lobes and a notch, unlike a circle, in either direction', () => {
  for (const sign of [1,-1]) {
    const gestures = pointerGestures();
    let result;
    for (let i=0; i<=64 && !result; i++) {
      const t = i * Math.PI / 32, c = Math.cos;
      gestures.point(sign*.64*Math.sin(t)**3,(-13*c(t)+5*c(2*t)+2*c(3*t)+c(4*t))*.04,28*i);
      result = gestures.react({time:28*i/1000});
    }
    assert.equal(result,'heart');
  }
});

test('A gentle stroke, wing dwell, tail chase and sudden departure are distinct', () => {
  for (const mirror of [true,false]) {
    const p = pointerGestures(), dir = mirror ? -1 : 1;
    p.point(.01,-.43,0);
    p.point(.02,-.24,230);
    p.point(.03,-.09,450);
    assert.equal(p.react({time:.45}),'bow');
    p.point(-dir*.39,.16,5500,mirror);
    p.react({time:5.5});
    assert.equal(p.react({time:6.45}),'spread');
    for (let i=0;i<4;i++) p.point(dir*(i%2?.52:.26),.2,11000+i*106,mirror);
    assert.equal(p.react({time:11.5}),'chase');
    p.point(.3,0,16000);
    p.depart();
    assert.equal(p.react({time:16}),'seek');
    p.point(.3,0,31000);
    p.depart();
    p.clear();
    assert.equal(p.react({time:31}),undefined);
  }
});

test('Damped joints are independent and frame-rate invariant for a fixed target', () => {
  const sample = fps => {
    const { begin,follow } = springs();
    begin(0);
    follow('ear',0,18);
    let x;
    for (let n=1;n<=fps/5;n++) {
      begin(n/fps);
      x = follow('ear',1,18);
      assert.equal(follow('scarf',-1,12),-1);
    }
    begin(120);
    assert.ok(Number.isFinite(follow('ear',-1,18)));
    begin(0);
    assert.equal(follow('ear',0,18),0);
    return x;
  };
  assert.ok(Math.abs(sample(30)-sample(120))<1e-10);
});
