import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, readSegment, routeBounds, routePoints, routeProgress, routeSummary } from '../../assets/city-spots/route.mjs';

test('route bounds include every detour, unsnapped pins and legs without geometry', () => {
  const places = [
    {lng: 113, lat: 35, segment: {path: [[114, 35], [116, 33], [117, 34]]}},
    {lng: 117, lat: 34, segment: {path: [[117, 34], [120, 36], [118, 35]]}},
    {lng: 118, lat: 35, segment: {path: []}},
    {lng: 119, lat: 37}
  ];
  assert.deepEqual(routeBounds(places), {west: 113, south: 33, east: 120, north: 37});
  places[1].segment = null;
  assert.deepEqual(routeBounds(places), {west: 113, south: 33, east: 119, north: 37});
  assert.equal(routeBounds([]), null);
});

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

test('a provider distance does not turn endpoints into a real street path', () => {
  const route = {origin: [10, 20], destination: [11, 22], distance: '870', time: 62};
  assert.deepEqual(readSegment({routes: [route]}), {meters: 870, seconds: 62, path: []});
  assert.deepEqual(readSegment({...route, path: [[-181, 42], [116, null]]}).path, []);
  const path = [route.origin, [10, 22], route.destination];
  assert.deepEqual(readSegment({route: {...route, path}}).path, path);
  assert.deepEqual(readSegment({rides: [{...route, path}]}), {meters: 870, seconds: 62, path});
  assert.deepEqual(readSegment({paths: [{distance: 90, time: 0, path}]}), {meters: 90, seconds: 0, path});
});

test('empty, invalid and partial results do not become exportable routes', () => {
  for (const distance of [undefined, null, 'NaN', 0, -2, Infinity]) {
    assert.equal(readSegment({routes: [{distance}]}), null);
  }
  assert.equal(readSegment(null), null);
  assert.equal(routeProgress([]).complete, false);
  assert.equal(routeProgress([{}]).complete, false);
  const ok = {segment: readSegment({distance: 100})};
  const waiting = {segmentTrafficLoading: true};
  assert.deepEqual(routeProgress([ok, waiting, {}]), {loading: 1, failed: 0, complete: false});
  assert.deepEqual(routeProgress([ok, {}, {}]), {loading: 0, failed: 1, complete: false});
  assert.deepEqual(routeProgress([{}, {}, {}]), {loading: 0, failed: 2, complete: false});
  assert.deepEqual(routeProgress([ok, ok, {}]), {loading: 0, failed: 0, complete: true});
});
