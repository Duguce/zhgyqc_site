import {MathUtils} from 'three';
import {V} from '../core/studio.js';

// Follow the old orbit across the desk. Flatten its far half into the
// aisle behind the table rather than continuing through the tabletop.
// Both slopes are continuous at the join, including a full turn.
export function roomOrbit(eye,yaw){
  const c=Math.cos(yaw),r=3.55;
  eye.x+=r*Math.sin(yaw);
  eye.z-=r*(1-(c>.36?c:.12+.24*Math.exp((c-.36)/.24)));
}

export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const heading=v=>Math.atan2(-v.x,-v.z);
const slope=v=>Math.atan2(-v.y,Math.hypot(v.x,v.z));
function look(v,yaw,pitch){
  return v.set(-Math.sin(yaw),-Math.tan(pitch),-Math.cos(yaw)).normalize();
}

// Interpolate angles across a half turn: two opposite unit vectors
// would cancel at the midpoint and flip the camera in a single frame.
export function turnTo(out,a,b,t){
  const angle=heading(a);
  return look(out,angle+t*wrapAngle(heading(b)-angle),MathUtils.lerp(slope(a),slope(b),t));
}

// Keep the eye in the clear volume between the desk and the beams.
// Finish the push optically, without moving through a screen or post.
const bounds={x:[-3.6,3.6],y:[1.12,3.06],z:[2.77,6.58]};
export function approachDistance(p,ray){
  // Leave enough distance to see the petals around the ceiling boss.
  let d=1.48-.77*MathUtils.smoothstep(ray.y,.54,.96);
  for(const axis of ['x','y','z']){
    const v=ray[axis];
    if(Math.abs(v)>.0001)d=Math.min(d,(bounds[axis][v>0?1:0]-p[axis])/v);
  }
  return Math.max(d,0);
}

export function detailView(camera,reduced){
  let active=false,zoom=0,pan=0,tilt=0,az=0,alt=0,rise=0;
  const origin=V(),ray=V(),dir=V();
  return {
    get active(){return active},
    reset(){active=false;zoom=0},
    focus(point){
      active=!!point;
      if(!active)return;
      // Aim at the actual tapped detail, including off-centre cupboards
      // and high beams. Dragging pans in place until the visitor leaves.
      ray.set(point.x,point.y,.5).unproject(camera).sub(camera.position).normalize();
      rise=MathUtils.smoothstep(ray.y,.54,.96);
      pan=az=heading(ray);
      tilt=alt=MathUtils.clamp(slope(ray),-1.49,1.31);
      origin.copy(camera.position).addScaledVector(ray,approachDistance(camera.position,ray));
    },
    drag(x,y){
      pan+=x*.41;tilt=MathUtils.clamp(tilt+y*.32,-1.49,1.31);
    },
    frame(target,dt){
      if(!active&&!zoom)return;
      const k=reduced.matches?1:1-Math.exp(-dt*9);
      zoom+=((+active)-zoom)*k;
      if(Math.abs(+active-zoom)<.0001)zoom=+active;
      az+=(pan-az)*k;alt+=(tilt-alt)*k;
      const t=zoom*zoom*(3-2*zoom);
      dir.subVectors(target,camera.position);
      camera.position.lerp(origin,t);
      turnTo(target,dir,look(ray,az,alt),t).add(camera.position);
      camera.fov-=t*(25+13*Math.max(0,1.48-camera.aspect)-6*rise);
    }
  };
}
