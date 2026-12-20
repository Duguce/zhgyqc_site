import {interior} from './interior.js';
import {entrance} from './entrance.js';
import * as T from 'three';
import {PI,mesh,group,post,beam,box,ring,batch,glow,random} from './studio.js';

// Metres. The threshold is (-4.5,0,2.8), the cliff faces -Z. The moon
// window is a hole in the wall, not a second view rendered to a texture.
export function lodge(scene,m,soft){
  const house=group(scene),front=group(house),trim=group(house);
  const rand=random(90);
  const shape=new T.Shape();
  shape.moveTo(-4.5,0);shape.lineTo(4.5,0);shape.lineTo(4.5,4.12);shape.lineTo(-4.5,4.12);
  const aperture=new T.Path();
  aperture.absarc(0,2.17,1.54,0,2*PI,true);
  shape.holes.push(aperture);
  const plaster=new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:false,curveSegments:64});
  const uv=plaster.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/3,uv.getY(i)/3);
  mesh(front,plaster,m.wall,0,0,-.08);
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
  box(house,m.wood,0,.62,.11,4.23,.118,.61,.024);
  box(house,m.oak,0,.494,.11,4,.124,.4);
  box(house,m.oak,0,-.215,3.75,9.53,.36,8.04);

  interior(house,m);
  box(house,m.wall,0,2.04,7.5,9,4.08,.18);
  box(house,m.wall,4.5,2.04,3.75,.2,4.08,7.5);
  // The door jambs sit behind the exterior sliding track.
  for(const [z,w] of [[.94,1.88],[5.61,3.78]])box(house,m.wall,-4.5,2.04,z,.17,4.08,w);
  box(house,m.wall,-4.5,3.48,2.8,.17,1.22,1.86);
  for(const s of [-1,1]){
    // Exposed brackets and joists under the cantilevered floor.
    for(const x of [1.17,3.96]){
      box(house,m.wood,x*s,-.5,2,.29,.28,5);
      beam(house,m.oak,[x*s,-.59,-.17],[x*s,-4,3.39],.31);
      beam(house,m.wood,[x*s,-.56,1.84],[x*s,-2.65,1.84],.19);
    }
  }
  box(house,m.oak,0,4.12,3.75,9.8,.16,8.25);
  // Tie the exterior casing into the roof, clear of the sliding leaves.
  for(const s of [-1,1]){
    for(const z of [.08,5.01,7.39])box(house,m.wood,4.56*s,2.01,z,.16,4.08,.17);
    for(const y of [.14,3.8,3.98])box(house,m.oak,4.57*s,y,3.75,.164,.126,7.59);
    box(house,m.wood,4.59*s,3.13,2.8,.194,.15,4.52);
    for(const z of [.77,4.83])box(house,m.wood,4.593*s,1.6,z,.094,3,.087);
  }
  const roof=group(house);
  // Curved eaves, raised corners and ceramic tile rolls.
  for(const s of [-1,1]){
    const edge=(x,t)=>[x,5.46-1.72*t+.37*t*t+.33*t**3*(x/5.25)**8,3.75+s*t*4.71];
    for(let j=0;j<7;j++){
      const a=j/7,b=(j+1)/7;
      // Timber soffits seal the gaps under the curved rake tiles.
      for(const side of [-1,1]){
        const p=edge(4.87*side,a),q=edge(4.87*side,b);
        const board=box(roof,m.oak,p[0],(p[1]+q[1])/2-.089,(p[2]+q[2])/2,
          .75,.07,Math.hypot(q[1]-p[1],q[2]-p[2])+.022);
        board.rotation.x=-Math.atan((q[1]-p[1])/(q[2]-p[2]));
      }
      for(let i=0;i<=78;i++){
        const x=(i-39)*.134;
        const p=edge(x,a),q=edge(x,b);
        beam(roof,m.tile,p,q,.105,.153).rotation.order='YXZ';
        if(i%2===0)beam(roof,m.tile,[x,p[1]+.059,p[2]],[x,q[1]+.059,q[2]],.106);
        if(i===0||i===78)beam(roof,m.wood,[x,p[1]-.1,p[2]],[x,q[1]-.1,q[2]],.18);
      }
    }
    for(let i=-39;i<39;i++){
      const p=edge(i*.134,1),q=edge((i+1)*.134,1);
      beam(roof,m.wood,[p[0],p[1]-.13,p[2]],[q[0],q[1]-.13,q[2]],.19);
    }
  }
  // Close the gables beneath the curved tiles. Short boards follow the
  // rise at the ridge instead of exposing the tile undersides from below.
  for(const side of [-1,1]){
    for(let i=-17;i<=17;i++){
      const t=(Math.abs(i)+.5)*.215/4.71;
      const h=5.46-1.72*t+.37*t*t-4.1;
      box(roof,m.oak,side*4.896,4.06+h/2,3.75+i*.215,.076,h,.216);
    }
    box(roof,m.wood,side*4.95,4.074,3.75,.142,.116,7.98);
    box(roof,m.wood,side*4.945,4.698,3.75,.08,1.18,.14);
  }
  box(roof,m.tile,0,5.59,3.75,10.55,.22,.26);
  // Bridge on the cliff, with a clear centre line into the study.
  const path=group(house,-1);
  for(let i=0;i<66;i++)box(path,rand()<.24?m.oak:m.wood,-4.078-i*.246,-.065,2.8,.24,.13,1.98);
  for(const s of [-1,1]){
    box(path,m.oak,-11.6,-.21,2.8+s*.83,16.5,.19,.178);
    box(path,m.wood,-11.9,.795,2.8+s*.87,15.89,.08,.085);
    box(path,m.oak,-11.9,.31,2.8+s*.87,15.89,.07,.064);
    for(let i=0;i<=12;i++){
      const x=-4.03-i*1.315,z=2.8+s*.87;
      box(path,m.wood,x,.32,z,.119,1.18,.119);
      box(path,m.brass,x,.895,z,.131,.065,.131);
      for(const h of [.35,.39,.68,.72])box(path,m.lacquer,x,h,z,.135,.026,.135);
      if(i%2)beam(path,m.oak,[x,-.2,2],[x,-2.75,5.7],.19);
    }
  }
  for(const [x,y,z] of [[-5.018,2.32,1.52],[-5.018,2.32,4.08],[3,3.12,-.45],[-3,3.12,-.45],[2.65,2.69,5.58]]){
    post(house,m.oak,x,(y+4)/2,z,.014,.014,4-y);
    post(house,m.bulb,x,y,z,.126,.126,.39,12);
    for(const a of [-1,1])post(house,m.wood,x,y+a*.219,z,.169,.169,.049,8);
    for(let i=0;i<8;i++)box(house,m.oak,x+.128*Math.cos(i*PI/4),y,z+.128*Math.sin(i*PI/4),.013,.42,.013);
    glow(house,soft,x,y,z,1.34,.59);
  }
  const lantern=new T.PointLight(0xffbb77,2.8,4.1);
  lantern.position.set(-4.02,2.31,2.44);house.add(lantern);
  batch(house);
  return entrance(scene,m);
}
