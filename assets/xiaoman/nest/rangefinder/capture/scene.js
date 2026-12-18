import {clamp,focusPlane,meter} from './optics.mjs';

const pad = 42;
const width = 1500, height = 1000, span = 2600, rim = 760, depth = 730;
export function canvas(w=width,h=height) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Render the live vector pose, including its own gradients and the two
// separate grips. Only the body is occluded by the wooden rail.
async function portrait(host) {
  if (!host?.classList.contains('at-desk')) return;
  const root = host.shadowRoot;
  const xml = new XMLSerializer();
  const part = (selector,attrs)=>{
    const node = root.querySelector(selector).cloneNode(true);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return xml.serializeToString(node);
  };
  const offset = Number(host.style.getPropertyValue('--peek')) || 0;
  const body = part('#xiaoman',{x:-320,y:-92+offset*1000,width:1640,height:1148});
  const paws = part('.paws',{x:0,y:0,width:1000,height:1000});
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1640" height="1000" viewBox="-320 0 1640 1000">'+
    '<defs><clipPath id="rail"><rect x="-320" width="1640" height="651"/></clipPath></defs>'+
    '<style>.paws ellipse{fill:url(#contact)}</style><g clip-path="url(#rail)">'+body+'</g>'+paws+'</svg>';
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  await img.decode();
  return img;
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
    ctx.fillRect(0,0,span,rim+8);
  }
}
function precipitation(ctx,weather,x,y,denominator) {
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
    const dx = drift*span*p.z/denominator, dy = fall*rim*p.z/denominator;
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
function props(ctx,room,lit) {
  const get = s=>room.querySelector(s);
  ctx.save();
  ctx.filter = getComputedStyle(get('.furniture > .surface')).filter;
  plate(ctx,get('.furniture > .surface'),0,rim-.21*depth,span,1.3*depth);
  ctx.filter = getComputedStyle(get('.spread')).filter;
  plate(ctx,get('.spread'),.395*span,rim-.085*depth,.29*span,.86*depth);
  ctx.restore();
  if (lit) glow(ctx,702,996,605,'#ffba6059');
  // Soft occlusion sits under the feet, not under the lamp's long arm.
  for (const [x,y,r] of [[814,978,162],[543,975,120],[421,1311,164],[2160,982,130]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(1,.21);
    glow(ctx,0,0,r,'#100a09c2');
    ctx.restore();
  }
  function prop(name,x,y,w) {
    const img = get('.'+name+(lit?' img+img':' img'));
    ctx.save();
    ctx.filter = getComputedStyle(img.parentNode).filter;
    plate(ctx,img,x*span-w/2,rim+y-w*img.naturalHeight/img.naturalWidth,w);
    ctx.restore();
  }
  prop('mini',.313,.31*depth,.111*span);
  prop('brass',.2325,.27*depth+26,.2352*span);
  function tile(name,x,y,w,h,left,top,scale) {
    const img = get('.'+name+' img');
    ctx.save();
    ctx.translate(x*span-w/2,rim+y*depth-h);
    ctx.beginPath();
    ctx.rect(0,0,w,h);
    ctx.clip();
    ctx.filter = getComputedStyle(img.parentNode).filter;
    plate(ctx,img,-left*w,-top*h,w*scale);
    ctx.restore();
  }
  tile('cup',.16,.79,291,282,1.48,.31,5.225);
  tile('maple',.83,.32,442,427,1.85,0,3.8884);
}

// Each plane gets its own circle of confusion. Rebuild static planes only
// on a change of view, light or lens. Never take pixels from the WebGL UI.
export function scene(room) {
  const host = room.querySelector('#resident');
  const weather = room.querySelector('.vista canvas');
  const sky = canvas(), desk = canvas(), layer = canvas(width+2*pad,height+2*pad), frame = canvas();
  const ctx = frame.getContext('2d');
  const filters = 'filter' in ctx;
  const glass = layer.getContext('2d');
  let previous,pose;
  const view = {x:470,y:125,aperture:0,speed:0,ev:0,shift:0};
  function resetFocus() {
    view.fx = clamp((1220-view.x)/width-.04,.06,.94);
    view.fy = clamp(((pose?650:500)-view.y)/height,.1,.88);
    focus();
  }
  function focus() {
    view.plane = focusPlane(view.x+width*view.fx,view.y+height*view.fy,!!pose);
    return view.plane;
  }
  function paint() {
    const {x,y,plane} = view;
    const {period,sky:weatherName} = document.documentElement.dataset;
    const night = period==='night',lit = room.classList.contains('lit');
    const exposure = meter(view,night,lit);
    const blur = z=>Math.abs(z-plane)*(z===2?7:12)/exposure.f;
    function blend(dest,img,z) {
      const c = dest.getContext('2d');
      c.clearRect(0,0,width,height);
      const radius = blur(z);
      c.save();
      if (filters) {
        c.filter = 'blur('+radius+'px)';
        c.drawImage(img,-pad,-pad);
      } else {
        const scale = Math.max(1,radius*1.6);
        const small = canvas(Math.round(width/scale),Math.round(height/scale));
        small.getContext('2d').drawImage(img,0,0,small.width,small.height);
        c.drawImage(small,-pad,-pad,img.width,img.height);
      }
      c.restore();
    }
    const key = [period,weatherName,lit,x,y,plane,exposure.f,
      room.style.getPropertyValue('--zenith'),room.style.getPropertyValue('--horizon'),
      room.style.getPropertyValue('--snow'),room.querySelector('.snowcap')?.naturalWidth].join('/');
    if (previous!==key) {
      glass.save();
      glass.translate(pad-x,pad-y);
      windowView(glass,room,night);
      glass.restore();
      blend(sky,layer,0);
      glass.clearRect(0,0,layer.width,layer.height);
      glass.save();
      glass.translate(pad-x,pad-y);
      props(glass,room,lit);
      glass.restore();
      blend(desk,layer,2);
      previous = key;
    }
    ctx.fillStyle = night?'#203b61':'#a3bfce';
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(sky,0,0);
    precipitation(ctx,weather,x,y,exposure.denominator);
    ctx.drawImage(desk,0,0);
    if (pose) {
      ctx.save();
      ctx.filter = 'blur('+blur(1)+'px) brightness('+(night ? lit ? .94 : .8 : 1)+')';
      const size = 570;
      const px = 1220-x-.82*size, py = rim-y-.65*size;
      if (!filters && blur(1)>1) {
        const small = canvas(Math.round(1.64*size/blur(1)),Math.round(size/blur(1)));
        small.getContext('2d').drawImage(pose,0,0,small.width,small.height);
        ctx.drawImage(small,px,py,1.64*size,size);
      } else ctx.drawImage(pose,px,py,1.64*size,size);
      ctx.restore();
    }
    ctx.save();
    const gain = clamp(exposure.gain,.06,5);
    if (gain<1) {
      ctx.fillStyle = 'rgba(0,0,0,'+(1-Math.sqrt(gain))+')';
      ctx.fillRect(0,0,width,height);
    } else if (gain>1.005) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1,Math.sqrt(gain)-1);
      ctx.drawImage(frame,0,0);
    }
    ctx.restore();
    return {frame,exposure,view:{...view},period,weather:weatherName,lit};
  }
  return {view,focus,resetFocus,paint,async sample(){ pose=await portrait(host); }};
}
