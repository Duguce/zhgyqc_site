import * as T from 'three';
import {batch,box,branch,group,mesh,PI,surface,V} from '../core/studio.js';
import {dressTimber} from '../materials/timber.js';
import {stillLife} from './still-life.js';

// The elevation is a texture atlas, never a depth field. All four
// compartments share one conversion between the artwork and world units.
const scale=1.64/1024,top=2.58,rail=22;
const tiers=[[20,316],[336,580],[600,837],[857,1102]];
const y=v=>top-scale*v;

function frame(shelf,m,art){
  function trim(x0,y0,x1,y1,source=x0){
    const g=new T.PlaneGeometry((x1-x0)*scale,(y1-y0)*scale);
    const {uv}=g.attributes;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,(source+(x1-source)*uv.getX(i))/1024,1-(y1-(y1-y0)*uv.getY(i))/1536);
    }
    mesh(shelf,g,art,(x0+x1-1024)*scale/2,y((y0+y1)/2),.263);
  }
  for(const side of [-1,1]){
    const x=side*(512-rail/2)*scale;
    box(shelf,m.oak,x,y(768),0,rail*scale,1536*scale,.524,.003);
    trim(side<0?0:1024-rail,0,side<0?rail:1024,1536);
    for(const end of [-1,1])box(shelf,m.oak,.749*side,.062,end*.192,.101,.124,.106,.007);
  }
  function board(a,b){
    box(shelf,m.oak,0,y((a+b)/2),0,(1024-2*rail)*scale,(b-a)*scale,.524);
    // The painted vine crosses the first fascia. Sample clean grain here.
    trim(rail,a,1024-rail,b,a===316?302:rail);
  }
  board(0,20);
  tiers.forEach(([,b],i)=>board(b,tiers[i+1]?.[0]??1536));
  box(shelf,m.wood,0,top+.018,0,1.706,.036,.571,.008);
  box(shelf,m.oak,0,.1,0,1.63,.054,.509,.006);
  box(shelf,m.oak,0,1.35,-.23,1.59,2.45,.046);
  // Recessed joinery, darker at the sides and under the shelf above.
  const lining=surface(0xbaac9e,{map:m.oak.map,vertexColors:true,roughness:.9});
  for(const [a,b] of tiers){
    const g=new T.PlaneGeometry(980*scale,(b-a)*scale,16,6);
    const {uv}=g.attributes,shades=[];
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const f=(.28+.31*(1-v)+.29*(1-u)**1.6)*(.55+.45*Math.sin(PI*u)**.38)*(.6+.4*Math.sin(PI*v)**.45);
      // A quiet grey cast in the two recesses furthest from the front.
      const dust=.15*(2*u-1)**4*(1-v)**6;
      shades.push(f+.37*dust,f+.69*dust,f+dust);
      uv.setXY(i,v*.28+a*.007,u*.98);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    mesh(shelf,g,lining,0,y((a+b)/2),-.205);
  }
}

function sword(shelf,m){
  const axis=2.805;
  // Each saddle touches the sheath from below. The upright does not
  // continue through the centreline or intersect the guard.
  for(const x of [-.52,.245]){
    const radius=.029+.022*(x+.75)/1.092;
    const seat=axis-radius;
    box(shelf,m.oak,x,2.63,0,.156,.028,.27,.008);
    box(shelf,m.wood,x,(seat-.016+2.644)/2,0,.06,seat-.016-2.644,.085,.006);
    box(shelf,m.brass,x,seat-.008,0,.074,.016,.16,.004);
    for(const s of [-1,1]){
      box(shelf,m.wood,x,seat+.023,s*(radius+.012),.058,.046,.021,.006);
    }
  }
  const blade=group(shelf,0,axis,0,'sword');
  branch(blade,m.tile,[-.75,0,0],[.342,0,0],.029,.051,24);
  for(const [x,r] of [[-.75,.035],[-.446,.04],[.134,.051],[.305,.054],[.65,.044]])
    branch(blade,m.gold,[x,0,0],[x+.037,0,0],r,r,24);
  box(blade,m.gold,.363,0,0,.045,.222,.09,.018);
  branch(blade,m.rug,[.385,0,0],[.65,0,0],.034,.034,20);
  for(let j=0;j<9;j++){
    const x=.397+.029*j;
    branch(blade,m.brass,[x,0,0],[x+.004,0,0],.035,.035,14);
  }
  // The cord rests on the cap, turns over its front edge, then hangs free.
  const silk=surface(0x862e1f,{roughness:.87});
  const path=new T.CatmullRomCurve3([
    V(.672,-.033,0),V(.66,-.158,.046),V(.653,-.182,.092),V(.644,-.184,.155),V(.633,-.184,.245),
    V(.626,-.183,.279),V(.622,-.199,.304),V(.62,-.247,.312)
  ]);
  mesh(blade,new T.TubeGeometry(path,32,.005,6),silk);
  branch(blade,m.gold,[.62,-.247,.312],[.62,-.274,.312],.012,.014,12);
  for(let j=0;j<12;j++){
    const dx=Math.cos(j*PI/6),dz=Math.sin(j*PI/6);
    branch(blade,silk,[.62+.007*dx,-.274,.312+.007*dz],
      [.62+.017*dx,-.378-.004*Math.sin(5*j),.312+.017*dz],.004,.005,5);
  }
}

export function cabinet(scene,m,soft){
  const shelf=group(scene,2.63,0,.56,'decor');
  const art=surface(0xfffdf9,{map:m.cabinet,roughness:.92,envMapIntensity:.38});
  frame(shelf,m,art);
  const objects=group(shelf,-.82,top,0);
  objects.name='ShelfContents';
  objects.scale.setScalar(scale);
  stillLife(objects,m,soft,tiers.map(([,bottom])=>bottom));
  sword(shelf,m);
  dressTimber(shelf);
  batch(shelf);
  return shelf;
}
