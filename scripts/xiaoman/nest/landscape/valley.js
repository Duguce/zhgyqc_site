import * as T from 'three';
import {foundation} from './bedrock.js';
import {bank} from './bank.js';
import {waterfall,turbulence} from './waterfall.js';
import {clouds} from './scattering.js';
import {mesh,random} from '../core/studio.js';

// All billboards have the same scattering colour and no depth writes.
// Their alpha blends commute, so the cloud deck can use one draw and
// fixed offsets instead of sorting and uploading 39 transforms each frame.
function mist(scene,soft,clock,landscape){
  const rand=random(93),centres=[],count=39;
  for(let i=0;i<count;i++){
    const spray=i<8;
    centres.push(spray?.6+rand()*5.5:rand()*94-47,spray?-9.3-rand()*3:-13-rand()*9,spray?-25:rand()*63-54,i);
  }
  const plane=new T.PlaneGeometry(),geo=new T.InstancedBufferGeometry();
  geo.setIndex(plane.index);
  for(const [key,a] of Object.entries(plane.attributes))geo.setAttribute(key,a);
  geo.setAttribute('centre',new T.InstancedBufferAttribute(new Float32Array(centres),4));
  geo.instanceCount=count;
  const mat=new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,fog:false,opacity:.42});
  mat.color=scene.fog.color;
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,landscape);
    shader.fragmentShader=clouds+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float drift=layer(place.xz*.17+place.y*.28-vec2(advection,mistTime*.019));
      diffuseColor.a*=clamp(.68+drift,.15,1.);
      diffuseColor.rgb*=1.+.22*drift;`);
    shader.vertexShader='attribute vec4 centre; uniform float mistTime; varying vec3 place;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      float i=centre.w;
      bool spray=i<8.;
      place=centre.xyz;
      place.x+=sin(mistTime*(spray?.24:.049+.003*mod(i,9.))+i)*(spray?1.3:3.);
      place.y+=(spray?1.6:.49+.25*mod(i,4.))*sin(mistTime*(spray?.42:.11)+i*2.5);
      vec4 mvPosition=modelViewMatrix*vec4(place,1.);
      vec2 offset=position.xy*(spray?vec2(8.,5.):vec2(40.+9.*sin(i),16.+5.*cos(i)));
      mvPosition.xy+=offset;
      place+=vec3(offset,0.)*mat3(viewMatrix);
      gl_Position=projectionMatrix*mvPosition;`);
  };
  const bank=mesh(scene,geo,mat);
  bank.renderOrder=-2.5;
  bank.frustumCulled=false;
  bank.receiveShadow=false;
  return (t,opacity,k)=>{
    clock.value=t;
    mat.opacity+=(opacity-mat.opacity)*k;
  };
}

