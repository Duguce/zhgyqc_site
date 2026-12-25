import * as T from 'three';
import {foliage,boughs} from './canopy.js';
import {sin,cos,mesh,random} from '../core/studio.js';

// An irregular profile and shallow relief give the forested ledges
// parallax. Only the two banks at the falls recede past the gorge sides.
export function outcrop(parent,mat,x,top,z,w,h,yaw,depth,flip=false,crest){
  // Keep all of the vertical samples along the broken silhouette. Small
  // ledges have shorter spans between faults than the wide mountain plates.
  const g=new T.PlaneGeometry(w,h,w<13?32:48,32);
  const {position,uv}=g.attributes;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const fold=.17*sin(14*u+1.2*v+x)+.09*sin(33*u-2*v)+.044*cos(47*u+4*v);
    const fault=Math.abs(sin(16*u+1.72*v+x+.21*cos(19*v-4*u)));
    const dz=depth*(sin(u*Math.PI)+fold*.35-.3*v+.071*fault*(1-T.MathUtils.smoothstep(v,.6,.87)));
    // Continue beneath the cloud deck, even when looking steeply down.
    position.setY(i,position.getY(i)-36*(1-T.MathUtils.smoothstep(v,0,.08)));
    // Break up the edge without stretching the tree line or waterfall.
    const edge=Math.pow(Math.abs(2*u-1),4)*(1-T.MathUtils.smoothstep(v,.65,.92));
    const ledge=.52*sin(18*v+x)+.31*sin(48*v+x)+.15*cos(91*v);
    position.setX(i,position.getX(i)+edge*ledge*Math.min(1.4,w*.058));
    position.setZ(i,dz+edge*.24*ledge);
    // Vary the saddle and exposure of whole ridges in metres. Only the
    // upper slope changes, keeping the gorge and the bridge clear.
    if(crest){
      const across=(flip?1-u:u)-.8;
      const rise=T.MathUtils.smoothstep(v,.36,.81);
      const saddle=crest.bowl*Math.exp(-26*(across+.31)**2);
      position.setY(i,position.getY(i)+rise*(across*crest.slope+saddle));
      position.setX(i,position.getX(i)+crest.lean*T.MathUtils.smoothstep(v,.72,1));
    }
    if(flip)uv.setX(i,1-u);
  }
  const rock=mesh(parent,g,mat,x,top-h/2,z);
  rock.rotation.y=yaw;
  // Anchor the tree's root ball to the deformed ledge, before batching.
  // The trunk and the rock then have independent parallax.
  if(crest?.tree){
    const [u,v,height,angle,broad,reverse]=crest.tree;
    const {widthSegments,heightSegments}=g.parameters;
    const i=Math.round((1-v)*heightSegments)*(widthSegments+1)+Math.round((flip?1-u:u)*widthSegments);
    const anchor=new T.Vector3().fromBufferAttribute(position,i);
    anchor.z+=.31;
    anchor.applyQuaternion(rock.quaternion).add(rock.position);
    grove(parent,crest.pines,anchor.x,anchor.y-height*.39,anchor.z,height,yaw+angle,broad,reverse);
  }
}

