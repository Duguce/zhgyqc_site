import {pleatAxis} from './pleat.mjs';
import {part,vec,blend,PI,sin,cos,ramp} from './geometry.mjs';

// A folded triangular cloth. Bias the angular samples toward the bib,
// where the two plies cross and the hem comes to a point.
function kerchief(model) {
  const scarf=part(model,'Kerchief',.96);
  let bib;
  const rows=[0,.11,.24,.34,.405,.46,.54,.68,.82,.935,1];
  scarf.grid(rows.length-1,34,(s,v)=>{
    const t=rows[Math.round(s*(rows.length-1))];
    if(t===.68&&v===.5) bib=scarf.count;
    const a=(2*v-1)*PI,angle=a-.608*sin(a);
    const x=sin(angle),z=cos(angle),front=Math.max(0,z);
    const taper=Math.sqrt((x+.032)**2+.001);
    const drop=.184+.323*front**2*(1-taper);
    const lap=t+.46*x*front*sin(PI*t);
    const tuck=ramp(.42,.32,lap)*ramp(.06,.29,lap);
    const crest=.038*tuck-.018*ramp(.31,.414,lap)*ramp(.56,.427,lap);
    // Rolled hem and diagonal tension from the tucked shoulder.
    const roll=.014*ramp(.76,.935,t)*ramp(1,.935,t);
    const fold=crest+roll+(.025+.013*sin(11*angle+5*t)+.009*front*sin(14*lap))*sin(PI*t);
    // Tuck the back of the collar under the wrapped knot. Leave
    // the front drape and the wing roots clear of the extra fabric.
    const nape=ramp(-.46,-1,z);
    const p=vec((.582+fold)*x,1.698-drop*t-.04*cos(2*angle)+.084*nape,
      .8+(.545+fold+.116*t*front)*z-.212*nape+.042*nape*sin(PI*t));
    const value=.48+.36*tuck-.46*Math.exp(-((lap-.429)**2)/.004)
      +.225*sin(PI*(t-.48)*2)+.071*sin(angle*5+t*4);
    return [p,blend(0x86172a,0xff5633,ramp(-.16,1.06,value)),undefined,[.5+.492*x,.004+.489*t]];
  },true,false);
  const collarCount=scarf.count;
  // Two tapered ends lie on the spine. The section twists from a pleat
  // tucked behind the knot into a broad blade with a bias-cut tip.
  const ties=[],loops=[];
  for(const d of [-1,1]) {
    const start=scarf.count;
    scarf.grid(8,10,(t,v)=>{
      const q=t===0||t===1?0:sin(PI*t)**.68;
      const w=cos(2*PI*v),h=sin(2*PI*v);
      const blade=w*q,fold=sin(PI*(w+.28*t))*q;
      const x=.03+.333*t+.006*d*t*t+.126*blade;
      const y=1.595-.078*t-.042*t*t-.023*sin(PI*t)
        +q*(.027*h-.064*w+.024*fold)-.012*d*t;
      // Pin the narrow ends inside the wrap before fanning over the back.
      const z=-.035-.609*t+.059*sin(PI*t)-.012*blade+.021*d*t;
      const tone=.19+.53*q+.21*fold+.105*h-.21*w*w*q-.17*ramp(.42,.12,t);
      return [vec(d*x,y,z),blend(0x711323,0xff4726,tone),undefined,[.249+.236*w,.504+.488*t]];
    },true,d<0);
    ties.push([start,scarf.count]);

    // Turned-over loops. Curl the outer lips back into the collar and
    // pinch an asymmetric valley on the exposed side of each fold.
    const loop=scarf.count;
    scarf.grid(8,10,(s,v)=>{
      // Concentrate rings near the pinch and the folded outer lip.
      const t=.5-.5*cos(PI*s);
      const q=s===0||s===1?0:sin(PI*t)**.48;
      const w=cos(2*PI*v),h=sin(2*PI*v);
      const valley=w-pleatAxis(t);
      const gather=ramp(.94,.08,t);
      const crease=Math.exp(-10*valley*valley)*gather;
      const x=.018+.451*t+.009*d*t+.024*w*q;
      const y=1.643+.041*sin(PI*t)-.012*d*t-.009*t*t+.108*w*q;
      const z=-.04+.267*t*t-.018*q+q*h*(-.097+.062*crease);
      const shadow=ramp(.29,.085,t);
      const light=.34+.39*q+.17*w*q-.43*crease+.07*h-.14*t-.22*shadow;
      return [vec(d*x,y,z),blend(0x671323,0xff5030,ramp(-.07,.98,light)),undefined,
        [.751+.236*w,.504+.488*t]];
    },true,d<0);
    loops.push([loop,scarf.count]);
  }
  // A short wrapped band covers all four buried ends. The raised selvage
  // follows the wrap instead of stretching over the knot as a sphere.
  const knot=scarf.count;
  scarf.grid(8,12,(t,v)=>{
    const a=2*PI*v,u=t*2-1;
    // Round the edges of the wrap without pinching its centre into
    // a ball. The diagonal seam continues over both faces of the band.
    const q=t===0||t===1?0:(1-u*u)**.35;
    const offset=u+.24-.38*cos(a);
    const crease=Math.exp(-20*offset*offset);
    const ridge=Math.exp(-16*(offset-.35)**2);
    const relief=.009*ridge-.014*crease;
    const p=vec(.104*u+.012*cos(a)*q,1.652+(.113+relief)*q*cos(a),
      -.076+(.131+relief)*q*sin(a));
    const tone=.48+.24*cos(a+.88)+.24*ridge-.32*u*u-.4*crease;
    // Use the plain weave above the collar fold, away from its hem.
    return [p,blend(0x711221,0xff5031,tone),undefined,[.36+.28*t,.092+.063*q*cos(a)]];
  },true,true);
  scarf.finish().userData={collarCount,ties,loops,knot,bib};
}

