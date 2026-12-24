import test from 'node:test';
import assert from 'node:assert/strict';
import {sensor} from '../../../assets/xiaoman/nest/rangefinder/capture/sensor.js';
import {rolls} from '../../../assets/xiaoman/nest/rangefinder/capture/rolls.js';

test('A late eyepiece transition cannot replace a newer album',async ()=>{
  let lower,round=0;
  const view=rolls({lab:{list:()=>Array(++round).fill('photo')}});
  const stale=view.refresh(new Promise(resolve=>{lower=resolve}));
  assert.equal(await view.refresh(),true);
  lower();
  assert.equal(await stale,false);
  assert.equal(view.count,2);
});

test('Cancelled or superseded viewfinder samples cannot replace a later frame',async t=>{
  const frames=new Map();
  let id=0,resolve,shown=0,errors=0;
  const globals={
    requestAnimationFrame:fn=>{frames.set(++id,fn);return id},
    cancelAnimationFrame:key=>frames.delete(key),
    document:{hidden:false}
  };
  for(const [key,value] of Object.entries(globals)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
  }
  const studio={sample:()=>new Promise(done=>{resolve=done})};
  const stream=sensor(studio,{matches:false},{},()=>shown++,()=>errors++);
  stream.start();
  stream.stop();
  stream.start();
  resolve();
  await Promise.resolve();
  assert.equal(shown,0);
  assert.equal(frames.size,1);
  const tick=frames.get(id);
  frames.delete(id);
  const fresh=tick(performance.now()+500);
  resolve();
  await fresh;
  assert.equal(shown,1);
  assert.equal(errors,0);
  stream.stop();
  assert.equal(frames.size,0);
});
