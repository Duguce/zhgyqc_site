// Deterministic, offline material and irradiance bake. Node 22+, no browser,
// no network. Linear maps must bypass Hugo's colour image processing.
import './models/lanterns.mjs';
import {wallLight} from '../nest/interior/lighting.mjs';
import {wallBays,doorZ,valleyPosts,gablePosts,gableTrim,span,tieHalf,battenHalf,frameWidth} from '../nest/architecture/grid.js';
import {bayPitch,platformHalf,platformRail,railHalf} from '../nest/architecture/trail.js';
import {paintedSilk} from './textures/silk.mjs';
import {lossless,sharp} from './textures/lossless.mjs';
import {readFile,writeFile} from 'node:fs/promises';

const root=new URL('../../../assets/xiaoman/nest/cascade/',import.meta.url);
async function emit(name,w,h,sample){
  const file=new URL(name+'.webp',root);
  const bytes=await lossless(w,h,(x,y)=>sample(x,h-1-y).map(v=>255*v));
  if(process.argv.includes('--check')){
    const saved=await sharp(await readFile(file)).raw().toBuffer();
    if(!saved.equals(await sharp(bytes).raw().toBuffer()))throw Error('Rebake '+name);
  }else await writeFile(file,bytes);
}
const {sin,cos,abs,exp,hypot,min,max,floor}=Math;
const clamp=x=>min(1,max(0,x)),mix=(a,b,k)=>a+(b-a)*k;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
function noise(x,y,n,m=n){
  x*=n;y*=m;
  const i=floor(x),j=floor(y),u=smooth(x-i),v=smooth(y-j);
  function hash(a,b){
    let t=Math.imul((a%n+n)%n,375761393)^Math.imul((b%m+m)%m,668265263);
    t=Math.imul(t^(t>>>13),1274126177);
    return ((t^(t>>>16))>>>0)/4294967296-.5;
  }
  return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
}
// RG = tangent normal XY. B = correlated pore, albedo and roughness variation.
const finishes={
  lime:(x,y,a,b,c,d)=>.39*a+.24*b+.12*c+.1*d+.14*noise(x,y,15,65)+.22*min(0,d+.24),
  chalk:(x,y,a,b,c,d)=>{
    // A thin chalk repair softens the old dragged marks. Vary the pitch
    // of the finishing pass and leave a shallow lip at its feather edge.
    const patch=noise(x+.014*b,y+.037*a,7,5)+.34*a;
    const fill=smooth((patch-.088)*9);
    const blade=noise(x,y+.024*a+.012*b,9,53);
    const ridge=exp(-48*abs(blade-.16))*smooth(4*b+.3);
    return .25*a+.16*b+.058*fill+(.07*c+.075*d+.1*blade+.083*ridge)*(1-.39*fill);
  },
  elm:(x,y,a,b,c,d)=>{
    const v=y+.021*a+.005*b;
    return .18*a+.09*d+.23*noise(x,v,9,164)+.33*noise(x,v,3,44)+.38*min(0,noise(x,v,22,297)+.2);
  },
  fired:(x,y,a,b,c,d)=>.26*a+.29*b+.16*c+.12*d+.35*min(0,d+.3),
  granite:(x,y,a,b,c,d)=>.45*a+.29*b+.24*c+.16*d-.35*exp(-40*abs(noise(x+.04*b,y,7))),
  washi:(x,y,a,b,c,d)=>{
    // Short strands caught in a long laid fibre. The denser knots are
    // darker in transmission and break up the even loom direction.
    const strand=noise(x,y+.008*b,11,203);
    const cross=noise(x+.006*c,y,131,7);
    const knot=smooth((strand+.32*cross-.21)*6);
    return .154*a+.098*b+.15*d+.19*strand+.088*cross-.12*knot;
  },
  bronze:(x,y,a,b,c,d)=>.33*b+.17*c+.09*d+.16*noise(x,y,8,208),
  nap:(x,y,a,b,c,d)=>.28*c+.32*d+.09*sin(x*2*Math.PI*97)*cos(y*2*Math.PI*71)
};
for(const [key,fn] of Object.entries(finishes)){
  const size=['elm','lime','granite','chalk'].includes(key)?512:256;
  const heights=new Float32Array(size*size);
  for(let i=0;i<heights.length;i++){
    const x=i%size/size,y=floor(i/size)/size;
    heights[i]=fn(x,y,noise(x,y,4),noise(x,y,17),noise(x,y,93),noise(x,y,size));
  }
  const at=(x,y)=>heights[((y+size)%size)*size+(x+size)%size];
  await emit(key,size,size,(x,y)=>[.5+.48*(at(x-1,y)-at(x+1,y)),.5+.48*(at(x,y-1)-at(x,y+1)),.5+at(x,y)]);
}

