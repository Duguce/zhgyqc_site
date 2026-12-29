import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVenues, ranked, searchArea, shortlist } from '../../assets/city-spots/meet-ranking.mjs';

const place = (name, lng) => ({ name, lng, lat: 40 });
const people = [
  {place: place('A', 116), mode: 'walking'},
  {place: place('B', 116.2), mode: 'driving'}
];
const signal = new AbortController().signal;
const noop = () => {};

test('Meet: a service failure stops the entire batch instead of testing every venue', async () => {
  let calls = 0;
  const route = async () => {
    calls++;
    throw new DOMException('timeout', 'TimeoutError');
  };
  const venues = [116.03, 116.04, 116.06].map(lng => place('店', lng));
  await assert.rejects(compareVenues(people, venues, route, signal, noop), {name:'TimeoutError'});
  assert.ok(calls <= 2);
});

test('Meet: find nearby places closer to a slower traveller, deduplicate and cap paid queries', () => {
  const {center, radius} = searchArea(people);
  assert.ok(center.lng > 116 && center.lng < 116.1 && center.lat === 40);
  assert.equal(radius, 6000);
  assert.equal(searchArea([people[0], people[0]]).radius, 1000);
  const list = Array.from({length: 10}, (_, i) => place('店' + i, 116.01 + i * .01));
  assert.deepEqual(shortlist(people, [null, ...list.slice(0, 2), {...list[0]}], 'balance').length, 2);
  const top = shortlist(people, list, 'balance');
  assert.equal(top.length, 5);
  assert.equal(top[0].name, '店2');
});

test('Meet: filter explicit closure notices without guessing from names or hours', () => {
  const keep = [
    place('休息一下咖啡馆', 116.01),
    {...place('角楼咖啡厅(东门店)', 116.02), businessHours: '周一闭馆，周二至周日 9:00-17:00'},
    {...place('夜间咖啡馆', 116.03), businessHours: '18:00-02:00'}
  ];
  const omit = [
    place('角楼咖啡厅(暂停营业)', 116.04),
    place('公园（ 暂停开放 ）', 116.05),
    {...place('餐饮店', 116.06), businessHours: ' 已停业 '},
    {...place('古迹', 116.07), businessHours: '闭馆'}
  ];
  assert.deepEqual(new Set(shortlist(people, [...omit, ...keep], 'total')), new Set(keep));
});

test('Meet: on rate limit, cancel the pending trip and rank only completed venues', async () => {
  const [done, blocked, later] = [116.01, 116.02, 116.03].map(lng => place('会面', lng));
  const limit = Object.assign(new Error('请稍后重试'), {name:'MapServiceError', code:'RATE_LIMIT'});
  const progress = [];
  let cancelled = 0, limited = 0;
  const visits = [];
  const route = async (from, to, mode, request) => {
    visits.push(to);
    if (to === done) return {seconds: 180};
    if (from === people[0].place) throw limit;
    return new Promise((_, reject) => request.addEventListener('abort', () => {
      cancelled++;
      reject(request.reason);
    }, {once: true}));
  };
  const result = await compareVenues(people, [done, blocked, later], route, signal,
    (count, total) => progress.push([count, total]), () => limited++);
  assert.deepEqual(visits, [done, done, blocked, blocked]);
  assert.deepEqual(progress, [[1,3]]);
  assert.equal(cancelled, 1);
  assert.equal(limited, 1);
  assert.equal(result.length, 1);
  assert.equal(result[0].place, done);
  assert.equal(result[0].total, 360);
  await assert.rejects(compareVenues(people, [blocked], route, signal, noop), limit);
  assert.equal(cancelled, 2);
});

test('Meet: permission errors, timeouts and user cancellation never become partial results', async () => {
  const first = place('店1', 116.01), second = place('店2', 116.02);
  for (const name of ['MapServiceError', 'TimeoutError', 'AbortError']) {
    const controller = new AbortController();
    const route = async (_, to) => {
      if (to === first) return {seconds: 150};
      if (name === 'AbortError') controller.abort();
      throw Object.assign(new Error('failed'), {name});
    };
    await assert.rejects(compareVenues(people, [first, second], route, controller.signal, noop), {name});
  }
});

test('Meet: fairness, total and worst trip use real durations and avoid equally slow alternatives', async () => {
  const group = [...people, {place: place('C',116.3), mode:'transit'}];
  const times = [[10,15,50], [26,28,27], [20,25,30], [60,60,60], [15,15,40]];
  const places = times.map((_, i) => place('地点' + i,116.01+i*.01));
  const route = async (from, to, mode) => {
    const i = group.findIndex(o => o.place === from);
    assert.equal(mode, group[i].mode);
    return {seconds: times[places.indexOf(to)][i] * 60};
  };
  const results = await compareVenues(group, places, route, signal, noop);
  assert.equal(ranked(results, 'balance')[0].place, places[1]);
  assert.equal(ranked(results, 'longest')[0].place, places[1]);
  assert.equal(ranked(results, 'total')[0].place, places[4]);
  assert.equal(results[1].gap,120);
});

test('Meet: skip incomplete journeys, retain a true zero-distance origin, cancel stale batches', async () => {
  const other = place('无车',116.05);
  const broken = place('异常',116.01);
  const route = async (_, to) => {
    if (to === broken) throw new Error('无可用路线');
    return { seconds: to === other ? 0 : 240 };
  };
  const found = await compareVenues(people, [other, broken, people[0].place], route, signal, noop);
  assert.equal(found.length, 1);
  assert.equal(found[0].total, 240);
  assert.equal(found[0].gap, 240);
  await assert.rejects(compareVenues(people,[broken],route,signal,noop), /无可用路线/);
  const controller = new AbortController();
  await assert.rejects(compareVenues(people,[broken,other],route,controller.signal,()=>controller.abort()),
    {name:'AbortError'});
});
