import {alcove,paperSpill} from '../lighting/atmosphere.js';
import {limewash} from './patina.js';
import {platformHalf,trestle} from '../architecture/trail.js';
import {doorZ} from '../architecture/grid.js';

// Keep the projected bake fixed in building coordinates when geometry batches
// merge. Moving props never use these coordinates.
const projection={
  window:`bool outwards=housePos.z<0.;
    vec2 uv=vec2(housePos.x*.1+.5,housePos.y/4.5);
    float bay=outwards?1.:0.;`,
  outside:'vec2 uv=vec2((housePos.z+.25)/8.,housePos.y/4.5);float bay=2.;',
  inside:`bool rear=housePos.z>7.3;
    vec2 uv=vec2(rear?housePos.x*.1+.5:(housePos.z+.25)/8.,housePos.y/4.5);
    float bay=rear?4.:3.;`,
  floor:'vec2 uv=vec2(housePos.x*.1+.5,(housePos.z+.25)/8.);float bay=5.;',
  ceiling:'vec2 uv=vec2(housePos.x*.1+.5,(housePos.z+.25)/8.);float bay=6.;',
  bridge:`vec2 uv=vec2((${trestle(0)}-housePos.x)/16.,(housePos.z-${doorZ})/${platformHalf*2}+.5);float bay=7.;`
};

