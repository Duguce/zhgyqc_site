import {comb,silkTip,mantle} from './fur.mjs';
import {part,ovalField as ball,union,surface,blend,ramp,cream,white,sin,cos,PI,vec} from './geometry.mjs';

// Y up, +Z forward. The left and right halves share the same chest,
// pelvis and floor. The hind hock folds back behind the stifle.
// OPTIMIZED: Head enlarged 7%, body lengthened 4%, limbs thinned 10%
function bodyCore(x,y,z) {
  const a=Math.abs(x);
  // Head/chest enlarged by 7% to match 2D proportions
  let d=ball(x,y-1.015,z-.405,.632,.612,.946);
  const join=(dx,dy,dz,rx,ry,rz,k)=>{d=union(d,ball(dx,dy,dz,rx,ry,rz),k);};
  // Body segments with 4% z-axis extension
  join(x,y-1.067,z+.437,.513,.425,.874,.17);
  join(x,y-1.047,z+.796,.567,.512,.572,.18);
  join(x,y-1.41,z-.842,.51,.654,.543,.19);
  // Limb connections thinned by 10%
  join(a-.353,y-1.028,z-.757,.220,.410,.283,.17);
  join(a-.38,y-.635,z-.722+.15*(y-.635),.176,.379,.187,.128);
  join(a-.383,y-.326,z-.769,.164,.256,.167,.095);
  join(a-.357,y-.843,z+.761+.31*(y-.843),.234,.410,.293,.15);
  join(a-.384,y-.586,z+.751-.7*(y-.586),.192,.266,.174,.13);
  join(a-.395,y-.348,z+.907+.16*(y-.348),.150,.241,.165,.12);
  // Paws slightly adjusted
  for(const paw of [.889,-.796]) join(a-.39,y-.162,z-paw,.196,.151,.241,.082);
  return Math.max(.006-y,d);
}
// Gradually fan the bib out from under the kerchief. Its volume is
// part of the chest so the near shoulder cannot detach during a step.
export const bodyField=mantle(bodyCore,[
  [.093,.82,[.064,1.32,1.230,.185],[.094,1.105,1.296,.163],[.061,.862,1.249,.085]],
  [.086,.87,[.224,1.344,1.174,.166],[.289,1.161,1.201,.141],[.219,.928,1.196,.075]],
  [.074,.93,[.332,1.315,1.087,.137],[.421,1.098,1.091,.104],[.367,.926,1.042,.062]]
]);

// Lay each tuft along a short path on the coat. Project the roots into the
// surface, lift the tips, and let the skin weights follow the adjacent limb.
function down(model) {
  const fluff=part(model,'Down');
  for(const d of [-1,1]) {
    function wisp(a,b,axis,width,tip=.056) {
      const outward=vec(...axis).normalize();
      const path=[0,.36,.72,1].map(t=>{
        const q=vec(...a).lerp(vec(...b),t);
        let l=-.24,h=.24;
        for(let j=0;j<12;j++) {
          const r=(l+h)/2;
          const p=q.clone().addScaledVector(outward,r);
          if(bodyField(p.x,p.y,p.z)<0) l=r; else h=r;
        }
        q.addScaledVector(outward,l-.054*(1-t)+tip*t*t);
        q.x*=d;
        return q.toArray();
      });
      outward.x*=d;
      fluff.lock(path,width*.82,width*.36,outward.toArray(),white,5,6);
    }
    // Haunch, rear breeches and the cuffs above the paw pads - adjusted for new proportions
    wisp([.55,1.354,-.705],[.58,.927,-1.023],[1,0,-.26],.156);
    wisp([.39,1.271,-1.175],[.48,.901,-1.212],[.52,0,-1],.15);
    wisp([.18,1.233,-1.310],[.267,.816,-1.290],[.29,0,-1],.15,.069);
    wisp([.35,1.046,-1.227],[.382,.687,-1.094],[.21,0,-1],.126);
    wisp([.59,1.032,-.661],[.56,.687,-.787],[1,0,0],.148);
    wisp([.55,.776,-.866],[.55,.493,-.987],[1,0,-.4],.104,.044);
    wisp([.55,.577,-.892],[.54,.32,-.938],[1,0,-.32],.084,.037);
    // Follow the belly line instead of crossing into the bent forelegs.
    wisp([.44,.842,.443],[.397,.599,.162],[.5,-1,0],.152);
    wisp([.237,.673,.401],[.202,.507,.019],[0,-1,0],.139,.04);
    wisp([.505,1.148,.896],[.602,.808,.732],[1,0,-.24],.154);
    wisp([.342,1.028,1.156],[.414,.719,.951],[.13,0,1],.131);
    wisp([.547,.902,.820],[.566,.585,.665],[1,0,0],.117);
    wisp([.529,.691,.643],[.51,.422,.593],[.79,0,-.65],.101,.036);
    wisp([.543,.59,.819],[.568,.343,.810],[1,0,.25],.102,.038);
    wisp([.465,.64,.944],[.363,.294,.981],[.15,0,1],.088,.024);
    wisp([.226,.616,.828],[.176,.392,.758],[-1,0,.05],.086,.036);
    wisp([.324,.951,-1.007],[.225,.584,-1.061],[-.6,0,-1],.129,.032);
  }
  comb(fluff.finish(),bodyField,.93,coatTint);
}

