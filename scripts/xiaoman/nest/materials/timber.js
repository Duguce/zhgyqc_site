import * as T from 'three';
import {doorZ} from '../architecture/grid.js';

// Bark-to-heart variation, end grain, polished arris and occlusion. Keep
// the four channels in one word per vertex, including after static batching.
// Neutral values leave the furniture on its original finish.
export function timberAttribute(g){
  if(!g.hasAttribute('timber')){
    g.setAttribute('timber',new T.BufferAttribute(new Int8Array(g.attributes.position.count*4),4,true));
  }
}

// Mark only the members touched by hand or foot. Negative values of
// the cavity channel are reserved for these surfaces, even after batching.
export function polished(piece,handle=false){
  piece.geometry.userData.contact=handle?-1:-.5;
  return piece;
}

export function timberSeed(x,y,z){
  return 5.3*Math.sin(17.37*x+7.1*y+2.17*z);
}

function sawn(g,seed,tone,y){
  const {width:w,height:h,depth:d,radius}=g.parameters;
  const {position,uv,normal,timber}=g.attributes;
  const axis=h>=Math.max(w,d)?1:d>w?2:0;
  const a=(axis+1)%3,b=(axis+2)%3;
  const section=[w,h,d];
  const size=Math.min(section[a],section[b]);
  // Reserve the negative range for long cuts on posts and interior beams.
  // The slot is constant over each face, even after merging by material.
  const post=axis===1&&h>2.6&&size>.08;
  const beam=axis!==1&&y>3.5&&size>=.1&&Math.max(w,d)>1.5;
  const contact=g.userData.contact||0;
  const wear=radius?Math.min(1,180*radius):0;
  for(let i=0;i<uv.count;i++){
    // BoxGeometry and RoundedBoxGeometry are built in six face groups.
    // Use one cut per face. Switching axes by normal in a bevel stretches
    // the fibres all the way across the triangle.
    const face=Math.floor(3*i/uv.count);
    const u=position.getComponent(i,axis);
    const v=position.getComponent(i,a),q=position.getComponent(i,b);
    const end=face===axis;
    if(end){
      uv.setXY(i,.5+v+.13*size*tone,.5+q-.23*size);
    }else{
      // Adjacent faces meet along the same growth layer at each corner.
      uv.setXY(i,seed+u/1.85,.61*seed+(v+.83*q)/.96);
    }
    const bevel=1-Math.abs(normal.getComponent(i,face));
    timber.setXYZW(i,tone,end?1:post?-1:beam?-.33:0,wear*Math.min(1,4*bevel),contact);
  }
}

function turned(g,seed,tone){
  const {radiusTop,radiusBottom}=g.parameters;
  const {position,uv,normal,timber}=g.attributes;
  const r=Math.max(radiusTop,radiusBottom);
  for(let i=0;i<uv.count;i++){
    const end=Math.abs(normal.getY(i))>.99;
    if(end)uv.setXY(i,.5+position.getX(i)+.17*r*tone,.5+position.getZ(i)-.27*r);
    else uv.setXY(i,seed+position.getY(i)/1.85,seed*.61+(position.getX(i)+.8*position.getZ(i))/.96);
    timber.setXYZW(i,tone,end?1:0,0,end?0:.12);
  }
}

// Use the assembled location, before merging. Matching members on opposite
// walls retain their own stock even when other bays are added or removed.
export function dressTimber(root){
  root.traverse(o=>{
    const g=o.geometry;
    if(!g?.hasAttribute('timber')||g.userData.handCut)return;
    const {x,y,z}=o.position;
    const seed=timberSeed(x,y,z);
    const tone=Math.sin(4.33*seed);
    if(g.type==='BoxGeometry'||g.type==='RoundedBoxGeometry')sawn(g,seed,tone,o.material.userData.interior?y:0);
    else if(g.type==='CylinderGeometry')turned(g,seed,tone);
  });
}

// The saw marks are resolved in metres. Suppress rings before they reach
// the pixel pitch, particularly on the distant row of flying rafters.
export const woodSurface=`
  float polish=0.;
  if(woodcut.w<0.){
    // Follow the two sliding leaves, including the last few millimetres
    // of travel. The bright crescent is just below the bronze ring.
    float handle=abs(housePos.z-${doorZ})-(.074+.914*opening);
    vec2 delta=vec2(handle,housePos.y-1.045)*vec2(10.,8.);
    float palm=1.-smoothstep(.18,1.08,length(delta)+patina*.41);
    float path=1.-smoothstep(.22,.87,abs(housePos.z-${doorZ})+patina*.23);
    float tread=housePos.y<.1?path:1.-smoothstep(.024,.069,abs(housePos.y-.83));
    // Two soft rests on the inner sill, worn on the lip facing the room.
    if(housePos.y>.5&&housePos.y<.7)
      tread=smoothstep(.24,.41,housePos.z)*(1.-smoothstep(.06,.44,abs(abs(housePos.x)-.47)+.19*patina));
    tread*=.89+.11*cos(17.*vMapUv.x+4.*patina);
    polish=woodcut.w<-.75?palm:tread*(.43+.57*max(0.,upNormal.y));
    polish*=smoothstep(-.35,.28,patina+.16);
  }
  float rubbed=woodcut.z*clamp(.88+patina*1.18+.12*woodcut.x,.44,1.);
  float pore=max(0.,woodcut.w);
  float endFace=max(0.,woodcut.y);
  float layer=woodcut.x;
  vec2 cutPos=vMapUv-.5;
  float radius=length(cutPos*vec2(.92,1.04));
  float filterWidth=fwidth(radius);
  float pitch=fwidth(vMapUv.y);
  if(woodcut.y<-.5){
    // A seasoning split follows the grain. Taper both ends and filter it
    // out before the split falls below a pixel in a distant view.
    float cut=fract(vMapUv.y*4.7+.024*patina+.27*layer)-.5;
    float taper=smoothstep(.11,.84,sin(vMapUv.x*(8.+1.3*layer)+layer)+.38*patina);
    float split=taper*(1.-smoothstep(.002,.011+pitch,abs(cut)))*(1.-smoothstep(.002,.012,pitch));
    float heel=1.-smoothstep(.21,.54,housePos.y+.28*patina+.048*layer);
    pore+=.86*split+.46*heel;
    pores.y-=.046*split*sign(cut);
  }
  if(endFace>.5){
    float line=radius*850.+patina*2.4+1.1*sin(71.*cutPos.x+49.*cutPos.y);
    float rings=(.67*cos(line)+.33*cos(1.98*line))*(1.-smoothstep(.001,.004,filterWidth));
    float average=dot(diffuseColor.rgb,vec3(.26,.65,.09));
    diffuseColor.rgb=mix(diffuseColor.rgb,average*vec3(1.86,.72,.37),.42);
    diffuseColor.rgb*=.83+.16*rings+.12*patina;
  }
  diffuseColor.rgb*=1.+vec3(.097,.076,.056)*layer+vec3(.28,.216,.14)*rubbed-.51*pore;
  diffuseColor.rgb*=1.+polish*vec3(.49,.37,.21);
  roughnessFactor=clamp(roughnessFactor+.115*endFace-.145*rubbed+.18*pore-.24*polish,.26,.94);
`;
