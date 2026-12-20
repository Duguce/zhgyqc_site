// Bake the painted surfaces once. The exported GLB needs no custom shader,
// canvas implementation, CDN textures or runtime random numbers.
import {crc32,deflateSync} from 'node:zlib';
import {pleatAxis} from './pleat.mjs';
import {stemFraction} from './plumes.mjs';
import {PI,cos,sin,ramp} from './geometry.mjs';

function chunk(type,data) {
  const block=Buffer.alloc(12+data.length);
  block.writeUInt32BE(data.length);
  block.write(type,4);
  data.copy(block,8);
  block.writeUInt32BE(crc32(block.subarray(4,-4)),block.length-4);
  return block;
}
function png(n,sample) {
  const header=Buffer.alloc(13);
  header.writeUInt32BE(n);
  header.writeUInt32BE(n,4);
  header[8]=8;
  header[9]=2;
  const stride=n*3+1;
  const raw=Buffer.alloc(n*stride);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const rgb=sample((i+.5)/n,(j+.5)/n);
    for(let k=0;k<3;k++) raw[j*stride+1+i*3+k]=Math.round(Math.min(255,Math.max(0,rgb[k])));
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const spot=(x,y,r,edge=.012)=>ramp(r+edge,r-edge,Math.hypot(x,y));

function jade(side) {
  return png(384,(u,v)=>{
    const x=(u-.454)*2.85,y=(v-.564)*2.06;
    const r=Math.hypot(x,y),a=Math.atan2(y,x);
    const glint=sin(67*a+sin(17*a)*3)+.52*sin(113*a);
    let iris=mix([20,32,59],[31,153,150],ramp(-.62,.51,y));
    iris=mix(iris,[231,239,131],ramp(.23,.86,y+glint*.046));
    iris=mix(iris,[15,32,52],ramp(.82,1,r));
    iris=mix(iris,[18,25,40],spot(x*1.42,y+.024,.439,.022));
    let c=mix([255,243,227],iris,spot(x,y,1.015));
    c=mix(c,[34,23,39],ramp(.5,.03,v)*.75);
    // Both corneas reflect the same window, on the viewer's left.
    const dx=(x+.286*side)*.88,dy=y+.336;
    c=mix(c,[255,174,45],spot(dx,dy,.308,.126)*.49);
    c=mix(c,[255,173,45],spot(dx,dy,.223));
    c=mix(c,[255,255,245],spot(dx,dy+.019,.177));
    c=mix(c,[246,255,244],spot((x-.49*side)*.87,y-.36,.087));
    return mix(c,[240,255,223],spot(x-.69*side,y-.213,.035)*.8);
  });
}

// A tapered shaft with alternating barbs on the two sides of the vane.
// Bake the fine strokes into the colour map so mipmaps filter them at rest
// and in motion. Flight feathers and coverts share the same UV frame.
function feather(u,t,grain,ear) {
  const s=2*u-1,edge=Math.abs(s);
  const axis=s-.053*sin(7*t+.3)*sin(PI*t);
  const arc=t-.255*Math.abs(axis)**1.34+.027*s;
  const barb=sin(arc*153+3*sin(arc*24))+.58*sin(arc*301+sin(arc*48));
  const comb=ramp(.02,.27,edge)*ramp(1,.86,edge);
  const brush=sin(19*s+5*t)+.42*sin(36*s+11*t);
  const light=2.9*barb*comb+grain*.77+4*brush;
  const quill=ramp(.044,.003,Math.abs(axis))*ramp(.91,.28,t);
  if(!ear) {
    const seam=ramp(.74,.97,edge)*ramp(.19,.66,t);
    const line=sin(PI*t)*ramp(.034,.008,Math.abs(edge-.78));
    const honey=mix([255,246,224],[225,157,108],seam);
    return honey.map(c=>c+light+quill*33+line*27-27*ramp(.38,.01,t)-13*seam);
  }
  const flow=t+.137*edge+.001*barb*comb+.003*brush;
  const base=mix([255,248,234],[255,212,148],ramp(.21,.401,flow));
  const blue=mix([93,142,222],[24,46,108],.68*ramp(.49,.995,t)+.21*edge);
  const ink=mix(base,blue,ramp(.358,.435,flow));
  const width=.009+.156*ramp(.687,.29,t);
  const vein=ramp(width+.016,width*.5,Math.abs(axis))*ramp(.14,.31,t)*ramp(.697,.509,t);
  const branch=Math.abs(axis-.53-.18*sin(t*7));
  const split=ramp(.081,.008,branch)*ramp(.282,.417,t)*ramp(.567,.427,t);
  const shade=mix(ink,[255,159+51*t,43],Math.max(vein*.99,split*.83));
  // Taper the pale barbs before the navy tips; paint in atlas space
  // so distant feathers use the same filtered highlights as close-ups.
  const glint=ramp(.117,.012,Math.abs(axis+.41-.19*sin(5*t)))*ramp(.4,.59,t)*ramp(.97,.68,t);
  // A second, offset brush mark catches the rolled edge of the vane.
  const roll=axis-.581+.145*sin(7*t);
  const sweep=ramp(.108,.012,Math.abs(roll))*ramp(.49,.69,t)*ramp(.986,.821,t);
  const hollow=ramp(.258,.022,Math.abs(roll+.188))*ramp(.365,.68,t)*ramp(1,.847,t);
  return shade.map(c=>c+light+quill*8+glint*49+58*sweep-24*hollow-21*edge**4*ramp(.3,.56,t));
}

// Keep the full collar resolution in the upper half. The lower two
// panels follow the tension lines in the ends and the returning loops.
function linen(){
  return png(1024,(u,v)=>{
    const bow=v>.5,loop=bow&&u>.5;
    const x=bow?(u-(loop?.751:.249))/.236:2*u-1;
    const t=bow?(v-.504)/.488:(v-.004)/.489;
    // Bias-cut twill follows the folds in the atlas. Mipmaps filter
    // the fine yarns at distance, leaving the broader dye variations.
    const bias=.021*sin(7*x+2*t)+.012*sin(9*t-4*x);
    const yarn=(t+bias)*(bow?78:114),warp=(u+.012*sin(5*t+3*x))*(bow?151:181);
    const twist=sin(2*PI*yarn+1.5*sin(2*PI*warp));
    const thread=cos(2*PI*warp+.38*twist);
    const twill=cos(2*PI*(warp-yarn)*.33+.48*thread);
    const nap=5*twist+4*thread+4.6*twill+3*sin(31*x+6*t)+2.7*sin(49*t+9*x);
    const picket=(along,across)=>ramp(.016,.005,Math.abs(across))*ramp(-.36,.24,cos(2*PI*along));
    if(!bow) {
      const fold=ramp(.899,.986,t)+.31*ramp(.07,.01,t);
      const hem=t-.858-.006*sin(16*x);
      const seam=ramp(.029,.004,Math.abs(hem));
      const stitch=picket(u*26+.08*sin(13*x),hem-.021);
      const lip=ramp(.02,.001,Math.abs(hem-.063));
      const lap=t+.46*x*Math.sqrt(Math.max(0,1-x*x))*sin(PI*t);
      // Let the upper fold cast a tapering shadow across the bias.
      const valley=ramp(.103,.008,Math.abs(lap-.432));
      const ridge=ramp(.07,.014,Math.abs(lap-.561))*ramp(.75,.21,Math.abs(x));
      const tuck=ramp(.65,.34,lap)*ramp(.03,.36,t);
      const light=nap+17*lip-38*fold-54*seam-39*valley+28*ridge-22*tuck;
      return [243+light+53*stitch,231+light+78*stitch,222+light+65*stitch];
    }
    const edge=Math.abs(x),gather=1-ramp(.08,loop?.92:.64,t);
    const ridge=loop?x-pleatAxis(t):x-.38+.64*t+.07*sin(5*t);
    const pleat=Math.exp(-19*ridge*ridge)*gather;
    const roll=loop?ramp(.6,.92,t)*ramp(1,.94,t):0;
    const tuck=loop?ramp(.33,.09,t)*ramp(.9,.15,edge):0;
    const glint=Math.exp(-43*(ridge-.31)**2)*gather;
    const seam=ramp(.045,.012,Math.abs(edge-.815));
    const stitches=ramp(.044,.012,Math.abs(edge-.765))*ramp(-.23,.23,cos(PI*t*(loop?34:62)));
    const shade=57*pleat+31*tuck-18*roll+38*seam+58*ramp(.77,1,edge)+30*ramp(.31,.08,t);
    const tone=235+nap-shade+35*glint+42*stitches+7*sin(7*x+4*t);
    return [tone,tone-15+37*stitches,tone-19+46*stitches];
  });
}

function fibres(plume,fan=false,region="coat") {
  const n=plume?512:region==="mask"?896:768,mask=new Float32Array(n*n);
  let seed=region==="bib"?624:region==="mask"?257:408;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<(plume?2400:region==="mask"?19700:13900);i++) {
    const x0=random()*n,y0=random()*n;
    const w=(i<360?8:1.05)*(1+random());
    const len=(plume?145:i<360?106:region==="bib"?77:45)*(1+random());
    const tilt=(random()-.5)*(plume?.29:.56),bend=(random()-.5)*(plume?.24:.32);
    const value=(random()-.51)*(i<360?23:plume?11:region==="mask"?16:21);
    for(let j=0;j<len;j++) {
      const t=j/len,weight=sin(t*PI);
      const x=x0+(tilt*t+bend*weight)*len;
      const b=w*weight*(plume?1:1.42-.89*t)+.5;
      for(let k=Math.ceil(x-b);k<x+b;k++) {
        const idx=(Math.floor(y0+j)%n)*n+(k+n)%n;
        mask[idx]+=value*weight*(1-Math.abs(k-x)/b);
      }
    }
  }
  return png(n,(u,v)=>{
    const fibre=mask[Math.floor(v*n)*n+Math.floor(u*n)];
    if(fan&&v<.815) return feather(u,Math.max(0,Math.min(1,(v-.004)/.8)),fibre,true);
    if(plume&&!fan)return feather(u,v,fibre,false);
    return plume?[249+fibre,234+fibre,238+fibre]:[249+fibre*.58,242+fibre*.98,235+fibre*1.15];
  });
}

