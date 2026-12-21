import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {reliefs} from './finishes.js';

const carvings=['valleys','sprigs','portal'];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function model(file,alternate){
  const loader=new GLTFLoader();
  // Use the native image path on retry if bitmap decoding failed.
  if(alternate)loader.register(parser=>{
    parser.textureLoader=new T.TextureLoader();
    return {name:'NestImageDecoder'};
  });
  const {scene,parser}=await loader.parseAsync(file,'');
  // GLTFLoader can finish with a null texture after a failed embedded PNG.
  const textures=await parser.getDependencies('texture');
  if(textures.some(t=>!t?.image))throw Error('Incomplete model textures');
  return scene;
}

async function image(blob,key){
  const url=URL.createObjectURL(blob);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error('Unreadable image'));
      img.src=url;
    });
    // Some decoders reject decode() after a successful load. A real
    // draw distinguishes that case from a corrupt or empty image.
    try{await img.decode?.()}catch{
      if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty image');
      const probe=document.createElement('canvas');
      probe.width=probe.height=1;
      probe.getContext('2d').drawImage(img,0,0,1,1);
    }
    if(key==='feather'){
      const sheet=document.createElement('canvas');
      sheet.width=540;sheet.height=340;
      sheet.getContext('2d').drawImage(img,0,0,540,340);
      return new T.CanvasTexture(sheet);
    }
    const texture=new T.Texture(img);
    texture.needsUpdate=true;
    return texture;
  }finally{URL.revokeObjectURL(url)}
}

// Only retry the failed resource. A stalled fetch or decoder must never
// keep a visitor behind an unfinished progress bar indefinitely.
async function load(key,url,signal){
  for(let attempt=0;attempt<2;attempt++){
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,45000);
    try{
      const response=await fetch(url,{signal:controller.signal,cache:attempt?'reload':'default'});
      if(!response.ok)throw Error('HTTP '+response.status);
      const binary=key==='camera'||key==='actor';
      const data=await (binary?response.arrayBuffer():response.blob());
      const value=await Promise.race([
        binary?model(data,attempt):image(data,key),
        new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('Decode timed out')),{once:true}))
      ]);
      return key==='camera'?{camera:value,file:data}:{[key]:value};
    }catch(error){
      if(signal.aborted||attempt)throw Error(key+': '+error.message);
    }finally{
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
    }
    await wait(400);
    if(signal.aborted)throw Error('Load cancelled');
  }
}

export async function loadRoom(files,renderer,progress,signal){
  const keys=['actor','camera','sky','gorge','crag','ledge','penjing','cabinet',...carvings,
    'carpet','coffer','transom','scroll','rock','wood','clay','rug','feather','fixtures','surface',...reliefs];
  const maps={},anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  let next=0,loaded=0;
  async function worker(){
    while(next<keys.length&&!signal.aborted){
      const key=keys[next++];
      Object.assign(maps,await load(key,files[key],signal));
      const texture=maps[key];
      if(texture.isTexture){
        texture.colorSpace=reliefs.includes(key)||carvings.includes(key)?T.NoColorSpace:T.SRGBColorSpace;
        texture.anisotropy=anisotropy;
      }
      // The last 28% belongs to assembly, inspection, shaders and reveal.
      progress(Math.floor(72*(loaded+1)/keys.length)-Math.floor(72*loaded/keys.length));
      loaded++;
    }
  }
  // Limit simultaneous decodes on mobile and high-DPI WebKit.
  await Promise.all(Array.from({length:5},worker));
  return maps;
}
