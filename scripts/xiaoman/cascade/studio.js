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
    pad:tile('clay',0x33445c,.008,.6),
    bulb:new T.MeshBasicMaterial({color:0xffdb8c})
  };
}
export function mesh(parent,geometry,material,x=0,y=0,z=0){
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);
  obj.receiveShadow=!material.isMeshBasicMaterial;
  parent.add(obj);
  return obj;
}
export function box(p,m,x,y,z,w,h,d,r=0){
  const geometry=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d);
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
    const indexed=parts.every(o=>o.geometry.index);
    const pieces=parts.map(o=>{
      o.updateMatrix();
      const g=(!indexed&&o.geometry.index)?o.geometry.toNonIndexed():o.geometry.clone();
      return g.applyMatrix4(o.matrix);
    });
    const geometry=mergeGeometries(pieces);
    if(!geometry)throw Error('Incompatible geometry in '+root.name);
    root.remove(...parts);
    const merged=mesh(root,geometry,mat);
    merged.castShadow=parts.some(o=>o.castShadow);
  }
}
export function softMap(){
  const c=document.createElement('canvas');
  c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [k,a] of [[0,1],[.25,.64],[.59,.21],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
export function contact(p,map,x,y,z,w,d,opacity=.67){
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity,color:0x160e16});
  const pad=mesh(p,new T.PlaneGeometry(w,d),mat,x,y,z);
  pad.rotation.x=-PI/2;
  return pad;
}
export function glow(p,map,x,y,z,r,opacity=.38){
  const halo=new T.Sprite(new T.SpriteMaterial({map,opacity,color:0xff9d32,blending:T.AdditiveBlending,depthWrite:false}));
  halo.position.set(x,y,z);halo.scale.setScalar(r);p.add(halo);return halo;
}
