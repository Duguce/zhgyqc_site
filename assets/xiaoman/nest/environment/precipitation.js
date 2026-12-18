// Draw in pane coordinates, behind the woodwork. The resident supplies the
// clock, so a hidden or motion-reduced room never has a second frame loop.
export function precipitation(canvas) {
  let ctx, weather, darkness, width, height, flakes = [], drops = [], time = 0;
  const pane = canvas.parentElement;
  // The viewfinder reads this field synchronously, without a second
  // random seed or advancing the weather clock.
  canvas.particles = ()=>({flakes,drops,weather,time,drying,fading});
  const observer = new ResizeObserver(resize);

  function resize() {
    if (!ctx || canvas.hidden) return;
    width = pane.clientWidth;
    height = pane.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio,2);
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    draw(0);
  }

  function field(count) {
    return Array.from({length:count}, () => ({
      x:Math.random(), y:Math.random(), z:.26+.74*Math.random(), phase:Math.random()*6.28
    }));
  }
  let drying = 0, fading = 0;
  function clear() {
    observer.disconnect();
    canvas.hidden = true;
    if (ctx) canvas.width = 0;
    flakes = drops = [];
    fading = drying = 0;
  }
  function update(data,night,still) {
    const rain = data.sky === 'rain';
    darkness = night;
    if (!rain && data.sky !== 'snow') {
      if (still || canvas.hidden) clear();
      else if (!drying) drying = 1;
      return;
    }
    ctx ??= canvas.getContext('2d');
    if (!ctx) return;
    const changed = canvas.hidden || weather?.sky !== data.sky;
    const density = weather?.intensity !== data.intensity;
    weather = data;
    drying = 0;
    if (changed || density) {
      if (changed) fading = !pane.closest('.ready') || still ? 0 : 1;
      function adjust(previous,count) {
        if (changed) return field(count);
        return previous.slice(0,count).concat(field(Math.max(0,count-previous.length)));
      }
      flakes = adjust(flakes,Math.round(46+data.intensity*170));
      drops = rain ? adjust(drops,Math.round(10+data.intensity*36)) : [];
      canvas.hidden = false;
      observer.observe(pane);
      resize();
    } else {
      if (still) fading = 0;
      draw(0);
    }
  }

  function draw(dt) {
    if (canvas.hidden || !width || !height) return;
    time += dt;
    const {sky,temperature,intensity,wind} = weather;
    const rain = sky === 'rain';
    if (drying) {
      drying += dt;
      if (drying >= (rain ? 14 : 2.5)) return clear();
    }
    fading = Math.max(0,fading-dt*.64);
    const strength = drying ? Math.max(0,1-(drying-1)/1.5) : 1-fading;
    const scale = Math.min(2,Math.max(.7,width/630));
    ctx.clearRect(0,0,width,height);
    ctx.lineCap = 'round';
    ctx.strokeStyle = temperature > 19 ? '#fffbe1' : '#d7efff';
    ctx.fillStyle = temperature < -3 ? '#dcf3ff' : '#fffdf6';
    for (const p of flakes) {
      if (!strength) break;
      const z = p.z;
      const sway = rain ? 0 : .04*Math.cos(time*1.65+p.phase);
      p.x = (1+p.x+dt*z*(wind*(rain ? .7 : .17)+sway))%1;
      p.y = (p.y+dt*z*(rain ? 1.8+intensity : .13+.03*intensity))%1;
      const x = p.x*width, y = p.y*height;
      ctx.beginPath();
      if (rain) {
        const length = z*scale*(10+12*intensity);
        ctx.globalAlpha = strength*(.12+.43*z)*(1-.42*darkness);
        ctx.lineWidth = (.45+.72*z)*scale;
        ctx.moveTo(x,y);
        ctx.lineTo(x-length*wind*.48,y-length);
        ctx.stroke();
      } else {
        ctx.globalAlpha = strength*(.16+.79*z);
        ctx.arc(x,y,scale*(.29+z*z*(temperature > -2 ? 1.75 : 1.16)),0,Math.PI*2);
        ctx.fill();
      }
    }
    // Slow beads on the glass. Most cling to the pane, others join a run.
    const wet = drying ? (14-drying)/13 : 1-fading;
    const glint = ctx.strokeStyle;
    for (const p of drops) {
      if (p.y>1.05 && drying) continue;
      const roll = Math.max(0,Math.sin(time*.74+p.phase))**6;
      p.y += dt*(.002+.16*roll+.055*Math.max(0,p.z-1))*p.z;
      if (p.y > 1.05) {
        if (drying) continue;
        p.y = p.trace = 0;
        p.x = Math.random();
        p.z = .26+.64*Math.random();
      }
      const r = (.65+1.65*p.z)*scale, x = width*p.x, y = height*p.y;
      // A moving bead picks up smaller ones. Conserve area up to a cap,
      // then drain faster. The pane has at most 46 beads.
      if (dt && roll>.18) for (const q of drops) {
        if (q===p || q.z>p.z || q.y>1.05 || Math.abs(q.x-p.x)*width>r*2) continue;
        if (Math.abs(q.y-p.y)*height<r*2) {
          p.z = Math.min(2,Math.hypot(p.z,q.z));
          q.y = 2;
        }
      }
      // A wet trace lingers after the bead accelerates past the glass.
      // Keep its length in pane units so resizing doesn't reset the rain.
      const trace = p.trace = Math.max(roll, (p.trace || 0)*Math.exp(-dt*1.35));
      if (trace > .05) {
        const length = r*(2+23*trace), bow = 1.7*r*Math.sin(p.phase);
        ctx.lineWidth = .6*r;
        ctx.globalAlpha = wet*.19*trace;
        ctx.beginPath();
        ctx.moveTo(x+bow,y-length);
        ctx.bezierCurveTo(x-bow,y-length*.65,x+bow*.45,y-length*.34,x,y);
        ctx.stroke();
      }
      // A darker lower meniscus keeps small drops readable over pale skies.
      ctx.globalAlpha = wet*.31;
      ctx.strokeStyle = '#233e63';
      ctx.lineWidth = Math.max(.45,r*.32);
      ctx.beginPath();
      ctx.arc(x,y,r,.12,2.95);
      ctx.stroke();
      ctx.strokeStyle = glint;
      ctx.globalAlpha = wet*.27;
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = wet*.83;
      ctx.beginPath();
      ctx.arc(x-r*.26,y-r*.24,r*.38,0,Math.PI*2);
      ctx.fill();
    }
  }
  return {update,draw};
}
