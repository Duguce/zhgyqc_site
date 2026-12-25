import * as T from 'three';
import {V,group,box,ring,post,mesh,branch,batch,contact,floorShadows,glow,surface,PI,sin} from '../core/studio.js';

import {vapour} from './vapour.js';
import {dressTimber,polished} from '../materials/timber.js';
import {doorZ} from '../architecture/grid.js';
import {ceramics} from './ceramics.js';
import {penjing} from './penjing.js';
import {cabinet} from './cabinet.js';
import {mini} from '../../workstation/workstation.mjs';

import {stationery} from './stationery.js';

// Reuse the QY35 enamel, lens coating and diaphragm programs in this
// renderer. The original inspector works in unscaled millimetres.
function rangefinder(body,{finishes,vertexShader,fragmentShader,lettering},{elementShader}){
  const sky=new T.Vector4(),light=V(),label=new T.CanvasTexture(lettering());
  label.anisotropy=8;
  const shared={sky:{value:sky},light:{value:light},label:{value:label},pupil:{value:.4375},
    travel:{value:0},clay:{value:false},playback:{value:null},powered:{value:false},
    wheel:{value:0},rings:{value:V()},cap:{value:V()},shine:{value:0}};
  const shader=fragmentShader.replace('/* element */',elementShader)
    .replace('}else if(finish==10 || finish==11){',`
      vec2 lens=axis/20.+lensAxis.xy*.49;
      color+=glow*.23*exp(-74.*dot(lens+vec2(.39,-.32),lens+vec2(.39,-.32)));
      float arc=length(lens-vec2(.14,.31))-.45;
      color+=windowColor*.093*band(arc,.039+fwidth(arc)*.35)*(.48+.52*day);
    }else if(finish==10 || finish==11){`)
    .replace('gl_FragColor=vec4(color*light.x',`
      float grip=band(p.x+48.,17.)*band(p.y+6.,36.);
      if(finish==2)color+=grip*(.018+.044*rim+.027*glow);
      if(finish==0||finish==4)color+=grip*gold*(.048+.11*fresnel);
      gl_FragColor=vec4(color*light.x`);
  // Only the copy resting on the desk is rigid. All parts of its GLB
  // share millimetre coordinates. Pass the original optical finish per
  // face so the dials and glass can share one draw without interpolation.
  const shell=new T.ShaderMaterial({
    vertexShader:'attribute float metalId; flat out int finish;\n'+vertexShader
      .replace('local = position;', 'finish=int(metalId); local = position;')
      .replace('vec3(0.,0.,1.) * normalMatrix','normalize(vec3(0.,0.,1.) * normalMatrix)'),
    fragmentShader:shader.replace('uniform int finish;', 'flat in int finish;'),
    uniforms:shared
  });
  body.traverse(part=>{
    if(!part.isMesh)return;
    const finish=finishes.indexOf(part.material.name);
    if(finish<0)throw Error('Unknown camera finish');
    const ids=new Uint8Array(part.geometry.attributes.position.count).fill(finish);
    part.geometry.setAttribute('metalId',new T.BufferAttribute(ids,1));
    part.material.dispose();
    part.material=shell;
  });
  batch(body.children[0]);
  const skyTarget=new T.Vector4(),keyTarget=V();
  return (e,k)=>{
    sky.lerp(skyTarget.set(e.lamp,e.cold,e.cloud,+!e.night),k);
    light.lerp(keyTarget.set(.94+.14*e.lamp-.33*e.night-.09*e.cloud+.054*e.weights.x,e.light,.2*e.lamp+.038*e.holo),k);
  };
}

