import assert from 'node:assert/strict';
import test from 'node:test';
import { previewWeather } from '../../../themes/qinglan/assets/js/weather/source.mjs';

test('Invalid preview inputs are ignored or bounded', () => {
  assert.equal(previewWeather(new URLSearchParams('weather=unknown')),null);
  const sample = previewWeather(new URLSearchParams('weather=snow&temp=oops&wind=9&intensity=-3'));
  assert.deepEqual([sample.temperature,sample.wind,sample.intensity],[-6,1,0]);
});
