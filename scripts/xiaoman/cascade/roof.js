import * as T from 'three';
import {group,mesh,box,beam,branch,random,PI} from './studio.js';

const eave=(x,t,s)=>[x,5.46-1.72*t+.37*t*t+.33*t**3*(x/5.25)**8,3.75+s*t*4.71];

// A low, swept clay stop closes the ridge above each gable. The return
// lip wraps around the round spine, with a recessed bead on either face.
function ridgeEnd(parent,clay,side){
  const profile=new T.Shape();
  profile.moveTo(0,0);profile.lineTo(.53,0);profile.lineTo(.53,.185);
  profile.bezierCurveTo(.53,.31,.63,.37,.71,.445);
  profile.quadraticCurveTo(.73,.49,.66,.478);
  profile.bezierCurveTo(.43,.438,.35,.25,.11,.217);
  profile.lineTo(0,.209);profile.closePath();
  const end=mesh(parent,new T.ExtrudeGeometry(profile,{depth:.214,curveSegments:8,
    bevelThickness:.014,bevelSize:.012,bevelSegments:2}),clay,4.82*side,5.477,3.75-.107*side);
  if(side<0)end.rotation.y=PI;
  box(parent,clay,5.096*side,5.493,3.75,.617,.078,.34,.012);
  box(parent,clay,5.135*side,5.574,3.75,.505,.103,.288,.014);
  branch(parent,clay,[5.487*side,5.936,3.602],[5.487*side,5.936,3.898],.036,.036,12);
  for(const s of [-1,1]){
    const z=3.75+s*.121;
    const bead=new T.QuadraticBezierCurve3(new T.Vector3(4.91*side,5.645,z),
      new T.Vector3(5.2*side,5.65,z),new T.Vector3(5.38*side,5.847,z));
    mesh(parent,new T.TubeGeometry(bead,10,.015,6,false),clay);
  }
}

