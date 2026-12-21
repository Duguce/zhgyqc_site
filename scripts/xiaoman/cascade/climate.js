import * as T from 'three';
import {watchWeather} from '../../../themes/qinglan/assets/js/weather/source.mjs';
import {localSky,seasonBlend} from '../../../themes/qinglan/assets/js/weather/sky.mjs';
import {random} from './studio.js';

function weatherField(scene){
  const count=5140,rand=random(97);
  const g=new T.BufferGeometry(),points=new Float32Array(count*3);
  for(let i=0;i<points.length;i+=3){
    points[i]=rand()*42-21;
    points[i+1]=rand()*18;
    points[i+2]=rand()*38-30.7;
  }
  g.setAttribute('position',new T.BufferAttribute(points,3));
  const uniforms={clock:{value:0},wind:{value:0},snow:{value:0},strength:{value:0},ratio:{value:1}};
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`uniform float clock,wind,snow,ratio;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-clock*mix(10.,1.14,snow),18.)-10.;
        p.x+=wind*(8.-p.y)*.29+snow*.43*sin(clock+p.z+p.y*.65);
        // Keep the particles outside the window and the covered threshold.
        if(p.z>-.76&&abs(p.x)<5.42&&p.y<5.55){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=ratio*clamp(mix(110.,37.,snow)/max(1.,-eye.z),2.,20.);
      }`,
    fragmentShader:`uniform float snow,wind,strength;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p.x-=p.y*wind*.29;
        p.x*=mix(7.,1.,snow);
        gl_FragColor=vec4(.88,.93,1.,(1.-smoothstep(.1,.5,length(p)))*strength*mix(.56,.92,snow));
      }`
  });
  const field=new T.Points(g,material);field.frustumCulled=false;scene.add(field);
  return (dt,env)=>{
    const wet=env.sky==='Rain'||env.snow;
    const k=1-Math.exp(-dt*2);
    uniforms.strength.value+=((wet?.82:0)-uniforms.strength.value)*k;
    field.visible=uniforms.strength.value>.005;
    if(!field.visible)return;
    uniforms.ratio.value=devicePixelRatio;
    if(!env.paused)uniforms.clock.value+=dt;
    uniforms.wind.value=env.wind;uniforms.snow.value=+env.snow;
    g.setDrawRange(0,Math.floor(count*(.27+.73*env.intensity)));
  };
}

