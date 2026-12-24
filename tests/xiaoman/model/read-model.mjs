import assert from 'node:assert/strict';
import {sharp} from '../../../scripts/xiaoman/authoring/textures/lossless.mjs';
import {GLTFLoader,Texture} from '../../../scripts/xiaoman/model/gltf.mjs';

export async function readModel(buffer) {
  const decoded=new Set();
  const loader=new GLTFLoader().register(parser=>({
    name:'EXT_texture_webp',
    async loadTexture(index) {
      const image=parser.json.images[parser.json.textures[index].extensions.EXT_texture_webp.source];
      assert.equal(image.mimeType,'image/webp');
      const bytes=Buffer.from(await parser.getDependency('bufferView',image.bufferView));
      const {info:{width,height,channels},data}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
      assert.equal(channels,3);
      assert.equal(data.length,width*height*3);
      decoded.add(image.name);
      return new Texture({width,height});
    }
  }));
  const {scene,animations}=await loader.parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'');
  assert.deepEqual(decoded,new Set(['down','mask','bib','linen','silk','plume','cloud','left','right']));
  return {scene,animations};
}
