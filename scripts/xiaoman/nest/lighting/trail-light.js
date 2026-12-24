import * as T from 'three';
import {random} from '../core/studio.js';
import {bayPitch,bays,boards,landing,plankPitch,plankStart,platformBoards,platformHalf,platformRail,railHalf,trestle} from '../architecture/trail.js';

// Project the sun-facing rail onto the walkway. The second light is
// fitted to the room and fills the exterior shadows. Restore some of
// that contrast with a soft footprint that follows the same solar ray.
export const deck = `
  float path=1.-smoothstep(.15,.713,abs(housePos.z-2.8)+.156*fibre);
  float span=fwidth(housePos.x);
  float joint=abs(mod(housePos.x+${-plankStart},${plankPitch})-${plankPitch/2});
  float edge=1.-smoothstep(max(0.,.005-.5*span),.024+.5*span,joint);
  edge=mix(edge,${.029/plankPitch},smoothstep(.04,.18,span));
  float run=${trestle(0)}-housePos.x;
  // The outer landing rail and the narrower span each end on a pair
  // of posts at the first bent. Project both before combining shadows.
  vec2 rails=vec2(${platformRail},${railHalf});
  vec2 startBay=vec2(0.,1.),endBay=vec2(1.,${bays}.);
  vec2 across=housePos.z-2.8+rails;
  vec2 rayX=run+across*sunlight.x;
  vec2 rayY=housePos.y+across*sunlight.y;
  vec2 penumbra=.012+.023*max(across,0.)+.55*fwidth(rayY);
  vec2 postX=abs(rayX-${bayPitch}*clamp(floor(rayX/${bayPitch}+.5),startBay,endBay));
  vec2 band=min(abs(rayY-.31)-.035,abs(rayY-.77)-.067);
  vec2 screenEdge=max(band,max(${bayPitch}*startBay-rayX,rayX-${bayPitch}*endBay));
  vec2 upright=max(postX-.063,rayY-.919);
  vec2 occlusion=(1.-smoothstep(-penumbra,penumbra,min(upright,screenEdge)))*smoothstep(0.,.08,across);
  vec2 baseX=abs(run-${bayPitch}*clamp(vec2(floor(run/${bayPitch}+.5)),startBay,endBay));
  vec2 baseZ=abs(abs(housePos.z-2.8)-rails);
  vec2 shoe=max(max(baseX,baseZ)-.072,0.);
  float contact=exp(-16.*min(shoe.x,shoe.y));
  float railShade=max(occlusion.x,occlusion.y)*sunlight.z;
  diffuseColor.rgb*=1.+.23*path-.46*edge-.38*contact;
  float scuff=path*smoothstep(.07,.26,patina-.44*fibre);
  roughnessFactor-=.115*path+.057*scuff;
  // Wet fibres gather around the rail sockets, clear of the worn path.
  float soakRing=facing*(1.-path)*smoothstep(.1,.8,contact+.29*weather+.31*fibre);
  diffuseColor.rgb*=1.+.13*scuff-.18*edge*film.y-.36*soakRing;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.054,.052,.027),.39*soakRing*weather);
  float polish=smoothstep(.69,.84,housePos.y)*facing;
  roughnessFactor=mix(roughnessFactor,.36+.11*weather,polish);
  vec2 at=vec2((housePos.x-(${landing}))/${boards*plankPitch},(housePos.z-2.8)/${2*platformHalf}+.5);
  vec4 litter=texture2D(scatter,at);
  float coverLeaf=facing*season.w*(1.-.8*climate.w);
  diffuseColor.rgb=diffuseColor.rgb*(1.-coverLeaf*litter.a)+coverLeaf*litter.rgb*.29;
  roughnessFactor=mix(roughnessFactor,.84,litter.a*coverLeaf);
`;