// One continuous ceramic shell per pitch. Cross-section alternates a
// concave pan and a half round cap. Each course steps over the one below.
export function roof(house,m){
  const p=group(house),rand=random(111);
  const tiles=m.finish(m.roof.clone(),'fired',.74,.72,'',true);
  tiles.vertexColors=true;
  const skin=group(p);
  const trim=m.exterior;
  const wood=m.externalOak;
  const pitch=.21,rows=16;
  const profile=[0,.042,.057,.075,.092,.105,.118,.135,.153,.168];
  const lift=[0,.008,.027,.065,.081,.084,.081,.065,.027,.008];
  const cols=50*profile.length+1;
  for(const s of [-1,1]){
    const pos=[],uv=[],color=[],index=[];
    // A pan retains its kiln colour down the full length of each tile.
    let fired;
    // Adjacent tiles share a firing batch. Keep the variation broad
    // enough to remain legible after the rows shrink below a pixel.
    const stock=Array.from({length:50},()=>rand()-.5);
    function line(row,t,h){
      for(let i=0;i<cols;i++){
        const j=i%profile.length;
        const x=-5.25+Math.floor(i/profile.length)*pitch+profile[j];
        const [a,y,z]=eave(x,t,s);
        const raised=h+lift[j];
        const v=pos.length/3;
        pos.push(a,y+raised,z);
        uv.push(x/1.26,t*4);
        const tile=Math.min(49,Math.floor(i/profile.length));
        const kiln=fired[tile];
        const shade=(.48+lift[j]*6.6)*row*kiln*(.98+.03*rand());
        color.push(shade*(.95+.14*stock[tile]),shade,shade*(1.058-.13*stock[tile]));
        if(i&&v>=cols){
          const u=v-cols;
          if(s===1)index.push(u-1,v-1,u,v-1,v,u);
          else index.push(u-1,u,v-1,v-1,u,v);
        }
      }
    }
    for(let r=0;r<rows;r++){
      const t=r/rows,b=(r+1)/rows;
      fired=stock.map(tone=>.86+.27*rand()+.25*tone);
      line(r?.34:1,t,.005);
      line(.92,t+.008,.007);
      line(1.06,b-.0003,.031);
    }
    line(.54,1,-.028);
    const g=new T.BufferGeometry();
    for(const [name,values,n] of [['position',pos,3],['color',color,3],['uv',uv,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(values,n));
    g.setIndex(index);g.computeVertexNormals();
    mesh(skin,g,tiles);
    for(let j=0;j<16;j++){
      const x=-5.25+j*.65625;
      const a=eave(x,1,s),b=eave(x+.65625,1,s);
      // Boarded underside follows both cambers so the sky never shows
      // between rafter tails when approaching from below.
      const points=[],tex=[],idx=[];
      for(let k=0;k<=4;k++)for(let v=0;v<=2;v++){
        const t=.764+.236*v/2,xx=x+.65625*k/4;
        const [u,h,z]=eave(xx,t,s);
        points.push(u,h-.04,z);tex.push(u*.62,z);
        const j=points.length/3-1;
        if(v&&k)idx.push(j-4,j-3,j,j-4,j,j-1);
      }
      const panel=new T.BufferGeometry();
      panel.setAttribute('position',new T.Float32BufferAttribute(points,3));
      panel.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
      panel.setIndex(s===1?idx.reverse():idx);panel.computeVertexNormals();
      mesh(p,panel,wood);
      beam(p,wood,[x,a[1]-.114,a[2]-.036*s],[b[0],b[1]-.114,b[2]-.036*s],.176,.137);
    }
    for(let i=0;i<50;i++){
      const x=(i-24.5)*pitch,[,y,z]=eave(x,1,s);
      const cap=[x,y+.023,z+.025*s];
      branch(p,m.roof,[x,y+.023,z-.04*s],cap,.065,.065,12);
      branch(p,m.roof,cap,[x,y+.023,z+.035*s],.044,.041,12);
      // Scalloped drip lips between the round end caps.
      const edge=eave(x+.105,1,s);
      const lip=mesh(p,new T.CylinderGeometry(.052,.052,.081,10,1,true,PI/2,PI),m.roof,
        x+.105,edge[1]+.008,z+.017*s);
      lip.rotation.x=-PI/2;
      if(i%2===0){
        beam(p,wood,[x,y-.123,z-.034*s],[x,y+.043,z-.99*s],.105,.135);
      }
    }
    for(const side of [-1,1]){
      for(let j=0;j<12;j++){
        const x=side*5.218,a=eave(x,j/12,s),b=eave(x,(j+1)/12,s);
        const beamAt=(offset,w,h,mat)=>beam(p,mat,[x,a[1]+offset,a[2]],[x,b[1]+offset,b[2]],h,w);
        beamAt(-.115,.127,.194,wood);
        beamAt(.038,.153,.095,m.roof);
        // The narrow fillet follows the rake, leaving a shadow under the verge.
        const ends=[a,b].map(([,y,z])=>[x+side*.066,y-.163,z]);
        beam(p,trim,...ends,.031,.033);
        // Seal the projecting soffit, including the upward sweep of the tip.
        const c=eave(side*4.89,j/12,s),d=eave(side*4.89,(j+1)/12,s);
        const board=box(p,wood,c[0],(c[1]+d[1])/2-.072,(c[2]+d[2])/2,
          .79,.084,Math.hypot(d[1]-c[1],d[2]-c[2])+.018);
        board.rotation.x=-Math.atan((d[1]-c[1])/(d[2]-c[2]));
      }
    }
  }
  for(const side of [-1,1]){
    for(let i=-17;i<=17;i++){
      const t=(Math.abs(i)+.5)*.215/4.71;
      const h=5.46-1.72*t+.37*t*t-4.08;
      box(p,wood,side*4.896,4.047+h/2,3.75+i*.215,.076,h,.216);
    }
    box(p,m.exterior,side*4.95,4.074,3.75,.142,.116,7.98);
    for(let i=-3;i<=3;i++){
      const z=3.75+i*1.076;
      const [,y]=eave(5.03,Math.abs(i)*1.076/4.71,side);
      const h=y-.244;
      // Cut each strut to the actual underside of its bearing block.
      // The outer pair bed directly on the tie beam.
      const rise=h-.2385-4.132;
      if(rise>0){
        box(p,trim,side*4.967,4.132+rise/2,z,.109,rise,.132);
        box(p,wood,side*4.981,4.162,z,.154,.063,.21);
      }
      branch(p,trim,[side*4.84,h,z],[side*5.22,h,z],.108,.108,16);
      branch(p,wood,[side*5.212,h,z],[side*5.242,h,z],.093,.086,20);
      box(p,wood,side*5,h-.121,z,.245,.066,.263);
      if(rise>0)box(p,trim,side*4.973,h-.195,z,.197,.087,.172);
    }
    for(const z of [.08,2.8,5.01,7.39]){
      for(let j=0;j<3;j++)box(p,wood,side*(4.63+j*.082),3.72+j*.129,z,.27+j*.105,.13,.21+j*.145,.009);
    }
    ridgeEnd(p,m.roof,side);
  }
  box(p,m.roof,0,5.506,3.75,10.48,.18,.26,.029);
  branch(p,m.roof,[-5.23,5.628,3.75],[5.23,5.628,3.75],.098,.098,20);
  for(let i=-12;i<=12;i++){
    branch(p,m.roof,[i*.418-.017,5.628,3.75],[i*.418+.017,5.628,3.75],.11,.11,16);
  }
  return skin;
}
