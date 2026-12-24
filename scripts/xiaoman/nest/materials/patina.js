import {gableTrim,valleyPosts} from '../architecture/grid.js';

// One wet film in the open, another in the drainage channels. Initialise
// from the observation at warm-up. After a shower, the exposed crowns dry
// first. Times are in scene seconds, independent of refresh rate.
export function dampness(film,dt,rain,sun){
  const evaporation=.35+.65*sun;
  film.x+=(rain-film.x)*-Math.expm1(-dt*(rain>film.x?2.6:evaporation/9));
  film.y+=(rain-film.y)*-Math.expm1(-dt*(rain>film.y?1.6:evaporation/48));
}

// The tile mesh starts at the bottom of a pan. Its cap is half a pitch
// further across. Filter the cross-section to its mean at the skyline.
export const panPitch=.21;
export const panCourses=16;
// The press leaves a darker groove behind the petals. Their height
// above the face of the round cap supplies the polished highlights.
const rosette=`
  float height=abs(housePos.z-3.75)-4.735;
  float offset=(fract(panX)-.5)*${panPitch};
  float camber=abs(housePos.x-offset)/5.25;
  float centre=4.133+.33*pow(camber,8.);
  float radial=length(vec2(offset,housePos.y-centre));
  float rim=1.-smoothstep(.001,.004+fwidth(radial),abs(radial-.056));
  float cap=smoothstep(-.002,0.,height)*(1.-smoothstep(.063,.065,radial));
  float petal=smoothstep(.0003,.0075,height);
  diffuseColor.rgb*=1.+cap*(-.33+.78*petal+.57*rim);
  roughnessFactor-=cap*(.13*petal+.06*rim);
`;

export const firedClay=field=>`
  float panX=housePos.x/${panPitch};
  float spanX=fwidth(panX);
  float panCentre=abs(fract(panX+.5)-.5);
  float channel=mix(1.-smoothstep(.05,.43,panCentre),.48,smoothstep(.23,.87,spanX));
  float course=abs(housePos.z-3.75)*${panCourses}.0/4.71;
  float lip=fract(course);
  float lap=(1.-smoothstep(.02,.145,lip))*(1.-smoothstep(.08,.63,fwidth(course)));
  // The projecting ridge, verge and circular end medallions do not
  // share the repeated overlaps of the pan tiles.
  ${field?'':'channel=0.;lap=0.;'}
  float deposit=texture2D(normalMap,housePos.xz*vec2(.42,.19)).b-.5;
  float ash=smoothstep(-.13,.17,deposit+patina)*(channel*.42+lap*.58);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.147,.118),ash*.14*(1.-film.y));
  ${field?'':`
    float joint=abs(fract(housePos.x/.418+.5)-.5);
    float bead=(1.-smoothstep(.043,.091+fwidth(joint),joint))*smoothstep(5.58,5.65,housePos.y);
    diffuseColor.rgb*=1.-.25*bead*(1.-smoothstep(.1,.55,fwidth(joint)));
    float mortar=(1.-smoothstep(.3,.48,abs(housePos.z-3.75)))*smoothstep(.035,.23,deposit-.51*patina);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.186,.18,.167),.29*mortar);
  `}
  float glaze=clamp(channel*.59-patina*1.7+.79*deposit,0.,1.);
  float growth=channel*smoothstep(.053,.24,deposit-.47*patina+.04*lap);
  diffuseColor.rgb*=mix(vec3(1.1,1.06,1.025),vec3(.52,.63,.66),glaze);
  diffuseColor.rgb*=1.-lap*(.29+.12*channel);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.049,.068,.032),growth*.56);
  roughnessFactor=clamp(roughnessFactor+.14*glaze+.12*growth-.095,.31,1.);
  ${field?`
    // Porous tile ends hold moisture after the convex tiles have dried.
    // Let the deposits gather in broken patches at overlapping joints.
    float pocket=channel*(.38+.62*lap)*smoothstep(-.12,.19,deposit-.58*patina);
    float moss=pocket*smoothstep(-.16,.15,deposit+patina)*(.49+.51*film.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.057,.081,.031),moss*.46);
    float salt=pocket*smoothstep(.014,.18,patina+.15*deposit);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.119,.059),.34*pocket);
    diffuseColor.rgb+=vec3(.065,.054,.038)*salt*(1.-film.y);
    // Rain washes the middle of each run. Shaded lips on the rear
    // slope retain more green, and convex arrises catch a dry glint.
    float shade=.39+.61*smoothstep(3.65,3.85,housePos.z);
    // Airborne fines linger behind the exposed lip, but rain scours
    // the centre of each channel. Moss stays in the sheltered joint.
    float shelteredLap=lap*(.42+.58*channel);
    float dust=shelteredLap*smoothstep(-.13,.18,deposit+.23*patina)*(1.-film.x);
    float tuft=shade*(lap+.53*pocket)*smoothstep(.06,.27,deposit+.47*patina+.064*channel);
    float arris=(1.-channel)*(1.-lap)*smoothstep(.07,.19,deposit-patina);
    diffuseColor.rgb+=vec3(.026,.021,.014)*dust;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.054,.026),.57*tuft);
    diffuseColor.rgb*=1.+.13*arris-.18*film.y*channel;
    roughnessFactor=mix(roughnessFactor-.067*arris,.89,.4*pocket+.29*tuft+.14*dust);
  `:''}
  ${field?'':rosette}
`;

