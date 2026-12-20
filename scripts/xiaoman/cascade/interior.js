import * as T from 'three';
import {PI,box,mesh,surface,group} from './studio.js';

// All bays share the same centre lines as the sliding doors and the roof.
const bays=[0,1.84,3.76,5.58,7.42];
const span=8.84/5;

function furnishings(m){
  const atlas={map:m.joinery,bumpMap:m.joinery,bumpScale:.005};
  const walnut=surface(0xe7d4c4,{...atlas,roughness:.61});
  const screen=surface(0xffedd4,{...atlas,emissiveMap:m.joinery,emissive:0xffcb8b,emissiveIntensity:.24});
  const lime=surface(0xe7dac7,{map:m.wall.map,bumpMap:m.wall.map,bumpScale:.006,
    roughness:.96,vertexColors:true});
  // Inset the UVs by a few texels so the neighbouring panel stays out
  // of the sampler at oblique angles. The frame casts a shallow bevel.
  function inlay(p,x,y,z,w,h,tile,overhead=false){
    const g=new T.PlaneGeometry(w,h,4,4);
    const {uv,position}=g.attributes;
    const lip=[0,.065,.5,.935,1];
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const a=lip[u*4],b=lip[v*4];
      position.setXYZ(i,(a-.5)*w,(b-.5)*h,u===0||v===0||u===1||v===1?0:-.009);
      uv.setXY(i,(tile%2)*.5+.004+a*.492,(tile<2?.5:0)+.004+b*.492);
    }
    g.computeVertexNormals();
    const piece=mesh(p,g,tile===2?screen:walnut,x,y,z);
    if(overhead)piece.rotation.x=PI/2;
  }
  // Bake soft occlusion into the plaster at the joinery. Independent of
  // the moving desk light, no extra pass or full-resolution shadow map.
  function plaster(p,x,y,z,w,h){
    const g=new T.PlaneGeometry(w,h,18,24),colors=[];
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const d=Math.min(u,1-u)*w;
      const f=(1-.44*Math.exp(-d*11))*(1-.35*Math.exp(-v*h*10))*(1-.54*Math.exp(-(1-v)*h*6));
      colors.push(f,f*(.94+.06*v),f*(.9+.1*v));
      uv.setXY(i,(x+w*u)/2.3+.27,(y+h*v)/2.3+.43);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh(p,g,lime,x,y,z);
  }
  return {inlay,plaster};
}

function walls(house,m,{inlay,plaster}){
  // Local +Z always faces the room. Build each wall in the same frame,
  // then bake the transform into its meshes for the static house batch.
  function elevation(p,grid,entry,rear=false){
    const width=Math.abs(grid.at(-1)-grid[0]);
    for(const x of grid){
      if(rear&&(x===grid[0]||x===grid.at(-1)))continue; // Corners share the side posts.
      box(p,m.wood,x,1.99,0,.218,3.98,.24,.009);
      box(p,m.oak,x,.122,.003,.258,.244,.26,.009);
      for(const y of [.24,.286,2.83])box(p,m.brass,x,y,.003,.231,.018,.252);
    }
    box(p,m.oak,0,2.961,.033,width+.24,.206,.246,.008);
    box(p,m.wood,0,3.1,.045,width+.26,.08,.275);
    box(p,m.brass,0,3.048,.16,width+.218,.009,.008);
    box(p,m.oak,0,3.76,.015,width+.27,.224,.306);
    for(let j=1;j<grid.length;j++){
      const x=(grid[j-1]+grid[j])/2,w=Math.abs(grid[j]-grid[j-1])-.21;
      const doorway=entry&&j===2;
      if(doorway){
        // Continuous reveal from the inside casing to the two sliding leaves.
        for(const s of [-1,1]){
          box(p,m.oak,x+s*.864,1.43,-.083,.043,2.86,.29);
          box(p,m.lacquer,x+s*.84,1.43,.095,.033,2.86,.087,.004);
        }
        box(p,m.wood,x,2.83,-.03,w,.078,.38);
        box(p,m.wood,x,.024,-.045,w,.048,.364,.008);
        box(p,m.brass,x,.049,.093,w,.004,.017);
      }else{
        box(p,m.oak,x,.334,.042,w,.668,.102);
        box(p,m.wood,x,.064,.068,w,.126,.113,.006);
        box(p,m.wood,x,.659,.069,w,.084,.12,.007);
        box(p,m.brass,x,.616,.119,w,.009,.011);
        for(const s of [-1,1])inlay(p,x+s*w/4,.372,.106,w/2,.49,entry&&(j===1||j===3)?3:0);
        plaster(p,x,1.777,.026,w,2.16);
      }
      // A narrow clerestory is centred over the entrance. Other bays
      // remain lime plaster so the room doesn't turn into a grid of lights.
      if(doorway){
        for(let i=-1;i<=1;i++)inlay(p,x+i*w/3,3.395,.063,w/3,.52,2);
      }else plaster(p,x,3.395,.026,w,.52);
    }
    p.updateMatrix();
    for(const child of [...p.children]){
      child.applyMatrix4(p.matrix);
      house.add(child);
    }
    house.remove(p);
  }
  for(const s of [-1,1]){
    const p=group(house,s*4.42,0,3.71);
    p.rotation.y=-s*PI/2;
    elevation(p,bays.map(z=>s*(z-3.71)),s===-1);
  }
  const back=group(house,0,0,7.42);
  back.rotation.y=PI;
  elevation(back,Array.from({length:6},(_,i)=>(i-2.5)*span),false,true);
  // Cut the dado at the projecting sill of the moon window.
  for(const s of [-1,1]){
    box(house,m.oak,s*3.175,.321,.134,2.36,.642,.098);
    for(let i=0;i<3;i++)inlay(house,s*(2.39+.785*i),.34,.197,.783,.49,0);
    box(house,m.wood,s*3.175,.626,.158,2.36,.07,.115,.005);
    box(house,m.oak,s*3.175,.051,.161,2.36,.096,.105);
  }
}

