import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {foundation} from '../../../scripts/xiaoman/cascade/bedrock.js';
import {steps,trail} from '../../../scripts/xiaoman/cascade/trail.js';
import {group,surface,V} from '../../../scripts/xiaoman/cascade/studio.js';

// Use the model builder's Three installation. No browser or WebGL required.
const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Raycaster,Scene,DoubleSide}=require('three');
const scene=new Scene(),path=group(scene);
const m={finish:material=>material};
for(const key of ['rock','sill','paving','exterior','externalOak']){
  m[key]=surface(0xffffff,{side:DoubleSide});
}
foundation(scene,m,{});
trail(path,m);
scene.updateMatrixWorld(true);

// Test the built triangles, including the gaps between terrain samples.
// Check the full bed beneath both kerbs and the level walking surface
// between them, allowing for the small bevel around each tread.
const rock=scene.getObjectByName('CliffShelf');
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
