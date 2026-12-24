import * as T from 'three';

// Register the relief to the existing 627 px painting. The seed head is
// higher than the centre of the octagon. Trace the uneven tips and clefts
// in the painted order rather than stamping identical radial petals.
const centre=[315,286];
const inner=[[315,218],[337,242],[362,235],[367,264],[397,272],[374,299],
  [402,341],[347,335],[318,369],[284,334],[230,340],[254,299],[232,272],
  [265,263],[269,235],[292,242]];
const outer=[[312,136],[354,179],[402,165],[401,213],[466,228],[426,294],
  [481,330],[417,355],[443,408],[382,407],[379,449],[349,430],
  [318,459],[280,429],[249,450],[246,411],[192,408],[211,354],
  [149,329],[204,294],[162,229],[222,214],[225,165],[273,179]];
// Ten shallow sockets in the heart. Coordinates relative to the pod.
const seeds=[[-13,-12],[0,-14],[14,-11],[-21,0],[-7,-1],[7,0],[21,0],
  [-13,11],[1,12],[14,10]];
const tau=2*Math.PI;
function contour(points){
  const knots=points.map(([x,y])=>{
    const dx=x-centre[0],dy=y-centre[1];
    return [Math.atan2(dx,-dy),Math.hypot(dx,dy)];
  });
  for(const knot of knots)if(knot[0]<knots[0][0])knot[0]+=tau;
  knots.push([knots[0][0]+tau,knots[0][1]]);
  return angle=>{
    const a=angle<knots[0][0]?angle+tau:angle;
    const i=knots.findIndex(([end])=>end>a);
    const [start,r]=knots[i-1],[end,s]=knots[i];
    const t=(a-start)/(end-start),crest=i%2?1-t:t;
    // The lip flares away from the groove and ends in a fine point.
    const roll=.5-.5*Math.cos(Math.PI*crest);
    return [Math.min(r,s)+Math.abs(r-s)*(.54*roll+.46*crest),roll];
  };
}
const heart=contour(inner),bloom=contour(outer);

// Rear bay: a single cupped leaf above water. Cut one irregular rim and
// let the raised ribs spread from the stalk into softer folds at the lip.
function leaf(radial,length,a){
  const {sin,cos}=Math;
  const fold=sin(3*a)+.5*cos(5*a);
  const cut=((1+cos(a-1.32))*.5)**60;
  const lip=length*(.7+.045*fold+.025*sin(7*a)+.013*cos(13*a)-.36*cut);
  const curl=9*fold+3*sin(9*a);
  radial(5,17,.49);
  radial(9,25,1.38);
  for(const r of [.19,.32,.46,.56,.67,.81,.92]){
    const rib=15*a+1.1*sin(3*a)+1.9*r*fold;
    const vein=((1+cos(rib))*.5)**5;
    const rise=(vein+.42*((1+cos(2*rib+6*r))*.5)**4*r)*(1-.72*r);
    radial(lip*r,12+(18+curl)*r+14*rise,.58+1.03*rise+.13*fold+.17*r);
  }
  radial(lip*.964,28+curl,.42);
  radial(lip,43+curl,1.56);
  radial(lip+3,35+curl,.79);
  radial(lip+5,4,.12);
  for(const r of [.87,.89,.9,.97,.999])
    radial(length*r,r===.89?9:1,r===.89?.77:.24);
}

