import * as T from 'three';
import {groom} from './nap.js';

// SVG stops are sRGB. Three shades in linear light, then encodes the
// finished frame once. Generate literal shader colours once per bundle.
const swatches=XIAOMAN_INKS;
const ink=Object.fromEntries(Object.entries(swatches).map(([key,stops])=>[key,
  stops.map(hex=>'vec3('+new T.Color(hex).toArray().map(c=>c.toFixed(6)).join(',')+')')
]));
const uniforms='uniform vec3 coatTint;\nuniform float smallPortrait;\nuniform vec3 keyAxis;\nuniform vec4 roomLight;\nuniform vec2 breeze;\n';
const hairVarying='varying vec3 coatPoint; varying vec3 fiber;\nvarying float velvet;\n';
// Both the coat and its ink hull use the same skinned radial direction.
const headFacing='normalize(normalMatrix*mat3(skinMatrix)*(position-vec3(0.,2.39,.96))).z';
const eyesVarying='varying float corneaY; varying vec2 lid;\nvarying vec3 eyeAxis;\n';

// Eye paint in the GLB remains a portable fallback. In the live portrait
// use the curved aperture to clip a refracted iris and an independent
// corneal reflection. Only the iris moves with the gaze UVs.
const cornea=`
  vec2 irisUV = (vMapUv-vec2(.447,.521))*vec2(2.58,1.86);
  irisUV.x *= EYE_SIDE;
  float daylight=1.0-roomLight.z;
  float lamp=roomLight.x,screen=roomLight.y;
  vec2 viewShift=clamp(eyeAxis.xy,vec2(-.6),vec2(.6));
  vec2 irisPos=irisUV + vec2(.098,-.087)*viewShift;
  float r=length(irisPos);
  float edge=clamp(fwidth(r),.009,.09);
  float top=1.0-smoothstep(.0,.42,lid.y);
  float lower=smoothstep(.86,1.,lid.y);
  float irisMask=1.0-smoothstep(.941-edge,.941+edge,r);
  float radial=atan(irisPos.y,irisPos.x+.00001);
  float veins=(sin(62.*radial+3.*sin(13.*radial))+sin(117.*radial-7.*r))*.5;
  veins*=1.-smoothstep(.012,.055,edge);
  float band=.429+.641*irisPos.y+.019*veins;
  vec3 iris=mix(${ink.iris[0]},${ink.iris[1]},smoothstep(.0,.35,band));
  iris=mix(iris,${ink.iris[2]},smoothstep(.32,.58,band));
  iris=mix(iris,${ink.iris[3]},smoothstep(.60,.83,band));
  iris=mix(iris,${ink.iris[4]},smoothstep(.83,1.,band));
  // A jade lower crescent, broken by the radial fibres.
  float crescent=smoothstep(.12,.65,irisPos.y)*(1.-smoothstep(.71,.89,r));
  iris+=vec3(.004,.048,.023)*crescent;
  iris*=1.0+.128*veins;
  iris=mix(iris,vec3(.012,.028,.056),smoothstep(.855,.941,r));
  float pupil=.495+.006*sin(breeze.x*1.83)+.112*roomLight.z-.036*lamp-.029*screen-.022*daylight+.021*roomLight.w;
  float d=length(irisPos*vec2(1.43,.91));
  iris=mix(mix(${ink.pupil[0]},${ink.pupil[1]},band),iris,smoothstep(pupil-edge,pupil+edge,d));
  vec3 paper=mix(vec3(.99,.927,.862),vec3(.44,.30,.25),top);
  vec3 eye=mix(paper,iris,irisMask)*(1.-.51*top);
  eye*=mix(vec3(1.),vec3(.68,.77,.91),roomLight.z);
  // Curvature and face rotation move both window glints together.
  // Use the actual height after morphing. The lid now occludes the
  // reflection during a blink instead of compressing the highlight.
  vec2 glass=vec2((lid.x-.46)*2.64*EYE_SIDE,(2.337-corneaY)*4.76);
  glass-=viewShift*vec2(.22,-.17);
  vec2 windowPos=glass-vec2(-.208*EYE_SIDE-.148*lamp,-.197+.063*screen);
  float glint=length(windowPos*vec2(.93,.99));
  vec3 warm=mix(${ink.gold[2]},vec3(.68,.79,1.),.067*roomLight.z*(1.-lamp));
  eye+=warm*.135*exp(-18.*glint*glint);
  float aa=clamp(fwidth(glint)*.54,.019,.087);
  vec3 halo=mix(warm,${ink.gold[3]},smoothstep(.05,.23,windowPos.y));
  eye=mix(eye,halo,1.-smoothstep(.235-aa,.235+aa,glint));
  eye=mix(eye,vec3(1.,.989,.92),1.-smoothstep(.163-aa,.163+aa,length(windowPos+vec2(.013,.032))));
  vec2 bounce=glass-vec2(.451*EYE_SIDE,.319);
  eye+=vec3(.019,.031,.041)*smoothstep(.28,.74,-glass.y)*(1.-top)*irisMask;
  eye+=vec3(.75,.96,.99)*(1.-smoothstep(.087,.127,length(bounce)));
  eye+=vec3(.40,.56,.48)*(1.-smoothstep(.033,.058,length(bounce-vec2(.138*EYE_SIDE,-.084))));
  eye+=vec3(.13,.64,.84)*screen*exp(-17.*abs(glass.y+.12)-6.*abs(glass.x-.42));
  eye+=vec3(.98,.46,.12)*lamp*exp(-18.*length(glass+vec2(.51,.19)));
  // A soft, narrow wet edge follows the lower lid, including a wink.
  float meniscus=1.-smoothstep(.0,.062,abs(lid.y-.917));
  eye+=vec3(.027,.059,.057)*meniscus*sin(3.14159*lid.x);
  eye+=vec3(.014,.027,.026)*lower*(.7+.3*cos(lid.x*11.));
  outgoingLight=eye;
`;

