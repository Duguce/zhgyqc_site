import assert from 'node:assert/strict';
import test from 'node:test';
import {noiseField,vapourAt} from '../../../scripts/xiaoman/nest/landscape/vapour.js';
import {compactShaders,checkViewer,checkPasses} from '../../../scripts/xiaoman/build/shaders.mjs';

test('Nest keeps camera readback and rejects references to stripped texture copies',()=>{
  checkViewer('r.readRenderTargetPixelsAsync(); r.readRenderTargetPixels()');
  for(const name of ['copyTextureToTexture','copyFramebufferToTexture']){
    assert.throws(()=>checkViewer('r.'+name+'()'),/Restore Three viewer API/);
  }
});

test('The room profile keeps the reflection probe and camera rig and guards excluded passes',()=>{
  checkViewer('this.isInstancedMesh=true; probe.intersectObject(body); body.worldToLocal(point)');
  checkPasses('renderer.shadowMap.type = T.PCFSoftShadowMap; model.morphTargetInfluences[0]=1');
  for(const call of ['this.isMeshPhysicalMaterial=true','ray.distanceSqToSegment(a,b)','c.getStyle()'])
    assert.throws(()=>checkViewer(call),/Restore Three viewer/);
  for(const pass of ['renderer.toneMapping','T.VSMShadowMap','T.AnimationMixer','material.uniformsGroups'])
    assert.throws(()=>checkPasses(pass),/Restore Three viewer pass/);
});

test('The room profile leaves mixed conditions and instanced probe transforms intact',()=>{
  const glsl=[
    '#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )','unused();','#endif',
    '#if NUM_SPOT_LIGHT_COORDS > 0','unused();','#endif',
    '#if defined( USE_BATCHING ) || defined( USE_SKINNING )','animate();','#endif',
    '#ifdef USE_INSTANCING','vec4 p = instanceMatrix * position;','#endif',
    '#if NUM_DIR_LIGHT_SHADOWS > 0','shadow();','#endif'
  ].join('\n');
  const result=compactShaders('var test = '+JSON.stringify(glsl)+';');
  assert.doesNotMatch(result,/unused/);
  for(const word of ['animate','instanceMatrix','shadow'])assert.ok(result.includes(word));
});

test('Packed cloud noise preserves the waterfall sequence and wraps at the sun ray',()=>{
  let seed=108;
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const data=noiseField(rand);
  seed=108;
  for(let i=0;i<256*256;i++)assert.equal(data[2*i],Math.floor(rand()*256));
  for(const [x,y] of [[0,0],[255,0],[1,255],[123,77]]){
    const u=(x+.5)/256,v=(y+.5)/256;
    assert.equal(vapourAt(data,u,v),data[2*(x+256*y)+1]/255);
    assert.equal(vapourAt(data,u-1,v+1),vapourAt(data,u,v));
  }
  const corners=[1,511,255*512+1,256*512-1];
  assert.equal(vapourAt(data,0,0),corners.reduce((s,i)=>s+data[i],0)/1020);
});

test('Nest GLSL pruning preserves relief, skinning, lighting and nested alternative paths',()=>{
  const shader=[
    '#ifdef USE_DISPLACEMENTMAP','float carving;', '#endif',
    '#ifdef USE_TRANSMISSION','#if NUM_DIR_LIGHTS > 0','float unused;', '#endif',
    '#else','#include <skinning_vertex>','#endif',
    '#ifdef USE_SHEEN','float unused;','#endif',
    '#include <lights_lambert_fragment>'
  ].join('\n');
  const output=compactShaders('var chunk = '+JSON.stringify(shader)+';');
  assert.doesNotMatch(output,/unused/);
  for(const token of ['USE_DISPLACEMENTMAP','carving','skinning_vertex','lights_lambert_fragment'])
    assert.ok(output.includes(token));
  assert.equal(output.match(/#if/g).length,output.match(/#endif/g).length);
});
