import {headField} from './face.mjs';
import {comb} from './fur.mjs';
import {CatmullRomCurve3} from 'three';
import {part,vec,cream,white,gold,blend,sin,cos,PI,ramp,ovalField,union} from './geometry.mjs';

// Shape the two edges independently. A tube with a circular tip pinches
// on the inside of this tight turn. The rounded cross section between
// the two rails still catches the window light as the ear rotates.
function crest(fan,d,rows,samples,shade) {
  const rail=points=>new CatmullRomCurve3(points.map(([x,y,z])=>vec(d*x,y,z)));
  const inside=rail([[.474,2.918,1.164],[.508,3.28,1.064],[.665,3.508,.961],
    [.838,3.675,.876],[.864,3.881,.816],[.757,4.035,.779],[.601,4.128,.73]]);
  const outside=rail([[.474,2.918,1.164],[1.066,3.188,1.021],[1.29,3.518,.898],
    [1.289,3.805,.814],[1.146,4.043,.777],[.888,4.144,.754],[.601,4.128,.73]]);
  fan.grid(rows,10,(t,v)=>{
    const angle=samples[Math.round(v*10)]*2*PI;
    const u=.5+.5*cos(angle);
    const point=inside.getPoint(t).lerp(outside.getPoint(t),u);
    point.z+=.184*sin(angle)*sin(PI*t)*(1.27-.55*t);
    return [point,shade(t,v),undefined,[u,t]];
  },true,d<0);
}

export function ears(model) {
  const fan=part(model,'Ear fans');
  // Stagger the vanes in depth as well as in height. The innermost plume
  // rolls back towards the brow, the lower tips turn out at the silhouette.
  const feathers=[
    [[.925,3.333],[1.128,3.572],[1.186,3.802],[1.112,3.991],.18],
    [[1.012,3.24],[1.287,3.455],[1.421,3.693],[1.356,3.998],.208],
    [[1.086,3.117],[1.386,3.269],[1.493,3.477],[1.465,3.684],.177],
    [[1.021,3.005],[1.339,3.064],[1.587,3.214],[1.669,3.571],.187],
    [[.932,2.94],[1.207,2.827],[1.479,2.879],[1.657,3.15],.149]
  ];
  // Concentrate samples along the returning arc and the outer silhouette.
  const sections=[26,15,17,13,16,13];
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
      const z=.878+.054*i;
      const path=[p(.474,2.918-.012*i,1.164),p(...mid,z),p(...bow,z-.112),
        p(...hook,z-.246),p(...end,z-.383+.036*i)];
      fan.sweep(path,t=>{
        // Hold the rounded shoulder past the bend, then sweep into
        // a short point. Vary the overlap to keep the fan loose.
        const width=sin(PI*t)**.46*(1.11-.19*t)*ramp(1,.584-.018*i,t)**.393;
        return [radius*width,(.164-.006*i)*width*(1-.49*ramp(.39,.93,t))];
      },[0,0,1],shade(i),sections[i],10,v=>samples[Math.round(v*10)]);
    });
    const start=fan.count;
    // Curl the warm inner down out over the blue fan. Each return is
    // rooted below the previous vane so a flick cannot open a gap.
    fan.lock([p(.435,2.875,1.172),p(.521,3.161,1.298),p(.531,3.39,1.224),
      p(.758,3.592,1.073)],.14,.115,[0,0,1],t=>blend(0xffd8ae,white,t),13,8);
    fan.lock([p(.488,2.956,1.23),p(.663,3.17,1.319),p(.751,3.315,1.268),
      p(.977,3.399,1.139)],.127,.093,[0,0,1],t=>blend(cream,white,t),10,8);
    fan.lock([p(.582,2.962,1.228),p(.903,3.034,1.36),p(1.196,2.812,1.285),
      p(1.488,2.919,1.135)],.153,.117,[0,0,1],t=>blend(white,gold,ramp(.47,1,t)),12,8);
    fan.lock([p(.762,2.928,1.21),p(.959,2.861,1.319),p(1.12,2.727,1.228),
      p(1.378,2.803,1.146)],.12,.094,[0,0,1],t=>blend(cream,gold,ramp(.59,1,t)));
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
  let f=ovalField(x,y-.489,z,.526,.431,.497);
  f=union(f,ovalField(x+.296,y-.515,z+.048,.384,.369,.39),.053);
  f=union(f,ovalField(x-.322,y-.449,z-.06,.379,.363,.406),.055);
  return union(f,ovalField(x+.012,y-.748,z+.128,.388,.342,.377),.046);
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
  const facing=d>0?.279*PI:-.323*PI;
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
      const t=i/40,a=t*PI*2.54+2.13,r=.008+.278*t;
      curl.push(enamelPoint(d,r*Math.cos(a),r*Math.sin(a)));
    }
    brush.line(curl,t=>.003+.031*sin(PI*t)**.7,pole.toArray(),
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
