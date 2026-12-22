import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader,Texture} from '../../../scripts/xiaoman/model/gltf.mjs';
import {roomModel} from '../../../scripts/xiaoman/nest/core/model.js';

// The user-facing room reads only our two generated GLBs. Fail the art
// build if an exporter change would silently diverge from Three's loader.
export async function checkRoomModel(file,reference){
  const data=await readFile(file);
  const binary=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  const scene=await roomModel(binary,()=>new Texture());
  const original=reference||(await new GLTFLoader().parseAsync(binary,'')).scene;
  original.updateMatrixWorld(true);
  function compare(obj,ref){
    assert.equal(obj.children.length,ref.children.length);
    if(ref!==original)assert.equal(obj.name,ref.name);
    assert.equal(obj.isBone,ref.isBone);
    assert.deepEqual(obj.matrixWorld.elements,ref.matrixWorld.elements);
    if(ref.isMesh){
      const g=obj.geometry,h=ref.geometry;
      assert.deepEqual(g.index.array,h.index.array);
      for(const [key,attr] of Object.entries(h.attributes))assert.deepEqual(g.attributes[key].array,attr.array);
      assert.deepEqual(obj.morphTargetDictionary,ref.morphTargetDictionary);
      assert.deepEqual(obj.morphTargetInfluences,ref.morphTargetInfluences);
      for(const [key,targets] of Object.entries(h.morphAttributes))
        targets.forEach((a,i)=>assert.deepEqual(g.morphAttributes[key][i].array,a.array));
      for(const key of ['name','color','side','metalness','roughness','vertexColors'])
        assert.deepEqual(obj.material[key],ref.material[key]);
      assert.equal(!!obj.material.map,!!ref.material.map);
      if(ref.isSkinnedMesh){
        assert.deepEqual(obj.skeleton.boneInverses,ref.skeleton.boneInverses);
        assert.deepEqual(obj.skeleton.bones.map(b=>b.name),ref.skeleton.bones.map(b=>b.name));
      }
    }
    ref.children.forEach((child,i)=>compare(obj.children[i],child));
  }
  compare(scene,original);
  await assert.rejects(roomModel(binary.slice(0,-4)));
  return scene;
}
