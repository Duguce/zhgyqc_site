// The rig already owns the pose. Read its SVG transforms and eyelid opacity
// synchronously with serialization, before decoding can yield to another pose.
function pupil(root,side,offset) {
  let x=670,y=552;
  for(let node=root.querySelector('#pupil_'+side);node && node!==root;node=node.parentNode) {
    const list=node.transform.baseVal;
    for(let i=list.numberOfItems-1;i>=0;i--) {
      const m=list.getItem(i).matrix;
      [x,y]=[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
    }
  }
  const opacity=root.querySelector('#open_'+side).getAttribute('opacity');
  const scale=570*1.64/1920;
  return {id:side,x:1220+(x-560)*scale,y:760+(y+76)*scale+570*(offset-.742),
    open:opacity===null || Number(opacity)>.35};
}

export function portrait(host) {
  const xml = new XMLSerializer();
  let paws;
  return async ()=>{
    if (!host?.classList.contains('at-desk')) return {eyes:[]};
    const root=host.shadowRoot.querySelector('#xiaoman');
    const offset=Number(host.style.getPropertyValue('--peek')) || 0;
    const eyes=['L','R'].map(id=>pupil(root,id,offset));
    // The paw geometry is fixed at the rail. Reuse it and avoid a deep
    // clone of the character's paths on every refresh.
    paws ??= xml.serializeToString(host.shadowRoot.querySelector('.paws'))
      .replace('<svg ','<svg width="1000" height="1000" ');
    const body=xml.serializeToString(root)
      .replace('width="1200"','x="-320" width="1640"')
      .replace('height="840"','y="'+(-92+offset*1000)+'" height="1148"');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1640" height="1000" viewBox="-320 0 1640 1000">'+
      '<defs><clipPath id="rail"><rect x="-320" width="1640" height="651"/></clipPath></defs>'+
      '<style>.paws ellipse{fill:url(#contact)}</style><g clip-path="url(#rail)">'+body+'</g>'+paws+'</svg>';
    const img=new Image();
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    try {
      img.src=url;
      await img.decode();
      return {img,eyes};
    } finally { URL.revokeObjectURL(url); }
  };
}
