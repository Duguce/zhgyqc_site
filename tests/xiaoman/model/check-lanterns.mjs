import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {checkRoomModel} from './check-loader.mjs';
import {batch,surface} from '../../../scripts/xiaoman/nest/core/studio.js';
import {lanterns} from '../../../scripts/xiaoman/nest/architecture/lanterns.js';

const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Group,Texture,Vector3,Vector4}=require('three');
const file=new URL('../../../assets/xiaoman/nest/cascade/lanterns.glb',import.meta.url);
const model=await checkRoomModel(file);
const house=new Group(),maps={lanterns:model};
for(const name of ['silk','wood','elm','bronze'])maps[name]=new Texture();
const m={weather:new Vector4(),externalOak:surface(0),brass:surface(0)};
const update=lanterns(house,m,new Texture(),maps);
batch(house);
const pivots=house.children.filter(o=>o.name.startsWith('Lantern'));
assert.equal(pivots.length,5);
const shades=pivots.map(o=>o.children[0].children.find(c=>c.isGroup));
const panels=shades.map(o=>o.children.find(c=>c.material?.map===maps.silk));
const knot=shades[0].children.find(c=>c.isGroup);
const v=new Vector3();
for(const node of model.children){
  const g=node.geometry;
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  if(node.name==='Cane'){
    // Both hoop centres belong on the lamp axis, even above eye level.
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      assert.ok(Math.hypot(v.x,v.z)<.164,'Loose study lamp hoop');
    }
  }
}
assert.ok(panels.every(o=>o.material===panels[0].material));
assert.equal(shades[4].children.filter(c=>c.isGroup).length,0);
assert.equal(update(false,0,0,0),0);
assert.equal(panels[0].material.emissiveIntensity,0);
m.weather.y=1;
assert.equal(update(true,0,0,0),1);
assert.deepEqual(pivots.map(p=>p.visible),[false,false,true,true,true]);
assert.ok(panels[0].material.emissiveIntensity>0);
let maxSwing=0,maxTail=0;
for(const fps of [24,60,120]){
  for(let i=0;i<fps*12;i++){
    const t=i/fps;
    update(false,t,Math.sign(Math.cos(2.6*t)),1/fps);
    house.updateMatrixWorld();
    maxTail=Math.max(maxTail,knot.rotation.x**2+knot.rotation.z**2);
    for(const [j,pivot] of pivots.entries()){
      const angle=pivot.rotation.x**2+pivot.rotation.z**2;
      if(j===4)assert.equal(angle,0);
      maxSwing=Math.max(maxSwing,angle);
      panels[j].getWorldPosition(v);
      // Keep the 20 cm eave radius clear of the door leaves and the
      // smaller shade in front of the projecting window brackets.
      if(j<2)assert.ok(v.x+.2< -4.79);
      else if(j<4)assert.ok(v.z+.2*.78< -.253);
    }
  }
}
assert.ok(maxSwing>.01**2 && maxSwing<(5*Math.PI/180)**2);
assert.ok(maxTail>maxSwing && maxTail<.4**2);
const last=knot.rotation.toArray();
update(false,0,-1,0);
assert.deepEqual(knot.rotation.toArray(),last);
for(let i=0;i<600;i++)update(false,i/60,0,1/60);
assert.ok(pivots.every(p=>Math.abs(p.rotation.z)<.00001));
console.log('Checked five lanterns, rig clearance, wind reversal, pause and damping');
