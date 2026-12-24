import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {box,mesh,post,random,sin,cos} from '../core/studio.js';
import {polished} from '../materials/timber.js';
import {doorZ} from './grid.js';

// World metres. The joists, bearing stones, paving and rails all use
// the same survey, starting at the outer face of the door sill.
export const bays=5,bayPitch=1.315,trestle=i=>-5.03-i*bayPitch;
export const plankPitch=.246,plankStart=-5.078;
// Widen the first six planks only. Both new corner posts sit on the
// crossbeam, inboard of the last full-width plank's drip edge.
export const platformHalf=1.37,railHalf=.87,platformRail=platformHalf-.12;
export const platformBoards=6,platformEnd=plankStart-(platformBoards-.5)*plankPitch;
export const boards=Math.ceil((plankStart-trestle(bays))/plankPitch)+1;
export const landing=plankStart-(boards-.5)*plankPitch;
export const bend=landing-1.96;

function section(x,y,z,angle){
  return {x,y,z,dx:sin(angle),dz:cos(angle)};
}

// The edge shared by two treads bisects their directions. This keeps
// the inside of the turn walkable and the kerb stones flush at each joint.
function survey(){
  const rand=random(285),cuts=[section(bend,0,doorZ,0)];
  for(let i=1;i<=16;i++){
    const angle=1.48*T.MathUtils.smoothstep(i,1,12)+.68*T.MathUtils.smoothstep(i,11,16);
    const prev=cuts[i-1],run=.382+rand()*.026;
    const heading=(Math.atan2(prev.dx,prev.dz)+angle)/2;
    cuts.push(section(prev.x-run*cos(heading),prev.y+.127+rand()*.006,
      prev.z+run*sin(heading),angle));
  }
  return cuts;
}
export const steps=survey();

// Signed height is measured from the path rather than from sea level.
// The rock shelf can rise around a step without poking through its top.
export function nearestPath(x,z){
  let distance=Math.hypot(x-T.MathUtils.clamp(x,bend,landing),z-doorZ),height=0;
  for(let i=1;i<steps.length;i++){
    const a=steps[i-1],b=steps[i],dx=b.x-a.x,dz=b.z-a.z;
    const u=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
    const d=Math.hypot(x-a.x-u*dx,z-a.z-u*dz);
    if(d<distance){distance=d;height=a.y+(b.y-a.y)*u}
  }
  return {distance,height};
}

// A bevel follows both edges of a wedge, including the short inner arc.
// Pack the lateral offset, distance to the riser and colour variation
// into the stone mesh, leaving the walking line continuous across joints.
function slab(p,m,a,b,left,right,top,depth,bevel,tone,station=0){
  const run=Math.hypot(a.x-b.x,a.z-b.z),width=right-left;
  const g=new RoundedBoxGeometry(run,depth,width,1,bevel);
  const {position,uv}=g.attributes;
  const paving=[];
  for(let i=0;i<position.count;i++){
    const u=.5-position.getX(i)/run;
    const v=(left+right)/2+position.getZ(i);
    const across=v+.003*(1-2*(v-left)/width);
    const t=.008+.984*u;
    const x=T.MathUtils.lerp(a.x+across*a.dx,b.x+across*b.dx,t);
    const z=T.MathUtils.lerp(a.z+across*a.dz,b.z+across*b.dz,t);
    const y=top+position.getY(i)-depth/2;
    position.setXYZ(i,x,y,z);
    // Use the same grain scale on the return faces and the top.
    const face=Math.floor(3*i/position.count);
    const along=face===0?across:u*run;
    uv.setXY(i,along*1.46+tone*7,(face===1?v:y)*1.31+a.x);
    // Retain the position between uprights after batching. The shaded
    // footprint of the shoe follows the turn even on the inner arc.
    paving.push(v,run*(1-u),tone,station+u);
  }
  g.setAttribute('paving',new T.Float32BufferAttribute(paving,4));
  g.computeVertexNormals();
  mesh(p,g,m.paving);
}

