import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {V} from './studio.js';

// The original QY35 controls, optics, photo store and film lab are the only
// camera implementation. Supply the same 2600 × 1460 field from the lodge.
function stage({renderer,scene,pet,desk,camera,env,main,file}){
  const lens=new T.PerspectiveCamera(47,2600/1460,.036,245);
  lens.position.set(.113,1.72,4);
  lens.lookAt(.113,1.083,1.21);
  lens.updateMatrixWorld();
  const eyes=['JadeL','JadeR'].map(k=>pet.model.getObjectByName(k));
  const point=V(),vertex=V();
  function eye(mesh,i){
    const count=mesh.geometry.attributes.position.count;
    point.setScalar(0);
    for(let j=0;j<12;j++)point.add(mesh.getVertexPosition(Math.floor(count*(j+.5)/12),vertex));
    point.multiplyScalar(1/12).applyMatrix4(mesh.matrixWorld);
    const depth=point.z;
    point.project(lens);
    const weights=mesh.morphTargetInfluences,keys=mesh.morphTargetDictionary;
    return {id:i?'R':'L',x:(1+point.x)*1300,y:(1-point.y)*730,depth,open:weights[keys.Blink]+weights[keys.Happy]<.62};
  }

  // Layer 0 stays untouched for the main viewport. Lights participate in
  // every exposure. Only the small moving portrait needs repeated readback.
  function layer(node,id){
    node.traverse(o=>{
      if(o.isLight)o.layers.enableAll();
      else {o.layers.set(0);o.layers.enable(id)}
    });
  }
  layer(scene,1);layer(desk.table,2);
  for(const prop of desk.props)layer(prop,3);
  layer(desk.cupStand,4);layer(pet.root,5);
  desk.camera.traverse(o=>o.layers.set(0));
  const left=752,top=218,width=936,height=710;
  const image=document.createElement('canvas');
  image.width=width;image.height=height;
  const ink=image.getContext('2d');
  const scratch=new Uint8Array((2600+84)*4);
  let target,data,scan;
  function release(){
    target?.dispose();target=data=scan=null;
  }
  function render(id,ctx,x,y,w,h){
    if(!target||target.width!==w||target.height!==h){
      release();
      target=new T.WebGLRenderTarget(w,h,{samples:id===5?4:0,colorSpace:T.SRGBColorSpace});
      data=ctx.createImageData(w,h);
      scan=new Uint8Array(data.data.buffer);
    }
    const previous=renderer.getRenderTarget(),background=scene.background;
    const alpha=renderer.getClearAlpha();
    try{
      lens.layers.set(id);
      lens.setViewOffset(2600,1460,x,y,w,h);
      if(id!==1)scene.background=null;
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(target);
      renderer.render(scene,lens);
      renderer.readRenderTargetPixels(target,0,0,w,h,scan);
    }finally{
      renderer.setRenderTarget(previous);renderer.setClearAlpha(alpha);
      scene.background=background;
      lens.clearViewOffset();
    }
    // WebGL rows originate at the bottom. The staging canvas is reused.
    const row=w*4;
    const tmp=scratch.subarray(0,row);
    for(let i=0,j=(h-1)*row;i<j;i+=row,j-=row){
      tmp.set(scan.subarray(i,i+row));
      scan.copyWithin(i,j,j+row);scan.set(tmp,j);
    }
    ctx.putImageData(data,0,0);
    if(id!==5)release();
  }
  const plate=id=>ctx=>{
    const {e,f}=ctx.getTransform();
    render(id,ctx,-e,-f,ctx.canvas.width,ctx.canvas.height);
  };
  return {
    file,engine:Promise.resolve({GLTFLoader,WebGLRenderer:T.WebGLRenderer,Scene:T.Scene,
      OrthographicCamera:T.OrthographicCamera,ShaderMaterial:T.ShaderMaterial,
      CanvasTexture:T.CanvasTexture,Vector3:T.Vector3,Vector4:T.Vector4,Raycaster:T.Raycaster}),
    outside:plate(1),table:plate(2),props:plate(3),cup:plate(4),
    portrait(){
      if(pet.phase!=='table')return {eyes:[]};
      render(5,ink,left,top,width,height);
      return {img:image,eyes:eyes.map(eye),left,top,width,height,lit3d:true};
    },
    bounds(){
      const body=desk.camera;
      const p=body.localToWorld(V(0,.148,0)).project(camera);
      const edge=.5184*innerHeight*camera.projectionMatrix.elements[5]/(2*V(0,.148,0).applyMatrix4(body.matrixWorld).distanceTo(camera.position));
      return {left:(1+p.x)*innerWidth/2-edge/2,top:(1-p.y)*innerHeight/2-edge*.359,width:edge,height:edge*.718};
    },
    hold(raised){
      desk.camera.visible=!raised;
      env.scene=raised?'Finder':'Room';
      main.dataset.stage=raised?'shooting':'desk';
      pet.actor.target=null;
      if(!raised)release();
    }
  };
}

export async function inspection(opts,ui){
  const {main,files,catalog,reduced,env,pet}=opts;
  if(!catalog.photos)return;
  const link=main.querySelector('.camera');
  const print=main.querySelector('.print');
  const controller=new AbortController();
  const root=document.documentElement;
  let key='';
  function sync(){
    const next=[env.sky,env.night,env.lamp,env.light,env.cold,env.cloud].join();
    if(next===key)return;
    key=next;
    main.classList.toggle('lit',!!env.lamp);
    root.dataset.period=env.night?'night':'day';
    root.dataset.sky=env.sky.toLowerCase();
    for(const [name,value] of Object.entries({'lamp-weight':env.lamp,blue:env.cold,
      'cloud-light':env.cloud,light:env.night?.33:.91,'cast-x':env.light,gold:env.lamp*.2}))
      root.style.setProperty('--'+name,value);
  }
  sync();
  main.cameraStage=stage(opts);
  main.addEventListener('camera-session',e=>pet.pose(e.detail));
  let generation=0;
  async function album(){
    const token=++generation;
    const item=ui.refresh().prints[0];
    if(!item||link.hash&&link.href===new URL(item.path,location.href).href)return;
    const image=new Image();
    image.src=item.src;
    await image.decode();
    if(generation!==token)return;
    print.replaceChildren(image);print.hidden=false;link.href=item.path;
  }
  const [{mount}]=await Promise.all([import(files.inspect),import(files.capture),import(files.lab),album()]);
  const ready=await mount(main,link,reduced,ui.project,catalog.photos,controller.signal);
  ready();
  addEventListener('storage',()=>album().catch(()=>{}));
  addEventListener('pageshow',()=>album().catch(()=>{}));
  return {sync,visit:()=>location.assign(link.href),open(){
    if(link.hasAttribute('aria-haspopup')&&!print.hidden)link.click();
    else location.assign(link.href);
  }};
}
