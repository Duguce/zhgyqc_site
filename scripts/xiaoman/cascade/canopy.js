import * as T from 'three';
import {mesh,sin,cos} from './studio.js';

// Keep the trunk and the two fans of needles in one material batch.
// Values are canopy exposure, branch compliance, trim coverage and fan flag.
export function foliage(g){
  const data=new T.BufferAttribute(new Uint8Array(4*g.attributes.position.count),4,true);
  g.setAttribute('foliage',data);
  return data;
}

// The fork coordinates are measured on the ledge atlas. Each bough
// folds away from its attachment, so a side view still sees a crown.
export function boughs(parent,mat,base,x,y,z,h,yaw,shrub,flip){
  if(h<2.1)return;
  const {widthSegments:w,heightSegments:d}=base.parameters;
  const sign=flip?-1:1,seed=sin(x*13.23+z*5.57);
  function fan(u,v,angle,span,rise,depth){
    const i=Math.round((1-v)*d)*(w+1)+Math.round((flip?1-u:u)*w);
    const fork=new T.Vector3().fromBufferAttribute(base.attributes.position,i);
    const flex=base.attributes.foliage.getY(i);
    const g=new T.PlaneGeometry(1,1,8,4);
    const {position,uv}=g.attributes,light=foliage(g);
    const c=cos(angle),s=sin(angle);
    for(let j=0;j<uv.count;j++){
      const a=uv.getX(j)*2-1,b=uv.getY(j);
      const tip=Math.abs(a),r=span*(a+.09*a*a);
      const across=depth*(a*a*.69+b*(1.28-.57*tip)+.12*sin(a*4.7));
      const lift=rise*(b*(1.-.25*tip)-.09*a*a+.16*a*seed);
      position.setXYZ(j,fork.x+sign*h*(r*c-across*s),fork.y+h*lift,
        fork.z+h*(r*s+across*c));
      // Take only the upper spray. Feather the cut into the parent limb.
      uv.setXY(j,.182+a*.178,.809+b*.183);
      light.setXYZW(j,.18+.67*b,Math.min(1,flex+.61*tip+.19*b),Math.min(1,b*4),1);
    }
    g.computeVertexNormals();
    mesh(parent,g,mat,x,y,z).rotation.y=yaw;
  }
  if(shrub){
    fan(.43,.57,1.06+.27*seed,.24,.104,.083);
    if(h>3)fan(.61,.52,-.79+.21*seed,.19,.112,-.095);
  }else{
    fan(.46,.83,1.04+.19*seed,.223,.124,.084);
    fan(.64,.72,-.78+.21*seed,.16,.087,-.071);
  }
}

// Sample the same irregular stands on the waterfall, cliff and pine cards.
// Compute at mesh vertices in rest space so gusts never move the colour
// boundaries across the branches. No new seasonal texture sets are needed.
export const stands=`
  varying vec2 stand;
  vec2 woodland(vec3 p){
    vec2 a=p.xy+vec2(.68,-.37)*p.z;
    float ridge=sin(a.x*1.54+.71*sin(a.y*2.1))+cos(a.y*1.13-.64*a.x);
    float cluster=sin(3.1*a.y-2.4*a.x)+sin(4.2*a.x+a.y);
    return vec2(.5+.18*ridge+.096*cluster,smoothstep(-3.,11.,p.y));
  }
`;

export const canopy=`
  varying vec2 stand;
  uniform vec4 seasons,conditions;
  vec3 landscape(vec3 c,float deciduous){
    // Separate foliage from neutral granite, warm rock and blue water.
    // The source plates are sampled in linear light.
    float luma=dot(c,vec3(.24,.68,.08));
    float leaf=smoothstep(.062,.36,min(c.g-c.b,c.g-.69*c.r)/(luma+.02));
    float tips=smoothstep(.024,.235,luma);
    float patchiness=smoothstep(.24,.69,stand.x+.16*tips);
    float broadleaf=patchiness*deciduous;
    vec3 bud=vec3(1.28,1.22,.84)*c+vec3(.016,.026,.005)*tips;
    vec3 green=c*vec3(.78,1.06,.92);
    vec3 maple=mix(vec3(2.28,.98,.20),vec3(2.23,.315,.10),smoothstep(.56,.88,stand.x));
    vec3 amber=mix(c*vec3(1.15,.92,.78),luma*maple,broadleaf);
    vec3 cold=mix(c,vec3(.98,1.,1.06)*luma,.48+.39*broadleaf);
    vec3 foliage=seasons.x*cold+seasons.y*bud+seasons.z*green+seasons.w*amber;
    vec3 result=mix(c,foliage,leaf);
    result*=1.-conditions.z*(.19-.085*leaf)*(1.-tips);
    // Only sun-facing branch tips catch the first dusting. Rock stays
    // visible between stands, including at full snowfall.
    float snow=conditions.w*leaf*smoothstep(.015,.19,luma+.044*stand.x);
    vec3 ice=vec3(.74,.84,.96)*(.38+.44*tips+.25*stand.y);
    return mix(result,ice,min(.93,snow*(.7+.31*stand.y)));
  }
`;