// Roots and hanging ivy are part of each stand. Use the two silhouettes
// at different scales and angles, keeping the bridge corridor unobstructed.
export function grove(parent,mat,x,y,z,h,yaw,shrub=false,flip=false,rootScale=1){
  const g=new T.PlaneGeometry(1,1,h<2.5?14:22,18);
  const {position,uv}=g.attributes,light=foliage(g);
  const seed=sin(x*2.13-z*1.87);
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const a=flip?1-u:u;
    const crown=T.MathUtils.smoothstep(v,shrub?.39:.56,shrub?.66:.9);
    const lobe=sin(13*a+3*v+seed)*cos(14*v+seed);
    const tip=Math.min(1,Math.abs(a-(shrub?.43:.61))*2.1);
    const relief=.044*sin(8*u+v*2)*sin(v*8+u)+crown*((.053+.034*tip)*lobe+.032*seed);
    light.setXYZ(i,.32+crown*(.28+.17*tip)+.21*lobe,crown*(.31+.68*tip),1);
    const root=1-T.MathUtils.smoothstep(v,0,.29);
    // Fold the base back into the rock while keeping the crown clear.
    // A pine's root fan hugs the rock instead of cutting through the
    // adjacent footpath. Shrubs retain their broad crown at ground level.
    const breadth=shrub?.81:.66*(T.MathUtils.lerp(rootScale,1,T.MathUtils.smoothstep(v,.19,.59)));
    // Spread the upper sprays across the sight line. A deep fold here
    // makes the near tree double back on itself on the bridge.
    const warp=shrub?1:1-.49*crown;
    position.setXYZ(i,(u-.5)*h*breadth,v*h,warp*relief*h-root*Math.min(1.48,h*.31));
    uv.setY(i,.006+.988*v);
    uv.setX(i,(shrub?.472:.005)+(flip?1-u:u)*(shrub?.522:.427));
  }
  // Remove empty atlas margins before merging. The short pine only
  // occupies the lower 3/4; on the tall tree the trunk narrows sharply.
  const faces=[];
  for(let j=0;j<g.index.count;j+=3){
    const i=g.index.getX(j),v=uv.getY(i),u=uv.getX(i);
    if(shrub?v>.84:v>.4&&v<.66&&u<.069||v>.69&&u>.425)continue;
    faces.push(i,g.index.getX(j+1),g.index.getX(j+2));
  }
  g.setIndex(faces);
  mesh(parent,g,mat,x,y,z).rotation.y=yaw;
  boughs(parent,mat,g,x,y,z,h,yaw,shrub,flip);
}

