import assert from 'node:assert/strict';
import test from 'node:test';
import { floorPlan, path } from '../../../assets/xiaoman/nest/floor.mjs';
import { routine } from '../../../assets/xiaoman/nest/routine.mjs';
import { lighting } from '../../../assets/xiaoman/nest/environment/light.mjs';

for (const [crop,ratio,width] of [['wide',1672/941,.093],['square',1,.14],['tall',941/1672,.22]]) {
  test(crop+' walks stay on the floor, with depth and a reversible basket jump', () => {
    const {points} = floorPlan(crop,.79,.25,width);
    assert.ok(points.rug[0] < 26, "The greeting should be beside the stool");
    for (const [name,point] of Object.entries(points)) {
      assert.ok(point[0]>10.5 && point[0]<89.5);
      if (name==='bed') continue;
      const route = path(points.rug,point,ratio,width,false,false);
      let last = points.rug;
      for (let frame=0;frame<=60;frame++) {
        const pose = route.sample(frame/60*route.duration);
        const [x,y,k] = pose.point;
        assert.ok(x>=23 && x<=75 && y>=83 && y<=93);
        assert.ok(k<=last[2] && y<=last[1]);
        assert.equal(pose.air,0);
        assert.equal(pose.behind,false);
        last = pose.point;
      }
      assert.deepEqual(last,point);
      assert.equal(route.sample(route.duration).stride,0);
    }
    for (const enter of [false,true]) {
      const [a,b] = enter ? [points.gate,points.bed] : [points.bed,points.gate];
      const hop = path(a,b,ratio,width,true,true);
      assert.equal(hop.sample(0).behind,!enter);
      assert.equal(hop.sample(hop.duration).behind,enter);
      assert.ok(hop.sample(.5*hop.duration).air>.95);
      assert.equal(hop.sample(hop.duration).air,0);
    }
  });
}

test('Indoor choices respect deliberate interaction, satiety, weather and bedtime', () => {
  function pick(sky,night=false,fed=0,from='') {
    const habits = routine(()=>.2);
    const state = {time:10,feeling:{fed},weather:{night,clear:sky==='clear',warmth:-.6}};
    const choice = habits.choose(state,'rug',sky,night,from);
    assert.equal(habits.choose(state,'rug',sky,night,from),undefined);
    habits.pause(39,true);
    state.time = 42;
    assert.equal(habits.choose(state,'rug',sky,night,from),undefined);
    state.time = 122;
    assert.deepEqual(habits.choose(state,'rug',sky,night,from),['bed','yawn']);
    return choice;
  }
  assert.deepEqual(pick('rain'),['window','watch']);
  assert.deepEqual(pick('snow',true),['window','watch']);
  assert.deepEqual(pick('clear'),['sun','sunbathe']);
  assert.deepEqual(pick('clear',true),['lamp','hug']);
  assert.deepEqual(pick('clouds',false,0,'blogs'),['desk','study']);
  assert.deepEqual(pick('clear',false,.8),['rug','breath']);
});

test('Lunar floor reflection follows illuminated fraction without changing the room exposure', () => {
  const light = phase=>lighting({sky:'clear',temperature:12,wind:0},
    {progress:.5,twilight:0,day:false},[0,1,0,0],false,phase).vars;
  const cast = phase=>light(phase)['moon-cast'];
  assert.equal(cast(0),0);
  assert.ok(Math.abs(2*cast(.25)-cast(.5))<1e-8);
  assert.equal(light(0).light,light(.5).light);
});
