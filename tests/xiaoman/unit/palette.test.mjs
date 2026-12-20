import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {coatTint} from '../../../assets/xiaoman/core/coat.mjs';
import {inks} from '../../../scripts/xiaoman/model/palette.mjs';

const svg=readFileSync(new URL('../../../assets/xiaoman/art/xiaoman.svg',import.meta.url),'utf8');

test('the model build follows SVG colour edits and rejects missing gradients',()=>{
  const original=inks(svg);
  const edited=svg.replace(/(<linearGradient id="navy"[^>]*>\s*<stop stop-color=")#[\da-f]+/i,'$1#5987a1');
  assert.equal(inks(edited).navy[0],'#5987a1');
  assert.notEqual(original.navy[0],inks(edited).navy[0]);
  assert.throws(()=>inks(svg.replace('id="iris"','id="removed"')),/iris/);
});

test('the coat keeps the same daylight, low sun and weather priorities',()=>{
  assert.equal(coatTint({},0),inks(svg).face[1]);
  assert.equal(coatTint({},-.82),'#ffe1bf');
  assert.equal(coatTint({},.82),'#ffe1bf');
  for(const sky of ['rain','fog','snow']){
    assert.equal(coatTint({[sky]:true},.9),'#f4f7fc');
    assert.equal(coatTint({[sky]:true,night:true},-.9),'#ebeefe');
  }
});