function glazing(m,values) {
  const {geometry:g,material}=m;
  const uv=g.attributes.uv,aperture=[];
  // Save the undeformed lid coordinate before the tracking system
  // changes texture coordinates. Each row may collapse at a canthus.
  for(let i=0,j;i<uv.count;i=j) {
    for(j=i+1;j<uv.count&&uv.getX(j)===uv.getX(i);j++);
    for(let k=i;k<j;k++)aperture.push(uv.getX(i),j-i>1?1-(k-i)/(j-i-1):.5);
  }
  g.setAttribute('aperture',new T.Float32BufferAttribute(aperture,2));
  material.customProgramCacheKey=()=>m.name+'Glass';
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,values);
    s.vertexShader=eyesVarying+'attribute vec2 aperture;\n'+s.vertexShader.replace('#include <skinnormal_vertex>',`
      #include <skinnormal_vertex>
      eyeAxis=normalize(normalMatrix*mat3(skinMatrix)*vec3(0.,0.,1.));
      lid=aperture;`).replace('#include <morphtarget_vertex>',`
      #include <morphtarget_vertex>
      corneaY=transformed.y;`);
    const side=m.name==='JadeL'?'-1.0':'1.0';
    s.fragmentShader=uniforms+eyesVarying+s.fragmentShader.replace('#include <opaque_fragment>',
      cornea.replaceAll('EYE_SIDE',side)+'\n#include <opaque_fragment>');
  };
}

