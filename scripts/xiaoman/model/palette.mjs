// Extract once at build time. No SVG fetch, DOM parsing or colour-space
// conversion on the animation clock. Fail loudly on renamed artwork.
export function inks(svg) {
  const groups={face:4,fur:4,under:3,navy:4,earBlue:6,honey:5,cover:3,
    scarfRed:4,paw:3,ink:3,blush:3,iris:5,pupil:2,gold:4};
  const result={};
  for(const match of svg.matchAll(/<(?:linear|radial)Gradient\b([^>]*)>([\s\S]*?)<\/(?:linear|radial)Gradient>/g)){
    const id=/\bid="([^"]+)"/.exec(match[1])?.[1];
    if(!Object.hasOwn(groups,id))continue;
    const stops=[...match[2].matchAll(/\bstop-color="(#[\da-f]{6})"/gi)];
    result[id]=stops.map(m=>m[1]);
  }
  for(const [id,n] of Object.entries(groups)){
    if(result[id]?.length!==n)throw Error('Check the Xiaoman SVG palette for '+id);
  }
  return result;
}
