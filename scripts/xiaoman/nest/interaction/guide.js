import * as T from 'three';
import {V,group,mesh,glow,contact,sin} from '../core/studio.js';

const smooth=T.MathUtils.smoothstep;

// The camera initially travels sideways. Block that sweep in eye space
// (offsets in metres), then hand off to the bridge in world space.
const drift=new T.CatmullRomCurve3([
  V(-.67,-.56,-3.6),V(-.46,.07,-2.8),V(-.36,.27,-2.48),
  V(.53,.014,-3.23),V(.62,-.16,-3.75),V(.22,-.095,-3.21),
  V(-.31,.18,-2.65),V(.02,.016,-2.55)
],false,'catmullrom',.43);

// The last gust dies at the threshold. Stay clear of the lamp, sweep
// over the cup, then bleed horizontal speed above the open journal.
// Control points use room metres at 0.35 cue-second intervals.
const glide=new T.CatmullRomCurve3([
  V(-4.67,1.53,2.67),V(-3.68,1.48,2.57),V(-2.59,1.617,2.31),
  V(-1.64,1.608,2.36),V(-.78,1.482,2.365),V(-.31,1.25,2.196),
  V(-.062,1.13,2.137),V(.095,1.143,2.049),V(.226,1.039,1.997),
  V(.211,.976,1.985)
],false,'catmullrom',.43);

export function guide(scene,soft,m,bookmark){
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
  const local=V(),front=V(),right=V(),up=V(),landing=V(),path=V();
  const flat=new T.Quaternion();
  const shade=contact(scene,soft,0,0,0,.22,.099);
  shade.visible=false;
  return {feather,fly(camera,target,ahead,t,wind,seconds){
    // A saved reading position already has a feather. Transfer it at
    // precisely the same pose and size, never draw a second copy.
    bookmark.material.visible=t>=9.25;
    feather.visible=seconds>1.45&&t<(bookmark.visible?9.25:10.32);
    shade.visible=t>8.43&&feather.visible;
    if(!feather.visible)return;
    const sway=Math.min(1,Math.max(-1,wind));
    const indoor=smooth(t,6.1,6.65);
    const rest=smooth(t,8.45,9.25);
    const settle=smooth(t,7.84,9.23);
    const air=1-smooth(t,4.13,4.88);
    // A gust lifts the leading edge first. The quill trails it and
    // straightens as it crosses the screen track, before the final glide.
    const wake=(1-indoor)*(.56*sin(t*1.71-.44)+.44*sin(t*2.27))*sway;
    const phase=t*3.47+.35*sin(t*2.05)+air*sway*.5+.19*wake;
    const fade=smooth(seconds,1.45,1.98)*(1-smooth(t,9.74,10.32));
    const point=feather.position.copy(ahead);
    point.y+=.108*sin(phase)-.045+.027*wake;
    point.z+=.155*sin(phase*.85);
    // Glide beside the painted sightline, back inside the open stile
    // before the tail of the quill reaches the threshold.
    point.z-=.163*smooth(t,5.18,5.73)*(1-smooth(t,6.01,6.64));
    if(air){
      front.subVectors(target,camera.position).normalize();
      right.set(-front.z,0,front.x).normalize();
      up.crossVectors(right,front);
      drift.getPoint(smooth(t,1.28,4.93),local);
      // Limit lateral excursions on narrow screens without pinning the
      // feather to the viewport as the camera rolls onto the bridge.
      const span=Math.min(1,camera.aspect*1.26);
      local.x=(local.x+.085*sway+.068*sin(phase))*span;
      local.y+=.078*sin(phase*1.51)+.047*wake;
      local.z=-local.z;
      front.multiplyScalar(local.z).addScaledVector(right,local.x).addScaledVector(up,local.y);
      point.lerp(front.add(camera.position),air);
    }
    if(indoor){
      glide.getPoint(Math.min(1,(t-6.1)/3.15),path);
      bookmark.getWorldPosition(landing);
      bookmark.getWorldQuaternion(flat);
      path.lerp(landing,rest);
      // One soft recoil. The velocity is zero at the bookmark handoff.
      path.y+=.009*sin(Math.PI*smooth(t,8.92,9.23))**2;
      point.lerp(path,indoor);
      if(shade.visible){
        const height=Math.max(0,point.y-landing.y);
        shade.position.set(point.x+.32*height,landing.y-.001,point.z+.43*height);
        shade.quaternion.copy(flat);
        shade.scale.setScalar(1+height*2.9);
        shade.material.opacity=.39*fade*(1-smooth(height,.003,.155))*(1-smooth(t,9.13,9.25));
      }
    }
    feather.lookAt(camera.position);
    feather.rotateZ(.26*sin(phase)+.17*sin(t*2.1)-.34*air*sin(phase*.61));
    if(settle)feather.quaternion.slerp(flat,settle);
    vane.rotation.x=(.49*sin(phase-.5)+.13*wake)*(1-settle);
    vane.rotation.y=.34*sin(phase*.74)*(1-settle);
    // Quill at bottom right, flexible tip at upper left. The tip lags.
    for(let i=0;i<position.count;i++){
      const tip=1-uv.getX(i),edge=uv.getY(i)-.5;
      position.setZ(i,(1-rest)*(tip*tip*.042*sin(phase*1.3-tip*1.12)-edge*edge*.039));
    }
    position.needsUpdate=true;
    vane.material.opacity=fade;
    const span=.78+.22*fade;
    feather.scale.set(T.MathUtils.lerp(span,.205/.26,settle),T.MathUtils.lerp(span,.129/.164,settle),1);
    const glint=sin(phase-.5)**4;
    const key=m.sunlight?.z||0;
    vane.material.color.setRGB(1,.978+.022*key,.91+.09*key)
      .multiplyScalar(1+((.17+.23*key)*glint-.04)*(1-settle));
    halo.material.opacity=fade*(.1+.14*glint+.11*(m.weather?.y||0))*(1-indoor);
  }};
}
