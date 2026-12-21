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
  float panCentre=abs(fract(panX)-.5);
  float channel=mix(1.-smoothstep(.05,.43,panCentre),.48,smoothstep(.23,.87,spanX));
  float course=abs(housePos.z-3.75)*${panCourses}.0/4.71;
  float lip=fract(course);
  float lap=(1.-smoothstep(.02,.145,lip))*(1.-smoothstep(.08,.63,fwidth(course)));
  // The projecting ridge, verge and circular end medallions do not
  // share the repeated overlaps of the pan tiles.
  ${field?'':'channel=0.;lap=0.;'}
  float deposit=texture2D(normalMap,housePos.xz*vec2(.42,.19)).b-.5;
  float glaze=clamp(channel*.59-patina*1.7+.79*deposit,0.,1.);
  float growth=channel*smoothstep(.053,.24,deposit-.47*patina+.04*lap);
  diffuseColor.rgb*=mix(vec3(1.1,1.06,1.025),vec3(.52,.63,.66),glaze);
  diffuseColor.rgb*=1.-lap*(.24+.09*channel);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.049,.068,.032),growth*.56);
  roughnessFactor=clamp(roughnessFactor+.14*glaze+.12*growth-.095,.31,1.);
  ${field?'':rosette}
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
  float seep=texture2D(normalMap,face*vec2(2.12,.21)+.023*wash).b-.5;
  float base=housePos.y+.24*wash+.103*grain+.07*stroke;
  float rising=1.-smoothstep(.19,.88,base);
  float waterLine=1.-smoothstep(.009,.076,abs(base-.54-.12*seep));
  float surround=1.-smoothstep(.31,.86,light.r);
  float sand=smoothstep(.135,.37,-.71*grain-.41*stroke+.073*surround+.094*rising+.39*seep);
  float drip=smoothstep(.046,.24,seep+.41*wash)*surround*smoothstep(1.37,3.18,housePos.y);
  vec3 plaster=mix(vec3(.89,.91,.94),vec3(.67,.52,.351),sand*.46);
  plaster*=1.+.19*stroke+.08*grain-.102*surround-.21*drip;
  plaster*=mix(vec3(1.),vec3(.69,.735,.64),rising);
  plaster*=1.+.061*waterLine-film.y*(.157*rising+.105*drip);
  plaster*=mix(vec3(1.),vec3(.87,.91,.95),smoothstep(2.97,4.,housePos.y));
  diffuseColor.rgb*=mix(vec3(1.),plaster,outer);
  roughnessFactor=mix(roughnessFactor,clamp(.91+.08*sand-.12*rising*film.y,.61,1.),outer);
`;
