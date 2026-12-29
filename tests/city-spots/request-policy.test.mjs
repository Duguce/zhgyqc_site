import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouteGate, providerError } from '../../assets/city-spots/request-policy.mjs';

test('Location permission: recognize actual SDK objects and plain errors without echoing details', () => {
  for (const value of ['PERMISSION_DENIED', {message:'Geolocation permission denied.', status:0},
      {originMessage:'User denied Geolocation'}, {info:'用户拒绝定位'}]) {
    assert.equal(providerError(value).message, '未获定位权限，请搜索地点或在地图上选点。');
  }
  assert.match(providerError({info:'INVALID_USER_DOMAIN'}).message, /域名/);
  assert.match(providerError({message:'定位失败'}).message, /定位不可用/);
});

test('Routes: transit spacing is shared across calls, other modes are independent', async () => {
  let time = 0;
  const gate = createRouteGate(() => time, async ms => { time += ms; });
  const start = (mode) => gate(mode, undefined, () => time);
  assert.equal(await start('transit'), 0);
  assert.equal(await start('walking'), 0);
  assert.equal(await start('transit'), 600);
  assert.equal(await start('transit'), 1200);
});

test('Routes: one bounded retry for QPS, slow the next departure and then recover', async () => {
  let time = 0;
  const gate = createRouteGate(() => time, async ms => { time += ms; });
  const starts = [];
  const run = () => gate('transit', undefined, () => {
    starts.push(time);
    if (starts.length === 1) throw providerError({info:'CUQPS_HAS_EXCEEDED_THE_LIMIT'});
    return 1;
  });
  assert.equal(await run(), 1);
  await run();
  time += 61000;
  await run();
  await run();
  assert.deepEqual(starts, [0, 1400, 2500, 63500, 64100]);
});

test('Routes: repeated throttling stops, and daily limits, permission errors and minute limits are not retried', async () => {
  for (const [reason, expected] of [[{infocode:10020},2], ['DAILY_QUERY_OVER_LIMIT',1],
      ['INVALID_USER_KEY',1], ['ACCESS_TOO_FREQUENT',1], [{infocode:'10010'},1]]) {
    let time = 0, calls = 0;
    const gate = createRouteGate(() => time, async ms => { time += ms; });
    await assert.rejects(gate('transit', undefined, () => {
      calls++;
      throw providerError(reason);
    }), {name:'MapServiceError'});
    assert.equal(calls, expected);
  }
});

test('Routes: cancelling a pending retry never sends another request', async () => {
  const controller = new AbortController();
  const gate = createRouteGate();
  let calls = 0;
  const result = gate('transit', controller.signal, () => {
    calls++;
    throw providerError('CQPS_HAS_EXCEEDED_THE_LIMIT');
  });
  await Promise.resolve();
  controller.abort();
  await assert.rejects(result, {name:'AbortError'});
  assert.equal(calls, 1);
});
