// Direct light is distinct from the diffuse sky. Keep warm reflections
// under a light cloud but lose the narrow shafts as the sky closes in.
export function sunVisibility(sky,cloud){
  if(sky==='Rain'||sky==='Snow'||sky==='Fog'||sky==='Overcast')return 0;
  const t=Math.max(0,Math.min(1,(cloud-.25)/.6));
  return (1-t*t*(3-2*t))*(1-cloud);
}

// Project the existing pine silhouette in world space. Sample a soft mip
// of its coverage, not the sRGB colour. The projection is continuous over
// the plaster, posts, two independently sliding paper leaves and bridge.
export const branches=`
  uniform sampler2D crown;
  uniform vec2 flutter;
  float pineShade(vec3 p){
    if(sunlight.z<.002||p.y>4.72||p.y<-.3)return 0.;
    float run=p.z+1.48;
    vec2 at=p.xy+run*vec2(-sunlight.x,sunlight.y);
    // Second, taller crown reaches the outer fascia. Compress the
    // projected height progressively where the boughs arch over the roof.
    float arch=smoothstep(2.45,4.21,p.y);
    at.y-=arch*(1.51+.49*max(0.,run));
    vec2 uv=vec2((abs(at.x)-2.35)*.183,at.y*.174+.135-.19*smoothstep(0.,2.7,p.z));
    if(uv.x<0.||uv.x>1.||uv.y>1.)return 0.;
    float tip=smoothstep(.17,.93,uv.y);
    uv+=flutter*tip*(1.+.64*arch+.21*sin(9.*uv.x));
    float shade=textureLod(crown,uv,3.74+.31*max(0.,run)).a;
    vec2 hem=smoothstep(vec2(0.),vec2(.09),min(uv,1.-uv));
    return shade*hem.x*hem.y*sunlight.z*(1.-smoothstep(3.81,4.72,p.y));
  }
`;

// The alcove pine is behind the lamp and stands 44 cm off the plaster.
// Its soft occlusion is tied to the pot, not to the camera or the breeze.
export const alcove=`
  if(!outwards&&housePos.x< -1.6){
    vec2 needle=(housePos.xy-vec2(-2.74,.987))/vec2(1.25,1.48)+vec2(.32,0.);
    vec2 delta=needle-vec2(.41,.52);
    float ambient=textureLod(crown,needle+vec2(.045,.025),5.62).a;
    float lampShade=textureLod(crown,needle*vec2(.86,.91)+vec2(.27,.056),5.35).a;
    float occluded=(.36*ambient+.44*lampShade*lampBounce)*(1.-smoothstep(.39,1.1,length(delta)));
    diffuseColor.rgb*=1.-occluded;
  }
`;

// Two soft sources meet at the edge of the roof. Sky reaches the exposed
// edge, while pale plaster reflects into the underside of the rafters.
export const soffit=`
  float under=max(0.,-normalize(upNormal).y);
  float lip=max(abs(housePos.x)-4.58,abs(housePos.z-3.75)-3.85);
  float rim=smoothstep(.04,.87,lip);
  float high=smoothstep(3.04,3.92,housePos.y);
  float visor=high*(.19+.81*under)*smoothstep(-.4,.02,lip);
  float joint=1.-smoothstep(.04,.42,abs(lip));
  diffuseColor.rgb*=1.-high*joint*(.096+.17*under);
  vec3 returnTint=mix(vec3(.47,.324,.20),vec3(.154,.213,.31),rim);
  returnTint+=bounceLight.x*vec3(.96,.36,.079)*(1.-.63*rim);
  totalEmissiveRadiance+=diffuseColor.rgb*visor*climate.x*returnTint;
`;

