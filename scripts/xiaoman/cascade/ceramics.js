import * as T from 'three';
import {V,post,ring,mesh,contact,surface} from './studio.js';

// Wrap a swatch from the classic artwork around a stationary body. Mirror
// alternating sections so the glaze has no seam at the back of the cup.
function swatch(g,map,x,y,w,h){
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=1-Math.abs(uv.getX(i)*4%2-1);
    // Lathe UVs are indexed by profile knot, not accumulated height.
    const v=g.type==='LatheGeometry'?g.attributes.position.getY(i)/g.parameters.points.at(-1).y:uv.getY(i);
    uv.setXY(i,(x+w*u)/map.image.width,1-(y+h*(1-Math.min(1,v)))/map.image.height);
  }
  return g;
}
function turn(profile){
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64);
}

export function ceramics(cup,m,soft){
  const glaze=surface(0xffffff,{map:m.fixtures,roughness:.46,envMapIntensity:.35});
  const porcelain=surface(0xb09072,{roughness:.38});
  const cork=surface(0xc78448,{map:m.wall.map,bumpMap:m.wall.map,bumpScale:.018});
  const liquid=surface(0x612706,{roughness:.13,envMapIntensity:.45});
  post(cup,cork,0,.009,0,.159,.16,.018,64);
  ring(cup,cork,0,.016,0,.157,.003,true);
  const body=turn([[0,0],[.089,0],[.099,.002],[.107,.009],[.113,.026],[.116,.058],
    [.116,.211],[.115,.225],[.11,.229]]);
  mesh(cup,swatch(body,m.fixtures,594,192,132,135),glaze,0,.018,0);
  mesh(cup,turn([[.11,.229],[.105,.228],[.104,.219],[.104,.174],[0,.174]]),porcelain,0,.018,0);
  ring(cup,m.gold,0,.245,0,.111,.004,true);
  post(cup,liquid,0,.207,0,.104,.104,.002,64);
  ring(cup,liquid,0,.208,0,.102,.002,true);
  const handle=new T.CatmullRomCurve3([V(-.107,.202,0),V(-.161,.201,0),
    V(-.192,.163,0),V(-.191,.099,0),V(-.154,.06,0),V(-.106,.061,0)]);
  mesh(cup,swatch(new T.TubeGeometry(handle,32,.015,12),m.fixtures,607,199,112,95),glaze);
  cup.rotation.y=.22;
  contact(cup,soft,0,.001,0,.29,.27,.62);
}