const silk=`
  vec3 grain=normalize(fiber+.0001);
  vec3 across=cross(normal,grain);
  // The coloured strokes already have mipmaps. Use the same signal
  // for micro relief to avoid a second, shimmering grain at a distance.
  float stroke=sampledDiffuseColor.g;
  float textureSlope=clamp((stroke-.883)*2.5,-.21,.20)*smoothstep(.42,.85,stroke);
  normal=normalize(normal + across*textureSlope*.32);
`;
// Two soft paint boundaries around the light terminator. Retain the
// renderer's occlusion and cast shadows, and soften contrast in rain.
const wash=`
  vec3 mainRay=mat3(viewMatrix)*keyAxis;
  float incidence=dot(normal,mainRay);
  float halfTone=smoothstep(-.18,.16,incidence);
  float lit=smoothstep(.39,.78,incidence);
  float clarity=1.-.6*roomLight.w;
  vec3 coolShade=mix(vec3(.89,.83,.95),vec3(.78,.87,1.04),roomLight.z);
  vec3 paperTone=mix(coolShade,vec3(1.),halfTone);
  paperTone+=lit*mix(vec3(.073,.052,.027),vec3(.026,.052,.085),roomLight.z*(1.-roomLight.x));
  vec3 wash=mix(vec3(1.),paperTone,clarity);
`;
const sheen=`
  float facing=clamp(normal.z,0.,1.);
  float edge=1.-smoothstep(.042,.285+.115*smallPortrait,facing);
  float rim=smoothstep(.03,.21,facing)*(1.-smoothstep(.23,.59,facing));
  ${wash}
  vec3 sun=mainRay;
  float along=dot(grain,normalize(sun+vec3(0.,0.,1.01)));
  float shine=pow(max(.0,1.0-along*along),7.);
  vec3 glimmer=mix(vec3(1.,.74,.50),vec3(.48,.74,1.),roomLight.z);
  vec3 hairLight=diffuseColor.rgb*(.043+.043*shine)*(1.-.54*roomLight.w);
  hairLight+=diffuseColor.rgb*vec3(.093,.059,.042)*roomLight.x*roomLight.z;
  float veil=.073+.073*max(.0,dot(normal,sun));
  // Loose down scatters the broad window and the much narrower screen.
  float backscatter=smoothstep(-.15,.68,-dot(normal,sun))*(1.-facing);
  hairLight+=diffuseColor.rgb*glimmer*backscatter*.116;
  hairLight+=vec3(.018,.078,.091)*roomLight.y*rim*max(0.,normal.x);
  // Broad painted masses, coloured edges and a soft backlit halo.
  outgoingLight=wash*(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)+
      .065*(reflectedLight.directSpecular+reflectedLight.indirectSpecular)+hairLight;
  // Soft sky fill in the shadow masses, with a warm combed highlight.
  float downLight=(1.-facing)*(.5+.5*shine);
  outgoingLight+=diffuseColor.rgb*vec3(.038,.053,.087)*downLight;
  outgoingLight+=glimmer*sqrt(max(diffuseColor.rgb,vec3(.0)))*veil*rim;
  // Reflected cream light keeps the chin and the fringe from merging
  // into a grey patch at the size of a site icon.
  vec3 bounce=diffuseColor.rgb*mix(vec3(1.12,1.03,.98),vec3(.58,.66,.86),roomLight.z);
  outgoingLight=mix(outgoingLight,bounce,.105+.20*smallPortrait);
  // Re-anchor the lit coat to the hand-painted ramp. Use a continuous
  // transfer so strands, self-shadow, and the blush survive in motion.
  // On the tail the mapped cream and blue fibres overlap in the
  // same lock. Preserve that wash through the palette transfer.
  float blue=1.-smoothstep(-.06-.23*plume,.095+.106*plume,diffuseColor.r-diffuseColor.b);
  float warmth=diffuseColor.r-diffuseColor.g;
  float value=outgoingLight.g+.07*halfTone;
  // The bib is mostly under the chin. Keep its paper white independent
  // of the stronger ambient occlusion there. Preserve the shadow edge.
  value+=.258*bib+.147*roomLight.z;
  value-=.074*(1.-bib);
  vec3 cream=mix(${ink.under[0]},${ink.fur[3]},smoothstep(.045,.255,value));
  cream=mix(cream,${ink.face[3]},smoothstep(.18,.34,value));
  // Keep peach shadows under the jaw even in blue skylight.
  vec3 reflected=mix(${ink.fur[2]},coatTint,.4+.6*lit);
  cream=mix(cream,reflected,smoothstep(.29,.58,value));
  cream=mix(cream,${ink.face[0]},smoothstep(.54,.93,value));
  float cheek=smoothstep(.285,.536,warmth);
  cream=mix(cream,${ink.blush[1]},.69*cheek);
  vec3 navy=mix(${ink.navy[0]},${ink.navy[1]},smoothstep(.081,.219,outgoingLight.b));
  navy=mix(navy,${ink.navy[2]},smoothstep(.172,.31,outgoingLight.b));
  vec3 pigment=mix(cream,navy,blue);
  pigment=mix(pigment,${ink.earBlue[3]},plume*1.35*blue*(1.-blue));
  // Use the filtered stroke signal for directional highlights.
  pigment*=1.+.17*textureSlope*(.34+.66*shine)*(1.-.74*smallPortrait);
  float inlay=smoothstep(.115,.235,diffuseColor.g-diffuseColor.b)*smoothstep(.22+.09*plume,.47,warmth);
  float strength=.64+.19*smallPortrait+.073*roomLight.z+.035*bib;
  outgoingLight=mix(outgoingLight,pigment,strength);
  outgoingLight=mix(outgoingLight,mix(${ink.gold[1]},${ink.gold[2]},lit),min(1.,1.45*inlay));
  // Anchor the short strokes from cheekPaint in bind space. Their
  // coverage falls off before the spacing drops below a screen pixel.
  vec2 mark=vec2(abs(coatPoint.x)-.583,coatPoint.y-2.052);
  float u=(mark.x+.51*mark.y)/.065;
  float aa=clamp(fwidth(u),.025,1.);
  float hatch=1.-smoothstep(.06,.14+.37*aa,abs(fract(u+.5)-.5));
  float flush=(1.-smoothstep(.47,1.,length(mark*vec2(5.1,11.))))*smoothstep(1.34,1.5,coatPoint.z);
  outgoingLight=mix(outgoingLight,${ink.blush[0]},flush*hatch*.71*(1.-aa));
  vec3 ink=mix(${ink.ink[1]},${ink.ink[0]},blue);
  outgoingLight=mix(outgoingLight,ink,(.81+.10*smallPortrait-.11*roomLight.w)*edge*velvet);
`;

