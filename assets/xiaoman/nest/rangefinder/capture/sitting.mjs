function smooth(t) {
  t = Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}

// Time runs on the resident's clock. Each sitting belongs to one camera
// pickup. A shot is acknowledged only on the first live frames after review.
export function sitting(input) {
  let name='', age=0, attention=0, idle=0, found=false, finder=false;
  let pending=false, taken=0, quiet=0, elapsed=0;
  const after=['surprise','paw','wink','shy'];
  const v={x:0,y:0,eyes:0,ear:0,nod:0,roll:0,lids:0,wink:0,paw:0,joy:0};
  const start=next=>{ name=next; age=0; };
  function clear() {
    start('');
    quiet=idle=attention=0;
    pending=found=false;
  }
  function tick(dt,night,awake=true) {
    if (!awake || !input) clear();
    else if (input.hold || input.review) return v;
    else {
      age+=dt;
      elapsed+=dt;
      attention=Math.max(0,Math.min(.35,attention+(input.framed?dt:-dt*1.6)));
      const enter=input.finder && !finder;
      finder=input.finder;
      if (!input.framed) pending=false;
      if (!attention) clear();
      else if (attention>=.1 && !found) {
        found=true;
        start(finder?'curious':'peek');
      } else if (found) {
        idle+=dt;
        // A burst replaces the pending beat. No timers survive a dismissal.
        if (pending) {
          quiet+=dt;
          if (quiet>.14) {
            start(after[taken++%after.length]);
            idle=0;
            pending=false;
          }
        } else if (enter) { start('curious'); idle=0; }
        else if (name!=='portrait' && age>(name==='surprise'?.92:name==='paw'?2.35:1.82)) start('portrait');
        else if (idle>7 && name==='portrait') {
          start(night || elapsed>28?'sleepy':elapsed>14?'shy':'wink');
          idle=0;
        }
      }
    }
    // Look first, lift the ears next, then let the head and wrists follow.
    const t=age, ease=(a,b)=>smooth((t-a)/(b-a));
    const beat=(a,b,c,d)=>ease(a,b)-ease(c,d);
    const ears=beat(.09,.23,.32,.64), head=ease(.19,.53);
    let x=0,y=-.12,ear=6*ears,nod=-11,roll=9,joy=.31,lids=0,wink=0,paw=0;
    switch(name) {
      case 'peek':
        nod+=58*beat(0,.17,.23,.67)-31*beat(.35,.77,.88,1.36);
        y-=.46*beat(.2,.55,.78,1.26);
        break;
      case 'curious': roll=-9; ear+=5*head; x=.21; break;
      case 'portrait': joy=.64; lids=.12; break;
      case 'wink': wink=beat(.31,.47,1.02,1.26); roll-=9*wink; joy=.86; break;
      case 'paw':
        paw=beat(.32,.73,1.56,2.12);
        roll+=7*paw;
        nod-=12*paw;
        joy=.76;
        break;
      case 'shy':
        x=-.67; y=.83; roll=-1; nod=39; lids=.48*head;
        break;
      case 'sleepy':
        nod+=56*beat(.16,.96,1.18,1.78);
        lids=.93*beat(.05,.76,1.15,1.64);
        ear-=10*lids;
        break;
      case 'surprise':
        ear-=25*ears;
        nod-=34*beat(.1,.3,.35,.73);
        lids=.78*beat(.02,.105,.12,.23);
        joy=.09;
    }
    const mix=(k,value,tau)=>{ v[k]+=((name?value:0)-v[k])*(1-Math.exp(-dt/tau)); };
    mix('eyes',1,.11); mix('x',x,.072); mix('y',y,.072);
    mix('ear',ear,.054); mix('wink',wink,.042); mix('lids',lids,.045);
    mix('paw',paw,.079); mix('joy',joy,.19);
    if (!name || t>.16) {
      mix('nod',nod,name==='surprise'?.062:.115);
      mix('roll',roll,.15);
    }
    return v;
  }
  return {tick,clear,get name(){return name;},
    shot(){ if (input?.framed) { pending=true; quiet=0; } },
    stop(){ input=null; clear(); },
    get done(){ return !input && v.eyes<.001 && v.paw<.001; }};
}
