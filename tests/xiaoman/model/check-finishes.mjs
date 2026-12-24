import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spandrel,tenon} from '../../../scripts/xiaoman/nest/architecture/joinery.js';
import {reedBlinds} from '../../../scripts/xiaoman/nest/architecture/reed-blinds.js';
import {batch,box,surface} from '../../../scripts/xiaoman/nest/core/studio.js';
import {dressTimber,polished} from '../../../scripts/xiaoman/nest/materials/timber.js';
import {bakedLight} from '../../../scripts/xiaoman/nest/materials/baked-light.js';
import {precipitation} from '../../../scripts/xiaoman/nest/materials/precipitation.js';

// Exercise all shader interpolation branches before opening a browser.
for(const plane of ['inside','window','outside','floor','ceiling','bridge']){
  for(const kind of ['elm','nap','lime','chalk','washi']){
    const source=bakedLight(plane,kind);
    assert.match(source,/texture2D\(baked/);
    assert.doesNotMatch(source,/undefined|NaN/);
  }
}
for(const [plane,kind,expected] of [
  ['bridge','elm','path'],['','elm','endFace'],['','fired','channel'],
  ['','granite','shade'],['outside','lime','film.x']
]){
  const source=precipitation(plane,kind,false,false);
  assert.ok(source.includes(expected));
  assert.doesNotMatch(source,/undefined|NaN/);
}

// Check the signed face masks on real geometry. The merged draws must
// distinguish post sides, end grain, worn ledges and the mortise shadow.
const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Group,Raycaster,Vector3}=require('three');
const frame=new Group(),wood=surface(0xffffff),oak=surface(0xffffff);
wood.userData.timber=oak.userData.timber=true;
box(frame,wood,0,1.99,0,.218,3.98,.24,.009);
polished(box(frame,wood,0,.62,.162,4.23,.118,.506,.024));
box(frame,oak,0,2.961,.033,4,.206,.246,.008);
tenon(frame,{wood,oak},0,2.961,.156);
dressTimber(frame);
batch(frame);
assert.equal(frame.children.length,2);
const masks=mat=>frame.children.find(o=>o.material===mat).geometry.attributes.timber;
const stock=masks(wood),beam=masks(oak);
assert.ok(stock.normalized && beam.normalized);
const any=(attr,test)=>Array.from({length:attr.count},(_,i)=>i).some(i=>test(attr,i));
assert.ok(any(stock,(a,i)=>a.getY(i)<-.5),'Missing long-grain post checks');
assert.ok(any(stock,(a,i)=>a.getY(i)>.5),'Missing end grain');
assert.ok(any(stock,(a,i)=>a.getW(i)<0),'Missing sill polish');
assert.ok(any(beam,(a,i)=>a.getW(i)>.9),'Missing socket shadow');
assert.ok(!any(beam,(a,i)=>a.getY(i)<0),'Post checks leaked onto the rail');

// Look down both faces of a carved shoulder before the static merge.
// No raised stroke or pin may project across a pierced opening or
// float clear of its stock, including on the reflected installation.
for(const dir of [-1,1]){
  const piece=new Group(),lacquer=surface(0xffffff);
  lacquer.userData.timber=true;
  const w=.622,h=.383,d=.145;
  spandrel(piece,{wood,oak,lacquer},0,0,0,dir,w,h,d);
  piece.updateMatrixWorld();
  const blank=piece.children.find(o=>o.geometry.type==='ExtrudeGeometry');
  const ray=new Raycaster();
  const point=new Vector3();
  for(const mesh of piece.children){
    if(mesh===blank)continue;
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      if(Math.abs(point.z)<d/2)continue;
      const side=Math.sign(point.z);
      ray.ray.origin.set(point.x,point.y,side*d);
      ray.ray.direction.set(0,0,-side);
      const hit=ray.intersectObject(blank)[0];
      assert.ok(hit&&hit.distance<d/2,'Trim left the carved face');
    }
  }
  dressTimber(piece);
  batch(piece);
  piece.updateMatrixWorld();
  assert.equal(piece.children.length,3);
  for(const v of [.09,.28]){
    ray.ray.origin.set(.4*w*dir,-v*h,d);
    ray.ray.direction.set(0,0,-1);
    assert.equal(ray.intersectObjects(piece.children).length,0,'Pierced leaf blocked');
  }
}

// The cloth, hanging rods and their projected shade must stay together
// when the weather changes, even if animation frames arrive irregularly.
function screens(rate){
  const scene=new Group(),weather={x:1,z:0,w:.32},blindHeight={value:0};
  const lower=reedBlinds(scene,new Group(),{wood,oak,brass:surface(0),
    finish(mat){mat.userData.timber=true;return mat},weather,blindHeight});
  const roll=scene.getObjectByName('Reed rollers'),mat=scene.getObjectByName('Reed screens');
  const g=mat.children[0].geometry;
  function step(){
    lower(1/rate,.92);
    const end=g.drawRange.count-1;
    assert.ok(end>=0&&end<g.index.count);
    const drop=mat.position.y-roll.position.y;
    assert.ok(Math.abs(drop+g.attributes.position.getY(g.index.getX(end)))<.043);
    assert.equal(blindHeight.value,roll.position.y);
    return drop;
  }
  assert.ok(step()<.2,'Frost alone lowered the rain blind');
  weather.w=.97;
  for(let i=1;i<rate;i++)step();
  const snow=step();
  assert.ok(snow>.4&&snow<1);
  weather.w=0;weather.z=1;
  for(let i=1;i<rate;i++)step();
  const rain=step();
  assert.ok(rain>snow+.55&&rain<2);
  weather.z=0;
  for(let i=1;i<rate*2;i++)step();
  assert.ok(step()<.1);
  return rain;
}
assert.ok(Math.abs(screens(24)-screens(120))<1e-6);