// Eight projections of the building in metres. R stores static contact AO,
// G stores diffuse skylight, B stores warm bounce from the lanterns.
// Independent channels allow day, dusk and night with one light atlas.
function field(bay,u,v){
  const x=u*10-5,y=v*4.5,z=u*8-.25;
  const distance=(x,edges)=>min(...edges.map(a=>abs(x-a)));
  const shade=(d,w)=>exp(-max(0,d)/w);
  const glow=(x,y,r)=>1/(1+(x*x+y*y)/(r*r));
  const edge=(d,s=.1)=>1-.33*shade(d,s)-.19*shade(d,.021);
  const corner=edge(4.02-y,.41)*edge(y-.1,.22);
  const posts=distance(z,wallBays);
  // Soft contact from the scroll brackets. The web tapers away from
  // the post, leaving open plaster beneath the pierced tip.
  const bracket=(dx,dy,w,h)=>{
    const t=clamp(dx/w);
    const depth=h*(1-t)*(.96-.77*t);
    const d=hypot(max(0,dx-w),max(0,dy-depth,-dy));
    return 1-.24*shade(d,.071)-.11*shade(d,.18);
  };
  if(bay<2){
    const out=bay===1;
    const radius=hypot(x,y-2.17);
    const gap=distance(abs(x),out?valleyPosts:[...valleyPosts,2.44])-.072;
    const cabinet=hypot(max(0,abs(x-2.63)-.82),max(0,y-2.61));
    // Only the centre bay has a projecting window sill. The two
    // horizontal rails continue across the full outer elevation.
    const sill=hypot(max(0,abs(x)-2.12),abs(y-.62));
    const apron=out?edge(sill-.055,.096)*edge(abs(y-.46)-.05,.071)*edge(abs(y-.22)-.05,.063):edge(y-.65,.086);
    const f=corner*edge(gap)*edge(radius-1.65,.135)*apron;
    const trim=out?1-.43*shade(3.94-y,.67):1-.56*shade(cabinet,.22)-.27*glow(x+2.7,y-1.7,.71);
    const reveal=shade(radius-1.63,1.07);
    const daylight=out?shade(radius-1.63,1.28):reveal*trim*(.73+.27*glow(0,y-1.28,1.18));
    const corbel=out?(abs(x)>1.92?bracket(max(0,gap),3.59-y,.47,.36):1):
      bracket(abs(abs(x)-4.245),3.682-y,.622,.383);
    const lintel=out?edge(abs(y-3.664)-.078,.12):edge(abs(y-3.83)-.05,.1);
    const blind=1-.25*shade(hypot(max(0,abs(x)-1.765),max(0,3.523-y,y-3.81)),.106);
    return [f*trim*corbel*lintel*blind,daylight,out?glow(abs(x)-3,y-3.12,.55):0];
  }
  if(bay===2){
    const dx=abs(z-doorZ);
    const jamb=hypot(max(dx-1.94,0),max(0,y-3.09));
    const ledge=1-.26*shade(abs(y-3.48)-.03,.16);
    const screen=1-.21*shade(abs(dx-1.89)-.056,.085)*smooth((3.25-y)*6);
    const beam=distance(z,[...gablePosts,...gableTrim])-.06;
    const head=bracket(abs(1.86-dx),2.81-y,.55,.41);
    const tie=edge(abs(y-3.8)-.062,.17);
    return [corner*edge(beam)*edge(jamb,.16)*screen*ledge*head*tie*edge(y-.29,.22)*edge(abs(y-3.47)-.04,.07)*(1-.55*shade(3.81-y,.64)),
      .7*smooth((3.72-y)*1.6),glow(dx-1.28,y-2.32,.55)];
  }
  if(bay<=4){
    const rear=bay===4;
    const d=rear?distance(x,[-4.42,-2.652,-.884,.884,2.652,4.42]):posts;
    const f=edge(d-.137,.18)*edge(distance(y,[.63,2.96,3.75])-.128,.23);
    const bounce=.84+.16*glow(0,y-1.4,1.45);
    // The roof masks the sky above the window. The back wall receives
    // a broader, weaker reflection than either of the side bays.
    const sky=rear?.34*glow(x,y-1.6,3.6):.85*glow(z-1.54,y-1.79,2.24)+.16*glow(z-2.8,y-3,1.1);
    const shoulder=rear?bracket(abs(abs(x)-4.245),3.68-y,.622,.383):
      1-.4*shade(hypot(max(0,posts-.148),max(0,3.28-y)),.113);
    const rail=edge(abs(y-3.1)-.04,.075)*edge(abs(y-.659)-.042,.068);
    // The two sconces share one side elevation. Occlude under the
    // mounting board. Each cap cuts a soft notch in the vertical spill.
    const dx=abs(z-wallLight[2]),dy=abs(y-wallLight[1]);
    const seat=hypot(max(dx-.096,0),max(dy-.174,0));
    const contact=rear?1:1-.55*shade(seat,.033)-.14*shade(seat,.11);
    const cutoff=1-.7*smooth((dy-.11)*9)*shade(dx-.055,.108);
    const paper=glow(dx,1.17*max(dy-.084,0),.225);
    // Project the hanging (0.68 scale) beside its own rails. The west
    // elevation uses the same atlas but has a door opening in this bay.
    // The upper cord disappears into the lintel before the transom.
    let screen=1;
    if(!rear&&abs(z-doorZ)<.846&&y<2.84){
      const rise=y-(2.952-1.694*.68);
      const drop=smooth((.585-rise)/1.17);
      const dz=abs(z-doorZ-.024-.017*drop);
      const hem=hypot(max(0,dz-.7),max(0,abs(rise+.018)-.585));
      const pole=hypot(max(0,dz-.744),rise+.61);
      const cord=abs(dz-.68*.897+.228*(rise-.594));
      const thread=shade(cord,.014)*smooth((rise-.59)*34);
      const mask=.33*shade(hem,.019+.032*drop)+.21*shade(pole,.029)+.19*thread;
      screen-=mask*smooth((.846-abs(z-doorZ))/.072)*smooth((2.84-y)/.055);
    }
    // Broken tide just above the rail, with the strongest staining at
    // the edges of each timber bay where the surface dries last.
    const stain=shade(y-.718-.07*noise(u,v,16,7)-.026*noise(u,v,89,12),.091);
    const dry=1-stain*(.053+.115*shade(d-.12,.21));
    return [f*corner*bounce*shoulder*rail*contact*screen*dry,sky*corner*screen,rear?0:
      contact*cutoff*(.88*paper+.2*glow(dx,dy,.67))];
  }
  if(bay===5||bay===6){
    const depth=v*8-.25;
    const rim=min(4.3-abs(x),depth-.15,7.27-depth);
    const day=glow(x,depth-1.21,2.42);
    if(bay===6){
      // Trace both sides of every frame. At the unequal bays the inner
      // shadow follows the rebate rather than repeating a square tile.
      const side=span/2-abs(x-Math.round(x/span)*span)-battenHalf;
      const end=distance(depth,wallBays)-tieHalf;
      const central=abs(x)<span/2;
      const timbers=edge(end,.17)*edge(side,central?.126:.09);
      const inner=1-.34*shade(abs(min(side,end)-frameWidth),.044);
      const corner=1-.17*shade(hypot(side,end)-frameWidth,.098);
      const near=wallBays.filter(z=>z<=depth).at(-1)??0;
      // The near timber screens the top of the window. Its penumbra
      // widens across the rear bays. Retain some diffuse return.
      const foot=depth-near-tieHalf;
      const beam=1-.56*shade(foot,.12+.071*depth);
      const window=glow(x*.83,depth-.31,2.92)*beam;
      const fan=glow(x+4.36,(depth-doorZ)*.87,1.4);
      const wall=.32*glow(abs(x)-wallLight[0],depth-wallLight[2],1.34);
      return [edge(rim,.49)*timbers*inner*corner,(.97*window+.33*fan)*timbers,wall*timbers];
    }
    const furniture=hypot(max(abs(x)-1.55,0),max(abs(depth-1.67)-.76,0));
    const feet=hypot(abs(x)-1.412,abs(depth-1.67)-.551);
    const seam=max(abs(x)-2.315,abs(depth-2.54)-1.905);
    const carpet=1-.34*shade(abs(seam-.008),.018);
    const cabinet=hypot(max(0,abs(x-2.63)-.82),max(0,abs(depth-.56)-.263));
    const alcove=hypot(max(0,abs(x+2.74)-.72),max(0,abs(depth-.52)-.315));
    const occlusion=(1-.54*shade(cabinet,.19))*(1-.24*shade(alcove,.28))*(1-.33*shade(furniture,.48));
    return [carpet*edge(rim,.38)*occlusion*edge(feet-.08,.06),day*occlusion,.77*glow(x+4.3,depth-2.8,1.44)+
      .19*occlusion*glow(abs(x)-wallLight[0],depth-wallLight[2],.73)];
  }
  const run=u*16,across=abs(v-.5)*2*platformHalf;
  const along=run/bayPitch;
  const shoe=min(hypot(run-bayPitch*min(1,Math.round(along)),across-platformRail),
    hypot(run-bayPitch*max(1,Math.round(along)),across-railHalf));
  const rail=mix(platformRail,railHalf,smooth((along-.96)/.08));
  return [edge(rail+.04-across,.17)*edge(shoe-.064),
    .6+.3*exp(-across*across*5),glow(run-.2,across-1.28,1.08)];
}
await emit('silk',...paintedSilk());
await emit('irradiance',1024,1024,(x,y)=>field(floor(x/512)+2*floor(y/256),clamp((x%512-2)/507),clamp((y%256-2)/251)));
