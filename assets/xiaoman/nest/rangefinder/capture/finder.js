import {canvas} from './scene.js';

export function finder(update) {
  const screen = canvas(1120,640);
  const ctx = screen.getContext('2d',{alpha:false});
  ctx.imageSmoothingQuality='high';
  function text(value,x,y,size,color='#fffbed',align='left') {
    ctx.font = '600 '+size+'px system-ui';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value,x,y);
  }
  return (sample,{review,down,focus,info,hint,writing,dim,seeking})=>{
    const {frame,view,exposure} = sample;
    ctx.fillStyle = '#081019';
    ctx.fillRect(0,0,1120,640);
    ctx.drawImage(frame,80,0,960,640);
    ctx.save();
    ctx.shadowColor = '#000b';
    ctx.shadowBlur = 5;
    if (!review) {
      if (info===2) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff8c';
        for (const i of [1,2]) {
          ctx.beginPath();
          ctx.moveTo(80+i*320,0); ctx.lineTo(80+i*320,640);
          ctx.moveTo(80,i*640/3); ctx.lineTo(1040,i*640/3);
          ctx.stroke();
        }
      }
      const x = 80+960*view.fx,y = 640*view.fy;
      const eye=view.target==='L'||view.target==='R';
      const r=(eye?31:42)+(focus==='locked'?0:focus==='seek'?26*Math.max(0,1-(performance.now()-seeking)/90):8);
      ctx.beginPath();
      for(const a of [-1,1]) for(const b of [-1,1]){
        ctx.moveTo(x+a*(r-23),y+b*r);
        ctx.lineTo(x+a*r,y+b*r);
        ctx.lineTo(x+a*r,y+b*(r-23));
      }
      ctx.strokeStyle='#07142488';
      ctx.lineWidth=10;
      ctx.stroke();
      ctx.strokeStyle=focus==='locked'?'#71ffb5':'#fffef0';
      ctx.lineWidth=5;
      ctx.stroke();
      if (info || down) {
        const ev = exposure.ev;
        text(down?'AF-L   AE-L':eye?'AF-C   EYE':view.target==='face'?'AF-C   FACE':view.target==='point'?'AF-S':'AF-C',107,62,42,focus==='locked'?'#71ffb5':'#fffbed');
        text((ev>0?'+':'')+ev.toFixed(1)+' EV',1012,62,42,exposure.limited?'#ffc477':'#fffbed','right');
        ctx.fillStyle='#030d1cb8';
        ctx.fillRect(80,562,960,78);
        text(exposure.label,560,618,48,'#fffbed','center');
      }
    }
    if (hint) {
      ctx.fillStyle='#071524db';
      ctx.fillRect(130,441,860,84);
      text(hint,560,498,43,'#ffe1ac','center');
    }
    if (dim && review) {
      ctx.fillStyle = '#08101975';
      ctx.fillRect(80,0,960,640);
    }
    if (writing) {
      ctx.fillStyle='#ff905a';
      ctx.beginPath();
      ctx.arc(1080,46,14,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
    update(screen);
  };
}
