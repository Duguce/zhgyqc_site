import test from 'node:test';
import assert from 'node:assert/strict';
import {track,pan} from '../../../assets/xiaoman/nest/rangefinder/capture/tracking.mjs';
import {integration,cadence} from '../../../assets/xiaoman/nest/rangefinder/capture/exposure.mjs';

test('AF-C keeps the nearer eye across a small sway, blinks and occlusion',()=>{
  const v={x:470,y:125};
  const eyes=[{x:1150,y:625,id:'L',open:true},{x:1275,y:625,id:'R',open:true}];
  track(v,eyes,16,true);
  assert.equal(v.target,'R');
  assert.equal(v.fx,805/1500);
  v.x-=20;
  track(v,eyes,16);
  assert.equal(v.target,'R');
  eyes[1].open=false;
  track(v,eyes,16);
  assert.equal(v.target,'L');
  eyes[0].open=false;
  track(v,eyes,16);
  assert.equal(v.target,'face');
  assert.equal(v.plane,1);
  track(v,[],16);
  assert.equal(v.target,'center');
  v.target='point';
  const manual={...v};
  track(v,eyes,500);
  assert.deepEqual(v,manual);
});

test('Panning coasts to a bounded stop and cancels cleanly at AF lock',()=>{
  const v={x:470,y:125}, motion=pan(v);
  motion.drag(30,10,40);
  motion.drag(30,10,50);
  motion.release(56);
  assert.ok(motion.tick(16,false));
  for (let i=0;i<30;i++) motion.tick(16,false);
  assert.ok(v.x>530 && v.x<=600);
  motion.drag(2000,-2000,70);
  motion.stop();
  assert.equal(motion.tick(16,false),false);
  motion.drag(2000,-2000,100);
  assert.equal(motion.tick(16,true),false);
  assert.deepEqual(v,{x:1100,y:0});
});

test('Exposure uses real elapsed time, truncates the last frame and never double counts',()=>{
  const observe=integration(100,4);
  assert.deepEqual(observe(150),{weight:1,seconds:.05,done:false});
  assert.equal(observe(140).weight,0);
  assert.equal(observe(300).weight,.75);
  assert.deepEqual(observe(380),{weight:.2,seconds:.05,done:true});
  assert.equal(observe(381).weight,0);
  assert.equal(integration(0,1000)(17).seconds,.001);
});

test('Preview cadence backs off under load and recovers without burst frames',()=>{
  const clock=cadence();
  let t=0;
  for (let i=0;i<=60;i++) {
    const now=i*1000/60;
    if (clock.due(now)) { t++; clock.begin(now); clock.finish(4); }
  }
  assert.equal(t,31);
  for (let i=1;i<=20;i++) { clock.begin(1000+i*100); clock.finish(60); }
  assert.equal(clock.due(3033),false);
  for (let i=1;i<=30;i++) { clock.begin(3000+i*100); clock.finish(4); }
  assert.equal(clock.due(6034),true);
});

test('finder magnification anchors the focus point and clamps both crop edges',()=>{
  const v={x:470,y:125,zoom:1};
  const motion=pan(v);
  const eye={x:1070,y:675,open:true,id:'R'};
  motion.zoom(2,.4,.55);
  track(v,[eye],16,true);
  assert.equal(v.zoom,1.25);
  assert.equal(v.fx,.4);
  assert.equal(v.fy,.55);
  motion.zoom(.1,.4,.55);
  assert.equal(v.zoom,.72);
  motion.drag(5000,5000,30);
  motion.tick(16,true);
  assert.equal(v.x+1500/v.zoom,2600);
  assert.equal(v.y+1000/v.zoom,1460);
  motion.drag(-5000,-5000,55);
  motion.tick(16,true);
  assert.equal(v.x,0);
  assert.equal(v.y,0);
});
