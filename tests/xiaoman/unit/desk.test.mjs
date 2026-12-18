import assert from 'node:assert/strict';
import test from 'node:test';
import { travelPose, advance } from '../../../assets/xiaoman/nest/desk/travel.mjs';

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
