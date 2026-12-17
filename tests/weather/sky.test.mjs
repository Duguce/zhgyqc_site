import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localSky, moonPath, moonPhase, seasonBlend } from '../../themes/qinglan/assets/js/weather/sky.mjs';

test('daylight and twilight follow absolute city times across a cached sunrise', () => {
  const forecast = { sunrise: 10000, sunset: 50000, day: false };
  for (const [seconds, day, progress, twilight] of [
    [8200, false, null, -.5], [10000, true, 0, -1], [30000, true, .5, 0],
    [49999, true, null, null], [50000, false, 0, 1], [51800, false, null, .5],
    [73200, false, .5, 0]
  ]) {
    const sky = localSky(forecast, seconds * 1000);
    assert.equal(sky.day, day);
    if (progress !== null) assert.equal(sky.progress, progress);
    if (twilight !== null) assert.equal(sky.twilight, twilight);
  }
  assert.equal(localSky({day: false}, 0).day, false);
  assert.equal(localSky({day: true, twilight: 1, sun: 1}, 0).progress, 1);
});

test('season rolls over at midnight in the configured city', () => {
  for (const [month, season] of [[2, 'spring'], [5, 'summer'], [8, 'autumn'], [11, 'winter']]) {
    const midnight = Date.UTC(2026, month, 1) - 8 * 3600000;
    assert.equal(localSky({utcOffset: 28800}, midnight).season, season);
    assert.notEqual(localSky({utcOffset: 28800}, midnight - 1).season, season);
    assert.notEqual(localSky({utcOffset: 0}, midnight).season, season);
  }
});

test('seasonal pigment blends continuously across local dates and leap years', () => {
  for (const year of [2026, 2028]) {
    for (let month = 0; month < 12; month++) {
      const midnight = Date.UTC(year, month, 1);
      const weights = seasonBlend({ utcOffset: 28800 }, midnight - 8 * 3600000);
      assert.deepEqual(weights, seasonBlend({ utcOffset: 0 }, midnight));
      assert.equal(weights.reduce((a, b) => a + b), 1);
      const earlier = seasonBlend({ utcOffset: 0 }, midnight - 1);
      assert.ok(weights.every((weight, i) => Math.abs(weight - earlier[i]) < 1e-8));
    }
  }
  for (let i = 0; i < 4; i++) {
    assert.ok(seasonBlend({}, Date.UTC(2026, 3 * i, 15))[i] > .99);
  }
});

test('recent warmth brings spring forward and holds back winter, with a bounded shift', () => {
  const winter = (month, recentTemperature) =>
    seasonBlend({ recentTemperature }, Date.UTC(2026, month, 15))[0];
  for (const month of [2, 10]) {
    assert.ok(winter(month, 18) < winter(month));
    assert.ok(winter(month, -8) > winter(month));
    assert.equal(winter(month, 30), winter(month, 60));
    assert.equal(winter(month, null), winter(month));
  }
});

// US Naval Observatory, primary lunar phases, December 2026 (UTC).
test('the four primary moon phases agree with the almanac', () => {
  for (const [day, hour, minute, phase] of [
    [9, 0, 52, 0], [17, 5, 42, .25], [24, 1, 28, .5], [30, 18, 59, .75]
  ]) {
    const error = Math.abs(moonPhase(Date.UTC(2026, 11, day, hour, minute)) - phase);
    assert.ok(Math.min(error, 1 - error) < .003);
  }
  assert.notEqual(moonPath(0), moonPath(.5));
  assert.notEqual(moonPath(.25), moonPath(.75));
});

test('southern cities follow the opposite season at local midnight', () => {
  const south = { southern: true, utcOffset: 39600 };
  const midnight = Date.UTC(2026, 2, 1, -11);
  assert.equal(localSky(south, midnight - 1).season, 'summer');
  assert.equal(localSky(south, midnight).season, 'autumn');
  for (const year of [2024, 2026]) {
    for (let month = 0; month < 12; month++) {
      const now = Date.UTC(year, month, 15);
      const weights = seasonBlend(south, now);
      const north = seasonBlend({ ...south, southern: false }, now);
      assert.ok(weights.every((w, i) => Math.abs(w - north[(i + 2) % 4]) < 1e-8));
    }
  }
});
