import {coatTint} from '../../../assets/xiaoman/core/coat.mjs';
import {portrait} from './portrait.js';
import * as T from 'three';
export function lighting(scene,model){
  const meshes=[];

  const clay=new T.MeshStandardMaterial({color:0xeadfce,roughness:.8,side:T.DoubleSide});
  model.traverse(m=>{
    if(!m.isMesh) return;
    if(/^(Kerchief|Wings|Paws)$/.test(m.name))m.material.roughness=.87;
    m.frustumCulled=false;
    meshes.push([m,m.material]);
    m.castShadow=m.receiveShadow=true;
  });
  const art=portrait(meshes);
  const sky=new T.HemisphereLight(0xfff9f1,0xffd6c7,1.58);
  scene.add(model,sky);
  const key=new T.DirectionalLight(0xfff2df,1.32);
  key.position.set(4,8,5);
  key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:.1,far:20});
  key.shadow.normalBias=.016;
  key.shadow.bias=-.00035;
  const rim=new T.DirectionalLight(0xffebc9,1.14);
  rim.position.set(-4,5,-4);
  const fill=new T.DirectionalLight(0xc4dcff,.49);
  fill.position.set(-6,2,4);
  scene.add(key,rim,fill);
  const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({opacity:.073,color:0x352039}));
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow=true;
  scene.add(floor);
  const ambient=new T.Group();
  scene.add(ambient);
  function shadow(x,z,w,h,alpha) {
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:'varying vec2 p; void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 p; uniform float a; void main(){gl_FragColor=vec4(0.15,0.08,0.1,a*pow(max(0.,1.-dot(p,p)),3.));}',
      uniforms:{a:{value:alpha}}});
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),material);
    plane.rotation.x=-Math.PI/2;
    plane.position.set(x,.002,z);
    ambient.add(plane);
    return plane;
  }
  const day=new T.Color(0xfff2df),moon=new T.Color(0xbbd4ff),brass=new T.Color(0xffd49e);
  const rear=new T.Color(0xffebc9),ice=new T.Color(0x88baff),ink=new T.Color(0x8999c4);
  const blue=new T.Color(0x55e3ff),cool=new T.Color(0xc4dcff),warm=new T.Color(0xffd6c7);
  const clear=new T.Color(0xfff9f1),snow=new T.Color(0xe8f5ff);
  const target=new T.Vector4();
  const dawn=new T.Color(0xffc593), dusk=new T.Color(0xffaa79);
  const midtone=new T.Color();
  let sun=0,thermal=0,snowBounce=0;
  const frost=new T.Color(0xe0efff),peach=new T.Color(0xffdfbc);
  scene.add(key.target);
  function illuminate(e,actor,dt) {
    const t=1-Math.exp(-4.7*dt);
    const {roomLight,breeze}=art;
    roomLight.lerp(target.set(+e.lamp,+e.holo,+e.night,e.sky==='Rain'?1:e.snow?.64:(e.cloud||0)),t);
    const {x:lamp,y:holo,z:night,w:cloud}=roomLight;
    const {loc,gait,head}=actor;
    const lag=actor.eye.x-head.x;
    breeze.x=actor.time;
    breeze.y+=(.54*lag+(gait?.load||0)*.43*Math.sin((gait?.u||0)*6.283)-breeze.y)*t;
    key.target.position.set(loc.x,0,loc.z);
    sun+=((e.light||0)-sun)*t;
    thermal+=(T.MathUtils.clamp(((e.outside??e.temp??19)-19)/19,-1,1)-thermal)*t;
    snowBounce+=((e.snow?1:0)-snowBounce)*t;
    // Match the gradient used by the vector pose, easing between
    // weather changes just like its stop-color transition.
    const tint=coatTint({night:e.night,snow:e.snow,rain:e.sky==='Rain',fog:e.cloud>.9},
      (e.light||0)*(e.cloud?.48:1));
    art.coat.lerp(midtone.set(tint),t);
    const grazing=Math.abs(sun)**3*(1-night)*(1-cloud)*(1-lamp);
    const amber=sun<0?dawn:dusk;
    key.position.set(loc.x+4-9*lamp+sun*4*(1-lamp),8-3*lamp-3*grazing,loc.z+5);
    rim.position.set(-4+sun*6,5-2*grazing,-4);
    key.color.copy(day).lerp(amber,.54*grazing).lerp(moon,night).lerp(brass,.86*lamp);
    // Share the actual key direction with the painted materials, including
    // during lamp transitions and while orbiting in the model study.
    art.keyAxis.subVectors(key.position,key.target.position).normalize();
    key.color.lerp(thermal<0?frost:peach,.34*Math.abs(thermal)*(1-night)*(1-lamp));
    key.intensity=(1.32-.58*night+.59*lamp)*(1-.32*cloud);
    sky.intensity=1.58-.44*night+.22*cloud;
    sky.color.copy(clear).lerp(ice,.58*night).lerp(snow,.38*cloud);
    sky.groundColor.copy(warm).lerp(ink,night*(1-.29*lamp)).lerp(snow,.67*cloud*snowBounce);
    rim.color.copy(rear).lerp(amber,grazing).lerp(ice,night);
    rim.intensity=1.14+.25*grazing+.14*night-.31*cloud;
    fill.color.copy(cool).lerp(blue,holo);
    fill.position.set(-6+11*holo,2,4);
    fill.intensity=.49-.19*night+.81*holo;
    floor.material.color.setHex(0x44243a).lerp(ink,.48*night+.18*cloud);
    floor.material.opacity=.089-.035*cloud+.024*lamp;
  }
  return {meshes,clay,key,fill,rim,floor,ambient,shadow,illuminate,art};
}
