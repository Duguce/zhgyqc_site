import { finishes, vertexShader, fragmentShader, lettering } from './optics.js';

// A single orthographic rig for the desk and the hand-held view. No lights
// or textures are requested from external hosts.
export async function rig(canvas,room) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!gl) throw new Error('WebGL 2 unavailable');
  const [T,file]=await Promise.all([import(new URL(ENGINE,location.href).href),fetch(MODEL).then(response=>{
    if (!response.ok) throw new Error('Model unavailable');
    return response.arrayBuffer();
  })]);
  const {scene:body}=await new T.GLTFLoader().parseAsync(file,'');
  const scene=new T.Scene();
  scene.add(body);
  const camera=new T.OrthographicCamera(-72,72,72,-72,1,600);
  camera.position.z=300;
  const renderer=new T.WebGLRenderer({context:gl,canvas,alpha:true,antialias:true});
  const probe=new T.Raycaster();
  function pick(u,v) {
    probe.setFromCamera({x:2*u-1,y:1-2*v},camera);
    const hit = probe.intersectObject(body,true)[0];
    if (!hit) return;
    const p = body.worldToLocal(hit.point);
    if (p.z < -17 && Math.hypot(p.x+40,p.y+9) <= 10.3) return 'wheel';
    return hit.object.name;
  }
  // Project into the wheel's own plane, even after the pointer slips
  // outside its metal rim. Positive angles advance clockwise from twelve.
  function dial(u,v) {
    probe.setFromCamera({x:2*u-1,y:1-2*v},camera);
    const ray = probe.ray.clone().applyMatrix4(body.matrixWorld.clone().invert());
    const p = ray.at((-20-ray.origin.z)/ray.direction.z,new T.Vector3());
    return Math.atan2(-p.x-40,p.y+9);
  }
  const sky=new T.Vector4(), light=new T.Vector3();
  const label=new T.CanvasTexture(lettering());
  label.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
  // Share the room's decoded print. The full photo is requested only
  // when the visitor chooses to project it or opens the photo wall.
  const playback={value:null}, aspect={value:0}, wheel={value:0};
  function preview(image) {
    if (playback.value?.image === image) return;
    playback.value?.dispose();
    playback.value = image ? new T.CanvasTexture(image) : null;
    if (image) playback.value.anisotropy=label.anisotropy;
    aspect.value = image ? image.naturalWidth/image.naturalHeight : 0;
  }
  const clay=PREVIEW && new URLSearchParams(location.search).get('camera')==='clay';
  body.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const finish=finishes.indexOf(mesh.material.name);
    mesh.material.dispose();
    mesh.material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{
      finish:{value:finish},sky:{value:sky},light:{value:light},label:{value:label},clay:{value:clay},
      playback,aspect,wheel
    }});
  });
  await renderer.compileAsync(scene,camera);
  const root=document.documentElement;
  let exposure, level;
  function illuminate() {
    const number=k=>Number(root.style.getPropertyValue('--'+k));
    const lamp=room.classList.contains('lit') ? number('lamp-weight') : 0;
    const day=root.dataset.period==='day';
    sky.set(lamp,Math.min(1,number('blue')+number('frost')+number('snow-light')),
      number('cloud-light'),+day);
    exposure=.8+.32*number('light')+.15*lamp;
    // Match the furniture filter exactly at lift-off and contact.
    level=.25+.75*number('light');
    light.set(exposure,number('cast-x'),number('gold'));
  }
  function size(pixels) {
    const edge=Math.min(Math.ceil(pixels),renderer.capabilities.maxTextureSize);
    if (canvas.width!==edge || canvas.height!==edge) renderer.setSize(edge,edge,false);
  }
  function draw(yaw,pitch,zoom,lift=1,angle=0) {
    if (gl.isContextLost()) throw new Error('Context lost');
    wheel.value=angle;
    light.x=exposure*(level+(1-level)*lift);
    body.rotation.set(pitch,yaw,0,'XYZ');
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  // Cache the actual WebGL output on the painted plane. The room can
  // composite this at 60 Hz without rendering another scene every frame.
  let cached;
  function snapshot(plate) {
    illuminate();
    const width=Math.ceil(plate.clientWidth*devicePixelRatio);
    if (!width) return;
    const key=[width,...sky.toArray(),...light.toArray()].join('/');
    if (cached===key) return;
    size(width);
    draw(0,.12,1);
    const dest=plate.getContext('2d',{willReadFrequently:true});
    plate.width=canvas.width;
    plate.height=Math.round(plate.width*280/390);
    dest.drawImage(canvas,0,(canvas.height-plate.height)/2,plate.width,plate.height,
      0,0,plate.width,plate.height);
    if (!cached && !dest.getImageData(plate.width>>1,plate.height>>1,1,1).data[3])
      throw new Error('No rendered frame');
    cached=key;
  }
  return {draw,pick,dial,preview,size,snapshot,illuminate,dispose(){
    body.traverse(mesh=>{ if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();} });
    label.dispose();
    playback.value?.dispose();
    renderer.dispose();
  }};
}
