import * as T from 'three';
import {mesh,sin,cos} from '../core/studio.js';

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
  if(!shrub&&h>=4&&z> -6&&x<0)pineFrame(parent,mat,base,x,y,z,h,yaw,flip);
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
      const across=depth*(a*a*.69+b*(1.55-.62*tip+.26*a*seed)+.12*sin(a*4.7));
      const lift=rise*(b*(1.-.32*tip+.13*sin(a*4.7+seed))-.09*a*a+.16*a*seed);
      position.setXYZ(j,fork.x+sign*h*(r*c-across*s),fork.y+h*lift,
        fork.z+h*(r*s+across*c));
      // Take only the upper spray. Feather the cut into the parent limb.
      uv.setXY(j,.182+a*.178,.809+b*.183);
      light.setXYZW(j,.14+.54*b+.19*tip+.09*a*seed,Math.min(1,flex+.61*tip+.19*b),Math.min(1,b*4,5*(1-tip)),1);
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
    if(h>3.7)fan(.68,.594,1.83+.31*seed,.146,.075,.064);
  }
}

// Sample the same irregular stands on the waterfall, cliff and pine cards.
// Compute at mesh vertices in rest space so gusts never move the colour
// boundaries across the branches. No new seasonal texture sets are needed.
export const stands=`
  varying vec3 stand;
  uniform vec3 slopeSun;
  vec3 woodland(vec3 p){
    vec2 a=p.xy+vec2(.68,-.37)*p.z;
    float ridge=sin(a.x*1.54+.71*sin(a.y*2.1))+cos(a.y*1.13-.64*a.x);
    float cluster=sin(3.1*a.y-2.4*a.x)+sin(4.2*a.x+a.y);
    // Slopes face into the gorge. Keep the lee bank cooler as the
    // light moves, fading the difference when the sun goes behind cloud.
    float bank=clamp(.12*(p.x-3.44),-1.,1.);
    return vec3(.5+.18*ridge+.096*cluster,smoothstep(-3.,11.,p.y),bank*slopeSun.x*slopeSun.z);
  }
`;

export const canopy=`
  varying vec3 stand;
  uniform vec4 seasons,conditions,growth;
  vec3 landscape(vec3 c,float deciduous){
    // Separate foliage from neutral granite, warm rock and blue water.
    // The source plates are sampled in linear light.
    float luma=dot(c,vec3(.24,.68,.08));
    float leaf=smoothstep(.062,.36,min(c.g-c.b,c.g-.69*c.r)/(luma+.02));
    // The cliff plate has scattered ochre shrubs. Separate those from
    // bare warm granite so their yellow leaves also turn green in spring.
    float ochre=smoothstep(.28,.53,min(c.g-c.b,c.r-c.b)/(luma+.03));
    float red=smoothstep(.046,.18,c.r-1.65*c.g)*deciduous;
    ochre=max(ochre,red);
    leaf=max(leaf,ochre);
    c=mix(c,luma*vec3(.83,1.12,.39),ochre*(1.-seasons.w));
    float tips=smoothstep(.024,.235,luma);
    float patchiness=smoothstep(.24,.69,stand.x+.16*tips);
    float broadleaf=patchiness*deciduous;
    vec3 bud=vec3(1.28,1.22,.84)*c+vec3(.016,.026,.005)*tips;
    // Early flowering stands turn to new leaves as the canopy closes.
    float bloom=max(red,ochre*deciduous*smoothstep(.7,.92,stand.x)*smoothstep(.12,.35,luma));
    bud=mix(bud,vec3(1.,.59,.56)*(.11+1.49*luma),bloom*growth.x*(1.-growth.y));
    vec3 green=c*vec3(.78,1.06,.92);
    vec3 maple=mix(vec3(2.28,.98,.20),vec3(2.23,.315,.10),smoothstep(.61,.95,stand.x+.24*growth.z));
    vec3 amber=mix(c*vec3(1.15,.92,.78),luma*maple,broadleaf);
    vec3 cold=mix(c,vec3(.98,1.,1.06)*luma,.48+.39*broadleaf);
    vec3 foliage=seasons.x*cold+seasons.y*bud+seasons.z*green+seasons.w*amber;
    float fresh=smoothstep(.62,.94,stand.x+.19*tips);
    foliage+=fresh*vec3(.034,.047,.006)*growth.x*tips;
    foliage*=1.+growth.y*vec3(-.05,.065,-.03);
    foliage=mix(foliage,luma*maple,broadleaf*growth.z*.29*(1.-seasons.x));
    foliage+=vec3(.21,.31,.36)*growth.w*fresh*smoothstep(.21,.38,luma);
    // A cooler crown above the spray line and warmer young leaves on
    // sheltered slopes. Keep granite and the falls colour-neutral.
    foliage*=mix(vec3(1.08,1.024,.91),vec3(.84,.966,1.09),stand.y);
    vec3 result=mix(c,foliage,leaf);
    result*=1.+stand.z*vec3(.38,.23,.081)*(.33+.67*stand.y);
    result*=1.-conditions.z*(.19-.085*leaf)*(1.-tips);
    // Only sun-facing branch tips catch the first dusting. Rock stays
    // visible between stands, including at full snowfall.
    float snow=conditions.w*leaf*smoothstep(.057,.203,luma+.082*(stand.x+stand.y-.81)-.045*stand.z);
    vec3 ice=vec3(.74,.84,.96)*(.38+.44*tips+.25*stand.y);
    return mix(result,ice,min(.93,snow*(.7+.31*stand.y)));
  }
`;