// Both sides of the brush use the same longitudinal field. Long, curved
// strokes carry the blue through the cream. Short strokes pick out the tips.
function cloudPaint() {
  const n=704;
  const marks=new Float32Array(n*n);
  let seed=1302;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<6600;i++) {
    const broad=i<480;
    const start=random(),center=random();
    const length=(broad?.127:.062)*(.35+random());
    const width=(broad?.032:.0031)*(.38+random());
    const slope=(random()-.62)*.68,bend=(random()-.38)*.21;
    const tone=(random()-.52)*(broad?32:21);
    for(let j=0;j<length*n;j++) {
      const k=j/(length*n),arc=sin(k*PI);
      const row=Math.floor(start*n)+j;
      if(row>=n) break;
      const x=n*(center+length*(slope*k+arc*bend));
      const w=.62+n*width*arc*(1.47-1.16*k);
      for(let col=Math.max(0,Math.ceil(x-w));col<Math.min(n,x+w);col++) {
        marks[row*n+col]+=tone*arc*(1-Math.abs(x-col)/w);
      }
    }
  }
  // Broad, swept locks meet under the gold spiral.
  const locks=[
    [.053,.133,.511],[.224,.144,.428],[.381,.128,.541],
    [.602,.156,.438],[.787,.132,.522],[.943,.101,.444]
  ];
  return png(n,(u,v)=>{
    const f=(v-stemFraction)/(1-stemFraction);
    // UV rows at both poles are uniform, including the reserved inlay swatch.
    if(v<.012||v>.988) return [255,255,255];
    const bend=.098*sin(7.3*f-.37)*ramp(-.62,.14,f)+.014*sin(13*v);
    const x=u+bend*4*u*(1-u);
    const grain=marks[Math.floor(v*n)*n+Math.floor(x*n)];
    const streak=x+.016*sin(13*v+19*x);
    const wave=sin(32*streak+6*v)+.44*sin(56*x-14*v)+.22*sin(109*x+16*v);
    const highlight=ramp(.2,.94,sin(18*x+.315*wave+8*v))*ramp(.16,.26,v)*ramp(.66,.49,v);
    const curlShade=sin(13*streak+5*v)*ramp(.18,.44,v)*ramp(.71,.54,v);
    // Broken, tapering strokes around the turn soften the broad blue
    // contour, with no extra strands or per-frame texture samples.
    const mark=sin(26*x+4*v+.34*wave+1.2*sin(15*v+10*x));
    const brush=ramp(.24,.97,mark)*ramp(.21,.44,v)*ramp(.7,.54,v);
    // Tapered tufts run around the elbow and break into shorter down
    // on the cream tip. Their shadow and crest share one curved path.
    const path=streak+.046*sin(9*v+3*x);
    const band=sin(39*path+5*v+.45*sin(13*path-23*v));
    const tuft=ramp(.12,.93,cos(24*v+6*path))*ramp(.1,.29,v)*ramp(.93,.76,v);
    const light=grain+wave*2.5+11*highlight+7*curlShade+12*brush+
      tuft*(21*ramp(.34,1,band)-13*ramp(-.2,-1,band));
    const tip=ramp(.04,.544,f);
    const blue=mix([31,62,131],[123,151,220],.23+.54*tip+.074*wave);
    const gold=mix([250,211,179],[253,236,215],ramp(.31,.591,f));
    const root=(v/stemFraction)+.037*wave+.036*cos(x*7)+grain*.0016;
    let color=mix([255,230,199],blue,ramp(.185,.31,root));
    if(f>0) {
      let edge=.334+.006*wave-.021*(x-.4);
      for(const [center,width,height] of locks) {
        const turn=(center<.45?.045:-.028)*sin(14*(f-height));
        const distance=Math.abs(x-center+turn)/width;
        const tuft=height-.177*distance*distance;
        edge=Math.max(edge,tuft);
      }
      const cut=f-edge+.0008*grain+.003*sin(94*x+7*f);
      const under=mix(color,[173,178,208],ramp(-.152,.037,cut)*.66);
      color=mix(under,gold,ramp(-.066,.071,cut));
      // Honey-colored rim and a soft curl over the crown.
      const ridge=f-.754+.72*(u-.448)**2;
      const crown=ramp(.0,.078,ridge)*ramp(.13,.063,ridge)*ramp(.5,.19,Math.abs(u-.46));
      const curl=f-.625+.66*(u-.68)**2;
      const shade=ramp(-.008,.021,curl)*ramp(.061,.02,curl)*ramp(.32,.079,Math.abs(u-.68));
      color=mix(color,[240,150,65],.43*crown+.155*shade);
    }
    const fade=ramp(.012,.07,v)*ramp(.988,.935,v);
    return color.map((c,i)=>255+fade*(c-255+light*(i===0?.49:.77)));
  });
}

export function paint(writer) {
  const textures=new Map();
  const maps={Down:'down',Coat:'down',Cheeks:'mask',Ruff:'bib',Wings:'silk',Kerchief:'linen',
    'Ear fans':'plume','Cloud tail':'cloud',JadeL:'left',JadeR:'right'};
  return {async writeMaterialAsync(material,definition){
    const name=maps[material.name];
    if(!name) return;
    if(!textures.has(name)) {
      const data=name==='linen'?linen():name==='cloud'?cloudPaint():name==='left'?jade(-1):name==='right'?jade(1):fibres(name==='silk'||name==='plume',name==='plume',name);
      const bufferView=await writer.processBufferViewImage(new Blob([data]));
      const json=writer.json;
      const source=(json.images??=[]).push({name,bufferView,mimeType:'image/png'})-1;
      textures.set(name,(json.textures??=[]).push({source})-1);
    }
    definition.pbrMetallicRoughness.baseColorTexture={index:textures.get(name)};
  }};
}
