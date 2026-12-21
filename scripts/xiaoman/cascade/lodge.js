import {roof} from './roof.js';
import {footing,bridge} from './structure.js';
import {interior} from './interior.js';
import {entrance} from './entrance.js';
import * as T from 'three';
import {PI,mesh,group,post,box,beam,ring,batch,glow} from './studio.js';

// Metres. The threshold is (-4.5,0,2.8), the cliff faces -Z. The moon
// window is a hole in the wall, not a second view rendered to a texture.
export function lodge(scene,m,soft){
  const house=group(scene),front=group(house),trim=group(house);
  const lights=[];
  const shape=new T.Shape();
  shape.moveTo(-4.5,0);shape.lineTo(4.5,0);shape.lineTo(4.5,4.12);shape.lineTo(-4.5,4.12);
  const aperture=new T.Path();
  aperture.absarc(0,2.17,1.54,0,2*PI,true);
  shape.holes.push(aperture);
  const plaster=new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:false,curveSegments:64});
  const uv=plaster.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/3,uv.getY(i)/3);
  mesh(front,plaster,m.window,0,0,-.08);
  for(const s of [-1,1]){
    for(const [r,t,mat] of [[1.535,.084,m.wood],[1.453,.015,m.gold],[1.639,.023,m.oak]])
      ring(trim,mat,0,2.17,.091*s,r,t);
    for(const x of [1.12,1.32,1.421]){
      box(trim,m.wood,s*x,2.17,0,.034,2*Math.sqrt(1.54**2-x*x),.061);
    }
    for(let k=-3;k<=3;k++){
      const w=Math.sqrt(1.54**2-(k*.22)**2)-1.12;
      box(trim,m.wood,s*(1.12+w/2),2.17+k*.22,0,w,.029,.061);
      if(k<3)box(trim,m.wood,s*1.22,2.28+k*.22,0,.023,.202,.038);
    }
    box(house,m.wood,s*2.44,1.97,.12,.16,4,.18);
    for(const x of [1.92,3.34,4.34]){
      box(trim,m.oak,s*x,2,0,.15,4,.24);
      for(const y of [.38,.54,3.32,3.4])box(trim,m.gold,s*x,y,0,.16,.023,.25);
    }
    for(const y of [.22,.46,3.83,4.1])box(trim,m.wood,0,y,.13*s,9.07,.1,.12);
    for(let i=0;i<10;i++)box(trim,m.wood,0,3.8-i*.029,.2*s,3.53,.022,.03);
    for(const x of [-1.32,1.32])box(trim,m.oak,x,3.68,.227*s,.019,.37,.021);
  }
  // Deep timber reveal, visible when gliding past the round opening.
  const lining=mesh(trim,new T.CylinderGeometry(1.493,1.493,.228,128,1,true),
    m.oak.clone(),0,2.17,0);
  lining.material.side=T.DoubleSide;
  lining.material.normalMap=null;
  lining.rotation.x=PI/2;
  box(house,m.wood,0,.62,.11,4.23,.118,.61,.024);
  box(house,m.oak,0,.494,.11,4,.124,.4);
  box(house,m.oak,0,-.215,3.75,9.53,.36,8.04);

  interior(house,m);
  box(house,m.facade,0,2.04,7.5,9,4.08,.18);
  box(house,m.facade,4.5,2.04,3.75,.2,4.08,7.5);
  // The door jambs sit behind the exterior sliding track.
  for(const [z,w] of [[.94,1.88],[5.61,3.78]])box(house,m.facade,-4.5,2.04,z,.17,4.08,w);
  box(house,m.facade,-4.5,3.48,2.8,.17,1.22,1.86);
  const supports=footing(house,m);
  box(house,m.oak,0,4.12,3.75,9.8,.16,8.25);
  // Tie the exterior casing into the roof, clear of the sliding leaves.
  for(const s of [-1,1]){
    for(const z of [.08,5.01,7.39])box(house,m.wood,4.56*s,2.01,z,.16,4.08,.17);
    for(const y of [.14,3.8,3.98])box(house,m.oak,4.57*s,y,3.75,.164,.126,7.59);
    box(house,m.wood,4.59*s,3.13,2.8,.194,.15,4.52);
  }
  // A low drip course and recessed end bays anchor the plaster at
  // sill level. All trim stays behind the moving screen tracks.
  for(const side of [-1,1]){
    for(const [mid,w] of [[.94,1.88],[5.61,3.78]]){
      for(let j=0;j<Math.round(w/.94);j++){
        const length=w/Math.round(w/.94);
        box(house,m.sill,side*4.56,.115,mid-w/2+(j+.5)*length,.18,.223,length-.006,.008);
      }
      box(house,m.externalOak,side*4.58,.26,mid,.121,.076,w,.006);
    }
    for(const z of [.755,4.825,6.197]){
      box(house,m.exterior,side*4.594,1.994,z,.093,3.42,.114,.006);
      box(house,m.externalOak,side*4.597,.417,z,.102,.232,.143,.008);
      box(house,m.brass,side*4.598,.492,z,.104,.017,.149);
    }
    box(house,m.exterior,side*4.598,3.47,3.75,.099,.081,7.5);
  }
  // The long gallery beam on the valley side bears on the post caps.
  // Keep both sides of the moon opening clear of braces and lanterns.
  box(house,m.externalOak,0,3.664,-.168,9.18,.156,.17,.008);
  for(const side of [-1,1]){
    for(const x of [1.92,3.34,4.34]){
      const axis=side*x;
      box(house,m.exterior,axis,1.954,-.154,.161,3.36,.136,.007);
      box(house,m.sill,axis,.154,-.142,.225,.305,.216,.012);
      box(house,m.externalOak,axis,.315,-.161,.206,.072,.177,.005);
      box(house,m.externalOak,axis,3.536,-.169,.26,.105,.176,.006);
      for(const dir of [-1,1]){
        if((x<2&&dir<0)||(x>4&&dir>0))continue;
        beam(house,m.exterior,[axis,3.147,-.16],[axis+dir*side*.39,3.612,-.16],.085,.092);
      }
    }
    // A weathered stone toe and a projecting cap shed water clear
    // of the plaster at both ends of the entrance elevation.
    for(const z of [.08,5.01,7.39]){
      box(house,m.sill,side*4.585,.168,z,.237,.327,.242,.013);
      box(house,m.externalOak,side*4.585,.353,z,.219,.052,.226,.005);
      box(house,m.exterior,side*4.611,3.67,z,.176,.124,.288,.006);
    }
  }
  const tiles=roof(house,m),walk=bridge(house,m);
  for(const [x,y,z] of [[-5.018,2.32,1.52],[-5.018,2.32,4.08],[3,3.12,-.45],[-3,3.12,-.45],[2.65,2.69,5.58]]){
    post(house,m.oak,x,(y+4)/2,z,.014,.014,4-y);
    post(house,m.bulb,x,y,z,.126,.126,.39,12);
    for(const a of [-1,1])post(house,m.wood,x,y+a*.219,z,.169,.169,.049,8);
    for(let i=0;i<8;i++)box(house,m.oak,x+.128*Math.cos(i*PI/4),y,z+.128*Math.sin(i*PI/4),.013,.42,.013);
    lights.push(glow(house,soft,x,y,z,1.22,.29));
  }
  const lantern=new T.PointLight(0xffbb77,2.8,4.1);
  lantern.position.set(-4.02,2.31,2.44);house.add(lantern);
  batch(house);
  house.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=true});
  const slide=entrance(scene,m);
  return {slide,light(camera,warm){
    // The roof skin and bridge are fully occluded behind the ceiling and
    // closed wall. Keep the eave lining visible through the moon window.
    // Render both during the shadow bake, even on a direct room visit.
    const {x,z}=camera.position;
    const behindWall=!warm&&x>-3.2&&z>.9;
    tiles.visible=walk.visible=supports.visible=!behindWall;
    const lit=m.weather.y;
    lantern.intensity=.15+lit*2.4;
    m.bulb.color.setRGB(.52+lit*.99,.42+lit*.59,.26+lit*.23);
    for(const lamp of lights)lamp.material.opacity=.028+lit*.42;
    m.doorPaper.emissiveIntensity=.024+.39*lit;
    m.transom.emissiveIntensity=.032+.28*lit;
  }};
}
