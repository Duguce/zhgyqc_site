import test from 'node:test';
import assert from 'node:assert/strict';
import { termAt, yearTerms } from '../../assets/seasons/calendar.mjs';
import { pageAt, previewTime, dateOf, clock, scrollTerms, minTime, endTime } from '../../assets/seasons/view.mjs';

test('the Beijing picker validates civil dates and includes both ends of the almanac', () => {
  for (const value of ['1900-12-31', '2022-02-29', '', '2101-01-01']) assert.equal(previewTime(value), null);
  for (const value of ['1901-01-01', '2024-02-29', '2100-12-31']) {
    assert.equal(dateOf(previewTime(value)), value);
  }
  assert.equal(dateOf(minTime), '1901-01-01');
  assert.equal(dateOf(endTime - 1), '2100-12-31');
});

test('an evening change belongs to that calendar date but never starts early in live mode', () => {
  const t = previewTime('2026-11-22');
  assert.equal(clock(t), '15:23');
  assert.equal(pageAt(t - 1, true).name, '立冬');
  assert.equal(pageAt(t, true).name, '小雪');
  assert.equal(pageAt(t, false).hou, 0);
});

test('the ribbon follows a full spring-to-winter cycle, including the following January', () => {
  for (const year of [1901, 2026, 2033, 2100]) {
    const begin = yearTerms(year)[2];
    const cycle = scrollTerms(begin);
    assert.equal(cycle.length, 24);
    assert.equal(cycle[0].id, 'lichun');
    assert.equal(cycle[23].id, 'dahan');
    for (const [i,t] of cycle.entries()) {
      assert.equal(t.index, i);
      if (i) assert.equal(cycle[i-1].end, t.start);
      if (t.start < endTime) {
        const selected = pageAt(previewTime(dateOf(t.start)), false);
        assert.equal(selected.index, i);
        assert.deepEqual(scrollTerms(selected)[0], begin);
      }
    }
  }
  assert.equal(scrollTerms(termAt(minTime))[21].id, 'dongzhi');
});

test('previews ignore live weather and time of day, including in the dark theme', () => {
  const weather = { temperature: -4, sky: 'snow', intensity: 0.9, wind: 0.3 };
  const midnight = Date.parse('2026-05-22T00:00:00+08:00');
  const now = pageAt(midnight, true, weather, false);
  const preview = pageAt(midnight, false, weather, true);
  assert.equal(now.night, true);
  assert.equal(now.sky, 'snow');
  assert.equal(preview.dark, true);
  assert.equal(preview.night, false);
  assert.equal(preview.daylight, 0.5);
  for (const key in weather) assert.equal(preview[key], undefined);
  assert.equal(now.sunrise, preview.sunrise);
  assert.equal(now.sunset, preview.sunset);
  assert.equal(now.phase, preview.phase);
});