// The paper glows in transmitted sky light. Slats are 15 mm in front
// of each sheet. Feather their shadow, including the inner return rails.
export const paperLight=`
  float upright=min(q.x,abs(q.x-.135));
  float middle=max(.164-q.y,q.y-.569);
  float ends=.644-q.y;
  seam=min(seam,max(upright,min(middle,ends)));
  seam=min(seam,max(abs(q.x-.154),q.y-.155));
  seam=min(seam,max(abs(q.x-.095),q.y-.088));
  seam=min(seam,max(abs(q.y-.095),q.x-.102));
  // The short return rails terminate at the side uprights. Keep the
  // adhesive shadows on each moving leaf, including the centre keys.
  float sideRail=min(abs(q.y-.528),abs(q.y-.105));
  float keyRail=min(abs(q.y-.463),abs(q.y-.18));
  seam=min(seam,max(sideRail,.33-q.x));
  seam=min(seam,max(keyRail,abs(q.x-.281)-.031));
  seam=min(seam,max(q.y,abs(q.x-.17)-.067));
  float openPaper=smoothstep(.005,.045,seam);
  float along=abs(housePos.z-2.8);
  float reveal=1.-smoothstep(.72,1.01,along);
  float canopy=pineShade(housePos);
  float fibre=(.64+.36*openPaper)*(1.+.42*patina-.21*pulp);
  float skylight=climate.x*reveal*(1.-.73*canopy);
  float warm=max(0.,bounceLight.y);
  vec3 through=mix(vec3(.21,.263,.326),vec3(.71,.361,.117),warm);
  through+=vec3(.08,.135,.21)*climate.w;
  float upper=smoothstep(1.06,2.81,housePos.y);
  float head=smoothstep(2.34,2.83,housePos.y);
  diffuseColor.rgb*=fibre*(.72+.25*reveal-.39*canopy-.2*head);
  // The back of the paper loses transmission against the plaster, but
  // the outward face brightens as it slides behind a porch lantern.
  vec2 lamp=vec2(along-1.28,housePos.y-2.32);
  float glaze=climate.y*openPaper/(1.+6.4*dot(lamp,lamp));
  totalEmissiveRadiance*=fibre*reveal*(1.-.28*smoothstep(.34,.83,q.y))*(1.-.19*bounceLight.x);
  totalEmissiveRadiance+=fibre*through*skylight*(.33+.67*upper);
  totalEmissiveRadiance+=vec3(.86,.36,.096)*fibre*glaze;
  // The inner sheet faces the cool night sky through the sheltered
  // gallery. Warm light still spreads inward from the two lanterns.
  float inner=max(0.,upNormal.x)*bounceLight.z;
  totalEmissiveRadiance*=1.-inner*vec3(.43,.29,.11)*(1.-glaze);
  totalEmissiveRadiance+=inner*vec3(.027,.052,.092)*upper*fibre*reveal;
  totalEmissiveRadiance*=1.-.36*head;
`;

// A broad source at the paper doors. The lower solid panels block the
// near strip. The opening slides the paper away from the centre line.
export const paperSpill=`
  float depth=housePos.x+4.7;
  float spread=.069+.29*depth;
  float along=abs(housePos.z-2.8);
  float paper=1.-smoothstep(.8-spread,.91+spread,along);
  paper*=smoothstep(.12,.83,depth)*(1.-smoothstep(.91,3.74,depth));
  float part=.914*opening;
  // Convolve both moving jambs with the same penumbra. At zero
  // separation the two edges cancel, even on the centre line.
  float gap=smoothstep(-spread,spread,along+part)-smoothstep(-spread,spread,along-part);
  vec3 tone=mix(vec3(.31,.30,.265),vec3(.79,.37,.116),max(0.,bounceLight.y));
  totalEmissiveRadiance+=diffuseColor.rgb*light.r*paper*
    (tone*climate.x*(1.-gap)+gap*(vec3(.72,.84,1.)*climate.x+vec3(.058,.104,.19)*climate.y));
`;

// Fold the two pairs of silk lanterns about the centre of each facade.
// The soft footprint extends onto the stone landing, below the paper.
export const lanternSpill=`
  if(climate.y>.14&&housePos.y<4.08&&housePos.y>-.8){
    vec3 side=vec3(housePos.x+5.042,housePos.y-2.32,abs(housePos.z-2.8)-1.28);
    vec3 front=vec3(abs(housePos.x)-3.,housePos.y-3.12,housePos.z+.45);
    float shade=smoothstep(.14,.96,climate.y);
    float sideLight=1./(1.+3.8*dot(side,side));
    float frontLight=1./(1.+3.6*dot(front,front));
    float entry=sideLight*(1.-smoothstep(-5.05,-4.53,housePos.x));
    float porch=frontLight*(1.-smoothstep(-.4,.17,housePos.z));
    float reach=smoothstep(-.8,-.21,housePos.y)*(1.-smoothstep(3.9,4.08,housePos.y));
    vec3 bounce=vec3(1.14,.49,.145)*shade*reach;
    totalEmissiveRadiance+=diffuseColor.rgb*bounce*(entry+.77*porch);
    // A broken reflection on wet boards, stretched along the view ray.
    if(film.y>.01&&housePos.x< -4.55&&housePos.y<.24&&upNormal.y>.35){
      vec3 ray=reflect(normalize(housePos-cameraPosition),vec3(0.,1.,0.));
      vec2 hit=housePos.xz-ray.xz*side.y/max(.07,ray.y);
      vec2 d=vec2((hit.x+5.042)*.42,abs(hit.y-2.8)-1.28);
      totalEmissiveRadiance+=bounce*film.y*(.12+.1*patina)/(1.+5.*dot(d,d));
    }
  }
`;