// Extended exposure erodes the softer grain first. The UV runs with
// each beam, so checks stay attached to the cut, including sloped rafters.
export const seasonedWood=`
  float splash=1.-smoothstep(.17,.77,housePos.y+.21*patina+.15*fibre);
  float openFace=clamp(.57+.28*upNormal.y-.21*upNormal.z-.09*upNormal.x,0.,1.);
  float faded=openFace*(1.-.74*sheltered)*(.4+.51*skyAccess+.09*layer);
  float dryGrain=smoothstep(-.09,.21,patina-.49*fibre+.03*layer);
  float bleach=faded*(.23+.67*dryGrain)+.24*rubbed;
  float checkWidth=fwidth(timber.y);
  float checks=(1.-smoothstep(-.29,-.116,patina))*(1.-smoothstep(.002,.012,checkWidth));
  checks*=smoothstep(-.08,.19,-fibre+.08*layer)*(1.-endFace);
  float endSplit=abs(fract(timber.y*4.+.16*fibre+.12*patina)-.5);
  checks+=.49*endFace*(1.-smoothstep(.002,.013+checkWidth*4.,endSplit));
  float scuff=rubbed*(.46+.54*dryGrain)*(1.-.58*film.x);
  roughnessFactor-=.11*scuff;
  diffuseColor.rgb*=1.+vec3(.17,.095,.036)*scuff;
  float stain=splash*(.19+.81*weather)*(1.-.73*rubbed);
  vec3 oldGrain=vec3(1.51,1.31,1.14)*grey;
  diffuseColor.rgb=mix(diffuseColor.rgb,oldGrain,.55*bleach);
  diffuseColor.rgb*=1.-.42*checks-vec3(.32,.225,.18)*stain;
  float capillary=endFace*smoothstep(-.14,.12,patina-fibre)*(.32+.68*film.y);
  diffuseColor.rgb*=1.-.32*capillary-.13*film.y*checks;
  roughnessFactor=mix(roughnessFactor,.9,.33*bleach+.25*checks+.19*capillary);
`;