function shelving(scene,m,soft){
  const shelf=cabinet(scene,m,soft);
  const alcove=group(scene,-2.74,0,.52,'decor');
  const shadows=[[-2.74,.014,.58,2,1.23],[2.63,.014,.58,2.83,1.43]];
  // Thin rails and joined legs leave the floor visible beneath the pine.
  box(alcove,m.wood,0,.85,0,1.44,.08,.63,.016);
  box(alcove,m.oak,0,.794,0,1.37,.04,.57,.009);
  for(const s of [-1,1]){
    for(const a of [-1,1]){
      box(alcove,m.wood,s*.59,.39,a*.222,.078,.78,.078,.008);
      box(alcove,m.brass,s*.59,.03,a*.222,.08,.06,.08,.005);
      shadows.push([alcove.position.x+s*.59,.005,alcove.position.z+a*.222,.43,.41]);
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
  const drift=penjing(alcove,m.pine);
  dressTimber(alcove);
  batch(alcove);
  const scroll=hangingScroll(scene,m);
  for(const x of [1.88,3.38])shadows.push([x,.014,.74,.59,.43]);
  floorShadows(scene,soft,shadows);
  return {shelves:[shelf,alcove],stir(t,e){
    drift.value=e.daylight.flutter.value.x*1.12;
    const angle=.0034*(.21+Math.abs(e.gust))*sin(1.27*t-.38)+.07*drift.value;
    scroll.rotation.x=T.MathUtils.clamp(angle,-.012,.012);
  }};
}

// Shen Zhou, Twelve Views of Tiger Hill, Suzhou, leaf 1 (CMA 1964.371.1).
// Preserve the entire sheet, seal and margins in a single curved surface.
function hangingScroll(scene,m){
  // Suspend the whole mount from the two hooks on the lintel. Even at
  // the wind stop the roller clears the plaster and both side posts.
  const hooks=group(scene,4.238,2.952,doorZ,'decor');
  hooks.rotation.set(0,-PI/2,0,'YXZ');
  hooks.scale.setScalar(.68);
  const mount=group(hooks,0,-1.694,-.155);
  mount.name='Hanging scroll';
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
      painting*=1.+.09*tooth;
      float rim=max(edge.x,edge.y);
      float width=max(fwidth(rim),.0006);
      vec3 silk=vec3(.103,.125,.101)*(1.+.75*tooth);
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
    pos.setZ(i,.008*sin(h*PI/.86)+(.017-.006*h)*Math.exp((Math.abs(h)-.86)*36));
  }
  sheet.computeVertexNormals();
  mesh(mount,sheet,wash);
  for(const s of [-1,1]){
    const r=s<0?.031:.019;
    branch(mount,m.oak,[-1.063,s*.86,0],[1.063,s*.86,0],r,r,24);
    branch(mount,m.brass,[s*.897,.873,0],[s*.71,1.694,.155],.004,.004);
    box(mount,m.brass,s*.71,1.694,.155,.034,.033,.111,.004);
    branch(mount,m.brass,[s*1.06,-.86,0],[s*1.083,-.86,0],.033,.033,18);
    branch(mount,m.oak,[s*1.083,-.86,0],[s*1.124,-.86,0],.031,.025,18);
  }
  dressTimber(mount);
  batch(mount);return hooks;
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
        // Invert each prop's yaw in the XZ plane. The mini rests on its
        // round foot while the lens overhangs the camera's bottom plate.
        vec2 body=mat2(.978,-.208,.208,.978)*(p-vec2(1.159,.274));
        vec2 miniBody=mat2(.9945,-.105,.105,.9945)*(p+vec2(.802,.367));
        float mount=contactPatch(body,vec2(.216,.062),.032);
        float lens=contactPatch(body-vec2(.036,.109),vec2(.081,.056),.035);
        float shade=.61*contactPatch(miniBody,vec2(.171),.051)
          +.59*(1.-smoothstep(.148,.167,length(miniBody)))
          +contactPatch(p-vec2(-.794,.235),vec2(.222,.328),.026)
          +contactPatch(p-vec2(0.,.237),vec2(.477,.342),.036)
          +contactPatch(mat2(.995,-.1,.1,.995)*(p-vec2(.777,-.31)),vec2(.301,.129),.011)
          +1.-smoothstep(.148,.179,length(p-vec2(-1.222,.418)))
          +1.-smoothstep(.181,.218,length(p-vec2(-1.28,-.419)))
          +onDesk*max(mount,.78*lens);
        // Recessed saddle stitches, averaged into the seam at a distance.
        vec2 hem=vec2(1.532,.612)-abs(p);
        float aa=length(fwidth(p));
        // The compressed strip just outside a footprint catches warmer
        // light than the nap. The burnished palm rest stays by the pen.
        float palm=1.-smoothstep(.04,.23,length((p-vec2(.74,.48))*vec2(.68,1.)));
        float buff=palm+.82*shade*(1.-min(1.,shade));
        diffuseColor.rgb*=1.+vec3(.12,.052,.026)*buff;
        float thread=1.-smoothstep(.001,.002+aa,abs(min(hem.x,hem.y)));
        float dash=cos(340.*(hem.x<hem.y?p.y:p.x));
        totalEmissiveRadiance+=vec3(.19,.109,.044)*thread*(.65+.5*dash*
          (1.-smoothstep(.003,.011,aa)))*(.29+.71*climate.x)/(1.+130.*aa);
        float poolLight=windowLight(housePos)*max(0.,upNormal.y);
        totalEmissiveRadiance+=diffuseColor.rgb*(.62*sunTint()*poolLight
          +windowWash(housePos)*max(0.,upNormal.y)*(.69-.38*shade));
        vec3 reflected=reflect(normalize(housePos-cameraPosition),vec3(0.,1.,0.));
        vec2 pane=housePos.xy+reflected.xy*housePos.z/max(.05,-reflected.z)-vec2(0.,2.17);
        float sky=(1.-smoothstep(.42,1.95,length(pane)))*smoothstep(.1,.52,-reflected.z)
          *(1.-.72*reedShade(pane+vec2(0.,2.17)+reflected.xy*.336/max(.05,-reflected.z),.18));
        vec3 bulb=normalize(vec3(-1.28,1.51,1.251)-housePos);
        totalEmissiveRadiance+=max(0.,upNormal.y)*(vec3(.026,.039,.059)*sky*climate.x
          +vec3(.23,.124,.041)*pool*pow(max(dot(reflected,bulb),0.),14.))*(1.+.4*buff);`
      ).replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
        vec2 lampUV=(housePos.xz-vec2(-1.12,1.51))/vec2(1.47,1.01)+.5;
        float glow=texture2D(falloff,lampUV).a*max(0.,upNormal.y);
        gl_FragColor.rgb+=vec3(1.,.706,.329)*glow*pool;
        gl_FragColor.rgb*=1.-.37*shade;`);
  };
  return mat;
}

