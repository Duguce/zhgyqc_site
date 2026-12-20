import {mantle,comb,silkTip} from './fur.mjs';
import {features} from './features.mjs';
import {part,surface,ovalField,union,blend,ramp,vec,white,cream,gold,PI,sin,cos} from './geometry.mjs';

function skull(x,y,z) {
  let d=ovalField(x,y-2.428,z-.947,1.024,.846,.845);
  d=union(d,ovalField(x,y-2.119,z-1.118,1.014,.546,.683),.174);
  d=union(d,ovalField(Math.abs(x)-.131,y-2.055,z-1.674,.254,.195,.194),.105);
  return d;
}
// Attach the thin layers of the eyes, eyelids and mouth to the curved face.
function project(x,y) {
  let near=2,far=1.18;
  for(let i=0;i<13;i++) {
    const z=(near+far)/2;
    if(skull(x,y,z)<0) far=z; else near=z;
  }
  return near;
}

export function spiral(mesh,center,normal,radius,color=gold) {
  const u=vec(0,1,0).cross(normal).normalize(),v=normal.clone().cross(u);
  const points=[];
  for(let i=0;i<=22;i++) {
    const t=i/22,a=PI*(.42-2.498*t),r=.051+.782*t;
    points.push(center.clone().addScaledVector(u,cos(a)*r*radius).addScaledVector(v,sin(a)*r*radius)
      .addScaledVector(normal,Math.sqrt(1-r*r)*radius).toArray());
  }
  // A flattened brush stroke follows the dome. Thin both ends into
  // the surface and let the lower arc pick up a darker honey shadow.
  mesh.sweep(points,t=>{
    const w=radius*(.005+.143*sin(PI*t)**.74);
    return [w,.49*w];
  },normal.toArray(),(t,v,p)=>blend(0xca681c,color,ramp(-.215,.018,p.y-center.y)),38,6);
}
const newColor=hex=>blend(hex,hex,0);
// The cheeks, temples, crown and nape belong to the same closed skin.
// Keep the mask around the eyes and muzzle clear for all expression keys.
export const headField=mantle(skull,[
  // The lower cheek rolls back under the eye. Leave a notch between
  // this cushion and the smaller upturned lock at the temple.
  [.082,1,[.57,2.136,1.31,.23],[.843,2.097,1.334,.204],[.948,2.054,1.306,.172],[.947,1.978,1.256,.136]],
  [.104,1,[.501,1.991,1.3,.227],[.743,1.938,1.316,.18],[.863,1.918,1.243,.119]],
  [.084,1,[.42,1.965,1.303,.198],[.615,1.865,1.281,.145],[.771,1.84,1.194,.074]],
  [.066,1,[.68,2.534,1.16,.186],[.882,2.376,1.241,.152],[1.039,2.348,1.214,.122],[1.164,2.452,1.144,.051]],
  [.092,.94,[.562,2.817,1.178,.214],[.891,2.667,1.232,.152],[.986,2.488,1.172,.059]],
  [.114,1.32,[.79,2.52,.919,.206],[.934,2.308,.893,.169],[.999,2.188,.661,.077]],
  [.107,1.1,[.686,2.896,.78,.177],[.926,2.643,.748,.129],[1.043,2.518,.548,.058]],
  [.105,.92,[.065,3.044,1.01,.22],[.425,3.161,1.177,.219],[.695,3.036,1.284,.151],[.867,2.893,1.295,.068]],
  [.079,.96,[.28,2.919,1.269,.166],[.636,2.896,1.351,.143],[.868,2.764,1.344,.078]],
  [.136,.83,[.123,2.813,.348,.284],[.479,2.568,.241,.297],[.758,2.364,.255,.211],[.98,2.284,.434,.084]],
  [.119,.84,[.197,2.502,.316,.259],[.491,2.204,.285,.231],[.749,2.063,.352,.177],[.98,2.089,.492,.084]],
  [.115,.9,[.202,2.203,.357,.251],[.498,1.941,.455,.196],[.772,1.84,.614,.064]],
  [.117,.92,[.045,3.084,.568,.248],[.192,2.726,.193,.245],[.304,2.382,.113,.196],[.21,2.097,.195,.088]],
  [.147,.78,[0,3.197,.915,.169],[0,3.084,.543,.267],[0,2.769,.21,.229],[0,2.458,.052,.093]]
]);