export function bakedLight(plane,kind){
  if(!plane)return '';
  return `
${projection[plane]}
vec2 cell=vec2(mod(bay,2.),floor(bay*.5));
vec3 light=texture2D(baked,(vec2(2.5)+clamp(uv,0.,1.)*vec2(507.,251.)+cell*vec2(512.,256.))/1024.).rgb;
diffuseColor.rgb*=light.r;
${plane==='inside'||plane==='outside'||plane==='window'?`
  // Lime plaster is applied in overlapping passes. Use metres
  // across bays so staining doesn't start over at every stile.
  vec2 wall=uv*vec2(8.,4.5);
  vec3 daub=texture2D(normalMap,wall*.36).rgb-.5;
  float wash=daub.b;
  float grain=texture2D(normalMap,wall*2.26+wash*.052).b-.5;
  float wear=clamp(.47+1.35*wash+.63*grain+.5*patina,0.,1.);
  diffuseColor.rgb*=mix(vec3(.78,.694,.584),vec3(1.07,1.04,1.),wear);
  float eave=smoothstep(3.01,3.88,housePos.y);
  diffuseColor.rgb*=1.-.23*eave;
  ${plane!=='outside'?`
    // The warm pool on the floor lights the lower limewash.
    // Upper plaster remains in cool open shade.
    float room=${plane==='window'?'outwards?0.:1.':'1.'};
    float flank=clamp(housePos.x*.26,-1.,1.);
    float warmth=max(0.,.58*bounceLight.x+.42*bounceLight.y*flank);
    float poolDepth=clamp(2.17/max(.34,sunlight.y),1.7,5.5);
    float falloff=housePos.z-poolDepth;
    float reach=1./(1.+.43*falloff*falloff);
    float lift=(1.-smoothstep(.78,3.18,housePos.y))*(.19+.81*reach)*light.r;
    float topShade=smoothstep(2.03,3.75,housePos.y);
    float corner=max(abs(housePos.x)-4.,abs(housePos.z-3.71)-3.34);
    float joint=1.-smoothstep(.0,.33,min(abs(housePos.y-.69),abs(housePos.y-2.85)));
    float age=smoothstep(.03,.38,wash+.42*grain+.27*patina);
    // Smooth chalk repairs catch light across the older trowel furrows.
    // A tide mark remains where the plaster meets the low timber rail.
    float chalk=room*smoothstep(.09,.156,wash+.19*grain-.036*joint);
    float tide=room*(1.-smoothstep(.74,.99,housePos.y+.32*wash+.11*grain));
    pores.xy=mix(pores.xy+.38*room*daub.xy,vec2(.5),.47*chalk);
    diffuseColor.rgb*=1.+.047*chalk-vec3(.088,.095,.112)*tide;
    diffuseColor.rgb*=1.-room*(.15*joint+.18*smoothstep(.09,.4,corner)+age*joint*vec3(.04,.069,.101));
    diffuseColor.rgb*=1.-room*topShade*vec3(.17,.133,.075)*climate.x;
    diffuseColor.rgb*=1.-room*(bounceLight.x*vec3(.14,.18,.21)
      +bounceLight.z*vec3(.37,.29,.17))*(.42+.58*eave);
    totalEmissiveRadiance+=diffuseColor.rgb*room*lift*warmth*
      mix(vec3(.87,.311,.052),vec3(.65,.39,.154),smoothstep(-.62,.62,bounceLight.y));
  `:''}
`:''}
${plane==='bridge'?'diffuseColor.rgb*=.64+.55*light.g;':''}
${plane==='window'||plane==='outside'?`
  float outer=${plane==='window'?'float(outwards)':'1.'};
  ${limewash}
  // Preserve the cool sky component in the shadow of a bough.
  float shadow=pineShade(housePos)*outer;
  diffuseColor.rgb*=1.-shadow*vec3(.56,.50,.41);
  float soffitEdge=smoothstep(2.52,3.97,housePos.y)*outer;
  diffuseColor.rgb*=1.-soffitEdge*vec3(.20,.164,.111);
  totalEmissiveRadiance+=diffuseColor.rgb*soffitEdge*climate.x*vec3(.072,.042,.021);
  ${plane==='outside'?`
    float z=housePos.z;
    float lintel=max(abs(z-${doorZ})-2.08,abs(housePos.y-3.12)-.084);
    float trim=min(zPost-.052,min(lintel,abs(housePos.y-3.47)-.035));
    float seam=max(0.,trim+.018*grain);
    diffuseColor.rgb*=1.-.32*exp(-18.*seam)-.13*exp(-4.2*seam);
  `:''}
  ${plane==='window'?`
    // The reveal catches cool sky. Warm reflected light from
    // the floor falls off above the sill and behind the cabinet.
    ${alcove}
    float bounce=climate.x*(1.-outer)*light.g;
    float shelter=(1.-outer)*(1.-light.g);
    diffuseColor.rgb*=1.-shelter*(vec3(.51,.47,.4)*climate.x+
      vec3(.29,.28,.234)*bounceLight.x+vec3(.31,.23,.144)*bounceLight.z);
    float skylight=smoothstep(.54,2.42,housePos.y);
    vec3 washTint=mix(vec3(.46,.26,.095),vec3(.135,.26,.434),skylight);
    // The projecting ring cuts a narrow contact shadow into the plaster.
    // Let it fall away faster on the lamp side and broaden under the sill.
    vec2 offset=housePos.xy-vec2(0.,2.17);
    float edge=max(0.,length(offset)-1.642);
    float foot=1.-smoothstep(-1.37,.72,offset.y);
    float cover=(1.-outer)*(.33*exp(-34.*edge)+.18*foot*exp(-7.*edge));
    diffuseColor.rgb*=1.-cover;
    float flankGlow=clamp(.5+.33*housePos.x*bounceLight.y,0.,1.);
    washTint+=bounceLight.x*vec3(1.27,.428,.062)*flankGlow;
    // The reveal picks up snow light. In rain the lowered screens take
    // away light from the flanks, preserving the opening in the centre.
    float side=smoothstep(.6,1.7,abs(housePos.x))*(1.-outer);
    float rain=climate.z*side*smoothstep(.68,2.84,housePos.y);
    diffuseColor.rgb*=1.-vec3(.235,.17,.103)*rain;
    washTint+=vec3(.133,.26,.411)*climate.w*skylight;
    totalEmissiveRadiance+=diffuseColor.rgb*bounce*washTint;
    float pool=dot(housePos.xy-vec2(-1.12,1.42),housePos.xy-vec2(-1.12,1.42));
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(.63,.266,.082)*lampBounce*(1.-outer)/(1.+pool*3.7);
  `:''}
`:''}
${plane==='inside'?`
  // Cord, hanging and roller shadows are in the side elevation bake.
  // Warm reflected light from the wooden rail fades into the limewash.
  totalEmissiveRadiance+=diffuseColor.rgb*joint*lift*climate.x*vec3(.17,.076,.021);
  totalEmissiveRadiance+=diffuseColor.rgb*sunTint()*windowLight(housePos)*1.26;
  vec2 doorDelta=housePos.zy-vec2(${doorZ},1.82);
  float doorField=(1.-smoothstep(-4.5,-.5,housePos.x))/(1.+.743*dot(doorDelta,doorDelta));
  float doorSky=opening*doorField;
  // Daylight through the fixed upper lights remains after the doors
  // close. Wind breaks up their diffuse return along the lime reveals.
  vec2 fan=vec2(doorDelta.x,doorDelta.y-1.57);
  float clerestory=light.r*(1.-smoothstep(-4.4,-1.4,housePos.x))/(1.+dot(fan,fan));
  vec2 branch=vec2(.51,.64)+doorDelta*.18+branchDrift;
  float canopy=textureLod(treeMask,branch,4.9).a*sunlight.z;
  totalEmissiveRadiance+=diffuseColor.rgb*clerestory*climate.x*(1.-.56*canopy)*vec3(.27,.32,.39);
  // A warmer reflection from the sunlit rug grazes the walls.
  vec2 path=housePos.xz-poolDepth*vec2(sunlight.x,1.);
  totalEmissiveRadiance+=diffuseColor.rgb*lift*sunlight.z*vec3(.48,.26,.118)/(1.+.27*dot(path,path));
  // Cool, diffuse return on plaster. Keep the moon window legible
  // when the desk lamp goes out without brightening the whole room.
  // Cool return from the open bay reaches the lower reveals. Confine
  // the desk lamp to the nearest side wall, below the horizontal beam.
  float reveal=light.g*(1.-.67*topShade)/(1.+.16*housePos.z*housePos.z);
  vec2 lampDelta=housePos.zy-vec2(1.25,1.51);
  float deskSpill=lampBounce*(1.-smoothstep(-4.2,-2.,housePos.x))/(1.+1.17*dot(lampDelta,lampDelta));
  totalEmissiveRadiance+=diffuseColor.rgb*(light.g*bounceLight.z*vec3(.023,.049,.098)
    +reveal*(climate.x+.43*bounceLight.z)*vec3(.12,.198,.29)*(1.+.64*climate.w)
    +deskSpill*vec3(.138,.057,.016));
  light.b=(1.62*light.b+.56*doorField)*smoothstep(.18,.96,climate.y);
  diffuseColor.rgb*=mix(vec3(.53,.54,.58),vec3(.96,.99,1.),light.g);
  totalEmissiveRadiance+=diffuseColor.rgb*climate.x*
    (doorSky*vec3(.25,.29,.34)+light.g*vec3(.21,.12,.055)*(1.-uv.y));
`:''}
${plane==='ceiling'?`
  // Resolve the window and the writing lamp in house space. Petal
  // shoulders facing the opening catch light, recessed cuts stay cool.
  vec3 face=normalize(upNormal);
  float skyFace=max(0.,dot(face,normalize(vec3(-housePos.x,-1.82,-housePos.z))));
  vec3 sky=mix(vec3(.48,.59,.77),vec3(.14,.29,.61),bounceLight.z);
  sky+=bounceLight.x*vec3(.61,.18,.025);
  // A moving patch on the rug returns a broad low-angle light to one
  // side of each petal. Keep a weak cool rim on the other side at night.
  float run=min(5.48,2.17/max(.35,sunlight.y));
  vec3 rug=vec3(run*sunlight.x,0.,run)-housePos;
  float petal=max(0.,dot(face,normalize(rug)));
  float pool=sunlight.z*petal/(1.+.18*dot(rug.xz,rug.xz));
  float edgeLight=max(0.,dot(face,normalize(vec3(-housePos.x,-.52,-housePos.z))));
  totalEmissiveRadiance+=diffuseColor.rgb*light.r*(
    pool*vec3(.38,.22,.09)+light.g*edgeLight*(vec3(.19,.32,.63)*bounceLight.z+
    vec3(.93,.46,.18)*bounceLight.x+vec3(.13,.24,.37)*climate.w));
  vec2 deskDelta=housePos.xz-vec2(-1.24,1.25);
  float deskFace=max(0.,dot(face,normalize(vec3(-deskDelta.x,-2.48,-deskDelta.y))));
  float amber=lampBounce*deskFace/(1.+.46*dot(deskDelta,deskDelta));
  vec2 fan=housePos.xz-vec2(-4.41,${doorZ});
  float reflected=light.r*climate.x/(1.+dot(fan,fan));
  totalEmissiveRadiance+=diffuseColor.rgb*reflected*vec3(.30,.34,.39);
  totalEmissiveRadiance+=diffuseColor.rgb*light.r*(skyFace*light.g*climate.x*sky+
    amber*vec3(.63,.237,.078));
  light.b*=smoothstep(.22,.98,climate.y);
`:''}
${kind==='elm'&&plane==='floor'?`
  // Light polishing follows the route around the rug from the door.
  // Keep the plank variation fixed in world space, off the woven fibres.
  float board=fract(floor(housePos.z/.1875)*.618)-.5;
  vec2 path=housePos.xz-vec2(-3.22,${doorZ});
  path.y-=max(0.,path.x)*.43;
  float wear=smoothstep(.79,.99,upNormal.y)/(1.+.19*path.x*path.x+3.*path.y*path.y);
  roughnessFactor=clamp(roughnessFactor+.114*board-wear*(.16+.14*patina),.39,.86);
  diffuseColor.rgb*=1.+.095*board+.056*wear;
  // Roll a soft highlight across each arris. Keep the deeper seams
  // quiet when the interval between boards is less than a few pixels.
  float rim=abs(fract(housePos.z/.1875)-.5);
  float bevel=smoothstep(.448,.49,rim)*(1.-smoothstep(.003,.019,fwidth(housePos.z)));
  diffuseColor.rgb*=1.-.24*bevel;
  // Reflect the opening on the waxed planks, never on the carpet.
  // Use the unperturbed plane for a stable footprint. Broken grain and
  // traffic change the polish without shimmering as the camera passes.
  vec3 sight=normalize(cameraPosition-housePos);
  vec2 ray=vec2(-sight.x,sight.y)/max(.07,sight.z);
  vec2 hit=housePos.xy+ray*housePos.z-vec2(0.,2.17);
  float blur=.076+.22*roughnessFactor*housePos.z;
  float disc=1.-smoothstep(1.44-blur,1.46+blur,length(hit));
  float wax=disc*light.r*smoothstep(.075,.32,sight.z)*max(0.,upNormal.y)
    *(.78-.52*roughnessFactor+.49*wear+.26*patina)*(1.-.62*bevel);
  wax*=(1.-muntins(hit,blur))*(1.-.8*reedShade(hit+vec2(0.,2.17)+.336*ray,blur));
  totalEmissiveRadiance+=wax*(.28+.72*light.g)*(
    vec3(.036,.052,.071)*climate.x+vec3(.004,.011,.021)*bounceLight.z
    +vec3(.038,.014,.002)*bounceLight.x);
`:''}
${kind==='nap'&&plane==='floor'?`
  vec2 foot=abs(abs(housePos.xz-vec2(0.,1.67))-vec2(1.412,.551));
  float pressure=1.-smoothstep(.074,.128,max(foot.x,foot.y));
  float heel=smoothstep(.072,.088,max(foot.x,foot.y))*(1.-smoothstep(.088,.107,max(foot.x,foot.y)));
  float dent=length((housePos.xz-vec2(-1.723,3.55))*vec2(3.7,5.1));
  pressure+=resting*(1.-smoothstep(.54,1.24,dent));
  float napDir=texture2D(normalMap,housePos.xz*vec2(1.3,.36)).b-.5;
  vec3 viewDir=normalize(cameraPosition-housePos);
  float comb=(.5+.5*viewDir.z)*(1.-pressure);
  diffuseColor.rgb*=1.+.37*napDir-.32*pressure+.16*heel;
  totalEmissiveRadiance+=diffuseColor.rgb*comb*climate.x*.19*(1.-abs(viewDir.y));
  roughnessFactor=clamp(roughnessFactor+.19*napDir-.08*pressure,.57,1.);
`:''}
${plane==='floor'?`
  // Venetian red and amber bounced off the interior wood soften
  // the boundary between sunlight, reflected sky and shade.
  float shaft=windowLight(housePos);
  float run=min(5.48,2.17/max(.35,sunlight.y));
  vec2 sunPatch=housePos.xz-vec2(run*sunlight.x,run);
  float glow=bounceLight.x/(1.+dot(sunPatch,sunPatch)*.48);
  // Diffuse skylight falls off past the desk. Direct beams
  // retain their contrast as they reach the carpet border.
  float shelter=(1.-light.g)*(1.-min(1.,shaft*2.));
  float skyReturn=climate.x/(1.+.48*dot(sunPatch,sunPatch));
  vec3 pane=windowWash(housePos);
  totalEmissiveRadiance+=diffuseColor.rgb*light.r*(pane*(.24+.76*light.g)
    +light.g*bounceLight.z*vec3(.028,.048,.081));
  totalEmissiveRadiance+=diffuseColor.rgb*(skyReturn*vec3(.045,.073,.097)
    +lampBounce*vec3(.26,.111,.032)/(1.+2.3*distance(housePos.xz,vec2(-1.28,1.25))));
  diffuseColor.rgb*=1.-vec3(.19,.14,.06)*bounceLight.z
    -shelter*(climate.x*vec3(.26,.226,.176)+bounceLight.x*vec3(.09,.136,.17));
  totalEmissiveRadiance+=diffuseColor.rgb*glow*sunTint()*vec3(.79,.57,.34);
  ${paperSpill}
  totalEmissiveRadiance+=diffuseColor.rgb*light.r*
    shaft*sunTint()*(2.08+1.09*bounceLight.x);
`:''}
totalEmissiveRadiance+=diffuseColor.rgb*(light.g*climate.x*vec3(.115,.165,.205)
  +light.b*climate.y*vec3(.82,.36,.13));
`;
}
