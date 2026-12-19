const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const width=96,height=64;

// Read display-referred light upstream of film, the HUD and our own
// correction. Skin, saturated skies and clipped bulbs are poor WB references.
export function analyse(pixels,view,night,lit) {
  const face=['L','R','face'].includes(view.target);
  let sum=0,weight=0,neutral=0,red=0,blue=0,high=0;
  for(let i=0;i<width*height;i++) {
    const r=pixels[i*4]/255,g=pixels[i*4+1]/255,b=pixels[i*4+2]/255;
    const y=.213*r+.715*g+.072*b;
    const dx=(i%width+.5)/width-view.fx,dy=(Math.floor(i/width)+.5)/height-view.fy;
    const w=1+(face ? 6 : 3)*Math.max(0,1-16*dx*dx-9*dy*dy);
    sum+=w*clamp(y,.05,.93);
    weight+=w;
    high+=clamp((y-.86)/.12,0,1);
    if(y<.14 || y>.925) continue;
    const chroma=(Math.max(r,g,b)-Math.min(r,g,b))/y;
    const confidence=Math.max(0,1-chroma/.29)**2;
    neutral+=confidence;
    red+=confidence*(g-r)/y;
    blue+=confidence*(g-b)/y;
  }
  // Preserve the blue hour and the brass lamp's warmth. Limit the authority
  // of grey-world estimation when there are few neutral surfaces in frame.
  const coverage=Math.max(neutral,65);
  const warm=night ? (lit ? -.009 : .014) : lit ? -.011 : .003;
  const target=night ? (lit ? .39 : .335) : .555;
  const correction=.72*Math.log2(target/(sum/weight));
  const protection=Math.min(.21,high/(width*height)*1.7);
  return {
    bias:clamp(correction-protection,night?-.38:-.52,night ? .48 : .57),
    red:clamp(.28*red/coverage+warm,-.046,.05),
    blue:clamp(.28*blue/coverage-warm,-.05,.046)
  };
}

// Smooth log exposure and the two chromatic axes separately. Adapt to
// highlights faster than shadows. A half-press freezes all three values.
export function adapt(reading,target,elapsed) {
  const dt=clamp(elapsed,0,80);
  for(const key of ['bias','red','blue']) {
    const diff=target[key]-reading[key];
    const tau=key==='bias' ? (diff<0?165:310) : 480;
    if (Math.abs(diff)>(key==='bias' ? .009 : .0006))
      reading[key]+=diff*(1-Math.exp(-dt/tau));
  }
}

export function lightMeter() {
  const reading={bias:0,red:0,blue:0};
  let target,last=0;
  return {reading,receive(pixels,sample) {
    target=analyse(pixels,sample.view,sample.period==='night',sample.lit);
  },advance(now) {
    if (target) adapt(reading,target,now-last);
    last=now;
  }};
}

// Read the ungraded input texture asynchronously. A single small pack
// buffer is enough. Never wait for GPU work on a viewfinder frame.
export function sampler(gl,texture) {
  const src=gl.createFramebuffer(),dst=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,src);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,dst);
  const tile=gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER,tile);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width,height);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,tile);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const bytes=new Uint8Array(width*height*4);
  const pack=gl.createBuffer(),target=gl.PIXEL_PACK_BUFFER;
  gl.bindBuffer(target,pack);
  // READ hints cause Chromium to keep an extra shadow copy each time this
  // reusable buffer is fenced. We consume it once, only after the fence.
  gl.bufferData(target,bytes.length,gl.STREAM_DRAW);
  gl.bindBuffer(target,null);
  let fence,previous,next=0;
  return sample=>{
    if (fence) {
      const status=gl.clientWaitSync(fence,0,0);
      if (status===gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(fence);
      fence=null;
      if (status!==gl.WAIT_FAILED && previous.meter===sample.meter) {
        gl.bindBuffer(target,pack);
        gl.getBufferSubData(target,0,bytes);
        gl.bindBuffer(target,null);
        sample.meter.receive(bytes,previous);
      }
    }
    const now=performance.now();
    if (now<next) return;
    next=now+135;
    previous={meter:sample.meter,view:sample.view,period:sample.period,lit:sample.lit};
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,src);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,dst);
    gl.blitFramebuffer(0,0,1500,1000,0,height,width,0,gl.COLOR_BUFFER_BIT,gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,dst);
    gl.bindBuffer(target,pack);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,0);
    gl.bindBuffer(target,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  };
}
