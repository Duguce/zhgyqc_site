import {canvas} from './scene.js';
import {integration} from './exposure.mjs';

// Sampling may outlive the camera UI. Hold the metering and negative for
// exactly one exposure, even if the user leaves the finder mid-shot.
export function negative(studio,frame,state,grade) {
  const {frame:raw,view,exposure,weather,period,lit}=frame;
  const start=performance.now(), interval=integration(start,exposure.denominator);
  const slow=exposure.denominator<=30;
  const print=canvas(), ctx=print.getContext('2d',slow?{colorType:'float16'}:{});
  // Record an optically corrected negative once. For slow shutters, wait
  // until all subframes have been integrated before applying the shoulder.
  ctx.drawImage(slow ? studio.paint(0).frame : grade(raw,{sensor:exposure}),0,0);
  const time = Date.now();
  const id = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const photo = {id,time,view,exposure,weather,period,lit,film:state.film,grain:state.grain,samples:1,
    caption:'QY 35   ·   '+exposure.label+'   ·   '+(weather || 'Clear')+' '+period};

  function sample() {
    const {seconds,weight,done}=interval(performance.now());
    // Trapezoidal integration. Weight by elapsed time, not frame count.
    // The previous raw canvas is still intact until paint() is called.
    ctx.globalAlpha=weight/(2-weight);
    ctx.drawImage(raw,0,0);
    ctx.globalAlpha=weight/2;
    ctx.drawImage(studio.paint(seconds).frame,0,0);
    photo.samples++;
    return done;
  }

  function develop() {
    const image=grade(print,{sensor:exposure});
    if (image!==print) {
      ctx.globalCompositeOperation='copy';
      ctx.globalAlpha=1;
      ctx.drawImage(image,0,0);
    }
  }

  return {print,photo,slow,exposure,sample,develop};
}
