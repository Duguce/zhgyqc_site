import {CatmullRomCurve3} from 'three';
import {mantle,comb,silkTip} from './fur.mjs';
import {features} from './features.mjs';
import {part,surface,ovalField,union,blend,ramp,vec,white,cream,gold,PI,sin,cos} from './geometry.mjs';

function skull(x,y,z) {
  let d=ovalField(x,y-2.428,z-.947,1.009,.847,.845);
  d=union(d,ovalField(x,y-2.106,z-1.118,.975,.573,.688),.174);
  d=union(d,ovalField(Math.abs(x)-.131,y-2.055,z-1.674,.254,.195,.194),.105);
  return d;
}
// Attach the thin layers of the eyes, eyelids and mouth to the curved face.
function project(x,y,field=skull) {
  let near=2,far=1.18;
  for(let i=0;i<13;i++) {
    const z=(near+far)/2;
    if(field(x,y,z)<0) far=z; else near=z;
  }
  return near;
}

// The gold line rolls out from a tight inner curl and returns under the
// lifted outer lock. Project both edges into the same field as the skull
// so the width tapers without either edge lifting away in profile.
function gild(mesh) {
  const path=new CatmullRomCurve3([
    [-.009,3.011],[.063,3.017],[.088,2.953],[.031,2.895],[-.077,2.9],
    [-.143,2.997],[-.087,3.122],[.048,3.172],[.186,3.113],
    [.238,2.976],[.192,2.851],[.072,2.79],[-.112,2.834]
  ].map(([x,y])=>vec(x,y,0)));
  mesh.grid(48,6,(t,v)=>{
    const p=path.getPoint(t),axis=path.getTangent(t);
    const width=(.025+.022*ramp(.57,.741,t))*Math.sqrt(ramp(0,.09,t)*ramp(1,.829,t));
    const offset=width*cos(2*PI*v);
    const x=p.x-axis.y*offset,y=p.y+axis.x*offset;
    // Embed the underside in the coat. Collapse the two ends to points.
    const lift=.013*sin(2*PI*v)*ramp(0,.017,width)-.004;
    return [vec(x,y,project(x,y,headField)+lift),blend(0xb67032,gold,ramp(-1,-.18,cos(2*PI*v)))];
  });
}

const newColor=hex=>blend(hex,hex,0);
// The cheeks, temples, crown and nape belong to the same closed skin.
// Keep the mask around the eyes and muzzle clear for all expression keys.
const mantleField=mantle(skull,[
  // The lower cheek rolls back under the eye. Leave a notch between
  // this cushion and the smaller upturned lock at the temple.
  [.082,1,[.57,2.136,1.31,.23],[.843,2.097,1.334,.204],[.948,2.054,1.306,.172],[.947,1.978,1.256,.136]],
  [.104,1,[.501,1.991,1.3,.227],[.743,1.938,1.316,.18],[.863,1.918,1.243,.119]],
  [.084,1,[.42,1.965,1.303,.198],[.615,1.865,1.281,.145],[.771,1.84,1.194,.074]],
  [.066,1,[.68,2.534,1.16,.186],[.882,2.376,1.241,.152],[1.039,2.348,1.214,.122],[1.164,2.452,1.144,.051]],
  [.092,.94,[.562,2.817,1.178,.214],[.891,2.667,1.232,.152],[.986,2.488,1.172,.059]],
  // Carry the upturned cheek into the ruff behind the ear. Each ridge
  // shares the skin of the previous one, including at full jaw flex.
  [.127,1.13,[.884,2.34,1.245,.169],[.95,2.291,.968,.145],[.916,2.259,.69,.123],[.881,2.347,.386,.067]],
  [.131,1.07,[.836,2.071,1.287,.183],[.914,2.042,1.034,.152],[.887,2.031,.716,.134],[.849,2.096,.398,.061]],
  [.142,1.04,[.766,1.963,1.124,.149],[.797,1.858,.91,.111],[.747,1.818,.623,.086]],
  [.107,1.1,[.686,2.896,.78,.177],[.926,2.643,.748,.129],[1.043,2.518,.548,.058]],
  [.105,.92,[.065,3.044,1.01,.22],[.425,3.161,1.177,.219],[.695,3.036,1.284,.151],[.867,2.893,1.295,.068]],
  [.079,.96,[.28,2.919,1.269,.166],[.636,2.896,1.351,.143],[.868,2.764,1.344,.078]],
  [.136,.83,[.123,2.813,.348,.284],[.479,2.568,.241,.297],[.758,2.364,.255,.211],[.947,2.299,.441,.093]],
  [.119,.84,[.197,2.502,.316,.259],[.491,2.204,.285,.231],[.749,2.063,.352,.177],[.927,2.066,.466,.085]],
  [.115,.9,[.202,2.203,.357,.251],[.498,1.941,.455,.196],[.772,1.84,.614,.064]],
  [.117,.92,[.045,3.084,.568,.248],[.192,2.726,.193,.245],[.304,2.382,.113,.196],[.21,2.097,.195,.088]],
  [.147,.78,[0,3.197,.915,.169],[0,3.084,.543,.267],[0,2.769,.21,.229],[0,2.458,.052,.093]]
]);