// Painted seams between locks. Work in the undeformed head coordinates
// so the strokes turn with the skull and bend with the cheek bones.
const brush=face=>`
  float strokeAt(vec2 p,vec2 a,vec2 b,float bend,float width) {
    vec2 axis=b-a;
    float t=clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
    float taper=4.*t*(1.-t);
    float distanceToArc=dot(p-a,normalize(vec2(-axis.y,axis.x)))-bend*taper;
    float aa=clamp(.6*fwidth(distanceToArc),.002,.045);
    float w=width*taper${face?'*(1.28-.49*t)':''};
    return (1.-smoothstep(max(0.,w-aa),w+aa,abs(distanceToArc)))*min(1.,w/aa);
  }
`;
const locks=`
  vec2 p=vec2(abs(coatPoint.x),coatPoint.y);
  float seam=strokeAt(p,vec2(.384,2.907),vec2(.906,2.772),.085,.014);
  seam+=strokeAt(p,vec2(.483,2.735),vec2(.778,2.781),.057,.011);
  // Wrap the cheek strokes around the turn of the face. Projecting them
  // straight through a fold would repeat the same line on its reverse.
  vec2 cheekUV=p;
  cheekUV.x+=(1.505-coatPoint.z)*.52*smoothstep(.69,.965,p.x);
  seam+=strokeAt(cheekUV,vec2(.706,2.343),vec2(1.097,2.329),.062,.016);
  seam+=strokeAt(cheekUV,vec2(.86,2.242),vec2(1.107,2.026),.076,.015);
  seam+=strokeAt(p,vec2(.683,2.97),vec2(1.034,2.725),.085,.013);
  float ochre=strokeAt(p,vec2(.762,2.293),vec2(1.121,2.311),.01,.033);
  ochre+=strokeAt(p,vec2(.778,2.121),vec2(.952,1.894),.067,.036);
  // The jaw turns under the front curl. Finish in peach, so the lip of
  // the next tuft cannot split a dark stroke when seen in profile.
  ochre+=strokeAt(cheekUV,vec2(1.041,2.013),vec2(.828,1.808),.025,.028);
  // Let the thin umber line turn under the forelock and fade into the
  // roots, keeping the curved seam separate from the gold spiral.
  vec2 q=coatPoint.xy;
  float curl=strokeAt(q,vec2(-.255,3.021),vec2(.14,2.72),-.159,.014);
  curl+=strokeAt(q,vec2(-.083,3.394),vec2(.041,3.18),.079,.017);
  curl+=strokeAt(q,vec2(.012,3.184),vec2(.318,3.126),.042,.013);
  curl+=strokeAt(q,vec2(-.432,3.155),vec2(-.191,2.763),-.09,.016);
  ochre+=strokeAt(q,vec2(-.353,2.904),vec2(-.042,3.302),.097,.024);
  ochre+=strokeAt(q,vec2(-.264,2.812),vec2(.25,2.746),-.101,.034);
  // Follow the long underside of the cheek with a tapered peach wash.
  ochre+=strokeAt(p,vec2(.201,1.613),vec2(.837,1.919),-.079,.037);
  float mask=smoothstep(1.307,1.495,coatPoint.z);
  // Short, staggered arcs follow the exposed sides of the two locks.
  // Taper both ends before they meet the fringe or the back of the head.
  vec2 flank=vec2(1.37-coatPoint.z,p.y);
  float side=smoothstep(.698,.949,p.x);
  float parting=strokeAt(flank,vec2(.271,2.173),vec2(.99,2.268),-.09,.011);
  parting+=strokeAt(flank,vec2(.724,1.866),vec2(1.119,2.042),-.057,.009);
  parting+=strokeAt(flank,vec2(.713,2.36),vec2(1.115,2.511),-.069,.011);
  float shade=strokeAt(flank,vec2(.173,2.151),vec2(.956,2.204),-.082,.052);
  shade+=strokeAt(flank,vec2(.417,1.936),vec2(1.099,1.988),-.118,.038);
  outgoingLight=mix(outgoingLight,${ink.under[1]},.65*side*shade);
  outgoingLight=mix(outgoingLight,${ink.ink[1]},.67*side*parting);
  float light=smoothstep(1.31,1.68,coatPoint.z)*smoothstep(1.53,1.88,p.y);
  outgoingLight=mix(outgoingLight,${ink.face[0]},.47*light*(1.-cheek)*(1.-roomLight.z));
  outgoingLight=mix(outgoingLight,${ink.ink[1]},.93*min(1.,curl)*smoothstep(1.28,1.52,coatPoint.z));
  outgoingLight=mix(outgoingLight,${ink.under[1]},.79*mask*min(1.,ochre));
  outgoingLight=mix(outgoingLight,${ink.ink[1]},.89*mask*min(1.,seam));
`;

