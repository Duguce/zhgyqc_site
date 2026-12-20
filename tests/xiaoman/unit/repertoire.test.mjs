import test from 'node:test';
import assert from 'node:assert/strict';
import {duration} from '../../../assets/xiaoman/core/actions.mjs';
import {repertoire,response} from '../../../assets/xiaoman/core/repertoire.mjs';

test('Every controller cue has a physical response and safe desk and floor variants',()=>{
  assert.deepEqual(Object.keys(repertoire).sort(),Object.keys(duration).sort());
  for(const action of Object.keys(duration)){
    const desk=response({action},true,false);
    assert.equal(desk.pose,'Stand',action);
    assert.ok(!['Jump','Lick','Groom','Wash'].includes(desk.gesture), action);
    assert.equal(response({action},false,true).gesture,'');
  }
  assert.equal(response({action:'sleep'},false,false).pose,'Curl');
  assert.equal(response({action:'feed'},false,false).gesture,'Feed');
  assert.equal(response({action:'',rest:1},false,false).pose,'Sit');
});