export function valley(scene,m,maps,soft,weights){
  const grain=turbulence(),clock={value:0};
  const humidity={value:0};
  const advection={value:0},stars={value:0};
  const landscape={growth:{value:m.phenology},humidity,advection,grain:{value:grain},mistTime:clock,seasons:{value:weights},conditions:{value:m.weather}};
  const cloudCover={value:0},valleyFog={value:0};
  maps.sky.wrapS=T.MirroredRepeatWrapping;
  maps.sky.repeat.set(2,1);maps.sky.offset.x=.32;
  const horizon=new T.MeshBasicMaterial({map:maps.sky,side:T.BackSide,fog:false});
  // Preserve the ridges below the horizon and the warm clouds at dusk.
  // In daylight use the same cloud detail against clear blue sky.
  const daylight={value:0};
  horizon.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,landscape);
    shader.vertexShader='varying vec3 place;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      place=(modelMatrix*vec4(position,1.)).xyz;`);
    shader.uniforms.stars=stars;
    shader.uniforms.cloudCover=cloudCover;
    shader.uniforms.valleyFog=valleyFog;
    shader.uniforms.daylight=daylight;
    shader.uniforms.lowSky={value:scene.fog.color};
    shader.fragmentShader=clouds+'uniform vec4 conditions;uniform float stars,daylight,cloudCover,valleyFog;uniform vec3 lowSky;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      vec3 sky=sampledDiffuseColor.rgb;
      float cloud=smoothstep(-.28,.92,sky.r-sky.b);
      vec3 clear=mix(vec3(.09,.32,.63),vec3(.98,.98,1.),cloud);
      clear*=.62+.84*sky.g;
      float horizon=smoothstep(.46,.61,vMapUv.y);
      float warm=smoothstep(-.02,.29,sky.r-sky.b)*smoothstep(.39,.49,vMapUv.y);
      float crest=smoothstep(.33,.449,vMapUv.y)*(1.-smoothstep(.447,.48,vMapUv.y));
      sky=mix(sky,vec3(.71,.81,.94),conditions.w*crest*smoothstep(.13,.63,sky.g));
      vec3 ridge=mix(sky,clear,daylight*max(horizon,warm))*diffuse;
      float gilded=crest*smoothstep(.18,.69,sky.g)*(1.-daylight)*(1.-cloudCover);
      ridge*=1.+vec3(.32,.125,.018)*gilded*diffuse.r;
      float luminance=dot(ridge,vec3(.24,.68,.08));
      ridge=mix(ridge,luminance*vec3(.91,.98,1.09),cloudCover*.84*smoothstep(.32,.57,vMapUv.y));
      // End in valley mist instead of stretching the last row of texels
      // down the dome. Grazing anisotropic samples sparkle on WebKit.
      ridge=mix(ridge,lowSky,valleyFog*(.73-.56*smoothstep(.44,.71,vMapUv.y)));
      if(stars>.001&&vMapUv.y>.595){
        vec3 dir=normalize(place-cameraPosition);
        // Map the celestial sphere in angular coordinates so stars
        // don't stretch into horizontal lines as the camera turns east.
        vec2 field=vec2(atan(dir.x,-dir.z),asin(clamp(dir.y,-1.,1.)))*63.;
        float footprint=clamp(fwidth(dir.y)*63.,.02,.26);
        float seed=textureLod(grain,(floor(field)+.5)/256.,0.).r;
        float dotSize=length(fract(field)-.18-.62*fract(seed*vec2(73.,97.)));
        float lustre=smoothstep(.94,.999,seed)*(1.-smoothstep(.006,.065+.57*footprint,dotSize))
          *min(1.,.086/footprint);
        float d=length(dir-normalize(vec3(.37,.241,-1.)));
        float lunar=1.-smoothstep(.023,.026,d)+.33*exp(-24.*d);
        ridge+=stars*smoothstep(.595,.694,vMapUv.y)*vec3(.85,.91,1.)*(.46*lustre+lunar);
      }
      vec3 mist=lowSky;
      if(vMapUv.y<.32)mist*=1.+.56*stratus(place);
      diffuseColor.rgb=mix(mist,ridge,smoothstep(.08,.32,vMapUv.y));`);
  };
  const dome=new T.SphereGeometry(174,112,64);
  const uv=dome.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,T.MathUtils.clamp((uv.getY(i)-.5)*2.66+.562,.005,.995));
  mesh(scene,dome,horizon).rotation.y=-Math.PI/2;
  scene.background=new T.Color(0xacc6de);
  scene.fog=new T.FogExp2(0xbacada,.020);
  const anchor=foundation(scene,m,landscape);
  const terrain=bank(scene,maps,landscape,anchor);
  const fall=waterfall(scene,maps.gorge,landscape);
  const fog=mist(scene,soft,clock,landscape);
  const white=new T.Color(),night=new T.Color(0x40547d),rain=new T.Color(0x9eacbb);
  const beige=new T.Color(0xe3d7c2),blue=new T.Color(0xb6cadc),dark=new T.Color(0x243756);
  const color=new T.Color();
  return (dt,t,e)=>{
    const alpha=1-Math.exp(-dt*2);
    daylight.value+=((e.night?0:1-Math.abs(e.light))-daylight.value)*alpha;
    cloudCover.value+=(T.MathUtils.smoothstep(e.cloud,.18,.89)-cloudCover.value)*alpha;
    if(!e.paused)advection.value+=(e.gust??e.wind)*.043*Math.min(dt,.08);
    stars.value+=((+e.night*(1-cloudCover.value)*(1-valleyFog.value))-stars.value)*alpha;
    horizon.color.lerp(color.copy(white).lerp(rain,e.cloud).lerp(night,+e.night),alpha);
    terrain(horizon.color,t,e,alpha);
    scene.fog.color.lerp(color.copy(blue).lerp(beige,Math.abs(e.light)*.7).lerp(dark,+e.night),alpha);
    valleyFog.value+=((e.sky==='Fog'?1:0)-valleyFog.value)*alpha;
    const veil=e.veil||0;
    scene.fog.density+=(.007+.014*veil+e.cloud*.011+(e.sky==='Fog'?.017:e.drizzle*.061)-scene.fog.density)*alpha;
    humidity.value=T.MathUtils.smoothstep(scene.fog.density,.010,.035);
    scene.background.copy(scene.fog.color);
    fog(t,.16*veil+(e.sky==='Fog'?.55:.37+.12*e.cloud+.096*weights.y),alpha);
    fall(dt,e);
  };
}
