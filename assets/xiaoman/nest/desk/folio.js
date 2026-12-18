export { draw } from './paper.js';

// A second spread drawn on demand. All geometry is in paper coordinates,
// before the camera projection. Cache the ink and paper, never a video frame.
export function journal() {
  const sheet = document.createElement('canvas');
  sheet.width = 2000;
  sheet.height = 900;
  const c = sheet.getContext('2d');
  if (!c) return;
  c.scale(2.5,2.5);
  let seed = 117;
  const rand = () => (seed = seed*16807%2147483647)/2147483647;
  const ink = '#493326';
  function stroke(path,color=ink,width=1) {
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke(new Path2D(path));
  }
  function fill(path,color=ink) {
    c.fillStyle=color;
    c.fill(new Path2D(path));
  }
  const paper = c.createLinearGradient(0,0,800,0);
  for (const [at,color] of [[0,'#e4bd8f'],[.1,'#ffe9c7'],[.34,'#f7dfbe'],[.47,'#ead0ae'],
    [.5,'#b79270'],[.54,'#ead1af'],[.77,'#ffebcb'],[.96,'#f9dfb9'],[1,'#d1a782']]) paper.addColorStop(at,color);
  c.fillStyle=paper;
  c.fillRect(0,0,800,360);
  const grainTile = document.createElement('canvas');
  grainTile.width = grainTile.height = 192;
  const tile = grainTile.getContext('2d');
  const pixels=tile.createImageData(192,192);
  for (let i=0;i<pixels.data.length;i+=4) {
    pixels.data[i+3]=rand()*16;
  }
  tile.putImageData(pixels,0,0);
  c.fillStyle = c.createPattern(grainTile,'repeat');
  c.fillRect(0,0,800,360);

  // A continuous view across the gutter, from the western hills to the lake.
  c.fillStyle='#ba502aaf';
  c.beginPath();
  c.arc(269,89,26,0,Math.PI*2);
  c.fill();
  for (let k=0;k<4;k++) {
    const y = 115+k*37;
    const wash = c.createLinearGradient(0,y-45,0,y+56);
    wash.addColorStop(0,'#654a38b0');
    wash.addColorStop(1,'#96754e00');
    let ridge = '';
    for (let x=0;x<=804;x+=3) {
      const h = y+Math.sin(x*.025+k*2)*32+Math.cos(x*.053+k)*11+Math.sin(x*.15)*4+rand()*9;
      ridge+=(x?'L':'M')+x+' '+h;
    }
    fill(ridge+' L804 333H0Z',wash);
    stroke(ridge,'#7b583535',1.4);
  }
  for (let i=0;i<175;i++) {
    const x=rand()*756, y=245+rand()*77;
    stroke('M'+x+' '+y+'h'+(6+rand()*46),i%3?'#fff3cf8a':'#76583f52',rand()*1.6);
  }
  fill('M0 251Q49 230 104 237T235 254Q265 274 337 280Q250 282 169 272T0 311Z','#7752359e');
  function pine(x,y,h) {
    c.save();
    c.translate(x,y);
    c.scale(h/62,h/62);
    stroke('M0 0 Q-4 -26 2 -62',ink,2);
    for(let j=0;j<13;j++){
      const a = 1-j%2*2;
      const dy = -61+3.45*j;
      const b = a*(3+j*.92+rand()*4);
      stroke('M0 '+dy+'l'+b+' 5','#423224',1.6);
      for(let n=0;n<9;n++)stroke('M'+b+' '+(dy+4)+'l'+(rand()*13-6)+' '+(-rand()*6),'#443323ac',1.6);
    }
    c.restore();
  }
  for(let i=0;i<26;i++) pine(rand()*208,241+rand()*21,12+rand()*32);
  pine(52,264,114);
  pine(92,254,86);
  // Pagoda with five cantilevered roofs.
  c.save();
  c.translate(147,241);
  fill('M-38 3H38L24 -5H-29Z');
  for(let i=0;i<5;i++){
    c.save();
    c.translate(0,-i*21);
    c.scale(1-.091*i,1);
    fill('M-19 0V-19H19V0Z','#956848');
    for(let n=-16;n<=16;n+=8)stroke('M'+n+' 0v-16',ink,3);
    fill('M-35 -23Q-21 -16 0 -35Q20 -16 35 -23L25 -15Q2 -10 -25 -15Z');
    stroke('M-28 -17Q0 -12 28 -17','#efce94',1.5);
    c.restore();
  }
  stroke('M0 -117V-139',ink,2.6);
  c.restore();
  for (let i=0;i<6;i++) {
    c.save();
    c.translate(309+rand()*141,53+rand()*49);
    c.scale(.42+rand()*.6,.55+rand()*.55);
    fill('M-18 -4Q-4 -4 0 2Q9 -7 19 -5Q5 -3 0 6Q-5 -1 -18 -4Z');
    c.restore();
  }
  fill('M491 269Q515 274 548 265L537 275H504Z');
  fill('M518 264L517 223Q521 245 541 262Z','#a25c37');
  stroke('M517 269L516 219',ink,1.7);
  // Tapered bamboo leaves and a small vermilion studio seal.
  for (const [x,y,angle] of [[753,318,-.48],[714,315,-.15],[789,278,-.77]]) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    for (let j=0;j<6;j++){
      c.translate(0,-44);
      stroke('M0 41Q-2 17 0 0','#393723bb',5.6-j*.72);
      const side=(j%2?-1:1);
      c.save();
      c.scale(side,1);
      stroke('M0 0q22 -13 58 -49','#56452a',1.6);
      for(let n=0;n<7;n++) {
        c.save();
        c.translate(10+7*n,-6-6*n);
        c.rotate(.9-rand()*2.1);
        fill('M0 0Q13 -9 45 4Q21 3 0 0',rand()>.4?'#484733cc':'#52452f9c');
        c.restore();
      }
      c.restore();
    }
    c.restore();
  }
  stroke('M44 48h25v25H44Z M48 51v17h5V51m4 0v17h8V51h-5v13','#a13627bb',2.8);
  return sheet;
}
