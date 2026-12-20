// Timing and pose offsets for the live character.
// Positive pitch lowers the muzzle. The two ear fans turn in opposite senses.
export const moods=['Happy','Curious','Shy','Drowsy','Surprised','Sad'];
export const idleLength=8.4;
export const ease=t=>(t=Math.min(1,Math.max(0,t)),t*t*(3-2*t));
const {sin,cos,PI}=Math;
const pulse=(t,start,rise,hold,fall)=>ease((t-start)/rise)*ease((start+rise+hold+fall-t)/fall);

export function blinkAt(time) {
  const t=time%idleLength;
  return Math.max(pulse(t,1.57,.076,.023,.147),pulse(t,4.86,.082,.026,.141),
    .76*pulse(t,5.191,.07,.012,.119),pulse(t,7.54,.08,.018,.15));
}
export function expression(weights,t) {
  const [joy,quest,shy,sleep,wow,sad]=weights;
  const s=t*PI*2/idleLength;
  const nod=cos(4*s);
  return {
    pitch:joy*(-.079+.041*nod)-.066*quest+.154*shy+(.18+.048*nod)*sleep-.134*wow+.112*sad,
    turn:.096*quest-.185*shy-.056*sad,
    tilt:.074*joy+(.226+.018*nod)*quest-.13*shy-.078*sleep+.061*wow+.124*sad,
    ear:.051*joy+.105*quest-.182*shy-.253*sleep+.149*wow-.26*sad,
    flap:joy*.1+.06*quest+wow*.17-.108*sleep-.075*sad,
    tail:(.062*joy+.023*quest)*sin(8*s)-.021*(shy+sad+sleep)+.025*wow,
    gazeX:-.46*shy+.13*quest,
    gazeY:-.48*shy+.18*quest-.18*sleep+.38*sad,
    blush:.41*joy+.85*shy+.14*sad,
    focus:1+.064*quest+.126*sad-.14*wow
  };
}

// This layer never touches the support chains or the root. The muzzle
// follows the eyes, with the neck carrying a smaller part of the twist.
export function emote({neck,head,ears,fringe,wings,tail},pose,x=0,y=0) {
  const pitch=pose.pitch-y*.135,turn=pose.turn+x*.254;
  neck.rotateY(turn*.26);
  neck.rotateX(pitch*.27);
  head.rotateY(turn*.74);
  head.rotateX(pitch*.73);
  head.rotateZ(pose.tilt);
  ears.forEach((ear,i)=>{
    const d=i?1:-1;
    ear.rotateZ(d*pose.ear+pose.tilt*.24);
    ear.rotateX(d*turn*.32);
    fringe[i].rotateZ(.127*d*pose.ear-.062*pose.tilt);
  });
  wings.forEach((wing,i)=>wing.rotateZ((i?1:-1)*pose.flap));
  tail.forEach((bone,i)=>{
    bone.rotateY(pose.tail*(1-i*.09));
    bone.rotateZ(pose.tail*.36);
  });
}