// Make the ribbons inherit lighting without adding ink borders to every
// stray hair. Geometry is static; impulse and breathing run on the GPU.
function fleece(m,values,ribbon) {
  const mat=m.material;
  mat.roughness=.92;
  const face=m.name==='Cheeks'&&!ribbon;
  mat.customProgramCacheKey=()=>ribbon?'Nap':face?'Face':'Mantle';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,values);
    s.uniforms.cheekNap={value:+(m.name==='CheeksNap')};
    s.uniforms.plume={value:+m.name.startsWith('Cloud_tail')};
    s.uniforms.bib={value:/^(Coat|Ruff|Down)/.test(m.name)?1:0};
    const mask=ribbon?'normal *= faceDirection;':'';
    const attributes=ribbon?'uniform float cheekNap; attribute vec2 strand; attribute float softness;\n':'';
    const motion=ribbon?`
      float t=strand.x;
      float flutter=sin(breeze.x*2.3+strand.y)*.0038+breeze.y*.022;
      transformed += objectNormal*(flutter*t*t*softness);
      // Keep grazing strands inside the drawn contour. The transition
      // follows the deformed normal continuously through a head turn.
      float grazing=1.-smoothstep(.081,.44,abs(normalize(normalMatrix*objectNormal).z));
      velvet=mix(.09+.36*t,1.,grazing*cheekNap);
    `:face?`
      // Keep the silhouette crisp, but soften grazing normals inside a
      // lock. Use the skinned radial direction instead of a yaw threshold.
      velvet=1.-.94*smoothstep(.28,.65,${headFacing});
    `:'velvet=1.;';
    s.vertexShader=uniforms+attributes+hairVarying+'attribute vec3 comb;\n'+s.vertexShader.replace(
      '#include <skinning_vertex>',`
      #include <skinning_vertex>
      coatPoint=position;
      fiber=normalMatrix*mat3(skinMatrix)*comb;
      ${motion}`);
    s.fragmentShader='uniform float bib; uniform float plume;\n'+uniforms+hairVarying+(face?brush(true):'')+s.fragmentShader
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+mask+silk)
      .replace('#include <opaque_fragment>',sheen+(face?locks:'')+'\n#include <opaque_fragment>');
  };
}

