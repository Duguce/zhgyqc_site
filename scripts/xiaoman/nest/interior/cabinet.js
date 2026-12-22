import * as T from 'three';
import {box,group,mesh,surface} from '../core/studio.js';

// The front elevation is 1024 × 1536. Keep the frame, boards and base
// solid, and recess each still life separately. The shallow relief only
// changes parallax. Its light and contact detail come from the photograph.
const tiers=[
  [20,316,[[40,124,251],[261,230,490],[589,86,710],[772,75,973]]],
  [336,580,[[117,469,346],[400,432,526],[701,360,957]]],
  [600,837,[[79,746,326],[374,674,546],[625,716,975]]],
  [857,1102,[[54,872,273],[302,961,539],[668,985,921]]]
];
const width=1.64,scale=width/1024,top=2.58,face=.263;
const ramp=(v)=>T.MathUtils.smoothstep(v,0,1);

export function cabinet(scene,m){
  const shelf=group(scene,2.63,0,.56,'decor');
  const art=surface(0xfffdf9,{map:m.cabinet,vertexColors:true,roughness:.92,envMapIntensity:.38});
  const y=v=>top-scale*v;
  function panel(x0,y0,x1,y1,items){
    const g=new T.PlaneGeometry((x1-x0)*scale,(y1-y0)*scale,items?72:1,items?18:1);
    const {position,uv}=g.attributes;
    const tones=new T.BufferAttribute(new Float32Array(uv.count*3).fill(1),3);
    g.setAttribute('color',tones);
    for(let i=0;i<uv.count;i++){
      const x=x0+(x1-x0)*uv.getX(i),v=y1-(y1-y0)*uv.getY(i);
      uv.setXY(i,x/1024,1-v/1536);
      if(!items)continue;
      let depth=0;
      for(const [left,crown,right] of items){
        const span=Math.min(37,(right-left)*.33);
        const f=ramp((x-left+9)/span)*ramp((right-x+9)/span)*ramp((v-crown+8)/30);
        const round=right-left<180;
        const arc=Math.max(0,1-((2*x-left-right)/(right-left))**2);
        // Convex pottery, flatter spines, and a shadow beneath the shelf above.
        depth=Math.max(depth,f*(round?.035+.028*arc:.036+.012*Math.sin(left)));
      }
      position.setZ(i,-.102+depth);
      const light=1-.18*(1-ramp((v-y0)/49))-.12*(1-ramp((y1-v)/23));
      tones.setXYZ(i,light,light,light);
    }
    if(items)g.computeVertexNormals();
    mesh(shelf,g,art,(x0+x1-1024)*scale/2,y((y0+y1)/2),face);
  }
  const rail=22;
  for(const side of [-1,1]){
    const x=side*(width-rail*scale)/2;
    box(shelf,m.oak,x,(top+y(1536))/2,0,rail*scale,1536*scale,.524,.003);
    panel(side<0?0:1024-rail,0,side<0?rail:1024,1536);
    for(const end of [-1,1])box(shelf,m.oak,.749*side,.062,end*.192,.101,.124,.106,.007);
  }
  function board(a,b){
    box(shelf,m.oak,0,y((a+b)/2),0,width-2*rail*scale,(b-a)*scale,.524);
    panel(rail,a,1024-rail,b);
  }
  board(0,20);
  tiers.forEach(([a,b,items],i)=>{
    panel(rail,a,1024-rail,b,items);
    board(b,tiers[i+1]?.[0]??1536);
  });
  box(shelf,m.wood,0,top+.018,0,1.706,.036,.571,.008);
  box(shelf,m.oak,0,.1,0,1.63,.054,.509,.006);
  box(shelf,m.oak,0,1.35,-.23,width-.05,2.45,.046);
  return shelf;
}
