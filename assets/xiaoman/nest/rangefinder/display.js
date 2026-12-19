// LCD coordinates are the same on the painted screen and the raycast plane.
const width = 1120, height = 640;
const pad = 24, top = 92, gap = 16;
const w = (width-2*pad+gap)/3, h = (height-top-pad+gap)/2;
const white = '#fff7e8', gold = '#f6c57d';

export function cell(u,v) {
  const x = u*width-pad, y = v*height-top;
  if (x<0 || y<0 || x%w>=w-gap || y%h>=h-gap) return -1;
  return 3*Math.floor(y/h)+Math.floor(x/w);
}

export function display() {
  const screen = document.createElement('canvas');
  screen.width = width;
  screen.height = height;
  const ctx = screen.getContext('2d',{alpha:false});
  ctx.imageSmoothingQuality = 'high';
  ctx.textBaseline = 'middle';
  function rect(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  function text(s,x,y,size,color=white,limit=width-2*x) {
    ctx.font = '600 '+size+'px sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(s,x,y,limit);
  }
  function draw(image,x,y,w,h,crop) {
    const iw=image?.naturalWidth ?? image?.width, ih=image?.naturalHeight ?? image?.height;
    if (!iw || !ih) return;
    const scale = (crop ? Math.max : Math.min)(w/iw,h/ih);
    const a = scale*iw, b = scale*ih;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x,y,w,h);
    ctx.clip();
    ctx.drawImage(image,x+(w-a)/2,y+(h-b)/2,a,b);
    ctx.restore();
  }
  function paint({mode,image,count,alpha,images,slot,meta,title,failed}) {
    rect(0,0,width,height,'#09121b');
    if (mode === 'single') {
      draw(image,0,0,width,height,false);
      ctx.globalAlpha = alpha;
      rect(22,22,235,80,'#07111cd9');
      text(count,44,65,50,white,194);
      ctx.globalAlpha = 1;
    } else if (mode === 'album') {
      text(meta?.local ? 'NEST' : 'SITE',pad,48,49,gold);
      text(count,888,48,48,white,208);
      images.forEach((thumb,i)=>{
        const x = pad+i%3*w, y = top+Math.floor(i/3)*h;
        rect(x,y,w-gap,h-gap,'#1e303d');
        draw(thumb,x,y,w-gap,h-gap,true);
        if (i===slot) {
          ctx.strokeStyle = gold;
          ctx.lineWidth = 10;
          ctx.strokeRect(x,y,w-gap,h-gap);
        }
      });
    } else {
      const date = meta.taken || meta.date;
      text((meta.taken ? 'TAKEN   ' : 'POSTED   ')+date,44,70,49,gold);
      text(count,864,70,48,white,212);
      const words = title.split(/\s+/);
      for (let i=0; i<3 && words.length; i++) {
        let line = words.shift();
        ctx.font = '600 57px sans-serif';
        while (words.length && (i===2 || ctx.measureText(line+' '+words[0]).width<1020)) line+=' '+words.shift();
        text(line,44,180+i*70,57);
      }
      text([meta.place,meta.camera,meta.iso && 'ISO '+meta.iso].filter(Boolean).join('   ·   '),44,429,47,'#bfccdc');
      rect(44,490,1032,3,'#495764');
      text(meta.local ? 'Project photo' : meta.moment ? 'Open Moment' : 'Open photo wall',44,564,54,'#92e4ea');
    }
    if (failed) {
      rect(0,248,width,144,'#111a26ee');
      text('Photo unavailable',56,320,56);
    }
    return screen;
  }
  return {paint};
}
