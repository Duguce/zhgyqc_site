import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {Texture} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export async function readModel(buffer) {
  const decoded=new Set();
  const loader=new GLTFLoader().register(parser=>({
    name:'EmbeddedPNG',
    async loadTexture(index) {
      const image=parser.json.images[parser.json.textures[index].source];
      const png=Buffer.from(await parser.getDependency('bufferView',image.bufferView));
      assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
      const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
      const rgb=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
      assert.equal(rgb.length,(width*3+1)*height);
      decoded.add(image.name);
      return new Texture({width,height});
    }
  }));
  const {scene,animations}=await loader.parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'');
  assert.deepEqual(decoded,new Set(['down','mask','bib','linen','silk','plume','cloud','left','right']));
  return {scene,animations};
}
