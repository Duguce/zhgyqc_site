import assert from 'node:assert/strict';
import test from 'node:test';
import {solarTerm,terms,phenology} from '../../../scripts/xiaoman/nest/lighting/almanac.mjs';
import {routine,habits} from '../../../scripts/xiaoman/nest/companion/routine.mjs';

test('All 24 terms occur in order, including the spring longitude wrap',()=>{
  const year=[];
  for(let i=0;i<365;i++){
    const key=solarTerm(Date.UTC(2026,0,1+i));
    if(year.at(-1)!==key)year.push(key);
    assert.equal(phenology(key).length,4);
    assert.ok(phenology(key).every(x=>x>=0&&x<=1));
  }
  assert.deepEqual(year,[...terms.slice(18),...terms.slice(0,19)]);
});

test('The lodge celebrates on the local civil date, independently of the visitor clock',()=>{
  const midnight=Date.parse('2026-05-21T00:00:00+08:00');
  assert.equal(solarTerm(midnight-1),'lixia');
  assert.equal(solarTerm(midnight),'xiaoman');
  assert.equal(solarTerm(midnight,0),'lixia');
  assert.equal(solarTerm(Date.parse('2026-12-22T12:00:00+08:00')),'dongzhi');
});

test('Reading, projection and camera take priority over weather and festivals',()=>{
  const e={scene:'Room',term:'xiaoman',cold:1,night:true};
  const pick=(more,t=90)=>routine({...e,...more},t,()=>true);
  for(const stop of [{paused:true},{moving:true},{scene:'Finder'}])assert.equal(pick(stop),undefined);
  assert.equal(pick({holo:1}),'screen');
  assert.equal(pick({reading:true},5),null);
  assert.equal(pick({reading:true}),'reading');
  assert.equal(pick({}),'rug');
  assert.equal(pick({},15),'festival');
});

test('Idle habits respect the direct beam, weather and individual cooldowns',()=>{
  const pick=(extra,blocked='')=>routine({scene:'Room',sun:.66,direct:.68,temp:22,...extra},16,key=>key!==blocked);
  assert.equal(pick({}),'sun');
  assert.equal(pick({direct:0}),undefined);
  assert.equal(pick({sky:'Rain'}),'rain');
  assert.equal(pick({sun:.09}),'morning');
  assert.equal(pick({term:'xiaoman'},'festival'),'sun');
  assert.equal(pick({},'sun'),undefined);
  assert.ok(habits.rug[0]>75);
});