function faceTint(p) {
  const tint=ramp(0,.17,1.55-p.z)*.25+.32*ramp(2.06,1.51,p.y);
  const socket=Math.exp(-(((Math.abs(p.x)-.462)/.34)**2+((p.y-2.396)/.203)**2))*ramp(1.22,1.54,p.z);
  const pink=Math.exp(-(((Math.abs(p.x)-.58)/.217)**2+((p.y-2.066)/.116)**2));
  return blend(white,0xe5a884,tint+.31*socket).lerp(newColor(0xff8771),pink*.83*ramp(1.24,1.53,p.z));
}

function fringe(head) {
  // Place the roots inside the sculpt, leaving only the tapered ends free.
  for(const d of [-1,1]) {
    const sweep=(path,w,h,z=1,rows=6)=>silkTip(head,path.map(([x,y,z])=>[x*d,y,z]),w,h,[0,0,z],rows);
    // Two broad arcs and a recessed turn under the jaw. Keep enough
    // cross sections through the curves to avoid sawtooth tips in profile.
    const curl=(path,w,h)=>sweep(path,w,h,1,10);
    curl([[.685,2.385,1.343],[.922,2.363,1.395],[1.128,2.389,1.337],[1.227,2.565,1.19]],.137,.122);
    curl([[.643,2.18,1.422],[.881,2.152,1.464],[1.016,2.013,1.376],[.912,1.784,1.256]],.165,.15);
    curl([[.624,2.014,1.431],[.775,1.959,1.433],[.831,1.836,1.35],[.746,1.709,1.267]],.127,.121);
    sweep([[.409,1.916,1.389],[.586,1.823,1.432],[.697,1.758,1.341],[.723,1.714,1.221]],.109,.085);
    sweep([[.198,1.877,1.361],[.312,1.778,1.427],[.386,1.706,1.286],[.476,1.645,1.193]],.078,.067);
    // Break the broad cheek into short tucked points along the jaw.
    curl([[.926,2.047,1.332],[.949,1.933,1.375],[.837,1.826,1.342],[.67,1.755,1.289]],.088,.077);
    sweep([[.628,1.909,1.319],[.671,1.804,1.364],[.603,1.731,1.336],[.462,1.661,1.243]],.083,.069);
    // Temple layers follow the brow outwards and turn down before the ear.
    curl([[.432,2.886,1.419],[.723,2.881,1.542],[.916,2.735,1.486],[1.037,2.499,1.349]],.157,.125);
    curl([[.439,3.071,1.268],[.706,3.009,1.404],[.903,2.933,1.417],[1.052,2.774,1.328]],.143,.123);
    curl([[.73,2.872,1.452],[.908,2.808,1.486],[1.007,2.702,1.46],[1.063,2.584,1.366]],.091,.082);
    sweep([[.478,2.764,1.394],[.686,2.784,1.532],[.829,2.737,1.486],[.931,2.664,1.357]],.078,.091);
    sweep([[.781,2.709,.712],[.994,2.569,.652],[1.043,2.49,.514],[1.086,2.487,.385]],.108,.097,-1);
    sweep([[.389,2.345,.193],[.616,2.102,.09],[.826,2.091,.102],[.949,2.182,.114]],.125,.107,-1);
    sweep([[.569,2.532,.226],[.827,2.344,.263],[1.009,2.282,.347],[1.146,2.384,.487]],.154,.147,-1);
    sweep([[.478,2.221,.264],[.737,2.012,.272],[.966,2.015,.357],[1.128,2.118,.43]],.136,.13,-1);
    sweep([[.172,2.235,.259],[.344,2.007,.223],[.55,1.842,.354],[.783,1.804,.457]],.153,.127,-1);
    sweep([[.105,2.909,.221],[.259,2.629,.004],[.349,2.36,-.081],[.246,2.075,-.009]],.205,.142,-1);
  }
}


