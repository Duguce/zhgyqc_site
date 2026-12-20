import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {lighting} from './lighting.js';
import {resident} from './actor.js';
import {letter} from './letter.js';
import {director} from './bridge.js';

// Expose the camera's small API, without bundling a second copy of Three.
export {GLTFLoader};
export {WebGLRenderer,Scene,OrthographicCamera,ShaderMaterial,CanvasTexture,
  Vector3,Vector4,Raycaster} from 'three';

const width=1.64, height=1.32, scale=4.32, top=.2, rail=.634;
const dot=new T.Vector3(),vertex=new T.Vector3();
// Fit the cutout to the pad, just inside the dark rim. A circular
// cutout also reveals the cream chest behind the paw below the rail.
function pad(path,p) {
  path.moveTo(p.x+p.rx,p.y);
  path.ellipse(p.x,p.y,p.rx,p.ry,0,0,2*Math.PI);
}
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
  const {shadow,illuminate,floor,ambient,art}=lighting(scene,model);
  const feet=actor.rig.legs.map(()=>shadow(0,0,.76,1,.54));
  const plume=[shadow(0,0,1.85,1.21,.24),shadow(0,0,1.94,1.54,.18)];
  const eyes=['JadeL','JadeR'].map(k=>model.getObjectByName(k));
  const camera=new T.OrthographicCamera(-width*scale/2,width*scale/2,0,-height*scale,.1,30);
  const canvas=document.createElement('canvas');
  canvas.className='companion-model';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  const host=root.host, room=host.closest('.room'), button=root.getElementById('messenger');
  const direct=director(actor,host);
  const carry=room?null:letter(actor);
  let unit=button.offsetWidth, renderer, snapshot, active=false, stale=true;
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
  const project=p=>{
    p.project(camera);
    return {x:(p.x+1)*width/2,y:(1-p.y)*height/2};
  };
  let previousDesk, travelSize=0;
  function render(state,cues,walk,sky) {
    const {desk,dt,env,peek}=direct(state,cues,walk,sky);
    // Keep a stable backing store through the dolly. The desk doubles as
    // a 570px-wide photographic subject even on small screens.
    // ResizeObserver reports the last layout. At the hidden handoff the
    // desk already owns the new layout; sample it once before revealing.
    if(previousDesk!==desk) unit=button.offsetWidth;
    previousDesk=desk;
    // Only grow while travelling. In particular, never tear down the
    // desk buffer at the midpoint of a reversal or a hidden handoff.
    const pixels=Math.max(desk?640:256,Math.ceil(unit*devicePixelRatio/64)*64);
    travelSize=host.classList.contains('travelling') ? Math.max(travelSize,pixels) : pixels;
    const resolution=travelSize;
    const w=Math.round(width*resolution), h=Math.round(height*resolution);
    if(gl.canvas.width!==w || gl.canvas.height!==h) renderer.setSize(w,h,false);
    const ground=desk?rail+.83/scale+peek:1;
    camera.position.y=(ground+top)*scale;
    camera.rotation.x=desk?0:-.09;
    if(!desk)camera.position.y+=Math.tan(.09)*camera.position.z;
    floor.visible=ambient.visible=!!room&&!desk;
    if(ambient.visible) {
      feet.forEach((m,i)=>{
        const p=actor.rig.legs[i].paw.getWorldPosition(m.position);
        m.material.uniforms.a.value=.57*T.MathUtils.smoothstep(.54-p.y,0,.36);
        p.y=.003;
      });
      plume.forEach((m,i)=>{
        const p=m.position.copy(actor.rig.contact.patches[i]).applyMatrix4(actor.travel.matrixWorld);
        m.material.uniforms.a.value=.25*actor.body.fold*T.MathUtils.smoothstep(.29-p.y,0,.26);
        p.y=.003;
      });
    }
    // Stroke compensation is based on the displayed size, independent
    // of supersampling and the device's backing resolution.
    art.small.value=1-T.MathUtils.smoothstep(unit,86,305);
    illuminate(env,actor,active?dt:2);
    carry?.(art.roomLight.z);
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
    const draw=()=>ctx.drawImage(renderer.domElement,0,0,width,height);
    snapshot=null;
    if(!desk) draw();
    else {
      // Cut the torso at the actual desk edge. Restore the pads in front
      // of that edge from this very frame, including when one wrist waves.
      const y=rail+top;
      // Clip body and planted paws together. Copy the WebGL surface only
      // once per frame, except while an individual paw is fading onto it.
      const silhouette=new Path2D();
      silhouette.rect(0,0,width,y);
      let landing;
      for(const leg of actor.rig.legs) {
        if(!leg.front)continue;
        const toe=leg.toe.matrixWorld;
        const pivot=project(dot.setFromMatrixPosition(toe));
        const grip=env.grip[leg.side>0?1:0];
        if(!grip.land||pivot.y-y>.09) continue;
        // Pad centre relative to the toe joint in the bind pose.
        const p=project(dot.set(0,.027,.003).applyMatrix4(toe));
        const m=toe.elements;
        p.rx=Math.hypot(.183*m[0],.131*m[4],.172*m[8])/scale;
        p.ry=Math.hypot(.183*m[1],.131*m[5],.172*m[9])/scale;
        // Fade contact continuously as the wrist lifts off the rail.
        const air=T.MathUtils.smoothstep(Math.abs(pivot.y-y),.006,.069);
        if(air<1) {
          ctx.save();
          ctx.globalAlpha=grip.land*(1-air);
          ctx.translate(p.x,y+.027);ctx.scale(1+.22*air,.29+.13*air);
          const g=ctx.createRadialGradient(0,0,0,0,0,.095);
          g.addColorStop(0,'#351505b8');g.addColorStop(.45,'#37170865');g.addColorStop(1,'#35150500');
          ctx.fillStyle=g;ctx.fillRect(-.1,-.1,.2,.2);ctx.restore();
        }
        if(grip.land===1)pad(silhouette,p);
        else (landing??=[]).push({...p,alpha:grip.land});
      }
      ctx.save();ctx.clip(silhouette);draw();ctx.restore();
      if(landing) for(const p of landing) {
        ctx.save();ctx.globalAlpha=p.alpha;
        ctx.beginPath();ctx.rect(0,y,width,height-y);ctx.clip();
        ctx.beginPath();pad(ctx,p);ctx.clip();
        draw();ctx.restore();
      }
      snapshot=eyes.map((m,i)=>{
        const n=m.geometry.attributes.position.count;
        dot.setScalar(0);
        for(let j=0;j<12;j++)dot.add(m.getVertexPosition(Math.floor(n*(j+.5)/12),vertex));
        dot.multiplyScalar(1/12).applyMatrix4(m.matrixWorld);
        const depth=dot.z;
        const p=project(dot);
        // Read the actual aperture, including the delayed second lid and
        // smiling eye shape, instead of inferring it from the gesture.
        const keys=m.morphTargetDictionary, weights=m.morphTargetInfluences;
        const closed=weights[keys.Blink]+weights[keys.Happy];
        return {id:i?'R':'L',depth,x:1220+(p.x-width/2)*570,y:760+(p.y-y)*570,open:closed<.62&&p.y<y};
      });
    }
    stale=true;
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
  let negative;
  function portrait(){
    if(!snapshot)return;
    negative??=document.createElement('canvas');
    if(stale) {
      if(negative.width!==canvas.width){
        negative.width=canvas.width;
        negative.height=Math.round(canvas.width/width);
      }
      const c=negative.getContext('2d');
      c.clearRect(0,0,negative.width,negative.height);
      c.drawImage(canvas,0,Math.round((.811-rail-top)*negative.height));
      stale=false;
    }
    return {img:negative,eyes:snapshot,lit3d:true};
  }
  return {render,portrait};
}
