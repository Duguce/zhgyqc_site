// Sample the same irregular stands on the waterfall, cliff and pine cards.
// Compute at mesh vertices in rest space so gusts never move the colour
// boundaries across the branches. No new seasonal texture sets are needed.
export const stands=`
  varying vec2 stand;
  vec2 woodland(vec3 p){
    vec2 a=p.xy+vec2(.68,-.37)*p.z;
    float ridge=sin(a.x*1.54+.71*sin(a.y*2.1))+cos(a.y*1.13-.64*a.x);
    float cluster=sin(3.1*a.y-2.4*a.x)+sin(4.2*a.x+a.y);
    return vec2(.5+.18*ridge+.096*cluster,smoothstep(-3.,11.,p.y));
  }
`;

export const canopy=`
  varying vec2 stand;
  uniform vec4 seasons,conditions;
  vec3 landscape(vec3 c,float deciduous){
    // Separate foliage from neutral granite, warm rock and blue water.
    // The source plates are sampled in linear light.
    float luma=dot(c,vec3(.24,.68,.08));
    float leaf=smoothstep(.062,.36,min(c.g-c.b,c.g-.69*c.r)/(luma+.02));
    float tips=smoothstep(.024,.235,luma);
    float patchiness=smoothstep(.24,.69,stand.x+.16*tips);
    float broadleaf=patchiness*deciduous;
    vec3 bud=vec3(1.28,1.22,.84)*c+vec3(.016,.026,.005)*tips;
    vec3 green=c*vec3(.78,1.06,.92);
    vec3 maple=mix(vec3(2.28,.98,.20),vec3(2.23,.315,.10),smoothstep(.56,.88,stand.x));
    vec3 amber=mix(c*vec3(1.15,.92,.78),luma*maple,broadleaf);
    vec3 cold=mix(c,vec3(.98,1.,1.06)*luma,.48+.39*broadleaf);
    vec3 foliage=seasons.x*cold+seasons.y*bud+seasons.z*green+seasons.w*amber;
    vec3 result=mix(c,foliage,leaf);
    result*=1.-conditions.z*(.19-.085*leaf)*(1.-tips);
    // Only sun-facing branch tips catch the first dusting. Rock stays
    // visible between stands, including at full snowfall.
    float snow=conditions.w*leaf*smoothstep(.015,.19,luma+.044*stand.x);
    vec3 ice=vec3(.74,.84,.96)*(.38+.44*tips+.25*stand.y);
    return mix(result,ice,min(.93,snow*(.7+.31*stand.y)));
  }
`;