// Trailing vines share the pine draw. Below the atlas (negative V),
// U stores the leaf hue and -V the light on each side of the fold.
export function understory(land,mat,{edge,roots}){
  const patches=[
    [-4.45,1,1.12,.76,.23],[-3.14,3,.95,.77,-.11],[-2.52,3,1.28,.94,.15],
    [-1.8,8,.66,.75,-.13],[-.23,1,1.43,1.11,-.1],[.47,2,.77,.54,.32],
    [1.96,3,1.28,1.21,-.23],[2.75,8,1.16,.83,.08],[3.48,1,.62,.49,.1],
    [4.47,2,1.08,1.02,-.35],[-5.9,1,.74,.65,.08],[-7.87,2,1.29,1.12,.21],
    [-10.19,2,1.45,.81,.17],[-13.1,1,1.26,.96,-.12],[-15.5,4,1.63,1.03,.09],
    [-12.37,1,.88,1.45,-.16],[-13.89,2,1.14,1.74,.19],[-16.62,1,2.15,1.82,-.11]
  ];
  const rand=random(794),points=[],uv=[],indices=[];
  const flex=[];
  let bend=0;
  function vertex(x,y,z,hue,light){
    flex.push(bend);
    points.push(x,y,z);
    uv.push(hue,-light);
    return points.length/3-1;
  }
  for(const [x,row,w,h,angle] of patches){
    for(let k=0;k<Math.ceil(w*5);k++){
      const root=edge(x+(rand()-.5)*w*.8,row);
      const length=h*(.46+.66*rand()),steps=Math.ceil(length/.083);
      const lean=angle+.37*(rand()-.5),hue=.08+.34*rand(),phase=rand()*6.28;
      let last;
      for(let j=0;j<=steps;j++){
        const t=j/steps;
        bend=.44*t*t;
        const a=root.x+lean*t+.037*(sin(phase+5*t)-sin(phase));
        const b=root.y-length*t;
        const c=root.z+.055-(.22+.045*cos(phase))*(1-Math.exp(-12*t))+.024*sin(7*t);
        const stem=vertex(a-.005,b,c,hue,.034);
        vertex(a+.005,b,c,hue,.027);
        if(j){
          indices.push(last,last+1,stem,last+1,stem+1,stem);
          const l=(.071+.067*rand())*(1-.34*t),side=j%2?1:-1;
          const dx=side*l,dy=-l*(.27+.74*rand()),dz=l*(rand()-.65);
          const light=(.043+.084*rand())*(1-.28*t);
          const leaf=vertex(a,b,c,hue,light*.48);
          vertex(a+dx*.56,b+dy*.56,c+dz*.56-.026,hue,light*1.29);
          vertex(a+dx*.46-dy*.31,b+dy*.46+dx*.31,c+dz*.46,hue,light*.95);
          vertex(a+dx*.46+dy*.31,b+dy*.46-dx*.31,c+dz*.46,hue,light*.65);
          vertex(a+dx,b+dy,c+dz,hue,light*.77);
          indices.push(leaf,leaf+1,leaf+2,leaf,leaf+3,leaf+1,
            leaf+2,leaf+1,leaf+4,leaf+1,leaf+3,leaf+4);
        }
        last=stem;
      }
    }
  }
  // Clumps of arching blades grow out of the broken lips of the rock.
  // They share the vine batch, including its seasonal and mist response.
  for(const [x,y,z,slope,aspect] of roots){
    const shelter=T.MathUtils.clamp(.61-.21*aspect-.23*slope-.04*z,0,1);
    if(rand()>.31+.59*shelter)continue;
    if(shelter>.37&&slope<.54){
      // A low, irregular whorl of paired leaves in damp pockets. Embed
      // the basal vertices in the same rock facet as the grass.
      for(let i=0;i<7;i++){
        const a=i*2.4+x,c=cos(a),s=sin(a),r=.063+.025*sin(i*4.7+z);
        bend=0;
        const j=vertex(x,y-.013,z,.17,.028);
        bend=.046;
        for(const side of [-1,1])vertex(x+c*r-s*.024*side,y+.066,z+s*r+c*.024*side,.21,.076);
        vertex(x+c*1.52*r,y+.051+.016*c,z+s*1.52*r,.23,.112);
        indices.push(j,j+1,j+2,j+2,j+1,j+3);
      }
    }
    if(shelter>.51){
      // Ferns emerge from the sheltered rim. Pin each pinna to the
      // curved rachis, tapering both rows of leaflets toward the tip.
      const a=rand()*6.28,c=cos(a),s=sin(a);
      const reach=.21+.044*sin(17*x+z),rise=.23+.05*cos(9*z);
      const tip=t=>[x+c*t*reach,y-.016+rise*t*(2.-1.32*t),z+s*t*reach];
      let prev;
      for(let i=0;i<=10;i++){
        const t=i/10,p=tip(t);
        bend=.14*t*t;
        const j=vertex(...p,.16,.053);
        vertex(p[0]-.004*s,p[1]+.002,p[2]+.004*c,.18,.071);
        if(i){
          indices.push(prev,prev+1,j,j,prev+1,j+1);
          for(const side of [-1,1]){
            const r=side*(.017+.052*sin(3*t));
            const k=vertex(p[0]-s*r+.018*c,p[1]+.009,p[2]+c*r+.018*s,.24,.114);
            indices.push(prev,j,k);
          }
        }
        prev=j;
      }
    }
    const size=.08+.16*rand(),hue=.16+.31*rand();
    for(let i=0;i<13;i++){
      const angle=2.4*i+.58*rand(),c=cos(angle),s=sin(angle);
      const reach=size*(.33+.68*rand()),height=size*(.77+.54*rand())-.55*reach;
      const width=size*(.033+.069*rand()),light=.075+.108*rand();
      bend=0;
      const base=vertex(x,y-.025,z,hue,.013);
      for(const t of [.27,.68]){
        bend=.29*t*t;
        const r=reach*t*t,h=height*(1-(1-t)**3);
        const w=width*(1.15-t);
        vertex(x+c*r-s*w,y+h,z+s*r+c*w,hue,light*t);
        vertex(x+c*r+s*w,y+h,z+s*r-c*w,hue,light*t*1.36);
      }
      bend=.29;
      vertex(x+reach*c,y+height-.31*reach,z+reach*s,hue,light*.79);
      indices.push(base,base+1,base+2,base+1,base+2,base+3,
        base+2,base+3,base+4,base+3,base+4,base+5);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const light=foliage(g);
  // Keep each blade fixed at its socket. Neighbouring vertices on a
  // stem bend together even where the leaf colours are very different.
  for(let i=0;i<light.count;i++)light.setXYZ(i,.5,flex[i],1);
  g.setIndex(indices);
  g.computeVertexNormals();
  mesh(land,g,mat);
}
