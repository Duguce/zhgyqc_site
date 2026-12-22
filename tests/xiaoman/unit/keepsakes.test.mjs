import assert from 'node:assert/strict';
import test from 'node:test';
import { keepsakes } from '../../../assets/xiaoman/core/keepsakes.mjs';

test('Nest remembers one article, one letter and two distinct prints in viewing order', () => {
  const data = new Map();
  const storage = {getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v)};
  const site = keepsakes(storage), room = keepsakes(storage);
  site.bookmark('first',{progress:1});
  site.bookmark('second',{progress:.25, block:4, offset:.6});
  site.letter('winter');
  site.letter('spring');
  for (const id of ['a','b','a','c','c']) site.print(id);
  assert.deepEqual(room.book(),{id:'second',progress:.25,block:4,offset:.6});
  assert.equal(room.moment(),'spring');
  assert.deepEqual(room.photos(),['c','a']);
  assert.equal(data.size,3);
});

test('Unavailable or damaged Nest memory is safe to ignore', () => {
  for (const storage of [null, {getItem:()=>'{',setItem(){ throw Error('full'); }}]) {
    const room = keepsakes(storage);
    room.print('a');
    room.letter('summer');
    room.bookmark('test',{progress:.5});
    assert.deepEqual([room.book(),room.moment(),room.photos()],[null,null,[]]);
  }
  let raw;
  const room = keepsakes({getItem:()=>raw});
  raw = '{"id":"a","progress":5}';
  assert.equal(room.book(),null);
  raw = '{"id":"a","progress":0.6,"block":-1,"offset":2}';
  assert.deepEqual(room.book(),{id:'a',progress:.6});
  raw = '["one","one",null,{},2,"two","three"]';
  assert.deepEqual(room.photos(),['one','two']);
});

test('Tea and visits use bounded local time and forget only the Nest records', () => {
  const data = new Map([['xm.retreat.lamp','0'], ['film','keep']]);
  const memory = keepsakes({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)});
  assert.equal(memory.age('tea'),null);
  memory.stamp('tea',1000);
  memory.stamp('visit',2000);
  assert.equal(memory.age('tea',61000),60);
  assert.equal(memory.age('visit',1000),null);
  memory.bookmark('notes',{progress:.4});
  memory.letter('letter'); memory.print('forest'); memory.openPaper('a'); memory.savePapers(['a']);
  assert.ok(memory.forget());
  assert.deepEqual([...data],[['xm.retreat.lamp','0'], ['film','keep']]);
  assert.equal(keepsakes(null).forget(),false);
  assert.equal(keepsakes(null).age('tea'),null);
});

test('Paper IDs are deduplicated, independent of recent visits and safe with blocked storage', () => {
  const data = new Map();
  const room = keepsakes({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)});
  assert.equal(room.savePapers(['alpha', null, 'beta', 'alpha', '', 2]),true);
  room.openPaper('gamma');
  assert.deepEqual(room.papers(),['alpha','beta']);
  assert.equal(room.lastPaper(),'gamma');
  room.savePapers([]);
  assert.deepEqual(room.papers(),[]);
  assert.equal(keepsakes(null).savePapers(['alpha']),false);
  assert.deepEqual(keepsakes({getItem:()=>'{}'}).papers(),[]);
});
