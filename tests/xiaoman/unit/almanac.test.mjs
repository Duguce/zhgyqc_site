import assert from 'node:assert/strict';
import test from 'node:test';
import {almanac} from '../../../scripts/xiaoman/nest/lighting/almanac.mjs';
import {phenologyAt} from '../../../themes/qinglan/assets/js/weather/phenology.mjs';
import {termIds,yearTerms} from '../../../themes/qinglan/assets/js/weather/current-term.mjs';
import {routine,habits} from '../../../scripts/xiaoman/nest/companion/routine.mjs';

test('Home and lodge change term together, keeping vegetation continuous across every boundary',()=>{
  for(let year=2016;year<=2040;year++)for(const {id,index,start,end} of yearTerms(year)){
    const before=phenologyAt(start-1),at=phenologyAt(start);
    assert.equal(before.id,termIds[(index+23)%24]);
    assert.equal(at.id,id);
    assert.equal(at.end,end);
    assert.ok(at.growth.every((x,i)=>x>=0&&x<=1&&Math.abs(x-before.growth[i])<1e-8));
    const env={};
    assert.equal(almanac(env,start-1),start);
    assert.equal(env.term,before.id);
    assert.equal(almanac(env,start),start+60000);
    assert.equal(env.term,at.id);
    assert.equal(env.silk,at.silk);
    assert.deepEqual(env.growth,at.growth);
  }
});

test('The solar term starts at the crossing, not midnight. Southern foliage follows local seasons',()=>{
  const ms=Date.parse('2026-05-21T08:37:00+08:00');
  assert.equal(phenologyAt(ms-1).id,'lixia');
  assert.equal(phenologyAt(ms).id,'xiaoman');
  assert.equal(phenologyAt(ms).season,'summer');
  assert.equal(phenologyAt(ms,true).id,'xiaoman');
  assert.equal(phenologyAt(ms,true).season,'winter');
  assert.equal(phenologyAt(ms,true).silk,'');
  assert.equal(phenologyAt(ms,false,'invalid').id,'xiaoman');
  assert.equal(phenologyAt(Date.UTC(2050,11,25)).id,'dongzhi');
});

test('Qingming mist requires observed rain, including in preview',()=>{
  for(const sky of ['Clear','Clouds','Snow','Overcast','Rain']){
    const env={sky};
    almanac(env,Date.UTC(2026,3,10));
    assert.equal(env.drizzle>0,sky==='Rain');
    almanac(env,Date.UTC(2026,11,25),false,'qingming');
    assert.equal(env.drizzle>0,sky==='Rain');
    almanac(env,Date.UTC(2026,11,25));
    assert.equal(env.drizzle,0);
  }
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
  assert.equal(pick({sky:'Rain',term:'xiaoman'}),'rain');
  assert.equal(pick({term:'bailu',dew:.72}),'dew');
  assert.equal(pick({sun:.09}),'morning');
  assert.equal(pick({term:'xiaoman'},'festival'),'sun');
  assert.equal(pick({},'sun'),undefined);
  assert.ok(habits.rug[0]>75);
});
