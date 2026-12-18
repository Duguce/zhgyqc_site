import test from 'node:test';
import assert from 'node:assert/strict';
import {meter,focusPlane} from '../../../assets/xiaoman/nest/rangefinder/capture/optics.mjs';

const auto = {speed:0,aperture:0,shift:0,ev:0};

test('The program trades shutter time for depth and meters the scene',()=>{
  const daylight = meter(auto,false,false);
  const shifted = meter({...auto,shift:2},false,false);
  assert.equal(daylight.mode,'P');
  assert.equal(shifted.mode,'P*');
  assert.equal(shifted.f,4);
  assert.ok(shifted.denominator<daylight.denominator);
  assert.ok(Math.abs(shifted.gain-daylight.gain)<.05);
  assert.ok(meter(auto,true,false).iso>daylight.iso);
  assert.ok(meter(auto,true,true).denominator>meter(auto,true,false).denominator);
});
test('Priority dials, exposure compensation and real Auto ISO limits',()=>{
  assert.equal(meter({...auto,aperture:2}).mode,'A');
  assert.equal(meter({...auto,speed:5}).mode,'S');
  const manual = {...auto,aperture:1,speed:10};
  const base = meter(manual);
  assert.equal(base.mode,'M');
  assert.equal(meter({...manual,ev:3}).gain,2*base.gain);
  const dark = meter({...auto,aperture:7,speed:12},true);
  assert.equal(dark.iso,6400);
  assert.ok(dark.limited && dark.gain<1);
});
test('Focus follows the scene rather than the LCD coordinates',()=>{
  assert.equal(focusPlane(1160,650,true),1);
  assert.equal(focusPlane(1160,650,false),0);
  assert.equal(focusPlane(410,1210,true),2);
  assert.equal(focusPlane(1800,200,true),0);
});
