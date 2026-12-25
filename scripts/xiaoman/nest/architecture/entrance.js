import {dressTimber,polished} from '../materials/timber.js';
import {spandrel,frieze,tenon} from './joinery.js';
import * as T from 'three';
import {PI,group,mesh,box,post,ring,batch,surface} from '../core/studio.js';
import {doorZ} from './grid.js';

// The track is outside the plaster and pilasters. Each 92 cm leaf travels
// along its own half of a 3.8 m sill, clear of both lanterns and bridge rails.
export function entrance(scene,m,carving){
  const frame=group(scene,-4.7,0,doorZ);
  frame.rotation.y=-PI/2;
  const leaves=[],pulls=[];
  const paper=m.doorPaper=m.finish(surface(0xf0dfbf,{roughness:.96,emissive:0xffbf73}),
    'washi',.32,.26);
  // Stone threshold under the rail, continuous with the first bridge plank.
  box(frame,m.sill,0,-.071,-.005,4.07,.142,.51,.01);
  // The weather lip faces down onto the stone. Keep both fine beads
  // clear of the slot used by the sliding shoes.
  polished(box(frame,m.oak,0,.021,.121,3.72,.015,.027,.004));
  box(frame,m.oak,0,.01,.115,3.72,.014,.021);
  polished(box(frame,m.wood,0,.024,0,3.87,.048,.21,.008));
  box(frame,m.brass,0,.052,0,3.75,.008,.034);
  box(frame,m.oak,0,2.94,0,4.06,.19,.27,.012);
  frieze(frame,m,carving,2.95,.135,3.91,.155,20);
  // Layer the head casing and lintel outside the 76 mm sliding channel.
  box(frame,m.exterior,0,3.07,.103,4.22,.083,.126,.006);
  box(frame,m.externalOak,0,3.018,.132,4.14,.026,.047);
  for(const s of [-1,1]){
    tenon(frame,m,s*1.895,3.07,.166,.6);
    // Mortised ends of the header and a narrow, burnished sill nosing.
    box(frame,m.externalOak,s*1.894,2.94,.139,.113,.078,.024,.004);
    post(frame,m.oak,s*1.894,2.94,.152,.014,.016,.01,8).rotation.x=PI/2;
    polished(box(frame,m.externalOak,0,.031,s*.105,3.72,.022,.013,.004));
    for(const h of [.243,2.44]){
      box(frame,m.brass,s*1.895,h,.096,.074,.026,.043);
      post(frame,m.brass,s*1.895,h,.12,.006,.008,.009,8).rotation.x=PI/2;
    }
    box(frame,m.exterior,s*1.895,1.505,.094,.063,2.691,.034,.006);
    box(frame,m.sill,s*1.895,.083,.004,.187,.166,.246,.008);
    // The nearest bevel stays outside the traveller at full opening.
    spandrel(frame,m,s*1.864,2.809,.097,-s,.55,.409,.057,true);
    box(frame,m.externalOak,s*1.897,2.39,.105,.092,.046,.045,.004);
    box(frame,m.externalOak,s*1.897,.19,.105,.098,.054,.054,.005);
    box(frame,m.wood,0,2.837,s*.076,3.87,.06,.043,.004);
    box(frame,m.brass,0,2.868,s*.136,3.99,.011,.007);
    box(frame,m.wood,s*.93,1.43,-.134,.137,2.86,.115,.006);
    box(frame,m.oak,s*1.894,1.43,0,.098,2.86,.19,.008);
    box(frame,m.brass,s*1.894,.116,0,.103,.232,.2,.004);
    const leaf=group(scene,-4.7,0,doorZ);
    leaf.name=s<0?'DoorLeft':'DoorRight';
    leaf.rotation.y=-PI/2;
    leaves.push(leaf);
    // Solid edge members surround the recessed paper and carved base.
    const h=2.777,base=.056;
    const y=v=>base+h*(1-v/1536);
    // Pair the two pulls on one through-pin. Both moving rings share
    // the brass draw, both fixed roses share the gold fittings draw.
    const x=-s*.386,pivot=y(963),pull=group(leaf,x,pivot,0);
    pulls.push(pull);
    for(const a of [-1,1])polished(box(leaf,m.oak,a*.444,base+h/2,0,.032,h,.076,.003),true);
    box(leaf,m.oak,0,(y(955)+base)/2,0,.856,y(955)-base,.058);
    for(const a of [-1,1]){
      // Paper sits behind both lattices. Tenons stop at the rails so the
      // slats keep their depth at grazing angles without coplanar faces.
      const top=y(18),bottom=y(939),mid=(top+bottom)/2;
      const sheet=mesh(leaf,new T.PlaneGeometry(.856,top-bottom),paper,0,mid,a*.006);
      if(a<0)sheet.rotation.y=PI;
      const bar=(x,y,w,h)=>box(leaf,m.oak,x,y,a*.021,w,h,.026);
      for(const side of [-1,1]){
        bar(side*.319,mid,.019,top-bottom);
        bar(side*.244,mid,.012,top-bottom);
        for(const dir of [-1,1]){
          bar(side*.378,mid+dir*.528,.099,.019);
          bar(side*.281,mid+dir*.463,.062,.014);
          bar(side*.281,mid+dir*.18,.062,.014);
          bar(side*.378,mid+dir*.105,.099,.018);
        }
        for(const offset of [.164,.569,.644])bar(0,mid+side*offset,.476,.018);
        for(const x of [-.135,0,.135]){
          bar(x,mid+side*.3665,.015,.387);
          bar(x,mid+side*(.653+(top-mid-.653)/2),.015,top-mid-.653);
        }
        bar(side*.154,mid,.018,.31);
        bar(side*.095,mid,.014,.175);
        bar(0,mid+side*.0945,.204,.014);
        bar(side*.124,mid,.044,.012);
        bar(side*.2,mid,.074,.016);
      }
      // The order reverses when seen from the room. Each face is cut
      // separately, with the landscape running across the meeting stiles.
      const panel=a>0?(s<0?34:35):(s>0?32:33);
      carving.insert(leaf,0,.576,a*.0305,.756,.882,panel,a);
      for(const side of [-1,1]){
        polished(box(leaf,m.wood,side*.403,.576,a*.036,.049,1.006,.016,.004),true);
        polished(box(leaf,m.wood,0,.576+side*.472,a*.036,.757,.062,.016,.004),true);
        box(leaf,m.lacquer,side*.376,.576,a*.039,.011,.882,.012,.003);
        box(leaf,m.lacquer,0,.576+side*.436,a*.039,.741,.011,.012,.003);
      }
      for(const [v,b] of [[0,18],[939,976],[1516,1536]]){
        const rail=box(leaf,m.oak,0,(y(v)+y(b))/2,a*.031,.856,y(v)-y(b),.017,.003);
        if(v===939)polished(rail,true);
      }
      // A dark bronze rose, rubbed rim and freely hanging ring. Keep the
      // innermost pull inside the clearance of the recessed door jamb.
      post(leaf,m.gold,x,pivot,a*.045,.034,.034,.007,32).rotation.x=PI/2;
      ring(leaf,m.gold,x,pivot,a*.049,.028,.0016);
      post(leaf,m.gold,x,pivot,a*.052,.009,.012,.014,16).rotation.x=PI/2;
      ring(pull,m.brass,0,-.031,a*.054,.031,.0045);
    }
    dressTimber(leaf);
    batch(leaf);
  }
  dressTimber(frame);
  batch(frame);
  let previous=-1;
  return t=>{
    if(t===previous)return;
    // Smooth the last centimetres, preserving the release and clear times.
    const distance=.914*t*(1+.41*(1-t)*(2*t-1));
    // The loose pull trails acceleration, then overtakes its pivot under
    // braking. Anchor the excursion to travel so paused frames never drift.
    const lag=.19*Math.sin(2*PI*t)*4*t*(1-t)*Math.sign(t-previous);
    pulls[0].rotation.z=lag;
    pulls[1].rotation.z=-lag;
    previous=t;
    m.opening.value=distance/.914;
    leaves[0].position.z=doorZ-(.46+distance);
    leaves[1].position.z=doorZ+(.46+distance);
  };
}
