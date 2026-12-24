import {MathUtils} from 'three';
import {PI,group,post,box,batch} from '../core/studio.js';
import {dressTimber} from '../materials/timber.js';

// The outer pair hangs clear of the carved rim. The central 1.76 m
// stays open even in driving rain, including during the window flight.
export function reedBlinds(scene,trim,m){
  const head=3.56,z=-.336,pitch=.021,rows=96;
  const mat=group(scene,0,head,z),hem=group(scene,0,head,z),ties=group(scene,0,head,z);
  mat.name='Reed screens';
  hem.name='Reed rollers';
  // Split bamboo has a paler, yellower skin than the heartwood
  // around it. Reuse the timber maps and shader for the fine fibres.
  const reed=m.finish(m.wood.clone(),'elm',.24,.19);
  reed.color.setRGB(1.34,1.62,1.08);
  reed.roughness=.76;
  reed.emissive.setHex(0x916630);
  function spindle(parent,stock,x,y,depth,length,r){
    post(parent,stock,x,y,depth,r,r,length,14).rotation.z=PI/2;
  }
  // Inside, a narrow woven valance ends in a bound bamboo rod.
  for(let i=0;i<10;i++)box(trim,m.wood,0,3.773-i*.024,.207,3.51,.022,.029);
  spindle(trim,m.wood,0,3.538,.21,3.61,.032);
  for(const sign of [-1,1]){
    const x=sign*1.307;
    box(trim,m.oak,sign*1.32,3.67,.226,.024,.36,.029);
    spindle(trim,m.brass,sign*1.76,3.538,.21,.052,.035);
    for(const y of [3.513,3.529])spindle(trim,m.oak,sign*1.32,y,.213,.047,.035);
    // Head rail fixed to the underside of the exterior frieze.
    box(trim,m.wood,x,head+.026,z,.91,.07,.092);
    spindle(hem,m.wood,x,0,0,.906,.042);
    for(const d of [-1,1]){
      const cord=x+d*.323;
      spindle(hem,m.wood,cord,0,0,.022,.045);
      box(ties,m.oak,cord,-.5,0,.012,1,.031);
      box(trim,m.oak,cord,head+.052,z+.047,.032,.114,.117);
    }
  }
  // Row-major batching permits unwinding without scaling the weave,
  // rebuilding meshes or sending new vertex data during weather changes.
  // Meet at a dark seam instead of leaving subpixel slits that sparkle
  // against the waterfall when the camera moves through the window.
  for(let i=0;i<rows;i++)for(const side of [-1,1])
    box(mat,reed,side*1.307,-(i+.5)*pitch,0,.854,pitch,.018);
  for(const part of [mat,hem,ties]){
    dressTimber(part);
    batch(part);
  }
  const g=mat.children[0].geometry;
  const {position,timber}=g.attributes;
  for(let i=0;i<position.count;i++){
    const v=-position.getY(i)/pitch;
    const strip=Math.floor(i*rows/position.count);
    timber.setW(i,.09+.54*(v-strip));
  }
  const row=g.index.count/rows;
  let drop;
  return (dt,wind)=>{
    // Unroll farther in driving rain. Leave more sky exposed in snow
    // and keep surface frost (w <= .32) from lowering the blinds.
    const rain=MathUtils.smoothstep(m.weather.z,.32,.98);
    const snow=MathUtils.smoothstep(m.weather.w,.36,.97);
    reed.emissiveIntensity=m.weather.x*(.22-.09*rain+.06*snow);
    const goal=.058+Math.max(rain*(1.53+.31*Math.min(1,Math.abs(wind))),.78*snow);
    drop=drop==null?goal:MathUtils.lerp(drop,goal,1-Math.exp(-dt*2.3));
    g.setDrawRange(0,row*Math.ceil(drop/pitch));
    ties.scale.y=drop;
    hem.position.y=head-drop;
    m.blindHeight.value=hem.position.y;
  };
}
