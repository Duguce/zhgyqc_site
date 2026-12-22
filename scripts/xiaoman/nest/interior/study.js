import * as T from 'three';
import {V,group,box,ring,post,mesh,branch,batch,contact,glow,surface,PI,sin} from '../core/studio.js';

import {ceramics} from './ceramics.js';
import {cabinet} from './cabinet.js';
import {mini} from '../../workstation/workstation.mjs';
import {finishes,vertexShader,fragmentShader,lettering} from '../../../../assets/xiaoman/nest/rangefinder/optics.js';
import {elementShader} from '../../../../assets/xiaoman/nest/rangefinder/element.js';
import {stationery} from './stationery.js';

// Reuse the QY35 enamel, lens coating and diaphragm programs in this
// renderer. The original inspector works in unscaled millimetres.
function rangefinder(body){
  const sky=new T.Vector4(),light=V(),label=new T.CanvasTexture(lettering());
  label.anisotropy=8;
  const shared={sky:{value:sky},light:{value:light},label:{value:label},pupil:{value:.4375},
    travel:{value:0},clay:{value:false},playback:{value:null},powered:{value:false},
    wheel:{value:0},rings:{value:V()},cap:{value:V()},shine:{value:0}};
  const shader=fragmentShader.replace('/* element */',elementShader)
    .replace('}else if(finish==10 || finish==11){',`
      vec2 lens=axis/20.+lensAxis.xy*.49;
      color+=glow*.23*exp(-74.*dot(lens+vec2(.39,-.32),lens+vec2(.39,-.32)));
      color+=windowColor*.093*band(length(lens-vec2(.14,.31))-.45,.039);
    }else if(finish==10 || finish==11){`);
  const materials=new Map();
  body.traverse(part=>{
    if(!part.isMesh)return;
    const finish=finishes.indexOf(part.material.name);
    if(!materials.has(finish))materials.set(finish,new T.ShaderMaterial({
      vertexShader:vertexShader.replace('vec3(0.,0.,1.) * normalMatrix','normalize(vec3(0.,0.,1.) * normalMatrix)'),
      fragmentShader:shader,uniforms:{...shared,finish:{value:finish}}
    }));
    part.material.dispose();
    part.material=materials.get(finish);
  });
  const skyTarget=new T.Vector4(),keyTarget=V();
  return (e,k)=>{
    sky.lerp(skyTarget.set(e.lamp,e.cold,e.cloud,+!e.night),k);
    light.lerp(keyTarget.set(.94+.14*e.lamp-.33*e.night-.09*e.cloud+.054*e.weights.x,e.light,.2*e.lamp+.038*e.holo),k);
  };
}

