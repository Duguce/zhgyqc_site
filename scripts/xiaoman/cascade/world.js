import {arrival} from '../../../assets/xiaoman/nest/arrival/progress.js';
import {inspection} from './inspection.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {paints,softMap} from './studio.js';
import {finishes,reliefs} from './finishes.js';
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
const actions=screen.querySelector('.arr-actions'),status=screen.querySelector('.arr-phase');
const classic=actions.querySelector('a');
classic.href='../';classic.textContent='Open the classic Nest';
const slow=setTimeout(()=>{actions.hidden=false;status.textContent='Still preparing the room'},9000);
let failed=false;
function fallback(error){
  console.error(error);
  failed=true;stop();clearTimeout(slow);
  main.inert=true;
  document.querySelector('dialog[open]')?.close();
  screen.classList.remove('leaving');
  document.body.prepend(screen);
  status.textContent='3D unavailable · Please try the classic Nest';
  actions.hidden=false;
}
async function start(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(47,1,.036,245);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback('Graphics context lost')});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  function resize(){
    renderer.setPixelRatio(devicePixelRatio);
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  // Resizing a WebGL drawing buffer clears it. Repaint in the same task,
  // including while the loading card is fading or the device rotates.
  let paint;
  addEventListener('resize',()=>{resize();if(!failed)paint?.()});resize();
  const loader=new T.TextureLoader(),gltf=new GLTFLoader(),maps={};
  const env=climate(scene,params,preview);
  const resources=['actor','camera','sky','gorge','crag','ledge','penjing','cabinet','doors','carpet','joinery','rock','wood','clay','rug','feather','fixtures','surface'];
  resources.push(...reliefs);
  let loaded=0;
  await Promise.all(resources.map(async key=>{
    if(key==='camera'){
      const response=await fetch(files.camera);
      if(!response.ok)throw new Error('Camera unavailable');
      maps.file=await response.arrayBuffer();
      maps.camera=(await gltf.parseAsync(maps.file,'')).scene;
    }else if(key==='actor')maps.actor=(await gltf.loadAsync(files.actor)).scene;
    else{
      let texture=await loader.loadAsync(files[key]);
      if(key==='feather'){
        const sheet=document.createElement('canvas');
        sheet.width=540;sheet.height=340;
        sheet.getContext('2d').drawImage(texture.image,0,0,540,340);
        texture.dispose();texture=new T.CanvasTexture(sheet);
      }
      await texture.image.decode?.();
      texture.colorSpace=reliefs.includes(key)?T.NoColorSpace:T.SRGBColorSpace;
      texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      maps[key]=texture;
    }
    // Reserve the last 28% for the scene, inspector, GPU and dissolve.
    progress(Math.floor(72*(loaded+1)/resources.length)-Math.floor(72*loaded/resources.length));
    loaded++;
  }));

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
  const soft=softMap(),m=finishes(paints(maps),maps);
  Object.assign(m,{carpet:maps.carpet,joinery:maps.joinery,doors:maps.doors,cabinet:maps.cabinet,scroll:maps.sky,feather:maps.feather,fixtures:maps.fixtures,surface:maps.surface});
  m.pine=new T.MeshBasicMaterial({map:maps.penjing,alphaTest:.23,transparent:true,forceSinglePass:true,side:T.DoubleSide});
  const valleyTick=valley(scene,m,maps,soft),house=lodge(scene,m,soft);
  for(const mat of m.openAir)mat.envMap=outside;
  const desk=study(scene,m,soft,maps.camera);
  const pet=friend(scene,maps.actor,soft);
  const tour=journey(camera,scene,soft,m,house.slide,{
    reduced,direct:preview&&params.get('view'),desk:location.hash==='#desk',replay:params.has('replay'),
    arrived(){pet.react('Wave')}
  });
  const opts={el,canvas,camera,renderer,scene,desk,pet,tour,catalog,env,files,reduced,main,file:maps.file};
  const ui=controls(opts);
  progress(8);
  opts.inspector=await inspection(opts,ui);
  progress(8);
  let time=0,last=0,ambient=0;
  function update(dt,warm=false){
    time+=dt;
    const flowing=env.paused?0:dt;
    ambient+=flowing;
    tour.update(dt,time);
    env.update(warm?5:dt,time,camera,m);
    house.light(camera,warm);
    valleyTick(warm?5:dt,ambient,env);
    desk.update(warm?5:dt,ambient,env);
    pet.tick(dt,env);ui.tick(dt);
    opts.inspector?.sync();
  }
  update(0,true);
  await renderer.compileAsync(scene,camera);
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
  actions.hidden=true;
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
