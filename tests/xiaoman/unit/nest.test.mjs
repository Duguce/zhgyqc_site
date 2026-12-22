import assert from 'node:assert/strict';
import test from 'node:test';
import { sunVisibility } from '../../../scripts/xiaoman/nest/lighting/atmosphere.js';
import { dampness } from '../../../scripts/xiaoman/nest/materials/patina.js';
import { previewWeather } from '../../../themes/qinglan/assets/js/weather/source.mjs';

test('Invalid preview inputs are ignored or bounded', () => {
  assert.equal(previewWeather(new URLSearchParams('weather=unknown')),null);
  const sample = previewWeather(new URLSearchParams('weather=snow&temp=oops&wind=9&intensity=-3'));
  assert.deepEqual([sample.temperature,sample.wind,sample.intensity],[-6,1,0]);
});

test('Rain collects in both layers and a sunlit tile dries before its channel', () => {
  const film = {x:0, y:0};
  dampness(film, 5, .9, 0);
  assert.ok(film.x > .89 && film.y > .89);
  const shaded = {...film};
  dampness(film, 10, 0, 1);
  dampness(shaded, 10, 0, 0);
  assert.ok(film.x < film.y && film.y < .9);
  assert.ok(film.x < shaded.x && film.y < shaded.y);
  dampness(film, 600, 0, 1);
  assert.ok(film.x < .001 && film.y < .001);
});

test('Changing frame rate or pausing does not change the drying curve', () => {
  const film = {x:.9, y:.9};
  const sample = {...film};
  dampness(film, 0, 0, .8);
  assert.deepEqual(film, sample);
  dampness(film, 8, 0, .8);
  for (let i=0; i<480; i++) dampness(sample, 1/60, 0, .8);
  assert.ok(Math.abs(sample.x-film.x) < 1e-10);
  assert.ok(Math.abs(sample.y-film.y) < 1e-10);
});

test('Only unobstructed sun produces shafts, pine shadows and lit dust', () => {
  assert.equal(sunVisibility('Clear', .1), .9);
  let previous = 1;
  for (let i=0; i<=100; i++) {
    const direct = sunVisibility('Clouds', i / 100);
    assert.ok(direct >= 0 && direct <= previous);
    previous = direct;
  }
  assert.equal(previous, 0);
  for (const sky of ['Rain', 'Snow', 'Fog', 'Overcast']) {
    assert.equal(sunVisibility(sky, .3), 0);
  }
});
