import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {cabinet} from '../../../scripts/xiaoman/nest/interior/cabinet.js';
import {surface,V} from '../../../scripts/xiaoman/nest/core/studio.js';

const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Scene,Raycaster,Texture}=require('three');
const m={cabinet:new Texture()};
for(const key of ['oak','wood','rug','brass','gold','tile','lime'])m[key]=surface(0xffffff);
const shelf=cabinet(new Scene(),m,new Texture());
const contents=shelf.getObjectByName('ShelfContents');
const sword=shelf.children.find(o=>o.userData.action==='sword');
shelf.updateMatrixWorld(true);
assert.equal(shelf.userData.action,'decor');
assert.ok(sword&&contents);
let triangles=0;
shelf.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry;
  triangles+=(g.index??g.attributes.position).count/3;
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,g.attributes.position.count);
    assert.ok(a.array.every(Number.isFinite));
  }
});

// Pixel-space radii must not invoke world-scale adaptive tessellation.
assert.ok(triangles<32000,'Excessive cabinet tessellation: '+triangles);

// Probe the silhouette from around the vessel, including the previously
// missing side. Separate rays through the shoulders and neck prevent
// a square billboard or single raised panel from passing the test.
const ray=new Raycaster();
const scale=contents.scale.x;
let samples=0;
for(const [x,y,z,radius] of [
  [652,-256,78,58],[652,-143,78,14],[465,-518,81,62],
  [465,-446,81,11],[461,-777,80,65]
]){
  for(let angle=0;angle<360;angle+=15){
    const a=angle*Math.PI/180,dx=Math.sin(a),dz=Math.cos(a);
    for(const side of [-.72,0,.72]){
      ray.ray.origin.copy(contents.localToWorld(V(x+dx*radius*1.5+side*dz*radius,y,z+dz*radius*1.5-side*dx*radius)));
      ray.ray.direction.set(-dx,0,-dz);
      const hit=ray.intersectObject(contents).find(h=>h.object.material.map===m.cabinet);
      const expected=radius*(1.5-Math.sqrt(1-side*side));
      assert.ok(hit&&Math.abs(hit.distance/scale-expected)<1.6,
        `Missing or distorted vessel at ${x}, ${y}, azimuth ${angle}, offset ${side}`);
      samples++;
    }
  }
}
// Below the cap surface, the cord and tassel must entirely clear the lip.
let hanging=0;
sword.traverse(o=>{
  if(!o.isMesh)return;
  const p=o.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const v=shelf.worldToLocal(o.localToWorld(V().fromBufferAttribute(p,i)));
    if(v.y<2.615 && v.x>.5){
      assert.ok(v.z>.2855,'Tassel penetrates the cabinet cap at '+v.toArray());
      hanging++;
    }
  }
});
assert.ok(hanging>0);
console.log('Checked cabinet clearance and',samples,'vessel silhouette samples on',triangles,'triangles');