// The leaf and flower stay in one batch. Negative U identifies the
// cut away from the painted octagon. Wide grain follows the board, with
// remnants of the old paint sampled from the uppermost petal.
export function leafFinish(walnut,wood){
  const finish=walnut.onBeforeCompile;
  walnut.onBeforeCompile=s=>{
    finish(s);
    s.uniforms.board={value:wood};
    s.fragmentShader='uniform sampler2D board;\n'+s.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      if(vMapUv.x<0.){
        vec3 grain=texture2D(board,vMapUv*vec2(1.3,1.8)).rgb;
        vec2 spot=abs(fract(vMapUv*vec2(7.,11.))-.5)-.25;
        vec3 ochre=texture2D(map,vec2(.502,.71)+spot*vec2(.14,.089)).rgb;
        diffuseColor.rgb=mix(grain*vec3(2.6,4.1,5.2),ochre,.51);
      }`);
  };
}

export function lotusPanel(width,depth,foliage=false){
  // A single, downward-facing skin. Adjacent petals share their valleys,
  // so there are no intersecting shells or floating edges at grazing angles.
  const pos=[],uv=[],color=[],index=[];
  const steps=128;
  // Centre the painted octagon, not the off-axis seed pod. A single scale
  // keeps the turned seat round. Only the spandrels take up the bay's taper.
  const scale=Math.min(width,depth)/627;
  const point=(x,y,h,tone,blade=false,u=(x-314)*scale,v=(y-305)*scale)=>{
    pos.push(u,-h*.001,v);
    if(blade){
      uv.push(x/627-1,1-y/627);
      if(tone<.3)color.push(.51*tone,.94*tone,1.48*tone);
      else color.push(.97*tone,.92*tone,.84*tone);
    }else{
      if(foliage)tone*=.77;
      uv.push(x/627,1-y/627);
      color.push(tone,tone,tone);
    }
  };
  point(...centre,foliage?14:71,1.06,foliage);
  for(let i=0;i<steps;i++){
    const a=tau*i/steps,x=Math.sin(a),y=-Math.cos(a);
    const square=Math.max(Math.abs(x),Math.abs(y));
    const oct=Math.max(square,(Math.abs(x)+Math.abs(y))*Math.SQRT1_2);
    const dx=314+185*x/oct-centre[0],dy=305+185*y/oct-centre[1];
    const length=Math.hypot(dx,dy),ax=dx/length,ay=dy/length;
    const radial=(radius,h,tone)=>point(centre[0]+ax*radius,centre[1]+ay*radius,h,tone,foliage);
    if(foliage){
      leaf(radial,length,a);
      point(314+185*x/oct,305+185*y/oct,0,.86);
    }else{
      bloomProfile(radial,ax,ay);
      // A continuous round bead inside the eight mitres. Leave the
      // incised line clear of the longest petal, even at its rolled tip.
      for(const [r,h,tone] of [[174,1,.58],[178,14,1.52],[182,5,.57]]){
        point(314+r*x,305+r*y,h,tone);
      }
    }
    // Two stepped octagonal fillets, then the cloud panels and a square
    // return seated under the 69 mm frame. Lower relief on the rear leaf.
    const rise=foliage?.67:1;
    for(const [r,h,tone] of [[188,6,.62],[193,28,.68],[196,36,1.21],
      [202,32,.66],[207,53,1.25],[212,55,.99],[216,35,.53]]){
      point(314+r*x/oct,305+r*y/oct,h*rise,tone);
    }
    for(const [r,inset,h,tone] of [[260,.16,34,.99],[269,.119,36,.49],
      [277,.107,78,1.33],[286,.078,61,.55],[313.5,0,26,.21]]){
      point(313.5+r*x/square,313.5+r*y/square,h*rise,tone,false,
        x/square*(width/2-inset),y/square*(depth/2-inset));
    }
  }
  function bloomProfile(radial,ax,ay){
    const angle=Math.atan2(ax,-ay);
    const [r,f]=heart(angle),[s,g]=bloom(angle);
    // Turned lotus pod, its rolled bead and the shadow cut beneath it.
    const seed=1/Math.hypot(ax/34,ay/25);
    for(let k=1;k<=10;k++){
      const radius=seed*.08*k;
      let nearest=36;
      for(const [u,v] of seeds){
        const dx=ax*radius-u,dy=ay*radius-v;
        nearest=Math.min(nearest,dx*dx+dy*dy);
      }
      const hollow=(1-nearest/36)**2;
      radial(radius,71-.02*k*k-5*hollow,1.06-.36*hollow);
    }
    radial(seed*.94,73,1.28);
    radial(seed,70,1.03);
    radial(seed+3,52,.48);
    // Two rows of scooped petals. Burnished shoulders catch more light
    // than the knife cuts. Heights are millimetres from the backing.
    radial(seed*.6+r*.4,47+12*f,.7+.36*f);
    radial(r*.84,43+14*f,.8+.32*f);
    radial(r*.94,44+9*f,.97+.23*f);
    radial(r-1,41+5*f,.94+.12*f);
    radial(r+2,29,.57);
    radial(r+(s-r)*.14,22+9*g,.69+.23*g);
    radial(r+(s-r)*.49,19+16*g,.72+.36*g);
    // The two rows almost meet at the lower clefts. Scale the bevel
    // to the exposed width there so its return never folds backwards.
    const bevel=Math.min(7,.15*(s-r));
    radial(r+(s-r)*.77,16+13*g,.81+.29*g);
    radial(s-bevel,17+7*g,1+.17*g);
    radial(s-.42*bevel,15+5*g,.92+.11*g);
    radial(s+1,4,.62);
  }
  const rows=(pos.length/3-1)/steps;
  for(let i=0;i<steps;i++){
    const l=1+i*rows,r=1+((i+1)%steps)*rows;
    index.push(0,l,r);
    for(let k=0;k<rows-1;k++){
      const j=l+k,n=r+k;
      index.push(j,j+1,n+1,j,n+1,n);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
