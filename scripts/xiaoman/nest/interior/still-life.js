import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {mesh,PI,post,surface,V} from '../core/studio.js';
import {library} from './library.js';

// Local units are pixels on the original elevation. Positive z faces
// the desk. The cabinet runs from -128 (lining) to +164 (front rail).
// Reuse high-frequency relief from the plaster and hammered metal maps.
// Filter the hairline glaze cracks as soon as the vessel leaves close-up.
function fired(mat,grain,metal){
  mat.customProgramCacheKey=()=>metal?'cast':'celadon';
  mat.onBeforeCompile=s=>{
    s.uniforms.grain={value:grain};
    s.fragmentShader='uniform sampler2D grain;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 p=vMapUv*vec2(1024.,-1536.)+vec2(0.,1536.);
      float grit=texture2D(grain,p*.019).b-.5;
      float broad=texture2D(grain,p*.004).b-.5;
      float roughnessFactor=roughness-.22*grit;
      ${metal?`
        // Tarnish survives below the rim. The lip and finial are
        // rubbed brighter where the cover is lifted to add incense.
        float cut=1.-smoothstep(0.,8.,abs(p.y-743.));
        float rub=1.-smoothstep(0.,4.5,abs(p.y-736.));
        rub+=1.-smoothstep(678.,693.,p.y);
        float verdigris=smoothstep(.09,.29,broad+.57*grit+.09*cut-.19*rub);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.087,.065),.68*verdigris);
        diffuseColor.rgb*=1.-.18*cut+vec3(.34,.24,.15)*rub;
        roughnessFactor+=.19*verdigris-.17*rub;
        // Open the pierced band under the finial, leaving the lip intact.
        if(p.y>708.&&p.y<728.&&sampledDiffuseColor.r<.025)discard;
      `:`
        float fine=1.-smoothstep(.34,2.4,length(fwidth(p)));
        float crack=(1.-smoothstep(.003,.019,abs(broad+.058*grit)))*fine;
        float band=p.y<316.?p.y-309.:p.y-574.;
        float foot=smoothstep(-9.,0.,band);
        float rim=1.-smoothstep(0.,5.,min(abs(p.y-90.),abs(p.y-478.)));
        float pool=smoothstep(-15.,-10.,band)*(1.-foot);
        diffuseColor.rgb*=1.+.17*grit-.165*crack;
        diffuseColor.rgb*=1.+.17*rim-.2*pool;
        roughnessFactor+=.13*crack+.23*foot-.072*pool;
        if(p.y<316.)diffuseColor.rgb*=vec3(.88,1.,.989)+broad*.16;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.17,.1),.43*foot);
      `}
    `);
  };
}

export function stillLife(root,m,soft,[first,second,third,last]){
  const glaze=surface(0xfffafa,{map:m.cabinet,roughness:.28,envMapIntensity:.44});
  const bronze=surface(0xf1ddbd,{map:m.cabinet,metalness:.32,roughness:.52});
  fired(glaze,m.lime.normalMap,false);
  fired(bronze,m.brass.normalMap,true);
  const shadows=[];
  function shade(x,floor,z,w,d,height){
    const g=new T.PlaneGeometry(w,d);
    g.rotateX(-PI/2).translate(x,-floor+.56,z);
    shadows.push(g);
    if(height){
      // Quiet, soft occlusion on the case lining, shared with foot shadows.
      const h=height*1.36;
      shadows.push(new T.PlaneGeometry(Math.min(w*1.24,2*(990-x)),h).translate(x+10,h/2-floor,-125));
    }
  }
  // Spread the painted bands over arc length, with a little extra width
  // on the front. The folded ends meet at the two tangent meridians.
  function vessel(mat,x,floor,z,profile,segments=36){
    const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),segments);
    const {uv,position}=g.attributes;
    for(let i=0;i<uv.count;i++){
      const [r,h,sample=floor-h,span=r*.8,center=x]=profile[i%profile.length];
      const u=r?position.getX(i)/r:0;
      uv.setXY(i,(center+span*(.36*u+.64*Math.asin(T.MathUtils.clamp(u,-1,1))*2/PI))/1024,1-sample/1536);
    }
    mesh(root,g,mat,x,-floor,z);
  }

  // Longquan-style bottle with a hollow neck, rolled lip and a foot ring.
  vessel(glaze,652,first,78,[
    [0,0,306],[31,0,311],[33,3,310],[31,8,306],[43,18],[54,35],[58,52],
    [58,66],[54,80],[45,94],[30,110],[21,123],[16,140],[14,174],[14,209],
    [16,219],[24,225,91,14],[24,228,90,12],[20,229,90,10],[18,226,98,7],
    [11,219,104,8],[10,175,135,7],[0,170,143]
  ]);
  shade(652,first,78,159,145,195);
  // Separate stepped cover, finial and cobalt shoulder bands.
  vessel(glaze,465,second,81,[
    [0,0,570],[41,0,576],[42,4,574],[39,10],[41,14],[51,28],[59,47],
    [62,62],[60,74],[55,85],[48,92],[35,97],[35,101],[0,101,481]
  ]);
  vessel(glaze,465,second,81,[
    [0,101,477],[45,101,478],[47,104,475],[45,108,473],[39,111,469],
    [35,116],[25,121],[10,124],[7,128],[11,134,446,7],[8,141,440,5],[0,145,439]
  ]);
  shade(465,second,81,155,150,149);

  // A cast tripod with two swept ears. The raised bosses and feet are
  // independent of the belly so either silhouette can clear the other.
  const cx=461,z=80;
  vessel(bronze,cx,third,z,[
    [0,26],[31,29],[47,35],[59,46],[65,60],[64,73],[55,89],[55,96],
    [67,97,739],[68,101,736],[64,104,734],[51,106,733],[0,106,733]
  ]);
  vessel(bronze,cx,third,z,[
    [0,106,731],[55,106],[52,114],[44,125],[33,134],[12,140],[9,144],
    [11,148],[14,154,684,9],[11,161,677,7],[0,164,676]
  ]);
  // Face the ears towards the centre of the room, where the viewer
  // stands, so the far ear clears the belly during the approach.
  for(const side of [-1,1]){
    const path=new T.CatmullRomCurve3([[57,49],[74,53],[80,62],[75,84],[77,106],[83,111]]
      .map(([x,h])=>V(cx+side*.9*x,h-third,z+side*.436*x)));
    mesh(root,new T.TubeGeometry(path,16,4.2,7),m.brass);
    post(root,m.brass,...path.getPoint(1).toArray(),5,5,5,10);
  }
  for(let i=0;i<3;i++){
    const x=cx+43*Math.sin(i*2*PI/3),depth=z+43*Math.cos(i*2*PI/3);
    post(root,m.brass,x,19-third,depth,9,5,32,12);
    post(root,m.brass,x,2-third,depth,6,9,4,12);
    shade(x,third,depth,32,29);
  }
  shade(cx,third,z,180,148,156);
  mesh(root,new T.TorusGeometry(64,1.9,6,36),m.brass,cx,97-third,z).rotation.x=-PI/2;

  vessel(bronze,114,first,66,[
    [0,0,762,0,461],[30,0,774,20,461],[43,19,778,29,461],[47,42,764,36,461],
    [42,61,750,31,461],[30,72,744,25,461],[33,77,738,26,461],[29,80,734,25,461],
    [25,76,748,18,461],[0,72,748,0,461]
  ],28);
  shade(114,first,66,145,128,112);
  ivy(root,first);
  library(root,m,shade,[first,second,third,last]);
  mesh(root,mergeGeometries(shadows),new T.MeshBasicMaterial({
    color:0x120906,map:soft,transparent:true,opacity:.81,depthWrite:false
  }));
}

// Trailing stems run over the front rail (z=164), never through it.
function ivy(root,floor){
  const stems=surface(0x695531),foliage=surface(0xffffff,{side:T.DoubleSide,vertexColors:true});
  const leaves=[],tones=[];
  const trails=[
    [[114,74,66],[98,143,66],[72,159,72],[51,112,112],[53,52,181],[65,-23,189]],
    [[114,74,66],[140,155,65],[176,140,99],[195,73,157],[210,26,181],[234,-29,186],[268,-41,181]],
    [[114,74,66],[103,130,99],[109,100,135],[125,51,145]],
    [[114,74,66],[146,125,59],[196,173,52],[237,162,70],[215,114,83]],
    [[114,74,66],[105,169,69],[82,183,88],[65,159,95]],
    [[114,74,66],[143,127,98],[166,98,129],[165,55,143]]
  ];
  const rim=[[-.09,.36],[.08,.87],[.32,1],[.67,.68],[1,0]];
  for(const [i,points] of trails.entries()){
    const path=new T.CatmullRomCurve3(points.map(([x,h,z])=>V(x,h-floor,z)));
    mesh(root,new T.TubeGeometry(path,22,1.1,4),stems);
    const count=Math.round(path.getLength()/11);
    for(let j=2;j<=count;j++){
      const p=path.getPointAt(j/count),a=i*31+j*4.8,s=j%2?1:-1;
      const length=16+6*Math.sin(a);
      const axis=V(s*(.41+.3*Math.sin(a)),-.66+.51*Math.cos(a),.42*Math.sin(a)).normalize().multiplyScalar(length);
      const across=V(-axis.y,axis.x,Math.sin(a)*length).normalize().multiplyScalar(length*.38);
      const ridge=p.clone().addScaledVector(axis,.4);ridge.z+=2.3;
      for(const sign of [-1,1]){
        let prev=p;
        for(const [t,w] of rim){
          const edge=p.clone().addScaledVector(axis,t).addScaledVector(across,w*sign);
          for(const vertex of [prev,edge,ridge]){
            leaves.push(...vertex.toArray());
            const c=.57+.28*Math.cos(a)+(vertex===ridge?.37:0);
            tones.push(.21*c,.28*c,.058*c);
          }
          prev=edge;
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(leaves,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  g.computeVertexNormals();
  mesh(root,g,foliage);
}
