import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {foundation} from '../../../scripts/xiaoman/nest/landscape/bedrock.js';
import {doorZ} from '../../../scripts/xiaoman/nest/architecture/grid.js';
import {steps,boards,plankPitch,plankStart,bays,trestle,platformBoards,platformHalf,
  platformRail,railHalf} from '../../../scripts/xiaoman/nest/architecture/trail.js';
import {bridge} from '../../../scripts/xiaoman/nest/architecture/structure.js';
import {surface,V} from '../../../scripts/xiaoman/nest/core/studio.js';

// Use the model builder's Three installation. No browser or WebGL required.
const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Raycaster,Scene,DoubleSide}=require('three');
const scene=new Scene();
const m={finish:material=>material};
for(const key of ['rock','sill','paving','exterior','externalOak','brass','walk']){
  m[key]=surface(0xffffff,{side:DoubleSide});
}
foundation(scene,m,{});
const path=bridge(scene,m);
scene.updateMatrixWorld(true);

// Test the built triangles, including the gaps between terrain samples.
// Check the full bed beneath both kerbs and the level walking surface
// between them, allowing for the small bevel around each tread.
const rock=scene.getObjectByName('CliffShelf');
const {position,uv,normal}=rock.geometry.attributes;
assert.equal(uv.count,position.count);
assert.ok(uv.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
const ray=new Raycaster(V(),V(0,-1,0));
let samples=0;
for(let i=1;i<steps.length;i++){
  const a=steps[i-1],b=steps[i];
  for(let j=-10;j<=10;j++){
    const d=.093*j;
    const start=V(a.x+d*a.dx,8,a.z+d*a.dz);
    const end=V(b.x+d*b.dx,8,b.z+d*b.dz);
    for(const t of [.02,.3,.6,.99]){
      ray.ray.origin.lerpVectors(start,end,t);
      const bed=ray.intersectObject(rock)[0];
      assert.ok(bed && bed.point.y<b.y-.02 && bed.point.y>b.y-1,
        `Missing support or exposed rock at stair ${i}, offset ${d}, fraction ${t}`);
      if(Math.abs(d)<.72 && t>.1 && t<.9){
        const top=ray.intersectObject(path)[0];
        assert.ok(top && Math.abs(top.point.y-b.y)<.001,
          `Obstructed or missing tread at stair ${i}, offset ${d}, fraction ${t}`);
      }
      samples++;
    }
  }
}
console.log('Checked trail support and clearance at',samples,'points');

// The lower courses must bite into the shelf without the rock reaching
// the timber above them. Probe across each shoe, not just its centre.
for(let i=1;i<bays;i+=2){
  for(const offset of [-.21,0,.21]){
    ray.ray.origin.set(trestle(i)+offset,-2.45,4.1);
    const bed=ray.intersectObject(rock)[0];
    assert.ok(bed && bed.point.y>=-3.062 && bed.point.y< -2.67,
      `Unseated or buried bridge support at bay ${i}, offset ${offset}`);
    ray.ray.origin.set(trestle(i)+offset,0,4.79);
    const seat=ray.intersectObject(rock)[0];
    assert.ok(seat && seat.point.y> -1.52 && seat.point.y< -.6,
      `Exposed or buried upper bearing at bay ${i}, offset ${offset}`);
  }
}
for(let i=0;i<boards;i++){
  for(const offset of [-.69,0,.69]){
    ray.ray.origin.set(plankStart-i*plankPitch,3,doorZ+offset);
    const top=ray.intersectObject(scene)[0];
    assert.ok(top && top.object.material===m.walk && Math.abs(top.point.y)<.003,
      `Missing or obstructed bridge board ${i}, offset ${offset}`);
  }
}

// Both wings of the landing need continuous planks and a joist under
// the widened rail. The first ordinary board must return to bridge width.
const mid=(trestle(0)+trestle(1))/2;
assert.ok(platformRail>railHalf && platformHalf>platformRail);
for(const side of [-1,1]){
  for(let i=0;i<=platformBoards;i++){
    ray.ray.origin.set(plankStart-i*plankPitch,.05,doorZ+side*(platformHalf-.025));
    const plank=ray.intersectObject(path)[0];
    assert.equal(plank?.object.material===m.walk,i<platformBoards,
      `Incorrect platform width at board ${i}, side ${side}`);
  }
  ray.ray.origin.set(mid,-.09,doorZ+side*platformRail);
  const joist=ray.intersectObject(path)[0];
  assert.ok(joist && joist.object.material===m.externalOak && Math.abs(joist.point.y+.13)<.005,
    'Missing landing joist on side '+side);
}
// Probe both heights of the L-shaped rail, away from the corner posts.
for(const side of [-1,1])for(const h of [.31,.795]){
  ray.set(V(mid,h,doorZ),V(0,0,side));
  const flank=ray.intersectObject(path)[0];
  assert.ok(flank && Math.abs(flank.distance-platformRail)<.05,'Misplaced landing rail');
  ray.set(V(mid,h,doorZ+side*(platformRail+railHalf)/2),V(-1,0,0));
  const turn=ray.intersectObject(path)[0];
  assert.ok(turn && Math.abs(turn.point.x-trestle(1))<.05,'Missing rail return');
}
console.log('Checked landing planks, joists, rail returns and upper bearings');

// The new shoe, plates and bolts must stay outside the hand and walking
// corridor. Cast across both rails between the tread and the handrail.
for(let i=0;i<boards;i++){
  const x=plankStart-i*plankPitch;
  for(const side of [-1,1]){
    ray.ray.direction.set(0,0,side);
    for(const h of [.094,.31,.795]){
      ray.ray.origin.set(x,h,doorZ);
      const hit=ray.intersectObject(path)[0];
      if(hit)assert.ok(hit.distance>.762,'Rail intrusion above plank '+i);
    }
  }
}
console.log('Bridge side clearance checked at',boards*6,'points');
