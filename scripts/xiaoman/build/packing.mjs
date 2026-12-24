// The pinned exporter writes one aligned buffer per view. Keep every float
// bit, including signed zero. A blink need only store the vertices it moves.
export function packGeometry(writer) {
  return {afterParse() {
    const {json,buffers}=writer;
    const views=json.bufferViews;
    if (views.length!==buffers.length) throw Error('Unexpected GLTFExporter layout');
    const sparse=new Map();
    for (const mesh of json.meshes) for (const primitive of mesh.primitives) {
      for (const target of primitive.targets || []) for (const id of Object.values(target)) {
        const attr=json.accessors[id];
        if (attr.type!=='VEC3' || attr.componentType!==5126 || attr.count>65535 || attr.byteOffset) continue;
        const bytes=Buffer.from(buffers[attr.bufferView]);
        if (bytes.length!==12*attr.count) throw Error('Interleaved morph data');
        const indices=[], values=[];
        for(let i=0;i<attr.count;i++){
          const xyz=bytes.subarray(i*12,i*12+12);
          if (xyz.some(byte=>byte!==0)) {
            indices.push(i);
            values.push(xyz);
          }
        }
        if (!indices.length || indices.length*14+200>=bytes.length) continue;
        sparse.set(attr.bufferView,{attr,indices,values});
      }
    }
    // Preserve the original view indices. New index views follow the originals.
    for (const [id,{attr,indices,values}] of sparse) {
      const indexBytes=Buffer.alloc(indices.length*2);
      indices.forEach((index,i)=>indexBytes.writeUInt16LE(index,i*2));
      const indexView=views.push({buffer:0,byteLength:indexBytes.length})-1;
      buffers.push(indexBytes);
      buffers[id]=Buffer.concat(values);
      views[id]={buffer:0,byteLength:buffers[id].length};
      delete attr.bufferView;
      delete attr.byteOffset;
      attr.sparse={count:indices.length,indices:{bufferView:indexView,componentType:5123},values:{bufferView:id}};
    }
    let offset=0;
    const unique=new Map();
    for (const [i,view] of views.entries()) {
      const src=Buffer.from(buffers[i]);
      const key=src.toString('base64');
      if (unique.has(key)) {
        view.byteOffset=unique.get(key);
        buffers[i]=Buffer.alloc(0);
        continue;
      }
      unique.set(key,offset);
      view.byteOffset=offset;
      const padding=(4-src.length%4)%4;
      if (padding) buffers[i]=Buffer.concat([src,Buffer.alloc(padding)]);
      offset+=src.length+padding;
    }
    writer.byteOffset=offset;
  }};
}
