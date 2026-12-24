import {solarTerm,terms,phenology} from './almanac.mjs';
import {ecology} from '../landscape/ecology.js';
import {dampness} from '../materials/patina.js';
import {daylight} from './daylight.js';
import * as T from 'three';
import {watchWeather,localSky,seasonBlend} from '../core/weather.js';
import {random} from '../core/studio.js';

function weatherField(scene){
  const count=5140,rand=random(97);
  const g=new T.BufferGeometry(),points=new Float32Array(count*3);
  for(let i=0;i<points.length;i+=3){
    points[i]=rand()*42-21;
    points[i+1]=rand()*18;
    points[i+2]=rand()*38-30.7;
  }
  g.setAttribute('position',new T.BufferAttribute(points,3));
  const uniforms={clock:{value:0},fall:{value:0},wind:{value:0},snow:{value:0},strength:{value:0},ratio:{value:1}};
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`uniform float clock,fall,wind,snow,ratio;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-fall,18.)-10.;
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
    uniforms.strength.value+=((wet?.82:env.drizzle)-uniforms.strength.value)*k;
    field.visible=uniforms.strength.value>.005;
    if(!field.visible)return;
    uniforms.ratio.value=devicePixelRatio;
    uniforms.wind.value=env.gust;
    uniforms.snow.value+=(+env.snow-uniforms.snow.value)*k;
    if(!env.paused){
      uniforms.clock.value+=dt;
      uniforms.fall.value=(uniforms.fall.value+dt*T.MathUtils.lerp(10,1.14,uniforms.snow.value))%18;
    }
    g.setDrawRange(0,Math.floor(count*(.27+.73*env.intensity)));
  };
}

export function climate(scene,params,preview){
  const overrideTerm=preview&&terms.includes(params.get('term'))?params.get('term'):null;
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
    sun:.5,cloudShadow:0,light:0,snow:false,night:document.documentElement.dataset.theme==='dark',intensity:.6,
    season,weights:target.clone(),observed:false,paused:reduced.matches};
  let offset=Number(hints.get('utcOffset')??28800),nextDay=0;
  if(!Number.isFinite(offset)||Math.abs(offset)>50400)offset=28800;
  function almanac(now){
    const term=overrideTerm||solarTerm(now,offset);
    env.term=term;
    env.growth=phenology(term);
    nextDay=(Math.floor((now/1000+offset)/86400)+1)*86400000-offset*1000;
  }
  almanac(Date.now());
  try{if(localStorage.getItem('xm.retreat.lamp')==='0')env.lamp=0}catch{}
  const meta=document.querySelector('meta[name=site-weather]');
  function observe(data,snapshot=false){
    if(!data)return;
    const sky=data.sky.toLowerCase();
    env.sky=sky[0].toUpperCase()+sky.slice(1);
    env.temp=data.temperature??18;env.snow=sky==='snow';
    env.cold=T.MathUtils.clamp((10-env.temp)/16,0,1);
    const now=Date.now(),local=localSky(data,now);
    if(Number.isFinite(data.utcOffset))offset=data.utcOffset;
    almanac(now);
    if(!snapshot)env.season=calendar(data,now);
    env.sun=T.MathUtils.clamp(Number.isFinite(local.progress)?local.progress:.5,0,1);
    env.cloud=data.clouds;env.night=!local.day;env.wind=data.wind;env.light=local.twilight;
    env.intensity=data.intensity;env.observed=true;
  }
  if(hints.get('sky'))observe({sky:hints.get('sky'),temperature:Number(hints.get('temperature'))||0,
    sun:Number(hints.get('sun')??.5),clouds:.3,day:hints.get('period')!=='night',
    wind:T.MathUtils.clamp(Number(hints.get('flow'))||0,-1,1),intensity:T.MathUtils.clamp(Number(hints.get('intensity')??.6)||0,0,1)},true);
  if(meta)watchWeather(meta,observe);
  const breeze=ecology(scene),field=weatherField(scene),leaves=new T.Color();
  const weather=new T.Vector4();
  const fill=new T.HemisphereLight(0xd9eaff,0x947059,.52);
  scene.add(fill);
  env.daylight=daylight(scene);
  const hue=new T.Color();
  env.update=(dt,t,camera,m)=>{
    if(Date.now()>=nextDay)almanac(Date.now());
    const k=1-Math.exp(-dt*3);
    const [buds,green,red,ice]=env.growth;
    const dawn=T.MathUtils.clamp((.38-env.sun)*4,0,1);
    env.dew=env.night?0:dawn*(env.term==='bailu'?1:.15*green);
    env.drizzle=env.term==='qingming'&&!env.snow&&env.sky!=='Rain'&&env.temp>2?.13:0;
    env.solstice=env.term==='dongzhi'?1:0;
    env.lush=env.term==='xiazhi'?1:0;
    m.phenology.set(buds,green,red,env.dew);
    const weights=env.weights.lerp(target,k);
    const {x:winter,y:spring,z:summer,w:autumn}=weights;
    // The potted pine is sheltered. Keep its needles green even under snow.
    leaves.setRGB(1-.12*summer-.08*winter,1-.082*autumn,1-.125*spring-.17*autumn);
    m.pine.color.lerp(leaves.multiplyScalar(env.night?.36:.85),k);
    const low=Math.min(1,Math.abs(env.light)),wet=env.sky==='Rain';
    const indoor=T.MathUtils.smoothstep(camera.position.x,-5.9,-3.3)*T.MathUtils.smoothstep(camera.position.z,-1,1);
    // Keep some cool skylight on both sides of sunset. The lamp still
    // reads as warm when the last sunlight leaves the valley.
    const blueHour=env.night?low:0;
    const level=env.night?.12+.21*blueHour:(1-(.49-.066*env.lush)*low)*(1-.34*env.cloud);
    const frost=env.term==='shuangjiang'?.17:env.term==='xiaoxue'?.31:.12*ice;
    const rime=wet?0:Math.max(.32*winter*T.MathUtils.smoothstep(-env.temp,0,9),
      frost*(1-T.MathUtils.smoothstep(env.temp,0,6)));
    m.weather.lerp(weather.set(level,env.night?1:.04+.71*low+.19*env.cloud,
      wet?.55+.45*env.intensity:env.drizzle,env.snow?.63+.34*env.intensity:rime),k);
    breeze(dt,env,m.weather,camera.position);
    field(dt,env);
    dampness(m.film,dt,weather.z,env.night?0:level*(1-env.cloud));
    const refresh=env.daylight.update(m,env,k,level,low,target,dt,camera);
    const reflected=.12+.81*m.weather.x*(1-.16*env.cloudShadow*(1-env.cloud));
    for(const mat of m.openAir)mat.envMapIntensity=reflected;
    // Indirect skylight is cooler above snow. The low sun catches the
    // timber at the threshold before the viewer reaches the warm interior.
    // A cool vault remains above the warm horizon at sunset. Let the
    // lamp and reflected sun, rather than uniform fill, warm the walls.
    const dusk=env.daylight.bounce.value.x;
    fill.color.lerp(hue.setRGB(.69-.17*dusk-.18*blueHour,.81+.07*spring-.16*dusk-.08*blueHour,.97+.12*m.weather.w+.12*blueHour),k);
    const snowReturn=m.weather.w*(1-.64*indoor);
    fill.groundColor.lerp(hue.setRGB(.30+.056*autumn+.19*snowReturn,
      .163+.045*summer+.28*snowReturn,.10+.108*m.weather.w+.31*snowReturn),k);
    // The eye adjusts a little later than the change in sky coverage.
    // During the doorway crossing only a strip of sky remains visible.
    // Recover luminance slowly enough to keep the paper screens legible.
    const pupil=4*indoor*(1-indoor)*(1-env.cloud)*level;
    const adaptation=1-Math.exp(-dt*(3.9-1.85*indoor));
    const diffuse=env.snow||wet||env.sky==='Overcast'||env.sky==='Fog';
    const overcast=diffuse?.20:.095*env.cloud;
    fill.intensity+=((.15+(.49+overcast)*level-.052*pupil+(.069+.031*level)*indoor)-fill.intensity)*adaptation;
    scene.environmentIntensity+=((.066+.16*level+(.04-.031*dusk)*indoor)-scene.environmentIntensity)*adaptation;
    const theme=env.night?'dark':'light';
    if(document.documentElement.dataset.theme!==theme)document.documentElement.dataset.theme=theme;
    return refresh;
  };
  return env;
}
