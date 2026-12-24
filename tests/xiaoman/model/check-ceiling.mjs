import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {doorZ,wallBays} from '../../../scripts/xiaoman/nest/architecture/grid.js';
import {surface} from '../../../scripts/xiaoman/nest/core/studio.js';
import {ceiling} from '../../../scripts/xiaoman/nest/interior/interior.js';
import {dressTimber} from '../../../scripts/xiaoman/nest/materials/timber.js';

const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Group,Raycaster,Texture,Vector3}=require('three');
function wood(){
  const mat=surface(0xffffff);
  Object.assign(mat.userData,{timber:true,interior:true});
  return mat;
}
const root=new Group();
const materials={wood:wood(),oak:wood(),lacquer:wood(),overhead:wood(),
  coffer:new Texture(),brass:surface(0),finish:m=>m};
ceiling(root,materials,{insert(){}});
dressTimber(root);
root.updateMatrixWorld(true);
const parts=root.children;
const brackets=parts.filter(o=>o.geometry.type==='ExtrudeGeometry');
const panels=parts.filter(o=>o.material.name==='LotusCoffer');
assert.equal(brackets.length,2*wallBays.length);
assert.equal(panels.length,2);
assert.equal(parts.filter(o=>o.material===materials.overhead).length,18*7);
for(const {geometry:g} of parts){
  const cut=g.attributes.timber;
  // A wrapped signed byte would mark the overhead timber as a handrest.
  if(cut)for(let i=0;i<cut.count;i++)assert.ok(cut.getW(i)>=0,'Overflow in timber shading');
}

const ray=new Raycaster();
function first(from,direction,objects=parts){
  ray.set(new Vector3(...from),new Vector3(...direction));
  const [hit]=ray.intersectObjects(objects,false);
  assert.ok(hit,'Gap at '+from);
  return hit;
}
const up=[0,1,0];
// The desk and the moon-window axis should see the flower, with no
// lowered cross-member between the observer and either painted bay.
for(const [i,z] of [doorZ,(wallBays[2]+wallBays[3])/2].entries()){
  for(const x of [-.36,.008,.36])for(const offset of [-.32,0,.32]){
    assert.equal(first([x,1.6,z+offset],up).object,panels[i]);
  }
  const depth=(wallBays[i+2]-wallBays[i+1]-.21)/2;
  for(const sign of [-1,1]){
    // Read the horizontal lip beside the centre tie's projecting rosette.
    for(const [x,dz] of [[.824*sign,.04],[.35,(depth-.01)*sign]]){
      const lip=first([x,1.6,z+dz],up);
      assert.equal(lip.object.material,materials.wood);
      assert.ok(Math.abs(lip.point.y-(i?3.9055:3.88))<.001,'Uneven coffer lip');
    }
  }
}
for(const z of wallBays.slice(1,-1)){
  const crown=first([.008,3.2,z],up).point.y;
  for(const s of [-1,1]){
    const seat=first([s*3.56,3.2,z],up).point.y;
    assert.ok(Math.abs(crown-seat-.049)<.001,'Unexpected camber');
    for(const x of [3.65,3.88,4.1]){
      const top=first([s*x,3.8,z],[0,-1,0],brackets).point.y;
      assert.ok(top>=seat&&top<seat+.008,'Bracket misses the tie or cuts too deeply into it');
    }
    for(const face of [-1,1]){
      const cheek=first([s*4.198,3.744,z+face*.32],[0,0,-face]);
      assert.equal(cheek.object.material,materials.wood);
      const reveal=(cheek.point.z-z)*face-.119;
      assert.ok(reveal>.001&&reveal<.004,'Buried or floating tenon');
    }
  }
}
