import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceMeters, footprints, generateWalk, radiusFor, visitID } from '../../assets/city-spots/wander.mjs';

const start = { name: '起点', lat: 39.91, lng: 116.35 };
const parks = Array.from({length: 7}, (_, i) => ({
  id: 'park-' + i, name: '公园' + i, address: '街道' + i, lat: 39.91 + (i + 1) / 1000, lng: start.lng
}));
const basic = {start, mode: 'walking', minutes: 60, loop: true, selected: ['自然'], seen: new Set(), avoid: true};
const travel = {seconds: 300, meters: 350, path: []};
const fixed = Date.parse('2026-06-03T03:00:00Z'); // 11:00 local time
const api = { nearby: async () => parks, route: async () => travel };
const run = (options = {}, provider = {}, now = fixed) => generateWalk(
  {...basic, ...options}, {...api, ...provider}, new AbortController().signal, () => 0.1, now);

test('Wander validates the time and path of every leg including the way home', async () => {
  const walk = await run();
  assert.equal(walk.legs.length, 3);
  assert.equal(walk.places.length, 3);
  assert.equal(walk.legs.at(-1).to, start);
  assert.equal(walk.seconds, 3 * 300 + 26 * 60);
  assert.equal(walk.meters, 1050);
  assert.equal(walk.places[0].stay, 0);
  const open = await run({loop: false});
  assert.equal(open.legs.length, 2);
  assert.equal(open.seconds, 2 * 300 + 26 * 60);
  assert.equal(open.legs.at(-1).to.name, open.places.at(-1).name);
});

test('Respect the selected interests, transport and time for each duration', async () => {
  for (const minutes of [30, 60, 240, 480]) {
    for (const mode of ['walking','riding','driving']) {
      const selected = ['美食', '摄影'];
      const queries = [];
      const route = await run({minutes, mode, selected}, {
        nearby: async (place, query, radius) => {
          assert.equal(place, start);
          assert.equal(radius, radiusFor({...basic, minutes, mode}));
          queries.push(query);
          return parks;
        },
        route: async (a,b,chosen) => { assert.equal(chosen, mode); return travel; }
      });
      assert.deepEqual(queries, ['美食', '风景名胜']);
      assert.ok(route.seconds <= minutes * 60);
      assert.ok(route.legs.every(leg => leg.mode === mode));
    }
  }
});

test('Random walk excludes duplicates, departure, distant and visited places', async () => {
  const seen = new Set([visitID(parks[3])]);
  const nearby = async () => [
    start, {...parks[3], id: 'other', lat: 41}, parks[3], parks[1], parks[1],
    {...parks[2], lat: parks[1].lat + 0.0001}, {...parks[1], name: 'same id', lat: 39.914}
  ];
  const walk = await run({seen, selected: []}, {nearby});
  assert.deepEqual(walk.places.map(p=>p.name),[start.name, parks[1].name]);
  const all = await run({seen, avoid:false}, {nearby});
  assert.equal(all.places.length, 3);
  assert.ok(distanceMeters(start, parks[0]) > 111 && distanceMeters(start, parks[0]) < 112);
});

test('Skip closures, including a closing time before the end of a planned visit', async () => {
  const nearby = async () => ['08:00-11:10','停业','12:00-21:00','10:30-19:00','22:00-03:00']
    .map((businessHours,i) => ({...parks[i],businessHours}));
  const day = await run({}, {nearby});
  assert.equal(day.places[1].id, parks[3].id);
  const night = await run({}, {nearby}, Date.parse('2026-06-03T17:00:00Z'));
  assert.equal(night.places[1].id, parks[4].id);
});

test('Overruns only produce validated shorter routes, unavailable segments do not use line estimates', async () => {
  const shortened = await run({}, {route: async () => ({...travel, seconds: 810})});
  assert.equal(shortened.places.length, 2);
  assert.equal(shortened.legs.at(-1).to, start);
  await assert.rejects(run({}, {route: async () => ({...travel,seconds: 0})}), /时限/);
  await assert.rejects(run({minutes:30}, {route:async (a,b) => b === start ? {...travel,seconds: 2000} : travel}), /时限/);
  await assert.rejects(run({}, {nearby:async () => []}), /附近/);
  await assert.rejects(run({}, {route:async () => {throw new Error('未找到可用路线。');}}), /未找到可用路线/);
});

test('Replacing a station keeps all other stops, retains the original walk and reuses untouched legs', async () => {
  const current = await run();
  const before = JSON.stringify(current);
  let calls = 0;
  const updated = await run({current, swap: 1}, {
    nearby: async () => assert.fail('reuse POI pool'),
    route: async () => { calls++; return travel; }
  });
  assert.equal(calls, 2);
  assert.equal(current.places[2].name, updated.places[2].name);
  assert.notEqual(current.places[1].name, updated.places[1].name);
  assert.equal(JSON.stringify(current),before);
  const minimal = await run({}, {nearby:async () => parks.slice(0,2)});
  await assert.rejects(run({current:minimal, swap:1}), /原路线已保留/);
  const other = await run({current});
  assert.notDeepEqual(current.places.map(p=>p.name), other.places.map(p=>p.name));
});

test('Switching modes during POI or route requests aborts stale work', async () => {
  for (const method of ['nearby','route']) {
    const controller = new AbortController();
    await assert.rejects(generateWalk(basic, {...api,[method]:async () => {
      controller.abort();
      return api[method]();
    }},controller.signal), {name:'AbortError'});
  }
});

test('Only confirmed POI keys persist and blocked storage keeps in-memory footprints', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  });
  let data;
  Object.defineProperty(globalThis,'localStorage',{configurable:true, value:{
    setItem(k,s){data=s;}, getItem(){return data;}, removeItem(){data=null;}
  }});
  const visit = footprints();
  assert.equal(visit.remember(parks[1]),true);
  assert.deepEqual(JSON.parse(data),['poi:park-1']);
  assert.equal(footprints().seen.size,1);
  assert.equal(visit.forget(),true);
  assert.equal(data,null);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('blocked');}});
  const local = footprints();
  assert.equal(local.remember(parks[0]),false);
  assert.ok(local.seen.has(visitID(parks[0])));
  local.forget();
  assert.equal(local.seen.size,0);
});
