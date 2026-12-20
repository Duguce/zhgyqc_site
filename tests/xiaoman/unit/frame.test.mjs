import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrame } from '../../../assets/xiaoman/runtime/frame.mjs';
import { createController } from '../../../assets/xiaoman/core/controller.mjs';
import { createSampler } from '../../../assets/xiaoman/core/pose.mjs';
import { baseExpression } from '../../../assets/xiaoman/core/expression.mjs';

test('Model, vector props and wheel receive one sample, including interrupted still frames', () => {
  const calls = [];
  const {state} = createController();
  state.action = 'feed';
  state.time = .7;
  const wheel = { render(s, still, cues) { calls.push(['wheel', still, cues.bite]); } };
  const life = {
    expression() { calls.push('sample'); return {detail:{portraitWink:.6}}; },
    render(s, still) { calls.push(['life', still]); }
  };
  const draw = createFrame((s, layers, frame, active) => {
    assert.equal(s, state);
    calls.push(['props', layers, active, frame.cues.wink]);
  }, (s,cues) => { calls.push(['model',cues.bite]); return true; });
  draw(state, wheel, life);
  assert.deepEqual(calls, ['sample',['model',1],['props',life,true,.6],['wheel',false,1],['life',false]]);
  calls.length=0;
  state.action = 'sleep';
  draw(state, wheel, life, true);
  assert.deepEqual(calls, [['model',0],['props',null,true,0],['wheel',true,0],['life',true]]);
});

test('The base rig paints while optional modules are still loading', () => {
  const {state} = createController();
  let drawn = false;
  const draw = createFrame((_, overlay, frame, active) => {
    assert.equal(overlay, undefined);
    assert.equal(active, false);
    assert.equal(frame.cues.close, 0);
    drawn = true;
  });
  draw(state);
  assert.ok(drawn);
});

test('Gaze, bites and blink work without artwork or a wheel and are isolated per actor', () => {
  const a=createSampler(), b=createSampler();
  const {state}=createController();
  state.action='feed';
  for (const t of [.7,1.3,1.9]) {
    state.time=t;
    assert.equal(a(state).cues.bite,1);
  }
  state.action='leaf';
  state.time=1;
  const expr=baseExpression(state,'calm',state.weather);
  assert.notEqual(b(state,expr).cues.gx,0);
  state.action='blink';
  state.time=.17;
  assert.equal(a(state).cues.close,1);
  assert.equal(a(state).cues.bite,0);
  assert.ok(!('visual' in state));
});

test('A standalone model can sample a full frame without a vector renderer', () => {
  const {state} = createController();
  state.action = 'feed';
  state.time = .7;
  let input;
  const frame = createFrame(null, (_, cues) => { input = cues; return true; });
  assert.equal(frame(state), input);
  assert.equal(input.bite, 1);
  assert.ok(Object.values(input).every(Number.isFinite));
});
