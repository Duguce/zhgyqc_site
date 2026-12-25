import {arrival} from '../../../assets/xiaoman/nest/arrival/progress.js';
import {inspection} from './interaction/inspection.js';
import * as T from 'three';
import {loadRoom} from './core/resources.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {paints,softMap} from './core/studio.js';
import {finishes} from './materials/finishes.js';
import {valley} from './landscape/valley.js';
import {sightlines} from './architecture/sightlines.js';
import {lodge} from './architecture/lodge.js';
import {study} from './interior/study.js';
import {friend} from './companion/friend.js';
import {journey} from './interaction/journey.js';
import {climate} from './lighting/climate.js';
import {controls} from './interaction/controls.js';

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
  let lost=false,restoreTimer,restoreScene,inside,outside;
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if(failed||lost)return;
    lost=true;
    if(restoreScene){
      cancelAnimationFrame(nextFrame);nextFrame=null;
      main.cameraStage?.release();
      // A lost context already owns and discards these GPU handles.
      // Never dispose them through a newly restored context.
      inside=outside=null;
    }
    main.inert=true;
    screen.classList.remove('leaving');
    status.textContent='Restoring the room';
    document.body.prepend(screen);
    restoreTimer=setTimeout(()=>fallback('Graphics context unavailable'),15000);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    if(failed||!lost)return;
    clearTimeout(restoreTimer);
    // A loss during first compilation may leave the loader incomplete.
    // Retry that case once, without a persistent reload loop.
    if(!restoreScene){
      if(!history.state?.rebuilding){
        history.replaceState({...history.state,rebuilding:true},'');
        location.reload();
      }else fallback('Interrupted graphics initialization');
      return;
    }
    restoreTimer=setTimeout(()=>fallback('Room recovery timed out'),60000);
    restoreScene().catch(fallback);
  });
  function resize(){
    renderer.setDrawingBufferSize(innerWidth,innerHeight,devicePixelRatio);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  // Resizing a WebGL drawing buffer clears it. Repaint in the same task,
  // including while the loading card is fading or the device rotates.
  let paint;
  addEventListener('resize',()=>{resize();if(!failed&&!lost)paint?.()});resize();
  const env=climate(scene,params,preview);
  // Share the exact optical program with the hand-held instrument.
  warmup=setTimeout(()=>fallback(Error('Room initialization timed out')),120000);
  const optics=import(files.inspect);
  const [maps,glass,mechanics,{panels}]=await Promise.all([
    loadRoom(files,renderer,progress,loading.signal),optics,
    optics.then(module=>module.mechanics()),import(files.panels)
  ]);
  if(failed)return;
  await frame();
  scene.environmentIntensity=.38;
  // The mountain panorama supplies outdoor reflections. Downsample only
  // the probe, keeping the horizon plate at its native resolution.
  // Reflection probes are GPU render targets. Re-bake just these after
  // restoration, retaining decoded assets, the tour and the live rig.
  function reflections(){
    const room=new RoomEnvironment(),baker=new T.PMREMGenerator(renderer);
    const probe=document.createElement('canvas');
    probe.width=512;probe.height=256;
    probe.getContext('2d').drawImage(maps.sky.image,0,0,512,256);
    const sky=new T.CanvasTexture(probe);
    sky.colorSpace=T.SRGBColorSpace;
    inside=baker.fromScene(room,.035);
    outside=baker.fromEquirectangular(sky);
    scene.environment=inside.texture;
    for(const mat of m.openAir)mat.envMap=outside.texture;
    sky.dispose();room.dispose();baker.dispose();
    probe.width=probe.height=0;
  }
  const soft=softMap(),m=finishes(paints(maps),maps,env.daylight,env.weights);
  Object.assign(m,{carpet:maps.carpet,coffer:maps.coffer,fanlight:maps.transom,cabinet:maps.cabinet,scroll:maps.scroll,feather:maps.feather,fixtures:maps.fixtures,surface:maps.surface});
  m.pine=new T.MeshBasicMaterial({map:maps.penjing,alphaTest:.23,transparent:true,forceSinglePass:true,side:T.DoubleSide});
  const valleyTick=valley(scene,m,maps,soft,env.weights),house=lodge(scene,m,soft,maps);
  reflections();
  const desk=study(scene,m,soft,maps.camera,glass,mechanics);
  const pet=friend(scene,maps.actor,soft);
  const cull=sightlines(house.building,desk,pet);
  const tour=journey(camera,scene,soft,m,house.slide,{
    env,reduced,pet,bookmark:desk.bookmark,direct:preview&&params.get('view'),desk:location.hash==='#desk',replay:params.has('replay'),
    arrived(){ui.welcome()}
  });
  const opts={el,canvas,camera,renderer,scene,desk,pet,tour,catalog,env,files,reduced,main,file:maps.file};
  const ui=controls(opts,panels(opts));
  progress(8);
  opts.inspector=await inspection(opts,ui);
  if(failed)return;
  progress(8);
  const card=el('card'),papers=el('papers');
  let time=0,last=0,ambient=0,idle=0;
  let audition=preview&&params.get('outing');
  function update(dt,warm=false){
    time+=dt;
    const flowing=env.paused?0:dt;
    ambient+=flowing;
    tour.update(dt,time);
    const refresh=env.update(warm?5:dt,time,camera,m);
    house.light(camera,warm||refresh,ambient,env.gust,flowing);
    valleyTick(warm?5:dt,ambient,env);
    desk.update(warm?5:dt,ambient,env);
    env.moving=tour.moving||card.open&&card.dataset.kind==='menu';
    // Trace the sunlight back from the tabletop through the circular
    // opening. On a clear afternoon the moving patch can miss the desk.
    const beam=m.sunlight;
    env.direct=beam.z*(1-T.MathUtils.smoothstep(Math.hypot(1.21*beam.x,1.21*beam.y-1.298),1.18,1.49));
    env.reading=!!(papers?.open||card.open&&card.dataset.kind!=='menu');
    env.observe=tour.view==='room'&&!env.moving&&!reduced.matches&&!env.paused;
    idle=env.observe&&!env.reading&&!env.holo&&env.scene==='Room'?idle+dt:0;
    if(audition&&idle>1.5){env.requestWalk=audition;audition=null}
    env.explore=idle>45||idle>0&&!!env.requestWalk;
    m.resting.value+=(+pet.asleep-m.resting.value)*(1-Math.exp(-dt*3.8));
    pet.tick(dt,env,tour.entryCue,camera.position,tour.feather);ui.tick(dt);
    cull(camera,m.opening.value,!warm&&!refresh&&tour.view==='entry');
    opts.inspector?.sync();
  }
  update(0,true);
  // Queue program compilation before the first upload slice. Drivers
  // with parallel shader compilation can work while we yield to paint
  // the loader. Both stages must finish before the first warm frame.
  const programs=renderer.compileAsync(scene,camera);
  // Distribute unique texture uploads over loading frames. Clones share
  // sources and all sampler modes have been set by the room builders.
  let slice=performance.now();
  const textures=new Set(Object.values(maps).filter(t=>t.isTexture));
  pet.model.traverse(o=>{if(o.material?.map)textures.add(o.material.map)});
  const area=t=>t.image.width*t.image.height;
  for(const texture of [...textures].sort((a,b)=>area(b)-area(a))){
    if(failed||lost)return;
    renderer.initTexture(texture);
    if(performance.now()-slice>6){await frame();slice=performance.now()}
  }
  textures.clear();
  await programs;
  if(failed||lost||renderer.getContext().isContextLost())return;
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
  if(failed||lost)return;
  if(history.state?.rebuilding)history.replaceState({...history.state,rebuilding:false},'');
  main.inert=false;
  main.dataset.stage=tour.view;
  if(tour.view!=='entry')ui.welcome(reduced.matches);
  if(preview)window.retreat={scene,camera,renderer,pet,tour,env,ui};
  // Only replay needs a dissolve. Copy a rendered
  // frame before changing pose, avoiding a permanent second framebuffer.
  let still;
  function dissolve(){
    still?.getAnimations?.().forEach(a=>a.cancel());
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
  let active=performance.now(),nextFrame;
  function wake(){active=performance.now();idle=0}
  for(const event of ['pointerdown','pointermove','wheel','keydown'])
    addEventListener(event,wake,{passive:true,capture:true});
  function schedule(){
    if(nextFrame==null&&!document.hidden&&!lost&&!failed)nextFrame=requestAnimationFrame(draw);
  }
  restoreScene=async()=>{
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    reflections();
    m.sunlight.y=0;
    update(0);
    await renderer.compileAsync(scene,camera);
    main.cameraStage?.warm();
    paint();await frame();paint();
    if(failed||renderer.getContext().isContextLost())return;
    clearTimeout(restoreTimer);
    lost=false;last=0;wake();
    main.inert=false;screen.remove();schedule();
  };
  function draw(now){
    nextFrame=null;
    if(failed||lost||document.hidden)return;
    if(now-active>90000&&!tour.moving&&['table','sleep'].includes(pet.phase)&&!pet.actor.gesture&&env.scene==='Room'&&now-last<32){
      schedule();return;
    }
    const dt=last?Math.min(.067,(now-last)*.001):0;
    last=now;
    try{
      if(!reduced.matches&&tour.view==='entry'&&main.dataset.stage!=='entry')dissolve();
      update(dt);
      renderer.render(scene,camera);
    }catch(error){fallback(error);return}
    schedule();
  }
  function resume(){
    cancelAnimationFrame(nextFrame);nextFrame=null;last=0;wake();schedule();
  }
  document.addEventListener('visibilitychange',resume);
  addEventListener('pageshow',e=>{if(e.persisted)resume()});
  addEventListener('pagehide',e=>{
    cancelAnimationFrame(nextFrame);nextFrame=null;
    // Cached tabs resume with the same GPU objects and the same tour.
    if(e.persisted||lost)return;
    main.cameraStage?.release();
    inside?.dispose();outside?.dispose();
    renderer.dispose();
  });
  schedule();
}
start().catch(fallback);
