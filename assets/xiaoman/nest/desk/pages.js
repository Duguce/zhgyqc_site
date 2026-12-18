import { duration, leafPoint, mesh, pageInterval } from './leaf.mjs';

// Reuse the visible surface atlas at both resolutions. The two sets of
// texture coordinates are the illustrated recto and verso at rest.
const texture = [false,true].map(left =>
  Array.from({length:5},(_,j)=>Array.from({length:17},(_,i)=>{
    // Stay inside the painted contour, including the curved upper edge.
    const [x,y] = leafPoint(.032+.943*i/16,.035+.93*j/4,left);
    return [.395 + .29*x/416, (.345 + .43*y/163 + .21)/1.3];
  }))
);

function triangle(ctx, art, a,b,c, p,q,r) {
  const bx = b.x-a.x, by = b.y-a.y, cx = c.x-a.x, cy = c.y-a.y;
  const u = q[0]-p[0], v = q[1]-p[1], w = r[0]-p[0], h = r[1]-p[1];
  const det = u*h-v*w;
  ctx.save();
  ctx.beginPath();
  // A small shared bleed covers antialiasing seams at interior edges.
  const x = (a.x+b.x+c.x)/3, y = (a.y+b.y+c.y)/3;
  for (const pt of [a,b,c]) ctx.lineTo(pt.x+.045*(pt.x-x),pt.y+.045*(pt.y-y));
  ctx.closePath();
  ctx.clip();
  ctx.translate(a.x,a.y);
  ctx.transform((bx*h-cx*v)/det,(by*h-cy*v)/det,(cx*u-bx*w)/det,(cy*u-by*w)/det,0,0);
  ctx.drawImage(art,-p[0],-p[1],1,1);
  ctx.restore();
}

// Near vertical, the outline can cross itself. Union the projected faces
// with consistent winding so a fold never punches a hole in the sheet.
function silhouette(rows) {
  const path = new Path2D();
  function face(a,b,c) {
    if ((b.x-a.x)*(c.y-a.y)<(c.x-a.x)*(b.y-a.y)) [b,c]=[c,b];
    path.moveTo(a.x,a.y);
    path.lineTo(b.x,b.y);
    path.lineTo(c.x,c.y);
    path.closePath();
  }
  for (let j=0;j<4;j++) for (let i=0;i<16;i++) {
    const a=rows[j][i], b=rows[j][i+1], c=rows[j+1][i], d=rows[j+1][i+1];
    face(a,b,c);
    face(d,c,b);
  }
  return path;
}

function draw(canvas,art,seconds,flutter,lit,cast) {
  const rows = mesh(seconds,flutter);
  const ratio = devicePixelRatio;
  const width = Math.ceil(canvas.clientWidth*ratio), height = Math.ceil(canvas.clientHeight*ratio);
  if (!width || !height || !art.naturalWidth) return;
  if (canvas.width!==width || canvas.height!==height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.resetTransform();
  ctx.clearRect(0,0,width,height);
  ctx.scale(width/416,height/326);
  ctx.translate(0,163);
  const top = rows[0], bottom = rows[4];
  const peak = Math.max(...bottom.map(p=>p.z));
  const weight = Math.min(1,seconds/.21,(duration-seconds)/.22);
  canvas.style.opacity = weight;
  const shadow = silhouette(rows.map(row=>row.map(({x,y,z})=>({
    x:x+z*(lit ? .42 : cast*.36), y:y+z*.69
  }))));
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,-30,416,192);
  ctx.clip();
  ctx.shadowBlur = (1+peak*.09)*width/416;
  ctx.shadowColor = '#21130bb3';
  ctx.fillStyle = 'rgba(52,29,13,'+(.3-peak*.0014)+')';
  ctx.fill(shadow);
  ctx.restore();

  ctx.save();
  const sheet = silhouette(rows);
  ctx.lineJoin = 'round';
  ctx.lineWidth = .9;
  ctx.strokeStyle = lit ? '#ffe6ac' : '#f4dbb5';
  ctx.stroke(sheet);
  ctx.fillStyle = '#e1bd91';
  ctx.fill(sheet);
  ctx.clip(sheet);
  const back = seconds>duration/2 && !flutter;
  // Draw far strips first. Each strip has its own normal, so both sides
  // can be visible together as the paper rolls through vertical.
  for (let k=0;k<16;k++) {
    const i = back ? k : 15-k;
    const reverse = bottom[i+1].x<bottom[i].x;
    const uv = texture[+reverse];
    for (let j=0;j<4;j++) {
      const a=rows[j][i], b=rows[j][i+1], c=rows[j+1][i], d=rows[j+1][i+1];
      triangle(ctx,art,a,b,c,uv[j][i],uv[j][i+1],uv[j+1][i]);
      triangle(ctx,art,d,c,b,uv[j+1][i+1],uv[j+1][i],uv[j][i+1]);
    }
    const slope = (bottom[i+1].z-bottom[i].z)/12;
    ctx.fillStyle = reverse && lit ? 'rgba(255,186,91,'+slope*.22+')' : 'rgba(85,42,15,'+slope*.2+')';
    ctx.beginPath();
    for (const p of [top[i],top[i+1],bottom[i+1],bottom[i]]) ctx.lineTo(p.x,p.y);
    ctx.fill();
  }
  ctx.restore();
}

export function pages(room,reduced) {
  const canvas = room.querySelector('.page-turn');
  const art = room.querySelector('.surface');
  const book = room.querySelector('.book');
  const pet = document.getElementById('resident');
  const root = document.documentElement;
  const demo = document.querySelector('meta[data-preview]') && new URLSearchParams(location.search).get('turn') === 'demo';
  const interval = () => demo ? 6 : pageInterval(+root.style.getPropertyValue('--breeze'),Math.random());
  let remaining = demo ? 2 : interval(), elapsed = 0, flutter = false;
  function reset() {
    canvas.hidden = true;
    elapsed = 0;
    remaining = interval();
  }
  reduced.addEventListener('change',reset);
  new MutationObserver(reset).observe(book,{attributes:true,attributeFilter:['href']});
  return (dt,mode) => {
    if (reduced.matches || mode==='reading' || mode==='hidden') return;
    if (canvas.hidden) {
      if (mode!=='room' && mode!=='desk' || book.hasAttribute('href') || pet.classList.contains('resting')) return;
      const {sky,period} = root.dataset;
      if (sky==='snow' && period==='night') return;
      const resting = Number(pet.style.getPropertyValue('--grip-rest'))>.5;
      remaining -= dt*(resting ? .18 : 1);
      if (remaining>0) return;
      flutter = sky==='rain' || sky==='snow' || (+root.style.getPropertyValue('--breeze')>.65 && Math.random()<.55);
      canvas.hidden = false;
    }
    elapsed += dt;
    if (elapsed>=duration) return reset();
    draw(canvas,art,elapsed,flutter,room.classList.contains('lit'),+root.style.getPropertyValue('--cast-x'));
  };
}
