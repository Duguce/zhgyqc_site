import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {checkRoomModel} from './check-loader.mjs';
import {batch,surface} from '../../../scripts/xiaoman/nest/core/studio.js';
import {lanterns} from '../../../scripts/xiaoman/nest/architecture/lanterns.js';

const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Box3,Group,Texture,Vector3,Vector4}=require('three');
const file=new URL('../../../assets/xiaoman/nest/cascade/lanterns.glb',import.meta.url);
const model=await checkRoomModel(file);
const house=new Group(),maps={lanterns:model};
for(const name of ['silk','wood','elm','bronze'])maps[name]=new Texture();
const m={weather:new Vector4(),externalOak:surface(0),exterior:surface(0),brass:surface(0)};
const update=lanterns(house,m,new Texture(),maps);
batch(house);
const pivots=house.children.filter(o=>o.name.startsWith('Lantern'));
assert.equal(pivots.length,4);
const shades=pivots.map(o=>o.children[0].children.find(c=>c.isGroup));
const panels=shades.map(o=>o.children.find(c=>c.material?.map===maps.silk));
const knot=shades[0].children.find(c=>c.isGroup);
const v=new Vector3();
for(const node of model.children){
  const g=node.geometry;
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  assert.ok(!node.name.endsWith('_study')&&!['Cane','Plain'].includes(node.name),'Stale pendant geometry');
  if(node.name==='Wood_wall'){
    // A collapsed UV triangle has no well-defined tangent under the light.
    const {uv}=g.attributes,ids=g.index.array;
    for(let i=0;i<ids.length;i+=3){
      const a=ids[i],b=ids[i+1],c=ids[i+2];
      const area=(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-
        (uv.getX(c)-uv.getX(a))*(uv.getY(b)-uv.getY(a));
      assert.ok(Math.abs(area)>1e-10,'Degenerate grain on '+node.name);
    }
  }
}
assert.ok(panels.every(o=>o.material===panels[0].material));
assert.ok(!house.getObjectByName('study'));
const walls=house.children.filter(o=>o.name==='wall');
assert.equal(walls.length,2);
const lining=walls[0].children.find(c=>c.material.map===maps.silk).material;
assert.notEqual(lining,panels[0].material);
assert.ok(walls.every(o=>o.children.length===3&&o.children.some(c=>c.material===lining)));
assert.ok(walls[0].position.x*walls[1].position.x<0);
for(const wall of walls){
  const b=new Box3().setFromObject(wall,true);
  const x=[Math.abs(b.min.x),Math.abs(b.max.x)];
  assert.ok(Math.min(...x)>4.27&&Math.abs(Math.max(...x)-4.394)<.002,'Sconce off plaster');
  assert.ok(b.min.z>4.32&&b.max.z<5.44&&b.max.y<2.8,'Sconce overlaps scroll, jamb or rail');
}
const transforms=walls.map(o=>o.matrixWorld.clone());
let previous=0;
for(let i=0;i<=100;i++){
  m.weather.y=i/100;
  update(false,0,0,0);
  const value=lining.emissiveIntensity;
  if(i<=22)assert.equal(value,0);
  assert.ok(value>=previous&&value-previous<.03);
  previous=value;
}
assert.ok(previous>1);
m.weather.y=0;
assert.equal(update(false,0,0,0),0);
assert.equal(panels[0].material.emissiveIntensity,0);
m.weather.y=1;
assert.equal(update(true,0,0,0),1);
assert.deepEqual(pivots.map(p=>p.visible),[false,false,true,true]);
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
      maxSwing=Math.max(maxSwing,angle);
      panels[j].getWorldPosition(v);
      // Keep the 20 cm eave radius clear of the door leaves and the
      // smaller shade in front of the projecting window brackets.
      if(j<2)assert.ok(v.x+.2< -4.79);
      else assert.ok(v.z+.2*.78< -.253);
    }
  }
}
walls.forEach((o,i)=>assert.ok(o.matrixWorld.equals(transforms[i]),'Indoor light moved in wind'));
assert.ok(maxSwing>.01**2 && maxSwing<(5*Math.PI/180)**2);
assert.ok(maxTail>maxSwing && maxTail<.4**2);
const last=knot.rotation.toArray();
update(false,0,-1,0);
assert.deepEqual(knot.rotation.toArray(),last);
for(let i=0;i<600;i++)update(false,i/60,0,1/60);
assert.ok(pivots.every(p=>Math.abs(p.rotation.z)<.00001));
console.log('Checked four outdoor rigs, both sconces, grain, dimming, clearance and wind');
