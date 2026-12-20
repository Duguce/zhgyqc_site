import {headField} from './face.mjs';
import {comb} from './fur.mjs';
import {CatmullRomCurve3} from 'three';
import {part,vec,cream,white,gold,blend,sin,cos,PI,ramp,ovalField,union} from './geometry.mjs';

// Shape the two edges independently. A tube with a circular tip pinches
// on the inside of this tight turn. The rounded cross section between
// the two rails still catches the window light as the ear rotates.
function crest(fan,d,rows,samples,shade) {
  const rail=points=>new CatmullRomCurve3(points.map(([x,y,z])=>vec(d*x,y,z)));
  const inside=rail([[.474,2.918,1.164],[.519,3.26,1.027],[.692,3.473,.937],
    [.846,3.694,.858],[.881,3.896,.789],[.797,4.064,.737],[.59,4.18,.697]]);
  const outside=rail([[.474,2.918,1.164],[1.05,3.168,1.007],[1.268,3.502,.874],
    [1.249,3.824,.792],[1.116,4.033,.736],[.879,4.159,.702],[.59,4.18,.697]]);
  fan.grid(rows,10,(t,v)=>{
    const angle=samples[Math.round(v*10)]*2*PI;
    const u=.5+.5*cos(angle);
    const point=inside.getPoint(t).lerp(outside.getPoint(t),u);
    point.z+=.152*sin(angle)*sin(PI*t)*(1.32-.67*t);
    return [point,shade(t,v),undefined,[u,t]];
  },true,d<0);
}

export function ears(model) {
  const fan=part(model,'Ear fans');
  // Stagger the vanes in depth as well as in height. The innermost plume
  // rolls back towards the brow, the lower tips turn out at the silhouette.
  const feathers=[
    [[.985,3.344],[1.173,3.637],[1.151,3.893],[1.017,4.029],.151],
    [[1.058,3.31],[1.339,3.555],[1.445,3.79],[1.364,4.063],.191],
    [[1.137,3.173],[1.44,3.328],[1.494,3.517],[1.463,3.705],.162],
    [[1.098,3.045],[1.432,3.09],[1.615,3.252],[1.703,3.592],.165],
    [[1.052,2.99],[1.301,2.887],[1.536,2.935],[1.671,3.125],.136]
  ];
  // Concentrate samples along the returning arc and the outer silhouette.
  const sections=[24,16,16,11,14,11];
  const samples=[0,.104,.187,.25,.332,.398,.5,.638,.75,.862];
  const roots=[];
  for(const d of [-1,1]) {
    const p=(x,y,z)=>[d*x,y,z];
    const shade=i=>(t,v)=>{
      const edge=Math.abs(cos(2*PI*v));
      const falloff=.57*edge**3+.11*ramp(.67,.995,t)+.08*i/5;
      return blend(0xffffff,0x606da4,falloff*ramp(.24,.63,t));
    };
    crest(fan,d,sections[0],samples,shade(0));
    feathers.forEach(([mid,bow,hook,end,radius],index)=>{
      const i=index+1;
      // Alternating coverts cast a narrow seam on the next vane.
      const z=.802+.055*i;
      const path=[p(.474,2.918-.012*i,1.164),p(...mid,z),p(...bow,z-.182),
        p(...hook,z-.352),p(...end,z-.414+.042*i)];
      fan.sweep(path,t=>{
        const width=Math.sqrt(sin(PI*t))*(1.16-.24*t)*ramp(1,.506,t)**(i<2?.41:.55);
        return [radius*width,(.143-.007*i)*width*(1-.58*ramp(.32,.93,t))];
      },[0,0,1],shade(i),sections[i],10,v=>samples[Math.round(v*10)]);
    });
    const start=fan.count;
    fan.lock([p(.425,2.878,1.172),p(.616,3.172,1.26),p(.576,3.368,1.18),
      p(.384,3.528,1.016)],.128,.101,[0,0,1],t=>blend(0xffddb0,white,t));
    fan.lock([p(.533,2.904,1.26),p(.91,3.017,1.323),p(1.205,2.891,1.203),
      p(1.484,3.041,1.017)],.129,.105,[0,0,1],t=>blend(white,gold,ramp(.32,1,t)));
    fan.lock([p(.527,2.972,1.199),p(.674,3.193,1.281),p(.731,3.303,1.203),
      p(.927,3.438,1.074)],.122,.087,[0,0,1],t=>blend(cream,white,t),8,7);
    roots.push([start,fan.count]);
  }
  const mesh=fan.finish();
  const {uv}=mesh.geometry.attributes;
  // The last strip of the atlas is reserved for the pale inner tufts.
  for(let i=0;i<uv.count;i++) {
    const root=roots.some(([a,b])=>i>=a&&i<b);
    uv.setY(i,root?.822+.17*uv.getY(i):.004+.8*uv.getY(i));
  }
  for(const [start,end] of roots) comb(mesh,headField,.92,()=>blend(white,cream,.43),start,end,true);
}

