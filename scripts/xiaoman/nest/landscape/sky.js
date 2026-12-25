import * as T from 'three';
import {mesh} from '../core/studio.js';
import {clouds} from './scattering.js';
import {vapourAt} from './vapour.js';
import {moonPhase} from '../core/weather.js';

// Direction-only dome. A camera translation changes the near bank of
// mist but cannot drag the skyline or stars along with the foreground.
const atmosphere=clouds+`
  uniform vec3 sunlight;
  uniform vec4 conditions,skyState,seasons;
  uniform vec2 phase,drift,moonArc;
  float vapour(vec2 uv){return texture2D(grain,uv).g;}
  vec3 vault(vec3 ray){
    float h=max(0.,ray.y);
    float cloud=skyState.x,night=skyState.y,warm=skyState.z;
    vec3 sun=normalize(vec3(-sunlight.x,sunlight.y,-1.));
    float d=length(ray-sun);
    // Approximate short-wave sky scattering and the narrower, forward
    // aerosol lobe in linear light, without a full-screen atmosphere pass.
    float forwardGlow=1./(1.+d*d*9.);
    float sunward=smoothstep(-.67,1.,dot(ray.xz,sun.xz));
    // A humid summer horizon extends farther up the vault than a
    // winter one. Keep the pink afterglow just above the anti-solar band.
    float haze=exp(-(4.8+.77*seasons.x-.88*seasons.z)*h);
    vec3 blue=mix(vec3(.031,.193,.475),vec3(.63,.81,.96),haze);
    blue*=.91+.09*dot(ray,sun)*dot(ray,sun);
    float belt=(1.-smoothstep(.018,.16,abs(h-.13)))*(1.-sunward);
    vec3 sunset=mix(vec3(.047,.115,.27),mix(vec3(.44,.38,.48),vec3(1.,.435,.166),sunward),haze);
    sunset+=vec3(.19,.047,.048)*belt;
    vec3 clear=mix(blue,sunset,warm);
    clear+=mix(vec3(.32,.37,.41),vec3(.79,.38,.122),warm)*forwardGlow;
    clear+=vec3(1.,.84,.51)*(.27*exp(-19.*d)+1.-smoothstep(.008,.012,d));
    float veil=exp(-3.1*h);
    vec3 twilight=mix(vec3(.002,.006,.024),vec3(.054,.106,.183),veil);
    twilight+=warm*vec3(.32,.133,.066)*haze;
    clear=mix(clear,twilight,night);
    vec3 overcast=mix(vec3(.32,.404,.52),vec3(.012,.023,.051),night);
    clear=mix(clear,overcast*(.91+.49*veil),.89*cloud);

    float silver=0.;
    if(night>.001){
      vec2 field=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)))*63.;
      float footprint=clamp(fwidth(ray.y)*63.,.02,.26);
      float seed=textureLod(grain,(floor(field)+.5)/256.,0.).r;
      float r=length(fract(field)-.18-.62*fract(seed*vec2(73.,97.)));
      float stars=smoothstep(.94,.999,seed)*(1.-smoothstep(.006,.065+.57*footprint,r))*min(1.,.086/footprint);
      vec3 axis=normalize(vec3(moonArc,-1.));
      vec3 east=normalize(cross(axis,vec3(0.,1.,0.)));
      vec2 disc=vec2(dot(ray,east),dot(ray,cross(east,axis)))/.022;
      float radius=length(ray-axis)/.022;
      silver=night*(1.-cloud)*(1.+phase.y)/(1.+.067*radius*radius);
      float terminator=dot(vec2(disc.x,sqrt(max(0.,1.-dot(disc,disc)))),phase);
      float rock=.68+.35*vapour(disc*.22)+.17*vapour(disc*.59);
      float moon=(.026+rock*smoothstep(-.08,.11,terminator))*(1.-smoothstep(.94,1.06,radius));
      moon+=.081*(1.+phase.y)*exp(-.52*radius);
      clear+=night*(1.-cloud)*vec3(.83,.92,1.)*smoothstep(.05,.23,h)*(moon+.48*stars*step(1.,radius));
    }
    // Cirrus and the lower, broken cloud deck shear at different speeds.
    // The offset sample towards the sun darkens only the sheltered folds.
    vec2 plane=ray.xz/(h+.18);
    vec2 uv=plane*.21-drift;
    float body=vapour(uv);
    float edge=vapour(uv+sun.xz*.014);
    float fine=vapour(uv*4.1+drift*.23)-.5;
    float density=body+.29*fine+.17*(vapour(uv*13.+fine*.12)-.5);
    vec2 jet=vec2(plane.x,plane.y+.36*plane.x)*vec2(.094,.51);
    float wisp=vapour(jet-drift*vec2(.47,.87)+fine*.048+body*.059);
    float veilHigh=smoothstep(.54,.92,wisp+.17*fine)*(1.-.81*cloud);
    float cover=smoothstep(.603,.837,density+.49*cloud);
    float rim=clamp(.46+2.45*(body-edge)-.81*(body-.62),0.,1.);
    vec3 lit=mix(vec3(.986,.991,1.),vec3(1.,.561,.264),warm);
    vec3 shade=mix(vec3(.54,.65,.77),vec3(.235,.203,.27),warm);
    vec3 folds=mix(shade,lit,rim);
    // Thin cloud edges transmit sunlight while dense cores retain shade.
    float fringe=(1.-cover)*(.11+.62*forwardGlow);
    folds+=lit*fringe*(.53+warm*sunward);
    folds=mix(folds,overcast*(.72+.58*rim+.31*veil),cloud);
    folds=mix(folds,vec3(.018,.031,.064)*(.77+.86*rim)+.12*warm*lit,night);
    folds+=vec3(.12,.16,.21)*silver*(.23+fringe+.64*rim*(1.-cover));
    clear=mix(clear,mix(folds,lit,(1.-night)*.31*sunward),.45*veilHigh*smoothstep(.01,.34,h));
    return mix(clear,folds,cover*(.51+.47*smoothstep(.0,.205,h)));
  }
`;