// Keep indirect light under the balustrade cool. Apply after snow
// deposition so that material changes don't erase the shadow.
export const deckLight = `
  // Dappled light from overhanging boughs at the mountain end.
  // A soft mip keeps the projected needles stable at grazing angles.
  vec2 pineUV=vec2((housePos.x+12.4-1.18*sunlight.x)*.193,
    .88-(housePos.z-1.7)*.27+.19*(sunlight.y-.8));
  vec2 fade=smoothstep(vec2(0.),vec2(.15),min(pineUV,1.-pineUV));
  float bough=textureLod(crown,pineUV+flutter,4.45).a*fade.x*fade.y;
  float lightBreak=clamp(railShade+.84*bough*sunlight.z,0.,1.);
  diffuseColor.rgb*=1.+.23*sunlight.z*path-lightBreak*vec3(.53,.48,.37);
  diffuseColor.rgb*=1.-.25*contact;
`;

export const dressedSteps = `
  float border=smoothstep(.35,.78,abs(course.x)+.1*grain);
  float recess=1.-smoothstep(0.,.074+fwidth(course.y),course.y);
  float margin=abs(course.x);
  float sideGap=abs(margin-.766);
  float station=course.w<0.?min(abs(course.w+3.67),-course.w):
    abs(course.w-3.*floor(course.w/3.+.5));
  float foot=length(max(vec2(.39*station,abs(margin-.884))-.104,vec2(0.)));
  float corner=exp(-21.*sideGap);
  float cavity=max(corner*.65,exp(-17.*foot));
  float coarse=texture2D(normalMap,housePos.xz*.57).b-.5;
  float stain=smoothstep(.04,.38,.45*grain+.46*seep+.62*coarse-patina)*border;
  float wornStone=ledge*(1.-border)*(1.-recess);
  diffuseColor.rgb*=course.z*(.78+.56*ledge-.12*border-.39*ledge*recess+.31*coarse);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.056,.079,.023),stain*.73);
  float wetMargin=film.y*max(border*recess,cavity)*smoothstep(-.21,.14,coarse+.39*grain);
  diffuseColor.rgb*=1.-.5*cavity-.24*wetMargin;
  roughnessFactor=clamp(roughnessFactor-.16*wornStone+.13*stain,.44,.97);
`;

// Bake the scatter once in deck coordinates. A few overlapping leaves
// collect beside the rails. Painting into the board material avoids a
// second depth surface and keeps the tiny stems filtered in distant views.
export function leafFall(){
  const rand=random(1071),map=document.createElement('canvas');
  map.width=1024;map.height=Math.round(288*platformHalf);
  const ctx=map.getContext('2d');
  const leaf=new Path2D('M0 3 L-4 4 -3 2 -7 -1 -3 -1 -4 -5 -1 -3 0 -8 1 -3 5 -5 3 -1 7 -1 3 2 4 4 Z');
  for(let i=0;i<29;i++){
    const board=1+Math.floor((boards-2)*rand());
    const apron=board>=boards-platformBoards?platformRail-railHalf:0;
    const z=(i%2?1:-1)*(.52+.23*rand()+apron);
    const count=1+Math.floor(rand()*4);
    for(let j=0;j<count;j++){
      ctx.save();
      const lateral=i%9===0&&j===0?z*.44:z+.12*(rand()-.5);
      const along=board+.5+.53*(rand()-.5);
      ctx.translate(along*map.width/boards,(.5+lateral/(2*platformHalf))*map.height);
      ctx.rotate(6.28*rand());
      const size=.46+.68*rand();
      ctx.scale(size*.84,size);
      ctx.translate(.54,1.2);
      ctx.fillStyle='rgba(18,8,4,.66)';ctx.fill(leaf);
      ctx.translate(-.54,-1.2);
      ctx.fillStyle=['#ae5626','#cf8033','#926133','#bc4320','#d49a43'][Math.floor(rand()*5)];
      ctx.fill(leaf);
      ctx.strokeStyle='rgba(255,207,114,.67)';
      ctx.lineWidth=.68;
      ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(0,3);ctx.lineTo(-1,7);
      ctx.moveTo(0,2);ctx.lineTo(-3,-.2);ctx.moveTo(0,2);ctx.lineTo(3,-.2);ctx.stroke();
      ctx.restore();
    }
  }
  const texture=new T.CanvasTexture(map);
  texture.colorSpace=T.SRGBColorSpace;
  texture.premultiplyAlpha=true;
  texture.anisotropy=4;
  return texture;
}