const stemRows=29,rows=56,columns=32;
export const stemFraction=stemRows/rows;
const pole=vec(.624,0,.781).normalize(),across=vec(pole.z,0,-pole.x);
const neck=vec(1.667,1.235,-2.394);
const spine=new CatmullRomCurve3([vec(0,1.18,-1.052),vec(.108,1.055,-1.467),
  vec(.433,.865,-1.758),vec(.846,.756,-2.047),
  vec(1.212,.81,-2.221),vec(1.51,.961,-2.346),neck,
  vec(neck.x-.02,1.543,neck.z-.018)]);

const axisTime=t=>t*(spine.points.length-2)/(spine.points.length-1);
export const tailAxis=t=>spine.getPoint(axisTime(t));

// Sample a single continuous cloud around the center of the curl. Rays
// also locate the enamel inlay so it follows the lobes on both faces.
function cloud(x,y,z) {
  // A full, rounded central puff sits behind the two side rolls.
  let f=ovalField(x,y-.489,z,.554,.456,.523);
  f=union(f,ovalField(x+.281,y-.547,z+.048,.398,.414,.399),.038);
  f=union(f,ovalField(x-.331,y-.477,z-.06,.388,.414,.413),.041);
  return union(f,ovalField(x-.041,y-.72,z+.144,.386,.354,.373),.032);
}
function cloudPoint(t,a) {
  const latitude=PI*(t-.5);
  const x=cos(latitude)*cos(a),z=cos(latitude)*sin(a),y=sin(latitude);
  let lo=0,hi=.83;
  for(let j=0;j<16;j++) {
    const r=(lo+hi)/2;
    if(cloud(r*x,.478+r*y,r*z)>0) hi=r; else lo=r;
  }
  const f=ramp(.087,.493,t);
  const radius=(.325+.182*t+.30*t*t)*(1-f)+lo*f*cos(latitude);
  const drift=-.026*t+.169*ramp(.096,.599,t)-.027*sin(2*PI*t);
  // Round the free underside into the outer roll. Both the tangent
  // at the stem and the shared crown vertex must stay independent of it.
  const lower=.059*ramp(.045,.27,t)*ramp(.51,.27,t)*ramp(-.24,.87,cos(a));
  return neck.clone().addScaledVector(across,drift+radius*cos(a))
    .addScaledVector(pole,(.96+.04*f)*radius*sin(a))
    .add(vec(0,1.079*t*(1-f)+(.478+lo*y)*f-lower,0));
}

// Fit the spiral in the plane facing the viewer, then solve for the
// corresponding surface parameters. Uniform angle steps on a lobed cap
// would kink the gold line every time it crossed a ridge.
function enamelPoint(d,u,v) {
  const facing=d>0?.451*PI:-.323*PI;
  const normal=across.clone().multiplyScalar(cos(facing)).addScaledVector(pole,sin(facing));
  const acrossView=vec(normal.z,0,-normal.x);
  const center=cap(.571,facing);
  let a=facing-u/.49,t=.571+v/1.54;
  for(let j=0;j<8;j++) {
    const p=cap(t,a);
    const da=cap(t,a+.001).sub(p).multiplyScalar(1000);
    const dt=cap(t+.001,a).sub(p).multiplyScalar(1000);
    const x=p.sub(center).dot(acrossView)-u,y=p.y-v;
    if(x*x+y*y<1e-9) break;
    const ax=da.dot(acrossView),tx=dt.dot(acrossView);
    const det=ax*dt.y-tx*da.y;
    if(Math.abs(det)<.001) throw Error('Singular tail marking');
    a-=(x*dt.y-y*tx)/det;
    t-=(y*ax-x*da.y)/det;
  }
  const result=cap(t,a);
  const offset=result.clone().sub(center);
  if(Math.hypot(offset.dot(acrossView)-u,offset.y-v)>.001) throw Error('Tail marking missed the surface');
  return result.addScaledVector(normal,.004).toArray();
}
function curls(brush) {
  for(const d of [-1,1]){
    const curl=[];
    for(let i=0;i<=40;i++) {
      const t=i/40,a=t*PI*2.54+2.13,r=.006+.279*t;
      curl.push(enamelPoint(d,r*Math.cos(a),r*Math.sin(a)));
    }
    brush.line(curl,t=>.003+.026*sin(PI*t)**.71,pole.toArray(),
      t=>blend(0xe98622,0xffc153,ramp(.3,.94,t)),40,6);
  }
}
function shaft(t) {
  const origin=tailAxis(t);
  const tangent=spine.getTangent(axisTime(t));
  const width=tangent.clone().cross(pole).normalize();
  const depth=width.clone().cross(tangent).normalize();
  return (a,extra=0)=>{
    const lift=sin(7*a+3*t)+.36*sin(12*a-7*t);
    const r=(.182+.184*sin(PI*t*.726)+.012*lift*sin(PI*t))*Math.sqrt(ramp(0,.088,t))+extra;
    return origin.clone().addScaledVector(width,cos(a)*r).addScaledVector(depth,sin(a)*r*.96);
  };
}