// Use the local cut for mineral grain and the building coordinates for
// rain marks. The blocks do not repeat, yet drip lines cross mortar joints.
export const stone=`
  float ledge=clamp(normalize(upNormal).y,0.,1.);
  float along=housePos.x+housePos.z;
  float runoff=texture2D(normalMap,vec2(along*1.35,housePos.y*.28)).b-.5;
  float grain=texture2D(normalMap,vNormalMapUv*vec2(2.3,1.36)).b-.5;
  float toe=1.-smoothstep(-.065,.245,housePos.y+.25*runoff+.12*grain);
  float seep=smoothstep(-.085,.22,runoff-.57*grain-.44*patina);
  float traffic=ledge*(1.-smoothstep(.46,.95,abs(housePos.z-2.8)))*
    (1.-smoothstep(.25,.34,abs(housePos.x+4.7)));
  float shade=toe*(.23+.77*seep)*(1.-traffic);
  float moss=smoothstep(.16,.39,-patina+.13*seep+.085*grain)*toe*(1.-traffic);
  float ash=dot(diffuseColor.rgb,vec3(.26,.65,.09));
  diffuseColor.rgb=mix(diffuseColor.rgb,ash*vec3(1.025,1.,.94),.56);
  // Flatten the contrast on the dressed faces, leaving the natural
  // cliff underneath rough and deeply fissured.
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.144,.14,.133),.29+.16*traffic);
  diffuseColor.rgb*=1.12+.54*grain+.13*ledge-.38*shade;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.048,.063,.024),moss*.64);
  roughnessFactor=clamp(.78-.27*grain+.13*moss-.16*traffic,.5,.97);
`;

// Worn lime over a warm sand coat. Work in world metres so the floating
// trowel marks meet even where the doorway splits the wall into boxes.
export const limewash=`
  vec2 face=vec2(housePos.x+housePos.z,housePos.y);
  float stroke=texture2D(normalMap,mat2(.42,.111,-.17,.71)*face+vec2(.082*wash,.037*grain)).b-.5;
  float soakDepth=texture2D(normalMap,face*vec2(.147,.184)+vec2(.17,.41)).b-.5;
  float seep=texture2D(normalMap,face*vec2(1.77,.21)+vec2(.024*wash,.67*soakDepth)).b-.5;
  float base=housePos.y+.24*wash+.103*grain+.07*stroke+.76*soakDepth;
  float rising=1.-smoothstep(.19,.88,base);
  float waterLine=1.-smoothstep(.009,.076,abs(base-.54-.12*seep));
  float surround=1.-smoothstep(.31,.86,light.r);
  float sand=smoothstep(.135,.37,-.71*grain-.41*stroke+.073*surround+.094*rising+.39*seep);
  float drip=smoothstep(.046,.24,seep+.41*wash)*surround*smoothstep(1.37,3.18,housePos.y);
  // Water collects in the narrow reveals beside posts, then breaks into
  // thin trails. Use the same spacing as the entrance and window casings.
  vec3 zDistance=abs(housePos.z-vec3(${gableTrim.join(',')}));
  vec3 xDistance=abs(abs(housePos.x)-vec3(${valleyPosts.join(',')}));
  float zPost=min(min(zDistance.x,zDistance.y),zDistance.z);
  float xPost=min(min(xDistance.x,xDistance.y),xDistance.z);
  float postDist=mix(xPost,zPost,abs(upNormal.x));
  float reveal=1.-smoothstep(.06,.27,postDist+.18*seep+.1*grain);
  float runoff=smoothstep(-.026,.147,seep+.18*grain-.1*stroke-.55*soakDepth);
  float streak=runoff*(.11+.75*reveal)*smoothstep(.35,2.91,base+.71*wash);
  float damp=1.-smoothstep(.29,.76,base-.19*runoff-.22*reveal);
  float lost=smoothstep(.087,.275,-grain-.55*stroke+.26*seep+.08*damp);
  float chips=lost*(.08+.46*damp+.23*reveal);
  float bloom=waterLine*smoothstep(-.09,.08,stroke+.55*grain)*(1.-film.y);
  vec3 plaster=mix(vec3(.89,.91,.94),vec3(.67,.52,.351),sand*.46);
  plaster*=1.+.19*stroke+.08*grain-.102*surround-.21*drip;
  plaster*=mix(vec3(1.),vec3(.69,.735,.64),rising);
  plaster*=1.+.061*waterLine-film.y*(.157*rising+.105*drip);
  // A lime repair follows the old damp boundary. Its smoother surface
  // catches raking light, with a fine raised arris at the trowelled edge.
  float skim=soakDepth+.24*wash+.08*stroke-.032*damp;
  float mend=smoothstep(.104,.163,skim);
  float ridge=1.-smoothstep(.002,.017+fwidth(skim),abs(skim-.132));
  plaster*=1.+.069*mend-.048*ridge-.12*damp*film.y;
  pores.xy=mix(pores.xy,vec2(.5),.33*outer*mend);
  pores.xy+=outer*ridge*.052*vec2(.25,sign(.132-skim));
  plaster*=1.-vec3(.24,.28,.34)*streak-vec3(.26,.19,.25)*damp*runoff;
  plaster=mix(plaster,vec3(.45,.34,.231)*(1.+grain),chips);
  float trail=streak*smoothstep(-.064,.107,seep-.37*stroke+.28*grain);
  float runoffEdge=1.-smoothstep(.009,.046+fwidth(seep),abs(seep-.081));
  plaster*=1.-.22*trail*film.y;
  plaster+=vec3(.16,.14,.109)*(bloom+.52*runoffEdge*streak*(1.-film.x));
  plaster*=mix(vec3(1.),vec3(.87,.91,.95),smoothstep(2.97,4.,housePos.y));
  diffuseColor.rgb*=mix(vec3(1.),plaster,outer);
  roughnessFactor=mix(roughnessFactor,clamp(.91+.08*sand-.12*rising*film.y,.61,1.),outer);
`;

