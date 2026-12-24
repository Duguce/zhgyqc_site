import assert from 'node:assert/strict';
import {bakedLight} from '../../../scripts/xiaoman/nest/materials/baked-light.js';
import {precipitation} from '../../../scripts/xiaoman/nest/materials/precipitation.js';

// Exercise all shader interpolation branches before opening a browser.
for(const plane of ['inside','window','outside','floor','ceiling','bridge']){
  for(const kind of ['elm','nap','lime','chalk','washi']){
    const source=bakedLight(plane,kind);
    assert.match(source,/texture2D\(baked/);
    assert.doesNotMatch(source,/undefined|NaN/);
  }
}
for(const [plane,kind,expected] of [
  ['bridge','elm','path'],['','elm','endFace'],['','fired','channel'],
  ['','granite','shade'],['outside','lime','film.x']
]){
  const source=precipitation(plane,kind,false,false);
  assert.ok(source.includes(expected));
  assert.doesNotMatch(source,/undefined|NaN/);
}
