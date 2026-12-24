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

export function lotusPanel(width,depth){
  // A single, downward-facing skin. Adjacent petals share their valleys,
  // so there are no intersecting shells or floating edges at grazing angles.
  const pos=[],uv=[],color=[],index=[];
  const steps=128;
  const point=(x,y,h,tone)=>{
    pos.push((x/627-.5)*width,-h*.001,(y/627-.5)*depth);
    uv.push(x/627,1-y/627);
    color.push(tone,tone,tone);
  };
  point(...centre,71,1.06);
  for(let i=0;i<steps;i++){
    const a=tau*i/steps,x=Math.sin(a),y=-Math.cos(a);
    const square=Math.max(Math.abs(x),Math.abs(y));
    const oct=Math.max(square,(Math.abs(x)+Math.abs(y))*Math.SQRT1_2);
    const dx=314+185*x/oct-centre[0],dy=305+185*y/oct-centre[1];
    const length=Math.hypot(dx,dy),ax=dx/length,ay=dy/length;
    const angle=Math.atan2(dx,-dy);
    const [r,f]=heart(angle),[s,g]=bloom(angle);
    const radial=(radius,h,tone)=>point(centre[0]+ax*radius,centre[1]+ay*radius,h,tone);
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
    radial(s+6,1,.81);
    // Octagonal moulding, cloud spandrels, then a square bearing edge.
    for(const [radius,h,tone] of [[185,0,.86],[190,1,.6],[194,25,.81],
      [198,32,1.19],[205,29,.91],[210,36,1.18],[215,7,.52],[223,6,.93]]){
      point(314+radius*x/oct,305+radius*y/oct,h,tone);
    }
    for(const [radius,h,tone] of [[264,6,.93],[274,4,.62],[284,22,1.08],[313.5,16,.48]]){
      point(313.5+radius*x/square,313.5+radius*y/square,h,tone);
    }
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
