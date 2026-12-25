import * as T from 'three';
import {mesh,branch,box,PI} from '../core/studio.js';

// Rectify the illustrated tablet display onto a flat glass surface. The
// brass lip, port and speakers remain solid when viewed across the mat.
function tablet(prop,m){
  const pad=prop('papers',-.794,.235,.66,.89);
  const shell=new T.Shape();
  shell.moveTo(-.194,-.328);
  shell.lineTo(.194,-.328);shell.quadraticCurveTo(.222,-.328,.222,-.30);
  shell.lineTo(.222,.30);shell.quadraticCurveTo(.222,.328,.194,.328);
  shell.lineTo(-.194,.328);shell.quadraticCurveTo(-.222,.328,-.222,.30);
  shell.lineTo(-.222,-.30);shell.quadraticCurveTo(-.222,-.328,-.194,-.328);
  const frame=new T.ExtrudeGeometry(shell,{depth:.016,bevelSize:.003,bevelThickness:.003,bevelSegments:3});
  frame.rotateX(-PI/2);
  mesh(pad,frame,m.brass,0,.003,0);
  const glass=new T.ShapeGeometry(shell);
  const {position,uv}=glass.attributes;
  for(let i=0;i<uv.count;i++){
    const u=position.getX(i)/.444+.5,v=.5-position.getY(i)/.656;
    uv.setXY(i,T.MathUtils.lerp(544-33*v,822,u)/2172,1-(285+249*v)/724);
  }
  const face=new T.MeshBasicMaterial({map:m.surface});
  const sweep={value:1};
  face.onBeforeCompile=shader=>{
    shader.uniforms.sweep=sweep;
    shader.fragmentShader='uniform float sweep;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      float across=(vMapUv.x-.235)*6.9+.9*(vMapUv.y-.26);
      float band=1.-smoothstep(.0,.19,abs(across-mix(-.2,1.53,sweep)));
      diffuseColor.rgb+=vec3(.12,.18,.21)*band*sin(3.14159*sweep);`);
  };
  mesh(pad,glass,face,0,.0225,0).rotation.x=-PI/2;
  box(pad,m.dark,0,.011,.331,.033,.007,.002,.001);
  for(const s of [-1,1])for(let i=0;i<11;i++)
    box(pad,m.dark,s*(.078+.007*i),.011,.331,.003,.005,.002);
  const flag=new T.Shape([[-.012,0],[.012,0],[.012,-.06],[0,-.046],[-.012,-.06]]
    .map(([x,y])=>new T.Vector2(x,y)));
  const tab=mesh(pad,new T.ShapeGeometry(flag),new T.MeshBasicMaterial({color:0x90ddd6}),0,.023,-.316);
  tab.rotation.x=-PI/2;
  tab.visible=false;
  return {tab,face,sweep};
}

// Author coordinates on the classic 2172 × 724 surface. Keep the original
// ink, wax, brass and fabric together in one mipmapped texture. Undo the
// painted foreshortening once, before projecting into the room.
export function stationery(prop,m){
  const ink=new T.MeshBasicMaterial({map:m.surface,side:T.DoubleSide});
  const breeze={value:new T.Vector2()},deskShade={value:new T.Vector4()};
  // The last folios and the exposed page block lift together. Keep the
  // binding's lower edge fixed even under a strong draft.
  const draft='uniform vec2 breeze;\n';
  const corner=`
      transformed.y+=(.005+breeze.y)*step(.02,position.y)*
        smoothstep(.258,.433,position.x)*(1.-smoothstep(-.224,-.037,position.z));`;
  ink.onBeforeCompile=s=>{
    s.uniforms.breeze=breeze;
    s.uniforms.deskShade=deskShade;
    s.uniforms.warm=m.lampBounce;
    s.vertexShader='varying vec2 paperPos;\n'+draft+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 sheet=uv*vec2(2172.,-724.)+vec2(0.,724.);
      float loose=smoothstep(605.,651.,sheet.y);
      transformed.x+=breeze.x*loose;
      transformed.z+=breeze.x*.37*loose+breeze.y*loose*loose;
      ${corner}
      paperPos=(modelMatrix*vec4(transformed,1.)).xz;`);
    s.uniforms.stock={value:m.doorPaper.normalMap};
    s.fragmentShader='uniform float warm; uniform sampler2D stock; uniform vec4 deskShade; varying vec2 paperPos;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 pixel=vMapUv*vec2(2172.,-724.)+vec2(0.,724.);
      float tooth=texture2D(stock,vMapUv*vec2(13.,4.)).b-.5;
      float paper=1.-smoothstep(1470.,1510.,pixel.x);
      float seam=(1.-smoothstep(1.,19.,abs(pixel.x-1168.)))*smoothstep(300.,320.,pixel.y);
      float flap=abs(pixel.y-247.+abs(pixel.x-1423.)*.33);
      float fold=(1.-smoothstep(.4,3.4,flap))*step(pixel.y,278.)*step(1246.,pixel.x);
      float fibre=texture2D(stock,vMapUv*vec2(3.,12.)+.21*tooth).b-.5;
      diffuseColor.rgb*=1.+(.36*tooth+.16*fibre)*paper-.18*seam-.12*fold;
      vec2 wax=(pixel-vec2(1423.,249.))/vec2(33.,19.);
      float edge=1.-smoothstep(.035,.146,abs(length(wax)-.88));
      float warmEdge=warm*edge*smoothstep(.0,.8,-wax.x-.47*wax.y);
      vec2 sheen=wax+normalize(cameraPosition).xz*.54;
      diffuseColor.rgb+=vec3(.24,.13,.046)*warmEdge+
        vec3(.082,.111,.16)*exp(-11.*dot(sheen,sheen))*(.61+warm);
      float barrel=smoothstep(1498.,1510.,pixel.x)*step(332.,pixel.y);
      float line=pixel.x-(1514.+(pixel.y-341.)*.236);
      float glint=exp(-.11*pow(abs(line+4.*normalize(cameraPosition).x),2.));
      diffuseColor.rgb+=vec3(.36,.23,.12)*barrel*glint*(.22+warm);
      diffuseColor.rgb*=1.+warm*vec3(.117,.057,.006)*(1.-smoothstep(873.,1170.,pixel.x));
      vec2 ds=(paperPos-deskShade.xy)*vec2(1.,.82);
      diffuseColor.rgb*=1.-deskShade.w*exp(-dot(ds,ds)*deskShade.z);`);
  };
  function cutout(parent,material,outline,cx,cy,sx,sz,relief){
    const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,-y)));
    const g=new T.ShapeGeometry(shape);
    const {position,uv}=g.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=-position.getY(i);
      uv.setXY(i,x/2172,1-y/724);
      position.setXYZ(i,(x-cx)*sx,relief(x,y),(y-cy)*sz);
    }
    g.computeVertexNormals();
    return mesh(parent,g,material);
  }

  // Close the silhouette all the way down to its support. A flat rectangle
  // beneath the painted outline used to leave daylight under the corners.
  function edge(parent,outline,cx,cy,sx,sz,bottom,height,material){
    const vertices=[];
    for(let i=0;i<outline.length;i++){
      const [x,y]=outline[i],[a,b]=outline[(i+1)%outline.length];
      const p=[(x-cx)*sx,height(x,y),(y-cy)*sz],q=[(a-cx)*sx,height(a,b),(b-cy)*sz];
      const low=[p[0],bottom,p[2]],next=[q[0],bottom,q[2]];
      vertices.push(...low,...p,...q,...low,...q,...next);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();
    mesh(parent,g,material);
  }
  const vellum=m.paper.clone();
  vellum.side=T.DoubleSide;
  const letter=prop('moments',.777,-.306,.92,.55);
  const outline=[[1282,187],[1590,205],[1572,304],[1568,306],[1246,278]];
  const curl=(x,y)=>.006+.003*T.MathUtils.smoothstep(x,1510,1590)*T.MathUtils.smoothstep(y,237,304);
  edge(letter,outline,1418,246,.00198,.00292,0,curl,vellum);
  cutout(letter,ink,outline,1418,246,.00198,.00292,curl);
  // Pressed wax bulges around the stamp. Keep the outer wall in the
  // coloured rim of the same atlas, without dragging paper up the side.
  const seal=new T.PlaneGeometry(1,1,48,5);
  const rims=[[1,.0058],[1,.0106],[.92,.0138],[.83,.0143],[.74,.0119],[0,.0124]];
  for(let i=0;i<seal.attributes.position.count;i++){
    const a=i%49*PI/24,[r,h]=rims[Math.floor(i/49)];
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const w=1+.018*Math.sin(3*a)+.012*Math.cos(7*a);
    seal.attributes.position.setXYZ(i,.0099+.06534*x*w,h,.00876+.05548*z*w);
    seal.attributes.uv.setXY(i,(1423+32*x)/2172,1-(249+18*z)/724);
  }
  seal.computeVertexNormals();
  mesh(letter,seal,ink);

  const book=prop('journal',0,.237,1.46,.98);
  const sx=.00157,sz=.00258;
  // Corresponding knots on the two edges preserve the gutter all the
  // way to the reader. A triangulated outline bridges across the spine.
  const head=[[884,321],[890,315],[915,298],[928,292],[976,281],
    [1017,277],[1063,277],[1108,282],[1136,292],[1154,307],[1170,309],
    [1187,295],[1210,288],[1244,285],[1303,288],[1389,298],[1417,302],
    [1455,325]];
  const rows=[head,...[[854,514,1502],[852,530,1506],[850,540,1509],[861,549,1501]]
    .map(([l,y,r])=>head.map(([x],i)=>[i===0?l:i===head.length-1?r:x,y]))];
  const sides=rows.slice(1,-1);
  const pages=[...head,...sides.map(row=>row.at(-1)),...rows.at(-1).slice().reverse(),
    ...sides.reverse().map(row=>row[0])];
  const height=(x,y)=>{
    const crease=T.MathUtils.smoothstep(Math.abs(x-1168),0,76);
    return .046+.027*crease-.015*Math.abs(x-1168)/330-.015*T.MathUtils.smoothstep(y,514,549);
  };
  const cover=m.dark.clone();
  cover.color.setHex(0x45281a);cover.side=T.DoubleSide;
  edge(book,pages,1178,413,sx,sz,0,()=>.011,cover);
  // The painted spread already includes the gilt page edges. Keep the
  // exposed lower binding in shadow underneath the illustration.
  const binding=cover.clone();
  binding.color.setHex(0xa77d50);
  binding.onBeforeCompile=s=>{
    s.uniforms.breeze=breeze;
    s.vertexShader=draft+'varying vec3 page;\n'+s.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\npage=position;'+corner);
    s.fragmentShader='varying vec3 page;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      float h=page.y+.0013*sin(18.*page.x+8.*page.z);
      diffuseColor.rgb*=1.+(.24*cos(h*1310.)+.09*cos(h*613.))*(1.-smoothstep(.001,.004,fwidth(h)))
        -.22*(1.-smoothstep(.011,.026,page.y));`);
  };
  edge(book,pages,1178,413,sx,sz,.011,height,binding);
  const spread=new T.PlaneGeometry(1,1,head.length-1,rows.length-1);
  rows.flat().forEach(([x,y],i)=>{
    spread.attributes.position.setXYZ(i,(x-1178)*sx,height(x,y),(y-413)*sz);
    spread.attributes.uv.setXY(i,x/2172,1-y/724);
  });
  spread.computeVertexNormals();
  mesh(book,spread,ink);
  // Bend the silk ribbon over the real front edge, leaving its two tips free.
  const ribbon=new T.PlaneGeometry(1,1,2,32);
  const {position,uv}=ribbon.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=1-uv.getY(i);
    const y=532+v*(101+Math.abs(2*u-1)*18);
    const x=1159+23*u+(y-532)*.02;
    // Track the page block, mat, then roll over the rounded desk edge.
    const bend=PI*.5*Math.min(1,Math.max(0,(y-595)/10));
    const drop=Math.max(0,y-605)*.003;
    const z=Math.min(.474,(y-413)*.002605)+.022*Math.sin(bend)+drop*.035;
    const lift=.001+(height(x,y)+.001)*(1-T.MathUtils.smoothstep(y,549,567));
    position.setXYZ(i,(x-1178)*sx,lift-.022*(1-Math.cos(bend))-drop,z);
    uv.setXY(i,x/2172,1-y/724);
  }
  ribbon.computeVertexNormals();
  mesh(book,ribbon,ink);
  const pen=prop('decor',.575,.249,.166,.826);
  pen.children[0].rotation.z=-.205;
  // Preserve the painted barrel from above and give its underside volume.
  branch(pen,m.gold,[-.043,.017,-.277],[.042,.017,.245],.017,.016,32);
  branch(pen,m.brass,[.042,.017,.245],[.051,.012,.3],.016,.002,24);
  cutout(pen,ink,[[1506,357],[1510,346],[1507,341],[1511,337],[1521,337],
    [1524,345],[1532,355],[1534,359],[1540,360],[1555,417],[1552,425],
    [1550,417],[1540,382],[1571,522],[1569,533],[1565,551],[1562,551],
    [1547,531],[1541,514],[1504,365]],1536,443,.00181,.00292,
    (x,y)=>.035-.022*T.MathUtils.smoothstep(y,523,551));
  const {tab,face,sweep}=tablet(prop,m);
  return {book,tab,sweep,tint(env,k,t){
    env.deskShade=deskShade.value;
    const wind=env.daylight.flutter.value;
    breeze.value.set(wind.x*.76,Math.max(0,wind.y)*.67*(1+.43*Math.sin(t*3.19)));
    const value=face.color.r;
    face.color.setScalar(value+((env.night?.72:1)-value)*k);
    const exposure=.88+.09*env.lamp-(env.lamp?.32:.55)*env.night;
    ink.color.r+=k*(exposure-ink.color.r);
    ink.color.g=ink.color.r;
    ink.color.b+=k*(exposure+.055*env.night-ink.color.b);
  }};
}
