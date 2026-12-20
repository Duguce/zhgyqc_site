import {portrait} from './portrait.js';
import {track,crop,framed} from './tracking.mjs';
import {rack,focusPlane,meter} from './optics.mjs';

const pad = 42;
const width = 1500, height = 1000, span = 2600, rim = 760, depth = 730;
export function canvas(w=width,h=height) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function plate(ctx,img,x,y,w,h) {
  if (!img || img.hidden || !(img.naturalWidth ?? img.width)) return;
  ctx.drawImage(img,x,y,w,h ?? w*img.naturalHeight/img.naturalWidth);
}
function glow(ctx,x,y,r,color) {
  const g = ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(x-r,y-r,r*2,r*2);
}
function windowView(ctx,room,night) {
  const style = getComputedStyle(room);
  const sky = ctx.createLinearGradient(0,45,0,rim);
  sky.addColorStop(0,style.getPropertyValue('--zenith').trim() || '#77aadf');
  sky.addColorStop(1,style.getPropertyValue('--horizon').trim() || '#fff0d6');
  ctx.fillStyle = sky;
  ctx.fillRect(-pad,-pad,span+2*pad,1500+2*pad);
  const vista = room.querySelector('.vista');
  ctx.save();
  for (const star of vista.querySelectorAll('.stars i')) {
    ctx.globalAlpha = Number(style.getPropertyValue('--star-light'))*.72;
    ctx.fillStyle = 'ivory';
    ctx.fillRect(parseFloat(star.style.left)*26,parseFloat(star.style.top)*8,2,2);
  }
  const orb = vista.querySelector(night?'.moon':'.sun');
  const light = getComputedStyle(orb);
  ctx.globalAlpha = Number(light.opacity);
  const x = parseFloat(light.left)/vista.clientWidth*span;
  const y = parseFloat(light.top)/vista.clientHeight*rim;
  glow(ctx,x,y,170,'#fff2b57a');
  ctx.fillStyle='#fff6d6';
  ctx.translate(x,y);
  ctx.scale(2.4,2.4);
  if (night) ctx.fill(new Path2D(orb.querySelector('path').getAttribute('d') || ''));
  else { ctx.beginPath(); ctx.arc(0,0,16,0,2*Math.PI); ctx.fill(); }
  ctx.restore();
  const hills = vista.querySelector('.hills');
  ctx.save();
  ctx.filter = getComputedStyle(hills.parentNode).filter+' '+getComputedStyle(hills).filter;
  plate(ctx,hills,0,215,span,590);
  const snow = vista.querySelector('.snowcap');
  if (snow) {
    ctx.globalAlpha = +getComputedStyle(snow).opacity;
    plate(ctx,snow,0,215,span,590);
  }
  ctx.restore();
  if (night) {
    ctx.fillStyle = '#18346175';
    ctx.fillRect(-pad,-pad,span+2*pad,2*rim);
  }
  // In the bottom corners the desk tapers away. Fade the landscape into
  // the room colour before reaching the lower edge of the mountain plate.
  const edge=ctx.createLinearGradient(0,rim-22,0,rim+44);
  const base=night?'#203b61':'#a3bfce';
  edge.addColorStop(0,base+'00');
  edge.addColorStop(1,base);
  ctx.fillStyle=edge;
  ctx.fillRect(-pad,rim-22,span+2*pad,rim);
}
function precipitation(ctx,weather,x,y,seconds) {
  if (weather.hidden) return;
  const field = weather.particles?.();
  if (!field?.weather) return;
  const {flakes,drops,time,drying,fading} = field;
  const {sky,wind,intensity,temperature} = field.weather;
  const rain = sky==='rain';
  const strength = drying ? Math.max(0,1-(drying-1)/1.5) : 1-fading;
  ctx.save();
  ctx.translate(-x,-y);
  ctx.beginPath();
  ctx.rect(0,0,span,rim);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rain ? '#d7efff' : temperature < -3 ? '#dcf3ff' : '#fffdf6';
  // Integrate each moving particle along its own tangent, not the static
  // glass or desk. Short exposures freeze the current particle positions.
  for (const p of flakes) {
    const drift = rain ? wind*.7 : wind*.17+.04*Math.cos(time*1.65+p.phase);
    const fall = rain ? 1.8+intensity : .13+.03*intensity;
    const dx = drift*span*p.z*seconds, dy = fall*rim*p.z*seconds;
    ctx.lineWidth = rain ? 1+p.z : 1.2+5*p.z*p.z;
    ctx.globalAlpha = strength*(.16+.79*p.z)/Math.sqrt(1+dy/16);
    ctx.beginPath();
    ctx.moveTo(p.x*span,p.y*rim);
    ctx.lineTo(p.x*span-dx,p.y*rim-dy);
    ctx.stroke();
  }
  for (const p of drops) {
    ctx.globalAlpha = .35*p.z;
    ctx.beginPath();
    ctx.arc(p.x*span,p.y*rim,4*p.z,0,Math.PI);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}
function table(ctx,room,lit) {
  const get = s=>room.querySelector(s);
  ctx.save();
  ctx.filter = getComputedStyle(get('.furniture > .surface')).filter;
  plate(ctx,get('.furniture > .surface'),0,rim-.21*depth,span,1.3*depth);
  ctx.filter = getComputedStyle(get('.spread')).filter;
  plate(ctx,get('.spread'),.395*span,rim-.085*depth,.29*span,.86*depth);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation='source-atop';
  if (lit) glow(ctx,702,996,605,'#ffba6059');
  // Soft occlusion sits under the feet, not under the lamp's long arm.
  for (const [x,y,r] of [[814,978,162],[543,975,120],[421,1311,164],[2160,982,130]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(1,.21);
    glow(ctx,0,0,r,'#100a09c2');
    ctx.restore();
  }
  ctx.restore();
}
function props(ctx,room,lit) {
  const get = s=>room.querySelector(s);
  function prop(name,x,y,w) {
    const img = get('.'+name+(lit?' img+img':' img'));
    ctx.save();
    ctx.filter = getComputedStyle(img.parentNode).filter;
    plate(ctx,img,x*span-w/2,rim+y-w*img.naturalHeight/img.naturalWidth,w);
    ctx.restore();
  }
  prop('mini',.313,.31*depth,.111*span);
  prop('brass',.2325,.27*depth+26,.2352*span);
  tile(ctx,room,'maple',.83,.32,442,427,1.85,0,3.8884);
}

function tile(ctx,room,name,x,y,w,h,left,top,scale) {
  const img = room.querySelector('.'+name+' img');
  ctx.save();
  ctx.translate(x*span-w/2,rim+y*depth-h);
  ctx.beginPath();
  ctx.rect(0,0,w,h);
  ctx.clip();
  ctx.filter = getComputedStyle(img.parentNode).filter;
  plate(ctx,img,-left*w,-top*h,w*scale);
  ctx.restore();
}

// Cache the complete field, not one crop per drag event. The source mask
// remains available for focus picking through gaps in leaves and handles.
function plane(top,bottom,z,left=0,right=span) {
  const source=canvas(right-left+2*pad,bottom-top+2*pad);
  const sharp=source.getContext('2d');
  let result,key,amount,sweep;
  function expose(render,asyncRead=false) {
    sharp.clearRect(0,0,source.width,source.height);
    sharp.save();
    sharp.translate(pad-left,pad-top);
    try { return render(sharp,asyncRead); }
    finally { sharp.restore(); }
  }
  async function prime(stamp,render) {
    await expose(render,true);
    key=stamp;
    amount=null;
  }
  function rebuild(stamp,radius,render,moving) {
    // Transient focus uses a continuously varying kernel on the original
    // plate. Rebuild the full aperture disc only at the final focus distance.
    sweep=null;
    if (stamp===key && radius===amount) return;
    if (stamp!==key) {
      expose(render);
      key=stamp;
      amount=null;
    }
    if (moving && 'filter' in sharp) { sweep=radius; return; }
    if (result && result!==source) result.width=0;
    result=defocus(source,radius);
    amount=radius;
  }
  function draw(ctx,x,y) {
    if (sweep>.48) ctx.filter='blur('+sweep*ctx.getTransform().a+'px)';
    ctx.drawImage(sweep!=null ? source : result,left-x-pad,top-y-pad,source.width,source.height);
    if (sweep>.48) ctx.filter='none';
  }
  function hit(x,y) {
    if (x<left || x>right || y<top || y>bottom) return;
    return sharp.getImageData(Math.round(x-left+pad),Math.round(y-top+pad),1,1).data[3]>90 ? z : undefined;
  }
  return {draw,rebuild,hit,prime};
}

// Approximate the aperture with a soft-edged disc. Accumulate premultiplied
// coverage so a bright object cannot paint a dark outline on the sky.
function defocus(source,r) {
  if (r<.48) return source;
  const {width:w,height:h}=source;
  const blur=canvas(w,h), c=blur.getContext('2d');
  // An 8-bit additive pass would quantize subtle gradients into 15-step
  // bands. On those canvases prefer a single continuous diffusion kernel.
  const disc=r>=3 && 'filter' in c && canvas(w,h);
  const b=disc && disc.getContext('2d',{colorType:'float16'});
  const precise=b && b.getContextAttributes?.().colorType==='float16';
  if (!('filter' in c)) {
    const scale=Math.max(1,r*1.6);
    const small=canvas(Math.round(w/scale),Math.round(h/scale));
    small.getContext('2d').drawImage(source,0,0,small.width,small.height);
    return small;
  }
  c.filter='blur('+r*(precise ? .54 : 1)+'px)';
  c.drawImage(source,0,0);
  if (!precise) return blur;
  b.globalCompositeOperation='lighter';
  // A central sample and two staggered rings. Match the nine curved
  // leaf tips without making distant point lights look like sharp polygons.
  const sector=Math.PI*2/9;
  b.globalAlpha=1/19;
  b.drawImage(blur,0,0);
  for (let i=0;i<18;i++) {
    const angle=i*sector*.5;
    const radius=r*(i%2 ? .79 : 1.47);
    b.drawImage(blur,radius*Math.cos(angle),radius*Math.sin(angle));
  }
  c.filter='none';
  c.globalCompositeOperation='copy';
  c.drawImage(disc,0,0);
  disc.width=0;
  return blur;
}

function steam(ctx,x,y,strength,now,radius) {
  if (!strength || x>570) return;
  ctx.save();
  ctx.translate(416-x,1120-y);
  ctx.lineWidth=5;
  ctx.filter='blur('+Math.hypot(5,radius)+'px)';
  ctx.strokeStyle='#fff6dc';
  for (let i=0;i<3;i++) {
    const t=(now/3100+i/3)%1;
    const h=160*strength, dx=Math.sin(7*t+i)*16;
    ctx.globalAlpha=.48*strength*Math.sin(t*Math.PI);
    ctx.beginPath();
    ctx.moveTo((i-1)*32,-h*t);
    ctx.bezierCurveTo(dx-23,-h*t-31,dx+29,-h*t-56,dx,-h*t-96);
    ctx.stroke();
  }
  ctx.restore();
}

export function scene(room,light,reduced) {
  const pull=rack();
  const subject=room.querySelector('#resident');
  const source=room.cameraStage;
  const samplePose=source?.portrait ?? portrait(subject);
  const weather=room.querySelector('.vista canvas');
  const sky=plane(0,source?1460:820,0), desk=plane(source?610:rim-14,1460,2);
  const objects=source?plane(0,1460,1.6):plane(320,1040,1.6);
  const cup=source?plane(480,1460,2.35,0,670):plane(1040,1350,2.35,260,570);
  const frame=canvas(),ctx=frame.getContext('2d');
  const filters='filter' in ctx;
  const head=canvas(935,570);
  const view={x:470,y:125,zoom:1,aperture:0,speed:0,ev:0,shift:0};
  let pose={eyes:[]}, last=0, locked, climate, generation=0;
  function follow(reset=false) {
    if (locked) return;
    const now=performance.now();
    track(view,pose.eyes,now-last,reset);
    last=now;
  }
  function resetFocus() {
    view.target='center';
    follow(true);
  }
  function focus(manual=false) {
    if (manual) view.target='point';
    if (view.target==='point') {
      const box=crop(view);
      const x=box.x+width*view.fx/box.z,y=box.y+height*view.fy/box.z;
      view.plane=cup.hit(x,y) ?? objects.hit(x,y) ?? focusPlane(x,y,!!pose.img);
    } else follow();
    return view.plane;
  }
  function lock(exposure) { locked=exposure; }
  function lighting() {
    const {period,sky}=document.documentElement.dataset;
    const lit=room.classList.contains('lit');
    const style=document.documentElement.style;
    const key=[period,sky,lit,style.getPropertyValue('--light'),style.getPropertyValue('--gold')].join('/');
    const outside=[key,style.getPropertyValue('--zenith'),style.getPropertyValue('--horizon'),
      Math.round(25*Number(room.style.getPropertyValue('--snow'))),room.querySelector('.snowcap')?.naturalWidth].join('/');
    return {key,outside,style};
  }
  // Let the lift keep painting between full-resolution GPU transfers.
  async function prepare(active) {
    const {key,outside}=lighting();
    for (const [layer,stamp,render] of [[sky,outside,source.outside],[desk,key,source.table],
        [objects,key,source.props],[cup,key,source.cup]]) {
      await new Promise(requestAnimationFrame);
      if (!active()) return;
      await layer.prime(stamp,render);
    }
  }
  function paint(seconds,settle=false) {
    const {plane}=view;
    const {period,sky:weatherName}=document.documentElement.dataset;
    const night=period==='night',lit=room.classList.contains('lit');
    if (!locked) light.advance(performance.now());
    const exposure=locked || meter(view,night,lit,light.reading);
    view.f=exposure.f;
    const eyes=pose.eyes;
    const chosen=eyes.find(p=>p.id===view.target);
    const depth=chosen?.depth??((eyes[0]?.depth+eyes[1]?.depth)/2);
    const subjectPlane=Number.isFinite(depth)?1+Math.max(-.18,Math.min(.18,(depth-1.75)*.13)):1;
    const lens=pull(plane,exposure.f,performance.now(),settle || reduced.matches);
    view.depth=reduced.matches ? 0 : lens.depth;
    const {x,y,z}=crop(view);
    const blur=z=>Math.abs(z-lens.depth)*(z===2?7:11)*lens.aperture;
    if (seconds===undefined || !climate) {
      const {key,outside,style}=lighting();
      sky.rebuild(outside,blur(0),source?.outside ?? (c=>windowView(c,room,night)),lens.moving);
      desk.rebuild(key,blur(2),source?.table ?? (c=>table(c,room,lit)),lens.moving);
      objects.rebuild(key,blur(1.6),source?.props ?? (c=>props(c,room,lit)),lens.moving);
      cup.rebuild(key,blur(2.35),source?.cup ?? (c=>tile(c,room,'cup',.16,.79,291,282,1.48,.31,5.225)),lens.moving);
      climate={night,lit,steam:Number(style.getPropertyValue('--steam'))};
    }
    ctx.fillStyle=climate.night?'#203b61':'#a3bfce';
    ctx.fillRect(0,0,width,height);
    ctx.save();
    if (z!==1) ctx.imageSmoothingQuality='high';
    ctx.scale(z,z);
    sky.draw(ctx,x,y);
    if(weather)precipitation(ctx,weather,x,y,seconds ?? 1/exposure.denominator);
    desk.draw(ctx,x,y);
    if (pose.img) {
      ctx.save();
      // Keep eye AF at plane 1. Off-axis manual focus and foreground
      // focus use the live eye distance relative to the desk plane.
      const radius=blur(1+(subjectPlane-1)*Math.min(1,Math.abs(lens.depth-1)))*z;
      const px=(pose.left??752.6)-x,py=(pose.top??rim-811*.57)-y;
      const w=pose.width??934.8,h=pose.height??570;
      if (filters && (radius>.48 || climate.night)) ctx.filter=(radius>.48?'blur('+radius+'px) ':'')+
        'brightness('+(climate.night && !pose.lit3d ? climate.lit ? .94 : .8 : 1)+')';
      if (!filters && radius>1) {
        const w=Math.round(935/radius), h=Math.round(570/radius);
        const temp=head.getContext('2d');
        temp.clearRect(0,0,w,h);
        temp.drawImage(pose.img,0,0,w,h);
        ctx.drawImage(head,0,0,w,h,px,py,pose.width??934.8,pose.height??570);
      } else ctx.drawImage(pose.img,px,py,w,h);
      ctx.restore();
    }
    objects.draw(ctx,x,y);
    cup.draw(ctx,x,y);
    steam(ctx,x,y,climate.steam,performance.now(),blur(2.35));
    ctx.restore();
    return {frame,framed:framed(view,pose.eyes),exposure,sensor:exposure,meter:locked?null:light,moving:lens.moving,view:{...view},period,weather:weatherName,lit};
  }
  // Sample the last completed desk frame synchronously at release.
  // Never let a pending SVG decode replace a newer WebGL exposure.
  function freeze(){
    const current=source?.portrait() ?? subject?.shadowRoot?.companionPortrait?.();
    if(!current)return false;
    ++generation;
    pose=current;
    return true;
  }
  return {view,focus,resetFocus,paint,lock,freeze,prepare:source?prepare:null,async sample(preview=false){
    const id=++generation;
    const value=await samplePose(preview);
    if (id!==generation) return;
    pose=value;
    follow();
  }};
}