function shelving(scene,m,soft){
  const shelf=cabinet(scene,m);
  for(const x of [-.41,.41])box(shelf,m.oak,x,2.711,0,.06,.24,.128);
  const blade=group(shelf,0,2.805,0,'sword');
  branch(blade,m.tile,[-.75,0,0],[.342,0,0],.029,.051,12);
  for(const x of [-.744,-.47,.134,.329,.65])
    branch(blade,m.gold,[x,0,0],[x+.037,0,0],.053,.053,12);
  box(blade,m.gold,.363,0,0,.045,.222,.09,.018);
  branch(blade,m.rug,[.37,0,0],[.67,0,0],.034,.034);
  branch(blade,m.rug,[.673,0,0],[.673,-.31,.21],.006,.027);
  batch(shelf);
  const alcove=group(scene,-2.74,0,.52,'decor');
  // Thin rails and joined legs leave the floor visible beneath the pine.
  box(alcove,m.wood,0,.85,0,1.44,.08,.63,.016);
  box(alcove,m.oak,0,.794,0,1.37,.04,.57,.009);
  for(const s of [-1,1]){
    for(const a of [-1,1]){
      box(alcove,m.wood,s*.59,.39,a*.222,.078,.78,.078,.008);
      box(alcove,m.brass,s*.59,.03,a*.222,.08,.06,.08,.005);
      contact(alcove,soft,s*.59,.005,a*.222,.43,.41);
    }
    box(alcove,m.wood,0,.738,s*.224,1.19,.085,.042,.008);
    box(alcove,m.oak,s*.59,.22,0,.049,.052,.44,.006);
    box(alcove,m.wood,s*.59,.728,0,.067,.093,.46,.008);
  }
  box(alcove,m.oak,0,.195,-.22,1.19,.053,.054,.006);
  // Shallow oval celadon bowl. The roots sit below the rolled lip and
  // the back of the crown clears the wall when seen from the bridge.
  const stoneware=surface(0x597475,{map:m.wall.map,roughness:.38,bumpMap:m.wall.map,bumpScale:.002});
  const profile=[[0,0],[.18,0],[.18,.022],[.204,.028],[.227,.047],[.256,.143],
    [.267,.151],[.267,.168],[.262,.175],[.242,.175],[.243,.157],[.216,.114],[0,.114]];
  const bowl=mesh(alcove,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64),stoneware,0,.89,0);
  bowl.scale.x=1.56;
  post(alcove,m.oak,0,1.027,0,.242,.219,.04,48).scale.x=1.56;
  contact(alcove,soft,0,.893,0,1.09,.66);
  ring(alcove,m.brass,0,1.041,0,.264,.0025,true).scale.x=1.56;
  const tree=new T.PlaneGeometry(1,1,38,38);
  const {position,uv}=tree.attributes;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i)-.32,v=uv.getY(i);
    const depth=.139*sin(v*11+u*8)*sin(v*PI)+.077*sin(16*u)*v;
    position.setXYZ(i,1.29*u,.987+v*1.48,depth);
  }
  const pine=mesh(alcove,tree,m.pine);
  pine.rotation.y=.245;
  pine.renderOrder=-1;
  batch(alcove);
  const scroll=hangingScroll(scene,m),drift={value:0};
  m.pine.onBeforeCompile=s=>{
    s.uniforms.drift=drift;
    s.vertexShader='uniform float drift;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.x+=drift*uv.y*uv.y*(.72+.28*sin(uv.x*15.+uv.y*7.));`);
  };
  contact(scene,soft,-2.74,.014,.58,2,1.23);
  contact(scene,soft,2.63,.014,.58,2.83,1.43);
  for(const x of [1.88,3.38])contact(scene,soft,x,.014,.74,.59,.43);
  return (t,e)=>{
    drift.value=e.daylight.flutter.value.x*1.12;
    const angle=.0021*(.21+Math.abs(e.gust))*sin(1.27*t-.38);
    scroll.rotation.set(angle,-PI/2,0,"YXZ");
    scroll.position.x=4.239+.86*sin(angle);
  };
}

