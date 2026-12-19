// Entrance pupil behind the front element. Nine curved leaves share a pivot
// angle. A point outside two neighbouring arcs belongs to the upper leaf.
// Solve their edges in lens space to retain subpixel coverage at desk size.
export const elementShader=`
uniform float pupil;
uniform float travel;
vec3 diaphragm(vec2 p,float aa){
  float a=(.44-pupil)*1.28;
  vec2 v=vec2(cos(a),sin(a));
  const mat2 step9=mat2(.76604444,.64278761,-.64278761,.76604444);
  float arc=1.48-pupil;
  float prev=length(p+arc*(v*step9))-1.48;
  float edge=-2., seam=1., metal=.115;
  for(int i=0;i<9;i++){
    float d=length(p+arc*v)-1.48;
    edge=max(edge,d);
    if(d>=0. && prev<=0.){
      seam=-prev;
      metal=.182+.04*v.y-.021*v.x+.02*smoothstep(.0,.11,d);
    }
    prev=d;
    v=step9*v;
  }
  float r=length(p);
  // The fine bevel catches light on just one side of each overlap.
  metal*=.67+.33*smoothstep(.0,.042,seam);
  metal+=.076*band(seam-aa*.8,aa*.85)*min(1.,.009/aa);
  metal+=.068*band(edge,aa*1.3);
  vec3 blades=vec3(.89,.96,1.)*metal;
  vec3 hole=vec3(.018,.026,.039)+.028*smoothstep(.0,pupil,r);
  return mix(hole,blades,smoothstep(-aa,aa,edge))*(1.-.74*smoothstep(.44,.62,r));
}
vec3 element(vec2 xy,vec3 axis,float lamp){
  float r=length(xy);
  float aa=max(.002,fwidth(r)*.7);
  vec2 slope=axis.xy/(.66+.34*abs(axis.z));
  // Internal focusing group, in mm relative to the 20 mm glass radius.
  float dz=travel/20.;
  vec2 q=(xy-(.38-dz)*slope)/(1.+.45*dz);
  float depth=length(q);
  vec3 rgb=diaphragm(q,aa);
  float bevel=band(depth-.55,.027)+.44*band(depth-.585,.014);
  vec3 baffle=vec3(.07,.094,.117)+vec3(.076,.114,.13)*bevel;
  baffle+=.044*band(sin(depth*92.),.42)*smoothstep(.56,.68,depth)*min(1.,.009/aa);
  rgb=mix(rgb,baffle,smoothstep(.51,.54,depth));
  // Two convex interfaces move in opposite directions with the viewing
  // angle. Thin-film optical path varies with the refracted angle.
  vec2 h=xy+.68*slope;
  vec2 inner=(xy-(.24-dz)*slope)*(1.+.58*dz);
  vec3 ray=normalize(vec3(xy*.39,1.));
  float incidence=clamp(dot(ray,axis),0.,1.);
  float path=sqrt(.46+.54*incidence*incidence);
  vec3 interference=.5+.5*cos(vec3(17.2,20.6,24.1)*path+vec3(-1.2,.8,1.2));
  vec3 coat=mix(vec3(.12,.27,.38),vec3(.46,.66,.82),interference);
  float grazing=pow(1.-incidence,3.);
  rgb+=coat*(.046+.46*grazing);
  rgb+=coat*band(length(h)-.82,.122)*smoothstep(.0,.73,h.y-h.x)*vec3(1.,.68,.91);
  rgb+=vec3(.048,.34,.34)*band(length(inner)-.69,.082)*smoothstep(.0,.77,inner.x-inner.y);
  vec2 g=h+vec2(.34,-.38);
  vec2 pane=abs(g+vec2(.07*g.y,-.04));
  float window=(1.-smoothstep(.74,1.,max(pane.x*4.,pane.y*9.)))*smoothstep(.0,.024,pane.x);
  float strength=.69+.31*sky.w-.16*sky.z;
  rgb+=strength*(vec3(.10,.18,.22)*window+vec3(.074,.32,.48)*exp(-dot(g,g)*10.));
  rgb+=vec3(.35,.53,.64)*strength*exp(-dot(g,g)*225.);
  vec2 ghost=inner-vec2(.24,-.28);
  rgb+=vec3(.23,.13,.31)*exp(-dot(ghost,ghost)*62.);
  rgb+=vec3(.08,.22,.26)*band(length(ghost)-.16,.028)*smoothstep(.0,.16,ghost.x);
  vec2 bulb=g+vec2(.15,.09);
  rgb+=vec3(.87,.54,.20)*lamp*exp(-dot(bulb,bulb)*122.);
  return rgb*(1.-.84*smoothstep(.82,1.,r))+.09*band(r-.98,.02);
}`;
