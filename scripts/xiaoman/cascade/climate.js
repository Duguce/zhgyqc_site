import * as T from 'three';
import {watchWeather} from '../../../themes/qinglan/assets/js/weather/source.mjs';
import {random} from './studio.js';

function weatherField(scene){
  const count=4100,rand=random(97);
  const g=new T.BufferGeometry(),points=new Float32Array(count*3);
  for(let i=0;i<points.length;i+=3){
    points[i]=rand()*42-21;
    points[i+1]=rand()*18;
    points[i+2]=rand()*30-30.7;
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
  const hints=new URLSearchParams(location.hash.slice(1)),month=new Date().getMonth();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const season=(preview&&params.get('season'))||hints.get('season')||['Winter','Spring','Summer','Autumn'][Math.floor(((month+1)%12)/3)];
  const env={alive:true,scene:'Room',lamp:1,holo:0,temp:18,cold:0,sky:'Clear',wind:.2,cloud:.1,
    light:.7,snow:false,night:document.documentElement.dataset.theme==='dark',intensity:.6,
    season,observed:false,paused:reduced.matches};
  try{if(localStorage.getItem('xm.retreat.lamp')==='0')env.lamp=0}catch{}
  const meta=document.querySelector('meta[name=site-weather]');
  function observe(data){
    if(!data)return;
    const sky=data.sky.toLowerCase();
    env.sky=sky[0].toUpperCase()+sky.slice(1);
    env.temp=data.temperature??18;env.snow=sky==='snow';
    env.cold=T.MathUtils.clamp((10-env.temp)/16,0,1);
    env.cloud=data.clouds;env.night=!data.day;env.wind=data.wind;env.light=data.twilight||0;
    env.intensity=data.intensity;env.observed=true;
  }
  if(hints.get('sky'))observe({sky:hints.get('sky'),temperature:Number(hints.get('temperature'))||0,
    clouds:.3,day:hints.get('period')!=='night',wind:.2,intensity:.6});
  if(meta)watchWeather(meta,observe);
  const field=weatherField(scene),leaves=new T.Color(),neutral=new T.Color(0xffffff);
  env.update=(dt,t,camera,m)=>{
    field(dt,env);
    const k=1-Math.exp(-dt*3);
    const tint=({spring:0xfffbc7,summer:0xd8ffbd,autumn:0xffc078,winter:0xdde9ff})[env.season.toLowerCase()]||0xff9748;
    m.pine.color.lerp(leaves.setHex(tint).lerp(neutral,.66).multiplyScalar(env.night?.36:.85),k);
    scene.environmentIntensity+=((env.night?.105:.31)-scene.environmentIntensity)*k;
    const theme=env.night?'dark':'light';
    if(document.documentElement.dataset.theme!==theme)document.documentElement.dataset.theme=theme;
  };
  return env;
}