// Use the UV gradient of the curved surface, including the animated
// shoulder and the bent tips. No extra normal map or transparency pass.
const vaneLight=`
  vec2 uv=vMapUv;
  vec2 axis=vec2(-dFdy(uv.x),dFdx(uv.x));
  axis*=inversesqrt(max(dot(axis,axis),1.e-9));
  ${wash}
  vec3 light=mainRay;
  float glide=1.-abs(dot(light.xy,axis));
  float facing=abs(normal.z);
  float thin=smoothstep(.21,.49,abs(uv.x-.5));
  float transmission=smoothstep(-.29,.66,-dot(normal,light));
  float border=1.-smoothstep(.044,.29+.09*smallPortrait,facing);
  vec3 tint=mix(vec3(1.,.77,.49),vec3(.49,.71,1.),roomLight.z*(1.-.68*roomLight.x));
  vec3 paper=sqrt(max(diffuseColor.rgb,vec3(.0)));
  vec3 paint=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
  float satin=.027+.056*glide*glide+.14*thin*transmission;
  outgoingLight=paint*wash+paper*tint*satin*(1.-.47*roomLight.w);
  float gold=smoothstep(.15,.62,diffuseColor.r)* (1.-smoothstep(.25,.73,diffuseColor.b));
  outgoingLight+=tint*gold*(.056+.08*smoothstep(.45,.81,uv.y)*thin);
  float cobalt=1.-smoothstep(-.085,.15,diffuseColor.r-diffuseColor.b);
  vec3 blue=mix(${ink.earBlue[0]},${ink.earBlue[1]},smoothstep(.14,.34,outgoingLight.b));
  blue=mix(blue,${ink.earBlue[2]},smoothstep(.31,.55,outgoingLight.b));
  // Retain the cool sweep along the outer barb and a blue-black
  // overlap in the hollows. Both marks follow the baked feather UVs.
  float fan=earFan*(1.-smoothstep(.804,.822,uv.y));
  float sweep=smoothstep(.345,.734,sampledDiffuseColor.b)*smoothstep(.32,.507,uv.y);
  blue=mix(blue,vec3(.214,.343,.553),.78*fan*sweep);
  blue=mix(blue,${ink.ink[0]},fan*.58*smoothstep(.33,.49,abs(uv.x-.5)));
  // Use the painted vane as well as the window light. At night the
  // folded wing still reads as honey gold rather than brown leather.
  float value=mix(outgoingLight.r+.44*outgoingLight.g,
    diffuseColor.r+.42*diffuseColor.g,.36+.38*roomLight.z);
  value-=.19*thin*(1.-earFan);
  vec3 amber=mix(${ink.honey[0]},${ink.honey[2]},smoothstep(.11,.414,value));
  amber=mix(amber,${ink.cover[1]},smoothstep(.39,.585,value));
  amber=mix(amber,${ink.cover[2]},smoothstep(.735,1.36,value));
  float ivory=smoothstep(.21,.54,diffuseColor.b);
  // Keep the warm shaft distinct from the cream root, even at midday.
  float shaft=earFan*gold*(1.-ivory);
  amber=mix(amber,mix(${ink.gold[1]},${ink.gold[2]},lit),.84*shaft);
  vec3 vane=mix(amber,mix(coatTint,${ink.fur[0]},lit),ivory);
  // Add a warm reflected stroke below the curl of the inner down.
  float turn=smoothstep(.19,.477,abs(uv.x-.5))*(1.-thin*.48);
  vane=mix(vane,${ink.under[1]},earFan*(1.-fan)*turn*ivory);
  outgoingLight=mix(outgoingLight,mix(vane,blue,cobalt),mix(.918,.75,cobalt));
  vec3 outline=mix(vec3(.36,.108,.022),${ink.ink[0]},cobalt);
  outgoingLight=mix(outgoingLight,outline,.76*border);
`;
const clothLight=`
  vec3 paint=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
  ${wash}
  float facing=abs(normal.z);
  float edge=1.-smoothstep(.044,.31+.086*smallPortrait,facing);
  // Grazing fibres catch light across the weave. Tint the bounce
  // by the cloth itself to keep the red saturated in moonlight.
  float nap=(1.-facing)*(1.-facing);
  float thread=smoothstep(.38,.96,sampledDiffuseColor.g);
  vec3 velvet=mix(vec3(1.,.64,.43),vec3(.74,.67,.94),roomLight.z*(1.-roomLight.x));
  vec3 pile=velvet*diffuseColor.rgb*(.054+nap*(.12+.16*halfTone)+.065*lit*thread);
  outgoingLight=paint*wash+pile;
  float dye=mix(outgoingLight.r,diffuseColor.r,.64*roomLight.z);
  vec3 red=mix(${ink.scarfRed[0]},${ink.scarfRed[1]},smoothstep(.26,.48,dye+.039*roomLight.z));
  red=mix(red,${ink.scarfRed[2]},smoothstep(.48,.71,dye));
  // Dye settles in the recesses of the baked twill. Retain the
  // filtered weave on the red midtones as well as the lit rim.
  red*=.87+.19*thread;
  outgoingLight=mix(outgoingLight,red,.762+.13*roomLight.z);
  outgoingLight=mix(outgoingLight,vec3(.091,.009,.024),.64*edge);
`;
// Untextured pads and the forehead spiral have their own pigment. Keep
// the nose and its pinpoint highlight out of the gold colour range.
const detailLight=`
  vec3 pad=mix(${ink.paw[2]},${ink.paw[1]},smoothstep(.006,.035,outgoingLight.g));
  pad=mix(pad,${ink.paw[0]},smoothstep(.035,.099,outgoingLight.g));
  vec3 gold=mix(${ink.gold[1]},${ink.gold[2]},smoothstep(.13,.49,outgoingLight.g));
  gold=mix(gold,${ink.gold[0]},.72*smoothstep(.14,.65,normal.y));
  float gild=smoothstep(.29,.59,diffuseColor.r)* (1.-smoothstep(.08,.23,diffuseColor.b));
  outgoingLight=mix(outgoingLight,mix(pad,gold,gild),.81*max(padMask,gild));
`;
// Short, curved creases on the inner edge of each front pad. Bind
// space keeps them attached during a wave, without another texture.
const creases=`
  vec2 p=vec2(abs(padPoint.x)-.39,padPoint.y);
  float line=strokeAt(p,vec2(-.182,.149),vec2(-.009,.208),.023,.008);
  line+=strokeAt(p,vec2(-.171,.078),vec2(-.023,.126),.022,.008);
  outgoingLight=mix(outgoingLight,${ink.ink[2]},.87*min(1.,line)*smoothstep(1.06,1.17,padPoint.z));
`;
function detail(m) {
  const paws=m.name==='Paws';
  m.material.customProgramCacheKey=()=>paws?'Pads':'Accent';
  m.material.onBeforeCompile=s=>{
    s.uniforms.padMask={value:+paws};
    if(paws) {
      const point='varying vec3 padPoint;\n';
      s.vertexShader=point+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n padPoint=position;');
      s.fragmentShader=point+brush(false)+s.fragmentShader;
    }
    s.fragmentShader='uniform float padMask;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
      detailLight+(paws?creases:'')+'\n#include <opaque_fragment>');
  };
}

