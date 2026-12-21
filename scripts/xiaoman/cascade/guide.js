import * as T from 'three';
import {V,group,mesh,glow,sin} from './studio.js';

const smooth=T.MathUtils.smoothstep;

// The camera initially travels sideways. Block that sweep in eye space
// (offsets in metres), then hand off to the bridge in world space.
const drift=new T.CatmullRomCurve3([
  V(-.67,-.56,-3.6),V(-.46,.07,-2.8),V(-.36,.27,-2.48),
  V(.48,-.17,-3.23),V(.22,-.45,-3.75),V(-.24,-.16,-3.21),
  V(-.31,.18,-2.65),V(.02,.016,-2.55)
],false,'catmullrom',.43);

export function guide(scene,soft,m){
  const feather=group(scene);
  feather.name='ArrivalFeather';
  const geometry=new T.PlaneGeometry(.26,.164,12,5);
  const vane=mesh(feather,geometry,new T.MeshBasicMaterial({
    map:m.feather,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
  }));
  const halo=glow(feather,soft,0,0,0,.46);
  // Blend the light behind the vane even when it banks away from the eye.
  vane.renderOrder=1;
  const {position,uv}=geometry.attributes;
  const local=V(),front=V(),right=V(),up=V();
  return {feather,fly(camera,target,ahead,t,wind,seconds){
    feather.visible=seconds>1.45&&t<7.13;
    if(!feather.visible)return;
    const sway=Math.min(1,Math.max(-1,wind));
    const indoor=smooth(t,6.1,7.13);
    const air=1-smooth(t,4.13,4.88);
    const phase=t*3.47+.35*sin(t*2.05)+air*sway*.5;
    const fade=smooth(seconds,1.45,1.98)*(1-smooth(t,6.51,7.13));
    const point=feather.position.copy(ahead);
    point.y+=.108*sin(phase)-.045+.39*indoor;
    point.z+=.155*sin(phase*.85)-indoor*1.42;
    if(air){
      front.subVectors(target,camera.position).normalize();
      right.set(-front.z,0,front.x).normalize();
      up.crossVectors(right,front);
      drift.getPoint(smooth(t,1.28,4.93),local);
      // Limit lateral excursions on narrow screens without pinning the
      // feather to the viewport as the camera rolls onto the bridge.
      const span=Math.min(1,camera.aspect*1.26);
      local.x=(local.x+.085*sway+.068*sin(phase))*span;
      local.y+=.078*sin(phase*1.51);
      local.z=-local.z;
      front.multiplyScalar(local.z).addScaledVector(right,local.x).addScaledVector(up,local.y);
      point.lerp(front.add(camera.position),air);
    }
    feather.lookAt(camera.position);
    feather.rotateZ(.26*sin(phase)+.17*sin(t*2.1)-.34*air*sin(phase*.61));
    vane.rotation.x=.49*sin(phase-.5);
    vane.rotation.y=.34*sin(phase*.74);
    // Quill at bottom right, flexible tip at upper left. The tip lags.
    for(let i=0;i<position.count;i++){
      const tip=1-uv.getX(i),edge=uv.getY(i)-.5;
      position.setZ(i,tip*tip*.042*sin(phase*1.3-tip*1.12)-edge*edge*.039);
    }
    position.needsUpdate=true;
    vane.material.opacity=fade;
    feather.scale.setScalar(.78+.22*fade);
    const glint=sin(phase-.5)**4;
    vane.material.color.setScalar(.96+.35*glint);
    halo.material.opacity=fade*(.1+.14*glint+.11*(m.weather?.y||0))*(1-indoor);
  }};
}
