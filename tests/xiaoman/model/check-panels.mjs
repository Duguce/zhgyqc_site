import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {doorZ} from '../../../scripts/xiaoman/nest/architecture/grid.js';
import {entrance} from '../../../scripts/xiaoman/nest/architecture/entrance.js';
import {batch,surface,V} from '../../../scripts/xiaoman/nest/core/studio.js';
import {walls} from '../../../scripts/xiaoman/nest/interior/interior.js';
import {carvings} from '../../../scripts/xiaoman/nest/materials/carving.js';
import {dressTimber} from '../../../scripts/xiaoman/nest/materials/timber.js';

const require=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {Group,Raycaster,Texture}=require('three');
function wood(){
  const mat=surface(0xffffff,{map:new Texture(),normalMap:new Texture()});
  Object.assign(mat.userData,{timber:true,interior:true});
  return mat;
}
const root=new Group(),m={wood:wood(),oak:wood(),lacquer:wood(),brass:surface(0)};
const maps={valleys:new Texture(),sprigs:new Texture(),portal:new Texture()};
walls(root,m,{inlay(){},plaster(){}},carvings(m,maps));
dressTimber(root);

// The two relief sheets each contain 4 x 4 tiles, numbered from top left.
function tile(mat,u,v){
  const sheet=[maps.valleys,maps.sprigs].indexOf(mat.bumpMap);
  assert.ok(sheet>=0&&u>0&&u<1&&v>0&&v<1);
  return sheet*16+Math.floor(4*u)+4*Math.floor(4*(1-v));
}
const carved=o=>o.geometry.hasAttribute('cut');
const count={entry:0,scroll:0,rear:0,window:0};
const samples=root.children.filter(carved).map(({geometry:g,material:mat,position:p})=>{
  const wall=p.x<-4?'entry':p.x>4?'scroll':p.z>7?'rear':'window';
  count[wall]++;
  const {uv1,cut}=g.attributes;
  assert.equal(mat.displacementMap,mat.bumpMap);
  assert.equal(mat.bumpMap.channel,1);
  const motif=tile(mat,uv1.getX(0),uv1.getY(0)),depth=cut.getZ(0);
  assert.ok(depth>.001&&depth<.005);
  for(let i=0;i<cut.count;i++){
    assert.equal(tile(mat,uv1.getX(i),uv1.getY(i)),motif,'Relief crosses a tile edge');
    assert.equal(cut.getZ(i),depth);
  }
  // Both axes span the full motif, leaving a small inset against mip bleed.
  for(const axis of ['getX','getY']){
    const values=Array.from({length:uv1.count},(_,i)=>uv1[axis](i));
    const extent=4*(Math.max(...values)-Math.min(...values));
    assert.ok(extent>.95&&extent<1,'Clipped or stretched relief');
  }
  const direction={entry:V(-1,0,0),scroll:V(1,0,0),rear:V(0,0,1),window:V(0,0,-1)}[wall];
  return {wall,p:p.clone(),direction,motif,depth,half:g.parameters.width/2};
});
assert.deepEqual(count,{entry:6,scroll:8,rear:10,window:6});
assert.equal(new Set(samples.map(s=>s.motif)).size,30);
const belowScroll=samples.filter(s=>s.wall==='scroll'&&Math.abs(s.p.z-doorZ)<.9);
assert.equal(belowScroll.length,2);
assert.ok(Math.max(...belowScroll.map(s=>s.depth))<Math.min(...samples.filter(s=>s.wall==='entry').map(s=>s.depth)));
assert.ok(new Set(samples.map(s=>s.depth)).size>=10,'Relief depths flattened');

// Probe the assembled walls from inside the room, including the corners
// near the stiles. Merging by material must preserve both UV channels.
const ray=new Raycaster();
function checkFaces(){
  root.updateMatrixWorld(true);
  for(const {p,direction:d,motif,half} of samples){
    // Probe the two heights of the window rails and their intersections
    // with the stiles, including the return into each neighbouring wall.
    const edge=half-.018;
    for(const u of [-edge,-.26,.002,.26,edge])for(const v of [-.199,-.12,.001,.12,.199]){
      ray.set(p.clone().addScaledVector(d,-2).add(V(d.z*u,v,-d.x*u)),d);
      const [hit]=ray.intersectObjects(root.children,false);
      assert.ok(hit&&carved(hit.object)&&Math.abs(hit.distance-2)<.001,'Buried or missing motif '+motif);
      assert.equal(tile(hit.object.material,hit.uv1.x,hit.uv1.y),motif);
    }
  }
  for(const offset of [-.76,0,.76]){
    ray.set(V(0,.37,doorZ+offset),V(-1,0,0));
    assert.equal(ray.intersectObjects(root.children,false).length,0,'Blocked doorway');
  }
}
checkFaces();
batch(root);
assert.equal(root.children.filter(carved).length,2,'Expected one batch per relief sheet');
checkFaces();
console.log('Checked 30 distinct wall reliefs, carving depths, doorway and merged faces');

// Check the hanging pulls on both sides of each moving door. They must
// swing in opposite directions, pause with the timeline and return to rest.
const foyer=new Group();
Object.assign(m,{exterior:wood(),externalOak:wood(),gold:surface(0),sill:surface(0),
  finish:mat=>mat,opening:{value:0}});
const slide=entrance(foyer,m,carvings(m,maps));
const pulls=['DoorLeft','DoorRight'].map(name=>foyer.getObjectByName(name).children
  .find(g=>g.isGroup&&g.children.some(o=>o.material===m.brass)));
let peak=0;
for(let i=0;i<=240;i++){
  const t=1-Math.abs(1-i/120);
  slide(t);
  const angle=pulls[0].rotation.z;
  peak=Math.max(peak,Math.abs(angle));
  assert.ok(Math.abs(angle+pulls[1].rotation.z)<1e-6);
  if(t===0||t===1)assert.ok(Math.abs(angle)<1e-6);
  slide(t);
  assert.equal(pulls[0].rotation.z,angle);
}
assert.ok(peak>.04&&peak<.18,'Unexpected door pull swing');
