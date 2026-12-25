// Stops are in room metres. The rug is the only safe place to jump.
// The two outside lanes keep a tail's length clear of the desk legs.
// Lie at a three-quarter angle facing the open side of the rug. This
// leaves the inside hind foot in position for the first returning step.
export const landing=[-1.723,3.55,1];
export const walks={
  rug:{path:[],beats:[['Stretch',2.36],['Lie',5.2],['Curl',9],['Stand',1.6]]},
  pine:{path:[[-2.68,3.17],[-2.73,1.38,Math.PI]],
    beats:[['Listen',1.9,0,.61],['Sniff',2.2,-.27,.24],['Observe',2.38,.23,.47]]},
  shelf:{path:[[2.83,3.37],[3.05,1.48,2.83]],
    beats:[['Sit',2.5,.13,.78],['Listen',1.96,.29,.87],['Observe',2.6,-.11,.69]]},
  door:{path:[[-3.78,2.82,-Math.PI/2]],
    beats:[['Observe',2.8,-.28,.24],['Listen',2.1,.17,.47],['Stand',1.1,.45,.06]]}
};

export function carpetHeight(x,z){
  // Ease only across the bound edge. The root follows the centre of
  // pressure while shadow samples use the actual position of each paw.
  const d=Math.min(2.315-Math.abs(x),1.905-Math.abs(z-2.54));
  const f=Math.max(0,Math.min(1,.5+d/.13));
  return .012*f*f*(3-2*f);
}

export function outing(name,actor,size){
  const {path,beats}=walks[name];
  const look={x:0,y:0};
  let index=-1,beat=0,wait=0,returning=false,done=false,rock=0,rest=false;
  function step([x,z,yaw]){
    actor.move((x-landing[0])/size,(z-landing[1])/size,yaw);
  }
  function recall(sleep=false){
    rest=sleep;
    if(returning)return;
    returning=true;
    if(actor.target===look)actor.target=null;
    // Brake on the current straight segment, then retrace its start.
    // A diagonal shortcut on the shelf route would cut through the desk.
    if(index>=0||beat)actor.act('Stop');
  }
  return {
    name,recall,get rest(){return rest},get rock(){return rock},
    advance(dt){
      actor.idle=0;
      const lean=!returning&&name==='rug'&&beat===2?
        Math.sin(Math.PI*wait/beats[1][1])**4:0;
      rock+=(lean-rock)*(1-Math.exp(-dt*6));
      if(actor.busy()||returning&&rock>.01)return false;
      if(done)return true;
      if(returning){
        if(index>0)step(path[--index]);
        else {step(landing);done=true}
      }else if(index+1<path.length)step(path[++index]);
      else if((wait-=dt)<=0){
        if(beat===beats.length){recall();return false}
        const [action,duration,x=0,y=0]=beats[beat++];
        wait=duration;look.x=x;look.y=y;
        actor.target=look;actor.act(action);
      }
      return false;
    }
  };
}
