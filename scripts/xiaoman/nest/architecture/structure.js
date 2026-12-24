import {polished} from '../materials/timber.js';
import * as T from 'three';
import {box,beam,group,post,random,branch} from '../core/studio.js';
import {piers} from '../landscape/bedrock.js';
import {doorZ} from './grid.js';
import {bays,bayPitch,boards,landing,plankPitch,plankStart,platformEnd,platformHalf,platformRail,railHalf,trail,trestle} from './trail.js';

// A housed diagonal, with the pin passing through both oak cheeks.
function brace(p,m,foot,head,width){
  const member=beam(p,m.externalOak,foot,head,width);
  member.rotation.set(Math.atan2(head[2]-foot[2],head[1]-foot[1]),0,Math.PI/2);
  for(const [a,b] of [[foot,head],[head,foot]]){
    const [x,y,z]=a;
    const length=Math.hypot(b[1]-y,b[2]-z);
    const t=width*.83/length;
    const py=y+t*(b[1]-y),pz=z+t*(b[2]-z);
    const collar=box(p,m.brass,x,py,pz,width*.32,width+.012,width+.012);
    // Copy the long member's orientation even for the mirrored top joint.
    collar.quaternion.copy(member.quaternion);
    const half=width/2+.013;
    branch(p,m.brass,[x-half,py,pz],[x+half,py,pz],.022,.022,8);
  }
}

// Split stone bearing with a timber shoe. The tail of the stone is let
// into the shelf so the diagonal terminates on a level seat.
function socket(p,m,x,y,z,width){
  box(p,m.sill,x,y-.27,z+.29,width,.296,.97,.018);
  box(p,m.sill,x,y-.465,z+.39,width*.83,.114,.74,.009);
  box(p,m.externalOak,x,y-.056,z+.026,width*.76,.136,.41,.008);
  box(p,m.brass,x,y-.06,z-.175,width*.33,.112,.024);
  for(const s of [-1,1]){
    const dx=width*.263*s;
    box(p,m.externalOak,x+dx,y+.036,z+.021,.066,.13,.29,.005);
    post(p,m.brass,x+dx,y+.103,z-.067,.013,.016,.01,8);
  }
}

export function footing(house,m){
  const p=group(house);
  // Granite piers continue down into the bedrock, behind the cantilever.
  for(const x of piers){
    // Each sleeper spans both masonry seats, with its nose over the brace.
    box(p,m.externalOak,x,-.5,3.31,.29,.28,7.62);
    for(const z of [2.24,6.66]){
      box(p,m.sill,x,-.947,z,.722,.38,.842);
      box(p,m.sill,x,-.666,z,.84,.18,.98,.025);
      box(p,m.sill,x,-.49,z,.55,.17,.63,.013);
    }
    box(p,m.exterior,x,-.675,-.165,.323,.098,.655);
    box(p,m.externalOak,x,-.775,-.075,.244,.113,.434);
    socket(p,m,x,-2.26,1.014,.73);
    brace(p,m,[x,-2.26,1.014],[x,-.55,-.21],.244);
    beam(p,m.exterior,[x,-.55,.96],[x,-1.49,.463],.136);
    box(p,m.externalOak,x,-1.49,.463,.293,.139,.256);
    box(p,m.brass,x,-.493,-.287,.31,.287,.062);
  }
  // Continuous front binding and short joists support the outer bay.
  box(p,m.externalOak,0,-.456,-.37,9.45,.209,.205);
  for(let i=-5;i<=5;i++){
    const x=i*.845;
    box(p,m.exterior,x,-.459,-.148,.129,.149,.714);
    box(p,m.externalOak,x,-.462,-.513,.147,.157,.035);
  }
  return p;
}