// Shen Zhou, Twelve Views of Tiger Hill, Suzhou, leaf 1 (CMA 1964.371.1).
// Preserve the entire sheet, seal and margins in a single curved surface.
function hangingScroll(scene,m){
  const mount=group(scene,4.239,1.737,3.18,'decor');
  mount.rotation.y=-PI/2;
  const map=m.scroll,halfHeight=.69,halfWidth=halfHeight*map.image.width/map.image.height;
  const wash=surface(0xffffff,{map,roughness:.97});
  wash.onBeforeCompile=shader=>{
    shader.uniforms.weave={value:m.doorPaper.normalMap};
    shader.uniforms.printSize={value:new T.Vector2(halfWidth,halfHeight)};
    shader.fragmentShader='uniform sampler2D weave; uniform vec2 printSize;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 xy=(vMapUv-.5)*vec2(2.06,1.72)-vec2(0.,.018);
      vec2 edge=abs(xy)-printSize;
      vec2 imageUv=xy/(2.*printSize)+.5;
      vec3 painting=texture2D(map,imageUv).rgb;
      float tooth=texture2D(weave,vMapUv*vec2(3.,2.)).b-.5;
      float rim=max(edge.x,edge.y);
      float width=max(fwidth(rim),.0006);
      vec3 silk=vec3(.103,.125,.101)*(1.+.63*tooth);
      float piping=1.-smoothstep(.002,.002+width,abs(rim-.048));
      silk=mix(silk,vec3(.45,.277,.102),piping);
      vec3 lining=mix(vec3(.68,.557,.377)*(1.+.13*tooth),silk,smoothstep(.031,.031+width,rim));
      float roll=smoothstep(.75,.862,abs(xy.y+.018));
      diffuseColor.rgb=mix(painting,lining,smoothstep(-width,width,rim))*(1.-.29*roll);`);
  };
  const sheet=new T.PlaneGeometry(2.06,1.72,1,32);
  const pos=sheet.attributes.position;
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i);
    pos.setZ(i,.009*sin(h*PI/.86)+.016*Math.exp((Math.abs(h)-.86)*32));
  }
  sheet.computeVertexNormals();
  mesh(mount,sheet,wash);
  for(const s of [-1,1]){
    const r=s<0?.031:.019;
    branch(mount,m.oak,[-1.063,s*.86,0],[1.063,s*.86,0],r,r,24);
    branch(mount,m.brass,[s*.897,.873,0],[s*.71,1.162,-.066],.004,.004);
    box(mount,m.brass,s*.71,1.162,-.066,.034,.033,.111,.004);
    branch(mount,m.brass,[s*1.06,-.86,0],[s*1.083,-.86,0],.033,.033,18);
    branch(mount,m.oak,[s*1.083,-.86,0],[s*1.124,-.86,0],.031,.025,18);
  }
  batch(mount);return mount;
}

// Bake the footprint into the leather's own fragment pass. A translucent
// quad at exactly the mat height competes with it in the depth buffer.
function deskMat(m,soft,pool,onDesk){
  const mat=m.finish(m.pad.clone(),'nap',.45,.25);
  const finish=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=>'leather-lamplight';
  mat.onBeforeCompile=shader=>{
    finish(shader);
    shader.uniforms.pool=pool;
    shader.uniforms.falloff={value:soft};
    shader.uniforms.onDesk=onDesk;
    shader.fragmentShader=`uniform float pool,onDesk; uniform sampler2D falloff;
      float contactPatch(vec2 p,vec2 halfSize,float bevel){
        vec2 d=abs(p)-halfSize+bevel;
        return 1.-smoothstep(-.009,.041,length(max(d,0.))+min(max(d.x,d.y),0.)-bevel);
      }
    `+
      shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec2 p=housePos.xz-vec2(0.,1.67);
        vec2 body=mat2(.978,.208,-.208,.978)*(p-vec2(1.159,.274));
        vec2 miniBody=mat2(.9945,.105,-.105,.9945)*(p+vec2(.802,.367));
        float shade=contactPatch(miniBody,vec2(.171),.051)
          +contactPatch(p-vec2(-.794,.235),vec2(.222,.328),.026)
          +contactPatch(p-vec2(0.,.237),vec2(.477,.342),.036)
          +onDesk*contactPatch(body,vec2(.23,.079),.021);
        float poolLight=windowLight(housePos)*max(0.,upNormal.y);
        totalEmissiveRadiance+=diffuseColor.rgb*.38*sunTint()*poolLight;
        vec3 reflected=reflect(normalize(housePos-cameraPosition),vec3(0.,1.,0.));
        vec2 pane=housePos.xy+reflected.xy*housePos.z/max(.05,-reflected.z)-vec2(0.,2.17);
        float sky=(1.-smoothstep(.42,1.95,length(pane)))*smoothstep(.1,.52,-reflected.z);
        vec3 bulb=normalize(vec3(-1.28,1.51,1.251)-housePos);
        totalEmissiveRadiance+=max(0.,upNormal.y)*(vec3(.019,.028,.038)*sky*climate.x
          +vec3(.23,.124,.041)*pool*pow(max(dot(reflected,bulb),0.),14.));`
      ).replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
        vec2 lampUV=(housePos.xz-vec2(-1.12,1.51))/vec2(1.47,1.01)+.5;
        float glow=texture2D(falloff,lampUV).a*max(0.,upNormal.y);
        gl_FragColor.rgb+=vec3(1.,.706,.329)*glow*pool;
        gl_FragColor.rgb*=1.-.29*shade;`);
  };
  return mat;
}

export function study(scene,m,soft,qy){
  const stir=shelving(scene,m,soft);
  const desk=group(scene,0,0,1.67,'desk');
  contact(desk,soft,0,.015,0,5.2,2.98,.49);
  for(const s of [-1,1]){
    for(const a of [-1,1]){
      box(desk,m.wood,1.412*s,.383,.551*a,.152,.742,.152,.013);
      for(const h of [.061,.107,.705])box(desk,m.brass,1.412*s,h,.551*a,.16,.02,.16);
      contact(desk,soft,1.412*s,.017,.551*a,.61,.52,.74);
      contact(desk,soft,1.412*s,.016,.551*a,.322,.33,.91);
    }
    box(desk,m.oak,1.412*s,.215,0,.083,.09,1.04);
    box(desk,m.wood,0,.689,.552*s,2.674,.13,.117,.012);
    box(desk,m.gold,0,.682,.612*s,2.67,.012,.005);
  }
  box(desk,m.wood,0,.822,0,3.32,.076,1.449,.017);
  const pool={value:0},onDesk={value:1};
  box(desk,deskMat(m,soft,pool,onDesk),0,.866,0,3.1,.012,1.26,.006);
  for(const s of [-1,1]){
    box(desk,m.brass,0,.872,.616*s,3.075,.002,.004);
    box(desk,m.brass,1.536*s,.872,0,.004,.002,1.232);
  }
  const prop=(name,x,z,w,d)=>{
    const holder=group(desk,x,.872,z,name);
    contact(holder,soft,0,.0007,0,w,d,.82);
    return holder;
  };
  // A rounded lip and a narrow dark reveal sit below the leather mat.
  box(desk,m.oak,0,.768,0,3.325,.028,1.454,.01);
  box(desk,m.brass,0,.783,0,3.315,.002,1.444,.001);
  const lamp=prop('lamp',-1.28,-.419,.73,.71);
  post(lamp,m.brass,0,.022,0,.193,.196,.044,64);
  ring(lamp,m.gold,0,.04,0,.192,.004,true);
  ring(lamp,m.oak,0,.006,0,.196,.004,true);
  post(lamp,m.gold,.134,.059,.012,.026,.028,.031,32);
  ring(lamp,m.brass,.134,.073,.012,.023,.002,true);
  ring(lamp,m.brass,0,.106,0,.027,.005,true);
  post(lamp,m.gold,0,.071,0,.041,.092,.054);
  post(lamp,m.gold,0,.312,0,.021,.029,.5);
  const silk=surface(0xffe3b8,{map:m.wall.map,emissiveMap:m.wall.map,
    emissive:0xffb550,roughness:.98});
  silk.onBeforeCompile=s=>{
    s.uniforms.weave={value:m.doorPaper.normalMap};
    s.fragmentShader='uniform sampler2D weave;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float thread=texture2D(weave,vMapUv*vec2(3.2,.94)).b-.5;
      float glow=1.-smoothstep(.12,.52,abs(vMapUv.y-.45));
      diffuseColor.rgb*=1.+.34*thread;
      totalEmissiveRadiance*=(.71+.39*glow)*(1.+.41*thread);`);
  };
  post(lamp,silk,0,.696,0,.183,.252,.396,64);
  for(const [y,r] of [[.493,.256],[.516,.251],[.877,.188],[.901,.188]])
    ring(lamp,m.brass,0,y,0,r,.008,true);
  for(let i=0;i<12;i++){
    const a=i*PI/6,x=Math.cos(a),z=sin(a);
    branch(lamp,m.wood,[.252*x,.51,.252*z],[.185*x,.89,.185*z],.004,.004);
  }
  const halo=glow(lamp,soft,0,.64,.05,1.55,.44);
  const light=new T.PointLight(0xffb559,1,3.8);
  light.position.set(.12,.59,.15);lamp.add(light);
  const cupStand=prop('cup',-1.222,.418,.53,.5);
  const steam=[];
  for(let i=0;i<6;i++){
    const wisp=glow(cupStand,soft,0,.219,0,.1,.21);
    wisp.material.color.set(0xffead3);steam.push(wisp);
  }
  const mac=prop('mac',-.802,-.367,.58,.54);
  // Keep the contact patch in metres while the chassis uses millimetres.
  const chassis=group(mac);
  chassis.scale.setScalar(.0027);mini(chassis);
  // Only the room chassis uses the writing lamp's reflection. Keep
  // the shared workstation materials unchanged for other renderers.
  for(const part of chassis.children){
    if(part.material?.color.getHex()!==0xb5bbc2)continue;
    const original=part.material;
    const skin=part.material=original.clone();
    skin.onBeforeCompile=s=>{
      original.onBeforeCompile(s);
      s.uniforms.lampPool=m.lampBounce;
      s.fragmentShader='uniform float lampPool;\n'+s.fragmentShader.replace(
        '#include <opaque_fragment>',`float fade=1.-smoothstep(1.,6.,length(fwidth(mill)));
        float polish=texture2D(etch,mill.xz*.003+mill.y*.002).b-.5;
        outgoingLight*=1.+.13*polish*fade;
        outgoingLight+=lampPool*vec3(.092,.048,.016)*smoothstep(-26.,62.,-mill.x);
        #include <opaque_fragment>`);
      s.uniforms.etch={value:m.brass.normalMap};
      s.fragmentShader='uniform sampler2D etch;\n'+s.fragmentShader;
    };
  }
  const holo=new T.PointLight(0x7bdfff,0,2.4);
  holo.position.y=.42;mac.add(holo);
  const {book,tint,tab,sweep}=stationery(prop,m);
  const camera=prop('camera',1.159,.274,.865,.603);
  qy.scale.setScalar(.0036);
  const bounds=new T.Box3().setFromObject(qy);
  qy.position.y-=bounds.min.y;
  const optics=rangefinder(qy);
  camera.rotation.y=-.21;camera.add(qy);
  const infusion=ceramics(cupStand,m,soft);
  batch(desk);
  desk.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=true});
  const bookmark=mesh(book,new T.PlaneGeometry(.205,.129),
    new T.MeshBasicMaterial({map:m.feather,transparent:true,depthWrite:false}),.211,.074,.076);
  bookmark.name='PageBookmark';
  bookmark.rotation.x=-PI/2;bookmark.visible=false;
  const photo=group(desk,.789,.8745,.154,'print');
  photo.rotation.y=.157;
  box(photo,m.paper,0,0,0,.235,.005,.224);
  const print=mesh(photo,new T.PlaneGeometry(.219,.18),surface(0xffffff),0,.003,-.011);
  print.rotation.x=-PI/2;photo.visible=false;
  let last;
  function remember({snapshot,reading}){
    bookmark.visible=!!reading;
    bookmark.position.x=.178+.138*(reading?.progress||0);
    bookmark.rotation.y=.033;
    bookmark.position.y=.073-.033*(bookmark.position.x-.11);
    if(snapshot?.src===last)return;
    last=snapshot?.src;
    photo.visible=false;
    if(!last){
      print.material.map?.dispose();print.material.map=null;
      return;
    }
    const request=last;
    new T.TextureLoader().load(last,map=>{
      if(last!==request){map.dispose();return}
      map.colorSpace=T.SRGBColorSpace;
      const ratio=map.image.width/map.image.height/(.219/.18);
      map.repeat.set(Math.min(1,1/ratio),Math.min(1,ratio));
      map.offset.set((1-map.repeat.x)/2,(1-map.repeat.y)/2);
      print.material.map?.dispose();print.material.map=map;
      print.material.needsUpdate=true;photo.visible=true;
    });
  }
  let steep=0,heat=1;
  const amber=new T.Color(0xffb559),midwinter=new T.Color(0xff9e47);
  return {mac:chassis,camera,bookmark,table:desk,cupStand,props:[lamp,mac],remember,
    tea(){steep=1.8;heat=1},
    sheen(){sweep.value=0},
    saved(value){tab.visible=value},
    update(dt,t,e){
      sweep.value=e.paused?1:Math.min(1,sweep.value+dt/.8);
      holo.intensity+=(e.holo*.65-holo.intensity)*(1-Math.exp(-dt*3));
      const k=1-Math.exp(-dt*5);
      optics(e,k);tint(e,k,t);stir(t,e);
      if(!e.paused&&dt<1)heat*=Math.exp(-dt*(.009+.004*e.cold));
      light.color.lerp(e.solstice?midwinter:amber,k);
      onDesk.value=+camera.visible;
      steep=Math.max(0,steep-dt);
      const bloom=e.paused?0:sin(PI*steep/1.8);
      infusion(t,bloom,heat);
      light.intensity+=(1.09*e.lamp-light.intensity)*k;
      silk.emissiveIntensity+=(e.lamp*1.02-silk.emissiveIntensity)*k;
      m.lampBounce.value=light.intensity*(.46+.54*m.weather.y);
      halo.material.opacity=light.intensity*.29;
      pool.value+=(light.intensity*(e.night?.39:.17)-pool.value)*k;
      for(const [i,s] of steam.entries()){
        const u=(t*.61+i/6)%1;
        s.position.set(.037*sin(6*u+t+i),.216+.307*u,.036*sin(3*u+i));
        s.scale.set(.041+u*.107+bloom*.055,.157+u*.19+bloom*.12,1);
        s.material.opacity=(1-u)*(.175*heat+.31*bloom);
      }
    }
  };
}
