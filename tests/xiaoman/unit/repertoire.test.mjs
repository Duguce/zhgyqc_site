import test from 'node:test';
import assert from 'node:assert/strict';
import {duration} from '../../../assets/xiaoman/core/actions.mjs';
import {repertoire,response} from '../../../assets/xiaoman/core/repertoire.mjs';

test('Every controller cue has a physical response',()=>{
  assert.deepEqual(Object.keys(repertoire).sort(),Object.keys(duration).sort());
  for(const action of Object.keys(duration)){
    assert.deepEqual(response({action}),repertoire[action]);
  }
  assert.equal(response({action:'sleep'}).pose,'Curl');
  assert.equal(response({action:'feed'}).gesture,'Feed');
  assert.equal(response({action:'',rest:1}).pose,'Sit');
});
