import {lotusPanel,leafFinish} from './lotus.js';
import {polished,timberSeed} from '../materials/timber.js';
import {spandrel,frieze,elevation,tenon} from '../architecture/joinery.js';
import * as T from 'three';
import {PI,box,mesh,surface,group} from '../core/studio.js';
import {wallBays as bays,transom,span,tieHalf,battenHalf,frameWidth} from '../architecture/grid.js';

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

// Walk each wall in construction order. On the left the second bay is
// occupied by the two sliding leaves. Opposing walls reverse direction.
// The indices address individual tiles on the valleys and sprigs sheets.
const entryPanels=[19,12, null,null, 2,3, 0,1]; // pine, birds, bridge, falls, mountain path
const rearPanels=[7,8, 6,11, 4,5, 13,21, 14,15]; // willow to winter peaks
const scrollPanels=[22,23, 20,30, 26,27, 28,29]; // orchid, cloud and water, mist, plum
const windowPanels=[24,17,18, 9,16,10]; // bamboo, lotus and orchid leaves

export function walls(house,m,{inlay,plaster},carving){
  // Local +Z always faces the room. Build each wall in the same frame,
  // then bake the transform into its meshes for the static house batch.
  function elevation(p,grid,entry,rear=false){
    const width=Math.abs(grid.at(-1)-grid[0]);
    const panels=entry?entryPanels:rear?rearPanels:scrollPanels;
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
        // The projecting window trim occupies 10 cm beyond the first
        // post. Centre both panels in the remaining clear opening.
        const rebate=!rear&&j===1?.10:0;
        const mid=x+(entry?-1:1)*rebate/2,board=(w-rebate)/2;
        carving.dado(p,mid-board/2,.372,.096,board,panels[2*j-2]);
        carving.dado(p,mid+board/2,.372,.096,board,panels[2*j-1]);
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
  // The low rails meet the backs of the two returns. The window
  // stiles bear on the cap instead of cutting through the carvings.
  for(const y of [.22,.46])box(house,m.wood,0,y,.13,4,.1,.12);
  const run=2.295,centre=2+run/2;
  for(const s of [-1,1]){
    box(house,m.wood,s*2.44,2.315,.12,.16,3.31,.18);
    box(house,m.oak,s*centre,.321,.134,run,.642,.098);
    for(let i=0;i<3;i++)carving.dado(house,s*(2+(i+.5)*run/3),.34,.186,run/3,windowPanels[i+(s>0?3:0)]);
    box(house,m.wood,s*centre,.626,.158,run,.07,.115,.005);
    box(house,m.oak,s*centre,.051,.161,run,.096,.105);
  }
}

// A single cut underside. The bottom of the sweep stays level over
// the full 622 mm shoulder of each spandrel. A rolled edge catches
// grazing light above a narrow shadow line.
function camberedTie(p,m,z){
  const section=[[.101,3.752,0,.67],[.106,3.737,.25,.13],[.107,3.728,.6,.02],
    [.097,3.723,.04,.84],[.097,3.712,.1,.5],[.103,3.708,.75,.03],
    [.098,3.696,.55,0],[.079,3.682,.31,.04],[.066,3.6805,0,.1]];
  const n=section.length,steps=44,g=new T.PlaneGeometry(8.6,1,steps,2*n-1);
  g.userData.handCut=true;
  mesh(p,g,m.wood,0,0,z);
  const seed=timberSeed(0,3.858,z);
  const {position,uv,timber}=g.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),row=Math.floor(i/(steps+1));
    const [r,h,sheen,shadow]=section[Math.min(row,2*n-1-row)];
    const t=Math.max(0,1-(x/3.52)**2);
    const y=h+.049*t*t*(3.752-h)/.0715,v=row<n?r:-r;
    position.setXYZ(i,x,y,v);
    uv.setXY(i,seed+x/1.85,.61*seed+(y-3.858+.83*v)/.96);
    timber.setXYZW(i,Math.sin(4.33*seed),-.33,sheen,Math.min(1,shadow+.23*(1-t)));
  }
  g.computeVertexNormals();
}

// Four mitres meet on a 45 degree line through the full profile. Return
// the inner edge behind the painted field, even in the shallower leaf bay.
function cofferFrame(p,m,z,w,d,height){
  const section=[[0,height,0,.61],[0,.006,.09,.18],[.006,0,.54,0],
    [.016,0,.25,.04],[.022,.007,.06,.62],[.026,.008,0,.8],
    [.032,.003,.42,.09],[.043,.004,.55,.04],[.061,.018,.17,.13],
    [frameWidth,.033,.08,.24],[frameWidth,height,0,.87]];
  for(let side=0;side<4;side++){
    const g=new T.PlaneGeometry(1,1,1,section.length-1);
    g.userData.handCut=true;
    mesh(p,g,m.wood,0,3.9825-height,z).rotation.y=side*PI/2;
    const seed=timberSeed(side,height,z);
    const {position,uv,timber}=g.attributes;
    for(let i=0;i<position.count;i++){
      const [r,y,sheen,shade]=section[Math.floor(i/2)];
      const x=(i%2?1:-1)*((side%2?d:w)/2-r);
      position.setXYZ(i,x,y,(side%2?w:d)/2-r);
      uv.setXY(i,seed+x/1.85,.61*seed+(r+.83*y)/.96);
      timber.setXYZW(i,Math.sin(4.33*seed),0,sheen,shade);
    }
    g.computeVertexNormals();
  }
}

