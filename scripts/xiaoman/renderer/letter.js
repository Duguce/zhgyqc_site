// The small sealed envelope from the seated portrait. Paper, folds and
// seal share one vertex-coloured mesh. The paws occlude its corners.
import * as T from 'three';
import {ramp} from '../model/geometry.mjs';

export function letter(actor) {
  const points=[],colors=[];
  function triangle(color,z,a,b,c) {
    const tint=new T.Color(color);
    for(const [x,y] of [a,b,c]) {
      points.push(x,y,z);
      colors.push(tint.r,tint.g,tint.b);
    }
  }
  function card(w,h,z,color) {
    triangle(color,z,[-w,h],[w,h],[-w,-h]);
    triangle(color,z,[w,-h],[w,h],[-w,-h]);
  }
  card(.302,.219,0,0x382432);
  card(.288,.205,.003,0xfff5de);
  triangle(0xc08249,.006,[-.288,-.205],[0,.048],[.288,-.205]);
  triangle(0xf4d8ac,.009,[-.265,-.205],[0,.027],[.265,-.205]);
  triangle(0xc08249,.012,[-.288,.205],[0,-.047],[.288,.205]);
  triangle(0xfffdf5,.015,[-.271,.205],[0,-.023],[.271,.205]);
  function disc(x,y,r,z,color) {
    const rim=i=>[x+r*Math.cos(i*Math.PI/12),y+r*Math.sin(i*Math.PI/12)];
    for(let i=0;i<24;i++) triangle(color,z,[x,y],rim(i),rim(i+1));
  }
  disc(0,0,.082,.019,0x772b1d);
  disc(0,0,.07,.022,0xda492d);
  disc(-.009,.012,.048,.025,0xf16336);
  disc(-.032,.034,.015,.028,0xfff7bc);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mail=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mail.name='Letter';
  actor.travel.add(mail);
  const [left,right]=actor.rig.legs.filter(leg=>leg.front).map(leg=>leg.toe);
  const other=new T.Vector3();
  return night=>{
    // Let the letter rise from the chest only once both wrists gather.
    const grip=ramp(.58,.97,actor.cradle);
    mail.visible=grip>0;
    if(!mail.visible)return;
    const p=mail.position.setFromMatrixPosition(left.matrixWorld);
    p.lerp(other.setFromMatrixPosition(right.matrixWorld),.5);
    actor.travel.worldToLocal(p);
    p.z-=.18*(1-grip)+.043;
    p.y+=.045*grip;
    mail.scale.setScalar(1.056*grip);
    mail.rotation.x=-.55*(1-grip);
    mail.material.color.setRGB(1-.29*night,1-.23*night,1-.1*night);
  };
}