export function skyDome(scene,map,landscape,beam){
  const state=new T.Vector4(0,0,0,0),phase=new T.Vector2(),drift=new T.Vector2();
  const moonArc=new T.Vector2(.42,.46);
  const material=new T.MeshBasicMaterial({map,side:T.BackSide,fog:false,depthWrite:false});
  map.wrapS=T.MirroredRepeatWrapping;
  map.repeat.set(2,1);map.offset.x=.32;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,landscape,{sunlight:{value:beam},skyState:{value:state},
      phase:{value:phase},drift:{value:drift},moonArc:{value:moonArc}});
    shader.vertexShader='varying vec3 place;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      place=mat3(modelMatrix)*position;
      vec4 mvPosition=vec4(mat3(viewMatrix)*place,1.);
      gl_Position=(projectionMatrix*mvPosition).xyww;`);
    shader.fragmentShader=atmosphere+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 ray=normalize(place);
      float y=.503+.87*ray.y;
      vec3 ridge=texture2D(map,vec2(vMapUv.x,clamp(y,.005,.6))).rgb;
      // The original warm-coloured negative supplies the mountain mask.
      // Do not stretch its cloud pixels over the zenith.
      float openSky=max(smoothstep(.54,.56,y),smoothstep(.12,.237,ridge.r-ridge.b)*smoothstep(.461,.49,y));
      float snow=conditions.w*smoothstep(.17,.59,ridge.g);
      ridge=mix(ridge,vec3(.71,.81,.94),snow);
      float luma=dot(ridge,vec3(.24,.68,.08));
      ridge=mix(luma*vec3(.75,.93,1.15),ridge,.59+.41*skyState.z);
      float farBank=smoothstep(.31,.535,y)*smoothstep(.012,.38,luma);
      ridge=mix(ridge*diffuse,basinLight,.47*skyState.w+(.112+.088*skyState.x)*farBank);
      if(y>.46)ridge=mix(ridge,mix(vault(ray),basinLight,.83*skyState.w),openSky);
      if(y<.39){
        float wave=stratus(cameraPosition+place);
        vec3 fog=seaLight(wave);
        ridge=mix(fog,ridge,smoothstep(.083,.39,y+.058*wave));
      }
      diffuseColor.rgb=ridge;`);
  };
  const dome=mesh(scene,new T.SphereGeometry(174,96,48),material);
  dome.rotation.y=-Math.PI/2;
  dome.renderOrder=100;
  dome.frustumCulled=false;
  let next=0;
  return {color:material.color,update(dt,e,k){
    const now=Date.now();
    if(now>=next){
      const angle=moonPhase(now)*2*Math.PI;
      phase.set(Math.sin(angle),-Math.cos(angle));next=now+3600000;
    }
    if(!e.paused){
      drift.x+=(e.gust??e.wind)*.008*Math.min(dt,.08);
      drift.y+=.0011*Math.min(dt,.08);
    }
    // Follow the site's illustrative overnight arc. Preserve the last
    // position through daybreak while the stars dissolve.
    if(e.night){
      moonArc.x+=((e.sun-.5)*1.58+.42-moonArc.x)*k;
      moonArc.y+=(.13+.33*Math.sin(Math.PI*e.sun)-moonArc.y)*k;
    }
    const rain=e.sky!=='Clear'&&e.sky!=='Clouds';
    state.x+=((rain?1:.78*e.cloud)-state.x)*k;
    state.y+=(+e.night-state.y)*k;
    state.z+=(Math.abs(e.light)-state.z)*k;
    state.w+=((e.sky==='Fog'?1:0)-state.w)*k;
    const scale=.21/(beam.y+.18*Math.hypot(beam.x,beam.y,1));
    // Match the two broad octaves above. Average the finest octave
    // across the solar disc so it cannot flicker over the entire room.
    const field=landscape.grain.value.image.data;
    const u=-beam.x*scale-drift.x,v=-scale-drift.y;
    const body=vapourAt(field,u,v);
    const fine=vapourAt(field,4.1*u+.23*drift.x,4.1*v+.23*drift.y)-.5;
    const occlusion=T.MathUtils.smoothstep(body+.29*fine+.49*state.x,.57,.84);
    e.cloudShadow+=(occlusion-e.cloudShadow)*k;
    return state.y*(1-state.x)*(.5+.5*phase.y);
  }};
}
