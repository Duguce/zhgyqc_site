import {lotusPanel,leafFinish} from './lotus.js';
import {polished} from '../materials/timber.js';
import {spandrel,frieze,elevation,tenon} from '../architecture/joinery.js';
import * as T from 'three';
import {PI,box,mesh,surface,group} from '../core/studio.js';
import {wallBays as bays,transom} from '../architecture/grid.js';

// All bays share the same centre lines as the sliding doors and the roof.
const span=8.84/5;

function furnishings(m){
  const screen=m.transom=surface(0xfff4df,{map:m.fanlight,bumpMap:m.fanlight,bumpScale:.005,
    side:T.DoubleSide,emissiveMap:m.fanlight,emissive:0xffcb8b,emissiveIntensity:.24});
  screen.name='Clerestory';
  function inlay(p,x,y,z,w,h){
    const g=new T.PlaneGeometry(w,h,4,4);
    const {uv,position}=g.attributes;
    const lip=[0,.065,.5,.935,1];
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const a=lip[u*4],b=lip[v*4];
      position.setXYZ(i,(a-.5)*w,(b-.5)*h,u===0||v===0||u===1||v===1?0:-.009);
      uv.setXY(i,.008+a*.984,.008+b*.984);
    }
    g.computeVertexNormals();
    mesh(p,g,screen,x,y,z);
  }
  function plaster(p,x,y,z,w,h){
    const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(x+w*(uv.getX(i)-.5))/1.56,(y+h*(uv.getY(i)-.5))/1.56);
    mesh(p,g,m.lime,x,y,z);
  }
  return {inlay,plaster};
}

function walls(house,m,{inlay,plaster},carving){
  // Local +Z always faces the room. Build each wall in the same frame,
  // then bake the transform into its meshes for the static house batch.
  function elevation(p,grid,entry,rear=false){
    const width=Math.abs(grid.at(-1)-grid[0]);
    for(const x of grid){
      if(rear&&(x===grid[0]||x===grid.at(-1)))continue; // Corners share the side posts.
      box(p,m.wood,x,1.99,0,.218,3.98,.24,.009);
      box(p,m.oak,x,.122,.003,.258,.244,.26,.009);
      box(p,m.oak,x,.266,.003,.231,.039,.252);
      if(entry&&(x===grid[1]||x===grid[2]))box(p,m.brass,x,.24,.003,.233,.01,.254);
    }
    box(p,m.oak,0,2.961,.033,width+.24,.206,.246,.008);
    for(const x of grid.slice(1,-1))tenon(p,m,x,2.961,.156);
    // Narrow shadow steps above the rail keep the plaster set back.
    box(p,m.oak,0,2.837,.081,width,.037,.128);
    box(p,m.wood,0,3.1,.045,width+.26,.08,.275);
    box(p,m.oak,0,3.048,.16,width+.218,.014,.011);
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
        polished(box(p,m.wood,x,.024,-.045,w,.048,.364,.008));
        box(p,m.brass,x,.049,.093,w,.004,.017);
      }else{
        box(p,m.oak,x,.334,.042,w,.668,.102);
        box(p,m.wood,x,.064,.068,w,.126,.113,.006);
        box(p,m.wood,x,.659,.069,w,.084,.12,.007);
        box(p,m.oak,x,.616,.119,w,.012,.011);
        // Entry bays run in reverse order with a gap for the sliding doors.
        const first=entry?[null,4,null,2,0][j]:(rear?6:22)+2*(j-1);
        // Uncarved returns frame the door and leave the painting a plain
        // apron. The less visible back wall has a single landscape pair.
        const feature=entry?j===4:rear?j===3:j===1||j===4;
        carving.dado(p,x-w/4,.372,.096,w/2,feature?first:null);
        carving.dado(p,x+w/4,.372,.096,w/2,feature?first+1:null);
        plaster(p,x,1.777,.026,w,2.16);
      }
      for(const side of [-1,1]){
        const edge=x+side*(w/2-.022);
        box(p,m.oak,edge,3.39,.057,.045,.51,.068);
        if(!doorway)box(p,m.oak,edge,1.764,.053,.044,2.12,.063);
      }
      // A narrow clerestory is centred over the entrance. Other bays
      // remain lime plaster so the room doesn't turn into a grid of lights.
      if(doorway){
        const {width,base,top}=transom,mid=(base+top)/2;
        // One sheet of paper between the two faces of the opening.
        for(let i=-1;i<=1;i++)inlay(p,x+i*width/3,mid,-.062,width/3,top-base);
        for(const i of [-1.5,-.5,.5,1.5])
          box(p,m.wood,x+i*width/3,mid,-.069,.038,top-base,.272);
        for(const y of [base,top])box(p,m.oak,x,y,-.069,width,.036,.272);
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
    for(let i=0;i<3;i++)carving.dado(house,s*(2.39+.785*i),.34,.186,.783,i===1?(s<0?17:20):null);
    box(house,m.wood,s*3.175,.626,.158,2.36,.07,.115,.005);
    box(house,m.oak,s*3.175,.051,.161,2.36,.096,.105);
  }
}