// Blend each longitudinal rail independently. An offset tube pinches
// where the radius of curvature becomes smaller than the coat thickness.
// Shared end tangents keep the inner and outer turns smooth even there.
function bridge(a,b,da,db,t) {
  const u=1-t;
  return a.clone().lerp(b,t*t*(3-2*t))
    .addScaledVector(da,3*t*u*u).addScaledVector(db,-3*t*t*u);
}
// Tilt the incoming tangent towards the centre before the curl
// opens out. Both sides of the join share the same cross-section.
function throat(a) {
  return cloudPoint(0,a).addScaledVector(across,-.046);
}
function rise() {return across.clone().multiplyScalar(-.201).add(vec(0,1,0))}
function cap(t,a) {
  const join=.395;
  if(t>=join)return cloudPoint(t,a);
  const start=throat(a),end=cloudPoint(join,a);
  const slope=cloudPoint(join+.001,a).sub(cloudPoint(join-.001,a)).normalize();
  return bridge(start,end,rise().multiplyScalar(.168+.052*cos(a)),slope.multiplyScalar(.122),t/join);
}
function frame(t) {
  const join=15/stemRows;
  if(t<=join)return shaft(t);
  const base=shaft(join),previous=shaft(join-.001);
  const u=(t-join)/(1-join);
  return (a,extra=0)=>{
    const start=base(a),end=cap(0,a);
    const outer=.5+.5*cos(a);
    const run=start.clone().sub(previous(a)).normalize().multiplyScalar(.164+.405*outer);
    const point=bridge(start,end,run,rise().multiplyScalar(.183+.332*outer),u);
    if(extra)point.addScaledVector(point.clone().sub(tailAxis(t)).normalize(),extra);
    return point;
  };
}

// The angle folds on the two edges of the sweep. Adjacent rings share
// texture samples at the seam, even as the tail bends.
function brushUV(a,s) {
  return [.5+.499*cos(a),s];
}

export function tail(model) {
  const brush=part(model,'Cloud tail');
  let ring;
  brush.grid(rows,columns,(s,v)=>{
    const i=Math.round(s*rows),t=i/stemRows,a=v*2*PI;
    if(!v&&i<stemRows) ring=frame(t);
    const p=i<stemRows?ring(a):cap((i-stemRows)/(rows-stemRows),a);
    return [p,0xffffff,undefined,brushUV(a,s)];
  });
  const shellIndexCount=brush.indices.length;
  // Each trailing lock shares the stem's longitudinal skin coordinate.
  // Only the last few millimeters rise clear of the underlying coat.
  for(const [from,to,angle] of [
    [.091,.385,1.38],[.144,.403,3.27],[.202,.489,4.82],
    [.29,.623,5.562],[.323,.649,3.37],[.394,.724,1.47],
    [.556,.841,5.09],[.586,.775,2.21],[.561,.837,.006]
  ]) {
    brush.grid(4,6,(s,v)=>{
      const t=from+(to-from)*s;
      const a=angle+.49*s+.34*cos(2*PI*v)*sin(PI*s);
      // Keep a buried root and let the tip lift gently off the brush.
      const lift=-.061*(1-s)+.042*s*s*s+.044*sin(PI*s)*sin(2*PI*v);
      const point=frame(t);
      // Blend the nap into the parent ring. Both locks and shell use
      // the same radial normal even as the tail folds onto the floor.
      const n=point(a).sub(tailAxis(t)).normalize();
      const shade=.31*ramp(.25,.9,s)*ramp(.58,-.75,sin(2*PI*v));
      return [point(a,lift),blend(0xffffff,0x6275ad,shade),n,brushUV(a,t*stemFraction)];
    },true,true);
  }
  const curlStart=Math.max(...brush.indices)+1;
  curls(brush);
  const mesh=brush.finish();
  const {uv}=mesh.geometry.attributes;
  for(let i=curlStart;i<uv.count;i++) uv.setXY(i,.5,.997);
  mesh.userData={shellIndexCount,stemFraction,curlStart,columns,stemRows,
    shellVertexCount:Math.max(...brush.indices.slice(0,shellIndexCount))+1};
}