// Derive the stem centreline from the UV stations of the curved pine
// plate. Sample the same triangles, including the mirrored root fan.
function pineFrame(parent,mat,base,x,y,z,h,yaw,flip){
  const {widthSegments:w,heightSegments:d}=base.parameters;
  const p=base.attributes.position,positions=[],tex=[],faces=[],flex=[];
  // The eye passes between these two trees on the last turn. Keep the
  // smaller saplings and the distant silhouette on their original budget.
  const near=x>-10&&z<7;
  function at(u,v,depth=0){
    const a=(flip?1-u:u)*w,b=(1-v)*d,i=Math.floor(b)*(w+1)+Math.floor(a);
    const point=n=>new T.Vector3().fromBufferAttribute(p,n);
    const upper=a%1+b%1<1;
    const origin=point(upper?i:i+w+2);
    const q=origin.clone().addScaledVector(point(i+1).sub(origin),upper?a%1:1-b%1)
      .addScaledVector(point(i+w+1).sub(origin),upper?b%1:1-a%1);
    q.z+=depth*h;
    return q;
  }
  const spray=[];
  function vertex(q,tone,bend,leaf=false){
    positions.push(q.x,q.y,q.z);
    tex.push(leaf?.14:-1,-tone);flex.push(bend);
    return flex.length-1;
  }
  // Fold a small, asymmetrical cap around the living end of the branch.
  // Its skirt tapers within the atlas, never right at the edge of a quad.
  // The tips below are still geometry, visible through the gaps and from
  // above. Vary the azimuth rather than pivoting towards the viewer.
  function tuft(q,k,r){
    const c=cos(k),s=sin(k);
    for(let j=0;j<=3;j++)for(let i=0;i<=6;i++){
      const u=i/3-1,v=j/3,edge=u*u;
      const a=r*u*(1+.13*sin(k+u)),b=r*(.32*v+.21*edge-.17);
      const p=q.clone();
      p.x+=c*a-s*b;p.z+=c*b+s*a;
      p.y+=r*(v*(.79-.29*edge)+.079*sin(4*u+k)-.19);
      const n=vertex(p,0,.043*v,true);
      tex[n*2]=.179+.17*u;tex[n*2+1]=.81+.177*v;
      spray.push([n,.21+.56*v+.13*edge,Math.min(1,3*v,4*(1-edge))]);
      if(i&&j)faces.push(n-8,n-7,n,n-8,n,n-1);
    }
  }
  function limb(path,radius,tip,n=6){
    if(near&&path.length>2)path=new T.CatmullRomCurve3(path).getPoints((path.length-1)*3);
    let side=new T.Vector3(1,0,0);
    for(let i=0;i<path.length;i++){
      const axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize();
      const across=new T.Vector3().crossVectors(axis,side).normalize();
      side.crossVectors(across,axis);
      const r=h*T.MathUtils.lerp(radius,tip,i/(path.length-1));
      const k=flex.length;
      for(let j=0;j<n;j++){
        const a=j*Math.PI*2/n;
        const normal=side.clone().multiplyScalar(cos(a)).addScaledVector(across,sin(a));
        const bark=sin(j*17+i*.47);
        const tone=(.058+.032*normal.y+.024*normal.z)*(.8+.28*bark);
        const index=vertex(path[i].clone().addScaledVector(normal,r*(1+.119*bark)),tone,0);
        const next=k+(j+1)%n;
        if(i)faces.push(index-n,index,next,next,next-n,index-n);
      }
    }
    return path;
  }
  // Tufts split along the twig. Each fan has a dark, tightly anchored
  // heel and a lighter fringe, which yields to the gust before the heel.
  function needles(a,b,k,radius,n=16){
    for(let j=0;j<n;j++){
      const t=j/n,q=a.clone().lerp(b,t),phase=2.4*j+k;
      const size=h*radius*(.65+.23*sin(j*13.1+k)+.31*t);
      const foot=vertex(q,.028,0,true);
      // Separate the points: joining all five edges made a solid fan
      // against the sky on the approach. Keep four triangles per tuft.
      for(let l=-1.5;l<2;l++){
        const angle=phase+.38*l,reach=size*(.9+.21*cos(k+l*7+j));
        const top=q.clone().addScaledVector(new T.Vector3(cos(angle),.83+.34*sin(l*7+k),sin(angle)),reach);
        const side=q.clone().lerp(top,.48);
        side.x-=size*.112*sin(angle);side.z+=size*.112*cos(angle);
        faces.push(foot,vertex(side,.056,.044,true),vertex(top,.098+.031*cos(phase+l),.092,true));
      }
    }
  }
  const stem=[[.612,.287,-.024],[.657,.386],[.692,.524],[.663,.661],[.571,.795],[.413,.836],[.479,.91]].map(s=>at(...s));
  limb(stem,.027,.003,9);
  if(near){
    // Trace both visible sprays from the same crook as the atlas.
    for(const low of [0,1]){
      const y=.842-low*.156;
      const branch=limb([stem[5],at(.32,.844-.065*low,.009),at(.205,y+.024,.014),at(.051,y,.015)],.009,.001);
      for(let i=0;i<6;i++){
        const root=branch[3+i];
        const tip=root.clone().add(new T.Vector3((flip?1:-1)*.033,.027+.011*sin(i*11),.035*cos(i*2.7)).multiplyScalar(h));
        limb([root,tip],.003,.0006);
        needles(root,tip,i+x,.017,10);
        if(i%2)tuft(tip,i*2.37+x,h*(.067+.014*sin(i)));
      }
    }
  }
  for(const sign of [-1,1]){
    const knee=at(.613+sign*.162,.322,.017);
    limb([stem[1],at(.63+sign*.074,.342,.024),knee,at(.58+sign*.198,.258,-.023)],.014,.001);
    if(near)limb([knee,at(.6+sign*.16,.276,.024),at(.56+sign*.179,.214,-.033)],.006,.001);
    for(let i=2;i<=4;i++){
      const a=stem[i],out=sign*(flip?-1:1);
      const kink=sin(31*x+17*z+4*i+sign);
      const b=a.clone().add(new T.Vector3(out*(.073+.014*kink),.013+.016*kink,.036).multiplyScalar(h));
      const c=b.clone().add(new T.Vector3(out*.057,.03-.012*kink,(.043+.021*kink)*sign).multiplyScalar(h));
      const path=limb([a,b,c],.008,.0013);
      if(near){
        const fork=b.clone().add(new T.Vector3(.044*out,.044,-.038*sign).multiplyScalar(h));
        limb([b,fork],.004,.001);
        for(let j=3;j<6;j++)needles(path[j],path[j+1],kink+j,.023,5);
        needles(b,fork,kink+2,.019,9);
        tuft(c,kink,h*(.058+.011*kink));
        tuft(path[5],1.67+kink,h*.044);
        tuft(path[4],.53-kink,h*(.051+.011*kink));
        if(i>2)tuft(fork,1.15+kink,h*.051);
        continue;
      }
      if(i===2&&sign>0){
        const snag=c.clone().add(new T.Vector3(.018,-.032,0).multiplyScalar(h));
        limb([b,snag],.003,.0007);
        limb([b.clone().lerp(snag,.68),snag.clone().add(new T.Vector3(.026,-.009,.016).multiplyScalar(h))],.0018,.0004);
        continue;
      }
      // Short, folded whorls catch grazing light; their bases stay fixed.
      for(let j=0;j<25;j++){
        const t=j/25,angle=j*2.4+.23*x+.16*z+kink;
        const q=b.clone().lerp(c,t),r=h*(.015+.007*sin(j*7.7+kink));
        const v=vertex(q,.037,0,true);
        vertex(q.clone().add(new T.Vector3(cos(angle)*r,.73*r,sin(angle)*r)),.152,.12,true);
        vertex(q.clone().add(new T.Vector3(.003*h*out,.003*h,-.002*h)),.085,.02,true);
        faces.push(v,v+1,v+2);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  g.setIndex(faces);g.computeVertexNormals();
  const light=foliage(g);
  for(let i=0;i<flex.length;i++)light.setXYZ(i,.52,flex[i],1);
  for(const [i,exposure,alpha] of spray)light.setXYZW(i,exposure,flex[i],alpha,1);
  mesh(parent,g,mat,x,y,z).rotation.y=yaw;
}