// A single volume runs from the off-centre crown over the forehead.
// Roll the lower edge under the tuft and soften the root at the hairline.
export function headField(x,y,z) {
  const base=mantleField(x,y,z);
  if(y<2.43||Math.abs(x)>.74||z<.67)return base;
  const arch=ovalField(x+.125,y-3.156,z-1.369+.61*(y-3.156),.359,.302,.294);
  const roll=ovalField(x-.032+.21*(y-2.979),y-2.979,z-1.558+.35*(y-2.979),.329,.289,.281);
  return union(base,union(arch,roll,.119),.061+.058*ramp(2.91,3.25,y));
}

function faceTint(p) {
  const tint=ramp(0,.17,1.55-p.z)*.25+.32*ramp(2.06,1.51,p.y);
  const socket=Math.exp(-(((Math.abs(p.x)-.462)/.34)**2+((p.y-2.396)/.203)**2))*ramp(1.22,1.54,p.z);
  const pink=Math.exp(-(((Math.abs(p.x)-.611)/.262)**2+((p.y-2.063)/.128)**2));
  return blend(white,0xe5a884,tint+.31*socket).lerp(newColor(0xffa17a),pink*.74*ramp(1.24,1.53,p.z));
}

function fringe(head) {
  // Place the roots inside the sculpt, leaving only the tapered ends free.
  for(const d of [-1,1]) {
    const sweep=(path,w,h,axis=[0,0,1],rows=6,cols=6)=>
      silkTip(head,path.map(([x,y,z])=>[x*d,y,z]),w,h,axis,rows,cols);
    // Two broad arcs and a recessed turn under the jaw. Keep enough
    // cross sections through the curves to avoid sawtooth tips in profile.
    const curl=(path,w,h)=>sweep(path,w,h,[0,0,1],12,8);
    curl([[.685,2.385,1.343],[.926,2.37,1.402],[1.142,2.384,1.351],[1.223,2.564,1.227]],.155,.134);
    curl([[.643,2.18,1.422],[.905,2.157,1.47],[1.018,2.016,1.389],[.932,1.822,1.296]],.176,.146);
    curl([[.624,2.014,1.431],[.786,1.957,1.439],[.857,1.841,1.359],[.691,1.676,1.275]],.14,.126);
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
    // Cross the side of the skull in depth, with the narrow radius
    // normal to the temple. Start below the forward locks and sweep
    // back into the nape instead of terminating on the side plane.
    const side=(path,w,h)=>sweep(path,w,h,[d,0,0],12,8);
    side([[.862,2.592,1.226],[.943,2.523,.933],[.965,2.48,.601],[.881,2.581,.314]],.125,.094);
    side([[.946,2.331,1.291],[1.025,2.301,.942],[.995,2.281,.607],[.868,2.331,.307],[.725,2.477,.142]],.156,.123);
    side([[.898,2.066,1.294],[.973,2.068,.955],[.945,2.019,.715],[.894,2.028,.403],[.764,2.164,.183]],.161,.117);
    side([[.765,1.934,1.149],[.837,1.847,.923],[.795,1.803,.621],[.604,1.936,.267]],.106,.086);
    side([[.526,2.294,.342],[.58,2.111,.244],[.505,2.051,.109],[.413,2.047,.016],[.348,2.109,-.065]],.129,.149);
    // Return the tips to the back comb, underneath the two nape curls.
    sweep([[.536,2.524,.227],[.776,2.371,.281],[.938,2.343,.38],[1.064,2.448,.499]],.144,.143,[0,0,-1],10,8);
    sweep([[.458,2.215,.269],[.663,2.043,.268],[.859,2.015,.384],[1.018,2.147,.516]],.137,.124,[0,0,-1],10,8);
    sweep([[.172,2.235,.259],[.344,2.007,.223],[.55,1.842,.354],[.783,1.804,.457]],.153,.127,[0,0,-1],10,8);
    side([[.291,2.679,.244],[.396,2.413,.138],[.361,2.316,.029],[.313,2.312,-.078],[.266,2.405,-.165]],.175,.186);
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
  // Roots are buried under the raised roll. Only the swept tips remain
  // free of the surface, leaving the central area clear for the gold.
  head.lock([[-.151,2.919,1.561],[-.351,2.974,1.577],[-.393,3.15,1.492],
    [-.244,3.352,1.363],[-.043,3.381,1.282],[.154,3.276,1.253]],
    .128,.121,[0,0,1],t=>blend(cream,white,ramp(.06,.48,t)),18,10);
  head.lock([[-.255,3.161,1.517],[-.116,3.339,1.465],[.091,3.321,1.435],
    [.173,3.227,1.414],[.296,3.142,1.327]],
    .105,.104,[0,0,1],t=>blend(white,0xf6be96,ramp(.31,.87,t)),14,8);
  head.lock([[-.35,3.105,1.532],[-.33,2.917,1.626],[-.183,2.773,1.662],
    [.036,2.724,1.681],[.274,2.843,1.561]],
    .098,.087,[0,0,1],t=>blend(white,cream,ramp(.03,.62,t)),16,8);
  gild(nose);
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
      const shade=ramp(.008,.102,headField(position.getX(i),y,z))*(.08+.29*under);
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