function finishSurface(m,values) {
  const cloth=m.name==='Kerchief',mat=m.material;
  mat.roughness=cloth?.97:.88;
  mat.customProgramCacheKey=()=>cloth?'Linen':'Vane';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,values);
    s.uniforms.earFan={value:+(m.name==='Ear_fans')};
    s.fragmentShader='uniform float earFan;\n'+uniforms+s.fragmentShader.replace('#include <opaque_fragment>',
      (cloth?clothLight:vaneLight)+'\n#include <opaque_fragment>');
  };
}


// Reuse the animated skin, morph weights and index buffers. Recess the
// back faces so the line follows the silhouette without outlining hairs
// on the face or covering the eyebrows. No second shadow pass.
function contour(mesh,small) {
  const cool=/^(Ear_fans|Cloud_tail)$/.test(mesh.name);
  const head=mesh.name==='Cheeks'||mesh.name==='Ear_fans';
  // Width, small-size compensation and recess share one shader program.
  const stroke=head?new T.Vector4(.03,.008,.08,1):new T.Vector4(.013,.015,.105,0);
  const pen=new T.MeshBasicMaterial({side:T.BackSide,
    color:cool?swatches.ink[0]:mesh.name==='Wings'?0x84491b:swatches.ink[1]});
  // Tuck the ink hull behind overlapping roots as they rotate into view.
  // This uses the same skinned head centre as the painted edge above.
  const inset=mesh.name==='Cheeks'?`
      float inner=smoothstep(.24,.65,${headFacing});
      pressure*=1.-.97*inner;
      mvPosition.z-=.08*inner*unitScale;
    `:'';
  pen.customProgramCacheKey=()=>inset?'CheekOutline':'Outline';
  pen.onBeforeCompile=s=>{
    s.uniforms.smallPortrait=small;
    s.uniforms.stroke={value:stroke};
    s.vertexShader='uniform vec4 stroke; uniform float smallPortrait;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 axis=normalize(normalMatrix*objectNormal);
      // A light upper edge and a fuller downstroke follow the skin.
      float pressure=.988-.143*axis.y+stroke.w*(.012-.047*axis.y+.074*axis.x*axis.y);
      float unitScale=length(modelViewMatrix[0].xyz);
      ${inset}
      mvPosition.xy+=unitScale*axis.xy*(stroke.x*pressure+stroke.y*smallPortrait);
      mvPosition.z-=unitScale*stroke.z;
      gl_Position=projectionMatrix*mvPosition;
    `);
  };
  const line=new T.SkinnedMesh(mesh.geometry,pen);
  line.bind(mesh.skeleton,mesh.bindMatrix);
  line.morphTargetInfluences=mesh.morphTargetInfluences;
  line.frustumCulled=false;
  mesh.add(line);
}

export function portrait(meshes){
  const roomLight={value:new T.Vector4()},breeze={value:new T.Vector2()};
  const keyAxis={value:new T.Vector3(4,8,5).normalize()};
  const small={value:0};
  const coatTint={value:new T.Color(swatches.face[1])};
  const values={coatTint,roomLight,breeze,keyAxis,smallPortrait:small},ribbons=[];
  for(const [mesh] of meshes) {
    if(mesh.isSkinnedMesh && /^(Cheeks|Ear_fans|Wings|Cloud_tail|Coat|Paws|Kerchief)$/.test(mesh.name))
      contour(mesh,small);
    if(/^Jade/.test(mesh.name))glazing(mesh,values);
    if(/^(Paws|Expression)$/.test(mesh.name))detail(mesh);
    if(/^(Ear_fans|Kerchief|Wings)$/.test(mesh.name))finishSurface(mesh,values);
    if(!/^(Coat|Cheeks|Ruff|Down|Cloud_tail)$/.test(mesh.name))continue;
    const nap=groom(mesh);
    fleece(mesh,values,false);
    if(nap) {
      fleece(nap,values,true);
      ribbons.push(nap);
    }
  }
  return {small,coat:coatTint.value,keyAxis:keyAxis.value,roomLight:roomLight.value,breeze:breeze.value,ribbons};
}
