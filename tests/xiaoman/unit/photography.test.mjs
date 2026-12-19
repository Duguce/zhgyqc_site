import assert from 'node:assert/strict';
import test from 'node:test';
import {detent} from '../../../assets/xiaoman/nest/rangefinder/detent.mjs';
import {crop,framed,track} from '../../../assets/xiaoman/nest/rangefinder/capture/tracking.mjs';
import {sitting} from '../../../assets/xiaoman/nest/rangefinder/capture/sitting.mjs';

test('Focus breathing maintains the optical centre, crop and eye coordinates',()=>{
  const v={x:470,y:125,zoom:1.25};
  const eyes=[{x:1000,y:530,id:'L',open:true},{x:1100,y:542,id:'R',open:true}];
  for (const depth of [0,1,2,2.35,2,1,0]) {
    v.depth=depth;
    const {x,y,z}=crop(v);
    assert.ok(Math.abs(x+750/z-1070)<1e-6 && Math.abs(y+500/z-525)<1e-6);
    assert.ok(z>=1.25 && z<1.265);
    track(v,eyes,0,true);
    assert.ok(Math.abs(v.fx*1500-(1100-x)*z)<1e-6);
    assert.ok(framed(v,eyes));
  }
  assert.deepEqual(crop(v),{x:470,y:125,z:1.25});
  assert.ok(!framed({...v,plane:0},eyes));
  assert.ok(!framed({...v,target:'point',fx:.08,fy:.12},eyes));
  assert.ok(!framed({...v,x:1240},eyes));
  assert.ok(!framed(v,[]));
});

test('Detents settle to nearest, suppress chatter and reverse at the EV end stops',()=>{
  assert.deepEqual(detent(.49,.04),{steps:0,rest:.53});
  assert.deepEqual(detent(.53,0,null,true),{steps:1,rest:0});
  assert.equal(detent(-.42,-.08).steps===0,true);
  assert.equal(detent(0,-2.8).steps,-3);
  for (const sign of [-1,1]) {
    const {rest,steps}=detent(0,100*sign,sign*5);
    assert.equal(steps,sign);
    assert.equal(rest,.35*sign);
    assert.equal(detent(rest,-sign,6*sign).steps,-sign);
    assert.ok(!detent(rest,0,6*sign,true).steps);
  }
});

function session(night=false) {
  const input={framed:true}, subject=sitting(input);
  function advance(ms,awake=true) {
    let v;
    for (let t=0;t<ms;t+=10) v=subject.tick(.01,night,awake);
    return {...v};
  }
  return {input,subject,advance};
}

test('Gaze precedes ears and head, sustained framing settles into a portrait',()=>{
  const {input,subject,advance}=session(true);
  const first=advance(170);
  assert.ok(first.eyes>0 && !first.nod && !first.ear);
  assert.equal(subject.name,'peek');
  assert.ok(advance(90).ear>0);
  input.finder=true;
  assert.ok(advance(860).roll<0);
  assert.equal(subject.name,'curious');
  advance(1700);
  assert.equal(subject.name,'portrait');
  assert.ok(advance(5500).lids>.6);
  assert.equal(subject.name,'sleepy');
  input.framed=false;
  assert.ok(advance(1100).eyes<.01);
  assert.equal(subject.name,'');
});

test('Hold, integration and review preserve the gesture, bursts give just one response',()=>{
  const {input,subject,advance}=session();
  const initial=advance(2700);
  input.hold=true;
  assert.deepEqual(advance(2000),initial);
  input.review=true;
  input.hold=false;
  subject.shot();
  assert.deepEqual(advance(850),initial);
  input.review=false;
  advance(80);
  subject.shot();
  advance(120);
  assert.equal(subject.name,'portrait');
  advance(70);
  assert.equal(subject.name,'surprise');
  advance(1420);
  subject.shot();
  const lifted=advance(1120);
  assert.ok(lifted.paw>.9);
  input.hold=true;
  assert.deepEqual(advance(1400),lifted);
  input.hold=false;
  subject.shot();
  const wink=advance(860);
  assert.ok(wink.wink>.98 && wink.paw<.01);
  subject.shot();
  assert.ok(advance(1100).nod>29);
  assert.equal(subject.name,'shy');
});

test('Sleep, focus loss and dismissal discard queued reactions and lower the wrist',()=>{
  for (const reason of ['sleep','away','stop','clear']) {
    const {input,subject,advance}=session();
    advance(2000);
    subject.shot();
    advance(1600);
    subject.shot();
    assert.ok(advance(1110).paw>.9);
    subject.shot();
    if (reason==='away') input.framed=false;
    if (reason==='stop') subject.stop();
    if (reason==='clear') subject.clear();
    assert.ok(advance(1250,reason!=='sleep').paw<.001);
    assert.equal(subject.done,reason==='stop');
    input.framed=true;
    advance(430);
    assert.notEqual(subject.name,'wink');
  }
});
