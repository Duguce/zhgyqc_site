import assert from 'node:assert/strict';
import test from 'node:test';
import { lighting, settle, times } from '../../../assets/xiaoman/nest/environment/light.mjs';
import { previewWeather, skies } from '../../../themes/qinglan/assets/js/weather/source.mjs';
import { localSky } from '../../../themes/qinglan/assets/js/weather/sky.mjs';

function sample(sky,period,temp=18,dark=false) {
  const data = previewWeather(new URLSearchParams({weather:sky,period,temp}));
  return lighting(data,{...localSky(data,0),progress:times[period]},[0,1,0,0],dark);
}

test('Each window sky and time has finite paint values in both themes', () => {
  for (const sky of skies) for (const period of Object.keys(times)) {
    const a = sample(sky,period), b = sample(sky,period,-18,true);
    for (const scene of [a,b]) for (const v of Object.values(scene.vars)) {
      assert.doesNotMatch(String(v), /NaN|Infinity|undefined/);
    }
    assert.equal(a.vars.zenith,b.vars.zenith);
    assert.ok(a.vars.light>b.vars.light);
    if (period === 'night') assert.ok(a.lamp);
  }
  assert.equal(sample('clear','day').lamp,false);
  assert.equal(sample('clear','night').vars.sunshine,0);
  assert.ok(sample('fog','day').vars.fog > sample('clouds','day').vars.fog);
  assert.ok(sample('clear','morning').vars['sun-pos'] < sample('clear','afternoon').vars['sun-pos']);
});

test('Dawn and dusk share a continuous horizon on both sides of sunrise and sunset', () => {
  const now = Date.UTC(2026,11,17);
  const data = {...previewWeather(new URLSearchParams('weather=clear')),sunrise:now/1000,sunset:now/1000+36000};
  for (const boundary of [data.sunrise,data.sunset]) {
    const [before,after] = [-1,1].map(dt=>lighting(data,localSky(data,boundary*1000+dt),[1,0,0,0],false).vars);
    assert.equal(before.horizon,after.horizon);
    assert.ok(Math.abs(before.light-after.light)<.001);
  }
});

test('Snow cover settles and thaws with temperature, independent of frame rate', () => {
  assert.ok(sample('snow','day',-9).snow > sample('snow','day',2).snow);
  assert.equal(sample('rain','day',-2).snow,0);
  assert.ok(settle(1,0,-8,false,12) > settle(1,0,8,false,12));
  assert.ok(settle(1,0,8,true,12) < settle(1,0,8,false,12));
  assert.ok(Math.abs(settle(settle(0,1,-8,false,1),1,-8,false,1)-settle(0,1,-8,false,2))<1e-8);
});

test('Invalid preview inputs are ignored or bounded', () => {
  assert.equal(previewWeather(new URLSearchParams('weather=unknown')),null);
  const sample = previewWeather(new URLSearchParams('weather=snow&temp=oops&wind=9&intensity=-3'));
  assert.deepEqual([sample.temperature,sample.wind,sample.intensity],[-6,1,0]);
});

test('The sun moves across the floor, moonlight softens in rain and wind affects the bell', () => {
  const light = (sky,time,season='summer',wind=.2) => {
    const data = previewWeather(new URLSearchParams({weather:sky,period:time,wind}));
    return lighting(data,{...localSky(data,0),progress:times[time]},
      ['winter','spring','summer','autumn'].map(key=>+(season===key)),false).vars;
  };
  assert.ok(parseFloat(light('clear','morning')['beam-x']) > parseFloat(light('clear','afternoon')['beam-x']));
  assert.ok(light('clear','night')['moon-cast'] > light('rain','night')['moon-cast']);
  assert.ok(light('clear','day').shade > light('clear','day','winter').shade);
  assert.ok(parseFloat(light('clear','day','summer',-1).pendulum) > parseFloat(light('clear','day').pendulum));
});

test('Desk shadows follow the sun and reflected light follows weather and time', () => {
  const light = (sky,period,temp) => sample(sky,period,temp).vars;
  assert.ok(light('clear','morning')['cast-x']>0);
  assert.ok(light('clear','afternoon')['cast-x']<0);
  assert.ok(light('clear','dusk')['rim-light']>light('rain','dusk')['rim-light']);
  assert.ok(light('snow','day',-6)['snow-light']>light('snow','day',2)['snow-light']);
  assert.equal(light('rain','day')['snow-light'],0);
  assert.ok(light('clear','night')['lamp-weight']>light('clear','day')['lamp-weight']);
});
