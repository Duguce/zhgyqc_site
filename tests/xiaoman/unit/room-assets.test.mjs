import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {packGeometry} from '../../../scripts/xiaoman/build/packing.mjs';

test('Room gates all three models and linear reliefs before entry',()=>{
  const {room}=JSON.parse(readFileSync('scripts/xiaoman/assets.json','utf8'));
  const scene=room.filter(r=>r.phase==='scene');
  assert.deepEqual(scene.filter(r=>r.kind==='model').map(r=>r.key),['actor','camera','lanterns']);
  assert.equal(scene.find(r=>r.key==='silk').kind,'color');
  for(const key of ['portal','valleys','sprigs','irradiance','elm','fired','chalk']){
    assert.equal(scene.find(r=>r.key===key).kind,'linear');
  }
  assert.equal(room.find(r=>r.key==='browser').phase,'interaction');
});

test('Sparse packing keeps exact morph bytes, aligned views and duplicate offsets',()=>{
  const data=new Float32Array(300);
  data[7]=-0;
  data[289]=.375;
  const attr={type:'VEC3',componentType:5126,count:100,bufferView:0};
  const buffers=[data.buffer,Buffer.from('same'),Buffer.from('same')];
  const json={bufferViews:buffers.map(({byteLength})=>({byteLength})),accessors:[attr],
    meshes:[{primitives:[{targets:[{POSITION:0}]}]}]};
  packGeometry({json,buffers}).afterParse();
  assert.equal(attr.sparse.count,2);
  const ids=buffers[attr.sparse.indices.bufferView],values=buffers[attr.sparse.values.bufferView];
  const restored=Buffer.alloc(data.byteLength);
  for(let i=0;i<attr.sparse.count;i++)values.copy(restored,12*ids.readUInt16LE(i*2),12*i,12*i+12);
  assert.deepEqual(restored,Buffer.from(data.buffer));
  assert.equal(json.bufferViews[1].byteOffset,json.bufferViews[2].byteOffset);
  for(const view of json.bufferViews)assert.equal(view.byteOffset%4,0);
});