// Separate flight feathers and coverts. The underside rolls in toward
// the flank, and successive rows ride higher on the shoulder.
function wings(model) {
  const wing=part(model,'Wings',.86);
  const layers=[
    [[.738,1.113,-1.03],[.865,.979,-.696],[.989,.897,-.474],[1.091,.763,-.156]],
    [[.864,1.279,-.495],[.941,1.154,-.264],[1.004,1.021,.031]],
    [[.846,1.403,-.135],[.919,1.288,.108],[.966,1.138,.279]]
  ];
  const vanes=[];
  for(const d of [-1,1]) {
    const p=(x,y,z)=>[d*x,y,z];
    layers.forEach((row,j)=>row.forEach(([x,y,z],i)=>{
      const start=wing.count;
      const width=[.176,.145,.126][j]*(1-.04*i);
      const length=.652-z;
      const depth=.042+.004*j;
      const base=1.569-.046*i+.04*j;
      const path=[p(.369,base-.008,.65),p(.564+.053*j+.018*i,base-.076,.65-length*.35),
        p(x-.135,y+.117,z+.29*length),p(x,y,z)];
      wing.sweep(path,t=>{
        const r=sin(PI*t)**(.88-.183*j);
        return [width*r*(1.02+.15*t),depth*r];
      },[d,.78-.12*i,.19],(t,v)=>{
        const edge=Math.abs(cos(v*2*PI));
        return blend([0xd66a15,0xea821f,0xffa032][j],[0xffc142,0xffd576,0xffeab1][j],
          (.34+.61*sin(t*PI))*(1-.36*edge**3));
      },j===2||(j===1&&i===1)?7:8,8,v=>v,true);
      vanes.push([start,wing.count,j,i]);
    }));
  }
  wing.finish().userData={vanes};
}

export function finery(model) {
  kerchief(model);
  wings(model);
}
