import assert from 'node:assert/strict';
import test from 'node:test';
import { travelPose, advance, cameraStep } from '../../../assets/xiaoman/nest/desk/travel.mjs';

test('The run, occlusion, peek and staggered grip stay in camera order', () => {
  let last = travelPose(0);
  assert.equal(last.push,0);
  for (let i=1;i<=1000;i++) {
    const pose = travelPose(i/1000);
    for (const value of Object.values(pose)) assert.ok(Number.isFinite(value));
    for (const key of ['push','background','run','vault','left','right']) {
      assert.ok(pose[key]>=last[key] && pose[key]<=1,key);
    }
    assert.ok(pose.background<=pose.push && pose.left>=pose.right);
    last = pose;
  }
  assert.ok(travelPose(.36).press>.98);
  assert.ok(travelPose(.46).air>.98);
  const swap = travelPose(.52);
  assert.equal(swap.vault,1);
  assert.equal(swap.occlude,1);
  assert.ok(swap.peek>.9 && !swap.left && !swap.right);
  assert.ok(travelPose(.78).left > travelPose(.78).right);
  assert.deepEqual([last.push,last.background,last.peek,last.left,last.right,last.ears],[1,1,0,1,1,0]);
});

test('Reversals brake smoothly and are independent of frame rate', () => {
  const a = advance(.42,1/1580,false,16);
  assert.ok(a.position>.42 && a.speed>0 && a.speed<1/1580);
  const simulate = step => {
    let pos = 0, speed = 0;
    for (const [forward,duration] of [[true,600],[false,40],[true,280],[false,360]]) {
      for (let i=0;i<duration;i+=step) {
        ({position:pos,speed} = advance(pos,speed,forward,step));
      }
    }
    return pos;
  };
  assert.ok(Math.abs(simulate(40)-simulate(8))<1e-9);
});

test('A late paint is absorbed without a camera jump or replaying missed time', () => {
  const first = cameraStep(0,230);
  assert.ok(first <= 17);
  const late = cameraStep(16,170);
  assert.ok(late > 16 && late < 23);
  let step = late;
  for (let i=0;i<16;i++) step = cameraStep(step,16);
  assert.ok(Math.abs(step-16)<.01);
  for (const dt of [8,16,32,80,200,700]) {
    step = cameraStep(step,dt);
    assert.ok(step > 0 && step <= 32);
  }
});

test('Partial wheel targets slow down, then reverse from the current speed', () => {
  for (const interval of [8,16,32]) {
    let p = {position:0,speed:0};
    for (let i=0;i<2100/interval;i++) {
      p = advance(p.position,p.speed,true,interval,.42);
      assert.ok(p.position <= .421);
    }
    assert.ok(Math.abs(p.position-.42)<.001);
    for (let i=0;i<1200/interval;i++) p = advance(p.position,p.speed,false,interval,.22);
    assert.ok(Math.abs(p.position-.22)<.001);
  }
});
