// Six ink studies, followed by an unpainted length for the indoor shade.
// Stroke coordinates start at the bottom of a 192 × 416 silk panel.
// A pressure-varying quadratic brush keeps the bake independent of system
// fonts, SVG rasterizers and the device's drawing buffer.
import {random} from '../../nest/core/studio.js';

export function paintedSilk(){
  const rand=random(178),w=192,h=416,width=w*7;
  const ink=new Float32Array(width*h),red=new Float32Array(width*h);
  const {PI,sin,cos,exp,hypot,min,max}=Math;
  let panel=0;
  function dab(x,y,r,density){
    const layer=density<0?red:ink;
    for(let a=max(0,Math.floor(x-r));a<=min(w-1,x+r+1);a++){
      for(let b=max(0,Math.floor(y-r));b<=min(h-1,y+r+1);b++){
        const k=b*width+panel*w+a;
        const f=min(1,max(0,r+.5-hypot(x-a,y-b)));
        layer[k]=max(layer[k],f*Math.abs(density));
      }
    }
  }
  function stroke(x,y,u,v,a,b,r,density,base=.14,tip=.02){
    const steps=Math.ceil(1.6*(hypot(x-u,y-v)+hypot(a-u,b-v)));
    for(let i=0;i<=steps;i++){
      const t=i/steps,s=1-t;
      dab(s*s*x+2*s*t*u+t*t*a,s*s*y+2*s*t*v+t*t*b,
        r*(s*base+t*tip+sin(PI*t)*.82)*(.94+.1*rand()),density);
    }
  }
  function leaves(x,y,dir){
    for(let i=-2;i<=2;i++){
      const dx=dir*(24+rand()*32),dy=18*i+rand()*9;
      stroke(x,y,x+dx*.4,y+dy*.52+11,x+dx,y+dy,3+rand()*2,.49+rand()*.32);
    }
  }
  // Bamboo. The gap below each darker joint catches the light.
  for(const [x,dx,y] of [[41,13,69],[19,3,36],[167,-20,0]]){
    for(let j=0;j<5;j++){
      const a=x+j*dx,b=j*84-y;
      stroke(a,b,a+dx*.51,b+41,a+dx,b+81,2.7,.61,1,1);
      stroke(a-4,b,a,b-3,a+5,b,1.7,.82);
      if(j<2||rand()<.24)continue;
      const d=j%2?-1:1;
      stroke(a,b,a+12*d,b+26,a+38*d,b+35,1.2,.68,1);
      leaves(a+34*d,b+33,d);
    }
  }
  leaves(42,148,1);leaves(107,281,-1);

  // Plum in winter, a broken diagonal branch and five-petal blossoms.
  panel++;
  stroke(197,31,123,69,134,172,6,.81,1,.37);
  stroke(134,157,105,212,32,231,3,.84,1,.48);
  stroke(44,225,24,251,8,299,1.8,.64,1);
  stroke(146,98,107,155,16,149,2,.74,1);
  stroke(116,192,75,234,107,323,1.8,.71,1);
  stroke(92,256,125,285,137,346,1.5,.76,1);
  for(const [x,y] of [[144,96],[101,126],[49,147],[36,157],[130,174],[116,193],[68,227],[46,222],[19,267],[94,250],[106,277],[128,314],[104,303],[141,344]]){
    const r=4+rand()*3;
    for(let i=0;i<5;i++){
      const a=i*PI*.4+x;
      dab(x+cos(a)*r,y+sin(a)*r,.8*r,-.56-rand()*.27);
    }
    dab(x,y,r*.37,.86);
  }

  // Orchid and chrysanthemum, each leaving clear silk above the spray.
  panel++;
  for(let i=0;i<14;i++){
    const a=rand()*214-12;
    stroke(52+rand()*37,0,rand()*150,185+rand()*198,a,70+rand()*175,2+rand()*3,.34+rand()*.42);
  }
  for(const [x,y] of [[65,279],[121,232],[87,253]]){
    stroke(71,32,x+10,y-47,x,y,1.5,.65);
    for(let i=0;i<5;i++)stroke(x,y,x+i*12-28,y+24,x+i*18-30,y+32-i*6,4,.56);
    dab(x,y,3,-.76);
  }
  panel++;
  for(const [x,y] of [[121,231],[56,178],[72,294]]){
    stroke(x,0,x-35,y*.6,x,y,1.8,.64,1);
    leaves(x-14,y*.51,x>80?1:-1);
    for(let i=0;i<38;i++){
      const a=i*2.4,r=18+rand()*24;
      stroke(x+cos(a)*9,y+sin(a)*9,x+cos(a+.5)*16,y+sin(a+.5)*16,
        x+cos(a)*r,y+sin(a)*r*.86,1.7,i%3?.48:-.62);
    }
    dab(x,y,9,.57);
  }

  // Mist across overlapping ridges. Fade out the base of each wash.
  panel++;
  for(let j=0;j<3;j++){
    for(let x=0;x<w;x++){
      const ridge=268-j*80+42*sin(x*.038+j*2)+9*sin(x*.21)+3*rand();
      for(let b=0;b<114;b++)dab(x,ridge-b,1,(.29+.14*j)*exp(-b/35));
    }
  }
  dab(137,313,17,-.61);
  for(let i=0;i<6;i++)stroke(10,116-i*7,61,115-i*7,139,116-i*7,1,.48);
  panel++;
  stroke(192,18,117,74,145,171,5,.78,1);
  for(const [x,y] of [[84,122],[124,172],[151,187],[54,107],[182,148]]){
    stroke(143,y-26,103,y-6,x,y,2,.78,1);
    for(let j=0;j<65;j++){
      const a=x+rand()*74-37,b=y+rand()*17;
      stroke(a,b,a-4,b+3,a+rand()*16-8,b+rand()*12,1,.42+rand()*.39);
    }
  }
  for(const [x,y] of [[89,282],[55,329]]){
    stroke(x-45,y+22,x-12,y+14,x,y-7,3,.81);
    stroke(x,y-7,x+15,y+12,x+46,y+9,3,.81);
    stroke(x-19,y-11,x,y-4,x+28,y-3,1.6,.75);
    dab(x+26,y-3,2,-.89);
  }

  return [width,h,(x,y)=>{
    const i=y*width+x,u=(x%w+.5)/w,v=(y+.5)/h;
    const edge=min(u,1-u),top=min(v,1-v);
    const rib=1-(x<6*w?.22:.048)*exp(-edge*20)-.28*exp(-top*17);
    const core=exp(-((v-.46)**2*12+(u-.5)**2*.84));
    const weave=.011*cos(2*x)+.013*sin(2.9*y)+.028*(rand()-.5)+.009*sin(x*.57+cos(y*.04));
    const light=Math.round(128*rib*(.91+.09*core+weave)*(1-.66*ink[i]))/128;
    return [light*(1-.19*red[i]),light*.963*(1-.75*red[i]),light*.88*(1-.82*red[i])];
  }];
}
