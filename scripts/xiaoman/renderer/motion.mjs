import {vec,ramp,PI,sin,cos} from '../model/geometry.mjs';
import {solve} from '../model/support.mjs';

const X=vec(1,0,0),Y=vec(0,1,0);
export const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
export const wrap=a=>Math.atan2(sin(a),cos(a));
export const follow=(x,y,k,dt)=>x+(y-x)*-Math.expm1(-k*dt);
const ease=t=>t*t*t*(10+t*(-15+6*t));
const integral=t=>t*t*t*(1-.5*t);
const edge=.78;
function distance(u,n) {
  u=clamp(u,0,n);
  if(u<edge) return edge*integral(u/edge);
  if(u>n-edge) return n-edge-edge*integral((n-u)/edge);
  return u-edge/2;
}

// A path is parameterised by unwrapped stride phase. Varying the clock
// never changes the coordinates of a supporting foot, even mid-turn.
export function journey(origin,length,angle,tempo=1,guide) {
  const {x,z,yaw}=origin;
  const n=Math.max(2,Math.ceil(Math.abs(length)/1.17+Math.abs(angle)/.54)+edge);
  let end=n,brake=null,u=-.29,rate=1,accel=0,diagonal=0;
  const tracks=new Map();
  function path(t) {
    let d=distance(t,n);
    if(brake&&t>=brake.at) {
      const r=clamp((t-brake.at)/edge,0,1);
      d=brake.d+brake.v*edge*(r-integral(r));
    }
    const s=d/(n-edge),a=yaw+angle*s;
    // A guided turn and all four paw anchors must sample one curve.
    if(guide)return guide(s,a);
    const radius=angle?length/angle:0;
    return {x:x+(angle?radius*(cos(yaw)-cos(a)):length*s*sin(yaw)),
      z:z+(angle?radius*(sin(a)-sin(yaw)):length*s*cos(yaw)),yaw:a};
  }
  function anchor(leg,t) {
    const a=path(t);
    return {p:leg.paw.rest.clone().applyAxisAngle(Y,a.yaw).add(vec(a.x,0,a.z)),yaw:a.yaw};
  }
  function step(leg) {
    let f=tracks.get(leg);
    if(!f) {
      const first=(leg.side<0?.5:0)+(leg.front?.25:0);
      f={next:first-.18,from:anchor(leg,0)};
      tracks.set(leg,f);
    }
    if(f.to&&u>=f.finish) {
      f.from=f.to;
      f.to=null;
    }
    if(!f.to&&u>=f.next&&f.next<end) {
      f.start=f.next;
      f.finish=f.start+.36+.095*diagonal;
      // Re-time only a future lift. Diagonals converge over several steps.
      const lag=leg.front?.24*diagonal:0;
      f.next=Math.round(f.start+.18-(leg.side<0?.5:0)-(leg.front?.25:0))+1+
        (leg.side<0?.5:0)+(leg.front?.25:0)-.18+lag;
      f.to=anchor(leg,f.next>=end?end:(f.finish+f.next)/2);
      f.force=clamp(Math.sqrt(f.from.p.distanceTo(f.to.p)/1.15),0,1.14);
    }
    const a=path(u),t=f.to?clamp((u-f.start)/(f.finish-f.start),0,1):0;
    const b=f.to||f.from,q=ease(t),arc=16*t*t*(1-t)*(1-t)*(f.force||0);
    const p=f.from.p.clone().lerp(b.p,q).sub(vec(a.x,0,a.z)).applyAxisAngle(Y,-a.yaw);
    p.x+=leg.side*.034*arc;
    p.y+=arc*(leg.front?.184:.151)*(1.18-.34*t)*(1+.24*diagonal);
    return {p,yaw:f.from.yaw+(b.yaw-f.from.yaw)*q-a.yaw,shift:p.z-leg.paw.rest.z,
      arc,roll:arc*(.63-1.04*t)};
  }
  function stop() {
    if(brake||u>=n-edge) return;
    const at=Math.max(0,u);
    brake={at,d:distance(at,n),v:ramp(0,edge,at)};
    end=at+edge+.54;
    // Finish airborne paws on their original arc; let each foot take
    // one last short gathering step before releasing the stance.
  }
  function advance(dt,speed=tempo) {
    const old=rate;
    rate=follow(rate,clamp(speed,.5,length?1.96:1.38),4.2,dt);
    accel=follow(accel,(rate-old)/Math.max(.001,dt),6,dt);
    diagonal=follow(diagonal,length?ramp(1.12,1.79,rate):0,3.7,dt);
    u+=dt*rate;
    const load=ramp(-.29,.21,u)*ramp(end+.4,end-.24,u);
    const lead=ramp(-.29,-.04,u)*ramp(end+.17,end-.7,u);
    return {...path(u),u,rate,diagonal,load,accel,lead,steer:clamp(angle/.96,-1,1),
      push:ramp(-.29,-.02,u)*ramp(.6,0,u),braking:ramp(end-(brake?1.41:.92),end-(brake?.77:.26),u)*ramp(end+.31,end,u),
      done:u>=end+.51};
  }
  return {step,advance,stop,path};
}

