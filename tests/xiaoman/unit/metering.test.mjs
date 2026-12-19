import test from 'node:test';
import assert from 'node:assert/strict';
import {analyse,adapt} from '../../../assets/xiaoman/nest/rangefinder/capture/metering.mjs';
import {meter,rack} from '../../../assets/xiaoman/nest/rangefinder/capture/optics.mjs';

const view={fx:.5,fy:.5,target:'center',aperture:0,speed:0,ev:0,shift:0};
function field(rgb) {
  const pixels=new Uint8Array(96*64*4);
  for(let i=0;i<96*64;i++) {
    const x=i%96,y=Math.floor(i/96);
    pixels.set(typeof rgb==='function'?rgb(x,y):rgb,i*4);
  }
  return pixels;
}

test('Meter favours the subject, protects snow and keeps night shadows',()=>{
  const bright=analyse(field([245,247,249]),view,false,false);
  const dim=analyse(field([70,70,70]),view,false,false);
  const dark=analyse(field([70,70,70]),view,true,false);
  assert.ok(bright.bias<0 && bright.bias>=-.52);
  assert.ok(dim.bias>dark.bias && dark.bias>0);
  const split=field(x=>x<48?[90,90,90]:[201,201,201]);
  const point={...view,fx:.24};
  const face=analyse(split,{...point,target:'L'},false,false);
  assert.ok(face.bias>analyse(split,point,false,false).bias);
  assert.ok(face.bias>analyse(split,{...point,fx:.76},false,false).bias);
});

test('White balance rejects saturated objects and leaves a trace of lamp warmth',()=>{
  const warm=analyse(field([168,150,133]),view,false,true);
  assert.ok(warm.red<0 && warm.blue>0);
  assert.ok(168*(1+warm.red)>133*(1+warm.blue));
  const cold=analyse(field([132,150,166]),view,false,false);
  assert.ok(cold.red>0 && cold.blue<0);
  const saturated=analyse(field([3,20,247]),view,true,false);
  const clipped=analyse(field([255,255,255]),view,true,false);
  assert.equal(saturated.red,clipped.red);
  assert.equal(saturated.blue,clipped.blue);
});
test('Adaptation is time-based, bounded after suspension and stable in the dead band',()=>{
  const blank=()=>({bias:0,red:0,blue:0});
  const slow=blank(),fast=blank(),goal={bias:-.35,red:.02,blue:-.02};
  adapt(slow,goal,2200);
  for(let i=0;i<4;i++) adapt(fast,goal,20);
  assert.ok(Math.abs(slow.bias-fast.bias)<1e-9);
  assert.ok(slow.bias<0 && slow.bias>goal.bias);
  const start={...slow};
  adapt(slow,{...slow,bias:slow.bias+.002},60);
  assert.deepEqual(slow,start);
});
test('Automatic shutter protects highlights without moving a manual dial',()=>{
  const bright={bias:-.45,red:.017,blue:-.015};
  const auto=meter(view,false,false,bright);
  assert.ok(auto.denominator>125 && auto.gain<1 && !auto.limited);
  const manual=meter({...view,aperture:3,speed:5},false,false,bright);
  assert.equal(manual.f,4);
  assert.equal(manual.denominator,15);
  assert.equal(manual.red,bright.red);
});
test('Reversing the focus pull preserves position and a shutter settles exactly',()=>{
  const lens=rack();
  assert.equal(lens(1,2,0).moving,false);
  lens(2,8,10);
  const mid=lens(2,8,90);
  assert.ok(mid.depth>1 && mid.depth<2 && mid.aperture<.5 && mid.aperture>.125);
  assert.deepEqual(lens(0,4,90),mid);
  assert.ok(lens(0,4,110).depth<mid.depth);
  assert.deepEqual(lens(0,4,111,true),{depth:0,aperture:.25,moving:false});
  assert.equal(lens(0,4,112).moving,false);
});
