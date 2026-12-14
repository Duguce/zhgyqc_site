import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, routePoints, routeSummary } from '../assets/js/city-spots/route.mjs';

test('sum raw values before formatting hours and distances', () => {
  const summary = routeSummary([
    {segment: {meters: 6030, seconds: 3590}},
    {segment: {meters: 4040, seconds: 910}},
    {}
  ]);
  assert.equal(summary.totalKm.toFixed(1), '10.1');
  assert.equal(formatDuration(summary.seconds), '1小时15分钟');
  assert.equal(formatDuration(3600), '1小时');
  assert.equal(formatDuration(20), '1分钟');
});

test('incomplete routes show straight-line distance and no partial travel time', () => {
  const summary = routeSummary([
    {lng: 0, lat: 0, segment: {meters: 9000, seconds: 60}},
    {lng: 0, lat: 1},
    {lng: 0, lat: 2}
  ]);
  assert.equal(summary.distanceLabel, '直线距离合计');
  assert.equal(summary.totalKm.toFixed(1), '222.4');
  assert.equal(summary.seconds, 0);
});

test('normalize route coordinates and avoid drawing the same path twice', () => {
  const points = [[116, 39], [117, 40]];
  const steps = [{path: [{getLng: () => 116, getLat: () => 39}, {lng: 117, lat: 40}]}];
  assert.deepEqual(routePoints({steps, path: points}), points);
  assert.deepEqual(routePoints({rides: [{steps, path: points}]}), points);
  assert.deepEqual(routePoints({path: '116,39;117,40;'}), points);
  assert.deepEqual(routePoints({paths: points}), points);
});

test('discard invalid route coordinates and fall back to endpoints', () => {
  const route = {path: [[NaN, 2], [3, 4]], origin: [10, 20], destination: [11, 22]};
  assert.deepEqual(routePoints(route), [route.origin, route.destination]);
  assert.deepEqual(routePoints({}), []);
});
