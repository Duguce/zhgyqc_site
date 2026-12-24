import {panPitch,panCourses} from '../materials/patina.js';
import {elevation,blossom,pendant,frieze,spandrel} from './joinery.js';
import * as T from 'three';
import {group,mesh,box,branch,random,PI} from '../core/studio.js';
import {wallBays,gablePosts,gableTrim} from './grid.js';

const eave=(x,t,s)=>[x,5.46-1.72*t+.37*t*t+.33*t**3*(x/5.25)**8,3.75+s*t*4.71];

// The bedding follows the tile field. The spine gains height gradually
// towards each stop, without lifting the lower ridge clear of the pans.
const rise=x=>.112*(x/4.87)**4;
function ridge(parent,clay){
  const path=Array.from({length:49},(_,i)=>{
    const x=4.87*(i/24-1);
    return [x,5.46+rise(x),3.75];
  });
  // Deep skirt, two fillets and a rounded crown. Only the upper part
  // sweeps up. The skirt overlaps the first course all along the ridge.
  const base=path.map(([x])=>[x,5.46,3.75]);
  const foot=[[-.172,-.035],[.172,-.035],[.172,.042],[.16,.059],[.143,.059],[.143,.098],
    [.155,.11],[.155,.132],[-.155,.132],[-.155,.11],[-.143,.098],[-.143,.059],[-.16,.059],[-.172,.042]];
  moulding(parent,clay,base,foot,[0,0,1]);
  const cap=[[-.128,-.06],[.128,-.06],[.128,.144],[.14,.151],[.14,.169],[.11,.183]];
  for(let i=0;i<=12;i++){
    const a=i*PI/12;
    cap.push([.103*Math.cos(a),.185+.103*Math.sin(a)]);
  }
  cap.push([-.11,.183],[-.14,.169],[-.14,.151],[-.128,.144]);
  moulding(parent,clay,path,cap,[0,0,1]);
  for(let i=-11;i<=11;i++){
    const x=i*.418,y=5.645+rise(x);
    branch(parent,clay,[x-.016,y,3.75],[x+.016,y,3.75],.114,.114,16);
    // Recessed shoulder beneath each ridge joint, following its rise.
    for(const s of [-1,1]){
      box(parent,clay,x,y-.063,3.75+s*.129,.028,.097,.012);
    }
  }
}

// A paired return in grey fired clay. Each side has a rolled edge
// and a smaller recessed curl that ends inside the silhouette.
function ridgeEnd(parent,clay,side){
  const profile=new T.Shape();
  profile.moveTo(0,0);profile.lineTo(.54,0);profile.lineTo(.54,.22);
  profile.bezierCurveTo(.55,.37,.619,.423,.71,.511);
  profile.bezierCurveTo(.77,.568,.711,.627,.622,.59);
  profile.bezierCurveTo(.446,.512,.343,.402,0,.398);
  profile.closePath();
  const end=mesh(parent,new T.ExtrudeGeometry(profile,{depth:.22,curveSegments:8,
    bevelThickness:.012,bevelSize:.012,bevelSegments:2}),clay,4.82*side,5.465,3.75-.11*side);
  if(side<0)end.rotation.y=PI;
  box(parent,clay,5.096*side,5.493,3.75,.617,.078,.37,.012);
  box(parent,clay,5.115*side,5.577,3.75,.514,.102,.313,.014);
  for(const s of [-1,1]){
    const z=3.75+s*.122;
    const trace=(points,r)=>{
      const path=new T.CatmullRomCurve3(points.map(([u,v])=>new T.Vector3((4.82+u)*side,5.465+v,z)));
      mesh(parent,new T.TubeGeometry(path,24,r,7,false),clay);
    };
    trace([[0,.32],[.22,.337],[.411,.409],[.553,.494],[.684,.552]],.019);
    trace([[.11,.147],[.29,.17],[.493,.239],[.569,.374],[.632,.452]],.009);
    trace([[.04,.202],[.32,.219],[.454,.285],[.393,.353],[.324,.3],[.371,.277]],.013);
    blossomFacing(parent,clay,side*5.008,5.742,z,s);
  }
}
function blossomFacing(parent,clay,x,y,z,s){
  elevation(parent,x,y,z,s<0?PI:0,b=>blossom(b,clay,0,0,-.001,.055,6));
}

