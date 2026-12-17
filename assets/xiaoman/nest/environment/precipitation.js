// Draw in pane coordinates, behind the woodwork. The resident supplies the
// clock, so a hidden or motion-reduced room never has a second frame loop.
export function precipitation(canvas) {
  let ctx, weather, darkness, width, height, flakes = [], drops = [], time = 0;
  const pane = canvas.parentElement;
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
  function update(data,night) {
    const rain = data.sky === 'rain';
    if (!rain && data.sky !== 'snow') {
      observer.disconnect();
      canvas.hidden = true;
      if (ctx) canvas.width = 0;
      flakes = drops = [];
      return;
    }
    ctx ??= canvas.getContext('2d');
    if (!ctx) return;
    const changed = canvas.hidden || weather?.sky !== data.sky || weather.intensity !== data.intensity;
    weather = data;
    darkness = night;
    if (changed) {
      flakes = field(Math.round(46+data.intensity*170));
      drops = rain ? field(Math.round(10+data.intensity*36)) : [];
      canvas.hidden = false;
      observer.observe(pane);
      resize();
    } else draw(0);
  }

  function draw(dt) {
    if (canvas.hidden || !width || !height) return;
    time += dt;
    const {sky,temperature,intensity,wind} = weather;
    const rain = sky === 'rain';
    const scale = Math.min(2,Math.max(.7,width/630));
    ctx.clearRect(0,0,width,height);
    ctx.lineCap = 'round';
    ctx.strokeStyle = temperature > 19 ? '#fffbe1' : '#d7efff';
    ctx.fillStyle = temperature < -3 ? '#dcf3ff' : '#fffdf6';
    for (const p of flakes) {
      const z = p.z;
      const sway = rain ? 0 : .04*Math.cos(time*1.65+p.phase);
      p.x = (1+p.x+dt*z*(wind*(rain ? .7 : .17)+sway))%1;
      p.y = (p.y+dt*z*(rain ? 1.8+intensity : .13+.03*intensity))%1;
      const x = p.x*width, y = p.y*height;
      ctx.beginPath();
      if (rain) {
        const length = z*scale*(10+12*intensity);
        ctx.globalAlpha = (.12+.43*z)*(1-.42*darkness);
        ctx.lineWidth = (.45+.72*z)*scale;
        ctx.moveTo(x,y);
        ctx.lineTo(x-length*wind*.48,y-length);
        ctx.stroke();
      } else {
        ctx.globalAlpha = .16+.79*z;
        ctx.arc(x,y,scale*(.45+z*z*(temperature > -2 ? 2.6 : 1.85)),0,Math.PI*2);
        ctx.fill();
      }
    }
    // Slow beads on the glass. Most cling to the pane, others join a run.
    for (const p of drops) {
      const roll = Math.max(0,Math.sin(time*.74+p.phase))**6;
      p.y += dt*(.002+.16*roll)*p.z;
      if (p.y > 1.05) { p.y = p.trace = 0; p.x = Math.random(); }
      const r = (.65+1.65*p.z)*scale, x = width*p.x, y = height*p.y;
      // A wet trace lingers after the bead accelerates past the glass.
      // Keep its length in pane units so resizing doesn't reset the rain.
      const trace = p.trace = Math.max(roll, (p.trace || 0)*Math.exp(-dt*1.35));
      if (trace > .05) {
        const length = r*(2+23*trace), bow = 1.7*r*Math.sin(p.phase);
        ctx.lineWidth = .6*r;
        ctx.globalAlpha = .19*trace;
        ctx.beginPath();
        ctx.moveTo(x+bow,y-length);
        ctx.bezierCurveTo(x-bow,y-length*.65,x+bow*.45,y-length*.34,x,y);
        ctx.stroke();
      }
      ctx.globalAlpha = .33;
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = .83;
      ctx.beginPath();
      ctx.arc(x-r*.26,y-r*.24,r*.38,0,Math.PI*2);
      ctx.fill();
    }
  }
  return {update,draw};
}
