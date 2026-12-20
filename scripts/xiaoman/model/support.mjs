import * as T from 'three';
import {vec} from './geometry.mjs';

const xAxis=vec(1,0,0),yAxis=vec(0,1,0);
export const orientation=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));

function aim(bone,child,direction) {
  const q=new T.Quaternion().setFromUnitVectors(child.position.clone().normalize(),direction.normalize());
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
  bone.updateWorldMatrix(false,false);
}
export function solve(leg,goal) {
  const {front,upper,lower,hock,paw,toe}=leg;
  const {p,roll,shift,arc,yaw}=goal;
  const tip=hock||paw;
  const end=p.clone();
  if(hock) {
    // As the hind paw folds under the body the hock rises independently.
    const ankle=paw.position.clone().applyAxisAngle(xAxis,goal.ankle??(-shift*.77+.24*arc)).applyAxisAngle(yAxis,yaw);
    end.sub(ankle);
  }
  const start=upper.getWorldPosition(vec()),axis=end.clone().sub(start);
  const reach=axis.length(),a=lower.position.length(),b=tip.position.length();
  if(reach>=a+b||reach<=Math.abs(a-b)) throw Error(leg.id+' unreachable '+reach+' / '+(a+b));
  axis.normalize();
  const along=(a*a-b*b+reach*reach)/(2*reach);
  const bend=vec(0,0,front?-1:1).projectOnPlane(axis).normalize();
  const radius=Math.sqrt(a*a-along*along);
  const joint=start.clone().addScaledVector(axis,along);
  if(goal.fold) {
    // Let the elbow turn gently outward as the rib cage approaches the
    // floor. Keep the paw anchor and both segment lengths unchanged.
    const side=axis.clone().cross(bend).normalize();
    if(side.x*leg.side<0) side.negate();
    let opening=goal.fold*(front?.32:.61);
    if(front) {
      const vertical=Math.hypot(bend.y,side.y);
      if(vertical>1e-6&&bend.y<0&&joint.y-radius*vertical<.235) {
        const limit=(joint.y-.235)/(radius*vertical);
        const needed=Math.acos(Math.min(1,Math.max(-1,limit)))-Math.atan2(side.y,-bend.y);
        opening=Math.max(opening,needed);
      }
    }
    bend.multiplyScalar(Math.cos(opening)).addScaledVector(side,Math.sin(opening));
  }
  joint.addScaledVector(bend,radius);
  aim(upper,lower,joint.clone().sub(start));
  aim(lower,tip,end.clone().sub(joint));
  if(hock) aim(hock,paw,p.clone().sub(end));
  const inverse=paw.parent.getWorldQuaternion(new T.Quaternion()).invert();
  paw.quaternion.copy(inverse.multiply(orientation(0,yaw,0).multiply(orientation(roll,0,0))));
  toe.rotation.x=-.072*arc;
}

