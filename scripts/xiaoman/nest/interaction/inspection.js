import * as T from 'three';
import {roomModel} from '../core/model.js';
import {V} from '../core/studio.js';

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
  let portrait,sequence=0;
  function release(){
    sequence++;
    portrait?.target.dispose();portrait=null;
  }
  function buffer(ctx,w,h,samples){
    const target=new T.WebGLRenderTarget(w,h,{samples,colorSpace:T.SRGBColorSpace});
    const data=ctx.createImageData(w,h);
    return {target,data,scan:new Uint8Array(data.data.buffer)};
  }
  function expose(id,target,x,y){
    const previous=renderer.getRenderTarget(),background=scene.background;
    const alpha=renderer.getClearAlpha();
    try{
      lens.layers.set(id);
      if(x!==undefined)lens.setViewOffset(2600,1460,x,y,target.width,target.height);
      if(id!==1)scene.background=null;
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(target);
      renderer.render(scene,lens);
    }finally{
      renderer.setRenderTarget(previous);renderer.setClearAlpha(alpha);
      scene.background=background;
      lens.clearViewOffset();
    }
  }
  function transfer(ctx,{data,scan}){
    const {width:w,height:h}=data;
    // WebGL rows originate at the bottom. The staging canvas is reused.
    const row=w*4;
    const tmp=scratch.subarray(0,row);
    for(let i=0,j=(h-1)*row;i<j;i+=row,j-=row){
      tmp.set(scan.subarray(i,i+row));
      scan.copyWithin(i,j,j+row);scan.set(tmp,j);
    }
    ctx.putImageData(data,0,0);
  }
  function readAsync({target,scan}){
    // Three leaves its pack buffer bound until the fence resolves. Unbind
    // now so a shutter release can still read into CPU memory immediately.
    const read=renderer.readRenderTargetPixelsAsync(target,0,0,target.width,target.height,scan);
    const gl=renderer.getContext();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    return read;
  }
  const plate=id=>(ctx,asyncRead=false)=>{
    const {e,f}=ctx.getTransform();
    const {width:w,height:h}=ctx.canvas;
    const batch=buffer(ctx,w,h,0);
    let read;
    try{
      expose(id,batch.target,-e,-f);
      if(asyncRead){
        read=readAsync(batch);
        return read.then(()=>transfer(ctx,batch)).finally(()=>batch.target.dispose());
      }
      renderer.readRenderTargetPixels(batch.target,0,0,w,h,batch.scan);
      transfer(ctx,batch);
    }finally{
      if(!read)batch.target.dispose();
    }
  };
  return {
    file,release,engine:Promise.resolve({roomModel,WebGLRenderer:T.WebGLRenderer,Scene:T.Scene,
      OrthographicCamera:T.OrthographicCamera,ShaderMaterial:T.ShaderMaterial,
      CanvasTexture:T.CanvasTexture,Vector3:T.Vector3,Vector4:T.Vector4,Raycaster:T.Raycaster}),
    outside:plate(1),table:plate(2),props:plate(3),cup:plate(4),
    warm(){
      // Compile the offscreen colour and alpha variants under the arrival
      // veil without allocating the four full-size camera layers.
      const tile=new T.WebGLRenderTarget(16,16,{colorSpace:T.SRGBColorSpace});
      try{
        for(let i=1;i<=5;i++)expose(i,tile);
      }finally{tile.dispose()}
    },
    portrait(preview=false){
      const id=++sequence;
      if(pet.phase!=='table')return {eyes:[]};
      portrait??=buffer(ink,width,height,4);
      expose(5,portrait.target,left,top);
      const pose={img:image,eyes:eyes.map(eye),left,top,width,height,lit3d:true};
      if(preview)return readAsync(portrait).then(()=>{
        // A shutter press or closing the camera supersedes this preview.
        if(id===sequence)transfer(ink,portrait);
        return pose;
      });
      renderer.readRenderTargetPixels(portrait.target,0,0,width,height,portrait.scan);
      transfer(ink,portrait);
      return pose;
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
    if(!item){print.replaceChildren();print.hidden=true;link.href=catalog.photos.path;return}
    if(link.hash&&link.href===new URL(item.path,location.href).href)return;
    const image=new Image();
    image.src=item.src;
    await image.decode();
    if(generation!==token)return;
    print.replaceChildren(image);print.hidden=false;link.href=item.path;
  }
  const [{mount}]=await Promise.all([import(files.inspect),import(files.capture),import(files.lab),album()]);
  await mount(main,link,reduced,ui.project,catalog.photos,controller.signal);
  const reload=()=>album().catch(()=>{});
  document.addEventListener('nest-memory-reset',reload);
  addEventListener('storage',reload);
  addEventListener('pageshow',reload);
  return {sync,visit:()=>location.assign(link.href),open(){
    if(link.hasAttribute('aria-haspopup')&&!print.hidden)link.click();
    else location.assign(link.href);
  }};
}
