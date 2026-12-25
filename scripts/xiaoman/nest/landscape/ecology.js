import * as T from 'three';
import {random,sin,cos} from '../core/studio.js';
import {panPitch} from '../materials/patina.js';

// In metres, outside the path swept by the bridge and the feather.
// A folded leaf and a tapering droplet both use four triangular facets.
const stands=[[-6.64,.81,.03],[-8.93,3.36,6.48],[-10.62,2.64,6.12],
  [-12.27,2.95,5.99],[-17.84,3,.98],[-16.48,6.1,8.89],[10.62,5.72,-19.16],
  [-9.17,3.26,-17.5],[-1.48,3.43,-2.7],[1.62,3.79,-2.4]];
export function ecology(scene){
  const rand=random(357);
  const leaves=stands.flatMap(([x,y,z],i)=>Array.from({length:3},(_,j)=>({
    x:x+rand()-.5,y:y+rand()*.6,z:z+rand()-.5,phase:rand(),rate:.138+.09*rand(),
    needle:j===0&&i<8, tint:rand(), window:i>=8, sight:new T.Vector3()
  })));
  const tips=[];
  for(const side of [-1,1])for(let i=-24;i<=24;i++){
    if(rand()<.49)continue;
    const x=i*panPitch;
    tips.push({x,y:4.11+.33*(x/5.25)**8-.059,z:3.75+side*4.715,
      length:.037+.21*rand()**2,phase:rand(),rate:.31+.53*rand()});
  }
  const capacity=leaves.length+tips.length*2+4;
  const geo=new T.BufferGeometry(),indices=[];
  const pos=new T.BufferAttribute(new Float32Array(15*capacity),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(20*capacity),4).setUsage(T.DynamicDrawUsage);
  for(let n=0;n<capacity*5;n+=5)indices.push(n,n+1,n+4,n+1,n+2,n+4,n+2,n+3,n+4,n+3,n,n+4);
  geo.setAttribute('position',pos);geo.setAttribute('color',rgba);geo.setIndex(indices);
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false});
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Windfall and eave water';mesh.frustumCulled=false;scene.add(mesh);
  let n=0,time=0,flow=0,lag=0,ice=0;
  function tint(r,g,b,a){
    for(let j=0;j<5;j++){
      const f=j===4?1.35:j===2?.63:.91;
      rgba.setXYZW(n+j,r*f,g*f,b*f,a);
    }
    n+=5;
  }
  function drop(x,y,z,w,h,a){
    pos.setXYZ(n,x-w,y,z);pos.setXYZ(n+1,x,y,z-w);
    pos.setXYZ(n+2,x+w,y,z);pos.setXYZ(n+3,x,y,z+w);
    pos.setXYZ(n+4,x+.16*w,y-h,z);
    tint(.53,.74,.95,a);
  }
  return (dt,e,weather,eye)=>{
    const step=e.paused?0:Math.min(dt,.08);
    time+=step;
    flow+=(e.wind-flow)*(1-Math.exp(-dt*1.4));
    const gust=T.MathUtils.clamp(flow*(.91+.13*sin(time*1.23))+.113*sin(.68*time)+.056*sin(1.23*time),-1,1);
    if(!e.paused||e.gust===undefined){
      e.gust=gust;
      lag+=(gust-lag)*(1-Math.exp(-dt*1.12));
    }
    const frost=e.weights.x*e.cold*Math.max(weather.w,.42*T.MathUtils.smoothstep(-e.temp,1,9));
    ice+=(frost-ice)*(1-Math.exp(-dt*.88));
    mat.color.setScalar(.12+.88*weather.x);
    e.leaf=null;n=0;
    const bloom=(e.weights.y||0)*(.27+.71*(e.growth?.[0]||0))*(1-weather.w);
    const russet=e.weights.w*(e.growth?.[2]||0);
    for(const l of leaves){
      const u=(l.phase+time*l.rate)%1,angle=u*12+l.tint*9;
      const petals=!l.needle&&l.tint<(l.window?.55:.36)?bloom:0;
      let a=Math.min(1,u*7,(1-u)*6)*(l.needle?.66:e.weights.w+petals);
      if(a<.016)continue;
      const x=l.x+.21*sin(angle)+u*lag*(1.18+.51*petals),y=l.y-u*3.3+.06*cos(angle*1.56),z=l.z+.28*cos(angle*.72);
      // Outside the moon gate the camera passes through the leaf field.
      // Fade near fragments before a single facet can fill the viewport.
      if(eye)a*=T.MathUtils.smoothstep((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2,1.44,10.24);
      if(a<.016)continue;
      const w=l.needle?.002:.016,dx=w*cos(angle),dz=w*sin(angle),dy=w*.48*sin(1.8*angle);
      const span=.027-.013*petals,tilt=.016-.012*petals;
      pos.setXYZ(n,x-dx,y-dy,z-dz);pos.setXYZ(n+1,x+span*sin(angle),y+tilt,z-span*cos(angle));
      pos.setXYZ(n+2,x+dx,y+dy,z+dz);pos.setXYZ(n+3,x-span*sin(angle),y-tilt,z+span*cos(angle));
      pos.setXYZ(n+4,x,y+w*.37,z);
      tint(l.needle?.27:.76+.18*petals,.074+(.31-.19*russet)*l.tint+.41*petals,.018+.61*petals,a);
      if(l.window&&a>.6&&Math.abs(x)<1.56&&y>1.25&&y<2.6&&!e.leaf){
        l.sight.set(x,y,z);e.leaf=l.sight;
      }
    }
    // A quiet pair of swifts crosses the gorge on clear days. Use the
    // existing folded leaf batch, two tapered wings per silhouette.
    const flight=(time+113)%149;
    e.bird=null;
    if(flight<8&&!e.night&&!e.paused&&e.sky==='Clear'){
      for(let i=0;i<2;i++){
        const x=flight*3.6-14-1.2*i,y=5.7+.47*sin(flight*1.13)+i*.45,z=-21+i;
        if(i===0&&Math.abs(x)<10)e.bird=x/10;
        const beat=.058+.112*sin(27*time+3*i)*Math.max(0,sin(2.7*flight+i));
        for(const side of [-1,1]){
          pos.setXYZ(n,x-.068,y,z);pos.setXYZ(n+1,x+.056,y+.036,z+.126*side);
          pos.setXYZ(n+2,x-.055,y+beat,z+.31*side);
          pos.setXYZ(n+3,x+.113,y,z);pos.setXYZ(n+4,x+.028,y+.013,z+.054*side);
          tint(.074,.09,.12,.79*Math.min(1,flight,8-flight));
        }
      }
    }
    for(const p of tips){
      const tip=ice>.01?p.length*Math.sqrt(ice):0;
      if(tip)drop(p.x,p.y,p.z,.011+.065*p.length,tip,Math.min(.81,ice*2));
      if(weather.z<.025)continue;
      // The pan sets the interval between drops, never their acceleration.
      // Grow the next bead on the lip (or on the thawing tip) before release.
      const u=(time*p.rate+p.phase)%1,t=u/p.rate;
      if(t<1)drop(p.x+.16*lag*t*t,p.y-tip-4.905*t*t,p.z,.008,.021+.086*t,
        weather.z*.54*Math.min(1,(1-t)*9));
      else{
        const bead=T.MathUtils.smoothstep(u,p.rate,1);
        drop(p.x,p.y-tip,p.z,.008*bead,.021*bead,weather.z*.54*bead);
      }
    }
    mesh.visible=n>0;geo.setDrawRange(0,n/5*12);
    if(n)pos.needsUpdate=rgba.needsUpdate=true;
  };
}
