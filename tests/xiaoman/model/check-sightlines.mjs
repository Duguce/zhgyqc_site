import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {V} from '../../../scripts/xiaoman/nest/core/studio.js';
import {doorZ} from '../../../scripts/xiaoman/nest/architecture/grid.js';
import {throughOpening,sightlines} from '../../../scripts/xiaoman/nest/architecture/sightlines.js';
import {approachDistance,roomOrbit,turnTo} from '../../../scripts/xiaoman/nest/interaction/room-orbit.js';

// Test the silhouette, including a point on the edge of a partly
// uncovered box. A centre-only visibility test clips these cases.
const bounds={min:V(-.4,.7,.94),max:V(.4,1.6,1.55)};
assert.ok(!throughOpening(V(-11,1.5,doorZ),0,bounds));
assert.ok(throughOpening(V(-4,1.5,doorZ),0,bounds));
let visible=0;
for(const x of [-18,-10,-7,-4.9])for(const z of [-11,-6,2.7,2.8,2.91]){
  const eye=V(x,1.5,z);
  for(const gap of [0,.03,.3,.7,1])for(let i=-4;i<=4;i++)for(let j=1;j<=7;j++){
    const point=V(i,1.4,j);
    const door=eye.clone().lerp(point,(-4.7-x)/(i-x));
    const window=eye.clone().lerp(point,-z/(j-z));
    if(gap&&Math.abs(door.z-doorZ)<.914*gap||
       z<0&&Math.hypot(window.x,window.y-2.17)<1.54){
      visible++;
      for(const side of [-1,1]){
        const corner=point.clone().add(V(.5*side,.1,.24));
        assert.ok(throughOpening(eye,gap,{
          min:corner.clone().min(point),max:corner.max(point)
        }),'Cut off visible edge through door or window');
      }
    }
  }
}
assert.ok(visible>100);

// At the bridge the rock under the house and the cabinet project inside
// the same plan. Only the cabinet disappears behind the closed door.
const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Group,Mesh,BoxGeometry,PerspectiveCamera}=require('three');
const building=new Group(),table=new Group(),camera=new PerspectiveCamera(60,1.5,.03,245);
const sill=new Mesh(new BoxGeometry(8.6,2.3,6.3));
sill.position.set(0,-1.55,3.98);building.add(sill);
const book=new Mesh(new BoxGeometry(.6,.1,.4));
book.position.set(0,.9,1.67);book.layers.enable(1);table.add(book);
const apply=sightlines(building,{table,shelves:[]},{root:new Group(),actor:{loc:V()}});
camera.position.set(-9,1.5,doorZ);
camera.lookAt(0,1,doorZ);camera.updateMatrixWorld();
for(const [entry,gap,draw] of [[true,0,false],[true,1,true],[true,0,false],[false,0,true]]){
  apply(camera,gap,entry);
  assert.ok(sill.layers.isEnabled(0),'Stone support clipped on the bridge');
  assert.equal(book.layers.isEnabled(0),draw);
  assert.ok(book.layers.isEnabled(1),'Independent camera exposure lost');
}

// Full orbit and off-centre pushes must stay clear of the writing desk,
// the wall sconces and all four elevations, also on the return arc.
let last;
for(let i=-360;i<=360;i++){
  const yaw=i*Math.PI/180,p=V(0,1.78,5.99);
  roomOrbit(p,yaw);
  if(last)assert.ok(last.distanceTo(p)<.063);
  last=p;
  for(const offset of [-1,0,1])for(const tilt of [-2,0,2]){
    const ray=V(-Math.sin(yaw+offset),tilt,-Math.cos(yaw+offset)).normalize();
    const end=p.clone().addScaledVector(ray,approachDistance(p,ray));
    assert.ok(Math.abs(end.x)<3.601&&end.y>1.119&&end.y<3.061&&end.z>2.769&&end.z<6.581);
  }
}
const forward=V(0,0,-1),back=V(0,0,1);
let previous=forward;
for(let i=1;i<=120;i++){
  const aim=turnTo(V(),forward,back,i/120);
  assert.ok(Math.abs(aim.length()-1)<1e-6&&previous.angleTo(aim)<.027);
  previous=aim;
}
assert.ok(previous.distanceTo(back)<1e-6);