export function climate(scene,params,preview){
  const hints=new URLSearchParams(history.state?.visit || location.hash.slice(1));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const names=['winter','spring','summer','autumn'];
  const override=preview?names.indexOf(params.get('season')?.toLowerCase()):-1;
  // Match the site's local calendar, hemisphere and recent temperature.
  // A navigation snapshot can stand in until the observation arrives.
  const target=new T.Vector4();
  function calendar(data,now,initial=false){
    const forced=override<0&&initial?names.indexOf(hints.get('season')?.toLowerCase()):override;
    if(forced>=0)target.setScalar(0).setComponent(forced,1);
    else target.fromArray(seasonBlend(data,now));
    return names[forced]||localSky(data,now).season;
  }
  const season=calendar({utcOffset:Number(hints.get('utcOffset'))||0},Date.now(),true);
  const env={alive:true,scene:'Room',lamp:1,holo:0,temp:18,cold:0,sky:'Clear',wind:.2,cloud:.1,
    sun:.5,light:0,snow:false,night:document.documentElement.dataset.theme==='dark',intensity:.6,
    season,weights:target.clone(),observed:false,paused:reduced.matches};
  try{if(localStorage.getItem('xm.retreat.lamp')==='0')env.lamp=0}catch{}
  const meta=document.querySelector('meta[name=site-weather]');
  function observe(data,snapshot=false){
    if(!data)return;
    const sky=data.sky.toLowerCase();
    env.sky=sky[0].toUpperCase()+sky.slice(1);
    env.temp=data.temperature??18;env.snow=sky==='snow';
    env.cold=T.MathUtils.clamp((10-env.temp)/16,0,1);
    const now=Date.now(),local=localSky(data,now);
    if(!snapshot)env.season=calendar(data,now);
    env.sun=T.MathUtils.clamp(Number.isFinite(local.progress)?local.progress:.5,0,1);
    env.cloud=data.clouds;env.night=!local.day;env.wind=data.wind;env.light=local.twilight;
    env.intensity=data.intensity;env.observed=true;
  }
  if(hints.get('sky'))observe({sky:hints.get('sky'),temperature:Number(hints.get('temperature'))||0,
    sun:Number(hints.get('sun')??.5),clouds:.3,day:hints.get('period')!=='night',
    wind:T.MathUtils.clamp(Number(hints.get('flow'))||0,-1,1),intensity:T.MathUtils.clamp(Number(hints.get('intensity')??.6)||0,0,1)},true);
  if(meta)watchWeather(meta,observe);
  const field=weatherField(scene),leaves=new T.Color();
  const weather=new T.Vector4();
  const fill=new T.HemisphereLight(0xd9eaff,0x947059,.52);
  const sun=new T.DirectionalLight(0xffe6c7,1.1);
  sun.position.set(-16,13,-12);sun.target.position.set(-4,1,1);
  scene.add(fill,sun,sun.target);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-12,right:12,bottom:-11,top:11,near:.1,far:44});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias=.016;sun.shadow.bias=-.00032;
  sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;
  const hue=new T.Color(),dusk=new T.Color(0xffb47e),day=new T.Color(0xffedd6),moon=new T.Color(0x90b7ff);
  env.update=(dt,t,camera,m)=>{
    field(dt,env);
    const k=1-Math.exp(-dt*3);
    const weights=env.weights.lerp(target,k);
    const {x:winter,y:spring,z:summer,w:autumn}=weights;
    // The potted pine is sheltered. Keep its needles green even under snow.
    leaves.setRGB(1-.12*summer-.08*winter,1-.082*autumn,1-.125*spring-.17*autumn);
    m.pine.color.lerp(leaves.multiplyScalar(env.night?.36:.85),k);
    const low=Math.min(1,Math.abs(env.light)),wet=env.sky==='Rain';
    const indoor=T.MathUtils.smoothstep(camera.position.x,-5.9,-3.3)*T.MathUtils.smoothstep(camera.position.z,-1,1);
    const level=env.night?.12:(1-.42*low)*(1-.34*env.cloud);
    const rime=wet?0:.32*winter*T.MathUtils.smoothstep(-env.temp,0,9);
    m.weather.lerp(weather.set(level,env.night?1:.04+.71*low+.19*env.cloud,
      wet?.55+.45*env.intensity:0,env.snow?.63+.34*env.intensity:rime),k);
    // Window projection uses local solar progress. Keep the two baked
    // directional shadow maps stable when the weather observation changes.
    m.sunlight.x+=(.364+(.5-env.sun)*1.18-m.sunlight.x)*k;
    m.sunlight.y+=(.50+.314*Math.sin(Math.PI*env.sun)+.135*summer-.092*winter-m.sunlight.y)*k;
    m.sunlight.z+=((env.night?0:level*(1-env.cloud))-m.sunlight.z)*k;
    for(const mat of m.openAir)mat.envMapIntensity=.12+.81*m.weather.x;
    sun.color.lerp(hue.copy(day).lerp(dusk,low).lerp(moon,+env.night),k);
    sun.intensity+=((env.night?.115:1.38*level*(1-env.cloud))-sun.intensity)*k;
    // Indirect skylight is cooler above snow. The low sun catches the
    // timber at the threshold before the viewer reaches the warm interior.
    fill.color.lerp(hue.setRGB(.69+.18*low,.81+.07*spring,.97-.23*low+.12*m.weather.w),k);
    fill.groundColor.lerp(hue.setRGB(.30+.056*autumn,.163+.045*summer,.10+.108*m.weather.w),k);
    fill.intensity+=((.15+.49*level+.1*indoor)-fill.intensity)*k;
    scene.environmentIntensity+=((.066+.156*level+.046*indoor)-scene.environmentIntensity)*k;
    const theme=env.night?'dark':'light';
    if(document.documentElement.dataset.theme!==theme)document.documentElement.dataset.theme=theme;
  };
  return env;
}