// A vertical seam in the shelf may turn nearly parallel to either axis.
// Sample all three faces in metres so the grain never smears into stripes.
// Use the same frame for the micro-relief as for the mineral colour.
export const cliffMap=`
  vec3 faceN=normalize(upNormal);
  vec3 weight=faceN*faceN;
  weight*=weight;
  weight/=dot(weight,vec3(1.));
  vec3 rockUV=housePos*vec3(.53,.41,.53);
  rockUV.y+=.113*rockUV.x-.062*rockUV.z;
  diffuseColor.rgb*=weight.x*texture2D(map,rockUV.zy).rgb
    +weight.y*texture2D(map,rockUV.xz).rgb
    +weight.z*texture2D(map,rockUV.xy).rgb;
  vec3 yz=texture2D(normalMap,rockUV.zy).rgb;
  vec3 xz=texture2D(normalMap,rockUV.xz).rgb;
  vec3 xy=texture2D(normalMap,rockUV.xy).rgb;
  vec3 slope3=(vec3(0.,yz.g-.5,yz.r-.5)*weight.x+
    vec3(xz.r-.5,0.,xz.g-.5)*weight.y+
    vec3(xy.r-.5,xy.g-.5,0.)*weight.z)*2.;
  vec3 pores=weight.x*yz+weight.y*xz+weight.z*xy;
`;

export const cliffSurface=`
  float ledge=max(0.,faceN.y);
  float vein=texture2D(normalMap,vNormalMapUv).b-.5;
  float moisture=smoothstep(-.12,.22,vein-.52*patina);
  float pocket=texture2D(normalMap,housePos.xz*vec2(.32,.48)).b-.5;
  float lichen=smoothstep(.05,.38,.21*ledge-patina+.14*moisture+.55*pocket);
  float seam=abs(fract(rockUV.y*1.82+.29*vein+.17*patina)-.5);
  float split=1.-smoothstep(.009,.046+fwidth(seam),seam);
  float joint=abs(fract(dot(rockUV,vec3(1.4,-.17,.84))+.19*pocket+.09*vein)-.5);
  float cleft=(1.-smoothstep(.006,.017+fwidth(joint),joint))*smoothstep(-.14,.15,-vein);
  float fault=max(cleft,split*(1.-ledge)*smoothstep(-.16,.07,pocket));
  moisture=clamp(moisture+.41*cleft+.32*film.y*(1.-ledge),0.,1.);
  diffuseColor.rgb*=mix(vec3(1.),vec3(1.21,1.03,.84),smoothstep(.06,.28,vein-pocket)*split);
  diffuseColor.rgb*=mix(vec3(1.26,1.19,1.04),vec3(.67,.74,.8),moisture);
  float seep=moisture*(1.-ledge)*smoothstep(-.062,.14,vein+.24*pocket);
  diffuseColor.rgb*=1.-.51*fault-.21*seep*(.56+.44*film.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.76,.99,.38)
    +vec3(.013,.021,.004)*ledge,lichen);
  roughnessFactor=clamp(roughnessFactor+.2*lichen-.115*moisture,.55,.99);
`;