export function study(scene,m,soft,qy,glass,mechanics){
  const {shelves,stir}=shelving(scene,m,soft);
  const desk=group(scene,0,0,1.67,'desk');
  const shadows=[[0,.015,0,5.2,2.98,.49]];
  for(const s of [-1,1]){
    for(const a of [-1,1]){
      box(desk,m.wood,1.412*s,.395,.551*a,.152,.766,.152,.011);
      box(desk,m.brass,1.412*s,.027,.551*a,.155,.03,.155);
      shadows.push([1.412*s,.017,.551*a,.61,.52,.74],[1.412*s,.016,.551*a,.322,.33,.91]);
    }
    box(desk,m.oak,1.412*s,.215,0,.083,.084,1.04,.006);
    // A continuous curved apron flares into each leg. The upper edge
    // stays level to carry the rebated lip of the writing surface.
    const apron=new T.BoxGeometry(2.674,.11,.104,48,2,1);
    const pos=apron.attributes.position;
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i);
      pos.setY(i,y-(.055-y)*.83*(pos.getX(i)/1.337)**14);
      if(y===0)pos.setZ(i,pos.getZ(i)*1.067);
    }
    apron.computeVertexNormals();
    mesh(desk,apron,m.wood,0,.723,.551*s);
  }
  floorShadows(desk,soft,shadows);
  polished(box(desk,m.wood,0,.829,0,3.32,.062,1.449,.014));
  const pool={value:0},onDesk={value:1};
  box(desk,deskMat(m,soft,pool,onDesk),0,.866,0,3.1,.012,1.26,.006);
  const prop=(name,x,z,w,d)=>{
    const holder=group(desk,x,.872,z,name);
    contact(holder,soft,0,.0007,0,w,d,.82);
    return holder;
  };
  // A rounded lip and a narrow dark reveal sit below the leather mat.
  box(desk,m.oak,0,.788,0,3.273,.02,1.402,.006);
  const lamp=prop('lamp',-1.28,-.419,.73,.71);
  // A rolled rim and a recessed shoulder catch the same brass finish
  // as the turned stem. Keep the base flush with the writing surface.
  mesh(lamp,new T.LatheGeometry([[0,0],[.194,0],[.196,.006],[.196,.032],
    [.192,.04],[.182,.044],[0,.044]].map(p=>new T.Vector2(...p)),64),m.brass,0,0,0);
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
      float rib=1.-smoothstep(.0,.135,abs(fract(vMapUv.x*12.+.5)-.5));
      rib*=1.-smoothstep(.3,.92,abs(dot(normal,viewMatrix[1].xyz)));
      diffuseColor.rgb*=1.+.46*thread-.13*rib;
      totalEmissiveRadiance*=(.66+.46*glow)*(1.+.5*thread-.26*rib);`);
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
  const steam=vapour(cupStand,0,.209,0,.322);
  // Keep the plume under the next shelf, above the pierced lid.
  const smoke=vapour(scene,2.548,1.466,.754,.142,true);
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
      s.fragmentShader='uniform float lampPool;\n'+s.fragmentShader.replace('.12*dust',
        '.06+.12*(dust-.5)*(1.-smoothstep(.09,.36,length(fwidth(mill))))').replace(
        '#include <opaque_fragment>',`float fade=1.-smoothstep(1.,6.,length(fwidth(mill)));
        float polish=texture2D(etch,mill.xz*.003+mill.y*.002).b-.5;
        outgoingLight*=1.+.19*polish*fade+.09*smoothstep(20.9,22.5,abs(mill.y));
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
  const optics=rangefinder(qy,glass,mechanics);
  camera.rotation.y=-.21;camera.add(qy);
  const infusion=ceramics(cupStand,m,soft);
  dressTimber(desk);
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
    bookmark.position.y=.074-.029*(bookmark.position.x-.11);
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
    },undefined,()=>{if(last===request)last=undefined});
  }
  let steep=0,heat=1;
  const thread=new T.Color(),wheat=new T.Color(0xffd297),plum=new T.Color(0xe9c0bf);
  const amber=new T.Color(0xffb559),midwinter=new T.Color(0xff9e47);
  return {shelves,mac:chassis,camera,bookmark,table:desk,cupStand,props:[lamp,mac],remember,
    tea(){steep=1.8;heat=1},
    cool(age,cold){heat=Math.exp(-age*(.009+.004*cold))},
    sheen(){sweep.value=0},
    saved(value){tab.visible=value},
    update(dt,t,e){
      sweep.value=e.paused?1:Math.min(1,sweep.value+dt/.8);
      holo.intensity+=(e.holo*.65-holo.intensity)*(1-Math.exp(-dt*3));
      const k=1-Math.exp(-dt*5);
      optics(e,k);tint(e,k,t);stir(t,e);
      if(!e.paused&&dt<1)heat*=Math.exp(-dt*(.009+.004*e.cold));
      // A silk marker changes dye with the calendar. Keep the journal
      // itself neutral, especially under the amber reading lamp.
      thread.setHex(0x90ddd6).lerp(wheat,e.weights.w).lerp(plum,e.weights.x);
      tab.material.color.lerp(thread,k);
      light.color.lerp(e.solstice?midwinter:amber,k);
      onDesk.value=+camera.visible;
      steep=Math.max(0,steep-dt);
      const bloom=e.paused?0:sin(PI*steep/1.8);
      infusion(t,bloom,heat,e.weights);
      light.intensity+=(1.09*e.lamp-light.intensity)*k;
      silk.emissiveIntensity+=(e.lamp*1.02-silk.emissiveIntensity)*k;
      m.lampBounce.value=light.intensity*(.46+.54*m.weather.y);
      halo.material.opacity=light.intensity*.29;
      pool.value+=(light.intensity*(e.night?.39:.17)-pool.value)*k;
      steam(t,e,heat,bloom);
      smoke(t,e);
    }
  };
}
