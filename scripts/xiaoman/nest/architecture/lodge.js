import {dressTimber} from '../materials/timber.js';
import {elevation,spandrel,frieze} from './joinery.js';
import {carvings} from '../materials/carving.js';
import {roof} from './roof.js';
import {footing,bridge} from './structure.js';
import {interior} from '../interior/interior.js';
import {entrance} from './entrance.js';
import * as T from 'three';
import {PI,mesh,group,post,box,ring,batch,glow} from '../core/studio.js';

// Metres. The threshold is (-4.5,0,2.8), the cliff faces -Z. The moon
// window is a hole in the wall, not a second view rendered to a texture.
export function lodge(scene,m,soft,maps){
  const carving=carvings(m,maps);
  const house=group(scene),front=group(house),trim=group(house);
  const lights=[],pendants=[];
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
    // Stepped timber reveal, with a narrow fillet of worn bronze.
    for(const [r,t,z,mat] of [[1.536,.078,.091,m.wood],[1.454,.012,.113,m.brass],
      [1.47,.023,.125,m.wood],[1.498,.01,.164,m.oak],[1.582,.01,.164,m.oak],
      [1.63,.027,.091,m.oak]]){
      const {uv}=ring(trim,mat,0,2.17,z*s,r,t).geometry.attributes;
      for(let i=0;i<uv.count;i++)uv.setXY(i,5*uv.getX(i),r+uv.getY(i)*2*PI*t);
    }
    carving.clouds(trim,s);
    for(const x of [1.12,1.32,1.421]){
      box(trim,m.wood,s*x,2.17,0,.034,2*Math.sqrt(1.54**2-x*x),.061);
    }
    for(let k=-3;k<=3;k++){
      const w=Math.sqrt(1.54**2-(k*.22)**2)-1.12;
      box(trim,m.wood,s*(1.12+w/2),2.17+k*.22,0,w,.029,.061);
      if(k<3){
        const y=2.28+k*.22,dir=k%2===0?1:-1;
        box(trim,m.wood,s*1.22,y+dir*.022,0,.019,.147,.04);
        box(trim,m.wood,s*(1.22-dir*.037),y-dir*.06,0,.093,.017,.041);
      }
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
    m.finish(m.oak.clone(),'elm',.47,.32),0,2.17,0);
  lining.material.side=T.DoubleSide;
  // Wrap six complete repeats around the reveal, matching the cloud band.
  lining.geometry.userData.handCut=true;
  const band=lining.geometry.attributes.uv;
  for(let i=0;i<band.count;i++)band.setXY(i,band.getX(i)*6,.49+.228*band.getY(i));
  lining.rotation.x=PI/2;
  box(house,m.wood,0,.62,.11,4.23,.118,.61,.024);
  box(house,m.oak,0,.494,.11,4,.124,.4);
  // The raised sill ends in a pair of inward-facing cloud scrolls.
  for(let i=-7;i<=7;i++){
    carving.insert(house,i*.264,.494,.312,.264,.102,Math.abs(i)===7?31:30,1,i<0);
  }
  box(house,m.oak,0,-.215,3.75,9.53,.36,8.04);

  interior(house,m,carving);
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
  elevation(house,0,0,-.253,PI,b=>{
    frieze(b,m,carving,3.664,0,8.993,.139,27);
    for(const sign of [-1,1]){
      for(const x of [1.92,3.34,4.34]){
        for(const dir of [-1,1]){
          if((x<2&&dir<0)||(x>4&&dir>0))continue;
          spandrel(b,m,sign*(x+dir*.078),3.59,-.079,sign*dir,
            x+dir*.5>3.34?.36:.48,.363,.117,true);
        }
      }
    }
  });
  for(const side of [-1,1]){
    for(const x of [1.92,3.34,4.34]){
      const axis=side*x;
      box(house,m.exterior,axis,1.954,-.154,.161,3.36,.136,.007);
      box(house,m.sill,axis,.154,-.142,.225,.305,.216,.012);
      box(house,m.sill,axis,.034,-.142,.28,.068,.268,.009);
      box(house,m.sill,axis,.291,-.142,.253,.042,.239,.006);
      box(house,m.exterior,axis,.329,-.142,.189,.036,.17,.005);
      box(house,m.externalOak,axis,.315,-.161,.206,.072,.177,.005);
      box(house,m.externalOak,axis,3.536,-.169,.26,.105,.176,.006);
      box(house,m.lacquer,axis,3.472,-.17,.204,.036,.157);
    }
    // A weathered stone toe and a projecting cap shed water clear
    // of the plaster at both ends of the entrance elevation.
    for(const z of [.08,5.01,7.39]){
      box(house,m.sill,side*4.585,.168,z,.237,.327,.242,.013);
      box(house,m.externalOak,side*4.585,.353,z,.219,.052,.226,.005);
      box(house,m.exterior,side*4.611,3.67,z,.176,.124,.288,.006);
    }
  }
  const tiles=roof(house,m,carving),walk=bridge(house,m);
  for(const [x,y,z] of [[-5.018,2.32,1.52],[-5.018,2.32,4.08],[3,3.12,-.45],[-3,3.12,-.45],[2.65,2.69,5.58]]){
    // Seat the chains under the gable tie, projecting eave and crossbeam.
    const hook=x<-4?4.016:z<0?4.04:3.681;
    if(z<0)box(house,m.externalOak,x,4.092,-.425,.156,.104,.31,.006);
    const frame=group(house,x,hook,z),drop=y-hook;
    if(z<0||x< -4)pendants.push(frame);
    post(frame,m.oak,0,drop/2,0,.014,.014,-drop);
    post(house,m.brass,x,hook-.012,z,.044,.026,.026,12);
    post(frame,m.bulb,0,drop,0,.126,.126,.39,12);
    for(const a of [-1,1])post(frame,m.wood,0,drop+a*.219,0,.169,.169,.049,8);
    for(let i=0;i<8;i++)box(frame,m.oak,.128*Math.cos(i*PI/4),drop,.128*Math.sin(i*PI/4),.013,.42,.013);
    lights.push(glow(frame,soft,0,drop,0,1.22,.29));
  }
  const lantern=new T.PointLight(0xffbb77,2.8,4.1);
  lantern.position.set(-4.02,2.31,2.44);house.add(lantern);
  dressTimber(house);
  batch(house);
  house.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=true});
  const slide=entrance(scene,m,carving);
  return {slide,light(camera,warm,t,wind){
    // The roof skin and bridge are fully occluded behind the ceiling and
    // closed wall. Keep the eave lining visible through the moon window.
    // Render both during the shadow bake, even on a direct room visit.
    const {x,z}=camera.position;
    const behindWall=!warm&&x>-3.2&&z>.9;
    tiles.visible=walk.visible=supports.visible=!behindWall;
    // Turn around the fixed hook, keeping the halo and frame together.
    // The room lantern stays still. The eave pair is visible through the
    // opening from oblique viewpoints, so only cull the gallery pair.
    for(let i=0;i<pendants.length;i++){
      const frame=pendants[i];
      frame.visible=i>=2||!behindWall;
      const angle=.019*wind+.008*Math.sin(t*(i<2?2.4:3.15)+i*.84)*Math.abs(wind);
      frame.rotation.set(angle*.37,0,angle);
    }
    const lit=m.weather.y;
    lantern.intensity=.15+lit*2.4;
    m.bulb.color.setRGB(.52+lit*.99,.42+lit*.59,.26+lit*.23);
    for(const lamp of lights)lamp.material.opacity=.028+lit*.42;
    m.doorPaper.emissiveIntensity=.024+.39*lit;
    m.transom.emissiveIntensity=.032+.28*lit;
  }};
}