// Keep knee bend finite under extreme reaches, including airborne poses.
export function reachGoal(leg,g) {
  const {upper,lower,hock,paw}=leg;
  const offset=hock?paw.position.clone().applyAxisAngle(X,g.ankle??(-g.shift*.77+.24*g.arc))
    .applyAxisAngle(Y,g.yaw):vec();
  const line=g.p.clone().sub(offset).sub(upper.getWorldPosition(vec()));
  const a=lower.position.length(),b=(hock||paw).position.length(),d=line.length();
  const safe=clamp(d,Math.abs(a-b)+.001,a+b-.001);
  if(d!==safe) g.p.addScaledVector(line,(safe-d)/d);
  solve(leg,g);
  return Math.abs(d-safe);
}

export function stride(rig,path,frame) {
  const {u,load,diagonal,steer,lead,push,braking,accel}=frame;
  const phase=u*2*PI;
  const sway=sin(phase-.15)*load,beat=cos(2*phase+.43)*load;
  const compress=.051*load+(.022+.017*diagonal)*beat+.032*push+.034*braking;
  const lean=.041*push-.032*braking+.011*clamp(accel,-1,1)*load;
  rig.hips.position.add(vec((.041-.023*diagonal)*sway-.028*push,-compress,lean));
  rig.hips.rotateY(-.052*sway-.044*steer*load);
  rig.hips.rotateZ(.026*sway);
  rig.chest.position.x+=.044*(cos(phase)*load-sway)*(1-diagonal*.62);
  rig.chest.rotateY(.092*sway+.092*steer*load);
  rig.chest.rotateX(.034*beat+lean);
  // Counter-rotate the spine over the stance diagonal, then release on braking.
  rig.chest.rotateZ(-.019*sway+.013*steer*load);
  rig.hips.rotateX(-.025*push+.032*braking);
  rig.neck.rotateX(.017*push-.035*braking);
  rig.neck.rotateY(.10*lead*steer-.036*sway);
  rig.head.rotateY(.26*lead*steer-.034*sway);
  rig.head.rotateX(-.025*beat-lean);
  rig.neck.position.y+=.016*beat;
  rig.tail.forEach((bone,i)=>{
    const lag=phase-i*.39;
    bone.rotateY((.043*cos(lag)-.036*steer)*load);
    bone.rotateX(.018*sin(lag+.5)*load);
    bone.rotateZ(.015*sin(lag)*load);
  });
  rig.model.updateMatrixWorld(true);
  return rig.legs.map(leg=>{
    const goal=path.step(leg);
    const error=reachGoal(leg,goal);
    return {arc:goal.arc,error};
  });
}
