import {grade,stocks} from './film.js';

function surface(w,h) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}

// Read a tiny copy at most five times per second, never the main sensor.
function meter() {
  const ctx=surface(96,64).getContext('2d',{willReadFrequently:true});
  const bins=new Uint16Array(48);
  let next=0;
  return (c,frame)=>{
    const now=performance.now();
    if (now>=next) {
      next=now+190;
      ctx.drawImage(frame,0,0,96,64);
      const pixels=ctx.getImageData(0,0,96,64).data;
      bins.fill(0);
      for(let i=0;i<pixels.length;i+=4)
        bins[Math.floor((pixels[i]*.213+pixels[i+1]*.715+pixels[i+2]*.072)*48/256)]++;
    }
    const peak=Math.sqrt(Math.max(...bins));
    c.save();
    c.translate(747,421);
    c.fillStyle='#06111b9c';
    c.fillRect(-9,-91,258,100);
    for(let i=0;i<48;i++) {
      c.fillStyle=(i===0 || i===47) && bins[i]>60?'#ffba73':'#fff8ebc9';
      c.fillRect(i*5,0,4,-80*Math.sqrt(bins[i])/peak);
    }
    c.restore();
  };
}

export function finder(update,eye,panel) {
  const screen=surface(1120,640), histogram=meter();
  const lcd=screen.getContext('2d',{alpha:false});
  const evf=eye.screen.getContext('2d',{alpha:false});
  lcd.imageSmoothingQuality='high';
  // Keep white readouts legible against bright skies. Never tint the negative.
  const shade=evf.createLinearGradient(0,0,0,99);
  shade.addColorStop(0,'#07121fc4');
  shade.addColorStop(1,'#07121f00');
  function paint(ctx,large,image,sample,state) {
    const {review,down,focus,info,hint,writing,dim,seeking,choosing,film,grain}=state;
    const {view,exposure}=sample;
    const size=large?23:40;
    const text=(str,x,y,px=size,color='#fffbed',align='left')=>{
      ctx.font='600 '+px+'px system-ui';
      ctx.fillStyle=color;
      ctx.textAlign=align;
      ctx.fillText(str,x,y);
    };
    ctx.save();
    if (large) { ctx.scale(1.5625,1.5625); ctx.translate(-80,0); }
    else { ctx.fillStyle='#081019'; ctx.fillRect(0,0,1120,640); }
    ctx.drawImage(image,80,0,960,640);
    ctx.shadowColor='#000b';
    ctx.shadowBlur=large?3:5;
    if (!review && (info || down || focus)) {
      if (info===2) {
        ctx.lineWidth=large?.85:2;
        ctx.strokeStyle='#ffffff80';
        ctx.beginPath();
        for (const i of [1,2]) {
          ctx.moveTo(80+i*320,0); ctx.lineTo(80+i*320,640);
          ctx.moveTo(80,i*640/3); ctx.lineTo(1040,i*640/3);
        }
        ctx.stroke();
      }
      const x=80+960*view.fx,y=640*view.fy;
      const tracked=view.target==='L'||view.target==='R';
      const r=(tracked?31:42)+(focus==='locked'?0:focus==='seek'?26*Math.max(0,1-(performance.now()-seeking)/90):8);
      ctx.save();
      ctx.translate(x,y);
      if (large) ctx.scale(.67,.67);
      ctx.beginPath();
      for(const a of [-1,1]) for(const b of [-1,1]){
        ctx.moveTo(a*(r-23),b*r);
        ctx.lineTo(a*r,b*r);
        ctx.lineTo(a*r,b*(r-23));
      }
      ctx.strokeStyle='#07142488';
      ctx.lineWidth=large?6:10;
      ctx.stroke();
      ctx.strokeStyle=focus==='locked'?'#71ffb5':'#fffef0';
      ctx.lineWidth=large?3:5;
      ctx.stroke();
      ctx.restore();
      if (info || down) {
        ctx.save();
        ctx.shadowBlur=0;
        ctx.fillStyle=shade;
        ctx.fillRect(80,0,960,99);
        ctx.restore();
        const ev=exposure.ev;
        const top=large?39:57;
        const af=down?'AF-L   AE-L':tracked?'AF-C   EYE':view.target==='face'?'AF-C   FACE':view.target==='point'?'AF-S':'AF-C';
        text(af,105,top,size,focus==='locked'?'#71ffb5':'#fffbed');
        if (!choosing && (large || film)) text(stocks[film]+(grain?'  •':''),560,top,size,'#fffbed','center');
        text((ev>0?'+':'')+ev.toFixed(1)+' EV',1012,top,size,exposure.limited?'#ffc477':'#fffbed','right');
        ctx.fillStyle='#030d1ca6';
        ctx.fillRect(80,large?586:562,960,large?54:78);
        text(exposure.label,560,large?621:618,large?25:46,'#fffbed','center');
        if (large) {
          text(view.zoom.toFixed(2)+'×',106,620,21);
          text('QY 35',1013,620,20,'#fffbed','right');
        }
        if (info===3 && !choosing) histogram(ctx,image);
      }
    }
    if (choosing) {
      ctx.fillStyle='#071524dc';
      ctx.fillRect(80,426,960,126);
      const n=stocks.length;
      text(stocks[(film+n-1)%n],234,499,30,'#c5ccd2','center');
      text(stocks[(film+1)%n],888,499,30,'#c5ccd2','center');
      text(stocks[film],560,487,47,'#ffe0a3','center');
      text(grain?'GRAIN ON':'GRAIN OFF',560,530,24,'#f0ebdb','center');
    } else if (hint) {
      ctx.fillStyle='#071524db';
      ctx.fillRect(130,441,860,84);
      text(hint,560,498,43,'#ffe1ac','center');
    }
    if (dim && review) {
      ctx.fillStyle='#08101975';
      ctx.fillRect(80,0,960,640);
    }
    if (writing) {
      ctx.fillStyle='#ff905a';
      ctx.beginPath();
      ctx.arc(large?1000:1080,46,large?7:14,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  return (sample,state)=>{
    const image=grade(sample.frame,{...sample,film:state.film,grain:state.grain});
    if (eye.visible) paint(evf,true,image,sample,state);
    if (panel.dataset.finder!=='open') {
      paint(lcd,false,image,sample,state);
      update(screen);
    }
  };
}
