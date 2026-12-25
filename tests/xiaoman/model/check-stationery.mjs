import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {stationery} from '../../../scripts/xiaoman/nest/interior/stationery.js';
import {ceramics} from '../../../scripts/xiaoman/nest/interior/ceramics.js';
import {batch,contact,group,softMap,surface,V} from '../../../scripts/xiaoman/nest/core/studio.js';

const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Scene,Raycaster,Texture,Vector4}=require('three');
const scene=new Scene(),soft=softMap();
const m={surface:new Texture(),fixtures:new Texture({width:512,height:512}),
  weather:new Vector4(),lampBounce:{value:1},blindHeight:{value:3.2}};
for(const name of ['brass','dark','paper','lime','wall','gold'])m[name]=surface(0xffffff);
function prop(name,x,z,w,d){
  const p=group(scene,x,.872,z,name);
  contact(p,soft,0,.0007,0,w,d);
  return p;
}
const {book}=stationery(prop,m);
const letter=scene.children.find(o=>o.userData.action==='moments');
const cup=prop('cup',-1.222,.418,.53,.5);
ceramics(cup,m,soft);
batch(scene);
scene.updateMatrixWorld(true);
scene.traverse(o=>{
  if(o.isMesh)for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
});
const ray=new Raycaster();
function height(p,x,z){
  ray.ray.origin.copy(p.localToWorld(V(x,1,z)));
  ray.ray.direction.set(0,-1,0);
  return 1-ray.intersectObject(p)[0].distance;
}
// The binding is recessed at every section, particularly halfway
// down each page where triangulating just the outline can bridge it.
for(const z of [-.24,-.11,0,.11,.24,.33]){
  const spine=height(book,-.015,z);
  for(const x of [-.16,.16])assert.ok(height(book,x,z)>spine+.016);
}
for(const x of [.178,.24,.316]){
  const space=.074-.029*(x-.11)-height(book,x,.076);
  assert.ok(space>0&&space<.006,'Bookmark clearance '+space);
}
// Wax must rise from the paper to a rim around the lower stamp.
for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  const seal=r=>height(letter,.0099+.06534*r*Math.cos(a),.00876+.05548*r*Math.sin(a));
  assert.ok(seal(.85)>seal(.33)+.001);
  assert.ok(seal(.33)>seal(1.12)+.004);
}
assert.ok(height(cup,.103,0)>height(cup,.035,0)+.0008);
console.log('Checked book, bookmark clearance, wax relief and tea meniscus');
