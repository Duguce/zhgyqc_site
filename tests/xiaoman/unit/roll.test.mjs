import test from 'node:test';
import assert from 'node:assert/strict';
import {sequence,roll} from '../../../assets/xiaoman/nest/rangefinder/roll.mjs';

test('Camera follows wall groups and retains unlisted photos in publication order',()=>{
  const layout = {
    frames:['extra','a','b','c','a'].map((key,id)=>({id,key})),
    groups:{lake:['b',['missing','a']],ridge:['c']},
    landscape:['lake','ridge'],portrait:['ridge','lake']
  };
  assert.deepEqual(sequence(layout,false),[2,1,3,0,4]);
  assert.deepEqual(sequence(layout,true),[3,2,1,0,4]);
});

test('A late frame cannot overwrite a newer choice or restart a closed LCD',async()=>{
  const pending = {};
  const changes = [];
  const film = roll(['a','b','c'],'a',
    id=>new Promise(resolve=>{pending[id]=resolve;}),
    (i,image)=>changes.push([i,image]));
  const first = film.step(1);
  const next = film.step(1);
  pending.c('C');
  await next;
  pending.b('B');
  await first;
  const last = film.step(-1);
  film.cancel();
  pending.b('late');
  await last;
  assert.deepEqual(changes,[[2,'C']]);
});

test('A failed preview keeps the previous link and a second step retries it',async()=>{
  const changes = [];
  let failed = false;
  const film = roll(['a','b','c'],'a',id=>{
    if (!failed) {failed = true; throw Error('offline');}
    return id;
  },(...args)=>changes.push(args));
  await film.step(-1);
  await film.step(-1);
  await film.step(4);
  assert.deepEqual(changes,[[0,null,true],[2,'c'],[0,'a']]);
});