// Keep the top of a pitched rail level across its width. Aligning the
// long axis alone can roll a rectangular rail as the path turns.
function rail(p,mat,a,b,drop,h,w){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
  const piece=box(p,mat,a[0]+x/2,a[1]+y/2-drop,a[2]+z/2,Math.hypot(x,y,z),h,w,.005);
  piece.rotation.set(0,Math.atan2(-z,x),Math.atan2(y,Math.hypot(x,z)),'YXZ');
  return piece;
}

function handrail(p,m,side){
  let previous=[landing-.159,.743,doorZ+railHalf*side];
  for(let i=0;i<steps.length;i+=3){
    const a=steps[i],x=a.x+a.dx*.884*side,z=a.z+a.dz*.884*side;
    const y=a.y;
    // Posts sit over the kerb joint on a dressed stone shoe. The two
    // rails terminate inside the posts, below the weathered cap.
    const yaw=Math.atan2(a.dx,a.dz);
    box(p,m.sill,x,y+.138,z,.216,.258,.216,.012).rotation.y=yaw;
    box(p,m.externalOak,x,y+.523,z,.114,.536,.114,.005).rotation.y=yaw;
    box(p,m.exterior,x,y+.296,z,.14,.066,.14,.005).rotation.y=yaw;
    box(p,m.externalOak,x,y+.799,z,.132,.029,.132,.004).rotation.y=yaw;
    box(p,m.exterior,x,y+.826,z,.156,.032,.156,.005).rotation.y=yaw;
    post(p,m.exterior,x,y+.851,z,.063,.104,.024,4).rotation.y=yaw+Math.PI/4;
    const end=[x,y+.746,z];
    polished(rail(p,m.exterior,previous,end,0,.076,.091));
    rail(p,m.externalOak,previous,end,.37,.05,.062);
    previous=end;
  }
}

export function trail(p,m){
  const rand=random(550);
  for(let i=1;i<steps.length;i++){
    const a=steps[i-1],b=steps[i];
    // Recess the retaining course under the nosing. It runs down to
    // bedrock and covers the joints without coincident vertical faces.
    slab(p,m,a,b,-.96,.96,b.y-.182,.83,.011,.63+rand()*.12,i-1);
    slab(p,m,a,b,-.766,.766,b.y,.19,.014,.94+rand()*.19,i-1);
    for(const side of [-1,1]){
      const mid=side*.884;
      slab(p,m,a,b,mid-.118,mid+.118,b.y+.062+rand()*.016,.273,.017,.78+rand()*.16,i-1);
    }
  }
  // Four staggered courses turn the last riser into a level landing.
  const apron=section(landing,0,doorZ,0);
  let a=apron;
  for(let i=1;i<=4;i++){
    const b=section(T.MathUtils.lerp(landing,bend,i/4),0,doorZ,0);
    const split=(i%2?.31:-.23)+rand()*.13;
    for(const [left,right] of [[-1.05,split],[split,1.05]]){
      slab(p,m,a,b,left,right,rand()*.003,.19,.01,.94+rand()*.14,i-5);
    }
    a=b;
  }
  box(p,m.sill,landing-.98,-.426,doorZ,1.947,.49,2.027,.018);
  box(p,m.sill,landing+.119,-.466,doorZ,.27,.316,2.16,.013);
  for(const side of [-1,1]){
    const z=doorZ+side*railHalf,x=landing-.159;
    box(p,m.sill,x,.056,z,.335,.145,.335,.015);
    box(p,m.sill,x,.367,z,.245,.53,.245,.012);
    box(p,m.sill,x,.641,z,.28,.066,.28,.008);
    box(p,m.sill,x,.733,z,.217,.137,.217,.009);
    post(p,m.sill,x,.857,z,.114,.202,.12,4).rotation.y=Math.PI/4;
    box(p,m.sill,x-.96,.065,z+side*.057,1.574,.148,.196,.015);
    handrail(p,m,side);
  }
}