function coatTint(p) {
  const c=blend(0xf6d8bd,white,ramp(.39,1.16,p.y));
  return c.lerp(blend(cream,white,.42),ramp(.5,.18,p.y)*.92);
}

export function body(model) {
  const coat=part(model,'Coat');
  surface(coat,bodyField,[[-.85,-.14,-1.64],[.85,2.25,1.68]],.066,coatTint);
  const skin=coat.finish().geometry.attributes;
  for(let i=0;i<skin.position.count;i++){
    const x=skin.position.getX(i),y=skin.position.getY(i),z=skin.position.getZ(i);
    const flow=ramp(.48,1.17,y);
    const u=.84*x+.56*z+flow*(.135*sin(y*4+z)-.18*z);
    skin.uv.setXY(i,u,-.92*y+.22*z+.08*sin(3*x));
  }
  down(model);
  const ruff=part(model,'Ruff');
  const toes=part(model,'Paws');
  for(const side of [-1,1]) {
    for(const sole of [.889,-.796]) {
      // A single rounded pad. Short grooves open at the front, then
      // disappear into the cuff without splitting the supporting sole.
      toes.grid(9,24,(t,v)=>{
        const a=(t-.5)*PI, b=2*PI*v;
        const u=cos(a)*cos(b), front=cos(a)*sin(b);
        const seam=ramp(.19,0,Math.abs(Math.abs(u)-.34))*ramp(.36,.83,front)*ramp(.92,.51,t);
        const y=.135*(1+sin(a))*(1-.065*seam);
        const p=vec(side*.39+.188*u,y,sole+.163+.178*front-.028*seam);
        const tone=blend(0x312937,0x735853,ramp(.07,.95,t));
        return [p,tone.multiplyScalar(1-.81*seam)];
      });
    }
    const tuft=(path,w,h)=>silkTip(ruff,path.map(([x,y,z])=>[side*x,y,z]),w,h,[0,0,1]);
    tuft([[.152,1.317,1.242],[.202,1.13,1.362],[.135,.868,1.353],[.182,.771,1.279]],.148,.093);
    tuft([[.236,1.361,1.153],[.316,1.155,1.277],[.267,.918,1.276],[.202,.841,1.206]],.128,.089);
    tuft([[.349,1.328,1.051],[.425,1.149,1.117],[.45,.983,1.158],[.51,.927,1.055]],.115,.086);
    tuft([[.312,1.157,1.093],[.384,1.003,1.154],[.308,.819,1.148]],.087,.071);
  }
  silkTip(ruff,[[0,1.293,1.247],[0,1.057,1.371],[.016,.846,1.354],[-.041,.691,1.246]],.156,.092,[0,0,1]);
  comb(ruff.finish(),bodyField,.95,coatTint);
  toes.finish();
}