function ceiling(p,m,carving){
  const walnut=m.finish(surface(0xfff3df,{map:m.coffer,vertexColors:true,roughness:.69}),
    'elm',.22,.18,'ceiling');
  walnut.name='LotusCoffer';
  leafFinish(walnut,m.wood.map);
  // Bearing beams sit directly on their posts. A stepped corbel carries
  // each end. Shallow coffer recesses keep the outside roof intact.
  for(const z of bays){
    box(p,m.wood,0,3.833,z,8.88,.265,.212,.012);
    for(const side of [-1,1]){
      box(p,m.oak,0,3.749,z+side*.108,8.64,.026,.022);
      box(p,m.oak,0,3.93,z+side*.108,8.64,.038,.032);
    }
    box(p,m.oak,0,3.703,z,8.58,.045,.161,.005);
    for(const s of [-1,1]){
      const x=4.285*s;
      box(p,m.oak,x,3.483,z,.105,.412,.272,.007);
      box(p,m.wood,x,3.31,z,.144,.063,.295,.005);
      box(p,m.lacquer,x,3.339,z,.148,.018,.298);
      // At the two end walls the plaster projects beyond the beam axis.
      const shoulder=z===0?.057:z===7.42?z-.041:z;
      spandrel(p,m,4.245*s,3.682,shoulder,-s,.622,.383,.145);
      box(p,m.oak,x,3.668,z,.265,.061,.288,.006);
      // End walls have only one visible face. Keep clear of the blind.
      if(z===0||(z===7.42&&s>0))continue;
      elevation(p,0,3.839,z+s*.106,s<0?PI:0,b=>{
        frieze(b,m,carving,0,0,8.13,.137,z===3.76?20:27);
      });
    }
  }
  for(let i=-2.5;i<=2.5;i++)box(p,m.oak,i*span,3.924,3.71,.104,.214,7.43);
  for(let j=1;j<bays.length;j++){
    const z=(bays[j-1]+bays[j])/2,d=bays[j]-bays[j-1]-.21;
    for(let i=-2;i<=2;i++){
      const x=i*span,w=span-.1;
      if(i===0&&(j===2||j===3)){
        const panel=mesh(p,lotusPanel(w,d,j===3),walnut,x,3.99,z);
        if(j===3)panel.rotation.y=PI;
      }else{
        for(let k=-3;k<=3;k++)box(p,m.overhead,x,4.004,z+k*d/7,w,.064,d/7-.004);
      }
      for(const s of [-1,1]){
        box(p,m.wood,x+s*(w/2-.034),3.944,z,.069,.077,d);
        box(p,m.wood,x,3.944,z+s*(d/2-.034),w-.138,.077,.069);
      }
    }
  }
}

function boards(p,m){
  const wood=m.finish(m.wood.clone(),'elm',.54,.38,'floor');
  wood.roughness=.68;
  for(let i=0;i<40;i++){
    const z=.09375+i*.1875;
    let x=-4.5;
    for(const end of [-3.92+(i*1.17)%2.04,-.86+(i*1.17)%2.04,2.17+(i*1.17)%2.04,4.5]){
      box(p,wood,(x+end)/2,-.021,z,end-x-.002,.042,.186,.002);
      x=end;
    }
  }
}

function carpet(p,m){
  // Project one uninterrupted woven border over a rolled edge, with a
  // fine repeating fibre relief independent of the painted medallion.
  const w=4.63,d=3.81;
  const wool=m.finish(surface(0xfff8ed,{map:m.carpet,roughness:1}),'nap',.63,.31,'floor');
  // A darker bound edge under the rolled wool, clear of the floor.
  box(p,m.oak,0,.003,2.54,w+.009,.005,d+.009,.002);
  const cloth=box(p,wool,0,.006,2.54,w,.012,d,.0055);
  const {uv,position}=cloth.geometry.attributes;
  const fibres=[];
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    uv.setXY(i,.5+x/w,.5-z/d);
    fibres.push(x*4,z*4);
  }
  cloth.geometry.setAttribute('uv1',new T.Float32BufferAttribute(fibres,2));
  wool.normalMap=wool.normalMap.clone();wool.normalMap.channel=1;
}

export function interior(house,m,carving){
  boards(house,m);
  const art=furnishings(m);
  walls(house,m,art,carving);
  ceiling(house,m,carving);
  carpet(house,m);
}
