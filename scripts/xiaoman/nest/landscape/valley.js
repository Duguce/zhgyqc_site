import {skyDome} from './sky.js';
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
    const side=i%2?1:-1;
    if(i<8)centres.push(3.44+side*(.29+rand()*.74),-6.42,-28.7+rand()*.31,i);
    else if(i<16)centres.push(side*(7+rand()*9),-4.9+rand()*1.9,-26+rand()*18,i);
    else centres.push(rand()*94-47,-13-rand()*9,rand()*63-54,i);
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
    shader.fragmentShader=clouds+'varying vec2 sheet;uniform vec3 slopeSun;'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float drift=layer(place.xz*.17+place.y*.28-vec2(advection,mistTime*(.019+.086*sheet.y)));
      float curl=texture2D(grain,place.xy*.043+place.z*.012+drift*.058-vec2(advection*.04,mistTime*(.001+.017*sheet.y))).g;
      float edge=smoothstep(.18,.74,curl+drift*.43);
      // A more broken upper edge leaves the crowns emerging from the
      // gorge visible. Keep the spray at the falls down in the basin.
      float lift=smoothstep(-12.,-5.,place.y);
      diffuseColor.a*=sheet.x*(.18+.76*edge)*(1.-lift*(1.-edge));
      diffuseColor.rgb*=mix(vec3(.72,.83,.96),vec3(1.13,1.09,1.04),edge);
      // The high wisps catch warm light as the valley floor falls into shade.
      float rim=smoothstep(.24,.66,curl)*(1.-edge*.52)*slopeSun.z;
      diffuseColor.rgb+=rim*mix(vec3(.25,.135,.054),vec3(.089),slopeSun.y);`);
    shader.vertexShader='attribute vec4 centre; uniform float mistTime,gust,runoff,frost,humidity; varying vec3 place; varying vec2 sheet;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      float i=centre.w;
      place=centre.xyz;
      vec2 size;
      sheet=vec2(1.,0.);
      if(i<8.){
        // Rise from the impact, spread and disappear before respawning.
        float age=fract(mistTime*.21+i*.381966);
        float energy=(.57+.53*runoff)*(1.-.63*frost);
        sheet=vec2(energy*4.*age*(1.-age),1.);
        place.x+=age*(2.1*gust+sin(i*4.1));
        place.y+=energy*age*(3.1-1.15*age);
        place.z+=1.38*age;
        size=vec2(3.1,2.3)*(.62+age);
      }else if(i<16.){
        sheet=vec2(.58+.49*humidity,.35);
        place.x+=1.1*sin(i+mistTime*.033)+gust*.53;
        place.y+=.31*cos(i+mistTime*.081);
        size=vec2(13.,2.85+humidity);
      }else{
        place.x+=3.*sin(mistTime*(.049+.003*mod(i,9.))+i);
        place.y+=(.49+.25*mod(i,4.))*sin(mistTime*.11+i*2.5);
        size=vec2(40.+9.*sin(i),16.+5.*cos(i));
      }
      vec4 mvPosition=modelViewMatrix*vec4(place,1.);
      vec2 offset=position.xy*size;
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
  scene.fog=new T.FogExp2(0xbacada,.020);
  const grain=turbulence(),clock={value:0};
  const humidity={value:0};
  const advection={value:0};
  const landscape={basinLight:{value:scene.fog.color},slopeSun:{value:m.sunlight},growth:{value:m.phenology},humidity,advection,grain:{value:grain},mistTime:clock,seasons:{value:weights},conditions:{value:m.weather},
    gust:{value:0},runoff:{value:0},frost:{value:0}};
  const horizon=skyDome(scene,maps.sky,landscape,m.sunlight);
  scene.background=new T.Color(0xacc6de);
  const anchor=foundation(scene,m,landscape);
  const terrain=bank(scene,maps,landscape,anchor);
  const fall=waterfall(scene,maps.gorge,landscape);
  const fog=mist(scene,soft,clock,landscape);
  const white=new T.Color(),night=new T.Color(0x40547d),rain=new T.Color(0x9eacbb);
  const beige=new T.Color(0xe3d7c2),blue=new T.Color(0xb6cadc),dark=new T.Color(0x243756);
  const color=new T.Color();
  return (dt,t,e)=>{
    const alpha=1-Math.exp(-dt*2);
    const moon=horizon.update(dt,e,alpha);
    if(!e.paused)advection.value+=(e.gust??e.wind)*.043*Math.min(dt,.08);
    horizon.color.lerp(color.copy(white).lerp(rain,e.cloud).lerp(night,+e.night),alpha);
    color.copy(horizon.color).multiplyScalar(1-.14*e.cloudShadow*(1-e.cloud));
    const grazing=e.night?0:Math.abs(e.light)*(1-e.cloud);
    color.g*=1-.17*grazing;
    color.b*=1-.34*grazing;
    terrain(color,t,e,alpha);
    color.copy(blue).lerp(beige,grazing*.86).lerp(dark,e.night?1-.21*Math.abs(e.light):0);
    scene.fog.color.lerp(color.multiplyScalar(1+.11*moon-(e.night?0:.105*e.cloudShadow*(1-e.cloud))),alpha);
    const veil=e.veil||0;
    // A little spring/summer dawn mist burns off as the sun climbs.
    const dawn=e.night?0:(1-T.MathUtils.smoothstep(e.sun,.06,.36))*(weights.y+.54*weights.z);
    scene.fog.density+=(.007+.006*dawn+.014*veil+e.cloud*.011+(e.sky==='Fog'?.017:e.drizzle*.061)-scene.fog.density)*alpha;
    humidity.value=T.MathUtils.smoothstep(scene.fog.density,.010,.035);
    scene.background.copy(scene.fog.color);
    fog(t,.16*veil+(e.sky==='Fog'?.55:.34+.12*e.cloud+.064*weights.y+.142*dawn),alpha);
    fall(dt,e);
  };
}
