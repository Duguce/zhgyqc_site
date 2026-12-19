// The enamel lettering is a local, transparent decal. No web font or image
// fetch is required, including when the renderer starts completely offline.
export function lettering() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const pen = c.getContext('2d');
  pen.translate(512,512);
  pen.fillStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = '500 35px sans-serif';
  for (const [label,angle] of [['N E S T    •    3 5 m m    1 : 2',0],['Q Y     —     0 1',Math.PI]]) {
    for (let i=0;i<label.length;i++) {
      pen.save();
      pen.rotate(angle + (i-(label.length-1)/2)*.058);
      pen.fillText(label[i],0,-454);
      pen.restore();
    }
  }
  for (const x of [-454,454]) {
    pen.beginPath();
    pen.arc(x,0,9,0,7);
    pen.fill();
  }
  // Five enamel marks share the unused centre of the lens decal.
  pen.lineWidth = 7;
  pen.lineJoin = pen.lineCap = 'round';
  pen.strokeStyle = '#fff';
  for (const x of [-270,-236]) for (const y of [-30,4]) pen.fillRect(x,y,26,26);
  pen.stroke(new Path2D('M-151 -3V-24H-89V19H-117'));
  for (const r of [5,16,27]) {
    pen.beginPath();
    pen.arc(-151,22,r,-Math.PI/2,0);
    pen.stroke();
  }
  pen.stroke(new Path2D('M-30 -8H8A16 16 0 0 1 8 24H-10 M-12 -26L-30 -8L-12 10'));
  pen.beginPath();
  pen.arc(120,0,32,0,7);
  pen.stroke();
  pen.font = 'bold 55px sans-serif';
  pen.fillText('i',120,3);
  pen.font = 'bold 56px sans-serif';
  pen.fillText('OK',240,3);
  // Two 256 px annuli above the five buttons, aperture strip below.
  for (const side of [-1,1]) {
    const labels=side<0 ? ['0','','','+1','','','+2','−2','','','−1','',''] :
      ['A','1″','2','4','8','15','30','60','125','250','500','1k','2k'];
    pen.font='bold 21px sans-serif';
    labels.forEach((value,i)=>{
      pen.save();
      pen.translate(side*146,-204);
      pen.rotate(Math.PI+i*2*Math.PI/13);
      pen.fillRect(-2,-121,4,value?9:18);
      pen.translate(0,-91);
      pen.rotate(Math.PI);
      pen.fillText(value,0,0);
      pen.restore();
    });
  }
  pen.font='bold 31px sans-serif';
  ['A','2','2.8','4','5.6','8','11','16'].forEach((value,i)=>{
    pen.fillText(value,(3.5-i)*70,180);
    pen.fillRect((i-3.5)*70-2,201,4,11);
  });
  return c;
}

export const finishes = ['gunmetal','enamel','leather','brass','edge','engraving','rubber',
  'knurl','dial','glass','finder','display','marks','steel'];

export const vertexShader = `
varying vec3 local, face, eye, lensAxis;
void main(){
  local = position;
  face = normal;
  eye = normalMatrix * normal;
  lensAxis = normalMatrix * vec3(0.,0.,1.);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`;

