import {lanternSpill} from '../lighting/atmosphere.js';
import {deckLight} from '../lighting/trail-light.js';

export function precipitation(plane,kind,vertexColors,paving){
  return `
${lanternSpill}
float up=normalize(upNormal).y;
// Project the eave footprint. Beam undersides, plinths below
// the gallery and the recessed doorway don't catch open snow.
float exposure=${kind==='fired'?'1.':`smoothstep(-.18,.28,
  max(abs(housePos.x)-5.18,abs(housePos.z-3.75)-4.68)+.18*patina)`};
// Open crowns shed water, recesses and end grain hold it.
float retained=${kind==='fired'?'channel':kind==='granite'&&!vertexColors?'shade':
  plane==='bridge'?'max(edge,1.-path)*.75':kind==='elm'?'endFace':'0.'};
float water=mix(film.x,film.y,retained);
float wet=water*exposure*clamp(.22+.68*up-.73*patina,0.,1.);
${kind==='fired'?`
  wet*=.72+.28*glaze;
  wet=max(wet,water*channel*(.76+.24*glaze));
  wet=min(1.,wet+.24*water*lap*channel);
`:plane==='bridge'?`
  // Shelter the board ends inside the drip line, including their seams.
  wet=max(wet,water*edge*max(up,0.)*exposure);
`:kind==='granite'&&!vertexColors?`
  wet=max(wet,water*.61*shade);
`:''}
roughnessFactor=mix(roughnessFactor,${kind==='fired'?'.21':'.3'},wet);
diffuseColor.rgb*=1.-.36*wet;
float snow=climate.w*exposure*smoothstep(.39,1.08,up+.88*patina);
${kind==='fired'?`
  // Powder fills the pans instead of tracing a bright grid on
  // every ridge. Keep the vertical drip lips readable at a distance.
  float coat=smoothstep(.21,.74,up+.17*patina);
  float leeward=smoothstep(3.24,4.16,housePos.z);
  // Powder holds at the tile laps, especially on the sheltered slope.
  // Reuse mineral grain so exposed clay reappears in broken patches.
  float drift=smoothstep(-.21,.18,deposit+.46*patina+.11*lap);
  float hold=.43+.29*channel+.19*drift+.13*leeward;
  snow=mix(snow,climate.w*coat*min(1.,hold),.81);
`:kind==='granite'&&vertexColors?`
  // Broken shelves take snow on their ledges, leaving joints exposed.
  snow*=clamp(.76+.43*pocket-.64*fault-.29*seep,.13,1.);
`:''}
${plane==='bridge'?`
  float drift=texture2D(powder,housePos.xz*vec2(.34,.48)).b-.5;
  float track=abs(housePos.z-2.8+.065*sin(housePos.x*2.)+.49*drift);
  snow*=clamp(.79+1.28*drift+.23*patina,.19,1.);
  float cover=smoothstep(5.15,5.89,-housePos.x+.52*patina);
  float broken=smoothstep(.14,.62,track+.19*patina);
  // Water sits in broken patches by the sockets, not on upright rails.
  float rail=smoothstep(.14,.39,housePos.y);
  float pool=wet*water*(1.-rail)*smoothstep(.34,.79,.38*edge+.68*contact+.29*(1.-path)+.82*patina);
  roughnessFactor=mix(roughnessFactor,.17,pool);
  diffuseColor.rgb+=vec3(.021,.034,.046)*pool*climate.x;
  // On the handrail the wind scours the crown and leaves a soft lip.
  snow*=cover*mix(.032+.968*broken,.64+.36*smoothstep(-.14,.13,drift+patina),rail);
  roughnessFactor=mix(roughness,roughnessFactor,cover);
`:''}
${paving?`
  snow*=clamp(.19+.77*border+.39*recess+.59*grain,.06,1.);
`:''}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.94),snow);
roughnessFactor=mix(roughnessFactor,.94,snow);
${plane==='bridge'?deckLight:''}
`;
}
