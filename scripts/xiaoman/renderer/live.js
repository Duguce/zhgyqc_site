import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {lighting} from './lighting.js';
import {resident} from './actor.js';
import {letter} from './letter.js';
import {director} from './bridge.js';

const width=1.64, height=1.32, scale=4.32, top=.2;
function release(scene) {
  const resources=new Set();
  scene.traverse(m=>{
    if(m.geometry) resources.add(m.geometry);
    if(m.material) {
      resources.add(m.material);
      if(m.material.map) resources.add(m.material.map);
    }
    if(m.skeleton) resources.add(m.skeleton);
    if(m.shadow) resources.add(m.shadow);
  });
  for(const r of resources) {r.source?.data?.close?.(); r.dispose()}
}

export async function prepare(root,bytes,signal,fail,gl) {
  const {scene:asset}=await new GLTFLoader().parseAsync(bytes,'');
  if(signal.aborted){ release(asset); return }
  const model=asset.getObjectByName('Xiaoman'),actor=resident(model);
  const scene=new T.Scene();
  const {illuminate,floor,ambient,art}=lighting(scene,model);
  floor.visible=ambient.visible=false;
  const camera=new T.OrthographicCamera(-width*scale/2,width*scale/2,0,-height*scale,.1,30);
  const canvas=document.createElement('canvas');
  canvas.className='companion-model';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  const button=root.getElementById('messenger');
  const direct=director(actor);
  const carry=letter(actor);
  let unit=button.offsetWidth, renderer, active=false;
  const resize=new ResizeObserver(([box])=>{unit=box.contentRect.width});
  resize.observe(button);
  function dispose(){
    resize.disconnect();
    canvas.remove();
    release(scene);
    renderer?.dispose();
  }
  signal.addEventListener('abort',dispose,{once:true});
  renderer=new T.WebGLRenderer({canvas:gl.canvas,context:gl,alpha:true,antialias:true});
  renderer.domElement.addEventListener('webglcontextlost',fail,{signal});
  renderer.debug.onShaderError=()=>{throw Error('Companion shader unavailable')};
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  camera.position.z=12;
  camera.position.y=4;
  await renderer.compileAsync(scene,camera);
  if(signal.aborted)return;
  function render(state,cues,walk,sky) {
    const {dt,env}=direct(state,cues,sky);
    if(!active)unit=button.offsetWidth;
    const resolution=Math.max(256,Math.ceil(unit*devicePixelRatio/64)*64);
    const w=Math.round(width*resolution), h=Math.round(height*resolution);
    if(gl.canvas.width!==w || gl.canvas.height!==h) renderer.setSize(w,h,false);
    camera.position.y=(1+top)*scale+Math.tan(.09)*camera.position.z;
    camera.rotation.x=-.09;
    // Stroke compensation is based on the displayed size, independent
    // of supersampling and the device's backing resolution.
    art.small.value=1-T.MathUtils.smoothstep(unit,86,305);
    illuminate(env,actor,active?dt:2);
    carry(art.roomLight.z);
    renderer.render(scene,camera);
    if(renderer.getContext().isContextLost())return;
    // The presentation canvas retains its last good pixels until the new
    // backing store is actually drawn. Never clear it on a failed resize.
    if(gl.drawingBufferWidth!==w || gl.drawingBufferHeight!==h)return false;
    if(canvas.width!==w || canvas.height!==h) {
      canvas.width=w;
      canvas.height=h;
    }
    ctx.setTransform(resolution,0,0,resolution,0,0);
    ctx.clearRect(0,0,width+.01,height+.01);
    ctx.drawImage(renderer.domElement,0,0,width,height);
    if(!active){
      // One small readback on entry only. A successful WebGL call can
      // still have produced a transparent texture on a cold device.
      const probe=document.createElement('canvas');
      probe.width=probe.height=16;
      const check=probe.getContext('2d',{willReadFrequently:true});
      check.drawImage(canvas,0,0,16,16);
      if(!check.getImageData(0,0,16,16).data.some((c,i)=>i%4===3 && c>32))return false;
      root.getElementById('pet').prepend(canvas);
      active=true;
    }
    return true;
  }
  return {render};
}
