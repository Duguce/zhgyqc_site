import * as T from 'three';
import {V,post,ring,mesh,contact,surface} from '../core/studio.js';

// Wrap a swatch from the classic artwork around a stationary body. Mirror
// alternating sections so the glaze has no seam at the back of the cup.
function swatch(g,map,x,y,w,h){
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=1-Math.abs(uv.getX(i)*4%2-1);
    // Lathe UVs are indexed by profile knot, not accumulated height.
    const v=g.type==='LatheGeometry'?g.attributes.position.getY(i)/g.parameters.points.at(-1).y:uv.getY(i);
    uv.setXY(i,(x+w*u)/map.image.width,1-(y+h*(1-Math.min(1,v)))/map.image.height);
  }
  return g;
}
function turn(profile){
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64);
}

export function ceramics(cup,m,soft){
  const glaze=surface(0xffffff,{map:m.fixtures,roughness:.33,envMapIntensity:.46,
    normalMap:m.lime.normalMap,normalScale:new T.Vector2(.13,.13)});
  // The room reliefs pack slope in RG and grain in B, not a unit normal.
  glaze.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 pore=texture2D(normalMap,vNormalMapUv).rgb-.5;
      normal=normalize(tbn*vec3(2.*pore.xy*normalScale,1.));
      roughnessFactor=clamp(roughnessFactor-.21*pore.z,.24,.48);`);
  };
  const porcelain=surface(0xd0b89e,{map:m.wall.map,roughness:.31});
  const cork=surface(0xc78448,{map:m.wall.map,bumpMap:m.wall.map,bumpScale:.018});
  const liquid=surface(0x612706,{roughness:.13,envMapIntensity:.45});
  post(cup,cork,0,.009,0,.159,.16,.018,64);
  ring(cup,cork,0,.016,0,.157,.003,true);
  const body=turn([[0,0],[.089,0],[.099,.002],[.107,.009],[.113,.026],[.116,.058],
    [.116,.211],[.115,.225],[.11,.229]]);
  mesh(cup,swatch(body,m.fixtures,34,32,132,135),glaze,0,.018,0);
  mesh(cup,turn([[.11,.229],[.105,.228],[.104,.219],[.104,.174],[0,.174]]),porcelain,0,.018,0);
  ring(cup,m.gold,0,.245,0,.111,.004,true);
  // The last 3 mm curve up the inner wall. Reflect the same warm source
  // as the glaze, with a damped disturbance only after touching the cup.
  const tea={value:new T.Vector3()};
  liquid.onBeforeCompile=s=>{
    s.uniforms.tea=tea;
    s.uniforms.sky={value:m.weather};
    s.uniforms.reed=m.blindHeight;
    s.vertexShader='varying vec2 water;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwater=position.xz;');
    s.fragmentShader='uniform vec3 tea; uniform vec4 sky; uniform float reed; varying vec2 water;\n'+s.fragmentShader.replace(
      '#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float r=length(water);
      float wave=(sin(r*124.-tea.x*15.)+.37*sin(r*213.-tea.x*11.))*tea.y*.039;
      normal=normalize(normal+mat3(viewMatrix)*vec3(water.x,0.,water.y)*wave*9.6);
      float edge=smoothstep(.085,.104,r);
      diffuseColor.rgb*=1.-.59*edge;
      vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      vec3 hit=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec2 slope=ray.xy/max(.12,-ray.z);
      vec2 q=hit.xy+hit.z*slope-vec2(0.,2.17);
      float windowRef=(1.-smoothstep(1.39,1.56,length(q)))*smoothstep(.1,.26,-ray.z);
      vec2 screen=q+vec2(0.,2.17)+.336*slope;
      windowRef*=1.-.72*smoothstep(.81,.95,abs(screen.x))*smoothstep(reed-.08,reed+.08,screen.y);
      totalEmissiveRadiance+=vec3(.14,.205,.27)*sky.x*windowRef
        +vec3(.44,.245,.109)*tea.z*pow(max(dot(ray,normalize(vec3(-1.28,1.51,1.251)-hit)),0.),48.);
      totalEmissiveRadiance+=vec3(.28,.118,.026)*tea.z*edge*smoothstep(-.04,.04,-water.y);
      totalEmissiveRadiance+=vec3(.31,.17,.065)*(.3*sky.x+tea.z)*
        (1.-smoothstep(0.,.0017+fwidth(r),abs(r-.102)));`);
  };
  mesh(cup,turn([[.104,.212],[.1038,.2104],[.103,.209],[.101,.2082],[.097,.208],[0,.208]]),liquid);
  const handle=new T.CatmullRomCurve3([V(-.107,.202,0),V(-.161,.201,0),
    V(-.192,.163,0),V(-.191,.099,0),V(-.154,.06,0),V(-.106,.061,0)]);
  mesh(cup,swatch(new T.TubeGeometry(handle,32,.015,12),m.fixtures,47,39,112,95),glaze);
  cup.rotation.y=.22;
  contact(cup,soft,0,.001,0,.29,.27,.62);
  const hot=liquid.color.clone(),cool=new T.Color(0x421b05);
  return (t,bloom,heat,season)=>{
    tea.value.set(t,bloom,m.lampBounce.value);
    liquid.color.lerpColors(cool,hot,heat);
    // Paler spring green, a lighter summer infusion and red winter tea.
    liquid.color.g*=1.+1.42*season.y+.71*season.z-.18*season.x;
    liquid.color.r*=1.+.21*season.w+.09*season.z-.17*season.y;
    glaze.roughness=.37-.068*Math.min(1,m.lampBounce.value);
  };
}