export function face(model) {
  const head=part(model,'Cheeks');
  surface(head,headField,[[-1.387,1.36,-.288],[1.387,3.55,2.12]],.059,faceTint);
  const shellIndexCount=head.indices.length,start=head.count;
  const nose=part(model,'Expression',.52);
  // Rounded triangular leather, wider along the bridge than at the lip.
  const bridge=project(0,2.169);
  nose.grid(8,13,(t,v)=>{
    const phi=(t-.5)*PI,y=sin(phi),a=v*2*PI;
    const x=.052*cos(phi)*cos(a)*(1+.44*y);
    return [vec(x,2.169+.037*y,bridge+.009+.036*cos(phi)*sin(a)),blend(0x211824,0x392633,t)];
  });
  features(model,project);
  fringe(head);
  const end=head.count;
  // A continuous outer wave wraps around the gilded forelock. Both
  // ends disappear into the hairline when the head turns.
  head.lock([[-.065,2.81,1.55],[-.298,2.932,1.592],[-.326,3.14,1.502],
    [-.155,3.316,1.34],[.078,3.351,1.264],[.211,3.225,1.218]],
    .153,.145,[0,0,1],t=>blend(cream,white,ramp(.06,.48,t)),18,10);
  head.lock([[-.268,2.999,1.477],[-.227,3.191,1.556],[-.082,3.274,1.479],[.138,3.268,1.382]],
    .129,.118,[0,0,1],white,12,8);
  // A lifted return curls over the crown, then tucks into the right
  // temple. The lower lock cradles the spiral instead of a round bead.
  head.lock([[-.24,3.194,1.48],[-.05,3.349,1.441],[.136,3.325,1.444],
    [.224,3.23,1.439],[.348,3.163,1.347]],
    .099,.094,[0,0,1],t=>blend(white,0xf6be96,ramp(.31,.87,t)),14,8);
  head.lock([[-.353,3.072,1.493],[-.338,2.883,1.589],[-.196,2.725,1.645],
    [.056,2.699,1.648],[.285,2.85,1.552]],
    .107,.098,[0,0,1],t=>blend(white,cream,ramp(.03,.62,t)),16,8);
  head.lock([[-.409,3.065,1.523],[-.317,3.223,1.614],[-.147,3.309,1.594],
    [.055,3.312,1.553],[.147,3.227,1.511]],
    .088,.085,[0,0,1],t=>blend(white,0xffcb9e,ramp(.18,1,t)),16,9);
  const center=vec(.039,2.953,1.546),radius=.31;
  head.grid(16,28,(t,v)=>{
    const phi=(t-.5)*PI,a=v*2*PI;
    const x=cos(phi)*cos(a),y=sin(phi),z=cos(phi)*sin(a);
    const root=ramp(.05,.99,y)*(1-ramp(.08,.52,z));
    const q=vec(x-.18*root,y+.07*root,z-.21*root).multiplyScalar(radius).add(center);
    return [q,blend(0xf4b483,white,.21+.78*ramp(-1,.4,y)),vec(x-.09*root,y,z).normalize()];
  });
  spiral(nose,center,vec(0,0,1),radius);
  const mesh=head.finish();
  mesh.userData={shellIndexCount};
  comb(mesh,headField,.825,faceTint,start,end);
  // Sweep from the centre of the forehead out to the cheeks. Evaluate
  // in bind space so the painted grain stays attached during a turn.
  const {position,uv}=mesh.geometry.attributes;
  for(let i=0;i<end;i++) {
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i);
    if(i>=start) {
      // Tint the undercut, leaving the upward-facing comb bright.
      const under=ramp(.24,-.66,mesh.geometry.attributes.normal.getY(i));
      const shade=ramp(.008,.102,headField(x,y,z))*(.08+.29*under);
      const c=mesh.geometry.attributes.color;
      c.setXYZ(i,c.getX(i)*(1-shade*.39),c.getY(i)*(1-shade),c.getZ(i)*(1-shade));
    }
    const spread=ramp(.24,.92,x);
    const cheek=.13*sin(4.3*(y-2.12))+.28*(y-2.12);
    const nape=.23*sin(3.85*(y-2.33))+.18*(y-2.4);
    const wave=nape+(cheek-nape)*ramp(.39,1.15,z);
    // Around the muzzle rotate the direction of the brush towards
    // the cheek. Keep the colour field continuous over the entire cap.
    const mask=spread*ramp(1.72,2.03,y)*ramp(2.86,2.36,y)*ramp(.94,1.32,z);
    const u=.67*x+.34*z+spread*wave;
    uv.setXY(i,u+mask*(1.08*(y-2.17)-.19*x-.32*(x-.8)**2),-.72*y+.15*z+.28*x+.48*mask*x);
  }
  nose.finish();
}
