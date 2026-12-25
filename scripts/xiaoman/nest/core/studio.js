import {timberAttribute} from '../materials/timber.js';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const V=(...v)=>new T.Vector3(...v);
export const {PI,sin,cos}=Math;
export function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
export function group(parent,x=0,y=0,z=0,action){
  const g=new T.Group();
  g.position.set(x,y,z);
  if(action)g.userData.action=action;
  parent.add(g);
  return g;
}
export function surface(color,options={}){
  return new T.MeshStandardMaterial({color,roughness:.76,...options});
}
export function paints(maps){
  const tile=(name,tint,relief,roughness=.78)=>{
    const map=maps[name];
    map.name=name;
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
    return surface(tint,{map,bumpMap:map,bumpScale:relief,roughness});
  };
  return {
    wood:tile('wood',0xffe4cb,.019,.49), oak:tile('wood',0xaf8e76,.02),
    lacquer:tile('wood',0xffc48e,.009,.32), rock:tile('rock',0x8593a3,.27),
    wall:tile('clay',0xcbbaa4,.024), rug:tile('rug',0xd6ad9c,.01),
    tile:tile('clay',0x394053,.03,.39),
    gold:surface(0xc78a45,{metalness:.72,roughness:.33}),
    brass:surface(0x87512d,{metalness:.64,roughness:.46}),
    dark:surface(0x211c20), paper:surface(0xffdfaa),
    pad:tile('clay',0x33445c,.008,.6)
  };
}
export function mesh(parent,geometry,material,x=0,y=0,z=0){
  if(material.userData.timber)timberAttribute(geometry);
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);
  obj.receiveShadow=!material.isMeshBasicMaterial;
  parent.add(obj);
  return obj;
}
export function box(p,m,x,y,z,w,h,d,r=0,segments=2){
  const geometry=r?new RoundedBoxGeometry(w,h,d,segments,r):new T.BoxGeometry(w,h,d);
  // Keep grain density in metres. The long axis follows each plank,
  // including the narrow vertical pillars and the sides of the desk.
  if(m.map?.name==='wood'){
    const {position,uv,normal}=geometry.attributes;
    const start=x*.41+z*.63+y*.19;
    for(let i=0;i<uv.count;i++){
      const side=Math.abs(normal.getX(i))>.7,top=Math.abs(normal.getY(i))>.7;
      const a=side?position.getZ(i):position.getX(i);
      const b=top?position.getZ(i):position.getY(i);
      const vertical=(top?d:h)>(side?d:w);
      uv.setXY(i,(vertical?b:a)/1.85+start,(vertical?a:b)/.96+start);
    }
  }
  if(m.normalMap?.name==='granite'){
    // A jamb base and a bridge footing should show the same size crystals.
    // Use the original box face across the bevel to avoid UV stretching.
    const {position,uv}=geometry.attributes;
    for(let i=0;i<uv.count;i++){
      const face=Math.floor(i*3/uv.count);
      const u=position.getComponent(i,face===0?2:0);
      const v=position.getComponent(i,face===1?2:1);
      uv.setXY(i,(u+x*.83+z*.47)/.73,(v+y+z*.27)/.73);
    }
  }
  if(m.normalMap?.name==='lime'){
    const {position,uv,normal}=geometry.attributes;
    for(let i=0;i<uv.count;i++){
      const side=Math.abs(normal.getX(i))>.7;
      uv.setXY(i,(side?position.getZ(i)+z:position.getX(i)+x)/2.1,(position.getY(i)+y)/2.1);
    }
  }
  return mesh(p,geometry,m,x,y,z);
}
export function post(p,m,x,y,z,top,bottom,h,n=24){
  return mesh(p,new T.CylinderGeometry(top,bottom,h,n),m,x,y,z);
}
export function ring(p,m,x,y,z,r,t,flat=false){
  const o=mesh(p,new T.TorusGeometry(r,t,8,Math.max(32,Math.ceil(88*r))),m,x,y,z);
  if(flat)o.rotation.x=-PI/2;
  return o;
}
export function beam(p,m,a,b,w,d=w){
  const v=V(...a),end=V(...b),c=v.clone().lerp(end,.5);
  const o=box(p,m,...c.toArray(),v.distanceTo(end),w,d);
  o.quaternion.setFromUnitVectors(V(1,0,0),end.sub(v).normalize());
  return o;
}
export function branch(p,m,a,b,r,s,n=7){
  const v=V(...a),end=V(...b),c=v.clone().lerp(end,.5);
  const o=post(p,m,...c.toArray(),s,r,v.distanceTo(end),n);
  o.quaternion.setFromUnitVectors(V(0,1,0),end.sub(v).normalize());
  return o;
}
// Merge only rigid siblings. Articulation, action IDs and depth ordering
// survive, without issuing a draw for each tile, pine needle or lattice bar.
export function batch(root){
  for(const child of root.children)if(child.isGroup)batch(child);
  const groups=new Map();
  for(const o of root.children){
    if(!o.isMesh||o.isSkinnedMesh||o.userData.action||o.material.transparent)continue;
    if(!groups.has(o.material))groups.set(o.material,[]);
    groups.get(o.material).push(o);
  }
  for(const [mat,parts] of groups){
    if(parts.length<2)continue;
    // Retain shared vertices when a single non-indexed carving is
    // batched with many indexed timbers. Never weld UV or normal seams.
    const indexed=parts.some(o=>o.geometry.index);
    const pieces=parts.map(o=>{
      o.updateMatrix();
      const g=o.geometry.clone();
      if(indexed&&!g.index){
        const n=g.attributes.position.count;
        const indices=n>65535?new Uint32Array(n):new Uint16Array(n);
        for(let i=0;i<n;i++)indices[i]=i;
        g.setIndex(new T.BufferAttribute(indices,1));
      }
      return g.applyMatrix4(o.matrix);
    });
    const geometry=mergeGeometries(pieces);
    if(!geometry)throw Error('Incompatible geometry in '+root.name);
    root.remove(...parts);
    const merged=mesh(root,geometry,mat);
    // The whole rigid transform is baked above. The parent is still
    // free to move (door, lantern, desk) without recomposing every part.
    merged.matrixAutoUpdate=false;
    merged.castShadow=parts.some(o=>o.castShadow);
  }
}
export function softMap(){
  // A canvas gradient can acquire RGB noise in nearly transparent
  // texels on WebKit. Use a neutral, unpremultiplied coverage texture:
  // the same profile serves metre-wide halos and the 44 m mist layers.
  const size=128,pixels=new Uint8Array(size*size*4).fill(255);
  for(let i=0;i<size*size;i++){
    const r=Math.hypot(i%size-63.5,Math.floor(i/size)-63.5)/64;
    const alpha=r<.25?1-.36*r/.25:r<.59?.64-.43*(r-.25)/.34:.21*(1-r)/.41;
    pixels[i*4+3]=Math.round(255*Math.max(0,alpha));
  }
  const map=new T.DataTexture(pixels,size,size);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}
export function contact(p,map,x,y,z,w,d,opacity=.67){
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity,color:0x160e16});
  const pad=mesh(p,new T.PlaneGeometry(w,d),mat,x,y,z);
  pad.rotation.x=-PI/2;
  return pad;
}
// Fixed shadows on one surface share the same tint and depth test. Bake
// the falloff strength into each quad, leaving moving paw pads independent.
export function floorShadows(p,map,patches){
  const parts=patches.map(([x,y,z,w,d,opacity=.67])=>{
    const g=new T.PlaneGeometry(w,d).rotateX(-PI/2).translate(x,y,z);
    const rgba=new T.Float32BufferAttribute(new Float32Array(16).fill(1),4);
    for(let i=0;i<4;i++)rgba.setW(i,opacity);
    return g.setAttribute('color',rgba);
  });
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,color:0x160e16,vertexColors:true});
  return mesh(p,mergeGeometries(parts),mat,0,0,0);
}
export function glow(p,map,x,y,z,r,opacity=.38){
  const halo=new T.Sprite(new T.SpriteMaterial({map,opacity,color:0xff9d32,blending:T.AdditiveBlending,depthWrite:false}));
  halo.position.set(x,y,z);halo.scale.setScalar(r);p.add(halo);return halo;
}
