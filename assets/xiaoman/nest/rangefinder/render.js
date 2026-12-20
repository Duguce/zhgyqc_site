import { finishes, vertexShader, fragmentShader, lettering } from './optics.js';

// A single orthographic rig for the desk and the hand-held view. No lights
// or textures are requested from external hosts.
export async function rig(canvas,room,signal) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!gl) throw new Error('WebGL 2 unavailable');
  const shared=room.cameraStage?.engine ?? room.querySelector('#resident')?.shadowRoot?.companionEngine;
  const standalone=()=>import(new URL(ENGINE,location.href).href);
  const [T,controls,file]=await Promise.all([
    shared ? shared.catch(standalone) : standalone(),
    import(new URL(CONTROLS,location.href).href),
    room.cameraStage?.file ?? fetch(MODEL,{signal}).then(response=>{
      if (!response.ok) throw new Error('Model unavailable');
      return response.arrayBuffer();
    })
  ]);
  if (signal.aborted) throw new Error('Inspection cancelled');
  const {scene:body}=await new T.GLTFLoader().parseAsync(file,'');
  const scene=new T.Scene();
  scene.add(body);
  const camera=new T.OrthographicCamera(-72,72,72,-72,1,600);
  camera.position.z=300;
  const renderer=new T.WebGLRenderer({context:gl,canvas,alpha:true,antialias:true});
  const probe=new T.Raycaster();
  let shutter;
  const rings = new T.Vector3();
  const caps = new Map();
  function pick(u,v,touch) {
    probe.setFromCamera({x:2*u-1,y:1-2*v},camera);
    const hit = probe.intersectObject(body,true)[0];
    // Grow the release into empty space only, never through a dial.
    if (!hit && touch && shutter) {
      const at = new T.Vector3(-55,42,-5).applyMatrix4(shutter.matrixWorld).project(camera);
      const distance = Math.hypot(2*u-1-at.x,1-2*v-at.y)*canvas.clientWidth/2;
      if (distance<22 && body.matrixWorld.elements[6]>0) return {part:'shutter'};
    }
    if (!hit) return;
    const p = body.worldToLocal(hit.point);
    if (hit.object === shutter || (touch && p.x < -50 && p.y>34 && p.z<1)) return {part:'shutter'};
    if (p.y>38 && p.x < -3 && p.x>=-50 && Math.abs(p.z+2)<11)
      return {part:p.x < -27 ? 'ev' : 'speed'};
    if (p.z>32 && Math.hypot(p.x-10,p.y+6)>23) return {part:'aperture'};
    if (p.z < -16.8) {
      if (Math.abs(p.x-43)<(touch?14:11) && Math.abs(p.y-26.4)<(touch?10:8))
        return {part:'ocular',u,v};
      const x = -p.x-40, y = p.y+9;
      const r = Math.hypot(x,y);
      if (r <= 5) return {part:'ok'};
      if (r <= 10.5) return {part:'wheel',x};
      for (const [part,mesh] of caps) {
        const c = mesh.material.uniforms.cap.value;
        if (Math.hypot(p.x-c.x,p.y-c.y) < (touch ? 7 : 5.6)) return {part};
      }
      if (hit.object.name === 'display') return {part:'display',u:.5-(p.x-12)/70,v:.5-(p.y+9.5)/40};
    }
    return {part:'body'};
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
  const playback={value:null}, powered={value:false}, wheel={value:0};
  function preview(image) {
    if (image && playback.value?.image === image) { playback.value.needsUpdate=true; return; }
    playback.value?.dispose();
    playback.value = image ? new T.CanvasTexture(image) : null;
    if (image) playback.value.anisotropy=label.anisotropy;
    powered.value = !!image;
  }
  const clay=PREVIEW && new URLSearchParams(location.search).get('camera')==='clay';
  const pupil={value:.4375}, travel={value:0};
  const shader=fragmentShader.replace('/* element */',controls.elementShader);
  const rotors=[];
  body.traverse(mesh=>{
    if (!mesh.isMesh) return;
    if (mesh.name==="shutter") shutter=mesh;
    // Vertices are in body coordinates. Offset the translated pivot after
    // rotation so the knurl, cap, decal and hit surface turn as one.
    const [part,finishName]=mesh.name.split('_');
    if (finishName) {
      const lens=part==='aperture' || part==='focus', ev=part==='ev';
      const pivot=new T.Vector3(lens?10:ev?-40:-14,lens?-6:0,lens?0:-2);
      rotors.push(()=>{
        if (lens) mesh.rotation.z=part==='focus' ? -.76*travel.value : rings.z*Math.PI/4;
        else mesh.rotation.y=(ev?rings.x:rings.y)*Math.PI*2/13;
        mesh.position.copy(pivot).applyQuaternion(mesh.quaternion).negate().add(pivot);
      });
    }
    const finish=finishes.indexOf(mesh.material.name);
    const cap = new T.Vector3();
    const i = ['album','project','back','info','ok'].indexOf(mesh.name);
    if (i >= 0) {
      mesh.geometry.computeBoundingBox();
      mesh.geometry.boundingBox.getCenter(cap);
      cap.z = i+1;
      caps.set(mesh.name,mesh);
    }
    mesh.material.dispose();
    mesh.material=new T.ShaderMaterial({vertexShader,fragmentShader:shader,uniforms:{pupil,travel,
      finish:{value:finish},sky:{value:sky},light:{value:light},label:{value:label},clay:{value:clay},
      playback,powered,wheel,rings:{value:rings},cap:{value:cap},shine:{value:0}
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
    for (const turn of rotors) turn();
    light.x=exposure*(level+(1-level)*lift);
    body.rotation.set(pitch,yaw,0,'XYZ');
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  // The 3D desk has its own model, so no snapshot uploads the inspection
  // geometry before the first lift. Warm it while the room is still covered.
  if (room.cameraStage) {
    illuminate();
    size(16);
    draw(0,.12,1,0);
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
    if (gl.isContextLost()) throw new Error('Context lost');
    const dest=plate.getContext('2d',{willReadFrequently:true});
    plate.width=canvas.width;
    plate.height=Math.round(plate.width*280/390);
    dest.drawImage(canvas,0,(canvas.height-plate.height)/2,plate.width,plate.height,
      0,0,plate.width,plate.height);
    if (!cached && !dest.getImageData(plate.width>>1,plate.height>>1,1,1).data[3])
      throw new Error('No rendered frame');
    cached=key;
  }
  return {controls,caps,shutter,rings,pupil,travel,draw,pick,dial,preview,size,snapshot,illuminate,dispose(){
    body.traverse(mesh=>{ if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();} });
    label.dispose();
    playback.value?.dispose();
    renderer.dispose();
  }};
}
