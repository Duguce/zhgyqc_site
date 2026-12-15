import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localSky, moonPath, moonPhase } from '../assets/js/sky.mjs';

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