// Sweep a stepped fascia along the same camber as the pan tiles. Separate
// each arris for crisp highlights but share normals along the full run.
function moulding(parent,material,path,section,axis){
  const pos=[],uv=[],idx=[],out=new T.Vector3(...axis);
  const nodes=path.map(v=>new T.Vector3(...v));
  const reverse=nodes.at(-1).clone().sub(nodes[0]).cross(new T.Vector3(0,1,0)).dot(out)<0;
  let cross=0;
  for(let k=0;k<section.length;k++){
    const a=section[k],b=section[(k+1)%section.length];
    const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let length=0;
    for(let i=0;i<nodes.length;i++){
      if(i)length+=nodes[i].distanceTo(nodes[i-1]);
      const start=pos.length/3;
      for(const pt of [a,b]){
        const [l,h]=pt,v=nodes[i];
        pos.push(v.x+l*out.x,v.y+h,v.z+l*out.z);
        uv.push(length/1.85,.14+cross+(pt===a?0:d));
      }
      if(i)idx.push(start-2,start,start+1,start-2,start+1,start-1);
    }
    cross+=d;
  }
  const cap=T.ShapeUtils.triangulateShape(section.map(([u,v])=>new T.Vector2(u,v)),[]);
  for(const end of [0,1]){
    const base=pos.length/3,v=end?nodes.at(-1):nodes[0];
    for(const [l,h] of section){
      pos.push(v.x+l*out.x,v.y+h,v.z+l*out.z);
      uv.push(l,h);
    }
    for(const [a,b,c] of cap)idx.push(base+a,base+(end?c:b),base+(end?b:c));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(reverse?idx.reverse():idx);g.computeVertexNormals();
  mesh(parent,g,material);
}

// Run a drip groove along the bottom instead of cutting a flat soffit.
const lip=[[-.121,-.022],[-.121,-.172],[-.076,-.19],[-.059,-.19],
  [-.054,-.18],[-.043,-.18],[-.04,-.19],[-.014,-.19],
  [.002,-.175],[.002,-.153],[-.012,-.142],[-.012,-.068],
  [.005,-.058],[.005,-.032],[-.008,-.018]];
const bead=[[-.015,-.117],[-.004,-.117],[.001,-.11],[.001,-.104],[-.004,-.098],[-.015,-.098]];

function overhang(p,m,s){
  const edge=Array.from({length:65},(_,i)=>eave(-5.25+10.5*i/64,1,s));
  moulding(p,m.externalOak,edge,lip,[0,0,s]);
  moulding(p,m.exterior,edge,bead,[0,0,s]);
  // One continuous underside, including the doubly curved corners. Only
  // the band outside the walls is visible. Orient the grain along boards.
  const g=new T.BufferGeometry(),pos=[],uv=[],idx=[];
  for(let i=0;i<=64;i++)for(let j=0;j<=16;j++){
    const [x,y,z]=eave(-5.25+i*10.5/64,j/16,s);
    const n=pos.length/3;
    pos.push(x,y-.041,z);
    uv.push(x/1.85,z/.96);
    if(i&&j&&(j>12||i<=6||i>58))idx.push(n-18,n-1,n,n-18,n,n-17);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(s<0?idx.reverse():idx);g.computeVertexNormals();
  mesh(p,g,m.externalOak);
  for(const side of [-1,1]){
    const rake=Array.from({length:25},(_,i)=>eave(side*5.25,i/24,s));
    moulding(p,m.externalOak,rake,lip,[side,0,0]);
    // Recessed lower edge of the bargeboard sits behind the purlin ends.
    moulding(p,m.exterior,rake,[[-.104,-.18],[-.08,-.225],[-.05,-.232],
      [-.04,-.221],[-.04,-.18]],[side,0,0]);
    moulding(p,m.exterior,rake,bead,[side,0,0]);
    moulding(p,m.roof,rake,[[.028,-.01],[.049,.001],[.049,.016],[.029,.028]],[side,0,0]);
    moulding(p,m.roof,rake,[[-.134,-.028],[.024,-.028],[.04,-.009],[.04,.059],
      [.023,.079],[-.134,.079]],[side,0,0]);
  }
  // Square flying rafters overlap round tails and bed into the fascia.
  for(let i=-12;i<=12;i++){
    const x=.418*i;
    const point=(t,h)=>{
      const v=eave(x,t,s);v[1]-=h;return v;
    };
    branch(p,m.externalOak,point(.756,.114),point(.947,.114),.067,.067,10);
    const a=point(.896,.082),b=point(.987,.082);
    const fly=box(p,m.exterior,x,(a[1]+b[1])/2,(a[2]+b[2])/2,.096,.094,
      Math.hypot(b[1]-a[1],b[2]-a[2]));
    fly.rotation.x=-Math.atan((b[1]-a[1])/(b[2]-a[2]));
  }
}

// One continuous ceramic shell per pitch. Cross-section alternates a
// concave pan and a half round cap. Each course steps over the one below.
export function roof(house,m,carving){
  const p=group(house),rand=random(111);
  const tiles=m.finish(m.roof.clone(),'fired',.74,.72,'',true);
  tiles.vertexColors=true;
  const skin=group(p);
  const pitch=panPitch,rows=panCourses;
  const profile=[0,.042,.057,.075,.092,.105,.118,.135,.153,.168];
  const lift=[0,.008,.027,.065,.081,.084,.081,.065,.027,.008];
  const cols=50*profile.length+1;
  // The lower lip projects beyond the timber. Close the back and
  // sides of the clay so the drip tips also read from below the eaves.
  const leaf=new T.Shape();
  leaf.moveTo(-.062,.016);leaf.lineTo(.062,.016);
  leaf.quadraticCurveTo(.065,-.035,.031,-.043);
  leaf.lineTo(0,-.072);leaf.lineTo(-.031,-.043);
  leaf.quadraticCurveTo(-.065,-.035,-.062,.016);
  const dripTile=new T.ExtrudeGeometry(leaf,{depth:.041,curveSegments:3,bevelEnabled:false});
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
        const tile=Math.min(49,Math.floor(i/profile.length));
        // A slight warp at each lap, tapering to zero in the gutter.
        // Individual hand-pressed covers share the continuous bed.
        const kiln=fired[tile];
        const raised=h+lift[j]*(1+.19*stock[tile]+.26*(kiln-1));
        const v=pos.length/3;
        pos.push(a,y+raised,z);
        uv.push(x/1.26,t*4);
        const shade=(.48+lift[j]*6.6)*row*kiln*(.98+.03*rand())*(1-.11*t*(1-lift[j]*11));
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
    // Only the near eaves can be seen from the desk through the round
    // opening. The solid back wall occludes the opposite pitch.
    const verge=s<0?p:skin;
    overhang(verge,m,s);
    for(let i=0;i<50;i++){
      const x=(i-24.5)*pitch,[,y,z]=eave(x,1,s);
      // A low pressed rosette catches the grazing light without another
      // texture. The lip remains visible through the moon window.
      const cap=[x,y+.023,z+.025*s];
      branch(verge,m.roof,[x,y+.023,z-.04*s],cap,.064,.064,24);
      elevation(verge,cap[0],cap[1],cap[2],s<0?PI:0,b=>{
        blossom(b,m.roof,0,0,-.0005,.052,6);
      });
      // A single drip tile between each pair of caps, never past the verge.
      if(i<49){
        const mid=x+pitch*.5,edge=eave(mid,1,s);
        const drip=mesh(verge,dripTile,m.roof,mid,edge[1],z-.018*s);
        if(s<0)drip.rotation.y=PI;
        // Raised veins on the drip face converge at a single runoff point.
        for(const side of [-1,1])branch(verge,m.roof,
          [mid+side*.039,edge[1]-.009,z+.023*s],
          [mid,edge[1]-.052,z+.023*s],.005,.003,5);
      }
    }
  }
  gables(skin,m,carving);
  return skin;
}

function gables(p,m,carving){
  const trim=m.exterior,wood=m.externalOak;
  for(const side of [-1,1]){
    // Cut every gable board to the underside of the rake. Narrow cover
    // strips close the seams even at oblique angles.
    for(let i=-17;i<=17;i++){
      const z=3.75+i*.215;
      const plank=box(p,wood,side*4.896,4.047,z,.076,1,.215);
      plank.geometry.userData.handCut=true;
      const {position,uv}=plank.geometry.attributes;
      for(let j=0;j<position.count;j++){
        const t=Math.abs(z+position.getZ(j)-3.75)/4.71;
        const y=position.getY(j)>0?eave(4.896,t,side)[1]-.033-4.047:0;
        position.setY(j,y);
        uv.setXY(j,y/1.85+i*.27,position.getZ(j)+i*.13);
      }
      plank.geometry.computeVertexNormals();
      if(i>-17){
        const seam=z-.1075,h=eave(4.94,Math.abs(seam-3.75)/4.71,side)[1]-4.18;
        box(p,wood,side*4.935,4.13+h/2,seam,.013,h,.012);
      }
    }
    box(p,m.exterior,side*4.95,4.074,3.75,.142,.116,7.98);
    elevation(p,side*5.021,4.074,3.75,side*PI/2,b=>{
      frieze(b,m,carving,0,0,7.87,.104,27);
    });
    for(let i=-3;i<=3;i++){
      const z=3.75+i*1.076;
      const [,y]=eave(5.03,Math.abs(i)*1.076/4.71,side);
      const h=y-.22,base=4.132,shoulder=h-.151;
      // Seat each purlin on a block, including the short outer pair.
      const rise=shoulder-base;
      if(rise>.13){
        box(p,trim,side*4.978,base+rise/2,z,.123,rise,.132);
        box(p,wood,side*4.981,base+.031,z,.154,.063,.21);
        box(p,trim,side*4.99,shoulder-.039,z,.194,.081,.181);
      }else if(rise>0)box(p,wood,side*5,base+rise/2,z,.217,rise,.25);
      branch(p,trim,[side*4.84,h,z],[side*5.22,h,z],.108,.108,24);
      branch(p,wood,[side*5.212,h,z],[side*5.247,h,z],.093,.086,24);
      box(p,wood,side*5,shoulder+.033,z,.245,.066,.263);
      if(i!==0)elevation(p,side*5.247,h,z,side*PI/2,b=>{
        blossom(b,m.lacquer,0,0,0,.075,6);
      });
    }
    elevation(p,side*5.276,5.355,3.75,side*PI/2,b=>pendant(b,m));
    // Corner returns close the triangular opening between the gable
    // lining, the tie and the two projecting eaves.
    for(const s of [-1,1]){
      const at=(t,drop)=>{
        const point=eave(side*4.91,t,s);
        point[1]-=drop;
        return point;
      };
      moulding(p,wood,Array.from({length:10},(_,i)=>at(.758+i*.018,.032)),
        [[-.17,-.184],[.064,-.184],[.085,-.157],[.085,0],[-.17,0]],[side,0,0]);
      box(p,wood,side*4.83,4.048,3.75+s*3.87,.23,.13,.38,.008);
    }
    // The inner supports follow the jambs rather than hanging over the
    // open door. Each arm projects far enough to carry the gable tie.
    const jambs=wallBays.slice(1,3);
    const posts=[...gablePosts,...gableTrim,...jambs].sort((a,b)=>a-b);
    for(const [index,z] of posts.entries()){
      if(jambs.includes(z)){
        box(p,trim,side*4.608,3.335,z,.159,.277,.132);
        box(p,wood,side*4.616,3.232,z,.17,.06,.182);
      }
      box(p,wood,side*4.612,3.575,z,.205,.16,.183);
      box(p,trim,side*4.633,3.661,z,.277,.079,.247);
      box(p,wood,side*4.737,3.773,z,.467,.155,.178);
      box(p,trim,side*4.877,3.893,z,.216,.1,.255);
      box(p,wood,side*4.892,3.976,z,.253,.088,.444);
      // Project the square tenon past the tie. The peg sits in its shoulder.
      box(p,wood,side*5.014,3.773,z,.096,.093,.109);
      branch(p,trim,[side*5.059,3.773,z],[side*5.069,3.773,z],.016,.014,8);
      for(const dir of [-1,1]){
        const next=posts[index+dir];
        if(next===undefined||Math.abs(next-z)<.7)continue;
        // Preserve a shoulder-width of daylight between opposing tips.
        const w=Math.min(.269,Math.abs(next-z)/2-.18);
        elevation(p,side*4.89,3.943,z,side*PI/2,b=>{
          spandrel(b,m,-side*dir*.119,0,0,-side*dir,w,.18,.127,true);
        });
      }
    }
    ridgeEnd(p,m.roof,side);
  }
  ridge(p,m.roof);
}