export function ceiling(p,m,carving){
  const walnut=m.finish(surface(0xfff3df,{map:m.coffer,vertexColors:true,roughness:.69}),
    'elm',.22,.18,'ceiling');
  walnut.name='LotusCoffer';
  leafFinish(walnut,m.wood.map);
  // The long ties run parallel to the ridge. Keep the end walls
  // straight above the roller and the rear plaster.
  for(const z of bays){
    const inner=z!==0&&z!==bays.at(-1);
    if(inner){
      box(p,m.wood,0,3.858,z,8.84,.242,2*tieHalf,.006);
      camberedTie(p,m,z);
    }else{
      box(p,m.wood,0,3.833,z,8.88,.265,2*tieHalf,.012);
      box(p,m.oak,0,3.703,z,8.58,.045,.161,.005);
    }
    for(const s of [-1,1]){
      const x=4.285*s;
      box(p,m.oak,x,3.483,z,.105,.412,.272,.007);
      box(p,m.wood,x,3.31,z,.144,.063,.295,.005);
      box(p,m.lacquer,x,3.339,z,.148,.018,.298);
      // At the two end walls the plaster projects beyond the beam axis.
      const shoulder=z===0?.057:z===7.42?z-.041:z;
      spandrel(p,m,4.245*s,3.682,shoulder,-s,.622,.383,.145);
      box(p,m.oak,x,3.668,z,.265,.061,.288,.006);
      if(inner){
        // The tie covers the inner end of the shoulder. Show the
        // transverse key on the two exposed cheeks, clear of the web.
        box(p,m.wood,x,3.744,z,.247,.096,.238,.005);
        for(const face of [-1,1])
          elevation(p,4.198*s,3.744,z+face*.119,face>0?0:PI,b=>tenon(b,m,0,0,0,.62));
      }
      // Reserve the medallion for the tie separating flower and leaf.
      if(z===bays[2])elevation(p,0,3.839,z+s*tieHalf,s<0?PI:0,b=>
        frieze(b,m,carving,0,0,8.13,.137,20));
    }
  }
  for(let j=1;j<bays.length;j++){
    const z=(bays[j-1]+bays[j])/2,d=bays[j]-bays[j-1]-2*tieHalf+.002;
    // Short joists seat in the faces of successive ties. A narrow
    // stepped shoulder masks the joint, leaving the main face unbroken.
    for(let i=-2.5;i<=2.5;i++){
      const x=i*span,h=Math.abs(i)===.5?.186:.141;
      box(p,m.oak,x,3.995-h/2,z,2*battenHalf,h,d);
      if(Math.abs(i)<2)for(const sign of [-1,1]){
        box(p,m.wood,x,3.99-h/2,z+sign*(d/2-.025),.13,h+.009,.053,.003,1);
      }
    }
    for(let i=-2;i<=2;i++){
      const x=i*span,w=span-2*battenHalf+.004;
      const coffer=i===0&&(j===2||j===3);
      if(coffer){
        const panel=mesh(p,lotusPanel(w,d,j===3),walnut,x,3.99,z);
        if(j===3)panel.rotation.y=PI;
        cofferFrame(p,m,z,w,d,j===2?.1025:.077);
        continue;
      }
      for(let k=-3;k<=3;k++)box(p,m.overhead,x,4.004,z+k*d/7,w,.064,d/7-.004);
      const height=.077;
      const y=3.9825-height/2;
      for(const s of [-1,1]){
        box(p,m.wood,x+s*(w-frameWidth)/2,y,z,frameWidth,height,d);
        box(p,m.wood,x,y,z+s*(d-frameWidth)/2,w-2*frameWidth,height,frameWidth);
      }
    }
  }
}

function boards(p,m){
  const wood=m.finish(m.wood.clone(),'elm',.54,.38,'floor');
  wood.roughness=.68;
  let exposed;
  for(let i=0;i<40;i++){
    const z=.09375+i*.1875;
    let x=-4.5;
    for(const end of [-3.92+(i*1.17)%2.04,-.86+(i*1.17)%2.04,2.17+(i*1.17)%2.04,4.5]){
      const plank=box(p,wood,(x+end)/2,-.021,z,end-x-.002,.042,.186,.002);
      // The continuous deck starts at -35 mm. Keep every visible
      // bevel and seam, but omit the lower roundover buried in it.
      // All planks have identical cross sections and vertex order.
      if(!exposed){
        const {position:v}=plank.geometry.attributes;
        exposed=[];
        for(let j=0;j<v.count;j+=3){
          if(Math.max(v.getY(j),v.getY(j+1),v.getY(j+2))>-.014)exposed.push(j,j+1,j+2);
        }
      }
      plank.geometry.setIndex(exposed);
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