function ceiling(p,m,{inlay}){
  // Bearing beams sit directly on their posts. A stepped corbel carries
  // each end. Shallow coffer recesses keep the outside roof intact.
  for(const z of bays){
    box(p,m.wood,0,3.833,z,8.88,.265,.212,.012);
    box(p,m.oak,0,3.703,z,8.58,.045,.161,.005);
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const length=.31+.144*i;
        box(p,m.wood,s*(4.39-length/2),3.46+.088*i,z,length,.093,.248-i*.03,.009);
      }
      box(p,m.brass,s*3.84,3.62,z,.019,.084,.195);
    }
  }
  for(let i=-2.5;i<=2.5;i++)box(p,m.oak,i*span,3.924,3.71,.104,.214,7.43);
  for(let j=1;j<bays.length;j++){
    const z=(bays[j-1]+bays[j])/2,d=bays[j]-bays[j-1]-.21;
    for(let i=-2;i<=2;i++){
      const x=i*span,w=span-.1;
      if(i===0&&(j===2||j===3)){
        inlay(p,x,3.981,z,w,d,1,true);
      }else{
        for(let k=-3;k<=3;k++)box(p,(k+i)%3?m.wood:m.oak,x,4.004,z+k*d/7,w,.064,d/7-.004);
      }
      for(const s of [-1,1]){
        box(p,m.wood,x+s*(w/2-.034),3.944,z,.069,.077,d);
        box(p,m.wood,x,3.944,z+s*(d/2-.034),w-.138,.077,.069);
      }
    }
  }
}

function boards(p,m){
  // Satin boards with staggered grain and soft ambient shade at the
  // skirting and under the turned edge of the wool.
  const wood=m.wood.clone();
  wood.roughness=.68;wood.vertexColors=true;
  for(let i=0;i<40;i++){
    const z=.09375+i*.1875;
    const g=new T.BoxGeometry(9,.046,.186,64,1,2);
    const {uv,position}=g.attributes,colors=[];
    for(let j=0;j<position.count;j++){
      const x=position.getX(j),v=z+position.getZ(j);
      uv.setXY(j,x/1.88+i*.713,v/.94+i*.381);
      const wall=Math.max(0,Math.min(4.3-Math.abs(x),v-.18,7.28-v));
      const seam=Math.hypot(Math.max(0,Math.abs(x)-2.315),Math.max(0,Math.abs(v-2.54)-1.905));
      const f=(.96+.04*Math.sin(i*2.38))*(1-.56*Math.exp(-wall*5))*(1-.48*Math.exp(-seam*24));
      colors.push(f,f,f);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh(p,g,wood,0,-.023,z);
  }
}

function carpet(p,m){
  // Project one uninterrupted woven border over a rolled edge, with a
  // fine repeating fibre relief independent of the painted medallion.
  const w=4.63,d=3.81;
  const wool=surface(0xfff8ed,{map:m.carpet,roughness:1,bumpScale:.003});
  const cloth=box(p,wool,0,.006,2.54,w,.012,d,.0055);
  const {uv,position}=cloth.geometry.attributes;
  const fibres=[];
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    uv.setXY(i,.5+x/w,.5-z/d);
    fibres.push(x*4,z*4);
  }
  cloth.geometry.setAttribute('uv1',new T.Float32BufferAttribute(fibres,2));
  wool.bumpMap=m.wall.map.clone();wool.bumpMap.channel=1;
}

export function interior(house,m){
  boards(house,m);
  const art=furnishings(m);
  walls(house,m,art);
  ceiling(house,m,art);
  carpet(house,m);
}
