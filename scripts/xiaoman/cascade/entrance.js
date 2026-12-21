import * as T from 'three';
import {PI,group,mesh,box,branch,ring,batch,surface} from './studio.js';

// The track is outside the plaster and pilasters. Each 92 cm leaf travels
// along its own half of a 3.8 m sill, clear of both lanterns and bridge rails.
export function entrance(scene,m){
  const frame=group(scene,-4.7,0,2.8);
  frame.rotation.y=-PI/2;
  const leaves=[];
  const paper=m.doorPaper=m.finish(surface(0xf0dfbf,{roughness:.96,emissive:0xffbf73}),
    'washi',.32,.26);
  const timber=surface(0xf6e6da,{map:m.doors,bumpMap:m.doors,bumpScale:.009,roughness:.5});
  // Stone threshold under the rail, continuous with the first bridge plank.
  box(frame,m.oak,0,-.071,-.005,4.07,.142,.51,.01);
  box(frame,m.wood,0,.024,0,3.87,.048,.21,.008);
  box(frame,m.brass,0,.052,0,3.75,.008,.034);
  box(frame,m.oak,0,2.94,0,4.06,.19,.27,.012);
  // Layer the head casing and lintel outside the 76 mm sliding channel.
  box(frame,m.exterior,0,3.07,.103,4.22,.083,.126,.006);
  box(frame,m.externalOak,0,3.018,.132,4.14,.026,.047);
  for(const s of [-1,1]){
    box(frame,m.exterior,s*1.895,1.505,.094,.063,2.691,.034,.006);
    box(frame,m.sill,s*1.895,.083,.004,.187,.166,.246,.008);
    // Recessed spandrel cut from a single board, proud of the sliding
    // leaves but below the projecting lip of the lintel.
    const corner=new T.Shape();
    corner.moveTo(0,0);corner.lineTo(.51,0);corner.lineTo(.51,-.044);
    corner.quadraticCurveTo(.46,-.09,.361,-.091);
    corner.bezierCurveTo(.35,-.156,.161,-.113,.131,-.26);
    corner.bezierCurveTo(.123,-.33,.074,-.39,.045,-.39);
    corner.lineTo(0,-.39);corner.closePath();
    const cut=new T.ExtrudeGeometry(corner,{depth:.047,curveSegments:8,
      bevelSegments:2,bevelSize:.004,bevelThickness:.004});
    const bracket=mesh(frame,cut,m.exterior,s*1.86,2.796,.061);
    // Bake the mirrored profile without reversing winding in batch().
    if(s>0){
      bracket.rotation.y=PI; bracket.position.z+=.047;
    }
    for(const [u,v] of [[.084,.081],[.087,.207],[.265,.048]]){
      const x=s*(1.86-u),y=2.796-v;
      branch(frame,m.brass,[x,y,.111],[x,y,.119],.014,.01,12);
    }
    box(frame,m.externalOak,s*1.897,2.39,.105,.092,.046,.045,.004);
    box(frame,m.externalOak,s*1.897,.19,.105,.098,.054,.054,.005);
    box(frame,m.wood,0,2.837,s*.076,3.87,.06,.043,.004);
    box(frame,m.brass,0,2.868,s*.136,3.99,.011,.007);
    box(frame,m.wood,s*.93,1.43,-.134,.137,2.86,.115,.006);
    box(frame,m.oak,s*1.894,1.43,0,.098,2.86,.19,.008);
    box(frame,m.brass,s*1.894,.116,0,.103,.232,.2,.004);
    const leaf=group(scene,-4.7,0,2.8);
    leaf.name=s<0?'DoorLeft':'DoorRight';
    leaf.rotation.y=-PI/2;
    leaves.push(leaf);
    // Solid edge members surround the recessed paper and carved base.
    const h=2.777,w=.92,base=.056;
    const y=v=>base+h*(1-v/1536);
    for(const a of [-1,1])box(leaf,m.oak,a*.444,base+h/2,0,.032,h,.076,.003);
    box(leaf,m.oak,0,(y(955)+base)/2,0,.856,y(955)-base,.058);
    for(const a of [-1,1]){
      // Paired faces keep the finger pulls at the meeting edges indoors too.
      function face(left,top,right,bottom,depth,material){
        const geo=new T.PlaneGeometry(w*(right-left)/512,h*(bottom-top)/1536);
        const uv=geo.attributes.uv;
        for(let i=0;i<uv.count;i++){
          const t=a>0?uv.getX(i):1-uv.getX(i);
          uv.setXY(i,((s<0?0:512)+left+(right-left)*t)/1024,1-(bottom-(bottom-top)*uv.getY(i))/1536);
        }
        const p=mesh(leaf,geo,material,w*((left+right)/1024-.5),(y(top)+y(bottom))/2,a*depth);
        if(a<0)p.rotation.y=PI;
      }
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
      face(0,950,512,1536,.031,timber);
      // Recessed lower panel, fine bead on the raised lip of the carving.
      for(const side of [-1,1]){
        box(leaf,m.wood,side*.389,.576,a*.036,.022,.922,.014);
        box(leaf,m.wood,0,.576+side*.45,a*.036,.758,.022,.014);
      }
      for(const x of [0,494])face(x,0,x+18,1536,.039,timber);
      for(const [v,b] of [[0,18],[939,976],[1516,1536]]){
        const cy=(y(v)+y(b))/2;
        box(leaf,m.oak,0,cy,a*.031,.856,y(v)-y(b),.017);
        face(18,v,494,b,.04,timber);
      }
      box(leaf,m.brass,-s*.386,y(968),a*.045,.065,.08,.009,.004);
      box(leaf,m.gold,-s*.386,y(960),a*.054,.022,.018,.014,.004);
      ring(leaf,m.gold,-s*.386,y(978),a*.057,.032,.004);
    }
    batch(leaf);
  }
  batch(frame);
  return t=>{
    // Smooth the last centimetres, preserving the release and clear times.
    const distance=.914*t*(1+.36*(1-t)*(2*t-1));
    m.opening.value=distance/.914;
    leaves[0].position.z=2.8-(.46+distance);
    leaves[1].position.z=2.8+(.46+distance);
  };
}