export function bridge(house,m){
  const p=group(house),rand=random(90),stock=random(419);
  trail(p,m);
  for(let i=0;i<boards;i++){
    const x=plankStart-i*plankPitch;
    const top=rand()*.002;
    const wide=x>platformEnd;
    const board=box(p,m.walk,x,top-.065,doorZ,.238+rand()*.004,.13,wide?2*platformHalf:1.98,.005);
    const {position:pos,uv}=board.geometry.attributes,tones=[],base=.7+rand()*.46;
    // Take a different cut from the timber for each board. Continue
    // lengthwise around the bevel, turning the grain only at the ends.
    const start=stock()*9,layer=stock()*7,scale=.45+.21*stock(),bow=stock()*.025-.012;
    for(let j=0;j<pos.count;j++){
      const face=Math.floor(3*j/pos.count);
      const u=pos.getX(j),v=pos.getY(j),z=pos.getZ(j);
      uv.setXY(j,start+(face===2?u:z)*scale,layer+(face===1?u:v)+bow*z);
      const wear=1-Math.min(1,Math.abs(pos.getZ(j))/.82);
      const gutter=Math.pow(Math.min(1,Math.abs(u)/.12),6);
      const tone=base*(.84+.16*v/.065)*(.94+.23*wear)*(1-.27*gutter);
      tones.push(tone,tone,tone);
    }
    board.geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    // Fasten directly into the joists, clear of the post shoes.
    const offset=x-trestle(Math.round((trestle(0)-x)/bayPitch));
    if(Math.abs(offset)>.098){
      for(const side of [-1,1])post(p,m.brass,x,top-.001,doorZ+((wide?platformRail:railHalf)-.044)*side,.011,.016,.008,10);
    }
  }
  // The deck projects past the wall plate. Bind its inner ends into the
  // existing sill beam, and the outer ends into the first cliff trestle.
  const turn=trestle(1);
  box(p,m.externalOak,-4.89,-.341,doorZ,.292,.249,2.84);
  for(const s of [-1,1]){
    const outer=doorZ+s*platformRail,inner=doorZ+s*railHalf;
    for(const z of [outer,inner]){
      const end=z===outer?platformEnd:landing;
      box(p,m.externalOak,(-4.61+end)/2,-.225,z,-4.61-end,.194,.178);
    }
    // The return is housed inside the corner posts, not butted against
    // the face of either rail. Keep the bevels clear at the mitres.
    for(const [y,h,w,r] of [[.795,.08,.085,.011],[.31,.07,.064,.006],[.728,.044,.062,0]]){
      const make=(x,z,l,d)=>{
        const bar=box(p,r?m.exterior:m.externalOak,x,y,z,l,h,d,r);
        if(y===.795)polished(bar);
      };
      make((trestle(0)+turn)/2,outer,bayPitch-.089,w);
      make(turn,(outer+inner)/2,w,platformRail-railHalf-.089);
      make((turn+landing-.115)/2,inner,turn-landing+.029,w);
    }
    // Two posts share the turning station, one for each rail width.
    for(let k=0;k<=bays+1;k++){
      const i=k<2?k:k-1,z=k<2?outer:inner;
      const x=trestle(i);
      box(p,m.exterior,x,.32,z,.119,1.18,.119,.005);
      box(p,m.externalOak,x,.066,z,.154,.13,.154,.006);
      for(const dir of [-1,1]){
        // Fold the shoe down over the post, one peened rivet per face.
        box(p,m.brass,x,.094,z+dir*.077,.108,.044,.006);
        branch(p,m.brass,[x,.094,z+dir*.079],[x,.094,z+dir*.086],.011,.008,8);
      }
      // The cap overlaps a dark timber fillet, with a thin folded lip
      // to shed water rather than a solid block of bright metal.
      box(p,m.externalOak,x,.876,z,.145,.032,.145,.004);
      box(p,m.brass,x,.9,z,.16,.022,.16,.004);
      post(p,m.brass,x,.93,z,.058,.108,.043,4).rotation.y=Math.PI/4;
      post(p,m.brass,x,.953,z,.03,.058,.009,4).rotation.y=Math.PI/4;
      for(const h of [.33,.718])box(p,m.externalOak,x,h,z,.134,.053,.135,.005);
      for(const h of [.31,.795]){
        const bolt=post(p,m.brass,x,h,z-s*.061,.014,.014,.009,8);
        bolt.rotation.x=Math.PI/2;
      }
      if(k!==1&&i<bays){
        // A recessed rail with two mitred knee braces per bay.
        beam(p,m.externalOak,[x-.057,.476,z],[x-.282,.71,z],.043,.046);
        beam(p,m.externalOak,[x-1.258,.476,z],[x-1.033,.71,z],.043,.046);
      }
      if(s===-1&&k>=2&&i%2&&i<bays){
        // Carry the inboard end of each crossbeam into the cliff face.
        const toe=i===1?outer:inner;
        box(p,m.externalOak,x,-.43,(toe+4.69)/2,.21,.25,5.09-toe);
        box(p,m.sill,x,-1.079,4.79,.51,.882,.66,.019);
        box(p,m.sill,x,-.594,4.79,.61,.103,.73,.014);
        box(p,m.externalOak,x,-.38,toe,.27,.18,.33,.009);
        brace(p,m,[x,-2.54,4.01],[x,-.43,toe],.19);
        beam(p,m.exterior,[x,-.49,3.24],[x,-1.39,T.MathUtils.lerp(toe,4.01,.455)],.114);
        socket(p,m,x,-2.54,4.01,.61);
      }
    }
  }
  return p;
}
