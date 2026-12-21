import {arrival} from '../../../assets/xiaoman/nest/arrival/progress.js';
import {inspection} from './inspection.js';
import * as T from 'three';
import {loadRoom} from './resources.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {paints,softMap} from './studio.js';
import {finishes} from './finishes.js';
import {valley} from './valley.js';
import {lodge} from './lodge.js';
import {study} from './study.js';
import {friend} from './friend.js';
import {journey} from './journey.js';
import {climate} from './climate.js';
import {controls} from './controls.js';

const el=id=>document.getElementById(id);
const canvas=el('world'),screen=el('arrival');
const files=JSON.parse(el('files').textContent),catalog=JSON.parse(el('catalog').textContent);
const params=new URLSearchParams(location.search);
const preview=document.body.hasAttribute('data-preview');
const frame=()=>new Promise(requestAnimationFrame);
const main=document.querySelector('main');
const reduced=matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const demo=preview&&params.get('arrival')==='slow';
const {progress,reveal,stop,settled}=arrival(screen,reduced,demo);
const status=screen.querySelector('.arr-phase');
const slow=setTimeout(()=>{status.textContent='Still preparing the room'},9000);
const loading=new AbortController();
let failed=false,warmup;
function fallback(error){
  if(failed)return;
  console.warn('Nest unavailable',error);
  failed=true;loading.abort();stop();clearTimeout(slow);clearTimeout(warmup);
  main.inert=true;
  document.querySelector('dialog[open]')?.close();
  screen.classList.remove('leaving');
  document.body.prepend(screen);
  document.documentElement.dataset.unavailable='';
}
async function start(){
  if(document.documentElement.hasAttribute('data-unavailable'))return;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(47,1,.036,245);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback('Graphics context lost')});
  // A lost context leaves static links available without a reload loop.
  function resize(){
    renderer.setPixelRatio(devicePixelRatio);
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  // Resizing a WebGL drawing buffer clears it. Repaint in the same task,
  // including while the loading card is fading or the device rotates.
  let paint;
  addEventListener('resize',()=>{resize();if(!failed)paint?.()});resize();
  const env=climate(scene,params,preview);
  const maps=await loadRoom(files,renderer,progress,loading.signal);
  if(failed)return;
  await frame();
  const room=new RoomEnvironment(),baker=new T.PMREMGenerator(renderer);
  scene.environment=baker.fromScene(room,.035).texture;
  scene.environmentIntensity=.38;
  // The mountain panorama supplies outdoor reflections. Downsample only
  // the probe, keeping the horizon plate at its native resolution.
  const probe=document.createElement('canvas');
  probe.width=512;probe.height=256;
  probe.getContext('2d').drawImage(maps.sky.image,0,0,512,256);
  const sky=new T.CanvasTexture(probe);
  sky.colorSpace=T.SRGBColorSpace;
  const outside=baker.fromEquirectangular(sky).texture;
  sky.dispose();room.dispose();baker.dispose();
  const soft=softMap(),m=finishes(paints(maps),maps,env.daylight,env.weights);
  Object.assign(m,{carpet:maps.carpet,coffer:maps.coffer,fanlight:maps.transom,cabinet:maps.cabinet,scroll:maps.scroll,feather:maps.feather,fixtures:maps.fixtures,surface:maps.surface});
  m.pine=new T.MeshBasicMaterial({map:maps.penjing,alphaTest:.23,transparent:true,forceSinglePass:true,side:T.DoubleSide});
  const valleyTick=valley(scene,m,maps,soft,env.weights),house=lodge(scene,m,soft,maps);
  for(const mat of m.openAir)mat.envMap=outside;
  const desk=study(scene,m,soft,maps.camera);
  const pet=friend(scene,maps.actor,soft);
  const tour=journey(camera,scene,soft,m,house.slide,{
    env,reduced,bookmark:desk.bookmark,direct:preview&&params.get('view'),desk:location.hash==='#desk',replay:params.has('replay'),
    arrived(){pet.react('Wave')}
  });
  const opts={el,canvas,camera,renderer,scene,desk,pet,tour,catalog,env,files,reduced,main,file:maps.file};
  const ui=controls(opts);
  progress(8);
  warmup=setTimeout(()=>fallback(Error('Room initialization timed out')),90000);
  opts.inspector=await inspection(opts,ui);
  if(failed)return;
  progress(8);
  let time=0,last=0,ambient=0;
  function update(dt,warm=false){
    time+=dt;
    const flowing=env.paused?0:dt;
    ambient+=flowing;
    tour.update(dt,time);
    const refresh=env.update(warm?5:dt,time,camera,m);
    house.light(camera,warm||refresh);
    valleyTick(warm?5:dt,ambient,env);
    desk.update(warm?5:dt,ambient,env);
    pet.tick(dt,env,tour.entryCue,camera.position,tour.feather);ui.tick(dt);
    opts.inspector?.sync();
  }
  update(0,true);
  // Distribute unique texture uploads over loading frames. Clones share
  // sources and all sampler modes have been set by the room builders.
  let slice=performance.now();
  for(const texture of Object.values(maps)){
    if(failed)return;
    if(!texture?.isTexture)continue;
    renderer.initTexture(texture);
    if(performance.now()-slice>6){await frame();slice=performance.now()}
  }
  await renderer.compileAsync(scene,camera);
  if(renderer.getContext().isContextLost())throw Error('Context lost during warm-up');
  progress(7);
  // Keep the real camera on its start pose throughout the dissolve.
  const indoor=camera.clone();
  indoor.position.set(0,1.78,5.99);indoor.lookAt(0,1.47,.7);
  renderer.render(scene,indoor);
  main.cameraStage?.warm();
  tour.prime(()=>renderer.render(scene,camera));
  paint=()=>{update(0);renderer.render(scene,camera)};
  paint();
  await frame();
  paint();
  await settled();
  await frame();await frame();
  if(failed)return;
  clearTimeout(slow);
  clearTimeout(warmup);
  await reveal(!reduced.matches);
  if(failed)return;
  main.inert=false;
  main.dataset.stage=tour.view;
  if(preview)window.retreat={scene,camera,renderer,pet,tour,env,ui};
  // Only replay needs a dissolve. Copy a rendered
  // frame before changing pose, avoiding a permanent second framebuffer.
  let still;
  function dissolve(){
    still?.remove();
    const layer=document.createElement('canvas');
    layer.width=canvas.width;layer.height=canvas.height;
    const ctx=layer.getContext('2d');
    if(!ctx)return;
    renderer.render(scene,camera);
    ctx.drawImage(canvas,0,0);
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
    canvas.after(layer);
    still=layer;
    layer.animate([{opacity:1},{opacity:0}],{duration:260,easing:'ease-in-out'}).onfinish=()=>{
      layer.remove();
      if(still===layer)still=null;
    };
  }
  function draw(now){
    if(failed)return;
    const dt=last&&!document.hidden?Math.min(.067,(now-last)*.001):0;
    last=now;
    try{
      if(!reduced.matches&&tour.view==='entry'&&main.dataset.stage!=='entry')dissolve();
      update(dt);
      renderer.render(scene,camera);
    }catch(error){fallback(error);return}
    requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange',()=>last=0);
  requestAnimationFrame(draw);
}
start().catch(fallback);
