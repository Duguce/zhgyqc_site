import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDraft, saveDraft } from '../../assets/city-spots/itinerary.js';

const city = {label: '苏州', searchCity: '苏州', center: [120.58, 31.3]};
const stops = [
  {name: '拙政园', address: '东北街', lng: 120.63, lat: 31.32, segmentMode: 'walking'},
  {name: '平江路', address: '姑苏区', lng: 120.64, lat: 31.31, segmentMode: null}
];
const trip = {currentCity: city, pinnedPlaces: stops, transportMode: 'riding', isRouteActive: true};

function mockSession(t, storage) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {configurable: true, get: () => storage});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else delete globalThis.sessionStorage;
  });
}

test('session draft keeps only confirmed stops, city and decisions, clearing removes the draft', t => {
  const cache = new Map();
  const storage = {
    getItem: key => cache.get(key) ?? null, setItem: (key, value) => cache.set(key, value),
    removeItem: key => cache.delete(key)
  };
  mockSession(t, storage);
  const marker = {};
  marker.map = marker; // SDK objects can be circular.
  const places = stops.map(stop => ({...stop, marker, segment: {seconds: 80}, segmentTraffic: 'stale'}));
  saveDraft({...trip, results: ['other'], pinnedPlaces: places});
  assert.equal(cache.size, 1);
  assert.doesNotMatch([...cache.values()][0], /marker|seconds|stale|other/);
  assert.deepEqual(loadDraft(), {city, places: stops, transportMode: 'riding', isRouteActive: true});
  saveDraft({...trip, pinnedPlaces: []});
  assert.equal(cache.size, 0);

  saveDraft(trip);
  storage.setItem = () => { throw new Error('quota'); };
  saveDraft({...trip, transportMode: 'walking'});
  assert.equal(loadDraft(), null, 'do not restore stale data after a failed write');
});

test('invalid storage or denied access cannot abort planning', t => {
  let value;
  mockSession(t, {getItem: () => value, removeItem: () => { value = null; }});
  const valid = {...city, places: stops, transportMode: 'walking', isRouteActive: true};
  const invalidChanges = [
    {center: [1, NaN]}, {label: ''}, {transportMode: 'constructor'}, {places: []},
    {places: [stops[0]]}, {places: [stops[0], {...stops[1], lat: 91}]},
    {places: [{...stops[0], segmentMode: 'other'}, stops[1]]}
  ];
  for (const entry of ['{', 'null', ...invalidChanges.map(change => JSON.stringify({...valid, ...change}))]) {
    value = entry;
    assert.equal(loadDraft(), null);
    assert.equal(value, null);
  }
  Object.defineProperty(globalThis, 'sessionStorage', {get() { throw new Error('disabled'); }});
  assert.equal(loadDraft(), null);
  assert.doesNotThrow(() => saveDraft(trip));
});