// Analytic studio lights keep the wood, sky and lamp reflections in room
// space. The barrel and the coating use object coordinates in millimetres.
export const fragmentShader = `
varying vec3 local, face, eye, lensAxis;
uniform int finish;
uniform vec4 sky;
uniform vec3 light;
uniform bool clay;
uniform sampler2D label;
uniform sampler2D playback;
uniform bool powered;
uniform vec3 cap;
uniform float shine;
uniform float wheel;
uniform vec3 rings;
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float spot(vec3 n,vec3 l,float power){
  return pow(max(dot(n,normalize(l)),0.),power);
}
float band(float d,float width){return 1.-smoothstep(0.,width,abs(d));}
float pebble(vec2 st){
  vec2 cell=floor(st);
  float d=1.,d2=1.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 p=cell+vec2(float(i),float(j));
    vec2 v=p+.12+.76*vec2(hash(p),hash(p.yx+43.))-st;
    float q=dot(v,v);
    d2=min(d2,max(q,d));
    d=min(d,q);
  }
  return smoothstep(.0,.20,d2-d)*(1.-.6*d);
}
vec3 element(vec2 xy,vec3 axis,float lamp){
  // Recessed black iris, inner baffles and two offset coating reflections.
  float r=length(xy);
  vec2 q=xy+.30*axis.xy;
  float depth=length(q);
  float theta=atan(q.y,q.x);
  float stop=mod(rings.z,8.);
  float iris=depth*(.95+.05*cos(8.*theta))*(1.+.36*max(0.,stop-1.)*min(1.,8.-stop));
  vec3 rgb=mix(vec3(.022,.026,.045),vec3(.055,.135,.208),smoothstep(.17,.40,iris));
  rgb+=vec3(.09,.21,.26)*band(depth-.48,.13);
  rgb+=vec3(.06,.09,.19)*band(r-.82,.13);
  rgb+=vec3(.09,.095,.12)*band(sin(depth*46.),.38)*smoothstep(.42,.91,r);
  rgb*=.66+.34*smoothstep(.18,.84,iris);
  vec2 h=xy+.74*axis.xy;
  vec2 g=h+vec2(.34,-.38);
  vec2 pane=abs(g+vec2(.05*g.y,-.04));
  rgb+=vec3(.12,.19,.21)*(.4+.6*sky.w)*(1.-smoothstep(.78,1.,max(pane.x*4.,pane.y*9.)))*
    smoothstep(.0,.027,pane.x);
  rgb+=vec3(.13,.62,.81)*exp(-dot(g,g)*6.);
  rgb+=vec3(.40,.19,.60)*band(length(h)-.81,.17)*smoothstep(.03,.84,h.y-h.x);
  rgb+=vec3(.06,.55,.62)*band(length(h)-.74,.105)*smoothstep(.08,.98,h.x-h.y);
  rgb+=vec3(.46,.49,.68)*exp(-dot(g,g)*158.);
  rgb+=vec3(.64,.4,.15)*lamp*exp(-dot(g+vec2(.16,.05),g+vec2(.16,.05))*96.);
  rgb+=vec3(.16,.25,.34)*band(length(h+vec2(.12,-.20))-.23,.035)*smoothstep(.05,.55,h.y);
  return rgb*(1.-.84*smoothstep(.82,1.,r)) + .09*band(r-.98,.02);
}
void main(){
  vec3 n=normalize(eye);
  vec3 p=local;
  vec2 axis=p.xy-vec2(10.,-6.);
  float lamp=sky.x, cold=sky.y, cloud=sky.z, day=sky.w;
  vec3 windowColor=mix(vec3(.63,.77,1.),vec3(1.,.96,.87),day);
  windowColor=mix(windowColor,vec3(.75,.9,1.),cold*.52);
  vec3 gold=vec3(1.,.69,.37);
  vec3 key=normalize(vec3(-.6+.16*light.y,.86,.46));
  float diffuse=.37+.48*max(0.,dot(n,key))+.14*n.z+.10*n.y;
  if(clay){gl_FragColor=vec4(vec3(.85,.81,.75)*diffuse,1.);return;}
  float grain=hash(floor(p.xy*29.+p.z*13.))-.5;
  float fresnel=pow(1.-abs(n.z),3.);
  vec3 glow=lamp*gold;
  vec3 rim=windowColor*spot(n,vec3(.44,.8,.28),8.);
  vec3 color;
  if(finish==9){
    color=element(axis/20.,lensAxis,lamp)*(.64+.10*day-.07*cloud);
  }else if(finish==10 || finish==11){
    vec2 uv=finish==10 ? (p.xy-vec2(p.z>0.?46.:43.,26.7))/vec2(6.,4.6) :
        (p.xy-vec2(12.,-9.5))/vec2(35.,20.);
    vec2 q=uv+n.xy*1.45;
    color=vec3(.032,.044,.065)+vec3(.07,.092,.13)*smoothstep(-1.,1.,q.y+.28*q.x);
    color+=windowColor*(.057*band(q.x+.44*q.y-.2,.85)+.08*fresnel);
    color+=glow*.13*band(q.x+.25*q.y+.9,.64);
    if(finish==10)color+=vec3(.10,.20,.09)*band(length(q)-.4,.39)+.31*band(length(q-vec2(.27,.36)),.22);
    if(finish==11 && powered && face.z<-.99){
      // Looking from -Z reverses X. Fit the entire print to the LCD,
      // retaining a faint grazing reflection over the emissive pixels.
      vec2 st=uv*vec2(-1.,1.);
      vec3 photo=texture2D(playback,st*.50+.5).rgb;
      float edge=max(abs(st.x),abs(st.y));
      float visible=(1.-smoothstep(.991,1.,edge))*smoothstep(.04,.6,n.z);
      color*=.48;
      gl_FragColor=vec4(color+photo*visible*(.90+.06*day),1.);
      return;
    }
  }else if(finish==2){
    vec2 st=vec2(p.x*abs(face.z)+p.z*abs(face.x),p.y)*vec2(.96,1.36);
    float h=pebble(st);
    float grainLight=(dFdy(h)-dFdx(h))/max(.5,length(fwidth(st)));
    float ao=smoothstep(0.,3.,min(14.85-p.y,p.y+34.));
    if(p.z>0.)ao*=.3+.7*smoothstep(31.,35.,length(axis));
    color=(vec3(.102,.091,.087)+h*.047+grain*.025)*diffuse;
    color+=windowColor*(.094*clamp(grainLight,0.,1.)+.11*fresnel+.035*spot(n,key,8.));
    color+=glow*.11*spot(n,vec3(-.95,.38,.26),4.);
    color*=.52+.48*ao;
  }else{
    vec3 metal=vec3(.52,.46,.405);
    if(finish==1 || finish==12)metal=vec3(.135,.124,.127);
    if(finish==3)metal=vec3(.72,.49,.245);
    if(finish==4 || finish==8)metal=vec3(.31,.272,.246);
    if(finish==5)metal=vec3(.07,.059,.066);
    if(finish==6)metal=vec3(.175,.152,.14);
    if(finish==13)metal=vec3(.79,.76,.71);
    float radial=atan(axis.y,axis.x);
    float groove=1.;
    if(finish==6 && p.z>19.){
      groove=cos((radial)*160.);
    }else if(finish==7 || finish==8){
      vec2 q=p.y>32. ? p.xz-vec2(p.x < -27.?-40.:-14.,-2.) : p.xy-vec2(-40.,-9.);
      float a=atan(q.y,q.x);
      if(p.y<32.)a-=wheel;
      groove=finish==7?cos(a*64.):1.;
      if(finish==8 && p.y>44.4){
        vec2 mark=q*vec2(-13.5,13.5)+vec2(p.x< -27.?-146.:146.,204.);
        metal+=vec3(.83,.77,.62)*texture2D(label,mark/1024.+.5).a;
      }
    }
    float lines=hash(vec2(floor(32.*p.y),floor(10.*p.z)))-.5;
    float brush=band(p.x/64.+.3*n.x+.46,.28)+.32*band(p.x/64.-.72,.1);
    float spec=finish==5 ? .12 : (finish==1 || finish==6 || finish==12 ? .42 : 1.);
    vec3 r=reflect(vec3(0.,0.,-1.),n);
    float pane=band(r.x+.17*r.y+.42,.21+.32*cloud);
    float highlight=spot(n,vec3(-.51,.65,.58),34.-cloud*20.);
    color=metal*(diffuse+.058*lines+.042*grain+.14*r.y+.16*brush);
    color+=spec*(.34*rim+.28*windowColor*pane+.53*windowColor*highlight+
      .13*fresnel+(.10+.22*lamp)*gold*spot(n,vec3(-.85,.2,.4),6.));
    color+=glow*spec*(.48*spot(n,vec3(-.57,.61,.51),12.)+.055);
    color*=.69+.31*groove;
    if(p.z< -20. && face.z<-.8){
      vec2 q=p.xy-vec2(-40.,-9.);
      float tick=length(q-vec2(-sin(wheel),cos(wheel))*7.7);
      color+=vec3(1.,.79,.43)*band(tick,1.08);
    }
    if(finish==6 && p.z>32.6 && p.z<39.9){
      float index=fract((1.570796-radial)/6.283185+.0625);
      vec2 strip=vec2((.5-index)*560.,(p.z-36.3)*10.-180.);
      color+=vec3(.95,.85,.68)*texture2D(label,strip/1024.+.5).a;
    }
    if(finish==1 && p.z>30. && p.z<32. && axis.y>29.)
      color+=gold*band(axis.x,.49);
    if(finish==0 && p.y>37. && p.z< -12.6 && p.z> -16.)
      color+=gold*band(min(abs(p.x+40.),abs(p.x+14.)),.36);
    if(finish==3 && p.x< -50. && p.y>39.){
      float d=length(p.xz-vec2(-55.,-5.));
      color+=gold*(.11*shine+.16*band(d-3.6,.18));
      color*=.90+.1*smoothstep(.1,3.8,d);
    }
    if(cap.z>0.){
      vec3 tint=cap.z==2. ? vec3(.31,.94,1.) : vec3(1.,.83,.55);
      color+=shine*tint*(.16+.42*fresnel);
      vec2 mark=(p.xy-cap.xy)*vec2(-14.,14.)+vec2((cap.z-3.)*120.,0.);
      if(face.z<-.9)color+=texture2D(label,mark/1024.+.5).a*mix(vec3(.92,.88,.79),tint*1.3,shine);
    }
    if(finish==12 && p.z>44. && face.z>.8)
      color=mix(color,vec3(.94,.79,.56),texture2D(label,axis/58.+.5).a);
    if(finish==0 && p.z>16.9)color*=.68+.32*smoothstep(31.,34.,length(axis));
  }
  gl_FragColor=vec4(color*light.x*(windowColor*.34+.66)+light.z*vec3(.10,.035,.0),1.);
}`;
